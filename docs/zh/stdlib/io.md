---
sidebar_position: 1
title: io
description: "文件、路径、标准流、进程、Read/Write 协议与缓冲 I/O。"
status: partial
status_detail: "解释器一致性测试覆盖了 I/O 各子模块中的纯数据与构造路径。Reader、Writer、Cursor 和 File 的读/写/定位操作仍受限于基于 mount 作用域感知的方法分发。实时 I/O 与进程执行需要单独的测试夹具覆盖。"
status_defects:
  - area: "io.protocols"
    summary: "Sink.write / EmptyReader.read / Cursor.read 错误地分发到 sys_read/sys_write（裸名称遮蔽）"
  - area: "io.protocols"
    summary: "Cursor<T> 被定义了两次（protocols.vr 与 buffer.vr 别名冲突）"
  - area: "io.protocols"
    summary: "在 IoResult<T> 上使用 `?` 运算符通过 Err 传播时会丢失 StreamError.kind"
  - area: "io.path"
    summary: "PathBuf.push 经由嵌套结构体字段出现 Text 相等性漂移（长度已做局部修复；eq 漂移仍存在）"
  - area: "io.file"
    summary: "实时 I/O 需要临时目录 / 测试夹具"
  - area: "io.fs"
    summary: "FileType 仅有 4 个变体（POSIX 为 8 个）—— 未暴露块设备/字符设备/FIFO/套接字"
  - area: "io.process"
    summary: "Command.{spawn,output,status} 返回 Result<_,Text> 而非 IoResult<T>；Output.stdout 返回 Text 而非字节"
  - area: "io.engine"
    summary: "IoEngine.new/destroy 需要沙箱测试夹具；通过 engine.poll 实现的真正异步 I/O 仍在计划中"
locale: "zh"
canonicalId: "stdlib/io"
canonicalSha256: "c802c2d838714fc3"
slug: "/zh/docs/stdlib/io"
---

# `core.io` — 文件、路径、流、进程 {#core-io-files-paths-streams-processes}

文件 I/O、路径操作、标准流、进程，以及 `Read`/`Write`/`Seek`/`BufRead` 协议家族。同时提供同步与异步变体。

## 子模块状态 {#submodule-status}

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `protocols.vr` | **部分实现（partial）** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) —— 60 余项测试固定了 IoErrorKind（20 个变体）、StreamError、SeekFrom、POSIX 稳定 errno 表与 IoResult。因 Reader/Writer/Cursor 方法分发问题，有 11 项标记为 @ignore（#io-1）。 |
| `buffer.vr` | **部分实现（partial）** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) —— 常量（DEFAULT_BUF_CAPACITY=8192、MIN_BUF_CAPACITY=64）以及 FdReader、BufferCursor、BufReader、BufWriter 的构造。因方法接口问题，有 7 项标记为 @ignore（#io-1）。 |
| `path.vr` | **部分实现（partial）** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) —— 40 余项测试固定了 Path 不可变接口（parent、file_name、file_stem、extension、starts_with、ends_with、strip_prefix）、Component（5 个变体）以及 PathBuf 构造。PathBuf 可变接口（push/pop/set_extension）部分受阻于 #io-4。 |
| `stdio.vr` | **部分实现（partial）** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) —— 工厂函数（stdin/stdout/stderr）、锁构造、print/println/eprint/eprintln（实时执行，无 panic）。读/写方法受阻于 #io-1。 |
| `file.vr` | **部分实现（partial）** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) —— O_* 常量（POSIX 稳定值）、OpenOptions 流式构造器、File.options 工厂函数。文件 I/O 受阻于 #io-1 + #io-8（临时目录测试夹具）。 |
| `fs.vr` | **部分实现（partial）** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) —— FileType（4 个变体）+ 谓词、Permissions 模式往返转换。实时文件系统操作受阻于 #io-1 + #io-8。 |
| `process.vr` | **部分实现（partial）** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) —— Stdio（3 个变体）、基于 POSIX waitpid 编码的 ExitStatus、Command 流式构造器。实时进程启动受阻于 #io-1 + #io-8。 |
| `async_protocols.vr` | **部分实现（partial）** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) —— 读、写与刷新 Future 的构造。写轮询测试覆盖了挂起、部分进展、完成以及 I/O 错误。 |
| `engine.vr` | **部分实现（partial）** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) —— 容量常量与 IoEvent 的 Read/Write/ReadWrite 标志定律。引擎生命周期受阻于 #io-16（沙箱测试夹具）。 |
| `mod.vr` | **部分实现（partial）** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) —— 已验证 IoError = StreamError 别名；以及 IoErrorKind / SeekFrom / IoResult / print 函数通过 `core.io.*` 的可达性。 |

| 源文件 | 内容说明 |
|---|---|
| `protocols.vr` | `Read`、`Write`、`Seek`、`BufRead` 协议；`StreamError`、`IoErrorKind`（20 个变体）、`IoResult<T>`、`SeekFrom`；`EmptyReader`、`ByteRepeat`、`Sink`、`Cursor<T>`、`Chain`、`Take`；`BytesIter`、`LinesIter`、`SplitIter` |
| `async_protocols.vr` | `AsyncRead`、`AsyncWrite`、`AsyncBufRead`；`ReadFuture<R>`、`WriteFuture<W>`、`FlushFuture<W>`；`read_async`、`write_async`、`flush_async` |
| `file.vr` | `File`、`OpenOptions`、`BufReader`、`BufWriter`；`O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`；`read`、`read_to_string`、`write`、`write_bytes` |
| `stdio.vr` | `Stdin`、`Stdout`、`Stderr`（及各自的锁）；`print`/`println`/`eprint`/`eprintln`；`read_line`、`read_int`、`read_float` |
| `path.vr` | `Path`、`PathBuf`、`Component`（5 个变体：Prefix、RootDir、CurDir、ParentDir、Normal）；`MAIN_SEPARATOR`；`normalize`、`join`、`file_name`、`file_stem`、`extension`、`parent` |
| `fs.vr` | `Metadata`、`FileType`（4 个变体：File、Dir、Symlink、Unknown）、`DirEntry`、`ReadDir`、`WalkDir`、`Permissions`；文件系统操作（metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir） |
| `buffer.vr` | `BufReader<R>`、`BufWriter<W>`、`LineWriter<W>`、`BufferCursor<T>`（别名 `Cursor<T>`）、`FdReader`；`IntoInnerError<W>`；`copy`、`read_all`；`DEFAULT_BUF_CAPACITY=8192`、`MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`、`Child`、`ExitStatus`、`Output`、`Stdio`（3 个变体：Inherit、Piped、Null）；`run` |
| `engine.vr` | `IoEngine`、`IoEvent`；`IO_ENGINE_DEFAULT_CAPACITY=256`、`IO_ENGINE_MAX_CAPACITY=65536`、`IO_ENGINE_MAX_POLL_EVENTS=4096`；各平台多路复用器（kqueue / epoll / IOCP） |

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

:::caution{title="这些便利名称位于具体类型上，而非协议上"}

`read_to_end_async`、`write_all_async`、`shutdown_async`、`read_line_async` 和 `lines_async` 在 `core/` 中并不存在，而本节过去曾将这五个方法全部列为协议方法。另外还有三个页面是照此编写的，因此如果你曾从本站复制过 `reader.read_line_async(&mut line).await`，它正是源自这里。

相应的**能力**确实存在——只是名称不同，且定义在具体类型上：

| 你想调用的 | 实际应调用的 | 所属类型 |
|---|---|---|
| `read_line_async` | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader` |
| `read_to_end_async` | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| `write_all_async` | `write_all(...)` | `AsyncFile` |
| `read_to_string` | `read_to_string(&mut Text)` | `AsyncFile` |

请注意第一行的**返回类型形态**变化：`next_line_async` 返回 `Maybe<Text>` —— `Maybe.None` 表示 EOF —— 而虚构的 `read_line_async` 返回字节数且 `0` 表示 EOF。按名称一一对照翻译的代码将会陷入死循环。

`lines_async` 与 `AsyncLines` 类型没有对应实现：请手动编写循环。此外，`AsyncFile` 的异步方法目前实质上仍是“异步外壳下的同步调用”（`next_line_async` 字面意义上就是 `self.next_line()`），这与下文所述的注意事项相同。

:::

当前的异步 I/O 实现是在工作线程上运行同步 I/O（“sync-under-async”）—— 通过 `core.io.engine.IoEngine.poll` 进行真正的 `io_uring` / `kqueue` / IOCP 路由仍在路线图中（任务 #io-15）。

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

// 实现 Read、Write、Seek、AsyncRead、AsyncWrite
```

### 便利辅助函数（文件级） {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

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

各修饰位（CREAT/EXCL/TRUNC/APPEND）均为单一置位比特且两两互斥——已由 `core-tests/io/file/property_test.vr::law_modifier_flags_pairwise_disjoint` 验证。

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
bw.buffer_len() -> Int                              // 当前已缓冲字节数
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
// `Cursor<T>` 是 `BufferCursor<T>` 的别名（参见未解决缺陷 §1 —— 与 protocols.vr 中的 Cursor 别名冲突）。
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

### 惯用行处理（#io-1 之后） {#idiomatic-line-processing-post-io-1}

> **未解决缺陷 —— 此模式在 AOT 下会崩溃。** 已在
> `docs/by-example/19-file-io` 上验证：解释器能够打印每一行，
> 而 AOT 二进制程序能够正确写入和读取文件，但在首次迭代时会在
> `BufReader.read_until` 内部发生段错误（fault）。出错地址**正是**
> 数据本身——以 `line one…` 开头的文件在 `0x6c`（`'l'`）处出错，以
> `Zebra…` 开头的文件在 `0x5a`（`'Z'`）处出错，两次均在同一条指令处出错——
> 也就是说循环在期望引用的地方解引用了元素**值（VALUE）**。
> 根本原因位于下一层：`read_until` 遍历了
> `available.iter().enumerate()`，而泛型迭代器适配器抹除了
> 其内部生产者所使用的引用约定。在该问题修复前，
> 按行读取仅限解释器可用；`read_to_string` 和 `write` 在两个
> 执行层均不受影响。

```verum
fn process_lines(path: &Path) -> IoResult<Int> {
    let f = File.open(path.as_str())?;
    let mut reader = BufReader.new(f);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;
        if line.starts_with("ERROR") { count = count + 1; }
    }
    Ok(count)
}
```

---

## 标准流 {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// 加锁（目前为空操作标记 —— 无实际互斥锁，参见任务 #io-7）：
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
Path.from_str(s: &str) -> Path                     // 原始字符串字面量

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &str) -> PathBuf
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
p.is_file() -> Bool / is_dir() / is_symlink()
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

> **未解决缺陷** (#io-4)：对 `PathBuf.push` 追加相对路径组件时，在
> 分隔符+后缀拼接之后会出现 Text 相等性漂移。其字节内容本身是正确的
> （`/home/user` + `docs` 长度为 15），但直接对 push 构造出的形式与
> 字面量构造出的形式调用 `Text.eq` 会失败——很可能是经由嵌套结构体
> 字段访问执行 push/push_str 链时未保持 Text 的某个不变量（短字符串内联
> 状态或哈希缓存）。长度问题已做局部修复（曾为 28 → 现为 15）；相等性
> 漂移已固定记录于
> [`core-tests/io/path/regression_test.vr §A`](https://github.com/verum-lang/verum/blob/main/core-tests/io/path/regression_test.vr)。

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

在 Linux、macOS 和 Windows 上可从 `core.io.fs`、`core.io` 或 `core.io.prelude` 导入 `read_dir`。在 FreeBSD 上该迭代器不可用。Windows 实现使用宽字符路径并拒绝格式错误的 UTF-16 名称。目录遍历与链接解析在 Windows 上仍需进一步测试。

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

| | |
|---|---|
| `ft.is_file() -> Bool` |  |
| `ft.is_dir() -> Bool` |  |
| `ft.is_symlink() -> Bool` |  |


> **说明** (#io-10)：4 个变体的 FileType 将 POSIX 的 8 种类型进行了合并
> （块设备 / 字符设备 / FIFO / 套接字均归入 Unknown）。需要完整类型集合的
> 消费方必须通过底层 stat 接口检查平台的文件模式位。POSIX `S_IS*` 测试
> 描述的是位分类逻辑；它们本身并不要求链接 libc。

### `Permissions`（Unix） {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // 按位掩码屏蔽至 PERM_MASK
p.readonly() -> Bool                     // 未设置任何写权限位
p.set_readonly(readonly: Bool)
```

> **说明** (#io-11)：尚无 Windows 等价实现。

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

type Output is { ... };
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

> **未解决缺陷** (#io-13)：`Command` 返回 `Result<_, Text>` 而非
> `IoResult<_>` —— 这丢失了 `core.io` 其余部分所保留的结构化
> `IoErrorKind` 信息。将在未来版本中迁移至 `IoResult<T>`。

### Child {#child}

```verum
child.id() -> Int
child.wait() -> Result<ExitStatus, Text>
child.write_stdin(data: &[Byte]) -> Result<Int, Text>
child.close_stdin() -> &mut Self
child.signal(sig: Int) -> Result<(), Text>
child.kill() -> Result<(), Text>           // SIGKILL
child.terminate() -> Result<(), Text>      // SIGTERM
```

### 便捷运行函数 {#run-convenience}

```verum
run(cmd: Text) -> IoResult<Output>
```

---

## I/O 引擎（异步多路复用器） {#i-o-engine-async-multiplexer}

通过 `kqueue`（macOS/BSD）、`epoll`（Linux）或 IOCP（Windows）实现平台原生异步 I/O。供 `core.net.*` 以及长期的异步 I/O 路由路径在内部使用。

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine

IoEvent.Read() -> IoEvent           // flags = 1
IoEvent.Write() -> IoEvent          // flags = 2
IoEvent.ReadWrite() -> IoEvent      // flags = 3 = Read | Write

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int
e.is_ready(fd: Int, event: IoEvent) -> Bool
e.take_ready(fd: Int, event: IoEvent) -> Bool
e.destroy()
e.is_valid() -> Bool
```

---

## 工具类型（位于 `protocols.vr`） {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // 始终返回 0 字节
type ByteRepeat is { byte: Byte };   // 无限返回指定字节
type Sink is ();                     // 丢弃所有输入的写入器
type Cursor<T> is { inner: T, pos: Int };  // 内存中的 Read/Write/Seek

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

> **未解决缺陷** (#io-2)：`Cursor<T>` 在 `buffer.vr` 中也通过别名
> `Cursor<T> = BufferCursor<T>` 被再次定义。在 mount 处采用先到先胜的
> 名称解析策略，会静默选中其中一个定义。
> 临时应对方法：直接从某个明确路径导入。

### 适配器读取器 {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // 先完整读取 T，再读取 U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### 迭代器 {#iterators}

```verum
type BytesIter<R: Read>;             // Iterator<IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator<IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator<IoResult<List<Byte>>>
```

---

## 未解决缺陷 {#open-defects}

以下缺陷类别均记录在 `core-tests/io/<sub>/audit.md` 中：

| 标签 | 标题 | 范围 |
|---|---|---|
| #io-1 | 支持 mount 作用域感知的 `lookup_function` 方法分发 | VBC 代码生成 3-5 天；阻塞 protocols.vr 中所定义类型上的 Read/Write/Seek/BufRead 方法分发 |
| #io-2 | 消除 protocols.vr 与 buffer.vr 之间 `Cursor<T>` 的重复定义 | 标准库重构，在 #io-1 之后约 0.5 天 |
| #io-4 | `PathBuf.push` 经由嵌套结构体字段导致的 Text 相等性漂移 | 已合入局部针对性修复；更深层的 VBC 代码生成工作约 2-3 天 |
| #io-5 | `Path.file_name` 末尾分隔符的字符与字节处理隐患 | 标准库 0.5 天 |
| #io-7 | 为 `Stdin.lock` / `Stdout.lock` / `Stderr.lock` 实现真正的互斥锁定 | 标准库 1-2 天 |
| #io-8 | core-tests 中的临时目录 / 测试夹具框架 | 基础设施 1 天 |
| #io-9 | Windows 打开标志映射（O_BINARY 等） | 标准库 0.5 天 |
| #io-10 | 决定 POSIX 8 种 FileType 的扩展方案 | API 设计 |
| #io-11 | Windows 平台 Permissions 实现 | 标准库 1-2 天 |
| #io-12 | `Output.stdout_bytes` / `stderr_bytes` 原始字节访问器 | 标准库 0.5 天 |
| #io-13 | 将 `Command.{spawn,output,status}` 迁移至 `IoResult<T>` | 标准库 1 天 |
| #io-14 | `ExitStatus` 中完整的 32 位 Windows 退出码 | 标准库 0.5 天 |
| #io-15 | 基于 io_uring / kqueue / IOCP 的真正异步 I/O | core.io.engine 1-2 周 |
| #io-16 | 沙箱化的 `IoEngine` 测试夹具 | 基础设施 1 天 |

:::danger{title="Windows 文件 I/O 尚未实现"}

上面表格中的两行 Windows 条目（#io-9 打开标志映射、#io-11 权限）读起来像是对一个已能运行的移植版本所做的收尾工作。事实并非如此。**目前完全不存在 Windows 文件层**，具体数字很容易核实：`core/sys/windows/kernel32.vr` 总共只声明了**三个** `public fn safe_*` 包装函数，其中仅有 `safe_close` 这一个属于文件操作。`open`、`read`、`write`、`lseek`、`fstat`、`fsync`、`ftruncate` 和 `dup` 没有任何可调用的包装函数，因此 `core/io/file.vr` 和 `core/io/fs.vr` 均无法绑定它们。`file.vr` 的 `@cfg(target_os = "windows")` mount 块仅绑定了 `safe_close`、`Stat` 和标志常量，此外别无他物。`fs.vr` 则只绑定了一个名称 `GetFileAttributesW` —— 一个没有函数体的原始外部声明 —— 且从未调用过它，所以整个 Windows 文件系统接口实际上只是一个没有任何调用方能触达的孤立函数导入。

因此，本页中所有关于文件、目录和路径实际操作的描述均仅针对 **Linux 与 macOS**。路径解析——`Path`、`PathBuf`、`Prefix`、`MAIN_SEPARATOR`——属于纯文本操作，在所有平台上都能正常工作，这也是上文出现的 Windows 拼写确实存在的原因。但打开文件并不行。

此处明确指出这一点，而不让读者从缺口表中自行推测，是因为如果有人看到 #io-9 那句“0.5 天”的估算就贸然面向 Windows 发布程序，只会在运行时才发现无法工作。

:::

---

## 交叉引用 {#cross-references}

- **[net](/zh/docs/stdlib/net)** —— TCP/UDP 套接字实现了 `Read`/`Write`/`AsyncRead`/`AsyncWrite`。
- **[async](/zh/docs/stdlib/async)** —— 驱动异步 I/O 的执行器。
- **[text](/zh/docs/stdlib/text)** —— 解析与格式化从文件读取的文本。
- **[sys](/zh/docs/stdlib/sys)** —— `fs.*` 底层所依赖的 V-LLSI 系统调用。
