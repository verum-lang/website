---
sidebar_position: 1
title: "net — 网络编程"
description: "TCP、UDP、Unix 域套接字、DNS、HTTP/1.1、HTTP/2、HTTP/3、QUIC、TLS 1.3、WebSocket 与 RFC 网络辅助模块。"
status: partial
status_detail: "伞形重导出、URL、CIDR、HTTP 缓存、HTTP 范围、URI 模板以及部分 HTTP/2、HTTP/3、QUIC 与 TLS 1.3 叶子模块在解释器下为 stable；TCP、UDP、Unix、DNS、名称解析、HTTP、HTTP/1.1 客户端、HTTP/2、HTTP/3、QUIC、TLS 1.3（含客户端/服务端握手状态机与类型状态会话）、WebSocket、反向代理、Weft（伞形、H3/TLS 及各子模块套件）、优雅停机与内容协商具备 partial 解释器覆盖，有待完整的跨后端与实时套接字一致性。"
locale: "zh"
canonicalId: "stdlib/net"
canonicalSha256: "43c17b4af6490545"
slug: "/zh/docs/stdlib/net"
---

# `core.net` — 网络编程 {#core-net-networking}

`core.net` 是 Verum 的领域网络子系统（在 `core/rings.toml` 中位于 **Ring 5 — domain**，其中纯地址值类型 `core.net.addr` 位于 **Ring 1 — platform**，URL 值类型 `core.net.url` 位于 **Ring 2 — data**）。它提供同步和异步传输套接字、纯 Verum 实现的 DNS 解析器、纯 Verum 实现的 TLS 1.3 / QUIC / HTTP/2 / HTTP/3 协议栈、HTTP/1.1 客户端、WebSocket 帧编解码、支持描述符传递的 Unix 域套接字，以及 RFC 工具解析器。

网络 API 直接面向 Verum 的 V-LLSI 系统接口。宿主解释器处理程序可以通过宿主平台运行时委托执行；生成的 AOT 网络代码必须严格遵守无 libc 目标边界（Linux 与 FreeBSD 上使用直接系统调用，macOS 上使用 `libSystem.B.dylib`，Windows 上仅使用 `kernel32.dll`/`ntdll.dll`/Winsock 系统 ABI）。两条路径实现相同的 API 语义。请参阅[宿主与 AOT 依赖要求](/zh/docs/architecture/no-libc-architecture)。

## 子模块目录 {#submodule-directory}

既可以直接从 `core.net` 挂载常用类型，也可以从下列专用子模块挂载。

| 模块 | 挂载路径 | 职责 | 一致性状态 |
| --- | --- | --- | --- |
| 伞形模块 | `core.net` / `core.net.prelude` | 重导出核心地址、套接字、DNS、HTTP 与 TLS 类型 | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| 地址 | `core.net.addr` | `IpAddr`、`Ipv4Addr`、`Ipv6Addr`、`SocketAddr`、`SocketAddrV4`、`SocketAddrV6`、`AddrParseError`（Ring 1） | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| 名称解析 | `core.net.resolve` | 连接数值字面量与 DNS 主机名的 `ToSocketAddrs` 协议 | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`、`TcpListener`、`Incoming`、`Shutdown`（同步 + 异步） | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | `UdpSocket` 数据报、多播与流量类别选项（同步 + 异步） | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Unix 套接字 | `core.net.unix` | `UnixStream`、`UnixListener`、`PeerCred`、`ShutdownKind`、`SCM_RIGHTS` 描述符传递 | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | RFC 1035 线协议解析器（`Resolver`、`lookup_host`、`lookup_addr`、`DnsRecord`、`DnsError`） | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | 通用 RFC 3986 `Url`、`UrlError`、`percent_encode`、`percent_decode`（Ring 2） | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| HTTP 类型 | `core.net.http` | `Method`、`StatusCode`、`Version`、`Headers`、`Request`、`Response`、`Cookie`、`HttpUrl`、`HttpClient`、`HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| HTTP/1.1 客户端 | `core.net.http1_client` | 基于 TCP 与 TLS 1.3 实现 `HttpClient` 的 `Http1Client` | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| HTTP/1.1 解析器 | `core.net.http_parser` | 零拷贝增量 `HttpParser`、`HeaderView`、`ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| TLS 传输 | `core.net.tls` | 基于纯 Verum TLS 1.3 的 `TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor`、`SystemCerts` | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| TLS 1.3 引擎 | [`core.net.tls13`](/zh/docs/stdlib/net/tls/) | 纯 Verum RFC 8446 记录层、密钥编排、`ClientSm`/`ServerSm` 握手以及类型状态 `TlsClient`/`TlsServer` 会话 | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | RFC 6455 `WsFrame`、`WsOpcode`、`CloseCode`、`encode`/`decode`、握手密钥派生 | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/zh/docs/stdlib/http2) | RFC 7540 / 9113 帧、HPACK（RFC 7541）、流状态机、SETTINGS | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/zh/docs/stdlib/net/quic/) | 纯 Verum QUIC v1 传输（RFC 9000 / 9001 / 9002） | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/zh/docs/stdlib/net/http3/) / `core.net.h3` | 基于 QUIC 的纯 Verum HTTP/3（RFC 9114）与 QPACK（RFC 9204） | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| 反向代理 | [`core.net.proxy`](/zh/docs/stdlib/proxy) | `UpstreamPool`、`LbPool`、`ActiveHealthChecker`、`CircuitBreakerLayer`、`RetryLayer`、`RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Weft 服务端 | [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) | 类型化 HTTP 服务端框架、中间件、路由、背压、SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| 优雅停机与 FD | `core.net.shutdown` | `GracefulShutdown`、`ConnectionGuard`、`listen_fds`、套接字激活辅助函数 | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| CIDR 网段 | `core.net.cidr` | `Cidr`、`CidrSet` 的 IPv4/IPv6 前缀解析、包含判断与归一化 | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| HTTP 缓存 | `core.net.http_cache` | RFC 9111 `CacheControl`、`current_age`、`freshness_lifetime_sec`、`decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| HTTP 范围请求 | `core.net.http_range` | RFC 9110 `parse_range_header`、`resolve_and_merge`、`encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| 内容协商 | `core.net.content_negotiation` | `parse_accept`、`parse_accept_encoding`、`select_best_media`、`select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Link 响应头 | `core.net.link_header` | RFC 8288 `LinkEntry`、`parse`、`find_rel`、`format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| URI 模板 | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`、`expand`、`TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 规范化 | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`、`canonicalize`、`equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

另外两个内部模块（`public(in core.net)`）在不扩大对外 API 范围的前提下支撑上述传输层与编解码器：`core.net.header_huffman` 实现了 HTTP/2 HPACK 与 HTTP/3 QPACK 共用的 RFC 7541 §5.2 Huffman 编解码器，`core.net.readiness` 则提供了套接字传输层共用的非阻塞 `AsyncIoReady` 描述符就绪 Future。

## 快速开始 {#quick-start}

以零网络 I/O 解析一个 IPv4 端点和一个 RFC 3986 URL（`core.net.addr` 与 `core.net.url` 均位于套接字层之下）：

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

## 如何选择合适层级 {#choosing-the-right-layer}

| 需求 | 主要模块 | 核心类型与入口点 |
|---|---|---|
| 解析 IP、CIDR 或 URL（无 I/O） | `core.net.addr`、`core.net.cidr`、`core.net.url` | `IpAddr`、`SocketAddr`、`Cidr`、`Url`、`UriTemplate` |
| 原始 TCP、UDP 或 Unix 域套接字 | `core.net.tcp`、`core.net.udp`、`core.net.unix` | `TcpStream`、`TcpListener`、`UdpSocket`、`UnixStream` |
| 加密 TCP 传输（TLS 1.3） | `core.net.tls`（引擎：[`core.net.tls13`](/zh/docs/stdlib/net/tls/)） | `TlsStream`、`TlsConnector`、`TlsAcceptor`、`SystemCerts` |
| 出站 HTTP/1.1 或 HTTP/3 客户端 | `core.net.http1_client`、[`core.net.http3`](/zh/docs/stdlib/net/http3/) | `Http1Client`、`Http3Client`、`Request`、`Response` |
| 生产级 HTTP 服务端与中间件 | [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) | `Router`、`Handler`、`ServiceBuilder`、背压与 SPIFFE 层 |
| 负载均衡、健康检查与弹性防护 | [`core.net.proxy`](/zh/docs/stdlib/proxy) | `UpstreamPool`、`LbPool`、`ActiveHealthChecker`、`CircuitBreakerLayer`、`RetryLayer` |
| 自定义线协议驱动 | [`core.net.http2`](/zh/docs/stdlib/http2)、[`core.net.quic`](/zh/docs/stdlib/net/quic/)、`core.net.h3`、`core.net.websocket` | HPACK/QPACK 编解码器、QUIC v1 传输、`WsFrame` |

## 地址与 URL（`addr`、`resolve`、`url`） {#addresses-and-urls-addr-resolve-url}

`core.net.addr` 位于 Ring 1 且不依赖 DNS，以便更低层级（系统套接字编排、X.509 SAN 匹配）无需引入网络 I/O 即可构造并检查 IP 值。基于 `ToSocketAddrs` 的主机名解析独立位于 `core.net.resolve`。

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

    // 绑定端口 0 让操作系统分配临时端口；对 IPv6 SocketAddr 调用 with_port 会保留
    // IPv6 flowinfo 与 scope_id。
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

对于不含授权信息（authority）的 URL，`core.net.url.Url.parse` 的 `host()` 返回 `Maybe.None`；通过 `scheme()` 暴露小写协议方案；当 URL 省略显式端口时，`port()` 返回 `Maybe.None`。通用 RFC 3986 URL 类型请从 `core.net` 挂载 `Url`，HTTP 客户端的 URL 类型请挂载 `HttpUrl`。

## TCP（`core.net.tcp`） {#tcp-core-net-tcp}

`TcpListener` 和 `TcpStream` 均为仿射类型：移动句柄会转移所有权，丢弃所有者会关闭文件描述符。

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // 使用跨所有候选端点的共享单调截止时间建立连接。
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

### TCP 连接超时与套接字所有权 {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` 接受任意 `ToSocketAddrs` 端点以及正的毫秒超时值。候选连接共享同一个单调时间预算。同步名称解析同样消耗该预算，并可能在截止时间之后返回。成功调用将返回一个支持 `Read` 和 `Write` 的阻塞流。
- `TcpStream.connect_async(address)` 与 `TcpListener.accept_async()` / `incoming_async()` 暴露非阻塞异步接口；`TcpListener.incoming()` 返回一个 `Incoming` 迭代器（同时实现了 `Iterator` 和 `IntoIterator`，可直接用于 `for conn in listener.incoming()` 循环）；`TcpStream.read_async(&mut bytes)` 与 `write_all_bytes(&bytes)` 支持 `List<Byte>` 和 `&[Byte]`。
- `set_read_timeout` 与 `set_write_timeout` 每次仅作用于单一方向。传入 `Maybe.None` 可清除对应超时。在 Windows 上，超时值必须能装入无符号 32 位毫秒整数。
- 在 Linux 与 macOS 上，`TcpStream.try_clone()` 返回指向同一端点的第二个可独立关闭的句柄。在 Windows 上，`try_clone()` 返回种类为 `Unsupported` 的 `IoError`。
- `as_raw_fd()` 借用底层的 `FileDesc`。在将所有权移交给其他子系统之前请先复制该描述符。

## UDP（`core.net.udp`） {#udp-core-net-udp}

`UdpSocket` 是用于无连接（`recv_from`/`send_to`）或已连接（`connect`/`recv`/`send`）数据报的仿射套接字句柄，支持多播与流量类别控制。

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

对于 UDP 流量分类，`set_ip_tos` 与 `set_ipv6_tclass` 请求设置出站流量类别，而 `set_ip_recvtos` 与 `set_ipv6_recvtclass` 请求为入站数据报提供辅助数据。请务必检查返回的 `Result`：套接字提供方可能会拒绝某个选项，且仅凭调用成功本身无法证明对端实际观测到了何种流量类别。多播接收方通过 `join_multicast_v4` / `leave_multicast_v4`、`set_multicast_ttl_v4` 和 `set_multicast_loop_v4` 配置组成员关系。与 `TcpStream` 相同，`UdpSocket.try_clone()` 在 Linux 和 macOS 上复制句柄，在 Windows 上返回 `Unsupported`。

## DNS（`core.net.dns`） {#dns-core-net-dns}

`core.net.dns` 通过 UDP 实现 RFC 1035 线协议，对截断响应提供 TCP 回退，并有界地跟踪压缩指针（`DNS_MAX_POINTER_DEPTH = 16`）。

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
        // DnsRecordEntry 拥有公开字段 `record: DnsRecord` 和 `ttl: Int`。
        // record_type() 返回拥有所有权的 Text 助记符（"A"、"AAAA"、"MX" 等）。
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` 返回包含记录助记符（`A`、`AAAA`、`CNAME`、`NS`、`PTR`、`MX`、`TXT`、`SRV`、`SOA`）的拥有所有权的 `Text`，因此在记录离开作用域后该标签仍然有效。异步入口函数为 `lookup_host_async`、`lookup_addr_async` 与 `resolve_async`。

## HTTP 类型与 HTTP/1.1 客户端（`http`、`http1_client`） {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` 定义了协议无关的 HTTP 类型（`Method`、`StatusCode`、`Version`、`Headers`、`Request`、`Response`、`Cookie`、`SameSite`、`HttpUrl`、`ClientConfig`、`HttpPoolConfig`、`HttpClient`、`HttpHandler`）。`core.net.http1_client.Http1Client` 基于 TCP 与纯 Verum TLS 1.3 实现了 `HttpClient`。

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

- 实现 `core.net.http.HttpClient` 的 HTTP 传输层可以使用 `request.into_parts()` 消费请求，产出 `(Method, Text, Version, Headers, Maybe<List<Byte>>)`。`Maybe.None` 与 `Maybe.Some([])` 仍保持可区分。
- 克隆 `Cookie` 会保留其可选的 `SameSite` 策略。无策略的 Cookie 会在 `to_set_cookie_header()` 中省略该属性；`SameSite.None`、`SameSite.Lax` 与 `SameSite.Strict` 会输出各自对应的 `SameSite=` 属性。

## TLS 传输 {#tls-transport}

`core.net.tls` 基于 [`core.net.tls13`](/zh/docs/stdlib/net/tls/)（RFC 8446）以纯 Verum 实现 TLS 1.3 传输，无需外部 C TLS 库或独立的宿主 TLS 提供者。`SystemCerts.load()` 从 `SSL_CERT_FILE`（若已设置且可读）以及 macOS、Linux、Windows 和 FreeBSD 上的操作系统规范 PEM 证书束中加载受信任的根证书。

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

- `TlsStream.connect(tcp, server_name, &config)` 消费一个已连接的 `TcpStream`、一个 SNI 主机名与一个客户端 `TlsConfig`。
- `TlsStream.accept(tcp, &config)` 使用 `TlsConfig.server().with_identity(cert, key)` 配置执行服务端握手。`TlsConfig.is_server()` 报告已配置的角色。
- 当需要直接发起连接或接收连接时，可使用封装了 `TlsConfig` 的 `TlsConnector`（`from_config`、`connect(host, port)`）和 `TlsAcceptor`（`new(cert, key)`、`accept(tcp)`）。
- 已建立的 `TlsStream` 暴露 `local_addr()`、`set_read_timeout()`、`alpn_protocol()`、`negotiated_version()`、`peer_certificate()`、`peer_cert_hash_sha256()`、`export_keying_material(...)`，以及通过 `enable_ktls(&mut self)` 启用的 Linux 内核 TLS 卸载。
- MySQL 与 PostgreSQL 适配器仅在握手成功后才切换至加密 I/O。Weft 的 `Server.serve_tls` 接收 TCP 连接并在调用 HTTP 之前运行纯 Verum TLS 1.3 服务端握手。

## Unix 域流与描述符传递（`core.net.unix`） {#unix-domain-streams-and-descriptor-passing-core-net-unix}

在 Linux 与 macOS 上，`UnixListener` 与 `UnixStream` 提供支持内核对端凭据查询以及 `SCM_RIGHTS` 文件描述符传递的本地 IPC 流。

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

- 关闭 `UnixListener` 后，如需复用同一文件系统套接字路径，请移除该路径名。
- `UnixStream.read_async(&mut bytes).await` 向已预留容量的 `List<Byte>` 追加数据，并返回追加的字节数。当对端调用 `shutdown(ShutdownKind.Write)` 且已缓冲字节耗尽后，读取操作返回 `0`。
- `stream.peer_cred()` 查询内核并返回 `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`。负的 `pid` 表示未知进程。进行身份检查时请始终依赖 `peer_cred()`，而非应用层自行构造的 `PeerCred` 记录。

### 传递文件描述符（`SCM_RIGHTS`） {#passing-file-descriptors-scmrights}

`core.net.unix` 中的 `send_fds` 和 `recv_fds` 面向小端序 64 位 Linux 与 macOS，并使用 `core.sys.common.FileDesc` 返回 `Result<Int, FdPassingError>`。请传入非空字节切片；每次调用最多处理 4096 字节与 253 个描述符。

- `stream.send_fds(buf, fds)` 借用 `&[Byte]` 和 `&[FileDesc]`；发送方保留所有权。若出现正长度的短写（short write），请继续发送剩余载荷字节而不要重复发送描述符。
- `stream.recv_fds(buf, fds)` 写入 `&mut [Byte]` 并将接收到的描述符追加到 `&mut List<FileDesc>`。调用方拥有每个接收到的描述符，且必须恰好关闭一次。`Result.Ok(0)` 表示流结束。
- Linux 会在安装接收到的描述符时原子地设置 close-on-exec。在 macOS 上，`recv_fds` 会在接收后设置 close-on-exec；请将调用与 `fork`/`exec` 串行化，以防子进程在该时间窗口内继承描述符。发生接收错误时，已恢复的描述符会被关闭，且 `fds` 中原有条目保持不变，尽管套接字可能已经消耗了载荷字节。

| `FdPassingError` 变体 | 含义 |
| --- | --- |
| `Os(code)` | 系统调用失败，携带平台的 `errno`。 |
| `Malformed(message)` | 无效输入或控制数据，包括空字节切片或描述符数量过多。 |
| `ControlBufferTooSmall { need, have }` | 所需与可用的辅助缓冲区大小（字节）；发生截断时 `need` 可能为下界。 |
| `NotImplemented(message)` | 目标平台不支持描述符传递。 |

:::note{title="平台验证"}
实时套接字测试已通过打包的 macOS 解释器覆盖了描述符传递。Linux 执行与原生 AOT 二进制文件中的 `SCM_RIGHTS` 尚待验证。
:::

## WebSocket 帧编解码（`core.net.websocket`） {#websocket-framing-core-net-websocket}

`core.net.websocket` 实现了 RFC 6455 线格式帧编解码与握手密钥派生，不与特定套接字事件循环耦合。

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

## 继承的监听器与优雅停机（`core.net.shutdown`） {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` 提供基于 `CancellationToken` 追踪在途连接的 `GracefulShutdown` + 仿射类型 `ConnectionGuard`，以及 Linux 和 macOS 上的 systemd 风格套接字激活（socket activation）。

- 在启动时、复用描述符或派生线程之前调用一次 `listen_fds()`。它会核对 `LISTEN_PID` 与当前进程并解析正十进制数 `LISTEN_FDS`（在 Linux 上若提供还会校验 `LISTEN_PIDFDID`），同时将从 fd 3 开始的每个通告描述符标记为 close-on-exec。
- 在关闭任何描述符之前，使用 `listen_fd(index)`（从零开始）获取每个描述符。环境变量会被保留，因此重复查找会返回相同的描述符。
- 仅当你独占 `fd` 并能防止并发关闭或替换时，才可在 `unsafe` 块内调用 `tcp_listener_from_raw_fd(fd)` 或 `unix_listener_from_raw_fd(fd)`。两个函数均会校验套接字族、流类型与监听状态，并启用 close-on-exec。返回 `Result.Err(IoError)` 时，调用方保留 `fd` 的所有权。Unix 监听器路径必须为有效的 UTF-8。不支持的平台返回不支持操作的错误。

## RFC 辅助模块 {#rfc-helper-modules}

`core.net` 提供独立的、遵循严格内存分配约束的 RFC 解析器与决策引擎，可用于客户端、服务端、CDN 与反向代理：

| 模块 | RFC | 核心 API |
| --- | --- | --- |
| `core.net.cidr` | RFC 4632 / 4291 | `parse(&text)`、`Cidr.{contains, network_address, last_address, broadcast_address, normalize}`、`CidrSet` |
| `core.net.http_cache` | RFC 9111 | `parse(&cc)`、`current_age(&AgeInputs)`、`freshness_lifetime_sec(...)`、`decide(&DecisionInputs)` |
| `core.net.http_range` | RFC 9110 §14 | `parse_range_header(&hdr)`、`resolve_and_merge(&rs, total)`、`encode_content_range`、`encode_unsatisfiable` |
| `core.net.content_negotiation` | RFC 9110 §12 | `parse_accept`、`parse_accept_encoding`、`parse_accept_language`、`select_best_media`、`select_best_coding` |
| `core.net.http_parser` | RFC 9112 | `HttpParser.{request, response, feed}`、`HeaderView`、`ChunkedDecoder` |
| `core.net.link_header` | RFC 8288 | `parse(&hdr)`、`find_rel(&entries, &"next")`、`format_link_header(&entries)` |
| `core.net.uri_template` | RFC 6570 | `UriTemplate.parse(&tpl)`、`expand(&vars)`、`TemplateValue.{Str, List_}` |
| `core.net.ipv6_canonical` | RFC 5952 | `format_ipv6(&addr)`、`parse(&text)`、`canonicalize(&text)`、`equal_addresses(&a, &b)` |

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
    // 1. CIDR 包含判断
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. HTTP Range 解析（RFC 9110 §14）
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. 内容协商
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Cache-Control 指令
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. 增量 HTTP/1.1 请求解析器
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Link 响应头（RFC 8288）、URI 模板（RFC 6570）、IPv6 规范化（RFC 5952）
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

## 另请参阅 {#see-also}

- **[`core.net.tls13`](/zh/docs/stdlib/net/tls/)** —— 纯 Verum TLS 1.3 协议引擎（RFC 8446）。
- **[`core.net.quic`](/zh/docs/stdlib/net/quic/)** —— 纯 Verum QUIC v1 传输（RFC 9000 / 9001 / 9002）。
- **[`core.net.http3` / `core.net.h3`](/zh/docs/stdlib/net/http3/)** —— 纯 Verum HTTP/3 与 QPACK（RFC 9114 / 9204）。
- **[`core.net.http2`](/zh/docs/stdlib/http2)** —— 纯 Verum HTTP/2 帧编解码、HPACK 与流状态机。
- **[`core.net.proxy`](/zh/docs/stdlib/proxy)** —— 上游连接池、健康检查、负载均衡器、熔断器、重试与限流器原语。
- **[`core.net.weft`](/zh/docs/stdlib/net/weft/overview)** —— 类型化 HTTP 服务端与反向代理框架。
- **[`core.io`](/zh/docs/stdlib/io)** —— `Read`/`Write`/`AsyncRead`/`AsyncWrite` 协议。
- **[`core.async`](/zh/docs/stdlib/async)** —— 驱动网络 I/O 的执行器与结构化并发。
- **[`core.sys`](/zh/docs/stdlib/sys)** —— 网络栈底层的 V-LLSI 系统调用。
- **[`core.encoding`](/zh/docs/stdlib/encoding)** —— JSON、CBOR、MessagePack、Base64、Base32、十六进制、PEM、varint、DER。
- **[`core.security` 认证原语](/zh/docs/stdlib/security/auth-primitives)** —— JWT、COSE、TOTP、口令哈希、CSPRNG 令牌、HPKE、Merkle。
