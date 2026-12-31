---
sidebar_position: 1
title: io
description: "Tệp, đường dẫn, stdio, tiến trình, các giao thức Read/Write, I/O có bộ đệm."
status: partial
status_detail: "Kiểm thử tuân thủ trên trình thông dịch bao phủ các đường dẫn chỉ xử lý dữ liệu và khởi tạo qua các mô-đun con I/O. Các thao tác đọc/ghi/tìm vị trí của Reader, Writer, Cursor và File vẫn bị giới hạn bởi cơ chế điều phối phương thức nhận biết phạm vi mount. I/O trực tiếp và thực thi tiến trình đòi hỏi vùng phủ kiểm thử riêng biệt."
status_defects:
  - area: "io.protocols"
    summary: "Điều phối bộ điều hợp Read/Write mặc định và các hồi quy bí danh Cursor đều đạt dưới trình thông dịch; tính tương đương Tầng 1 gốc vẫn đang chờ kiểm chứng đầy đủ"
  - area: "io.file"
    summary: "Các lời gọi hệ thống File trên Windows gắn kết các lớp bao kernel32/common ở mức mã nguồn; thực thi runtime gốc trên các runner Windows vẫn chưa được kiểm chứng"
  - area: "io.fs"
    summary: "FileType chỉ công khai 4 biến thể (File, Dir, Symlink, Unknown) thay vì toàn bộ các loại tệp đặc biệt POSIX"
  - area: "io.process"
    summary: "Command.{spawn,output,status} trả về Result<_, Text> thay vì IoResult<T>; Output.stdout trả về Text thay vì byte thô"
  - area: "io.engine"
    summary: "Thăm dò I/O bất đồng bộ qua IoEngine.poll vẫn mới hoàn thiện một phần trên các nền tảng"
locale: "vi"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/vi/docs/stdlib/io"
---

# `core.io` — Tệp, đường dẫn, luồng, tiến trình {#core-io-files-paths-streams-processes}

I/O tệp, thao tác đường dẫn, luồng chuẩn, tiến trình con, luồng có bộ đệm
và họ giao thức `Read`/`Write`/`Seek`/`BufRead`. `core.io` nằm ở **Ring 2 (`data`)**;
các giao thức I/O bất đồng bộ (`AsyncRead`, `AsyncWrite`, `AsyncBufRead`) nằm
trong [`core.async.io_protocols`](/vi/docs/stdlib/async) (Ring 3).

### Prelude (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` tái xuất:

- **Lỗi:** `IoError`, `IoResult`
- **Giao thức đồng bộ:** `Read`, `Write`, `BufRead` (`AsyncRead` và `AsyncWrite` nằm trong `core.async.io_protocols`, không nằm trong `core.io.prelude`)
- **Kiểu dữ liệu:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **Hàm:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir`, và (trên Linux, macOS, Windows) `read_dir`

Ở tầng mô-đun gộp `core.io`, `core.io.copy` là hàm trợ giúp sao chép luồng từ
`core.io.buffer` (dùng `core.io.fs.copy` để sao chép tệp sang tệp), và
`Cursor<T>` được gắn kết từ `core.io.buffer`.

## Chọn lớp trừu tượng I/O {#choosing-an-io-abstraction}

| Nhu cầu | Sử dụng | Bề mặt chính |
| --- | --- | --- |
| Luồng byte hoặc luồng dòng tổng quát và phân loại lỗi I/O có cấu trúc | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Mở, tạo, đọc hoặc ghi tệp hệ điều hành với các cờ tường minh | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Giảm chi phí lời gọi hệ thống hoặc tìm vị trí (seek) trong bộ đệm byte trên bộ nhớ | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Thao tác đường dẫn, duyệt thư mục và kiểm tra quyền/siêu dữ liệu | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Luồng bảng điều khiển chuẩn hoặc khởi chạy tiến trình con hệ điều hành bên ngoài | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Luồng bất đồng bộ không chặn hoặc ghép kênh sự kiện nền tảng (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/vi/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Bắt đầu nhanh {#quick-start}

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

## Các công thức I/O phổ biến {#common-io-recipes}

| Tác vụ | API | Mô-đun |
|---|---|---|
| Đọc hoặc ghi toàn bộ tệp | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Đệm các lần đọc/ghi nhỏ lặp lại | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Bộ đệm byte trong bộ nhớ có hỗ trợ tìm vị trí | `BufferCursor<T>` (bí danh `Cursor<T>`) | `core.io.buffer` |
| Tạo dựng và kiểm tra đường dẫn hệ thống tệp | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Duyệt thư mục và kiểm tra siêu dữ liệu | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Khởi chạy tiến trình con | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| I/O luồng bất đồng bộ không chặn | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Trạng thái mô-đun con {#submodule-status}

| Mô-đun | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind` (20 biến thể), `StreamError`, `SeekFrom`, ánh xạ POSIX errno và `IoResult` đều được bao phủ; một số lệnh điều phối phương thức giao thức vẫn bị giới hạn bởi hiện tượng che khuất tên trần. |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — các hằng số dung lượng bộ đệm (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) và khởi tạo `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader`, `BufWriter`. |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — bề mặt bất biến của `Path` (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), các biến thể `Component`, cùng khởi tạo và thay đổi `push` của `PathBuf`. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — các hàm nhà máy (`stdin`/`stdout`/`stderr`), các lớp bao khóa và `print`/`println`/`eprint`/`eprintln`; các lớp bao khóa hoạt động như tay cầm đánh dấu mà không khóa loại trừ lẫn nhau. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — các hằng số `O_*`, trình dựng fluent `OpenOptions`, hàm nhà máy `File.options`, và các gắn kết lời gọi hệ thống đa nền tảng Linux/macOS/Windows (các bài kiểm thử runtime hiện thực thi trên máy chủ POSIX). |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 biến thể), chuyển đổi hai chiều mode của `Permissions`, và các thao tác thư mục/siêu dữ liệu/`ReadDir` trên POSIX cũng như Windows. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 biến thể), `ExitStatus` trên mã hóa `waitpid` của POSIX và trình dựng fluent `Command`. |
| `core.async.io_protocols` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — Khởi tạo future đọc, ghi và xả đệm, cộng với thăm dò `WriteFuture<W>.await` sở hữu qua các trạng thái đang chờ, tiến triển một phần, bộ đệm rỗng, `WriteZero` và lỗi I/O. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — các hằng số dung lượng và các quy luật cờ `Read`/`Write`/`ReadWrite` của `IoEvent`. |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — bí danh `IoError` cho `StreamError` và khả năng truy cập `IoErrorKind` / `SeekFrom` / `IoResult` / `print` thông qua `core.io.*`. |

| Tệp nguồn | Nội dung bên trong |
|---|---|
| `protocols.vr` | Các giao thức `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 biến thể), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (và các khóa); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 biến thể: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 biến thể: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; các thao tác hệ thống tệp (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (bí danh `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 biến thể: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; bộ ghép kênh theo nền tảng (kqueue / epoll / IOCP) |

---

## Các kiểu lỗi {#error-types}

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
    | Other;             // mặc định gom chung (mang trường message tùy chọn)

type IoResult<T> is Result<T, StreamError>;

// Bí danh công khai: IoError == StreamError. Cả hai tên đều chấp nhận cùng một giá trị.
type IoError is StreamError;
```

### Hàm tạo {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // các mã ổn định theo POSIX được ghim cố định
StreamError.from_errno(errno: Int) -> StreamError            // bí danh của from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // từ một lỗi OS của nền tảng
```

### Hàm truy cập {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### Bảng errno ổn định theo POSIX {#posix-stable-errno-table}

Các mã này tạo ra `IoErrorKind` giống nhau trên mọi nền tảng:

| errno | mã | loại |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Các mã nằm ngoài bảng này điều phối qua `io_error_kind_from_os_code`,
vốn được gắn cổng `@cfg` theo từng nền tảng — Linux và macOS chồng lấn theo
những cách xung đột về mặt số học (chẳng hạn EAGAIN=11 trên Linux đụng độ với
EDEADLK=11 trên macOS), nên một bảng dùng chung duy nhất sẽ âm thầm phân loại sai. Xem
[`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213) để biết bộ điều phối đầy đủ theo từng nền tảng.

---

## Các giao thức Read / Write / Seek / BufRead {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // mặc định
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // mặc định; thử lại EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // mặc định
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Một trình đọc nối chuỗi (`Chain`) sở hữu cả hai trình đọc đầu vào. Một phép đọc vào đích rỗng
trả về không mà không gọi tới trình đọc nào. Nếu trình đọc thứ nhất trả về
lỗi, lần đọc không rỗng tiếp theo sẽ thử lại nó. Một khi trình đọc đó trả về không cho một đích không rỗng,
toàn bộ dữ liệu tiếp theo đều đến từ trình đọc thứ hai.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // mặc định; thử lại EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // mặc định
}
```

Một trình ghi có thể tự cập nhật trạng thái của nó trong quá trình `write` hoặc `flush`. Việc mượn
trình ghi kết thúc khi phương thức trả về. Một bản cài đặt có đệm sẽ tự sở hữu
các byte mà nó cần sau lời gọi.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // mặc định
    fn rewind(&mut self) -> IoResult<()>;                             // mặc định
    fn stream_len(&mut self) -> IoResult<Int>;                        // mặc định
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // mặc định
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` nối thêm các byte vào danh sách được cung cấp và bao gồm cả ký tự phân tách
khớp đầu tiên. Nó trả về số byte đã nối thêm. Mọi byte
đứng sau ký tự phân tách vẫn sẵn sàng cho lần đọc kế tiếp. Khi đến cuối luồng đầu vào,
nó trả về không nếu không nối thêm byte nào.

### Các biến thể bất đồng bộ {#async-variants}

```verum
// core/async/io_protocols.vr — các giao thức này dựa trên POLL. Chúng là
// thứ bạn CÀI ĐẶT, và không có phương thức nào của chúng là `async fn`.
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

Dùng `read_async(reader, input)`, `write_async(writer, bytes)` và
`flush_async(writer)` để tạo các future. Việc await `write_async(writer, bytes)`
trả về tổng số byte hoặc lỗi I/O của trình ghi.

Mỗi lần gọi `poll_write` trao cho trình ghi một danh sách sở hữu chứa
các byte chưa được ghi. Trình ghi có thể giữ lại danh sách đó. Khi nó trả về
`Poll.Pending`, tức là nó báo tiến triển bằng không. Lần thăm dò kế tiếp thử lại cùng cửa sổ đó.
Khi trình ghi báo một số đếm dương từng phần, future sẽ đánh thức tác vụ
và gửi phần hậu tố còn lại ở lần thăm dò kế tiếp. Đầu vào rỗng hoàn tất
với kết quả bằng không. Với đầu vào không rỗng, số đếm bằng không sinh ra `WriteZero`. Một số đếm âm
hoặc số đếm lớn hơn cửa sổ được cấp sẽ sinh ra `InvalidData`.

Việc await một `WriteFuture<W>` sở hữu — chẳng hạn `WriteFuture<TcpStream>.await` —
phân giải trực tiếp đầu ra `IoResult<Int>` của nó qua các bí danh kiểu tổng quát và được đổi tên
khi biên dịch cùng kho lưu trữ thư viện chuẩn nhúng. Các future
mượn một luồng hoặc bộ đệm cục bộ thay vì sở hữu trình ghi và bộ đệm của chúng
sẽ bị kiểm tra vay mượn (`E312`) từ chối.

:::caution{title="Các tên tiện ích nằm trên kiểu cụ thể, không nằm trên giao thức"}

`AsyncRead`, `AsyncWrite` và `AsyncBufRead` là các giao thức dựa trên poll;
`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async`, `lines_async` và `AsyncLines` không tồn tại trên các giao thức
đó. Các phương thức tiện ích bất đồng bộ nằm trên các kiểu cụ thể:

| Thao tác | Phương thức | Kiểu |
|---|---|---|
| Đọc dòng tiếp theo bất đồng bộ | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Đọc các byte còn lại bất đồng bộ | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Ghi toàn bộ các byte bất đồng bộ | `write_all(&[Byte])` | `AsyncFile` |
| Đọc văn bản UTF-8 còn lại bất đồng bộ | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` trả về `Maybe<Text>` với `Maybe.None` báo hiệu EOF,
thay vì một số đếm byte trong đó `0` báo hiệu EOF. Hãy viết một vòng lặp tường minh để
lặp qua các dòng bất đồng bộ.

`AsyncFile` và `BufReader<FdReader>.next_line_async` thực thi I/O tệp
đồng bộ ngay trên luồng đang thăm dò ("đồng bộ dưới vỏ bất đồng bộ").

:::

`AsyncFile` bọc các thao tác `File` đồng bộ trên luồng đang thăm dò; việc định tuyến
sẵn sàng trực tiếp qua `io_uring` / `kqueue` / IOCP thông qua
`core.io.engine.IoEngine.poll` vẫn mới hoàn thiện một phần.

---

## Các thao tác tệp {#file-operations}

### Mở tệp {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // chỉ đọc
File.create(path: &Text) -> IoResult<File>          // cắt rỗng/tạo mới để ghi
File.create_new(path: &Text) -> IoResult<File>      // thất bại nếu đã tồn tại

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // thất bại nếu đã tồn tại
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### Phương thức của File {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Cài đặt Read, Write, Seek, Drop, Clone
```

### Hàm trợ giúp tiện ích (cấp tệp) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

Mô-đun bao `core.io` ở tầng cao nhất tái xuất `file.read` thành `read_file` và
`file.write` thành `write_file` để các tên hàm trần không che khuất các phương thức
giao thức `Read.read` hoặc `Write.write`.

`core.io.file.read_async(&path).await` trả về toàn bộ chuỗi byte,
bao gồm cả một danh sách rỗng đối với một tệp rỗng. Mở một tệp bị thiếu sẽ trả về
lỗi I/O có loại là `IoErrorKind.NotFound`.

`AsyncFile` sở hữu bộ mô tả của nó. Khi thoát khỏi phạm vi, nó đóng bộ mô tả đó. `get_ref()` và
`get_mut()` mượn `File` bên dưới. `into_inner()` tiêu thụ lớp bao
và chuyển giao bộ mô tả đang mở cho `File` được trả về.

### Các hằng số cờ mở (ổn định theo POSIX) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Các bit bổ từ (CREAT/EXCL/TRUNC/APPEND) mỗi cái đặt đúng một bit đơn lẻ và
rời nhau theo từng cặp — được kiểm chứng bởi `law_modifier_flags_pairwise_disjoint` trong `core-tests/io/file/property_test.vr`.

---

## I/O có bộ đệm {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // dung lượng mặc định 8192
BufReader.with_capacity(capacity: Int, R)           // kẹp tối thiểu MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // dung lượng mặc định 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // số byte đang nằm trong bộ đệm
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // xả đệm khi gặp '\n'

// Hàm trợ giúp
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` đọc cho đến khi gặp EOF và hoàn tất mỗi lần ghi trước khi đọc khối kế tiếp.
Nó trả về số byte đã sao chép. `read_all` trả về các byte theo đúng thứ tự
nguồn. Cả hai hàm trợ giúp đều thử lại các lần đọc bị ngắt, và `write_all` mặc định
cũng thử lại các lần ghi bị ngắt. Một trình đọc hoặc trình ghi báo số đếm âm
hoặc nhiều byte hơn lát cắt được cấp sẽ gây ra `InvalidData`. Một lần ghi trả về không
khi vẫn còn byte sẽ gây ra `WriteZero`.

Sau một lần ghi thiếu theo sau bởi lỗi, `BufWriter` giữ lại phần hậu tố
chưa được ghi. Gọi lại `flush()` sẽ tiếp tục từ byte đầu tiên của phần đó. Nếu `into_inner()`
trả về `IntoInnerError`, phương thức `into_inner()` của nó sẽ thu hồi lại trình ghi có đệm.

`LineWriter.write()` trả về số byte đầu vào mà nó đã tiếp nhận. Nếu một lần
xả đệm thất bại sau khi nó đã tiếp nhận một phần của dòng, lần ghi tiếp theo, lệnh xả tường minh
hoặc `into_inner()` sẽ báo lỗi. Hãy thử lại từ số đếm byte đã báo cáo.

### Con trỏ bộ đệm (Cursor) {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` là bí danh chuẩn cho `BufferCursor<T>` trong `core.io.buffer`.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Với Cursor<List<Byte>>: cài đặt Read + Write + Seek + BufRead.
```

Đối với một danh sách byte sở hữu hoặc một lát cắt byte mượn, việc đọc tại vị trí cuối hoặc vượt quá cuối sẽ trả về không, đồng thời giữ nguyên vị trí con trỏ và các byte đích. Vị trí đọc âm trả về `InvalidInput`. Đối với danh sách sở hữu, `fill_buf()` trả về một lát cắt rỗng tại EOF, và `consume(n)` dịch tiến tối đa bằng số byte hiện có.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // bên gọi tự đóng
FdReader.from_owned_fd(fd: Int) -> FdReader         // drop sẽ tự đóng
r.raw_fd() -> Int

// Cài đặt Read. Cầu nối tới verum_fd_read_chunk của runtime,
// vốn tự động xử lý thử lại EINTR bên trong.
```

### Xử lý theo dòng đúng chuẩn Verum {#idiomatic-line-processing-post-io-1}

> **Giới hạn đã biết — chỉ chạy trên trình thông dịch:** Dưới biên dịch AOT,
> `BufReader.read_until` gặp lỗi ở dòng đầu tiên vì vòng lặp nội bộ
> `available.iter().enumerate()` làm mất quy ước tham chiếu của iterator bên trong
> qua bộ điều hợp tổng quát. Do đó, việc đọc theo dòng qua
> `BufReader.lines()` hiện chỉ khả dụng trên trình thông dịch; `read_to_string` và
> `write` hoạt động trên cả hai tầng.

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

## Luồng chuẩn {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Khóa (lớp bao đánh dấu — không cung cấp loại trừ lẫn nhau):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Các hàm in (tự do, không có IoResult) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Các hàm đọc {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // đã cắt ký tự xuống dòng
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path và PathBuf {#path-and-pathbuf}

`Path` là một giá trị Verum bất biến nắm giữ một `Text`; `PathBuf` là
phiên bản khả biến tương ứng của nó. Cả hai đều là UTF-8 hợp lệ.

### Khởi tạo {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Kiểm tra {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: bắt đầu bằng /  ; Windows: ký tự ổ đĩa hoặc UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // bí danh của is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name không có phần mở rộng
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // theo từng thành phần
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // truy cập hệ thống tệp
p.is_file() -> Bool / p.is_dir() -> Bool           // dùng fs.is_symlink(&p) cho liên kết tượng trưng
```

### Thay đổi (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // nối thêm với dấu phân tách
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // trả về false nếu đang ở gốc
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Ký tự ổ đĩa Windows (ví dụ "C:") hoặc UNC
    | RootDir                   // "/" hoặc "\\" đứng đầu
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some cho Prefix/Normal, None cho phần còn lại
c.to_text() -> Text             // RootDir → "/", CurDir → ".", v.v.
```

`PathBuf.as_path()` trả về một `Path` sở hữu. Bên gọi có thể giữ lại nó sau khi
bộ đệm ra khỏi phạm vi. Việc thay đổi bộ đệm giữ nguyên văn bản đường dẫn đã
trả về.

### Chuẩn hóa đường dẫn {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // phân giải "." / ".." theo từ vựng, không chạm hệ thống tệp
fs.canonicalize(&path) -> IoResult<PathBuf>   // phân giải liên kết tượng trưng (chạm đĩa)
```

Chuẩn hóa theo từ vựng bảo toàn các byte UTF-8 của từng thành phần đường dẫn thông thường. Nó loại bỏ `.` và triệt tiêu một thành phần đứng trước cho mỗi `..`. Một đường dẫn tuyệt đối dừng lại ở gốc của nó. Một đường dẫn tương đối giữ lại các thành phần `..` đứng đầu, và một kết quả rỗng trở thành `.`. Trên Unix, dấu gạch chéo ngược là một ký tự tên tệp thông thường. Đường dẫn Windows dùng tiền tố ổ đĩa hoặc UNC và chấp nhận cả hai dấu phân tách giữa các thành phần.

### Hằng số {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Các thao tác hệ thống tệp {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // đi theo liên kết tượng trưng
fs.symlink_metadata(&path) -> IoResult<Metadata>     // không đi theo liên kết tượng trưng
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // giống mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // phải rỗng
fs.remove_dir_all(&path) -> IoResult<()>            // đệ quy
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // trả về số byte đã sao chép
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // iterator của DirEntry
fs.walk_dir(&path) -> IoResult<WalkDir>             // đệ quy

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Nhập `read_dir` từ `core.io.fs`, `core.io` hoặc `core.io.prelude` trên Linux,
macOS và Windows. Trên FreeBSD iterator này hiện chưa khả dụng. Bản cài đặt Windows
dùng đường dẫn ký tự rộng và từ chối các tên UTF-16 sai định dạng.
Thao tác duyệt thư mục và phân giải liên kết trên Windows hiện thiếu kiểm chứng
đầu-cuối.

Một liên kết treo (dangling link) vẫn có siêu dữ liệu riêng của nó. Gọi `symlink_metadata` trên nó
trả về một giá trị có `is_symlink()` được bật. Gọi `metadata` trả về
lỗi phát sinh khi tra cứu đích bị thiếu của nó.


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

| Phương thức | Giá trị trả về |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Lưu ý:** `FileType` 4 biến thể gộp 8 loại của POSIX
> (thiết bị khối / thiết bị ký tự / fifo / socket đều rơi vào `Unknown`). Bên tiêu thụ
> cần đầy đủ tập loại phải kiểm tra các bit chế độ tệp của nền tảng thông qua
> giao diện stat cấp thấp của nó. Các phép kiểm tra `S_IS*` của POSIX mô tả việc
> phân loại theo bit; bản thân chúng không đòi hỏi liên kết libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // che mặt nạ bit theo PERM_MASK (0o7777)
p.readonly() -> Bool                     // bit ghi của chủ sở hữu (S_IWUSR) chưa bật
p.set_readonly(readonly: Bool)
```

> **Lưu ý:** Được định nghĩa dưới `@cfg(unix)`; không có bản tương đương cho Windows.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

Duyệt thư mục đệ quy trả về từng `IoResult<DirEntry>`.

---

## Tiến trình {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // thoát bình thường với mã 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0 nếu không bị chấm dứt bởi tín hiệu
es.code() -> Int                 // WEXITSTATUS, chỉ có nghĩa khi is_exited()

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // trình dựng fluent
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

> **Giới hạn đã biết:** Các phương thức của `Command` và `run` trả về `Result<_, Text>`
> thay vì `IoResult<_>`, làm mất đi các giá trị `IoErrorKind` có cấu trúc
> được phần còn lại của `core.io` mang theo.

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

### Hàm tiện ích run {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## Động cơ I/O (`core.io.engine`) {#i-o-engine-core-io-engine}

Ghép kênh I/O bất đồng bộ gốc nền tảng qua `kqueue` (macOS/BSD), `epoll`
(Linux), hoặc IOCP (Windows), đi kèm với cấu hình socket cấp thấp (`Socket`)
và các thao tác socket bất đồng bộ được hỗ trợ bởi động cơ (`AsyncSocket`).
Được dùng nội bộ bởi `core.net.*` và đường dẫn định tuyến I/O không chặn.

### `IoEngine` và `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // kẹp trong [mặc định, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 chặn, 0 không chặn
e.is_ready(fd: Int, event: IoEvent) -> Bool         // thăm dò sẵn sàng không tiêu thụ
e.take_ready(fd: Int, event: IoEvent) -> Bool       // thăm dò sẵn sàng có tiêu thụ
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — các hàm trợ giúp tùy chọn socket {#socket-socket-option-helpers}

Các phương thức tĩnh không gian tên đơn vị bọc các hàm nội tại tùy chọn
socket thô trên một bộ mô tả tệp:

| Phương thức | Chữ ký | Hành vi |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | Bật chế độ không chặn trên `fd`. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | Khôi phục chế độ chặn trên `fd`. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | Bật `SO_REUSEADDR`. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | Bật `TCP_NODELAY` (tắt thuật toán Nagle). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | Bật `SO_KEEPALIVE`. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Đọc lỗi socket đang chờ (`SO_ERROR`). |

### `AsyncSocket` — các thao tác socket qua động cơ {#asyncsocket-engine-backed-socket-operations}

Bọc một handle `IoEngine` dùng chung để thực hiện các thao tác accept, read và
write hướng theo độ sẵn sàng với thời hạn theo nano giây (`-1` chặn vô thời
hạn, `0` không chặn; các handle, bộ mô tả, bộ đệm không hợp lệ hoặc thời hạn
âm trả về `-1`, trong khi phép đọc hoặc ghi độ dài bằng không trả về `0`):

| Phương thức | Chữ ký | Hành vi |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Gắn các thao tác socket vào `engine`. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | Chờ kết nối đến trên `listen_fd`; trả về fd đã chấp nhận hoặc `-1`. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Chờ khả năng đọc và đọc tối đa `len` byte vào địa chỉ bộ đệm thô `buf`. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Chờ khả năng ghi và ghi tối đa `len` byte từ địa chỉ bộ đệm thô `buf`. |

---

## Các kiểu tiện ích (trong `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // luôn 0 byte; cài đặt Read và AsyncRead
type ByteRepeat is { byte: Byte };   // mãi mãi trả về byte đã cho; cài đặt Read, AsyncRead và byte(&self) -> Byte
type Sink is ();                     // trình ghi hủy bỏ mọi đầu vào; cài đặt Write và AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` và `ByteRepeat` cài đặt `AsyncRead` (và `Sink` cài đặt `AsyncWrite`) trong `core.async.io_protocols`, nên có thể truyền trực tiếp vào `read_async`, `write_async` và `flush_async`. `ByteRepeat.byte(&self) -> Byte` đọc byte đã cấu hình mà không làm lộ trường riêng tư.

`Cursor<T>` trong bộ nhớ được định nghĩa chuẩn tắc trong `core.io.buffer` là
`public type Cursor<T> is BufferCursor<T>;` (gắn kết từ `core.io.buffer`).

### Trình đọc bộ điều hợp {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // đọc hết T, rồi đến U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Các iterator {#iterators}

Mọi iterator I/O trong `core.io` — `BytesIter<R>`, `LinesIter<R>`, `SplitIter<R>`,
`StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components`, và `PathIter` —
đều cài đặt cả `Iterator` lẫn `IntoIterator`, nên mỗi iterator có thể được điều khiển
trực tiếp trong vòng lặp `for` (`for anc in path.ancestors() { ... }`, `for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Các giới hạn đã biết {#open-defects}

Các giới hạn sau áp dụng trên toàn bộ `core.io`:

| Phạm vi | Giới hạn |
|---|---|
| Điều phối phương thức giao thức | Che khuất tên trần có thể điều phối nhầm các phương thức `Read`/`Write`/`Seek`/`BufRead` trên các bộ điều hợp định nghĩa trong `protocols.vr` (`EmptyReader`, `Sink`). |
| `Path.file_name` | Các dấu phân tách đường dẫn ở cuối đòi hỏi xử lý cẩn thận quanh ranh giới ký tự/byte. |
| Khóa luồng chuẩn | `Stdin.lock`, `Stdout.lock` và `Stderr.lock` hoạt động như các lớp bao đánh dấu mà không có khóa loại trừ lẫn nhau. |
| `FileType` | Chỉ công khai 4 biến thể (`File`, `Dir`, `Symlink`, `Unknown`) thay vì các loại tệp thiết bị/FIFO/socket của POSIX. |
| `Command` / `Output` | `Command.{spawn, output, status}` và `run` trả về `Result<_, Text>` thay vì `IoResult<T>`, và `Output.stdout`/`stderr` trả về `Text` thay vì byte thô (các trường `stdout_bytes`/`stderr_bytes` giữ byte thô). |
| `ExitStatus` (Windows) | Lưu trực tiếp mã thoát tiến trình thô của Windows (`is_exited()` luôn là `true`; `is_signaled()` luôn là `false`, `signal()` là `0`). |
| `IoEngine` | Bộ ghép kênh I/O bất đồng bộ đa nền tảng (`io_uring` / `kqueue` / IOCP) vẫn mới hoàn thiện một phần. |

:::caution{title="Độ phủ runtime của File I/O trên Windows"}

`core/io/file.vr` gắn kết các thao tác tệp trên Windows (`windows_open_file`,
`windows_close_file`, `read_descriptor`, `write_descriptor`,
`windows_seek_file`, `windows_duplicate_file`, `file_size`, `full_fsync`,
và `truncate`) thông qua `core.sys.windows.kernel32` và `core.sys.common`,
còn `core/io/fs.vr` gắn kết các thao tác thư mục, siêu dữ liệu, xóa, đổi tên,
liên kết cứng, chuẩn hóa đường dẫn, thư mục hiện hành và `ReadDir` trên Windows.
Tuy nhiên, kiểm thử tuân thủ runtime đầu-cuối trực tiếp cho `File` và `fs` hiện
đang thực thi trên **Linux và macOS**; việc thực thi runtime trên Windows vẫn
chưa được kiểm chứng trên các runner CI.

:::

---

## Tham chiếu chéo {#cross-references}

- **[net](/vi/docs/stdlib/net)** — Các socket TCP/UDP cài đặt `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/vi/docs/stdlib/async)** — bộ thực thi vận hành I/O bất đồng bộ.
- **[text](/vi/docs/stdlib/text)** — phân tích / định dạng văn bản đọc từ tệp.
- **[sys](/vi/docs/stdlib/sys)** — các lệnh gọi hệ thống V-LLSI nằm bên dưới `fs.*`.
