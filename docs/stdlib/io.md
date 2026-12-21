---
sidebar_position: 1
title: io
description: Files, paths, stdio, processes, Read/Write protocols, buffered I/O.
status: partial
status_detail: "Interpreter conformance covers data-only and construction paths across the I/O submodules. Reader, Writer, Cursor and File read/write/seek remain limited by mount-scope-aware method dispatch. Live I/O and process execution require separate fixture coverage."
status_defects:
  - area: "io.protocols"
    summary: "Sink.write / EmptyReader.read / Cursor.read can misdispatch to sys_read/sys_write under bare-name shadowing"
  - area: "io.protocols"
    summary: "`?` operator on IoResult<T> loses StreamError.kind through Err propagation"
  - area: "io.file"
    summary: "Windows File.open/read/write wrappers are not yet implemented (core.io.fs provides Windows directory, metadata, and ReadDir wrappers)"
  - area: "io.fs"
    summary: "FileType exposes 4 variants (File, Dir, Symlink, Unknown) rather than all POSIX special file types"
  - area: "io.process"
    summary: "Command.{spawn,output,status} return Result<_, Text> instead of IoResult<T>; Output.stdout returns Text rather than raw bytes"
  - area: "io.engine"
    summary: "Async I/O polling via IoEngine.poll remains partial across platforms"
---

# `core.io` — Files, paths, streams, processes

File I/O, path manipulation, standard streams, processes, and the
`Read`/`Write`/`Seek`/`BufRead` protocol family. Both sync and async
variants are provided.

## Submodule status

| Module | Status | Conformance suite |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind` (20 variants), `StreamError`, `SeekFrom`, POSIX errno mapping, and `IoResult` are covered; some protocol method dispatches remain limited by bare-name shadowing. |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — buffer capacity constants (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) and `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader`, `BufWriter` construction. |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — `Path` immutable surface (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), `Component` variants, and `PathBuf` construction and `push` mutation. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — factory functions (`stdin`/`stdout`/`stderr`), lock wrappers, and `print`/`println`/`eprint`/`eprintln`; lock wrappers do not yet provide mutual exclusion. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — `O_*` constants, `OpenOptions` fluent builder, and `File.options` factory; Windows file open/read/write wrappers are not yet implemented. |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 variants), `Permissions` mode round-trip, and POSIX plus Windows directory/metadata/`ReadDir` operations. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 variants), `ExitStatus` over POSIX `waitpid` encoding, and `Command` fluent builder. |
| `core.async.io_protocols` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — Read, write and flush future construction, plus owned `WriteFuture<W>.await` polling across pending, partial progress, empty buffers, `WriteZero`, and I/O errors. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — capacity constants and `IoEvent` `Read`/`Write`/`ReadWrite` flag laws. |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — `IoError` alias for `StreamError` and `IoErrorKind` / `SeekFrom` / `IoResult` / `print` reachability through `core.io.*`. |

| Source File | What's in it |
|---|---|
| `protocols.vr` | `Read`, `Write`, `Seek`, `BufRead` protocols; `StreamError`, `IoErrorKind` (20 variants), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (and locks); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 variants: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 variants: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; filesystem operations (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (alias `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 variants: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; per-platform multiplexer (kqueue / epoll / IOCP) |

---

## Error types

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
    | Other;             // catch-all (carries optional message field)

type IoResult<T> is Result<T, StreamError>;

// Public alias: IoError == StreamError. Both names accept the same value.
type IoError is StreamError;
```

### Constructors

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // POSIX-stable codes pinned
StreamError.from_errno(errno: Int) -> StreamError            // alias for from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // from a platform OS error
```

### Accessors

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### POSIX-stable errno table

These codes produce identical `IoErrorKind` on every platform:

| errno | code | kind |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Codes outside this table dispatch through `io_error_kind_from_os_code`,
which is `@cfg`-gated per platform — Linux and macOS overlap in
numerically-conflicting ways (e.g. Linux EAGAIN=11 collides with macOS
EDEADLK=11), so a single shared table would silently mis-classify. See
[`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213) for the full per-platform dispatcher.

---

## Read / Write / Seek / BufRead protocols

### `Read`

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // default
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // default; retries EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // default
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

A chained reader owns both input readers. A read into an empty destination
returns zero without calling either reader. If the first reader returns an
error, the next nonempty read retries it. Once that reader returns zero for a nonempty
destination, all subsequent data comes from the second reader.

### `Write`

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // default; retries EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // default
}
```

A writer can update its own state during `write` or `flush`. The borrow of
the writer ends when the method returns. A buffering implementation owns the
bytes it needs after the call.

### `Seek`

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // default
    fn rewind(&mut self) -> IoResult<()>;                             // default
    fn stream_len(&mut self) -> IoResult<Int>;                        // default
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead`

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // default
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` appends bytes to the supplied list and includes the first
matching delimiter. It returns the number of bytes appended. Any bytes
after the delimiter remain available for the next read. At end of input
it returns zero when it has appended no bytes.

### Async variants

```verum
// core/async/io_protocols.vr — the protocols are POLL-based. They are
// what you IMPLEMENT, and none of their methods is an `async fn`.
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

Use `read_async(reader, input)`, `write_async(writer, bytes)` and
`flush_async(writer)` to create futures. Awaiting `write_async(writer, bytes)`
returns the total byte count or the writer's I/O error.

Each call to `poll_write` gives the writer an owned list containing the
unwritten bytes. The writer can keep that list. When it returns
`Poll.Pending`, it reports zero progress. The next poll retries the same window.
When the writer reports a positive partial count, the future wakes the task
and sends the remaining suffix on its next poll. An empty input completes
with zero. For nonempty input, a zero count produces `WriteZero`. A negative
count or a count larger than the offered window produces `InvalidData`.

Awaiting an owned `WriteFuture<W>` — such as `WriteFuture<TcpStream>.await` —
resolves its `IoResult<Int>` output directly across generic and renamed type
aliases when compiled against the embedded standard-library archive. Futures
that borrow a local stream or buffer instead of owning their writer and buffer
are rejected by loan checking (`E312`).

:::caution{title="The convenience names are on the TYPES, not the protocols"}

`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async` and `lines_async` appear nowhere in `core/`, and this
block used to declare all five as protocol methods. Three other pages
were written against it, so if you copied
`reader.read_line_async(&mut line).await` from this site, that is where
it came from.

The CAPABILITIES exist — under different names, on concrete types:

| what you wanted | what to call | on |
|---|---|---|
| `read_line_async` | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader` |
| `read_to_end_async` | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| `write_all_async` | `write_all(...)` | `AsyncFile` |
| `read_to_string` | `read_to_string(&mut Text)` | `AsyncFile` |

Note the SHAPE change on the first row: `next_line_async` answers
`Maybe<Text>` — `Maybe.None` is EOF — where the fictional
`read_line_async` answered a byte count and `0` meant EOF. Code
translated name-for-name will loop forever.

`lines_async` and the `AsyncLines` type have no counterpart: write the
loop. And `AsyncFile`'s async methods are sync-under-async today
(`next_line_async` is literally `self.next_line()`), which is the same
caveat as the paragraph below.

:::

The current async I/O implementation runs sync I/O on a worker thread
("sync-under-async") — direct `io_uring` / `kqueue` / IOCP routing through
`core.io.engine.IoEngine.poll` remains partial.

---

## File operations

### Opening

```verum
File.open(path: &Text) -> IoResult<File>            // read-only
File.create(path: &Text) -> IoResult<File>          // truncate/create write
File.create_new(path: &Text) -> IoResult<File>      // fail if exists

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // fail if exists
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### File methods

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Implements Read, Write, Seek, AsyncRead, AsyncWrite
```

### Convenience helpers (file-level)

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

`core.io.file.read_async(&path).await` returns the complete byte sequence,
including an empty list for an empty file. Opening a missing file yields an
I/O error whose kind is `IoErrorKind.NotFound`.

`AsyncFile` owns its descriptor. Scope exit closes it. `get_ref()` and
`get_mut()` borrow the underlying `File`. `into_inner()` consumes the wrapper
and transfers the open descriptor to the returned `File`.

### Open flag constants (POSIX-stable)

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Modifier bits (CREAT/EXCL/TRUNC/APPEND) are each single-bit set and
pairwise-disjoint — verified by `core-tests/io/file/property_test.vr::law_modifier_flags_pairwise_disjoint`.

---

## Buffered I/O

```verum
BufReader.new(R) -> BufReader<R>                    // default cap 8192
BufReader.with_capacity(capacity: Int, R)           // clamped to MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // default cap 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // currently-buffered
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // flushes on '\n'

// Helpers
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` reads until EOF and completes each write before reading the next block.
It returns the number of bytes copied. `read_all` returns the bytes in source
order. Both helpers retry interrupted reads, and the default `write_all`
retries interrupted writes. A reader or writer that reports a negative count
or more bytes than its supplied slice causes `InvalidData`. A zero write
while bytes remain causes `WriteZero`.

After a short write followed by an error, `BufWriter` keeps the unwritten
suffix. Retrying `flush()` resumes at its first byte. If `into_inner()`
returns an `IntoInnerError`, its `into_inner()` method recovers the buffered writer.

`LineWriter.write()` returns the number of input bytes it accepted. If a
flush fails after it accepts part of a line, the next write, explicit flush,
or `into_inner()` reports the error. Retry from the reported byte count.

### Cursor

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` is the canonical alias for `BufferCursor<T>` in `core.io.buffer`.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// For Cursor<List<Byte>>: implements Read + Write + Seek + BufRead.
```

For an owned byte list or a borrowed byte slice, reading at or beyond the end returns zero and preserves the cursor position and destination bytes. A negative read position returns `InvalidInput`. For an owned list, `fill_buf()` returns an empty slice at EOF, and `consume(n)` advances by at most the number of available bytes.

### `FdReader`

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // caller closes
FdReader.from_owned_fd(fd: Int) -> FdReader         // drop closes
r.raw_fd() -> Int

// Implements Read. Bridges to the runtime's verum_fd_read_chunk
// which honours EINTR retries internally.
```

### Idiomatic line processing {#idiomatic-line-processing-post-io-1}

> **Open defect — this pattern crashes under AOT.** Checked
> on `docs/by-example/19-file-io`: the interpreter prints every line and
> the AOT binary writes and reads the file correctly, then faults inside
> `BufReader.read_until` on the first iteration. The fault address IS
> the data — a file beginning `line one…` faults at `0x6c` (`'l'`), one
> beginning `Zebra…` at `0x5a` (`'Z'`), same instruction both times — so
> the loop dereferences the element VALUE where it expects a reference.
> The cause is one layer down: `read_until` walks
> `available.iter().enumerate()`, and a generic iterator adaptor erases
> which reference convention its inner producer used. Until that closes,
> line-oriented reading is interpreter-only; `read_to_string` and `write` are unaffected at both
> tiers.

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

## Standard streams

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Locking (currently a no-op marker — does not provide mutual exclusion):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Print functions (free, no IoResult)

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Read helpers

```verum
read_line() -> IoResult<Text>                      // newline-trimmed
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path and PathBuf

`Path` is an immutable Verum value holding a `Text`; `PathBuf` is its
mutable counterpart. Both are valid UTF-8.

### Construction

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &str) -> Path                     // raw string literal

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &str) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Inspection

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: starts /  ; Windows: drive-letter or UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // alias for is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name without extension
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // component-wise
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // hits fs
p.is_file() -> Bool / is_dir() / is_symlink()
```

### Mutation (PathBuf)

```verum
pb.push(component: &Path)                          // appends with separator
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // returns false if at root
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component`

```verum
type Component is
    | Prefix(Text)              // Windows drive letter (e.g. "C:") or UNC
    | RootDir                   // leading "/" or "\\"
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some for Prefix/Normal, None for the rest
c.to_text() -> Text             // RootDir → "/", CurDir → ".", etc.
```

`PathBuf.as_path()` returns an owned `Path`. The caller can keep it after
the buffer goes out of scope. Changing the buffer leaves the returned
path text intact.

### Canonicalisation

```verum
normalize(path: &Path) -> PathBuf   // lexical "." / ".." resolution, no fs hit
fs.canonicalize(&path) -> IoResult<PathBuf>   // resolves symlinks (hits disk)
```

Lexical normalization preserves the UTF-8 bytes of each ordinary path component. It removes `.` and cancels a preceding component for each `..`. An absolute path stops at its root. A relative path retains leading `..` components, and an empty result becomes `.`. On Unix, a backslash is an ordinary filename character. Windows paths use drive or UNC prefixes and accept either separator between components.

### Constants

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Filesystem operations

```verum
fs.metadata(&path) -> IoResult<Metadata>             // follows symbolic links
fs.symlink_metadata(&path) -> IoResult<Metadata>     // doesn't follow symlinks
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // like mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // must be empty
fs.remove_dir_all(&path) -> IoResult<()>            // recursive
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // returns bytes copied
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // iterator of DirEntry
fs.walk_dir(&path) -> IoResult<WalkDir>             // recursive

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Import `read_dir` from `core.io.fs`, `core.io` or `core.io.prelude` on Linux,
macOS and Windows. On FreeBSD the iterator is unavailable. The Windows
implementation uses wide paths and rejects malformed UTF-16 names.
Directory traversal and link resolution still need testing on Windows.

A dangling link has its own metadata. Calling `symlink_metadata` on it
returns a value with `is_symlink()` set. Calling `metadata` returns the
error from looking up its missing target.


### `Metadata`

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

### `FileType`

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


> **Note:** The 4-variant `FileType` collapses POSIX's 8 types
> (block / char device / fifo / socket dropped into `Unknown`). Consumers
> needing the full set must inspect the platform's file mode bits through
> its low-level stat interface. The POSIX `S_IS*` tests describe bit
> classifications; they do not themselves require linking libc.

### `Permissions` (Unix)

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // bitwise-masked to PERM_MASK
p.readonly() -> Bool                     // no write bits set
p.set_readonly(readonly: Bool)
```

> **Note:** No Windows equivalent yet.

### `DirEntry`

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir`

Recursive directory traversal yields `IoResult<DirEntry>`.

---

## Processes

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // exited normally with code 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0 if not signal-terminated
es.code() -> Int                 // WEXITSTATUS, only meaningful if is_exited()

type Output is { ... };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // fluent builder
type Child is { ... };
```

### Command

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

> **Known limitation:** `Command` currently returns `Result<_, Text>` rather
> than `IoResult<_>`, which drops structured `IoErrorKind` values carried by
> the rest of `core.io`.

### Child

```verum
child.id() -> Int
child.wait() -> Result<ExitStatus, Text>
child.write_stdin(data: &[Byte]) -> Result<Int, Text>
child.close_stdin() -> &mut Self
child.signal(sig: Int) -> Result<(), Text>
child.kill() -> Result<(), Text>           // SIGKILL
child.terminate() -> Result<(), Text>      // SIGTERM
```

### Run convenience

```verum
run(cmd: Text) -> IoResult<Output>
```

---

## I/O engine (async multiplexer)

Platform-native async I/O via `kqueue` (macOS/BSD), `epoll` (Linux),
or IOCP (Windows). Used internally by `core.net.*` and the long-term
async I/O routing path.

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

## Utility types (in `protocols.vr`)

```verum
type EmptyReader is ();              // always 0 bytes
type ByteRepeat is { byte: Byte };   // forever returns the given byte
type Sink is ();                     // writer that discards all input

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

In-memory `Cursor<T>` is defined canonically in `core.io.buffer` as
`public type Cursor<T> is BufferCursor<T>;` and re-exported from `core.io`.

### Adapter readers

```verum
type Chain<T: Read, U: Read> is { ... };   // T fully, then U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Iterators

```verum
type BytesIter<R: Read>;             // Iterator<IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator<IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator<IoResult<List<Byte>>>
```

---

## Known limitations {#open-defects}

The following limitations currently apply across `core.io`:

| Area | Current limitation |
|---|---|
| Protocol method dispatch | Bare-name shadowing can misdispatch `Read`/`Write`/`Seek`/`BufRead` methods on `protocols.vr`-defined adapters (`EmptyReader`, `Sink`). |
| `Path.file_name` | Trailing path separators require careful handling around character/byte boundaries. |
| Standard stream locks | `Stdin.lock`, `Stdout.lock`, and `Stderr.lock` currently act as marker wrappers without mutual exclusion. |
| `FileType` | Exposes four variants (`File`, `Dir`, `Symlink`, `Unknown`) rather than POSIX device/FIFO/socket file types. |
| `Command` / `Output` | `Command.{spawn, output, status}` return `Result<_, Text>` instead of `IoResult<T>`, and `Output.stdout`/`stderr` return `Text` rather than raw bytes. |
| `ExitStatus` (Windows) | Uses POSIX `waitpid` status encoding rather than full 32-bit Windows exit codes. |
| `IoEngine` | Cross-platform async I/O multiplexing (`io_uring` / `kqueue` / IOCP) remains partial. |

:::danger{title="Windows `File` I/O is not yet implemented"}

While `Path` / `PathBuf` parsing works on all platforms and `core/io/fs.vr`
binds Windows directory, metadata, delete, rename, hard-link, canonicalize,
current-directory, and `ReadDir` operations through `core.sys.windows.kernel32`,
**`core/io/file.vr` does not yet provide Windows `File.open`, `read`, `write`,
`seek`, or `sync` wrappers**. On Windows, `core/io/file.vr` currently binds
only `safe_close`, `Stat`, and seek-origin constants.

File-handle operations (`File.open`, `File.create`, `OpenOptions.open`,
`read_to_string`, `write`) therefore currently target **Linux and macOS**.

:::

---

## Cross-references

- **[net](/docs/stdlib/net)** — TCP/UDP sockets implement `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/docs/stdlib/async)** — the executor driving async I/O.
- **[text](/docs/stdlib/text)** — parsing / formatting text read from files.
- **[sys](/docs/stdlib/sys)** — V-LLSI syscalls underlying `fs.*`.
