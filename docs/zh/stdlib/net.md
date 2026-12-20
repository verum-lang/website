---
sidebar_position: 1
title: "net — 网络编程"
description: "通过 Verum 网络与平台运行时接口实现的 TCP、UDP、HTTP、TLS 与 DNS。"
status: partial
locale: "zh"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/zh/docs/stdlib/net"
---

# `core.net` —— 网络编程 {#core-net-networking}

网络 API 使用 Verum 的系统接口。宿主解释器处理程序可以使用 Rust `std::net` 与 libc；生成的 AOT 网络代码必须严格遵守无 libc（zero-libc）目标边界。两条路径必须实现相同的 API 语义。参见[宿主与 AOT 依赖要求](/zh/docs/architecture/no-libc-architecture)。

`core.net.url.Url.parse` 将 URL 解析为其组成部分。`host()` 方法从其授权信息（authority）中返回主机名。对于诸如 `https://user@example.org:443/path` 的 URL，返回的主机名为 `example.org`。不含授权信息的 URL 返回 `None`。通用 URL 类型请从 `core.net` 挂载 `Url`，HTTP 客户端的 URL 类型请挂载 `HttpUrl`。

已解析的 URL 还通过 `scheme()` 暴露小写协议方案，并通过 `port()` 暴露显式数字端口。当 URL 省略端口时，`port()` 返回 `None`。

实现 `core.net.http.HttpClient` 的 HTTP 传输层可以使用 `request.into_parts()` 消费请求。返回的元组依次包含方法、URL、HTTP 版本、请求头与可选的拥有所有权的请求体。`None` 与显式提供的空请求体依然可区分。

克隆 `core.net.http.Cookie` 会保留其可选的 `SameSite` 策略。没有策略的 Cookie 会在 `to_set_cookie_header()` 中省略该属性。显式的 `SameSite.None` 会生成 `SameSite=None`。`SameSite.Lax` 与 `SameSite.Strict` 保留其对应的响应头值。

## DNS 记录 {#dns-records}

`core.net.dns.DnsRecord.record_type()` 返回包含记录助记符（如 `A`、`AAAA` 或 `MX`）的拥有所有权的 `Text`。即使在记录离开作用域后，该标签依然可用。

## TCP 连接超时 {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` 接受一个 `ToSocketAddrs` 端点和以毫秒为单位的正超时时间。候选连接共享同一单调时间预算。同步名称解析同样消耗该预算，并可能在截止时间之后返回。成功调用将返回一个支持标准 `Read` 和 `Write` 协议的阻塞流。

调用 `with_port(port)` 时，`SocketAddr` 会保留其 IP 地址、IPv6 流信息以及接口作用域。端口范围为 0 到 65535。绑定新套接字时可使用 `address.with_port(0)` 请求可用端口。

## 套接字超时与流量类别 {#socket-timeouts-and-traffic-class}

在 TCP 流和 UDP 套接字上，`set_read_timeout` 和 `set_write_timeout` 每次仅影响一个方向。传入 `Maybe.None` 可清除对应超时。在 Windows 上，超时必须能够放入无符号 32 位毫秒值中。

对于 UDP，`set_ip_tos` 和 `set_ipv6_tclass` 请求设置出站流量类别。对应的 `set_ip_recvtos` 和 `set_ipv6_recvtclass` 调用请求为入站数据报提供辅助数据。请检查每次调用的结果。套接字提供方可能会拒绝某个选项。仅凭请求成功本身并不能确定对端实际收到的流量类别。

## 套接字所有权 {#socket-ownership}

`TcpStream` 或 `UdpSocket` 拥有其套接字句柄。在 Linux 和 macOS 上，`try_clone()` 返回指向同一端点的第二个句柄。每个句柄独立关闭，因此副本可以在原始句柄离开作用域后继续收发。在 Windows 上，这两个方法均返回类型为 `Unsupported` 的 I/O 错误。

`TcpListener` 和 `UnixListener` 属于仿射（affine）类型。移动监听器会转移所有权。销毁所有者会关闭其描述符。`as_raw_fd()` 返回的值是借用的。在将可独立关闭的句柄交给另一个所有者之前，请先复制它。

## 继承的监听器 {#inherited-listeners}

在 Linux 和 macOS 上，请在启动时、复用描述符或启动线程之前调用 `core.net.shutdown.listen_fds()`。它会检查 `LISTEN_PID` 是否与当前进程匹配，并读取正十进制数 `LISTEN_FDS`。如果进程监控器提供了 `LISTEN_PIDFDID`，进程还必须能够验证其 Linux pidfd 身份。调用成功会为从 3 开始的每个通告描述符启用 close-on-exec。如果后续描述符出错，较早的描述符可能已被标记为 close-on-exec。

`listen_fd(index)` 按从零开始的位置查找描述符。请在关闭任何描述符之前获取所有位置。环境变量会被保留，重复查找返回相同的描述符编号。

仅当你独占拥有该描述符且能够防止并发关闭或替换时，才可在 `unsafe` 块中使用 `core.net.shutdown.tcp_listener_from_raw_fd(fd)` 或 `core.net.shutdown.unix_listener_from_raw_fd(fd)`。该函数会检查套接字族、流类型和监听状态，并启用 close-on-exec。成功后请仅使用返回的监听器。返回 `Err(IoError)` 时，你仍然拥有该描述符。Unix 监听器地址必须可表示为 UTF-8。在其他平台上，这些函数返回不支持操作的错误。

## Unix 域流 {#unix-domain-streams}

在 Linux 和 macOS 上，`core.net.unix.UnixListener.bind(&path)` 创建一个本地流监听器。客户端使用 `UnixStream.connect(&path)`。`listener.accept()` 与 `listener.accept_async().await` 均返回对端流及其可选路径名。如果需要复用该名称，请在关闭监听器后删除文件系统套接字的路径名。

`UnixStream.read_async(&mut bytes).await` 会向已为读取预留空间的 `List<Byte>` 追加数据。结果给出追加的字节数。在对端调用 `shutdown(ShutdownKind.Write)` 且先前发送的字节被消费完后，读取将返回零。

使用 `stream.peer_cred()` 向内核查询已连接的对端信息。成功的结果包含一个 `PeerCred` 记录，其中含进程 ID（`pid: Int32`）、有效用户 ID（`uid: UInt32`）和有效组 ID（`gid: UInt32`）。负 PID 表示未知进程。校验身份时请使用查询返回的结果，因为应用代码可以构造包含任意数值的记录。

### 传递文件描述符 {#passing-file-descriptors}

`core/net/unix.vr` 中的 `SCM_RIGHTS` 实现面向小端序 64 位 Linux 与 macOS。两个方法均返回 `Result<Int, FdPassingError>`。描述符类型请使用 `core.sys.common.FileDesc`。返回值计数表示传输的载荷字节数。请提供非空字节切片。每次调用最多处理 4096 字节和 253 个描述符。

- `stream.send_fds(buf, fds)` 借用 `&[Byte]` 和 `&[FileDesc]`。发送方保留所有权。在发生返回正值的部分写入（short write）后，请发送剩余字节，切勿重复发送描述符。
- `stream.recv_fds(buf, fds)` 将数据写入 `&mut [Byte]` 并向 `&mut List<FileDesc>` 追加新接收的描述符。调用方拥有每个新描述符并必须恰好关闭一次。如果对端仅发送了数据，列表保持不变。`Ok(0)` 表示流结束。

Linux 在安装描述符时会设置 close-on-exec。在 macOS 上，`recv_fds` 在接收后设置该标志。请将此调用与 `fork` 和 `exec` 串行化，以防止子进程在间隙内继承描述符。

发生接收错误时，该方法会关闭其已恢复的所有描述符，并保持现有条目不变。套接字可能已经消费了关联字节。

| `FdPassingError` 变体 | 含义 |
| --- | --- |
| `Os(code)` | 系统调用失败并返回平台的 `errno`。 |
| `Malformed(message)` | 无效的输入或控制数据，包括空字节切片或描述符过多。 |
| `ControlBufferTooSmall { need, have }` | 公共字段给出所需及可用的字节空间。发生截断时，`need` 可能是下界。 |
| `NotImplemented(message)` | 当前构建缺少针对该目标平台的描述符传递支持。 |

通过打包的 macOS 解释器进行的实时套接字检查已覆盖描述符传输。Linux 执行与原生二进制文件尚待验证。

## TLS 传输 {#tls-transport}

`core.net.tls` 在 [`core.net.tls13`](/zh/docs/stdlib/net/tls/)（RFC 8446）之上以纯 Verum 实现 TLS 1.3 传输，无需外部 C TLS 库或单独的宿主 TLS 提供程序。`SystemCerts.load()` 会从 `SSL_CERT_FILE`（若已设置且可读）以及 macOS、Linux、Windows 和 FreeBSD 的操作系统标准 PEM 证书包中加载受信任的根证书。

`core.net.tls.TlsStream.connect` 消费一个已连接的 TCP 流、服务器名称（SNI）和客户端 `TlsConfig`。服务端将其流和带有身份凭据的配置（`with_identity`）传给 `TlsStream.accept`。`TlsConfig.is_server()` 报告已配置的角色。已建立的流通过 `local_addr()` 暴露其本地地址，并可通过 `set_read_timeout()` 设置套接字超时。

MySQL 和 PostgreSQL 适配器仅在握手成功后才切换到加密 I/O。Weft 的 `Server.serve_tls` 接受 TCP 连接，并在调用 HTTP 处理前让每个连接先经过纯 Verum 的 TLS 1.3 服务端握手。

## 另请参阅 {#see-also}

- **[`core.net.tls13`](/zh/docs/stdlib/net/tls/)** —— 纯 Verum 的 TLS 1.3 协议引擎（RFC 8446）。
- **[`core.net.quic`](/zh/docs/stdlib/net/quic/)** —— 纯 Verum 的 QUIC v1 传输层（RFC 9000 / 9001 / 9002）。
- **[`core.net.http3` / `core.net.h3`](/zh/docs/stdlib/net/http3/)** —— 纯 Verum 的 HTTP/3 与 QPACK（RFC 9114 / 9204）。
- **[`core.net.http2`](/zh/docs/stdlib/http2)** —— 纯 Verum 的 HTTP/2 帧协议、HPACK 与流控。
- **[io](/zh/docs/stdlib/io)** —— `Read`/`Write`/`AsyncRead`/`AsyncWrite` 协议。
- **[async](/zh/docs/stdlib/async)** —— 驱动网络 I/O 的执行器。
- **[sys](/zh/docs/stdlib/sys)** —— 网络栈底层的 V-LLSI 系统调用。
- **[encoding](/zh/docs/stdlib/encoding)** —— JSON / CBOR / MessagePack / Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer / varint / DER。
- **[security/auth-primitives](/zh/docs/stdlib/security/auth-primitives)** —— JWT / COSE / TOTP / 密码哈希 / CSPRNG 令牌 / HPKE / Merkle。
- **[Weft 反向代理](/zh/docs/stdlib/net/weft/overview)** —— 连接池、健康检查、负载均衡、熔断器、重试和限流中间件。
