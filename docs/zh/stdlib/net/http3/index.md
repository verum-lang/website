---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "纯 Verum 实现的 HTTP/3（RFC 9114）+ QPACK（RFC 9204）+ 可扩展优先级（RFC 9218）—— 构建于 core.net.quic 传输层之上的客户端与服务端外观。"
locale: "zh"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/zh/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

HTTP/3、QPACK 头部压缩以及可扩展优先级方案的纯 Verum 实现：

| 规范 | 标题 | 范围 |
|------|-------|-------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | 帧层、SETTINGS、流、请求、响应 |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 静态表 + 动态表、编码器与解码器状态 |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority` 头 / `PRIORITY_UPDATE` 帧 |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman 表 | 被 QPACK 字符串编码复用 |

`core.net.h3` 在 [`core.net.quic`](/zh/docs/stdlib/net/quic/) 之上提供 RFC 9114 帧编解码器、RFC 9204 QPACK 编解码器、RFC 9218 优先级与协议状态机。与此同时，`core.net.http3` 直接在 `core.net.quic.{QuicConnection, QuicListener, QuicStream}` 之上导出纯 Verum 的实时 `Http3Client` 与 `Http3Server` 运行时，并复用 `core.net.h3.qpack` 进行头部压缩。QUIC 层提供流传输；HTTP/3 帧在流内流动，QPACK 按 RFC 规定在每个方向上使用一对保留的单向流。

## 模块地图 {#module-map}

| 关注点 | 模块 | 核心类型 |
|---------|--------|-----------|
| 帧层（DATA / HEADERS / SETTINGS / CANCEL_PUSH / …） | `core.net.h3.frame` | `H3Frame`、`H3FrameError` |
| 设置 | `core.net.h3.settings` | `H3Settings`、`H3SettingsId` |
| 请求 / 响应 | `core.net.h3.request` | `H3Request`、`H3Response`、`H3Method` |
| 客户端外观 | `core.net.h3.client` | `H3Client`、`ClientOptions`、`H3ClientError` |
| 服务端外观 | `core.net.h3.server` | `H3Server`、`ServerOptions`、`H3Handler`、`H3ServerError` |
| 连接驱动器 | `core.net.h3.connection` | `H3Connection`、`new_client`、`new_server`、`on_bidi_stream` |
| 优先级（RFC 9218） | `core.net.h3.priority` | `Priority`、`Urgency`、`Incremental` |
| QPACK 编码器 | `core.net.h3.qpack.encoder` | `encode_field_section` |
| QPACK 解码器 | `core.net.h3.qpack.decoder` | `decode_field_section`、`QpackHeaderField` |
| QPACK 静态表（99 个条目） | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`、`get`、`find` |
| QPACK 动态表 | `core.net.h3.qpack.dynamic_table` | `DynamicTable`、容量 + 驱逐策略 |
| Huffman（RFC 7541 App B） | `core.net.h3.qpack.huffman` | `encode`、`decode`、规范表 |
| 错误 | `core.net.h3.error` | `H3Error`、`H3ErrorCode` |
| 实时 QUIC 运行时客户端 | `core.net.http3.client` | `Http3Client`、`Http3Response` |
| 实时 QUIC 运行时服务端 | `core.net.http3.server` | `Http3Server`、`Http3Request`、`Http3RequestHandle` |
| 运行时 HTTP/3 帧协议与 QPACK | `core.net.http3.{frame, qpack, error}` | `Http3Frame`、`H3FrameType`、`QpackEncoder`、`QpackDecoder`、`Http3Error` |

## 请求与响应数据 {#request-and-response-data}

`H3Request.get(authority, path)` 与 `H3Request.post(authority, path, body)` 用于构造请求。调用 `with_header(name, value)` 可追加字段。返回的 `H3Response` 暴露其状态码、有序头部、主体字节和尾部字段（trailers）。每个 `QpackHeaderField` 都有公共字段 `name` 和 `value`。重复名称会保留其插入顺序。

`H3Request.body_bytes()` 借用载荷。使用 `into_parts()` 消费请求时，依次产出其方法、协议方案、授权信息、请求目标、普通字段和主体。Weft 在第一个 `?` 处拆分请求目标。目标 `/cogs` 与 `/cogs?` 分别产生缺省查询和空查询。HTTP/3 授权信息提供 `host` 值。其他重复的头字段保持其顺序。扩展方法 `TRACE` 映射到 `Method.Trace`，不支持的方法返回 `WeftError.MethodNotAllowed`。

要在响应中提供重复字段，请将每个值追加到 `Headers` 中并传递给 `Response.with_headers(headers)`。Weft 转换会保留状态码、有序字段和主体。在 macOS 上，原生编译器会拒绝跨控制流读取紧凑数组的转换；解释器可以执行相同的转换。

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` 会排队发送一个以 `:status` 开头的 HEADERS 帧、一个用于非空主体的 DATA 帧，以及一个用于非空尾部的第二个 HEADERS 帧。排队的写入带有 FIN 标志。调用 `drain_outbound()` 可取出编码后的流字节。

在每个出站 `StreamWrite` 上调用 `into_parts()` 以提取其流 ID、字节和 FIN 标志。对端可以一次接收一个字节的帧数据。`take_request()` 和 `take_response(stream_id)` 在 FIN 之后一次性交付完整消息。信息性响应会保持流打开以等待最终响应。响应的尾部字段与初始头部保持分离。在初始头部之前出现 DATA 以及在部分帧内出现 FIN 均属于错误。这些发送与接收路径在解释器中执行；在 macOS 上，原生编译会在 Huffman 解码器的固定大小工作数组处中止。

## 连接设置与传输 {#connection-settings-and-transport}

`H3Settings.defaults()` 将字段节大小限制留空未指定。使用 `with_field_section_limit(maximum)` 可通告有限的限制（包括零）。将生成的设置传递给 `ClientOptions.with_settings` 或 `ServerOptions.with_settings`。连接会在其首个控制流帧中写入这些设置。参见 [HTTP/3 帧](/zh/docs/stdlib/net/http3/frames)。

HTTP/3 连接驱动器接收 QUIC 流字节并排队出站写入。高层客户端解析对端并构建 HTTP/3 状态。其传输读取返回空批次，传输写入会丢弃批次，因此通过该外观发起的请求不会接收网络响应。`H3Server.bind` 打开一个 UDP 端点，并在地址无效或端口被占用时返回绑定错误。传入端口零可请求可用端口，通过 `local_addr()` 读取已绑定的地址，并通过 `close().await` 释放它。每个已完成的请求都会触发一次处理程序调用。服务端从已认证的 QUIC 流中读取请求体，并在同一条流上发送响应头与响应体。当其所属任务被取消时，监听器会释放其套接字。

两个客户端构造器均要求提供带有主机的 HTTPS URL。当授权信息省略端口时它们使用端口 443，并在 HTTP 授权信息中保留显式端口。带方括号的 IPv6 字面量在本地解析。用户信息与请求路径从授权信息中排除。恢复连接的构造器在解析对端之前会拒绝大于票据允许额度（allowance）的早期数据（early data）。

高层客户端暴露 `get(path)`、`post(path, content_type, body)` 与 `send(&request)`。服务端通过 `run(handler)` 接受闭包，或通过 `run_with(handler)` 接受 `H3Handler.serve(&self, req)` 的实现。

## QPACK {#qpack}

[QPACK](./qpack.md) 使用 99 条目的静态表、字面量字符串和可选的动态表来编码 HTTP 头字段。编码器在单独的流上发送表的变更。字段节可能在其所需的条目到达之前先抵达。

### 单个会话，双向通信 {#one-session-both-directions}

当你同时管理两个控制流时，请使用 `core.net.h3.qpack.QpackSession`。`new` 的第一个参数限制编码器表容量，第二个参数限制解码器表容量。将两个容量均设为零时，`encode_field_section` 和 `decode_field_section` 无需任何控制流通信即可工作。

对于动态引用，请设置编码器容量，并带着流 ID 和受阻流限制调用 `encode_stream` 和 `decode_stream`。按顺序交换编码器更新与解码器反馈。当解码返回 `QpackProgress.Blocked` 时，保留原始数据块并在处理完编码器更新后重试。由调用方调度重试和取消。

### 已知答案测试覆盖率 {#known-answer-test-coverage}

| 测试 | 文件 |
|------|------|
| 静态表 — 99 个条目 + 越界拒绝 | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Huffman 往返（RFC 7541 §C.4 + 256 字节压力测试） | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| 编码器/解码器往返（4 种表示变体） | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## 优先级 {#priorities}

`core.net.h3.priority` 解析 `priority` 头（RFC 9218 §4）与 `PRIORITY_UPDATE` 帧（§6）。优先级携带两个参数：

- `u` —— **紧急度（urgency）**，整数 0–7（0 为最高），默认为 3。
- `i` —— **增量（incremental）**，布尔值，默认为 `false`。当为 `true` 时，服务端可以交错发送处于同一紧急度的多个并发请求的 DATA 块。

```verum
// 该类型为 `H3Priority`，且 `urgency` / `incremental` 是字段而非访问器方法。
// 不存在 `Urgency` 类型 —— 根据 RFC 9218 §4.1，urgency 是 0..7 范围内的 `UInt8`（0 = 最高，默认 3）。
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` 是自由函数，接受字节形式的原始头字段值而非 Text —— 不存在 `H3Priority.parse`。
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

优先级只是提示——服务端调度器使用它们来排序出站 DATA 帧，但没有义务必须服从（参见 §5）。

## 精化契约 {#refinement-contracts}

H3 不变量（H3 的主体是字节级搬运，但 QPACK 动态表携带了一项精化契约）：

| 不变量 | 模块 |
|-----------|--------|
| 动态表大小 ≤ 协商容量 | `qpack.dynamic_table` |
| HEADERS 帧 Huffman 树格式良构（RFC 7541 附录 B） | `qpack.huffman` |
| 控制流 id < 4（保留） | `connection` |

## 深度阅读页面 {#deep-dive-pages}

- [帧（RFC 9114 §7）](/zh/docs/stdlib/net/http3/frames) —— 全部 7 种帧类型的精确字节布局、控制流与请求流合法性、SETTINGS 标识符。
- [QPACK（RFC 9204）](/zh/docs/stdlib/net/http3/qpack) —— 静态表 + 动态表、前缀整数编解码器、Huffman、编码器 / 解码器流指令、字段节。
- [优先级（RFC 9218）](/zh/docs/stdlib/net/http3/priority) —— `H3Priority`、`PRIORITY_UPDATE` 帧、结构化头部解析。
- [服务端推送（§4.6 + §7.2.5）](/zh/docs/stdlib/net/http3/server-push) —— `PushEmitter`、`push_id` 生命周期、`MAX_PUSH_ID` / `CANCEL_PUSH`。

## 状态 {#status}

`core.net.h3` 与 `core.net.http3` 提供了纯 Verum 实现的 HTTP/3 帧编解码器、静态表与动态表 QPACK 原语、RFC 9218 优先级解析、服务端推送发射器以及客户端/服务端外观。`net/h3` 与 `net/http3` 的一致性覆盖为部分覆盖，包含针对帧、QPACK、优先级与推送套件的解释器覆盖，以及面向特定目标的原生 AOT 检查（帧类型、变长整数、DATA、GOAWAY、SETTINGS 与控制流前缀）。动态表 QPACK 会话需要调用方显式调度受阻流，且 macOS 上的原生编译会遇到上文所述的紧凑数组与 Huffman 工作数组降级限制。请查阅 `core-tests/INVENTORY.md` 了解各子模块的一致性条目。

## 另请参阅 {#see-also}

- [`core.net.quic`](/zh/docs/stdlib/net/quic/) —— HTTP/3 所依赖的底层传输。
- [`core.net.tls13`](/zh/docs/stdlib/net/tls/) —— QUIC 所消费的 TLS 1.3 握手。
- [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) —— 在服务端位于 H3 之上的中间件（熔断器、重试、限流器）。
