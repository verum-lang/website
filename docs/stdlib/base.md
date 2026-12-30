---
sidebar_position: 1
title: base
description: The Verum prelude — Maybe, Result, Iterator, operator protocols, panic, env, cells.
status: partial
status_detail: "Interpreter conformance suites pass across core.base submodules (with base/env and base/coercion marked complete and core types partial in INVENTORY.md); native AOT parity and residual iterator/data/display edge cases remain tracked per submodule."
---

# `core.base` — Foundational types and protocols

`core.base` supplies the foundational vocabulary, operator and capability protocols, iteration model, interior mutability cells, smart pointers, panic/assertion helpers, environment access, dynamic JSON data, serialization contracts, logging, versioning, pattern matching, retry combinators, and string-distance algorithms.

### Choosing a core primitive {#choosing-a-core-primitive}

| Need | Type / Submodule | Why |
|---|---|---|
| Optional value | `Maybe<T>` (`core.prelude`) | Explicit presence (`Some(v)`) or absence (`None`) without null pointers |
| Recoverable error | `Result<T, E>` (`core.prelude`) | Typed error propagation with `?` and `try { ... } recover` |
| Single-owner heap box or shared handle | `Heap<T>`, `Shared<T>`, `Weak<T>` (`core.prelude`) | Deterministic heap ownership or reference-counted sharing |
| Single-threaded interior mutability | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>` (`core.prelude`) | Controlled mutation or lazy one-time initialization |
| Dynamic JSON value tree | `Data`, `parse_json`, `to_json` (`core.base.data`) | Schema-free JSON parsing, construction, and path traversal |
| Retries, logging, semver, globs, fuzzy match | `core.base.{retry, log, semver, glob, string_distance}` | Ring 2 utilities mounted explicitly when needed |

## Quick start {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe, Result, Ordering, List, and assert are in core.prelude;
    // higher-ring submodules such as core.base.semver are mounted explicitly.
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### Multi-ring layout and `core.prelude`

`core.base` spans four dependency rings in `core/rings.toml`:

| Ring | Layer | `core.base` members |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde` (dependency-free serialization protocols) |
| **1** | `platform` | `base.env` (process arguments, environment variables, OS queries) |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="What core.prelude imports automatically"}
`core.prelude` (defined inline in `core/mod.vr`) is **strictly curated** under the Language Inclusion Law — it is **not** a directory glob of `core.base.*`. It automatically brings into scope only what the grammar, type checker, and `@derive(...)` require: `maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, the core `iterator` protocols/ranges/constructors (not all adapter struct names), `panic`, `memory`, `cell`, `primitives`, `coercion`, plus `Text`, `List`, `Map`, and `Set` from their Ring 0 defining modules. Submodules outside Ring 0 (`base.serde`, `base.env`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) are mounted explicitly at their use site.
:::

### `Result` and `Maybe` combinator cheat sheet {#result-maybe-cheat-sheet}

| Operation | `Maybe<T>` | `Result<T, E>` | Purpose |
|---|---|---|---|
| Transform inner value | `m.map(f)` | `r.map(f)` | Apply `f` on `Some`/`Ok`, leave `None`/`Err` untouched |
| Transform error value | — | `r.map_err(f)` | Convert error type `E` to `E2` |
| Chain fallible step | `m.and_then(f)` | `r.and_then(f)` | Flat-map returning another `Maybe`/`Result` |
| Recover with fallback | `m.or_else(f)` | `r.or_else(f)` | Compute replacement `Maybe`/`Result` on `None`/`Err` |
| Extract with default | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | Produce `T` without panicking |
| Bridge `Maybe` ↔ `Result` | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | Convert between absent value and typed error |
| Early-return propagation | `m?` | `r?` | Propagate `None` or `Err(e)` to the enclosing function |
| Scoped recovery | `match m { ... }` | `try { ... } recover \|e\| { ... }` | Handle structured errors across a block |

### Submodule index

| File | Ring | What's in it |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering` (`Less`, `Equal`, `Greater`) |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | Operator, comparison, formatting, numeric, atomic, and capability protocols (`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …) |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`, lazy adapters, ranges, and transducers (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`, raw pointer & allocation helpers |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | Inherent constants and methods on `Int`, `Float`, `Bool`, `Char`, `Byte`, and sized integer/float primitives |
| `coercion.vr` | 0 | Unifier coercion marker protocols (`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`) |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | Process arguments, environment variables (`var`, `set_var`, `VarError`), exit status, platform queries, and standard locations |
| `data.vr` | 2 | `Data` dynamic JSON-like value tree, `DataBuilder`, `DataError`, `parse_json`, `to_json` |
| `log.vr` | 2 | `LogLevel`, `Logger` context protocol, `LogRecord`, `LogRecordBuilder`, `NullLogger`, `trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | Semantic Versioning 2.0.0 `SemVer` parser and precedence comparator |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`, prerelease-aware range matching |
| `glob.vr` | 2 | Shell-style glob pattern matching (`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`) |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | Corecursive productivity & bisimulation analysis (`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`) |
| *(identifiers)* | 2 | Unique identifier generators (`Uuid`, `Ulid`, `NanoId`, `Snowflake`) live in [`core.id`](/docs/stdlib/id). |

## Module status

Each `core.base.*` module carries an explicit conformance status showing what
is verified versus what remains partial. The
status is the truth-table over the module's public-API surface as
exercised by `core-tests/base/<module>/` under both `verum test
--interp` (Tier 0 VBC interpreter) and `verum test --aot` (Tier 1 LLVM
AOT). The same source file MUST pass both — interpreter/AOT divergence
is itself a test failure (see [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)
for the discovery contract).

| Status | Meaning |
|---|---|
| **complete** | Everything **stable** requires, plus the coverage bar the conformance inventory sets for its top mark: algebraic laws pinned by property tests, cross-stdlib integration verified, and the module's audit findings landed or routed. A **stable** module graduates to **complete** when those land — the two are not synonyms. |
| **stable** | Every public method is conformance-tested under `--interp` and `--aot`. Algebraic laws are pinned by exhaustive or large-domain property tests. Cross-stdlib integration is verified. Safe to depend on in production. |
| **partial** | Subset of the public API is conformance-tested and stable. The rest is exercised in `regression_test.vr` via `@ignore`d tests pinning the specific defects that block coverage. The non-ignored API surface is safe; everything else is documented per-module under "Open defects". |
| **regression-only** | Module is gated by upstream stdlib / language-level defects (function-id remap, archive-driven default-method dispatch, CBGR generation tracking on returned `&Text`, …). Public-API tests do not pass — only `@ignore`d regressions exist to lock the bug shapes. Avoid in production until promoted. |
| **undocumented** | Documentation in this reference is authoritative, but the module has not been routed through the `core-tests/` conformance suite. The page is a best-effort snapshot of the source; it may drift from runtime behaviour. |
| **unverified** | The conformance suite has not been run against this module, so nothing on this row is a measurement. Distinct from **undocumented**: the module IS routed into `core-tests/`, but no result has been recorded since the liveness check that began demanding one. |

| Module | Status | Conformance suite |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — unit, property, and integration suites pass under `--interp`. `Maybe<T>` implements `Deref`, and a bare `None` resolves against the expected type rather than against whichever parent was registered first. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — unit, property, integration, try-block, and try-protocol suites pass under `--interp`. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — the dispatcher inlines `Int.cmp`, `Float.cmp` (NaN compares Equal), `Bool.cmp` (false &lt; true) and `Text.cmp`. Comparisons through a reference — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — go through the same path as comparisons on values. `f"{x}"` routes through a user-defined `implement Display for T` when one exists. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — unit, property, integration, and regression suites pass under `--interp`, covering the `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop` surface. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — unit, property, integration, and protocol-agnostic suites pass under `--interp`, covering `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into`, and `Add` through `Shr`. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — basic, property, integration, protocol-agnostic, and regression suites pass under `--interp`; the unit suite retains a documented tail of deferred cases. **Transducers work end to end:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect`, and `.compose2` drive through `.transduce(…)`, and `.take`, `.drop`, `.drop_while`, and `.dedupe` drive through `.transduce_stateful(…)`. `Range.reduce_with` works directly; **limitation:** `reduce_with` on cross-module `Iterator` receivers (`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`) requires an intermediate adapter (such as `.map`, `.take`, `.rev`, or `.filter`). |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell`, and `LazyCell` pass under `--interp`. Dereferencing a `RefCell` guard (`*rc.borrow()`) and a `LazyCell` (`*cell`) yields the inner value directly; calling methods on the inner value through a `Ref` / `RefMut` guard requires an explicit `*` dereference. |
| `memory.vr`          | **partial** | The interpreter and native backend exercise `Heap<T>` construction, payload borrows and mutation, raw ownership transfers, and destruction. [Heap lifecycle tests](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Memory conformance suite](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — unit, property, integration, and regression suites pass under `--interp`, covering `panic`, `abort`, `exit`, `unreachable`, `todo`, the `assert*` family, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult`, and `PanicHook`. |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — unit, property, integration, and regression suites pass under `--interp`, covering process arguments (`args`, `arg`, `args_count`), environment variables (`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), exit status helpers, and standard directory accessors (`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`). |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — unit, property, integration, and regression suites pass under `--interp`, covering the seven-variant `Data` ADT (`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json`, and path traversal. Chained `.new().set(...).build()` return-value method resolution remains partial; bind the built `Data` value to a typed local when needed. |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — unit, property, integration, and regression suites pass under `--interp`, covering `SerdeError` factories, `SerdeResult<T>`, and the `Serialize` / `Deserialize` / `Serializer` / `Deserializer` protocols. Wire-format round-trips are exercised under `core-tests/encoding/`. |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, equality, and formatting pass; variant-payload formatting and `Display`/`Debug` formatter dispatch via `f"{...}"` remain partial. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — unit, property, integration, and regression suites pass under `--interp`, covering `LogLevel` (`Trace`..`Error`), `level_*()` constructors, `LogRecord`, `LogRecordBuilder`, and `NullLogger`. Accessing fields directly on a chained `LogRecordBuilder.new()...build()` return value remains partial; bind the built record to a typed local first. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — unit, property, integration, and regression suites pass under `--interp`, covering `CorecursiveCall`, `ProductivityResult`, `Observation`, and `ObservationTrace`. Accessing a nested field directly through `t.steps[i].payload` requires binding `t.steps[i]` to a typed local first. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, the `wrapping_*` and `saturating_*` families, and numeric constants (`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`) pass. A method called on a cast receiver, `(n as Byte).count_ones()`, preserves the cast type's semantics. **Limitations:** endian conversion AOT parity remains subject to [byte conversion limitations](/docs/stdlib/intrinsics#byte-conversion-limitations); width propagation through `saturating_add` on sized integers and folding of `let`-bound casts remain partial. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — unit, property, integration, and regression suites pass under `--interp`, covering `compile`, `compile_with`, and `GlobPattern.matches_path` across `*`, `**`, `?`, character classes (`[abc]`, `[a-z]`, `[!abc]`), escapes, and case-sensitivity modes. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — unit, property, and integration suites pass under `--interp`, covering `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike`, and `BytewiseFfi` marker protocols and the numeric/wrapper coercion lattice. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — unit, property, integration, prelude, and regression suites pass under `--interp`, covering prelude re-exports (`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), type aliases (`Byte`, `Bytes`, `TextResult`), version constants, and `Eq`/`Ord`/`Clone` accessibility. Known limitations: inclusive `(1..=10).sum()` and `take(&mut x)` reset semantics remain partial. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — unit, property, integration, and regression suites pass under `--interp`, covering full and bounded Levenshtein distance, Jaro and Jaro-Winkler similarity, and `closest_text` / `closest_n`. Accessing tuple components directly through `List<(Text, Int)>[i].0` requires destructuring through a typed local first. |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [Version precedence](#semver-semantic-versioning-2-0-0) and read-only access to version components. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — [Version requirements](#version-requirements) for publication and extended expressions. `SemVerConstraint.Comparator` records which components were omitted. |
| `retry.vr`           | **partial** | [Retry conformance tests](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). The retry helpers return the first success or the error from the attempt that stopped the operation. Error types can be used without a `Clone` implementation. |

The status table reflects runtime conformance coverage, while each module's source metadata (`lifecycle: Lifecycle.Definition`) records its declaration lifecycle in the standard library. Consult the table above for current backend coverage.

## Retry with backoff (`core.base.retry`) {#retry-behavior}

Ring 2 (`data`). Mount explicitly with `mount core.base.retry.{...};`.

### `RetryBackoff`

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // 0-indexed attempt
}
```

| Variant | Delay formula (milliseconds) |
|---|---|
| `None` / `Immediate` | `0` (no wait between attempts) |
| `Linear { delay_ms }` | Constant `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | `2.0^attempt` exponential backoff with `0.5` jitter factor, capped at `max_ms` |

### `RetryOptions<E>` and combinators

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

The `max_attempts` argument includes the first call and must be at least one (asserted at entry).
`retry_with_strategy` calls `should_retry` with a reference to the current
error when another attempt is available. A false result returns that error
immediately without sleeping. A true result sleeps for `delay_for_attempt(attempt)`
milliseconds (starting at attempt index `0`) and calls the operation again.
On the final failed attempt, the helper returns that attempt’s error directly;
`E` does not need to implement `Clone`.

Native compilation of a retry operation can fail when the compiler loses
the callback’s calling convention during specialization.

## Observation traces

`ObservationTrace.prefix(n)` returns an owned trace containing up to the
first `n` observations. Each selected observation has its own label and
payload text. The source trace can be read again or leave scope while the
prefix remains in use. A prefix of length zero contains no observations.

## Method-dispatch surface

The interpreter's method-dispatch flow combines several mechanisms — each
contributes a class of behaviours that user code relies on. Knowing
which mechanism fires for a given call site helps narrow runtime
"method not found" diagnostics.

| Layer | What it dispatches | Example |
|---|---|---|
| **Declared numeric body** | An exactly resolved numeric method with a source body keeps its declaration's contract before primitive width dispatch. | `USize` and `UInt64` can declare different return types for the same method name. |
| **Tier-0 inline** | Built-in primitive methods (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...) handled by the interpreter when no selected numeric source body takes precedence. | `42.cmp(&43) == Less` |
| **Receiver-type qualified lookup** | `<TypeName>.<method>` against the function table; uses the receiver heap-header's TypeId to recover the type name. | `MyError.message(&err)` |
| **Built-in TypeId → canonical-name fallback** | When the receiver carries a hardcoded built-in TypeId (Range/List/Map/Set/Maybe/Result/...) but no `TypeDescriptor` exists in `self.types`, the dispatcher maps the TypeId to the canonical name (`Range` for `TypeId(517)` etc.) and retries the lookup. | `range.collect()` where `range` has the range `TypeId` |
| **Receiver-type override (qualified mismatch)** | When codegen emits `T.method` but the runtime receiver is actually a different type (alias/inference drift), the dispatcher retries with `<actual>.<bare>`. | `r.is_err()` codegen'd as `Text.is_err` on a `Result` receiver |
| **Protocol-default-method fallback** | Walks the receiver's `TypeDescriptor.protocols`; for each impl, tries the protocol's default body (`<ProtocolName>.<method>`). | `err.message()` on a user `MyError` that `implement ErrorProtocol` without overriding `message` |
| **Deref-protocol auto-deref** | When method dispatch fails on a heap receiver, walks the Deref chain (bounded depth 4) calling `deref()` to unwrap inner values, then retries dispatch by qualified name. | `refmut.push(item)` on `RefMut<List<T>>` |
| **Target-type-aware `.into()` rewrite** | At codegen time, `let x: T = expr.into()` rewrites to `T.from(expr)` when `T.from` exists in the function table. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Unique bare-suffix match** | Last resort when bare-name method is unique across the function table (single function ending in `.<name>`); skipped on ambiguity. | unqualified `it.next()` resolving to a unique `*.next` |

A numeric type's storage width does not choose its method declaration.
For example, `USize.to_be_bytes` declares `List<Byte>`, while
`UInt64.to_be_bytes` declares `[Byte; 8]`. A forward declaration without a
source body preserves the existing builtin fallback. These declaration
rules preserve each selected call's return contract. Source and decoded-bytecode
LLVM/JIT controls cover both growable lists and packed fixed arrays; ordinary
AOT support remains subject to the
[byte conversion limitations](/docs/stdlib/intrinsics#byte-conversion-limitations).

The table summarizes the dispatch mechanisms; their order also depends on
the receiver and the call selected by the compiler. Protocol defaults and
Deref forwarding handle unresolved calls. A "method not found" diagnostic
can indicate that a required module was not loaded, a protocol implementation
is missing, or the call's name disagrees with the archived declaration.

---

## `Maybe<T>` — optional value

```verum
type Maybe<T> is None | Some(T);
```

The Verum equivalent of `Option`. Used wherever a value may be absent.

### Constructing

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // or "42".try_to_int()
```

### Inspecting

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // requires T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Unwrapping

```verum
m.unwrap()                 // panics if None
m.expect("must exist")     // panics with message
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // requires T: Default
```

If a `Maybe<&T>` contains a reference, `expect` returns that reference.
Its lifetime comes from the stored value; `expect` marks its message parameter
`@noescape msg: &Text`, so a local `Text` error message can go out of scope
before the caller uses the returned reference.

### Transforming

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | monadic bind (`flat_map` is provided as an alias) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Either absent layer yields `None`. |

### Combining

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // exclusive: Some/None or None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Result interop

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Mutating

```verum
m.take()                       // -> Maybe<T>, leaves *self = None
m.replace(value)               // -> Maybe<T>, sets *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

A stored reference keeps its original referent across `take()`. If you put an affine resource back into the slot, dropping the `Maybe` runs the destructor of that resource once.

### Iteration

```verum
for x in m.iter() { ... }       // 0 or 1 element
for x in m.iter_mut() { ... }
```

### Module-level helpers

`collect_maybe` consumes a `ConsumingIterator<Item = Maybe<T>>`. It returns
`None` at the first absent item. An empty cursor yields `Some` with an empty
list. `flatten_maybe_iter` consumes the same kind of cursor to exhaustion,
skips absent items and preserves the order of present values. Pass
`items.into_iter()` to transfer a list to either helper.

`flatten_maybe(&items)` borrows a `List<Maybe<T>>` and clones each present
element into the output list. It requires `T: Clone`.

### `?` operator

Outside a local `try`, `?` propagates `None` from the nearest
`Maybe`-returning function or closure:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // returns None early
    Maybe.Some(text.slice(0, space))
}
```

### Pitfall — accidental swallowing

`m.unwrap_or(default)` discards the information that the value was
absent. When the absence might indicate a bug, prefer `expect` (with
a precise message) so the panic carries diagnostic value.

---

## `Result<T, E>` — fallible value

```verum
type Result<T, E> is Ok(T) | Err(E);
```

The canonical error type. By convention `E` is a dedicated error
sum type (`type ParseError is …`) or, for quick code, `Text`.

### Constructing

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Inspecting

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### Conversion

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Unwrapping

| | |
|---|---|
| `r.unwrap()` | E: Debug; panics on Err |
| `r.unwrap_err()` | T: Debug; panics on Ok |
| `r.expect("must succeed")` | `@noescape msg: &Text`; does not tie returned borrows to `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text`; does not tie returned borrows to `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Transforming

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap on Ok (alias: r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap on Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Both layers of a nested `Result` must use the same error type to call `flatten()`. An error from either layer passes through unchanged.

### Borrowing & inspection

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // pass-through with side effect on Ok
r.inspect_err(|e| log(e))  // pass-through with side effect on Err
```

### Iteration

```verum
for v in r.iter() { ... }       // 0 elements on Err, 1 on Ok
for v in r.iter_mut() { ... }
```

### `Error` (lightweight catch-all)

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Implements `Debug + Display + Describable + Eq + Clone`. Useful before
introducing a typed error hierarchy. Replace with a dedicated
error sum type (`type MyError is | NotFound | Timeout(Duration)`) once
the failure modes stabilise.

### `?` operator

In a function or closure returning `Result<_, E>`, `?` unwraps an `Ok`
or, outside a local `try`, returns an error early. An operand with error
type `F` requires `E: From<F>` when conversion is needed; the returned
error is `E.from(error)`. Record-field and other expression type hints
do not change the enclosing callable's return type.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Pitfall — `unwrap` in libraries

`unwrap` is fine in tests and prototypes. In library code, prefer
`?` and let the caller decide. `expect("invariant: …")` is acceptable
when you can articulate why panic is the only sane response.

---

## `Ordering`

```verum
type Ordering is Less | Equal | Greater;
```

The result of `cmp`. Total ordering primitives.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // lexicographic chain
o.then_with(|| compute())   // lazy chain
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // parse from -1/0/1
```

Lexicographic comparison idiom:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` and `Try`

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

The protocol behind `?`. You rarely write it directly, but it powers
custom early-return types:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` separates a successful output from a failure residual.
For early return, the nearest enclosing function or closure's return
type must provide the matching `FromResidual` conversion. Implementing
`Try` for an operand alone does not provide that conversion.

The standard library declares these failure conversions in
[`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr)
and [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr):

| Operand | Callable return type | Propagated failure | Required bound |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; the error is discarded | — |

A `try` in the same callable provides a local recovery boundary. Nested
closures keep their own return type and handlers; they do not inherit
the enclosing callable's recovery scope. See
[nested callables and recovery](/docs/language/error-handling#nested-callables-and-recovery).

`Never` (alias `!`) is the bottom type; it can be coerced to any
type. Returned by `panic`, `exit`, infinite loops, etc.

---

## Operator protocols

Implementing these makes your type work with the corresponding
syntax. From `protocols.vr`:

| Protocol | Syntax | Methods |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (marker) | extends `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (sortable) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | hashing | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | implicit copy | extends `Clone`; marker only |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | scope exit | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | arithmetic | analogous |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | bitwise | analogous |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | in-place compound assignment |
| `Length` | `len(x)`, `is_empty(x)` | container length protocol + UFCS helpers |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | auto-deref | `deref(&self) -> &Self.Target` |
| `DerefMut` | mutable auto-deref | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | fallible variants | with `Error` associated type |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | hash-key borrowing | `borrow(&self) -> &B` |

An assignment such as `target = source.clone()` checks whether the previous value may be discarded. To keep ownership of that value, call `core.base.memory.replace(&mut target, replacement)` and use the result; direct `@intrinsic("replace", slot, replacement)` calls enforce the same checked slot-write provenance, exclusive mutable slot, replacement typing, call-loan, affine consumption, and old-payload origin checks. For an existing `Text` buffer, `target.clone_from(&source)` reuses its allocation when the capacity is sufficient.

Cloning a `TypeId` preserves the complete 64-bit identifier.
It also satisfies the element `Clone` bound of `List<TypeId>`.
Tuples of arity 2, 3, and 4 — `(A, B)`, `(A, B, C)`, and `(A, B, C, D)` —
implement `PartialEq`, `Eq`, and `Clone` whenever all component types do.

### Numeric protocols

| Protocol | Parents | Meaning |
|---|---|---|
| `Zero` | — | Additive identity: `zero()` and `is_zero()` |
| `One` | — | Multiplicative identity: `one()` and `is_one()` |
| `Numeric` | `Copy + Sized` | Primitive integer and floating-point arithmetic |
| `SignedNumeric` | `Numeric` | Signed arithmetic |
| `Integer` | `Numeric` | Integer arithmetic, including 128-bit integers |
| `SignedInteger` | `Integer` | Signed integer arithmetic |
| `Atomic` | `Copy + Sized` | Representations admitted by atomic operations |

`Integer` does not imply `Atomic`. Generic atomic arithmetic and bitwise
operations require both bounds, `T: Atomic + Integer`. Target support remains
separate: use `target_has_atomic<T>()` for the selected execution target.

### Capability protocols

| Protocol | Meaning |
|---|---|
| `Sized` | Explicit fixed-layout capability |
| `Send` | Safe to move across threads |
| `Sync` | Safe to share `&Self` across threads |
| `Unpin` | Not structurally pinned |
| `Any` | Runtime type identity through `type_id(&self) -> TypeId` |

`Send` and `Sync` are auto-derived; opt out with `!Send` / `!Sync` in
generic bounds (`fn f<T: Send + !Sync>(x: T)`).

`Sized` implementations are declared alongside the primitive types. A record
does not acquire this protocol merely because its fields have known sizes.

### Error protocols

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Implementations the stdlib provides

| Protocol | For |
|---|---|
| `Numeric` | every primitive integer + every `Float*` |
| `Integer` | every primitive integer |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | 8-, 16-, 32- and 64-bit primitive integers, their aliases, and `Bool`; excludes 128-bit integers |
| `Hasher` | `DefaultHasher` (FxHash-based, `wrapping_mul` core) |

A custom `Hasher` implements `write_byte` to update its state and `finish` to
read the hash. The default `write` processes a byte slice in order. The
default `write_int` feeds all eight bytes in little-endian order. A bulk
implementation can specialize `write` while preserving the result of
successive `write_byte` calls.

### The Display + Debug + Eq triple — error-type contract

Every public stdlib type whose name ends in `Error` (and every
state-machine / status / outcome type whose values cross module
boundaries) implements **all three** of `Display`, `Debug`, and `Eq`.
The contract is enforced across ~280 stdlib error types covering
async, base, collections, compress, database/{common,sqlite,mysql,
postgres}, encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta,
net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket},
runtime, security, sys/{common,linux,darwin,windows,signal},
text, time.

Why all three:

  * **`Display`** — user-facing message routed through `print(...)`,
    `panic(...)`, error-renderer, log lines, network-protocol error
    bodies.  Lowercase / sentence-case message; no internal symbol
    names.  e.g. `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — structured-log payload routed through `core.base.log.{trace,debug,info,warn,error}`,
    `f"{:?}"`, snapshot serialisers, gdb-friendly dumps.
    Symbol-form repr that round-trips back to the literal source
    constructor.  e.g. `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — pattern-test discipline: `assert_eq(err, ExpectedKind)`
    in tests, `if err == NetworkError.Timeout { … }` in retry logic,
    `Set<MyError>` in dedup workflows.

Recipe by error-type shape (the four canonical patterns):

```verum
// Pattern 1 — All-unit variants.  Tag-int helper avoids the
// path-type confusion that bites pair-form match on single-variant
// types.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Pattern 2 — Mixed unit + payload variants.  Direct match-pair
// with field renaming on payload arms; cross-variant fall-through.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Pattern 3 — Single-variant unit type.  Trivial Eq; deliberately
// avoids `(SoleVariant, SoleVariant) => true` form that the type
// checker reads as a path-type lookup for the bare variant name.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Pattern 4 — Record-form error with multiple fields.  Compare
// every field; structural equality.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

When **not** to add `Eq`:

  * The error wraps a protocol object (`Heap<dyn Error>`,
    `List<Heap<dyn Error>>`).  The `Error` protocol is intentionally
    not `Eq`-extending — comparing two protocol objects via `.message()`
    text would be an oracle leak masquerading as structural equality.
    Defer Eq with an inline rationale comment.

  * The error carries a payload of type `Span` (or any other type
    whose Eq impl is unstable / position-dependent) and structural
    span-comparison would surface false negatives across re-parses.
    Compare the meaningful fields only and document the elision.

---

## `Iterator` and adapters

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... 60+ default methods
}
```

### Consuming methods (terminal)

The default `collect<C>()` consumes the cursor and calls the selected `C.from_iter` implementation. A deque preserves the order in which the cursor yields its items. For example, collecting 12, 40 and 21 into `Deque<Int>` yields those values in that order. A collection of references can outlive its cursor when the original referents remain alive. A factory that keeps an item cannot return a reference to a field of the consumed cursor. A factory that ignores the cursor can return its own empty collection.

`last()` consumes its cursor. An empty cursor returns `Maybe.None`. For a list such as `[8, 13]`, `list.iter().last()` returns a reference to the final element, 13. The list must remain alive while that reference is in use. A custom cursor can likewise return a reference it received from its caller. A reference into storage owned by the consumed cursor cannot outlive the call. A generic function can forward this operation across a module boundary. The caller must keep the storage that supplied the final element alive.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

The default `fold(initial, step)` returns `initial` for an empty cursor. For each item, it calls `step` with the current accumulator and the item, then carries the returned value into the next call. A fold can therefore return a reference from the initial accumulator, an item, or the callback’s captured values. The storage supplying that reference must remain alive while the result is in use.

For a cursor of type `OneItem` that yields a reference supplied by its caller, this fold selects the final item.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

The default `reduce(step)` calls `next()` once. If the cursor is empty, the result is `Maybe.None`. Otherwise it passes the first item and `step` to the cursor’s `fold` and returns `Maybe.Some` of the result. A cursor that implements its own `fold` controls how the remaining items are combined.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

The default `try_fold(initial, step)` returns `Result.Ok(initial)` for an empty cursor. A successful step supplies the next accumulator. On the first `Result.Err`, the method returns that error immediately, without requesting another item. An error may carry a reference from an item when its referent outlives the returned result.

The default `partition(predicate)` creates two accumulators with `Default.default()`. The first accumulator receives the items that satisfy the predicate. The second receives the remaining items. Each accepted item is added with `extend_one`.

The default `unzip()` starts two accumulators with `Default.default()`. For each pair it calls `extend_one` on the left accumulator with the first value and on the right accumulator with the second. Both accumulators receive their items in cursor order.

The free function `unzip(cursor)` returns two lists. It polls the cursor directly and moves each component into its list in input order. A call to `cursor.unzip()` uses the implementation selected for that cursor. For an owning list cursor over pairs such as `(Int, &Int)`, the first list contains the integers and the second contains the original references. Their referents must remain alive while those references are used.

The default `try_collect()` calls `extend_one` for each `Result.Ok` item and returns the accumulator in `Result.Ok` when the cursor is exhausted. Collection stops at the first error. Its value is returned in `Result.Err`.

The default `sum()` starts with `Self.Item.zero()` and adds each item in order. The default `product()` starts with `Self.Item.one()` and multiplies each item in order. An empty cursor returns the corresponding identity. Both methods call `next()` directly, including on cursors that override `fold`.

The defaults `sum_by(map)` and `product_by(map)` call `map` once with a shared reference to each item, in cursor order. They start with the result type’s additive or multiplicative identity. For a cursor yielding 4, 3, 2, 1, the mapper below gives a sum of 14 and a product of 120. An empty integer cursor gives 0 and 1, respectively.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

A mapper can forward a reference already stored in the item when its referent outlives the result. A reference to a temporary item’s own field cannot escape the call. A custom accumulator record carrying a shared reference can raise a typed destruction error in the interpreter during `sum_by`.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> any C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (short-circuits on false)
.any(|x| pred(x))        // -> Bool (short-circuits on true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

The predicate passed to `try_find` borrows each item once, in input order. A true result returns `Result.Ok(Maybe.Some(item))`. When the cursor is exhausted, the result is `Result.Ok(Maybe.None)`. The first error stops the search. An error can carry a reference already stored in the item while its target remains alive. The compiler rejects an error that borrows an inline field of the temporary item, even if the caller reads the error immediately.

The single-result extrema methods return the first item with the winning value or key. An empty cursor returns `Maybe.None`. A singleton returns its item without calling the comparator or key function. With each later item, `min_by` and `max_by` pass the candidate first and the current winner second. The keyed methods compute the key of each of those two items for the comparison.

For example, consider five records with keys 2, 1, 4, 1, 4, in that order. With those keys as the ordinary ordering, `min()` returns the second record and `max()` returns the third. A comparator that orders keys from largest to smallest reverses those results. The comparator runs four times over these five records.

A cursor may yield a record containing a reference to external data. An extrema method can return that record when the referent outlives the result. The type checker rejects returning an item that borrows a field of the consumed cursor itself.

`List<Int>.iter()` yields `&Int`, so a key function for this cursor receives `&&Int`. Dereference twice to compare the integers. On the list below, `low` is 1 and `high` is 3.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

A comparator for the same cursor takes two `&&Int` arguments. For example, `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` compares the underlying integers and returns a reference into `l`. The list must outlive that reference.

On a double-ended iterator, `items.rev().fold(initial, combine)` calls `items.rfold(initial, combine)`. In the other direction, `items.rev().rfold(initial, combine)` calls `items.fold(initial, combine)`. The reverse iterator passes the initial value and callback to the selected method. For an iterator over the digits 1, 2, 3 with the default folds, folding the reverse iterator with an initial value of 0 and the callback `|acc, digit| acc * 10 + digit` produces 321.

The default `is_sorted()`, `is_sorted_by(compare)`, and `is_sorted_by_key(key)` stop at the first out-of-order pair. An empty iterator is sorted. The comparator receives the earlier item first. The key function runs on both items of each adjacent pair, so for the input `1, 3, 2` it sees `1, 3, 3, 2`. The default `is_partitioned(predicate)` stops at the first matching item that follows a nonmatching item.

The default `min_max_by_key(f)` compares cached keys through their `Ord.cmp` method. Equal keys keep the first item in input order. For a nonempty cursor it calls `f` twice on the first item and once on each later item. An empty cursor makes no calls to `f`. Any reference in a cached key must remain valid while the cursor advances. For a record with fields `score: &Int` and `serial: Int`, a key containing `reading.score` keeps the original reference. The search rejects a key containing `&reading.serial` because it may retain that key after the item is dropped.

The default `min_max()` finds both extrema in one traversal. For the integers 7, 2, 6, 9, 1, 4, it returns `Maybe.Some((1, 9))`. A cursor containing only 7 returns `Maybe.Some((7, 7))`, and an empty cursor returns `Maybe.None`.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Adapter methods (lazy — return new iterators)

Constructing a cycle calls the cursor's `clone()` and stores the original cursor alongside the copy. A cursor can copy a reference to external data. If its clone takes the address of an inline field of the original cursor, the compiler rejects construction. The generic restart step fails strict type checking when it replaces the active cursor.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — outer items implement IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — yields (Int, Item)
.peekable()                   // PeekableIter — adds .peek()
.dedup()                      // DedupIter — removes consecutive equals
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — pass-through with side effect
.fuse()                       // FuseIter — None stays None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — non-overlapping groups of up to n
.windows(n)                   // WindowsIter — sliding window
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — yields (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — stops on None
.by_ref()                     // ByRef — iterate without consuming
```

`take_while` drops the first item that fails its predicate and ends there. It also ends if its source returns `Maybe.None`. `skip_while` yields the first item that fails its predicate and each item that follows. A temporary end while skipping leaves the predicate active.

`successors(first, f)` yields the elements starting at `first`. At each step, it calls `f` once with a shared reference to the current element, saves the successor and yields the current element by value. An empty seed produces no elements. Later polls of an exhausted cursor do not call the callback. Dropping a partly consumed cursor drops its pending element. A successor can carry a reference already stored in its predecessor while the target is alive.

`dedup()` yields the first item of each run of consecutive equals. It saves a clone for comparison and drops each skipped item. Once an item has been yielded, the lower size bound is zero because every remaining item could equal the saved one.

`pairwise()` polls its source once at construction. Each pair contains the saved previous item and the next item from the source. The cursor saves a clone of that next item for the following pair. Empty and single-item sources produce no pairs.

`map_while(f)` ends on the first empty result from the source or the callback. Later polls stay empty and never call the source or the callback again.

When `chain` reaches the end of its first cursor while moving forward, it drops that cursor and continues with the second. From the back it polls the second cursor first. `fuse` drops its inner cursor on the first empty poll from either end. Later polls stay empty.

`peekable().peek()` borrows the next item and `peek_mut()` lets the caller change it. Repeated peeks reuse the same item. The next call to `next()` takes the cached item with its current value. An empty poll is cached too. After `next()` delivers that empty result, a later poll resumes the underlying cursor. Dropping the adapter drops any item still in its cache.

`chunks(n)` moves consecutive items into lists of up to `n` elements. It yields the final partial group once. After the source first returns `Maybe.None`, the cursor stays exhausted. The size must be positive.

Use `windows(n)` to read overlapping groups of `n` items from a cursor whose item type implements `Clone`. Each full window clones its elements into a new list. After the first window, each new source item advances the window by one position. A source shorter than the window yields `Maybe.None`.

`zip_longest(other)` polls the two cursors independently. Once a side ends, its place in each later pair is `Maybe.None`. The zipped cursor ends when both sides have finished.

`step_by(n)` yields the first item and drops the items it skips between yields. `inspect(f)` lends each yielded item to the callback once, in the order the caller reads it. The caller receives the same item after the callback returns.

`cloned()` calls the item’s `Clone.clone` once for each reference yielded from either end. An empty poll skips cloning. `cycle()` saves a clone of its starting cursor. When the current cursor ends, it drops that cursor and polls a fresh clone once. If that poll is empty, the call returns `Maybe.None`.

`enumerate().next_back()` reads the inner cursor’s exact length before polling its back, including on an empty cursor. Backward reads keep the same zero-based indices as forward reads.

`scan(state, f)` calls `f` when the inner cursor yields an item. The callback can change the stored state and return `Maybe.None`. A later poll continues from the updated state.

`filter(predicate)` tests items until it finds one to yield. The predicate receives a shared reference to each item it visits. On a double-ended cursor, `next_back()` tests the items in reverse order.

When the inner cursor is double-ended and has an exact size, `take(n).next_back()` yields the last remaining item in the first `n` items. It drops any items beyond that prefix before returning. If `skip(n)` encounters `Maybe.None` while skipping, that poll counts toward `n`. A later call continues with the remaining skip count.

`flat_map(f)` reads each cursor returned by `f` in order. The callback runs once per outer item reached. It reads the next outer item after the current inner cursor first returns `Maybe.None`. When the outer cursor is fused, the resulting cursor is fused as well.

`flatten()` calls `into_iter()` on each outer item and yields the inner items in order. The first `Maybe.None` from an inner cursor ends that cursor. A fused outer cursor makes the flattened cursor fused even when its inner cursors can resume after `Maybe.None`.

The cursor returned by `intersperse(separator)` clones its stored separator once between each pair of successive items. `intersperse_with(make_separator)` calls the supplied factory at the same positions. Empty and single-item inputs use no separator. Both adapters read the next item before yielding a separator and keep that item for the following call.

`interleave` reads from the first cursor, then the second, alternating while both yield items. When one cursor is exhausted, the other supplies the remaining items. Two fused cursors with the same item type produce a fused cursor. For example, interleaving `1, 2, 3` with `7` yields `1, 7, 2, 3`.

### Idiomatic chains

```verum
// sum of squares of odd numbers in 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// first prime > 1000
let p = count_from(1001).find(|n| is_prime(n));

// dedupe a sorted list and join with commas
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// produce a Map<Int, List<Text>> grouped by length
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Transducers (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`)

Transducers compose sequence transformations independently of the underlying source or accumulator, executing in a single pass with rank-2 polymorphic step functions (`fn<R>(...)`). All four types — plus the `Continue` and `Reduced` constructors — are re-exported from `core.base`.

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// Methods: unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* rank-2 polymorphic step transformation */ };
public type StatefulTransducer<A, B, S> is { /* initial state + stateful rank-2 transform */ };
```

#### Stateless and stateful transducer factories (`Transducer` module)

| Factory | Result type | Behavior |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | Wraps a custom rank-2 step transformation. |
| `Transducer.identity()` | `Transducer<A, A>` | Passes all elements unchanged. |
| `Transducer.map(f)` | `Transducer<A, B>` | Applies `f: fn(A) -> B` to each element. |
| `Transducer.filter(pred)` | `Transducer<A, A>` | Keeps elements where `pred(&item)` is `true`. |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | Maps with `f: fn(A) -> Maybe<B>` and drops `Maybe.None`. |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | Passes elements while `pred(&item)` holds, then signals `ReduceResult.Reduced`. |
| `Transducer.inspect(f)` | `Transducer<A, A>` | Invokes `f(&item)` without altering the stream. |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | Composes `first: Transducer<A, B>` then `second: Transducer<B, C>`. |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | Folds a `List<Transducer<A, A>>` left-to-right. |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | Yields at most `n` elements then stops early. |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | Skips the first `n` elements. |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | Skips leading elements matching `pred`. |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | Drops consecutive duplicates (`A: Eq + Clone`). |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | Pairs each element with its zero-based index. |

Custom stateful transducers can be built with `StatefulTransducer.new(initial, transform)` and unpacked with `into_parts()`. Drive transducers through `Iterator`:

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R` (short-circuits on `ReduceResult.Reduced`; note that cross-module `Iterator` receivers currently need an intermediate adapter before calling `reduce_with`)

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### Pitfall — re-using a consumed iterator

Iterators are single-use unless they implement `Clone`. Use `.by_ref()`
when you want to consume only part of an iterator and keep iterating
later.

### Iterator constructors and reverse adapter

`core.base` re-exports standalone iterator constructors and types from
`core.base.iterator`: `range`, `range_inclusive`, `empty`, `once`,
`once_with` (`OnceWith`), `repeat`, `repeat_n`, `repeat_with`
(`RepeatWith`), `count_from`, `from_fn`, `unfold`, `successors`, and
the double-ended reverse adapter `Rev`.

---

## Cells (interior mutability)

### `Cell<T>` — copy-based, `!Sync`

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // requires T: Clone
c.replace(100);      // returns old value
c.take();            // returns value, leaves Default (T: Default)
c.update(|v| v + 1); // apply function in-place
```

### `RefCell<T>` — runtime-borrow-checked, `!Sync`

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // panics if any borrow active
    w.push(1);
}
{
    let r = rc.borrow();           // panics if mutable borrow active
    print(f"{r.len()}");
}

// Non-panicking variants:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — write-once

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — lazy computation

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // computes on first call, caches
```

### Protocol implementations

| Type | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (interior mutability) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (interior mutability) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | yes | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` and `RefCell` deliberately **omit `Hash`** — interior
mutability would let the contained value (and thus the hash) change
between insertions and lookups in a `Map<Cell<T>, V>`, breaking the
map invariant. `OnceCell<T>` is write-once: once `set()`
succeeds, both `Eq` and `Hash` see the same value forever, so the
Hash–Eq invariant holds and `Map<OnceCell<T>, V>` is sound.

`Display` for `Cell` / `OnceCell` delegates transparently to the
inner value's `Display`; the wrapper is invisible to user-facing
rendering.  `Display` for `RefCell` does the same when no mutable
borrow is active and falls back to the sentinel `<borrowed>`
otherwise (because handing out a shared borrow for `fmt`
concurrently with a mutable borrow would violate the dynamic
borrow-check; printing the sentinel is preferable to panicking
inside formatter machinery).

For thread-safe equivalents, see [`core.sync`](/docs/stdlib/sync) (`AtomicInt`,
`Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin

| Type | Semantics |
|---|---|
| `Heap<T>` | unique heap allocation; CBGR-tracked |
| `Shared<T>` | atomically ref-counted; `Send + Sync` if `T: Send + Sync` |
| `Weak<T>` | non-owning ref to a `Shared<T>` (breaks cycles) |
| `Cow<T>` | clone-on-write — borrowed `&T` until you call `.to_mut()` |
| `Pin<T>` | wraps a value and provides shared access to it |
| `ManuallyDrop<T>` | wraps `T` to prevent automatic drop |
| `MaybeUninit<T>` | wraps possibly-uninit memory; safe initialisation |

### `Heap<T>`

A `Heap<T>` owns one allocation. Passing the owner by value transfers
ownership. To borrow the payload, `as_ref()` and `as_mut()` compare
the owner's stored generation and epoch with the allocation header.
A mismatch raises a panic.

**Construction**

```verum
Heap.new(value: T) -> Heap<T>                          // panics on OOM
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // bit-pattern 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // non-panicking
```

`Heap.new_default()` and the `Default` implementation for `Heap<T>`
allocate the value returned by `T.default()`. A record can supply its
own initial field values through its `Default` implementation.

**Deref (CBGR-checked)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // implicit deref via Deref protocol — same CBGR check
```

**Taking or transferring the payload**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` moves the value out and releases the allocation.
`into_raw()` keeps the allocation live and transfers responsibility for
it to the caller. To reclaim ownership, call `Heap.from_raw(p)` once
inside an `unsafe` block with the pointer returned by `into_raw()`.
`leak()` consumes the owner and returns a mutable reference. The
allocation stays live after the owner leaves scope.

**CBGR introspection**

Use the following methods to inspect an owner and its allocation header.

```verum
h.generation()         -> UInt32     // cached value from construction
h.epoch()              -> UInt16     // cached value from construction
h.is_valid()           -> Bool       // both gen + epoch agree with header
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // re-read header atomically (Acquire)
h.current_epoch()      -> UInt16     // re-read epoch from header
h.header_epoch()       -> UInt32     // alias of current_epoch (UInt32 shape)
h.capabilities()       -> UInt16     // header capability bits
h.header_size()        -> Int        // CBGR header byte size (32)
```

`generation()` and `epoch()` read the values stored on the owner.
`header_generation()` and `current_epoch()` read the corresponding
values from the allocation header with acquire ordering.

**Protocol implementations**

| Protocol | Bound | Behaviour |
|---|---|---|
| `Deref` / `DerefMut` | always | `*h` calls `as_ref` / `as_mut` (CBGR-checked) |
| `Drop` | always | Fast-paths to payload drop and `cbgr_dealloc` when no hazard domain is active; otherwise delegates to `core.mem.hazard.retire_cbgr_with_drop`, revoking generation immediately and deferring payload drop and deallocation while any `HazardGuard` / `ThinRefGuard<T>` pins the block. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — independent allocation |
| `Debug` | `T: Debug` | wraps as `Heap(<inner>)` |
| `Display` | `T: Display` | transparent — delegates to `T.fmt`, wrapper invisible |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` and `Weak<T>`

```verum
// `new` is the only associated function here; the rest are METHODS.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

A value copy of a weak handle and an explicit `clone()` each add one weak
observer. Storing the handle in a record gives that record its own observer.
After the last strong owner drops, existing observers can still be copied
and their `upgrade()` calls return `Maybe.None`.

`Weak<T>` carries identity-based **`Eq`** and **`Hash`** — two
`Weak<T>` compare equal iff they were produced from the same
`Shared<T>` allocation (matching `pointer + generation + epoch`).
This is the only sound equality for weak handles: comparing inner
values would require upgrade-then-deref, but the upgrade can fail
mid-comparison if another thread drops the last `Shared`, breaking
transitivity.  Identity equality lets `Map<Weak<T>, V>` work
(cycle-breaking caches, weak-keyed observer registries).
`Debug` on `Weak<T>` renders `Weak { gen: N, epoch: M, alive }` or
`… dropped }` for post-mortem dumps without leaking raw pointers.

### `Cow<T>`

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // clones if Borrowed
```

### `Pin<T>`

`Pin<T>` (`public type affine Pin<T> is { storage: Heap<T> }`) owns its payload in a `Heap<T>` allocation at a stable address across moves of the wrapper. Shared access via `get_ref()` / `as_ref()` keeps the payload in place for any `T`.

`pin.set(value)` requires `T: Unpin`. It stores the replacement and returns the previous value. The caller takes ownership of that value and must consume it when `T` is linear. Calling `pin.into_inner()` extracts the payload (also requiring `T: Unpin`).

### Raw pointer and memory helpers

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // mem leaks
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // exchange values in place
copy(dst, src, count)                          // overlap-safe copy
copy_nonoverlapping(dst, src, count)           // non-overlapping copy
memcmp(a, b, count)                            // raw byte comparison
slice_from_raw_parts(ptr, len)                 // unsafe &[T]
slice_from_raw_parts_mut(ptr, len)             // unsafe &mut [T]
try_alloc(layout)  try_alloc_zeroed(layout)    // fallible allocation
try_realloc(ptr, old_layout, new_size)
```

### Protocol implementations — Display is transparent, Debug is wrapped

Smart-pointer types in `core.base.memory` follow a deliberate
asymmetry between **Display** and **Debug**:

| Type | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — invisible wrapper | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — invisible wrapper | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — invisible | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Rationale**:

  * `Display` is for **user-facing rendering** — `print(x)`,
    `f"…{x}…"`, network-protocol error bodies, log lines.  Box-style
    pointers are conceptually invisible at this layer:
    `print(Heap.new(42))` should produce `42`, not `Heap(42)`.

  * `Debug` is for **structured-log payload** — `core.base.log.{trace,debug,info,warn,error}`,
    `f"…{x:?}…"`, gdb-style dumps, snapshot serialisers.  Here the
    wrapper IS information: knowing `Heap("hello")` vs the raw
    `"hello"` distinguishes "owned-on-heap" from a stack value
    during incident analysis.

This split aligns with the broader
[Display + Debug + Eq triple contract](#the-display-debug-eq-triple-error-type-contract)
above — every public stdlib pointer type provides
`Display + Debug + Eq + Hash + Clone + Default + Ord` (gated by the
inner type's bounds).

For full memory primitives see [`mem`](/docs/stdlib/mem).

---

## `panic` and assertions

### Panicking

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // immediate; no unwinding
exit(code) -> !
```

### Assertions

Core assertions — always on, panic on failure:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Extended assertions (added for reference-quality testing — see
**[Tooling → Testing](/docs/tooling/testing)**):

```verum
// Float comparison with tolerance — use this INSTEAD of assert_eq
// on any Float-typed value; direct IEEE-754 equality is almost never
// what you want after arithmetic.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Inclusive-range check: fails if v < lo or v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Sorted-ascending check over &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Membership check. O(n) linear scan.
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Expects the closure to panic. Succeeds iff it does; fails the
// assertion if the closure returns normally. Implemented via
// catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Debug-only variants — stripped in release builds:

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Markers

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### Catch panics

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Use `catch_unwind_async` when the callback awaits work. A normal return yields
`Result.Ok(value)`. A panic that unwinds through that callback yields the same
message and source location as the synchronous operation.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Compile-time helpers

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

With unwinding enabled, `catch_unwind` returns `Result.Err(PanicInfo)` when
the callback panics. For a panic raised by `panic_at`, `info.location()`
returns the recorded file, line and column in `Maybe.Some`. For
`panic(message)`, it returns `Maybe.None`. `resume_unwind` preserves the original message and location.

The unsafe function [`core.sys.init.set_panic_handler`](./sys.md#initialization)
installs a callback that runs once when a panic begins. It receives the
message, file, line and column through `&SysInitPanicInfo`. The compiler
must be able to prove that both the call and the cleanup of any captured
values complete without suspending. The default handler writes the panic
details to standard error.

### `dbg` — print-and-pass-through

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — process environment

### CLI arguments

`args()` returns the program name followed by its arguments as a `List<Text>`.
In the interpreter, index zero is the input path. In a native executable it
is the program name supplied by the operating system. Empty arguments and
literal `--` values passed to the program each occupy one position.

`args_count()` returns the number of entries. `arg(i)` reads one entry as
`Maybe<Text>` and returns `Maybe.None` for an index outside the list.
`args_os()` returns an `Args` iterator over the same entries as text. At the OS boundary,
ill-formed UTF-8 is decoded with the standard replacement character.

### Environment variables

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // iterator over (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` is `NotPresent | NotUnicode(List<Byte>)`.

`vars()` takes a snapshot of the process environment. Each pair contains
the name and its value, including an empty value or any `=` characters
within the value. Changes made after the call are visible to a new iterator.

### Standard locations

```verum
home_dir() -> Maybe<Text>       // HOME or USERPROFILE
user() -> Maybe<Text>           // USER or USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL or COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP or /tmp
```

### Platform info

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" or "windows"
```

### Exit

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Path utilities

```verum
split_paths(path_str) -> List<Text>   // splits PATH-style string
```

---

## `Data` — dynamic typed value

When you genuinely don't know the schema (e.g., reading arbitrary JSON
configuration), `Data` is the JSON-like dynamic value:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Construction & parsing

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Type predicates and accessors

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Object and array access

An object uses a `Text` key and an array uses an `Int` index. Brackets select
the stored `Data` value, so expressions such as `root["items"][0]` can follow
nested values. A missing key, an out-of-range index or the wrong kind of
container causes a panic.

On macOS, native code can abort while constructing a `Data` object containing
an array and a second field, before the first lookup. The interpreter can
construct and index the same object.

| Operation | Result |
|---|---|
| `value.get(key)`, `value.at(index)` | A shared reference in `Maybe.Some` when the slot exists. |
| `value.get_mut(key)`, `value.at_mut(index)` | A mutable reference in `Maybe.Some`. Writing through it updates the container. |
| `value.keys()`, `value.values()` | An optional list of keys or values from an object. |

Optional lookups return `Maybe.None` for a missing key, a negative or
out-of-range index, or a different kind of container. A slot containing
`Data.Null` still yields `Maybe.Some`.

### Merging and text output

`value.merge(&other)` and `value.deep_merge(&other)` combine values.
`value.to_json()` renders JSON and `value.to_json_pretty()` adds
indentation. Object keys and text values are quoted and escaped.
`value.to_string()` returns the original characters of a text value and
uses the compact JSON form for other variants.

### `DataError`

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

For typed schemas, prefer dedicated record types with `@derive(Serialize,
Deserialize)` — see [`serde.vr`](#serialisation-serialize-deserialize) below.

---

## Serialisation — `Serialize` / `Deserialize`

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

The format is supplied by an implementation of the dual `Serializer` /
`Deserializer` protocols (one per format: JSON, TOML, YAML, …). Most
user types simply `@derive(Serialize, Deserialize)` and let a format
driver in [`core.encoding`](/docs/stdlib/encoding) or
[`core.configuration`](/docs/stdlib/configuration) drive serialization.

Helper builders:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | A format driver borrows its active serializer when it begins a record. |
| `RecordSerializer.serialize_field(name, &value)` | Writes the field name, then asks the value to serialize itself into the same format. |
| `RecordSerializer.end()` | Consumes the writer and returns the output of the format’s `serialize_none()`. |

A name error stops the field write before the format receives its value.
A value error is returned to the caller after the name has been written.
A format that stores only scalar counters can finish the same writer with
`end()` after a successful field write or after handling a field error.
If the format keeps a reference to a field value, that value must live as
long as the format uses it.

`SerdeError` is the common error: constructors include
`unexpected_type(expected, found)`, `missing_field(name)`,
`unknown_field(name)`.

---

## `error` — backtraces and chains

A `StackFrame` exposes its function name, file name, line and column. Read the
frames of a `Backtrace` through `frames()` in order from innermost to outermost.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Method | Result |
|---|---|
| `Backtrace.capture()` | Captures the current VBC call stack in the interpreter. Native code returns an empty trace. |
| `Backtrace.from_frames(frames)` | Retains the supplied frames in order. |
| `bt.frames()` | Borrows the list of frames. |
| `bt.is_empty()`, `bt.len()` | Report whether the list is empty and how many frames it contains. |

### `ErrorProtocol`

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Chain rendering

`format_error_chain(&error)` returns the first description followed by one
line beginning with `caused by: ` for each source. `ErrorChain.new(&error)`
implements both `Iterator` and `IntoIterator` and yields the same descriptions
in order, so you can consume it directly in a `for cause in ErrorChain.new(&error)`
loop or drive it manually with `next()`. Once the iterator returns `Maybe.None`,
further calls continue to return `Maybe.None`.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — structured logging protocol

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaque */ };
```

### Level constructors (free functions)

For `mount` import sites that prefer free-function style over
`LogLevel.Trace`:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` itself implements `Eq`, `Ord`, `Clone`, `Copy`, `Hash`,
`Display`, `Debug`, `Default` (defaults to `Info`); `severity()` →
`0..4` and `name()` → `"TRACE".."ERROR"` are the workhorse accessors.

### `LogRecord` construction

*Chainable builder methods (each returns a new record):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | 3-arg canonical |
| `LogRecord.simple(level, message)` | shortcut, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — imperative builder

For sites where a record is assembled across control-flow paths
(e.g. attaching fields conditionally before finalising):

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Defaults: `Info` / empty message / no fields / no source location.

### Logging with a provider

`trace`, `debug`, `info`, `warn` and `error` forward their level and message
to the logger in the current scope. Declare `using [Logger]` on functions
that use these operations and supply a backend with `provide`.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` discards messages. To supply an application backend, implement
`Logger.log` and `Logger.is_enabled` on its type. A nested `provide Logger`
selects the inner backend for that block and restores the outer backend when
the block ends. [Context providers](./context.md)

---

## `coinductive` — productivity & bisimulation analysis

Use `corec_call` to record a recursive call and its guard depth. `check_productivity` reports the names of unguarded calls. For observed behaviour, build a trace from labelled observations with `trace`.

`bisimilar_up_to(left, right, depth)` compares labels and payloads in order. `Distinct.divergence_at` is the zero-based index of the first differing observation, including an observation present on just one side. `Bisimilar.observed_depth` counts how many observations agreed within the requested bound. A bound of zero inspects neither trace.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Coercion marker protocols (`core.base.coercion`)

Ring 0 (`primitive`, re-exported by `core.prelude`). `core.base.coercion` replaces hardcoded type-name lists in the type checker with empty marker protocols that types opt into via `implement` blocks.

| Protocol | Unifier coercion rule | Typical implementors |
|---|---|---|
| `IntCoercible` | Bidirectional `Self ↔ Int` coercion in arithmetic, comparison, and indexing contexts (runtime conversion still depends on `Cast` / `From<Int>`). | FFI handles, `FileDesc`, `Duration`, bitflags |
| `TensorLike` | Bidirectional `Float ↔ Tensor<Float>` coercion in math expressions. | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **Declarative marker only** — not read by the unifier; documents `[i: Int]` indexing support for readers. | `List<T>`, slices, `Range` |
| `RangeLike` | Accepts interval values where a `(Maybe<USize>, Maybe<USize>)` slice-range shape is expected. | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | Bidirectional `[Byte]` ↔ packed FFI record coercion across OS/ABI boundaries. | `Sockaddr`, `SockaddrIn`, platform `sockaddr` records |
| `SizedNumeric` | Cross-coercion among sized numeric types and scalar wrappers; **distinct from `Numeric`** (no arithmetic methods required). | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | Admits fixed-size array literals `[T; N]` where an ordered single-parameter container `C<T>` is expected. | `List<T>` (do **not** implement for unordered sets/maps) |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## Primitive methods (`primitives.vr`)

Inherent methods on the built-in numeric, boolean, and character types (`core/base/primitives.vr`). Selected
highlights — see source for the full sized-integer (`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`) matrix.

For signed and unsigned integer receivers, `x.min(y)` and `x.max(y)` select
the smaller or larger operand using the receiver’s integer ordering. With
`lo <= hi`, `x.clamp(lo, hi)` returns `lo` below the interval, `hi` above
it, and `x` inside it. All three methods preserve the full integer width,
including for `Int128` and `UInt128`.

Numeric `value.format_width(width, fill)` renders the default decimal text and
pads it on the left. The sign counts toward the width. For example, a width
of four with `.` as the fill character renders `-7` as `..-7`. A width at or
below the length of the number preserves every digit.

The numeric methods `to_ne_bytes` and `from_ne_bytes` use the compilation
target’s byte order. Each value occupies its full storage width. For example,
`Int` produces an eight-element `List<Byte>` and `UInt128` produces a
16-element `List<Byte>`. These lists are independently owned and mutable.
`Int32`, `UInt32` and the floating-point types use fixed byte arrays.
`ISize` and `USize` use a `List<Byte>` whose length matches the target’s
pointer width in bytes. A list passed to `from_ne_bytes` must contain
exactly the number of bytes required by the receiver type.

### `Int` (64-bit signed)

```text
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmetic:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
checked:      checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturating:   saturating_add, saturating_sub, saturating_mul, saturating_pow
overflowing:  overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euclidean:    div_euclid, rem_euclid
conversion:   to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

Use `n.unsigned_abs()` when the magnitude must fit for every `Int`.
Its `UInt64` result represents the magnitude of `Int.MIN` exactly as
`9223372036854775808_u64`. To parse base-10 text, use `text.parse_int()` (in `core.text`) or `FromStr`.

### `Float` (64-bit IEEE 754)

```text
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
constructors: Float.infinity(), Float.neg_infinity(), Float.nan()
classify:     is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmetic:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trig:         sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
bytes/bits:   to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion:   to_int, to_text, to_precision(n), format_width
```

To parse decimal text into `Float`, use `text.parse_float()` (in `core.text`) or `FromStr`.

`Float32` uses IEEE 754 binary32 precision. A cast from `Float`, a `_f32`
literal, and a literal assigned to a `Float32` binding all round to that
precision. For example, `16777217.0 as Float32` widens back to
`16777216.0`. `Float32.to_bits()` returns a `UInt32`. The encoding of
`1.0_f32` is `0x3f800000`, and `1e-40` is subnormal in binary32.

### `Bool`

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 or 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` implements `Display`, `Debug`, and `ToString` (producing `"true"` / `"false"`). To parse a boolean from text, call `text.parse_bool()` (in `core.text`).

### `Char`

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

Additional Unicode classification (`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`, ASCII helpers, and `CharPattern`) lives in [`core.text`](/docs/stdlib/text#char).

### `Byte` (alias for `UInt8`)

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

Because `Byte` is a type alias for `UInt8`, every `UInt8` constant (`MIN = 0`, `MAX = 255`, `BITS = 8`) and numeric/bitwise method (`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix`, etc.) is also available. Convert from `Int` using an explicit cast (`n as Byte`) or checked `TryFrom`.

---

## Versioning, pattern matching, and string distance {#ids-and-versioning}

:::info{title="Unique identifiers live in core.id"}
UUID (RFC 9562 v4/v7), ULID, NanoID, and Snowflake ID generators belong to Ring 2 [`core.id`](/docs/stdlib/id) (`mount core.id.{uuid, ulid, nanoid, snowflake};`).
:::

### `semver` — Semantic Versioning 2.0.0

`SemVer` exposes public fields (`major: UInt64`, `minor: UInt64`, `patch: UInt64`,
`pre_release: List<Text>`, `build_meta: List<Text>`) alongside accessor methods
`major()`, `minor()`, `patch()` (returning `UInt64`), and `prerelease_identifiers()`
(returning `&List<Text>`, empty for a release). `SemVer.parse` reads a full
version string. `SemVer` implements `Display` (including build metadata), `Debug`
(`SemVer(...)`), `Eq`, `Ord`, `Clone`, and `Hash`.

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` orders versions by major, minor, then patch. For the same numbers, a
prerelease precedes the release. Compare prerelease identifiers in order, with
numeric identifiers before alphanumeric ones. For a shared prefix the shorter list
comes first. Build metadata does not affect precedence.

`compare_prerelease` compares just the prerelease part with a parsed `&List<Text>`
and returns `Ordering` without validating the identifiers. Numeric prerelease
identifiers can exceed `UInt64`.

### Version requirements

For [published dependencies](/docs/reference/verum-toml#version-requirements), use
`core.base.semver_constraint.parse_cargo`. `parse_extended` and its alias `parse`
also allow `||` alternatives and spaces or tabs between comparisons. Each
alternative allows up to 32 comparisons. Hyphen ranges and parentheses are
unsupported.

Both parsers return `Result<SemVerConstraint, SemVerConstraintError>`. Numeric
version components must fit `UInt64`. Leading zeros are invalid in these components
and in numeric prerelease identifiers. Prerelease and build suffixes require a full
`major.minor.patch` version.

`matches_default` accepts a prerelease only if a matching alternative explicitly
mentions a prerelease with the same major, minor and patch.
`matches_allow_prerelease` removes this condition but still checks the comparisons.
Build metadata has no effect on matching.

### `glob` — shell-style pattern matching

Ring 2 (`data`). Mount via `mount core.base.glob;`.

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * does not cross /

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| Function / Type | Signature / Variants |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>` (case-sensitive) |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool` (one-shot compile + match; returns `false` on invalid pattern) |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape` (`Display`, `Debug`, `Eq`) |

| Form | Matches |
| ---- | ------- |
| `*` | sequence of non-separator chars |
| `**` | any number of path segments |
| `?` | single non-separator char |
| `[abc]` / `[a-z]` / `[!abc]` | class / range / negated (`^` also accepted) |
| `\c` | literal `c` |

`**` follows `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — the standard `.gitignore` / workspace-manifest convention. Matching runs iteratively over a single boolean row with `O(|pattern| * |path|)` worst-case time and no recursive backtracking.

### `string_distance` — Levenshtein & Jaro-Winkler (`core.base.string_distance`)

Ring 2 (`data`). Byte-level edit distance and similarity helpers for typo suggestions, fuzzy search, and record linkage. Mount via `mount core.base.string_distance;`.

| Function | Signature | Notes |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | Exact edit distance (insert/delete/substitute); `O(m * n)` time, `O(min(m, n))` space via rolling row. |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | Aborts early with `Maybe.None` once every cell in a row exceeds `max`. |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Jaro similarity in `[0.0, 1.0]`. |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Jaro with up-to-4-byte common-prefix boost (`0.1 * prefix * (1 - jaro)`) when base similarity is at least `0.7`. |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | Returns `(best_index, distance)` within `max_distance`. |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | Convenience `Text` wrapper over `levenshtein`. |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | Convenience `Text` wrapper over `jaro`. |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | Convenience `Text` wrapper over `jaro_winkler`. |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | Returns a clone of the closest candidate within `max_distance`. |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | Top `n` `(candidate, distance)` pairs sorted ascending by distance (ties broken by input order). |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## Root result aliases and version constants

`core.base` also exports the convenience result aliases `TextResult<T>`
(`Result<T, Text>`) and `StdResult<T>` (`Result<T, Error>`), plus the
standard-library version constants `VERSION` (`&Text`), `VERSION_MAJOR` /
`MAJOR_VERSION`, `VERSION_MINOR` / `MINOR_VERSION`, and `VERSION_PATCH` /
`PATCH_VERSION`.

---

## See also

- **[collections](/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/docs/stdlib/text)** — `Text` (UTF-8 string), `Char`, formatter, regex, tagged literals.
- **[mem](/docs/stdlib/mem)** — CBGR allocator and the implementation under `Heap` / `Shared`.
- **[sync](/docs/stdlib/sync)** — thread-safe equivalents of `Cell`, atomics, `Mutex`, `RwLock`.
- **[Language → patterns](/docs/language/patterns)** — pattern syntax used with `Maybe` / `Result`.
- **[Language → error handling](/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
