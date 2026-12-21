---
sidebar_position: 2
title: "QUIC フレーム (RFC 9000 §19)"
description: "core.net.quic.frame におけるすべての QUIC フレーム型のバイト単位のワイヤレイアウトと分類。"
locale: "ja"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/ja/docs/stdlib/net/quic/frames"
---

# QUIC フレーム — RFC 9000 §19 {#quic-frames-rfc-9000-19}

すべての QUIC パケットはフレーム列を運びます。フレーム層は `core.net.quic.frame`（`core/net/quic/frame.vr`）にあり、24 個のバリアントを持つ単一の直和型 `QuicFrame` を公開します。バリアント数が RFC の型コード数と一致しないのは、複数のワイヤコードが 1 つのバリアントを共有する一方で（`AckFrame` が `0x02`/`0x03`、`StreamFrame` が `0x08`–`0x0F`、`Datagram` が `0x30`/`0x31`）、一部の概念が複数バリアントに分かれているためです（`MaxStreamsBidi` / `MaxStreamsUni`、`StreamsBlockedBidi` / `StreamsBlockedUni`、`ConnectionCloseTransport` / `ConnectionCloseApplication`）。最後のバリアントは RFC 9221 の `Datagram` です。各フレームは次の形式でシリアライズされます。

```
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`、`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>`、および `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` がシリアライズとパースを担い、デコード失敗は `FrameError`（`Truncated`、`InvalidType(UInt64)`、`InvalidValue(Text)`、`VarintFailure`）として報告されます。

## フレームカタログ {#frame-catalogue}

| 型 | 名称 | ACK 誘発 | プローブ | 節 | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM`（8 通りのフラグ組合せ） | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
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
| 0x1C | `CONNECTION_CLOSE`（トランスポート） | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE`（アプリケーション） | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM`（長さなし / 長さ付き） | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

「ACK 誘発」列はピアが `max_ack_delay` 以内に ACK を返送する必要があるかを決めます。「プローブ」は未検証パス上で送信してよいフレーム（RFC 9000 §9.1）を示します。`QuicFrame` は `core/net/quic/frame.vr` で 3 つの公開述語 `is_ack_eliciting()`、`is_probing()`、`is_flow_controlled()`（`StreamFrame` のみ `true`）を提供します。

## 可変長整数エンコーディング {#variable-length-integer-encoding}

RFC 9000 で `(i)` が付いたすべてのフレームフィールドは QUIC varint (§16) です。先頭バイトの上位 2 ビットが全長を符号化します。

| プレフィックス | 長さ | 値の範囲 |
|:------:|:------:|-------------|
| `00` | 1 バイト | 0 ..= 63 |
| `01` | 2 バイト | 0 ..= 16,383 |
| `10` | 4 バイト | 0 ..= 2³⁰ − 1 |
| `11` | 8 バイト | 0 ..= 2⁶² − 1 |

プリミティブは `core.encoding.varint` の `quic_encode`、`quic_encode_into`、`quic_decode` です。RFC 9000 §A.1 の全例題は [`varint_examples_errors_kat`](#references) で網羅されています。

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

## STREAM フレーム型バイト {#stream-frame-type-byte}

`STREAM` (§19.8) は 3 つのフラグビットを型バイト自体に符号化します。

```
Type = 0b00001OLF   （各ビットの意味）
  O = OFF ビット（offset フィールドあり）
  L = LEN ビット（length フィールドあり）
  F = FIN ビット（このストリームの最終フレーム）
```

`core.net.quic.frame.encode_frame` は常に `L` を立て、`offset > 0` のときに限り `O` を立て、フレームの `fin` フィールドに応じて `F` を立てます。結果の型バイト値は次の通りです。

| 型 | 条件 |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

`0x08`、`0x09`、`0x0C`、`0x0D` もワイヤ上では有効であり（`LEN` ビットが 0 — 長さは包含パケット末尾から決定）、`decode_frame` はこれらを受理します。`encode_frame` は 1 パケット内に複数フレームを結合できるよう、`L` ビット付きの形式のみを出力します。

`core.net.quic.connection_sm.stream_assembler` の `assemble_stream_frames`（`AssemblyBudget.from_caps` と組み合わせて使用）は、エンコード済みフレーム全体をパケット容量および輻輳ウィンドウに対して計上します。接続フロー制御クレジットを消費するのは新たに送出されるアプリケーションバイトのみです。閉じられたストリームはデータクレジットが 0 でもヘッダーが収まれば空の `FIN` を送出できます。新しいフレームは次の未送信オフセットから始まり、返されるカーソルは最後にフレームを送出したストリームの次を指します。

## ACK フレームレイアウト {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← 先頭範囲の長さ
    ACK Range (..) ... ,       ← (gap, range_length) の組
    [ECN Counts (..)],         ← Type = 0x03 のとき 3 個の varint
}
```

範囲はパケット番号の降順で格納されます。範囲 `i` と範囲 `i + 1` の間隔は `prev.smallest = curr.largest + gap + 2` を満たします (§19.3.1)。`ECN Counts` トレーラーは Type = `0x03` のときにのみ存在し、ECT(0)、ECT(1)、CE カウンタの 3 つの varint を運びます。

`AckRanges`（`core.net.quic.ack_ranges`）は `List<AckRange>` をラップし、すべての `insert_pn` 呼び出しが互いに重ならず、厳密な降順で、間隔 2 以上の区間集合を保つようにします（実行時には `is_valid()` で検証でき、対順序・単元区間・隣接統合の各ステップは `v3_ackranges_theorem.vr` で `verum verify` により形式検証されています）。

## CONNECTION_CLOSE {#connectionclose}

2 つの異なる型バイトがトランスポート層エラーとアプリケーション層エラーを区別します (§19.19 / §19.20)。

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

トランスポートバリアントの `frame_type` フィールドはエラーを引き起こしたフレーム種別を識別します（`0` = 汎用）。どちらのバリアントも ACK 誘発ではありません (§13.2.1) — ピアは `CONNECTION_CLOSE` に対して ACK を返してはなりません。`core.net.quic.error.TransportErrorCode` は登録済みの 17 個のトランスポートエラー（`0x00`〜`0x10`）と TLS アラート中継用の `CRYPTO_ERROR_BASE = 0x0100` を定義します。

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

2 つの型バイトが長さなしデータグラムと長さ付きデータグラムを区別します。

```
0x30: type | data（パケット残部をすべて消費）
0x31: type | length(i) | data
```

パケット内の最終フレームでない場合は長さ付き形式（`with_length: true`）を使用します。長さなし形式は軽量ですが末尾に配置する必要があります。ピアの対応有無は `max_datagram_frame_size`（トランスポートパラメータ `0x20`）で通知されます。

## 参照 {#references}

参照 KAT および仕様ファイル:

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
