---
sidebar_position: 1
title: context
description: "Області видимості, провайдери, шари, 10 стандартних контекстів, асинхронне поширення — сторона часу виконання для using / provide."
status: partial
status_detail: "Відповідність в інтерпретаторі охоплює core.context.{scope,error,provider,random,standard,mod} (при цьому окремі випадки provider і mod верифіковано на обох рівнях); композиція шарів знижується компілятором і тестується в мовному наборі відповідності."
locale: "uk"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/uk/docs/stdlib/context"
---

# `core.context` — Примітиви впровадження залежностей {#core-context-dependency-injection-primitives}

Сторона часу виконання для мовної системи контекстів. Користувачі взаємодіють через `using [...]` та `provide ... = ... in { ... }`; наведені тут типи — це те, у що компілятор знижує ці конструкції, а також типізований API для побудови провайдерів, шарів і областей видимості.

Парасольковий модуль (`core.context`, Кільце 3) повторно експортує області видимості, провайдерів, помилки контекстів і стандартні типи контекстів. Композицію шарів обробляє компілятор.

### Кільцеве розшарування: Ring 0.5 проти Ring 3 {#ring-layering-ring-0-5-vs-ring-3}

Стандартна бібліотека відокремлює контракт `Random` без зовнішніх залежностей від решти стандартних контекстів, щоб модулі нижчих кілець могли вимагати випадковості, не створюючи висхідної залежності:

| Модуль | Кільце | Залежності | Вміст |
|---|---|---|---|
| `core.context.random` | **Кільце 0.5 (`contract`)** | Лише базові типи (`Int`, `Float`, `Bool`, `List<Byte>`) | Контракт контексту `Random`. Дозволяє модулям Кільця 2 (наприклад, `core.math`) оголошувати `using [Random]`. |
| `core.context` / `core.context.standard` | **Кільце 3 (`runtime`)** | `core.time`, `core.io`, `core.tracing`, `core.sys` | `Scope`, `ContextScope`, `ContextError`, `Provider<T>`, `LazyProvider<T>`, `ScopedProvider<T>`, 9 платформно-орієнтованих стандартних контекстів і реекспорт `Random` із `core.context.random`. |

Див. **[Мова → система контекстів](/uk/docs/language/context-system)** як посібник для користувачів. Щодо метаконтекстів часу компіляції див. **[stdlib → meta](/uk/docs/stdlib/meta)**.

## Статус модуля {#module-status}

Підтримка контекстів є частковою. Функція зворотного виклику в межах області видимості виконується синхронно. Компілятор може відхилити зворотний виклик, якщо не може встановити, що кожен виклик і очищення в його тілі завершуються без призупинення. Це стосується й деяких шляхів повідомлення про помилки.

Провайдер також може бути відхилений, якщо компілятор не може встановити час життя збережених посилань після запису. Утримуйте читання через `get_ref()` у межах часу життя поточного кешованого значення.

## Швидкий старт {#quick-start}

```verum
mount core.context.scope.{Scope, ContextScope};
mount core.context.error.ContextError;
mount core.context.provider.Provider;
mount core.context.standard.ContextLogLevel;

fn main() {
    assert(Scope.Request.can_depend_on(Scope.Singleton));
    assert(!Scope.Singleton.can_depend_on(Scope.Request));

    let root = ContextScope.root();
    assert_eq(root.current_depth(), 0);
    let nested = root.enter();
    assert_eq(nested.current_depth(), 1);

    let mut provider = Provider.of(42);
    assert_eq(provider.get(), 42);
    assert_eq(ContextLogLevel.from_severity(ContextLogLevel.Warn.severity()), Maybe.Some(ContextLogLevel.Warn));

    let err = ContextError.NotFound { context_name: "Database" };
    assert(err is ContextError.NotFound { .. });
    print("context quick start ok\n");
}
```

## Два рівні DI {#two-levels-of-di}

| Рівень | Розв'язання | Накладні витрати | Сценарій використання |
|---|---|---|---|
| **Статичний** (`@injectable` / `inject`) | під час компіляції | 0 нс | синглтони, добре відомі бекенди |
| **Динамічний** (`context Name` / `provide` / `using`) | локальні слоти задачі | ~2–30 нс | у межах запиту, пізнє зв'язування, підміна у тестах |

### Вибір між статичним і динамічним DI {#choosing-di-mode}

- Обирайте **динамічний `context` + `using [...]` + `provide`**, коли тести підміняють реалізації на фейки/моки, коли стан прив’язаний до запиту чи задачі, або коли бібліотечний код має залишатися незалежним від конкретних реалізацій.
- Обирайте **статичний `@injectable` + `inject`** для загальнопроцесних синглтонів (пулів з’єднань, знімків конфігурації, реєстрів метрик), де розв’язання під час компіляції та накладні витрати 0 нс важливіші за підміну на рівні окремого запиту.
- Механіку локальних слотів потоку/задачі під `using [...]` див. у [`core.runtime.ctx_bridge`](./runtime.md).

### Статичний — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 нс — розв'язується під час компіляції
}
```

### Динамічний — `provide` / `using` {#dynamic-provide-using}

```verum
context protocol AppLogger {
    fn info(&self, msg: Text);
}

context protocol AppDatabase {
    fn query(&self, sql: Text) -> Result<Text, Text>;
}

type ConsoleLogger is {};
implement AppLogger for ConsoleLogger {
    fn info(&self, msg: Text) { print(f"[info] {msg}"); }
}

type MemoryDb is {};
implement AppDatabase for MemoryDb {
    fn query(&self, sql: Text) -> Result<Text, Text> { Result.Ok(sql) }
}

type Request is { path: Text };

fn handle(req: Request) -> Result<Text, Text> using [AppLogger, AppDatabase] {
    AppLogger.info(f"handling {req.path}");
    AppDatabase.query("SELECT 1")
}

fn main() {
    provide AppLogger = ConsoleLogger {},
            AppDatabase = MemoryDb {} {
        let res = handle(Request { path: "/health" });
        assert(res is Result.Ok(_));
    }
}
```

---

## Області видимості (`scope.vr`) {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // один екземпляр на програму
    | Request       // один екземпляр на дерево задач
    | Transient;    // новий екземпляр на кожне місце ін'єкції
```

### Правила ієрархії областей видимості {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>найдовший час життя · один на програму</i>"]
    R["<b>Request</b><br/><i>один на дерево задач</i>"]
    T["<b>Transient</b><br/><i>новий на кожне місце ін'єкції</i>"]
    S --> R --> T
```

Область видимості може залежати лише від областей видимості з таким самим або довшим часом життя:

| Залежна область | Може залежати від |
|-----------------|---------------|
| `Singleton` | лише `Singleton` |
| `Request` | `Singleton`, `Request` |
| `Transient` | будь-якої |

Порушення цього правила є помилкою часу компіляції. Згаданий вище `ScopeViolation` є варіантом помилки часу виконання `ContextError`, окремим від діагностичних кодів компілятора.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Запис відстеження глибини часу виконання для лексичної вкладеності
// `provide ... in { ... }`. `root()` має глибину 0; `enter()` повертає НОВУ
// область видимості на глибині depth+1 (не змінює отримувача).
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // глибина 0, батько 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // батьківська глибина (для очищення за LIFO)
}
```

---

## Тип помилки (`error.vr`) {#error-type-error-vr}

П'ять варіантів мають публічні поля. Викличте `message()`, щоб отримати опис помилки. `ContextError` реалізує `Display`, `Debug`, `PartialEq` і `Eq`.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` — це тип помилки **часу виконання** (повертається/поширюється, коли контекст не може бути розв'язаний або наданий):

| Варіант | Коли виникає |
|---|---|
| `NotFound` | контекст відсутній у поточному середовищі |
| `NotProvided` | оголошено `using [X]`, але жоден `provide X` не дійшов до цього виклику |
| `TypeMismatch` | тип наданого значення не збігається з оголошеним типом контексту |
| `CircularDependency` | граф залежностей між провайдерами містить цикл |
| `ScopeViolation` | область видимості з довшим часом життя залежить від області з коротшим часом життя |

Вони відрізняються від діагностичних кодів **часу компіляції**, які перевіряльник типів видає для статичного аналізу `@injectable` / `using` (у `crates/verum_types`): **E611** (пряме) та **E609** (транзитивне) порушення *негативного контексту* `!Ctx`, **E608** (використано виключений контекст) та **E808** (дубльований `provide` для одного контексту в одній області видимості). Ці коди містяться в `crates/verum_error/src/registry.rs`, що є першоджерелом. Між варіантами `ContextError` часу виконання та цими кодами часу компіляції немає відповідності 1:1 — вони належать до різних рівнів.

---

## Провайдери (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — лінива фабрика з кешуванням {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // створити з фабрики
    fn of(value: T) -> Self;              // створити з попередньо обчисленого значення
    fn get(@noescape &mut self) -> T;     // розв'язати (ліниво; кешує результат)
    fn get_ref(&mut self) -> &T;          // розв'язати + запозичити без клонування
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // Композиція функтора / монади (жадібна: розв'язує self, далі застосовує f).
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — псевдонім сумісності {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` є публічним псевдонімом типу `Provider<T>`, який повторно експортується як із `core.context.provider`, так і з парасолькового `core.context`. Він надає абсолютно той самий API фабрики, кешування та скидання, що й `Provider<T>`.

`reset()` позначає провайдер як нерозв'язаний. Для `Provider.new(factory)` він звільняє кешоване значення, і наступне читання знову викликає фабрику. Для `Provider.of(value)` він зберігає передане значення, і наступне читання знову позначає його як розв'язаний. `get()` повертає власну копію (clone). Значення, запозичене через `get_ref()`, має завершити своє використання до скидання провайдера.

`map` / `flat_map` є **жадібними**: вони розв'язують `self` (запускаючи його фабрику) і негайно застосовують `f`, повертаючи вже розв'язаний `Provider<U>`. Лінивий варіант, що відкладає `f` до першого звернення до похідного провайдера, потребує замикань із захопленням середовища і недоступний.

### `ScopedProvider<T>` — надає й очищає в межах області видимості {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // встановлює значення на час виконання body
    // Тіло, що може завершитися помилкою: слот знімається ДО повернення Result,
    // тож очищення відбувається і для Ok, і для Err (безпечно для поширення через `?`).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Використовуйте `ScopedProvider.new`, щоб сконструювати зв'язування. Вкладені запуски тимчасово затіняють зовнішнє значення в тому самому слоті. Батьківське значення знову стає видимим, коли функція зворотного виклику повертає керування, видає помилку або розкручується. Міст слотів переносить машинне слово. Використовуйте цілочислові навантаження та отримуйте кожне значення з тим самим типом, із яким воно надавалося. Загальне передавання володіння об'єктами через цей інтерфейс не підтримується.

### Засоби доступу часу виконання {#runtime-accessors}

Саме їх генерує компілятор для викликів на кшталт `Logger.info(...)` усередині `using [Logger]`:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // читання зі слота за O(1), ~2 нс
has_context(slot_id: Int) -> Bool
```

Мовний міст контекстів використовує слоти часу виконання. Застосунки, що явно конструюють `core.runtime.env.CapabilityContext`, мають власну таблицю зв'язувань.

---

## `Layer` — декларативне зв'язування (`layer.vr`) {#layer-declarative-wiring-layer-vr}

Шари групують кілька зв'язувань `provide` для модульного складання застосунку. Компілятор розв'язує міжшарові залежності та генерує оптимальний порядок ініціалізації.

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="Імена шарів належать застосунку, контексти — бібліотеці"}
`core/context/standard.vr` оголошує дев'ять контекстів — `Logger`, `Database`, `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — і `layer` є справжнім синтаксисом (`grammar/verum.ebnf`, `layer_def`). Те, що приклад зв'язує ВСЕРЕДИНУ них, належить вам: `QueryExecutor`, `Migrations`, `PrometheusMetrics` і `ConsoleLogger` не входять до `core/`, а шар — саме те місце, де слід іменувати власні типи.

```verum
// Оголошено застосунком, а не core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Компонуйте через `+` (зліва направо; компілятор розв'язує порядок залежностей і виявляє цикли під час компіляції):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // розгортає кожен `provide` у порядку залежностей
    run_server();
}
```

:::note{title="Модуль лише для документації"}
`core/context/layer.vr` не постачає **жодних типів Verum** — `layer { … }` і `layer A = B + C;` є конструкціями *компілятора* (правила граматики `layer_def` / `layer_expr`), що знижуються у `crates/verum_compiler`. У стандартній бібліотеці немає типу-будівника часу виконання `Layer.new().with_singleton(...).run(...)`; побудова `Layer` на рівні значень наразі не надається (див. [`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)).
:::

---

## 10 стандартних контекстів {#the-10-standard-contexts}

Усі десять оголошено як чисті ін’єктовані контексти (`public context Name { ... }`, без параметра `self` — на відміну від оголошень `context protocol` подвійного виду). Кожен дотримується одного шаблону: оголошуйте через `using [Name]`, надавайте через `provide Name = impl`.

Дев'ять із них оголошено в `core/context/standard.vr`; `Random` міститься в `core/context/random.vr`.

### `Logger` — структуроване журналювання (9 методів) {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel` — це рівень серйозності журналу системи контекстів (`Trace | Debug | Info | Warn | Error | Fatal`, що реалізує `PartialEq`, `Eq`, `Ord`, `Clone`, `Copy`, `Debug` і `Display`), окремий від `core.base.log.LogLevel` (який не має `Fatal`). Дублювання є навмисним: різні аудиторії, різні набори варіантів.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // обернена до severity()
}
```

`from_severity` узгоджується у зворотному перетворенні із `severity()` на `0..=5` (`from_severity(l.severity()) == Some(l)`) і повертає `Maybe.None` для будь-якого порядкового номера поза діапазоном — зручно для серіалізації рівня як його порядкового номера (наприклад, мітки Prometheus).

`ContextLogRecord` несе структуровані метадані для `Logger.log_record` і реалізує `Debug` та `Display`:

| Поле | Тип | Опис |
|---|---|---|
| `level` | `public level: ContextLogLevel` | Рівень серйозності (`Trace`..`Fatal`). |
| `message` | `public message: Text` | Людиночитане повідомлення журналу. |
| `target` | `public target: Text` | Мітка підсистеми або модуля-цілі. |
| `timestamp` | `public timestamp: SystemTime` | Системна часова мітка запису. |
| `fields` | `public fields: List<(Text, Text)>` | Упорядковані пари ключ–значення, додані до запису журналу. |

### `Database` — реляційний доступ (6 методів) {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryRow` і `QueryResult` містять табличні результати запиту (обидва реалізують `Debug` та `Display`):

| Тип | Член | Сигнатура / Тип | Опис |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | Назви стовпців у порядку результату. |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | Значення комірок (`Maybe.None` позначає SQL `NULL`). |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | Позичає значення першого стовпця, що збігається з `column`, або `Maybe.None`, якщо відсутній чи `NULL`. |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | Позичає значення за індексом `index` або `Maybe.None`, якщо поза межами чи `NULL`. |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | Матеріалізовані рядки, повернені `Database.query`. |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | Кількість рядків, змінених оператором. |

### `Auth` — автентифікація та авторизація (4 методи) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` описує автентифікованого суб'єкта (реалізує `Debug` і `Display`):

| Член | Сигнатура / Тип | Опис |
|---|---|---|
| `id` | `public id: Text` | Стабільний ідентифікатор суб'єкта. |
| `name` | `public name: Text` | Відображуване ім'я автентифікованого користувача. |
| `roles` | `public roles: List<Text>` | Призначені ролі авторизації. |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | Повертає `true`, якщо `roles` містить `role`. |

### `Config` — конфігурація застосунку (5 методів) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — кешування ключ–значення (5 методів) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — лічильники, вимірювачі, гістограми (5 методів) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — розподілене трасування (5 методів) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — тестований час (3 методи) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Підміна у тестах: `provide Clock = FakeClock.at(epoch())`.

### `Random` — тестована випадковість (5 методів, Ring 0.5) {#random-testable-randomness-5-methods-ring-0-5}

Визначено в `core.context.random` (Кільце 0.5), щоб числові бібліотеки нижчих кілець могли залежати від `Random`, не підтягуючи `core.time` чи `core.io`; повторно експортується `core.context.standard` і `core.context`.

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — тестовані файлові операції (8 методів) {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## Правила асинхронного поширення {#async-propagation-rules}

Що відбувається зі стеком контекстів задачі, коли вона породжується або призупиняється?

| Подія | Поведінка |
|---|---|
| `spawn task` | дочірня задача клонує стек контекстів батьківської |
| `.await` | стек контекстів зберігається через призупинення |
| генератор `yield` / відновлення | знімок стека знімається на `yield` і відновлюється при поновленні |
| канал `send` / `recv` | **без** поширення — канали є потоками даних |
| `nursery { spawn ... }` | кожна дочірня задача успадковує стек nursery |
| `provide X = v in { ... }` | `v` встановлюється для блока і знімається при виході |

Реалізовано в `runtime.ctx_bridge` через `env_ctx_get`, `env_ctx_set`, `env_ctx_end`.

---

## Негативні та трансформовані контексти {#negative-and-transformed-contexts}

Розширені форми `using [...]`:

```verum
// Негативний — явно забороняє IO у цій області видимості
fn pure_compute() using [!IO] { ... }

// Трансформований — обмежує повноваження
fn audit() using [Database.readonly()] { ... }

// Умовний — вимагається лише за встановленого прапора cfg
fn optionally_log() using [Logger if cfg.debug] { ... }

// Псевдонімовані — кілька контекстів одного типу
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Негативні контексти забезпечуються під час компіляції: функція, що оголошує `using [!IO]`, не може транзитивно викликати жодну функцію, чия клаузула `using` містить `IO`. Порушення призводять до **E611** (пряме) або **E609** (транзитивне).

---

## Внутрішня будова `CapabilityContext` {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` володіє таблицею для нумерованих слотів і другою таблицею з ключем `TypeId`. Кожен запис запозичує типізований `CapabilityLoan`. Утримувач і його початкове значення повинні залишатися живими протягом усіх читань.

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Семантика розгалуження (`fork`) {#fork-semantics}

`parent.fork()` копіює обидві таблиці. Виклик `provide(&loan)` на дочірньому контексті повертає дочірній контекст із новим зв'язуванням. `get<T>()` читає типізований динамічний запис, а `get_slot<T>(slot)` читає запис, встановлений через `set_slot`. Невідповідність запитаного типу повертає `Maybe.None`. Батьківський контекст зберігає власні зв'язування. [Практичний приклад](/uk/docs/stdlib/runtime#execution-environment-runtime-env) зчитує дві різні квоти через батьківський і дочірній контексти.

---

## Перехресні посилання {#cross-references}

- **[Мова → система контекстів](/uk/docs/language/context-system)** — інтерфейс рівня користувача.
- **[Мова → система контекстів → метаконтексти](/uk/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — дзеркало часу компіляції.
- **[Stdlib → meta](/uk/docs/stdlib/meta)** — 14 метаконтекстів повноважень.
- **[Stdlib → runtime](/uk/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Архітектура → середовище виконання](/uk/docs/architecture/execution-environment)** — як поєднуються чотири опори.
