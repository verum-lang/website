---
sidebar_position: 1
title: core.net.tls13 — TLS 1.3
description: "Cài đặt thuần Verum của RFC 8446, RFC 8449 và RFC 8879 với các pha bắt tay định kiểu, lịch trình khóa HKDF tuyến tính và các nguyên thủy X25519/Ed25519 thuần Verum."
status: partial
status_detail: "Các mô-đun con về codepoint (alert, cipher_suite, named_group, sig_scheme, version) ổn định dưới trình thông dịch; các bộ kiểm thử tổng thể tls13, cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} và session.state có độ bao phủ một phần dưới trình thông dịch; mức tương đương AOT gốc cần được kiểm chứng riêng."
locale: "vi"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/vi/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` là bộ máy giao thức TLS 1.3 bằng Verum thuần túy (**Ring 5 — domain** trong `core/rings.toml`). Mô-đun này làm nền tảng cho mặt tiền luồng cấp cao [`core.net.tls`](/vi/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` và `SystemCerts` với khả năng nạp `SSL_CERT_FILE` và gói CA của nền tảng) mà không cần các thư viện TLS C bên ngoài.

## Chọn tầng TLS 1.3 {#choosing-a-tls13-layer}

| Nhu cầu | Mô-đun | Các kiểu & điểm vào chính |
| --- | --- | --- |
| Socket TLS client/server cấp cao với CA gốc của hệ thống | [`core.net.tls`](/vi/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Phiên client/server sans-I/O định kiểu (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Máy trạng thái bắt tay RFC 8446 trực tiếp, phần mở rộng và định tuyến SNI | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Lịch trình khóa HKDF tuyến tính và băm bản ghi phiên (transcript) | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Bảo vệ bản ghi, đóng khung và thương lượng mã hóa/nhóm/chữ ký | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| Dữ liệu sớm 0-RTT, ticket phiên và chống phát lại | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Bắt đầu nhanh {#quick-start}

Thương lượng bộ mã hóa TLS 1.3 và kiểm chứng khả năng ký Ed25519 mà không cần mở socket mạng:

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## Tuân thủ đặc tả {#specification-alignment}

| Đặc tả | Tiêu đề | Phạm vi |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Tầng bản ghi, máy trạng thái bắt tay, lịch trình khóa HKDF, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Đối chiếu vết bắt tay ở mức đường truyền |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Phần mở rộng `record_size_limit` |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Các hàm trợ giúp làm trơn tính mở rộng |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | Phần mở rộng `compress_certificate` và thông điệp chứng chỉ nén |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Nguyên thủy dẫn xuất lịch trình khóa |

TLS 1.3 trong Verum nhấn mạnh hai tính chất cấu trúc:

1. **Pha phiên và bắt tay định kiểu** — `TlsClient<Phase>` và `TlsServer<Phase>` mang pha vòng đời của chúng (`Handshaking`, `Established`, `Closed`) ở cấp độ kiểu, và `ClientSm` / `ServerSm` mã hóa từng bước bắt tay RFC 8446 thành một biến thể trạng thái tường minh.
2. **Lịch trình khóa phân tầng và bản ghi phiên đơn điệu** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` và `TrafficSecret` là các kiểu phân biệt tiêu thụ ảnh chụp của `Transcript`, ngăn chặn việc dùng nhầm bí mật giữa các giai đoạn.

## Bản đồ mô-đun {#module-map}

| Mối quan tâm | Mô-đun | Các kiểu & hàm chính |
| --- | --- | --- |
| Tầng bản ghi | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Lịch trình khóa | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Máy trạng thái bắt tay | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (bí danh của `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Phiên định kiểu | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Bộ mã hóa | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Nhóm định danh | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Lược đồ chữ ký | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Phần mở rộng | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Cảnh báo & lỗi | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT & nối lại phiên | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Chống phát lại | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| Định tuyến SNI | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Nén chứng chỉ | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` và các hàm trợ giúp codepoint RFC 8701 |

## Luồng phiên định kiểu {#typed-session-flow}

Xây dựng cấu hình client với một `TrustStore` của ứng dụng, một giá trị CSPRNG 32 byte mới cho `ClientHello.random`, cùng các nhóm định danh, bộ mã hóa, lược đồ chữ ký và giao thức ALPN được đề xuất:

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` bắt đầu bắt tay và trả về `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` mang các byte bắt tay `ClientHello` gửi đi. Nạp từng thông điệp bắt tay giải mã được từ đồng cấp vào `progress(self, &inbound) -> Result<Progress, TlsError>` (tiêu thụ handle hiện tại). Gọi `take_pending()` trên phiên được trả về bên trong `Progress.Continue` hoặc `Progress.Done` để rút các byte bắt tay gửi đi đang xếp hàng một lần; lượt gửi cuối của client mang `Finished`, vốn được tầng bản ghi bảo vệ dưới khóa lưu lượng bắt tay client trước khi gửi dữ liệu ứng dụng ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

Một `TlsClient<Established>` hoặc `TlsServer<Established>` đã thiết lập công khai `write(&mut self, data: &[Byte])` và `recv(&mut self, wire: &[Byte])`. `TlsServer<Closed>.connected_summary()` mượn tóm tắt thương lượng trong suốt vòng đời của máy chủ đã đóng. Cả trao đổi khóa X25519 lẫn ký/xác minh Ed25519 (`core.security.ecc.ed25519`) đều chạy bằng Verum thuần túy mà không cần thư viện mật mã C bên ngoài.

## Lịch trình khóa (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Lịch trình khóa là một chuỗi HKDF tuyến tính với các kiểu phân biệt cho từng giai đoạn để nhầm lẫn bí mật chéo giai đoạn bị từ chối ngay tại thời điểm biên dịch:

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`, `HandshakeSecret`, `MasterSecret` và `TrafficSecret` nằm trong `core.net.tls13.keyschedule.schedule` và hỗ trợ cả `HashKind.Sha256` lẫn `HashKind.Sha384`.

## Các bất biến giao thức {#protocol-invariants}

Kiến trúc mô-đun cưỡng chế các bất biến cốt lõi của RFC 8446 này trên các kiểu và codec của nó:

| Bất biến | Được cưỡng chế trong |
| --- | --- |
| Bộ đếm thứ tự AEAD theo từng chiều tăng đơn điệu và đóng khi lỗi tại ngưỡng tràn `UInt64` | `core.net.tls13.record.aead` (`AeadState`) |
| Nonce AEAD mỗi bản ghi bằng IV tĩnh 12 byte XOR với bộ đếm thứ tự 64 bit big-endian (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` phân biệt và khác rỗng; SHA-1 và RSA PKCS#1 v1.5 bị từ chối cho `CertificateVerify` | `core.net.tls13.sig_scheme` |
| Mỗi `CipherSuite` ánh xạ rõ ràng tới cặp `(AeadKind, HashKind)` RFC 8446 của nó | `core.net.tls13.cipher_suite` |
| `Transcript` mở rộng đơn điệu và gieo lại qua `message_hash` tổng hợp khi gặp HelloRetryRequest (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Các giá trị canh hạ cấp (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) hủy bỏ các phiên bắt tay bị hạ cấp (§4.1.3) | `core.net.tls13.version` & `client_sm` |
| `ReplayCache` bộ lọc Bloom xoay vòng hai ngăn bao phủ toàn bộ cửa sổ tươi mới với vùng chồng lấn ân hạn (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Xác minh MAC thời gian hằng cho `Finished` và các binder PSK | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Xử lý bộ đệm bí mật"}
`SecretBytes` bọc `List<Byte>` như một vật mang bí mật có định kiểu; việc xóa về 0 tự động khi hủy (drop) chưa được trình biên dịch phát sinh, vì vậy các bên gọi có yêu cầu xóa sạch bộ nhớ nghiêm ngặt nên ghi đè các bộ đệm nhạy cảm một cách tường minh trước khi hủy chúng.
:::

## 0-RTT và nối lại phiên {#0-rtt-and-session-resumption}

Sau khi nhận `Finished` của client, máy chủ có thể phát hành một hoặc nhiều thông điệp `NewSessionTicket` thông qua `core.net.tls13.handshake.ticket_issuer`. Trên một client đã thiết lập, `recv` phơi bày sự kiện hậu bắt tay mới nhất thông qua `last_post_handshake()`. Khi lời gọi đó trả về `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`, hãy nhận quyền sở hữu ticket trước khi xử lý thông điệp hậu bắt tay tiếp theo hoặc gọi `close()` (lệnh này chuyển sang `TlsClient<Closed>`, nơi `last_post_handshake()` không còn được phơi bày).

`TlsClient.new(config)` luôn bắt đầu một phiên bắt tay 1-RTT mới; một hàm tạo client nối lại công khai trình bày ticket đã lưu và gửi dữ liệu ứng dụng sớm hiện chưa được công khai trên `TlsClient`. Xác minh PSK phía máy chủ (`core.net.tls13.handshake.resume_verify.verify_offered_psks`) và chống phát lại 0-RTT (`ReplayCache` bộ lọc Bloom xoay vòng và theo dõi ticket dùng một lần) khả dụng dưới dạng các thành phần sans-I/O.

## Xác thực hậu bắt tay & giảm tải kTLS {#post-handshake-authentication-ktls-offload}

- **Xác thực hậu bắt tay (RFC 8446 §4.6.2):** `core.net.tls13.handshake.extension` mô hình hóa phần mở rộng đường truyền `Extension.PostHandshakeAuthExt` (ID 49) và `core.net.tls13.handshake.messages` mã hóa/giải mã `CertificateRequest` (kiểu 13). Tái xác thực client hậu bắt tay tự động chưa được nối vào `TlsClient`/`TlsServer`.
- **Giảm tải Kernel TLS (kTLS):** kTLS được phơi bày trên lớp bọc luồng [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/vi/docs/stdlib/net#tls-transport) thay vì bên trong `core.net.tls13.record`. Sau khi bắt tay TLS 1.3 hoàn tất trên một socket Linux, `enable_ktls` cài đặt các khóa lưu lượng đã thương lượng vào socket nhân để các thao tác đọc và ghi sau đó chuyển giao AEAD cho nhân trong khi vẫn giữ logic bắt tay, cập nhật khóa và cảnh báo trong Verum.

## Các trang chuyên sâu {#deep-dive-pages}

- [Máy trạng thái bắt tay (RFC 8446 §4)](/vi/docs/stdlib/net/tls/handshake) — tiến trình `ClientSm` / `ServerSm`, thông điệp bắt tay, gập bản ghi phiên, gieo lại HRR, MAC `Finished`, `CertificateVerify` và xác minh ticket nối lại.
- [Phần mở rộng (RFC 8446 §4.2)](/vi/docs/stdlib/net/tls/extensions) — danh mục phần mở rộng kèm bố cục đường truyền, ngữ cảnh vật mang, GREASE, PSK, dữ liệu sớm và tham số giao vận QUIC.
- [Lịch trình khóa (RFC 8446 §7)](/vi/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, dẫn xuất early/handshake/master, khóa lưu lượng và xoay vòng `KeyUpdate`.
- [Tầng bản ghi (RFC 8446 §5)](/vi/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, đệm văn bản thuần bên trong, đóng gói/mở `AeadState`, tạo nonce và `HandshakeReassembler`.

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.net.tls13` (tổng thể) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` & `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## Xem thêm {#see-also}

- [`core.net.tls`](/vi/docs/stdlib/net#tls-transport) — `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` và `enable_ktls` cấp cao.
- [`core.net.quic`](/vi/docs/stdlib/net/quic/) — QUIC mang `core.net.tls13.handshake` bên trong các khung `CRYPTO`.
- [`core.net.h3`](/vi/docs/stdlib/net/http3/) — HTTP/3 thương lượng qua ALPN xếp lớp trên QUIC.
- [`core.security`](/vi/docs/stdlib/security/overview) — X.509 `TrustStore.verify`, AEAD, đường cong và nguyên thủy HKDF.
