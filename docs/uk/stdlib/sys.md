---
sidebar_position: 3
title: sys
description: Початкове завантаження ядра V-LLSI — прямі системні виклики, рушій введення-виведення, платформні абстракції.
status: partial
locale: "uk"
canonicalId: "stdlib/sys"
canonicalSha256: "adade1e67479ac63"
slug: "/uk/docs/stdlib/sys"
---

# `core.sys` — початкове завантаження ядра V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` — це найнижчорівневіший інтерфейс ОС, який використовують високорівневіші модулі,
такі як `io`, `net`, `async` і `mem`.

**V-LLSI** = Verum Low-Level System Interface (низькорівневий системний інтерфейс Verum). Його межі для генерованого AOT-середовища виконання такі:

- **Linux**: прямі інструкції `syscall` через `syscall6`.
- **macOS**: стабільний ABI Apple через `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: стековий алокатор, без системних викликів, заглушки для async.

Це вимоги до згенерованого коду, а не твердження, що кожен поточний AOT-шлях їм відповідає. Хост-інтерпретатор може використовувати libc або системні бібліотеки за умови переносимості CLI та узгодженої семантики API. Див.
[стан AOT без libc і межа сумісності з хостом](/uk/docs/architecture/no-libc-architecture).

Більшість користувацького коду ніколи не імпортує `sys` безпосередньо. Ця сторінка призначена для авторів середовища виконання, розробників драйверів та інженерів ядра.

| Область | Файли |
|---|---|
| Загальні типи | `common.vr` |
| Сирі прив'язки системних викликів | `core/intrinsics/runtime/os.vr` (канонічне місце після міграції; `core/sys/raw.vr` більше не існує). |
| Обгорнуті операції | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (кожен монтує сирі інтринсики з `core.intrinsics.runtime.os.{...}`). |
| Абстракція введення-виведення | `io_engine.vr` |
| Ініціалізація | `init.vr` |
| Сигнали | `signal.vr` |
| Керування апаратурою | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Блокування діапазонів байтів у файлах | `locking/mod.vr` (афінний RAII-тип `LockHandle`) |
| Надійне щодо збоїв збереження | `durability.vr` (`full_fsync`, `sync_directory`) |
| Альтернативні середовища виконання | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (завантажувач карт і програм eBPF чистою мовою Verum безпосередньо поверх `SYS_BPF`, `SYS_PERF_EVENT_OPEN` та `SYS_IOCTL`). Підтримує як x86_64, так і aarch64 — архітектурно-залежні номери системних викликів містяться в `arch.vr` і реекспортуються з `syscall.vr`; застарілі системні виклики лише для x86_64 (`open`, `stat`, `mkdir`, …) обмежені `@cfg(target_arch="x86_64")`, тоді як переносимі варіанти `*at` (`openat`, `newfstatat`, `mkdirat`, …) доступні на обох архітектурах. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Покриття платформ {#platform-coverage}

`core.sys` — це найнижчий шар бібліотеки: тонкі обгортки над операційною системою, розмежовані за платформами. Те, що доступно вам, залежить від цільової платформи збирання, і розрив між платформами достатньо великий, щоб його враховувати під час планування.

:::caution{title="Покриття залежить від модуля та цільової платформи"}

Наведена нижче таблиця підсумовує зафіксовані аудити модулів; це не є свіжою кросплатформною повторною валідацією. Читайте кожен рядок разом зі сторінкою відповідного модуля та пов'язаним аудитом. Успішне проходження набору тестів в інтерпретаторі не доводить підтримку нативного AOT чи Windows. Зокрема:

* Файловий шар Windows є неповним. Наприклад, `core.io.file` вибирає константи позиціювання файлів Windows, але досі залежить від файлових операцій, які не мають реалізацій для Windows. Windows має ітератор каталогів і прив'язки для широких шляхів. Їхня поведінка під час виконання у Windows залишається неперевіреною. Подробиці див. у [файловому введенні-виведенні](./io.md).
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

### Константи {#constants}

```verum
const PAGE_SIZE: Int = 4096;                 // або 16384 на aarch64
const PAGE_SHIFT: Int = 12;
const MAX_CONTEXT_SLOTS: Int = 32;
const CONTEXT_STACK_DEPTH: Int = 256;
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
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC на macOS, fdatasync на Linux
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Консультативні блокування діапазонів байтів у файлах (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Криптографічна випадковість — getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Усі обгортки мають `IntrinsicHint.RequiresPermission`; перевірка повноважень покладається на викликача (зазвичай через `sys.permissions`). Помилки є **типізованими `OSError`** із сирим errno та локалізованим повідомленням.

## Вирівнювання за сторінками {#page-alignment}

```verum
fn page_align_up(x: Int) -> Int
fn page_align_down(x: Int) -> Int
fn is_page_aligned(x: Int) -> Bool
```

---

## Пам'ять ОС {#os-memory}

Прямий mmap / VirtualAlloc (в обхід CBGR):

```verum
unsafe fn os_alloc(size: Int) -> Int                           // повертає віртуальну адресу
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

Ці функції лежать в основі сегментного алокатора в `mem`.

---

## Потоки {#threads}

```verum
fn get_thread_id() -> Int                          // нативний TID ОС
fn thread_self() -> ThreadHandle
fn thread_yield()                                   // sched_yield / Sleep(0)
fn thread_spawn(entry: fn(*mut Byte), arg: *mut Byte, stack_size: Int) -> Result<ThreadHandle, OSError>
fn thread_join(handle: ThreadHandle) -> Result<(), OSError>
fn thread_detach(handle: ThreadHandle) -> Result<(), OSError>
fn num_online_cpus() -> Int
```

### TLS (локальне сховище потоку) {#tls-thread-local-storage}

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

## Система контекстів (сховище V-LLSI) {#context-system-v-llsi-storage}

Динамічна система `using` / `provide` зберігає свій стек у слотах TLS.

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

Зв'язування в інтерпретаторі закрито в цій гілці — до виправлення кожен наведений вище сирий інтринсик повертав константу 0/nil, залишаючи арену контекстів V-LLSI повністю інертною на Рівні 0. Звіт про відповідність див. у `core-tests/sys/context_ops/audit.md`.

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
    | Close { fd: Fd }              // Fd, а не ValidFd — може вже бути закритим
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 };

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

:::caution{title="Ще не працює на Рівні 0"}
`FsWatcher.new()` панікує в інтерпретаторі ще до будь-якої активності файлової системи:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Типи в порядку — `FsEventKind` і `FsEvent` конструюються, зіставляються та проходять повний цикл — як і решта шару `sys` навколо нього, що й робить збій непомітним: читання та запис файлів через `io.file` у тій самій програмі працюють. Сигнатура вище — це те, що оголошує `core/`, і саме проти неї компілюється AOT-збирання; вважайте поведінку під час виконання неперевіреною, доки це попередження не зникне.
:::

---

## Блокування діапазонів байтів у файлах — `sys.locking` {#byte-range-file-locks-sys-locking}

Високорівнева типізована обгортка навколо платформних примітивів `fcntl` / `LockFileEx` у `sys.common`. Користувацький інтерфейс виражає життєвий цикл через афінний `LockHandle`, який поглинає свій отримувач у `.unlock()` — звільнення без явного розблокування також безпечне (обробляється через `Drop`).

```verum
public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = «від start до EOF»
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);
```

5-становий протокол блокування SQLite (SHARED / RESERVED / PENDING / EXCLUSIVE) побудовано поверх цих примітивів у `core.database.sqlite.native.l0_vfs.locking`. Консультативне (advisory) на POSIX; обов'язкове (mandatory) на Windows; NFS не підтримується.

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
| macOS | `fcntl(fd, F_FULLFSYNC)` (сильніше за `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | порожня операція (NTFS журналює оновлення каталогів) |

---

## Ініціалізація {#initialization}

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

Варіанти помилки називають підсистему, яку не вдалося запустити, кожен із полем `reason` — тут немає `InvalidConfig` або `PlatformError`. Функція `panic_impl` ніколи не повертає керування.

Небезпечна функція `core.sys.init.set_panic_handler` приймає один зворотний виклик (callback). Цей callback отримує `&SysInitPanicInfo`, повертає `()` і ніколи не повинен панікувати. Компілятор перевіряє, що callback виконується синхронно і що знищення кожного захопленого значення може завершитися без призупинення.

Обгортка, яка приймає довільне `fn(&SysInitPanicInfo)`, втрачає гарантію щодо захоплених значень. Передача такого параметра до `set_panic_handler` завершується з помилкою навіть усередині блока `unsafe`. Передавайте іменовану синхронну функцію безпосередньо або реєструйте замикання там, де компілятор може перевірити його захоплення.

---

## Операції часу — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` — це рівень системних викликів, поверх якого побудовано [`core.time`](/uk/docs/stdlib/time). Два типи-записи та невеликий набір вільних функцій маршрутизуються до трьох сирих функцій із декоратором `@intrinsic` (`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`), середовище виконання яких реалізовано в `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs:1492-1514` (інтерпретатор / Рівень 0) та `crates/verum_codegen/src/llvm/platform_ir.rs:15605-15732` (AOT / Рівень 1).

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

### Відповідність і відкриті дефекти {#conformance-open-defects}

Див. [таблицю стану модулів нижче](#module-status), щоб дізнатися поточну кількість успішних тестів і блокуючі дефекти. Поверхня арифметичного API (`SysTimeOpsDuration.from_*` / `as_*` / `zero`) стабільна як в інтерпретаторі, так і в AOT. Усі API, що звертаються до годинника (`SysTimeOpsInstant.now`, `sleep_*`, `wall_clock_ms`), наразі заблоковані дефектом поширення монтування інтринсиків, виявленим набором тестів цього модуля та зафіксованим в аудиті `core-tests/sys/time_ops/audit.md`.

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

public type Child is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement Child {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" коли stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<Child>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` та `arg_count()` надають доступ до тих самих аргументів запуску, що й `core.base.env`. Використовуйте `core.base.env.arg(i)` для опційного індексованого доступу. Використовуйте `arg_unchecked(i)`, коли викликач довів, що `0 <= i < arg_count()`. Індекс поза межами діапазону зупиняє виконання.

Низькорівнева точка входу `init_process_args(argc, argv)` у `core.sys.common` та її API-переадресація в `core.base.env` є небезпечними (`unsafe`). Вона приймає таблицю аргументів `*const *const Byte`, що належить ОС, а не кероване посилання. Викликач повинен ініціалізувати її один раз перед запуском інших потоків і зберігати таблицю та її NUL-терміновані рядки живими протягом усього часу життя процесу. Сирі геттери аргументів і середовища зберігають цей контракт володіння; вони не подовжують час життя локального буфера. На macOS `core.sys.darwin.libsystem.process_environment()` зчитує таблицю змінних середовища процесу; викликачі повинні синхронізувати доступ зі змінами цього середовища.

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

Кожен модуль `core.sys.*` має явний статус відповідності, щоб ви знали, на що можна покладатися сьогодні, а що ще перебуває в розробці. Статус — це таблиця істинності для інтерфейсу API модуля, перевіреного в `core-tests/sys/<module>/` як під `verum test --interp` (інтерпретатор VBC Рівня 0), так і під `verum test --aot` (LLVM AOT Рівня 2).

| Статус | Значення |
|---|---|
| **complete** | Усе, що вимагає **stable**, плюс поріг покриття, встановлений реєстром відповідності для найвищої оцінки: алгебраїчні закони закріплені тестами властивостей, міжмодульну інтеграцію зі стандартною бібліотекою перевірено, а висновки аудиту модуля реалізовано або маршрутизовано. Модуль **stable** переходить у **complete**, коли ці вимоги виконано — це не синоніми. |
| **stable** | Кожен публічний метод перевірено тестами відповідності. Алгебраїчні закони закріплено вичерпними або великодоменними тестами властивостей. Міжмодульну інтеграцію перевірено. Інтерпретатор і AOT погоджуються на кожному тесті. Безпечно використовувати в промисловому середовищі. |
| **partial** | Перевірено підмножину публічного API. Решта перевіряється в `regression_test.vr` через тести з `@ignore` (або у вигляді обхідних шляхів), що фіксують конкретні дефекти, які блокують покриття. Непроігнорований інтерфейс API безпечний; усе інше задокументовано по модулях у розділі «Відкриті дефекти». |
| **regression-only** | Модуль заблоковано дефектами вищого рівня в стандартній бібліотеці або мові. Тести публічного API ще не проходять — існують лише регресії з `@ignore` для фіксації форм помилок. Уникайте в продакшені до підвищення статусу. |
| **undocumented** | Документація в цьому довіднику є авторитетною, але модуль ще не пройшов через набір тестів відповідності `core-tests/`. Поточна сторінка є найкращим наявним знімком вихідного коду; вона може розходитися з поведінкою під час виконання. |
| **unverified** | Набір тестів відповідності не запускався для цього модуля, тому жодне твердження в його рядку не є вимірюванням. Відмінність від **undocumented**: модуль ПІДКЛЮЧЕНО до `core-tests/`, але жодного результату не зафіксовано від часу перевірки активності, яка почала його вимагати. |

| Модуль | Статус | Набір тестів відповідності |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — покрито інтерфейс рівня типів: `PAGE_SIZE`, допоміжні функції вирівнювання за сторінками, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysContextError`, `FcntlLockKind` та сімейства констант `ACCESS_*` / `SEEK_*` / `F_*LCK`, а також обмеження слотів контексту. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — модульні, властивісні та регресійні тести покривають кожен псевдонім C ABI (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) із проходженням через конструювання кортежного нового типу та сигнальні значення `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — покрито модульний, властивісний, інтеграційний і регресійний набори тестів. Набір тестів властивостей перевіряє операції з окремим бітом, маскою, маскою поля та пряме/зворотне перетворення extract-insert. Виклик вільної функції через межу модуля тепер повертає реальне значення, чого раніше не було. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — п'ять варіантів `BarrierKind` та їхня диспетчеризація, `compiler_barrier`/`dmb`, закони бітових полів `MemoryFlags` (одиничний біт як степінь двійки, попарна неперетинність, АБО об'єднує у множину, само-АБО ідемпотентне) і `MemoryRegion.end`/`.contains` на початку, всередині, на виключеному кінці та нижче початку — усе зелене під `--interp`. Половина, пов'язана з `BarrierKind`, донедавна була тихо хибною, і варто знати як саме: `match`, чиї гілки ніколи не спрацьовували, провалювався в ОСТАННЮ гілку, тож перевірка, яка конструювала лише один варіант, проходила. Тепер фіксатор перевіряє пару — те саме значення проти його гілки першої і проти його гілки останньої — бо лише така пара відрізняє справжнє зіставлення тегу від провалювання. Константи `MemoryFlags` і допоміжні функції `MemoryRegion`, що їх використовують, залишаються заблокованими прогалиною перевірки типів `TypeName.CONST.0`, тією самою, на яку натрапляє `FileDesc.STDIN`. `MmioRegister<T, MODE>` і примарний стан `VerifiedRegister` відкладено: вони потребують реального стенда з відображенням у пам'ять. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` підтримує неблокувальні оновлення стану, ексклюзивні запозичення та виявлення невдалого оновлення. У хостовому середовищі `CriticalSection` залишає маску апаратних переривань під контролем ОС. [Набір тестів відповідності для interrupt](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — арифметичний API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) зелений як в інтерпретаторі, так і в AOT-компіляції, а годинниковий API (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) зелений після виправлення, що замінило жорстко задану залежність на реальне поширення. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — бітові шаблони OpenMode (read=0 / write=0x301 / append=0x409 / create=0x241 / read_write=2) + сигнальні шляхи помилок (відсутній шлях → None / -1 / false) закріплено наскрізно. Замінено застарілий `mount super.raw.*` (який вказував на видалений після міграції `core/sys/raw.vr`) на канонічний `mount core.intrinsics.runtime.os.{__file_*_raw}`. До виправлення кожен виклик `__file_*_raw` тихо компілювався в поблажливу заглушку з панікою. Повний цикл успішного шляху (запис→читання того самого вмісту) відкладено до інтеграційного набору зі стендом tmpdir. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — покрито канонічні імена `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, що уникають затінення `core.net.*`), цикл передачі fd і повернення `None` з `connect` для немаршрутизованих портів. Живі цикли через сокети відкладено до появи пари стендів. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — закріплено еквівалентність ProcessExitStatus.success ↔ code==0 + швидкий вихід Child для недійсного fd + узгодженість args/arg_count. Те саме архітектурне виправлення. Успішний шлях spawn / run відкладено (потребує переносимого в CI стенда). |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — модульний, властивісний, інтеграційний і регресійний набори. Конструювання запису SpawnResult + тотожність проєкції кожного поля через 8 конфігурацій захоплення (трійки Bool $2^3$); неперетинність сигнального значення fd -1 із дійсними fd; трихотомія pid `fork(2)` через власний ADT ForkOutcome; ітерація по набору SpawnResult × List<SpawnResult> + воронка помилок Result<SpawnResult, Text> + диспетчеризація 4-варіантного CaptureMode + підйом у Maybe<SpawnResult>. Поверхня живих системних викликів (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + шлях Windows відкладено. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, цикл `tls_set`/`tls_get`, трійка DI `context_provide`/`context_get`/`context_end` і відстеження `defer_depth` закріплені наскрізно та зелені під `--interp`. Цикл перевіряється за обома полярностями: слот, записаний через обгортку, зчитує назад своє значення, а слот, у який нічого не писали, усе ще зчитується як відсутній. Ця друга половина важлива, бо раніше вся поверхня була порожньою операцією для викликачів — значення записувалося в кадр стека обгортки стандартної бібліотеки, що викликала інтринсик, а не в область видимості, де користувач написав виклик, тож повернення з `tls_set` відкидало його. Контекст, записаний через цю поверхню, тепер живе доти, доки його явно не завершать або не перезапишуть, що й робить платформна таблиця слотів TLS в AOT, де повернення з функції не очищає слот. Виклик callback у `defer_execute` залишається відкладеним до Рівня 1: інтерпретатору довелося б синтезувати непряму диспетчеризацію для довільного вказівника `fn(Int) -> Int`. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — інтерпретатор на macOS доставляє реальні сигнали до callback-ів процесу та реєстрацій в межах області видимості. Нативний виконуваний файл macOS також підтримує ігноровані диспозиції та диспозиції за замовчуванням. [Обробка сигналів](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — закріплено 5-варіантний FsEventKind (Created/Modified/Deleted/Renamed/AttribChanged) + реалізацію Clone + цикл запису FsEvent. Інтеграційний набір додає вичерпну 5-варіантну диспетчеризацію + предикат `is_content_mutation` (Created/Modified/Deleted проти Renamed/AttribChanged) + редукцію `events.iter().filter(content_mutation).count()` над List<FsEvent> + тотожність циклу зіставлення варіантів. FsWatcher.new() / add / remove / wait НЕ покрито, і причина не у відсутності стенда: `FsWatcher.new()` панікує в інтерпретаторі з нерозв'язаною міжмодульною заглушкою ще до досягнення будь-якої активності файлової системи. Виміряно; див. попередження вище. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — алгебра кільця EngineDuration (масштабування from/as, додавання/віднімання з насиченням, закони тотожності) + розбиття Fd (valid ↔ raw >= 0) + Fd.INVALID = -1 + запис TimeSpec закріплено наскрізно. Інтеграційний набір додає фіксацію saturating_add на MAX + цикл EngineDuration ↔ TimeSpec для складених субсекундних значень + воронку Fd × Maybe open(2) + шаблон згортки max для EngineDuration над List + підйом TimeSpec через зіставлення зі зразком Maybe. Цикл протоколу IOEngine + 18-варіантний CompletionOp + валідація уточнення Port/BoundPort + RawSocketAddr V4/V6 відкладено. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — закріплено 6-варіантний InitError (TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized) + закони Eq (рефлексивність / симетричність / урахування корисного навантаження) + вміст .message. `verum_init` / `verum_shutdown` / `panic_impl` відкладено (виконуються під час початкового завантаження та завершення; поза областю дії внутрішньопроцесних тестів). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — реекспорти з іменами за наміром (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) розв'язуються через ланцюжок `public mount core.sys.common.X`. Воронку помилок (`Result<(), OSError>` для недійсного fd) закріплено через full_fsync + data_only_fsync із перебором недійсних fd. Успішний цикл + CBGR-зрізи байтів для pread/pwrite/sync_directory відкладено. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — покрито контракти даних `FileLockKind`, `LockRegion` та `LockError`. Закони діапазонів включають рефлексивність, симетричність, неперетинність, суміжність, перекриття в один байт і сигнальне значення `-1` для EOF. Живі цикли `try_lock`/`unlock` потребують стенда з fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — канонічні значення errno BSD (`EAGAIN=35`, псевдонім `EWOULDBLOCK`, універсальний `ENOENT=2`), предикати класифікації з неперетинністю та тотальні перевірки над `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — константи POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), алгебра степенів двійки для `PROT_*`, розбиття `SEEK` і специфічні для Darwin прапорці (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`). Живий FFI відкладено. |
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
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 21 модульний тест. Досяжність через парасольковий модуль + збереження значень для 8 підмодулів windows — кожен задокументований реекспорт (`NtStatus` + `STATUS_*` / константи `Handle` з `kernel32` + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / константи TLS / шкала масштабу часу / каталог розбіжностей сумісності winsock із POSIX) розв'язується під час компіляції та дає очікуване значення під час виконання. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — модульний, властивісний, інтеграційний і регресійний набори. Лінійна арифметика StackAllocator (округлення вирівнювання, послідовні виділення, сигнальне значення OOM повертає 0, семантика скидання) + інваріант `used() + remaining() == capacity()` + монотонне спадання remaining + контракт вирівнювання відносно бази буфера + фіксація класу дефектів, коли OOM НЕ просуває зсув. Інваріанти порожності/повноти/довжини RingBuffer на додатних і нульовій ємностях. Вичерпна 3-варіантна диспетчеризація PanicAction. Інтеграція: воронка OOM у Maybe<Int> + шаблон таблиці структур завантажувача + співіснування двох незалежних алокаторів + збирання вказівників List<Int> у порядку зростання. Волатильні MMIO push/pop + шляхи під умовою `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / власний обробник) відкладено до `vcs/specs/L0-critical/embedded/`. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — модульний, властивісний, інтеграційний і регресійний набори. Тотожність `block_on` на межах Int/Text/Bool/Int.max/Int.min; тотожність вбудованого (inline) виконання `spawn_sync` для 3 форм функцій; двостановий життєвий цикл `SyncChannel<T>` (Empty → Full(T) → Empty) + надсилання в Full зберігає наявне значення (фіксація класу дефектів) + приймання з Empty повертає None + N-циклове чергування повертає до Empty; перевірка тотожності корисного навантаження `NoOpMutex<T>` над доменом Int + lock/unlock зберігає значення. Інтеграція: конвеєр виробник/споживач SyncChannel, що зливає List<Int> в акумулятор + збирає отримане назад у List + шаблон 8-циклової ретрансляції; корисне навантаження власного запису `NoOpMutex<IntPair>`. Верифікація режиму збирання `@cfg(runtime="none")` + відхилення `select!`/каналів під час компіляції відкладено до `vcs/specs/L0-critical/`. |
| `mod.vr` (umbrella)| **complete** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — модульний, властивісний, інтеграційний і регресійний набори. Закони еквівалентності шляхів: PAGE_SIZE ↔ common.PAGE_SIZE / MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS / CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH / USIZE_BITS ↔ bitfield.USIZE_BITS. Інваріанти констант (PAGE_SIZE додатний + степінь двійки + ≥ 4096; MAX_CONTEXT_SLOTS додатний + степінь двійки; USIZE_BITS кратний байту + ≥ 32). Збереження тотожності типів через парасольковий і прямі шляхи підмодулів для OSError, Fd, MemoryRegion, BarrierKind, MemoryFlags, InitError, TimeSpec, SysContextError, MemProt, MemoryOrdering, MapFlags. Платформо-умовні реекспорти (linux/darwin/windows) + парасолькові монтування `@cfg(runtime=*)` відкладено до поплатформних специфікацій vcs. |

---

## Бітові поля та MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — примітиви бітових маніпуляцій {#core-sys-bitfield-bit-manipulation-primitives}

> **Статус: regression-only**.
>
> Вісім вільних функцій, а також `field_mask` і `USIZE_BITS` розміщені в
> `core/sys/bitfield.vr` і маршрутизуються через реекспорт `bitfield.{...}` у
> `core/sys/mod.vr`. Реалізація є `pure`, з `@inline(always)`, без розгалужень,
> за винятком задокументованих меж `width == 0` / `width >= USIZE_BITS` — після
> мономорфізації кожен виклик згортається до однієї-двох інструкцій CPU
> і підлягає згортанню констант, коли аргументи є константами часу компіляції.
>
> Набір тестів відповідності є **complete** — дефект
> міжмодульної диспетчеризації вільних функцій закрито
> (див.
> [core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md)).
> Модульні, властивісні, інтеграційні та регресійні набори тестів усі
> зелені під `--interp`.
>
> **AOT:** два специфічні для AOT дефекти компілятора, які блокували
> модуль bitfield під `verum test --aot`, закрито — **D1**
> (`AOT-UMBRELLA-REEXPORT-1`): вільні функції bitfield реекспортуються
> через парасольковий модуль `core.sys`, і сувора (AOT) компіляція не могла
> розв'язати `mount core.sys.{extract_bits}` (`E100 unbound variable`); та
> **D7** (`AOT-NOT-USIZE-1`): побітове НЕ `!mask` для `USize` відхилялося
> перевірником типів. Обидва виправлено в `verum_types`
> (див. каталог класів дефектів §21/§22 — репозиторій verum, `docs/architecture/defect-class-catalogue.md`).
> Гістограма збоїв AOT впала з ~2000 помилок `unbound` + 147 помилок `NOT`
> до нуля за цими класами; повний стабільний зелений прогін AOT очікує на
> стабільне середовище збирання.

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

#### Відкриті дефекти {#open-defects}

Набір тестів відповідності в `core-tests/sys/bitfield/` фіксує три
мовні дефекти, які блокують перехід набору в зелений стан під час
виконання; кожен має власне завдання на треку реалізації мови.

| # | Дефект | Статус |
|---|---|---|
| 1 | Міжмодульна диспетчеризація вільних функцій тихо повертала `Unit`/nil під час виконання в інтерпретаторі — це зачіпало кожне місце виклику `mount X.{free_fn}` і `module.fn(args)`. | **закрито** |
| 2 | `mount X.{public_const}` не реєструє ім'я для кодогенерації, тож міжмодульний імпорт `public const` повідомляє про невизначену змінну. Обхідний шлях: `mount X; X.CONST`. | частково — форма голого монтування працює; вибіркова форма — ні |
| 3 | Паралельні реалізації UInt64 у `core.math.bits` раніше спричиняли те, що кодогенерація диспетчеризувала виклик до хибної реалізації під час мономорфізації. **Усунено** шляхом зведення до єдиного канонічного місця (`core.sys.bitfield`); закріплено в `regression_test.vr` для запобігання повторному внесенню. | закрито |
| 4 | AOT-компіляція може повідомляти `undefined variable: <VariantName>` для голого варіанта у виразі повернення стандартної бібліотеки, як-от `resolution_for` у `core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr`. Кваліфікація варіанта (`Resolution.RsSeconds`) є задокументованим обхідним шляхом. | Відкрито: типи повернення оголошень мають досягати пошуку варіантів у позиції виразу. |

Ці дефекти НЕ є специфічними для `core.sys.bitfield` — це
фундаментальні мовні прогалини, що каскадно впливають на кожен модуль, який
використовує міжмодульні виклики вільних функцій. Закриття будь-якого з них
одразу відкриває покриття в багатьох залежних модулях.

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

Рекурсивний виклик або інший викликач, який намагається оновити ту саму комірку, негайно отримує `Result.Err(InterruptCellError.Busy)`. Якщо callback розкручує стек (unwinds), охоронець звільняє комірку, а наступний доступ повертає `InterruptCellError.Poisoned`. Викликач з ексклюзивним доступом до комірки може використати `get_mut()`, щоб отримати `Result<&mut T, InterruptCellError>`.

`with_disabled` застосовує те саме оновлення всередині `CriticalSection`. Його охоронець зберігає та відновлює локальну маску переривань на цільових платформах, що реалізують апаратне маскування переривань. У хостовому процесі цією маскою керує операційна система, а блокування комірки серіалізує оновлення.

---

## Блокування діапазонів байтів у файлах — `sys.locking` {#byte-range-file-locking-sys-locking}

Консультативне блокування діапазонів байтів, типізоване й безпечне щодо повноважень. Обгортає
`fcntl(F_OFD_SETLK)` на Linux і macOS та
`LockFileEx` на Windows. Використовується [`core.database`](/uk/docs/stdlib/database)
для реалізації 5-станового протоколу блокування SQLite.

```verum
mount core.sys.locking.{LockRegion, FileLockKind, LockHandle, try_lock, unlock};

public type LockKind is Shared | Exclusive;     // без варіанта Unlock — unlock поглинає
public type LockRegion is { start: Int, length: Int };  // length == -1 ⇒ до EOF
public type LockError is
      Conflict(owner_pid: Maybe<Int>)           // EAGAIN / EWOULDBLOCK
    | IoFailure(OSError);

public type affine LockHandle is { /* ... */ }; // RAII; має бути поглинутий
```

### Базовий інтерфейс {#core-surface}

```verum
public fn try_lock(fd: FileDesc, region: LockRegion, kind: LockKind)
    -> Result<LockHandle, LockError>;

public fn unlock(handle: LockHandle) -> Result<(), LockError>;

// Зручні обгортки для однобайтових блокувань (SQLite PENDING_BYTE / RESERVED_BYTE)
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

Анотація **affine** на `LockHandle` — це гарантія безпеки:
дескриптор можна переміщувати, але не копіювати, а знищення без виклику
`unlock` є помилкою компіляції. Блокування не може витекти на базовому
fd.

Консультативне на POSIX, обов'язкове на Windows. NFS не підтримується —
`try_lock` на fd із NFS повертається як `IoError(OSError)`, а не
тихо повертає «успіх».

## Надійне щодо збоїв збереження — `sys.durability` {#crash-safe-persistence-sys-durability-1}

Іменовані реекспорти примітивів надійності збереження із `sys.common`.
Окремий модуль дозволяє викликачам явно декларувати свій намір у місці
імпорту:

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| Функція | Поведінка |
|---------|-----------|
| `full_fsync(fd)` | Linux: `fsync(fd)`. macOS: `fcntl(fd, F_FULLFSYNC)`. Windows: `FlushFileBuffers(handle)`. Повертається лише після того, як дані опинилися на стабільному носії — а не лише в кеші сторінок ОС. |
| `sync_directory(path)` | Відкрити каталог лише для читання, виконати `fsync`, закрити. Необхідно на POSIX після `rename`/`unlink`/`creat`, щоб зміна імені пережила втрату живлення. Порожня операція на Windows (NTFS журналює оновлення каталогів синхронно). |

Використовується в [`core.database`](/uk/docs/stdlib/database) між записом кадру WAL
і контрольною точкою; в [`core.io.atomic_write`](/uk/docs/stdlib/io)
для шаблону перейменування після запису; у файлових кешах будь-де.
Відмінність `F_FULLFSYNC` важлива на macOS — звичайний `fsync()`
на Darwin **не** скидає кеш запису диска.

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

Вставка перевірки на боці кодогенерації (із кешуванням за `(scope, target)`
для накладних витрат ≤ 2 нс у прогрітому стані) є наступним етапом.

## Платформозалежні модулі {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// Прямі системні виклики (контрольовані — усі 7 мають IntrinsicHint.RequiresPermission)
unsafe fn syscall_raw(num: Int, a0..a5: Int) -> Int
unsafe fn syscall6(num: Int, a0..a5: Int) -> Int

// Загальні обгортки
unsafe fn read(fd: Int, buf: *mut Byte, count: Int) -> Int
unsafe fn write(fd: Int, buf: *const Byte, count: Int) -> Int
unsafe fn close(fd: Int) -> Int
fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>
fn mprotect(addr: &unsafe Byte, len: USize, prot: Int32) -> Result<(), OSError>

// Процеси
fn getpid() -> Int           fn gettid() -> Int
fn exit(code: Int) -> !      fn exit_group(code: Int) -> !

// Синхронізація
unsafe fn futex_wait(uaddr: *mut Int32, expected: Int32, timeout: *const Timespec) -> Int
unsafe fn futex_wake(uaddr: *mut Int32, n: Int) -> Int

// Час
fn clock_gettime(clk_id: Int) -> Timespec
type Timespec is { tv_sec: Int64, tv_nsec: Int64 };

// Драйвери введення-виведення
type IoUringDriver is { ... };
type EpollDriver   is { ... };

// Примітиви синхронізації (на основі futex)
type Thread  is { ... };
type Mutex   is { ... };
type Condvar is { ... };
type SpinLock is { ... };
```

#### Завантажувач eBPF Linux чистою мовою Verum (`sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `program.vr`, `map.vr`, `error.vr`) реалізує
завантаження програм eBPF Linux, операції CRUD над картами (`lookup` / `update`
/ `delete`) та прикріплення (XDP, TC, фільтри сокетів, tracepoint, kprobe і
cgroup) безпосередньо чистою мовою Verum поверх сирих системних викликів
`SYS_BPF`, `SYS_PERF_EVENT_OPEN` та `SYS_IOCTL`, які відповідають UAPI
`<linux/bpf.h>` для x86_64 та aarch64 — без libc і без прошарків C/C++.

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

Стандартні потоки Windows розв'язують `FileDesc.STDIN`, `FileDesc.STDOUT` і `FileDesc.STDERR` за допомогою `GetStdHandle`. Інші файлові дескриптори містять свої наявні дескриптори Win32. Синхронне читання та запис передають буфер байтів до `ReadFile` або `WriteFile` та повідомляють кількість байтів, яку повертає Windows. Читання, яке натрапляє на кінець файлу або розірваний канал (broken pipe), повертає нуль байтів.

`core.sys.windows.kernel32` імпортує `GetStdHandle`, `GetLastError`, `ReadFile` та `WriteFile` з `kernel32.dll` із системною конвенцією виклику. Він також оголошує API для файлів і віртуальної пам'яті, такі як `CreateFileW`, `VirtualAlloc` і `VirtualFree`. Нативні файлові API, як-от `NtCreateFile`, оголошено в `core.sys.windows.ntdll`. Драйвер портів завершення введення-виведення Windows доступний як `core.sys.windows.IocpDriver`.

---

## Альтернативні середовища виконання {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// Стековий алокатор (без купи)
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // скидання до мітки

// Заглушки async (синхронна прослойка)
// async {...}.await   компілюється в блокувальне виконання
```

### `no_runtime` (`@cfg(runtime = "no_runtime")`) {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// Усі операції з купою повертають None / помилку
// Async компілюється у відсутність
// Використовується для запуску ядра, завантажувачів
```

---

## Перехресні посилання {#cross-references}

- **[mem](/uk/docs/stdlib/mem)** — `os_alloc` живить сегментний алокатор.
- **[io](/uk/docs/stdlib/io)** — файлові операції викликаються через `sys.file_ops`.
- **[net](/uk/docs/stdlib/net)** — TCP/UDP використовує `sys.net_ops` і рушій введення-виведення.
- **[async](/uk/docs/stdlib/async)** — виконавець використовує рушій введення-виведення для перевірки готовності.
- **[інтринсики → середовище виконання](/uk/docs/stdlib/intrinsics)** — низькорівневі інтринсики часу, TLS і системних викликів.
