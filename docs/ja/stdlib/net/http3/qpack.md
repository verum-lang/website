---
sidebar_position: 3
title: "QPACK ヘッダ圧縮（RFC 9204）"
description: "静的および動的テーブル、プレフィックス付き整数エンコーディング、ハフマンコーデック、エンコーダ／デコーダストリーム命令、およびフィールドセクション API。"
status: partial
status_detail: "core.net.http3.qpack セッションアダプタは core-tests/net/http3/qpack において stable であり、より細かい core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} スイートは部分的なインタプリタカバレッジを備えています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/ja/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK は、HTTP/3 の順不同な QUIC ストリームに合わせて HPACK を適合させたものです。リクエストヘッダブロックの内部でインラインに動的テーブルを変更する代わりに、QPACK はテーブルの更新を専用の一方向*エンコーダ*ストリームおよび*デコーダ*ストリームへ分離することで、独立したリクエスト間でのヘッドオブラインブロッキングを回避します。

## クイックスタート {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // RFC 9204 Appendix A の正規静的エントリ (:method: GET = インデックス 17) を検索します。
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // ステートレスな QPACK フィールドセクション (RIC = 0, Delta Base = 0) をエンコードおよびデコードします。
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## サブモジュール構成（`core.net.h3.qpack`） {#submodule-layout-core-net-h3-qpack}

| モジュール | 役割 |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 Appendix A — 99 個の静的エントリ（`STATIC_TABLE_SIZE`、`get`、`find`） |
| `core.net.h3.qpack.dynamic_table` | 参照追跡付き最古優先（oldest-first）追い出しを行うバイト上限付き動的テーブル |
| `core.net.h3.qpack.integer` | プレフィックス付き整数コーデック（RFC 9204 §4.1.1） |
| `core.net.h3.qpack.huffman` | 正準 RFC 7541 Appendix B ハフマンエンコーダおよびデコーダ |
| `core.net.h3.qpack.encoder` | ステートレスなフィールドセクションエンコーダ（`encode_field_section`、RIC=0 / Delta Base=0） |
| `core.net.h3.qpack.decoder` | フィールドセクションデコーダおよび `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | エンコーダストリームおよびデコーダストリーム命令コーデック |
| `core.net.h3.qpack.session` | 動的エンコーディング（`encode_stream`）と双方の制御ストリームを協調させる状態付き `QpackSession` |

## プレフィックス付き整数（§4.1.1） {#prefixed-integers-4-1-1}

整数はオペコードバイトの下位 `N` ビットにパックされ、`value >= 2^N - 1` のときは 7 ビット継続バイト（最上位ビットをセット）へと展開されます。

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

5 ビットプレフィックスの例：

| 値 | ワイヤバイト |
| ---: | --- |
| `10` | `0x0A`（オペコード `0x00`） |
| `31` | `0x1F 0x00`（インライン最大値 + ゼロ継続） |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A`（オペコード `0xC0`） |

## 静的および動的テーブル（§3.2） {#static-and-dynamic-tables-3-2}

### 静的テーブル（`static_table`） {#static-table-statictable}

99 個の不変エントリ（`0..=98`）。`:authority`（`0`）、`:path: /`（`1`）、`:method: GET`（`17`）、`:method: OPTIONS`（`19`）、`:scheme: https`（`23`）、`:status: 200`（`25`）、`:status: 500`（`71`）、および `user-agent`（`95`）などが含まれます。

エントリの読み取りには `core.net.h3.qpack.static_table.get(index)` を使用します。`index >= 99` の静的インデックス付きフィールドは `QpackDecodeError.InvalidIndex(index)` を返します。ステートレスな `decode_field_section` に動的インデックス付きフィールドを渡すと `DynamicTableNotSupported` が返るため、動的参照には `QpackSession` または `core.net.http3.qpack.QpackDecoder` を使用してください。

### 動的テーブル（`dynamic_table`） {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` はバイト単位の上限を設定し、アクティブ容量 `0` で開始します。`set_capacity` は `max_capacity` を超える値を `DynamicTableError.CapacityExceedsSettings` で拒否します。各エントリのコストは `name.len() + value.len() + 32` バイトです。追い出しは未参照の最古エントリから順に行われ、未解決のストリーム参照を持つエントリの追い出しは拒否されます。`insert` と `duplicate` は割り当てられた絶対インデックスを保持する `Result<UInt64, DynamicTableError>` を返し、`get_by_absolute` で参照します。

## エンコーダおよびデコーダストリーム命令（§4.3） {#encoder-and-decoder-stream-instructions-4-3}

### エンコーダストリーム（§4.3.1） {#encoder-stream-4-3-1}

| 上位ビット | 命令 | プレフィックス幅 |
| :---: | --- | :---: |
| `001` | 動的テーブル容量の設定 | 5 ビット |
| `1T` | 名前参照付き挿入（`T=1` 静的、`T=0` 動的） | 6 ビット |
| `01H` | リテラル名付き挿入（`H=1` ハフマン） | 5 ビット |
| `000` | 既存の動的エントリの複製 | 5 ビット |

### デコーダストリーム（§4.3.2） {#decoder-stream-4-3-2}

| 上位ビット | 命令 | プレフィックス幅 |
| :---: | --- | :---: |
| `1` | セクション確認応答（`stream_id`） | 7 ビット |
| `01` | ストリームキャンセル（`stream_id`） | 6 ビット |
| `00` | 挿入カウント増分（`delta`） | 6 ビット |

## フィールドセクション（§4.5） {#field-sections-4-5}

すべての `HEADERS` または `PUSH_PROMISE` ペイロードは 2 フィールドのプレフィックスで始まります。

```text
[Encoded Required Insert Count (8 ビットプレフィックス)]
[Sign-bit + Delta Base (7 ビットプレフィックス)]
[field lines...]
```

静的のみのブロックは `0x00 0x00` で始まります。フィールド行のオペコード（`T` = 静的、`N` = 非インデックス化、`H` = ハフマン）：

| 上位ビット | フィールド行表現 | プレフィックス |
| :---: | --- | :---: |
| `1T` | インデックス付きフィールド行 | 6 ビット |
| `01NT` | 名前参照付きリテラルフィールド行 | 4 ビット |
| `001NH` | リテラル名付きリテラルフィールド行 | 3 ビット |
| `0001` | ポストベース インデックス付きフィールド行 | 4 ビット |
| `0000N` | ポストベース名前参照付きリテラルフィールド行 | 3 ビット |

たとえば、`GET https://example.com/` の静的擬似ヘッダは `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` としてエンコードされます（`:method GET` = `0xC0 | 17`、`:scheme https` = `0xC0 | 23`、`:path /` = `0xC0 | 1`）。

## ハフマンコーデック（RFC 7541 Appendix B） {#huffman-codec-rfc-7541-appendix-b}

文字列リテラルの値は先頭の `H` フラグと 7 ビットプレフィックス付きバイト長を持ちます（リテラル名は `001NHxxx` フィールド行では 3 ビット長プレフィックス、`01Hxxxxx` `InsertWithLiteralName` エンコーダ命令では 5 ビットプレフィックスを使用します）。エンコーダは生バイト列より厳密に短い場合にのみハフマンエンコーディングを選択します。デコーダは末尾 0〜7 ビットの `1` の EOS パディングを受け入れ、完全な EOS コード、7 ビットを超えるパディング、または切り詰められた符号語を拒否します。

:::note{title="macOS ネイティブコンパイルに関する注記"}
インタープリタは 256 バイトのハフマンアルファベット全体を往復変換できます。macOS ネイティブ AOT コンパイルは現在、デコーダの固定サイズ作業配列のローワリング時に停止します。
:::

## 状態付きセッション API（`core.net.http3.qpack`） {#stateful-session-api-core-net-http3-qpack}

`QpackHeaderField` 上のステートレスセクションには `core.net.h3.qpack.{encode_field_section, decode_field_section}` を使用してください。HTTP/2 `HeaderField` 値上の状態付き動的圧縮には、ネゴシエートされたテーブル容量およびブロックストリーム上限を指定して `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` を構築します。

1. 可変の `QpackEncoder` 上で `encode` を呼び出し、フィールドセクションおよびエンコーダストリーム命令を別々の出力バッファへ追記します。
2. 順序通りのエンコーダストリームバイト列を `QpackDecoder.feed_encoder_stream` へ投入し（部分命令は呼び出しを跨いでバッファリングされます）、その後 `stream_id` と完全なフィールドセクションを指定して `decode` を呼び出します。
3. `DecodeOutput.Blocked` が返された場合は、エンコード済みセクションを保持してさらなるエンコーダ更新の到着後に再試行するか、ストリームを破棄する際に `cancel_stream` を呼び出します。ネゴシエートされたブロックストリーム上限を超えると `BlockedStreamLimitExceeded` が返されます。
4. `take_decoder_stream` でデコーダフィードバックを取り出し、未解決の動的テーブル参照を解放できるようピアの `feed_decoder_stream` へ渡します。

## 関連項目 {#see-also}

- [`core.net.h3` 概要](/ja/docs/stdlib/net/http3/) — モジュールマップと適合性表。
- [HTTP/3 フレーム](/ja/docs/stdlib/net/http3/frames) — `HEADERS`、`PUSH_PROMISE`、および QPACK ストリームプレフィックス。
- [`core.net.http2`](/ja/docs/stdlib/http2) — RFC 7541 ハフマンテーブルを共有する HPACK。
