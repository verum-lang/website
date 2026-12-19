---
sidebar_position: 2
title: "HTTP/3 帧（RFC 9114 §7）"
description: "请求流、响应流与控制流上每种 HTTP/3 帧类型的精确字节线缆布局。"
locale: "zh"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "221f2015c3d103a5"
slug: "/zh/docs/stdlib/net/http3/frames"
---

# HTTP/3 帧 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

每个 HTTP/3 帧都具有如下通用结构：

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint：载荷字节数
    Frame Payload (..),
}
```

帧通过以下流传输：

- **控制流** —— 服务端发起的单向流 0x03；承载 SETTINGS、CANCEL_PUSH、GOAWAY、MAX_PUSH_ID。
- **请求 / 响应流** —— 双向流 0x00–0xFFFFFFFC；承载 DATA、HEADERS、PUSH_PROMISE。
- **推送流** —— 服务端发起的单向流 0x01；承载 HEADERS、DATA。

Type 和 Length 均为 QUIC 变长整数（varint，§16）。请求流或控制流上的未知帧类型**必须**被忽略（§7.2.8）。来自 RFC 8701 的 GREASE 帧类型 `0x1F × N + 0x21` 正是用来检验这一规范遵守情况。

## 帧目录 {#frame-catalogue}

| 类型 | 名称 | 控制流 | 请求流 | 语义 |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | 主体字节流 |
| 0x01 | `HEADERS` | — | ✓ | QPACK 编码的字段节 |
| 0x03 | `CANCEL_PUSH` | ✓ | — | 拒绝服务端推送（push_id varint） |
| 0x04 | `SETTINGS` | ✓ | — | 参数列表（id、value）varint 对 |
| 0x05 | `PUSH_PROMISE` | — | ✓ | 服务端推送通告（push_id + headers） |
| 0x07 | `GOAWAY` | ✓ | — | 优雅关闭（stream_id 或 push_id） |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | 提升推送配额（max_push_id） |
| 任意 | `ReservedFrame` | 两者皆可 | 两者皆可 | 透传，按 §7.2.8 忽略 |

## SETTINGS 帧体（§7.2.4） {#settings-frame-body-7-2-4}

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

已注册的标识符：

| ID | 名称 | 默认值 | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | 未指定 | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0（关闭） | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0（关闭） | RFC 9297 |

`H3Settings.defaults()` 省略了标识符 0x06。如需通告有限的最大未压缩字段节大小，请调用 `with_field_section_limit(n)`。零值会被显式编码。大于 2⁶² − 1 的值会返回 `H3Error.SettingOutOfRange`，因为它们无法装入 QUIC 变长整数。当对端省略该设置时，`field_section_limit()` 返回 `Maybe.None`；当对端提供了值时，返回 `Maybe.Some(n)`。[RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2)

当 `qpack_max_table_capacity=4`、`max_field_section_size=8` 时，SETTINGS 的精确字节布局为：

```
[0x04]        ← SETTINGS 类型
[0x04]        ← 长度 = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

参见 [`frame_encode_kat`](#references) 与 [`settings_codepoints`](#references)。

## 帧合法性（§7.2） {#frame-legality-7-2}

| 帧 | 在控制流上 | 在请求流上 | 在推送流上 |
|-------|:---:|:---:|:---:|
| DATA | ✗ | ✓ | ✓ |
| HEADERS | ✗ | ✓ | ✓ |
| CANCEL_PUSH | ✓ | ✗ | ✗ |
| SETTINGS | 仅首个帧 | ✗ | ✗ |
| PUSH_PROMISE | ✗ | ✓（客户端 → 服务端） | ✗ |
| GOAWAY | ✓ | ✗ | ✗ |
| MAX_PUSH_ID | ✓ | ✗ | ✗ |
| ReservedFrame | ✓ | ✓ | ✓ |

该 ADT 通过两个谓词方法表达这一约束：

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

错误流上的非法帧会触发 `H3Error.FRAME_UNEXPECTED`。

## 连接建立 {#connection-establishment}

控制流上的第一个字节必须是流类型前缀（控制流对应的 varint 为 `0x00`），紧随其后的是一个 SETTINGS 帧：

```
[0x00]                                ← 控制流类型（varint）
[0x04] [len] [settings entries...]    ← SETTINGS 帧
[后续控制帧...]
```

其他由服务端发起的单向流：

- **QPACK 编码器流** —— 类型 `0x02`
- **QPACK 解码器流** —— 类型 `0x03`

客户端会发出对应角色的自身编码器 / 解码器流。参见 [QPACK](./qpack)。

## 服务端推送流程 {#server-push-flow}

客户端通过通告 `MAX_PUSH_ID` 允许推送；服务端在请求流上发送引用被推送资源 `push_id` 的 PUSH_PROMISE；随后服务端打开一条推送单向流，承载响应头与响应体。

PUSH_PROMISE 线缆格式：

```
[0x05]                          ← 类型
[length]                        ← varint：push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← QPACK 字段节
```

流量控制：

- `CANCEL_PUSH(push_id)` —— 任一方拒绝尚未完成的推送。
- `MAX_PUSH_ID(id)` —— 客户端提高服务端的推送配额上限。

参见[服务端推送](./server-push)。

## GOAWAY {#goaway}

控制流上的优雅关闭信号。载荷为单个 varint：

- **来自服务端：** 服务端将处理的最后一个 `stream_id`。
- **来自客户端：** 客户端将接受的最后一个 `push_id`。

高于该 ID 的后续流必须使用 `H3_REQUEST_CANCELLED` 重置。

## 参考文献 {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
