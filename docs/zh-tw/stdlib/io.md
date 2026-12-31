---
sidebar_position: 1
title: "io（輸入／輸出）"
description: "檔案、路徑、標準輸入輸出（stdio）、程序、Read/Write 協定與緩衝區 I/O。"
status: partial
status_detail: "直譯器一致性測試涵蓋各 I/O 子模組中僅涉及資料與建構的路徑。Reader、Writer、Cursor 與 File 的 read/write/seek 仍受限於需考量掛載作用域的方法分派機制。即時 I/O 與程序執行則需額外的測試治具涵蓋。"
status_defects:
  - area: "io.protocols（I/O 協定）"
    summary: "預設 Read/Write 配接器分派與 Cursor 別名回歸測試已於直譯器下通過；原生 Tier-1 對等性仍待完整驗證"
  - area: "io.file（檔案）"
    summary: "Windows 的 File 系統呼叫已在原始碼層級繫結 kernel32/common 包裝函式；Windows 執行器上的原生執行期執行仍未驗證"
  - area: "io.fs（檔案系統）"
    summary: "FileType 僅公開 4 個變體（File、Dir、Symlink、Unknown），而非所有 POSIX 特殊檔案型別"
  - area: "io.process（程序）"
    summary: "Command.{spawn,output,status} 回傳 Result<_, Text> 而非 IoResult<T>；Output.stdout 回傳 Text 而非原始位元組"
  - area: "io.engine（I/O 引擎）"
    summary: "透過 IoEngine.poll 進行的非同步 I/O 輪詢在各平台上仍屬部分支援"
locale: "zh-tw"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/zh-tw/docs/stdlib/io"
---

# `core.io` — 檔案、路徑、串流、程序 {#core-io-files-paths-streams-processes}

檔案 I/O、路徑操作、標準串流、子程序、緩衝串流，以及 `Read` / `Write` / `Seek` / `BufRead` 協定家族。`core.io` 位於 **Ring 2（`data`）**；非同步 I/O 協定（`AsyncRead`、`AsyncWrite`、`AsyncBufRead`）則位於 [`core.async.io_protocols`](/zh-tw/docs/stdlib/async)（Ring 3）。

### 序幕（`core.io.prelude`） {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` 重新匯出：

- **錯誤型別：** `IoError`、`IoResult`
- **同步協定：** `Read`、`Write`、`BufRead`（`AsyncRead` 與 `AsyncWrite` 位於 `core.async.io_protocols`，而非 `core.io.prelude`）
- **型別：** `File`、`BufReader`、`BufWriter`、`Path`、`PathBuf`
- **函式：** `print`、`println`、`eprint`、`eprintln`、`read_to_string`、`read_line`、`exists`、`is_file`、`is_dir`，以及（於 Linux、macOS 與 Windows 上）`read_dir`

在 `core.io` 總覽層級中，`core.io.copy` 是來自 `core.io.buffer` 的串流複製輔助函式（檔案對檔案複製請改用 `core.io.fs.copy`），而 `Cursor<T>` 則掛載自 `core.io.buffer`。

## 選擇 I/O 抽象 {#choosing-an-io-abstraction}

| 需求 | 使用項目 | 主要介面 |
| --- | --- | --- |
| 通用位元組或行串流與結構化 I/O 錯誤分類 | `core.io.protocols` | `Read`、`Write`、`Seek`、`BufRead`、`StreamError`、`IoErrorKind`、`SeekFrom`、`IoResult<T>` |
| 以明確旗標開啟、建立、讀取或寫入作業系統檔案 | `core.io.file` | `File`、`OpenOptions`、`read_to_string`、`write`、`write_bytes`、`O_*` |
| 降低系統呼叫負擔或在記憶體位元組緩衝區內進行定位 | `core.io.buffer` | `BufReader<R>`、`BufWriter<W>`、`LineWriter<W>`、`BufferCursor<T>`（`Cursor<T>`）、`copy` |
| 操作路徑、走訪目錄以及檢視權限與中繼資料 | `core.io.path`、`core.io.fs` | `Path`、`PathBuf`、`read_dir`、`walk_dir`、`metadata`、`Permissions`、`FileType` |
| 標準主控台串流或啟動外部作業系統子程序 | `core.io.stdio`、`core.io.process` | `stdin`/`stdout`/`stderr`、`print`/`println`、`Command`、`Child`、`Stdio`、`ExitStatus`、`Output` |
| 非阻塞非同步串流或平台事件多工（kqueue / epoll / IOCP） | [`core.async.io_protocols`](/zh-tw/docs/stdlib/async)、`core.io.engine` | `AsyncRead`、`AsyncWrite`、`AsyncBufRead`、`IoEngine`、`IoEvent` |

## 快速入門 {#quick-start}

```verum
mount core.io.path.{Path, PathBuf};
mount core.io.buffer.{BufferCursor, DEFAULT_BUF_CAPACITY};
mount core.io.protocols.{IoErrorKind, StreamError, SeekFrom};

fn main() {
    let mut dir = PathBuf.from(&"/var/log");
    dir.push(&Path.from_str(&"verum"));
    dir.push(&Path.from_str(&"app.log"));
    let path = dir.as_path();
    assert_eq(path.file_name().unwrap(), "app.log");
    assert_eq(path.extension().unwrap(), "log");

    let mut cursor = BufferCursor.new([0x48_u8, 0x69_u8]);
    assert_eq(cursor.position(), 0);
    cursor.set_position(2);
    assert_eq(cursor.position(), 2);

    let err = StreamError.new(IoErrorKind.NotFound);
    assert(err.kind() is IoErrorKind.NotFound);
    let _seek = SeekFrom.Start(0);
    assert_eq(DEFAULT_BUF_CAPACITY, 8192);
}
```

## 常見 I/O 配方 {#common-io-recipes}

| 任務 | API | 模組 |
|---|---|---|
| 讀取或寫入整個檔案 | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| 緩衝重複的小型讀寫操作 | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| 支援定位的記憶體位元組緩衝區 | `BufferCursor<T>`（別名 `Cursor<T>`） | `core.io.buffer` |
| 建構與檢視檔案系統路徑 | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| 走訪目錄與檢視中繼資料 | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| 啟動子程序 | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| 非阻塞非同步串流 I/O | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## 子模組狀態 {#submodule-status}

| 模組 | 狀態 | 一致性測試套件 |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — 已涵蓋 `IoErrorKind`（20 個變體）、`StreamError`、`SeekFrom`、POSIX errno 映射與 `IoResult`；部分協定方法分派仍受限於裸名稱遮蔽。 |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — 緩衝區容量常數（`DEFAULT_BUF_CAPACITY=8192`、`MIN_BUF_CAPACITY=64`）與 `FdReader`、`BufferCursor`（`Cursor<T>`）、`BufReader`、`BufWriter` 的建構。 |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — `Path` 不可變介面（`parent`、`file_name`、`file_stem`、`extension`、`starts_with`、`ends_with`、`strip_prefix`）、`Component` 變體，以及 `PathBuf` 建構與 `push` 可變操作。 |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — 工廠函式（`stdin`/`stdout`/`stderr`）、鎖定包裝器與 `print`/`println`/`eprint`/`eprintln`；鎖定包裝器目前僅作為標記控制代碼，不提供互斥鎖定。 |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — `O_*` 常數、`OpenOptions` 流暢建構器（fluent builder）、`File.options` 工廠，以及跨平台 Linux／macOS／Windows 系統呼叫繫結（執行期測試目前於 POSIX 主機執行）。 |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType`（4 個變體）、`Permissions` 權限模式往返轉換，以及 POSIX 與 Windows 的目錄／中繼資料／`ReadDir` 操作。 |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio`（3 個變體）、基於 POSIX `waitpid` 編碼的 `ExitStatus`，以及 `Command` 流暢建構器。 |
| `core.async.io_protocols` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — 讀取、寫入與排清（flush）Future 的建構，以及擁有的 `WriteFuture<W>.await` 在等待中（pending）、部分進度、空緩衝區、`WriteZero` 與 I/O 錯誤下的輪詢。 |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — 容量常數與 `IoEvent` 的 `Read`/`Write`/`ReadWrite` 旗標法則。 |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — `StreamError` 的別名 `IoError`，以及透過 `core.io.*` 存取 `IoErrorKind` / `SeekFrom` / `IoResult` / `print` 的可達性。 |

| 原始碼檔案 | 內容概覽 |
|---|---|
| `protocols.vr` | `Read`、`Write`、`Seek`、`BufRead` 協定；`StreamError`、`IoErrorKind`（20 個變體）、`IoResult<T>`、`SeekFrom`；`EmptyReader`、`ByteRepeat`、`Sink`、`Chain`、`Take`；`BytesIter`、`LinesIter`、`SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`、`AsyncWrite`、`AsyncBufRead`；`ReadFuture<R>`、`WriteFuture<W>`、`FlushFuture<W>`；`read_async`、`write_async`、`flush_async` |
| `file.vr` | `File`、`OpenOptions`、`AsyncFile`、`AsyncBufReader`、`BufReader`、`BufWriter`；`O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`；`read`、`read_to_string`、`write`、`write_bytes`、`read_async`、`read_to_string_async`、`write_async`、`write_bytes_async` |
| `stdio.vr` | `Stdin`、`Stdout`、`Stderr`（及鎖定型別）；`print`/`println`/`eprint`/`eprintln`；`read_line`、`read_int`、`read_float` |
| `path.vr` | `Path`、`PathBuf`、`Component`（5 個變體：Prefix、RootDir、CurDir、ParentDir、Normal）；`MAIN_SEPARATOR`；`normalize`、`join`、`file_name`、`file_stem`、`extension`、`parent` |
| `fs.vr` | `Metadata`、`FileType`（4 個變體：File、Dir、Symlink、Unknown）、`DirEntry`、`ReadDir`、`WalkDir`、`Permissions`；檔案系統操作（metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir） |
| `buffer.vr` | `BufReader<R>`、`BufWriter<W>`、`LineWriter<W>`、`BufferCursor<T>`（別名 `Cursor<T>`）、`FdReader`；`IntoInnerError<W>`；`copy`、`read_all`；`DEFAULT_BUF_CAPACITY=8192`、`MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`、`Child`、`ExitStatus`、`Output`、`Stdio`（3 個變體：Inherit、Piped、Null）；`run` |
| `engine.vr` | `IoEngine`、`IoEvent`、`Socket`、`AsyncSocket`；`IO_ENGINE_DEFAULT_CAPACITY=256`、`IO_ENGINE_MAX_CAPACITY=65536`、`IO_ENGINE_MAX_POLL_EVENTS=4096`；各平台多工器（kqueue / epoll / IOCP） |

---

## 錯誤型別 {#error-types}

```verum
type StreamError is {
    kind: IoErrorKind,
    message: Maybe<Text>,
};

type IoErrorKind is
    | NotFound           // ENOENT
    | PermissionDenied   // EACCES
    | ConnectionRefused  // ECONNREFUSED
    | ConnectionReset    // ECONNRESET
    | ConnectionAborted  // ECONNABORTED
    | NotConnected       // ENOTCONN
    | AddrInUse          // EADDRINUSE
    | AddrNotAvailable   // EADDRNOTAVAIL
    | BrokenPipe         // EPIPE
    | AlreadyExists      // EEXIST
    | WouldBlock         // EAGAIN
    | InvalidInput       // EINVAL
    | InvalidData
    | TimedOut           // ETIMEDOUT
    | WriteZero
    | Interrupted        // EINTR
    | UnexpectedEof
    | OutOfMemory        // ENOMEM
    | Unsupported
    | Other;             // 兜底變體（攜帶選用的訊息欄位）

type IoResult<T> is Result<T, StreamError>;

// 公開別名：IoError == StreamError。兩個名稱接受相同的值。
type IoError is StreamError;
```

### 建構函式 {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // 固定 POSIX 穩定錯誤碼
StreamError.from_errno(errno: Int) -> StreamError            // from_raw_os_error 的別名
StreamError.from_os(err: OSError) -> StreamError             // 來自平台 OS 錯誤
```

### 存取子 {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### POSIX 穩定 errno 對照表 {#posix-stable-errno-table}

這些錯誤碼在每個平台上皆會產生相同的 `IoErrorKind`：

| errno | 錯誤碼 | 種類 |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

此表之外的錯誤碼會透過 `io_error_kind_from_os_code` 進行分派，該函式依平台以 `@cfg` 區隔 — Linux 與 macOS 在數值上存在衝突重疊（例如 Linux 的 EAGAIN=11 與 macOS 的 EDEADLK=11 衝突），因此單一共用表格會默默導致誤分類。完整各平台分派實作請參閱 [`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213)。

---

## Read / Write / Seek / BufRead 協定 {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // 預設實作
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // 預設實作；遇到 EINTR 會重試
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // 預設實作
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

串接讀取器（chained reader）同時擁有兩個輸入讀取器。若讀取至空目的地，會直接回傳 0 而不呼叫任一讀取器。若第一個讀取器回傳錯誤，下一次非空讀取會重試該讀取器。一旦該讀取器對非空目的地回傳 0，後續所有資料皆來自第二個讀取器。

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // 預設實作；遇到 EINTR 會重試
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // 預設實作
}
```

寫入器可在 `write` 或 `flush` 期間更新自身狀態。對寫入器的借用會在方法返回時結束。具有緩衝機制的實作會在呼叫結束後自行擁有其所需的位元組。

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // 預設實作
    fn rewind(&mut self) -> IoResult<()>;                             // 預設實作
    fn stream_len(&mut self) -> IoResult<Int>;                        // 預設實作
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // 預設實作
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` 會將位元組附加至所提供的串列，並包含第一個符合的分隔位元組，最後回傳附加的位元組數量。分隔位元組之後的其餘位元組會保留供下一次讀取。當到達輸入結尾且未附加任何位元組時，會回傳 0。

### 非同步變體 {#async-variants}

```verum
// core/async/io_protocols.vr — 這些協定皆基於輪詢（POLL-based）。
// 它們是您要「實作」的介面，其中沒有任何方法是 `async fn`。
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>)
        -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>)
        -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context)    -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

使用 `read_async(reader, input)`、`write_async(writer, bytes)` 與 `flush_async(writer)` 來建立 Future。對 `write_async(writer, bytes)` 進行 await 會回傳總寫入位元組數或寫入器的 I/O 錯誤。

每次呼叫 `poll_write` 都會交給寫入器一個包含未寫入位元組的擁有串列（owned list），寫入器可保留該串列。當其回傳 `Poll.Pending` 時，代表進展為零，下一次輪詢會重試相同的區間。當寫入器回傳正數的部分寫入計數時，Future 會喚醒任務並在下一次輪詢傳送剩餘的後綴。空輸入會直接以 0 完成；對非空輸入而言，回傳計數為 0 會產生 `WriteZero`，而負數計數或大於所提供區間長度的計數則會產生 `InvalidData`。

當針對嵌入式標準程式庫封存檔進行編譯時，對擁有的 `WriteFuture<W>` 進行 await（例如 `WriteFuture<TcpStream>.await`）可直接跨泛型與重新命名的型別別名解析其 `IoResult<Int>` 輸出。借用區域串流或緩衝區而非擁有其寫入器與緩衝區的 Future，會被借用檢查（loan checking）拒絕（`E312`）。

:::caution{title="便利方法位於具體型別上，而非協定上"}

`AsyncRead`、`AsyncWrite` 與 `AsyncBufRead` 屬於輪詢式協定；`read_to_end_async`、`write_all_async`、`shutdown_async`、`read_line_async`、`lines_async` 與 `AsyncLines` 並不存在於這些協定上。非同步便利方法位於具體型別上：

| 操作 | 方法 | 型別 |
|---|---|---|
| 非同步讀取下一行 | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| 非同步讀取剩餘位元組 | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| 非同步寫入全部位元組 | `write_all(&[Byte])` | `AsyncFile` |
| 非同步讀取剩餘 UTF-8 文字 | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` 回傳 `Maybe<Text>`，以 `Maybe.None` 表示 EOF，而非以回傳位元組計數 `0` 表示 EOF。請撰寫顯式迴圈來非同步迭代各行。

`AsyncFile` 與 `BufReader<FdReader>.next_line_async` 會在輪詢執行緒上執行同步檔案 I/O（「sync-under-async」）。

:::

`AsyncFile` 在輪詢執行緒上包裝同步的 `File` 操作；透過 `core.io.engine.IoEngine.poll` 進行的直接 `io_uring` / `kqueue` / IOCP 就緒路由目前仍屬部分支援。

---

## 檔案操作 {#file-operations}

### 開啟檔案 {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // 唯讀
File.create(path: &Text) -> IoResult<File>          // 截斷／建立並寫入
File.create_new(path: &Text) -> IoResult<File>      // 若檔案已存在則失敗

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // 若檔案已存在則失敗
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### File 方法 {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// 實作 Read、Write、Seek、Drop、Clone
```

### 便利輔助函式（檔案層級） {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

頂層的 `core.io` 彙整模組將 `file.read` 重新匯出為 `read_file`，並將 `file.write` 重新匯出為 `write_file`，以避免裸函式名稱遮蔽 `Read.read` 或 `Write.write` 協定方法。

`core.io.file.read_async(&path).await` 會回傳完整的位元組序列，對於空檔案則回傳空串列。開啟不存在的檔案會產生種類為 `IoErrorKind.NotFound` 的 I/O 錯誤。

`AsyncFile` 擁有其檔案描述子，離開作用域時會自動關閉。`get_ref()` 與 `get_mut()` 借用底層的 `File`；`into_inner()` 消耗該包裝器並將已開啟的描述子轉移給回傳的 `File`。

### 開啟旗標常數（POSIX 穩定） {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

修飾位元（CREAT / EXCL / TRUNC / APPEND）各自僅設定單一位元且兩兩互斥 — 已由 `core-tests/io/file/property_test.vr` 中的 `law_modifier_flags_pairwise_disjoint` 驗證。

---

## 緩衝區 I/O {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // 預設容量 8192
BufReader.with_capacity(capacity: Int, R)           // 下限鉗制為 MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // 預設容量 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // 已緩衝的位元組數
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // 遇到 '\n' 時自動排清

// 輔助函式
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` 會持續讀取直到 EOF，並在讀取下一個區塊前完成每次寫入，最後回傳複製的位元組總數。`read_all` 則依來源順序回傳位元組。兩個輔助函式皆會在讀取被中斷（interrupted）時重試，且預設的 `write_all` 會在寫入被中斷時重試。若讀取器或寫入器回報負數計數或大於所提供切片長度的位元組數，會引發 `InvalidData`。在仍有位元組待寫時發生零寫入，則會引發 `WriteZero`。

在短寫入後發生錯誤時，`BufWriter` 會保留尚未寫入的後綴；重試 `flush()` 時會從該後綴的第一個位元組接續。若 `into_inner()` 回傳 `IntoInnerError`，可透過其 `into_inner()` 方法取回該緩衝寫入器。

`LineWriter.write()` 會回傳其所接受的輸入位元組數。若在接受了某一行的一部分後排清失敗，下一次寫入、顯式排清或 `into_inner()` 會回報該錯誤；請從回報的位元組計數處重試。

### 游標 {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` 是 `core.io.buffer` 中 `BufferCursor<T>` 的標準別名。
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// 對於 Cursor<List<Byte>>：實作 Read + Write + Seek + BufRead。
```

對於擁有的位元組串列或借用的位元組切片，在結尾處或超過結尾處讀取會回傳 0，並保留游標位置與目的地切片內容不變。負數的讀取位置會回傳 `InvalidInput`。對於擁有的串列，`fill_buf()` 在 EOF 時會回傳空切片，而 `consume(n)` 最多只會推進至可用位元組數的上限。

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // 由呼叫者關閉
FdReader.from_owned_fd(fd: Int) -> FdReader         // drop 時自動關閉
r.raw_fd() -> Int

// 實作 Read。橋接至執行階段的 verum_fd_read_chunk，
// 內部會自動處理 EINTR 重試。
```

### 慣用的逐行處理 {#idiomatic-line-processing-post-io-1}

> **已知限制 — 僅限直譯器：** 在 AOT 編譯下，`BufReader.read_until` 會在第一行發生錯誤，因為其內部的 `available.iter().enumerate()` 迴圈會透過泛型轉接器遺失內部迭代器的參考慣例。因此，透過 `BufReader.lines()` 進行的逐行讀取目前僅支援直譯器；`read_to_string` 與 `write` 則在兩種執行層皆可運作。

```verum
fn process_lines(path: &Path) -> IoResult<Int> {
    let f = File.open(path.as_str())?;
    let mut reader = BufReader.new(f);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;
        if line.starts_with("ERROR") { count = count + 1; }
    }
    Result.Ok(count)
}
```

---

## 標準串流 {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// 鎖定（標記包裝器 — 不提供互斥保護）：
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### 列印函式（獨立函式，不回傳 IoResult） {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### 讀取輔助函式 {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // 已移除換行字元
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path 與 PathBuf {#path-and-pathbuf}

`Path` 是持有 `Text` 的不可變 Verum 值；`PathBuf` 則是其可變的對應型別。兩者皆保證為有效的 UTF-8。

### 建構 {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### 檢視 {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix：以 / 開頭；Windows：磁碟機代號或 UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // is_absolute() 的別名

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // 不含副檔名的 file_name
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // 逐元件比較
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // 存取檔案系統
p.is_file() -> Bool / p.is_dir() -> Bool           // 符號連結請使用 fs.is_symlink(&p)
```

### 可變操作（PathBuf） {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // 連同分隔符號附加
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // 若已在根目錄則回傳 false
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Windows 磁碟機代號（例如 "C:"）或 UNC
    | RootDir                   // 開頭的 "/" 或 "\\"
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // 對 Prefix/Normal 回傳 Some，其餘回傳 None
c.to_text() -> Text             // RootDir → "/"，CurDir → "."，依此類推
```

`PathBuf.as_path()` 會回傳一個擁有的 `Path`。即使緩衝區離開作用域，呼叫者仍可保留它。修改緩衝區時，已回傳的路徑文字仍保持不變。

### 正規化 {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // 詞法層級的 "." / ".." 解析，不存取檔案系統
fs.canonicalize(&path) -> IoResult<PathBuf>   // 解析符號連結（會存取磁碟）
```

詞法正規化會保留每個一般路徑元件的 UTF-8 位元組。它會移除 `.`，並為每個 `..` 抵銷前一個元件。絕對路徑會停在其根目錄；相對路徑會保留開頭的 `..` 元件，而空結果則會變為 `.`。在 Unix 上，反斜線是一般的檔名字元；Windows 路徑則使用磁碟機或 UNC 前綴，並在元件之間接受任一種分隔符號。

### 常數 {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## 檔案系統操作 {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // 跟隨符號連結
fs.symlink_metadata(&path) -> IoResult<Metadata>     // 不跟隨符號連結
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // 如同 mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // 必須為空目錄
fs.remove_dir_all(&path) -> IoResult<()>            // 遞迴刪除
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // 回傳複製的位元組數
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // DirEntry 的迭代器
fs.walk_dir(&path) -> IoResult<WalkDir>             // 遞迴走訪

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

在 Linux、macOS 與 Windows 上，可從 `core.io.fs`、`core.io` 或 `core.io.prelude` 匯入 `read_dir`；在 FreeBSD 上則不提供此迭代器。Windows 實作使用寬路徑（wide paths），並會拒絕格式錯誤的 UTF-16 名稱。Windows 上的目錄走訪與連結解析目前仍缺乏端對端驗證。

懸空連結（dangling link）本身仍具有中繼資料。對其呼叫 `symlink_metadata` 會回傳已設定 `is_symlink()` 的值；呼叫 `metadata` 則會回傳因查詢其遺失目標而產生的錯誤。

### `Metadata` {#metadata}

```verum
m.len() -> Int
m.is_file() / m.is_dir() / m.is_symlink() -> Bool
m.file_type() -> FileType
m.permissions() -> Permissions
m.modified_secs() -> Int
m.accessed_secs() -> Int
m.created_secs() -> Int
m.is_readonly() -> Bool
```

### `FileType` {#filetype}

```verum
type FileType is
    | File
    | Dir
    | Symlink
    | Unknown;
```

| 方法 | 回傳值 |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **備註：** 4 個變體的 `FileType` 摺疊了 POSIX 的 8 種型別（區塊裝置／字元裝置／FIFO／Socket 皆歸入 `Unknown`）。需要完整集合的使用者必須透過底層 stat 介面檢查平台的檔案模式位元。POSIX 的 `S_IS*` 測試描述的是位元分類；它們本身並不需要連結 libc。

### `Permissions`（Unix） {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // 經 PERM_MASK (0o7777) 位元遮罩處理
p.readonly() -> Bool                     // 未設定擁有者寫入位元 (S_IWUSR)
p.set_readonly(readonly: Bool)
```

> **備註：** 定義於 `@cfg(unix)` 之下；未提供 Windows 對應版本。

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

遞迴目錄走訪會產出 `IoResult<DirEntry>`。

---

## 程序 {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // 以結束碼 0 正常退出
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 若非由訊號終止則為 0
es.code() -> Int                 // WEXITSTATUS，僅在 is_exited() 為真時具意義

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // 流暢建構器
type Child is { ... };
```

### Command {#command}

```verum
Command.new(program: Text) -> Command

c.arg(arg: Text) -> &mut Command
c.args(args: &[Text]) -> &mut Command
c.env(key: Text, val: Text) -> &mut Command
c.current_dir(dir: Text) -> &mut Command
c.stdout(cfg: Stdio) -> &mut Command
c.stderr(cfg: Stdio) -> &mut Command
c.stdin(cfg: Stdio) -> &mut Command

c.output() -> Result<Output, Text>
c.status() -> Result<ExitStatus, Text>
c.spawn() -> Result<Child, Text>
```

> **已知限制：** `Command` 的方法與 `run` 回傳的是 `Result<_, Text>` 而非 `IoResult<_>`，這會丟失 `core.io` 其餘部分所攜帶的結構化 `IoErrorKind` 值。

### Child {#child}

```verum
child.id() -> Int
child.wait() -> Result<ExitStatus, Text>
child.try_wait() -> Result<Maybe<ExitStatus>, Text>
child.write_stdin(data: &[Byte]) -> Result<Int, Text>
child.close_stdin()
child.signal(sig: Int) -> Result<(), Text>
child.kill() -> Result<(), Text>           // SIGKILL / TerminateProcess
child.terminate() -> Result<(), Text>      // SIGTERM / TerminateProcess
child.wait_with_output() -> Result<Output, Text>
```

### 執行便利函式 {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## I/O 引擎（`core.io.engine`） {#i-o-engine-core-io-engine}

透過 `kqueue`（macOS / BSD）、`epoll`（Linux）或 IOCP（Windows）實作的平台原生非同步 I/O 多工處理，搭配低階 Socket 設定（`Socket`）與由引擎支援的非同步 Socket 操作（`AsyncSocket`）。由 `core.net.*` 與非阻塞 I/O 路由路徑於內部使用。

### `IoEngine` 與 `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // 鉗制於 [default, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 阻塞、0 非阻塞
e.is_ready(fd: Int, event: IoEvent) -> Bool         // 非消耗性就緒探測
e.take_ready(fd: Int, event: IoEvent) -> Bool       // 消耗性就緒探測
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — Socket 選項輔助函式 {#socket-socket-option-helpers}

單位命名空間靜態方法，於檔案描述子上包裝原始 Socket 選項內建函式：

| 方法 | 簽章 | 行為 |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | 在 `fd` 上啟用非阻塞模式。 |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | 恢復 `fd` 的阻塞模式。 |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | 啟用 `SO_REUSEADDR`。 |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | 啟用 `TCP_NODELAY`（停用 Nagle 演算法）。 |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | 啟用 `SO_KEEPALIVE`。 |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | 讀取待處理的 Socket 錯誤（`SO_ERROR`）。 |

### `AsyncSocket` — 引擎支援的 Socket 操作 {#asyncsocket-engine-backed-socket-operations}

包裝共享的 `IoEngine` 控制代碼，以奈秒逾時（`-1` 無限期阻塞、`0` 非阻塞；無效控制代碼、描述子、緩衝區或負逾時回傳 `-1`，零長度讀寫則回傳 `0`）執行由就緒事件驅動的 accept、read 與 write 操作：

| 方法 | 簽章 | 行為 |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | 將 Socket 操作繫結至 `engine`。 |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | 在 `listen_fd` 上等待連入連線；回傳已接受的 fd 或 `-1`。 |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | 等待可讀性並將最多 `len` 位元組讀入原始緩衝區位址 `buf`。 |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | 等待可寫性並從原始緩衝區位址 `buf` 寫入最多 `len` 位元組。 |

---

## 公用型別（位於 `protocols.vr`） {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // 永遠為 0 位元組；實作 Read 與 AsyncRead
type ByteRepeat is { byte: Byte };   // 永遠回傳指定的位元組；實作 Read、AsyncRead 與 byte(&self) -> Byte
type Sink is ();                     // 捨棄所有輸入的寫入器；實作 Write 與 AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` 與 `ByteRepeat` 在 `core.async.io_protocols` 中實作了 `AsyncRead`（而 `Sink` 實作了 `AsyncWrite`），因此可直接傳遞給 `read_async`、`write_async` 與 `flush_async`。`ByteRepeat.byte(&self) -> Byte` 會在不公開私有欄位的情況下讀取設定的位元組。

記憶體內的 `Cursor<T>` 在 `core.io.buffer` 中標準定義為 `public type Cursor<T> is BufferCursor<T>;`（請從 `core.io.buffer` 掛載）。

### 轉接讀取器 {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // 先完整讀取 T，再讀取 U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### 迭代器 {#iterators}

`core.io` 中的每個 I/O 迭代器——包含 `BytesIter<R>`、`LinesIter<R>`、`SplitIter<R>`、`StdinLines`、`ReadDir`、`WalkDir`、`Ancestors`、`Components` 與 `PathIter`——皆同時實作了 `Iterator` 與 `IntoIterator`，因此都能直接在 `for` 迴圈中驅動（例如 `for anc in path.ancestors() { ... }`、`for entry in fs.read_dir(&dir)? { ... }`）。

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## 已知限制 {#open-defects}

下列限制適用於整個 `core.io`：

| 區域 | 限制 |
|---|---|
| 協定方法分派 | 裸名稱遮蔽可能導致定義於 `protocols.vr` 的轉接器（`EmptyReader`、`Sink`）上的 `Read` / `Write` / `Seek` / `BufRead` 方法分派錯誤。 |
| `Path.file_name` | 結尾路徑分隔符號在字元／位元組邊界處需要妥善處理。 |
| 標準串流鎖定 | `Stdin.lock`、`Stdout.lock` 與 `Stderr.lock` 僅作為標記包裝器，不提供互斥鎖定保護。 |
| `FileType` | 僅公開四個變體（`File`、`Dir`、`Symlink`、`Unknown`），未涵蓋 POSIX 裝置／FIFO／Socket 檔案型別。 |
| `Command` / `Output` | `Command.{spawn, output, status}` 與 `run` 回傳 `Result<_, Text>` 而非 `IoResult<T>`，且 `Output.stdout`/`stderr` 回傳 `Text` 而非原始位元組（`stdout_bytes`/`stderr_bytes` 欄位保有原始位元組）。 |
| `ExitStatus`（Windows） | 直接儲存原始的 Windows 程序結束碼（`is_exited()` 永遠為 `true`；`is_signaled()` 永遠為 `false`，`signal()` 為 `0`）。 |
| `IoEngine` | 跨平台非同步 I/O 多工處理（`io_uring` / `kqueue` / IOCP）仍屬部分支援。 |

:::caution{title="Windows 的 File I/O 執行期涵蓋範圍"}

`core/io/file.vr` 已透過 `core.sys.windows.kernel32` 與 `core.sys.common` 繫結了 Windows 檔案操作（`windows_open_file`、`windows_close_file`、`read_descriptor`、`write_descriptor`、`windows_seek_file`、`windows_duplicate_file`、`file_size`、`full_fsync` 與 `truncate`），而 `core/io/fs.vr` 亦已繫結 Windows 的目錄、中繼資料、刪除、重新命名、硬連結、正規化、目前目錄以及 `ReadDir` 操作。然而，`File` 與 `fs` 的即時端對端執行期一致性測試目前僅於 **Linux 與 macOS** 上執行；Windows 執行期執行在 CI 執行器上仍屬未驗證狀態。

:::

---

## 交互參考 {#cross-references}

- **[net](/zh-tw/docs/stdlib/net)** — TCP/UDP Socket 實作了 `Read` / `Write` / `AsyncRead` / `AsyncWrite`。
- **[async](/zh-tw/docs/stdlib/async)** — 驅動非同步 I/O 的執行器。
- **[text](/zh-tw/docs/stdlib/text)** — 剖析／格式化從檔案讀取的文字。
- **[sys](/zh-tw/docs/stdlib/sys)** — `fs.*` 底層所仰賴的 V-LLSI 系統呼叫。
