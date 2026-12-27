---
title: 檔案 I/O
description: 讀取、寫入、串流、檢查中繼資料與走訪檔案——同步與非同步。
locale: "zh-tw"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/zh-tw/docs/cookbook/file-io"
---

# 檔案 I/O {#file-i-o}

Verum 將檔案操作拆分在 `core.io` 底下的兩個相輔相成模組中：

- `core.io.file`（包含 `File`、`OpenOptions`、`AsyncFile`，以及便利函式如 `read`、`read_to_string`、`write`、`write_bytes`、`read_async`、`read_to_string_async`、`write_async`、`write_bytes_async`）接受 `&Text` 型別的路徑。
- `core.io.fs`（包含 `read`、`read_to_string`、`write`、`write_str`、`copy`、`rename`、`remove_file`、`remove_dir`、`remove_dir_all`、`read_dir`、`walk_dir`、`metadata`、`symlink`、`symlink_metadata`、`read_link`、`set_permissions`）接受 `&Path` 型別的路徑。

完整的 API 參考請參閱 [`stdlib/io`](/zh-tw/docs/stdlib/io)。

## 快速入門 {#quick-start}

使用 `core.io.file.write` 寫入 UTF-8 文字、以 `read_to_string` 讀回並驗證內容，最後透過 `core.io.fs.remove_file` 移除暫存檔案：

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

## 逐行讀取檔案 {#read-a-file-line-by-line}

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

:::caution{title="已知限制——AOT 模式下的 BufReader.lines()"}
直譯器能夠正常讀取每一行，而 AOT 二進位檔在迭代 `reader.lines()` 時，會於首次迭代在 `BufReader.read_until` 內部發生錯誤。以行導向的 `BufReader.lines()` 迭代目前僅適用於直譯器。先呼叫 `fs.read_to_string` 再搭配 `Text.lines()` 在兩種執行層（tier）皆可運作，而 `reader.next_line()` 則可避開 `BufRead.read_until` 的切片迭代路徑。
:::

`BufReader.new(file)` 預設會以 8 KiB 的緩衝區包裝讀取器；若為大型循序讀取工作負載，請配置較大的緩衝區：

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## 一次讀取整個檔案 {#read-the-whole-file-at-once}

當檔案大小足以輕鬆放入記憶體時，請使用 `core.io.fs`（接受 `&Path`）或 `core.io.file`（接受 `&Text`）中的單次輔助函式：

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // 位元組：
    let _bytes: List<Byte> = fs.read(path)?;

    // 文字（驗證 UTF-8 —— 若無效則傳回 InvalidData）：
    let text: Text = fs.read_to_string(path)?;

    // 逐行——積極具體化（eagerly materialized）：
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

若檔案大於可用記憶體，請透過 `BufReader` 逐區塊串流讀取，而非將整個檔案載入記憶體。

## 寫入檔案 {#write-a-file}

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
    w.flush()?;                                         // 明確排清緩衝區
    Result.Ok(())
}
```

### 原子寫入 {#atomic-writes}

在 `File.create` 與 `flush` 之間若發生當機，會留下寫入不完整的檔案。針對重要資料，請先寫入同層的暫存檔案，排清並同步至磁碟後，再重新命名覆蓋至目標位置——POSIX 保證同一檔案系統內的重新命名具有原子性：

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
        w.flush()?;                                     // 緩衝區 -> File
        w.get_ref().sync_data()?;                       // File -> 磁碟
    }
    fs.rename(&tmp.as_path(), path)?;                   // 原子操作
    Result.Ok(())
}
```

`sync_data` 會要求作業系統將檔案資料排清至穩定儲存裝置；若未呼叫它，在 `flush` 返回後，位元組仍可能僅停留在作業系統的頁面快取（page cache）中。

## 附加寫入檔案 {#append-to-a-file}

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

## 常見陷阱——忘記排清緩衝區 {#pitfall-forgetting-to-flush}

`BufWriter` 的 `Drop` 實作會執行盡力而為（best-effort）的排清，並捨棄任何 I/O 錯誤（`let _ = self.flush_buf()`）。針對關鍵寫入操作，請務必在寫入器離開作用域前呼叫 `.flush()?`，以確保錯誤能向上傳播：

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // 傳播錯誤
    Result.Ok(())
}
```

## 複製、重新命名與移除 {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // 同一檔案系統內具原子性
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // 若目錄非空則失敗
    fs.remove_dir_all(dir)?;                            // 遞迴移除
    Result.Ok(())
}
```

## 列出目錄內容 {#list-a-directory}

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

`read_dir` 會傳回串流式的 `ReadDir` 迭代器，而非一次具體化出一個 `List`。呼叫 `entry.path()` 可取得其 `Path`，`entry.file_name()` 取得 `&Text`，`entry.file_type()` 取得 `FileType`，以及 `entry.metadata()?` 取得 `Metadata`。

### 遞迴走訪 {#recursive-walk}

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

`DirEntry.file_type()` 會直接傳回 `FileType`（而非 `IoResult`）。

## 檔案中繼資料 {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` 以 `Int` 傳回 Unix 秒數。
    // `permissions()` 傳回 `Permissions`；呼叫 `.mode()` 可取得數值權限位元。
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## 符號連結 {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // 建立符號連結
    let _meta = fs.symlink_metadata(link_path)?;        // 不追蹤連結目標
    fs.read_link(link_path)                             // 傳回 IoResult<PathBuf>
}
```

## 權限 {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // 透過 `Permissions.from_mode(mode)` 建構 `Permissions`。
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // 讀取目前權限模式、設定執行位元並寫回：
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## 記憶體映射檔案 {#memory-mapped-files}

:::caution{title="尚未提供"}
`core.io` 並未包含記憶體映射模組（`core.io.mmap`、`Mmap` 與 `MmapMut` 皆不存在）。若要掃描大型檔案而不想一次全部載入記憶體，請透過 `BufReader` 讀取固定大小的區塊：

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
        // 傳遞位元組子切片 `&mut chunk[..]` 給 `read`。
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## 非同步 I/O {#async-i-o}

`core.io.file` 公開了專用的控制代碼型別 `AsyncFile`，以及四個單次非同步獨立函式（`read_to_string_async`、`read_async`、`write_async`、`write_bytes_async`），皆接受 `&Text`：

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
    // `BufReader<R: Read>` 包裝實作 `Read` 的控制代碼（例如 `File`），
    // 並提供 `next_line_async()`。
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="AsyncFile 與 next_line_async 的執行模型"}
`AsyncFile`（`open`、`create`、`open_with_options`、`read`、`write`、`read_to_end`、`read_to_string`、`write_all`、`flush`、`sync_all`、`seek`）以及 `BufReader.next_line_async` 皆包裝了同步的 `File` 操作，並在輪詢執行緒上執行。`AsyncFile` 並未實作 `Read`，因此請將 `File`（或 `FdReader`）傳入 `BufReader.new`。若需使用各平台原生的非阻塞 I/O 輪詢機制（Linux 上的 `io_uring`、macOS 上的 `kqueue`、Windows 上的 `IOCP`），請直接使用 `core.io.engine`。
:::

`core.io.file` 中的單次非同步獨立函式：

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

## 錯誤處理 {#error-handling}

`IoError` 是 `StreamError { kind: IoErrorKind, message: Maybe<Text> }` 的型別別名。可透過 `core.io.IoErrorKind` 檢查 `e.kind()`：

| `IoErrorKind` 變體 | 常見的檔案 I/O 成因 |
|---|---|
| `NotFound` | 路徑不存在（`ENOENT`）。 |
| `PermissionDenied` | 缺乏讀取、寫入或執行權限（`EACCES`）。 |
| `AlreadyExists` | 在已存在的路徑上呼叫 `create_new(true)`（`EEXIST`）。 |
| `InvalidInput` | 無效的路徑、旗標或引數（`EINVAL`）。 |
| `InvalidData` | 在 `read_to_string` 或 `next_line` 中遇到無效的 UTF-8。 |
| `Interrupted` | 系統呼叫被訊號中斷（`EINTR`）。 |
| `UnexpectedEof` | 在完成讀取前已抵達檔案結尾。 |
| `WriteZero` | 寫入呼叫完成時寫入的位元組數為零。 |
| `OutOfMemory` | 記憶體配置或核心記憶體耗盡（`ENOMEM`）。 |
| `Unsupported` | 目前目標平台不支援該操作。 |
| `Other` | 未分類的作業系統或 I/O 錯誤（請檢查 `e.message()`）。 |

`IoError` 實作了 `Display`，因此 `f"{e}"` 會產生易於閱讀的診斷訊息。錯誤傳播模式請參閱 [language/error-handling](/zh-tw/docs/language/error-handling)。

## 使用虛擬檔案系統進行測試 {#testing-with-a-virtual-filesystem}

`core.io.fs` 與 `core.io.file` 會直接呼叫作業系統的檔案系統呼叫。當您希望單元測試能隔離檔案系統存取而不觸及磁碟時，請針對 `core.context.standard` 中的標準 `FileSystem` 上下文進行程式設計（包含 `read_text`、`read_bytes`、`write_text`、`write_bytes`、`exists`、`remove`、`list_dir`、`create_dir`）。標準程式庫並未隨附內建的記憶體內提供者，因此測試可自行提供輕量化的 Map 實作：

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

使用 `provide FileSystem = ... in { ... }` 繫結您的測試實作，讓標記了 `using [FileSystem]` 的呼叫端改從記憶體讀取，而非存取主機檔案系統。

## 延伸閱讀 {#see-also}

- **[`stdlib/io`](/zh-tw/docs/stdlib/io)** — `Read`、`Write`、`BufRead`、`BufReader`、`BufWriter` 與 `AsyncFile`。
- **[`stdlib/text`](/zh-tw/docs/stdlib/text)** — `Text.from_utf8`、逐行迭代與編碼輔助函式。
- **[`stdlib/sys`](/zh-tw/docs/stdlib/sys)** — 路徑、環境變數與檔案描述子。
- **[CLI 工具教學](/zh-tw/docs/tutorials/cli-tool)** — 一個將檔案 I/O 與設定管理及報告輸出整合起來的專案。
