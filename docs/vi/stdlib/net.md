---
sidebar_position: 1
title: net
description: "TCP, UDP, socket miền Unix, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket và các hàm trợ giúp mạng theo RFC."
status: partial
status_detail: "Các mô-đun tái xuất tổng hợp, URL, CIDR, bộ nhớ đệm HTTP, khoảng HTTP, mẫu URI và một số mô-đun lá HTTP/2, HTTP/3, QUIC và TLS 1.3 được chọn ổn định dưới trình thông dịch; TCP, UDP, Unix, DNS, phân giải, HTTP, máy khách HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3 (bao gồm máy trạng thái bắt tay máy khách/máy chủ và phiên có kiểu trạng thái), WebSocket, proxy ngược, Weft (mô-đun gộp cùng H3/TLS và các bộ kiểm thử theo từng mô-đun con), tắt máy và thương lượng nội dung có độ bao phủ trình thông dịch một phần trong khi chờ tính tương đương đầy đủ xuyên tầng và socket trực tiếp."
locale: "vi"
canonicalId: "stdlib/net"
canonicalSha256: "43c17b4af6490545"
slug: "/vi/docs/stdlib/net"
---

# `core.net` — Kết nối mạng {#core-net-networking}

`core.net` là hệ thống con kết nối mạng miền của Verum (**Vòng 5 — domain** trong `core/rings.toml`, với các giá trị địa chỉ thuần túy trong `core.net.addr` ở **Vòng 1 — platform** và giá trị URL trong `core.net.url` ở **Vòng 2 — data**). Mô-đun này cung cấp các socket truyền tải đồng bộ và bất đồng bộ, bộ phân giải DNS thuần Verum, các ngăn xếp giao thức TLS 1.3 / QUIC / HTTP/2 / HTTP/3 thuần Verum, máy khách HTTP/1.1, đóng khung WebSocket, socket miền Unix có truyền bộ mô tả tệp, và các bộ phân tích tiện ích theo RFC.

Các API mạng nhắm thẳng tới giao diện hệ thống V-LLSI của Verum. Bộ xử lý trình thông dịch trên máy chủ có thể ủy quyền qua runtime nền tảng máy chủ; mã mạng AOT được sinh ra phải tuân thủ ranh giới không-libc nghiêm ngặt trên đích (lời gọi hệ thống trực tiếp trên Linux và FreeBSD, `libSystem.B.dylib` trên macOS, ABI hệ thống `kernel32.dll`/`ntdll.dll`/Winsock trên Windows). Cả hai đường dẫn đều triển khai cùng một ngữ nghĩa API. Xem [các yêu cầu phụ thuộc cho host và AOT](/vi/docs/architecture/no-libc-architecture).

## Danh mục mô-đun con {#submodule-directory}

Mount trực tiếp các kiểu thông dụng từ `core.net` hoặc từ các mô-đun con chuyên biệt bên dưới.

| Mô-đun | Đường dẫn mount | Vai trò | Mức độ tuân thủ |
| --- | --- | --- | --- |
| Tổng hợp | `core.net` / `core.net.prelude` | Tái xuất các kiểu cốt lõi về địa chỉ, socket, DNS, HTTP và TLS | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Địa chỉ | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Vòng 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Phân giải | `core.net.resolve` | Giao thức `ToSocketAddrs` bắc cầu giữa hằng số số học và tên máy chủ DNS | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (đồng bộ + bất đồng bộ) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | Datagram `UdpSocket`, multicast, tùy chọn phân lớp lưu lượng (đồng bộ + bất đồng bộ) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Socket Unix | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, truyền bộ mô tả `SCM_RIGHTS` | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | Bộ phân giải dây truyền RFC 1035 (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | `Url` RFC 3986 tổng quát, `UrlError`, `percent_encode`, `percent_decode` (Vòng 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| Kiểu HTTP | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| Máy khách HTTP/1.1 | `core.net.http1_client` | `Http1Client` cài đặt `HttpClient` trên TCP và TLS 1.3 | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| Bộ phân tích HTTP/1.1 | `core.net.http_parser` | Bộ phân tích tăng dần không sao chép `HttpParser`, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| Truyền tải TLS | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` trên TLS 1.3 thuần Verum | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| Động cơ TLS 1.3 | [`core.net.tls13`](/vi/docs/stdlib/net/tls/) | Tầng bản ghi, lịch trình khóa RFC 8446 thuần Verum, bắt tay `ClientSm`/`ServerSm` và phiên có kiểu trạng thái `TlsClient`/`TlsServer` | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode`, dẫn xuất khóa bắt tay theo RFC 6455 | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/vi/docs/stdlib/http2) | Khung RFC 7540 / 9113, HPACK (RFC 7541), máy trạng thái luồng, cài đặt | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/vi/docs/stdlib/net/quic/) | Truyền tải QUIC v1 thuần Verum (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/vi/docs/stdlib/net/http3/) / `core.net.h3` | HTTP/3 thuần Verum (RFC 9114) và QPACK (RFC 9204) trên QUIC | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Proxy ngược | [`core.net.proxy`](/vi/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Máy chủ Weft | [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) | Framework máy chủ HTTP định kiểu, middleware, định tuyến, áp lực ngược, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Tắt máy & FD | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, hàm trợ giúp kích hoạt socket | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| Khối CIDR | `core.net.cidr` | Phân tích tiền tố IPv4/IPv6 `Cidr`, `CidrSet`, kiểm tra bao hàm và chuẩn hóa | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| Bộ nhớ đệm HTTP | `core.net.http_cache` | RFC 9111 `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| Khoảng HTTP | `core.net.http_range` | RFC 9110 `parse_range_header`, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Thương lượng nội dung | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Tiêu đề Link | `core.net.link_header` | RFC 8288 `LinkEntry`, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| Mẫu URI | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 chuẩn tắc | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Hai mô-đun nội bộ bổ sung (`public(in core.net)`) hỗ trợ các tầng truyền tải và bộ giải mã/mã hóa ở trên mà không mở rộng API bên ngoài: `core.net.header_huffman` cài đặt bộ mã hóa/giải mã Huffman dùng chung theo RFC 7541 §5.2 được cả HTTP/2 HPACK và HTTP/3 QPACK sử dụng, và `core.net.readiness` cung cấp future sẵn sàng bộ mô tả không chặn `AsyncIoReady` được các tầng truyền tải socket dùng chung.

## Bắt đầu nhanh {#quick-start}

Phân tích một điểm cuối IPv4 và một URL RFC 3986 mà không cần I/O mạng (cả `core.net.addr` và `core.net.url` đều nằm bên dưới tầng socket):

```verum
mount core.net.addr.{Ipv4Addr, SocketAddr};
mount core.net.url.Url;

fn main() {
    let ip = Ipv4Addr.parse(&"127.0.0.1").unwrap();
    assert(ip.is_loopback());
    let addr = SocketAddr.new_v4(ip, 8080);
    assert_eq(addr.port(), 8080);

    let url = Url.parse(&"https://example.org:8443/v1/health").unwrap();
    assert_eq(*url.scheme(), "https");
    assert_eq(url.port(), Maybe.Some(8443));
}
```

## Chọn đúng tầng {#choosing-the-right-layer}

| Nhu cầu | Mô-đun chính | Các kiểu & điểm vào chính |
|---|---|---|
| Phân tích IP, CIDR hoặc URL (không có I/O) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Socket TCP, UDP hoặc miền Unix thô | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Truyền tải TCP được mã hóa (TLS 1.3) | `core.net.tls` (động cơ: [`core.net.tls13`](/vi/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Máy khách HTTP/1.1 hoặc HTTP/3 gọi ra ngoài | `core.net.http1_client`, [`core.net.http3`](/vi/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Máy chủ HTTP sản xuất & middleware | [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, các lớp áp lực ngược & SPIFFE |
| Cân bằng tải, kiểm tra sức khỏe, khả năng phục hồi | [`core.net.proxy`](/vi/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Trình điều khiển giao thức dây truyền tùy chỉnh | [`core.net.http2`](/vi/docs/stdlib/http2), [`core.net.quic`](/vi/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | Bộ giải mã/mã hóa HPACK/QPACK, truyền tải QUIC v1, `WsFrame` |

## Địa chỉ và URL (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr` nằm ở Vòng 1 và không phụ thuộc vào DNS để các tầng thấp hơn (đóng gói socket hệ thống, khớp SAN X.509) có thể khởi tạo và kiểm tra giá trị IP mà không kéo theo I/O mạng. Việc phân giải tên máy chủ qua `ToSocketAddrs` nằm riêng trong `core.net.resolve`.

```verum
mount core.net.addr.{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr, AddrParseError};
mount core.net.url.{Url, UrlError};

fn inspect_endpoints() -> Result<(), AddrParseError> {
    let v4 = Ipv4Addr.parse(&"192.168.1.10")?;
    assert(v4.is_private());
    assert(!v4.is_loopback());

    let v6 = Ipv6Addr.parse(&"fe80::1")?;
    assert(v6.is_link_local());

    let ip = IpAddr.V4(v4);
    assert(ip.is_ipv4());

    // Gắn cổng 0 để hệ điều hành chọn cổng tạm thời; with_port bảo toàn
    // flowinfo và scope_id của IPv6 khi áp dụng trên SocketAddr IPv6.
    let bound = SocketAddr.new_v4(Ipv4Addr.localhost(), 8080).with_port(0);
    assert_eq(bound.port(), 0);
    Result.Ok(())
}

fn inspect_url() -> Result<(), UrlError> {
    let url = Url.parse(&"https://user@example.org:443/v1/items?limit=10")?;
    assert_eq(*url.scheme(), "https");
    assert_eq(url.port(), Maybe.Some(443));
    if let Maybe.Some(host) = url.host() {
        assert_eq(*host, "example.org");
    }
    Result.Ok(())
}
```

`core.net.url.Url.parse` trả về `Maybe.None` từ `host()` cho các URL không có authority, phơi bày scheme chữ thường qua `scheme()`, và trả về `Maybe.None` từ `port()` khi URL lược bỏ cổng tường minh. Mount `Url` từ `core.net` cho kiểu URL RFC 3986 tổng quát và `HttpUrl` cho kiểu URL của máy khách HTTP.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` và `TcpStream` là các kiểu affine: di chuyển tay cầm sẽ chuyển giao quyền sở hữu, và hủy chủ sở hữu sẽ đóng bộ mô tả tệp.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Kết nối với một hạn chót đơn điệu dùng chung qua mọi điểm cuối ứng viên.
    let mut client = TcpStream.connect_timeout(local, 2_000)?;
    client.set_nodelay(true)?;
    client.set_read_timeout(Maybe.Some(1_000))?;
    client.set_write_timeout(Maybe.Some(1_000))?;

    let (mut server_conn, _peer) = listener.accept()?;
    let _ = client.write(b"ping")?;
    client.shutdown(Shutdown.Write)?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = server_conn.read(&mut buf[..])?;
    assert_eq(n, 4);
    Result.Ok(())
}
```

### Thời gian chờ kết nối TCP và quyền sở hữu socket {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` chấp nhận bất kỳ điểm cuối `ToSocketAddrs` nào và một thời gian chờ dương tính theo mili giây. Các kết nối ứng viên dùng chung một ngân sách đơn điệu. Phân giải tên đồng bộ cũng tiêu thụ ngân sách này và có thể trả về sau hạn chót. Một lời gọi thành công trả về một luồng chặn hỗ trợ `Read` và `Write`.
- `TcpStream.connect_async(address)` và `TcpListener.accept_async()` / `incoming_async()` phơi bày bề mặt bất đồng bộ không chặn; `TcpListener.incoming()` trả về một iterator `Incoming` (cài đặt cả `Iterator` lẫn `IntoIterator` cho các vòng lặp `for conn in listener.incoming()` trực tiếp); `TcpStream.read_async(&mut bytes)` và `write_all_bytes(&bytes)` hoạt động với `List<Byte>` và `&[Byte]`.
- `set_read_timeout` và `set_write_timeout` ảnh hưởng từng chiều một tại một thời điểm. Truyền `Maybe.None` để xóa thời gian chờ đó. Trên Windows thời gian chờ phải vừa một giá trị mili giây 32-bit không dấu.
- Trên Linux và macOS, `TcpStream.try_clone()` trả về một tay cầm thứ hai có thể đóng độc lập tới cùng điểm cuối. Trên Windows, `try_clone()` trả về `IoError` với loại `Unsupported`.
- `as_raw_fd()` mượn `FileDesc` bên dưới. Hãy nhân bản nó trước khi trao quyền sở hữu cho hệ thống con khác.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket` là một tay cầm socket affine cho các datagram phi kết nối (`recv_from`/`send_to`) hoặc có kết nối (`connect`/`recv`/`send`), với các điều khiển multicast và lớp lưu lượng.

```verum
mount core.net.udp.{UdpSocket};
mount core.net.addr.{Ipv4Addr};
mount core.io.{IoError};

fn udp_roundtrip() -> Result<(), IoError> {
    let server = UdpSocket.bind("127.0.0.1:0")?;
    let server_addr = server.local_addr()?;
    server.set_read_timeout(Maybe.Some(1_000))?;

    let client = UdpSocket.bind("127.0.0.1:0")?;
    let _ = client.send_to(b"hello", server_addr)?;

    let mut buf: [Byte; 1500] = [0; 1500];
    let (len, src) = server.recv_from(&mut buf[..])?;
    let _ = server.send_to(&buf[..len], src)?;
    Result.Ok(())
}
```

Để phân loại lưu lượng UDP, `set_ip_tos` và `set_ipv6_tclass` yêu cầu một lớp lưu lượng đi ra, trong khi `set_ip_recvtos` và `set_ipv6_recvtclass` yêu cầu dữ liệu phụ cho các datagram đi vào. Luôn kiểm tra `Result` trả về: nhà cung cấp socket có thể từ chối một tùy chọn, và riêng một lời gọi thành công không thể chứng minh lớp lưu lượng mà bên ngang hàng quan sát được. Các bên nhận multicast cấu hình thành viên nhóm bằng `join_multicast_v4` / `leave_multicast_v4`, `set_multicast_ttl_v4`, và `set_multicast_loop_v4`. Giống như `TcpStream`, `UdpSocket.try_clone()` nhân bản tay cầm trên Linux và macOS và trả về `Unsupported` trên Windows.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns` cài đặt giao thức dây truyền RFC 1035 trên UDP kèm dự phòng TCP cho các phản hồi bị cắt cụt và giới hạn độ sâu theo con trỏ nén (`DNS_MAX_POINTER_DEPTH = 16`).

```verum
mount core.net.dns.{lookup_host, Resolver, DnsRecordType, DnsError};
mount core.net.addr.{Ipv4Addr};

fn query_dns() -> Result<(), DnsError> {
    let ips = lookup_host(&"example.com")?;
    for ip in ips.iter() {
        print(f"Address: {ip}");
    }

    let resolver = Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))
        .timeout_ms(3_000)
        .retries(2);

    let entries = resolver.query(&"example.com", DnsRecordType.MX)?;
    for entry in entries.iter() {
        // DnsRecordEntry có các trường công khai `record: DnsRecord` và `ttl: Int`.
        // record_type() trả về một Text ký hiệu sở hữu ("A", "AAAA", "MX", ...).
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` trả về một `Text` có sở hữu chứa ký hiệu bản ghi (`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`), nhờ đó nhãn vẫn hợp lệ sau khi bản ghi ra khỏi phạm vi. Các điểm vào bất đồng bộ là `lookup_host_async`, `lookup_addr_async`, và `resolve_async`.

## Kiểu HTTP và máy khách HTTP/1.1 (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` định nghĩa các kiểu HTTP trung lập giao thức (`Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`, `ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`). `core.net.http1_client.Http1Client` cài đặt `HttpClient` trên TCP và TLS 1.3 thuần Verum.

```verum
mount core.net.http.{Method, StatusCode, Headers, Request, Cookie, SameSite, HttpError};
mount core.net.http1_client.{Http1Client};

async fn fetch_json() -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let req = Request.new(Method.Post, "https://api.example.com/v1/echo")
        .header(&"accept", &"application/json")
        .body_json("{\"ok\":true}");

    let resp = client.send_request(req).await?;
    if !resp.is_success() {
        return Result.Err(HttpError.InvalidResponse(
            f"unexpected status {resp.status_code().code()}",
        ));
    }
    Result.Ok(resp.body_text())
}

fn format_cookie() -> Text {
    let cookie = Cookie.new("session", "opaque-token")
        .with_path("/")
        .with_secure(true)
        .with_http_only(true)
        .with_same_site(SameSite.Lax);
    cookie.to_set_cookie_header()
}
```

- Một tầng truyền tải HTTP cài đặt `core.net.http.HttpClient` có thể tiêu thụ yêu cầu bằng `request.into_parts()`, thu được `(Method, Text, Version, Headers, Maybe<List<Byte>>)`. `Maybe.None` và `Maybe.Some([])` vẫn phân biệt được với nhau.
- Sao chép (`clone`) một `Cookie` bảo toàn chính sách `SameSite` tùy chọn của nó. Một cookie không có chính sách sẽ lược bỏ thuộc tính khỏi `to_set_cookie_header()`; `SameSite.None`, `SameSite.Lax`, và `SameSite.Strict` phát ra thuộc tính `SameSite=` tương ứng.

## Truyền tải TLS {#tls-transport}

`core.net.tls` cài đặt tầng truyền tải TLS 1.3 bằng Verum thuần túy dựa trên [`core.net.tls13`](/vi/docs/stdlib/net/tls/) (RFC 8446), không đòi hỏi thư viện TLS C bên ngoài hay nhà cung cấp TLS máy chủ riêng biệt. `SystemCerts.load()` nạp các chứng chỉ gốc tin cậy từ `SSL_CERT_FILE` (khi được đặt và đọc được) và các gói PEM chuẩn của hệ điều hành trên macOS, Linux, Windows và FreeBSD.

```verum
mount core.net.tcp.{TcpStream};
mount core.net.tls.{TlsConfig, TlsStream, TlsVersion, SystemCerts, LegacyTlsError};

async fn connect_tls(host: &Text) -> Result<TlsStream, LegacyTlsError> {
    let tcp = match TcpStream.connect_async((host, 443)).await {
        Result.Ok(s) => s,
        Result.Err(e) => return Result.Err(LegacyTlsError.IoFailure(f"{e}")),
    };

    let config = TlsConfig.client()
        .with_min_version(TlsVersion.Tls13)
        .with_root_certs(SystemCerts.load())
        .with_alpn(["h2", "http/1.1"]);

    let stream = TlsStream.connect(tcp, host, &config).await?;
    let _ = stream.set_read_timeout(Maybe.Some(5_000));
    Result.Ok(stream)
}
```

- `TlsStream.connect(tcp, server_name, &config)` tiêu thụ một `TcpStream` đã kết nối, một tên máy chủ SNI, và một `TlsConfig` phía máy khách.
- `TlsStream.accept(tcp, &config)` thực hiện bắt tay phía máy chủ bằng cấu hình `TlsConfig.server().with_identity(cert, key)`. `TlsConfig.is_server()` báo cáo vai trò đã cấu hình.
- Để thuận tiện khi kết nối hoặc chấp nhận trực tiếp, `TlsConnector` (`from_config`, `connect(host, port)`) và `TlsAcceptor` (`new(cert, key)`, `accept(tcp)`) bọc quanh `TlsConfig`.
- Một `TlsStream` đã thiết lập phơi bày `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)`, và giảm tải TLS nhân Linux qua `enable_ktls(&mut self)`.
- Các bộ thích ứng MySQL và PostgreSQL chỉ chuyển sang I/O mã hóa sau khi bắt tay thành công. `Server.serve_tls` của Weft chấp nhận các kết nối TCP và chạy bắt tay máy chủ TLS 1.3 thuần Verum trước khi gọi HTTP.

## Luồng miền Unix và truyền bộ mô tả (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

Trên Linux và macOS, `UnixListener` và `UnixStream` cung cấp luồng IPC cục bộ kèm truy vấn thông tin xác thực ngang hàng từ nhân và truyền bộ mô tả tệp `SCM_RIGHTS`.

```verum
mount core.net.unix.{UnixListener, UnixStream, ShutdownKind, UnixError};

async fn unix_ipc_example(path: &Text) -> Result<(), UnixError> {
    let listener = UnixListener.bind(path)?;
    let client = UnixStream.connect(path)?;
    let (mut server_conn, _peer_path) = listener.accept_async().await?;

    let cred = server_conn.peer_cred()?;
    print(f"peer pid={cred.pid} uid={cred.uid} gid={cred.gid}");

    let _ = client.shutdown(ShutdownKind.Write);
    let mut buf: List<Byte> = List.with_capacity(256);
    let n = server_conn.read_async(&mut buf).await?;
    assert_eq(n, 0);
    Result.Ok(())
}
```

- Xóa tên đường dẫn của socket trên hệ thống tệp sau khi đóng `UnixListener` nếu bạn cần tái sử dụng đường dẫn đó.
- `UnixStream.read_async(&mut bytes).await` nối vào một `List<Byte>` có dung lượng đặt trước và trả về số byte đã nối. Sau khi bên ngang hàng gọi `shutdown(ShutdownKind.Write)`, phép đọc trả về `0` khi các byte đệm đã được rút cạn.
- `stream.peer_cred()` truy vấn nhân và trả về `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`. Giá trị `pid` âm biểu thị một tiến trình không xác định. Luôn dựa vào `peer_cred()` cho kiểm tra danh tính thay vì các bản ghi `PeerCred` do ứng dụng tự dựng.

### Truyền bộ mô tả tệp (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`send_fds` và `recv_fds` trong `core.net.unix` nhắm tới Linux và macOS 64-bit little-endian và trả về `Result<Int, FdPassingError>` sử dụng `core.sys.common.FileDesc`. Hãy cung cấp một lát cắt byte không rỗng; mỗi lời gọi xử lý tối đa 4096 byte và 253 bộ mô tả.

- `stream.send_fds(buf, fds)` mượn `&[Byte]` và `&[FileDesc]`; bên gửi giữ quyền sở hữu. Sau một lần ghi ngắn dương tính, hãy gửi các byte tải trọng còn lại mà không lặp lại các bộ mô tả.
- `stream.recv_fds(buf, fds)` ghi vào `&mut [Byte]` và nối các bộ mô tả nhận được vào `&mut List<FileDesc>`. Bên gọi sở hữu từng bộ mô tả nhận được và phải đóng nó đúng một lần. `Result.Ok(0)` báo hiệu kết thúc luồng.
- Linux đặt cờ close-on-exec một cách nguyên tử khi cài đặt các bộ mô tả nhận được. Trên macOS, `recv_fds` đặt close-on-exec sau khi nhận; hãy tuần tự hóa các lời gọi với `fork`/`exec` để tiến trình con không thể kế thừa bộ mô tả trong khoảng cửa sổ đó. Khi có lỗi nhận, các bộ mô tả đã khôi phục bị đóng lại và các mục sẵn có trong `fds` giữ nguyên không đổi, mặc dù socket có thể đã tiêu thụ các byte tải trọng.

| Biến thể `FdPassingError` | Ý nghĩa |
| --- | --- |
| `Os(code)` | Một lời gọi hệ thống thất bại với mã `errno` của nền tảng. |
| `Malformed(message)` | Đầu vào hoặc dữ liệu điều khiển không hợp lệ, bao gồm lát cắt byte rỗng hoặc quá nhiều bộ mô tả. |
| `ControlBufferTooSmall { need, have }` | Không gian bộ đệm phụ cần thiết và khả dụng tính theo byte; khi bị cắt cụt `need` có thể là cận dưới. |
| `NotImplemented(message)` | Nền tảng đích thiếu hỗ trợ truyền bộ mô tả. |

:::note{title="Xác minh nền tảng"}
Các kiểm tra socket trực tiếp bao phủ việc truyền bộ mô tả thông qua trình thông dịch đóng gói trên macOS. Thực thi trên Linux và tệp nhị phân AOT gốc vẫn chưa được xác minh cho `SCM_RIGHTS`.
:::

## Đóng khung WebSocket (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket` cài đặt đóng khung dây truyền RFC 6455 và dẫn xuất khóa bắt tay mở đầu mà không gắn chặt vào một vòng lặp socket cụ thể nào.

```verum
mount core.net.websocket.{
    WsFrame, CloseCode, encode, decode, accept_key, WebSocketDecodeResult,
};

fn websocket_frame_roundtrip() {
    let accept = accept_key(&"dGhlIHNhbXBsZSBub25jZQ==");
    assert_eq(accept, "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");

    let frame = WsFrame.text(List.from_slice(b"hello"));
    let mut wire: List<Byte> = List.new();
    encode(&frame, Maybe.None, &mut wire);

    match decode(wire.as_slice(), false, 65_536) {
        WebSocketDecodeResult.Decoded { frame: decoded, consumed } => {
            assert_eq(consumed, wire.len());
            assert_eq(decoded.payload.len(), 5);
        },
        _ => panic("expected a complete unmasked WebSocket frame"),
    }

    let mut bye: List<Byte> = List.new();
    let close_frame = WsFrame.close(CloseCode.new(CloseCode.NORMAL), &"done");
    encode(&close_frame, Maybe.None, &mut bye);
}
```

## Trình lắng nghe kế thừa và tắt máy êm dịu (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` cung cấp `GracefulShutdown` + `ConnectionGuard` affine để theo dõi các kết nối đang xử lý so với một `CancellationToken`, cũng như kích hoạt socket kiểu systemd trên Linux và macOS.

- Gọi `listen_fds()` một lần lúc khởi động trước khi tái sử dụng bộ mô tả hoặc sinh luồng. Hàm này kiểm tra `LISTEN_PID` so với tiến trình hiện tại và phân tích `LISTEN_FDS` thập phân dương (và xác minh `LISTEN_PIDFDID` trên Linux khi được cung cấp), đánh dấu mỗi bộ mô tả được quảng bá bắt đầu từ fd 3 là close-on-exec.
- Gọi `listen_fd(index)` (đánh số từ 0) để lấy từng bộ mô tả trước khi đóng bất kỳ bộ mô tả nào. Biến môi trường được giữ lại nên các lần tra cứu lặp lại trả về cùng bộ mô tả.
- Chỉ dùng `tcp_listener_from_raw_fd(fd)` hoặc `unix_listener_from_raw_fd(fd)` bên trong khối `unsafe` khi bạn sở hữu độc quyền `fd` và ngăn chặn việc đóng hoặc thay thế đồng thời. Mỗi hàm xác thực họ socket, loại luồng và trạng thái đang lắng nghe, đồng thời bật close-on-exec. Khi trả về `Result.Err(IoError)`, bên gọi giữ lại quyền sở hữu `fd`. Đường dẫn trình lắng nghe Unix phải là UTF-8 hợp lệ. Các nền tảng không hỗ trợ trả về lỗi thao tác không được hỗ trợ.

## Các mô-đun trợ giúp theo RFC {#rfc-helper-modules}

`core.net` cung cấp các bộ phân tích và động cơ quyết định độc lập theo RFC có kỷ luật cấp phát, dùng được trong máy khách, máy chủ, CDN và proxy ngược:

| Mô-đun | RFC | API chính |
| --- | --- | --- |
| `core.net.cidr` | RFC 4632 / 4291 | `parse(&text)`, `Cidr.{contains, network_address, last_address, broadcast_address, normalize}`, `CidrSet` |
| `core.net.http_cache` | RFC 9111 | `parse(&cc)`, `current_age(&AgeInputs)`, `freshness_lifetime_sec(...)`, `decide(&DecisionInputs)` |
| `core.net.http_range` | RFC 9110 §14 | `parse_range_header(&hdr)`, `resolve_and_merge(&rs, total)`, `encode_content_range`, `encode_unsatisfiable` |
| `core.net.content_negotiation` | RFC 9110 §12 | `parse_accept`, `parse_accept_encoding`, `parse_accept_language`, `select_best_media`, `select_best_coding` |
| `core.net.http_parser` | RFC 9112 | `HttpParser.{request, response, feed}`, `HeaderView`, `ChunkedDecoder` |
| `core.net.link_header` | RFC 8288 | `parse(&hdr)`, `find_rel(&entries, &"next")`, `format_link_header(&entries)` |
| `core.net.uri_template` | RFC 6570 | `UriTemplate.parse(&tpl)`, `expand(&vars)`, `TemplateValue.{Str, List_}` |
| `core.net.ipv6_canonical` | RFC 5952 | `format_ipv6(&addr)`, `parse(&text)`, `canonicalize(&text)`, `equal_addresses(&a, &b)` |

```verum
mount core.net.cidr.{parse as parse_cidr, CidrSet};
mount core.net.addr.{IpAddr};
mount core.net.http_range.{parse_range_header, resolve_and_merge, encode_content_range};
mount core.net.content_negotiation.{parse_accept, select_best_media};
mount core.net.http_cache.{parse as parse_cache_control};
mount core.net.http_parser.{HttpParser, ParseProgress};
mount core.net.link_header.{parse as parse_links, find_rel};
mount core.net.uri_template.{UriTemplate, TemplateValue};
mount core.net.ipv6_canonical.{canonicalize};

fn rfc_helpers_demo() {
    // 1. Kiểm tra bao hàm CIDR
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. Phân giải HTTP Range (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Thương lượng nội dung
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Chỉ thị Cache-Control
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Bộ phân tích yêu cầu HTTP/1.1 tăng dần
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Tiêu đề Link (RFC 8288), mẫu URI (RFC 6570), IPv6 chuẩn tắc (RFC 5952)
    if let Result.Ok(links) = parse_links(&"<https://api.example.com/items?page=2>; rel=\"next\"") {
        assert(find_rel(&links, &"next").is_some());
    }
    if let Result.Ok(tpl) = UriTemplate.parse(&"/users/{id}{?fields*}") {
        let mut vars: Map<Text, TemplateValue> = Map.new();
        vars.insert("id", TemplateValue.Str("42"));
        vars.insert("fields", TemplateValue.List_(["name", "email"]));
        assert_eq(tpl.expand(&vars), "/users/42?fields=name&fields=email");
    }
    if let Result.Ok(canon) = canonicalize(&"2001:0db8:0000:0000:0000:0000:0000:0001") {
        assert_eq(canon, "2001:db8::1");
    }
}
```

## Xem thêm {#see-also}

- **[`core.net.tls13`](/vi/docs/stdlib/net/tls/)** — động cơ giao thức TLS 1.3 thuần Verum (RFC 8446).
- **[`core.net.quic`](/vi/docs/stdlib/net/quic/)** — tầng truyền tải QUIC v1 thuần Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/vi/docs/stdlib/net/http3/)** — HTTP/3 và QPACK thuần Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/vi/docs/stdlib/http2)** — đóng khung HTTP/2, HPACK và máy trạng thái luồng thuần Verum.
- **[`core.net.proxy`](/vi/docs/stdlib/proxy)** — các nguyên thủy nhóm upstream, kiểm tra sức khỏe, cân bằng tải, ngắt mạch, thử lại và giới hạn tốc độ.
- **[`core.net.weft`](/vi/docs/stdlib/net/weft/overview)** — framework máy chủ HTTP và proxy ngược định kiểu.
- **[`core.io`](/vi/docs/stdlib/io)** — các giao thức `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[`core.async`](/vi/docs/stdlib/async)** — bộ thực thi và đồng thời có cấu trúc điều khiển I/O mạng.
- **[`core.sys`](/vi/docs/stdlib/sys)** — các lời gọi hệ thống V-LLSI bên dưới ngăn xếp mạng.
- **[`core.encoding`](/vi/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[Các nguyên thủy xác thực `core.security`](/vi/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, băm mật khẩu, token CSPRNG, HPKE, Merkle.
