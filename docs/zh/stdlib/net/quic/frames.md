---
sidebar_position: 2
title: QUIC 帧 (RFC 9000 §19)
description: core.net.quic.frame 中每一种 QUIC 帧类型的逐字节精确线格式布局与分类。
locale: "zh"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/zh/docs/stdlib/net/quic/frames"
---

# QUIC 帧 — RFC 9000 §19 {#quic-frames-rfc-9000-19}

每个 QUIC 数据包都承载一个帧序列。帧层位于 `core.net.quic.frame`（`core/net/quic/frame.vr`），公开一个包含 24 个变体的 `QuicFrame` 和类型。变体数量与 RFC 类型码数量不同，因为部分线缆类型码共用同一变体（`AckFrame` 覆盖 `0x02`/`0x03`，`StreamFrame` 覆盖 `0x08`–`0x0F`，`Datagram` 覆盖 `0x30`/`0x31`），而某些概念则拆分为不同变体（`MaxStreamsBidi` / `MaxStreamsUni`、`StreamsBlockedBidi` / `StreamsBlockedUni`、`ConnectionCloseTransport` / `ConnectionCloseApplication`）。最后一个变体是源自 RFC 9221 的 `Datagram`。每一帧按如下格式序列化：

```
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`、`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` 和 `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` 负责线格式序列化与解析；解码失败时返回 `FrameError`（`Truncated`、`InvalidType(UInt64)`、`InvalidValue(Text)` 或 `VarintFailure`）。

## 帧目录 {#frame-catalogue}

| 类型 | 名称 | 触发 ACK | 探测帧 | 章节 | KAT |
|-----:|------|:--------:|:------:|------|-----|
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
| 0x1C | `CONNECTION_CLOSE` (transport) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (app) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM`（无长度 / 带长度） | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

“触发 ACK”列决定对等方是否必须在 `max_ack_delay` 内发送 ACK。“探测帧”标记可以在尚未验证的路径上传输的帧（RFC 9000 §9.1）。`QuicFrame` 在 `core/net/quic/frame.vr` 中公开了三个谓词：`is_ack_eliciting()`、`is_probing()` 和 `is_flow_controlled()`（仅对 `StreamFrame` 为 `true`）。

## 变长整数编码 {#variable-length-integer-encoding}

RFC 9000 中标有 `(i)` 的所有帧字段都是 QUIC 变长整数（§16）。首字节的高 2 位编码总字节数：

| 前缀 | 长度 | 取值范围 |
|:----:|:----:|----------|
| `00` | 1 字节 | 0 ..= 63 |
| `01` | 2 字节 | 0 ..= 16,383 |
| `10` | 4 字节 | 0 ..= 2³⁰ − 1 |
| `11` | 8 字节 | 0 ..= 2⁶² − 1 |

该原语位于 `core.encoding.varint`，提供 `quic_encode`、`quic_encode_into` 和 `quic_decode`。RFC 9000 §A.1 中的每个示例均覆盖在 [`varint_examples_errors_kat`](#references) 中：

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let b1: List<Byte> = [0x25_u8];
let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
assert(v1 == 37_u64);

// 0x7b 0xbd → 15_293
let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
assert(v2 == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let b8: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
assert(v8 == 151_288_809_941_952_652_u64);
```

## STREAM 帧类型字节 {#stream-frame-type-byte}

`STREAM`（§19.8）在类型字节本身中编码了三个标志位：

```
Type = 0b00001OLF   其中
  O = OFF 位（存在偏移量字段）
  L = LEN 位（存在长度字段）
  F = FIN 位（该流的最后一帧）
```

`core.net.quic.frame.encode_frame` 始终设置 `L`，当且仅当 `offset > 0` 时设置 `O`，并按帧的 `fin` 字段设置 `F`。由此产生的类型字节取值如下：

| 类型 | 条件 |
|:----:|------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

`0x08`、`0x09`、`0x0C` 和 `0x0D` 在线缆上是合法的（清除 `LEN` 位，长度由外层数据包推导），并且被 `decode_frame` 接受。`encode_frame` 仅生成设置了 `L` 的形式，以便在同一数据包中合并多个帧。

在 `core.net.quic.connection_sm.stream_assembler` 中，`assemble_stream_frames`（与 `AssemblyBudget.from_caps` 配合使用）会将完整编码后的帧计入数据包空间与拥塞窗口。只有新发出的应用字节才会消耗连接级流量控制额度。只要头部装得下，已关闭的流即使在零数据额度下也可以发送空 `FIN`。新帧从下一个未发送偏移开始，返回的游标指向最后发出帧的流之后的下一条流。

## ACK 帧布局 {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← 第一个范围的长度
    ACK Range (..) ... ,       ← (gap, range_length) 对
    [ECN Counts (..)],         ← type = 0x03 时的三个变长整数
}
```

范围按数据包编号降序存储。范围 `i` 与范围 `i + 1` 之间的间隙满足 `prev.smallest = curr.largest + gap + 2`（§19.3.1）。当且仅当 Type = `0x03` 时存在 `ECN Counts` 尾部，承载 ECT(0)、ECT(1) 和 CE 三个变长整数计数器。

`AckRanges`（`core.net.quic.ack_ranges`）封装了 `List<AckRange>`，使每次 `insert_pn` 调用都保持互不重叠、严格降序且间隙 ≥ 2 的区间（运行时通过 `is_valid()` 检查，其两两排序、单元素以及相邻合并步骤已在 `v3_ackranges_theorem.vr` 中通过 `verum verify` 形式化验证）。

## CONNECTION_CLOSE {#connectionclose}

两个不同的类型字节分别编码传输层与应用层错误（§19.19 / §19.20）：

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

传输变体中的 `frame_type` 字段标识触发错误的源帧类型（`0` 表示通用错误）。两种变体均不触发 ACK（§13.2.1）——对等方不得对 `CONNECTION_CLOSE` 发送 ACK。`core.net.quic.error.TransportErrorCode` 编录了 17 个已注册的传输错误码（`0x00` 至 `0x10`）以及用于中继 TLS 告警的 `CRYPTO_ERROR_BASE = 0x0100`。

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

两个类型字节区分无长度前缀与带长度前缀的数据报帧：

```
0x30: type | data（占用数据包剩余部分）
0x31: type | length(i) | data
```

当数据报不是数据包中的最后一帧时使用带长度形式（`with_length: true`）；无长度形式更轻巧，但必须位于末尾。对等方的支持通过传输参数 `max_datagram_frame_size`（`0x20`）宣告。

## 参考 {#references}

参考 KAT 与规范文件：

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
