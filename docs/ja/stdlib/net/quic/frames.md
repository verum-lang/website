---
sidebar_position: 2
title: "QUIC フレーム (RFC 9000 §19)"
description: "core.net.quic.frame におけるすべての QUIC フレーム型のバイト単位のワイヤレイアウトと分類。"
status: partial
status_detail: "core.net.quic.frame、core.net.quic.ack_ranges、および core.net.quic.connection_sm.stream_assembler は、アンブレラの core-tests/net/quic スイートと並んで部分的なインタプリタ適合性カバレッジを備えています。完全なペイロードコーデックおよびネイティブ AOT パリティは引き続き別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/ja/docs/stdlib/net/quic/frames"
---

# QUIC フレーム — RFC 9000 §19 {#quic-frames-rfc-9000-19}

すべての QUIC パケットはフレームの列を運びます。フレームコーデックは `core.net.quic.frame` にあり、24 個のバリアントを持つ単一の `QuicFrame` 直和型を公開しています。バリアント数が RFC の型コード数と異なるのは、複数のワイヤコードが 1 つのバリアントを共有する一方で（`AckFrame` が `0x02`/`0x03`、`StreamFrame` が `0x08`–`0x0F`、`Datagram` が `0x30`/`0x31`）、方向性のある概念が異なるバリアントに分かれているためです（`MaxStreamsBidi`/`MaxStreamsUni`、`StreamsBlockedBidi`/`StreamsBlockedUni`、`ConnectionCloseTransport`/`ConnectionCloseApplication`）。

各フレームは次のようにシリアライズされます。

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`、`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>`、および `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` がシリアライズとパースを処理します。デコード失敗は `FrameError`（`Truncated`、`InvalidType(UInt64)`、`InvalidValue(Text)`、または `VarintFailure`）を返します。

## クイックスタート {#quick-start}

純粋な Verum で RFC 9000 の `MAX_DATA` フレームをエンコードおよびデコードしてラウンドトリップします：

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

## フレームカタログ {#frame-catalogue}

| 型 | 名称 | ACK 誘発 | プローブ | 仕様 |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | はい | RFC 9000 §19.1 |
| `0x01` | `PING` | はい | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | はい | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | はい | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | はい | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | はい | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM`（8 通りのフラグ組み合わせ） | はい | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | はい | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | はい | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS`（bidi/uni） | はい | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | はい | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | はい | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED`（bidi/uni） | はい | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | はい | はい | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | はい | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | はい | はい | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | はい | はい | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE`（トランスポート） | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE`（アプリケーション） | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | はい | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM`（長さなし / 長さ付き） | はい | — | RFC 9221 |

`QuicFrame` は 3 つの述語を公開しています：`is_ack_eliciting()`（`max_ack_delay` 以内にピアの ACK 義務を生じさせる）、`is_probing()`（RFC 9000 §9.1 に基づき未検証パスでの送信を許可する）、および `is_flow_controlled()`（`StreamFrame` のみ `true`）。

## 可変長整数エンコーディング {#variable-length-integer-encoding}

RFC 9000 で `(i)` と記されたすべてのフレームフィールドは QUIC 可変長整数（§16）です。先頭バイトの上位 2 ビットがエンコードされたバイト幅を選択します。

| プレフィックス | 長さ | 値の範囲 |
| :---: | :---: | --- |
| `00` | 1 バイト | `0 ..= 63` |
| `01` | 2 バイト | `0 ..= 16,383` |
| `10` | 4 バイト | `0 ..= 2³⁰ − 1` |
| `11` | 8 バイト | `0 ..= 2⁶² − 1` |

コーデックは `core.encoding.varint`（`quic_encode`、`quic_encode_into`、`quic_decode`）にあります。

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

## `STREAM` フレームの型バイト {#stream-frame-type-byte}

`STREAM`（§19.8）は型バイトの下位ビットに 3 つのフラグビットをパックします。

```text
Type = 0b00001OLF where
  O = OFF ビット（offset フィールドが存在）
  L = LEN ビット（length フィールドが存在）
  F = FIN ビット（このストリームの最終フレーム）
```

`encode_frame` は常に `L` を立て（1 つのパケット内に安全にフレームを合体できるように）、`offset > 0` のときのみ `O` を立て、`fin` に応じて `F` を設定します。

| 型 | 条件 |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

ワイヤ形式 `0x08`、`0x09`、`0x0C`、および `0x0D`（`LEN` が 0 — フレームがパケット末尾まで続く）も `decode_frame` によって受理されます。

`core.net.quic.connection_sm.stream_assembler` では、`assemble_stream_frames`（`AssemblyBudget.from_caps` と対になる）がパケット容量と輻輳ウィンドウに対してはエンコードされたフレーム全体のサイズを課金する一方、接続フロー制御クレジットに対しては新たに出力されたアプリケーションバイトのみを課金します。閉じられたストリームは、データクレジットが 0 であってもヘッダが収まる場合には空の `FIN` フレームを出力できます。

## `ACK` フレームレイアウト {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // 最初の範囲の長さ
    ACK Range (..) ... ,       // (gap, range_length) のペア
    [ECN Counts (..)],         // Type == 0x03 のときの 3 つの varint
}
```

範囲は `prev.smallest = curr.largest + gap + 2` を満たすパケット番号の降順に並びます（§19.3.1）。`AckRanges`（`core.net.quic.ack_ranges`）は、すべての `insert_pn` 呼び出しにわたって gap ≥ 2 の重複しない狭義単調減少区間を維持します（`is_valid()` によって検査されます）。

## `CONNECTION_CLOSE` {#connectionclose}

2 つの異なる型バイトがトランスポートレベルのクローズとアプリケーションレベルのクローズを区別します（RFC 9000 §19.19）。

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

どちらのバリアントも ACK 誘発ではありません（§13.2.1）。`core.net.quic.error.TransportErrorCode` は 17 個の登録済みトランスポートエラーコード（`0x00` から `0x10`）および TLS アラート中継用の `CRYPTO_ERROR_BASE = 0x0100` を定義しています。

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (パケットの残りをすべて消費)
0x31: type || length(i) || data    (明示的な長さ、安全に合体可能)
```

ピアのサポート状況は `max_datagram_frame_size` トランスポートパラメータ（`0x20`）で通知されます。

## 関連項目 {#see-also}

- [`core.net.quic` 概要](/ja/docs/stdlib/net/quic/) — モジュールマップと適合性ステータス。
- [QUIC パケット](/ja/docs/stdlib/net/quic/packets) — エンコードされたフレームがどのようにラップされ保護されるか。
- [QUIC リカバリ](/ja/docs/stdlib/net/quic/recovery) — `AckRanges` および ACK 誘発フレームの損失検出処理。
