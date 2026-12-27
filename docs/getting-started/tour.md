---
sidebar_position: 5
title: Language Tour
description: A ten-minute tour of Verum — types, protocols, refinements, references, contexts, concurrency, verification, and metaprogramming.
---

# Language Tour

Ten minutes. Eleven core features. No fluff. A fast syntax survey —
every snippet is real Verum, not pseudocode, though several later
sections are abbreviated to keep one feature in focus.

## Try it in 30 seconds {#try-it-in-30-seconds}

Copy this self-contained program into `tour.vr` and run `verum run --interp tour.vr`:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Treat the eleven sections below as a map; follow the linked chapter at
the end of the page for the complete, worked version of each feature.

## 1. Types and functions

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` declares a record.
- Function bodies are expressions; the last expression is returned.
- No trailing semicolon on the return expression.

## 2. Sum types

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` declares a sum.
- `Heap<T>` is an owned heap allocation. `Tree<T>` is self-referential
  and therefore indirect.
- `match` on a sum type with wildcard field binding `..`.

## 3. Generics and protocols

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` is an interface.
- `implement<T: Bound> P for X { ... }` provides the implementation.
- `&Self` is the receiver type; no `self:` noise.

## 4. Refinement types

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT discharges the refinement on the result
}
```

Refinement predicates are part of the type. They are checked at the
boundaries where values flow from unconstrained to refined, and erased
at runtime when the proof succeeds. The SMT capability router
(`verum_smt::SmtBackendSwitcher`) picks the backend — a single adapter or
a portfolio — based on the theory mix of the predicate.

## 5. Three-tier references

```verum
fn managed(x: &T)         { /* < 15 ns target CBGR check */ }
fn proven (x: &checked T) { /* 0 ns — compiler verified */ }
fn escape (x: &unsafe T)  { /* 0 ns — manual safety proof required */ }
```

Start with `&T`. Profile. When escape analysis proves a reference
cannot dangle, promote it to `&checked T`. Use `&unsafe T` only when
you have an obligation the compiler cannot verify and you are willing
to discharge it by inspection. The CBGR check lives in `verum_cbgr`
with a `< 15 ns` design budget.

## 6. Explicit contexts

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

No globals. No `@Autowired`. Contexts are declared in the signature,
propagated through the call graph, and erased when statically resolved.

## 7. Async + structured concurrency

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` and `.await`.
- `nursery { ... }` is a structured-concurrency scope: all spawned
  tasks are joined or cancelled before `nursery` returns.
- Contexts automatically flow across `spawn`.

## 8. Verification

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` is a postcondition.
- `invariant` and `decreases` make the loop discharge automatically.
- `@verify(formal)` requests SMT-level verification. Verum provides
  **13 verification strategies** along a monotone ladder — `runtime`,
  `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
  `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent`, and `synthesize` — plus the audit-tracked `assume` escape
  hatch (inspect proof and axiom inventories with
  `verum audit --proof-honesty` and external postulates with
  `verum audit --framework-axioms`). See
  [Gradual verification](/docs/verification/gradual-verification).

## 9. Dependent types and theorems

Dependent types let types depend on values, and `theorem` declarations
let you state and check algebraic properties alongside ordinary code:

```verum
/// Dependent pair (Σ-type): a length-indexed vector.
type SizedVec is n: Int, data: [Int; n];

/// Dependent function (Π-type): return type depends on the argument's value.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Σ-types (`n: Int, data: [Int; n]`) and Π-types (`[Int; n]`) coexist
  with refinement types and ordinary generics.
- `requires` / `ensures` attach checked contracts directly to functions
  and theorems.
- `proof by ...` invokes built-in tactics — including `trivial`,
  `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`,
  `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`,
  `cases`, `blast`, `auto`, `smt`, and higher-level domain tactics
  (`cubical`, `category_simp`, `category_law`, `descent_check`). See the
  [Tactic Catalogue](/docs/reference/tactics).

## 10. Metaprogramming

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` generates deterministic protocol implementations for
  `Clone`, `PartialEq`, `Eq`, `Hash`, and (for non-empty records) `Ord`
  and `Default`. See [Derived implementations](/docs/language/meta/derives).
- `meta fn` runs at compile time with the same Verum syntax and type
  system; `quote { ... }` constructs AST fragments hygienically.
- Built-in compile-time meta-functions (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) all use the `@` prefix
  — never Rust-style `!`.

## 11. The trusted kernel

All proof work — tactics, SMT discharge, cubical reductions, and
explicitly cited `@framework(id, "citation")` axioms — produces proof
terms checked by `verum_kernel`, the LCF-style kernel that is the
**sole** trusted checker in Verum's stack. It is held to a
single-reviewer / single-session audit budget and ships an extensive
lib-test suite pinning every typing rule.

```bash
$ verum audit --framework-axioms    # enumerate any postulated external axioms
$ cargo test -p verum_kernel        # re-run the trusted-kernel test suite
```

A bug anywhere outside the kernel manifests as "refused a valid
program" or "certificate replay failed", never as "false theorem
accepted". See **[Architecture → trusted kernel](/docs/architecture/trusted-kernel)**.

## Going deeper: formal proofs & cubical HoTT

Once you are comfortable with everyday Verum (records, protocols,
refinements, contexts, and `requires` / `ensures` contracts), you can
opt into deeper formal-verification layers whenever a domain warrants
them:

- **[Formal Proofs](/docs/verification/proofs)** — structured
  induction, calculational (`calc`) chains, `have` / `show` steps, and
  custom tactics.
- **[Cubical & HoTT](/docs/verification/cubical-hott)** — path types
  (`HottPath<T>(a, b)`), `transport`, `hcomp`, and computational
  univalence for higher equational reasoning.
- **[Framework Axioms](/docs/verification/framework-axioms)** —
  citation-tagged external mathematical postulates audited with
  `verum audit --framework-axioms`.

## Where to next

Every feature above has a dedicated chapter:

- **Mental Model & Rosetta Stone**: [/docs/getting-started/mental-model](/docs/getting-started/mental-model)
- **Types**: [/docs/language/types](/docs/language/types)
- **Refinement types**: [/docs/language/refinement-types](/docs/language/refinement-types)
- **Dependent types**: [/docs/language/dependent-types](/docs/language/dependent-types)
- **References & memory**: [/docs/language/memory-model](/docs/language/memory-model)
- **Context system**: [/docs/language/context-system](/docs/language/context-system)
- **Async**: [/docs/language/async-concurrency](/docs/language/async-concurrency)
- **Gradual verification** (13 strategies + `assume`, 2-layer dispatch): [/docs/verification/gradual-verification](/docs/verification/gradual-verification)
- **Formal proofs**: [/docs/verification/proofs](/docs/verification/proofs)
- **Cubical & HoTT**: [/docs/verification/cubical-hott](/docs/verification/cubical-hott)
- **Framework axioms** (trusted boundary): [/docs/verification/framework-axioms](/docs/verification/framework-axioms)
- **Trusted kernel** (LCF-style TCB): [/docs/architecture/trusted-kernel](/docs/architecture/trusted-kernel)
- **Metaprogramming**: [/docs/language/meta/overview](/docs/language/meta/overview)
