---
sidebar_position: 3
title: sys
description: "V-LLSI çekirdek önyüklemesi — doğrudan sistem çağrıları, G/Ç motoru, platform soyutlamaları."
status: partial
status_detail: "Platform sistem çağrısı bağlamaları, işletim sistemi zaman/süreç/bellek köprüleri ve V-LLSI soyutlamaları Linux, macOS ve Windows genelinde partial yorumlayıcı ve yerel kapsama sahiptir; gömülü ve no-runtime modülleri derleme kapılıdır ve ayrı test edilir."
locale: "tr"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/tr/docs/stdlib/sys"
---

# `core.sys` — V-LLSI çekirdek önyüklemesi {#core-sys-v-llsi-kernel-bootstrap}

`sys`, `io`, `net`, `async` ve `mem` gibi daha üst düzey modüller tarafından
kullanılan en alt düzey işletim sistemi arayüzüdür.

**V-LLSI** = Verum Low-Level System Interface (Verum Düşük Düzey Sistem
Arayüzü). Üretilen AOT çalışma zamanı sınırları şunlardır:

- **Linux**: `syscall_raw` üzerinden doğrudan `syscall` / `svc #0` komutları.
- **macOS**: `libSystem.B.dylib` (Mach + Darwin) üzerinden Apple’ın kararlı ABI’si.
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Gömülü** / **no_runtime**: bump ayırıcı (bump allocator), sistem çağrısı yok, asenkron işlemler için taslaklar (stubs).

Bunlar üretilen kod için gereksinimlerdir; mevcut her AOT yolunun bunlara
uyduğunu iddia etmez. Ana bilgisayar yorumlayıcısı, CLI taşınabilirliğine ve
tutarlı API anlambilimine tabi olarak libc/sistem kütüphanelerini kullanabilir.
Bkz. [AOT libc’siz durum ve ana bilgisayar uyumluluk sınırı](/tr/docs/architecture/no-libc-architecture).

Çoğu kullanıcı kodu `sys` modülünü doğrudan içe aktarmaz. Bu sayfa çalışma
zamanı yazarları, sürücü geliştiricileri ve çekirdek mühendisleri içindir.

### Bir `core.sys` yüzeyi seçme {#choosing-a-sys-surface}

| Amaç | Tercih edilen | Notlar |
|---|---|---|
| Uygulamalarda taşınabilir dosya, süreç, zaman veya soket G/Ç'si | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | Taşınabilir ergonomiyle `core.sys` üzerine kurulu daha üst düzey API'ler |
| Taşınabilir düşük düzey tanımlayıcılar, hatalar ve sarmalanmış işletim sistemi işlemleri | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | Çapraz platform `FileDesc`, `OSError` / `OSErrorKind`, `IOVec` ve çoklayıcı soyutlamaları |
| Platforma özgü sistem çağrıları, Mach/Win32 API'leri veya Linux eBPF | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | `@cfg(target_os = "...")` ile kapılanmıştır; aşağıdaki platform kapsamını inceleyin |
| Çıplak donanım (bare-metal), bellenim, MMIO yazmaçları veya çalışma zamansız hedefler | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Varsayılan konak paketinden hariç tutulur; çıplak donanım/gömülü profiller altında etkinleştirilir |

## Hızlı başlangıç {#quick-start}

Ham hedef işletim sistemi hata kodlarını taşınabilir `OSErrorKind` değerlerine sınıflandırın ve ham dosya tanımlayıcılarını `FileDesc` ile sarmalayın:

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

### Halka katmanlaması {#ring-layering}

| Alt modül | Halka | Rol |
|---|---|---|
| `core.sys` (şemsiye, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Halka 1 (`platform`, bütünleşik)** | İşletim sistemi sistem çağrısı, ABI, TLS ve donanım sınırı (`core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd` ile bütünleşik). |
| `core.sys.interrupt` | **Halka 2 (`data`)** | `core.sync` üzerine kurulu `InterruptCell<T>` ve `CriticalSection` sarmalayıcıları. |
| `core.sys.signal` | **Halka 3 (`runtime`)** | `Signal` ADT, düzenlemeler (dispositions), `SignalFlag`, `SignalRegistration` ve asenkron çalışan sinyal dağıtımı (`core.signal` doğrudan bu modül üzerine kuruludur). |

| Alan | Dosyalar |
|---|---|
| Ortak türler ve hata taksonomisi | `common.vr`, `error.vr` (`OSErrorKind`) |
| C-ABI FFI tamsayı takma adları | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Ham sistem çağrısı bağlamaları | `core/intrinsics/runtime/os.vr` (kurallı konum; `core/sys/raw.vr` artık mevcut değildir). |
| Sarmalanmış işlemler | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (her biri `core.intrinsics.runtime.os.{...}` içindeki ham içkinlikleri bağlar). |
| Yerel fork-güvenli süreç başlatma | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| G/Ç soyutlaması ve DS izleme | `io_engine.vr`, `fs_watch.vr` |
| Başlatma | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Sinyaller | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Donanım denetimi | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Bayt aralığı dosya kilitleme | `locking/mod.vr` (`LockHandle` afin RAII) |
| Çökmeye karşı güvenli kalıcılık | `durability.vr` (`full_fsync`, `sync_directory`) |
| Alternatif çalışma zamanları | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — doğrudan `SYS_BPF`, `SYS_PERF_EVENT_OPEN` ve `SYS_IOCTL` üzerinde saf Verum eBPF harita+program yükleyicisi). Hem x86_64 hem de aarch64’ü destekler — mimariye özgü sistem çağrısı numaraları `arch.vr` içinde bulunur ve `syscall.vr` tarafından yeniden dışa aktarılır; yalnızca x86_64’e özgü eski sistem çağrıları (`open`, `stat`, `mkdir`, …) `@cfg(target_arch="x86_64")` arkasında kapılanmıştır; taşınabilir `*at` varyantları (`openat`, `newfstatat`, `mkdirat`, …) ise her ikisinde de kullanılabilir. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Platform kapsamı {#platform-coverage}

`core.sys`, kütüphanedeki en alt katmandır: işletim sistemi üzerindeki
ince sarmalayıcılardır ve platforma göre kapılanmıştır. Nelerin kullanılabilir
olduğu hangi platform için derleme yaptığınıza bağlıdır ve platformlar
arasındaki fark etrafından planlama yapmayı gerektirecek kadar geniştir.

`core.sys` şemsiyesi, tüm Linux (`core.sys.linux.*`) ve Windows
(`core.sys.windows.*`) platform modülleriyle birlikte ilgili hedef üçlülerinde
(`@cfg(target_os = "linux")` ve `@cfg(target_os = "windows")`) kaynak kabulünü
geçer; hedef ana bilgisayarlardaki çalışma zamanı davranışı aşağıdaki her
modül için ayrı ayrı takip edilir.

:::caution{title="Kapsam modüle ve hedefe özgüdür"}

Aşağıdaki tablo kayıtlı modül denetimlerini özetler; yeni bir çapraz platform
yeniden doğrulaması değildir. Her satırı kendi modül sayfası ve bağlantılı
denetimi ile birlikte okuyun. Geçen bir yorumlayıcı paketi, yerel veya
Windows desteğini tek başına kanıtlamaz. Özellikle:

* Windows sistem çağrısı bağlamaları (`core.sys.windows.*`) ile `core.io.file` /
  `core.io.fs` dizin ve geniş yol sarmalayıcıları `@cfg(target_os = "windows")`
  kaynak kabulünü geçer, ancak Windows ana bilgisayarlarındaki çalışma zamanı
  davranışı CI’da henüz doğrulanmamıştır. Ayrıntılar için bkz. [dosya G/Ç](./io.md).
* Çeşitli `core.sys` yüzeylerine yalnızca yorumlayıcı aracılığıyla
  erişilebilir; bir standart kütüphane alt modülünü bağlayan programlar için
  önceden derleme (AOT) yolu bu sayfanın yanıtlamadığı ayrı bir sorudur.

:::

## Ortak türler {#common-types}

`OSError`, genel `code` ve `message` alanları aracılığıyla ham platform hata
verilerini dışa açar. `OSError.from_code(code)` yerel bir koddan hata
oluşturur; `OSError.new(code, message)` sağlanan bir tanılama iletisini
korur. `kind()` derleme hedefi için bir `OSErrorKind` kategorisi döndürür.
Kategori türü `core.sys.error` ve `core.sys.common` içinden kullanılabilir.

Sınıflandırma; Windows etki alanındaki Winsock hataları dahil olmak üzere
Linux errno, macOS errno veya Windows WinError sabitlerini kullanır. Farklı
sistemlerdeki eşit tamsayıların aynı hatayı ifade etmesi gerekmez.
`would_block()` ve `interrupted()` bu hedefe özgü sınıflandırmayı kullanır.
Tanınmayan kodlar ve bildirilmiş bir sınıflandırma tablosuna sahip olmayan
hedefler `OSErrorKind.Unknown` üretir; özgün `Int` kodu ve iletisi
kullanılabilir kalır. Tanılama metni kategoriyi belirlemez.

| Tür | Anlam |
|---|---|
| `OSError` | `kind()` aracılığıyla taşınabilir sınıflandırmaya sahip yerel `code: Int` ve `message: Text`. |
| `FileDesc` | Bir `Int` dosya tanımlayıcısını saran ayrık tür (distinct type). |
| `IOVec` | Vektörlü G/Ç için bir bayt arabelleği adresi ve uzunluğu. |
| `PageSize` | `USize` takma adı. |
| `MemProt` | Okuma, yazma ve yürütme izinleri. `MemProt` üzerinde `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` veya `READ_WRITE_EXEC` kullanın. |
| `MapFlags` | Paylaşım ve yerleştirme bayrakları. `MapFlags.PRIVATE_ANON` özel anonim bir eşleme oluşturur. `MapFlags.SHARED` dosya destekli bir eşlemeyi paylaşır. |
| `SysMemoryOrdering` | `core.sys.common` içinde yer alan ve `core.sys.SysMemoryOrdering` olarak yeniden dışa aktarılan düşük düzey bellek sıralaması numaralandırması (`core.sync.atomic.MemoryOrdering` türünü gölgelememesi için kasıtlı olarak ön eklenmiştir). |

### Taşınabilir işletim sistemi hata taksonomisi — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error`, ham hedef işletim sistemi hata kodlarını (Linux/macOS üzerinde `errno`, Windows üzerinde Win32/Winsock `WinError`) platformlar arasında sayısal tabloları karıştırmadan 15 varyantlı `OSErrorKind` numaralandırmasına sınıflandırır:

| Varyant | Linux / macOS `errno` | Windows `WinError` / Winsock |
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
| `Unknown` | Diğer herhangi bir kod veya bildirilmemiş hedef | Diğer herhangi bir kod |

### C-ABI tamsayı takma adları — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

`core/sys/{linux,darwin,windows}` içindeki her `extern` bloğu, FFI sınırlarındaki ABI uyuşmazlıklarını önlemek için Verum’un doğal 64 bit `Int` türü yerine `core.sys.cabi` modülündeki genişlik sınırlı C-ABI demet yeni türlerini (tuple newtypes) kullanır:

| Verum türü | Alttaki tür | C / POSIX türü | Yaygın kullanımlar |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | Dosya tanımlayıcıları, sinyal numaraları, `errno`, bayraklar |
| `CUInt` | `(UInt32)` | `unsigned int` | İşaretsiz sayımlar ve bayraklar |
| `CLong` | `(Int)` | `long` (POSIX 64 bit) | `time_t`, yerel yazmaç genişliğinde long değerleri |
| `CULong` | `(UInt)` | `unsigned long` (POSIX 64 bit) | `ino_t`, `nlink_t`, boyutlar |
| `CSize` | `(USize)` | `size_t` | Arabellek uzunlukları, ayırma boyutları |
| `CSSize` | `(Int)` | `ssize_t` | `read`/`write`/`recv`/`send` dönüş sayımları (hatada `-1`) |
| `COff` | `(Int)` | `off_t` | `lseek` ve `mmap` ofsetleri |
| `CMode` | `(UInt32)` | `mode_t` | `open`/`chmod`/`mkdir` kip bitleri |
| `CPid` | `(Int32)` | `pid_t` | Süreç ve iş parçacığı kimlikleri (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | Kullanıcı ve grup kimlikleri |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | `bind`/`connect`/`accept`/`getsockopt` adres uzunlukları |
| `CFd` | `(Int32)` | POSIX fd (`int`) | Evrensel ham fd takma adı; nöbetçi değerler `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Sabitler {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // çalışma zamanı işletim sistemi sayfa boyutu için core.sys.page_size() kullanın
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## Çapraz platform dosya ve rastgelelik yardımcıları — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Tek bir imza altında `sys.linux` / `sys.darwin` / `sys.windows` modüllerine
dağıtım yapan platformdan bağımsız sistem çağrısı sarmalayıcıları. Bunlar, saf
Verum standart kütüphane modüllerinin (`core.database.sqlite`,
`core.security.aead`, `core.io.file`) gerçekte çağırdığı biçimlerdir.

```verum
// Dosya G/Ç — tümü konumsal, fd konumunu bozmaz
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Dosya üst verisi
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Kalıcılık
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // macOS'ta F_FULLFSYNC, Linux'ta fsync (data_only_fsync fdatasync çağırır)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Bayt aralığı önerisel dosya kilitleri (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Kriptografik rastgelelik — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Tüm sarmalayıcılar `IntrinsicHint.RequiresPermission` taşır; yetki
kapılaması çağıranın bağlam ve derleyici yetki denetimleri tarafından
zorunlu kılınır. Hatalar, ham platform kodu ve yerelleştirilmiş ileti
içeren **türlendirilmiş `OSError`** değerleridir.

`random_bytes(buf)`, `buf` arabelleğini platform CSPRNG’sinden doldurur:
Linux’ta `EINTR` durumunda yeniden deneyen doğrudan `getrandom(2)` sistem
çağrıları, macOS’ta 256 baytlık parçalar halinde
`core.sys.darwin.libsystem.safe_getentropy` ve Windows’ta `BCryptGenRandom`.
`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>`, hem
Katman 0 hem de Katman 1 AOT’de `@intrinsic("sys_getentropy", buf, len)`
üzerinden dağıtım yapar; `0 <= len <= 256` koşulunu ve `len > 0` için
boş olmayan (non-null) `buf` değerini doğrular. Katman 1 AOT’de
`verum_sys_getentropy`, sıfır doldurma geri dönüşü olmadan ve belgelenmiş
işletim sistemi ABI’leri dışında libc kullanmadan hedef üçlüsü işletim sistemi
entropisinden yararlanır — `__error` ile Darwin `getentropy`, `-EINTR`
yeniden denemeli Linux doğrudan `SYS_GETRANDOM` satır içi sistem çağrısı
döngüsü, Windows `ProcessPrng` ve desteklenmeyen hedeflerde `-ENOSYS`.

## Sayfa hizalama {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## İşletim sistemi belleği {#os-memory}

`core.sys.common` içinde çapraz platform doğrudan işletim sistemi ayırması
(`mmap` / `VirtualAlloc` destekli, CBGR’yi (yetki tabanlı nesil referansları)
atlayarak):

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

Bunlar `mem` içindeki segment ayırıcısını destekler. Platforma özgü koruma
ve öneri çağrıları (Linux/Darwin üzerinde `mmap`, `munmap`, `mprotect`,
`madvise`; Windows üzerinde `VirtualAlloc`, `VirtualFree`, `VirtualProtect`)
`core.sys.linux.mem`, `core.sys.darwin.libsystem` ve
`core.sys.windows.kernel32` içinde yer alır.

---

## İş parçacıkları ve TLS {#threads-and-tls}

`core.sys` tarafından dışa aktarılan çapraz platform iş parçacığı ve CPU yardımcıları:

```verum
public fn get_thread_id() -> UInt64          // işletim sistemine özgü TID (core.sys.common)
public fn num_cpus() -> Int                  // çevrimiçi CPU sayısı (core.sys)
```

İşletim sistemi iş parçacığı oluşturma ve düşük düzey eşzamanlama, hedefe özgü modüllerde bulunur:

| Platform modülü | İş parçacığı türleri ve yardımcılar | Eşzamanlama türleri |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (`LinuxThread` takma adı), `ThreadFn`, `ThreadError`, `spawn` (`core.sys` tarafından `spawn_thread` olarak yeniden dışa aktarılır), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (`DarwinThread` takma adı), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (ön eksiz `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` takma adları `core.sys.windows` tarafından yeniden dışa aktarılır) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (iş parçacığı yerel depolaması) {#tls-thread-local-storage}

Platform başına TLS önyükleme modülleri (`core.sys.linux.tls`,
`core.sys.darwin.tls`, `core.sys.windows.tls`), iş parçacığı başına denetim
bloğunu (`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`)
`init_main_thread_tls`, `create_thread_tls`, `cleanup_thread_tls`,
`get_current_tcb`, `get_tid_fast` ve `check_stack_guard` aracılığıyla ve ayrıca
iş parçacığı başına bağlam yuvası işlemlerini (`ctx_get`, `ctx_set`,
`ctx_clear`, `ctx_push`, `ctx_pop`) yönetir. Linux üzerinde
`core.sys.linux.tls`, TCB alanlarını düşük düzey çalışma zamanı TLS
içkinlikleri (`tls_read_ptr`, `tls_write_ptr`, `tls_read_i32`, `tls_write_i32`,
`tls_read_usize`, `tls_write_usize`) üzerinden okur ve yazar.

---

## Bağlam sistemi (V-LLSI depolaması) {#context-system-v-llsi-storage}

Dinamik `using` / `provide` sistemi, bağlamalarını VBC (Verum bayt kodu)/AOT
yuva ve çerçeve içkinlikleri (`ctx_slot_get_pointer`, `ctx_slot_set_pointer`,
`ctx_slot_clear`, `context_frame_push`, `context_frame_pop`) ile desteklenen
iş parçacığı başına TLS bağlam yuvalarında (`MAX_CONTEXT_SLOTS = 256`,
`CONTEXT_STACK_DEPTH = 8`) saklar.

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

Kullanıcı kodu bununla `provide` / `using` aracılığıyla etkileşime girer — bkz.
[Dil → bağlam sistemi](/tr/docs/language/context-system).

### `core.sys.context_ops` — ham V-LLSI TLS + DI yüzeyi {#core-sys-contextops-raw-v-llsi-tls-di-surface}

`core.sys.context_ops` içindeki ince sarmalayıcılar, yukarıdaki türlendirilmiş
`ctx_*` API’sinin bir katman altında yer alır. Ham bir `Int` anahtarlı yuva
veya `type_id` alır ve doğrudan alttaki yorumlayıcı / AOT içkinliğine
iletirler. Bu yüzeyi yalnızca çalışma zamanı uygulama kodundan kullanın;
kullanıcı kodu bunun yerine türlendirilmiş `ctx_*` ailesine başvurmalıdır.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // V-LLSI iş parçacığı başına arena tavanı

public fn tls_get(slot: Int) -> Int                    // TLS yuvasını oku
public fn tls_set(slot: Int, value: Int)               // TLS yuvasına yaz

public fn context_provide(type_id: Int, value: Int)    // DI değeri it (push)
public fn context_get(type_id: Int) -> Int             // type_id için en son provide
public fn context_end(type_id: Int)                    // en son provide'ı çıkar (pop)

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // tepeyi çıkar (Katman-1 geri çağrıyı çalıştırır)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // yığını derinliğe kırp
```

#### Katman-0 ve Katman-1 sözleşmesi {#tier-0-vs-tier-1-contract}

| İşlem | Katman 0 (yorumlayıcı) | Katman 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | `state.context_stack` üzerinden gidiş-dönüş | iş parçacığı başına TCB üzerinden gidiş-dönüş |
| `context_provide` / `context_get` / `context_end` | `state.context_stack` üzerinden gidiş-dönüş | iş parçacığı başına TCB üzerinden gidiş-dönüş |
| `defer_register` / `defer_run_to` / `defer_depth` | `(fn_id, arg)` yığınını korur — derinlik takibi doğrudur | yığını + temizleme geri çağrısı dağıtımını korur |
| `defer_execute` (geri çağrı çalıştırma) | **çalıştırılmaz** — yorumlayıcı dolaylı `fn(Int) -> Int` dağıtımını sentezleyemez | çağrı çerçevesi mekanizması üzerinden çalıştırılır |

Katman 0 altında V-LLSI TLS, bağlam ve erteleme yığını (defer-stack) izleme
içkinlikleri yorumlayıcı bağlam yığını üzerinden yönlendirilir; `defer_execute`
geri çağrı dağıtımı Katman 1 AOT içinde yerel olarak yürütülür. Uyumluluk
paketi için bkz. `core-tests/sys/context_ops/`.

---

## Değer türleri — `sys.io_engine` {#value-types-sys-ioengine}

Aşağıdaki G/Ç motoru protokolü tarafından kullanılan iyileştirme türü (refinement-typed) değer türleri.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // her zaman negatif olmayan
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### `EngineDuration` oluşturucuları ve erişimcileri {#engineduration-constructors-and-accessors}

| Oluşturucu | Döndürdüğü |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 yıl) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (1 yıl sınırı) |

| Erişimci | Döndürdüğü |
|---|---|
| `d.as_nanos()` | `d.0` (özdeşlik) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | `EngineDuration.MAX` ile sınırlar |
| `d.saturating_sub(other)` | `EngineDuration.ZERO` tabanına çeker |
| `d.to_timespec()` | POSIX `timespec` izdüşümü |

### `Fd` yüklemleri {#fd-predicates}

| Yöntem | Anlambilim |
|---|---|
| `Fd.INVALID` | nöbetçi değer `Fd(-1)` |
| `f.as_raw()` | `Int32` erişimcisi |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (geçersizse panikler) |

### Standart tanımlayıcılar {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## G/Ç motoru {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // `wait` üzerinde varsayılan uygulama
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

// CompletionOp varyantlarındaki yük alanları `public(in core.sys)` kapsamındadır.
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
    | Close { fd: Fd }              // ValidFd değil Fd — zaten kapatılmış olabilir
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // çağıranın kendi belirteci, geri yansıtılır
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
type ErrnoCode is Int32 { > 0 };    // iyileştirilmiş: bir errno asla <= 0 olmaz

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Bir sürücüye tek bir işlem aktarmak için `submit_one(op, user_data)`
kullanın. Bir toplu iş için `submit(ops)`, işlemlerden ve onların tamamlanma
etiketlerinden oluşan değişebilir bir dilimi ödünç alır. `OpBatch.submit_to`
değişebilir bir toplu iş gerektirir. `as_slice()` yöntemi inceleme için
salt okunur erişim sağlar.

Sürücü toplu işi sırayla işler. Başarılı bir sayı kabul edilen ön eki
tanımlar. İlk işlem başarısız olursa sürücü bir hata döndürür. Kabul edilen
her arabelleği, işlemi tamamlanana veya iptali doğrulanana kadar canlı tutun.
Yazılabilir arabellekleri tüm bu aralık boyunca münhasır tutun. Gönderimdeki
değişebilir ödünç alma tek başına bekleyen bir işlemin yaşam süresini zorunlu
kılmaz.

`op_timeout(ts)` iki alanlı `TimeSpec` değerini değer olarak alır.

Darwin’de iki etkisiz işlem (no-op) aynı 64 bitlik etiketi taşıyabilir. Her
biri ayrı bir sıfır baytlık tamamlanma üretir ve `user_data()` özgün etiketi
döndürür. Aynı bekleme işlemi hem anlık bir sonucu hem de bir çekirdek
zamanlayıcı olayını toplayabilir. Genel Darwin okuma ve yazma tamamlanması
hâlâ hazırlık bildirimlerini kullanır. Aktarılan baytlara gereksinim
duyduğunuzda tanımlayıcı okuma ve yazma API’lerini kullanın.

`create_io_engine` bir kuyruk derinliği alır ve `some E: IOEngine` döndürür.

Platform seçimleri:

- **Linux**: `IoUringDriver` (geri dönüş: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` ve `op_write(fd, buffer, offset)` işaretli bayt
ofsetini korur. Geçerli dosya konumundan ilerlemek için `-1`, baştan
başlamak için `0` veya konumsal G/Ç için pozitif bir ofset geçin. Her iki
oluşturucu da `-1` altındaki ofsetleri reddeder.

macOS’ta `KqueueDriver.add_read_oneshot(fd, token)` tek seferlik bir hazırlık
bildirimi kaydeder. `add_timer(id, milliseconds, token, oneshot)` bir
zamanlayıcı kaydeder. `poll(0)` hemen döner, pozitif bir zaman aşımı
milisaniye cinsinden ölçülür ve negatif bir zaman aşımı süresiz bekler.
Döndürülen sayının altındaki dizinler için `get_event(i)` okuyun. Tamamlanma
özgün 64 bitlik belirteci taşır. `close()` tanımlayıcıyı serbest bırakır ve
canlı bir sürücüyü düşürmek de onu kapatır. Okunabilir bir tanımlayıcının
baytlarını aktarması için yine de bir okuma işlemi gerekir.

`create_io_engine` arka uç başlatma hatalarını `EngineIoError` türüne
dönüştürür. Bir `OSError` için `EngineIoError.from_os(error)` veya derleme
hedefinden gelen yerel bir `Int` kodu için `EngineIoError.from_os_code(code)`
kullanın. Hiçbir dönüşüm kodu `Int32` boyutuna daraltmaz.

Bilinen kategoriler yapılandırılmış kalır; taşınabilir bir kategorisi olmayan
hatalar işletim sistemi kodlarını ve tanılama iletilerini `Other` içinde
korur. Linux, `io_uring` başlatması başarısız olduğunda `epoll` dener ve bu
geri dönüş de başarısız olursa `epoll` hatasını döndürür. Fabrika her iki
hatayı birden saklamaz.

Bu dönüştürücüler NTSTATUS değerlerini değil, errno veya WinError kodlarını
yorumlar. Windows IOCP tamamlanma yolu hâlâ doğru NTSTATUS çevirisine ve
tam genişlikte tamamlanma bayt sayılarına gereksinim duyar; taşınabilir
hata sınıflandırma desteği bu tamamlanma arka ucunun doğruluğunu kanıtlamaz.

---

## Dosya sistemi izleyicisi — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Platforma özgü çekirdek olanağı üzerinde yerel, olay güdümlü dosya sistemi
izleme:

| Platform | Arka uç |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (`inotify_init1` + `inotify_add_watch` doğrudan sistem çağrıları) |
| Windows | `ReadDirectoryChangesW` (çakışmalı [overlapped] + WaitForMultipleObjects) |

Milisaniye altı gecikme, çekirdek güdümlü; yoklama (polling) ek yükü yoktur.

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
    /// Yeni bir izleyici açar. Yerel arka uç kullanılamıyorsa veya
    /// başlatılamadıysa `Err` döndürür.
    public fn new() -> Result<FsWatcher, Text>;

    /// İzleme kümesine bir yol ekler. Aynı yol birden fazla kez
    /// eklenebilir; olaylar kayıt başına bir kez tetiklenir.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Önceden eklenmiş bir izlemeyi kaldırır. Hiç eklenmemiş bir yolu
    /// kaldırmak `Ok` döndürür.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Sonraki olay(lar)ı bekler. BOŞ LİSTE, zaman aşımının dolduğu
    /// anlamına gelir, hata değildir. Milisaniye cinsinden zaman aşımı;
    /// `-1` sonsuza dek bloklar.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

`.watch()`, `.recv()` ve `.recv_with_timeout()` yoktur — izleme kümesi
`add`/`remove` ile yönetilir ve olaylar `wait` ile boşaltılır; tek bir
çekirdek uyandırması birden fazla olay taşıyabildiği için `wait` bir LİSTE
döndürür. Sınırlı bir bekleme `wait(ms)`; bloklayan bir bekleme ise
`wait(-1)` şeklindedir.

:::caution{title="Katman 0 yorumlayıcı sınırlaması"}
`FsWatcher.new()`, herhangi bir dosya sistemi etkinliği söz konusu olmadan
önce yorumlayıcı altında panikler:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Türler sorunsuzdur — `FsEventKind` ve `FsEvent` oluşturulur, eşleştirilir ve
gidiş-dönüş yapar — ve çevresindeki `sys` katmanının geri kalanı da öyledir;
hatayı gözden kaçırmayı kolaylaştıran da budur: aynı program içinde `io.file`
üzerinden dosya okumak ve yazmak çalışır. Yukarıdaki imza `core/` tarafından
bildirilen imzadır ve bir AOT derlemesinin derlediği imzadır; `FsWatcher.new()`
işlevinin canlı yorumlayıcı yürütmesi desteklenmemektedir.
:::

---

## Bayt aralığı dosya kilitleri — `sys.locking` {#byte-range-file-locks-sys-locking}

`sys.common` içindeki platforma özgü `fcntl` (Linux’ta `F_OFD_SETLK`,
Darwin’de `F_SETLK`) ve `LockFileEx` (Windows) ilkelleri etrafında yüksek
düzeyli, türlendirilmiş sarmalayıcı. Kullanıcıya dönük yüzey, alttaki dosya
tanımlayıcısında kilit sızıntılarını önleyerek `unlock` sırasında alıcısını
tüketen afin bir `LockHandle` aracılığıyla yaşam döngüsünü ifade eder.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = "başlangıçtan dosya sonuna (EOF) kadar"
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

5 durumlu SQLite kilitleme protokolü (SHARED / RESERVED / PENDING /
EXCLUSIVE), `core.database.sqlite.native.l0_vfs.locking` içinde bu
ilkellerin üzerine inşa edilmiştir. POSIX’te yalnızca öneriseldir;
Windows’ta zorunludur; NFS desteklenmez (desteklenmeyen dosya sistemlerinde
`try_lock`, `LockError.IoFailure` döndürür).

---

## Çökmeye karşı güvenli kalıcılık — `sys.durability` {#crash-safe-persistence-sys-durability}

`sys.common` içindeki kalıcılık ilkeleri üzerinde amaca yönelik
adlandırılmış yeniden dışa aktarım yüzeyi. Çağıranlar, amacın içe aktarma
noktasında görünür olması için her şeyi kapsayan ortak ad alanına erişmek
yerine `mount core.sys.durability.{full_fsync, sync_directory}` kullanmayı
yeğler.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Platforma göre arka uçlar:

| Platform | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | `fsync(fd)` doğrudan sistem çağrısı | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (disk yazma önbelleğini boşaltır, sıradan `fsync`’ten daha güçlüdür) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | etkisiz işlem (NTFS dizin güncellemelerini eşzamanlı olarak günlüğe yazar) |

[`core.database`](/tr/docs/stdlib/database) tarafından WAL çerçevesi
boşaltma ve denetim noktası arasında ve [`core.io`](/tr/docs/stdlib/io)
tarafından atomik yaz-ve-yeniden-adlandır kalıcılığı için kullanılır.

---

## Başlatma {#initialization}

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

// `SysInitPanicInfo` ve konumu `SourceLocation` yerine üç düz alan
// olarak taşır. İş parçacığı kimliği (thread id) yoktur.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` hiçbir parametre almaz ve TLS, bağlam sistemi, CBGR
ayırıcısı ile panik işleyicisini sırayla başlatır (`verum_shutdown()`
bunları ters sırada sonlandırır). Hata kolları başlatılamayan alt sistemi
her biri bir `reason` ile adlandırır. `panic_impl` işlevi asla dönmez.

Güvensiz (`unsafe`) `core.sys.init.set_panic_handler` işlevi tek bir geri
çağrı alır. Geri çağrı `&SysInitPanicInfo` alır, `()` döndürür ve asla
paniklememelidir. Derleyici, geri çağrının eşzamanlı çalıştığını ve
yakalanan her değeri düşürmenin askıya almadan tamamlanabileceğini
denetler.

Keyfi bir `fn(&SysInitPanicInfo)` kabul eden bir sarmalayıcı, yakalanan
değerlerle ilgili garantiyi kaybeder. Bu parametreyi `set_panic_handler`
işlevine iletmek `unsafe` bir blok içinde bile başarısız olur. Doğrudan
adlandırılmış eşzamanlı bir işlev geçin veya derleyicinin yakalamalarını
denetleyebileceği bir kapanış (closure) kaydedin.

---

## Zaman işlemleri — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops`, [`core.time`](/tr/docs/stdlib/time) modülünün üzerine
oturduğu sistem çağrısı düzeyindeki katmandır. İki kayıt türü ve küçük bir
serbest işlev yüzeyi, çalışma zamanı
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`
(yorumlayıcı / Katman 0) ve `crates/verum_codegen/src/llvm/platform_ir.rs`
(AOT / Katman 1) içinde uygulanan `@intrinsic` ile süslenmiş üç ham işleve
(`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`)
yönlendirilir.

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Yöntem | Döndürdüğü | Anlambilim |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Monoton saat okuması — negatif olmayan, ardışık çağrılarda azalmayan. POSIX `clock_gettime(CLOCK_MONOTONIC)` / eşdeğeri. |
| `t.elapsed()` | `SysTimeOpsDuration` | Duration olarak ifade edilen `now() - t.nanos`. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Oluşturucu | Döndürdüğü |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| Erişimci | Döndürdüğü |
|---|---|
| `d.as_nanos()` | `d.nanos` (özdeşlik) |
| `d.as_micros()` | `d.nanos / 1_000` (sıfıra doğru tamsayı kırpması) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

Erişimci zinciri bir iyileştirme (refinement) oluşturur:
`d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Serbest işlevler {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // d.nanos kadar uyu
public fn sleep_ms(ms: Int)              // ms milisaniye uyu
public fn sleep_secs(s: Int)             // s saniye uyu
public fn wall_clock_ms() -> Int         // Unix çağından (epoch) beri milisaniye (duvar saati)
```

### Uyumluluk ve bilinen sınırlamalar {#conformance-open-defects}

Modül başına kapsam için [aşağıdaki modül durumu tablosuna](#module-status)
bakın. Hem aritmetik API’si (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) hem
de saat API’si (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`)
yorumlayıcı ve AOT altında geçer.

---

## Dosya işlemleri — `sys.file_ops` {#file-operations-sys-fileops}

Kurallı POSIX dosya sistem çağrıları üzerinde ince Verum tarafı ara katmanı.
`OpenMode` yeni türü (newtype), çağıranların platforma özgü sabitleri
doğrudan içe aktarmak zorunda kalmaması için kurallı `O_*` bayrak bit
örüntülerini paketler.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // ENOENT durumunda None
public fn write_file(path: Text, content: Text) -> Bool  // başarıda true
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // eksikse false
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // -1 nöbetçi değeri
```

Hata sözleşmesi bu katmanda bilerek kayıplıdır — çağıran bir `Maybe` veya
`Bool` alır ve yapılandırılmış hata yayılımı gerekiyorsa `errno` değerine
ayrıca başvurması beklenir. `core.io.fs`, `Result<T, OSError>` üzerinden
yönlendirilen daha üst düzey biçimdir.

---

## Süreç işlemleri — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // stdout_fd < 0 olduğunda ""
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` ve `arg_count()`, `core.base.env` ile aynı çağrıyı açığa çıkarır.
İsteğe bağlı dizinli erişim için `core.base.env.arg(i)` kullanın. Çağıran
`0 <= i < arg_count()` koşulunu doğruladığında `arg_unchecked(i)` kullanın.
Aralık dışı bir dizin yürütmeyi durdurur.

`core.sys.common` içindeki düşük düzey `init_process_args(argc, argv)` girişi
ve onun `core.base.env` yönlendirme API’si güvensizdir (`unsafe`). Yönetilen
bir referans değil, işletim sisteminin sahip olduğu `*const *const Byte`
argüman tablosunu kabul eder. Çağıran, diğer iş parçacıklarını başlatmadan
önce bunu bir kez başlatmalı ve tabloyu ve NUL sonlandırmalı dizgelerini
süreç yaşam süresi boyunca canlı tutmalıdır. Ham argüman ve ortam alıcıları
bu sahiplik sözleşmesini korur; yerel bir arabelleğin yaşam süresini
uzatmazlar. macOS üzerinde `core.sys.darwin.libsystem.process_environment()`
süreç ortam tablosunu okur; çağıranlar erişimi bu ortamdaki değişikliklerle
eşzamanlamalıdır.

---

## Yerel fork-güvenli süreç başlatma — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

`core.io.process` ve `core.shell` modüllerini destekleyen, Linux ve macOS için
doğrudan sistem çağrılı `pipe` + `fork` + `dup2`/`dup3` + `execve` gerçeklenimi
(sıfır libc, sıfır C ara katmanı). `fork()` sonrasında kesinlikle asenkron sinyal
güvenli kalmak için üst süreç çatallanmadan önce bitişik bir NUL sonlandırmalı
`argv` bayt yığını ve işaretçi tablosunu önceden oluşturur; alt süreç asla
ayırma yapmaz, kilit almaz veya çalışma zamanı TLS’sine dokunmaz ve `dup` veya
`execve` başarısız olursa doğrudan `_exit(127)` / `exit_group(127)` ile çıkar.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // borulanmamışsa -1
    public stdout_fd: Int,   // borulanmamışsa -1
    public stderr_fd: Int,   // borulanmamışsa -1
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

`native_fd_write_all` ve `native_fd_read_chunk` 4096 baytlık yığın
arabelleklerinde çalışır ve `EINTR` durumunu dahili olarak yeniden dener.
Windows üzerinde dört işlevin tümü, çağıranları `core.io.process` modülüne
yönlendiren `Result.Err(...)` döndürür.

---

## Sinyal ilkelleri — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal` (Halka 3), çapraz platform `Signal` ADT’sini (saf `to_raw`,
`from_raw`, `name` ve `is_catchable` yöntemleriyle 18 POSIX varyantı), ham düzenleme
denetimini (`ignore_signal`, `reset_signal`, `raise_signal`), atomik
`SignalFlag` türünü, yakalamayan otomatik süreç geri çağrılarını (`on_signal`),
kapsamlı yakalama kayıtlarını (`affine SignalRegistration`) ve 6 varyantlı
`SignalError` taksonomisini sahiplenir. Platform çekirdek izlemeleri
`core.sys.linux.signal_watch.SignalWatch` ve
`core.sys.darwin.signal_watch.SignalWatch` içinde yer alır.

Tam sinyal numarası tablosu, üç katmanlı mimari (`core.sys.signal` →
`core.signal` → `core.shell.signal`) ve asenkron kullanım örnekleri için
**[`core.signal`](/tr/docs/stdlib/signal)** sayfasına bakın.

---

## Ham TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Yalnızca FFI geri dönüş soket türleri. Kullanıcıya dönük zengin API
[`core.net.tcp` / `core.net.udp`](/tr/docs/stdlib/net) içinde yer alır —
buradaki `RawTcpStream`, `RawTcpListener`, `RawUdpSocket`, kullanıcı kodunun
IoEngine asenkron sınırı etrafından açıkça dolaşmadıkça (örneğin düşük
düzey test düzeneklerinde) başvurmaması gereken ham biçimlerdir.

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

`Raw*` ad ön eki zorunludur — yeniden adlandırmadan önce yalın `TcpStream` /
`TcpListener` / `UdpSocket` adları zengin `core.net.*` API’sini sessizce
gölgeliyor ve `addr.port()` yöntem aramasını bozuyordu.

---

## Modül durumu {#module-status}

Her `core.sys.*` modülü, yüzeyin hangi bölümlerinin uyumluluk testinden
geçtiğini ve hangilerinin kısmi kaldığını görebilmeniz için açık bir
uyumluluk durumu taşır. Durum, hem `verum test --interp` (Katman 0 VBC
yorumlayıcısı) hem de `verum test --aot` (Katman 1 LLVM AOT) altında
`core-tests/sys/<module>/` tarafından çalıştırıldığı şekliyle modülün API
yüzeyi üzerindeki doğruluk tablosudur.

| Durum | Anlam |
|---|---|
| **complete** | **stable** durumunun gerektirdiği her şey artı uyumluluk envanterinin en üst not için belirlediği kapsam çıtası: özellik testleriyle sabitlenmiş cebirsel yasalar, doğrulanmış çapraz standart kütüphane entegrasyonu ve modülün denetim bulgularının indirilmiş veya yönlendirilmiş olması. **stable** bir modül bunlar indiğinde **complete** durumuna yükselir — ikisi eş anlamlı değildir. |
| **stable** | Her genel yöntem uyumluluk testinden geçmiştir. Cebirsel yasalar kapsamlı veya geniş etki alanlı özellik testleriyle sabitlenmiştir. Çapraz standart kütüphane entegrasyonu doğrulanmıştır. Yorumlayıcı ve AOT her testte mutabıktır. Üretimde güvenle bağımlı olunabilir. |
| **partial** | Genel API’nin bir alt kümesi uyumluluk testinden geçmiştir. Geri kalanı, kapsamı engelleyen belirli kusurları sabitleyen `@ignore`’lu (veya geçici çözüm tarzı) testler aracılığıyla `regression_test.vr` içinde çalıştırılır. Yoksayılmayan API yüzeyi güvenlidir; diğer her şey modül bazında "Open defects" altında belgelenmiştir. |
| **regression-only** | Modül, yukarı akış standart kütüphane / dil düzeyi kusurları tarafından kapılanmıştır. Genel API testleri devre dışı bırakılmıştır; yalnızca `@ignore`’lu regresyonlar kusur biçimlerini kilitler. Üretimde kullanmayın. |
| **undocumented** | Bu başvurudaki belgeler yetkilidir ve modül `core-tests/` uyumluluk paketi üzerinden yönlendirilmez. Geçerli sayfa kaynağın en iyi çabayla alınmış bir anlık görüntüsüdür; çalışma zamanı davranışından sapabilir. |
| **unverified** | Uyumluluk paketi bu modüle karşı çalıştırılmamıştır, bu nedenle satırındaki hiçbir şey bir ölçüm değildir. **undocumented** durumundan farklıdır: modül `core-tests/` içine yönlendirilmiştir, ancak bir sonuç talep etmeye başlayan canlılık denetiminden bu yana hiçbir sonuç kaydedilmemiştir. |

| Modül | Durum | Uyumluluk paketi |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — tür düzeyi yüzeyi kapsanmıştır: `PAGE_SIZE`, sayfa hizalama yardımcıları, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` ve `ACCESS_*` / `SEEK_*` / `F_*LCK` sabit aileleri artı bağlam yuvası sınırları. |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — `OSErrorKind` 15 varyantlı taşınabilir taksonomi doğrudan yorumlayıcı altında kapsanmıştır; hedef başına kod sınıflandırması (`native_error_kind`, `native_error_message`) `core-tests/sys/common` üzerinden geçişli olarak çalıştırılır. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — birim, özellik ve regresyon paketleri, demet-yeni-tür (tuple-newtype) oluşturma üzerinden gidiş-dönüş yapan her C ABI takma adını (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) ve `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR` nöbetçi değerlerini kapsar. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — birim, özellik, entegrasyon ve regresyon paketleri; modüller arası serbest işlev çağrıları dahil olmak üzere tek bit, maske, alan maskesi ve çıkar-ekle gidiş-dönüşlerini kapsar. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — `BarrierKind` varyantları ve dağıtımı, `compiler_barrier`/`dmb`, `MemoryFlags` bit alanı yasaları ve `MemoryRegion.end`/`.contains` `--interp` altında geçer. `MemoryFlags` sabitleri ve `MmioRegister<T, MODE>` / `VerifiedRegister` donanım eşlemeli yolları kısmi kalır. |
| `interrupt.vr` | **partial** | `InterruptCell<T>`, engelleyici olmayan durum güncellemelerini, münhasır ödünç almaları ve başarısız bir güncellemenin algılanmasını destekler. Barındırılan `CriticalSection`, donanım kesme maskesini işletim sistemi denetiminde bırakır. [Kesme uyumluluk paketi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — hem aritmetik API’si (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) hem de saat API’si (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) `--interp` ve `--aot` altında geçer. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — `OpenMode` bit örüntüleri (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), kurallı `core.intrinsics.runtime.os.{__file_*_raw}` bağlamaları ve eksik yol hata nöbetçi değerleri kapsanmıştır; canlı geçici dizin okuma/yazma entegrasyonu kısmi kalır. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — `Raw*` kurallı adları (`core.net.*` gölgelemesinden kaçınan `RawTcpStream` / `RawTcpListener` / `RawUdpSocket`), fd gidiş-dönüşü ve yönlendirilemeyen bağlantı noktalarında `None` döndüren `connect` kapsanmıştır. Canlı soket gidiş-dönüşleri bir düzenek çifti bekleyerek ertelenmiştir. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0`, `SysChild` geçersiz-fd kısa devresi ve `args`/`arg_count` tutarlılığı kapsanmıştır; canlı `spawn`/`run` entegrasyonu kısmi kalır. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — Birim, özellik, entegrasyon ve regresyon paketleri. 8 yakalama yapılandırması (2^3 Bool üçlüsü) boyunca `SpawnResult` kayıt türü oluşturma + her alan izdüşümü özdeşliği; geçerli fd’lerden -1 fd nöbetçi değeri ayrıkığı; özel `ForkOutcome` ADT’si üzerinden `fork(2)` pid üçlü ayrımı; `SpawnResult × List<SpawnResult>` filo yinelemesi + `Result<SpawnResult, Text>` hata hunisi + 4 varyantlı `CaptureMode` dağıtımı + `Maybe<SpawnResult>` yükseltmesi. Canlı sistem çağrısı yüzeyi (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + Windows yolu ertelenmiştir. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, sarmalayıcı dönüşleri boyunca `tls_set`/`tls_get` kalıcılığı, `context_provide`/`context_get`/`context_end` DI üçlüsü ve `defer_depth` takibi `--interp` altında geçer; `defer_execute` geri çağrı çalıştırması yalnızca Katman-1 AOT olarak kalır. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — macOS yorumlayıcısı gerçek sinyalleri süreç geri çağrılarına ve kapsamlı kayıtlara iletir. Yerel macOS yürütülebilir dosyası ayrıca yoksayılan ve varsayılan düzenlemeleri (dispositions) destekler. [Sinyal yönetimi](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — `FsEventKind` 5 varyantlı (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`) + `Clone` uygulaması + `FsEvent` kayıt gidiş-dönüşü sabitlenmiştir. Entegrasyon paketi kapsamlı 5 varyantlı dağıtım + `is_content_mutation` yüklemi (`Created`/`Modified`/`Deleted` ve `Renamed`/`AttribChanged`) + `List<FsEvent>` üzerinde `events.iter().filter(content_mutation).count()` indirgemesi + varyant örüntü gidiş-dönüş özdeşliği ekler. `FsWatcher.new()` / `add` / `remove` / `wait` kapsanmamıştır ve nedeni eksik bir düzenek değildir: `FsWatcher.new()`, herhangi bir dosya sistemi etkinliğine ulaşılmadan önce çözümlenmemiş bir modüller arası taslak nedeniyle yorumlayıcı altında panikler. Yukarıdaki uyarı kutusuna bakın. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — `EngineDuration` halka cebiri (`from`/`as` ölçekleme, doygun toplama/çıkarma, özdeşlik yasaları) + `Fd` bölümü (`valid ↔ raw >= 0`) + `Fd.INVALID = -1` + `TimeSpec` kaydı uçtan uca sabitlenmiştir. Entegrasyon paketi `MAX` sınırlamasında `saturating_add` + bileşik saniye altı değerler boyunca `EngineDuration ↔ TimeSpec` gidiş-dönüşü + `Fd × Maybe` `open(2)` hunisi + `List` üzerinde katlama yoluyla `EngineDuration` en büyüğü örüntüsü + `Maybe` örüntü eşlemesi üzerinden `TimeSpec` yükseltmesi ekler. `IOEngine` protokol gidiş-dönüşü + 16 varyantlı `CompletionOp` + `Port`/`BoundPort` iyileştirme doğrulaması + `RawSocketAddr` V4/V6 ertelenmiştir. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — 6 varyantlı `InitError` (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`) + `Eq` yasaları (yansıma / simetri / yük duyarlı) + `.message` içerikleri sabitlenmiştir. `verum_init` / `verum_shutdown` / `panic_impl` ertelenmiştir (önyükleme zamanı + sonlandırma zamanı; süreç içi testlerin kapsamı dışındadır). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — Amaca yönelik adlandırılmış yeniden dışa aktarımlar (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`), `public mount core.sys.common.X` zinciri üzerinden çözümlenir. Hata hunisi (geçersiz fd üzerinde `Result<(), OSError>`), geçersiz fd taramasıyla `full_fsync` + `data_only_fsync` boyunca sabitlenmiştir. Mutlu yol gidiş-dönüşü + `pread`/`pwrite`/`sync_directory` CBGR bayt dilimi ertelenmiştir. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — `FileLockKind`, `LockRegion` ve `LockError` veri sözleşmeleri kapsanmıştır. Bölge yasaları yansıma, simetri, ayrıklık, bitişiklik, tek baytlık çakışma ve `-1` EOF nöbetçi değerini içerir. Canlı `try_lock`/`unlock` gidiş-dönüşleri bir fd düzeneği gerektirir. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — kurallı BSD errno değerleri (`EAGAIN=35`, `EWOULDBLOCK` takma adlı, `ENOENT=2` evrensel), ayrıklıklı sınıflandırıcı yüklemleri ve `Int` üzerinde tamlık denetimleri. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — POSIX/BSD sabitleri (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), `PROT_*` ikinin kuvveti cebiri, `SEEK` bölümü, Darwin’e özgü bayraklar (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`) ve `@intrinsic("sys_getentropy", buf, len)` aracılığıyla `safe_getentropy`. Kalan canlı FFI sarmalayıcıları kısmi durumdadır. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), `VM_PROT_*` 3 bitlik ikinin kuvveti (`DEFAULT=READ\|WRITE=3`, `ALL=7`) ve `KernReturn(Int32)` genişlik denetimleri. Canlı Mach FFI ertelenmiştir. |
| **`darwin/thread`** | **partial** | Yerel macOS üzerinde `DarwinThread.spawn`, kendi TLS’sine sahip yeni bir pthread üzerinde eşzamanlı bir geri çağrı çalıştırır. Çalışan bunu kullanırken çağıran opak argümanı geçerli tutmalıdır. `join()` çalışanın sonucunu döndürür ve ikinci bir birleştirme `DarwinThreadError.AlreadyJoined` döndürür. Yakalamaları olan bir geri çağrı, iş parçacığı oluşturulmadan önce `DarwinThreadError.CapturedCallback` döndürür. Yorumlayıcı, yalıtılmış pthread yürütmesinin desteklenmediğini bildirir. [Uyumluluk paketi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — `CLOCK_*_ID` sabitleri (`MONOTONIC=6`, Linux’un `1` değerinden farklı), ikili ayrıklık ve çekirdek aralığı sınırları. Canlı saat okuyucuları ertelenmiştir. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — Her pthread, önünde bir korumalı yerel sayfa bulunan bir denetim bloğuna sahiptir. `guard_page_size()` libSystem tarafından bildirilen sayfa boyutunu döndürür. Oluşturma ve arama, temizleme veya iş parçacığı çıkışına kadar çağıran iş parçacığında geçerli ham işaretçiler açığa çıkarır. `get_tid_fast()` önbelleğe alınmış çekirdek iş parçacığı kimliğini bu eşlemeden okur. Başlatma öncesinde ve temizleme sonrasında `None` döndürür. Bağlam yuvası sıfırları boş bağlamaları temsil eder. Uyumluluk paketi sayfa boyutunu, yuva ve derinlik sınırlarını ve `SysTlsError` türünün sekiz varyantını kapsar. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — `DarwinIoDriverError` ve `DarwinIoOpKind` varyantları, `from_errno`, `is_retryable` ve `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. Hazırlık durumu gerçek bir boru, tek seferlik zamanlayıcılar ve reddedilen bir kayıt ile denetlenir. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — `libsystem`, `mach`, `errno`, `tls`, `io`, `thread` ve `time` boyunca şemsiye yol eşdeğerliği. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (Darwin’in `35` değerinden farklı), `EWOULDBLOCK≡EAGAIN`, düşük POSIX `1..=30` dizi ayrıklığı ve yüklem ayrıklığı. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), Linux’a özgü `MAP_*` (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`) ve ikili ayrıklık. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — Linux saat kimlikleri (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) ve ikili ayrıklık. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — `AT_*` yardımcı vektör sabitleri (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) ve ardışık UID/EUID/GID/EGID kimlikleri. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — `CLONE_*` bayrakları (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17` ve ikili ikinin kuvveti ayrıklığı. Canlı `clone(2)` ertelenmiştir. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — `arch_prctl` işlemleri (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC` ve `MAX_CONTEXT_SLOTS=256`. Canlı TCB ertelenmiştir. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — `io_uring` `SETUP` / `ENTER` / `REGISTER` sabitleri ve bit bayrakları. Canlı `io_uring` halkası ertelenmiştir. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — mimariden bağımsız ABI sabitleri (`TIOCGWINSZ`, `fcntl` işlemleri, `FD_CLOEXEC`, `O_NONBLOCK`, bekleme bayrakları, futex işlemleri). `SYS_*` numaraları ve ham `syscall6` ertelenmiştir. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — aarch64 `SYS_*` numaraları (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, ardışık okuma/yazma bloğu, `SYS_FSYNC+1=SYS_FDATASYNC`). x86_64 değerleri kapılanmıştır. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — `PROT_*`/`MAP_*` ayrıklığı, `MAP_ANON≡MAP_ANONYMOUS`, `errno` sınıflandırması, `CLOCK_*` ayrıklığı ve çapraz platform ayrışma denetimleri. AOT doğrulaması bir Linux hedefi (`@cfg(target_os="linux")`) gerektirir. |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — `BpfError` 8 varyantlı ADT (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), `Display`, `Eq` yasaları, toplama hunileri ve errno duyarlı hata sınıfı dağıtımı. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — Saf Verum `SYS_BPF` harita yükleyicisi; `MapType` ayırt edici birebirliği ve kablo etiketleri, `MapConfig` sınırları, tanımlayıcı alanları ve sonuç/değer arabelleği biçimleri kapsanmıştır. Canlı `bpf(2)` sistem çağrısı CRUD işlemleri BPF izinlerine sahip bir Linux ana bilgisayarı gerektirir. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — Saf Verum `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` program yükleyicisi ve bağlayıcısı (x86_64 ve aarch64 UAPI `<linux/bpf.h>`, sıfır libc, sıfır C ara katmanı); `ProgramType` ve `AttachType` ayırt edicileri, bayt kodu ve tanımlayıcı gidiş-dönüşleri, ayrık bağlantı/program fd’leri, lisans alanları ve doğrulayıcı/hata sonuç biçimleri kapsanmıştır. Canlı yükleme ve bağlama bir Linux ana bilgisayarı gerektirir. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — şemsiye yeniden dışa aktarım veri sözleşmeleri ve saf Verum XDP/TC/soket-filtresi/izleme-noktası/kprobe/cgroup program, harita ve bağlantı montajı kapsanmıştır. Canlı `load_program`, bağlama ve harita işlemleri bir Linux ana bilgisayarı gerektirir. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — dört önem derecesi etki alanının tamamını kapsayan `NTSTATUS` sabitleri, önem derecesi biti dağıtımı (`is_success` / `is_information` / `is_warning` / `is_error`), bit alanı erişimcileri (`code` / `facility` / `status_code`), `to_win32_error`, `name()` ve yeniden dene/bulunamadı/erişim reddedildi sınıflandırıcıları. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — Win32 sabitleri (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, standart tanıtıcılar, `TLS_OUT_OF_INDEXES`) ve bit maskesi ayrıklığı. FFI bağlamaları (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) Windows çalıştırıcısına ertelenmiştir. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — `Handle` yeni türü, `OBJ_*` nesne özniteliği bayrakları, standart ve `FILE_*` erişim maskesi sabitleri ve `NtCreateFile` düzenleme kodları. `Nt*` FFI bağlamaları Windows çalıştırıcısına ertelenmiştir. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, yığın/koruma sayfası sabitleri ve `Display` ile 8 varyantlı `WindowsTlsError` ADT’si. TCB ayırma ve `TlsAlloc` Windows çalıştırıcısına ertelenmiştir. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — zaman ölçeği sabitleri, `WINDOWS_EPOCH_OFFSET` ve `WindowsDuration` aritmetiği ile dönüşümleri. `WindowsInstant` (`QueryPerformanceCounter`), `sleep` ve `system_time` Windows çalıştırıcısına ertelenmiştir. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, `Once` durum sabitleri ve `message()` ile 11 varyantlı `WindowsThreadError` ADT’si. Canlı iş parçacığı/eşzamanlama ilkelleri Windows çalıştırıcısına ertelenmiştir. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — Windows soket sabitleri (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) ve `WindowsSockaddrIn` / `WindowsSockaddrIn6` düzenleri. `ws2_32.dll` FFI bağlamaları Windows çalıştırıcısına ertelenmiştir. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, zaman aşımı sabitleri ve `WindowsIoToken` gidiş-dönüşleri. `IocpDriver` ve asenkron G/Ç işlemleri Windows çalıştırıcısına ertelenmiştir. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Windows alt modülleri arasında şemsiye erişilebilirliği ve değer koruması — belgelenmiş her yeniden dışa aktarım (`NtStatus` + `STATUS_*` / `kernel32` `Handle` sabitleri + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / TLS sabitleri / zaman ölçeği merdiveni / winsock POSIX-uyumluluk ayrışma kataloğu) derleme zamanında çözümlenir ve çalışma zamanında beklenen değeri üretir. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — Birim, özellik, entegrasyon ve regresyon paketleri. `BumpAllocator` artım aritmetiği (hizalama yuvarlaması, ardışık ayırmalar, OOM nöbetçi değeri 0 döndürür, sıfırlama anlambilimi) + `used() + remaining() == capacity()` değişmezi + monoton azalan kalan + arabellek tabanına göre hizalama sözleşmesi + OOM-ofseti-ilerletmez kusur sınıfı sabitlemesi. Pozitif + sıfır kapasiteler üzerinde `RingBuffer` boş/dolu/uzunluk değişmezleri. `PanicAction` 3 varyantlı kapsamlı dağıtım. Entegrasyon: `Maybe<Int>` OOM hunisi + önyükleyici yapı tablosu örüntüsü + iki bağımsız ayırıcının birlikte yaşaması + `List<Int>` işaretçi toplama artan sırası. Uçucu (volatile) MMIO it/çek ve `@cfg(runtime="embedded")` kapılı yollar (`set_panic_action` / `embedded_panic` / `Custom` işleyici) dil düzeyindeki gömülü uyumluluk paketi tarafından kapsanır. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — Birim, özellik, entegrasyon ve regresyon paketleri. `Int`/`Text`/`Bool`/`Int.max`/`Int.min` sınırları üzerinde `block_on` özdeşliği; 3 işlev biçimi üzerinde `spawn_sync` satır içi yürütme özdeşliği; `SyncChannel<T>` iki durumlu yaşam döngüsü (`Empty → Full(T) → Empty`) + `Full` üzerine gönderim mevcut olanı korur (kusur sınıfı sabitlemesi) + `Empty` üzerinde alım `None` döndürür + N döngülü değişim `Empty` durumuna döner; `Int` etki alanı üzerinde `NoOpMutex<T>` yük özdeşliği taraması + kilitle/kilidi aç değeri korur. Entegrasyon: `List<Int>`’i toplayıcıya boşaltan + alınanları `List` içine geri toplayan `SyncChannel` üretici/tüketici boru hattı + 8 döngülü yeniden iletim örüntüsü; `NoOpMutex<IntPair>` özel kayıt yükü. `@cfg(runtime="none")` derleme kipi kapı doğrulaması ve derleme zamanı `select`/kanal reddi ayrı olarak izlenir. |
| `mod.vr` (şemsiye)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS` ve yeniden dışa aktarılan türler (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`) boyunca şemsiye yeniden dışa aktarım yolu eşdeğerliği ve sabit değişmezleri. Platform koşullu yeniden dışa aktarımlar (`linux`/`darwin`/`windows`) ve `@cfg(runtime=*)` bağlamaları hedefe özgü doğrulama gerektirir. |

---

## Bit alanları ve MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — bit işleme ilkelleri {#core-sys-bitfield-bit-manipulation-primitives}

> **Durum: kısmi (partial)**.
>
> 8 serbest işlev ile birlikte `field_mask` ve `USIZE_BITS`,
> `core/sys/bitfield.vr` içinde tanımlanır ve `core/sys/mod.vr`
> (`bitfield.{...}`) üzerinden yeniden dışa aktarılır. Uygulama `pure` ve
> `@inline(always)` niteliklidir; belgelenen `width == 0` ve
> `width >= USIZE_BITS` sınırları dışında dallanmasızdır — tekbiçimleştirme
> (monomorphisation) altında her çağrı bir veya iki CPU komutuna indirgenir
> ve argümanlar derleme zamanı sabitleri olduğunda katlanır (folds).
>
> `--interp` altında birim, özellik, entegrasyon ve regresyon paketleri,
> modüller arası serbest işlev çağrılarını ve bit alanı gidiş-dönüşlerini
> kapsar. Katı AOT altında şemsiye bit alanı yeniden dışa aktarımları
> (`mount core.sys.{extract_bits}` gibi) ve `USize` değerleri üzerindeki
> bitsel DEĞİL (`!mask`) temiz bir şekilde derlenir; daha geniş AOT paketi
> denkliği ayrı olarak izlenir.

#### Kurallı API yüzeyi {#canonical-api-surface}

Tüm işlemler, `BitfieldElement` protokolünün ortak `to_bits / from_bits`
diliyle eşleşen platforma özgü bit alanı sözcüğü olan `USize` üzerinde
çalışır. Herhangi bir 64 bit hedefte LLVM indirmesi `UInt64` ile bit
düzeyinde özdeştir; 32 bit gömülü hedeflerde `USize` 32 bite daralır ve
işlemler bunu izler.

```verum
mount core.sys.bitfield;

// --- Bit genişliği sabiti --------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Tek bit işlemleri -----------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Maske işlemleri -------------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Alan işlemleri --------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Sınır tablosu {#boundary-table}

`N = USIZE_BITS` olsun. Her alan işlemi, çağrının ana bilgisayar komut
kümesi tuhaflıklarından bağımsız olarak `0..=N` üzerinde tam (total)
olması için sınır durumlarını sıcak yoldan dışarı çıkarır.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (alan yok, değişiklik yok) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (tam) | `value` (tam doğrudan okuma) | `bits` (tam üzerine yazma) | `!0` (tümü birler) |

`width >= USIZE_BITS` yükseltmesinin var olma nedeni, LLVM’nin `N >= bit_width`
olduğunda `shl ?, N` komutunu zehir (poison) olarak tanımlamasıdır; x86_64’te
donanım ayrıca kaydırma sayısını `N-1` ile maskeleyerek "tümü birler" yerine
`1 << 0 = 1` üretir. Bu yükseltme olmadan sıcak yol ifadesi sınırda tanımsız
davranış (UB) üretirdi; bununla birlikte her çağrı tanımlıdır.

#### Cebirsel yasalar {#algebraic-laws}

Her işlem bir cebirsel sözleşme taşır:

| İşlem | Yasa |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Eşgüçlü (Idempotent)**: aynı maske/dizin ile iki kez uygulamak, bir kez uygulamakla aynıdır. |
| `toggle_bit` | **Kendi tersi (Self-inverse)**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Gidiş-dönüş (Round-trip)**: herhangi bir `o + w ≤ USIZE_BITS` için `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)`. |
| `field_mask` | **Ayrık birleşim**: `o + w + k ≤ USIZE_BITS` olduğunda `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`. |
| `insert_bits` | **Bitişik alan bağımsızlığı**: `[o, o + w)` dışındaki her biti değiştirmeden bırakır. |
| `test_bit` ↔ `extract_bits` | Her `n < USIZE_BITS` için `test_bit(v, n) == (extract_bits(v, n, 1) == 1)`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (tek bit biçimi, birim maskeye özelleştirilmiş maske biçimidir). Aynı durum `clear_bit` ↔ `clear_bits` için de geçerlidir. |

#### Çağıran sözleşmeleri (çalışma zamanında ZORUNLU KILINMAZ) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  *_bit işlemleri için
offset + width <= USIZE_BITS    *_bits / extract / insert için
width <= USIZE_BITS             field_mask / extract / insert için
```

Bunları ihlal etmek, alttaki kaydırmanın LLVM zehir değerini sessizce
üretir; aşağı akış hesaplamaları tanımlı-ama-çöp olarak kalır. Bit alanı
kod üretimi çağrı noktaları bu değişmezleri çevreleyen `@bits(N)`
ek açıklamalarından kanıtlar; bu nedenle çalışma zamanı denetimleri salt
ek yük olurdu.

#### Örnek — paketlenmiş sensör örneği {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16 bitlik paketlenmiş örnek: 4 bitlik kanal | 12 bitlik değer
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

#### `BitfieldElement` ve `Bitfield` protokolleri {#bitfieldelement-and-bitfield-protocols}

Protokoller derleyici tarafından üretilen `@bitfield` türlerinin temelini
oluşturur (aşağıdaki `@bitfield` özniteliğine bakın):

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

Derleyici, `@bitfield` ile ek açıklanmış herhangi bir tür için `Bitfield`
protokolünü otomatik türetir. Bit alanı alanlarının kesin bir kısıtlaması
vardır: adresleri alınamaz (`&field` yasaktır). Toplam bitler bayt
sınırlarına hizalanmalıdır (veya açıkça `@padding` kullanılmalıdır).

#### `@bitfield` özniteliği ve türetilmiş türler {#bitfield-attribute-and-derived-types}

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

Derleme zamanı doğrulama yardımcıları (`@bitfield` indirmesi tarafından
kullanılır):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Bilinen sınırlamalar {#open-defects}

Modüller arasında sabitleri veya yalın varyantları içe aktaran çağıranları
iki dil düzeyi sınırlaması etkiler:

| Alan | Sınırlama | Geçici çözüm |
|---|---|---|
| Seçici `public const` bağlamaları | `mount X.{public_const}` kod üretimi için sabit adını kaydetmez ve tanımsız bir değişken bildirir. | Modül nitelikli erişim kullanın (`mount X; X.CONST`). |
| AOT altında yalın varyant dönüş ifadeleri | AOT derlemesi, bir dönüş ifadesindeki nitelenmemiş bir varyant için `undefined variable: <VariantName>` bildirebilir. | Varyantı tür adıyla niteleyin (örneğin `Resolution.RsSeconds`). |

### MMIO — bellek eşlemeli G/Ç {#mmio-memory-mapped-i-o}

```verum
// Kip, erişimin nasıl sıralandığını değil donanımın neye izin verdiğini
// söyler — her MMIO erişimi yapısı gereği uçucudur (volatile).
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// Kipi saklamak yerine kiple parametrelenen ve derleme zamanında
// bir adresten oluşturulan `MmioRegister`.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// core.intrinsics.lowlevel.mmio'dan, burada yeniden dışa aktarılır.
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

Sonraki bellek işlemlerinin yazmaç okumasını izlemesi gerektiğinde
`volatile_load_acquire` kullanın. Önceki işlemlerin yazmaç yazmasından önce
gelmesi gerektiğinde `volatile_store_release` kullanın. `core.sys.mmio`
ayrıca `barrier` çağrıları için `BarrierKind` türünü dışa aktarır. `barrier`
işlevinin geçerli ana bilgisayar uygulaması boş bir gövdeye sahiptir.

### Kesmeler {#interrupts}

`core.sys.interrupt.InterruptCell<T>` tek bir değer saklar. `try_with`
işlevine geçirilen eşzamanlı bir geri çağrı o değerin sahipliğini alır ve
`(replacement, result)` döndürür. Hücre yerine koyma değerini kurar ve
`Result.Ok(result)` döndürür. Sonuç, çağıran tarafından bağımsız olarak
sağlanan bir değeri ödünç alabilir.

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

Aynı hücreyi güncellemeye çalışan özyinelemeli bir çağrı veya başka bir
çağıran hemen `Result.Err(InterruptCellError.Busy)` alır. Geri çağrı geri
sararsa (unwinds), koruyucu hücreyi serbest bırakır ve sonraki erişim
`InterruptCellError.Poisoned` döndürür. Hücreye münhasır erişimi olan bir
çağıran, `Result<&mut T, InterruptCellError>` elde etmek için `get_mut()`
kullanabilir. `InterruptCellError`, `Display`, `Debug`, `PartialEq` ve `Eq`
uygular.

`with_disabled` aynı güncellemeyi bir `CriticalSection` içinde uygular.
Koruyucusu, donanım kesme maskelemeyi uygulayan hedeflerde yerel kesme
maskesini kaydeder ve geri yükler. Barındırılan bir süreçte bu maskeyi
işletim sistemi denetler ve hücrenin kilidi güncellemeleri serileştirir.

---

## İzin kapılama {#permission-gating-12-p3-2}

Her ham sistem çağrısı içkinliği (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`), `IntrinsicHint.RequiresPermission` işaretçisi
ile kaydedilir. Kod üretimi, reddedilen bağlamların (yalıtılmış betikler,
yetkisi zayıflatılmış alt yordamlar) sessiz işletim sistemi kaynağı erişimi
yerine türlendirilmiş bir ret alması için içkinlik gövdesinden önce bir
`__permission_check(scope, target) -> Result<(), PermissionDenied>` kapısı
yerleştirmek üzere bu işaretçiye başvurur.

İşaretçi, içkinlik kayıt defteri düzeyinde iki sabitleme denetimiyle
zorunlu kılınır:

- Her `Syscall` kategorisi içkinliği bu ipucunu taşır; ipucu olmadan
  eklenen yenileri kayıt defteri derleme zamanında yüksek sesle başarısız
  olur.
- `IoEffect` taşıyan `Time`, `Platform` ve `Logging` içkinlikleri
  `RequiresPermission` TAŞIMAMALIDIR. Bunları kapılamak, hiçbir güvenlik
  yararı olmadan (çağıran tarafından denetlenen kaynak hedefleri yoktur)
  her `print()` ve `monotonic_nanos()` çağrısını izin yönlendiricisinden
  geçirmeye zorlardı.

Kod üretimi tarafında izin denetimi ekleme (kapsam, hedef çifti başına
önbellekleme ile) indirmede etkin değildir.

## Platforma özgü modüller {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Doğrudan altı argümanlı sistem çağrısı (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Yaygın sistem çağrısı sarmalayıcıları
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Süreçler
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Eşzamanlama ve zaman (core.sys.linux.thread içindeki kanonik futex API'si)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// G/Ç sürücüleri (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Eşzamanlama ilkelleri (core.sys.linux.thread — futex tabanlı)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Saf Verum Linux eBPF yükleyicisi (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`),
Linux eBPF program yüklemeyi, harita CRUD işlemlerini ve bağlamayı doğrudan
saf Verum’da, x86_64 ve aarch64 `<linux/bpf.h>` UAPI’si ile eşleşen ham
`SYS_BPF`, `SYS_PERF_EVENT_OPEN` ve `SYS_IOCTL` sistem çağrıları üzerinden —
sıfır libc ve sıfır C/C++ ara katmanıyla — uygular.

| Alt modül | Türler | İşlevler |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// libSystem.B.dylib FFI ve işletim sistemi entropi sarmalayıcısı
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Mach VM ilkelleri
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Windows standart akışları `FileDesc.STDIN`, `FileDesc.STDOUT` ve
`FileDesc.STDERR` değerlerini `GetStdHandle` ile çözümler. Diğer dosya
tanımlayıcıları mevcut Win32 tanıtıcılarını taşır. Eşzamanlı okumalar ve
yazmalar `ReadFile` veya `WriteFile` işlevine bir bayt arabelleği geçirir ve
Windows’un sağladığı bayt sayısını bildirir. Dosya sonuyla veya bozuk bir
boruyla karşılaşan bir okuma sıfır bayt döndürür.

`core.sys.windows.kernel32`, sistem çağrı kuralı ile `kernel32.dll`
içinden `GetStdHandle`, `GetLastError`, `ReadFile` ve `WriteFile`
işlevlerini içe aktarır. Ayrıca `CreateFileW`, `VirtualAlloc` ve
`VirtualFree` gibi dosya ve sanal bellek API’lerini bildirir. `NtCreateFile`
gibi yerel dosya API’leri `core.sys.windows.ntdll` içinde bildirilir.
Windows G/Ç tamamlama portu sürücüsü `core.sys.windows.IocpDriver` olarak
kullanılabilir.

Winsock2 ağ iletişimi (`core.sys.windows.winsock2`, `ws2_32.dll` tarafından
desteklenir) `core.sys.windows` içinden yeniden dışa aktarılır. Bağlantı,
adresleme ve datagram yardımcıları POSIX uyumlu takma adlar (`socket`,
`connect`, `bind`, `listen`, `accept`, `accept4`, `send`, `recv`, `sendto`,
`recvfrom`, `shutdown`, `getsockname`, `getpeername`) kullansa da, soket G/Ç
ve sonlandırma işlemleri yalnızca açık `winsock_read`, `winsock_write` ve
`winsock_close` adlarıyla sunulur — `core.sys.windows`, modüller arasında
dosya/tanıtıcı işlemlerini gölgelememek için yalın `read`, `write` ve `close`
takma adlarını kasıtlı olarak dışarıda bırakır.

---

## Alternatif çalışma zamanları {#alternative-runtimes}

### Gömülü (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Çağıran tarafından sağlanan statik bir arabellek üzerinde artım ayırıcı (yığın yok)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // OOM durumunda 0
alloc.reset();                   // offset 0'a O(1) sıfırlama

// Sabit kapasiteli dairesel arabellek ve yığınsız panik eylemleri (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` veya `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Yalın donanım / önyükleyici derlemeleri için eşzamanlı asenkron-eşzamanlı taslakları:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — tek öğeli eşzamanlı arabellek
// NoOpMutex<T> — tek iş parçacıklı etkisiz kilit
```

---

## Çapraz başvurular {#cross-references}

- **[mem](/tr/docs/stdlib/mem)** — `os_alloc` segment ayırıcısını besler.
- **[io](/tr/docs/stdlib/io)** — dosya işlemleri `sys.file_ops` üzerinden çağrı yapar.
- **[net](/tr/docs/stdlib/net)** — TCP/UDP, `sys.net_ops` ve G/Ç motorunu kullanır.
- **[async](/tr/docs/stdlib/async)** — yürütücü, hazırlık durumu için G/Ç motorunu kullanır.
- **[intrinsics → çalışma zamanı](/tr/docs/stdlib/intrinsics)** — düşük düzey zaman, TLS, sistem çağrısı içkinlikleri.
