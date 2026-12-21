---
sidebar_position: 3
title: QUIC 数据包 (RFC 9000 §17)
description: 长标头与短标头数据包布局、版本协商、Retry 以及解析/构建流水线。
locale: "zh"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/zh/docs/stdlib/net/quic/packets"
---

# QUIC 数据包 — RFC 9000 §17 {#quic-packets-rfc-9000-17}

明文数据包层位于 `core.net.quic.packet`。它公开了一个包含三个变体的 `Packet` 和类型——`Long(LongPacket)`、`Short(ShortHeader)`、`VersionNegotiation { dcid, scid, versions }`——以及明文标头和数据包编号编解码器（`parse_long`、`parse_short`、`encode_packet_number_len`、`decode_packet_number`）。结合 AEAD 封装与标头保护的受保护构建、接收、合并与 Retry 流水线位于 `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`。

## 长标头数据包 (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← 首字节：long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [仅 Initial]       |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← 覆盖 PN 字节 + 负载 + 16 字节 AEAD 标签
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

长标头类型位 `TT` 选择子类型（`LongPacketType`）：

| 类型位 | 子类型 | 首字节（去除 HP 后） |
|:------:|--------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0`（无 PN） |

去除标头保护后，保留位 `RR` 必须为 0；若被置位，接收方必须使用 `TransportErrorCode.PROTOCOL_VIOLATION` 关闭连接。

### Initial 数据包 (§17.2.2) {#initial-packet-17-2-2}

Initial 数据包承载握手的第一个 `CRYPTO` 帧（`ClientHello` / `ServerHello`）以及 ACK。Token 字段回显服务器的 Retry 令牌（在 Retry 之后）或 `NEW_TOKEN` 令牌（在恢复的连接上）；否则为空。

空令牌、最小 DCID 的 Initial 线缆布局：

```
0xC0                                       ← 首字节，pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4 字节 DCID
0x00                                       ← 空 SCID
0x00                                       ← 空令牌长度
0x04                                       ← Length = 4（1 字节 PN + 3 字节负载）
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← 负载
```

[`initial_handshake_parse_kat`](#references) 验证了这一精确布局，同时覆盖 4 字节令牌（`"tokn"`）变体与截断令牌的拒绝逻辑。

### Handshake 与 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

结构与 Initial 相同，仅去掉了 Token 字段并更改类型位。Handshake 数据包使用由 `handshake_secret` 派生的握手阶段 AEAD 密钥加密；0-RTT 使用会话恢复期间派生的早期数据密钥。

### Retry (§17.2.5) {#retry-17-2-5}

QUIC v1 Retry 携带服务器选定的源连接 ID、令牌以及 16 字节完整性标签。目的连接 ID 回显客户端 Initial 数据包中的源连接 ID。

```
0xF0–0xFF                                  ← 首字节，type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variable)]
[Integrity Tag (16 bytes fixed)]
```

标签使用 RFC 9001 §5.8 固定密钥与 nonce（`core.net.quic.crypto.retry`）下的 `AEAD_AES_128_GCM` 计算：

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD 为带长度前缀的原始目的连接 ID 后接标签之前收到的所有 Retry 字节。要构造服务器 Retry，请将版本、原始目的 ID、客户端源 ID、服务器 Retry 源 ID 与令牌传给 `core.net.quic.connection_sm.retry` 中的 `build_server_retry`。在客户端，`accept_retry` 验证完整性标签，并以服务器的 Retry 源 ID 作为 HKDF 输入密钥材料派生下一组 Initial 数据包保护密钥。
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### 版本协商 (§17.2.1) {#version-negotiation-17-2-1}

特殊首字节形式——Version 字段为 `0x00000000`（`VERSION_NEGOTIATION`）时，无论类型位如何均选择版本协商分支。主体是一组 4 字节支持版本列表：

```
[first byte: any]
0x00 0x00 0x00 0x00                        ← version = 0 → VN 哨兵
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions: 每项 4 字节，N ≥ 1]
```

`parse_long` 在观察到 `version == 0` 时分派至 VN 解析。`core.net.quic.version` 定义了 `VERSION_1`（`0x00000001`）、`VERSION_2`（`0x6B3343CF`，RFC 9369）和 `VERSION_NEGOTIATION`（`0x00000000`）。`is_supported(v)` 当前接受 `VERSION_1`；`VERSION_2` 定义用于版本协商解析。`is_greased(v)` 识别符合 `0x?A?A?A?A` 模式的 RFC 8701 GREASE 版本（每个字节的低半字节为 `0xA`，例如 `0xAABAAAAA`）。参见 [`version_greased_predicate`](#references) 与 [`retry_vn_parse_kat`](#references)。

## 短标头数据包 (§17.3) {#short-header-packets-17-3}

1-RTT 数据包使用紧凑标头，DCID 长度*不在线缆上传输*——接收方从 CID 签发上下文得知其长度。

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                           |
```

位语义：

- **第 7 位（form）** = 0 表示短标头。
- **第 6 位（fixed）** = 1；若在未协商 GREASE 时收到 0，接收方必须使用 `TransportErrorCode.PROTOCOL_VIOLATION` 关闭连接。
- **第 5 位（spin）** — RFC 9000 §17.4 延迟自旋位；可选的被动 RTT 信号。
- **第 4–3 位（reserved）** — 去除 HP 后必须为 0。
- **第 2 位（key phase）** — RFC 9001 §6 密钥更新信号（每次轮换翻转）。
- **第 1–0 位（pn_len-1）** — `00`→1B、`01`→2B、`10`→3B、`11`→4B。

标头保护对第 0–4 位（低 5 位）和 PN 字节加掩码；第 5–7 位（spin / fixed / form）保持可观察。参见 [`short_header_fields`](#references) 与 [`short_header_parse_roundtrip`](#references)。

## 数据包编号编码 (§17.1) {#packet-number-encoding-17-1}

数据包编号是完整的 62 位整数，但线缆形式按标志位截断为 1–4 字节。`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` 选择能让截断形式保持无歧义的最小字节宽度：

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

解码器通过 `decode_packet_number(largest_pn, truncated_pn, pn_nbits)` 使用标准窗口恢复算法（RFC 9000 §A.3）还原编号。参见 [`pn_encoding_kat`](#references)。

## 构建流水线 {#build-pipeline}

```
frames: List<QuicFrame>
  → 逐帧调用 encode_frame（→ 负载字节）
  → 构建标头（首字节 | version | CIDs | [token] | length | pn）
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → 使用样本 sample = wire[pn_offset+4..pn_offset+20] 应用 HP 掩码
  → 线缆数据报
```

`core.net.quic.connection_sm.tx` 中的数据包构建器接受借用输入。`LongPacketInput.new` 接受长数据包类型、版本、目的与源连接 ID、令牌、数据包编号、最大已确认编号、帧列表以及方向密钥（`QuicSpaceKeys`）。`ShortPacketInput.new` 接受目的 ID、spin 位、密钥阶段、数据包编号、最大已确认编号、帧列表和方向密钥。将输入传给 `build_long_packet` 或 `build_short_packet`。例如，1 字节数据包编号加上 1 字节 `PING` 需要补充 2 字节 `PADDING`，以确保从 PN 字段偏移后第 4 字节开始的 16 字节标头保护样本可用。数据包编号必须小于 2⁶²（`TxError.InvalidPacketNumber`），而 `LongPacketType.Retry` 会返回 `TxError.InvalidLongPacketType`，因为 Retry 数据包使用自身专属的完整性标签格式。

[`build_long_packet_integration_kat`](#references) 使用 RFC 9001 §A.1 的初始密钥驱动整条流水线，并断言应用 HP 后的结构不变量（form/fixed 位、大端版本、DCID 保留、AEAD 扩展受限）。[`build_short_packet_integration_kat`](#references) 是 1-RTT 对应测试。

要合并多个数据包，请使用 `core.net.quic.connection_sm.coalesce`：将包含 `CoalescedPacket.initial`、`.zero_rtt`、`.handshake` 或 `.one_rtt` 值的列表传给 `CoalescePlan.new(version, dcid, scid, packets, pad_to)` 并调用 `assemble(&plan)`。为每个数据包所属编号空间提供数据包编号、最大已确认编号和方向密钥。短标头数据包最多出现一次，且只能位于数据报末尾（`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`）。

`pad_to` 指定最小数据报字节长度（上限受 `MAX_PLPMTU` 约束）。最后一个数据包会在其受认证负载内携带所需的额外 `PADDING` 帧。长数据包的 Length 字段包含这部分填充，跨越 Length 变长编码边界时可能使数据报略大于请求的最小值。当 `pad_to` 为 0 时空计划生成空数据报；当 `pad_to` 非零时返回 `CoalesceError.InvalidDatagramSize`。

在 `core.net.quic.connection_sm.rx` 中，`parse_long_packet` 和 `parse_short_packet` 返回 `Result<InboundPacket, RxError>`。`InboundPacket.consumed()` 对所有变体（包括 `VersionNegotiation`）返回该数据包占用的线缆字节数。匹配 `InboundPacket.Long(packet)` 或 `InboundPacket.Short(packet)` 可获得 `InboundLongPacket` 或 `InboundShortPacket`，其 `packet_number()` 返回重构后的编号，`payload()` 借用经过认证的帧字节。AEAD 标签校验失败返回 `RxError.AeadFailure`。

## 参考 {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
