---
sidebar_position: 3
title: sys
description: Початкове завантаження ядра V-LLSI — прямі системні виклики, рушій введення-виведення, платформні абстракції.
status: partial
status_detail: "Платформні прив'язки системних викликів, мости часу/процесів/пам'яті ОС і абстракції V-LLSI мають часткове (partial) покриття в інтерпретаторі та нативному виконанні на Linux, macOS і Windows; вбудовані модулі та модулі без середовища виконання обмежені прапорцями збирання й тестуються окремо."
locale: "uk"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/uk/docs/stdlib/sys"
---

# `core.sys` — початкове завантаження ядра V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` — це найнижчорівневіший інтерфейс ОС, який використовують високорівневіші модулі,
такі як `io`, `net`, `async` і `mem`.

**V-LLSI** = Verum Low-Level System Interface (низькорівневий системний інтерфейс Verum). Його межі для генерованого AOT-середовища виконання такі:

- **Linux**: прямі інструкції `syscall` / `svc #0` через `syscall_raw`.
- **macOS**: стабільний ABI Apple через `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: лінійний (bump) алокатор, без системних викликів, заглушки для async.

Це вимоги до згенерованого коду, а не твердження, що кожен поточний AOT-шлях їм відповідає. Хост-інтерпретатор може використовувати libc або системні бібліотеки за умови переносимості CLI та узгодженої семантики API. Див.
[стан AOT без libc і межа сумісності з хостом](/uk/docs/architecture/no-libc-architecture).

Більшість користувацького коду ніколи не імпортує `sys` безпосередньо. Ця сторінка призначена для авторів середовища виконання, розробників драйверів та інженерів ядра.

### Вибір поверхні `core.sys` {#choosing-a-sys-surface}

| Мета | Надавайте перевагу | Примітки |
|---|---|---|
| Переносиме файлове, процесне, часове або сокетне введення-виведення у застосунках | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | Високорівневі API поверх `core.sys` із переносимою ергономікою |
| Переносимі низькорівневі дескриптори, помилки та обгорнуті операції ОС | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | Кросплатформні `FileDesc`, `OSError` / `OSErrorKind`, `IOVec` та абстракції мультиплексора |
| Платформно-специфічні системні виклики, API Mach/Win32 або Linux eBPF | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | Обмежені `@cfg(target_os = "...")`; перегляньте покриття платформ нижче |
| Bare-metal, прошивки, регістри MMIO або цілі без середовища виконання | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Виключені з типового хостового запікання; вмикаються під профілями bare-metal/embedded |

## Швидкий старт {#quick-start}

Класифікуйте сирі коди помилок цільової ОС у переносимі значення `OSErrorKind` та обгортайте сирі файлові дескриптори у `FileDesc`:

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

### Шари кілець {#ring-layering}

| Підмодуль | Кільце | Роль |
|---|---|---|
| `core.sys` (парасолька, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Кільце 1 (`platform`, когезійне)** | Межа системних викликів ОС, ABI, TLS та апаратури (когезійно з `core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`). |
| `core.sys.interrupt` | **Кільце 2 (`data`)** | Обгортки `InterruptCell<T>` і `CriticalSection`, побудовані поверх `core.sync`. |
| `core.sys.signal` | **Кільце 3 (`runtime`)** | Алгебраїчний тип `Signal`, диспозиції, `SignalFlag`, `SignalRegistration` та диспетчеризація сигналів асинхронним робітником (`core.signal` будується безпосередньо на цьому модулі). |

| Область | Файли |
|---|---|
| Загальні типи та таксономія помилок | `common.vr`, `error.vr` (`OSErrorKind`) |
| Цілочислові псевдоніми FFI C-ABI | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Сирі прив'язки системних викликів | `core/intrinsics/runtime/os.vr` (канонічне місце; `core/sys/raw.vr` більше не існує). |
| Обгорнуті операції | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (кожен монтує сирі інтринсики з `core.intrinsics.runtime.os.{...}`). |
| Нативне fork-безпечне породження процесів | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| Абстракція введення-виведення та спостереження за ФС | `io_engine.vr`, `fs_watch.vr` |
| Ініціалізація | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Сигнали | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Керування апаратурою | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Блокування діапазонів байтів у файлах | `locking/mod.vr` (афінний RAII-тип `LockHandle`) |
| Надійне щодо збоїв збереження | `durability.vr` (`full_fsync`, `sync_directory`) |
| Альтернативні середовища виконання | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — завантажувач карт і програм eBPF чистою мовою Verum безпосередньо поверх `SYS_BPF`, `SYS_PERF_EVENT_OPEN` та `SYS_IOCTL`). Підтримує як x86_64, так і aarch64 — архітектурно-залежні номери системних викликів містяться в `arch.vr` і реекспортуються з `syscall.vr`; застарілі системні виклики лише для x86_64 (`open`, `stat`, `mkdir`, …) обмежені `@cfg(target_arch="x86_64")`, тоді як переносимі варіанти `*at` (`openat`, `newfstatat`, `mkdirat`, …) доступні на обох архітектурах. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Покриття платформ {#platform-coverage}

`core.sys` — це найнижчий шар бібліотеки: тонкі обгортки над операційною системою, розмежовані за платформами. Те, що доступно вам, залежить від цільової платформи збирання, і розрив між платформами достатньо великий, щоб його враховувати під час планування.

Парасольковий модуль `core.sys` разом з усіма платформними модулями Linux
(`core.sys.linux.*`) та Windows (`core.sys.windows.*`) проходить допуск
вихідного коду на відповідних цільових триплетах (`@cfg(target_os = "linux")`
і `@cfg(target_os = "windows")`); поведінка під час виконання на цільових
хостах відстежується окремо для кожного модуля нижче.

:::caution{title="Покриття залежить від модуля та цільової платформи"}

Наведена нижче таблиця підсумовує зафіксовані аудити модулів; це не є свіжою кросплатформною повторною валідацією. Читайте кожен рядок разом зі сторінкою відповідного модуля та пов'язаним аудитом. Успішне проходження набору тестів в інтерпретаторі не доводить підтримку нативного AOT чи Windows. Зокрема:

* Прив'язки системних викликів Windows (`core.sys.windows.*`), а також обгортки каталогів і широких шляхів у `core.io.file` / `core.io.fs` проходять допуск на рівні сирцевого коду з `@cfg(target_os = "windows")`, але поведінка під час виконання на хостах Windows у CI залишається неперевіреною. Подробиці див. у [файловому введенні-виведенні](./io.md).
* Кілька інтерфейсів `core.sys` доступні лише через інтерпретатор; шлях випереджальної компіляції (AOT) для програм, що монтують підмодуль стандартної бібліотеки, — окреме питання, на яке ця сторінка не відповідає.

:::

## Загальні типи {#common-types}

`OSError` надає сирі дані про збій платформи через публічні поля `code` та `message`. `OSError.from_code(code)` конструює помилку з нативного коду; `OSError.new(code, message)` зберігає передане діагностичне повідомлення. `kind()` повертає категорію `OSErrorKind` для цільової платформи компіляції. Тип категорії доступний з `core.sys.error` та `core.sys.common`.

Класифікація використовує константи errno Linux, errno macOS або WinError Windows, включно з помилками Winsock у домені Windows. Однакові цілі числа в різних системах не обов'язково означають один і той самий збій. `would_block()` та `interrupted()` використовують цю залежну від цілі класифікацію. Нерозпізнані коди та цілі без оголошеної таблиці класифікації дають `OSErrorKind.Unknown`; початковий код `Int` та повідомлення залишаються доступними. Текст діагностики не визначає категорію.

| Тип | Значення |
|-----|----------|
| `OSError` | Нативний `code: Int` і `message: Text`, із переносимою класифікацією через `kind()`. |
| `FileDesc` | Окремий тип, що обгортає файловий дескриптор `Int`. |
| `IOVec` | Адреса та довжина буфера байтів для векторного введення-виведення. |
| `PageSize` | Псевдонім для `USize`. |
| `MemProt` | Права доступу на читання, запис і виконання. Використовуйте `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` або `READ_WRITE_EXEC` на `MemProt`. |
| `MapFlags` | Прапорці спільного використання та розміщення. `MapFlags.PRIVATE_ANON` створює приватне анонімне відображення. `MapFlags.SHARED` робить відображення з файловим підкріпленням спільним. |
| `SysMemoryOrdering` | Низькорівневий перелік упорядкування пам'яті в `core.sys.common`, що реекспортується як `core.sys.SysMemoryOrdering` (навмисно з префіксом, щоб не затінювати `core.sync.atomic.MemoryOrdering`). |

### Переносима таксономія помилок ОС — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` класифікує сирі коди помилок цільової ОС (`errno` на Linux/macOS, Win32/Winsock `WinError` на Windows) у 15-варіантний перелік `OSErrorKind`, не змішуючи числові таблиці різних платформ:

| Варіант | Linux / macOS `errno` | Windows `WinError` / Winsock |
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
| `Unknown` | Будь-який інший код або неоголошена ціль | Будь-який інший код |

### Цілочислові псевдоніми C-ABI — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

Кожен блок `extern` у `core/sys/{linux,darwin,windows}` використовує кортежні нові типи C-ABI фіксованої розрядності з `core.sys.cabi` замість природного 64-бітного `Int` у Verum, запобігаючи невідповідностям ABI на межах FFI:

| Тип Verum | Базовий тип | Тип C / POSIX | Типове застосування |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | Файлові дескриптори, номери сигналів, `errno`, прапорці |
| `CUInt` | `(UInt32)` | `unsigned int` | Беззнакові лічильники й прапорці |
| `CLong` | `(Int)` | `long` (POSIX 64-бітний) | `time_t`, нативні довгі цілі ширини регістра |
| `CULong` | `(UInt)` | `unsigned long` (POSIX 64-бітний) | `ino_t`, `nlink_t`, розміри |
| `CSize` | `(USize)` | `size_t` | Довжини буферів, розміри виділення |
| `CSSize` | `(Int)` | `ssize_t` | Повернуті лічильники `read`/`write`/`recv`/`send` (`-1` при помилці) |
| `COff` | `(Int)` | `off_t` | Зміщення `lseek` та `mmap` |
| `CMode` | `(UInt32)` | `mode_t` | Біти режиму `open`/`chmod`/`mkdir` |
| `CPid` | `(Int32)` | `pid_t` | Ідентифікатори процесів і потоків (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | Ідентифікатори користувача та групи |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | Довжини адрес у `bind`/`connect`/`accept`/`getsockopt` |
| `CFd` | `(Int32)` | POSIX fd (`int`) | Універсальний псевдонім сирого fd; сигнальні значення `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Константи {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // використовуйте core.sys.page_size() для розміру сторінки ОС під час виконання
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## Кросплатформні допоміжні засоби для файлів і випадковості — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Платформонезалежні обгортки системних викликів, які диспетчеризуються до `sys.linux` / `sys.darwin` / `sys.windows` за єдиною сигнатурою. Саме цей інтерфейс фактично викликають модулі стандартної бібліотеки на чистому Verum (`core.database.sqlite`, `core.security.aead`, `core.io.file`).

```verum
// Файлове введення-виведення — усе позиційне, не змінює зсув fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Метадані файлу
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Надійне збереження
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC на macOS, fsync на Linux (data_only_fsync викликає fdatasync)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Консультативні блокування діапазонів байтів у файлах (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Криптографічна випадковість — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Усі обгортки мають `IntrinsicHint.RequiresPermission`; контроль повноважень забезпечується контекстом викликача та перевірками повноважень компілятора. Помилки є **типізованими `OSError`** із сирим кодом платформи та локалізованим повідомленням.

`random_bytes(buf)` заповнює `buf` із платформного CSPRNG: прямими системними викликами `getrandom(2)` із повтором у разі `EINTR` на Linux, `core.sys.darwin.libsystem.safe_getentropy` фрагментами по 256 байтів на macOS та `BCryptGenRandom` на Windows. `safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` диспетчеризується через `@intrinsic("sys_getentropy", buf, len)` як у Рівні 0, так і в AOT Рівня 1, перевіряючи `0 <= len <= 256` і ненульовий вказівник `buf` для `len > 0`. В AOT Рівня 1 `verum_sys_getentropy` отримує ентропію ОС за цільовим триплетом — Darwin `getentropy` із `__error`, прямий вбудований системний виклик Linux `SYS_GETRANDOM` у циклі з повтором при `-EINTR`, Windows `ProcessPrng` і `-ENOSYS` на непідтримуваних цілях — без запасного заповнення нулями та без libc поза документованими ABI ОС.

## Вирівнювання за сторінками {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## Пам'ять ОС {#os-memory}

Кросплатформне пряме виділення пам'яті ОС у `core.sys.common` (поверх `mmap` /
`VirtualAlloc`, в обхід CBGR):

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

Ці функції лежать в основі сегментного алокатора в `mem`. Платформозалежні
виклики захисту й порад щодо пам'яті (`mmap`, `munmap`, `mprotect`, `madvise`
на Linux/Darwin; `VirtualAlloc`, `VirtualFree`, `VirtualProtect` на Windows)
містяться в `core.sys.linux.mem`, `core.sys.darwin.libsystem` та
`core.sys.windows.kernel32`.

---

## Потоки та TLS {#threads-and-tls}

Кросплатформні допоміжні функції потоків і CPU, що експортуються з `core.sys`:

```verum
public fn get_thread_id() -> UInt64          // нативний TID ОС (core.sys.common)
public fn num_cpus() -> Int                  // кількість активних CPU (core.sys)
```

Створення потоків ОС та низькорівнева синхронізація містяться в цільових модулях:

| Платформний модуль | Типи потоків і допоміжні функції | Типи синхронізації |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (псевдонім `LinuxThread`), `ThreadFn`, `ThreadError`, `spawn` (реекспортується з `core.sys` як `spawn_thread`), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (псевдонім `DarwinThread`), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (непрефіксовані псевдоніми `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` реекспортуються з `core.sys.windows`) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (локальне сховище потоку) {#tls-thread-local-storage}

Платформні модулі початкового завантаження TLS (`core.sys.linux.tls`,
`core.sys.darwin.tls`, `core.sys.windows.tls`) керують блоком керування потоку
(`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`) через
`init_main_thread_tls`, `create_thread_tls`, `cleanup_thread_tls`,
`get_current_tcb`, `get_tid_fast` і `check_stack_guard`, а також операціями
зі слотами контексту потоку (`ctx_get`, `ctx_set`, `ctx_clear`, `ctx_push`,
`ctx_pop`). На Linux модуль `core.sys.linux.tls` читає та записує поля TCB за
допомогою низькорівневих інтринсиків TLS середовища виконання (`tls_read_ptr`,
`tls_write_ptr`, `tls_read_i32`, `tls_write_i32`, `tls_read_usize`,
`tls_write_usize`).

---

## Система контекстів (сховище V-LLSI) {#context-system-v-llsi-storage}

Динамічна система `using` / `provide` зберігає свої прив'язки в попотокових
слотах контексту TLS (`MAX_CONTEXT_SLOTS = 256`, `CONTEXT_STACK_DEPTH = 8`),
підкріплених інтринсиками слотів і кадрів VBC/AOT (`ctx_slot_get_pointer`,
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

Користувацький код взаємодіє з цим через `provide` / `using` — див.
[Мова → система контекстів](/uk/docs/language/context-system).

### `core.sys.context_ops` — сирий інтерфейс V-LLSI для TLS + DI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Тонкі обгортки в `core.sys.context_ops` розташовані на один рівень нижче за типізований API `ctx_*`, наведений вище. Вони приймають сирий слот із ключем `Int` або `type_id` і передають його безпосередньо до базового інтринсика інтерпретатора / AOT. Використовуйте цей інтерфейс лише з коду реалізації середовища виконання; користувацький код натомість має звертатися до типізованого сімейства `ctx_*`.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // межа арени V-LLSI на потік

public fn tls_get(slot: Int) -> Int                    // зчитати слот TLS
public fn tls_set(slot: Int, value: Int)               // записати слот TLS

public fn context_provide(type_id: Int, value: Int)    // покласти значення DI у стек
public fn context_get(type_id: Int) -> Int             // найсвіжіше provide для type_id
public fn context_end(type_id: Int)                    // зняти найсвіжіше provide

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // зняти вершину (Рівень 1 викликає callback)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // обрізати стек до depth
```

#### Контракт Рівня 0 проти Рівня 1 {#tier-0-vs-tier-1-contract}

| Операція | Рівень 0 (інтерпретатор) | Рівень 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | повний цикл через `state.context_stack` | повний цикл через TCB потоку |
| `context_provide` / `context_get` / `context_end` | повний цикл через `state.context_stack` | повний цикл через TCB потоку |
| `defer_register` / `defer_run_to` / `defer_depth` | підтримує стек `(fn_id, arg)` — відстеження глибини точне | підтримує стек + диспетчеризацію callback-очищення |
| `defer_execute` (виклик callback) | **не викликається** — інтерпретатор не може синтезувати непряму диспетчеризацію `fn(Int) -> Int` | викликається через механізм кадрів виклику |

На Рівні 0 інтринсики TLS, контексту та відстеження стека `defer` V-LLSI маршрутизуються через стек контекстів інтерпретатора; диспетчеризація callback-функцій `defer_execute` виконується нативно в AOT Рівня 1. Набір тестів відповідності див. у `core-tests/sys/context_ops/`.

---

## Типи-значення — `sys.io_engine` {#value-types-sys-ioengine}

Типи-значення з типами-уточненнями, які використовуються протоколом рушія введення-виведення нижче.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // завжди невід'ємне
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### Конструктори та методи доступу `EngineDuration` {#engineduration-constructors-and-accessors}

| Конструктор | Повертає |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` нс |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` нс |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` нс |
| `EngineDuration.ZERO` | `0` нс |
| `EngineDuration.MAX` | `UInt64.MAX` нс (≈ 584 роки) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (обмеження в 1 рік) |

| Метод доступу | Повертає |
|---|---|
| `d.as_nanos()` | `d.0` (тотожність) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | обмежує зверху значенням `EngineDuration.MAX` |
| `d.saturating_sub(other)` | обмежує знизу значенням `EngineDuration.ZERO` |
| `d.to_timespec()` | проєкція на POSIX `timespec` |

### Предикати `Fd` {#fd-predicates}

| Метод | Семантика |
|---|---|
| `Fd.INVALID` | сигнальне значення `Fd(-1)` |
| `f.as_raw()` | метод доступу до `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (панікує, якщо недійсний) |

### Стандартні дескриптори {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## Рушій введення-виведення {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // реалізація за замовчуванням через `wait`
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

// Поля корисного навантаження у варіантах CompletionOp мають область видимості `public(in core.sys)`.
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
    | Close { fd: Fd }              // Fd, а не ValidFd — може вже бути закритим
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // власний токен викликача, повертається назад
    result: Int32,                  // від'ємне = errno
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
type ErrnoCode is Int32 { > 0 };    // уточнення: errno ніколи не <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Використовуйте `submit_one(op, user_data)`, щоб передати одну операцію драйверу.
Для пакета операцій `submit(ops)` позичає змінний зріз операцій та їхніх тегів завершення. `OpBatch.submit_to` потребує змінного пакета. Його метод `as_slice()` надає доступ лише для читання з метою інспектування.

Драйвер обробляє пакет послідовно. Лічильник успішних операцій визначає прийнятий префікс. Якщо перша операція завершується з помилкою, драйвер повертає помилку. Тримайте кожен прийнятий буфер живим, доки його операція не завершиться або не буде підтверджено скасування. Забезпечуйте ексклюзивний доступ до буферів запису протягом усього цього інтервалу. Саме лише змінне запозичення під час подання не гарантує час життя незавершеної операції.

`op_timeout(ts)` приймає свій двопольний `TimeSpec` за значенням.

На Darwin дві порожні операції (no-op) можуть мати один і той самий 64-бітний тег. Кожна породжує окреме завершення з нульовою кількістю байтів, а `user_data()` повертає початковий тег. Те саме очікування може зібрати негайний результат і подію таймера ядра. Загальне завершення читання та запису на Darwin досі використовує сповіщення про готовність. Використовуйте API читання та запису дескрипторів, коли потрібно знати кількість переданих байтів.

`create_io_engine` приймає глибину черги та повертає `some E: IOEngine`.

Вибір для платформ:

- **Linux**: `IoUringDriver` (резервний варіант: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` та `op_write(fd, buffer, offset)` зберігають знаковий байтовий зсув. Передайте `-1`, щоб просуватися від поточної позиції у файлі, `0`, щоб почати з початку, або додатний зсув для позиційного введення-виведення. Обидва конструктори відхиляють зсуви, менші за `-1`.

На macOS `KqueueDriver.add_read_oneshot(fd, token)` реєструє одне сповіщення про готовність. `add_timer(id, milliseconds, token, oneshot)` реєструє таймер. `poll(0)` повертається негайно, додатний таймаут вимірюється в мілісекундах, а від'ємний таймаут очікує нескінченно. Читайте `get_event(i)` для індексів, менших за повернутий лічильник. Завершення містить початковий 64-бітний тег. `close()` звільняє дескриптор, а знищення живого драйвера також закриває його. Готовий до читання дескриптор усе одно потребує виклику читання для передачі байтів.

`create_io_engine` перетворює збої ініціалізації бекенда на `EngineIoError`. Використовуйте `EngineIoError.from_os(error)` для `OSError` або `EngineIoError.from_os_code(code)` для нативного коду `Int` із цільової платформи компіляції. Жодне з перетворень не звужує код до `Int32`.

Відомі категорії залишаються структурованими; помилки без переносимої категорії зберігають свій код ОС і діагностичне повідомлення в `Other`. Linux намагається використати epoll, якщо ініціалізація io_uring зазнає невдачі, і повертає помилку epoll, якщо цей резервний варіант також не спрацює. Фабрика не зберігає обидва збої.

Ці перетворювачі інтерпретують коди errno або WinError, а не значення NTSTATUS. Шлях завершення IOCP у Windows досі потребує правильного перекладу NTSTATUS і повнорозмірних лічильників байтів завершення; підтримка переносимої класифікації помилок не доводить коректність цього бекенда завершення.

---


## Спостерігач файлової системи — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Нативний подієво-керований моніторинг файлової системи поверх платформного механізму ядра:

| Платформа | Бекенд |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (прямі системні виклики `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

Субмілісекундна затримка, керована ядром; без накладних витрат на опитування (polling).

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
    /// Відкрити новий спостерігач. `Err`, якщо нативний бекенд
    /// недоступний або не зміг ініціалізуватися.
    public fn new() -> Result<FsWatcher, Text>;

    /// Додати шлях до набору спостереження. Той самий шлях можна додавати більше
    /// одного разу; події спрацьовують по одному разу на кожну реєстрацію.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Видалити раніше додане спостереження. Видалення шляху, який ніколи не
    /// додавався, повертає `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Очікувати наступну(і) подію(ї). ПОРОЖНІЙ СПИСОК означає, що вичерпався
    /// таймаут, а не помилку. Таймаут у мілісекундах; `-1` блокує
    /// назавжди.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Тут немає `.watch()`, `.recv()` чи `.recv_with_timeout()` — набір спостереження керується через `add`/`remove`, а події зчитуються через `wait`, який повертає СПИСОК, оскільки одне пробудження ядра може принести одразу кілька подій. Обмежене очікування — це `wait(ms)`; блокувальне — `wait(-1)`.

:::caution{title="Обмеження інтерпретатора Рівня 0"}
`FsWatcher.new()` панікує в інтерпретаторі ще до будь-якої активності файлової системи:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Типи в порядку — `FsEventKind` і `FsEvent` конструюються, зіставляються та проходять повний цикл — як і решта шару `sys` навколо нього, що й робить збій непомітним: читання та запис файлів через `io.file` у тій самій програмі працюють. Сигнатура вище — це те, що оголошує `core/`, і саме проти неї компілюється AOT-збирання; живе виконання `FsWatcher.new()` в інтерпретаторі не підтримується.
:::

---

## Блокування діапазонів байтів у файлах — `sys.locking` {#byte-range-file-locks-sys-locking}

Високорівнева типізована обгортка навколо платформних примітивів `fcntl`
(`F_OFD_SETLK` на Linux, `F_SETLK` на Darwin) і `LockFileEx` (Windows) у
`sys.common`. Користувацький інтерфейс виражає життєвий цикл через афінний
`LockHandle`, який поглинає свій аргумент у `unlock`, запобігаючи витокам
блокувань на базовому файловому дескрипторі.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = «від start до EOF»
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

5-становий протокол блокування SQLite (SHARED / RESERVED / PENDING / EXCLUSIVE)
побудовано поверх цих примітивів у
`core.database.sqlite.native.l0_vfs.locking`. Консультативне (advisory) на
POSIX; обов'язкове (mandatory) на Windows; NFS не підтримується (`try_lock`
повертає `LockError.IoFailure` на непідтримуваних файлових системах).

---

## Надійне щодо збоїв збереження — `sys.durability` {#crash-safe-persistence-sys-durability}

Інтерфейс реекспорту з іменами, що виражають намір, поверх примітивів надійного збереження в `sys.common`. Викликачі віддають перевагу `mount core.sys.durability.{full_fsync, sync_directory}` замість звернення до загального простору імен `common`, щоб намір був очевидним у місці імпорту.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Платформні бекенди:

| Платформа | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | прямий системний виклик `fsync(fd)` | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (скидає кеш запису диска, сильніше за звичайний `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | порожня операція (NTFS журналює оновлення каталогів синхронно) |

Використовується в [`core.database`](/uk/docs/stdlib/database) між записом
кадру WAL і контрольною точкою, а також у [`core.io`](/uk/docs/stdlib/io) для
атомарного збереження за схемою «запис і перейменування».

---

## Ініціалізація {#initialization}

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

// `SysInitPanicInfo` передає розташування як три прості
// поля замість `SourceLocation`. Ідентифікатор потоку відсутній.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` не приймає параметрів і послідовно ініціалізує TLS, систему контекстів, алокатор CBGR та обробник паніки (`verum_shutdown()` завершує їх у зворотному порядку). Варіанти помилки називають підсистему, яку не вдалося запустити, кожен із полем `reason`. Функція `panic_impl` ніколи не повертає керування.

Небезпечна функція `core.sys.init.set_panic_handler` приймає один зворотний виклик (callback). Цей callback отримує `&SysInitPanicInfo`, повертає `()` і ніколи не повинен панікувати. Компілятор перевіряє, що callback виконується синхронно і що знищення кожного захопленого значення може завершитися без призупинення.

Обгортка, яка приймає довільне `fn(&SysInitPanicInfo)`, втрачає гарантію щодо захоплених значень. Передача такого параметра до `set_panic_handler` завершується з помилкою навіть усередині блока `unsafe`. Передавайте іменовану синхронну функцію безпосередньо або реєструйте замикання там, де компілятор може перевірити його захоплення.

---

## Операції часу — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` — це рівень системних викликів, поверх якого побудовано [`core.time`](/uk/docs/stdlib/time). Два типи-записи та невеликий набір вільних функцій маршрутизуються до трьох сирих функцій із декоратором `@intrinsic` (`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`), середовище виконання яких реалізовано в `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs` (інтерпретатор / Рівень 0) та `crates/verum_codegen/src/llvm/platform_ir.rs` (AOT / Рівень 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Метод | Повертає | Семантика |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Зчитування монотонного годинника — невід'ємне, неспадна величина між послідовними викликами. POSIX `clock_gettime(CLOCK_MONOTONIC)` або еквівалент. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, виражене як Duration. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Конструктор | Повертає |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` нс |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` нс |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` нс |
| `SysTimeOpsDuration.zero()` | `0` нс |

| Метод доступу | Повертає |
|---|---|
| `d.as_nanos()` | `d.nanos` (тотожність) |
| `d.as_micros()` | `d.nanos / 1_000` (цілочислове відкидання дробової частини до нуля) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

Ланцюжок методів доступу утворює уточнення: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Вільні функції {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // сон на d.nanos
public fn sleep_ms(ms: Int)              // сон на ms мілісекунд
public fn sleep_secs(s: Int)             // сон на s секунд
public fn wall_clock_ms() -> Int         // мілісекунди від епохи Unix (настінний годинник)
```

### Відповідність і відомі обмеження {#conformance-open-defects}

Покриття за модулями див. у [таблиці стану модулів нижче](#module-status). І арифметичний API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`), і годинниковий API (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) проходять перевірку в інтерпретаторі та AOT.

---

## Файлові операції — `sys.file_ops` {#file-operations-sys-fileops}

Тонка прослойка на боці Verum над канонічними файловими системними викликами POSIX. Новий тип `OpenMode` пакує канонічні бітові шаблони прапорців `O_*`, щоб викликачам не доводилося імпортувати платформозалежні константи безпосередньо.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None при ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true у разі успіху
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false, якщо відсутній
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // сигнальне значення -1
```

Контракт помилок на цьому рівні навмисно спрощений (lossy) — викликач отримує `Maybe` або `Bool` і за потреби має окремо перевірити `errno`, якщо потрібне структуроване поширення помилок. `core.io.fs` — це високорівневіший інтерфейс, який спрямовує помилки через `Result<T, OSError>`.

---

## Операції з процесами — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" коли stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` та `arg_count()` надають доступ до тих самих аргументів запуску, що й `core.base.env`. Використовуйте `core.base.env.arg(i)` для опційного індексованого доступу. Використовуйте `arg_unchecked(i)`, коли викликач довів, що `0 <= i < arg_count()`. Індекс поза межами діапазону зупиняє виконання.

Низькорівнева точка входу `init_process_args(argc, argv)` у `core.sys.common` та її API-переадресація в `core.base.env` є небезпечними (`unsafe`). Вона приймає таблицю аргументів `*const *const Byte`, що належить ОС, а не кероване посилання. Викликач повинен ініціалізувати її один раз перед запуском інших потоків і зберігати таблицю та її NUL-терміновані рядки живими протягом усього часу життя процесу. Сирі геттери аргументів і середовища зберігають цей контракт володіння; вони не подовжують час життя локального буфера. На macOS `core.sys.darwin.libsystem.process_environment()` зчитує таблицю змінних середовища процесу; викликачі повинні синхронізувати доступ зі змінами цього середовища.

---

## Нативне fork-безпечне породження процесів — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

Реалізація `pipe` + `fork` + `dup2`/`dup3` + `execve` на прямих системних викликах для Linux і macOS (без libc і без прошарків C), що лежить в основі `core.io.process` і `core.shell`. Щоб залишатися суворо безпечним щодо асинхронних сигналів (async-signal-safe) після `fork()`, батьківський процес заздалегідь матеріалізує неперервний блок байтів `argv` із NUL-термінаторами та таблицю вказівників до розгалуження; дочірній процес ніколи не виділяє пам'ять, не захоплює блокування і не торкається TLS середовища виконання, завершуючись безпосередньо через `_exit(127)` / `exit_group(127)` у разі збою `dup` або `execve`.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // -1, якщо не перенаправлено в канал
    public stdout_fd: Int,   // -1, якщо не перенаправлено в канал
    public stderr_fd: Int,   // -1, якщо не перенаправлено в канал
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

`native_fd_write_all` і `native_fd_read_chunk` працюють зі стековими буферами по 4096 байтів і внутрішньо повторюють операцію при `EINTR`. У Windows усі чотири функції повертають `Result.Err(...)`, скеровуючи викликачів до `core.io.process`.

---

## Примітиви сигналів — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal` (Кільце 3) володіє кросплатформним алгебраїчним типом `Signal` (18 варіантів POSIX із чистими методами `to_raw`, `from_raw`, `name` та `is_catchable`), сирим керуванням диспозиціями (`ignore_signal`, `reset_signal`, `raise_signal`), атомарним `SignalFlag`, автоматичними процесовими зворотними викликами без захоплення (`on_signal`), реєстраціями із захопленням та обмеженою областю видимості (`affine SignalRegistration`), а також 6-варіантною таксономією `SignalError`. Платформні спостерігачі ядра містяться в `core.sys.linux.signal_watch.SignalWatch` і `core.sys.darwin.signal_watch.SignalWatch`.

Повну таблицю номерів сигналів, тришарову архітектуру (`core.sys.signal` → `core.signal` → `core.shell.signal`) та приклади асинхронного використання див. у **[`core.signal`](/uk/docs/stdlib/signal)**.

---

## Низькорівневий TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Резервні сокетні типи лише для FFI. Повноцінний користувацький API міститься в [`core.net.tcp` / `core.net.udp`](/uk/docs/stdlib/net) — `RawTcpStream`, `RawTcpListener`, `RawUdpSocket` тут є сирими типами, до яких користувацький код НЕ повинен звертатися, якщо тільки не обходить асинхронну межу IoEngine явно (наприклад, у низькорівневих тестових стендах).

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

Префікс імені `Raw*` є обов'язковим — до перейменування голі імена `TcpStream` / `TcpListener` / `UdpSocket` непомітно затінювали повноцінний API `core.net.*` і ламали пошук методу `addr.port()`.

---

## Стан модулів {#module-status}

Кожен модуль `core.sys.*` має явний статус відповідності, щоб ви бачили, які частини інтерфейсу перевірені тестами відповідності, а які залишаються частковими. Статус — це таблиця істинності для інтерфейсу API модуля, перевіреного в `core-tests/sys/<module>/` як під `verum test --interp` (інтерпретатор VBC Рівня 0), так і під `verum test --aot` (LLVM AOT Рівня 1).

| Статус | Значення |
|---|---|
| **complete** | Усе, що вимагає **stable**, плюс поріг покриття, встановлений реєстром відповідності для найвищої оцінки: алгебраїчні закони закріплені тестами властивостей, міжмодульну інтеграцію зі стандартною бібліотекою перевірено, а висновки аудиту модуля реалізовано або маршрутизовано. Модуль **stable** переходить у **complete**, коли ці вимоги виконано — це не синоніми. |
| **stable** | Кожен публічний метод перевірено тестами відповідності. Алгебраїчні закони закріплено вичерпними або великодоменними тестами властивостей. Міжмодульну інтеграцію перевірено. Інтерпретатор і AOT погоджуються на кожному тесті. Безпечно використовувати в промисловому середовищі. |
| **partial** | Перевірено підмножину публічного API. Решта перевіряється в `regression_test.vr` через тести з `@ignore` (або у вигляді обхідних шляхів), що фіксують конкретні дефекти, які блокують покриття. Непроігнорований інтерфейс API безпечний; усе інше задокументовано по модулях у розділі «Відкриті дефекти». |
| **regression-only** | Модуль заблоковано дефектами вищого рівня в стандартній бібліотеці або мові. Тести публічного API залишаються вимкненими; лише регресії з `@ignore` фіксують форми дефектів. Не використовуйте в продакшені. |
| **undocumented** | Документація в цьому довіднику є авторитетною, і модуль не пройшов через набір тестів відповідності `core-tests/`. Поточна сторінка є найкращим наявним знімком вихідного коду; вона може розходитися з поведінкою під час виконання. |
| **unverified** | Набір тестів відповідності не запускався для цього модуля, тому жодне твердження в його рядку не є вимірюванням. Відмінність від **undocumented**: модуль ПІДКЛЮЧЕНО до `core-tests/`, але жодного результату не зафіксовано від часу перевірки активності, яка почала його вимагати. |

| Модуль | Статус | Набір тестів відповідності |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — покрито інтерфейс рівня типів: `PAGE_SIZE`, допоміжні функції вирівнювання за сторінками, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` та сімейства констант `ACCESS_*` / `SEEK_*` / `F_*LCK`, а також обмеження слотів контексту. |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — 15-варіантна переносима таксономія `OSErrorKind` покрита безпосередньо в інтерпретаторі; поцільова класифікація кодів (`native_error_kind`, `native_error_message`) транзитивно перевіряється через `core-tests/sys/common`. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — модульний, властивісний і регресійний набори покривають кожен псевдонім C ABI (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) із повним циклом через конструювання кортежного нового типу та сигнальні значення `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — модульні, властивісні та регресійні тести покривають кожен псевдонім C ABI (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) із проходженням через конструювання кортежного нового типу та сигнальні значення `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — модульний, властивісний, інтеграційний і регресійний набори тестів покривають операції з окремим бітом, маскою, маскою поля та пряме/зворотне перетворення extract-insert, включно з міжмодульними викликами вільних функцій. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — варіанти `BarrierKind` і їхня диспетчеризація, `compiler_barrier`/`dmb`, закони бітових полів `MemoryFlags` і `MemoryRegion.end`/`.contains` проходять під `--interp`. Константи `MemoryFlags` та апаратно-відображені шляхи `MmioRegister<T, MODE>` / `VerifiedRegister` залишаються частковими. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` підтримує неблокувальні оновлення стану, ексклюзивні запозичення та виявлення невдалого оновлення. У хостовому середовищі `CriticalSection` залишає маску апаратних переривань під контролем ОС. [Набір тестів відповідності для interrupt](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — і арифметичний API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`), і годинниковий API (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) проходять під `--interp` і `--aot`. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — покрито бітові шаблони `OpenMode` (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), канонічні прив'язки `core.intrinsics.runtime.os.{__file_*_raw}` і сигнальні значення помилок для відсутнього шляху; жива інтеграція читання/запису в тимчасовий каталог залишається частковою. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — покрито канонічні імена `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, що уникають затінення `core.net.*`), цикл передачі fd і повернення `None` з `connect` для немаршрутизованих портів. Живі цикли через сокети відкладено до появи пари стендів. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — покрито еквівалентність `ProcessExitStatus.success ↔ code==0`, швидкий вихід `SysChild` для недійсного fd і узгодженість `args`/`arg_count`; жива інтеграція `spawn`/`run` залишається частковою. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — модульний, властивісний, інтеграційний і регресійний набори. Конструювання запису SpawnResult + тотожність проєкції кожного поля через 8 конфігурацій захоплення (трійки Bool $2^3$); неперетинність сигнального значення fd -1 із дійсними fd; трихотомія pid `fork(2)` через власний ADT ForkOutcome; ітерація по набору SpawnResult × List<SpawnResult> + воронка помилок Result<SpawnResult, Text> + диспетчеризація 4-варіантного CaptureMode + підйом у Maybe<SpawnResult>. Поверхня живих системних викликів (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + шлях Windows відкладено. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, збереження `tls_set`/`tls_get` після повернення з обгорток, трійка DI `context_provide`/`context_get`/`context_end` і відстеження `defer_depth` проходять під `--interp`; виклик callback `defer_execute` підтримується лише в AOT Рівня 1. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — інтерпретатор на macOS доставляє реальні сигнали до callback-ів процесу та реєстрацій в межах області видимості. Нативний виконуваний файл macOS також підтримує ігноровані диспозиції та диспозиції за замовчуванням. [Обробка сигналів](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — закріплено 5-варіантний FsEventKind (Created/Modified/Deleted/Renamed/AttribChanged) + реалізацію Clone + цикл запису FsEvent. Інтеграційний набір додає вичерпну 5-варіантну диспетчеризацію + предикат `is_content_mutation` (Created/Modified/Deleted проти Renamed/AttribChanged) + редукцію `events.iter().filter(content_mutation).count()` над List<FsEvent> + тотожність циклу зіставлення варіантів. FsWatcher.new() / add / remove / wait НЕ покрито, і причина не у відсутності стенда: `FsWatcher.new()` панікує в інтерпретаторі з нерозв'язаною міжмодульною заглушкою ще до досягнення будь-якої активності файлової системи. Див. попередження вище. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — алгебра кільця EngineDuration (масштабування from/as, додавання/віднімання з насиченням, закони тотожності) + розбиття Fd (valid ↔ raw >= 0) + Fd.INVALID = -1 + запис TimeSpec закріплено наскрізно. Інтеграційний набір додає фіксацію saturating_add на MAX + цикл EngineDuration ↔ TimeSpec для складених субсекундних значень + воронку Fd × Maybe open(2) + шаблон згортки max для EngineDuration над List + підйом TimeSpec через зіставлення зі зразком Maybe. Цикл протоколу IOEngine + 16-варіантний CompletionOp + валідація уточнення Port/BoundPort + RawSocketAddr V4/V6 відкладено. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — закріплено 6-варіантний InitError (TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized) + закони Eq (рефлексивність / симетричність / урахування корисного навантаження) + вміст .message. `verum_init` / `verum_shutdown` / `panic_impl` відкладено (виконуються під час початкового завантаження та завершення; поза областю дії внутрішньопроцесних тестів). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — реекспорти з іменами за наміром (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) розв'язуються через ланцюжок `public mount core.sys.common.X`. Воронку помилок (`Result<(), OSError>` для недійсного fd) закріплено через full_fsync + data_only_fsync із перебором недійсних fd. Успішний цикл + CBGR-зрізи байтів для pread/pwrite/sync_directory відкладено. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — покрито контракти даних `FileLockKind`, `LockRegion` та `LockError`. Закони діапазонів включають рефлексивність, симетричність, неперетинність, суміжність, перекриття в один байт і сигнальне значення `-1` для EOF. Живі цикли `try_lock`/`unlock` потребують стенда з fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — канонічні значення errno BSD (`EAGAIN=35`, псевдонім `EWOULDBLOCK`, універсальний `ENOENT=2`), предикати класифікації з неперетинністю та тотальні перевірки над `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — константи POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), алгебра степенів двійки для `PROT_*`, розбиття `SEEK`, специфічні для Darwin прапорці (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`) та `safe_getentropy` через `@intrinsic("sys_getentropy", buf, len)`. Решта живих обгорток FFI реалізована частково. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), 3-бітні степені двійки `VM_PROT_*` (`DEFAULT=READ\|WRITE=3`, `ALL=7`) і перевірки розрядності `KernReturn(Int32)`. Живий Mach FFI відкладено. |
| **`darwin/thread`** | **partial** | На нативному macOS `DarwinThread.spawn` запускає синхронний callback у новому pthread із власним TLS. Викликач повинен зберігати непрозорий аргумент дійсним, доки робітник його використовує. `join()` повертає результат робітника, а повторний join повертає `DarwinThreadError.AlreadyJoined`. Callback із захопленнями повертає `DarwinThreadError.CapturedCallback` ще до створення потоку. Інтерпретатор повідомляє, що ізольоване виконання pthread не підтримується. [Набір тестів відповідності](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — константи `CLOCK_*_ID` (`MONOTONIC=6`, відмінно від Linux `1`), попарна відмінність і межі діапазону ядра. Живі зчитувачі годинника відкладено. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — кожен pthread володіє блоком керування, перед яким розміщено одну захищену нативну сторінку. `guard_page_size()` повертає розмір сторінки, повідомлений libSystem. Створення та пошук повертають сирі вказівники, дійсні в потоці виклику до очищення або виходу з потоку. `get_tid_fast()` зчитує кешований ідентифікатор потоку ядра з цього відображення. Він повертає `None` до ініціалізації та після очищення. Нулі в слотах контексту позначають порожні прив'язки. Набір тестів відповідності покриває розмір сторінки, обмеження слотів і глибини, а також вісім варіантів `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — варіанти `DarwinIoDriverError` і `DarwinIoOpKind`, `from_errno`, `is_retryable`, а також `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. Готовність перевіряється на реальному каналі (pipe), одноразових таймерах і відхиленій реєстрації. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — еквівалентність шляхів парасолькового модуля через `libsystem`, `mach`, `errno`, `tls`, `io`, `thread` і `time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (відмінно від `35` на Darwin), `EWOULDBLOCK≡EAGAIN`, відмінність послідовності молодших POSIX-кодів `1..=30` і неперетинність предикатів. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), специфічні для Linux `MAP_*` (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`) і попарна відмінність. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — ідентифікатори годинників Linux (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) і попарна відмінність. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — константи допоміжного вектора `AT_*` (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) і послідовні ідентифікатори UID/EUID/GID/EGID. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — прапорці `CLONE_*` (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17` і попарна неперетинність степенів двійки. Живий `clone(2)` відкладено. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — операції `arch_prctl` (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC` і `MAX_CONTEXT_SLOTS=256`. Живий TCB відкладено. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — константи та бітові прапорці `io_uring` `SETUP` / `ENTER` / `REGISTER`. Живе кільце `io_uring` відкладено. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — архітектурно-інваріантні константи ABI (`TIOCGWINSZ`, операції `fcntl`, `FD_CLOEXEC`, `O_NONBLOCK`, прапорці очікування, операції futex). Номери `SYS_*` і сирий `syscall6` відкладено. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — номери `SYS_*` для aarch64 (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, послідовний блок read/write, `SYS_FSYNC+1=SYS_FDATASYNC`). Значення для x86_64 обмежено відповідною умовою. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — неперетинність `PROT_*`/`MAP_*`, `MAP_ANON≡MAP_ANONYMOUS`, класифікація `errno`, відмінність `CLOCK_*` і перевірки розбіжностей між платформами. Валідація AOT потребує цільової платформи Linux (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — покрито 8-варіантний ADT `BpfError` (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), `Display`, закони `Eq`, воронки агрегації та диспетчеризацію класів помилок з урахуванням errno. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — завантажувач карт `SYS_BPF` чистою мовою Verum; покрито ін'єктивність дискримінанта `MapType` і мережеві теги, межі `MapConfig`, поля дескриптора та форми буферів результатів/значень. Живі операції CRUD системного виклику `bpf(2)` потребують хоста Linux із дозволами BPF. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — завантажувач і прикріплювач програм `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` чистою мовою Verum (UAPI `<linux/bpf.h>` для x86_64 та aarch64, без libc і без прошарків C); покрито дискримінанти `ProgramType` та `AttachType`, цикли байткоду й дескриптора, окремі fd посилань/програм, поля ліцензії та форми результатів верифікатора/помилок. Живе завантаження та прикріплення потребують хоста Linux. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — покрито контракти даних парасолькового реекспорту та складання програм, карт і посилань XDP/TC/socket-filter/tracepoint/kprobe/cgroup чистою мовою Verum. Живі операції `load_program`, прикріплення та роботи з картами потребують хоста Linux. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — константи `NTSTATUS` через усі чотири домени серйозності, диспетчеризація бітів серйозності (`is_success` / `is_information` / `is_warning` / `is_error`), методи доступу до бітових полів (`code` / `facility` / `status_code`), `to_win32_error`, `name()`, а також класифікатори повторної спроби / не знайдено / відмовлено в доступі. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — константи Win32 (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, стандартні дескриптори, `TLS_OUT_OF_INDEXES`) і неперетинність бітових масок. Прив'язки FFI (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) відкладено до виконавця Windows. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — новий тип `Handle`, прапорці атрибутів об'єктів `OBJ_*`, стандартні константи та константи масок доступу `FILE_*`, а також коди диспозиції `NtCreateFile`. Прив'язки FFI `Nt*` відкладено до виконавця Windows. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, константи стека/захисної сторінки та 8-варіантний ADT `WindowsTlsError` із `Display`. Алокацію TCB і `TlsAlloc` відкладено до виконавця Windows. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — константи масштабу часу, `WINDOWS_EPOCH_OFFSET`, а також арифметика й перетворення `WindowsDuration`. `WindowsInstant` (`QueryPerformanceCounter`), `sleep` і `system_time` відкладено до виконавця Windows. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, константи стану `Once` та 11-варіантний ADT `WindowsThreadError` із `message()`. Живі примітиви потоків/синхронізації відкладено до виконавця Windows. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — константи сокетів Windows (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) і розкладки `WindowsSockaddrIn` / `WindowsSockaddrIn6`. Прив'язки FFI `ws2_32.dll` відкладено до виконавця Windows. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, константи таймауту та цикли `WindowsIoToken`. `IocpDriver` та операції асинхронного введення-виведення відкладено до виконавця Windows. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Досяжність через парасольковий модуль і збереження значень для підмодулів Windows — кожен задокументований реекспорт (`NtStatus` + `STATUS_*` / константи `Handle` з `kernel32` + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / константи TLS / шкала масштабу часу / каталог розбіжностей сумісності winsock із POSIX) розв'язується під час компіляції та дає очікуване значення під час виконання. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — модульний, властивісний, інтеграційний і регресійний набори. Лінійна арифметика `BumpAllocator` (округлення вирівнювання, послідовні виділення, сигнальне значення OOM повертає 0, семантика скидання) + інваріант `used() + remaining() == capacity()` + монотонне спадання remaining + контракт вирівнювання відносно бази буфера + фіксація класу дефектів, коли OOM НЕ просуває зсув. Інваріанти порожності/повноти/довжини `RingBuffer` на додатних і нульовій ємностях. Вичерпна 3-варіантна диспетчеризація `PanicAction`. Інтеграція: воронка OOM у `Maybe<Int>` + шаблон таблиці структур завантажувача + співіснування двох незалежних алокаторів + збирання вказівників `List<Int>` у порядку зростання. Волатильні MMIO push/pop та шляхи під умовою `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / обробник `Custom`) покриваються набором тестів відповідності вбудованого рівня мови. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — модульний, властивісний, інтеграційний і регресійний набори. Тотожність `block_on` на межах Int/Text/Bool/Int.max/Int.min; тотожність вбудованого (inline) виконання `spawn_sync` для 3 форм функцій; двостановий життєвий цикл `SyncChannel<T>` (Empty → Full(T) → Empty) + надсилання в Full зберігає наявне значення (фіксація класу дефектів) + приймання з Empty повертає None + N-циклове чергування повертає до Empty; перевірка тотожності корисного навантаження `NoOpMutex<T>` над доменом Int + lock/unlock зберігає значення. Інтеграція: конвеєр виробник/споживач SyncChannel, що зливає List<Int> в акумулятор + збирає отримане назад у List + шаблон 8-циклової ретрансляції; корисне навантаження власного запису `NoOpMutex<IntPair>`. Верифікація режиму збирання `@cfg(runtime="none")` і відхилення `select`/каналів під час компіляції відстежуються окремо. |
| `mod.vr` (umbrella)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — еквівалентність шляхів парасолькового реекспорту та інваріанти констант для `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS` і реекспортованих типів (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`). Платформо-умовні реекспорти (`linux`/`darwin`/`windows`) і монтування `@cfg(runtime=*)` потребують поцільової валідації. |

---

## Бітові поля та MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — примітиви бітових маніпуляцій {#core-sys-bitfield-bit-manipulation-primitives}

> **Статус: partial**.
>
> Вісім вільних функцій, а також `field_mask` і `USIZE_BITS` визначені в
> `core/sys/bitfield.vr` і реекспортуються через `core/sys/mod.vr` (`bitfield.{...}`).
> Реалізація є `pure`, з `@inline(always)` і без розгалужень, за винятком
> задокументованих меж `width == 0` і `width >= USIZE_BITS` — після мономорфізації
> кожен виклик знижується до однієї-двох інструкцій CPU та згортається, коли
> аргументи є константами часу компіляції.
>
> Під `--interp` модульний, властивісний, інтеграційний та регресійний набори
> тестів покривають міжмодульні виклики вільних функцій і перетворення бітових
> полів. Під суворою AOT-компіляцією реекспорти бітових полів через парасольковий
> модуль `core.sys` (як-от `mount core.sys.{extract_bits}`) і побітове НЕ
> (`!mask`) для значень типу `USize` компілюються чисто; ширший паритет набору
> AOT відстежується окремо.

#### Канонічний інтерфейс API {#canonical-api-surface}

Усі операції працюють над `USize` — нативним для платформи словом бітового поля,
яке поєднується з універсальним інтерфейсом `to_bits / from_bits` протоколу
`BitfieldElement`. На будь-якій 64-бітній цільовій платформі зниження до LLVM
є побітово ідентичним `UInt64`; на 32-бітних вбудованих цілях
`USize` звужується до 32 бітів, і операції адаптуються відповідно.

```verum
mount core.sys.bitfield;

// --- Константа розрядності -------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Операції з окремим бітом ----------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Операції з масками ----------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Операції з полями -----------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Таблиця граничних значень {#boundary-table}

Нехай `N = USIZE_BITS`. Кожна операція над полем виносить граничні випадки
за межі гарячого шляху, тому виклик визначений для всього діапазону `0..=N` незалежно від
особливостей набору інструкцій хоста.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (немає поля, немає змін) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (повне) | `value` (повне зчитування) | `bits` (повний перезапис) | `!0` (усі одиниці) |

Винесення `width >= USIZE_BITS` існує тому, що LLVM визначає `shl ?, N`
як poison, коли `N >= bit_width`; на x86_64 процесор додатково маскує
лічильник зсуву до `N-1`, даючи `1 << 0 = 1` замість «усіх
одиниць». Без цього винесення вираз на гарячому шляху спричиняв би UB на
межі; з ним кожен виклик є коректно визначеним.

#### Алгебраїчні закони {#algebraic-laws}

Кожна операція має алгебраїчний контракт:

| Операція | Закон |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Ідемпотентність**: повторне застосування з тією самою маскою/індексом дає те саме, що й одноразове. |
| `toggle_bit` | **Самооберненість**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Оборотність**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` для будь-яких `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Неперетинне об'єднання**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`, коли `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Незалежність сусідніх полів**: залишає кожен біт поза `[o, o + w)` незмінним. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` для кожного `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (однобітова форма — це маскова форма, спеціалізована до одиничної маски). Те саме для `clear_bit` ↔ `clear_bits`. |

#### Контракти викликача (НЕ перевіряються під час виконання) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  для операцій *_bit
offset + width <= USIZE_BITS    для *_bits / extract / insert
width <= USIZE_BITS             для field_mask / extract / insert
```

Порушення цих умов непомітно дає значення LLVM-poison базового
зсуву; подальші обчислення залишаються визначеними, але зі сміттєвими даними.
Місця виклику кодогенерації бітових полів доводять ці інваріанти з
навколишніх анотацій `@bits(N)`, тож перевірки під час виконання були б
чистими накладними витратами.

#### Приклад — упакований відлік датчика {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16-бітний упакований відлік: 4-бітний канал | 12-бітне значення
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

#### Протоколи `BitfieldElement` і `Bitfield` {#bitfieldelement-and-bitfield-protocols}

Ці протоколи лежать в основі типів, згенерованих компілятором для `@bitfield` (див.
атрибут `@bitfield` нижче):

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

Компілятор автоматично виводить `Bitfield` для будь-якого типу, анотованого
`@bitfield`. Поля бітового поля мають одне абсолютне обмеження: їхню
адресу не можна брати (`&field` заборонено). Загальна кількість бітів має
вирівнюватися до межі байта (або використовуйте явне `@padding`).

#### Атрибут `@bitfield` і похідні типи {#bitfield-attribute-and-derived-types}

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

Допоміжні функції верифікації часу компіляції (використовуються під час зниження `@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Відомі обмеження {#open-defects}

Два обмеження мовного рівня зачіпають викликачів, які імпортують
константи або некваліфіковані варіанти між модулями:

| Область | Обмеження | Обхідний шлях |
|---|---|---|
| Вибіркове монтування `public const` | `mount X.{public_const}` не реєструє ім'я константи для кодогенерації та повідомляє про невизначену змінну. | Використовуйте доступ із кваліфікацією модуля (`mount X; X.CONST`). |
| Некваліфіковані варіанти у виразах повернення під AOT | AOT-компіляція може повідомляти `undefined variable: <VariantName>` для некваліфікованого варіанта у виразі повернення. | Кваліфікуйте варіант іменем його типу (наприклад, `Resolution.RsSeconds`). |

### MMIO — введення-виведення з відображенням у пам'ять {#mmio-memory-mapped-i-o}

```verum
// Режим описує, що дозволяє апаратура, а не те, як упорядковано
// доступ — кожен доступ MMIO є волатильним за побудовою.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, параметризований режимом замість його зберігання,
// і побудований з адреси під час компіляції.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// З core.intrinsics.lowlevel.mmio, реекспортовано тут.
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

Використовуйте `volatile_load_acquire`, коли пізніші операції з пам'яттю мають виконуватися після
читання регістра. Використовуйте `volatile_store_release`, коли раніші операції мають
передувати запису в регістр. `core.sys.mmio` також експортує `BarrierKind`
для викликів `barrier`. Поточна хостова реалізація `barrier`
має порожнє тіло.

### Переривання {#interrupts}

`core.sys.interrupt.InterruptCell<T>` зберігає одне значення. Синхронний callback, переданий до `try_with`, бере на себе володіння цим значенням і повертає `(replacement, result)`. Комірка встановлює заміну та повертає `Result.Ok(result)`. Результат може запозичувати значення, передане незалежно викликачем.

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

Рекурсивний виклик або інший викликач, який намагається оновити ту саму комірку, негайно отримує `Result.Err(InterruptCellError.Busy)`. Якщо callback розкручує стек (unwinds), охоронець звільняє комірку, а наступний доступ повертає `InterruptCellError.Poisoned`. Викликач з ексклюзивним доступом до комірки може використати `get_mut()`, щоб отримати `Result<&mut T, InterruptCellError>`. `InterruptCellError` реалізує `Display`, `Debug`, `PartialEq` та `Eq`.

`with_disabled` застосовує те саме оновлення всередині `CriticalSection`. Його охоронець зберігає та відновлює локальну маску переривань на цільових платформах, що реалізують апаратне маскування переривань. У хостовому процесі цією маскою керує операційна система, а блокування комірки серіалізує оновлення.

---

## Контроль дозволів {#permission-gating-12-p3-2}

Кожен інтринсик сирого системного виклику (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) зареєстрований із маркером
`IntrinsicHint.RequiresPermission`. Кодогенерація звертається до
маркера, щоб вставити перевірку
`__permission_check(scope, target) -> Result<(), PermissionDenied>`
перед тілом інтринсика, завдяки чому заборонені контексти
(ізольовані скрипти, підпрограми з урізаними повноваженнями) отримують
типізовану відмову замість мовчазного доступу до ресурсів ОС.

Наявність маркера забезпечується на рівні реєстру інтринсиків двома
фіксувальними перевірками:

- Кожен інтринсик категорії `Syscall` несе цю підказку; нові,
  додані без неї, гучно падають під час побудови реєстру.
- Інтринсики `Time`, `Platform` і `Logging`, які мають
  `IoEffect`, НЕ ПОВИННІ нести `RequiresPermission`. Їх обмеження
  змусило б кожен `print()` і `monotonic_nanos()` проходити через
  маршрутизатор дозволів без жодної користі для безпеки (немає
  керованих викликачем цільових ресурсів).

Вставка перевірки прав доступу на боці кодогенерації (із кешуванням за
`(scope, target)`) не активна на етапі зниження.

## Платформозалежні модулі {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Прямий системний виклик із шістьма аргументами (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Загальні обгортки системних викликів
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Процеси
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Синхронізація та час (канонічний API futex у core.sys.linux.thread)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// Драйвери введення-виведення (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Примітиви синхронізації (core.sys.linux.thread — на основі futex)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Завантажувач eBPF Linux чистою мовою Verum (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`) реалізує
завантаження програм eBPF Linux, операції CRUD над картами та прикріплення
безпосередньо чистою мовою Verum поверх сирих системних викликів `SYS_BPF`,
`SYS_PERF_EVENT_OPEN` та `SYS_IOCTL`, які відповідають UAPI `<linux/bpf.h>`
для x86_64 та aarch64 — без libc і без прошарків C/C++.

| Підмодуль | Типи | Функції |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// FFI libSystem.B.dylib та обгортка ентропії ОС
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Примітиви Mach VM
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Стандартні потоки Windows розв'язують `FileDesc.STDIN`, `FileDesc.STDOUT` і `FileDesc.STDERR` за допомогою `GetStdHandle`. Інші файлові дескриптори містять свої наявні дескриптори Win32. Синхронне читання та запис передають буфер байтів до `ReadFile` або `WriteFile` та повідомляють кількість байтів, яку повертає Windows. Читання, яке натрапляє на кінець файлу або розірваний канал (broken pipe), повертає нуль байтів.

`core.sys.windows.kernel32` імпортує `GetStdHandle`, `GetLastError`, `ReadFile` та `WriteFile` з `kernel32.dll` із системною конвенцією виклику. Він також оголошує API для файлів і віртуальної пам'яті, такі як `CreateFileW`, `VirtualAlloc` і `VirtualFree`. Нативні файлові API, як-от `NtCreateFile`, оголошено в `core.sys.windows.ntdll`. Драйвер портів завершення введення-виведення Windows доступний як `core.sys.windows.IocpDriver`.

Робота з мережею Winsock2 (`core.sys.windows.winsock2`, на базі `ws2_32.dll`) реекспортується з `core.sys.windows`. Тоді як помічники з'єднання, адресації та датаграм використовують сумісні з POSIX псевдоніми (`socket`, `connect`, `bind`, `listen`, `accept`, `accept4`, `send`, `recv`, `sendto`, `recvfrom`, `shutdown`, `getsockname`, `getpeername`), операції введення-виведення сокетів і їх закриття відкриті виключно під явними іменами `winsock_read`, `winsock_write` та `winsock_close` — `core.sys.windows` навмисно пропускає голі псевдоніми `read`, `write` і `close`, щоб уникнути затінення операцій із файлами/дескрипторами між модулями.

---

## Альтернативні середовища виконання {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Лінійний (bump) алокатор поверх статичного буфера викликача (без купи)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // 0 при OOM
alloc.reset();                   // скидання O(1) до зсуву 0

// Кільцевий буфер фіксованої ємності та дії при паніці без купи (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` або `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Синхронні заглушки async-to-sync для збірок bare-metal / завантажувачів:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — одноелементний синхронний буфер
// NoOpMutex<T> — однопотокове блокування-заглушка
```

---

## Перехресні посилання {#cross-references}

- **[mem](/uk/docs/stdlib/mem)** — `os_alloc` живить сегментний алокатор.
- **[io](/uk/docs/stdlib/io)** — файлові операції викликаються через `sys.file_ops`.
- **[net](/uk/docs/stdlib/net)** — TCP/UDP використовує `sys.net_ops` і рушій введення-виведення.
- **[async](/uk/docs/stdlib/async)** — виконавець використовує рушій введення-виведення для перевірки готовності.
- **[інтринсики → середовище виконання](/uk/docs/stdlib/intrinsics)** — низькорівневі інтринсики часу, TLS і системних викликів.
