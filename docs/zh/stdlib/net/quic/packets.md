---
sidebar_position: 3
title: "QUIC 数据包（RFC 9000 §17）"
description: "长标头与短标头数据包布局、版本协商、Retry、数据包编号编码以及受保护的构建/接收流水线。"
status: partial
status_detail: "数据包标头编解码器、合并以及 TX/RX/Retry 流水线在 core-tests/net/quic/packet 与 core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry} 中具备部分解释器一致性覆盖；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/zh/docs/stdlib/net/quic/packets"
---

# QUIC 数据包 — RFC 9000 §17 {#quic-packets-rfc-9000-17}

明文数据包编解码器位于 `core.net.quic.packet`，暴露了 `Packet` 和类型（`Long(LongPacket)`、`Short(ShortHeader)`、`VersionNegotiation { .. }`），以及 `parse_long`、`parse_short`、`encode_packet_number_len` 与 `decode_packet_number`（`LongHeader`、`LongBody`、`LongPacket`、`ShortHeader` 与 `Packet.VersionNegotiation` 上的所有字段均对 `core.net.quic.packet` 私有）。将 AEAD 封装与标头保护结合在一起的受保护 TX、RX、合并（coalescing）和 Retry 流水线位于 `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`。

## 快速开始 {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // 检查 QUIC v1 支持以及 RFC 8701 GREASE 版本检测。
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // 在 largest_acked = 0x0001_0000 的条件下截断数据包编号 0x0001_0005。
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // 解码明文 Initial 数据包（1 字节 PN、4 字节 DCID、空 SCID 与空令牌）。
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## 长标头数据包（§17.2） {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [仅 Initial]       |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // PN 字节 + 载荷 + 16 字节 AEAD 标签
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

长标头类型位 `TT` 选择 `LongPacketType`：

| 类型位 | 子类型 | 首字节（去除标头保护后） |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0`（无数据包编号） |

根据 RFC 9000 §17.2，去除标头保护后，保留位 `RR` 必须为 `0`（若为非零位则触发 `TransportErrorCode.PROTOCOL_VIOLATION`；`packet.vr` / `rx.vr` 中目前尚未自动强制执行去除标头保护后的保留位与固定位校验）。

### Initial、Handshake 与 0-RTT（§17.2.2–§17.2.4） {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Initial 数据包携带早期的 `CRYPTO` 与 `ACK` 帧，以及可选的 Retry 或 `NEW_TOKEN` 令牌。以下为带有 4 字节 DCID 的空令牌 Initial 数据包明文布局示例：

```text
0xC0                                       // 首字节，pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // 4 字节 DCID
0x00                                       // 空 SCID
0x00                                       // 空令牌长度
0x04                                       // Length = 4（1 字节 PN + 3 字节载荷）
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // 载荷
```

Handshake 与 0-RTT 数据包使用不含 Token 字段的相同标头布局，仅在类型位与加密密钥上有所不同。

### Retry（§17.2.5） {#retry-17-2-5}

QUIC v1 Retry 数据包携带服务端选定的源 CID、不透明的 Retry 令牌，以及使用 RFC 9001 §5.8 固定密钥与 nonce 计算出的 16 字节 `AEAD_AES_128_GCM` 完整性标签（`core.net.quic.crypto.retry`）：

```text
0xF0..0xFF                                 // 首字节，type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID 长度 + DCID]
[SCID 长度 + SCID]
[Retry 令牌（变长）]
[完整性标签（16 字节）]
```

服务端使用 `core.net.quic.connection_sm.retry.build_server_retry`，客户端使用 `accept_retry`；`accept_retry` 会校验标签并从服务端的 Retry SCID 派生新的 Initial 密钥（[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)）。

### 版本协商（§17.2.1） {#version-negotiation-17-2-1}

当 `Version == 0x00000000`（`VERSION_NEGOTIATION`）时，`parse_long` 解码出包含一系列 4 字节受支持版本号的 Version Negotiation 数据包。`core.net.quic.version` 定义了 `VERSION_1`（`0x00000001`）、`VERSION_2`（`0x6B3343CF`，RFC 9369）与 `VERSION_NEGOTIATION`（`0x00000000`）。`is_supported(v)` 接受 `VERSION_1`；`is_greased(v)` 匹配形如 `0x?A?A?A?A` 的 RFC 8701 GREASE 值。

## 短标头数据包（§17.3） {#short-header-packets-17-3}

1-RTT 数据包在线格式中省略了 DCID 长度（由本地 CID 长度已知）：

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| 目标 CID（dcid_len 字节）             |
| 数据包编号（1..4 字节）               |
| 载荷 (..)                             |
```

- 位 7（`form`）= `0`；位 6（`fixed`）= `1`（除非协商了 GREASE 位，否则必须为 1）。
- 位 5（`spin`）= RFC 9000 §17.4 延迟自旋位。
- 位 4–3（`reserved`）= 去除标头保护后必须为 `0`。
- 位 2（`key_phase`）= 每次 RFC 9001 §6 密钥轮换时翻转。
- 位 1–0（`pn_len - 1`）= 1、2、3 或 4 个 PN 字节。

标头保护会掩码首字节的低 5 位以及 PN 字节，使 form、fixed 与 spin 位保持可观测。

## 数据包编号编码（§17.1） {#packet-number-encoding-17-1}

数据包编号是 62 位整数，在线协议上截断为 1–4 字节。`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` 选择最短的无歧义编码：

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` 依据 RFC 9000 §A.3 恢复完整的数据包编号。

## 受保护的 TX、合并与 RX 流水线 {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> 对每个帧执行 encode_frame
  -> 构建明文标头（首字节、版本、CID、[令牌]、长度、PN）
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> 从 sample = wire[pn_offset + 4 .. pn_offset + 20] 应用标头保护掩码
  -> 线协议数据报
```

- **TX（`core.net.quic.connection_sm.tx`）**：`LongPacketInput.new` 与 `ShortPacketInput.new` 借用 CID、帧与定向 `QuicSpaceKeys`，随后传入 `build_long_packet` 或 `build_short_packet`。极短载荷（例如 1 字节 PN 加 1 字节 `PING`）会由 `encode_frames` 自动填充至至少 `4 - pn_len` 字节，从而无需手动添加 `PADDING` 即可提供 16 字节标头保护采样样本。数据包编号 `>= 2⁶²` 会以 `TxError.InvalidPacketNumber` 失败；传入 `LongPacketType.Retry` 返回 `TxError.InvalidLongPacketType`。
- **合并（`core.net.quic.connection_sm.coalesce`）**：将 `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` 条目传入 `CoalescePlan.new(version, dcid, scid, packets, pad_to)` 并调用 `assemble(&plan)`。最多只能出现一个短标头数据包，且只能位于末尾（`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`）。`pad_to` 通过在最后一个数据包的已认证载荷内部追加 `PADDING` 来设置至多不超过 `MAX_PLPMTU` 的最小数据报长度（非零 `pad_to` 的空计划返回 `CoalesceError.InvalidDatagramSize`）。
- **RX（`core.net.quic.connection_sm.rx`）**：`parse_long_packet` 与 `parse_short_packet` 返回 `Result<InboundPacket, RxError>`。`InboundPacket.consumed()` 报告所有变体消耗的线协议字节数；`InboundLongPacket` 与 `InboundShortPacket` 暴露 `packet_number()` 与 `payload()`。标签验证失败返回 `RxError.AeadFailure`。

## 另请参阅 {#see-also}

- [`core.net.quic` 概览](/zh/docs/stdlib/net/quic/) —— 模块地图与一致性状态。
- [QUIC 帧](/zh/docs/stdlib/net/quic/frames) —— 载荷帧编码。
- [QUIC 密码学](/zh/docs/stdlib/net/quic/crypto) —— AEAD 密钥、标头保护与 Retry 标签。
