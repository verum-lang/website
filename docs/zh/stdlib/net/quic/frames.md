---
sidebar_position: 2
title: "QUIC 帧 (RFC 9000 §19)"
description: "core.net.quic.frame 中每一种 QUIC 帧类型的逐字节精确线格式布局与分类。"
status: partial
status_detail: "core.net.quic.frame、core.net.quic.ack_ranges 与 core.net.quic.connection_sm.stream_assembler 连同伞形 core-tests/net/quic 测试套件均具备部分解释器一致性覆盖；完整载荷编解码与原生 AOT 对等性仍另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/zh/docs/stdlib/net/quic/frames"
---

# QUIC 帧 — RFC 9000 §19 {#quic-frames-rfc-9000-19}

每个 QUIC 数据包都承载一个帧序列。帧编解码器位于 `core.net.quic.frame`，公开一个包含 24 个变体的 `QuicFrame` 和类型。变体数量与 RFC 类型码数量不同，因为部分线缆类型码共用同一变体（`AckFrame` 覆盖 `0x02`/`0x03`，`StreamFrame` 覆盖 `0x08`–`0x0F`，`Datagram` 覆盖 `0x30`/`0x31`），而方向性概念则拆分为不同变体（`MaxStreamsBidi`/`MaxStreamsUni`、`StreamsBlockedBidi`/`StreamsBlockedUni`、`ConnectionCloseTransport`/`ConnectionCloseApplication`）。

每一帧按如下格式序列化：

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`、`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` 与 `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` 负责序列化与解析。解码失败返回 `FrameError`（`Truncated`、`InvalidType(UInt64)`、`InvalidValue(Text)` 或 `VarintFailure`）。

## 快速开始 {#quick-start}

在纯 Verum 中对 RFC 9000 `MAX_DATA` 帧执行往返编解码：

```verum
mount core.net.quic.frame.{QuicFrame, encode_frame, decode_frame};

fn main() {
    let f = QuicFrame.MaxData(1_048_576_u64);
    let mut wire: List<Byte> = [];
    encode_frame(&f, &mut wire);
    let (decoded, next_pos) = decode_frame(wire.as_slice(), 0).unwrap();
    assert_eq(next_pos, wire.len());
    match decoded {
        QuicFrame.MaxData(limit) => assert_eq(limit, 1_048_576_u64),
        _ => panic("expected MaxData frame"),
    }
    print(f"quic frame ok: {wire.len()} bytes\n");
}
```

## 帧目录 {#frame-catalogue}

| 类型 | 名称 | 触发 ACK | 探测帧 | 规范 |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | 是 | RFC 9000 §19.1 |
| `0x01` | `PING` | 是 | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | 是 | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | 是 | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | 是 | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | 是 | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM`（8 种标志组合） | 是 | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | 是 | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | 是 | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS`（双向/单向） | 是 | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | 是 | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | 是 | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED`（双向/单向） | 是 | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | 是 | 是 | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | 是 | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | 是 | 是 | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | 是 | 是 | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE`（传输层） | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE`（应用层） | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | 是 | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM`（无长度 / 带长度） | 是 | — | RFC 9221 |

`QuicFrame` 暴露三个谓词：`is_ack_eliciting()`（在 `max_ack_delay` 内驱动对端履行 ACK 义务）、`is_probing()`（依据 RFC 9000 §9.1 允许在未验证路径上传输）以及 `is_flow_controlled()`（仅对 `StreamFrame` 为 `true`）。

## 变长整数编码 {#variable-length-integer-encoding}

RFC 9000 中每个标有 `(i)` 的帧字段均为 QUIC 变长整数（§16）。首字节的高两位决定了编码后的字节宽度：

| 前缀 | 长度 | 取值范围 |
| :---: | :---: | --- |
| `00` | 1 字节 | `0 ..= 63` |
| `01` | 2 字节 | `0 ..= 16,383` |
| `10` | 4 字节 | `0 ..= 2³⁰ − 1` |
| `11` | 8 字节 | `0 ..= 2⁶² − 1` |

编解码器位于 `core.encoding.varint`（`quic_encode`、`quic_encode_into`、`quic_decode`）：

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

fn decode_rfc9000_varints() {
    // RFC 9000 §A.1: 0x25 -> 37
    let b1: List<Byte> = [0x25_u8];
    let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
    assert_eq(v1, 37_u64);

    // 0x7b 0xbd -> 15_293
    let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
    let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
    assert_eq(v2, 15_293_u64);

    // 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c -> 151_288_809_941_952_652
    let b8: List<Byte> = [
        0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
        0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
    ];
    let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
    assert_eq(v8, 151_288_809_941_952_652_u64);
}
```

## `STREAM` 帧类型字节 {#stream-frame-type-byte}

`STREAM`（§19.8）将三个标志位压缩在类型字节的低位中：

```text
Type = 0b00001OLF 其中
  O = OFF 位（存在 offset 字段）
  L = LEN 位（存在 length 字段）
  F = FIN 位（该流上的最后一帧）
```

`encode_frame` 总是置位 `L`（以便在同一数据包中安全地合并多个帧），当且仅当 `offset > 0` 时置位 `O`，并依据 `fin` 置位 `F`：

| 类型 | 条件 |
| :---: | --- |
| `0x0A` | `offset == 0`，`fin == false` |
| `0x0B` | `offset == 0`，`fin == true` |
| `0x0E` | `offset > 0`，`fin == false` |
| `0x0F` | `offset > 0`，`fin == true` |

线格式 `0x08`、`0x09`、`0x0C` 与 `0x0D`（`LEN` 为 0 —— 帧延伸至数据包末尾）可被 `decode_frame` 接受。

在 `core.net.quic.connection_sm.stream_assembler` 中，`assemble_stream_frames`（与 `AssemblyBudget.from_caps` 配对使用）会将完整编码后的帧大小计入数据包容量与拥塞窗口，而仅将新发出的应用字节计入连接级流控信用。即使数据信用为零，只要头部能装入数据包，已关闭的流仍可发出一个空的 `FIN` 帧。

## `ACK` 帧布局 {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // 第一段区间的长度
    ACK Range (..) ... ,       // (gap, range_length) 对
    [ECN Counts (..)],         // 当 Type == 0x03 时包含三个 varint
}
```

各区间按包号降序排列，满足 `prev.smallest = curr.largest + gap + 2`（§19.3.1）。`AckRanges`（`core.net.quic.ack_ranges`）在每次调用 `insert_pn` 时均维持互不重叠、严格降序且间隔 ≥ 2 的区间（可通过 `is_valid()` 检查）。

## `CONNECTION_CLOSE` {#connectionclose}

两个不同的类型字节区分传输层关闭与应用层关闭（RFC 9000 §19.19）：

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

两个变体均不触发 ACK（§13.2.1）。`core.net.quic.error.TransportErrorCode` 定义了 17 个已注册传输错误码（`0x00` 至 `0x10`）以及用于传递 TLS 警报的 `CRYPTO_ERROR_BASE = 0x0100`。

## `DATAGRAM`（RFC 9221） {#datagram-rfc-9221}

```text
0x30: type || data                 (消耗数据包剩余部分)
0x31: type || length(i) || data    (显式长度，可安全合并)
```

对端支持情况通过传输参数 `max_datagram_frame_size`（`0x20`）通告。

## 另请参阅 {#see-also}

- [`core.net.quic` 概览](/zh/docs/stdlib/net/quic/) —— 模块地图与一致性状态。
- [QUIC 数据包](/zh/docs/stdlib/net/quic/packets) —— 已编码帧如何被封装与保护。
- [QUIC 恢复](/zh/docs/stdlib/net/quic/recovery) —— `AckRanges` 以及对触发 ACK 帧的丢包检测处理。
