---
sidebar_position: 3
title: "QPACK ヘッダ圧縮 (RFC 9204)"
description: "静的・動的テーブル、プレフィックス付き整数エンコーディング、ハフマンコーデック、エンコーダ／デコーダストリーム命令、およびフィールドセクション。"
locale: "ja"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/ja/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK は、HTTP/3 の順不同なストリーム配信に適応させた HPACK の変種です。
ストリーム内で動的テーブルを更新する HPACK とは異なり、QPACK は
テーブルの変更を独立した *エンコーダ* ストリームおよび *デコーダ* ストリームに
分離するため、リクエストストリーム上のフィールドセクションはヘッドオブラインブロッキングを
引き起こすことなくテーブルを参照できます。

`core.net.h3.qpack` のモジュール構成：

| モジュール | 役割 |
|------------|------|
| `qpack.static_table` | RFC 9204 Appendix A — 99 個の静的エントリ |
| `qpack.dynamic_table` | 最古優先（oldest-first）の追い出しを行うバイト数制限付きテーブル |
| `qpack.integer` | プレフィックス付き整数コーデック (§4.1.1) |
| `qpack.huffman` | ハフマンエンコーダ／デコーダ (RFC 7541 Appendix B) |
| `qpack.encoder` | フィールドセクション出力器 |
| `qpack.decoder` | フィールドセクションパーサ + `QpackHeaderField` |
| `qpack.instructions` | エンコーダ＋デコーダストリームのオペコード |
| `qpack.session` | エンコーダ／デコーダをそれぞれのストリームに結び付けるラッパー |

## プレフィックス付き整数 (§4.1.1) {#prefixed-integers-4-1-1}

整数は、先頭バイトの下位ビットに配置された可変長プレフィックスと、
最上位ビットを立てた後続バイト列でエンコードされます。

```
if value < 2^N - 1:
    emit [opcode | value]           ← N ビットプレフィックス + オペコード
else:
    emit [opcode | (2^N - 1)]       ← マスクオーバーフロー
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← 継続ビットをセット
        remaining /= 128
    emit [remaining]                ← 最終バイト、最上位ビットはクリア
```

例（オペコード 0x00 を伴う 5 ビットプレフィックス）：

| 値 | ワイヤ表現 |
|---:|------------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00`（インライン上限の後に継続値 0） |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A`（オペコード 0xC0、5 ビットプレフィックス） |

[`qpack_integer_kat`](#references) を参照してください。

## 静的テーブル (§3.2.2) {#static-table-3-2-2}

仕様策定時に固定された 99 個のエントリで構成されます。代表的な行は次のとおりです。

| インデックス | 名前 | 値 |
|-------------:|------|----|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

エントリを読み取るには `core.net.h3.qpack.static_table.get(index)` を使用します。
フィールドデコーダはインデックス指定された名前と値を順に返します。
インデックス 99 の静的インデックス付きフィールドは `QpackDecodeError.InvalidIndex(99)` を返します。
フィールドセクションデコーダ内の動的インデックス付きフィールドは `DynamicTableNotSupported` を返します。
動的エントリを参照するセクションをデコードするにはセッションを使用してください。

## 動的テーブル (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` はバイト単位の上限を設定します。テーブルは容量 0 で
開始します。`set_capacity` は上限を超える値に対して `DynamicTableError.CapacityExceedsSettings` を
返して拒否します。各エントリは名前と値の UTF-8 バイト長に 32 バイトを加えたコストを
消費します。追い出しは最も古いエントリから開始し、まだ参照が残っているエントリに
到達すると停止します。

`insert` と `duplicate` は絶対 `UInt64` インデックスを返します。
`get_by_absolute` は `Maybe<DynEntry>` を返します。フィールドセクションでは、
より新しいエントリを指す post-base インデックスを含め、セクションのベースからの相対インデックスを使用します。

[`qpack_dynamic_table`](#references) を参照してください。

## エンコーダストリーム命令 (§4.3.1) {#encoder-stream-instructions-4-3-1}

オペコードの分類（先頭バイトの上位ビット）：

| オペコード | 命令 | プレフィックス幅 |
|:----------:|------|:----------------:|
| `001` | Set Dynamic Table Capacity | 5 ビット |
| `1T`  | Insert with Name Reference（T = 静的フラグ） | 6 ビット |
| `01H` | Insert with Literal Name（H = ハフマンフラグ） | 5 ビット |
| `000` | Duplicate（既存エントリの参照） | 5 ビット |

オペコードのバイトレイアウト：

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → 静的、T=0 → 動的)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

[`qpack_instructions_kat`](#references) を参照してください。

## デコーダストリーム命令 (§4.3.2) {#decoder-stream-instructions-4-3-2}

| オペコード | 命令 | プレフィックス幅 |
|:----------:|------|:----------------:|
| `1`    | Section Acknowledgement | 7 ビット |
| `01`   | Stream Cancellation | 6 ビット |
| `00`   | Insert Count Increment | 6 ビット |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## フィールドセクション (§4.5) {#field-sections-4-5}

フィールドセクションは `HEADERS` または `PUSH_PROMISE` フレームのペイロードです。
プレフィックスは次の構造を持ちます。

```
[Encoded Required Insert Count（8 ビットプレフィックス、varint）]
[Sign-bit + Delta Base（7 ビットプレフィックス、varint）]
[フィールド行...]
```

静的のみのセクションは `0x00 0x00` で始まります。次のバイトの上位ビットが表現形式を識別します。
`T` がセットされている場合は静的テーブルを選択し、`N` はインデックス化してはならないフィールドを示し、
`H` はハフマン符号化された名前を示します。

| オペコード | フィールド行 | プレフィックス |
|:----------:|--------------|:--------------:|
| `1T` | Indexed | 6 ビット |
| `01NT` | Literal with a name reference | 4 ビット |
| `001NH` | Literal with a literal name | 3 ビット |
| `0001` | Indexed, post-base | 4 ビット |
| `0000N` | Literal with a post-base name reference | 3 ビット |

例 — `:method: GET`（静的インデックス 17）：

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — インデックス付きフィールド行、静的
```

例 — `GET https://example.com/` の 3 フィールドリクエスト行：

```
[0x00 0x00]
[0xD1]             ← :method GET (静的 17)
[0xD7]             ← :scheme https (静的 23)
[0xC1]             ← :path / (静的 1)
```

[`qpack_field_section_kat`](#references) を参照してください。

## ハフマンコーデック (RFC 7541 Appendix B) {#huffman-codec-rfc-7541-appendix-b}

QPACK は HPACK のハフマンテーブルを再利用します。フィールド行内の文字列は、
ハフマン符号化とリテラル符号化のどちらを用いるかを示す先頭ビットを持ちます。

```
[H x x x x x x x]   ← H = ハフマンフラグ、長さ用の 7 ビットプレフィックス
[エンコード済みバイト列...]
```

エンコーダは、エンコード後の長さが生のバイト長よりも厳密に短い場合に限り
ハフマン符号化を選択します。[`qpack_huffman_roundtrip`](#references) および
[`rfc9204_qpack_huffman`](#references) を参照してください。

公開デコーダは、EOS プレフィックスからの 0〜7 ビットの末尾の 1 ビット列を受理します。
入力中の完全な EOS 符号、より長いパディング、および不完全な符号語は拒否します。
RFC の符号表を用いると、`www.example.com` は 89 個の内容ビットを使用し、12 バイトを占めます。
インタプリタは 256 バイトのアルファベット全体のラウンドトリップも行えます。
macOS 上でのネイティブコンパイルは、現在デコーダの固定サイズ作業配列をローワリングする段階で停止します。

## API サーフェス {#api-surface}

`QpackHeaderField` を用いるステートレスなセクションには、`core.net.h3.qpack.encode_field_section` と
`decode_field_section` を使用します。HTTP/2 の `HeaderField` 値に対しては、
`core.net.http3.qpack` が `QpackEncoder` と `QpackDecoder` を公開しています。
各インスタンスはミュータブルなセッション状態を所有します。両方とも、合意された
テーブル容量とブロック済みストリーム上限を指定して構築します。

1. ミュータブルなエンコーダ上で `encode` を呼び出します。これにより、フィールドセクションと
   エンコーダストリームの更新が別々の出力バッファに追記されます。
2. 順序付けられた更新を `feed_encoder_stream` に供給します。1 回の呼び出しで命令の一部だけを
   渡すこともできます。ストリーム ID と完全なフィールドセクションを指定して、ミュータブルなデコーダ上で
   `decode` を呼び出します。
3. `DecodeOutput.Blocked` が返された場合は入力を保持し、さらなる更新が到着した後に同じストリーム上で
   再試行します。ストリームを放棄する場合は `cancel_stream` を呼び出します。
   ネゴシエートされた上限を超えると `BlockedStreamLimitExceeded` が返されます。
4. `take_decoder_stream` から得たバイト列をピアの `feed_decoder_stream` に送信します。
   このフィードバックには、確認応答、挿入カウントの増分、および未解放の参照を解放するキャンセルが含まれます。

## 参照 {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`
