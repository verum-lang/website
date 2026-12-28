---
sidebar_position: 20
title: MSFS Coordinate (Framework, ν, τ)
description: "Verum documentation: MSFS Coordinate (Framework, ν, τ)."
---

# MSFS Coordinate — `(Framework, ν, τ)` Lattice for Theorems

> Every theorem in Verum has a canonical MSFS coordinate
> `(Framework, ν, τ)`: which Rich foundations it depends on, at
> what Diakrisis ν-stratum it lives, and whether its proof is
> intensional (τ=1) or extensional (τ=0). The coordinate is
> computed at audit time and projects the theorem into the
> classifying 2-stack `𝔐` of MSFS.


---

## Quick start {#quick-start}

Represent a finite ordinal coordinate triple and compare MSFS stratum positions lexicographically:

```verum
/// Finite ordinal coordinate triple modeling an MSFS stratum position.
type Coord is { foundation: Int, stratum: Int, level: Int };

fn coord_le(a: &Coord, b: &Coord) -> Bool {
    if a.foundation != b.foundation { return a.foundation < b.foundation; }
    if a.stratum != b.stratum { return a.stratum < b.stratum; }
    a.level <= b.level
}

fn main() {
    let c0 = Coord { foundation: 0, stratum: 1, level: 0 };
    let c1 = Coord { foundation: 0, stratum: 2, level: 1 };
    assert(coord_le(&c0, &c1));
    print(f"msfs-coord ordered: ({c0.foundation},{c0.stratum},{c0.level}) <= ({c1.foundation},{c1.stratum},{c1.level})");
}
```

## 1. The MSFS classifier

`𝔐` is the moduli space of formal systems — the classifying
2-stack of MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
its points are Morita-equivalence classes of *Rich foundations*
(formal theories satisfying (R1)–(R5)), and its k-morphisms are
faithful interpretations and provable natural equivalences.

A theorem T has a *coordinate* `(Fw, ν, τ)` in `𝔐`:

- **Fw** — the framework footprint: the set of `@framework(name,
  citation)` axioms T depends on. Computed by walking T's CoreTerm
  and extracting every `FrameworkAxiom` node.
- **ν** — the Diakrisis depth-stratification ordinal: how
  M-iterated T's reasoning is. Finite for ordinary inductive
  proofs; ω for proofs invoking ∞-categorical infrastructure;
  ω·n+k for proofs that compose multiple ω-stratum dependencies.
- **τ** — the intensional flag: `true` (intensional, MLTT-slice)
  for proofs that respect intensional equality; `false`
  (extensional, ETT-slice) for proofs that depend on operator-
  algebraic or definitional collapse (e.g. Connes
  reconstruction, Petz classification).

The coordinate is computed and surfaced through:

```bash
verum audit --coord               # plain output
verum audit --coord --format json # CI-friendly
```

The command walks every `.vr` file under the current project manifest directory
(no positional path argument is accepted).

---

## 2. The Ordinal type

ν is a *countable ordinal*; `core.theory_interop.coord` ships an
encoding that covers everything below ε₀ — far more than the
standard six-pack needs. The encoding is the canonical Cantor-
normal-form prefix below ε₀:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ finite; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // additive remainder
};
```

The pair `(omega_coefficient, finite_offset)` encodes the ordinal
`ω·omega_coefficient + finite_offset`, so:

| Ordinal | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Constructors:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

Comparison `ord_lt(a, b)` is lexicographic on the pair —
strictly faithful to the ordinal `<` relation up to ε₀:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` returns the lex-max; `ord_eq` is structural equality.

The same encoding lives in `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`) so the `.vr` stdlib and the CLI agree byte-for-byte on the
ν-rendering. The shared encoding is the single source of truth.

---

## 3. The standard six-pack ν-table

`core.theory_interop.coord.coord_for_framework` (consumed by
`core.theory_interop.coord.coord_of`) provides the curated `(framework, ν, τ)`
lookup for the standard foundational packages
([the verification surface](framework-axioms.md)) plus `owl2_fs` and the
neutral Actic articulation:

| Framework | ν | Justification |
|---|---|---|
| `actic.raw` | 0 | No foundation; neutral element of the lattice. |
| `lurie_htt` | ω | ∞-cat completions, ω-stratum infrastructure. |
| `schreiber_dcct` | ω + 2 | Cohesive ∞-topos extends `lurie_htt` with `∫ ⊣ ♭ ⊣ ♯` (two extra modalities). |
| `connes_reconstruction` | ω | Operator-algebraic ∞-presentation; same depth as Lurie HTT. |
| `petz_classification` | 2 | Finite-dim matrix metrics; bounded analysis. |
| `arnold_catastrophe` | 2 | Codim ≤ 4 normal-form classifier; bounded codim. |
| `baez_dolan` | ω + 1 | n-categories with stabilisation hypothesis. |
| `owl2_fs` | 1 | SROIQ DL-decidable fragment; first-order with bounded modal depth. |

Unknown / user-defined frameworks map to `MsfsCoordOrigin.Unregistered`
(and `"diakrisis"` maps to `MsfsCoordOrigin.MetaClassifier`), for which
`coord_label()` returns `Maybe.None` rather than a default `(0, intensional)`
tuple. The curated catalogue in `core/theory_interop/coord.vr` currently
covers 28 framework entries plus `"diakrisis"`.

---

## 4. The τ-flag

τ separates *intensional* foundations (Per Martin-Löf — types
are propositions, equality is path) from *extensional* foundations
(Bishop — types are sets, equality is decidable). Verum's kernel
is τ=1 (intensional, CCHM cubical baseline); a framework axiom
package is τ=1 if its body talks about intensional structure
(equivalence, paths, homotopy) and τ=0 if it talks about
extensional structure (operator algebras, Hilbert-space
projections, bounded matrix metrics).

| Framework | τ | Notes |
|---|---|---|
| `actic.raw` | extensional | Trivially extensional — no foundation. |
| `lurie_htt` | intensional | Quasi-categories, ∞-categorical equivalence. |
| `schreiber_dcct` | intensional | Cohesive ∞-topos primitives are paths. |
| `connes_reconstruction` | extensional | Spectral-triple definitional collapse. |
| `petz_classification` | extensional | Operator-monotone functions decided up to definitional equality. |
| `arnold_catastrophe` | intensional | Topological catastrophe normal forms. |
| `baez_dolan` | intensional | n-categorical infrastructure is intensional. |
| `owl2_fs` | intensional | DL syntax tree carries intensional path information. |

The `coord_of(α)` function returns an `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`
where `origin` is `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`;
call `coord_label(c)` to project the `Maybe<MsfsLabel>` (`{ ordinal, tau }`).

---

## 5. The `theorem_coord` projection

A theorem typically depends on **multiple** framework axioms.
`theorem_coord` folds a list of MSFS coordinates into an
`MsfsTheoremCoord`:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = intensional, false = extensional
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Lattice-theoretic semantics:

- **`dependencies`** (`dependency_coords`) — preserves every input
  `MsfsCoord` in order along with its `MsfsCoordOrigin`.
- **`dependency_max.ordinal`** — supremum (lex max) of the per-axiom
  ordinals when every dependency has a valid label. A theorem invoking
  `lurie_htt` (ω) and `petz_classification` (2) has ν = ω; one invoking
  `schreiber_dcct` (ω+2) and `lurie_htt` (ω) has ν = ω+2.
- **`dependency_max.tau`** — *conjunctive*: a theorem is intensional
  only if every dependency is intensional. A single extensional
  dependency flips the whole theorem to extensional — extensionality is
  the *absorbing* element of the τ-conjunction.

Empty inputs — or any input list containing an `Unregistered`,
`MetaClassifier`, or invalid-ordinal entry — return
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Worked example

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup over { ω, ω+2, 2 } = ω+2, and petz_classification is extensional (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Three dependencies recorded.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. The `verum audit --coord` CLI

`verum audit --coord` walks every `@framework(name, "citation")`
marker in the project (theorems, lemmas, corollaries, axioms) and
projects each unique framework to its `(Framework, ν, τ)`
coordinate. Plain output groups by framework with a per-theorem summary
section; JSON output (`schema_version: 3`) emits `parsed_files`,
`skipped_files`, `frameworks` (each with `origin` and the structured
`ordinal_omega_coefficient` / `ordinal_finite_offset` pair),
`per_theorem`, `malformed`, and `invalid_verify`:

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

Declared MSFS framework labels (Framework, ν, τ)
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 4 theorem-level marker(s) across 4 framework(s):

  ▸ connes_reconstruction  ν=ω  τ=extensional  (1 marker)
    · axiom spectral_reconstruction  —  Connes-Chamseddine 2008  (src/lib.vr)

  ▸ lurie_htt  ν=ω  τ=intensional  (1 marker)
    · axiom yoneda_full  —  Lurie 2009 — HTT 6.2.2.7  (src/lib.vr)

  ▸ petz_classification  ν=2  τ=extensional  (1 marker)
    · axiom monotone_metrics  —  Petz 1996  (src/lib.vr)

  ▸ schreiber_dcct  ν=ω+2  τ=intensional  (1 marker)
    · axiom cohesive_modalities  —  Schreiber arXiv:1310.7930  (src/lib.vr)
```

JSON output (truncated):

```json
{
  "schema_version": 3,
  "parsed_files": 1,
  "skipped_files": 0,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "origin": "catalogue",
      "ordinal": "ω",
      "ordinal_omega_coefficient": 1,
      "ordinal_finite_offset": 0,
      "tau": true,
      "usages": [
        {
          "item_kind": "axiom",
          "item_name": "yoneda_full",
          "citation": "Lurie 2009 — HTT 6.2.2.7",
          "file": "src/lib.vr"
        }
      ]
    }
  ],
  "per_theorem": [],
  "malformed": [],
  "invalid_verify": []
}
```

The structured pair `(ordinal_omega_coefficient,
ordinal_finite_offset)` lets dashboards sort
`{ω, ω+2, 2, 0}` correctly without parsing Unicode glyphs.

---

## 7. The three theory-interop operations

`core.theory_interop.core` provides the three core theory-interoperability
operations:

```verum
public fn load_theory(
    registry: &mut TheoryRegistry,
    theory: Theory,
) -> Maybe<LoadedTheory>;                                    // §10.1

public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,
) -> Maybe<TranslationResult>;                               // §10.2

public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;                                        // §10.3
```

### 7.1 `load_theory` — Yoneda embedding

Registers a named `Theory` (claims and dependency graph) into a
`TheoryRegistry` and returns `Maybe.Some(LoadedTheory)` with a monotonic
registry handle (returning `Maybe.None` if the name is empty or already
registered).

### 7.2 `translate` — Kan extension

Computes conservative/optimistic claim bounds and obstruction severity
`Obs(F) ∈ [0, 1]` from a partial claim index mapping `partial_map` between
`source` and `target`, returning `Maybe.Some(TranslationResult)` (or
`Maybe.None` on invalid indices or duplicate sources).

The §10.2 verdict thresholding (in
`core.theory_interop.coord.TranslationVerdict`):

| Range | Verdict | Admits? |
|---|---|---|
| `Obs(F) == 0` | Morita-equivalence witness | yes |
| `(0, 0.05]` | Strong translation | yes |
| `(0.05, 0.20]` | Moderate translation | yes |
| `(0.20, 0.50]` | Weak translation | yes |
| `(0.50, 1]` | Untranslatable (reject) | no |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — Čech descent

Inspects the registered pairwise translations listed in `translation_pairs`
against `registry` and verifies triangle/composition coherence across overlaps,
returning a `CoherenceResult` with recorded violations and obstruction
severity.

This is the **descent operation** that lets a *web* of theory
translations form a globally consistent picture: the translations
agree on triple overlaps, hence they glue to a single global
section.

---

## 8. Where to look in the codebase

| Surface | Source |
|---------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` and `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` and `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` multi-framework upper bound | `core/theory_interop/coord.vr` |
| `verum audit --coord` plain + JSON output | `crates/verum_cli/src/commands/audit.rs` |
| Structured `Ordinal` type (Cantor normal form) | `core/theory_interop/coord.vr` |
| Auto-induced ε(α) preservation helpers | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. Further reading

- [Framework axioms](framework-axioms.md) — the `@framework(name,
  citation)` system that produces the Articulations consumed here.
- [OC / DC dual stdlib](actic-dual.md) — the dependency-centric side
  of the duality; the source of `Articulation` and `Enactment`.
- [Articulation Hygiene](articulation-hygiene.md) — surface hygiene
  for self-referential constructs that interact with the
  framework-axiom layer.
- [Trusted kernel](trusted-kernel.md) — the kernel rules
  (`K-FwAx`, `K-Refine`) that consume framework axioms.
- The MSFS specification — defines the moduli 2-stack `𝔐` and the
  `(Fw, ν, τ)` projection that this module's API follows. The
  upstream document (Sereda preprint, MSFS) is the normative
  reference for the four strata `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs`
  and the AFN-T proof that `L_Abs == ∅`.
