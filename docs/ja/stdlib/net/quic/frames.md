---
sidebar_position: 2
title: "QUIC フレーム (RFC 9000 §19)"
description: "core.net.quic.frame におけるすべての QUIC フレーム型のバイト単位のワイヤレイアウトと分類。"
locale: "ja"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "9d927c0af3db9d76"
slug: "/ja/docs/stdlib/net/quic/frames"
---

# QUIC フレーム — RFC 9000 §19 {#quic-frames-rfc-9000-19}

すべての QUIC パケットはフレームの列を運びます。フレーム層は `core.net.quic.frame` にあり、
24 個のバリアントを持つ単一の直和型 `QuicFrame` を公開しています（`core/net/quic/frame.vr:169`）。
この数は RFC の型コードの数とは異なります。複数のコードが 1 つのバリアントを共有する場合
（`AckFrame` は 0x02/0x03 をカバー）や、複数のバリアントが 1 つの概念を分割する場合
（`MaxStreamsBidi` / `MaxStreamsUni`、`ConnectionCloseTransport` /
`ConnectionCloseApplication`）があります。最後の 1 つは RFC 9221 の `Datagram` です。
各フレームは次のようにシリアライズされます。

```
Type (QUIC varint) || [frame-specific fields]
```

## フレームカタログ {#frame-catalogue}

| 型 | 名前 | Ack 誘発 | プロービング | モジュール | KAT |
|---:|------|:--------:|:------------:|------------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM`（8 通りのフラグ組み合わせ） | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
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
| 0x30/31 | `DATAGRAM` (長さなし / 長さ付き) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

「Ack 誘発（Ack-eliciting）」列は、ピアが `max_ack_delay` 以内に ACK を送信しなければならないか
どうかを制御します。「プロービング（Probing）」は、まだ検証されていないパス上を伝送してよい（MAY）
フレームを示します（RFC 9000 §9.1）。どちらの属性も `QuicFrame` の公開述語として提供されています：
`QuicFrame.is_ack_eliciting()` と `QuicFrame.is_probing()`（`core/net/quic/frame.vr:205`, `:216`）。

## 可変長整数エンコーディング {#variable-length-integer-encoding}

RFC 9000 で `(i)` が付けられたすべてのフレームフィールドは QUIC varint（§16）です。
先頭バイトの上位 2 ビットが全体の長さをエンコードします。

| プレフィックス | 長さ | 値の範囲 |
|:--------------:|:----:|----------|
| `00` | 1 バイト | 0 ..= 63 |
| `01` | 2 バイト | 0 ..= 16,383 |
| `10` | 4 バイト | 0 ..= 2³⁰ − 1 |
| `11` | 8 バイト | 0 ..= 2⁶² − 1 |

このプリミティブは `core.encoding.varint` に `quic_encode` / `quic_decode` として存在します。
RFC 9000 §A.1 のすべての実例は、[`varint_examples_errors_kat`](#references) にバイト完全一致で
固定されています。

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

## STREAM フレームの型バイト {#stream-frame-type-byte}

`STREAM` (§19.8) は、型バイト自体に 3 つのフラグビットをエンコードします。

```
Type = 0b00001OLF   ただし
  O = OFF ビット（offset フィールドが存在）
  L = LEN ビット（length フィールドが存在）
  F = FIN ビット（このストリームの最終フレーム）
```

`core.net.quic.frame.encode_frame` は常に `L` をセットし、`offset > 0` の場合に限り `O` をセットし、
フレームの `fin` フィールドに従って `F` をセットします。結果として得られる型バイト値は次のとおりです。

| 型 | 条件 |
|:--:|------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

値 0x08、0x09、0x0C、0x0D はワイヤ上では有効です（LEN ビットがクリアされており、長さは
内包するパケットから導出されます）。warp は 1 パケットに複数のフレームを結合するため、
`L` がセットされた形式のみを送出します。

`assemble_stream_frames` は、エンコードされたフレーム全体をパケット空間および輻輳ウィンドウに
対して計上します。新しいアプリケーションバイトのみが接続のフロー制御クレジットを消費します。
クローズされたストリームは、ヘッダが収まる場合、データクレジットがゼロであっても空の FIN を
1 つ送信できます。新しいフレームは次の未送信オフセットから開始します。返されるカーソルは、
最後にフレームを送出したストリームの次のストリームを選択します。

## ACK フレームのレイアウト {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← 最初の範囲の長さ
    ACK Range (..) ... ,       ← (gap, range_length) のペア
    [ECN Counts (..)],         ← Type = 0x03 のとき 3 つの varint
}
```

範囲は PN の降順で格納されます。範囲 `i` と範囲 `i+1` の間のギャップは
`prev.smallest = curr.largest + gap + 2` を満たします (§19.3.1)。`ECN Counts` トレーラは
Type = 0x03 の場合に限り存在し、ECT(0)、ECT(1)、CE カウンタを表す 3 つの varint を運びます。

`AckRanges` は篩型付けされた `List<AckRange>` であり、`insert_pn` 呼び出しのあらゆる列が
非重複・厳密降順・gap ≥ 2 を保つことが SMT 層によって証明されています（V3 定理）。

## CONNECTION_CLOSE {#connectionclose}

2 つの異なる型バイトが、トランスポート層エラーとアプリケーション層エラーをエンコードします
(§19.19 / §19.20)。

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

トランスポートバリアント上の `frame_type` フィールドは、エラーを引き起こした元のフレームを
識別します（0 = 汎用）。どちらのバリアントも Ack 誘発ではありません (§13.2.1) — ピアは
`CONNECTION_CLOSE` に ACK を返してはなりません（MUST NOT）。`core.net.quic.error.TransportErrorCode` は、
登録済みの 17 個のトランスポートエラーと、TLS アラートの中継に使用される `CRYPTO_ERROR_BASE = 0x0100`
範囲を網羅しています。

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

2 つの型バイトが、長さなしデータグラムと長さプレフィックス付きデータグラムを区別します。

```
0x30: type | data（パケットの残りをすべて消費）
0x31: type | length(i) | data
```

データグラムがパケット内の最後のフレームでない場合は長さ付き形式を使用してください。
長さなし形式はより軽量ですが、末尾に配置する必要があります。`max_datagram_frame_size`
（トランスポートパラメータ 0x20）がピアのサポートを通知します。

## 参照 {#references}

KAT ファイル（すべて型チェック通過）：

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
