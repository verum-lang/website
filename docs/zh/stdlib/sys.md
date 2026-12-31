---
sidebar_position: 3
title: sys
description: V-LLSI 内核引导 — 直接系统调用、I/O 引擎与平台抽象。
status: partial
status_detail: "平台系统调用绑定、操作系统时间/进程/内存桥接以及 V-LLSI 抽象在 Linux、macOS 与 Windows 上具有部分（partial）解释器与原生覆盖率；嵌入式与无运行时（no-runtime）模块受构建条件限制并单独测试。"
locale: "zh"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/zh/docs/stdlib/sys"
---

# `core.sys` — V-LLSI 内核引导 {#core-sys-v-llsi-kernel-bootstrap}

`sys` 是供 `io`、`net`、`async` 和 `mem` 等高层模块使用的最底层操作系统接口。

**V-LLSI** = Verum 底层系统接口（Verum Low-Level System Interface）。其生成代码的 AOT 运行时边界为：

- **Linux**：通过 `syscall_raw` 直接执行 `syscall` / `svc #0` 指令。
- **macOS**：通过 `libSystem.B.dylib` 使用 Apple 稳定 ABI（Mach + Darwin）。
- **Windows**：仅使用 `kernel32.dll` + `ntdll.dll`。
- **Embedded** / **no_runtime**：指针碰撞分配器（bump allocator），无系统调用，异步使用存根实现。

这些是对生成代码的要求，并不意味着当前所有 AOT 路径均已完全符合。宿主解释器可以使用 libc 或系统库，但需满足 CLI 可移植性和一致的 API 语义。请参阅[AOT 无 libc 状态与宿主兼容性边界](/zh/docs/architecture/no-libc-architecture)。

大多数用户代码永远不需要直接导入 `sys`。本页主要面向运行时作者、驱动开发者和内核工程师。

### 选择 `core.sys` 表层 {#choosing-a-sys-surface}

| 目标 | 优先选择 | 说明 |
|---|---|---|
| 应用中的可移植文件、进程、时间或套接字 I/O | [`core.io`](./io.md)、[`core.net`](./net.md)、[`core.time`](./time.md) | 构建于 `core.sys` 之上的高层 API，具备跨平台易用性 |
| 可移植底层描述符、错误与封装后的系统操作 | `core.sys.common`、`core.sys.error`、`core.sys.{file,time,net,process}_ops`、`core.sys.io_engine` | 跨平台 `FileDesc`、`OSError` / `OSErrorKind`、`IOVec` 与多路复用器抽象 |
| 平台特定系统调用、Mach/Win32 API 或 Linux eBPF | `core.sys.linux.*`、`core.sys.darwin.*`、`core.sys.windows.*` | 受 `@cfg(target_os = "...")` 门控；下方可查看各平台覆盖范围 |
| 裸机、固件、MMIO 寄存器或无运行时目标 | `core.sys.embedded`、`core.sys.no_runtime`、`core.sys.mmio`、`core.sys.bitfield`、`core.sys.interrupt` | 不包含在默认宿主烘焙中；在裸机/嵌入式配置文件下启用 |

## 快速开始 {#quick-start}

将原始目标操作系统错误码归类为可移植的 `OSErrorKind` 值，并使用 `FileDesc` 包装原始文件描述符：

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

### 环分层 {#ring-layering}

| 子模块 | 环 | 职责 |
|---|---|---|
| `core.sys`（伞形模块、`common`、`error`、`cabi`、`init`、`io_engine`、`bitfield`、`mmio`、`*_ops`、`process_native`、`fs_watch`、`locking`、`durability`、`linux/*`、`darwin/*`、`windows/*`、`embedded`、`no_runtime`） | **Ring 1（`platform`，内聚层）** | 操作系统系统调用、ABI、TLS 与硬件边界（与 `core.mem`、`core.sync.atomic`、`core.intrinsics.lowlevel`、`core.simd` 内聚）。 |
| `core.sys.interrupt` | **Ring 2（`data`）** | 构建于 `core.sync` 之上的 `InterruptCell<T>` 与 `CriticalSection` 封装。 |
| `core.sys.signal` | **Ring 3（`runtime`）** | `Signal` ADT、信号处置、`SignalFlag`、`SignalRegistration` 以及异步工作线程信号分发（`core.signal` 直接构建于此模块之上）。 |

| 领域 | 文件 |
|---|---|
| 公共类型与错误分类 | `common.vr`、`error.vr`（`OSErrorKind`） |
| C-ABI FFI 整型别名 | `cabi.vr`（`CInt`、`CUInt`、`CLong`、`CULong`、`CSize`、`CSSize`、`COff`、`CMode`、`CPid`、`CUid`、`CGid`、`CClockId`、`CSockLen`、`CFd`） |
| 原始系统调用绑定 | `core/intrinsics/runtime/os.vr`（规范归属位置；`core/sys/raw.vr` 已不再存在）。 |
| 封装操作 | `file_ops.vr`、`time_ops.vr`、`net_ops.vr`、`process_ops.vr`、`context_ops.vr`（各自挂载来自 `core.intrinsics.runtime.os.{...}` 的原始内建函数）。 |
| 原生 fork 安全进程派生 | `process_native.vr`（`SpawnResult`、`native_spawn`、`native_kill`、`native_fd_write_all`、`native_fd_read_chunk`） |
| I/O 抽象与文件系统监视 | `io_engine.vr`、`fs_watch.vr` |
| 初始化 | `init.vr`（`verum_init()`、`verum_shutdown()`、`InitError`） |
| 信号 | `signal.vr`（`Signal`、`SignalFlag`、`SignalRegistration`、`on_signal`、`ignore_signal`、`reset_signal`、`raise_signal`） |
| 硬件控制 | `bitfield.vr`、`mmio.vr`、`interrupt.vr` |
| 字节范围文件锁 | `locking/mod.vr`（`LockHandle` 仿射 RAII） |
| 崩溃安全持久化 | `durability.vr`（`full_fsync`、`sync_directory`） |
| 替代运行时 | `embedded.vr`、`no_runtime.vr` |
| Linux（`@cfg(target_os="linux")`） | `syscall.vr`、`arch.vr`、`errno.vr`、`auxv.vr`、`io.vr`、`mem.vr`、`signal_watch.vr`、`thread.vr`、`time.vr`、`tls.vr`、`bpf/`（`mod.vr`、`error.vr`、`map.vr`、`program.vr` — 直接构建于 `SYS_BPF`、`SYS_PERF_EVENT_OPEN` 与 `SYS_IOCTL` 之上的纯 Verum eBPF 映射表 + 程序加载器）。同时支持 x86_64 与 aarch64 — 架构相关的系统调用号位于 `arch.vr` 中并由 `syscall.vr` 重新导出；仅限 x86_64 的传统系统调用（`open`、`stat`、`mkdir` 等）受 `@cfg(target_arch="x86_64")` 条件门控，而可移植的 `*at` 变体（`openat`、`newfstatat`、`mkdirat` 等）在两种架构上均可用。 |
| macOS（`@cfg(target_os="macos")`） | `libsystem.vr`、`mach.vr`、`io.vr`、`errno.vr`、`signal_watch.vr`、`thread.vr`、`time.vr`、`tls.vr` |
| Windows（`@cfg(target_os="windows")`） | `kernel32.vr`、`ntdll.vr`、`io.vr`、`winerror.vr`、`bcrypt.vr`、`thread.vr`、`time.vr`、`tls.vr`、`ntstatus.vr`、`winsock2.vr` |

---

## 平台覆盖范围 {#platform-coverage}

`core.sys` 是标准库中的最底层：针对操作系统的轻量封装，按平台进行条件门控。可用的功能取决于你所构建的目标平台，且不同平台之间的差异足够大，需要在规划时予以考虑。

`core.sys` 伞形模块以及全部 Linux（`core.sys.linux.*`）和 Windows（`core.sys.windows.*`）平台模块在其各自目标三元组（`@cfg(target_os = "linux")` 与 `@cfg(target_os = "windows")`）下均可通过源码准入；目标主机上的运行时行为在下方按模块单独跟进。

:::caution{title="覆盖范围因模块和目标平台而异"}

下表汇总了已记录的模块审计结果，并非最新的跨平台重新验证。请结合对应模块页面及链接的审计报告一同阅读各行内容。解释器测试套件通过并不代表原生或 Windows 平台已经受支持。具体而言：

* Windows 系统调用绑定（`core.sys.windows.*`）以及 `core.io.file` / `core.io.fs` 的目录与宽路径包装器已通过 `@cfg(target_os = "windows")` 源码准入，但其在 Windows 主机上的运行时行为在 CI 中仍未验证。详情请参阅[文件 I/O](./io.md)。
* 部分 `core.sys` 接口仅能通过解释器访问；对于挂载标准库子模块的程序，其预先编译（AOT）路径则是另一回事，本页面不作回答。

:::

## 公共类型 {#common-types}

`OSError` 通过公开的 `code` 和 `message` 字段暴露原始平台失败信息。`OSError.from_code(code)` 从原生错误码构造错误；`OSError.new(code, message)` 保留提供的诊断信息。`kind()` 返回针对编译目标平台的 `OSErrorKind` 分类。该分类类型可从 `core.sys.error` 和 `core.sys.common` 获取。

分类使用 Linux errno、macOS errno 或 Windows WinError 常量（在 Windows 域中包含 Winsock 错误）。不同系统中相同的整数值并不一定表示相同的失败原因。`would_block()` 和 `interrupted()` 使用这种目标平台特定的分类。未识别的错误码以及未声明分类表的目标平台将返回 `OSErrorKind.Unknown`；原始 `Int` 错误码与消息仍会保留。诊断文本不决定错误分类。

| 类型 | 含义 |
|------|---------|
| `OSError` | 原生 `code: Int` 与 `message: Text`，通过 `kind()` 提供可移植分类。 |
| `FileDesc` | 包装 `Int` 文件描述符的独立类型。 |
| `IOVec` | 用于向量 I/O 的字节缓冲区地址与长度。 |
| `PageSize` | `USize` 的类型别名。 |
| `MemProt` | 读、写和执行权限。使用 `MemProt` 上的 `NONE`、`READ`、`READ_WRITE`、`READ_EXEC` 或 `READ_WRITE_EXEC`。 |
| `MapFlags` | 共享与放置标志。`MapFlags.PRIVATE_ANON` 创建私有匿名映射。`MapFlags.SHARED` 共享基于文件的映射。 |
| `SysMemoryOrdering` | `core.sys.common` 中的底层内存序枚举，重导出为 `core.sys.SysMemoryOrdering`（特意添加前缀以免遮蔽 `core.sync.atomic.MemoryOrdering`）。 |

### 可移植操作系统错误分类 — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` 将原始目标操作系统错误码（Linux/macOS 上的 `errno`、Windows 上的 Win32/Winsock `WinError`）归类为 15 变体的 `OSErrorKind` 枚举，而不会混淆各平台的数值表：

| 变体 | Linux / macOS `errno` | Windows `WinError` / Winsock |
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
| `Unknown` | 其他任意错误码或未声明的目标平台 | 其他任意错误码 |

### C-ABI 整型别名 — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

`core/sys/{linux,darwin,windows}` 中的每个 `extern` 块均使用来自 `core.sys.cabi` 的定宽 C-ABI 元组新类型，而非 Verum 原生的 64 位 `Int`，以防止在 FFI 边界发生 ABI 不匹配：

| Verum 类型 | 底层类型 | C / POSIX 类型 | 常见用途 |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | 文件描述符、信号编号、`errno`、标志位 |
| `CUInt` | `(UInt32)` | `unsigned int` | 无符号计数与标志位 |
| `CLong` | `(Int)` | `long`（POSIX 64 位） | `time_t`、原生寄存器宽度长整型 |
| `CULong` | `(UInt)` | `unsigned long`（POSIX 64 位） | `ino_t`、`nlink_t`、尺寸 |
| `CSize` | `(USize)` | `size_t` | 缓冲区长度、分配大小 |
| `CSSize` | `(Int)` | `ssize_t` | `read`/`write`/`recv`/`send` 返回计数（出错时为 `-1`） |
| `COff` | `(Int)` | `off_t` | `lseek` 与 `mmap` 偏移量 |
| `CMode` | `(UInt32)` | `mode_t` | `open`/`chmod`/`mkdir` 模式位 |
| `CPid` | `(Int32)` | `pid_t` | 进程与线程 ID（`getpid`、`fork`、`waitpid`） |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | 用户与组 ID |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | `bind`/`connect`/`accept`/`getsockopt` 地址长度 |
| `CFd` | `(Int32)` | POSIX fd (`int`) | 通用原始 fd 别名；哨兵值 `CFD_STDIN` (`0`)、`CFD_STDOUT` (`1`)、`CFD_STDERR` (`2`) |

### 常量 {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // 运行时操作系统页大小请使用 core.sys.page_size()
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## 跨平台文件与随机数辅助函数 — `sys.common` {#cross-platform-file-random-helpers-sys-common}

平台无关的系统调用封装，在统一签名下分派至 `sys.linux` / `sys.darwin` / `sys.windows`。这正是纯 Verum 标准库模块（`core.database.sqlite`、`core.security.aead`、`core.io.file`）实际调用的接口形态。

```verum
// 文件 I/O — 均为定位操作，不改变文件描述符偏移量
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// 文件元数据
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// 持久化
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // macOS 上为 F_FULLFSYNC，Linux 上为 fsync（data_only_fsync 调用 fdatasync）
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// 字节范围劝告式文件锁（POSIX fcntl / Win LockFileEx）
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// 密码学随机数 — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

所有封装都带有 `IntrinsicHint.RequiresPermission`；能力门控由调用方的上下文及编译器能力检查强制执行。错误为**强类型的 `OSError`**，包含原始平台错误码以及本地化消息。

`random_bytes(buf)` 从平台 CSPRNG 填充 `buf`：Linux 上使用遇 `EINTR` 自动重试的直接 `getrandom(2)` 系统调用，macOS 上按 256 字节分块调用 `core.sys.darwin.libsystem.safe_getentropy`，Windows 上使用 `BCryptGenRandom`。`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` 在 Tier 0 与 Tier 1 AOT 中均通过 `@intrinsic("sys_getentropy", buf, len)` 分派，并校验 `0 <= len <= 256` 以及 `len > 0` 时 `buf` 非空。在 Tier 1 AOT 中，`verum_sys_getentropy` 按目标三元组调用操作系统熵源——Darwin 的 `getentropy` 与 `__error`、Linux 上遇 `-EINTR` 重试的直接内联 `SYS_GETRANDOM` 系统调用循环、Windows 的 `ProcessPrng`，以及不支持目标上的 `-ENOSYS`——不包含零填充回退，也不依赖已记录操作系统 ABI 之外的 libc。

## 页对齐 {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## 操作系统内存 {#os-memory}

`core.sys.common` 中的跨平台操作系统直接内存分配（底层由 `mmap` / `VirtualAlloc` 支持，绕过 CBGR（基于能力与代际的引用））：

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

这些函数为 `mem` 中的段分配器提供底层支持。平台特定的内存保护与建议调用（Linux/Darwin 上的 `mmap`、`munmap`、`mprotect`、`madvise`；Windows 上的 `VirtualAlloc`、`VirtualFree`、`VirtualProtect`）位于 `core.sys.linux.mem`、`core.sys.darwin.libsystem` 和 `core.sys.windows.kernel32` 中。

---

## 线程与 TLS {#threads-and-tls}

从 `core.sys` 导出的跨平台线程与 CPU 辅助函数：

```verum
public fn get_thread_id() -> UInt64          // 操作系统原生线程 ID（core.sys.common）
public fn num_cpus() -> Int                  // 在线 CPU 核心数（core.sys）
```

操作系统线程创建与底层同步原语位于目标平台特定模块中：

| 平台模块 | 线程类型与辅助函数 | 同步类型 |
|---|---|---|
| `core.sys.linux.thread` | `Thread`（`LinuxThread` 别名）、`ThreadFn`、`ThreadError`、`spawn`（由 `core.sys` 重导出为 `spawn_thread`）、`yield_now`、`futex_wait`、`futex_wake`、`futex_requeue` | `LinuxMutex`、`LinuxCondvar`、`LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread`（`DarwinThread` 别名）、`ThreadFn`、`ThreadError`、`spawn`、`yield_now`、`current_thread`、`current_tid`、`futex_wait`、`futex_wake` | `DarwinMutex`、`DarwinCondvar`、`DarwinSpinLock`、`DarwinOnce`、`FutexMutex`、`FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`、`ThreadFunc`、`WindowsThreadError`、`spawn`、`yield_now`、`current_thread_id`、`futex_wait`、`futex_wake`（无前缀的 `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` 别名由 `core.sys.windows` 重导出） | `WindowsMutex`、`WindowsCondvar`、`WindowsSpinLock`、`WindowsOnce`、`Win32Semaphore` |

### TLS（线程局部存储） {#tls-thread-local-storage}

各平台的 TLS 引导模块（`core.sys.linux.tls`、`core.sys.darwin.tls`、`core.sys.windows.tls`）通过 `init_main_thread_tls`、`create_thread_tls`、`cleanup_thread_tls`、`get_current_tcb`、`get_tid_fast` 与 `check_stack_guard` 管理每线程控制块（`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`），并提供每线程上下文槽位操作（`ctx_get`、`ctx_set`、`ctx_clear`、`ctx_push`、`ctx_pop`）。在 Linux 上，`core.sys.linux.tls` 通过底层运行时 TLS 内建函数（`tls_read_ptr`、`tls_write_ptr`、`tls_read_i32`、`tls_write_i32`、`tls_read_usize`、`tls_write_usize`）读写 TCB 字段。

---

## 上下文系统（V-LLSI 存储） {#context-system-v-llsi-storage}

动态 `using` / `provide` 系统将其绑定存储在每线程 TLS 上下文槽位中（`MAX_CONTEXT_SLOTS = 256`，`CONTEXT_STACK_DEPTH = 8`），底层由 VBC/AOT 槽位与帧内建函数（`ctx_slot_get_pointer`、`ctx_slot_set_pointer`、`ctx_slot_clear`、`context_frame_push`、`context_frame_pop`）支持。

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

用户代码通过 `provide` / `using` 与此系统交互 — 请参阅[语言 → 上下文系统](/zh/docs/language/context-system)。

### `core.sys.context_ops` — 底层 V-LLSI TLS 与依赖注入接口 {#core-sys-contextops-raw-v-llsi-tls-di-surface}

`core.sys.context_ops` 中的轻量封装位于上述带类型 `ctx_*` API 的下一层。它们接收原始以 `Int` 为键的槽位或 type_id，并将其直接传递给底层的解释器 / AOT 内建函数。仅应在运行时实现代码中使用该接口；用户代码应当使用带类型的 `ctx_*` 系列函数。

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // V-LLSI 每线程区域上限

public fn tls_get(slot: Int) -> Int                    // 读取 TLS 槽位
public fn tls_set(slot: Int, value: Int)               // 写入 TLS 槽位

public fn context_provide(type_id: Int, value: Int)    // 压入依赖注入值
public fn context_get(type_id: Int) -> Int             // 获取 type_id 最近一次 provide 的值
public fn context_end(type_id: Int)                    // 弹出最近一次 provide 的值

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // 弹出栈顶（Tier 1 会调用回调）
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // 将栈截断至 depth
```

#### Tier 0 与 Tier 1 契约 {#tier-0-vs-tier-1-contract}

| 操作 | Tier 0（解释器） | Tier 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | 通过 `state.context_stack` 往返读写 | 通过每线程 TCB 往返读写 |
| `context_provide` / `context_get` / `context_end` | 通过 `state.context_stack` 往返读写 | 通过每线程 TCB 往返读写 |
| `defer_register` / `defer_run_to` / `defer_depth` | 维护 `(fn_id, arg)` 栈 — 深度追踪准确 | 维护栈 + 清理回调分派 |
| `defer_execute`（回调调用） | **不触发回调** — 解释器无法合成间接 `fn(Int) -> Int` 分派 | 通过调用帧机制触发调用 |

在 Tier 0 下，V-LLSI 的 TLS、上下文与 `defer` 栈追踪内建函数经由解释器上下文栈执行；`defer_execute` 回调分派在 Tier 1 AOT 中原生执行。一致性测试套件请参阅 `core-tests/sys/context_ops/`。

---

## 值类型 — `sys.io_engine` {#value-types-sys-ioengine}

供下方 I/O 引擎协议使用的精化类型化值类型。

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // 始终非负
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### `EngineDuration` 构造函数与访问器 {#engineduration-constructors-and-accessors}

| 构造函数 | 返回值 |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns（≈ 584 年） |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000`（1 年上限） |

| 访问器 | 返回值 |
|---|---|
| `d.as_nanos()` | `d.0`（恒等） |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | 上限截断于 `EngineDuration.MAX` |
| `d.saturating_sub(other)` | 下限截断于 `EngineDuration.ZERO` |
| `d.to_timespec()` | POSIX `timespec` 投影 |

### `Fd` 谓词 {#fd-predicates}

| 方法 | 语义 |
|---|---|
| `Fd.INVALID` | 哨兵值 `Fd(-1)` |
| `f.as_raw()` | `Int32` 访问器 |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd`（无效时 panic） |

### 标准描述符 {#standard-descriptors}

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
        -> Result<Int{>= 0}, EngineIoError>;   // 基于 `wait` 的默认实现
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

// CompletionOp 变体的载荷字段作用域限定为 `public(in core.sys)`。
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
    | Close { fd: Fd }              // 为 Fd 而非 ValidFd — 可能已关闭
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // 调用方自己的令牌，原样回传
    result: Int32,                  // 负值 = errno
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
type ErrnoCode is Int32 { > 0 };    // 精化类型：errno 永远不会 <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

使用 `submit_one(op, user_data)` 向驱动提交单个操作。对于批量提交，`submit(ops)` 借用由操作与完成标签组成的切片的可变引用。`OpBatch.submit_to` 需要一个可变批次；其 `as_slice()` 方法提供用于检查的只读访问。

驱动会按顺序处理批次。成功的计数表示已接收的前缀长度。如果第一个操作失败，驱动将返回错误。在每个已接收操作的完成或取消得到确认之前，请保持其缓冲区存活；并在整个期间内保持可写缓冲区的独占性。仅在提交时的可变借用并不能强制约束未决操作的生命周期。

`op_timeout(ts)` 按值接收其双字段 `TimeSpec`。

在 Darwin 上，两个空操作（no-op）可以携带相同的 64 位标签。每个操作都会产生一个独立的零字节完成结果，且 `user_data()` 返回原始标签。同一次等待可以同时收集立即结果和内核定时器事件。通用的 Darwin 读写完成仍使用就绪通知；需要获取已传输字节数时，请使用描述符读写 API。

`create_io_engine` 接收队列深度并返回 `some E: IOEngine`。

各平台选择的实现：

- **Linux**：`IoUringDriver`（回退：`EpollDriver`）
- **macOS**：`KqueueDriver`
- **Windows**：`IocpDriver`

`op_read(fd, buffer, offset)` 和 `op_write(fd, buffer, offset)` 保留有符号字节偏移量。传入 `-1` 表示从当前文件位置继续推进，传入 `0` 表示从文件开头开始，传入正偏移量表示执行定位 I/O。两个构造函数都会拒绝小于 `-1` 的偏移量。

在 macOS 上，`KqueueDriver.add_read_oneshot(fd, token)` 注册一次性的读就绪通知；`add_timer(id, milliseconds, token, oneshot)` 注册定时器。`poll(0)` 立即返回，正超时以毫秒为单位，负超时则无限期等待。对于小于返回计数的索引，可读取 `get_event(i)`。完成事件携带原始 64 位令牌。`close()` 会释放描述符，销毁存活的驱动同样会将其关闭。就绪的描述符仍需要执行读操作来传输字节。

`create_io_engine` 会将后端初始化失败转换为 `EngineIoError`。对于 `OSError` 请使用 `EngineIoError.from_os(error)`，对于来自编译目标平台的原生 `Int` 错误码请使用 `EngineIoError.from_os_code(code)`。这两种转换都不会将错误码窄化为 `Int32`。

已知分类会保持结构化；没有可移植分类的错误则会将其操作系统错误码和诊断消息保留在 `Other` 中。当 `io_uring` 初始化失败时，Linux 会尝试 epoll；若该回退也失败，则返回 epoll 错误。工厂函数不会同时保留两个失败信息。

这些转换器解释 errno 或 WinError 错误码，而非 NTSTATUS 值。Windows IOCP 完成路径仍需要正确的 NTSTATUS 转换以及全宽度的完成字节计数；支持可移植错误分类并不证明该完成后端的正确性。

---

## 文件系统监视器 — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

基于各平台内核机制的原生事件驱动文件系统监控：

| 平台 | 后端 |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify（`inotify_init1` + `inotify_add_watch` 直接系统调用） |
| Windows | `ReadDirectoryChangesW`（重叠 I/O + WaitForMultipleObjects） |

亚毫秒级延迟，内核驱动；无轮询开销。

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
    /// 打开一个新的监视器。当原生后端不可用或无法初始化时返回 `Err`。
    public fn new() -> Result<FsWatcher, Text>;

    /// 向监视集合中添加路径。同一路径可多次添加；每次注册都会触发一次事件。
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// 移除先前添加的监视。移除从未添加过的路径也会返回 `Ok`。
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// 等待下一批事件。返回空列表表示超时而非错误。
    /// 超时单位为毫秒；`-1` 表示永久阻塞。
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

这里没有 `.watch()`、`.recv()` 或 `.recv_with_timeout()` — 监视集合通过 `add`/`remove` 管理，事件则通过 `wait` 排空读取，它返回一个列表（`List`），因为一次内核唤醒可能携带多个事件。有界等待使用 `wait(ms)`；阻塞等待使用 `wait(-1)`。

:::caution{title="Tier 0 解释器限制"}
`FsWatcher.new()` 在涉及任何文件系统活动之前就会在解释器下发生 panic：

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

类型本身没有问题 — `FsEventKind` 和 `FsEvent` 的构造、匹配和往返传递均正常 — 其周围的其余 `sys` 层也是如此，这正是该故障容易被忽略的原因：在同一程序中通过 `io.file` 读写文件可以正常工作。上述签名是 `core/` 所声明的内容，也是 AOT 构建所针对编译的接口；解释器不支持实时执行 `FsWatcher.new()`。
:::

---

## 字节范围文件锁 — `sys.locking` {#byte-range-file-locks-sys-locking}

围绕 `sys.common` 中各平台 `fcntl`（Linux 上为 `F_OFD_SETLK`，Darwin 上为 `F_SETLK`）及 `LockFileEx`（Windows）原语的高层强类型封装。用户侧接口通过仿射类型 `LockHandle` 表达生命周期，该句柄在调用 `unlock` 时消耗其接收者，从而避免底层文件描述符上的锁泄漏。

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = “从 start 到 EOF”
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

SQLite 的 5 状态锁协议（SHARED / RESERVED / PENDING / EXCLUSIVE）正是在 `core.database.sqlite.native.l0_vfs.locking` 中基于这些原语构建的。在 POSIX 上为劝告锁，在 Windows 上为强制锁；不支持 NFS（在不支持的文件系统上，`try_lock` 返回 `LockError.IoFailure`）。

---

## 崩溃安全持久化 — `sys.durability` {#crash-safe-persistence-sys-durability}

针对 `sys.common` 中持久化原语的意图命名重导出接口。调用方更倾向于使用 `mount core.sys.durability.{full_fsync, sync_directory}`，而不是直接深入大杂烩式的 common 命名空间，从而让意图在导入点清晰可见。

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

各平台后端：

| 平台 | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | `fsync(fd)` 直接系统调用 | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)`（刷新磁盘写缓存，强于普通 `fsync`） | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | 无操作（NTFS 会同步记录目录更新日志） |

供 [`core.database`](/zh/docs/stdlib/database) 在 WAL 帧刷盘与检查点之间使用，以及供 [`core.io`](/zh/docs/stdlib/io) 用于原子“先写后重命名”持久化。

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

// `SysInitPanicInfo`，以三个普通字段携带位置信息，
// 而非使用 `SourceLocation`。不包含线程 ID。
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` 不接受任何参数，按顺序初始化 TLS、上下文系统、CBGR 分配器与 panic 处理器（`verum_shutdown()` 按相反顺序将其拆解）。各个错误变体命名了启动失败的子系统，每个变体都附带一个 `reason`。函数 `panic_impl` 永不返回。

不安全函数 `core.sys.init.set_panic_handler` 接收一个回调函数。该回调接收 `&SysInitPanicInfo`，返回 `()`，且绝不可发生 panic。编译器会检查该回调是否同步运行，以及释放每个捕获值是否都能在不挂起的情况下完成。

若某个封装函数接受任意 `fn(&SysInitPanicInfo)`，则会丢失关于捕获值的保证。即使在 `unsafe` 块内将该参数转发给 `set_panic_handler` 也会失败。请直接传入具名同步函数，或注册一个编译器能够检查其捕获列表的闭包。

---

## 时间操作 — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` 是 [`core.time`](/zh/docs/stdlib/time) 所依赖的系统调用级抽象层。两个记录类型和一小套自由函数接口路由到三个带 `@intrinsic` 装饰的原始函数（`__time_monotonic_nanos_raw`、`__time_sleep_nanos_raw`、`__time_now_ms_raw`），其运行时分别实现在 `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`（解释器 / Tier 0）与 `crates/verum_codegen/src/llvm/platform_ir.rs`（AOT / Tier 1）中。

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| 方法 | 返回值 | 语义 |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | 单调时钟读取 — 非负，在连续调用间非递减。对应 POSIX `clock_gettime(CLOCK_MONOTONIC)` / 等价实现。 |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`，以 Duration 表示。 |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`。 |

### `SysTimeOpsDuration` {#systimeopsduration}

| 构造函数 | 返回值 |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| 访问器 | 返回值 |
|---|---|
| `d.as_nanos()` | `d.nanos`（恒等） |
| `d.as_micros()` | `d.nanos / 1_000`（向零整数截断） |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

该访问器链构成如下精化关系：`d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`。

### 自由函数 {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // 休眠 d.nanos 纳秒
public fn sleep_ms(ms: Int)              // 休眠 ms 毫秒
public fn sleep_secs(s: Int)             // 休眠 s 秒
public fn wall_clock_ms() -> Int         // 自 Unix 纪元起的毫秒数（挂钟时间）
```

### 一致性与已知限制 {#conformance-open-defects}

各模块的覆盖情况请参阅[下方的模块状态表](#module-status)。算术 API（`SysTimeOpsDuration.from_*`、`as_*`、`zero`）与时钟 API（`SysTimeOpsInstant.now`、`elapsed`、`duration_since`）均已在解释器和 AOT 下通过测试。

---

## 文件操作 — `sys.file_ops` {#file-operations-sys-fileops}

位于规范 POSIX 文件系统调用之上的轻量 Verum 侧垫片。`OpenMode` 新类型封装了规范的 `O_*` 标志位模式，使调用方无需直接导入平台特定常量。

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // ENOENT 时返回 None
public fn write_file(path: Text, content: Text) -> Bool  // 成功返回 true
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // 文件缺失返回 false
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // 哨兵值 -1
```

该层的错误契约有意设计为有损模式 — 调用方仅得到 `Maybe` 或 `Bool`，若需要结构化错误传播，应另行查询 `errno`。`core.io.fs` 是通过 `Result<T, OSError>` 传递结构化错误的高层接口。

---

## 进程操作 — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // stdout_fd < 0 时返回 ""
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` 和 `arg_count()` 暴露与 `core.base.env` 相同的调用参数。按索引的可选访问请使用 `core.base.env.arg(i)`；当调用方已确定 `0 <= i < arg_count()` 时可使用 `arg_unchecked(i)`。越界索引将终止执行。

`core.sys.common` 中的底层入口 `init_process_args(argc, argv)` 及其 `core.base.env` 转发 API 均是不安全的。它接收操作系统持有的 `*const *const Byte` 参数表，而非受管引用。调用方必须在启动其他线程之前初始化一次，并确保该参数表及其以 NUL 结尾的字符串在进程整个生命周期内保持存活。原始参数和环境读取函数会延续该所有权契约，不会延长局部缓冲区的生命周期。在 macOS 上，`core.sys.darwin.libsystem.process_environment()` 读取进程环境表；调用方必须将对该表的访问与对环境的修改进行同步。

---

## 原生 fork 安全进程派生 — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

面向 Linux 和 macOS 的直接系统调用 `pipe` + `fork` + `dup2`/`dup3` + `execve` 实现（零 libc、零 C 垫片），为 `core.io.process` 与 `core.shell` 提供底层支撑。为在 `fork()` 之后保持严格的异步信号安全性，父进程会在 fork 前预先物化一段连续的、以 NUL 结尾的 `argv` 字节块及指针表；子进程绝不分配内存、获取锁或触及运行时 TLS，若 `dup` 或 `execve` 失败则直接以 `_exit(127)` / `exit_group(127)` 退出。

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // 未通过管道重定向时为 -1
    public stdout_fd: Int,   // 未通过管道重定向时为 -1
    public stderr_fd: Int,   // 未通过管道重定向时为 -1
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

`native_fd_write_all` 与 `native_fd_read_chunk` 使用 4096 字节的栈缓冲区并在内部重试 `EINTR`。在 Windows 上，这四个函数均返回 `Result.Err(...)`，提示调用方使用 `core.io.process`。

---

## 信号原语 — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal`（Ring 3）拥有跨平台的 `Signal` ADT（18 个 POSIX 变体，提供纯方法 `to_raw`、`from_raw`、`name` 与 `is_catchable`）、原始处置控制（`ignore_signal`、`reset_signal`、`raise_signal`）、原子 `SignalFlag`、非捕获自动进程回调（`on_signal`）、作用域捕获注册（`affine SignalRegistration`）以及 6 变体的 `SignalError` 分类体系。平台内核监视器位于 `core.sys.linux.signal_watch.SignalWatch` 与 `core.sys.darwin.signal_watch.SignalWatch`。

完整信号编号表、三层架构（`core.sys.signal` → `core.signal` → `core.shell.signal`）以及异步用法示例请参阅 **[`core.signal`](/zh/docs/stdlib/signal)**。

---

## 原始 TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

仅限 FFI 的回退套接字类型。面向用户的完整 API 位于 [`core.net.tcp` / `core.net.udp`](/zh/docs/stdlib/net) — 此处的 `RawTcpStream`、`RawTcpListener`、`RawUdpSocket` 是原始形态，除非明确需要绕过 IoEngine 异步边界（例如在底层测试框架中），否则用户代码**不应**直接调用。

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

`Raw*` 名称前缀是强制要求 — 在重命名之前，裸名称 `TcpStream` / `TcpListener` / `UdpSocket` 曾静默遮蔽完整的 `core.net.*` API，并破坏了 `addr.port()` 方法查找。

---

## 模块状态 {#module-status}

每个 `core.sys.*` 模块都带有明确的一致性状态，以便你了解接口中哪些部分已通过一致性测试、哪些部分仍处于部分实现状态。该状态是通过 `core-tests/sys/<module>/` 在 `verum test --interp`（Tier 0 VBC（Verum 字节码）解释器）和 `verum test --aot`（Tier 1 LLVM AOT）下对模块 API 接口进行测试所得的真值表。

| 状态 | 含义 |
|---|---|
| **complete** | 满足 **stable** 的全部要求，并达到一致性清单对其最高等级设定的覆盖标准：由属性测试锁定代数定律、完成跨标准库集成验证，且模块的审计发现已落地或已有归属路径。**stable** 模块在这些条件达成后才会晋升为 **complete** — 两者并非同义词。 |
| **stable** | 每个公开方法均已通过一致性测试。代数定律由穷举或大域属性测试锁定。跨标准库集成已验证。解释器与 AOT 在所有测试上结果一致。可安全用于生产环境。 |
| **partial** | 公开 API 的子集已通过一致性测试。其余部分在 `regression_test.vr` 中通过带 `@ignore` 的测试（或变通测试）锁定阻塞覆盖的具体缺陷。未忽略的 API 接口可安全使用；其他内容均在各模块的“已知缺陷”下有记录。 |
| **regression-only** | 模块受限于上游标准库或语言级缺陷。公开 API 测试保持禁用状态；仅存在 `@ignore` 回归测试以锁定缺陷形态。请勿用于生产环境。 |
| **undocumented** | 本参考文档具有权威性，且该模块未接入 `core-tests/` 一致性测试套件。当前页面为基于源码的最佳快照，可能与运行时行为存在偏差。 |
| **unverified** | 一致性测试套件尚未针对该模块运行，因此其行中没有任何实测数据。与 **undocumented** 不同：该模块**已经**接入 `core-tests/`，但自引入要求提供结果信号的存活性检查以来尚未记录到任何结果。 |

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — 类型级接口已覆盖：`PAGE_SIZE`、页对齐辅助函数、`OSError`、`FileDesc`、`IOVec`、`MemProt`、`MapFlags`、`SysMemoryOrdering`、`SysContextError`、`FcntlLockKind` 以及 `ACCESS_*` / `SEEK_*` / `F_*LCK` 常量族，外加上下文槽位上限。 |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — `OSErrorKind` 15 变体可移植分类体系已在解释器下直接覆盖；按目标平台的错误码分类（`native_error_kind`、`native_error_message`）通过 `core-tests/sys/common` 间接测试。 |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — 单元、属性与回归测试套件覆盖所有 C ABI 别名（`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`）通过元组新类型构造的往返转换，以及 `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR` 哨兵值。 |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — 单元、属性、集成与回归测试套件覆盖单比特、掩码、字段掩码及提取-插入往返测试，包括跨模块自由函数调用。 |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — `BarrierKind` 变体及其分派、`compiler_barrier`/`dmb`、`MemoryFlags` 位域定律以及 `MemoryRegion.end`/`.contains` 在 `--interp` 下均已通过。`MemoryFlags` 常量与 `MmioRegister<T, MODE>` / `VerifiedRegister` 硬件映射路径仍处于部分覆盖状态。 |
| `interrupt.vr` | **partial** | `InterruptCell<T>` 支持非阻塞状态更新、独占借用以及失败更新检测。宿主环境下的 `CriticalSection` 将硬件中断掩码交由操作系统控制。[中断一致性测试套件](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — 算术 API（`SysTimeOpsDuration.from_*`、`as_*`、`zero`）与时钟 API（`SysTimeOpsInstant.now`、`elapsed`、`duration_since`）均已在 `--interp` 和 `--aot` 下通过测试。 |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — 已覆盖 `OpenMode` 位模式（`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`）、规范 `core.intrinsics.runtime.os.{__file_*_raw}` 绑定以及路径缺失错误哨兵；临时目录实时读写集成仍处于部分覆盖状态。 |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — 已覆盖 `Raw*` 规范名称（`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`，避免遮蔽 `core.net.*`）、fd 往返以及 `connect` 在不可路由端口上返回 `None`。实时套接字往返测试暂缓，等待成对测试装置就绪。 |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — 已覆盖 `ProcessExitStatus.success ↔ code==0`、`SysChild` 无效 fd 短路行为以及 `args`/`arg_count` 一致性；实时 `spawn`/`run` 集成仍处于部分覆盖状态。 |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — 单元、属性、集成与回归测试套件。涵盖 SpawnResult 记录构造及跨越 8 种捕获配置（2^3 布尔三元组）的全字段投影恒等性；-1 fd 哨兵值与有效 fd 的互斥性；通过自定义 ForkOutcome ADT 表达 fork(2) pid 三分法；SpawnResult × List<SpawnResult> 队列迭代 + Result<SpawnResult, Text> 错误通道 + 4 变体 CaptureMode 分派 + Maybe<SpawnResult> 提升。实时系统调用接口（native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk）与 Windows 路径暂缓。 |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`、跨越封装返回的 `tls_set`/`tls_get` 持久性、`context_provide`/`context_get`/`context_end` 依赖注入三元组以及 `defer_depth` 追踪均在 `--interp` 下通过；`defer_execute` 回调调用仍仅支持 Tier-1 AOT。 |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — macOS 解释器可将真实信号投递至进程回调及作用域注册处理函数。原生 macOS 可执行文件同样支持忽略与默认处置方式。[信号处理](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — 已锁定 FsEventKind 5 变体（Created/Modified/Deleted/Renamed/AttribChanged）+ Clone 实现 + FsEvent 记录往返。集成套件新增了穷举 5 变体分派 + `is_content_mutation` 谓词（Created/Modified/Deleted 对比 Renamed/AttribChanged）+ `events.iter().filter(content_mutation).count()` 在 List<FsEvent> 上的归约 + 变体模式往返恒等性。FsWatcher.new() / add / remove / wait **未**覆盖，原因并非缺少测试装置：`FsWatcher.new()` 在触及任何文件系统活动之前就会在解释器下因未解析的跨模块存根而 panic。参见上方注意框。 |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — 已端到端锁定 EngineDuration 环代数（from/as 缩放、饱和加/减、恒等律）+ Fd 划分（valid ↔ raw >= 0）+ Fd.INVALID = -1 + TimeSpec 记录。集成套件新增 MAX 截断处的饱和加法 + 跨复合亚秒值的 EngineDuration ↔ TimeSpec 往返 + Fd × Maybe open(2) 通道 + 基于 List 的 EngineDuration 折叠求最大值模式 + 通过 Maybe 模式匹配提升 TimeSpec。IOEngine 协议往返 + CompletionOp 16 变体 + Port/BoundPort 精化验证 + RawSocketAddr V4/V6 暂缓。 |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — 已锁定 InitError 6 变体（TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized）+ Eq 定律（自反性 / 对称性 / 感知载荷）+ .message 内容。`verum_init` / `verum_shutdown` / `panic_impl` 暂缓（属于引导期与终止期函数，超出进程内测试范围）。 |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — 意图命名重导出（`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`）通过 `public mount core.sys.common.X` 链条正常解析。已在 full_fsync + data_only_fsync 上结合无效 fd 扫描锁定错误通道（无效 fd 时返回 `Result<(), OSError>`）。正常路径往返与 pread/pwrite/sync_directory 基于 CBGR 字节切片的测试暂缓。 |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — 已覆盖 `FileLockKind`、`LockRegion` 和 `LockError` 数据契约。区域定律包含自反性、对称性、互斥性、相邻性、单字节重叠以及 `-1` EOF 哨兵。实时 `try_lock`/`unlock` 往返测试需要 fd 测试装置。 |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — 规范 BSD errno 值（`EAGAIN=35`、`EWOULDBLOCK` 别名、`ENOENT=2` 通用值）、具有互斥性的分类谓词以及覆盖全 `Int` 域的总函数检查。 |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — POSIX/BSD 常量（`O_*`、`PROT_*`、`MAP_*`、`SEEK_*`、`MADV_*`、`CLOCK_*`）、`PROT_*` 二的幂代数、`SEEK` 划分、Darwin 特有标志（`O_CREAT=0x200`、`MAP_ANON=0x1000`、`O_CLOEXEC=0x1000000`），以及经由 `@intrinsic("sys_getentropy", buf, len)` 的 `safe_getentropy`。其余实时 FFI 封装为部分实现。 |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*`（`0..=14`、`KERN_ABORTED=14`）、`VM_PROT_*` 3 比特二的幂（`DEFAULT=READ\|WRITE=3`、`ALL=7`）以及 `KernReturn(Int32)` 位宽检查。实时 Mach FFI 暂缓。 |
| **`darwin/thread`** | **partial** | 在原生 macOS 上，`DarwinThread.spawn` 会在带有独立 TLS 的新 pthread 上运行同步回调。调用方必须在工作线程使用期间保持不透明参数有效。`join()` 返回工作线程的结果，第二次调用 join 返回 `DarwinThreadError.AlreadyJoined`。带有捕获变量的回调会在创建线程前返回 `DarwinThreadError.CapturedCallback`。解释器报告不支持隔离 pthread 执行。[一致性测试套件](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — `CLOCK_*_ID` 常量（`MONOTONIC=6`，不同于 Linux 的 `1`）、两两互异检查以及内核范围边界。实时时钟读取暂缓。 |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — 每个 pthread 拥有一个前方带有受保护原生页的控制块。`guard_page_size()` 返回 libSystem 报告的页大小。创建与查找暴露在调用线程上直至清理或线程退出前有效的原始指针。`get_tid_fast()` 从该映射读取缓存的内核线程 ID；在初始化之前与清理之后均返回 `None`。上下文槽位中的零值表示空绑定。一致性测试套件覆盖页大小、槽位与深度限制以及 `SysTlsError` 的八个变体。 |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — `DarwinIoDriverError` 与 `DarwinIoOpKind` 变体、`from_errno`、`is_retryable` 以及 `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`。通过真实管道、一次性定时器和被拒绝的注册验证就绪状态。 |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — 跨越 `libsystem`、`mach`、`errno`、`tls`、`io`、`thread` 和 `time` 的伞形导出路径等价性。 |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11`（不同于 Darwin 的 `35`）、`EWOULDBLOCK≡EAGAIN`、低位 POSIX `1..=30` 序列互异性以及谓词互斥性。 |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*`（`1`/`2`/`4`）、Linux 特有 `MAP_*`（`MAP_ANON=0x20`、`MAP_ANONYMOUS≡MAP_ANON`）以及两两互异性。 |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — Linux 时钟 ID（`REALTIME=0`、`MONOTONIC=1`、`BOOTTIME=7`、`TAI=11`）及两两互异性。 |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — `AT_*` 辅助向量常量（`NULL=0`、`PAGESZ=6`、`RANDOM=25`、`SYSINFO_EHDR=33`）及连续的 UID/EUID/GID/EGID ID。 |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — `CLONE_*` 标志（`VM=0x100`..`NEWPID=0x20000000`）、`SIGCHLD=17` 以及两两二的幂互斥性。实时 `clone(2)` 暂缓。 |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — `arch_prctl` 操作（`SET_GS=0x1001`..`GET_GS=0x1004`）、`TLS_ALIGN=64`、`STACK_GUARD_MAGIC` 以及 `MAX_CONTEXT_SLOTS=256`。实时 TCB 暂缓。 |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — `io_uring` 的 `SETUP` / `ENTER` / `REGISTER` 常量及位标志。实时 `io_uring` 环形缓冲区暂缓。 |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — 架构无关的 ABI 常量（`TIOCGWINSZ`、`fcntl` 操作、`FD_CLOEXEC`、`O_NONBLOCK`、wait 标志、futex 操作）。`SYS_*` 调用号与原始 `syscall6` 暂缓。 |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — aarch64 `SYS_*` 调用号（`READ=63`、`WRITE=64`、`CLOSE=57`、`OPENAT2=437`、连续读写编号块、`SYS_FSYNC+1=SYS_FDATASYNC`）。x86_64 值受条件编译门控。 |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — `PROT_*`/`MAP_*` 互斥性、`MAP_ANON≡MAP_ANONYMOUS`、`errno` 分类、`CLOCK_*` 互异性及跨平台差异检查。AOT 验证需要 Linux 目标平台（`@cfg(target_os="linux")`）。 |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — `BpfError` 8 变体 ADT（`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`）、`Display`、`Eq` 定律、聚合通道以及感知 errno 的错误类分派。 |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — 纯 Verum `SYS_BPF` 映射表加载器；已覆盖 `MapType` 判别式单射性与线协议标签、`MapConfig` 边界、描述符字段以及结果/值缓冲区形态。实时 `bpf(2)` 系统调用 CRUD 需要具备 BPF 权限的 Linux 宿主。 |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — 纯 Verum `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` 程序加载器与挂载器（对齐 x86_64 与 aarch64 UAPI `<linux/bpf.h>`，零 libc、零 C 垫片）；已覆盖 `ProgramType` 与 `AttachType` 判别式、字节码与描述符往返、互异的链接/程序 fd、许可证字段以及验证器/错误结果形态。实时加载与挂载需要 Linux 宿主。 |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — 已覆盖伞形重导出数据契约以及纯 Verum XDP / TC / 套接字过滤器 / tracepoint / kprobe / cgroup 程序、映射与链接组装。实时 `load_program`、挂载及映射操作需要 Linux 宿主。 |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — 覆盖全部四个严重性域的 `NTSTATUS` 常量、严重性位分派（`is_success` / `is_information` / `is_warning` / `is_error`）、位域访问器（`code` / `facility` / `status_code`）、`to_win32_error`、`name()` 以及重试/未找到/拒绝访问分类器。 |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — Win32 常量（`MEM_*`、`PAGE_*`、`FILE_*`、`CREATE_*`、`OPEN_*`、`ERROR_*`、`WAIT_*`、标准句柄、`TLS_OUT_OF_INDEXES`）及位掩码互斥性。FFI 绑定（`CreateFileW`、`ReadFile`、`WaitForSingleObject` 等）暂缓至 Windows 运行器。 |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — `Handle` 新类型、`OBJ_*` 对象属性标志、标准与 `FILE_*` 访问掩码常量以及 `NtCreateFile` 处置代码。`Nt*` FFI 绑定暂缓至 Windows 运行器。 |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`、`CONTEXT_STACK_DEPTH=8`、`TCB_MAGIC`、栈/保护页常量以及带 `Display` 的 `WindowsTlsError` 8 变体 ADT。TCB 分配与 `TlsAlloc` 暂缓至 Windows 运行器。 |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — 时间缩放常量、`WINDOWS_EPOCH_OFFSET` 以及 `WindowsDuration` 算术与转换。`WindowsInstant`（`QueryPerformanceCounter`）、`sleep` 与 `system_time` 暂缓至 Windows 运行器。 |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`、`Once` 状态常量以及带 `message()` 的 `WindowsThreadError` 11 变体 ADT。实时线程/同步原语暂缓至 Windows 运行器。 |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — Windows 套接字常量（`AF_INET6=23`、`SOL_SOCKET=0xFFFF`、`SO_ERROR=0x1007`、`INVALID_SOCKET`）以及 `WindowsSockaddrIn` / `WindowsSockaddrIn6` 布局。`ws2_32.dll` FFI 绑定暂缓至 Windows 运行器。 |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`、超时常量以及 `WindowsIoToken` 往返测试。`IocpDriver` 与异步 I/O 操作暂缓至 Windows 运行器。 |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 跨越各 Windows 子模块的伞形导出可达性与值保留验证 — 每个已文档化的重导出项（NtStatus + STATUS_* / kernel32 Handle 常量 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / TLS 常量 / 时间尺度阶梯 / winsock POSIX 兼容差异目录）均在编译期解析并在运行时产生预期值。 |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — 单元、属性、集成与回归测试套件。`BumpAllocator` 指针碰撞算术（对齐舍入、顺序分配、OOM 哨兵返回 0、重置语义）+ `used() + remaining() == capacity()` 不变量 + remaining 单调递减 + 相对于缓冲区基址的对齐契约 + OOM 不推进偏移量缺陷类锁定测试。`RingBuffer` 在正容量与零容量下的空/满/长度不变量。`PanicAction` 3 变体穷举分派。集成测试：`Maybe<Int>` OOM 通道 + 引导加载器结构体表模式 + 两个独立分配器共存 + `List<Int>` 指针集合升序排列。Volatile MMIO push/pop 与 `@cfg(runtime="embedded")` 门控路径（`set_panic_action` / `embedded_panic` / `Custom` 处理函数）由语言级嵌入式一致性测试套件覆盖。 |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — 单元、属性、集成与回归测试套件。覆盖 Int/Text/Bool/Int.max/Int.min 边界上的 block_on 恒等性；3 种函数形态下的 spawn_sync 内联执行恒等性；SyncChannel<T> 两态生命周期（Empty → Full(T) → Empty）+ 向 Full 状态发送时保留既有值（缺陷类锁定测试）+ 在 Empty 状态接收返回 None + N 周期交替后回到 Empty；Int 域上的 NoOpMutex<T> 载荷恒等性扫描 + lock/unlock 保留值。集成测试：SyncChannel 生产者/消费者流水线将 List<Int> 排空至累加器并收集回 List + 8 周期重传模式；NoOpMutex<IntPair> 自定义记录载荷。`@cfg(runtime="none")` 构建模式门控验证以及编译期拒绝 `select`/通道仍单独跟进。 |
| `mod.vr`（伞形入口）| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — 跨越 `PAGE_SIZE`、`MAX_CONTEXT_SLOTS`、`CONTEXT_STACK_DEPTH`、`USIZE_BITS` 与重导出类型（`OSError`、`Fd`、`MemoryRegion`、`BarrierKind`、`MemoryFlags`、`InitError`、`TimeSpec`、`SysContextError`、`MemProt`、`SysMemoryOrdering`、`MapFlags`）的伞形重导出路径等价性与常量不变量。平台条件重导出（`linux`/`darwin`/`windows`）与 `@cfg(runtime=*)` 挂载需要特定目标平台的验证。 |

---

## 位域与 MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — 位操作原语 {#core-sys-bitfield-bit-manipulation-primitives}

> **状态：partial**。
>
> 8 个自由函数外加 `field_mask` 和 `USIZE_BITS` 定义于 `core/sys/bitfield.vr`，并通过 `core/sys/mod.vr`（`bitfield.{...}`）重新导出。实现为 `pure`、`@inline(always)`，除已文档化的 `width == 0` 与 `width >= USIZE_BITS` 边界外完全无分支 — 在单态化下每次调用会降级为一条或两条 CPU 指令，且当参数为编译期常量时会被直接折叠。
>
> 在 `--interp` 下，单元、属性、集成与回归测试套件覆盖跨模块自由函数调用与位域往返测试。在严格模式 AOT 下，通过伞形模块重导出的位域函数（例如 `mount core.sys.{extract_bits}`）以及针对 `USize` 值的按位取反（`!mask`）均可干净编译；更广泛的 AOT 套件对等性仍单独跟进。

#### 规范 API 接口 {#canonical-api-surface}

所有操作均基于 `USize` — 这是与 `BitfieldElement` 协议的 `to_bits / from_bits` 通用语相配套的平台原生位域字。在任何 64 位目标平台上，其 LLVM 降级与 `UInt64` 逐位一致；在 32 位嵌入式目标平台上，`USize` 窄化为 32 位，各操作也随之匹配。

```verum
mount core.sys.bitfield;

// --- 位宽常量 --------------------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- 单比特操作 ------------------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- 掩码操作 --------------------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- 字段操作 --------------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### 边界表 {#boundary-table}

设 `N = USIZE_BITS`。每个字段操作都将边界情况从热路径中提取出来，从而无论宿主指令集有何怪癖，调用在 `0..=N` 上都是全定义的。

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value`（无字段，无变更） | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N`（全宽） | `value`（完整直通读取） | `bits`（完整覆写） | `!0`（全 1） |

之所以把 `width >= USIZE_BITS` 提升处理，是因为当 `N >= bit_width` 时 LLVM 会将 `shl ?, N` 定义为毒化值（poison）；在 x86_64 上硬件还会将移位计数掩码截断到 `N-1`，从而产生 `1 << 0 = 1` 而非“全 1”。若不做该提升，热路径表达式会在边界处产生未定义行为（UB）；加上提升后，每次调用都有明确定义。

#### 代数定律 {#algebraic-laws}

每个操作都带有代数契约：

| 操作 | 定律 |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **幂等性**：使用相同的掩码/索引连续应用两次等同于应用一次。 |
| `toggle_bit` | **自反性**：`toggle_bit(toggle_bit(v, n), n) == v`。 |
| `extract_bits ∘ insert_bits` | **往返性**：对于任意 `o + w ≤ USIZE_BITS`，满足 `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)`。 |
| `field_mask` | **不交并集**：当 `o + w + k ≤ USIZE_BITS` 时，满足 `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`。 |
| `insert_bits` | **邻接字段独立性**：保持 `[o, o + w)` 之外的所有比特位不变。 |
| `test_bit` ↔ `extract_bits` | 对于每个 `n < USIZE_BITS`，满足 `test_bit(v, n) == (extract_bits(v, n, 1) == 1)`。 |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)`（单比特形式是特化为单位掩码的掩码形式）。`clear_bit` ↔ `clear_bits` 同理。 |

#### 调用方契约（非运行时强制） {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  适用于 *_bit 操作
offset + width <= USIZE_BITS    适用于 *_bits / extract / insert
width <= USIZE_BITS             适用于 field_mask / extract / insert
```

违反这些条件会静默产生底层移位的 LLVM 毒化值；下游计算仍保持有定义但结果为垃圾值。位域代码生成调用点会根据外围的 `@bits(N)` 注解证明这些不变量，因此运行时检查将是纯粹的额外开销。

#### 示例 — 紧凑打包的传感器采样 {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16 位打包采样：4 位通道号 | 12 位采样值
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

#### `BitfieldElement` 与 `Bitfield` 协议 {#bitfieldelement-and-bitfield-protocols}

这两个协议是编译器生成的 `@bitfield` 类型的基础（参见下文 `@bitfield` 属性）：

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

编译器会为任何带有 `@bitfield` 注解的类型自动派生 `Bitfield`。位域字段有一项绝对限制：禁止取其地址（不允许 `&field`）。总比特数必须对齐到字节边界（或使用显式 `@padding`）。

#### `@bitfield` 属性与派生类型 {#bitfield-attribute-and-derived-types}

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

编译期验证辅助函数（供 `@bitfield` 降级使用）：

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### 已知限制 {#open-defects}

两项语言级限制会影响跨模块导入常量或未限定变体的调用方：

| 领域 | 限制 | 变通方式 |
|---|---|---|
| 选择性 `public const` 挂载 | `mount X.{public_const}` 未为代码生成注册常量名称，会报告未定义变量。 | 使用模块限定访问（`mount X; X.CONST`）。 |
| AOT 下返回表达式中的未限定变体 | AOT 编译对于返回表达式中的未限定变体可能报告 `undefined variable: <VariantName>`。 | 使用类型名限定变体（例如 `Resolution.RsSeconds`）。 |

### MMIO — 内存映射 I/O {#mmio-memory-mapped-i-o}

```verum
// 访问模式说明硬件允许的操作，而非访问如何排序 —
// 每次 MMIO 访问在构造上都是易失（volatile）的。
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister` 以模式作为类型参数而非存储它，
// 并在编译期从地址构建。
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// 来自 core.intrinsics.lowlevel.mmio，在此重导出。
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

当后续内存操作必须排在寄存器读取之后时，请使用 `volatile_load_acquire`。当先前操作必须排在寄存器写入之前时，请使用 `volatile_store_release`。`core.sys.mmio` 还导出了供调用 `barrier` 使用的 `BarrierKind`。当前 `barrier` 的宿主实现函数体为空。

### 中断 {#interrupts}

`core.sys.interrupt.InterruptCell<T>` 存储单个值。传入 `try_with` 的同步回调会获取该值的所有权并返回 `(replacement, result)`。该单元格会安装替换值并返回 `Result.Ok(result)`。返回值可以借用调用方独立提供的值。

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

递归调用或另一个尝试更新同一单元格的调用方会立即收到 `Result.Err(InterruptCellError.Busy)`。如果回调发生栈展开，守卫会释放单元格，后续访问将返回 `InterruptCellError.Poisoned`。拥有单元格独占访问权的调用方可以使用 `get_mut()` 获取 `Result<&mut T, InterruptCellError>`。`InterruptCellError` 实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`。

`with_disabled` 在 `CriticalSection` 内应用同样的更新。在实现了硬件中断屏蔽的目标平台上，其守卫会保存并恢复本地中断掩码。在宿主进程中，该掩码由操作系统控制，单元格自身的锁会对更新进行序列化。

---

## 权限门控 {#permission-gating-12-p3-2}

每一个原始系统调用内建函数（`syscall0..=syscall6`，`IntrinsicCategory.Syscall`）均带有 `IntrinsicHint.RequiresPermission` 标记进行注册。代码生成会查阅该标记，在内建函数体之前插入 `__permission_check(scope, target) -> Result<(), PermissionDenied>` 门控，从而使拒绝列表中的上下文（沙箱脚本、能力衰减的子例程）得到强类型拒绝，而不是静默访问操作系统资源。

该标记在内建函数注册表层级由两项锁定检查强制执行：

- 每个 `Syscall` 类别的内建函数都必须携带该提示；新增却未携带此提示的内建函数将在注册表构建时明确报错失败。
- 恰好带有 `IoEffect` 的 `Time`、`Platform` 和 `Logging` 内建函数**绝对不能**携带 `RequiresPermission`。对它们进行门控会导致每次 `print()` 和 `monotonic_nanos()` 都经过权限路由器，却没有任何安全收益（没有受调用方控制的资源目标）。

代码生成侧的权限检查插入（包含每 `(scope, target)` 缓存）在降级阶段未激活。

## 平台特定模块 {#platform-specific-modules}

### Linux（`@cfg(target_os = "linux")`） {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// 直接六参数系统调用（x86_64 `syscall` / aarch64 `svc #0`）
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// 常见系统调用封装
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// 进程
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// 同步与时间（规范 futex API 位于 core.sys.linux.thread）
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// I/O 驱动（core.sys.linux.io）
// IoUringDriver, EpollDriver

// 同步原语（core.sys.linux.thread — 基于 futex）
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### 纯 Verum Linux eBPF 加载器（`core.sys.linux.bpf`） {#linux-ebpf-loader}

`core.sys.linux.bpf`（`mod.vr`、`error.vr`、`map.vr`、`program.vr`）直接以纯 Verum 通过原始 `SYS_BPF`、`SYS_PERF_EVENT_OPEN` 与 `SYS_IOCTL` 系统调用实现 Linux eBPF 程序加载、映射表 CRUD 及挂载，严格对齐 x86_64 与 aarch64 的 `<linux/bpf.h>` UAPI——零 libc，零 C/C++ 垫片。

| 子模块 | 类型 | 函数 |
|---|---|---|
| `bpf.error` | `BpfError`（`OsError { errno }`、`VerifierRejected { log }`、`InvalidAttachType { program, attach }`、`FeatureNotSupported(Text)`、`MapTypeMismatch { expected, actual }`、`SizeMismatch { expected, actual }`、`NotFound`、`UnsupportedHelper(UInt32)`） | `Display`、`Debug`、`PartialEq`、`Eq` |
| `bpf.map` | `MapType`（`Hash`、`Array`、`ProgArray`、`PerfEventArray`、`PercpuHash`、`PercpuArray`、`StackTrace`、`CgroupArray`、`LruHash`、`LpmTrie`、`Sockmap`、`RingBuf`、`BloomFilter` 等）、`MapConfig`、`MapDescriptor` | `create_map(config: &MapConfig)`、`map_lookup(map, key, value_out)`、`map_update(map, key, value, flags)`、`map_delete(map, key)`、`map_iterate(map)` |
| `bpf.program` | `ProgramType`（`SocketFilter`、`Kprobe`、`SchedCls`、`SchedAct`、`Tracepoint`、`Xdp`、`PerfEvent`、`CgroupSkb`、`Tracing`、`Lsm`、`Syscall` 等）、`AttachType`（`CgroupInetIngress`、`XdpDrv`、`PerfEvent`、`TraceFentry` 等）、`ProgramBytecode`、`ProgramDescriptor`、`Link` | `load_program(bytecode: &ProgramBytecode)`、`attach_xdp`、`attach_tc`、`attach_cgroup`、`attach_tracepoint`、`attach_kprobe` |

### macOS（`@cfg(target_os = "macos")`） {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// libSystem.B.dylib FFI 与操作系统熵源封装
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Mach 虚拟内存原语
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows（`@cfg(target_os = "windows")`） {#windows-cfg-targetos-windows}

Windows 标准流通过 `GetStdHandle` 解析 `FileDesc.STDIN`、`FileDesc.STDOUT` 和 `FileDesc.STDERR`。其他文件描述符携带其既有的 Win32 句柄。同步读写将字节缓冲区传递给 `ReadFile` 或 `WriteFile`，并报告 Windows 提供的字节计数。遇到文件末尾或管道破裂的读操作返回零字节。

`core.sys.windows.kernel32` 使用系统调用约定从 `kernel32.dll` 导入 `GetStdHandle`、`GetLastError`、`ReadFile` 和 `WriteFile`。它还声明了 `CreateFileW`、`VirtualAlloc` 和 `VirtualFree` 等文件与虚拟内存 API。诸如 `NtCreateFile` 等原生文件 API 声明在 `core.sys.windows.ntdll` 中。Windows I/O 完成端口驱动可通过 `core.sys.windows.IocpDriver` 使用。

Winsock2 网络支持（`core.sys.windows.winsock2`，由 `ws2_32.dll` 支撑）通过 `core.sys.windows` 重新导出。尽管连接、寻址与数据报辅助函数使用与 POSIX 兼容的别名（`socket`、`connect`、`bind`、`listen`、`accept`、`accept4`、`send`、`recv`、`sendto`、`recvfrom`、`shutdown`、`getsockname`、`getpeername`），但套接字 I/O 与关闭仅以其显式名称 `winsock_read`、`winsock_write` 和 `winsock_close` 暴露——`core.sys.windows` 有意省略了裸露的 `read`、`write` 与 `close` 别名，以避免在跨模块时遮蔽文件或句柄操作。

---

## 替代运行时 {#alternative-runtimes}

### 嵌入式（`@cfg(runtime = "embedded")`） {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// 基于调用方提供的静态缓冲区的指针碰撞分配器（无堆）
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // OOM 时返回 0
alloc.reset();                   // O(1) 重置至偏移量 0

// 固定容量环形缓冲区与无堆 panic 动作（Halt | Reset | Custom）
```

### `no_runtime`（`@cfg(runtime = "none")` 或 `@cfg(runtime = "embedded")`） {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// 面向裸机 / 引导加载器构建的异步转同步存根：
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — 单元素同步缓冲区
// NoOpMutex<T> — 单线程空操作锁
```

---

## 交叉引用 {#cross-references}

- **[mem](/zh/docs/stdlib/mem)** — `os_alloc` 为段分配器提供内存。
- **[io](/zh/docs/stdlib/io)** — 文件操作通过 `sys.file_ops` 调用。
- **[net](/zh/docs/stdlib/net)** — TCP/UDP 使用 `sys.net_ops` 与 IO 引擎。
- **[async](/zh/docs/stdlib/async)** — 执行器使用 IO 引擎进行就绪状态检测。
- **[intrinsics → runtime](/zh/docs/stdlib/intrinsics)** — 底层时间、TLS 与系统调用内建函数。
