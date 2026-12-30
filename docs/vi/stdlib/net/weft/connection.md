---
sidebar_position: 8
title: "Connection — đường ống HTTP/1.1"
description: "Vòng lặp keep-alive HTTP/1.1 cho từng kết nối với giải mã đầu vào chunked, thời hạn theo giai đoạn, giới hạn kích thước tải trọng, thương lượng đóng kết nối có nhận biết xả tải và hủy bỏ trên mọi thao tác đọc."
status: partial
status_detail: "core-tests/net/weft/connection vượt qua dưới trình thông dịch, bao phủ các giá trị mặc định/nhân bản ConnectionConfig và các biến thể ConnError; việc phục vụ HTTP/1.1 đầu-cuối và tính tương đương AOT gốc cần xác thực riêng biệt."
locale: "vi"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/vi/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Đường ống HTTP/1.1 cho từng kết nối. Một tác vụ được sinh ra sẽ điều khiển
một luồng `WeftTransport` đơn lẻ (TCP thuần, TCP bọc TLS hoặc một tầng vận
chuyển tùy chỉnh) chạy qua vòng lặp keep-alive khi có yêu cầu đến, và thoát
khi máy khách đóng kết nối, listener xả tải (drain), hết thời hạn hoặc
token hủy bỏ được kích hoạt.

Mã nguồn: `core/net/weft/connection.vr`.

## Bắt đầu nhanh {#quick-start}

Tạo cấu hình HTTP/1.1 cho từng kết nối sử dụng các giới hạn và thời hạn theo giai đoạn tiêu chuẩn:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## Tóm tắt API {#api-summary}

| Ký hiệu | Vai trò | Hành vi chính |
|---|---|---|
| `ConnectionConfig` | Giới hạn & thời hạn theo từng kết nối | `default()` đặt kích thước yêu cầu tối đa 1 MiB, bộ đệm đọc 16 KiB, bật keep-alive, thời hạn 5 giây cho header / 30 giây cho phần thân / 60 giây nhàn rỗi; `with_pool` và `with_arena_pool` chọn dùng các slab/arena dùng pool. |
| `serve_http1<T, S>(...)` | Vòng lặp đường ống keep-alive HTTP/1.1 | Kiểm tra `CancellationToken` và cờ `draining` của listener ở mỗi lượt, cưỡng chế thời hạn theo giai đoạn, gắn dấu `x-weft-submitted-at` và gọi `Handler`. |
| `ConnError` | ADT lỗi kết nối định kiểu | Phân biệt `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), cú pháp đường truyền sai định dạng (`Parse`) và các lỗi I/O vận chuyển; hiện thực `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // default 1 MiB
    public read_buffer_capacity: Int,       // default 16 KiB
    public keep_alive: Bool,                // default true
    public header_deadline_ms: Int,         // default 5_000 (0 disables)
    public body_deadline_ms: Int,           // default 30_000 (0 disables)
    public idle_deadline_ms: Int,           // default 60_000 (0 disables)
    pool: Maybe<Shared<BufferPool>>,        // private; default Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // private; default Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` hiện thực `Clone`. Các ghi đè ở mức ứng dụng đi qua
`WeftApp.with_connection_config(cfg)` (`ListenerConfig.connection` là trường
riêng tư và `ListenerConfig.with_connection_config` có tầm nhìn
`public(in core.net.weft)`). Khi bật `with_pool`, kết nối thuê một khe
`BufferHandle` cho mỗi thông điệp và phản chiếu các lần đọc vào vùng nhớ đó;
khi bật `with_arena_pool`, kết nối thuê một `ArenaLease` cho từng yêu cầu với
arena được đặt lại khi giải phóng (drop).

## `serve_http1` — điểm vào đường ống {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

Bộ chạy (runner) sở hữu handler trong suốt thời gian tồn tại của kết nối.
Vòng lặp HTTP/1.1 mượn handler đó qua từng yêu cầu.

Hành vi:

1. **Kiểm tra token** ở đầu mỗi vòng lặp. Nếu đã bị hủy, trả về
   `Result.Err(ConnError.Cancelled)`.
2. **Kiểm tra xả tải (drain)** — nếu cờ `draining` mức listener được bật,
   keep-alive bị tắt cho thông điệp tiếp theo để phản hồi được đóng dấu
   `Connection: close` và vòng lặp thoát sau khi ghi xong phản hồi đó.
3. **Đọc yêu cầu** — tích lũy byte qua `read_until` với thời hạn giai đoạn
   đang hoạt động (`header_deadline_ms` cho yêu cầu đầu tiên; `idle_deadline_ms`
   trước byte đầu tiên của các yêu cầu keep-alive tiếp theo, rồi chuyển sang
   `header_deadline_ms` ngay khi nhận byte đầu tiên) và nạp vào `HttpParser`
   để nhận `ParseProgress.Done { consumed, body_len, body_start }` hoặc
   `ParseProgress.Error` (lỗi phân tích cú pháp tiêu đề trả về trực tiếp
   `ConnError.Parse(e)` mà không ghi phản hồi `400`). Vượt quá
   `max_request_size` trả về `413` (`ConnError.TooLarge`); hết thời hạn trả về
   `408` (`ConnError.ReadTimeout`).
4. **Đóng dấu thời gian lưu trú** — ghi nhận `x-weft-submitted-at` (ms) để
   tầng tiếp nhận CoDel có thể tính thời gian xếp hàng ở hạ lưu. Mọi giá trị
   do máy khách gửi lên được giữ lại dưới tên `x-weft-submitted-at-client`
   nhằm phát hiện các nỗ lực chèn tiêu đề giả mạo.
5. **Đọc thân thông điệp** — theo content-length hoặc chunked dưới giới hạn
   `body_deadline_ms`. Giới hạn cứng ở mức `max_request_size`. Thân quá cỡ
   trả về `413` (`ConnError.TooLarge`), chunk sai định dạng trả về `400`
   (`ConnError.Parse`), và hết thời gian đọc thân trả về `408`
   (`ConnError.ReadTimeout`).
6. **Điều phối** tới `app.handle(request)` bên trong hàng rào bắt hoảng loạn
   `try ... recover`. Lỗi của handler kết xuất qua `IntoResponse`; nếu handler
   hoảng loạn (panic), hệ thống tạo phản hồi `500 Internal Server Error`
   chung chung với `Connection: close` mà không lặp lại nội dung hoảng loạn.
7. **Đóng dấu** `Connection: keep-alive` hoặc `Connection: close` lên phản
   hồi dựa trên phiên bản HTTP, tiêu đề `Connection` của yêu cầu, cấu hình
   máy chủ, trạng thái phục hồi hoảng loạn và trạng thái xả tải.
8. **Ghi phản hồi** — tuần tự hóa khung phản hồi vào `List<Byte>` và gửi đi
   qua `stream.write_frame(out).await`. Lỗi I/O trả về
   `Result.Err(ConnError.IoFailed(e))`.
9. **Lặp lại hoặc trả về** — quyết định keep-alive nội bộ sẽ tiếp tục sang
   yêu cầu tiếp theo hoặc thoát sạch sẽ với `Result.Ok(())`.

## `ConnError` — các lỗi định kiểu của vòng lặp kết nối {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // the typed error, not Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // slowloris guard
    | HandlerError(WeftError);
```

`ConnError` hiện thực `Display`, `Debug`, `PartialEq` và `Eq`. Các biến thể
này không bao giờ đi tới máy khách dưới dạng byte trên đường truyền — chúng
là phân loại nội bộ dành cho ghi nhật ký và đo lường. Phản hồi trên đường
truyền đã được ghi xong (hoặc không thể ghi) tại thời điểm lỗi nổi lên.

## Đóng dấu thời gian lưu trú {#sojourn-time-stamping}

Dấu thời gian là mốc mili giây được ghi lại khi kết nối bắt đầu đọc yêu cầu.
`CoDelLayer` (`core.net.weft.backpressure`) đọc `x-weft-submitted-at` và tính
`now - stamp` làm thời gian lưu trú của yêu cầu. Khi thời gian lưu trú cực
tiểu quan sát được trong một cửa sổ trượt `interval_ms` (mặc định `100` ms)
vượt quá `target_ms` (mặc định `5` ms), CoDel chuyển sang chế độ loại bỏ và từ
chối các yêu cầu dư thừa bằng `WeftError.Overloaded`.

Dấu thời gian này cũng hữu ích cho việc truy vết (tracing): khoảng thời gian
từ lúc chấp nhận kết nối đến lúc bắt đầu handler cho biết độ sâu hàng đợi
mà không cần gắn đo đạc vào các tầng trung gian.

## Mã hóa truyền tải phân đoạn (Chunked) {#chunked-transfer-encoding}

Giải mã đầu vào chunked đi qua `ChunkedDecoder` từ `core.net.http_parser`.
Bộ giải mã nhận các lát cắt bộ đệm đã tích lũy và phát ra các biến thể
`ChunkProgress`:

- `ChunkOutput { consumed, data_start, data_len }` cho tải trọng của từng
  đoạn (kết nối nối `data_len` byte vào bộ đệm đầu ra phần thân);
- `ChunkEnd { consumed }` sau đoạn có độ dài bằng không và ký tự kết thúc
  trailer. Số đếm bao gồm cả dòng trống cuối cùng.
- `ChunkNeedMore` khi cần thêm byte (kết nối đọc tiếp từ luồng và nạp lại);
- `ChunkErr(error)` khi vi phạm giao thức — kết nối ghi phản hồi 400 và
  trả về `ConnError.Parse(error)`.

Giới hạn cứng cho tổng kích thước phần thân đã giải mã là `max_request_size`.
Một máy khách độc hại hoặc lỗi không thể làm cạn kiệt bộ nhớ bằng cách truyền
chunk liên tục vô hạn.

Phản hồi phía máy chủ sử dụng đóng khung độ dài nội dung cố định; truyền
phản hồi dạng luồng chunked hiện chưa khả dụng.

## Quyết định keep-alive {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Quy tắc:

- Nếu cấu hình máy chủ tắt keep-alive hoặc listener đang xả tải, trả về
  `false`.
- Với HTTP/1.1: bật keep-alive **trừ khi** máy khách gửi `Connection: close`.
- Với HTTP/1.0: bật keep-alive **chỉ khi** máy khách gửi
  `Connection: keep-alive`.
- Với các phiên bản khác: không dùng keep-alive (HTTP/2 / HTTP/3 sử dụng
  cơ chế ghép kênh riêng; đường dẫn này không được phép đi vào).

Phép so sánh sử dụng `eq_ignore_case` nhanh theo ASCII trên giá trị mượn —
không cấp phát `Text` mới trên mỗi yêu cầu.

## Lan truyền hủy bỏ {#cancellation-propagation}

Mỗi thao tác đọc tiêu đề và thân đều dùng `read_until` với `CancellationToken`
của kết nối và thời hạn giai đoạn đang hoạt động. Luồng thực thi:

1. `accept_loop` nhân bản token mức listener vào tác vụ được sinh ra.
2. `serve_http1` kiểm tra `token.is_cancelled()` ở đầu mỗi vòng lặp.
3. Bên trong `read_until`, mỗi lần thăm dò kiểm tra `token.throw_if_cancelled()`
   và thời hạn giai đoạn trước khi gọi `poll_transport_read`.
4. Các điểm `await` của handler cũng có thể quan sát cùng token đó khi
   được lan truyền qua `provide CancellationToken = ...`.

Khi có yêu cầu tắt, mọi kết nối đang nhàn rỗi hoặc đang đọc sẽ nhận biết
việc hủy bỏ ở lần thăm dò tiếp theo hoặc trong vòng `idle_deadline_ms` /
`header_deadline_ms`, trong khi một lệnh `write_frame` đang chạy sẽ hoàn
tất việc truyền phản hồi của nó trừ khi tầng vận chuyển gặp lỗi hoặc bị
đóng một nửa.

## Các giới hạn đã biết {#known-limitations}

- Phản hồi phía máy chủ sử dụng đóng khung `Content-Length` cố định; truyền
  phản hồi dạng luồng chunked chưa được cài đặt trong `serve_http1`.
- HTTP/1.1 request pipelining (nhiều yêu cầu xử lý đồng thời trên cùng một
  luồng TCP) không được hỗ trợ.
- Nâng cấp giao thức HTTP (chẳng hạn WebSocket) được xử lý riêng bởi
  `WsServer` thay vì nâng cấp tại chỗ từ `serve_http1`.

## Tài liệu liên quan {#related-documentation}

- [Listener](./listener)
- [Transport](./transport)
- [TLS](../tls/)
