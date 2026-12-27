---
title: "HTTP/3 客户端"
description: "使用 core.net.http3.Http3Client 通过 QUIC 发送 HTTP/3 请求，并使用 core.net.h3 配置底层 HTTP/3 设置、帧格式与请求。"
locale: "zh"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/zh/docs/cookbook/h3-client"
---

# HTTP/3 客户端 {#http-3-client}

Verum 在两个层级上提供 HTTP/3 客户端工具：

- **`core.net.http3.client.Http3Client`** —— 基于 `QuicConnection` 的端到端纯 Verum HTTP/3 客户端（RFC 9114 + RFC 9204 QPACK），可直接拨号连接在线 QUIC 服务器并交换 HTTP/3 请求与响应。
- **`core.net.h3`** —— 规范的线缆级 HTTP/3 成帧（`core.net.h3.frame`）、`SETTINGS`（`H3Settings`）、`H3Request` / `H3Response`、`H3Connection` 以及内存态的 `core.net.h3.client.H3Client` 外观。

`core.net.http3.error.Http3ErrorCode` 是 `core.net.h3.error.H3ErrorCode` 的直接重导出，帧与 `SETTINGS` 线缆常量位于 `core.net.h3.frame`。

## 快速开始 {#quick-start}

配置 RFC 9114 `H3Settings`，构建一个 `H3Request`，将其编码为 QPACK 头部字段列表，并使用 `parse_request_from_fields` 解析还原：

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## 使用 `Http3Client` 发送端到端 HTTP/3 请求 {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` 建立一条 QUIC 连接（若 `config.alpn` 为空则自动添加 ALPN `"h3"`），打开三条 RFC 9114 §6.2 单向流（携带 `SETTINGS` 的控制流、QPACK 编码器流与 QPACK 解码器流），并返回一个可复用的客户端句柄。

通过 `client.request(method, &path, &headers, body_slice).await?` 发送请求，并使用 `client.close().await?` 干净关闭：

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. GET 请求
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. 携带 JSON 载荷的 POST 请求
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

直接通过 `Http3Response` 的公开字段读取响应内容：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `status` | `StatusCode` | 解码后的 HTTP 状态（`resp.status.code()`、`resp.status.is_success()`）。 |
| `headers` | `List<HeaderField>` | 按线缆顺序排列的响应头部（`h.name()`、`h.value()`）。 |
| `body` | `List<Byte>` | 从 `DATA` 帧重组的完整响应载荷。 |
| `trailers` | `List<HeaderField>` | 在 `DATA` 之后发送的尾部头部（如有）。 |

## 处理 `Http3Error` 与线缆错误码 {#handling-http3error-and-wire-error-codes}

`Http3Client` 操作返回 `Result<T, Http3Error>`（`core.net.http3.error`）。可针对 `Http3Error` 变体进行模式匹配，并将 `Http3ErrorCode` 与 RFC 9114 §8.1 及 RFC 9204 §6 常量进行比较：

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

`Http3Error` 的变体包括 `ConnectionError { code, reason }`、`StreamError { stream_id, code, reason }`、`FrameError(Text)`、`QpackError(Text)`、`ResponseWriter(H3Error)`、`NeedMore` 与 `Closed`。

## 底层 `core.net.h3` 设置、请求与成帧 {#low-level-core-net-h3-settings-requests-and-framing}

当构建自定义 HTTP/3 状态机、测试 QPACK / 帧线缆编解码器或在自定义传输层上驱动 `H3Connection` 时，可直接使用 `core.net.h3`。

### 配置字段区大小上限 {#configure-a-field-section-limit}

向对端通告 32 KiB 的未压缩字段区大小上限。`H3Settings.defaults()` 默认省略该设置项（`field_section_limit()` 返回 `Maybe.None`）。传入 `0_u64` 会通告有限的零字节上限；超过 `QUIC_VARINT_MAX`（2⁶² − 1）的值会返回 `H3Error.SettingOutOfRange`。

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

配置 `core.net.h3.client` 选项结构体时，将返回的设置传给 `ClientOptions.default().with_settings(settings)`。`ClientOptions.default()` 默认使用空信任库（`TrustStore.empty()`）、ALPN `[b"h3"]`、30 秒 `idle_timeout`、10 秒 `connect_timeout` 以及 `verify_hostname: true`；在可用的情况下，可调用 `ClientOptions.with_system_trust()` 加载系统信任锚。

### 构建 `H3Request` 并检视 `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` 用于构建 HTTPS GET 请求。使用 `H3Request.post(authority, path, body)` 传入拥有所有权的 `List<Byte>` 请求体，并可链式调用 `with_header(name, value)` 添加常规头部字段。`to_field_list()` 会先输出四个请求伪头部（`:method`、`:scheme`、`:authority`、`:path`），再按插入顺序输出常规头部。

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

在 `H3Response` 上，`status` 为 `UInt16`，`body` 为 `List<Byte>`，`headers` / `trailers` 为 `List<QpackHeaderField>`。可使用 `H3Response.ok(body)` 或 `H3Response.status(code)` 并配合 `.with_header(name, value)` 构造响应。

### `H3Client` 内存态外观与会话恢复检查 {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client 与 core.net.h3.client.H3Client"}

如需通过 QUIC 发起真实网络请求，请使用上文第一节中的 `core.net.http3.client.Http3Client`。`core.net.h3.client.H3Client` 会解析对端地址并准备一个内存态的 `H3Connection.new_client(opts.settings)`（暴露 `authority()`、`peer_addr()` 和 `selected_alpn()`），但其 QUIC 收发传输钩子尚未接入真实对端字节交换——调用 `send`、`get` 或 `post` 会一直等待至 `opts.idle_timeout` 并返回 `H3ClientError.Timeout`。

:::

`H3Client.connect(url_text, opts).await` 会校验 `https` URL（对其他任意协议方案返回 `H3ClientError.UnsupportedScheme`），并通过 `core.net.dns.resolve_async` 解析对端地址（或直接解析带方括号的 IPv6 字面量）。`H3Client.connect_resumed(url_text, opts, session, early_data).await` 会先根据 `session.early_data_limit()` 检查 `early_data.len()`，超限则返回 `H3ClientError.EarlyDataTooLarge`，随后委托给 `connect`。

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

## 另请参阅 {#see-also}

- [HTTP/3 模块概览](/zh/docs/stdlib/net/http3/) — 错误码与连接状态机。
- [HTTP/3 帧格式](/zh/docs/stdlib/net/http3/frames) — 线缆帧编码与 `SETTINGS` 常量。
- [QPACK](/zh/docs/stdlib/net/http3/qpack) — 请求与响应头部的压缩方式。
- [QUIC 客户端](/zh/docs/cookbook/quic-client) — 底层的 `QuicConnection` 传输层。
- [HTTP/3 服务器](/zh/docs/cookbook/h3-server) — 对应的服务端实现。
