---
title: HTTP/3 客户端
description: "在纯 Verum QUIC 协议栈之上使用 `core.net.h3.client.H3Client` 发起 HTTP/3 请求。"
locale: "zh"
canonicalId: "cookbook/h3-client"
canonicalSha256: "12efbb3d85e533d8"
slug: "/zh/docs/cookbook/h3-client"
---

# HTTP/3 客户端 {#http-3-client}

HTTP/3 的消息和帧 API 运行在 QUIC 流字节之上。目前高层客户端会解析对端地址并排队建立其控制流，但它的传输层尚未交换应用字节。下面的示例涵盖连接配置以及在内存中处理响应数据。

## 配置字段节限制 {#configure-a-field-section-limit}

向对端通告其发送的未压缩字段节（field section）上限为 32 KiB。默认情况下会省略该设置。将其设为 0 表示一个有限的限制。

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

在创建客户端之前，将返回的设置传给 `ClientOptions.default().with_settings(settings)`。

## 构建请求 {#build-a-request}

`H3Request.get(authority, path)` 用于构建 GET 请求。需要携带拥有所有权的字节请求体时使用 `H3Request.post(authority, path, body)`，并链式调用 `with_header(name, value)` 来提供内容类型或其他字段。`to_field_list()` 会先输出请求伪首部（pseudo-header），随后按添加顺序输出常规首部。将请求传给 `client.send(&req)`。客户端的 `get(path)` 和 `post(path, content_type, body)` 辅助方法会使用连接 URL 中的 authority。

## 读取响应 {#read-a-response}

直接读取其字段：`status` 是 `UInt16`，`body` 是拥有所有权的 `List<Byte>`。`headers` 和 `trailers` 列表包含带有 `name` 和 `value` 文本的 `QpackHeaderField` 值。当重复首部名称的顺序很重要时，请按列表顺序遍历。空的 `trailers` 列表表示响应不包含尾部字段节。

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

构造响应时，状态码 200 可使用 `H3Response.ok(body)`，或使用 `H3Response.status(code)` 显式指定状态码。使用 `with_header(name, value)` 追加首部。在将响应传给 `H3Connection.send_response` 之前，你可以设置响应体并追加尾部首部。参见 [HTTP/3 响应示例](/zh/docs/stdlib/net/http3/)。

## 传输与会话恢复 {#transport-and-resumption}

`H3Client.connect` 会解析 HTTPS URL 并解析对端地址。`connect_resumed` 还会对照 TLS 会话票据检查早期数据（early-data）长度。这两个构造器都会构建内存中的 HTTP/3 连接。与对端之间发送请求、接收响应以及确认早期数据是否被接受，都需要 QUIC 流传输支持。字段节限制独立于票据的早期数据限制来控制 HTTP/3 首部大小。

## 错误 {#errors}

```verum
public type H3ClientError is
    | UrlParse(UrlError)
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

`H3Layer(_)` 包装了 RFC 9114 §8.1 定义的错误码——请参阅 [`h3_error_variants`](/zh/docs/stdlib/net/http3/)。

## 延伸阅读 {#see-also}

- [HTTP/3 帧](/zh/docs/stdlib/net/http3/frames) — `H3Client` 发出的线缆层格式。
- [QPACK](/zh/docs/stdlib/net/http3/qpack) — 请求首部如何压缩。
- [`core.net.quic.api.QuicClient`](/zh/docs/cookbook/quic-client) — 底层的传输实现。
