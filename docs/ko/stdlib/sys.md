---
sidebar_position: 3
title: sys
description: "V-LLSI 커널 부트스트랩 — 직접 시스템 호출(syscall), I/O 엔진, 플랫폼 추상화."
status: partial
status_detail: "플랫폼 시스템 콜 바인딩, OS 시간/프로세스/메모리 브리지 및 V-LLSI 추상화는 Linux, macOS 및 Windows 전반에서 부분적인 인터프리터 및 네이티브 커버리지를 보유하며, 임베디드 및 no-runtime 모듈은 빌드 게이트로 구분되어 별도로 테스트됩니다."
locale: "ko"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/ko/docs/stdlib/sys"
---

# `core.sys` — V-LLSI 커널 부트스트랩 {#core-sys-v-llsi-kernel-bootstrap}

`sys`는 `io`, `net`, `async`, `mem`과 같은 상위 수준 모듈이 사용하는
가장 낮은 수준의 OS 인터페이스입니다.

**V-LLSI** = Verum Low-Level System Interface입니다. 생성되는 AOT
런타임 경계는 다음과 같습니다.

- **Linux**: `syscall_raw`를 통한 직접 `syscall` / `svc #0` 명령어.
- **macOS**: `libSystem.B.dylib`를 통한 Apple의 안정적인 ABI(Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: 범프 할당자(bump allocator), 시스템 호출 없음, async용 스텁.

이는 생성된 코드에 대한 요구 사항이며, 현재의 모든 AOT 경로가 이를
준수한다는 주장은 아닙니다. 호스트 인터프리터는 CLI 이식성과 일관된
API 의미론을 준수하는 범위 내에서 libc/시스템 라이브러리를 사용할 수 있습니다.
[AOT libc 비의존 상태 및 호스트 호환성 경계](/ko/docs/architecture/no-libc-architecture)를
참조하십시오.

대부분의 사용자 코드는 `sys`를 직접 임포트하지 않습니다. 이 페이지는
런타임 작성자, 드라이버 개발자 및 커널 엔지니어를 위한 문서입니다.

### `core.sys` 표면 선택하기 {#choosing-a-sys-surface}

| 목표 | 권장 대상 | 참고 |
|---|---|---|
| 앱에서의 이식 가능한 파일, 프로세스, 시간 또는 소켓 I/O | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | 이식 가능한 인체공학으로 `core.sys` 위에 구축된 고수준 API |
| 이식 가능한 저수준 디스크립터, 오류 및 래핑된 OS 연산 | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | 크로스 플랫폼 `FileDesc`, `OSError` / `OSErrorKind`, `IOVec` 및 멀티플렉서 추상화 |
| 플랫폼별 시스템 콜, Mach/Win32 API 또는 Linux eBPF | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | `@cfg(target_os = "...")`로 게이팅됨; 아래 플랫폼 커버리지 확인 |
| 베어메탈, 펌웨어, MMIO 레지스터 또는 비런타임(no-runtime) 타깃 | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | 기본 호스트 베이크에서 제외됨; 베어메탈/임베디드 프로파일에서 활성화 |

## 빠른 시작 {#quick-start}

원시 타깃 OS 오류 코드를 이식 가능한 `OSErrorKind` 값으로 분류하고 원시 파일 디스크립터를 `FileDesc`로 래핑합니다:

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

### 링 계층 구조 {#ring-layering}

| 하위 모듈 | 링 | 역할 |
|---|---|---|
| `core.sys` (엄브렐러, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Ring 1 (`platform`, 응집)** | OS 시스템 호출, ABI, TLS 및 하드웨어 경계(`core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`와 응집). |
| `core.sys.interrupt` | **Ring 2 (`data`)** | `core.sync` 위에 구축된 `InterruptCell<T>` 및 `CriticalSection` 래퍼. |
| `core.sys.signal` | **Ring 3 (`runtime`)** | `Signal` ADT, 시그널 처리 방식(disposition), `SignalFlag`, `SignalRegistration` 및 비동기 워커 시그널 디스패치(`core.signal`이 이 모듈 위에 직접 구축됨). |

| 영역 | 파일 |
|---|---|
| 공통 타입 및 오류 분류 체계 | `common.vr`, `error.vr` (`OSErrorKind`) |
| C-ABI FFI 정수 별칭 | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| 원시 시스템 호출 바인딩 | `core/intrinsics/runtime/os.vr` (정식 위치; `core/sys/raw.vr`은 더 이상 존재하지 않음). |
| 래핑된 연산 | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (각각 `core.intrinsics.runtime.os.{...}`에서 원시 내장 함수(intrinsic)를 마운트). |
| 네이티브 fork-안전 프로세스 생성 | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| I/O 추상화 및 FS 감시 | `io_engine.vr`, `fs_watch.vr` |
| 초기화 | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| 시그널 | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| 하드웨어 제어 | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| 바이트 범위 파일 잠금 | `locking/mod.vr` (`LockHandle` 아핀(affine) RAII) |
| 크래시 안전 영속성 | `durability.vr` (`full_fsync`, `sync_directory`) |
| 대체 런타임 | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — `SYS_BPF`, `SYS_PERF_EVENT_OPEN`, `SYS_IOCTL` 위에서 직접 동작하는 순수 Verum eBPF 맵+프로그램 로더). x86_64와 aarch64를 모두 지원하며, 아키텍처별 시스템 호출 번호는 `arch.vr`에 위치하고 `syscall.vr`에서 재내보내기됩니다. x86_64 전용 레거시 시스템 호출(`open`, `stat`, `mkdir`, …)은 `@cfg(target_arch="x86_64")`로 게이팅되며, 이식 가능한 `*at` 변형(`openat`, `newfstatat`, `mkdirat`, …)은 양쪽 모두에서 사용할 수 있습니다. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## 플랫폼 커버리지 {#platform-coverage}

`core.sys`는 라이브러리에서 가장 낮은 계층으로, 운영체제 위에 얇은
래퍼를 제공하며 플랫폼별로 게이팅됩니다. 사용할 수 있는 기능은 빌드
대상 플랫폼에 따라 달라지며, 플랫폼 간 격차는 사전에 고려해야 할 만큼
큽니다.

`core.sys` 엄브렐러 모듈은 모든 Linux(`core.sys.linux.*`) 및
Windows(`core.sys.windows.*`) 플랫폼 모듈과 함께 각 타깃 트리플
(`@cfg(target_os = "linux")` 및 `@cfg(target_os = "windows")`)에서
소스 수락(source admission)을 통과합니다. 타깃 호스트에서의 런타임
동작은 아래 각 모듈별로 별도 추적됩니다.

:::caution{title="커버리지는 모듈과 타깃별로 다릅니다"}

아래 표는 기록된 모듈 감사를 요약한 것이며, 최신 크로스 플랫폼 재검증
결과가 아닙니다. 각 행은 해당 모듈 페이지 및 연결된 감사와 함께 읽어
주십시오. 인터프리터 테스트 스위트를 통과했다고 해서 네이티브 또는
Windows 지원이 확립되는 것은 아닙니다. 특히 다음 사항에 유의하십시오.

* Windows 시스템 호출 바인딩(`core.sys.windows.*`)과 `core.io.file` /
  `core.io.fs` 디렉터리 및 와이드 경로 래퍼는 `@cfg(target_os = "windows")`
  소스 수락(source admission)을 통과하지만, Windows 호스트에서의 런타임
  동작은 CI에서 아직 검증되지 않았습니다. 자세한 내용은 [파일 I/O](./io.md)를
  참조하십시오.
* 여러 `core.sys` 인터페이스는 인터프리터를 통해서만 도달할 수 있습니다.
  표준 라이브러리 하위 모듈을 마운트하는 프로그램의 AOT(Ahead-of-Time)
  경로는 이 페이지에서 다루지 않는 별개의 문제입니다.

:::

## 공통 타입 {#common-types}

`OSError`는 공개 필드인 `code`와 `message`를 통해 원시 플랫폼 실패
데이터를 노출합니다. `OSError.from_code(code)`는 네이티브 코드로부터
오류를 생성하며, `OSError.new(code, message)`는 제공된 진단 메시지를
보존합니다. `kind()`는 컴파일 타깃에 맞는 `OSErrorKind` 범주를 반환합니다.
이 범주 타입은 `core.sys.error` 및 `core.sys.common`에서 사용할 수 있습니다.

분류에는 Windows 도메인의 Winsock 오류를 포함하여 Linux errno, macOS errno
또는 Windows WinError 상수가 사용됩니다. 서로 다른 시스템에서 동일한 정수값이
반드시 같은 실패를 의미하지는 않습니다. `would_block()`과 `interrupted()`는
이 타깃별 분류를 사용합니다. 인식되지 않는 코드와 선언된 분류 테이블이 없는
타깃은 `OSErrorKind.Unknown`을 반환하며, 원래의 `Int` 코드와 메시지는
유지됩니다. 진단 텍스트는 범주를 결정하지 않습니다.

| 타입 | 의미 |
|------|------|
| `OSError` | 네이티브 `code: Int` 및 `message: Text`를 담으며, `kind()`를 통해 이식 가능한 분류를 제공합니다. |
| `FileDesc` | `Int` 파일 디스크립터를 감싸는 구별 타입(distinct type)입니다. |
| `IOVec` | 벡터화된 I/O(vectored I/O)를 위한 바이트 버퍼 주소와 길이입니다. |
| `PageSize` | `USize`의 별칭입니다. |
| `MemProt` | 읽기, 쓰기 및 실행 권한입니다. `MemProt`의 `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` 또는 `READ_WRITE_EXEC`를 사용합니다. |
| `MapFlags` | 공유 및 배치 플래그입니다. `MapFlags.PRIVATE_ANON`은 비공개 익명 매핑을 생성하고, `MapFlags.SHARED`는 파일 기반 매핑을 공유합니다. |
| `SysMemoryOrdering` | `core.sys.common`에 정의되고 `core.sys.SysMemoryOrdering`으로 재내보내기되는 저수준 메모리 순서(memory ordering) 열거형입니다(`core.sync.atomic.MemoryOrdering`을 가리지 않도록 의도적으로 접두사가 붙어 있습니다). |

### 이식 가능한 OS 오류 분류 체계 — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error`는 플랫폼 간 수치 테이블을 혼동하지 않고 원시 타깃 OS 오류 코드(Linux/macOS의 `errno`, Windows의 Win32/Winsock `WinError`)를 15개 배리언트로 구성된 `OSErrorKind` 열거형으로 분류합니다:

| 배리언트 | Linux / macOS `errno` | Windows `WinError` / Winsock |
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
| `Unknown` | 기타 코드 또는 미선언 타깃 | 기타 코드 |

### C-ABI 정수 별칭 — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

`core/sys/{linux,darwin,windows}`의 모든 `extern` 블록은 FFI 경계에서의 ABI 불일치를 방지하기 위해 Verum의 기본 64비트 `Int` 대신 `core.sys.cabi`의 너비 고정 C-ABI 튜플 뉴타입을 사용합니다:

| Verum 타입 | 기반 타입 | C / POSIX 타입 | 주요 용도 |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | 파일 디스크립터, 시그널 번호, `errno`, 플래그 |
| `CUInt` | `(UInt32)` | `unsigned int` | 부호 없는 카운트 및 플래그 |
| `CLong` | `(Int)` | `long` (POSIX 64비트) | `time_t`, 네이티브 레지스터 너비 long |
| `CULong` | `(UInt)` | `unsigned long` (POSIX 64비트) | `ino_t`, `nlink_t`, 크기 |
| `CSize` | `(USize)` | `size_t` | 버퍼 길이, 할당 크기 |
| `CSSize` | `(Int)` | `ssize_t` | `read`/`write`/`recv`/`send` 반환 바이트 수(오류 시 `-1`) |
| `COff` | `(Int)` | `off_t` | `lseek` 및 `mmap` 오프셋 |
| `CMode` | `(UInt32)` | `mode_t` | `open`/`chmod`/`mkdir` 모드 비트 |
| `CPid` | `(Int32)` | `pid_t` | 프로세스 및 스레드 ID (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | 사용자 및 그룹 ID |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | `bind`/`connect`/`accept`/`getsockopt` 주소 길이 |
| `CFd` | `(Int32)` | POSIX fd (`int`) | 범용 원시 fd 별칭; 센티넬 `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### 상수 {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // 런타임 OS 페이지 크기에는 core.sys.page_size()를 사용하십시오
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## 크로스 플랫폼 파일 및 난수 헬퍼 — `sys.common` {#cross-platform-file-random-helpers-sys-common}

단일 시그니처 아래에서 `sys.linux` / `sys.darwin` / `sys.windows`로
디스패치하는 플랫폼 무관 시스템 호출 래퍼입니다. 이는 순수 Verum
표준 라이브러리 모듈(`core.database.sqlite`, `core.security.aead`,
`core.io.file`)이 실제로 호출하는 인터페이스입니다.

```verum
// 파일 I/O — 모두 위치 지정 방식이며 fd 오프셋을 변경하지 않습니다
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// 파일 메타데이터
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// 내구성(Durability)
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // macOS에서는 F_FULLFSYNC, Linux에서는 fsync (data_only_fsync는 fdatasync 호출)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// 바이트 범위 권고 파일 잠금 (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// 암호학적 난수 — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

모든 래퍼는 `IntrinsicHint.RequiresPermission`을 가지며, 권한(capability)
게이팅은 호출자의 컨텍스트와 컴파일러 권한 검사에 의해 강제됩니다. 오류는
원시 플랫폼 코드와 현지화된 메시지를 포함하는 **타입이 지정된 `OSError`**입니다.

`random_bytes(buf)`는 플랫폼 CSPRNG에서 `buf`를 채웁니다. Linux에서는
`EINTR`을 재시도하는 직접 `getrandom(2)` 시스템 호출, macOS에서는
256바이트 청크 단위의 `core.sys.darwin.libsystem.safe_getentropy`,
Windows에서는 `BCryptGenRandom`을 사용합니다.
`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>`는
Tier 0과 Tier 1 AOT 모두에서 `@intrinsic("sys_getentropy", buf, len)`을
통해 디스패치되며, `0 <= len <= 256`과 `len > 0`일 때 `buf`가 null이 아님을
검증합니다. Tier 1 AOT에서 `verum_sys_getentropy`는 타깃 트리플 OS 엔트로피—
Darwin은 `__error`를 사용하는 `getentropy`, Linux는 `-EINTR`을 재시도하는 직접
`SYS_GETRANDOM` 인라인 시스템 호출 루프, Windows는 `ProcessPrng`, 미지원
타깃은 `-ENOSYS`—에서 엔트로피를 가져오며, 0으로 채우는 폴백(zero-fill fallback)이나
문서화된 OS ABI 외부의 libc를 사용하지 않습니다.

## 페이지 정렬 {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## OS 메모리 {#os-memory}

`core.sys.common`의 크로스 플랫폼 직접 OS 할당입니다(`mmap` / `VirtualAlloc`으로
구현되며 CBGR(권한 기반 세대 참조)을 우회합니다).

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

이 함수들은 `mem`의 세그먼트 할당자를 뒷받침합니다. 플랫폼별 보호 및
권고(advisory) 호출(Linux/Darwin의 `mmap`, `munmap`, `mprotect`, `madvise`;
Windows의 `VirtualAlloc`, `VirtualFree`, `VirtualProtect`)은
`core.sys.linux.mem`, `core.sys.darwin.libsystem`,
`core.sys.windows.kernel32`에 위치합니다.

---

## 스레드 및 TLS {#threads-and-tls}

`core.sys`에서 내보내는 크로스 플랫폼 스레드 및 CPU 헬퍼입니다.

```verum
public fn get_thread_id() -> UInt64          // OS 네이티브 TID (core.sys.common)
public fn num_cpus() -> Int                  // 온라인 CPU 수 (core.sys)
```

OS 스레드 생성 및 저수준 동기화는 타깃별 모듈에 위치합니다:

| 플랫폼 모듈 | 스레드 타입 및 헬퍼 | 동기화 타입 |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (`LinuxThread` 별칭), `ThreadFn`, `ThreadError`, `spawn` (`core.sys`에서 `spawn_thread`로 재내보내기), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (`DarwinThread` 별칭), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (접두사 없는 `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` 별칭은 `core.sys.windows`에서 재내보내기됨) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (스레드 로컬 스토리지) {#tls-thread-local-storage}

플랫폼별 TLS 부트스트랩 모듈(`core.sys.linux.tls`, `core.sys.darwin.tls`,
`core.sys.windows.tls`)은 `init_main_thread_tls`, `create_thread_tls`,
`cleanup_thread_tls`, `get_current_tcb`, `get_tid_fast`, `check_stack_guard`를
통해 스레드별 제어 블록(`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`)을
관리하며, 스레드별 컨텍스트 슬롯 연산(`ctx_get`, `ctx_set`, `ctx_clear`,
`ctx_push`, `ctx_pop`)을 제공합니다. Linux에서 `core.sys.linux.tls`는
저수준 런타임 TLS 내장 함수(`tls_read_ptr`, `tls_write_ptr`, `tls_read_i32`,
`tls_write_i32`, `tls_read_usize`, `tls_write_usize`)를 통해 TCB 필드를
읽고 씁니다.

---

## 컨텍스트 시스템 (V-LLSI 스토리지) {#context-system-v-llsi-storage}

동적 `using` / `provide` 시스템은 바인딩을 스레드별 TLS 컨텍스트 슬롯
(`MAX_CONTEXT_SLOTS = 256`, `CONTEXT_STACK_DEPTH = 8`)에 저장하며,
VBC(Verum 바이트코드)/AOT 슬롯 및 프레임 내장 함수(`ctx_slot_get_pointer`,
`ctx_slot_set_pointer`, `ctx_slot_clear`, `context_frame_push`,
`context_frame_pop`)로 뒷받침됩니다.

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

사용자 코드는 `provide` / `using`을 통해 이 시스템과 상호작용합니다.
[언어 → 컨텍스트 시스템](/ko/docs/language/context-system)을 참조하십시오.

### `core.sys.context_ops` — 원시 V-LLSI TLS + DI 인터페이스 {#core-sys-contextops-raw-v-llsi-tls-di-surface}

`core.sys.context_ops`의 얇은 래퍼는 위의 타입이 지정된 `ctx_*` API보다
한 계층 아래에 위치합니다. 원시 `Int` 키 슬롯이나 `type_id`를 받아 하위
인터프리터 / AOT 내장 함수로 곧바로 전달합니다. 이 인터페이스는 런타임
구현 코드에서만 사용하시고, 사용자 코드에서는 대신 타입이 지정된 `ctx_*`
계열을 사용하십시오.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // V-LLSI 스레드별 아레나 상한

public fn tls_get(slot: Int) -> Int                    // TLS 슬롯 읽기
public fn tls_set(slot: Int, value: Int)               // TLS 슬롯 쓰기

public fn context_provide(type_id: Int, value: Int)    // DI 값 푸시
public fn context_get(type_id: Int) -> Int             // type_id에 대한 가장 최근 provide 조회
public fn context_end(type_id: Int)                    // 가장 최근 provide 팝

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // 최상단 팝 (Tier-1은 콜백 호출)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // depth까지 스택 잘라내기
```

#### Tier-0 대 Tier-1 계약 {#tier-0-vs-tier-1-contract}

| 연산 | Tier 0 (인터프리터) | Tier 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | `state.context_stack`를 통한 왕복 처리 | 스레드별 TCB를 통한 왕복 처리 |
| `context_provide` / `context_get` / `context_end` | `state.context_stack`를 통한 왕복 처리 | 스레드별 TCB를 통한 왕복 처리 |
| `defer_register` / `defer_run_to` / `defer_depth` | `(fn_id, arg)` 스택 유지 — 깊이 추적이 정확함 | 스택 유지 + 정리 콜백 디스패치 |
| `defer_execute` (콜백 호출) | **호출되지 않음** — 인터프리터가 간접 `fn(Int) -> Int` 디스패치를 합성할 수 없음 | 호출 프레임 메커니즘을 통해 호출됨 |

Tier 0에서 V-LLSI TLS, 컨텍스트 및 defer 스택 추적 내장 함수는 인터프리터
컨텍스트 스택을 통해 라우팅되며, `defer_execute` 콜백 디스패치는 Tier 1
AOT에서 네이티브로 실행됩니다. 적합성 스위트는 `core-tests/sys/context_ops/`를
참조하십시오.

---

## 값 타입 — `sys.io_engine` {#value-types-sys-ioengine}

아래 I/O 엔진 프로토콜에서 사용하는 정제 타입 기반 값 타입입니다.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // 항상 음이 아님
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### `EngineDuration` 생성자 및 접근자 {#engineduration-constructors-and-accessors}

| 생성자 | 반환값 |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584년) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (1년 상한) |

| 접근자 | 반환값 |
|---|---|
| `d.as_nanos()` | `d.0` (항등값) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | `EngineDuration.MAX`에서 포화 |
| `d.saturating_sub(other)` | `EngineDuration.ZERO`에서 포화(하한) |
| `d.to_timespec()` | POSIX `timespec` 투영 |

### `Fd` 술어 {#fd-predicates}

| 메서드 | 의미 |
|---|---|
| `Fd.INVALID` | 센티넬 `Fd(-1)` |
| `f.as_raw()` | `Int32` 접근자 |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (유효하지 않으면 패닉) |

### 표준 디스크립터 {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## I/O 엔진 {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // `wait` 위의 기본 구현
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

// CompletionOp 배리언트의 페이로드 필드는 `public(in core.sys)` 스코프입니다.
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
    | Close { fd: Fd }              // ValidFd가 아닌 Fd — 이미 닫혀 있을 수 있음
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // 호출자 고유의 토큰, 그대로 에코백됨
    result: Int32,                  // 음수 = errno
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
type ErrnoCode is Int32 { > 0 };    // 정제 타입: errno는 절대 <= 0이 아님

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

단일 연산을 드라이버에 전달하려면 `submit_one(op, user_data)`를 사용하십시오.
배치의 경우 `submit(ops)`는 연산과 완료 태그의 가변 슬라이스를 대여합니다.
`OpBatch.submit_to`는 가변 배치를 필요로 합니다. `as_slice()` 메서드는
검사를 위한 읽기 전용 접근을 제공합니다.

드라이버는 배치를 순서대로 처리합니다. 성공 횟수는 수락된 접두사(prefix)를
식별합니다. 첫 번째 연산이 실패하면 드라이버는 오류를 반환합니다. 수락된 각
버퍼는 해당 연산이 완료되거나 취소가 확인될 때까지 살아 있는 상태로 유지해야
합니다. 쓰기 가능한 버퍼는 그 전체 구간 동안 배타적으로 유지해야 합니다. 제출
시점의 가변 대여만으로는 미완료 연산의 수명을 강제하지 않습니다.

`op_timeout(ts)`는 두 필드를 가진 `TimeSpec`을 값으로 받습니다.

Darwin에서는 두 개의 no-op 연산이 동일한 64비트 태그를 가질 수 있습니다. 각
연산은 별도의 0바이트 완료를 생성하며, `user_data()`는 원래 태그를 반환합니다.
동일한 wait 호출로 즉시 결과와 커널 타이머 이벤트를 함께 수집할 수 있습니다.
일반적인 Darwin 읽기 및 쓰기 완료는 여전히 준비 상태 알림(readiness notification)을
사용합니다. 전송된 바이트 수가 필요할 때는 디스크립터 읽기 및 쓰기 API를
사용하십시오.

`create_io_engine`은 큐 깊이를 인자로 받아 `some E: IOEngine`을 반환합니다.

플랫폼별 선택:

- **Linux**: `IoUringDriver` (폴백: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)`과 `op_write(fd, buffer, offset)`은 부호 있는
바이트 오프셋을 보존합니다. 현재 파일 위치에서 진행하려면 `-1`, 처음부터
시작하려면 `0`, 위치 지정 I/O에는 양수 오프셋을 전달하십시오. 두 생성자
모두 `-1` 미만의 오프셋을 거부합니다.

macOS에서 `KqueueDriver.add_read_oneshot(fd, token)`은 단발성 읽기 준비
알림을 등록합니다. `add_timer(id, milliseconds, token, oneshot)`은 타이머를
등록합니다. `poll(0)`은 즉시 반환되며, 양수 타임아웃은 밀리초 단위로 측정되고,
음수 타임아웃은 무기한 대기합니다. 반환된 개수 미만의 인덱스에 대해 `get_event(i)`를
읽으십시오. 완료 결과에는 원래의 64비트 토큰이 담깁니다. `close()`는
디스크립터를 해제하며, 살아 있는 드라이버가 드롭(drop)될 때도 닫힙니다.
읽기 가능한 디스크립터라도 바이트를 전송하려면 여전히 읽기를 수행해야 합니다.

`create_io_engine`은 백엔드 초기화 실패를 `EngineIoError`로 변환합니다.
`OSError`에는 `EngineIoError.from_os(error)`를 사용하고, 컴파일 타깃의
네이티브 `Int` 코드에는 `EngineIoError.from_os_code(code)`를 사용하십시오.
어느 변환도 코드를 `Int32`로 축소하지 않습니다.

알려진 범주는 구조화된 상태로 유지되며, 이식 가능한 범주가 없는 오류는
OS 코드와 진단 메시지를 `Other`에 보존합니다. Linux는 `io_uring` 초기화가
실패할 때 epoll을 시도하며, 그 폴백마저 실패하면 epoll 오류를 반환합니다.
팩토리는 두 실패를 모두 보존하지 않습니다.

이 변환기들은 NTSTATUS 값이 아니라 errno 또는 WinError 코드를 해석합니다.
Windows IOCP 완료 경로에는 여전히 올바른 NTSTATUS 변환과 전체 너비 완료
바이트 수가 필요합니다. 이식 가능한 오류 분류 지원만으로는 해당 완료
백엔드의 정확성이 입증되지 않습니다.

---

## 파일시스템 감시자 — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

플랫폼별 커널 기능 위에서 동작하는 네이티브 이벤트 기반 파일시스템
모니터링입니다.

| 플랫폼 | 백엔드 |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (`inotify_init1` + `inotify_add_watch` 직접 시스템 호출) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

서브밀리초 지연 시간, 커널 구동 방식이며 폴링 오버헤드가 없습니다.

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
    /// 새 감시자를 엽니다. 네이티브 백엔드를 사용할 수 없거나
    /// 초기화할 수 없으면 `Err`를 반환합니다.
    public fn new() -> Result<FsWatcher, Text>;

    /// 감시 집합에 경로를 추가합니다. 동일한 경로를 여러 번 추가할 수
    /// 있으며, 등록 횟수만큼 이벤트가 발생합니다.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// 이전에 추가한 감시를 제거합니다. 추가된 적 없는 경로를 제거해도
    /// `Ok`를 반환합니다.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// 다음 이벤트(들)를 대기합니다. 빈 리스트(EMPTY LIST)는 오류가 아니라
    /// 타임아웃 경과를 의미합니다. 타임아웃은 밀리초 단위이며, `-1`은 무한 대기합니다.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

`.watch()`, `.recv()`, `.recv_with_timeout()`은 존재하지 않습니다.
감시 집합은 `add`/`remove`로 관리하고 이벤트는 `wait`로 비웁니다.
한 번의 커널 깨어남이 여러 이벤트를 전달할 수 있으므로 `wait`는 LIST를
반환합니다. 제한된 대기는 `wait(ms)`, 블로킹 대기는 `wait(-1)`입니다.

:::caution{title="Tier 0 인터프리터 제한 사항"}
`FsWatcher.new()`는 인터프리터에서 어떤 파일시스템 작업에 도달하기도 전에
패닉을 일으킵니다.

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

타입 자체—`FsEventKind`와 `FsEvent`의 생성, 매칭 및 왕복—와 주변의 나머지
`sys` 계층은 정상 동작하므로 이 실패를 놓치기 쉽습니다. 같은 프로그램에서
`io.file`을 통한 파일 읽기 및 쓰기도 작동합니다. 위의 시그니처는 `core/`가
선언하고 AOT 빌드가 컴파일 대상으로 삼는 시그니처이며, `FsWatcher.new()`의
라이브 인터프리터 실행은 지원되지 않습니다.
:::

---

## 바이트 범위 파일 잠금 — `sys.locking` {#byte-range-file-locks-sys-locking}

`sys.common`의 플랫폼별 `fcntl`(Linux의 `F_OFD_SETLK`, Darwin의 `F_SETLK`)
및 `LockFileEx`(Windows) 프리미티브를 감싸는 고수준 타입 안전 래퍼입니다.
사용자 대면 인터페이스는 `unlock` 시 수신자(receiver)를 소비하는 아핀(affine)
`LockHandle`을 통해 수명주기를 표현하여 기반 파일 디스크립터에서 잠금 누수를
방지합니다.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = "start부터 EOF까지"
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

5상태 SQLite 잠금 프로토콜(SHARED / RESERVED / PENDING / EXCLUSIVE)이
`core.database.sqlite.native.l0_vfs.locking`에서 이 프리미티브들 위에
구축됩니다. POSIX에서는 권고(advisory) 잠금 전용이며 Windows에서는 강제
잠금이고, NFS는 지원되지 않습니다(미지원 파일시스템에서는 `try_lock`이
`LockError.IoFailure`를 반환합니다).

---

## 크래시 안전 영속성 — `sys.durability` {#crash-safe-persistence-sys-durability}

`sys.common`의 내구성 프리미티브 위에 놓인 의도 중심 재내보내기 인터페이스입니다.
호출자는 포괄적인 common 네임스페이스에 직접 접근하는 대신
`mount core.sys.durability.{full_fsync, sync_directory}`를 선호하여
임포트 위치에서 의도가 드러나도록 합니다.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

플랫폼별 백엔드:

| 플랫폼 | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | `fsync(fd)` 직접 시스템 호출 | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (디스크 쓰기 캐시를 플러시하며 일반 `fsync`보다 강력함) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | no-op (NTFS는 디렉터리 갱신을 동기적으로 저널링함) |

WAL 프레임 플러시와 체크포인트 사이에서 [`core.database`](/ko/docs/stdlib/database)가
사용하며, 원자적 write-and-rename 영속성을 위해 [`core.io`](/ko/docs/stdlib/io)에서도
사용됩니다.

---

## 초기화 {#initialization}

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

// `SysInitPanicInfo`는 `SourceLocation` 대신 세 개의 평범한 필드로 위치를 전달합니다.
// 스레드 ID는 포함되지 않습니다.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()`은 매개변수를 받지 않으며 TLS, 컨텍스트 시스템, CBGR 할당자, 패닉 핸들러를 순서대로 초기화합니다(`verum_shutdown()`은 역순으로 정리합니다). 오류 배리언트(arm)들은 기동에 실패한 하위 시스템을 각각 `reason`과 함께 명명합니다. `panic_impl` 함수는 절대로 반환하지 않습니다.

`unsafe` 함수 `core.sys.init.set_panic_handler`는 콜백 하나를 받습니다.
이 콜백은 `&SysInitPanicInfo`를 인자로 받아 `()`를 반환하며 절대로 패닉을
일으켜서는 안 됩니다. 컴파일러는 콜백이 동기적으로 실행되며 캡처된 모든
값을 드롭(drop)할 때 중단(suspend) 없이 완료될 수 있는지를 검사합니다.

임의의 `fn(&SysInitPanicInfo)`를 받는 래퍼는 캡처된 값에 대한 보장을
잃어버립니다. 따라서 해당 매개변수를 `set_panic_handler`로 전달하는 것은
`unsafe` 블록 내부에서도 실패합니다. 이름이 있는 동기 함수를 직접 전달하거나,
컴파일러가 캡처를 검사할 수 있는 클로저를 등록하십시오.

---

## 시간 연산 — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops`는 [`core.time`](/ko/docs/stdlib/time)이 기반하는
시스템 호출 수준 계층입니다. 두 개의 레코드 타입과 작은 자유 함수
인터페이스가 `@intrinsic`으로 장식된 세 개의 원시 함수
(`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`)로
연결되며, 이들의 런타임은 `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`
(인터프리터 / Tier 0)와 `crates/verum_codegen/src/llvm/platform_ir.rs`
(AOT / Tier 1)에 구현되어 있습니다.

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| 메서드 | 반환값 | 의미 |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | 단조(monotonic) 시계 읽기 — 순차 호출 간 음수가 아니며 감소하지 않습니다. POSIX `clock_gettime(CLOCK_MONOTONIC)` / 동등 기능입니다. |
| `t.elapsed()` | `SysTimeOpsDuration` | Duration으로 표현한 `now() - t.nanos`입니다. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`입니다. |

### `SysTimeOpsDuration` {#systimeopsduration}

| 생성자 | 반환값 |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| 접근자 | 반환값 |
|---|---|
| `d.as_nanos()` | `d.nanos` (항등값) |
| `d.as_micros()` | `d.nanos / 1_000` (0 방향 정수 버림) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

접근자 체인은 다음 정제 관계를 이룹니다: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### 자유 함수 {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // d.nanos 동안 슬립
public fn sleep_ms(ms: Int)              // ms 밀리초 동안 슬립
public fn sleep_secs(s: Int)             // s 초 동안 슬립
public fn wall_clock_ms() -> Int         // Unix epoch 이후 경과 밀리초 (wall clock)
```

### 적합성 및 알려진 제한 사항 {#conformance-open-defects}

모듈별 커버리지는 [아래 모듈 상태 표](#module-status)를 참조하십시오.
산술 API(`SysTimeOpsDuration.from_*`, `as_*`, `zero`)와 시계 API
(`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) 모두 인터프리터와
AOT에서 통과합니다.

---

## 파일 연산 — `sys.file_ops` {#file-operations-sys-fileops}

정식 POSIX 파일 시스템 호출 위의 얇은 Verum 측 심(shim)입니다.
`OpenMode` 뉴타입(newtype)은 호출자가 플랫폼별 상수를 직접 임포트하지
않아도 되도록 정식 `O_*` 플래그 비트 패턴을 묶어 제공합니다.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // ENOENT 시 None
public fn write_file(path: Text, content: Text) -> Bool  // 성공 시 true
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // 파일이 없으면 false
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // -1 센티넬
```

이 계층의 오류 계약은 의도적으로 손실이 있습니다—호출자는 `Maybe` 또는
`Bool`을 받으며, 구조화된 오류 전파가 필요한 경우 별도로 `errno`를
확인해야 합니다. `Result<T, OSError>`를 통해 전달하는 상위 수준 인터페이스는
`core.io.fs`입니다.

---

## 프로세스 연산 — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // stdout_fd < 0일 때 ""
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()`와 `arg_count()`는 `core.base.env`와 동일한 호출 정보를 노출합니다.
선택적 인덱스 접근에는 `core.base.env.arg(i)`를 사용하십시오. 호출자가
`0 <= i < arg_count()`를 보장한 경우에는 `arg_unchecked(i)`를 사용하십시오.
범위를 벗어난 인덱스는 실행을 중단시킵니다.

`core.sys.common`의 저수준 `init_process_args(argc, argv)` 진입점과
`core.base.env` 전달 API는 `unsafe`입니다. 관리 참조가 아닌 OS 소유
`*const *const Byte` 인자 테이블을 받습니다. 호출자는 다른 스레드를
시작하기 전에 한 번 초기화해야 하며, 프로세스 수명 동안 해당 테이블과
NUL 종단 문자열을 유효한 상태로 유지해야 합니다. 원시 인자 및 환경
게터(getter)는 그 소유권 계약을 유지하며 지역 버퍼의 수명을 연장하지
않습니다. macOS에서 `core.sys.darwin.libsystem.process_environment()`는
프로세스 환경 테이블을 읽으며, 호출자는 해당 환경에 대한 변경과 접근을
동기화해야 합니다.

---

## 네이티브 fork-안전 프로세스 생성 — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

`core.io.process`와 `core.shell`을 뒷받침하는 Linux 및 macOS용 직접 시스템 호출 기반 `pipe` + `fork` + `dup2`/`dup3` + `execve` 구현입니다(zero-libc, C 심 없음). `fork()` 이후 엄격히 async-signal-safe 상태를 유지하기 위해 부모 프로세스는 포크 전에 연속된 NUL 종단 `argv` 바이트 블롭과 포인터 테이블을 미리 구체화하며, 자식 프로세스는 할당, 락 획득 또는 런타임 TLS 접근을 전혀 수행하지 않고 `dup`이나 `execve`가 실패하면 즉시 `_exit(127)` / `exit_group(127)`로 종료합니다.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // 파이프 연결 안 됨: -1
    public stdout_fd: Int,   // 파이프 연결 안 됨: -1
    public stderr_fd: Int,   // 파이프 연결 안 됨: -1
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

`native_fd_write_all`과 `native_fd_read_chunk`는 4096바이트 스택 버퍼에서 동작하며 내부적으로 `EINTR`을 재시도합니다. Windows에서는 네 함수 모두 호출자에게 `core.io.process`를 사용하도록 안내하는 `Result.Err(...)`를 반환합니다.

---

## 시그널 프리미티브 — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal`(Ring 3)은 크로스 플랫폼 `Signal` ADT(순수 `to_raw`, `from_raw`, `name`, `is_catchable` 메서드를 갖춘 18개 POSIX 배리언트), 원시 시그널 처리 방식 제어(`ignore_signal`, `reset_signal`, `raise_signal`), 원자적 `SignalFlag`, 비캡처 자동 프로세스 콜백(`on_signal`), 스코프 캡처 등록(`affine SignalRegistration`) 및 6개 배리언트 `SignalError` 분류 체계를 소유합니다. 플랫폼 커널 감시는 `core.sys.linux.signal_watch.SignalWatch`와 `core.sys.darwin.signal_watch.SignalWatch`에 위치합니다.

전체 시그널 번호 표, 3계층 아키텍처(`core.sys.signal` → `core.signal` → `core.shell.signal`) 및 비동기 사용 예제는 **[`core.signal`](/ko/docs/stdlib/signal)**을 참조하십시오.

---

## 원시 TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

FFI 전용 폴백 소켓 타입입니다. 사용자 대면용 풍부한 API는
[`core.net.tcp` / `core.net.udp`](/ko/docs/stdlib/net)에 있습니다.
여기의 `RawTcpStream`, `RawTcpListener`, `RawUdpSocket`은 저수준 테스트
하니스 등에서 IoEngine 비동기 경계를 명시적으로 우회할 때가 아니라면
사용자 코드에서 사용하지 말아야 하는 원시 형태입니다.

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

`Raw*` 이름 접두사는 필수입니다—이름 변경 이전에는 접두사 없는
`TcpStream` / `TcpListener` / `UdpSocket` 이름이 풍부한 `core.net.*`
API를 조용히 가려(shadowing) `addr.port()` 메서드 조회를 깨뜨렸습니다.

---

## 모듈 상태 {#module-status}

각 `core.sys.*` 모듈은 인터페이스의 어느 부분이 적합성 테스트를 거쳤고
어느 부분이 부분적인지 확인할 수 있도록 명시적인 적합성 상태를 가집니다.
이 상태는 `verum test --interp`(Tier 0 VBC(Verum 바이트코드) 인터프리터)와
`verum test --aot`(Tier 1 LLVM AOT) 모두에서 `core-tests/sys/<module>/`이
실행한 모듈 API 인터페이스의 진리표입니다.

| 상태 | 의미 |
|---|---|
| **complete** | **stable**이 요구하는 모든 사항에 더해, 적합성 인벤토리가 최고 등급으로 설정한 커버리지 기준(속성 테스트로 고정된 대수적 법칙, 표준 라이브러리 간 통합 검증, 모듈 감사 지적 사항의 반영 또는 라우팅 완료)을 충족합니다. **stable** 모듈은 이러한 항목이 완료되면 **complete**로 승격되며, 두 등급은 동의어가 아닙니다. |
| **stable** | 모든 공개 메서드가 적합성 테스트를 통과했습니다. 대수적 법칙이 전수 또는 대규모 도메인 속성 테스트로 고정되어 있습니다. 표준 라이브러리 간 통합이 검증되었습니다. 인터프리터와 AOT가 모든 테스트에서 일치합니다. 프로덕션에서 안전하게 의존할 수 있습니다. |
| **partial** | 공개 API의 일부가 적합성 테스트를 통과했습니다. 나머지는 커버리지를 가로막는 특정 결함을 고정하는 `@ignore` 처리된(또는 우회 방식의) 테스트를 통해 `regression_test.vr`에서 검증됩니다. 무시되지 않은 API 인터페이스는 안전하며, 그 외의 사항은 각 모듈의 "알려진 결함(Open defects)" 아래에 문서화되어 있습니다. |
| **regression-only** | 상위 표준 라이브러리 / 언어 수준 결함에 의해 모듈이 가로막혀 있습니다. 공개 API 테스트는 비활성화되어 있으며 `@ignore` 회귀 테스트만이 결함 형태를 고정합니다. 프로덕션에서 사용하지 마십시오. |
| **undocumented** | 이 레퍼런스의 문서가 권위 있는 기준이며, 모듈이 `core-tests/` 적합성 스위트를 통해 라우팅되지 않았습니다. 현재 페이지는 소스의 최선 스냅샷이므로 런타임 동작과 차이가 있을 수 있습니다. |
| **unverified** | 이 모듈에 대해 적합성 스위트가 실행되지 않았으므로 해당 행의 내용은 실측치가 아닙니다. **undocumented**와는 달리 모듈이 `core-tests/`에 라우팅되어 있으나, 이를 요구하기 시작한 활성(liveness) 검사 이후 기록된 결과가 없습니다. |

| 모듈 | 상태 | 적합성 스위트 |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — 타입 수준 인터페이스가 커버됩니다: `PAGE_SIZE`, 페이지 정렬 헬퍼, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind`, `ACCESS_*` / `SEEK_*` / `F_*LCK` 상수 계열, 그리고 컨텍스트 슬롯 제한. |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — `OSErrorKind` 15개 배리언트 이식 가능 분류 체계가 인터프리터에서 직접 커버되며, 타깃별 코드 분류(`native_error_kind`, `native_error_message`)는 `core-tests/sys/common`을 통해 전이적으로 실행됩니다. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — 단위, 속성 및 회귀 스위트가 튜플 뉴타입 생성과 `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR` 센티넬을 통해 왕복하는 모든 C ABI 별칭(`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`)을 커버합니다. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — 단위, 속성, 통합 및 회귀 스위트가 모듈 간 자유 함수 호출을 포함하여 단일 비트, 마스크, 필드 마스크 및 extract-insert 왕복을 커버합니다. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — `BarrierKind` 배리언트와 디스패치, `compiler_barrier`/`dmb`, `MemoryFlags` 비트필드 법칙 및 `MemoryRegion.end`/`.contains`가 `--interp`에서 통과합니다. `MemoryFlags` 상수와 `MmioRegister<T, MODE>` / `VerifiedRegister` 하드웨어 매핑 경로는 부분적입니다. |
| `interrupt.vr` | **partial** | `InterruptCell<T>`은 논블로킹 상태 갱신, 배타적 대여 및 갱신 실패 감지를 지원합니다. 호스트 환경의 `CriticalSection`은 하드웨어 인터럽트 마스크를 OS 제어하에 둡니다. [인터럽트 적합성 스위트](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — 산술 API(`SysTimeOpsDuration.from_*`, `as_*`, `zero`)와 시계 API(`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) 모두 `--interp`와 `--aot`에서 통과합니다. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — `OpenMode` 비트 패턴(`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), 정식 `core.intrinsics.runtime.os.{__file_*_raw}` 바인딩 및 누락 경로 오류 센티넬이 커버됩니다. 라이브 임시 디렉터리 읽기/쓰기 통합은 부분적입니다. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — `Raw*` 정식 이름(`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, `core.net.*` 가림 방지), fd 왕복 및 라우팅 불가능한 포트에서 `connect`가 `None`을 반환하는 동작이 커버됩니다. 라이브 소켓 왕복은 픽스처 쌍을 기다리며 보류 중입니다. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0`, `SysChild` 무효 fd 단락 평가(short-circuit) 및 `args`/`arg_count` 일관성이 커버됩니다. 라이브 `spawn`/`run` 통합은 부분적입니다. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — 단위, 속성, 통합 및 회귀 스위트. 8가지 캡처 구성(2^3 Bool 세 쌍)에 걸친 SpawnResult 레코드 생성 + 모든 필드 투영 항등성; 유효 fd와 -1 fd 센티넬의 분리; 사용자 정의 ForkOutcome ADT를 통한 fork(2) pid 삼분법; SpawnResult × List<SpawnResult> 일괄 순회 + Result<SpawnResult, Text> 오류 퍼널 + 4가지 CaptureMode 디스패치 + Maybe<SpawnResult> 리프트. 라이브 시스템 호출 인터페이스(native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk) + Windows 경로는 보류 중입니다. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, 래퍼 반환 간 `tls_set`/`tls_get` 지속성, `context_provide`/`context_get`/`context_end` DI 세 쌍 및 `defer_depth` 추적이 `--interp`에서 통과합니다. `defer_execute` 콜백 호출은 Tier-1 AOT 전용입니다. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — macOS 인터프리터는 실제 시그널을 프로세스 콜백과 범위 지정(scoped) 등록에 전달합니다. 네이티브 macOS 실행 파일은 무시 및 기본 처리(disposition)도 지원합니다. [시그널 처리](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — FsEventKind 5-배리언트(Created/Modified/Deleted/Renamed/AttribChanged) + Clone 구현 + FsEvent 레코드 왕복이 고정되어 있습니다. 통합 스위트는 전체 5-배리언트 디스패치 + `is_content_mutation` 술어(Created/Modified/Deleted 대 Renamed/AttribChanged) + List<FsEvent>에 대한 `events.iter().filter(content_mutation).count()` 축약 + 배리언트 패턴 왕복 항등성을 추가합니다. FsWatcher.new() / add / remove / wait는 커버되지 않으며, 그 이유는 픽스처 누락이 아니라 `FsWatcher.new()`가 인터프리터에서 어떤 파일시스템 작업에 도달하기도 전에 미해결 모듈 간 스텁으로 패닉하기 때문입니다. 위의 주의 상자를 참조하십시오. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — EngineDuration 링 대수(from/as 스케일링, 포화 add/sub, 항등 법칙) + Fd 분할(유효 ↔ raw >= 0) + Fd.INVALID = -1 + TimeSpec 레코드가 종단 간 고정되어 있습니다. 통합 스위트는 MAX 클램프에서의 saturating_add + 복합 서브초 값에 걸친 EngineDuration ↔ TimeSpec 왕복 + Fd × Maybe open(2) 퍼널 + List에 대한 fold 기반 EngineDuration 최댓값 패턴 + Maybe 패턴 매치를 통한 TimeSpec 리프트를 추가합니다. IOEngine 프로토콜 왕복 + CompletionOp 16-배리언트 + Port/BoundPort 정제 검증 + RawSocketAddr V4/V6은 보류 중입니다. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — InitError 6-배리언트(TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized) + Eq 법칙(반사성 / 대칭성 / 페이로드 인식) + .message 내용이 고정되어 있습니다. `verum_init` / `verum_shutdown` / `panic_impl`은 보류 중입니다(부트스트랩 시점 + 종료 시점 동작이므로 프로세스 내 테스트 범위 밖입니다). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — 의도 중심 재내보내기(`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`)가 `public mount core.sys.common.X` 체인을 통해 해석됩니다. 무효 fd 스윕을 통한 full_fsync + data_only_fsync의 오류 퍼널(무효 fd 시 `Result<(), OSError>`)이 고정되어 있습니다. 정상 경로 왕복 + pread/pwrite/sync_directory CBGR(권한 기반 세대 참조)-바이트 슬라이스는 보류 중입니다. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — `FileLockKind`, `LockRegion`, `LockError` 데이터 계약이 커버됩니다. 영역 법칙에는 반사성, 대칭성, 분리성, 인접성, 단일 바이트 겹침 및 `-1` EOF 센티넬이 포함됩니다. 라이브 `try_lock`/`unlock` 왕복에는 fd 픽스처가 필요합니다. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — 정식 BSD errno 값(`EAGAIN=35`, `EWOULDBLOCK` 별칭, `ENOENT=2` 공통), 분리성을 갖춘 분류 술어 및 `Int` 전반에 대한 전수(total) 검사가 커버됩니다. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — POSIX/BSD 상수(`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), `PROT_*` 2의 거듭제곱 대수, `SEEK` 분할, Darwin 전용 플래그(`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`), 그리고 `@intrinsic("sys_getentropy", buf, len)`을 통한 `safe_getentropy`가 커버됩니다. 나머지 라이브 FFI 래퍼는 부분적입니다. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*`(`0..=14`, `KERN_ABORTED=14`), `VM_PROT_*` 3비트 2의 거듭제곱(`DEFAULT=READ\|WRITE=3`, `ALL=7`), `KernReturn(Int32)` 너비 검사가 커버됩니다. 라이브 Mach FFI는 보류 중입니다. |
| **`darwin/thread`** | **partial** | 네이티브 macOS에서 `DarwinThread.spawn`은 자체 TLS를 가진 새 pthread에서 동기 콜백을 실행합니다. 호출자는 워커가 사용하는 동안 불투명(opaque) 인자를 유효하게 유지해야 합니다. `join()`은 워커의 결과를 반환하며, 두 번째 join은 `DarwinThreadError.AlreadyJoined`를 반환합니다. 캡처가 있는 콜백은 스레드 생성 전에 `DarwinThreadError.CapturedCallback`을 반환합니다. 인터프리터는 격리된 pthread 실행이 지원되지 않음을 보고합니다. [적합성 스위트](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — `CLOCK_*_ID` 상수(`MONOTONIC=6`, Linux의 `1`과 구별됨), 쌍별 구별성(pairwise distinctness) 및 커널 범위 경계가 커버됩니다. 라이브 시계 리더는 보류 중입니다. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — 각 pthread는 하나의 보호된 네이티브 페이지가 앞에 놓인 제어 블록을 소유합니다. `guard_page_size()`는 libSystem이 보고하는 페이지 크기를 반환합니다. 생성 및 조회는 정리 또는 스레드 종료 시점까지 호출 스레드에서 유효한 원시 포인터를 노출합니다. `get_tid_fast()`는 해당 매핑에서 캐시된 커널 스레드 ID를 읽으며, 초기화 전과 정리 후에는 `None`을 반환합니다. 컨텍스트 슬롯의 0 값은 빈 바인딩을 나타냅니다. 적합성 스위트는 페이지 크기, 슬롯 및 깊이 제한, 그리고 `SysTlsError`의 8가지 배리언트를 커버합니다. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — `DarwinIoDriverError` 및 `DarwinIoOpKind` 배리언트, `from_errno`, `is_retryable`, `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`가 커버됩니다. 준비 상태(readiness)는 실제 파이프, 단발성 타이머 및 거부된 등록으로 검증됩니다. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — `libsystem`, `mach`, `errno`, `tls`, `io`, `thread`, `time` 전반의 엄브렐러 경로 동등성이 커버됩니다. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11`(Darwin의 `35`와 구별됨), `EWOULDBLOCK≡EAGAIN`, 저수준 POSIX `1..=30` 시퀀스 구별성 및 술어 분리성이 커버됩니다. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*`(`1`/`2`/`4`), Linux 전용 `MAP_*`(`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`) 및 쌍별 구별성이 커버됩니다. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — Linux 시계 ID(`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) 및 쌍별 구별성이 커버됩니다. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — `AT_*` 보조 벡터 상수(`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) 및 연속된 UID/EUID/GID/EGID ID가 커버됩니다. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — `CLONE_*` 플래그(`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17` 및 쌍별 2의 거듭제곱 분리성이 커버됩니다. 라이브 `clone(2)`는 보류 중입니다. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — `arch_prctl` 연산(`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC`, `MAX_CONTEXT_SLOTS=256`이 커버됩니다. 라이브 TCB는 보류 중입니다. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — `io_uring` `SETUP` / `ENTER` / `REGISTER` 상수 및 비트 플래그가 커버됩니다. 라이브 `io_uring` 링은 보류 중입니다. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — 아키텍처 불변 ABI 상수(`TIOCGWINSZ`, `fcntl` 연산, `FD_CLOEXEC`, `O_NONBLOCK`, wait 플래그, futex 연산)가 커버됩니다. `SYS_*` 번호 및 원시 `syscall6`은 보류 중입니다. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — aarch64 `SYS_*` 번호(`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, 연속 read/write 블록, `SYS_FSYNC+1=SYS_FDATASYNC`)가 커버됩니다. x86_64 값은 게이팅되어 있습니다. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — `PROT_*`/`MAP_*` 분리성, `MAP_ANON≡MAP_ANONYMOUS`, `errno` 분류, `CLOCK_*` 구별성 및 크로스 플랫폼 분기 검사가 커버됩니다. AOT 검증에는 Linux 타깃(`@cfg(target_os="linux")`)이 필요합니다. |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — `BpfError` 8-배리언트 ADT(`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), `Display`, `Eq` 법칙, 집계 퍼널 및 errno 인식 오류 클래스 디스패치가 커버됩니다. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — 순수 Verum `SYS_BPF` 맵 로더로, `MapType` 판별자 단사성 및 와이어 태그, `MapConfig` 경계, 디스크립터 필드 및 결과/값 버퍼 형태가 커버됩니다. 라이브 `bpf(2)` 시스템 호출 CRUD에는 BPF 권한을 가진 Linux 호스트가 필요합니다. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — 순수 Verum `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` 프로그램 로더 및 어태처(x86_64 및 aarch64 UAPI `<linux/bpf.h>`, zero-libc, C 심 없음)로, `ProgramType`과 `AttachType` 판별자, 바이트코드 및 디스크립터 왕복, 구별되는 링크/프로그램 fd, 라이선스 필드 및 검증기/오류 결과 형태가 커버됩니다. 라이브 로딩 및 연결에는 Linux 호스트가 필요합니다. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — 엄브렐러 재내보내기 데이터 계약과 순수 Verum XDP/TC/소켓 필터/트레이스포인트/kprobe/cgroup 프로그램, 맵 및 링크 조립이 커버됩니다. 라이브 `load_program`, 연결 및 맵 연산에는 Linux 호스트가 필요합니다. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — 네 가지 심각도 도메인을 모두 포괄하는 `NTSTATUS` 상수, 심각도 비트 디스패치(`is_success` / `is_information` / `is_warning` / `is_error`), 비트 필드 접근자(`code` / `facility` / `status_code`), `to_win32_error`, `name()`, 그리고 재시도/미발견/접근 거부 분류기. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — Win32 상수(`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, 표준 핸들, `TLS_OUT_OF_INDEXES`) 및 비트마스크 분리성. FFI 바인딩(`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …)은 Windows 러너로 보류 중입니다. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — `Handle` 뉴타입, `OBJ_*` 객체 속성 플래그, 표준 및 `FILE_*` 접근 마스크 상수, `NtCreateFile` 처리(disposition) 코드. `Nt*` FFI 바인딩은 Windows 러너로 보류 중입니다. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, 스택/가드 페이지 상수 및 `Display`를 포함한 `WindowsTlsError` 8-배리언트 ADT. TCB 할당과 `TlsAlloc`은 Windows 러너로 보류 중입니다. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — 시간 스케일 상수, `WINDOWS_EPOCH_OFFSET`, `WindowsDuration` 산술 및 변환. `WindowsInstant`(`QueryPerformanceCounter`), `sleep`, `system_time`은 Windows 러너로 보류 중입니다. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, `Once` 상태 상수 및 `message()`를 포함한 `WindowsThreadError` 11-배리언트 ADT. 라이브 스레드/동기화 프리미티브는 Windows 러너로 보류 중입니다. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — Windows 소켓 상수(`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) 및 `WindowsSockaddrIn` / `WindowsSockaddrIn6` 레이아웃. `ws2_32.dll` FFI 바인딩은 Windows 러너로 보류 중입니다. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, 타임아웃 상수 및 `WindowsIoToken` 왕복. `IocpDriver`와 비동기 I/O 연산은 Windows 러너로 보류 중입니다. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Windows 하위 모듈 전반의 엄브렐러 도달 가능성 및 값 보존 — 문서화된 모든 재내보내기(NtStatus + STATUS_* / kernel32 Handle 상수 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / TLS 상수 / 시간 스케일 사다리 / winsock POSIX 호환 분기 목록)가 컴파일 타임에 해석되고 런타임에 예상 값을 생성합니다. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — 단위, 속성, 통합 및 회귀 스위트. `BumpAllocator` 범프 산술(정렬 올림, 순차 할당, OOM 센티넬 0 반환, 리셋 의미론) + `used() + remaining() == capacity()` 불변식 + 단조 감소하는 잔여량 + 버퍼 기준 정렬 계약 + OOM 시 오프셋이 전진하지 않는 결함 클래스 고정. 양수 + 0 용량에 걸친 `RingBuffer` empty/full/len 불변식. `PanicAction` 3-배리언트 전체 디스패치. 통합: `Maybe<Int>` OOM 퍼널 + 부트로더 구조체 테이블 패턴 + 두 독립 할당자의 공존 + `List<Int>` 포인터 수집 오름차순. 휘발성(volatile) MMIO push/pop 및 `@cfg(runtime="embedded")` 게이팅 경로(`set_panic_action` / `embedded_panic` / `Custom` 핸들러)는 언어 수준 임베디드 적합성 스위트에서 다룹니다. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — 단위, 속성, 통합 및 회귀 스위트. Int/Text/Bool/Int.max/Int.min 경계에 걸친 block_on 항등성; 3가지 함수 형태에 걸친 spawn_sync 인라인 실행 항등성; SyncChannel<T> 2-상태 수명주기(Empty → Full(T) → Empty) + Full 상태에서 send 시 기존 값 보존(결함 클래스 고정) + Empty 상태에서 recv는 None + N회 교대 반복 시 Empty로 복귀; Int 도메인 전반의 NoOpMutex<T> 페이로드 항등성 스윕 + lock/unlock 시 값 보존. 통합: List<Int>를 누산기로 비우고 수신된 값을 List로 다시 수집하는 SyncChannel 생산자/소비자 파이프라인 + 8회 재전송 패턴; NoOpMutex<IntPair> 사용자 정의 레코드 페이로드. `@cfg(runtime="none")` 빌드 모드 게이트 검증 및 컴파일 타임 `select`/채널 거부는 별도로 추적됩니다. |
| `mod.vr` (엄브렐러)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS` 및 재내보내진 타입(`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`) 전반의 엄브렐러 재내보내기 경로 동등성 및 상수 불변식. 플랫폼 조건부 재내보내기(`linux`/`darwin`/`windows`)와 `@cfg(runtime=*)` 마운트는 타깃별 검증이 필요합니다. |

---

## 비트필드 및 MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — 비트 조작 프리미티브 {#core-sys-bitfield-bit-manipulation-primitives}

> **상태: partial**.
>
> 8개의 자유 함수와 `field_mask`, `USIZE_BITS`는 `core/sys/bitfield.vr`에
> 정의되어 있으며 `core/sys/mod.vr`(`bitfield.{...}`)를 통해 재내보내기됩니다.
> 구현은 `pure`, `@inline(always)`이며 문서화된 `width == 0` 및
> `width >= USIZE_BITS` 경계를 제외하면 분기가 없습니다(branchless)—단형화
> (monomorphisation) 시 각 호출은 한두 개의 CPU 명령어로 내려가며 인자가
> 컴파일 타임 상수일 때는 접힙니다(constant-folded).
>
> `--interp`에서 단위, 속성, 통합 및 회귀 스위트가 모듈 간 자유 함수 호출과
> 비트필드 왕복을 커버합니다. 엄격한 AOT에서는 엄브렐러 비트필드 재내보내기
> (`mount core.sys.{extract_bits}` 등)와 `USize` 값에 대한 비트 NOT(`!mask`)이
> 깔끔하게 컴파일되며, 더 넓은 AOT 스위트 동등성은 별도로 추적됩니다.

#### 정식 API 인터페이스 {#canonical-api-surface}

모든 연산은 `USize` 위에서 동작합니다—이는 `BitfieldElement` 프로토콜의
공통어인 `to_bits / from_bits`와 짝을 이루는 플랫폼 네이티브 비트필드
워드입니다. 64비트 타깃에서는 LLVM 로어링이 `UInt64`와 비트 단위로 동일하며,
32비트 임베디드 타깃에서는 `USize`가 32비트로 좁혀지고 연산도 그에 따릅니다.

```verum
mount core.sys.bitfield;

// --- 비트 너비 상수 --------------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- 단일 비트 연산 --------------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- 마스크 연산 -----------------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- 필드 연산 -------------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### 경계 표 {#boundary-table}

`N = USIZE_BITS`라 하자. 모든 필드 연산은 호스트 명령어 집합의 특이점과
무관하게 `0..=N` 전반에서 전함수(total)가 되도록 경계 사례를 핫 경로 밖으로
끌어올립니다.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (필드 없음, 변경 없음) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (전체) | `value` (전체 통과 읽기) | `bits` (전체 덮어쓰기) | `!0` (모두 1) |

`width >= USIZE_BITS` 분기는 LLVM이 `N >= bit_width`일 때 `shl ?, N`을
poison으로 정의하기 때문에 존재합니다. x86_64에서는 실리콘이 시프트 횟수를
`N-1`로 한 번 더 마스킹하여 "모두 1" 대신 `1 << 0 = 1`을 만들어냅니다.
이 분기가 없으면 핫 경로 표현식이 경계에서 UB(미정의 동작)를 일으키겠지만,
이를 통해 모든 호출이 명확히 정의됩니다.

#### 대수적 법칙 {#algebraic-laws}

모든 연산은 대수적 계약을 가집니다.

| 연산 | 법칙 |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **멱등성(Idempotent)**: 동일한 마스크/인덱스로 두 번 적용하는 것은 한 번 적용하는 것과 같습니다. |
| `toggle_bit` | **자기 역원(Self-inverse)**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **왕복(Round-trip)**: `o + w ≤ USIZE_BITS`인 모든 경우 `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)`. |
| `field_mask` | **서로소 합(Disjoint-union)**: `o + w + k ≤ USIZE_BITS`일 때 `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`. |
| `insert_bits` | **인접 필드 독립성**: `[o, o + w)` 바깥의 모든 비트를 변경하지 않은 채 유지합니다. |
| `test_bit` ↔ `extract_bits` | 모든 `n < USIZE_BITS`에 대해 `test_bit(v, n) == (extract_bits(v, n, 1) == 1)`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (단일 비트 형태는 단위 마스크로 특수화된 마스크 형태입니다). `clear_bit` ↔ `clear_bits`도 동일합니다. |

#### 호출자 계약 (런타임에 강제되지 않음) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  *_bit 연산에 대해
offset + width <= USIZE_BITS    *_bits / extract / insert 연산에 대해
width <= USIZE_BITS             field_mask / extract / insert 연산에 대해
```

이를 위반하면 조용히 기반 시프트의 LLVM poison 값을 생성하며, 이후 계산은
정의되긴 했지만 쓰레기 값이 됩니다. 비트필드 코드 생성 호출 지점은 주변의
`@bits(N)` 어노테이션으로부터 이러한 불변식을 증명하므로 런타임 검사는
순수한 오버헤드가 됩니다.

#### 예제 — 패킹된 센서 샘플 {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16비트 패킹 샘플: 4비트 채널 | 12비트 값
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

#### `BitfieldElement` 및 `Bitfield` 프로토콜 {#bitfieldelement-and-bitfield-protocols}

이 프로토콜들은 컴파일러가 생성하는 `@bitfield` 타입의 기반을 이룹니다
(아래 `@bitfield` 속성 참조).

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

컴파일러는 `@bitfield`로 어노테이션된 모든 타입에 대해 `Bitfield`를
자동으로 파생합니다. 비트필드 필드에는 절대적인 제약이 하나 있습니다.
주소를 취할 수 없습니다(`&field`는 금지됨). 전체 비트 수는 바이트 경계에
정렬되어야 합니다(또는 명시적 `@padding`을 사용해야 합니다).

#### `@bitfield` 속성 및 파생 타입 {#bitfield-attribute-and-derived-types}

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

컴파일 타임 검증 헬퍼(`@bitfield` 로어링에서 사용됨):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### 알려진 제한 사항 {#open-defects}

모듈 간에 상수나 단순(bare) 배리언트를 임포트하는 호출자에게 영향을 주는
두 가지 언어 수준 제한 사항이 있습니다.

| 영역 | 제한 사항 | 우회 방법 |
|---|---|---|
| 선택적 `public const` 마운트 | `mount X.{public_const}`는 코드 생성을 위해 상수 이름을 등록하지 않아 정의되지 않은 변수 오류를 보고합니다. | 모듈로 수식된 접근을 사용하십시오(`mount X; X.CONST`). |
| AOT에서 단순 배리언트 반환 표현식 | AOT 컴파일은 반환 표현식의 수식되지 않은 배리언트에 대해 `undefined variable: <VariantName>`을 보고할 수 있습니다. | 배리언트를 타입 이름으로 수식하십시오(예: `Resolution.RsSeconds`). |

### MMIO — 메모리 맵 I/O {#mmio-memory-mapped-i-o}

```verum
// 모드는 접근 순서가 아니라 하드웨어가 허용하는 바를 나타냅니다 —
// 모든 MMIO 접근은 구조상 휘발성(volatile)입니다.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`는 모드를 저장하는 대신 타입 매개변수로 받으며,
// 컴파일 타임에 주소로부터 생성됩니다.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// core.intrinsics.lowlevel.mmio에서 가져와 여기에서 재내보내기합니다.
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

이후의 메모리 연산이 레지스터 읽기 뒤에 와야 할 때는 `volatile_load_acquire`를
사용하십시오. 이전의 연산이 레지스터 쓰기보다 먼저 와야 할 때는
`volatile_store_release`를 사용하십시오. `core.sys.mmio`는 `barrier` 호출을
위한 `BarrierKind`도 내보냅니다. 현재 호스트 환경에서의 `barrier` 구현은
본문이 비어 있습니다.

### 인터럽트 {#interrupts}

`core.sys.interrupt.InterruptCell<T>`는 하나의 값을 저장합니다. `try_with`에
전달된 동기 콜백은 그 값의 소유권을 넘겨받아 `(replacement, result)`를
반환합니다. 셀은 `replacement`를 설치하고 `Result.Ok(result)`를 반환합니다.
이 `result`는 호출자가 독립적으로 제공한 값을 대여할 수 있습니다.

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

재귀 호출이나 다른 호출자가 동일한 셀을 갱신하려 하면 즉시
`Result.Err(InterruptCellError.Busy)`를 받습니다. 콜백이 패닉 등으로
스택 풀기(unwind)를 하면 가드가 셀을 해제하고 이후의 접근은
`InterruptCellError.Poisoned`를 반환합니다. 셀에 대한 배타적 접근 권한이 있는
호출자는 `get_mut()`를 사용하여 `Result<&mut T, InterruptCellError>`를
얻을 수 있습니다. `InterruptCellError`는 `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다.

`with_disabled`는 `CriticalSection` 내부에서 동일한 갱신을 적용합니다.
가드는 하드웨어 인터럽트 마스킹을 구현하는 타깃에서 로컬 인터럽트 마스크를
저장하고 복원합니다. 호스트 프로세스에서는 운영체제가 해당 마스크를 제어하며
셀의 잠금이 갱신을 직렬화합니다.

---

## 권한 게이팅 {#permission-gating-12-p3-2}

모든 원시 시스템 호출 내장 함수(`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`)는 `IntrinsicHint.RequiresPermission` 마커와 함께
등록됩니다. 코드 생성기는 이 마커를 참조하여 내장 함수 본문 앞에
`__permission_check(scope, target) -> Result<(), PermissionDenied>` 게이트를
삽입하므로, 거부 목록에 있는 컨텍스트(샌드박스 스크립트, 권한이 축소된
서브루틴)는 조용한 OS 리소스 접근 대신 타입이 지정된 거부를 받게 됩니다.

이 마커는 내장 함수 레지스트리 수준에서 두 가지 고정 검사로 강제됩니다.

- 모든 `Syscall` 범주 내장 함수는 이 힌트를 가져야 하며, 힌트 없이 새로
  추가된 내장 함수는 레지스트리 빌드 시점에 즉시 실패합니다.
- `IoEffect`를 가질 수 있는 `Time`, `Platform`, `Logging` 내장 함수는
  반드시 `RequiresPermission`을 가지지 않아야 합니다. 이를 게이팅하면
  보안상 이득 없이(호출자가 제어하는 리소스 타깃이 없음) 모든 `print()`와
  `monotonic_nanos()`가 권한 라우터를 거치게 됩니다.

코드 생성기 측의 권한 검사 삽입(per-(scope, target) 캐싱 포함)은
로어링에서 비활성 상태입니다.

## 플랫폼별 모듈 {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// 직접 6-인자 시스템 호출 (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// 공통 시스템 호출 래퍼
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// 프로세스
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// 동기화 및 시간 (core.sys.linux.thread의 표준 futex API)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// I/O 드라이버 (core.sys.linux.io)
// IoUringDriver, EpollDriver

// 동기화 프리미티브 (core.sys.linux.thread — futex 기반)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### 순수 Verum Linux eBPF 로더 (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf`(`mod.vr`, `error.vr`, `map.vr`, `program.vr`)는
Linux eBPF 프로그램 로딩, 맵 CRUD 및 연결을 libc 비의존(zero-libc) 및
C/C++ 심 없이 x86_64 및 aarch64 `<linux/bpf.h>` UAPI와 일치하는 원시
`SYS_BPF`, `SYS_PERF_EVENT_OPEN`, `SYS_IOCTL` 시스템 호출 위에서 순수 Verum으로
직접 구현합니다.

| 하위 모듈 | 타입 | 함수 |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// libSystem.B.dylib FFI 및 OS 엔트로피 래퍼
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Mach VM 프리미티브
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Windows 표준 스트림은 `GetStdHandle`로 `FileDesc.STDIN`, `FileDesc.STDOUT`,
`FileDesc.STDERR`를 해석합니다. 그 외의 파일 디스크립터는 기존의 Win32 핸들을
보관합니다. 동기 읽기 및 쓰기는 바이트 버퍼를 `ReadFile` 또는 `WriteFile`에
전달하고 Windows가 보고한 바이트 수를 반환합니다. 파일 끝(EOF)이나 끊어진
파이프를 만난 읽기는 0바이트를 반환합니다.

`core.sys.windows.kernel32`는 시스템 호출 규약으로 `kernel32.dll`에서
`GetStdHandle`, `GetLastError`, `ReadFile`, `WriteFile`을 임포트합니다.
또한 `CreateFileW`, `VirtualAlloc`, `VirtualFree`와 같은 파일 및 가상
메모리 API도 선언합니다. `NtCreateFile`과 같은 네이티브 파일 API는
`core.sys.windows.ntdll`에 선언되어 있습니다. Windows I/O 완료 포트
드라이버는 `core.sys.windows.IocpDriver`로 제공됩니다.

Winsock2 네트워킹(`ws2_32.dll`을 기반으로 하는 `core.sys.windows.winsock2`)은 `core.sys.windows`에서 재내보내기됩니다. 연결, 주소 지정 및 데이터그램 도우미는 POSIX 호환 별칭(`socket`, `connect`, `bind`, `listen`, `accept`, `accept4`, `send`, `recv`, `sendto`, `recvfrom`, `shutdown`, `getsockname`, `getpeername`)을 사용하지만, 소켓 I/O와 해제는 오직 명시적인 `winsock_read`, `winsock_write`, `winsock_close` 이름으로만 노출됩니다 — `core.sys.windows`는 모듈 간에 파일/핸들 연산을 가리는(shadowing) 것을 피하기 위해 단독 `read`, `write`, `close` 별칭을 의도적으로 생략합니다.

---

## 대체 런타임 {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// 호출자가 제공한 정적 버퍼 위의 범프 할당자 (힙 없음)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // OOM 시 0
alloc.reset();                   // 오프셋 0으로 O(1) 리셋

// 고정 용량 원형 버퍼 및 힙 없는 패닉 동작 (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` 또는 `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// 베어메탈 / 부트로더 빌드를 위한 동기식 async-to-sync 스텁:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — 단일 요소 동기 버퍼
// NoOpMutex<T> — 단일 스레드 no-op 잠금
```

---

## 상호 참조 {#cross-references}

- **[mem](/ko/docs/stdlib/mem)** — `os_alloc`은 세그먼트 할당자에 메모리를 공급합니다.
- **[io](/ko/docs/stdlib/io)** — 파일 연산은 `sys.file_ops`를 통해 호출됩니다.
- **[net](/ko/docs/stdlib/net)** — TCP/UDP는 `sys.net_ops`와 IO 엔진을 사용합니다.
- **[async](/ko/docs/stdlib/async)** — 실행기(executor)는 준비 상태 감지를 위해 IO 엔진을 사용합니다.
- **[intrinsics → runtime](/ko/docs/stdlib/intrinsics)** — 저수준 시간, TLS, 시스템 호출 내장 함수입니다.
