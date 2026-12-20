---
sidebar_position: 9
title: Transport — 字节双工协议
description: "WeftTransport — 带有可取消读取的抽象字节双工协议，为 TcpStream 提供毯式实现，并作为纯 TCP、TLS、UDS、vsock 及未来 QUIC 双向流载体的基础。"
locale: "zh"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "42134df461ee5f7d"
slug: "/zh/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

使 HTTP/1.1 连接流水线能够以统一方式运行在纯 TCP、TLS 封装的 TCP、Unix 域套接字以及（最终的）QUIC 双向流之上的底层机制。

源码：`core/net/weft/transport.vr`。

## `WeftTransport` — 字节双工协议 {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// 用于日志记录、追踪和访问列表的对端地址。
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// 执行一次非阻塞读取尝试。返回 `Pending` 时必须保持 `buf` 不变并请求再次轮询，
    /// 以便在两次尝试之间保持取消信号与截止时间可见。
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// 可取消的读取。外层 Result 为取消通道；
    /// 内层 Result 为正常读取结果。连接流水线通过此方法
    /// 驱动读取，使监听器的关闭令牌能够在有界时间内到达可用读取操作。
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// 写入 — 可能是部分写入；连接流水线会不断重试，
    /// 直到 `buf` 完全写空为止。
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// 接管帧的所有权，并在全部字节写入完成后返回成功。
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// 半关闭写入方向。对于没有实质性关闭语义的传输
    /// （vsock 回环、内存模拟），允许空操作。
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

实现者**必须**在 `read_cancellable` 上支持取消感知——正是这一点使监听器的关闭令牌能够在有界时间内到达可用读取操作。

`write_async` **可以**忽略取消——响应一旦开始写入就应当尽量写完。优雅关闭中的硬停止阶段是应对写入卡死的安全阀。

## `TcpStream` 的毯式实现 {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        TcpStream.peer_addr(self)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        TcpStream.read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        TcpStream.write_async(self, buf).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        TcpStream.shutdown(self, Shutdown.Write)
    }
}
```

`TcpStream` 已经暴露了这里所需的方法——将协议单独定义，使我们无需修改底层 TCP 模块即可添加毯式实现，并为 TLS、UDS、vsock 和 QUIC 双向流适配器提供了统一的绑定点。

## 其他实现者 {#other-implementors}

| 类型 | 模块 | 说明 |
|---|---|---|
| `TcpStream` | `core.net.tcp` | 毯式实现，位于本文件。 |
| `TlsTransport` | `core.net.weft.tls` | 向 HTTP 运行器暴露已建立的 `TlsStream`。 |
| `UnixStream` | `core.net.unix` | UDS — 毯式实现位于 unix 模块中。 |
| `VsockStream` | （计划中） | 用于 VM-宿主机边界场景的 vsock。 |
| `QuicBidiStream` | （计划中） | 将一条双向 QUIC 流作为传输载体。 |
| `MemPipe` | 测试用 | 用于单元测试的内存传输。 |

## 为什么使用 `List<Int>` 缓冲区？ {#why-list-buffers}

现有的标准库套接字层通过 `List<Int>` 编排字节（参见 `core.net.tcp`）。传输协议保留这一形态，以避免对整个标准库进行破坏性重写。未来向 `List<Byte>` 的迁移（Phase 5 优化）只需修改这一个文件，而无需触动连接流水线。

## 取消契约 {#cancellation-contract}

外层 `Result<_, CancellationError>` 是取消通道：当令牌被取消时，`read_cancellable` 会返回 `Err(CancellationError.Cancelled)`，而不是无限期阻塞。运行时会注册一个取消处理器，用以取消可用的内核 `recv` 系统调用。

内层 `Result<Int, IoError>` 是正常的读取结果：已读取的字节数或 I/O 错误。`0` 表示 EOF / 干净关闭。

`write_async` 没有外层取消通道——一旦运行时将缓冲区交给内核，再将其撤回存在竞态且不值得引入这种复杂性。如果必须中断写入，监听器会调用 `shutdown_write` 来半关闭套接字；下一次写入将失败，连接任务随后即可返回。

## 状态 {#status}

- **实现**：已完成（协议以及 `TcpStream` 毯式实现）。
- **一致性**：由每个使用传输层的测试套件隐式测试。
- **阶段**：第 1 阶段已结束；UDS 与 vsock 实现属于第 4 阶段后续工作。

## 相关文档 {#related-documentation}

- [Connection — HTTP/1.1 流水线](./connection)
- [TLS](../tls/)
- [Listener](./listener)
