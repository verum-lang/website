---
sidebar_position: 1
title: From Rust
description: Concept-by-concept mapping for Rust developers moving to Verum.
---

# Migrating from Rust

Verum will feel familiar to Rust developers. The big-picture mapping
below gets you writing code quickly; subtleties are flagged with
**Differences**.

:::tip{title="First 5 compiler errors Rust developers hit"}
1. **String literal to `&Text` (`E400`):** `"hello"` has owned type `Text`; pass `&"hello"` where a function expects `&Text`.
2. **Rust macros with `!`:** there is no `!` macro syntax — write `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"`, and `@derive(...)`.
3. **Reserved/unbindable short words (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` cannot be used as variable names.
4. **Paths use `.` not `::`:** write `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (never `::` in Verum source).
5. **Contracts not failing under `verum check`:** `verum check` type-checks only; run `verum verify` to invoke the SMT solver on `requires`/`ensures`/refinements.
:::

## Quick start {#quick-start}

Run this compact example to feel Verum's direct equivalents for Rust `struct`, `impl`, `Vec`, `String`, and `Option`:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Quick reference

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (same) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (atomic ref-counted; no separate non-atomic `Rc`) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — function + format literal |
| `format!("x = {}", x)` | `f"x = {x}"` — literal, no macro |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — operator, no macro |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (same) |
| `?` operator | `?` operator (same) |
| `async fn f() -> T` | `async fn f() -> T` (same) |
| `.await` | `.await` (same) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (submodule; dotted `module a.b;` declares the current file's module path) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` is an accepted synonym), `public(cog)`, `public(super)` |
| (no equivalent) | `public(in path)` — restrict to a named subtree |
| (no equivalent) | `protected` — limited to the defining module by the access checker |
| `unsafe { ... }` | `unsafe { ... }` (same) |
| `&T` | `&T` (but CBGR-checked) |
| `&'a T` | `&T` — CBGR checks the deref; `'a` parses but is discarded |
| (no equivalent) | `&checked T` — proven-safe zero-cost reference |
| (no equivalent) | `&unsafe T` — unchecked zero-cost reference |
| `*const T`, `*mut T` | `*const T`, `*mut T` (same) |

Visibility spellings do not imply identical Rust access rules.
`public(super)` (`pub(super)`) grants access to the immediate parent module
only. `internal` is distinct from `public(cog)` and remains limited to the
defining module; `protected` does not grant access to implementing types or
submodules through the access check. Source import and project loading paths
also differ in how they preserve restricted declarations. See
[Modules → visibility](/docs/language/modules#visibility) before relying on
these modifiers as an import boundary.

---

## Ownership & borrowing

Same core model. Differences:

**No lifetime annotations in signatures.** CBGR's runtime generation
checking absorbs what Rust's lifetime analysis tracked statically.
The syntax is still accepted — `fn f<'a>(x: &'a T)` parses — but a
lifetime annotation is discarded and constrains nothing, so it is not
an escape hatch for a case CBGR cannot express. Use `&checked T` when
you want the compiler to refuse code that would need a runtime check.

**Three reference tiers.** `&T` is CBGR-checked (< 15 ns design budget,
typically low single-digit nanoseconds per deref — a single
cacheline-local generation+epoch compare). Escape analysis promotes most
`&T` to `&checked T` (zero cost) at compile time. Use `&checked T`
**explicitly** when you want the compiler to refuse code that would
otherwise force a runtime check. `&unsafe T` is for FFI and primitives.

**No "fighting the borrow checker."** Most of what a Rust developer
had to restructure for lifetimes, Verum accepts directly — at a small
runtime cost that escape analysis often eliminates.

---

## Enums → sum types

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Construction is `Shape.Circle { radius: 1.0 }` (with the dot) —
variant constructors are namespaced under the type.

---

## Traits → protocols

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. Associated types are `type Item;`
(same). Default methods are provided in the protocol body.

**Protocol extension**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Coherence**: same "orphan rule" as Rust — at least one of the
protocol or the type should belong to the cog providing the impl.
Overlapping implementations without `@specialize` are hard errors
(`error<E405>`) under default `strict` coherence, whereas
non-overlapping orphan implementations currently emit a `[coherence]`
warning rather than failing compilation. Treat that warning as an error
you should resolve (use a newtype wrapper when bridging foreign types
and protocols).

---

## Error handling

- `Result<T, E>` — identical API (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — identical API.
- `thiserror`-style error sum types: implement `Display` (and `Debug`)
  explicitly on your sum type (on the ordinary compile path, built-in
  derives expand `Clone`, `Hash`, `PartialEq`, `Eq`, plus `Ord`/`Default`
  on records; `@derive(Debug, Display, Error)` currently emits `W0507`).
- `anyhow::Error`: use `core.base.result.Error` (also exported as
  `core.base.Error` — a lightweight catch-all carrying `message: Text`)
  plus your own typed errors where it matters.

**`throws(E)`**: for functions that can throw a specific error type —
like Swift 6. `throw E` inside, `?` to propagate.

**`try { } recover { } finally { }`**: structured error handling.
Like a `match` block but at the statement level, with guaranteed
cleanup.

---

## Iterators

Same mental model. Every collection has `.iter()`, `.iter_mut()`,
`.into_iter()`. All the combinators (`map`, `filter`, `fold`, etc.)
are there. See [stdlib → base → Iterator](/docs/stdlib/base#iterator-and-adapters).

---

## Macros

No `!`. Everything is `@`:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // function call + format literal
let s = f"hi {x}";             // Text via format literal
let xs = [1, 2, 3];            // list literal, no macro at all
@derive(Clone)
type Foo is { ... };            // attribute
```

**Writing your own procedural macro**: `meta fn` + `quote { ... }`.
See [metaprogramming](/docs/language/meta/overview).

---

## Async

- `async fn`, `.await`, `Future<Output = T>` — same.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — no macro, keyword expression.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (or `channel<T>()` for unbounded).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → built-in `nursery { ... }` — fully
  structured concurrency.
- No `Pin<Box<Future>>` boxing for async-trait — protocols support
  async methods natively.

---

## No-std / embedded

`Verum.toml` (also accepts `verum.toml`):

```toml
[language]
profile = "systems"          # allows unsafe + raw pointers

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # or use @cfg(runtime = "embedded") in code
```

Instead of `#![no_std]`, declare the `systems` profile and gate
allocator-requiring code with `@cfg(runtime = "embedded")`. Verum's
standard library is unified under `core`; when the embedded runtime
configuration is active, OS-dependent runtime layers are omitted and
embedded code targets stack or custom-allocator storage.

---

## Unsafe

`unsafe { ... }` blocks, `unsafe fn`, `extern "C"` blocks — same
shape. Additional: `&unsafe T` as an explicit reference tier (you
don't need to wrap in an `unsafe` block to hold one; you need `unsafe`
to dereference).

---

## Verification — the new part

This is Verum's reason for being. There is no Rust equivalent.

**Refinement types**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

The type system rejects callers who can't prove `b != 0`. The formal
verification engine proves it where it can; flow analysis narrows types
across control flow; anywhere the compiler can't prove it, you get a
detailed diagnostic with a counter-example.

**Contracts**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // verified statically
{ ... }
```

Graduate in stages:
1. Start with `@verify(runtime)` — refinements as assertions.
2. Add refinement types where the invariant matters.
3. Upgrade to `@verify(formal)` — the formal verification engine proves the obligations.
4. Escalate to `@verify(thorough)` for mandatory invariant/frame/termination checks, `@verify(reliable)` for independent dual-engine cross-validation, or `@verify(certified)` for kernel-checked exportable proof certificates.

See [gradual verification](/docs/verification/gradual-verification).

---

## Tooling

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (libtest-compatible flag set; see below) |
| `cargo bench` | `verum bench` (time-budget sampling, baselines) |
| `proptest!` macro | `@property fn(args)` attribute — built-in, no crate |
| `cargo-llvm-cov` | `verum test --coverage` (instruments function counters; disk/`llvm-cov` export not yet implemented) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (also accepts `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (also accepts `verum.lock`) |
| `rustup` | not needed — `verum` is a single self-contained binary |

---

## Testing

Verum's testing surface is built into the `verum` binary — no
separate `proptest`, `criterion`, or `insta` crates to install
(`verum test --coverage` also adds basic function-counter
instrumentation, though disk/`llvm-cov` export is not yet
implemented). The mental mapping is roughly libtest-shaped, with
property testing native:

```rust
// Rust — separate crates
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — built in
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Notable differences:

- **No `#[cfg(test)]`** — tests live under `tests/`, never inline. The
  per-file structure replaces the `mod tests` boilerplate.
- **No `proptest!` block** — `@property` is an ordinary attribute on
  an ordinary fn. Refinement types feed the generator, eliminating
  most of the `Strategy` boilerplate.
- **Built-in regression DB** — failing seeds persist to
  `target/test/pbt-regressions.json` and replay first; commit it for
  permanent CI coverage. No separate file like `proptest-regressions/`.
- **Built-in baselines** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` ship with the binary.
  Output formats cover `table`, `json`, `csv`, and `markdown`.
- **Output formats**: `--format pretty | terse | json | junit | tap | sarif`.
  No need for `cargo2junit` or `tap-junit` adapters.

The full reference is at **[Tooling → Testing](/docs/tooling/testing)**;
the walkthrough at **[Tutorials → Testing walkthrough](/docs/tutorials/testing-walkthrough)**
mirrors the test-driven development loop a Rust dev would expect.

---

## Common first pain-points

1. **"Why no lifetimes?"** — CBGR handles most cases at runtime. Use
   `&checked T` when you want the compiler to promise zero overhead.
2. **"Why does the constructor use a dot?"** — Variants and associated
   functions are namespaced under the type (`Shape.Circle { ... }`,
   `List.new()`). Consistent across records, sum types, and protocols.
3. **"Where's `cargo add`?"** — `verum deps add <dep>`. The
   dependency verbs live under `deps` (`add` / `remove` / `update` /
   `list`) and the registry verbs under `package` (`publish` /
   `search` / `install`).
4. **"How do I `Box<dyn Trait>`?"** — `Heap<dyn Protocol>`.
5. **"Where's `mem::replace` / `mem::take`?"** — `core.base.memory.replace`
   (also `core.intrinsics.memory.replace`) replaces a value in place and
   returns the previous one; `core.base.memory.take` replaces a `Default`
   value with `T.default()` and returns the previous one. `Maybe<T>` also
   provides `take(&mut self) -> Maybe<T>`. (Note `List.take(n)` is
   unrelated — it returns the first `n` elements.)
6. **"Why `f"{x}"` not `format!("{x}")`?"** — format strings are
   literals, not macros. The compiler validates them.

---

## See also

- **[Language tour](/docs/getting-started/tour)** — 10-minute crash course.
- **[Engineering Principles](/docs/foundations/principles)** — why Verum made
  different design choices.
- **[Verification spectrum](/docs/verification/gradual-verification)**
  — the feature Rust doesn't have.
