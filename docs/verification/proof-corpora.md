---
sidebar_position: 8
title: Proof Corpora
description: How large-scale proof corpora are structured on Verum — layout, stratification, status tracking, release-gate CI.
---

# Proof corpora

Verum's verification infrastructure — the layered `@verify(...)`
dispatch, `@framework(name, "citation")` axiom attribution, the
LCF-style `verum_kernel`, `verum audit --framework-axioms`,
`verum audit --proof-honesty`, and `verum check-proof` — is designed to
support **any** large-scale proof corpus.

This page describes what a proof corpus on Verum looks like: its cog
layout, the way it stratifies theorems by trust, the audit inventories
enforced in CI, and the publication workflow that keeps every trusted
assumption and certificate replayable.

## Quick start {#quick-start}

Run a minimal stratified corpus file containing a base lemma and a derived theorem verified together:

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## What a proof corpus is

A proof corpus is an external project — a cog in Verum's package
registry — that:

1. Declares a collection of `theorem`, `lemma`, `corollary`, and
   `axiom` items spanning a defined mathematical or scientific subject.
2. Stratifies its declarations by `@framework(name, …)` tags so the
   trusted boundary is enumerable via
   `verum audit --framework-axioms` and checked for mutual consistency
   via `verum audit --framework-conflicts`.
3. Opts into the `@verify(certified)` strategy for release-gate
   theorems and lower strategies (`fast` / `static` / `formal` /
   `proof` / `thorough`) for internal lemmas.
4. Replays native proof certificates (`verum-native/1`, `.vproof`)
   through the trusted kernel (`verum check-proof`), keeping every
   admitted assumption and source correspondence explicit.

A corpus is not a stdlib extension — it is a *consumer* of Verum.
Verum's stdlib provides the primitives (`core.math`,
`core.theory_interop`, `core.proof.tactics`, `core.verify`); corpora
assemble them into discipline-specific theorem libraries.

## Typical layout

A Verum proof corpus is an ordinary cog with extra organisational
conventions:

- a `Verum.toml` with a research-profile manifest (timeouts,
  `[verify]` defaults and named profiles, allowed framework-axiom set);
- `src/` split into layered subdirectories, from foundations toward
  increasingly stratified content. Typical layer names used by physical
  / categorical corpora:
    - **foundations** — the corpus's atomic types, invariants, balance
      equations;
    - **combinatorial** — enumerative or finite-structure content that
      underwrites the analytical layer;
    - **analytical** — exponents, asymptotics, convergence (Banach or
      stronger);
    - **statistical** — entropy, metric, information-theoretic content;
    - **categorical** — Grothendieck site, cohesive modalities,
      ∞-topos closure (framework-conditional);
    - **hott** — Lawvere fixed-point–style self-reference, path-valued
      theorems, HoTT-specific identity reasoning;
    - **core_theorems** — top-level results the corpus is organised
      around;
    - **fundamental_closures** — the release-gated headline theorems
      that consumers cite downstream;
- a `tests/` tree with regression tests, numerical-reference
  cross-checks, and negative controls that verify altered conclusions
  are rejected;
- a `certificates/` tree holding native `.vproof` certificates checked
  by `verum check-proof` (plus any typed-IR or OWL 2 ontology exports
  produced by `verum export --to typed-ir` or
  `verum export --to owl2-fs`);
- machine-generated audit reports emitted from `verum audit` and
  `verum verify --ladder --ladder-format json`.

Any corpus that follows this layout qualifies for the release-gate CI
treatment described below.

## Stratification

Corpora that mix rigorous-core and framework-conditional content
stratify theorems into four tiers:

| Stratum                       | Description |
|-------------------------------|-------------|
| **Rigorous core**             | Provable from first principles inside Verum's dependent / refinement / cubical type theory. The highest-rigour tier; no `@framework` tags on the theorem itself. |
| **Framework-conditional**     | Relies on postulated results from external mathematical frameworks (e.g. Lurie HTT, Schreiber DCCT, Connes reconstruction, Petz classification, Arnold–Mather catastrophe, Baez–Dolan coherence). Every such dependency is declared via `@framework(name, "citation")`. |
| **Stratified / interpretive** | Mixed-rigour content — partially rigorous, partially interpretive; clearly separated from the certified core. |
| **Miscellaneous**             | Historical notes, corollaries, definitional unpackings. |

The `@framework` markers make the strata machine-checkable:
`verum audit --framework-axioms` enumerates every framework-conditional
declaration in the corpus along with its citations, and
`verum audit --framework-conflicts` rejects incompatible foundation
combinations (such as UIP paired with univalence).

## Why every Verum feature matters for a corpus

| Verum feature           | Corpus use-site |
|-------------------------|-----------------|
| **Refinement types**    | `type FiniteDim is Dimension { self == 7 };` pins a domain constraint at the type level — the verification engine discharges compatibility at every call site without run-time checks. |
| **Dependent Σ / Π**     | Length-indexed arrays (e.g. of Kraus operators); Π-types for tower constructions; Σ-types for spectral-triple data. |
| **Cubical HoTT**        | Path-valued theorems (`Path<A>(ρ*, φ(ρ*))` is computational, not axiomatic). Hard-problem meta-arguments (Gödel-Lawvere positivity) require path types. |
| **`@framework(...)`**   | Every citation from Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan is a typed attribute. `verum audit --framework-axioms` enumerates the exact set. |
| **`verum verify`**      | Discharges refinement and `ensures` obligations via the verification capability router, and evaluates `@verify(...)` annotations across the 13-strategy ladder (`--ladder`). Counterexamples surface automatically in the diagnostic when a step fails. |
| **`verum check-proof`** | Replays closed `.vproof` certificates through `verum_kernel`, including universe-lift meta-checks (`--meta-mode`). |
| **`verum export`**      | Emits versioned typed IR (`--to typed-ir`) and OWL 2 Functional Syntax ontologies (`--to owl2-fs`). Foreign proof targets (`coq`, `lean`, `dedukti`, `agda`, `metamath`) are rejected until exact statement-preserving proof translation is enabled; see **[Proof export](./proof-export.md)**. |
| **`verum audit`**       | The release-gate auditor. Enumerates framework axioms (`--framework-axioms`), detects foundation conflicts (`--framework-conflicts`), checks syntactic proof-body shapes (`--proof-honesty`), and checks `@verify(...)` ladder monotonicity (`--verify-ladder`). |

## Status tracking

Corpora track theorem status directly from machine-readable CLI output
rather than hand-maintained tables:

- `verum audit --framework-axioms --format json` — every `@framework`
  dependency and citation;
- `verum audit --proof-honesty --format json` — syntactic classification
  of every top-level `axiom`, `theorem`, `lemma`, and `corollary`
  (including parse and source diagnostics);
- `verum verify --ladder --ladder-format json` — per-declaration
  `@verify(strategy)` dispatch verdicts across the verification ladder.

A corpus CI script compares these JSON reports against committed
baselines so regressions — such as a rigorous-core theorem dropping to a
coarser `@verify(...)` strategy, a silent new `@framework` dependency,
or an unexpected `axiom` or `admit` — fail the build explicitly.

## Release-gate CI integration

A typical CI pipeline for a proof corpus on Verum runs four gates:

1. **Parse + type-check** — `verum check`. Fails on any parse or type
   error.
2. **Full verification** — `verum verify --mode proof` (and
   `verum verify --ladder --ladder-format json` to enforce the declared
   `@verify(...)` strategy per declaration). Fails on any unproved
   obligation or verification failure.
3. **Framework-axiom and conflict audit** —
   `verum audit --framework-axioms --format json` and
   `verum audit --framework-conflicts`. Output is compared against a
   committed baseline; CI fails if the trusted axiom set drifts or
   introduces an incompatible foundation pair.
4. **Proof-honesty inventory + certificate replay** —
   `verum audit --proof-honesty --format json` to flag missing proof
   bodies, admissions, or vacuous contracts, paired with
   `verum check-proof` on the corpus's committed `.vproof` certificates
   and negative-control tests that confirm altered conclusions are
   rejected.

Large corpora can enable the per-theorem closure-hash cache
(`verum verify --closure-cache`) or a shared distributed verification
cache (`verum verify --distributed-cache <URL>`) to reuse verified
results across CI runs.

## Publication and re-check

A corpus ships as three artefacts:

1. **The Verum source** (the cog itself). Anyone with a Verum toolchain
   can re-run `verum check` and `verum verify` and reproduce the exact
   verification verdicts.
2. **The native proof certificates** (the `certificates/` tree of
   `.vproof` / `verum-native/1` artifacts). Reviewers can replay them
   through `verum check-proof` (including `--meta-mode`) and cross-check
   any companion `typed-ir` or `owl2-fs` exports.
3. **The audit reports** (from `verum audit --framework-axioms
   --format json` and `verum audit --proof-honesty --format json`).
   Anyone reading them sees the full trusted boundary and declaration
   inventory at a glance.

The combination keeps every claim checkable across the Verum
verification pipeline, the trusted kernel checker, and the
human-reviewable axiom inventory.

## Promotion progress: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` provides a **syntax-only** inventory
(`schema_version: 3`, `evidence: "syntax-only"`,
`kernel_replayed: false`) that classifies every top-level `axiom`,
`theorem`, `lemma`, and `corollary` into nine kinds
(`axiom-placeholder`, `theorem-admitted`, `theorem-vacuous`,
`theorem-no-proof-body`, `theorem-trivial-true`, `theorem-axiom-only`,
`theorem-single-application`, `theorem-single-step`,
`theorem-multi-step`) and writes plain text or JSON (`--format json`) to
stdout. Because it inspects syntax rather than replaying certificates,
use it to organise review rather than as proof authority.

Promoting a postulated `axiom` to a genuine `theorem` requires:

1. **State the mathematical claim in full** — preserve its quantifiers,
   scope, and explicit assumptions rather than collapsing it to a
   vacuous `ensures true` or boolean accessor check.
2. **Define the formal carriers and relations** — connect the theorem's
   terms to the interfaces shipped under `core.math.*` (or the corpus's
   own foundation modules) with real invariants.
3. **Construct a checked proof term of that exact statement** — keep
   every remaining premise visible in the theorem's signature and
   discharge the proof without silent admissions.
4. **Verify with certificate replay and negative controls** — replay
   the certificate through the kernel and confirm that materially
   altered conclusions or weakened premises are rejected.

See **[Proof-honesty audit](./proof-honesty.md)** for the audit walker,
all nine classification kinds, the v3 JSON schema, and the boundary
between syntactic inventories and certificate replay.

## See also

- **[Trusted kernel](./trusted-kernel.md)** — the LCF core every
  corpus's certificates pass through.
- **[Framework axioms](./framework-axioms.md)** — how
  `@framework(name, "citation")` surfaces stratification.
- **[Proof export](./proof-export.md)** — admitted export targets,
  native certificate formats, and conditions for foreign proof export.
- **[Proof-honesty audit](./proof-honesty.md)** —
  `verum audit --proof-honesty` walker, nine-kind classification, and
  `axiom` → `theorem` promotion discipline.
- **[CLI workflow](./cli-workflow.md)** — `verum audit`,
  `verum verify`, `verum check-proof`, and `verum export` command
  reference.
