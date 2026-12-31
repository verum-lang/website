---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "纯 Verum 实现的 HTTP/2 线路协议（帧层、SETTINGS、流有限状态机）与 HPACK 头部压缩（静态/动态表、Huffman 编码、字面形式），作为任何 HTTP/2 客户端、服务端或反向代理的基础层。"
status: partial
status_detail: "解释器一致性测试已通过 core-tests/net/http2 中的全部 8 个子模块：error、hpack、static_table 与 stream 为 stable，伞形模块、frame、settings 与 huffman 套件具有 partial 覆盖；原生 AOT 对等性单独追踪。"
locale: "zh"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/zh/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

纯 Verum 实现的 HTTP/2（RFC 7540 / RFC 9113）及其配套头部压缩格式 HPACK（RFC 7541），位于 `core/rings.toml` 的 **Ring 5 — domain** 层。`core.net.http2` 提供线路级原语——帧编解码、HPACK 编解码器、SETTINGS 校验以及逐流有限状态机——HTTP/2 客户端、服务端或透明代理均可基于此组装而成。

## 选择 HTTP/2 组件 {#choosing-an-http2-component}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 解析或序列化 9 字节头部与类型化帧（`DATA`、`HEADERS`、`SETTINGS`、`PING`、`GOAWAY`、`WINDOW_UPDATE`、`RST_STREAM`、`CONTINUATION`） | `FrameHeader`、`Http2Frame`、`FrameType`、`FrameFlags` | `core.net.http2.frame` |
| 协商连接限制并校验 RFC §6.5.2 边界 | `Settings`、`SettingId`、`apply` | `core.net.http2.settings` |
| 使用静态/动态表压缩与解压头部块 | `HpackEncoder`、`HpackDecoder`、`HeaderField`、`Http2DynamicTable` | `core.net.http2.hpack` |
| 追踪 RFC §5.1 流生命周期迁移并分配流 ID | `StreamFsm`、`StreamState`、`StreamEvent` | `core.net.http2.stream` |
| 共享 Huffman 编解码器或 61 项静态头部表（亦被 QPACK 复用） | `huffman`、`static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| 更高层的网络协议、QUIC/HTTP/3 传输或服务网格控制平面 | [`core.net`](./net)、[`core.net.quic` / HTTP/3](./quic-http3) 或 [`core.mesh`](./mesh) | 同级网络 / 网格模块 |

## 规范对齐 {#spec-alignment}

| 规范 | 标题 | 覆盖范围 |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | 帧层、SETTINGS、流有限状态机、GOAWAY、错误码 |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | 静态表（§A）、动态表、Huffman（§B）、整数编解码（§5.1）、字面形式（§6.1–§6.3） |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2（废止 7540） | 承袭全部澄清内容；已弃用的流优先级树未实现 |

## 模块布局 {#module-layout}

| 子模块 | 用途 |
| --- | --- |
| `core.net.http2`（`mod`） | `PREFACE`（24 字节魔数）以及核心成帧、SETTINGS、HPACK 编码器/解码器、流有限状态机与错误类型的重导出（如需使用 `StreamEvent`、`PriorityData`、settings 常量、`Http2DynamicTable`、`huffman` 与 `static_table`，请直接挂载对应子模块） |
| `core.net.http2.error` | `Http2Error` 作用域标签变体、包含全部 14 个 RFC §7 常量的 `ErrorCode`、`connection_error`、`stream_error` |
| `core.net.http2.frame` | `FrameHeader`、`Http2Frame` 类型化代数数据类型、`FrameType`、`FrameFlags`、`PriorityData`、`encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`、`SettingId`、RFC §6.5.2 默认值、带边界检查的 `apply` |
| `core.net.http2.huffman` | RFC 7541 附录 B Huffman 编码与有界解码，由 HPACK 与 QPACK 共享 |
| `core.net.http2.static_table` | 61 项 HPACK 静态表（RFC 7541 §A） |
| `core.net.http2.hpack` | `HpackEncoder`、`HpackDecoder`、`HeaderField`、`Http2DynamicTable`、`HpackError` |
| `core.net.http2.stream` | `StreamFsm`、`StreamState`、`StreamEvent`、`StreamTransitionError`、流 ID 分配器 |

## 快速开始 {#quick-start}

编解码一个 HTTP/2 HPACK 头部块，并将客户端流状态机从 `Idle` 推进至 `Closed`：

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## 连接序言 {#connection-preface}

每个 HTTP/2 连接在 ALPN 协商的 TLS（`h2`）握手完成后，客户端都必须立即发送以下精确的 24 个字节（RFC 9113 §3.4）：

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// 在 TcpStream 上使用 write_all_bytes(&PREFACE).await（TlsStream 暴露了 async write_all）。
// 辅助函数 read_exact_24 从传输读取 24 字节，并将 I/O 错误映射为 Http2Error.IoFailure。
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

在序言之后，对端双方各自发送一个 `SETTINGS` 帧；`SETTINGS` 帧是强制性的，且必须出现在任何其他帧类型之前。

## 帧处理管线 {#frame-pipeline}

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

一个最小帧循环示例（其中 `read_exact_9`、`read_exact_owned` 与 `send_settings_ack` 是将 I/O 错误映射为 `Http2Error.IoFailure` 的传输辅助函数）：

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK 解码 + StreamFsm 步进 + 应用分派。
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // 流控记账 + 请求体组装。
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING、WINDOW_UPDATE、RST_STREAM、PRIORITY、CONTINUATION、UnknownFrame
            },
        }
    }
}
```

## 帧类型（`Http2Frame`，RFC 9113 §6） {#frame-types-http2frame-rfc-9113-6}

| `Http2Frame` 变体 | `FrameType` 线字节 | 用途 | 合法流 ID |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | 应用载荷；受流量控制 | stream ≠ 0 |
| `HeadersFrame` | `0x1` | 请求/响应头部块分片 | stream ≠ 0 |
| `PriorityFrame` | `0x2` | 建议性优先级（在 RFC 9113 中已弃用） | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | 终止单个流 | stream ≠ 0 |
| `SettingsFrame` | `0x4` | 连接参数或 ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | 服务端推送预留 | stream ≠ 0 |
| `PingFrame` | `0x6` | 保活 / RTT 探测（8 字节不透明载荷） | stream = 0 |
| `GoAwayFrame` | `0x7` | 优雅关闭连接 | stream = 0 |
| `WindowUpdateFrame` | `0x8` | 流控信用增量 | 0 或流 ID |
| `ContinuationFrame` | `0x9` | `HEADERS` / `PUSH_PROMISE` 的延续分片 | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | 原始保留未识别的扩展帧 | 任意合法 31 位 ID |

到达错误流 ID 的帧会表现为带有 `ErrorCode.PROTOCOL_ERROR` 的 `Http2Error.ConnectionError`——依据 RFC 9113 §5.1，`stream 0` 保留给连接级帧使用，不能承载请求或响应数据。`Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` 会在向 `out` 追加任何字节之前校验流 ID、载荷边界与优先级依赖关系。

## `SettingId` 与 `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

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

| 参数 | RFC 默认值 | `Settings.apply` 强制执行的边界 |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | 无符号 32 位整数，无硬性上界 |
| `ENABLE_PUSH` | `1`（`true`） | `0` 或 `1` —— 其他任何值均返回 `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF`（无限制） | `0` 表示禁用新建流（合法） |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1`（`0x7FFFFFFF`）；溢出返回 `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384`（`2¹⁴`）至 `16777215`（`2²⁴ − 1`）；越界返回 `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF`（无限制） | 建议性上限 —— 对端仍可发送更大的头部列表 |

`Settings.apply(id, value)` 执行上述边界检查并在违规时返回 `Http2Error.ConnectionError`，使行为异常的对端无法静默破坏连接状态。依据 RFC 9113 §6.5.2，未知的 `SettingId` 值会被忽略。

## HPACK（`core.net.http2.hpack`） {#hpack-core-net-http2-hpack}

HPACK 将一组头部字段序列编码为如下线格式表示：

| 形式 | 前缀 | RFC 7541 章节 | 用途 |
| --- | --- | --- | --- |
| 索引头部字段 | `0b1xxxxxxx` | §6.1 | 引用静态表或动态表条目 |
| 带增量索引的字面量 | `0b01xxxxxx` | §6.2.1 | 输出并插入动态表 |
| 不带索引的字面量 | `0b0000xxxx` | §6.2.2 | 仅输出，不插入动态表 |
| 永不索引的字面量 | `0b0001xxxx` | §6.2.3 | 仅输出；代理必须保留永不索引编码（用于敏感凭据） |
| 动态表大小更新 | `0b001xxxxx` | §6.3 | 缩小或扩大解码器的动态表 |

### 编码器 / 解码器配对 {#encoder-decoder-pair}

在连接的每个方向上各保留一个 `HpackEncoder` 与一个 `HpackDecoder`。在下方示例中，第一个头部进入动态表，而第二个使用永不索引表示：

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

解码器按线序返回各个字段。每个字段的 `name()` 与 `value()` 借用其文本。无效索引产生 `HpackError.InvalidIndex`。

### 动态表大小管理 {#dynamic-table-sizing}

动态表初始大小为 `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` 字节。调用 `decoder.set_max_table_size(size)` 会更新允许的上限，并在 `size` 小于当前表上限时立即缩小动态表；当对端在头部块中发出 §6.3 动态表大小更新指令时，活动表的大小才会增大。编码器通过 `schedule_resize(new_max)` 调度大小变更，在下一个编码的头部块之前发出 §6.3 大小更新指令。

每个条目占用 `name.len() + value.len() + 32` 字节。插入大于当前最大容量的条目会清空动态表，同时仍正常输出已解码的头部字段。

### Huffman 编解码器（`core.net.http2.huffman`） {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` 暴露了 RFC 7541 §5.2 / 附录 B 的 Huffman 字符串编码与有界解码（与 `core.net.h3` 的 QPACK 共享）：

| 函数 / 类型 | 签名 / 变体 | 语义 |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | 向 `out` 追加一个带 EOS 填充的 Huffman 编码字符串 |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | 包含末尾 EOS 前缀填充在内的精确编码字节长度 |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | 最多向 `out` 追加 `max_output` 个解码后的八位字节并返回追加字节数；出错时保持 `out` 不变 |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | 拒绝非 EOS 或 `> 7` 位填充、显式 EOS 符号以及超出 `max_output` 的输出（`Display`、`Debug`、`PartialEq`、`Eq`） |

## 静态表（`core.net.http2.static_table`） {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` 返回 `Maybe<HpackStaticEntry>`。索引 `1` 至 `61` 对应 RFC 7541 附录 A 中从 `:authority` 到 `www-authenticate` 的条目；其他任何索引均返回 `Maybe.None`。`name()` 与 `value()` 均借用静态文本。在与 `Http2DynamicTable.lookup` 联合查找时，索引 `62` 选中最新的动态条目。

## 流状态机（`core.net.http2.stream`） {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // 客户端流 ID 为奇数
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

非法状态转换会表现为 `StreamTransitionError.InvalidTransition { state, event }`；连接驱动器会依据严重程度将其转换为流级别的 `RST_STREAM`（带 `PROTOCOL_ERROR`）或连接级别的 `GOAWAY`（RFC 9113 §5.4）。

### 流 ID 分配 {#stream-id-allocation}

| 角色 | 奇偶性 | 辅助函数 |
| --- | --- | --- |
| 客户端发起 | 奇数 | `next_client_stream_id(current) -> Maybe<UInt32>` |
| 服务端推送 | 偶数 | `next_server_stream_id(current) -> Maybe<UInt32>` |

当 31 位 ID 空间（`0x7FFFFFFF`）耗尽后，两者均返回 `Maybe.None`——驱动器随后必须发送 `GOAWAY` 并关闭连接（RFC 9113 §5.1.1）。

## 错误模型（`core.net.http2.error`） {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### `ErrorCode` 常量（RFC 9113 §7） {#errorcode-constants-rfc-9113-7}

| 十六进制 | 常量 | 含义 |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | 正常关闭 |
| `0x01` | `PROTOCOL_ERROR` | 通用协议违规 |
| `0x02` | `INTERNAL_ERROR` | 对端内部错误 |
| `0x03` | `FLOW_CONTROL_ERROR` | 窗口记账不一致 |
| `0x04` | `SETTINGS_TIMEOUT` | `SETTINGS` ACK 超时未收到 |
| `0x05` | `STREAM_CLOSED` | 在已关闭的流上收到帧 |
| `0x06` | `FRAME_SIZE_ERROR` | 帧大小超出 `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | 服务端拒绝处理流——可安全重试 |
| `0x08` | `CANCEL` | 不再需要该请求 |
| `0x09` | `COMPRESSION_ERROR` | HPACK 状态损坏——连接致命错误 |
| `0x0A` | `CONNECT_ERROR` | `CONNECT` 隧道失败 |
| `0x0B` | `ENHANCE_YOUR_CALM` | 准入控制——退避限流（也与 `ExcessiveRstStream` 配对使用） |
| `0x0C` | `INADEQUATE_SECURITY` | TLS 参数安全性过弱 |
| `0x0D` | `HTTP_1_1_REQUIRED` | 对端无法在此请求上使用 HTTP/2 |

`connection_error(code, reason)` 与 `stream_error(stream_id, code, reason)` 通过将原始 `UInt32` 错误码包装进 `ErrorCode.new` 并克隆 `reason` 来构造 `ConnectionError` 与 `StreamError` 值。

## 流量控制 {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE`（`65535`）限定了每一端在收到 `WINDOW_UPDATE` 之前可以发送多少 `DATA` 数据。每个 `DATA` 帧都会同时扣减流级窗口与连接级窗口；窗口降至负值属于 `FLOW_CONTROL_ERROR`。线路层负责追踪并校验帧原语；基于带宽时延积（BDP）的窗口自动调优与逐流调度归属于连接驱动层（例如 `core.net.weft.http2`）。

## 已知限制 {#known-limitations}

- 未实现 RFC 7540 §5.3 的优先级依赖树（在 RFC 9113 中已被弃用，改为可扩展优先级）。
- 自动 BDP 窗口调优与完整连接多路复用位于本线路层模块之上。
- ALPN 协商（`h2`）由 `core.net.tls` 处理并传入 HTTP/2 驱动器。

## 状态 {#status}

| 子模块 | 状态 | 一致性测试套件 |
| --- | --- | --- |
| `core.net.http2`（伞形模块） | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## 另请参阅 {#see-also}

- [`core.net.http3` / `core.net.h3`](/zh/docs/stdlib/net/http3/) —— 共享 Huffman 码表与静态表模型的 HTTP/3 + QPACK。
- [`core.net.tls13`](/zh/docs/stdlib/net/tls/) —— 协商 `h2` ALPN 标识符的 TLS 1.3 握手。
- [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) —— 集成 HTTP/2 连接的 HTTP 服务端框架。
- [`core.compress`](/zh/docs/stdlib/compress) —— 载荷压缩位于 HTTP/2 帧层之上，而非 HPACK 内部。
