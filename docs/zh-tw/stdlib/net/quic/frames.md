---
sidebar_position: 2
title: QUIC 訊框 (RFC 9000 §19)
description: core.net.quic.frame 中每種 QUIC 訊框型別的位元組精確線路佈局與分類。
locale: "zh-tw"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/zh-tw/docs/stdlib/net/quic/frames"
---

# QUIC 訊框 — RFC 9000 §19 {#quic-frames-rfc-9000-19}

每個 QUIC 封包都承載一連串訊框。訊框層位於 `core.net.quic.frame`（`core/net/quic/frame.vr`），並公開一個具有 24 個變體的單一和型別 `QuicFrame`。變體數量與 RFC 型別代碼數量不同，是因為部分線路代碼共用同一個變體（`AckFrame` 涵蓋 `0x02`/`0x03`、`StreamFrame` 涵蓋 `0x08`–`0x0F`、`Datagram` 涵蓋 `0x30`/`0x31`），而某些概念則拆分為多個變體（`MaxStreamsBidi` / `MaxStreamsUni`、`StreamsBlockedBidi` / `StreamsBlockedUni`、`ConnectionCloseTransport` / `ConnectionCloseApplication`）。最後一個變體是來自 RFC 9221 的 `Datagram`。每個訊框均依以下格式序列化：

```
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`、`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` 以及 `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` 負責處理線路序列化與解析；解碼失敗會回報 `FrameError`（`Truncated`、`InvalidType(UInt64)`、`InvalidValue(Text)` 或 `VarintFailure`）。

## 訊框目錄 {#frame-catalogue}

| 型別 | 名稱 | 觸發 ACK | 探測 | 模組 | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM`（8 種旗標組合） | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS`（bidi/uni） | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED`（bidi/uni） | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE`（transport） | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE`（app） | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM`（no-len / with-len） | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

「觸發 ACK」欄位決定對端是否必須在 `max_ack_delay` 內傳送 ACK。「探測」標記可在尚未驗證的路徑上傳送的訊框（RFC 9000 §9.1）。`QuicFrame` 在 `core/net/quic/frame.vr` 中公開三個述詞：`is_ack_eliciting()`、`is_probing()` 與 `is_flow_controlled()`（僅對 `StreamFrame` 為 `true`）。

## 變長整數編碼 {#variable-length-integer-encoding}

RFC 9000 中所有標記為 `(i)` 的訊框欄位皆為 QUIC 變長整數（§16）。第一個位元組的最高 2 個位元編碼了總長度：

| 前綴 | 長度 | 值範圍 |
|:------:|:------:|-------------|
| `00` | 1 位元組 | 0 ..= 63 |
| `01` | 2 位元組 | 0 ..= 16,383 |
| `10` | 4 位元組 | 0 ..= 2³⁰ − 1 |
| `11` | 8 位元組 | 0 ..= 2⁶² − 1 |

此基本操作位於 `core.encoding.varint`，提供 `quic_encode`、`quic_encode_into` 與 `quic_decode`。RFC 9000 §A.1 中的每個實例皆涵蓋於 [`varint_examples_errors_kat`](#references)：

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

## STREAM 訊框型別位元組 {#stream-frame-type-byte}

`STREAM`（§19.8）在型別位元組本身編碼了三個旗標位元：

```
Type = 0b00001OLF   其中
  O = OFF 位元（包含位移欄位）
  L = LEN 位元（包含長度欄位）
  F = FIN 位元（此串流的最終訊框）
```

`core.net.quic.frame.encode_frame` 總是設定 `L`，僅當 `offset > 0` 時設定 `O`，並依據訊框的 `fin` 欄位設定 `F`。產生的型別位元組值如下：

| 型別 | 條件 |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

值 `0x08`、`0x09`、`0x0C` 與 `0x0D` 在線路上也是合法的（清除 `LEN` 位元——長度由外層封包推導），且 `decode_frame` 皆可接受。`encode_frame` 僅輸出設定 `L` 的形式，以便將多個訊框合併在同一個封包內。

在 `core.net.quic.connection_sm.stream_assembler` 中，`assemble_stream_frames`（搭配 `AssemblyBudget.from_caps`）會將完整的已編碼訊框計入封包空間與壅塞視窗。只有新輸出的應用程式位元組會消耗連線流量控制額度。當標頭裝得下時，已關閉的串流即使在資料額度為零的情況下也能輸出空的 `FIN`。新訊框會從下一個未傳送的位移開始，且傳回的游標會選擇上一個輸出訊框之串流的下一個串流。

## ACK 訊框佈局 {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← 第一個區段的長度
    ACK Range (..) ... ,       ← (gap, range_length) 成對項目
    [ECN Counts (..)],         ← 當型別 = 0x03 時為三個變長整數
}
```

區段依 PN 遞減順序儲存。區段 `i` 與區段 `i + 1` 之間的間隙滿足 `prev.smallest = curr.largest + gap + 2`（§19.3.1）。`ECN Counts` 尾端欄位僅在 Type = `0x03` 時出現，並攜帶 ECT(0)、ECT(1) 與 CE 計數器的三個變長整數。

`AckRanges`（`core.net.quic.ack_ranges`）包裝了 `List<AckRange>`，使每次 `insert_pn` 呼叫都能維持不重疊、嚴格遞減且間隙 ≥ 2 的區間（在執行時期透過 `is_valid()` 檢查，而成對排序、單元素與相鄰合併步驟則於 `v3_ackranges_theorem.vr` 中經由 `verum verify` 形式化驗證）。

## CONNECTION_CLOSE {#connectionclose}

兩個不同的型別位元組分別編碼傳輸層與應用層錯誤（§19.19 / §19.20）：

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

傳輸變體上的 `frame_type` 欄位識別觸發錯誤的來源訊框（`0` = 一般）。兩個變體皆不觸發 ACK（§13.2.1）——對端絕不可 ACK `CONNECTION_CLOSE`。`core.net.quic.error.TransportErrorCode` 列出了 17 個已註冊的傳輸錯誤（`0x00` 至 `0x10`）以及用於 TLS Alert 中繼的 `CRYPTO_ERROR_BASE = 0x0100`。

## DATAGRAM（RFC 9221） {#datagram-rfc-9221}

兩個型別位元組用於區分無長度與附帶長度的資料報：

```
0x30: type | data（消耗封包剩餘部分）
0x31: type | length(i) | data
```

當資料報不是封包中的最後一個訊框時，請使用附帶長度的形式（`with_length: true`）；無長度形式較為精簡，但必須位於封包末端。`max_datagram_frame_size`（傳輸參數 `0x20`）用於宣告對端支援此功能。

## 參考資料 {#references}

參考 KAT 與規格檔案：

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
