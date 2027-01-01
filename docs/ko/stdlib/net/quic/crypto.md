---
sidebar_position: 4
title: "QUIC 암호화 (RFC 9001)"
description: "초기 비밀키 파생, 패킷별 AEAD 봉인 및 열기, 헤더 보호, Retry 무결성 태그, 키 업데이트 및 CRYPTO 재조립."
status: partial
status_detail: "QUIC 암호화 레이블, Initial 키 파생, 헤더 보호, Retry 무결성 태그, 키 업데이트 및 CRYPTO 스트림 재조립은 core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}에서 부분적인 인터프리터 적합성 커버리지를 갖추고 있으며, core-tests/net/quic/connection_sm/aead는 여전히 미검증(unverified) 상태입니다."
locale: "ko"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/ko/docs/stdlib/net/quic/crypto"
---

# QUIC 암호화 — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto`와 `core.net.quic.connection_sm.keys`는 각 암호화 수준과
트래픽 방향에 대해 별도의 패킷 보호 키와 헤더 보호 키를 파생하며, 불투명한
`QuicSpaceKeys` 핸들을 통해 이를 노출합니다.

## 빠른 시작 {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. RFC 9001 §A.1 DCID로부터 QUIC v1 Initial 클라이언트 및 서버 키를 파생합니다.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Retry 무결성 태그를 계산 및 검증한 뒤 1비트 변조를 거부합니다.
    let pseudo: [Byte; 16] = [
        0x08_u8, 0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8, 0x3e_u8, 0x51_u8, 0x57_u8,
        0x08_u8, 0xf0_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8,
    ];
    let tag = compute_retry_integrity_tag(&pseudo[..]);
    assert(verify_retry_integrity_tag(&pseudo[..], &tag));

    let mut bad = tag;
    bad[0] = bad[0] ^ 0x01_u8;
    assert(!verify_retry_integrity_tag(&pseudo[..], &bad));
    print("quic initial keys + retry tag ok\n");
}
```

## 초기 비밀키 파생 (§5.2) {#initial-secret-derivation-5-2}

클라이언트의 원래 대상 연결 ID(DCID)가 QUIC v1 초기(Initial) 키 스케줄의
시드가 됩니다:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

클라이언트 DCID `0x8394c8f03e515708`에 대한 RFC 9001 §A.1 테스트 벡터:

| 출력 | 기대 16진수 값 |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)`는 원래 DCID를 받아
`Result<InitialSecrets, HkdfError>`를 반환합니다. 방향별
`Result<QuicSpaceKeys, QuicKeyError>`를 얻으려면 언래핑된
`InitialSecrets`에서 `client_packet_keys()` 또는 `server_packet_keys()`를
호출하십시오.

## 패킷별 AEAD (§5.3) {#per-packet-aead-5-3}

초기(Initial) 패킷은 항상 `AES-128-GCM`을 사용합니다. Handshake 및 1-RTT
트래픽의 경우, `derive_space_keys(&secret, &suite)`는 TLS 1.3 `&TrafficSecret`과
협상된 `&AeadKind`를 빌려 `Aes128Gcm`, `Aes256Gcm`, `ChaCha20Poly1305`를
지원합니다(다른 알고리즘은 `QuicKeyError.UnsupportedAlgorithm`을 반환함).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = plaintext header bytes (패킷 번호 필드까지 포함)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = ciphertext의 마지막 16바이트
```

각 인바운드 패킷을 처리한 후, 연결 펌프(pump)는 동일한 데이터그램 내의
후속 병합(coalesced) 패킷을 처리하기 전에 새로 사용 가능해진 Handshake
키를 설치합니다. 패킷 번호 공간(`Initial`, `Handshake`, `Application`)은
엄격히 독립적이며 단조 증가하는 시퀀스 번호를 유지합니다.

## 헤더 보호 (§5.4) {#header-protection-5-4}

AEAD 봉인 후 QUIC은 16바이트 암호문 샘플에서 파생된 5바이트 마스크를
사용해 첫 번째 헤더 바이트와 패킷 번호 바이트들을 마스킹합니다:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16바이트
mask   = 다음 결과의 첫 5바이트:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // AES 스위트
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // ChaCha20 스위트
```

- **첫 번째 바이트**: 하위 4비트(`0x0F`, 롱 헤더) 또는 하위 5비트(`0x1F`, 숏 헤더)를 `mask[0]`과 XOR합니다.
- **패킷 번호 바이트**: `pn_offset + i` 위치의 각 바이트를 `mask[1 + i]`와 XOR합니다.

`HpKey`는 `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])`, 또는 `ChaCha20Block([Byte; 32])`를 담습니다:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

fn protect_header(
    hp_key: &HpKey,
    sample: &[Byte; 16],
    wire: &mut List<Byte>,
    pn_offset: Int,
    pn_len: Int,
) {
    let mask: HpMask = compute_hp_mask(hp_key, sample);
    apply_hp_mask(wire.as_mut_slice(), true, pn_offset, pn_len, &mask);
}

fn main() {
    let key = HpKey.AesEcb128([0x1f as Byte; 16]);
    let sample: [Byte; 16] = [0xaa as Byte; 16];
    let mut wire: List<Byte> = [0xc3_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8, 0x02_u8];
    let orig_first = wire[0];
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert(wire[0] != orig_first || wire[4] != 0x01_u8);
    // Applying the XOR mask a second time restores the header
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert_eq(wire[0], orig_first);
    print("quic hp round-trip ok\n");
}
```

## Retry 무결성 태그 (§5.8) {#retry-integrity-tag-5-8}

Retry 패킷의 마지막 16바이트는 고정된 RFC 9001 §5.8 AES-128-GCM 상수를
사용하여 원래 DCID와 Retry 헤더를 인증합니다:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)`는 `[Byte; 16]`을 반환하고,
`verify_retry_integrity_tag(pseudo, &wire_tag)`는 `Bool`을 반환합니다.
연결 계층에서 `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)`는
대상 CID와 태그를 검증하고 `Result<RetryAcceptOutcome, RetryError>`를
반환하며, `into_parts()`는 `(server_scid, retry_token, client_keys, server_keys)`를
산출합니다.

## 키 업데이트 (§6) {#key-update-6}

1-RTT 트래픽 키는 TLS 1.3 애플리케이션 비밀키 체인을 통해 교체됩니다:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)`는
`&TrafficSecret`과 `&QuicSpaceKeys`를 빌려 헤더 보호 키를 보존하면서
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>`를 반환합니다.
`core.net.quic.key_update.KeyUpdateSm`은 RFC 9001 §6.6에 따라
`KeyPhaseUsage`, 기밀성 제한 및 무결성 제한을 추적합니다.

## `CRYPTO` 스트림 재조립 {#crypto-stream-reassembly}

각 암호화 수준은 `core.net.quic.connection_sm.handshake_driver`에서 독립적인
`CryptoStream`을 유지합니다. `insert(offset, bytes)`는 비순차적 범위를
버퍼링하고, 인접한 세그먼트를 병합하며, 동일한 재전송을 허용하고,
충돌하는 버퍼링 바이트나 62비트 한도를 초과하는 오프셋은 `TlsError.IllegalParameter`로
거부합니다. `drain_readable()`은 TLS 핸드셰이크 파싱을 위해 연속된 바이트를
산출하며, `reserve_outbound(n)`은 검사된 아웃바운드 오프셋을 할당합니다.

## 함께 보기 {#see-also}

- [`core.net.quic` 개요](/ko/docs/stdlib/net/quic/) — 모듈 맵 및 상태.
- [TLS 1.3 키 스케줄](/ko/docs/stdlib/net/tls/keyschedule) — QUIC 키 파생에 대한 `TrafficSecret` 입력.
- [QUIC 패킷](/ko/docs/stdlib/net/quic/packets) — AEAD와 헤더 보호가 롱 헤더 및 숏 헤더를 감싸는 방식.
