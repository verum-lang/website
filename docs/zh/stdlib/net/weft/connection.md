---
sidebar_position: 8
title: "连接 —— HTTP/1.1 流水线"
description: "单连接 HTTP/1.1 保活循环，支持分块传输编码、载荷大小上限、感知排空的连接关闭协商以及贯穿每次读取的取消传播。"
locale: "zh"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "14d8be6c8f9b0bba"
slug: "/zh/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

单连接 HTTP/1.1 流水线。一个派生任务驱动单个 TCP / TLS / vsock / UDS 流在保活（keep-alive）循环中运行，直到客户端关闭连接、监听器排空或取消令牌触发。

源码：`core/net/weft/connection.vr`。

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    max_request_size: Int,           // 默认 1 MiB
    read_buffer_capacity: Int,       // 默认 16 KiB
    keep_alive: Bool,                // 默认 true
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
        }
    }
}
```

监听器级别的覆盖配置通过 `ListenerConfig.connection` 向下传递。

## `serve_http1` —— 流水线入口点 {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    config: ConnectionConfig,
) -> Result<(), ConnError>;
```

运行器在连接持续期间持有该处理器。HTTP/1.1 循环在每次请求中借用该处理器。

行为：

1. 在每次循环迭代顶部进行**令牌检查**。如果已取消，则返回 `Err(Cancelled)`。
2. **排空检查** —— 如果设置了监听器级别的 `draining` 标志，则即将发出的响应会被标记为 `Connection: close`，并在消息发送后退出循环。
3. **读取请求** —— 累积字节，直到解析器声明 `Done { consumed, body_len, body_start }` 或 `Error`。
4. **驻留时间打标** —— 记录 `x-weft-submitted-at`（毫秒），以便下游的 CoDel 准入层计算排队时间。客户端提供的任何同名值都会被保留为 `x-weft-submitted-at-client`，以检测注入尝试。
5. **读取请求体** —— 基于 `content-length` 或分块编码。硬性上限为 `max_request_size`。截断时返回 413。
6. **分发**至 `app.handle(request)`。返回成功响应或经 `IntoResponse` 渲染的错误。
7. 根据 HTTP 版本、请求的 `Connection` 头、服务器配置以及排空状态，在响应上**标记** `Connection: keep-alive` 或 `Connection: close`。
8. **写入响应** —— 容忍部分写入；持续重试直到缓冲区完全排空。I/O 错误返回 `Err(Io)`。
9. **继续循环或返回** —— `KeepAlive.Continue` 保持连接；`KeepAlive.Close` 退出。

## `ConnError` —— 类型化的连接循环错误 {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // 类型化错误，而非 Text
    | Parse(ParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // 慢速攻击（slowloris）防护
    | HandlerError(WeftError);
```

这些错误永远不会以线缆字节形式发送给客户端 —— 它们是用于日志记录和指标统计的内部错误分类。当该错误浮现时，线缆响应要么已经写出，要么已无法写出。

## 驻留时间打标 {#sojourn-time-stamping}

该标记是监听器开始读取请求那一刻捕获的毫秒级时间戳。CoDel 层读取该值并计算 `now - stamp` 以获得排队时间。如果 p95 驻留时间连续 5 秒超过 `target`（默认 100 ms），该层便会收窄并发上限 —— 即应用层 FQ-CoDel。

该标记也便于链路追踪：从 accept 到处理器开始执行的耗时让你无需在中间每一层埋点即可获知队列深度。

## 分块传输编码 {#chunked-transfer-encoding}

输入分块解码通过来自 `core.net.http_parser` 的 `ChunkedDecoder` 完成。向解码器馈入累积的缓冲区切片后，它会输出：

- `ChunkOutput { consumed, data_start, data_len }`，对应每个分块的载荷（连接会将 `data_len` 字节追加到请求体输出缓冲区）；
- `ChunkEnd { consumed }`，出现在零长度块及尾部（trailer）终止符之后。该计数包含最后的空行。
- `ChunkNeedMore`，当需要更多字节时返回（连接从流中读取更多数据并重新馈入）；
- `ChunkErr(error)`，发生协议违规时返回 —— 连接写出 400 响应并返回该错误。

已解码请求体总大小的硬性上限为 `max_request_size`。恶意或有缺陷的客户端无法通过无限流式发送分块来耗尽内存。

输出分块（服务端响应流式传输）目前为固定 `content-length` 流程；分块输出是第 2 阶段的后续工作。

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

每次 `read_cancellable` 和 `write_response` 都会检查取消令牌。流程如下：

1. `accept_loop` 将监听器级别的令牌克隆到派生出的任务中。
2. `serve_http1` 在每次循环迭代顶部轮询该令牌。
3. 在 `read_cancellable` 内部，运行时注册一个取消处理器，用于取消可用的内核 `recv` 系统调用。
4. 处理器的 `await` 点也可以通过 `provide CancellationToken = ...` 看到同一传播的令牌。

结果：当请求关闭时，每个可用连接都会在 `idle_timeout` 内于下一次读取时感知到取消；若正在写入则会更快感知。不存在慢客户端能够将连接拖延至关闭之后仍保持存活的最后期限漏洞。

## 状态 {#status}

- **实现**：已完成（keep-alive、分块输入、感知排空、413 强制限制、全链路取消传播）。
- **一致性**：已由 `hello_world`、`slow_loris_pool_exhaustion` 和 `graceful_shutdown` 测试覆盖。
- **阶段**：第 1 + 2 阶段已关闭。
- **当前版本范围之外**：分块输出（服务端流式传输）、HTTP/1.1 管线化（单个连接上同时存在多个在途请求）、HTTP 升级带外机制（例如 WebSocket 升级由独立的 `WsRunner` 处理）。

## 相关文档 {#related-documentation}

- [监听器](./listener)
- [传输层](./transport)
- [TLS](../tls/)
