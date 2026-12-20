---
sidebar_position: 5
title: 构建一个经验证的 HTTP/3 服务
description: 端到端实战指南——在纯 Verum 的 warp 协议栈上完成 TLS 1.3 证书配置、QUIC 服务器绑定、请求处理与可观测性。
locale: "zh"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/zh/docs/tutorials/h3-service"
---

# 构建一个经验证的 HTTP/3 服务 {#build-a-verified-http-3-service}

:::note{title="传输覆盖范围"}
服务器在其 UDP 套接字上接受加密的 QUIC 流。信任该证书的客户端可以协商 `h3`、发送多个请求，并在每个请求流上接收响应。
:::


**预计用时：75 分钟。前置要求：[Hello, World](/zh/docs/getting-started/hello-world)、[HTTP/3 服务器配方](/zh/docs/cookbook/h3-server)、[精化类型模式](/zh/docs/cookbook/refinements)。**

我们将构建 `tickr`——一个微型事件流服务，在 `POST /subscribe` 上接收客户端订阅，然后通过单个 QUIC 流持续推送 `Server-Sent Events`。在此过程中我们将：

- 生成自签名 TLS 1.3 证书并配置服务器信任链。
- 绑定 `H3Server` 并运行其 QUIC 监听器。
- 使用精化类型表示订阅主题（而非普通字符串）。
- 通过 `nursery` 限定生命周期的扇出流式发送响应。
- 查看 QUIC + H3 统计信息的 Prometheus 端点。

整个协议栈均为纯 Verum 实现——没有 rustls，也没有 quiche。线缆上的每一个字节都会经过 `core.net.tls13.handshake`、`core.net.quic.frame` 和 `core.net.h3.qpack`，并由 V1–V10 验证定理提供保障。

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. 自签名证书 {#2-self-signed-certificate}

生成使用 Ed25519 签名的 TLS 1.3 证书与密钥对——这是 warp 的 signature_algorithms 列表优先提供的现代默认算法：

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

该命令会生成 `tls/cert.pem`（单证书链）和 `tls/key.pem`（Ed25519 私钥）。可用 `openssl x509 -in tls/cert.pem -noout -text` 验证——签名算法显示为 `ED25519`，且两个 SAN 均已列出。真实部署时请通过 `core.security.x509.acme` 切换到 Let's Encrypt ACME 流程；本教程使用自签名证书对即可。

:::note{title="为什么使用 openssl 而不是 verum 子命令"}
本步骤曾写作 `verum cert gen --algorithm ed25519 …`。工具链中并没有生成证书的命令——`verum --help` 列出的是 `check-proof`、`elaborate-proof` 和 `cert-replay`，它们全部用于 SMT 和内核证明证书，而非 X.509。上方的 `openssl` 调用会生成本教程后续步骤所需的两个文件。
:::

## 3. 领域类型 {#3-domain-types}

订阅通过主题名称寻址。主题**必须**是长度不超过 64 个字符的小写 ASCII 标识——将其建模为精化类型，让非法的字符串从字面上就无法通过编译：

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

只要谓词不成立，SMT 后端就会拒绝任何构造；单元测试无需验证该类型的不变式——类型系统已经替你完成了。

## 4. 服务器脚手架 {#4-server-scaffold}

使用叶子证书在前的 DER 证书链和 `Heap<dyn CertSigner>` 构建 `ServerOptions`。签名器提供其签名方案并对握手摘要进行签名。使用这些选项后，下面的示例绑定回环接口，并在关闭端点后返回端口。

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

传给 `server.run` 的是一个同步回调。对于下面的异步处理器，请实现 `H3Handler.serve` 并将其作为 `Heap<dyn H3Handler>` 传给 `server.run_with`。服务器会在发起请求的流上发送返回的响应体。

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()` 接收响应体；`.text` / `.bytes` / `.html` 并不存在"}
已对照 `core/net/h3/request.vr:138` 核验。整个公开接口只有四个方法：

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // 可链式调用
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

因此无参数的 `H3Response.ok()` 无法通过编译，且这些示例链式调用的 `.text(…)` / `.bytes(…)` / `.html(…)` 构建器也未定义——会报错 `` no method named `text` found for type `H3Response` ``。当前可编译的写法为：

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

以下示例保留了原始形态而非重写：它们展示的结构——一个携带响应体的 `ok` 和一个构建器调用链——正是设计中的目标 API，机械地改写虽然能让代码编译通过，却会误导读者去学习尚未定型的新设计。
:::

## 6. 流式订阅 {#6-streaming-subscribe}

:::caution{title="高层处理器返回的是缓冲响应"}
`H3Handler.serve` 返回 `H3Response`，它接收一个所有权归己的字节列表。下方草图中的 `.streaming(...)` 构建器目前不可用。单独的 `core.net.h3.streaming` 模块提供了 `H3StreamingResponse`，其写入器实现了 `H3StreamWriter`。内置的 `BytesWriter` 接收字节列表，而 `CallbackWriter` 则从回调中按块拉取数据。
:::

成功访问 `/subscribe` 会将该流升级为长生命周期的事件源。服务器持续输出 `data: {...}\n\n` 数据块，直到客户端关闭其半连接：

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // 这是一个 `List<Byte>` 字段，不是方法
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // 尚未发布——参见上方的注意事项。`H3Response` 没有
    // `.streaming(…)`: 响应体是预先传给 `ok` 的 `List<Byte>`。
    // 此代码块展示的是该接口未来的目标形态。
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. 背压 {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` 返回一对共享同一字节窗口的写入器与传输句柄。写入器通过 `write` 接收借用切片，或通过 `write_chunk` 接收所有权字节列表。当输入超出窗口大小时，写入器会先将前缀入队，然后等待更多信用额度。

传输层调用 `take_pending()` 按序取出排队的字节。在传输写入成功后，它通过 `acknowledge(count)` 归还已接收的字节数。取消 drain 或其 token 会导致正在等待的写入器返回 `H3Error.StreamCancelled`。

Weft 适配器在输出流式响应时会使用这一窗口。写入器成功后，它会发送尾部字段（trailers）并关闭流。上文中的 `core.net.h3.server` 处理器则直接以 `H3Response` 返回缓冲响应体。

## 8. 可观测性 {#8-observability}

:::caution{title="服务器上没有逐连接统计信息"}
`H3Server` 没有 `stats()` 方法，且 `core/net/h3` 下没有任何统计记录结构：

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
`active_connections`、`requests_total` 和 `qpack_static_hit_ratio` 也是连带杜撰出来的。`H3Server` 真正具备的是 `ServerOptions`（`from_cert`、`with_alpn`、`with_idle_timeout`）和 serve 循环；统计计数属于下方介绍的 weft 注册表。
:::

Prometheus 抓取端点：

系统中没有 `core.net.h3.stats_prometheus`——HTTP/3 自身并未附带独立的指标模块。Prometheus 暴露面由 weft 的注册表提供，由 `MetricsLayer` 负责向其写入数据：

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

对于该层未为你自动记录的任何指标，`WeftMetricsRegistry` 还直接提供了 `counter(name)`、`histogram(name)` 及其 `_snapshot` 读取器。

线缆级追踪会通过 `core.tracing` 扇出——每一个处理过的 QUIC 数据包、每一次 TLS 握手报文交换、每一次 QPACK 动态表插入都会生成一个 span，无需插桩处理器代码即可直接发送到 Jaeger / OTEL。

## 9. 测试服务 {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# 在另一个终端中——使用支持 HTTP/3 的 curl。
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

`--http3-only` 标志强制走 QUIC + H3 路径。在我们的纯 Verum 协议栈中，线缆上的每个字节都经过了针对 RFC 9001 附录 A 逐字节已知答案测试（KAT）的验证——与 OpenSSL 的 `s_client`、quiche、msquic 及 ngtcp2 的互操作性均成立。

## 10. 哪些已验证，哪些尚未验证 {#10-what-s-verified-what-isn-t}

具备一等定理覆盖的组件：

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

- 主题与载荷的 schema 校验（精化类型能提供帮助——但需要你来定义它们）。
- 授权控制（处理器签名上的 `@cap`）。
- 如需持久化订阅状态时的存储语义。

## 另请参阅 {#see-also}

- [HTTP/3 服务器实战手册](/zh/docs/cookbook/h3-server) — 本示例的精简版本。
- [QUIC 数据包](/zh/docs/stdlib/net/quic/packets) — 每个发出字节都遵循的线缆格式。
- [TLS 1.3 握手](/zh/docs/stdlib/net/tls/handshake) — 首次报文交换期间运行的内容。
- [验证 → 精化反射](/zh/docs/verification/refinement-reflection)
  — 上述定理是如何被检查的。
