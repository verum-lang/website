---
sidebar_position: 3
title: sys
description: Bootstrap kernel V-LLSI — syscall langsung, mesin I/O, abstraksi platform.
status: partial
status_detail: "Pengikatan syscall platform, jembatan waktu/proses/memori OS, dan abstraksi V-LLSI memiliki cakupan interpreter dan natif berstatus partial di Linux, macOS, serta Windows; modul tertanam dan tanpa-runtime bergerbang-build dan diuji secara terpisah."
locale: "id"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/id/docs/stdlib/sys"
---

# `core.sys` — Bootstrap kernel V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` adalah antarmuka sistem operasi tingkat paling rendah yang digunakan oleh
modul tingkat lebih tinggi seperti `io`, `net`, `async`, dan `mem`.

**V-LLSI** = Verum Low-Level System Interface (Antarmuka Sistem Tingkat Rendah Verum). Batas runtime AOT yang dihasilkannya adalah:

- **Linux**: instruksi `syscall` / `svc #0` langsung melalui `syscall_raw`.
- **macOS**: ABI stabil Apple melalui `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: alokator bump, tanpa syscall, stub untuk async.

Hal-hal tersebut merupakan persyaratan untuk kode yang dihasilkan, bukan klaim bahwa
setiap jalur AOT saat ini sudah sepenuhnya sesuai. Interpreter host dapat menggunakan
libc/pustaka sistem, dengan tetap tunduk pada portabilitas CLI dan semantik API yang konsisten. Lihat
[Status AOT tanpa libc dan batas kompatibilitas host](/id/docs/architecture/no-libc-architecture).

Sebagian besar kode pengguna tidak pernah mengimpor `sys` secara langsung. Halaman ini ditujukan bagi
penulis runtime, penulis driver, dan insinyur kernel.

### Memilih permukaan `core.sys` {#choosing-a-sys-surface}

| Tujuan | Utamakan | Catatan |
|---|---|---|
| I/O berkas, proses, waktu, atau soket yang portabel dalam aplikasi | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | API tingkat lebih tinggi yang dibangun di atas `core.sys` dengan ergonomi portabel |
| Deskriptor tingkat rendah portabel, galat, dan operasi OS terbungkus | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | `FileDesc`, `OSError` / `OSErrorKind`, `IOVec`, dan abstraksi multiplexer lintas platform |
| Syscall spesifik platform, API Mach/Win32, atau eBPF Linux | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | Dibatasi oleh `@cfg(target_os = "...")`; periksa cakupan platform di bawah |
| Bare-metal, firmware, register MMIO, atau target tanpa-runtime | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Dikecualikan dari bake host bawaan; diaktifkan di bawah profil bare-metal/tertanam |

## Mulai cepat {#quick-start}

Klasifikasikan kode galat OS target mentah menjadi nilai `OSErrorKind` yang portabel dan bungkus deskriptor berkas mentah ke dalam `FileDesc`:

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

### Pelapisan cincin {#ring-layering}

| Submodul | Cincin | Peran |
|---|---|---|
| `core.sys` (payung, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Cincin 1 (`platform`, kohesif)** | Batas syscall OS, ABI, TLS, dan perangkat keras (kohesif dengan `core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`). |
| `core.sys.interrupt` | **Cincin 2 (`data`)** | Pembungkus `InterruptCell<T>` dan `CriticalSection` yang dibangun di atas `core.sync`. |
| `core.sys.signal` | **Cincin 3 (`runtime`)** | ADT `Signal`, disposisi, `SignalFlag`, `SignalRegistration`, dan dispatch sinyal pekerja asinkron (`core.signal` dibangun langsung di atas modul ini). |

| Area | Berkas |
|---|---|
| Tipe umum & taksonomi galat | `common.vr`, `error.vr` (`OSErrorKind`) |
| Alias bilangan bulat FFI C-ABI | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Binding syscall mentah | `core/intrinsics/runtime/os.vr` (lokasi kanonis; `core/sys/raw.vr` tidak lagi ada). |
| Operasi terbungkus | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (masing-masing melakukan mount intrinsik mentah dari `core.intrinsics.runtime.os.{...}`). |
| Pembuatan proses native aman-fork | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| Abstraksi I/O & pemantauan FS | `io_engine.vr`, `fs_watch.vr` |
| Inisialisasi | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Sinyal | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Kontrol perangkat keras | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Penguncian berkas rentang-bita | `locking/mod.vr` (RAII afine `LockHandle`) |
| Persistensi aman-kerusakan | `durability.vr` (`full_fsync`, `sync_directory`) |
| Runtime alternatif | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — pemuat peta+program eBPF Verum murni langsung di atas `SYS_BPF`, `SYS_PERF_EVENT_OPEN`, dan `SYS_IOCTL`). Mendukung x86_64 dan aarch64 — nomor syscall khusus arsitektur berada di `arch.vr` dan diekspor ulang oleh `syscall.vr`; syscall lawas khusus x86_64 (`open`, `stat`, `mkdir`, …) dibatasi di balik `@cfg(target_arch="x86_64")`, dengan varian `*at` portabel (`openat`, `newfstatat`, `mkdirat`, …) tersedia di kedua arsitektur. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Cakupan platform {#platform-coverage}

`core.sys` adalah lapisan paling bawah di dalam pustaka: pembungkus tipis di atas
sistem operasi, yang dibatasi per platform. Apa yang tersedia bagi Anda bergantung pada
platform target build Anda, dan kesenjangan antarplatform cukup lebar
untuk perlu diperhitungkan sejak awal.

Payung `core.sys` bersama seluruh modul platform Linux (`core.sys.linux.*`) dan
Windows (`core.sys.windows.*`) lolos penerimaan sumber pada
target triple masing-masing (`@cfg(target_os = "linux")` dan
`@cfg(target_os = "windows")`); perilaku runtime pada host target dilacak
secara terpisah per modul di bawah ini.

:::caution{title="Cakupan bersifat spesifik terhadap modul dan target"}

Tabel di bawah merangkum audit modul yang tercatat; tabel tersebut bukan merupakan validasi ulang
lintas platform yang baru. Baca setiap baris bersama halaman modul dan
audit tertautnya. Rangkaian pengujian interpreter yang lulus tidak membuktikan dukungan native maupun
Windows. Secara khusus:

* Binding syscall Windows (`core.sys.windows.*`) serta pembungkus direktori
  dan path lebar `core.io.file` / `core.io.fs` lolos penerimaan sumber
  `@cfg(target_os = "windows")`, tetapi perilaku runtime pada host Windows
  masih belum terverifikasi di CI. Lihat [I/O berkas](./io.md) untuk detailnya.
* Sejumlah permukaan `core.sys` hanya dapat dijangkau melalui
  interpreter; jalur ahead-of-time untuk program yang melakukan mount
  submodul pustaka standar adalah persoalan terpisah yang tidak dijawab oleh
  halaman ini.

:::

## Tipe umum {#common-types}

`OSError` mengekspos data kegagalan platform mentah melalui field publik `code` dan
`message`. `OSError.from_code(code)` membangun galat dari kode native;
`OSError.new(code, message)` mempertahankan pesan diagnostik yang diberikan.
`kind()` mengembalikan kategori `OSErrorKind` untuk target kompilasi. Tipe
kategori tersebut tersedia dari `core.sys.error` dan `core.sys.common`.

Klasifikasi menggunakan konstanta errno Linux, errno macOS, atau WinError Windows,
termasuk galat Winsock di domain Windows. Bilangan bulat yang sama dari sistem yang
berbeda tidak selalu berarti kegagalan yang sama. `would_block()` dan `interrupted()`
menggunakan klasifikasi khusus target ini. Kode yang tidak dikenali, serta target
tanpa tabel klasifikasi yang dideklarasikan, menghasilkan `OSErrorKind.Unknown`; kode
`Int` asli dan pesannya tetap tersedia. Teks diagnostik tidak
menentukan kategorinya.

| Tipe | Arti |
|------|---------|
| `OSError` | `code: Int` dan `message: Text` native, dengan klasifikasi portabel melalui `kind()`. |
| `FileDesc` | Tipe berbeda (distinct type) yang membungkus deskriptor berkas `Int`. |
| `IOVec` | Alamat dan panjang penyangga bita untuk I/O bervektor. |
| `PageSize` | Alias dari `USize`. |
| `MemProt` | Izin baca, tulis, dan eksekusi. Gunakan `NONE`, `READ`, `READ_WRITE`, `READ_EXEC`, atau `READ_WRITE_EXEC` pada `MemProt`. |
| `MapFlags` | Bendera berbagi dan penempatan. `MapFlags.PRIVATE_ANON` membuat pemetaan anonim privat. `MapFlags.SHARED` berbagi pemetaan berbasis berkas. |
| `SysMemoryOrdering` | Enum pengurutan memori tingkat rendah di `core.sys.common`, diekspor ulang sebagai `core.sys.SysMemoryOrdering` (sengaja diberi awalan agar tidak menutupi `core.sync.atomic.MemoryOrdering`). |

### Taksonomi galat OS portabel — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` mengklasifikasikan kode galat OS target mentah (`errno` di Linux/macOS, Win32/Winsock `WinError` di Windows) ke dalam enum 15-varian `OSErrorKind` tanpa mencampuradukkan tabel numerik lintas platform:

| Varian | Linux / macOS `errno` | Windows `WinError` / Winsock |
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
| `Unknown` | Kode lain atau target tak dideklarasikan | Kode lainnya |

### Alias bilangan bulat C-ABI — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

Setiap blok `extern` di `core/sys/{linux,darwin,windows}` menggunakan newtype tuple C-ABI terikat-lebar dari `core.sys.cabi` alih-alih `Int` 64-bit alami Verum, guna mencegah ketidakcocokan ABI di batas FFI:

| Tipe Verum | Tipe dasar | Tipe C / POSIX | Penggunaan umum |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | Deskriptor berkas, nomor sinyal, `errno`, bendera |
| `CUInt` | `(UInt32)` | `unsigned int` | Hitungan dan bendera tak bertanda |
| `CLong` | `(Int)` | `long` (POSIX 64-bit) | `time_t`, long selebar register natif |
| `CULong` | `(UInt)` | `unsigned long` (POSIX 64-bit) | `ino_t`, `nlink_t`, ukuran |
| `CSize` | `(USize)` | `size_t` | Panjang penyangga, ukuran alokasi |
| `CSSize` | `(Int)` | `ssize_t` | Hitungan kembalian `read`/`write`/`recv`/`send` (`-1` saat galat) |
| `COff` | `(Int)` | `off_t` | Offset `lseek` dan `mmap` |
| `CMode` | `(UInt32)` | `mode_t` | Bit mode `open`/`chmod`/`mkdir` |
| `CPid` | `(Int32)` | `pid_t` | ID proses dan utas (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | ID pengguna dan grup |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | Panjang alamat `bind`/`connect`/`accept`/`getsockopt` |
| `CFd` | `(Int32)` | fd POSIX (`int`) | Alias fd mentah universal; sentinel `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Konstanta {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // gunakan core.sys.page_size() untuk ukuran halaman OS saat runtime
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## Pembantu berkas & keacakan lintas platform — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Pembungkus syscall agnostik-platform yang melakukan dispatch ke `sys.linux` /
`sys.darwin` / `sys.windows` di bawah satu tanda tangan tunggal. Ini adalah
bentuk yang benar-benar dipanggil oleh modul stdlib Verum murni (`core.database.sqlite`,
`core.security.aead`, `core.io.file`).

```verum
// I/O berkas — semuanya posisional, tidak mengubah offset fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Metadata berkas
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Ketahanan (durability)
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC di macOS, fsync di Linux (data_only_fsync memanggil fdatasync)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Kunci berkas advisori rentang-bita (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Keacakan kriptografis — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Semua pembungkus membawa `IntrinsicHint.RequiresPermission`; pembatasan
kapabilitas diberlakukan oleh konteks pemanggil dan pemeriksaan kapabilitas
kompilator. Galat berbentuk **`OSError` bertipe** dengan kode platform mentah
ditambah pesan terlokalisasi.

`random_bytes(buf)` mengisi `buf` dari CSPRNG platform: syscall `getrandom(2)` langsung
yang mencoba ulang `EINTR` di Linux, `core.sys.darwin.libsystem.safe_getentropy`
dalam potongan 256 bita di macOS, dan `BCryptGenRandom` di Windows.
`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` melakukan dispatch
melalui `@intrinsic("sys_getentropy", buf, len)` baik di Tingkat 0 maupun AOT Tingkat 1,
memvalidasi `0 <= len <= 256` dan `buf` non-null untuk `len > 0`. Di AOT Tingkat 1,
`verum_sys_getentropy` mengambil entropi OS sesuai target-triple — Darwin `getentropy`
dengan `__error`, loop syscall inline `SYS_GETRANDOM` langsung Linux yang mencoba ulang
`-EINTR`, Windows `ProcessPrng`, dan `-ENOSYS` pada target yang tidak didukung — tanpa
cadangan pengisian-nol (zero-fill) dan tanpa libc di luar ABI OS yang terdokumentasi.

## Perataan halaman {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## Memori OS {#os-memory}

Alokasi OS langsung lintas platform di `core.sys.common` (didukung oleh `mmap` /
`VirtualAlloc`, melewati CBGR):

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

Fungsi-fungsi ini menopang alokator segmen di `mem`. Panggilan proteksi dan
advisori khusus platform (`mmap`, `munmap`, `mprotect`, `madvise` di Linux/Darwin;
`VirtualAlloc`, `VirtualFree`, `VirtualProtect` di Windows) berada di
`core.sys.linux.mem`, `core.sys.darwin.libsystem`, dan
`core.sys.windows.kernel32`.

---

## Utas dan TLS {#threads-and-tls}

Pembantu utas dan CPU lintas platform yang diekspor dari `core.sys`:

```verum
public fn get_thread_id() -> UInt64          // TID native OS (core.sys.common)
public fn num_cpus() -> Int                  // jumlah CPU online (core.sys)
```

Pembuatan utas OS dan sinkronisasi tingkat rendah berada di modul khusus target:

| Modul platform | Tipe utas & pembantu | Tipe sinkronisasi |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (alias untuk `LinuxThread`), `ThreadFn`, `ThreadError`, `spawn` (diekspor ulang oleh `core.sys` sebagai `spawn_thread`), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (alias untuk `DarwinThread`), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (alias tanpa awalan `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` diekspor ulang oleh `core.sys.windows`) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (penyimpanan lokal utas) {#tls-thread-local-storage}

Modul bootstrap TLS per platform (`core.sys.linux.tls`, `core.sys.darwin.tls`,
`core.sys.windows.tls`) mengelola blok kontrol per utas (`ThreadControlBlock`
/ `DarwinThreadControlBlock` / `WindowsThreadControlBlock`) melalui `init_main_thread_tls`, `create_thread_tls`,
`cleanup_thread_tls`, `get_current_tcb`, `get_tid_fast`, dan
`check_stack_guard`, ditambah operasi slot konteks per utas (`ctx_get`,
`ctx_set`, `ctx_clear`, `ctx_push`, `ctx_pop`). Di Linux, `core.sys.linux.tls`
membaca dan menulis field TCB melalui intrinsik TLS runtime tingkat rendah
(`tls_read_ptr`, `tls_write_ptr`, `tls_read_i32`, `tls_write_i32`,
`tls_read_usize`, `tls_write_usize`).

---

## Sistem konteks (penyimpanan V-LLSI) {#context-system-v-llsi-storage}

Sistem `using` / `provide` dinamis menyimpan binding-nya di slot konteks TLS
per utas (`MAX_CONTEXT_SLOTS = 256`, `CONTEXT_STACK_DEPTH = 8`), yang didukung oleh
intrinsik slot dan frame VBC/AOT (`ctx_slot_get_pointer`,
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

Kode pengguna berinteraksi dengan ini melalui `provide` / `using` — lihat
[Bahasa → sistem konteks](/id/docs/language/context-system).

### `core.sys.context_ops` — permukaan mentah TLS + DI V-LLSI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Pembungkus tipis di `core.sys.context_ops` berada satu lapisan di bawah API
`ctx_*` bertipe di atas. Mereka menerima slot atau `type_id` mentah berkunci `Int`
dan meneruskannya langsung ke intrinsik interpreter / AOT yang mendasarinya.
Gunakan permukaan ini hanya dari kode implementasi runtime; kode pengguna
sebaiknya menggunakan keluarga `ctx_*` bertipe.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // batas atas arena per-utas V-LLSI

public fn tls_get(slot: Int) -> Int                    // baca slot TLS
public fn tls_set(slot: Int, value: Int)               // tulis slot TLS

public fn context_provide(type_id: Int, value: Int)    // dorong (push) nilai DI
public fn context_get(type_id: Int) -> Int             // provide terbaru untuk type_id
public fn context_end(type_id: Int)                    // keluarkan (pop) provide terbaru

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // keluarkan puncak (Tingkat 1 memanggil callback)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // pangkas tumpukan hingga depth
```

#### Kontrak Tingkat 0 vs Tingkat 1 {#tier-0-vs-tier-1-contract}

| Operasi | Tingkat 0 (interpreter) | Tingkat 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | pulang-pergi melalui `state.context_stack` | pulang-pergi melalui TCB per utas |
| `context_provide` / `context_get` / `context_end` | pulang-pergi melalui `state.context_stack` | pulang-pergi melalui TCB per utas |
| `defer_register` / `defer_run_to` / `defer_depth` | memelihara tumpukan `(fn_id, arg)` — pelacakan kedalaman akurat | memelihara tumpukan + dispatch callback pembersihan |
| `defer_execute` (pemanggilan callback) | **tidak dipanggil** — interpreter tidak dapat menyintesis dispatch tak langsung `fn(Int) -> Int` | dipanggil melalui mekanisme call-frame |

Di bawah Tingkat 0, intrinsik TLS, konteks, dan pelacakan tumpukan defer V-LLSI
dirutekan melalui tumpukan konteks interpreter; dispatch callback `defer_execute`
dieksekusi secara native di AOT Tingkat 1. Lihat `core-tests/sys/context_ops/` untuk
rangkaian kesesuaiannya.

---

## Tipe nilai — `sys.io_engine` {#value-types-sys-ioengine}

Tipe nilai bertipe penyempurnaan yang digunakan oleh protokol mesin I/O di bawah ini.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // selalu non-negatif
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### Konstruktor dan pengakses `EngineDuration` {#engineduration-constructors-and-accessors}

| Konstruktor | Mengembalikan |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 tahun) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (batas 1 tahun) |

| Pengakses | Mengembalikan |
|---|---|
| `d.as_nanos()` | `d.0` (identitas) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | dibatasi pada `EngineDuration.MAX` |
| `d.saturating_sub(other)` | dibatasi bawah pada `EngineDuration.ZERO` |
| `d.to_timespec()` | proyeksi `timespec` POSIX |

### Predikat `Fd` {#fd-predicates}

| Metode | Semantik |
|---|---|
| `Fd.INVALID` | sentinel `Fd(-1)` |
| `f.as_raw()` | pengakses `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (panik jika tidak valid) |

### Deskriptor standar {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## Mesin I/O {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // implementasi bawaan di atas `wait`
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

// Field muatan pada varian CompletionOp memiliki cakupan `public(in core.sys)`.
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
    | Close { fd: Fd }              // Fd, bukan ValidFd — mungkin sudah ditutup
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // token milik pemanggil sendiri, dikembalikan apa adanya
    result: Int32,                  // negatif = errno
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
type ErrnoCode is Int32 { > 0 };    // disempurnakan: errno tidak pernah <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Gunakan `submit_one(op, user_data)` untuk mengirim satu operasi ke driver.
Untuk suatu batch, `submit(ops)` meminjam irisan (slice) mutabel dari operasi beserta tag
penyelesaiannya. `OpBatch.submit_to` memerlukan batch mutabel. Metode `as_slice()`-nya
memberikan akses baca-saja untuk inspeksi.

Driver memproses batch secara berurutan. Hitungan yang berhasil mengidentifikasi
awalan yang diterima. Jika operasi pertama gagal, driver mengembalikan
galat. Jaga setiap penyangga yang diterima tetap hidup hingga operasinya selesai atau
pembatalan dikonfirmasi. Jaga penyangga yang dapat ditulis tetap eksklusif selama seluruh
interval tersebut. Peminjaman mutabel saat pengajuan saja tidak memaksakan
masa hidup operasi yang masih tertunda.

`op_timeout(ts)` menerima `TimeSpec` dua-field-nya berdasarkan nilai (by value).

Di Darwin, dua no-op dapat membawa tag 64-bit yang sama. Masing-masing menghasilkan penyelesaian nol-bita terpisah, dan `user_data()` mengembalikan tag aslinya. Panggilan `wait` yang sama dapat mengumpulkan hasil langsung dan peristiwa pengatur waktu kernel. Penyelesaian baca dan tulis Darwin generik masih menggunakan notifikasi kesiapan (readiness). Gunakan API baca dan tulis deskriptor ketika Anda membutuhkan jumlah bita yang ditransfer.

`create_io_engine` menerima kedalaman antrean dan mengembalikan `some E: IOEngine`.

Pilihan platform:

- **Linux**: `IoUringDriver` (cadangan: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` dan `op_write(fd, buffer, offset)` mempertahankan
offset bita bertanda. Berikan `-1` untuk maju dari posisi berkas saat ini, `0`
untuk memulai dari awal, atau offset positif untuk I/O posisional. Kedua
konstruktor menolak offset di bawah `-1`.

Di macOS, `KqueueDriver.add_read_oneshot(fd, token)` mendaftarkan satu notifikasi
kesiapan. `add_timer(id, milliseconds, token, oneshot)` mendaftarkan pengatur waktu.
`poll(0)` segera kembali, timeout positif diukur dalam milidetik,
dan timeout negatif menunggu tanpa batas waktu. Baca `get_event(i)` untuk indeks
di bawah hitungan yang dikembalikan. Penyelesaiannya membawa token 64-bit asli.
`close()` melepaskan deskriptor dan menjatuhkan (drop) driver yang aktif juga menutupnya.
Deskriptor yang siap dibaca tetap memerlukan pembacaan untuk mentransfer bita-bitanya.

`create_io_engine` mengonversi kegagalan inisialisasi backend ke `EngineIoError`.
Gunakan `EngineIoError.from_os(error)` untuk `OSError`, atau
`EngineIoError.from_os_code(code)` untuk kode `Int` native dari target
kompilasi. Kedua konversi tersebut tidak mempersempit kode ke `Int32`.

Kategori yang dikenal tetap terstruktur; galat tanpa kategori portabel mempertahankan
kode OS dan pesan diagnostiknya di `Other`. Linux mencoba epoll ketika
inisialisasi io_uring gagal dan mengembalikan galat epoll jika cadangan tersebut
juga gagal. Factory tidak menyimpan kedua kegagalan tersebut sekaligus.

Konverter ini menafsirkan kode errno atau WinError, bukan nilai NTSTATUS.
Jalur penyelesaian IOCP Windows masih memerlukan penerjemahan NTSTATUS yang benar
dan hitungan bita penyelesaian lebar penuh; dukungan klasifikasi galat yang portabel
tidak membuktikan kebenaran backend penyelesaian tersebut.

---

## Pemantau sistem berkas — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Pemantauan sistem berkas native berbasis peristiwa di atas fasilitas
kernel per platform:

| Platform | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (syscall langsung `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

Latensi sub-milidetik, digerakkan oleh kernel; tanpa beban polling.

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
    /// Buka pemantau baru. `Err` apabila backend native tidak
    /// tersedia atau tidak dapat diinisialisasi.
    public fn new() -> Result<FsWatcher, Text>;

    /// Tambahkan path ke himpunan pantauan. Path yang sama dapat ditambahkan lebih
    /// dari sekali; peristiwa terpicu sekali per pendaftaran.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Hapus pantauan yang ditambahkan sebelumnya. Menghapus path yang tidak pernah
    /// ditambahkan bernilai `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Tunggu peristiwa berikutnya. DAFTAR KOSONG berarti batas waktu
    /// telah berlalu, bukan galat. Batas waktu dalam milidetik; `-1` memblokir
    /// selamanya.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Tidak ada `.watch()`, tidak ada `.recv()`, dan tidak ada `.recv_with_timeout()` —
himpunan pantauan dikelola dengan `add`/`remove` dan peristiwa dikuras oleh
`wait`, yang mengembalikan sebuah LIST karena satu bangunnya kernel dapat membawa
beberapa peristiwa. Tunggu berbatas adalah `wait(ms)`; yang memblokir adalah `wait(-1)`.

:::caution{title="Keterbatasan interpreter Tingkat 0"}
`FsWatcher.new()` mengalami panik di bawah interpreter sebelum ada aktivitas
sistem berkas apa pun:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Tipe-tipenya baik-baik saja — `FsEventKind` dan `FsEvent` dapat dikonstruksi, dicocokkan,
dan melakukan round-trip — demikian pula lapisan `sys` lainnya di sekitarnya, yang
membuat kegagalan ini mudah terlewat: membaca dan menulis berkas melalui
`io.file` berjalan normal dalam program yang sama. Tanda tangan di atas adalah yang
dideklarasikan `core/`, dan menjadi target kompilasi build AOT; eksekusi langsung
`FsWatcher.new()` pada interpreter tidak didukung.
:::

---

## Kunci berkas rentang-bita — `sys.locking` {#byte-range-file-locks-sys-locking}

Pembungkus bertipe tingkat tinggi di atas primitif `fcntl` per platform (`F_OFD_SETLK` di
Linux, `F_SETLK` di Darwin) dan `LockFileEx` (Windows) pada
`sys.common`. Permukaan yang menghadap pengguna mengekspresikan siklus hidupnya melalui
`LockHandle` afine yang mengonsumsi penerimanya pada `unlock`, mencegah kebocoran
kunci pada deskriptor berkas yang mendasarinya.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = "dari start hingga EOF"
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

Protokol penguncian SQLite 5-status (SHARED / RESERVED / PENDING /
EXCLUSIVE) dibangun di atas primitif ini dalam
`core.database.sqlite.native.l0_vfs.locking`. Bersifat advisori saja di
POSIX; wajib (mandatory) di Windows; NFS tidak didukung (`try_lock` mengembalikan
`LockError.IoFailure` pada sistem berkas yang tidak didukung).

---

## Persistensi aman-kerusakan — `sys.durability` {#crash-safe-persistence-sys-durability}

Permukaan ekspor ulang bernama berdasarkan maksud (intent-named) di atas primitif ketahanan dalam
`sys.common`. Pemanggil lebih memilih `mount core.sys.durability.{full_fsync,
sync_directory}` daripada mengakses namespace umum serba-ada,
sehingga maksudnya terlihat jelas di lokasi impor.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Backend per platform:

| Platform | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | syscall langsung `fsync(fd)` | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (menguras tembolok tulis disk, lebih kuat daripada `fsync` biasa) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | no-op (NTFS menjurnal pembaruan direktori secara sinkron) |

Digunakan oleh [`core.database`](/id/docs/stdlib/database) di antara pengurasan frame WAL dan
checkpoint, dan oleh [`core.io`](/id/docs/stdlib/io) untuk persistensi tulis-dan-ganti-nama
secara atomik.

---

## Inisialisasi {#initialization}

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

// `SysInitPanicInfo`, dan ia membawa lokasi sebagai tiga field
// polos alih-alih `SourceLocation`. Tidak ada id utas.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` tidak menerima parameter dan menginisialisasi TLS, sistem konteks,
alokator CBGR, dan penangan panik secara berurutan (`verum_shutdown()`
membongkarnya dalam urutan terbalik). Varian galatnya menamai subsistem yang
gagal dinyalakan, masing-masing dengan `reason`. Fungsi `panic_impl` tidak
pernah kembali.

Fungsi tak aman `core.sys.init.set_panic_handler` menerima satu callback.
Callback tersebut menerima `&SysInitPanicInfo`, mengembalikan `()`, dan tidak boleh panik.
Kompilator memeriksa bahwa callback berjalan secara sinkron dan bahwa penjatuhan
setiap nilai yang tertangkap (captured value) dapat selesai tanpa menangguhkan eksekusi.

Pembungkus yang menerima sembarang `fn(&SysInitPanicInfo)` kehilangan
jaminan mengenai nilai yang tertangkap. Meneruskan parameter tersebut ke
`set_panic_handler` gagal bahkan di dalam blok `unsafe`. Berikan fungsi
sinkron bernama secara langsung atau daftarkan closure di mana kompilator
dapat memeriksa tangkapannya.

---

## Operasi waktu — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` adalah lapisan tingkat syscall yang menjadi dasar bagi
[`core.time`](/id/docs/stdlib/time). Dua tipe rekaman dan sebuah
permukaan fungsi bebas kecil diarahkan ke tiga fungsi mentah berdekorasi `@intrinsic`
(`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`,
`__time_now_ms_raw`) yang runtime-nya diimplementasikan di
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`
(interpreter / Tingkat 0) dan `crates/verum_codegen/src/llvm/platform_ir.rs`
(AOT / Tingkat 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Metode | Mengembalikan | Semantik |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Pembacaan jam monotonik — non-negatif, tidak menurun di antara panggilan berurutan. `clock_gettime(CLOCK_MONOTONIC)` POSIX / setara. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, dinyatakan sebagai Duration. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Konstruktor | Mengembalikan |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| Pengakses | Mengembalikan |
|---|---|
| `d.as_nanos()` | `d.nanos` (identitas) |
| `d.as_micros()` | `d.nanos / 1_000` (pemotongan bilangan bulat menuju nol) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

Rantai pengakses membentuk sebuah penyempurnaan: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Fungsi bebas {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // tidur selama d.nanos
public fn sleep_ms(ms: Int)              // tidur selama ms milidetik
public fn sleep_secs(s: Int)             // tidur selama s detik
public fn wall_clock_ms() -> Int         // milidetik sejak epoch Unix (jam dinding)
```

### Kesesuaian & keterbatasan yang diketahui {#conformance-open-defects}

Lihat [tabel status modul di bawah ini](#module-status) untuk cakupan per modul.
Baik API aritmetika (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) maupun
API jam (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) lulus
di bawah interpreter dan AOT.

---

## Operasi berkas — `sys.file_ops` {#file-operations-sys-fileops}

Shim tipis sisi Verum di atas syscall berkas POSIX kanonis. Newtype
`OpenMode` mengemas pola bit bendera `O_*` kanonis sehingga
pemanggil tidak harus mengimpor konstanta khusus platform secara langsung.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None saat ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true jika berhasil
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false jika tidak ada
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // sentinel -1
```

Kontrak galatnya sengaja bersifat lossy pada lapisan ini — pemanggil
mendapatkan `Maybe` atau `Bool` dan diharapkan memeriksa `errno` secara terpisah
jika propagasi galat terstruktur diperlukan. `core.io.fs` adalah
bentuk tingkat lebih tinggi yang menyalurkannya melalui `Result<T, OSError>`.

---

## Operasi proses — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" saat stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` dan `arg_count()` mengekspos pemanggilan yang sama seperti `core.base.env`.
Gunakan `core.base.env.arg(i)` untuk akses terindeks opsional. Gunakan
`arg_unchecked(i)` ketika pemanggil telah memastikan `0 <= i < arg_count()`.
Indeks di luar jangkauan menghentikan eksekusi.

Entri tingkat rendah `init_process_args(argc, argv)` di
`core.sys.common` dan API penerusnya di `core.base.env` bersifat tidak aman (`unsafe`).
Entri ini menerima tabel argumen `*const *const Byte` milik OS, bukan referensi
terkelola. Pemanggil harus menginisialisasinya satu kali sebelum memulai utas lain
dan menjaga tabel beserta string berakhiran NUL tetap hidup selama masa hidup
proses. Pengambil argumen dan lingkungan mentah mempertahankan kontrak kepemilikan
tersebut; mereka tidak memperpanjang masa hidup penyangga lokal. Di macOS,
`core.sys.darwin.libsystem.process_environment()` membaca tabel lingkungan proses;
pemanggil harus menyinkronkan akses dengan perubahan terhadap lingkungan tersebut.

---

## Pembuatan proses native aman-fork — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

Implementasi `pipe` + `fork` + `dup2`/`dup3` + `execve` melalui syscall langsung
untuk Linux dan macOS (nol libc, nol shim C), yang menopang `core.io.process`
dan `core.shell`. Agar tetap aman terhadap sinyal asinkron secara ketat setelah
`fork()`, induk mematerialisasi blob byte `argv` berakhiran NUL yang bersebelahan
serta tabel pointer terlebih dahulu sebelum melakukan fork; anak tidak pernah
mengalokasikan, memperoleh kunci, atau menyentuh TLS runtime, dan langsung keluar
dengan `_exit(127)` / `exit_group(127)` jika `dup` atau `execve` gagal.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // -1 jika tidak dipipa
    public stdout_fd: Int,   // -1 jika tidak dipipa
    public stderr_fd: Int,   // -1 jika tidak dipipa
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

`native_fd_write_all` dan `native_fd_read_chunk` beroperasi dalam penyangga stack
4096-bita dan mencoba ulang `EINTR` secara internal. Di Windows, keempat fungsi
tersebut mengembalikan `Result.Err(...)` yang mengarahkan pemanggil ke `core.io.process`.

---

## Primitif sinyal — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal` (Cincin 3) memiliki ADT `Signal` lintas platform (18 varian
POSIX dengan metode `to_raw`, `from_raw`, `name`, dan `is_catchable` yang `pure`), kontrol
disposisi mentah (`ignore_signal`, `reset_signal`, `raise_signal`),
`SignalFlag` atomik, callback proses otomatis tak-menangkap (`on_signal`),
registrasi penangkap bercakupan (`affine SignalRegistration`), serta taksonomi
6-varian `SignalError`. Pemantauan kernel platform berada di
`core.sys.linux.signal_watch.SignalWatch` dan
`core.sys.darwin.signal_watch.SignalWatch`.

Lihat **[`core.signal`](/id/docs/stdlib/signal)** untuk tabel nomor sinyal
lengkap, arsitektur tiga lapis (`core.sys.signal` → `core.signal` →
`core.shell.signal`), dan contoh penggunaan asinkron.

---

## TCP / UDP mentah — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Tipe soket cadangan khusus FFI. API kaya yang menghadap pengguna berada di
[`core.net.tcp` / `core.net.udp`](/id/docs/stdlib/net) — `RawTcpStream`,
`RawTcpListener`, `RawUdpSocket` di sini adalah bentuk mentah yang SEHARUSNYA TIDAK
dijangkau oleh kode pengguna kecuali secara eksplisit mengakali batas asinkron
IoEngine (mis. dalam harness pengujian tingkat rendah).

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

Awalan nama `Raw*` bersifat wajib — sebelum penggantian nama, nama polos
`TcpStream` / `TcpListener` / `UdpSocket` secara diam-diam membayangi
API `core.net.*` yang kaya dan merusak pencarian metode `addr.port()`.

---

## Status modul {#module-status}

Setiap modul `core.sys.*` membawa status kesesuaian eksplisit sehingga Anda
dapat melihat bagian permukaan mana yang sudah diuji kesesuaiannya dan mana yang masih parsial. Status
tersebut merupakan tabel kebenaran atas permukaan API modul sebagaimana diuji
oleh `core-tests/sys/<module>/` baik di bawah `verum test --interp` (interpreter VBC
Tingkat 0) maupun `verum test --aot` (AOT LLVM Tingkat 1).

| Status | Arti |
|---|---|
| **complete** | Semua yang dipersyaratkan **stable**, ditambah ambang cakupan yang ditetapkan inventaris kesesuaian untuk nilai tertingginya: hukum aljabar dikunci oleh pengujian properti, integrasi lintas stdlib terverifikasi, dan temuan audit modul sudah diselesaikan atau dirutekan. Modul **stable** naik ke **complete** ketika hal-hal tersebut terpenuhi — keduanya bukanlah sinonim. |
| **stable** | Setiap metode publik teruji kesesuaiannya. Hukum aljabar dikunci oleh pengujian properti menyeluruh atau domain besar. Integrasi lintas stdlib terverifikasi. Interpreter dan AOT sepakat pada setiap pengujian. Aman untuk diandalkan di produksi. |
| **partial** | Subhimpunan API publik teruji kesesuaiannya. Sisanya diuji dalam `regression_test.vr` melalui pengujian beranotasi `@ignore` (atau bergaya workaround) yang mengunci cacat spesifik yang menghalangi cakupan. Permukaan API yang tidak diabaikan aman; sisanya didokumentasikan per modul di bawah "Keterbatasan yang diketahui". |
| **regression-only** | Modul terhambat oleh cacat tingkat stdlib / bahasa di hulu. Pengujian API publik tetap dinonaktifkan; hanya regresi `@ignore` yang mengunci bentuk cacatnya. Jangan gunakan di produksi. |
| **undocumented** | Dokumentasi dalam referensi ini bersifat otoritatif, dan modul tidak dirutekan melalui rangkaian kesesuaian `core-tests/`. Halaman saat ini adalah cuplikan upaya terbaik dari kode sumber; perilakunya dapat menyimpang dari perilaku runtime. |
| **unverified** | Rangkaian kesesuaian belum dijalankan terhadap modul ini, sehingga tidak ada satu pun barisnya yang merupakan hasil pengukuran. Berbeda dari **undocumented**: modul MEMANG dirutekan ke `core-tests/`, tetapi belum ada hasil yang tercatat sejak pemeriksaan keaktifan (liveness check) mulai mewajibkannya. |

| Modul | Status | Rangkaian kesesuaian |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — permukaan tingkat tipe tercakup: `PAGE_SIZE`, pembantu perataan halaman, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` dan keluarga konstanta `ACCESS_*` / `SEEK_*` / `F_*LCK`, ditambah batas slot konteks.  |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — taksonomi portabel 15-varian `OSErrorKind` tercakup secara langsung di bawah interpreter; klasifikasi kode per-target (`native_error_kind`, `native_error_message`) diuji secara transitif melalui `core-tests/sys/common`. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — rangkaian unit, properti, dan regresi mencakup setiap alias ABI C (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) melakukan round-trip melalui konstruksi tuple-newtype dan sentinel `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — rangkaian unit, properti, integrasi, dan regresi mencakup single-bit, mask, field-mask, dan round-trip extract-insert, termasuk panggilan fungsi bebas lintas modul. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — varian `BarrierKind` dan dispatch, `compiler_barrier`/`dmb`, hukum bitfield `MemoryFlags`, dan `MemoryRegion.end`/`.contains` lulus di bawah `--interp`. Konstanta `MemoryFlags` dan jalur terpetakan perangkat keras `MmioRegister<T, MODE>` / `VerifiedRegister` masih parsial. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` mendukung pembaruan status non-pemblokiran, peminjaman eksklusif, dan deteksi pembaruan yang gagal. `CriticalSection` ter-host membiarkan mask interupsi perangkat keras berada di bawah kendali OS. [Rangkaian kesesuaian interupsi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — baik API aritmetika (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) maupun API jam (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) lulus di bawah `--interp` dan `--aot`. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — pola bit `OpenMode` (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), binding kanonis `core.intrinsics.runtime.os.{__file_*_raw}`, dan sentinel galat path hilang tercakup; integrasi baca/tulis direktori sementara langsung masih parsial. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — nama kanonis `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, menghindari pembayangan `core.net.*`), round-trip fd, dan `connect` mengembalikan `None` pada port tak terjangkau tercakup. Round-trip soket langsung masih ditunda menunggu pasangan fixture. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0`, hubungan pendek fd tidak valid `SysChild`, dan koherensi `args`/`arg_count` tercakup; integrasi `spawn`/`run` langsung masih parsial. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — Rangkaian unit, properti, integrasi, dan regresi. Konstruksi rekaman SpawnResult + identitas proyeksi setiap field di seluruh 8 konfigurasi tangkapan (tripel Bool 2^3); keterpisahan sentinel fd -1 dari fd valid; trikotomi pid fork(2) melalui ADT ForkOutcome kustom; iterasi armada SpawnResult × List<SpawnResult> + corong galat Result<SpawnResult, Text> + dispatch CaptureMode 4-varian + pengangkatan Maybe<SpawnResult>. Permukaan syscall langsung (native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk) + jalur Windows ditunda. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, persistensi `tls_set`/`tls_get` melintasi kembalinya pembungkus, tripel DI `context_provide`/`context_get`/`context_end`, dan pelacakan `defer_depth` lulus di bawah `--interp`; pemanggilan callback `defer_execute` tetap khusus AOT Tingkat 1. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — interpreter macOS mengirimkan sinyal nyata ke callback proses dan registrasi bercakupan. Eksekutabel macOS native juga mendukung disposisi diabaikan (ignored) dan bawaan (default). [Penanganan sinyal](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — 5 varian FsEventKind (Created/Modified/Deleted/Renamed/AttribChanged) + implementasi Clone + round-trip rekaman FsEvent terkunci. Rangkaian integrasi menambahkan dispatch 5-varian menyeluruh + predikat `is_content_mutation` (Created/Modified/Deleted vs Renamed/AttribChanged) + reduksi `events.iter().filter(content_mutation).count()` atas List<FsEvent> + identitas round-trip pola varian. FsWatcher.new() / add / remove / wait TIDAK tercakup, dan alasannya bukan karena fixture yang hilang: `FsWatcher.new()` mengalami panik di bawah interpreter dengan stub lintas modul yang tidak terselesaikan sebelum aktivitas sistem berkas apa pun tercapai. Lihat kotak peringatan di atas. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — Aljabar gelanggang EngineDuration (penskalaan from/as, penjumlahan/pengurangan jenuh, hukum identitas) + partisi Fd (valid ↔ raw >= 0) + Fd.INVALID = -1 + rekaman TimeSpec terkunci ujung-ke-ujung. Rangkaian integrasi menambahkan penjepitan saturating_add di MAX + round-trip EngineDuration ↔ TimeSpec melintasi nilai sub-detik majemuk + corong Fd × Maybe open(2) + pola max-via-fold EngineDuration atas List + pengangkatan TimeSpec melalui pencocokan pola Maybe. Round-trip protokol IOEngine + 16-varian CompletionOp + validasi penyempurnaan Port/BoundPort + RawSocketAddr V4/V6 ditunda. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — 6-varian InitError (TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized) + hukum Eq (refleksivitas / simetri / sadar-muatan) + isi .message terkunci. `verum_init` / `verum_shutdown` / `panic_impl` ditunda (waktu-bootstrap + waktu-terminasi; di luar cakupan pengujian dalam-proses). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — Ekspor ulang bernama berdasarkan maksud (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) terselesaikan melalui rantai `public mount core.sys.common.X`. Corong galat (`Result<(), OSError>` pada fd tidak valid) terkunci pada full_fsync + data_only_fsync dengan penyapuan fd tidak valid. Round-trip jalur sukses + irisan-bita-CBGR pread/pwrite/sync_directory ditunda. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — kontrak data `FileLockKind`, `LockRegion`, dan `LockError` tercakup. Hukum wilayah meliputi refleksivitas, simetri, keterpisahan, kedekatan, tumpang tindih satu-bita, dan sentinel EOF `-1`. Round-trip `try_lock`/`unlock` langsung memerlukan fixture fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — nilai errno BSD kanonis (`EAGAIN=35`, `EWOULDBLOCK` beralias, `ENOENT=2` universal), predikat pengklasifikasi dengan keterpisahan, dan pemeriksaan total-atas-`Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — konstanta POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), aljabar pangkat-dua `PROT_*`, partisi `SEEK`, bendera khusus Darwin (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`), dan `safe_getentropy` melalui `@intrinsic("sys_getentropy", buf, len)`. Pembungkus FFI langsung yang tersisa bersifat parsial. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), pangkat-dua 3-bit `VM_PROT_*` (`DEFAULT=READ\|WRITE=3`, `ALL=7`), dan pemeriksaan lebar `KernReturn(Int32)`. FFI Mach langsung ditunda. |
| **`darwin/thread`** | **partial** | Di macOS native, `DarwinThread.spawn` menjalankan callback sinkron pada pthread baru dengan TLS-nya sendiri. Pemanggil harus menjaga argumen buram (opaque) tetap valid selama worker menggunakannya. `join()` mengembalikan hasil worker, dan join kedua mengembalikan `DarwinThreadError.AlreadyJoined`. Callback dengan tangkapan mengembalikan `DarwinThreadError.CapturedCallback` sebelum pembuatan utas. Interpreter melaporkan bahwa eksekusi pthread terisolasi tidak didukung. [Rangkaian kesesuaian](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — konstanta `CLOCK_*_ID` (`MONOTONIC=6`, berbeda dari `1` di Linux), keberbedaan berpasangan, dan batas rentang kernel. Pembaca jam langsung ditunda. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — Setiap pthread memiliki blok kontrol yang didahului oleh satu halaman native terproteksi. `guard_page_size()` mengembalikan ukuran halaman yang dilaporkan oleh libSystem. Pembuatan dan pencarian mengekspos pointer mentah yang valid pada utas pemanggil hingga pembersihan atau keluarnya utas. `get_tid_fast()` membaca ID utas kernel ter-tembolok dari pemetaan tersebut. Fungsi ini mengembalikan `None` sebelum inisialisasi dan setelah pembersihan. Nol pada slot konteks merepresentasikan binding kosong. Rangkaian kesesuaian mencakup ukuran halaman, batas slot dan kedalaman, serta delapan varian `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — varian `DarwinIoDriverError` dan `DarwinIoOpKind`, `from_errno`, `is_retryable`, serta `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. Kesiapan diperiksa dengan pipa nyata, pengatur waktu one-shot, dan pendaftaran yang ditolak. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — kesetaraan path payung di seluruh `libsystem`, `mach`, `errno`, `tls`, `io`, `thread`, dan `time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (berbeda dari `35` di Darwin), `EWOULDBLOCK≡EAGAIN`, keberbedaan urutan POSIX-rendah `1..=30`, dan keterpisahan predikat. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), `MAP_*` khusus Linux (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`), dan keberbedaan berpasangan. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — ID jam Linux (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) dan keberbedaan berpasangan. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — konstanta vektor bantu `AT_*` (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) dan ID UID/EUID/GID/EGID berurutan. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — bendera `CLONE_*` (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17`, dan keterpisahan pangkat-dua berpasangan. `clone(2)` langsung ditunda. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — operasi `arch_prctl` (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC`, dan `MAX_CONTEXT_SLOTS=256`. TCB langsung ditunda. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — konstanta `SETUP` / `ENTER` / `REGISTER` dan bendera bit `io_uring`. Ring `io_uring` langsung ditunda. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — konstanta ABI invarian-arsitektur (`TIOCGWINSZ`, operasi `fcntl`, `FD_CLOEXEC`, `O_NONBLOCK`, bendera tunggu, operasi futex). Nomor `SYS_*` dan `syscall6` mentah ditunda. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — nomor `SYS_*` aarch64 (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, blok baca/tulis berurutan, `SYS_FSYNC+1=SYS_FDATASYNC`). Nilai x86_64 dibatasi. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — keterpisahan `PROT_*`/`MAP_*`, `MAP_ANON≡MAP_ANONYMOUS`, klasifikasi `errno`, keberbedaan `CLOCK_*`, dan pemeriksaan divergensi lintas platform. Validasi AOT memerlukan target Linux (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — ADT 8-varian `BpfError` (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), hukum `Display`, `Eq`, corong agregasi, dan dispatch kelas-galat sadar-errno. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — Pemuat peta `SYS_BPF` Verum murni; injektivitas diskriminan `MapType` dan tag wire, batas `MapConfig`, field deskriptor dan bentuk hasil/penyangga-nilai tercakup. CRUD syscall `bpf(2)` langsung memerlukan host Linux dengan izin BPF. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — Pemuat dan pemasang program `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` Verum murni (UAPI x86_64 & aarch64 `<linux/bpf.h>`, tanpa libc, tanpa shim C); diskriminan `ProgramType` dan `AttachType`, round-trip bytecode dan deskriptor, fd tautan/program yang berbeda, field lisensi dan bentuk hasil verifikator/galat tercakup. Pemuatan dan pemasangan langsung memerlukan host Linux. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — kontrak data ekspor ulang payung dan perakitan program, peta, dan tautan XDP/TC/socket-filter/tracepoint/kprobe/cgroup Verum murni tercakup. `load_program`, pemasangan, dan operasi peta langsung memerlukan host Linux. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — konstanta `NTSTATUS` yang menjangkau keempat domain keparahan, dispatch bit-keparahan (`is_success` / `is_information` / `is_warning` / `is_error`), pengakses bit-field (`code` / `facility` / `status_code`), `to_win32_error`, `name()`, dan pengklasifikasi coba-ulang/tidak-ditemukan/akses-ditolak. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — konstanta Win32 (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, handle standar, `TLS_OUT_OF_INDEXES`) dan keterpisahan bitmask. Binding FFI (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) ditunda ke runner Windows. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — newtype `Handle`, bendera atribut-objek `OBJ_*`, konstanta masker akses standar dan `FILE_*`, serta kode disposisi `NtCreateFile`. Binding FFI `Nt*` ditunda ke runner Windows. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, konstanta halaman tumpukan/penjaga, dan ADT 8-varian `WindowsTlsError` dengan `Display`. Alokasi TCB dan `TlsAlloc` ditunda ke runner Windows. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — konstanta skala waktu, `WINDOWS_EPOCH_OFFSET`, serta aritmetika dan konversi `WindowsDuration`. `WindowsInstant` (`QueryPerformanceCounter`), `sleep`, dan `system_time` ditunda ke runner Windows. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, konstanta status `Once`, dan ADT 11-varian `WindowsThreadError` dengan `message()`. Primitif utas/sinkronisasi langsung ditunda ke runner Windows. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — konstanta soket Windows (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) dan tata letak `WindowsSockaddrIn` / `WindowsSockaddrIn6`. Binding FFI `ws2_32.dll` ditunda ke runner Windows. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, konstanta batas waktu, dan round-trip `WindowsIoToken`. `IocpDriver` dan operasi I/O asinkron ditunda ke runner Windows. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Keterjangkauan payung dan pelestarian nilai di seluruh submodul Windows — setiap ekspor ulang yang terdokumentasi (NtStatus + konstanta Handle STATUS_* / kernel32 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / konstanta TLS / tangga skala waktu / katalog divergensi kompatibilitas-POSIX winsock) terselesaikan pada waktu kompilasi dan menghasilkan nilai yang diharapkan saat runtime. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — Rangkaian unit, properti, integrasi, dan regresi. Aritmetika bump `BumpAllocator` (pembulatan perataan, alokasi berurutan, sentinel OOM mengembalikan 0, semantik reset) + invarian `used() + remaining() == capacity()` + remaining menurun secara monotonik + kontrak perataan-relatif-terhadap-basis-penyangga + penguncian kelas-cacat OOM-TIDAK-memajukan-offset. Invarian empty/full/len `RingBuffer` atas kapasitas positif + nol. Dispatch menyeluruh 3-varian `PanicAction`. Integrasi: corong OOM `Maybe<Int>` + pola tabel-struktur bootloader + koeksistensi dua-alokator-independen + urutan-menaik pengumpulan-pointer `List<Int>`. Push/pop MMIO volatil dan jalur berpagar `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / handler `Custom`) dicakup oleh rangkaian kesesuaian embedded tingkat bahasa. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — Rangkaian unit, properti, integrasi, dan regresi. Identitas block_on atas batas Int/Text/Bool/Int.max/Int.min; identitas eksekusi-inline spawn_sync atas 3 bentuk fungsi; siklus hidup dua-status SyncChannel<T> (Empty → Full(T) → Empty) + send-pada-Full mempertahankan yang ada (penguncian kelas-cacat) + recv-pada-Empty bernilai None + pergantian N-siklus kembali ke Empty; sapuan identitas-muatan NoOpMutex<T> atas domain Int + lock/unlock mempertahankan nilai. Integrasi: pipeline produsen/konsumen SyncChannel menguras List<Int> ke akumulator + mengumpulkan kembali yang diterima ke List + pola kirim-ulang 8-siklus; muatan rekaman-kustom NoOpMutex<IntPair>. Verifikasi gerbang mode-build `@cfg(runtime="none")` dan penolakan `select`/kanal waktu-kompilasi tetap dilacak terpisah. |
| `mod.vr` (payung)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — Kesetaraan jalur ekspor ulang payung dan invarian konstanta di seluruh `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS`, serta tipe yang diekspor ulang (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`). Ekspor ulang kondisional-platform (`linux`/`darwin`/`windows`) dan mount `@cfg(runtime=*)` memerlukan validasi khusus target. |

---

## Bitfield dan MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — primitif manipulasi bit {#core-sys-bitfield-bit-manipulation-primitives}

> **Status: partial**.
>
> Ke-8 fungsi bebas ditambah `field_mask` dan `USIZE_BITS` didefinisikan di
> `core/sys/bitfield.vr` dan diekspor ulang melalui `core/sys/mod.vr` (`bitfield.{...}`).
> Implementasinya bersifat `pure`, `@inline(always)`, dan tanpa percabangan kecuali pada
> batas terdokumentasi `width == 0` dan `width >= USIZE_BITS` — di bawah
> monomorfisasi setiap panggilan diturunkan ke satu atau dua instruksi CPU dan dilipat
> ketika argumennya adalah konstanta waktu kompilasi.
>
> Di bawah `--interp`, rangkaian unit, properti, integrasi, dan regresi mencakup
> panggilan fungsi bebas lintas modul dan round-trip bitfield. Di bawah AOT ketat,
> ekspor ulang bitfield payung (seperti `mount core.sys.{extract_bits}`) dan
> bitwise-NOT (`!mask`) pada nilai `USize` dikompilasi dengan bersih; paritas rangkaian
> AOT yang lebih luas tetap dilacak secara terpisah.

#### Permukaan API kanonis {#canonical-api-surface}

Semua operasi bekerja atas `USize` — word bitfield native-platform
yang berpasangan dengan lingua franca `to_bits / from_bits` dari
protokol `BitfieldElement`. Pada target 64-bit mana pun, penurunan LLVM-nya
identik bit-demi-bit dengan `UInt64`; pada target tersemat 32-bit
`USize` menyempit menjadi 32 bit dan operasinya mengikuti.

```verum
mount core.sys.bitfield;

// --- Konstanta lebar-bit ---------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Operasi bit-tunggal ---------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Operasi masker --------------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Operasi field ---------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Tabel batas {#boundary-table}

Misalkan `N = USIZE_BITS`. Setiap operasi field mengangkat kasus batas
ke luar jalur panas sehingga panggilannya bersifat total atas `0..=N` terlepas dari
keunikan set instruksi host.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (tidak ada field, tidak ada perubahan) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (penuh) | `value` (pembacaan penuh langsung) | `bits` (penimpaan penuh) | `!0` (semua satu) |

Pengangkatan `width >= USIZE_BITS` ada karena LLVM mendefinisikan `shl ?, N`
sebagai poison ketika `N >= bit_width`; pada x86_64 silikon lebih jauh menutupi
hitungan geser ke `N-1`, menghasilkan `1 << 0 = 1` alih-alih "semua
satu". Tanpa pengangkatan tersebut ekspresi jalur panas akan menghasilkan UB pada
batas; dengannya, setiap panggilan terdefinisi.

#### Hukum aljabar {#algebraic-laws}

Setiap operasi membawa kontrak aljabar:

| Operasi | Hukum |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempoten**: menerapkan dua kali dengan masker/indeks yang sama memberikan hasil yang sama dengan menerapkan sekali. |
| `toggle_bit` | **Invers-diri**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Round-trip**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` untuk sembarang `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Gabungan-terpisah**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` ketika `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Independensi field bersebelahan**: membiarkan setiap bit di luar `[o, o + w)` tidak berubah. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` untuk setiap `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (bentuk bit-tunggal adalah bentuk masker yang dikhususkan untuk masker satuan). Sama halnya untuk `clear_bit` ↔ `clear_bits`. |

#### Kontrak pemanggil (TIDAK diberlakukan saat runtime) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  untuk operasi *_bit
offset + width <= USIZE_BITS    untuk *_bits / extract / insert
width <= USIZE_BITS             untuk field_mask / extract / insert
```

Melanggar kontrak ini secara diam-diam menghasilkan nilai LLVM-poison dari
penggeseran yang mendasarinya; komputasi hilir tetap terdefinisi namun berisi sampah.
Lokasi panggilan codegen bitfield membuktikan invarian ini dari
anotasi `@bits(N)` di sekitarnya, sehingga pemeriksaan runtime hanya akan menjadi
beban murni.

#### Contoh — sampel sensor terkemas {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// Sampel terkemas 16-bit: kanal 4-bit | nilai 12-bit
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

#### Protokol `BitfieldElement` dan `Bitfield` {#bitfieldelement-and-bitfield-protocols}

Protokol-protokol ini mendasari tipe `@bitfield` yang dihasilkan oleh kompilator (lihat
atribut `@bitfield` di bawah):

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

Kompilator menurunkan `Bitfield` secara otomatis untuk setiap tipe yang beranotasi
`@bitfield`. Field bitfield memiliki satu batasan mutlak: alamatnya
tidak boleh diambil (`&field` dilarang). Total bit harus
rata terhadap batas bita (atau gunakan `@padding` eksplisit).

#### Atribut `@bitfield` dan tipe turunan {#bitfield-attribute-and-derived-types}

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

Pembantu verifikasi waktu-kompilasi (digunakan oleh penurunan `@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Keterbatasan yang diketahui {#open-defects}

Dua keterbatasan tingkat bahasa memengaruhi pemanggil yang mengimpor konstanta atau
varian polos lintas modul:

| Area | Keterbatasan | Solusi sementara |
|---|---|---|
| Mount selektif `public const` | `mount X.{public_const}` tidak mendaftarkan nama konstanta untuk pembuatan kode, sehingga melaporkan variabel tak terdefinisi. | Gunakan akses berkualifikasi modul (`mount X; X.CONST`). |
| Ekspresi return varian polos di bawah AOT | Kompilasi AOT dapat melaporkan `undefined variable: <VariantName>` untuk varian tak berkualifikasi dalam ekspresi return. | Kualifikasikan varian dengan nama tipenya (misalnya, `Resolution.RsSeconds`). |

### MMIO — I/O terpetakan memori {#mmio-memory-mapped-i-o}

```verum
// Mode menyatakan apa yang diizinkan perangkat keras, bukan bagaimana
// akses diurutkan — setiap akses MMIO bersifat volatil secara konstruksi.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, diparameterkan oleh mode alih-alih menyimpannya,
// dan dibangun dari suatu alamat pada waktu kompilasi.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// Dari core.intrinsics.lowlevel.mmio, diekspor ulang di sini.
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

Gunakan `volatile_load_acquire` ketika operasi memori berikutnya harus mengikuti
pembacaan register. Gunakan `volatile_store_release` ketika operasi sebelumnya harus
mendahului penulisan register. `core.sys.mmio` juga mengekspor `BarrierKind`
untuk panggilan ke `barrier`. Implementasi host saat ini dari `barrier`
memiliki badan kosong.

### Interupsi {#interrupts}

`core.sys.interrupt.InterruptCell<T>` menyimpan satu nilai. Callback sinkron yang diteruskan ke `try_with` mengambil kepemilikan nilai tersebut dan mengembalikan `(replacement, result)`. Sel tersebut memasang penggantinya dan mengembalikan `Result.Ok(result)`. Hasilnya dapat meminjam nilai yang disuplai secara independen oleh pemanggil.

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

Panggilan rekursif atau pemanggil lain yang mencoba memperbarui sel yang sama langsung menerima `Result.Err(InterruptCellError.Busy)`. Jika callback melakukan unwind, guard melepaskan sel dan akses berikutnya mengembalikan `InterruptCellError.Poisoned`. Pemanggil dengan akses eksklusif ke sel dapat menggunakan `get_mut()` untuk memperoleh `Result<&mut T, InterruptCellError>`. `InterruptCellError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`.

`with_disabled` menerapkan pembaruan yang sama di dalam `CriticalSection`. Guard-nya menyimpan dan memulihkan mask interupsi lokal pada target yang mengimplementasikan penyembunyian interupsi perangkat keras. Dalam proses ter-host, sistem operasi mengendalikan mask tersebut dan kunci sel menyinkronkan pembaruan secara berurutan.

---

## Pembatasan izin {#permission-gating-12-p3-2}

Setiap intrinsik syscall mentah (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) didaftarkan dengan penanda
`IntrinsicHint.RequiresPermission`. Codegen memeriksa
penanda tersebut untuk menyisipkan gerbang
`__permission_check(scope, target) -> Result<(), PermissionDenied>`
sebelum badan intrinsik sehingga konteks dalam daftar tolak
(skrip sandbox, subrutin dengan kapabilitas terbatas) menerima
penolakan bertipe alih-alih akses sumber daya OS secara diam-diam.

Penanda ini diberlakukan pada tingkat registri intrinsik oleh dua
pemeriksaan pengunci:

- Setiap intrinsik kategori `Syscall` membawa petunjuk tersebut; yang baru
  ditambahkan tanpanya akan gagal secara eksplisit saat pembangunan registri.
- Intrinsik `Time`, `Platform`, dan `Logging` yang kebetulan membawa
  `IoEffect` TIDAK BOLEH membawa `RequiresPermission`. Membatasi hal-hal tersebut
  akan memaksa setiap `print()` dan `monotonic_nanos()` melewati
  router izin tanpa manfaat keamanan (tidak ada target sumber daya yang
  dikendalikan pemanggil).

Penyisipan pemeriksaan izin di sisi codegen (dengan tembolok per-(scope, target))
sedang nonaktif dalam penurunan.

## Modul khusus platform {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Syscall enam-argumen langsung (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Pembungkus syscall umum
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Proses
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Sinkronisasi & waktu (API futex kanonis di core.sys.linux.thread)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// Driver I/O (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Primitif sinkronisasi (core.sys.linux.thread — berbasis futex)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Pemuat eBPF Linux Verum murni (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`) mengimplementasikan
pemuatan program eBPF Linux, CRUD peta, dan pemasangan secara langsung dalam
Verum murni di atas syscall mentah `SYS_BPF`, `SYS_PERF_EVENT_OPEN`, dan `SYS_IOCTL`
yang sesuai dengan UAPI `<linux/bpf.h>` x86_64 dan aarch64 — tanpa libc dan tanpa
shim C/C++.

| Submodul | Tipe | Fungsi |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// FFI libSystem.B.dylib dan pembungkus entropi OS
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Primitif Mach VM
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Aliran standar Windows menyelesaikan `FileDesc.STDIN`, `FileDesc.STDOUT`, dan `FileDesc.STDERR` dengan `GetStdHandle`. Deskriptor berkas lainnya membawa handle Win32 yang sudah ada. Pembacaan dan penulisan sinkron meneruskan penyangga bita ke `ReadFile` atau `WriteFile` dan melaporkan jumlah bita yang disediakan oleh Windows. Pembacaan yang menemui akhir berkas atau pipa yang terputus mengembalikan nol bita.

`core.sys.windows.kernel32` mengimpor `GetStdHandle`, `GetLastError`, `ReadFile`, dan `WriteFile` dari `kernel32.dll` dengan konvensi pemanggilan sistem. Modul ini juga mendeklarasikan API berkas dan memori virtual seperti `CreateFileW`, `VirtualAlloc`, dan `VirtualFree`. API berkas native seperti `NtCreateFile` dideklarasikan di `core.sys.windows.ntdll`. Driver port penyelesaian I/O Windows tersedia sebagai `core.sys.windows.IocpDriver`.

Jaringan Winsock2 (`core.sys.windows.winsock2`, didukung oleh `ws2_32.dll`) diekspor ulang dari `core.sys.windows`. Meskipun pembantu koneksi, pengalamatan, dan datagram menggunakan alias yang kompatibel dengan POSIX (`socket`, `connect`, `bind`, `listen`, `accept`, `accept4`, `send`, `recv`, `sendto`, `recvfrom`, `shutdown`, `getsockname`, `getpeername`), I/O dan penghentian soket diekspos secara eksklusif di bawah nama eksplisitnya `winsock_read`, `winsock_write`, dan `winsock_close` — `core.sys.windows` sengaja menghilangkan alias polos `read`, `write`, dan `close` untuk menghindari pembayangan operasi berkas/pegangan lintas modul.

---

## Runtime alternatif {#alternative-runtimes}

### Tersemat (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Alokator bump di atas penyangga statis yang disediakan pemanggil (tanpa heap)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // 0 saat OOM
alloc.reset();                   // reset O(1) ke offset 0

// Penyangga melingkar berkapasitas tetap dan aksi panik tanpa heap (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` atau `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Stub sinkron asinkron-ke-sinkron untuk build bare-metal / bootloader:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — penyangga sinkron elemen tunggal
// NoOpMutex<T> — kunci no-op berutas tunggal
```

---

## Referensi silang {#cross-references}

- **[mem](/id/docs/stdlib/mem)** — `os_alloc` memasok alokator segmen.
- **[io](/id/docs/stdlib/io)** — operasi berkas memanggil melalui `sys.file_ops`.
- **[net](/id/docs/stdlib/net)** — TCP/UDP menggunakan `sys.net_ops` dan mesin IO.
- **[async](/id/docs/stdlib/async)** — eksekutor menggunakan mesin IO untuk kesiapan.
- **[intrinsik → runtime](/id/docs/stdlib/intrinsics)** — intrinsik waktu, TLS, dan syscall tingkat rendah.