---
sidebar_position: 9
title: "Transport — giao thức song công theo byte"
description: "WeftTransport — giao thức song công theo byte trừu tượng trên List<Byte> hỗ trợ đọc có thể hủy, hạn chót theo giai đoạn và bản triển khai bao phủ cho TcpStream."
locale: "vi"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/vi/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Lớp hạ tầng giúp đường ống kết nối HTTP/1.1 hoạt động đồng nhất
trên TCP thuần, TCP bọc TLS và các kênh truyền tải song công theo byte khác.

Mã nguồn: `core/net/weft/transport.vr`.

## `WeftTransport` — giao thức song công theo byte {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Địa chỉ đồng cấp phục vụ ghi nhật ký, truy vết và danh sách truy cập.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Thực hiện một lần thử đọc không chặn. Trạng thái Pending giữ nguyên `buf`
    /// và yêu cầu một lần thăm dò khác để việc hủy và hạn chót
    /// vẫn có thể quan sát được giữa các lần thử.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Đọc có thể hủy. Result bên ngoài là kênh hủy;
    /// Result bên trong là kết quả đọc thông thường. Đường ống kết nối
    /// điều khiển hàm này để token tắt máy của listener có thể
    /// chạm tới các tác vụ đọc sẵn sàng trong thời gian giới hạn.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Thực hiện một lần thử ghi và báo cáo số byte đã được chấp nhận.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Nhận quyền sở hữu một khung dữ liệu và trả về thành công sau khi mọi byte đã được ghi.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Đóng một nửa theo chiều ghi. Cho phép không làm gì (no-op) đối với các tầng truyền tải
    /// không có thao tác tắt máy có nghĩa (vsock loopback, mock trong bộ nhớ).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Các kiểu triển khai **phải** nhận biết tín hiệu hủy trên `read_cancellable` —
đây là cơ chế giúp token tắt máy của listener chạm tới các lần đọc
sẵn sàng trong thời gian hữu hạn.

`write_async` và `write_frame` **có thể** bỏ qua tín hiệu hủy — phản hồi nên
hoàn tất việc ghi một khi đã bắt đầu. Giai đoạn dừng cứng (hard-stop) của quá trình tắt máy êm dịu đóng vai trò
van an toàn cho các thao tác ghi bị kẹt.

## Hạn chót theo giai đoạn và `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Bên cạnh `WeftTransport`, `core.net.weft.transport` cung cấp các hàm gốc
thăm dò tường minh có nhận biết hạn chót và hỗ trợ hủy:

```verum
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)` chuyển đổi một ngân sách thời gian dương tính theo mili-giây thành một
`Instant` đơn điệu tuyệt đối (giá trị `0` hoặc âm trả về `Maybe.None`, vô hiệu hóa
ngân sách đó). Việc khởi tạo `WeftReadFuture` qua `read_until` không thực hiện I/O nào. Ở
mỗi lần `poll`, nó kiểm tra `token.throw_if_cancelled()` trước tiên, sau đó kiểm tra
`read_deadline_elapsed(deadline, Instant.now())`, và chỉ sau đó mới gọi
`poll_transport_read` — vì vậy việc hủy được ưu tiên nếu xảy ra đồng thời với
trạng thái sẵn sàng hoặc hết hạn chót. `transport_read_cancellable` điều chỉnh `read_until`
với `Maybe.None` về dạng lồng nhau `Result<Result<Int, IoError>, CancellationError>`.

## Triển khai bao phủ cho `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

Việc định nghĩa giao thức tách biệt khỏi `core.net.tcp` cho phép `TcpStream` tiếp nhận
`WeftTransport` thông qua một bản triển khai bao phủ (blanket implementation), đồng thời mang lại cho các bộ thích ứng TLS và
các tầng truyền tải tùy chỉnh một điểm gắn kết duy nhất.

## Các kiểu triển khai khác {#other-implementors}

| Kiểu | Mô-đun | Ghi chú |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Triển khai bao phủ trong `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Cung cấp một `TlsStream` đã thiết lập cho các trình chạy HTTP và WebSocket. |
| Tầng truyền tải tùy chỉnh / giả lập | Mã người dùng hoặc kiểm thử | Bất kỳ kiểu nào triển khai `WeftTransport` (như ống dẫn trong bộ nhớ cho kiểm thử) đều hoạt động với `serve_http1` và `WsSession`. |

Các bản triển khai `WeftTransport` cho socket miền Unix (`UnixStream`), vsock, và luồng hai chiều QUIC không nằm trong `core.net.weft`.

## Bộ đệm định kiểu byte {#byte-typed-buffers}

`WeftTransport` truyền `List<Byte>` xuyên suốt từ đầu đến cuối qua `poll_transport_read`,
`read_cancellable`, `write_async`, và `write_frame`, khớp trực tiếp với `AsyncRead` và
`AsyncWrite` mà không cần chuyển đổi phần tử ở mỗi lần await.

## Hợp đồng hủy {#cancellation-contract}

Trong `read_cancellable`, lớp `Result<_, CancellationError>` bên ngoài mang thông tin
hủy: khi token được kích hoạt, `WeftReadFuture.poll` trả về
`WeftReadError.Cancelled(reason)` và `transport_read_cancellable` ánh xạ giá trị đó
thành `Result.Err(reason)`. Lớp `Result<Int, IoError>` bên trong mang kết quả
đọc thông thường: số byte đọc được hoặc một lỗi I/O, với `0` biểu thị EOF / đóng
kết nối sạch.

Giữa các lần thăm dò đang chờ, `WeftReadFuture` đánh thức `Waker` của bên gọi để
tín hiệu hủy và hạn chót theo giai đoạn vẫn quan sát được dưới cơ chế thăm dò hợp tác
ngay cả khi không có sự kiện sẵn sàng từ tầng truyền tải; việc thăm dò lại mang tính hợp tác này
không phải là cơ chế đánh thức từ reactor đang tạm dừng (parked) và không đảm bảo một độ trễ đánh thức
cụ thể nào.

`write_async` và `write_frame` không để lộ kênh hủy bên ngoài —
một khi thời gian chạy đã giao bộ đệm cho nhân hệ điều hành, việc thu hồi nó sẽ gây tranh chấp (race). Khi một
thao tác ghi phải bị ngắt trong quá trình tắt máy cứng, listener gọi
`shutdown_write` để đóng một nửa socket khiến các lần ghi tiếp theo thất bại và
tác vụ kết nối có thể thoát ra.

## Trạng thái {#status}

- **Triển khai**: giao thức `WeftTransport`, các hàm trợ giúp `WeftReadFuture` / `read_until` / `read_deadline`, bản triển khai bao phủ cho `TcpStream`, và bộ thích ứng `TlsTransport`.
- **Giới hạn**: các bộ thích ứng `WeftTransport` tích hợp sẵn cho socket miền Unix, vsock, và luồng hai chiều QUIC chưa khả dụng; `WeftReadFuture` dựa trên việc thăm dò lại hợp tác thay vì tạm dừng (park) trên reactor.

## Tài liệu liên quan {#related-documentation}

- [Connection — đường ống HTTP/1.1](./connection)
- [TLS](../tls/)
- [Listener](./listener)
