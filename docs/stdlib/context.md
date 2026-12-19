---
sidebar_position: 1
title: context
description: Scopes, providers, layers, 10 standard contexts, async propagation — the runtime side of `using` / `provide`.
status: partial
---

# `core.context` — Dependency injection primitives

The runtime side of the language-level context system. Users interact
via `using [...]` and `provide ... = ... in { ... }`; the types here
are what the compiler lowers those constructs to, plus a typed API for
building providers, layers, and scopes.

The umbrella module re-exports scopes, providers, context errors and the
standard context types. Layer composition is handled by the compiler.

See **[Language → context system](/docs/language/context-system)** for
the user-facing guide. For compile-time meta contexts, see
**[stdlib → meta](/docs/stdlib/meta)**.

## Module status

Context support is partial. A scoped callback runs synchronously. The
compiler can reject a callback if it cannot establish that every call
and cleanup in its body finishes without suspending. This includes some
error-reporting paths.

A provider can also be rejected if the compiler cannot establish the
lifetime of stored references after a write. Keep reads through
`get_ref()` inside the lifetime of the current cached value.

## Two levels of DI

| Level | Resolution | Overhead | Use case |
|---|---|---|---|
| **Static** (`@injectable` / `inject`) | compile time | 0 ns | singletons, well-known backends |
| **Dynamic** (`context Name` / `provide` / `using`) | task-local slots | ~2–30 ns | request-scoped, late-bound, test-mockable |

### Static — `@injectable` / `inject`

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — resolved at compile time
}
```

### Dynamic — `provide` / `using`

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

## Scopes (`scope.vr`)

```verum
type Scope is
    | Singleton     // one instance per program
    | Request       // one instance per task tree
    | Transient;    // new instance per injection site
```

### Scope hierarchy rules

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>longest-lived · one per program</i>"]
    R["<b>Request</b><br/><i>one per task tree</i>"]
    T["<b>Transient</b><br/><i>new per injection site</i>"]
    S --> R --> T
```

A scope may only depend on scopes of equal or longer lifetime:

| Dependent scope | Can depend on |
|-----------------|---------------|
| `Singleton` | `Singleton` only |
| `Request` | `Singleton`, `Request` |
| `Transient` | any |

Violating this is a compile-time error. `ScopeViolation` above is a
runtime `ContextError` variant, separate from compiler diagnostic codes.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Runtime depth-tracking record for `provide ... in { ... }` lexical
// nesting. `root()` is depth 0; `enter()` returns a NEW scope at depth+1
// (it does not mutate the receiver).
type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // depth 0, parent 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // parent depth (for LIFO cleanup)
}
```

---

## Error type (`error.vr`)

The five variants have public fields. Call `message()` for a description of an error.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` is the **runtime** error type (returned/propagated when a
context cannot be resolved or provided):

| Variant | When |
|---|---|
| `NotFound` | context not present in the current environment |
| `NotProvided` | `using [X]` declared but no `provide X` reached this call |
| `TypeMismatch` | provided value's type doesn't match the declared context type |
| `CircularDependency` | dependency graph among providers has a cycle |
| `ScopeViolation` | a longer-lived scope depends on a shorter-lived one |

These are distinct from the **compile-time** diagnostic codes the type
checker emits for the static `@injectable` / `using` analysis (in
`crates/verum_types`): **E611** (direct) and **E609** (transitive)
*negative-context* `!Ctx` violations, **E608** (an excluded context is
used), and **E808** (duplicate `provide` for the same context in one
scope). The codes are those in `crates/verum_error/src/registry.rs`,
which is the authority. There is no 1:1 mapping
between the runtime `ContextError` variants and these compile-time codes —
they live at different layers.

---

## Providers (`provider.vr`)

### `Provider<T>` — lazy factory with caching

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // create from factory
    fn of(value: T) -> Self;              // create from pre-computed value
    fn get(&mut self) -> T;               // resolve (lazy; caches result)
    fn get_ref(&mut self) -> &T;          // resolve + borrow without cloning
    fn is_resolved(&self) -> Bool;
    fn reset(&mut self);

    // Functor / monad composition (eager: resolve self, then apply f).
    fn map<U: Clone, F: fn(T) -> U>(&mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(&mut self, f: F) -> Provider<U>;
}
```

`reset()` marks the provider unresolved. For `Provider.new(factory)`, it releases the cached value and the next read calls the factory again. For `Provider.of(value)`, it retains the supplied value and the next read marks it resolved again. `get()` returns an owned clone. A value borrowed through `get_ref()` must finish being used before the provider can be reset.

`map` / `flat_map` are **eager**: they resolve `self` (running its
factory) and apply `f` immediately, returning an already-resolved
`Provider<U>`. A lazy variant that defers `f` until the derived provider
is first accessed needs environment-capturing closures and is unavailable.

### `ScopedProvider<T>` — provides and cleans up in a scope

```verum
type ScopedProvider<T> is { slot_id: Int, value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // installs value for the duration of body
    // Fallible body: the slot is popped BEFORE the Result is returned,
    // so cleanup happens on both Ok and Err (safe to `?`-propagate).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Use `ScopedProvider.new` to construct a binding. Nested runs temporarily
shadow the outer value in the same slot. The parent becomes visible again
when the callback returns, produces an error or unwinds. The slot bridge
carries a machine word. Use integer payloads and retrieve each value with
the type used to provide it. General ownership transfer of objects through
this interface is unsupported.

### Runtime accessors

These are what the compiler emits for calls like `Logger.info(...)`
inside `using [Logger]`:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // O(1) slot read, ~2 ns
has_context(slot_id: Int) -> Bool
```

The language's context bridge uses runtime slots. Applications that explicitly
construct a `core.runtime.env.CapabilityContext` have their own binding table.

---

## `Layer` — declarative wiring (`layer.vr`)

Layers group multiple `provide` bindings for modular application
assembly. The compiler resolves inter-layer dependencies and
generates optimal initialisation order.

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

:::note{title="The layer names are the application's, the contexts are the library's"}
`core/context/standard.vr` declares nine contexts — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — and
`layer` is real syntax (`grammar/verum.ebnf`, `layer_def`).  What the
example binds INTO them is yours: `QueryExecutor`, `Migrations`,
`PrometheusMetrics` and `ConsoleLogger` are not in `core/`, and a layer is
exactly the place to name your own.

```verum
// Declared by the application, not by core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Compose with `+` (left-to-right; the compiler resolves the dependency
order and detects cycles at compile time):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // expands every `provide` in dependency order
    run_server();
}
```

:::note{title="Doc-only module"}
`core/context/layer.vr` ships **no Verum types** — `layer { … }` and
`layer A = B + C;` are *compiler* constructs (grammar `layer_def` /
`layer_expr`), lowered in `crates/verum_compiler`. There is no runtime
`Layer.new().with_singleton(...).run(...)` builder type in the stdlib. A
value-level `Layer` builder is tracked as a deferred enhancement
([core-tests/context/layer/audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer/audit.md) §4.1).
:::

---

## The 10 standard contexts

All are `context protocol`s — you provide a concrete implementation
at the top of your program. Each one follows the same pattern:
declare with `using [Name]`, provide with `provide Name = impl`.

Nine are declared in `core/context/standard.vr`; `Random` lives in
`core/context/random.vr`.

### `Logger` — structured logging (9 methods)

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

`ContextLogLevel` is the context-system log severity (`Trace | Debug |
Info | Warn | Error | Fatal`) — distinct from `core.base.log.LogLevel`
(which has no `Fatal`). The duplication is intentional: different
audiences, different variant sets.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // inverse of severity()
}
```

`from_severity` round-trips with `severity()` on `0..=5`
(`from_severity(l.severity()) == Some(l)`), and returns `Maybe.None` for
any out-of-range ordinal — handy for serializing a level as its ordinal
(e.g. a Prometheus label).

`ContextLogRecord` exposes `level`, `message`, `target`, `timestamp` and
`fields`. The last field holds a list of key–value pairs of type `(Text, Text)`.

### `Database` — relational access (6 methods)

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

`QueryResult` exposes `rows` and `rows_affected`. Each `QueryRow` has
`columns` and `values`. The first matching column name determines the
index for `get`. Both `get` and `get_index` return a borrowed value when
available. A missing column, a missing value at that index or a database
null produces `Maybe.None`.

### `Auth` — authentication & authorisation (4 methods)

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` exposes `id`, `name` and `roles`. Call `has_role` to test
membership in the role list.

### `Config` — application configuration (5 methods)

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — key-value caching (5 methods)

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — counters, gauges, histograms (5 methods)

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — distributed tracing (5 methods)

```verum
context Tracer {
    fn start_span(name: Text) -> Span;
    fn end_span(span: Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — testable time (3 methods)

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Mockable: in tests, `provide Clock = FakeClock.at(epoch())`.

### `Random` — testable randomness (5 methods)

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — testable file operations (8 methods)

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

## Async propagation rules

When a task spawns or suspends, what happens to its context stack?

| Event | Behaviour |
|---|---|
| `spawn task` | child clones the parent's context stack |
| `.await` | context stack preserved across suspension |
| generator `yield` / resume | stack snapshotted at yield, restored at resume |
| channel `send` / `recv` | **no** propagation — channels are data pipes |
| `nursery { spawn ... }` | each child inherits the nursery's stack |
| `provide X = v in { ... }` | `v` installed for the block, unbound on exit |

Implemented in `runtime.ctx_bridge` via `env_ctx_get`, `env_ctx_set`,
`env_ctx_end`.

---

## Negative and transformed contexts

Advanced forms of `using [...]`:

```verum
// Negative — explicitly forbid IO in this scope
fn pure_compute() using [!IO] { ... }

// Transformed — attenuate capabilities
fn audit(db: &Database) using [Database.readonly()] { ... }

// Conditional — only requested if a cfg flag is set
fn optionally_log() using [Logger if cfg.debug] { ... }

// Aliased — multiple contexts of the same type
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Negative contexts are enforced at compile time: a function that
declares `using [!IO]` cannot transitively call any function whose
`using` clause includes `IO`. Violations produce **E611** (direct) or
**E609** (transitive).

---

## CapabilityContext internals

`core.runtime.env.CapabilityContext` owns a table for numbered slots and a
second table keyed by `TypeId`. Each entry borrows a typed `CapabilityLoan`.
The holder and its original value must remain alive through all reads.

```verum
type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Fork semantics

`parent.fork()` copies both tables. Calling `provide(&loan)` on the child
returns a child with the new binding. `get<T>()` reads a typed dynamic entry,
and `get_slot<T>(slot)` reads an entry installed with `set_slot`.
A mismatched requested type yields `Maybe.None`. The parent keeps its own
bindings. A [worked example](/docs/stdlib/runtime#execution-environment-runtime-env)
reads two different quotas through the parent and child.

---

## Cross-references

- **[Language → context system](/docs/language/context-system)** — user-level surface.
- **[Language → context system → meta contexts](/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — compile-time mirror.
- **[Stdlib → meta](/docs/stdlib/meta)** — the 14 meta capability contexts.
- **[Stdlib → runtime](/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Architecture → execution environment](/docs/architecture/execution-environment)** — how the four pillars compose.
