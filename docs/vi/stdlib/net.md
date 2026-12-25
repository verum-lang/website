---
sidebar_position: 1
title: net
description: "TCP, UDP, HTTP, TLS và DNS thông qua giao diện mạng và runtime nền tảng của Verum."
status: partial
locale: "vi"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/vi/docs/stdlib/net"
---

# `core.net` — Kết nối mạng {#core-net-networking}

Các API mạng sử dụng giao diện hệ thống của Verum. Bộ xử lý trình thông dịch trên máy chủ (host interpreter) có thể
sử dụng `std::net` của Rust và libc; mã mạng AOT được sinh ra phải tuân thủ ranh giới
nghiêm ngặt không phụ thuộc libc (no-libc). Cả hai đường dẫn đều phải triển khai cùng một ngữ nghĩa API.
Xem [các yêu cầu phụ thuộc cho host và AOT](/vi/docs/architecture/no-libc-architecture).

`core.net.url.Url.parse` phân tích một URL thành các thành phần của nó. Phương thức `host()`
trả về tên máy chủ (host) từ phần authority của URL. Với một URL như
`https://user@example.org:443/path`, host trả về là `example.org`.
Một URL không có authority sẽ trả về `None`. Nạp `Url` từ `core.net` cho kiểu URL tổng quát và `HttpUrl` cho kiểu URL của HTTP client.

URL đã phân tích cũng cung cấp scheme ở dạng chữ thường thông qua `scheme()` và cổng số tường minh thông qua `port()`. Cổng sẽ là `None` khi URL lược bỏ nó.

Một tầng truyền tải HTTP triển khai `core.net.http.HttpClient` có thể tiêu thụ
yêu cầu bằng `request.into_parts()`. Bộ giá trị trả về gồm phương thức, URL, phiên bản
HTTP, các header và phần thân (body) tùy chọn có quyền sở hữu. `None` và một phần thân rỗng
được cung cấp tường minh vẫn phân biệt được với nhau.

Việc sao chép (clone) một `core.net.http.Cookie` bảo toàn chính sách `SameSite` tùy chọn của nó. Một cookie không có chính sách sẽ lược bỏ thuộc tính này khỏi `to_set_cookie_header()`. Giá trị tường minh `SameSite.None` tạo ra `SameSite=None`. `SameSite.Lax` và `SameSite.Strict` giữ nguyên giá trị header tương ứng.

## Bản ghi DNS {#dns-records}

`core.net.dns.DnsRecord.record_type()` trả về một `Text` có quyền sở hữu chứa
ký hiệu gợi nhớ của bản ghi, chẳng hạn `A`, `AAAA` hoặc `MX`. Nhãn này vẫn
còn giá trị sử dụng sau khi bản ghi ra khỏi phạm vi.

## Thời gian chờ kết nối TCP {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` nhận một
điểm cuối `ToSocketAddrs` và giá trị thời gian chờ dương tính bằng mili-giây. Các kết nối
ứng viên dùng chung một ngân sách thời gian đơn điệu. Phân giải tên đồng bộ cũng
tiêu thụ ngân sách này và có thể trả về sau thời hạn. Lệnh gọi thành công
trả về một luồng đồng bộ (blocking stream) hỗ trợ các giao thức chuẩn `Read` và `Write`.

Một `SocketAddr` giữ nguyên địa chỉ IP, thông tin luồng IPv6 và phạm vi giao diện
khi bạn gọi `with_port(port)`. Số cổng nằm trong khoảng từ 0 đến 65535. Dùng
`address.with_port(0)` để yêu cầu hệ thống cấp một cổng khả dụng khi gắn kết (bind) socket mới.

## Thời gian chờ socket và lớp lưu lượng {#socket-timeouts-and-traffic-class}

Trên luồng TCP và socket UDP, `set_read_timeout` và `set_write_timeout`
tác động lên từng chiều riêng biệt. Truyền `Maybe.None` để xóa thời gian chờ đó.
Trên Windows, giá trị thời gian chờ phải nằm trong phạm vi số nguyên không dấu 32-bit tính bằng mili-giây.

Đối với UDP, `set_ip_tos` và `set_ipv6_tclass` yêu cầu đặt lớp lưu lượng (traffic class) đầu ra.
Các lệnh gọi tương ứng `set_ip_recvtos` và `set_ipv6_recvtclass`
yêu cầu dữ liệu phụ trợ (ancillary data) cho các datagram đầu vào. Hãy kiểm tra từng kết quả trả về. Nhà cung cấp socket
có thể từ chối một tùy chọn. Riêng một yêu cầu thành công không thể khẳng định
lớp lưu lượng mà phía đối tác đã thực nhận.

## Quyền sở hữu socket {#socket-ownership}

Một `TcpStream` hoặc `UdpSocket` sở hữu tay cầm socket của nó. Trên Linux và macOS,
`try_clone()` trả về một tay cầm thứ hai trỏ tới cùng điểm cuối. Mỗi tay cầm
đóng độc lập với nhau, do đó bản sao có thể gửi và nhận sau khi
bản gốc ra khỏi phạm vi. Trên Windows, cả hai phương thức đều trả về lỗi I/O
với loại `Unsupported`.

`TcpListener` và `UnixListener` có tính chất affine (chỉ dùng một lần / chuyển quyền sở hữu). Việc di chuyển một listener sẽ chuyển giao
quyền sở hữu. Khi hủy (drop) chủ sở hữu, bộ mô tả tệp (descriptor) của nó sẽ bị đóng. Giá trị trả về từ
`as_raw_fd()` là giá trị được mượn. Hãy nhân bản nó trước khi trao cho chủ sở hữu khác một
tay cầm có thể đóng độc lập.

## Listener kế thừa {#inherited-listeners}

Trên Linux và macOS, hãy gọi `core.net.shutdown.listen_fds()` lúc khởi động,
trước khi tái sử dụng bộ mô tả hoặc khởi tạo luồng thực thi. Hàm này kiểm tra `LISTEN_PID`
so với tiến trình hiện tại và đọc giá trị thập phân dương `LISTEN_FDS`.
Nếu trình giám sát cung cấp `LISTEN_PIDFDID`, tiến trình cũng phải
có khả năng xác minh danh tính pidfd trên Linux của mình. Lệnh gọi thành công sẽ bật cờ
close-on-exec trên mọi bộ mô tả được công bố, bắt đầu từ số 3. Lỗi xảy ra
trên một bộ mô tả sau có thể để lại các bộ mô tả trước đó ở trạng thái đã đánh dấu close-on-exec.

`listen_fd(index)` tra cứu một vị trí đánh số từ 0. Hãy lấy tất cả các vị trí
trước khi đóng bất kỳ bộ mô tả nào. Biến môi trường được giữ lại, và các lần
tra cứu lặp lại trả về cùng một số hiệu bộ mô tả.

Chỉ dùng `core.net.shutdown.tcp_listener_from_raw_fd(fd)` hoặc
`core.net.shutdown.unix_listener_from_raw_fd(fd)` trong khối `unsafe`
nếu bạn sở hữu độc quyền bộ mô tả đó và có thể ngăn chặn việc đóng
hoặc thay thế đồng thời. Hàm kiểm tra họ socket, kiểu luồng
và trạng thái lắng nghe, đồng thời bật cờ close-on-exec. Khi thành công, chỉ dùng
listener được trả về. Khi gặp `Err(IoError)`, bạn vẫn sở hữu bộ mô tả đó.
Địa chỉ Unix listener phải biểu diễn được dưới dạng UTF-8. Trên các nền tảng khác,
những hàm này trả về lỗi thao tác không được hỗ trợ.

## Luồng miền Unix {#unix-domain-streams}

Trên Linux và macOS, `core.net.unix.UnixListener.bind(&path)` tạo ra một
listener luồng cục bộ. Phía client sử dụng `UnixStream.connect(&path)`. Cả
`listener.accept()` và `listener.accept_async().await` đều trả về luồng của đối tác
cùng tên đường dẫn tùy chọn của nó. Hãy xóa tên đường dẫn của socket hệ thống tệp
sau khi đóng listener nếu bạn cần tái sử dụng tên đó.

`UnixStream.read_async(&mut bytes).await` nối dữ liệu vào một `List<Byte>` đã được
cấp phát sẵn chỗ cho thao tác đọc. Kết quả trả về số byte đã nối thêm.
Sau khi đối tác gọi `shutdown(ShutdownKind.Write)`, lệnh đọc trả về 0
khi toàn bộ các byte đã gửi trước đó đã được tiêu thụ hết.

Dùng `stream.peer_cred()` để truy vấn nhân hệ điều hành lấy thông tin đối tác đang kết nối. Kết quả
thành công chứa bản ghi `PeerCred` với mã tiến trình
(`pid: Int32`), mã người dùng hiệu lực (`uid: UInt32`) và mã nhóm hiệu lực
(`gid: UInt32`). Giá trị PID âm biểu thị tiến trình không xác định.
Hãy sử dụng kết quả của truy vấn này khi kiểm tra danh tính. Mã ứng dụng có thể
khởi tạo các bản ghi với những con số tùy ý.

### Truyền bộ mô tả tệp {#passing-file-descriptors}

Bản triển khai `SCM_RIGHTS` trong `core/net/unix.vr` nhắm tới Linux
và macOS 64-bit little-endian. Cả hai phương thức đều trả về `Result<Int, FdPassingError>`.
Sử dụng `core.sys.common.FileDesc` cho kiểu bộ mô tả.
Giá trị đếm cho biết số byte tải trọng đã truyền. Hãy cung cấp một lát cắt byte không rỗng.
Mỗi lệnh gọi xử lý tối đa 4096 byte và 253 bộ mô tả.

- `stream.send_fds(buf, fds)` mượn một `&[Byte]` và một `&[FileDesc]`.
  Bên gửi giữ lại quyền sở hữu. Sau một lần ghi ngắn dương (short write), hãy gửi
  các byte còn lại mà không lặp lại các bộ mô tả.
- `stream.recv_fds(buf, fds)` ghi vào một `&mut [Byte]` và nối thêm
  các bộ mô tả mới vào một `&mut List<FileDesc>`. Bên gọi sở hữu từng bộ mô tả mới
  và phải đóng nó đúng một lần. Nếu đối tác chỉ gửi dữ liệu,
  danh sách này giữ nguyên không đổi. `Ok(0)` báo hiệu kết thúc luồng.

Linux đặt cờ close-on-exec ngay khi cài đặt các bộ mô tả. Trên macOS,
`recv_fds` đặt cờ này sau khi nhận. Hãy tuần tự hóa lệnh gọi này với `fork`
và `exec` để ngăn tiến trình con kế thừa các bộ mô tả trong khoảng thời gian đó.

Khi gặp lỗi lúc nhận, phương thức sẽ đóng mọi bộ mô tả mà nó đã thu hồi được và
giữ nguyên các mục hiện có. Socket có thể đã tiêu thụ sẵn các byte đi kèm.

| Biến thể `FdPassingError` | Ý nghĩa |
| --- | --- |
| `Os(code)` | Một lời gọi hệ thống thất bại với mã `errno` của nền tảng. |
| `Malformed(message)` | Đầu vào hoặc dữ liệu điều khiển không hợp lệ, bao gồm lát cắt byte rỗng hoặc quá nhiều bộ mô tả. |
| `ControlBufferTooSmall { need, have }` | Các trường công khai cho biết dung lượng cần thiết và hiện có tính bằng byte. Khi bị cắt cụt, `need` có thể là một cận dưới. |
| `NotImplemented(message)` | Bản dựng thiếu cơ chế truyền bộ mô tả cho đích biên dịch này. |

Các bài kiểm tra socket trực tiếp bao phủ việc truyền bộ mô tả qua
trình thông dịch đóng gói trên macOS. Việc thực thi trên Linux và các tệp nhị phân mã gốc vẫn chưa được xác minh.

## Tầng truyền tải TLS {#tls-transport}

`core.net.tls` triển khai tầng truyền tải TLS 1.3 bằng thuần Verum trên nền
[`core.net.tls13`](/vi/docs/stdlib/net/tls/) (RFC 8446), không đòi hỏi
thư viện TLS C bên ngoài hay nhà cung cấp TLS tách biệt trên máy chủ.
`SystemCerts.load()` nạp các chứng chỉ gốc tin cậy từ `SSL_CERT_FILE` (khi
được thiết lập và có thể đọc) cùng các gói PEM chuẩn mực của hệ điều hành trên macOS,
Linux, Windows và FreeBSD.

`core.net.tls.TlsStream.connect` tiêu thụ một luồng TCP đã kết nối, tên máy chủ
(SNI) và cấu hình `TlsConfig` của client. Một máy chủ truyền luồng của nó và một cấu hình
có danh tính (`with_identity`) vào `TlsStream.accept`.
`TlsConfig.is_server()` cho biết vai trò đã cấu hình. Một luồng đã thiết lập
cung cấp địa chỉ cục bộ của nó qua `local_addr()` và chấp nhận thời gian chờ socket
qua `set_read_timeout()`.

Bộ điều hợp MySQL và PostgreSQL chỉ chuyển sang I/O mã hóa sau khi quá trình
bắt tay thành công. `Server.serve_tls` của Weft chấp nhận các kết nối TCP và
đưa từng kết nối đi qua quá trình bắt tay máy chủ TLS 1.3 thuần Verum trước khi
gọi xử lý HTTP.

## Xem thêm {#see-also}

- **[`core.net.tls13`](/vi/docs/stdlib/net/tls/)** — bộ máy giao thức TLS 1.3
  thuần Verum (RFC 8446).
- **[`core.net.quic`](/vi/docs/stdlib/net/quic/)** — tầng truyền tải QUIC v1
  thuần Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/vi/docs/stdlib/net/http3/)** — HTTP/3 và
  QPACK thuần Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/vi/docs/stdlib/http2)** — đóng khung HTTP/2,
  HPACK và điều khiển luồng thuần Verum.
- **[io](/vi/docs/stdlib/io)** — các giao thức `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/vi/docs/stdlib/async)** — bộ thực thi (executor) điều khiển I/O mạng.
- **[sys](/vi/docs/stdlib/sys)** — các lời gọi hệ thống V-LLSI bên dưới ngăn xếp mạng.
- **[encoding](/vi/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER.
- **[security/auth-primitives](/vi/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / băm mật khẩu / token CSPRNG /
  HPKE / Merkle.
- **[Proxy ngược Weft](/vi/docs/stdlib/net/weft/overview)** —
  các lớp phần mềm trung gian (middleware) gồm hồ kết nối, kiểm tra sức khỏe, cân bằng tải, ngắt mạch,
  thử lại và giới hạn tốc độ.
