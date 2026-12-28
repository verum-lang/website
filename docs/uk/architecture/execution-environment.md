---
sidebar_position: 15
title: "Середовище виконання (θ+)"
description: "Як пам'ять, повноваження, відновлення після помилок і конкурентність об'єднуються в єдиній структурі часу виконання — внутрішня будова середовища виконання Verum, задокументована відповідно до реалізації."
locale: "uk"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/uk/docs/architecture/execution-environment"
---

# Уніфіковане середовище виконання (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` зберігає налаштування пам'яті, прив'язки повноважень,
стан відновлення та ідентифікатор задачі явно створеного середовища виконання.
`ExecutionEnv.new()` створює автономний корінь. `core.runtime.run` передає
новий корінь у синхронний зворотний виклик як `&mut ExecutionEnv`. Запозичення
має залишатися в межах зворотного виклику. `fork()` створює дочірнє середовище з
власним ідентифікатором і посиланням на ідентифікатор батьківського середовища.

## Швидкий старт {#quick-start}

Надайте явне значення контексту та прочитайте його через межу виклику, щоб побачити модель залежностей середовища виконання Verum у дії:

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## Поля середовища {#environment-fields}

| Розділ | Вміст |
| --- | --- |
| Заголовок | Ідентифікатор середовища, час створення, батьківський ідентифікатор, прапорці |
| `MemoryContext` | Рівень CBGR, алокатор, трекер поколінь, стан межі передачі (`send-boundary`) |
| `CapabilityContext` | Слоти контексту та динамічні прив'язки |
| `RecoveryContext` | Супервізор, запобіжники (circuit breakers), політики повторних спроб, відкладені обробники |
| `ConcurrencyContext` | Планувальник, драйвер вводу-виводу, ізоляція, паралелізм та ідентифікатор задачі |

## Опора 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

Автономний корінь не має прикріпленого алокатора. Налаштоване середовище запозичує алокатор у свого батьківського профілю.

### Рівні безпеки часу виконання (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` у `core/runtime/env.vr` вибирає налаштування середовища
для поточної збірки: `Tier0_Full` за `@cfg(debug_assertions)`, `Tier3_Unchecked`
за `@cfg(runtime = "embedded")` та `Tier1_Epoch` в інших випадках.

Попосилальний рівень, який компілятор фактично призначає, — це
триваріантний `CbgrTier` у `crates/verum_cbgr`; див.
[рівні виконання](/uk/docs/architecture/runtime-tiers), щоб дізнатися, чому ці два
переліки не збігаються. Чотири варіанти нижче є власним переліком цього поля:

| Варіант           | Проєктний бюджет на розіменування | Гарантія                                            |
|-------------------|-----------------------------------|-----------------------------------------------------|
| `Tier0_Full`      | ціль < 15 нс                      | Повний CBGR: покоління + епоха + межі               |
| `Tier1_Epoch`     | бюджет ~8 нс                      | Лише покоління + епоха                              |
| `Tier2_Gen`       | бюджет ~3 нс                      | Лише покоління                                      |
| `Tier3_Unchecked` | 0 нс                              | Без перевірок часу виконання (вимагає `unsafe`)     |

Для окремих посилань компілятор обирає мінімальний `CbgrTier`, надійність якого
він може довести. Див. [внутрішню будову CBGR](/uk/docs/architecture/cbgr-internals),
щоб ознайомитися з аналізом втечі (escape analysis), який керує цим вибором.

### Семантика розгалуження (дочірні задачі) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // нове покоління
        send_boundary:       true,                // позначає перетин межі задач
        send_boundary_count: 0,
    }
}
```

Дочірнє середовище успадковує алокатор і починає роботу з власним трекером поколінь.
Розгалуження встановлює його прапорець `send_boundary`.

Кожне виділення `Shared<T>` несе власні сильний і слабкий лічильники. Новий
власник починає із сильним лічильником, що дорівнює одиниці. Клонування власника
підвищує цей лічильник до двох. Коли клонований власник виходить зі свого блоку,
лічильник повертається до одиниці.

## Опора 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Надання та отримання значення {#providing-and-retrieving-a-value}

Створіть `CapabilityLoan<T>` із наявного значення та передайте посилання на
цей тримач у `provide`. Прив'язка утримує тримач запозиченим. І тримач,
і його значення мають залишатися живими до останнього використання середовища. `get<T>()`
повертає `Maybe<&T>` і звіряє запитаний тип із типом, зареєстрованим
тримачем. Інший запис з ідентичними полями є іншим типом.
Нативна компіляція цього перевіреного пошуку зупиняється на тесті типу
часу виконання. Інтерпретатор підтримує його у скомпільованому з вихідного коду та збереженому байткоді.

### Нумеровані слоти {#numbered-slots}

`set_slot` встановлює типізований тримач за явним індексом. `get_slot<T>` перевіряє
межі слота та зафіксований тип. Нумеровані записи та динамічні записи
мають окремі таблиці. Пошук може повернути `Maybe.None` без звернення до значення.

### Розгалуження прив'язок {#forking-bindings}

`fork()` копіює обидві таблиці прив'язок. Батьківське та дочірнє середовища можуть
читати те саме надане значення. Заміна прив'язки в дочірньому середовищі залишає
батьківську таблицю незмінною. Початковий тримач має залишатися живим, доки на нього
посилається хоча б одна з таблиць.

## Опора 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Відмовостійкість, інтегрована з деревом супервізії. Ключова
деталь полягає в тому, що типові випадки зберігаються **вбудовано (inline)**, а не в купі:
гарячий шлях не виконує жодного виділення пам'яті.

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` — 64 байти {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // до 24 байтів UTF-8 вбудовано
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // для перевірки у стані HalfOpen
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Кожне середовище володіє вісьмома компактними слотами `EnvInlineCircuitBreaker`
і таблицею переповнення (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`).
Компактний слот зберігає ім'я сервісу завдовжки до 24 байтів UTF-8, 16-бітні
лічильники відмов (`<= 65535`) і пробних запусків (`<= 65535`), а також
32-бітний час очікування в мілісекундах (`<= 4294967295`). Ширші політики, довші
імена та додаткові записи потрапляють до таблиці переповнення; повторна реєстрація
вбудованого сервісу з параметрами поза компактними межами звільняє його вбудований
слот і переносить запис до `overflow`. Сервіси реєструються за допомогою
`register_circuit_breaker` і запитуються через `get_circuit_breaker`, який
повертає `Maybe.None` для незареєстрованого імені.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 байти {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // використовується для пошуку за типом помилки
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Чотири слоти утримують вбудовані політики повторних спроб (`EnvInlineRetryPolicy`
у складі `RecoveryContext` у `core/runtime/env.vr`, що використовує наведену
вище розкладку з полями `backoff_strategy`, `jitter_factor` і
`_padding: [Byte; 12]`; у `core/runtime/recovery.vr` визначено окремий
32-байтний тип `InlineRetryPolicy` із полями `backoff_type`, `jitter_type`,
`jitter_value` та `_padding: [Byte; 11]`). Необов'язкова таблиця
`retry_policies_overflow` належить середовищу.

### Правила успадкування {#inheritance-rules}

Дочірнє середовище успадковує супервізора та налаштування повторних спроб. Воно починає роботу
з порожніми таблицею запобіжників і стеком відкладених обробників. Батьківське середовище
зберігає власні таблиці.

### Відкладені обробники {#deferred-handlers}

`push_defer` реєструє `fn()` у цьому середовищі. `run_defers()` вилучає
обробники у зворотному порядку реєстрації та викликає кожен із них один раз. Цей явний
стек можна використовувати незалежно від лексичного `defer` у мові.

## Опора 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

Щойно створене середовище має власний ідентифікатор задачі. Розгалуження фіксує батьківський
ідентифікатор, успадковує налаштовані сервіси та починає роботу з власним сховищем локальних
змінних задачі. Автономний корінь залишає виконавець і драйвер вводу-виводу порожніми.

## Моделі ізоляції {#isolation-models}

`Shared`, `SendOnly` та `Full` є налаштуваннями середовища. Встановлення перевизначення
ізоляції або пріоритету в `SupervisorSpawnConfig` описує дочірню задачу з обмеженою областю
видимості. API відокремленого подання повертає future викликувачу для налаштувань,
які його планувальник не може застосувати.

## Профілі часу виконання {#runtime-profiles}

Стандартна бібліотека організована навколо **шести профілів часу виконання**, позначених
атрибутом `@cfg(runtime = "...")` у `core/runtime/` та `core/sys/`. Таксономія
відповідає **[Рівням та профілям часу виконання](/uk/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**:

:::caution{title="Вибір профілю часу виконання"}
Ці шість профілів визначають проєктну таксономію стандартної бібліотеки, і
модулі відповідно мають атрибути `@cfg(runtime = "...")`. Прапорця CLI або ключа
маніфесту `[build] runtime` для вибору профілю немає, а відхилення непідтримуваних
можливостей на етапі збірки (наприклад, відмова в компонуванні `Heap<T>` за умов
`no_heap`) не реалізовано. Прекомпілятор стандартної бібліотеки виключає профілі
`embedded` та `none` через `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` у
`verum_compiler::module_utils`, тоді як решта чотири залишаються скомпільованими.
:::

| Профіль | Виконавець | Купа | Потоки | Драйвер вводу-виводу | Сценарій використання |
|---|---|---|---|---|---|
| `full` | З перехопленням роботи (work-stealing) | Системний алокатор | Потоки ОС | `io_uring` / `kqueue` / IOCP | Сервери, CLI, настільні застосунки |
| `single_thread` | Кооперативний | Системний алокатор | Лише поточний | Однопотоковий реактор | WASM, браузер, одноядерні вбудовані системи |
| `no_async` | — | Системний алокатор | Потоки ОС | Блокувальний POSIX / Windows | Пакетні утиліти, CLI без future |
| `no_heap` | Кооперативний | Лише стек | Лише поточний | Лише опитування (polling) | Системи реального часу, критичні до безпеки |
| `embedded` | — | Лише стек | Лише поточний | Лише MMIO / регістри | Мікроконтролери, автономне середовище (freestanding) |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Лише стек | Лише поточний | Немає | Повна відсутність середовища виконання — `core/sys/no_runtime.vr` |

У `core/runtime/config.vr` профілі `FullRuntime`, `SingleThreadRuntime` та
`SyncRuntime` реалізують `RuntimeIoDriver` через `PlatformIOEngine` (обмежені
блокувальні передачі під час `submit` із чергою власних завершень одноразової
доставки), тоді як `@cfg(any(runtime = "no_heap", runtime = "embedded"))`
зіставляє обидва профілі `no_heap` та `embedded` з `EmbeddedRuntime`
(`StackAllocator<4096>`, `NoopExecutor`, `NoopDriver`).

## Область видимості та життєвий цикл задачі {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` перевіряє `ctx_has(RUNTIME_SCOPE_SLOT)` (слот
`12_u8`), щоб повідомити, чи перебуває поточний потік в активній області
середовища виконання. `run`, `run_operation` (через `RuntimeOperation`) та
`with_runtime<R, F>` входять в афінний `RuntimeFrame`, який поміщає у стек
локальний для потоку кадр контексту та записує його токен у `RUNTIME_SCOPE_SLOT`,
повертаючи `Result<(), RuntimeScopeError>` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
`with_runtime` також обгортає ініціалізований профіль в афінний `RuntimeOwner<R>`,
чий `Drop` викликає `profile.shutdown()` після завершення зворотного виклику й
середовища. Вкладені області створюють незалежні кадри та отримують окремі
середовища; під час повернення або розкручування стека (unwind) інтерпретатор
відновлює попередні локальні для потоку слоти контексту. Нативне розкручування
стека може зазнати невдачі до досягнення зворотного виклику.

Середовище передається безпосередньо в обмежений областю зворотний виклик як
`&mut ExecutionEnv`, а не через глобальний пошук або окремі функції входу/виходу.
`ExecutionEnv` надає `id()`, `parent_id()`, `age_nanos()`, `memory()` /
`memory_mut()`, `capabilities()` / `capabilities_mut()`, `error_recovery()` /
`error_recovery_mut()`, `concurrency()` / `concurrency_mut()` і `cleanup()`
(який також автоматично викликається через `Drop`).

`SupervisorSpawnConfig.apply_to_env(parent.fork())` застосовує типізовані прив'язки
та підтримувані налаштування середовища до дочірнього середовища з обмеженою областю видимості.
Повернуте середовище зберігає запозичення своїх провайдерів і залишається в їхній області видимості.
Відокремлене подання використовує активний `AsyncRuntime` і типізований `JoinHandle`. Відхилене
подання повертає початковий future через `ConfiguredSpawnError`. Див.
[довідник стандартної бібліотеки з часу виконання](/uk/docs/stdlib/runtime#execution-environment-runtime-env).

Впровадження залежностей на рівні мови та асинхронне опитування мають власні
API. Застосунок може використовувати явні прив'язки повноважень незалежно від
`provide` та `using`.

## Байткод і межа ОС {#zero-ffi-execution-path}

Середовище виконання моделює операції ОС через **інтринсики VBC та системні коди операцій**,
визначені у `crates/verum_vbc/src/instruction.rs`. Таблиці нижче описують
межу байткоду; вони самі по собі не визначають, як обробник інтерпретатора
або нативне зниження (lowering) звертаються до ОС.

### Прямі системні коди операцій (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| Код операції | Назва | Роль |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Прямий системний виклик Linux: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Відображення області пам'яті (`sys.mmap`) |
| `0xE2` | `Munmap` | Скасування відображення області пам'яті (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Атомарне читання (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Атомарний запис (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Атомарне порівняння з обміном (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Бар'єр пам'яті (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Подання операцій вводу-виводу до активного рушія вводу-виводу (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Опитування активного рушія вводу-виводу щодо завершень |
| `0xE9` | `TlsGet` | Читання слота локального сховища потоку (TLS) |
| `0xEA` | `TlsSet` | Запис у слот локального сховища потоку (TLS) |

### Шлюзи розширених системних родин (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Розширені системні родини використовують обгорнуте кодування
`[opcode][sub_op:u8][len:varint][operands...]`:

| Код операції | Шлюз | Перелік підкодів операцій | Охоплені операції |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Монотонний годинник, годинник реального часу та процесорного часу (`clock_gettime`), `nanosleep`, мілісекундний сон, x86_64 `rdtscp` |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, змінні середовища/argv, операції зі слотами контексту, очікування готовності вводу-виводу, інтроспекція рівнів, трасування стека |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Операції Apple/Mach: `vm_allocate` / `vm_deallocate` / `vm_protect`, семафори Mach, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | Кросплатформний `futex` / `__ulock_wait`, спінлоки, паркування/розпаркування потоків, waitgroup, атомарні операції RMW, бар'єри потоку/компілятора, операції зі слотами TLS |

Байткод модуля `cog` і задекларовані повноваження можна валідувати автономно.
Така валідація не доводить залежності інтерпретатора чи
згенерованого виконуваного файлу. Обробники хост-інтерпретатора можуть використовувати базові
бібліотеки ОС; згенерований AOT-код має відповідати суворій цільовій межі
без libc, і жоден рівень не може використовувати проєктні проміжні шари C/C++ для
операцій Verum. Обидва рівні мають реалізовувати однакову задекларовану семантику
операцій. Див.
[окремі перевірки артефактів хоста та AOT](/uk/docs/architecture/no-libc-architecture).

## Див. також {#see-also}

- **[Рівні виконання](/uk/docs/architecture/runtime-tiers)** — вибір між
  інтерпретатором і AOT та як θ+ взаємодіє з кожним із них.
- **[Асинхронність і конкурентність](/uk/docs/language/async-concurrency)** —
  планування та очікування завершення на рівні мови.
- **[Внутрішня будова CBGR](/uk/docs/architecture/cbgr-internals)** —
  семантика `MemoryContext`.
- **[Система контекстів](/uk/docs/language/context-system)** —
  семантика `CapabilityContext`.
- **[Обробка помилок](/uk/docs/language/error-handling)** —
  семантика `RecoveryContext` та дерево супервізії.
- **[stdlib → runtime](/uk/docs/stdlib/runtime)** — користувацькі
  API (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
