---
sidebar_position: 8
title: Built-in Functions
description: Authoritative registry of Verum's compiler-provided built-in functions, primitive types, and macro-less language constructs.
---

# Built-in Functions

Verum has **no `!`-suffix macros**. Everyday operations such as `print`,
`assert`, `panic`, and `join` are called with ordinary function-call syntax,
string interpolation uses `f"..."` literals, pattern tests use the `is`
operator, and compile-time metaprogramming uses the `@` prefix (`@cfg`,
`@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Grammar reference (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## I/O

### `print`

```verum
fn print<T: Display>(value: T);
```

Formats `value` and writes it to standard output followed by a newline. Use an
`f"..."` format literal when printing multiple values or formatted fields:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` is a compiler built-in with the compile-time `IO` **Computational
Property** (so calling it inside a `pure fn` is rejected at compile time). It
does **not** require a `using [...]` runtime Context clause — user-declared
runtime Contexts (`Logger`, `Database`, `Clock`, …) remain explicit via
`using [...]` and `provide`.

### `eprint`

```verum
fn eprint<T: Display>(value: T);
```

Writes `value` to standard error. Like `print`, it carries the `IO`
Computational Property and requires no `using [...]` Context clause.

```verum
eprint(f"Error: could not open {path}");
```

For lower-level stream handles (`stdout()`, `stderr()`, `stdin()`, `read_line()`),
mount `core.io.stdio`.

### `dbg`

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Formats `value` using its `Debug` implementation, writes it to standard error
followed by a newline, and returns `value` unchanged so it can be inserted
directly into an expression. Exported from `core.base.panic` and included in
`core.prelude`.

```verum
let total = dbg(a + b) * 2;
```

---

## Assertions

Assertions check invariants at runtime and call `panic` on failure. Under
`@verify(static)` or `@verify(formal)`, the verifier also checks them statically
so a provable counterexample is caught at compile time.

### `assert`

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Panics unless `condition` is `true`.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne`

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Both assertions evaluate `left`, then `right`, once each, using the same
equality comparison as `left == right`. `assert_eq` panics when they differ;
`assert_ne` panics when they compare equal. Pass a third `Text` argument to
override the default failure message.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert`

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Identical to `assert` in debug builds, and **completely elided in release
builds** (`verum build --release`) — the condition itself is not evaluated when
debug assertions are disabled. Use for expensive invariant checks in hot paths.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

The `core.base.panic` module (re-exported in `core.prelude`) also provides
`debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`,
`assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`,
`assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`,
`catch_unwind_async`, `resume_unwind`, and `unsafe fn unreachable_unchecked`.

### `static_assert`

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Evaluates `condition` at compile time (folding literals, arithmetic,
comparisons, `offset_of(T, field)`, and type properties such as `T.size`,
`T.alignment`, and `T.stride`). Emits no runtime code on success and fails
compilation if the condition is `false` or cannot be folded at compile time.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Control flow

Control-flow built-ins return the **never type** (`!`) and carry the
`Divergent` Computational Property. The compiler treats any code following a
call as unreachable.

### `panic`

```verum
fn panic(msg: Text) -> !;
```

Terminates the current task or process with an error message (formatted via
`f"..."` when needed). In a hosted runtime with unwinding enabled, panics
propagate to the enclosing nursery or `catch_unwind` boundary; in bare-metal
configurations (`@cfg(runtime = "embedded")` or `@cfg(runtime = "no_runtime")`),
`panic` invokes the embedded panic handler or aborts.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable`

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Marks a branch that program invariants guarantee cannot execute, panicking if
reached at runtime.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented`

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

Panics with `"not implemented"` (or the supplied message). Use for protocol or
interface stubs that are intentionally left unimplemented.

### `todo`

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Panics with the default message `"not yet implemented"` (or the supplied
message). Use as an unfinished-branch placeholder during development;
`verum lint` flags remaining `todo()` calls.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Async primitives

Async combinators require an async execution context; see
[Async & Concurrency](/docs/language/async-concurrency). The grammar defines
six built-in async names (`join`, `try_join`, `join_all`, `select_any`,
`ready`, `pin`), backed by the compiler and `core.async` / `core.base.memory`.

### `join`

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// Compiler built-in supports 2+ futures; core.async also exports join3, join4, join_all (join5 lives in core.async.select).
```

`join(...)` is a compiler-handled **variadic** built-in: it accepts two or
more futures, polls them concurrently, and resolves to a tuple of their outputs
with matching arity once every future completes (distinct from the fixed-arity
`join3` and `join4` helpers re-exported by `core.async`, and `join5` in
`core.async.select`).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join`

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

Like `join`, but short-circuits on the first `Result.Err`. `core.async.select`
also provides `try_join3` and `try_join_all`.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all`

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

Runs a dynamic list of homogeneous futures concurrently and returns their
outputs in input order as a `List<T>`.

### `select_any` / `select_all`

In the grammar, `select_any` reserves the dynamic-race call name; in
`core.async`, dynamic racing over a list of futures is provided by `select_all`
(alongside `select_either` and `race` for two futures, and the built-in
`select { ... }` expression for heterogeneous branches):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` returns `{ value, index, remaining }`, where
`remaining` holds the uncompleted futures. An empty list yields
`Result.Err(SelectError.EmptyInput)`.

### `ready`

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Wraps a synchronous value in a `Future<Output = T>` that resolves immediately
on its first poll (exported from `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>`

```verum
// Prelude type in core.base.memory:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Pins a value at a stable address so self-referential futures and generators can
be polled safely. `Pin<T>` lives in `core.base.memory` (included in
`core.prelude`); construct a pinned value with `Pin.new(value)`.

---

## Primitive types and prelude

### Grammar primitive types

The grammar (`grammar/verum.ebnf`) and parser define the following built-in
types directly:

| Type | Meaning |
|---|---|
| `Int` | Default 64-bit signed integer (`Int64`). |
| `Float` | Default 64-bit IEEE 754 floating-point number (`Float64`). |
| `Bool` | Boolean (`true` / `false`). |
| `Char` | Unicode scalar value (`'a'`, `'λ'`). |
| `Text` | Owned UTF-8 semantic text type. |
| `()` | Unit type (single value `()`). |
| `!` | Never / bottom type (diverging expressions; subtype of all types). |
| `unknown` | Top type (supertype of all types; requires narrowing via `is` or `match`). |
| `Interval` | Cubical interval type with endpoints `i0` and `i1`. |
| `Prop` | Universe of proof-irrelevant propositions (`Prop : Type(1)`). |

### Fixed-width numeric types (`core.base.primitives`)

In addition to `Int` and `Float`, `core.base.primitives` (included in
`core.prelude`) provides explicit-width integer and floating-point types:

- **Signed integers**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Unsigned integers**: `UInt8` (aliased as `Byte`), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **IEEE 754 floats**: `Float32`, `Float64`

### Curated prelude (`core.prelude` in `core/mod.vr`)

Every Verum module automatically mounts `core.prelude`, which contains only
names the language itself relies on:

- **Core carriers**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`),
  `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Semantic collections & text**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Memory & cells**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`,
  `drop`
- **Core protocols & iteration**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`,
  `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`,
  `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`,
  `range_inclusive`
- **Panic & assertion helpers**: `panic`, `abort`, `exit`, `assert`,
  `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Everything else — filesystem I/O, synchronization primitives, math, networking,
time, and standard contexts — is mounted explicitly via `mount`.

---

## Time & system intrinsics

Declared in `core.intrinsics.runtime.time` (and re-exported by
`core.intrinsics`). Mount them explicitly where needed:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

These lower directly to OS clock primitives without libc dependencies on Linux
(VDSO `clock_gettime`), macOS (`libSystem` `mach_absolute_time` /
`gettimeofday`), and Windows (`kernel32` `QueryPerformanceCounter` /
`GetSystemTimeAsFileTime`).

### `monotonic_nanos`

```verum
public fn monotonic_nanos() -> UInt64;
```

Nanoseconds from an opaque, monotonically increasing clock. Use only for
elapsed-time differences — immune to wall-clock adjustments (NTP steps, DST):

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos`

```verum
public fn realtime_nanos() -> UInt64;
```

Nanoseconds since the Unix epoch (`1970-01-01T00:00:00Z` UTC). Use for
timestamps and logs; do not use for measuring intervals because the wall clock
can jump backwards.

### `realtime_secs`

```verum
public fn realtime_secs() -> Int64;
```

Whole seconds since the Unix epoch. Same caveats as `realtime_nanos`.

### `num_cpus`

```verum
public fn num_cpus() -> Int;
```

Number of logical CPUs reported by the OS. Useful when sizing worker pools.

### `sleep_ms` / `sleep_ns`

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Blocks the current OS thread for at least the requested duration. Inside
`async` functions, prefer cancellable timers from `core.async.timer`
(`sleep_ms(...).await` / `sleep(...).await`) so the executor thread is not
blocked.

---

## Format strings (`f"..."`)

Verum provides first-class format literals
`f"..."` (and raw multiline `f"""..."""`) whose `{expr}` interpolations are
parsed and type-checked directly. See
[Tagged Literals](/docs/language/tagged-literals) for the full literal syntax.

Format specifications follow a colon inside `{...}`:

```verum
f"{value:04}"                 // pad with zeros to width 4
f"{price:.2}"                 // 2 decimal places
f"{p:>10}"                    // right-align, width 10
f"{msg:^.20}"                 // center, truncate to 20
f"{bytes:#x}"                 // hex with 0x prefix
f"{value:?}"                  // debug form
```

Format spec mini-language:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Macro-less language constructs

Several constructs that are macros in other languages are native grammar forms
or `@`-prefix compile-time functions in Verum:

| Need | Verum syntax | Kind |
|---|---|---|
| Formatted string | `f"x = {x}, y = {y}"` | Format string literal |
| Pattern predicate | `value is Some(x)` | `is` comparison expression |
| Async multiplexing | `select { a = f1.await => ..., b = f2.await => ... }` | `select` expression |
| Structured concurrency | `nursery { spawn task_a(); spawn task_b(); }` | `nursery` expression |
| Array / collection literals | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Literals & constructors |
| Compile-time meta functions | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | `@`-prefix meta functions (`verum_ast::meta_fn::REGISTRY`) |
| Compile-time layout & identity properties | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Type properties |

Expression-position `@name(...)` calls are validated against
`verum_ast::meta_fn::REGISTRY` (plus the open `@builtin_*` namespace). Reserved
reflection names with `Status::Unimplemented` (such as `@type_name`,
`@type_fields`, `@type_of`, and `@size_of`) are rejected with `E0442` rather
than silently returning `nil`; use type properties (`T.name`, `T.size`,
`T.alignment`, `T.id`) instead.

---

## See also

- **[Meta Functions](/docs/reference/meta-functions)** — the `@`-prefix
  compile-time counterparts (`@const`, `@cfg`, `@stringify`, `@concat`,
  `@file`, `@line`) and the full `meta_fn::REGISTRY` status table.
- **[Async & Concurrency](/docs/language/async-concurrency)** — `select`,
  `nursery`, `spawn`, and `core.async`.
- **[Tagged Literals](/docs/language/tagged-literals)** — `f"..."` and
  tagged literals (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Grammar (EBNF)](/docs/reference/grammar-ebnf)** — full syntax specification.
