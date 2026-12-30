---
sidebar_position: 5
title: "Listener — vòng lặp chấp nhận, tắt hai pha, SO_REUSEPORT"
description: "Bộ lắng nghe TCP với vòng lặp chấp nhận dùng chung, giao thức ConnectionRunner cho các biến thể HTTP/1.1 thuần và TLS, xả tải êm dịu kèm dừng cứng, cô lập tác vụ theo kết nối và thực thi ngân sách đồng thời."
status: partial
status_detail: "core-tests/net/weft/listener vượt qua dưới trình thông dịch, bao phủ các trình dựng ListenerConfig, giải phóng khi hủy RAII của ConnectionLimiter và giới hạn PerIpLimiter; việc phục vụ socket mã gốc đầy đủ và tắt máy êm ái cần xác thực riêng biệt."
locale: "vi"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/vi/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

Bộ lắng nghe (listener) quản lý vòng đời gắn kết / chấp nhận kết nối
(bind / accept). Hành vi trên từng kết nối có thể cắm thay thế thông qua
giao thức `ConnectionRunner`, nhờ đó cùng một vòng lặp chấp nhận duy nhất
điều khiển được cả biến thể TCP thuần (`Server<H>.serve()`), kết thúc TLS
(`Server<H>.serve_tls(tls)` thông qua `TlsHttp1Runner<H>`) và HTTP/2 bản
rõ biết trước (`Server<H>.serve_h2c(limits)` thông qua `Http2cRunner<H>`)
mà không trùng lặp mã nguồn.

Mã nguồn: `core/net/weft/listener.vr`.

## Bắt đầu nhanh {#quick-start}

Cấu hình một `ListenerConfig` với thời gian xả tải êm dịu, `SO_REUSEPORT` và giới hạn đồng thời trên mỗi IP:

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## Tóm tắt API {#api-summary}

| Ký hiệu | Vai trò | Hành vi chính |
|---|---|---|
| `ListenerConfig` | Cấu hình vòng lặp chấp nhận & xả tải | `default()` đặt tối đa 10.000 kết nối, thời gian ân hạn xả tải 30 giây, giới hạn 100 kết nối mỗi IP; các hàm dựng `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Giao thức cắm thay thế theo từng kết nối | `run(&self, stream, peer)` điều khiển các kết nối đã chấp nhận; `refuse_overloaded(&self, stream)` từ chối kết nối khi ngân sách đã cạn. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Các trình chạy giao thức tích hợp sẵn | HTTP/1.1 thuần (tạo tác vụ ghi `503` giới hạn 1 giây khi quá tải), HTTP/1.1 kết thúc TLS và khung sườn h2c biết trước (hiện trả về `501 Not Implemented`). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Các phần tử cơ bản quản lý ngân sách đồng thời | Bộ đếm kết nối đang hoạt động toàn cục và theo từng IP, tự động giải phóng theo mô hình RAII khi hủy (drop). |

:::caution{title="Phạm vi kiểm chứng cho listener và tắt máy chủ"}

Các bài kiểm tra có trọng tâm ở trình thông dịch và mã gốc bảo toàn giá
trị lưu trữ thông qua `Shared<AtomicBool>` và `Shared<AtomicInt>`. Những
kiểm tra nguyên tử này chưa chứng minh được một vòng đời lắng nghe, hủy bỏ
hay tắt máy chủ hoàn chỉnh.

Các bài kiểm tra HTTP của trình thông dịch bao phủ phản hồi nhị phân, thời
hạn tiêu đề và hủy bỏ trước khi đọc. Thời gian sống của guard mutex vẫn
chưa hoàn thiện, đồng thời việc lan truyền hủy bỏ ở mã gốc và phục vụ đầu
cuối tới đầu cuối cần được xác thực riêng. Hãy xem các API dưới đây như
những hợp đồng chịu các giới hạn đó; xem
[phạm vi hỗ trợ backend bất đồng bộ](/vi/docs/stdlib/async#backend-coverage)
và [thời gian sống của guard](/vi/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` sử dụng giới hạn 10.000 kết nối, thiết lập
kết nối HTTP/1 mặc định, thời gian ân hạn xả tải 30 giây và giới hạn
trên mỗi IP là 100. `max_connections()` đọc giới hạn kết nối đã cấu hình.

Trên một `WeftApp`, `with_max_connections(n)`, `with_connection_config(cfg)`
và `with_listener_config(cfg)` cấu hình ngân sách kết nối cùng các thiết lập
cho từng kết nối (`listener_config()` mượn cấu hình thu được). Trên
`ListenerConfig`, các phương thức `with_drain_grace_ms`, `with_reuseport`,
`with_per_ip_max` và `with_io_uring_strategy` lần lượt cấu hình tắt êm dịu,
chia sẻ cổng, giới hạn theo từng nút ngang hàng và lựa chọn chiến lược
chấp nhận kết nối trên Linux.

## `ConnectionRunner` — chiến lược cắm thay thế theo từng kết nối {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Drive one accepted connection to completion. Owns the stream.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Refuse a connection because the listener-level budget is
    /// exhausted. Invoked synchronously inside the accept loop;
    /// runs on the accept task, not a spawned one.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Các kiểu hiện thực quyết định:

- có bọc socket trong TLS hay tầng vận chuyển nào khác không,
- sử dụng giao thức nào (HTTP/1.1, HTTP/2 qua ALPN, WebSocket),
- trả lời gì cho máy khách bị từ chối do quá tải.

Hai kiểu hiện thực HTTP/1.1 đi kèm trong thư viện chuẩn:

- `PlainHttp1Runner<H>` — HTTP/1.1 bản rõ, từ chối quá tải bằng một
  phản hồi `503 Service Unavailable` tối giản.
- `TlsHttp1Runner<H>` — bọc luồng trong TLS trước khi chạy HTTP/1.1,
  âm thầm đóng các socket quá tải (không thể nói bản rõ).

Ngoài ra còn có `Http2cRunner<H>` cho các kết nối HTTP/2 bản rõ biết trước
(đọc trực tiếp phần mở đầu 24 byte của máy khách HTTP/2; hiện là một khung
sườn phản hồi `501 Not Implemented` mà không điều phối tới `app`).

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` hiện thực `ConnectionRunner`, `Clone` và (với
`H: Send + Sync`) `Send` cùng `Sync`. `run` gọi `serve_http1` từ
`core.net.weft.connection`. `refuse_overloaded` sinh một tác vụ tách rời
với thời gian chờ tối đa 1.000 ms để ghi phản hồi `503 Service Unavailable`
cố định mà không làm nghẽn việc chấp nhận kết nối mới.

## `accept_loop` — lõi dùng chung cho mọi biến thể máy chủ Weft {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Tổng quát hóa theo runner — đa hình không chi phí thông qua đơn hình hóa
(monomorphisation), không có đối tượng giao thức đóng hộp trên đường dẫn
nóng. Vòng lặp thực hiện:

1. Kiểm tra token hủy bỏ; thoát nếu đã bị hủy.
2. Kiểm tra cờ `draining`; thoát nếu đã có yêu cầu xả tải.
3. Gọi `listener.accept_cancellable(&token)`. Khi gặp lỗi khác lỗi hủy
   bỏ (`EMFILE`, v.v.), ngủ 10 ms trước khi thử lại.
4. Khi thành công, vòng lặp chấp nhận tra cứu nút ngang hàng trong bản đồ
   riêng của nó và xin một khe theo từng nút ngang hàng, sau đó xin một
   khe kết nối toàn cục. Một kết nối bị từ chối được chuyển cho
   `runner.refuse_overloaded`.
5. Tác vụ kết nối nhận vé cấp phép (ticket) của nó và một runner chia sẻ
   cùng handler. Việc giải phóng vé sẽ trả lại các bộ đếm. Bản đồ nút
   ngang hàng vẫn ở lại trong vòng lặp chấp nhận.

Sau khi vòng lặp thoát, tiến hành xả tải: chờ các kết nối đang chạy hoàn
tất tối đa `drain_grace_ms` (dựa trên thăm dò, nhịp 50 ms).

## `Server<H>` — máy chủ HTTP/1.1 TCP thuần {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Bind a TCP listener and wrap it with the given handler.
    /// Honours config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Graceful drain: stop accepting new connections and signal
    /// keep-alive connections to stamp `Connection: close` next.
    public fn begin_drain(&self)

    /// Full shutdown: drain plus token cancel. Running handlers
    /// see cancellation on their next await point.
    public fn shutdown(&self)

    /// Run plain HTTP/1.1 until the token fires or the listener drains.
    public async fn serve(self) -> Result<(), Text>

    /// Run TLS-terminating HTTP/1.1 using `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Run prior-knowledge HTTP/2 cleartext using `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## Kết nối WebSocket {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` nhận quyền sở hữu một
handler duy nhất. Mỗi kết nối được chấp nhận truyền `WsSession` riêng của nó
vào phương thức `on_connect` của handler đó. Vì vậy một bộ đếm được lưu
trong handler sẽ quan sát được mọi phiên do máy chủ đó phục vụ. Kiểu
handler phải hiện thực `WsHandler`, `Send` và `Sync` đồng thời thỏa mãn
`'static`. Nó có thể nắm giữ trạng thái không có hiện thực `Clone`.

## Tắt máy chủ hai pha {#two-phase-shutdown}

Giai đoạn 1 — `begin_drain()`:

- Cờ `draining` chuyển sang `true`.
- Vòng lặp chấp nhận kiểm tra cờ ở đầu mỗi vòng lặp và thoát ra.
- Các kết nối keep-alive hiện có phát hiện cờ trên thông điệp HTTP/1.1
  tiếp theo của chúng và đóng dấu `Connection: close` lên phản hồi, để
  máy khách ngắt kết nối sạch sẽ sau thêm một lượt khứ hồi.

Giai đoạn 2 — `shutdown()`:

- Gọi `begin_drain()`.
- Hủy bỏ token hủy bỏ.
- Các tác vụ kết nối đang chạy ghi nhận việc hủy bỏ tại điểm `.await` hỗ trợ
  hủy bỏ tiếp theo thông qua token được nhân bản từ listener.
- Sau khi thăm dò tối đa `drain_grace_ms` (theo chu kỳ 50 ms), `accept_loop`
  trả về `Result.Ok(())` ngay cả khi các tác vụ kết nối tách rời vẫn chưa thoát.

Hai pha mang lại cho người vận hành một lựa chọn: xả tải mềm (không nhận
kết nối mới, hoàn tất những kết nối hiện có) so với dừng cứng (hủy bỏ
mọi thứ kèm thời gian ân hạn).

## Chuyển giao xanh/lam bằng `SO_REUSEPORT` {#soreuseport-blue-green-handoff}

Khi được cấu hình bằng `.with_reuseport(true)` (`ListenerConfig.reuseport` là
trường riêng tư), `ListenerConfig.bind_listener` gắn kết thông qua
`TcpListener.bind_reuseport`, cho phép nhiều tiến trình cùng gắn kết vào một
cổng. Quy trình mẫu:

1. Tiến trình mới khởi động với `reuseport: true`. Cả tiến trình cũ và
   tiến trình mới cùng chấp nhận kết nối song song.
2. Tiến trình mới thông báo sẵn sàng, tiến trình cũ bắt đầu xả tải.
3. Sau khi tiến trình cũ xả hết các kết nối hiện có, nó thoát ra.
4. Tiến trình mới giờ sở hữu hoàn toàn cổng.

Không rớt kết nối nào, không có khoảng trống lắng nghe.

Đối với QUIC / UDP, quy trình tương tự sử dụng bộ định tuyến ID kết nối
eBPF để các kết nối QUIC hiện có tiếp tục đi vào tiến trình cũ trong khi
các kết nối mới đi sang tiến trình mới. Hỗ trợ định tuyến ID kết nối
eBPF này cho QUIC hiện chưa được hiện thực.

## Lan truyền hủy bỏ {#cancellation-propagation}

Thời gian sống của một kết nối được giới hạn bởi:

- token hủy bỏ mức listener (`shutdown()`),
- `ConnectionConfig.idle_deadline_ms` theo từng kết nối được thực thi bởi
  `read_until` bên trong `serve_http1`,
- `TimeoutLayer.ms(N)` theo từng yêu cầu,
- các lỗi mức giao thức (RST, GOAWAY).

Token của listener được nhân bản vào mọi tác vụ kết nối được sinh ra.
Khi token mức listener bị hủy, mọi kết nối khả dụng đều nhìn thấy nó ở
lệnh `.await` tiếp theo — `read_cancellable`, `write_cancellable`, nhận
từ kênh, chờ bộ định thời — tất cả đều kiểm tra token. Đây là các ranh
giới lan truyền dự kiến; tính đúng đắn đầy đủ khi tắt máy chủ và dọn dẹp
ở mã gốc vẫn chịu các giới hạn về phạm vi kiểm chứng nêu trên.

## Các hạn chế đã biết {#known-limitations}

- Các bài kiểm tra nguyên tử và HTTP trên trình thông dịch chưa chứng minh được tính đúng đắn hoàn chỉnh khi phục vụ hoặc tắt máy chủ ở mã gốc (xem cảnh báo ở trên).
- `io_uring` multi-shot accept, bộ đệm cố định đã đăng ký (registered fixed buffers) và gửi zero-copy đòi hỏi thêm các intrinsic mức nhân hệ điều hành trên Linux.
- Định tuyến ID kết nối bằng eBPF cho khởi động lại xanh/lam UDP/QUIC không rớt kết nối hiện chưa được hiện thực.

## Tài liệu liên quan {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — đường ống HTTP/1.1](./connection)
- [WeftApp](./overview)
