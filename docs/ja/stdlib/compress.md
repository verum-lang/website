---
sidebar_position: 35
title: "core.compress — 圧縮コーデック"
description: "有界デコード、伸長爆弾対策、および実行時アルゴリズムディスパッチを備えた純粋 Verum 製の Gzip、生 DEFLATE、zlib、Brotli、Zstd（辞書対応）、および LZ4 コーデック。"
status: partial
status_detail: "インタープリタ適合性テストが mod_gzip、mod_lz4、mod_brotli、および mod_zstd（stable）で通過し、core-tests/compress/mod（partial）におけるトップレベルの Algorithm および CompressError ディスパッチサーフェスをカバーしています。完全なネイティブ AOT パリティは引き続き追跡されています。"
locale: "ja"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/ja/docs/stdlib/compress"
---

# `core.compress` — 圧縮コーデック {#core-compress-compression-codecs}

`core.compress` は、**Ring 5（`domain`）** において **Gzip**（RFC 1952）、**生 DEFLATE**（RFC 1951）、**zlib**（RFC 1950）、**Brotli**（RFC 7932）、**Zstandard**（RFC 8878、生辞書および学習済み辞書を含む）、**LZ4**（フレーム形式および生ブロック）、および **Identity**（ノーオペレーションパススルー）をカバーする純粋 Verum 製のワンショットエンコーダおよび有界デコーダを提供します。

すべてのデコーダは伸長爆弾（decompression bomb）を防ぐために明示的な正の `max_output_bytes` 上限を強制し、エラー発生時に呼び出し側の出力先バッファが一切変更されないようデコード済みバイト列をトランザクション的にステージングします。

## 圧縮コーデックの選択 {#choosing-a-compression-codec}

| コーデック / API | モジュール | 最適な用途 | 注記 |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | 汎用ストレージ、RPC、および繰り返し現れる小さなペイロード | 高い圧縮率と高速性；生辞書および学習済み辞書に対応（`encode_with_dict`） |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | 超高速キャッシュ、WAL フレーム、およびリアルタイムパイプライン | フレーム形式（XXH32 付き `encode`/`decode`）または生ブロック（`encode_raw`/`decode_raw`） |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | 静的 HTTP/Web アセット（`Content-Encoding: br`） | テキスト／HTML／JS に対する最高の圧縮率 |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | レガシー HTTP（`gzip`）、`.tar.gz` アーカイブ、および汎用的な相互運用 | RFC 1952 Gzip（`Gzip`）、RFC 1950 zlib、および RFC 1951 生 DEFLATE |
| **動的ディスパッチ** | `core.compress.Algorithm` | 実行時の `Content-Encoding` ヘッダネゴシエーション | `Algorithm.from_content_encoding` ＋ トップレベルの `encode`/`decode`（`Identity` を含む） |

## クイックスタート {#quick-start}

### gzip メンバーのデコード {#decode-a-gzip-member}

この完全なプログラムは固定の gzip メンバーをデコードし、出力を検証します（`verum run --tier interpret` で実行してください）：

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // "hello\n" の UTF-8 バイト列を含む 1 つの完全な gzip メンバー。
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### 実行時 `Content-Encoding` ディスパッチと Zstd 辞書 {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### LZ4 フレームと生ブロックの使い分け {#lz4-frames-vs-raw-blocks}

ブロックおよびコンテンツの XXH32 チェックサムを備えた自己記述型フレームストリームには `Lz4.encode` / `Lz4.decode` を、外側のコンテナがすでにフレーミングと整合性検査を提供している場合は `Lz4.encode_raw` / `Lz4.decode_raw` を使用してください：

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## コーデックの選択 {#choosing-a-codec}

| コーデック | 整合性チェック | 辞書 | 典型的な用途 |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE（および任意のヘッダ CRC-16） | 不可 | HTTP `Content-Encoding: gzip`、`.tar.gz` アーカイブ、ポータブルなツール間相互運用。 |
| `Deflate` | なし | 不可 | 上位コンテナ内の生 RFC 1951 ストリーム（WebSocket permessage-deflate、zip）。 |
| `Zlib` | Adler-32 | 拒否（`DictionaryMismatch`） | PNG `IDAT` ストリームおよび RFC 1950 フレーム付きペイロード。 |
| `Brotli` | ビットストリーム検証 | 埋め込み RFC 7932 静的辞書 | HTML、CSS、JavaScript、および JSON アセット向けの HTTP `Content-Encoding: br`。 |
| `Zstd` | 任意の XXH64（デコード時に検証） | 生の履歴プレフィックスまたは学習済み RFC 8878 辞書 | `.tar.zst` バンドル、RPC ペイロード、データベースページ、小メッセージ辞書。 |
| `Lz4` | XXH32（フレームモード）/ なし（生モード） | 拒否（`DictionaryMismatch`） | レイテンシ重視のパイプライン、IPC/RDMA バッファ、ログブロック。 |
| `Identity` | なし | 不可 | 同じ `max_output_bytes` ガードを備えたパススルーネゴシエーションフォールバック。 |

## モジュール構成 {#module-layout}

| モジュール | エクスポート | チェックサム / フレーミング |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, `Codec` プロトコル, 自由関数 `encode` と `decode`. | 全コーデック＋ `Identity` にわたる実行時ディスパッチャ。 |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | 共有 DEFLATE コーデック；gzip は CRC-32 + ISIZE、zlib は Adler-32。 |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | RFC 7932 ビットストリーム＋埋め込み静的辞書。 |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | RFC 8878 フレーム、XXH64 コンテンツチェックサム検証、生辞書および学習済み辞書。 |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | LZ4 標準／スキップ可能フレーム（XXH32 ブロック＆コンテンツチェックサム）＋生ブロック。 |

## `Algorithm` と HTTP ネゴシエーション {#algorithm-and-http-negotiation}

`Algorithm` は 7 つのバリアントを持ち、`Display`、`Debug`、`PartialEq`、および `Eq` を実装します：

| バリアント | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | 注記 |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | `"gzip"` に一致（ASCII 大文字・小文字を区別しない） | DEFLATE を包む RFC 1952 コンテナ。 |
| `Algorithm.Deflate` | `"deflate"` | `"deflate"` に一致 | 生 RFC 1951 DEFLATE（ラッパーなし）。 |
| `Algorithm.Zlib` | `"deflate"` | *（明示的に `Algorithm.Zlib` を選択）* | RFC 1950 zlib コンテナ；`Deflate` と HTTP トークンを共有。 |
| `Algorithm.Brotli` | `"br"` | `"br"` に一致 | RFC 7932 高密度テキスト最適化コーデック。 |
| `Algorithm.Zstd` | `"zstd"` | `"zstd"` に一致 | RFC 8878 速度／圧縮率調整可能コーデック。 |
| `Algorithm.Lz4` | `"lz4"` | `"lz4"` に一致 | 高速フレーム／ブロックコーデック。 |
| `Algorithm.Identity` | `"identity"` | `"identity"` に一致 | ノーオペレーションパススルー。 |

未知のトークンは `Maybe.None` を返します。HTTP の `"deflate"` トークンは曖昧であるため、`from_content_encoding` はそれを生の `Algorithm.Deflate` に写像します。ピアが zlib フレーミングを使用する場合は明示的に `Algorithm.Zlib` を選択してください。

## `Codec` プロトコルとユニットコーデック構造体 {#codec-protocol-vs-unit-codec-structs}

`core.compress` は、自由な実行時ディスパッチ関数と並んでワンショット `Codec` プロトコルを定義しています：

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="組み込みユニットコーデック構造体上の固有メソッド"}
組み込みのコーデックユニット型（`Gzip`、`Deflate`、`Zlib`、`Brotli`、`Zstd`、`Lz4`）は、`implement Codec for ...` ブロックではなく固有項目として `ALGORITHM`、`encode`、`decode`、およびコーデック固有の拡張を公開しています。アルゴリズムが静的に既知の場合はそれらを直接呼び出し（`Gzip.encode(...)` など）、実行時ディスパッチには `core.compress.encode(algo, ...)` および `core.compress.decode(algo, ...)` を使用してください。
:::

## コーデックメソッドと圧縮レベル {#codec-methods-and-compression-levels}

すべてのエンコーダは `out` に追記されたバイト数を含む `Result<Int, CompressError>` を返します。すべてのデコーダは `input: &[Byte]`、正の `max_output_bytes: Int`、および `out: &mut List<Byte>` を受け取り、追記されたデコード済みバイト数を返します。

| コーデック | メソッド | レベル（デフォルト / 範囲外フォールバック） | デコード動作 |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` 無圧縮、`1..=9` 探索深さ（デフォルトおよびフォールバック `6`）。 | `decode` は 1 個以上の連続する完全な gzip メンバーを読み取り、`decode_single` はちょうど 1 つのメンバーを受理します。ヘッダ CRC16（存在する場合）、ペイロード CRC-32、および ISIZE を検証します。ゼロパディングを含む末尾の余分なバイト列を拒否します。 |
| `Deflate` | `encode`, `decode` | `0` 無圧縮、`1..=9` 探索深さ（デフォルトおよびフォールバック `6`）。 | 1 つの完全な生 DEFLATE ストリーム（非圧縮、固定ハフマン、および動的ハフマンブロック）をデコードします。末尾の余分なバイト列を拒否します。 |
| `Zlib` | `encode`, `decode` | `0` 無圧縮、`1..=9` 探索深さ（デフォルトおよびフォールバック `6`）。 | CMF/FLG チェックビットおよび Adler-32 トレイラを検証しつつ 1 つの zlib ストリームをデコードします。事前定義辞書ストリームは `DictionaryMismatch` で失敗します。 |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11`（デフォルトおよびフォールバック `4`）；`window_bits` `10..=24`（デフォルトおよびフォールバック `22`）。 | 埋め込み静的辞書を用いて 1 つの完全な RFC 7932 ストリームをデコードします。非ゼロの最終パディングビットおよび末尾の余分なバイト列を拒否します。 |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` および負の高速レベル `-131072..=-1`（デフォルト、`0`、およびフォールバック `3`）。 | 連結された標準フレームおよびスキップ可能フレームをデコードし、宣言されたコンテンツサイズと XXH64 チェックサム（存在する場合）を検証します。エンコーダは圧縮ブロックあたり最大 1 つの一致を書き込み、任意のチェックサムを省略します。 |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12`（デフォルトおよびフォールバック `1`）。 | `encode` はブロックおよびコンテンツ XXH32 チェックサム付きの独立した 64 KiB ブロックを書き込みます。`decode` は標準およびスキップ可能フレーム（依存ブロックを含む）を読み取り、事前定義辞書 ID は `DictionaryMismatch` で失敗します。`encode_raw`/`decode_raw` は単一の非フレーム化ブロック上で動作します。 |

### Zstandard 辞書 {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` および `Zstd.decode_with_dict(input, dict, max_output_bytes, out)` は、学習済み [RFC 8878 辞書](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)（マジック `0xec30a437`、非ゼロの辞書 ID、エントロピーテーブル、および繰り返しオフセットを保持）または生の履歴プレフィックスのいずれかを受理します：

- 学習済み辞書はフレームヘッダに自身の ID を埋め込みます。ID の欠落または不一致は `CompressError.DictionaryMismatch` を発生させます。
- 生プレフィックスは ID を持たないため、呼び出し側はエンコード時とデコード時の両方で厳密に一致するバイトスライスを供給する必要があります。

## 伸長爆弾対策とトランザクションセマンティクス {#decompression-bomb-protection-and-transactional-semantics}

すべてのデコーダは 3 つの安全不変条件を強制します：

1. **必須の正の上限：** `max_output_bytes <= 0` は即座に `CompressError.OutputTooLarge { limit: max_output_bytes }` で失敗します。この上限は連結されたすべてのメンバーまたはフレームにわたって追記される合計バイト数を制限します。
2. **トランザクション的出力：** デコーダはデコード済みバイト列を内部バッファにステージングし、すべてのフレーミング、チェックサム、および末尾バイト検査が成功した後にのみ `out` に追記します。先のメンバーが成功した後に 2 番目のメンバーで失敗した場合を含め、あらゆる失敗で `out` の既存バイト列は変更されません。
3. **隔離された履歴：** 呼び出し前に `out` に既に存在していたバイト列は、LZ77 の後方参照から決して参照されません。

:::caution{title="メモリ予算と階層化された上限"}
デコーダは `out` への追記前にデコード済み出力をステージングするため、デコード中のピークメモリはデコード済みペイロードサイズの最大 2 倍になります。デコード前に必ず圧縮入力サイズに上限を設け、現実的な `max_output_bytes` を選択してください。また、`.tar.gz` などの圧縮アーカイブでは、伸長後に独自の `TarReadLimits` を備えた[厳格な tar リーダー](/ja/docs/stdlib/archive#strict-complete-stream-reading)を組み合わせてください。チェックサム（CRC-32、Adler-32、XXH32、XXH64）は破損のみを検出するものであり、信頼できない送信者を認証するものではありません。
:::

## エラー分類 {#error-taxonomy}

`CompressError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装します：

| バリアント | 公開フィールド / ペイロード | 返却条件 |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | 不正なマジック、無効なヘッダ／木／後方参照、切り詰め、チェックサム不一致、非ゼロパディング、または末尾の余分なバイト列。 |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`、`max_output_bytes` を超える展開、または出力リストサイズのオーバーフロー。 |
| `DictionaryMismatch` | *（なし）* | Zstd 辞書 ID の欠落／不一致、または zlib もしくは LZ4 ストリームで事前定義辞書フラグが設定されている場合。 |
| `UnsupportedAlgorithm` | `(Algorithm)` | 利用不可なアルゴリズムに対する宣言済みエラー。 |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | 固定出力ストレージ不足に対する宣言済みエラー。 |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | 無効なエンコーダレベルに対する宣言済みエラー。 |
| `IoFailure` | `(Text)` | I/O エラーまたはサイズ境界オーバーフロー（例：`Zstd.encode` のサイズ検査）。 |

## 現在の制限事項 {#current-limitations}

- **Brotli ネイティブ AOT ソースビルド診断：** インタプリタ下では、`Brotli` はリファレンスストリームを正常にエンコードおよびデコードします。`core/compress/mod_brotli.vr` 内の `br_compressed` を LLVM バックエンド経由でコンパイルすると `Unproven native array storage` が報告される場合があるため、影響を受けるプロジェクトは `verum run --tier interpret` で実行してください。
- **ワンショットバッファ API：** ストリーミング `Read`/`Write` ラッパーアダプタはまだ提供されていません。コーデックはインメモリの完全なスライスおよび `List<Byte>` バッファ上で動作します。

## ステータス {#status}

| ファイル | ステータス | 注記 |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — `Algorithm` トークン、大文字・小文字を区別しないパース、および `CompressError` カバレッジ。 |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — インタプリタ下での生 DEFLATE、マルチメンバー gzip、CRC/ISIZE 失敗、および zlib。 |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — インタプリタ下での生ブロック、フレーム付きストリーム、上限、破損オフセット、および XXH32 チェックサム。 |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — インタプリタ下での静的辞書変換、ブロックコンテキスト、デコード上限、および不正ストリーム。 |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — インタプリタ下でのチェックサム、生／学習済み辞書、連結フレーム、ハフマン／FSE デコード、および上限。 |

## 関連項目 {#see-also}

- [`core.archive`](/ja/docs/stdlib/archive) — `core.compress` 上に構築される tar パッケージング。
- [`core.encoding`](/ja/docs/stdlib/encoding) — JSON、Base64、hex、および varint コーデック。
- [`core.net`](/ja/docs/stdlib/net) — HTTP `Content-Encoding` トランスポート統合。
