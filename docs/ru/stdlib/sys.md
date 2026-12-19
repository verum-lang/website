---
sidebar_position: 3
title: sys
description: "Начальная загрузка ядра V-LLSI — прямые системные вызовы, движок ввода-вывода, платформенные абстракции."
status: partial
locale: "ru"
canonicalId: "stdlib/sys"
canonicalSha256: "5b2d6a541326baec"
slug: "/ru/docs/stdlib/sys"
---

# `core.sys` — начальная загрузка ядра V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` — это самый низкоуровневый интерфейс ОС, который используют модули более
высокого уровня, такие как `io`, `net`, `async` и `mem`.

**V-LLSI** = Verum Low-Level System Interface (низкоуровневый системный
интерфейс Verum). Его границы для генерируемого AOT-кода среды выполнения
таковы:

- **Linux**: прямые инструкции `syscall` через `syscall6`.
- **macOS**: стабильный ABI Apple через `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: стековый аллокатор, без системных вызовов, заглушки для `async`.

Это требования к генерируемому коду, а не утверждение, что им уже удовлетворяет
каждый текущий путь AOT. Хостовый интерпретатор может использовать `libc` и
системные библиотеки при условии переносимости CLI и согласованной семантики
API. Подробнее см. в разделе
[Статус zero-libc для AOT и граница совместимости хоста](/ru/docs/architecture/no-libc-architecture).

Большинство пользовательского кода никогда не импортирует `sys` напрямую. Эта
страница предназначена для авторов сред выполнения, разработчиков драйверов и
инженеров ядра.

| Область | Файлы |
|---|---|
| Общие типы | `common.vr` |
| Привязки сырых системных вызовов | `core/intrinsics/runtime/os.vr` (каноническое расположение после миграции; `core/sys/raw.vr` больше не существует). |
| Обёрнутые операции | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (каждый монтирует сырые интринсики из `core.intrinsics.runtime.os.{...}`). |
| Абстракция ввода-вывода | `io_engine.vr` |
| Инициализация | `init.vr` |
| Сигналы | `signal.vr` |
| Управление оборудованием | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Блокировка диапазонов байтов в файлах | `locking/mod.vr` (аффинный RAII-дескриптор `LockHandle`) |
| Надёжное сохранение при сбоях | `durability.vr` (`full_fsync`, `sync_directory`) |
| Альтернативные среды выполнения | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (загрузчик карт и программ eBPF). Поддерживает как x86_64, так и aarch64 — номера системных вызовов, зависящие от архитектуры, находятся в `arch.vr` и реэкспортируются через `syscall.vr`; устаревшие системные вызовы только для x86_64 (`open`, `stat`, `mkdir`, …) защищены условием `@cfg(target_arch="x86_64")`, тогда как переносимые варианты `*at` (`openat`, `newfstatat`, `mkdirat`, …) доступны на обеих архитектурах. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Покрытие платформ {#platform-coverage}

`core.sys` — самый нижний слой библиотеки: тонкие обёртки над операционной
системой, разделённые по платформам. Доступная функциональность зависит от
выбранной целевой платформы, причём различия между платформами достаточно
велики, чтобы учитывать их при проектировании.

:::caution{title="Покрытие зависит от модуля и целевой платформы"}

Приведённая ниже таблица обобщает зафиксированные аудиты модулей; она не
является свежей кроссплатформенной перепроверкой. Читайте каждую строку вместе
со страницей соответствующего модуля и связанным аудитом. Успешное прохождение
набора тестов в интерпретаторе не гарантирует поддержку нативной сборки или
Windows. В частности:

* Файловый слой для Windows не завершён. Например, `core.io.file` выбирает
  константы позиционирования файлов для Windows, но всё ещё зависит от файловых
  операций, для которых нет реализаций под Windows. В Windows есть итератор
  каталогов и привязки широких путей. Их поведение во время выполнения на
  Windows остаётся непроверенным. Подробности см. в разделе
  [файловый ввод-вывод](./io.md).
* Некоторые части поверхности API `core.sys` доступны только через
  интерпретатор; путь опережающей компиляции (AOT) для программ, монтирующих
  подмодуль стандартной библиотеки, — отдельный вопрос, на который эта страница
  не отвечает.

:::

## Общие типы {#common-types}

`OSError` предоставляет сырые данные об ошибке платформы через публичные поля
`code` и `message`. `OSError.from_code(code)` конструирует ошибку из нативного
кода; `OSError.new(code, message)` сохраняет переданное диагностическое
сообщение. `kind()` возвращает категорию `OSErrorKind` для целевой платформы
компиляции. Тип категории доступен из `core.sys.error` и `core.sys.common`.

Классификация использует константы `errno` Linux, `errno` macOS или WinError
Windows, включая ошибки Winsock в домене Windows. Одинаковые целые числа в
разных системах не обязаны означать одну и ту же ошибку. Методы `would_block()`
и `interrupted()` используют эту платформо-зависимую классификацию.
Нераспознанные коды, а также целевые платформы без объявленной таблицы
классификации возвращают `OSErrorKind.Unknown`; исходный код `Int` и сообщение
при этом сохраняются. Текст диагностики не определяет категорию.

| Тип | Назначение |
|-----|------------|
| `OSError` | Нативный код `code: Int` и сообщение `message: Text`, с переносимой классификацией через `kind()`. |
| `FileDesc` | Различимый тип, оборачивающий файловый дескриптор `Int`. |
| `IOVec` | Адрес байтового буфера и длина для векторного ввода-вывода. |
| `PageSize` | Псевдоним для `USize`. |
| `MemProt` | Права на чтение, запись и выполнение. Используйте `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` или `READ_WRITE_EXEC` на `MemProt`. |
| `MapFlags` | Флаги разделения и размещения. `MapFlags.PRIVATE_ANON` создаёт приватное анонимное отображение. `MapFlags.SHARED` разделяет отображение, связанное с файлом. |

### Константы {#constants}

```verum
const PAGE_SIZE: Int = 4096;                 // или 16384 на aarch64
const PAGE_SHIFT: Int = 12;
const MAX_CONTEXT_SLOTS: Int = 32;
const CONTEXT_STACK_DEPTH: Int = 256;
```

---

## Кроссплатформенные вспомогательные функции для файлов и генерации случайных чисел — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Платформенно-независимые обёртки над системными вызовами, которые под единой
сигнатурой диспетчеризуются в `sys.linux` / `sys.darwin` / `sys.windows`. Именно
этим интерфейсом пользуются модули стандартной библиотеки на чистом Verum
(`core.database.sqlite`, `core.security.aead`, `core.io.file`).

```verum
// Файловый ввод-вывод — все операции позиционные, не изменяют смещение fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Метаданные файла
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Надёжное сохранение
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC на macOS, fdatasync на Linux
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Рекомендательные блокировки диапазонов байтов (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Криптографическая случайность — getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Все обёртки несут аннотацию `IntrinsicHint.RequiresPermission`; проверка прав
возможностей возлагается на вызывающую сторону (обычно через `sys.permissions`).
Ошибки имеют **типизированный вид `OSError`** с сырым `errno` и
локализованным сообщением.

## Выравнивание по страницам {#page-alignment}

```verum
fn page_align_up(x: Int) -> Int
fn page_align_down(x: Int) -> Int
fn is_page_aligned(x: Int) -> Bool
```

---

## Память ОС {#os-memory}

Прямые вызовы `mmap` / `VirtualAlloc` (в обход CBGR):

```verum
unsafe fn os_alloc(size: Int) -> Int                           // возвращает виртуальный адрес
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

Эти функции лежат в основе сегментного аллокатора в `mem`.

---

## Потоки {#threads}

```verum
fn get_thread_id() -> Int                          // нативный TID ОС
fn thread_self() -> ThreadHandle
fn thread_yield()                                   // sched_yield / Sleep(0)
fn thread_spawn(entry: fn(*mut Byte), arg: *mut Byte, stack_size: Int) -> Result<ThreadHandle, OSError>
fn thread_join(handle: ThreadHandle) -> Result<(), OSError>
fn thread_detach(handle: ThreadHandle) -> Result<(), OSError>
fn num_online_cpus() -> Int
```

### TLS (локальное хранилище потока) {#tls-thread-local-storage}

```verum
unsafe fn tls_get_base() -> *mut Byte              // база TCB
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

## Система контекстов (хранилище V-LLSI) {#context-system-v-llsi-storage}

Динамическая система `using` / `provide` хранит свой стек в слотах TLS.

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

Пользовательский код взаимодействует с этим механизмом через `provide` / `using` —
см. [Язык → система контекстов](/ru/docs/language/context-system).

### `core.sys.context_ops` — низкоуровневая поверхность V-LLSI TLS + DI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Тонкие обёртки в `core.sys.context_ops` находятся на один слой ниже
типизированного API `ctx_*`, показанного выше. Они принимают сырой слот с
целочисленным ключом `Int` или `type_id` и передают его напрямую
нижележащему интринсику интерпретатора / AOT. Используйте эту поверхность
только в коде реализации среды выполнения; пользовательский код должен
обращаться к типизированному семейству `ctx_*`.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // предел арены V-LLSI на поток

public fn tls_get(slot: Int) -> Int                    // чтение слота TLS
public fn tls_set(slot: Int, value: Int)               // запись в слот TLS

public fn context_provide(type_id: Int, value: Int)    // поместить значение DI в стек
public fn context_get(type_id: Int) -> Int             // последний provide для type_id
public fn context_end(type_id: Int)                    // снять последний provide

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // снять верхний элемент (Уровень 1 вызывает обратный вызов)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // усечь стек до глубины depth
```

#### Контракт Уровня 0 и Уровня 1 {#tier-0-vs-tier-1-contract}

| Операция | Уровень 0 (интерпретатор) | Уровень 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | полный цикл через `state.context_stack` | полный цикл через попоточный TCB |
| `context_provide` / `context_get` / `context_end` | полный цикл через `state.context_stack` | полный цикл через попоточный TCB |
| `defer_register` / `defer_run_to` / `defer_depth` | поддерживает стек `(fn_id, arg)` — отслеживание глубины точно | поддерживает стек + диспетчеризацию обратных вызовов очистки |
| `defer_execute` (вызов обратного вызова) | **не вызывается** — интерпретатор не может синтезировать косвенный вызов `fn(Int) -> Int` | вызывается через механизм кадров вызова |

Связывание в интерпретаторе завершено в этой ветке — до исправления каждый
сырой интринсик выше возвращал константу 0/nil, из-за чего контекстная арена
V-LLSI на Уровне 0 полностью бездействовала. Отчёт о соответствии см. в
`core-tests/sys/context_ops/audit.md`.

---

## Типы значений — `sys.io_engine` {#value-types-sys-ioengine}

Типы значений с типами-уточнениями, используемые приведённым ниже протоколом
движка ввода-вывода.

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
| `f.as_valid()` | `ValidFd` (вызывает панику при невалидном дескрипторе) |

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
    | Close { fd: Fd }              // Fd, а не ValidFd — возможно, уже закрыт
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 };

type CompletionResult is {
    user_data: UInt64,              // собственный токен вызывающей стороны, возвращаемый обратно
    result: Int32,                  // отрицательное значение = errno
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
тегов завершения. Методу `OpBatch.submit_to` требуется изменяемый пакет. Его
метод `as_slice()` предоставляет доступ только для чтения с целью инспекции.

Драйвер обрабатывает пакет по порядку. Успешное количество определяет принятый
префикс. Если первая операция завершается ошибкой, драйвер возвращает ошибку.
Сохраняйте каждый принятый буфер живым до завершения операции или подтверждения
отмены. Обеспечивайте исключительное владение для буферов записи на весь этот
интервал. Само по себе изменяемое заимствование при отправке не гарантирует
время жизни незавершённой операции.

`op_timeout(ts)` принимает двухпольный `TimeSpec` по значению.

На Darwin две холостые операции (`no-op`) могут нести один и тот же 64-битный
тег. Каждая порождает отдельное завершение с нулевым числом байтов, и
`user_data()` возвращает исходный тег. Одно и то же ожидание может собрать
немедленный результат и событие таймера ядра. Обобщённое завершение чтения и
записи в Darwin по-прежнему использует уведомления о готовности. Когда вам
нужно фактическое количество переданных байтов, используйте API чтения и записи
дескриптора.

`create_io_engine` принимает глубину очереди и возвращает `some E: IOEngine`.

Выбор по платформам:

- **Linux**: `IoUringDriver` (запасной вариант: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` и `op_write(fd, buffer, offset)` сохраняют
знаковое смещение в байтах. Передайте `-1`, чтобы продвигаться от текущей
позиции в файле, `0` — чтобы начать с начала, или положительное смещение для
позиционного ввода-вывода. Оба конструктора отклоняют смещения меньше `-1`.

На macOS `KqueueDriver.add_read_oneshot(fd, token)` регистрирует одно
уведомление о готовности. `add_timer(id, milliseconds, token, oneshot)`
регистрирует таймер. `poll(0)` возвращает управление немедленно, положительный
таймаут измеряется в миллисекундах, а отрицательный таймаут ждёт бесконечно.
Читаем `get_event(i)` для индексов меньше возвращённого количества. Завершение
несёт исходный 64-битный токен. `close()` освобождает дескриптор, и удаление
(drop) живого драйвера также закрывает его. Для готового к чтению дескриптора
всё равно требуется операция чтения для передачи байтов.

`create_io_engine` преобразует сбои инициализации бэкенда в `EngineIoError`.
Используйте `EngineIoError.from_os(error)` для `OSError` или
`EngineIoError.from_os_code(code)` для нативного кода `Int` целевой платформы
компиляции. Ни одно из этих преобразований не сужает код до `Int32`.

Известные категории остаются структурированными; ошибки без переносимой
категории сохраняют свой код ОС и диагностическое сообщение в `Other`. Linux
пробует `epoll`, если инициализация `io_uring` завершается неудачей, и
возвращает ошибку `epoll`, если этот запасной вариант тоже не удался. Фабрика
не сохраняет оба сбоя.

Эти конвертеры интерпретируют коды `errno` или WinError, а не значения
NTSTATUS. Путь завершения Windows IOCP всё ещё нуждается в корректном переводе
NTSTATUS и полноразрядных счётчиках байтов завершения; поддержка переносимой
классификации ошибок не доказывает корректность этого бэкенда завершения.

---

## Наблюдатель файловой системы — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Нативный событийно-ориентированный мониторинг файловой системы поверх
платформенных механизмов ядра:

| Платформа | Бэкенд |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (прямые системные вызовы `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

Задержка менее миллисекунды, управление через ядро; без накладных расходов
опроса (polling).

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
    /// недоступен или не смог инициализироваться.
    public fn new() -> Result<FsWatcher, Text>;

    /// Добавить путь в набор отслеживания. Один и тот же путь можно добавить
    /// несколько раз; события срабатывают по одному разу на каждую регистрацию.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Удалить ранее добавленное отслеживание. Удаление пути, который
    /// никогда не добавлялся, возвращает `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Ожидать следующее событие (события). ПУСТОЙ СПИСОК означает, что
    /// истёк таймаут, а не ошибку. Таймаут в миллисекундах; `-1` блокирует
    /// выполнение навсегда.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Методов `.watch()`, `.recv()` и `.recv_with_timeout()` не существует — набор
отслеживания управляется через `add`/`remove`, а события извлекаются через
`wait`, который возвращает СПИСОК (`List`), поскольку одно пробуждение ядра
может нести сразу несколько событий. Ограниченное ожидание — `wait(ms)`;
блокирующее — `wait(-1)`.

:::caution{title="Пока не выполняется на Уровне 0"}
`FsWatcher.new()` паникует в интерпретаторе ещё до какой-либо активности
файловой системы:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Типы в порядке — `FsEventKind` и `FsEvent` конструируются, сопоставляются по
образцу и проходят полный цикл — как и остальная часть слоя `sys` вокруг них,
из-за чего эту ошибку легко пропустить: чтение и запись файлов через `io.file`
работают в той же программе. Сигнатура выше соответствует объявлению в
`core/` и именно с ней компилируется AOT-сборка; считайте поведение во время
выполнения непроверенным, пока это предупреждение не исчезнет.
:::

---

## Блокировки диапазонов байтов в файлах — `sys.locking` {#byte-range-file-locks-sys-locking}

Высокоуровневая типизированная обёртка вокруг платформенных примитивов
`fcntl` / `LockFileEx` в `sys.common`. Пользовательский интерфейс выражает
жизненный цикл через аффинный `LockHandle`, который потребляет свой получатель
при вызове `.unlock()` — освобождение без явного `unlock` также безопасно
(обрабатывается через `Drop`).

```verum
public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = «от start до EOF»
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);
```

5-состоянийный протокол блокировки SQLite (`SHARED` / `RESERVED` / `PENDING` /
`EXCLUSIVE`) построен поверх этих примитивов в
`core.database.sqlite.native.l0_vfs.locking`. Рекомендательные блокировки на
POSIX; обязательные на Windows; NFS не поддерживается.

---

## Надёжное сохранение при сбоях — `sys.durability` {#crash-safe-persistence-sys-durability}

Поверхность реэкспорта с именами, отражающими намерение, поверх примитивов
долговечности в `sys.common`. Вызывающий код предпочитает
`mount core.sys.durability.{full_fsync, sync_directory}` вместо обращения к
общему пространству имён `common`, чтобы намерение было видно прямо в точке
импорта.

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
| macOS | `fcntl(fd, F_FULLFSYNC)` (строже, чем `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | пустая операция (NTFS журналирует обновления каталогов) |

---

## Инициализация {#initialization}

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

// `SysInitPanicInfo` хранит местоположение в виде трёх обычных
// полей, а не `SourceLocation`. Идентификатор потока отсутствует.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

Варианты ошибки называют подсистему, которую не удалось поднять, каждый с
полем `reason` — вариантов `InvalidConfig` или `PlatformError` нет. Функция
`panic_impl` никогда не возвращает управление.

Небезопасная функция `core.sys.init.set_panic_handler` принимает один обратный
вызов. Обратный вызов получает `&SysInitPanicInfo`, возвращает `()` и никогда
не должен паниковать. Компилятор проверяет, что обратный вызов выполняется
синхронно и что удаление (drop) каждого захваченного значения может
завершиться без приостановки.

Обёртка, принимающая произвольную функцию `fn(&SysInitPanicInfo)`, теряет
гарантию относительно захваченных значений. Передача такого параметра в
`set_panic_handler` завершится ошибкой даже внутри блока `unsafe`. Передавайте
именованную синхронную функцию напрямую или регистрируйте замыкание там, где
компилятор может проверить его захваты.

---

## Операции со временем — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` — это уровень системных вызовов, поверх которого
построен [`core.time`](/ru/docs/stdlib/time). Два типа-записи и небольшой набор
свободных функций направляют вызовы в три сырые функции с аннотацией
`@intrinsic` (`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`,
`__time_now_ms_raw`), чья реализация во время выполнения находится в
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs:1492-1514`
(интерпретатор / Уровень 0) и `crates/verum_codegen/src/llvm/platform_ir.rs:15605-15732`
(AOT / Уровень 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Метод | Возвращает | Семантика |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Чтение монотонных часов — неотрицательное, неубывающее между последовательными вызовами. POSIX `clock_gettime(CLOCK_MONOTONIC)` / эквивалент. |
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
public fn sleep(d: SysTimeOpsDuration)   // спать d.nanos наносекунд
public fn sleep_ms(ms: Int)              // спать ms миллисекунд
public fn sleep_secs(s: Int)             // спать s секунд
public fn wall_clock_ms() -> Int         // миллисекунды с эпохи Unix (настенные часы)
```

### Соответствие и открытые дефекты {#conformance-open-defects}

Актуальное число проходящих тестов и блокирующие дефекты см. в
[таблице статусов модулей ниже](#module-status). Арифметическая поверхность API
(`SysTimeOpsDuration.from_*` / `as_*` / `zero`) стабильна и в интерпретаторе,
и в AOT. Каждый API, затрагивающий часы (`SysTimeOpsInstant.now`, `sleep_*`,
`wall_clock_ms`), в настоящее время блокируется дефектом распространения
`intrinsic-mount`, выявленным набором тестов этого модуля и описанным в аудите
`core-tests/sys/time_ops/audit.md`.

---

## Операции с файлами — `sys.file_ops` {#file-operations-sys-fileops}

Тонкая прослойка со стороны Verum поверх канонических файловых системных
вызовов POSIX. Новый тип (newtype) `OpenMode` упаковывает канонические битовые
шаблоны флагов `O_*`, чтобы вызывающей стороне не приходилось импортировать
платформо-зависимые константы напрямую.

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
public fn delete_file(path: Text) -> Bool                // false при отсутствии файла
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // сигнальное значение -1
```

Контракт обработки ошибок на этом уровне намеренно упрощён — вызывающая
сторона получает `Maybe` или `Bool` и при необходимости структурированной
передачи ошибок должна обращаться к `errno` отдельно. Более высокоуровневый
интерфейс, работающий через `Result<T, OSError>`, — это `core.io.fs`.

---

## Операции с процессами — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type Child is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement Child {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" когда stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<Child>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` и `arg_count()` предоставляют тот же вызов, что и `core.base.env`.
Используйте `core.base.env.arg(i)` для опционального доступа по индексу.
Используйте `arg_unchecked(i)`, когда вызывающая сторона установила
`0 <= i < arg_count()`. Индекс вне диапазона останавливает выполнение.

Низкоуровневая точка входа `init_process_args(argc, argv)` в `core.sys.common`
и её перенаправляющий API в `core.base.env` небезопасны. Она принимает
принадлежащую ОС таблицу аргументов `*const *const Byte`, а не управляемую
ссылку. Вызывающая сторона должна инициализировать её один раз до запуска
других потоков и сохранять таблицу и её NUL-терминированные строки живыми на
всё время жизни процесса. Сырые геттеры аргументов и окружения сохраняют этот
контракт владения; они не продлевают время жизни локального буфера. На macOS
`core.sys.darwin.libsystem.process_environment()` читает таблицу окружения
процесса; вызывающая сторона должна синхронизировать доступ с изменениями этого
окружения.

---

## Низкоуровневые TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Запасные типы сокетов, работающие только через FFI. Богатый пользовательский
API находится в [`core.net.tcp` / `core.net.udp`](/ru/docs/stdlib/net) —
`RawTcpStream`, `RawTcpListener`, `RawUdpSocket` здесь являются сырыми формами,
к которым пользовательский код НЕ должен обращаться, если только не обходит
явно асинхронную границу `IoEngine` (например, в низкоуровневых тестовых
стендах).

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

Префикс имени `Raw*` обязателен — до переименования голые имена `TcpStream` /
`TcpListener` / `UdpSocket` незаметно перекрывали богатый API `core.net.*` и
ломали поиск метода `addr.port()`.

---

## Статус модулей {#module-status}

Каждый модуль `core.sys.*` имеет явный статус соответствия, чтобы вы знали, на
что можно полагаться сегодня, а что ещё в работе. Статус представляет собой
таблицу истинности для поверхности API модуля, проверенной в
`core-tests/sys/<module>/` как под `verum test --interp` (интерпретатор VBC
Уровня 0), так и под `verum test --aot` (LLVM AOT Уровня 2).

| Статус | Значение |
|---|---|
| **complete** | Всё, что требует **stable**, плюс планка покрытия, которую реестр соответствия задаёт для высшей оценки: алгебраические законы закреплены property-тестами, межмодульная интеграция со стандартной библиотекой проверена, а находки аудита модуля внедрены или маршрутизированы. Модуль со статусом **stable** переходит в **complete**, когда эти требования выполнены — эти два статуса не синонимы. |
| **stable** | Каждый публичный метод проверен тестами соответствия. Алгебраические законы закреплены исчерпывающими или широкодоменными property-тестами. Проверена интеграция между модулями стандартной библиотеки. Интерпретатор и AOT согласуются на каждом тесте. Безопасно использовать в продакшене. |
| **partial** | Подмножество публичного API проверено тестами соответствия. Остальная часть проверяется в `regression_test.vr` через `@ignore`-тесты (или тесты с обходными путями), фиксирующие конкретные дефекты, которые блокируют покрытие. Неигнорируемая поверхность API безопасна; всё остальное задокументировано по каждому модулю в разделе «Открытые дефекты». |
| **regression-only** | Модуль заблокирован вышестоящими дефектами стандартной библиотеки или уровня языка. Тесты публичного API ещё не проходят — существуют только `@ignore`-регрессии, фиксирующие форму ошибок. Избегайте использования в продакшене до повышения статуса. |
| **undocumented** | Документация в этом справочнике авторитетна, но модуль ещё не прошёл через набор тестов соответствия `core-tests/`. Текущая страница представляет собой срез исходного кода на основе наилучших усилий и может расходиться с поведением во время выполнения. |
| **unverified** | Набор тестов соответствия не запускался для этого модуля, поэтому ни одна запись в его строке не является измерением. Отличается от **undocumented**: модуль ВКЛЮЧЁН в `core-tests/`, но с момента проверки живучести, которая начала требовать результат, ни одного результата не зафиксировано. |

| Модуль | Статус | Набор тестов соответствия |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — покрыта поверхность уровня типов: `PAGE_SIZE`, вспомогательные функции выравнивания страниц, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysContextError`, `FcntlLockKind` и семейства констант `ACCESS_*` / `SEEK_*` / `F_*LCK`, а также пределы слотов контекста. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — 22 unit + 9 property + 5 regression, все зелёные. Каждый псевдоним (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) проходит полный цикл через конструирование кортежного newtype; тройка сигнальных значений `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR` закреплена. Исправление регистрации конструктора прозрачной обёртки newtype в `archive_ctx_loader.rs` Pass 5 закрыло все тесты `CFD_*` и прямого конструирования `CFd`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — покрыты все четыре набора: unit, property, integration и regression. Набор property-тестов проверяет одиночные биты, маски, маски полей и полный цикл извлечения-вставки. Вызов свободной функции через границу модуля здесь возвращает реальное значение, чего раньше не было. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — пять вариантов `BarrierKind` и их диспетчеризация, `compiler_barrier`/`dmb`, законы битового поля `MemoryFlags` (однобитовая степень двойки, попарная непересекаемость, OR объединяет в объединение, само-OR идемпотентно) и `MemoryRegion.end`/`.contains` на начале, середине, исключённом конце и ниже начала — всё зелёное под `--interp`. Половина с `BarrierKind` до недавнего времени незаметно работала неверно, и важно знать как именно: `match`, ни одна ветка которого не срабатывала, проваливался в ПОСЛЕДНЮЮ ветку, поэтому проверка, конструировавшая только один вариант, проходила. Теперь тест закрепляет пару — одно и то же значение против своей ветки на первом месте и против своей ветки на последнем месте — потому что только такая пара отличает настоящее сопоставление тега от проваливания. Константы `MemoryFlags` и вспомогательные функции `MemoryRegion`, которые их принимают, остаются заблокированными пробелом проверки типов `TypeName.CONST.0`, тем же самым, с которым сталкивается `FileDesc.STDIN`. `MmioRegister<T, MODE>` и фантомное состояние `VerifiedRegister` отложены: им нужна реальная тестовая оснастка с отображением на память. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` поддерживает неблокирующие обновления состояния, исключительные заимствования и обнаружение неудачного обновления. Размещённая на хосте `CriticalSection` оставляет маску аппаратных прерываний под управлением ОС. [Набор тестов соответствия для прерываний](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — арифметический API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) зелёный как под интерпретатором, так и при опережающей компиляции, а API часов (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) зелёный после исправления, заменившего жёстко заданную зависимость на реальное распространение. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — битовые шаблоны `OpenMode` (read=0 / write=0x301 / append=0x409 / create=0x241 / read_write=2) + пути с сигнальными значениями ошибок (отсутствующий путь → `None` / `-1` / `false`) закреплены сквозными тестами. Устаревший `mount super.raw.*` (указывавший на удалённый после миграции `core/sys/raw.vr`) заменён каноническим `mount core.intrinsics.runtime.os.{__file_*_raw}`. До исправления каждый вызов `__file_*_raw` незаметно компилировался в мягкую паник-заглушку. Полный цикл успешного пути (запись→чтение того же содержимого) отложен в интеграционный набор с оснасткой `tmpdir`. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — закреплены канонические имена `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`; разрыв перекрытия #75) + полный цикл fd + перебор `connect→None` на немаршрутизируемом порту. То же архитектурное исправление, что и в `file_ops`. Работа с живым сокетом отложена (нужна пара фикстур). |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — закреплены `ProcessExitStatus.success ↔ code==0` + быстрый выход `Child` при невалидном fd + согласованность `args`/`arg_count`. То же архитектурное исправление. Успешный путь `spawn` / `run` отложен (нужна переносимая в CI фикстура). |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — наборы unit, property, integration и regression. Конструирование записи `SpawnResult` + тождественность проекции каждого поля во всех 8 конфигурациях захвата (2^3 троек `Bool`); непересечение сигнального значения fd `-1` с валидными fd; трихотомия pid `fork(2)` через пользовательский АТД `ForkOutcome`; итерация по `SpawnResult × List<SpawnResult>` + воронка ошибок `Result<SpawnResult, Text>` + 4-вариантная диспетчеризация `CaptureMode` + подъём в `Maybe<SpawnResult>`. Поверхность живых системных вызовов (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) и путь Windows отложены. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, полный цикл `tls_set`/`tls_get`, тройка DI `context_provide`/`context_get`/`context_end` и отслеживание `defer_depth` закреплены сквозными тестами и проходят под `--interp`. Полный цикл проверяется в обеих полярностях: слот, записанный через обёртку, считывает своё значение обратно, а слот, в который ничего не записывали, по-прежнему считывается отсутствующим. Вторая половина важна, потому что вся поверхность раньше была пустой операцией для вызывающей стороны — значение записывалось в кадр стека обёртки стандартной библиотеки, вызвавшей интринсик, а не в область видимости, где пользователь написал вызов, поэтому возврат из `tls_set` его сбрасывал. Контекст, записанный через эту поверхность, теперь живёт до явного завершения или перезаписи — так же работает платформенная таблица слотов TLS в AOT, где возврат из функции не очищает слот. Вызов обратного вызова `defer_execute` остаётся отложенным до Уровня 1: интерпретатору пришлось бы синтезировать косвенный вызов произвольного указателя `fn(Int) -> Int`. |
| `signal.vr`        | **partial** | Интерпретатор macOS доставляет реальные сигналы в обработчики процесса и локальные регистрации. Нативный исполняемый файл macOS также поддерживает игнорируемое поведение и поведение по умолчанию. [Обработка сигналов](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — закреплены 5-вариантный `FsEventKind` (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`) + реализация `Clone` + полный цикл записи `FsEvent`. Интеграционный набор добавляет исчерпывающую 5-вариантную диспетчеризацию + предикат `is_content_mutation` (`Created`/`Modified`/`Deleted` против `Renamed`/`AttribChanged`) + свёртку `events.iter().filter(content_mutation).count()` над `List<FsEvent>` + тождественность полного цикла сопоставления вариантов. `FsWatcher.new()` / `add` / `remove` / `wait` НЕ покрыты, и причина не в отсутствии фикстуры: `FsWatcher.new()` паникует в интерпретаторе из-за неразрешённой межмодульной заглушки ещё до обращения к файловой системе. Измерено; см. предупреждение выше. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — сквозными тестами закреплены кольцевая алгебра `EngineDuration` (масштабирование `from`/`as`, насыщающее сложение/вычитание, законы тождества) + разбиение `Fd` (`valid ↔ raw >= 0`) + `Fd.INVALID = -1` + запись `TimeSpec`. Интеграционный набор добавляет ограничение `saturating_add` на `MAX` + полный цикл `EngineDuration ↔ TimeSpec` на составных субсекундных значениях + воронку `Fd × Maybe` `open(2)` + шаблон максимума `EngineDuration` через свёртку по `List` + подъём `TimeSpec` через сопоставление с образцом `Maybe`. Полный цикл протокола `IOEngine` + 18-вариантный `CompletionOp` + валидация уточнения `Port`/`BoundPort` + `RawSocketAddr` V4/V6 отложены. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — закреплены 6-вариантный `InitError` (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`) + законы `Eq` (рефлексивность / симметрия / учёт полезной нагрузки) + содержимое `.message`. `verum_init` / `verum_shutdown` / `panic_impl` отложены (этап начальной загрузки и завершения; вне области внутрипроцессных тестов). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — реэкспорты с именами по намерению (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) разрешаются через цепочку `public mount core.sys.common.X`. Воронка ошибок (`Result<(), OSError>` на невалидном fd) закреплена для `full_fsync` + `data_only_fsync` перебором невалидных fd. Успешный цикл + CBGR-срез байтов для `pread`/`pwrite`/`sync_directory` отложены. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — покрыты контракты данных `FileLockKind`, `LockRegion` и `LockError`. Законы регионов включают рефлексивность, симметрию, непересекаемость, смежность, однобайтовое перекрытие и сигнальное значение EOF `-1`. Живой цикл `try_lock`/`unlock` требует фикстуры с fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — 38 unit + 11 property + 6 integration + 4 regression. Канонические значения `errno` BSD (`EAGAIN=35`, `EWOULDBLOCK` как псевдоним, универсальный `ENOENT=2`); 6 предикатов-классификаторов с непересекаемостью предикатов; тотальный проход по `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — 27u + 9p + 8i + 4r. Константы POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`); алгебра степеней двойки `PROT_*`; разбиение `SEEK` на `{0,1,2}`; специфичные для Darwin `O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`. Живой FFI отложен. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — 17u + 7p + 3r. `KERN_* 0..=14` + `KERN_ABORTED=14`; 3-битные степени двойки `VM_PROT_*` (`DEFAULT=READ\|WRITE=3`, `ALL=7`); закрепление разрядности `KernReturn(Int32)` (класс регрессий из T0.4.2 Phase 3). Живой Mach FFI отложен. |
| **`darwin/thread`** | **partial** | В нативной macOS `DarwinThread.spawn` выполняет синхронный обратный вызов в новом `pthread` с собственным TLS. Вызывающая сторона должна сохранять непрозрачный аргумент валидным, пока рабочий поток его использует. `join()` возвращает результат рабочего потока, а повторный `join` возвращает `DarwinThreadError.AlreadyJoined`. Обратный вызов с захватами возвращает `DarwinThreadError.CapturedCallback` до создания потока. Интерпретатор сообщает, что изолированное выполнение в `pthread` не поддерживается. [Набор тестов соответствия](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — 6u + 3p + 2r. Константы `CLOCK_*_ID` (`MONOTONIC=6`, а НЕ `1` как в Linux); попарная различимость; ограничение диапазона ядра. Чтение живых часов отложено. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — каждый `pthread` владеет управляющим блоком, перед которым расположена одна защищённая нативная страница. `guard_page_size()` возвращает размер страницы, сообщаемый `libSystem`. Создание и поиск возвращают сырые указатели, валидные в вызывающем потоке до очистки или выхода из потока. `get_tid_fast()` читает кэшированный идентификатор потока ядра из этого отображения. Возвращает `None` до инициализации и после очистки. Нули слотов контекста представляют пустые привязки. Набор тестов соответствия покрывает размер страницы, пределы слотов и глубины, а также восемь вариантов `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — 30u + 5p + 4r. 13-вариантный АТД `DarwinIoDriverError` + 9-вариантный `DarwinIoOpKind` + преобразователь `from_errno` + классификатор `is_retryable` + `MAX_EVENTS=256`/`DEFAULT_TIMEOUT_NS=1e9`. Готовность проверяется с помощью реального канала (`pipe`), однократных таймеров и отклонённой регистрации. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — 23u + 11p + 7i + 5r. Эквивалентность путей зонтичного модуля: каждое значение зонтичного модуля ↔ прямого подмодуля сохраняется для `libsystem`/`mach`/`errno`/`tls`/`io`/`thread`/`time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — 25u + 8p + 4r. `EAGAIN=11`, а НЕ `35` как в Darwin; `EWOULDBLOCK≡EAGAIN`; 30-элементный нижний диапазон POSIX `1..=30` попарно различен + последовательный ряд; непересекаемость предикатов. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — 17u + 6p + 3r. Универсальные `PROT_*` (`1`/`2`/`4`); специфичные для Linux `MAP_*` (`MAP_ANON=0x20`, а НЕ `0x1000` как в Darwin; `MAP_ANONYMOUS≡MAP_ANON`); проход попарной различимости `MAP_*`. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — 13u + 3p + 4r. 11 идентификаторов часов Linux (`REALTIME=0`, `MONOTONIC=1`, а НЕ `6` как в Darwin, `BOOTTIME=7`, `TAI=11`); попарная различимость. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — 15u + 3p + 4r. Константы `AT_*` auxv (`NULL=0` терминатор, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33` vDSO); последовательная четвёрка `UID`/`EUID`/`GID`/`EGID`. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — 16u + 3p + 4r. Флаги `CLONE_*` (`VM=0x100` .. `NEWPID=0x20000000`); `SIGCHLD=17`, а НЕ `20` как в Darwin; попарная непересекаемость + степени двойки. Живой `clone(2)` отложен. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — 10u + 7p + 2r. Операции `arch_prctl` (`SET_GS=0x1001..GET_GS=0x1004` последовательно); `TLS_ALIGN=64` степень двойки; `STACK_GUARD_MAGIC=0xDEAD_BEEF_CAFE_BABE`; `MAX_CONTEXT_SLOTS=256` кроссплатформенный инвариант с Darwin. Живой TCB отложен. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — 18u + 4p + 4r. Константы `io_uring` `SETUP`/`ENTER`/`REGISTER`; биты `SETUP` `0..=7` последовательны; флаги `ENTER` — степени двойки; последовательность кодов операций `REGISTER`. Живое кольцо `io_uring` отложено. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — 23u + 5p + 5r. Архитектурно-инвариантные константы ABI: `termios` `ioctl` (`TIOCGWINSZ=0x5413`), операции `fcntl` (`F_GETFD..F_SETFL=1..=4` последовательно), `FD_CLOEXEC=1`, `O_NONBLOCK=0o4000`, флаги ожидания (степени двойки), операции `futex` (`PRIVATE = base \| 128`). Номера `SYS_*` и сырой `syscall6` отложены. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — 15u + 4p + 3r. Номера `SYS_*` для `aarch64` (`READ=63`, а НЕ `0` как на x86_64, `WRITE=64`, а НЕ `1`, `CLOSE=57`, универсальный `OPENAT2=437`); последовательный блок чтения/записи `62..=67`; `SYS_FSYNC+1=SYS_FDATASYNC`. Значения x86_64 изолированы условной компиляцией. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — **7u + триада property/integration/regression**. Однобитная непересекаемость `PROT_*`/`MAP_*` + `MAP_ANON≡MAP_ANONYMOUS` + различные положительные `errno` + различное перечисление `CLOCK_*`; композиция флагов `mmap` + классификация `errno`; закрепление кроссплатформенных расхождений (`EAGAIN=11`, а НЕ `35` как в Darwin, `MAP_ANON=0x20`, `CLOCK_MONOTONIC=1`, `CLOCK_BOOTTIME=7` только для Linux). AOT-валидация требует целевую платформу Linux (`@cfg(target_os="linux")`) — отложена на Linux-раннер. |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — 20u + 22p + 1r + 12i. 8-вариантный АТД `BpfError` (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`); текстовая стабильность `Display`; рефлексивность `Eq` + симметрия + чувствительность к полезной нагрузке + неравенство разных вариантов; воронки агрегации `Result<T, BpfError>` + `List<BpfError>`; таблица диспетчеризации классов ошибок (`Permission`/`Resource`/`Verifier`/`Compat`/`NotFound`/`Helper`/`Other`) с классификацией на основе `errno`. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — покрыты инъективность дискриминантов `MapType` и сетевые теги, границы `MapConfig`, поля дескриптора и формы результатов/буферов значений. CRUD через системный вызов `bpf()` требует Linux-раннера. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — покрыты дискриминанты `ProgramType` и `AttachType`, полный цикл байткода и дескрипторов, различные fd связей/программ, поля лицензии и формы результатов верификатора/ошибок. Живая загрузка и прикрепление требуют Linux-раннера. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — покрыты контракты данных зонтичного реэкспорта и сборка XDP-программы/карты/связи. Живые `load_program`, прикрепление и операции над картами требуют Linux-раннера. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — 50u + 11p + 12r + 15i. 50+ констант `NTSTATUS` (`STATUS_SUCCESS` / `PENDING` / `TIMEOUT` / `INVALID_HANDLE` / `ACCESS_DENIED` / `NO_MEMORY` / `OBJECT_NAME_NOT_FOUND` / …), охватывающих все четыре домена серьёзности; диспетчеризация по битам серьёзности (`is_success` / `is_information` / `is_warning` / `is_error`); методы доступа к битовым полям (`code` / `facility` / `status_code`); полный цикл `to_win32_error`; таблица поиска `name()` на каждом документированном варианте; вспомогательные классификаторы (`is_retryable` для `STATUS_PENDING` / `is_not_found` для 4-вариантного набора «не найдено» / `is_access_denied`); попарная непересекаемость диспетчеризации серьёзности на документированном наборе вариантов. **ФУНДАМЕНТАЛЬНОЕ ИСПРАВЛЕНИЕ ВНЕДРЕНО**: `is_success` в стандартной библиотеке переписан на форму 31-го бита `NT_SUCCESS` `((self.0 as UInt32) >> 31) == 0` вместо знакового `self.0 >= 0`, что позволяет избежать смещения знаковости при приведении `UInt32 → Int32` в сквозной ветке `compile_cast`. Дефект (и отложенное исправление кодогенерации VBC) закреплён в `regression_test.vr` §A со всей цепочкой изоляции — подробности см. в `audit.md`. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — 75u + 17p + 9r + 27i. 150+ констант Win32 (`MEM_*` / `PAGE_*` / `FILE_ATTRIBUTE_*` / `FILE_FLAG_*` / `CREATE_*` / `OPEN_*` / `TRUNCATE_*` / `ERROR_*` / `WAIT_*` / `INFINITE` / `FILE_NOTIFY_CHANGE_*` / `FILE_ACTION_*` / `FILE_BEGIN`/`CURRENT`/`END` / `LOCKFILE_*` / `STARTF_USESTDHANDLES` / `CREATE_NO_WINDOW` / `HANDLE_FLAG_INHERIT` / `STILL_ACTIVE` / `CREATE_SUSPENDED` / `TLS_OUT_OF_INDEXES`); закреплён контракт безопасности битовых масок (`MEM_*` / `PAGE_*` / `FILE_FLAG_*` / `FILE_NOTIFY_CHANGE_*` являются степенями двойки + попарно различны); стандартные дескрипторы как документированные отрицательные числа в дополнительном коде (`STD_INPUT=-10`/`STD_OUTPUT=-11`/`STD_ERROR=-12` как `UInt32` `0xFFFFFFF6`/`0xFFFFFFF5`/`0xFFFFFFF4`); `WAIT_FAILED ≡ INFINITE` оба `0xFFFFFFFF` (различаются по контексту вызова). Привязки FFI (`CreateFileW` / `ReadFile` / `WaitForSingleObject` / …) отложены на Windows-раннер. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — 32u. Новый тип `Handle` (`NULL.raw()==0`, `INVALID.raw()==-1`, `is_valid` для `NULL`/`INVALID`/произвольного значения, полный цикл `raw`); флаги атрибутов объекта `OBJ_*` (8 констант, включая битовое объединение `OBJ_VALID_ATTRIBUTES=0x7F2`); стандартные права (`GENERIC_READ`/`WRITE`/`EXECUTE`/`ALL` + `DELETE`/`READ_CONTROL`/`WRITE_DAC`/`WRITE_OWNER`/`SYNCHRONIZE`); 13 констант масок доступа `FILE_*` (`FILE_READ_DATA`/`WRITE_DATA`/`APPEND_DATA`/`READ_EA`/`WRITE_EA`/`EXECUTE`/`DELETE_CHILD`/`READ_ATTRIBUTES`/`WRITE_ATTRIBUTES` + составные `FILE_ALL_ACCESS`/`FILE_GENERIC_READ`/`WRITE`/`EXECUTE`); коды диспозиции `NtCreateFile` (`FILE_SUPERSEDE`/`OPEN`/`CREATE`/`OPEN_IF`). Привязки FFI `Nt*` отложены на Windows-раннер. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — 15u. `MAX_CONTEXT_SLOTS=256` + `CONTEXT_STACK_DEPTH=8` (кроссплатформенные инварианты, совпадающие с Linux/Darwin); `TCB_MAGIC=0x5645_5255_4D5F_5443` ("VERUM_TC", 16 шестнадцатеричных цифр / 64 бита); `DEFAULT_STACK_SIZE=1 MiB`; `GUARD_PAGE_SIZE=4 KiB`; 8-вариантный АТД `WindowsTlsError` (`NotInitialized` / `AlreadyInitialized` / `AllocationFailed{code,size}` / `InvalidSlot{slot}` / `StackOverflow{slot}` / `StackUnderflow{slot}` / `InvalidTcb` / `TlsIndexExhausted`) с полным циклом полезной нагрузки + текстовой стабильностью `Display`. Выделение TCB / `TlsAlloc` / `ctx_push` / `ctx_pop` / `ctx_get` / `ctx_set` отложены на Windows-раннер. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — 27u. Константы лестницы масштабов (`NANOS_PER_SEC=10^9`, `NANOS_PER_MILLI=10^6`, `NANOS_PER_MICRO=10^3`, `MILLIS_PER_SEC=10^3`, `MICROS_PER_SEC=10^6`, `FILETIME_UNITS_PER_SEC=10^7`, `WINDOWS_EPOCH_OFFSET=116444736000000000`) + законы межединичной эквивалентности (`NANOS_PER_SEC == NANOS_PER_MILLI × MILLIS_PER_SEC`; `NANOS_PER_MILLI == NANOS_PER_MICRO × 1000`); новый тип `WindowsDuration` — `from_nanos`/`micros`/`millis`/`secs` + полный цикл `as_*` + `zero`/`is_zero` + `add`/`sub` (с насыщением на нуле) / `mul` / `div` + `subsec_nanos` / `subsec_millis` на целосекундных и дробных входах + межмасштабная эквивалентность 1с/1мс/1мкс. `WindowsInstant` (`QueryPerformanceCounter`) + `sleep` + `system_time` отложены на Windows-раннер. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — 19u. `DEFAULT_THREAD_STACK_SIZE=1 MiB`; константы конечного автомата `Once` (`ONCE_INIT=0`, `ONCE_RUNNING=1`, `ONCE_COMPLETE=2` — попарно различные сигнальные значения для 3-состоянийного шаблона CAS); 11-вариантный АТД `WindowsThreadError` (`CreateFailed`/`JoinFailed`/`SuspendFailed`/`ResumeFailed`/`MutexInitFailed`/`MutexLockFailed`/`CondInitFailed`/`CondWaitFailed`, каждый с `code:UInt32` + `TlsInitFailed`/`AlreadyJoined`/`AlreadyDetached`) с полным циклом полезной нагрузки + текстовой стабильностью `message()` для вариантов с единичной полезной нагрузкой. `spawn`/`join`/`Mutex`/`Condvar`/`SpinLock`/`Once`/`futex_wait`/`wake` отложены на Windows-раннер. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — 22u. POSIX-совместимые константы сокетов с закреплённым каталогом кроссплатформенных расхождений: `AF_INET=2` (POSIX) / `AF_INET6=`**23** (специфично для Windows, НЕ `10` как в Linux); `SOCK_STREAM=1` / `SOCK_DGRAM=2` (POSIX); `SOCK_NONBLOCK=`**0** / `SOCK_CLOEXEC=`**0** (Windows использует `ioctlsocket(FIONBIO)` + `SetHandleInformation`, а НЕ флаги типа в `socket()`); `IPPROTO_TCP=6` / `IPPROTO_UDP=17` (IANA); `SOL_SOCKET=`**0xFFFF** (специфично для Windows, НЕ `1` как в Linux); `SO_ERROR=`**0x1007** (специфично для Windows); `SHUT_RD`/`WR`/`RDWR=0`/`1`/`2` (POSIX); `MSG_PEEK=2` (POSIX); `MSG_DONTWAIT=`**0** (в Windows отсутствует `MSG_DONTWAIT`); `SOCKET_ERROR=-1` (POSIX-совм.); `INVALID_SOCKET=`**0xFFFFFFFFFFFFFFFF_u64** (специфично для Windows, `SOCKET` — беззнаковый `UINT_PTR`); полный цикл формы записей `WindowsSockaddrIn` / `WindowsSockaddrIn6` с 16-байтным буфером адреса IPv6. Привязки FFI `ws2_32.dll` отложены на Windows-раннер. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — 7u. `MAX_EVENTS=256` (предел извлечения из очереди IOCP); `DEFAULT_TIMEOUT_MS=1000` / `DEFAULT_TIMEOUT_NS=10^9` с межединичной эквивалентностью `NS / 10^6 == MS`; полный цикл нового типа `WindowsIoToken` с сигнальными значениями `0` и `0xFF..FF`. `IocpDriver` / `async_read` / `async_write` / `IocpEventIter` отложены на Windows-раннер. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 21u. Достижимость из зонтичного модуля + сохранение значений по всем 8 подмодулям `windows` — каждый документированный реэкспорт (`NtStatus` + `STATUS_*` / константы `Handle` из `kernel32` + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / константы TLS / лестница масштабов времени / каталог расхождений POSIX-совместимости `winsock`) разрешается на этапе компиляции и выдаёт ожидаемое значение во время выполнения. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — наборы unit, property, integration и regression. Буферная арифметика `StackAllocator` (округление выравнивания, последовательные выделения, при OOM сигнальное значение возвращает 0, семантика сброса) + инвариант `used() + remaining() == capacity()` + монотонное убывание `remaining` + контракт выравнивания относительно базы буфера + закрепление класса дефектов «OOM НЕ сдвигает смещение». Инварианты `RingBuffer` empty/full/len для положительных и нулевой ёмкостей. Исчерпывающая 3-вариантная диспетчеризация `PanicAction`. Интеграция: воронка `Maybe<Int>` при OOM + шаблон таблицы структур загрузчика + сосуществование двух независимых аллокаторов + сбор указателей `List<Int>` в порядке возрастания. Volatile MMIO push/pop + пути под `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / пользовательский обработчик) отложены в `vcs/specs/L0-critical/embedded/`. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — наборы unit, property, integration и regression. Тождественность `block_on` на границах `Int`/`Text`/`Bool`/`Int.max`/`Int.min`; тождественность встроенного выполнения `spawn_sync` для 3 форм функций; двухсостоянийный жизненный цикл `SyncChannel<T>` (`Empty → Full(T) → Empty`) + `send` в `Full` сохраняет существующее значение (закрепление класса дефектов) + `recv` на `Empty` возвращает `None` + N-цикловое чередование возвращает в `Empty`; проход тождественности полезной нагрузки `NoOpMutex<T>` по домену `Int` + `lock`/`unlock` сохраняет значение. Интеграция: конвейер производитель/потребитель `SyncChannel`, сливающий `List<Int>` в аккумулятор + собирающий полученное обратно в `List` + 8-цикловый шаблон повторной передачи; полезная нагрузка пользовательской записи `NoOpMutex<IntPair>`. Верификация шлюза режима сборки `@cfg(runtime="none")` + отклонение `select!`/каналов на этапе компиляции отложены в `vcs/specs/L0-critical/`. |
| `mod.vr` (зонтичный)| **complete** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — наборы unit, property, integration и regression. Законы эквивалентности путей: `PAGE_SIZE ↔ common.PAGE_SIZE` / `MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS` / `CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH` / `USIZE_BITS ↔ bitfield.USIZE_BITS`. Инварианты констант (`PAGE_SIZE` положителен + степень двойки + ≥ 4096; `MAX_CONTEXT_SLOTS` положителен + степень двойки; `USIZE_BITS` кратен байту + ≥ 32). Сохранение тождественности типов через зонтичный модуль и прямые пути подмодулей для `OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `MemoryOrdering`, `MapFlags`. Платформенно-условные реэкспорты (`linux`/`darwin`/`windows`) + зонтичные монтирования `@cfg(runtime=*)` отложены в платформенные спецификации `vcs`. |

---

## Битовые поля и MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — примитивы для работы с битами {#core-sys-bitfield-bit-manipulation-primitives}

> **Статус: regression-only**.
>
> Восемь свободных функций, а также `field_mask` и `USIZE_BITS` уже добавлены в
> `core/sys/bitfield.vr` и маршрутизируются через реэкспорт `bitfield.{...}` в
> `core/sys/mod.vr`. Реализация имеет модификатор `pure` и аннотацию
> `@inline(always)`, не содержит ветвлений, за исключением документированных
> границ `width == 0` / `width >= USIZE_BITS` — при мономорфизации каждый
> вызов сворачивается в одну-две инструкции процессора и подходит для
> свёртки констант, когда аргументы являются константами времени компиляции.
>
> Набор тестов соответствия имеет статус **complete** — дефект диспетчеризации
> свободных функций между модулями закрыт
> (см.
> [core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md)).
> Наборы unit, property, integration и regression все проходят под `--interp`.
>
> **AOT:** два AOT-специфичных дефекта компилятора, блокировавших модуль
> `bitfield` при запуске `verum test --aot`, были закрыты — **D1**
> (`AOT-UMBRELLA-REEXPORT-1`): свободные функции `bitfield` реэкспортируются
> через зонтичный модуль `core.sys`, и строгая (AOT) компиляция не могла
> разрешить `mount core.sys.{extract_bits}` (`E100 unbound variable`); и
> **D7** (`AOT-NOT-USIZE-1`): побитовое НЕ `!mask` для `USize` отклонялось
> проверкой типов. Оба дефекта исправлены в `verum_types`
> (см. каталог классов дефектов §21/§22 — репозиторий verum,
> `docs/architecture/defect-class-catalogue.md`).
> Гистограмма сбоев AOT упала с ~2000 ошибок `unbound` + 147 ошибок `NOT` до
> нуля для этих классов; полный устойчивый зелёный прогон AOT ожидает
> стабильного окружения сборки.

#### Каноническая поверхность API {#canonical-api-surface}

Все операции работают над `USize` — нативным для платформы словом битовых
полей, которое сочетается с универсальным интерфейсом `to_bits / from_bits`
протокола `BitfieldElement`. На любой 64-битной целевой платформе понижение в
LLVM побитово идентично `UInt64`; на 32-битных встраиваемых платформах `USize`
сужается до 32 бит, и операции следуют за ним.

```verum
mount core.sys.bitfield;

// --- Константа битовой ширины ----------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Операции над отдельными битами ----------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Операции с масками ----------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Операции с полями -----------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Таблица граничных случаев {#boundary-table}

Пусть `N = USIZE_BITS`. Каждая операция над полем выносит граничные случаи за
пределы горячего пути, так что вызов является тотальным на всём диапазоне
`0..=N` независимо от особенностей набора инструкций хоста.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (нет поля, нет изменений) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (полная ширина) | `value` (полное чтение насквозь) | `bits` (полная перезапись) | `!0` (все единицы) |

Вынесение случая `width >= USIZE_BITS` существует потому, что LLVM определяет
`shl ?, N` как ядовитое значение (poison), когда `N >= bit_width`; на x86_64
аппаратура дополнительно маскирует счётчик сдвига до `N-1`, выдавая `1 << 0 = 1`
вместо «все единицы». Без этого вынесения выражение на горячем пути
приводило бы к неопределённому поведению на границе; с ним каждый вызов
определён.

#### Алгебраические законы {#algebraic-laws}

Каждая операция несёт алгебраический контракт:

| Операция | Закон |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Идемпотентность**: повторное применение с той же маской/индексом даёт тот же результат, что и однократное применение. |
| `toggle_bit` | **Самообратимость**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Полный цикл**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` для любых `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Непересекающееся объединение**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` при `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Независимость соседних полей**: оставляет каждый бит за пределами `[o, o + w)` без изменений. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` для любого `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (однобитовая форма — это форма с маской, специализированная до единичной маски). То же для `clear_bit` ↔ `clear_bits`. |

#### Контракты вызывающей стороны (НЕ проверяются во время выполнения) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  для операций *_bit
offset + width <= USIZE_BITS    для *_bits / extract / insert
width <= USIZE_BITS             для field_mask / extract / insert
```

Нарушение этих условий незаметно порождает ядовитое значение (LLVM poison)
лежащего в основе сдвига; последующие вычисления остаются определёнными, но
содержат мусор. Места вызова, генерируемые для `@bitfield`, доказывают эти
инварианты по окружающим аннотациям `@bits(N)`, поэтому проверки во время
выполнения были бы чистыми накладными расходами.

#### Пример — упакованный замер датчика {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16-битный упакованный замер: 4-битный канал | 12-битное значение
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

Эти протоколы лежат в основе типов, генерируемых компилятором для `@bitfield`
(см. атрибут `@bitfield` ниже):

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
`@bitfield`. У полей битового поля есть одно абсолютное ограничение: нельзя
брать их адрес (`&field` запрещено). Суммарное количество битов должно быть
выровнено по границам байтов (или используйте явный `@padding`).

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

Вспомогательные функции верификации времени компиляции (используются при
понижении `@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Открытые дефекты {#open-defects}

Набор тестов соответствия в `core-tests/sys/bitfield/` фиксирует дефекты
уровня языка, которые мешают набору полностью позеленеть во время выполнения;
для каждого из них заведена отдельная задача по реализации языка.

| № | Дефект | Статус |
|---|---|---|
| 1 | Межмодульная диспетчеризация свободных функций незаметно возвращала `Unit`/nil во время выполнения в интерпретаторе — это затрагивало каждое место вызова `mount X.{free_fn}` и `module.fn(args)`. | **закрыт** |
| 2 | `mount X.{public_const}` не регистрирует имя для генерации кода, поэтому межмодульный импорт `public const` сообщает о неопределённой переменной. Обходной путь: `mount X; X.CONST`. | частично — форма с голым монтированием работает; выборочная форма — нет |
| 3 | Параллельные реализации `UInt64` в `core.math.bits` ранее заставляли кодогенератор диспетчеризоваться в неверную реализацию при мономорфизации. **Устранено** путём сведения к единственному каноническому месту (`core.sys.bitfield`); закреплено в `regression_test.vr` для предотвращения повторного появления. | закрыт |
| 4 | Компиляция AOT может сообщать `undefined variable: <VariantName>` для голого варианта в выражении возврата стандартной библиотеки, например `resolution_for` в `core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr`. Квалификация варианта (`Resolution.RsSeconds`) является документированным обходным путём. | Открыт: типы возврата объявлений должны доходить до поиска вариантов в позиции выражения. |

Эти дефекты НЕ специфичны для `core.sys.bitfield` — это фундаментальные
пробелы уровня языка, которые каскадно проявляются в каждом модуле,
использующем межмодульные вызовы свободных функций. Закрытие любого из них
одновременно открывает покрытие во многих нижестоящих модулях.

### MMIO — ввод-вывод с отображением на память {#mmio-memory-mapped-i-o}

```verum
// Режим указывает, что разрешает оборудование, а не как упорядочен
// доступ — каждый доступ MMIO по построению является volatile.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister` параметризуется режимом, а не хранит его,
// и конструируется из адреса на этапе компиляции.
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
должны идти после чтения регистра. Используйте `volatile_store_release`, когда
предшествующие операции должны предшествовать записи в регистр. `core.sys.mmio`
также экспортирует `BarrierKind` для вызовов `barrier`. Текущая хостовая
реализация `barrier` имеет пустое тело.

### Прерывания {#interrupts}

`core.sys.interrupt.InterruptCell<T>` хранит одно значение. Синхронный обратный
вызов, переданный в `try_with`, получает владение этим значением и возвращает
`(replacement, result)`. Ячейка устанавливает замену и возвращает
`Result.Ok(result)`. Результат может заимствовать значение, предоставленное
вызывающей стороной независимо.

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

Рекурсивный вызов или другой вызывающий код, пытающийся обновить ту же ячейку,
немедленно получает `Result.Err(InterruptCellError.Busy)`. Если обратный вызов
раскручивается, охранник (guard) освобождает ячейку, и последующий доступ
возвращает `InterruptCellError.Poisoned`. Вызывающая сторона с исключительным
доступом к ячейке может использовать `get_mut()`, чтобы получить
`Result<&mut T, InterruptCellError>`.

`with_disabled` применяет то же обновление внутри `CriticalSection`. Его
охранник сохраняет и восстанавливает локальную маску прерываний на целевых
платформах, поддерживающих аппаратное маскирование прерываний. В хостовом
процессе этой маской управляет операционная система, а блокировка ячейки
сериализует обновления.

---

## Блокировка диапазонов байтов в файлах — `sys.locking` {#byte-range-file-locking-sys-locking}

Рекомендательная блокировка диапазонов байтов, типизированная и безопасная с
точки зрения возможностей. Оборачивает `fcntl(F_OFD_SETLK)` в Linux и macOS
и `LockFileEx` в Windows. Используется в [`core.database`](/ru/docs/stdlib/database)
для реализации 5-состоянийного протокола блокировки SQLite.

```verum
mount core.sys.locking.{LockRegion, FileLockKind, LockHandle, try_lock, unlock};

public type LockKind is Shared | Exclusive;     // нет варианта Unlock — unlock потребляет дескриптор
public type LockRegion is { start: Int, length: Int };  // length == -1 ⇒ до EOF
public type LockError is
      Conflict(owner_pid: Maybe<Int>)           // EAGAIN / EWOULDBLOCK
    | IoFailure(OSError);

public type affine LockHandle is { /* ... */ }; // RAII; должен быть потреблён
```

### Основная поверхность API {#core-surface}

```verum
public fn try_lock(fd: FileDesc, region: LockRegion, kind: LockKind)
    -> Result<LockHandle, LockError>;

public fn unlock(handle: LockHandle) -> Result<(), LockError>;

// Удобные функции для однобайтовых блокировок (SQLite PENDING_BYTE / RESERVED_BYTE)
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

Аннотация **affine** на `LockHandle` образует границу безопасности:
дескриптор можно перемещать, но нельзя копировать, а его удаление (drop) без
вызова `unlock` является ошибкой компиляции. Блокировка не может утечь на
нижележащем `fd`.

Рекомендательная на POSIX, обязательная на Windows. NFS не поддерживается —
`try_lock` на `fd` в NFS проявляется как `IoError(OSError)` вместо молчаливого
возврата «успеха».

## Надёжное сохранение при сбоях — `sys.durability` {#crash-safe-persistence-sys-durability-1}

Именованные реэкспорты примитивов долговечности из `sys.common`. Выделенный
модуль позволяет вызывающей стороне явно декларировать своё намерение в месте
импорта:

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| Функция | Поведение |
|---------|-----------|
| `full_fsync(fd)` | Linux: `fsync(fd)`. macOS: `fcntl(fd, F_FULLFSYNC)`. Windows: `FlushFileBuffers(handle)`. Возвращает управление только после того, как данные оказались на стабильном носителе — а не просто в страничном кэше ОС. |
| `sync_directory(path)` | Открыть каталог только для чтения, выполнить для него `fsync`, закрыть. Требуется в POSIX после `rename`/`unlink`/`creat`, чтобы изменение имени пережило потерю питания. Пустая операция в Windows (NTFS журналирует обновления каталогов синхронно). |

Используется [`core.database`](/ru/docs/stdlib/database) между сбросом фреймов
WAL и контрольной точкой; [`core.io.atomic_write`](/ru/docs/stdlib/io) для
шаблона переименования после записи; а также любыми файловыми кэшами.
Различие с `F_FULLFSYNC` критично на macOS — обычный `fsync()` в Darwin **не**
сбрасывает кэш записи диска.

---

## Контроль разрешений (`#12` / P3.2) {#permission-gating-12-p3-2}

Каждый интринсик сырого системного вызова (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) регистрируется с маркером
`IntrinsicHint.RequiresPermission`. Кодогенератор проверяет этот маркер,
чтобы вставить шлюз
`__permission_check(scope, target) -> Result<(), PermissionDenied>` перед
телом интринсика, так что контексты из списка запрета (изолированные скрипты,
подпрограммы с ослабленными возможностями) получают типизированный отказ
вместо молчаливого доступа к ресурсам ОС.

Маркер контролируется на уровне реестра интринсиков двумя закрепляющими
проверками:

- Каждый интринсик категории `Syscall` несёт эту подсказку; новые интринсики,
  добавленные без неё, громко падают на этапе построения реестра.
- Интринсики `Time`, `Platform` и `Logging`, которые несут `IoEffect`, НЕ ДОЛЖНЫ
  нести `RequiresPermission`. Контроль разрешений на них заставил бы каждый
  вызов `print()` и `monotonic_nanos()` проходить через маршрутизатор
  разрешений без какой-либо пользы для безопасности (нет целевых ресурсов,
  контролируемых вызывающей стороной).

Вставка проверки со стороны кодогенератора (с кэшированием по паре
`(scope, target)` для накладных расходов ≤ 2 нс в прогретом состоянии) —
это следующая фаза.

## Платформо-зависимые модули {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// Прямые системные вызовы (контролируются — все 7 несут IntrinsicHint.RequiresPermission)
unsafe fn syscall_raw(num: Int, a0..a5: Int) -> Int
unsafe fn syscall6(num: Int, a0..a5: Int) -> Int

// Общие обёртки
unsafe fn read(fd: Int, buf: *mut Byte, count: Int) -> Int
unsafe fn write(fd: Int, buf: *const Byte, count: Int) -> Int
unsafe fn close(fd: Int) -> Int
fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>
fn mprotect(addr: &unsafe Byte, len: USize, prot: Int32) -> Result<(), OSError>

// Процессы
fn getpid() -> Int           fn gettid() -> Int
fn exit(code: Int) -> !      fn exit_group(code: Int) -> !

// Синхронизация
unsafe fn futex_wait(uaddr: *mut Int32, expected: Int32, timeout: *const Timespec) -> Int
unsafe fn futex_wake(uaddr: *mut Int32, n: Int) -> Int

// Время
fn clock_gettime(clk_id: Int) -> Timespec
type Timespec is { tv_sec: Int64, tv_nsec: Int64 };

// Драйверы ввода-вывода
type IoUringDriver is { ... };
type EpollDriver   is { ... };

// Примитивы синхронизации (на основе futex)
type Thread  is { ... };
type Mutex   is { ... };
type Condvar is { ... };
type SpinLock is { ... };
```

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount sys.darwin;

// FFI libSystem.B
@extern("C") fn malloc(size: Int) -> *mut Byte
@extern("C") fn free(ptr: *mut Byte)
@extern("C") fn read(fd: Int, buf: *mut Byte, n: Int) -> Int

// Mach
type mach_port_t = UInt32;
fn mach_task_self() -> mach_port_t
fn mach_vm_allocate(task, addr, size, flags) -> KernReturn
fn mach_vm_deallocate(task, addr, size) -> KernReturn
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Стандартные потоки Windows разрешают `FileDesc.STDIN`, `FileDesc.STDOUT` и
`FileDesc.STDERR` с помощью `GetStdHandle`. Остальные файловые дескрипторы
хранят свои существующие дескрипторы Win32. Синхронное чтение и запись передают
байтовый буфер в `ReadFile` или `WriteFile` и сообщают количество байтов,
которое возвращает Windows. Чтение, встретившее конец файла или разорванный
канал, возвращает ноль байтов.

`core.sys.windows.kernel32` импортирует `GetStdHandle`, `GetLastError`,
`ReadFile` и `WriteFile` из `kernel32.dll` с системным соглашением о вызовах.
Он также объявляет API файлов и виртуальной памяти, такие как `CreateFileW`,
`VirtualAlloc` и `VirtualFree`. Нативные файловые API, такие как
`NtCreateFile`, объявлены в `core.sys.windows.ntdll`. Драйвер портов завершения
ввода-вывода Windows доступен как `core.sys.windows.IocpDriver`.

---

## Альтернативные среды выполнения {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// Стековый аллокатор (без кучи)
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // сброс к метке

// Заглушки async (синхронная прослойка)
// async {...}.await   компилируется в блокирующее выполнение
```

### `no_runtime` (`@cfg(runtime = "no_runtime")`) {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// Все операции с кучей возвращают None / ошибку
// Async выпиливается на этапе компиляции
// Используется для старта ядра, загрузчиков
```

---

## Перекрёстные ссылки {#cross-references}

- **[mem](/ru/docs/stdlib/mem)** — `os_alloc` питает сегментный аллокатор.
- **[io](/ru/docs/stdlib/io)** — файловые операции вызывают `sys.file_ops`.
- **[net](/ru/docs/stdlib/net)** — TCP/UDP использует `sys.net_ops` и движок ввода-вывода.
- **[async](/ru/docs/stdlib/async)** — исполнитель использует движок ввода-вывода для проверки готовности.
- **[интринсики → среда выполнения](/ru/docs/stdlib/intrinsics)** — низкоуровневые интринсики времени, TLS и системных вызовов.
