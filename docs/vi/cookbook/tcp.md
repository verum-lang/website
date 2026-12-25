---
title: Máy chủ echo TCP
description: "Máy chủ và máy khách echo chặn (blocking) hoàn chỉnh, đóng khung luồng byte, I/O từng phần và lỗi socket."
locale: "vi"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/vi/docs/cookbook/tcp"
---

# Máy chủ echo TCP {#tcp-echo-server}

TCP truyền tải một luồng byte có thứ tự. Một lần ghi có thể đến thành nhiều lần
đọc, và nhiều lần ghi có thể đến gộp trong một lần đọc. Giao thức ứng dụng phải
tự quy định ranh giới thông điệp của riêng mình.

Các chương trình dưới đây sử dụng socket chặn (blocking) và xử lý một kết nối.
Chúng là điểm khởi đầu để hiểu hành vi tầng truyền tải. Việc tiếp nhận đồng
thời, hạn chót yêu cầu (request deadline), hủy bỏ và rút cạn kết nối
(draining) đòi hỏi thêm logic phía máy chủ; xem
[listener của Weft](/vi/docs/stdlib/net/weft/listener).

Đối với bộ lắng nghe bất đồng bộ, `accept_async().await` chờ một kết nối. Dùng
`accept_future()` khi một bộ thực thi (executor) hoặc một nhánh `select` cần
thăm dò (poll) phép `accept` một cách tường minh. Một bộ lắng nghe rỗng trả về
`Pending`. Việc hủy bỏ future đang chờ (pending) giữ bộ lắng nghe ở trạng thái
mở và các kết nối đang xếp hàng vẫn sẵn sàng cho các lần `accept` sau. Sau khi
nhận `Ready`, hãy tạo một future mới cho kết nối tiếp theo — việc thăm dò lại
một `TcpAcceptFut` đã hoàn thành sẽ gây panic. Để chấp nhận kết nối có nhận
biết hủy bỏ, hãy dùng `accept_cancellable(&token)`.

## Máy chủ {#server}

Lưu chương trình hoàn chỉnh này vào tệp `src/main.vr` của một cog và chạy
`verum run --tier interpret`. Chương trình gắn vào giao diện loopback, chấp nhận
một máy khách, lặp lại (echo) từng khối dữ liệu nhận được, và thoát khi máy khách
đóng chiều ghi của nó.

```verum
mount core.net.tcp.{TcpListener, TcpStream};
mount core.io.protocols.{Read, Write, StreamError};

fn echo_once() -> Result<(), StreamError> {
    let listener = TcpListener.bind("127.0.0.1:7777")?;
    print("listening on 127.0.0.1:7777");
    let (accepted, _) = listener.accept()?;
    let mut stream: TcpStream = accepted;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;

    let mut buffer: List<Byte> = List.with_capacity(4096);
    while buffer.len() < 4096 { buffer.push(0); }
    loop {
        let count = stream.read(buffer.as_mut_slice())?;
        if count == 0 { break; }
        stream.write_all(&buffer.as_slice()[..count])?;
    }
    Result.Ok(())
}

fn main() {
    echo_once().unwrap();
}
```

`read` chỉ khởi tạo `count` byte đầu tiên. Máy chủ ghi ra đúng phần tiền tố đó,
chứ không ghi phần dư chưa sử dụng của bộ đệm. Mức tiêu thụ bộ nhớ của nó không
tăng theo số lượng byte được gửi trong suốt kết nối.

## Máy khách {#client}

Chạy chương trình hoàn chỉnh thứ hai này từ một cog khác trong khi máy chủ đang
chờ:

```verum
mount core.net.tcp.{TcpStream, Shutdown};
mount core.io.protocols.{Read, Write, StreamError};

fn ping() -> Result<(), StreamError> {
    let mut stream = TcpStream.connect("127.0.0.1:7777")?;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;
    stream.write_all("ping\n".as_bytes())?;
    stream.shutdown(Shutdown.Write)?;

    let mut reply: [Byte; 5] = [0; 5];
    stream.read_exact(&mut reply[..])?;
    assert_eq(Text.from_utf8(&reply[..]).unwrap(), "ping\n");
    Result.Ok(())
}

fn main() {
    ping().unwrap();
    print("echo received");
}
```

Máy khách biết trước độ dài phản hồi nên dùng `read_exact`. Việc đóng nửa chiều
ghi báo hiệu kết thúc đầu vào cho máy chủ trong khi vẫn giữ nửa chiều đọc sẵn
sàng nhận phản hồi. Một giao thức giữ kết nối mở sẽ cần một cơ chế phân định
ranh giới khác, chẳng hạn tiền tố độ dài hoặc ký tự phân tách.

## Thao tác từng phần và bộ đệm rỗng {#partial-operations-and-empty-buffers}

`write` trả về số byte được tầng truyền tải chấp nhận. Con số đó có thể nhỏ hơn
lát cắt (slice) được cung cấp (một lời gọi chặn đơn lẻ chỉ đưa qua tối đa 4096
byte mỗi lời gọi hệ thống). `Write.write_all` lặp lại thao tác cho đến khi toàn
bộ byte được ghi hoặc xảy ra lỗi; một lần ghi không tiến triển (zero-progress)
trả về `WriteZero`. Ghi thành công nghĩa là tầng truyền tải cục bộ đã tiếp nhận
dữ liệu, chứ không có nghĩa ứng dụng ở đầu bên kia đã xử lý hay lưu bền vững
dữ liệu đó.

`read` có thể trả về ít byte hơn số lượng yêu cầu. Với vùng đích khác rỗng,
`Ok(0)` nghĩa là phía đối tác đã đóng chiều ghi của mình. Vùng đích rỗng cũng
trả về 0 và do đó không thể dùng để phát hiện ngắt kết nối. `Read.read_exact`
lấp đầy toàn bộ vùng đích hoặc báo lỗi, bao gồm `UnexpectedEof` khi luồng dữ
liệu kết thúc bất ngờ.

Các thao tác đồng bộ chấp nhận lát cắt byte, bao gồm lát cắt trỏ vào `List<Byte>`
và mảng kích thước cố định. Đơn vị quan sát được của chúng là byte, độc lập với
biểu diễn nội bộ của container. Dữ liệu nhị phân, bao gồm các byte 0, tuyệt đối
không được chuyển đổi qua dạng văn bản.

## Thời gian chờ và xử lý lỗi {#timeouts-and-error-handling}

`set_read_timeout` và `set_write_timeout` nhận `Maybe.Some(milliseconds)`;
`Maybe.None` tắt thời gian chờ tương ứng của socket. Đây là các giới hạn ở cấp
độ socket cho từng thao tác chặn riêng lẻ. Chúng không áp đặt hạn chót cho toàn
bộ yêu cầu. Để giới hạn thời gian cho chính quá trình bắt tay kết nối ban đầu,
hãy dùng `TcpStream.connect_timeout(address, timeout_ms)`, hàm này áp dụng một
ngân sách mili-giây duy nhất trên các điểm cuối đã phân giải (việc phân giải địa
chỉ đồng bộ cũng tính vào ngân sách này) và trả về một `TcpStream` chặn.

Lỗi là các giá trị `StreamError` (được xuất lại dưới tên `IoError` trong
`core.io`). Kiểm tra `error.kind()` để lấy một `IoErrorKind`; không đối chiếu
mẫu với các biến thể không tồn tại như `IoError.Timeout` hay `IoError.Cancelled`.
Lỗi hết thời gian chờ của socket có thể xuất hiện dưới dạng `WouldBlock` hoặc
`TimedOut`, tùy theo hệ điều hành.

| Loại lỗi | Ý nghĩa và cách phản hồi |
|---|---|
| `WouldBlock`, `TimedOut` | Không có tiến triển trong ràng buộc vận hành của socket. Áp dụng chính sách thử lại hoặc hạn chót của ứng dụng. |
| `ConnectionReset`, `BrokenPipe` | Kết nối không còn sử dụng được cho thao tác đang thực hiện. Kết thúc phiên làm việc đó. |
| `ConnectionRefused` | Đích đến từ chối kết nối. Giới hạn số lần thử lại và áp dụng backoff. |
| `AddrInUse` | Địa chỉ bind đang bị chiếm dụng. Chọn địa chỉ khác hoặc chủ động cấu hình chia sẻ bộ lắng nghe. |
| `Interrupted` | Một lời gọi hệ thống bị gián đoạn. Chỉ thử lại khi ứng dụng vẫn cho phép thao tác đó. |
| `UnexpectedEof` | Phía đối tác đã kết thúc luồng trước khi `read_exact` hoàn tất. Xử lý thông điệp như bị cắt cụt. |

## Tùy chọn socket và dịch vụ đồng thời {#socket-options-and-concurrent-services}

`set_nodelay(true)` tắt thuật toán Nagle. Hãy cân nhắc lựa chọn dựa trên yêu
cầu độ trễ và kích thước gói tin của giao thức. `set_keepalive(true)` bật cơ
chế TCP keepalive; nó không thay thế cho hạn chót ở tầng ứng dụng.

`TcpListener` và `TcpStream` là các kiểu tài nguyên `affine` sở hữu các socket
đã gắn hoặc đã kết nối của chúng. Truyền một trong hai handle theo giá trị sẽ
chuyển quyền sở hữu; hãy mượn (borrow) bộ lắng nghe để chấp nhận kết nối hoặc
kiểm tra `local_addr()`. Việc hủy (drop) chủ sở hữu sẽ đóng bộ mô tả tệp
(file descriptor) bên dưới.

Hàng đợi chờ (backlog) và việc chia sẻ bộ lắng nghe được chọn tại thời điểm bind
bằng `TcpListener.bind_with_backlog(address, backlog)` (backlog mặc định là
1024) hoặc `TcpListener.bind_reuseport(address)`. Listen backlog là giới hạn
hàng đợi của nhân hệ điều hành, không phải giới hạn số trình xử lý đang hoạt
động trong ứng dụng. Hãy áp đặt giới hạn sau một cách tách biệt.

Bề mặt I/O bất đồng bộ (`AsyncRead`, `AsyncWrite`, `read_async`, `write_async`,
`write_all_bytes`, `read_cancellable`, `write_cancellable`) làm việc trên bộ đệm
`List<Byte>` (hoặc `&[Byte]` đối với `write_all_bytes`). `AsyncRead.poll_read`
và `read_async` đọc tối đa `buf.capacity()` byte (giới hạn trần 64 KiB mỗi lần
poll) và nối thêm các byte nhận được vào `buf`, vì vậy hãy cấp phát trước dung
lượng bằng `List.with_capacity(...)`; ngược lại, `Read.read` đồng bộ sẽ ghi đè
vào lát cắt khả biến được truyền vào. Đừng nhầm lẫn hai hợp đồng bộ đệm này.
Ngoài ra hãy xem lại
[lời gọi async háo hức và task handle](/vi/docs/cookbook/async-basics) trước khi
chuyển một vòng lặp accept chặn thành một dịch vụ đồng thời. Chỉ riêng từ khóa
`async` không tự thiết lập khả năng xử lý đồng thời, dọn dẹp khi hủy bỏ hay rút
cạn có giới hạn.

## Xem thêm {#see-also}

- [API Mạng](/vi/docs/stdlib/net)
- [Bộ lắng nghe Weft và giới hạn kết nối](/vi/docs/stdlib/net/weft/listener)
- [Cơ bản về Async / await](/vi/docs/cookbook/async-basics)
- [Xử lý lỗi](/vi/docs/language/error-handling)
