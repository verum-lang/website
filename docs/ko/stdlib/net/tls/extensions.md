---
sidebar_position: 3
title: "TLS 1.3 확장 (RFC 8446 §4.2)"
description: "와이어 레이아웃, 전달자 규칙, GREASE, PSK, 초기 데이터 및 QUIC 전송 매개변수를 포함한 전체 TLS 1.3 확장 카탈로그."
status: unverified
status_detail: "확장 코덱과 GREASE 헬퍼는 core.net.tls13.handshake.{extension, grease, psk} 및 core.net.tls13.cert_compress에 구현되어 있으며, named_group, sig_scheme 및 version 코드포인트 스위트는 stable 상태인 반면 확장 스위트는 미검증 상태입니다."
locale: "ko"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/ko/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 확장 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension`은 TLS 1.3 핸드셰이크 메시지 전반에서
사용되는 `Extension` 합 타입과 컨텍스트 인식 코덱을 노출합니다.
`decode_extensions_block(reader, ctx)`는 `ExtensionContext`(`ClientHelloCtx`,
`ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`,
`CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`)에 따라
분기하므로 컨텍스트 의존 확장(`supported_versions`, `key_share`, `early_data`)이
정확한 전달자 배리언트로 디코딩됩니다.

모든 확장은 본문을 16비트 빅엔디안 타입 ID와 16비트 바이트 길이로 감쌉니다:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## 빠른 시작 {#quick-start}

소켓을 열지 않고 RFC 8701 GREASE 확장을 생성하며 지원되는 TLS 1.3 명명된 그룹(named group)과 서명 스킴(signature scheme)을 검증합니다:

```verum
mount core.net.tls13.handshake.grease.{grease_extension};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let ext = grease_extension(2_u64);
    assert(NamedGroup.X25519.is_supported());
    assert(NamedGroup.Secp256r1.is_supported());
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    assert(!SignatureScheme.RsaPkcs1Sha256.is_valid_for_certificate_verify());
    let _e = ext;
    print("tls13 extensions ok\n");
}
```

## 확장 카탈로그 {#extension-catalogue}

| ID | 이름 | 전달자 | 코덱 / 표현 |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | `Extension.Unknown`으로 보존 |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (마지막), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension`은 `compress_certificate`(`27`), `pre_shared_key`(`41`) 및
`signed_certificate_timestamp`(`18`)를 `Extension.Unknown` 페이로드로 보존하며,
`core.net.tls13.cert_compress`와 `core.net.tls13.handshake.psk`의 전용 코덱이
각각의 RFC 8879 및 RFC 8446 §4.2.11 본문을 직접 인코딩하고 디코딩합니다.

`core.net.tls13.handshake.grease.grease_extension(entropy)`는 `UInt64` 입력의
하위 4비트로부터 16개의 RFC 8701 GREASE 식별자 중 하나를 선택합니다(예: `2`는
`2a 2a 00 00`으로 인코딩). 알 수 없는 확장은 디코딩/재인코딩 전반에 걸쳐
식별자와 원시 본문을 보존하며, 잘린 본문은 `CodecError.Truncated`를 반환합니다.

## 키 공유 (§4.2.8) — 세 가지 전달자 {#key-share-4-2-8-three-carriers}

`key_share`는 전달자 메시지에 따라 세 가지 구별된 와이어 레이아웃을 가집니다:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // 제안된 그룹당 반복

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // 선택된 단일 공유값

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // 키 재료 없음
```

대응하는 `Extension` 배리언트(필드는 `public(in core.net.tls13.handshake)` 가시성을 가짐):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup`(`core.net.tls13.named_group`, RFC 8446 §4.2.7)은 `X25519`(`0x001D`),
`Secp256r1`(`0x0017`), `Secp384r1`(`0x0018`), `Secp521r1`(`0x0019`),
`X448`(`0x001E`), `Ffdhe2048`(`0x0100`), `Ffdhe3072`(`0x0101`),
`Ffdhe4096`(`0x0102`) 및 `Unknown(UInt16)`의 코드포인트를 정의합니다.
`NamedGroup.is_supported()`는 `X25519`, `Secp256r1` 및 `Secp384r1`에 대해
`true`를 반환하며, `LocalDhePool`과 `compute_dhe`는 현재 `X25519`와
`Secp256r1`에 대해서만 키 교환을 수행합니다(`Secp384r1`을 전달하면
`TlsError.IllegalParameter`를 반환함).

## `signature_algorithms` 대 `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

두 확장은 서로 다른 ID 아래에서 동일한 와이어 레이아웃을 공유합니다:

- `signature_algorithms` (`13`) — 피어의 `CertificateVerify` 서명에 허용되는 스킴.
- `signature_algorithms_cert` (`50`) — 인증서 체인 자체의 서명에 허용되는 스킴 (생략 시 `signature_algorithms`를 기본값으로 사용).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme`(`core.net.tls13.sig_scheme`)은 `EcdsaSecp256r1Sha256`,
`EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`,
그리고 `RsaPkcs1Sha256` 같은 인증서 전용 스킴을 포함합니다.
`SignatureScheme.is_valid_for_certificate_verify()`는 SHA-1, RSA PKCS#1 v1.5 및
`Unknown`을 거부합니다.

## `supported_versions` (§4.2.1) — 두 가지 전달자 {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3은 `0x0304`(`TLS_1_3`)이며, `ClientHello.legacy_version`은 계속
`0x0303`(`LEGACY_VERSION_TLS_1_2`)으로 유지됩니다. `core.net.tls13.version`은
RFC 8446 §4.1.3 다운그레이드 감지를 위한 `DOWNGRADE_SENTINEL_TLS12`(`"DOWNGRD\x01"`)와
`DOWNGRADE_SENTINEL_TLS11`(`"DOWNGRD\x00"`)도 정의합니다.

## 사전 공유 키 (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk`는 `PskIdentity`, `OfferedPsks`, `BinderFlavor`,
`encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`,
`compute_binder`, `verify_binder` 및 `obfuscated_ticket_age`를 노출합니다:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // 신원당 하나, HMAC-Hash 출력
    }
}
```

바인더 유도 (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)`은 바인더 블록 직전까지(바인더 블록 제외)의 모든
내용을 포함합니다. 세션 티켓에는 `BinderFlavor.ResumptionBinder`를, 외부에서
프로비저닝된 PSK에는 `BinderFlavor.ExternalBinder`를 선택하십시오.
`obfuscated_ticket_age(elapsed_ms, ticket_age_add)`는
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`를 계산합니다.

## 초기 데이터 (§4.2.10) {#early-data-4-2-10}

확장 ID `42`는 두 가지 와이어 형태로 세 가지 전달자에 걸쳐 나타납니다:

- **`ClientHello` 및 `EncryptedExtensions`**: 빈 본문(0바이트)으로, `EarlyDataIndication.EarlyDataClient`로 표현됩니다.
- **`NewSessionTicket`**: 재개를 위한 최대 0-RTT 바이트 예산을 알리는 4바이트 빅엔디안 `max_early_data_size` (`UInt32`).

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## QUIC 전송 매개변수 (RFC 9001 §8.2) 및 레코드 크기 제한 (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`)**: `core.net.quic.transport_params.encode`가 생성한 불투명 바이트 시퀀스를 감싸며 TLS 1.3 핸드셰이크와 QUIC 사이에 그대로 전달합니다.
- **`record_size_limit` (`28`)**: 16비트 제한값(`Extension.RecordSizeLimitExt { limit }`)을 전달하며, 상한은 `16384`(2¹⁴)이고 경고 단편화를 피하기 위해 최소 `64` 이상이 권장됩니다.

## 알 수 없는 확장 및 GREASE 확장 통과 {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }`는 GREASE 및 상위
호환성을 위해 인식되지 않은 확장을 보존합니다. 해당 필드는
`core.net.tls13.handshake.extension`에 비공개이므로 호출자는 `grease_extension`으로
GREASE 값을 생성하거나 디코딩된 `Extension.Unknown` 값을 `encode_extension`에
그대로 전달합니다:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};
mount core.net.tls13.handshake.codec.{CodecError};

fn encode_grease() -> Result<List<Byte>, CodecError> {
    let ext = grease_extension(2_u64);
    let mut out: List<Byte> = [];
    encode_extension(&ext, &mut out)?;  // [0x2A, 0x2A, 0x00, 0x00]
    Result.Ok(out)
}
```

## 참고 항목 {#see-also}

- [`core.net.tls13` 개요](/ko/docs/stdlib/net/tls/) — 모듈 지도 및 적합성 상태.
- [핸드셰이크 상태 머신](/ko/docs/stdlib/net/tls/handshake) — 확장이 `ClientSm`과 `ServerSm`을 구동하는 방식.
- [QUIC 전송 매개변수](/ko/docs/stdlib/net/quic/transport-params) — 확장 `57` 내부에 실리는 와이어 형식.
