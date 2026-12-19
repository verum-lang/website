---
sidebar_position: 3
title: QUIC 数据包 (RFC 9000 §17)
description: 长标头与短标头数据包布局、版本协商、Retry 以及解析/构建流水线。
locale: "zh"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "e15a4cf96bf42324"
slug: "/zh/docs/stdlib/net/quic/packets"
---

# QUIC 数据包 — RFC 9000 §17 {#quic-packets-rfc-9000-17}

数据包层是 `core.net.quic.packet`。它导出一个包含三个变体的 `Packet` 和类型——`Long(LongPacket)`、`Short(ShortHeader)`、`VersionNegotiation { dcid, scid, versions }`——以及位于 UDP 传输和帧解码器之间的解析与构建函数。

## 长标头数据包 (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← 首字节: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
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
| Length (i)         |  ← 覆盖 PN 字节 + 载荷 + 16 字节 AEAD 标签
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

长标头类型位 `TT` 选择子类型：

| 类型位 | 子类型 | 首字节（去除标头保护后） |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0`（无 PN） |

去除标头保护后，保留位 `RR` 必须（MUST）为 0；若被置位，接收端必须（MUST）以 PROTOCOL_VIOLATION 关闭连接。

### Initial 数据包 (§17.2.2) {#initial-packet-17-2-2}

Initial 数据包携带握手的第一个 CRYPTO 帧（ClientHello / ServerHello）以及 ACK。Token 字段回显服务器 Retry 令牌（在 Retry 之后）或 `NEW_TOKEN` 令牌（在恢复的连接上）；否则为空。

空令牌、最小 DCID 的 Initial 线格式布局：

```
0xC0                                       ← 首字节, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4 字节 DCID
0x00                                       ← 空 SCID
0x00                                       ← 空令牌长度
0x04                                       ← Length = 4 (1 字节 PN + 3 字节载荷)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← 载荷
```

[`initial_handshake_parse_kat`](#references) 验证了这一精确布局，外加一个 4 字节令牌（"tokn"）变体以及截断令牌拒绝测试。

### Handshake 与 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

除缺少 Token 字段外，与 Initial 完全相同，仅类型位不同。Handshake 数据包使用由 `handshake_secret` 派生的握手阶段 AEAD 密钥加密；0-RTT 使用会话恢复期间派生的早期数据密钥。

### Retry (§17.2.5) {#retry-17-2-5}

QUIC v1 的 Retry 携带服务器选定的源连接 ID、一个令牌以及一个 16 字节完整性标签。目标 ID 回显客户端在其 Initial 数据包中的源 ID。

```
0xF0–0xFF                                  ← 首字节, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (可变长度)]
[Integrity Tag (固定 16 字节)]
```

该标签是采用 RFC 9001 §5.8 固定密钥/nonce 的 AEAD_AES_128_GCM：

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD 为带长度前缀的原始目标 ID，后接标签之前收到的每一个 Retry 字节。要构造数据包，请将版本、原始目标 ID、客户端源 ID、服务器 Retry 源 ID 和令牌传给 `core.net.quic.connection_sm.retry` 中的 `build_server_retry`。服务器的 Retry 源 ID 是下一组 Initial 密钥的 HKDF 输入密钥材料。[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### 版本协商 (§17.2.1) {#version-negotiation-17-2-1}

特殊的首字节形式——无论类型位如何，Version 字段 = `0x00000000` 都会选择 VN 分支。主体是由 4 字节支持版本构成的列表：

```
[首字节: 任意]
0x00 0x00 0x00 0x00                        ← version = 0 → VN 哨兵值
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions: 每项 4 字节, N ≥ 1]
```

当观测到 `version == 0` 时，`parse_long` 会分发至 VN 解析。RFC 9369 QUIC v2 (0x6B3343CF) 与 v1 (0x00000001) 以及符合 RFC 8701 的 greased 版本（每个字节的低半字节为 0xA —— 例如按规范 `0xAABAAAAA` 即为 greased 版本）一同出现。参见 [`version_greased_predicate`](#references) 与 [`retry_vn_parse_kat`](#references)。

## 短标头数据包 (§17.3) {#short-header-packets-17-3}

1-RTT 数据包使用紧凑标头，其中 DCID 长度*不会出现在线格式上*——接收端从 CID 签发上下文中获知该长度。

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len 字节)      |
| Packet Number (1..4 字节)            |
| Payload (..)                           |
+-+-+-+-+-+-+-+-+
```

位语义：

- **Bit 7 (form)**：短标头为 0。
- **Bit 6 (fixed)** = 1；若在未协商 GREASE 的情况下收到 0，接收端必须（MUST）以 PROTOCOL_VIOLATION 关闭连接。
- **Bit 5 (spin)** — RFC 9000 §17.4 延迟自旋位；可选的被动 RTT 信号。
- **Bits 4-3 (reserved)** — 去除标头保护后必须（MUST）为 0。
- **Bit 2 (key phase)** — RFC 9001 §6 密钥更新信号（每次轮换时翻转）。
- **Bits 1-0 (pn_len-1)** — 00→1B, 01→2B, 10→3B, 11→4B。

标头保护会掩蔽第 0-4 位（低 5 位）以及 PN 字节；第 5-7 位（spin / fixed / form）保持可观测。参见 [`short_header_fields`](#references) 与 [`short_header_parse_roundtrip`](#references)。

## 包编号编码 (§17.1) {#packet-number-encoding-17-1}

包编号是完整的 62 位值，但线格式会根据标志位截断为 1–4 字节。`encode_packet_number_len(pn, largest_acked)` 选择能使截断形式保持无歧义的最小宽度：

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

解码器通过 `decode_packet_number(largest_pn, truncated_pn, pn_nbits)` 使用标准窗口恢复算法 (RFC 9000 §A.3) 进行逆向还原。参见 [`pn_encoding_kat`](#references)。

## 构建流水线 {#build-pipeline}

```
frames: List<QuicFrame>
  → 对每一帧调用 encode_frame（→ 载荷字节）
  → 构建标头 (首字节 | 版本 | CID | [令牌] | 长度 | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = 标头, payload)
  → 从 sample = ciphertext[4..20] 应用标头保护掩码
  → 线格式数据报
```

`core.net.quic.connection_sm.tx` 中的数据包构建器接受借用输入。`LongPacketInput.new` 接收长数据包类型、版本、目标和源连接 ID、令牌、包编号、最大已确认编号、帧以及方向密钥。`ShortPacketInput.new` 接收目标 ID、自旋位、密钥阶段（key phase）、包编号、最大已确认编号、帧以及方向密钥。将输入传给 `build_long_packet` 或 `build_short_packet`。例如，一个 1 字节的包编号和一个 1 字节的 PING 需要两个 PADDING 字节才能提供标头保护样本。包编号必须小于 2⁶²。Retry 数据包使用其自身的完整性标签格式。

[`build_long_packet_integration_kat`](#references) 使用 RFC 9001 §A.1 初始密钥驱动整条流水线，并断言去除标头保护后的结构不变量（form/fixed 位、大端序版本、DCID 保持不变、AEAD 扩展受限）。[`build_short_packet_integration_kat`](#references) 是其 1-RTT 对应测试。

要合并数据包，请将一组 `CoalescedPacket.initial`、`.zero_rtt`、`.handshake` 或 `.one_rtt` 值传给 `CoalescePlan.new(version, dcid, scid, packets, pad_to)` 并调用 `assemble(&plan)`。为每个数据包的编号空间提供包编号、最大已确认编号及方向密钥。短标头数据包只能在数据报末尾出现一次。

`pad_to` 设置以字节为单位的最小数据报大小。最后一个数据包在其已认证载荷内携带额外的 PADDING 帧。长数据包的 Length 包含该填充，若跨越 Length 编码边界，可能会使数据报略大于请求的最小值。当 `pad_to` 为零时，空计划可以生成空数据报。

接收函数 `parse_long_packet` 和 `parse_short_packet` 返回 `InboundPacket`。其 `consumed()` 方法给出数据包在在线格式中所消耗的字节数，包括版本协商数据包。对于 `Long` 和 `Short` 变体，`packet_number()` 返回重构后的编号，`payload()` 借用已认证的帧字节。标签校验失败会返回 `RxError.AeadFailure`。

## 参考资料 {#references}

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
