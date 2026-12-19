---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "纯 Verum 实现的 HTTP/2 线路协议（帧层、SETTINGS、流有限状态机）与 HPACK 头部压缩（静态/动态表、Huffman 编码、字面形式），作为任何 HTTP/2 客户端、服务端或代理的基础层。"
status: undocumented
locale: "zh"
canonicalId: "stdlib/http2"
canonicalSha256: "b1d3c713bcadc0cb"
slug: "/zh/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

纯 Verum 实现的 HTTP/2（RFC 7540）及其配套头部压缩格式 HPACK（RFC 7541）。`core.net.http2` 提供线路级原语——帧编解码、HPACK 编解码器、流状态机——客户端、服务端或透明代理均可基于此组装而成。

## 规范对齐 {#spec-alignment}

| 规范 | 标题 | 覆盖范围 |
|------|------|----------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | 帧层、SETTINGS、流 FSM、GOAWAY、错误码 |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | 静态表（§A）、动态表、Huffman（§B）、整数编解码（§5.1）、字面形式（§6.1–§6.3） |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2（废止 7540） | 承袭全部澄清内容；流优先级树已弃用且未实现 |

## 模块布局 {#module-layout}

| 子模块 | 用途 |
|--------|------|
| `core.net.http2` (mod) | `PREFACE`（24 字节魔数），以下公开接口的扁平重导出 |
| `core.net.http2.error` | `Http2Error` 作用域标签变体、包含全部 14 个 RFC §7 常量的 `ErrorCode` |
| `core.net.http2.frame` | `FrameHeader`、`Frame` 类型化代数数据类型、`FrameType`、`FrameFlags`、编码 / `decode_payload` |
| `core.net.http2.settings` | `Settings`、`SettingId`、RFC §6.5.2 默认值、带边界检查的 `apply` |
| `core.net.http2.huffman` | RFC 7541 附录 B Huffman 编码与有界解码，使用 HPACK 与 QPACK 共享的码表 |
| `core.net.http2.static_table` | 61 项 HPACK 静态表（RFC 7541 §A） |
| `core.net.http2.hpack` | `HpackEncoder`、`HpackDecoder`、`HeaderField`、`Http2DynamicTable`、`HpackError` |
| `core.net.http2.stream` | `StreamFsm`、`StreamState`、`StreamEvent`、`StreamTransitionError` |

## 连接序言 {#connection-preface}

每个 HTTP/2 连接在 ALPN 协商的 TLS 握手完成后，客户端都必须立即发送以下精确的 24 个字节（RFC 7540 §3.5）：

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

发送序言后，通信双方各自发送一个 `SETTINGS` 帧；SETTINGS 并非可选，且必须在任何其他帧类型之前出现。

## 帧处理流水线 {#frame-pipeline}

```mermaid
flowchart LR
    R["读取 9 字节帧头"] --> D["FrameHeader.decode"]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|否| G["GOAWAY + FRAME_SIZE_ERROR"]
    B -->|是| P["读取载荷"]
    P --> F["Frame.decode_payload"]
    F --> M["按变体分发"]
```

一个最小化的帧处理循环：

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK 解码 + 流 FSM 步进 + 应用层分发。
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // 流控记账 + 请求/响应体组装。
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING、WINDOW_UPDATE、RST_STREAM 由连接驱动处理 */ }
        }
    }
}
```

## 帧类型（RFC 7540 §6） {#frame-types-rfc-7540-6}

| 类型 | 十六进制 | 用途 | 合法流 ID |
|------|----------|------|-----------|
| `DataFrame` | 0x0 | 应用数据；受流量控制 | stream ≠ 0 |
| `HeadersFrame` | 0x1 | 请求 / 响应头部块 | stream ≠ 0 |
| `PriorityFrame` | 0x2 | 建议性优先级（在 9113 中已弃用） | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | 终止单个流 | stream ≠ 0 |
| `SettingsFrame` | 0x4 | 连接参数 / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | 服务端推送保留 | stream ≠ 0 |
| `PingFrame` | 0x6 | 保活 / RTT 探测 | stream = 0 |
| `GoAwayFrame` | 0x7 | 优雅关闭连接 | stream = 0 |
| `WindowUpdateFrame` | 0x8 | 流量控制信用额度 | 0 或流 ID |
| `ContinuationFrame` | 0x9 | HEADERS / PUSH_PROMISE 续帧 | stream ≠ 0 |

若某帧出现在错误的流 ID 上，将触发带有 `ErrorCode.PROTOCOL_ERROR` 的 `Http2Error.ConnectionError` —— .1，`stream 0` 保留用于连接作用域的帧，不能承载请求/响应数据。

## `SettingId` 与 `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### 默认值与边界 {#default-values-and-bounds}

| 参数 | RFC 默认值 | 边界 |
|------|------------|------|
| HEADER_TABLE_SIZE | 4096 | 无符号 32 位整数，无硬性上限 |
| ENABLE_PUSH | 1 (true) | 0 或 1 —— 其他任何值均为 `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | 无限制 | 0 表示禁止新建流（合法） |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1；溢出则为 `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1；越界则为 `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | 无限制 | 建议性上限 —— 对端仍可能超出 |

`Settings.apply(id, value)` 会执行上述边界检查，并在违规时返回 `Http2Error.ConnectionError`，从而防止行为异常的对端静默破坏连接状态。未知的 `SettingId` 会被忽略（§6.5.2，MUST）。

## HPACK {#hpack}

HPACK 将一组头部字段编码为以下**表示形式**：

| 形式 | 前缀 | 章节 | 用途 |
|------|------|------|------|
| 索引头部字段（Indexed header field） | `0b1xxxxxxx` | 6.1   | 引用静态表或动态表条目 |
| 带增量索引的字面量（Literal w/ incremental indexing） | `0b01xxxxxx` | 6.2.1 | 输出并插入动态表 |
| 不带索引的字面量（Literal w/o indexing） | `0b0000xxxx` | 6.2.2 | 输出但不插入动态表 |
| 永不索引的字面量（Literal never-indexed） | `0b0001xxxx` | 6.2.3 | 输出；代理转发时必须保持永不索引 |
| 动态表大小更新（Dynamic table size update） | `0b001xxxxx` | 6.3 | 缩小或扩大解码器的动态表 |

### 编码器 / 解码器配对 {#encoder-decoder-pair}

为连接的每个方向各维护一个编码器和解码器。下例中，第一个字面量会进入动态表，第二个则使用永不索引表示形式。

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);
    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

解码器按线路顺序返回字段。每个字段的 `name()` 和 `value()` 借用其文本。无效索引会产生 `HpackError.InvalidIndex`。

### 动态表大小调整 {#dynamic-table-sizing}

动态表初始大小为 `DEFAULT_HEADER_TABLE_SIZE = 4096` 字节。当对端的 SETTINGS 通告了不同的 `HEADER_TABLE_SIZE` 时，解码器会立即调整大小（§6.3）。编码器可通过 `schedule_resize(new_max)` 预约大小调整——下一次 `encode` 调用会在头部块之前发送一个 §6.3 更新表示。

每个条目占用的空间为其名称与值的字节长度之和再加上 32 字节。插入大于当前最大容量的条目会清空动态表，但该超大字段仍会出现在解码后的头部列表中。

## 静态表（RFC 7541 §A） {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` 返回 `Maybe<HpackStaticEntry>`。索引 1 到 61 对应从 `:authority` 到 `www-authenticate` 的条目，其他任何索引均返回 `Maybe.None`。`name()` 和 `value()` 均借用静态文本。在与 `Http2DynamicTable.lookup` 组合查找时，索引 62 指向最新的动态表条目。

## 流状态机（RFC 7540 §5.1） {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: 发送 PUSH_PROMISE
    Idle --> ReservedRemote: 接收 PUSH_PROMISE
    Idle --> Open: 发送/接收 HEADERS（无 END_STREAM）
    Idle --> HalfClosedLocal: 发送 HEADERS + END_STREAM
    Idle --> HalfClosedRemote: 接收 HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: 发送 HEADERS
    ReservedRemote --> HalfClosedLocal: 接收 HEADERS
    Open --> HalfClosedLocal: 发送 END_STREAM
    Open --> HalfClosedRemote: 接收 END_STREAM
    HalfClosedLocal --> Closed: 接收 END_STREAM 或 RST_STREAM
    HalfClosedRemote --> Closed: 发送 END_STREAM 或 RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // 客户端流 ID 为奇数
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

无效的状态转换会返回 `StreamTransitionError.InvalidTransition { state, event }`；连接驱动会根据严重程度（§5.4.1 与 §5.4.2）将其转换为流级别的 `RST_STREAM`（携带 `PROTOCOL_ERROR`）或连接级别的 `GOAWAY`。

### 流 ID 分配 {#stream-id-allocation}

| 角色 | 奇偶性 | 辅助函数 |
|------|--------|----------|
| 客户端发起 | 奇数 | `next_client_stream_id(current) -> Maybe<UInt32>` |
| 服务端推送 | 偶数 | `next_server_stream_id(current) -> Maybe<UInt32>` |

当 31 位 ID 空间（`0x7FFFFFFF`）耗尽时，两者都会返回 `None` —— 此时驱动**必须**发送 `GOAWAY` 并关闭连接（RFC 7540 §5.1.1）。

## 错误模型 {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### `ErrorCode` 常量（RFC 7540 §7） {#errorcode-constants-rfc-7540-7}

| 十六进制 | 名称 | 含义 |
|----------|------|------|
| 0x00 | `NO_ERROR` | 正常关闭 |
| 0x01 | `PROTOCOL_ERROR` | 通用规范违规 |
| 0x02 | `INTERNAL_ERROR` | 对端内部错误 |
| 0x03 | `FLOW_CONTROL_ERROR` | 窗口记账不一致 |
| 0x04 | `SETTINGS_TIMEOUT` | SETTINGS ACK 超时 |
| 0x05 | `STREAM_CLOSED` | 在已关闭的流上收到帧 |
| 0x06 | `FRAME_SIZE_ERROR` | 帧大小超过 MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | 服务端拒绝处理该流 —— 可安全重试 |
| 0x08 | `CANCEL` | 不再需要该请求 |
| 0x09 | `COMPRESSION_ERROR` | HPACK 状态损坏 —— 连接级致命错误 |
| 0x0A | `CONNECT_ERROR` | CONNECT 方法隧道失败 |
| 0x0B | `ENHANCE_YOUR_CALM` | 准入控制 —— 请退避 |
| 0x0C | `INADEQUATE_SECURITY` | TLS 参数安全性过低 |
| 0x0D | `HTTP_1_1_REQUIRED` | 对端无法在此请求上使用 HTTP/2 |

`connection_error(code, reason)` 和 `stream_error(stream_id, code, reason)` 是规范构造函数；它们将原始 `u32` 错误码包装为 `ErrorCode.new` 并克隆原因文本。

## 流量控制 {#flow-control}

`INITIAL_WINDOW_SIZE`（默认 65535）限制了每一方在收到 `WINDOW_UPDATE` 之前可发送的 DATA 字节数。每个 DATA 帧都会同时扣减流级窗口和连接级窗口；若窗口值将变为负数，则会触发 `FLOW_CONTROL_ERROR`。帧层负责跟踪原始信用额度整数；更高层次的编排（基于 BDP 的自动调优、逐流优先级调度）位于本模块之上，通常在 weft 中间件层实现。

## 暂缓实现 {#deferred}

- 完整的 RFC 7540 §5.3 优先级树（已在 RFC 9113 中弃用，被 HTTP/3 所采用的可扩展优先级方案取代）。
- 基于 BDP 的自动窗口调优（属于连接驱动层，而非线路协议层）。
- ALPN 协商粘合代码 —— `core.net.tls` 会向上暴露所选的 ALPN 标识。

## 另请参阅 {#see-also}

- [`stdlib/net/http3`](/zh/docs/stdlib/net/http3/) —— HTTP/3 + QPACK；共享相同的静态表布局设计理念。
- [`stdlib/net/tls`](/zh/docs/stdlib/net/tls/) —— 承载 `h2` ALPN 标识符的 TLS 1.3 握手。
- [`stdlib/compress`](/zh/docs/stdlib/compress) —— 可选的 `permessage-deflate` 风格消息体位于 HPACK 之上，而非其内部。
