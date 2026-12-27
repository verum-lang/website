---
sidebar_position: 3
title: Mental Model & Rosetta Stone
description: Coming from Rust, TypeScript, Go, or C++ — side-by-side syntax map and the five core paradigm shifts in Verum.
---

# Mental Model & Rosetta Stone

If you already write Rust, TypeScript, Go, or C++, you know almost all
of Verum's control flow and data modelling. The fastest way to become
productive is to map the surface syntax once and understand five places
where Verum deliberately makes a different design trade-off.

## Quick Start {#quick-start}

See Verum's unified `type ... is` syntax (newtype, record, sum type), semantic
collections (`List`, `Text`), `is` pattern test, and `f"..."` interpolation in
one runnable program:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Side-by-side syntax Rosetta Stone

Verum uses **one unified `type ... is` form** for records, sum types,
newtypes, refinements and protocols, **semantic names** for core
collections (`List`, `Map`, `Text`), **no `!`-suffixed macros**, and
**`@`-prefixed compile-time constructs**.

| Concept | Rust | TypeScript | Go | Verum |
|---------|------|------------|----|-------|
| Record / struct | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Sum type / tagged union | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | tagged struct / interface | `type Opt<T> is None \| Some(T);` |
| Protocol / trait / interface | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Implementation block | `impl Show for Point { ... }` | `class Point implements Show { ... }` | implicit receiver `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Generics & bounds | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Lists, maps & text | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Heap allocation | `Box::new(x)` | automatic GC | automatic GC / `&T{}` | `Heap.new(x)` |
| String interpolation | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| Optional & fallible values | `Option<T>`, `Result<T, E>` | `T \| null`, exceptions | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| Imports & package root | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Visibility | `pub fn`, `pub(crate)` | `export function` | capitalized `Exported` | `public fn`, `public(cog)` |
| Compile-time attributes | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | decorators / build plugins | struct tags / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| Print & assertions | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="Coming from C++"}
Map `struct` and `std::variant` to `type ... is`, `std::vector` / `std::unordered_map` / `std::string` to `List<T>` / `Map<K, V>` / `Text`, `std::unique_ptr<T>` to `Heap<T>`, and C++20 `concept`s to `protocol`s. Scope-exit cleanup uses explicit `defer` and `errdefer` statements; safe references default to generation-checked `&T` while raw pointers (`*const T`, `*mut T`) remain available inside `unsafe` blocks under the `systems` profile.
:::

## The five paradigm shifts

### 1. Copy-by-default, opt-in `affine` and `linear`

Ordinary values in Verum are **unrestricted** — passing a record or
number around does not trigger borrow-checker fights on day one. When a
type models a real single-use resource such as a file descriptor, lock
guard, socket, or database transaction, opt into substructural rules on
the `type` declaration itself:

```verum
type Point is { x: Float, y: Float };          // unrestricted: copy/use freely
type affine FileHandle is { fd: Int };         // at-most-once: move-only, may drop
type linear Transaction is { tx_id: Int };     // exactly-once: must be consumed
```

- **`affine`** prevents accidental duplication (like Rust's move-only
  types) while still allowing a value to be dropped.
- **`linear`** goes one step further: the compiler rejects any control
  path that drops the value without passing it to a consuming function
  such as `commit(tx)` or `rollback(tx)`.
- Linearity propagates automatically through containing records and sum
  types, and borrowing (`&handle`) never consumes the owner.

See [Linear & Affine types](/docs/language/linearity) and
[Memory model](/docs/language/memory-model).

### 2. Three-tier references (`&T` → `&checked T` → `&unsafe T`)

Memory safety in Verum is built on **CBGR (Capability-Based Generational
References)** rather than mandatory lifetime annotations on every
signature. You choose how much checking each reference carries:

| Tier | Syntax | Target overhead | How safety is established |
|------|--------|-----------------|---------------------------|
| Tier 0 (default) | `&T`, `&mut T` | `< 15 ns` | Generation check on dereference; no lifetime annotations required. |
| Tier 1 | `&checked T` | `0 ns` | Escape analysis proves statically that the referent outlives the reference. |
| Tier 2 | `&unsafe T` | `0 ns` | Manual safety proof required inside `unsafe` code (`systems` profile). |

Write ordinary `&T` first. When profiling identifies a hot inner loop,
promote proven references to `&checked T` without rewriting your data
structures around lifetime parameters, and reserve `&unsafe T` for
low-level FFI or allocator boundaries.

See [References & CBGR](/docs/language/references) and
[CBGR internals](/docs/architecture/cbgr-internals).

### 3. Contexts (`using [...]`) vs computational properties

Verum separates **runtime dependency injection** from **compile-time
side-effect tracking** into two distinct mechanisms:

| Mechanism | Syntax | What it tracks | Phase |
|-----------|--------|----------------|-------|
| **Context system** | `context`, `provide`, `using [...]` | Swappable runtime dependencies (`Database`, `Logger`, `Clock`, `FileSystem`, custom services) | Runtime (explicit DI) |
| **Computational properties** | Inferred automatically (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | Side effects observed in a function body and its callees | Compile time (`0 ns` runtime cost) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

A caller supplies the concrete implementation via `provide` (for
example, a real structured logger in production or an in-memory spy in a
unit test). Compiler built-ins like `print`, `assert`, and `panic` do
not require a `using [...]` clause.

:::info{title="Why Verum has no algebraic effects"}
Verum intentionally does **not** have algebraic effects or resumable
delimited continuations, and never refers to computational properties as
"effects". Separating explicit runtime DI (`using [...]`) from inferred
computational properties keeps call stacks predictable for native AOT
code generation, eliminates hidden non-local control transfers, and
gives teams a direct mental model: `using [...]` lists *what services
must be provided*, while computational properties describe *what the
function does*.
:::

See [Context system](/docs/language/context-system).

### 4. Gradual verification (`check` → `verify` → `run --tier`)

Verification in Verum is opt-in per type and per function. You do not
need formal proofs to start shipping code:

1. **Type-check fast (`verum check`)** — iterate with ordinary records,
   sum types, and protocols.
2. **Add refinements and contracts (`verum verify`)** — constrain domain
   invariants with `{ self > 0 }` refinements or `requires` / `ensures`
   clauses and discharge them through Verum's SMT pipeline where
   correctness matters.
3. **Pick your execution tier (`verum run --tier`)** — run immediately
   on the VBC bytecode interpreter (Tier 0) or compile to native machine
   code via LLVM AOT (Tier 1):

```bash
verum check app.vr                     # fast type checking
verum verify app.vr                    # discharge refinements & contracts via SMT
verum run --tier interpret app.vr      # Tier 0: VBC interpreter (shortcut: --interp)
verum run --tier aot app.vr            # Tier 1: LLVM native binary (shortcut: --aot)
```

Start with runtime checks in the `application` profile, promote critical
modules to `@verify(static)` or `@verify(formal)`, and escalate to
`@verify(certified)` only for the boundaries that warrant proof
certificates.

See [Gradual verification](/docs/verification/gradual-verification) and
[Runtime tiers](/docs/architecture/runtime-tiers).

### 5. The 54 unbindable keywords gotcha

Verum's language specification reserves only **3 core keywords** (`let`,
`fn`, `is`), keeping most grammar vocabulary contextual. In practice,
however, the parser currently rejects **54** keyword tokens in variable
binding positions.

Binding everyday English words such as `view`, `checked`, `match`, `in`,
`as`, `async`, `move`, `with`, `type`, `try`, `defer`, `static`, `const`,
`unsafe`, `public`, `private`, `mount`, `extern`, `unknown`, `typeof`,
`affine`, `linear`, `tensor`, `throws`, `finally`, or control-flow words
(`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`)
produces `error<E071>`:

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

In addition, `mut`, `ref`, `self`, `Self`, `true`, and `false` cannot be
used as variable names. Whenever you hit `E071`, rename the binding to a
more specific noun or append a trailing underscore (`view_`).

See [Keywords reference](/docs/reference/keywords) for the full grammar
classification and [Diagnostics](/docs/reference/diagnostics) for error
explanations.

## Where to go next

- **[Your First Hour](/docs/getting-started/first-hour)** — open Studio,
  run a program and a script, and verify a bounded contract end to end.
- **[Hello, World](/docs/getting-started/hello-world)** — scaffold a
  project with `verum new`, prove a refinement type, and run tests.
- **[Language Tour](/docs/getting-started/tour)** — survey types,
  protocols, contexts, concurrency, verification and metaprogramming.
- **Language migration guides:**
  - [Migrating from Rust](/docs/migrating/from-rust)
  - [Migrating from TypeScript](/docs/migrating/from-typescript)
  - [Migrating from Go](/docs/migrating/from-go)
- **[Standard Library Overview](/docs/stdlib/overview)** — explore
  collections, I/O, networking, concurrency, and verification modules.
