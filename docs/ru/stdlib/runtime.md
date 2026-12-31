---
sidebar_position: 3
title: runtime
description: "core.runtime — среда выполнения Verum (ExecutionEnv, исполнитель, супервизия, пул потоков, восстановление, таймеры, TLS), документированная по реализации в core/runtime."
status: partial
status_detail: "Доступ к супервизору в интерпретаторе работает; нативное использование заимствованных результатов через аксессоры ленивой инициализации может завершаться сбоем. Время жизни стража мьютекса и общая нативная очистка ресурсов остаются неполными. См. ограничения API и подмодулей ниже."
status_defects:
  - area: "нативные потоки в интерпретаторе"
    summary: "Создание, join и detach для pthread явно отклоняются. Интерпретатор не предоставляет изолированного конкурентного выполнения обратных вызовов нативных потоков."
  - area: "пул потоков"
    summary: "Отправка задач и ожидание целочисленных результатов через PoolTaskHandle.join работают в интерпретаторе; для обобщённых типизированных возвращаемых значений по-прежнему передавайте результат через канал."
  - area: "мост контекстов"
    summary: "Слоты контекста корректно читаются и записываются из одной задачи. Параллельная запись двумя задачами в один и тот же слот не когерентна; ограничивайте контекст той задачей, которая его предоставила."
  - area: "стековая аллокация"
    summary: "Аллокаторы самодостаточны и доступны, но метод в блоке implement, параметризованном константным параметром-обобщением (const generic), не разрешается, что затрагивает большую часть эргономичного API. Вызывайте свободные функции напрямую."
  - area: "текст"
    summary: "Одна пара категорий регистра Unicode классифицируется неверно. В остальном текстовая поверхность среды выполнения корректна."
  - area: "асинхронные операции"
    summary: "Измерение прошедшего времени через sleep ненадёжно в интерпретаторе. Считывайте часы напрямую по обе стороны ожидания."
locale: "ru"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/ru/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Легенда статусов.** См. [систему значков статуса stdlib](/ru/docs/stdlib/overview#stdlib-status-badge-system).

Модуль среды выполнения — это единственное место, где язык взаимодействует с
операционной системой. Всё, что опирается на вызовы `sys.*` —
планирование, фьючерсы, потоки, таймеры, арены памяти, TLS, циклы
повторных попыток — живёт здесь. `core/runtime/` определяет пять профилей среды
выполнения (`full`, `single_thread`, `no_async`, `no_heap`, `embedded`) наряду
с минимальным профилем `none` (`core/sys/no_runtime.vr`) в таксономии из шести
профилей; каждый профиль подставляет совместимую реализацию перечисленных ниже
интерфейсов.
См. [уровни среды выполнения → профили](/ru/docs/architecture/runtime-tiers#axis-3-runtime-profiles),
чтобы понять, когда какой профиль выбирать.

Всё, что описано здесь, соответствует исходным файлам `.vr` в
`core/runtime/`. Элементы с пометкой *(протокол)* — это типизированные интерфейсы, которые
реализуют несколько профилей; элементы с пометкой *(запись)* — конкретные
типы.

## Выбор поверхности среды выполнения {#choosing-a-runtime-surface}

| Задача | Подмодуль | Ключевые типы и точки входа |
|---|---|---|
| Переносить столпы памяти, возможностей, восстановления и конкурентности на задачу | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Выбрать целевой профиль среды выполнения (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Осуществлять супервизию перезапускаемых дочерних задач и деревьев | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Повторять транзиентные сбои или прерывать каскадные ошибки | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Выносить блокирующую работу в ограниченные пулы рабочих потоков | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| Напрямую порождать или инспектировать потоки ОС | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Арены аллокации с фиксированным буфером / без кучи | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Быстрый старт {#quick-start}

Инспектируйте контракты уровней исполнения CBGR и идентификатор корневой задачи через `core.runtime.env`:

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## Обзор статуса подмодулей {#submodule-status-overview}

Таблица ниже суммирует статус соответствия подмодулей в `core-tests/runtime/` (Кольцо 3, где `runtime.thread` и `runtime.pool` предоставляют базовые примитивы потоков ОС и пулов рабочих потоков для `core.async`):

| Модуль | Статус | Набор тестов соответствия и примечания |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — канонический реэкспорт интерфейса CBGR времени выполнения |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — тонкий реэкспорт `spin_loop_hint` (из `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — тонкий канонический реэкспорт интринсиков сырых системных вызовов |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — тонкий реэкспорт `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — реэкспорт слотов локального хранилища потока |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — интринсики разбора и форматирования текста, кодирования UTF-8 и классификации символов |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — прошедшее время, измеренное через sleep, ненадёжно под интерпретатором |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — активные тесты в интерпретаторе и нативном бэкенде проходят; параллельная запись в один слот контекста продолжает отслеживаться |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — отправка и join работают; `ThreadPool` принимает обратные вызовы `fn(Int) -> Int` / `fn(Int)` |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — ограничен `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`; нативные потоки macOS поддерживают spawn/join/detach, а интерпретатор отклоняет создание нативных потоков |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — конфигурация профилей (`RuntimeConfig`, `IoOp`); два пути отображения неполные |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — стековые, аренные и пуловые аллокаторы работают в скомпилированном из исходников и сохранённом VBC; поиск в архиве для методов с const-generic имеет отдельное ограничение |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — политики повторов и автоматические выключатели; внешняя реализация `Drop` на страже области видимости не выполняется |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — настроенным отсоединённым (detached) задачам требуется поддержка их опций со стороны планировщика |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — обобщённые очереди используют отдельный мьютекс на каждое кольцо; нативная конкурентность требует отдельной валидации |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — доступ к корневому супервизору в интерпретаторе проходит; нативный доступ к заимствованному корневому супервизору может завершаться сбоем |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — синхронные области восстанавливают состояние локального хранилища потока в интерпретаторе; нативный вход обратного вызова имеет ограничение владения |

Покрытие бэкендов должно проверяться отдельно. Успешные проверки в
интерпретаторе не доказывают корректность возвращаемых ссылок или времени жизни ресурсов
в нативном коде.

**Известные ограничения:** повторный доступ к корневому супервизору
работает в интерпретаторе. При нативном выполнении ленивая
инициализация выдаёт ожидаемое значение один раз, но использование заимствованного
результата через цепочку аксессоров, применяемую `root_supervisor()`, может завершиться сбоем.
Успешная инициализация сама по себе не гарантирует
безопасного доступа к возвращённой ссылке.

Время жизни стража мьютекса также остаётся неполным: проверка в интерпретаторе может
сообщить, что мьютекс разблокирован, пока страж ещё находится в области видимости. Общее
уничтожение владеемых ресурсов и очистка стражей блокировок в нативном коде остаются
неполными. См. [ограничения мьютексов](./sync.md#mutex) и
[время жизни ресурсов](/ru/docs/language/references#resource-lifetime).

## Карта модулей {#module-map}

| Подмодуль         | Содержимое                                                        |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — память / возможности / восстановление / конкурентность. |
| `runtime.config`  | Протокол `RuntimeConfig` и специфичные для профиля реализации.    |
| `runtime.executor` | Протокол `RuntimeExecutor` и `NoopExecutor`.                     |
| `runtime.supervisor` | Дерево супервизии — `Supervisor`, `SupervisorHandle`, `ChildSpec`, стратегии перезапуска. |
| `runtime.recovery` | Политики повторов, автоматические выключатели (circuit breakers), задержка и джиттер. |
| `runtime.pool`    | Блокирующие задания, ограниченные очереди воркеров и дескрипторы результатов (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | Потоки ОС (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | Реэкспортирует `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls`     | Примитив локального хранилища потока (TLS).                       |
| `runtime.stack_alloc` | Аллокаторы на фиксированных буферах `StackAllocator`, `ArenaAllocator` и `PoolAllocator`. |
| `runtime.task_queue` | Очереди с перехватом задач и ограниченные очереди (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Импорты платформенных интринсиков `sys.*`.                        |
| `runtime.sync`    | Тонкий реэкспорт только `spin_loop_hint` (из `core.intrinsics.runtime.sync`). |
| `runtime.cbgr`    | Связующий слой CBGR в рантайме: трекеры поколений / эпох.         |
| `runtime.ctx_bridge` | Мост между доступом к контекстам по слотам и конструкцией языка `using [...]`. |
| `runtime.text`    | Реэкспортирует текстовые интринсики рантайма.                     |
| `runtime.async_ops` | Реализация `await` / `select` на уровне опкодов.                 |
| `runtime.spawn`   | Опции области окружения и типизированная отправка задач в активный асинхронный исполнитель. |

## Среда выполнения — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` создаёт автономный корень без подключённого аллокатора,
исполнителя и драйвера ввода-вывода; `root.fork()` создаёт дочернюю среду с
новым идентификатором, трекером поколений, таблицей автоматических выключателей
и стеком `defer`, наследуя привязки полномочий, политики повторов и настроенные
сервисы среды выполнения. Её четыре опоры — `MemoryContext` (несущий
`ExecutionTier`), `CapabilityContext`, `RecoveryContext` и `ConcurrencyContext`
(несущий `EnvIsolationLevel` и `RuntimeRestartPolicy`).
`ExecutionEnv` предоставляет `id()`, `parent_id()`,
`age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()` и `cleanup()` (автоматически вызываемый
из `Drop`).

Чтобы ограничить окружение областью синхронной операции, вызовите
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`
или реализуйте протокол `RuntimeOperation` (`fn apply(self, env: &mut ExecutionEnv)`)
и передайте значение в `run_operation`. Вход в область помещает в стек
потоково-локальный кадр контекстов и записывает его токен в `RUNTIME_SCOPE_SLOT`
(слот `12_u8`), поэтому `core.runtime.is_initialized()` сообщает, выполняется ли
вызывающий поток внутри активной области рантайма; сама среда явно передаётся в
обратный вызов как `&mut ExecutionEnv`, а не извлекается через глобальный
аксессор. Вложенные вызовы создают
независимые кадры и получают отдельные окружения; удаление внутреннего аффинного
стража `RuntimeFrame` снимает кадр со стека как при обычном возврате, так и при
раскрутке в интерпретаторе. Ошибки инициализации и кадра контекста возвращают
`RuntimeScopeError` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
Вход в нативный обратный вызов может завершаться сбоем при копировании
владеемого значения.

`CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) хранит типизированное
заимствование, которое `CapabilityBinding.from(&loan)` помещает в нумерованные
`slots` или динамическую таблицу `dynamic_ctx` в `CapabilityContext`. Сохраняйте
живыми и исходное значение, и держатель займа для каждого окружения, которое их
заимствует. Этот пример переопределяет квоту в дочернем окружении и считывает
обе квоты обратно. Проверяемый поиск работает в интерпретаторе; нативная
компиляция останавливается на динамической проверке типа.

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext` размещает локальное для задачи состояние отказоустойчивости
встроенно (inline), чтобы избежать выделений в куче на горячем пути:

- **Автоматические выключатели (`EnvCircuitBreakers`):** восемь встроенных
  64-байтовых слотов `EnvInlineCircuitBreaker` хранят сервисы с именами до 24
  байт UTF-8 и пределами политики `failures_to_open <= 65535`,
  `trial_limit <= 65535` и `cooldown_ms <= 4294967295`. Более широкие политики,
  длинные имена и записи сверх восьми вытесняются во владеемый словарь в куче
  (`overflow: Maybe<Map<Text, CircuitBreaker>>`); повторная регистрация
  встроенного сервиса с параметрами вне компактных границ освобождает его
  встроенный слот и переносит запись в `overflow`. Регистрация и запрос сервисов
  выполняются через `register_circuit_breaker(name, config)` и
  `get_circuit_breaker(&name)`.
- **Политики повторов и отложенные обработчики:** четыре встроенных 32-байтовых
  слота `EnvInlineRetryPolicy` с необязательным `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`,
  а также LIFO-стек `defer_stack`, управляемый `push_defer` / `run_defers`
  (автоматически вызываемый из `ExecutionEnv.cleanup` в `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (которую также можно собрать
через `SpawnConfigBuilder` с приоритетом задачи `PriorityLevel`) передаёт такую же
привязку в `apply_to_env(parent.fork())`. Отсоединённый `spawn_with` принимает
`Send`-фьючерс с `Send`-выводом и возвращает `Result`. Его успешное значение —
типизированный дескриптор ожидания активного исполнителя. Каждая ошибка владеет входным фьючерсом.
`NoActiveExecutor` сообщает об отсутствии исполнителя, `ScopedEnvironment` — о явно
активном заимствованном окружении, а `UnsupportedConfiguration` — о переопределении, которое
исполнитель не может сохранять между опросами (`poll`). См. [поля окружения и семантику fork](/ru/docs/architecture/execution-environment).

## Конфигурация среды выполнения {#runtime-configuration}

`with_runtime<R, F>(operation)` инициализирует профиль `R: RuntimeConfig`,
открывает кадр `RUNTIME_SCOPE_SLOT`, создаёт `ExecutionEnv` с заимствованными
дескрипторами аллокатора профиля (а также исполнителя и драйвера ввода-вывода,
когда активны функции `async` / `io`) и передаёт `(&R, &mut ExecutionEnv)`
синхронному обратному вызову. Внутренний аффинный страж `RuntimeOwner<R>`
гарантирует однократный вызов `profile.shutdown()` после завершения обратного
вызова и его среды как при обычном возврате, так и при раскрутке в
интерпретаторе. `run` и `run_operation` создают область видимости без
инициализации пользовательского профиля.

Хост-профили (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`) опираются в
`RuntimeAllocator` на `TieredAllocator` или `SimpleAllocator` (в паре с
потоковым учётом аренды `ProfileTls` на macOS); `EmbeddedRuntime` использует
встроенный `StackAllocator<4096>` с `NoopExecutor` и `NoopDriver`.

`core.runtime.config.RuntimeConfig` связывает каждый профиль с аллокатором,
исполнителем и драйвером ввода-вывода. Каждый исполнитель имеет жизненный цикл. Код, обобщённый по
`RuntimeExecutor`, может проверять количество его задач и завершать его работу. Например, у
синхронного профиля нет запланированной асинхронной работы.

Профиль предоставляет собственные сервисы через `allocator_ref()`, `executor_handle()`
и `io_driver_ref()`. Импортируйте `RuntimeConfig`, чтобы вызывать их. Эти методы являются
частью протокола в каждом профиле, даже если приложение не включает
никаких возможностей пакета. Пользовательские профили реализуют все три аксессора.
Синхронные профили могут возвращать `NoopExecutor`, а встраиваемые профили могут
возвращать `NoopDriver`. Конкретный сервис определяет, какие операции работают.

Чтобы подготовить запрос, импортируйте `IoOp` из `core.runtime.config`
(драйверы реализуют `RuntimeIoDriver`, выдают `IoCompletion` и сообщают о сбоях
через `RuntimeIoError`).
Каждый вариант содержит поля, необходимые для его создания. `Read` и `Write`
принимают дескриптор, заимствованный буфер и смещение. `Connect` принимает
дескриптор и заимствованный адрес сокета. `Accept` и `Close` принимают
дескриптор. Создание запроса не выполняет ввод-вывод.

Драйвер профиля `full` выполняет операцию во время `submit` и может
блокировать вызывающую сторону. Успешная отправка возвращает непрозрачный `IoHandle`.
Передайте его в `wait` того же драйвера, чтобы получить результат один раз.
Операция может завершиться ошибкой, даже если отправка прошла успешно.

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### Выбор профиля среды выполнения {#choosing-a-runtime-profile}

Конфигурация по умолчанию для macOS и Linux на x86-64 или ARM64, а также
Windows на x86-64 включает `runtime = "full"`. Явная настройка среды выполнения
заменяет это значение по умолчанию. Профиль, использованный при подготовке библиотеки, определяет,
какие объявления содержит её архив. Урезанный архив не может предоставить
`FullRuntime` приложению, которое его запрашивает.

Профили `full` и `single_thread` предоставляют `core.runtime.task_queue`.
Владелец `WorkDeque` извлекает самую новую задачу. Похититель (stealer) забирает самую старую.
Занятое кольцо возвращает `StealResult.Retry` из `steal()`. Операции, ожидающие
мьютекса кольца, включают `push`, `pop`, `try_pop` и `steal_retry`.
Исполнитель использует отдельную очередь для запланированных задач.

Платформенный драйвер ввода-вывода в `full`, `single_thread` и `no_async` выполняет
операцию во время `submit`. Отправка может блокироваться. Драйвер ставит
результат в очередь и освобождает заимствованный буфер вызывающей стороны до возврата.
Операции чтения и записи могут завершаться частично, с ограничением не более 4096 байт на
отправку. Получайте каждый результат один раз с помощью `wait(handle)` или `poll`.
Отсутствующий дескриптор возвращает `WouldBlock`, пока драйвер открыт.

`FullRuntime` и `SingleThreadRuntime` используют `ProfileExecutor`. Его
контракт `AsyncExecutor` добавляет две операции. `block_on(future)` возвращает ассоциированный
тип `Output` конкретного фьючерса. `spawn(future)` возвращает
`JoinHandle<F.Output>` и требует, чтобы как сам фьючерс, так и его вывод удовлетворяли
`Send`. Код, которому нужна любая из этих операций, может объявить ограничение `AsyncExecutor`.

## Настройка асинхронных рабочих потоков {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` переопределяет число рабочих потоков
профиля. Ноль оставляет опрос (polling) на вызывающем потоке. Положительное значение запрашивает
указанное количество воркеров. Отрицательное значение возвращает ошибку.

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

Передайте проверенную конфигурацию в `AsyncRuntime.with_config`. Профиль `full`
запрашивает количество логических ЦП хоста. Однопоточный профиль
устанавливает счётчик в ноль и отключает перехват задач (work stealing).

## Метрики рантайма и бенчмаркинг — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` также определяет легковесный фасад метрик `Runtime` и встроенный
механизм бенчмаркинга, используемый функциями `@bench`:

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

Методы фасада `Runtime` являются заглушками, возвращающими `0`
(`current_epoch`, `memory_usage`, `allocation_count`) или не выполняющими
действий (`advance_epoch`, `validate_all`).

Для замеров по итерациям `core.runtime` предоставляет `Bencher` (`new`, `iter`,
`ns_per_iter`, `elapsed`, `with_iterations`), вспомогательную функцию
`benchmark(name, f) -> BenchmarkResult`, `BenchmarkResult` (`name`,
`ns_per_iter`, `iterations`, `total_ns`) и контекст `Benchmark` (`new`, `run`,
`report`).

`core.runtime` также реэкспортирует низкоуровневые интринсики среды
выполнения из `core.intrinsics` для связывания исполнителя и супервизора:
`global_allocator`, `default_executor`, `default_io_driver`,
`middleware_chain_empty`, `single_thread_block_on`, `exec_with_recovery`,
`spawn_supervised`, `supervisor_log_escalation` и `supervisor_set_parent`.

## Супервизия — `runtime.supervisor` {#supervision-runtime-supervisor}

Супервизия в стиле Erlang/OTP над асинхронными задачами. Супервизор владеет
набором дочерних элементов; у каждого дочернего элемента есть `ChildSpec`, определяющий, как
супервизор реагирует при сбое этого элемента.

### Ключевые типы {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // перезапустить только сбойный дочерний элемент
    | OneForAll          // перезапустить все дочерние элементы при любом сбое
    | RestForOne;        // перезапустить сбойный элемент и следующие за ним

// НЕ `RestartStrategy` — это имя принадлежит другому типу в
// `runtime.env`. У супервизора добавлен префикс.
public type SupervisorRestartStrategy is
    | Permanent          // перезапускать всегда
    | Transient          // перезапускать только при нештатном выходе
    | Temporary;         // никогда не перезапускать

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // перезапуск по инициативе оператора
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// Трекер, а не пара настроек: счётчики атомарны и живут
// внутри типа, поэтому супервизор читает окно без блокировки.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// Без фабрики `start`, без списка `modules`, без `ty`, без `significant` —
// дочерний элемент именуется и планируется, а работа передаётся в
// `SupervisorHandle.supervise`, а не хранится в спецификации.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // выше — запускается раньше, останавливается позже
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // отмена, ожидание, затем принудительная остановка
    | Brutal   { public timeout_ms: UInt32 }   // принудительная остановка после минимального таймаута
    | Infinite;                                // ждать бесконечно
```

`ChildSpec.new(name)` задаёт Transient / 5000 мс / 10 перезапусков за 60 с /
приоритет 100; `ChildSpec.permanent(name)` отличается только стратегией
перезапуска. `ShutdownStrategy.graceful()` составляет 5000 мс, а
`ShutdownStrategy.brutal()` — 100 мс.

`ChildSpec` и `SupervisorRestartStrategy` реализуют `Clone`. Клонирование спецификации дочернего элемента сохраняет его имя, политику перезапуска, лимиты, таймаут и приоритет. Конфигурация также может хранить и клонировать опциональную спецификацию дочернего элемента.

### Создание супервизора {#creating-a-supervisor}

```verum
// Окно хранится здесь как два обычных числа; `RestartIntensity` — это
// трекер времени выполнения, который супервизор строит из них. Здесь нет
// `AutoShutdownStrategy`, а имя имеет тип `Text`, а не `Maybe<Text>`.
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // и два других
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

Передайте фабрику в `supervise`, чтобы каждый перезапуск создавал новый фьючерс. Используйте
`status()` для проверки количества зарегистрированных и запущенных дочерних элементов. Во время
`shutdown()` супервизор закрывает регистрацию и останавливает дочерние элементы в
порядке приоритета.

`set_parent(&parent)` хранит слабую ссылку. Сохраняйте дескриптор родителя
столько времени, сколько он должен получать эскалации. Попытка связать супервизор
с самим собой или с одним из его потомков возвращает `SupervisorError.InvalidSpec`
и сохраняет его текущего родителя.

### Встроенные сокращения {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### Эскалация {#escalation}

Когда супервизор превышает `RestartIntensity`, он эскалирует событие своему
родительскому супервизору в соответствии с `EscalationPolicy`:

```verum
public type EscalationPolicy is
    | RestartSubtree         // перезапустить все дочерние элементы этого супервизора
    | EscalateToParent       // ветка @default
    | Terminate              // остановить всё дерево
    | LogAndIgnore;          // для некритичных дочерних элементов

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent` проходит по активным ссылкам на родителей, пока не достигнет супервизора
с другой политикой. Если последний супервизор в цепочке также использует
`EscalateToParent`, он записывает сбой в лог и останавливает свои дочерние элементы.
Сообщение эскалации включает исходный сбой и идентификаторы
супервизоров, которые его переслали.

## Восстановление — `runtime.recovery` {#recovery-runtime-recovery}

Циклы повторных попыток, автоматические выключатели (circuit breakers), задержка и джиттер. Доступно в
любом профиле (включая `no_async` — синхронная форма использует те же
типы).

### Повторные попытки {#retry}

Каждое имя в этом модуле имеет префикс `Recovery` — неквалифицированные `BackoffStrategy`
и `RetryPolicy` без префикса не объявлены. Задержки выражаются в миллисекундах,
а не в `Duration`, и варианта Фибоначчи нет.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // немедленный повтор

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // множитель 2
}

// Сумма типов, а не функциональный тип.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // таймауты, сброс соединения
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // процент 0-100 от задержки
    | Fixed(UInt64)                    // плюс-минус столько мс
    | Full;                            // 0 .. задержка

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// Конфигурация и политика — два разных типа: политика хранит
// текущее состояние выполнения.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // учтённые повторы; начинается с нуля
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

Политика повторов принимает владение сообщением, переданным в `record_retry(message)`.
Последнее сообщение доступно в `last_error`. Вызов `reset()` очищает его и
сбрасывает `current_attempt`. Счётчик за всё время жизни `total_retries` сохраняется.

### Автоматический выключатель {#circuit-breaker}

```verum
// Три простых варианта — крайний срок и счётчик проб находятся в состоянии
// самого выключателя, а не в полезной нагрузке варианта.
public type RecoveryCircuitState is
    | Closed                 // штатный режим
    | Open                   // отклонение запросов
    | HalfOpen;              // проверка восстановления

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // переход Open -> HalfOpen по истечении
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* атомарное состояние */ };
public type CircuitBreakerStats is { /* счётчики */ };
public type CircuitBreakerError<E> is
    | Open                     // выключатель отклонил вызов; внутренней ошибки нет
    | Failed(E);               // вызов выполнился и завершился сбоем E
```

`execute_with_retry` принимает изменяемую политику и функцию без аргументов. Каждая
попытка вызывает эту функцию для создания нового фьючерса с `Output = Result<T, E>`.
`execute_with_circuit_breaker` принимает разделяемый выключатель и такую же
функцию. Разомкнутый выключатель возвращает `CircuitBreakerError.Open` до вызова
функции. Неудачный вызов возвращает `CircuitBreakerError.Failed(error)`, даже
если настроенный предикат исключает эту ошибку из счётчика сбоев.

Оба помощника могут возвращать ссылку, которой уже владеет фабрика. Целевой объект
должен пережить возвращаемый результат. Фьючерс может приостановиться, а затем
вернуть эту ссылку. Возврат ссылки на поле, принадлежащее
временному фьючерсу, оставил бы вызывающую сторону с висячей ссылкой, поэтому
компилятор отклоняет такую реализацию.

### Встроенные (inline) варианты {#the-inline-variants}

`InlineCircuitBreaker` и `InlineRetryPolicy` хранятся по значению, чтобы
избежать аллокации в куче на горячем пути; `RecoveryCircuitBreaker` и
`RecoveryRetryPolicy` выше предназначены для долгоживущего состояния, разделяемого между
задачами. `RuntimeRecoveryStrategy` выбирает между ними.

## Потоки — `runtime.thread` {#threads-runtime-thread}

Потоки уровня ОС. Доступны только в профилях, поддерживающих многопоточность
(`full`, `no_async`). Отключены в `single_thread`, `no_heap`,
`embedded`. Модуль объявляет
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
в качестве поддерживаемой платформенной границы; FreeBSD исключена на границе
модуля, вместо отката к реализации хоста.

На macOS `ThreadId.current()` и `Thread.current_id()` возвращают идентификатор ядра
Darwin для вызывающего потока. Передача управления (`yield`) сохраняет эту идентичность.
`Thread.available_parallelism()` сообщает количество процессоров, доступных
процессу. `Thread.sleep_ms(n)` и `Thread.sleep(duration)` приостанавливают
вызывающий поток. Нулевая или отрицательная длительность возвращает управление немедленно. Планировщик ОС
может привести к тому, что положительный сон продлится дольше запрошенного времени.

На нативной macOS `Thread.builder().name("sum").spawn(calculate)` запускает
присоединяемый (joinable) поток. Если `calculate` возвращает `19 * 4 - 3`, ожидание дескриптора через `join`
возвращает `Result.Ok(73)`. Обратный вызов должен быть синхронным и не захватывать
никаких значений. Замыкание с захваченной локальной переменной или отклонённый размер стека возвращают
`ThreadError.SpawnFailed` до запуска обратного вызова. Используйте `ThreadBuilder.spawn`
для обработки сбоев запуска. Удобная функция `Thread.spawn` паникует при сбое.
Высокоуровневый строитель возвращает `SpawnFailed` на нативных Linux и Windows.

Дескриптор можно присоединить (`join`) один раз. Его идентификатор становится доступным, когда рабочий поток
запускается. Присоединение ожидает завершения рабочего потока и передаёт его результат вызывающей стороне.
Паника в обратном вызове порождает `ThreadError.Panicked`. Неудачный нативный join
порождает `ThreadError.JoinFailed`. Сброс (drop) неприсоединённого дескриптора отсоединяет (detaches)
рабочий поток. Его результат освобождается после завершения работы потока.

Интерпретатор сообщает о неподдерживаемой операции для `pthread_create`,
`pthread_join` и `pthread_detach`, включая объявления с явным
внешним именем компоновки (foreign link name). Он также отклоняет сырые системные вызовы Linux `clone` и `clone3`.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* приватные поля */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()` записывает до 64 активных кадров в вызывающем потоке,
начиная с самого внутреннего вызова. Интерпретатор предоставляет имена функций и
доступные местоположения в исходном коде. Его кадры имеют нулевой указатель инструкций (`ip`).
Кадры нативной macOS содержат адреса возврата. Их поля символа и исходного файла
пусты. Другие нативные целевые платформы могут возвращать пустую трассировку.

Проверяйте `trace.len()` или `trace.is_empty()` перед индексацией `trace.frames()`.
Например, `trace.frames()[0].ip` считывает самый внутренний адрес возврата на
нативной macOS. `StackTrace.empty()` конструирует пустую трассировку на каждом уровне выполнения.

## Блокирующие пулы рабочих потоков {#blocking-worker-pools}

Используйте `ThreadPool` для блокирующей работы с целочисленным аргументом.
Используйте свободную функцию или замыкание без захваченных значений. Отправка проверяет
вызываемый объект, даже если он приходит через другую функцию. Обратный вызов,
захватывающий значение или ссылку, отклоняется до попадания задания в очередь.

Локальный пул переиспользует своих воркеров. Общепроцессный пул запускается при первой отправке. `pool.submit(func, arg)` является методом экземпляра, тогда как `ThreadPool.global_submit(func, arg)` — **статическим** методом типа `ThreadPool`; оба принимают `fn(Int) -> Int` и возвращают `PoolTaskHandle`, поэтому задания можно собирать в любом порядке.

| Метод | Вид | Сигнатура |
|---|---|---|
| `ThreadPool.new` | Статический | `fn new(num_workers: Int) -> ThreadPool` (по умолчанию `4`, если `<= 0`) |
| `ThreadPool.submit` | Экземпляра | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Статический | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Экземпляра | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Статический | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Экземпляра | `fn join(&mut self) -> Int` (идемпотентный; повторные вызовы возвращают `0`) |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

Интерпретатор выполняет задания, отправленные через `submit` и `global_submit`, в вызывающем потоке. На Darwin нативные воркеры
выполняют обратный вызов в потоках операционной системы. Другие нативные целевые платформы
не предоставляют этот пул. Положительное число воркеров задаёт размер локального
пула. Передача нуля или отрицательного значения выбирает четыре воркера.

Для задания, которое само публикует своё завершение, используйте `pool.dispatch(callback, arg)`
или `ThreadPool.global_dispatch(callback, arg)`. Оба принимают `fn(Int)` и
возвращают `Unit`. Обратные вызовы публичного пула должны завершаться без приостановки (suspend).
На Darwin `dispatch` возвращает управление, когда очередь принимает задание. Заполненная очередь
ожидает освобождения места. Интерпретатор выполняет локальный обратный вызов во время отправки
и ставит вложенные глобальные обратные вызовы в очередь на следующий шаг планировщика. Закрытие
локального пула завершает все принятые им задания.

Асинхронные воркеры баз данных и наблюдатели файловой системы (filesystem watchers) входят через
отдельную операцию планировщика. Интерпретатор ставит воркер в очередь до
выполнения его первой инструкции и сохраняет его локальные значения через `yield`.

Сброс (drop) локального пула ожидает завершения (`join`) его воркеров. Дескриптор завершения может пережить этот
пул. Его первый вызов `join()` возвращает результат обратного вызова, а последующие вызовы
возвращают ноль. Сброс несобранного дескриптора ожидает завершения и отбрасывает
результат.

## Время — `runtime.time` {#time-runtime-time}

`runtime.time` — это тонкий реэкспорт канонических подключённых
объявлений из `core.intrinsics.runtime.time` — единого источника истины
для обоих уровней выполнения, поддерживая единое каноническое определение вместо дублирования деревьев среды выполнения. `Instant`,
`Duration` и календарные типы находятся в
[`core.time`](/ru/docs/stdlib/time), а не здесь.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — монотонные наносекунды
    realtime_secs,     // fn() -> Int64  — секунды Unix
    realtime_nanos,    // fn() -> UInt64 — наносекунды Unix
    num_cpus,          // fn() -> Int    — количество логических ЦП
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Импорты в клиентском коде сохраняют квалифицированную цель каждого реэкспорта.
`core-tests/runtime/time/` проверяет `monotonic_nanos` и `num_cpus` через
эту прослойку, чтобы убедиться, что они достигают целевых реализаций среды выполнения.

## Локальное хранилище потока — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` — это тонкий реэкспорт `core.intrinsics.runtime.tls` —
сырого слотового API поверх выделенного хранилища `user_tls_slots` (опкоды VBC
`TlsGet` `0xE9` / `TlsSet` `0xEA`, подопкоды `TlsSlot*` `0x50–0x54` внутри
`SyncExtended` `0xF3` и `PushContext` / `PopContext` `0xB3` / `0xB4`; система
контекстов заполняет отдельные верхние слоты и не может с ним пересекаться).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — сбалансированная пара:
    tls_frame_pop,     // fn()                  — извлекает ВЕРХНИЙ кадр
    tls_read_ptr, tls_write_ptr,      // <T> доступ по сырому смещению
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Обратите внимание на дисциплину кадров: `tls_frame_pop()` НЕ принимает аргументов — это
сбалансированное извлечение со стека, а не восстановление по токену.

## Стековые, аренные и пуловые аллокаторы — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Аллокаторы с детерминированной задержкой поверх фиксированных буферов `[Byte; SIZE]`.
ОСНОВНОЕ применение — профили `no_heap` / `embedded` (аллокатор
EmbeddedRuntime). Модуль не закрыт `cfg`-ограничением; его самодостаточные
реализации также доступны в полном
рантайме (арены запросов, пулы соединений). Реальная поверхность API:

```verum
public type StackAllocator<const SIZE: Int> is { /* буфер + вершина bump + верхняя отметка */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* чанковый */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* список свободных блоков */ };
// Пресеты: TinyStackAllocator (1 КиБ) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // только LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // сохраняет верхнюю отметку за всё время жизни
    public fn reset_all(&mut self);   // сбрасывает также и верхнюю отметку
}
```

Эти три аллокатора реализуют `core.mem.allocator.Alloc`. Стековые аллокации выравнивают возвращаемый адрес внутри резервного буфера. Арена переходит к следующему чанку, когда запрашиваемый размер и выравнивание не помещаются в текущем. Пул отслеживает свои свободные блоки отдельно от их содержимого, включая блоки меньше машинного слова. Слишком большой или исчерпывающий запрос сохраняет живые аллокации. Реаллокация сохраняет инициализированный префикс, который помещается в новый размер.

В этом пуле достаточно места для одного блока. Вторая аллокация сообщает об исчерпании, а байт в первом блоке остаётся доступным для чтения, пока не будет освобождён.

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

Конкретные типы и вызовы через `Alloc` работают в скомпилированном из исходников и сохранённом VBC (байткоде Verum). Загрузка метода с const-generic через архив стандартной библиотеки имеет отдельное ограничение поиска методов.

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>` и `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` оборачивают
изменяемое заимствование `StackAllocator` или `ArenaAllocator` и автоматически
восстанавливают точку сохранения при `Drop`. Удобные псевдонимы включают
`SmallArena` (4 KiB × 16), `MediumArena` (16 KiB × 32) и `ConnectionPool`
(`PoolAllocator<1024, 128>`).

Принудительная проверка профилей на этапе сборки — например, отклонение
`Heap.new(v)` в профиле `no_heap` — не реализована; см.
[уровни среды выполнения → профили](/ru/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Мост контекстов — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` связывает порождённые AOT инструкции `CtxGet`, `CtxProvide`, `CtxEnd` и трамплины порождения задач с каноническим хранилищем слотов в `core.sys.common` (слоты TLS платформы в AOT; стек `ContextStack` интерпретатора на Уровне 0).

| Функция | Сигнатура | Поведение |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Читает сырое машинное слово слота для `slot_id`, или `0`, если слот не установлен или вне диапазона. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Записывает `value` в слот `slot_id`; паникует, если `slot_id` вне `0..CONTEXT_SLOT_COUNT`. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Очищает слот `slot_id` при выходе из области видимости; паникует, если `slot_id` вне `0..CONTEXT_SLOT_COUNT`. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Подсчитывает количество заполненных в данный момент слотов контекста в `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Копирует `count` упакованных 16-байтовых записей `(slot_id: Int64, value: Int64)` из буфера порождения родителя в слоты TLS дочернего потока с проверками на null, отрицательное количество и переполнение. |

## Очереди с перехватом задач и ограниченные очереди — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` предоставляет защищённые мьютексами обобщённые деки с перехватом задач (work-stealing) и ограниченную MPMC FIFO-очередь (отличающуюся от внутренней очереди фиксированного размера `ChaseLevDeque` исполнителя). Владельцы извлекают самую новую задачу (`pop_back`), тогда как похитители (stealers) забирают самую старую (`pop_front`).

| Тип | Основные методы | Семантика |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Результат неблокирующей попытки перехвата (`Retry`, когда мьютекс целевой очереди занят). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Дек на стороне владельца (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Реализует `Send` + `Sync`, если `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Клонируемый дескриптор похитителя. `steal()` пропускает занятые кольца с `Retry`; `steal_retry()` и `steal_batch()` ожидают блокировку. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Коллекция деков по воркерам с циклическим перехватом у соседей, сдвигающим `start_index` при успехе. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | Ограниченная MPMC FIFO-очередь (ёмкость округляется вверх до степени двойки, минимум 2). Заполненная очередь возвращает `Result.Err(value)` без потери элемента. |

## Типизированная конкурентность — `core.concurrency` {#typed-concurrency-core-concurrency}

Высокоуровневые модели типизированной конкурентности поверх `core.async` и `core.sync` описаны в **[`core.concurrency`](/ru/docs/stdlib/concurrency)**:

- `core.concurrency.process` — алгебра процессов Хоара (CSP) и π-исчисления, где конкурентные процессы компонуются через типизированные каналы.
- `core.concurrency.session` — сеансовые протоколы каналов Хонды — Васконселоса — Кубо (`Send`, `Recv`, `End`), проверяемые на этапе компиляции для предотвращения несоответствий протоколов и взаимоблокировок.

Запуск дочерних процессов ОС (`Command`, `Child`, `ExitStatus`, `Stdio`) описан в **[`core.io`](/ru/docs/stdlib/io)** (`core.io.process`). Управление терминалом и TTY — в **[`core.term`](/ru/docs/stdlib/term)**.

## См. также {#see-also}

- **[architecture → execution environment](/ru/docs/architecture/execution-environment)**
  — полная структура и жизненный цикл θ+.
- **[architecture → runtime tiers](/ru/docs/architecture/runtime-tiers)**
  — режим выполнения, уровни безопасности CBGR (ссылок с поколениями и возможностями) и шесть профилей среды выполнения.
- **[stdlib → async](/ru/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, каналы, потоки данных.
- **[stdlib → concurrency](/ru/docs/stdlib/concurrency)** — алгебра процессов π-исчисления и сеансово-типизированные протоколы.
- **[stdlib → io](/ru/docs/stdlib/io)** — файлы, потоки и дочерние процессы (`core.io.process`).
- **[stdlib → sync](/ru/docs/stdlib/sync)** — мьютексы, rwlock-блокировки,
  атомики, барьеры.
- **[stdlib → term](/ru/docs/stdlib/term)** — оформление терминала, вёрстка и примитивы TTY.
- **[language → async & concurrency](/ru/docs/language/async-concurrency)**
  — пользовательские конструкции языка.
- **[language → error handling](/ru/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
