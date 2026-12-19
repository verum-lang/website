---
sidebar_position: 3
title: sys
description: Початкове завантаження ядра V-LLSI — прямі системні виклики, рушій введення-виведення, платформні абстракції.
status: partial
locale: "uk"
canonicalId: "stdlib/sys"
canonicalSha256: "5b2d6a541326baec"
slug: "/uk/docs/stdlib/sys"
---

# `core.sys` — початкове завантаження ядра V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` — це найнижчорівневіший інтерфейс ОС, який використовують модулі вищого рівня,
такі як `io`, `net`, `async` та `mem`.

**V-LLSI** = Verum Low-Level System Interface (низькорівневий системний інтерфейс Verum). Його межі для згенерованого
середовища виконання AOT такі:

- **Linux**: прямі інструкції `syscall` через `syscall6`.
- **macOS**: стабільний ABI від Apple через `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: стековий алокатор, без системних викликів, заглушки для асинхронності.

Це вимоги до згенерованого коду, а не твердження, що кожен поточний
шлях AOT уже відповідає їм. Хостовий інтерпретатор може використовувати libc/системні бібліотеки
за умови переносимості CLI та узгодженої семантики API. Див.
[стан AOT без libc (no-libc) та межа сумісності з хостом](/uk/docs/architecture/no-libc-architecture).

Більшість користувацького коду ніколи не імпортує `sys` безпосередньо. Ця сторінка призначена для
авторів середовища виконання, розробників драйверів та інженерів ядра.

| Галузь | Файли |
|---|---|
| Загальні типи | `common.vr` |
| Сирі прив'язки системних викликів | `core/intrinsics/runtime/os.vr` (канонічне розташування після міграції; `core/sys/raw.vr` більше не існує). |
| Обгорнуті операції | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (кожен монтує сирі інтринсики з `core.intrinsics.runtime.os.{...}`). |
| Абстракція введення-виведення | `io_engine.vr` |
| Ініціалізація | `init.vr` |
| Сигнали | `signal.vr` |
| Керування апаратним забезпеченням | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Побайтове блокування файлів | `locking/mod.vr` (афінний RAII-тип `LockHandle`) |
| Стійке до збоїв збереження | `durability.vr` (`full_fsync`, `sync_directory`) |
| Альтернативні середовища виконання | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (завантажувач карт + програм eBPF). Підтримує як x86_64, так і aarch64 — специфічні для архітектури номери системних викликів містяться в `arch.vr` і реекспортуються з `syscall.vr`; застарілі системні виклики лише для x86_64 (`open`, `stat`, `mkdir`, …) обмежені через `@cfg(target_arch="x86_64")`, тоді як переносимі варіанти `*at` (`openat`, `newfstatat`, `mkdirat`, …) доступні на обох архітектурах. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Покриття платформ {#platform-coverage}

`core.sys` — це найнижчий шар бібліотеки: тонкі обгортки над
операційною системою, розмежовані за платформами. Те, що вам доступно, залежить від
цільової платформи збірки, і розрив між платформами достатньо
великий, щоб його враховувати під час планування.

:::caution{title="Покриття залежить від конкретного модуля та цільової платформи"}

Наведена нижче таблиця підсумовує зафіксовані аудити модулів; це не свіжа
міжплатформна повторна валідація. Розглядайте кожен рядок разом зі сторінкою відповідного модуля та
пов'язаним аудитом. Успішне проходження набору тестів в інтерпретаторі не доводить підтримки нативного режиму чи
Windows. Зокрема:

* Файловий шар Windows є неповним. Наприклад, `core.io.file`
  обирає константи позиціювання файлів Windows, але все ще залежить від файлових
  операцій, які не мають реалізацій для Windows. Windows має ітератор
  каталогів і прив'язки для широких шляхів (`wide path`). Їхня поведінка під час виконання у Windows
  залишається неперевіреною. Докладніше див. у розділі [файлове введення-виведення](./io.md).
* Деякі інтерфейси `core.sys` доступні лише через
  інтерпретатор; шлях AOT-компіляції для програм, які монтують
  підмодуль стандартної бібліотеки, — це окреме питання, на яке ця сторінка не
  дає відповіді.

:::

## Загальні типи {#common-types}

`OSError` надає сирі дані про помилку платформи через публічні поля `code` та
`message`. `OSError.from_code(code)` конструює помилку з нативного
коду; `OSError.new(code, message)` зберігає передане діагностичне повідомлення.
`kind()` повертає категорію `OSErrorKind` для цільової платформи компіляції. Цей
тип категорії доступний з `core.sys.error` та `core.sys.common`.

Класифікація використовує константи errno Linux, errno macOS або WinError Windows,
включно з помилками Winsock у домені Windows. Однакові цілі числа з різних
систем не обов'язково означають ту саму помилку. `would_block()` та `interrupted()`
використовують цю специфічну для цільової платформи класифікацію. Нерозпізнані коди, а також цільові платформи
без оголошеної таблиці класифікації дають `OSErrorKind.Unknown`;
вихідний код `Int` та повідомлення залишаються доступними. Діагностичний текст не
визначає категорію.

| Тип | Призначення |
|------|---------|
| `OSError` | Нативні `code: Int` та `message: Text`, із переносимою класифікацією через `kind()`. |
| `FileDesc` | Окремий тип, що обгортає файловий дескриптор `Int`. |
| `IOVec` | Адреса та довжина байтового буфера для векторного введення-виведення. |
| `PageSize` | Псевдонім типу `USize`. |
| `MemProt` | Дозволи на читання, запис і виконання. Використовуйте `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` або `READ_WRITE_EXEC` на `MemProt`. |
| `MapFlags` | Прапорці спільного доступу та розміщення. `MapFlags.PRIVATE_ANON` створює приватне анонімне відображення. `MapFlags.SHARED` робить відображення на базі файлу спільним. |

### Константи {#constants}

```verum
const PAGE_SIZE: Int = 4096;                 // або 16384 на aarch64
const PAGE_SHIFT: Int = 12;
const MAX_CONTEXT_SLOTS: Int = 32;
const CONTEXT_STACK_DEPTH: Int = 256;
```

---

## Міжплатформні допоміжні функції для файлів і випадкових чисел — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Платформно-незалежні обгортки системних викликів, які диспетчеризуються до `sys.linux` /
`sys.darwin` / `sys.windows` під єдиною сигнатурою. Саме цей
інтерфейс фактично викликають модулі стандартної бібліотеки на чистому Verum (`core.database.sqlite`,
`core.security.aead`, `core.io.file`).

```verum
// Файлове введення-виведення — усе позиційне, не змінює зміщення fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Метадані файлу
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Стійкість до збоїв
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC на macOS, fdatasync на Linux
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Побайтове рекомендаційне блокування файлів (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Криптографічна випадковість — getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Усі обгортки мають маркер `IntrinsicHint.RequiresPermission`; перевірка
повноважень є відповідальністю сторони виклику (зазвичай через
`sys.permissions`). Помилки є **типізованими `OSError`** із сирим errno
та локалізованим повідомленням.

## Вирівнювання сторінок {#page-alignment}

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

Вони забезпечують роботу сегментного алокатора в `mem`.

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

Тонкі обгортки в `core.sys.context_ops` розташовані на один рівень нижче від
типізованого API `ctx_*`, наведеного вище. Вони приймають сирий слот із ключем `Int` або `type_id`
і передають його безпосередньо базовому інтринсику інтерпретатора /
AOT. Використовуйте цей інтерфейс лише з коду реалізації середовища виконання;
користувацькому коду варто звертатися до типізованого сімейства `ctx_*`.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // стеля арени V-LLSI на потік

public fn tls_get(slot: Int) -> Int                    // читання слота TLS
public fn tls_set(slot: Int, value: Int)               // запис у слот TLS

public fn context_provide(type_id: Int, value: Int)    // проштовхнути значення DI
public fn context_get(type_id: Int) -> Int             // останній provide для type_id
public fn context_end(type_id: Int)                    // виштовхнути останній provide

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // виштовхнути вершину (Рівень 1 викликає зворотний виклик)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // обрізати стек до depth
```

#### Контракт Рівня 0 проти Рівня 1 {#tier-0-vs-tier-1-contract}

| Операція | Рівень 0 (інтерпретатор) | Рівень 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | цикл запису-читання через `state.context_stack` | цикл запису-читання через попотоковий TCB |
| `context_provide` / `context_get` / `context_end` | цикл запису-читання через `state.context_stack` | цикл запису-читання через попотоковий TCB |
| `defer_register` / `defer_run_to` / `defer_depth` | підтримує стек `(fn_id, arg)` — відстеження глибини точне | підтримує стек + диспетчеризацію зворотних викликів очищення |
| `defer_execute` (виклик зворотного виклику) | **не викликається** — інтерпретатор не може синтезувати непряму диспетчеризацію `fn(Int) -> Int` | викликається через механізм кадрів виклику |

Підключення в інтерпретаторі закрито в цій гілці — до виправлення кожен наведений вище
сирий інтринсик повертав сталу 0/nil, залишаючи арену контекстів V-LLSI
повністю інертною на Рівні 0. Звіт про відповідність див. у
`core-tests/sys/context_ops/audit.md`.

---

## Типи значень — `sys.io_engine` {#value-types-sys-ioengine}

Типи значень із типами-уточненнями, які використовує протокол рушія введення-виведення нижче.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // завжди невід'ємний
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
| `EngineDuration.MAX` | `UInt64.MAX` нс (≈ 584 років) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (обмеження 1 рік) |

| Метод доступу | Повертає |
|---|---|
| `d.as_nanos()` | `d.0` (тотожність) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | обмежує значенням `EngineDuration.MAX` |
| `d.saturating_sub(other)` | обмежує знизу значенням `EngineDuration.ZERO` |
| `d.to_timespec()` | проєкція POSIX `timespec` |

### Предикати `Fd` {#fd-predicates}

| Метод | Семантика |
|---|---|
| `Fd.INVALID` | вартовий маркер `Fd(-1)` |
| `f.as_raw()` | метод доступу `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (панікує при невалідному значенні) |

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
        -> Result<Int{>= 0}, EngineIoError>;   // типова реалізація поверх `wait`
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
    | Close { fd: Fd }              // Fd, не ValidFd — можливо, уже закритий
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 };

type CompletionResult is {
    user_data: UInt64,              // власний токен сторони виклику, повертається назад
    result: Int32,                  // від'ємне значення = errno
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
type ErrnoCode is Int32 { > 0 };    // уточнено: errno ніколи не <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Використовуйте `submit_one(op, user_data)`, щоб передати одну операцію драйверу.
Для пакета `submit(ops)` позичає змінний зріз операцій та їхніх
тегів завершення. `OpBatch.submit_to` потребує змінного пакета. Його метод `as_slice()`
надає доступ лише для читання з метою інспектування.

Драйвер обробляє пакет по порядку. Успішна кількість визначає
прийнятий префікс. Якщо перша операція завершується з помилкою, драйвер повертає
помилку. Зберігайте кожен прийнятий буфер живим, доки його операція не завершиться або
не буде підтверджено скасування. Утримуйте буфери для запису виключними протягом усього цього
інтервалу. Саме по собі змінне позичання під час надсилання не забезпечує
час життя незавершеної операції.

`op_timeout(ts)` приймає свою структуру `TimeSpec` із двома полями за значенням.

На Darwin дві порожні операції (`no-op`) можуть мати однаковий 64-бітний тег. Кожна породжує окреме завершення з нульовою кількістю байтів, а `user_data()` повертає початковий тег. Одне й те саме очікування може зібрати негайний результат і подію таймера ядра. Узагальнене завершення читання та запису на Darwin досі використовує сповіщення про готовність. Використовуйте API читання та запису дескриптора, коли вам потрібні передані байти.

`create_io_engine` приймає глибину черги та повертає `some E: IOEngine`.

Вибір для платформ:

- **Linux**: `IoUringDriver` (запасний варіант: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` та `op_write(fd, buffer, offset)` зберігають
знакове байтове зміщення. Передайте `-1`, щоб просуватися від поточної позиції у файлі, `0`,
щоб почати з початку, або додатне зміщення для позиційного введення-виведення. Обидва
конструктори відхиляють зміщення, менші за `-1`.

На macOS `KqueueDriver.add_read_oneshot(fd, token)` реєструє одне сповіщення
про готовність. `add_timer(id, milliseconds, token, oneshot)` реєструє таймер.
`poll(0)` повертає керування негайно, додатний тайм-аут вимірюється в мілісекундах,
а від'ємний тайм-аут очікує нескінченно. Читайте `get_event(i)` для індексів,
менших за повернену кількість. Завершення містить початковий 64-бітний токен.
`close()` звільняє дескриптор, а скидання живого драйвера також закриває його.
Дескриптор, готовий до читання, все ще потребує виклику читання для передачі байтів.

`create_io_engine` перетворює збої ініціалізації бекенду на `EngineIoError`.
Використовуйте `EngineIoError.from_os(error)` для `OSError` або
`EngineIoError.from_os_code(code)` для нативного коду `Int` із цільової платформи
компіляції. Жодне з перетворень не звужує код до `Int32`.

Відомі категорії залишаються структурованими; помилки без переносимої категорії зберігають
свій код ОС та діагностичне повідомлення в `Other`. Linux пробує `epoll`, коли
ініціалізація `io_uring` зазнає невдачі, і повертає помилку `epoll`, якщо цей запасний варіант
також зазнає невдачі. Фабрика не зберігає обидві помилки.

Ці перетворювачі інтерпретують коди errno або WinError, а не значення NTSTATUS.
Шлях завершення Windows IOCP усе ще потребує коректної трансляції NTSTATUS
та повнорозрядних лічильників байтів завершення; підтримка переносимої класифікації помилок
не доводить коректності цього бекенду завершення.

---

## Спостерігач файлової системи — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Нативний, керований подіями моніторинг файлової системи поверх
засобів ядра відповідної платформи:

| Платформа | Бекенд |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (прямі системні виклики `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

Субмілісекундна затримка, керування на рівні ядра; без накладних витрат на опитування.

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

    /// Додати шлях до набору спостереження. Той самий шлях можна додавати
    /// більше одного разу; події спрацьовують по одному разу на реєстрацію.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Видалити раніше додане спостереження. Видалення шляху, який ніколи
    /// не додавався, повертає `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Очікувати на наступну(і) подію(ї). ПОРОЖНІЙ СПИСОК означає, що тайм-аут
    /// минув, а не помилку. Тайм-аут у мілісекундах; `-1` блокує
    /// назавжди.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Немає ані `.watch()`, ані `.recv()`, ані `.recv_with_timeout()` — набір
спостереження керується через `add`/`remove`, а події вибираються за допомогою
`wait`, який повертає СПИСОК, оскільки одне пробудження ядра може принести
декілька подій. Обмежене очікування — це `wait(ms)`; блокувальне — `wait(-1)`.


:::caution{title="Ще не працює на Рівні 0"}
`FsWatcher.new()` панікує під інтерпретатором ще до будь-якої активності файлової системи:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Типи працюють нормально — `FsEventKind` і `FsEvent` конструюються, зіставляються та проходять цикл перетворення — як і решта шару `sys` навколо нього, що й робить збій непомітним: читання та запис файлів через `io.file` працюють у тій самій програмі. Наведена вище сигнатура — це те, що оголошує `core/`, і саме проти неї компілюється збірка AOT; вважайте поведінку під час виконання неперевіреною, доки це застереження не зникне.
:::

---

## Побайтове блокування файлів — `sys.locking` {#byte-range-file-locks-sys-locking}

Високорівнева типізована обгортка навколо поплатформних примітивів `fcntl` /
`LockFileEx` у `sys.common`. Користувацький інтерфейс
виражає життєвий цикл через афінний `LockHandle`, який поглинає
свій отримувач під час виклику `.unlock()` — звільнення без явного розблокування
також безпечне (обробляється через `Drop`).

```verum
public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = "від start до EOF"
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);
```

5-становий протокол блокування SQLite (SHARED / RESERVED / PENDING /
EXCLUSIVE) побудований поверх цих примітивів у
`core.database.sqlite.native.l0_vfs.locking`. Лише рекомендаційне на
POSIX; обов'язкове на Windows; NFS не підтримується.

---

## Стійке до збоїв збереження — `sys.durability` {#crash-safe-persistence-sys-durability}

Інтерфейс реекспорту з іменами за наміром поверх примітивів стійкості в
`sys.common`. Код виклику віддає перевагу `mount core.sys.durability.{full_fsync,
sync_directory}` замість звернення до загального простору імен `common`,
щоб намір був помітний у місці імпорту.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Бекенди для окремих платформ:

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
// поля замість `SourceLocation`. Ідентифікатора потоку немає.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

Варіанти помилки називають підсистему, яку не вдалося запустити, кожен із полем
`reason` — варіантів `InvalidConfig` чи `PlatformError` немає. Функція `panic_impl`
ніколи не повертає керування.

Небезпечна (`unsafe`) функція `core.sys.init.set_panic_handler` приймає один зворотний виклик.
Зворотний виклик отримує `&SysInitPanicInfo`, повертає `()` і ніколи не повинен панікувати.
Компілятор перевіряє, що зворотний виклик виконується синхронно і що скидання
кожного захопленого значення може завершитися без призупинення.

Обгортка, яка приймає довільну `fn(&SysInitPanicInfo)`, втрачає
гарантію щодо захоплених значень. Передавання цього параметра до
`set_panic_handler` завершується помилкою навіть усередині блока `unsafe`. Передавайте іменовану
синхронну функцію безпосередньо або реєструйте замикання там, де компілятор
може перевірити його захоплення.

---

## Операції з часом — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` — це шар рівня системних викликів, поверх якого побудований
[`core.time`](/uk/docs/stdlib/time). Два типи-записи та невеликий
інтерфейс вільних функцій спрямовуються до трьох сирих функцій з анотацією `@intrinsic`
(`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`,
`__time_now_ms_raw`), середовище виконання яких реалізовано в
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs:1492-1514`
(інтерпретатор / Рівень 0) та `crates/verum_codegen/src/llvm/platform_ir.rs:15605-15732`
(AOT / Рівень 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Метод | Повертає | Семантика |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Читання монотонного годинника — невід'ємне, неспадна величина між послідовними викликами. POSIX `clock_gettime(CLOCK_MONOTONIC)` / еквівалент. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, виражене як `Duration`. |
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
| `d.as_micros()` | `d.nanos / 1_000` (цілочисельне усічення до нуля) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

Ланцюжок методів доступу утворює уточнення: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Вільні функції {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // спати d.nanos
public fn sleep_ms(ms: Int)              // спати ms мілісекунд
public fn sleep_secs(s: Int)             // спати s секунд
public fn wall_clock_ms() -> Int         // мілісекунд від епохи Unix (настінний годинник)
```

### Відповідність і відкриті дефекти {#conformance-open-defects}

Див. [таблицю статусів модулів нижче](#module-status), щоб дізнатися поточну
кількість успішних тестів та блокувальні дефекти. Інтерфейс арифметичного API
(`SysTimeOpsDuration.from_*` / `as_*` / `zero`) стабільний як в інтерпретаторі,
так і в AOT. Кожен API, що звертається до годинника (`SysTimeOpsInstant.now`,
`sleep_*`, `wall_clock_ms`), наразі заблокований
дефектом поширення монтування інтринсиків, виявленим набором тестів цього модуля
та проаналізованим у `core-tests/sys/time_ops/audit.md`.

---

## Файлові операції — `sys.file_ops` {#file-operations-sys-fileops}

Тонка прокладка з боку Verum поверх канонічних файлових системних викликів POSIX. Новий тип
`OpenMode` пакує канонічні бітові шаблони прапорців `O_*`, щоб
стороні виклику не доводилося безпосередньо імпортувати платформно-специфічні константи.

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
public fn delete_file(path: Text) -> Bool                // false за відсутності
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // вартове значення -1
```

Контракт помилок на цьому рівні навмисно спрощений (зі втратою деталей) — сторона виклику
отримує `Maybe` або `Bool` і за потреби має окремо звернутися до `errno`,
якщо потрібне структуроване поширення помилок. `core.io.fs` — це
високорівневий інтерфейс, що спрямовує помилки через `Result<T, OSError>`.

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

`args()` та `arg_count()` надають доступ до тих самих аргументів виклику, що й `core.base.env`.
Використовуйте `core.base.env.arg(i)` для опційного індексованого доступу. Використовуйте
`arg_unchecked(i)`, коли сторона виклику переконалася, що `0 <= i < arg_count()`.
Індекс поза межами зупиняє виконання.

Низькорівнева точка входу `init_process_args(argc, argv)` у
`core.sys.common` та її переадресуючий API у `core.base.env` є небезпечними (`unsafe`).
Вона приймає таблицю аргументів `*const *const Byte`, якою володіє ОС, а не кероване
посилання. Сторона виклику має ініціалізувати її один раз перед запуском інших потоків
і зберігати таблицю та її NUL-терміновані рядки живими протягом усього часу життя процесу.
Сирі геттери аргументів і середовища зберігають цей контракт володіння;
вони не подовжують час життя локального буфера. На macOS
`core.sys.darwin.libsystem.process_environment()` читає таблицю середовища процесу;
сторона виклику має синхронізувати доступ зі змінами цього середовища.

---

## Сирий TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Резервні типи сокетів лише для FFI. Повноцінний користувацький API міститься в
[`core.net.tcp` / `core.net.udp`](/uk/docs/stdlib/net) — `RawTcpStream`,
`RawTcpListener`, `RawUdpSocket` тут є сирими формами, до яких користувацький код
НЕ повинен звертатися, якщо тільки не обходить асинхронну межу `IoEngine`
навмисно (наприклад, у низькорівневих тестових стендах).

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

Префікс імен `Raw*` є обов'язковим — до перейменування голі імена
`TcpStream` / `TcpListener` / `UdpSocket` непомітно перекривали
повноцінний API `core.net.*` і ламали пошук методу `addr.port()`.

---

## Статус модулів {#module-status}

Кожен модуль `core.sys.*` має явний статус відповідності, щоб ви
знали, на що можна покластися сьогодні, а що все ще перебуває в розробці.
Статус — це таблиця істинності для API-інтерфейсу модуля, перевіреного
через `core-tests/sys/<module>/` як під `verum test --interp` (інтерпретатор VBC Рівня 0),
так і під `verum test --aot` (LLVM AOT Рівня 2).

| Статус | Значення |
|---|---|
| **complete** | Усе, що вимагає **stable**, плюс поріг покриття, який інвентар відповідності встановлює для найвищої оцінки: алгебраїчні закони, закріплені тестами властивостей, перевірена міжмодульна інтеграція стандартної бібліотеки, а висновки аудиту модуля реалізовано або маршрутизовано. Модуль у статусі **stable** переходить у **complete**, коли це виконано — ці два статуси не є синонімами. |
| **stable** | Кожен публічний метод перевірено на відповідність. Алгебраїчні закони закріплено вичерпними або великодоменними тестами властивостей. Перевірено міжмодульну інтеграцію стандартної бібліотеки. Інтерпретатор та AOT узгоджуються на кожному тесті. Безпечно використовувати в продакшені. |
| **partial** | Перевірено на відповідність підмножину публічного API. Решту перевіряється в `regression_test.vr` через тести з `@ignore` (або в стилі обхідних шляхів), що фіксують конкретні дефекти, які блокують покриття. Неігнорована частина API безпечна; усе інше задокументовано по кожному модулю в розділі «Відкриті дефекти». |
| **regression-only** | Модуль заблокований вищестоящими дефектами стандартної бібліотеки або рівня мови. Тести публічного API ще не проходять — існують лише регресійні тести з `@ignore`, щоб зафіксувати форми багів. Уникайте використання в продакшені до підвищення статусу. |
| **undocumented** | Документація в цьому довіднику є авторитетною, але модуль ще не був проведений через набір тестів відповідності `core-tests/`. Поточна сторінка є максимально наближеним знімком вихідного коду; вона може розходитися з поведінкою під час виконання. |
| **unverified** | Набір тестів відповідності ще не запускався для цього модуля, тож ніщо в його рядку не є вимірюванням. На відміну від **undocumented**, модуль МАРШРУТИЗОВАНО в `core-tests/`, але жодного результату не зафіксовано відтоді, як перевірка живучості почала його вимагати. |

| Модуль | Статус | Набір відповідності |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — покрито поверхню рівня типів: `PAGE_SIZE`, допоміжні функції вирівнювання сторінок, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysContextError`, `FcntlLockKind` та сімейства констант `ACCESS_*` / `SEEK_*` / `F_*LCK`, а також обмеження слотів контексту.  |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — 22 модульні + 9 тестів властивостей + 5 регресійних тестів, усі зелені. Кожен псевдонім (CInt / CUInt / CLong / CULong / CSize / CSSize / COff / CMode / CPid / CUid / CGid / CClockId / CSockLen / CFd) проходить повний цикл через конструювання кортежного нового типу; зафіксовано трійку вартових значень CFD_STDIN / CFD_STDOUT / CFD_STDERR. Виправлення реєстрації прозорого конструктора-обгортки нового типу у Проході 5 `archive_ctx_loader.rs` закрило всі тести `CFD_*` / прямого конструювання `CFd`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — покрито набори модульних тестів, тестів властивостей, інтеграційних і регресійних тестів. Набір тестів властивостей перевіряє цикли перетворень для окремих бітів, масок, масок полів та витягування-вставлення. Виклик вільної функції через межу модуля тут повертає реальне значення, чого раніше не було. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — п'ять варіантів `BarrierKind` та їхня диспетчеризація, `compiler_barrier`/`dmb`, закони бітового поля `MemoryFlags` (однобітовий степінь двійки, попарна диз'юнктність, OR об'єднує в об'єднання, само-OR ідемпотентне) та `MemoryRegion.end`/`.contains` на початку, середині, виключеному кінці та нижче початку — усе зелене під `--interp`. Половина `BarrierKind` донедавна була непомітно хибною, і спосіб, у який вона була хибною, вартий уваги: `match`, гілки якого ніколи не спрацьовували, провалювався до ОСТАННЬОЇ гілки, тож перевірка, яка конструювала лише один варіант, проходила. Тепер фіксація перевіряє пару — те саме значення проти його гілки першою і проти його гілки останньою — оскільки лише така пара відрізняє справжній збіг тегу від провалювання. Константи `MemoryFlags` та допоміжні функції `MemoryRegion`, які їх споживають, залишаються заблокованими прогалиною перевіряльника типів `TypeName.CONST.0`, тією самою, на яку натрапляє `FileDesc.STDIN`. `MmioRegister<T, MODE>` та примарний стан `VerifiedRegister` відкладено: їм потрібна реальна оснастка відображеної пам'яті. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` підтримує неблокувальні оновлення стану, виключні позичання та виявлення невдалого оновлення. Хостований `CriticalSection` залишає апаратну маску переривань під керуванням ОС. [Набір відповідності для переривань](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — арифметичний API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) зелений як під інтерпретатором, так і під завчасною компіляцією, а API годинника (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) зелений після виправлення, яке замінило жорстко закодовану залежність на реальне поширення. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — бітові шаблони `OpenMode` (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`) + шляхи вартових значень помилок (відсутній шлях → `None` / `-1` / `false`) зафіксовані наскрізно. Замінено застарілий `mount super.raw.*` (який вказував на видалений після міграції `core/sys/raw.vr`) на канонічний `mount core.intrinsics.runtime.os.{__file_*_raw}`. До виправлення кожен виклик `__file_*_raw` непомітно компілювався в м'яку панікуючу заглушку (`lenient panic-stub`). Повний цикл успішного шляху (запис→читання того самого вмісту) відкладено до інтеграційного набору з оснасткою `tmpdir`. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — канонічні імена `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`; розв'язання затінення #75) + цикл перетворення `fd` + `connect→None` на переборі немаршрутизованих портів зафіксовано. Те саме архітектурне виправлення, що й у `file_ops`. Живий цикл сокета відкладено (потрібна пара оснастки). |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0` + коротке замикання `Child` при невалідному `fd` + узгодженість `args`/`arg_count` зафіксовано. Те саме архітектурне виправлення. Успішний шлях `spawn` / `run` відкладено (потрібна переносима для CI оснастка). |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — набори модульних, інтеграційних, регресійних тестів і тестів властивостей. Конструювання запису `SpawnResult` + тотожність проєкції кожного поля у 8 конфігураціях перехоплення (2^3 трійок `Bool`); диз'юнктність вартового значення `-1` для `fd` від валідних `fd`; трихотомія `pid` для `fork(2)` через користувацький АТД `ForkOutcome`; ітерація `SpawnResult × List<SpawnResult>` + воронка помилок `Result<SpawnResult, Text>` + диспетчеризація 4-варіантного `CaptureMode` + підняття `Maybe<SpawnResult>`. Жива поверхня системних викликів (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + шлях Windows відкладено. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, цикл `tls_set`/`tls_get`, трійка DI `context_provide`/`context_get`/`context_end` та відстеження `defer_depth` зафіксовані наскрізно й зелені під `--interp`. Цикл запису-читання перевірено в обох полярностях: слот, записаний через обгортку, зчитується назад зі своїм значенням, а слот, у який нічого не записували, усе ще зчитується як відсутній. Ця друга половина важлива, оскільки раніше вся ця поверхня була порожньою операцією для сторін виклику — значення записувалося в кадр стека обгортки стандартної бібліотеки, що викликала інтринсик, а не в область видимості, де користувач написав виклик, тож повернення з `tls_set` відкидало його. Контекст, записаний через цей інтерфейс, тепер живе доти, доки його явно не завершать або не перезапишуть, що відповідає поведінці таблиці слотів TLS платформи під AOT, де повернення з функції не очищує слот. Виклик зворотного виклику `defer_execute` залишається відкладеним до Рівня 1: інтерпретатору довелося б синтезувати непряму диспетчеризацію для довільного вказівника `fn(Int) -> Int`. |
| `signal.vr`        | **partial** | Інтерпретатор macOS доставляє реальні сигнали до зворотних викликів процесу та обмежених областю видимості реєстрацій. Нативний виконуваний файл macOS також підтримує ігноровані та типові диспозиції. [Обробка сигналів](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — 5-варіантний `FsEventKind` (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`) + реалізація `Clone` + цикл перетворення запису `FsEvent` зафіксовано. Інтеграційний набір додає вичерпну 5-варіантну диспетчеризацію + предикат `is_content_mutation` (`Created`/`Modified`/`Deleted` проти `Renamed`/`AttribChanged`) + згортку `events.iter().filter(content_mutation).count()` над `List<FsEvent>` + тотожність циклу зіставлення варіантів за зразком. `FsWatcher.new()` / `add` / `remove` / `wait` НЕ покрито, і причина не у відсутності оснастки: `FsWatcher.new()` панікує під інтерпретатором із нерозв'язаною міжмодульною заглушкою ще до досягнення будь-якої активності файлової системи. Виміряно; див. блок застереження вище. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — кільцева алгебра `EngineDuration` (масштабування `from`/`as`, додавання/віднімання з насиченням, закони тотожності) + розбиття `Fd` (`valid ↔ raw >= 0`) + `Fd.INVALID = -1` + запис `TimeSpec` зафіксовані наскрізно. Інтеграційний набір додає `saturating_add` на межі `MAX` + цикл `EngineDuration ↔ TimeSpec` на складених субсекундних значеннях + воронку `Fd × Maybe open(2)` + зразок максимуму `EngineDuration` через згортку над `List` + підняття `TimeSpec` через зіставлення зі зразком `Maybe`. Протокол `IOEngine` наскрізь + 18-варіантний `CompletionOp` + валідація уточнення `Port`/`BoundPort` + `RawSocketAddr` V4/V6 відкладено. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — 6-варіантний `InitError` (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`) + закони `Eq` (рефлексивність / симетричність / урахування корисного навантаження) + вміст `.message` зафіксовано. `verum_init` / `verum_shutdown` / `panic_impl` відкладено (етап початкового завантаження та завершення; поза межами внутрішньопроцесних тестів). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — реекспорти за наміром (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) розв'язуються через ланцюжок `public mount core.sys.common.X`. Воронка помилок (`Result<(), OSError>` на невалідному `fd`) зафіксована для `full_fsync` + `data_only_fsync` на переборі невалідних `fd`. Успішний цикл + `pread`/`pwrite`/`sync_directory` з CBGR-зрізом байтів відкладено. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — покрито контракти даних `FileLockKind`, `LockRegion` та `LockError`. Закони діапазонів охоплюють рефлексивність, симетричність, диз'юнктність, суміжність, однобайтове перекриття та вартовий маркер `-1` для EOF. Живі цикли `try_lock`/`unlock` потребують оснастки `fd`. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — 38 модульних + 11 властивостей + 6 інтеграційних + 4 регресійні. Канонічні значення BSD errno (`EAGAIN=35`, `EWOULDBLOCK` як псевдонім, `ENOENT=2` універсальне); 6 предикатів-класифікаторів із диз'юнктністю предикатів; тотальний перебір над `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — 27м + 9в + 8і + 4р. Константи POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`); алгебра степенів двійки `PROT_*`; розбиття `SEEK` на `{0,1,2}`; специфічні для Darwin `O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`. Живий FFI відкладено. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — 17м + 7в + 3р. `KERN_*` `0..=14` + `KERN_ABORTED=14`; `VM_PROT_*` 3-бітові степені двійки (`DEFAULT=READ\|WRITE=3`, `ALL=7`); фіксація ширини `KernReturn(Int32)` (клас регресії з T0.4.2 Фаза 3). Живий Mach FFI відкладено. |
| **`darwin/thread`** | **partial** | На нативному macOS `DarwinThread.spawn` запускає синхронний зворотний виклик у новому `pthread` з власним TLS. Сторона виклику має зберігати непрозорий аргумент валідним, доки робочий потік його використовує. `join()` повертає результат робочого потоку, а повторний `join` повертає `DarwinThreadError.AlreadyJoined`. Зворотний виклик із захопленнями повертає `DarwinThreadError.CapturedCallback` ще до створення потоку. Інтерпретатор повідомляє, що ізольоване виконання `pthread` не підтримується. [Набір відповідності](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — 6м + 3в + 2р. Константи `CLOCK_*_ID` (`MONOTONIC=6`, НЕ `1` як у Linux); попарна відмінність; обмеження діапазоном ядра. Живі зчитувачі годинника відкладено. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — Кожен `pthread` володіє блоком керування, якому передує одна захищена нативна сторінка. `guard_page_size()` повертає розмір сторінки, про який повідомляє libSystem. Створення та пошук надають сирі вказівники, валідні в потоці виклику до очищення або завершення потоку. `get_tid_fast()` читає кешований ідентифікатор потоку ядра з цього відображення. Він повертає `None` до ініціалізації та після очищення. Нулі слотів контексту позначають порожні прив'язки. Набір відповідності охоплює розмір сторінки, обмеження слотів і глибини, а також вісім варіантів `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — 30м + 5в + 4р. 13-варіантний АТД `DarwinIoDriverError` + 9-варіантний `DarwinIoOpKind` + перетворювач `from_errno` + класифікатор `is_retryable` + `MAX_EVENTS=256`/`DEFAULT_TIMEOUT_NS=1e9`. Готовність перевірено з реальним каналом (`pipe`), одноразовими таймерами та відхиленою реєстрацією. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — 23м + 11в + 7і + 5р. Еквівалентність шляхів парасолькового модуля: кожне значення парасольки ↔ прямого підмодуля збережене для `libsystem`/`mach`/`errno`/`tls`/`io`/`thread`/`time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — 25м + 8в + 4р. `EAGAIN=11`, НЕ `35` як у Darwin; `EWOULDBLOCK≡EAGAIN`; 30-елементний нижній діапазон POSIX `1..=30` попарно різний + послідовний ряд; диз'юнктність предикатів. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — 17м + 6в + 3р. `PROT_*` універсальні (1/2/4); `MAP_*` специфічні для Linux (`MAP_ANON=0x20`, НЕ `0x1000` як у Darwin; `MAP_ANONYMOUS≡MAP_ANON`); перебір попарної відмінності `MAP_*`. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — 13м + 3в + 4р. 11 ідентифікаторів годинників Linux (`REALTIME=0`, `MONOTONIC=1`, НЕ `6` як у Darwin, `BOOTTIME=7`, `TAI=11`); попарна відмінність. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — 15м + 3в + 4р. Константи `auxv` `AT_*` (`NULL=0` термінатор, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33` vDSO); послідовна четвірка UID/EUID/GID/EGID. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — 16м + 3в + 4р. Прапорці `CLONE_*` (`VM=0x100 .. NEWPID=0x20000000`); `SIGCHLD=17`, НЕ `20` як у Darwin; попарно диз'юнктні + степені двійки. Живий `clone(2)` відкладено. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — 10м + 7в + 2р. Операції `arch_prctl` (`SET_GS=0x1001..GET_GS=0x1004` послідовні); `TLS_ALIGN=64` степінь двійки; `STACK_GUARD_MAGIC=0xDEAD_BEEF_CAFE_BABE`; `MAX_CONTEXT_SLOTS=256` міжплатформний інваріант із Darwin. Живий TCB відкладено. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — 18м + 4в + 4р. Константи `io_uring` `SETUP`/`ENTER`/`REGISTER`; біти `SETUP` `0..=7` послідовні; прапорці `ENTER` — степені двійки; послідовність кодів операцій `REGISTER`. Живе кільце `io_uring` відкладено. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — 23м + 5в + 5р. Архітектурно-інваріантні константи ABI: `ioctl` для termios (`TIOCGWINSZ=0x5413`), операції `fcntl` (`F_GETFD..F_SETFL=1..=4` послідовні), `FD_CLOEXEC=1`, `O_NONBLOCK=0o4000`, прапорці `wait` (степені двійки), операції `futex` (`PRIVATE = base \| 128`). Номери `SYS_*` + сирий `syscall6` відкладено. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — 15м + 4в + 3р. Номери `SYS_*` для `aarch64` (`READ=63`, НЕ `0` як на `x86_64`, `WRITE=64`, НЕ `1`, `CLOSE=57`, `OPENAT2=437` універсальний); послідовний блок читання/запису `62..=67`; `SYS_FSYNC+1=SYS_FDATASYNC`. Значення `x86_64` обмежені через `@cfg`. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — **7м + тріада властивостей/інтеграційних/регресійних**. Однобітова диз'юнктність `PROT_*`/`MAP_*` + `MAP_ANON≡MAP_ANONYMOUS` + різні додатні `errno` + перелік різних `CLOCK_*`; композиція прапорців `mmap` + класифікація `errno`; фіксація міжплатформних розбіжностей (`EAGAIN=11`, НЕ `35` як у Darwin, `MAP_ANON=0x20`, `CLOCK_MONOTONIC=1`, `CLOCK_BOOTTIME=7` лише в Linux). Валідація AOT потребує цільової платформи Linux (`@cfg(target_os="linux")`) — відкладено до раннера Linux. |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — 20м + 22в + 1р + 12і. 8-варіантний АТД `BpfError` (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`); текстова стабільність `Display`; рефлексивність `Eq` + симетричність + чутливість до корисного навантаження + міжваріантна нерівність; воронки агрегації `Result<T, BpfError>` + `List<BpfError>`; таблиця диспетчеризації класів помилок (`Permission`/`Resource`/`Verifier`/`Compat`/`NotFound`/`Helper`/`Other`) з класифікацією, що враховує `errno`. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — покрито ін'єктивність дискримінанта `MapType` і мережеві теги, межі `MapConfig`, поля дескрипторів та форми результату/буфера значень. CRUD-операції системного виклику `bpf()` потребують раннера Linux. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — покрито дискримінанти `ProgramType` та `AttachType`, цикли байткоду та дескрипторів, різні файлові дескриптори посилання/програми, поля ліцензії та форми результатів верифікатора/помилок. Живе завантаження та прикріплення потребують раннера Linux. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — покрито контракти даних реекспорту парасолькового модуля та складання програми/карти/посилання XDP. Живі `load_program`, прикріплення та операції з картами потребують раннера Linux. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — 50м + 11в + 12р + 15і. Понад 50 констант `NTSTATUS` (`STATUS_SUCCESS` / `PENDING` / `TIMEOUT` / `INVALID_HANDLE` / `ACCESS_DENIED` / `NO_MEMORY` / `OBJECT_NAME_NOT_FOUND` / …), що охоплюють усі чотири домени серйозності; диспетчеризація бітів серйозності (`is_success` / `is_information` / `is_warning` / `is_error`); методи доступу до бітових полів (`code` / `facility` / `status_code`); цикл `to_win32_error`; таблиця пошуку `name()` для кожної задокументованої гілки; допоміжні класифікатори (`is_retryable` для `STATUS_PENDING` / `is_not_found` для 4-варіантного набору `not-found` / `is_access_denied`); попарна диз'юнктність диспетчеризації серйозності над набором задокументованих гілок. **ВПРОВАДЖЕНО ФУНДАМЕНТАЛЬНЕ ВИПРАВЛЕННЯ**: `is_success` стандартної бібліотеки переписано на форму з бітом-31 `NT_SUCCESS` `((self.0 as UInt32) >> 31) == 0` замість знакового `self.0 >= 0`, що усуває дрейф знаковості перетворення VBC `UInt32 → Int32` у прохідній гілці `compile_cast`. Дефект (та відкладене виправлення генерації коду VBC) зафіксовано в `regression_test.vr` §A з повним ланцюжком ізоляції — докладніше див. в `audit.md`. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — 75м + 17в + 9р + 27і. Понад 150 констант Win32 (`MEM_*` / `PAGE_*` / `FILE_ATTRIBUTE_*` / `FILE_FLAG_*` / `CREATE_*` / `OPEN_*` / `TRUNCATE_*` / `ERROR_*` / `WAIT_*` / `INFINITE` / `FILE_NOTIFY_CHANGE_*` / `FILE_ACTION_*` / `FILE_BEGIN`/`CURRENT`/`END` / `LOCKFILE_*` / `STARTF_USESTDHANDLES` / `CREATE_NO_WINDOW` / `HANDLE_FLAG_INHERIT` / `STILL_ACTIVE` / `CREATE_SUSPENDED` / `TLS_OUT_OF_INDEXES`); зафіксовано контракт безпечності бітових масок (`MEM_*` / `PAGE_*` / `FILE_FLAG_*` / `FILE_NOTIFY_CHANGE_*` є степенями двійки + попарно різні); стандартні дескриптори як задокументовані від'ємні в доповняльному коді (`STD_INPUT=-10`/`STD_OUTPUT=-11`/`STD_ERROR=-12` як `UInt32` `0xFFFFFFF6`/`0xFFFFFFF5`/`0xFFFFFFF4`); `WAIT_FAILED ≡ INFINITE` обидва `0xFFFFFFFF` (розрізняються за контекстом виклику). Прив'язки FFI (`CreateFileW` / `ReadFile` / `WaitForSingleObject` / …) відкладено до раннера Windows. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — 32м. Новий тип `Handle` (`NULL.raw()==0`, `INVALID.raw()==-1`, `is_valid` для `NULL`/`INVALID`/довільного, цикл `raw`); прапорці атрибутів об'єкта `OBJ_*` (8 констант, включно з бітовим об'єднанням `OBJ_VALID_ATTRIBUTES=0x7F2`); стандартні права (`GENERIC_READ`/`WRITE`/`EXECUTE`/`ALL` + `DELETE`/`READ_CONTROL`/`WRITE_DAC`/`WRITE_OWNER`/`SYNCHRONIZE`); 13 констант масок доступу `FILE_*` (`FILE_READ_DATA`/`WRITE_DATA`/`APPEND_DATA`/`READ_EA`/`WRITE_EA`/`EXECUTE`/`DELETE_CHILD`/`READ_ATTRIBUTES`/`WRITE_ATTRIBUTES` + композити `FILE_ALL_ACCESS`/`FILE_GENERIC_READ`/`WRITE`/`EXECUTE`); коди диспозиції `NtCreateFile` (`FILE_SUPERSEDE`/`OPEN`/`CREATE`/`OPEN_IF`). Прив'язки `Nt*` FFI відкладено до раннера Windows. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — 15м. `MAX_CONTEXT_SLOTS=256` + `CONTEXT_STACK_DEPTH=8` (міжплатформні інваріанти, що збігаються з Linux/Darwin); `TCB_MAGIC=0x5645_5255_4D5F_5443` ("VERUM_TC", 16 шістнадцяткових цифр / 64 біти); `DEFAULT_STACK_SIZE=1 MiB`; `GUARD_PAGE_SIZE=4 KiB`; 8-варіантний АТД `WindowsTlsError` (`NotInitialized` / `AlreadyInitialized` / `AllocationFailed{code,size}` / `InvalidSlot{slot}` / `StackOverflow{slot}` / `StackUnderflow{slot}` / `InvalidTcb` / `TlsIndexExhausted`) із циклом корисного навантаження + текстовою стабільністю `Display`. Алокація TCB / `TlsAlloc` / `ctx_push` / `ctx_pop` / `ctx_get` / `ctx_set` відкладено до раннера Windows. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — 27м. Константи шкали одиниць (`NANOS_PER_SEC=10^9`, `NANOS_PER_MILLI=10^6`, `NANOS_PER_MICRO=10^3`, `MILLIS_PER_SEC=10^3`, `MICROS_PER_SEC=10^6`, `FILETIME_UNITS_PER_SEC=10^7`, `WINDOWS_EPOCH_OFFSET=116444736000000000`) + закони міжодиничної еквівалентності (`NANOS_PER_SEC == NANOS_PER_MILLI × MILLIS_PER_SEC`; `NANOS_PER_MILLI == NANOS_PER_MICRO × 1000`); новий тип `WindowsDuration` — `from_nanos`/`micros`/`millis`/`secs` + цикл `as_*` + `zero`/`is_zero` + `add`/`sub` (із насиченням на нулі) / `mul` / `div` + `subsec_nanos` / `subsec_millis` на цілосекундних і дробових вхідних даних + міжмасштабна еквівалентність 1с/1мс/1мкс. `WindowsInstant` (`QueryPerformanceCounter`) + `sleep` + `system_time` відкладено до раннера Windows. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — 19м. `DEFAULT_THREAD_STACK_SIZE=1 MiB`; константи автомата станів `Once` (`ONCE_INIT=0`, `ONCE_RUNNING=1`, `ONCE_COMPLETE=2` — попарно різні вартові значення для 3-станового шаблону CAS); 11-варіантний АТД `WindowsThreadError` (`CreateFailed`/`JoinFailed`/`SuspendFailed`/`ResumeFailed`/`MutexInitFailed`/`MutexLockFailed`/`CondInitFailed`/`CondWaitFailed` кожен із `code:UInt32` + `TlsInitFailed`/`AlreadyJoined`/`AlreadyDetached`) із циклом корисного навантаження + текстовою стабільністю `message()` для варіантів з одиничним корисним навантаженням. `spawn`/`join`/`Mutex`/`Condvar`/`SpinLock`/`Once`/`futex_wait`/`wake` відкладено до раннера Windows. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — 22м. POSIX-сумісні сокетні константи із зафіксованим каталогом міжплатформних розбіжностей: `AF_INET=2` (POSIX) / `AF_INET6=**23**` (специфічно для Windows, НЕ `10` як у Linux); `SOCK_STREAM=1` / `SOCK_DGRAM=2` (POSIX); `SOCK_NONBLOCK=**0**` / `SOCK_CLOEXEC=**0**` (Windows використовує `ioctlsocket(FIONBIO)` + `SetHandleInformation`, а НЕ прапорці типу `socket()`); `IPPROTO_TCP=6` / `IPPROTO_UDP=17` (IANA); `SOL_SOCKET=**0xFFFF**` (специфічно для Windows, НЕ `1` як у Linux); `SO_ERROR=**0x1007**` (специфічно для Windows); `SHUT_RD`/`WR`/`RDWR=0`/`1`/`2` (POSIX); `MSG_PEEK=2` (POSIX); `MSG_DONTWAIT=**0**` (у Windows відсутній `MSG_DONTWAIT`); `SOCKET_ERROR=-1` (POSIX-сумісне); `INVALID_SOCKET=**0xFFFFFFFFFFFFFFFF_u64**` (специфічно для Windows, `SOCKET` є беззнаковим `UINT_PTR`); цикл перетворення форми записів `WindowsSockaddrIn` / `WindowsSockaddrIn6` з 16-байтовим буфером IPv6-адреси. Прив'язки FFI `ws2_32.dll` відкладено до раннера Windows. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — 7м. `MAX_EVENTS=256` (ліміт вибірки з черги IOCP); `DEFAULT_TIMEOUT_MS=1000` / `DEFAULT_TIMEOUT_NS=10^9` з міжодиничною еквівалентністю `NS / 10^6 == MS`; цикл перетворення нового типу `WindowsIoToken` із вартовими значеннями `0` і `0xFF..FF`. `IocpDriver` / `async_read` / `async_write` / `IocpEventIter` відкладено до раннера Windows. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 21м. Досяжність через парасольковий модуль + збереження значень у всіх 8 підмодулях Windows — кожен задокументований реекспорт (`NtStatus` + `STATUS_*` / константи `Handle` `kernel32` + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / константи TLS / шкала одиниць часу / каталог розбіжностей POSIX-сумісності winsock) розв'язується під час компіляції та видає очікуване значення під час виконання. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — набори модульних, інтеграційних, регресійних тестів і тестів властивостей. Буферна арифметика `StackAllocator` (округлення вирівнювання, послідовні виділення, вартове значення OOM повертає 0, семантика скидання) + інваріант `used() + remaining() == capacity()` + монотонне спадання `remaining` + контракт вирівнювання відносно бази буфера + фіксація класу дефектів «OOM НЕ просуває зміщення». Інваріанти порожності/повноти/`len` у `RingBuffer` для додатних та нульової ємностей. Вичерпна 3-варіантна диспетчеризація `PanicAction`. Інтеграція: воронка OOM `Maybe<Int>` + шаблон таблиці структур завантажувача + співіснування двох незалежних алокаторів + збирання вказівників `List<Int>` у висхідному порядку. Волатильні `push`/`pop` MMIO + шляхи, обмежені `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / користувацький обробник), відкладено до `vcs/specs/L0-critical/embedded/`. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — набори модульних, інтеграційних, регресійних тестів і тестів властивостей. Тотожність `block_on` на межах `Int`/`Text`/`Bool`/`Int.max`/`Int.min`; тотожність вбудованого виконання `spawn_sync` на 3 формах функцій; двостановий життєвий цикл `SyncChannel<T>` (`Empty → Full(T) → Empty`) + `send` на `Full` зберігає наявне значення (фіксація класу дефектів) + `recv` на `Empty` дає `None` + N-циклове чергування повертає в `Empty`; перебір тотожності корисного навантаження `NoOpMutex<T>` над доменом `Int` + `lock`/`unlock` зберігає значення. Інтеграція: конвеєр виробника/споживача `SyncChannel`, що вичерпує `List<Int>` в акумулятор + збирає отримане назад у `List` + 8-цикловий шаблон повторної передачі; корисне навантаження користувацького запису `NoOpMutex<IntPair>`. Верифікація режиму збірки `@cfg(runtime="none")` + відхилення `select!`/каналів під час компіляції відкладено до `vcs/specs/L0-critical/`. |
| `mod.vr` (парасолька)| **complete** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — набори модульних, інтеграційних, регресійних тестів і тестів властивостей. Закони еквівалентності шляхів: `PAGE_SIZE ↔ common.PAGE_SIZE` / `MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS` / `CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH` / `USIZE_BITS ↔ bitfield.USIZE_BITS`. Інваріанти констант (`PAGE_SIZE` додатний + степінь двійки + ≥ 4096; `MAX_CONTEXT_SLOTS` додатний + степінь двійки; `USIZE_BITS` кратний байту + ≥ 32). Збереження тотожності типів через парасольковий модуль + прямі шляхи підмодулів для `OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `MemoryOrdering`, `MapFlags`. Платформно-умовні реекспорти (`linux`/`darwin`/`windows`) + парасолькові монтування `@cfg(runtime=*)` відкладено до поплатформних специфікацій `vcs`. |

---

## Бітові поля та MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — примітиви бітових маніпуляцій {#core-sys-bitfield-bit-manipulation-primitives}

> **Статус: regression-only**.
>
> 8 вільних функцій плюс `field_mask` і `USIZE_BITS` реалізовано в
> `core/sys/bitfield.vr` і маршрутизуються через реекспорт `bitfield.{...}` у
> `core/sys/mod.vr`. Реалізація є `pure`,
> `@inline(always)`, без розгалужень, окрім задокументованих меж
> `width == 0` / `width >= USIZE_BITS` — за умови
> мономорфізації кожен виклик згортається до однієї-двох інструкцій ЦП
> і підлягає згортанню констант, коли аргументи є
> константами часу компіляції.
>
> Набір тестів відповідності є **повним** —
> дефект міжмодульної диспетчеризації вільних функцій закрито
> (див.
> [core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md)).
> Набори модульних, інтеграційних, регресійних тестів та тестів властивостей усі
> зелені під `--interp`.
>
> **AOT:** два специфічні для AOT дефекти компілятора, які блокували
> модуль `bitfield` під `verum test --aot`, закрито — **D1**
> (`AOT-UMBRELLA-REEXPORT-1`): вільні функції `bitfield` реекспортуються
> через парасольку `core.sys`, і сувора (AOT) компіляція не могла
> розв'язати `mount core.sys.{extract_bits}` (`E100 unbound variable`); і
> **D7** (`AOT-NOT-USIZE-1`): побітове НЕ `!mask` над `USize` відхилялося
> перевіряльником типів. Обидва виправлено в `verum_types`
> (див. `defect-class-catalogue` §21/§22 — репозиторій verum, `docs/architecture/defect-class-catalogue.md`).
> Гістограма збоїв AOT зменшилася з ~2000 помилок `unbound` + 147 помилок `NOT`
> до нуля за цими класами; повний стабільний зелений прогін AOT очікує
> на стабільне середовище збірки.


#### Канонічний інтерфейс API {#canonical-api-surface}

Усі операції працюють над `USize` — нативним для платформи словом бітового поля,
що поєднується з універсальною мовою `to_bits / from_bits` протоколу `BitfieldElement`.
На будь-якій 64-бітній цільовій платформі зниження в LLVM
побітово ідентичне до `UInt64`; на 32-бітних вбудованих цільових платформах
`USize` звужується до 32 бітів, і операції дотримуються цього.

```verum
mount core.sys.bitfield;

// --- Константа бітової ширини ----------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Операції над одним бітом ---------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Операції над маскою --------------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Операції над полем ---------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Таблиця меж {#boundary-table}

Нехай `N = USIZE_BITS`. Кожна операція над полем виносить граничні випадки
поза гарячий шлях, щоб виклик був тотальним на `0..=N` незалежно від
особливостей набору інструкцій хоста.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (без поля, без змін) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (повна) | `value` (повне наскрізне читання) | `bits` (повний перезапис) | `!0` (усі одиниці) |

Винесення `width >= USIZE_BITS` існує тому, що LLVM визначає `shl ?, N`
як `poison`, коли `N >= bit_width`; на `x86_64` кремній додатково маскує
лічильник зсуву до `N-1`, даючи `1 << 0 = 1` замість «усіх
одиниць». Без цього винесення вираз гарячого шляху призводив би до UB на
межі; з ним кожен виклик є визначеним.

#### Алгебраїчні закони {#algebraic-laws}

Кожна операція має алгебраїчний контракт:

| Операція | Закон |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Ідемпотентність**: повторне застосування з тією самою маскою/індексом дає той самий результат, що й однократне. |
| `toggle_bit` | **Самооберненість**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Цикл перетворення**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` для будь-яких `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Диз'юнктне об'єднання**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`, коли `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Незалежність суміжних полів**: залишає кожен біт поза `[o, o + w)` незмінним. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` для кожного `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (однобітова форма є формою з маскою, спеціалізованою до одиничної маски). Те саме для `clear_bit` ↔ `clear_bits`. |

#### Контракти сторони виклику (НЕ перевіряються під час виконання) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  для операцій *_bit
offset + width <= USIZE_BITS    для *_bits / extract / insert
width <= USIZE_BITS             для field_mask / extract / insert
```

Порушення цих умов непомітно дає значення `LLVM-poison`
базового зсуву; подальші обчислення залишаються визначеними, але містять сміття.
Точки виклику, згенеровані для бітових полів, доводять ці інваріанти з
навколишніх анотацій `@bits(N)`, тож перевірки під час виконання були б
чистими накладними витратами.

#### Приклад — запакований відлік датчика {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16-бітний запакований відлік: 4-бітний канал | 12-бітне значення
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

Ці протоколи лежать в основі типів з анотацією `@bitfield`, які генерує компілятор (див.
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
`@bitfield`. Поля бітових полів мають одне абсолютне обмеження: їхню
адресу не можна брати (`&field` заборонено). Загальна кількість бітів має
бути вирівняна до межі байтів (або використовуйте явний `@padding`).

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
дефекти рівня мови, які заважають набору стати зеленим під час
виконання; кожен має власне завдання на треку реалізації мови.

| # | Дефект | Статус |
|---|---|---|
| 1 | Міжмодульна диспетчеризація вільних функцій непомітно повертала `Unit`/nil під час виконання в інтерпретаторі — це зачіпало кожну точку виклику `mount X.{free_fn}` та `module.fn(args)`. | **закрито** |
| 2 | `mount X.{public_const}` не реєструє ім'я для генерації коду, тож міжмодульний імпорт `public const` повідомляє про невизначену змінну. Обхідний шлях: `mount X; X.CONST`. | частковий — форма з голим монтуванням працює; вибіркова форма — ні |
| 3 | Паралельні реалізації `UInt64` у `core.math.bits` раніше спричиняли те, що генерація коду диспетчеризувала виклик до хибної реалізації під час мономорфізації. **Усунуто** зведенням до єдиного канонічного місця (`core.sys.bitfield`); зафіксовано в `regression_test.vr` для запобігання повторній появі. | закрито |
| 4 | AOT-компіляція може повідомляти `undefined variable: <VariantName>` для голого варіанта у виразі повернення стандартної бібліотеки, наприклад `resolution_for` у `core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr`. Кваліфікація варіанта (`Resolution.RsSeconds`) є задокументованим обхідним шляхом. | Відкрито: типи повернення в оголошеннях мають досягати пошуку варіанта в позиції виразу. |

Ці дефекти НЕ є специфічними для `core.sys.bitfield` — це
фундаментальні прогалини рівня мови, які каскадно впливають на кожен модуль, що
використовує міжмодульні виклики вільних функцій. Закриття будь-якого з них
одразу розблоковує покриття в багатьох залежних модулях.

### MMIO — введення-виведення з відображенням у пам'ять {#mmio-memory-mapped-i-o}

```verum
// Режим визначає, що дозволяє апаратне забезпечення, а не порядок
// доступу — кожен доступ MMIO є волатильним за побудовою.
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

Використовуйте `volatile_load_acquire`, коли подальші операції з пам'яттю повинні слідувати за
читанням регістра. Використовуйте `volatile_store_release`, коли попередні операції повинні
передувати запису в регістр. `core.sys.mmio` також експортує `BarrierKind`
для викликів `barrier`. Поточна хостова реалізація `barrier`
має порожнє тіло.

### Переривання {#interrupts}

`core.sys.interrupt.InterruptCell<T>` зберігає одне значення. Синхронний зворотний виклик, переданий до `try_with`, бере у володіння це значення й повертає `(replacement, result)`. Комірка встановлює заміну та повертає `Result.Ok(result)`. Результат може позичати значення, надане незалежно стороною виклику.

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

Рекурсивний виклик або інша сторона виклику, що намагається оновити ту саму комірку, негайно отримує `Result.Err(InterruptCellError.Busy)`. Якщо зворотний виклик розгортає стек, охоронець звільняє комірку, а подальший доступ повертає `InterruptCellError.Poisoned`. Сторона виклику з виключним доступом до комірки може використати `get_mut()`, щоб отримати `Result<&mut T, InterruptCellError>`.

`with_disabled` застосовує таке саме оновлення всередині `CriticalSection`. Його охоронець зберігає та відновлює локальну маску переривань на цільових платформах, які реалізують апаратне маскування переривань. У хостованому процесі цією маскою керує операційна система, а блокування комірки серіалізує оновлення.

---

## Побайтове блокування файлів — `sys.locking` {#byte-range-file-locking-sys-locking}

Рекомендаційне побайтове блокування, типізоване та безпечне за повноваженнями. Обгортає
`fcntl(F_OFD_SETLK)` на Linux та macOS і
`LockFileEx` на Windows. Використовується модулем [`core.database`](/uk/docs/stdlib/database)
для реалізації 5-станового протоколу блокування SQLite.

```verum
mount core.sys.locking.{LockRegion, FileLockKind, LockHandle, try_lock, unlock};

public type LockKind is Shared | Exclusive;     // без варіанта Unlock — розблокування поглинає
public type LockRegion is { start: Int, length: Int };  // length == -1 ⇒ до EOF
public type LockError is
      Conflict(owner_pid: Maybe<Int>)           // EAGAIN / EWOULDBLOCK
    | IoFailure(OSError);

public type affine LockHandle is { /* ... */ }; // RAII; має бути поглинутий
```

### Основний інтерфейс {#core-surface}

```verum
public fn try_lock(fd: FileDesc, region: LockRegion, kind: LockKind)
    -> Result<LockHandle, LockError>;

public fn unlock(handle: LockHandle) -> Result<(), LockError>;

// Зручні методи для однобайтових блокувань (SQLite PENDING_BYTE / RESERVED_BYTE)
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

Анотація **affine** на `LockHandle` — це поверхня безпеки:
дескриптор можна перемістити, але не скопіювати, а скидання без виклику
`unlock` є помилкою компіляції. Блокування не може витекти на базовому
`fd`.

Рекомендаційне на POSIX, обов'язкове на Windows. NFS не підтримується —
`try_lock` на `fd` з NFS повертається як `IoError(OSError)` замість того,
щоб мовчки повертати «успіх».

## Стійке до збоїв збереження — `sys.durability` {#crash-safe-persistence-sys-durability-1}

Іменовані реекспорти примітивів стійкості всередині `sys.common`.
Окремий модуль дає змогу сторонам виклику задекларувати свій намір у місці
імпорту:

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| Функція | Поведінка |
|----------|-----------|
| `full_fsync(fd)` | Linux: `fsync(fd)`. macOS: `fcntl(fd, F_FULLFSYNC)`. Windows: `FlushFileBuffers(handle)`. Повертає керування лише після того, як дані опиняються на стабільному носії — не просто в сторінковому кеші ОС. |
| `sync_directory(path)` | Відкрити каталог лише для читання, виконати `fsync` на ньому, закрити. Потрібно на POSIX після `rename`/`unlink`/`creat`, щоб зміна імені пережила зникнення живлення. Порожня операція на Windows (NTFS журналює оновлення каталогів синхронно). |

Використовується модулем [`core.database`](/uk/docs/stdlib/database) між скиданням
кадрів WAL і контрольною точкою; модулем [`core.io.atomic_write`](/uk/docs/stdlib/io)
для шаблону перейменування після запису; будь-де для кешів на основі файлів.
Відмінність `F_FULLFSYNC` важлива на macOS — звичайний `fsync()`
на Darwin **не** скидає кеш запису диска.

---

## Контроль доступу за повноваженнями (`#12` / P3.2) {#permission-gating-12-p3-2}

Кожен інтринсик сирого системного виклику (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) реєструється з маркером
`IntrinsicHint.RequiresPermission`. Генератор коду звертається до
цього маркера, щоб вставити бар'єр
`__permission_check(scope, target) -> Result<(), PermissionDenied>`
перед тілом інтринсика, тож контексти зі списку заборонених
(скрипти в пісочниці, підпрограми зі звуженими повноваженнями) отримують
типізовану відмову замість тихого доступу до ресурсів ОС.

Маркер забезпечується на рівні реєстру інтринсиків двома
фіксуючими перевірками:

- Кожен інтринсик категорії `Syscall` несе цю підказку; нові,
  додані без неї, голосно завершуються помилкою під час побудови реєстру.
- Інтринсики `Time`, `Platform` і `Logging`, які мають
  `IoEffect`, НЕ ПОВИННІ нести `RequiresPermission`. Їхнє обмеження
  змушувало б кожен виклик `print()` та `monotonic_nanos()` проходити через
  маршрутизатор повноважень без жодної користі для безпеки (немає керованих
  стороною виклику цільових ресурсів).

Вставлення перевірки на боці генерації коду (з кешуванням за парою `(scope, target)`
для накладних витрат ≤ 2 нс у прогрітому стані) є наступною фазою.

## Платформно-специфічні модулі {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// Прямі системні виклики (обмежені повноваженнями — усі 7 мають IntrinsicHint.RequiresPermission)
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

Стандартні потоки Windows розв'язують `FileDesc.STDIN`, `FileDesc.STDOUT` та `FileDesc.STDERR` через `GetStdHandle`. Інші файлові дескриптори містять свої наявні дескриптори Win32. Синхронні читання та записи передають байтовий буфер до `ReadFile` або `WriteFile` і повідомляють кількість байтів, яку повертає Windows. Читання, яке натрапляє на кінець файлу або розірваний канал, повертає нуль байтів.

`core.sys.windows.kernel32` імпортує `GetStdHandle`, `GetLastError`, `ReadFile` та `WriteFile` із `kernel32.dll` із системною конвенцією викликів. Він також оголошує API для файлів та віртуальної пам'яті, такі як `CreateFileW`, `VirtualAlloc` і `VirtualFree`. Нативні файлові API, такі як `NtCreateFile`, оголошені в `core.sys.windows.ntdll`. Драйвер портів завершення введення-виведення Windows доступний як `core.sys.windows.IocpDriver`.

---

## Альтернативні середовища виконання {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// Стековий алокатор (без купи)
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // скинути до позначки

// Асинхронні заглушки (синхронна прокладка)
// async {...}.await   компілюється в блокувальне виконання
```

### `no_runtime` (`@cfg(runtime = "no_runtime")`) {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// Усі операції з купою повертають None / помилку
// Асинхронність викомпілюється
// Використовується для запуску ядра, завантажувачів
```

---

## Перехресні посилання {#cross-references}

- **[mem](/uk/docs/stdlib/mem)** — `os_alloc` живить сегментний алокатор.
- **[io](/uk/docs/stdlib/io)** — файлові операції викликаються через `sys.file_ops`.
- **[net](/uk/docs/stdlib/net)** — TCP/UDP використовує `sys.net_ops` і рушій введення-виведення.
- **[async](/uk/docs/stdlib/async)** — виконавець використовує рушій введення-виведення для відстеження готовності.
- **[intrinsics → runtime](/uk/docs/stdlib/intrinsics)** — низькорівневі інтринсики часу, TLS та системних викликів.
