---
sidebar_position: 9
title: "Transport — giao thức song công theo byte"
description: "WeftTransport — giao thức song công theo byte trừu tượng trên List<Byte> hỗ trợ đọc có thể hủy, hạn chót theo giai đoạn và bản triển khai cụ thể cho TcpStream."
status: partial
status_detail: "core-tests/net/weft/transport vượt qua dưới trình thông dịch, bao phủ read_deadline, ngữ nghĩa biên của read_deadline_elapsed và định dạng WeftReadError; I/O WeftTransport trên socket thực và tính tương đương AOT gốc cần xác thực riêng biệt."
locale: "vi"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/vi/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Lớp hạ tầng giúp đường ống kết nối HTTP/1.1 hoạt động đồng nhất
trên TCP thuần, TCP bọc TLS và các kênh truyền tải song công theo byte khác.

Mã nguồn: `core/net/weft/transport.vr`.

## Bắt đầu nhanh {#quick-start}

Tính toán một hạn chót theo giai đoạn tùy chọn bằng `read_deadline` và kiểm tra xem nó đã hết hạn so với `Instant.now()` hay chưa:

```verum
mount core.net.weft.transport.{read_deadline, read_deadline_elapsed};
mount core.time.instant.{Instant};

fn main() {
    let no_deadline = read_deadline(0);
    assert(no_deadline.is_none());
    let deadline = read_deadline(5_000);
    assert(deadline.is_some());
    assert(!read_deadline_elapsed(deadline, Instant.now()));
    print("weft transport deadline ok\n");
}
```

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
    /// Result bên trong là kết quả đọc thông thường. Đường ống
    /// kết nối điều phối hàm này để token tắt máy của listener có thể
    /// chạm tới các thao tác đọc khả dụng trong thời gian hữu hạn.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Thực hiện một lần thử ghi và báo cáo số byte đã được chấp nhận.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Nhận quyền sở hữu một khung và trả về thành công sau khi toàn bộ byte đã được ghi.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Đóng nửa chiều ghi. Cho phép bỏ qua không làm gì đối với các kênh truyền tải
    /// không có thao tác tắt máy có nghĩa (vsock loopback, giả lập trong bộ nhớ).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Các kiểu triển khai **bắt buộc** phải nhận biết hủy bỏ trên `read_cancellable` —
đây là cơ chế giúp token tắt máy của listener chạm tới các thao tác
đọc khả dụng trong thời gian hữu hạn.

`write_async` và `write_frame` **có thể** bỏ qua việc hủy bỏ — phản hồi nên
được ghi hoàn tất một khi đã bắt đầu. Giai đoạn dừng cứng của quá trình tắt máy
nhẹ nhàng là van an toàn cho các thao tác ghi bị kẹt.

## Hạn chót giai đoạn và `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Bên cạnh `WeftTransport`, `core.net.weft.transport` cung cấp các nguyên thủy
poll có thể hủy và nhận biết hạn chót một cách tường minh:

```verum
// Triển khai `Display` và `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Tất cả bốn trường đều riêng tư; khởi tạo qua `read_until(...)`.
// Triển khai `Future<Output = Result<Int, WeftReadError>>`.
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

`read_deadline(ms)` chuyển đổi một ngân sách mili-giây dương thành một `Instant`
đơn điệu tuyệt đối (`0` hoặc giá trị âm trả về `Maybe.None`, vô hiệu hóa ngân sách).
Việc khởi tạo `WeftReadFuture` qua `read_until` không thực hiện I/O nào. Ở mỗi
lần `poll`, nó kiểm tra `token.throw_if_cancelled()` trước, sau đó kiểm tra
`read_deadline_elapsed(deadline, Instant.now())`, rồi mới gọi
`poll_transport_read` — vì vậy việc hủy bỏ được ưu tiên nếu xảy ra đồng thời
với trạng thái sẵn sàng hoặc hết hạn chót. `transport_read_cancellable` điều hợp
`read_until` với `Maybe.None` sang dạng lồng `Result<Result<Int, IoError>, CancellationError>`.

## Bản triển khai cho `TcpStream` {#blanket-impl-for-tcpstream}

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

Việc định nghĩa giao thức tách biệt khỏi `core.net.tcp` cho phép `TcpStream`
áp dụng `WeftTransport` thông qua một bản triển khai cụ thể, đồng thời mang lại
cho các bộ điều hợp TLS và các kênh truyền tải tùy chỉnh một điểm gắn kết duy nhất.

## Các kiểu triển khai khác {#other-implementors}

| Kiểu | Mô-đun | Ghi chú |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Bản triển khai cụ thể trong `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Phơi bày một `TlsStream` đã thiết lập cho các trình chạy HTTP và WebSocket. |
| Truyền tải tùy chỉnh / giả lập | Mã người dùng hoặc kiểm thử | Bất kỳ kiểu nào triển khai `WeftTransport` (như đường ống trong bộ nhớ cho kiểm thử) đều hoạt động với `serve_http1` và `WsSession`. |

Các bản triển khai `WeftTransport` cho Unix-domain socket (`UnixStream`), vsock
và luồng hai chiều QUIC không được bao gồm trong `core.net.weft`.

## Bộ đệm định kiểu theo byte {#byte-typed-buffers}

`WeftTransport` truyền `List<Byte>` xuyên suốt từ đầu tới cuối qua `poll_transport_read`,
`read_cancellable`, `write_async` và `write_frame`, khớp trực tiếp với `AsyncRead` và
`AsyncWrite` mà không tốn chi phí chuyển đổi từng phần tử ở mỗi lần await.

## Hợp đồng hủy bỏ {#cancellation-contract}

Trong `read_cancellable`, `Result<_, CancellationError>` bên ngoài mang theo
trạng thái hủy bỏ: khi token kích hoạt, `WeftReadFuture.poll` trả về
`Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))` và
`transport_read_cancellable` ánh xạ giá trị đó thành `Result.Err(reason)`. `Result<Int, IoError>` bên trong mang kết quả đọc
bình thường: số byte đã đọc hoặc lỗi I/O, với `0` biểu thị EOF / đóng sạch.

Giữa các lần poll đang pending, `WeftReadFuture` đánh thức `Waker` của bên gọi
để việc hủy bỏ và các hạn chót giai đoạn vẫn có thể quan sát được dưới cơ chế poll
hợp tác ngay cả khi sự kiện sẵn sàng truyền tải không đến; lần poll lại hợp tác này
không phải là một lệnh đánh thức reactor đang đỗ và không bảo đảm một độ trễ
đánh thức cụ thể nào.

`write_async` và `write_frame` không phơi bày kênh hủy bỏ bên ngoài —
một khi runtime đã trao bộ đệm cho nhân hệ điều hành, việc thu hồi nó sẽ gây
tranh chấp dữ liệu (race). Khi một thao tác ghi phải bị ngắt trong lúc tắt máy
cứng, listener gọi `shutdown_write` để đóng nửa socket nhằm làm các lần ghi
sau thất bại và tác vụ kết nối có thể thoát ra.

## Các giới hạn hiện tại {#known-limitations}

- Các bộ điều hợp `WeftTransport` tích hợp sẵn cho Unix-domain socket, vsock và luồng hai chiều QUIC không được bao gồm trong `core.net.weft`.
- `WeftReadFuture` dựa vào việc poll lại hợp tác thay vì đánh thức reactor đang đỗ khi kiểm tra hạn chót và hủy bỏ giữa các lần đọc pending.

## Tài liệu liên quan {#related-documentation}

- [Connection — đường ống HTTP/1.1](./connection)
- [TLS](../tls/)
- [Listener](./listener)
