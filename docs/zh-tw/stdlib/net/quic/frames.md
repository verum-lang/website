---
sidebar_position: 2
title: "QUIC 訊框 (RFC 9000 §19)"
description: "core.net.quic.frame 中每種 QUIC 訊框型別的位元組精確線路佈局與分類。"
status: partial
status_detail: "core.net.quic.frame、core.net.quic.ack_ranges 與 core.net.quic.connection_sm.stream_assembler 連同傘狀 core-tests/net/quic 測試套件具備部分直譯器一致性涵蓋；完整酬載編解碼器與原生 AOT 對等性仍另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/zh-tw/docs/stdlib/net/quic/frames"
---

# QUIC 訊框 — RFC 9000 §19 {#quic-frames-rfc-9000-19}

每個 QUIC 封包都承載一連串訊框。訊框編解碼器位於 `core.net.quic.frame`，並公開一個具有 24 個變體的單一和型別 `QuicFrame`。變體數量與 RFC 型別代碼數量不同，是因為部分線路代碼共用同一個變體（`AckFrame` 涵蓋 `0x02`/`0x03`、`StreamFrame` 涵蓋 `0x08`–`0x0F`、`Datagram` 涵蓋 `0x30`/`0x31`），而方向性概念則拆分為獨立的變體（`MaxStreamsBidi`/`MaxStreamsUni`、`StreamsBlockedBidi`/`StreamsBlockedUni`、`ConnectionCloseTransport`/`ConnectionCloseApplication`）。

每個訊框皆依以下格式序列化：

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`、`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` 以及 `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` 負責處理序列化與剖析。解碼失敗會回傳 `FrameError`（`Truncated`、`InvalidType(UInt64)`、`InvalidValue(Text)` 或 `VarintFailure`）。

## 快速入門 {#quick-start}

以純 Verum 對 RFC 9000 `MAX_DATA` 訊框進行編碼與解碼往返測試：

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

## 訊框目錄 {#frame-catalogue}

| 型別 | 名稱 | 觸發 ACK | 探測 | 規格 |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | 是 | RFC 9000 §19.1 |
| `0x01` | `PING` | 是 | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | 是 | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | 是 | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | 是 | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | 是 | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM`（8 種旗標組合） | 是 | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | 是 | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | 是 | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS`（bidi/uni） | 是 | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | 是 | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | 是 | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED`（bidi/uni） | 是 | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | 是 | 是 | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | 是 | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | 是 | 是 | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | 是 | 是 | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE`（transport） | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE`（application） | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | 是 | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM`（無長度 / 含長度） | 是 | — | RFC 9221 |

`QuicFrame` 公開三個述詞：`is_ack_eliciting()`（在 `max_ack_delay` 內觸發對端的 ACK 義務）、`is_probing()`（依據 RFC 9000 §9.1 允許在未驗證路徑上傳輸），以及 `is_flow_controlled()`（僅對 `StreamFrame` 為 `true`）。

## 可變長度整數編碼 {#variable-length-integer-encoding}

RFC 9000 中每個標記為 `(i)` 的訊框欄位皆為 QUIC 可變長度整數（§16）。第一個位元組的最高兩個位元會決定編碼後的位元組寬度：

| 前綴 | 長度 | 值域範圍 |
| :---: | :---: | --- |
| `00` | 1 位元組 | `0 ..= 63` |
| `01` | 2 位元組 | `0 ..= 16,383` |
| `10` | 4 位元組 | `0 ..= 2³⁰ − 1` |
| `11` | 8 位元組 | `0 ..= 2⁶² − 1` |

編解碼器位於 `core.encoding.varint`（`quic_encode`、`quic_encode_into`、`quic_decode`）：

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

## `STREAM` 訊框型別位元組 {#stream-frame-type-byte}

`STREAM`（§19.8）將三個旗標位元封裝進型別位元組的低位元中：

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame` 一律會設定 `L`（讓訊框能安全地合併在同一個封包中）、當且僅當 `offset > 0` 時設定 `O`，並依 `fin` 設定 `F`：

| 型別 | 條件 |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

線路形式 `0x08`、`0x09`、`0x0C` 與 `0x0D`（未設定 `LEN` —— 訊框延伸至封包結尾）亦可由 `decode_frame` 接受。

在 `core.net.quic.connection_sm.stream_assembler` 中，`assemble_stream_frames`（搭配 `AssemblyBudget.from_caps`）會將完整的編碼訊框大小計入封包容量與壅塞視窗，而僅將新輸出的應用程式位元組計入連線流量控制額度。已關閉的串流只要其標頭可容納，即使資料額度為零，仍可輸出一個空的 `FIN` 訊框。

## `ACK` 訊框佈局 {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // length of first range
    ACK Range (..) ... ,       // (gap, range_length) pairs
    [ECN Counts (..)],         // three varints when Type == 0x03
}
```

範圍依封包編號遞減順序排列，並滿足 `prev.smallest = curr.largest + gap + 2`（§19.3.1）。`AckRanges`（`core.net.quic.ack_ranges`）在每次 `insert_pn` 呼叫期間（透過 `is_valid()` 檢查）維持互不重疊、嚴格遞減且間隙 $\ge 2$ 的區間。

## `CONNECTION_CLOSE` {#connectionclose}

兩種不同的型別位元組區分了傳輸層關閉與應用層關閉（RFC 9000 §19.19）：

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

兩種變體皆不會觸發 ACK（§13.2.1）。`core.net.quic.error.TransportErrorCode` 定義了 17 個已註冊的傳輸錯誤碼（`0x00` 至 `0x10`）以及用於轉送 TLS 警報的 `CRYPTO_ERROR_BASE = 0x0100`。

## `DATAGRAM`（RFC 9221） {#datagram-rfc-9221}

```text
0x30: type || data                 (consumes remainder of packet)
0x31: type || length(i) || data    (explicit length, safe to coalesce)
```

對端支援能力透過 `max_datagram_frame_size` 傳輸參數（`0x20`）進行宣告。

## 延伸閱讀 {#see-also}

- [`core.net.quic` 概觀](/zh-tw/docs/stdlib/net/quic/) — 模組對照表與一致性狀態。
- [QUIC 封包](/zh-tw/docs/stdlib/net/quic/packets) — 已編碼訊框如何包裝與受保護。
- [QUIC 復原機制](/zh-tw/docs/stdlib/net/quic/recovery) — `AckRanges` 與觸發 ACK 之訊框的遺失偵測處理。
