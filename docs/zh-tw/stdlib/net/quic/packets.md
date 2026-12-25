---
sidebar_position: 3
title: QUIC 封包 (RFC 9000 §17)
description: 長標頭與短標頭封包佈局、版本協商、Retry 與解析／建構管線。
locale: "zh-tw"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/zh-tw/docs/stdlib/net/quic/packets"
---

# QUIC 封包 — RFC 9000 §17 {#quic-packets-rfc-9000-17}

明文封包層位於 `core.net.quic.packet`。它公開了一個具有三個變體的 `Packet` 和型別——`Long(LongPacket)`、`Short(ShortHeader)`、`VersionNegotiation { dcid, scid, versions }`——以及明文標頭與封包編號編解碼器（`parse_long`、`parse_short`、`encode_packet_number_len`、`decode_packet_number`）。結合 AEAD 封裝與標頭保護的受保護建構、接收、合併與 Retry 管線則位於 `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`。

## 長標頭封包（§17.2） {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← 第一個位元組：long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [僅 Initial]       |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← 涵蓋 PN 位元組 + 酬載 + 16 位元組 AEAD 標籤
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

長標頭型別位元 `TT` 決定子型別（`LongPacketType`）：

| 型別位元 | 子型別 | 第一個位元組（移除 HP 後） |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0`（無 PN） |

保留位元 `RR` 在移除標頭保護後必須為 0；若其被設為 1，接收端必須以 `TransportErrorCode.PROTOCOL_VIOLATION` 關閉連線。

### Initial 封包（§17.2.2） {#initial-packet-17-2-2}

Initial 封包承載交握的第一個 `CRYPTO` 訊框（`ClientHello` / `ServerHello`）以及 ACK。Token 欄位會回顯伺服器的 Retry 權杖（在 Retry 之後）或 `NEW_TOKEN` 權杖（於恢復連線時）；其他情況下則為空。

空權杖且最小 DCID 的 Initial 封包線路佈局：

```
0xC0                                       ← 第一個位元組，pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4 位元組 DCID
0x00                                       ← 空 SCID
0x00                                       ← 空權杖長度
0x04                                       ← Length = 4 (1 pn + 3 酬載)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← 酬載
```

[`initial_handshake_parse_kat`](#references) 驗證了此精確佈局，並測試了 4 位元組權杖（`"tokn"`）變體及截斷權杖的拒絕情況。

### Handshake 與 0-RTT（§17.2.3 / §17.2.4） {#handshake-and-0-rtt-17-2-3-17-2-4}

除沒有 Token 欄位外，其餘與 Initial 完全相同；僅型別位元有所不同。Handshake 封包使用由 `handshake_secret` 衍生出的交握階段 AEAD 金鑰進行加密；0-RTT 則使用於恢復期間衍生出的早期資料金鑰。

### Retry（§17.2.5） {#retry-17-2-5}

QUIC v1 Retry 封包攜帶伺服器選定的來源連線 ID、一個權杖以及一個 16 位元組完整性標籤。目的地 ID 會回顯來自用戶端 Initial 封包的來源 ID。

```
0xF0–0xFF                                  ← 第一個位元組，type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variable)]
[Integrity Tag (16 bytes fixed)]
```

標籤採用 `AEAD_AES_128_GCM`，並使用 RFC 9001 §5.8 的固定金鑰與 nonce（`core.net.quic.crypto.retry`）：

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD 為附帶長度前綴的原始目的地 ID，後接標籤之前收到的所有 Retry 位元組。若要建構伺服器 Retry，請將版本、原始目的地 ID、用戶端來源 ID、伺服器 Retry 來源 ID 與權杖傳遞給 `core.net.quic.connection_sm.retry` 中的 `build_server_retry`。在用戶端，`accept_retry` 會驗證完整性標籤，並使用伺服器的 Retry 來源 ID 作為 HKDF 輸入金鑰材料來衍生下一組 Initial 封包保護金鑰。[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### 版本協商（§17.2.1） {#version-negotiation-17-2-1}

特殊的第一個位元組形式——不論型別位元為何，Version 欄位為 `0x00000000`（`VERSION_NEGOTIATION`）即會選擇 VN 分支。主體為一個包含 4 位元組支援版本的清單：

```
[first byte: any]
0x00 0x00 0x00 0x00                        ← version = 0 → VN 哨兵值
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions: 4 bytes each, N ≥ 1]
```

當 `parse_long` 觀察到 `version == 0` 時，會分派至 VN 解析。`core.net.quic.version` 定義了 `VERSION_1`（`0x00000001`）、`VERSION_2`（`0x6B3343CF`，RFC 9369）與 `VERSION_NEGOTIATION`（`0x00000000`）。`is_supported(v)` 目前接受 `VERSION_1`；`VERSION_2` 則定義用於版本協商解析。`is_greased(v)` 辨識符合 `0x?A?A?A?A` 的 RFC 8701 潤滑（greased）版本（每個位元組的低半位元組皆為 `0xA`——例如 `0xAABAAAAA`）。請參閱 [`version_greased_predicate`](#references) 與 [`retry_vn_parse_kat`](#references)。

## 短標頭封包（§17.3） {#short-header-packets-17-3}

1-RTT 封包使用緊湊標頭，其中 DCID 長度*不出現在線路上*——接收端是從 CID 核發上下文得知該長度。

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                           |
```

位元語意：

- **位元 7（form）** = 0 表示短標頭。
- **位元 6（fixed）** = 1；若在未經 GREASE 協商的情況下收到 0，接收端必須以 `TransportErrorCode.PROTOCOL_VIOLATION` 關閉連線。
- **位元 5（spin）** — RFC 9000 §17.4 延遲自旋位元（latency-spin bit）；選用的被動 RTT 訊號。
- **位元 4-3（reserved）** — 移除 HP 後必須為 0。
- **位元 2（key phase）** — RFC 9001 §6 金鑰更新訊號（每次輪替時翻轉）。
- **位元 1-0（pn_len-1）** — `00`→1B、`01`→2B、`10`→3B、`11`→4B。

標頭保護會遮罩位元 0–4（低 5 位元）以及 PN 位元組；位元 5–7（spin / fixed / form）則保持可觀測狀態。請參閱 [`short_header_fields`](#references) 與 [`short_header_parse_roundtrip`](#references)。

## 封包編號編碼（§17.1） {#packet-number-encoding-17-1}

封包編號是完整的 62 位元值，但線路形式會依據旗標位元截斷為 1–4 個位元組。`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` 會選擇能讓截斷形式保持無歧義的最小寬度：

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

解碼器透過 `decode_packet_number(largest_pn, truncated_pn, pn_nbits)` 使用標準視窗復原演算法（RFC 9000 §A.3）來還原。請參閱 [`pn_encoding_kat`](#references)。

## 建構管線 {#build-pipeline}

```
frames: List<QuicFrame>
  → 對每個訊框呼叫 encode_frame（→ 酬載位元組）
  → 建構標頭（第一個位元組 | 版本 | CID | [token] | 長度 | pn）
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → 從 sample = wire[pn_offset+4..pn_offset+20] 套用 HP 遮罩
  → 線路資料報
```

`core.net.quic.connection_sm.tx` 中的封包建構器接受借用的輸入。`LongPacketInput.new` 接收長封包型別、版本、目的地與來源連線 ID、權杖、封包編號、最大已確認編號、訊框以及方向性金鑰（`QuicSpaceKeys`）。`ShortPacketInput.new` 接收目的地 ID、自旋位元、金鑰階段、封包編號、最大已確認編號、訊框以及方向性金鑰。將輸入傳遞給 `build_long_packet` 或 `build_short_packet`。例如，一個 1 位元組的封包編號與一個 1 位元組的 `PING` 需要兩個 `PADDING` 位元組，如此才能提供從 PN 欄位位移後第 4 個位元組開始的 16 位元組標頭保護樣本。封包編號必須小於 2⁶²（`TxError.InvalidPacketNumber`），而 `LongPacketType.Retry` 會被以 `TxError.InvalidLongPacketType` 拒絕，因為 Retry 封包使用其專屬的完整性標籤格式。

[`build_long_packet_integration_kat`](#references) 使用 RFC 9001 §A.1 初始金鑰驅動整條管線，並斷言套用 HP 後的結構不變量（form/fixed 位元、大端序版本、DCID 保留、AEAD 擴展邊界）。[`build_short_packet_integration_kat`](#references) 則是 1-RTT 的對應測試。

若要合併封包，請使用 `core.net.quic.connection_sm.coalesce`：將一組 `CoalescedPacket.initial`、`.zero_rtt`、`.handshake` 或 `.one_rtt` 值傳遞給 `CoalescePlan.new(version, dcid, scid, packets, pad_to)` 並呼叫 `assemble(&plan)`。為每個封包的編號空間提供封包編號、最大已確認編號與方向性金鑰。短標頭封包最多只能出現一次，且只能位於資料報的末端（`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`）。

`pad_to` 設定以位元組為單位的最小資料報大小（上限為 `MAX_PLPMTU`）。最後一個封包會在其經過驗證的酬載內承載任何額外的 `PADDING` 訊框。長封包的 Length 會計入該填補，且跨越 Length 編碼邊界時可能會使資料報略大於請求的最小值。當 `pad_to` 為零時，空計畫會產生空資料報；當 `pad_to` 為非零時，則會傳回 `CoalesceError.InvalidDatagramSize`。

在 `core.net.quic.connection_sm.rx` 中，`parse_long_packet` 與 `parse_short_packet` 傳回 `Result<InboundPacket, RxError>`。`InboundPacket.consumed()` 傳回封包在所有變體（包含 `VersionNegotiation`）中消耗的線路位元組數。比對 `InboundPacket.Long(packet)` 或 `InboundPacket.Short(packet)` 會取得 `InboundLongPacket` 或 `InboundShortPacket`，其 `packet_number()` 傳回重建後的編號，而 `payload()` 則借用經過驗證的訊框位元組。AEAD 標籤驗證失敗會傳回 `RxError.AeadFailure`。

## 參考資料 {#references}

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
