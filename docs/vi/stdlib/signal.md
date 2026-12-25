---
title: signal
description: "Đăng ký nhận tín hiệu tiến trình trên Linux và macOS"
status: partial
locale: "vi"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/vi/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

Trên Linux và macOS, hãy dùng `core.signal` để chờ một tín hiệu tiến trình hoặc giữ một đăng ký mở qua nhiều lần phát tín hiệu. Tên các tín hiệu đến từ `core.sys.signal.Signal`.

## Chờ một tín hiệu {#wait-for-one-signal}

| Hàm | Kết quả thành công |
| --- | --- |
| `ctrl_c()` | `()` sau `Signal.Int` |
| `terminate()` | `()` sau `Signal.Term` |
| `hup()` | `()` sau `Signal.Hup` |
| `shutdown_signals()` | Tín hiệu đầu tiên quan sát được trong `Signal.Int`, `Signal.Term`, hoặc `Signal.Hup` |
| `wait_for(signals)` | Một tín hiệu từ lát cắt (slice) được cung cấp |

Mỗi hàm là bất đồng bộ và trả về `Result` với kiểu lỗi `SignalStreamError` (`Result<(), SignalStreamError>` đối với `ctrl_c`, `terminate`, và `hup`; `Result<Signal, SignalStreamError>` đối với `shutdown_signals` và `wait_for`). `wait_for` trả về `SignalStreamError.EmptySubscription` nếu lát cắt rỗng.

## Giữ đăng ký mở {#keep-a-subscription-open}

`signal_stream(signals)` đăng ký các tín hiệu được yêu cầu và trả về `Result<SignalStream, SignalStreamError>`. Một ứng dụng dòng lệnh (terminal) có thể đăng ký nhận thay đổi kích thước cửa sổ một lần và giữ luồng này cùng với các nguồn đầu vào khác.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` trả về `Result.Ok(Maybe.Some(signal))` khi có thông báo đang chờ hoặc `Result.Ok(Maybe.None)` khi không có. Nó lấy khóa của bộ đăng ký (registry) và trả về mà không chờ tín hiệu được gửi tới.
- `stream.next().await` trả về `Maybe.Some(Result.Ok(signal))` khi có tín hiệu và `Maybe.Some(Result.Err(error))` khi việc thăm dò (polling) gặp lỗi. Một luồng rỗng trả về `Maybe.None` ngay lập tức. Một luồng đang hoạt động sẽ thăm dò lại sau một khoảng ngủ bất đồng bộ 20 ms khi chưa có gì đang chờ.
- `SignalStream` triển khai `AsyncIterator` với kiểu phần tử là `Result<Signal, SignalStreamError>`.

Mỗi đăng ký bắt đầu tại trạng thái phát hiện tại. Hai đăng ký chồng lấn đều có thể quan sát được một lần phát sau đó, và việc thăm dò một đăng ký vẫn giữ nguyên thông báo cho đăng ký kia. Việc lặp lại một tín hiệu trong đầu vào chỉ tạo ra một đăng ký cho tín hiệu đó. Nhiều lần phát tín hiệu có thể gộp lại thành một thông báo.

## Đăng ký và lỗi {#registration-and-errors}

Tiến trình giữ lại mỗi bộ theo dõi nhân (kernel watch) trong suốt vòng đời của nó, kể cả sau khi từng luồng riêng lẻ bị hủy (drop). Hãy phối hợp mọi thay đổi trực tiếp đối với cách xử lý của cùng một tín hiệu với chủ sở hữu đó. Nếu việc đăng ký một tập hợp bị lỗi giữa chừng, các đăng ký đã thành công trước đó vẫn thuộc quyền sở hữu của tiến trình.

`SignalStreamError.Uncatchable(signal)` xác định `Signal.Kill` hoặc `Signal.Stop`. `SignalStreamError.OperatingSystem(signal, error)` bảo toàn lỗi hệ điều hành khi đăng ký hoặc thăm dò bộ theo dõi. `SignalStreamError.Poisoned` báo cáo khóa bộ đăng ký bị nhiễm độc (poisoned). `SignalStreamError.SequenceExhausted(signal)` báo cáo chuỗi thông báo cho tín hiệu đó đã cạn.

## Hàm gọi lại tự động {#automatic-callbacks}

Trên macOS và Linux, `core.sys.signal.on_signal(signal, handler)` đăng ký một
`fn()` đồng bộ không bắt giữ biến (no captures). Một worker thời gian chạy nhận
các thông báo của hệ điều hành và gọi hàm gọi lại (callback) hiện tại. Tiến
trình có thể nhận nhiều lần phát của một tín hiệu trước khi worker chạy. Hàm gọi
lại chạy một lần cho lô đó. Một lần đăng ký kế tiếp sẽ thay thế hàm gọi lại cho
các lần phát trong tương lai.

`raise_signal` có thể trả về trước khi worker gọi hàm gọi lại. Bên gọi cần
quan sát sự hoàn tất có thể chờ một bộ đếm nguyên tử hoặc một
`core.sys.signal.SignalFlag` (`set()`, `clear()`, `take()`, `is_set()`) được
cập nhật bởi trình xử lý.

`core.shell.signal.SignalGuard.install(signal, handler)` gắn hàm gọi lại với
một guard. Giải phóng guard hiện tại sẽ khôi phục cách xử lý trước đó của hệ
điều hành. Giải phóng một guard cũ hơn sẽ giữ nguyên bản thay thế của nó đang
hoạt động. Một hàm gọi lại có bắt giữ dữ liệu sẽ trả về
`SignalError.RequiresOwnedRegistration(signal)` từ `on_signal`. Hãy dùng đăng ký
có phạm vi để kiểm soát nơi và thời điểm hàm gọi lại như vậy chạy.

## Phát hàm gọi lại theo phạm vi {#scoped-callback-delivery}

Trên macOS và Linux, `core.sys.signal.SignalRegistration.install(signal, handler)`
lấy một bộ theo dõi và lưu một `fn()` đồng bộ trong một đăng ký `affine`.
Trình xử lý có thể bắt giữ dữ liệu còn hiệu lực trong suốt thời gian tồn tại của
đăng ký. Gọi `dispatch_pending()` trên luồng cần chạy trình xử lý. Nó trả về
`Result.Ok(true)` sau một hàm gọi lại cho một lô tín hiệu khác rỗng, hoặc
`Result.Ok(false)` khi bộ theo dõi yên tĩnh.

`registration.replace(handler)` trả về đăng ký với hàm gọi lại mới của nó.
Hàm gọi lại mới nhận bất kỳ thông báo nào đang chờ. `close()` (hoặc drop đăng
ký) khôi phục cách xử lý trước đó. Một đăng ký theo phạm vi ngăn các bộ theo
dõi khác cũng như các thao tác thô `ignore_signal` và `reset_signal` thay đổi
cách xử lý của nó.
Khi không có bộ theo dõi nào đang hoạt động, `ignore_signal` cài đặt hành động
bỏ qua của hệ điều hành và `reset_signal` khôi phục hành động mặc định. Cả hai
đều từ chối `Signal.Kill` và `Signal.Stop`.

Một ứng dụng gốc Linux AArch64 độc lập (freestanding) cài đặt một trình xử lý
có bắt giữ biến hiện dừng ở bước liên kết (link time). Các đường dẫn cấp phát
và ngoại lệ của nó tham chiếu đến các hàm bộ nhớ, I/O và API lưu trữ cục bộ
theo luồng (TLS) của POSIX.
