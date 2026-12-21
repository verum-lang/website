---
title: "core.compress — 圧縮コーデック"
description: "Gzip、生 DEFLATE、zlib、LZ4、Brotli、および Zstd 圧縮、有界デコード、およびコーデック選択。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/ja/docs/stdlib/compress"
---

# `core.compress` — 圧縮コーデック {#core-compress-compression-codecs}

Gzip、生 DEFLATE、zlib、LZ4、Brotli、および Zstd は Verum で書かれたエンコーダと有界デコーダを提供します。`Identity` は圧縮せずにバイト列をコピーします。

## 1 つの gzip メンバーをデコードする {#decode-one-gzip-member}

この完全なプログラムは固定の gzip メンバーをデコードし、その出力を検証します。プロジェクト内で `verum run --tier interpret` を使用して実行してください。

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // "hello\n" の UTF-8 バイト列を含む 1 つの完全な gzip メンバー。
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

この例はインタプリタ実行を検証するものであり、すべての圧縮操作に対するネイティブ AOT サポートを確立するものではありません。

## デコード契約 {#decoding-contract}

以下のデコードメソッドは `input: &[Byte]`、正の `max_output_bytes: Int`、および `out: &mut List<Byte>` を受け取り、成功時には追記されたバイト数を伴う `Result<Int, CompressError>` を返します。

| メソッド | 受け付ける入力 |
|---|---|
| `Gzip.decode` | 1 つ以上の連続した完全な gzip メンバー。 |
| `Gzip.decode_single` | 厳密に 1 つの完全な gzip メンバー。 |
| `Deflate.decode` | コンテナを持たない、1 つの完全な生 DEFLATE ストリーム。 |
| `Zlib.decode` | 有効なウィンドウ、ヘッダ、および Adler-32 チェックサムを持つ単一の zlib ストリーム。 |
| `Lz4.decode` | スキップ可能フレームおよび依存ブロックを含む完全な LZ4 フレーム。 |
| `Lz4.decode_raw` | 単一の生 LZ4 ブロック。 |
| `Brotli.decode` | 厳密に 1 つの完全な Brotli ストリーム。 |
| `Zstd.decode` | 連結フレームおよびスキップ可能フレームを含む完全な Zstandard フレーム。 |
| `Zstd.decode_with_dict` | 共有履歴プレフィックスまたは学習済み辞書を伴う Zstandard フレーム。 |

制限はすべてのメンバーまたはフレームにわたって追記されるバイト数の合計に適用されます。既存の出力バイト列は保持されます。失敗した場合、先行するメンバーが正常にデコードされた後に後続のメンバーが失敗した場合を含め、`out` は変更されません。デコーダは出力を追記する前にステージングするため、この API をストリーミングリーダーとして扱うのではなく、デコード用バッファと出力先の両方に十分なメモリを見積もってください。

gzip デコードはヘッダ、任意のヘッダフィールド、存在する場合はヘッダ CRC、ペイロード CRC32、および ISIZE を検証します。DEFLATE は非圧縮（stored）、固定ハフマン、および動的ハフマンブロックをサポートします。不正な符号木、予約済みシンボル、不可能な後方参照、および切り詰められた入力は拒否されます。ゼロパディングを含む末尾バイト列は拒否され、`decode_single` は 2 つ目の gzip メンバーも拒否します。CRC および長さチェックは破損を検出しますが、送信者を認証するものではありません。

## Brotli ストリーム {#brotli-streams}

`br` でエンコードされた HTTP コンテンツには `Algorithm.Brotli` を使用してください。デコーダは [RFC 7932 静的辞書](https://www.rfc-editor.org/rfc/rfc7932.html#section-8)を自動的に使用します。後方参照はストリームのウィンドウ内のメタブロック境界をまたぐことができます。すでに `out` にあるバイト列がその履歴に入ることはありません。

`max_output_bytes` 制限はすべてのメタブロックの結合出力の上限を定めます。`Brotli.decode` はバイト列を追記する前に最終パディングを検査します。切り詰め、非ゼロのパディングビット、および 2 つ目のストリームを含む末尾データは `CorruptInput` を生成します。エラー時、`out` は元の内容を保持します。

インタプリタはリファレンス Brotli ツールからのストリームを読み取り、それらがデコード可能なストリームを書き出すことができます。ソースからデコーダをコンパイルする際、LLVM バックエンドは [`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr) 内のパック配列読み取りに対して `Unproven native array storage` を報告する場合があります。この診断に遭遇した場合は、`verum run --tier interpret` でプロジェクトを実行してください。

## Zstandard フレームと辞書 {#zstandard-frames-and-dictionaries}

通常のフレームには `Algorithm.Zstd` を使用してください。デコーダは生ブロック、繰り返しバイトブロック、および圧縮ブロックを受け付けます。宣言されたコンテンツサイズを検査し、存在する場合は XXH64 チェックサムの下位 32 ビットを検証します。各フレームは新しい履歴で開始されます。出力先に以前からある内容で後方参照を満たすことはできません。

辞書圧縮では、`Zstd.encode_with_dict(input, dict, level, out)` および `Zstd.decode_with_dict(input, dict, max_output_bytes, out)` を呼び出します。両側で同じバイトスライスを `dict` として渡してください。学習済み [Zstandard 辞書](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)には識別子、エントロピーテーブル、および初期一致距離が含まれます。フレームが非ゼロの辞書識別子を指定している場合、識別子の欠落または不一致は `DictionaryMismatch` を生成します。生の履歴には識別子がありません。異なる生プレフィックスをデコーダは確実に検出できないため、正しいプレフィックスを別途管理してください。

## 制限とエラー {#limits-and-errors}

デコーダを呼び出す前に圧縮済み入力を制限し、アプリケーションにとって現実的な出力バジェットを選択してください。正の展開制限は、受信リクエストサイズ、同時リクエスト数、またはデコード済みバイト列内部のフォーマットに対する制限を置き換えるものではありません。gzip 圧縮された tar アーカイブの場合は、まずデコードしてから独自のリソースポリシーを指定して[厳格な tar リーダー](/ja/docs/stdlib/archive#strict-complete-stream-reading)を呼び出してください。

| エラー | 意味 |
|---|---|
| `CorruptInput(Text)` | 不正なフレーミング、切り詰め、チェックサム、または圧縮データ。 |
| `OutputTooLarge { limit }` | 非正の出力制限、またはバジェットを超過する展開。 |
| `UnsupportedAlgorithm(Algorithm)` | 利用不可なアルゴリズムに対する宣言済みエラー。 |
| `BufferTooSmall { need, have }` | 固定出力ストレージ不足に対する宣言済みエラー。 |
| `InvalidLevel { algo, level }` | 不正なエンコーダレベルに対する宣言済みエラー。 |
| `DictionaryMismatch` | 非互換または利用不可な辞書。 |
| `IoFailure(Text)` | I/O エラーまたはサイズオーバーフローのキャリア（例: `Zstd.encode` のサイズ検査）。 |

zlib および LZ4 インタフェースはプリセット辞書を受け付けません。辞書を宣言するストリームは `DictionaryMismatch` で失敗します。

## 圧縮レベルの選択 {#choose-a-compression-level}

`Gzip.encode`、`Deflate.encode`、および `Zlib.encode` では、レベル 0 は圧縮せずにブロックを格納します。レベル 1 から 9 は繰り返しシーケンスの探索深度を設定します。エンコーダは非圧縮（stored）ブロックまたは固定ハフマンブロックを書き込みます。範囲外のレベルは 6 を選択します。

`Lz4.encode` はブロックチェックサムとコンテンツチェックサム付きの最大 64 KiB の独立ブロックを書き込みます。レベル 1 から 12 が探索の労力を制御します。その他の値はレベル 1 を選択します。周囲のフォーマットがすでにフレーミングを提供しており、リーダーが単一ブロックを期待している場合は `Lz4.encode_raw` を使用してください。

`Brotli.encode` はレベル 0 から 11 を受け付け、22 ビットウィンドウを使用します。高いレベルほど大きな探索テーブルとより短い一致を許容します。範囲外のレベルは 4 を選択します。ウィンドウを 10 から 24 ビットに設定するには `Brotli.encode_with(input, level, window_bits, out)` を使用してください。その他のウィンドウ設定は 22 を選択します。

`Zstd.encode` は生ブロック、同一バイトの連続（run）、および先行バイト列への一致を使用します。圧縮ブロックあたり最大 1 つ一致を書き込みます。レベル 1–5 と 6–22 は 2 つの探索テーブルサイズを選択します。−131072 までの負のレベルは、探索ストライドを 64 バイトに制限したより小さなテーブルを選択します。レベル 0 およびこの範囲外の値はレベル 3 を選択します。エンコーダは任意のコンテンツチェックサムを省略します。レベル番号は他のエンコーダと同じ圧縮率を意味するものではありません。

## モジュールレイアウト {#module-layout}

| モジュール | 型および操作 |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. gzip および zlib フレーミングを備えた共有 DEFLATE エンコーダおよびデコーダ。 |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with`, および `Brotli.decode`. |
| `core.compress.mod_zstd` | Zstandard フレーム、生履歴、および学習済み辞書。 |
| `core.compress.mod_lz4` | LZ4 フレームおよび生ブロック。 |

Verum 実装は、gzip に CRC32、zlib に Adler-32、LZ4 に XXH32、Zstandard フレームに XXH64 を使用します。各ネイティブ実行可能ファイルの依存関係は個別に確認してください。

## アルゴリズム選択 {#algorithm-selection}

`Algorithm` には `Gzip`、`Deflate`、`Zlib`、`Brotli`、`Zstd`、`Lz4`、および `Identity` が含まれます。`content_encoding()` は HTTP トークンを返し、`Algorithm.from_content_encoding(&Text)` は大文字小文字を区別せずにトークンをパースし、未知のトークンに対しては `Maybe.None` を返します。

| アルゴリズム | トークン |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

このヘルパーは曖昧な `deflate` トークンを生の `Deflate` にマッピングします。プロトコルが zlib フレーミングを要求する場合は、明示的に `Algorithm.Zlib` を選択してください。

## プロトコルとディスパッチ {#protocol-and-dispatch}

`Codec` は `ALGORITHM` 関連定数に加えて `encode` および `decode` メソッドを宣言します。エンコードはレベルを受け取り、デコードは出力制限を受け取ります。どちらもバイトスライスと可変出力リストを受け取り、追記されたバイト数を `Result<Int, CompressError>` を通じて返します。組み込みのコーデックユニット型（`Gzip`、`Deflate`、`Zlib`、`Brotli`、`Zstd`、`Lz4`）は、`implement Codec for ...` ブロックではなく固有アイテムとして `ALGORITHM`、`encode`、および `decode` を公開します。

実行時にコーデックを選択するには、フリー関数の `encode` および `decode` に `Algorithm` を渡します。`Algorithm.Identity` の場合、どちらの関数も入力バイト列を既存の出力先に追記します。デコードには正の制限が必要です。入力がそれを超過した場合は、`CompressError.OutputTooLarge { limit }` にマッチして指定された制限値を読み取れます。出力先には依然として以前のバイト列のみがそのまま残ります。

## 関連項目 {#see-also}

- [アーカイブパッケージング](/ja/docs/stdlib/archive) — デコード済みバイト列内部の名前付きエントリ。
- [エンコーディング形式](/ja/docs/stdlib/encoding) — JSON や Base64 を含むデータ表現。
- [ネットワーキング](/ja/docs/stdlib/net) — HTTP 統合およびトランスポート。
- [デコーダ実装](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
