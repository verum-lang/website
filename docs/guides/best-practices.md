---
sidebar_position: 3
title: Best practices
description: Patterns the stdlib and production Verum code converge on.
---

# Best practices

Idioms and organising principles that experienced users converge on.
Short, opinionated, with reasons.

## Quick Start {#quick-start}

Model boundary invariants with a small refinement (`PositiveLimit`), return a
typed domain error sum (`ParseFailure`), and handle errors explicitly without
panicking:

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## Problem to Verum idiom {#problem-to-idiom}

| Problem | Idiomatic Verum construct | Where to learn more |
|---|---|---|
| Enforce domain invariants at boundaries | Refinement types (`Int { self > 0 }`) + newtypes | [Cookbook → Refinements](/docs/cookbook/refinements) |
| Propagate typed errors cleanly | `Result<T, E>` + `?` + `throws(...)` | [Language → Error handling](/docs/language/error-handling) |
| Inject mockable DB / Logger / Clock | `context` + `using [...]` + `provide` | [Language → Context system](/docs/language/context-system) |
| Run concurrent tasks with guaranteed cleanup | `nursery { spawn ... }` + `join_all` | [Stdlib → `core.async`](/docs/stdlib/async) |
| Keep shared state safe without lifetimes | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [Cookbook → References](/docs/cookbook/references) |
| Test laws & edge cases systematically | `@test`, `@test_case`, `@property` under `tests/` | [Tooling → Testing](/docs/tooling/testing) |
| Prove critical invariants exhaustively | `requires` / `ensures` / `invariant` + `verum verify` | [Verification → Contracts](/docs/verification/contracts) |

## Model your domain, then your data

Verum gives you refinement types, sum types, records, and newtypes.
Use them in that order when shaping a new domain.

1. **Refinement types** capture invariants:
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **Sum types** capture alternatives that must be handled exhaustively:
   `type Outcome is Success(Data) | Failure(Reason);`.
3. **Records** bundle named fields:
   `type User is { id: UserId, name: Text, email: Text };`.
4. **Newtypes** distinguish structurally-identical primitives:
   `type UserId is (Int) { self > 0 };`.

Don't reach for a plain `Int` / `Text` when a newtype would do.

## Make invalid states unrepresentable

The compiler can only prevent mistakes you've typed out. Exchange
defensive runtime checks for type-level encoding:

```verum
// Weak — every caller must remember to check
fn process(user: User, is_authenticated: Bool) { ... }

// Strong — the type says the check happened
fn process(user: AuthenticatedUser) { ... }
```

## Keep refinements small

A short decidable predicate costs the SMT solver milliseconds; a
complex one with quantifiers, string manipulation, and cross-parameter
refs can cost seconds. If a refinement grows, extract a named
pure helper predicate — it reuses proof fragments and speeds up the solver.

## Start with `@verify(static)`, upgrade where it pays

The `application` and `systems` profiles default to `@verify(runtime)`
(and `[verify].default_strategy` defaults to `"formal"` when you invoke
`verum verify`), so opt into `@verify(static)` where you want fast
compile-time dataflow/CBGR checks without SMT. Reach for `@verify(formal)`
on functions where the contracts actually reason about values, and use
`@verify(thorough)` for safety-critical code: crypto, protocol invariants,
and kernels.

## Prefer structured concurrency

Any `spawn` that should finish before the caller returns belongs
inside a `nursery`. Fire-and-forget tasks (metric publishers,
long-running loops) belong under a `Supervisor`. Bare `spawn` is for
very short-lived "go run this now, we don't care" work.

## Make contexts part of the type signature

If your function uses `Database`, say so: `using [Database]`. Don't
hide it behind a "global config". The compiler propagates the
declaration across `spawn` and `.await`; tests can `provide` a mock
without any mocking framework.

Group common sets into `using Name = [...]`:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## Prefer `&T` to `&checked T` to `&unsafe T`

- **Default to `&T`.** Escape analysis promotes most of them.
- **Ask for `&checked T` explicitly** when even a `< 15 ns` CBGR check
  matters and you want the compiler to prove you can skip it.
- **Reach for `&unsafe T` only** when you need FFI or primitives; pair
  it with a `// SAFETY: ...` comment.

## Return `Result<T, E>`, propagate with `?`

Don't panic on recoverable errors. A library that panics on invalid
input is harder to compose than one that returns `Result`.

## Use typed error sum types for library boundaries {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Callers can `match` precisely; downstream changes don't break
call-site handling.

## Embrace `Maybe` over sentinel values

`Maybe.None` is clearer than `-1`, `""`, or `List.new()` as
placeholder values. The compiler forces handling; sentinels rot.

## Keep functions short; extract ruthlessly

Verum's verbose type signatures make long functions painful. That's
a feature — it nudges you toward small composable units. Aim for
functions with obvious contracts; let the type system document them.

## Prefer iterators to index-based loops

```verum
// Don't
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Do
for x in xs.iter() {
    process(x);
}
```

Iterators compose, are bounds-safe, and enable parallel / lazy
variants without refactoring.

## Keep `@test` suites organised under `tests/` {#write-test-near-the-code-under-test}

`verum test` discovers top-level `@test`, `@test_case`, and `@property`
functions in `.vr` files recursively under `tests/` (inline `@cfg(test)`
modules inside `src/` are not discovered by `verum test`). Mirror your
`src/` module structure inside `tests/` — for example `src/date.vr` paired
with `tests/date_test.vr` — so unit tests stay easy to locate without
mixing test-only helpers into production sources.

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## Property tests for anything algebraic

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

Verum's test runner has property-based testing built in. Use it for
data-structure invariants, parser round-trips, and anything else
whose spec is a mathematical identity.

## Keep `@bench` harnesses focused

`verum bench` discovers zero-argument `@bench` functions under `benches/`,
`tests/`, and `src/` (keeping them in `benches/` separates benchmark setup
from library code):

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

Run with `verum bench`. Keep benchmarks meaningful: don't compare
constructor-heavy code unless that's what you're measuring.

## Documentation is a first-class deliverable

`///` on every `public` item. Include a short example when the signature
isn't self-explanatory. The docgen (`verum doc`) extracts these into
a navigable site.

## Organising a cog

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # public API re-exports
│   ├── types.vr           # core types
│   ├── parser.vr          # one concept per file
│   ├── serde.vr
│   └── internal/          # non-public helpers
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Naming surface — in order

1. **Nouns** — `User`, `Request`, `Connection`.
2. **Adjectives** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Verbs** — `process`, `validate`, `connect`.
4. **Adverbs** (rare) — `eagerly_collect`, `lazily_map`. Only when
   there's a cheap and a costly variant both worth keeping.

## Don't over-parameterise

A function that takes `Collection<Display + Hash + Ord>` is probably
doing too much. Bias toward concrete types until the polymorphism
pays for itself. Add generics when you have two concrete callers.

## Optimise after profiling

`verum profile` and `verum bench` are your sources of truth. Don't
hand-optimise before measuring — CBGR escape analysis is surprisingly
good, and LLVM even better. The combination often beats hand-written
"fast" code.

## See also

- **[Style guide](/docs/guides/style-guide)** — the lower-level
  rules.
- **[Refinement patterns](/docs/cookbook/refinements)**.
- **[Nursery](/docs/cookbook/nursery)**.
