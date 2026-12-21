---
title: "HTTP/3 客户端"
description: "基于纯 Verum QUIC 协议栈，使用 `core.net.h3.client.H3Client` 配置 HTTP/3 客户端设置、构建请求并读取响应。"
locale: "zh"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/zh/docs/cookbook/h3-client"
---

# HTTP/3 客户端 {#http-3-client}

HTTP/3 消息与帧 API 直接操作 QUIC 流字节。`H3Client` 会解析对端地址，并在内存中的 `H3Connection` 上排队初始化 HTTP/3 控制流与 QPACK 单向流，而其 QUIC 网络传输收发钩子目前尚未对接真实对端字节交换。以下示例演示如何在内存中配置客户端选项与设置、构造请求以及检视响应。

## 配置字段区大小上限 {#configure-a-field-section-limit}

向对端通告 32 KiB 的未压缩字段区大小上限。`H3Settings.defaults()` 默认不携带该设置项（`field_section_limit()` 返回 `Maybe.None`）。传入 `0_u64` 会通告有限的零字节上限；超过 `QUIC_VARINT_MAX`（`2⁶² − 1`）的值会返回 `H3Error.SettingOutOfRange`。

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

在创建客户端之前，将返回的设置传入 `ClientOptions.default().with_settings(settings)`。`ClientOptions.default()` 默认使用空信任库（`TrustStore.empty()`）、ALPN `[b"h3"]`、30 秒 `idle_timeout`、10 秒 `connect_timeout` 以及 `verify_hostname: true`；如需加载系统信任锚，可调用 `ClientOptions.with_system_trust()`。

## 构建请求 {#build-a-request}

`H3Request.get(authority, path)` 用于构建 HTTPS GET 请求。使用 `H3Request.post(authority, path, body)` 传入拥有所有权的 `List<Byte>` 请求体，并可链式调用 `with_header(name, value)` 添加 `content-type` 或其他头部字段。`to_field_list()` 会先输出四个请求伪头部（`:method`、`:scheme`、`:authority`、`:path`），再按插入顺序输出常规头部。

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

在 `H3Client` 上调用 `send(&req).await` 会将该请求排入下一个客户端双向流，并持续驱动事件循环直至收到响应或超过 `idle_timeout`。便捷方法 `get(path).await` 与 `post(path, content_type, body).await` 会直接复用从连接 URL 解析出的 authority。

## 读取响应 {#read-a-response}

直接访问 `H3Response` 的公开字段：`status` 为 `UInt16`，`body` 为拥有所有权的 `List<Byte>`，`headers` 和 `trailers` 均为 `QpackHeaderField` 列表（包含 `name` 与 `value` 文本字段）。当重复字段名具有语义意义时，按列表顺序遍历即可。空的 `trailers` 列表表示响应不包含尾部字段区。

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

构造响应时，可使用 `H3Response.ok(body)` 创建状态码为 `200_u16` 的响应，或使用 `H3Response.status(code)` 指定显式状态码，并通过 `with_header(name, value)` 追加头部字段。在将响应传给 `H3Connection.send_response` 之前，还可以设置 `body` 和 `trailers`。详见 [HTTP/3 模块概览](/zh/docs/stdlib/net/http3/)。

## 传输层与会话恢复 {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` 会解析 `https` URL（对其他任意协议方案返回 `H3ClientError.UnsupportedScheme`），通过 `core.net.dns.resolve_async` 解析对端地址（或直接解析带方括号的 IPv6 字面量），并创建内存态的 `H3Connection.new_client(opts.settings)`。可通过 `authority()`、`peer_addr()` 和 `selected_alpn()` 检视已解析的连接状态。

`H3Client.connect_resumed(url_text, opts, session, early_data).await` 会先检查 `early_data.len()` 是否超过 `session.early_data_limit()`，超出时返回 `H3ClientError.EarlyDataTooLarge`，随后再委托给 `H3Client.connect`。发送请求、接收对端响应以及确认 0-RTT 早期数据是否被接受均需要已接入的 QUIC 流传输层；未接入时，`send`、`get` 和 `post` 会在等待满 `opts.idle_timeout` 后返回 `H3ClientError.Timeout`。字段区大小上限独立于会话票据的早期数据上限，专门控制 HTTP/3 头部大小。

## 错误类型 {#errors}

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

`H3Layer(_)` 封装了 RFC 9114 §8.1 错误模型——请参阅 [HTTP/3 错误目录](/zh/docs/stdlib/net/http3/)。

## 延伸阅读 {#see-also}

- [HTTP/3 帧格式](/zh/docs/stdlib/net/http3/frames) — `H3Client` 发送的线缆帧层。
- [QPACK](/zh/docs/stdlib/net/http3/qpack) — 请求头部的压缩机制。
- [`core.net.quic.api.QuicClient`](/zh/docs/cookbook/quic-client) — 底层 QUIC 传输客户端。
