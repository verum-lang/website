---
sidebar_position: 8
title: Algebraic Data Types
description: "Verum documentation: Algebraic Data Types."
---

# Algebraic Data Types

Verum's verification layer encodes declared variant types
(`type T is A | B | C;`) with two complementary families of SMT
axioms: **pairwise disjointness** and **exhaustiveness**. Together
they give the SMT layer complete information about inhabitants of the
variant sort without introducing a dedicated ADT datatype to the
solver context — the encoding rides entirely on uninterpreted
integer constants, keeping every SMT query in a theory combination
the backends handle well.

This page describes the encoding, the claims it supports, and the
axioms the verifier emits on your behalf.

## Quick Start {#quick-start}

Define a sum type (`Shape`) and a pure exhaustive matcher (`shape_weight`) whose
constructors and projections translate cleanly into SMT algebraic datatypes:

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## The encoding contract

For every module-scope variant declaration

```verum
public type Color is Red | Green | Blue;
```

the verifier emits — before checking any theorem in the module —
two families of facts:

### 1. Pairwise disjointness

One axiom per distinct pair of constructors:

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* constructors yield *N·(N−1)/2* axioms. These are asserted on
the solver in `ProofSearchEngine::try_smt_discharge` alongside
user-level requires and stdlib invariants.

### 2. Exhaustiveness

For every theorem parameter `p: Color`, the hypothesis

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

is added to the obligation's hypothesis set before the goal is
sent to the solver. Combined with pairwise disjointness, this
means the solver knows:

* `p` takes exactly one of the declared constructor values, and
* those values are mutually distinct.

Exhaustiveness is emitted on a per-parameter basis — parameters
typed as non-variant types receive nothing additional.

## What you can prove

The encoding supports every claim expressible over nullary
variants (enums):

### Reflexivity and identity

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### Distinctness

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

Uses a disjointness axiom.

### Exhaustiveness

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

Uses the exhaustiveness hypothesis for `c`.

### Negation-based case elimination

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

Derives from exhaustiveness plus the `requires`.

### Pattern matching over variants

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

The match translator lowers to an `ite`-chain using the
disjointness axioms to propagate constructor identity through
each branch.

## Scope and limits

**In scope** (full automation):

* Nullary variants — `type T is A | B | C;` with no payload.
* Pairwise equality / distinctness claims.
* Exhaustiveness claims over declared constructors.
* Match expressions with literal or constructor-reference
  discriminators.
* Combinations of the above — `requires`/`ensures` chains,
  conjunctions, disjunctions, implications.

**Current limitations** (not handled by the nullary-constructor encoding):

* Variants with payload arguments — `Maybe.Some(T)`, `Cons(T, List<T>)`.
  The current encoding can state `Maybe.None != Maybe.Some` because the
  constructor references are distinct SMT symbols, but it cannot
  decompose a `Maybe.Some(v)` term and reason over `v`.
* Structural equality modulo constructor arguments — two
  `Cons(1, [2,3])` terms being equal because their components
  are.
* Inductive recursion principles — `∀c: T. P(c)` reduced to
  case-by-case reasoning.

For those claims use the `@verify(certified)` strategy or a
`proof by induction` body with explicit case bodies; the
underlying solver layer has native ADT datatype support
(activated via the SyGuS path at `@verify(synthesize)`). Verum
also emits real SMT datatypes for `Type::Variant` via the type
translator — each variant becomes a constructor with
payload-typed fields, and structurally identical variant
types cache to the same sort.

## How the registry is populated

At the start of each proof-verification pass,
`proof_verification::variants::ProofVariants::collect` walks local and
publicly mounted `ItemKind::Type` declarations with a
`TypeDeclBody::Variant` body, then `ProofVariants::register_theorems`
populates the `ProofSearchEngine`:

1. **Local finite nullary variants** (`FiniteVariant::from_declaration`
   with `constructors.len() > 1`) are registered via
   `engine.register_local_variant(finite)`, supplying pairwise
   constructor disjointness and closed exhaustiveness on every
   `try_smt_discharge` solver context.
2. **Other variant types** are registered via
   `engine.register_variant_type(name, constructors)` and consulted by
   the hypothesis-elaboration pass when a theorem parameter is typed as
   a variant.

No stdlib hardcoding — the same machinery applies
indistinguishably to user-defined types, stdlib types
(`Maybe`, `Result`), and external-corpus types.

## Soundness

The encoding is conservative by construction:

* Disjointness axioms state `T.A != T.B` — this is sound for
  any interpretation that uses distinct values for distinct
  syntactic constructors, which is the language's declared
  semantics.
* Exhaustiveness axioms state a disjunction over the declared
  constructors — sound for any closed variant type. Verum does
  not have open/extensible variants at this layer.
* False claims fail:
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (omitting `Color.Blue`) correctly reports a counterexample `c = Color.Blue`.

False-theorem soundness regression tests verify that omitting any
declared constructor causes the obligation to be rejected with the
missing variant as a counterexample.

## Implementation pointers

* `proof_verification::variants` module (`crates/verum_compiler/src/phases/proof_verification/variants.rs`):
  * `ProofVariants::collect(module, mounted)` — collects local and mounted variant declarations.
  * `ProofVariants::register_theorems(engine)` — registers finite local variants and variant types on the proof search engine.
  * `ProofVariants::register_reflection(registry)` — registers variant type names for refinement reflection.
* `proof_search` module:
  * `ProofSearchEngine::register_local_variant` — finite-variant disjointness and exhaustiveness registration.
  * `ProofSearchEngine::register_variant_type` — variant registry.
  * `try_smt_discharge` — assertion site.
* `translate` module:
  * Field-access arm disambiguates `Type.Variant` (uppercase
    receiver) from record field access, so both sides of
    `c == Color.Red` denote the same SMT symbol.

## Further reading

* [SMT routing](smt-routing.md) — how solver adapters are dispatched.
* [Refinement reflection](refinement-reflection.md) — user function
  unfolding at the solver level.
* [Proofs](proofs.md) — tactic surface and proof-body forms.
