---
title: ファイル I/O
description: 同期および非同期によるファイルの読み取り、書き込み、ストリーム処理、メタデータ検査、および走査。
locale: "ja"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/ja/docs/cookbook/file-io"
---

# ファイル I/O {#file-i-o}

Verum では、ファイル操作を `core.io` 配下の 2 つの対になるモジュールに分けて提供しています：

- `core.io.file`（`File`、`OpenOptions`、`AsyncFile`、および `read`、`read_to_string`、`write`、`write_bytes`、`read_async`、`read_to_string_async`、`write_async`、`write_bytes_async` などの便利関数）は、パスを `&Text` として受け取ります。
- `core.io.fs`（`read`、`read_to_string`、`write`、`write_str`、`copy`、`rename`、`remove_file`、`remove_dir`、`remove_dir_all`、`read_dir`、`walk_dir`、`metadata`、`symlink`、`symlink_metadata`、`read_link`、`set_permissions`）は、パスを `&Path` として受け取ります。

完全な API リファレンスについては [`stdlib/io`](/ja/docs/stdlib/io) を参照してください。

## クイックスタート {#quick-start}

`core.io.file.write` で UTF-8 テキストを書き込み、`read_to_string` で読み戻して内容を検証したあと、`core.io.fs.remove_file` で一時ファイルを削除します：

```verum
mount core.io.file.{read_to_string, write};
mount core.io.fs.{remove_file};
mount core.io.path.{Path};

fn main() {
    let path = "/tmp/verum_cookbook_file_io_demo.txt";
    let payload = "alpha\nbeta\ngamma\n";
    write(&path, &payload).unwrap();

    let loaded = read_to_string(&path).unwrap();
    assert_eq(loaded, payload);
    assert(loaded.contains(&"beta"));

    let _ = remove_file(&Path.from_str(&path));
    print("file-io ok");
}
```

## ファイルを 1 行ずつ読み取る {#read-a-file-line-by-line}

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn count_errors(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;                                 // IoResult<Text>
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::caution{title="既知の制約 — AOT 環境下での BufReader.lines()"}
インタプリタはすべての行を読み取りますが、AOT バイナリでは `reader.lines()` を反復処理する際、最初のイテレーションで `BufReader.read_until` の内部でフォールトします。行指向の `BufReader.lines()` イテレーションは現在インタプリタ専用です。`fs.read_to_string` に続けて `Text.lines()` を使う方法はどちらのティアでも動作し、`reader.next_line()` は `BufRead.read_until` のスライス反復パスを回避します。
:::

`BufReader.new(file)` はデフォルトでリーダーを 8 KiB バッファでラップします。大規模なシーケンシャルワークロードでは、より大きなバッファを割り当ててください：

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## ファイル全体を一括で読み取る {#read-the-whole-file-at-once}

ファイルがメモリに無理なく収まる場合は、`core.io.fs`（`&Path` を受け取る）または `core.io.file`（`&Text` を受け取る）のワンショットヘルパを使用してください：

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // バイト列：
    let _bytes: List<Byte> = fs.read(path)?;

    // テキスト（UTF-8 を検証 — 不正な場合は InvalidData を返す）：
    let text: Text = fs.read_to_string(path)?;

    // 行リスト — 先行して実体化：
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

利用可能なメモリを超えるサイズのファイルについては、ファイル全体をメモリに読み込むのではなく `BufReader` でチャンク単位にストリーム処理してください。

## ファイルに書き込む {#write-a-file}

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_lines(path: &Text, records: &List<Text>) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    for record in records {
        w.write_all(record.as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // 明示的にフラッシュ
    Result.Ok(())
}
```

### アトミックな書き込み {#atomic-writes}

`File.create` と `flush` の間にクラッシュが発生すると、不完全なファイルが残ります。重要なデータについては、同一ディレクトリ内の兄弟ファイルに書き込み、フラッシュおよびディスクへの同期を行ったうえで、所定の位置へ名前変更（rename）してください — POSIX は同一ファイルシステム内での rename がアトミックであることを保証しています：

```verum
mount core.io.fs;
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.path.Path;
mount core.io.IoResult;

fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()> {
    let tmp = path.with_extension(&"tmp");
    let tmp_text = tmp.to_text();
    {
        let mut w = BufWriter.new(File.create(&tmp_text)?);
        w.write_all(contents)?;
        w.flush()?;                                     // バッファ -> File
        w.get_ref().sync_data()?;                       // File -> ディスク
    }
    fs.rename(&tmp.as_path(), path)?;                   // アトミック
    Result.Ok(())
}
```

`sync_data` は OS に対してファイルデータを安定記憶装置へフラッシュするよう要求します。これを呼び出さない場合、`flush` が戻った後もバイト列が OS のページキャッシュにのみ留まる可能性があります。

## ファイルに追記する {#append-to-a-file}

```verum
mount core.io.file.File;
mount core.io.IoResult;

fn append_line(path: &Text, line: &Text) -> IoResult<()> {
    let mut f = File.options()
        .append(true)
        .create(true)
        .open(path)?;
    f.write_all(line.as_bytes())
}
```

## 落とし穴 — フラッシュ忘れ {#pitfall-forgetting-to-flush}

`BufWriter` の `Drop` 実装はベストエフォートのフラッシュを行いますが、発生した I/O エラーは破棄されます（`let _ = self.flush_buf()`）。重要な書き込みでは、エラーを伝播させるため、ライターがスコープを抜ける前に必ず `.flush()?` を呼び出してください：

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // エラーを伝播
    Result.Ok(())
}
```

## コピー、名前変更、削除 {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // ファイルシステム内でアトミック
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // 空でない場合は失敗
    fs.remove_dir_all(dir)?;                            // 再帰的削除
    Result.Ok(())
}
```

## ディレクトリの一覧を取得する {#list-a-directory}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn list_dir(path: &Path) -> IoResult<()> {
    for entry in fs.read_dir(path)? {
        let entry = entry?;                             // IoResult<DirEntry>
        print(f"{entry.path()}  {entry.metadata()?.len()}B");
    }
    Result.Ok(())
}
```

`read_dir` は `List` を実体化するのではなく、ストリーミングの `ReadDir` イテレータを返します。`Path` を得るには `entry.path()`、`&Text` を得るには `entry.file_name()`、`FileType` を得るには `entry.file_type()`、`Metadata` を得るには `entry.metadata()?` を呼び出します。

### 再帰的な走査 {#recursive-walk}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn count_regular_files(path: &Path) -> IoResult<Int> {
    let mut count = 0;
    for entry in fs.walk_dir(path)? {
        let entry = entry?;
        if entry.file_type().is_file() {
            count += 1;
        }
    }
    Result.Ok(count)
}
```

`DirEntry.file_type()` は（`IoResult` ではなく）`FileType` を直接返します。

## ファイルメタデータ {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` は Unix 秒を `Int` として返す。
    // `permissions()` は `Permissions` を返す。数値モードビットには `.mode()` を呼び出す。
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## シンボリックリンク {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // シンボリックリンクを作成
    let _meta = fs.symlink_metadata(link_path)?;        // リンクを辿らない
    fs.read_link(link_path)                             // IoResult<PathBuf> を返す
}
```

## パーミッション {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // `Permissions.from_mode(mode)` で `Permissions` を構築する。
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // 現在のモードを読み取り、実行ビットを設定して書き戻す：
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## メモリマップトファイル {#memory-mapped-files}

:::caution{title="利用不可"}
`core.io` にはメモリマッピングモジュールは含まれていません（`core.io.mmap`、`Mmap`、`MmapMut` は存在しません）。大きなファイルを一度にすべて読み込まずに走査するには、`BufReader` を通じて固定サイズのチャンクを読み取ってください：

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn scan_chunks(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    let mut total = 0;
    loop {
        // `read` にはバイトサブスライス `&mut chunk[..]` を渡す。
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## 非同期 I/O {#async-i-o}

`core.io.file` は専用のハンドル型 `AsyncFile` と、すべて `&Text` を受け取る 4 つのワンショット非同期フリー関数（`read_to_string_async`、`read_async`、`write_async`、`write_bytes_async`）を公開しています：

```verum
mount core.io.file.{AsyncFile, File};
mount core.io.buffer.BufReader;
mount core.io.IoResult;

async fn read_whole_async(path: &Text) -> IoResult<Text> {
    let mut file = AsyncFile.open(path).await?;
    let mut content = Text.new();
    file.read_to_string(&mut content).await?;
    Result.Ok(content)
}

async fn count_errors_async(path: &Text) -> IoResult<Int> {
    // `BufReader<R: Read>` は `File` などの `Read` ハンドルをラップし、
    // `next_line_async()` を提供する。
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="AsyncFile と next_line_async の実行モデル"}
`AsyncFile`（`open`、`create`、`open_with_options`、`read`、`write`、`read_to_end`、`read_to_string`、`write_all`、`flush`、`sync_all`、`seek`）および `BufReader.next_line_async` は同期の `File` 操作をラップし、ポーリングスレッド上で実行されます。`AsyncFile` は `Read` を実装していないため、`BufReader.new` には `File`（または `FdReader`）を渡してください。プラットフォームのノンブロッキング I/O ポーリング（Linux の `io_uring`、macOS の `kqueue`、Windows の `IOCP`）を利用する場合は、`core.io.engine` を直接使用してください。
:::

`core.io.file` のワンショット非同期フリー関数：

```verum
mount core.io.file.{
    read_to_string_async,
    read_async,
    write_async,
    write_bytes_async,
};
```

- `read_to_string_async(path: &Text) -> IoResult<Text>`
- `read_async(path: &Text) -> IoResult<List<Byte>>`
- `write_async(path: &Text, contents: &Text) -> IoResult<()>`
- `write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>`

## エラーハンドリング {#error-handling}

`IoError` は `StreamError { kind: IoErrorKind, message: Maybe<Text> }` の型エイリアスです。`e.kind()` を `core.io.IoErrorKind` に対して検査してください：

| `IoErrorKind` バリアント | 典型的なファイル I/O の原因 |
|---|---|
| `NotFound` | パスが存在しない（`ENOENT`）。 |
| `PermissionDenied` | 読み取り・書き込み・実行権限が不足している（`EACCES`）。 |
| `AlreadyExists` | 既存のパスに対して `create_new(true)` を実行した（`EEXIST`）。 |
| `InvalidInput` | 不正なパス、フラグ、または引数（`EINVAL`）。 |
| `InvalidData` | `read_to_string` または `next_line` で不正な UTF-8 を検出した。 |
| `Interrupted` | シグナルによってシステムコールが中断された（`EINTR`）。 |
| `UnexpectedEof` | 読み取り完了前にファイル終端に到達した。 |
| `WriteZero` | 書き込み呼び出しが 0 バイト書き込みで完了した。 |
| `OutOfMemory` | メモリ割り当てまたはカーネルメモリの枯渇（`ENOMEM`）。 |
| `Unsupported` | 現在のターゲットで操作がサポートされていない。 |
| `Other` | 未分類の OS または I/O エラー（`e.message()` を確認）。 |

`IoError` は `Display` を実装しているため、`f"{e}"` で読み取り可能な診断メッセージが得られます。エラー伝播パターンの詳細は [language/error-handling](/ja/docs/language/error-handling) を参照してください。

## 仮想ファイルシステムでのテスト {#testing-with-a-virtual-filesystem}

`core.io.fs` と `core.io.file` は OS のファイルシステム呼び出しを直接実行します。単体テストでディスクに触れずにファイルシステムアクセスを分離したい場合は、`core.context.standard` の標準 `FileSystem` コンテキスト（`read_text`、`read_bytes`、`write_text`、`write_bytes`、`exists`、`remove`、`list_dir`、`create_dir`）に対してプログラミングしてください。標準ライブラリには組み込みのインメモリプロバイダは同梱されていないため、テスト側で軽量なマップベースの実装を提供します：

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

`provide FileSystem = ... in { ... }` でテスト実装をバインドすることで、`using [FileSystem]` と型付けされた呼び出し元はホストのファイルシステムではなくメモリから読み取るようになります。

## 関連項目 {#see-also}

- **[`stdlib/io`](/ja/docs/stdlib/io)** — `Read`、`Write`、`BufRead`、`BufReader`、`BufWriter`、および `AsyncFile`。
- **[`stdlib/text`](/ja/docs/stdlib/text)** — `Text.from_utf8`、行イテレーション、およびエンコーディングヘルパ。
- **[`stdlib/sys`](/ja/docs/stdlib/sys)** — パス、環境変数、およびファイルディスクリプタ。
- **[CLI ツールチュートリアル](/ja/docs/tutorials/cli-tool)** — ファイル I/O を設定管理やレポート出力と組み合わせたプロジェクト。
