---
sidebar_position: 3
title: sys
description: V-LLSI kernel bootstrap — direct syscalls, I/O engine, platform abstractions.
status: partial
status_detail: "Platform syscall bindings, OS time/process/memory bridges, and V-LLSI abstractions carry partial interpreter and native coverage across Linux, macOS, and Windows; embedded and no-runtime modules are build-gated and tested separately."
---

# `core.sys` — V-LLSI kernel bootstrap

`sys` is the lowest-level OS interface used by higher-level modules
such as `io`, `net`, `async` and `mem`.

**V-LLSI** = Verum Low-Level System Interface. Its generated AOT
runtime boundaries are:

- **Linux**: direct `syscall` / `svc #0` instructions via `syscall_raw`.
- **macOS**: Apple's stable ABI via `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: bump allocator, no syscalls, stubs for async.

These are requirements for generated code, not a claim that every current
AOT path conforms. The host interpreter may use libc/system libraries,
subject to CLI portability and consistent API semantics. See the
[AOT no-libc status and host compatibility boundary](/docs/architecture/no-libc-architecture).

Most user code never imports `sys` directly. This page is for runtime
authors, driver writers, and kernel engineers.

### Choosing a `core.sys` surface {#choosing-a-sys-surface}

| Goal | Prefer | Notes |
|---|---|---|
| Portable file, process, time, or socket I/O in apps | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | Higher-level APIs built over `core.sys` with portable ergonomics |
| Portable low-level descriptors, errors, and wrapped OS ops | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | Cross-platform `FileDesc`, `OSError` / `OSErrorKind`, `IOVec`, and multiplexer abstractions |
| Platform-specific syscalls, Mach/Win32 APIs, or Linux eBPF | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | Gated by `@cfg(target_os = "...")`; inspect platform coverage below |
| Bare-metal, firmware, MMIO registers, or no-runtime targets | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Excluded from the default host bake; enabled under bare-metal/embedded profiles |

## Quick start {#quick-start}

Classify raw target OS error codes into portable `OSErrorKind` values and wrap raw file descriptors in `FileDesc`:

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

### Ring layering

| Submodule | Ring | Role |
|---|---|---|
| `core.sys` (umbrella, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Ring 1 (`platform`, cohesive)** | OS syscall, ABI, TLS, and hardware boundary (cohesive with `core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`). |
| `core.sys.interrupt` | **Ring 2 (`data`)** | `InterruptCell<T>` and `CriticalSection` wrappers built over `core.sync`. |
| `core.sys.signal` | **Ring 3 (`runtime`)** | `Signal` ADT, dispositions, `SignalFlag`, `SignalRegistration`, and async-worker signal dispatch (`core.signal` builds directly on this module). |

| Area | Files |
|---|---|
| Common types & error taxonomy | `common.vr`, `error.vr` (`OSErrorKind`) |
| C-ABI FFI integer aliases | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Raw syscall bindings | `core/intrinsics/runtime/os.vr` (canonical home; `core/sys/raw.vr` no longer exists). |
| Wrapped operations | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (each mounts raw intrinsics from `core.intrinsics.runtime.os.{...}`). |
| Native fork-safe process spawn | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| I/O abstraction & FS watching | `io_engine.vr`, `fs_watch.vr` |
| Initialization | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Signals | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Hardware control | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Byte-range file locking | `locking/mod.vr` (`LockHandle` affine RAII) |
| Crash-safe persistence | `durability.vr` (`full_fsync`, `sync_directory`) |
| Alternative runtimes | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — pure-Verum eBPF map+program loader directly over `SYS_BPF`, `SYS_PERF_EVENT_OPEN`, and `SYS_IOCTL`). Supports both x86_64 and aarch64 — architecture-specific syscall numbers live in `arch.vr` and are re-exported by `syscall.vr`; x86_64-only legacy syscalls (`open`, `stat`, `mkdir`, …) are gated behind `@cfg(target_arch="x86_64")`, with the portable `*at` variants (`openat`, `newfstatat`, `mkdirat`, …) available on both. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Platform coverage

`core.sys` is the lowest layer in the library: thin wrappers over the
operating system, gated per platform. What is available to you depends on
which platform you build for, and the gap between platforms is wide
enough to plan around.

The `core.sys` umbrella together with all Linux (`core.sys.linux.*`) and
Windows (`core.sys.windows.*`) platform modules pass source admission on
their respective target triples (`@cfg(target_os = "linux")` and
`@cfg(target_os = "windows")`); runtime behavior on target hosts is tracked
separately per module below.

:::caution{title="Coverage is specific to the module and target"}

The table below summarizes recorded module audits; it is not a fresh
cross-platform revalidation. Read each row alongside its module page and
linked audit. A passing interpreter suite does not establish native or
Windows support. In particular:

* Windows syscall bindings (`core.sys.windows.*`) and `core.io.file` /
  `core.io.fs` directory and wide-path wrappers pass `@cfg(target_os = "windows")`
  source admission, but runtime behavior on Windows hosts remains unverified
  in CI. See [file I/O](./io.md) for details.
* Several `core.sys` surfaces are reachable only through the
  interpreter; the ahead-of-time path for programmes that mount a
  standard-library submodule is a separate question this page does not
  answer.

:::

## Common types

`OSError` exposes raw platform failure data through its public `code` and
`message` fields. `OSError.from_code(code)` constructs an error from a native
code; `OSError.new(code, message)` preserves a supplied diagnostic message.
`kind()` returns an `OSErrorKind` category for the compilation target. The
category type is available from `core.sys.error` and `core.sys.common`.

Classification uses Linux errno, macOS errno or Windows WinError constants,
including Winsock errors in the Windows domain. Equal integers from different
systems need not mean the same failure. `would_block()` and `interrupted()`
use this target-specific classification. Unrecognized codes, and targets
without a declared classification table, yield `OSErrorKind.Unknown`; the
original `Int` code and message remain available. Diagnostic text does not
determine the category.

| Type | Meaning |
|------|---------|
| `OSError` | Native `code: Int` and `message: Text`, with portable classification through `kind()`. |
| `FileDesc` | Distinct type wrapping an `Int` file descriptor. |
| `IOVec` | A byte-buffer address and length for vectored I/O. |
| `PageSize` | Alias of `USize`. |
| `MemProt` | Read, write and execute permissions. Use `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` or `READ_WRITE_EXEC` on `MemProt`. |
| `MapFlags` | Sharing and placement flags. `MapFlags.PRIVATE_ANON` creates a private anonymous mapping. `MapFlags.SHARED` shares a file-backed mapping. |
| `SysMemoryOrdering` | Low-level memory ordering enum in `core.sys.common`, re-exported as `core.sys.SysMemoryOrdering` (deliberately prefixed so it does not shadow `core.sync.atomic.MemoryOrdering`). |

### Portable OS error taxonomy — `core.sys.error`

`core.sys.error` classifies raw target OS error codes (`errno` on Linux/macOS, Win32/Winsock `WinError` on Windows) into the 15-variant `OSErrorKind` enum without conflating numerical tables across platforms:

| Variant | Linux / macOS `errno` | Windows `WinError` / Winsock |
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
| `Unknown` | Any other code or undeclared target | Any other code |

### C-ABI integer aliases — `core.sys.cabi`

Every `extern` block in `core/sys/{linux,darwin,windows}` uses the width-bound C-ABI tuple newtypes from `core.sys.cabi` rather than Verum's natural 64-bit `Int`, preventing ABI mismatches at FFI boundaries:

| Verum type | Underlying type | C / POSIX type | Common uses |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | File descriptors, signal numbers, `errno`, flags |
| `CUInt` | `(UInt32)` | `unsigned int` | Unsigned counts and flags |
| `CLong` | `(Int)` | `long` (POSIX 64-bit) | `time_t`, native register-width longs |
| `CULong` | `(UInt)` | `unsigned long` (POSIX 64-bit) | `ino_t`, `nlink_t`, sizes |
| `CSize` | `(USize)` | `size_t` | Buffer lengths, allocation sizes |
| `CSSize` | `(Int)` | `ssize_t` | `read`/`write`/`recv`/`send` return counts (`-1` on error) |
| `COff` | `(Int)` | `off_t` | `lseek` and `mmap` offsets |
| `CMode` | `(UInt32)` | `mode_t` | `open`/`chmod`/`mkdir` mode bits |
| `CPid` | `(Int32)` | `pid_t` | Process and thread IDs (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | User and group IDs |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | `bind`/`connect`/`accept`/`getsockopt` address lengths |
| `CFd` | `(Int32)` | POSIX fd (`int`) | Universal raw fd alias; sentinels `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Constants

```verum
public const PAGE_SIZE: USize = 4096;        // use core.sys.page_size() for runtime OS page size
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## Cross-platform file & random helpers — `sys.common`

Platform-agnostic syscall wrappers that dispatch to `sys.linux` /
`sys.darwin` / `sys.windows` under a single signature.  These are
the shape that pure-Verum stdlib modules (`core.database.sqlite`,
`core.security.aead`, `core.io.file`) actually call.

```verum
// File I/O — all positional, do not perturb fd offset
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// File metadata
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Durability
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC on macOS, fsync on Linux (data_only_fsync calls fdatasync)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Byte-range advisory file locks (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Cryptographic randomness — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

All wrappers carry `IntrinsicHint.RequiresPermission`; capability
gating is enforced by the caller's context and compiler capability
checks. Errors are **typed `OSError`** with raw platform code plus
localised message.

`random_bytes(buf)` fills `buf` from the platform CSPRNG: direct `getrandom(2)`
syscalls retrying `EINTR` on Linux, `core.sys.darwin.libsystem.safe_getentropy`
in 256-byte chunks on macOS, and `BCryptGenRandom` on Windows.
`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` dispatches
through `@intrinsic("sys_getentropy", buf, len)` in both Tier 0 and Tier 1 AOT,
validating `0 <= len <= 256` and a non-null `buf` for `len > 0`. In Tier 1 AOT,
`verum_sys_getentropy` draws from target-triple OS entropy — Darwin `getentropy`
with `__error`, Linux direct `SYS_GETRANDOM` inline syscall loop retrying
`-EINTR`, Windows `ProcessPrng`, and `-ENOSYS` on unsupported targets — with no
zero-fill fallback and no libc outside documented OS ABIs.

## Page alignment

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## OS memory

Cross-platform direct OS allocation in `core.sys.common` (backed by `mmap` /
`VirtualAlloc`, bypassing CBGR):

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

These back the segment allocator in `mem`. Platform-specific protection and
advisory calls (`mmap`, `munmap`, `mprotect`, `madvise` on Linux/Darwin;
`VirtualAlloc`, `VirtualFree`, `VirtualProtect` on Windows) live in
`core.sys.linux.mem`, `core.sys.darwin.libsystem`, and
`core.sys.windows.kernel32`.

---

## Threads and TLS

Cross-platform thread and CPU helpers exported from `core.sys`:

```verum
public fn get_thread_id() -> UInt64          // OS-native TID (core.sys.common)
public fn num_cpus() -> Int                  // online CPU count (core.sys)
```

OS thread creation and low-level synchronization live in the target-specific modules:

| Platform module | Thread types & helpers | Synchronization types |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (alias for `LinuxThread`), `ThreadFn`, `ThreadError`, `spawn` (re-exported by `core.sys` as `spawn_thread`), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (alias for `DarwinThread`), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (unprefixed `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` aliases are re-exported by `core.sys.windows`) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (thread-local storage)

Per-platform TLS bootstrap modules (`core.sys.linux.tls`, `core.sys.darwin.tls`,
`core.sys.windows.tls`) manage the per-thread control block (`ThreadControlBlock`
/ `DarwinThreadControlBlock` / `WindowsThreadControlBlock`) via `init_main_thread_tls`, `create_thread_tls`,
`cleanup_thread_tls`, `get_current_tcb`, `get_tid_fast`, and
`check_stack_guard`, plus per-thread context slot operations (`ctx_get`,
`ctx_set`, `ctx_clear`, `ctx_push`, `ctx_pop`). On Linux, `core.sys.linux.tls`
reads and writes TCB fields via the low-level runtime TLS intrinsics
(`tls_read_ptr`, `tls_write_ptr`, `tls_read_i32`, `tls_write_i32`,
`tls_read_usize`, `tls_write_usize`).

---

## Context system (V-LLSI storage)

The dynamic `using` / `provide` system stores its bindings in per-thread TLS
context slots (`MAX_CONTEXT_SLOTS = 256`, `CONTEXT_STACK_DEPTH = 8`), backed by
the VBC/AOT slot and frame intrinsics (`ctx_slot_get_pointer`,
`ctx_slot_set_pointer`, `ctx_slot_clear`, `context_frame_push`,
`context_frame_pop`).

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

User code interacts with this via `provide` / `using` — see
[Language → context system](/docs/language/context-system).

### `core.sys.context_ops` — raw V-LLSI TLS + DI surface

The thin wrappers in `core.sys.context_ops` sit one layer below the
typed `ctx_*` API above. They take a raw `Int`-keyed slot or type_id
and pass it straight through to the underlying interpreter / AOT
intrinsic. Use this surface only from runtime-implementation code;
user code should reach for the typed `ctx_*` family instead.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // V-LLSI per-thread arena ceiling

public fn tls_get(slot: Int) -> Int                    // read TLS slot
public fn tls_set(slot: Int, value: Int)               // write TLS slot

public fn context_provide(type_id: Int, value: Int)    // push DI value
public fn context_get(type_id: Int) -> Int             // most-recent provide for type_id
public fn context_end(type_id: Int)                    // pop the most-recent provide

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // pop top (Tier-1 invokes callback)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // truncate stack to depth
```

#### Tier-0 vs Tier-1 contract

| Operation | Tier 0 (interpreter) | Tier 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | round-trip via `state.context_stack` | round-trip via per-thread TCB |
| `context_provide` / `context_get` / `context_end` | round-trip via `state.context_stack` | round-trip via per-thread TCB |
| `defer_register` / `defer_run_to` / `defer_depth` | maintains `(fn_id, arg)` stack — depth tracking accurate | maintains stack + cleanup-callback dispatch |
| `defer_execute` (callback invocation) | **not invoked** — interpreter cannot synthesise indirect `fn(Int) -> Int` dispatch | invoked via call-frame machinery |

Under Tier 0, the V-LLSI TLS, context, and defer-stack tracking intrinsics
route through the interpreter context stack; `defer_execute` callback dispatch
executes natively in Tier 1 AOT. See `core-tests/sys/context_ops/` for the
conformance suite.

---

## Value types — `sys.io_engine`

Refinement-typed value types used by the I/O engine protocol below.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // always non-negative
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### `EngineDuration` constructors and accessors

| Constructor | Returns |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 years) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (1 year cap) |

| Accessor | Returns |
|---|---|
| `d.as_nanos()` | `d.0` (identity) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | caps at `EngineDuration.MAX` |
| `d.saturating_sub(other)` | floors at `EngineDuration.ZERO` |
| `d.to_timespec()` | POSIX `timespec` projection |

### `Fd` predicates

| Method | Semantics |
|---|---|
| `Fd.INVALID` | sentinel `Fd(-1)` |
| `f.as_raw()` | `Int32` accessor |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (panics on invalid) |

### Standard descriptors

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## I/O engine

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // default impl over `wait`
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

// Payload fields on CompletionOp variants are scoped `public(in core.sys)`.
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
    | Close { fd: Fd }              // Fd, not ValidFd — may be closed already
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // the caller's own token, echoed back
    result: Int32,                  // negative = errno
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
type ErrnoCode is Int32 { > 0 };    // refined: an errno is never <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Use `submit_one(op, user_data)` to transfer one operation to a driver.
For a batch, `submit(ops)` borrows a mutable slice of operations and their
completion tags. `OpBatch.submit_to` needs a mutable batch. Its `as_slice()`
method gives read-only access for inspection.

The driver processes the batch in order. A successful count identifies
the accepted prefix. If the first operation fails, the driver returns an
error. Keep each accepted buffer alive until its operation completes or
cancellation is confirmed. Keep writable buffers exclusive for that entire
interval. The mutable borrow at submission alone does not enforce the
lifetime of an outstanding operation.

`op_timeout(ts)` takes its two-field `TimeSpec` by value.

On Darwin, two no-ops can carry the same 64-bit tag. Each produces a separate zero-byte completion, and `user_data()` returns the original tag. The same wait can collect an immediate result and a kernel timer event. Generic Darwin read and write completion still uses readiness notifications. Use the descriptor read and write APIs when you need transferred bytes.

`create_io_engine` takes a queue depth and returns `some E: IOEngine`.

Platform picks:

- **Linux**: `IoUringDriver` (fallback: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` and `op_write(fd, buffer, offset)` preserve the
signed byte offset. Pass `-1` to advance from the current file position, `0`
to start at the beginning, or a positive offset for positional I/O. Both
constructors reject offsets below `-1`.

On macOS, `KqueueDriver.add_read_oneshot(fd, token)` registers one readiness
notification. `add_timer(id, milliseconds, token, oneshot)` registers a timer.
`poll(0)` returns immediately, a positive timeout is measured in milliseconds,
and a negative timeout waits indefinitely. Read `get_event(i)` for indices
below the returned count. The completion carries the original 64-bit token.
`close()` releases the descriptor and dropping a live driver also closes it.
A readable descriptor still needs a read to transfer its bytes.

`create_io_engine` converts backend initialization failures to `EngineIoError`.
Use `EngineIoError.from_os(error)` for an `OSError`, or
`EngineIoError.from_os_code(code)` for a native `Int` code from the compilation
target. Neither conversion narrows the code to `Int32`.

Known categories remain structured; errors without a portable category retain
their OS code and diagnostic message in `Other`. Linux tries epoll when
io_uring initialization fails and returns the epoll error if that fallback
also fails. The factory does not retain both failures.

These converters interpret errno or WinError codes, not NTSTATUS values.
The Windows IOCP completion path still needs correct NTSTATUS translation
and full-width completion byte counts; portable error-classification support
does not establish correctness of that completion backend.

---

## Filesystem watcher — `sys.fs_watch`

Native, event-driven filesystem monitoring on top of the per-platform
kernel facility:

| Platform | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (`inotify_init1` + `inotify_add_watch` direct syscalls) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

Sub-millisecond latency, kernel-driven; no polling overhead.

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
    /// Open a fresh watcher. `Err` where the native backend is
    /// unavailable or could not be initialised.
    public fn new() -> Result<FsWatcher, Text>;

    /// Add a path to the watch set. The same path may be added more
    /// than once; events fire once per registration.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Remove a previously-added watch. Removing a path that was never
    /// added is `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Wait for the next event(s). An EMPTY LIST means the timeout
    /// elapsed, not an error. Timeout in milliseconds; `-1` blocks
    /// forever.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

There is no `.watch()`, no `.recv()` and no `.recv_with_timeout()` — the
watch set is managed with `add`/`remove` and events are drained by
`wait`, which returns a LIST because one kernel wake-up can carry
several. A bounded wait is `wait(ms)`; a blocking one is `wait(-1)`.

:::caution{title="Tier 0 interpreter limitation"}
`FsWatcher.new()` panics under the interpreter before any filesystem
activity is involved:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

The types are fine — `FsEventKind` and `FsEvent` construct, match and
round-trip — and so is the rest of the `sys` layer around it, which is
what makes the failure easy to miss: reading and writing files through
`io.file` works in the same programme. The signature above is what
`core/` declares, and it is what an AOT build compiles against; live
interpreter execution of `FsWatcher.new()` is unsupported.
:::

---

## Byte-range file locks — `sys.locking` {#byte-range-file-locks-sys-locking}

High-level, typed wrapper around the per-platform `fcntl` (`F_OFD_SETLK` on
Linux, `F_SETLK` on Darwin) and `LockFileEx` (Windows) primitives in
`sys.common`. The user-facing surface expresses the lifecycle through an
affine `LockHandle` that consumes its receiver on `unlock`, preventing lock
leaks on the underlying file descriptor.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = "from start to EOF"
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

The 5-state SQLite locking protocol (SHARED / RESERVED / PENDING /
EXCLUSIVE) is built on top of these primitives in
`core.database.sqlite.native.l0_vfs.locking`. Advisory-only on
POSIX; mandatory on Windows; NFS is not supported (`try_lock` returns
`LockError.IoFailure` on unsupported filesystems).

---

## Crash-safe persistence — `sys.durability` {#crash-safe-persistence-sys-durability}

Intent-named re-export surface over the durability primitives in
`sys.common`. Callers prefer `mount core.sys.durability.{full_fsync,
sync_directory}` over reaching into the catch-all common namespace,
so the intent is visible at the import site.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Per-platform backends:

| Platform | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | `fsync(fd)` direct syscall | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (flushes the disk write cache, stronger than ordinary `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | no-op (NTFS journals directory updates synchronously) |

Used by [`core.database`](/docs/stdlib/database) between WAL frame flush and
checkpoint, and by [`core.io`](/docs/stdlib/io) for atomic write-and-rename
persistence.

---

## Initialization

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

// `SysInitPanicInfo`, and it carries the location as three plain
// fields rather than a `SourceLocation`. There is no thread id.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` takes no parameters and initializes TLS, the context system,
the CBGR allocator, and the panic handler in sequence (`verum_shutdown()`
tears them down in reverse order). The error arms name the subsystem that
failed to come up, each with a `reason`. The function `panic_impl` never
returns.

The unsafe function `core.sys.init.set_panic_handler` takes one callback.
The callback receives `&SysInitPanicInfo`, returns `()` and must never panic.
The compiler checks that the callback runs synchronously and that dropping
every captured value can complete without suspending.

A wrapper that accepts an arbitrary `fn(&SysInitPanicInfo)` loses the
guarantee about captured values. Forwarding that parameter to
`set_panic_handler` fails even inside an `unsafe` block. Pass a named
synchronous function directly or register a closure where the compiler
can check its captures.

---

## Time operations — `sys.time_ops`

`core.sys.time_ops` is the syscall-level layer that
[`core.time`](/docs/stdlib/time) sits on top of. Two record types and a
small free-function surface route into three `@intrinsic`-decorated raw
functions (`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`,
`__time_now_ms_raw`) whose runtime is implemented in
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`
(interpreter / Tier 0) and `crates/verum_codegen/src/llvm/platform_ir.rs`
(AOT / Tier 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant`

| Method | Returns | Semantics |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Monotonic clock read — non-negative, non-decreasing across sequential calls. POSIX `clock_gettime(CLOCK_MONOTONIC)` / equivalent. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, expressed as Duration. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration`

| Constructor | Returns |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| Accessor | Returns |
|---|---|
| `d.as_nanos()` | `d.nanos` (identity) |
| `d.as_micros()` | `d.nanos / 1_000` (integer truncation toward zero) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

The accessor chain forms a refinement: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Free functions

```verum
public fn sleep(d: SysTimeOpsDuration)   // sleep for d.nanos
public fn sleep_ms(ms: Int)              // sleep for ms milliseconds
public fn sleep_secs(s: Int)             // sleep for s seconds
public fn wall_clock_ms() -> Int         // milliseconds since Unix epoch (wall clock)
```

### Conformance & known limitations {#conformance-open-defects}

See [the module-status table below](#module-status) for per-module coverage.
Both the arithmetic API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) and
the clock API (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) pass
under the interpreter and AOT.

---

## File operations — `sys.file_ops`

Thin Verum-side shim over the canonical POSIX file syscalls. The
`OpenMode` newtype packs the canonical `O_*` flag bit-patterns so
callers don't have to import platform-specific constants directly.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None on ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true on success
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false on missing
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // -1 sentinel
```

The error contract is intentionally lossy at this layer — the caller
gets a `Maybe` or `Bool` and is expected to consult `errno` separately
if structured error propagation is required. `core.io.fs` is the
higher-level shape that funnels through `Result<T, OSError>`.

---

## Process operations — `sys.process_ops`

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" when stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` and `arg_count()` expose the same invocation as `core.base.env`.
Use `core.base.env.arg(i)` for optional indexed access. Use
`arg_unchecked(i)` when the caller has established `0 <= i < arg_count()`.
An out-of-range index stops execution.

The low-level `init_process_args(argc, argv)` entry in
`core.sys.common` and its `core.base.env` forwarding API is unsafe.
It accepts the OS-owned `*const *const Byte` argument table, not a managed
reference. The caller must initialize it once before starting other threads
and keep the table and its NUL-terminated strings alive for the process
lifetime. The raw argument and environment getters preserve that ownership
contract; they do not extend the lifetime of a local buffer. On macOS,
`core.sys.darwin.libsystem.process_environment()` reads the process environment
table; callers must synchronize access with changes to that environment.

---

## Native fork-safe process spawn — `core.sys.process_native`

Direct-syscall `pipe` + `fork` + `dup2`/`dup3` + `execve` implementation
for Linux and macOS (zero libc, zero C shims), backing `core.io.process`
and `core.shell`. To remain strictly async-signal-safe after `fork()`, the
parent pre-materialises a contiguous NUL-terminated `argv` byte blob and
pointer table before forking; the child never allocates, acquires locks, or
touches runtime TLS, exiting directly with `_exit(127)` / `exit_group(127)`
if `dup` or `execve` fails.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // -1 if not piped
    public stdout_fd: Int,   // -1 if not piped
    public stderr_fd: Int,   // -1 if not piped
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

`native_fd_write_all` and `native_fd_read_chunk` operate in 4096-byte stack
buffers and retry `EINTR` internally. On Windows, all four functions return
`Result.Err(...)` directing callers to `core.io.process`.

---

## Signal primitives — `core.sys.signal`

`core.sys.signal` (Ring 3) owns the cross-platform `Signal` ADT (18 POSIX
variants with pure `to_raw`, `from_raw`, `name`, and `is_catchable` methods), raw
disposition control (`ignore_signal`, `reset_signal`, `raise_signal`), the
atomic `SignalFlag`, non-capturing automatic process callbacks (`on_signal`),
scoped capturing registrations (`affine SignalRegistration`), and the
6-variant `SignalError` taxonomy. Platform kernel watches live in
`core.sys.linux.signal_watch.SignalWatch` and
`core.sys.darwin.signal_watch.SignalWatch`.

See **[`core.signal`](/docs/stdlib/signal)** for the complete signal-number
table, three-layer architecture (`core.sys.signal` → `core.signal` →
`core.shell.signal`), and async usage examples.

---

## Raw TCP / UDP — `sys.net_ops`

FFI-only fallback socket types. The user-facing rich API lives in
[`core.net.tcp` / `core.net.udp`](/docs/stdlib/net) — `RawTcpStream`,
`RawTcpListener`, `RawUdpSocket` here are the raw shapes user code
should NOT reach for unless explicitly working around the IoEngine
async boundary (e.g. in low-level test harnesses).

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

The `Raw*` name prefix is mandatory — before the rename, the bare
`TcpStream` / `TcpListener` / `UdpSocket` names silently shadowed
the rich `core.net.*` API and broke `addr.port()` method lookup.

---

## Module status

Each `core.sys.*` module carries an explicit conformance status so you
can see which parts of the surface are conformance-tested and which remain partial. The
status is the truth-table over the module's API surface as exercised
by `core-tests/sys/<module>/` under both `verum test --interp` (Tier 0
VBC interpreter) and `verum test --aot` (Tier 1 LLVM AOT).

| Status | Meaning |
|---|---|
| **complete** | Everything **stable** requires, plus the coverage bar the conformance inventory sets for its top mark: algebraic laws pinned by property tests, cross-stdlib integration verified, and the module's audit findings landed or routed. A **stable** module graduates to **complete** when those land — the two are not synonyms. |
| **stable** | Every public method conformance-tested. Algebraic laws pinned by exhaustive or large-domain property tests. Cross-stdlib integration verified. Interpreter and AOT agree on every test. Safe to depend on in production. |
| **partial** | Subset of the public API is conformance-tested. The rest is exercised in `regression_test.vr` via `@ignore`d (or workaround-style) tests pinning the specific defects that block coverage. The non-ignored API surface is safe; everything else is documented per-module under "Open defects". |
| **regression-only** | Module is gated by upstream stdlib / language-level defects. Public-API tests remain disabled; only `@ignore`d regressions lock the defect shapes. Do not use in production. |
| **undocumented** | Documentation in this reference is authoritative, and the module is not routed through the `core-tests/` conformance suite. The current page is a best-effort snapshot of the source; it may drift from runtime behaviour. |
| **unverified** | The conformance suite has not been run against this module, so nothing on its row is a measurement. Distinct from **undocumented**: the module IS routed into `core-tests/`, but no result has been recorded since the liveness check that began demanding one. |

| Module | Status | Conformance suite |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — the type-level surface is covered: `PAGE_SIZE`, the page-alignment helpers, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` and the `ACCESS_*` / `SEEK_*` / `F_*LCK` constant families, plus the context-slot limits.  |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — `OSErrorKind` 15-variant portable taxonomy covered directly under the interpreter; per-target code classification (`native_error_kind`, `native_error_message`) exercised transitively via `core-tests/sys/common`. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — unit, property, and regression suites cover every C ABI alias (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) round-tripping through tuple-newtype construction and the `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR` sentinels. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — unit, property, integration, and regression suites cover single-bit, mask, field-mask, and extract-insert round-trips, including cross-module free-function calls. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — `BarrierKind` variants and dispatch, `compiler_barrier`/`dmb`, `MemoryFlags` bitfield laws, and `MemoryRegion.end`/`.contains` pass under `--interp`. `MemoryFlags` constants and `MmioRegister<T, MODE>` / `VerifiedRegister` hardware-mapped paths remain partial. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` supports nonblocking state updates, exclusive borrows and detection of a failed update. Hosted `CriticalSection` leaves the hardware interrupt mask under OS control. [Interrupt conformance suite](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — both the arithmetic API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) and the clock API (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) pass under `--interp` and `--aot`. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — `OpenMode` bit-patterns (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), canonical `core.intrinsics.runtime.os.{__file_*_raw}` bindings, and missing-path error sentinels are covered; live temp-dir read/write integration remains partial. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — `Raw*` canonical names (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, avoiding `core.net.*` shadowing), fd round-trip, and `connect` returning `None` on unroutable ports are covered. Live socket round-trips remain deferred pending a fixture pair. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0`, `SysChild` invalid-fd short-circuit, and `args`/`arg_count` coherence are covered; live `spawn`/`run` integration remains partial. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — Unit, property, integration and regression suites. SpawnResult record construction + every-field projection identity across 8 capture configurations (2^3 Bool triples); -1 fd sentinel disjointness from valid fds; fork(2) pid trichotomy via custom ForkOutcome ADT; SpawnResult × List<SpawnResult> fleet iteration + Result<SpawnResult, Text> error funnel + 4-variant CaptureMode dispatch + Maybe<SpawnResult> lift. Live syscall surface (native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk) + Windows path deferred. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, `tls_set`/`tls_get` persistence across wrapper returns, the `context_provide`/`context_get`/`context_end` DI triple, and `defer_depth` tracking pass under `--interp`; `defer_execute` callback invocation remains Tier-1 AOT only. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — the macOS interpreter delivers real signals to process callbacks and scoped registrations. The native macOS executable also supports ignored and default dispositions. [Signal handling](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — FsEventKind 5-variant (Created/Modified/Deleted/Renamed/AttribChanged) + Clone impl + FsEvent record round-trip pinned. Integration suite adds exhaustive 5-variant dispatch + `is_content_mutation` predicate (Created/Modified/Deleted vs Renamed/AttribChanged) + `events.iter().filter(content_mutation).count()` reduction over List<FsEvent> + variant pattern round-trip identity. FsWatcher.new() / add / remove / wait are NOT covered, and the reason is not a missing fixture: `FsWatcher.new()` panics under the interpreter with an unresolved cross-module stub before any filesystem activity is reached. See the caution box above. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — EngineDuration ring algebra (from/as scaling, saturating add/sub, identity laws) + Fd partition (valid ↔ raw >= 0) + Fd.INVALID = -1 + TimeSpec record pinned end-to-end. Integration suite adds saturating_add at MAX clamp + EngineDuration ↔ TimeSpec round-trip across compound sub-second values + Fd × Maybe open(2) funnel + EngineDuration max-via-fold pattern over List + TimeSpec lift through Maybe pattern-match. IOEngine protocol round-trip + CompletionOp 16-variant + Port/BoundPort refinement validation + RawSocketAddr V4/V6 deferred. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — InitError 6-variant (TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized) + Eq laws (reflexivity / symmetry / payload-aware) + .message contents pinned. `verum_init` / `verum_shutdown` / `panic_impl` deferred (bootstrap-time + termination-time; out of scope for in-process tests). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — Intent-named re-exports (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) resolve via the `public mount core.sys.common.X` chain. Error-funnel (`Result<(), OSError>` on invalid fd) pinned across full_fsync + data_only_fsync with the invalid-fd sweep. Happy-path round-trip + pread/pwrite/sync_directory CBGR-byte-slice deferred. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — `FileLockKind`, `LockRegion` and `LockError` data contracts are covered. Region laws include reflexivity, symmetry, disjointness, adjacency, single-byte overlap and the `-1` EOF sentinel. Live `try_lock`/`unlock` round-trips require an fd fixture. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — canonical BSD errno values (`EAGAIN=35`, `EWOULDBLOCK` aliased, `ENOENT=2` universal), classifier predicates with disjointness, and total-over-`Int` checks. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — POSIX/BSD constants (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), `PROT_*` power-of-two algebra, `SEEK` partition, Darwin-specific flags (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`), and `safe_getentropy` via `@intrinsic("sys_getentropy", buf, len)`. Remaining live FFI wrappers are partial. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), `VM_PROT_*` 3-bit power-of-two (`DEFAULT=READ\|WRITE=3`, `ALL=7`), and `KernReturn(Int32)` width checks. Live Mach FFI deferred. |
| **`darwin/thread`** | **partial** | On native macOS, `DarwinThread.spawn` runs a synchronous callback on a new pthread with its own TLS. The caller must keep the opaque argument valid while the worker uses it. `join()` returns the worker’s result, and a second join returns `DarwinThreadError.AlreadyJoined`. A callback with captures returns `DarwinThreadError.CapturedCallback` before thread creation. The interpreter reports that isolated pthread execution is unsupported. [Conformance suite](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — `CLOCK_*_ID` constants (`MONOTONIC=6`, distinct from Linux's `1`), pairwise distinctness, and kernel-range bounds. Live clock readers deferred. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — Each pthread owns a control block preceded by one protected native page. `guard_page_size()` returns the page size reported by libSystem. Creation and lookup expose raw pointers valid on the calling thread until cleanup or thread exit. `get_tid_fast()` reads the cached kernel thread ID from that mapping. It returns `None` before initialization and after cleanup. Context slot zeroes represent empty bindings. The conformance suite covers the page size, slot and depth limits, and the eight variants of `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — `DarwinIoDriverError` and `DarwinIoOpKind` variants, `from_errno`, `is_retryable`, and `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. Readiness is checked with a real pipe, one-shot timers and a rejected registration. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — umbrella path equivalence across `libsystem`, `mach`, `errno`, `tls`, `io`, `thread`, and `time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (distinct from Darwin's `35`), `EWOULDBLOCK≡EAGAIN`, low-POSIX `1..=30` sequence distinctness, and predicate disjointness. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), Linux-specific `MAP_*` (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`), and pairwise distinctness. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — Linux clock IDs (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) and pairwise distinctness. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — `AT_*` auxiliary vector constants (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) and consecutive UID/EUID/GID/EGID IDs. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — `CLONE_*` flags (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17`, and pairwise power-of-two disjointness. Live `clone(2)` deferred. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — `arch_prctl` ops (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC`, and `MAX_CONTEXT_SLOTS=256`. Live TCB deferred. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — `io_uring` `SETUP` / `ENTER` / `REGISTER` constants and bit flags. Live `io_uring` ring deferred. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — architecture-invariant ABI constants (`TIOCGWINSZ`, `fcntl` ops, `FD_CLOEXEC`, `O_NONBLOCK`, wait flags, futex ops). `SYS_*` numbers and raw `syscall6` deferred. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — aarch64 `SYS_*` numbers (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, consecutive read/write block, `SYS_FSYNC+1=SYS_FDATASYNC`). x86_64 values gated. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — `PROT_*`/`MAP_*` disjointness, `MAP_ANON≡MAP_ANONYMOUS`, `errno` classification, `CLOCK_*` distinctness, and cross-platform divergence checks. AOT validation requires a Linux target (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — `BpfError` 8-variant ADT (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), `Display`, `Eq` laws, aggregation funnels, and errno-aware error-class dispatch. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — Pure-Verum `SYS_BPF` map loader; `MapType` discriminant injectivity and wire tags, `MapConfig` boundaries, descriptor fields and result/value-buffer shapes are covered. Live `bpf(2)` syscall CRUD requires a Linux host with BPF permissions. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — Pure-Verum `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` program loader and attacher (x86_64 & aarch64 UAPI `<linux/bpf.h>`, zero libc, zero C shims); `ProgramType` and `AttachType` discriminants, bytecode and descriptor round-trips, distinct link/program fds, license fields and verifier/error result shapes are covered. Live loading and attachment require a Linux host. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — umbrella re-export data contracts and pure-Verum XDP/TC/socket-filter/tracepoint/kprobe/cgroup program, map, and link assembly are covered. Live `load_program`, attachment and map operations require a Linux host. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — `NTSTATUS` constants spanning all four severity domains, severity-bit dispatch (`is_success` / `is_information` / `is_warning` / `is_error`), bit-field accessors (`code` / `facility` / `status_code`), `to_win32_error`, `name()`, and retry/not-found/access-denied classifiers. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — Win32 constants (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, standard handles, `TLS_OUT_OF_INDEXES`) and bitmask disjointness. FFI bindings (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) deferred to Windows runner. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — `Handle` newtype, `OBJ_*` object-attribute flags, standard and `FILE_*` access-mask constants, and `NtCreateFile` disposition codes. `Nt*` FFI bindings deferred to Windows runner. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, stack/guard-page constants, and `WindowsTlsError` 8-variant ADT with `Display`. TCB allocation and `TlsAlloc` deferred to Windows runner. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — time scale constants, `WINDOWS_EPOCH_OFFSET`, and `WindowsDuration` arithmetic and conversions. `WindowsInstant` (`QueryPerformanceCounter`), `sleep`, and `system_time` deferred to Windows runner. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, `Once` state constants, and `WindowsThreadError` 11-variant ADT with `message()`. Live thread/sync primitives deferred to Windows runner. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — Windows socket constants (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) and `WindowsSockaddrIn` / `WindowsSockaddrIn6` layouts. `ws2_32.dll` FFI bindings deferred to Windows runner. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, timeout constants, and `WindowsIoToken` round-trips. `IocpDriver` and async I/O operations deferred to Windows runner. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Umbrella reachability and value preservation across the Windows submodules — every documented re-export (NtStatus + STATUS_* / kernel32 Handle constants + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / TLS constants / time scale ladder / winsock POSIX-compat divergence catalogue) resolves at compile time and produces the expected value at runtime. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — Unit, property, integration and regression suites. `BumpAllocator` bump arithmetic (alignment rounding, sequential allocs, OOM sentinel returns 0, reset semantics) + `used() + remaining() == capacity()` invariant + remaining monotone-decreasing + alignment-relative-to-buffer-base contract + OOM-does-NOT-advance-offset defect-class pin. `RingBuffer` empty/full/len invariants over positive + zero capacities. `PanicAction` 3-variant exhaustive dispatch. Integration: `Maybe<Int>` OOM funnel + bootloader struct-table pattern + two-independent-allocators coexistence + `List<Int>` pointer-collection ascending-order. Volatile MMIO push/pop and `@cfg(runtime="embedded")` gated paths (`set_panic_action` / `embedded_panic` / `Custom` handler) are covered by the language-level embedded conformance suite. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — Unit, property, integration and regression suites. block_on identity over Int/Text/Bool/Int.max/Int.min boundaries; spawn_sync inline-execution identity over 3 function shapes; SyncChannel<T> two-state lifecycle (Empty → Full(T) → Empty) + send-on-Full preserves existing (defect-class pin) + recv-on-Empty is None + N-cycle alternation returns to Empty; NoOpMutex<T> payload-identity sweep over Int domain + lock/unlock preserves value. Integration: SyncChannel producer/consumer pipeline draining List<Int> into accumulator + collecting received back into List + 8-cycle retransmit pattern; NoOpMutex<IntPair> custom-record payload. `@cfg(runtime="none")` build-mode gate verification and compile-time `select`/channel rejection remain tracked separately. |
| `mod.vr` (umbrella)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — Umbrella re-export path equivalence and constant invariants across `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS`, and re-exported types (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`). Platform-conditional re-exports (`linux`/`darwin`/`windows`) and `@cfg(runtime=*)` mounts require target-specific validation. |

---

## Bitfields and MMIO

### `core.sys.bitfield` — bit-manipulation primitives

> **Status: partial**.
>
> The 8 free functions plus `field_mask` and `USIZE_BITS` are defined in
> `core/sys/bitfield.vr` and re-exported through `core/sys/mod.vr` (`bitfield.{...}`).
> The implementation is `pure`, `@inline(always)`, and branchless except at the
> documented `width == 0` and `width >= USIZE_BITS` boundaries — under
> monomorphisation each call lowers to one or two CPU instructions and folds
> when arguments are compile-time constants.
>
> Under `--interp`, unit, property, integration, and regression suites cover
> cross-module free-function calls and bitfield round-trips. Under strict AOT,
> umbrella bitfield re-exports (such as `mount core.sys.{extract_bits}`) and
> bitwise-NOT (`!mask`) on `USize` values compile cleanly; broader AOT suite
> parity remains tracked separately.

#### Canonical API surface

All operations work over `USize` — the platform-native bitfield word
that pairs with the `BitfieldElement` protocol's
`to_bits / from_bits` lingua franca. On any 64-bit target the LLVM
lowering is bit-identical to `UInt64`; on 32-bit embedded targets
`USize` narrows to 32 bits and the operations follow.

```verum
mount core.sys.bitfield;

// --- Bit-width constant ----------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Single-bit operations -------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Mask operations -------------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Field operations ------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Boundary table

Let `N = USIZE_BITS`. Every field operation lifts the boundary cases
out of the hot path so the call is total over `0..=N` regardless of
host-instruction-set quirks.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (no field, no change) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (full) | `value` (full read-through) | `bits` (full overwrite) | `!0` (all ones) |

The `width >= USIZE_BITS` lift exists because LLVM defines `shl ?, N`
as poison when `N >= bit_width`; on x86_64 the silicon further masks
the shift count to `N-1`, producing `1 << 0 = 1` instead of "all
ones". Without the lift the hot-path expression would yield UB at the
boundary; with it, every call is defined.

#### Algebraic laws

Every operation carries an algebraic contract:

| Operation | Law |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempotent**: applying twice with the same mask/index is the same as applying once. |
| `toggle_bit` | **Self-inverse**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Round-trip**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` for any `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Disjoint-union**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` when `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Adjacent-field independence**: leaves every bit outside `[o, o + w)` unchanged. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` for every `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (single-bit form is the mask form specialised to a unit mask). Same for `clear_bit` ↔ `clear_bits`. |

#### Caller contracts (NOT runtime-enforced)

```
n < USIZE_BITS                  for *_bit operations
offset + width <= USIZE_BITS    for *_bits / extract / insert
width <= USIZE_BITS             for field_mask / extract / insert
```

Violating these silently yields the LLVM-poison value of the
underlying shift; downstream computations remain defined-but-garbage.
Bitfield-codegen call sites prove these invariants from the
surrounding `@bits(N)` annotations, so the runtime checks would be
pure overhead.

#### Example — packed sensor sample

```verum
mount core.sys.bitfield;

// 16-bit packed sample: 4-bit channel | 12-bit value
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

#### `BitfieldElement` and `Bitfield` protocols

The protocols underlie compiler-generated `@bitfield` types (see
`@bitfield` attribute below):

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

The compiler auto-derives `Bitfield` for any type annotated with
`@bitfield`. Bitfield fields have one absolute restriction: their
address cannot be taken (`&field` is forbidden). Total bits must
align to byte boundaries (or use explicit `@padding`).

#### `@bitfield` attribute and derived types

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

Compile-time verification helpers (used by `@bitfield` lowering):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Known limitations {#open-defects}

Two language-level limitations affect callers importing constants or
bare variants across modules:

| Area | Limitation | Workaround |
|---|---|---|
| Selective `public const` mounts | `mount X.{public_const}` does not register the constant name for code generation, reporting an undefined variable. | Use module-qualified access (`mount X; X.CONST`). |
| Bare variant return expressions under AOT | AOT compilation can report `undefined variable: <VariantName>` for an unqualified variant in a return expression. | Qualify the variant with its type name (for example, `Resolution.RsSeconds`). |

### MMIO — memory-mapped I/O

```verum
// The mode says what the hardware permits, not how the access is
// ordered — every MMIO access is volatile by construction.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, parameterised by the mode rather than storing it,
// and built from an address at compile time.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// From core.intrinsics.lowlevel.mmio, re-exported here.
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

Use `volatile_load_acquire` when later memory operations must follow the
register read. Use `volatile_store_release` when earlier operations must
precede the register write. `core.sys.mmio` also exports `BarrierKind`
for calls to `barrier`. The current host implementation of `barrier`
has an empty body.

### Interrupts

`core.sys.interrupt.InterruptCell<T>` stores one value. A synchronous callback passed to `try_with` takes ownership of that value and returns `(replacement, result)`. The cell installs the replacement and returns `Result.Ok(result)`. The result can borrow a value supplied independently by the caller.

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

A recursive call or another caller trying to update the same cell receives `Result.Err(InterruptCellError.Busy)` immediately. If the callback unwinds, the guard releases the cell and subsequent access returns `InterruptCellError.Poisoned`. A caller with exclusive access to the cell can use `get_mut()` to obtain `Result<&mut T, InterruptCellError>`. `InterruptCellError` implements `Display`, `Debug`, `PartialEq`, and `Eq`.

`with_disabled` applies the same update inside a `CriticalSection`. Its guard saves and restores the local interrupt mask on targets that implement hardware interrupt masking. In a hosted process, the operating system controls that mask and the cell's lock serializes updates.

---

## Permission gating {#permission-gating-12-p3-2}

Every raw-syscall intrinsic (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) is registered with the
`IntrinsicHint.RequiresPermission` marker. Codegen consults
the marker to insert a
`__permission_check(scope, target) -> Result<(), PermissionDenied>`
gate before the intrinsic body so deny-listed contexts
(sandboxed scripts, capability-attenuated subroutines) get a
typed refusal instead of silent OS-resource access.

The marker is enforced at the intrinsic-registry level by two
pin checks:

- Every `Syscall`-category intrinsic carries the hint; new ones
  added without it fail loudly at registry-build time.
- `Time`, `Platform`, and `Logging` intrinsics that happen to carry
  `IoEffect` MUST NOT carry `RequiresPermission`. Gating those
  would force every `print()` and `monotonic_nanos()` through
  the permission router for no security benefit (no caller-
  controlled resource targets).

Codegen-side permission-check insertion (with per-(scope, target)
caching) is inactive in lowering.

## Platform-specific modules

### Linux (`@cfg(target_os = "linux")`)

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Direct six-argument syscall (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Common syscall wrappers
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Processes
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Synchronisation & time (canonical futex API in core.sys.linux.thread)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// I/O drivers (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Sync primitives (core.sys.linux.thread — futex-based)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Pure-Verum Linux eBPF loader (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`) implements
Linux eBPF program loading, map CRUD, and attachment directly in pure Verum
over raw `SYS_BPF`, `SYS_PERF_EVENT_OPEN`, and `SYS_IOCTL` syscalls matching
the x86_64 and aarch64 `<linux/bpf.h>` UAPI — with zero libc and zero C/C++ shims.

| Submodule | Types | Functions |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`)

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// libSystem.B.dylib FFI and OS entropy wrapper
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Mach VM primitives
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`)

The Windows standard streams resolve `FileDesc.STDIN`, `FileDesc.STDOUT`, and `FileDesc.STDERR` with `GetStdHandle`. Other file descriptors carry their existing Win32 handles. Synchronous reads and writes pass a byte buffer to `ReadFile` or `WriteFile` and report the byte count that Windows supplies. A read that encounters end of file or a broken pipe returns zero bytes.

`core.sys.windows.kernel32` imports `GetStdHandle`, `GetLastError`, `ReadFile`, and `WriteFile` from `kernel32.dll` with the system calling convention. It also declares file and virtual-memory APIs such as `CreateFileW`, `VirtualAlloc`, and `VirtualFree`. Native file APIs such as `NtCreateFile` are declared in `core.sys.windows.ntdll`. The Windows I/O completion port driver is available as `core.sys.windows.IocpDriver`.

Winsock2 networking (`core.sys.windows.winsock2`, backed by `ws2_32.dll`) is re-exported from `core.sys.windows`. While connection, addressing, and datagram helpers use POSIX-compatible aliases (`socket`, `connect`, `bind`, `listen`, `accept`, `accept4`, `send`, `recv`, `sendto`, `recvfrom`, `shutdown`, `getsockname`, `getpeername`), socket I/O and teardown are exposed solely under their explicit `winsock_read`, `winsock_write`, and `winsock_close` names — `core.sys.windows` intentionally omits bare `read`, `write`, and `close` aliases to avoid shadowing file/handle operations across modules.

---

## Alternative runtimes

### Embedded (`@cfg(runtime = "embedded")`)

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Bump allocator over a caller-provided static buffer (no heap)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // 0 on OOM
alloc.reset();                   // O(1) reset to offset 0

// Fixed-capacity circular buffer and no-heap panic actions (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` or `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Synchronous async-to-sync stubs for bare-metal / bootloader builds:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — single-element synchronous buffer
// NoOpMutex<T> — single-threaded no-op lock
```

---

## Cross-references

- **[mem](/docs/stdlib/mem)** — `os_alloc` feeds the segment allocator.
- **[io](/docs/stdlib/io)** — file operations call through `sys.file_ops`.
- **[net](/docs/stdlib/net)** — TCP/UDP uses `sys.net_ops` and the IO engine.
- **[async](/docs/stdlib/async)** — executor uses the IO engine for readiness.
- **[intrinsics → runtime](/docs/stdlib/intrinsics)** — low-level time, TLS, syscall intrinsics.
