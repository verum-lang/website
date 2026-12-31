---
sidebar_position: 3
title: sys
description: "Начальная загрузка ядра V-LLSI: прямые системные вызовы, движок ввода-вывода и платформенные абстракции."
status: partial
status_detail: "Привязки платформенных системных вызовов, мосты времени/процессов/памяти ОС и абстракции V-LLSI имеют частичное покрытие в интерпретаторе и нативном бэкенде для Linux, macOS и Windows; модули для embedded и без рантайма защищены условиями сборки и тестируются отдельно."
locale: "ru"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/ru/docs/stdlib/sys"
---

# `core.sys` — начальная загрузка ядра V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` — это самый низкоуровневый интерфейс ОС, используемый более
высокоуровневыми модулями, такими как `io`, `net`, `async` и `mem`.

**V-LLSI** = Verum Low-Level System Interface (низкоуровневый системный
интерфейс Verum). Границы его генерируемой AOT-среды выполнения:

- **Linux**: прямые инструкции `syscall` / `svc #0` через `syscall_raw`.
- **macOS**: стабильный ABI Apple через `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: бамп-аллокатор (bump allocator), без системных вызовов, заглушки для асинхронности.

Это требования к генерируемому коду, а не утверждение, что каждый текущий
AOT-путь уже соответствует им. Хост-интерпретатор может использовать libc
и системные библиотеки при соблюдении переносимости CLI и согласованности
семантики API. Подробнее см. [Статус AOT без libc и граница совместимости с хостом](/ru/docs/architecture/no-libc-architecture).

Большинство пользовательского кода никогда не импортирует `sys` напрямую.
Эта страница предназначена для авторов сред выполнения, разработчиков
драйверов и инженеров ядра.

### Выбор поверхности `core.sys` {#choosing-a-sys-surface}

| Задача | Предпочитайте | Примечания |
|---|---|---|
| Переносимый файловый, процессный, временной или сокетный ввод-вывод в приложениях | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | Высокоуровневые API поверх `core.sys` с переносимой эргономикой |
| Переносимые низкоуровневые дескрипторы, ошибки и обёрнутые операции ОС | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | Кроссплатформенные `FileDesc`, `OSError` / `OSErrorKind`, `IOVec` и абстракции мультиплексора |
| Платформенные системные вызовы, API Mach/Win32 или eBPF в Linux | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | Защищены `@cfg(target_os = "...")`; изучайте покрытие платформ ниже |
| Bare-metal, прошивки, регистры MMIO или цели без среды выполнения | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Исключены из стандартной хостовой сборки архива; включаются под профилями bare-metal/embedded |

## Быстрый старт {#quick-start}

Классифицируйте сырые коды ошибок целевой ОС в переносимые значения `OSErrorKind` и оборачивайте сырые файловые дескрипторы в `FileDesc`:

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

### Уровни колец {#ring-layering}

| Подмодуль | Кольцо | Роль |
|---|---|---|
| `core.sys` (зонтик, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Кольцо 1 (`platform`, связное)** | Системные вызовы ОС, ABI, TLS и граница оборудования (связно с `core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`). |
| `core.sys.interrupt` | **Кольцо 2 (`data`)** | Обёртки `InterruptCell<T>` и `CriticalSection`, построенные поверх `core.sync`. |
| `core.sys.signal` | **Кольцо 3 (`runtime`)** | АТД `Signal`, диспозиции, `SignalFlag`, `SignalRegistration` и диспетчеризация сигналов в асинхронных воркерах (`core.signal` строится непосредственно на этом модуле). |

| Область | Файлы |
|---|---|
| Общие типы и таксономия ошибок | `common.vr`, `error.vr` (`OSErrorKind`) |
| Целочисленные псевдонимы C-ABI FFI | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Сырые привязки системных вызовов | `core/intrinsics/runtime/os.vr` (каноническое расположение; `core/sys/raw.vr` больше не существует). |
| Обёрнутые операции | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (каждая монтирует сырые интринсики из `core.intrinsics.runtime.os.{...}`). |
| Нативное порождение процессов (fork-safe) | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| Абстракция ввода-вывода и наблюдение за ФС | `io_engine.vr`, `fs_watch.vr` |
| Инициализация | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Сигналы | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Управление оборудованием | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Блокировка диапазонов байтов файла | `locking/mod.vr` (аффинный RAII-дескриптор `LockHandle`) |
| Отказоустойчивое сохранение | `durability.vr` (`full_fsync`, `sync_directory`) |
| Альтернативные среды выполнения | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — загрузчик карт и программ eBPF на чистом Verum напрямую поверх `SYS_BPF`, `SYS_PERF_EVENT_OPEN` и `SYS_IOCTL`). Поддерживает как x86_64, так и aarch64 — архитектурно-зависимые номера системных вызовов находятся в `arch.vr` и реэкспортируются через `syscall.vr`; устаревшие системные вызовы только для x86_64 (`open`, `stat`, `mkdir`, …) защищены условием `@cfg(target_arch="x86_64")`, а переносимые варианты `*at` (`openat`, `newfstatat`, `mkdirat`, …) доступны на обеих архитектурах. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Поддержка платформ {#platform-coverage}

`core.sys` — это самый нижний слой библиотеки: тонкие обёртки над
операционной системой, разделённые по платформам. Доступный функционал
зависит от целевой платформы сборки, и различия между платформами
достаточно велики, чтобы учитывать их заранее.

Зонтичный модуль `core.sys` вместе со всеми платформенными модулями Linux
(`core.sys.linux.*`) и Windows (`core.sys.windows.*`) проходит допуск исходного
кода на соответствующих целевых триплетах (`@cfg(target_os = "linux")` и
`@cfg(target_os = "windows")`); поведение во время выполнения на целевых
хостах отслеживается отдельно по каждому модулю ниже.

:::caution{title="Покрытие зависит от конкретного модуля и целевой платформы"}

Таблица ниже суммирует зафиксированные аудиты модулей; она не является
свежей кроссплатформенной перепроверкой. Изучайте каждую строку вместе со
страницей соответствующего модуля и связанным аудитом. Успешное прохождение
набора тестов интерпретатора не доказывает поддержку нативного режима или
Windows. В частности:

* Привязки системных вызовов Windows (`core.sys.windows.*`) и обёртки каталогов
  и широких путей из `core.io.file` / `core.io.fs` проходят допуск исходного кода
  под `@cfg(target_os = "windows")`, но их поведение во время выполнения на
  хостах Windows остаётся непроверенным в CI. Подробнее см. [Файловый ввод-вывод](./io.md).
* Несколько интерфейсов `core.sys` доступны только через интерпретатор;
  путь опережающей компиляции (AOT) для программ, монтирующих подмодуль
  стандартной библиотеки, — это отдельный вопрос, на который данная
  страница ответа не даёт.

:::

## Общие типы {#common-types}

`OSError` предоставляет необработанные платформенные данные об ошибке через
открытые поля `code` и `message`. `OSError.from_code(code)` конструирует
ошибку из нативного кода; `OSError.new(code, message)` сохраняет
переданное диагностическое сообщение. Метод `kind()` возвращает категорию
`OSErrorKind` для целевой платформы компиляции. Этот тип категории
доступен из `core.sys.error` и `core.sys.common`.

Классификация использует константы errno Linux, errno macOS или WinError
Windows, включая ошибки Winsock в домене Windows. Одинаковые целые числа
в разных системах не обязаны означать одну и ту же ошибку. Методы
`would_block()` и `interrupted()` используют эту классификацию,
специфичную для целевой платформы. Нераспознанные коды, а также целевые
платформы без объявленной таблицы классификации дают `OSErrorKind.Unknown`;
исходный код `Int` и сообщение остаются доступными. Диагностический текст
не определяет категорию.

| Тип | Значение |
|------|---------|
| `OSError` | Нативные поля `code: Int` и `message: Text` с переносимой классификацией через `kind()`. |
| `FileDesc` | Обособленный тип, оборачивающий файловый дескриптор `Int`. |
| `IOVec` | Адрес байтового буфера и длина для векторного ввода-вывода. |
| `PageSize` | Псевдоним для `USize`. |
| `MemProt` | Права чтения, записи и исполнения. Используйте `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` или `READ_WRITE_EXEC` на `MemProt`. |
| `MapFlags` | Флаги разделения и размещения. `MapFlags.PRIVATE_ANON` создаёт приватное анонимное отображение. `MapFlags.SHARED` разделяет отображение с файловой поддержкой. |
| `SysMemoryOrdering` | Перечисление низкоуровневого упорядочения памяти в `core.sys.common`, реэкспортируемое как `core.sys.SysMemoryOrdering` (намеренно имеет префикс, чтобы не затенять `core.sync.atomic.MemoryOrdering`). |

### Переносимая таксономия ошибок ОС — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` классифицирует сырые коды ошибок целевой ОС (`errno` в Linux/macOS, Win32/Winsock `WinError` в Windows) в 15-вариантное перечисление `OSErrorKind` без смешивания числовых таблиц разных платформ:

| Вариант | Linux / macOS `errno` | Windows `WinError` / Winsock |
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
| `Unknown` | Любой другой код или необъявленная цель | Любой другой код |

### Целочисленные псевдонимы C-ABI — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

Каждый блок `extern` в `core/sys/{linux,darwin,windows}` использует новые кортежные типы C-ABI с фиксированной разрядностью из `core.sys.cabi` вместо естественного 64-битного `Int` в Verum, предотвращая несоответствие ABI на границах FFI:

| Тип Verum | Базовый тип | Тип C / POSIX | Типичное применение |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | Файловые дескрипторы, номера сигналов, `errno`, флаги |
| `CUInt` | `(UInt32)` | `unsigned int` | Беззнаковые счётчики и флаги |
| `CLong` | `(Int)` | `long` (POSIX 64-bit) | `time_t`, длинные целые шириной с нативный регистр |
| `CULong` | `(UInt)` | `unsigned long` (POSIX 64-bit) | `ino_t`, `nlink_t`, размеры |
| `CSize` | `(USize)` | `size_t` | Длины буферов, размеры аллокаций |
| `CSSize` | `(Int)` | `ssize_t` | Счётчики возврата `read`/`write`/`recv`/`send` (`-1` при ошибке) |
| `COff` | `(Int)` | `off_t` | Смещения `lseek` и `mmap` |
| `CMode` | `(UInt32)` | `mode_t` | Биты режима `open`/`chmod`/`mkdir` |
| `CPid` | `(Int32)` | `pid_t` | Идентификаторы процессов и потоков (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | Идентификаторы пользователей и групп |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | Длины адресов `bind`/`connect`/`accept`/`getsockopt` |
| `CFd` | `(Int32)` | POSIX fd (`int`) | Универсальный псевдоним сырого fd; сигнальные значения `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Константы {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // используйте core.sys.page_size() для получения размера страницы ОС во время выполнения
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## Кроссплатформенные вспомогательные функции для файлов и случайных чисел — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Платформонезависимые обёртки системных вызовов, которые выполняют
диспетчеризацию в `sys.linux` / `sys.darwin` / `sys.windows` под единой
сигнатурой. Именно к ним фактически обращаются модули стандартной
библиотеки на чистом Verum (`core.database.sqlite`, `core.security.aead`,
`core.io.file`).

```verum
// Файловый ввод-вывод — все операции позиционные, не изменяют смещение fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Метаданные файла
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Отказоустойчивость
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC на macOS, fsync на Linux (data_only_fsync вызывает fdatasync)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Рекомендательные блокировки диапазонов байтов файла (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Криптографическая случайность — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Все обёртки несут `IntrinsicHint.RequiresPermission`; контроль
полномочий обеспечивается контекстом вызывающей стороны и проверками
полномочий компилятора. Ошибки представляют собой **типизированный `OSError`**
с сырым кодом платформы и локализованным сообщением.

`random_bytes(buf)` заполняет `buf` из платформенного CSPRNG: прямыми
системными вызовами `getrandom(2)` с повтором при `EINTR` на Linux,
`core.sys.darwin.libsystem.safe_getentropy` блоками по 256 байт на macOS и
`BCryptGenRandom` на Windows. Функция
`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>`
диспетчеризуется через `@intrinsic("sys_getentropy", buf, len)` как в Уровне 0,
так и в AOT Уровня 1, проверяя `0 <= len <= 256` и ненулевой указатель `buf`
при `len > 0`. В AOT Уровня 1 `verum_sys_getentropy` обращается к источнику
энтропии ОС по целевому триплету — Darwin `getentropy` с `__error`, прямой
встроенный системный вызов Linux `SYS_GETRANDOM` в цикле с повтором при
`-EINTR`, Windows `ProcessPrng` и `-ENOSYS` на неподдерживаемых целях — без
запасного заполнения нулями и без libc за пределами документированных ABI ОС.

## Выравнивание по границам страниц {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## Память ОС {#os-memory}

Кроссплатформенное прямое выделение памяти ОС в `core.sys.common` (на базе `mmap` /
`VirtualAlloc`, в обход CBGR — ссылок с поколениями и полномочиями):

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

Эти функции обеспечивают работу сегментного аллокатора в `mem`. Платформенные
вызовы защиты памяти и подсказок (`mmap`, `munmap`, `mprotect`, `madvise` на
Linux/Darwin; `VirtualAlloc`, `VirtualFree`, `VirtualProtect` на Windows)
находятся в `core.sys.linux.mem`, `core.sys.darwin.libsystem` и
`core.sys.windows.kernel32`.

---

## Потоки и TLS {#threads-and-tls}

Кроссплатформенные вспомогательные функции для потоков и ЦП, экспортируемые из `core.sys`:

```verum
public fn get_thread_id() -> UInt64          // нативный TID ОС (core.sys.common)
public fn num_cpus() -> Int                  // число доступных ЦП (core.sys)
```

Создание потоков ОС и низкоуровневая синхронизация находятся в платформенных модулях:

| Платформенный модуль | Типы потоков и вспомогательные функции | Типы синхронизации |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (псевдоним `LinuxThread`), `ThreadFn`, `ThreadError`, `spawn` (реэкспортируется в `core.sys` как `spawn_thread`), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (псевдоним `DarwinThread`), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (псевдонимы без префикса `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` реэкспортируются из `core.sys.windows`) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (локальное хранилище потока) {#tls-thread-local-storage}

Платформенные модули начальной загрузки TLS (`core.sys.linux.tls`,
`core.sys.darwin.tls`, `core.sys.windows.tls`) управляют поточно-локальным
управляющим блоком (`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`) через
`init_main_thread_tls`, `create_thread_tls`, `cleanup_thread_tls`,
`get_current_tcb`, `get_tid_fast` и `check_stack_guard`, а также операциями
над поточно-локальными слотами контекста (`ctx_get`, `ctx_set`, `ctx_clear`,
`ctx_push`, `ctx_pop`). На Linux `core.sys.linux.tls` читает и записывает поля
TCB через низкоуровневые интринсики TLS среды выполнения (`tls_read_ptr`,
`tls_write_ptr`, `tls_read_i32`, `tls_write_i32`, `tls_read_usize`,
`tls_write_usize`).

---

## Система контекстов (хранилище V-LLSI) {#context-system-v-llsi-storage}

Динамическая система `using` / `provide` хранит свои привязки в поточно-локальных
слотах контекста TLS (`MAX_CONTEXT_SLOTS = 256`, `CONTEXT_STACK_DEPTH = 8`),
реализованных поверх интринсиков слотов и кадров VBC/AOT (`ctx_slot_get_pointer`,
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

Пользовательский код взаимодействует с этим механизмом через `provide` /
`using` — см. [Язык → система контекстов](/ru/docs/language/context-system).

### `core.sys.context_ops` — низкоуровневый интерфейс V-LLSI для TLS и DI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Тонкие обёртки в `core.sys.context_ops` располагаются на один уровень ниже
типизированного API `ctx_*`, описанного выше. Они принимают сырой слот с
ключом `Int` или `type_id` и передают его напрямую в нижележащий интринсик
интерпретатора или AOT. Используйте этот интерфейс только из кода реализации
среды выполнения; пользовательский код должен обращаться к типизированному
семейству `ctx_*`.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // потолок поточно-локальной арены V-LLSI

public fn tls_get(slot: Int) -> Int                    // чтение слота TLS
public fn tls_set(slot: Int, value: Int)               // запись слота TLS

public fn context_provide(type_id: Int, value: Int)    // поместить значение DI в стек
public fn context_get(type_id: Int) -> Int             // наиболее недавний provide для type_id
public fn context_end(type_id: Int)                    // снять наиболее недавний provide

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // снять верхний элемент (Уровень 1 вызывает колбэк)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // усечь стек до глубины depth
```

#### Контракт Уровня 0 и Уровня 1 {#tier-0-vs-tier-1-contract}

| Операция | Уровень 0 (интерпретатор) | Уровень 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | полный цикл через `state.context_stack` | полный цикл через поточно-локальный TCB |
| `context_provide` / `context_get` / `context_end` | полный цикл через `state.context_stack` | полный цикл через поточно-локальный TCB |
| `defer_register` / `defer_run_to` / `defer_depth` | поддерживает стек `(fn_id, arg)` — отслеживание глубины точное | поддерживает стек и диспетчеризацию колбэка очистки |
| `defer_execute` (вызов колбэка) | **не вызывается** — интерпретатор не может синтезировать косвенный вызов `fn(Int) -> Int` | вызывается через механизм кадра вызова |

На Уровне 0 интринсики TLS, контекста и отслеживания стека `defer` V-LLSI
маршрутизируются через стек контекстов интерпретатора; диспетчеризация колбэков
`defer_execute` выполняется нативно в AOT Уровня 1. Набор тестов соответствия
находится в `core-tests/sys/context_ops/`.

---

## Типы-значения — `sys.io_engine` {#value-types-sys-ioengine}

Типы-значения с типами-уточнениями, используемые приведённым ниже
протоколом движка ввода-вывода.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // всегда неотрицательное
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### Конструкторы и методы доступа `EngineDuration` {#engineduration-constructors-and-accessors}

| Конструктор | Возвращает |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` нс |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` нс |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` нс |
| `EngineDuration.ZERO` | `0` нс |
| `EngineDuration.MAX` | `UInt64.MAX` нс (≈ 584 года) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (ограничение в 1 год) |

| Метод доступа | Возвращает |
|---|---|
| `d.as_nanos()` | `d.0` (тождественно) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | ограничивает сверху значением `EngineDuration.MAX` |
| `d.saturating_sub(other)` | ограничивает снизу значением `EngineDuration.ZERO` |
| `d.to_timespec()` | проекция в POSIX `timespec` |

### Предикаты `Fd` {#fd-predicates}

| Метод | Семантика |
|---|---|
| `Fd.INVALID` | сигнальное значение `Fd(-1)` |
| `f.as_raw()` | метод доступа к `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (паника при недопустимом значении) |

### Стандартные дескрипторы {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## Движок ввода-вывода {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // реализация по умолчанию поверх `wait`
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

// Поля полезной нагрузки вариантов CompletionOp имеют область видимости `public(in core.sys)`.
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
    | Close { fd: Fd }              // Fd, а не ValidFd — может быть уже закрыт
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // собственный токен вызывающего, возвращаемый обратно
    result: Int32,                  // отрицательное = errno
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
type ErrnoCode is Int32 { > 0 };    // уточнение: errno никогда не <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Используйте `submit_one(op, user_data)` для передачи одной операции драйверу.
Для пакета операций `submit(ops)` заимствует изменяемый срез операций и их
тегов завершения. `OpBatch.submit_to` требует изменяемый пакет. Его метод
`as_slice()` предоставляет доступ только для чтения в целях инспекции.

Драйвер обрабатывает пакет по порядку. Успешное количество определяет
принятый префикс. Если первая операция завершается ошибкой, драйвер
возвращает ошибку. Поддерживайте время жизни каждого принятого буфера до
тех пор, пока операция не завершится или не будет подтверждена её отмена.
Сохраняйте исключительный доступ к записываемым буферам на протяжении всего
этого интервала. Одно лишь изменяемое заимствование при отправке не
обеспечивает время жизни незавершённой операции.

`op_timeout(ts)` принимает двухполевой `TimeSpec` по значению.

В Darwin две пустые операции (no-op) могут нести один и тот же 64-битный
тег. Каждая порождает отдельное завершение с нулевым числом байтов, а
`user_data()` возвращает исходный тег. Одно и то же ожидание может собрать
немедленный результат и событие таймера ядра. Обобщённые завершения чтения
и записи в Darwin по-прежнему используют уведомления о готовности. Когда
требуются фактически переданные байты, используйте API чтения и записи
дескрипторов.

`create_io_engine` принимает глубину очереди и возвращает `some E: IOEngine`.

Выбор по платформам:

- **Linux**: `IoUringDriver` (резервный вариант: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` и `op_write(fd, buffer, offset)` сохраняют
знаковое смещение в байтах. Передайте `-1`, чтобы продолжить от текущей
позиции в файле, `0` — чтобы начать с начала, или положительное смещение
для позиционного ввода-вывода. Оба конструктора отклоняют смещения меньше `-1`.

В macOS `KqueueDriver.add_read_oneshot(fd, token)` регистрирует одно
уведомление о готовности. `add_timer(id, milliseconds, token, oneshot)`
регистрирует таймер. `poll(0)` возвращает управление немедленно,
положительный таймаут измеряется в миллисекундах, а отрицательный таймаут
ожидает бесконечно. Читайте `get_event(i)` для индексов меньше возвращённого
количества. Завершение несёт исходный 64-битный токен. `close()` освобождает
дескриптор, а удаление (drop) живого драйвера также закрывает его. Готовый
к чтению дескриптор по-прежнему требует операции чтения для передачи байтов.

`create_io_engine` преобразует сбои инициализации бэкенда в `EngineIoError`.
Используйте `EngineIoError.from_os(error)` для `OSError` или
`EngineIoError.from_os_code(code)` для нативного кода `Int` целевой
платформы компиляции. Ни одно из этих преобразований не сужает код до `Int32`.

Известные категории остаются структурированными; ошибки без переносимой
категории сохраняют свой код ОС и диагностическое сообщение в `Other`.
Linux пробует `epoll`, если инициализация `io_uring` завершается ошибкой,
и возвращает ошибку `epoll`, если этот резервный вариант тоже не сработал.
Фабрика не сохраняет обе ошибки.

Эти преобразователи интерпретируют коды errno или WinError, а не значения
NTSTATUS. Путь завершения Windows IOCP всё ещё нуждается в корректной
трансляции NTSTATUS и полноразрядных счётчиках переданных байтов;
поддержка переносимой классификации ошибок не означает доказанной
корректности этого бэкенда завершения.

---

## Наблюдатель за файловой системой — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Нативный событийно-управляемый мониторинг файловой системы поверх
механизма ядра соответствующей платформы:

| Платформа | Бэкенд |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (прямые системные вызовы `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (перекрывающийся ввод-вывод + `WaitForMultipleObjects`) |

Субмиллисекундная задержка, управляемая ядром; без накладных расходов на опрос.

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
    /// Открыть новый наблюдатель. `Err`, если нативный бэкенд
    /// недоступен или не может быть инициализирован.
    public fn new() -> Result<FsWatcher, Text>;

    /// Добавить путь в набор наблюдения. Один и тот же путь можно добавить
    /// несколько раз; события срабатывают по одному разу на регистрацию.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Удалить ранее добавленное наблюдение. Удаление пути, который
    /// никогда не добавлялся, возвращает `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Ожидать следующих событий. ПУСТОЙ СПИСОК означает истечение
    /// таймаута, а не ошибку. Таймаут в миллисекундах; `-1` блокирует
    /// выполнение навсегда.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Методов `.watch()`, `.recv()` и `.recv_with_timeout()` здесь нет — набор
наблюдения управляется через `add`/`remove`, а события извлекаются через
`wait`, который возвращает СПИСОК, поскольку одно пробуждение ядра может
нести несколько событий. Ограниченное ожидание — `wait(ms)`; блокирующее —
`wait(-1)`.

:::caution{title="Ограничение интерпретатора Уровня 0"}
`FsWatcher.new()` завершается паникой под интерпретатором ещё до какой-либо
активности в файловой системе:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Типы работают корректно — `FsEventKind` и `FsEvent` конструируются,
сопоставляются и проходят полный цикл — как и остальной слой `sys` вокруг
них, из-за чего этот сбой легко не заметить: чтение и запись файлов через
`io.file` работают в той же самой программе. Сигнатура выше соответствует
тому, что объявлено в `core/` и против чего компилируется сборка AOT;
живое выполнение `FsWatcher.new()` в интерпретаторе не поддерживается.
:::

---

## Блокировки диапазонов байтов файла — `sys.locking` {#byte-range-file-locks-sys-locking}

Высокоуровневая типизированная обёртка вокруг платформенных примитивов
`fcntl` (`F_OFD_SETLK` на Linux, `F_SETLK` на Darwin) и `LockFileEx`
(Windows) в `sys.common`. Пользовательский интерфейс выражает жизненный
цикл через аффинный `LockHandle`, который поглощает своего получателя в
`unlock`, предотвращая утечки блокировок на нижележащем файловом дескрипторе.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = «от start до EOF»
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

5-состояний протокол блокировки SQLite (SHARED / RESERVED / PENDING /
EXCLUSIVE) построен поверх этих примитивов в
`core.database.sqlite.native.l0_vfs.locking`. Рекомендательные на POSIX;
обязательные на Windows; NFS не поддерживается (`try_lock` возвращает
`LockError.IoFailure` на неподдерживаемых файловых системах).

---

## Отказоустойчивое сохранение данных — `sys.durability` {#crash-safe-persistence-sys-durability}

Именованный по намерению реэкспорт примитивов надёжного хранения из
`sys.common`. Вызывающие стороны предпочитают `mount core.sys.durability.{full_fsync,
sync_directory}` вместо обращения к общему пространству имён `common`,
чтобы намерение было очевидно прямо в месте импорта.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Платформенные бэкенды:

| Платформа | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | прямой системный вызов `fsync(fd)` | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (сбрасывает кэш записи диска, строже обычного `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | пустая операция (NTFS журналирует обновления каталогов синхронно) |

Используется в [`core.database`](/ru/docs/stdlib/database) между сбросом
кадров WAL и контрольной точкой, а также в [`core.io`](/ru/docs/stdlib/io)
для атомарного сохранения с записью и переименованием.

---

## Инициализация {#initialization}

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

// `SysInitPanicInfo` передаёт местоположение в виде трёх обычных
// полей вместо `SourceLocation`. Идентификатор потока отсутствует.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` не принимает параметров и последовательно инициализирует TLS,
систему контекстов, аллокатор CBGR и обработчик паники (`verum_shutdown()`
выполняет их остановку в обратном порядке). Варианты ошибки называют
подсистему, запуск которой не удался, каждый с полем `reason`. Функция
`panic_impl` никогда не возвращает управление.

Небезопасная функция `core.sys.init.set_panic_handler` принимает один
колбэк. Колбэк получает `&SysInitPanicInfo`, возвращает `()` и никогда не
должен паниковать. Компилятор проверяет, что колбэк выполняется
синхронно и что удаление (drop) каждого захваченного значения может
завершиться без приостановки.

Обёртка, принимающая произвольную `fn(&SysInitPanicInfo)`, теряет гарантию
относительно захваченных значений. Передача такого параметра в
`set_panic_handler` завершится ошибкой даже внутри блока `unsafe`.
Передавайте именованную синхронную функцию напрямую или регистрируйте
замыкание там, где компилятор может проверить его захваты.

---

## Операции со временем — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` — это слой уровня системных вызовов, поверх которого
построен [`core.time`](/ru/docs/stdlib/time). Два типа-записи и компактный
набор свободных функций маршрутизируются в три сырые функции с
аннотацией `@intrinsic` (`__time_monotonic_nanos_raw`,
`__time_sleep_nanos_raw`, `__time_now_ms_raw`), среда выполнения которых
реализована в `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`
(интерпретатор / Уровень 0) и `crates/verum_codegen/src/llvm/platform_ir.rs`
(AOT / Уровень 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Метод | Возвращает | Семантика |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Чтение монотонных часов — неотрицательное, неубывающее значение при последовательных вызовах. POSIX `clock_gettime(CLOCK_MONOTONIC)` / эквивалент. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, выраженное как `Duration`. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Конструктор | Возвращает |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` нс |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` нс |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` нс |
| `SysTimeOpsDuration.zero()` | `0` нс |

| Метод доступа | Возвращает |
|---|---|
| `d.as_nanos()` | `d.nanos` (тождественно) |
| `d.as_micros()` | `d.nanos / 1_000` (целочисленное усечение к нулю) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

Цепочка методов доступа образует уточнение: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Свободные функции {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // пауза на d.nanos
public fn sleep_ms(ms: Int)              // пауза на ms миллисекунд
public fn sleep_secs(s: Int)             // пауза на s секунд
public fn wall_clock_ms() -> Int         // миллисекунды с начала эпохи Unix (настенные часы)
```

### Соответствие и известные ограничения {#conformance-open-defects}

Покрытие по модулям см. в [таблице статусов модулей ниже](#module-status).
Как арифметический API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`), так и
API часов (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) проходят
проверку как в интерпретаторе, так и в AOT.

---

## Файловые операции — `sys.file_ops` {#file-operations-sys-fileops}

Тонкая прослойка на стороне Verum поверх канонических файловых системных
вызовов POSIX. Новый тип `OpenMode` упаковывает канонические битовые
шаблоны флагов `O_*`, чтобы вызывающим не приходилось импортировать
платформенные константы напрямую.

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
public fn write_file(path: Text, content: Text) -> Bool  // true при успехе
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false при отсутствии
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // сигнальное значение -1
```

Контракт ошибок на этом уровне намеренно допускает потерю деталей —
вызывающий получает `Maybe` или `Bool` и при необходимости структурированной
передачи ошибок должен отдельно проверить `errno`. Высокоуровневая форма,
направляющая ошибки через `Result<T, OSError>`, находится в `core.io.fs`.

---

## Операции с процессами — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" когда stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` и `arg_count()` предоставляют те же данные вызова, что и
`core.base.env`. Используйте `core.base.env.arg(i)` для необязательного
индексированного доступа. Используйте `arg_unchecked(i)`, когда вызывающая
сторона установила `0 <= i < arg_count()`. Индекс вне диапазона
останавливает выполнение.

Низкоуровневая точка входа `init_process_args(argc, argv)` в
`core.sys.common` и её перенаправляющий API в `core.base.env` небезопасны.
Она принимает таблицу аргументов `*const *const Byte`, принадлежащую ОС,
а не управляемую ссылку. Вызывающий должен инициализировать её один раз до
запуска других потоков и сохранять таблицу и её строки с завершающим нулём
живыми в течение всего времени жизни процесса. Сырые геттеры аргументов и
окружения сохраняют этот контракт владения; они не продлевают время жизни
локального буфера. На macOS функция
`core.sys.darwin.libsystem.process_environment()` читает таблицу окружения
процесса; вызывающие должны синхронизировать доступ с изменениями этого
окружения.

---

## Нативное порождение процессов (fork-safe) — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

Реализация `pipe` + `fork` + `dup2`/`dup3` + `execve` на прямых системных
вызовах для Linux и macOS (без libc и без C-прослоек), обеспечивающая работу
`core.io.process` и `core.shell`. Для сохранения строгой async-signal-безопасности
после `fork()` родительский процесс заранее формирует непрерывный блок байтов
`argv` с завершающими NUL-байтами и таблицу указателей до вызова `fork`; дочерний
процесс не выделяет память, не захватывает блокировки и не обращается к TLS
среды выполнения, завершаясь напрямую через `_exit(127)` / `exit_group(127)` при
сбое `dup` или `execve`.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // -1, если канал не подключён
    public stdout_fd: Int,   // -1, если канал не подключён
    public stderr_fd: Int,   // -1, если канал не подключён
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

`native_fd_write_all` и `native_fd_read_chunk` работают со стековыми буферами
размером 4096 байт и внутренне повторяют вызовы при `EINTR`. В Windows все четыре
функции возвращают `Result.Err(...)`, направляя вызывающих к `core.io.process`.

---

## Примитивы сигналов — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal` (Кольцо 3) владеет кроссплатформенным АТД `Signal` (18
вариантов POSIX с чистыми методами `to_raw`, `from_raw`, `name` и `is_catchable`), управлением
сырыми диспозициями (`ignore_signal`, `reset_signal`, `raise_signal`), атомарным
`SignalFlag`, автоматическими обработчиками уровня процесса без захватов
(`on_signal`), ограниченными областью видимости регистрациями с захватами
(`affine SignalRegistration`) и 6-вариантной таксономией `SignalError`.
Платформенные наблюдатели ядра находятся в `core.sys.linux.signal_watch.SignalWatch`
и `core.sys.darwin.signal_watch.SignalWatch`.

Полную таблицу номеров сигналов, трёхуровневую архитектуру
(`core.sys.signal` → `core.signal` → `core.shell.signal`) и примеры
асинхронного использования смотрите в [`core.signal`](/ru/docs/stdlib/signal).

---

## Низкоуровневый TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Типы сокетов резервного варианта только для FFI. Богатый пользовательский
API находится в [`core.net.tcp` / `core.net.udp`](/ru/docs/stdlib/net) —
представленные здесь `RawTcpStream`, `RawTcpListener`, `RawUdpSocket`
являются сырыми формами, к которым пользовательский код НЕ должен
обращаться без явного обхода асинхронной границы `IoEngine` (например, в
низкоуровневых тестовых стендах).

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

Префикс `Raw*` обязателен — до переименования голые имена
`TcpStream` / `TcpListener` / `UdpSocket` незаметно затеняли богатый API
`core.net.*` и ломали поиск метода `addr.port()`.

---

## Статус модулей {#module-status}

Каждый модуль `core.sys.*` имеет явный статус соответствия, чтобы вы
видели, какие части интерфейса покрыты тестами соответствия, а какие остаются
частичными. Статус представляет собой таблицу истинности по API-интерфейсу модуля,
проверяемому набором `core-tests/sys/<module>/` как под `verum test --interp`
(интерпретатор VBC Уровня 0), так и под `verum test --aot` (LLVM AOT Уровня 1).

| Статус | Значение |
|---|---|
| **complete** | Всё, чего требует **stable**, плюс планка покрытия, которую реестр соответствия задаёт для высшей оценки: алгебраические законы закреплены тестами свойств, проверена интеграция между модулями стандартной библиотеки, а результаты аудита модуля применены или маршрутизированы. Модуль **stable** переходит в **complete**, когда эти требования выполнены — эти два статуса не являются синонимами. |
| **stable** | Каждый открытый метод проверен тестами соответствия. Алгебраические законы закреплены исчерпывающими тестами свойств или тестами на большой области определения. Интеграция между модулями стандартной библиотеки подтверждена. Интерпретатор и AOT согласуются на каждом тесте. Безопасно полагаться в продакшене. |
| **partial** | Подмножество открытого API проверено тестами соответствия. Остальная часть проверяется в `regression_test.vr` с помощью тестов `@ignore` (или тестов-обходов), фиксирующих конкретные дефекты, блокирующие покрытие. Непроигнорированная поверхность API безопасна; всё остальное документируется по каждому модулю в разделе «Открытые дефекты». |
| **regression-only** | Модуль заблокирован вышестоящими дефектами стандартной библиотеки или уровня языка. Тесты открытого API остаются отключёнными; только регрессионные тесты с `@ignore` фиксируют формы дефектов. Не используйте в продакшене. |
| **undocumented** | Документация в этом справочнике авторитетна, при этом модуль не проведён через набор соответствия `core-tests/`. Текущая страница представляет собой снимок исходного кода по мере возможности; она может расходиться с поведением во время выполнения. |
| **unverified** | Набор соответствия не запускался для этого модуля, поэтому ничто в его строке не является измерением. Отличие от **undocumented**: модуль ВКЛЮЧЁН в `core-tests/`, но с момента проверки активности, начавшей требовать результат, ни одного результата зафиксировано не было. |

| Модуль | Статус | Набор соответствия |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — покрыта поверхность уровня типов: `PAGE_SIZE`, вспомогательные функции выравнивания страниц, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` и семейства констант `ACCESS_*` / `SEEK_*` / `F_*LCK`, а также ограничения слотов контекста. |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — 15-вариантная переносимая таксономия `OSErrorKind` покрыта напрямую в интерпретаторе; классификация кодов по целевой платформе (`native_error_kind`, `native_error_message`) транзитивно проверяется через `core-tests/sys/common`. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — модульные, основанные на свойствах и регрессионные наборы покрывают каждый псевдоним C ABI (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`), проходящий полный цикл через кортежное конструирование нового типа, а также сигнальные значения `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — модульный, основанный на свойствах, интеграционный и регрессионный наборы покрывают операции над отдельным битом, маской, маской поля и циклы извлечения-вставки, включая межмодульные вызовы свободных функций. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — варианты `BarrierKind` и их диспетчеризация, `compiler_barrier`/`dmb`, законы битовых полей `MemoryFlags` и `MemoryRegion.end`/`.contains` проходят под `--interp`. Константы `MemoryFlags` и пути с отображением оборудования `MmioRegister<T, MODE>` / `VerifiedRegister` остаются частичными. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` поддерживает неблокирующие обновления состояния, исключительные заимствования и обнаружение неудачного обновления. Хостовая `CriticalSection` оставляет маску аппаратных прерываний под управлением ОС. [Набор соответствия для прерываний](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — и арифметический API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`), и API часов (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) проходят под `--interp` и `--aot`. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — покрыты битовые шаблоны `OpenMode` (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), канонические привязки `core.intrinsics.runtime.os.{__file_*_raw}` и сигнальные значения ошибок для отсутствующего пути; интеграция чтения/записи во временный каталог остаётся частичной. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — покрыты канонические имена `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, избегающие затенения `core.net.*`), цикл передачи дескриптора fd и возврат `None` из `connect` на немаршрутизируемых портах. Полноценный обмен через живые сокеты остаётся отложенным до появления пары тестовых стендов. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — покрыты эквивалентность `ProcessExitStatus.success ↔ code==0`, короткое замыкание при недействительном fd у `SysChild` и согласованность `args`/`arg_count`; живая интеграция `spawn`/`run` остаётся частичной. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — модульный, основанный на свойствах, интеграционный и регрессионный наборы. Конструирование записи `SpawnResult` и тождественность проекции каждого поля по 8 конфигурациям захвата (тройки `2^3 Bool`); непересекаемость сигнального значения `-1` fd с действительными fd; трихотомия pid `fork(2)` через пользовательский АТД `ForkOutcome`; итерация по флоту `SpawnResult × List<SpawnResult>`, воронка ошибок `Result<SpawnResult, Text>`, диспетчеризация по 4 вариантам `CaptureMode` и подъём в `Maybe<SpawnResult>`. Поверхность живых системных вызовов (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) и путь Windows отложены. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, сохранение значений `tls_set`/`tls_get` после возврата из обёрток, тройка DI `context_provide`/`context_get`/`context_end` и отслеживание `defer_depth` проходят под `--interp`; вызов колбэка `defer_execute` поддерживается только в AOT Уровня 1. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — интерпретатор macOS доставляет реальные сигналы в колбэки процесса и ограниченные областью видимости регистрации. Нативный исполняемый файл macOS также поддерживает игнорируемые реакции и реакции по умолчанию. [Обработка сигналов](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — закреплены 5 вариантов `FsEventKind` (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`), реализация `Clone` и полный цикл записи `FsEvent`. Интеграционный набор добавляет исчерпывающую диспетчеризацию по 5 вариантам, предикат `is_content_mutation` (`Created`/`Modified`/`Deleted` против `Renamed`/`AttribChanged`), свёртку `events.iter().filter(content_mutation).count()` над `List<FsEvent>` и тождественность сопоставления с образцом вариантов. `FsWatcher.new()` / `add` / `remove` / `wait` НЕ покрыты, и причина не в отсутствии фикстуры: `FsWatcher.new()` паникует в интерпретаторе из-за неразрешённой межмодульной заглушки ещё до обращения к файловой системе. См. блок предупреждения выше. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — сквозными тестами закреплены кольцевая алгебра `EngineDuration` (масштабирование `from`/`as`, сложение/вычитание с насыщением, законы тождества), разбиение `Fd` (`valid ↔ raw >= 0`), `Fd.INVALID = -1` и запись `TimeSpec`. Интеграционный набор добавляет ограничение `saturating_add` на `MAX`, полный цикл `EngineDuration ↔ TimeSpec` для составных субсекундных значений, воронку `Fd × Maybe open(2)`, шаблон вычисления максимума `EngineDuration` через `fold` по `List` и подъём `TimeSpec` через сопоставление с образцом `Maybe`. Полный цикл протокола `IOEngine`, 16 вариантов `CompletionOp`, валидация уточнений `Port`/`BoundPort` и `RawSocketAddr` V4/V6 отложены. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — закреплены 6 вариантов `InitError` (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`), законы `Eq` (рефлексивность / симметричность / учёт полезной нагрузки) и содержимое `.message`. `verum_init` / `verum_shutdown` / `panic_impl` отложены (время начальной загрузки и завершения работы; вне области внутрипроцессных тестов). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — именованные по намерению реэкспорты (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) разрешаются через цепочку `public mount core.sys.common.X`. Воронка ошибок (`Result<(), OSError>` на недействительном fd) закреплена для `full_fsync` + `data_only_fsync` с перебором недействительных fd. Полный цикл успешного пути и байтовые срезы CBGR для `pread`/`pwrite`/`sync_directory` отложены. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — покрыты контракты данных `FileLockKind`, `LockRegion` и `LockError`. Законы областей включают рефлексивность, симметричность, непересекаемость, смежность, однобайтовое перекрытие и сигнальное значение `-1` для EOF. Живые циклы `try_lock`/`unlock` требуют фикстуру fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — канонические значения BSD errno (`EAGAIN=35`, `EWOULDBLOCK` как псевдоним, универсальный `ENOENT=2`), предикаты-классификаторы с непересекаемостью и тотальные проверки над `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — константы POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), алгебра степеней двойки `PROT_*`, разбиение `SEEK`, флаги Darwin (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`) и `safe_getentropy` через `@intrinsic("sys_getentropy", buf, len)`. Остальные живые обёртки FFI реализованы частично. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), 3-битные степени двойки `VM_PROT_*` (`DEFAULT=READ\|WRITE=3`, `ALL=7`) и проверки разрядности `KernReturn(Int32)`. Живой FFI Mach отложен. |
| **`darwin/thread`** | **partial** | В нативной macOS `DarwinThread.spawn` запускает синхронный колбэк в новом `pthread` с собственным TLS. Вызывающий должен сохранять непрозрачный аргумент действительным, пока рабочий поток его использует. `join()` возвращает результат рабочего потока, а повторный `join` возвращает `DarwinThreadError.AlreadyJoined`. Колбэк с захватами возвращает `DarwinThreadError.CapturedCallback` до создания потока. Интерпретатор сообщает, что изолированное выполнение `pthread` не поддерживается. [Набор соответствия](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — константы `CLOCK_*_ID` (`MONOTONIC=6`, отличается от `1` в Linux), попарная различимость и границы диапазона ядра. Живые считыватели часов отложены. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — каждый `pthread` владеет управляющим блоком, перед которым расположена одна защищённая нативная страница. `guard_page_size()` возвращает размер страницы, сообщаемый `libSystem`. Создание и поиск возвращают сырые указатели, действительные в вызывающем потоке до очистки или завершения потока. `get_tid_fast()` читает кэшированный идентификатор потока ядра из этого отображения. До инициализации и после очистки он возвращает `None`. Нули в слотах контекста обозначают пустые привязки. Набор соответствия покрывает размер страницы, ограничения слотов и глубины, а также восемь вариантов `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — варианты `DarwinIoDriverError` и `DarwinIoOpKind`, `from_errno`, `is_retryable`, а также `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. Готовность проверяется с помощью реального канала (pipe), одноразовых таймеров и отклонённой регистрации. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — эквивалентность путей зонтичного реэкспорта для `libsystem`, `mach`, `errno`, `tls`, `io`, `thread` и `time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (отличается от `35` в Darwin), `EWOULDBLOCK≡EAGAIN`, различимость последовательности младших кодов POSIX `1..=30` и непересекаемость предикатов. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), специфичные для Linux `MAP_*` (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`) и попарная различимость. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — идентификаторы часов Linux (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) и попарная различимость. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — константы вспомогательного вектора `AT_*` (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) и последовательные идентификаторы UID/EUID/GID/EGID. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — флаги `CLONE_*` (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17` и попарная непересекаемость степеней двойки. Живой `clone(2)` отложен. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — операции `arch_prctl` (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC` и `MAX_CONTEXT_SLOTS=256`. Живой TCB отложен. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — константы и битовые флаги `io_uring` `SETUP` / `ENTER` / `REGISTER`. Живое кольцо `io_uring` отложено. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — архитектурно-инвариантные константы ABI (`TIOCGWINSZ`, операции `fcntl`, `FD_CLOEXEC`, `O_NONBLOCK`, флаги ожидания, операции `futex`). Номера `SYS_*` и сырой `syscall6` отложены. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — номера `SYS_*` для aarch64 (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, последовательный блок чтения/записи, `SYS_FSYNC+1=SYS_FDATASYNC`). Значения для x86_64 защищены условием. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — непересекаемость `PROT_*`/`MAP_*`, `MAP_ANON≡MAP_ANONYMOUS`, классификация `errno`, различимость `CLOCK_*` и проверки кроссплатформенных расхождений. Валидация AOT требует целевой платформы Linux (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — 8-вариантный АТД `BpfError` (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), `Display`, законы `Eq`, воронки агрегации и диспетчеризация классов ошибок с учётом errno. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — загрузчик карт поверх `SYS_BPF` на чистом Verum; покрыты инъективность дискриминантов `MapType` и сетевые теги, границы `MapConfig`, поля дескриптора и формы буферов результата/значения. Живой CRUD через системный вызов `bpf(2)` требует хоста Linux с правами BPF. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — загрузчик и привязыватель программ поверх `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` на чистом Verum (UAPI `<linux/bpf.h>` для x86_64 и aarch64, без libc и без C-прослоек); покрыты дискриминанты `ProgramType` и `AttachType`, полные циклы байткода и дескриптора, отдельные дескрипторы fd ссылки/программы, поля лицензии и формы результатов верификатора/ошибок. Живая загрузка и присоединение требуют хоста Linux. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — покрыты контракты данных зонтичного реэкспорта и сборка программ, карт и ссылок XDP/TC/socket-filter/tracepoint/kprobe/cgroup на чистом Verum. Живые `load_program`, присоединение и операции с картами требуют хоста Linux. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — константы `NTSTATUS`, охватывающие все четыре домена серьёзности, диспетчеризация по битам серьёзности (`is_success` / `is_information` / `is_warning` / `is_error`), методы доступа к битовым полям (`code` / `facility` / `status_code`), `to_win32_error`, `name()` и классификаторы повтора/не-найдено/доступа-запрещено. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — константы Win32 (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, стандартные дескрипторы, `TLS_OUT_OF_INDEXES`) и непересекаемость битовых масок. Привязки FFI (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) отложены до исполнителя Windows. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — новый тип `Handle`, флаги атрибутов объекта `OBJ_*`, стандартные константы масок доступа и `FILE_*`, а также коды диспозиции `NtCreateFile`. Привязки FFI `Nt*` отложены до исполнителя Windows. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, константы стека и сторожевой страницы, а также 8-вариантный АТД `WindowsTlsError` с `Display`. Выделение TCB и `TlsAlloc` отложены до исполнителя Windows. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — константы масштаба времени, `WINDOWS_EPOCH_OFFSET`, а также арифметика и преобразования `WindowsDuration`. `WindowsInstant` (`QueryPerformanceCounter`), `sleep` и `system_time` отложены до исполнителя Windows. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, константы состояния `Once` и 11-вариантный АТД `WindowsThreadError` с `message()`. Живые потоки и примитивы синхронизации отложены до исполнителя Windows. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — константы сокетов Windows (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) и раскладки `WindowsSockaddrIn` / `WindowsSockaddrIn6`. Привязки FFI `ws2_32.dll` отложены до исполнителя Windows. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, константы таймаутов и полные циклы `WindowsIoToken`. `IocpDriver` и асинхронные операции ввода-вывода отложены до исполнителя Windows. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Зонтичная достижимость и сохранение значений по подмодулям Windows — каждый документированный реэкспорт (`NtStatus` + `STATUS_*` / константы `Handle` `kernel32` + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / константы TLS / лестница масштабов времени / каталог расхождений winsock с POSIX) разрешается во время компиляции и выдаёт ожидаемое значение во время выполнения. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — модульный, основанный на свойствах, интеграционный и регрессионный наборы. Арифметика указателя `BumpAllocator` (округление выравнивания, последовательные выделения, сигнальное значение OOM возвращает 0, семантика сброса) + инвариант `used() + remaining() == capacity()` + монотонное убывание `remaining` + контракт выравнивания относительно базы буфера + фиксация класса дефектов, при котором OOM НЕ сдвигает смещение. Инварианты пустого/полного/длины `RingBuffer` для положительной и нулевой ёмкостей. Исчерпывающая диспетчеризация по 3 вариантам `PanicAction`. Интеграция: воронка OOM `Maybe<Int>` + шаблон таблицы структур загрузчика + сосуществование двух независимых аллокаторов + сбор указателей в возрастающем порядке в `List<Int>`. Энергонезависимый MMIO push/pop и пути, защищённые `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / обработчик `Custom`), покрываются набором соответствия встраиваемого уровня языка. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — модульный, основанный на свойствах, интеграционный и регрессионный наборы. Тождественность `block_on` на границах `Int`/`Text`/`Bool`/`Int.max`/`Int.min`; тождественность линейного выполнения `spawn_sync` на 3 формах функций; двухсостоятельный жизненный цикл `SyncChannel<T>` (`Empty → Full(T) → Empty`) + отправка в `Full` сохраняет существующее значение (фиксация класса дефектов) + приём из `Empty` возвращает `None` + чередование за N циклов возвращает в `Empty`; проверка сохранения полезной нагрузки `NoOpMutex<T>` по области `Int` + блокировка/разблокировка сохраняет значение. Интеграция: конвейер производитель/потребитель `SyncChannel`, вычерпывающий `List<Int>` в аккумулятор и собирающий полученные элементы обратно в `List`, а также шаблон повторной передачи из 8 циклов; пользовательская запись полезной нагрузки `NoOpMutex<IntPair>`. Проверка режима сборки `@cfg(runtime="none")` и отклонение `select`/каналов во время компиляции отслеживаются отдельно. |
| `mod.vr` (зонтик)  | **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — эквивалентность путей зонтичных реэкспортов и инварианты констант для `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS` и реэкспортированных типов (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`). Платформенно-условные реэкспорты (`linux`/`darwin`/`windows`) и монтирование `@cfg(runtime=*)` требуют валидации на целевых платформах. |

---

## Битовые поля и MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — примитивы работы с битами {#core-sys-bitfield-bit-manipulation-primitives}

> **Статус: partial**.
>
> Восемь свободных функций плюс `field_mask` и `USIZE_BITS` определены в
> `core/sys/bitfield.vr` и реэкспортируются через `core/sys/mod.vr` (`bitfield.{...}`).
> Реализация имеет пометки `pure`, `@inline(always)` и не содержит ветвлений,
> кроме задокументированных границ `width == 0` и `width >= USIZE_BITS` — при
> мономорфизации каждый вызов опускается в одну-две инструкции ЦП и сворачивается
> на этапе компиляции для константных аргументов.
>
> Под `--interp` модульный, основанный на свойствах, интеграционный и
> регрессионный наборы покрывают межмодульные вызовы свободных функций и циклы
> операций над битовыми полями. В строгой AOT-компиляции реэкспорты битовых
> полей через зонтичный модуль `core.sys` (например, `mount core.sys.{extract_bits}`)
> и побитовое НЕ (`!mask`) для значений типа `USize` компилируются чисто;
> более широкий паритет наборов AOT отслеживается отдельно.

#### Канонический API {#canonical-api-surface}

Все операции работают над `USize` — платформенно-нативным машинным словом
битовых полей, которое сопрягается с универсальным интерфейсом
`to_bits / from_bits` протокола `BitfieldElement`. На любой 64-битной
целевой платформе понижение в LLVM побитово идентично `UInt64`; на 32-битных
встраиваемых целевых платформах `USize` сужается до 32 бит, и операции
следуют за ним.

```verum
mount core.sys.bitfield;

// --- Константа разрядности --------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Операции с отдельным битом --------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Операции с маской -----------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Операции с полем ------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Таблица граничных случаев {#boundary-table}

Пусть `N = USIZE_BITS`. Каждая операция с полем выносит граничные случаи
за пределы горячего пути, чтобы вызов оставался тотальным на `0..=N`
независимо от особенностей набора инструкций хоста.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (поля нет, без изменений) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (полная) | `value` (полное сквозное чтение) | `bits` (полная перезапись) | `!0` (все единицы) |

Вынесение `width >= USIZE_BITS` существует потому, что LLVM определяет
`shl ?, N` как poison при `N >= bit_width`; на x86_64 процессор
дополнительно маскирует счётчик сдвига до `N-1`, выдавая `1 << 0 = 1`
вместо «все единицы». Без этого вынесения выражение на горячем пути
давало бы UB на границе; с ним определён каждый вызов.

#### Алгебраические законы {#algebraic-laws}

Каждая операция несёт алгебраический контракт:

| Операция | Закон |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Идемпотентность**: двукратное применение с той же маской/индексом эквивалентно однократному применению. |
| `toggle_bit` | **Самообратимость**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Полный цикл**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` для любых `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Непересекающееся объединение**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` при `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Независимость соседних полей**: оставляет каждый бит вне `[o, o + w)` неизменным. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` для каждого `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (форма для одного бита является специализацией формы с маской для единичной маски). То же самое для `clear_bit` ↔ `clear_bits`. |

#### Контракты вызывающей стороны (НЕ проверяются во время выполнения) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  для операций *_bit
offset + width <= USIZE_BITS    для *_bits / extract / insert
width <= USIZE_BITS             для field_mask / extract / insert
```

Нарушение этих условий незаметно даёт значение LLVM-poison от
нижележащего сдвига; последующие вычисления остаются определёнными, но
содержат мусор. Точки вызова кодогенерации битовых полей доказывают эти
инварианты из окружающих аннотаций `@bits(N)`, поэтому проверки во время
выполнения были бы чистыми накладными расходами.

#### Пример — упакованный отсчёт датчика {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16-битный упакованный отсчёт: 4-битный канал | 12-битное значение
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

#### Протоколы `BitfieldElement` и `Bitfield` {#bitfieldelement-and-bitfield-protocols}

Эти протоколы лежат в основе типов с `@bitfield`, генерируемых
компилятором (см. атрибут `@bitfield` ниже):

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

Компилятор автоматически выводит `Bitfield` для любого типа, аннотированного
`@bitfield`. Поля битового поля имеют одно абсолютное ограничение: у них
нельзя брать адрес (`&field` запрещено). Суммарное количество битов должно
выравниваться по границам байтов (либо использовать явный `@padding`).

#### Атрибут `@bitfield` и производные типы {#bitfield-attribute-and-derived-types}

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

Вспомогательные функции верификации времени компиляции (используются
при понижении `@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Известные ограничения {#open-defects}

Два ограничения уровня языка затрагивают вызывающий код,
импортирующий константы или неквалифицированные варианты между модулями:

| Область | Ограничение | Обходной путь |
|---|---|---|
| Выборочное монтирование `public const` | `mount X.{public_const}` не регистрирует имя константы для кодогенерации, сообщая о неопределённой переменной. | Используйте доступ с квалификацией модуля (`mount X; X.CONST`). |
| Неквалифицированные варианты в выражениях возврата под AOT | AOT-компиляция может сообщать `undefined variable: <VariantName>` для неквалифицированного варианта в выражении возврата. | Квалифицируйте вариант именем его типа (например, `Resolution.RsSeconds`). |

### MMIO — ввод-вывод с отображением в память {#mmio-memory-mapped-i-o}

```verum
// Режим задаёт, что разрешает оборудование, а не порядок
// обращений — каждое обращение MMIO волатильно по построению.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, параметризованный режимом, вместо его хранения,
// и построенный из адреса во время компиляции.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// Из core.intrinsics.lowlevel.mmio, реэкспортируется здесь.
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

Используйте `volatile_load_acquire`, когда последующие операции с памятью
должны идти после чтения регистра. Используйте `volatile_store_release`,
когда предшествующие операции должны предшествовать записи в регистр.
`core.sys.mmio` также экспортирует `BarrierKind` для вызовов `barrier`.
Текущая хостовая реализация `barrier` имеет пустое тело.

### Прерывания {#interrupts}

`core.sys.interrupt.InterruptCell<T>` хранит одно значение. Синхронный
колбэк, переданный в `try_with`, принимает владение этим значением и
возвращает `(replacement, result)`. Ячейка устанавливает замену и
возвращает `Result.Ok(result)`. Результат может заимствовать значение,
предоставленное вызывающей стороной независимо.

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

Рекурсивный вызов или другой вызывающий, пытающийся обновить ту же ячейку,
немедленно получает `Result.Err(InterruptCellError.Busy)`. Если колбэк
разматывает стек (unwinds), охранник освобождает ячейку, а последующие
обращения возвращают `InterruptCellError.Poisoned`. Вызывающий с
исключительным доступом к ячейке может использовать `get_mut()`, чтобы
получить `Result<&mut T, InterruptCellError>`. `InterruptCellError` реализует
`Display`, `Debug`, `PartialEq` и `Eq`.

`with_disabled` применяет то же обновление внутри `CriticalSection`. Его
охранник сохраняет и восстанавливает локальную маску прерываний на целевых
платформах, реализующих аппаратное маскирование прерываний. В хостовом
процессе этой маской управляет операционная система, а блокировка ячейки
сериализует обновления.

---

## Контроль разрешений {#permission-gating-12-p3-2}

Каждый интринсик сырого системного вызова (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) регистрируется с маркером
`IntrinsicHint.RequiresPermission`. Кодогенерация проверяет этот маркер,
чтобы вставить шлюз
`__permission_check(scope, target) -> Result<(), PermissionDenied>`
перед телом интринсика, благодаря чему контексты из чёрного списка
(изолированные скрипты, подпрограммы с урезанными полномочиями) получают
типизированный отказ вместо тихого доступа к ресурсам ОС.

Маркер принудительно контролируется на уровне реестра интринсиков двумя
фиксирующими проверками:

- Каждый интринсик категории `Syscall` несёт эту подсказку; новые,
  добавленные без неё, громко завершаются ошибкой во время сборки реестра.
- Интринсики `Time`, `Platform` и `Logging`, которые несут `IoEffect`,
  НЕ ДОЛЖНЫ нести `RequiresPermission`. Их фильтрация заставляла бы
  каждый `print()` и `monotonic_nanos()` проходить через маршрутизатор
  разрешений без какой-либо пользы для безопасности (нет целей ресурсов,
  контролируемых вызывающим).

Вставка проверки прав доступа на стороне кодогенерации (с кэшированием по
парам `(scope, target)`) не активна на этапе понижения.

## Платформенно-зависимые модули {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Прямой шестиаргументный системный вызов (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Общие обёртки системных вызовов
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Процессы
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Синхронизация и время (канонический API futex в core.sys.linux.thread)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// Драйверы ввода-вывода (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Примитивы синхронизации (core.sys.linux.thread — на базе futex)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Загрузчик Linux eBPF на чистом Verum (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`) реализует
загрузку программ Linux eBPF, операции CRUD над картами и присоединение
непосредственно на чистом Verum поверх сырых системных вызовов `SYS_BPF`,
`SYS_PERF_EVENT_OPEN` и `SYS_IOCTL`, соответствующих UAPI `<linux/bpf.h>`
для x86_64 и aarch64 — без libc и без C/C++-прослоек.

| Подмодуль | Типы | Функции |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// FFI к libSystem.B.dylib и обёртка энтропии ОС
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Примитивы виртуальной памяти Mach
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Стандартные потоки Windows разрешают `FileDesc.STDIN`, `FileDesc.STDOUT` и
`FileDesc.STDERR` с помощью `GetStdHandle`. Остальные файловые дескрипторы
несут свои существующие дескрипторы Win32. Синхронные чтение и запись
передают байтовый буфер в `ReadFile` или `WriteFile` и сообщают количество
байтов, возвращённое Windows. Чтение, встретившее конец файла или
разорванный канал, возвращает ноль байтов.

`core.sys.windows.kernel32` импортирует `GetStdHandle`, `GetLastError`,
`ReadFile` и `WriteFile` из `kernel32.dll` с системным соглашением о
вызовах. Модуль также объявляет файловые API и API виртуальной памяти,
такие как `CreateFileW`, `VirtualAlloc` и `VirtualFree`. Нативные файловые
API, такие как `NtCreateFile`, объявлены в `core.sys.windows.ntdll`.
Драйвер портов завершения ввода-вывода Windows доступен как
`core.sys.windows.IocpDriver`.

Сетевой стек Winsock2 (`core.sys.windows.winsock2`, опирающийся на
`ws2_32.dll`) реэкспортируется из `core.sys.windows`. В то время как
вспомогательные функции соединений, адресации и дейтаграмм используют
POSIX-совместимые псевдонимы (`socket`, `connect`, `bind`, `listen`, `accept`,
`accept4`, `send`, `recv`, `sendto`, `recvfrom`, `shutdown`, `getsockname`,
`getpeername`), ввод-вывод сокетов и их закрытие доступны исключительно под
явными именами `winsock_read`, `winsock_write` и `winsock_close` —
`core.sys.windows` намеренно не экспортирует голые псевдонимы `read`, `write`
и `close`, чтобы не перекрывать операции над файлами и дескрипторами в
модулях.

---

## Альтернативные среды выполнения {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Бамп-аллокатор поверх предоставленного вызывающей стороной статического буфера (без кучи)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // 0 при нехватке памяти (OOM)
alloc.reset();                   // сброс до смещения 0 за O(1)

// Кольцевой буфер фиксированной ёмкости и действия при панике без кучи (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` или `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Синхронные заглушки async-to-sync для сборок bare-metal / загрузчиков:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — одноэлементный синхронный буфер
// NoOpMutex<T> — однопоточная пустая блокировка (no-op)
```

---

## Перекрёстные ссылки {#cross-references}

- **[mem](/ru/docs/stdlib/mem)** — `os_alloc` питает сегментный аллокатор.
- **[io](/ru/docs/stdlib/io)** — файловые операции вызывают `sys.file_ops`.
- **[net](/ru/docs/stdlib/net)** — TCP/UDP использует `sys.net_ops` и движок ввода-вывода.
- **[async](/ru/docs/stdlib/async)** — исполнитель использует движок ввода-вывода для проверки готовности.
- **[интринсики → runtime](/ru/docs/stdlib/intrinsics)** — низкоуровневые интринсики времени, TLS и системных вызовов.
