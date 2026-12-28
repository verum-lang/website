---
sidebar_position: 5
title: 构建一个经验证的 HTTP/3 服务
description: 端到端实战指南——基于纯 Verum 的 Weft 与 HTTP/3 协议栈完成 TLS 1.3 证书配置、QUIC 服务器绑定、请求处理、流式传输与可观测性。
locale: "zh"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/zh/docs/tutorials/h3-service"
---

# 构建一个经验证的 HTTP/3 服务 {#build-a-verified-http-3-service}

:::note{title="传输覆盖范围"}
服务器在其 UDP 套接字上接受加密的 QUIC 流。信任该证书的客户端可以协商 `h3`、发送多个请求，并在每个请求流上接收响应。
:::

**预计用时：75 分钟。前置要求：[Hello, World](/zh/docs/getting-started/hello-world)、
[HTTP/3 服务器配方](/zh/docs/cookbook/h3-server)、[精化类型模式](/zh/docs/cookbook/refinements)。**

我们将构建 `tickr`——一个紧凑的 HTTP/3 服务，提供健康检查与 Prometheus 指标端点，以及一个经过校验的订阅端点。在此过程中我们将：

- 生成自签名 Ed25519 TLS 1.3 证书并配置 `ServerOptions`。
- 绑定 `H3Server`，并基于 `H3Request` 与 `H3Response` 实现 `H3Handler`。
- 使用精化类型对订阅主题建模（而非普通字符串）。
- 使用 `H3StreamingResponse`、`H3StreamWriter` 与 `H3DataSink` 实现流式响应体。
- 使用 `WeftMetricsRegistry` 和 `MetricsLayer` 暴露 Prometheus 指标，并通过 `WeftH3Server` 将 Weft 应用桥接到 HTTP/3。

整个协议栈均为纯 Verum 实现——不依赖任何外部 TLS 或 QUIC 库。线缆上的每一个字节都会经过 `core.net.tls13.handshake`、`core.net.quic.frame` 和 `core.net.h3.qpack`，并由 V1–V10 验证定理提供保障。

## 快速开始 {#quick-start}

在接入 TLS 与 UDP 套接字之前，先离线演练 `tickr` 的纯 HTTP/3 路由处理器以及经过精化的 `TopicName` 领域类型：

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

## 1. 创建脚手架 {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`：

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

`core` 标准库已内置于工具链中（`verum new` 默认还会在 `[dependencies]` 下写入 `stdlib = "0.1"` 以固定清单版本，但 `core.*` 模块无需额外添加依赖即可自动解析）。

## 2. 自签名证书 {#2-self-signed-certificate}

生成使用 Ed25519 签名的 TLS 1.3 证书与私钥——这是 Verum 的 TLS 1.3 握手（`core.net.tls13`）默认优先选用的签名算法：

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

该命令会创建 `tls/cert.pem`（单证书链）和 `tls/key.pem`（Ed25519 私钥）。可用 `openssl x509 -in tls/cert.pem -noout -text` 验证——签名算法显示为 `ED25519`，且两个 SAN 均已列出。在生产环境中，请配置由 CA 签发的证书（例如通过外部 ACME 客户端），并使用 `core.security.x509.credential.Certificate.from_pem_chain` 加载 PEM 证书链。

## 3. 领域类型 {#3-domain-types}

订阅通过主题名称寻址。主题必须是长度为 1 到 64 字节的小写 ASCII 标识——将其建模为精化类型，使非法字符串在边界处即被拒绝：

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

一旦构造出 `TopicName`，下游处理器就无需再重复校验——精化约束随类型一并传递。

## 4. 服务器脚手架 {#4-server-scaffold}

使用叶子证书在前的 DER 证书链（通过 `Certificate.from_pem_chain` 加载并以 `.der_bytes()` 转换）以及用于对 TLS 1.3 握手摘要签名的 `Heap<dyn CertSigner>` 构建 `ServerOptions`。传入这些选项后，`H3Server.bind` 会打开 UDP 套接字：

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

## 5. 请求处理 {#5-request-handling}

同步回调 `fn(H3Request) -> H3Response` 可直接传给 `server.run`。对于异步处理器，请实现 `H3Handler.serve` 并将 `Heap<dyn H3Handler>` 传给 `server.run_with`。

`H3Request` 将字段保持为私有，通过 `req.into_parts()` 转移所有权（或通过 `req.body_bytes()` 借用载荷）。`H3Response` 暴露了 `H3Response.ok(body: List<Byte>)`、`H3Response.status(code: UInt16)` 以及可链式调用的 `.with_header(name: Text, value: Text)`：

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. 流式响应 {#6-streaming-responses}

:::caution{title="缓冲式 H3Handler.serve 与流式 H3StreamingResponse"}
`H3Handler.serve` 返回缓冲式的 `H3Response`，其完整响应体以 `List<Byte>` 持有。长生命周期或分块响应体（例如 Server-Sent Events 或大文件下载）应使用来自 `core.net.h3.streaming` 的 `H3StreamingResponse`、`H3StreamWriter` 与 `H3DataSink`。该模块还提供了 `BytesWriter`（包装拥有所有权的 `List<Byte>`）和 `CallbackWriter`（从 `fn() -> Maybe<List<Byte>> + Send` 回调中拉取数据块）。
:::

实现 `H3StreamWriter` 以将 SSE 事件写入带流控背压的 `H3DataSink`：

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. 背压 {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` 返回一个共享同一字节窗口的写入器（`H3DataSink`）和传输句柄（`H3DataDrain`）。写入器可通过 `write` 接收借用切片、通过 `write_text` 接收 UTF-8 文本，或通过 `write_chunk` 接收拥有所有权的字节列表。当输入超出可用信用额度时，写入器会先将前缀入队并等待额外信用额度。

传输层调用 `take_pending()` 按序取出排队的字节。在将其写入 QUIC 流之后，通过 `acknowledge(count)` 归还信用额度。取消 drain 或其 `CancellationToken` 会使正在等待的写入器返回 `Result.Err(H3Error.StreamCancelled)`。

Weft HTTP/3 适配器在发送流式响应时即使用这一窗口，并在写入器返回 `Result.Ok(())` 后发送尾部字段（trailers）并关闭流。

## 8. 可观测性与 Weft 集成 {#8-observability-and-weft-integration}

指标通过 `core.net.weft.metrics` 收集：`WeftMetricsRegistry` 跟踪具名计数器（`counter`）和毫秒级延迟直方图（`histogram`），通过 `render_prometheus()` 渲染 Prometheus 文本暴露格式，并通过 `counter_snapshot()` 与 `histogram_snapshot()` 提供确定性快照。

当通过 HTTP/3 暴露 Weft `Handler` 或 `Router` 时，使用 `MetricsLayer` 包装并挂载到 `WeftH3Server`（`core.net.weft.h3`）上：

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

线缆级追踪会通过 `core.tracing` 扇出——QUIC 数据包处理、TLS 握手报文交换以及 QPACK 表更新都会自动发出 span，无需在处理器代码中额外插桩。

## 9. 测试服务 {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# 在另一个终端中——使用支持 HTTP/3 的 curl。
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

`--http3-only` 标志强制走 QUIC + HTTP/3 路径。线缆上的每个字节均经过 Verum 的纯 Verum TLS 1.3、QUIC 和 QPACK 模块处理，这些模块符合 RFC 9001 附录 A 测试向量，可与标准 HTTP/3 客户端互操作。

## 10. 哪些已验证，哪些尚未验证 {#10-what-s-verified-what-isn-t}

具备定理覆盖的协议不变量：

| 定理 | 证明内容 |
|------|----------|
| V1 | 对于不同标签，`derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` |
| V2 | KeyUpdate 代际计数器单调递增，对端差值 ≤ 1 |
| V3 | `AckRanges.insert(pn)` 保持不重叠且降序 |
| V4 | PN 空间始终满足 `next_pn > largest_acked` |
| V5 | NewReno 满足 `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` 不变式 |
| V6 | 活跃 CID 数量 ≤ `active_connection_id_limit` |
| V7 | 抗放大预算 ≤ 已接收字节数的 3 倍 |
| V8 | 每个方向的 AEAD 记录 `seq` 严格单调递增 |
| V9 | 传输参数边界（RFC 9000 §18.2） |
| V10 | X.509 链验证：非空且签名边完整 |

作为应用作者，仍需由你负责的部分：

- 主题与载荷的 schema 校验（精化类型能提供帮助，具体谓词由你定义）。
- 授权控制（从 `core.context.standard` 注入 `using [Auth]`，或在处理器/中间件中强制执行访问检查）。
- 如需持久化订阅状态时的存储语义。

## 另请参阅 {#see-also}

- [HTTP/3 服务器实战手册](/zh/docs/cookbook/h3-server) — 本示例的精简版本。
- [QUIC 数据包](/zh/docs/stdlib/net/quic/packets) — 每个发出字节都遵循的线缆格式。
- [TLS 1.3 握手](/zh/docs/stdlib/net/tls/handshake) — 首次报文交换期间运行的内容。
- [验证 → 精化反射](/zh/docs/verification/refinement-reflection)
  — 上述定理是如何被检查的。
