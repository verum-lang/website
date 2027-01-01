---
sidebar_position: 2
title: "HTTP/3 帧格式（RFC 9114 §7）"
description: "每一种 HTTP/3 帧类型的线协议布局、流合法性规则、SETTINGS 标识符、单向流前缀以及 GOAWAY 语义。"
status: partial
status_detail: "HTTP/3 帧编解码器与流类型辅助函数已在 core.net.h3.{frame, settings} 中实现，并在 core-tests/net/h3/frame、core-tests/net/h3/settings 与 core-tests/net/h3 中具备部分解释器一致性覆盖；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/zh/docs/stdlib/net/http3/frames"
---

# HTTP/3 帧格式 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

所有 HTTP/3 帧均共享 RFC 9114 §7.1 线协议格式：

```text
HTTP/3 Frame Format {
    Type (i),              // QUIC 变长整数
    Length (i),            // QUIC 变长整数：载荷字节长度
    Frame Payload (..),
}
```

帧承载于三类 QUIC 流上：

- **控制流** —— 以流类型 `0x00` 为前缀的单向流，每个对端开启一次；承载 `SETTINGS`、`CANCEL_PUSH`、`GOAWAY` 与 `MAX_PUSH_ID`。
- **请求/响应流** —— 客户端发起的双向流（ID 为 `4 * N`）；承载 `DATA`、`HEADERS` 以及（服务端发往客户端的）`PUSH_PROMISE`。
- **推送流** —— 服务端发起的单向流，以流类型 `0x01` 后跟 `push_id` 为前缀；承载 `HEADERS` 与 `DATA`。

请求流或控制流上的未知帧类型会按 RFC 9114 §7.2.8 保留为 `H3Frame.ReservedFrame` 并被忽略（包括 GREASE 类型 `0x1F * N + 0x21`）。

## 快速开始 {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // 为控制流添加 0x00 前缀，随后追加 SETTINGS 帧。
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // 先解码单向流前缀，再解码 SETTINGS 帧。
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## 帧目录 {#frame-catalogue}

| 类型 | 名称 | 控制流 | 请求流 | 语义 |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | 是 | 消息体字节流 |
| `0x01` | `HEADERS` | — | 是 | QPACK 编码的字段区段 |
| `0x03` | `CANCEL_PUSH` | 是 | — | 拒绝服务端推送（`push_id` 变长整数） |
| `0x04` | `SETTINGS` | 是 | — | `(id, value)` 变长整数对的参数列表 |
| `0x05` | `PUSH_PROMISE` | — | 是 | 服务端推送通告（`push_id` + 标头） |
| `0x07` | `GOAWAY` | 是 | — | 优雅关闭（`stream_id` 或 `push_id`） |
| `0x0D` | `MAX_PUSH_ID` | 是 | — | 提高服务端推送 ID 上限 |
| 其他 | `ReservedFrame` | 是 | 是 | 被忽略的扩展帧或 GREASE 帧（RFC 9114 §7.2.8） |

`core.net.h3.frame` 围绕 `H3Frame`（`DataFrame`、`HeadersFrame`、`CancelPushFrame`、`SettingsFrame`、`PushPromiseFrame`、`GoawayFrame`、`MaxPushIdFrame`、`ReservedFrame`）提供了 `encode_frame(&H3Frame, &mut List<Byte>)` 与 `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>`。解码错误报告 `H3FrameError`（`Truncated`、`VarintFailure` 或 `InvalidValue(Text)`）。

## `SETTINGS` 帧（`0x04`，§7.2.4） {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

`core.net.h3.frame` 中已注册的标识符（前三项从 `core.net.h3` 重导出）：

| ID | 常量 | 默认值 | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | 未指定 | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0`（关闭） | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0`（关闭） | RFC 9297 |

`H3Settings.defaults()` 省略了 `0x06`。调用 `with_field_section_limit(n)` 可通告有限的未压缩标头大小上限（包括 `0`）；超过 `2⁶² − 1` 的值返回 `H3Error.SettingOutOfRange`。省略时 `field_section_limit()` 返回 `Maybe.None`，提供时返回 `Maybe.Some(n)`。未知标识符保留在 `H3Settings` 内部（其 `extras` 字段为私有），并可通过 `H3Settings.to_entries(&self)` 查看。

带有 `qpack_max_table_capacity = 4` 与 `max_field_section_size = 8` 的 `SETTINGS` 帧示例：

```text
[0x04]        // SETTINGS 类型
[0x04]        // 长度 = 4 字节
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## 流合法性（§7.2） {#stream-legality-7-2}

| 帧 | 控制流 | 请求流 | 推送流 |
| --- | :---: | :---: | :---: |
| `DATA` | 否 | 是 | 是 |
| `HEADERS` | 否 | 是 | 是 |
| `CANCEL_PUSH` | 是 | 否 | 否 |
| `SETTINGS` | 仅限首帧 | 否 | 否 |
| `PUSH_PROMISE` | 否 | 是（服务端发往客户端） | 否 |
| `GOAWAY` | 是 | 否 | 否 |
| `MAX_PUSH_ID` | 是 | 否 | 否 |
| `ReservedFrame` | 是 | 是 | 是 |

`H3Frame` 暴露了 `is_control_stream_legal(&self) -> Bool` 与 `is_request_stream_legal(&self) -> Bool`。放错流类型的帧产生 `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`，重复的 `SETTINGS` 帧产生 `H3Error.SettingsRepeat`；两者均映射至线协议错误码 `H3ErrorCode.H3_FRAME_UNEXPECTED`（`0x0105`）。

## 单向流前缀（§6.2） {#unidirectional-stream-prefixes-6-2}

每个对端均使用变长整数前缀 `0x00` 开启其控制流，随后紧跟 `SETTINGS`：

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // SETTINGS 帧
[后续控制帧...]
```

`UniStreamType`（位于 `core.net.h3.frame` 中的 `encode_stream_type` / `decode_stream_type`）涵盖：

- `0x00` —— 控制流（`STREAM_TYPE_CONTROL`）
- `0x01` —— 推送流（`STREAM_TYPE_PUSH`，后跟 `push_id` 变长整数）
- `0x02` —— QPACK 编码器流
- `0x03` —— QPACK 解码器流

## `GOAWAY`（`0x07`） {#goaway-0x07}

控制流上携带单个变长整数的优雅关闭信号：

- **服务端发往客户端**：服务端将处理的最后一个由客户端发起的请求 `stream_id`。
- **客户端发往服务端**：客户端将接受的最后一个 `push_id`。

超出该阈值的流将被拒绝并返回 `H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）。

## 另请参阅 {#see-also}

- [`core.net.h3` 概览](/zh/docs/stdlib/net/http3/) —— 模块地图与一致性状态。
- [QPACK](/zh/docs/stdlib/net/http3/qpack) —— `HEADERS` 与 `PUSH_PROMISE` 内部的字段区段编码。
- [服务端推送](/zh/docs/stdlib/net/http3/server-push) —— `PUSH_PROMISE`、`MAX_PUSH_ID` 与 `CANCEL_PUSH`。
