---
sidebar_position: 22
title: Cubical / HoTT catalogue
description: "Verum documentation: Cubical / HoTT catalogue."
---

# `verum cubical` — Cubical type theory + HoTT primitive catalogue

Verum is foundation-neutral: classical logic, cubical type theory,
and HoTT all coexist under per-corpus toggles.  This page covers
the **typed primitive inventory** for the cubical / HoTT layer —
the building blocks that the kernel checks and that proofs cite
when they need path induction, transport, glue, or univalence.

## Quick Start {#quick-start}

Construct a reflexivity witness `refl(x)` of type `HottPath<T>(x, x)` from
`core.math.hott` in a runnable module:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## Mental model

Cubical type theory replaces propositional equality with **typed
paths**.  A path between `x` and `y` in `A` is a typed object of
type `Path A x y`.  Functions act on paths functorially (`ap`),
paths can be inverted (`sym`) and composed (`trans`), and a
universal eliminator (`J` / path induction) lets you reduce
arbitrary motives over paths to the reflexive case.

On top of paths, the cubical layer adds:

- **Transport** (`transp` / `coe` / `subst`) — move terms across a
  line of types.  Fundamental computational primitive.
- **Composition** (`hcomp` / `comp`) — fill in the cube; the
  Kan-fibrancy structure that makes paths well-behaved
  computationally.
- **Glue** (`Glue` / `unglue`) — paste partial types along a face.
  This is the primitive that makes **univalence constructive**.
- **Univalence** (`ua : Equiv A B → Path U A B`) — equivalent types
  are equal (in `U`).  Constructively derivable from `Glue`.

Verum ships these as a single typed catalogue; the IDE / docs / CI
all consume the same data.

## Subcommand reference

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives`

List every catalogue entry with a one-line semantics summary.
`--category` filters by conceptual group; valid values are
`identity`, `path_ops`, `induction`, `transport`, `composition`,
`glue`, `universe`.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain`

Full structured doc for a single primitive: signature, semantics,
canonical example, the computation rules it participates in, and a
stable doc anchor.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Aliases: `transport` → `transp`, `ua` → `univalence`, `J` /
`path_induction` → `j_rule`, `coercion` → `coe`, etc.  Unknown
names produce a non-zero exit.

### `rules`

The full computation-rule inventory — every reduction rule the
catalogue documents.  The catalogue documents **32 canonical rules** covering
identity (`path-refl`, `path-J`, `path-J-refl-elim`), path operations (`sym-sym-id`,
`sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), transport (`transp-const`,
`transp-fill`, `coe-uncurry`, `subst-refl`), composition (`hcomp-id-when-empty-system`,
`comp-collapses-to-hcomp`), glue (`glue-on-true-face`, `glue-on-false-face`,
`glue-equiv`, `unglue-glue`), equivalence (`equiv-id`, `equiv-trans`, `equiv-sym`),
and univalence (`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`).

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face`

Parse + validate a CCHM face formula — the boundary conditions
that drive `hcomp` / `comp` / `Glue`.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

The parser accepts the canonical Unicode grammar (`∧` / `∨` /
`⊤` / `⊥`) and ASCII alternatives (`/\` / `\/` / `top` / `bot` /
`and` / `or`).  Precedence: `∧` binds tighter than `∨`; parens
override.  Constants: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

JSON output ships the parsed AST + canonical rendering + free
variables — useful for IDE integrations that need to inspect the
cube boundary structure programmatically.

## The 17 canonical primitives

### Identity (3)

- **`path`** — typed equality.  `Path A x y` is the type of paths
  from `x` to `y` in `A`.
- **`path_over`** — heterogeneous path over a base path.  Used in
  dependent functoriality.
- **`refl`** — reflexivity.  `refl A x : Path A x x`.

### Path operations (4)

- **`sym`** — path symmetry.  Involutive: `sym (sym p) ≡ p`.
- **`trans`** — path concatenation.  Associative; left + right
  identity is `refl`.
- **`ap`** — functorial action on paths.
- **`apd`** — dependent functorial action.

### Induction (1)

- **`j_rule`** (aliases: `j`, `path_induction`) — the J-rule.
  Path induction; reduces the eliminator on `refl` to the base
  case.

### Transport (3)

- **`transp`** (alias: `transport`) — transport along a line of
  types.  HoTT primitive.
- **`coe`** (alias: `coercion`) — coerce across a path.  Definable
  as `transp`.
- **`subst`** — substitute along a path.

### Composition (2)

- **`hcomp`** — homogeneous composition.  CCHM primitive that
  drives Kan-fibrancy.
- **`comp`** — heterogeneous composition.  Generalisation of
  `hcomp` over a varying line of types.

### Glue (2)

- **`glue`** — glue partial types along a face.  The
  univalence-enabling primitive.
- **`unglue`** — destructor for glue terms.

### Universe (2)

- **`equiv`** — type of typed equivalences.
- **`univalence`** (alias: `ua`) — `Equiv A B → Path U A B`.
  Constructively derivable from `Glue`.  `ua-unique` enforces
  uniqueness up to canonical path.

## Implementation boundaries

The CLI exposes the primitive catalogue, named computation rules and a
face-formula parser with Unicode and ASCII syntax, precedence, parentheses
and free-variable tracking. Parsing and rendering a face do not certify a
cubical proof.

Library consumers can use `FaceFormula::lower_scoped` from
`verum_verification::cubical` to check an explicit dimension scope and lower
into the kernel's canonical face algebra. Unknown dimensions are rejected
before simplification. Normalization preserves the distinction between the
two endpoint faces and the whole interval.

The named kernel supports ordinary path transport and dependent-path
formation. General `CoreTerm::HComp`, arbitrary `CoreTerm::Glue`, and higher
inductive elimination are refused by `verum_kernel::infer` until their
full boundary and coherence judgments are implemented, while
`verum_kernel::total_glue` provides derived strict-isomorphism Glue rules
(`TotalGlue`, `PartialGlue`, `GlueCover`) over total faces and finite
partial covers. The catalogue's mathematical rules describe the full
cubical operations; they are not proofs that every operation is
implemented in general. See
[cubical proof boundaries](/docs/verification/cubical-hott#computational-univalence).

## CI usage

Pin the catalogue's shape so any future commit that adds /
removes a primitive without updating downstream consumers fails:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Cross-references

- **[Tactic catalogue](/docs/tooling/tactic-catalogue)** — the
  combinator surface that drives proof bodies; cubical primitives
  are the kernel-level operations the tactics manipulate.
- **[Verification → cubical-hott](/docs/verification/cubical-hott)**
  — the verification-side integration: how cubical primitives
  participate in `@verify(formal)`.
- **[Auto-paper generator](/docs/tooling/auto-paper)** — every
  primitive's `doc_anchor` is consumed for stable cross-format
  hyperlinks in rendered papers.
