---
sidebar_position: 5
title: "archive（アーカイブパッケージ）"
description: "tar アーカイブの作成、借用されたエントリビューの検査、および完全な有界アーカイブストリームの検証。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/ja/docs/stdlib/archive"
---

# `core.archive` — ファイルアーカイブパッケージング {#core-archive-file-archive-packaging}

アーカイブは名前付きエントリを 1 つのバイトストリームにまとめます。圧縮は独立しています：`core.archive.tar` は tar バイト列を読み書きし、`core.compress.mod_gzip.Gzip` はそのバイト列が tar リーダーに届く前に gzip バイト列をデコードします。

完全な入力検証には `read_archive_strict` を使用してください。これはエントリを返す前にフレーミングとリソース制限をチェックします。ただし呼び出し元は、信頼できないアーカイブを使用する前に、パス、エントリ種別、およびアプリケーションメタデータを独自に検証する必要があります。

## tar アーカイブの作成と検査 {#create-and-inspect-a-tar-archive}

この完全なプログラムは、バイナリファイルエントリを書き込み、明示的な制限付きでそれを読み戻します。プロジェクト内で `verum run --tier interpret` を使用して実行してください。

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

この例はインタプリタ実行を検証するものであり、すべてのアーカイブ操作に対するネイティブ AOT サポートを確立するものではありません。

## 借用されたエントリビュー {#borrowed-entry-views}

`TarEntry` はフィールドを非公開で格納します。アクセサは格納された値を借用するため、パス、種別、またはペイロードを読み取る際にエントリ全体をコピーする必要はありません。

| メソッド | 戻り値型 | 意味 |
|---|---|---|
| `path()` | `&Text` | `/` 区切りのアーカイブパス。 |
| `entry_type()` | `&EntryType` | 通常ファイル、ディレクトリ、リンク、またはその他の tar 種別。 |
| `content()` | `&List<Byte>` | 正確なバイナリペイロード。 |
| `mode()` | `Int` | POSIX モードビット。 |
| `mtime()` | `Int` | Unix 秒単位の更新時刻。 |

借用されたビューは、そのエントリの生存期間内に留めてください。値がその所有者より長く生存する必要がある場合は明示的なコピーを作成してください。リンクのターゲットを読み取るには `EntryType.Symlink(target)` および `EntryType.Hardlink(target)` を検査します。リンクは通常ファイルではありません。

## コンストラクタと書き込み {#constructors-and-writing}

以下の関数は `core.archive.tar` にあり、`TarEntry` を返します。

| コンストラクタ | 引数 |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`（モードのデフォルトは `0o777`） |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` は、非圧縮の tar バイト列を含む `Result<List<Byte>, TarError>` を返します。ファイルを書き込んだり、結果を圧縮したり、エントリを展開する権限を付与したりすることはありません。tar バイト列を gzip でラップするには、圧縮レベルと出力バッファとともに [`Gzip.encode`](/ja/docs/stdlib/compress) に渡してください。

## 厳格な完全ストリーム読み取り {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` は `Result<List<TarEntry>, TarReadError>` を返します。サポートされるプロファイルには以下が含まれます。

- 正確な USTAR および GNU ヘッダ（検査済みの非負 8 進数および GNU バイナリ数値を含む）。
- 通常ファイル、ディレクトリ、シンボリックリンク、およびハードリンク。
- GNU 長パス拡張および長リンク拡張。
- エントリあたり 1 つのローカル PAX ヘッダ（`path`、`linkpath`、`size`、`uid`、`gid`、`uname`、`gname`、および整数の `mtime` フィールド付き）。PAX の `size` が後続エントリの物理ペイロードおよびパディングを制御します。

パスとテキストメタデータは UTF-8 である必要があります。リーダーは、拡張値内の埋め込み NUL、重複または競合する拡張、孤立した拡張、グローバル PAX、スパースファイル、デバイス、FIFO、未知の PAX キー、およびサポートされていないタイプフラグを拒否します。負または小数の数値メタデータは拒否されます。符号ビットがセットされた曖昧な GNU バイナリ数値も拒否されます。

すべてのペイロードには完全なゼロパディングが必要です。アーカイブは 2 つのゼロブロックで終了する必要があり、残りの入力はすべて有界の完全なゼロブロックで構成されていなければなりません。後続のエントリまたは末尾のバイトが失敗した場合、部分的なエントリリストは返されません。

### リソース制限 {#resource-limits}

`TarReadLimits` のすべてのフィールドは公開かつ必須です。すべての制限は非負であり、ゼロはそのリソースを禁止します。有効な空アーカイブであっても、2 つの終端ブロックのために少なくとも 1024 バイトの入力が必要です。

| フィールド | バジェット |
|---|---|
| `max_input_bytes` | 非圧縮 tar 入力の合計。 |
| `max_entries` | 拡張ヘッダを除く、返されるエントリ数。 |
| `max_entry_bytes` | 返される 1 エントリのペイロードバイト数。 |
| `max_total_content_bytes` | 返されるエントリのペイロードバイト数の合計。 |
| `max_extensions` | 拡張ヘッダの数。 |
| `max_extension_bytes` | 拡張ペイロードバイト数の合計。 |
| `max_text_bytes` | デコードされたテキストフィールドの長さ。 |
| `max_trailing_padding_bytes` | 必須の終了ブロックの後に続くゼロパディング。 |

制限超過の失敗では、バジェットを識別する `TarReadError.LimitExceeded(TarReadLimit)` が返されます。その他のエラーは、不正なヘッダ、パディング、終端ブロック、末尾データ、および拡張レコードを区別します。`TarReadError.Format(TarError)` は元のヘッダまたは数値エラーを保持し、`TarReadError.InvalidLimits` は負のバジェットを拒否します。

### アプリケーションの受け入れ {#application-admission}

厳格なフォーマット検証は、アーカイブパスが展開に対して安全であることを保証するものではありません。アプリケーションは独立して絶対パス、パストラバーサル、重複名、およびファイル/ディレクトリパスの競合を拒否し、リンクを許可するかどうかを選択する必要があります。圧縮された入力には、パース前に別途展開制限が必要です。Cog の公開にはチェックサムとマニフェストの一致も必要です。[ソースアーカイブ](/ja/docs/tooling/cog-packages#source-archive)を参照してください。

### 寛容なリーダー {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` は従来の寛容な振る舞いを維持しています。これは受け入れバリデータではなく、厳格な完全入力フレーミングを要求せず、厳格な GNU プロファイルも実装していません。`TarFormat.unpack` はこのリーダーを使用します。厳格な契約が必要な場合は `read_archive_strict` を直接使用してください。

## 汎用アーカイブプロトコル {#universal-archive-protocol}

`core.archive.Archive` は `algorithm()`、`pack(&List<ArchiveEntry>)`、および `unpack(&[Byte])` を定義します。pack はアーカイブバイト列を返し、unpack はエントリを返します。どちらの操作も `Result<…, ArchiveError>` を返します。

`ArchiveEntry` はパス、POSIX モード、更新時刻、種別、およびバイナリペイロードを非公開で格納します。`ArchiveEntryKind` は通常ファイル、ディレクトリ、シンボリックリンク、およびハードリンクを表します。親モジュールの `entry_for_file`、`entry_for_directory`、および `entry_for_symlink` が汎用エントリを構築します。`core.archive.tar` 内の対応関数はフォーマット固有のエントリを構築し、親モジュールもそれらのコンストラクタを `tar_` 接頭辞付きで再エクスポートします。

### TarEntry ↔ ArchiveEntry アダプタ {#tarentry-archiveentry-adapters}

| 関数 | 結果 |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

変換では公開の借用ビューとコンストラクタを使用します。パス、モード、更新時刻、バイナリコンテンツ、およびサポートされているリンクターゲットが保持されます。サポートされていない tar 種別は `ArchiveError.InvalidEntry` を返し、通常ファイルにラベル付けし直されることはありません。`TarFormat.unpack` は部分的な汎用エントリリストを返さずにその失敗を伝播します。

汎用モデルには UID、GID、または所有者名フィールドがありません。これらのフィールドは変換時に失われ、逆変換時には tar コンストラクタのデフォルトの所有者値が使用されます。フォーマット固有の所有者メタデータが重要な場合は `TarEntry` を直接使用してください。

### アルゴリズムディスパッチ {#algorithm-dispatch}

`tar_format() -> TarFormat` は具象 tar アダプタを構築します。宣言されている `adapter_for(ArchiveAlgorithm)` は `Result<Heap<dyn Archive>, ArchiveError>` を返しますが、その汎用的なヒープからプロトコルへの型変換は具象アダプタの例では確立されておらず、厳格なソースチェックに失敗する可能性があります。そのファクトリが拒否される場合は具象アダプタを使用してください。

| アルゴリズム | タグ | 拡張子 | アダプタ |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | 未実装。 |
| `Ar` | `ar` | `a`, `ar` | 未実装。 |
| `Cpio` | `cpio` | `cpio` | 未実装。 |

`archive_algorithm_tag` および `archive_algorithm_extensions` は `&ArchiveAlgorithm` を受け取り、バイト列を検査せずに選択されたフォーマットを識別します。利用できないアダプタは `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)` を返します。フォーマットエラーは `ArchiveError.Format(Text)` を、サポートされていないエントリは `ArchiveError.InvalidEntry(Text)` を使用します。

## 実装リファレンス {#implementation-references}

- [Tar ソースと公開 API](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [汎用アーカイブアダプタ](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [実行可能なアーカイブ制御テスト](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
