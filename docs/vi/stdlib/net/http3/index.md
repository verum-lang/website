---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "HTTP/3 thuần Verum (RFC 9114) + QPACK (RFC 9204) + độ ưu tiên mở rộng (RFC 9218) — lớp giao diện client và server trên tầng truyền tải core.net.quic."
locale: "vi"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/vi/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

Một bản triển khai thuần Verum của HTTP/3, nén tiêu đề QPACK, và
lược đồ độ ưu tiên mở rộng:

| Đặc tả | Tiêu đề | Phạm vi |
|--------|---------|---------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Tầng khung, SETTINGS, luồng, yêu cầu, phản hồi |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Bảng tĩnh + bảng động, trạng thái bộ mã hóa và bộ giải mã |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Header `priority` / khung `PRIORITY_UPDATE` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Bảng Huffman | Tái sử dụng bởi mã hóa chuỗi của QPACK |

`core.net.h3` cung cấp bộ mã hóa/giải mã khung RFC 9114, bộ mã hóa/giải mã QPACK RFC 9204,
độ ưu tiên RFC 9218, và máy trạng thái giao thức trên nền
[`core.net.quic`](/vi/docs/stdlib/net/quic/). Song song với đó, `core.net.http3`
xuất ra runtime `Http3Client` và `Http3Server` thuần Verum chạy trực tiếp
trên `core.net.quic.{QuicConnection, QuicListener, QuicStream}`, tái sử dụng
`core.net.h3.qpack` cho việc nén tiêu đề. Tầng QUIC cung cấp các
luồng; các khung HTTP/3 chảy bên trong chúng, và QPACK sử dụng một cặp luồng
một chiều dành riêng cho mỗi chiều theo quy định của RFC.

## Bản đồ mô-đun {#module-map}

| Thành phần | Mô-đun | Các kiểu chính |
|------------|--------|----------------|
| Tầng khung (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Thiết lập | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Yêu cầu / phản hồi | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Giao diện client | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Giao diện server | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Trình điều khiển kết nối | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Độ ưu tiên (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| Bộ mã hóa QPACK | `core.net.h3.qpack.encoder` | `encode_field_section` |
| Bộ giải mã QPACK | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| Bảng tĩnh QPACK (99 mục) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| Bảng động QPACK | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, dung lượng + loại bỏ (eviction) |
| Huffman (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, bảng chuẩn tắc |
| Lỗi | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Client runtime QUIC trực tiếp | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Server runtime QUIC trực tiếp | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Đóng khung & QPACK HTTP/3 lúc chạy | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## Dữ liệu yêu cầu và phản hồi {#request-and-response-data}

`H3Request.get(authority, path)` và `H3Request.post(authority, path, body)`
tạo các yêu cầu. Gọi `with_header(name, value)` để nối thêm một trường. Một `H3Response` trả về
cung cấp mã trạng thái, các header theo thứ tự, các byte phần thân và phần đuôi (trailers).
Mỗi `QpackHeaderField` có các trường công khai `name` và `value`. Các tên lặp lại
giữ nguyên thứ tự chèn của chúng.

`H3Request.body_bytes()` mượn phần tải trọng. Việc tiêu thụ một yêu cầu bằng
`into_parts()` trả về phương thức, scheme, authority, đích yêu cầu, các trường thông thường
và phần thân, theo đúng thứ tự đó. Weft tách đích yêu cầu tại dấu `?` đầu tiên.
Hai đích `/cogs` và `/cogs?` lần lượt tạo ra một truy vấn vắng mặt và một truy vấn rỗng.
Phần authority của HTTP/3 cung cấp giá trị `host`. Các trường header lặp lại khác
giữ nguyên thứ tự của chúng. Phương thức mở rộng `TRACE` ánh xạ tới
`Method.Trace`, và một phương thức không được hỗ trợ trả về `WeftError.MethodNotAllowed`.

Để cung cấp các trường lặp lại trong phản hồi, hãy nối từng giá trị vào một `Headers`
và truyền vào `Response.with_headers(headers)`. Phép chuyển đổi Weft bảo toàn
mã trạng thái, các trường theo thứ tự và phần thân. Trên macOS, trình biên dịch mã gốc từ chối một
phép chuyển đổi đọc mảng đóng gói (packed array) xuyên qua luồng điều khiển; trình thông dịch
thực thi được phép chuyển đổi tương tự.

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` xếp hàng một khung HEADERS
với `:status` đứng đầu, một khung DATA cho phần thân không rỗng, và một khung HEADERS thứ hai
cho phần đuôi không rỗng. Lệnh ghi được xếp hàng mang cờ FIN. Để lấy ra
các byte luồng đã mã hóa, hãy gọi `drain_outbound()`.

Gọi `into_parts()` trên mỗi `StreamWrite` đầu ra để lấy mã luồng,
các byte và cờ FIN của nó. Bên đối tác có thể nhận khung từng byte một.
`take_request()` và `take_response(stream_id)` bàn giao các thông điệp hoàn chỉnh
một lần, sau khi có FIN. Các phản hồi thông tin (informational responses) giữ luồng mở cho phản hồi
cuối cùng. Các trường đuôi của một phản hồi tách biệt khỏi các header
ban đầu của nó. Khung DATA xuất hiện trước các header ban đầu và cờ FIN nằm giữa một khung dở dang
đều là lỗi. Các đường dẫn gửi và nhận này thực thi trong trình thông dịch; trên
macOS, biên dịch mã gốc dừng lại ở mảng làm việc kích thước cố định của bộ giải mã Huffman.

## Thiết lập kết nối và truyền tải {#connection-settings-and-transport}

`H3Settings.defaults()` để giới hạn kích thước phần trường ở trạng thái không chỉ định.
Dùng `with_field_section_limit(maximum)` để công bố một giới hạn hữu hạn,
bao gồm cả giá trị 0. Truyền cấu hình thiết lập thu được vào `ClientOptions.with_settings`
hoặc `ServerOptions.with_settings`. Kết nối ghi chúng vào khung đầu tiên
trên luồng điều khiển. Xem [Khung HTTP/3](/vi/docs/stdlib/net/http3/frames).

Trình điều khiển kết nối HTTP/3 tiếp nhận các byte luồng QUIC và xếp hàng các thao tác
ghi đầu ra. Client bậc cao phân giải một đối tác và xây dựng trạng thái HTTP/3.
Thao tác đọc tầng truyền tải của nó trả về một lô rỗng và thao tác ghi loại bỏ lô đó,
do vậy một yêu cầu qua lớp giao diện này không nhận được phản hồi mạng.
`H3Server.bind` mở một điểm cuối UDP và trả về lỗi gắn kết (bind error) cho địa chỉ
không hợp lệ hoặc cổng đang bị chiếm dụng. Truyền cổng 0 để yêu cầu một cổng khả dụng,
đọc địa chỉ đã gắn kết bằng `local_addr()`, và giải phóng nó bằng `close().await`.
Mỗi yêu cầu hoàn chỉnh được gọi bộ xử lý (handler) đúng một lần. Server đọc phần thân từ luồng QUIC đã xác thực và gửi các header và phần thân phản hồi trên chính luồng đó. Listener giải phóng socket của nó khi tác vụ sở hữu nó bị hủy.

Cả hai hàm tạo client đều yêu cầu một URL HTTPS có host. Chúng sử dụng cổng 443 khi authority lược bỏ cổng và giữ nguyên cổng tường minh trong authority HTTP. Một chuỗi IPv6 đặt trong ngoặc vuông được phân tích cục bộ. Thông tin người dùng và đường dẫn yêu cầu được loại khỏi authority. Hàm tạo khôi phục phiên (resumed constructor) từ chối dữ liệu sớm (early data) lớn hơn hạn mức của vé phiên trước khi phân giải đối tác.

Client bậc cao cung cấp `get(path)`, `post(path, content_type, body)`
và `send(&request)`. Server chấp nhận một closure qua `run(handler)` hoặc
một bản triển khai của `H3Handler.serve(&self, req)` qua `run_with(handler)`.

## QPACK {#qpack}

[QPACK](./qpack.md) mã hóa các trường header HTTP bằng bảng tĩnh 99 mục,
chuỗi nguyên văn và bảng động tùy chọn. Bộ mã hóa gửi các thay đổi bảng
trên một luồng riêng biệt. Một phần trường có thể tới trước một mục mà nó cần.

### Một phiên, cả hai chiều {#one-session-both-directions}

Sử dụng `core.net.h3.qpack.QpackSession` khi bạn tự quản lý cả hai luồng điều khiển.
Đối số đầu tiên của `new` giới hạn bảng bộ mã hóa và đối số thứ hai giới hạn
bảng bộ giải mã. Khi cả hai dung lượng đều đặt bằng 0, `encode_field_section`
và `decode_field_section` hoạt động mà không cần lưu lượng nào trên luồng điều khiển.

Đối với các tham chiếu động, hãy đặt dung lượng bộ mã hóa rồi gọi `encode_stream`
và `decode_stream` kèm mã luồng và giới hạn số luồng bị chặn. Trao đổi
các bản cập nhật bộ mã hóa và phản hồi bộ giải mã theo đúng thứ tự. Khi quá trình giải mã trả về
`QpackProgress.Blocked`, hãy giữ lại khối dữ liệu gốc và thử lại sau khi xử lý
các bản cập nhật bộ mã hóa. Bên gọi tự lên lịch thử lại và hủy bỏ.

### Độ bao phủ kiểm thử đáp án biết trước {#known-answer-test-coverage}

| Bài kiểm thử | Tệp |
|--------------|-----|
| Bảng tĩnh — 99 mục + từ chối ngoài phạm vi | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Khứ hồi Huffman (RFC 7541 §C.4 + kiểm thử tải 256-byte) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Khứ hồi bộ mã hóa/giải mã (4 biến thể biểu diễn) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Độ ưu tiên {#priorities}

`core.net.h3.priority` phân tích header `priority` (RFC 9218
§4) và khung `PRIORITY_UPDATE` (§6). Độ ưu tiên mang theo hai
tham số:

- `u` — **mức khẩn cấp (urgency)**, số nguyên 0–7 (0 là cao nhất), mặc định 3.
- `i` — **gia tăng (incremental)**, giá trị boolean, mặc định `false`. Khi bằng `true`,
  server có thể xen kẽ các đoạn DATA từ nhiều yêu cầu
  đồng thời có cùng mức khẩn cấp.

```verum
// Kiểu là `H3Priority`, còn `urgency` / `incremental` là CÁC TRƯỜNG (FIELDS),
// không phải phương thức truy cập. Không có kiểu `Urgency` — mức khẩn cấp là một
// `UInt8` trong 0..7 (0 = cao nhất, mặc định 3) theo RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` là một hàm TỰ DO và nhận GIÁ TRỊ header thô dưới dạng
// byte, không phải Text — không có `H3Priority.parse`.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Độ ưu tiên là gợi ý — bộ lập lịch phía server sử dụng chúng để sắp xếp thứ tự
các khung DATA đầu ra nhưng không bắt buộc phải tuân theo (theo §5).

## Hợp đồng tinh chỉnh {#refinement-contracts}

Các bất biến của H3 (phần lớn H3 là thao tác dịch chuyển mức byte, nhưng bảng động QPACK
mang một bất biến):

| Bất biến | Mô-đun |
|----------|--------|
| Kích thước bảng động ≤ dung lượng đã thương lượng | `qpack.dynamic_table` |
| Cây Huffman của khung HEADERS đúng dạng (RFC 7541 Phụ lục B) | `qpack.huffman` |
| Mã luồng điều khiển < 4 (dành riêng) | `connection` |

## Các trang chuyên sâu {#deep-dive-pages}

- [Khung (RFC 9114 §7)](/vi/docs/stdlib/net/http3/frames) — toàn bộ 7 loại khung chính xác từng byte,
  tính hợp lệ trên luồng điều khiển so với luồng yêu cầu, các định danh SETTINGS.
- [QPACK (RFC 9204)](/vi/docs/stdlib/net/http3/qpack) — bảng tĩnh + bảng động, bộ mã hóa/giải mã
  số nguyên có tiền tố, Huffman, chỉ thị luồng bộ mã hóa / bộ giải mã, các phần trường.
- [Độ ưu tiên (RFC 9218)](/vi/docs/stdlib/net/http3/priority) — H3Priority, khung PRIORITY_UPDATE,
  phân tích Structured-Header.
- [Đẩy từ server (§4.6 + §7.2.5)](/vi/docs/stdlib/net/http3/server-push) — PushEmitter,
  vòng đời `push_id`, `MAX_PUSH_ID` / `CANCEL_PUSH`.

## Trạng thái {#status}

`core.net.h3` và `core.net.http3` cung cấp bộ mã hóa/giải mã khung HTTP/3 thuần Verum,
các thành phần cơ bản QPACK bảng tĩnh và bảng động, bộ phân tích độ ưu tiên RFC 9218,
bộ phát đẩy từ server (server push emitter), và các lớp giao diện client/server. Độ bao phủ tuân thủ
trên `net/h3` và `net/http3` ở mức một phần, với độ bao phủ trình thông dịch
cho các bộ kiểm thử khung, QPACK, độ ưu tiên và đẩy từ server cùng các bài kiểm tra AOT mã gốc
có mục tiêu (loại khung, varint, DATA, GOAWAY, SETTINGS, và
tiền tố luồng điều khiển). Phiên QPACK bảng động yêu cầu
bên gọi tự lên lịch tường minh cho các luồng bị chặn, và việc biên dịch mã gốc trên macOS gặp phải
các giới hạn hạ thấp (lowering) đối với mảng đóng gói và mảng làm việc Huffman đã nêu ở trên.
Hãy tham khảo `core-tests/INVENTORY.md` để xem từng dòng trạng thái tuân thủ của mỗi mô-đun con.

## Xem thêm {#see-also}

- [`core.net.quic`](/vi/docs/stdlib/net/quic/) — tầng truyền tải mà HTTP/3 chạy bên trên.
- [`core.net.tls13`](/vi/docs/stdlib/net/tls/) — bắt tay TLS 1.3 được QUIC sử dụng.
- [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) — phần mềm trung gian (ngắt
  mạch, thử lại, giới hạn tốc độ) nằm phía trên H3 ở phía server.
