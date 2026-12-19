---
sidebar_position: 1
title: context
description: "Области видимости, провайдеры, слои, 10 стандартных контекстов, асинхронное распространение — сторона среды выполнения для `using` / `provide`."
status: partial
locale: "ru"
canonicalId: "stdlib/context"
canonicalSha256: "eeaebb11b444f9c2"
slug: "/ru/docs/stdlib/context"
---

# `core.context` — Примитивы внедрения зависимостей {#core-context-dependency-injection-primitives}

Сторона среды выполнения для языковой системы контекстов. Пользователи
взаимодействуют через `using [...]` и `provide ... = ... in { ... }`; типы
здесь — это то, во что компилятор понижает эти конструкции, а также
типизированный API для построения провайдеров, слоёв и областей видимости.

Зонтичный модуль реэкспортирует области видимости, провайдеры, ошибки
контекстов и стандартные типы контекстов. Композиция слоёв обрабатывается
компилятором.

Пользовательское руководство см. в разделе
**[Язык → система контекстов](/ru/docs/language/context-system)**. О
мета-контекстах времени компиляции см. **[stdlib → meta](/ru/docs/stdlib/meta)**.

## Статус модуля {#module-status}

Поддержка контекстов частичная. Ограниченный областью видимости коллбэк
выполняется синхронно. Компилятор может отклонить коллбэк, если не сможет
установить, что каждый вызов и очистка в его теле завершаются без
приостановки. Это затрагивает и некоторые пути отчёта об ошибках.

Провайдер также может быть отклонён, если компилятор не сможет установить
время жизни сохранённых ссылок после записи. Удерживайте чтение через
`get_ref()` в пределах времени жизни текущего кэшированного значения.

## Два уровня DI {#two-levels-of-di}

| Уровень | Разрешение | Накладные расходы | Сценарий применения |
|---|---|---|---|
| **Статический** (`@injectable` / `inject`) | этап компиляции | 0 нс | синглтоны, заранее известные бэкенды |
| **Динамический** (`context Name` / `provide` / `using`) | локальные для задачи слоты | ~2–30 нс | в пределах запроса, позднее связывание, подмена в тестах |

### Статический — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 нс — разрешается на этапе компиляции
}
```

### Динамический — `provide` / `using` {#dynamic-provide-using}

```verum
context Logger { fn info(&self, msg: Text); ... }

fn handle(req: Request) using [Logger, Database] {
    Logger.info(f"handling {req.path}");
    Database.query("SELECT ...")?
}

fn main() {
    provide Logger = ConsoleLogger.new(),
            Database = connect_db() {
        handle(request);
    };
}
```

---

## Области видимости (`scope.vr`) {#scopes-scope-vr}

```verum
type Scope is
    | Singleton     // один экземпляр на программу
    | Request       // один экземпляр на дерево задач
    | Transient;    // новый экземпляр в каждой точке внедрения
```

### Правила иерархии областей видимости {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>наибольшее время жизни · один на программу</i>"]
    R["<b>Request</b><br/><i>один на дерево задач</i>"]
    T["<b>Transient</b><br/><i>новый в каждой точке внедрения</i>"]
    S --> R --> T
```

Область видимости может зависеть только от областей с таким же или большим
временем жизни:

| Зависимая область | Может зависеть от |
|---|---|
| `Singleton` | только `Singleton` |
| `Request` | `Singleton`, `Request` |
| `Transient` | любой |

Нарушение этого правила является ошибкой времени компиляции. `ScopeViolation`
ниже — это вариант `ContextError` времени выполнения, отдельный от кодов
диагностики компилятора.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Запись отслеживания глубины во время выполнения для лексической вложенности
// `provide ... in { ... }`. `root()` имеет глубину 0; `enter()` возвращает
// НОВУЮ область на глубине depth+1 (не мутирует получателя).
type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // depth 0, parent 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // глубина родителя (для очистки в порядке LIFO)
}
```

---

## Тип ошибки (`error.vr`) {#error-type-error-vr}

У пяти вариантов поля публичные. Вызовите `message()` для получения описания
ошибки.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` — это тип ошибки **времени выполнения** (возвращается или
пробрасывается, когда контекст не удаётся разрешить или предоставить):

| Вариант | Когда возникает |
|---|---|
| `NotFound` | контекст отсутствует в текущем окружении |
| `NotProvided` | объявлено `using [X]`, но ни один `provide X` не достиг этого вызова |
| `TypeMismatch` | тип предоставленного значения не совпадает с объявленным типом контекста |
| `CircularDependency` | граф зависимостей между провайдерами содержит цикл |
| `ScopeViolation` | более долгоживущая область видимости зависит от менее долгоживущей |

Они отличаются от диагностических кодов **времени компиляции**, которые
проверщик типов выдаёт при статическом анализе `@injectable` / `using` (в
`crates/verum_types`): **E611** (прямое) и **E609** (транзитивное) нарушения
*отрицательных контекстов* `!Ctx`, **E608** (используется исключённый контекст)
и **E808** (дублирующий `provide` для одного и того же контекста в одной
области видимости). Эти коды определены в `crates/verum_error/src/registry.rs`,
который является источником истины. Между вариантами `ContextError` времени
выполнения и этими кодами времени компиляции нет соответствия 1:1 — они живут
на разных уровнях.

---

## Провайдеры (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — ленивая фабрика с кэшированием {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // создать из фабрики
    fn of(value: T) -> Self;              // создать из предвычисленного значения
    fn get(&mut self) -> T;               // разрешить (лениво; кэширует результат)
    fn get_ref(&mut self) -> &T;          // разрешить + заимствовать без клонирования
    fn is_resolved(&self) -> Bool;
    fn reset(&mut self);

    // Композиция функтора / монады (энергичная: разрешает self, затем применяет f).
    fn map<U: Clone, F: fn(T) -> U>(&mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(&mut self, f: F) -> Provider<U>;
}
```

`reset()` помечает провайдер как неразрешённый. Для `Provider.new(factory)`
он освобождает кэшированное значение, и следующее чтение снова вызывает
фабрику. Для `Provider.of(value)` он сохраняет переданное значение, а следующее
чтение снова помечает его как разрешённое. `get()` возвращает владеемый клон.
Использование значения, заимствованного через `get_ref()`, должно завершиться
до того, как провайдер можно будет сбросить.

`map` / `flat_map` являются **энергичными**: они разрешают `self` (запуская
его фабрику) и немедленно применяют `f`, возвращая уже разрешённый
`Provider<U>`. Ленивый вариант, который откладывал бы применение `f` до
первого обращения к производному провайдеру, требует замыканий, захватывающих
окружение, и недоступен.

### `ScopedProvider<T>` — предоставление и очистка в области видимости {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
type ScopedProvider<T> is { slot_id: Int, value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // устанавливает значение на время выполнения body
    // Тело с возможной ошибкой: слот извлекается ДО возврата Result,
    // поэтому очистка происходит как при Ok, так и при Err (безопасно пробрасывать через `?`).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Используйте `ScopedProvider.new` для создания привязки. Вложенные запуски
временно затеняют внешнее значение в том же слоте. Родительское значение
снова становится видимым, когда коллбэк возвращается, возвращает ошибку или
раскручивает стек. Мост слотов переносит машинное слово. Используйте
целочисленную полезную нагрузку и извлекайте каждое значение тем же типом,
с которым оно было предоставлено. Передача владения произвольными объектами
через этот интерфейс не поддерживается.

### Аксессоры среды выполнения {#runtime-accessors}

Именно их компилятор порождает для вызовов вида `Logger.info(...)` внутри
`using [Logger]`:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // чтение слота за O(1), ~2 нс
has_context(slot_id: Int) -> Bool
```

Контекстный мост языка использует слоты времени выполнения. Приложения,
которые явно конструируют `core.runtime.env.CapabilityContext`, имеют
собственную таблицу привязок.

---

## `Layer` — декларативное связывание (`layer.vr`) {#layer-declarative-wiring-layer-vr}

Слои группируют несколько привязок `provide` для модульной сборки
приложения. Компилятор разрешает межслоевые зависимости и генерирует
оптимальный порядок инициализации.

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

:::note{title="Имена слоёв задаёт приложение, а контексты — библиотека"}
`core/context/standard.vr` объявляет девять контекстов — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`, — а
`layer` является реальным синтаксисом (`grammar/verum.ebnf`, `layer_def`).
То, что пример связывает ВНУТРИ них, принадлежит вам: `QueryExecutor`,
`Migrations`, `PrometheusMetrics` и `ConsoleLogger` не входят в `core/`,
и слой — именно то место, где вы даёте имена своим типам.

```verum
// Объявляется приложением, а не core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Комбинируйте с помощью `+` (слева направо; компилятор разрешает порядок
зависимостей и обнаруживает циклы на этапе компиляции):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // разворачивает каждый `provide` в порядке зависимостей
    run_server();
}
```

:::note{title="Модуль только для документации"}
`core/context/layer.vr` **не содержит типов Verum** — `layer { … }` и
`layer A = B + C;` являются конструкциями *компилятора* (продукции грамматики
`layer_def` / `layer_expr`), понижаемыми в `crates/verum_compiler`. В
стандартной библиотеке нет типа-строителя времени выполнения
`Layer.new().with_singleton(...).run(...)`. Конструктор `Layer` на уровне
значений запланирован как отложенное улучшение
([core-tests/context/layer/audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer/audit.md) §4.1).
:::

---

## 10 стандартных контекстов {#the-10-standard-contexts}

Все они являются `context protocol` — вы предоставляете конкретную
реализацию на верхнем уровне вашей программы. Каждый следует одному и тому же
паттерну: объявление через `using [Name]`, предоставление через
`provide Name = impl`.

Девять из них объявлены в `core/context/standard.vr`; `Random` находится в
`core/context/random.vr`.

### `Logger` — структурированное логирование (9 методов) {#logger-structured-logging-9-methods}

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

`ContextLogLevel` — это уровень важности логов в системе контекстов
(`Trace | Debug | Info | Warn | Error | Fatal`), отличающийся от
`core.base.log.LogLevel` (в котором нет `Fatal`). Это дублирование
намеренно: разные аудитории, разные наборы вариантов.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // обратная к severity()
}
```

`from_severity` обратима с `severity()` на диапазоне `0..=5`
(`from_severity(l.severity()) == Some(l)`) и возвращает `Maybe.None` для
любого порядкового номера вне диапазона — удобно для сериализации уровня
в виде числа (например, в качестве метки Prometheus).

`ContextLogRecord` предоставляет поля `level`, `message`, `target`,
`timestamp` и `fields`. Последнее поле хранит список пар ключ–значение типа
`(Text, Text)`.

### `Database` — доступ к реляционным БД (6 методов) {#database-relational-access-6-methods}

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

`QueryResult` предоставляет `rows` и `rows_affected`. Каждая строка `QueryRow`
содержит `columns` и `values`. Первое совпавшее имя столбца определяет индекс
для `get`. И `get`, и `get_index` возвращают заимствованное значение, когда
оно доступно. Отсутствующий столбец, отсутствующее значение по этому индексу
или `NULL` базы данных возвращают `Maybe.None`.

### `Auth` — аутентификация и авторизация (4 метода) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` предоставляет поля `id`, `name` и `roles`. Вызывайте `has_role`
для проверки принадлежности к списку ролей.

### `Config` — конфигурация приложения (5 методов) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — кэширование ключ-значение (5 методов) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — счётчики, измерители, гистограммы (5 методов) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — распределённая трассировка (5 методов) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> Span;
    fn end_span(span: Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — тестируемое время (3 метода) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Подменяется в тестах: `provide Clock = FakeClock.at(epoch())`.

### `Random` — тестируемая случайность (5 методов) {#random-testable-randomness-5-methods}

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — тестируемые файловые операции (8 методов) {#filesystem-testable-file-operations-8-methods}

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

## Правила асинхронного распространения {#async-propagation-rules}

Что происходит со стеком контекстов задачи при её порождении или приостановке?

| Событие | Поведение |
|---|---|
| `spawn task` | дочерняя задача клонирует стек контекстов родителя |
| `.await` | стек контекстов сохраняется между приостановками |
| `yield` / возобновление генератора | стек снимается при `yield` и восстанавливается при возобновлении |
| `send` / `recv` канала | распространение **отсутствует** — каналы являются трубами данных |
| `nursery { spawn ... }` | каждая дочерняя задача наследует стек nursery |
| `provide X = v in { ... }` | `v` устанавливается на время блока и снимается при выходе |

Реализовано в `runtime.ctx_bridge` через `env_ctx_get`, `env_ctx_set`,
`env_ctx_end`.

---

## Отрицательные и преобразованные контексты {#negative-and-transformed-contexts}

Расширенные формы `using [...]`:

```verum
// Отрицательный — явно запрещает ввод-вывод в этой области
fn pure_compute() using [!IO] { ... }

// Преобразованный — сужает полномочия
fn audit(db: &Database) using [Database.readonly()] { ... }

// Условный — запрашивается только при установленном флаге cfg
fn optionally_log() using [Logger if cfg.debug] { ... }

// С псевдонимом — несколько контекстов одного типа
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Отрицательные контексты контролируются на этапе компиляции: функция,
объявившая `using [!IO]`, не может транзитивно вызывать никакую функцию, в
списке `using` которой присутствует `IO`. Нарушения порождают **E611**
(прямое) или **E609** (транзитивное).

---

## Внутреннее устройство `CapabilityContext` {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` владеет таблицей для нумерованных слотов
и второй таблицей с ключом `TypeId`. Каждая запись заимствует типизированный
`CapabilityLoan`. Владелец и его исходное значение должны оставаться живыми на
протяжении всех чтений.

```verum
type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Семантика ветвления (`fork`) {#fork-semantics}

`parent.fork()` копирует обе таблицы. Вызов `provide(&loan)` на дочернем
контексте возвращает дочерний контекст с новой привязкой. `get<T>()` читает
типизированную динамическую запись, а `get_slot<T>(slot)` читает запись,
установленную с помощью `set_slot`. Несовпадение запрошенного типа даёт
`Maybe.None`. Родитель сохраняет свои собственные привязки. [Разобранный пример](/ru/docs/stdlib/runtime#execution-environment-runtime-env)
считывает две разные квоты через родительский и дочерний контексты.

---

## Перекрёстные ссылки {#cross-references}

- **[Язык → система контекстов](/ru/docs/language/context-system)** — пользовательский уровень.
- **[Язык → система контекстов → мета-контексты](/ru/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — зеркало времени компиляции.
- **[Stdlib → meta](/ru/docs/stdlib/meta)** — 14 мета-контекстов возможностей.
- **[Stdlib → runtime](/ru/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Архитектура → среда выполнения](/ru/docs/architecture/execution-environment)** — как устроена композиция четырёх столпов.
