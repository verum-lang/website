---
sidebar_position: 3
title: "QUIC 封包 (RFC 9000 §17)"
description: "長標頭與短標頭封包佈局、版本協商、Retry、封包編號編碼與受保護建構／接收管線。"
status: partial
status_detail: "封包標頭編解碼器、合併與 TX/RX/Retry 管線在 core-tests/net/quic/packet 與 core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry} 中具備部分直譯器一致性涵蓋；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/zh-tw/docs/stdlib/net/quic/packets"
---

# QUIC 封包 — RFC 9000 §17 {#quic-packets-rfc-9000-17}

明文封包編解碼器位於 `core.net.quic.packet`，並公開了 `Packet` 和型別（`Long(LongPacket)`、`Short(ShortHeader)`、`VersionNegotiation { .. }`），以及 `parse_long`、`parse_short`、`encode_packet_number_len` 與 `decode_packet_number`（`LongHeader`、`LongBody`、`LongPacket`、`ShortHeader` 與 `Packet.VersionNegotiation` 上的所有欄位皆為 `core.net.quic.packet` 私有）。結合 AEAD 封裝與標頭保護的受保護 TX、RX、合併與 Retry 管線則位於 `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`。

## 快速入門 {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // 檢查 QUIC v1 支援與 RFC 8701 GREASE 版本偵測。
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // 在給定 largest_acked = 0x0001_0000 的情況下，截斷封包編號 0x0001_0005。
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // 解碼明文 Initial 封包（1 位元組 PN、4 位元組 DCID、空的 SCID／token）。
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

## 長標頭封包（§17.2） {#long-header-packets-17-2}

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
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // PN bytes + payload + 16-byte AEAD tag
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

長標頭型別位元 `TT` 決定 `LongPacketType`：

| 型別位元 | 子型別 | 第一個位元組（移除標頭保護後） |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0`（無封包編號） |

依據 RFC 9000 §17.2，移除標頭保護後保留位元 `RR` 必須為 `0`（若為非零位元則應觸發 `TransportErrorCode.PROTOCOL_VIOLATION`；`packet.vr` / `rx.vr` 尚未自動強制執行移除標頭保護後的保留位元與固定位元驗證）。

### Initial、Handshake 與 0-RTT（§17.2.2–§17.2.4） {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Initial 封包攜帶早期的 `CRYPTO` 與 `ACK` 訊框，外加選用的 Retry 或 `NEW_TOKEN` 權杖。以下為帶有 4 位元組 DCID 的空權杖 Initial 封包明文佈局範例：

```text
0xC0                                       // first byte, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // 4-byte DCID
0x00                                       // empty SCID
0x00                                       // empty token length
0x04                                       // Length = 4 (1 PN + 3 payload)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // payload
```

Handshake 與 0-RTT 封包採用相同的標頭佈局但不含 Token 欄位，僅在型別位元與加密金鑰上有所差異。

### Retry（§17.2.5） {#retry-17-2-5}

QUIC v1 Retry 封包攜帶伺服器選用的來源 CID、不透明 Retry 權杖，以及使用 RFC 9001 §5.8 固定金鑰與 nonce（`core.net.quic.crypto.retry`）計算的 16 位元組 `AEAD_AES_128_GCM` 完整性標籤：

```text
0xF0..0xFF                                 // first byte, type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variable)]
[Integrity Tag (16 bytes)]
```

在伺服器端請使用 `core.net.quic.connection_sm.retry.build_server_retry`，在用戶端則使用 `accept_retry`；`accept_retry` 會驗證標籤並從伺服器的 Retry SCID 衍生新的 Initial 金鑰（[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)）。

### 版本協商（§17.2.1） {#version-negotiation-17-2-1}

當 `Version == 0x00000000`（`VERSION_NEGOTIATION`）時，`parse_long` 會解碼包含一串列 4 位元組支援版本的版本協商封包。`core.net.quic.version` 定義了 `VERSION_1`（`0x00000001`）、`VERSION_2`（`0x6B3343CF`，RFC 9369）與 `VERSION_NEGOTIATION`（`0x00000000`）。`is_supported(v)` 接受 `VERSION_1`；`is_greased(v)` 則比對形式為 `0x?A?A?A?A` 的 RFC 8701 GREASE 值。

## 短標頭封包（§17.3） {#short-header-packets-17-3}

1-RTT 封包會在線路上省略 DCID 長度（可由本機 CID 長度得知）：

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                          |
```

- 位元 7（`form`）= `0`；位元 6（`fixed`）= `1`（除非協商啟用 GREASE 位元，否則為必要值）。
- 位元 5（`spin`）= RFC 9000 §17.4 延遲自旋位元（latency spin bit）。
- 位元 4–3（`reserved`）= 移除標頭保護後必須為 `0`。
- 位元 2（`key_phase`）= 每次執行 RFC 9001 §6 金鑰輪替時切換。
- 位元 1–0（`pn_len - 1`）= 1、2、3 或 4 個封包編號位元組。

標頭保護會遮罩第一個位元組的低 5 個位元以及 PN 位元組，僅保留 form、fixed 與 spin 位元可供觀測。

## 封包編號編碼（§17.1） {#packet-number-encoding-17-1}

封包編號為 62 位元整數，在線路上截斷為 1–4 個位元組。`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` 會選取最短的無歧義編碼：

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` 會依 RFC 9000 §A.3 還原完整的封包編號。

## 受保護 TX、合併與 RX 管線 {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame for each
  -> build plaintext header (first byte, version, CIDs, [token], length, PN)
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> apply header-protection mask from sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> wire datagram
```

- **TX（`core.net.quic.connection_sm.tx`）**：`LongPacketInput.new` 與 `ShortPacketInput.new` 借用 CID、訊框與具方向性的 `QuicSpaceKeys`，接著傳遞給 `build_long_packet` 或 `build_short_packet`。短載荷（例如 1 位元組 PN 加上 1 位元組 `PING`）會由 `encode_frames` 自動填補至至少 `4 - pn_len` 位元組，無須手動新增 `PADDING` 即可確保能取得 16 位元組的標頭保護取樣。`>= 2⁶²` 的封包編號會以 `TxError.InvalidPacketNumber` 失敗；傳入 `LongPacketType.Retry` 則回傳 `TxError.InvalidLongPacketType`。
- **合併（`core.net.quic.connection_sm.coalesce`）**：將 `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` 項目傳入 `CoalescePlan.new(version, dcid, scid, packets, pad_to)` 並呼叫 `assemble(&plan)`。至多只能出現一個短標頭封包，且必須位於最後（`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`）。`pad_to` 會在最後一個封包的已驗證載荷內附加 `PADDING`，以設定最高至 `MAX_PLPMTU` 的最小資料報長度（空計畫搭配非零 `pad_to` 會回傳 `CoalesceError.InvalidDatagramSize`）。
- **RX（`core.net.quic.connection_sm.rx`）**：`parse_long_packet` 與 `parse_short_packet` 回傳 `Result<InboundPacket, RxError>`。`InboundPacket.consumed()` 回報所有變體所消耗的線路位元組數；`InboundLongPacket` 與 `InboundShortPacket` 暴露 `packet_number()` 與 `payload()`。標籤驗證失敗會回傳 `RxError.AeadFailure`。

## 延伸閱讀 {#see-also}

- [`core.net.quic` 概覽](/zh-tw/docs/stdlib/net/quic/) — 模組對照表與一致性狀態。
- [QUIC 訊框](/zh-tw/docs/stdlib/net/quic/frames) — 載荷訊框編碼。
- [QUIC 密碼學](/zh-tw/docs/stdlib/net/quic/crypto) — AEAD 金鑰、標頭保護與 Retry 標籤。
