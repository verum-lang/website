---
sidebar_position: 2
title: QUIC 帧 (RFC 9000 §19)
description: core.net.quic.frame 中每一种 QUIC 帧类型的逐字节精确线格式布局与分类。
locale: "zh"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "9d927c0af3db9d76"
slug: "/zh/docs/stdlib/net/quic/frames"
---

# QUIC 帧 — RFC 9000 §19 {#quic-frames-rfc-9000-19}

每个 QUIC 数据包都承载一个帧序列。帧层位于 `core.net.quic.frame`，导出一个包含 24 个变体的 `QuicFrame` 和类型（`core/net/quic/frame.vr:169`）。变体数量并非 RFC 类型码的数量：多个类型码共用同一个变体（`AckFrame` 覆盖 0x02/0x03），而一个概念也可能拆分为多个变体（`MaxStreamsBidi` / `MaxStreamsUni`、`ConnectionCloseTransport` / `ConnectionCloseApplication`）。最后一个是源自 RFC 9221 的 `Datagram`。每个帧按如下格式序列化：

```
Type (QUIC varint) || [frame-specific fields]
```

## 帧目录 {#frame-catalogue}

| 类型 | 名称 | 触发 ACK | 探测 | 章节 | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM`（8 种标志组合） | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS` (bidi/uni) | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED` (bidi/uni) | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE` (传输) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (应用) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM`（无长度 / 带长度） | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

“触发 ACK”（Ack-eliciting）列决定了对端是否必须在 `max_ack_delay` 内发送 ACK。“探测”（Probing）标记了允许（MAY）在尚未完成验证的路径上传输的帧（RFC 9000 §9.1）。这两个属性均作为公共谓词提供在 `QuicFrame` 上：`QuicFrame.is_ack_eliciting()` 与 `QuicFrame.is_probing()`（`core/net/quic/frame.vr:205`, `:216`）。

## 变长整数编码 {#variable-length-integer-encoding}

RFC 9000 中每个标有 `(i)` 的帧字段都是一个 QUIC 变长整数 (§16)。首字节的高 2 位编码了总长度：

| 前缀 | 长度 | 取值范围 |
|:------:|:------:|-------------|
| `00` | 1 字节 | 0 ..= 63 |
| `01` | 2 字节 | 0 ..= 16,383 |
| `10` | 4 字节 | 0 ..= 2³⁰ − 1 |
| `11` | 8 字节 | 0 ..= 2⁶² − 1 |

该原语位于 `core.encoding.varint`，名为 `quic_encode` / `quic_decode`。RFC 9000 §A.1 中的每个示例都在 [`varint_examples_errors_kat`](#references) 中得到了逐字节精确固定测试：

```verum
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let (v, _) = quic_decode(&[0x25_u8], 0).unwrap();
assert(v == 37_u64);

// 0x7b 0xbd → 15293
let (v, _) = quic_decode(&[0x7B_u8, 0xBD_u8], 0).unwrap();
assert(v == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let wire: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v, _) = quic_decode(wire.as_slice(), 0).unwrap();
assert(v == 151_288_809_941_952_652_u64);
```

## STREAM 帧类型字节 {#stream-frame-type-byte}

`STREAM` (§19.8) 在类型字节本身中编码了三个标志位：

```
Type = 0b00001OLF   其中
  O = OFF 位（存在 offset 字段）
  L = LEN 位（存在 length 字段）
  F = FIN 位（该流上的最后一个帧）
```

`core.net.quic.frame.encode_frame` 始终置位 `L`，当且仅当 `offset > 0` 时置位 `O`，并根据帧的 `fin` 字段置位 `F`。由此产生的类型字节值为：

| 类型 | 条件 |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

值 0x08、0x09、0x0C、0x0D 在线格式上同样合法（LEN 位清零——长度由外层数据包推导）。warp 仅发出置位了 `L` 的形式，因为它会在每个数据包中合并多个帧。

`assemble_stream_frames` 会将完整的已编码帧计入数据包空间和拥塞窗口。只有新的应用字节才消耗连接的流量控制额度。当标头可以容纳时，即使数据额度为零，已关闭的流也可以发送一个空的 FIN。新帧从下一个未发送偏移量开始。返回的游标会选择刚发出帧的流之后的下一个流。

## ACK 帧布局 {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← 首段范围的长度
    ACK Range (..) ... ,       ← (gap, range_length) 对
    [ECN Counts (..)],         ← 当 type = 0x03 时包含三个变长整数
}
```

范围按 PN 降序存储。范围 `i` 与范围 `i+1` 之间的间隔满足 `prev.smallest = curr.largest + gap + 2` (§19.3.1)。当且仅当 Type = 0x03 时存在 `ECN Counts` 尾部，它携带分别用于 ECT(0)、ECT(1) 和 CE 计数器的三个变长整数。

`AckRanges` 是一个精化类型的 `List<AckRange>`，其中每次 `insert_pn` 调用序列都由 SMT 层证明保持不重叠、严格降序且间隔 ≥ 2（V3 定理）。

## CONNECTION_CLOSE {#connectionclose}

两种不同的类型字节分别编码传输级与应用级错误 (§19.19 / §19.20)：

```
Transport (0x1C):  type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

传输变体上的 `frame_type` 字段标识触发该错误的源帧（0 = 通用）。两个变体均不触发 ACK (§13.2.1)——对端绝不能（MUST NOT）ACK `CONNECTION_CLOSE`。`core.net.quic.error.TransportErrorCode` 编目了 17 个已注册的传输错误，以及用于中继 TLS 警报的 `CRYPTO_ERROR_BASE = 0x0100` 范围。

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

两个类型字节用于区分无长度与带长度前缀的数据报：

```
0x30: type | data（消耗数据包剩余部分）
0x31: type | length(i) | data
```

当数据报不是数据包中的最后一个帧时，请使用带长度形式；无长度形式更轻量，但必须位于末尾。`max_datagram_frame_size`（传输参数 0x20）用于通告对端支持。

## 参考资料 {#references}

KAT 文件，全部通过类型检查：

- `vcs/specs/L2-standard/net/quic/ack_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/ack_frame_large_values_kat.vr`
- `vcs/specs/L2-standard/net/quic/crypto_stream_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/stream_frame_large_varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/flow_control_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/misc_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_retire_cid_frame_kat.vr`
- `vcs/specs/L2-standard/net/quic/connection_close_datagram_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_token_datagram_surface.vr`
- `vcs/specs/L2-standard/net/quic/varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/varint_examples_errors_kat.vr`
- `vcs/specs/L2-standard/net/quic/frame_type_codepoints.vr`
