---
sidebar_position: 1
title: "core.net.h3 与 core.net.http3 — HTTP/3 + QPACK"
description: "纯 Verum 实现的 HTTP/3（RFC 9114）、QPACK（RFC 9204）、可扩展优先级（RFC 9218）、服务端推送、流式响应以及基于 QUIC 的 WebTransport。"
status: partial
status_detail: "所有 HTTP/3 与 QPACK 测试套件均已通过解释器一致性测试：core.net.h3.error 与 core.net.http3.qpack 已稳定，伞形 net/h3 与 net/http3 套件以及 h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} 与 http3/{client, error, frame, server} 具备部分覆盖；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/zh/docs/stdlib/net/http3"
---

# `core.net.h3` 与 `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Verum 纯 Verum 实现的 HTTP/3 协议栈（`core/rings.toml` 中的 **Ring 5 — domain**）在 [`core.net.quic`](/zh/docs/stdlib/net/quic/) 之上实现了 HTTP/3、QPACK 头部压缩、可扩展优先级、服务端推送、流式响应写入器以及 WebTransport。

## 选择 HTTP/3 层级 {#choosing-an-http3-layer}

| 需求 | 命名空间 | 核心类型与入口点 |
| --- | --- | --- |
| 基于 QUIC/UDP 套接字的实时 HTTP/3 客户端或服务端 | `core.net.http3` | `Http3Client`、`Http3Server`、`Http3Request`、`Http3Response`、`ALPN` |
| 无 I/O（sans-I/O）RFC 9114 状态机、自定义传输或确定性测试 | `core.net.h3` | `H3Connection`、`H3Frame`、`H3Settings`、`H3Request`、`H3Response`、`H3Server` |
| 无状态或动态 QPACK 头部压缩（RFC 9204） | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`、`encode_field_section`、`decode_field_section`、`QpackEncoder`、`QpackDecoder` |
| 可扩展 HTTP 优先级（RFC 9218）与 Weft 调度 | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`、`PriorityUpdate`、`parse_header`、`PrioritySlot` |
| 服务端推送、带背压的流式主体或 WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`、`H3StreamingResponse`、`WtSession`、`WebTransportHandler` |

## 快速开始 {#quick-start}

无需打开 UDP 套接字，即可构造包含重复头部、尾随头部以及显式 `H3Settings` 字段节上限的 `H3Response`：

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## 规范对齐 {#specification-alignment}

| 规范 | 标题 | 范围 |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | 帧编解码器、`SETTINGS`、单向控制/推送流、请求、响应、服务端推送 |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 99 条目静态表、动态表、带前缀整数、编码器/解码器流、字段节 |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority` 头、`PRIORITY_UPDATE` 帧、`H3Priority` 排序 |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman 表 | HPACK 与 QPACK 共享的规范霍夫曼编解码器 |

## `core.net.h3` 与 `core.net.http3` {#core-net-h3-vs-core-net-http3}

HTTP/3 协议栈拆分为两个共享同一线缆常量与错误码单一事实来源的协同命名空间：

- **`core.net.h3`** 是**无 I/O（sans-I/O）协议引擎**：包含 RFC 9114 线缆帧（`H3Frame`）、`H3Settings`、`H3Connection` 状态机、`H3Request`/`H3Response`、完整 QPACK 编解码器（`static_table`、`dynamic_table`、`integer`、`huffman`、`instructions`、`encoder`、`decoder`、`session`）、RFC 9218 优先级（`H3Priority`）、服务端推送（`PushEmitter`）、带背压的流式传输（`H3DataSink`/`H3StreamingResponse`）、WebTransport 会话原语（`WtSession`）以及类型化协议外观（`H3Client`/`H3Server`）。
- **`core.net.http3`** 是直接构建于 `core.net.h3` 与 `core.net.quic.{QuicConnection, QuicListener, QuicStream}` 之上的**实时 QUIC 运行时层**：其伞形模块重导出 `Http3Client`、`Http3Server`、`ALPN = "h3"`、`Http3Error`、`Http3ErrorCode`、`H3FrameType`、`Http3Frame`，以及接受 HTTP/2 `HeaderField` 值的 `QpackEncoder`/`QpackDecoder` 适配器（而 `Http3Response` 位于 `core.net.http3.client` 中，`Http3Request`/`Http3RequestHandle` 位于 `core.net.http3.server` 中）。其错误码类型直接通过 `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;` 实现统一，且 `core.net.http3.frame` 直接从 `core.net.h3.frame` 引入 RFC 9114 帧类型（`FT_*`）与 `SETTINGS`（`SETTING_*`）常量。

打开真实 QUIC 网络连接时，请使用 `core.net.http3.{Http3Client, Http3Server}`。驱动自定义传输、执行确定性测试或在代理及 `core.net.weft.h3`（`WeftH3Config`、`WeftH3Server<H>`、`WeftH3RequestHandler<H>`）与 `core.net.weft.http3`（`WeftQuicConfig`、`Http3WeftServer<H>`）等框架内嵌入 HTTP/3 与 QPACK 编解码器时，请直接使用 `core.net.h3.*`。

## 模块地图 {#module-map}

| 关注点 | 模块 | 核心类型与函数 |
| --- | --- | --- |
| 帧编解码器 | `core.net.h3.frame` | `H3Frame`、`H3FrameError`、`UniStreamType`、`encode_frame`、`decode_frame` |
| 设置 | `core.net.h3.settings` | `H3Settings`、`defaults`、`with_field_section_limit`、`from_entries`、`to_entries` |
| 请求 / 响应 | `core.net.h3.request` | `H3Request`、`H3Response`、`H3Method`、`parse_request_from_fields`、`parse_response_from_fields` |
| 连接状态机 | `core.net.h3.connection` | `H3Connection`、`H3Role`、`H3Phase`、`StreamWrite`、`new_client`、`new_server`、`on_bidi_stream`、`on_uni_stream` |
| 优先级（RFC 9218） | `core.net.h3.priority` | `H3Priority`、`PriorityUpdate`、`PriorityUpdateTarget`、`PriorityParseError`、`parse_header`、`encode_header` |
| 服务端推送（RFC 9114 §4.6） | `core.net.h3.push` | `PushEmitter`、`PushReservation`、`PushError`、`PUSH_STREAM_TYPE` |
| 流式主体 | `core.net.h3.streaming` | `H3DataSink`、`H3DataDrain`、`H3StreamWriter`、`H3StreamingResponse`、`BytesWriter`、`CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`、`WtConnectRequest`、`WtSession`、`WtBidirectional`、`WtUnidirectional`、`WebTransportHandler` |
| QPACK 编码器 / 解码器 | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`、`decode_field_section`、`QpackHeaderField` |
| QPACK 会话 | `core.net.h3.qpack.session` | `QpackSession`、`QpackProgress` |
| QPACK 表 | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE`（`99`）、`get`、`find`、`DynamicTable`、`DynEntry` |
| QPACK 线缆原语 | `core.net.h3.qpack.{instructions, integer, huffman}` | 编码器/解码器流指令、RFC 9204 §4.1.1 带前缀整数、RFC 7541 §B 霍夫曼编码 |
| 协议外观 | `core.net.h3.{client, server}` | `H3Client`、`ClientOptions`、`H3Server`、`ServerOptions`、`H3Handler` |
| 错误 | `core.net.h3.error` | `H3Error`、`H3ErrorCode`（`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`、QPACK 错误码 `0x0200`–`0x0202`） |
| 实时 QUIC 运行时客户端 | `core.net.http3.client` | `Http3Client`、`Http3Response` |
| 实时 QUIC 运行时服务端 | `core.net.http3.server` | `Http3Server`、`Http3Request`、`Http3RequestHandle` |
| 运行时适配器 | `core.net.http3.{frame, qpack, error}` | `H3Frame`、`H3FrameType`、`H3_SETTINGS_*`（源自 `core.net.h3.frame`）、`QpackEncoder`、`QpackDecoder`、`Http3Error`、`Http3ErrorCode`（`core.net.h3.error.H3ErrorCode` 的重导出） |

## 请求与响应数据 {#request-and-response-data}

`H3Request.get(authority, path)` 与 `H3Request.post(authority, path, body)` 构造请求，`.with_header(name, value)` 按插入顺序追加字段。每个 `QpackHeaderField` 公开了 `name` 与 `value` 字段。`H3Request.body_bytes()` 借用载荷，而 `into_parts()` 消耗请求并返回 `(method, scheme, authority, target, headers, body)`。

`H3Connection.send_response(stream_id, &response)` 会排队发送一个以 `:status` 开头的 `HEADERS` 帧、一个用于非空载荷的 `DATA` 帧，以及一个用于非空尾随头部且设置了 `FIN` 的尾随 `HEADERS` 帧。调用 `drain_outbound()` 与 `StreamWrite.into_parts()` 可提取 `(stream_id, bytes, fin)`。对端可以增量方式投递字节；`take_request()` 与 `take_response(stream_id)` 在 `FIN` 之后一次性返回完整消息。`1xx` 信息性响应会保持流处于打开状态以等待最终响应，而在初始 `HEADERS` 之前出现 `DATA` 或在帧中途出现 `FIN` 则会返回协议错误。

桥接到 Weft（`core.net.weft.h3_conversion`）时，目标会在第一个 `?` 处拆分（区分无查询串的 `/cogs` 与空查询串的 `/cogs?`），authority 映射为 `host`，重复的请求头保留原有顺序，`TRACE` 映射为 `Method.Trace`，而未识别的方法则返回 `WeftError.MethodNotAllowed`。

:::note{title="macOS 原生编译器说明"}
HTTP/3 响应转换与 QPACK 霍夫曼解码路径可在解释器中正常运行；原生 macOS AOT 编译目前会拒绝霍夫曼解码器的定长工作数组以及 Weft 转换中跨控制流的紧缩数组读取。
:::

## 统一错误码与线缆常量 {#unified-error-codes-and-wire-constants}

`core.net.http3` 直接复用 `core.net.h3` 中的协议定义，而非重复维护线缆常量表：

- **`core.net.http3.error`**：通过 `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;` 统一错误码，因此 `Http3ErrorCode` 与 `H3ErrorCode` 为完全相同的类型，承载全部 RFC 9114 §8.1（`0x0100`–`0x0110`）与 RFC 9204 §6（`0x0200`–`0x0202`）常量，并实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`。
- **`core.net.http3.frame`**：从 `core.net.h3.frame` 挂载 RFC 9114 帧类型常量（`FT_DATA`、`FT_HEADERS`、`FT_CANCEL_PUSH`、`FT_SETTINGS`、`FT_PUSH_PROMISE`、`FT_GOAWAY`、`FT_MAX_PUSH_ID`）用于 `H3FrameType.to_u64`，并将 `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`、`H3_SETTINGS_MAX_FIELD_SECTION_SIZE` 与 `H3_SETTINGS_QPACK_BLOCKED_STREAMS` 直接别名为 `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`。

## 连接设置与传输外观 {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` 省略了 `MAX_FIELD_SECTION_SIZE`（`0x06`）；调用 `with_field_section_limit(max)` 可通告显式上限（包括 `0`）。将设置传入 `ClientOptions.with_settings` 或 `ServerOptions.with_settings`。
- 在 `core.net.h3` 中，`H3Server.bind` 打开一个真实的 UDP 端点（端口 `0` 会分配一个临时端口，可通过 `local_addr()` 查看，通过 `close().await` 释放），并将每个已完成的请求分发给闭包（`run`）或 `H3Handler.serve`（`run_with`）。对于 Weft 应用，`core.net.weft.h3` 使用 `WeftH3Config`（`server`、`with_max_concurrent_requests`、`with_alpn`、`with_idle_timeout`）、`WeftH3Server<H>`（`bind`、`shutdown_token`、`shutdown`、`serve`）以及 `WeftH3RequestHandler<H>`（实现 `H3Handler`）对 `H3Server` 进行了封装。相比之下，`core.net.h3.client.H3Client` 目前接入的是一对桩传输读写接口——基于 UDP 的实时 QUIC 客户端 I/O 请使用 **`core.net.http3.Http3Client`**。
- `H3Client.connect` 与 `H3Client.connect_resumed`（`core.net.h3.client`）都会校验带有主机的 HTTPS URL（默认端口 `443`，处理方括号包裹的 IPv6 字面量，从 `:authority` 中剥离 userinfo 与路径），且 `connect_resumed` 会在解析对端前拒绝超出会话票据限额的恢复早期数据（early data）。`Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` 则直接连接到已解析的 `SocketAddr`。

## QPACK（`core.net.h3.qpack` 与 `core.net.http3.qpack`） {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/zh/docs/stdlib/net/http3/qpack) 使用 99 条目静态表、字面量/霍夫曼字符串以及通过专用单向编码器与解码器流同步的可选动态表来压缩头部。

- 对于无状态的纯静态成帧，请使用 `encode_field_section` / `decode_field_section`（或 `QpackSession.new(0, 0)`）。
- 对于动态表压缩，请构造 `QpackSession.new(encoder_cap, decoder_cap)`（或 `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`），并按顺序交换编码器更新与解码器确认。当解码返回 `QpackProgress.Blocked` 时，请保留该头部块并在应用额外的编码器流字节后重试。

## 优先级（`core.net.h3.priority`） {#priorities-core-net-h3-priority}

`H3Priority` 对 RFC 9218 紧急度（`0..=7`，`0` 最高，默认为 `3`）与增量投递（`Bool`，默认为 `false`）进行建模。其字段为私有；请通过 `urgency(&self) -> UInt8`、`is_incremental(&self) -> Bool` 读取它们，并通过 `beats(&self, other: &H3Priority) -> Bool` 比较优先级顺序：

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` 属于建议性信号；调度器与 Weft 的 `core.net.weft.h3_priority.PrioritySlot` 会显式消费它。

## 协议不变式 {#protocol-invariants}

| 不变式 | 模块 |
| --- | --- |
| 动态表字节占用绝不超过协商容量；被引用的条目不会被淘汰 | `core.net.h3.qpack.dynamic_table` |
| 规范 RFC 7541 附录 B 霍夫曼解码器拒绝 EOS 符号与无效填充 | `core.net.h3.qpack.huffman` |
| 在帧分发前校验控制流、推送流与 QPACK 单向流类型 | `core.net.h3.{frame, connection}` |

## 专题深究 {#deep-dive-pages}

- [帧（RFC 9114 §7）](/zh/docs/stdlib/net/http3/frames) — 全部帧变体、流类型前缀、合法性规则、`SETTINGS` ID、`GOAWAY`。
- [QPACK（RFC 9204）](/zh/docs/stdlib/net/http3/qpack) — 带前缀整数、静态/动态表、编码器/解码器流指令、霍夫曼编解码器、会话 API。
- [优先级（RFC 9218）](/zh/docs/stdlib/net/http3/priority) — `H3Priority`、`PriorityUpdate`、结构化头部解析以及 Weft `PrioritySlot`。
- [服务端推送（RFC 9114 §4.6）](/zh/docs/stdlib/net/http3/server-push) — `PushEmitter`、`PushReservation`、`MAX_PUSH_ID` 与 `CANCEL_PUSH`。

## 状态 {#status}

| 子模块 | 状态 | 一致性测试套件 |
| --- | --- | --- |
| `core.net.h3`（伞形入口） | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3`（伞形入口） | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` 与 `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## 另请参阅 {#see-also}

- [`core.net.quic`](/zh/docs/stdlib/net/quic/) — 承载 HTTP/3 流的 QUIC v1 传输。
- [`core.net.tls13`](/zh/docs/stdlib/net/tls/) — 协商 ALPN `"h3"` 的 TLS 1.3 握手。
- [`core.net.http2`](/zh/docs/stdlib/http2) — 共享同一霍夫曼码本的 HTTP/2 + HPACK。
- [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) — 集成 HTTP/3 处理器与优先级的 HTTP 服务器框架。
