---
title: "TCP 回显服务器"
description: "完整的阻塞式回显服务器与客户端示例，涵盖字节流分帧、部分 I/O 与套接字错误处理。"
locale: "zh"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/zh/docs/cookbook/tcp"
---

# TCP 回显服务器 {#tcp-echo-server}

TCP 传输的是有序字节流。一次写入可能分多次读取到达，多次写入也可能在一次读取中合并到达。应用层协议必须自行定义消息边界。

以下示例使用阻塞式套接字，仅处理单个连接，用于帮助理解底层传输行为。并发准入控制、请求截止时间、取消机制与优雅排空需要额外的服务端逻辑；请参阅 [Weft 监听器](/zh/docs/stdlib/net/weft/listener)。

对于异步监听器，`accept_async().await` 会等待一个新连接。当执行器或 `select` 分支需要显式轮询接受操作时，可使用 `accept_future()`。当监听队列为空时返回 `Pending`。丢弃处于挂起状态的 Future 会保持监听器打开，已排队的连接仍可供后续接受操作获取。返回 `Ready` 后，必须为下一个连接创建新的 Future——再次轮询已完成的 `TcpAcceptFut` 会触发 panic。如需支持取消感知的连接接受，请使用 `accept_cancellable(&token)`。

## 服务端 {#server}

将下面这段完整程序保存到某个 cog 的 `src/main.vr` 中，然后运行 `verum run --tier interpret`。程序会绑定回环地址、接受一个客户端连接、将收到的每个数据块原样回写，并在客户端关闭其写端后退出。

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

`read` 仅会填充前 `count` 个字节。服务端只回写这部分前缀，而非缓冲区中未使用的剩余部分。整个连接期间，其内存占用不会随着发送字节数的增加而增长。

## 客户端 {#client}

在服务端等待连接期间，从另一个 cog 运行以下完整客户端程序：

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

客户端预先知道回复长度，因此使用 `read_exact`。关闭写半部可向服务端发出输入结束信号，同时保持读半部可用以接收回复。若协议需要保持长连接，则必须采用其他边界机制，例如长度前缀或分隔符。

## 部分读写与空缓冲区 {#partial-operations-and-empty-buffers}

`write` 返回传输层实际接收的字节数，该数值可能小于传入切片的长度（单次阻塞系统调用最多暂存 4096 字节）。`Write.write_all` 会循环写入，直至所有字节发送完毕或发生错误；若写入进度为零则返回 `WriteZero`。写入成功仅表示本地传输层已接收数据，并不代表远端应用程序已处理或持久化该数据。

`read` 返回的字节数同样可能少于请求长度。当目标缓冲区非空时，`Ok(0)` 表示对端已关闭其写端。空目标缓冲区也会返回零，因此不能用于检测连接断开。`Read.read_exact` 会填满整个目标缓冲区或返回错误，在遇到意外输入结束时返回 `UnexpectedEof`。

同步读写操作接收字节切片，包括 `List<Byte>` 和定长数组的切片。它们的可观测单位是字节，与容器的内部表示无关。包含零字节在内的二进制数据绝不应通过文本类型转换。

## 超时与错误处理 {#timeouts-and-error-handling}

`set_read_timeout` 与 `set_write_timeout` 接收 `Maybe.Some(milliseconds)`；传入 `Maybe.None` 可禁用相应的套接字超时。这些是针对单次阻塞操作的套接字级时限，不会对整个请求施加总截止时间。如需限制初始连接握手本身的时间，请使用 `TcpStream.connect_timeout(address, timeout_ms)`，它会在所有已解析的端点上共享单一毫秒预算（同步地址解析计入该预算），并返回一个阻塞式 `TcpStream`。

错误以 `StreamError` 值表示（在 `core.io` 中重新导出为 `IoError`）。请通过 `error.kind()` 获取 `IoErrorKind`；不要模式匹配并不存在的 `IoError.Timeout` 或 `IoError.Cancelled` 变体。不同操作系统下，套接字超时可能表现为 `WouldBlock` 或 `TimedOut`。

| 错误类型 | 含义与应对策略 |
|---|---|
| `WouldBlock`, `TimedOut` | 在套接字操作约束内未取得进展。按应用的重试或截止时间策略处理。 |
| `ConnectionReset`, `BrokenPipe` | 连接已无法用于当前尝试的操作。终止该会话。 |
| `ConnectionRefused` | 目标拒绝连接。执行有上限的重试与退避。 |
| `AddrInUse` | 绑定地址已被占用。改用可用地址，或显式配置监听器共享。 |
| `Interrupted` | 系统调用被中断。仅在应用仍允许该操作时重试。 |
| `UnexpectedEof` | 对端在 `read_exact` 完成前关闭了流。将消息视为被截断。 |

## 套接字选项与并发服务 {#socket-options-and-concurrent-services}

`set_nodelay(true)` 会禁用 Nagle 算法，应根据协议的延迟与数据包大小需求决定是否开启。`set_keepalive(true)` 会启用 TCP 保活探测，但它无法替代应用层的截止时间控制。

`TcpListener` 和 `TcpStream` 均为 `affine` 资源类型，拥有其绑定或连接的底层套接字。按值传递句柄会转移所有权；借用监听器即可接受连接或检查 `local_addr()`。当所有者被丢弃时，底层文件描述符会自动关闭。

连接等待队列长度与监听器共享可在绑定时通过 `TcpListener.bind_with_backlog(address, backlog)`（默认 backlog 为 1024）或 `TcpListener.bind_reuseport(address)` 指定。监听 backlog 只是内核队列上限，而非活跃应用处理器的并发上限，后者需要单独加以限制。

异步 I/O 接口（`AsyncRead`、`AsyncWrite`、`read_async`、`write_async`、`write_all_bytes`、`read_cancellable`、`write_cancellable`）面向 `List<Byte>` 缓冲区（`write_all_bytes` 接受 `&[Byte]`）。`AsyncRead.poll_read` 与 `read_async` 每次轮询最多读取 `buf.capacity()` 字节（单次上限为 64 KiB）并将收到的字节追加到 `buf` 末尾，因此需要事先用 `List.with_capacity(...)` 预分配容量；而同步的 `Read.read` 则会覆盖传入的可变切片。切勿混淆这两种缓冲区契约。此外，在将阻塞式 accept 循环改造为并发服务之前，请务必查阅[急切求值的异步调用与任务句柄](/zh/docs/cookbook/async-basics)。仅添加 `async` 修饰符并不能自动提供并发处理、取消清理或有界排空能力。

## 延伸阅读 {#see-also}

- [网络 API](/zh/docs/stdlib/net)
- [Weft 监听器与连接限制](/zh/docs/stdlib/net/weft/listener)
- [Async / await 基础](/zh/docs/cookbook/async-basics)
- [错误处理](/zh/docs/language/error-handling)
