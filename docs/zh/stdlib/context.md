---
sidebar_position: 1
title: "context（上下文系统）"
description: "作用域、提供者、层、10 个标准上下文与异步传播——using / provide 的运行时侧。"
status: partial
status_detail: "解释器一致性测试覆盖 core.context.{scope,error,provider,random,standard,mod}（部分 provider 与 mod 用例已通过双层验证）；层组合由编译器降级并在语言一致性套件中测试。"
locale: "zh"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/zh/docs/stdlib/context"
---

# `core.context` — 依赖注入原语 {#core-context-dependency-injection-primitives}

语言级上下文系统的运行时侧。用户通过 `using [...]` 与 `provide ... = ... in { ... }` 进行交互；本模块中的类型正是编译器将这些语言结构降级（lower）后的目标表示，同时提供了用于构建提供者（provider）、层（layer）和作用域（scope）的强类型 API。

伞状模块（`core.context`，Ring 3）重导出了作用域、提供者、上下文错误以及各标准上下文类型。层组合由编译器负责处理。

### 环分层：Ring 0.5 与 Ring 3 {#ring-layering-ring-0-5-vs-ring-3}

标准库将无外部依赖的 `Random` 契约与其余标准上下文分离，从而使较低环的模块无需产生向上依赖即可请求随机性：

| 模块 | 环 | 依赖 | 内容 |
|---|---|---|---|
| `core.context.random` | **Ring 0.5（`contract`）** | 仅基础类型（`Int`、`Float`、`Bool`、`List<Byte>`） | `Random` 上下文契约。允许 Ring 2 模块（如 `core.math`）声明 `using [Random]`。 |
| `core.context` / `core.context.standard` | **Ring 3（`runtime`）** | `core.time`、`core.io`、`core.tracing`、`core.sys` | `Scope`、`ContextScope`、`ContextError`、`Provider<T>`、`LazyProvider<T>`、`ScopedProvider<T>`、9 个感知平台的标准上下文，以及从 `core.context.random` 重导出的 `Random`。 |

面向用户的指南请参阅 **[语言 → 上下文系统](/zh/docs/language/context-system)**。关于编译期元上下文，请参阅 **[标准库 → meta](/zh/docs/stdlib/meta)**。

## 模块状态 {#module-status}

上下文支持目前为部分实现（partial）。带作用域的回调以同步方式运行。如果编译器无法确定回调主体中的所有调用与清理操作都能在不挂起的情况下完成，可能会拒绝该回调。这也包括部分错误报告路径。

如果编译器无法确定写入后所存储引用的生命周期，也可能会拒绝提供者。请确保通过 `get_ref()` 进行的读取保持在当前缓存值的生命周期之内。

## 快速开始 {#quick-start}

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

## 两个层级的依赖注入 {#two-levels-of-di}

| 层级 | 解析时机 | 开销 | 适用场景 |
|---|---|---|---|
| **静态**（`@injectable` / `inject`） | 编译期 | 0 ns | 单例、已知后端 |
| **动态**（`context Name` / `provide` / `using`） | 任务局部槽位（task-local slots） | ~2–30 ns | 请求作用域、晚绑定、测试替身 |

### 选择静态还是动态依赖注入 {#choosing-di-mode}

- 每当测试需要替换成假实现/Mock、状态作用域绑定于单个请求/任务，或库代码应与具体实现保持解耦时，请选择**动态 `context` + `using [...]` + `provide`**。
- 对于进程级单例（连接池、配置快照、指标注册表），当编译期解析和 0 ns 开销比按请求替换更重要时，请选择**静态 `@injectable` + `inject`**。
- 关于 `using [...]` 底层线程局部/任务槽位机制的详情，请参阅 [`core.runtime.ctx_bridge`](./runtime.md)。

### 静态 — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — 在编译期解析
}
```

### 动态 — `provide` / `using` {#dynamic-provide-using}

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

## 作用域（`scope.vr`） {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // 每个程序一个实例
    | Request       // 每棵任务树一个实例
    | Transient;    // 每次注入点新建实例
```

### 作用域层级规则 {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>生命周期最长 · 每个程序一个实例</i>"]
    R["<b>Request</b><br/><i>每棵任务树一个实例</i>"]
    T["<b>Transient</b><br/><i>每次注入点新建实例</i>"]
    S --> R --> T
```

一个作用域只能依赖生命周期等于或长于自身的作用域：

| 依赖方作用域 | 可依赖的作用域 |
|-----------------|---------------|
| `Singleton` | 仅 `Singleton` |
| `Request` | `Singleton`、`Request` |
| `Transient` | 任意作用域 |

违反该规则将触发编译期错误。上文中的 `ScopeViolation` 则是运行时的 `ContextError` 变体，独立于编译器诊断错误码之外。

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// 用于 `provide ... in { ... }` 词法嵌套的运行时深度跟踪记录。
// `root()` 的深度为 0；`enter()` 返回深度为 depth+1 的新作用域
// （不会原地修改接收者）。
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // 深度 0，父深度 0
    fn enter(&self) -> Self;      // 深度 + 1，parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // 父深度（用于后进先出 LIFO 清理）
}
```

---

## 错误类型（`error.vr`） {#error-type-error-vr}

这五个变体均拥有公开字段。调用 `message()` 可获取错误描述。`ContextError` 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`。

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` 是**运行时**错误类型（当上下文无法解析或提供时返回/传播）：

| 变体 | 触发时机 |
|---|---|
| `NotFound` | 当前环境中不存在该上下文 |
| `NotProvided` | 声明了 `using [X]`，但没有 `provide X` 传递到此调用点 |
| `TypeMismatch` | 提供的值类型与声明的上下文类型不匹配 |
| `CircularDependency` | 提供者之间的依赖图存在环 |
| `ScopeViolation` | 生命周期更长的作用域依赖了生命周期更短的作用域 |

这些错误不同于类型检查器在静态 `@injectable` / `using` 分析中（位于 `crates/verum_types`）发出的**编译期**诊断错误码：**E611**（直接）与 **E609**（传递）*负上下文（negative-context）* `!Ctx` 违规、**E608**（使用了被排除的上下文）以及 **E808**（在同一作用域中为同一上下文重复 `provide`）。这些错误码以 `crates/verum_error/src/registry.rs` 为权威定义。运行时 `ContextError` 变体与这些编译期错误码之间不存在 1:1 映射——它们处于不同的层级。

---

## 提供者（`provider.vr`） {#providers-provider-vr}

### `Provider<T>` — 带缓存的惰性工厂 {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // 从工厂函数创建
    fn of(value: T) -> Self;              // 从预先计算的值创建
    fn get(@noescape &mut self) -> T;     // 解析（惰性；缓存结果）
    fn get_ref(&mut self) -> &T;          // 解析并借用而不克隆
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // 函子 / 单子组合（及早求值：先解析 self，再应用 f）。
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — 兼容别名 {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` 是 `Provider<T>` 的公开类型别名，由 `core.context.provider` 与伞状模块 `core.context` 共同重导出。它暴露了与 `Provider<T>` 完全相同的工厂、缓存与重置 API。

`reset()` 将提供者标记为未解析。对于 `Provider.new(factory)`，它会释放缓存值，下一次读取时会再次调用工厂函数。对于 `Provider.of(value)`，它会保留传入的值，下一次读取时会重新将其标记为已解析。`get()` 返回一个拥有所有权的克隆值。通过 `get_ref()` 借用的值必须在重置提供者之前完成使用。

`map` / `flat_map` 采用**及早求值（eager）**：它们会立即解析 `self`（运行其工厂函数）并立即应用 `f`，返回一个已解析的 `Provider<U>`。将 `f` 推迟到首次访问派生提供者时再执行的惰性变体需要捕获环境的闭包，当前尚不可用。

### `ScopedProvider<T>` — 在作用域内提供并自动清理 {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // 在 body 期间安装该值
    // 可失败主体：在返回 Result 之前先弹出槽位，
    // 因此无论 Ok 还是 Err 都会执行清理（可安全使用 `?` 传播）。
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

使用 `ScopedProvider.new` 构造绑定。嵌套运行会在同一槽位中临时遮蔽外层值。当回调返回、产生错误或发生栈展开时，外层值会重新可见。槽位桥接层传递机器字（machine word）。请使用整数载荷，并以提供该值时使用的同一类型来取回它。通过该接口进行通用的对象所有权转移目前不受支持。

### 运行时访问器 {#runtime-accessors}

以下是编译器针对 `using [Logger]` 内部诸如 `Logger.info(...)` 等调用生成的代码：

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // O(1) 槽位读取，约 2 ns
has_context(slot_id: Int) -> Bool
```

语言的上下文桥接层使用运行时槽位。显式构造 `core.runtime.env.CapabilityContext` 的应用则拥有各自独立的绑定表。

---

## `Layer` — 声明式装配（`layer.vr`） {#layer-declarative-wiring-layer-vr}

层（Layer）将多个 `provide` 绑定组合在一起，用于模块化的应用组装。编译器会解析层间依赖并生成最优的初始化顺序。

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

:::note{title="层的名称属于应用，上下文属于标准库"}
`core/context/standard.vr` 声明了九个上下文——`Logger`、`Database`、`Auth`、`Config`、`Cache`、`Metrics`、`Tracer`、`Clock`、`FileSystem`——而 `layer` 是真实语法（`grammar/verum.ebnf` 中的 `layer_def`）。示例中绑定到其中的内容由你的应用决定：`QueryExecutor`、`Migrations`、`PrometheusMetrics` 和 `ConsoleLogger` 并不在 `core/` 中，而 `layer` 正是命名你自己的组件的地方。

```verum
// 由应用声明，而非由 core 声明。
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

使用 `+` 进行组合（从左到右；编译器会在编译期解析依赖顺序并检测循环依赖）：

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // 按依赖顺序展开每一个 `provide`
    run_server();
}
```

:::note{title="仅作文档说明的模块"}
`core/context/layer.vr` **不提供任何 Verum 类型**——`layer { … }` 与 `layer A = B + C;` 属于*编译器*结构（语法 `layer_def` / `layer_expr`），在 `crates/verum_compiler` 中完成降级。标准库中不存在运行时的 `Layer.new().with_singleton(...).run(...)` 构建器类型；目前也未提供值级别的 `Layer` 构建器（参见 [`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)）。
:::

---

## 10 个标准上下文 {#the-10-standard-contexts}

这十个全部声明为纯可注入上下文（`public context Name { ... }`，不带 `self` 参数——有别于双态的 `context protocol` 声明）。每个上下文都遵循相同的模式：使用 `using [Name]` 声明需求，使用 `provide Name = impl` 提供实现。

其中九个声明在 `core/context/standard.vr` 中；`Random` 位于 `core/context/random.vr`。

### `Logger` — 结构化日志（9 个方法） {#logger-structured-logging-9-methods}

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

`ContextLogLevel` 是上下文系统的日志严重级别（`Trace | Debug | Info | Warn | Error | Fatal`，实现了 `PartialEq`、`Eq`、`Ord`、`Clone`、`Copy`、`Debug` 与 `Display`）——不同于 `core.base.log.LogLevel`（后者没有 `Fatal`）。这种双份定义是有意为之：面向不同的受众，拥有不同的变体集合。

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // severity() 的逆函数
}
```

`from_severity` 与 `severity()` 在 `0..=5` 范围内可往返还原（`from_severity(l.severity()) == Some(l)`），对于任何越界序号则返回 `Maybe.None`——便于将日志级别序列化为其序号（例如用于 Prometheus 标签）。

`ContextLogRecord` 为 `Logger.log_record` 携带结构化元数据，并实现了 `Debug` 与 `Display`：

| 字段 | 类型 | 说明 |
|---|---|---|
| `level` | `public level: ContextLogLevel` | 严重级别（`Trace`..`Fatal`）。 |
| `message` | `public message: Text` | 人类可读的日志消息。 |
| `target` | `public target: Text` | 子系统或模块目标标签。 |
| `timestamp` | `public timestamp: SystemTime` | 记录的挂钟时间戳。 |
| `fields` | `public fields: List<(Text, Text)>` | 附加到日志条目的有序键值对。 |

### `Database` — 关系型访问（6 个方法） {#database-relational-access-6-methods}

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

`QueryRow` 与 `QueryResult` 承载表格化的查询结果（二者均实现 `Debug` 与 `Display`）：

| 类型 | 成员 | 签名 / 类型 | 说明 |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | 按结果顺序排列的列名。 |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | 单元格值（`Maybe.None` 表示 SQL `NULL`）。 |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | 借用首个匹配 `column` 的列值；若缺失或为 `NULL` 则返回 `Maybe.None`。 |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | 借用索引 `index` 处的值；若越界或为 `NULL` 则返回 `Maybe.None`。 |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | 由 `Database.query` 返回的物化行。 |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | 受该语句影响的行数。 |

### `Auth` — 认证与授权（4 个方法） {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` 描述经过认证的主体（实现 `Debug` 与 `Display`）：

| 成员 | 签名 / 类型 | 说明 |
|---|---|---|
| `id` | `public id: Text` | 稳定的主体标识符。 |
| `name` | `public name: Text` | 已认证用户的显示名称。 |
| `roles` | `public roles: List<Text>` | 已分配的授权角色。 |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | 若 `roles` 包含 `role` 则返回 `true`。 |

### `Config` — 应用配置（5 个方法） {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — 键值缓存（5 个方法） {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — 计数器、仪表盘、直方图（5 个方法） {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — 分布式追踪（5 个方法） {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — 可测试时间（3 个方法） {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

支持测试替身：在测试中可以使用 `provide Clock = FakeClock.at(epoch())`。

### `Random` — 可测试随机性（5 个方法，Ring 0.5） {#random-testable-randomness-5-methods-ring-0-5}

定义于 `core.context.random`（Ring 0.5），使较低环的数值计算库能够依赖 `Random` 而无需引入 `core.time` 或 `core.io`；由 `core.context.standard` 与 `core.context` 重新导出。

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — 可测试文件操作（8 个方法） {#filesystem-testable-file-operations-8-methods}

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

## 异步传播规则 {#async-propagation-rules}

当任务派生（spawn）或挂起时，其上下文栈会发生什么？

| 事件 | 行为 |
|---|---|
| `spawn task` | 子任务克隆父任务的上下文栈 |
| `.await` | 在挂起期间保留上下文栈 |
| 生成器 `yield` / 恢复 | 在 yield 时创建栈快照，在恢复时还原 |
| 通道 `send` / `recv` | **不**传播——通道只是数据管道 |
| `nursery { spawn ... }` | 每个子任务继承 nursery 的栈 |
| `provide X = v in { ... }` | 在代码块期间安装 `v`，退出时解除绑定 |

通过 `env_ctx_get`、`env_ctx_set` 和 `env_ctx_end` 在 `runtime.ctx_bridge` 中实现。

---

## 负上下文与变换上下文 {#negative-and-transformed-contexts}

`using [...]` 的高级形式：

```verum
// 负上下文 — 在该作用域内显式禁止 IO
fn pure_compute() using [!IO] { ... }

// 变换上下文 — 缩减能力范围
fn audit() using [Database.readonly()] { ... }

// 条件上下文 — 仅当设置了 cfg 标志时才请求
fn optionally_log() using [Logger if cfg.debug] { ... }

// 别名上下文 — 同一类型的多个上下文实例
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

负上下文在编译期强制执行：声明了 `using [!IO]` 的函数不能传递调用任何在 `using` 子句中包含 `IO` 的函数。违规会产生 **E611**（直接）或 **E609**（传递）。

---

## CapabilityContext 内部实现 {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` 拥有一张用于编号槽位的表，以及第二张以 `TypeId` 为键的表。每个条目都借用一个带类型的 `CapabilityLoan`。持有者及其原始值必须在所有读取操作期间保持存活。

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### 分叉语义 {#fork-semantics}

`parent.fork()` 会拷贝这两张表。在子上下文上调用 `provide(&loan)` 会返回一个带有新绑定的子上下文。`get<T>()` 读取带类型的动态条目，而 `get_slot<T>(slot)` 读取通过 `set_slot` 安装的条目。如果请求的类型不匹配，将返回 `Maybe.None`。父上下文保留其自身的绑定。一个[完整示例](/zh/docs/stdlib/runtime#execution-environment-runtime-env)展示了如何通过父上下文和子上下文读取两个不同的配额。

---

## 交叉引用 {#cross-references}

- **[语言 → 上下文系统](/zh/docs/language/context-system)** —— 用户级语法接口。
- **[语言 → 上下文系统 → 元上下文](/zh/docs/language/context-system#meta-contexts-the-compile-time-mirror)** —— 编译期镜像。
- **[标准库 → meta](/zh/docs/stdlib/meta)** —— 14 个元能力上下文。
- **[标准库 → runtime](/zh/docs/stdlib/runtime)** —— `ExecutionEnv`、`ctx_bridge`。
- **[架构 → 执行环境](/zh/docs/architecture/execution-environment)** —— 四大支柱如何组合。
