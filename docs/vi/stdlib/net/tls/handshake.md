---
sidebar_position: 2
title: "Bắt tay TLS 1.3 (RFC 8446 §4)"
description: "Máy trạng thái bắt tay phía máy khách và máy chủ định kiểu trạng thái, bố cục thông điệp, gộp băm bản ghi tiến trình và xác minh vé phiên."
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} và bộ kiểm thử tổng thể tls13 đạt dưới trình thông dịch; core-tests/net/tls13/handshake/client_sm vẫn chưa được xác minh và mức tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/vi/docs/stdlib/net/tls/handshake"
---

# Bắt tay TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` định nghĩa các thông điệp, bộ mã hóa/giải mã (codec), hàm băm bản ghi tiến trình (transcript hash) và máy trạng thái máy khách/máy chủ của một phiên bắt tay TLS 1.3. Máy khách tiêu thụ từng thông điệp bắt tay đã giải mã qua `ClientSm.on_handshake` và trả về trạng thái tiếp theo cùng một `StepOutput` (hoặc một `TlsError`).

## Bắt đầu nhanh {#quick-start}

Khởi tạo và kiểm tra hợp lệ một mục định danh khóa chia sẻ trước (PSK) TLS 1.3 cho việc tiếp tục phiên:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Máy trạng thái định kiểu {#typed-state-machine}

Mỗi nhánh `ClientSm` nắm giữ chính xác trạng thái cần thiết cho thông điệp bắt tay hợp lệ kế tiếp:

```verum
// Mỗi nhánh đều mang hậu tố `Sm` để các biến thể kiểu tổng không xung đột
// với các kiểu bản ghi trạng thái nền tảng.
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

- `ClientSm.start()` lấy các cặp khóa tạm thời từ `LocalDhePool`. Các ứng dụng tự cung cấp sinh khóa truyền một `&mut dyn DhePool` vào `start_with_key_pool`. `DheKeyPair.from_x25519_secret` dẫn xuất nửa công khai từ một khóa riêng mới do bên gọi cung cấp.
- `ServerConfig.new` nhận một chuỗi chứng chỉ DER ưu tiên chứng chỉ lá trước (leaf-first), một `Heap<dyn CertSigner>`, một `Heap<dyn DhePool>`, các giá trị `NamedGroup` được chấp nhận, các ưu tiên ALPN và các giá trị `CipherSuite`. Mỗi lần bắt tay rút một `ServerHello.random` mới và yêu cầu cặp khóa tạm thời riêng từ nhóm đã cấu hình.
- `ServerSm` tiêu thụ một `ClientHello`, phát ra loạt thông điệp máy chủ (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`), và xác minh thông điệp `Finished` của máy khách trước khi chuyển sang phiên đã kết nối.

:::note{title="Ghi chú trình thông dịch cho các handle CertSigner động"}
Trình thông dịch hiện báo lỗi khi giải phóng handle sở hữu cuối cùng tới một `CertSigner` được cài đặt động.
:::

## Bảng thông điệp bắt tay {#handshake-message-table}

| Mã loại | Thông điệp | Mô-đun | Mục RFC 8446 |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash` (tổng hợp HRR) | `handshake.transcript` | §4.4.1 |

Mọi thông điệp bắt tay đều dùng lớp bọc 4 byte chung:

```text
[msg_type u8] [length u24] [body ...]
```

Các hàm trợ giúp có tiền tố độ dài (`vec_u8`, `vec_u16`, `vec_u24` trong `handshake.codec`) dành trước không gian tiền tố trong bộ đệm đầu ra và điền ngược lại độ dài sau khi closure ghi đồng bộ trả về; một phần thân vượt quá độ rộng tiền tố trả về `CodecError.Overflow`, và một trình ghi thất bại sẽ để lại các byte đã ghi trong bộ đệm.

### Đề nghị PSK và phân giải SNI {#psk-offers-and-sni-resolution}

- **Đề nghị PSK (`handshake.psk`)**: khởi tạo từng danh tính qua `PskIdentity.new(identity, age)` (1–65.535 byte) và ghép các đề nghị bằng `OfferedPsks.new(identities, binders)`. `encode_binders` phát ra độ dài 1 byte cho mỗi binder dài 32–255 byte. Đề nghị rỗng, binder ngắn hơn 32 byte, hoặc số lượng không khớp sẽ thất bại với `CodecError.InvalidValue`.
- **Phân giải SNI (`handshake.sni_resolver`)**: cấu hình `ExactMatchResolver` bằng `with_exact(host, identity)`, `with_wildcard(pattern, identity)` (mẫu phải bắt đầu bằng `*.`), và `with_default(identity)`, ghép cặp chuỗi lá-trước với một trình ký qua `ServerIdentity.new(chain, signer)`. Tên máy chủ khớp chính xác được ưu tiên hơn ký tự đại diện một nhãn, và ký tự đại diện được ưu tiên hơn mặc định; tên không khớp hoặc vắng mặt trả về `SniResolveError.NoMatch` hoặc `SniResolveError.NoSniProvided`.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // tương thích middlebox (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Các yêu cầu tương thích middlebox được điền bởi `ClientSm` và được kiểm chứng trên `ServerHello` (`encode_client_hello` ghi các trường đúng như được cung cấp):

- `legacy_version` luôn là `0x0303`; TLS 1.3 (`0x0304`) được thương lượng trong phần mở rộng `supported_versions`.
- `legacy_compression_methods` luôn là `[0x00]`.
- `legacy_session_id` được máy chủ phản hồi lại trong `legacy_session_id_echo`.

## `ServerHello`, `HelloRetryRequest` và các điểm canh hạ cấp {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` và `HelloRetryRequest` dùng chung bố cục trên đường truyền. Máy chủ báo hiệu thử lại bằng cách đặt `ServerHello.random` thành mã băm SHA-256 32 byte cố định của `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Dùng `is_hello_retry_request(&server_hello)` để phân biệt một HRR với một `ServerHello` thông thường.

Theo RFC 8446 §4.1.3, một máy chủ hỗ trợ TLS 1.3 nhưng đang thương lượng TLS 1.2 hoặc 1.1 sẽ đặt một điểm canh (sentinel) 8 byte ở cuối `ServerHello.random`:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` phát hiện một trong hai điểm canh và hủy bỏ với `TlsError.ProtocolVersion`.

## Băm bản ghi tiến trình (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` tích lũy mọi byte thông điệp bắt tay từ `ClientHello1` trở đi. `Transcript.snapshot()` trả về một `List<Byte>` sở hữu gồm 32 byte cho `HashKind.Sha256` hoặc 48 byte cho `HashKind.Sha384` mà không làm biến đổi bộ băm đang chạy. Khi gặp `HelloRetryRequest`, `Transcript.reseed_for_hrr()` thay thế bộ băm đang chạy bằng một thực thể mới được gieo hạt từ khung `message_hash` tổng hợp:

```text
bản ghi tiến trình mới := type(254) || length(hash_len) || Hash(ClientHello1)
```

## MAC `Finished` (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(mọi thứ tính đến lúc này))
```

`base_key` là bí mật lưu lượng bắt tay của bên ghi (`client_handshake_traffic_secret` hoặc `server_handshake_traffic_secret`). Cả hai máy trạng thái đều kiểm chứng chính xác độ dài mã băm và so sánh `verify_data` trong thời gian hằng. Sau khi xác minh `Finished` của máy khách, `ServerSm` chia sẻ phiên đã thương lượng với đầu ra hoàn tất của nó để các bí mật lưu lượng ứng dụng vẫn khả dụng sau khi máy trạng thái được giải phóng.

## `Certificate` và `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

Sau khi xử lý một thông điệp `Certificate` của máy chủ, `WaitCertVerify.received_certificate()` mượn chứng chỉ lá đã phân tích và `received_chain_der()` mượn các mục DER thô theo thứ tự trên đường truyền. Quá trình xác thực đối tác chưa hoàn tất cho đến khi `CertificateVerify`, xác thực chuỗi tin cậy/tên máy chủ, và `Finished` đều thành công; `StepOutput.is_connected()` báo cáo khi quá trình bắt tay đã hoàn tất.

Để mã hóa một chuỗi máy chủ, hãy truyền các mục DER theo thứ tự lá-trước tới `CertificateMessage.server_chain`, vốn phát ra một ngữ cảnh yêu cầu rỗng và các phần mở rộng rỗng cho từng mục.

`CertificateVerify` ký nội dung sau:

```text
64 * 0x20 (dấu cách ASCII)
|| context_string
|| 0x00
|| Transcript-Hash(tính đến và bao gồm cả Certificate)
```

Các chuỗi ngữ cảnh là `"TLS 1.3, server CertificateVerify"` (máy chủ tới máy khách) và `"TLS 1.3, client CertificateVerify"` (máy khách tới máy chủ). Theo RFC 8446 §4.4.3, SHA-1 và RSA PKCS#1 v1.5 bị cấm trong `CertificateVerify`; `SignatureScheme.is_valid_for_certificate_verify()` thực thi quy tắc này.

## Luồng trao đổi 1-RTT đầy đủ {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [các phần mở rộng grease]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [tùy chọn ChangeCipherSpec tương thích middlebox]
-> Finished
-> (dữ liệu ứng dụng)

<- NewSessionTicket * N
```

## Thông điệp sau bắt tay và tiếp tục phiên qua vé {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: xoay vòng khóa lưu lượng ứng dụng qua `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` nhận một dấu thời gian Unix không dấu (giây) làm đối số cuối cùng, xác thực thời gian sống, mặt nạ tuổi, thời điểm phát hành và giới hạn dữ liệu sớm bên trong vé được mã hóa bằng entropy mới từ hệ điều hành (đóng an toàn khi lỗi entropy), và từ chối `lifetime_seconds > 604_800` (7 ngày) bằng `IssueError.Ticket(TicketError.MalformedTicket)` (thời gian sống `0` tắt tính năng tiếp tục phiên).
- **Trạng thái tiếp tục phía máy khách (`handshake.resumption`)**: `client_session_from_nst` dựng một `ClientSession` ghi nhận thời gian nhận đơn điệu cục bộ; `offer_identity(now)` tính danh tính mờ đục và tuổi vé đã làm nhiễu.
- **Xác minh PSK phía máy chủ (`handshake.resume_verify`)**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` trả về `Result<ResumedSession, ResumeVerifyError>`, phơi bày `selected_identity()` (chỉ số từ 0) và `early_data_limit()`. Độ lệch tuổi quá 10 giây cho phép tiếp tục 1-RTT với giới hạn dữ liệu sớm bằng không; chỉ chỉ số danh tính `0` mới được phép nhận dữ liệu sớm, và máy chủ vẫn phải thực thi bảo vệ chống phát lại (`core.net.tls13.handshake.zero_rtt_antireplay`). Sai lệch binder thất bại với `ResumeVerifyError.BinderMismatch`, và các vé hết hạn, ghi ngày tương lai hoặc vé cũ chưa xác thực đều bị bỏ qua.

## Xem thêm {#see-also}

- [Tổng quan `core.net.tls13`](/vi/docs/stdlib/net/tls/) — bản đồ mô-đun và bảng tuân thủ.
- [Phần mở rộng (RFC 8446 §4.2)](/vi/docs/stdlib/net/tls/extensions) — ngữ cảnh vật mang và định dạng trên đường truyền.
- [Lịch trình khóa (RFC 8446 §7)](/vi/docs/stdlib/net/tls/keyschedule) — chuỗi dẫn xuất bí mật.
- [Tầng bản ghi (RFC 8446 §5)](/vi/docs/stdlib/net/tls/record-layer) — đóng khung AEAD và `HandshakeReassembler`.
