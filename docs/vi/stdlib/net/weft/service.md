---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Thăm dò mức sẵn sàng của một dịch vụ Weft, điều phối yêu cầu với Permit affine, lắp ghép các lớp middleware mượn tham chiếu và áp dụng thời hạn cho từng yêu cầu."
status: partial
status_detail: "core-tests/net/weft/service vượt qua dưới trình thông dịch, bao phủ việc khởi tạo ServiceBuilder, Identity, Layer.wrap và TimeoutLayer; điều phối kiểu liên kết tổng quát của ServiceBuilder.layer và tính tương đương AOT gốc cần xác thực riêng biệt."
locale: "vi"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/vi/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` & `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` định nghĩa các giao thức xử lý yêu cầu có thể lắp ghép của Weft (`Service<Req, Resp>` và `Layer<Inner>`), thẻ sẵn sàng affine (`Permit`) và bộ lắp ghép middleware fluent (`ServiceBuilder<S>`). `core.net.weft.timeout` xây dựng cơ chế áp đặt hạn chót theo từng yêu cầu (`TimeoutLayer`) trên nền `Layer`.

## Bắt đầu nhanh {#quick-start}

Khởi tạo `Identity`, một `TimeoutLayer` cho từng yêu cầu và một `ServiceBuilder`:

```verum
mount core.net.weft.service.{Identity, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

fn main() {
    let _id = Identity.new();
    let _timeout = TimeoutLayer.ms(5_000);
    let built = ServiceBuilder.new(42).build();
    assert_eq(built, 42);
    print(f"weft service ok: {built}");
}
```

## `Service<Req, Resp>` và `Permit` affine {#service-and-affine-permit}

`Service<Req, Resp>` tách biệt việc thăm dò áp lực ngược (`poll_ready`) khỏi việc thực thi yêu cầu (`call`):

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

Mã ứng dụng nên lấy một `Permit<S, Req, Resp>` affine thông qua `ready(&mut service).await?` thay vì gọi `poll_ready` và `call` thủ công. Các quy tắc kiểu affine bảo đảm tĩnh rằng mỗi lần cấp quyền sẵn sàng chỉ cho phép tối đa một lần gọi `permit.dispatch(req).await`.

| Kết quả từ `poll_ready` | Hành vi của `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Tạm dừng cho đến khi waker đã đăng ký thông báo và thăm dò lại |
| `Poll.Ready(Result.Ok(()))` | Phân giải thành `Result.Ok(permit)` cho phép một lần `dispatch` |
| `Poll.Ready(Result.Err(error))` | Hoàn tất với `Result.Err(error)` |

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.{Poll};
mount core.async.waker.{Context};

type Counter is { polls: Int, total: Int };

implement Service<Int, Int> for Counter {
    type Error = Int;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Int>> {
        self.polls = self.polls + 1;
        if self.polls == 1 {
            cx.waker().wake_by_ref();
            return Poll.Pending;
        }
        Poll.Ready(Result.Ok(()))
    }

    async fn call(&mut self, amount: Int) -> Result<Int, Int> {
        self.total = self.total + amount;
        Result.Ok(self.total)
    }
}

async fn add(counter: &mut Counter, amount: Int) -> Result<Int, Int> {
    let permit: Permit<Counter, Int, Int> = ready<Counter, Int, Int>(counter).await?;
    permit.dispatch(amount).await
}
```

- `Permit` và `PollReadyFuture` mang tính `affine`; việc tiêu thụ `permit` trong `dispatch` giải phóng khoản mượn `&mut S` để có thể yêu cầu một giấy phép mới ngay sau đó.
- Việc thăm dò một `PollReadyFuture` sau khi nó đã trả về `Poll.Ready` sẽ gây panic.

## `Layer<Inner>`, `ServiceBuilder<S>` và `Identity` {#layer-servicebuilder-and-identity}

```verum
public type Layer<Inner> is protocol {
    type Wrapped;
    fn wrap(&self, inner: Inner) -> Self.Wrapped;
};

public type ServiceBuilder<S> is {
    inner: S,
};

implement<S> ServiceBuilder<S> {
    public fn new(svc: S) -> ServiceBuilder<S>;
    public fn layer<L: Layer<S>>(self, layer: &L) -> ServiceBuilder<L.Wrapped>;
    public fn build(self) -> S;
}
```

Các quy tắc lắp ghép chính:

- **`ServiceBuilder.layer` mượn `&L`**: hãy truyền `&layer` thay vì di chuyển `layer` theo giá trị. Nếu một `Layer` tùy chỉnh trả về lớp bọc mượn `&self`, bên gọi phải giữ lớp đó còn sống trong suốt thời gian sống của dịch vụ đã dựng. Các lớp chuẩn tạo ra các lớp bọc sở hữu `'static`: các lớp có trạng thái (`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, cùng `CircuitBreakerLayer` và `RetryLayer` trong `core.net.proxy`) nhân bản các handle `Shared<...>` nội bộ (với `RetryLayer` nhân bản ngân sách thử lại tùy chọn của nó khi được cấu hình), trong khi `TimeoutLayer` sao chép `Duration` của nó và bọc `inner` trong `Shared.new(inner)` bên trong `wrap`.
- **Bọc từ trong ra ngoài**: `.layer(&a).layer(&b)` bọc `inner` bằng `a` trước rồi bọc kết quả đó bằng `b`, do đó `b` thực thi trước đối với các yêu cầu đi vào và `a` chạy gần handler trong cùng hơn.
- **`Identity.new()`**: truyền nguyên vẹn dịch vụ bên trong qua, hữu ích cho các ngăn xếp middleware có điều kiện.

### Ví dụ lớp mượn tham chiếu {#borrowing-layer-example}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, _inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

## Ví dụ máy chủ hoàn chỉnh: lắp ghép middleware với `TimeoutLayer` {#worked-server-example-composing-middleware-with-timeoutlayer}

Ví dụ này bọc một `Router` trong `RateLimitLayer`, `TimeoutLayer`, và `LoadShedLayer`, rồi gắn nó với `WeftApp`:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{RateLimitLayer, LoadShedLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

type PingHandler is ();

implement Handler for PingHandler {
    type Error = WeftError;

    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong"))
    }
}

async fn run_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/ping", Method.Get, PingHandler);

    let rate_limit = RateLimitLayer.new(500, 50);
    let timeout = TimeoutLayer.ms(2_000);
    let load_shed = LoadShedLayer.with_retry_after(2);

    // Thứ tự đi vào: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Hạn chót theo từng yêu cầu (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)`, và `TimeoutLayer.new(duration)` bọc bất kỳ `Handler` nào trong `TimeoutHandler<H>` (lưu trữ handler bên trong dưới dạng `Shared<H>`).

- Mỗi yêu cầu nhận một hạn chót mới; các khoảng thời gian không dương lập tức trả về `WeftError.Timeout` trước khi điều phối. Các khoảng thời gian dương được làm tròn lên mili giây nguyên kế tiếp khi cần.
- Một handler trả về `WeftError` (như `WeftError.BadRequest`) bảo toàn lỗi của nó thông qua `IntoResponse.into_route_result`. Một lỗi tùy chỉnh được kết xuất qua phần triển khai `IntoResponse` của nó (ví dụ: giữ nguyên HTTP 422). Một hạn chót đã hết hạn trả về `WeftError.Timeout` (HTTP 504).
- Dưới trình thông dịch, tầng timeout chờ tác vụ yêu cầu và các tác vụ con của nó hoàn tất; các điểm tạm dừng quan sát thấy tín hiệu ngắt, trong khi mã chặn không nhường quyền có thể kéo dài thời gian chờ. Việc hạ bậc mã gốc cho tác vụ timeout tổng quát hiện chưa khả dụng.

## Xem thêm {#see-also}

- [Handler & trình trích xuất FromRequest](./handler)
- [Router](./router)
- [Áp lực ngược & xả tải](./backpressure)
- [Mô hình lỗi](./error)
