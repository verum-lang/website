---
sidebar_position: 9
title: "Transport — 字节双工协议"
description: "WeftTransport —— 基于 List<Byte> 的抽象字节双工协议，支持取消感知读取、阶段截止时间，并提供 TcpStream 具体实现。"
status: partial
status_detail: "core-tests/net/weft/transport 已在解释器下通过，涵盖 read_deadline、read_deadline_elapsed 边界语义以及 WeftReadError 格式化；真实套接字 WeftTransport I/O 与原生 AOT 对等性需要单独验证。"
locale: "zh"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/zh/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

使 HTTP/1.1 连接流水线能够以统一方式运行在纯 TCP、TLS 封装的 TCP 以及其他字节双工传输载体之上的底层机制。

源码：`core/net/weft/transport.vr`。

## 快速开始 {#quick-start}

使用 `read_deadline` 计算可选的阶段截止时间，并对照 `Instant.now()` 检查其是否已超时：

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

## `WeftTransport` — 字节双工协议 {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// 用于日志记录、追踪与访问列表的对端地址。
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// 执行一次非阻塞读取尝试。返回 Pending 时会保持 `buf`
    /// 不变并请求再次轮询，以便在两次尝试之间保持取消信号与截止时间可见。
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// 可取消的读取。外层 Result 为取消通道；
    /// 内层 Result 为正常读取结果。连接流水线通过此方法
    /// 驱动读取，使监听器的关闭令牌能够在有界时间内到达可用读取操作。
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// 执行一次写入尝试并报告已被接收的字节数。
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// 接管帧的所有权，并在全部字节写入完毕后返回成功。
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// 半关闭写入方向。对于没有实质性关闭语义的传输
    /// （如 vsock 回环、内存模拟对象），允许作为空操作。
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

实现者**必须**在 `read_cancellable` 上具备取消感知能力——正是这一机制使监听器的关闭令牌能够在有界时间内触达可用读取操作。

`write_async` 与 `write_frame` **可以**忽略取消——响应一旦开始写入就应当写完。优雅关闭中的硬停止阶段是为卡住的写入操作准备的安全阀。

## 阶段截止时间与 `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

除 `WeftTransport` 外，`core.net.weft.transport` 还提供显式的、具备截止时间感知且可取消的轮询原语：

```verum
// 实现 `Display` 与 `Debug`。
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// 所有四个字段均为私有；请通过 `read_until(...)` 构造。
// 实现 `Future<Output = Result<Int, WeftReadError>>`。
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

`read_deadline(ms)` 将正数的毫秒预算转换为绝对单调 `Instant`（`0` 或负值返回 `Maybe.None`，从而禁用预算）。通过 `read_until` 构造 `WeftReadFuture` 不会执行任何 I/O。在每次 `poll` 时，它会先检查 `token.throw_if_cancelled()`，然后检查 `read_deadline_elapsed(deadline, Instant.now())`，最后才调用 `poll_transport_read`——因此当取消信号与就绪或截止时间到期同时发生时，取消操作优先。`transport_read_cancellable` 使用 `Maybe.None` 将 `read_until` 适配为嵌套的 `Result<Result<Int, IoError>, CancellationError>` 形态。

## `TcpStream` 实现 {#blanket-impl-for-tcpstream}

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

将协议定义与 `core.net.tcp` 分离，使得 `TcpStream` 可以通过具体实现采纳 `WeftTransport`，同时为 TLS 适配器与自定义传输层提供统一的绑定点。

## 其他实现者 {#other-implementors}

| 类型 | 模块 | 说明 |
|---|---|---|
| `TcpStream` | `core.net.tcp` | `core.net.weft.transport` 中的具体实现。 |
| `TlsTransport` | `core.net.weft.tls` | 将已建立的 `TlsStream` 暴露给 HTTP 与 WebSocket 运行器。 |
| 自定义 / 模拟传输 | 用户或测试代码 | 任何实现 `WeftTransport` 的类型（例如用于测试的内存管道）均可配合 `serve_http1` 与 `WsSession` 使用。 |

`core.net.weft` 不包含 Unix 域套接字（`UnixStream`）、vsock 以及 QUIC 双向流的 `WeftTransport` 实现。

## 字节类型缓冲区 {#byte-typed-buffers}

`WeftTransport` 在 `poll_transport_read`、`read_cancellable`、`write_async` 与 `write_frame` 之间端到端地传递 `List<Byte>`，与 `AsyncRead` 及 `AsyncWrite` 直接匹配，无需在每次 await 时进行元素转换。

## 取消契约 {#cancellation-contract}

在 `read_cancellable` 中，外层 `Result<_, CancellationError>` 承载取消信号：当令牌触发时，`WeftReadFuture.poll` 返回 `Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))`，而 `transport_read_cancellable` 将其映射为 `Result.Err(reason)`。内层 `Result<Int, IoError>` 承载正常的读取结果：已读取的字节数或 I/O 错误，其中 `0` 表示 EOF / 正常关闭。

在多次处于等待中的轮询之间，`WeftReadFuture` 会唤醒调用方的 `Waker`，以确保即使传输层的就绪事件尚未到达，在协作式轮询下取消信号与阶段截止时间依然可观测；这种协作式重轮询并非挂起反应器唤醒，也不保证特定的唤醒延迟。

`write_async` 与 `write_frame` 不暴露外层取消通道——一旦运行时将缓冲区交给内核，撤回它就会产生竞态条件。当硬停止阶段必须中断某个写入操作时，监听器会调用 `shutdown_write` 半关闭套接字，使后续写入失败，从而让连接任务得以退出。

## 已知限制 {#known-limitations}

- `core.net.weft` 不包含针对 Unix 域套接字、vsock 与 QUIC 双向流的内置 `WeftTransport` 适配器。
- 在等待读取期间检查截止时间和取消信号时，`WeftReadFuture` 依赖协作式重轮询而非挂起反应器唤醒。

## 相关文档 {#related-documentation}

- [Connection — HTTP/1.1 流水线](/zh/docs/stdlib/net/weft/connection)
- [TLS](/zh/docs/stdlib/net/tls/)
- [Listener](/zh/docs/stdlib/net/weft/listener)
