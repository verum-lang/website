---
sidebar_position: 3
title: sys
description: "V-LLSI カーネルブートストラップ — 直接システムコール、I/O エンジン、プラットフォーム抽象化。"
status: partial
status_detail: "プラットフォームのシステムコールバインディング、OS 時刻／プロセス／メモリブリッジ、および V-LLSI 抽象化は Linux、macOS、および Windows 全体でインタプリタおよびネイティブの partial カバレッジを持ちます。embedded および no-runtime モジュールはビルドゲートで保護され、個別にテストされています。"
locale: "ja"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/ja/docs/stdlib/sys"
---

# `core.sys` — V-LLSI カーネルブートストラップ {#core-sys-v-llsi-kernel-bootstrap}

`sys` は、`io`、`net`、`async`、`mem` などの上位モジュールから利用される最下層の OS インターフェースです。

**V-LLSI** = Verum Low-Level System Interface（Verum 低水準システムインターフェース）。生成される AOT ランタイムの境界は次のとおりです。

- **Linux**: `syscall_raw` 経由の直接 `syscall` / `svc #0` 命令。
- **macOS**: `libSystem.B.dylib`（Mach + Darwin）経由の Apple の安定 ABI。
- **Windows**: `kernel32.dll` + `ntdll.dll`。
- **Embedded** / **no_runtime**: バンプアロケータ、システムコールなし、async 用スタブ。

これらは生成コードに対する要件であり、現在のすべての AOT パスが適合しているという主張ではありません。ホストインタプリタは、CLI の移植性と一貫した API セマンティクスを満たす範囲で libc やシステムライブラリを使用する場合があります。[AOT の libc 非依存ステータスとホスト互換性の境界](/ja/docs/architecture/no-libc-architecture)を参照してください。

ほとんどのユーザーコードが `sys` を直接インポートすることはありません。このページは、ランタイム開発者、ドライバ作成者、およびカーネルエンジニア向けです。

### `core.sys` サーフェスの選択 {#choosing-a-sys-surface}

| 目的 | 推奨 | 備考 |
|---|---|---|
| アプリケーションでの移植性の高いファイル、プロセス、時刻、またはソケット I/O | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | 移植性の高いエルゴノミクスを備えた `core.sys` 上位の高レベル API |
| 移植性の高い低レベル記述子、エラー、およびラップされた OS 操作 | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | クロスプラットフォームの `FileDesc`、`OSError` / `OSErrorKind`、`IOVec`、および多重化抽象 |
| プラットフォーム固有のシステムコール、Mach/Win32 API、または Linux eBPF | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | `@cfg(target_os = "...")` でゲートされている。下記のプラットフォームカバレッジを確認すること |
| ベアメタル、ファームウェア、MMIO レジスタ、またはランタイム非搭載ターゲット | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | デフォルトのホストベイクからは除外され、ベアメタル／組み込みプロファイルで有効化される |

## クイックスタート {#quick-start}

ターゲット OS の生エラーコードを移植可能な `OSErrorKind` 値へ分類し、生のファイルディスクリプタを `FileDesc` でラップします：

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

### リング階層 {#ring-layering}

| サブモジュール | リング | 役割 |
|---|---|---|
| `core.sys`（アンブレラ、`common`、`error`、`cabi`、`init`、`io_engine`、`bitfield`、`mmio`、`*_ops`、`process_native`、`fs_watch`、`locking`、`durability`、`linux/*`、`darwin/*`、`windows/*`、`embedded`、`no_runtime`） | **Ring 1（`platform`、結合的）** | OS システムコール、ABI、TLS、およびハードウェア境界（`core.mem`、`core.sync.atomic`、`core.intrinsics.lowlevel`、`core.simd` と結合的）。 |
| `core.sys.interrupt` | **Ring 2（`data`）** | `core.sync` 上に構築された `InterruptCell<T>` および `CriticalSection` ラッパー。 |
| `core.sys.signal` | **Ring 3（`runtime`）** | `Signal` ADT、ディスポジション、`SignalFlag`、`SignalRegistration`、および非同期ワーカーシグナルディスパッチ（`core.signal` はこのモジュール上に直接構築されます）。 |

| 領域 | ファイル |
|---|---|
| 共通型・エラー分類 | `common.vr`, `error.vr` (`OSErrorKind`) |
| C-ABI FFI 整数エイリアス | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| 生のシステムコールバインディング | `core/intrinsics/runtime/os.vr`（正規の配置先。`core/sys/raw.vr` は廃止されました）。 |
| ラップされた操作 | `file_ops.vr`、`time_ops.vr`、`net_ops.vr`、`process_ops.vr`、`context_ops.vr`（それぞれ `core.intrinsics.runtime.os.{...}` から生の組み込み関数をマウントします）。 |
| ネイティブ fork セーフなプロセス起動 | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| I/O 抽象化・FS 監視 | `io_engine.vr`, `fs_watch.vr` |
| 初期化 | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| シグナル | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| ハードウェア制御 | `bitfield.vr`、`mmio.vr`、`interrupt.vr` |
| バイト範囲ファイルロック | `locking/mod.vr`（`LockHandle` アフィン RAII） |
| クラッシュセーフな永続化 | `durability.vr`（`full_fsync`、`sync_directory`） |
| 代替ランタイム | `embedded.vr`、`no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`、`arch.vr`、`errno.vr`、`auxv.vr`、`io.vr`、`mem.vr`、`signal_watch.vr`、`thread.vr`、`time.vr`、`tls.vr`、`bpf/`（`mod.vr`、`error.vr`、`map.vr`、`program.vr` — `SYS_BPF`、`SYS_PERF_EVENT_OPEN`、`SYS_IOCTL` 上に直接構築された純粋 Verum 製 eBPF マップ＋プログラムローダ）。x86_64 と aarch64 の両方をサポートします — アーキテクチャ固有のシステムコール番号は `arch.vr` に配置され `syscall.vr` によって再エクスポートされます。x86_64 専用のレガシーシステムコール（`open`、`stat`、`mkdir`、…）は `@cfg(target_arch="x86_64")` の背後にゲートされており、移植性の高い `*at` バリアント（`openat`、`newfstatat`、`mkdirat`、…）は両方で利用可能です。 |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`、`mach.vr`、`io.vr`、`errno.vr`、`signal_watch.vr`、`thread.vr`、`time.vr`、`tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`、`ntdll.vr`、`io.vr`、`winerror.vr`、`bcrypt.vr`、`thread.vr`、`time.vr`、`tls.vr`、`ntstatus.vr`、`winsock2.vr` |

---

## プラットフォームカバレッジ {#platform-coverage}

`core.sys` はライブラリ内の最下層であり、プラットフォームごとにゲートされたオペレーティングシステム上の薄いラッパー群です。何が利用できるかはビルド対象のプラットフォームに依存し、プラットフォーム間の差は計画時に考慮する必要があるほど大きくなっています。

`core.sys` アンブレラおよびすべての Linux（`core.sys.linux.*`）と Windows（`core.sys.windows.*`）プラットフォームモジュールは、それぞれのターゲットトリプル（`@cfg(target_os = "linux")` および `@cfg(target_os = "windows")`）でソースアドミッションを通過します。ターゲットホスト上での実行時動作は、以下の各モジュールごとに個別に追跡されています。

:::caution{title="カバレッジはモジュールおよびターゲット固有です"}

以下の表は記録されたモジュール監査をまとめたものであり、最新のクロスプラットフォーム再検証ではありません。各行は、対応するモジュールページおよびリンクされた監査とあわせてお読みください。インタプリタスイートが成功しても、ネイティブや Windows のサポートが確立されたことにはなりません。特に次の点にご注意ください。

* Windows システムコールバインディング（`core.sys.windows.*`）および `core.io.file` / `core.io.fs` のディレクトリ・ワイドパスラッパーは `@cfg(target_os = "windows")` のソースアドミッションを通過していますが、Windows ホスト上での実行時動作は CI で未検証のままです。詳細は[ファイル I/O](./io.md) を参照してください。
* いくつかの `core.sys` サーフェスはインタプリタ経由でのみ到達可能です。標準ライブラリのサブモジュールをマウントするプログラムに対する先行コンパイル（AOT）パスについては、このページでは扱わない別の問題となります。

:::

## 共通型 {#common-types}

`OSError` は、公開フィールド `code` および `message` を通じてプラットフォーム固有の生エラーデータを公開します。`OSError.from_code(code)` はネイティブのコードからエラーを構築し、`OSError.new(code, message)` は指定された診断メッセージを保持します。`kind()` はコンパイルターゲットに対応する `OSErrorKind` カテゴリを返します。このカテゴリ型は `core.sys.error` および `core.sys.common` から利用できます。

分類には Linux の errno、macOS の errno、または Windows の WinError 定数（Windows ドメインにおける Winsock エラーを含む）が使用されます。異なるシステム間で同じ整数値であっても、同じ失敗を意味するとは限りません。`would_block()` および `interrupted()` は、このターゲット固有の分類を使用します。認識されないコードや、分類テーブルが宣言されていないターゲットでは `OSErrorKind.Unknown` が返され、元の `Int` コードとメッセージはそのまま保持されます。診断テキストによってカテゴリが決定されることはありません。

| 型 | 意味 |
|------|---------|
| `OSError` | ネイティブの `code: Int` と `message: Text` を持ち、`kind()` による移植可能な分類を提供します。 |
| `FileDesc` | `Int` 型のファイルディスクリプタをラップする独立した型です。 |
| `IOVec` | ベクトル化 I/O 用のバイトバッファのアドレスと長さです。 |
| `PageSize` | `USize` のエイリアスです。 |
| `MemProt` | 読み取り、書き込み、実行の各権限です。`MemProt` 上の `NONE`、`READ`、`READ_WRITE`、`READ_EXEC`、または `READ_WRITE_EXEC` を使用します。 |
| `MapFlags` | 共有および配置フラグです。`MapFlags.PRIVATE_ANON` はプライベートな匿名マッピングを作成します。`MapFlags.SHARED` はファイルバックドマッピングを共有します。 |
| `SysMemoryOrdering` | `core.sys.common` 内の低水準メモリ順序列挙型であり、`core.sys.SysMemoryOrdering` として再エクスポートされます（`core.sync.atomic.MemoryOrdering` をシャドウイングしないよう意図的に接頭辞が付いています）。 |

### 移植可能な OS エラー分類 — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` は、プラットフォーム間で数値テーブルを混同することなく、ターゲット OS の生のエラーコード（Linux/macOS では `errno`、Windows では Win32/Winsock `WinError`）を 15 バリアントの `OSErrorKind` 列挙型へと分類します。

| バリアント | Linux / macOS `errno` | Windows `WinError` / Winsock |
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
| `Unknown` | その他のコードまたは未宣言のターゲット | その他のコード |

### C-ABI 整数エイリアス — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

`core/sys/{linux,darwin,windows}` 内のすべての `extern` ブロックは、FFI 境界での ABI 不一致を防ぐため、Verum の標準的な 64 ビット `Int` ではなく `core.sys.cabi` のビット幅固定 C-ABI タプルニュータイプを使用しています。

| Verum 型 | 基底型 | C / POSIX 型 | 主な用途 |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | ファイルディスクリプタ、シグナル番号、`errno`、フラグ |
| `CUInt` | `(UInt32)` | `unsigned int` | 符号なしカウントおよびフラグ |
| `CLong` | `(Int)` | `long`（POSIX 64 ビット） | `time_t`、ネイティブレジスタ幅の long |
| `CULong` | `(UInt)` | `unsigned long`（POSIX 64 ビット） | `ino_t`、`nlink_t`、サイズ |
| `CSize` | `(USize)` | `size_t` | バッファ長、割り当てサイズ |
| `CSSize` | `(Int)` | `ssize_t` | `read`/`write`/`recv`/`send` の戻りカウント（エラー時は `-1`） |
| `COff` | `(Int)` | `off_t` | `lseek` および `mmap` のオフセット |
| `CMode` | `(UInt32)` | `mode_t` | `open`/`chmod`/`mkdir` のモードビット |
| `CPid` | `(Int32)` | `pid_t` | プロセスおよびスレッド ID（`getpid`、`fork`、`waitpid`） |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | ユーザー ID およびグループ ID |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | `bind`/`connect`/`accept`/`getsockopt` のアドレス長 |
| `CFd` | `(Int32)` | POSIX fd (`int`) | 汎用生 fd エイリアス。センチネル `CFD_STDIN` (`0`)、`CFD_STDOUT` (`1`)、`CFD_STDERR` (`2`) |

### 定数 {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // 実行時の OS ページサイズには core.sys.page_size() を使用
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## クロスプラットフォームなファイル・乱数ヘルパー — `sys.common` {#cross-platform-file-random-helpers-sys-common}

単一のシグネチャの下で `sys.linux` / `sys.darwin` / `sys.windows` にディスパッチする、プラットフォーム非依存のシステムコールラッパー群です。純粋 Verum で書かれた標準ライブラリモジュール（`core.database.sqlite`、`core.security.aead`、`core.io.file`）が実際に呼び出しているのはこのインターフェースです。

```verum
// ファイル I/O — すべて位置指定であり、fd オフセットを変更しない
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// ファイルメタデータ
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// 永続性
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // macOS では F_FULLFSYNC、Linux では fsync（data_only_fsync は fdatasync を呼び出す）
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// バイト範囲アドバイザリファイルロック（POSIX fcntl / Windows LockFileEx）
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// 暗号学的乱数 — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

すべてのラッパーは `IntrinsicHint.RequiresPermission` を持ちます。ケイパビリティのゲーティングは呼び出し側のコンテキストとコンパイラのケイパビリティ検査によって強制されます。エラーはプラットフォームの生コードとローカライズされたメッセージを含む**型付きの `OSError`** です。

`random_bytes(buf)` はプラットフォームの CSPRNG から `buf` を満たします。Linux では `EINTR` を再試行する直接の `getrandom(2)` システムコール、macOS では 256 バイト単位の `core.sys.darwin.libsystem.safe_getentropy`、Windows では `BCryptGenRandom` を使用します。`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` は Tier 0 と Tier 1 AOT の両方で `@intrinsic("sys_getentropy", buf, len)` を介してディスパッチされ、`0 <= len <= 256` および `len > 0` のときの非ヌル `buf` を検証します。Tier 1 AOT では、`verum_sys_getentropy` はターゲットトリプルに応じた OS エントロピー（Darwin の `__error` 付き `getentropy`、Linux の `-EINTR` を再試行する直接インライン `SYS_GETRANDOM` システムコールループ、Windows の `ProcessPrng`、未対応ターゲットでは `-ENOSYS`）を取得し、ゼロ埋めフォールバックも文書化された OS ABI 外の libc 依存も持ちません。

## ページアラインメント {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## OS メモリ {#os-memory}

`core.sys.common` におけるクロスプラットフォームの直接 OS 割り当て（`mmap` / `VirtualAlloc` に裏打ちされ、CBGR（ケイパビリティ付き世代参照）をバイパス）:

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

これらは `mem` のセグメントアロケータの基盤となります。プラットフォーム固有のメモリ保護およびアドバイザリ呼び出し（Linux/Darwin の `mmap`、`munmap`、`mprotect`、`madvise`、Windows の `VirtualAlloc`、`VirtualFree`、`VirtualProtect`）は、`core.sys.linux.mem`、`core.sys.darwin.libsystem`、および `core.sys.windows.kernel32` に配置されています。

---

## スレッドと TLS {#threads-and-tls}

`core.sys` からエクスポートされるクロスプラットフォームのスレッドおよび CPU ヘルパー:

```verum
public fn get_thread_id() -> UInt64          // OS ネイティブ TID (core.sys.common)
public fn num_cpus() -> Int                  // オンライン CPU 数 (core.sys)
```

OS スレッドの生成および低水準の同期はターゲット固有モジュールに配置されています:

| プラットフォームモジュール | スレッド型とヘルパー | 同期型 |
|---|---|---|
| `core.sys.linux.thread` | `Thread`（`LinuxThread` のエイリアス）、`ThreadFn`、`ThreadError`、`spawn`（`core.sys` から `spawn_thread` として再エクスポート）、`yield_now`、`futex_wait`、`futex_wake`、`futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread`（`DarwinThread` のエイリアス）、`ThreadFn`、`ThreadError`、`spawn`、`yield_now`、`current_thread`、`current_tid`、`futex_wait`、`futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`、`ThreadFunc`、`WindowsThreadError`、`spawn`、`yield_now`、`current_thread_id`、`futex_wait`、`futex_wake`（接頭辞なしの `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` エイリアスは `core.sys.windows` から再エクスポート） | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS（スレッドローカルストレージ） {#tls-thread-local-storage}

プラットフォームごとの TLS ブートストラップモジュール（`core.sys.linux.tls`、`core.sys.darwin.tls`、`core.sys.windows.tls`）は、`init_main_thread_tls`、`create_thread_tls`、`cleanup_thread_tls`、`get_current_tcb`、`get_tid_fast`、および `check_stack_guard` を介してスレッド単位の制御ブロック（`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`）を管理するとともに、スレッドごとのコンテキストスロット操作（`ctx_get`、`ctx_set`、`ctx_clear`、`ctx_push`、`ctx_pop`）を提供します。Linux では、`core.sys.linux.tls` が低水準ランタイム TLS 組み込み関数（`tls_read_ptr`、`tls_write_ptr`、`tls_read_i32`、`tls_write_i32`、`tls_read_usize`、`tls_write_usize`）を通じて TCB フィールドを読み書きします。

---

## コンテキストシステム（V-LLSI ストレージ） {#context-system-v-llsi-storage}

動的な `using` / `provide` システムは、VBC/AOT のスロットおよびフレーム組み込み関数（`ctx_slot_get_pointer`、`ctx_slot_set_pointer`、`ctx_slot_clear`、`context_frame_push`、`context_frame_pop`）に裏打ちされたスレッドごとの TLS コンテキストスロット（`MAX_CONTEXT_SLOTS = 256`、`CONTEXT_STACK_DEPTH = 8`）にバインディングを格納します。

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

ユーザーコードは `provide` / `using` を介してこれを操作します — [言語 → コンテキストシステム](/ja/docs/language/context-system)を参照してください。

### `core.sys.context_ops` — 生の V-LLSI TLS + DI サーフェス {#core-sys-contextops-raw-v-llsi-tls-di-surface}

`core.sys.context_ops` 内の薄いラッパー群は、上記の型付き `ctx_*` API の 1 層下に位置します。これらは生の `Int` をキーとするスロットまたは `type_id` を受け取り、基盤となるインタプリタ / AOT 組み込み関数へそのまま渡します。このサーフェスはランタイム実装コードからのみ使用してください。ユーザーコードでは代わりに型付きの `ctx_*` ファミリーを使用してください。

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // V-LLSI スレッド単位のアリーナ上限

public fn tls_get(slot: Int) -> Int                    // TLS スロットを読み取る
public fn tls_set(slot: Int, value: Int)               // TLS スロットに書き込む

public fn context_provide(type_id: Int, value: Int)    // DI 値をプッシュする
public fn context_get(type_id: Int) -> Int             // type_id に対する直近の provide
public fn context_end(type_id: Int)                    // 直近の provide をポップする

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // 先頭をポップ（Tier-1 はコールバックを呼び出す）
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // スタックを depth まで切り詰める
```

#### Tier-0 と Tier-1 の契約 {#tier-0-vs-tier-1-contract}

| 操作 | Tier 0（インタプリタ） | Tier 1（AOT） |
|---|---|---|
| `tls_set` / `tls_get` | `state.context_stack` 経由でラウンドトリップ | スレッド単位の TCB 経由でラウンドトリップ |
| `context_provide` / `context_get` / `context_end` | `state.context_stack` 経由でラウンドトリップ | スレッド単位の TCB 経由でラウンドトリップ |
| `defer_register` / `defer_run_to` / `defer_depth` | `(fn_id, arg)` スタックを維持 — 深さ追跡は正確 | スタック維持＋クリーンアップコールバックのディスパッチ |
| `defer_execute`（コールバック呼び出し） | **呼び出されない** — インタプリタは間接的な `fn(Int) -> Int` ディスパッチを合成できない | コールフレーム機構を介して呼び出される |

Tier 0 では、V-LLSI の TLS、コンテキスト、および `defer` スタック追跡組み込み関数はインタプリタのコンテキストスタックを経由します。`defer_execute` のコールバック呼び出しは Tier 1 AOT でネイティブに実行されます。適合性テストスイートについては `core-tests/sys/context_ops/` を参照してください。

---

## 値型 — `sys.io_engine` {#value-types-sys-ioengine}

以下の I/O エンジンプロトコルで使用される篩型付きの値型です。

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // 常に非負
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### `EngineDuration` のコンストラクタとアクセサ {#engineduration-constructors-and-accessors}

| コンストラクタ | 戻り値 |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns（約 584 年） |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000`（上限 1 年） |

| アクセサ | 戻り値 |
|---|---|
| `d.as_nanos()` | `d.0`（恒等） |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | `EngineDuration.MAX` で上限飽和 |
| `d.saturating_sub(other)` | `EngineDuration.ZERO` で下限飽和 |
| `d.to_timespec()` | POSIX `timespec` への射影 |

### `Fd` の述語 {#fd-predicates}

| メソッド | セマンティクス |
|---|---|
| `Fd.INVALID` | センチネル値 `Fd(-1)` |
| `f.as_raw()` | `Int32` アクセサ |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd`（無効時はパニック） |

### 標準ディスクリプタ {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## I/O エンジン {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // `wait` 上のデフォルト実装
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

// CompletionOp バリアントのペイロードフィールドは `public(in core.sys)` スコープ。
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
    | Close { fd: Fd }              // ValidFd ではなく Fd — すでに閉じられている場合がある
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // 呼び出し側自身のトークンがそのまま返される
    result: Int32,                  // 負数 = errno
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
type ErrnoCode is Int32 { > 0 };    // 篩型: errno が <= 0 になることはない

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

単一の操作をドライバへ渡すには `submit_one(op, user_data)` を使用します。バッチ処理では、`submit(ops)` が操作とその完了タグの可変スライスを借用します。`OpBatch.submit_to` には可変バッチが必要です。検査用の読み取り専用アクセスは `as_slice()` メソッドで取得できます。

ドライバはバッチを順番に処理します。成功件数は受け付けられた先頭部分の数を示します。最初の操作が失敗した場合、ドライバはエラーを返します。受け付けられた各バッファは、操作が完了するかキャンセルが確定するまで生存させておく必要があります。書き込み可能なバッファは、その期間全体にわたって排他的（exclusive）に保たなければなりません。送信時の可変借用だけでは、未完了操作のライフタイムは強制されません。

`op_timeout(ts)` は 2 フィールドの `TimeSpec` を値渡しで受け取ります。

Darwin では、2 つのノーオペレーション（no-op）に同じ 64 ビットタグを持たせることができます。それぞれが個別の 0 バイト完了を生成し、`user_data()` は元のタグを返します。同じ待機呼び出しで即時結果とカーネルタイマーイベントの両方を回収できます。Darwin の汎用的な読み書き完了は引き続きレディネス通知を使用します。転送バイト数が必要な場合は、ディスクリプタの読み書き API を使用してください。

`create_io_engine` はキューの深さを受け取り、`some E: IOEngine` を返します。

プラットフォームごとの選択:

- **Linux**: `IoUringDriver`（フォールバック: `EpollDriver`）
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` および `op_write(fd, buffer, offset)` は符号付きバイトオフセットを保持します。現在のファイル位置から進める場合は `-1`、先頭から開始する場合は `0`、位置指定 I/O の場合は正のオフセットを渡します。どちらのコンストラクタも `-1` 未満のオフセットを拒否します。

macOS では、`KqueueDriver.add_read_oneshot(fd, token)` が 1 回のレディネス通知を登録します。`add_timer(id, milliseconds, token, oneshot)` はタイマーを登録します。`poll(0)` は即座に返り、正のタイムアウトはミリ秒単位で計測され、負のタイムアウトは無期限に待機します。返された件数未満のインデックスに対して `get_event(i)` を読み取ります。完了通知には元の 64 ビットトークンが含まれます。`close()` はディスクリプタを解放し、生存しているドライバをドロップした場合も同様に閉じられます。読み取り可能になったディスクリプタでも、バイトを転送するには別途読み取り操作が必要です。

`create_io_engine` はバックエンド初期化の失敗を `EngineIoError` に変換します。`OSError` には `EngineIoError.from_os(error)` を、コンパイルターゲットのネイティブ `Int` コードには `EngineIoError.from_os_code(code)` を使用します。どちらの変換もコードを `Int32` へ狭めることはありません。

既知のカテゴリは構造化されたまま保持され、移植可能なカテゴリを持たないエラーは OS コードと診断メッセージを `Other` に保持します。Linux は `io_uring` の初期化に失敗すると `epoll` を試行し、そのフォールバックも失敗した場合は `epoll` のエラーを返します。ファクトリは両方の失敗を保持するわけではありません。

これらの変換関数は errno または WinError コードを解釈するものであり、NTSTATUS 値ではありません。Windows IOCP 完了パスには依然として正確な NTSTATUS 変換とフル幅の完了バイト数が必要であり、移植可能なエラー分類のサポートによってその完了バックエンドの正当性が確立されるわけではありません。

---


## ファイルシステムウォッチャー — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

プラットフォームごとのカーネル機能上に構築された、ネイティブでイベント駆動のファイルシステム監視機能です。

| プラットフォーム | バックエンド |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify（`inotify_init1` + `inotify_add_watch` 直接システムコール） |
| Windows | `ReadDirectoryChangesW`（オーバーラップ I/O + WaitForMultipleObjects） |

サブミリ秒のレイテンシ、カーネル駆動であり、ポーリングのオーバーヘッドはありません。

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
    /// 新しいウォッチャーを開きます。ネイティブバックエンドが利用できないか
    /// 初期化できなかった場合は `Err` を返します。
    public fn new() -> Result<FsWatcher, Text>;

    /// 監視セットにパスを追加します。同じパスを複数回追加することもでき、
    /// イベントは登録ごとに 1 回発火します。
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// 以前に追加した監視を削除します。一度も追加されていないパスを
    /// 削除しても `Ok` になります。
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// 次のイベント（複数可）を待機します。空リストはエラーではなく
    /// タイムアウト経過を意味します。タイムアウトはミリ秒単位で、`-1` は
    /// 無期限にブロックします。
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

`.watch()`、`.recv()`、`.recv_with_timeout()` はありません — 監視セットは `add`/`remove` で管理し、イベントは `wait` でドレインします。1 回のカーネルウェイクアップが複数のイベントを運ぶ場合があるため、`wait` はリスト（`List<FsEvent>`）を返します。有限時間の待機は `wait(ms)`、ブロッキング待機は `wait(-1)` です。

:::caution{title="Tier 0 インタプリタの制限事項"}
`FsWatcher.new()` は、ファイルシステム操作が一切行われる前にインタプリタ上でパニックします。

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

型自体は問題ありません — `FsEventKind` と `FsEvent` は構築、マッチ、ラウンドトリップが可能であり、その周辺の `sys` レイヤの他の部分も同様です。そのため同じプログラム内で `io.file` を通じたファイルの読み書きが動作し、この不具合を見落としやすくなっています。上記のシグネチャは `core/` が宣言しているものであり、AOT ビルドがコンパイル対象とするものですが、インタプリタ上での `FsWatcher.new()` のライブ実行はサポートされていません。
:::

---

## バイト範囲ファイルロック — `sys.locking` {#byte-range-file-locks-sys-locking}

`sys.common` 内のプラットフォームごとの `fcntl`（Linux では `F_OFD_SETLK`、Darwin では `F_SETLK`）および `LockFileEx`（Windows）プリミティブに対する高水準で型付きのラッパーです。ユーザー向けサーフェスは、`unlock` でレシーバを消費するアフィンな `LockHandle` を通じてライフサイクルを表現し、基盤となるファイルディスクリプタ上でのロックリークを防ぎます。

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = 「start から EOF まで」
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

5 状態の SQLite ロックプロトコル（SHARED / RESERVED / PENDING / EXCLUSIVE）は、`core.database.sqlite.native.l0_vfs.locking` 内でこれらのプリミティブの上に構築されています。POSIX ではアドバイザリのみ、Windows では強制（mandatory）であり、NFS はサポートされていません（未対応のファイルシステムでは `try_lock` が `LockError.IoFailure` を返します）。

---

## クラッシュセーフな永続化 — `sys.durability` {#crash-safe-persistence-sys-durability}

`sys.common` 内の永続化プリミティブに対する意図を明示した再エクスポートサーフェスです。呼び出し側は、雑多な common 名前空間に直接アクセスするよりも `mount core.sys.durability.{full_fsync, sync_directory}` を好んで使用し、インポート箇所で意図が明確になるようにします。

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

プラットフォームごとのバックエンド:

| プラットフォーム | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | `fsync(fd)` 直接システムコール | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)`（ディスクのライトキャッシュをフラッシュし、通常の `fsync` より強力） | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | ノーオペレーション（NTFS はディレクトリ更新を同期的にジャーナリングするため） |

[`core.database`](/ja/docs/stdlib/database) が WAL フレームのフラッシュとチェックポイントの間で使用し、[`core.io`](/ja/docs/stdlib/io) がアトミックな書き込み後リネーム永続化に使用します。

---

## 初期化 {#initialization}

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

// `SysInitPanicInfo`。位置情報は `SourceLocation` ではなく
// 3 つのプレーンなフィールドとして保持します。スレッド ID はありません。
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` はパラメータを取らず、TLS、コンテキストシステム、CBGR アロケータ、およびパニックハンドラを順に初期化します（`verum_shutdown()` は逆順で破棄します）。エラーの各アームは起動に失敗したサブシステムをそれぞれ `reason` 付きで示します。関数 `panic_impl` は決して戻りません。

unsafe 関数 `core.sys.init.set_panic_handler` は 1 つのコールバックを受け取ります。このコールバックは `&SysInitPanicInfo` を受け取って `()` を返し、決してパニックしてはなりません。コンパイラは、コールバックが同期的に実行されること、およびキャプチャされたすべての値のドロップが中断（suspend）せずに完了できることを検査します。

任意の `fn(&SysInitPanicInfo)` を受け取るラッパーは、キャプチャされた値に関する保証を失います。そのパラメータを `set_panic_handler` に転送することは、`unsafe` ブロック内であっても失敗します。名前付きの同期関数を直接渡すか、コンパイラがキャプチャを検査できる場所でクロージャを登録してください。

---

## 時刻操作 — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` は、[`core.time`](/ja/docs/stdlib/time) の下層に位置するシステムコールレベルのレイヤです。2 つのレコード型と小さなフリー関数サーフェスが、`@intrinsic` で装飾された 3 つの生関数（`__time_monotonic_nanos_raw`、`__time_sleep_nanos_raw`、`__time_now_ms_raw`）へルーティングされます。これらのランタイムは `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`（インタプリタ / Tier 0）および `crates/verum_codegen/src/llvm/platform_ir.rs`（AOT / Tier 1）に実装されています。

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| メソッド | 戻り値 | セマンティクス |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | 単調増加クロックの読み取り — 非負であり、連続する呼び出し間で非減少です。POSIX `clock_gettime(CLOCK_MONOTONIC)` / 同等機能です。 |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos` を Duration として表します。 |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos` です。 |

### `SysTimeOpsDuration` {#systimeopsduration}

| コンストラクタ | 戻り値 |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| アクセサ | 戻り値 |
|---|---|
| `d.as_nanos()` | `d.nanos`（恒等） |
| `d.as_micros()` | `d.nanos / 1_000`（ゼロ方向への整数切り捨て） |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

アクセサの連鎖は篩（refinement）を形成します: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`。

### フリー関数 {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // d.nanos の間スリープする
public fn sleep_ms(ms: Int)              // ms ミリ秒間スリープする
public fn sleep_secs(s: Int)             // s 秒間スリープする
public fn wall_clock_ms() -> Int         // Unix エポックからのミリ秒（ウォールクロック）
```

### 適合性と既知の制限 {#conformance-open-defects}

モジュール別のカバレッジについては[下記のモジュールステータステーブル](#module-status)を参照してください。算術 API（`SysTimeOpsDuration.from_*`、`as_*`、`zero`）とクロック API（`SysTimeOpsInstant.now`、`elapsed`、`duration_since`）のいずれも、インタプリタおよび AOT の両方でパスします。

---

## ファイル操作 — `sys.file_ops` {#file-operations-sys-fileops}

正規の POSIX ファイルシステムコール上の薄い Verum 側シムです。`OpenMode` ニュータイプは正規の `O_*` フラグビットパターンをパックするため、呼び出し側がプラットフォーム固有の定数を直接インポートする必要はありません。

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // ENOENT の場合は None
public fn write_file(path: Text, content: Text) -> Bool  // 成功時は true
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // 存在しない場合は false
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // センチネル値 -1
```

このレイヤではエラー契約が意図的に情報を丸めています — 呼び出し側は `Maybe` または `Bool` を受け取るため、構造化されたエラー伝播が必要な場合は別途 `errno` を参照する必要があります。`core.io.fs` は `Result<T, OSError>` を通じてエラーを伝える、より高水準のインターフェースです。

---

## プロセス操作 — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // stdout_fd < 0 の場合は ""
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` および `arg_count()` は `core.base.env` と同じ呼び出し情報を公開します。オプションのインデックス付きアクセスには `core.base.env.arg(i)` を使用してください。呼び出し側が `0 <= i < arg_count()` を保証している場合は `arg_unchecked(i)` を使用してください。範囲外のインデックスは実行を停止させます。

`core.sys.common` の低水準エントリ `init_process_args(argc, argv)` およびその `core.base.env` 転送 API は unsafe です。これは管理された参照ではなく、OS 所有の `*const *const Byte` 引数テーブルを受け取ります。呼び出し側は、他のスレッドを開始する前に一度だけこれを初期化し、プロセスの存続期間中そのテーブルと NUL 終端文字列を生かしておかなければなりません。生の引数および環境変数ゲッターはその所有権契約を保持し、ローカルバッファのライフタイムを延長することはありません。macOS では `core.sys.darwin.libsystem.process_environment()` がプロセス環境テーブルを読み取ります。呼び出し側は、その環境への変更とアクセスを同期させる必要があります。

---

## ネイティブ fork セーフなプロセス起動 — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

`core.io.process` および `core.shell` を支える、Linux および macOS 向けの直接システムコールによる `pipe` + `fork` + `dup2`/`dup3` + `execve` 実装（libc ゼロ、C シムゼロ）です。`fork()` 後も厳密に非同期シグナルセーフ（async-signal-safe）を保つため、親プロセスは fork 前に連続した NUL 終端 `argv` バイト列ブロブとポインタテーブルを事前生成します。子プロセスは一切のメモリ割り当て、ロック取得、およびランタイム TLS へのアクセスを行わず、`dup` または `execve` が失敗した場合は直接 `_exit(127)` / `exit_group(127)` で終了します。

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // パイプされない場合は -1
    public stdout_fd: Int,   // パイプされない場合は -1
    public stderr_fd: Int,   // パイプされない場合は -1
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

`native_fd_write_all` と `native_fd_read_chunk` は 4096 バイトのスタックバッファ上で動作し、内部で `EINTR` を再試行します。Windows では、これら 4 つの関数はすべて `core.io.process` の使用を案内する `Result.Err(...)` を返します。

---

## シグナルプリミティブ — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal`（Ring 3）は、クロスプラットフォームな `Signal` ADT（`pure` な `to_raw`、`from_raw`、`name`、`is_catchable` メソッドを備えた 18 個の POSIX バリアント）、生のディスポジション制御（`ignore_signal`、`reset_signal`、`raise_signal`）、アトミックな `SignalFlag`、非キャプチャ型の自動プロセスコールバック（`on_signal`）、スコープ付きキャプチャ登録（`affine SignalRegistration`）、および 6 バリアントの `SignalError` 分類を担います。プラットフォームごとのカーネル監視は `core.sys.linux.signal_watch.SignalWatch` および `core.sys.darwin.signal_watch.SignalWatch` に配置されています。

シグナル番号テーブル、3 層アーキテクチャ（`core.sys.signal` → `core.signal` → `core.shell.signal`）、および非同期の使用例については **[`core.signal`](/ja/docs/stdlib/signal)** を参照してください。

---

## 生の TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

FFI 専用のフォールバックソケット型です。ユーザー向けのリッチな API は [`core.net.tcp` / `core.net.udp`](/ja/docs/stdlib/net) にあります — ここで定義されている `RawTcpStream`、`RawTcpListener`、`RawUdpSocket` は、IoEngine の非同期境界を明示的に回避する場合（低水準のテストハーネスなど）を除き、ユーザーコードが直接使用すべきではない生の型です。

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

`Raw*` という名前プレフィックスは必須です — リネーム以前は、裸の `TcpStream` / `TcpListener` / `UdpSocket` という名前がリッチな `core.net.*` API を暗黙にシャドウイングし、`addr.port()` のメソッド解決を壊していました。

---

## モジュールステータス {#module-status}

各 `core.sys.*` モジュールは明示的な適合性ステータスを持ち、サーフェスのどの部分が適合性テスト済みで、どの部分が部分実装のままであるかを確認できます。このステータスは、`verum test --interp`（Tier 0 VBC（Verum バイトコード）インタプリタ）および `verum test --aot`（Tier 1 LLVM AOT）の両方で `core-tests/sys/<module>/` によって検証された、モジュールの API サーフェスに対する真理値表です。

| ステータス | 意味 |
|---|---|
| **complete** | **stable** が要求するすべてに加え、適合性インベントリが最高評価に設定するカバレッジ基準を満たしています。すなわち、プロパティテストによって代数的法則が固定され、標準ライブラリ横断の統合が検証され、モジュールの監査結果が反映または適切な先へ割り当てられています。**stable** モジュールはそれらが揃った時点で **complete** へ昇格します — 両者は同義ではありません。 |
| **stable** | すべての公開メソッドが適合性テスト済みです。網羅的または大規模ドメインのプロパティテストにより代数的法則が固定されています。標準ライブラリ横断の統合が検証されています。インタプリタと AOT がすべてのテストで一致しています。本番環境で安全に依存できます。 |
| **partial** | 公開 API のサブセットが適合性テスト済みです。残りは `regression_test.vr` において `@ignore` 付き（または回避策スタイル）のテストで検証され、カバレッジを阻害する特定の欠陥をピン留めしています。ignore されていない API サーフェスは安全であり、それ以外はモジュールごとの「未解決の欠陥」に文書化されています。 |
| **regression-only** | モジュールが上流の標準ライブラリ / 言語レベルの欠陥によってゲートされています。公開 API テストは無効のままとなっており、欠陥の形状を固定する `@ignore` 付きの回帰テストのみが存在します。本番環境では使用しないでください。 |
| **undocumented** | このリファレンス内のドキュメントは正規仕様ですが、モジュールは `core-tests/` の適合性スイートを通っていません。このページはソースに対する最善の努力に基づくスナップショットであり、実行時の振る舞いと乖離している可能性があります。 |
| **unverified** | 適合性スイートがこのモジュールに対してまだ実行されていないため、行の記載内容は実測値ではありません。**undocumented** とは異なり、モジュールは `core-tests/` に接続されていますが、実行結果の記録を要求する生存チェック以降、結果がまだ記録されていません。 |

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — 型レベルのサーフェスをカバーしています: `PAGE_SIZE`、ページアラインメントヘルパー、`OSError`、`FileDesc`、`IOVec`、`MemProt`、`MapFlags`、`SysMemoryOrdering`、`SysContextError`、`FcntlLockKind`、および `ACCESS_*` / `SEEK_*` / `F_*LCK` 定数ファミリー、さらにコンテキストスロット上限。 |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — `OSErrorKind` 15 バリアントの移植可能な分類はインタプリタ下で直接カバーされています。ターゲットごとのコード分類（`native_error_kind`、`native_error_message`）は `core-tests/sys/common` を通じて推移的にテストされています。 |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — ユニット、プロパティ、および回帰スイートが、すべての C ABI エイリアス（`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`）のタプルニュータイプ構築を通じたラウンドトリップと、`CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR` センチネルをカバーしています。 |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — ユニット、プロパティ、統合、回帰の各スイートが、モジュール横断のフリー関数呼び出しを含め、単一ビット、マスク、フィールドマスク、および抽出・挿入のラウンドトリップをカバーしています。 |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — `BarrierKind` バリアントとディスパッチ、`compiler_barrier`/`dmb`、`MemoryFlags` ビットフィールド法則、および `MemoryRegion.end`/`.contains` は `--interp` 下でパスします。`MemoryFlags` 定数と `MmioRegister<T, MODE>` / `VerifiedRegister` ハードウェアマップ経路は引き続き部分的です。 |
| `interrupt.vr` | **partial** | `InterruptCell<T>` はノンブロッキングな状態更新、排他借用、および失敗した更新の検出をサポートします。ホスト環境の `CriticalSection` はハードウェア割り込みマスクを OS の制御下に残します。[割り込み適合性スイート](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — 算術 API（`SysTimeOpsDuration.from_*`、`as_*`、`zero`）とクロック API（`SysTimeOpsInstant.now`、`elapsed`、`duration_since`）の両方が `--interp` および `--aot` 下でパスします。 |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — `OpenMode` ビットパターン（`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`）、正規の `core.intrinsics.runtime.os.{__file_*_raw}` バインディング、およびパス欠如エラーセンチネルがカバーされています。一時ディレクトリでのライブ読み書き統合は引き続き部分的です。 |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — `Raw*` 正規名（`core.net.*` のシャドウイングを回避する `RawTcpStream` / `RawTcpListener` / `RawUdpSocket`）、fd ラウンドトリップ、および到達不能ポートでの `connect` による `None` 返却がカバーされています。ライブソケットのラウンドトリップはフィクスチャペア待ちで保留中です。 |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0`、`SysChild` の無効 fd 短絡評価、および `args`/`arg_count` の整合性がカバーされています。ライブ `spawn`/`run` 統合は引き続き部分的です。 |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — ユニット、プロパティ、統合、回帰の各スイート。SpawnResult レコード構築＋ 8 通りのキャプチャ設定（2^3 の Bool 三つ組）にわたる全フィールド射影の恒等性、-1 fd センチネルと有効 fd の互いに素、カスタム ForkOutcome ADT を通じた fork(2) pid の三分法、SpawnResult × List<SpawnResult> フリート反復＋ Result<SpawnResult, Text> エラーファネル＋ 4 バリアント CaptureMode ディスパッチ＋ Maybe<SpawnResult> リフトをカバーします。ライブシステムコールサーフェス（native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk）＋ Windows パスは保留中です。 |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`、ラッパーリターンをまたぐ `tls_set`/`tls_get` の永続性、`context_provide`/`context_get`/`context_end` の DI 三つ組、および `defer_depth` 追跡が `--interp` 下でパスします。`defer_execute` コールバック呼び出しは引き続き Tier-1 AOT のみです。 |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — macOS インタプリタはプロセスコールバックおよびスコープ付き登録へ実際のシグナルを配信します。ネイティブの macOS 実行可能ファイルは、無視（ignored）およびデフォルト（default）のディスポジションもサポートします。[シグナル処理](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — FsEventKind 5 バリアント（Created/Modified/Deleted/Renamed/AttribChanged）＋ Clone 実装＋ FsEvent レコードラウンドトリップが固定されています。統合スイートには、網羅的な 5 バリアントディスパッチ＋ `is_content_mutation` 述語（Created/Modified/Deleted 対 Renamed/AttribChanged）＋ List<FsEvent> 上での `events.iter().filter(content_mutation).count()` 簡約＋バリアントパターンのラウンドトリップ恒等性が含まれます。FsWatcher.new() / add / remove / wait はカバーされて**いません**。その理由はフィクスチャの欠如ではなく、`FsWatcher.new()` がファイルシステム操作に到達する前に未解決のクロスモジュールスタブによってインタプリタ上でパニックするためです。上記の注意ボックスを参照してください。 |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — EngineDuration 環代数（from/as スケーリング、飽和加算/減算、恒等法則）＋ Fd 分割（valid ↔ raw >= 0）＋ Fd.INVALID = -1 ＋ TimeSpec レコードがエンドツーエンドで固定されています。統合スイートには、MAX クランプでの saturating_add ＋複合サブ秒値にわたる EngineDuration ↔ TimeSpec ラウンドトリップ＋ Fd × Maybe open(2) ファネル＋ List 上の畳み込みによる EngineDuration 最大値パターン＋ Maybe パターンマッチを介した TimeSpec リフトが含まれます。IOEngine プロトコルラウンドトリップ＋ CompletionOp 16 バリアント＋ Port/BoundPort 篩検証＋ RawSocketAddr V4/V6 は保留中です。 |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — InitError 6 バリアント（TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized）＋ Eq 法則（反射律 / 対称律 / ペイロード考慮）＋ `.message` 内容が固定されています。`verum_init` / `verum_shutdown` / `panic_impl` は保留中です（ブートストラップ時＋終了時のものであり、プロセス内テストの対象外）。 |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — 意図名付き再エクスポート（`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`）が `public mount core.sys.common.X` チェーン経由で解決されます。無効 fd のスイープにより、full_fsync ＋ data_only_fsync にわたるエラーファネル（無効 fd に対する `Result<(), OSError>`）が固定されています。正常系ラウンドトリップ＋ pread/pwrite/sync_directory の CBGR バイトスライスは保留中です。 |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — `FileLockKind`、`LockRegion`、および `LockError` のデータ契約がカバーされています。領域法則には反射律、対称律、互いに素、隣接、1 バイト重複、および `-1` EOF センチネルが含まれます。ライブの `try_lock`/`unlock` ラウンドトリップには fd フィクスチャが必要です。 |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — 正規の BSD errno 値（`EAGAIN=35`、`EWOULDBLOCK` エイリアス、`ENOENT=2` 共通）、互いに素性を備えた分類述語、および `Int` 全体に対する全域性チェック。 |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — POSIX/BSD 定数（`O_*`、`PROT_*`、`MAP_*`、`SEEK_*`、`MADV_*`、`CLOCK_*`）、`PROT_*` の 2 のべき乗代数、`SEEK` 分割、Darwin 固有フラグ（`O_CREAT=0x200`、`MAP_ANON=0x1000`、`O_CLOEXEC=0x1000000`）、および `@intrinsic("sys_getentropy", buf, len)` 経由の `safe_getentropy`。残りのライブ FFI ラッパーは部分的です。 |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*`（`0..=14`、`KERN_ABORTED=14`）、`VM_PROT_*` 3 ビット 2 のべき乗（`DEFAULT=READ\|WRITE=3`、`ALL=7`）、および `KernReturn(Int32)` 幅チェック。ライブ Mach FFI は保留中です。 |
| **`darwin/thread`** | **partial** | ネイティブ macOS 上では、`DarwinThread.spawn` が独自の TLS を持つ新しい pthread 上で同期コールバックを実行します。呼び出し側はワーカーが使用する間、不透明引数を生存させておく必要があります。`join()` はワーカーの結果を返し、2 回目の join は `DarwinThreadError.AlreadyJoined` を返します。キャプチャを持つコールバックはスレッド作成前に `DarwinThreadError.CapturedCallback` を返します。インタプリタは分離された pthread 実行が未サポートであることを報告します。[適合性スイート](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — `CLOCK_*_ID` 定数（`MONOTONIC=6`、Linux の `1` とは異なる）、ペアワイズ相異性、およびカーネル範囲境界。ライブクロックリーダーは保留中です。 |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — 各 pthread は 1 つの保護されたネイティブページを先行させた制御ブロックを所有します。`guard_page_size()` は libSystem が報告するページサイズを返します。生成とルックアップは、クリーンアップまたはスレッド終了まで呼び出しスレッド上で有効な生ポインタを公開します。`get_tid_fast()` はそのマッピングからキャッシュされたカーネルスレッド ID を読み取ります。初期化前およびクリーンアップ後は `None` を返します。コンテキストスロットのゼロは空のバインディングを表します。適合性スイートはページサイズ、スロットと深さの上限、および `SysTlsError` の 8 つのバリアントをカバーしています。 |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — `DarwinIoDriverError` および `DarwinIoOpKind` バリアント、`from_errno`、`is_retryable`、および `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`。レディネスは実際のパイプ、ワンショットタイマー、および拒否された登録を用いて検査されます。 |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — `libsystem`、`mach`、`errno`、`tls`、`io`、`thread`、`time` にわたるアンブレラパスの同値性。 |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11`（Darwin の `35` とは異なる）、`EWOULDBLOCK≡EAGAIN`、低位 POSIX `1..=30` シーケンスの相異性、および述語の互いに素性。 |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*`（`1`/`2`/`4`）、Linux 固有の `MAP_*`（`MAP_ANON=0x20`、`MAP_ANONYMOUS≡MAP_ANON`）、およびペアワイズ相異性。 |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — Linux クロック ID（`REALTIME=0`、`MONOTONIC=1`、`BOOTTIME=7`、`TAI=11`）およびペアワイズ相異性。 |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — `AT_*` 補助ベクタ定数（`NULL=0`、`PAGESZ=6`、`RANDOM=25`、`SYSINFO_EHDR=33`）および連続する UID/EUID/GID/EGID ID。 |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — `CLONE_*` フラグ（`VM=0x100`..`NEWPID=0x20000000`）、`SIGCHLD=17`、およびペアワイズの 2 のべき乗互いに素性。ライブ `clone(2)` は保留中です。 |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — `arch_prctl` 操作（`SET_GS=0x1001`..`GET_GS=0x1004`）、`TLS_ALIGN=64`、`STACK_GUARD_MAGIC`、および `MAX_CONTEXT_SLOTS=256`。ライブ TCB は保留中です。 |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — `io_uring` `SETUP` / `ENTER` / `REGISTER` 定数およびビットフラグ。ライブ `io_uring` リングは保留中です。 |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — アーキテクチャ非依存の ABI 定数（`TIOCGWINSZ`、`fcntl` 操作、`FD_CLOEXEC`、`O_NONBLOCK`、wait フラグ、futex 操作）。`SYS_*` 番号および生の `syscall6` は保留中です。 |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — aarch64 `SYS_*` 番号（`READ=63`、`WRITE=64`、`CLOSE=57`、`OPENAT2=437`、連続する read/write ブロック、`SYS_FSYNC+1=SYS_FDATASYNC`）。x86_64 の値はゲートされています。 |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — `PROT_*`/`MAP_*` の互いに素性、`MAP_ANON≡MAP_ANONYMOUS`、`errno` 分類、`CLOCK_*` 相異性、およびクロスプラットフォーム分岐チェック。AOT 検証には Linux ターゲット（`@cfg(target_os="linux")`）が必要です。 |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — `BpfError` 8 バリアント ADT（`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`）、`Display`、`Eq` 法則、集約ファネル、および errno 対応エラークラスディスパッチ。 |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — 純粋 Verum 製 `SYS_BPF` マップローダ。`MapType` 判別子の単射性とワイヤタグ、`MapConfig` 境界、ディスクリプタフィールド、および結果/値バッファ形状がカバーされています。ライブの `bpf(2)` システムコール CRUD には BPF 権限を持つ Linux ホストが必要です。 |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — 純粋 Verum 製 `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` プログラムローダおよびアタッチャ（x86_64 および aarch64 UAPI `<linux/bpf.h>`、libc ゼロ、C シムゼロ）。`ProgramType` および `AttachType` 判別子、バイトコードとディスクリプタのラウンドトリップ、相異なるリンク/プログラム fd、ライセンスフィールド、および検証器/エラー結果形状がカバーされています。ライブのロードとアタッチには Linux ホストが必要です。 |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — アンブレラ再エクスポートのデータ契約および純粋 Verum による XDP / TC / ソケットフィルタ / トレースポイント / kprobe / cgroup のプログラム、マップ、リンクの組み立てがカバーされています。ライブの `load_program`、アタッチ、およびマップ操作には Linux ホストが必要です。 |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — 4 つの重要度ドメインすべてにわたる `NTSTATUS` 定数、重要度ビットディスパッチ（`is_success` / `is_information` / `is_warning` / `is_error`）、ビットフィールドアクセサ（`code` / `facility` / `status_code`）、`to_win32_error`、`name()`、およびリトライ/未検出/アクセス拒否分類器。 |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — Win32 定数（`MEM_*`、`PAGE_*`、`FILE_*`、`CREATE_*`、`OPEN_*`、`ERROR_*`、`WAIT_*`、標準ハンドル、`TLS_OUT_OF_INDEXES`）およびビットマスクの互いに素性。FFI バインディング（`CreateFileW`、`ReadFile`、`WaitForSingleObject`、…）は Windows ランナーへ保留中です。 |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — `Handle` ニュータイプ、`OBJ_*` オブジェクト属性フラグ、標準および `FILE_*` アクセスマスク定数、および `NtCreateFile` ディスポジションコード。`Nt*` FFI バインディングは Windows ランナーへ保留中です。 |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`、`CONTEXT_STACK_DEPTH=8`、`TCB_MAGIC`、スタック/ガードページ定数、および `Display` を備えた `WindowsTlsError` 8 バリアント ADT。TCB 割り当てと `TlsAlloc` は Windows ランナーへ保留中です。 |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — 時間スケール定数、`WINDOWS_EPOCH_OFFSET`、および `WindowsDuration` の算術と変換。`WindowsInstant`（`QueryPerformanceCounter`）、`sleep`、および `system_time` は Windows ランナーへ保留中です。 |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`、`Once` 状態定数、および `message()` を備えた `WindowsThreadError` 11 バリアント ADT。ライブスレッド/同期プリミティブは Windows ランナーへ保留中です。 |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — Windows ソケット定数（`AF_INET6=23`、`SOL_SOCKET=0xFFFF`、`SO_ERROR=0x1007`、`INVALID_SOCKET`）および `WindowsSockaddrIn` / `WindowsSockaddrIn6` レイアウト。`ws2_32.dll` FFI バインディングは Windows ランナーへ保留中です。 |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`、タイムアウト定数、および `WindowsIoToken` ラウンドトリップ。`IocpDriver` および非同期 I/O 操作は Windows ランナーへ保留中です。 |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Windows サブモジュール全体にわたるアンブレラ到達可能性と値保持 — 文書化されたすべての再エクスポート（NtStatus + STATUS_* / kernel32 Handle 定数 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / TLS 定数 / 時間スケール階層 / winsock POSIX 互換分岐カタログ）がコンパイル時に解決され、実行時に期待値を生成します。 |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — ユニット、プロパティ、統合、回帰の各スイート。`BumpAllocator` バンプ算術（アラインメント丸め、連続割り当て、OOM センチネルによる 0 返却、リセットセマンティクス）＋ `used() + remaining() == capacity()` 不変条件＋残量の単調減少＋バッファベースに対するアラインメント契約＋ OOM がオフセットを進めないことの欠陥クラスピン留め。正およびゼロ容量にわたる `RingBuffer` の空/満杯/len 不変条件。`PanicAction` 3 バリアント網羅ディスパッチ。統合: `Maybe<Int>` OOM ファネル＋ブートローダ構造体テーブルパターン＋ 2 つの独立アロケータの共存＋ `List<Int>` ポインタ収集の昇順。Volatile MMIO push/pop および `@cfg(runtime="embedded")` ゲートパス（`set_panic_action` / `embedded_panic` / `Custom` ハンドラ）は言語レベルの組み込み適合性スイートでカバーされています。 |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — ユニット、プロパティ、統合、回帰の各スイート。Int/Text/Bool/Int.max/Int.min 境界にわたる block_on 恒等性、3 つの関数形状にわたる spawn_sync インライン実行恒等性、SyncChannel<T> の 2 状態ライフサイクル（Empty → Full(T) → Empty）＋ Full 時の send が既存値を保持すること（欠陥クラスピン留め）＋ Empty 時の recv が None であること＋ N サイクル交互実行で Empty へ戻ること、Int ドメインにわたる NoOpMutex<T> ペイロード恒等性スイープ＋ lock/unlock による値保持。統合: List<Int> をアキュムレータへドレインし受信値を List へ回収し戻す SyncChannel プロデューサ/コンシューマパイプライン＋ 8 サイクル再送パターン、NoOpMutex<IntPair> カスタムレコードペイロード。`@cfg(runtime="none")` ビルドモードゲート検証とコンパイル時の `select`/チャネル拒否は別途追跡されています。 |
| `mod.vr` (umbrella)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — `PAGE_SIZE`、`MAX_CONTEXT_SLOTS`、`CONTEXT_STACK_DEPTH`、`USIZE_BITS`、および再エクスポートされた型（`OSError`、`Fd`、`MemoryRegion`、`BarrierKind`、`MemoryFlags`、`InitError`、`TimeSpec`、`SysContextError`、`MemProt`、`SysMemoryOrdering`、`MapFlags`）にわたるアンブレラ再エクスポートのパス同値性と定数不変条件。プラットフォーム条件付き再エクスポート（`linux`/`darwin`/`windows`）および `@cfg(runtime=*)` マウントにはターゲット固有の検証が必要です。 |

---


## ビットフィールドと MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — ビット操作プリミティブ {#core-sys-bitfield-bit-manipulation-primitives}

> **ステータス: partial**.
>
> 8 つのフリー関数に加えて `field_mask` と `USIZE_BITS` が `core/sys/bitfield.vr` に定義され、`core/sys/mod.vr`（`bitfield.{...}`）を通じて再エクスポートされています。実装は `pure`、`@inline(always)` であり、文書化された `width == 0` および `width >= USIZE_BITS` の境界を除いて分岐がありません — 単相化の下では各呼び出しが 1〜2 個の CPU 命令に降下し、引数がコンパイル時定数であれば畳み込まれます。
>
> `--interp` 下では、ユニット、プロパティ、統合、回帰の各スイートがモジュール横断のフリー関数呼び出しとビットフィールドのラウンドトリップをカバーしています。厳格な AOT では、アンブレラ経由のビットフィールド再エクスポート（`mount core.sys.{extract_bits}` など）および `USize` 値に対するビット単位 NOT（`!mask`）がクリーンにコンパイルされます。より広範な AOT スイートのパリティは別途追跡されています。

#### 正規の API サーフェス {#canonical-api-surface}

すべての操作は `USize` 上で動作します — これは `BitfieldElement` プロトコルの `to_bits / from_bits` 共通語彙と対になるプラットフォームネイティブのビットフィールドワードです。64 ビットターゲット上では LLVM ローワリングは `UInt64` とビット単位で同一であり、32 ビット組み込みターゲット上では `USize` は 32 ビットへ狭まり、操作もそれに追随します。

```verum
mount core.sys.bitfield;

// --- ビット幅定数 -----------------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- 単一ビット操作 ---------------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- マスク操作 -------------------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- フィールド操作 ---------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### 境界テーブル {#boundary-table}

`N = USIZE_BITS` とします。すべてのフィールド操作は境界ケースをホットパスから外に出すことで、ホスト命令セットの癖にかかわらず `0..=N` 全体に対して全域（total）となるようにしています。

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value`（フィールドなし、変更なし） | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N`（全幅） | `value`（全ビットそのまま読み取り） | `bits`（全ビット上書き） | `!0`（全ビット 1） |

`width >= USIZE_BITS` の分岐切り出しが存在するのは、LLVM が `N >= bit_width` のときの `shl ?, N` を poison と定義しているためです。x86_64 のシリコンではさらにシフトカウントを `N-1` にマスクするため、「全ビット 1」ではなく `1 << 0 = 1` が生成されてしまいます。この切り出しがなければホットパス式は境界で未定義動作（UB）を引き起こしますが、これがあることであらゆる呼び出しが定義済みとなります。

#### 代数法則 {#algebraic-laws}

各操作は代数的契約を持ちます。

| 操作 | 法則 |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **べき等性（Idempotent）**: 同じマスク/インデックスで 2 回適用しても 1 回適用した場合と同じになります。 |
| `toggle_bit` | **自己逆元（Self-inverse）**: `toggle_bit(toggle_bit(v, n), n) == v`。 |
| `extract_bits ∘ insert_bits` | **ラウンドトリップ**: 任意の `o + w ≤ USIZE_BITS` に対して `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)`。 |
| `field_mask` | **非交和（Disjoint-union）**: `o + w + k ≤ USIZE_BITS` のとき `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`。 |
| `insert_bits` | **隣接フィールドの独立性**: `[o, o + w)` の外側にあるすべてのビットを変更しません。 |
| `test_bit` ↔ `extract_bits` | すべての `n < USIZE_BITS` に対して `test_bit(v, n) == (extract_bits(v, n, 1) == 1)`。 |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)`（単一ビット形式は単位マスクに特化したマスク形式です）。`clear_bit` ↔ `clear_bits` も同様です。 |

#### 呼び出し側の契約（実行時チェックなし） {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  *_bit 操作に対して
offset + width <= USIZE_BITS    *_bits / extract / insert に対して
width <= USIZE_BITS             field_mask / extract / insert に対して
```

これらに違反すると、基底のシフトの LLVM-poison 値が暗黙に生成され、後続の計算は定義済みではあるものの無意味な値のままとなります。ビットフィールドコード生成の呼び出し箇所では周囲の `@bits(N)` アノテーションからこれらの不変条件を証明できるため、実行時チェックは純粋なオーバーヘッドになってしまいます。

#### 例 — パックされたセンサーサンプル {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16 ビットのパックされたサンプル: 4 ビットチャネル | 12 ビット値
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

#### `BitfieldElement` および `Bitfield` プロトコル {#bitfieldelement-and-bitfield-protocols}

これらのプロトコルはコンパイラ生成の `@bitfield` 型の基盤となります（下記の `@bitfield` 属性を参照してください）。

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

コンパイラは `@bitfield` が付与されたあらゆる型に対して `Bitfield` を自動導出します。ビットフィールドの各フィールドには 1 つの絶対的な制約があります: アドレスを取得することはできません（`&field` は禁止されています）。合計ビット数はバイト境界に揃える必要があります（または明示的な `@padding` を使用します）。

#### `@bitfield` 属性と導出型 {#bitfield-attribute-and-derived-types}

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

コンパイル時検証ヘルパー（`@bitfield` ローワリングで使用されます）:

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### 既知の制限 {#open-defects}

モジュールをまたいで定数や未修飾バリアントをインポートする呼び出し側に影響する言語レベルの制限が 2 つあります。

| 領域 | 制限 | 回避策 |
|---|---|---|
| 選択的な `public const` マウント | `mount X.{public_const}` はコード生成用に定数名を登録しないため、未定義変数エラーを報告します。 | モジュール修飾アクセス（`mount X; X.CONST`）を使用します。 |
| AOT 下での return 式内の未修飾バリアント | AOT コンパイルにおいて、return 式内の未修飾バリアントに対して `undefined variable: <VariantName>` が報告されることがあります。 | バリアントを型名で修飾します（例: `Resolution.RsSeconds`）。 |

### MMIO — メモリマップド I/O {#mmio-memory-mapped-i-o}

```verum
// モードはハードウェアが許可する操作を示すものであり、アクセスの順序付けを
// 示すものではありません — すべての MMIO アクセスは構成上 volatile です。
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// モードを保持するのではなく型パラメータとして持つ `MmioRegister`。
// コンパイル時にアドレスから構築されます。
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// core.intrinsics.lowlevel.mmio より、ここで再エクスポートされます。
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

後続のメモリ操作がレジスタ読み取りの後に続く必要がある場合は `volatile_load_acquire` を使用してください。先行する操作がレジスタ書き込みの前に完了している必要がある場合は `volatile_store_release` を使用してください。`core.sys.mmio` は `barrier` の呼び出し用に `BarrierKind` もエクスポートしています。現在の `barrier` のホスト実装は空の本体となっています。

### 割り込み {#interrupts}

`core.sys.interrupt.InterruptCell<T>` は 1 つの値を格納します。`try_with` に渡される同期コールバックはその値の所有権を受け取り、`(replacement, result)` を返します。セルは置換値を格納し、`Result.Ok(result)` を返します。結果値は呼び出し側から独立して提供された値を借用できます。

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

再帰呼び出しや別の呼び出し元が同じセルを更新しようとすると、即座に `Result.Err(InterruptCellError.Busy)` を受け取ります。コールバックが巻き戻し（unwind）を起こすと、ガードがセルを解放し、後続のアクセスは `InterruptCellError.Poisoned` を返します。セルへの排他アクセスを持つ呼び出し側は `get_mut()` を使用して `Result<&mut T, InterruptCellError>` を取得できます。`InterruptCellError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。

`with_disabled` は `CriticalSection` 内で同じ更新を適用します。そのガードは、ハードウェア割り込みマスクを実装するターゲット上でローカル割り込みマスクを保存および復元します。ホスト環境プロセスでは、オペレーティングシステムがそのマスクを制御し、セルのロックが更新をシリアライズします。

---

## 権限ゲーティング {#permission-gating-12-p3-2}

すべての生システムコール組み込み関数（`syscall0..=syscall6`、`IntrinsicCategory.Syscall`）は `IntrinsicHint.RequiresPermission` マーカー付きで登録されます。コード生成はこのマーカーを参照し、組み込み関数本体の前に `__permission_check(scope, target) -> Result<(), PermissionDenied>` ゲートを挿入するため、拒否リストに登録されたコンテキスト（サンドボックス化されたスクリプト、ケイパビリティが減衰されたサブルーチン）は暗黙の OS リソースアクセスではなく型付きの拒否を受け取ります。

このマーカーは組み込み関数レジストリレベルで 2 つのピン留めチェックによって強制されます。

- すべての `Syscall` カテゴリ組み込み関数はこのヒントを持ちます。ヒントなしで新しく追加されたものはレジストリ構築時に明確に失敗します。
- たまたま `IoEffect` を持つ `Time`、`Platform`、`Logging` の組み込み関数は、`RequiresPermission` を持っては**なりません**。これらをゲートすると、セキュリティ上の利点がないにもかかわらず（呼び出し側制御のリソースターゲットが存在しないため）、すべての `print()` と `monotonic_nanos()` が権限ルータを通過することになってしまいます。

コード生成側の権限チェック挿入（`(scope, target)` ごとのキャッシングを含む）はローワリングで無効になっています。

## プラットフォーム固有モジュール {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// 直接 6 引数システムコール（x86_64 `syscall` / aarch64 `svc #0`）
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// 共通システムコールラッパー
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// プロセス
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// 同期と時刻（core.sys.linux.thread 内の正規 futex API）
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// I/O ドライバ (core.sys.linux.io)
// IoUringDriver, EpollDriver

// 同期プリミティブ (core.sys.linux.thread — futex ベース)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### 純粋 Verum 製 Linux eBPF ローダ（`core.sys.linux.bpf`） {#linux-ebpf-loader}

`core.sys.linux.bpf`（`mod.vr`、`error.vr`、`map.vr`、`program.vr`）は、x86_64 および aarch64 の `<linux/bpf.h>` UAPI に準拠した生の `SYS_BPF`、`SYS_PERF_EVENT_OPEN`、および `SYS_IOCTL` システムコールを通じて、Linux eBPF プログラムのロード、マップ CRUD、およびアタッチを libc ゼロ・C/C++ シムゼロの純粋な Verum で直接実装しています。

| サブモジュール | 型 | 関数 |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// libSystem.B.dylib FFI と OS エントロピーラッパー
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Mach VM プリミティブ
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Windows の標準ストリームは、`GetStdHandle` を用いて `FileDesc.STDIN`、`FileDesc.STDOUT`、および `FileDesc.STDERR` を解決します。その他のファイルディスクリプタは既存の Win32 ハンドルを保持します。同期的な読み取りおよび書き込みはバイトバッファを `ReadFile` または `WriteFile` に渡し、Windows が提供するバイト数を報告します。ファイル終端（EOF）または壊れたパイプ（broken pipe）に遭遇した読み取りは 0 バイトを返します。

`core.sys.windows.kernel32` はシステム呼び出し規約を用いて `kernel32.dll` から `GetStdHandle`、`GetLastError`、`ReadFile`、および `WriteFile` をインポートします。また、`CreateFileW`、`VirtualAlloc`、`VirtualFree` などのファイルおよび仮想メモリ API も宣言します。`NtCreateFile` などのネイティブファイル API は `core.sys.windows.ntdll` で宣言されています。Windows の I/O 完了ポートドライバは `core.sys.windows.IocpDriver` として利用可能です。

Winsock2 ネットワーキング（`ws2_32.dll` に裏打ちされた `core.sys.windows.winsock2`）は `core.sys.windows` から再エクスポートされています。接続、アドレッシング、およびデータグラムのヘルパーは POSIX 互換エイリアス（`socket`、`connect`、`bind`、`listen`、`accept`、`accept4`、`send`、`recv`、`sendto`、`recvfrom`、`shutdown`、`getsockname`、`getpeername`）を使用しますが、ソケット I/O とティアダウンは明示的な `winsock_read`、`winsock_write`、および `winsock_close` という名前でのみ公開されています — `core.sys.windows` はモジュールを跨いだファイル／ハンドル操作のシャドウイングを避けるため、意図的にベアな `read`、`write`、および `close` エイリアスを省略しています。

---

## 代替ランタイム {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// 呼び出し側が提供する静的バッファ上のバンプアロケータ（ヒープなし）
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // OOM 時は 0
alloc.reset();                   // O(1) でオフセット 0 にリセット

// 固定容量リングバッファおよびヒープ不使用のパニック動作 (Halt | Reset | Custom)
```

### `no_runtime`（`@cfg(runtime = "none")` または `@cfg(runtime = "embedded")`） {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// ベアメタル / ブートローダビルド向けの同期的 async-to-sync スタブ:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — 単一要素の同期バッファ
// NoOpMutex<T> — シングルスレッド用のノーオペレーションロック
```

---

## 相互参照 {#cross-references}

- **[mem](/ja/docs/stdlib/mem)** — `os_alloc` がセグメントアロケータへメモリを供給します。
- **[io](/ja/docs/stdlib/io)** — ファイル操作は `sys.file_ops` を経由して呼び出されます。
- **[net](/ja/docs/stdlib/net)** — TCP/UDP は `sys.net_ops` および IO エンジンを使用します。
- **[async](/ja/docs/stdlib/async)** — エグゼキュータはレディネス監視に IO エンジンを使用します。
- **[intrinsics → runtime](/ja/docs/stdlib/intrinsics)** — 低水準の時刻、TLS、システムコール組み込み関数です。
