---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Thăm dò mức sẵn sàng của dịch vụ Weft, điều phối yêu cầu bằng giấy phép và kết hợp các lớp mượn tham chiếu."
locale: "vi"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/vi/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

Một `Service<Req, Resp>` xử lý các yêu cầu kiểu `Req` và trả về `Result<Resp, Self.Error>`. Các kiểu triển khai cung cấp `poll_ready` và `call`. Mã ứng dụng có thể dùng `ready` và `Permit.dispatch` để chờ có năng lực xử lý trước mỗi lần gọi.

## Chờ sẵn sàng và điều phối {#wait-for-readiness-and-dispatch}

| Kết quả từ `poll_ready` | Việc `ready` thực hiện |
| --- | --- |
| `Poll.Pending` | Chờ waker và thăm dò lại dịch vụ. |
| `Poll.Ready(Result.Ok(()))` | Trả về một giấy phép cho một yêu cầu. |
| `Poll.Ready(Result.Err(error))` | Trả về lỗi đó và hoàn tất future. |

Một dịch vụ trả về `Poll.Pending` sẽ sắp xếp đánh thức khi một lần thăm dò khác có thể tiến triển. Ví dụ này lập lịch thử lại ngay lập tức ở lần thăm dò đầu tiên. Một dịch vụ dùng hàng đợi có thể giữ lại waker cho đến khi có chỗ trống.

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.Poll;
mount core.async.waker.Context;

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

`Permit` và `PollReadyFuture` là các kiểu `affine`, và `dispatch` tiêu thụ giấy phép của nó. Hãy dùng xong giấy phép đó trước khi yêu cầu một giấy phép khác từ cùng một dịch vụ. Trình biên dịch từ chối lần điều phối thứ hai thông qua một giấy phép đã bị di chuyển. Bên gọi cũng phải duy trì quyền truy cập độc quyền xuyên suốt các biểu thức `await` tách biệt. Thăm dò lại một future sẵn sàng đã hoàn tất sẽ gây panic.

## Bọc một dịch vụ bằng một lớp {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` nhận quyền sở hữu giá trị bên trong. Phương thức `layer` của nó nhận `self` và một đối số lớp có kiểu `&L`, trong đó `L: Layer<S>`. Nó gọi `layer.wrap(inner)` và trả về `ServiceBuilder<L.Wrapped>`. Mỗi lần gọi tiếp theo bọc lấy kết quả trước đó. `build()` trả về giá trị cuối cùng.

Một lớp có thể trả về tham chiếu tới trạng thái của chính nó. Bên gọi phải giữ cho lớp đó còn sống trong suốt thời gian kết quả đang được sử dụng.

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

`Identity.new()` cung cấp một lớp mà `wrap` trả về giá trị bên trong không thay đổi.

## Đặt hạn chót cho yêu cầu {#set-a-request-deadline}

Dùng `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)`, hoặc `TimeoutLayer.new(duration)` từ `core.net.weft.timeout` cùng với một `Handler`. Truyền lớp dưới dạng tham chiếu cho `ServiceBuilder.layer` và gọi `build()` để thu được `TimeoutHandler` (lớp này bọc handler bên trong bằng `Shared<H>`). Mỗi yêu cầu nhận một hạn chót mới. Ngân sách thời gian không dương trả về `WeftError.Timeout` trước khi điều phối. Thời lượng dương được làm tròn lên đến mili-giây nguyên tiếp theo khi cần thiết.

Một phản hồi handler thành công giữ nguyên mã trạng thái và phần thân của nó. Một handler trả về `WeftError.BadRequest` giữ nguyên thông điệp vì `IntoResponse.into_route_result` của `WeftError` bảo toàn các lỗi khung dưới dạng `Result.Err`. Một lỗi tùy chỉnh sử dụng phần triển khai `IntoResponse` của riêng nó, vì vậy phản hồi với mã trạng thái 422 giữ nguyên trạng thái đó. Một yêu cầu hết hạn trả về `WeftError.Timeout`, ánh xạ tới HTTP 504.

Trình thông dịch chờ tác vụ yêu cầu và các tác vụ con của nó hoàn tất. Các điểm tạm dừng có thể ngắt một handler đang chờ xử lý. Mã chạy chặn (blocking), hoặc một handler bắt lấy tín hiệu ngắt, có thể kéo dài thời gian chờ. Hạ tầng hạ cấp mã gốc (native lowering) cho tác vụ yêu cầu tổng quát hiện chưa khả dụng.

## Tài liệu liên quan {#related-documentation}

- Xử lý yêu cầu Weft và các trình trích xuất. [Handler](./handler)
- Khớp tuyến và điều phối. [Router](./router)
