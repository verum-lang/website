---
sidebar_position: 3
title: sys
description: "Inicjalizacja jądra V-LLSI — bezpośrednie wywołania systemowe, silnik I/O, abstrakcje platformowe."
status: partial
status_detail: "Wiązania wywołań systemowych platformy, pomosty czasu/procesów/pamięci systemu operacyjnego oraz abstrakcje V-LLSI mają częściowe pokrycie w interpreterze i kodzie natywnym w systemach Linux, macOS oraz Windows; moduły wbudowane (embedded) i bez środowiska uruchomieniowego (no-runtime) są bramkowane przy kompilacji i testowane osobno."
locale: "pl"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/pl/docs/stdlib/sys"
---

# `core.sys` — inicjalizacja jądra V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` jest najniższą warstwą interfejsu systemu operacyjnego używaną przez moduły wyższego poziomu, takie jak `io`, `net`, `async` i `mem`.

**V-LLSI** = Verum Low-Level System Interface (niskopoziomowy interfejs systemowy Verum). Granice jego generowanego środowiska uruchomieniowego AOT to:

- **Linux**: bezpośrednie instrukcje `syscall` / `svc #0` poprzez `syscall_raw`.
- **macOS**: stabilne ABI Apple poprzez `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: alokator liniowy (bump allocator), brak wywołań systemowych, zaślepki dla asynchroniczności.

Są to wymagania dla generowanego kodu, a nie deklaracja, że każda obecna ścieżka AOT jest z nimi zgodna. Interpreter hosta może korzystać z libc i bibliotek systemowych, z zachowaniem przenośności CLI oraz spójnej semantyki API. Zobacz dokument [stanu bez libc w AOT oraz granicy zgodności hosta](/pl/docs/architecture/no-libc-architecture).

Większość kodu użytkownika nigdy nie importuje `sys` bezpośrednio. Ta strona jest przeznaczona dla autorów środowisk uruchomieniowych, twórców sterowników oraz inżynierów jądra.

### Wybór powierzchni `core.sys` {#choosing-a-sys-surface}

| Cel | Preferuj | Uwagi |
|---|---|---|
| Przenośne we/wy plików, procesów, czasu lub gniazd w aplikacjach | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | API wyższego poziomu zbudowane nad `core.sys` z przenośną ergonomią |
| Przenośne niskopoziomowe deskryptory, błędy i opakowane operacje OS | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | Wieloplatformowe `FileDesc`, `OSError` / `OSErrorKind`, `IOVec` oraz abstrakcje multipleksera |
| Wywołania systemowe specyficzne dla platformy, API Mach/Win32 lub eBPF w Linux | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | Bramkowane przez `@cfg(target_os = "...")`; sprawdź pokrycie platform poniżej |
| Systemy wbudowane (bare-metal), firmware, rejestry MMIO lub cele bez środowiska wykonawczego | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Wykluczone z domyślnego wypieku hosta; włączane w profilach bare-metal/embedded |

## Szybki start {#quick-start}

Klasyfikuj surowe kody błędów docelowego systemu operacyjnego na przenośne wartości `OSErrorKind` oraz opakowuj surowe deskryptory plików w `FileDesc`:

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

### Warstwowanie pierścieniowe {#ring-layering}

| Podmoduł | Pierścień | Rola |
|---|---|---|
| `core.sys` (parasolowy, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Pierścień 1 (`platform`, spójny)** | Granica wywołań systemowych OS, ABI, TLS oraz sprzętu (spójny z `core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`). |
| `core.sys.interrupt` | **Pierścień 2 (`data`)** | Opakowania `InterruptCell<T>` oraz `CriticalSection` zbudowane nad `core.sync`. |
| `core.sys.signal` | **Pierścień 3 (`runtime`)** | ADT `Signal`, dyspozycje, `SignalFlag`, `SignalRegistration` oraz asynchroniczna obsługa sygnałów (`core.signal` buduje bezpośrednio na tym module). |

| Obszar | Pliki |
|---|---|
| Typy wspólne i taksonomia błędów | `common.vr`, `error.vr` (`OSErrorKind`) |
| Aliasy całkowite C-ABI FFI | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Surowe powiązania wywołań systemowych | `core/intrinsics/runtime/os.vr` (kanoniczna lokalizacja; `core/sys/raw.vr` już nie istnieje). |
| Opakowane operacje | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (każdy montuje surowe operacje wbudowane z `core.intrinsics.runtime.os.{...}`). |
| Natywne uruchamianie procesów bezpieczne przy fork | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| Abstrakcja I/O i obserwacja systemu plików | `io_engine.vr`, `fs_watch.vr` |
| Inicjalizacja | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Sygnały | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Sterowanie sprzętem | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Blokowanie zakresów bajtów w plikach | `locking/mod.vr` (afiniczny typ RAII `LockHandle`) |
| Trwałość odporna na awarie | `durability.vr` (`full_fsync`, `sync_directory`) |
| Alternatywne środowiska uruchomieniowe | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — ładowarka map i programów eBPF w czystym Verum bezpośrednio nad `SYS_BPF`, `SYS_PERF_EVENT_OPEN` i `SYS_IOCTL`). Obsługuje zarówno x86_64, jak i aarch64 — numery wywołań systemowych specyficzne dla architektury znajdują się w `arch.vr` i są reeksportowane przez `syscall.vr`; starsze wywołania specyficzne wyłącznie dla x86_64 (`open`, `stat`, `mkdir`, …) są chronione przez `@cfg(target_arch="x86_64")`, natomiast przenośne warianty `*at` (`openat`, `newfstatat`, `mkdirat`, …) są dostępne na obu architekturach. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Pokrycie platformowe {#platform-coverage}

`core.sys` to najniższa warstwa w bibliotece: cienkie nakładki nad systemem operacyjnym, wydzielane warunkowo dla każdej platformy. To, co jest dla Ciebie dostępne, zależy od platformy docelowej kompilacji, a różnice między platformami są na tyle duże, że warto je uwzględnić w projekcie.

Moduł parasolowy `core.sys` wraz ze wszystkimi modułami platformowymi dla systemu Linux (`core.sys.linux.*`) oraz Windows (`core.sys.windows.*`) przechodzi weryfikację kodu źródłowego na odpowiednich trójkach docelowych (`@cfg(target_os = "linux")` oraz `@cfg(target_os = "windows")`); zachowanie w czasie wykonania na docelowych hostach jest śledzone osobno dla każdego modułu poniżej.

:::caution{title="Pokrycie jest specyficzne dla modułu i celu kompilacji"}

Poniższa tabela podsumowuje zarejestrowane audyty modułów; nie stanowi świeżej ponownej walidacji międzyplatformowej. Każdy wiersz należy czytać łącznie ze stroną danego modułu oraz powiązanym audytem. Przejście zestawu testów w interpreterze nie dowodzi obsługi natywnej ani obsługi systemu Windows. W szczególności:

* Powiązania wywołań systemowych dla systemu Windows (`core.sys.windows.*`) oraz opakowania katalogów i ścieżek szerokoznakowych z `core.io.file` / `core.io.fs` przechodzą weryfikację źródłową `@cfg(target_os = "windows")`, ale zachowanie w czasie wykonania na hostach Windows pozostaje niezweryfikowane w CI. Zobacz [we/wy plików](./io.md), aby uzyskać szczegóły.
* Kilka interfejsów `core.sys` jest osiągalnych wyłącznie przez interpreter; ścieżka kompilacji wyprzedzającej (AOT) dla programów montujących podmoduł biblioteki standardowej jest osobnym zagadnieniem, na które ta strona nie odpowiada.

:::

## Typy wspólne {#common-types}

`OSError` udostępnia surowe dane błędu platformowego poprzez publiczne pola `code` oraz `message`. `OSError.from_code(code)` konstruuje błąd na podstawie natywnego kodu; `OSError.new(code, message)` zachowuje dostarczony komunikat diagnostyczny. `kind()` zwraca kategorię `OSErrorKind` dla celu kompilacji. Typ kategorii jest dostępny z `core.sys.error` oraz `core.sys.common`.

Klasyfikacja wykorzystuje stałe errno systemu Linux, errno systemu macOS lub WinError systemu Windows, w tym błędy Winsock w domenie Windows. Identyczne liczby całkowite z różnych systemów nie muszą oznaczać tego samego błędu. `would_block()` oraz `interrupted()` korzystają z tej klasyfikacji specyficznej dla celu. Nierozpoznane kody oraz cele bez zadeklarowanej tablicy klasyfikacji dają `OSErrorKind.Unknown`; oryginalny kod `Int` oraz komunikat pozostają dostępne. Tekst diagnostyczny nie determinuje kategorii.

| Typ | Znaczenie |
|------|---------|
| `OSError` | Natywny `code: Int` oraz `message: Text`, z przenośną klasyfikacją przez `kind()`. |
| `FileDesc` | Odrębny typ opakowujący deskryptor pliku typu `Int`. |
| `IOVec` | Adres bufora bajtów oraz długość dla wektorowego I/O. |
| `PageSize` | Alias typu `USize`. |
| `MemProt` | Uprawnienia odczytu, zapisu i wykonania. Użyj `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` lub `READ_WRITE_EXEC` na `MemProt`. |
| `MapFlags` | Flagi współdzielenia i umieszczania odwzorowań. `MapFlags.PRIVATE_ANON` tworzy prywatne odwzorowanie anonimowe. `MapFlags.SHARED` współdzieli odwzorowanie oparte na pliku. |
| `SysMemoryOrdering` | Niskopoziomowy typ wyliczeniowy porządkowania pamięci w `core.sys.common`, reeksportowany jako `core.sys.SysMemoryOrdering` (celowo opatrzony prefiksem, aby nie przesłaniać `core.sync.atomic.MemoryOrdering`). |

### Przenośna taksonomia błędów systemu operacyjnego — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` klasyfikuje surowe kody błędów docelowego systemu operacyjnego (`errno` na Linuksie/macOS, Win32/Winsock `WinError` na Windows) do 15-wariantowego typu wyliczeniowego `OSErrorKind` bez utożsamiania tablic liczbowych między platformami:

| Wariant | Linux / macOS `errno` | Windows `WinError` / Winsock |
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
| `Unknown` | Dowolny inny kod lub niezadeklarowany cel | Dowolny inny kod |

### Aliasy całkowite C-ABI — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

Każdy blok `extern` w `core/sys/{linux,darwin,windows}` używa krotkowych nowych typów C-ABI o określonej szerokości z `core.sys.cabi` zamiast naturalnego 64-bitowego typu `Int` w Verum, co zapobiega niezgodnościom ABI na granicach FFI:

| Typ Verum | Typ bazowy | Typ C / POSIX | Typowe zastosowania |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | Deskryptory plików, numery sygnałów, `errno`, flagi |
| `CUInt` | `(UInt32)` | `unsigned int` | Liczniki i flagi bez znaku |
| `CLong` | `(Int)` | `long` (64-bitowy POSIX) | `time_t`, liczby `long` o szerokości rejestru natywnego |
| `CULong` | `(UInt)` | `unsigned long` (64-bitowy POSIX) | `ino_t`, `nlink_t`, rozmiary |
| `CSize` | `(USize)` | `size_t` | Długości buforów, rozmiary alokacji |
| `CSSize` | `(Int)` | `ssize_t` | Zwracane liczniki `read`/`write`/`recv`/`send` (`-1` przy błędzie) |
| `COff` | `(Int)` | `off_t` | Przesunięcia dla `lseek` i `mmap` |
| `CMode` | `(UInt32)` | `mode_t` | Bity trybu `open`/`chmod`/`mkdir` |
| `CPid` | `(Int32)` | `pid_t` | Identyfikatory procesów i wątków (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | Identyfikatory użytkownika i grupy |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | Długości adresów dla `bind`/`connect`/`accept`/`getsockopt` |
| `CFd` | `(Int32)` | POSIX fd (`int`) | Uniwersalny alias surowego fd; wartowniki `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Stałe {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // użyj core.sys.page_size() dla rozmiaru strony OS w czasie wykonania
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## Wieloplatformowe funkcje pomocnicze dla plików i losowości — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Niezależne od platformy nakładki wywołań systemowych, które kierują wywołania do `sys.linux` / `sys.darwin` / `sys.windows` pod wspólną sygnaturą. Jest to dokładnie ta postać, z której faktycznie korzystają moduły biblioteki standardowej napisane w czystym Verum (`core.database.sqlite`, `core.security.aead`, `core.io.file`).

```verum
// Operacje I/O na plikach — wszystkie pozycyjne, nie zmieniają przesunięcia fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Metadane plików
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Trwałość danych
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC na macOS, fsync na Linux (data_only_fsync wywołuje fdatasync)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Doradcze blokady zakresów bajtów w plikach (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Losowość kryptograficzna — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Wszystkie nakładki niosą wskazówkę `IntrinsicHint.RequiresPermission`; bramkowanie uprawnień jest wymuszane przez kontekst wywołującego oraz kontrole uprawnień kompilatora. Błędy mają **otypowaną postać `OSError`** z surowym kodem platformowym oraz zlokalizowanym komunikatem.

`random_bytes(buf)` wypełnia `buf` z platformowego CSPRNG: bezpośrednie wywołania systemowe `getrandom(2)` ponawiające przy `EINTR` na systemie Linux, `core.sys.darwin.libsystem.safe_getentropy` w 256-bajtowych porcjach na macOS oraz `BCryptGenRandom` na Windows. `safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` wywołuje `@intrinsic("sys_getentropy", buf, len)` zarówno na Poziomie 0, jak i Poziomie 1 AOT, walidując `0 <= len <= 256` oraz niepusty (nie-null) `buf` dla `len > 0`. Na Poziomie 1 AOT funkcja `verum_sys_getentropy` pobiera entropię z OS właściwego dla trójki docelowej — `getentropy` z `__error` na Darwinie, bezpośrednia pętla wstawki wywołania systemowego `SYS_GETRANDOM` ponawiająca przy `-EINTR` na Linuksie, `ProcessPrng` na Windows oraz `-ENOSYS` na nieobsługiwanych celach — bez awaryjnego wypełniania zerami i bez libc poza udokumentowanymi ABI systemów operacyjnych.

## Wyrównanie stron {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## Pamięć systemu operacyjnego {#os-memory}

Wieloplatformowa bezpośrednia alokacja w systemie operacyjnym z `core.sys.common` (oparta na `mmap` / `VirtualAlloc`, z pominięciem CBGR):

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

Stanowią one zaplecze dla alokatora segmentów w `mem`. Specyficzne dla platformy wywołania ochrony i doradcze (`mmap`, `munmap`, `mprotect`, `madvise` na Linux/Darwin; `VirtualAlloc`, `VirtualFree`, `VirtualProtect` na Windows) znajdują się w `core.sys.linux.mem`, `core.sys.darwin.libsystem` oraz `core.sys.windows.kernel32`.

---

## Wątki i pamięć TLS {#threads-and-tls}

Wieloplatformowe funkcje pomocnicze dla wątków i CPU eksportowane z `core.sys`:

```verum
public fn get_thread_id() -> UInt64          // natywny dla OS identyfikator TID (core.sys.common)
public fn num_cpus() -> Int                  // liczba dostępnych (online) CPU (core.sys)
```

Tworzenie wątków systemu operacyjnego i niskopoziomowa synchronizacja znajdują się w modułach specyficznych dla celu:

| Moduł platformy | Typy wątków i funkcje pomocnicze | Typy synchronizacji |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (alias dla `LinuxThread`), `ThreadFn`, `ThreadError`, `spawn` (reeksportowane przez `core.sys` jako `spawn_thread`), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (alias dla `DarwinThread`), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (nieprefiksowane aliasy `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` są reeksportowane przez `core.sys.windows`) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (pamięć lokalna wątku) {#tls-thread-local-storage}

Moduły inicjalizacji TLS dla poszczególnych platform (`core.sys.linux.tls`, `core.sys.darwin.tls`, `core.sys.windows.tls`) zarządzają blokiem kontrolnym wątku (`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`) poprzez `init_main_thread_tls`, `create_thread_tls`, `cleanup_thread_tls`, `get_current_tcb`, `get_tid_fast` oraz `check_stack_guard`, a także operacjami na slotach kontekstu wątku (`ctx_get`, `ctx_set`, `ctx_clear`, `ctx_push`, `ctx_pop`). Na Linuksie moduł `core.sys.linux.tls` odczytuje i zapisuje pola TCB poprzez niskopoziomowe operacje wbudowane TLS środowiska uruchomieniowego (`tls_read_ptr`, `tls_write_ptr`, `tls_read_i32`, `tls_write_i32`, `tls_read_usize`, `tls_write_usize`).

---

## System kontekstów (pamięć V-LLSI) {#context-system-v-llsi-storage}

Dynamiczny system `using` / `provide` przechowuje swoje powiązania w per-wątkowych slotach kontekstu TLS (`MAX_CONTEXT_SLOTS = 256`, `CONTEXT_STACK_DEPTH = 8`), wspieranych przez operacje wbudowane VBC/AOT dla slotów i ramek (`ctx_slot_get_pointer`, `ctx_slot_set_pointer`, `ctx_slot_clear`, `context_frame_push`, `context_frame_pop`).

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

Kod użytkownika wchodzi w interakcję z tym mechanizmem poprzez `provide` / `using` — zobacz [Język → system kontekstów](/pl/docs/language/context-system).

### `core.sys.context_ops` — surowy interfejs V-LLSI TLS + DI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Cienkie nakładki w `core.sys.context_ops` leżą o jedną warstwę poniżej przedstawionego wyżej otypowanego API `ctx_*`. Przyjmują one surowy klucz `Int` dla slotu lub `type_id` i przekazują go bezpośrednio do bazowej operacji wbudowanej interpretera / AOT. Z tego interfejsu należy korzystać wyłącznie w kodzie implementacji środowiska uruchomieniowego; kod użytkownika powinien sięgać po otypowaną rodzinę `ctx_*`.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // limit per-wątkowej areny V-LLSI

public fn tls_get(slot: Int) -> Int                    // odczyt slotu TLS
public fn tls_set(slot: Int, value: Int)               // zapis slotu TLS

public fn context_provide(type_id: Int, value: Int)    // odłożenie wartości DI
public fn context_get(type_id: Int) -> Int             // najnowsze provide dla type_id
public fn context_end(type_id: Int)                    // zdjęcie najnowszego provide

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // zdjęcie ze szczytu (Poziom 1 wywołuje callback)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // przycięcie stosu do depth
```

#### Kontrakt Poziomu 0 i Poziomu 1 {#tier-0-vs-tier-1-contract}

| Operacja | Poziom 0 (interpreter) | Poziom 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | zapis i odczyt przez `state.context_stack` | zapis i odczyt przez per-wątkowy TCB |
| `context_provide` / `context_get` / `context_end` | zapis i odczyt przez `state.context_stack` | zapis i odczyt przez per-wątkowy TCB |
| `defer_register` / `defer_run_to` / `defer_depth` | utrzymuje stos `(fn_id, arg)` — śledzenie głębokości jest dokładne | utrzymuje stos oraz wywołanie zwrotne funkcji sprzątającej |
| `defer_execute` (wywołanie zwrotne) | **nie jest wywoływane** — interpreter nie potrafi zsyntetyzować pośredniego wywołania `fn(Int) -> Int` | wywoływane przez mechanizm ramek wywołań |

Na Poziomie 0 operacje wbudowane V-LLSI obsługujące TLS, kontekst oraz śledzenie stosu `defer` przechodzą przez stos kontekstów interpretera; wywołanie funkcji zwrotnej `defer_execute` wykonuje się natywnie na Poziomie 1 AOT. Zestaw testów zgodności znajduje się w `core-tests/sys/context_ops/`.

---

## Typy wartościowe — `sys.io_engine` {#value-types-sys-ioengine}

Typy wartościowe z typami uściślającymi używane przez protokół silnika I/O poniżej.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // zawsze nieujemne
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### Konstruktory i akcesory `EngineDuration` {#engineduration-constructors-and-accessors}

| Konstruktor | Zwraca |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 lat) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (limit 1 roku) |

| Akcesor | Zwraca |
|---|---|
| `d.as_nanos()` | `d.0` (tożsamość) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | ogranicza do `EngineDuration.MAX` |
| `d.saturating_sub(other)` | ogranicza od dołu do `EngineDuration.ZERO` |
| `d.to_timespec()` | projekcja na POSIX `timespec` |

### Predykaty `Fd` {#fd-predicates}

| Metoda | Semantyka |
|---|---|
| `Fd.INVALID` | wartownik `Fd(-1)` |
| `f.as_raw()` | akcesor `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (panikuje przy nieprawidłowym) |

### Standardowe deskryptory {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## Silnik I/O {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // domyślna impl. oparta na `wait`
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

// Pola ładunku w wariantach CompletionOp mają zakres widoczności `public(in core.sys)`.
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
    | Close { fd: Fd }              // Fd, a nie ValidFd — może być już zamknięty
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // własny token wywołującego, zwracany bez zmian
    result: Int32,                  // ujemne = errno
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
type ErrnoCode is Int32 { > 0 };    // typ uściślający: errno nigdy nie jest <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Użyj `submit_one(op, user_data)`, aby przekazać jedną operację do sterownika. Dla wsadu `submit(ops)` pożycza mutowalny wycinek operacji i ich znaczników ukończenia. `OpBatch.submit_to` wymaga mutowalnego wsadu. Jego metoda `as_slice()` zapewnia dostęp tylko do odczytu w celu inspekcji.

Sterownik przetwarza wsad po kolei. Zwrócona liczba sukcesów identyfikuje zaakceptowany prefiks. Jeśli pierwsza operacja zawiedzie, sterownik zwraca błąd. Każdy zaakceptowany bufor musi pozostać żywy do momentu ukończenia operacji lub potwierdzenia anulowania. Bufory zapisywalne muszą pozostać na wyłączność przez cały ten przedział czasu. Samo mutowalne zapożyczenie w chwili zgłoszenia nie wymusza czasu życia oczekującej operacji.

`op_timeout(ts)` przyjmuje dwupolowy typ `TimeSpec` przez wartość.

Na systemie Darwin dwie operacje typu no-op mogą nieść ten sam 64-bitowy znacznik. Każda daje osobne ukończenie o długości zero bajtów, a `user_data()` zwraca oryginalny znacznik. To samo oczekiwanie (`wait`) może zebrać wynik natychmiastowy oraz zdarzenie timera jądra. Ogólne ukończenia odczytu i zapisu na Darwinie nadal wykorzystują powiadomienia o gotowości (readiness). Gdy potrzebujesz liczby przesłanych bajtów, użyj interfejsów odczytu i zapisu opartych na deskryptorze.

`create_io_engine` przyjmuje głębokość kolejki i zwraca `some E: IOEngine`.

Wybór dla poszczególnych platform:

- **Linux**: `IoUringDriver` (awaryjnie: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` i `op_write(fd, buffer, offset)` zachowują podpisane przesunięcie bajtowe. Przekaż `-1`, aby przesuwać się od bieżącej pozycji w pliku, `0`, aby rozpocząć od początku, lub dodatnie przesunięcie dla pozycyjnego I/O. Oba konstruktory odrzucają przesunięcia mniejsze niż `-1`.

Na macOS `KqueueDriver.add_read_oneshot(fd, token)` rejestruje pojedyncze powiadomienie o gotowości. `add_timer(id, milliseconds, token, oneshot)` rejestruje timer. `poll(0)` wraca natychmiast, dodatni limit czasu jest mierzony w milisekundach, a ujemny limit czasu czeka bezterminowo. Odczytaj `get_event(i)` dla indeksów mniejszych od zwróconej liczby. Ukończenie niesie oryginalny 64-bitowy token. `close()` zwalnia deskryptor, a porzucenie (drop) aktywnego sterownika również go zamyka. Deskryptor gotowy do odczytu nadal wymaga wykonania odczytu, aby przesłać bajty.

`create_io_engine` konwertuje błędy inicjalizacji zaplecza na `EngineIoError`. Użyj `EngineIoError.from_os(error)` dla `OSError` lub `EngineIoError.from_os_code(code)` dla natywnego kodu `Int` z celu kompilacji. Żadna z tych konwersji nie zawęża kodu do `Int32`.

Znane kategorie pozostają ustrukturyzowane; błędy bez przenośnej kategorii zachowują swój kod systemu operacyjnego i komunikat diagnostyczny w `Other`. Linux próbuje użyć epoll, gdy zawiedzie inicjalizacja io_uring, i zwraca błąd epoll, jeśli ta ścieżka awaryjna również zawiedzie. Fabryka nie zachowuje obu błędów.

Te konwertery interpretują kody errno lub WinError, a nie wartości NTSTATUS. Ścieżka ukończeń Windows IOCP nadal wymaga poprawnego tłumaczenia NTSTATUS oraz pełnej szerokości liczników przesłanych bajtów; obsługa przenośnej klasyfikacji błędów nie dowodzi poprawności tego zaplecza ukończeń.

---

## Monitor systemu plików — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Natywne, sterowane zdarzeniami monitorowanie systemu plików oparte na mechanizmach jądra poszczególnych platform:

| Platforma | Zaplecze |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (bezpośrednie wywołania systemowe `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

Opóźnienie poniżej milisekundy, sterowane przez jądro; bez narzutu odpytywania (polling).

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
    /// Otwiera nowy monitor. `Err`, gdy natywne zaplecze jest
    /// niedostępne lub nie mogło zostać zainicjalizowane.
    public fn new() -> Result<FsWatcher, Text>;

    /// Dodaje ścieżkę do zbioru obserwowanych. Tę samą ścieżkę można dodać
    /// więcej niż raz; zdarzenia wyzwalane są raz na rejestrację.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Usuwa wcześniej dodaną obserwację. Usunięcie ścieżki, która nigdy
    /// nie była dodana, zwraca `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Czeka na kolejne zdarzenie lub zdarzenia. PUSTA LISTA oznacza upływ
    /// limitu czasu, a nie błąd. Limit czasu w milisekundach; `-1` blokuje
    /// bezterminowo.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Nie ma tu `.watch()`, `.recv()` ani `.recv_with_timeout()` — zbiorem obserwowanych zarządza się przez `add`/`remove`, a zdarzenia odbiera się przez `wait`, które zwraca LISTĘ, ponieważ jedno wybudzenie jądra może nieść kilka zdarzeń. Ograniczone czasowo oczekiwanie to `wait(ms)`; blokujące to `wait(-1)`.

:::caution{title="Ograniczenie interpretera Poziomu 0"}
`FsWatcher.new()` panikuje pod interpreterem jeszcze przed jakąkolwiek aktywnością systemu plików:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Same typy działają poprawnie — `FsEventKind` i `FsEvent` konstruują się, dopasowują we wzorcach i przechodzą pełny cykl — podobnie jak reszta warstwy `sys` wokół nich, przez co ten błąd łatwo przeoczyć: czytanie i zapisywanie plików przez `io.file` działa w tym samym programie. Powyższa sygnatura jest tym, co deklaruje `core/`, i tym, przeciwko czemu kompiluje budowanie AOT; uruchamianie `FsWatcher.new()` bezpośrednio w interpreterze nie jest obsługiwane.
:::

---

## Blokady zakresów bajtów w plikach — `sys.locking` {#byte-range-file-locks-sys-locking}

Wysokopoziomowa, otypowana nakładka na platformowe mechanizmy `fcntl` (`F_OFD_SETLK` na Linuksie, `F_SETLK` na Darwinie) oraz `LockFileEx` (Windows) z `sys.common`. Interfejs użytkownika wyraża cykl życia poprzez afiniczny uchwyt `LockHandle`, który konsumuje swój odbiornik przy `unlock`, zapobiegając wyciekom blokad na bazowym deskryptorze pliku.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = „od start do EOF”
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

5-stanowy protokół blokowania SQLite (SHARED / RESERVED / PENDING / EXCLUSIVE) jest zbudowany na tych prymitywach w `core.database.sqlite.native.l0_vfs.locking`. Na POSIX blokady są wyłącznie doradcze; na Windows są obowiązkowe; NFS nie jest obsługiwany (`try_lock` zwraca `LockError.IoFailure` na nieobsługiwanych systemach plików).

---

## Trwałość odporna na awarie — `sys.durability` {#crash-safe-persistence-sys-durability}

Powierzchnia reeksportowa o nazwach wyrażających intencję ponad prymitywami trwałości z `sys.common`. Wywołujący preferują `mount core.sys.durability.{full_fsync, sync_directory}` zamiast sięgania do ogólnej przestrzeni nazw common, dzięki czemu intencja jest widoczna już w miejscu importu.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Zaplecza dla poszczególnych platform:

| Platforma | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | bezpośrednie wywołanie systemowe `fsync(fd)` | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (opróżnia pamięć podręczną zapisu dysku, silniejsze niż zwykłe `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | brak operacji (no-op; NTFS kronikuje aktualizacje katalogów synchronicznie) |

Używane przez [`core.database`](/pl/docs/stdlib/database) pomiędzy opróżnieniem ramki WAL a punktem kontrolnym (checkpoint) oraz przez [`core.io`](/pl/docs/stdlib/io) do atomowego zapisu z przemianowaniem.

---

## Inicjalizacja {#initialization}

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

// `SysInitPanicInfo` przenosi lokalizację jako trzy zwykłe pola
// zamiast `SourceLocation`. Brak identyfikatora wątku.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` nie przyjmuje parametrów i kolejno inicjalizuje TLS, system kontekstów, alokator CBGR oraz obsługę paniki (`verum_shutdown()` zwalnia je w odwrotnej kolejności). Warianty błędów wskazują podsystem, który nie zdołał się uruchomić, każdy z polem `reason`. Funkcja `panic_impl` nigdy nie zwraca sterowania.

Niebezpieczna funkcja `core.sys.init.set_panic_handler` przyjmuje jedną funkcję zwrotną. Funkcja zwrotna otrzymuje `&SysInitPanicInfo`, zwraca `()` i nigdy nie może panikować. Kompilator sprawdza, czy funkcja zwrotna wykonuje się synchronicznie oraz czy zwalnianie (drop) każdej przechwyconej wartości może zakończyć się bez zawieszania wykonania.

Nakładka przyjmująca dowolną funkcję `fn(&SysInitPanicInfo)` traci gwarancję dotyczącą przechwyconych wartości. Przekazanie takiego parametru do `set_panic_handler` kończy się niepowodzeniem nawet wewnątrz bloku `unsafe`. Przekaż bezpośrednio nazwaną funkcję synchroniczną albo zarejestruj domknięcie w miejscu, gdzie kompilator może sprawdzić jego przechwycenia.

---

## Operacje na czasie — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` jest warstwą na poziomie wywołań systemowych, na której opiera się [`core.time`](/pl/docs/stdlib/time). Dwa typy rekordowe oraz niewielki zestaw funkcji wolnostojących kierują wywołania do trzech surowych funkcji oznaczonych atrybutem `@intrinsic` (`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`), których środowisko uruchomieniowe zaimplementowano w `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs` (interpreter / Poziom 0) oraz `crates/verum_codegen/src/llvm/platform_ir.rs` (AOT / Poziom 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Metoda | Zwraca | Semantyka |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Odczyt zegara monotonicznego — wartość nieujemna, niemalejąca pomiędzy kolejnymi wywołaniami. POSIX `clock_gettime(CLOCK_MONOTONIC)` / odpowiednik. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, wyrażone jako czas trwania. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Konstruktor | Zwraca |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| Akcesor | Zwraca |
|---|---|
| `d.as_nanos()` | `d.nanos` (tożsamość) |
| `d.as_micros()` | `d.nanos / 1_000` (obcięcie całkowite w kierunku zera) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

Łańcuch akcesorów tworzy uściślenie: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Funkcje wolnostojące {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // uśpienie na d.nanos
public fn sleep_ms(ms: Int)              // uśpienie na ms milisekund
public fn sleep_secs(s: Int)             // uśpienie na s sekund
public fn wall_clock_ms() -> Int         // milisekundy od epoki Unix (zegar ścienny)
```

### Zgodność i znane ograniczenia {#conformance-open-defects}

Zobacz [tabelę statusu modułów poniżej](#module-status), aby sprawdzić pokrycie dla poszczególnych modułów. Zarówno API arytmetyczne (`SysTimeOpsDuration.from_*`, `as_*`, `zero`), jak i API zegara (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) przechodzą testy pod interpreterem i AOT.

---

## Operacje na plikach — `sys.file_ops` {#file-operations-sys-fileops}

Cienka nakładka po stronie Verum nad kanonicznymi wywołaniami systemowymi POSIX dla plików. Nowy typ `OpenMode` pakuje kanoniczne wzorce bitowe flag `O_*`, dzięki czemu wywołujący nie muszą bezpośrednio importować stałych specyficznych dla platformy.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None przy ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true przy powodzeniu
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false gdy brak pliku
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // wartownik -1
```

Kontrakt błędów jest w tej warstwie celowo stratny — wywołujący otrzymuje `Maybe` lub `Bool` i w razie potrzeby ustrukturyzowanej propagacji błędów powinien osobno odczytać `errno`. `core.io.fs` jest warstwą wyższego poziomu kierującą błędy przez `Result<T, OSError>`.

---

## Operacje na procesach — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" gdy stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` oraz `arg_count()` udostępniają to samo wywołanie co `core.base.env`. Dla opcjonalnego dostępu indeksowanego użyj `core.base.env.arg(i)`. Użyj `arg_unchecked(i)`, gdy wywołujący zagwarantował `0 <= i < arg_count()`. Indeks spoza zakresu przerywa wykonanie.

Niskopoziomowe wejście `init_process_args(argc, argv)` w `core.sys.common` oraz jego przekazujące API w `core.base.env` jest niebezpieczne (`unsafe`). Przyjmuje ono tabelę argumentów `*const *const Byte` należącą do systemu operacyjnego, a nie referencję zarządzaną. Wywołujący musi zainicjalizować ją jednokrotnie przed uruchomieniem innych wątków oraz utrzymać tablicę i jej napisy zakończone bajtem NUL przy życiu przez cały czas życia procesu. Surowe gettery argumentów i środowiska zachowują ten kontrakt własności; nie wydłużają czasu życia bufora lokalnego. Na macOS funkcja `core.sys.darwin.libsystem.process_environment()` odczytuje tablicę środowiska procesu; wywołujący muszą synchronizować dostęp ze zmianami w tym środowisku.

---

## Natywne uruchamianie procesów bezpieczne przy rozwidleniu (fork) — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

Implementacja `pipe` + `fork` + `dup2`/`dup3` + `execve` oparta na bezpośrednich wywołaniach systemowych dla Linuksa i macOS (zero libc, zero warstw pośrednich w C), stanowiąca zaplecze dla `core.io.process` oraz `core.shell`. Aby zachować ścisłe bezpieczeństwo asynchroniczne sygnałów (async-signal-safety) po `fork()`, proces macierzysty przed rozwidleniem materializuje ciągły bufor bajtów `argv` zakończony bajtami NUL oraz tablicę wskaźników; proces potomny nigdy nie alokuje, nie przejmuje blokad ani nie dotyka TLS środowiska uruchomieniowego, kończąc działanie bezpośrednio przez `_exit(127)` / `exit_group(127)`, jeśli `dup` lub `execve` zawiedzie.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // -1, jeśli nie przekierowano potokiem
    public stdout_fd: Int,   // -1, jeśli nie przekierowano potokiem
    public stderr_fd: Int,   // -1, jeśli nie przekierowano potokiem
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

`native_fd_write_all` oraz `native_fd_read_chunk` działają na 4096-bajtowych buforach stosowych i wewnętrznie ponawiają po `EINTR`. Na systemie Windows wszystkie cztery funkcje zwracają `Result.Err(...)`, kierując wywołujących do `core.io.process`.

---

## Prymitywy sygnałów — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal` (Pierścień 3) jest właścicielem wieloplatformowego typu ADT `Signal` (18 wariantów POSIX z czystymi metodami `to_raw`, `from_raw`, `name` oraz `is_catchable`), surowej kontroli dyspozycji (`ignore_signal`, `reset_signal`, `raise_signal`), atomowego `SignalFlag`, bezprzechwytowych automatycznych wywołań zwrotnych procesu (`on_signal`), zakresowych rejestracji z przechwytywaniem (`affine SignalRegistration`) oraz 6-wariantowej taksonomii `SignalError`. Platformowe obserwacje jądra znajdują się w `core.sys.linux.signal_watch.SignalWatch` oraz `core.sys.darwin.signal_watch.SignalWatch`.

Zobacz **[`core.signal`](/pl/docs/stdlib/signal)**, aby zapoznać się z pełną tabelą numerów sygnałów, architekturą trójwarstwową (`core.sys.signal` → `core.signal` → `core.shell.signal`) oraz przykładami użycia asynchronicznego.

---

## Surowe TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Awaryjne typy gniazd przeznaczone wyłącznie dla FFI. Bogaty interfejs użytkownika znajduje się w [`core.net.tcp` / `core.net.udp`](/pl/docs/stdlib/net) — `RawTcpStream`, `RawTcpListener` oraz `RawUdpSocket` są tutaj surowymi postaciami, po które kod użytkownika NIE powinien sięgać, chyba że świadomie omija asynchroniczną granicę `IoEngine` (np. w niskopoziomowych zestawach testowych).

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

Prefiks nazwy `Raw*` jest obowiązkowy — przed zmianą nazwy gołe nazwy `TcpStream` / `TcpListener` / `UdpSocket` po cichu przesłaniały bogate API `core.net.*` i psuły wyszukiwanie metody `addr.port()`.

---

## Status modułów {#module-status}

Każdy moduł `core.sys.*` ma przypisany jawny status zgodności, aby można było zobaczyć, które części interfejsu są przetestowane pod kątem zgodności, a które pozostają częściowe. Status stanowi tabelę prawdy dla powierzchni API modułu weryfikowanej przez `core-tests/sys/<module>/` zarówno pod `verum test --interp` (interpreter VBC Poziomu 0), jak i `verum test --aot` (LLVM AOT Poziomu 1).

| Status | Znaczenie |
|---|---|
| **complete** | Wszystko, czego wymaga **stable**, a ponadto próg pokrycia wyznaczony dla najwyższej oceny w inwentarzu zgodności: prawa algebraiczne utrwalone testami własnościowymi, zweryfikowana integracja między modułami biblioteki standardowej oraz wdrożone lub rozdzielone wnioski z audytu modułu. Moduł **stable** awansuje do **complete** po spełnieniu tych warunków — nie są to synonimy. |
| **stable** | Każda publiczna metoda przetestowana pod kątem zgodności. Prawa algebraiczne utrwalone wyczerpującymi lub wielkodomenowymi testami własnościowymi. Zweryfikowana integracja między modułami biblioteki standardowej. Interpreter i AOT zgadzają się w każdym teście. Bezpieczny do użycia produkcyjnego. |
| **partial** | Podzbiór publicznego API jest przetestowany pod kątem zgodności. Reszta jest weryfikowana w `regression_test.vr` poprzez testy z `@ignore` (lub obejścia) przypinające konkretne usterki blokujące pokrycie. Nieignorowana powierzchnia API jest bezpieczna; cała reszta jest udokumentowana dla poszczególnych modułów w sekcji „Znane ograniczenia”. |
| **regression-only** | Moduł jest zablokowany przez nadrzędne usterki biblioteki standardowej lub poziomu języka. Testy publicznego API pozostają wyłączone; wyłącznie regresje z `@ignore` blokują kształty usterek. Nie używać w produkcji. |
| **undocumented** | Dokumentacja w tym odniesieniu jest autorytatywna, a moduł nie jest kierowany przez zestaw zgodności `core-tests/`. Bieżąca strona stanowi możliwie wierny zrzut kodu źródłowego; może odbiegać od zachowania w czasie wykonania. |
| **unverified** | Zestaw zgodności nie został uruchomiony przeciwko temu modułowi, więc żaden wpis w jego wierszu nie stanowi pomiaru. W odróżnieniu od **undocumented**, moduł JEST włączony do `core-tests/`, ale nie zarejestrowano wyniku od czasu wprowadzenia kontroli żywotności, która go wymaga. |

| Moduł | Status | Zestaw zgodności |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — pokryta jest warstwa typów: `PAGE_SIZE`, funkcje pomocnicze wyrównania stron, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` oraz rodziny stałych `ACCESS_*` / `SEEK_*` / `F_*LCK`, a także limity slotów kontekstu.  |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — 15-wariantowa przenośna taksonomia `OSErrorKind` pokryta bezpośrednio w interpreterze; klasyfikacja kodów dla poszczególnych celów (`native_error_kind`, `native_error_message`) sprawdzana przechodnio przez `core-tests/sys/common`. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — zestawy jednostkowe, własnościowe i regresyjne pokrywają każdy alias C ABI (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) przechodzący cykl przez konstrukcję krotkowego nowego typu oraz wartowników `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne pokrywają operacje jednobitowe, maski, maski pól oraz cykle ekstrakcji i wstawiania, włącznie z wywołaniami funkcji wolnostojących między modułami. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — warianty i dyspozycja `BarrierKind`, `compiler_barrier`/`dmb`, prawa pól bitowych `MemoryFlags` oraz `MemoryRegion.end`/`.contains` przechodzą pod `--interp`. Stałe `MemoryFlags` oraz ścieżki mapowane sprzętowo `MmioRegister<T, MODE>` / `VerifiedRegister` pozostają częściowe. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` obsługuje nieblokujące aktualizacje stanu, wyłączne zapożyczenia oraz wykrywanie nieudanej aktualizacji. Hostowana `CriticalSection` pozostawia sprzętową maskę przerwań pod kontrolą systemu operacyjnego. [Zestaw zgodności przerwań](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — zarówno API arytmetyczne (`SysTimeOpsDuration.from_*`, `as_*`, `zero`), jak i API zegara (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) przechodzą pod `--interp` oraz `--aot`. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — pokryte są wzorce bitowe `OpenMode` (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), kanoniczne powiązania `core.intrinsics.runtime.os.{__file_*_raw}` oraz wartowniki błędów brakujących ścieżek; integracja odczytu/zapisu w żywym katalogu tymczasowym pozostaje częściowa. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — pokryte są kanoniczne nazwy `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, unikające przesłaniania `core.net.*`), cykl fd oraz zwracanie `None` przez `connect` dla nierutowalnych portów. Żywe cykle na gniazdach pozostają odroczone do czasu przygotowania pary testowej. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — pokryte są `ProcessExitStatus.success ↔ code==0`, szybkie zakończenie `SysChild` przy nieprawidłowym fd oraz spójność `args`/`arg_count`; żywa integracja `spawn`/`run` pozostaje częściowa. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne. Konstrukcja rekordu `SpawnResult` + tożsamość projekcji każdego pola dla 8 konfiguracji przechwytywania (trójki `2^3 Bool`); rozłączność wartownika fd `-1` od prawidłowych fd; trychotomia pid `fork(2)` przez własny ADT `ForkOutcome`; iteracja po flocie `SpawnResult × List<SpawnResult>` + lejek błędów `Result<SpawnResult, Text>` + dyspozycja 4-wariantowego `CaptureMode` + podniesienie `Maybe<SpawnResult>`. Powierzchnia żywych wywołań systemowych (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + ścieżka Windows pozostają odroczone. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, trwałość `tls_set`/`tls_get` po powrocie z nakładki, trójka DI `context_provide`/`context_get`/`context_end` oraz śledzenie `defer_depth` przechodzą pod `--interp`; wywoływanie funkcji zwrotnej `defer_execute` pozostaje dostępne wyłącznie na Poziomie 1 AOT. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — interpreter na macOS dostarcza rzeczywiste sygnały do funkcji zwrotnych procesu i rejestracji zakresowych. Natywny plik wykonywalny na macOS obsługuje również dyspozycje ignorowane oraz domyślne. [Obsługa sygnałów](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — utrwalono 5-wariantowy `FsEventKind` (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`) + implementację `Clone` + cykl rekordu `FsEvent`. Zestaw integracyjny dodaje wyczerpującą dyspozycję 5 wariantów + predykat `is_content_mutation` (`Created`/`Modified`/`Deleted` vs `Renamed`/`AttribChanged`) + redukcję `events.iter().filter(content_mutation).count()` nad `List<FsEvent>` + tożsamość cyklu dopasowania wzorców wariantów. `FsWatcher.new()` / `add` / `remove` / `wait` NIE są pokryte, a powodem nie jest brak środowiska testowego: `FsWatcher.new()` panikuje pod interpreterem z nierozwiązaną zaślepką międzymodułową przed osiągnięciem jakiejkolwiek aktywności systemu plików. Zobacz ramkę ostrzegawczą powyżej. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — algebra pierścienia `EngineDuration` (skalowanie `from`/`as`, nasycone dodawanie/odejmowanie, prawa identycznościowe) + podział `Fd` (`valid ↔ raw >= 0`) + `Fd.INVALID = -1` + rekord `TimeSpec` utrwalone od końca do końca. Zestaw integracyjny dodaje nasycone dodawanie przy ograniczeniu `MAX` + cykl `EngineDuration ↔ TimeSpec` dla złożonych wartości podsekundowych + lejek `Fd × Maybe` dla `open(2)` + wzorzec maksimum przez `fold` dla `EngineDuration` nad `List` + podniesienie `TimeSpec` przez dopasowanie wzorca `Maybe`. Cykl protokołu `IOEngine` + 16-wariantowy `CompletionOp` + walidacja typów uściślających `Port`/`BoundPort` + `RawSocketAddr` V4/V6 odroczone. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — 6-wariantowy `InitError` (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`) + prawa `Eq` (zwrotność / symetria / uwzględnianie ładunku) + zawartość `.message` utrwalone. `verum_init` / `verum_shutdown` / `panic_impl` odroczone (czas rozruchu i zakończenia; poza zakresem testów wewnątrzprocesowych). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — reeksporty o nazwach wyrażających intencję (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) rozwiązują się poprzez łańcuch `public mount core.sys.common.X`. Lejek błędów (`Result<(), OSError>` dla nieprawidłowego fd) utrwalony dla `full_fsync` + `data_only_fsync` w ramach przemiatań nieprawidłowego fd. Ścieżka sukcesu + wycinki bajtów CBGR `pread`/`pwrite`/`sync_directory` odroczone. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — pokryte są kontrakty danych `FileLockKind`, `LockRegion` oraz `LockError`. Prawa regionów obejmują zwrotność, symetrię, rozłączność, przyleganie, jednobajtowe nakładanie oraz wartownik `-1` oznaczający EOF. Żywe cykle `try_lock`/`unlock` wymagają środowiska z deskryptorem pliku. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — kanoniczne wartości errno BSD (`EAGAIN=35`, alias `EWOULDBLOCK`, uniwersalne `ENOENT=2`), predykaty klasyfikujące z rozłącznością oraz sprawdzenia całkowite nad `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — stałe POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), algebra potęg dwójki `PROT_*`, podział `SEEK`, flagi specyficzne dla Darwina (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`) oraz `safe_getentropy` poprzez `@intrinsic("sys_getentropy", buf, len)`. Pozostałe żywe nakładki FFI są częściowe. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), 3-bitowe potęgi dwójki `VM_PROT_*` (`DEFAULT=READ\|WRITE=3`, `ALL=7`) oraz sprawdzenia szerokości `KernReturn(Int32)`. Żywe FFI Mach odroczone. |
| **`darwin/thread`** | **partial** | Na natywnym macOS `DarwinThread.spawn` uruchamia synchroniczną funkcję zwrotną w nowym wątku pthread z własnym TLS. Wywołujący musi utrzymać nieprzezroczysty argument przy życiu, dopóki wątek roboczy z niego korzysta. `join()` zwraca wynik wątku roboczego, a drugie wywołanie `join` zwraca `DarwinThreadError.AlreadyJoined`. Funkcja zwrotna z przechwyceniami zwraca `DarwinThreadError.CapturedCallback` jeszcze przed utworzeniem wątku. Interpreter zgłasza, że izolowane wykonanie pthread jest nieobsługiwane. [Zestaw zgodności](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — stałe `CLOCK_*_ID` (`MONOTONIC=6`, odróżniające się od linuksowego `1`), wzajemna rozłączność par oraz granice zakresu jądra. Żywe czytniki zegara odroczone. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — każdy wątek pthread posiada blok kontrolny poprzedzony jedną chronioną natywną stroną. `guard_page_size()` zwraca rozmiar strony zgłaszany przez libSystem. Tworzenie i wyszukiwanie udostępniają surowe wskaźniki ważne w wątku wywołującym aż do czyszczenia lub zakończenia wątku. `get_tid_fast()` odczytuje buforowany identyfikator wątku jądra z tego odwzorowania. Zwraca `None` przed inicjalizacją i po czyszczeniu. Zera w slotach kontekstu oznaczają puste powiązania. Zestaw zgodności pokrywa rozmiar strony, limity slotów i głębokości oraz osiem wariantów `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — warianty `DarwinIoDriverError` i `DarwinIoOpKind`, `from_errno`, `is_retryable` oraz `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. Gotowość sprawdzana jest przy użyciu prawdziwego potoku, jednorazowych timerów oraz odrzuconej rejestracji. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — równoważność ścieżek parasolowych w ramach `libsystem`, `mach`, `errno`, `tls`, `io`, `thread` oraz `time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (różne od `35` na Darwinie), `EWOULDBLOCK≡EAGAIN`, rozłączność sekwencji niskiego POSIX `1..=30` oraz rozłączność predykatów. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), specyficzne dla Linuksa `MAP_*` (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`) oraz wzajemna rozłączność par. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — linuksowe identyfikatory zegarów (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) oraz wzajemna rozłączność par. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — stałe wektora pomocniczego `AT_*` (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) oraz kolejne identyfikatory UID/EUID/GID/EGID. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — flagi `CLONE_*` (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17` oraz rozłączność par potęg dwójki. Żywe `clone(2)` odroczone. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — operacje `arch_prctl` (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC` oraz `MAX_CONTEXT_SLOTS=256`. Żywe TCB odroczone. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — stałe oraz flagi bitowe `io_uring` `SETUP` / `ENTER` / `REGISTER`. Żywy pierścień `io_uring` odroczony. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — stałe ABI niezależne od architektury (`TIOCGWINSZ`, operacje `fcntl`, `FD_CLOEXEC`, `O_NONBLOCK`, flagi oczekiwania, operacje futex). Numery `SYS_*` i surowe `syscall6` odroczone. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — numery `SYS_*` na aarch64 (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, spójny blok read/write, `SYS_FSYNC+1=SYS_FDATASYNC`). Wartości x86_64 wydzielone warunkowo. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — rozłączność `PROT_*`/`MAP_*`, `MAP_ANON≡MAP_ANONYMOUS`, klasyfikacja `errno`, rozłączność `CLOCK_*` oraz sprawdzenia rozbieżności międzyplatformowych. Walidacja AOT wymaga celu Linux (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — 8-wariantowy ADT `BpfError` (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), `Display`, prawa `Eq`, lejki agregacji oraz dyspozycja klas błędów zależna od errno. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — ładowarka map `SYS_BPF` w czystym Verum; pokryte są injektywność dyskryminantów `MapType` i znaczniki sieciowe (wire tags), granice `MapConfig`, pola deskryptora oraz kształty buforów wyników/wartości. Żywe operacje CRUD na wywołaniu systemowym `bpf(2)` wymagają hosta Linux z uprawnieniami BPF. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — ładowarka i mechanizm dołączania programów `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` w czystym Verum (UAPI `<linux/bpf.h>` dla x86_64 i aarch64, zero libc, zero nakładek w C); pokryte są dyskryminanty `ProgramType` i `AttachType`, cykle kodu bajtowego i deskryptora, rozróżnialne deskryptory dowiązań/programów, pola licencji oraz kształty wyników weryfikatora/błędów. Żywe ładowanie i dołączanie wymaga hosta Linux. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — pokryte są kontrakty danych reeksportów parasolowych oraz składanie programów, map i dowiązań XDP/TC/socket-filter/tracepoint/kprobe/cgroup w czystym Verum. Żywe `load_program`, dołączanie oraz operacje na mapach wymagają hosta Linux. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — stałe `NTSTATUS` obejmujące wszystkie cztery domeny ważności, dyspozycja bitów ważności (`is_success` / `is_information` / `is_warning` / `is_error`), akcesory pól bitowych (`code` / `facility` / `status_code`), `to_win32_error`, `name()` oraz klasyfikatory ponowienia/nieznalezienia/odmowy dostępu. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — stałe Win32 (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, uchwyty standardowe, `TLS_OUT_OF_INDEXES`) oraz rozłączność masek bitowych. Powiązania FFI (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) odroczone do uruchomienia na Windows. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — nowy typ `Handle`, flagi atrybutów obiektu `OBJ_*`, standardowe oraz `FILE_*` stałe masek dostępu, a także kody dyspozycji `NtCreateFile`. Powiązania FFI `Nt*` odroczone do uruchomienia na Windows. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, stałe stosu/strony ochronnej oraz 8-wariantowy ADT `WindowsTlsError` z `Display`. Alokacja TCB oraz `TlsAlloc` odroczone do uruchomienia na Windows. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — stałe skali czasu, `WINDOWS_EPOCH_OFFSET` oraz arytmetyka i konwersje `WindowsDuration`. `WindowsInstant` (`QueryPerformanceCounter`), `sleep` oraz `system_time` odroczone do uruchomienia na Windows. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, stałe stanu `Once` oraz 11-wariantowy ADT `WindowsThreadError` z `message()`. Żywe prymitywy wątków/synchronizacji odroczone do uruchomienia na Windows. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — stałe gniazd Windows (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) oraz układy `WindowsSockaddrIn` / `WindowsSockaddrIn6`. Powiązania FFI `ws2_32.dll` odroczone do uruchomienia na Windows. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, stałe limitów czasu oraz cykle `WindowsIoToken`. `IocpDriver` i operacje asynchronicznego I/O odroczone do uruchomienia na Windows. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — osiągalność parasolowa i zachowanie wartości w podmodułach Windows — każdy udokumentowany reeksport (`NtStatus` + `STATUS_*` / stałe `Handle` `kernel32` + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / stałe TLS / drabina skali czasu / katalog rozbieżności zgodności POSIX winsock) rozwiązuje się w czasie kompilacji i daje oczekiwaną wartość w czasie wykonania. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne. Arytmetyka przesunięcia w `BumpAllocator` (zaokrąglanie wyrównania, kolejne alokacje, wartownik OOM zwraca 0, semantyka `reset`) + niezmiennik `used() + remaining() == capacity()` + monotonicznie malejące `remaining` + kontrakt wyrównania względem bazy bufora + przypięcie klasy defektów gwarantujące, że OOM NIE przesuwa przesunięcia. Niezmienniki `empty`/`full`/`len` dla `RingBuffer` przy pojemnościach dodatnich i zerowych. Wyczerpująca dyspozycja 3-wariantowego `PanicAction`. Integracja: lejek OOM `Maybe<Int>` + wzorzec tablicy struktur bootloadera + współistnienie dwóch niezależnych alokatorów + rosnąca kolejność kolekcji wskaźników `List<Int>`. Ulotne (volatile) `push`/`pop` MMIO oraz ścieżki chronione przez `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / obsługa `Custom`) są objęte zestawem zgodności wbudowanej na poziomie języka. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne. Tożsamość `block_on` na granicach `Int`/`Text`/`Bool`/`Int.max`/`Int.min`; tożsamość wykonania liniowego (inline) `spawn_sync` dla 3 kształtów funkcji; dwustanowy cykl życia `SyncChannel<T>` (`Empty → Full(T) → Empty`) + `send` na `Full` zachowuje istniejącą wartość (przypięcie klasy defektów) + `recv` na `Empty` daje `None` + N-cykliczna naprzemienność wraca do `Empty`; przemiatanie tożsamości ładunku `NoOpMutex<T>` nad domeną `Int` + `lock`/`unlock` zachowuje wartość. Integracja: potok producent/konsument `SyncChannel` opróżniający `List<Int>` do akumulatora + zbierający odebrane z powrotem do `List` + wzorzec retransmisji 8-cyklowej; ładunek własnego rekordu `NoOpMutex<IntPair>`. Weryfikacja bramy trybu budowania `@cfg(runtime="none")` oraz odrzucanie w czasie kompilacji dla `select`/kanałów pozostają śledzone osobno. |
| `mod.vr` (parasolowy)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — równoważność ścieżek reeksportów parasolowych i niezmienniki stałych dla `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS` oraz reeksportowanych typów (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`). Warunkowe dla platformy reeksporty (`linux`/`darwin`/`windows`) oraz montowania `@cfg(runtime=*)` wymagają walidacji specyficznej dla celu. |

---

## Pola bitowe i MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — prymitywy manipulacji bitami {#core-sys-bitfield-bit-manipulation-primitives}

> **Status: partial**.
>
> 8 funkcji wolnostojących oraz `field_mask` i `USIZE_BITS` jest zdefiniowanych w `core/sys/bitfield.vr` i reeksportowanych poprzez `core/sys/mod.vr` (`bitfield.{...}`). Implementacja ma charakter `pure`, `@inline(always)` i jest bezgałęziowa z wyjątkiem udokumentowanych granic `width == 0` oraz `width >= USIZE_BITS` — po monomorfizacji każde wywołanie obniża się do jednej lub dwóch instrukcji CPU i zwija się, gdy argumenty są stałymi czasu kompilacji.
>
> Pod `--interp` zestawy jednostkowe, własnościowe, integracyjne i regresyjne pokrywają międzymodułowe wywołania funkcji wolnostojących oraz cykle pól bitowych. W ścisłym AOT parasolowe reeksporty pól bitowych (takie jak `mount core.sys.{extract_bits}`) oraz bitowe NOT (`!mask`) na wartościach `USize` kompilują się czysto; szersza zgodność zestawu AOT pozostaje śledzona osobno.

#### Kanoniczne API {#canonical-api-surface}

Wszystkie operacje działają na `USize` — natywnym dla platformy słowie pól bitowych, które współpracuje ze wspólnym interfejsem `to_bits / from_bits` protokołu `BitfieldElement`. Na dowolnym celu 64-bitowym obniżanie LLVM jest identyczne bit po bicie z `UInt64`; na 32-bitowych celach wbudowanych `USize` zawęża się do 32 bitów, a operacje podążają za tym rozmiarem.

```verum
mount core.sys.bitfield;

// --- Stała szerokości bitowej -----------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Operacje jednobitowe --------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Operacje na maskach ---------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Operacje na polach ----------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Tabela brzegowa {#boundary-table}

Niech `N = USIZE_BITS`. Każda operacja na polach wynosi przypadki brzegowe poza gorącą ścieżkę, dzięki czemu wywołanie jest całkowite na `0..=N` niezależnie od osobliwości zestawu instrukcji hosta.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (brak pola, brak zmiany) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (pełne) | `value` (pełny odczyt przelotowy) | `bits` (pełne nadpisanie) | `!0` (same jedynki) |

Wydzielenie przypadku `width >= USIZE_BITS` istnieje dlatego, że LLVM definiuje `shl ?, N` jako wartość zatrutą (poison), gdy `N >= bit_width`; na x86_64 sprzęt dodatkowo maskuje licznik przesunięcia do `N-1`, dając `1 << 0 = 1` zamiast „samych jedynek”. Bez tego wydzielenia wyrażenie gorącej ścieżki powodowałoby UB na granicy; z nim każde wywołanie jest dobrze zdefiniowane.

#### Prawa algebraiczne {#algebraic-laws}

Każda operacja niesie kontrakt algebraiczny:

| Operacja | Prawo |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempotentność**: dwukrotne zastosowanie z tą samą maską/indeksem jest równoważne jednokrotnemu. |
| `toggle_bit` | **Samoodwrotność**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Cykl**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` dla dowolnego `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Suma rozłączna**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`, gdy `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Niezależność sąsiednich pól**: pozostawia każdy bit poza `[o, o + w)` niezmieniony. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` dla każdego `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (postać jednobitowa jest postacią maskową wyspecjalizowaną do maski jednostkowej). Analogicznie dla `clear_bit` ↔ `clear_bits`. |

#### Kontrakty wywołującego (NIEegzekwowane w czasie wykonania) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  dla operacji *_bit
offset + width <= USIZE_BITS    dla *_bits / extract / insert
width <= USIZE_BITS             dla field_mask / extract / insert
```

Złamanie tych warunków po cichu zwraca wartość zatrutą LLVM z bazowego przesunięcia; dalsze obliczenia pozostają zdefiniowane, lecz bezwartościowe. Miejsca wywołań generacji kodu pól bitowych dowodzą tych niezmienników z otaczających adnotacji `@bits(N)`, więc sprawdzenia w czasie wykonania byłyby czystym narzutem.

#### Przykład — spakowana próbka z czujnika {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16-bitowa spakowana próbka: 4-bitowy kanał | 12-bitowa wartość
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

#### Protokoły `BitfieldElement` i `Bitfield` {#bitfieldelement-and-bitfield-protocols}

Te protokoły stanowią podstawę typów `@bitfield` generowanych przez kompilator (zob. atrybut `@bitfield` poniżej):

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

Kompilator automatycznie wyprowadza `Bitfield` dla dowolnego typu opatrzonego adnotacją `@bitfield`. Pola bitowe mają jedno bezwzględne ograniczenie: nie wolno pobierać ich adresu (`&field` jest zabronione). Łączna liczba bitów musi wyrównywać się do granic bajtów (lub używać jawnego `@padding`).

#### Atrybut `@bitfield` i typy pochodne {#bitfield-attribute-and-derived-types}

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

Funkcje pomocnicze weryfikacji czasu kompilacji (używane przez obniżanie `@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Znane ograniczenia {#open-defects}

Dwa ograniczenia poziomu języka dotyczą wywołujących importujących stałe lub gołe warianty między modułami:

| Obszar | Ograniczenie | Obejście |
|---|---|---|
| Selektywne montowania `public const` | `mount X.{public_const}` nie rejestruje nazwy stałej dla generacji kodu, zgłaszając niezdefiniowaną zmienną. | Użyj dostępu kwalifikowanego modułem (`mount X; X.CONST`). |
| Gołe wyrażenia zwracające warianty pod AOT | Kompilacja AOT może zgłosić `undefined variable: <VariantName>` dla niekwalifikowanego wariantu w wyrażeniu `return`. | Kwalifikuj wariant nazwą jego typu (na przykład `Resolution.RsSeconds`). |

### MMIO — we/wy odwzorowane w pamięci {#mmio-memory-mapped-i-o}

```verum
// Tryb określa, na co zezwala sprzęt, a nie jak porządkowany jest
// dostęp — każdy dostęp MMIO jest z definicji ulotny (volatile).
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, sparametryzowany trybem zamiast jego przechowywania
// i budowany na podstawie adresu w czasie kompilacji.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// Z core.intrinsics.lowlevel.mmio, reeksportowane tutaj.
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

Użyj `volatile_load_acquire`, gdy późniejsze operacje pamięciowe muszą następować po odczycie rejestru. Użyj `volatile_store_release`, gdy wcześniejsze operacje muszą poprzedzać zapis do rejestru. `core.sys.mmio` eksportuje także `BarrierKind` dla wywołań `barrier`. Bieżąca implementacja `barrier` dla hosta ma puste ciało.

### Przerwania {#interrupts}

`core.sys.interrupt.InterruptCell<T>` przechowuje jedną wartość. Synchroniczna funkcja zwrotna przekazana do `try_with` przejmuje własność tej wartości i zwraca `(replacement, result)`. Komórka instaluje `replacement` i zwraca `Result.Ok(result)`. Wynik może pożyczać wartość dostarczoną niezależnie przez wywołującego.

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

Wywołanie rekurencyjne lub inny wywołujący próbujący zaktualizować tę samą komórkę otrzymuje natychmiast `Result.Err(InterruptCellError.Busy)`. Jeśli funkcja zwrotna odwija stos (unwind), strażnik zwalnia komórkę, a kolejne próby dostępu zwracają `InterruptCellError.Poisoned`. Wywołujący posiadający wyłączny dostęp do komórki może użyć `get_mut()`, aby uzyskać `Result<&mut T, InterruptCellError>`. `InterruptCellError` implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`.

`with_disabled` stosuje tę samą aktualizację wewnątrz `CriticalSection`. Jej strażnik zapisuje i przywraca lokalną maskę przerwań na celach implementujących sprzętowe maskowanie przerwań. W procesie hostowanym to system operacyjny kontroluje tę maskę, a blokada komórki serializuje aktualizacje.

---

## Bramkowanie uprawnień {#permission-gating-12-p3-2}

Każda operacja wbudowana surowego wywołania systemowego (`syscall0..=syscall6`, `IntrinsicCategory.Syscall`) jest rejestrowana ze znacznikiem `IntrinsicHint.RequiresPermission`. Generator kodu sprawdza ten znacznik, aby wstawić bramkę `__permission_check(scope, target) -> Result<(), PermissionDenied>` przed ciałem operacji wbudowanej, dzięki czemu konteksty objęte listą odmów (skrypty w piaskownicy, podprogramy o ograniczonych uprawnieniach) otrzymują otypowaną odmowę zamiast cichego dostępu do zasobów systemu operacyjnego.

Znacznik jest wymuszany na poziomie rejestru operacji wbudowanych przez dwa sprawdzenia przypinające:

- Każda operacja wbudowana kategorii `Syscall` nosi tę wskazówkę; nowe dodane bez niej głośno zawodzą w czasie budowania rejestru.
- Operacje wbudowane `Time`, `Platform` i `Logging`, które akurat niosą `IoEffect`, NIE MOGĄ nieść `RequiresPermission`. Bramkowanie ich zmusiłoby każde `print()` oraz `monotonic_nanos()` do przechodzenia przez ruter uprawnień bez żadnej korzyści dla bezpieczeństwa (brak celów zasobów kontrolowanych przez wywołującego).

Wstawianie sprawdzeń uprawnień po stronie generatora kodu (z buforowaniem per `(scope, target)`) jest nieaktywne podczas obniżania.

## Moduły specyficzne dla platformy {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Bezpośrednie sześcioargumentowe wywołanie systemowe (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Typowe nakładki wywołań systemowych
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Procesy
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Synchronizacja i czas (kanoniczne API futex w core.sys.linux.thread)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// Sterowniki I/O (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Prymitywy synchronizacji (core.sys.linux.thread — oparte na futex)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Ładowarka eBPF dla systemu Linux w czystym Verum (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`) implementuje
ładowanie programów Linux eBPF, operacje CRUD na mapach oraz dołączanie
bezpośrednio w czystym Verum nad surowymi wywołaniami systemowymi `SYS_BPF`,
`SYS_PERF_EVENT_OPEN` i `SYS_IOCTL`, zgodnie z UAPI `<linux/bpf.h>` dla
x86_64 oraz aarch64 — bez libc i bez nakładek w C/C++.

| Podmoduł | Typy | Funkcje |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// FFI libSystem.B.dylib i nakładka entropii systemu operacyjnego
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Prymitywy Mach VM
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Standardowe strumienie systemu Windows rozwiązują `FileDesc.STDIN`, `FileDesc.STDOUT` oraz `FileDesc.STDERR` za pomocą `GetStdHandle`. Pozostałe deskryptory plików przenoszą swoje istniejące uchwyty Win32. Synchroniczne odczyty i zapisy przekazują bufor bajtów do `ReadFile` lub `WriteFile` i raportują liczbę bajtów dostarczoną przez system Windows. Odczyt, który napotka koniec pliku lub przerwany potok, zwraca zero bajtów.

`core.sys.windows.kernel32` importuje `GetStdHandle`, `GetLastError`, `ReadFile` oraz `WriteFile` z `kernel32.dll` przy użyciu systemowej konwencji wywołań. Deklaruje również interfejsy plików i pamięci wirtualnej, takie jak `CreateFileW`, `VirtualAlloc` i `VirtualFree`. Natywne interfejsy plików, takie jak `NtCreateFile`, są zadeklarowane w `core.sys.windows.ntdll`. Sterownik portów ukończeń I/O systemu Windows jest dostępny jako `core.sys.windows.IocpDriver`.

Obsługa sieci Winsock2 (`core.sys.windows.winsock2`, oparta na `ws2_32.dll`) jest reeksportowana z `core.sys.windows`. Podczas gdy funkcje pomocnicze połączeń, adresowania i datagramów używają aliasów zgodnych z POSIX (`socket`, `connect`, `bind`, `listen`, `accept`, `accept4`, `send`, `recv`, `sendto`, `recvfrom`, `shutdown`, `getsockname`, `getpeername`), operacje I/O na gniazdach i ich zamykanie są udostępniane wyłącznie pod jawnymi nazwami `winsock_read`, `winsock_write` i `winsock_close` — `core.sys.windows` celowo pomija gołe aliasy `read`, `write` i `close`, aby uniknąć przesłaniania operacji na plikach i uchwytach pomiędzy modułami.

---

## Alternatywne środowiska uruchomieniowe {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Alokator liniowy (bump allocator) nad buforem statycznym dostarczonym przez wywołującego (bez sterty)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // 0 przy OOM
alloc.reset();                   // reset O(1) do przesunięcia 0

// Bufor cykliczny o stałej pojemności i akcje paniki bez sterty (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` lub `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Synchroniczne zaślepki async-na-sync dla kompilacji bare-metal / bootloaderów:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — jednoelementowy bufor synchroniczny
// NoOpMutex<T> — jednowątkowa blokada bez operacji (no-op)
```

---

## Odsyłacze krzyżowe {#cross-references}

- **[mem](/pl/docs/stdlib/mem)** — `os_alloc` zasila alokator segmentów.
- **[io](/pl/docs/stdlib/io)** — operacje plikowe wywołują przez `sys.file_ops`.
- **[net](/pl/docs/stdlib/net)** — TCP/UDP używa `sys.net_ops` i silnika IO.
- **[async](/pl/docs/stdlib/async)** — egzekutor używa silnika IO do obsługi gotowości.
- **[intrinsics → runtime](/pl/docs/stdlib/intrinsics)** — niskopoziomowe operacje wbudowane czasu, TLS i wywołań systemowych.
