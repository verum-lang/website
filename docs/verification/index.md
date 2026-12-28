---
sidebar_position: 0
title: Verification
slug: /docs/category/verification
description: "Verum documentation: Verification."
---

# Verification in Verum

Verum connects executable programs, contracts and explicit proofs. The
verification interface must make each result inspectable: the checked
statement, its assumptions, the deciding mechanism and any unfinished work.
Different routes provide different kinds of evidence. Start with
[the kernel boundaries](../architecture/trusted-kernel.md) when a result
will authorize another system's decisions.

This page is the **deep architectural entry point**. It explains *what
problem verification solves in Verum*, *how the compiler encodes that
problem*, and *where each feature lives in the pipeline*. The
subsections that follow it are each a close-up of one layer; read
this page first, then navigate into the layer you need.

:::note{title="Who should read this page"}
Anyone designing proofs, extending the solver, writing a framework
axiom, or auditing the trusted computing base. If you only want to
add a `requires`/`ensures` clause and move on, start at
[Contracts](./contracts.md) instead.
:::

---

## Quick start {#quick-start}

Run a single Verum module that unites a refinement type, a function contract, an SMT-discharged theorem, and an executable `main`:

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. The core thesis

The design goal is a language where a program's contracts, implementation
and proof obligations remain connected through compilation. Refinements
express admissible values, theorem declarations express formal claims,
and verification strategies choose how to investigate those claims.

The connection has several independent obligations: translating the
source statement faithfully, obtaining a valid derivation, checking its
assumptions, and preserving runtime behavior during compilation. Sharing
an AST or an obligation hash helps track those obligations; it does not
prove all of them.

Verum exposes concrete mechanisms for this work: a minimal proof-term
checker, solver integration, framework-citation inventories, comparison
checkers and compiler-attestation records. Their evidence should compose
without being conflated. The [knowledge-system profile](./knowledge-systems.md)
makes that discipline explicit for Noesis and other theory-management systems.

---

## 2. The two-layer dispatch model

Every proof obligation flows through **two independent layers**. The
first picks *what kind of guarantee you want*; the second picks
*which engine delivers it*. Confusing these layers is the single most
common source of misdirected bug reports — most "my proof is slow"
or "my proof doesn't run" issues are mismatches between intent and
engine.

### Layer 1 — `VerificationLevel`

Three-valued enum defined in `verum_verification::level`:

| Level      | Intent                                                 | Pipeline effect                                                                |
|------------|--------------------------------------------------------|--------------------------------------------------------------------------------|
| `Runtime`  | Check on execution; no proof required.                 | Compile refinement checks into bytecode guards. No SMT invocation.             |
| `Static`   | Prove at compile time; fail build if the proof fails.  | Invoke SMT; report failures through the diagnostic pipeline.                   |
| `Proof`    | Prove at compile time AND emit a certificate.          | Invoke SMT or tactic proofs; closed native proof terms (`.vproof` / `verum-native/1`) are checked by the kernel, while opaque SMT solver traces are refused by `replay_smt_cert` with `KernelError::UnsupportedSmtCertificate`. |

Level selection is per-declaration, per-file, or per-project. The
compiler defaults to `Static` for code with refinements and
`Runtime` otherwise; overrides live in `verum.toml` (project),
`@verify(<strategy>)` (declaration), or `--mode` (CLI).

### Layer 2 — `VerifyStrategy`

Thirteen-strategy enum defined in `verum_smt::verify_strategy`, ordered
along a monotone ladder (with `Synthesize` orthogonal):

| Strategy          | Operational meaning                                                                              |
|-------------------|--------------------------------------------------------------------------------------------------|
| `Runtime`         | Emit runtime assertions; no compile-time solver discharge.                                       |
| `Static`          | Conservative static analysis (CBGR, dataflow, constant folding, bounds simplification); no SMT.  |
| `Fast`            | Single-solver SMT with a short bounded timeout (100 ms default).                                 |
| `ComplexityTyped` | Bounded-arithmetic verification over polynomial-time strata.                                     |
| `Formal`          | Portfolio SMT with balanced default timeout (5 s default).                                       |
| `Proof`           | Explicit `proof { … }` tactic block rechecked by the kernel (supports induction).                |
| `Thorough`        | `Formal` plus mandatory `decreases`, `invariant`, and `frame` clauses.                           |
| `Reliable`        | `Thorough` plus dual-solver cross-validation requiring agreement on `unsat`.                     |
| `Certified`       | `Reliable` plus cross-validation and kernel checks (native proof terms use `.vproof` / `verum-native/1`; `verum export` supports `typed-ir` and `owl2-fs` and refuses external proof-assistant formats with exit `106`). |
| `CoherentStatic`  | Certified articulation check paired with symbolic action-coherence claim.                        |
| `CoherentRuntime` | Certified articulation check paired with a runtime coherence monitor.                            |
| `Coherent`        | Compile-time bidirectional articulation and action-coherence verification.                       |
| `Synthesize`      | Inverse search / SyGuS synthesis from the `ensures` specification (orthogonal to the ladder).    |

### Projection to `VerificationLevel`

At the coarse pipeline layer (`VerificationLevel::from_annotation`),
`runtime` maps to `Runtime`, `static` maps to `Static`, and all proof and
SMT strategies (`fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
`reliable`, `certified`, `coherent_static`, `coherent_runtime`,
`coherent`, `synthesize`) project onto `Proof`, while fine-grained routing
and timeout/cross-validation policies are dispatched by `VerifyStrategy`.
Downstream typed converters (`VerifyStrategy::from_attribute_value`,
`VerificationLevel::from_annotation`, `VerifyAttr::from_attribute`) and
CLI `--mode` / `--ladder` / `--coord` flags reject unknown strategy names
rather than ignoring them silently (the surface parser and raw
`Manifest::validate()` accept arbitrary attribute/string forms).

---

## 3. The verification pipeline, end-to-end

The compiler-facing SMT path organizes IR obligations into the stages below.
It is separate from the minimal `.vproof` source bridge. A common goal data
type does not establish that every source form has a faithful translation;
see the [source-to-goal boundary](./knowledge-systems.md#source-to-goal-boundary).

```mermaid
flowchart LR
    A[Typed AST] --> B[Obligation generation]
    B --> C[Translation]
    C --> D[Strategy dispatch]
    D --> E[Solve / prove]
    E --> F[Evidence checks<br/>selected route]
    F --> G[Certificate]
    B -.-> H[Hypotheses<br/>axioms<br/>lemmas]
    H -.-> C
    D -.-> I[Cache]
    I -.-> D
```

### 3.1 Obligation generation

The typed AST pass in `verum_types` emits **IR-level proof
obligations** as it checks each declaration. Sources:

- **Refinement types.** Every `Int { p }`, `List<T> { p }`, or named
  refinement alias lowers to an obligation at each binding site:
  `p` must hold for every input, every assignment, and at every
  return.
- **Function contracts.** `requires p` becomes a hypothesis at the
  body entry; `ensures q` becomes the goal at body exit. Quantified
  clauses (`forall i in 0..len(xs)`) expand into a universally
  quantified formula.
- **Loop specifications.** `invariant p` must hold at every entry and
  exit of the loop body; `decreases m` must shrink on each
  iteration (a well-foundedness check).
- **Theorem declarations.** The IR path represents the stated proposition
  and its premises as obligations. This does not imply support in the
  minimal source bridge: `from_theorem_decl` refuses generic/value
  parameters and `requires` clauses rather than changing the formal goal.
- **Algebraic data type encoding.** Nullary and variant types emit
  structural axioms (disjointness, exhaustiveness) — see
  [ADT encoding](./adt-encoding.md).

Each obligation carries its **source span**, **provenance**
(`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`),
and **hypothesis context** into the next stage. No obligation is
ever emitted without a real span — diagnostics always point at
something the user wrote.

### 3.2 Translation

The `verum_smt::translate` module turns an IR obligation into an
SMT-LIB formula. Key responsibilities:

- **Theory selection.** Int / Real / Bool / Bitvector / Array / String
  / Sequence — each term picks its native SMT sort.
- **Uninterpreted symbols.** A user-defined function that does not
  qualify for reflection becomes an uninterpreted function symbol;
  its arguments' shapes are preserved but its body is hidden from the
  solver.
- **Refinement reflection.** A pure, single-expression, parameterised
  function whose body is inside the translated fragment gets a
  defining axiom that constrains its symbol, so solvers can reason
  about its behaviour. See
  [Refinement reflection](./refinement-reflection.md).
- **Variant encoding.** ADTs use the disjointness/exhaustiveness
  scheme described in [ADT encoding](./adt-encoding.md). The
  translator maintains a registry of variant tags per type so that
  patterns like `x is Cons(_, _)` become sound axioms.
- **Quantifier trigger selection.** `forall` / `exists` clauses get
  triggers extracted automatically from term shapes by
  `verum_smt::translate::PatternExtractor` and validated structurally
  against the `W502` / `W503` / `W504` diagnostics (triggers are
  inferred automatically; there is no manual trigger attribute).
- **Pending-axiom channel.** Length additivity for concat, identity
  for empty collections, array read-through (`arr.update(i, v).at(i)
  == v`), and similar generic algebraic laws are emitted lazily only
  when the obligation references them.

### 3.3 Strategy dispatch

The capability router in `verum_smt::capability_router` classifies
the SMT formula by **which theories and quantifier patterns it
touches**, then consults the `VerifyStrategy` to choose a backend:

```text
Classification        → Preferred backend    → Fallback
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

See [SMT routing](./smt-routing.md) for the full table. The router
is **transparent to the user** — you request a strategy, not a
solver. Swapping or extending solver backends requires no user-code
changes.

### 3.4 Solve / prove

Each strategy translates to a concrete solver invocation:

- `Static` / `Formal`: single `(check-sat)` call with a timeout.
- `Thorough`: a **portfolio race** — multiple solver workers launched in
  parallel, first to return `unsat` wins; on disagreement the result
  is logged as `Split` and escalated.
- `Certified`: cross-validated portfolio verification plus kernel
  formation checks on supported proof obligations.
- `Synthesize`: SyGuS-style function synthesis from the `ensures`
  clause; returns a candidate body + a certificate of its
  correctness.

Every call writes telemetry (theory taxonomy, backend, outcome,
time) to the session statistics cache; see `verum smt-stats`.

### 3.5 Kernel checking and SMT certificates

There are two distinct verification-artifact routes:

- A closed `.vproof` certificate (or portable `verum-native/1` judgment)
  carries an explicit proof term and claimed type for the minimal
  Π/Σ/identity-type checker. `verum check-proof` rechecks that judgment
  directly inside `verum_kernel`.
- `SmtCertificate` carries an opaque solver trace, backend name, rule tag,
  and obligation hash. `replay_smt_cert` validates the schema version,
  known backend, non-empty trace, rule tag, and obligation hash, and then
  returns `Err(KernelError.UnsupportedSmtCertificate)` — SMT certificates
  are **not** trusted or replayed as kernel derivations. The
  `replay_smt_cert_with_obligation` wrapper additionally verifies that the
  certificate's obligation hash matches the caller's expected hash before
  delegating to `replay_smt_cert`.

Hash association prevents exchanging artifacts between named obligations,
but it does not prove a solver trace sound. SMT-discharged obligations
retain trust in the solver and translation layer because solver inference
steps are not independently reconstructed and checked in `verum_kernel`.
Neither a strategy named `Certified` nor a successful audit turns an
opaque SMT result into a minimal proof-term derivation.

See [kernel trust boundaries](../architecture/trusted-kernel.md) for the
implemented checks and [proof-term rules](./trusted-kernel.md) for the
separate minimal calculus.


---

## 4. Where each feature lives in the stack

```mermaid
flowchart TB
    User[User code<br/>contracts + proofs] --> Types[verum_types<br/>obligation emission]
    Types --> Translate[verum_smt::translate<br/>IR → SMT-LIB]
    Translate --> Router[capability_router<br/>theory taxonomy]
    Router --> Adapter1[primary adapter]
    Router --> Adapter2[fallback adapter]
    Router --> Portfolio[portfolio race]
    Adapter1 --> Certificate[SmtCertificate]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>validates envelope, returns Err(UnsupportedSmtCertificate)"]

    TacticDSL[tactic DSL<br/>verum_smt::proof_search] --> NativeProof[Native proof term<br/>verum_kernel::verify_full]
    NativeProof --> Module[checked judgment]
    Logic[pure predicates<br/>refinement reflection] --> Translate
    Framework[framework axioms] --> Registry[Broader CoreTerm registry]
    Cubical[cubical/HoTT terms] --> Registry
```

- **Refinement types & reflected predicates** → encoded as axioms in
  the translator; invisible to the kernel (they constrain
  uninterpreted symbols, not core terms).
- **`theorem`/`lemma` declarations** → elaboration and obligation generation.
  Supported native proof terms are checked against their formal claimed type;
  unsupported exports and source-to-goal correspondence remain explicit.
  The minimal AST converters refuse parameterized or premise-bearing
  theorems, function contracts and refinement types; explicit formal goals
  and the compiler's SMT obligations remain distinct interfaces.
- **`@framework(id, "citation")`** → framework attribution in the broader
  registry. The framework audit inventories those declarations, not every
  component of the execution or translation trust boundary.
- **Cubical / HoTT** → constructors and checking rules in the broader
  `CoreTerm` infrastructure. They are outside the minimal `.vproof` calculus;
  code-generation preservation is a separate obligation.
- **SMT certificates** → `SmtCertificate` envelopes are validated for schema,
  backend, rule tag, and obligation-hash integrity by `replay_smt_cert`, which
  then returns `Err(KernelError.UnsupportedSmtCertificate)` rather than
  admitting an unchecked solver trace into the kernel.

---

## 5. Kinds of obligation, kinds of proof

Not every guarantee looks the same. Verum supports **four distinct
obligation families**, each with its own natural proof technique:

### 5.1 First-order propositional

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. Pure Boolean /
LIA / arithmetic. Every solver handles it; usually sub-millisecond.

### 5.2 Refinement + reflection

`safe_index(xs, i) requires i < len(xs)`. The predicate references
user functions (e.g., `len`). If the function reflects, the solver
reasons symbolically; otherwise it becomes an opaque UF.

### 5.3 Inductive / structural

`length(append(xs, ys)) == length(xs) + length(ys)`. Needs
induction over `xs`. Verum offers three mechanisms:
- `proof by induction(xs)` — the tactic generates cases and base.
- Quantifier axioms from reflected predicates — works for simple
  laws when the solver's quantifier handling cooperates. Refinement
  reflection is non-recursive, so a self-calling predicate does not become
  an axiom.
- Manual structured proof (`have` chain + `ind` tactic) for cases
  the solver can't close directly.

### 5.4 Equational / cubical

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. HoTT
paths, univalence, Glue types. Not discharged by SMT; the kernel
has native rules (`Refl`, `HComp`, `Transp`, `Glue`). See
[Cubical & HoTT](./cubical-hott.md).

### 5.5 Framework-axiom conditional

`Arnold stability proof depends on Lurie higher-topos foundations`.
The axiom is not checked — it is **explicitly trusted** with a
citation. `verum audit` lists every framework axiom in the
dependency cone, so the trust boundary is enumerable and
auditable.

---

## 6. The tactic DSL

A `proof { … }` block is a small program that produces a kernel term
incrementally. Built-in tactic forms recognized by `grammar/verum.ebnf`
and `verum_fast_parser` (full reference in [Proofs](./proofs.md)):

**Decision procedures**: `auto`, `smt`, `omega`, `ring`, `field`,
`simp`, `blast`, `trivial`, `contradiction`, `unfold`, `exact`.

**Structural**: `assumption`, `intro` / `intros`, `split`, `left`,
`right`, `exists`, `witness`, `cases`, `induction`.

**Cubical / HoTT**: `cubical`, `category_simp`, `category_law`,
`descent_check` (plus `refl` for reflexivity).

**Combinators**: `try` / `try ... else`, `first`, `repeat`, `all_goals`,
`focus`, `fail`, `;`, `|`.

**Scaffolding**: `have`, `show`, `suffices`, `let`, `obtain`,
`calc`, `apply`, `rewrite` (`using` modifiers are rejected on proof tactics).

**Escape hatches**: `admit` (assume goal, marked in certificate),
`sorry` (assume goal). Use `verum audit --proof-honesty` and
`verum audit --framework-axioms` to enumerate admitted obligations and
trusted framework dependencies.

The tactic DSL is extensible — custom tactics are declared with the
`tactic` keyword (`tactic name(...) { ... }`), compose built-in and
library tactics through algebraic combinators, and remain outside the
trusted kernel because produced proof terms are rechecked. See
[Tactic DSL](./tactic-dsl.md) for authoring custom tactics.

---

## 7. Framework-axiom stratification

Real-world theorems depend on external mathematical frameworks: a
quantum field theory proof rests on measure theory; a statistical
proof rests on Kolmogorov's axioms; a category theory result may
cite Lurie's HTT. Verum makes this dependency **explicit and
enumerable**:

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

Running `verum audit --framework-axioms` lists every framework
axiom reachable from a module's public API, with citations. The
`--format json` output is machine-parseable for CI enforcement
(e.g., "PR is forbidden if it adds a new framework dependency").

The standard library ships framework axiom modules under
`core/math/frameworks/`, including `lurie_htt`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
`baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_acts`,
`diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic`, and `msfs`. See
[Framework axioms](./framework-axioms.md) for the full inventory
and for authoring new ones.

---

## 8. Gradual migration strategy

A realistic project does not start fully verified. Verum's
gradient lets you climb:

1. **Prototype** — no annotations. Everything is `Runtime`-level;
   `check` and `run` work with zero SMT calls.
2. **Add refinements** — `Int { > 0 }` on a key parameter.
   Default escalates to `Static` level with `Formal` strategy;
   failing proofs surface as build errors. Marking individual
   declarations with `@verify(runtime)` lets you defer failures while
   iterating.
3. **Add contracts** — `requires` / `ensures` on function
   signatures. Proof obligations expand; a helper predicate reflects
   automatically if it is pure and single-expression. Reflection is
   cheap.
4. **Write theorems** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`.
   Now you're writing proofs, not just annotations.
5. **Certify** — `@verify(certified)` on the
   theorems and functions that require cross-validated checking and
   kernel formation verification.
6. **Replay & audit** — `verum check-proof <file.vproof>` to re-verify
   native certificates through the trusted kernel, and
   `verum audit --external-prover-replay` for supported schema checks in
   external provers. Note that `verum export` supports `typed-ir` and
   `owl2-fs`, and refuses external proof-assistant formats (`lean`, `coq`,
   `agda`, `dedukti`, `metamath`) with exit code `106` before writing any
   files.

See [CLI workflow](./cli-workflow.md) for the complete command
set; see [Proof corpora](./proof-corpora.md) for how
large-scale corpora are structured on Verum.

---

## 9. What verification does NOT do

Honesty is part of the design. The compiler **does not**:

- **Eliminate every bug.** Verification proves the *properties you
  write down.* Correctness of the specification itself is outside
  the system.
- **Eliminate the solver from the TCB for SMT obligations.**
  `Fast`, `Formal`, `Thorough`, `Reliable`, and `Certified` rely on the
  SMT solver and translation layer for SMT-discharged obligations, because
  `replay_smt_cert` returns `Err(KernelError.UnsupportedSmtCertificate)`
  rather than accepting opaque solver traces as kernel derivations.
  Independent kernel checking applies to closed native proof terms
  (`.vproof` / `verum-native/1`).
- **Handle unbounded concurrent non-determinism.** Async reasoning
  is sequential (happens-before + well-founded
  scheduling); arbitrary preemption is not a first-class
  verification target. Use `@lock_level(level: N)` and `@lock_order`
  to check lock-acquisition ordering for deadlock freedom.
- **Replace testing.** Proofs cover the abstract machine; testing
  covers the concrete one (float precision, OS quirks, ABI
  edges). Run both.
- **Replace review.** A `@framework` axiom is as trustworthy as
  its citation. If the citation is wrong, the proof is vacuous.
  Framework axioms must be reviewed by the maintainer.

---

## 10. Reading sequence

If you're new to Verum verification and want the full picture,
read the subsections in this order:

1. [Contracts](./contracts.md) — the annotation language.
2. [Refinement reflection](./refinement-reflection.md) — how
   refinement types extend with user-defined logic.
3. [ADT encoding](./adt-encoding.md) — how sum types are axiomatised.
4. [SMT routing](./smt-routing.md) — how obligations reach a
   solver.
5. [Solver tuning](./solver-tuning.md) — every config knob
   the solver subsystem exposes, with copy-paste recipes for
   common workflows (latency-sensitive, CI, debugging,
   research).
6. [Proofs](./proofs.md) — the tactic DSL.
7. [Tactic DSL](./tactic-dsl.md) — authoring custom tactics.
8. [Trusted kernel](./trusted-kernel.md) — the LCF core.
9. [Counterexamples](./counterexamples.md) — what the solver
   returns when proof fails.
10. [Proof export](./proof-export.md) — envelope format,
    cross-tool import.
11. [Cubical & HoTT](./cubical-hott.md) — equational reasoning
    beyond SMT.
12. [Framework axioms](./framework-axioms.md) — stratified trust.
13. [Gradual verification](./gradual-verification.md) — the
    strategy spectrum (full reference).
14. [CLI workflow](./cli-workflow.md) — end-to-end command use.
15. [Proof corpora](./proof-corpora.md) — how large-scale
    proof corpora are structured on Verum.
16. [Proof-honesty audit](./proof-honesty.md) — proof-body classification,
    source diagnostics and the JSON output of `verum audit --proof-honesty`.
17. [Coord-consistency + framework-soundness audits](./coord-consistency-audit.md)
    — `verum audit --coord-consistency` (supremum-of-cited-coords gate)
    and `verum audit --framework-soundness` (corpus-side K-FwAx
    classifier), bridging kernel-time and audit-time soundness checks.
18. [Operational coherence](./coherence.md) —
    `core/verify/coherence.vr`: `CoherenceCert` carrier protocol,
    3-way `CoherenceVerdict` sum, concrete `IdentityCoherenceCert`
    instance, and the `coherent_static` / `coherent_runtime` / `coherent`
    `VerifyStrategy` rungs (ν = ω·2+3 / ω·2+4 / ω·2+5).

If you only have ten minutes, read
[Gradual verification](./gradual-verification.md) and
[Trusted kernel](./trusted-kernel.md). They together cover 80% of
the design.

---

## 11. The multi-kernel discipline

Verum compares direct proof-term checking with a Normalisation-by-Evaluation
implementation. Both consume the same certificate language and share
syntax and universe-level representations. A third registry slot,
`KernelV0Kernel`, invokes the direct checker before checking bootstrap
manifest policy; it is not an independent third term-checking algorithm.

The in-process differential audit, mutation audit and Lean reference-checker
audit exercise complementary failure modes. Positive controls establish
supported cases; rejecting controls and an always-accept test double check
that failures are observable. Agreement on these inputs is regression
evidence, not a general soundness proof or a claim of unique technology.

See [differential verification](./two-kernel-architecture.md) for the
mechanisms and [the Noesis profile](./knowledge-systems.md) for how to
record their separate results.

---

## 12. Beyond the kernel — meta-soundness layers

Additional modules describe reflection, theory dependencies, separation
logic and compiler preservation obligations. Their contribution must be
read at the level they implement:

- **Reflection and foundation inventories** record declared metatheory
  requirements. A universe lift or a set-inclusion check on requirement
  labels is not a proof of a theory's own consistency.
- **Separation reasoning** has explicit heap assertions and bridge-fidelity
  classifications. Preservation through the selected bridge is part of
  the claim, not an implication of its name.
- **Codegen attestation** records proposed simulation invariants and their
  evidence status. A cited compiler theorem does not automatically verify
  Verum's lowering passes.
- **The `kernel_v0` corpus** describes bootstrap judgments and manifests.
  The registry's Rust wrapper checks these declarations; it does not
  execute a self-hosted Verum checker.

These surfaces support an ambitious goal: inspectable dependencies from
foundations through programs and operational behavior. Each added mechanism
needs its own executable contract and evidence before downstream results
can rely on it.

---

## 13. The full audit gate catalog

Every verification claim is mechanically inspectable. `verum audit`
exposes **51 individual audit gates** across eight inspection bands plus
the `--bundle` aggregator (52 gate flags in total), alongside seven
command-specific output and selection modifiers: `--backend`, `--details`,
`--direct-only`, `--docker` (container backend modifier for
`--cross-format-roundtrip`), `--format`, `--no-coord` (skips the
default-on per-theorem coord audit during bare `verum audit`), and
`--strict`.

**Kernel-soundness band** (12 gates): `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`.

**ATS-V band** (6 gates): `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` ·
`--yoneda`.

**Framework + citation band** (10 gates): `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Hygiene + coherence band** (7 gates): `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`.

**Cross-format + export band** (3 gates): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Mechanisation + coverage band** (6 gates): `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Tooling band** (2 gates): `--proof-term-library` ·
`--signatures`.

**Precompiled-stdlib + registry band** (5 gates):
`--stdlib-layers` (layer classification over the embedded archive) ·
`--proof-archive` (decodes the archive's `theorems` table and
re-resolves each) · `--cross-format-roundtrip` (per-theorem roundtrip
over every `theorem` / `lemma` / `corollary`) ·
`--trust-extension-report` (per-rule proved/admitted snapshot) ·
`--attribute-registry` (exports every attribute the compiler knows,
with targets and arity).

**Aggregator**: `--bundle` runs configured audit gates and publishes current
execution receipts in `target/audit-reports/bundle.json`, with a fresh run ID and
executable hash. `checks_passed` records execution status; `l4_load_bearing` is
false. The bundle does not load older per-gate reports as evidence and does not
certify every theorem or verification layer. Use [native proof replay](../tooling/native-proof-replay.md)
for exact-run certificate admission.

See [Soundness gates](./soundness-gates.md) for the
predicate-level formalisation and
[ATS-V → audit protocol](../architecture-types/audit-protocol.md)
for the band-by-band detail and JSON schemas.

---

## Feature inventory

Summary of the verification components across this section:

**Verification core**

- **Two-layer dispatch** — `VerificationLevel` × `VerifyStrategy`
  with machine-checked policy table (`evaluate_attempt`). Thirteen
  strategies in the gradual ladder.
- **Refinement types + reflection** — pure user predicates lifted
  into solver axioms, including projections over record fields and
  protocol methods.
- **ADT encoding** — native SMT datatypes per variant with cached sort
  reuse.
- **Cubical / HoTT primitives** — `PathTy`, `HComp`, `Transp`,
  `Glue` as first-class kernel rules with subterm validation.
- **Tactic DSL** — block-form combinators, Quote/Unquote/GoalIntro
  meta-programming, cog-level tactic-package registry (Project
  &gt; ImportedCog &gt; Stdlib shadowing), and standard-library tactic
  modules.
- **Counterexample lifecycle** — extract → syntactic
  minimization (pure, always-on) → semantic minimization
  (delta-debugging, Thorough/Certified) → fix suggestions.
- **Trigger diagnostics** — W502 / W503 / W504 structural
  validation of every quantifier trigger.

**Trust boundary**

- **Minimal certificate checker** — closed Π/Σ/identity-type terms;
  its authority is separate from broader `CoreTerm` mechanisms.
- **NbE comparison** — an alternative algorithm with shared syntax and
  universe-level helpers.
- **SMT certificate envelopes** — `replay_smt_cert` validates envelope
  schema, backend, rule tag, and obligation hash before returning
  `Err(KernelError.UnsupportedSmtCertificate)`; solver traces are not
  replayed or trusted as kernel proof derivations.
- **Foundation and reflection inventories** — declared requirements and
  policy checks, distinct from consistency proofs.
- **Separation logic and compiler attestation** — explicit bridge and
  preservation obligations with their individual evidence status.
- **`kernel_v0` bootstrap corpus** — Verum-side rule descriptions and
  a manifest-backed wrapper around the direct checker.

**Outputs**

- **Export (`verum export`)** — supports `typed-ir` (single-file versioned
  typed AST) and `owl2-fs` (OWL 2 ontology); refuses external
  proof-assistant formats (`lean`, `coq`, `agda`, `dedukti`, `metamath`)
  with exit code `106` before writing any output; see
  [Proof export](./proof-export.md).
- **Program extraction** — Curry-Howard lifting of constructive
  proofs into runnable code (Verum / OCaml / Lean / Coq) via
  `@extract` / `@extract_witness` / `@extract_contract` plus the
  `realize="<fn>"` directive for native-binding wrappers.

**Observability**

- **Obligation-level profiling** — `--profile-obligation`
  breakdown with per-obligation timings.
- **Solver diagnostic side channels** — `--dump-smt` /
  `--solver-protocol` / `--lsp-mode` threaded through every solver adapter.
- **`core.verify` stdlib** — user-facing surface mirroring the
  compiler's `VerificationLevel` / `ProofAttempt` /
  `VerificationOutcome` / `CoherenceCert` / certificate-envelope types.
- **SmtCertificate envelope (schema v1)** — `schema_version` gate,
  `verum_version` + `created_at` + free-form `metadata`,
  machine-checked schema validation prior to `UnsupportedSmtCertificate`
  refusal on replay.
- **Audit gate catalog** — 51 individual inspection gates across eight
  bands plus the `--bundle` aggregator recording per-run execution receipts
  (`l4_load_bearing: false`) and seven command-specific modifiers.

## See also

- [Architecture → trusted kernel](../architecture/trusted-kernel.md)
  (hardware/ABI perspective on the same kernel)
- [Architecture → SMT integration](../architecture/smt-integration.md)
  (integration points for replacing backends)
- [Language → refinement types](../language/refinement-types.md)
  (surface syntax)
- [Tooling → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
