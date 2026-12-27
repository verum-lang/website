---
sidebar_position: 3
title: "Phần mở rộng TLS 1.3 (RFC 8446 §4.2)"
description: "Danh mục phần mở rộng TLS 1.3 đầy đủ kèm bố cục đường truyền, quy tắc vật mang, GREASE, PSK, dữ liệu sớm và tham số giao vận QUIC."
status: unverified
status_detail: "Các bộ giải mã/mã hóa phần mở rộng và hàm trợ giúp GREASE được hiện thực trong core.net.tls13.handshake.{extension, grease, psk} và core.net.tls13.cert_compress; các bộ kiểm thử codepoint named_group, sig_scheme và version ở trạng thái ổn định trong khi các bộ kiểm thử phần mở rộng vẫn chưa được xác minh."
locale: "vi"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/vi/docs/stdlib/net/tls/extensions"
---

# Phần mở rộng TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` công khai kiểu tổng `Extension` và bộ codec nhận biết ngữ cảnh được dùng xuyên suốt các thông điệp bắt tay TLS 1.3. `decode_extensions_block(reader, ctx)` điều phối trên `ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`) để các phần mở rộng phụ thuộc ngữ cảnh (`supported_versions`, `key_share`, `early_data`) giải mã thành đúng biến thể vật mang của chúng.

Mỗi phần mở rộng bọc phần thân của nó trong một ID kiểu 16-bit big-endian và độ dài byte 16-bit:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Bắt đầu nhanh {#quick-start}

Tạo một phần mở rộng GREASE theo RFC 8701 và kiểm tra các nhóm định danh cùng lược đồ chữ ký TLS 1.3 được hỗ trợ mà không cần mở socket:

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

## Danh mục phần mở rộng {#extension-catalogue}

| ID | Tên | Vật mang | Codec / biểu diễn |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | Được giữ nguyên dưới dạng `Extension.Unknown` |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (cuối cùng), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` giữ nguyên `compress_certificate` (`27`), `pre_shared_key` (`41`) và `signed_certificate_timestamp` (`18`) dưới dạng tải trọng `Extension.Unknown` trong khi các codec chuyên dụng trong `core.net.tls13.cert_compress` và `core.net.tls13.handshake.psk` mã hóa và giải mã trực tiếp phần thân RFC 8879 và RFC 8446 §4.2.11 của chúng.

`core.net.tls13.handshake.grease.grease_extension(entropy)` chọn một trong 16 định danh GREASE RFC 8701 từ bốn bit thấp của đầu vào `UInt64` (ví dụ, `2` mã hóa thành `2a 2a 00 00`). Các phần mở rộng không xác định bảo toàn định danh và phần thân thô của chúng qua giải mã/tái mã hóa; phần thân bị cắt cụt trả về `CodecError.Truncated`.

## Chia sẻ khóa (§4.2.8) — ba vật mang {#key-share-4-2-8-three-carriers}

`key_share` có ba bố cục đường truyền phân biệt tùy thuộc vào thông điệp vật mang:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // lặp lại cho mỗi nhóm đề xuất

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // một phần chia sẻ được chọn duy nhất

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // không có vật liệu khóa
```

Các biến thể `Extension` tương ứng (các trường có phạm vi hiển thị `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) định nghĩa các codepoint cho `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) và `Unknown(UInt16)`. `NamedGroup.is_supported()` trả về `true` cho `X25519`, `Secp256r1` và `Secp384r1`; `LocalDhePool` và `compute_dhe` hiện thực hiện trao đổi khóa cho `X25519` và `Secp256r1` (truyền `Secp384r1` sẽ trả về `TlsError.IllegalParameter`).

## `signature_algorithms` so với `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Cả hai phần mở rộng dùng chung một bố cục đường truyền dưới các ID khác nhau:

- `signature_algorithms` (`13`) — các lược đồ được chấp nhận cho chữ ký `CertificateVerify` của đồng cấp.
- `signature_algorithms_cert` (`50`) — các lược đồ được chấp nhận cho chữ ký trên chính chuỗi chứng chỉ (mặc định về `signature_algorithms` khi vắng mặt).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) bao gồm `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, và các lược đồ chỉ dành cho chứng chỉ như `RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()` từ chối SHA-1, RSA PKCS#1 v1.5 và `Unknown`.

## `supported_versions` (§4.2.1) — hai vật mang {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 là `0x0304` (`TLS_1_3`), trong khi `ClientHello.legacy_version` vẫn là `0x0303` (`LEGACY_VERSION_TLS_1_2`). `core.net.tls13.version` cũng định nghĩa `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) và `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) cho phát hiện hạ cấp theo RFC 8446 §4.1.3.

## Khóa chia sẻ trước (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` công khai `PskIdentity`, `OfferedPsks`, `BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder` và `obfuscated_ticket_age`:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // một binder cho mỗi định danh, đầu ra HMAC-Hash
    }
}
```

Dẫn xuất binder (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` bao phủ mọi thứ tính đến ngay trước khối binders. Chọn `BinderFlavor.ResumptionBinder` cho các ticket phiên và `BinderFlavor.ExternalBinder` cho các PSK cấp từ bên ngoài. `obfuscated_ticket_age(elapsed_ms, ticket_age_add)` tính `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Dữ liệu sớm (§4.2.10) {#early-data-4-2-10}

Phần mở rộng ID `42` xuất hiện trên ba vật mang với hai dạng đường truyền:

- **`ClientHello` và `EncryptedExtensions`:** thân rỗng (0 byte), được biểu diễn dưới dạng `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket`:** trường `max_early_data_size` 4 byte big-endian (`UInt32`), quảng bá ngân sách byte 0-RTT tối đa cho nối lại phiên.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## Tham số giao vận QUIC (RFC 9001 §8.2) và giới hạn kích thước bản ghi (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`):** bọc chuỗi byte mờ do `core.net.quic.transport_params.encode` tạo ra và chuyển tiếp nguyên vẹn giữa quá trình bắt tay TLS 1.3 và QUIC.
- **`record_size_limit` (`28`):** mang giới hạn 16-bit (`Extension.RecordSizeLimitExt { limit }`), bị chặn trên bởi `16384` ($2^{14}$) và được khuyến nghị tối thiểu là `64` để tránh phân mảnh cảnh báo.

## Truyền qua phần mở rộng không xác định và GREASE {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` bảo toàn các phần mở rộng chưa nhận diện được nhằm phục vụ GREASE và khả năng tương thích tiến. Các trường của nó là riêng tư đối với `core.net.tls13.handshake.extension`; bên gọi khởi tạo giá trị GREASE bằng `grease_extension` hoặc truyền thẳng các giá trị `Extension.Unknown` đã giải mã vào `encode_extension`:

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

## Xem thêm {#see-also}

- [Tổng quan `core.net.tls13`](/vi/docs/stdlib/net/tls/) — bản đồ mô-đun và trạng thái tuân thủ.
- [Máy trạng thái bắt tay](/vi/docs/stdlib/net/tls/handshake) — cách các phần mở rộng điều khiển `ClientSm` và `ServerSm`.
- [Tham số giao vận QUIC](/vi/docs/stdlib/net/quic/transport-params) — định dạng đường truyền được mang bên trong phần mở rộng `57`.
