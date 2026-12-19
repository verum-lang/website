---
title: ファイル I/O
description: 同期および非同期によるファイルの読み取り、書き込み、ストリーム処理、メモリマップ。
locale: "ja"
canonicalId: "cookbook/file-io"
canonicalSha256: "fcc023fcd1b01cbf"
slug: "/ja/docs/cookbook/file-io"
---

# ファイル I/O {#file-i-o}

以下のレシピはすべて `core.io.fs` を使用し、関数が `using [FileSystem, IO]` のスコープ内にあることを前提としています。API の全体像については [`stdlib/io`](/ja/docs/stdlib/io) を参照してください。

## ファイルを 1 行ずつ読み取る {#read-a-file-line-by-line}

```verum
mount core.io.fs;
mount core.io.{BufReader};

fn count_errors(path: &Path) -> IoResult<Int>
    using [FileSystem]
{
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

> **既知の制限事項 — このループは AOT 環境下でクラッシュします。** インタープリタはすべての行を出力しますが、AOT バイナリはファイルを正しく読み取った後、最初のイテレーションの `BufReader.read_until` 内部で参照が期待される箇所で要素の値（VALUE）を参照外ししてフォールトします。この問題が解消されるまで、行指向の読み取りはインタープリタ専用となります。下記の `read_to_string` はどちらの Tier でも影響を受けず、すでに読み取った文字列に対する `Text.lines()` も同様です。この不具合は行分割ではなく `BufReader` のイテレーションに起因します。

`BufReader.new(file)` はデフォルトでファイルを 8 KiB バッファでラップします。大きなファイルであることがあらかじめわかっているシーケンシャルなワークロードでは、事前にサイズを確保してください：

```verum
let reader = BufReader.with_capacity(64 * 1024, file);
```

## ファイル全体を一括で読み取る {#read-the-whole-file-at-once}

ファイルがメモリに無理なく収まり（たとえば 10 MiB 未満）、その全体が必要な場合は、ワンショット API の利用を推奨します：

```verum
// バイト列：
let bytes: List<Byte> = fs.read(path)?;

// テキスト（UTF-8 を検証 — 不正な場合はエラー）：
let text: Text = fs.read_to_string(path)?;

// 行リスト — 先行して実体化：
let lines: List<Text> = fs.read_to_string(path)?
    .lines()
    .collect();
```

利用可能なメモリを超えるサイズのファイルには、**絶対に** `read_to_string` を使用しないでください。上記の `BufReader` ベースのストリーミングを使用してください。

## ファイルに書き込む {#write-a-file}

```verum
fn write_summary(path: &Path, summary: &Summary) -> IoResult<()>
    using [FileSystem]
{
    let mut w = BufWriter.new(File.create(path)?);
    for record in &summary.records {
        w.write_all(record.to_text().as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // 忘れずに呼び出してください！
    Result.Ok(())
}
```

### アトミックな書き込み {#atomic-writes}

`File.create` と `flush` の間にクラッシュが発生すると、不完全なファイルが残ります。重要なデータについては、同一ディレクトリ内の一時ファイルに書き込んでから**名前変更（rename）**で配置してください。POSIX は同一ファイルシステム内での rename がアトミックであることを保証しています：

```verum
fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()>
    using [FileSystem]
{
    let tmp = path.with_extension("tmp");
    {
        let mut w = BufWriter.new(File.create(&tmp)?);
        w.write_all(contents)?;
        w.flush()?;                                     // バッファ -> File
        w.get_ref().sync_data()?;                       // File -> ディスク
    }
    fs.rename(&tmp, path)?;                            // アトミック
    Result.Ok(())
}
```

`sync_data` は OS に対してデータを安定記憶装置へ書き出すよう強制します。これを呼び出さない場合、`flush` が戻った後もしばらくデータがページキャッシュにのみ留まる可能性があります。

## ファイルに追記する {#append-to-a-file}

```verum
let mut f = File.options()
    .append(true)
    .create(true)
    .open(path)?;
f.write_all(line.as_bytes())?;
```

## 落とし穴 — フラッシュ忘れ {#pitfall-forgetting-to-flush}

`BufWriter` のドロップ時にはフラッシュが行われます*が*、**エラーは握りつぶされます**。重要な書き込みでは、失敗を伝播させるために明示的に `.flush()?` を呼び出してください：

```verum
{
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // エラーを伝播
}  // ここでドロップ：サイレントにフラッシュが再試行され、エラーは失われる
```

## コピー、名前変更、削除 {#copy-rename-remove}

```verum
fs.copy(src, dst)?;                                   // コピーされたバイト数を返す
fs.rename(old_path, new_path)?;                       // ファイルシステム内でアトミック
fs.remove_file(path)?;
fs.remove_dir(path)?;                                 // 空でない場合は失敗
fs.remove_dir_all(path)?;                             // 再帰的削除
```

## ディレクトリの一覧を取得する {#list-a-directory}

```verum
for entry in fs.read_dir(path)? {
    let entry = entry?;                                 // IoResult<DirEntry>
    print(f"{entry.path}  {entry.metadata()?.len()}B");
}
```

`read_dir` はストリーミングイテレータを返し、リストを実体化しません。一括で一覧を取得する場合は `.collect<List<_>>()` でラップしてください。

### 再帰的な走査 {#recursive-walk}

```verum
for entry in fs.walk_dir(path)? {
    let entry = entry?;
    if entry.file_type()?.is_file() {
        process_file(&entry.path).await?;
    }
}
```

## ファイルメタデータ {#file-metadata}

:::note{title="`md.len()` は以前 `Metadata` をスコープに含める必要がありましたが、現在は不要です"}

この問題はすでに修正されていますが、このページに以前記載されていた回避策をまだ使用している読者のために注記を残しています。

このページの冒頭にある `mount core.io.fs;` だけでは、以前は `md.len()` が `Metadata.len` に到達しませんでした。呼び出し箇所でレシーバの型を解決できなかったため、呼び出しは組み込みのコンテナ長オペコードにコンパイルされ、エラーも出さずに `Metadata`（`{ raw: FsMetadataRaw }`）のフィールド数である **1** を返していました。

再ビルドしたコンパイラで、同じファイルに対して両方の記述方法を確認しました：

```
verum run bare.vr     # mount core.io.fs;                    -> size=10
verum run named.vr    # mount core.io.fs.{metadata, Metadata} -> size=10
```

また、フィクスチャを 3 バイトに書き換えた場合も、どちらも `size=3` を返します。したがって、この数値はレコードの形状ではなくファイルサイズに従っています。

このリグレッションは `vcs/specs/L2-standard/stdlib/io/metadata/metadata_len_without_naming_the_type.vr` によって固定されており、10 バイトのファイルに対して両方の記述方法をアサートしています。10 バイトが意図的に選ばれているのは、1 バイトのフィクスチャでは正しい答えと以前の誤った答えが一致してしまい、どちらの状態でも仕様テストが通ってしまうためです。

ファイルが何を使用しているかを明示するために `mount` に型名を記述することを好む場合もあるかもしれませんが、現在ではそれに依存するものは何もありません。

:::

```verum
let md = fs.metadata(path)?;
// `modified_secs` / `accessed_secs` / `created_secs` は秒数を Int として
// 返します（`modified()` は存在しません）。`permissions()` は数値ではなく
// `Permissions` を返すため、8 進数フォーマットする前に `mode()` を
// 取得してください。
print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

let t = md.file_type();
if t.is_file()    { ... }
if t.is_dir()     { ... }
if t.is_symlink() { ... }
```

## シンボリックリンク {#symbolic-links}

```verum
fs.symlink(target, link_path)?;                       // 作成

let metadata = fs.symlink_metadata(path)?;           // リンクを辿らない
let target   = fs.read_link(path)?;                  // → Path
```

## パーミッション {#permissions}

```verum
// `Permissions` はモード「から」構築されるものであり、既存の値を変更してモードを
// 設定するものではありません。公開されている API は `from_mode`、`mode`、
// `readonly`、`set_readonly` です。`set_mode` はなく、`fs.set_mode` ヘルパーも
// 存在しません。
fs.set_permissions(path, Permissions.from_mode(0o644))?;

// 現在のモードを読み取り、ビットを反転して書き戻す：
let mode = fs.metadata(path)?.permissions().mode();
fs.set_permissions(path, Permissions.from_mode(mode | 0o111))?;   // +x
```

## メモリマップトファイル {#memory-mapped-files}

:::caution{title="利用不可"}
`core.io.mmap` は存在しません。`core/io/` の内容は `buffer`、`engine`、`file`、`fs`、`mod`、`path`、`process`、`protocols`、`stdio` であり、このセクションで以前 `mount` するよう案内していたモジュールは一度も存在したことがなく、`Mmap` や `MmapMut` も存在しません。ソースツリーにある唯一のマッピング関連コードは SQLite VFS の `MmapPolicy` ですが、これはサイズを決定するだけで実際のマッピングは行いません。

マッピング API が実装されるまでは、`BufReader` とチャンクループを使って大きなファイルを読み取ってください。マッピングであれば省略できた `read` 呼び出しのコストはかかりますが、現在そのまま動作します：

```verum
fn scan_chunks(path: &Path) -> IoResult<()> using [FileSystem] {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    loop {
        // `&mut chunk` ではなく `&mut chunk[..]` — `read` が受け取るのは
        // スライスであり、生の配列は空のスライスへと型強制されます。
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        process(&chunk[..n]);
    }
    Result.Ok(())
}
```
:::

## 非同期 I/O {#async-i-o}

高スループットなサーバーには、非同期バリアントを使用してください：

非同期インターフェースは `File` に `_async` メソッドを追加したものではなく、**独立した型 `AsyncFile`** として提供されています：

```verum
mount core.io.file.{AsyncFile};
mount core.io.buffer.{BufReader};

async fn count_errors_async(path: &Text) -> IoResult<Int>
    using [FileSystem]
{
    let file = AsyncFile.open(path).await?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

`AsyncFile.open` / `.create` / `.open_with_options` は IO プール上にシステムコールをスケジュールします。インスタンスメソッドの `.read`、`.write`、`.read_to_end`、`.read_to_string`、`.write_all`、`.flush`、`.sync_all`、および `.seek` はすべて `async` であり、データの準備ができていないときに制御を譲ります（yield）。ハンドルを介さず 1 回の呼び出しでファイル全体を扱うための、4 つの自由関数も用意されています：

```verum
public async fn read_to_string_async(path: &Text) -> IoResult<Text>;
public async fn read_async(path: &Text)           -> IoResult<List<Byte>>;
public async fn write_async(path: &Text, contents: &Text)      -> IoResult<()>;
public async fn write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>;
```

`File.open_async` は存在しません。同期型の `File` には `open` / `create` / `create_new` / `options` しかなく非同期メソッドはありません。また、非同期オープンは `&Path` ではなく `&Text` を受け取ります。

## エラーハンドリング {#error-handling}

ファイル I/O における主な `IoError` バリアントは次のとおりです：

| バリアント              | 原因                                                       |
|-------------------------|------------------------------------------------------------|
| `NotFound`              | パスが存在しません。                                       |
| `PermissionDenied`      | 読み取り／書き込み／実行ビットが不足しています。           |
| `AlreadyExists`         | 既存のパスに対して `create_new(true)` で `File.create` を呼び出しました。 |
| `InvalidData`           | `read_to_string` での UTF-8 チェックに失敗しました。       |
| `IsADirectory`          | ディレクトリに対して `File.open` を呼び出しました。        |
| `NotADirectory`         | ファイルに対してディレクトリ用のシステムコールを呼び出しました。 |
| `StorageFull`           | デバイスに空き容量がありません。                           |
| `QuotaExceeded`         | ユーザーのクォータを超過しています。                       |
| `InvalidFilename`       | パスに不正なバイト列が含まれています。                     |
| `Interrupted`           | シグナルによってシステムコールが中断されました。           |

`IoError` は `Display` を実装しているため、`f"{e}"` で読み取り可能なメッセージが得られます。エラー処理の全体像については [language/error-handling](/ja/docs/language/error-handling) を参照してください。

## 仮想ファイルシステムでのテスト {#testing-with-a-virtual-filesystem}

モックの `MemoryFs` は、テストにおいて実際の `FileSystem` コンテキストを置き換えます：

```verum
let fs = MemoryFs.new()
    .with_file("/etc/config.toml", b"key = 1")
    .with_dir("/var/log");

provide FileSystem = fs in {
    let text = fs.read_to_string(path#"/etc/config.toml")?;
    assert_eq(text, "key = 1");
}
```

## 関連項目 {#see-also}

- **[`stdlib/io`](/ja/docs/stdlib/io)** — `Read`、`Write`、`BufRead`、非同期ファイルハンドル、mmap。
- **[`stdlib/text`](/ja/docs/stdlib/text)** — `Text.from_utf8`、行イテレーション、エンコーディングヘルパー。
- **[`stdlib/sys`](/ja/docs/stdlib/sys)** — パス、環境変数、ファイルディスクリプタ。
- **[CLI ツールチュートリアル](/ja/docs/tutorials/cli-tool)** — ファイル I/O を設定管理やレポート出力と組み合わせたプロジェクト。
