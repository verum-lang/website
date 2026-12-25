---
sidebar_position: 3
title: "TLS 1.3 확장 (RFC 8446 §4.2)"
description: "와이어 레이아웃, 전달자 규칙 및 바이트 단위 KAT를 포함한 전체 확장 목록."
locale: "ko"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/ko/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 확장 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension`은 TLS 1.3 핸드셰이크 계층이 사용하는
`Extension` 합 타입과 컨텍스트 인식 코덱을 노출합니다.
`decode_extensions_block(reader, ctx)`는 전달자
`ExtensionContext`(`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`)에 따라 분기하므로
컨텍스트 의존 확장(`supported_versions`, `key_share`, `early_data`)이
정확한 전달자 배리언트로 디코딩됩니다.

모든 확장은 본문을 `u16` 길이 접두사로 감쌉니다:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## 확장 목록 {#extension-catalogue}

| ID | 이름 | 전달자 | 코덱 | KAT |
|---:|------|--------|------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | [`certificate_request_encode`](#references)를 통해 간접 검증 |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | 상수 + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (마지막), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension`은 `compress_certificate`(27), `pre_shared_key`(41),
`signed_certificate_timestamp`(18)을 `Extension.Unknown` 페이로드로 보존하며,
`core.net.tls13.cert_compress`와 `core.net.tls13.handshake.psk`의 전용
코덱이 RFC 8879 및 RFC 8446 §4.2.11 본문을 직접 인코딩하고 디코딩합니다.

`core.net.tls13.handshake.grease.grease_extension(entropy)`는 `UInt64`
입력의 하위 4비트를 사용하여 16개의 GREASE 식별자 중 하나를 선택합니다. 예를
들어 입력 `2`는 `2a 2a 00 00`(식별자 뒤에 길이가 0인 본문이 이어짐)으로
인코딩됩니다. 확장 디코더는 알 수 없는 확장을 재인코딩할 때 식별자와 본문을
보존합니다. 잘린 본문은 `CodecError.Truncated`를 반환합니다.

## 키 공유 (§4.2.8) — 세 가지 전달자 {#key-share-4-2-8-three-carriers}

`key_share` 확장은 전달자에 따라 구조적으로 구분되는 세 가지 와이어 형태를
가집니다:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← 제안된 그룹마다 반복

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← 선택된 단일 공유 키

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← 키 자료 없음
```

ADT 배리언트(필드는 `public(in core.net.tls13.handshake)` 가시성을 가집니다):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup`(`core.net.tls13.named_group`, RFC 8446 §4.2.7)은
`X25519`(`0x001D`), `Secp256r1`(`0x0017`), `Secp384r1`(`0x0018`),
`Secp521r1`(`0x0019`), `X448`(`0x001E`), `Ffdhe2048`(`0x0100`),
`Ffdhe3072`(`0x0101`), `Ffdhe4096`(`0x0102`) 및 `Unknown(UInt16)`에 대한
코드포인트를 정의합니다. `NamedGroup.is_supported()`는 적극적으로 협상되는
그룹인 `X25519`, `Secp256r1` 및 `Secp384r1`에 대해 `true`를 반환합니다.
[`named_group_codepoints`](#references)를 참고하십시오.

## signature_algorithms 대 signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

*동일한 와이어 레이아웃*을 가지지만 ID가 서로 다른 두 확장입니다:

- `signature_algorithms`(13) — 상대방의 `CertificateVerify` 서명에 대해 피어가
  허용하는 목록입니다.
- `signature_algorithms_cert`(50) — *인증서 체인* 자체의 서명에 대해 피어가
  허용하는 목록입니다. 생략된 경우 다른 확장의 목록이 적용됩니다.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme`(`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3)은
`EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`,
`RsaPssPssSha256`, `Ed25519Scheme` 등의 배리언트와 `RsaPkcs1Sha256` 같은
인증서 전용 배리언트를 정의합니다. 어떤 스킴이 `CertificateVerify`에 적법한지는
TLS 1.2 이후 스킴인지(SHA-1 제외, RSA PKCS#1 v1.5 제외, `Unknown` 제외)
여부로 결정되며, `SignatureScheme.is_valid_for_certificate_verify()`가 이
필터를 강제합니다.

## 지원 버전 (§4.2.1) — 두 가지 전달자 {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3은 `0x0304`(`TLS_1_3`)이며, `ClientHello.legacy_version`은 항상
`0x0303`(`LEGACY_VERSION_TLS_1_2` 센티널)입니다. 협상된 버전은 이 확장에
위치합니다. `core.net.tls13.version`(§4.1.3)의 다운그레이드 센티널이 이
검사를 보완합니다: `DOWNGRADE_SENTINEL_TLS12`(`"DOWNGRD\x01"`)와
`DOWNGRADE_SENTINEL_TLS11`(`"DOWNGRD\x00"`)은 `ServerHello.random`의 마지막
8바이트에 위치하며 TLS 1.3 클라이언트가 이를 탐지하면 즉시 중단합니다.

## 사전 공유 키 (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk`는 재개 구조체(`PskIdentity`, `OfferedPsks`,
`encode_identities`, `encode_binders`, `encode_offered_psks`,
`derive_binder_key`, `compute_binder`, `verify_binder`,
`obfuscated_ticket_age`)를 담고 있습니다:

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← ID당 하나, HMAC-Hash 출력
    }
}
```

바인더 계산 (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)`는 바인더 블록 자체 직전까지의 모든 바이트를 가리킵니다.
`NewSessionTicket`에서 받은 티켓에는 `BinderFlavor.ResumptionBinder`를, 외부에서
프로비저닝된 PSK에는 `BinderFlavor.ExternalBinder`를 사용하십시오.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)`는 수동적 관찰자로부터
실제 벽시계 티켓 경과 시간을 숨기기 위해 `(elapsed_ms as
UInt32).wrapping_add(ticket_age_add)`를 계산합니다.

[`psk_extension_encode_kat`](#references) 및
[`binder_flavor_label`](#references)을 참고하십시오.

## 초기 데이터 (§4.2.10) — 세 가지 형태 {#early-data-4-2-10-three-forms}

하나의 확장 ID(42)가 세 가지 전달자 메시지에서 두 가지 와이어 형태로
나타납니다:

- **ClientHello + EncryptedExtensions:** 빈 본문(0바이트)이며
  `EarlyDataIndication.EarlyDataClient`로 디코딩됩니다.
- **NewSessionTicket:** 다음 재개 시 사용할 0-RTT 바이트 제한을 알리는 4바이트
  `max_early_data_size`(`UInt32` 빅 엔디언)입니다.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

[`nst_early_data_ext_kat`](#references) 및
[`early_data_budget`](#references)를 참고하십시오.

## QUIC 전송 매개변수 (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

확장 ID 57(`EXT_QUIC_TRANSPORT_PARAMETERS`)은
`core.net.quic.transport_params.encode`가 생성한 QUIC 전송 매개변수 와이어를
담는 불투명 바이트 문자열을 감쌉니다:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

TLS 계층은 바이트를 그대로 통과시키며, QUIC가 핸드셰이크 처리 중에 이를
파싱하고 검증합니다. [`quic_tp_record_size_ext_kat`](#references)를
참고하십시오.

## 레코드 크기 제한 (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

송신자가 수신할 의사가 있는 최대 레코드 평문 크기를 알립니다
(`Extension.RecordSizeLimitExt { limit }`). TLS 1.3 내부 평문 상한은
16384(2¹⁴)이며, 경고(alert) 크기 취약성을 피하기 위해 `limit`은 반드시
64 이상이어야 합니다. [`quic_tp_record_size_ext_kat`](#references)를
참고하십시오.

## 알 수 없는 확장 통과 전달 {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }`는
`core.net.tls13.handshake.extension`이 구조적으로 디코딩하지 않는 모든 확장
타입을 보존하여 GREASE 값과 인식되지 않은 피어 확장에 대한 상위 호환성을
지원합니다. 이 배리언트의 필드는 `core.net.tls13.handshake.extension`
비공개이며, 호출자는 `grease_extension`을 통해 GREASE 통과 전달 확장을
생성하거나 `decode_extension`에서 `Extension.Unknown` 값을 받아
`encode_extension`으로 그대로 전달합니다:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## 참고 자료 {#references}

- `vcs/specs/L2-standard/net/tls13/extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/extension_id_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/sni_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/alpn_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/supported_groups_versions_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/signature_algorithms_cert_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/key_share_extension_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_cookie_status_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_ke_mode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/post_handshake_auth_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/quic_tp_record_size_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/cert_compress_rfc8879.vr`
- `vcs/specs/L2-standard/net/tls13/grease_rfc8701.vr`
- `vcs/specs/L2-standard/net/tls13/named_group_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/signature_scheme_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
