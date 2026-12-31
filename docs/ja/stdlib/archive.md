---
sidebar_position: 5
title: "archive（アーカイブパッケージ）"
description: "USTAR/GNU/PAX tar アーカイブの作成と検証（core.archive.tar）、ArchiveEntry および TarEntry ビューの検査、有界厳密読み取りの強制、および core.compress との合成。"
status: partial
status_detail: "USTAR/GNU/PAX tar 書き込み、厳密有界読み取り、汎用 Archive/TarFormat 往復処理、および gzip パイプライン合成は core-tests/archive/{tar,mod} にわたりインタプリタ下でカバーされています。ネイティブ AOT パリティおよび zip/ar/cpio フォーマットは引き続き追跡中です。"
locale: "ja"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/ja/docs/stdlib/archive"
---

# `core.archive` — ファイルアーカイブパッケージング {#core-archive-file-archive-packaging}

`core.archive` は **Ring 4（language-services）** における複数ファイルアーカイブのパッケージングを提供します。パッケージング（`List<Entry> -> List<Byte>`）とバイトストリーム圧縮（[`core.compress`](/ja/docs/stdlib/compress)）を分離しており、`core.archive.tar` は非圧縮の tar ストリームを読み書きし、呼び出し元が gzip や zstd の層を明示的にラップまたはアンラップします。

信頼できないアーカイブを読み取る際は、必ず明示的な `TarReadLimits` を指定して `core.archive.tar.read_archive_strict` を使用してください。エントリを返す前に、完全なフレーミング、数値範囲、拡張ヘッダ、およびゼロパディングを検証します。

## モジュール構成 {#module-layout}

| モジュール | エクスポート |
| --- | --- |
| `core.archive` | `public module tar`、`Archive` プロトコル、`ArchiveEntry`（およびゲッター）、`ArchiveEntryKind`、`ArchiveAlgorithm`、`ArchiveError`、`TarFormat`、`tar_format`、`adapter_for`、`tar_entry_to_universal`、`universal_to_tar_entry`、`archive_algorithm_tag`、`archive_algorithm_extensions`、汎用コンストラクタ（`entry_for_file`、`entry_for_directory`、`entry_for_symlink`）、プレフィックスなしの `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` 再エクスポート、および `core.archive.tar` からの `tar_` プレフィックス付き関数再エクスポート（`tar_read_archive`、`tar_read_archive_strict`、`tar_write_archive`、およびエントリビルダー）。 |
| `core.archive.tar` | `TarEntry`（およびゲッター）、`EntryType`、`entry_type_byte`、`TarError`、`TarReadLimits`、`TarReadLimit`、`TarReadError`、`read_archive_strict`、`read_archive`、`write_archive`、`entry_for_file`、`entry_for_directory`、`entry_for_symlink`、`entry_for_symlink_with_mode`、`entry_for_hardlink`。 |

## アーカイブ API の選択 {#choosing-an-archive-api}

| 用途 | API | 安全性／境界に関する注意 |
| --- | --- | --- |
| 信頼できない、または外部から供給された tar アーカイブの読み取り | `read_archive_strict(bytes, &limits)` | いかなるエントリも返す前に明示的な `TarReadLimits`（入力バイト数、エントリ数、内容量、PAX 拡張、末尾パディング）を強制 |
| 信頼できる内部 tar バッファの読み取り | `read_archive(bytes)` | カスタムのリソースバジェット調整を伴わない簡易デコーダ |
| 可搬な tar アーカイブの書き込み（長いパスを含む） | `write_archive(&entries)` | 2 つの終端ゼロブロック付きで USTAR ヘッダを出力。パスが 155 + 100 バイトを超える場合は PAX ヘッダを自動的に前置 |
| `.tar.gz` / `.tar.zst` バンドルの生成または展開 | `core.archive.tar` + [`core.compress`](/ja/docs/stdlib/compress)（`Gzip` / `Zstd`） | 必ず最初に展開出力サイズを制限し（`Gzip.decode_single` / `Zstd.decode`）、その後展開済みバイト列を `read_archive_strict` へ渡すこと |
| フォーマット非依存のアーカイブパイプライン記述 | `Archive` プロトコル + `TarFormat` / `adapter_for` | 汎用的な `ArchiveEntry`、`ArchiveEntryKind`、および `ArchiveAlgorithm` 抽象化を使用 |

## クイックスタート：tar アーカイブの作成と厳密検証 {#quick-start}

この完全なプログラムは、1 つのバイナリエントリを含む tar アーカイブを構築し、明示的な `TarReadLimits` で検証します（`verum run --tier interpret` で実行できます）。

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, read_archive_strict, write_archive,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();

    let limits = TarReadLimits {
        max_input_bytes: 4096,
        max_entries: 1,
        max_entry_bytes: 3,
        max_total_content_bytes: 3,
        max_extensions: 0,
        max_extension_bytes: 0,
        max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

## `core.archive` と `core.compress` の合成（`.tar.gz` / `.tar.zst`） {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` は意図的に圧縮を直交に保っています。`.tar.gz` バンドルを生成して安全に展開するには、書き込み時に `core.compress.mod_gzip.Gzip.encode` で tar バイト列をエンコードし、読み取り時に `read_archive_strict` へ展開済みバイト列を渡す前に有界な `Gzip.decode_single` でデコードしてください。

```verum
mount core.archive.tar.{
    TarEntry, TarReadError, TarReadLimits, entry_for_file,
    read_archive_strict, write_archive,
};
mount core.compress.mod_gzip.Gzip;

fn pack_tar_gz(entries: &List<TarEntry>) -> List<Byte> {
    let tar_bytes = write_archive(entries).unwrap();
    let mut gz_out: List<Byte> = List.new();
    let _ = Gzip.encode(tar_bytes.as_slice(), 6, &mut gz_out).unwrap();
    gz_out
}

fn unpack_tar_gz(
    gz_bytes: &[Byte],
    max_uncompressed: Int,
    limits: &TarReadLimits,
) -> Result<List<TarEntry>, TarReadError> {
    let mut tar_bytes: List<Byte> = List.new();
    let _ = Gzip.decode_single(gz_bytes, max_uncompressed, &mut tar_bytes).unwrap();
    read_archive_strict(tar_bytes.as_slice(), limits)
}
```

`Gzip.encode` / `Gzip.decode_single` を `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode` に置き換えることで、同じ 2 段階の有界制御規律で `.tar.zst` バンドルを生成および検証できます。

## `core.archive.tar` — Tar エントリ、型、および書き込み {#core-archive-tar-tar-entries-types-and-writing}

### `TarEntry` のフィールドと借用ビュー {#tarentry-borrowed-views}

`TarEntry` の 10 個のフィールド（`public path: Text`、`public mode: Int`、`public uid: Maybe<Int>`、`public gid: Maybe<Int>`、`public uname: Text`、`public gname: Text`、`public mtime: Int`、`public entry_type: EntryType`、`public content: List<Byte>`、`public size: Int`）はすべて `public` であり、`TarEntry` は呼び出し元がコピーせずに参照によってパス、種別、およびバイナリペイロードを検査できるように借用ビューメソッドも提供しています。

| メソッド | 戻り値の型 | 意味 |
| --- | --- | --- |
| `path()` | `&Text` | `/` 区切りを使用したアーカイブパス（未検証。呼び出し元はディスク展開前に正規化／スクリーニングを行う必要があります）。 |
| `entry_type()` | `&EntryType` | 通常ファイル、ディレクトリ、シンボリックリンク／ハードリンク（ターゲット `&Text` を保持）、または特殊 tar 種別。 |
| `content()` | `&List<Byte>` | 正確なバイナリペイロード（通常ファイルの場合のみ非空）。 |
| `mode()` | `Int` | POSIX モードビット（例：`0o644` や `0o755`）。 |
| `mtime()` | `Int` | Unix 秒単位の更新時刻。 |

### `EntryType` とコンストラクタ {#entrytype-and-constructors}

`EntryType` には 9 つのバリアント（`RegularFile`、`Directory`、`Symlink(Text)`、`Hardlink(Text)`、`CharDevice`、`BlockDevice`、`Fifo`、`PaxExtendedHeader`、`PaxGlobalHeader`）があり、`entry_type_byte(&EntryType) -> Byte` を介して正準な USTAR typeflag ASCII バイト（`'0'`、`'5'`、`'2'`、`'1'`、`'3'`、`'4'`、`'6'`、`'x'`、`'g'`）にマッピングされます。

| コンストラクタ（`core.archive.tar`） | シグネチャ | 備考 |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | 通常ファイル。`size = content.len()`、`uid/gid = Some(0)` を設定します。 |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | 空のコンテンツを持つディレクトリエントリ。 |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | 慣例的な `0o777` モードを使用するシンボリックリンク。 |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | 明示的な POSIX モードを保持するシンボリックリンク。 |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | ファイルシステムへアクセスせずに `target` を格納するハードリンク。 |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` は 2 つの終端 512 バイトゼロブロックを伴う USTAR ヘッダを出力します。`/` 境界で 155 バイトのプレフィックスと 100 バイトの名前に分割できないパスには、`path` を運ぶ先行のローカル PAX 拡張ヘッダが自動的に付与されます。

`TarError`（9 バリアント、`Display`、`Debug`、`Clone`、`PartialEq`、および `Eq` を実装）：`TruncatedArchive`、`BadMagic`、`InvalidNumeric(Text)`、`InvalidChecksum`、`UnsupportedTypeflag(Byte)`、`NameTooLong`、`PaxParseError(Text)`、`InvalidUtf8`、`UnexpectedEof`。

## 完全ストリームの厳密読み取り {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` は、エントリを返す前に非圧縮 tar バッファ全体を明示的なプロファイルおよびリソース予算に照らして検証します。

**受け入れるプロファイル：**

- チェックサムが検証され、非負の 8 進数または GNU バイナリ数値フィールドを持つ正確な USTAR（`"ustar\000"`）および GNU（`"ustar  \0"`）512 バイトヘッダ。
- 通常ファイル（`'0'` / NUL）、ディレクトリ（`'5'`）、ハードリンク（`'1'`）、およびシンボリックリンク（`'2'`）。
- GNU 長大パス（`'L'`）および長大リンク（`'K'`）拡張（単一の NUL で終端し、埋め込み NUL を含まないこと）。
- エントリあたり最大 1 つのローカル PAX ヘッダ（`'x'`）。`path`、`linkpath`、`size`、`uid`、`gid`、`uname`、`gname`、および整数の `mtime` に制限されます。PAX `size` はエントリのペイロードとパディングを制御し、拡張ヘッダ自身の本体は制御しません。

**拒否される入力：**

- グローバル PAX（`'g'`）、スパースファイル、キャラクタ／ブロックデバイス、FIFO、未知の typeflag、および未知の PAX キー。
- 非 UTF-8 テキスト、拡張内の埋め込み NUL、重複または競合する GNU/PAX 上書き、孤立した拡張、非ゼロペイロードを持つ非ファイルエントリ、負または小数の数値、および符号ビットが立った GNU バイナリフィールド。
- 非ゼロのペイロードパディング、欠落または孤立したゼロ終端ブロック、および非ゼロまたはブロック境界に整列していない末尾データ。

### `TarReadLimits`、`TarReadLimit`、および `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

`TarReadLimits` のすべてのフィールドは公開されており、非負でなければなりません（`0` はそのリソースを禁止します。空の有効なアーカイブであっても 2 つのゼロ終端ブロックのために `max_input_bytes >= 1024` が必要です）。`TarReadLimits` は `Default`（入力・総コンテンツ 64 MiB、エントリ・拡張各 10,000 件、エントリあたり 16 MiB、拡張バイト 1 MiB、テキスト 4 KiB、末尾パディング 10 KiB）、`Clone`、`PartialEq`、`Eq`、および `Debug` を実装しています：

| `TarReadLimits` フィールド | 対応する `TarReadLimit` バリアント | 制御される予算 |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | 非圧縮入力バッファの総長。 |
| `max_entries` | `EntryCount` | 返却されるエントリ数（拡張ヘッダを除く）。 |
| `max_entry_bytes` | `EntryBytes` | 返却される単一エントリのペイロードサイズ。 |
| `max_total_content_bytes` | `TotalContentBytes` | 返却されるすべてのエントリにわたるペイロードバイト数の合計。 |
| `max_extensions` | `ExtensionCount` | PAX / GNU 拡張ヘッダの数。 |
| `max_extension_bytes` | `ExtensionBytes` | すべての拡張ヘッダにわたるペイロードバイト数の合計。 |
| `max_text_bytes` | `TextBytes` | デコードされたパス、リンク先、または所有者文字列のバイト長。 |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | 必須の 2 つの終端ブロックの後に許可される完全ゼロブロック数。 |

`TarReadLimit` は `Clone`、`PartialEq`、および `Eq` を実装しています。`TarReadError`（11 バリアント、`Display`、`Debug`、`Clone`、`PartialEq`、および `Eq` を実装）：`Format(TarError)`、`InvalidLimits`、`LimitExceeded(TarReadLimit)`、`InvalidPadding`、`MissingTerminator`、`InvalidTerminator`、`TrailingData`、`InvalidExtension(Text)`、`ConflictingExtension(Text)`、`OrphanExtension`、`UnsupportedPaxKey(Text)`。

### アプリケーション受け入れと寛容なリーダー {#application-admission-and-the-permissive-reader}

:::caution{title="厳密な形式検証は展開の安全性ではない"}
`read_archive_strict` はワイヤフレーミングとリソース上限のみを検証します。信頼できないアーカイブをディスクへ展開する前に、アプリケーションは絶対パス、`..` トラバーサル要素、重複または衝突するファイル／ディレクトリパス、および不要なシンボリックリンク／ハードリンクを独自に拒否し、tar パース前に圧縮展開サイズを制限する必要があります。Cog パッケージ公開検査については [ソースアーカイブ](/ja/docs/tooling/cog-packages#source-archive) を参照してください。
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` は従来の寛容なフレーミング動作（リソース上限なしで欠落した終端ブロックやグローバル PAX ヘッダを許容）を維持しています。`TarFormat.unpack` は `read_archive` に委譲します。厳密な受け入れ検証が必要な場合は常に `read_archive_strict` を直接呼び出してください。

## 汎用 `Archive` プロトコルと `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` は `ArchiveEntry` と `Archive` プロトコル上にフォーマット中立な層を定義しています。

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### `ArchiveEntry` アクセサとコンストラクタ {#archiveentry-accessors-and-constructors}

`ArchiveEntry` はフィールドを非公開に格納し、5 つの読み取り専用アクセサを公開します。

| メソッド | 戻り値の型 | 意味 |
| --- | --- | --- |
| `path()` | `&Text` | アーカイブ内のエントリパス。 |
| `mode()` | `Int` | POSIX モードビット（例：`0o644`）。 |
| `mtime()` | `Int` | Unix 秒単位の更新時刻（未設定時は `0`）。 |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`、`ArchiveDirectory`、`ArchiveSymlink(Text)`、または `ArchiveHardlink(Text)`。 |
| `content()` | `&List<Byte>` | ファイルペイロードバイト列（通常ファイルの場合のみ非空）。 |

汎用エントリは `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` で構築します（ルートは tar 固有コンストラクタも `tar_entry_for_file`、`tar_entry_for_directory`、`tar_entry_for_symlink`、`tar_entry_for_symlink_with_mode`、`tar_entry_for_hardlink`、`tar_read_archive`、および `tar_write_archive` として再エクスポートしています）。

### 汎用 `Archive` 実践例 {#universal-archive-worked-example}

```verum
mount core.archive.{
    Archive, ArchiveEntry, ArchiveEntryKind, ArchiveError,
    entry_for_directory, entry_for_file, tar_format,
};

fn roundtrip_universal() -> Result<(), ArchiveError> {
    let entries: List<ArchiveEntry> = [
        entry_for_directory("src", 0o755, 0),
        entry_for_file("src/main.vr", "fn main() {}".as_bytes().to_list(), 0o644, 0),
    ];

    let fmt = tar_format();
    let archive_bytes = fmt.pack(&entries)?;
    let decoded = fmt.unpack(archive_bytes.as_slice())?;

    assert_eq(decoded.len(), 2);
    assert_eq(*decoded[0].path(), "src");
    assert_eq(decoded[0].mode(), 0o755);
    assert(decoded[0].kind() is ArchiveEntryKind.ArchiveDirectory);
    assert_eq(*decoded[1].path(), "src/main.vr");
    assert_eq(decoded[1].mtime(), 0);
    assert(!decoded[1].content().is_empty());
    Result.Ok(())
}
```

### `TarEntry` ↔ `ArchiveEntry` 変換 {#tarentry-archiveentry-conversion}

| 関数 | シグネチャ | 備考 |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | パス、モード、mtime、コンテンツ、およびサポート対象リンク先を保持します。デバイス、FIFO、および PAX 種別は `ArchiveError.InvalidEntry` で拒否します。`uid`、`gid`、`uname`、および `gname` は破棄されます。 |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | デフォルトの所有者メタデータ（`uid/gid = Some(0)`、空の `uname`/`gname`）を持つ `TarEntry` を再構築します。 |

### アルゴリズムディスパッチ {#algorithm-dispatch}

`tar_format() -> TarFormat` は `Archive` を実装する具象 tar アダプタを構築します。`adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` は未実装フォーマットに対して `ArchiveError.UnsupportedAlgorithm` を返します。動的な `Heap<dyn Archive>` 型強制は厳密なソースチェックに失敗する場合があるため、`tar_format()` を直接呼び出すことを推奨します。

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | 具象アダプタ |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | 未実装（`UnsupportedAlgorithm`） |
| `Ar` | `"ar"` | `["a", "ar"]` | 未実装（`UnsupportedAlgorithm`） |
| `Cpio` | `"cpio"` | `["cpio"]` | 未実装（`UnsupportedAlgorithm`） |

`ArchiveEntry`、`ArchiveEntryKind`、`ArchiveAlgorithm`、および `ArchiveError` はすべて `Clone`、`PartialEq`、および `Eq` を実装しています。`TarFormat` は `Default`、`Clone`、および `Debug` を実装しています。`ArchiveError` はさらに `Display` および `Debug` も実装しています：`Format(Text)`、`UnsupportedAlgorithm(ArchiveAlgorithm)`、`InvalidEntry(Text)`。

## ステータス {#status}

| ファイル | ステータス | 備考 |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — 汎用 `Archive` プロトコル、`TarFormat`、`ArchiveEntry`、変換、`TarReadLimits.default()`、および `.tar.gz` 合成をインタプリタ下でカバー。 |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — USTAR/GNU/PAX ライター、厳密有界リーダー、エントリビュー、およびエラー分類体系をインタプリタ下でカバー。 |

## 関連項目 {#see-also}

- [`core.compress`](/ja/docs/stdlib/compress) — アーカイブストリームの周囲で合成される gzip、Brotli、Zstd、および LZ4 コーデック。
- [`core.encoding`](/ja/docs/stdlib/encoding) — 構造化データのシリアライズフォーマット。
- [`core.io`](/ja/docs/stdlib/io) — バイトストリーム I/O プリミティブ。
- [Cog ソースアーカイブ](/ja/docs/tooling/cog-packages#source-archive) — パッケージアーカイブ構成とマニフェスト検査。
