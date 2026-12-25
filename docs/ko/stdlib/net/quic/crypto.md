---
sidebar_position: 4
title: "QUIC 암호화 (RFC 9001)"
description: "초기 비밀키 파생, 패킷별 AEAD 봉인/열기, 헤더 보호, Retry 무결성 태그 및 키 업데이트."
locale: "ko"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/ko/docs/stdlib/net/quic/crypto"
---

# QUIC 암호화 — RFC 9001 {#quic-cryptography-rfc-9001}

QUIC v1 키 스케줄은 각 트래픽 방향에 대해 고유한 키를 파생합니다.
패킷 연산은 불투명한(opaque) `QuicSpaceKeys` 값을 받습니다.

## 초기 비밀키 파생 (§5.2) {#initial-secret-derivation-5-2}

클라이언트의 대상 CID가 초기(Initial) 키 스케줄의 시드(seed)가 됩니다:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

클라이언트 DCID `0x8394c8f03e515708`에 대한 RFC 9001 §A.1 기지 답안(known-answer):

| 출력 | 기댓값 |
|--------|----------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)`는 클라이언트의 Initial 패킷에서 온 원본 대상 연결
ID를 받습니다. 클라이언트가 보낸 패킷에는 결과의 `client_packet_keys()`를 호출하고,
서버가 보낸 패킷에는 `server_packet_keys()`를 호출하십시오. 두 메서드 모두
`Result<QuicSpaceKeys, QuicKeyError>`를 반환합니다.

[`rfc9001_initial_secret_kat`](#references) 및
[`initial_salt_label_kat`](#references)를 참조하십시오.

## 패킷별 AEAD (§5.3) {#per-packet-aead-5-3}

연결은 Initial 패킷에 AES-128-GCM을 사용합니다. 핸드셰이크 및 애플리케이션
트래픽의 경우, `derive_space_keys(secret, suite)`는 TLS `TrafficSecret`과
협상된 `AeadKind`를 받습니다. AES-128-GCM, AES-256-GCM 및 ChaCha20-Poly1305를
지원합니다. 다른 스위트(suite)는 `QuicKeyError.UnsupportedAlgorithm`을 반환합니다.

패킷을 수신할 때마다 연결 펌프는 동일한 데이터그램의 다음 패킷을 열기 전에
TLS가 제공한 Handshake 키를 설치합니다. 클라이언트는 클라이언트 핸드셰이크 트래픽
비밀키로 송신하고, 서버는 서버 핸드셰이크 트래픽 비밀키로 송신합니다.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = plaintext header bytes (up through PN field)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = last 16 bytes of ciphertext
```

시퀀스 카운터는 엄격하게 단조 증가합니다 — 성공적인 `seal` / `open` 호출마다
해당 공간의 next-PN 카운터가 정확히 1씩 증가합니다(V8 정리,
[`v8_aead_seq_theorem`](#references)). 서로 다른 PN 공간 간에 PN 경계를 넘더라도
서로 연결되지 않습니다. 즉, Initial, Handshake, Application 공간은 서로
독립적입니다(V4 정리, [`v4_pn_monotonic_theorem`](#references)).

## 헤더 보호 (§5.4) {#header-protection-5-4}

페이로드를 봉인(seal)한 후, QUIC은 암호문 샘플에서 파생된 마스크로
첫 번째 바이트와 패킷 번호 바이트를 보호합니다:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 bytes)
mask   = first 5 bytes of:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — AES-128 / AES-256 suite
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — ChaCha20 suite
```

적용되는 비트:

- **첫 번째 바이트:** 하위 4비트(긴 헤더) 또는 하위 5비트(짧은 헤더)에
  `mask[0]`과 XOR 연산을 수행합니다.
- **패킷 번호 바이트:** PN 필드의 모든 바이트에 `mask[1 + i]`와 XOR 연산을 수행합니다.

HP 키 종류는 AEAD 패밀리에 따라 키 파생 시점에
`HpKey.AesEcb128([Byte;16])`, `HpKey.AesEcb256([Byte;32])` 또는
`HpKey.ChaCha20Block([Byte;32])`로 구성됩니다.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KAT:

- [`hp_mask_aes_roundtrip`](#references) — AES-128 / AES-256 마스크의
  결정론적 동작 + 적용 연산이 XOR 역연산임 + 첫 번째 바이트 클램프(긴 헤더 0x0F,
  짧은 헤더 0x1F).
- [`rfc9001_chacha20_hp_kat`](#references) — ChaCha20 HP 파생.

## Retry 무결성 태그 (§5.8) {#retry-integrity-tag-5-8}

Retry 패킷은 암호화된 페이로드를 포함하지 않으며, 후행 16바이트가
전체 Retry 헤더와 원본 DCID를 인증합니다:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

고정 상수:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

길이가 접두사로 붙은 원본 대상 ID와 태그 앞의 수신된 Retry 바이트를 하나의
슬라이스로 묶어 `compute_retry_integrity_tag(pseudo)`에 전달하면 `[Byte; 16]`
태그가 직접 반환됩니다. `verify_retry_integrity_tag(pseudo, &wire_tag)`는
16바이트 태그를 검증한 후 `Bool`을 반환합니다.

연결 계층(`core.net.quic.connection_sm.retry`)에서는 수신된 전체 패킷을 전달하여
`accept_retry(wire, original_dcid, client_scid)`를 호출합니다. 이 함수는 대상 ID를
확인하고 첫 번째 바이트의 하위 4비트를 포함한 원본 헤더 바이트를 인증한 뒤
`Result<RetryAcceptOutcome, RetryError>`를 반환합니다. 성공 시 `into_parts()`는
`(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` — 즉, 서버의 소스 ID,
재시도 토큰, 클라이언트 쓰기 키, 서버 쓰기 키를 반환합니다. 다음 Initial 패킷의
대상 ID로 해당 ID를 사용하십시오. 불투명한 키 핸들은 각 방향에서의 QUIC 패킷 보호를
지원합니다. [RFC 9001 부록 A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## 키 업데이트 (§6) {#key-update-6}

RFC 9001 §6은 TLS 1.3 애플리케이션 트래픽 비밀키 체인을 통해 1-RTT 트래픽 키를
회전(rotate)합니다:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`)는
다음 방향 트래픽 비밀키, 패킷 키 및 IV를 포함하는
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>`를 반환합니다. 반환된 패킷
키는 헤더 보호 키를 유지합니다. 짧은 헤더의 Key Phase 비트가 연속된 세대를
구분합니다. 송신자는 ACK가 현재 세대의 패킷을 확인한 후 또 다른 업데이트를 시작할
수 있습니다. [RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## CRYPTO 스트림 재조립 {#crypto-stream-reassembly}

각 암호화 수준은 `core.net.quic.connection_sm.handshake_driver`에 별도의
`CryptoStream`을 가집니다. `insert(offset, bytes)` 메서드는 결과를 반환합니다.
비순차 범위를 버퍼링하고, 인접한 범위를 결합하며, 일치하는 재전송을 수락합니다.
버퍼링된 범위와의 충돌하는 중첩이나 62비트 스트림 한도를 초과하는 오프셋은
`TlsError.IllegalParameter`를 반환합니다. 읽기 커서 아래의 바이트는 이미 전달된
것입니다. `drain_readable()`은 연속된 접두사를 반환하고, `reserve_outbound(n)`은
송신 바이트를 위한 검사된 범위를 예약합니다.

핸드셰이크 드라이버는 TLS 상태를 진행하기 전에 완전한 TLS 핸드셰이크 헤더와 본문을
기다립니다. `completion()`은 완료된 클라이언트 또는 서버 핸드셰이크 결과를
대여(borrow)합니다. 펌프는 엔드포인트 역할에 따라 애플리케이션 송신 및 수신 키를
파생합니다.

## 참고 자료 {#references}

- `vcs/specs/L2-standard/net/kat/rfc9001_client_initial.vr`
- `vcs/specs/L2-standard/net/kat/rfc9001_server_initial.vr`
- `vcs/specs/L2-standard/net/quic/initial_salt_label_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_initial_secret_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_chacha20_hp_kat.vr`
- `vcs/specs/L2-standard/net/quic/hp_mask_aes_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/retry_constants_surface.vr`
- `vcs/specs/L2-standard/net/quic/key_update_actions.vr`
- `vcs/specs/L2-standard/net/quic/key_update_limits.vr`
- `vcs/specs/L2-standard/net/quic/key_update_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
