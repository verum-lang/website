---
title: TCP 回显服务器
description: 完整的阻塞式回显服务器与客户端、字节流成帧、部分 I/O 及套接字错误处理。
locale: "zh"
canonicalId: "cookbook/tcp"
canonicalSha256: "8cb669eb7ed45edc"
slug: "/zh/docs/cookbook/tcp"
---

# TCP 回显服务器 {#tcp-echo-server}

TCP 传输的是有序字节流。一次写入可能通过多次读取到达，而多次写入也可能在一次读取中一起到达。应用层协议必须自行定义消息边界。

以下程序使用阻塞式套接字，且每次只处理一个连接。它们是理解传输行为的起点。并发准入、请求截止时间、取消与优雅排空需要额外的服务端逻辑；参见 [Weft 的监听器](/zh/docs/stdlib/net/weft/listener)。

对于异步监听器，`accept_async().await` 会等待一个连接。当执行器或 `select` 分支需要显式轮询 accept 操作时，请使用 `accept_future()`。空监听器会返回 `Pending`。丢弃处于挂起状态的 Future 会使监听器保持打开状态，已排队的连接仍可供后续 accept 接收。返回 `Ready` 后，请为下一个连接创建新的 Future。

## 服务端 {#server}

将下面这个完整程序保存在某个 cog 的 `src/main.vr` 中，并运行 `verum run --tier interpret`。它会绑定回环接口，接受一个客户端连接，将收到的每个数据块原样回显，并在客户端关闭写端后退出。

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

`read` 只会初始化前 `count` 个字节。服务端写入的是这一段前缀，而非缓冲区剩余未使用的部分。其内存占用不会随着连接期间发送的字节数而增长。

## 客户端 {#client}

当服务端处于等待状态时，在另一个 cog 中运行第二个完整程序：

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

客户端事先知道应答长度，因此使用了 `read_exact`。关闭写半部会向服务端发送输入结束信号，同时保留读半部用于接收应答。而保持长连接的协议则需要另一种边界划分方式，例如长度前缀或分隔符。

## 部分操作与空缓冲区 {#partial-operations-and-empty-buffers}

`write` 返回传输层已接收的字节数，该数值可能小于传入切片的长度。`Write.write_all` 会重复执行写入操作，直到所有字节写完或发生错误；零进展的写入视为错误。写入成功仅表示本地传输层已接收该数据，并不意味着远程应用程序已处理或持久化了它。

`read` 返回的字节数也可能少于请求的长度。当目标缓冲区非空时，`Ok(0)` 表示对端已关闭其写端。空的目标缓冲区同样会返回零，因此不能用于检测连接断开。`Read.read_exact` 会填满整个目标缓冲区或报告错误，包括意外的输入结束。

同步操作接受字节切片，包括对 `List<Byte>` 与定长数组的切片。它们的可观测单位是字节，与容器的内部表示无关。包含零字节在内的二进制数据绝不可通过文本类型进行转换。

## 超时与错误处理 {#timeouts-and-error-handling}

`set_read_timeout` 和 `set_write_timeout` 接受 `Maybe.Some(milliseconds)`；`Maybe.None` 会禁用对应的套接字超时。这些是针对单次阻塞操作的套接字级时间上限，它们不会对整个请求施加全局截止时间，且连接建立操作拥有独立的生命周期。

错误类型为 `StreamError` 值。请检查 `error.kind()` 以获取 `IoErrorKind`；切勿模式匹配虚构的 `IoError.Timeout` 或 `IoError.Cancelled` 变体。根据操作系统的不同，套接字超时可能表现为 `WouldBlock` 或 `TimedOut`。

| 错误类型 | 含义与处理方式 |
|---|---|
| `WouldBlock`、`TimedOut` | 在套接字的操作约束时间内未取得进展。请应用应用层的重试或截止时间策略。 |
| `ConnectionReset`、`BrokenPipe` | 连接已无法继续用于所尝试的操作。终止该会话。 |
| `ConnectionRefused` | 目标拒绝了连接。使用有上限的重试与退避策略。 |
| `AddrInUse` | 绑定地址已被占用。选择其他可用地址，或显式配置监听器共享。 |
| `Interrupted` | 系统调用被中断。仅在应用程序仍允许该操作时重试。 |
| `UnexpectedEof` | 对端在 `read_exact` 完成前结束了流。将该消息视为被截断。 |

## 套接字选项与并发服务 {#socket-options-and-concurrent-services}

`set_nodelay(true)` 会禁用 Nagle 算法。请根据协议的延迟与数据包大小要求决定是否启用。`set_keepalive(true)` 会启用 TCP 保活机制；它不能替代应用层截止时间。

`TcpListener` 拥有其绑定的套接字。按值传递监听器会转移所有权。通过借用监听器来接受连接或查看其本地地址。丢弃所有者会关闭监听器。

可在绑定时通过 `TcpListener.bind_with_backlog(address, backlog)` 或 `TcpListener.bind_reuseport(address)` 选择积压队列大小与监听器共享策略。监听 backlog 是内核队列上限，而非活跃应用处理器的数量上限，后者需要单独加以限制。

异步 I/O 协议使用 `List<Byte>` 缓冲区。它们的读取操作会将收到的字节追加到缓冲区末尾，而上述同步 `Read` 操作则会覆盖传入的可变切片。切勿混用这两种缓冲区契约。此外，在将阻塞式 accept 循环改造为并发服务之前，请先查阅[急切异步调用与任务句柄](/zh/docs/cookbook/async-basics)。仅加上 `async` 修饰符并不能自动建立并发处理、取消清理或有界排空。

## 延伸阅读 {#see-also}

- [网络 API](/zh/docs/stdlib/net)
- [Weft 监听器与连接限制](/zh/docs/stdlib/net/weft/listener)
- [Async / await 基础](/zh/docs/cookbook/async-basics)
- [错误处理](/zh/docs/language/error-handling)
