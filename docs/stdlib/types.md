---
sidebar_position: 46
title: core.types — advanced type-system primitives
description: Polymorphic kinds, quantitative type theory (QTT), and two-level type theory (2LTT) — the research-grade vocabulary on which the verification layer and higher-kinded libraries build.
status: partial
status_detail: "core-tests/types/poly_kinds is complete under the interpreter; core-tests/types/qtt and core-tests/types/two_level carry partial interpreter coverage over QTT and 2LTT data surfaces; native AOT parity is tracked separately."
---

# `core.types` — advanced type-system primitives

This module is the user-facing surface of the compiler's advanced
type-system machinery. It exposes three orthogonal vocabularies:

| Submodule | Theory | Primary citation |
|-----------|--------|------------------|
| `core.types.poly_kinds` | Polymorphic kinds + kind unification | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Quantitative type theory (resource-aware) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Two-level type theory (phase separation) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` also re-exports the curated headline types and functions
from all three submodules at the top level (so `mount core.types.{Kind,
Quantity, Layer};` works directly), alongside compiler-injected
short-form primitive aliases (`U8`, `I32`, `F64`, …).

Most application code never touches these modules — they are the
vocabulary that formal-verification extensions, resource-aware
libraries, and staged-evaluation macro authors speak. Everyone else
stays one layer up in `core.base.*` where `Maybe`, `Result`, `List`,
`Iterator`, `Heap`, and `Shared` already deliver the ergonomic surface.

## Choosing a type-theory submodule {#choosing-a-type-theory-submodule}

| Need | Reach for | Primary surface |
| --- | --- | --- |
| Higher-kinded protocol inference and kind unification (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Compile-time resource multiplicity, linear leaks, and aliasing checks | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Phase separation between cubical/HoTT fibrant types and strict UIP / `@meta` stages | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Everyday application data structures and ownership | [`core.base`](./base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Kernel-verified proof certificates and cubical HoTT constructions | [`core.proof`](./proof), [`core.math`](./math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Quick start {#quick-start}

Check resource multiplicity rules directly using `core.types.qtt`:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Relationship to the compiler

Each submodule in `core.types.*` is the **source-level mirror** of the
corresponding compiler module in `verum_types`, kept API-parallel so
user-space tooling (macro libraries, typed DSLs, proof scaffolding) can
reason with the exact same algebras the compiler enforces:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (kind inference         │
│                          │      │   during type checking)  │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (staging separation)    │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — polymorphic kinds

Kind-level Hindley-Milner: kind variables, three kind constructors
(`Type`, `Constraint`, `→`), and Robinson first-order kind unification
with the occurs-check. Mirrors `verum_types::poly_kinds`, which infers
kinds for user-declared generic types, protocols, and higher-kinded
parameters.

### Surface

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // the protocol constraint kind
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, quantifiable

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` implements `Clone`, `PartialEq`, `Eq`, `Display`, and `Debug`.
`KindError` implements `PartialEq`, `Eq`, `Display`, and `Debug`.

### Unification

The full Robinson-style first-order unifier ships in this module,
returning `Result<KindSubst, KindError>` — `Result.Ok(subst)` carrying
the most-general substitution that makes `a ≡ b`, or a structured
`KindError` (`Mismatch` or `OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

The occurs-check rules out cycles like `α ~ * → α` that would otherwise
expand to an infinite kind. `kind_apply` walks a kind substituting
every `KVar` present in `s` (idempotent once the substitution is in
normal form), and `kind_compose(s1, s2)` computes `s2 ∘ s1` (apply `s1`,
then `s2`).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Convenience helpers

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — every leaf is `KType` / `KConstraint`; no `KVar`
  anywhere. Production shape after inference completes.
- `kind_arity` — count of `KArrow` levels on the right spine. `Type` has
  arity 0; `Type → Type → Type` has arity 2.
- `apply_args` — chain-unify a list of argument kinds through the arrow
  spine, returning `Result.Ok(KindApplication { result, bindings })` or
  `Result.Err(KindError.OverApplication { .. })` / a unification error.
- `free_vars` — collect the deduplicated `Set<Text>` of every free
  `KVar` name in `k`.

### Typical consumers

- **Higher-kinded protocols**: `type Functor is protocol { type F<_>; … };`
  — the `F<_>` type parameter is inferred at kind `* → *`.
- **Protocol hierarchies** over type constructors: e.g., `Monad<M<_>>`
  extending `Applicative<M<_>>` requires both `M` at kind `* → *`.
- **Heterogeneous containers**: `HList` / `HMap` encode their
  element-kind list at kind level and unify per-element kinds against
  `* → *` when the container maps over its elements.

## `core.types.qtt` — quantitative type theory

Every binding carries a *quantity* — an element of the resource
semiring `{0, 1, ω}` extended with bounded affine counts `AtMost { n }`
(erased / linear / unrestricted / at-most-`n`). The type system
enforces these counts at compile time, preventing *resource leaks*
(linear binding used zero times) and *aliasing violations* (linear
binding used twice).

### Surface

```verum
public type Quantity is
    | Zero                            // erased (compile-time only)
    | One                             // exactly once at runtime
    | Many                            // unrestricted reuse
    | AtMost { public n: Int{>= 0} }; // affine (at most n uses)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Sequential composition (sum of uses across `let`-sequencing).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Multiplicative composition (scaling under λ-binders).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Subquantity ordering: Zero ≤ One ≤ AtMost(n) ≤ Many (for n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

The algebra:

| Operation | Identity | Absorbing | Note |
|-----------|----------|-----------|------|
| `add_quantity` | `Zero` | `Many` | sequential `let`-flow (saturates at `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | scaling under λ (`Many × Zero == Zero`) |
| `is_sub` | reflexive, antisymmetric, transitive | — | drives quantity coercion |

`normalize_quantity` collapses `AtMost { n: 0 }` to `Zero` and
`AtMost { n: m }` for `m > QTT_SATURATION` to `Many`, while keeping
`AtMost { n: 1 }` distinct from `One` (since `AtMost { n: 1 }` permits
zero uses and `One` requires exactly one).

`add_quantity` is sequential composition: when a binding flows through
two sequential steps, the observed usage is summed. `mul_quantity`
scales under a binder: if a parameter is used `outer` times in a body
and the bound value carries quantity `inner`, its effective usage per
call site is `outer × inner`. Both operations saturate to `Many` at
`QTT_SATURATION` (`1 << 30`) so the `Int{>= 0}` refinement on `AtMost.n`
never overflows.

### Usage tracking

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding`, and `QttViolation`
implement `PartialEq`, `Eq`, `Clone`, `Display`, and `Debug`
(`UsageCount` also implements `Copy`). `UsageMap` intentionally omits
`Eq` and `Display` because map entry iteration has no canonical order —
inspect counts through `usage_of`.

- `merge_sequential` sums usage counts pointwise across sequential
  statements (`stmt1; stmt2`).
- `merge_branches_max` takes the pointwise maximum across alternative
  control-flow branches (`if`/`else`, `match` arms).
- `check_binding` checks one binding against an observed count;
  `check_usage` checks an entire scope's `List<TrackedBinding>` against
  a `UsageMap`, returning every violation in declaration order.

`check_binding` normalises the declared quantity first, then applies:

| declared | observed | verdict |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — an erased binding reached run time |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | anything | `None` |

`One` with `observed != 1` produces two distinct violations: zero uses
yields `UnderUse`, and two or more yields `OverUse` (carrying the
observed count).

### Typical consumers

- **File handles, sockets, channels** — linear bindings prevent
  use-after-close, double-close, and leak-without-close.
- **One-shot channels** (`oneshot.Sender`) — the `send` operation
  consumes the sender at quantity `One`.
- **Capability tokens** — secrets, session-scoped authorisation,
  cryptographic nonces; `Zero` quantity makes proof-only tokens
  erasable after verification.

See [`language/linearity`](/docs/language/linearity) for the surface
syntax that builds on QTT (the `affine` and `linear` type modifiers).

## `core.types.two_level` — 2LTT phase separation

Voevodsky and the Annenkov–Capriotti–Kraus–Sattler group stratify
universes into two layers:

- **Fibrant** — supports HoTT / cubical type theory; UIP does *not*
  hold; paths are first-class objects.
- **Strict** — satisfies the uniqueness-of-identity-proofs principle;
  equality is decidable; no path computation.

The stdlib surface mirrors `verum_types::two_level` so tooling can
model universe layers and enforce the one-way coercion rule.

### Surface

```verum
public type Layer is
    | Fibrant                         // HoTT / cubical — UIP fails
    | Strict;                         // UIP holds — decidable equality

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // strictness contagion
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // fold with identity Fibrant

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse`, and `LayerVerdict` implement
`PartialEq`, `Eq`, `Clone`, `Display`, and `Debug`. `Layer` also
implements `Copy` and `Ord` (`Layer.Fibrant < Layer.Strict`, matching
`layer_flows_to`).

### The two invariants

1. **Layer flow** — `Fibrant ≼ Strict`. A fibrant universe coerces
   *into* a strict universe at the same level, but not the other way.
   `universe_coerces_to` enforces this with an equal-level requirement
   (there is no level change across the layer boundary).
2. **Strictness contagion** — if any component of a sum/product/Σ
   carries the `Strict` layer, the whole carries `Strict`. `layer_mix`
   is commutative and computes the join in the `Strict > Fibrant`
   lattice; `layer_mix_all` folds a list of layers with identity
   `Layer.Fibrant`.

### Soundness gate

`check_layer_flow(actual, expected)` returns `LayerVerdict.LayerOk`
only when the actual universe can legally appear where `expected` is
required. The two failure modes surface separately so diagnostics
distinguish "wrong universe level" (`LevelMismatch`) from "tried to use
a strict type where a fibrant type was required" (`StrictInFibrant`).

### Typical consumers

- **Refinement types** — refinement predicates evaluate in the `Strict`
  layer (index arithmetic terminates and respects UIP). Fibrant values
  can be coerced into `Strict` contexts at the same level via
  `universe_coerces_to`, while `check_layer_flow` keeps strict-only
  equalities from leaking back into fibrant path computations.
- **Cubical HoTT stdlib** (`core.math.hott`, `core.math.cubical`) —
  path types, `transport`, `hcomp`, and `Glue` live in `Fibrant`;
  mixing a `Strict` type into a fibrant definition is caught as
  `StrictInFibrant`.
- **Meta-programming phases** — staged `@meta` reductions operate in
  `Strict` (decidable compile-time equality), cleanly separated from
  fibrant runtime or path-polymorphic code.

## How these three interact

The three vocabularies are deliberately orthogonal:

| | Kind | Quantity | Layer |
|-|------|----------|-------|
| What it parameterises | Type constructors | Bindings | Universes |
| Examples | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Checked at | Type inference | Usage walk | Universe-flow check |

A binding can simultaneously carry all three annotations. For example,
a linear file handle used in a refinement-typed function inside a
fibrant universe has:

- Kind `*` (the type is an ordinary value-level type).
- Quantity `One` (the handle is used exactly once — write then close).
- Layer `Fibrant` (the enclosing function's universe participates in
  the homotopy structure of the module).

The three checks are independent and commute — the compiler runs kind
inference first (it determines whether types are well-formed), then QTT
usage analysis, then layer flow. An error in any phase is reported as a
separate diagnostic.

## When to reach here

Almost never from application code. Libraries that need:

- **Higher-kinded protocol dispatch over kinds other than `Type`** —
  e.g., a generic `Traversable` abstracted over the container kind.
- **Linear-resource tracking beyond `affine` types** — e.g., a
  session-typed protocol where exactly one message per state must be
  sent.
- **Staged computation** where compile-time values have distinct
  universe layers from fibrant types — e.g., a compiled regex whose
  compile-time representation lives in `Strict` and whose runtime
  interface is separated by layer flow.

…pull these modules in. Everyone else stays one layer up in
`core.base.*`.

## See also

- [`language/dependent-types`](/docs/language/dependent-types) — how
  Σ, Π, and path types compose with these primitives.
- [`language/linearity`](/docs/language/linearity) — the surface syntax
  that consumes `core.types.qtt`.
- [`verification/cubical-hott`](/docs/verification/cubical-hott) — the
  fibrant-layer proof DSL.
- [`language/meta/overview`](/docs/language/meta/overview) — staged /
  two-level meta-programming.
