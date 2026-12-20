---
title: HTTP/3 服务端
description: 绑定 UDP 端点并通过回调或异步 HTTP/3 处理器提供请求服务。
locale: "zh"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/zh/docs/cookbook/h3-server"
---

# HTTP/3 服务端 {#http-3-server}

## 绑定 UDP 端点 {#bind-a-udp-endpoint}

向 `ServerOptions.from_cert` 提供证书链和拥有所有权的签名器。绑定操作会打开套接字。下面的函数向操作系统申请一个可用的本地端口，并在返回前释放它。

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## 处理请求 {#serve-a-request}

向 `run` 传入一个回调函数以处理完整请求。每个响应都会在其对应的请求流上返回。该回调将请求体转移到状态码为 `200` 的响应中。

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

绑定完成后，在可变的服务端实例上调用 `server.run(echo).await`。分别包含 `left` 和 `right` 的两个并发 POST 请求会在各自对应的流上收到相同的字节。

对于异步处理，请实现 `H3Handler.serve(&self, request: H3Request)` 并向 `run_with` 传入一个拥有所有权的 `Heap<dyn H3Handler>`。服务端会在各个请求任务之间共享该处理器。每个任务拥有自己的请求，nursery 会在响应排队等待发送之前等待这些任务完成。

## 路由器模式 {#router-pattern}

对于非平凡的路由需求，可在 `core.net.weft.router` 之上进行组合：

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="没有中间件层，也没有 CORS 或限流模块"}

`Router` 是真实存在且功能丰富的——提供 `new` / `get` / `post` / `put` / `patch` / `delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request` / `handle`。但它没有提供 `middleware`，`core/net/weft` 中也不存在可供其接收的 `weft.cors` 或 `weft.rate_limit` 模块。`permissive()` 和 `token_bucket(...)` 在任何地方都不存在。

`router.handler()` 同样不存在——`dispatch` 是入口点，目前通过 `nest` 加 `fallback` 来表达组合。请将横切关注点包装在你自己的处理器中，或放进通过 `nest` 嵌套的子路由器中。

`H3Response` 提供 `ok` / `status` / `with_header` / `to_field_list`；它没有 `.text(...)` 响应体构建器，因此处理器需要自行组装响应体。

:::

## 流式响应 {#streaming-responses}

:::warning{title="下方使用的四个构建器均不存在"}

经再次核查，这里的限制与前文相同：
`H3Response` 只有 `ok(body)`、`status(code)`、`with_header(name, value)` 和 `to_field_list()`。从此处直到本页末尾的示例链式调用了 `.streaming(…)`、`.html(…)`、`.bytes(…)`、`.text(…)` 和 `.header(…)` —— 这些方法均未在 `H3Response` 上声明。

其中 `.header` 最具迷惑性：它在 `core/net/http.vr` 的 `Request` 和 `Response` 上确实存在，只是不在这个类型上。某处存在同名方法并不意味着这里也有，因此在此重申页面级警告，而不是假设前文提示已覆盖到此处。

以下章节描述的是该库尚未提供的接口；请将其视为设计意图，而非可直接运行的使用说明。

:::

对于分块响应体——服务器发送事件（SSE）、大文件下载——应使用异步写入器形式：

```verum
// 设计意图，而非可用指令 —— `.header` 与 `.streaming` 未在 `H3Response` 上声明；
// 请参阅上方警告。当前可编译的是 `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`。
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // 尚未发布。`H3Response` 仅有四个方法 —— `ok`、`status`、
        // `with_header`、`to_field_list` —— 且没有 `.streaming(…)`。
        // 响应体是预先交给 `ok` 的 `List<Byte>`，因此并没有可传给闭包的写入器。
        // 下面的代码块展示了流式接口“将会”呈现的形态；它无法通过编译。
        H3Response.ok(List.new())
            .with_header(f"content-type", f"text/event-stream")
            .streaming(|mut writer| async move {
                let mut i: Int = 0;
                while i < 100 {
                    writer.write_all(f"data: tick {i}\n\n".as_bytes()).await?;
                    Delay(Duration.from_secs(1)).await;
                    i = i + 1;
                }
                writer.finish().await
            })
    } else {
        H3Response.status(404_u16)
    }
}).await?;
```

## 服务端推送（RFC 9114 §4.6） {#server-push-rfc-9114-4-6}

`push_emitter` 负责管理客户端的 `MAX_PUSH_ID` 预算，并跟踪未完成的推送承诺：

```verum
// 设计意图，而非可用指令 —— 下方的 `req.try_push` / `req.emit_pushed`
// 方法对并不存在，`H3Response` 上的 `.header` / `.text` / `.html` / `.bytes` 也同样不存在。
// 真实的服务端推送接口名称见内部注释。
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // 承诺一个客户端很可能会接着获取的相关资源。
        // `req.try_push` / `req.emit_pushed` 并不存在。服务端推送
        // 通过 `core.net.h3.push.PushEmitter` 进行 —— 提供 `reserve`、
        // `grant`、`is_cancelled`、`mark_cancelled`、`mark_client_goneaway` ——
        // 其中 `reserve(encoded_headers)` 返回 `Result<PushReservation, PushError>`。
        // 传入的首部需要是已编码（ENCODED）的，因此你需要先构建字段列表。
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // 直接提供文件服务。
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

如果客户端发送了 `MAX_PUSH_ID = 0`（禁用推送），`try_push` 会返回 `None`，服务端将继续处理而不再推送。

## 停止监听器 {#stop-the-listener}

某个任务可以拥有该服务端并等待 `run` 或 `run_with`。取消外层的 nursery 会销毁该任务及其监听器，从而释放 UDP 端口以供再次绑定。空闲且拥有所有权的服务端可以通过 `server.close().await` 显式关闭。

## 可观测性 {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

可通过 `core.net.h3.stats_prometheus.expose` 输出完整的 Prometheus 指标——汇总了 QUIC 传输统计、H3 请求计数器以及 QPACK 表的命中/未命中率。

## 延伸阅读 {#see-also}

- [HTTP/3 帧](/zh/docs/stdlib/net/http3/frames) — 服务端发送的帧格式。
- [服务端推送](/zh/docs/stdlib/net/http3/server-push) — `push_id` 生命周期。
- [QUIC 服务端](/zh/docs/cookbook/quic-server) — 下层的传输层。
- [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) — 中间件栈。
