---
sidebar_position: 8
title: "连接 —— HTTP/1.1 流水线"
description: "单连接 HTTP/1.1 保活循环，支持分块输入解码、阶段截止时间、载荷大小上限、感知排空的连接关闭协商以及每次读取时的取消检查。"
status: partial
status_detail: "core-tests/net/weft/connection 已在解释器下通过，涵盖 ConnectionConfig 默认值/克隆以及 ConnError 变体；端到端 HTTP/1.1 服务与原生 AOT 对等性需要单独验证。"
locale: "zh"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/zh/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

单连接 HTTP/1.1 流水线。一个派生任务驱动单个 `WeftTransport` 流（纯 TCP、TLS 封装的 TCP 或自定义传输）在请求持续到达期间运行保活（keep-alive）循环，并在客户端关闭连接、监听器排空、截止时间到期或取消令牌触发时退出。

源码：`core/net/weft/connection.vr`。

## 快速开始 {#quick-start}

使用标准限制与阶段截止时间创建一个单连接 HTTP/1.1 配置：

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## API 摘要 {#api-summary}

| 符号 | 职责 | 关键行为 |
|---|---|---|
| `ConnectionConfig` | 单连接限制与截止时间 | `default()` 设置 1 MiB 最大请求、16 KiB 读缓冲区、开启保活以及 5 s 请求头 / 30 s 请求体 / 60 s 空闲截止时间；`with_pool` 与 `with_arena_pool` 可选择使用池化内存块/arena。 |
| `serve_http1<T, S>(...)` | HTTP/1.1 保活流水线循环 | 在每轮迭代检查 `CancellationToken` 与监听器 `draining` 标志、强制执行各阶段截止时间、打上 `x-weft-submitted-at` 时间戳并调用 `Handler`。 |
| `ConnError` | 类型化连接失败 ADT | 区分 `Cancelled`、`ReadTimeout`（`408`）、`TooLarge`（`413`）、畸形线协议语法（`Parse`）与传输层 I/O 错误；实现了 `Display`、`Debug`、`PartialEq`、`Eq`。 |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // 默认 1 MiB
    public read_buffer_capacity: Int,       // 默认 16 KiB
    public keep_alive: Bool,                // 默认 true
    public header_deadline_ms: Int,         // 默认 5_000（0 表示禁用）
    public body_deadline_ms: Int,           // 默认 30_000（0 表示禁用）
    public idle_deadline_ms: Int,           // 默认 60_000（0 表示禁用）
    pool: Maybe<Shared<BufferPool>>,        // 私有；默认 Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // 私有；默认 Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` 实现了 `Clone`。应用级别的覆盖配置通过 `WeftApp.with_connection_config(cfg)` 向下传递（`ListenerConfig.connection` 为私有字段，且 `ListenerConfig.with_connection_config` 为 `public(in core.net.weft)`）。启用 `with_pool` 会为每条消息租用一个 `BufferHandle` 槽位并将入站读取镜像至该内存块；启用 `with_arena_pool` 则会为每个请求租用一个 `ArenaLease`，其 arena 在丢弃时自动重置。

## `serve_http1` —— 流水线入口点 {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

运行器在连接持续期间持有该处理器。HTTP/1.1 循环在每次请求中借用该处理器。

行为：

1. 在每次循环迭代顶部进行**令牌检查**。如果已取消，则返回 `Result.Err(ConnError.Cancelled)`。
2. **排空检查** —— 如果设置了监听器级别的 `draining` 标志，则会为下一条消息禁用保活（keep-alive），使响应被标记为 `Connection: close`，并在写出响应后退出循环。
3. **读取请求** —— 通过 `read_until` 按活动的阶段截止时间累积字节（首个请求使用 `header_deadline_ms`；后续保活请求在收到首字节前使用 `idle_deadline_ms`，收到首字节后切换为 `header_deadline_ms`），并馈入 `HttpParser` 以获取 `ParseProgress.Done { consumed, body_len, body_start }` 或 `ParseProgress.Error`（请求头解析错误直接返回 `ConnError.Parse(e)`，不会写出 `400` 响应）。超出 `max_request_size` 返回 `413`（`ConnError.TooLarge`）；截止时间到期返回 `408`（`ConnError.ReadTimeout`）。
4. **驻留时间打标** —— 记录 `x-weft-submitted-at`（毫秒），以便下游的 CoDel 准入层计算排队时间。客户端提供的任何同名值都会被保留为 `x-weft-submitted-at-client`，以检测注入尝试。
5. **读取请求体** —— 在 `body_deadline_ms` 约束下按 `content-length` 或分块编码读取。硬性上限为 `max_request_size`。超大请求体返回 `413`（`ConnError.TooLarge`），畸形分块返回 `400`（`ConnError.Parse`），请求体超时返回 `408`（`ConnError.ReadTimeout`）。
6. **分发** —— 在 `try ... recover` panic 围栏内分发至 `app.handle(request)`。处理器错误通过 `IntoResponse` 渲染；处理器 panic 会生成通用的 `500 Internal Server Error` 并附带 `Connection: close`，且不会回显 panic 载荷。
7. **标记** —— 根据 HTTP 版本、请求的 `Connection` 头、服务器配置、panic 恢复状态以及排空状态，在响应上标记 `Connection: keep-alive` 或 `Connection: close`。
8. **写入响应** —— 将响应帧序列化为 `List<Byte>` 并通过 `stream.write_frame(out).await` 发送。I/O 错误返回 `Result.Err(ConnError.IoFailed(e))`。
9. **继续循环或返回** —— 内部保活决策要么继续处理下一个请求，要么以 `Result.Ok(())` 干净退出。

## `ConnError` —— 类型化的连接循环错误 {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // 类型化错误，而非 Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // 慢速攻击（slowloris）防护
    | HandlerError(WeftError);
```

`ConnError` 实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`。这些变体永远不会以线缆字节形式发送给客户端 —— 它们是用于日志记录和指标统计的内部错误分类。当该错误浮现时，线缆响应要么已经写出，要么已无法写出。

## 驻留时间打标 {#sojourn-time-stamping}

该标记是连接开始读取请求时捕获的毫秒级时间戳。`CoDelLayer`（`core.net.weft.backpressure`）读取 `x-weft-submitted-at` 并计算 `now - stamp` 作为请求的驻留时间。当在滑动的 `interval_ms` 窗口（默认 `100` ms）内观察到的最小驻留时间超过 `target_ms`（默认 `5` ms）时，CoDel 会进入丢弃模式，并以 `WeftError.Overloaded` 拒绝超额请求。

该标记也便于链路追踪：从 accept 到处理器开始执行的耗时让你无需在中间每一层埋点即可获知队列深度。

## 分块传输编码 {#chunked-transfer-encoding}

输入分块解码通过来自 `core.net.http_parser` 的 `ChunkedDecoder` 完成。向解码器馈入累积的缓冲区切片后，它会输出 `ChunkProgress` 变体：

- `ChunkOutput { consumed, data_start, data_len }`，对应每个分块的载荷（连接会将 `data_len` 字节追加到请求体输出缓冲区）；
- `ChunkEnd { consumed }`，出现在零长度块及尾部（trailer）终止符之后。该计数包含最后的空行。
- `ChunkNeedMore`，当需要更多字节时返回（连接从流中读取更多数据并重新馈入）；
- `ChunkErr(error)`，发生协议违规时返回 —— 连接写出 400 响应并返回 `ConnError.Parse(error)`。

已解码请求体总大小的硬性上限为 `max_request_size`。恶意或有缺陷的客户端无法通过无限流式发送分块来耗尽内存。

服务端响应采用固定 `content-length` 成帧方式；分块响应流式传输不可用。

## 保活决策 {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

规则：

- 如果服务器配置禁用了 keep-alive 或监听器正在排空，则返回 `false`。
- 对于 HTTP/1.1：保持保活，**除非**客户端发送了 `Connection: close`。
- 对于 HTTP/1.0：**仅当**客户端发送了 `Connection: keep-alive` 时才保持保活。
- 对于其他版本：不启用 keep-alive（HTTP/2 / HTTP/3 使用各自的多路复用机制；不应到达此路径）。

比较是在借用值上执行的 ASCII 快速 `eq_ignore_case` —— 每次请求都不会产生新的 `Text` 分配。

## 取消传播 {#cancellation-propagation}

每次请求头和请求体读取都会使用带有连接 `CancellationToken` 及活动阶段截止时间的 `read_until`。流程如下：

1. `accept_loop` 将监听器级别的令牌克隆到派生出的任务中。
2. `serve_http1` 在每次循环迭代顶部检查 `token.is_cancelled()`。
3. 在 `read_until` 内部，每次轮询都会在调用 `poll_transport_read` 之前检查 `token.throw_if_cancelled()` 与阶段截止时间。
4. 当通过 `provide CancellationToken = ...` 传播时，处理器的 `await` 点也能观测到同一令牌。

当请求关闭时，每个处于空闲或读取状态的连接都会在下一次轮询时或在 `idle_deadline_ms` / `header_deadline_ms` 内观测到取消信号，而正在进行的 `write_frame` 会完成其响应传输，除非传输发生故障或被半关闭。

## 已知限制 {#known-limitations}

- 服务端响应采用固定 `Content-Length` 成帧；`serve_http1` 中尚未实现分块响应流式传输。
- 不支持 HTTP/1.1 请求管线化（即在同一个 TCP 流上同时存在多个在途请求）。
- HTTP 协议升级（如 WebSocket）由独立的 `WsServer` 处理，而非从 `serve_http1` 原地升级。

## 相关文档 {#related-documentation}

- [监听器](/zh/docs/stdlib/net/weft/listener)
- [传输层](/zh/docs/stdlib/net/weft/transport)
- [TLS](/zh/docs/stdlib/net/tls/)
