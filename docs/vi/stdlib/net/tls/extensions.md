---
sidebar_position: 3
title: Phần mở rộng TLS 1.3 (RFC 8446 §4.2)
description: Danh mục phần mở rộng đầy đủ kèm bố cục trên dây, quy tắc vật mang và KAT chính xác từng byte.
locale: "vi"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/vi/docs/stdlib/net/tls/extensions"
---

# Phần mở rộng TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` phơi bày kiểu tổng `Extension` và bộ codec
nhận biết ngữ cảnh được tầng bắt tay TLS 1.3 sử dụng.
`decode_extensions_block(reader, ctx)` điều phối dựa trên vật mang
`ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`) để các phần mở rộng phụ thuộc
ngữ cảnh (`supported_versions`, `key_share` và `early_data`) giải mã thành đúng
biến thể vật mang.

Mỗi phần mở rộng bọc phần thân của nó trong tiền tố độ dài `u16`:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Danh mục phần mở rộng {#extension-catalogue}

| ID | Tên | Vật mang | Codec | KAT |
|---:|------|----------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | gián tiếp qua [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | hằng số + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (cuối cùng), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` bảo toàn `compress_certificate` (27), `pre_shared_key`
(41) và `signed_certificate_timestamp` (18) dưới dạng tải trọng
`Extension.Unknown`, trong khi các codec chuyên biệt trong
`core.net.tls13.cert_compress` và `core.net.tls13.handshake.psk` trực tiếp mã
hóa và giải mã phần thân theo RFC 8879 và RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` chọn một trong
16 định danh GREASE bằng cách sử dụng bốn bit thấp của đầu vào `UInt64`. Ví dụ:
đầu vào `2` mã hóa thành `2a 2a 00 00`, gồm một định danh theo sau bởi phần thân
độ dài không. Bộ giải mã phần mở rộng bảo toàn định danh và phần thân của một
phần mở rộng không xác định khi mã hóa lại. Phần thân bị cắt cụt sẽ trả về
`CodecError.Truncated`.

## Chia sẻ khóa (§4.2.8) — ba vật mang {#key-share-4-2-8-three-carriers}

Phần mở rộng `key_share` có ba dạng trên dây khác biệt về cấu trúc tùy theo vật
mang:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← lặp lại cho mỗi nhóm được chào

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← một chia sẻ duy nhất được chọn

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← không có vật liệu khóa
```

Các biến thể ADT (các trường có khả năng hiển thị `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) định nghĩa các điểm
mã cho `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`),
`Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072`
(`0x0101`), `Ffdhe4096` (`0x0102`) và `Unknown(UInt16)`.
`NamedGroup.is_supported()` trả về `true` cho các nhóm được đàm phán chủ động:
`X25519`, `Secp256r1` và `Secp384r1`. Xem
[`named_group_codepoints`](#references).

## Thuật toán chữ ký so với signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Hai phần mở rộng có *bố cục trên dây giống hệt nhau* nhưng khác ID:

- `signature_algorithms` (13) — danh sách chấp nhận của đối tác đối với chữ ký
  `CertificateVerify` của bên kia.
- `signature_algorithms_cert` (50) — danh sách chấp nhận của đối tác đối với các
  chữ ký trên chính *chuỗi chứng chỉ*. Nếu vắng mặt, danh sách của phần mở rộng
  kia được áp dụng.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) định nghĩa các
biến thể bao gồm `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`,
`RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, và các biến thể chỉ dành
cho chứng chỉ như `RsaPkcs1Sha256`. Một lược đồ là hợp lệ cho
`CertificateVerify` khi và chỉ khi nó thuộc hậu TLS 1.2 (không có SHA-1, không
có RSA PKCS#1 v1.5 và không phải `Unknown`);
`SignatureScheme.is_valid_for_certificate_verify()` thực thi bộ lọc này.

## Phiên bản được hỗ trợ (§4.2.1) — hai vật mang {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 là `0x0304` (`TLS_1_3`); `ClientHello.legacy_version` luôn là `0x0303`
(dấu hiệu `LEGACY_VERSION_TLS_1_2`). Phiên bản được đàm phán nằm trong phần mở
rộng này. Các dấu hiệu hạ cấp trong `core.net.tls13.version` (§4.1.3) bổ sung
cho bước kiểm tra: `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) và
`DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) nằm trong 8 byte cuối của
`ServerHello.random` và kích hoạt ngắt kết nối khi máy khách TLS 1.3 phát hiện ra.

## Khóa chia sẻ trước (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` mang các cấu trúc nối lại phiên (`PskIdentity`,
`OfferedPsks`, `encode_identities`, `encode_binders`, `encode_offered_psks`,
`derive_binder_key`, `compute_binder`, `verify_binder`,
`obfuscated_ticket_age`):

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← một binder cho mỗi định danh, đầu ra HMAC-Hash
    }
}
```

Tính toán binder (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` là toàn bộ phần dữ liệu đứng trước và loại trừ chính khối
binders. Sử dụng `BinderFlavor.ResumptionBinder` cho các vé từ
`NewSessionTicket`, và `BinderFlavor.ExternalBinder` cho các PSK được cấp phát
từ bên ngoài.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` tính
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` để che giấu tuổi vé theo
đồng hồ thực đối với bên nghe lén thụ động.

Xem [`psk_extension_encode_kat`](#references) và
[`binder_flavor_label`](#references).

## Dữ liệu sớm (§4.2.10) — ba dạng {#early-data-4-2-10-three-forms}

Một ID phần mở rộng duy nhất (42) xuất hiện trên ba thông điệp vật mang với hai
hình dạng trên dây:

- **ClientHello + EncryptedExtensions:** thân rỗng (0 byte), giải mã thành
  `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket:** `max_early_data_size` 4 byte (`UInt32` big-endian) công
  bố giới hạn byte 0-RTT cho lần nối lại tiếp theo.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Xem [`nst_early_data_ext_kat`](#references) và
[`early_data_budget`](#references).

## Tham số truyền tải QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

Phần mở rộng ID 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) bọc một chuỗi byte mờ chứa
dữ liệu trên dây của các tham số truyền tải QUIC do
`core.net.quic.transport_params.encode` tạo ra:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

Tầng TLS truyền nguyên vẹn các byte này qua; QUIC phân tích cú pháp và xác thực
chúng trong quá trình xử lý bắt tay. Xem [`quic_tp_record_size_ext_kat`](#references).

## Giới hạn kích thước bản ghi (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Công bố kích thước bản rõ bản ghi tối đa mà bên gửi sẵn sàng nhận
(`Extension.RecordSizeLimitExt { limit }`). Trần bản rõ bên trong của TLS 1.3
là 16384 (2¹⁴); `limit` BẮT BUỘC tối thiểu là 64 để tránh sự mong manh do kích
thước cảnh báo. Xem [`quic_tp_record_size_ext_kat`](#references).

## Chuyển tiếp phần mở rộng không xác định {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` bảo toàn bất kỳ loại
phần mở rộng nào mà `core.net.tls13.handshake.extension` không giải mã theo cấu
trúc, hỗ trợ các giá trị GREASE và khả năng tương thích tiến với các phần mở
rộng không nhận dạng được từ đối tác. Các trường của nó là riêng tư trong
`core.net.tls13.handshake.extension`; phía gọi tạo phần mở rộng chuyển tiếp
GREASE thông qua `grease_extension` hoặc nhận các giá trị `Extension.Unknown` từ
`decode_extension` rồi truyền tiếp chúng sang `encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Tài liệu tham chiếu {#references}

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
