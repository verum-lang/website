---
sidebar_position: 3
title: sys
description: "Начальная загрузка ядра V-LLSI: прямые системные вызовы, движок ввода-вывода и платформенные абстракции."
status: partial
locale: "ru"
canonicalId: "stdlib/sys"
canonicalSha256: "adade1e67479ac63"
slug: "/ru/docs/stdlib/sys"
---

# `core.sys` — начальная загрузка ядра V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` — это самый низкоуровневый интерфейс ОС, используемый более
высокоуровневыми модулями, такими как `io`, `net`, `async` и `mem`.

**V-LLSI** = Verum Low-Level System Interface (низкоуровневый системный
интерфейс Verum). Границы его генерируемой AOT-среды выполнения:

- **Linux**: прямые инструкции `syscall` через `syscall6`.
- **macOS**: стабильный ABI Apple через `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: стековый аллокатор, без системных вызовов, заглушки для асинхронности.

Это требования к генерируемому коду, а не утверждение, что каждый текущий
AOT-путь уже соответствует им. Хост-интерпретатор может использовать libc
и системные библиотеки при соблюдении переносимости CLI и согласованности
семантики API. Подробнее см. [Статус AOT без libc и граница совместимости с хостом](/ru/docs/architecture/no-libc-architecture).

Большинство пользовательского кода никогда не импортирует `sys` напрямую.
Эта страница предназначена для авторов сред выполнения, разработчиков
драйверов и инженеров ядра.

| Область | Файлы |
|---|---|
| Общие типы | `common.vr` |
| Сырые привязки системных вызовов | `core/intrinsics/runtime/os.vr` (каноническое расположение после миграции; `core/sys/raw.vr` больше не существует). |
| Обёрнутые операции | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (каждая монтирует сырые интринсики из `core.intrinsics.runtime.os.{...}`). |
| Абстракция ввода-вывода | `io_engine.vr` |
| Инициализация | `init.vr` |
| Сигналы | `signal.vr` |
| Управление оборудованием | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Блокировка диапазонов байтов файла | `locking/mod.vr` (аффинный RAII-дескриптор `LockHandle`) |
| Отказоустойчивое сохранение | `durability.vr` (`full_fsync`, `sync_directory`) |
| Альтернативные среды выполнения | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (загрузчик карт и программ eBPF на чистом Verum напрямую поверх `SYS_BPF`, `SYS_PERF_EVENT_OPEN` и `SYS_IOCTL`). Поддерживает как x86_64, так и aarch64 — архитектурно-зависимые номера системных вызовов находятся в `arch.vr` и реэкспортируются через `syscall.vr`; устаревшие системные вызовы только для x86_64 (`open`, `stat`, `mkdir`, …) защищены условием `@cfg(target_arch="x86_64")`, а переносимые варианты `*at` (`openat`, `newfstatat`, `mkdirat`, …) доступны на обеих архитектурах. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Поддержка платформ {#platform-coverage}

`core.sys` — это самый нижний слой библиотеки: тонкие обёртки над
операционной системой, разделённые по платформам. Доступный функционал
зависит от целевой платформы сборки, и различия между платформами
достаточно велики, чтобы учитывать их заранее.

:::caution{title="Покрытие зависит от конкретного модуля и целевой платформы"}

Таблица ниже суммирует зафиксированные аудиты модулей; она не является
свежей кроссплатформенной перепроверкой. Изучайте каждую строку вместе со
страницей соответствующего модуля и связанным аудитом. Успешное прохождение
набора тестов интерпретатора не доказывает поддержку нативного режима или
Windows. В частности:

* Файловый слой Windows не завершён. Например, `core.io.file` выбирает
  константы позиционирования файлов Windows, но по-прежнему зависит от
  файловых операций, для которых отсутствуют реализации под Windows.
  В Windows есть итератор каталогов и привязки для широких путей. Их
  поведение во время выполнения на Windows остаётся непроверенным.
  Подробнее см. [Файловый ввод-вывод](./io.md).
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

### Константы {#constants}

```verum
const PAGE_SIZE: Int = 4096;                 // или 16384 на aarch64
const PAGE_SHIFT: Int = 12;
const MAX_CONTEXT_SLOTS: Int = 32;
const CONTEXT_STACK_DEPTH: Int = 256;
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
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC на macOS, fdatasync на Linux
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Рекомендательные блокировки диапазонов байтов файла (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Криптографическая случайность — getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Все обёртки несут `IntrinsicHint.RequiresPermission`; проверка полномочий
является ответственностью вызывающей стороны (обычно через
`sys.permissions`). Ошибки представляют собой **типизированный `OSError`**
с сырым значением errno и локализованным сообщением.

## Выравнивание по границам страниц {#page-alignment}

```verum
fn page_align_up(x: Int) -> Int
fn page_align_down(x: Int) -> Int
fn is_page_aligned(x: Int) -> Bool
```

---

## Память ОС {#os-memory}

Прямой вызов `mmap` / `VirtualAlloc` (в обход CBGR — ссылок с поколениями и полномочиями):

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

Эти функции обеспечивают работу сегментного аллокатора в `mem`.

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

Связывание в интерпретаторе было замкнуто в этой ветке — до исправления
каждый перечисленный выше сырой интринсик возвращал константу 0/nil,
оставляя арену контекста V-LLSI полностью неактивной на Уровне 0. Отчёт о
соответствии см. в `core-tests/sys/context_ops/audit.md`.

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
    | Close { fd: Fd }              // Fd, а не ValidFd — может быть уже закрыт
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 };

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

:::caution{title="Пока не работает на Уровне 0"}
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
считайте поведение во время выполнения непроверенным, пока этот блок
предупреждения не исчезнет.
:::

---

## Блокировки диапазонов байтов файла — `sys.locking` {#byte-range-file-locks-sys-locking}

Высокоуровневая типизированная обёртка вокруг платформенных примитивов
`fcntl` / `LockFileEx` в `sys.common`. Пользовательский интерфейс выражает
жизненный цикл через аффинный `LockHandle`, который поглощает своего
получателя в `.unlock()` — освобождение без явной разблокировки также
безопасно (обрабатывается через `Drop`).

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

5-состояний протокол блокировки SQLite (SHARED / RESERVED / PENDING /
EXCLUSIVE) построен поверх этих примитивов в
`core.database.sqlite.native.l0_vfs.locking`. Рекомендательные на POSIX;
обязательные на Windows; NFS не поддерживается.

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

Варианты ошибки называют подсистему, запуск которой не удался, каждый с
полем `reason` — вариантов `InvalidConfig` или `PlatformError` здесь нет.
Функция `panic_impl` никогда не возвращает управление.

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
реализована в `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs:1492-1514`
(интерпретатор / Уровень 0) и `crates/verum_codegen/src/llvm/platform_ir.rs:15605-15732`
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

### Соответствие и открытые дефекты {#conformance-open-defects}

Текущее число зелёных тестов и блокирующие дефекты см. в
[таблице статусов модулей ниже](#module-status). Арифметический API
(`SysTimeOpsDuration.from_*` / `as_*` / `zero`) стабилен как в
интерпретаторе, так и в AOT. Все API, обращающиеся к часам
(`SysTimeOpsInstant.now`, `sleep_*`, `wall_clock_ms`), в настоящее время
ограничены дефектом распространения монтирования интринсиков, выявленным
набором тестов этого модуля и разобранным в `core-tests/sys/time_ops/audit.md`.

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
знали, на что можно полагаться сегодня, а что всё ещё находится в работе.
Статус представляет собой таблицу истинности по API-интерфейсу модуля,
проверяемому набором `core-tests/sys/<module>/` как под `verum test --interp`
(интерпретатор VBC Уровня 0), так и под `verum test --aot` (LLVM AOT Уровня 2).

| Статус | Значение |
|---|---|
| **complete** | Всё, чего требует **stable**, плюс планка покрытия, которую реестр соответствия задаёт для высшей оценки: алгебраические законы закреплены тестами свойств, проверена интеграция между модулями стандартной библиотеки, а результаты аудита модуля применены или маршрутизированы. Модуль **stable** переходит в **complete**, когда эти требования выполнены — эти два статуса не являются синонимами. |
| **stable** | Каждый открытый метод проверен тестами соответствия. Алгебраические законы закреплены исчерпывающими тестами свойств или тестами на большой области определения. Интеграция между модулями стандартной библиотеки подтверждена. Интерпретатор и AOT согласуются на каждом тесте. Безопасно полагаться в продакшене. |
| **partial** | Подмножество открытого API проверено тестами соответствия. Остальная часть проверяется в `regression_test.vr` с помощью тестов `@ignore` (или тестов-обходов), фиксирующих конкретные дефекты, блокирующие покрытие. Непроигнорированная поверхность API безопасна; всё остальное документируется по каждому модулю в разделе «Открытые дефекты». |
| **regression-only** | Модуль заблокирован вышестоящими дефектами стандартной библиотеки или уровня языка. Тесты открытого API пока не проходят — существуют только регрессионные тесты с `@ignore`, фиксирующие характер ошибок. Избегайте использования в продакшене до повышения статуса. |
| **undocumented** | Документация в этом справочнике авторитетна, но модуль ещё не прошёл через набор соответствия `core-tests/`. Текущая страница представляет собой снимок исходного кода по мере возможности; она может расходиться с поведением во время выполнения. |
| **unverified** | Набор соответствия не запускался для этого модуля, поэтому ничто в его строке не является измерением. Отличие от **undocumented**: модуль ВКЛЮЧЁН в `core-tests/`, но с момента проверки активности, начавшей требовать результат, ни одного результата зафиксировано не было. |

| Модуль | Статус | Набор соответствия |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — покрыта поверхность уровня типов: `PAGE_SIZE`, вспомогательные функции выравнивания страниц, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysContextError`, `FcntlLockKind` и семейства констант `ACCESS_*` / `SEEK_*` / `F_*LCK`, а также ограничения слотов контекста. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — модульные, основанные на свойствах и регрессионные наборы покрывают каждый псевдоним C ABI (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`), проходящий полный цикл через кортежное конструирование нового типа, а также сигнальные значения `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — покрыты модульный, основанный на свойствах, интеграционный и регрессионный наборы. Набор тестов свойств проверяет операции над отдельным битом, маской, маской поля и циклы извлечения-вставки. Вызов свободной функции через границу модуля здесь возвращает реальное значение, чего не было ранее. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — пять вариантов `BarrierKind` и их диспетчеризация, `compiler_barrier`/`dmb`, законы битовых полей `MemoryFlags` (однобитовые степени двойки, попарная непересекаемость, OR даёт объединение, идемпотентность OR с самим собой) и `MemoryRegion.end`/`.contains` на начале, середине, исключённом конце и ниже начала — всё зелёное под `--interp`. Половина, связанная с `BarrierKind`, до недавнего времени работала незаметно неверно, и важно знать как именно: `match`, ни одна ветка которого не срабатывала, проваливался в ПОСЛЕДНЮЮ ветку, поэтому проверка, конструировавшая только один вариант, проходила. Сейчас фиксация проверяет пару — одно и то же значение против своей ветки в начале и против своей ветки в конце — потому что только такая пара отличает настоящее сопоставление тега от проваливания. Константы `MemoryFlags` и использующие их вспомогательные функции `MemoryRegion` остаются заблокированными пробелом проверщика типов `TypeName.CONST.0`, тем же самым, с которым сталкивается `FileDesc.STDIN`. `MmioRegister<T, MODE>` и призрачное состояние `VerifiedRegister` отложены: им нужна реальная тестовая среда с отображением в память. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` поддерживает неблокирующие обновления состояния, исключительные заимствования и обнаружение неудачного обновления. Хостовая `CriticalSection` оставляет маску аппаратных прерываний под управлением ОС. [Набор соответствия для прерываний](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — арифметический API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) зелёный как в интерпретаторе, так и при опережающей компиляции, а API часов (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) стал зелёным после исправления, заменившего жёстко заданную зависимость на реальное распространение. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — битовые шаблоны `OpenMode` (read=0 / write=0x301 / append=0x409 / create=0x241 / read_write=2) и пути возврата сигнальных ошибок (отсутствующий путь → None / -1 / false) закреплены сквозными тестами. Устаревший `mount super.raw.*` (указывавший на удалённый после миграции `core/sys/raw.vr`) заменён каноническим `mount core.intrinsics.runtime.os.{__file_*_raw}`. До исправления каждый вызов `__file_*_raw` незаметно компилировался в мягкую заглушку-панику. Полный цикл успешного пути (запись → чтение того же содержимого) отложен в интеграционный набор с временным каталогом. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — покрыты канонические имена `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, избегающие затенения `core.net.*`), цикл передачи дескриптора fd и возврат `None` из `connect` на немаршрутизируемых портах. Полноценный обмен через живые сокеты остаётся отложенным до появления пары тестовых стендов. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — закреплены эквивалентность `ProcessExitStatus.success ↔ code==0`, короткое замыкание при недействительном fd у `Child` и согласованность `args`/`arg_count`. То же архитектурное исправление. Успешный путь `spawn` / `run` отложен (требуется переносимая для CI фикстура). |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — модульный, основанный на свойствах, интеграционный и регрессионный наборы. Конструирование записи `SpawnResult` и тождественность проекции каждого поля по 8 конфигурациям захвата (тройки `2^3 Bool`); непересекаемость сигнального значения `-1` fd с действительными fd; трихотомия pid `fork(2)` через пользовательский АТД `ForkOutcome`; итерация по флоту `SpawnResult × List<SpawnResult>`, воронка ошибок `Result<SpawnResult, Text>`, диспетчеризация по 4 вариантам `CaptureMode` и подъём в `Maybe<SpawnResult>`. Поверхность живых системных вызовов (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) и путь Windows отложены. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, полный цикл `tls_set`/`tls_get`, тройка DI `context_provide`/`context_get`/`context_end` и отслеживание `defer_depth` закреплены сквозными тестами и проходят под `--interp`. Полный цикл проверяется для обеих полярностей: слот, записанный через обёртку, читает обратно своё значение, а слот, в который ничего не записывалось, по-прежнему читается как отсутствующий. Вторая половина важна потому, что раньше вся эта поверхность была пустой операцией для вызывающих: значение записывалось в кадр стека обёртки стандартной библиотеки, вызвавшей интринсик, а не в область видимости, где пользователь написал вызов, поэтому возврат из `tls_set` отбрасывал его. Контекст, записанный через этот интерфейс, теперь живёт до тех пор, пока не будет явно завершён или перезаписан, что соответствует поведению платформенной таблицы слотов TLS в AOT, где возврат из функции не очищает слот. Вызов колбэка `defer_execute` остаётся отложенным на Уровень 1: интерпретатору пришлось бы синтезировать косвенный вызов для произвольного указателя `fn(Int) -> Int`. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — интерпретатор macOS доставляет реальные сигналы в колбэки процесса и ограниченные областью видимости регистрации. Нативный исполняемый файл macOS также поддерживает игнорируемые реакции и реакции по умолчанию. [Обработка сигналов](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — закреплены 5 вариантов `FsEventKind` (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`), реализация `Clone` и полный цикл записи `FsEvent`. Интеграционный набор добавляет исчерпывающую диспетчеризацию по 5 вариантам, предикат `is_content_mutation` (`Created`/`Modified`/`Deleted` против `Renamed`/`AttribChanged`), свёртку `events.iter().filter(content_mutation).count()` над `List<FsEvent>` и тождественность сопоставления с образцом вариантов. `FsWatcher.new()` / `add` / `remove` / `wait` НЕ покрыты, и причина не в отсутствии фикстуры: `FsWatcher.new()` паникует в интерпретаторе из-за неразрешённой межмодульной заглушки ещё до обращения к файловой системе. Измерено; см. блок предупреждения выше. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — сквозными тестами закреплены кольцевая алгебра `EngineDuration` (масштабирование `from`/`as`, сложение/вычитание с насыщением, законы тождества), разбиение `Fd` (`valid ↔ raw >= 0`), `Fd.INVALID = -1` и запись `TimeSpec`. Интеграционный набор добавляет ограничение `saturating_add` на `MAX`, полный цикл `EngineDuration ↔ TimeSpec` для составных субсекундных значений, воронку `Fd × Maybe open(2)`, шаблон вычисления максимума `EngineDuration` через `fold` по `List` и подъём `TimeSpec` через сопоставление с образцом `Maybe`. Полный цикл протокола `IOEngine`, 18 вариантов `CompletionOp`, валидация уточнений `Port`/`BoundPort` и `RawSocketAddr` V4/V6 отложены. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — закреплены 6 вариантов `InitError` (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`), законы `Eq` (рефлексивность / симметричность / учёт полезной нагрузки) и содержимое `.message`. `verum_init` / `verum_shutdown` / `panic_impl` отложены (время начальной загрузки и завершения работы; вне области внутрипроцессных тестов). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — именованные по намерению реэкспорты (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) разрешаются через цепочку `public mount core.sys.common.X`. Воронка ошибок (`Result<(), OSError>` на недействительном fd) закреплена для `full_fsync` + `data_only_fsync` с перебором недействительных fd. Полный цикл успешного пути и байтовые срезы CBGR для `pread`/`pwrite`/`sync_directory` отложены. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — покрыты контракты данных `FileLockKind`, `LockRegion` и `LockError`. Законы областей включают рефлексивность, симметричность, непересекаемость, смежность, однобайтовое перекрытие и сигнальное значение `-1` для EOF. Живые циклы `try_lock`/`unlock` требуют фикстуру fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — канонические значения BSD errno (`EAGAIN=35`, `EWOULDBLOCK` как псевдоним, универсальный `ENOENT=2`), предикаты-классификаторы с непересекаемостью и тотальные проверки над `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — константы POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), алгебра степеней двойки `PROT_*`, разбиение `SEEK` и флаги Darwin (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`). Живой FFI отложен. |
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
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 21u. Зонтичная достижимость и сохранение значений по 8 подмодулям Windows — каждый документированный реэкспорт (`NtStatus` + `STATUS_*` / константы `Handle` `kernel32` + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / константы TLS / лестница масштабов времени / каталог расхождений winsock с POSIX) разрешается во время компиляции и выдаёт ожидаемое значение во время выполнения. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — модульный, основанный на свойствах, интеграционный и регрессионный наборы. Арифметика указателя `StackAllocator` (округление выравнивания, последовательные выделения, сигнальное значение OOM возвращает 0, семантика сброса) + инвариант `used() + remaining() == capacity()` + монотонное убывание `remaining` + контракт выравнивания относительно базы буфера + фиксация класса дефектов, при котором OOM НЕ сдвигает смещение. Инварианты пустого/полного/длины `RingBuffer` для положительной и нулевой ёмкостей. Исчерпывающая диспетчеризация по 3 вариантам `PanicAction`. Интеграция: воронка OOM `Maybe<Int>` + шаблон таблицы структур загрузчика + сосуществование двух независимых аллокаторов + сбор указателей в возрастающем порядке в `List<Int>`. Энергонезависимый MMIO push/pop и пути, защищённые `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / пользовательский обработчик), отложены в `vcs/specs/L0-critical/embedded/`. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — модульный, основанный на свойствах, интеграционный и регрессионный наборы. Тождественность `block_on` на границах `Int`/`Text`/`Bool`/`Int.max`/`Int.min`; тождественность линейного выполнения `spawn_sync` на 3 формах функций; двухсостоятельный жизненный цикл `SyncChannel<T>` (`Empty → Full(T) → Empty`) + отправка в `Full` сохраняет существующее значение (фиксация класса дефектов) + приём из `Empty` возвращает `None` + чередование за N циклов возвращает в `Empty`; проверка сохранения полезной нагрузки `NoOpMutex<T>` по области `Int` + блокировка/разблокировка сохраняет значение. Интеграция: конвейер производитель/потребитель `SyncChannel`, вычерпывающий `List<Int>` в аккумулятор и собирающий полученные элементы обратно в `List`, а также шаблон повторной передачи из 8 циклов; пользовательская запись полезной нагрузки `NoOpMutex<IntPair>`. Проверка режима сборки `@cfg(runtime="none")` и отклонение `select!`/каналов во время компиляции отложены в `vcs/specs/L0-critical/`. |
| `mod.vr` (зонтик)  | **complete** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — модульный, основанный на свойствах, интеграционный и регрессионный наборы. Законы эквивалентности путей: `PAGE_SIZE ↔ common.PAGE_SIZE` / `MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS` / `CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH` / `USIZE_BITS ↔ bitfield.USIZE_BITS`. Инварианты констант (`PAGE_SIZE` положительная, степень двойки и ≥ 4096; `MAX_CONTEXT_SLOTS` положительная и степень двойки; `USIZE_BITS` кратна байту и ≥ 32). Сохранение тождественности типов через зонтичный и прямые пути подмодулей для `OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `MemoryOrdering`, `MapFlags`. Условные реэкспорты по платформам (`linux`/`darwin`/`windows`) и зонтичное монтирование `@cfg(runtime=*)` отложены в платформенные спецификации vcs. |

---

## Битовые поля и MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — примитивы работы с битами {#core-sys-bitfield-bit-manipulation-primitives}

> **Статус: regression-only**.
>
> Восемь свободных функций плюс `field_mask` и `USIZE_BITS` размещены в
> `core/sys/bitfield.vr` и проходят через реэкспорт `bitfield.{...}` в
> `core/sys/mod.vr`. Реализация имеет пометки `pure`, `@inline(always)` и
> не содержит ветвлений, кроме задокументированных границ `width == 0` /
> `width >= USIZE_BITS` — при мономорфизации каждый вызов сворачивается в
> одну-две инструкции ЦП и подлежит свёртке констант, если аргументы
> известны на этапе компиляции.
>
> Набор соответствия имеет статус **complete** — дефект диспетчеризации
> свободных функций через границы модулей закрыт (см.
> [core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md)).
> Модульный, основанный на свойствах, интеграционный и регрессионный
> наборы полностью зелёные под `--interp`.
>
> **AOT:** два специфичных для AOT дефекта компилятора, блокировавшие
> модуль битовых полей под `verum test --aot`, были закрыты — **D1**
> (`AOT-UMBRELLA-REEXPORT-1`): свободные функции битовых полей
> реэкспортируются через зонтик `core.sys`, и строгая (AOT) компиляция
> не могла разрешить `mount core.sys.{extract_bits}` (`E100 unbound variable`);
> и **D7** (`AOT-NOT-USIZE-1`): побитовое НЕ `!mask` над `USize` отклонялось
> проверщиком типов. Оба дефекта исправлены в `verum_types`
> (см. defect-class-catalogue §21/§22 — репозиторий verum, `docs/architecture/defect-class-catalogue.md`).
> Гистограмма сбоев AOT сократилась примерно с 2000 ошибок `unbound` + 147 `NOT`
> до нуля ошибок этих классов; полноценный устойчивый зелёный прогон AOT
> ожидает стабильной сборочной среды.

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

#### Открытые дефекты {#open-defects}

Набор соответствия в `core-tests/sys/bitfield/` фиксирует три дефекта
уровня языка, мешающие набору стать зелёным во время выполнения; у
каждого есть собственная задача в треке реализации языка.

| # | Дефект | Статус |
|---|---|---|
| 1 | Диспетчеризация свободных функций через границы модулей незаметно возвращала `Unit`/nil во время выполнения под интерпретатором — это затрагивало каждую точку вызова `mount X.{free_fn}` и `module.fn(args)`. | **закрыт** |
| 2 | `mount X.{public_const}` не регистрирует имя для кодогенерации, поэтому межмодульный импорт `public const` сообщает о неопределённой переменной. Обходной путь: `mount X; X.CONST`. | частичный — форма с голым монтированием работает; выборочная форма не работает |
| 3 | Параллельные реализации `UInt64` в `core.math.bits` ранее заставляли кодогенерацию выполнять диспетчеризацию в неверную реализацию при мономорфизации. **Устранено** сведением к единственному каноническому месту (`core.sys.bitfield`); закреплено в `regression_test.vr` для предотвращения повторного появления. | закрыт |
| 4 | AOT-компиляция может сообщать `undefined variable: <VariantName>` для голого варианта в выражении возврата стандартной библиотеки, например `resolution_for` в `core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr`. Квалификация варианта (`Resolution.RsSeconds`) является документированным обходным путём. | Открыт: типы возврата объявлений должны доходить до поиска вариантов в позиции выражения. |

Эти дефекты НЕ специфичны для `core.sys.bitfield` — это фундаментальные
пробелы уровня языка, которые каскадно проявляются в каждом модуле,
использующем межмодульные вызовы свободных функций. Закрытие любого из
них открывает покрытие сразу во многих нижестоящих модулях.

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
получить `Result<&mut T, InterruptCellError>`.

`with_disabled` применяет то же обновление внутри `CriticalSection`. Его
охранник сохраняет и восстанавливает локальную маску прерываний на целевых
платформах, реализующих аппаратное маскирование прерываний. В хостовом
процессе этой маской управляет операционная система, а блокировка ячейки
сериализует обновления.

---

## Блокировка диапазонов байтов файла — `sys.locking` {#byte-range-file-locking-sys-locking}

Рекомендательная блокировка диапазонов байтов, типизированная и безопасная
по полномочиям. Оборачивает `fcntl(F_OFD_SETLK)` на Linux и macOS и
`LockFileEx` на Windows. Используется в [`core.database`](/ru/docs/stdlib/database)
для реализации 5-состояний протокола блокировки SQLite.

```verum
mount core.sys.locking.{LockRegion, FileLockKind, LockHandle, try_lock, unlock};

public type LockKind is Shared | Exclusive;     // нет варианта Unlock — unlock поглощает
public type LockRegion is { start: Int, length: Int };  // length == -1 ⇒ до EOF
public type LockError is
      Conflict(owner_pid: Maybe<Int>)           // EAGAIN / EWOULDBLOCK
    | IoFailure(OSError);

public type affine LockHandle is { /* ... */ }; // RAII; должен быть поглощён
```

### Базовый API {#core-surface}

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

Аннотация **affine** на `LockHandle` образует поверхность безопасности:
дескриптор можно перемещать, но нельзя копировать, а удаление (drop) без
вызова `unlock` является ошибкой компиляции. Блокировка не может утечь на
нижележащем fd.

Рекомендательные на POSIX, обязательные на Windows. NFS не поддерживается —
`try_lock` на fd в NFS проявляется как `IoError(OSError)`, а не молча
возвращает «успех».

## Отказоустойчивое сохранение данных — `sys.durability` {#crash-safe-persistence-sys-durability-1}

Именованные реэкспорты примитивов отказоустойчивого сохранения внутри
`sys.common`. Отдельный модуль позволяет вызывающим объявлять своё
намерение прямо в месте импорта:

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| Функция | Поведение |
|----------|-----------|
| `full_fsync(fd)` | Linux: `fsync(fd)`. macOS: `fcntl(fd, F_FULLFSYNC)`. Windows: `FlushFileBuffers(handle)`. Возвращается только после того, как данные окажутся на стабильном носителе — а не только в кэше страниц ОС. |
| `sync_directory(path)` | Открыть каталог только для чтения, выполнить `fsync`, закрыть. Требуется в POSIX после `rename`/`unlink`/`creat`, чтобы изменение имени пережило потерю питания. Пустая операция в Windows (NTFS журналирует обновления каталогов синхронно). |

Используется в [`core.database`](/ru/docs/stdlib/database) между сбросом
кадров WAL и контрольной точкой; в [`core.io.atomic_write`](/ru/docs/stdlib/io)
для шаблона переименования после записи; в любых файловых кэшах.
Различие `F_FULLFSYNC` важно на macOS — обычный `fsync()` в Darwin **не**
сбрасывает кэш записи диска.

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

Вставка проверки на стороне кодогенерации (с кэшированием по парам
`(scope, target)` для тёплых накладных расходов ≤ 2 нс) относится к
следующему этапу.

## Платформенно-зависимые модули {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// Прямые системные вызовы (контролируются разрешениями — все 7 несут IntrinsicHint.RequiresPermission)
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

// Примитивы синхронизации (на базе futex)
type Thread  is { ... };
type Mutex   is { ... };
type Condvar is { ... };
type SpinLock is { ... };
```

#### Загрузчик Linux eBPF на чистом Verum (`sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `program.vr`, `map.vr`, `error.vr`) реализует
загрузку программ Linux eBPF, операции CRUD над картами (`lookup` / `update` /
`delete`) и присоединение (XDP, TC, сокетный фильтр, tracepoint, kprobe и
cgroup) непосредственно на чистом Verum поверх сырых системных вызовов
`SYS_BPF`, `SYS_PERF_EVENT_OPEN` и `SYS_IOCTL`, соответствующих UAPI
`<linux/bpf.h>` для x86_64 и aarch64 — без libc и без C/C++-прослоек.

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount sys.darwin;

// FFI к libSystem.B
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

---

## Альтернативные среды выполнения {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// Стековый аллокатор (без кучи)
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // сбросить до метки

// Заглушки асинхронности (синхронная прослойка)
// async {...}.await   компилируется в блокирующее выполнение
```

### `no_runtime` (`@cfg(runtime = "no_runtime")`) {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// Все операции с кучей возвращают None / ошибку
// Асинхронность откомпилирована прочь
// Используется при запуске ядра, в загрузчиках
```

---

## Перекрёстные ссылки {#cross-references}

- **[mem](/ru/docs/stdlib/mem)** — `os_alloc` питает сегментный аллокатор.
- **[io](/ru/docs/stdlib/io)** — файловые операции вызывают `sys.file_ops`.
- **[net](/ru/docs/stdlib/net)** — TCP/UDP использует `sys.net_ops` и движок ввода-вывода.
- **[async](/ru/docs/stdlib/async)** — исполнитель использует движок ввода-вывода для проверки готовности.
- **[интринсики → runtime](/ru/docs/stdlib/intrinsics)** — низкоуровневые интринсики времени, TLS и системных вызовов.
