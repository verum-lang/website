---
sidebar_position: 2
title: "HTTP/3 帧格式（RFC 9114 §7）"
description: "请求流、响应流与控制流上各类 HTTP/3 帧的精确字节线缆布局。"
locale: "zh"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/zh/docs/stdlib/net/http3/frames"
---

# HTTP/3 帧格式 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

所有 HTTP/3 帧共享如下通用结构：

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC 变长整数
    Length (i),            ← QUIC 变长整数：载荷字节数
    Frame Payload (..),
}
```

帧承载于以下三类流上：

- **控制流（Control stream）** — 通信双方各自仅开启一次的单向流，流类型前缀为 `0x00`；承载 `SETTINGS`、`CANCEL_PUSH`、`GOAWAY` 和 `MAX_PUSH_ID`。
- **请求/响应流（Request / response streams）** — 客户端发起的双向 QUIC 流（流 ID 为 `4 × N`，最大至 `2⁶² − 4`）；承载 `DATA`、`HEADERS` 以及（服务端 → 客户端方向的）`PUSH_PROMISE`。
- **推送流（Push stream）** — 服务端发起的单向流，流类型前缀为 `0x01`，紧随其后为 `push_id` 变长整数；承载 `HEADERS` 和 `DATA`。

Type 与 Length 均为 QUIC 变长整数（RFC 9000 §16）。请求流或控制流上出现的未知帧类型必须被忽略（RFC 9114 §7.2.8）。RFC 8701 中的 GREASE 帧类型 `0x1F × N + 0x21` 即用于检验这一约束。

## 帧目录 {#frame-catalogue}

| 类型 | 名称 | 控制流 | 请求流 | 语义 |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | 消息体字节流 |
| 0x01 | `HEADERS` | — | ✓ | 经 QPACK 编码的字段区 |
| 0x03 | `CANCEL_PUSH` | ✓ | — | 拒绝服务端推送（`push_id` 变长整数） |
| 0x04 | `SETTINGS` | ✓ | — | 参数列表 `(id, value)` 变长整数对 |
| 0x05 | `PUSH_PROMISE` | — | ✓ | 服务端推送预告（`push_id` + 头部） |
| 0x07 | `GOAWAY` | ✓ | — | 优雅关闭（`stream_id` 或 `push_id`） |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | 提升推送额度上限（`max_push_id`） |
| 任意 | `ReservedFrame` | 两者皆可 | 两者皆可 | 透传；依据 RFC 9114 §7.2.8 忽略 |

在 `core.net.h3.frame` 中，`encode_frame(&H3Frame, &mut List<Byte>)` 与 `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` 负责序列化和解析 `H3Frame` 和类型（`DataFrame`、`HeadersFrame`、`CancelPushFrame`、`SettingsFrame`、`PushPromiseFrame`、`GoawayFrame`、`MaxPushIdFrame`、`ReservedFrame`）。解码失败以 `H3FrameError` 表示（`Truncated`、`VarintFailure` 或 `InvalidValue(Text)`）。

## SETTINGS 帧载荷（§7.2.4） {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

已注册的标识符（`core.net.h3.frame` 与 `core.net.h3.settings`）：

| ID | 名称 | 默认值 | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | 未指定 | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0（关闭） | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0（关闭） | RFC 9297 |

`H3Settings.defaults()` 默认省略标识符 `0x06`。如需通告有限的未压缩字段区大小上限，请调用 `with_field_section_limit(n)`。零值会被显式编码。超过 `2⁶² − 1`（`QUIC_VARINT_MAX`）的值无法装入 QUIC 变长整数，将返回 `H3Error.SettingOutOfRange`。当对端省略该设置时，`field_section_limit()` 返回 `Maybe.None`；对端提供了数值时返回 `Maybe.Some(n)`。未知标识符会保留在 `H3Settings.extras` 中。参见 [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2)。

包含 `qpack_max_table_capacity=4`、`max_field_section_size=8` 的 `SETTINGS` 帧精确字节布局：

```
[0x04]        ← SETTINGS 帧类型
[0x04]        ← 长度 = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

参见 [`frame_encode_kat`](#references) 与 [`settings_codepoints`](#references)。

## 帧合法性规则（§7.2） {#frame-legality-7-2}

| 帧类型 | 控制流 | 请求流 | 推送流 |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | 仅限首帧 | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓（服务端 → 客户端） | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

`H3Frame` 类型提供了两个谓词方法：

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

在错误的流上出现非法帧会产生 `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`（重复的 `SETTINGS` 帧会产生 `H3Error.SettingsRepeat`）；两者均映射到线缆应用错误码 `H3ErrorCode.H3_FRAME_UNEXPECTED`（`0x0105`）。

## 连接建立 {#connection-establishment}

每个对等端开启控制流时，先写入流类型前缀（控制流为变长整数 `0x00`），随后紧跟一个 `SETTINGS` 帧：

```
[0x00]                                ← 控制流类型（变长整数）
[0x04] [len] [settings entries...]    ← SETTINGS 帧
[后续控制帧...]
```

其他单向流类型（`UniStreamType`，由 `encode_stream_type` 和 `decode_stream_type` 编解码）：

- **推送流（Push stream）** — 类型 `0x01`（后接 `push_id` 变长整数，由服务端发起）
- **QPACK 编码器流（QPACK encoder stream）** — 类型 `0x02`
- **QPACK 解码器流（QPACK decoder stream）** — 类型 `0x03`

每个端点都会独立发起自己的控制流、编码器流和解码器单向流。参见 [QPACK](./qpack)。

## 服务端推送流程 {#server-push-flow}

客户端通过通告 `MAX_PUSH_ID` 允许服务端推送；服务端在请求流上发送引用被推送资源 `push_id` 的 `PUSH_PROMISE`，随后开启一条推送单向流以传输响应头部与消息体。

`PUSH_PROMISE` 线缆布局：

```
[0x05]                          ← 帧类型
[length]                        ← 变长整数：push_id_len + encoded_headers_len
[push_id]                       ← 变长整数
[encoded_headers ...]           ← QPACK 字段区
```

流控帧：

- `CANCEL_PUSH(push_id)` — 任一方拒绝某个未完成的推送。
- `MAX_PUSH_ID(id)` — 客户端提高服务端的推送允许上限。

参见[服务端推送](./server-push)。

## GOAWAY {#goaway}

控制流上的优雅关闭信号，载荷为单个变长整数：

- **服务端发送：** 服务端将处理的最后一个客户端发起请求的 `stream_id`。
- **客户端发送：** 客户端将接受的最后一个 `push_id`。

编号高于该标识符的后续流将被拒绝，并返回 `H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）。

## 参考实现与测试 {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
