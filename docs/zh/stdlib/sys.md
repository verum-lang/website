---
sidebar_position: 3
title: sys
description: "V-LLSI 内核引导 —— 直接系统调用、I/O 引擎与平台抽象。"
status: partial
locale: "zh"
canonicalId: "stdlib/sys"
canonicalSha256: "5b2d6a541326baec"
slug: "/zh/docs/stdlib/sys"
---

# `core.sys` — V-LLSI 内核引导 {#core-sys-v-llsi-kernel-bootstrap}

`sys` 是供 `io`、`net`、`async` 和 `mem` 等高层模块使用的最底层操作系统接口。

**V-LLSI** = Verum 底层系统接口（Verum Low-Level System Interface）。其生成的 AOT 运行时边界为：

- **Linux**：通过 `syscall6` 直接执行 `syscall` 指令。
- **macOS**：通过 `libSystem.B.dylib` 使用 Apple 稳定 ABI（Mach + Darwin）。
- **Windows**：`kernel32.dll` + `ntdll.dll`。
- **Embedded** / **no_runtime**：栈分配器，无系统调用，异步操作提供存根实现。

上述内容是对生成代码的要求，并不代表当前所有 AOT 路径均已符合。宿主解释器可使用 libc/系统库，具体受限于 CLI 可移植性与一致的 API 语义。参见 [AOT 无 libc 状态与宿主兼容性边界](/zh/docs/architecture/no-libc-architecture)。

大多数用户代码永远不会直接导入 `sys`。本页面向运行时作者、驱动编写者及内核工程师。

| 区域 | 文件 |
|---|---|
| 通用类型 | `common.vr` |
| 原始系统调用绑定 | `core/intrinsics/runtime/os.vr`（迁移后的规范位置；`core/sys/raw.vr` 已不再存在）。 |
| 封装操作 | `file_ops.vr`、`time_ops.vr`、`net_ops.vr`、`process_ops.vr`、`context_ops.vr`（均挂载来自 `core.intrinsics.runtime.os.{...}` 的原始内建函数）。 |
| I/O 抽象 | `io_engine.vr` |
| 初始化 | `init.vr` |
| 信号 | `signal.vr` |
| 硬件控制 | `bitfield.vr`、`mmio.vr`、`interrupt.vr` |
| 字节范围文件锁 | `locking/mod.vr`（`LockHandle` 仿射 RAII） |
| 崩溃安全持久化 | `durability.vr`（`full_fsync`、`sync_directory`） |
| 替代运行时 | `embedded.vr`、`no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`、`arch.vr`、`errno.vr`、`auxv.vr`、`io.vr`、`mem.vr`、`thread.vr`、`time.vr`、`tls.vr`、`bpf/`（eBPF 映射 + 程序加载器）。同时支持 x86_64 与 aarch64 —— 架构特定的系统调用号位于 `arch.vr` 中，并由 `syscall.vr` 重新导出；仅限 x86_64 的传统系统调用（`open`、`stat`、`mkdir`……）受 `@cfg(target_arch="x86_64")` 门控，而可移植的 `*at` 变体（`openat`、`newfstatat`、`mkdirat`……）在两种架构上均可用。 |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`、`mach.vr`、`io.vr`、`errno.vr`、`thread.vr`、`time.vr`、`tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`、`ntdll.vr`、`io.vr`、`errno.vr`、`thread.vr`、`time.vr`、`tls.vr`、`ntstatus.vr`、`winsock2.vr` |

---

## 平台覆盖范围 {#platform-coverage}

`core.sys` 是标准库中的最底层：对操作系统的薄封装，按平台进行条件门控。可用的功能取决于你编译所面向的平台，且各平台之间的差距大到足以需要在规划时纳入考量。

:::caution{title="覆盖范围因模块与目标平台而异"}

下表汇总了已记录的模块审计结果；它并非一次全新的跨平台复验。请结合各模块自身页面及所链接的审计报告来阅读每一行。通过解释器测试套件并不代表确立了原生或 Windows 支持。尤其是：

* Windows 文件层尚不完整。例如，`core.io.file` 选择了 Windows 文件位置常量，但仍依赖缺乏 Windows 实现的文件操作。Windows 拥有目录迭代器和宽路径绑定，但它们在 Windows 上的运行时行为仍未经过验证。详情参见[文件 I/O](./io.md)。
* 部分 `core.sys` 接口目前仅能通过解释器到达；挂载标准库子模块的程序在提前编译（AOT）路径上的表现是另一个单独的问题，本页不作解答。

:::

## 通用类型 {#common-types}

`OSError` 通过其公共字段 `code` 和 `message` 暴露原生平台失败数据。`OSError.from_code(code)` 根据原生错误码构造错误；`OSError.new(code, message)` 保留提供的诊断信息。`kind()` 返回针对编译目标的 `OSErrorKind` 分类。该分类类型可从 `core.sys.error` 和 `core.sys.common` 获取。

分类使用 Linux errno、macOS errno 或 Windows WinError 常量（在 Windows 域中包括 Winsock 错误）。来自不同系统的相同整数未必代表相同的错误。`would_block()` 和 `interrupted()` 使用这种目标平台特定的分类。未识别的错误码以及未声明分类表的目标平台将产生 `OSErrorKind.Unknown`；原始的 `Int` 错误码和消息仍保留可用。诊断文本不决定错误分类。

| 类型 | 含义 |
|------|---------|
| `OSError` | 原生 `code: Int` 与 `message: Text`，通过 `kind()` 提供可移植分类。 |
| `FileDesc` | 封装 `Int` 文件描述符的独立类型。 |
| `IOVec` | 用于向量化 I/O 的字节缓冲区地址与长度。 |
| `PageSize` | `USize` 的别名。 |
| `MemProt` | 读、写和执行权限。使用 `MemProt` 上的 `NONE`、`READ`、`READ_WRITE`、`READ_EXEC` 或 `READ_WRITE_EXEC`。 |
| `MapFlags` | 共享与放置标志。`MapFlags.PRIVATE_ANON` 创建私有匿名映射。`MapFlags.SHARED` 共享文件后备映射。 |

### 常量 {#constants}

```verum
const PAGE_SIZE: Int = 4096;                 // 或在 aarch64 上为 16384
const PAGE_SHIFT: Int = 12;
const MAX_CONTEXT_SLOTS: Int = 32;
const CONTEXT_STACK_DEPTH: Int = 256;
```

---

## 跨平台文件与随机数辅助函数 —— `sys.common` {#cross-platform-file-random-helpers-sys-common}

平台无关的系统调用封装器，在单一签名下分发至 `sys.linux` / `sys.darwin` / `sys.windows`。这些正是纯 Verum 标准库模块（`core.database.sqlite`、`core.security.aead`、`core.io.file`）实际调用的接口形态。

```verum
// 文件 I/O —— 全部基于位置，不会扰动 fd 偏移量
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// 文件元数据
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// 持久化
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // macOS 上为 F_FULLFSYNC，Linux 上为 fdatasync
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// 字节范围劝告性文件锁（POSIX fcntl / Win LockFileEx）
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// 密码学随机数 —— getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

所有封装器均带有 `IntrinsicHint.RequiresPermission`；权限检查是调用方的责任（通常通过 `sys.permissions` 完成）。错误为**带类型的 `OSError`**，包含原生 errno 与本地化消息。

## 页对齐 {#page-alignment}

```verum
fn page_align_up(x: Int) -> Int
fn page_align_down(x: Int) -> Int
fn is_page_aligned(x: Int) -> Bool
```

---

## OS 内存 {#os-memory}

直接 mmap / VirtualAlloc（绕过 CBGR（基于能力与代际的引用））：

```verum
unsafe fn os_alloc(size: Int) -> Int                           // 返回虚拟地址
unsafe fn os_free(addr: Int, size: Int)
unsafe fn os_alloc_aligned(size: Int, align: Int) -> Int
unsafe fn os_alloc_huge(size: Int, huge_page_size: Int) -> Int
unsafe fn os_protect(addr: Int, size: Int, prot: MemProt)
unsafe fn os_advise(addr: Int, size: Int, advice: MemAdvice)   // madvise
```

```verum
type MemAdvice is
    | Normal | Random | Sequential
    | WillNeed | DontNeed
    | Free | Remove | DontFork
    | HugePage | NoHugePage;
```

这些函数为 `mem` 中的段分配器提供底层支持。

---

## 线程 {#threads}

```verum
fn get_thread_id() -> Int                          // OS 原生 TID
fn thread_self() -> ThreadHandle
fn thread_yield()                                   // sched_yield / Sleep(0)
fn thread_spawn(entry: fn(*mut Byte), arg: *mut Byte, stack_size: Int) -> Result<ThreadHandle, OSError>
fn thread_join(handle: ThreadHandle) -> Result<(), OSError>
fn thread_detach(handle: ThreadHandle) -> Result<(), OSError>
fn num_online_cpus() -> Int
```

### TLS（线程局部存储） {#tls-thread-local-storage}

```verum
unsafe fn tls_get_base() -> *mut Byte              // TCB 基址
unsafe fn tls_slot_get(slot: Int) -> Maybe<Int>
unsafe fn tls_slot_set(slot: Int, value: Int)
unsafe fn tls_slot_clear(slot: Int)
unsafe fn tls_slot_has(slot: Int) -> Bool

unsafe fn tls_frame_push() -> Result<(), ContextError>
unsafe fn tls_frame_pop() -> Result<(), ContextError>

unsafe fn tls_read_ptr<T>(slot: Int) -> *const T
unsafe fn tls_write_ptr<T>(slot: Int, value: *const T)
unsafe fn tls_read_i32(slot: Int) -> Int32
unsafe fn tls_write_i32(slot: Int, value: Int32)
unsafe fn tls_read_usize(slot: Int) -> USize
unsafe fn tls_write_usize(slot: Int, value: USize)
```

---

## 上下文系统（V-LLSI 存储） {#context-system-v-llsi-storage}

动态 `using` / `provide` 系统将其栈存储在 TLS 槽位中。

```verum
type ContextError is
    | StackOverflow
    | StackUnderflow
    | SlotOccupied
    | SlotEmpty
    | InvalidSlot;

fn ctx_get(slot: Int) -> Maybe<Int>;
fn ctx_get_mut(slot: Int) -> Maybe<&mut Int>;
fn ctx_set(slot: Int, value: Int);
fn ctx_has(slot: Int) -> Bool;
fn ctx_clear(slot: Int);
fn ctx_push_frame() -> Result<(), ContextError>;
fn ctx_pop_frame() -> Result<(), ContextError>;
```

用户代码通过 `provide` / `using` 与此交互 —— 参见[语言 → 上下文系统](/zh/docs/language/context-system)。

### `core.sys.context_ops` —— 原始 V-LLSI TLS 与 DI 接口 {#core-sys-contextops-raw-v-llsi-tls-di-surface}

`core.sys.context_ops` 中的薄封装位于上述带类型的 `ctx_*` API 之下的一层。它们接收原始的 `Int` 键控槽位或 `type_id`，并将其直接传递给底层的解释器 / AOT 内建函数。仅在运行时实现代码中使用该接口；用户代码应当使用带类型的 `ctx_*` 系列函数。

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // V-LLSI 每线程 arena 上限

public fn tls_get(slot: Int) -> Int                    // 读取 TLS 槽位
public fn tls_set(slot: Int, value: Int)               // 写入 TLS 槽位

public fn context_provide(type_id: Int, value: Int)    // 压入 DI 值
public fn context_get(type_id: Int) -> Int             // 获取 type_id 最近一次的 provide
public fn context_end(type_id: Int)                    // 弹出最近一次的 provide

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // 弹出栈顶（Tier-1 会调用回调）
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // 将栈截断至指定深度
```

#### Tier-0 与 Tier-1 契约 {#tier-0-vs-tier-1-contract}

| 操作 | Tier 0（解释器） | Tier 1（AOT） |
|---|---|---|
| `tls_set` / `tls_get` | 通过 `state.context_stack` 往返读写 | 通过每线程 TCB 往返读写 |
| `context_provide` / `context_get` / `context_end` | 通过 `state.context_stack` 往返读写 | 通过每线程 TCB 往返读写 |
| `defer_register` / `defer_run_to` / `defer_depth` | 维护 `(fn_id, arg)` 栈 —— 深度跟踪准确 | 维护栈并分发清理回调 |
| `defer_execute`（回调调用） | **不调用** —— 解释器无法合成间接的 `fn(Int) -> Int` 分发 | 通过调用帧机制调用 |

解释器的接线已在本分支中闭合 —— 修复前，上述每个原始内建函数都返回常量 0/nil，使 V-LLSI 上下文 arena 在 Tier 0 下完全处于惰性状态。一致性报告见 `core-tests/sys/context_ops/audit.md`。

---

## 值类型 —— `sys.io_engine` {#value-types-sys-ioengine}

下文 I/O 引擎协议使用的精化类型值类型。

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // 始终非负
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### `EngineDuration` 构造器与访问器 {#engineduration-constructors-and-accessors}

| 构造器 | 返回值 |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` 纳秒 |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` 纳秒 |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` 纳秒 |
| `EngineDuration.ZERO` | `0` 纳秒 |
| `EngineDuration.MAX` | `UInt64.MAX` 纳秒（≈ 584 年） |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000`（1 年上限） |

| 访问器 | 返回值 |
|---|---|
| `d.as_nanos()` | `d.0`（恒等值） |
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
    fn shutdown(&mut self) -> Result<(), EngineIoError>;
}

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
    | Close { fd: Fd }              // Fd，而非 ValidFd —— 可能已被关闭
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 };

type CompletionResult is {
    user_data: UInt64,              // 调用方自己的令牌，原样回显
    result: Int32,                  // 负数 = errno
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

使用 `submit_one(op, user_data)` 向驱动提交单个操作。对于批量提交，`submit(ops)` 借用操作及其完成标签的可变切片。`OpBatch.submit_to` 需要一个可变批次。其 `as_slice()` 方法提供用于检查的只读访问。

驱动按顺序处理该批次。成功的计数标识已被接受的前缀。如果第一个操作失败，驱动将返回错误。在操作完成或确认取消之前，请保持每个已接受的缓冲区存活。在整个该时间段内，请保持可写缓冲区的独占性。仅凭提交时的可变借用无法强制约束未完成操作的生命周期。

`op_timeout(ts)` 按值接收其双字段的 `TimeSpec`。

在 Darwin 上，两个空操作（no-op）可以携带相同的 64 位标签。每个空操作都会产生一个独立的零字节完成事件，且 `user_data()` 返回原始标签。同一次等待可以同时收集即时结果和内核定时器事件。通用的 Darwin 读写完成仍使用就绪通知。当你需要获取已传输字节数时，请使用描述符读写 API。

`create_io_engine` 接收队列深度并返回 `some E: IOEngine`。

各平台选择：

- **Linux**：`IoUringDriver`（回退选项：`EpollDriver`）
- **macOS**：`KqueueDriver`
- **Windows**：`IocpDriver`

`op_read(fd, buffer, offset)` 和 `op_write(fd, buffer, offset)` 会保留有符号字节偏移量。传入 `-1` 表示从当前文件位置推进，传入 `0` 表示从文件开头开始，或传入正偏移量以进行指定位置的 I/O。两个构造器都会拒绝小于 `-1` 的偏移量。

在 macOS 上，`KqueueDriver.add_read_oneshot(fd, token)` 注册一次性的可读通知。`add_timer(id, milliseconds, token, oneshot)` 注册一个定时器。`poll(0)` 立即返回，正超时以毫秒为单位，负超时则无限期等待。对于小于返回计数的索引，请读取 `get_event(i)`。完成事件携带原始 64 位令牌。`close()` 释放描述符，析构（drop）存活的驱动也会关闭它。处于可读状态的描述符仍需执行读操作以传输其字节。

`create_io_engine` 将后端初始化失败转换为 `EngineIoError`。对 `OSError` 使用 `EngineIoError.from_os(error)`，对来自编译目标的原生 `Int` 错误码使用 `EngineIoError.from_os_code(code)`。这两种转换均不会将错误码窄化为 `Int32`。

已知分类保持结构化；没有可移植分类的错误则将其 OS 错误码和诊断消息保留在 `Other` 中。Linux 在 io_uring 初始化失败时会尝试 epoll，若该回退也失败则返回 epoll 错误。工厂函数不会同时保留两个失败信息。

这些转换器解释的是 errno 或 WinError 错误码，而非 NTSTATUS 值。Windows IOCP 完成路径仍需要正确的 NTSTATUS 转换以及全宽度的完成字节计数；可移植错误分类支持并不意味着该完成后端已确立正确性。

---

## 文件系统监视器 —— `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

基于各平台内核机制构建的原生事件驱动文件系统监控：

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
    /// 打开一个新的监视器。若原生后端不可用或无法初始化，则返回 `Err`。
    public fn new() -> Result<FsWatcher, Text>;

    /// 向监视集合中添加路径。同一路径可多次添加；每次注册都会触发一次事件。
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// 移除先前添加的监视。移除从未添加过的路径将返回 `Ok`。
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// 等待下一批事件。返回空列表（EMPTY LIST）表示超时，而非错误。
    /// 超时单位为毫秒；`-1` 表示永久阻塞。
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

不存在 `.watch()`、`.recv()` 或 `.recv_with_timeout()` 方法 —— 监视集合通过 `add`/`remove` 管理，事件则通过 `wait` 排空读取，它返回一个列表（LIST），因为一次内核唤醒可能携带多个事件。有界等待为 `wait(ms)`；阻塞等待为 `wait(-1)`。

:::caution{title="目前尚不能在 Tier 0 上运行"}
`FsWatcher.new()` 在涉及任何文件系统活动之前就会在解释器下 panic：

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

相关类型本身是正常的 —— `FsEventKind` 和 `FsEvent` 可以正常构造、匹配和往返传递 —— 其外围的其余 `sys` 层也是如此，这正是该失败容易被忽略的原因：在同一程序中通过 `io.file` 读写文件可以正常工作。上述签名是 `core/` 所声明的，也是 AOT 构建所针对编译的目标；在此警示框移除之前，请将其运行时行为视为未经验证。
:::

---

## 字节范围文件锁 —— `sys.locking` {#byte-range-file-locks-sys-locking}

围绕 `sys.common` 中各平台 fcntl / `LockFileEx` 原语的高层带类型封装。面向用户的接口通过仿射类型 `LockHandle` 表达生命周期，它在调用 `.unlock()` 时消耗其接收者 —— 未显式解锁而直接释放也是安全的（由 `Drop` 处理）。

```verum
public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = “从 start 到 EOF”
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);
```

5 状态 SQLite 锁协议（SHARED / RESERVED / PENDING / EXCLUSIVE）即构建于 `core.database.sqlite.native.l0_vfs.locking` 中的这些原语之上。在 POSIX 上为劝告性锁；在 Windows 上为强制性锁；不支持 NFS。

---

## 崩溃安全持久化 —— `sys.durability` {#crash-safe-persistence-sys-durability}

对 `sys.common` 中持久化原语按意图命名的重导出接口。调用方更倾向于使用 `mount core.sys.durability.{full_fsync, sync_directory}`，而不是直接访问大杂烩式的通用命名空间，从而在导入位置即可清晰体现意图。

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
| macOS | `fcntl(fd, F_FULLFSYNC)`（比 `fsync` 更强） | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | 无操作（NTFS 会以日志方式记录目录更新） |

---

## 初始化 {#initialization}

```verum
fn verum_init(cfg: InitConfig) -> Result<(), InitError>;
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

// `SysInitPanicInfo`，它以三个普通字段而非 `SourceLocation` 携带位置信息。不包含线程 ID。
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

错误分支各自标明启动失败的子系统并附带 `reason` —— 不存在 `InvalidConfig` 或 `PlatformError`。函数 `panic_impl` 永不返回。

不安全函数 `core.sys.init.set_panic_handler` 接收一个回调。该回调接收 `&SysInitPanicInfo`，返回 `()`，且绝不可 panic。编译器会检查该回调是否同步运行，以及释放（drop）每一个被捕获的值是否都能在不挂起的情况下完成。

接收任意 `fn(&SysInitPanicInfo)` 的封装器会丢失关于捕获值的保证。即使在 `unsafe` 块内将该参数转发给 `set_panic_handler` 也会失败。请直接传入一个具名同步函数，或注册一个编译器能够检查其捕获项的闭包。

---

## 时间操作 —— `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` 是位于 [`core.time`](/zh/docs/stdlib/time) 之下的系统调用级底层。两个记录类型和一小套自由函数接口路由到三个带 `@intrinsic` 修饰的原始函数（`__time_monotonic_nanos_raw`、`__time_sleep_nanos_raw`、`__time_now_ms_raw`），其运行时实现位于 `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs:1492-1514`（解释器 / Tier 0）和 `crates/verum_codegen/src/llvm/platform_ir.rs:15605-15732`（AOT / Tier 1）。

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| 方法 | 返回值 | 语义 |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | 读取单调时钟 —— 非负，在连续调用间非递减。POSIX `clock_gettime(CLOCK_MONOTONIC)` / 等价实现。 |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`，表示为 Duration。 |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`。 |

### `SysTimeOpsDuration` {#systimeopsduration}

| 构造器 | 返回值 |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` 纳秒 |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` 纳秒 |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` 纳秒 |
| `SysTimeOpsDuration.zero()` | `0` 纳秒 |

| 访问器 | 返回值 |
|---|---|
| `d.as_nanos()` | `d.nanos`（恒等值） |
| `d.as_micros()` | `d.nanos / 1_000`（向零整数截断） |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

访问器链形成一种精化关系：`d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`。

### 自由函数 {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // 休眠 d.nanos 纳秒
public fn sleep_ms(ms: Int)              // 休眠 ms 毫秒
public fn sleep_secs(s: Int)             // 休眠 s 秒
public fn wall_clock_ms() -> Int         // 自 Unix 纪元起的毫秒数（挂钟时间）
```

### 一致性与未解决缺陷 {#conformance-open-defects}

当前的通过测试计数与阻断性缺陷请参见[下方的模块状态表](#module-status)。算术 API 接口（`SysTimeOpsDuration.from_*` / `as_*` / `zero`）在解释器和 AOT 中均已稳定。所有触及实际时钟的 API（`SysTimeOpsInstant.now`、`sleep_*`、`wall_clock_ms`）目前均受限于本模块测试套件所暴露的内建函数挂载传播缺陷，审计详情见 `core-tests/sys/time_ops/audit.md`。

---

## 文件操作 —— `sys.file_ops` {#file-operations-sys-fileops}

对规范 POSIX 文件系统调用的 Verum 侧薄垫片。`OpenMode` 新类型打包了规范的 `O_*` 标志位模式，使调用方无需直接导入平台特定常量。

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
public fn delete_file(path: Text) -> Bool                // 缺失时返回 false
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // -1 哨兵值
```

该层的错误契约有意设计为有损的 —— 调用方收到 `Maybe` 或 `Bool`，若需要结构化错误传播，则应自行另行查询 `errno`。`core.io.fs` 是通过 `Result<T, OSError>` 汇聚错误的高层形态。

---

## 进程操作 —— `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type Child is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement Child {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // 当 stdout_fd < 0 时返回 ""
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<Child>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` 和 `arg_count()` 暴露与 `core.base.env` 相同的调用参数。使用 `core.base.env.arg(i)` 进行可选索引访问。当调用方已确定 `0 <= i < arg_count()` 时，可使用 `arg_unchecked(i)`。越界索引会终止执行。

`core.sys.common` 中的底层 `init_process_args(argc, argv)` 入口及其 `core.base.env` 转发 API 是不安全的（unsafe）。它接收 OS 拥有的 `*const *const Byte` 参数表，而非受管引用。调用方必须在启动其他线程之前初始化它一次，并在整个进程生命周期内保持该表及其 NUL 结尾字符串的存活。原始参数与环境获取器保留这一所有权契约；它们不会延长局部缓冲区的生命周期。在 macOS 上，`core.sys.darwin.libsystem.process_environment()` 读取进程环境表；调用方必须使读取访问与对该环境的修改保持同步。

---

## 原始 TCP / UDP —— `sys.net_ops` {#raw-tcp-udp-sys-netops}

仅限 FFI 的回退套接字类型。面向用户的丰富 API 位于 [`core.net.tcp` / `core.net.udp`](/zh/docs/stdlib/net) —— 此处的 `RawTcpStream`、`RawTcpListener`、`RawUdpSocket` 是原始形态，除非明确需要绕过 IoEngine 异步边界（例如在底层测试框架中），否则用户代码不应使用它们。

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

`Raw*` 名称前缀是强制性的 —— 在重命名之前，裸名称 `TcpStream` / `TcpListener` / `UdpSocket` 会静默遮蔽丰富的 `core.net.*` API 并破坏 `addr.port()` 方法查找。

---

## 模块状态 {#module-status}

每个 `core.sys.*` 模块都带有明确的一致性状态，以便你了解目前哪些内容可以信赖，哪些仍在完善中。该状态是针对模块 API 接口在 `verum test --interp`（Tier 0 VBC（Verum 字节码）解释器）和 `verum test --aot`（Tier 2 LLVM AOT）下由 `core-tests/sys/<module>/` 执行所得到的真值表。

| 状态 | 含义 |
|---|---|
| **complete** | 满足 **stable** 的全部要求，外加一致性清单为其最高等级设定的覆盖标准：代数定律由基于属性的测试固定、跨标准库集成已验证，且模块的审计发现已落地或已有路由规划。**stable** 模块在满足这些条件后晋升为 **complete** —— 二者并非同义词。 |
| **stable** | 每个公共方法均经过一致性测试。代数定律由穷举或大域属性测试固定。跨标准库集成已验证。解释器与 AOT 在每个测试上达成一致。可安全地在生产环境中依赖。 |
| **partial** | 公共 API 的子集已通过一致性测试。其余部分在 `regression_test.vr` 中通过 `@ignore`（或变通写法）测试加以固定，以锁定阻碍覆盖的具体缺陷。未被忽略的 API 接口是安全的；其余部分按模块记录在“未解决缺陷”下。 |
| **regression-only** | 模块受限于上游标准库 / 语言级缺陷。公共 API 测试尚未通过 —— 仅存在 `@ignore` 回归测试来锁定缺陷形态。在晋升之前避免在生产中使用。 |
| **undocumented** | 本参考中的文档具有权威性，但该模块尚未接入 `core-tests/` 一致性测试套件。当前页面是源代码的最佳快照；其可能与运行时行为存在偏差。 |
| **unverified** | 一致性测试套件尚未针对该模块运行，因此其所在行上的任何内容都不是实测结果。与 **undocumented** 不同：该模块**已经**接入 `core-tests/`，但自从要求记录活跃性检查以来尚未记录过结果。 |

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) —— 类型级接口已覆盖：`PAGE_SIZE`、页对齐辅助函数、`OSError`、`FileDesc`、`IOVec`、`MemProt`、`MapFlags`、`SysContextError`、`FcntlLockKind` 以及 `ACCESS_*` / `SEEK_*` / `F_*LCK` 常量族，外加上下文槽位限制。 |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) —— 22 项单元测试 + 9 项属性测试 + 5 项回归测试全部通过。每个别名（CInt / CUInt / CLong / CULong / CSize / CSSize / COff / CMode / CPid / CUid / CGid / CClockId / CSockLen / CFd）均可通过元组新类型构造完成往返；CFD_STDIN / CFD_STDOUT / CFD_STDERR 哨兵三元组已固定。`archive_ctx_loader.rs` Pass 5 中对透明包装新类型构造器注册的修复关闭了所有 CFD_* / 直接 CFd 构造测试。 |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) —— 单元、属性、集成和回归测试套件均已覆盖。属性套件扫描单比特、掩码、字段掩码以及提取-插入往返。在此处跨模块边界调用自由函数会返回真实值，而此前则不会。 |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) —— `BarrierKind` 的五个变体及其分发、`compiler_barrier`/`dmb`、`MemoryFlags` 位域定律（单比特二的幂次、两两互斥、OR 合并为并集、自 OR 幂等）以及 `MemoryRegion.end`/`.contains` 在起始、中间、排除的末尾及低于起始位置上的行为，在 `--interp` 下全部通过。`BarrierKind` 一半的逻辑直到最近一直存在静默错误，且其错误方式值得了解：未匹配到任何分支的 `match` 会落入**最后一个**分支，因此只构造单一变体的检查会误以为通过。现在的测试断言同时检查一对位置 —— 同一个值分别排在其分支最前和最后 —— 因为只有这种成对测试才能区分真正的标签匹配与落入末尾分支。`MemoryFlags` 常量及消费它们的 `MemoryRegion` 辅助函数仍受限于与 `FileDesc.STDIN` 相同的 `TypeName.CONST.0` 类型检查器缺口。`MmioRegister<T, MODE>` 与 `VerifiedRegister` 幽灵状态暂缓：它们需要真实的内存映射测试夹具。 |
| `interrupt.vr` | **partial** | `InterruptCell<T>` 支持非阻塞状态更新、独占借用以及失败更新检测。宿主环境下的 `CriticalSection` 将硬件中断掩码交由操作系统控制。[中断一致性测试套件](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) —— 算术 API（`SysTimeOpsDuration.from_*`、`as_*`、`zero`）在解释器和提前编译下均已通过，且在用真实传播替代硬编码依赖后，时钟 API（`SysTimeOpsInstant.now`、`elapsed`、`duration_since`）也已通过。 |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) —— 已端到端固定 OpenMode 位模式（read=0 / write=0x301 / append=0x409 / create=0x241 / read_write=2）+ 错误哨兵路径（路径缺失 → None / -1 / false）。用规范的 `mount core.intrinsics.runtime.os.{__file_*_raw}` 替换了过时的 `mount super.raw.*`（迁移后指向已删除的 `core/sys/raw.vr`）。修复前每次 `__file_*_raw` 调用都会静默编译为宽松模式的 panic 存根。正常路径往返（写入→读取相同内容）暂缓至带 tmpdir 夹具的集成套件。 |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) —— 已固定 Raw\* 规范名称（RawTcpStream / RawTcpListener / RawUdpSocket；#75 遮蔽破坏修复）+ fd 往返 + 不可路由端口扫描下 connect→None。采用与 file_ops 相同的架构修复。实时套接字往返暂缓（需要成对夹具）。 |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) —— 已固定 ProcessExitStatus.success ↔ code==0 + Child 无效 fd 短路 + args/arg_count 一致性。采用相同的架构修复。spawn / run 正常路径暂缓（需要 CI 可移植夹具）。 |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) —— 单元、属性、集成和回归套件。涵盖 SpawnResult 记录构造 + 跨 8 种捕获配置（2^3 Bool 三元组）的逐字段投影恒等性；-1 fd 哨兵与有效 fd 的互斥性；通过自定义 ForkOutcome ADT 实现的 fork(2) pid 三分法；SpawnResult × List<SpawnResult> 集群迭代 + Result<SpawnResult, Text> 错误汇聚 + 4 变体 CaptureMode 分发 + Maybe<SpawnResult> 提升。实时系统调用接口（native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk）+ Windows 路径暂缓。 |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) —— `TLS_SLOT_COUNT`、`tls_set`/`tls_get` 往返、`context_provide`/`context_get`/`context_end` DI 三元组以及 `defer_depth` 跟踪均已在 `--interp` 下端到端固定并通过。往返测试检查两个极性：通过封装器写入的槽位能读回其值，而未写入的槽位仍读取为缺失。后半部分至关重要，因为整个接口此前对调用方而言曾是空操作 —— 值被记录在调用该内建函数的标准库封装器的栈帧中，而非用户编写调用的作用域中，因此从 `tls_set` 返回时即将其丢弃。现在通过该接口写入的上下文会一直存活，直到被显式结束或覆盖，这与 AOT 下平台 TLS 槽位表的行为一致（从函数返回不会清除槽位）。`defer_execute` 回调调用仍暂缓至 Tier-1：解释器需要为任意 `fn(Int) -> Int` 指针合成间接分发。 |
| `signal.vr`        | **partial** | macOS 解释器向进程回调和作用域注册交付真实信号。原生 macOS 可执行文件还支持忽略与默认处置方式。[信号处理](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) —— 已固定 FsEventKind 5 变体（Created/Modified/Deleted/Renamed/AttribChanged）+ Clone 实现 + FsEvent 记录往返。集成套件增加了穷举 5 变体分发 + `is_content_mutation` 谓词（Created/Modified/Deleted 对比 Renamed/AttribChanged）+ 对 List<FsEvent> 的 `events.iter().filter(content_mutation).count()` 归约 + 变体模式往返恒等性。FsWatcher.new() / add / remove / wait **未**被覆盖，原因并非缺少夹具：`FsWatcher.new()` 在触及任何文件系统活动之前就会因未解析的跨模块存根而在解释器下 panic。此为实测结果；见上方警示框。 |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) —— 已端到端固定 EngineDuration 环代数（from/as 缩放、饱和加减、恒等律）+ Fd 划分（valid ↔ raw >= 0）+ Fd.INVALID = -1 + TimeSpec 记录。集成套件增加了 MAX 钳位处的饱和加法 + 跨复合亚秒值的 EngineDuration ↔ TimeSpec 往返 + Fd × Maybe open(2) 汇聚 + 对 List 的 EngineDuration max-via-fold 模式 + 通过 Maybe 模式匹配的 TimeSpec 提升。IOEngine 协议往返 + CompletionOp 18 变体 + Port/BoundPort 精化验证 + RawSocketAddr V4/V6 暂缓。 |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) —— 已固定 InitError 6 变体（TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized）+ Eq 定律（自反性 / 对称性 / 载荷感知）+ .message 内容。`verum_init` / `verum_shutdown` / `panic_impl` 暂缓（属于引导期与终止期操作；超出进程内测试范围）。 |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) —— 按意图命名的重导出（`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`）通过 `public mount core.sys.common.X` 链解析。在无效 fd 扫描下对 full_fsync + data_only_fsync 固定了错误汇聚（`Result<(), OSError>`）。正常路径往返 + pread/pwrite/sync_directory CBGR 字节切片暂缓。 |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) —— 覆盖了 `FileLockKind`、`LockRegion` 和 `LockError` 数据契约。区域定律包括自反性、对称性、不相交性、邻接性、单字节重叠以及 `-1` EOF 哨兵。实时 `try_lock`/`unlock` 往返需要 fd 夹具。 |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) —— 38 项单元 + 11 项属性 + 6 项集成 + 4 项回归。规范 BSD errno 值（EAGAIN=35，EWOULDBLOCK 为别名，ENOENT=2 通用）；带谓词不相交性的 6 个分类谓词；全 Int 域扫描。 |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) —— 27u + 9p + 8i + 4r。POSIX/BSD 常量（O_*、PROT_*、MAP_*、SEEK_*、MADV_*、CLOCK_*）；PROT_* 二的幂次代数；SEEK 对 {0,1,2} 的划分；Darwin 特有的 O_CREAT=0x200、MAP_ANON=0x1000、O_CLOEXEC=0x1000000。实时 FFI 暂缓。 |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) —— 17u + 7p + 3r。KERN_* 0..=14 + KERN_ABORTED=14；VM_PROT_* 3 位二的幂次（DEFAULT=READ\|WRITE=3，ALL=7）；KernReturn(Int32) 位宽固定（源自 T0.4.2 Phase 3 的回归类别）。实时 Mach FFI 暂缓。 |
| **`darwin/thread`** | **partial** | 在原生 macOS 上，`DarwinThread.spawn` 在拥有独立 TLS 的新 pthread 上运行同步回调。调用方必须在工作线程使用期间保持不透明参数有效。`join()` 返回工作线程的结果，第二次 join 返回 `DarwinThreadError.AlreadyJoined`。带有捕获项的回调会在创建线程前返回 `DarwinThreadError.CapturedCallback`。解释器会报告不支持隔离的 pthread 执行。[一致性测试套件](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) —— 6u + 3p + 2r。CLOCK_*_ID 常量（MONOTONIC=6 而非 Linux 的 1）；两两相异；内核范围边界。实时时钟读取暂缓。 |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) —— 每个 pthread 拥有一个控制块，其前有一页受保护的原生页面。`guard_page_size()` 返回 libSystem 报告的页大小。创建和查找暴露在调用线程上有效直到清理或线程退出的原始指针。`get_tid_fast()` 从该映射中读取缓存的内核线程 ID；它在初始化之前和清理之后返回 `None`。上下文槽位中的零代表空绑定。一致性测试套件覆盖页大小、槽位与深度限制以及 `SysTlsError` 的八个变体。 |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) —— 30u + 5p + 4r。DarwinIoDriverError 13 变体 ADT + DarwinIoOpKind 9 变体 + from_errno 映射器 + is_retryable 分类器 + MAX_EVENTS=256/DEFAULT_TIMEOUT_NS=1e9。使用真实管道、一次性定时器和被拒绝的注册检查就绪状态。 |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) —— 23u + 11p + 7i + 5r。伞形路径等价性：跨 libsystem/mach/errno/tls/io/thread/time 保留每个伞形导出 ↔ 直接子模块值。 |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) —— 25u + 8p + 4r。EAGAIN=11 而非 Darwin 的 35；EWOULDBLOCK≡EAGAIN；30 元素低 POSIX 1..=30 两两相异 + 连续序列；谓词不相交性。 |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) —— 17u + 6p + 3r。PROT_* 通用（1/2/4）；MAP_* Linux 特有（MAP_ANON=0x20 而非 Darwin 的 0x1000；MAP_ANONYMOUS≡MAP_ANON）；MAP_* 两两相异扫描。 |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) —— 13u + 3p + 4r。11 个 Linux 时钟 ID（REALTIME=0、MONOTONIC=1 而非 Darwin 的 6、BOOTTIME=7、TAI=11）；两两相异。 |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) —— 15u + 3p + 4r。AT_* auxv 常量（NULL=0 终止符、PAGESZ=6、RANDOM=25、SYSINFO_EHDR=33 vDSO）；UID/EUID/GID/EGID 四元组连续。 |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) —— 16u + 3p + 4r。CLONE_* 标志（VM=0x100 .. NEWPID=0x20000000）；SIGCHLD=17 而非 Darwin 的 20；两两互斥 + 二的幂次。实时 clone(2) 暂缓。 |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) —— 10u + 7p + 2r。arch_prctl 操作（SET_GS=0x1001..GET_GS=0x1004 连续）；TLS_ALIGN=64 二的幂次；STACK_GUARD_MAGIC=0xDEAD_BEEF_CAFE_BABE；MAX_CONTEXT_SLOTS=256 与 Darwin 保持跨平台不变式。实时 TCB 暂缓。 |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) —— 18u + 4p + 4r。io_uring SETUP/ENTER/REGISTER 常量；SETUP 位 0..=7 连续；ENTER 标志为二的幂次；REGISTER 操作码序列。实时 io_uring 环暂缓。 |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) —— 23u + 5p + 5r。架构无关 ABI 常量：termios ioctl（TIOCGWINSZ=0x5413）、fcntl 操作（F_GETFD..F_SETFL=1..=4 连续）、FD_CLOEXEC=1、O_NONBLOCK=0o4000、wait 标志（二的幂次）、futex 操作（PRIVATE = base \| 128）。SYS_* 编号 + 原始 syscall6 暂缓。 |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) —— 15u + 4p + 3r。aarch64 SYS_* 编号（READ=63 而非 x86_64 的 0、WRITE=64 而非 1、CLOSE=57、OPENAT2=437 通用）；连续 read/write 块 62..=67；SYS_FSYNC+1=SYS_FDATASYNC。x86_64 值已门控。 |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) —— **7u + 属性/集成/回归三元组**。PROT_*/MAP_* 单比特互斥 + MAP_ANON≡MAP_ANONYMOUS + errno 正整数相异 + CLOCK_* 相异枚举；mmap 标志组合 + errno 分类；跨平台差异固定（EAGAIN=11 而非 Darwin 的 35、MAP_ANON=0x20、CLOCK_MONOTONIC=1、仅限 Linux 的 CLOCK_BOOTTIME=7）。AOT 验证需要 Linux 目标平台（`@cfg(target_os="linux")`）—— 暂缓至 Linux 运行器。 |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) —— 20u + 22p + 1r + 12i。BpfError 8 变体 ADT（OsError / VerifierRejected / InvalidAttachType / FeatureNotSupported / MapTypeMismatch / SizeMismatch / NotFound / UnsupportedHelper）；Display 文本稳定性；Eq 自反性 + 对称性 + 载荷敏感性 + 跨变体不等性；Result<T, BpfError> + List<BpfError> 聚合汇聚；带 errno 感知分类的错误类分发表（Permission/Resource/Verifier/Compat/NotFound/Helper/Other）。 |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) —— 已覆盖 `MapType` 判别式单射性与线缆标签、`MapConfig` 边界、描述符字段以及结果/值缓冲区形态。`bpf()` 系统调用 CRUD 需要 Linux 运行器。 |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) —— 已覆盖 `ProgramType` 与 `AttachType` 判别式、字节码与描述符往返、不同的链路/程序 fd、许可证字段以及验证器/错误结果形态。实时加载与附加需要 Linux 运行器。 |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) —— 已覆盖伞形重导出数据契约与 XDP 程序/映射/链路组装。实时 `load_program`、附加与映射操作需要 Linux 运行器。 |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) —— 50u + 11p + 12r + 15i。跨越全部四个严重性域的 50+ 个 NTSTATUS 常量（STATUS_SUCCESS / PENDING / TIMEOUT / INVALID_HANDLE / ACCESS_DENIED / NO_MEMORY / OBJECT_NAME_NOT_FOUND / …）；严重性位分发（`is_success` / `is_information` / `is_warning` / `is_error`）；位域访问器（`code` / `facility` / `status_code`）；`to_win32_error` 往返；针对每个已记录分支的 `name()` 查找表；分类器辅助函数（针对 STATUS_PENDING 的 `is_retryable` / 针对 4 分支未找到集合的 `is_not_found` / `is_access_denied`）；已记录分支集合上严重性分发的两两互斥性。**基础性修复已落地**：标准库 `is_success` 已重写为使用 NT_SUCCESS 第 31 位形式 `((self.0 as UInt32) >> 31) == 0`，而非有符号的 `self.0 >= 0`，从而避免了 `compile_cast` 透传分支中的 VBC `UInt32 → Int32` 转换符号性漂移。该缺陷（以及暂缓的 VBC 代码生成修复）连同完整隔离链一并固定在 `regression_test.vr` §A 中 —— 详情见 audit.md。 |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) —— 75u + 17p + 9r + 27i。150+ 个 Win32 常量（MEM_* / PAGE_* / FILE_ATTRIBUTE_* / FILE_FLAG_* / CREATE_* / OPEN_* / TRUNCATE_* / ERROR_* / WAIT_* / INFINITE / FILE_NOTIFY_CHANGE_* / FILE_ACTION_* / FILE_BEGIN/CURRENT/END / LOCKFILE_* / STARTF_USESTDHANDLES / CREATE_NO_WINDOW / HANDLE_FLAG_INHERIT / STILL_ACTIVE / CREATE_SUSPENDED / TLS_OUT_OF_INDEXES）；固定位掩码安全契约（MEM_* / PAGE_* / FILE_FLAG_* / FILE_NOTIFY_CHANGE_* 均为二的幂次且两两相异）；按文档规定作为二进制补码负数的标准句柄（STD_INPUT=-10/STD_OUTPUT=-11/STD_ERROR=-12，作为 UInt32 为 0xFFFFFFF6/0xFFFFFFF5/0xFFFFFFF4）；WAIT_FAILED ≡ INFINITE 均为 0xFFFFFFFF（按调用上下文消歧）。FFI 绑定（CreateFileW / ReadFile / WaitForSingleObject / …）暂缓至 Windows 运行器。 |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) —— 32u。Handle 新类型（NULL.raw()==0、INVALID.raw()==-1、针对 NULL/INVALID/任意值的 is_valid、raw 往返）；OBJ_* 对象属性标志（8 个常量，包括位并集 OBJ_VALID_ATTRIBUTES=0x7F2）；标准权限（GENERIC_READ/WRITE/EXECUTE/ALL + DELETE/READ_CONTROL/WRITE_DAC/WRITE_OWNER/SYNCHRONIZE）；13 个 FILE_* 访问掩码常量（FILE_READ_DATA/WRITE_DATA/APPEND_DATA/READ_EA/WRITE_EA/EXECUTE/DELETE_CHILD/READ_ATTRIBUTES/WRITE_ATTRIBUTES + 组合常量 FILE_ALL_ACCESS/FILE_GENERIC_READ/WRITE/EXECUTE）；NtCreateFile 处置码（FILE_SUPERSEDE/OPEN/CREATE/OPEN_IF）。Nt* FFI 绑定暂缓至 Windows 运行器。 |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) —— 15u。MAX_CONTEXT_SLOTS=256 + CONTEXT_STACK_DEPTH=8（与 Linux/Darwin 匹配的跨平台不变式）；TCB_MAGIC=0x5645_5255_4D5F_5443（"VERUM_TC"，16 位十六进制数字 / 64 位）；DEFAULT_STACK_SIZE=1 MiB；GUARD_PAGE_SIZE=4 KiB；带载荷往返 + Display 文本稳定性的 WindowsTlsError 8 变体 ADT（NotInitialized / AlreadyInitialized / AllocationFailed{code,size} / InvalidSlot{slot} / StackOverflow{slot} / StackUnderflow{slot} / InvalidTcb / TlsIndexExhausted）。TCB 分配 / TlsAlloc / ctx_push / ctx_pop / ctx_get / ctx_set 暂缓至 Windows 运行器。 |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) —— 27u。尺度阶梯常量（NANOS_PER_SEC=10^9、NANOS_PER_MILLI=10^6、NANOS_PER_MICRO=10^3、MILLIS_PER_SEC=10^3、MICROS_PER_SEC=10^6、FILETIME_UNITS_PER_SEC=10^7、WINDOWS_EPOCH_OFFSET=116444736000000000）+ 跨单位等价律（NANOS_PER_SEC == NANOS_PER_MILLI × MILLIS_PER_SEC；NANOS_PER_MILLI == NANOS_PER_MICRO × 1000）；WindowsDuration 新类型 —— from_nanos/micros/millis/secs + as_* 往返 + zero/is_zero + add/sub（在零处饱和）/ mul / div + 整秒和小数输入上的 subsec_nanos / subsec_millis + 1s/1ms/1µs 跨尺度等价。WindowsInstant（QueryPerformanceCounter）+ sleep + system_time 暂缓至 Windows 运行器。 |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) —— 19u。DEFAULT_THREAD_STACK_SIZE=1 MiB；Once 状态机常量（ONCE_INIT=0、ONCE_RUNNING=1、ONCE_COMPLETE=2 —— 3 状态 CAS 模式的两两相异哨兵）；WindowsThreadError 11 变体 ADT（CreateFailed/JoinFailed/SuspendFailed/ResumeFailed/MutexInitFailed/MutexLockFailed/CondInitFailed/CondWaitFailed 各带 code:UInt32 + TlsInitFailed/AlreadyJoined/AlreadyDetached），带载荷往返 + 单元载荷变体的 `message()` 文本稳定性。spawn/join/Mutex/Condvar/SpinLock/Once/futex_wait/wake 暂缓至 Windows 运行器。 |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) —— 22u。固定了带跨平台差异目录的 POSIX 兼容套接字常量：AF_INET=2（POSIX）/ AF_INET6=**23**（Windows 特有，而非 Linux 的 10）；SOCK_STREAM=1 / SOCK_DGRAM=2（POSIX）；SOCK_NONBLOCK=**0** / SOCK_CLOEXEC=**0**（Windows 使用 ioctlsocket(FIONBIO) + SetHandleInformation，而非 socket() 类型标志）；IPPROTO_TCP=6 / IPPROTO_UDP=17（IANA）；SOL_SOCKET=**0xFFFF**（Windows 特有，而非 Linux 的 1）；SO_ERROR=**0x1007**（Windows 特有）；SHUT_RD/WR/RDWR=0/1/2（POSIX）；MSG_PEEK=2（POSIX）；MSG_DONTWAIT=**0**（Windows 缺少 MSG_DONTWAIT）；SOCKET_ERROR=-1（POSIX 兼容）；INVALID_SOCKET=**0xFFFFFFFFFFFFFFFF_u64**（Windows 特有，SOCKET 为无符号 UINT_PTR）；带 16 字节 IPv6 地址缓冲区的 WindowsSockaddrIn / WindowsSockaddrIn6 记录形态往返。ws2_32.dll FFI 绑定暂缓至 Windows 运行器。 |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) —— 7u。MAX_EVENTS=256（IOCP 出队上限）；DEFAULT_TIMEOUT_MS=1000 / DEFAULT_TIMEOUT_NS=10^9，具跨单位等价性 `NS / 10^6 == MS`；带 0 和 0xFF..FF 哨兵的 WindowsIoToken 新类型往返。IocpDriver / async_read / async_write / IocpEventIter 暂缓至 Windows 运行器。 |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) —— 21u。跨越 8 个 windows 子模块的伞形可达性与值保持性 —— 每个已记录的重导出（NtStatus + STATUS_* / kernel32 Handle 常量 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / TLS 常量 / 时间尺度阶梯 / winsock POSIX 兼容差异目录）均在编译期解析，并在运行时产生预期值。 |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) —— 单元、属性、集成和回归套件。StackAllocator 指针碰撞算术（对齐舍入、顺序分配、OOM 哨兵返回 0、重置语义）+ `used() + remaining() == capacity()` 不变式 + remaining 单调递减 + 相对于缓冲区基址的对齐契约 + OOM 不推进偏移量的缺陷类固定。在正容量与零容量上的 RingBuffer 空/满/长度不变式。PanicAction 3 变体穷举分发。集成：Maybe<Int> OOM 汇聚 + 引导加载程序结构体表模式 + 两个独立分配器共存 + List<Int> 指针集合升序排列。易失性 MMIO 压栈/出栈 + `@cfg(runtime="embedded")` 门控路径（set_panic_action / embedded_panic / Custom 处理程序）暂缓至 vcs/specs/L0-critical/embedded/。 |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) —— 单元、属性、集成和回归套件。Int/Text/Bool/Int.max/Int.min 边界上的 block_on 恒等性；3 种函数形态上的 spawn_sync 内联执行恒等性；SyncChannel<T> 双状态生命周期（Empty → Full(T) → Empty）+ 在 Full 时 send 保留现有值（缺陷类固定）+ 在 Empty 时 recv 返回 None + N 周期交替返回 Empty；Int 域上的 NoOpMutex<T> 载荷恒等扫描 + lock/unlock 保留值。集成：SyncChannel 生产者/消费者流水线将 List<Int> 排入累加器并将接收到的值收集回 List + 8 周期重传模式；NoOpMutex<IntPair> 自定义记录载荷。`@cfg(runtime="none")` 构建模式门控验证 + 编译期对 select!/channels 的拒绝暂缓至 vcs/specs/L0-critical/。 |
| `mod.vr`（伞形模块） | **complete** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) —— 单元、属性、集成和回归套件。路径等价律：PAGE_SIZE ↔ common.PAGE_SIZE / MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS / CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH / USIZE_BITS ↔ bitfield.USIZE_BITS。常量不变式（PAGE_SIZE 为正且为二的幂次且 ≥ 4096；MAX_CONTEXT_SLOTS 为正且为二的幂次；USIZE_BITS 为字节倍数且 ≥ 32）。OSError、Fd、MemoryRegion、BarrierKind、MemoryFlags、InitError、TimeSpec、SysContextError、MemProt、MemoryOrdering、MapFlags 在伞形路径与直接子模块路径间的类型同一性保持。平台条件重导出（linux/darwin/windows）+ `@cfg(runtime=*)` 伞形挂载暂缓至各平台 vcs 规范。 |

---

## 位域与 MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` —— 位操作原语 {#core-sys-bitfield-bit-manipulation-primitives}

> **状态：regression-only**。
>
> 8 个自由函数连同 `field_mask` 和 `USIZE_BITS` 已落地于 `core/sys/bitfield.vr`，并通过 `core/sys/mod.vr` 中的 `bitfield.{...}` 重导出路由。实现为 `pure`、`@inline(always)`，除文档记录的 `width == 0` / `width >= USIZE_BITS` 边界外均无分支 —— 在单态化下每次调用都会折叠为一条或两条 CPU 指令，且当参数为编译期常量时可参与常量折叠。
>
> 一致性测试套件已**完整（complete）** —— 跨模块自由函数分发缺陷已关闭（参见 [core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md)）。单元、属性、集成和回归测试套件在 `--interp` 下均已全部通过。
>
> **AOT：** 在 `verum test --aot` 下阻断 bitfield 模块的两个 AOT 特定编译器缺陷已关闭 —— **D1**（`AOT-UMBRELLA-REEXPORT-1`）：bitfield 自由函数通过 `core.sys` 伞形模块重导出，而严格（AOT）编译此前无法解析 `mount core.sys.{extract_bits}`（`E100 unbound variable`）；以及 **D7**（`AOT-NOT-USIZE-1`）：对 `USize` 执行按位非 `!mask` 曾被类型检查器拒绝。两者均已在 `verum_types` 中修复（参见缺陷类目录 §21/§22 —— verum 仓库，`docs/architecture/defect-class-catalogue.md`）。AOT 失败直方图从约 2000 个 `unbound` + 147 个 `NOT` 错误降至这两类错误归零；完整持续的 AOT 全绿运行正待稳定的构建环境。

#### 规范 API 接口 {#canonical-api-surface}

所有操作均基于 `USize` —— 即与 `BitfieldElement` 协议的 `to_bits / from_bits` 通用接口配对的平台原生位域字长。在任何 64 位目标平台上，LLVM 降级与 `UInt64` 按位一致；在 32 位嵌入式目标平台上，`USize` 窄化为 32 位，相关操作也随之适配。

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

设 `N = USIZE_BITS`。每个字段操作都将边界情况提升到热路径之外，从而使调用在 `0..=N` 上成为全函数，不受宿主指令集怪癖的影响。

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value`（无字段，无变更） | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N`（全宽） | `value`（完整直通读取） | `bits`（完整覆盖写入） | `!0`（全 1） |

`width >= USIZE_BITS` 的边界提升之所以存在，是因为当 `N >= bit_width` 时，LLVM 将 `shl ?, N` 定义为毒化值（poison）；在 x86_64 上硬件还会将移位计数掩码为 `N-1`，产生 `1 << 0 = 1` 而非“全 1”。若无此边界提升，热路径表达式将在边界处产生未定义行为（UB）；加上它之后，每次调用都有明确定义。

#### 代数定律 {#algebraic-laws}

每个操作都携带一项代数契约：

| 操作 | 定律 |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **幂等性**：使用相同掩码/索引应用两次与只应用一次结果相同。 |
| `toggle_bit` | **自逆性**：`toggle_bit(toggle_bit(v, n), n) == v`。 |
| `extract_bits ∘ insert_bits` | **往返性**：对于任意 `o + w ≤ USIZE_BITS`，有 `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)`。 |
| `field_mask` | **不相交并集性**：当 `o + w + k ≤ USIZE_BITS` 时，`field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`。 |
| `insert_bits` | **邻接字段独立性**：保持 `[o, o + w)` 之外的所有比特不变。 |
| `test_bit` ↔ `extract_bits` | 对于每个 `n < USIZE_BITS`，`test_bit(v, n) == (extract_bits(v, n, 1) == 1)`。 |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)`（单比特形式是掩码形式在单位掩码下的特化）。`clear_bit` ↔ `clear_bits` 同理。 |

#### 调用方契约（不在运行时强制执行） {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  适用于 *_bit 操作
offset + width <= USIZE_BITS    适用于 *_bits / extract / insert
width <= USIZE_BITS             适用于 field_mask / extract / insert
```

违反这些契约会静默产生底层移位的 LLVM 毒化值；下游计算仍保持有定义但结果为垃圾数据。位域代码生成调用点会根据外围的 `@bits(N)` 注解证明这些不变式，因此运行时检查将是纯粹的开销。

#### 示例 —— 打包传感器采样 {#example-packed-sensor-sample}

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

这些协议是编译器生成的 `@bitfield` 类型的底层基础（见下方的 `@bitfield` 属性）：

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

编译器会为任何标有 `@bitfield` 的类型自动派生 `Bitfield`。位域字段有一项绝对限制：不能对其取地址（禁止 `&field`）。总比特数必须对齐到字节边界（或使用显式 `@padding`）。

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

编译期验证辅助函数（由 `@bitfield` 降级使用）：

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### 未解决缺陷 {#open-defects}

`core-tests/sys/bitfield/` 下的一致性测试套件固定了三项阻碍套件在运行时全绿的语言级缺陷；每项缺陷在语言实现轨道上都有各自的任务。

| # | 缺陷 | 状态 |
|---|---|---|
| 1 | 跨模块自由函数分发在解释器运行时静默返回 `Unit`/nil —— 影响了每一个 `mount X.{free_fn}` 和 `module.fn(args)` 调用点。 | **closed** |
| 2 | `mount X.{public_const}` 未为代码生成注册名称，因此跨模块导入 `public const` 会报告未定义变量。变通方案：`mount X; X.CONST`。 | partial —— 裸挂载形式可用；选择性导入形式不可用 |
| 3 | `core.math.bits` 中并行的 UInt64 实现此前会导致代码生成在单态化下分发到错误实现。通过折叠至单一规范归属位置（`core.sys.bitfield`）**已消除**；已固定在 `regression_test.vr` 中以防重新引入。 | closed |
| 4 | AOT 编译可能会对标准库返回表达式中的裸变体报告 `undefined variable: <VariantName>`，例如 `core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr` 中的 `resolution_for`。限定变体名称（`Resolution.RsSeconds`）是已记录的变通方案。 | Open：声明返回类型必须传递到表达式位置的变体查找中。 |

这些缺陷**并非** `core.sys.bitfield` 所特有 —— 它们是基础性的语言级缺口，会级联影响每一个执行跨模块自由函数调用的模块。关闭其中任何一项都会同时解锁许多下游模块的测试覆盖率。

### MMIO —— 内存映射 I/O {#mmio-memory-mapped-i-o}

```verum
// 访问模式说明硬件允许什么操作，而非如何排序访问 ——
// 每次 MMIO 访问在构造上都是易失性的（volatile）。
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister` 按模式进行参数化而非在字段中存储它，
// 并在编译期从地址构建。
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// 来自 core.intrinsics.lowlevel.mmio，在此处重导出。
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

当后续内存操作必须位于寄存器读取之后时，使用 `volatile_load_acquire`。当先前操作必须位于寄存器写入之前时，使用 `volatile_store_release`。`core.sys.mmio` 还导出了用于调用 `barrier` 的 `BarrierKind`。当前 `barrier` 的宿主实现体为空函数体。

### 中断 {#interrupts}

`core.sys.interrupt.InterruptCell<T>` 存储单个值。传给 `try_with` 的同步回调取得该值的所有权并返回 `(replacement, result)`。单元格安装替换值并返回 `Result.Ok(result)`。返回值可以借用由调用方独立提供的值。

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

递归调用或试图更新同一单元格的另一调用方会立即收到 `Result.Err(InterruptCellError.Busy)`。如果回调发生栈展开，守卫会释放单元格，后续访问将返回 `InterruptCellError.Poisoned`。拥有单元格独占访问权的调用方可以使用 `get_mut()` 获取 `Result<&mut T, InterruptCellError>`。

`with_disabled` 在 `CriticalSection` 内应用同样的更新。在实现了硬件中断屏蔽的目标平台上，其守卫会保存并恢复本地中断掩码。在宿主进程中，操作系统控制该掩码，而单元格的锁负责序列化更新。

---

## 字节范围文件锁 —— `sys.locking` {#byte-range-file-locking-sys-locking}

带类型且能力安全的劝告性字节范围锁。在 Linux 和 macOS 上封装 `fcntl(F_OFD_SETLK)`，在 Windows 上封装 `LockFileEx`。由 [`core.database`](/zh/docs/stdlib/database) 用于实现 SQLite 的 5 状态锁协议。

```verum
mount core.sys.locking.{LockRegion, FileLockKind, LockHandle, try_lock, unlock};

public type LockKind is Shared | Exclusive;     // 无 Unlock 变体 —— unlock 会消耗句柄
public type LockRegion is { start: Int, length: Int };  // length == -1 ⇒ 直至 EOF
public type LockError is
      Conflict(owner_pid: Maybe<Int>)           // EAGAIN / EWOULDBLOCK
    | IoFailure(OSError);

public type affine LockHandle is { /* ... */ }; // RAII；必须被消耗
```

### 核心接口 {#core-surface}

```verum
public fn try_lock(fd: FileDesc, region: LockRegion, kind: LockKind)
    -> Result<LockHandle, LockError>;

public fn unlock(handle: LockHandle) -> Result<(), LockError>;

// 单字节锁的便捷函数（SQLite PENDING_BYTE / RESERVED_BYTE）
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

`LockHandle` 上的 **affine** 注解是其安全边界：该句柄可移动但不可复制，且在未调用 `unlock` 的情况下将其丢弃属于编译错误。锁绝不会在底层 fd 上泄漏。

在 POSIX 上为劝告性锁，在 Windows 上为强制性锁。不支持 NFS —— 对 NFS fd 调用 `try_lock` 会表现为 `IoError(OSError)`，而不会静默返回“成功”。

## 崩溃安全持久化 —— `sys.durability` {#crash-safe-persistence-sys-durability-1}

`sys.common` 中持久化原语的具名重导出。专用模块让调用方可以在导入处声明其意图：

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| 函数 | 行为 |
|----------|-----------|
| `full_fsync(fd)` | Linux：`fsync(fd)`。macOS：`fcntl(fd, F_FULLFSYNC)`。Windows：`FlushFileBuffers(handle)`。仅当数据已落盘至稳定存储介质（而非仅在 OS 页缓存中）后才返回。 |
| `sync_directory(path)` | 以只读方式打开目录、对其执行 `fsync`，然后关闭。在 POSIX 上，执行 `rename`/`unlink`/`creat` 后必须调用此函数，名称变更才能在掉电后保留。Windows 上为空操作（NTFS 会同步以日志记录目录更新）。 |

由 [`core.database`](/zh/docs/stdlib/database) 在 WAL 帧刷盘与检查点之间使用；由 [`core.io.atomic_write`](/zh/docs/stdlib/io) 用于先写后重命名模式；也可用于任何由文件后备的缓存。在 macOS 上 `F_FULLFSYNC` 的区别至关重要 —— Darwin 上普通的 `fsync()` 并**不会**刷新磁盘的写缓存。

---

## 权限门控（`#12` / P3.2） {#permission-gating-12-p3-2}

每个原始系统调用内建函数（`syscall0..=syscall6`，`IntrinsicCategory.Syscall`）在注册时都带有 `IntrinsicHint.RequiresPermission` 标记。代码生成会查阅该标记，在内建函数体之前插入 `__permission_check(scope, target) -> Result<(), PermissionDenied>` 门控，从而使拒绝列表中的上下文（沙箱脚本、能力衰减的子例程）获得带类型的拒绝结果，而非静默访问操作系统资源。

该标记在内建函数注册表级别通过两项固定检查强制执行：

- 每个 `Syscall` 类别的内建函数都必须携带该提示标记；新增的同类内建函数若未携带，将在注册表构建时显式失败。
- 恰好携带 `IoEffect` 的 `Time`、`Platform` 和 `Logging` 内建函数**绝不能**携带 `RequiresPermission`。对它们进行门控会迫使每次 `print()` 和 `monotonic_nanos()` 都经过权限路由器，却没有任何安全收益（没有受调用方控制的资源目标）。

代码生成侧的检查插入（结合每 `(scope, target)` 缓存以实现 ≤2 ns 的热路径开销）是后续阶段的工作。

## 平台特定模块 {#platform-specific-modules}

### Linux（`@cfg(target_os = "linux")`） {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// 直接系统调用（受门控 —— 全部 7 个均携带 IntrinsicHint.RequiresPermission）
unsafe fn syscall_raw(num: Int, a0..a5: Int) -> Int
unsafe fn syscall6(num: Int, a0..a5: Int) -> Int

// 通用封装
unsafe fn read(fd: Int, buf: *mut Byte, count: Int) -> Int
unsafe fn write(fd: Int, buf: *const Byte, count: Int) -> Int
unsafe fn close(fd: Int) -> Int
fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>
fn mprotect(addr: &unsafe Byte, len: USize, prot: Int32) -> Result<(), OSError>

// 进程
fn getpid() -> Int           fn gettid() -> Int
fn exit(code: Int) -> !      fn exit_group(code: Int) -> !

// 同步
unsafe fn futex_wait(uaddr: *mut Int32, expected: Int32, timeout: *const Timespec) -> Int
unsafe fn futex_wake(uaddr: *mut Int32, n: Int) -> Int

// 时间
fn clock_gettime(clk_id: Int) -> Timespec
type Timespec is { tv_sec: Int64, tv_nsec: Int64 };

// I/O 驱动
type IoUringDriver is { ... };
type EpollDriver   is { ... };

// 同步原语（基于 futex）
type Thread  is { ... };
type Mutex   is { ... };
type Condvar is { ... };
type SpinLock is { ... };
```

### macOS（`@cfg(target_os = "macos")`） {#macos-cfg-targetos-macos}

```verum
mount sys.darwin;

// libSystem.B FFI
@extern("C") fn malloc(size: Int) -> *mut Byte
@extern("C") fn free(ptr: *mut Byte)
@extern("C") fn read(fd: Int, buf: *mut Byte, n: Int) -> Int

// Mach
type mach_port_t = UInt32;
fn mach_task_self() -> mach_port_t
fn mach_vm_allocate(task, addr, size, flags) -> KernReturn
fn mach_vm_deallocate(task, addr, size) -> KernReturn
```

### Windows（`@cfg(target_os = "windows")`） {#windows-cfg-targetos-windows}

Windows 标准流通过 `GetStdHandle` 解析 `FileDesc.STDIN`、`FileDesc.STDOUT` 和 `FileDesc.STDERR`。其他文件描述符携带其现有的 Win32 句柄。同步读写将字节缓冲区传递给 `ReadFile` 或 `WriteFile`，并报告 Windows 提供的字节计数。遇到文件末尾或管道破裂的读操作返回零字节。

`core.sys.windows.kernel32` 使用系统调用约定从 `kernel32.dll` 导入 `GetStdHandle`、`GetLastError`、`ReadFile` 和 `WriteFile`。它还声明了文件与虚拟内存 API，例如 `CreateFileW`、`VirtualAlloc` 和 `VirtualFree`。原生文件 API（如 `NtCreateFile`）声明在 `core.sys.windows.ntdll` 中。Windows I/O 完成端口驱动可通过 `core.sys.windows.IocpDriver` 使用。

---

## 替代运行时 {#alternative-runtimes}

### Embedded（`@cfg(runtime = "embedded")`） {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// 栈分配器（无堆）
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // 重置到标记位置

// 异步存根（同步垫片）
// async {...}.await   编译为阻塞执行
```

### `no_runtime`（`@cfg(runtime = "no_runtime")`） {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// 所有堆操作均返回 None / 错误
// 异步被编译消除
// 用于内核启动、引导加载程序
```

---

## 交叉引用 {#cross-references}

- **[mem](/zh/docs/stdlib/mem)** —— `os_alloc` 为段分配器提供底层内存。
- **[io](/zh/docs/stdlib/io)** —— 文件操作通过 `sys.file_ops` 调用。
- **[net](/zh/docs/stdlib/net)** —— TCP/UDP 使用 `sys.net_ops` 和 IO 引擎。
- **[async](/zh/docs/stdlib/async)** —— 执行器使用 IO 引擎进行就绪状态检测。
- **[intrinsics → runtime](/zh/docs/stdlib/intrinsics)** —— 底层时间、TLS、系统调用内建函数。