---
sidebar_position: 2
title: Bắt tay TLS 1.3 (RFC 8446 §4)
description: Máy trạng thái bắt tay phía máy khách và máy chủ có kiểu trạng thái, bố cục thông điệp và gộp bản ghi tiến trình.
locale: "vi"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/vi/docs/stdlib/net/tls/handshake"
---

# Bắt tay TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` định nghĩa các thông điệp và trạng thái của một quá
trình bắt tay TLS 1.3. Máy khách tiêu thụ từng thông điệp bắt tay đã giải mã qua
`ClientSm.on_handshake` và trả về trạng thái tiếp theo hoặc một lỗi TLS.

## Máy trạng thái định kiểu {#typed-state-machine}

Trạng thái máy khách mang theo dữ liệu cần thiết cho thông điệp kế tiếp.

```verum
// Mỗi nhánh đều mang hậu tố `Sm` — các tên trần là kiểu bản ghi
// trạng thái, và các nhánh của kiểu tổng không được xung đột với chúng.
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

`ClientSm.start()` lấy các cặp khóa tạm thời từ `LocalDhePool`. Một ứng dụng có
nguồn khóa tạm thời riêng có thể truyền một `DhePool` vào `start_with_key_pool`.
`DheKeyPair.from_x25519_secret` dẫn xuất nửa công khai từ một khóa riêng mới do
phía gọi cung cấp. Máy khách gửi từng phần chia sẻ công khai và giữ lại nửa
riêng tư tương ứng cho ServerHello. Khi X25519 được chọn, máy khách QUIC có thể
phát ra lượt gửi Initial chứa TLS ClientHello, giá trị ngẫu nhiên 32 byte và
phần chia sẻ công khai X25519 dài 32 byte. Đường dẫn này chạy trong trình thông
dịch từ mã nguồn và mã byte đã tuần tự hóa.

`ServerConfig.new` nhận một chuỗi chứng chỉ DER xếp lá trước (leaf-first), một
`Heap<dyn CertSigner>`, một `Heap<dyn DhePool>`, các nhóm được chấp nhận, các ưu
tiên ALPN và các bộ mật mã. Mỗi lần bắt tay máy chủ rút ra một
`ServerHello.random` mới. Các kết nối dùng chung một chính sách sử dụng cùng
bộ ký và yêu cầu nhóm được cấu hình cấp cặp khóa tạm thời riêng cho mình. Khóa
trên nhóm chỉ bao phủ đúng yêu cầu đó.

`ServerSm` chờ ClientHello, tạo lượt gửi phản hồi của nó và xác minh Finished
của máy khách trước khi báo cáo một phiên đã kết nối.

## Bảng thông điệp bắt tay {#handshake-message-table}

| Mã loại | Thông điệp | Mô-đun | KAT |
|:---------:|---------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | tương tự | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | tương tự | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | tương tự | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | tương tự | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | tương tự | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | tương tự | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | tương tự | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | tương tự | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | tương tự | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (tổng hợp, §4.4.1) | tương tự | [`derive_secret_label_bytes`](#references) |

Mỗi thông điệp mã hóa với một lớp bọc 4 byte chung:

```
[msg_type u8] [length u24] [body ...]
```

Chu trình khứ hồi mã hóa → giải mã được kiểm chứng trong
[`handshake_roundtrip`](#references) cho toàn bộ 10 biến thể được phát ra.

Bộ mã hóa đặt trước chỗ độ dài trong đầu ra và điền vào sau khi phần thân
thành công. Một bộ ghi bị lỗi vẫn giữ lại các byte mà nó đã nối vào trước đó.
Phần thân quá lớn so với tiền tố sẽ trả về `CodecError.Overflow`. Các hàm công
khai `vec_u8`, `vec_u16` và `vec_u24` yêu cầu một bộ ghi đồng bộ.

Đối với đề nghị PSK, hãy khởi tạo từng định danh bằng
`PskIdentity.new(identity, age)`, rồi truyền các định danh cùng các binder
tương ứng của chúng vào `OfferedPsks.new`. Cả hai hàm dựng đều trả về
`Result<..., CodecError>`. Một định danh chứa từ 1–65.535 byte.
`encode_binders` ghi một byte độ dài cho mỗi binder dài 32–255 byte. Đề nghị
rỗng, binder ngắn hơn 32 byte, hoặc số lượng định danh và binder không khớp sẽ
bị từ chối với `CodecError.InvalidValue`.

Cấu hình `ExactMatchResolver` từ `core.net.tls13.handshake.sni_resolver` bằng
`with_exact(host, identity)`, `with_wildcard(pattern, identity)` và
`with_default(identity)`. Mỗi phương thức trả về bộ phân giải đã cấu hình; mẫu
ký tự đại diện phải bắt đầu bằng `*.`, nếu không `with_wildcard` sẽ giữ nguyên
bộ phân giải. `ServerIdentity.new(chain, signer)` giữ chuỗi chứng chỉ xếp lá
trước và hậu phương ký cùng nhau. Tên máy chủ khớp chính xác được ưu tiên hơn
ký tự đại diện (vốn khớp với một nhãn không rỗng). Giá trị mặc định bao phủ
các tên không khớp hoặc vắng mặt. Bộ phân giải không có mục khớp hoặc giá trị
mặc định trả về `SniResolveError.NoMatch` hoặc `SniResolveError.NoSniProvided`.

Trình thông dịch hiện báo lỗi khi giải phóng tay cầm sở hữu cuối cùng tới một
`CertSigner` được cài đặt động.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← tương thích middlebox (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Các điểm bẫy khi đi qua middlebox được tích hợp sẵn trong bộ mã hóa:

- `legacy_version` luôn là `0x0303`; phiên bản thực nằm trong phần mở rộng
  `supported_versions`.
- `legacy_compression_methods` luôn là `[0x00]`.
- `legacy_session_id` được máy chủ phản hồi lại trong
  `legacy_session_id_echo`; giá trị 32 byte là điển hình.

## ServerHello và HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello và HRR dùng chung hình dạng trên dây. Máy chủ báo hiệu "yêu cầu thử
lại" bằng cách đặt trường `random` thành giá trị băm SHA-256 32 byte cố định
của `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Phát hiện phía máy khách: so sánh chính xác từng byte của giá trị ngẫu nhiên
nhận được với `HRR_RANDOM`. Máy chủ BẮT BUỘC phải phát ra đúng giá trị này; xem
[`hrr_random_sentinel`](#references).

## Dấu hiệu hạ cấp (§4.1.3) {#downgrade-sentinel-4-1-3}

Một máy chủ hỗ trợ TLS 1.3 khi bị buộc phải đàm phán 1.2 phải đặt 8 byte cuối
của `ServerHello.random` thành một dấu hiệu:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

Máy khách nhận biết 1.3 sẽ phát hiện một trong hai dấu hiệu này trong
ServerHello 1.2 và hủy bỏ với `TlsError.ProtocolVersion`. Xem
[`version_codepoints`](#references).

## Băm bản ghi tiến trình (§4.4.1) {#transcript-hash-4-4-1}

Một phép băm tích lũy duy nhất cộng dồn từng byte thông điệp bắt tay từ
`ClientHello1` cho đến thời điểm hiện tại. `Transcript.snapshot()` trả về một
`List<Byte>` thuộc quyền sở hữu dài 32 byte đối với SHA-256 hoặc 48 byte đối
với SHA-384. `HashKind` của bộ mật mã cài đặt `Clone`. Việc sao chép bộ chọn
bảo toàn thuật toán để dùng trong bản ghi tiến trình và lịch trình khóa. Phía
gọi có thể giữ lại hoặc chỉnh sửa ảnh chụp trong khi bản ghi tiến trình tiếp
tục nhận thêm thông điệp. HelloRetryRequest khởi tạo lại hạt giống cho bản ghi
tiến trình bằng một bản ghi `message_hash` tổng hợp.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` thay thế bộ băm đang chạy bằng một bộ mới và nạp
tiền tố 4 byte + `Hash(CH1)`. Xem [`transcript_surface`](#references).

## Finished MAC (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(toàn bộ dữ liệu đến thời điểm này))
```

`base_key` là bí mật lưu lượng của *bên ghi* ở giai đoạn hiện tại
(`client_handshake_traffic_secret` đối với Finished của máy khách,
`server_handshake_traffic_secret` đối với Finished của máy chủ). Phần thân của
thông điệp bắt tay Finished chính xác là `verify_data` mà không có khung bọc nào
ngoài lớp bọc bắt tay 4 byte tiêu chuẩn.

Cả hai máy trạng thái bắt tay đều kiểm tra xem MAC có đúng độ dài băm được đàm
phán hay không và so sánh các byte của nó trong thời gian hằng số. Sau khi
nhận được Finished hợp lệ của máy khách, máy trạng thái máy chủ và đầu ra hoàn
tất của nó cùng chia sẻ phiên đã đàm phán. Đầu ra vẫn giữ lại các bí mật lưu
lượng ứng dụng của máy khách và máy chủ sau khi máy trạng thái được giải phóng.

Xem [`finished_mac`](#references) và [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

Sau thông điệp Certificate của máy chủ, `WaitCertVerify.received_certificate()`
mượn chứng chỉ lá đã phân tích cú pháp và `received_chain_der()` mượn các mục
DER gốc theo đúng thứ tự trên dây. Tại giai đoạn này, đối tác mới chỉ xuất
trình các byte đó. Việc xác thực đối tác vẫn đòi hỏi CertificateVerify, kiểm tra
chuỗi tin cậy và tên máy chủ, cùng việc xác minh Finished.
`StepOutput.is_connected()` cho biết một bước có tạo ra kết nối đã thiết lập
hay không.

Để mã hóa thông điệp Certificate của máy chủ, hãy truyền các mục DER theo đúng
thứ tự mong muốn vào `CertificateMessage.server_chain`. Bộ mã hóa phát ra ngữ
cảnh yêu cầu rỗng và các danh sách phần mở rộng theo từng mục rỗng.

Chữ ký được tính trên:

```
64 × 0x20 (đệm khoảng trắng)
|| context_string
|| 0x00
|| Transcript-Hash(tính đến và bao gồm Certificate)
```

Các chuỗi ngữ cảnh:

- `"TLS 1.3, server CertificateVerify"` (máy chủ → máy khách)
- `"TLS 1.3, client CertificateVerify"` (máy khách → máy chủ, mTLS)

Thông điệp `CertificateVerify` mang:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3 cấm SHA-1 và PKCS#1 v1.5 cho CertificateVerify; chỉ các lược đồ
RSA-PSS, ECDSA-SHA2 và Ed25519/Ed448 là hợp lệ.
`SignatureScheme.is_valid_for_certificate_verify()` thực thi quy tắc này.

## Chu trình khứ hồi ClientHello → Finished {#clienthello-finished-round-trip}

Lượt gửi 1-RTT đầy đủ (không có HRR, không nối lại phiên):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [grease extensions]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [others]
← Certificate
← CertificateVerify
← Finished

→ [tùy chọn bản tin giả ChangeCipherSpec cho middlebox]
→ Finished
→ (dữ liệu ứng dụng)

← NewSessionTicket × N   (máy chủ có thể trì hoãn gửi các vé này)
```

Phụ lục A của RFC 8448 ghim bản ghi tiến trình chính xác từng byte cho luồng
này — xem [`rfc8448_simple_1rtt`](#references). Phụ lục B bao phủ biến thể nối
lại phiên / 0-RTT; Phụ lục C bao phủ biến thể HRR.

## Hậu bắt tay {#post-handshake}

- **KeyUpdate (§4.6.3):** yêu cầu xoay khóa; đối tác NÊN phản hồi bằng
  KeyUpdate của riêng mình. Cả hai bên dẫn xuất các bí mật lưu lượng thế hệ tiếp
  theo thông qua `HKDF-Expand-Label(current, "traffic upd", "", len)`. Định lý V2
  giải phóng nghĩa vụ chứng minh tính đơn điệu (xem
  [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1):** máy chủ phát hành vật liệu nối lại phiên gắn
  với bí mật chính; có thể mang phần mở rộng `early_data` công bố
  `max_early_data_size` cho 0-RTT.
- **CertificateRequest (§4.6.2):** xác thực lẫn nhau hậu bắt tay — phần mở rộng
  `post_handshake_auth` của máy khách đăng ký tham gia ngay tại thời điểm
  ClientHello.

Các hàm `issue_post_handshake_ticket` và `issue_post_handshake_tickets` của
`core.net.tls13.handshake.ticket_issuer` nhận một dấu thời gian Unix không dấu
tính bằng giây làm đối số cuối cùng. Máy chủ lưu dấu thời gian đó bên trong vé
được mã hóa. Mỗi vé sử dụng tính ngẫu nhiên mới từ hệ điều hành cho bộ làm nhiễu
tuổi vé và nonce của nó. Khi nguồn entropy của hệ điều hành lỗi, việc phát hành
dừng lại trước khi vé có thể được trả về. Máy khách ghi lại thời điểm nhận cục
bộ bằng một `Instant` đơn điệu khi khởi tạo phiên.

`client_session_from_nst` tạo một phiên máy khách từ `NewSessionTicket` đã
nhận. Gọi `offer_identity(now)` trên phiên đó để tạo định danh mờ và tuổi đã
được che giấu hiện tại của nó. Bên phát hành xác thực thời hạn sử dụng, mặt nạ
tuổi vé, thời điểm phát hành và giới hạn dữ liệu sớm bên trong vé được mã hóa.
Thời hạn tối đa là bảy ngày. Thời hạn bằng không vô hiệu hóa việc nối lại phiên.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` trả về
`Result<ResumedSession, ResumeVerifyError>`, trong đó `selected_identity()` cho
biết chỉ số định danh được chọn đánh số từ 0 và `early_data_limit()` cho biết
giới hạn byte dữ liệu sớm. Mức chênh lệch tuổi lớn hơn mười giây cho phép nối
lại phiên 1-RTT với giới hạn dữ liệu sớm bằng không. Chỉ định danh được chào
đầu tiên mới có thể nhận dữ liệu sớm. Máy chủ vẫn cần cơ chế chống phát lại của
triển khai trước khi chấp nhận 0-RTT. Một binder không khớp trên vé được chọn
sẽ làm bắt tay thất bại với `ResumeVerifyError.BinderMismatch`. Bộ xác minh bỏ
qua các vé đã hết hạn, thời điểm phát hành ở tương lai và các định dạng vé cũ
không mang thời hạn đã được xác thực.

## Tài liệu tham chiếu {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
