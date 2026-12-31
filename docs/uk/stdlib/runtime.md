---
sidebar_position: 3
title: runtime
description: core.runtime — середовище виконання Verum (ExecutionEnv, виконавець, нагляд, пул потоків, відновлення, таймери, TLS), задокументоване відповідно до реалізації в core/runtime.
status: partial
status_detail: "Доступ до супервізора в інтерпретаторі працює; нативне використання позичених результатів через аксесори лінивої ініціалізації може завершуватися збоєм. Час життя охоронця м’ютекса й загальне звільнення нативних ресурсів залишаються неповними. Ознайомтеся з обмеженнями API та підмодулів нижче."
status_defects:
  - area: "нативні потоки в інтерпретаторі"
    summary: "Створення pthread, join та detach явно відхиляються. Інтерпретатор не забезпечує ізольованого конкурентного виконання нативних колбеків потоків."
  - area: "пул потоків"
    summary: "Надсилання роботи та приєднання цілочисельних результатів через PoolTaskHandle.join виконуються в інтерпретаторі; узагальнені типізовані значення все ще повертаються через канал."
  - area: "міст контекстів"
    summary: "Слоти контексту коректно читаються й записуються з однієї задачі. Паралельний запис двома задачами в один і той самий слот не є узгодженим; обмежуйте контекст задачею, яка його надала."
  - area: "виділення пам’яті на стеку"
    summary: "Алокатори самодостатні та доступні, але метод у блоці implement, параметризованому константним дженериком, не розв’язується, що зачіпає більшу частину ергономічного API. Викликайте вільні функції напряму."
  - area: "текст"
    summary: "Одна пара категорій регістру Unicode класифікується неправильно. Усе інше в текстовому інтерфейсі середовища виконання коректне."
  - area: "асинхронні операції"
    summary: "Вимірювання часу, що минув під час sleep, є ненадійним в інтерпретаторі. Натомість зчитуйте годинник напряму з обох боків."
locale: "uk"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/uk/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Умовні позначення статусів.** Див. [систему значків статусу stdlib](/uk/docs/stdlib/overview#stdlib-status-badge-system).

Модуль середовища виконання (runtime) — єдине місце, де мова взаємодіє з
операційною системою. Усе, що має в основі виклик `sys.*` —
планування, футури (futures), потоки, таймери, арени пам’яті, TLS, цикли
повторних спроб — міститься тут. `core/runtime/` визначає п’ять профілів
середовища виконання (`full`, `single_thread`, `no_async`, `no_heap`,
`embedded`) поряд із мінімальним профілем `none` (`core/sys/no_runtime.vr`) у
таксономії із шести профілів; кожен профіль підставляє сумісну реалізацію
наведених нижче інтерфейсів. Див.
[рівні середовища виконання → профілі](/uk/docs/architecture/runtime-tiers#axis-3-runtime-profiles),
коли який профіль обирати.

Усе, що задокументовано тут, відповідає вихідним файлам `.vr` у
`core/runtime/`. Елементи з позначкою *(протокол)* є типізованими інтерфейсами, які
реалізують кілька профілів; елементи з позначкою *(запис)* є конкретними
типами.

## Вибір поверхні середовища виконання {#choosing-a-runtime-surface}

| Мета | Підмодуль | Ключові типи та точки входу |
|---|---|---|
| Переносити стовпи пам’яті, повноважень, відновлення та конкурентності для кожного завдання | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Обрати цільовий профіль середовища виконання (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Наглядати за перезапускними дочірніми завданнями та деревами | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Повторювати тимчасові збої або розривати каскадні помилки | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Виносити блокувальну роботу до обмежених пулів робочих потоків | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| Породжувати або інспектувати потоки ОС напряму | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Фіксовано-буферні арени виділення пам’яті / без купи | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Швидкий старт {#quick-start}

Інспектуйте контракти рівнів виконання CBGR та ідентифікатор кореневої задачі через `core.runtime.env`:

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

## Огляд статусів підмодулів {#submodule-status-overview}

Таблиця нижче підсумовує стан відповідності підмодулів у
`core-tests/runtime/` (Кільце 3, де `runtime.thread` і `runtime.pool`
надають базові примітиви потоків ОС і пулу воркерів для `core.async`):

| Модуль | Статус | Набір відповідності та примітки |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — канонічний реекспорт інтерфейсу безпеки пам'яті CBGR |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — тонкий реекспорт `spin_loop_hint` (із `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — тонкий канонічний реекспорт сирих інтринсиків системних викликів |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — тонкий реекспорт `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — реекспорти слотів локального сховища потоку |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — інтринсики розбору й форматування тексту, кодування UTF-8 та класифікації символів |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — вимірювання часу, що минув під час sleep, є ненадійним в інтерпретаторі |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — активні тести інтерпретатора та нативного виконання проходять; паралельний запис в один слот контексту відстежується окремо |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — submit і join виконуються; `ThreadPool` приймає колбеки `fn(Int) -> Int` / `fn(Int)` |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — обмежено межею `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`; нативні потоки macOS підтримують spawn/join/detach, а інтерпретатор відхиляє створення нативних потоків |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — конфігурація профілів (`RuntimeConfig`, `IoOp`); два шляхи відображення неповні |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — алокатори на стеку, в арені та пулі працюють у скомпільованому з вихідного коду та збереженому VBC; пошук в архіві для методів із константними дженериками має окреме обмеження |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — політики повторних спроб і автоматичні вимикачі; зовнішня реалізація `Drop` на охоронці області видимості не виконується |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — налаштовані від'єднані задачі потребують підтримки своїх опцій у планувальнику |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — узагальнені черги використовують м'ютекс на кожне кільце; нативна конкурентність потребує окремої валідації |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — доступ до кореневого супервізора в інтерпретаторі проходить; нативний доступ до позиченого кореневого супервізора може завершуватися збоєм |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — синхронні області видимості відновлюють локальний стан потоку в інтерпретаторі; вхід у нативний колбек має обмеження володіння |

Покриття бекендів має перевірятися окремо. Успішні перевірки в інтерпретаторі
не доводять коректність повернутих посилань або часу життя ресурсів у нативному виконанні.

**Відомі обмеження:** повторний доступ до кореневого супервізора
працює в інтерпретаторі. У нативному виконанні лінива
ініціалізація один раз створює очікуване значення, але використання позиченого
результату через ланцюжок аксесорів, який застосовує `root_supervisor()`, може завершуватися збоєм. Сама по собі успішна ініціалізація не гарантує
безпечного доступу до повернутого посилання.

Час життя охоронця м’ютекса також залишається неповним: перевірка в інтерпретаторі може
повідомити про розблокування м’ютекса, доки охоронець ще перебуває в області видимості. Загальне
знищення власних ресурсів і очищення охоронців блокувань у нативному виконанні залишаються
неповними. Див. [обмеження м’ютексів](./sync.md#mutex) та
[час життя ресурсів](/uk/docs/language/references#resource-lifetime).

## Карта модулів {#module-map}

| Підмодуль         | Вміст                                                             |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — пам’ять / повноваження / відновлення / конкурентність. |
| `runtime.config`  | Протокол `RuntimeConfig` та реалізації для конкретних профілів.  |
| `runtime.executor` | Протокол `RuntimeExecutor` та `NoopExecutor`.                    |
| `runtime.supervisor` | Дерево нагляду — `Supervisor`, `SupervisorHandle`, `ChildSpec`, стратегії перезапуску. |
| `runtime.recovery` | Політики повторних спроб, автоматичні вимикачі (circuit breakers), backoff та jitter. |
| `runtime.pool`    | Блокувальні задачі, обмежені черги воркерів і дескриптори результатів (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | Потоки ОС (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | Реекспортує `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls`     | Примітив локального сховища потоку.                               |
| `runtime.stack_alloc` | Алокатори на фіксованих буферах `StackAllocator`, `ArenaAllocator` і `PoolAllocator`. |
| `runtime.task_queue` | Черги з перехопленням задач та обмежені черги (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Платформні інтринсики `sys.*`.                                    |
| `runtime.sync`    | Тонкий реекспорт лише `spin_loop_hint` (із `core.intrinsics.runtime.sync`). |
| `runtime.cbgr`    | Зв’язка CBGR (посилання з поколіннями та повноваженнями) із runtime: трекери поколінь / епох. |
| `runtime.ctx_bridge` | Пов’язує слотовий доступ до контексту з мовною конструкцією `using [...]`. |
| `runtime.text`    | Реекспортує текстові інтринсики середовища виконання.             |
| `runtime.async_ops` | Реалізація `await` / `select` на рівні опкодів.                 |
| `runtime.spawn`   | Опції обмеженого середовища та типізоване передавання до активного асинхронного виконавця. |

## Середовище виконання — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` створює автономний корінь без підключеного алокатора,
виконавця чи драйвера вводу-виведення; `root.fork()` створює нащадка з новим
ідентифікатором, трекером поколінь, таблицею запобіжників і стеком `defer`,
успадковуючи прив’язки повноважень, політики повторних спроб і налаштовані
сервіси середовища виконання. Його чотири стовпи — це `MemoryContext` (що несе
`ExecutionTier`), `CapabilityContext`, `RecoveryContext` та `ConcurrencyContext`
(що несе `EnvIsolationLevel` та `RuntimeRestartPolicy`).
`ExecutionEnv` надає `id()`, `parent_id()`,
`age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()` та `cleanup()` (автоматично викликається
через `Drop`).

Щоб обмежити середовище синхронною операцією, викличте
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`
або реалізуйте протокол `RuntimeOperation` (`fn apply(self, env: &mut ExecutionEnv)`)
і передайте значення до `run_operation`. Вхід в область видимості поміщає у стек
локальний для потоку кадр контексту та записує його токен у `RUNTIME_SCOPE_SLOT`
(слот `12_u8`), тому `core.runtime.is_initialized()` повідомляє, чи перебуває
поточний потік в активній області середовища виконання; саме середовище явно
передається в колбек як `&mut ExecutionEnv`, а не отримується через глобальний
аксесор. Вкладені виклики
створюють незалежні кадри та отримують окремі середовища; видалення внутрішнього
афінного охоронця `RuntimeFrame` знімає кадр зі стека як при звичайному
поверненні, так і при розкручуванні в інтерпретаторі. Помилки ініціалізації та
кадру контексту повертають `RuntimeScopeError` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
Вхід у нативний колбек може завершуватися збоєм під час копіювання значення,
яким володіє сторона виклику.

`CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) утримує типізоване
запозичення, яке `CapabilityBinding.from(&loan)` записує у нумеровані `slots`
або динамічну таблицю `dynamic_ctx` у `CapabilityContext`. Зберігайте живими як
вихідне значення, так і тримач позики для кожного середовища, яке їх позичає.
Цей приклад перевизначає квоту в нащадку й зчитує обидві квоти назад. Перевірений
пошук виконується в інтерпретаторі; нативна компіляція зупиняється на динамічній
перевірці типу.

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

`RecoveryContext` зберігає локальний для задачі стан відмовостійкості вбудовано
(inline), щоб уникати виділень у купі на гарячому шляху:

- **Автоматичні вимикачі (`EnvCircuitBreakers`):** вісім вбудованих 64-байтових
  слотів `EnvInlineCircuitBreaker` зберігають сервіси з іменами до 24 байтів
  UTF-8 і межами політики `failures_to_open <= 65535`, `trial_limit <= 65535`
  та `cooldown_ms <= 4294967295`. Ширші політики, довші імена та записи понад
  вісім переходять до власного словника в купі
  (`overflow: Maybe<Map<Text, CircuitBreaker>>`); повторна реєстрація
  вбудованого сервісу з параметрами поза компактними межами звільняє його
  вбудований слот і переносить запис до `overflow`. Реєструйте та запитуйте
  сервіси через `register_circuit_breaker(name, config)` і
  `get_circuit_breaker(&name)`.
- **Політики повторних спроб і відкладені обробники:** чотири вбудовані
  32-байтові слоти `EnvInlineRetryPolicy` з необов’язковим
  `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`, а також
  LIFO-стек `defer_stack`, яким керують `push_defer` / `run_defers` (виконується
  автоматично в `ExecutionEnv.cleanup` під час `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (також можна побудувати через
`SpawnConfigBuilder` із пріоритетом задачі `PriorityLevel`) надає таке саме
зв’язування для `apply_to_env(parent.fork())`. Від’єднаний `spawn_with` приймає
футуру `Send` із результатом `Send` і повертає `Result`. Його значення успіху —
це типізований дескриптор приєднання (join handle) активного виконавця. Кожна помилка володіє вхідною футурою.
`NoActiveExecutor` повідомляє про відсутнього виконавця, `ScopedEnvironment` — про явно
активне позичене середовище, а `UnsupportedConfiguration` — про перевизначення, яке
виконавець не може утримувати між опитуваннями (polls). Див. [поля середовища та семантику fork](/uk/docs/architecture/execution-environment).

## Конфігурація середовища виконання {#runtime-configuration}

`with_runtime<R, F>(operation)` ініціалізує профіль `R: RuntimeConfig`, входить
у кадр `RUNTIME_SCOPE_SLOT`, створює `ExecutionEnv` із позиченими дескрипторами
алокатора профілю (а також виконавця та драйвера вводу-виведення, коли активні
функції `async` / `io`) і позичає `(&R, &mut ExecutionEnv)` синхронному колбеку.
Внутрішній афінний охоронець `RuntimeOwner<R>` гарантує одноразовий виклик
`profile.shutdown()` після завершення колбека й середовища як при звичайному
поверненні, так і при розкручуванні в інтерпретаторі. `run` і `run_operation`
створюють область видимості без ініціалізації користувацького профілю.

Хост-профілі (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`) спираються у
`RuntimeAllocator` на `TieredAllocator` або `SimpleAllocator` (у парі з
потоковим обліком оренди `ProfileTls` на macOS); `EmbeddedRuntime` використовує
вбудований `StackAllocator<4096>` із `NoopExecutor` та `NoopDriver`.

`core.runtime.config.RuntimeConfig` пов’язує кожен профіль з алокатором,
виконавцем і драйвером вводу-виведення. Кожен виконавець має життєвий цикл. Код, узагальнений над
`RuntimeExecutor`, може перевіряти кількість його задач і завершувати його роботу. Наприклад,
синхронний профіль не має запланованих асинхронних задач.

Профіль позичає власні сервіси через `allocator_ref()`, `executor_handle()`
та `io_driver_ref()`. Імпортуйте (`mount`) `RuntimeConfig`, щоб викликати їх. Ці методи є
частиною протоколу в кожному профілі, навіть коли застосунок не вмикає
жодних можливостей пакета. Користувацькі профілі реалізують усі три аксесори.
Синхронні профілі можуть повертати `NoopExecutor`, а вбудовані профілі можуть
повертати `NoopDriver`. Конкретний сервіс визначає, які операції працюють.

Щоб підготувати запит, імпортуйте `IoOp` з `core.runtime.config` (драйвери
реалізують `RuntimeIoDriver`, повертають `IoCompletion` і повідомляють про збої
через `RuntimeIoError`).
Кожен варіант містить поля, необхідні для його конструювання. `Read` і `Write`
приймають дескриптор, позичений буфер та зсув. `Connect` приймає
дескриптор і позичену адресу сокета. `Accept` і `Close` приймають
дескриптор. Конструювання запиту не виконує ввід-вивід.

Драйвер повного профілю виконує операцію під час `submit` і може
блокувати викликача. Успішне подання повертає непрозорий `IoHandle`.
Передайте його до `wait` на тому самому драйвері, щоб одноразово спожити результат. Операція
може завершитися збоєм, навіть якщо подання було успішним.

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

### Вибір профілю середовища виконання {#choosing-a-runtime-profile}

Конфігурація за замовчуванням для macOS і Linux на x86-64 або ARM64, а також
Windows на x86-64 вмикає `runtime = "full"`. Явне налаштування середовища виконання
замінює це значення за замовчуванням. Профіль, використаний для підготовки бібліотеки, визначає,
які оголошення містить її архів. Скорочений архів не може надати
`FullRuntime` застосунку, який його запитує.

Профілі `full` та `single_thread` відкривають `core.runtime.task_queue`.
Власник `WorkDeque` витягує найновішу задачу. Перехоплювач (stealer) бере найстарішу.
Зайняте кільце повертає `StealResult.Retry` у `steal()`. Операції, які очікують
на м’ютекс кільця, включають `push`, `pop`, `try_pop` і `steal_retry`.
Виконавець використовує окрему чергу для запланованих задач.

Платформний драйвер вводу-виведення у `full`, `single_thread` та `no_async` виконує
операцію під час `submit`. Подання може блокуватися. Драйвер ставить
результат у чергу й звільняє позичений буфер викликача перед поверненням.
Читання та запис можуть завершуватися частково — щонайбільше 4096 байтів за
одне подання. Споживайте кожен результат один раз через `wait(handle)` або `poll`.
Відсутній дескриптор повертає `WouldBlock`, доки драйвер відкритий.

`FullRuntime` і `SingleThreadRuntime` використовують `ProfileExecutor`. Його
контракт `AsyncExecutor` додає дві операції. `block_on(future)` повертає
асоційований тип `Output` конкретної футури. `spawn(future)` повертає
`JoinHandle<F.Output>` і вимагає, щоб як футура, так і її результат задовольняли
`Send`. Код, якому потрібна будь-яка з цих операцій, може оголосити обмеження `AsyncExecutor`.

## Налаштування асинхронних воркерів {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` перевизначає кількість воркерів
профілю. Нуль залишає опитування (polling) у потоці виклику. Додатне значення запитує
відповідну кількість воркерів. Від’ємне значення повертає помилку.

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

Передайте валідовану конфігурацію до `AsyncRuntime.with_config`. Повний
профіль запитує кількість логічних CPU хоста. Однопотоковий профіль
встановлює кількість у нуль і вимикає перехоплення задач (work stealing).

## Метрики середовища виконання та бенчмаркінг — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` також визначає легковаговий фасад метрик `Runtime` та вбудований
механізм бенчмаркінгу, що використовується функціями `@bench`:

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

Методи фасаду `Runtime` є заглушками, що повідомляють `0` (`current_epoch`,
`memory_usage`, `allocation_count`) або виконують порожні виклики
(`advance_epoch`, `validate_all`).

Для вимірювань на основі ітерацій `core.runtime` надає `Bencher` (`new`,
`iter`, `ns_per_iter`, `elapsed`, `with_iterations`), допоміжну функцію
`benchmark(name, f) -> BenchmarkResult`, `BenchmarkResult` (`name`,
`ns_per_iter`, `iterations`, `total_ns`) і контекст `Benchmark` (`new`, `run`,
`report`).

`core.runtime` також реекспортує низькорівневі інтринсики середовища виконання з
`core.intrinsics` для підключення виконавця та супервізора: `global_allocator`,
`default_executor`, `default_io_driver`, `middleware_chain_empty`,
`single_thread_block_on`, `exec_with_recovery`, `spawn_supervised`,
`supervisor_log_escalation` і `supervisor_set_parent`.

## Нагляд — `runtime.supervisor` {#supervision-runtime-supervisor}

Нагляд над асинхронними задачами в стилі Erlang/OTP. Супервізор володіє
набором дочірніх задач; кожна дочірня задача має `ChildSpec`, який декларує, як
супервізор реагує у разі збою дочірньої задачі.

### Ключові типи {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // перезапускати лише ту дочірню задачу, що впала
    | OneForAll          // перезапускати всі дочірні задачі при будь-якому збої
    | RestForOne;        // перезапускати задачу, що впала, та її наступників

// НЕ `RestartStrategy` — це ім’я належить іншому типу в
// `runtime.env`. Тип супервізора має префікс.
public type SupervisorRestartStrategy is
    | Permanent          // перезапускати завжди
    | Transient          // перезапускати лише при аварійному завершенні
    | Temporary;         // ніколи не перезапускати

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // перезапуск, ініційований оператором
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// Трекер, а не пара налаштувань: лічильники є атомарними та живуть
// у самому типі, тому супервізор читає вікно без блокування.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// Без фабрики `start`, без списку `modules`, без `ty`, без `significant` —
// дочірня задача іменується і планується, а робота передається до
// `SupervisorHandle.supervise`, а не зберігається у специфікації.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // вищий запускається раніше, зупиняється пізніше
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // скасувати, зачекати, потім примусово зупинити
    | Brutal   { public timeout_ms: UInt32 }   // примусово зупинити після мінімального тайм-ауту
    | Infinite;                                // чекати безкінечно
```

`ChildSpec.new(name)` задає Transient / 5000 мс / 10 перезапусків за 60 с /
пріоритет 100; `ChildSpec.permanent(name)` відрізняється лише стратегією
перезапуску. `ShutdownStrategy.graceful()` становить 5000 мс, а
`ShutdownStrategy.brutal()` — 100 мс.

`ChildSpec` і `SupervisorRestartStrategy` реалізують `Clone`. Клонування специфікації дочірньої задачі зберігає її назву, політику перезапуску, ліміти, тайм-аут і пріоритет. Конфігурація також може зберігати й клонувати опційну специфікацію дочірньої задачі.

### Створення супервізора {#creating-a-supervisor}

```verum
// Вікно зберігається тут як два звичайні числа; `RestartIntensity` — це
// трекер часу виконання, який супервізор будує з них. Тут немає
// `AutoShutdownStrategy`, а назва має тип `Text`, а не `Maybe<Text>`.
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
    public fn one_for_one(name: Text) -> Self;      // та інші два варіанти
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

Передайте фабрику до `supervise`, щоб кожен перезапуск створював свіжу футуру. Використовуйте
`status()`, щоб перевірити кількість зареєстрованих і активних дочірніх задач. Під час
`shutdown()` супервізор закриває реєстрацію й зупиняє дочірні задачі в
порядку пріоритету.

`set_parent(&parent)` утримує слабке посилання. Зберігайте дескриптор батьківського супервізора
протягом усього часу, доки він має отримувати ескалації. Спроба прив’язати супервізор
до самого себе або до одного зі своїх нащадків повертає `SupervisorError.InvalidSpec`
і зберігає наявного батька.

### Вбудовані скорочення {#built-in-shortcuts}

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

### Ескалація {#escalation}

Коли супервізор перевищує `RestartIntensity`, він ескалює до свого
батьківського супервізора відповідно до `EscalationPolicy`:

```verum
public type EscalationPolicy is
    | RestartSubtree         // перезапустити кожну дочірню задачу цього супервізора
    | EscalateToParent       // гілка @default
    | Terminate              // зупинити все дерево
    | LogAndIgnore;          // для некритичних дочірніх задач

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

`EscalateToParent` слідує по живих батьківських посиланнях, доки не досягне супервізора
з іншою політикою. Якщо останній супервізор у ланцюжку також використовує
`EscalateToParent`, він журналює збій і завершує роботу своїх дочірніх задач.
Повідомлення про ескалацію містить первинний збій та ідентифікатори
супервізорів, які його переслали.

## Відновлення — `runtime.recovery` {#recovery-runtime-recovery}

Цикли повторних спроб, автоматичні вимикачі (circuit breakers), backoff та jitter. Доступно в
кожному профілі (включно з `no_async` — синхронна форма використовує
ті самі типи).

### Повторні спроби {#retry}

Кожне ім’я в цьому модулі має префікс `Recovery` — неоголошені без префікса `BackoffStrategy`
і `RetryPolicy` відсутні. Затримки задаються в мілісекундах,
а не в `Duration`, і варіанта Фібоначчі немає.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // негайна повторна спроба

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // множник 2
}

// Сума типів, а не функціональний тип.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // тайм-аути, скидання з’єднання
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // відсоток 0–100 від затримки
    | Fixed(UInt64)                    // плюс або мінус стільки мс
    | Full;                            // 0 .. delay

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// Конфігурація та політика — два різні типи: політика зберігає
// поточний стан виконання.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // зафіксовані повторні спроби; починається з нуля
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

Політика повторних спроб перебирає володіння повідомленням, переданим у `record_retry(message)`.
Останнє повідомлення доступне в `last_error`. Виклик `reset()` очищує його та
скидає `current_attempt`. Накопичений за весь час лічильник `total_retries` зберігається.

### Автоматичний вимикач {#circuit-breaker}

```verum
// Три голі варіанти — дедлайн і лічильник пробних викликів є станом
// самого вимикача, а не корисним навантаженням стану.
public type RecoveryCircuitState is
    | Closed                 // нормальний режим
    | Open                   // відхилення викликів
    | HalfOpen;              // перевірка відновлення

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // Open -> HalfOpen після цього часу
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* атомарний стан */ };
public type CircuitBreakerStats is { /* лічильники */ };
public type CircuitBreakerError<E> is
    | Open                     // вимикач відхилив виклик; внутрішньої помилки немає
    | Failed(E);               // виклик виконався і завершився збоєм, несучи E
```

`execute_with_retry` приймає змінну політику та функцію без аргументів. Кожна
спроба викликає цю функцію для створення свіжої футури з `Output = Result<T, E>`.
`execute_with_circuit_breaker` приймає спільний вимикач і таку саму
функцію. Розімкнений (open) вимикач повертає `CircuitBreakerError.Open` до виклику
функції. Невдалий виклик повертає `CircuitBreakerError.Failed(error)`, навіть
коли налаштований предикат виключає цю помилку з лічильника відмов.

Обидва помічники можуть повертати посилання, яким уже володіє фабрика. Референт
повинен пережити повернутий результат. Футура може призупинитися, а потім
повернути це посилання. Повернення посилання на поле, яким володіє
тимчасова футура, залишило б викликача з висячим посиланням, тому
компілятор відхиляє таку реалізацію.

### Вбудовані варіанти (inline) {#the-inline-variants}

`InlineCircuitBreaker` та `InlineRetryPolicy` зберігаються за значенням, щоб
уникнути виділення пам’яті в купі на гарячому шляху; `RecoveryCircuitBreaker` і
`RecoveryRetryPolicy` вище призначені для довготривалого стану, спільного для різних
задач. `RuntimeRecoveryStrategy` обирає між ними.

## Потоки — `runtime.thread` {#threads-runtime-thread}

Потоки рівня ОС. Доступні лише в профілях із підтримкою багатопотоковості
(`full`, `no_async`). Призупинені в `single_thread`, `no_heap`,
`embedded`. Модуль оголошує
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
як підтримувану платформну межу; FreeBSD виключено на межі модуля замість
відкоту до реалізації хоста.

На macOS `ThreadId.current()` і `Thread.current_id()` повертають ідентифікатор
ядра Darwin для поточного потоку. Передача керування (`yield`) зберігає цю ідентичність.
`Thread.available_parallelism()` повідомляє кількість процесорів, доступних
процесу. `Thread.sleep_ms(n)` і `Thread.sleep(duration)` призупиняють
поточний потік. Нульова або від’ємна тривалість повертається негайно. Планування ОС
може призвести до того, що додатний сон триватиме довше, ніж запитано.

На нативному macOS `Thread.builder().name("sum").spawn(calculate)` запускає
потік із можливістю приєднання (joinable). Якщо `calculate` повертає `19 * 4 - 3`, приєднання до дескриптора
повертає `Result.Ok(73)`. Колбек має бути синхронним і не захоплювати жодних
значень. Замикання із захопленою локальною змінною або відхилений розмір стеку дає
`ThreadError.SpawnFailed` ще до запуску колбека. Використовуйте `ThreadBuilder.spawn`
для обробки збою запуску. Зручний метод `Thread.spawn` панікує в разі збою.
Високорівневий конструктор повертає `SpawnFailed` на нативних Linux і Windows.

Дескриптор можна приєднати (`join`) один раз. Його ідентифікатор стає доступним, коли воркер
запускається. Приєднання очікує завершення воркера та переміщує його результат до викликача.
Паніка в колбеку породжує `ThreadError.Panicked`. Невдалий нативний join
породжує `ThreadError.JoinFailed`. Відкидання (drop) неприєднаного дескриптора від’єднує
воркера. Його результат звільняється після завершення роботи воркера.

Інтерпретатор повідомляє про непідтримувану операцію для `pthread_create`,
`pthread_join` та `pthread_detach`, включно з оголошеннями з явним
зовнішнім ім’ям зв’язування. Він також відхиляє сирі системні виклики Linux `clone` і `clone3`.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* приватні поля */ };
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

`StackTrace.capture()` записує до 64 активних кадрів у поточному потоці,
починаючи з найглибшого виклику. Інтерпретатор надає імена функцій і
доступні місця у вихідному коді. Його кадри мають нульовий вказівник інструкцій.
Нативні кадри macOS містять адреси повернення. Їхні поля символів і вихідного коду
порожні. Інші нативні цільові платформи можуть повертати порожню трасу.

Перевіряйте `trace.len()` або `trace.is_empty()` перед індексуванням `trace.frames()`.
Наприклад, `trace.frames()[0].ip` зчитує найглибшу адресу повернення на
нативному macOS. `StackTrace.empty()` конструює порожню трасу на кожному рівні.

## Блокувальні пули воркерів {#blocking-worker-pools}

Використовуйте `ThreadPool` для блокувальної роботи з цілочисловим аргументом.
Використовуйте вільну функцію або замикання без захоплених значень. Під час подання перевіряється
викликаний об’єкт, навіть якщо він надходить через іншу функцію. Колбек, що
захоплює значення або посилання, відхиляється до потрапляння задачі в чергу.

Локальний пул повторно використовує своїх воркерів. Загальнопроцесний пул запускається при першому
поданні. `pool.submit(func, arg)` є методом екземпляра, тоді як
`ThreadPool.global_submit(func, arg)` є **статичним** методом на `ThreadPool`;
обидва приймають `fn(Int) -> Int` і повертають `PoolTaskHandle`, тож задачі можна збирати
у довільному порядку.

| Метод | Вид | Сигнатура |
|---|---|---|
| `ThreadPool.new` | Статичний | `fn new(num_workers: Int) -> ThreadPool` (типово `4`, коли `<= 0`) |
| `ThreadPool.submit` | Екземпляра | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Статичний | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Екземпляра | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Статичний | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Екземпляра | `fn join(&mut self) -> Int` (ідемпотентний; наступні виклики повертають `0`) |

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

Інтерпретатор виконує задачі, подані через `submit` і `global_submit`, у потоці виклику. На Darwin нативні воркери
виконують колбек у потоках операційної системи. Інші нативні цільові платформи не
надають цей пул. Додатна кількість воркерів задає розмір локального
пулу. Передача нуля або від’ємної кількості вибирає чотирьох воркерів.

Для задачі, яка самостійно публікує своє завершення, використовуйте `pool.dispatch(callback, arg)`
або `ThreadPool.global_dispatch(callback, arg)`. Обидва методи приймають `fn(Int)` і
повертають `Unit`. Публічні колбеки пулу повинні завершуватися без призупинення.
На Darwin `dispatch` повертається, щойно черга приймає задачу. Заповнена черга
очікує звільнення місця. Інтерпретатор запускає локальний колбек під час подання
і ставить вкладені глобальні колбеки в чергу на наступний такт планувальника. Закриття
локального пулу дренує прийняті ним задачі.

Асинхронні воркери баз даних і спостерігачі файлової системи заходять через
окрему операцію планувальника. Інтерпретатор ставить воркера в чергу перед
виконанням його першої інструкції й зберігає його локальні значення між призупиненнями (`yield`).

Відкидання локального пулу приєднує (`join`) його воркерів. Дескриптор завершення може пережити цей
пул. Його перший виклик `join()` повертає результат колбека, а наступні виклики
повертають нуль. Відкидання незібраного дескриптора очікує завершення й відкидає
результат.

## Час — `runtime.time` {#time-runtime-time}

`runtime.time` — це тонкий реекспорт канонічних, підключених
оголошень із `core.intrinsics.runtime.time` — єдине джерело істини
для обох рівнів, підтримуючи єдине канонічне визначення замість дублювання дерев середовища виконання. `Instant`,
`Duration` та календарні типи містяться в [`core.time`](/uk/docs/stdlib/time), а не тут.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — монотонні наносекунди
    realtime_secs,     // fn() -> Int64  — секунди Unix
    realtime_nanos,    // fn() -> UInt64 — наносекунди Unix
    num_cpus,          // fn() -> Int    — кількість логічних CPU
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Споживчі імпорти (`mount`) зберігають кваліфіковану ціль кожного реекспорту.
`core-tests/runtime/time/` перевіряє `monotonic_nanos` та `num_cpus` через
цей перехідник, щоб вони досягали призначених їм реалізацій середовища виконання.

## Локальне сховище потоку — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` — це тонкий реекспорт `core.intrinsics.runtime.tls` —
низькорівневого слотового API над окремим сховищем `user_tls_slots` (опкоди
VBC `TlsGet` `0xE9` / `TlsSet` `0xEA`, підопкоди `TlsSlot*` `0x50–0x54` у
`SyncExtended` `0xF3` та `PushContext` / `PopContext` `0xB3` / `0xB4`; система
контекстів заповнює окремі верхні слоти й не може перетинатися).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — збалансована пара:
    tls_frame_pop,     // fn()                  — знімає ВЕРХНІЙ кадр
    tls_read_ptr, tls_write_ptr,      // <T> доступ за сирим зсувом
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Зверніть увагу на дисципліну кадрів: `tls_frame_pop()` НЕ приймає аргументів — це
збалансоване зняття зі стеку, а не відновлення за токеном.

## Стек / арена / пулові алокатори — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Алокатори з детермінованою затримкою над фіксованими буферами `[Byte; SIZE]`.
ОСНОВНЕ застосування — профілі `no_heap` / `embedded` (алокатор
EmbeddedRuntime). Модуль не обмежений директивою cfg; його самодостатні
реалізації також доступні у повному середовищі
виконання (арени запитів, пули з’єднань). Реальний інтерфейс API:

```verum
public type StackAllocator<const SIZE: Int> is { /* буфер + вершина bump + watermark */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* фрагментований */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* список вільних блоків */ };
// Пресети: TinyStackAllocator (1 КіБ) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // лише LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // зберігає максимальну відмітку за весь час
    public fn reset_all(&mut self);   // очищує також і максимальну відмітку
}
```

Усі три алокатори реалізують `core.mem.allocator.Alloc`. Виділення на стеку вирівнюють повернуту адресу в межах опорного буфера. Арена переходить до наступного фрагмента (chunk), коли запитаний розмір і вирівнювання не вміщуються в поточному. Пул відстежує свої вільні блоки окремо від їхнього вмісту, включно з блоками, меншими за машинне слово. Запит із перевищенням розміру або вичерпанням пам’яті зберігає живі виділення. Перевиділення (reallocation) зберігає ініціалізований префікс, що вміщується в новий розмір.

Цей пул має місце для одного блока. Друге виділення повідомляє про вичерпання, а байт у першому блоці залишається доступним для читання, доки не буде звільнений.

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

Конкретні типи та виклики через `Alloc` працюють у скомпільованому з вихідного коду та збереженому VBC (байткоді Verum). Завантаження методу з константним дженериком через архів стандартної бібліотеки має окреме обмеження пошуку методів.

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

`ScopedStack<SIZE>` і `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` обгортають змінне
позичання `StackAllocator` або `ArenaAllocator` та автоматично відновлюють
точку збереження під час `Drop`. Зручні псевдоніми включають `SmallArena`
(4 KiB × 16), `MediumArena` (16 KiB × 32) і `ConnectionPool`
(`PoolAllocator<1024, 128>`).

Примусова перевірка профілів на етапі збірки — наприклад, відхилення
`Heap.new(v)` під `no_heap` — не реалізована; див.
[рівні середовища виконання → профілі](/uk/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Міст контекстів — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` пов'язує згенеровані AOT інструкції `CtxGet`, `CtxProvide`,
`CtxEnd` та трампліни породження потоків із канонічним сховищем слотів у
`core.sys.common` (платформні слоти TLS під AOT; `ContextStack` інтерпретатора під Рівнем 0).

| Функція | Сигнатура | Поведінка |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Зчитує сире слово слота для `slot_id` або `0`, якщо не задано чи поза діапазоном. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Записує `value` у слот `slot_id`; панікує, якщо `slot_id` поза `0..CONTEXT_SLOT_COUNT`. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Очищує слот `slot_id` при виході з області видимості; панікує, якщо `slot_id` поза `0..CONTEXT_SLOT_COUNT`. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Підраховує поточно заповнені слоти контексту в `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Копіює `count` упакованих 16-байтових записів `(slot_id: Int64, value: Int64)` із буфера породження батька в слоти TLS дочірнього потоку із захистом від null, від'ємної кількості та переповнення. |

## Черги з перехопленням задач та обмежені черги — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` надає захищені м'ютексом узагальнені деки з перехопленням
задач (work-stealing deques) і обмежену FIFO-чергу MPMC (відмінну від внутрішньої
`ChaseLevDeque` фіксованого розміру виконавця). Власники дістають свою найновішу
задачу (`pop_back`), тоді як перехоплювачі забирають найстарішу (`pop_front`).

| Тип | Основні методи | Семантика |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Результат неблокувальної спроби перехоплення (`Retry`, коли блокування черги-жертви зайняте). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Дек на боці власника (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Реалізує `Send` + `Sync`, коли `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Клонований дескриптор перехоплювача. `steal()` пропускає зайняті кільця з `Retry`; `steal_retry()` і `steal_batch()` чекають на блокування. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Набір деків на кожного воркера з циклічним перехопленням у сусідів, яке просуває `start_index` у разі успіху. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | Обмежена FIFO-черга MPMC (ємність округлюється вгору до степеня двійки, мінімум 2). Повна черга повертає `Result.Err(value)` без втрати елемента. |

## Типізована конкурентність — `core.concurrency` {#typed-concurrency-core-concurrency}

Для високорівневих моделей типізованої конкурентності поза `core.async` і
`core.sync` див. **[`core.concurrency`](/uk/docs/stdlib/concurrency)**:

- `core.concurrency.process` — алгебра процесів CSP Гоара та π-числення,
  де конкурентні процеси компонуються поверх типізованих каналів.
- `core.concurrency.session` — протоколи сесійно-типізованих каналів
  Хонди–Васконселоса–Кубо (`Send`, `Recv`, `End`), які перевіряються під час
  компіляції, щоб запобігти невідповідності протоколів і взаємним блокуванням.

Щодо виконання дочірніх процесів ОС (`Command`, `Child`, `ExitStatus`,
`Stdio`) див. **[`core.io`](/uk/docs/stdlib/io)** (`core.io.process`).
Щодо керування терміналом і TTY див. **[`core.term`](/uk/docs/stdlib/term)**.

## Див. також {#see-also}

- **[architecture → execution environment](/uk/docs/architecture/execution-environment)**
  — повна структура та життєвий цикл θ+.
- **[architecture → runtime tiers](/uk/docs/architecture/runtime-tiers)**
  — режим виконання, рівні безпеки CBGR і шість профілів середовища виконання.
- **[stdlib → async](/uk/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, канали, потоки даних.
- **[stdlib → concurrency](/uk/docs/stdlib/concurrency)** — алгебра
  процесів π-числення та сесійно-типізовані протоколи.
- **[stdlib → io](/uk/docs/stdlib/io)** — файли, потоки та дочірні процеси (`core.io.process`).
- **[stdlib → sync](/uk/docs/stdlib/sync)** — м’ютекси, rwlock,
  атомарні операції, бар’єри.
- **[stdlib → term](/uk/docs/stdlib/term)** — оформлення термінала, компонування та примітиви TTY.
- **[language → async & concurrency](/uk/docs/language/async-concurrency)**
  — мовні конструкції для користувача.
- **[language → error handling](/uk/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
