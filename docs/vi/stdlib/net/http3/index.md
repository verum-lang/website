---
sidebar_position: 1
title: "core.net.h3 & core.net.http3 — HTTP/3 + QPACK"
description: "HTTP/3 thuần Verum (RFC 9114), QPACK (RFC 9204), độ ưu tiên mở rộng (RFC 9218), server push, truyền phát luồng và WebTransport trên nền QUIC."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua trên toàn bộ các bộ kiểm thử HTTP/3 và QPACK: core.net.h3.error và core.net.http3.qpack đã ổn định, còn các bộ kiểm thử bao quát net/h3 và net/http3 cùng h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} và http3/{client, error, frame, server} có độ bao phủ một phần; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/vi/docs/stdlib/net/http3"
---

# `core.net.h3` & `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Ngăn xếp HTTP/3 thuần Verum (**Vòng 5 — domain** trong `core/rings.toml`) triển khai HTTP/3, nén tiêu đề QPACK, độ ưu tiên mở rộng, server push, bộ ghi phản hồi dạng luồng và WebTransport trên nền [`core.net.quic`](/vi/docs/stdlib/net/quic/).

## Chọn tầng HTTP/3 {#choosing-an-http3-layer}

| Nhu cầu | Không gian tên | Kiểu & điểm vào chính |
| --- | --- | --- |
| Máy khách hoặc máy chủ HTTP/3 trực tiếp trên socket QUIC/UDP | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Máy trạng thái RFC 9114 không phụ thuộc I/O, giao vận tùy chỉnh hoặc kiểm thử tất định | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Nén tiêu đề QPACK không trạng thái hoặc bảng động (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Độ ưu tiên HTTP mở rộng (RFC 9218) và lập lịch Weft | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Server push, thân truyền phát luồng có áp lực ngược hoặc WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Bắt đầu nhanh {#quick-start}

Khởi tạo một `H3Response` kèm các header lặp lại, phần trailer và giới hạn phần trường `H3Settings` tường minh mà không cần mở socket UDP:

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## Đối chiếu đặc tả {#specification-alignment}

| Đặc tả | Tên | Phạm vi |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Bộ mã hóa/giải mã khung, `SETTINGS`, luồng điều khiển/push một chiều, yêu cầu, phản hồi, server push |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Bảng tĩnh 99 mục, bảng động, số nguyên có tiền tố, luồng encoder/decoder, phần trường (field sections) |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Header `priority`, khung `PRIORITY_UPDATE`, thứ tự `H3Priority` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Bảng Huffman | Bộ mã hóa/giải mã Huffman chuẩn tắc dùng chung cho HPACK và QPACK |

## `core.net.h3` so với `core.net.http3` {#core-net-h3-vs-core-net-http3}

Ngăn xếp HTTP/3 được tách thành hai không gian tên phối hợp dùng chung một nguồn chân lý duy nhất cho hằng số đường truyền và mã lỗi:

- **`core.net.h3`** là **động cơ giao thức không phụ thuộc I/O**: các khung dây RFC 9114 (`H3Frame`), `H3Settings`, máy trạng thái `H3Connection`, `H3Request`/`H3Response`, đầy đủ các codec QPACK (`static_table`, `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`, `session`), độ ưu tiên RFC 9218 (`H3Priority`), server push (`PushEmitter`), truyền phát luồng có áp lực ngược (`H3DataSink`/`H3StreamingResponse`), nguyên thủy phiên WebTransport (`WtSession`), và mặt tiền giao thức định kiểu (`H3Client`/`H3Server`).
- **`core.net.http3`** là **tầng runtime QUIC trực tiếp** được xây dựng ngay trên `core.net.h3` và `core.net.quic.{QuicConnection, QuicListener, QuicStream}`: mô-đun bao quát của nó tái xuất `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame`, cùng các bộ điều hợp `QpackEncoder`/`QpackDecoder` nhận các giá trị `HeaderField` của HTTP/2 (trong khi `Http3Response` nằm ở `core.net.http3.client` và `Http3Request`/`Http3RequestHandle` nằm ở `core.net.http3.server`). Kiểu mã lỗi của nó được hợp nhất trực tiếp dưới dạng `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, và `core.net.http3.frame` lấy trực tiếp các hằng số loại khung RFC 9114 (`FT_*`) và `SETTINGS` (`SETTING_*`) từ `core.net.h3.frame`.

Hãy dùng `core.net.http3.{Http3Client, Http3Server}` khi mở các kết nối mạng QUIC thực tế. Hãy dùng trực tiếp `core.net.h3.*` khi điều khiển một giao vận tùy chỉnh, kiểm thử tất định, hoặc nhúng các codec HTTP/3 và QPACK vào proxy và khung như `core.net.weft.h3` (`WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`) và `core.net.weft.http3` (`WeftQuicConfig`, `Http3WeftServer<H>`).

## Bản đồ mô-đun {#module-map}

| Mối quan tâm | Mô-đun | Kiểu & hàm chính |
| --- | --- | --- |
| Bộ mã hóa/giải mã khung | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Thiết lập | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Yêu cầu / phản hồi | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Máy trạng thái kết nối | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Độ ưu tiên (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Server push (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Thân truyền phát luồng | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| Bộ mã hóa / giải mã QPACK | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| Phiên QPACK | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| Bảng QPACK | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| Nguyên thủy dây QPACK | `core.net.h3.qpack.{instructions, integer, huffman}` | Chỉ thị luồng encoder/decoder, số nguyên có tiền tố RFC 9204 §4.1.1, Huffman RFC 7541 §B |
| Mặt tiền giao thức | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Lỗi | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, các mã QPACK `0x0200`–`0x0202`) |
| Máy khách runtime QUIC trực tiếp | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Máy chủ runtime QUIC trực tiếp | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Bộ điều hợp runtime | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (lấy nguồn từ `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (tái xuất `core.net.h3.error.H3ErrorCode`) |

## Dữ liệu yêu cầu và phản hồi {#request-and-response-data}

`H3Request.get(authority, path)` và `H3Request.post(authority, path, body)` khởi tạo yêu cầu, còn `.with_header(name, value)` nối thêm các trường theo đúng thứ tự chèn. Mỗi `QpackHeaderField` phơi bày các trường công khai `name` và `value`. `H3Request.body_bytes()` mượn payload, và `into_parts()` tiêu thụ yêu cầu thành `(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` xếp hàng đợi một khung `HEADERS` bắt đầu bằng `:status`, một khung `DATA` cho các payload khác rỗng, và một khung `HEADERS` ở cuối cho phần trailer khác rỗng với cờ `FIN` được bật. Gọi `drain_outbound()` và `StreamWrite.into_parts()` để rút ra `(stream_id, bytes, fin)`. Đầu bên kia có thể giao các byte tăng dần; `take_request()` và `take_response(stream_id)` trả về các thông điệp đã hoàn tất đúng một lần sau `FIN`. Các phản hồi thông tin `1xx` giữ cho luồng mở để đón phản hồi cuối cùng, trong khi khung `DATA` đến trước `HEADERS` ban đầu hoặc `FIN` giữa khung sẽ trả về lỗi giao thức.

Khi bắc cầu sang Weft (`core.net.weft.h3_conversion`), đích yêu cầu được tách tại dấu `?` đầu tiên (phân biệt trường hợp thiếu query `/cogs` với query rỗng `/cogs?`), authority ánh xạ tới `host`, các header lặp lại bảo toàn thứ tự, `TRACE` ánh xạ tới `Method.Trace`, và các phương thức không nhận diện được trả về `WeftError.MethodNotAllowed`.

:::note{title="Ghi chú trình biên dịch mã gốc macOS"}
Các đường dẫn chuyển đổi phản hồi HTTP/3 và giải mã Huffman của QPACK chạy trên trình thông dịch; biên dịch AOT mã gốc macOS hiện từ chối mảng làm việc kích thước cố định của bộ giải mã Huffman và các thao tác đọc mảng đóng gói xuyên qua luồng điều khiển trong phép chuyển đổi Weft.
:::

## Mã lỗi và hằng số đường truyền hợp nhất {#unified-error-codes-and-wire-constants}

`core.net.http3` tái sử dụng trực tiếp các định nghĩa giao thức trong `core.net.h3` thay vì nhân đôi các bảng hằng số đường truyền:

- **`core.net.http3.error`**: hợp nhất các mã lỗi thông qua `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, vì vậy `Http3ErrorCode` và `H3ErrorCode` là cùng một kiểu duy nhất mang mọi hằng số RFC 9114 §8.1 (`0x0100`–`0x0110`) và RFC 9204 §6 (`0x0200`–`0x0202`) cùng với `Display`, `Debug`, `PartialEq` và `Eq`.
- **`core.net.http3.frame`**: gắn kết các hằng số loại khung RFC 9114 (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`, `FT_GOAWAY`, `FT_MAX_PUSH_ID`) từ `core.net.h3.frame` cho `H3FrameType.to_u64` và đặt bí danh `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE` cùng `H3_SETTINGS_QPACK_BLOCKED_STREAMS` trỏ trực tiếp tới `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`.

## Thiết lập kết nối và mặt tiền giao vận {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` lược bỏ `MAX_FIELD_SECTION_SIZE` (`0x06`); gọi `with_field_section_limit(max)` để công bố giới hạn tường minh (kể cả `0`). Truyền thiết lập vào `ClientOptions.with_settings` hoặc `ServerOptions.with_settings`.
- Trong `core.net.h3`, `H3Server.bind` mở một điểm cuối UDP thực sự (`port 0` cấp phát một cổng tạm, kiểm tra qua `local_addr()`, giải phóng qua `close().await`), điều phối từng yêu cầu hoàn chỉnh tới một bao đóng (`run`) hoặc `H3Handler.serve` (`run_with`). Đối với các ứng dụng Weft, `core.net.weft.h3` bọc `H3Server` bằng `WeftH3Config` (`server`, `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`), `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`), và `WeftH3RequestHandler<H>` (triển khai `H3Handler`). Ngược lại, `core.net.h3.client.H3Client` hiện nối một cặp đọc/ghi giao vận giả lập (stub) — hãy dùng **`core.net.http3.Http3Client`** cho I/O máy khách QUIC trực tiếp trên UDP.
- `H3Client.connect` và `H3Client.connect_resumed` (`core.net.h3.client`) xác thực URL HTTPS có tên máy chủ (mặc định cổng `443`, xử lý địa chỉ IPv6 trong ngoặc vuông, lược bỏ userinfo và path khỏi `:authority`), và `connect_resumed` từ chối dữ liệu sớm nối lại vượt quá hạn mức của vé phiên trước khi phân giải đầu bên kia. `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` kết nối trực tiếp tới một `SocketAddr` đã phân giải.

## QPACK (`core.net.h3.qpack` & `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/vi/docs/stdlib/net/http3/qpack) nén các header bằng bảng tĩnh 99 mục, chuỗi literal/Huffman, và một bảng động tùy chọn được đồng bộ hóa qua các luồng encoder và decoder một chiều chuyên biệt.

- Để đóng khung chỉ dùng bảng tĩnh không trạng thái, hãy dùng `encode_field_section` / `decode_field_section` (hoặc `QpackSession.new(0, 0)`).
- Để nén bằng bảng động, hãy khởi tạo `QpackSession.new(encoder_cap, decoder_cap)` (hoặc `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) và trao đổi các bản cập nhật encoder cùng xác nhận decoder theo đúng thứ tự. Khi giải mã trả về `QpackProgress.Blocked`, hãy giữ lại khối header và thử lại sau khi áp dụng thêm các byte từ luồng encoder.

## Độ ưu tiên (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` mô hình hóa mức khẩn cấp theo RFC 9218 (`0..=7`, `0` cao nhất, mặc định `3`) và chế độ truyền gia tăng (`Bool`, mặc định `false`). Các trường của nó là riêng tư; đọc chúng qua `urgency(&self) -> UInt8`, `is_incremental(&self) -> Bool`, và so sánh thứ tự ưu tiên với `beats(&self, other: &H3Priority) -> Bool`:

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` mang tính tư vấn; các bộ lập lịch và `core.net.weft.h3_priority.PrioritySlot` của Weft tiêu thụ nó một cách tường minh.

## Các bất biến giao thức {#protocol-invariants}

| Bất biến | Mô-đun |
| --- | --- |
| Dung lượng byte của bảng động không bao giờ vượt quá sức chứa đã thương lượng; các mục đang được tham chiếu không bị đẩy ra | `core.net.h3.qpack.dynamic_table` |
| Bộ giải mã Huffman chuẩn tắc RFC 7541 Phụ lục B từ chối ký hiệu EOS và phần đệm không hợp lệ | `core.net.h3.qpack.huffman` |
| Các kiểu luồng một chiều control, push và QPACK được xác thực trước khi điều phối khung | `core.net.h3.{frame, connection}` |

## Các trang chuyên sâu {#deep-dive-pages}

- [Khung (RFC 9114 §7)](/vi/docs/stdlib/net/http3/frames) — toàn bộ biến thể khung, tiền tố kiểu luồng, quy tắc hợp lệ, các ID `SETTINGS`, `GOAWAY`.
- [QPACK (RFC 9204)](/vi/docs/stdlib/net/http3/qpack) — số nguyên có tiền tố, bảng tĩnh/động, chỉ thị luồng encoder/decoder, codec Huffman, API phiên.
- [Độ ưu tiên (RFC 9218)](/vi/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, phân tích Structured-Header và `PrioritySlot` của Weft.
- [Server push (RFC 9114 §4.6)](/vi/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` và `CANCEL_PUSH`.

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.net.h3` (bao quát) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (bao quát) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` & `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## Xem thêm {#see-also}

- [`core.net.quic`](/vi/docs/stdlib/net/quic/) — giao vận QUIC v1 chuyên chở các luồng HTTP/3.
- [`core.net.tls13`](/vi/docs/stdlib/net/tls/) — bắt tay TLS 1.3 thương lượng ALPN `"h3"`.
- [`core.net.http2`](/vi/docs/stdlib/http2) — HTTP/2 + HPACK dùng chung bảng mã Huffman.
- [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) — khung máy chủ HTTP tích hợp các trình xử lý và độ ưu tiên HTTP/3.
