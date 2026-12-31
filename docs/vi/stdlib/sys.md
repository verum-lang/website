---
sidebar_position: 3
title: sys
description: "Khởi động hạt nhân V-LLSI — lời gọi hệ thống trực tiếp, bộ máy I/O và lớp trừu tượng nền tảng."
status: partial
status_detail: "Các liên kết lời gọi hệ thống nền tảng, cầu nối thời gian/tiến trình/bộ nhớ của hệ điều hành và các lớp trừu tượng V-LLSI có độ bao phủ một phần trên trình thông dịch và native trên Linux, macOS và Windows; các mô-đun embedded và no-runtime được kiểm soát bằng cờ biên dịch và kiểm thử riêng biệt."
locale: "vi"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/vi/docs/stdlib/sys"
---

# `core.sys` — Khởi động hạt nhân V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` là giao diện hệ điều hành ở tầng thấp nhất được sử dụng bởi các mô-đun
tầng cao hơn như `io`, `net`, `async` và `mem`.

**V-LLSI** = Verum Low-Level System Interface (Giao diện Hệ thống Tầng thấp Verum).
Các ranh giới runtime AOT được sinh ra của giao diện này gồm:

- **Linux**: các lệnh `syscall` / `svc #0` trực tiếp thông qua `syscall_raw`.
- **macOS**: ABI ổn định của Apple thông qua `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: bộ cấp phát tăng tiến (bump allocator), không dùng syscall, các stub cho bất đồng bộ.

Đây là các yêu cầu đối với mã được sinh ra, không phải tuyên bố rằng mọi đường dẫn
AOT hiện tại đều đã tuân thủ. Trình thông dịch trên máy chủ có thể sử dụng libc/thư viện
hệ thống, tuân theo tính khả chuyển của CLI và ngữ nghĩa API nhất quán. Xem
[Trạng thái không phụ thuộc libc của AOT và ranh giới tương thích trên máy chủ](/vi/docs/architecture/no-libc-architecture).

Hầu hết mã người dùng không bao giờ nhập trực tiếp `sys`. Trang này dành cho
tác giả runtime, người viết trình điều khiển và kỹ sư hạt nhân.

### Chọn một bề mặt `core.sys` {#choosing-a-sys-surface}

| Mục tiêu | Nên dùng | Ghi chú |
|---|---|---|
| I/O tệp, tiến trình, thời gian hoặc socket khả chuyển trong ứng dụng | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | Các API bậc cao xây dựng trên `core.sys` với tính tiện dụng khả chuyển |
| Bộ mô tả tầng thấp khả chuyển, lỗi và các thao tác HĐH đã bọc | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | `FileDesc`, `OSError` / `OSErrorKind`, `IOVec` đa nền tảng và các lớp trừu tượng bộ đa kênh |
| Lời gọi hệ thống đặc thù nền tảng, API Mach/Win32 hoặc eBPF trên Linux | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | Được bảo vệ bởi `@cfg(target_os = "...")`; kiểm tra phạm vi hỗ trợ nền tảng bên dưới |
| Bare-metal, firmware, thanh ghi MMIO hoặc đích không có runtime | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Bị loại khỏi bản đóng gói máy chủ mặc định; được bật dưới hồ sơ bare-metal/embedded |

## Bắt đầu nhanh {#quick-start}

Phân loại các mã lỗi HĐH đích thô thành các giá trị `OSErrorKind` khả chuyển và bọc các bộ mô tả tệp thô trong `FileDesc`:

```verum
mount core.sys.common.{OSError, OSErrorKind, FileDesc};

fn main() {
    // Portable classification of a raw target error code
    let custom = OSError.new(99999, "unmapped platform code");
    assert_eq(custom.code, 99999);
    assert(custom.kind() is OSErrorKind.Unknown);
    assert(!custom.would_block());
    assert(!custom.interrupted());

    // Distinct FileDesc wrapper over raw OS descriptors
    let stdout = FileDesc.from_raw(1);
    assert_eq(stdout.as_raw(), 1);
}
```

### Phân tầng vòng {#ring-layering}

| Mô-đun con | Vòng | Vai trò |
|---|---|---|
| `core.sys` (bao quát, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Vòng 1 (`platform`, gắn kết nội tại)** | Ranh giới syscall của HĐH, ABI, TLS và phần cứng (gắn kết nội tại với `core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`). |
| `core.sys.interrupt` | **Vòng 2 (`data`)** | Các lớp bọc `InterruptCell<T>` và `CriticalSection` xây dựng trên `core.sync`. |
| `core.sys.signal` | **Vòng 3 (`runtime`)** | Kiểu dữ liệu đại số `Signal`, các chế độ xử lý (disposition), `SignalFlag`, `SignalRegistration` và điều phối tín hiệu bất đồng bộ (`core.signal` xây dựng trực tiếp trên mô-đun này). |

| Lĩnh vực | Tệp |
|---|---|
| Kiểu dùng chung & phân loại lỗi | `common.vr`, `error.vr` (`OSErrorKind`) |
| Bí danh số nguyên C-ABI FFI | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Ràng buộc syscall thô | `core/intrinsics/runtime/os.vr` (nơi lưu trữ chính thức; `core/sys/raw.vr` không còn tồn tại). |
| Thao tác đã bọc | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (mỗi tệp đều nạp các hàm nội tại thô từ `core.intrinsics.runtime.os.{...}`). |
| Khởi tạo tiến trình gốc an toàn khi fork | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| Trừu tượng hóa I/O & theo dõi FS | `io_engine.vr`, `fs_watch.vr` |
| Khởi tạo | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Tín hiệu | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Điều khiển phần cứng | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Khóa tệp theo dải byte | `locking/mod.vr` (`LockHandle` kiểu affine RAII) |
| Lưu trữ bền vững an toàn khi sập nguồn | `durability.vr` (`full_fsync`, `sync_directory`) |
| Runtime thay thế | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — trình nạp map+chương trình eBPF thuần Verum chạy trực tiếp trên `SYS_BPF`, `SYS_PERF_EVENT_OPEN` và `SYS_IOCTL`). Hỗ trợ cả x86_64 và aarch64 — số hiệu syscall theo kiến trúc nằm trong `arch.vr` và được `syscall.vr` tái xuất; các syscall cũ chỉ có trên x86_64 (`open`, `stat`, `mkdir`, …) được bảo vệ sau `@cfg(target_arch="x86_64")`, cùng với các biến thể `*at` khả chuyển (`openat`, `newfstatat`, `mkdirat`, …) khả dụng trên cả hai kiến trúc. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Phạm vi hỗ trợ nền tảng {#platform-coverage}

`core.sys` là tầng thấp nhất trong thư viện: các lớp bọc mỏng trên hệ điều hành,
được phân tách theo từng nền tảng. Những gì khả dụng với bạn phụ thuộc vào nền tảng
bạn biên dịch tới, và khoảng cách giữa các nền tảng đủ lớn để cần tính toán trước.

Tầng bao quát `core.sys` cùng toàn bộ các mô-đun nền tảng Linux (`core.sys.linux.*`)
và Windows (`core.sys.windows.*`) đều vượt qua bước tiếp nhận mã nguồn trên bộ ba
đích tương ứng (`@cfg(target_os = "linux")` và `@cfg(target_os = "windows")`);
hành vi runtime trên các máy chủ đích được theo dõi riêng theo từng mô-đun bên dưới.

:::caution{title="Phạm vi hỗ trợ phụ thuộc vào mô-đun và nền tảng đích"}

Bảng dưới đây tóm tắt các cuộc kiểm tra mô-đun đã được ghi nhận; đây không phải là
một lần tái xác thực chéo nền tảng mới. Hãy đọc từng hàng cùng với trang mô-đun
và bản kiểm tra được liên kết. Một bộ kiểm thử trình thông dịch chạy đạt không chứng minh
cho hỗ trợ native hoặc Windows. Cụ thể:

* Các liên kết syscall trên Windows (`core.sys.windows.*`) cùng các lớp bao thư mục
  và đường dẫn wide-char của `core.io.file` / `core.io.fs` vượt qua bước tiếp nhận mã
  nguồn `@cfg(target_os = "windows")`, nhưng hành vi runtime trên máy chủ Windows
  vẫn chưa được kiểm chứng trong CI. Xem [I/O tệp](./io.md) để biết chi tiết.
* Một số bề mặt của `core.sys` chỉ có thể tiếp cận thông qua trình thông dịch;
  đường dẫn biên dịch trước (AOT) cho các chương trình nạp một mô-đun con của thư viện
  chuẩn là một vấn đề riêng mà trang này không đề cập.

:::

## Các kiểu dùng chung {#common-types}

`OSError` phơi bày dữ liệu lỗi thô của nền tảng thông qua các trường công khai `code` và
`message`. `OSError.from_code(code)` khởi tạo một lỗi từ mã gốc của hệ thống;
`OSError.new(code, message)` giữ nguyên thông điệp chẩn đoán được cung cấp.
`kind()` trả về một phân loại `OSErrorKind` cho nền tảng đích biên dịch. Kiểu phân loại
này có sẵn từ `core.sys.error` và `core.sys.common`.

Việc phân loại sử dụng các hằng số errno trên Linux, errno trên macOS hoặc WinError
trên Windows, bao gồm cả các lỗi Winsock trong miền Windows. Các số nguyên bằng nhau
từ những hệ thống khác nhau không nhất thiết biểu thị cùng một lỗi. `would_block()` và
`interrupted()` sử dụng cách phân loại đặc thù theo đích này. Các mã không nhận diện được,
và các đích không có bảng phân loại được khai báo, sẽ cho ra `OSErrorKind.Unknown`;
mã `Int` gốc và thông điệp vẫn được giữ nguyên. Văn bản chẩn đoán không quyết định phân loại.

| Kiểu | Ý nghĩa |
|------|---------|
| `OSError` | `code: Int` gốc và `message: Text`, kèm phân loại khả chuyển thông qua `kind()`. |
| `FileDesc` | Kiểu phân biệt (distinct type) bọc một bộ mô tả tệp `Int`. |
| `IOVec` | Địa chỉ bộ đệm byte và độ dài cho I/O phân tán/tập trung (vectored I/O). |
| `PageSize` | Bí danh của `USize`. |
| `MemProt` | Các quyền đọc, ghi và thực thi. Dùng `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` hoặc `READ_WRITE_EXEC` trên `MemProt`. |
| `MapFlags` | Cờ chia sẻ và đặt vùng nhớ. `MapFlags.PRIVATE_ANON` tạo ánh xạ ẩn danh riêng tư. `MapFlags.SHARED` chia sẻ ánh xạ gắn với tệp. |
| `SysMemoryOrdering` | Enum thứ tự bộ nhớ cấp thấp trong `core.sys.common`, được tái xuất dưới tên `core.sys.SysMemoryOrdering` (cố ý thêm tiền tố để không che khuất `core.sync.atomic.MemoryOrdering`). |

### Phân loại lỗi OS khả chuyển — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` phân loại các mã lỗi thô của HĐH đích (`errno` trên Linux/macOS, `WinError` của Win32/Winsock trên Windows) vào enum 15 biến thể `OSErrorKind` mà không đánh đồng bảng số học giữa các nền tảng:

| Biến thể | `errno` trên Linux / macOS | `WinError` / Winsock trên Windows |
|---|---|---|
| `WouldBlock` | `EAGAIN` | `ERROR_IO_PENDING`, `WSAEWOULDBLOCK` |
| `Interrupted` | `EINTR` | `WSAEINTR` |
| `NotFound` | `ENOENT` | `ERROR_FILE_NOT_FOUND`, `ERROR_PATH_NOT_FOUND` |
| `AlreadyExists` | `EEXIST` | `ERROR_FILE_EXISTS`, `ERROR_ALREADY_EXISTS` |
| `InvalidInput` | `EINVAL` | `ERROR_INVALID_PARAMETER`, `WSAEINVAL` |
| `PermissionDenied` | `EACCES`, `EPERM` | `ERROR_ACCESS_DENIED`, `WSAEACCES` |
| `ConnectionRefused` | `ECONNREFUSED` | `ERROR_CONNECTION_REFUSED`, `WSAECONNREFUSED` |
| `ConnectionReset` | `ECONNRESET` | `WSAECONNRESET` |
| `BrokenPipe` | `EPIPE` | `ERROR_BROKEN_PIPE` |
| `TimedOut` | `ETIMEDOUT`, `ETIME` | `ERROR_SEM_TIMEOUT`, `WAIT_TIMEOUT`, `ERROR_TIMEOUT`, `WSAETIMEDOUT` |
| `NotSupported` | `ENOSYS`, `ENOTSUP`, `EOPNOTSUPP` | `ERROR_NOT_SUPPORTED`, `WSAEOPNOTSUPP` |
| `Cancelled` | `ECANCELED` | `ERROR_OPERATION_ABORTED` |
| `NotConnected` | `ENOTCONN` | `WSAENOTCONN` |
| `EndOfFile` | — | `ERROR_HANDLE_EOF` |
| `Unknown` | Mọi mã khác hoặc đích chưa khai báo | Mọi mã khác |

### Bí danh số nguyên C-ABI — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

Mọi khối `extern` trong `core/sys/{linux,darwin,windows}` đều sử dụng các kiểu newtype bộ có ràng buộc độ rộng cho C-ABI từ `core.sys.cabi` thay vì kiểu `Int` 64-bit tự nhiên của Verum, ngăn ngừa sai lệch ABI tại ranh giới FFI:

| Kiểu Verum | Kiểu nền | Kiểu C / POSIX | Công dụng phổ biến |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | Bộ mô tả tệp, số hiệu tín hiệu, `errno`, các cờ |
| `CUInt` | `(UInt32)` | `unsigned int` | Số đếm và cờ không dấu |
| `CLong` | `(Int)` | `long` (POSIX 64-bit) | `time_t`, số long độ rộng thanh ghi gốc |
| `CULong` | `(UInt)` | `unsigned long` (POSIX 64-bit) | `ino_t`, `nlink_t`, kích thước |
| `CSize` | `(USize)` | `size_t` | Độ dài bộ đệm, kích thước cấp phát |
| `CSSize` | `(Int)` | `ssize_t` | Số đếm trả về của `read`/`write`/`recv`/`send` (`-1` khi lỗi) |
| `COff` | `(Int)` | `off_t` | Độ lệch `lseek` và `mmap` |
| `CMode` | `(UInt32)` | `mode_t` | Các bit chế độ của `open`/`chmod`/`mkdir` |
| `CPid` | `(Int32)` | `pid_t` | ID tiến trình và luồng (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | ID người dùng và nhóm |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | Độ dài địa chỉ của `bind`/`connect`/`accept`/`getsockopt` |
| `CFd` | `(Int32)` | POSIX fd (`int`) | Bí danh fd thô phổ quát; giá trị canh gác `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Hằng số {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // dùng core.sys.page_size() để lấy kích thước trang OS lúc chạy
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## Trình trợ giúp tệp & ngẫu nhiên đa nền tảng — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Các lớp bọc syscall bất khả tri nền tảng điều phối tới `sys.linux` /
`sys.darwin` / `sys.windows` dưới một chữ ký thống nhất. Đây là hình dạng
mà các mô-đun thư viện chuẩn thuần Verum (`core.database.sqlite`,
`core.security.aead`, `core.io.file`) thực sự gọi tới.

```verum
// I/O tệp — đều định vị theo vị trí, không làm thay đổi offset của fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Siêu dữ liệu tệp
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Tính bền vững dữ liệu
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC trên macOS, fsync trên Linux (data_only_fsync gọi fdatasync)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Khóa tệp tư vấn theo dải byte (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Sinh ngẫu nhiên mật mã — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Tất cả các lớp bọc đều mang `IntrinsicHint.RequiresPermission`; việc kiểm soát
quyền năng được thực thi bởi ngữ cảnh của bên gọi và các phép kiểm tra quyền năng
của trình biên dịch. Lỗi là **`OSError` có định kiểu** kèm mã nền tảng thô và
thông điệp đã bản địa hóa.

`random_bytes(buf)` điền đầy `buf` từ CSPRNG của nền tảng: các lời gọi syscall
`getrandom(2)` trực tiếp có thử lại khi gặp `EINTR` trên Linux,
`core.sys.darwin.libsystem.safe_getentropy` theo từng khối 256 byte trên macOS,
và `BCryptGenRandom` trên Windows.
`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` điều phối
qua `@intrinsic("sys_getentropy", buf, len)` ở cả Tầng 0 và Tầng 1 AOT,
xác thực `0 <= len <= 256` và `buf` khác null khi `len > 0`. Ở Tầng 1 AOT,
`verum_sys_getentropy` lấy entropy từ OS theo bộ ba đích — Darwin `getentropy`
với `__error`, vòng lặp syscall nội tuyến `SYS_GETRANDOM` trực tiếp trên Linux
thử lại với `-EINTR`, Windows `ProcessPrng`, và `-ENOSYS` trên các đích không hỗ trợ —
không có cơ chế dự phòng điền số 0 và không dùng libc ngoài các ABI hệ điều hành đã được tài liệu hóa.

## Căn chỉnh trang {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## Bộ nhớ hệ điều hành {#os-memory}

Cấp phát OS trực tiếp đa nền tảng trong `core.sys.common` (được hậu thuẫn bởi `mmap` /
`VirtualAlloc`, bỏ qua CBGR):

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

Các hàm này làm nền cho bộ cấp phát phân đoạn trong `mem`. Các lời gọi bảo vệ và
tư vấn đặc thù nền tảng (`mmap`, `munmap`, `mprotect`, `madvise` trên Linux/Darwin;
`VirtualAlloc`, `VirtualFree`, `VirtualProtect` trên Windows) nằm trong
`core.sys.linux.mem`, `core.sys.darwin.libsystem` và `core.sys.windows.kernel32`.

---

## Luồng và TLS {#threads-and-tls}

Các trình trợ giúp luồng và CPU đa nền tảng được xuất từ `core.sys`:

```verum
public fn get_thread_id() -> UInt64          // TID gốc của OS (core.sys.common)
public fn num_cpus() -> Int                  // số lượng CPU đang hoạt động (core.sys)
```

Việc tạo luồng và đồng bộ hóa cấp thấp của OS nằm trong các mô-đun đặc thù theo đích:

| Mô-đun nền tảng | Kiểu luồng & trình trợ giúp | Kiểu đồng bộ hóa |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (bí danh của `LinuxThread`), `ThreadFn`, `ThreadError`, `spawn` (được `core.sys` tái xuất thành `spawn_thread`), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (bí danh của `DarwinThread`), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (các bí danh không tiền tố `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` được tái xuất bởi `core.sys.windows`) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (lưu trữ cục bộ theo luồng) {#tls-thread-local-storage}

Các mô-đun khởi tạo TLS theo từng nền tảng (`core.sys.linux.tls`, `core.sys.darwin.tls`,
`core.sys.windows.tls`) quản lý khối điều khiển theo luồng (`ThreadControlBlock`
/ `DarwinThreadControlBlock` / `WindowsThreadControlBlock`) thông qua `init_main_thread_tls`, `create_thread_tls`,
`cleanup_thread_tls`, `get_current_tcb`, `get_tid_fast` và `check_stack_guard`,
cùng với các thao tác khe ngữ cảnh theo luồng (`ctx_get`, `ctx_set`, `ctx_clear`,
`ctx_push`, `ctx_pop`). Trên Linux, `core.sys.linux.tls` đọc và ghi các trường TCB
thông qua các hàm nội tại TLS runtime tầng thấp (`tls_read_ptr`, `tls_write_ptr`,
`tls_read_i32`, `tls_write_i32`, `tls_read_usize`, `tls_write_usize`).

---

## Hệ thống ngữ cảnh (lưu trữ V-LLSI) {#context-system-v-llsi-storage}

Hệ thống `using` / `provide` động lưu trữ các ràng buộc của nó trong các khe ngữ cảnh
TLS theo từng luồng (`MAX_CONTEXT_SLOTS = 256`, `CONTEXT_STACK_DEPTH = 8`), được hậu thuẫn
bởi các hàm nội tại khe và khung của VBC/AOT (`ctx_slot_get_pointer`,
`ctx_slot_set_pointer`, `ctx_slot_clear`, `context_frame_push`, `context_frame_pop`).

```verum
public type SysContextError is
    | SlotNotFound { slot: UInt8 }
    | SlotOverflow { slot: UInt8 }
    | StackOverflow { depth: Int }
    | TlsNotInitialized
    | InvalidSlot { slot: Int }
    ;

public fn ctx_get(slot: UInt8) -> Maybe<&unsafe Byte>;
public fn ctx_get_mut(slot: UInt8) -> Maybe<&unsafe Byte>;
public fn ctx_set(slot: UInt8, value: &unsafe Byte);
public fn ctx_has(slot: UInt8) -> Bool;
public fn ctx_clear(slot: UInt8);
public fn ctx_push_frame() -> Result<&unsafe Byte, SysContextError>;
public fn ctx_pop_frame();
```

Mã người dùng tương tác với cơ chế này thông qua `provide` / `using` — xem
[Ngôn ngữ → hệ thống ngữ cảnh](/vi/docs/language/context-system).

### `core.sys.context_ops` — bề mặt V-LLSI TLS + DI thô {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Các lớp bọc mỏng trong `core.sys.context_ops` nằm thấp hơn một tầng so với
API `ctx_*` có định kiểu ở trên. Chúng nhận một khe hoặc `type_id` đánh khóa bằng `Int`
thô và truyền thẳng xuống hàm nội tại trình thông dịch / AOT bên dưới. Chỉ sử dụng
bề mặt này từ mã triển khai runtime; mã người dùng nên dùng họ hàm `ctx_*` có định kiểu.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // trần arena theo luồng của V-LLSI

public fn tls_get(slot: Int) -> Int                    // đọc khe TLS
public fn tls_set(slot: Int, value: Int)               // ghi khe TLS

public fn context_provide(type_id: Int, value: Int)    // đẩy giá trị DI
public fn context_get(type_id: Int) -> Int             // provide gần nhất cho type_id
public fn context_end(type_id: Int)                    // lấy ra provide gần nhất

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // lấy đỉnh ngăn xếp (Tầng 1 gọi callback)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // cắt ngăn xếp về độ sâu depth
```

#### Khế ước Tầng 0 so với Tầng 1 {#tier-0-vs-tier-1-contract}

| Thao tác | Tầng 0 (trình thông dịch) | Tầng 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | khứ hồi qua `state.context_stack` | khứ hồi qua TCB theo luồng |
| `context_provide` / `context_get` / `context_end` | khứ hồi qua `state.context_stack` | khứ hồi qua TCB theo luồng |
| `defer_register` / `defer_run_to` / `defer_depth` | duy trì ngăn xếp `(fn_id, arg)` — theo dõi độ sâu chính xác | duy trì ngăn xếp + điều phối callback dọn dẹp |
| `defer_execute` (gọi callback) | **không được gọi** — trình thông dịch không thể tổng hợp điều phối `fn(Int) -> Int` gián tiếp | được gọi thông qua cơ chế call-frame |

Dưới Tầng 0, các hàm nội tại theo dõi V-LLSI TLS, ngữ cảnh và ngăn xếp defer
định tuyến qua ngăn xếp ngữ cảnh của trình thông dịch; việc điều phối callback `defer_execute`
thực thi ở mức gốc trong Tầng 1 AOT. Xem `core-tests/sys/context_ops/` để biết bộ kiểm thử tuân thủ.

---

## Kiểu giá trị — `sys.io_engine` {#value-types-sys-ioengine}

Các kiểu giá trị kiểu tinh chỉnh được sử dụng bởi giao thức bộ máy I/O bên dưới.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // luôn không âm
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### Hàm khởi tạo và hàm truy cập `EngineDuration` {#engineduration-constructors-and-accessors}

| Hàm khởi tạo | Trả về |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 năm) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (giới hạn 1 năm) |

| Hàm truy cập | Trả về |
|---|---|
| `d.as_nanos()` | `d.0` (đồng nhất) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | chặn trên tại `EngineDuration.MAX` |
| `d.saturating_sub(other)` | chặn dưới tại `EngineDuration.ZERO` |
| `d.to_timespec()` | phép chiếu sang `timespec` của POSIX |

### Vị từ `Fd` {#fd-predicates}

| Phương thức | Ngữ nghĩa |
|---|---|
| `Fd.INVALID` | giá trị canh gác `Fd(-1)` |
| `f.as_raw()` | hàm truy cập `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (hoảng loạn khi không hợp lệ) |

### Bộ mô tả chuẩn {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## Bộ máy I/O {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // triển khai mặc định trên `wait`
    fn wait(&mut self, results: &mut [CompletionResult],
            min_complete: UInt32, timeout: Maybe<EngineDuration>)
        -> Result<Int{>= 0}, EngineIoError>;
    fn wake(&self) -> Result<(), EngineIoError>;
    fn flush(&mut self) -> Result<(), EngineIoError>;
    pure fn pending(&self) -> UInt32;
    pure fn has_pending(&self) -> Bool;
    pure fn is_open(&self) -> Bool;
    fn shutdown(&mut self) -> Result<(), EngineIoError>;
}

// Các trường payload trên các biến thể CompletionOp có phạm vi `public(in core.sys)`.
type CompletionOp is
    | Read  { fd: ValidFd, buf: &mut [Byte], offset: Int64{>= -1} }
    | Write { fd: ValidFd, buf: &[Byte], offset: Int64{>= -1} }
    | ReadV { fd: ValidFd, iovecs: &[IOVec] }
    | WriteV { fd: ValidFd, iovecs: &[IOVec] }
    | Accept { fd: ValidFd, addr: &mut RawSocketAddr }
    | Connect { fd: ValidFd, addr: &RawSocketAddr }
    | Recv { fd: ValidFd, buf: &mut [Byte], flags: Int32 }
    | Send { fd: ValidFd, buf: &[Byte], flags: Int32 }
    | RecvMsg { fd: ValidFd, msg: &mut MsgHdr, flags: Int32 }
    | SendMsg { fd: ValidFd, msg: &MsgHdr, flags: Int32 }
    | Close { fd: Fd }              // Fd, không phải ValidFd — có thể đã đóng rồi
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // thẻ của chính bên gọi, được phản hồi lại
    result: Int32,                  // âm = errno
    flags: UInt32,
};

implement CompletionResult {
    pure fn success(user_data: UInt64, bytes: BytesTransferred) -> CompletionResult;
    pure fn error(user_data: UInt64, errno: ErrnoCode) -> CompletionResult;
    pure fn is_success(&self) -> Bool;
    pure fn is_error(&self) -> Bool;
    pure fn user_data(&self) -> UInt64;
}

type BytesTransferred is UInt32;
type ErrnoCode is Int32 { > 0 };    // tinh chỉnh: errno không bao giờ <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Sử dụng `submit_one(op, user_data)` để chuyển một thao tác tới trình điều khiển.
Đối với một lô, `submit(ops)` mượn một lát cắt khả biến gồm các thao tác và thẻ hoàn tất
tương ứng. `OpBatch.submit_to` cần một lô khả biến. Phương thức `as_slice()` của nó
cung cấp quyền truy cập chỉ đọc để kiểm tra.

Trình điều khiển xử lý lô theo đúng thứ tự. Số đếm thành công xác định tiền tố đã được
chấp nhận. Nếu thao tác đầu tiên thất bại, trình điều khiển trả về lỗi. Hãy giữ từng bộ đệm
đã được chấp nhận còn sống cho đến khi thao tác của nó hoàn tất hoặc việc hủy bỏ được xác nhận.
Hãy giữ các bộ đệm có thể ghi ở trạng thái độc quyền trong toàn bộ khoảng thời gian đó.
Chỉ riêng phép mượn khả biến tại thời điểm nộp không cưỡng chế được vòng đời của một thao tác đang chờ xử lý.

`op_timeout(ts)` nhận `TimeSpec` hai trường theo giá trị.

Trên Darwin, hai thao tác rỗng (no-op) có thể mang cùng một thẻ 64-bit. Mỗi thao tác tạo ra một
kết quả hoàn tất không byte riêng biệt, và `user_data()` trả về thẻ gốc. Cùng một lệnh `wait`
có thể thu thập một kết quả tức thì và một sự kiện bộ định thời của hạt nhân. Hoàn tất đọc và ghi
tổng quát trên Darwin vẫn sử dụng thông báo sẵn sàng (readiness notifications). Hãy sử dụng các
API đọc và ghi bộ mô tả khi bạn cần số byte đã truyền.

`create_io_engine` nhận độ sâu hàng đợi và trả về `some E: IOEngine`.

Lựa chọn theo nền tảng:

- **Linux**: `IoUringDriver` (dự phòng: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` và `op_write(fd, buffer, offset)` bảo toàn độ lệch byte có dấu.
Truyền `-1` để tiếp tục từ vị trí tệp hiện tại, `0` để bắt đầu từ đầu tệp, hoặc một độ lệch
dương cho I/O định vị. Cả hai hàm khởi tạo đều từ chối các độ lệch nhỏ hơn `-1`.

Trên macOS, `KqueueDriver.add_read_oneshot(fd, token)` đăng ký một thông báo sẵn sàng duy nhất.
`add_timer(id, milliseconds, token, oneshot)` đăng ký một bộ định thời.
`poll(0)` trả về ngay lập tức, timeout dương được đo bằng mili-giây, và timeout âm chờ vô thời hạn.
Đọc `get_event(i)` với các chỉ số nhỏ hơn số đếm trả về. Kết quả hoàn tất mang thẻ 64-bit ban đầu.
`close()` giải phóng bộ mô tả và việc hủy (drop) một trình điều khiển đang sống cũng đóng nó.
Một bộ mô tả đã sẵn sàng đọc vẫn cần một thao tác đọc để truyền các byte của nó.

`create_io_engine` chuyển đổi các lỗi khởi tạo backend thành `EngineIoError`.
Dùng `EngineIoError.from_os(error)` cho một `OSError`, hoặc
`EngineIoError.from_os_code(code)` cho một mã `Int` gốc từ nền tảng đích biên dịch.
Không phép chuyển đổi nào thu hẹp mã về `Int32`.

Các phân loại đã biết giữ nguyên cấu trúc; các lỗi không có phân loại khả chuyển sẽ giữ lại
mã OS và thông điệp chẩn đoán trong `Other`. Linux thử dùng epoll khi khởi tạo io_uring
thất bại và trả về lỗi epoll nếu phương án dự phòng đó cũng thất bại. Hàm khởi tạo không
giữ lại cả hai lỗi.

Các bộ chuyển đổi này diễn giải mã errno hoặc WinError, không phải giá trị NTSTATUS.
Đường dẫn hoàn tất IOCP trên Windows vẫn cần bản dịch NTSTATUS đúng đắn và số đếm byte hoàn tất
đầy đủ độ rộng; việc hỗ trợ phân loại lỗi khả chuyển không chứng minh cho tính đúng đắn của
backend hoàn tất đó.

---


## Bộ theo dõi hệ thống tệp — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Theo dõi hệ thống tệp gốc theo sự kiện trên cơ chế hạt nhân của từng nền tảng:

| Nền tảng | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (các syscall trực tiếp `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

Độ trễ dưới mức mili-giây, điều khiển bởi hạt nhân; không có chi phí thăm dò (polling).

```verum
public type FsEventKind is
    | Created
    | Modified
    | Deleted
    | Renamed
    | AttribChanged;

public type FsEvent is {
    path: Text,
    kind: FsEventKind,
}

@must_consume
public type FsWatcher is { inner: FsWatcherImpl };

implement FsWatcher {
    /// Mở một trình theo dõi mới. Trả về `Err` khi backend gốc
    /// không khả dụng hoặc không thể khởi tạo.
    public fn new() -> Result<FsWatcher, Text>;

    /// Thêm một đường dẫn vào tập theo dõi. Có thể thêm cùng một đường dẫn
    /// nhiều lần; sự kiện kích hoạt một lần cho mỗi lượt đăng ký.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Gỡ bỏ một lượt theo dõi đã thêm trước đó. Gỡ bỏ đường dẫn chưa từng
    /// được thêm vẫn trả về `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Chờ (các) sự kiện tiếp theo. DANH SÁCH RỖNG có nghĩa là hết thời gian chờ
    /// (timeout), không phải lỗi. Timeout tính bằng mili-giây; `-1` chặn
    /// vô thời hạn.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Không có `.watch()`, không có `.recv()` và không có `.recv_with_timeout()` — tập
theo dõi được quản lý bằng `add`/`remove` và các sự kiện được rút ra bởi `wait`,
trả về một DANH SÁCH vì một lần đánh thức hạt nhân có thể mang theo nhiều sự kiện.
Chờ có giới hạn là `wait(ms)`; chờ chặn vô hạn là `wait(-1)`.

:::caution{title="Giới hạn của trình thông dịch Tầng 0"}
`FsWatcher.new()` hoảng loạn dưới trình thông dịch trước khi bất kỳ hoạt động hệ
thống tệp nào diễn ra:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Các kiểu đều ổn — `FsEventKind` và `FsEvent` khởi tạo, khớp mẫu và khứ hồi bình
thường — và phần còn lại của tầng `sys` xung quanh nó cũng vậy, điều này khiến
lỗi rất dễ bị bỏ sót: việc đọc và ghi tệp qua `io.file` vẫn hoạt động trong cùng
một chương trình. Chữ ký ở trên là những gì `core/` khai báo, và là thứ mà bản dựng
AOT biên dịch theo; việc thực thi trực tiếp `FsWatcher.new()` trên trình thông dịch
không được hỗ trợ.
:::

---

## Khóa tệp theo dải byte — `sys.locking` {#byte-range-file-locks-sys-locking}

Lớp bọc định kiểu cấp cao xung quanh các hàm gốc theo từng nền tảng `fcntl`
(`F_OFD_SETLK` trên Linux, `F_SETLK` trên Darwin) và `LockFileEx` (Windows) trong
`sys.common`. Bề mặt hướng tới người dùng thể hiện vòng đời thông qua một
`LockHandle` kiểu affine tiêu thụ chính receiver của nó khi gọi `unlock`, ngăn ngừa
rò rỉ khóa trên bộ mô tả tệp bên dưới.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = "từ start đến hết tệp (EOF)"
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);

public type affine LockHandle is { /* ... */ };

public fn try_lock(fd: FileDesc, region: LockRegion, kind: FileLockKind)
    -> Result<LockHandle, LockError>;
public fn unlock(mut handle: LockHandle) -> Result<(), LockError>;
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

Giao thức khóa 5 trạng thái của SQLite (SHARED / RESERVED / PENDING /
EXCLUSIVE) được xây dựng trên các hàm gốc này trong
`core.database.sqlite.native.l0_vfs.locking`. Chỉ mang tính tư vấn (advisory-only)
trên POSIX; bắt buộc trên Windows; NFS không được hỗ trợ (`try_lock` trả về
`LockError.IoFailure` trên các hệ thống tệp không được hỗ trợ).

---

## Lưu trữ bền vững an toàn khi sập nguồn — `sys.durability` {#crash-safe-persistence-sys-durability}

Bề mặt tái xuất đặt tên theo chủ đích trên các hàm gốc về tính bền vững trong
`sys.common`. Bên gọi ưu tiên `mount core.sys.durability.{full_fsync, sync_directory}`
thay vì chọc vào không gian tên chung hỗn hợp, nhờ đó chủ đích được thể hiện rõ
tại vị trí import.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Các backend theo từng nền tảng:

| Nền tảng | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | syscall trực tiếp `fsync(fd)` | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (đẩy bộ đệm ghi của đĩa xuống vật lý, mạnh hơn `fsync` thông thường) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | không làm gì (no-op; NTFS ghi nhật ký cập nhật thư mục đồng bộ) |

Được sử dụng bởi [`core.database`](/vi/docs/stdlib/database) giữa thao tác đẩy khung WAL
và tạo điểm kiểm tra (checkpoint), và bởi [`core.io`](/vi/docs/stdlib/io) cho cơ chế
lưu trữ bền vững ghi-và-đổi-tên nguyên tử.

---

## Khởi tạo {#initialization}

```verum
fn verum_init() -> Result<(), InitError>;
fn verum_shutdown();
fn is_initialized() -> Bool;

fn init_thread() -> Result<(), InitError>;
fn cleanup_thread();

type InitError is
    | TlsFailed { reason: Text }
    | ContextFailed { reason: Text }
    | AllocatorFailed { reason: Text }
    | PanicHandlerFailed { reason: Text }
    | AlreadyInitialized
    | NotInitialized
    ;

implement InitError { fn message(&self) -> Text; }

// `SysInitPanicInfo` mang vị trí dưới dạng ba trường đơn giản
// thay vì một `SourceLocation`. Không có thread id.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` không nhận tham số và tuần tự khởi tạo TLS, hệ thống ngữ cảnh,
bộ cấp phát CBGR và trình xử lý hoảng loạn (`verum_shutdown()` tháo dỡ chúng
theo thứ tự ngược lại). Các nhánh lỗi nêu tên hệ thống con đã thất bại khi khởi động,
mỗi nhánh kèm một `reason`. Hàm `panic_impl` không bao giờ trả về.

Hàm không an toàn `core.sys.init.set_panic_handler` nhận một callback.
Callback này nhận `&SysInitPanicInfo`, trả về `()` và tuyệt đối không được hoảng loạn.
Trình biên dịch kiểm tra rằng callback chạy đồng bộ và việc hủy (drop) mọi giá trị
bị bắt giữ (captured value) đều có thể hoàn tất mà không bị tạm ngừng.

Một hàm bọc nhận một `fn(&SysInitPanicInfo)` tùy ý sẽ làm mất đảm bảo về các giá trị
bị bắt giữ. Việc chuyển tiếp tham số đó tới `set_panic_handler` sẽ thất bại ngay cả
bên trong khối `unsafe`. Hãy truyền trực tiếp một hàm đồng bộ có tên hoặc đăng ký một
closure nơi trình biên dịch có thể kiểm tra các giá trị nó bắt giữ.

---

## Thao tác thời gian — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` là tầng mức syscall mà [`core.time`](/vi/docs/stdlib/time)
nằm bên trên. Hai kiểu bản ghi và một bề mặt hàm tự do nhỏ định tuyến vào ba hàm thô
được gắn `@intrinsic` (`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`,
`__time_now_ms_raw`) với runtime được triển khai trong
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`
(trình thông dịch / Tầng 0) và `crates/verum_codegen/src/llvm/platform_ir.rs`
(AOT / Tầng 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Phương thức | Trả về | Ngữ nghĩa |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Đọc đồng hồ đơn điệu — không âm, không giảm qua các lần gọi tuần tự. POSIX `clock_gettime(CLOCK_MONOTONIC)` / tương đương. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, biểu diễn dưới dạng Duration. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Hàm khởi tạo | Trả về |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| Hàm truy cập | Trả về |
|---|---|
| `d.as_nanos()` | `d.nanos` (đồng nhất) |
| `d.as_micros()` | `d.nanos / 1_000` (cắt phần dư số nguyên về phía 0) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

Chuỗi hàm truy cập tạo thành một phép tinh chỉnh: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Hàm tự do {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // ngủ trong d.nanos
public fn sleep_ms(ms: Int)              // ngủ trong ms mili-giây
public fn sleep_secs(s: Int)             // ngủ trong s giây
public fn wall_clock_ms() -> Int         // mili-giây kể từ Unix epoch (đồng hồ tường)
```

### Tuân thủ & giới hạn đã biết {#conformance-open-defects}

Xem [bảng trạng thái mô-đun bên dưới](#module-status) để biết phạm vi theo từng mô-đun.
Cả API số học (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) và API đồng hồ
(`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) đều vượt qua kiểm thử
dưới trình thông dịch và AOT.

---

## Thao tác tệp — `sys.file_ops` {#file-operations-sys-fileops}

Lớp đệm mỏng phía Verum trên các syscall tệp POSIX chuẩn. Kiểu newtype `OpenMode`
đóng gói các mẫu bit cờ `O_*` chuẩn để bên gọi không phải nhập trực tiếp các hằng số
đặc thù nền tảng.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None khi gặp ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true khi thành công
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false khi không tồn tại
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // giá trị canh gác -1
```

Khế ước lỗi ở tầng này chủ đích có tính mất mát thông tin — bên gọi nhận được một
`Maybe` hoặc `Bool` và tự tra cứu `errno` riêng nếu cần lan truyền lỗi có cấu trúc.
`core.io.fs` là hình dạng tầng cao hơn đưa lỗi qua `Result<T, OSError>`.

---

## Thao tác tiến trình — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" khi stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` và `arg_count()` phơi bày cùng một lời gọi như `core.base.env`.
Sử dụng `core.base.env.arg(i)` cho truy cập theo chỉ số có tùy chọn. Sử dụng
`arg_unchecked(i)` khi bên gọi đã xác lập `0 <= i < arg_count()`.
Một chỉ số ngoài phạm vi sẽ dừng thực thi.

Điểm vào tầng thấp `init_process_args(argc, argv)` trong `core.sys.common` và
API chuyển tiếp `core.base.env` của nó là không an toàn (unsafe).
Nó nhận bảng tham số `*const *const Byte` thuộc sở hữu của hệ điều hành, không phải
một tham chiếu được quản lý. Bên gọi phải khởi tạo nó một lần trước khi bắt đầu các
luồng khác và giữ bảng đó cùng các chuỗi kết thúc bằng NUL của nó tồn tại suốt vòng
đời tiến trình. Các hàm lấy tham số và môi trường thô bảo toàn khế ước sở hữu đó;
chúng không kéo dài vòng đời của một bộ đệm cục bộ. Trên macOS,
`core.sys.darwin.libsystem.process_environment()` đọc bảng môi trường của tiến trình;
bên gọi phải đồng bộ hóa việc truy cập với các thay đổi đối với môi trường đó.

---

## Khởi tạo tiến trình gốc an toàn khi fork — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

Triển khai trực tiếp qua syscall `pipe` + `fork` + `dup2`/`dup3` + `execve`
cho Linux và macOS (không libc, không shim C), làm nền cho `core.io.process`
và `core.shell`. Để giữ an toàn tuyệt đối với tín hiệu bất đồng bộ sau `fork()`,
tiến trình cha tạo sẵn một khối byte `argv` kết thúc bằng NUL liên tiếp và
bảng con trỏ trước khi fork; tiến trình con không bao giờ cấp phát, chiếm khóa,
hay chạm vào TLS của runtime, mà thoát trực tiếp bằng `_exit(127)` / `exit_group(127)`
nếu `dup` hoặc `execve` thất bại.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // -1 nếu không dùng pipe
    public stdout_fd: Int,   // -1 nếu không dùng pipe
    public stderr_fd: Int,   // -1 nếu không dùng pipe
};

public fn native_spawn(
    program: &Text,
    args: &List<Text>,
    capture_stdin: Bool,
    capture_stdout: Bool,
    capture_stderr: Bool,
) -> Result<SpawnResult, Text>;

public fn native_kill(pid: Int, sig: Int) -> Result<(), Text>;
public fn native_fd_write_all(fd: Int, data: &[Byte]) -> Result<Int, Text>;
public fn native_fd_read_chunk(fd: Int, max: Int) -> Result<List<Byte>, Text>;
```

`native_fd_write_all` và `native_fd_read_chunk` hoạt động trên các bộ đệm
ngăn xếp 4096 byte và tự động thử lại khi gặp `EINTR`. Trên Windows, cả bốn hàm
đều trả về `Result.Err(...)` hướng dẫn bên gọi dùng `core.io.process`.

---

## Nguyên thủy tín hiệu — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal` (Vòng 3) sở hữu kiểu dữ liệu đại số đa nền tảng `Signal`
(18 biến thể POSIX với các phương thức thuần túy `to_raw`, `from_raw`, `name`, và `is_catchable`),
điều khiển chế độ xử lý thô (`ignore_signal`, `reset_signal`, `raise_signal`),
`SignalFlag` nguyên tử, các callback tiến trình tự động không bắt giữ biến (`on_signal`),
các đăng ký theo phạm vi có bắt giữ biến (`affine SignalRegistration`), và
phân loại lỗi 6 biến thể `SignalError`. Bộ theo dõi hạt nhân theo nền tảng nằm trong
`core.sys.linux.signal_watch.SignalWatch` và
`core.sys.darwin.signal_watch.SignalWatch`.

Xem **[`core.signal`](/vi/docs/stdlib/signal)** để biết bảng số hiệu tín hiệu đầy đủ,
kiến trúc ba tầng (`core.sys.signal` → `core.signal` → `core.shell.signal`), và
các ví dụ sử dụng bất đồng bộ.

---

## TCP / UDP thô — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Các kiểu socket dự phòng chỉ dùng qua FFI. API phong phú hướng người dùng nằm trong
[`core.net.tcp` / `core.net.udp`](/vi/docs/stdlib/net) — `RawTcpStream`,
`RawTcpListener`, `RawUdpSocket` ở đây là các hình dạng thô mà mã người dùng KHÔNG NÊN
dùng trừ khi chủ đích đi vòng qua ranh giới bất đồng bộ IoEngine (ví dụ: trong các bộ
harness kiểm thử tầng thấp).

```verum
public type RawTcpStream is { fd: Int };
implement RawTcpStream {
    public fn connect(host: Text, port: Int) -> Maybe<RawTcpStream>;
    public fn send(&self, data: Text) -> Int;
    public fn recv(&self, max_len: Int) -> Text;
    public fn close(&self);
    public fn raw_fd(&self) -> Int;
}

public type RawTcpListener is { fd: Int };
implement RawTcpListener {
    public fn bind(port: Int) -> Maybe<RawTcpListener>;
    public fn accept(&self) -> Maybe<RawTcpStream>;
    public fn close(&self);
    public fn raw_fd(&self) -> Int;
}

public type RawUdpSocket is { fd: Int };
implement RawUdpSocket {
    public fn bind(port: Int) -> Maybe<RawUdpSocket>;
    public fn send_to(&self, data: Text, host: Text, port: Int) -> Int;
    public fn recv(&self, max_len: Int) -> Text;
    public fn close(&self);
}
```

Tiền tố tên `Raw*` là bắt buộc — trước khi đổi tên, các tên trần
`TcpStream` / `TcpListener` / `UdpSocket` đã âm thầm che khuất
API `core.net.*` phong phú và làm hỏng việc tra cứu phương thức `addr.port()`.

---

## Trạng thái mô-đun {#module-status}

Mỗi mô-đun `core.sys.*` mang một trạng thái tuân thủ tường minh để bạn có thể
thấy phần nào của bề mặt đã được kiểm thử tuân thủ và phần nào vẫn còn một phần.
Trạng thái là bảng chân lý trên bề mặt API của mô-đun được thực hành bởi
`core-tests/sys/<module>/` dưới cả `verum test --interp` (trình thông dịch VBC Tầng 0)
và `verum test --aot` (LLVM AOT Tầng 1).

| Trạng thái | Ý nghĩa |
|---|---|
| **complete** | Mọi thứ mà **stable** yêu cầu, cộng với ngưỡng bao phủ mà danh mục tuân thủ đặt ra cho mức điểm cao nhất: các định luật đại số được ghim bởi kiểm thử thuộc tính, tích hợp chéo thư viện chuẩn đã được kiểm chứng, và các phát hiện kiểm tra của mô-đun đã được xử lý hoặc định tuyến. Một mô-đun **stable** thăng hạng lên **complete** khi những yếu tố đó hoàn tất — hai mức này không đồng nghĩa. |
| **stable** | Mọi phương thức công khai đều đã được kiểm thử tuân thủ. Các định luật đại số được ghim bởi kiểm thử thuộc tính vét cạn hoặc trên miền lớn. Tích hợp chéo thư viện chuẩn đã được kiểm chứng. Trình thông dịch và AOT thống nhất trên mọi bài kiểm thử. An toàn để phụ thuộc trong môi trường production. |
| **partial** | Một tập con của API công khai đã được kiểm thử tuân thủ. Phần còn lại được kiểm thử trong `regression_test.vr` thông qua các bài kiểm thử gắn `@ignore` (hoặc kiểu giải pháp tạm) ghim các khiếm khuyết cụ thể đang chặn độ bao phủ. Bề mặt API không bị bỏ qua là an toàn; mọi thứ khác được ghi nhận theo từng mô-đun dưới mục "Khiếm khuyết mở". |
| **regression-only** | Mô-đun bị chặn bởi các khiếm khuyết ở tầng thư viện chuẩn thượng nguồn / ngôn ngữ. Các bài kiểm thử API công khai vẫn bị vô hiệu hóa; chỉ các bài hồi quy gắn `@ignore` khóa các hình dạng khiếm khuyết. Không sử dụng trong production. |
| **undocumented** | Tài liệu trong bản tham chiếu này là nguồn chính thức, và mô-đun không được định tuyến qua bộ kiểm thử tuân thủ `core-tests/`. Trang hiện tại là bản chụp cố gắng tốt nhất của mã nguồn; nó có thể trôi lệch so với hành vi runtime. |
| **unverified** | Bộ kiểm thử tuân thủ chưa được chạy đối với mô-đun này, vì vậy không có mục nào trên hàng của nó là một phép đo. Khác với **undocumented**: mô-đun CÓ được định tuyến vào `core-tests/`, nhưng chưa có kết quả nào được ghi nhận kể từ lần kiểm tra tính sống bắt đầu yêu cầu điều đó. |

| Mô-đun | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — bề mặt mức kiểu đã được bao phủ: `PAGE_SIZE`, các trình trợ giúp căn chỉnh trang, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` và các họ hằng số `ACCESS_*` / `SEEK_*` / `F_*LCK`, cùng các giới hạn khe ngữ cảnh. |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — phân loại 15 biến thể khả chuyển `OSErrorKind` được bao phủ trực tiếp dưới trình thông dịch; phân loại mã theo từng đích (`native_error_kind`, `native_error_message`) được kiểm chứng gián tiếp qua `core-tests/sys/common`. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — các bộ kiểm thử đơn vị, thuộc tính và hồi quy bao phủ mọi bí danh C ABI (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) khứ hồi qua phép khởi tạo kiểu newtype bộ (tuple-newtype) và các giá trị canh gác `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy bao phủ bit đơn, mặt nạ, mặt nạ trường và khứ hồi trích-chèn, bao gồm cả các lời gọi hàm tự do chéo mô-đun. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — các biến thể và điều phối `BarrierKind`, `compiler_barrier`/`dmb`, các định luật trường bit `MemoryFlags`, và `MemoryRegion.end`/`.contains` vượt qua dưới `--interp`. Các hằng số `MemoryFlags` và các đường dẫn ánh xạ phần cứng `MmioRegister<T, MODE>` / `VerifiedRegister` vẫn ở mức một phần. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` hỗ trợ cập nhật trạng thái không chặn, mượn độc quyền và phát hiện cập nhật thất bại. `CriticalSection` trên máy chủ để mặt nạ ngắt phần cứng dưới quyền kiểm soát của OS. [Bộ kiểm thử tuân thủ interrupt](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — cả API số học (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) và API đồng hồ (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) đều vượt qua dưới `--interp` và `--aot`. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — các mẫu bit `OpenMode` (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), các ràng buộc chuẩn `core.intrinsics.runtime.os.{__file_*_raw}`, và các giá trị canh gác lỗi thiếu đường dẫn đã được bao phủ; tích hợp đọc/ghi thư mục tạm trực tiếp vẫn ở mức một phần. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — tên chuẩn `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, tránh che khuất `core.net.*`), khứ hồi fd, và `connect` trả về `None` trên các cổng không định tuyến được đã được bao phủ. Khứ hồi socket trực tiếp vẫn tạm hoãn chờ cặp fixture. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0`, đoản mạch fd không hợp lệ của `SysChild`, và tính nhất quán `args`/`arg_count` đã được bao phủ; tích hợp `spawn`/`run` trực tiếp vẫn ở mức một phần. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — Các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy. Khởi tạo bản ghi SpawnResult + đồng nhất phép chiếu mọi trường qua 8 cấu hình bắt giữ (bộ ba Bool 2^3); tính rời rạc của giá trị canh gác fd -1 với các fd hợp lệ; phân tam pid fork(2) qua ADT ForkOutcome tùy chỉnh; lặp đội hình SpawnResult × List<SpawnResult> + phễu lỗi Result<SpawnResult, Text> + điều phối CaptureMode 4 biến thể + nâng Maybe<SpawnResult>. Bề mặt syscall trực tiếp (native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk) + đường dẫn Windows tạm hoãn. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, tính bền vững của `tls_set`/`tls_get` qua các lần trả về hàm bọc, bộ ba DI `context_provide`/`context_get`/`context_end`, và theo dõi `defer_depth` đều đạt dưới `--interp`; gọi callback `defer_execute` vẫn chỉ có trên Tầng 1 AOT. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — trình thông dịch macOS phân phối tín hiệu thực tới các callback của tiến trình và các đăng ký theo phạm vi. Tệp thực thi macOS gốc cũng hỗ trợ các chế độ xử lý bỏ qua (ignored) và mặc định (default). [Xử lý tín hiệu](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — Đã ghim FsEventKind 5 biến thể (Created/Modified/Deleted/Renamed/AttribChanged) + triển khai Clone + khứ hồi bản ghi FsEvent. Bộ tích hợp bổ sung điều phối 5 biến thể vét cạn + vị từ `is_content_mutation` (Created/Modified/Deleted so với Renamed/AttribChanged) + rút gọn `events.iter().filter(content_mutation).count()` trên List<FsEvent> + đồng nhất khứ hồi mẫu biến thể. FsWatcher.new() / add / remove / wait KHÔNG được bao phủ, và lý do không phải do thiếu fixture: `FsWatcher.new()` hoảng loạn dưới trình thông dịch với một stub chéo mô-đun chưa phân giải trước khi chạm tới bất kỳ hoạt động hệ thống tệp nào. Xem hộp cảnh báo ở trên. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — Đã ghim xuyên suốt đại số vành EngineDuration (tỉ lệ from/as, cộng/trừ bão hòa, định luật đồng nhất) + phân hoạch Fd (valid ↔ raw >= 0) + Fd.INVALID = -1 + bản ghi TimeSpec. Bộ tích hợp bổ sung saturating_add tại chặn MAX + khứ hồi EngineDuration ↔ TimeSpec qua các giá trị dưới giây phức hợp + phễu Fd × Maybe open(2) + mẫu tìm max EngineDuration qua fold trên List + nâng TimeSpec qua khớp mẫu Maybe. Khứ hồi giao thức IOEngine + CompletionOp 16 biến thể + xác thực tinh chỉnh Port/BoundPort + RawSocketAddr V4/V6 tạm hoãn. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — Đã ghim InitError 6 biến thể (TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized) + các định luật Eq (phản xạ / đối xứng / nhận biết payload) + nội dung .message. `verum_init` / `verum_shutdown` / `panic_impl` tạm hoãn (thời điểm khởi động + kết thúc; ngoài phạm vi kiểm thử trong tiến trình). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — Các hàm tái xuất đặt tên theo chủ đích (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) phân giải qua chuỗi `public mount core.sys.common.X`. Đã ghim phễu lỗi (`Result<(), OSError>` trên fd không hợp lệ) qua full_fsync + data_only_fsync với phép quét fd không hợp lệ. Khứ hồi đường dẫn thuận lợi + lát cắt byte CBGR cho pread/pwrite/sync_directory tạm hoãn. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — Các khế ước dữ liệu `FileLockKind`, `LockRegion` và `LockError` đã được bao phủ. Các định luật vùng bao gồm phản xạ, đối xứng, rời rạc, liền kề, chồng lấn một byte và giá trị canh gác EOF `-1`. Khứ hồi `try_lock`/`unlock` trực tiếp yêu cầu một fixture fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — các giá trị errno BSD chuẩn (`EAGAIN=35`, `EWOULDBLOCK` làm bí danh, `ENOENT=2` phổ quát), các vị từ phân loại với tính rời rạc, và kiểm tra toàn phần trên `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — các hằng số POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), đại số lũy thừa hai `PROT_*`, phân hoạch `SEEK`, các cờ đặc thù Darwin (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`), và `safe_getentropy` qua `@intrinsic("sys_getentropy", buf, len)`. Các lớp bọc FFI trực tiếp còn lại ở mức một phần. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), lũy thừa hai 3-bit `VM_PROT_*` (`DEFAULT=READ\|WRITE=3`, `ALL=7`), và kiểm tra độ rộng `KernReturn(Int32)`. Mach FFI trực tiếp tạm hoãn. |
| **`darwin/thread`** | **partial** | Trên macOS gốc, `DarwinThread.spawn` chạy một callback đồng bộ trên một pthread mới với TLS riêng. Bên gọi phải giữ đối số mờ (opaque) hợp lệ trong khi worker sử dụng nó. `join()` trả về kết quả của worker, và lần join thứ hai trả về `DarwinThreadError.AlreadyJoined`. Callback có bắt giữ biến trả về `DarwinThreadError.CapturedCallback` trước khi tạo luồng. Trình thông dịch báo cáo rằng thực thi pthread cô lập không được hỗ trợ. [Bộ kiểm thử tuân thủ](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — các hằng số `CLOCK_*_ID` (`MONOTONIC=6`, khác với `1` của Linux), tính phân biệt từng đôi một, và giới hạn dải hạt nhân. Các trình đọc đồng hồ trực tiếp tạm hoãn. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — Mỗi pthread sở hữu một khối điều khiển được đặt sau một trang gốc được bảo vệ. `guard_page_size()` trả về kích thước trang do libSystem báo cáo. Phép tạo và tra cứu phơi bày con trỏ thô hợp lệ trên luồng đang gọi cho đến khi dọn dẹp hoặc thoát luồng. `get_tid_fast()` đọc ID luồng hạt nhân được lưu đệm từ ánh xạ đó. Nó trả về `None` trước khi khởi tạo và sau khi dọn dẹp. Khe ngữ cảnh bằng 0 đại diện cho ràng buộc rỗng. Bộ kiểm thử tuân thủ bao phủ kích thước trang, giới hạn khe và độ sâu, và tám biến thể của `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — các biến thể `DarwinIoDriverError` và `DarwinIoOpKind`, `from_errno`, `is_retryable`, và `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. Tính sẵn sàng được kiểm tra bằng ống dẫn (pipe) thực, bộ định thời một lần và một lượt đăng ký bị từ chối. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — tương đương đường dẫn bao quát qua `libsystem`, `mach`, `errno`, `tls`, `io`, `thread` và `time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (khác với `35` của Darwin), `EWOULDBLOCK≡EAGAIN`, tính phân biệt dãy POSIX thấp `1..=30`, và tính rời rạc vị từ. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), `MAP_*` đặc thù Linux (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`), và tính phân biệt từng đôi một. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — các ID đồng hồ Linux (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) và tính phân biệt từng đôi một. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — các hằng số vectơ phụ trợ `AT_*` (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) và các ID UID/EUID/GID/EGID liên tiếp. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — các cờ `CLONE_*` (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17`, và tính rời rạc lũy thừa hai từng đôi một. `clone(2)` trực tiếp tạm hoãn. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — các thao tác `arch_prctl` (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC`, và `MAX_CONTEXT_SLOTS=256`. TCB trực tiếp tạm hoãn. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — các hằng số và cờ bit `SETUP` / `ENTER` / `REGISTER` của `io_uring`. Vòng `io_uring` trực tiếp tạm hoãn. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — các hằng số ABI bất biến theo kiến trúc (`TIOCGWINSZ`, các thao tác `fcntl`, `FD_CLOEXEC`, `O_NONBLOCK`, cờ wait, các thao tác futex). Số hiệu `SYS_*` và `syscall6` thô tạm hoãn. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — số hiệu `SYS_*` của aarch64 (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, khối read/write liên tiếp, `SYS_FSYNC+1=SYS_FDATASYNC`). Các giá trị x86_64 được bảo vệ sau cfg. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — tính rời rạc `PROT_*`/`MAP_*`, `MAP_ANON≡MAP_ANONYMOUS`, phân loại `errno`, tính phân biệt `CLOCK_*`, và kiểm tra phân kỳ chéo nền tảng. Xác thực AOT yêu cầu đích Linux (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — ADT `BpfError` 8 biến thể (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), `Display`, các định luật `Eq`, phễu tổng hợp, và điều phối lớp lỗi nhận biết errno. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — Trình nạp map `SYS_BPF` thuần Verum; tính đơn ánh của phân biệt `MapType` và thẻ dây (wire tags), các biên `MapConfig`, các trường bộ mô tả và hình dạng bộ đệm kết quả/giá trị đã được bao phủ. Các thao tác CRUD syscall `bpf(2)` trực tiếp yêu cầu máy chủ Linux có quyền BPF. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — Trình nạp và gắn chương trình `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` thuần Verum (UAPI `<linux/bpf.h>` cho x86_64 & aarch64, không libc, không shim C); các phân biệt `ProgramType` và `AttachType`, khứ hồi bytecode và bộ mô tả, các fd liên kết/chương trình phân biệt, trường giấy phép và hình dạng kết quả trình kiểm chứng/lỗi đã được bao phủ. Nạp và gắn trực tiếp yêu cầu máy chủ Linux. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — các khế ước dữ liệu tái xuất bao quát và lắp ráp chương trình, map và liên kết XDP/TC/socket-filter/tracepoint/kprobe/cgroup thuần Verum đã được bao phủ. `load_program`, gắn kết và thao tác map trực tiếp yêu cầu máy chủ Linux. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — các hằng số `NTSTATUS` trải khắp cả bốn miền mức độ nghiêm trọng, điều phối bit mức độ nghiêm trọng (`is_success` / `is_information` / `is_warning` / `is_error`), hàm truy cập trường bit (`code` / `facility` / `status_code`), `to_win32_error`, `name()`, và bộ phân loại retry/not-found/access-denied. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — các hằng số Win32 (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, các handle chuẩn, `TLS_OUT_OF_INDEXES`) và tính rời rạc mặt nạ bit. Các ràng buộc FFI (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) tạm hoãn sang runner Windows. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — newtype `Handle`, các cờ thuộc tính đối tượng `OBJ_*`, các hằng số mặt nạ truy cập chuẩn và `FILE_*`, và các mã xử lý `NtCreateFile`. Các ràng buộc FFI `Nt*` tạm hoãn sang runner Windows. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, các hằng số ngăn xếp/trang bảo vệ, và ADT `WindowsTlsError` 8 biến thể kèm `Display`. Cấp phát TCB và `TlsAlloc` tạm hoãn sang runner Windows. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — các hằng số thang thời gian, `WINDOWS_EPOCH_OFFSET`, và số học cùng phép chuyển đổi `WindowsDuration`. `WindowsInstant` (`QueryPerformanceCounter`), `sleep`, và `system_time` tạm hoãn sang runner Windows. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, các hằng số trạng thái `Once`, và ADT `WindowsThreadError` 11 biến thể kèm `message()`. Các hàm gốc luồng/đồng bộ trực tiếp tạm hoãn sang runner Windows. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — các hằng số socket Windows (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) và bố cục `WindowsSockaddrIn` / `WindowsSockaddrIn6`. Các ràng buộc FFI `ws2_32.dll` tạm hoãn sang runner Windows. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, các hằng số timeout, và khứ hồi `WindowsIoToken`. `IocpDriver` và các thao tác I/O bất đồng bộ tạm hoãn sang runner Windows. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Tính khả tiếp cận bao quát và bảo toàn giá trị qua các mô-đun con Windows — mọi mục tái xuất được tài liệu hóa (NtStatus + STATUS_* / hằng số Handle của kernel32 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / hằng số TLS / bậc thang thời gian / danh mục phân kỳ tương thích POSIX của winsock) đều phân giải lúc biên dịch và tạo ra giá trị kỳ vọng lúc chạy. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — Các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy. Số học tăng tiến `BumpAllocator` (làm tròn căn chỉnh, cấp phát tuần tự, giá trị canh gác OOM trả về 0, ngữ nghĩa đặt lại) + bất biến `used() + remaining() == capacity()` + remaining giảm đơn điệu + khế ước căn chỉnh tương đối so với gốc bộ đệm + ghim lớp khiếm khuyết OOM-không-tăng-offset. Các bất biến rỗng/đầy/len của `RingBuffer` trên dung lượng dương + 0. Điều phối vét cạn 3 biến thể của `PanicAction`. Tích hợp: phễu OOM `Maybe<Int>` + mẫu bảng struct bootloader + cùng tồn tại hai bộ cấp phát độc lập + thứ tự tăng dần thu thập con trỏ `List<Int>`. Thao tác push/pop MMIO volatile và các đường dẫn bảo vệ bởi `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / trình xử lý `Custom`) được bao phủ bởi bộ kiểm thử tuân thủ nhúng ở mức ngôn ngữ. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — Các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy. Đồng nhất block_on trên các biên Int/Text/Bool/Int.max/Int.min; đồng nhất thực thi nội tuyến spawn_sync trên 3 hình dạng hàm; vòng đời hai trạng thái của SyncChannel<T> (Empty → Full(T) → Empty) + send-on-Full bảo toàn phần tử hiện có (ghim lớp khiếm khuyết) + recv-on-Empty là None + luân phiên N chu kỳ trở về Empty; quét đồng nhất payload của NoOpMutex<T> trên miền Int + lock/unlock bảo toàn giá trị. Tích hợp: đường ống sản xuất/tiêu thụ SyncChannel rút cạn List<Int> vào bộ tích lũy + thu thập lại các phần tử đã nhận vào List + mẫu truyền lại 8 chu kỳ; payload bản ghi tùy chỉnh NoOpMutex<IntPair>. Xác minh cổng chế độ dựng `@cfg(runtime="none")` và từ chối `select`/channel lúc biên dịch vẫn được theo dõi riêng. |
| `mod.vr` (bao quát)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — Tính tương đương đường dẫn tái xuất bao quát và các bất biến hằng số qua `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS` cùng các kiểu tái xuất (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`). Các mục tái xuất có điều kiện nền tảng (`linux`/`darwin`/`windows`) và các lệnh mount `@cfg(runtime=*)` đòi hỏi xác thực theo từng đích. |

---


## Trường bit và MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — các hàm gốc thao tác bit {#core-sys-bitfield-bit-manipulation-primitives}

> **Trạng thái: một phần (partial)**.
>
> 8 hàm tự do cùng `field_mask` và `USIZE_BITS` được định nghĩa trong
> `core/sys/bitfield.vr` và được tái xuất qua `core/sys/mod.vr` (`bitfield.{...}`).
> Phần triển khai là `pure`, `@inline(always)`, và không rẽ nhánh ngoại trừ tại các biên
> được tài liệu hóa `width == 0` và `width >= USIZE_BITS` — dưới quá trình đơn hình hóa
> (monomorphisation), mỗi lời gọi hạ tầng xuống một hoặc hai lệnh CPU và được gấp gọn
> khi các đối số là hằng số lúc biên dịch.
>
> Dưới `--interp`, các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy bao phủ
> các lời gọi hàm tự do chéo mô-đun và các phép khứ hồi trường bit. Dưới AOT nghiêm ngặt,
> các mục tái xuất trường bit bao quát (như `mount core.sys.{extract_bits}`) và phép
> phủ định theo bit (`!mask`) trên giá trị `USize` biên dịch sạch; tính tương đương rộng hơn
> của bộ kiểm thử AOT vẫn được theo dõi riêng.

#### Bề mặt API chuẩn {#canonical-api-surface}

Tất cả các thao tác làm việc trên `USize` — từ trường bit gốc của nền tảng
ghép cặp với ngôn ngữ chung `to_bits / from_bits` của giao thức `BitfieldElement`.
Trên bất kỳ đích 64-bit nào, phép hạ tầng LLVM giống hệt từng bit với `UInt64`;
trên các đích nhúng 32-bit, `USize` thu hẹp xuống 32 bit và các thao tác tuân theo.

```verum
mount core.sys.bitfield;

// --- Hằng số độ rộng bit ----------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Thao tác bit đơn ------------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Thao tác mặt nạ -------------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Thao tác trường -------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Bảng biên {#boundary-table}

Đặt `N = USIZE_BITS`. Mọi thao tác trường đều nâng các trường hợp biên ra khỏi
đường dẫn nóng để lời gọi là toàn phần trên `0..=N` bất kể các đặc thù của
tập lệnh máy chủ.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (không trường, không đổi) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (đầy đủ) | `value` (đọc xuyên qua toàn bộ) | `bits` (ghi đè toàn bộ) | `!0` (toàn bit 1) |

Việc nâng trường hợp `width >= USIZE_BITS` tồn tại vì LLVM định nghĩa `shl ?, N`
là poison khi `N >= bit_width`; trên x86_64 phần cứng còn che bộ đếm dịch bit
về `N-1`, tạo ra `1 << 0 = 1` thay vì "toàn bit 1". Nếu không nâng ra ngoài,
biểu thức trên đường dẫn nóng sẽ gây UB tại biên; nhờ có nó, mọi lời gọi đều xác định.

#### Các định luật đại số {#algebraic-laws}

Mỗi thao tác mang một khế ước đại số:

| Thao tác | Định luật |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Lũy đẳng**: áp dụng hai lần với cùng mặt nạ/chỉ số cho kết quả giống như áp dụng một lần. |
| `toggle_bit` | **Tự nghịch đảo**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Khứ hồi**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` với mọi `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Hợp rời rạc**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` khi `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Độc lập trường liền kề**: giữ nguyên mọi bit nằm ngoài `[o, o + w)`. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` với mọi `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (dạng bit đơn là dạng mặt nạ được chuyên biệt hóa cho mặt nạ đơn vị). Tương tự cho `clear_bit` ↔ `clear_bits`. |

#### Khế ước bên gọi (KHÔNG cưỡng chế lúc chạy) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  đối với các thao tác *_bit
offset + width <= USIZE_BITS    đối với *_bits / extract / insert
width <= USIZE_BITS             đối với field_mask / extract / insert
```

Vi phạm các điều kiện này sẽ âm thầm tạo ra giá trị poison của LLVM từ phép dịch bit
bên dưới; các tính toán phía sau vẫn xác định nhưng cho ra dữ liệu rác.
Các vị trí gọi sinh mã trường bit chứng minh những bất biến này từ các chú thích
`@bits(N)` bao quanh, vì vậy việc kiểm tra lúc chạy sẽ chỉ là chi phí thừa.

#### Ví dụ — mẫu cảm biến đóng gói {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// Mẫu đóng gói 16-bit: kênh 4-bit | giá trị 12-bit
fn pack_sample(channel: USize, value: USize) -> USize {
    let raw = bitfield.insert_bits(0 as USize, channel, 0 as USize, 4 as USize);
    bitfield.insert_bits(raw, value, 4 as USize, 12 as USize)
}

fn unpack_sample(raw: USize) -> (USize, USize) {
    let channel = bitfield.extract_bits(raw, 0 as USize, 4 as USize);
    let value   = bitfield.extract_bits(raw, 4 as USize, 12 as USize);
    (channel, value)
}
```

#### Các giao thức `BitfieldElement` và `Bitfield` {#bitfieldelement-and-bitfield-protocols}

Các giao thức này làm nền cho các kiểu `@bitfield` do trình biên dịch sinh ra (xem
thuộc tính `@bitfield` bên dưới):

```verum
public type BitfieldElement is protocol {
    const BIT_WIDTH: USize;
    fn from_bits(bits: USize) -> Self;
    fn to_bits(self) -> USize;
};

implement BitfieldElement for Bool   { const BIT_WIDTH: USize = 1;  ... }
implement BitfieldElement for UInt8  { const BIT_WIDTH: USize = 8;  ... }
implement BitfieldElement for UInt16 { const BIT_WIDTH: USize = 16; ... }
implement BitfieldElement for UInt32 { const BIT_WIDTH: USize = 32; ... }
implement BitfieldElement for UInt64 { const BIT_WIDTH: USize = 64; ... }

public type Bitfield is protocol {
    const SIZE_BYTES: USize;
    const SIZE_BITS:  USize;
    fn zero() -> Self;
    fn as_bytes(&self)        -> &[UInt8];
    fn as_bytes_mut(&mut self) -> &mut [UInt8];
};
```

Trình biên dịch tự động dẫn xuất `Bitfield` cho bất kỳ kiểu nào được gắn
`@bitfield`. Các trường của trường bit có một ràng buộc tuyệt đối: không thể
lấy địa chỉ của chúng (`&field` bị cấm). Tổng số bit phải căn chỉnh theo biên byte
(hoặc sử dụng `@padding` tường minh).

#### Thuộc tính `@bitfield` và các kiểu dẫn xuất {#bitfield-attribute-and-derived-types}

```verum
@repr(C)
@bitfield
@endian(little)
public type TcpFlags is {
    @bits(1) fin: Bool,
    @bits(1) syn: Bool,
    @bits(1) rst: Bool,
    @bits(1) psh: Bool,
    @bits(1) ack: Bool,
    @bits(1) urg: Bool,
    @bits(2) reserved: UInt8,
};

let flags = TcpFlags { fin: true, syn: true, ..TcpFlags.zero() };
assert(flags.fin);
assert(flags.syn);
```

Các trình trợ giúp kiểm chứng lúc biên dịch (được sử dụng bởi quá trình hạ tầng `@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Giới hạn đã biết {#open-defects}

Hai giới hạn ở mức ngôn ngữ ảnh hưởng đến bên gọi khi nhập các hằng số hoặc
các biến thể trần qua các mô-đun:

| Lĩnh vực | Giới hạn | Giải pháp tạm |
|---|---|---|
| Các lệnh mount `public const` chọn lọc | `mount X.{public_const}` không đăng ký tên hằng số cho quá trình sinh mã, báo lỗi biến chưa được định nghĩa. | Dùng truy cập định danh theo mô-đun (`mount X; X.CONST`). |
| Biểu thức trả về biến thể trần dưới AOT | Biên dịch AOT có thể báo `undefined variable: <VariantName>` cho một biến thể không định danh trong biểu thức trả về. | Định danh biến thể bằng tên kiểu của nó (ví dụ: `Resolution.RsSeconds`). |

### MMIO — I/O ánh xạ bộ nhớ {#mmio-memory-mapped-i-o}

```verum
// Chế độ cho biết phần cứng cho phép gì, không phải cách thức sắp thứ tự
// truy cập — mọi truy cập MMIO đều là volatile theo cấu trúc.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, được tham số hóa bởi chế độ thay vì lưu trữ nó,
// và được dựng từ một địa chỉ lúc biên dịch.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// Từ core.intrinsics.lowlevel.mmio, được tái xuất tại đây.
fn volatile_load<T: Copy>(ptr: *volatile T) -> T;
fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);
fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;
fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

fn barrier(kind: BarrierKind);
fn dmb();
fn compiler_barrier();
fn dsb();
fn isb();
```

Sử dụng `volatile_load_acquire` khi các thao tác bộ nhớ về sau phải diễn ra sau
phép đọc thanh ghi. Sử dụng `volatile_store_release` khi các thao tác trước đó phải
diễn ra trước phép ghi thanh ghi. `core.sys.mmio` cũng xuất `BarrierKind`
cho các lời gọi tới `barrier`. Triển khai hiện tại trên máy chủ của `barrier`
có phần thân rỗng.

### Ngắt (Interrupts) {#interrupts}

`core.sys.interrupt.InterruptCell<T>` lưu trữ một giá trị. Một callback đồng bộ được
truyền cho `try_with` nhận quyền sở hữu giá trị đó và trả về `(replacement, result)`.
Ô nhớ cài đặt giá trị thay thế và trả về `Result.Ok(result)`. Kết quả có thể mượn
một giá trị được cung cấp độc lập bởi bên gọi.

```verum
mount core.sys.interrupt.InterruptCell;

fn increment(value: Int) -> (Int, Int) {
    let next = value + 1;
    (next, next)
}

fn main() {
    let cell: InterruptCell<Int> = InterruptCell.new(40);
    assert(cell.try_with(increment) is Result.Ok(41));
    assert(cell.try_with(increment) is Result.Ok(42));
}
```

Một lời gọi đệ quy hoặc một bên gọi khác cố gắng cập nhật cùng ô nhớ sẽ nhận
`Result.Err(InterruptCellError.Busy)` ngay lập tức. Nếu callback giải phóng ngăn xếp
khi lỗi (unwind), lớp bảo vệ (guard) nhả ô nhớ và các truy cập sau đó trả về
`InterruptCellError.Poisoned`. Một bên gọi có quyền truy cập độc quyền vào ô nhớ
có thể dùng `get_mut()` để thu được `Result<&mut T, InterruptCellError>`. `InterruptCellError` triển khai `Display`, `Debug`, `PartialEq` và `Eq`.

`with_disabled` áp dụng cùng phép cập nhật đó bên trong một `CriticalSection`.
Lớp bảo vệ của nó lưu và khôi phục mặt nạ ngắt cục bộ trên các đích có triển khai
che ngắt phần cứng. Trong một tiến trình trên máy chủ, hệ điều hành kiểm soát
mặt nạ đó và khóa của ô nhớ tuần tự hóa các lượt cập nhật.

---

## Kiểm soát quyền năng {#permission-gating-12-p3-2}

Mọi hàm nội tại syscall thô (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) được đăng ký với dấu hiệu
`IntrinsicHint.RequiresPermission`. Quá trình sinh mã tra cứu dấu hiệu này
để chèn một cổng
`__permission_check(scope, target) -> Result<(), PermissionDenied>`
trước phần thân hàm nội tại để các ngữ cảnh nằm trong danh sách từ chối
(script chạy trong sandbox, chương trình con bị suy giảm quyền năng) nhận được
một lời từ chối có định kiểu thay vì truy cập tài nguyên OS một cách âm thầm.

Dấu hiệu này được cưỡng chế ở mức sổ đăng ký hàm nội tại thông qua hai bước
kiểm tra ghim:

- Mọi hàm nội tại thuộc danh mục `Syscall` đều mang gợi ý này; các hàm mới
  được thêm vào mà thiếu nó sẽ báo lỗi lớn ngay lúc dựng sổ đăng ký.
- Các hàm nội tại `Time`, `Platform` và `Logging` tình cờ mang `IoEffect`
  KHÔNG ĐƯỢC mang `RequiresPermission`. Việc đặt cổng cho chúng sẽ ép mọi lời gọi
  `print()` và `monotonic_nanos()` phải đi qua bộ định tuyến quyền năng mà không
  mang lại lợi ích bảo mật nào (không có đích tài nguyên do bên gọi kiểm soát).

Việc chèn kiểm tra quyền năng phía sinh mã (kèm bộ nhớ đệm theo từng cặp `(scope, target)`)
hiện không kích hoạt trong quá trình hạ tầng.

## Mô-đun đặc thù nền tảng {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Syscall sáu đối số trực tiếp (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Các lớp bọc syscall thông dụng
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Tiến trình
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Đồng bộ hóa & thời gian (API futex chuẩn trong core.sys.linux.thread)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// Trình điều khiển I/O (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Các hàm gốc đồng bộ (core.sys.linux.thread — dựa trên futex)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Trình nạp eBPF Linux thuần Verum (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`) triển khai
việc nạp chương trình eBPF trên Linux, thao tác CRUD trên map và gắn kết trực tiếp bằng
Verum thuần túy trên các syscall thô `SYS_BPF`, `SYS_PERF_EVENT_OPEN` và `SYS_IOCTL`
khớp với UAPI `<linux/bpf.h>` của x86_64 và aarch64 — không phụ thuộc libc và không dùng
shim C/C++.

| Mô-đun con | Kiểu | Hàm |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// FFI libSystem.B.dylib và lớp bọc entropy của OS
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Các hàm gốc Mach VM
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Các luồng chuẩn trên Windows phân giải `FileDesc.STDIN`, `FileDesc.STDOUT` và
`FileDesc.STDERR` bằng `GetStdHandle`. Các bộ mô tả tệp khác mang các handle Win32
hiện có của chúng. Các phép đọc và ghi đồng bộ truyền một bộ đệm byte tới `ReadFile`
hoặc `WriteFile` và báo cáo số byte mà Windows cung cấp. Một phép đọc gặp cuối tệp
hoặc ống dẫn bị đứt (broken pipe) trả về 0 byte.

`core.sys.windows.kernel32` nhập `GetStdHandle`, `GetLastError`, `ReadFile` và
`WriteFile` từ `kernel32.dll` với quy ước gọi hệ thống. Nó cũng khai báo các API
tệp và bộ nhớ ảo như `CreateFileW`, `VirtualAlloc` và `VirtualFree`. Các API tệp
gốc như `NtCreateFile` được khai báo trong `core.sys.windows.ntdll`. Trình điều khiển
cổng hoàn tất I/O của Windows khả dụng dưới dạng `core.sys.windows.IocpDriver`.

Mạng Winsock2 (`core.sys.windows.winsock2`, được hậu thuẫn bởi `ws2_32.dll`) được
tái xuất từ `core.sys.windows`. Trong khi các hàm trợ giúp kết nối, định địa chỉ
và datagram dùng các bí danh tương thích POSIX (`socket`, `connect`, `bind`,
`listen`, `accept`, `accept4`, `send`, `recv`, `sendto`, `recvfrom`, `shutdown`,
`getsockname`, `getpeername`), các thao tác I/O và đóng socket chỉ được công khai
dưới các tên tường minh `winsock_read`, `winsock_write` và `winsock_close` —
`core.sys.windows` chủ ý bỏ qua các bí danh trần `read`, `write` và `close` để
tránh che khuất các thao tác tệp/handle giữa các mô-đun.

---

## Các runtime thay thế {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Bộ cấp phát tăng tiến trên bộ đệm tĩnh do bên gọi cung cấp (không heap)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // trả về 0 khi hết bộ nhớ (OOM)
alloc.reset();                   // đặt lại về offset 0 trong O(1)

// Bộ đệm vòng dung lượng cố định và các hành động hoảng loạn không heap (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` hoặc `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Các stub chuyển bất đồng bộ sang đồng bộ cho bản dựng bare-metal / bootloader:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — bộ đệm đồng bộ một phần tử
// NoOpMutex<T> — khóa không thao tác cho đơn luồng
```

---

## Tham chiếu chéo {#cross-references}

- **[mem](/vi/docs/stdlib/mem)** — `os_alloc` cấp bộ nhớ cho bộ cấp phát phân đoạn.
- **[io](/vi/docs/stdlib/io)** — các thao tác tệp gọi qua `sys.file_ops`.
- **[net](/vi/docs/stdlib/net)** — TCP/UDP sử dụng `sys.net_ops` và bộ máy IO.
- **[async](/vi/docs/stdlib/async)** — bộ thực thi sử dụng bộ máy IO để theo dõi tính sẵn sàng.
- **[intrinsics → runtime](/vi/docs/stdlib/intrinsics)** — các hàm nội tại thời gian, TLS, syscall tầng thấp.
