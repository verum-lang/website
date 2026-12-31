---
sidebar_position: 1
title: io
description: "文件、路径、标准流、进程、Read/Write 协议与缓冲 I/O。"
status: partial
status_detail: "解释器一致性测试覆盖了 I/O 各子模块中的纯数据与构造路径。Reader、Writer、Cursor 和 File 的读/写/定位操作仍受限于基于 mount 作用域感知的方法分发。实时 I/O 与进程执行需要单独的测试夹具覆盖。"
status_defects:
  - area: "io.protocols"
    summary: "默认 Read/Write 适配器分发与 Cursor 别名回归测试在解释器下已通过；Tier-1 原生对等性尚待完整验证"
  - area: "io.file"
    summary: "Windows File 系统调用在源码层面已绑定 kernel32/common 包装器；Windows 运行器上的原生运行时执行尚未经过验证"
  - area: "io.fs"
    summary: "FileType 暴露 4 个变体（File、Dir、Symlink、Unknown），而非全部 POSIX 特殊文件类型"
  - area: "io.process"
    summary: "Command.{spawn,output,status} 返回 Result<_, Text> 而非 IoResult<T>；Output.stdout 返回 Text 而非原始字节"
  - area: "io.engine"
    summary: "通过 IoEngine.poll 进行的异步 I/O 轮询在各平台上仍为部分支持"
locale: "zh"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/zh/docs/stdlib/io"
---

# `core.io` — 文件、路径、流、进程 {#core-io-files-paths-streams-processes}

文件 I/O、路径操作、标准流、子进程、缓冲流以及 `Read`/`Write`/`Seek`/`BufRead` 协议家族。`core.io` 位于 **Ring 2（`data`）**；异步 I/O 协议（`AsyncRead`、`AsyncWrite`、`AsyncBufRead`）位于 [`core.async.io_protocols`](/zh/docs/stdlib/async)（Ring 3）。

### 预导入（`core.io.prelude`） {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` 重导出以下条目：

- **错误：** `IoError`、`IoResult`
- **同步协议：** `Read`、`Write`、`BufRead`（`AsyncRead` 与 `AsyncWrite` 位于 `core.async.io_protocols`，不在 `core.io.prelude` 中）
- **类型：** `File`、`BufReader`、`BufWriter`、`Path`、`PathBuf`
- **函数：** `print`、`println`、`eprint`、`eprintln`、`read_to_string`、`read_line`、`exists`、`is_file`、`is_dir`，以及（在 Linux、macOS 和 Windows 上）`read_dir`

在 `core.io` 伞状模块层面，`core.io.copy` 是来自 `core.io.buffer` 的流复制辅助函数（文件到文件的复制请使用 `core.io.fs.copy`），而 `Cursor<T>` 挂载自 `core.io.buffer`。

## 选择 I/O 抽象 {#choosing-an-io-abstraction}

| 需求 | 使用 | 主要接口 |
| --- | --- | --- |
| 通用字节或行流及结构化 I/O 错误分类 | `core.io.protocols` | `Read`、`Write`、`Seek`、`BufRead`、`StreamError`、`IoErrorKind`、`SeekFrom`、`IoResult<T>` |
| 使用显式标志打开、创建、读取或写入操作系统文件 | `core.io.file` | `File`、`OpenOptions`、`read_to_string`、`write`、`write_bytes`、`O_*` |
| 降低系统调用开销或在内存字节缓冲区内定位（seek） | `core.io.buffer` | `BufReader<R>`、`BufWriter<W>`、`LineWriter<W>`、`BufferCursor<T>`（`Cursor<T>`）、`copy` |
| 操作路径、遍历目录以及检查权限与元数据 | `core.io.path`、`core.io.fs` | `Path`、`PathBuf`、`read_dir`、`walk_dir`、`metadata`、`Permissions`、`FileType` |
| 标准控制台流或派生外部操作系统子进程 | `core.io.stdio`、`core.io.process` | `stdin`/`stdout`/`stderr`、`print`/`println`、`Command`、`Child`、`Stdio`、`ExitStatus`、`Output` |
| 非阻塞异步流或平台事件多路复用（kqueue / epoll / IOCP） | [`core.async.io_protocols`](/zh/docs/stdlib/async)、`core.io.engine` | `AsyncRead`、`AsyncWrite`、`AsyncBufRead`、`IoEngine`、`IoEvent` |

## 快速开始 {#quick-start}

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

## 常见 I/O 配方 {#common-io-recipes}

| 任务 | API | 所属模块 |
|---|---|---|
| 读取或写入整个文件 | `read_to_string`、`write`、`File.options()` | `core.io.file` / `core.io.prelude` |
| 为频繁的小规模读写提供缓冲 | `BufReader<R>`、`BufWriter<W>`、`LineWriter<W>` | `core.io.buffer` |
| 支持定位（seek）的内存字节缓冲区 | `BufferCursor<T>`（别名 `Cursor<T>`） | `core.io.buffer` |
| 构造与检查文件系统路径 | `Path`、`PathBuf`、`.push()`、`.file_name()`、`.extension()` | `core.io.path` |
| 遍历目录并检查元数据 | `read_dir`、`walk_dir`、`metadata`、`exists` | `core.io.fs` |
| 派生子进程 | `Command`、`Stdio`、`ExitStatus`、`Output` | `core.io.process` |
| 非阻塞异步流 I/O | `AsyncRead`、`AsyncWrite`、`AsyncBufRead` | `core.async.io_protocols` |

## 子模块状态 {#submodule-status}

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `protocols.vr` | **部分实现（partial）** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) —— 已覆盖 `IoErrorKind`（20 个变体）、`StreamError`、`SeekFrom`、POSIX `errno` 映射与 `IoResult`；部分协议方法分发仍受裸名称遮蔽限制。 |
| `buffer.vr` | **部分实现（partial）** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) —— 缓冲区容量常量（`DEFAULT_BUF_CAPACITY=8192`、`MIN_BUF_CAPACITY=64`）以及 `FdReader`、`BufferCursor`（`Cursor<T>`）、`BufReader`、`BufWriter` 的构造。 |
| `path.vr` | **部分实现（partial）** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) —— `Path` 不可变接口（`parent`、`file_name`、`file_stem`、`extension`、`starts_with`、`ends_with`、`strip_prefix`）、`Component` 变体，以及 `PathBuf` 的构造与 `push` 变更操作。 |
| `stdio.vr` | **部分实现（partial）** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) —— 工厂函数（`stdin`/`stdout`/`stderr`）、锁包装器及 `print`/`println`/`eprint`/`eprintln`；锁包装器作为标记句柄，不提供互斥保护。 |
| `file.vr` | **部分实现（partial）** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) —— `O_*` 常量、`OpenOptions` 流式构造器、`File.options` 工厂函数，以及跨 Linux/macOS/Windows 的系统调用绑定（运行时测试目前在 POSIX 主机上执行）。 |
| `fs.vr` | **部分实现（partial）** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) —— `FileType`（4 个变体）、`Permissions` 模式往返转换，以及 POSIX 与 Windows 下的目录、元数据与 `ReadDir` 操作。 |
| `process.vr` | **部分实现（partial）** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) —— `Stdio`（3 个变体）、基于 POSIX `waitpid` 编码的 `ExitStatus` 及 `Command` 流式构造器。 |
| `core.async.io_protocols` | **部分实现（partial）** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) —— 读、写与刷新 Future 的构造，以及所有权型 `WriteFuture<W>.await` 在挂起、部分进展、空缓冲区、`WriteZero` 与 I/O 错误上的轮询。 |
| `engine.vr` | **部分实现（partial）** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) —— 容量常量与 `IoEvent` 的 `Read`/`Write`/`ReadWrite` 标志定律。 |
| `mod.vr` | **部分实现（partial）** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) —— `StreamError` 的 `IoError` 别名，以及 `IoErrorKind` / `SeekFrom` / `IoResult` / `print` 通过 `core.io.*` 的可达性。 |

| 源文件 | 内容说明 |
|---|---|
| `protocols.vr` | `Read`、`Write`、`Seek`、`BufRead` 协议；`StreamError`、`IoErrorKind`（20 个变体）、`IoResult<T>`、`SeekFrom`；`EmptyReader`、`ByteRepeat`、`Sink`、`Chain`、`Take`；`BytesIter`、`LinesIter`、`SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`、`AsyncWrite`、`AsyncBufRead`；`ReadFuture<R>`、`WriteFuture<W>`、`FlushFuture<W>`；`read_async`、`write_async`、`flush_async` |
| `file.vr` | `File`、`OpenOptions`、`AsyncFile`、`AsyncBufReader`、`BufReader`、`BufWriter`；`O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`；`read`、`read_to_string`、`write`、`write_bytes`、`read_async`、`read_to_string_async`、`write_async`、`write_bytes_async` |
| `stdio.vr` | `Stdin`、`Stdout`、`Stderr`（及各自的锁）；`print`/`println`/`eprint`/`eprintln`；`read_line`、`read_int`、`read_float` |
| `path.vr` | `Path`、`PathBuf`、`Component`（5 个变体：Prefix、RootDir、CurDir、ParentDir、Normal）；`MAIN_SEPARATOR`；`normalize`、`join`、`file_name`、`file_stem`、`extension`、`parent` |
| `fs.vr` | `Metadata`、`FileType`（4 个变体：File、Dir、Symlink、Unknown）、`DirEntry`、`ReadDir`、`WalkDir`、`Permissions`；文件系统操作（metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir） |
| `buffer.vr` | `BufReader<R>`、`BufWriter<W>`、`LineWriter<W>`、`BufferCursor<T>`（别名 `Cursor<T>`）、`FdReader`；`IntoInnerError<W>`；`copy`、`read_all`；`DEFAULT_BUF_CAPACITY=8192`、`MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`、`Child`、`ExitStatus`、`Output`、`Stdio`（3 个变体：Inherit、Piped、Null）；`run` |
| `engine.vr` | `IoEngine`、`IoEvent`、`Socket`、`AsyncSocket`；`IO_ENGINE_DEFAULT_CAPACITY=256`、`IO_ENGINE_MAX_CAPACITY=65536`、`IO_ENGINE_MAX_POLL_EVENTS=4096`；各平台多路复用器（kqueue / epoll / IOCP） |

---

## 错误类型 {#error-types}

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
    | Other;             // 兜底分类（携带可选的 message 字段）

type IoResult<T> is Result<T, StreamError>;

// 公开别名：IoError == StreamError。两个名称接受相同的值。
type IoError is StreamError;
```

### 构造函数 {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // 固定 POSIX 稳定错误码
StreamError.from_errno(errno: Int) -> StreamError            // from_raw_os_error 的别名
StreamError.from_os(err: OSError) -> StreamError             // 来自平台 OS 错误
```

### 访问器 {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### POSIX 稳定 errno 表 {#posix-stable-errno-table}

以下错误码在所有平台上均映射为相同的 `IoErrorKind`：

| errno | 错误码 | 类型 |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

此表之外的错误码通过 `io_error_kind_from_os_code` 分发，该函数按平台通过 `@cfg` 门控——Linux 与 macOS 在数值上存在冲突的重叠（例如 Linux 的 `EAGAIN=11` 与 macOS 的 `EDEADLK=11` 冲突），因此单一共享表会静默导致错误分类。完整的逐平台分发器请参见 [`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213)。

---

## Read / Write / Seek / BufRead 协议 {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // 默认实现
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // 默认实现；自动重试 EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // 默认实现
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

链式读取器（chained reader）拥有两个输入读取器的所有权。向空目标缓冲区读取时会直接返回 0，而不会调用任何一个读取器。如果第一个读取器返回错误，下一次非空读取会重试它。一旦该读取器针对非空目标返回 0，后续所有数据都将来自第二个读取器。

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // 默认实现；自动重试 EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // 默认实现
}
```

写入器可以在 `write` 或 `flush` 期间更新自身状态。对写入器的借用在方法返回时结束。带有缓冲区的实现会在调用后自行持有其所需的字节。

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // 默认实现
    fn rewind(&mut self) -> IoResult<()>;                             // 默认实现
    fn stream_len(&mut self) -> IoResult<Int>;                        // 默认实现
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // 默认实现
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` 将字节追加到传入的列表中，并包含首个匹配的分隔符。它返回所追加的字节数。分隔符之后的任何字节仍保留以供下次读取。到达输入末尾且未追加任何字节时返回 0。

### 异步变体 {#async-variants}

```verum
// core/async/io_protocols.vr —— 这些协议是基于轮询（POLL）的。它们是
// 需要你去实现（IMPLEMENT）的协议，其中的方法都不是 `async fn`。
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

使用 `read_async(reader, input)`、`write_async(writer, bytes)` 和 `flush_async(writer)` 创建 Future。等待 `write_async(writer, bytes)` 会返回写入的总字节数或写入器的 I/O 错误。

每次调用 `poll_write` 都会向写入器提供包含未写入字节的所有权列表。写入器可以保留该列表。当它返回 `Poll.Pending` 时，表示零进展，下一次轮询会重试同一窗口。当写入器报告一个正的部分计数时，Future 会唤醒任务，并在下一次轮询时发送剩余的后缀。空输入直接以 0 完成。对于非空输入，返回 0 计数会产生 `WriteZero`；返回负数或大于所提供窗口的计数会产生 `InvalidData`。

等待所有权型 `WriteFuture<W>`（例如 `WriteFuture<TcpStream>.await`）在使用内嵌标准库归档编译时，会跨泛型和重命名类型别名直接解析其 `IoResult<Int>` 输出。未拥有写入器和缓冲区、而是借用局部流或缓冲区的 Future 会被借用检查（`E312`）拒绝。

:::caution{title="这些便利名称位于具体类型上，而非协议上"}

`AsyncRead`、`AsyncWrite` 与 `AsyncBufRead` 是基于轮询的协议；`read_to_end_async`、`write_all_async`、`shutdown_async`、`read_line_async`、`lines_async` 与 `AsyncLines` 并不存在于这些协议上。异步便利方法定义在具体类型上：

| 操作 | 方法 | 所属类型 |
|---|---|---|
| 异步读取下一行 | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| 异步读取剩余字节 | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| 异步写入全部字节 | `write_all(&[Byte])` | `AsyncFile` |
| 异步读取剩余 UTF-8 文本 | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` 返回 `Maybe<Text>` 并以 `Maybe.None` 表示 EOF，而不是以返回字节数 `0` 表示 EOF。如需异步逐行迭代，请显式编写循环。

`AsyncFile` 与 `BufReader<FdReader>.next_line_async` 在轮询线程上执行同步文件 I/O（“sync-under-async”）。

:::

`AsyncFile` 在轮询线程上封装了同步 `File` 操作；通过 `core.io.engine.IoEngine.poll` 进行直接的 `io_uring` / `kqueue` / IOCP 就绪路由仍为部分实现。

---

## 文件操作 {#file-operations}

### 打开文件 {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // 只读
File.create(path: &Text) -> IoResult<File>          // 截断/创建并写入
File.create_new(path: &Text) -> IoResult<File>      // 若已存在则失败

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // 若已存在则失败
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### 文件方法 {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// 实现 Read、Write、Seek、Drop、Clone
```

### 便利辅助函数（文件级） {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

顶层 `core.io` 伞状模块将 `file.read` 重导出为 `read_file`，将 `file.write` 重导出为 `write_file`，从而避免裸函数名遮蔽 `Read.read` 或 `Write.write` 协议方法。

`core.io.file.read_async(&path).await` 返回完整的字节序列，对于空文件则返回空列表。打开不存在的文件会产生 `kind` 为 `IoErrorKind.NotFound` 的 I/O 错误。

`AsyncFile` 拥有其文件描述符。离开作用域时会自动关闭它。`get_ref()` 和 `get_mut()` 借用底层的 `File`。`into_inner()` 消费该包装器并将已打开的描述符转移给返回的 `File`。

### 打开标志常量（POSIX 稳定） {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

各修饰位（CREAT/EXCL/TRUNC/APPEND）均为单一置位比特且两两互斥——已由 `core-tests/io/file/property_test.vr` 中的 `law_modifier_flags_pairwise_disjoint` 验证。

---

## 缓冲 I/O {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // 默认容量 8192
BufReader.with_capacity(capacity: Int, R)           // 下限钳制为 MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // 默认容量 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // 已缓冲字节数
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // 遇到 '\n' 时刷新

// 辅助函数
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` 会持续读取直至 EOF，并在读取下一块之前完成每次写入。它返回已复制的字节数。`read_all` 按源字节顺序返回全部字节。两个辅助函数都会重试被中断的读取，且默认的 `write_all` 会重试被中断的写入。如果读取器或写入器报告负数计数或大于所提供切片长度的字节数，则会引发 `InvalidData`。在仍有字节剩余时写入返回 0 会引发 `WriteZero`。

发生部分写入后紧接着出错时，`BufWriter` 会保留未写入的后缀。重试 `flush()` 将从其第一个字节继续。如果 `into_inner()` 返回 `IntoInnerError`，调用其 `into_inner()` 方法可取回带缓冲的写入器。

`LineWriter.write()` 返回它所接受的输入字节数。如果在接受了一行的一部分之后刷新失败，下一次写入、显式刷新或 `into_inner()` 将报告该错误。请从所报告的字节计数处重试。

### 游标 {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` 是 `core.io.buffer` 中 `BufferCursor<T>` 的规范别名。
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// 对于 Cursor<List<Byte>>：实现了 Read + Write + Seek + BufRead。
```

对于拥有所有权的字节列表或借用的字节切片，在末尾或超出末尾的位置读取会返回 0，并保持游标位置和目标缓冲区字节不变。负的读取位置会返回 `InvalidInput`。对于拥有所有权的列表，`fill_buf()` 在 EOF 时返回空切片，而 `consume(n)` 最多向前推进当前可用字节数。

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // 由调用方关闭
FdReader.from_owned_fd(fd: Int) -> FdReader         // 析构时关闭
r.raw_fd() -> Int

// 实现 Read。桥接到运行时的 verum_fd_read_chunk，
// 其内部遵循 EINTR 重试规则。
```

### 惯用行处理 {#idiomatic-line-processing-post-io-1}

> **已知限制 —— 仅限解释器：** 在 AOT 编译下，`BufReader.read_until` 在处理第一行时会发生故障，因为其内部的 `available.iter().enumerate()` 循环在经过泛型适配器时会丢失内层迭代器的引用约定。因此通过 `BufReader.lines()` 进行的按行读取仅限解释器可用；`read_to_string` 和 `write` 在两个执行层均可正常工作。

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

## 标准流 {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// 加锁（标记包装器 —— 不提供互斥保护）：
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### 打印函数（自由函数，无 IoResult） {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### 读取辅助函数 {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // 已去除末尾换行符
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path 与 PathBuf {#path-and-pathbuf}

`Path` 是持有 `Text` 的不可变 Verum 值；`PathBuf` 是其可变对应类型。两者均为合法 UTF-8。

### 构造 {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### 检查 {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix：以 / 开头；Windows：盘符或 UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // is_absolute() 的别名

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // 去除扩展名后的 file_name
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // 按路径组件逐段比较
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // 访问文件系统
p.is_file() -> Bool / p.is_dir() -> Bool           // 检查符号链接请使用 fs.is_symlink(&p)
```

### 修改（PathBuf） {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // 使用分隔符追加
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // 若已在根目录则返回 false
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Windows 盘符（如 "C:"）或 UNC
    | RootDir                   // 前导 "/" 或 "\\"
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Prefix/Normal 返回 Some，其余返回 None
c.to_text() -> Text             // RootDir → "/"，CurDir → "."，依此类推
```

`PathBuf.as_path()` 返回拥有所有权的 `Path`。调用方在缓冲区离开作用域后仍可保留该值。修改缓冲区不会影响已返回的路径文本。

### 规范化 {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // 词法级的 "." / ".." 消解，不访问文件系统
fs.canonicalize(&path) -> IoResult<PathBuf>   // 解析符号链接（访问磁盘）
```

词法级规范化保留每个普通路径组件的 UTF-8 字节。它会移除 `.`，并将每个 `..` 与前一个组件抵消。绝对路径会在根部停止回退。相对路径保留前导的 `..` 组件，若结果为空则变为 `.`。在 Unix 上，反斜杠是普通文件名字符。Windows 路径使用盘符或 UNC 前缀，并在组件之间同时接受两种分隔符。

### 常量 {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## 文件系统操作 {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // 跟随符号链接
fs.symlink_metadata(&path) -> IoResult<Metadata>     // 不跟随符号链接
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // 类似于 mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // 目录必须为空
fs.remove_dir_all(&path) -> IoResult<()>            // 递归删除
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // 返回已复制的字节数
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // DirEntry 迭代器
fs.walk_dir(&path) -> IoResult<WalkDir>             // 递归遍历

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

在 Linux、macOS 和 Windows 上可从 `core.io.fs`、`core.io` 或 `core.io.prelude` 导入 `read_dir`。在 FreeBSD 上该迭代器不可用。Windows 实现使用宽字符路径并拒绝格式错误的 UTF-16 名称。目录遍历与链接解析在 Windows 上缺少端到端验证。

悬空符号链接拥有自身的元数据。对其调用 `symlink_metadata` 会返回 `is_symlink()` 为真的值。调用 `metadata` 则会因查找其缺失的目标而返回错误。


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

| 方法 | 返回值 |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **说明：** 4 个变体的 `FileType` 将 POSIX 的 8 种类型进行了合并
> （块设备 / 字符设备 / FIFO / 套接字均归入 Unknown）。需要完整类型集合的
> 消费方必须通过底层 stat 接口检查平台的文件模式位。POSIX `S_IS*` 测试
> 描述的是位分类逻辑；它们本身并不要求链接 libc。

### `Permissions`（Unix） {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // 按位掩码屏蔽至 PERM_MASK (0o7777)
p.readonly() -> Bool                     // 所有者写权限位 (S_IWUSR) 未设置
p.set_readonly(readonly: Bool)
```

> **说明：** 定义于 `@cfg(unix)` 下；不提供 Windows 等价实现。

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

递归目录遍历，产出 `IoResult<DirEntry>`。

---

## 进程 {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // 正常退出且退出码为 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 若非信号终止则为 0
es.code() -> Int                 // WEXITSTATUS，仅在 is_exited() 为真时有意义

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // 流式构造器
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

> **已知限制：** `Command` 方法与 `run` 返回 `Result<_, Text>` 而非 `IoResult<_>`，
> 这会丢失 `core.io` 其余部分所保留的结构化 `IoErrorKind` 值。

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

### 便捷运行函数 {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## I/O 引擎（`core.io.engine`） {#i-o-engine-core-io-engine}

通过 `kqueue`（macOS/BSD）、`epoll`（Linux）或 IOCP（Windows）实现平台原生异步 I/O 多路复用，并配套底层套接字配置（`Socket`）与引擎驱动的异步套接字操作（`AsyncSocket`）。供 `core.net.*` 以及非阻塞 I/O 路由路径在内部使用。

### `IoEngine` 与 `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // 钳位至 [default, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns：-1 阻塞，0 非阻塞
e.is_ready(fd: Int, event: IoEvent) -> Bool         // 非消费型就绪探测
e.take_ready(fd: Int, event: IoEvent) -> Bool       // 消费型就绪探测
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — 套接字选项辅助方法 {#socket-socket-option-helpers}

对文件描述符上的原始套接字选项内建函数进行封装的单元命名空间静态方法：

| 方法 | 签名 | 行为 |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | 在 `fd` 上启用非阻塞模式。 |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | 恢复 `fd` 的阻塞模式。 |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | 启用 `SO_REUSEADDR`。 |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | 启用 `TCP_NODELAY`（禁用 Nagle 算法）。 |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | 启用 `SO_KEEPALIVE`。 |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | 读取待处理的套接字错误（`SO_ERROR`）。 |

### `AsyncSocket` — 引擎驱动的套接字操作 {#asyncsocket-engine-backed-socket-operations}

包装共享的 `IoEngine` 句柄，以带纳秒超时（`-1` 无限阻塞，`0` 非阻塞；无效句柄、描述符、缓冲区或负超时返回 `-1`，零长度读写返回 `0`）的方式执行就绪驱动的 accept、read 与 write 操作：

| 方法 | 签名 | 行为 |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | 将套接字操作绑定到 `engine`。 |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | 在 `listen_fd` 上等待传入连接；返回已接受的 fd 或 `-1`。 |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | 等待可读并将至多 `len` 字节读入原始缓冲区地址 `buf`。 |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | 等待可写并将至多 `len` 字节从原始缓冲区地址 `buf` 写出。 |

---

## 工具类型（位于 `protocols.vr`） {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // 始终返回 0 字节；实现 Read 与 AsyncRead
type ByteRepeat is { byte: Byte };   // 无限返回指定字节；实现 Read、AsyncRead 与 byte(&self) -> Byte
type Sink is ();                     // 丢弃所有输入的写入器；实现 Write 与 AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` 与 `ByteRepeat` 在 `core.async.io_protocols` 中实现了 `AsyncRead`（且 `Sink` 实现了 `AsyncWrite`），因此可以直接传递给 `read_async`、`write_async` 与 `flush_async`。`ByteRepeat.byte(&self) -> Byte` 可在不暴露私有字段的情况下读取所配置的字节。

内存中的 `Cursor<T>` 在 `core.io.buffer` 中规范定义为
`public type Cursor<T> is BufferCursor<T>;`（从 `core.io.buffer` 导入）。

### 适配器读取器 {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // 先完整读取 T，再读取 U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### 迭代器 {#iterators}

`core.io` 中的每个 I/O 迭代器——`BytesIter<R>`、`LinesIter<R>`、`SplitIter<R>`、`StdinLines`、`ReadDir`、`WalkDir`、`Ancestors`、`Components` 和 `PathIter`——均同时实现了 `Iterator` 和 `IntoIterator`，因此都可以直接在 `for` 循环中驱动（`for anc in path.ancestors() { ... }`、`for entry in fs.read_dir(&dir)? { ... }`）。

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## 已知限制 {#open-defects}

`core.io` 存在以下限制：

| 领域 | 限制 |
|---|---|
| 协议方法分发 | 裸名称遮蔽可能导致 `protocols.vr` 中定义的适配器（`EmptyReader`、`Sink`）上的 `Read`/`Write`/`Seek`/`BufRead` 方法分发错误。 |
| `Path.file_name` | 路径末尾分隔符需要在字符与字节边界处谨慎处理。 |
| 标准流锁 | `Stdin.lock`、`Stdout.lock` 和 `Stderr.lock` 作为不提供互斥保护的标记包装器工作。 |
| `FileType` | 暴露四个变体（`File`、`Dir`、`Symlink`、`Unknown`），不包含 POSIX 设备、FIFO 或套接字等特殊文件类型。 |
| `Command` / `Output` | `Command.{spawn, output, status}` 与 `run` 返回 `Result<_, Text>` 而非 `IoResult<T>`，`Output.stdout`/`stderr` 返回 `Text` 而非原始字节（`stdout_bytes`/`stderr_bytes` 字段保存原始字节）。 |
| `ExitStatus`（Windows） | 直接存储原始 Windows 进程退出码（`is_exited()` 恒为 `true`；`is_signaled()` 恒为 `false`，`signal()` 为 `0`）。 |
| `IoEngine` | 跨平台异步 I/O 多路复用（`io_uring` / `kqueue` / IOCP）仍为部分支持。 |

:::caution{title="Windows 平台 File I/O 运行时覆盖情况"}

`core/io/file.vr` 已通过 `core.sys.windows.kernel32` 和 `core.sys.common`
绑定了 Windows 文件操作（`windows_open_file`、`windows_close_file`、
`read_descriptor`、`write_descriptor`、`windows_seek_file`、
`windows_duplicate_file`、`file_size`、`full_fsync` 与 `truncate`），
且 `core/io/fs.vr` 已绑定 Windows 下的目录、元数据、删除、重命名、
硬链接、规范化、当前目录与 `ReadDir` 操作。然而，`File` 与 `fs` 的
端到端实时运行时一致性测试目前仅在 **Linux 与 macOS** 上执行；
Windows 运行时执行在 CI 运行器上尚未经过验证。

:::

---

## 交叉引用 {#cross-references}

- **[net](/zh/docs/stdlib/net)** —— TCP/UDP 套接字实现了 `Read`/`Write`/`AsyncRead`/`AsyncWrite`。
- **[async](/zh/docs/stdlib/async)** —— 驱动异步 I/O 的执行器。
- **[text](/zh/docs/stdlib/text)** —— 解析与格式化从文件读取的文本。
- **[sys](/zh/docs/stdlib/sys)** —— `fs.*` 底层所依赖的 V-LLSI 系统调用。
