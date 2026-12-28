---
sidebar_position: 15
title: "Среда выполнения (θ+)"
description: "Как память, полномочия, восстановление после ошибок и конкурентность объединяются в одной структуре среды выполнения — внутреннее устройство рантайма Verum, описанное по реализации."
locale: "ru"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/ru/docs/architecture/execution-environment"
---

# Единая среда выполнения (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` хранит настройки памяти, привязки полномочий,
состояние восстановления и идентификатор задачи явно созданной среды выполнения.
`ExecutionEnv.new()` создаёт автономный корень. `core.runtime.run` передаёт
свежий корень синхронному обратному вызову в виде `&mut ExecutionEnv`. Заимствование
следует удерживать внутри этого обратного вызова. `fork()` создаёт дочернюю среду со
собственным идентификатором и ссылкой на идентификатор родителя.

## Быстрый старт {#quick-start}

Предоставьте явное значение контекста и прочитайте его через границу вызова, чтобы увидеть модель зависимостей среды выполнения Verum в действии:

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

## Поля среды {#environment-fields}

| Раздел | Содержимое |
| --- | --- |
| Заголовок | Идентификатор среды, время создания, идентификатор родителя, флаги |
| `MemoryContext` | Уровень CBGR, аллокатор, трекер поколений, состояние границы передачи (`send-boundary`) |
| `CapabilityContext` | Слоты контекстов и динамические привязки |
| `RecoveryContext` | Супервизор, автоматические выключатели (circuit breakers), политики повторов, отложенные обработчики |
| `ConcurrencyContext` | Планировщик, драйвер ввода-вывода, изоляция, параллелизм и идентификатор задачи |

## Столп 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

У автономного корня нет прикреплённого аллокатора. Сконфигурированная среда заимствует аллокатор у своего профиля-владельца.

### Уровни безопасности во время выполнения (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` в `core/runtime/env.vr` выбирает настройку среды для
текущей сборки: `Tier0_Full` при `@cfg(debug_assertions)`, `Tier3_Unchecked`
при `@cfg(runtime = "embedded")` и `Tier1_Epoch` в остальных случаях.

Поссылочный уровень, который фактически назначает компилятор, — это
трёхвариантный `CbgrTier` в `crates/verum_cbgr`; см.
[уровни среды выполнения](/ru/docs/architecture/runtime-tiers), чтобы узнать, почему эти два перечисления не
совпадают. Четыре варианта ниже принадлежат собственному перечислению этого поля:

| Вариант           | Расчётный бюджет на разыменование | Гарантия                                    |
|-------------------|-----------------------------------|---------------------------------------------|
| `Tier0_Full`      | цель < 15 нс                      | Полный CBGR (ссылки с поколениями и полномочиями): поколение + эпоха + границы |
| `Tier1_Epoch`     | бюджет ~8 нс                      | Только поколение + эпоха                    |
| `Tier2_Gen`       | бюджет ~3 нс                      | Только поколение                            |
| `Tier3_Unchecked` | 0 нс                              | Без проверок во время выполнения (требует `unsafe`) |

Для отдельных ссылок компилятор выбирает минимальный `CbgrTier`, корректность
которого он способен доказать. См. [внутреннее устройство CBGR](/ru/docs/architecture/cbgr-internals),
где описан анализ ускользания (escape analysis), управляющий этим выбором.

### Семантика fork (дочерние задачи) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // свежее поколение
        send_boundary:       true,                // отмечает межзадачную границу
        send_boundary_count: 0,
    }
}
```

Дочерняя среда наследует аллокатор и начинает работу с собственным трекером поколений.
Вызов `fork` устанавливает флаг `send_boundary`.

Каждое выделение `Shared<T>` несёт собственные счётчики сильных и слабых ссылок. Новый
владелец начинает с сильным счётчиком, равным единице. Клонирование владельца увеличивает этот счётчик
до двух. Когда клонированный владелец покидает свой блок, счётчик возвращается к единице.

## Столп 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Предоставление и получение значения {#providing-and-retrieving-a-value}

Создайте `CapabilityLoan<T>` из существующего значения и передайте ссылку на
этот держатель в `provide`. Привязка удерживает держатель заимствованным. И держатель,
и его значение должны жить до последнего использования среды. `get<T>()`
возвращает `Maybe<&T>` и сверяет запрошенный тип с тем, который зарегистрирован
держателем. Другой тип-запись с идентичными полями является другим типом.
Нативная компиляция такого проверяемого поиска останавливается на проверке типа
во время выполнения. Интерпретатор поддерживает его как в байткоде, скомпилированном из исходников, так и в сохранённом байткоде.

### Нумерованные слоты {#numbered-slots}

`set_slot` устанавливает типизированный держатель по явному индексу. `get_slot<T>` проверяет
границы слота и записанный тип. Нумерованные записи и динамические записи
хранятся в отдельных словарях. Поиск может вернуть `Maybe.None` без обращения к значению.

### Ветвление привязок при fork {#forking-bindings}

`fork()` копирует обе таблицы привязок. Родитель и потомок могут читать одно и то же
предоставленное значение. Замена привязки в потомке оставляет таблицу родителя нетронутой.
Исходный держатель должен оставаться живым, пока хотя бы одна из таблиц ссылается на него.

## Столп 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Отказоустойчивость, интегрированная с деревом супервизии. Ключевая
деталь заключается в том, что распространённые случаи хранятся **встроенно (inline)**, а не в куче:
горячий путь обходится без единого выделения памяти.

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

### `EnvInlineCircuitBreaker` — 64 байта {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // до 24 байт UTF-8 встроенно
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // для пробной фазы HalfOpen
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Каждая среда владеет восемью компактными слотами `EnvInlineCircuitBreaker` и
таблицей переполнения (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`).
Компактный слот хранит имя сервиса длиной до 24 байт UTF-8, 16-битные счётчики
сбоев (`<= 65535`) и пробных успехов (`<= 65535`), а также 32-битный период
ожидания в миллисекундах (`<= 4294967295`). Более широкие политики, длинные имена
и дополнительные записи вытесняются в словарь переполнения; повторная регистрация
встроенного сервиса с параметрами вне компактных границ освобождает его встроенный
слот и переносит запись в `overflow`. Сервисы регистрируются через
`register_circuit_breaker` и запрашиваются через `get_circuit_breaker`, который
возвращает `Maybe.None` для незарегистрированного имени.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 байта {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // используется для поиска по типу ошибки
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Четыре слота хранят встроенные политики повторов (`EnvInlineRetryPolicy` внутри
`RecoveryContext` в `core/runtime/env.vr`, использующие приведённую выше
раскладку с полями `backoff_strategy`, `jitter_factor` и `_padding: [Byte; 12]`;
в `core/runtime/recovery.vr` определён отдельный 32-байтный тип
`InlineRetryPolicy` с полями `backoff_type`, `jitter_type`, `jitter_value` и
`_padding: [Byte; 11]`). Необязательный словарь `retry_policies_overflow`
принадлежит самой среде.

### Правила наследования {#inheritance-rules}

Дочерняя среда наследует супервизор и настройки повторов. Она начинает работу с пустой
таблицей автоматических выключателей и пустым стеком отложенных обработчиков (`defer`). Родитель сохраняет свои собственные таблицы.

### Отложенные обработчики {#deferred-handlers}

`push_defer` регистрирует `fn()` в данной среде. `run_defers()` извлекает
обработчики в порядке, обратном регистрации, и вызывает каждый один раз. Этот явный
стек можно использовать независимо от лексического `defer` языка.

## Столп 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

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

Вновь созданная среда получает собственный идентификатор задачи. При `fork` запоминается идентификатор
родителя, наследуются настроенные сервисы и создаётся собственное локальное хранилище
задачи. Автономный корень оставляет исполнитель и драйвер ввода-вывода пустыми.

## Модели изоляции {#isolation-models}

`Shared`, `SendOnly` и `Full` являются настройками среды. Задание переопределения
изоляции или приоритета в `SupervisorSpawnConfig` описывает дочернюю среду с ограниченной областью действия.
API отправки отсоединённых задач возвращает фьючерс вызывающей стороне для тех
настроек, которые его планировщик применить не может.

## Профили среды выполнения {#runtime-profiles}

Стандартная библиотека организована вокруг **шести профилей среды выполнения**, помеченных атрибутом
`@cfg(runtime = "...")` в модулях `core/runtime/` и `core/sys/`. Таксономия
соответствует **[Уровням и профилям среды выполнения](/ru/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**:

:::caution{title="Выбор профиля среды выполнения"}
Эти шесть профилей задают целевую таксономию стандартной библиотеки, и
модули соответственно помечены атрибутами `@cfg(runtime = "...")`. Флаг CLI
или ключ манифеста `[build] runtime` для выбора профиля отсутствует, а отказ
на этапе сборки от неподдерживаемых возможностей (например, запрет компоновки
`Heap<T>` при `no_heap`) не реализован. Прекомпилятор стандартной библиотеки
исключает профили `embedded` и `none` через
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` в
`verum_compiler::module_utils`, тогда как остальные четыре остаются скомпилированными.
:::

| Профиль | Исполнитель | Куча | Потоки | Драйвер ввода-вывода | Сценарий применения |
|---|---|---|---|---|---|
| `full` | С захватом работы (work-stealing) | Системный аллокатор | Потоки ОС | `io_uring` / `kqueue` / IOCP | Серверы, CLI, настольные приложения |
| `single_thread` | Кооперативный | Системный аллокатор | Только текущий | Однопоточный реактор | WASM, браузер, одноядерные встраиваемые системы |
| `no_async` | — | Системный аллокатор | Потоки ОС | Блокирующие вызовы POSIX / Windows | Пакетные утилиты, CLI без фьючерсов |
| `no_heap` | Кооперативный | Только стек | Только текущий | Только опрос (polling) | Системы реального времени, критичные к безопасности |
| `embedded` | — | Только стек | Только текущий | Только MMIO / регистры | Микроконтроллеры, автономные системы (freestanding) |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Только стек | Только текущий | Нет | Полное отсутствие рантайма — `core/sys/no_runtime.vr` |

В `core/runtime/config.vr` профили `FullRuntime`, `SingleThreadRuntime` и
`SyncRuntime` реализуют `RuntimeIoDriver` через `PlatformIOEngine`
(ограниченные блокирующие передачи во время `submit` с очередью принадлежащих
драйверу завершений однократной доставки), тогда как
`@cfg(any(runtime = "no_heap", runtime = "embedded"))` сопоставляет оба профиля
`no_heap` и `embedded` с `EmbeddedRuntime` (`StackAllocator<4096>`,
`NoopExecutor`, `NoopDriver`).

## Область видимости и жизненный цикл задач {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` проверяет `ctx_has(RUNTIME_SCOPE_SLOT)` (слот
`12_u8`), чтобы сообщить, находится ли вызывающий поток внутри активной области
выполнения. `run`, `run_operation` (через `RuntimeOperation`) и
`with_runtime<R, F>` входят в аффинный `RuntimeFrame`, который помещает в стек
потоково-локальный кадр контекстов и записывает его токен в `RUNTIME_SCOPE_SLOT`,
возвращая `Result<(), RuntimeScopeError>` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
`with_runtime` также оборачивает инициализированный профиль в аффинный
`RuntimeOwner<R>`, чей `Drop` вызывает `profile.shutdown()` после выхода из
обратного вызова и среды. Вложенные области создают независимые кадры и получают
отдельные среды; при возврате или раскрутке стека интерпретатор восстанавливает
предыдущие потоково-локальные слоты контекстов. Нативная раскрутка может
завершиться сбоем до достижения обратного вызова.

Среда передаётся непосредственно в ограниченный областью обратный вызов как
`&mut ExecutionEnv`, а не предоставляется через глобальный поиск или отдельные
функции входа/выхода. `ExecutionEnv` предоставляет `id()`, `parent_id()`,
`age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()` и `cleanup()` (также вызываемый
автоматически из `Drop`).

`SupervisorSpawnConfig.apply_to_env(parent.fork())` применяет типизированные привязки
и поддерживаемые настройки среды к дочерней среде с ограниченной областью. Возвращённая среда
сохраняет заимствования провайдеров и остаётся в их области видимости. Отсоединённая отправка
использует активный `AsyncRuntime` и типизированный `JoinHandle`. Отклонённая отправка
возвращает исходный фьючерс через `ConfiguredSpawnError`. См.
[справочник по среде выполнения стандартной библиотеки](/ru/docs/stdlib/runtime#execution-environment-runtime-env).

Внедрение зависимостей на уровне языка и асинхронный опрос (polling) имеют собственные
API. Приложение может использовать явные привязки полномочий независимо от
`provide` и `using`.

## Байткод и граница с ОС {#zero-ffi-execution-path}

Среда выполнения моделирует операции ОС через **интринсики VBC (байткод Verum) и системные опкоды**,
определённые в `crates/verum_vbc/src/instruction.rs`. Таблицы ниже описывают
границу байткода; сами по себе они не определяют, как обработчик интерпретатора
или нативное понижение (lowering) обращаются к ОС.

### Прямые системные опкоды (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| Опкод | Имя | Роль |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Сырой системный вызов Linux: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Отображение области памяти (`sys.mmap`) |
| `0xE2` | `Munmap` | Снятие отображения области памяти (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Атомарное чтение (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Атомарная запись (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Атомарное сравнение с обменом (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Барьер памяти (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Отправка операций ввода-вывода активному движку ввода-вывода (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Опрос активного движка ввода-вывода на наличие завершений |
| `0xE9` | `TlsGet` | Чтение слота потоково-локального хранилища (TLS) |
| `0xEA` | `TlsSet` | Запись в слот потоково-локального хранилища (TLS) |

### Расширенные шлюзы системных семейств (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Расширенные системные семейства используют конвертное кодирование
`[opcode][sub_op:u8][len:varint][operands...]`:

| Опкод | Шлюз | Перечисление подопкодов | Охватываемые операции |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Монотонные/реального времени/процессорные часы (`clock_gettime`), `nanosleep`, ожидание в миллисекундах, `rdtscp` для x86_64 |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, переменные окружения/argv, операции со слотами контекстов, ожидание готовности ввода-вывода, интроспекция уровней, трассировки стека |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Операции Apple/Mach: `vm_allocate` / `vm_deallocate` / `vm_protect`, семафоры Mach, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | Кроссплатформенный `futex` / `__ulock_wait`, спинлоки, парковка/пробуждение потоков, группы ожидания (waitgroups), атомарные RMW, потоковые/компиляторные барьеры, операции со слотами TLS |

Байткод модуля `cog` и объявленные полномочия можно валидировать офлайн.
Эта валидация не доказывает зависимости интерпретатора или
сгенерированного исполняемого файла. Обработчики хостового интерпретатора могут использовать базовые библиотеки
ОС; сгенерированный AOT-код должен удовлетворять строгой целевой границе без libc (zero-libc),
и ни один уровень не может использовать написанные в рамках проекта прослойки на C/C++ для
операций Verum. Оба уровня должны реализовывать одну и ту же объявленную семантику
операций. См.
[раздельные проверки хостовых и AOT-артефактов](/ru/docs/architecture/no-libc-architecture).

## См. также {#see-also}

- **[Уровни среды выполнения](/ru/docs/architecture/runtime-tiers)** — выбор между
  интерпретатором и AOT и взаимодействие θ+ с каждым из них.
- **[Асинхронность и конкурентность](/ru/docs/language/async-concurrency)** —
  планирование и ожидание завершения задач на уровне языка.
- **[Внутреннее устройство CBGR](/ru/docs/architecture/cbgr-internals)** —
  семантика `MemoryContext`.
- **[Система контекстов](/ru/docs/language/context-system)** —
  семантика `CapabilityContext`.
- **[Обработка ошибок](/ru/docs/language/error-handling)** —
  семантика `RecoveryContext` и дерево супервизии.
- **[stdlib → runtime](/ru/docs/stdlib/runtime)** — пользовательские
  API (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
