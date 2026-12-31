---
sidebar_position: 3
title: sys
description: "V-LLSI 核心啟動與系統介面 — 直接系統呼叫、I/O 引擎與平台抽象層。"
status: partial
status_detail: "平台系統呼叫繫結、作業系統時間／行程／記憶體橋接，以及 V-LLSI 抽象在 Linux、macOS 與 Windows 上具備直譯器與原生的 partial 涵蓋率；嵌入式與無執行期（no-runtime）模組則受建置閘控並單獨測試。"
locale: "zh-tw"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/zh-tw/docs/stdlib/sys"
---

# `core.sys` — V-LLSI 核心啟動介面 {#core-sys-v-llsi-kernel-bootstrap}

`sys` 是供較高層級模組（例如 `io`、`net`、`async` 與 `mem`）使用的最底層作業系統介面。

**V-LLSI** = Verum 低階系統介面（Verum Low-Level System Interface）。其產生的 AOT 執行期邊界如下：

- **Linux**：透過 `syscall_raw` 直接執行 `syscall` / `svc #0` 指令。
- **macOS**：透過 `libSystem.B.dylib`（Mach + Darwin）存取 Apple 的穩定 ABI。
- **Windows**：`kernel32.dll` + `ntdll.dll`。
- **Embedded** / **no_runtime**：增量配置器（bump allocator）、無系統呼叫，並提供非同步存根（stub）。

這些是針對產生程式碼的要求，並不代表目前的每條 AOT 路徑皆已完全符合。主機直譯器可使用 libc 或系統程式庫，前提是須維持 CLI 可攜性與一致的 API 語意。請參閱 [AOT 無 libc 狀態與主機相容性邊界](/zh-tw/docs/architecture/no-libc-architecture)。

大多數使用者程式碼永遠不需要直接匯入 `sys`。本頁適用於執行期作者、驅動程式開發者與核心工程師。

### 選擇 `core.sys` 介面 {#choosing-a-sys-surface}

| 目標 | 優先選用 | 備註 |
|---|---|---|
| 應用程式中的可攜式檔案、行程、時間或通訊端 I/O | [`core.io`](./io.md)、[`core.net`](./net.md)、[`core.time`](./time.md) | 建構於 `core.sys` 之上的高階 API，具備可攜式操作體驗 |
| 可攜式低階描述子、錯誤與封裝的作業系統操作 | `core.sys.common`、`core.sys.error`、`core.sys.{file,time,net,process}_ops`、`core.sys.io_engine` | 跨平台 `FileDesc`、`OSError` / `OSErrorKind`、`IOVec` 與多工器抽象層 |
| 平台專屬系統呼叫、Mach/Win32 API 或 Linux eBPF | `core.sys.linux.*`、`core.sys.darwin.*`、`core.sys.windows.*` | 受 `@cfg(target_os = "...")` 閘控；請檢視下方的平台覆蓋率 |
| 裸機、韌體、MMIO 暫存器或無執行期目標 | `core.sys.embedded`、`core.sys.no_runtime`、`core.sys.mmio`、`core.sys.bitfield`、`core.sys.interrupt` | 預設主機烘焙（bake）會排除這些模組；於裸機／嵌入式組態下啟用 |

## 快速入門 {#quick-start}

將原始目標作業系統錯誤碼分類為可攜式的 `OSErrorKind` 值，並以 `FileDesc` 封裝原始檔案描述子：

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

### 環層架構 {#ring-layering}

| 子模組 | 環層 | 角色 |
|---|---|---|
| `core.sys`（傘狀模組、`common`、`error`、`cabi`、`init`、`io_engine`、`bitfield`、`mmio`、`*_ops`、`process_native`、`fs_watch`、`locking`、`durability`、`linux/*`、`darwin/*`、`windows/*`、`embedded`、`no_runtime`） | **Ring 1（`platform`，內聚）** | 作業系統系統呼叫、ABI、TLS 與硬體邊界（與 `core.mem`、`core.sync.atomic`、`core.intrinsics.lowlevel`、`core.simd` 內聚）。 |
| `core.sys.interrupt` | **Ring 2（`data`）** | 建構於 `core.sync` 之上的 `InterruptCell<T>` 與 `CriticalSection` 包裝器。 |
| `core.sys.signal` | **Ring 3（`runtime`）** | `Signal` ADT、處置方式、`SignalFlag`、`SignalRegistration` 與非同步工作執行緒訊號派送（`core.signal` 直接建構於此模組之上）。 |

| 領域 | 檔案 |
|---|---|
| 通用型別與錯誤分類法 | `common.vr`、`error.vr`（`OSErrorKind`） |
| C-ABI FFI 整數別名 | `cabi.vr`（`CInt`、`CUInt`、`CLong`、`CULong`、`CSize`、`CSSize`、`COff`、`CMode`、`CPid`、`CUid`、`CGid`、`CClockId`、`CSockLen`、`CFd`） |
| 原始系統呼叫繫結 | `core/intrinsics/runtime/os.vr`（標準歸屬位置；`core/sys/raw.vr` 已不再存在）。 |
| 封裝操作 | `file_ops.vr`、`time_ops.vr`、`net_ops.vr`、`process_ops.vr`、`context_ops.vr`（各自從 `core.intrinsics.runtime.os.{...}` 掛載原始內建函式）。 |
| 原生 fork 安全行程產生 | `process_native.vr`（`SpawnResult`、`native_spawn`、`native_kill`、`native_fd_write_all`、`native_fd_read_chunk`） |
| I/O 抽象層與檔案系統監控 | `io_engine.vr`、`fs_watch.vr` |
| 初始化 | `init.vr`（`verum_init()`、`verum_shutdown()`、`InitError`） |
| 訊號 | `signal.vr`（`Signal`、`SignalFlag`、`SignalRegistration`、`on_signal`、`ignore_signal`、`reset_signal`、`raise_signal`） |
| 硬體控制 | `bitfield.vr`、`mmio.vr`、`interrupt.vr` |
| 位元組範圍檔案鎖定 | `locking/mod.vr`（`LockHandle` 仿射 RAII） |
| 防當機持久化 | `durability.vr`（`full_fsync`、`sync_directory`） |
| 替代執行期 | `embedded.vr`、`no_runtime.vr` |
| Linux（`@cfg(target_os="linux")`） | `syscall.vr`、`arch.vr`、`errno.vr`、`auxv.vr`、`io.vr`、`mem.vr`、`signal_watch.vr`、`thread.vr`、`time.vr`、`tls.vr`、`bpf/`（`mod.vr`、`error.vr`、`map.vr`、`program.vr` — 純 Verum 實作的 eBPF 映射與程式載入器，直接建構於 `SYS_BPF`、`SYS_PERF_EVENT_OPEN` 與 `SYS_IOCTL` 之上）。同時支援 x86_64 與 aarch64 — 架構特定的系統呼叫編號位於 `arch.vr` 並由 `syscall.vr` 重新匯出；僅限 x86_64 的舊版系統呼叫（`open`、`stat`、`mkdir` …）受 `@cfg(target_arch="x86_64")` 閘控，而可攜式的 `*at` 變體（`openat`、`newfstatat`、`mkdirat` …）在兩者上皆可使用。 |
| macOS（`@cfg(target_os="macos")`） | `libsystem.vr`、`mach.vr`、`io.vr`、`errno.vr`、`signal_watch.vr`、`thread.vr`、`time.vr`、`tls.vr` |
| Windows（`@cfg(target_os="windows")`） | `kernel32.vr`、`ntdll.vr`、`io.vr`、`winerror.vr`、`bcrypt.vr`、`thread.vr`、`time.vr`、`tls.vr`、`ntstatus.vr`、`winsock2.vr` |

---

## 平台支援覆蓋率 {#platform-coverage}

`core.sys` 是程式庫的最底層：針對各平台閘控的作業系統薄封裝層。您能使用的功能取決於建置的目標平台，而各平台之間的差距相當顯著，規劃時務必將其納入考量。

`core.sys` 傘狀模組連同所有 Linux（`core.sys.linux.*`）與 Windows（`core.sys.windows.*`）平台模組皆已在其各自的目標三元組（`@cfg(target_os = "linux")` 與 `@cfg(target_os = "windows")`）上通過原始碼准入檢查；目標主機上的執行期行為則在下表依各模組分別追蹤。

:::caution{title="覆蓋範圍取決於特定模組與目標平台"}

下表彙整了已記錄的模組稽核結果，並非最新的跨平台重新驗證。請將每一列與其對應的模組頁面及連結稽核紀錄一併閱讀。直譯器測試套件通過並不代表原生或 Windows 平台已獲完整支援。特別須注意：

* Windows 系統呼叫繫結（`core.sys.windows.*`）與 `core.io.file` / `core.io.fs` 目錄及寬字元路徑包裝已通過 `@cfg(target_os = "windows")` 原始碼准入檢查，但其在 Windows 主機上的執行期行為在 CI 中仍未經實測驗證。詳情請參閱[檔案 I/O](./io.md)。
* 部分 `core.sys` 介面目前僅可透過直譯器存取；針對掛載標準程式庫子模組之程式的提前編譯（AOT）路徑，屬於本頁未涵蓋的獨立議題。

:::

## 通用型別 {#common-types}

`OSError` 透過其公開欄位 `code` 與 `message` 公開原始平台失敗資料。`OSError.from_code(code)` 從原生錯誤碼建構錯誤；`OSError.new(code, message)` 則保留傳入的診斷訊息。`kind()` 會針對編譯目標回傳一個 `OSErrorKind` 分類。該分類型別可從 `core.sys.error` 與 `core.sys.common` 取得。

分類機制採用 Linux errno、macOS errno 或 Windows WinError 常數（在 Windows 領域中包含 Winsock 錯誤）。不同系統上的相同整數不一定代表相同的失敗原因。`would_block()` 與 `interrupted()` 皆使用此目標平台專屬分類。無法辨識的錯誤碼以及未宣告分類表的目標平台，將會產生 `OSErrorKind.Unknown`；原始的 `Int` 錯誤碼與訊息仍會保留。診斷文字不會決定錯誤分類。

| 型別 | 含義 |
|------|------|
| `OSError` | 原生 `code: Int` 與 `message: Text`，並透過 `kind()` 提供可攜式分類。 |
| `FileDesc` | 封裝 `Int` 檔案描述子的獨立型別（distinct type）。 |
| `IOVec` | 用於向量化 I/O 的位元組緩衝區位址與長度。 |
| `PageSize` | `USize` 的型別別名。 |
| `MemProt` | 讀取、寫入與執行權限。在 `MemProt` 上使用 `NONE`、`READ`、`READ_WRITE`、`READ_EXEC` 或 `READ_WRITE_EXEC`。 |
| `MapFlags` | 共享與配置旗標。`MapFlags.PRIVATE_ANON` 建立私有匿名映射。`MapFlags.SHARED` 共享檔案支援的映射。 |
| `SysMemoryOrdering` | 位於 `core.sys.common` 的低階記憶體順序列舉，並重新匯出為 `core.sys.SysMemoryOrdering`（刻意加上前綴，以免遮蔽 `core.sync.atomic.MemoryOrdering`）。 |

### 可攜式作業系統錯誤分類 — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` 會將目標平台的原始作業系統錯誤碼（Linux/macOS 上的 `errno`、Windows 上的 Win32/Winsock `WinError`）分類至 15 個變體的 `OSErrorKind` 列舉，而不會混淆跨平台的數值對應表：

| 變體 | Linux / macOS `errno` | Windows `WinError` / Winsock |
|---|---|---|
| `WouldBlock` | `EAGAIN` | `ERROR_IO_PENDING`、`WSAEWOULDBLOCK` |
| `Interrupted` | `EINTR` | `WSAEINTR` |
| `NotFound` | `ENOENT` | `ERROR_FILE_NOT_FOUND`、`ERROR_PATH_NOT_FOUND` |
| `AlreadyExists` | `EEXIST` | `ERROR_FILE_EXISTS`、`ERROR_ALREADY_EXISTS` |
| `InvalidInput` | `EINVAL` | `ERROR_INVALID_PARAMETER`、`WSAEINVAL` |
| `PermissionDenied` | `EACCES`、`EPERM` | `ERROR_ACCESS_DENIED`、`WSAEACCES` |
| `ConnectionRefused` | `ECONNREFUSED` | `ERROR_CONNECTION_REFUSED`、`WSAECONNREFUSED` |
| `ConnectionReset` | `ECONNRESET` | `WSAECONNRESET` |
| `BrokenPipe` | `EPIPE` | `ERROR_BROKEN_PIPE` |
| `TimedOut` | `ETIMEDOUT`、`ETIME` | `ERROR_SEM_TIMEOUT`、`WAIT_TIMEOUT`、`ERROR_TIMEOUT`、`WSAETIMEDOUT` |
| `NotSupported` | `ENOSYS`、`ENOTSUP`、`EOPNOTSUPP` | `ERROR_NOT_SUPPORTED`、`WSAEOPNOTSUPP` |
| `Cancelled` | `ECANCELED` | `ERROR_OPERATION_ABORTED` |
| `NotConnected` | `ENOTCONN` | `WSAENOTCONN` |
| `EndOfFile` | — | `ERROR_HANDLE_EOF` |
| `Unknown` | 任何其他代碼或未宣告的目標平台 | 任何其他代碼 |

### C-ABI 整數別名 — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

`core/sys/{linux,darwin,windows}` 中的每個 `extern` 區塊皆使用來自 `core.sys.cabi` 的固定寬度 C-ABI 元組新型別，而非 Verum 預設的 64 位元 `Int`，以防止 FFI 邊界發生 ABI 不相符問題：

| Verum 型別 | 底層型別 | C / POSIX 型別 | 常見用途 |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | 檔案描述子、訊號編號、`errno`、旗標 |
| `CUInt` | `(UInt32)` | `unsigned int` | 無號計數與旗標 |
| `CLong` | `(Int)` | `long`（POSIX 64 位元） | `time_t`、原生暫存器寬度長整數 |
| `CULong` | `(UInt)` | `unsigned long`（POSIX 64 位元） | `ino_t`、`nlink_t`、大小 |
| `CSize` | `(USize)` | `size_t` | 緩衝區長度、配置大小 |
| `CSSize` | `(Int)` | `ssize_t` | `read`/`write`/`recv`/`send` 回傳計數（錯誤時為 `-1`） |
| `COff` | `(Int)` | `off_t` | `lseek` 與 `mmap` 偏移量 |
| `CMode` | `(UInt32)` | `mode_t` | `open`/`chmod`/`mkdir` 模式位元 |
| `CPid` | `(Int32)` | `pid_t` | 行程與執行緒 ID（`getpid`、`fork`、`waitpid`） |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | 使用者與群組 ID |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | `bind`/`connect`/`accept`/`getsockopt` 位址長度 |
| `CFd` | `(Int32)` | POSIX fd（`int`） | 通用原始 fd 別名；哨兵值 `CFD_STDIN`（`0`）、`CFD_STDOUT`（`1`）、`CFD_STDERR`（`2`） |

### 常數 {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // 若要取得執行期作業系統頁面大小，請使用 core.sys.page_size()
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## 跨平台檔案與隨機數輔助函式 — `sys.common` {#cross-platform-file-random-helpers-sys-common}

以單一簽章派送至 `sys.linux` / `sys.darwin` / `sys.windows` 的平台無關系統呼叫封裝函式。這些正是純 Verum 標準程式庫模組（`core.database.sqlite`、`core.security.aead`、`core.io.file`）實際呼叫的介面形態。

```verum
// 檔案 I/O — 皆為位置性操作，不會更動 fd 偏移量
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// 檔案中繼資料
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// 持久性保證
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // macOS 上使用 F_FULLFSYNC，Linux 上使用 fsync（data_only_fsync 會呼叫 fdatasync）
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// 位元組範圍建議性檔案鎖定（POSIX fcntl / Win LockFileEx）
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// 密碼學安全隨機數 — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

所有封裝函式皆帶有 `IntrinsicHint.RequiresPermission`；權能閘控由呼叫端的上下文與編譯器權能檢查強制執行。錯誤皆為**強型別的 `OSError`**，包含原始平台錯誤碼以及本地化訊息。

`random_bytes(buf)` 會從平台的 CSPRNG 填滿 `buf`：在 Linux 上透過直接 `getrandom(2)` 系統呼叫並在遇到 `EINTR` 時重試；在 macOS 上以 256 位元組為區塊呼叫 `core.sys.darwin.libsystem.safe_getentropy`；在 Windows 上則呼叫 `BCryptGenRandom`。`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` 在 Tier 0 與 Tier 1 AOT 皆透過 `@intrinsic("sys_getentropy", buf, len)` 派送，驗證 `0 <= len <= 256`，且當 `len > 0` 時 `buf` 不得為空指標。在 Tier 1 AOT 中，`verum_sys_getentropy` 會從目標三元組的作業系統熵源汲取隨機性 — Darwin 使用搭配 `__error` 的 `getentropy`、Linux 使用會在 `-EINTR` 時重試的直接 `SYS_GETRANDOM` 內聯系統呼叫迴圈、Windows 使用 `ProcessPrng`，不支援的目標則回傳 `-ENOSYS` — 不含零填充後備機制，且在已文件化的作業系統 ABI 之外不使用任何 libc。

## 頁面對齊 {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## 作業系統記憶體 {#os-memory}

`core.sys.common` 中的跨平台直接作業系統配置（底層為 `mmap` / `VirtualAlloc`，繞過 CBGR（基於權能與世代的參考））：

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

這些函式支撐著 `mem` 中的區段配置器（segment allocator）。平台專屬的保護與建議性呼叫（Linux/Darwin 上的 `mmap`、`munmap`、`mprotect`、`madvise`；Windows 上的 `VirtualAlloc`、`VirtualFree`、`VirtualProtect`）則位於 `core.sys.linux.mem`、`core.sys.darwin.libsystem` 與 `core.sys.windows.kernel32`。

---

## 執行緒與 TLS {#threads-and-tls}

從 `core.sys` 匯出的跨平台執行緒與 CPU 輔助函式：

```verum
public fn get_thread_id() -> UInt64          // 作業系統原生 TID（core.sys.common）
public fn num_cpus() -> Int                  // 線上 CPU 核心數（core.sys）
```

作業系統執行緒建立與低階同步原語位於目標專屬模組中：

| 平台模組 | 執行緒型別與輔助函式 | 同步型別 |
|---|---|---|
| `core.sys.linux.thread` | `Thread`（`LinuxThread` 別名）、`ThreadFn`、`ThreadError`、`spawn`（由 `core.sys` 重新匯出為 `spawn_thread`）、`yield_now`、`futex_wait`、`futex_wake`、`futex_requeue` | `LinuxMutex`、`LinuxCondvar`、`LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread`（`DarwinThread` 別名）、`ThreadFn`、`ThreadError`、`spawn`、`yield_now`、`current_thread`、`current_tid`、`futex_wait`、`futex_wake` | `DarwinMutex`、`DarwinCondvar`、`DarwinSpinLock`、`DarwinOnce`、`FutexMutex`、`FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`、`ThreadFunc`、`WindowsThreadError`、`spawn`、`yield_now`、`current_thread_id`、`futex_wait`、`futex_wake`（未加前綴的 `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` 別名由 `core.sys.windows` 重新匯出） | `WindowsMutex`、`WindowsCondvar`、`WindowsSpinLock`、`WindowsOnce`、`Win32Semaphore` |

### TLS（執行緒區域儲存） {#tls-thread-local-storage}

各平台的 TLS 啟動模組（`core.sys.linux.tls`、`core.sys.darwin.tls`、`core.sys.windows.tls`）透過 `init_main_thread_tls`、`create_thread_tls`、`cleanup_thread_tls`、`get_current_tcb`、`get_tid_fast` 與 `check_stack_guard` 管理每執行緒控制區塊（`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`），並提供每執行緒的上下文槽位操作（`ctx_get`、`ctx_set`、`ctx_clear`、`ctx_push`、`ctx_pop`）。在 Linux 上，`core.sys.linux.tls` 透過低階執行期 TLS 內建函式（`tls_read_ptr`、`tls_write_ptr`、`tls_read_i32`、`tls_write_i32`、`tls_read_usize`、`tls_write_usize`）讀寫 TCB 欄位。

---

## 上下文系統（V-LLSI 儲存空間） {#context-system-v-llsi-storage}

動態的 `using` / `provide` 系統將其繫結儲存在每執行緒的 TLS 上下文槽位中（`MAX_CONTEXT_SLOTS = 256`、`CONTEXT_STACK_DEPTH = 8`），底層由 VBC（Verum 位元組碼）/ AOT 槽位與框架內建函式（`ctx_slot_get_pointer`、`ctx_slot_set_pointer`、`ctx_slot_clear`、`context_frame_push`、`context_frame_pop`）支援。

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

使用者程式碼透過 `provide` / `using` 與此系統互動 — 請參閱 [語言 → 上下文系統](/zh-tw/docs/language/context-system)。

### `core.sys.context_ops` — 原始 V-LLSI TLS 與依賴注入介面 {#core-sys-contextops-raw-v-llsi-tls-di-surface}

`core.sys.context_ops` 中的薄封裝函式位於上述強型別 `ctx_*` API 的下一層。它們接受以原始 `Int` 作為鍵值的槽位或 type_id，並直接傳遞給底層直譯器或 AOT 內建函式。請僅在執行期實作程式碼中使用此介面；使用者程式碼應改用強型別的 `ctx_*` 系列函式。

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // V-LLSI 每執行緒競技場（arena）上限

public fn tls_get(slot: Int) -> Int                    // 讀取 TLS 槽位
public fn tls_set(slot: Int, value: Int)               // 寫入 TLS 槽位

public fn context_provide(type_id: Int, value: Int)    // 推入依賴注入（DI）值
public fn context_get(type_id: Int) -> Int             // 取得該 type_id 最近一次 provide 的值
public fn context_end(type_id: Int)                    // 彈出最近一次的 provide

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // 彈出堆疊頂端（Tier 1 會呼叫回呼函式）
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // 將堆疊截斷至指定深度
```

#### Tier 0 與 Tier 1 合約 {#tier-0-vs-tier-1-contract}

| 操作 | Tier 0（直譯器） | Tier 1（AOT） |
|---|---|---|
| `tls_set` / `tls_get` | 透過 `state.context_stack` 進行往返讀寫 | 透過每執行緒 TCB 進行往返讀寫 |
| `context_provide` / `context_get` / `context_end` | 透過 `state.context_stack` 進行往返讀寫 | 透過每執行緒 TCB 進行往返讀寫 |
| `defer_register` / `defer_run_to` / `defer_depth` | 維護 `(fn_id, arg)` 堆疊 — 深度追蹤準確 | 維護堆疊並執行清理回呼派送 |
| `defer_execute`（回呼函式呼叫） | **不會呼叫** — 直譯器無法合成間接 `fn(Int) -> Int` 派送 | 透過呼叫框架機制實際呼叫 |

在 Tier 0 下，V-LLSI TLS、上下文與 defer 堆疊追蹤內建函式會經由直譯器上下文堆疊路由；`defer_execute` 的回呼派送則在 Tier 1 AOT 中原生執行。一致性測試套件請參閱 `core-tests/sys/context_ops/`。

---

## 值型別 — `sys.io_engine` {#value-types-sys-ioengine}

供下方 I/O 引擎協定使用的精化型別值型別。

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // 恆為非負值
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### `EngineDuration` 建構函式與存取子 {#engineduration-constructors-and-accessors}

| 建構函式 | 回傳值 |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` 奈秒 |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` 奈秒 |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` 奈秒 |
| `EngineDuration.ZERO` | `0` 奈秒 |
| `EngineDuration.MAX` | `UInt64.MAX` 奈秒（≈ 584 年） |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000`（1 年上限） |

| 存取子 | 回傳值 |
|---|---|
| `d.as_nanos()` | `d.0`（恆等回傳） |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | 上限截斷於 `EngineDuration.MAX` |
| `d.saturating_sub(other)` | 下限截斷於 `EngineDuration.ZERO` |
| `d.to_timespec()` | POSIX `timespec` 投影 |

### `Fd` 述詞 {#fd-predicates}

| 方法 | 語意 |
|---|---|
| `Fd.INVALID` | 哨兵值 `Fd(-1)` |
| `f.as_raw()` | `Int32` 存取子 |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd`（無效時觸發 panic） |

### 標準描述子 {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## I/O 引擎 {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // 預設實作委派給 `wait`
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

// CompletionOp 變體上的酬載欄位作用域為 `public(in core.sys)`。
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
    | Close { fd: Fd }              // 使用 Fd 而非 ValidFd — 描述子可能已關閉
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // 呼叫端自訂的權杖，會原樣回傳
    result: Int32,                  // 負值代表 errno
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
type ErrnoCode is Int32 { > 0 };    // 精化型別：errno 永遠不會 <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

使用 `submit_one(op, user_data)` 向驅動程式送出單筆操作。若要批次送出，則呼叫 `submit(ops)` 借用可變的操作與完成標籤切片。`OpBatch.submit_to` 需要可變批次，而其 `as_slice()` 方法則提供唯讀存取以供檢視。

驅動程式會依序處理該批次。成功計數代表被接受的前綴數量。若第一筆操作即失敗，驅動程式會回傳錯誤。請在每筆已接受操作完成或確認取消前，保持其緩衝區的生命週期有效；並在整個期間內維持可寫緩衝區的獨占性。單純於送出時取得可變借用，並無法強制保證未完成操作的生命週期。

`op_timeout(ts)` 會以傳值方式接收其雙欄位 `TimeSpec`。

在 Darwin 平台上，兩個空操作（no-op）可以攜帶相同的 64 位元標籤；每個操作皆會產生獨立的零位元組完成事件，且 `user_data()` 會回傳原始標籤。同一次等待可同時收集立即結果與核心計時器事件。通用的 Darwin 讀寫完成事件仍使用就緒通知（readiness notifications）；當您需要取得已傳輸的位元組數時，請使用描述子讀寫 API。

`create_io_engine` 接收佇列深度並回傳 `some E: IOEngine`。

平台選擇：

- **Linux**：`IoUringDriver`（後備方案：`EpollDriver`）
- **macOS**：`KqueueDriver`
- **Windows**：`IocpDriver`

`op_read(fd, buffer, offset)` 與 `op_write(fd, buffer, offset)` 會保留有號位元組偏移量。傳入 `-1` 表示從目前檔案位置推進，`0` 表示從頭開始，正數偏移量則用於指定位置 I/O。兩個建構函式皆會拒絕小於 `-1` 的偏移量。

在 macOS 上，`KqueueDriver.add_read_oneshot(fd, token)` 註冊單次讀取就緒通知，`add_timer(id, milliseconds, token, oneshot)` 註冊計時器。`poll(0)` 會立即回傳，正數逾時以毫秒為單位，負數逾時則無限期等待。針對小於回傳計數的索引，可透過 `get_event(i)` 讀取事件。完成事件會攜帶原始的 64 位元權杖。`close()` 會釋放描述子，而釋放（drop）存活的驅動程式同樣會關閉它。已處於可讀狀態的描述子仍須執行讀取操作，才能實際傳輸其位元組。

`create_io_engine` 會將後端初始化失敗轉換為 `EngineIoError`。針對 `OSError` 請使用 `EngineIoError.from_os(error)`，針對來自編譯目標的原生 `Int` 錯誤碼則使用 `EngineIoError.from_os_code(code)`。這兩種轉換皆不會將錯誤碼窄化為 `Int32`。

已知分類會維持結構化形式；無可攜式分類的錯誤則會將其作業系統錯誤碼與診斷訊息保留於 `Other` 中。Linux 在 `io_uring` 初始化失敗時會嘗試 `epoll`，若該後備方案亦失敗，則回傳 `epoll` 的錯誤；工廠函式不會同時保留兩次失敗的錯誤資訊。

這些轉換器解譯的是 errno 或 WinError 錯誤碼，而非 NTSTATUS 值。Windows IOCP 完成路徑仍須補齊正確的 NTSTATUS 轉換與全寬度完成位元組計數；支援可攜式錯誤分類並不代表該完成後端已具備正確性。

---

## 檔案系統監控 — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

建構於各平台核心機制之上的原生、事件驅動檔案系統監控：

| 平台 | 後端 |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify（`inotify_init1` + `inotify_add_watch` 直接系統呼叫） |
| Windows | `ReadDirectoryChangesW`（重疊 I/O + WaitForMultipleObjects） |

具備亞毫秒級延遲、核心驅動，且無輪詢負擔。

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
    /// 開啟新的監控器。當原生後端無法使用或無法初始化時回傳 `Err`。
    public fn new() -> Result<FsWatcher, Text>;

    /// 將路徑加入監控集合。同一路徑可重複加入；每次註冊各自觸發一次事件。
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// 移除先前加入的監控。移除從未加入的路徑仍回傳 `Ok`。
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// 等待下一個或多個事件。回傳「空清單」代表逾時已到，而非錯誤。
    /// 逾時單位為毫秒；`-1` 表示永久阻塞。
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

不存在 `.watch()`、`.recv()` 或 `.recv_with_timeout()` — 監控集合透過 `add` / `remove` 管理，事件則由 `wait` 汲取；由於單次核心喚醒可能攜帶多個事件，因此 `wait` 會回傳一個清單（LIST）。有界等待使用 `wait(ms)`；阻塞等待則使用 `wait(-1)`。

:::caution{title="Tier 0 直譯器限制"}
在直譯器下，甚至在涉及任何檔案系統操作之前，呼叫 `FsWatcher.new()` 即會觸發 panic：

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

相關型別本身皆正常 — `FsEventKind` 與 `FsEvent` 可正常建構、比對與往返傳遞 — 且其周圍的其餘 `sys` 層亦運作正常，這使得該問題容易被忽略：在同一個程式中透過 `io.file` 讀寫檔案是可行的。上述簽章為 `core/` 所宣告之介面，亦為 AOT 建置所編譯的對象；目前不支援在直譯器中即時執行 `FsWatcher.new()`。
:::

---

## 位元組範圍檔案鎖定 — `sys.locking` {#byte-range-file-locks-sys-locking}

針對 `sys.common` 中各平台 `fcntl`（Linux 為 `F_OFD_SETLK`，Darwin 為 `F_SETLK`）與 `LockFileEx`（Windows）原語的高階強型別封裝。面向使用者的介面透過仿射 `LockHandle` 表達生命週期，該控制代碼會在 `unlock` 時消耗其接收者，從而避免底層檔案描述子發生鎖定洩漏。

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = 「從 start 到 EOF」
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

`core.database.sqlite.native.l0_vfs.locking` 中的五狀態 SQLite 鎖定協定（SHARED / RESERVED / PENDING / EXCLUSIVE）即建構於這些原語之上。在 POSIX 上僅具建議性（advisory-only），在 Windows 上則為強制性；不支援 NFS（在不支援的檔案系統上，`try_lock` 會回傳 `LockError.IoFailure`）。

---

## 防當機持久化 — `sys.durability` {#crash-safe-persistence-sys-durability}

針對 `sys.common` 中持久性原語的意圖導向重新匯出介面。呼叫端傾向使用 `mount core.sys.durability.{full_fsync, sync_directory}`，而非直接存取包羅萬象的 `common` 命名空間，使呼叫意圖在匯入位置即清晰可見。

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

各平台後端：

| 平台 | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | `fsync(fd)` 直接系統呼叫 | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)`（排空磁碟寫入快取，強度高於一般 `fsync`） | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | 無操作（NTFS 會同步記錄目錄更新日誌） |

供 [`core.database`](/zh-tw/docs/stdlib/database) 在 WAL 框架排空（flush）與檢查點（checkpoint）之間使用，並供 [`core.io`](/zh-tw/docs/stdlib/io) 用於原子寫入並重新命名（atomic write-and-rename）的持久化操作。
---

## 初始化 {#initialization}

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

// `SysInitPanicInfo` 以三個純欄位而非 `SourceLocation` 攜帶位置資訊，
// 且不含執行緒 ID。
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` 不接受參數，並依序初始化 TLS、上下文系統、CBGR 配置器與 panic 處理常式（`verum_shutdown()` 則以反向順序拆解它們）。錯誤分支各自指明啟動失敗的子系統並附上 `reason`。函式 `panic_impl` 永遠不會返回。

不安全函式 `core.sys.init.set_panic_handler` 接收單一回呼函式。該回呼函式接收 `&SysInitPanicInfo`、回傳 `()`，且絕不可觸發 panic。編譯器會檢查該回呼函式是否以同步方式執行，以及釋放（drop）每個捕獲值時能否在不暫停（suspend）的情況下完成。

若封裝函式接受任意 `fn(&SysInitPanicInfo)`，便會失去對捕獲值的保證；即使在 `unsafe` 區塊內，將該參數轉發給 `set_panic_handler` 亦會失敗。請直接傳入具名同步函式，或註冊編譯器可檢查其捕獲內容的閉包（closure）。

---

## 時間操作 — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` 是位於 [`core.time`](/zh-tw/docs/stdlib/time) 下方的系統呼叫層級。兩個記錄型別與一組精簡的自由函式介面會路由至三個以 `@intrinsic` 裝飾的原始函式（`__time_monotonic_nanos_raw`、`__time_sleep_nanos_raw`、`__time_now_ms_raw`），其實作位於 `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`（直譯器 / Tier 0）與 `crates/verum_codegen/src/llvm/platform_ir.rs`（AOT / Tier 1）。

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| 方法 | 回傳值 | 語意 |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | 讀取單調時鐘（monotonic clock）— 在循序呼叫之間恆為非負且非遞減。對應 POSIX `clock_gettime(CLOCK_MONOTONIC)` 或等價實作。 |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`，以 Duration 表示。 |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`。 |

### `SysTimeOpsDuration` {#systimeopsduration}

| 建構函式 | 回傳值 |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` 奈秒 |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` 奈秒 |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` 奈秒 |
| `SysTimeOpsDuration.zero()` | `0` 奈秒 |

| 存取子 | 回傳值 |
|---|---|
| `d.as_nanos()` | `d.nanos`（恆等回傳） |
| `d.as_micros()` | `d.nanos / 1_000`（向零整數截斷） |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

這組存取子鏈構成精化關係：`d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`。

### 自由函式 {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // 休眠 d.nanos 奈秒
public fn sleep_ms(ms: Int)              // 休眠 ms 毫秒
public fn sleep_secs(s: Int)             // 休眠 s 秒
public fn wall_clock_ms() -> Int         // 自 Unix 紀元起的毫秒數（牆上時鐘）
```

### 一致性與已知限制 {#conformance-open-defects}

各模組的覆蓋情形請參閱[下方模組狀態表](#module-status)。算術 API（`SysTimeOpsDuration.from_*`、`as_*`、`zero`）與時鐘 API（`SysTimeOpsInstant.now`、`elapsed`、`duration_since`）在直譯器與 AOT 下皆通過測試。

---

## 檔案操作 — `sys.file_ops` {#file-operations-sys-fileops}

針對標準 POSIX 檔案系統呼叫的 Verum 端薄墊片（thin shim）。`OpenMode` 新型別封裝了標準 `O_*` 旗標位元樣式，使呼叫端無須直接匯入平台專屬常數。

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // ENOENT 時回傳 None
public fn write_file(path: Text, content: Text) -> Bool  // 成功時回傳 true
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // 檔案不存在時回傳 false
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // 失敗時回傳哨兵值 -1
```

此層級刻意採用會遺失部分資訊的錯誤合約 — 呼叫端僅取得 `Maybe` 或 `Bool`，若需結構化的錯誤傳播，則應另行查詢 `errno`。較高層級的介面 `core.io.fs` 則會將錯誤統一導入 `Result<T, OSError>`。

---

## 程序操作 — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // 當 stdout_fd < 0 時回傳 ""
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` 與 `arg_count()` 公開與 `core.base.env` 相同的呼叫資訊。需要可選的索引存取時請使用 `core.base.env.arg(i)`；當呼叫端已確認 `0 <= i < arg_count()` 時，可使用 `arg_unchecked(i)`。超出範圍的索引將終止程式執行。

`core.sys.common` 中的低階 `init_process_args(argc, argv)` 進入點及其 `core.base.env` 轉發 API 屬於不安全介面。它接收由作業系統擁有的 `*const *const Byte` 引數表，而非受管理的參考。呼叫端必須在啟動其他執行緒前僅初始化一次，並確保該引數表及其以 NUL 結尾的字串在整個程序生命週期內保持有效。原始引數與環境變數取得函式會維持該所有權合約，而不會延長區域緩衝區的生命週期。在 macOS 上，`core.sys.darwin.libsystem.process_environment()` 會讀取程序環境表；呼叫端必須自行同步對該環境的存取與修改。

---

## 原生 fork 安全行程產生 — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

適用於 Linux 與 macOS 的直接系統呼叫 `pipe` + `fork` + `dup2`/`dup3` + `execve` 實作（零 libc、零 C 墊片），支撐 `core.io.process` 與 `core.shell`。為了在 `fork()` 之後嚴格維持非同步訊號安全（async-signal-safe），父行程會在 fork 前先預先具體化連續的 NUL 結尾 `argv` 位元組區塊與指標表；子行程絕不進行配置、取得鎖定或觸及執行期 TLS，若 `dup` 或 `execve` 失敗則直接以 `_exit(127)` / `exit_group(127)` 結束。

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // 若未接管線則為 -1
    public stdout_fd: Int,   // 若未接管線則為 -1
    public stderr_fd: Int,   // 若未接管線則為 -1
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

`native_fd_write_all` 與 `native_fd_read_chunk` 使用 4096 位元組堆疊緩衝區運作，並在內部重試 `EINTR`。在 Windows 上，這四個函式皆會回傳 `Result.Err(...)`，引導呼叫端改用 `core.io.process`。

---

## 訊號原語 — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal`（Ring 3）擁有跨平台的 `Signal` ADT（18 個具備 `pure` 方法 `to_raw`、`from_raw`、`name` 與 `is_catchable` 的 POSIX 變體）、原始處置控制（`ignore_signal`、`reset_signal`、`raise_signal`）、原子 `SignalFlag`、非捕捉式自動程序回呼（`on_signal`）、作用域捕捉式註冊（`affine SignalRegistration`），以及 6 變體的 `SignalError` 分類法。平台核心監看機制位於 `core.sys.linux.signal_watch.SignalWatch` 與 `core.sys.darwin.signal_watch.SignalWatch`。

完整訊號編號表、三層架構（`core.sys.signal` → `core.signal` → `core.shell.signal`）與非同步使用範例請參閱 **[`core.signal`](/zh-tw/docs/stdlib/signal)**。

---

## 原始 TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

僅供 FFI 使用的後備 socket 型別。面向使用者的豐富 API 位於 [`core.net.tcp` / `core.net.udp`](/zh-tw/docs/stdlib/net) — 此處的 `RawTcpStream`、`RawTcpListener`、`RawUdpSocket` 屬於原始形態，除非明確需要繞過 IoEngine 非同步邊界（例如在低階測試治具中），否則使用者程式碼不應直接使用。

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

`Raw*` 名稱前綴為強制規範 — 在更名之前，裸露的 `TcpStream` / `TcpListener` / `UdpSocket` 名稱曾靜默遮蔽豐富的 `core.net.*` API，並破壞 `addr.port()` 方法解析。

---

## 模組狀態 {#module-status}

每個 `core.sys.*` 模組皆標註明確的一致性狀態，讓您能清楚掌握哪些介面已通過一致性測試、哪些仍為部分覆蓋。該狀態是根據 `core-tests/sys/<module>/` 在 `verum test --interp`（Tier 0 VBC 直譯器）與 `verum test --aot`（Tier 1 LLVM AOT）下實際執行模組 API 介面所得到的真值表。

| 狀態 | 含義 |
|---|---|
| **complete** | 滿足 **stable** 的所有要求，並達到一致性清單為最高等級設定的覆蓋標準：代數定律由性質測試（property test）釘選、跨標準程式庫整合通過驗證，且模組稽核所發現的問題已落地修正或完成分派。**stable** 模組在這些條件全數就緒後才會升級為 **complete** — 兩者並非同義詞。 |
| **stable** | 每個公開方法皆通過一致性測試。代數定律由窮舉或大範圍性質測試釘選。跨標準程式庫整合已驗證。直譯器與 AOT 在每項測試上表現一致。可安全於正式環境中依賴使用。 |
| **partial** | 公開 API 的子集已通過一致性測試。其餘部分在 `regression_test.vr` 中透過標記 `@ignore`（或變通寫法）的測試釘選阻礙覆蓋的特定缺陷。未標記忽略的 API 介面可安全使用；其餘部分則於各模組的「已知限制」中說明。 |
| **regression-only** | 模組受限於上游標準程式庫或語言層級的缺陷。公開 API 測試仍停用；僅以 `@ignore` 的迴歸測試鎖定缺陷形態。請勿用於正式環境。 |
| **undocumented** | 本參考文件為權威來源，且該模組尚未納入 `core-tests/` 一致性測試套件路徑。目前頁面為依據原始碼整理的最佳近似快照，可能與執行期行為有所落差。 |
| **unverified** | 一致性測試套件尚未針對此模組執行，因此該列中的任何項目皆非實測結果。與 **undocumented** 不同：該模組確實已納入 `core-tests/`，但自開始強制要求活躍度檢查以來尚未有紀錄結果。 |

| 模組 | 狀態 | 一致性測試套件 |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — 已涵蓋型別層級介面：`PAGE_SIZE`、頁面對齊輔助函式、`OSError`、`FileDesc`、`IOVec`、`MemProt`、`MapFlags`、`SysMemoryOrdering`、`SysContextError`、`FcntlLockKind` 與 `ACCESS_*` / `SEEK_*` / `F_*LCK` 常數家族，以及上下文槽位上限。 |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — `OSErrorKind` 15 變體可攜式分類法已在直譯器下直接涵蓋；每目標錯誤碼分類（`native_error_kind`、`native_error_message`）透過 `core-tests/sys/common` 間接行使。 |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — 單元、性質與迴歸測試套件涵蓋所有 C ABI 別名（`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`）透過元組新型別建構的往返轉換，以及 `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR` 哨兵值。 |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — 單元、性質、整合與迴歸測試套件涵蓋單一位元、遮罩、欄位遮罩與擷取／插入往返操作，包含跨模組自由函式呼叫。 |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — `BarrierKind` 變體與派送、`compiler_barrier`/`dmb`、`MemoryFlags` 位元欄位定律與 `MemoryRegion.end`/`.contains` 在 `--interp` 下通過測試。`MemoryFlags` 常數與 `MmioRegister<T, MODE>` / `VerifiedRegister` 硬體映射路徑仍為部分覆蓋。 |
| `interrupt.vr` | **partial** | `InterruptCell<T>` 支援非阻塞狀態更新、獨占借用與偵測失敗更新。託管環境的 `CriticalSection` 會將硬體中斷遮罩交由作業系統控制。[中斷一致性測試套件](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — 算術 API（`SysTimeOpsDuration.from_*`、`as_*`、`zero`）與時鐘 API（`SysTimeOpsInstant.now`、`elapsed`、`duration_since`）皆在 `--interp` 與 `--aot` 下通過測試。 |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — 已涵蓋 `OpenMode` 位元樣式（`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`）、標準 `core.intrinsics.runtime.os.{__file_*_raw}` 繫結，以及遺失路徑的錯誤哨兵值；即時暫存目錄讀寫整合仍為部分覆蓋。 |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — 已涵蓋 `Raw*` 標準名稱（`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`，避免遮蔽 `core.net.*`）、fd 往返以及 `connect` 在無法路由埠號上回傳 `None`。即時 socket 往返測試仍待一組治具配對完成後補上。 |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — 已涵蓋 `ProcessExitStatus.success ↔ code==0`、`SysChild` 無效 fd 短路處理，以及 `args`/`arg_count` 一致性；即時 `spawn`/`run` 整合仍為部分覆蓋。 |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — 包含單元、性質、整合與迴歸測試套件。涵蓋跨 8 種擷取組態（2^3 Bool 三元組）的 `SpawnResult` 記錄建構與各欄位投影恆等性；-1 fd 哨兵值與有效 fd 之互斥性；透過自訂 `ForkOutcome` ADT 驗證 `fork(2)` pid 三分法；`SpawnResult × List<SpawnResult>` 群組疊代、`Result<SpawnResult, Text>` 錯誤漏斗、4 變體 `CaptureMode` 派送與 `Maybe<SpawnResult>` 提升。即時系統呼叫介面（`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`）與 Windows 路徑暫緩驗證。 |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`、`tls_set`/`tls_get` 跨封裝函式返回之持久性、`context_provide`/`context_get`/`context_end` DI 三元組與 `defer_depth` 追蹤在 `--interp` 下通過測試；`defer_execute` 回呼函式呼叫仍僅限 Tier 1 AOT。 |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — macOS 直譯器會將真實訊號傳遞給程序回呼與作用域註冊項目。原生 macOS 可執行檔亦支援忽略（ignored）與預設（default）處置方式。[訊號處理](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — 已釘選 `FsEventKind` 五變體（`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`）、`Clone` 實作與 `FsEvent` 記錄往返。整合套件額外涵蓋窮舉五變體派送、`is_content_mutation` 述詞（區分 `Created`/`Modified`/`Deleted` 與 `Renamed`/`AttribChanged`）、對 `List<FsEvent>` 執行 `events.iter().filter(content_mutation).count()` 歸約，以及變體模式比對往返恆等性。`FsWatcher.new()` / `add` / `remove` / `wait` **未**受涵蓋，且原因並非缺少測試治具：`FsWatcher.new()` 在觸及任何檔案系統操作前，即會於直譯器下因未解析的跨模組存根而觸發 panic。請參閱上方警告方塊。 |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — 已端對端釘選 `EngineDuration` 環代數（`from`/`as` 縮放、飽和加減、恆等律）、`Fd` 分割（`valid ↔ raw >= 0`）、`Fd.INVALID = -1` 與 `TimeSpec` 記錄。整合套件補充了達 `MAX` 鉗制時的 `saturating_add`、跨複合次秒值的 `EngineDuration ↔ TimeSpec` 往返、`Fd × Maybe` 的 `open(2)` 漏斗、對 `List` 進行 `EngineDuration` 摺疊取最大值模式，以及透過 `Maybe` 模式比對提升 `TimeSpec`。`IOEngine` 協定往返、`CompletionOp` 16 變體、`Port`/`BoundPort` 精化驗證與 `RawSocketAddr` V4/V6 暫緩驗證。 |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — 已釘選 `InitError` 六變體（`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`）、`Eq` 定律（自反性 / 對稱性 / 考量酬載）與 `.message` 內容。`verum_init` / `verum_shutdown` / `panic_impl` 暫緩驗證（屬啟動期與終止期操作，超出程序內測試範圍）。 |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — 意圖導向重新匯出（`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`）可透過 `public mount core.sys.common.X` 鏈正確解析。已透過無效 fd 掃描在 `full_fsync` 與 `data_only_fsync` 上釘選錯誤漏斗（`Result<(), OSError>`）。正常路徑往返與 `pread`/`pwrite`/`sync_directory` 的 CBGR 位元組切片測試暫緩。 |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — 已涵蓋 `FileLockKind`、`LockRegion` 與 `LockError` 資料合約。區域定律包含自反性、對稱性、互斥性、相鄰性、單一位元組重疊與 `-1` EOF 哨兵值。即時 `try_lock`/`unlock` 往返測試需仰賴 fd 測試治具。 |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — 標準 BSD errno 值（`EAGAIN=35`、`EWOULDBLOCK` 別名、`ENOENT=2` 通用值）、具互斥性的分類述詞，以及覆蓋整個 `Int` 定義域的總體性檢查。 |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — POSIX/BSD 常數（`O_*`、`PROT_*`、`MAP_*`、`SEEK_*`、`MADV_*`、`CLOCK_*`）、`PROT_*` 二的冪代數、`SEEK` 分割、Darwin 專屬旗標（`O_CREAT=0x200`、`MAP_ANON=0x1000`、`O_CLOEXEC=0x1000000`），以及透過 `@intrinsic("sys_getentropy", buf, len)` 實作的 `safe_getentropy`。其餘即時 FFI 封裝為部分覆蓋。 |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*`（`0..=14`、`KERN_ABORTED=14`）、`VM_PROT_*` 3 位元二的冪（`DEFAULT=READ\|WRITE=3`、`ALL=7`）與 `KernReturn(Int32)` 位寬檢查。即時 Mach FFI 暫緩驗證。 |
| **`darwin/thread`** | **partial** | 在原生 macOS 上，`DarwinThread.spawn` 會在具備獨立 TLS 的新 pthread 上執行同步回呼函式。呼叫端必須在背景工作執行緒使用該不透明引數期間保持其有效。`join()` 會回傳背景工作執行緒的結果，第二次呼叫 `join` 則回傳 `DarwinThreadError.AlreadyJoined`。帶有捕獲變數的回呼函式會在建立執行緒前即回傳 `DarwinThreadError.CapturedCallback`。直譯器則回報不支援隔離的 pthread 執行。[一致性測試套件](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — `CLOCK_*_ID` 常數（`MONOTONIC=6`，與 Linux 的 `1` 不同）、成對相異性與核心範圍邊界。即時時鐘讀取暫緩驗證。 |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — 每個 pthread 皆擁有一個控制區塊，其前方緊鄰一個受保護的原生頁面。`guard_page_size()` 回傳 libSystem 所回報的頁面大小。建立與查詢會暴露原始指標，在呼叫執行緒上直到清理或執行緒結束前皆為有效。`get_tid_fast()` 會從該映射讀取快取的核心執行緒 ID；在初始化之前與清理之後皆回傳 `None`。上下文槽位為零代表空繫結。一致性測試套件涵蓋頁面大小、槽位與深度上限，以及 `SysTlsError` 的八個變體。 |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — `DarwinIoDriverError` 與 `DarwinIoOpKind` 變體、`from_errno`、`is_retryable` 以及 `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`。就緒通知機制已透過真實管線（pipe）、單次計時器與被拒絕的註冊情境完成驗證。 |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — 跨 `libsystem`、`mach`、`errno`、`tls`、`io`、`thread` 與 `time` 的傘狀路徑等價性。 |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11`（與 Darwin 的 `35` 不同）、`EWOULDBLOCK≡EAGAIN`、低位 POSIX `1..=30` 序列相異性與述詞互斥性。 |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*`（`1`/`2`/`4`）、Linux 專屬 `MAP_*`（`MAP_ANON=0x20`、`MAP_ANONYMOUS≡MAP_ANON`）與成對相異性。 |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — Linux 時鐘 ID（`REALTIME=0`、`MONOTONIC=1`、`BOOTTIME=7`、`TAI=11`）與成對相異性。 |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — `AT_*` 輔助向量常數（`NULL=0`、`PAGESZ=6`、`RANDOM=25`、`SYSINFO_EHDR=33`）與連續的 UID/EUID/GID/EGID 識別碼。 |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — `CLONE_*` 旗標（`VM=0x100`..`NEWPID=0x20000000`）、`SIGCHLD=17` 與成對二的冪互斥性。即時 `clone(2)` 暫緩驗證。 |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — `arch_prctl` 操作（`SET_GS=0x1001`..`GET_GS=0x1004`）、`TLS_ALIGN=64`、`STACK_GUARD_MAGIC` 與 `MAX_CONTEXT_SLOTS=256`。即時 TCB 暫緩驗證。 |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — `io_uring` `SETUP` / `ENTER` / `REGISTER` 常數與位元旗標。即時 `io_uring` 環狀緩衝區暫緩驗證。 |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — 架構無關的 ABI 常數（`TIOCGWINSZ`、`fcntl` 操作、`FD_CLOEXEC`、`O_NONBLOCK`、等待旗標、futex 操作）。`SYS_*` 編號與原始 `syscall6` 暫緩驗證。 |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — aarch64 `SYS_*` 編號（`READ=63`、`WRITE=64`、`CLOSE=57`、`OPENAT2=437`、連續的讀寫區塊、`SYS_FSYNC+1=SYS_FDATASYNC`）。x86_64 值受平台條件閘控。 |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — `PROT_*`/`MAP_*` 互斥性、`MAP_ANON≡MAP_ANONYMOUS`、`errno` 分類、`CLOCK_*` 相異性與跨平台差異檢查。AOT 驗證需要 Linux 目標（`@cfg(target_os="linux")`）。 |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — `BpfError` 八變體 ADT（`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`）、`Display`、`Eq` 定律、彙總漏斗與感知 errno 的錯誤類別派送。 |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — 純 Verum `SYS_BPF` 映射載入器；已涵蓋 `MapType` 判別值單射性與線纜標籤、`MapConfig` 邊界、描述子欄位及結果／值緩衝區形態。即時 `bpf(2)` 系統呼叫 CRUD 需要具備 BPF 權限的 Linux 主機。 |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — 純 Verum `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` 程式載入器與掛載器（符合 x86_64 與 aarch64 UAPI `<linux/bpf.h>`、無 libc、無 C 墊片）；已涵蓋 `ProgramType` 與 `AttachType` 判別值、位元組碼與描述子往返、相異的連結／程式 fd、授權欄位與驗證器／錯誤結果形態。即時載入與掛載需要 Linux 主機。 |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — 已涵蓋傘狀重新匯出資料合約，以及純 Verum XDP / TC / socket-filter / tracepoint / kprobe / cgroup 程式、映射與連結組裝。即時 `load_program`、掛載與映射操作需要 Linux 主機。 |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — 涵蓋所有四個嚴重度領域的 `NTSTATUS` 常數、嚴重度位元派送（`is_success` / `is_information` / `is_warning` / `is_error`）、位元欄位存取子（`code` / `facility` / `status_code`）、`to_win32_error`、`name()`，以及重試／找不到／拒絕存取分類器。 |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — Win32 常數（`MEM_*`、`PAGE_*`、`FILE_*`、`CREATE_*`、`OPEN_*`、`ERROR_*`、`WAIT_*`、標準控制代碼、`TLS_OUT_OF_INDEXES`）與位元遮罩互斥性。FFI 繫結（`CreateFileW`、`ReadFile`、`WaitForSingleObject` …）暫緩至 Windows 執行器驗證。 |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — `Handle` 新型別、`OBJ_*` 物件屬性旗標、標準與 `FILE_*` 存取遮罩常數，以及 `NtCreateFile` 處置碼。`Nt*` FFI 繫結暫緩至 Windows 執行器驗證。 |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`、`CONTEXT_STACK_DEPTH=8`、`TCB_MAGIC`、堆疊／保護頁面常數，以及附帶 `Display` 的 `WindowsTlsError` 八變體 ADT。TCB 配置與 `TlsAlloc` 暫緩至 Windows 執行器驗證。 |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — 時間尺度常數、`WINDOWS_EPOCH_OFFSET` 以及 `WindowsDuration` 算術與換算。`WindowsInstant`（`QueryPerformanceCounter`）、`sleep` 與 `system_time` 暫緩至 Windows 執行器驗證。 |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`、`Once` 狀態常數以及附帶 `message()` 的 `WindowsThreadError` 十一變體 ADT。即時執行緒與同步原語暫緩至 Windows 執行器驗證。 |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — Windows socket 常數（`AF_INET6=23`、`SOL_SOCKET=0xFFFF`、`SO_ERROR=0x1007`、`INVALID_SOCKET`）以及 `WindowsSockaddrIn` / `WindowsSockaddrIn6` 佈局。`ws2_32.dll` FFI 繫結暫緩至 Windows 執行器驗證。 |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`、逾時常數與 `WindowsIoToken` 往返。`IocpDriver` 與非同步 I/O 操作暫緩至 Windows 執行器驗證。 |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 跨 Windows 子模組的傘狀可達性與值保留測試 — 每個文件化的重新匯出項目（`NtStatus` + `STATUS_*` / `kernel32` `Handle` 常數 + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_`/`INVALID_HANDLE_VALUE` / TLS 常數 / 時間尺度階梯 / winsock POSIX 相容性差異清單）皆能於編譯期解析並在執行期產生預期值。 |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — 單元、性質、整合與迴歸測試套件。涵蓋 `BumpAllocator` 增量算術（對齊捨入、循序配置、OOM 時回傳哨兵值 0、重設語意）、`used() + remaining() == capacity()` 不變量、`remaining` 單調遞減、相對於緩衝區基底的對齊合約，以及 OOM 時**不**推進偏移量之缺陷類別釘選。`RingBuffer` 在正數與零容量下的空／滿／長度不變量。`PanicAction` 三變體窮舉派送。整合測試：`Maybe<Int>` OOM 漏斗、啟動載入器結構表模式、雙獨立配置器共存，以及 `List<Int>` 指標收集遞增順序。揮發性 MMIO 推入／彈出與受 `@cfg(runtime="embedded")` 閘控的路徑（`set_panic_action` / `embedded_panic` / `Custom` 處理器）則由語言層級的嵌入式一致性測試套件涵蓋。 |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — 單元、性質、整合與迴歸測試套件。涵蓋跨越 `Int`/`Text`/`Bool`/`Int.max`/`Int.min` 邊界的 `block_on` 恆等性；涵蓋 3 種函式形態的 `spawn_sync` 內聯執行恆等性；`SyncChannel<T>` 雙狀態生命週期（`Empty → Full(T) → Empty`）、於 `Full` 狀態傳送時保留既有值（缺陷類別釘選）、於 `Empty` 狀態接收回傳 `None` 以及 N 輪交替操作後回到 `Empty`；`NoOpMutex<T>` 涵蓋 `Int` 定義域的酬載恆等掃描與鎖定／解鎖保留數值。整合測試：`SyncChannel` 生產者／消費者管線將 `List<Int>` 汲取至累加器並將接收值收集回 `List` 以及 8 輪重傳模式；`NoOpMutex<IntPair>` 自訂記錄酬載。`@cfg(runtime="none")` 建置模式閘控驗證與編譯期 `select`/通道拒絕仍分別追蹤。 |
| `mod.vr`（傘狀模組）| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — 跨越 `PAGE_SIZE`、`MAX_CONTEXT_SLOTS`、`CONTEXT_STACK_DEPTH`、`USIZE_BITS` 與重新匯出型別（`OSError`、`Fd`、`MemoryRegion`、`BarrierKind`、`MemoryFlags`、`InitError`、`TimeSpec`、`SysContextError`、`MemProt`、`SysMemoryOrdering`、`MapFlags`）的傘狀重新匯出路徑等價性與常數不變量。平台條件式重新匯出（`linux`/`darwin`/`windows`）與 `@cfg(runtime=*)` 掛載需要針對特定目標平台進行驗證。 |

---

## 位元欄位與 MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — 位元操作原語 {#core-sys-bitfield-bit-manipulation-primitives}

> **狀態：partial**。
>
> 8 個自由函式加上 `field_mask` 與 `USIZE_BITS` 定義於 `core/sys/bitfield.vr`，並透過 `core/sys/mod.vr`（`bitfield.{...}`）重新匯出。該實作為 `pure`、`@inline(always)`，且除了文件記載的 `width == 0` 與 `width >= USIZE_BITS` 邊界外皆無分支（branchless）— 在單態化（monomorphisation）下，每次呼叫皆降階為一至兩道 CPU 指令，並在引數為編譯期常數時自動折疊。
>
> 在 `--interp` 下，單元、性質、整合與迴歸測試套件涵蓋了跨模組自由函式呼叫與位元欄位往返操作。在嚴格 AOT 下，傘狀位元欄位重新匯出（例如 `mount core.sys.{extract_bits}`）與 `USize` 值上的位元反相（`!mask`）皆可乾淨編譯；更廣泛的 AOT 測試套件一致性則另外追蹤。

#### 標準 API 介面 {#canonical-api-surface}

所有操作皆在 `USize` 上執行 — 這是與 `BitfieldElement` 協定的 `to_bits / from_bits` 通用格式配對的平台原生位元欄位字組。在任何 64 位元目標上，其 LLVM 降階與 `UInt64` 逐位元相同；在 32 位元嵌入式目標上，`USize` 窄化為 32 位元，所有操作亦隨之配合。

```verum
mount core.sys.bitfield;

// --- 位元寬度常數 ----------------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- 單一位元操作 ----------------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- 遮罩操作 --------------------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- 欄位操作 --------------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### 邊界表 {#boundary-table}

令 `N = USIZE_BITS`。每個欄位操作皆將邊界情況移出熱路徑（hot path），使呼叫無論底層指令集有何特性，在 `0..=N` 範圍內皆為全定義（total）。

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value`（無欄位、不更動） | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N`（滿寬） | `value`（完整直通讀取） | `bits`（完整覆寫） | `!0`（全 1） |

之所以要獨立處理 `width >= USIZE_BITS`，是因為 LLVM 將 `N >= bit_width` 時的 `shl ?, N` 定義為 poison 值；而在 x86_64 上，硬體還會進一步將位移量遮罩至 `N-1`，導致產生 `1 << 0 = 1` 而非「全 1」。若未抽離此邊界處理，熱路徑運算式將在邊界上產生未定義行為（UB）；抽離之後，每次呼叫皆有明確定義。

#### 代數定律 {#algebraic-laws}

每個操作皆帶有代數合約：

| 操作 | 定律 |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **冪等性**：使用相同遮罩或索引連續套用兩次，效果與套用一次相同。 |
| `toggle_bit` | **自我反演**：`toggle_bit(toggle_bit(v, n), n) == v`。 |
| `extract_bits ∘ insert_bits` | **往返性**：對於任意 `o + w ≤ USIZE_BITS`，`extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)`。 |
| `field_mask` | **互斥聯集**：當 `o + w + k ≤ USIZE_BITS` 時，`field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`。 |
| `insert_bits` | **相鄰欄位獨立性**：維持 `[o, o + w)` 範圍外的所有位元不變。 |
| `test_bit` ↔ `extract_bits` | 對於每個 `n < USIZE_BITS`，`test_bit(v, n) == (extract_bits(v, n, 1) == 1)`。 |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)`（單一位元形式即為特化為單位遮罩的遮罩形式）。`clear_bit` ↔ `clear_bits` 亦同。 |

#### 呼叫端合約（非執行期強制檢查） {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  適用於 *_bit 操作
offset + width <= USIZE_BITS    適用於 *_bits / extract / insert
width <= USIZE_BITS             適用於 field_mask / extract / insert
```

違反這些合約會靜默產生底層位移的 LLVM-poison 值；後續計算仍維持已定義但無意義的結果。位元欄位程式碼產生的呼叫端點會從周圍的 `@bits(N)` 註解證明這些不變量，因此執行期檢查只會造成純粹的效能負擔。

#### 範例 — 封裝感測器取樣 {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16 位元封裝取樣：4 位元通道 | 12 位元數值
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

#### `BitfieldElement` 與 `Bitfield` 協定 {#bitfieldelement-and-bitfield-protocols}

這些協定是編譯器產生的 `@bitfield` 型別之基礎（請參閱下方 `@bitfield` 屬性）：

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

編譯器會為任何標註 `@bitfield` 的型別自動衍生 `Bitfield`。位元欄位欄位有一項絕對限制：不可取得其位址（禁止 `&field`）。總位元數必須對齊位元組邊界（或使用明確的 `@padding`）。

#### `@bitfield` 屬性與衍生型別 {#bitfield-attribute-and-derived-types}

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

編譯期驗證輔助函式（供 `@bitfield` 降階使用）：

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### 已知限制 {#open-defects}

兩項語言層級限制會影響跨模組匯入常數或裸露變體的呼叫端：

| 領域 | 限制 | 變通方式 |
|---|---|---|
| 選擇性 `public const` 掛載 | `mount X.{public_const}` 不會為程式碼產生階段註冊該常數名稱，導致回報未定義變數。 | 使用模組限定存取（`mount X; X.CONST`）。 |
| AOT 下的裸露變體回傳運算式 | 在回傳運算式中使用未限定的變體時，AOT 編譯可能會回報 `undefined variable: <VariantName>`。 | 以其型別名稱限定該變體（例如 `Resolution.RsSeconds`）。 |

### MMIO — 記憶體映射 I/O {#mmio-memory-mapped-i-o}

```verum
// 模式說明硬體允許的操作，而非存取的排序方式 —
// 每次 MMIO 存取依建構即為 volatile。
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister` 以模式作為型別參數而非儲存該模式，
// 並於編譯期從位址建構。
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// 來自 core.intrinsics.lowlevel.mmio，於此處重新匯出。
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

當後續記憶體操作必須排在暫存器讀取之後時，請使用 `volatile_load_acquire`。當較早的操作必須排在暫存器寫入之前時，請使用 `volatile_store_release`。`core.sys.mmio` 亦匯出 `BarrierKind` 供呼叫 `barrier` 使用。目前 `barrier` 的主機實作內容為空函式體。

### 中斷 {#interrupts}

`core.sys.interrupt.InterruptCell<T>` 儲存單一數值。傳給 `try_with` 的同步回呼函式會取得該數值的所有權，並回傳 `(replacement, result)`。儲存格會安裝該替換值並回傳 `Result.Ok(result)`。回傳的結果可以借用呼叫端另外獨立提供的值。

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

遞迴呼叫或另一個嘗試更新同一個儲存格的呼叫端會立即收到 `Result.Err(InterruptCellError.Busy)`。若回呼函式發生堆疊展開（unwind），守衛會釋放該儲存格，且後續存取將回傳 `InterruptCellError.Poisoned`。擁有該儲存格獨占存取權的呼叫端可使用 `get_mut()` 取得 `Result<&mut T, InterruptCellError>`。`InterruptCellError` 實作 `Display`、`Debug`、`PartialEq` 與 `Eq`。

`with_disabled` 會在 `CriticalSection` 內套用相同的更新。在實作硬體中斷遮罩的目標上，其守衛會儲存並還原區域中斷遮罩。在託管（hosted）程序中，由作業系統控制該遮罩，並由儲存格的鎖來序列化更新操作。

---

## 權限閘控 {#permission-gating-12-p3-2}

每個原始系統呼叫內建函式（`syscall0..=syscall6`、`IntrinsicCategory.Syscall`）皆註冊有 `IntrinsicHint.RequiresPermission` 標記。程式碼產生器會查詢該標記，並在內建函式主體前插入 `__permission_check(scope, target) -> Result<(), PermissionDenied>` 閘道，使遭列入拒絕清單的上下文（沙盒指令碼、權能衰減的子常式）收到強型別的拒絕結果，而非靜默存取作業系統資源。

該標記在內建函式註冊表層級透過兩項固定檢查（pin check）強制執行：

- 每個 `Syscall` 類別的內建函式皆須帶有此提示；新增時若遺漏，將在建置註冊表時明確失敗。
- 恰好帶有 `IoEffect` 的 `Time`、`Platform` 與 `Logging` 內建函式**不可**帶有 `RequiresPermission`。對這些函式進行閘控會迫使每次 `print()` 與 `monotonic_nanos()` 皆經過權限路由器，卻無任何安全性收益（因不涉及呼叫端可控的資源目標）。

程式碼產生器端的權限檢查插入機制（含每 `(scope, target)` 快取）目前在降階階段尚未啟用。

## 平台特定模組 {#platform-specific-modules}

### Linux（`@cfg(target_os = "linux")`） {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// 直接六引數系統呼叫（x86_64 `syscall` / aarch64 `svc #0`）
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// 常用系統呼叫封裝
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// 程序
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// 同步與時間（規範的 futex API 位於 core.sys.linux.thread）
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// I/O 驅動程式（core.sys.linux.io）
// IoUringDriver, EpollDriver

// 同步原語（core.sys.linux.thread — 基於 futex）
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### 純 Verum Linux eBPF 載入器（`core.sys.linux.bpf`） {#linux-ebpf-loader}

`core.sys.linux.bpf`（`mod.vr`、`error.vr`、`map.vr`、`program.vr`）直接以純 Verum 在原始 `SYS_BPF`、`SYS_PERF_EVENT_OPEN` 與 `SYS_IOCTL` 系統呼叫之上實作 Linux eBPF 程式載入、映射 CRUD 與掛載，符合 x86_64 與 aarch64 `<linux/bpf.h>` UAPI — 不含任何 libc 與任何 C/C++ 墊片。

| 子模組 | 型別 | 函式 |
|---|---|---|
| `bpf.error` | `BpfError`（`OsError { errno }`、`VerifierRejected { log }`、`InvalidAttachType { program, attach }`、`FeatureNotSupported(Text)`、`MapTypeMismatch { expected, actual }`、`SizeMismatch { expected, actual }`、`NotFound`、`UnsupportedHelper(UInt32)`） | `Display`、`Debug`、`PartialEq`、`Eq` |
| `bpf.map` | `MapType`（`Hash`、`Array`、`ProgArray`、`PerfEventArray`、`PercpuHash`、`PercpuArray`、`StackTrace`、`CgroupArray`、`LruHash`、`LpmTrie`、`Sockmap`、`RingBuf`、`BloomFilter` …）、`MapConfig`、`MapDescriptor` | `create_map(config: &MapConfig)`、`map_lookup(map, key, value_out)`、`map_update(map, key, value, flags)`、`map_delete(map, key)`、`map_iterate(map)` |
| `bpf.program` | `ProgramType`（`SocketFilter`、`Kprobe`、`SchedCls`、`SchedAct`、`Tracepoint`、`Xdp`、`PerfEvent`、`CgroupSkb`、`Tracing`、`Lsm`、`Syscall` …）、`AttachType`（`CgroupInetIngress`、`XdpDrv`、`PerfEvent`、`TraceFentry` …）、`ProgramBytecode`、`ProgramDescriptor`、`Link` | `load_program(bytecode: &ProgramBytecode)`、`attach_xdp`、`attach_tc`、`attach_cgroup`、`attach_tracepoint`、`attach_kprobe` |

### macOS（`@cfg(target_os = "macos")`） {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// libSystem.B.dylib FFI 與作業系統熵源封裝
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Mach VM 原語
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows（`@cfg(target_os = "windows")`） {#windows-cfg-targetos-windows}

Windows 標準串流透過 `GetStdHandle` 解析 `FileDesc.STDIN`、`FileDesc.STDOUT` 與 `FileDesc.STDERR`。其他檔案描述子則攜帶其既有的 Win32 控制代碼。同步讀寫會將位元組緩衝區傳給 `ReadFile` 或 `WriteFile`，並回報 Windows 所提供的位元組計數。讀取時若遭遇檔案結尾（EOF）或管線中斷（broken pipe），則回傳零位元組。

`core.sys.windows.kernel32` 以系統呼叫慣例從 `kernel32.dll` 匯入 `GetStdHandle`、`GetLastError`、`ReadFile` 與 `WriteFile`，並宣告 `CreateFileW`、`VirtualAlloc` 與 `VirtualFree` 等檔案與虛擬記憶體 API。`NtCreateFile` 等原生檔案 API 則宣告於 `core.sys.windows.ntdll`。Windows I/O 完成連接埠驅動程式可作為 `core.sys.windows.IocpDriver` 使用。

Winsock2 網路支援（`core.sys.windows.winsock2`，底層由 `ws2_32.dll` 支撐）自 `core.sys.windows` 重新匯出。雖然連線、定址與資料報輔助函式採用與 POSIX 相容的別名（`socket`、`connect`、`bind`、`listen`、`accept`、`accept4`、`send`、`recv`、`sendto`、`recvfrom`、`shutdown`、`getsockname`、`getpeername`），但 socket I/O 與關閉僅以明確的 `winsock_read`、`winsock_write` 與 `winsock_close` 名稱公開 — `core.sys.windows` 特意省略了裸露的 `read`、`write` 與 `close` 別名，以免跨模組遮蔽檔案／控制代碼操作。

---

## 替代執行期 {#alternative-runtimes}

### 嵌入式（`@cfg(runtime = "embedded")`） {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// 建構於呼叫端提供之靜態緩衝區上的增量配置器（無堆積）
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // OOM 時回傳 0
alloc.reset();                   // O(1) 重設至偏移量 0

// 固定容量環形緩衝區與無堆積 panic 處置動作（Halt | Reset | Custom）
```

### `no_runtime`（`@cfg(runtime = "none")` 或 `@cfg(runtime = "embedded")`） {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// 用於裸機 / 啟動載入器建置的同步化非同步轉同步存根：
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — 單一元素同步緩衝區
// NoOpMutex<T> — 單執行緒無操作鎖
```

---

## 交叉參考 {#cross-references}

- **[mem](/zh-tw/docs/stdlib/mem)** — `os_alloc` 為區段配置器提供記憶體。
- **[io](/zh-tw/docs/stdlib/io)** — 檔案操作透過 `sys.file_ops` 呼叫。
- **[net](/zh-tw/docs/stdlib/net)** — TCP/UDP 使用 `sys.net_ops` 與 I/O 引擎。
- **[async](/zh-tw/docs/stdlib/async)** — 執行器（executor）使用 I/O 引擎進行就緒通知。
- **[intrinsics → runtime](/zh-tw/docs/stdlib/intrinsics)** — 低階時間、TLS 與系統呼叫內建函式。
