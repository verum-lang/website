---
sidebar_position: 6
title: Cubical & HoTT
description: "Verum documentation: Cubical & HoTT."
---

# Cubical Type Theory and HoTT

Verum's type system includes a **cubical** fragment — path types,
higher-inductive types, and computational univalence. This allows
equational reasoning that plain SMT cannot express.

:::caution{title="Running the path operations"}

The bytecode interpreter evaluates a reflexive path at either interval endpoint.
For an integer point, this function returns `54`.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

If the point is itself a function, calling the result of the path application
in the interpreter raises `callable ownership requires a declared function carrier`.
Under native AOT lowering (`crates/verum_codegen/src/llvm/instruction.rs`),
`CubicalSubOpcode::PathRefl` lowers directly to native IR
(`lower_value_identity`), while `CubicalSubOpcode::PathApp` fails explicitly
during LLVM lowering with `LlvmLoweringError::unsupported` rather than
emitting unresolved link symbols.

The source checker examines the operands of `@builtin_*` expressions,
including closure bodies. It tracks borrows that a result can carry out of
the caller. For example, returning `@builtin_refl(&x)` as a reference to
a local variable `x` is rejected.

The source checker can still accept an input of type `HottPath<Int>(2, 5)`
as a result of type `HottPath<Int>(5, 2)`. A proof of symmetry requires
reversing the path.
:::

The function `core.math.hott.happly<A: Copy, B>(f, g, p, x)` takes a path
between two functions and applies it at a point `x` of type `A`. Evaluating
the path can use that point repeatedly. The `Copy` bound prevents an
exclusive reference from being duplicated through the results.

The arguments of `core.math.cubical.Square<A>` start with the four corners
`a00, a01, a10, a11`. The top edge goes from `a00` to `a01`, the bottom
from `a10` to `a11`, the left from `a00` to `a10`, and the right from
`a01` to `a11`. The source checker accepts a reversed edge at this boundary.

## Quick Start {#quick-start}

Construct a reflexivity path (`refl(x)`) witnessing `HottPath<T>(x, x)` from
`core.math.hott`:

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## Why cubical

Traditional equality is either:
- **Propositional**: `a == b` is a proposition; proofs live in a
  separate universe.
- **Definitional**: `a ≡ b` if they reduce to the same normal form;
  too coarse.

**Path equality** is better: `HottPath<A>(a, b)` is a _continuous
path_ from `a` to `b` in type `A`. Paths compose, invert, and
transport values — and they are computational, meaning
`transport refl x` really does reduce to `x`.

## Path types

The stdlib's `core/math/hott.vr` declares the type and its
introduction / elimination forms. These are the canonical
signatures — the compiler binds each `@builtin_*` to a
`CubicalExtended` VBC sub-op via the
`@builtin_refl` / `@builtin_transport` / `@builtin_sym` /
`@builtin_trans` arms in
`verum_vbc::codegen::expressions::try_compile_builtin`.

```verum
// Path in type A from a to b. Conceptually a function from the
// interval [0, 1] to A such that p(i0) = a and p(i1) = b.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Reflexivity
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Inverse (symmetry)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Concatenation (transitivity)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

A `@builtin_path` declaration binds one carrier type and two endpoints.
Both endpoint types must resolve to that carrier in the declaring module.
A transparent type alias can name the carrier.

Both forms reach their codegen arms and emit the corresponding
`CubicalExtended` sub-op. The type checker accepts the `builtin_` namespace;
lowering must preserve the selected operation.

## The interval `I`

`core.math.hott` supplies the two closed endpoints `i0` and `i1`. Reversal
exchanges them. Meet selects the lower endpoint and join selects the upper
endpoint. Each of these operations takes coordinates of type `I`.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` compares two endpoints and returns `Bool`.

## Transport

Transport moves a value along a type-level path:

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Key property: `transport(refl(A), x) ≡ x` reduces definitionally.
Transport along a non-refl path performs the computation encoded in
the path — for univalence paths, this is the equivalence function.

## Higher-inductive types

HITs allow path constructors:

```verum
// Circle: one point and one non-trivial loop.
type Circle is
    | Base
    | Loop() = Base..Base;

// Interval: two endpoints and one path between them.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Propositional truncation: any two elements are path-equal.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

Pattern matching on a HIT must handle both value and path
constructors; the compiler checks coherence.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## Computational univalence

The univalence axiom says: _type equivalence implies type equality_.
Verum's cubical normaliser implements this computationally.
`ua` is declared as a Verum axiom in `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

Because `ua` is declared in `core/math/hott.vr` without a `@framework(...)`
attribute, it is not reported by `verum audit --framework-axioms` (which
enumerates `@framework`-annotated declarations). With a concrete
equivalence, transport along `ua(e)` reduces by the cubical normaliser's
rules (implemented in `verum_smt/src/cubical_tactic.rs`):

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

The named kernel implements ordinary `Transport` over reflexivity and
reflexive `PathOver` reduction in
`crates/verum_kernel/src/support.rs::normalize_core`. These rules do not
establish the full Kan-fibrancy obligations.

Raw named `CoreTerm::HComp` and `CoreTerm::Glue` are refused with an
`UnsupportedCubical` error. Their syntax is retained for diagnostics, but
neither typing nor normalization interprets variable names as face evidence or
assigns general rules to arbitrary `CoreTerm::HComp` or `CoreTerm::Glue`
terms. An abstract exported rule schema or a catalogue entry does not establish
acceptance by the named kernel.

The face algebra in `crates/verum_kernel/src/cofibration.rs` supplies canonical
finite joins, meets, implication and endpoint restriction. Its immutable
normal forms remove contradictions, duplicate clauses and absorbed clauses.
The verification parser lowers into this shared algebra only after checking
all mentioned dimensions against an explicit scope, including dimensions
whose occurrences disappear during simplification. This checks the face
formula; it does not discharge the cubical term's remaining obligations.
In particular, `(i = 0) ∨ (i = 1)` is not the whole interval.

`crates/verum_kernel/src/interval.rs` provides a separate De Morgan interval
algebra: endpoints, dimensions, meet, join, involution and substitution.
Its canonical expressions preserve `i ∧ ~i ≠ 0` and `i ∨ ~i ≠ 1`; treating
intervals as Boolean values would invalidate cubical reasoning. Endpoint
projection maps an interval expression into the shared face algebra.
`Context::extend_dimension` and `Context::check_interval` check a separate
dimension namespace in `crates/verum_kernel/src/ctx.rs`. `Context::assume_face`
adds scoped face assumptions; `entails_face` checks coverage and
`intervals_equal` checks interval equality under every disjunct of the
assumption. Free dimensions retain their full De Morgan structure: agreement
at their endpoints alone is insufficient. Scope errors are rejected even under
contradictory assumptions. General interval substitution on faces commutes with
endpoint projection.

Separately from raw `CoreTerm::Glue`, `crates/verum_kernel/src/total_glue.rs`
provides **derived strict-Glue rules** over the bounded `Pi`/`Sigma`/`Path`
fragment (at most 256 AST nodes and nesting depth 16 per input, empty axiom
registry, and matching closed universe levels):

- **Total face (`GlueIndex` / `TotalGlue`):** `GlueIndex::introduce` checks a
  strict isomorphism (`f : T → A`, `g : A → T`, definitional section,
  retraction, and triangle coherence) on an entailed face in a non-contradictory
  `Context`, returning a checked `Sigma`-graph witness whose `TotalGlue::unglue`
  and `GlueIndex::unglue_function` replay through ordinary `Pi`/`Sigma`/`Path`
  judgments. `GlueIndex::unglue_from_equivalence` validates every field of a
  specialized `GlueEquivalence` (`forward`, `backward`, `fwd`, `bwd`, and the
  nested `GlueHalfAdjoint` `proof`) against strict definitional paths before
  deriving `T → A`.
- **Finite partial cover (`GlueCover` / `PartialGlue`):** `GlueCover::introduce`
  checks a global carrier and base with a finite system of walls covering a
  scoped face (at most 8 clauses total and 16 literals per clause), verifies
  exact wall coverage and pairwise overlap agreement on fibers, both maps, and
  points across every nonempty wall intersection, and supports global
  projection (`project`), single-wall restriction (`restrict`), interval
  reindexing (`reindex`), parameter abstraction (`unglue_function`), and term
  instantiation (`instantiate`) with replayable `GlueAgreement` paths.

Interval expressions are not ordinary terms in a fibrant universe. These
derived strict-Glue rules cover only strict isomorphisms in the bounded
`Pi`/`Sigma`/`Path` fragment; they do not provide general cubical path binders,
general `HComp` Kan composition, arbitrary dependent equivalences, or typing
and reduction rules for raw `CoreTerm::Glue` or VBC runtime values.

The named term `Transport(p, x)` requires `p : Path(Type(u), A, B)`
and `x : A`, and returns a term of `B`. It reduces to `x` only when `p`
normalizes to `Refl(A)`. Neutral paths remain explicit. Local names such as
`i1`, `true` or `1` carry no computational authority. The serialized named
term uses the `Transport` tag with `path` and `value` fields; legacy `Transp`
payloads with a regularity argument are rejected.

This operation does not implement generalized cubical `transp`. That operation
requires a typed interval and a constancy judgment on the specified face,
as described in the [Cubical Agda transport rules](https://agda.readthedocs.io/en/latest/language/cubical.html#transport).
The named kernel does not provide that judgment. Its reflexivity
rule belongs to ordinary identity elimination and must not be presented as
Cubical Agda's definitional equality.

For `PathOver(M, p, x, y)`, the named kernel requires evidence
`p : Path(B, a, b)`, a family `M : B → U`, and endpoints
`x : M(a)` and `y : M(b)`. A path-type annotation cannot substitute for
path evidence. `PathOver(M, Refl(a), x, y)` reduces to the homogeneous
path `Path(M(a), x, y)`. Coincident endpoints of an otherwise neutral loop
do not authorize this reduction. This is the reflexive case of dependent
paths described in [A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf).
Higher inductive elimination remains refused until its path-coherence
evidence is checked; see [current limitations](/docs/architecture/verification-pipeline#current-limitations).

## Cubical Agda inventory

The exported `verification/external/agda/KernelSoundness.agda` describes
syntax and lists supported rule names and omissions. Agda's cubical mode
can check these declarations. The artifact contains no derivation of
transport, composition or gluing for Verum's checker. The native checker
refuses `HComp` and `Glue` where boundary evidence would be required.
The CLI replay runs Lean, Coq and Isabelle. [External-prover verification](/docs/architecture/external-prover-verification)

Applications:
- **Quotient types**: express `Q = A / R` as a HIT, prove universal
  property, use it computationally.
- **Effect encodings**: free monads and effect handlers as
  equivalences between program fragments.
- **Formalising mathematics**: groups, rings, categories where
  "equivalent" and "equal" should not diverge.

## Proof erasure

Cubical machinery is **erased** during VBC codegen
(`verum_compiler::phases::proof_erasure`). Paths, transports, and HIT path
cases compile to identity / passthrough operations. Your code runs at
full speed; the types are a compile-time tool.

## `Equiv<A, B>`

An equivalence is a function `A → B` paired with a two-sided
inverse plus the full HoTT coherence package. The stdlib's
`core/math/hott.vr` declares the type as:

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

The record stores four separate pure function values. Inside `core.math.hott`,
`(e.forward)(a)` applies the function stored in `e.forward` to `a`.
An importing module cannot read these private fields. The `proof` field
carries the quasi-inverse witness `IsEquiv<A, B>`.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* HoTT coherence — the two ways of showing
                   f(g(f(a))) = f(a) agree */
};
```

Construction inside `core.math.hott` supplies all four functions and
the proof record. The field types allow the four functions to be
supplied independently.

## Tactics for cubical

The grammar exposes three cubical-specific tactics in its
`tactic_name` production: `cubical`, `category_simp`, and
`category_law`, plus the descent verifier `descent_check`.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` dispatches to the cubical normaliser
(`verum_smt::cubical_tactic`), which normalizes `lhs == rhs` equalities
over `CubicalNorm` — covering path reduction (the eight rules above) and
transport normalisation along `refl` / `ua(e)` / `sym(ua(e))`. General
HIT path-case coherence checking and `Glue` / `Unglue` reductions are
not implemented in `verum_smt::cubical_tactic` (strict derived Glue rules
live separately in `verum_kernel::total_glue`).

See `verum_smt/src/cubical_tactic.rs` for the routing.

## Limitations

- **Decidable equality** in the cubical fragment is not universal;
  some path goals require proof terms, not `by auto`.
- **HIT pattern matching** requires coherence proofs for branches on
  path constructors — the compiler emits them when the obligation is
  syntactic, otherwise asks the user.
- **Performance**: cubical reduction can be expensive at compile time
  for heavily quotient-typed code. Caching mitigates.
- **The shipped stdlib surface reports `Unit`.** The declarations above
  work when you write them out yourself — a local `type MyPath<A>(a, b)
  is @builtin_path;` with its `@builtin_refl` constructor compiles and
  runs. Calling the ARCHIVED ones does not: `mount core.math.hott.{refl};
  let x: Int = refl(7);` answers `expected 'Int', found 'Unit'`, so the
  archive did not keep `refl`'s declared return type. Everything else in
  this page — the axiom, the normaliser, the sub-ops — is present and
  checked.

## When to use

- Formalising algebraic structures (groups, monoids, rings).
- Quotient types that must actually compute.
- Effect / program equivalences you want to use as rewrites.
- Research — HoTT applications in your domain.

For most Verum code — CRUD, protocols, systems logic — refinement and
dependent types are enough. Cubical is there when you need it.

## See also

- **[Dependent types](/docs/language/dependent-types)** — Σ, Π, paths
  at the surface level; how they interleave with the rest of the
  language.
- **[Proofs](/docs/verification/proofs)** — tactic DSL and the
  kernel's role in re-checking every cubical proof term.
- **[Framework axioms](/docs/verification/framework-axioms)** —
  postulating external HoTT-adjacent results (Lurie HTT ∞-topoi,
  Baez–Dolan coherence, Schreiber DCCT super-cohesion) whose
  machinisation is out of scope.
- **[Architecture → SMT integration](/docs/architecture/smt-integration)**
  — cubical tactic dispatch.
- **[Architecture → trusted kernel](/docs/architecture/trusted-kernel)**
  — supported path rules and the boundaries of native proof acceptance.
