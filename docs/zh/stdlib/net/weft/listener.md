---
sidebar_position: 5
title: Listener — 接收循环、两阶段关闭、SO_REUSEPORT
description: 具有共享接收循环的 TCP 监听器、面向纯 HTTP/1.1 与 TLS 变体的 ConnectionRunner 协议、优雅排空加硬停止、单连接任务隔离以及并发预算强制执行。
status: partial
status_detail: "core-tests/net/weft/listener 已在解释器下通过，涵盖 ListenerConfig 构建器、ConnectionLimiter RAII 析构释放与 PerIpLimiter 上限控制；完整的原生套接字服务与优雅关闭需要单独验证。"
locale: "zh"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/zh/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

监听器负责管理 bind / accept 生命周期。每个连接的行为都可以通过 `ConnectionRunner` 协议进行插拔，因此同一个接收循环无需任何重复代码即可驱动纯 TCP（`Server<H>.serve()`）、TLS 终结（`Server<H>.serve_tls(tls)`，通过 `TlsHttp1Runner<H>`）以及先验知识 HTTP/2 明文（`Server<H>.serve_h2c(limits)`，通过 `Http2cRunner<H>`）变体。

源码：`core/net/weft/listener.vr`。

## 快速开始 {#quick-start}

配置一个带有优雅排空时间、`SO_REUSEPORT` 与单 IP 并发限制的 `ListenerConfig`：

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## API 摘要 {#api-summary}

| 符号 | 职责 | 关键行为 |
|---|---|---|
| `ListenerConfig` | 接收循环与排空配置 | `default()` 设置 10,000 最大连接数、30 s 排空宽限期与单 IP 100 上限；提供构建器 `with_drain_grace_ms`、`with_reuseport`、`with_per_ip_max`、`with_io_uring_strategy`。 |
| `ConnectionRunner` | 可插拔的单连接协议 | `run(&self, stream, peer)` 驱动已接收的连接；`refuse_overloaded(&self, stream)` 在预算耗尽时拒绝连接。 |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | 内置协议运行器 | 明文 HTTP/1.1（过载时派生带 1 s 时限的 `503` 写入任务）、TLS 终结 HTTP/1.1，以及先验知识 h2c 脚手架（当前返回 `501 Not Implemented`）。 |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | 并发预算原语 | 带 drop 时 RAII 释放语义的全局与单 IP 活跃连接计数器。 |

:::caution{title="监听器与关闭覆盖范围"}

针对性解释器与原生控制测试通过 `Shared<AtomicBool>` 和 `Shared<AtomicInt>` 保留存储的值。这些原子检查并不代表完整的监听器、取消或关闭生命周期已得到验证。

解释器 HTTP 控制测试涵盖了二进制响应、请求头截止时间以及读取前的取消。互斥锁守卫生命周期（mutex guard lifetime）尚不完整，且原生取消传播与端到端服务仍需单独验证。请将下方 API 视为受上述限制约束的契约；参见[异步后端覆盖范围](/zh/docs/stdlib/async#backend-coverage)与[守卫生命周期](/zh/docs/language/async-concurrency#mutex-rwlock)。
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` 使用 10,000 的连接上限、默认 HTTP/1 连接设置、30 秒排空宽限期以及单 IP 100 的上限。`max_connections()` 读取已配置的连接上限。

在 `WeftApp` 上，`with_max_connections(n)`、`with_connection_config(cfg)` 和 `with_listener_config(cfg)` 用于配置连接预算与单连接设置（`listener_config()` 借用生成的配置）。在 `ListenerConfig` 上，`with_drain_grace_ms`、`with_reuseport`、`with_per_ip_max` 和 `with_io_uring_strategy` 分别用于配置优雅关闭、端口共享、每对端上限与 Linux 接收策略选择。

## `ConnectionRunner` — 可插拔的单连接策略 {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// 驱动一个已接收的连接直至完成。拥有该流的所有权。
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// 因监听器级预算耗尽而拒绝连接。在接收循环内部
    /// 同步调用；运行在接收任务上，而非派生任务上。
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

实现者决定：

- 是否将套接字包装在 TLS 或其他传输层中，
- 使用哪种协议通信（HTTP/1.1、通过 ALPN 协商的 HTTP/2、WebSocket），
- 对因过载而被拒绝的客户端返回什么响应。

标准库随附两个 HTTP/1.1 实现者：

- `PlainHttp1Runner<H>` — 明文 HTTP/1.1，以极简的 `503 Service Unavailable` 拒绝过载连接。
- `TlsHttp1Runner<H>` — 在 HTTP/1.1 之前将流包装为 TLS，静默丢弃过载套接字（无法使用明文响应）。

此外还有用于先验知识 HTTP/2 明文连接的 `Http2cRunner<H>`（直接读取 24 字节的 HTTP/2 客户端前言；当前为仅回复 `501 Not Implemented` 而不分发至 `app` 的脚手架）。

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` 实现了 `ConnectionRunner`、`Clone`，以及（当 `H: Send + Sync` 时）`Send` 和 `Sync`。`run` 调用 `core.net.weft.connection` 中的 `serve_http1`。`refuse_overloaded` 会派生一个带有 1,000 ms 超时的分离任务（detached task），以写入固定的 `503 Service Unavailable` 响应，从而避免阻塞新的接收操作。

## `accept_loop` — 每个 Weft 服务器变体的共享核心 {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

对运行器采用泛型——通过单态化实现零成本多态，热路径上不存在装箱的协议对象。循环步骤如下：

1. 检查取消令牌；若已取消则退出循环。
2. 检查 `draining` 标志；若已请求排空则退出循环。
3. 调用 `listener.accept_cancellable(&token)`。若发生非取消类错误（如 `EMFILE` 等），则休眠 10 ms 后重试。
4. 成功后，接收循环在自身的映射中查找对端并获取一个单对端槽位，再获取一个全局连接槽位。被拒绝的连接交由 `runner.refuse_overloaded` 处理。
5. 连接任务收到其票据（ticket）以及共享该处理器的运行器。丢弃票据会释放计数。对端映射保留在接收循环中。

循环退出后进入排空阶段：等待可用连接完成，最长等待 `drain_grace_ms`（基于轮询，50 ms 间隔）。

## `Server<H>` — 纯 TCP HTTP/1.1 服务器 {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// 绑定一个 TCP 监听器并用给定处理器包装它。
    /// 遵守 config.reuseport。
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// 优雅排空：停止接收新连接，并通知
    /// keep-alive 连接在下次响应时标记 `Connection: close`。
    public fn begin_drain(&self)

    /// 完全关闭：排空并取消令牌。正在运行的处理器
    /// 将在下一个 await 点看到取消信号。
    public fn shutdown(&self)

    /// 持续运行纯 HTTP/1.1 直到令牌触发或监听器完成排空。
    public async fn serve(self) -> Result<(), Text>

    /// 使用 `TlsHttp1Runner<H>` 运行 TLS 终结的 HTTP/1.1。
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// 使用 `Http2cRunner<H>` 运行先验知识 HTTP/2 明文。
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## WebSocket 连接 {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` 获取单个处理器的所有权。每个已接收的连接都会将其自身的 `WsSession` 传递给该处理器的 `on_connect` 方法。因此，存储在处理器中的计数器可以观测到该服务器服务的每一个会话。处理器类型必须实现 `WsHandler`、`Send` 和 `Sync` 并满足 `'static`。它可以持有未实现 `Clone` 的状态。

## 两阶段关闭 {#two-phase-shutdown}

阶段 1 — `begin_drain()`：

- `draining` 标志翻转为 `true`。
- 接收循环在每次迭代顶部检查该标志并退出。
- 现有的 keep-alive 连接在下一条 HTTP/1.1 消息上检测到该标志，并在响应上标记 `Connection: close`，使客户端在完成一轮往返后干净断开。

阶段 2 — `shutdown()`：

- 调用 `begin_drain()`。
- 取消取消令牌。
- 已经在运行的连接任务会通过克隆的监听器令牌在下一个可感知取消的 `.await` 点观测到取消信号。
- 轮询等待至多 `drain_grace_ms`（间隔 50 ms）后，即使分离的连接任务尚未退出，`accept_loop` 也会返回 `Result.Ok(())`。

这两个阶段为运维人员提供了选择：软排空（不接收新连接，完成现有请求）与硬停止（在宽限期后取消所有任务）。

## `SO_REUSEPORT` 蓝绿切换 {#soreuseport-blue-green-handoff}

当通过 `.with_reuseport(true)` 配置时（`ListenerConfig.reuseport` 为私有字段），`ListenerConfig.bind_listener` 会通过 `TcpListener.bind_reuseport` 进行绑定，允许多个进程绑定同一个端口。切换模式如下：

1. 新进程以 `reuseport: true` 启动。新旧两个进程同时接收连接。
2. 新进程宣告就绪，旧进程开始排空。
3. 旧进程排空所有现有连接后退出。
4. 新进程此时接管该端口。

零连接丢失，无监听器空窗期。

对于 QUIC / UDP，类似模式使用 eBPF 连接 ID 路由器，使现有 QUIC 连接继续落到旧进程上，而新连接导向新进程。QUIC 的这一 eBPF 连接 ID 路由支持尚未实现。

## 取消传播 {#cancellation-propagation}

连接的生命周期受以下因素约束：

- 监听器级取消令牌（`shutdown()`），
- 由 `serve_http1` 内部的 `read_until` 强制执行的单连接 `ConnectionConfig.idle_deadline_ms`，
- 单请求 `TimeoutLayer.ms(N)`，
- 协议级错误（RST、GOAWAY）。

监听器的令牌会被克隆到每个派生的连接任务中。当监听器级令牌被取消时，每个可用连接都会在下一个 `.await` 上看到它——`read_cancellable`、`write_cancellable`、通道接收、定时器等待——全部都会检查该令牌。这些是预期的传播边界；完整的原生关闭与清理正确性仍受上述覆盖范围限制的约束。

## 已知限制 {#known-limitations}

- 针对性的原子操作与解释器 HTTP 控制测试并不构成对完整原生服务或关闭正确性的证明（参见上文警告）。
- Linux 上的 `io_uring` multi-shot accept、注册固定缓冲区与零拷贝发送需要额外的内核内建原语（intrinsics）。
- 尚未实现用于零丢包蓝绿 UDP/QUIC 重启的 eBPF 连接 ID 路由。

## 相关文档 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1 流水线](./connection)
- [WeftApp](./overview)
