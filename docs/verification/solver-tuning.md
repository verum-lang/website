---
sidebar_position: 31
title: Solver Tuning
description: Complete reference for tuning Verum's formal verification engine — solver-agnostic budgets, strategies, profiles, per-module overrides, subsystem parameters, and workflow recipes.
---

# Solver Tuning

This page is the **operator's manual** for Verum's solver-agnostic
verification engine: budgets, strategies, profiles, per-module overrides,
and subsystem tuning knobs for quantifier elimination, interpolation,
static verification, separation logic, unsat cores, parallel portfolios,
and result caching.

If you only want to raise a per-function budget, use
`@verify(thorough)` and stop reading. If you need to bound
memory in CI, tune quantifier elimination or interpolation, or
debug a stuck proof, this page is the one to bookmark.

Underlying solver implementations are compiler internals; public
manifests and CLI flags expose strategy-level and subsystem-level controls
rather than vendor-specific backend tables.

## Quick recipes — symptom to knob {#symptom-to-knob}

| Symptom | First knob to adjust | Where |
|---|---|---|
| Single hard function times out | `@verify(thorough)` (2× timeout + portfolio race) | Function attribute |
| Inspect generated solver queries or per-clause timings | `verum verify --dump-smt <DIR>` / `--profile-obligation` | CLI flag |
| CI build spending too long verifying | `--timeout <SECS>` or `[verify] total_budget` | CLI / `verum.toml` |
| Quantifier loops / `forall` returning `Unknown` | Tune quantifier elimination / MBQI / E-matching limits | `[verify.solver.qe]` |
| Audit-grade proof requiring cross-check | `@verify(certified)` or `verum verify --mode certified` | Attribute / CLI |
| Fast iteration during prototyping | `@verify(runtime)` or `verum verify --mode runtime` | Attribute / CLI |

---

## Quick start {#quick-start}

Keep proof goals in decidable linear integer arithmetic (`QF_LIA`) so the SMT solver discharges them in milliseconds under the default solver budget:

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## How to read this page

Each subsection covers **one configuration struct** in the
verification stack. For each, you see:

- **Owner** — which subsystem owns the struct.
- **Where it's set** — manifest section, CLI flag, or `@verify`
  attribute.
- **Default** — the value you get from `Default::default()`.
- **Effect** — what changing the value actually does.
- **Wiring scope** — which solver-adapter parameter scope (global,
  Config, or Solver) the field reaches; see [scope discipline](#parameter-scope-discipline)
  for why this matters.

Every field listed controls the corresponding solver invocation.

:::info{title="Manifest configuration"}
`[verify.solver]` and its sub-tables deserialize with `deny_unknown_fields`:
a misspelled key or table fails the parse and names the offender. A
partial table is fine — every field defaults, so setting one key leaves
its siblings and the other tables alone.

Sub-table names follow the verification subsystem: `[verify.solver.qe]`,
`[verify.solver.interpolation]`, `[verify.solver.static]`,
`[verify.solver.bisimulation]`, `[verify.solver.sep_logic]`,
`[verify.solver.unsat_core]`, `[verify.solver.optimizer]`,
`[verify.solver.parallel]`, and `[verify.solver.cache]`.

Top-level verification budgets (`solver_timeout_ms`, `default_strategy`,
`total_budget`, `slow_threshold`), named `[verify.profiles.<name>]`
profiles, and `[verify.modules."<path>"]` overrides live directly under
`[verify]`. Two internal structs on this page—`RefinementConfig` and
`SubsumptionConfig`—inherit their budgets from `[verify]` rather than
exposing dedicated manifest tables.
:::

---

## Three layers of tuning

When you tune the solver, the value flows through three
nested layers:

```
verum.toml [verify.*]            ← persistent project policy
   ↓
CLI flag (--solver, --timeout)   ← per-invocation override
   ↓
@verify(strategy) attribute      ← per-function override
```

The **most-specific** layer wins. The planned precedence order
(highest → lowest; note that `[verify.modules."<path>"]` and
`fail_on_divergence` are currently parsed as forward-looking manifest keys
and not yet wired into verification dispatch):

1. CLI flag (`verum verify --timeout 60`, in integer seconds)
2. Active manifest profile (`[verify.profiles.<name>]` when
   `--verify-profile <name>`)
3. Per-module manifest override (`[verify.modules."<path>"]`)
4. Top-level `[verify]` / `[verify.solver]`
5. `@verify(strategy)` attribute on the function
6. Built-in default

Within layer 4 (manifest), the structs below are the
authoritative schema.

---

## Verification budgets, profiles, and module overrides {#verification-budgets-profiles-and-module-overrides}

Most projects only need top-level `[verify]` settings, named profiles
selected with `verum verify --verify-profile <name>`, and per-module
overrides:

```toml
[verify]
default_strategy      = "formal"     # @verify default (`verum verify` CLI defaults to `--mode proof`)
solver_timeout_ms     = 10_000       # base budget; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # forward-looking manifest key

[verify.modules."crypto.signing"]    # forward-looking per-module override key
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — refinement-type subtyping

**Owner**: `verum_types::refinement::RefinementChecker`.

**Where set**: Top-level `[verify]` (`solver_timeout_ms`) and per-module
overrides (`[verify.modules."<path>"]`).

**Use when**: every time the type checker proves a
refinement subtyping `T{φ1} <: T{φ2}` — which is everywhere
refinements appear, including function args, return types,
and `let` bindings.

| Field | Default | Effect |
|-------|--------:|--------|
| `enable_smt` | `true` | When `false`, fall back to syntactic-only subsumption — fast but conservative (rejects valid programs that need formal solving). |
| `timeout_ms` | `100` | Per-query verification budget. The spec mandates 10–500 ms for refinement checks; values outside that range trigger a warning at type-check time. |
| `enable_cache` | `true` | Memoise verification conditions by their SHA-256 fingerprint. Disabling adds ~30% to total verification time. |
| `max_cache_size` | `10 000` | LRU bound. Each entry is ~512 B, so 10 k entries ≈ 5 MB. |

**Recipe — fast IDE feedback**:

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # bigger cache = more reuse
```

**Recipe — strict CI**:

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # generous; CI cares about correctness, not latency
```

---

## QEConfig — quantifier elimination

**Owner**: `verum_smt::quantifier_elim::QuantifierEliminator`.

**Used by**: invariant synthesis, weakest-precondition
computation, refinement projection.

| Field | Default | Effect |
|-------|--------:|--------|
| `timeout_ms` | `5 000` | Per-QE-call solver budget. |
| `max_iterations` | `10` | Reserved for iterative quantifier elimination (currently unused). |
| `use_qe_lite` | `true` | Try the solver's `qe-light` tactic first — fast for linear arithmetic. |
| `use_qe_sat` | `true` | SAT-preprocess Boolean-heavy formulas before QE. |
| `use_model_projection` | `true` | Model-based projection for non-linear cases. |
| `use_skolemization` | `true` | Skolem-functions fallback when QE-lite + projection fail. |
| `simplify_level` | `2` | See chain table below. |

`simplify_level` maps to escalating solver tactic chains:

| Level | Chain |
|-------|-------|
| `0` | `skip` (identity — no rewriting) |
| `1` | `simplify` |
| `2` (default) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

Higher levels produce smaller / more readable invariants but
spend more time. `0` is useful when you want to feed the
QE result directly to a downstream rewriter that has its
own simplifier.

---

## InterpolationConfig — Craig interpolation

**Owner**: `verum_smt::interpolation::InterpolationEngine`.

**Used by**: compositional verification (split a hard goal
into A ⇒ I, I ∧ B ⇒ ⊥), inductive-invariant synthesis (use
interpolant as candidate invariant).

| Field | Default | Effect |
|-------|---------|--------|
| `algorithm` | `MBI` | Pick: `McMillan` (proof-based, strongest), `Pudlak` (dual, weakest), `Dual` (combines), `Symmetric` (avoids McMillan/Pudlak bias), `MBI` (model-based, solver-native), `PingPong` / `Pogo` (specialised). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Run `simplify` on the result before returning. |
| `timeout_ms` | `Some(5 000)` | Per-interpolation solver budget; `None` = unbounded (only for offline runs). |
| `proof_based` | `false` | Reserved for proof-based fallback. |
| `model_based` | `true` | Reserved for MBI fallback hint. |
| `quantifier_elimination` | `true` | When `false`, MBI's `project_onto_shared` skips QE and returns the original formula. McMillan correctness (`A ⇒ I`) is preserved; the `I ∧ B ⇒ ⊥` half degrades. |
| `max_projection_vars` | `100` | Reject MBI projection when the elimination set is larger — exponential in some theories. |

**Recipe — large heaps**:

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # ~30% encoder reduction
max_projection_vars  = 50         # bail earlier on blowup
```

---

## StaticVerificationConfig — bounds / safety

**Owner**: `verum_smt::static_verification::StaticVerifier`.

**Used by**: compile-time elimination of runtime checks
(controlled internally via `CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination`).

| Field | Default | Effect |
|-------|--------:|--------|
| `timeout_ms` | `30 000` | Global wall-clock for the entire verifier pass. |
| `constraint_timeout_ms` | `100` | Per-constraint solver budget — triggers graceful degradation (constraint stays in runtime CFG instead of being eliminated). |
| `enable_proofs` | `true` | Request solver proof generation. |
| `enable_unsat_cores` | `true` | Extract minimal unsat cores for diagnostics. |
| `minimize_cores` | `true` | Iterate to find a *minimal* core (more expensive). |
| `enable_caching` | `true` | Proof-cache lookups across runs. |
| `max_cache_size` | `10 000` | LRU bound on the proof cache. |
| `enable_parallel` | `false` | Reserved — current solver-adapter contexts are not Send/Sync. |
| `num_workers` | `cpus().max(4)` | Reserved. Floored at 4, so a 2-core machine still records 4. |
| `auto_tactics` | `true` | Use the solver's tactic auto-selection when constructing solvers. |
| `memory_limit_mb` | `Some(4096)` | Process-wide memory ceiling — see [parameter-scope discipline](#parameter-scope-discipline) for why this is global, not per-solver. |

---

## Fixedpoint engine — Horn clauses and recursive relations

The Rust integration API `verum_smt::fixedpoint::FixedPointEngine` solves
constrained Horn clauses (CHC) and recursive relations over the compiler's
internal fixedpoint solver. Registering a relation transfers
its declaration to the engine and returns a shared handle. The declaration
retains its exact argument types, including bitvector widths and named sorts.
Facts preserve literal values; Horn clauses bind their declared variables
universally and retain their constraints. `RecursivePredicate.vars`,
`DatalogRule.vars`, and `CHC.vars` declare those binders explicitly;
undeclared symbolic constants are rejected. Every recursive premise and guard
participates in the implication. Recursive definitions are validated completely
before their rules are installed. Registering a relation alone adds no facts.
An unseeded recursive cycle therefore derives nothing in the least fixed point.

For a derivability query, `Sat` means the queried atom follows from the
registered rules, and `Unsat` means it does not. `Unknown` is inconclusive;
it must not discharge a proof obligation. Set engine and resource limits
through solver-agnostic engine parameters passed to `set_params`. A solver
answer is not a kernel-checked proof certificate.

`validate_solution` checks a complete proposed interpretation against every
original rule, background assertion and supplied global property. Each relation
has explicit, distinct symbolic parameters in its registered argument order.
Its body must be a quantifier-free theory formula over those parameters;
recursive predicate references, unbound symbols and hidden function definitions
are refused. Missing or unknown interpretations and mismatched argument types
are errors. A false background assertion is checked as an obligation, rather
than assumed to make every proof vacuous.

Validation uses a fresh solver and accepts only when every negated obligation
is unsatisfiable. `validate_solution_with_config` accepts a `ContextConfig` for
this check; an unknown result retains its reason as an error. Acceptance
establishes an inductive overapproximation, not the least fixed point or source
program correctness. Raw query answers are exposed separately and are not
converted into empty solutions. A predicate body such as `x >= 0` is a property
of that relation's states, not an unconditional global invariant.

`RecursiveProgramVerifier.verify_recursive_program` checks an explicit
`RecursiveProgram`: relation declarations, Horn rules and universally quantified
`VerificationCondition` values. Each condition binds its inputs, outputs and
intermediate variables, specifies reachable relation hypotheses and path
constraints, and states the required assertion. All relations are registered
before rules, allowing mutual recursion. Missing definitions or safety
conditions, unknown relations, unbound variables and mismatched types are
errors; an intentionally empty relation needs an explicit false-guard rule.

The verifier lowers each assertion's negation to a fresh violation relation.
It returns `Verified` only when every violation is unreachable, or `Refuted`
with the failing condition's index and any raw backend answer. An unknown result
is an error, including resource exhaustion. Each call uses a fresh engine so
previous models and failed registrations cannot affect later checks.
`verify_recursive_program_with_params` accepts fixedpoint engine and resource
parameters; the default call uses the SPACER CHC algorithm and the standard
verification timeout.

This is partial correctness of the supplied model. The caller must establish
that its rules cover the actual program and that its conditions express the
intended contract. Termination is a separate check over the explicit self-call
model and ranking function; neither result establishes source correspondence
or supplies a kernel-checked certificate.

This is a Rust solver integration API, not a Verum source annotation.

---

## SubsumptionConfig — refinement subtyping internals

**Owner**: `verum_smt::subsumption::SubsumptionChecker`.

| Field | Default | Effect |
|-------|--------:|--------|
| `cache_size` | `10 000` | LRU bound on result cache. |
| Per-query timeout | `100` ms | Per-query verification budget on `SubsumptionConfig`. **Updated dynamically** whenever `RefinementConfig.timeout_ms` or `[verify].solver_timeout_ms` changes so the new budget takes effect immediately. |

This is an internal struct; you don't normally configure it
directly — `[verify].solver_timeout_ms` and `RefinementConfig.timeout_ms` propagate here.

---

## Ranking functions over guarded transitions

`verum_smt::ranking::RankingFunction::verify` accepts explicit symbolic parameters,
a domain predicate, guarded successor arguments and a `ContextConfig`. It proves
that the domain implies both a nonnegative integer rank and the candidate's
additional constraint. For every transition, the domain and path guard must
imply that the simultaneous successor arguments remain in the domain and
strictly decrease the rank. The additional constraint is proved, never assumed
to hide counterexamples.

Only `Unsat` of each negated obligation counts as success. `false` refutes the
candidate rank; it does not prove nontermination. Solver `Unknown` and malformed
models return errors. Parameters must be distinct symbolic constants, and every
successor must have the corresponding exact sort. Resource settings apply to
each obligation.

`RecursiveProgramVerifier::verify_termination` uses the same checker with the
function's explicit parameters and guarded self-calls. These are Rust model APIs;
they do not certify arbitrary source bodies, omitted recursive edges, mutual
recursion, integer overflow semantics or kernel replay. Source adapters must
supply every relevant transition and account for intervening execution.


### Checking structured loop bodies

`verify_loop_invariant_with_precondition` checks an explicit entry predicate,
invariant, body, exit condition and postcondition. Initialization must follow
from the entry predicate and declared scalar types. Preservation checks the
invariant in the actual successor state, and exit sufficiency checks the
postcondition. `verify_termination_in_domain` uses the same body lowering and
the shared ranking verifier to prove nonnegativity, domain closure and strict
decrease. The caller must also establish entry into the supplied domain.

The supported body consists of `Int` and `Bool` expressions, sequential
assignments, plain scoped local bindings, blocks and conditional branches.
Every assignment reads the preceding state. Branches merge through typed
conditional expressions, preserving both paths without enumerating path
combinations; block tails and shadowed bindings retain their lexical meaning.
Executed addition, subtraction, multiplication and negation must stay within
signed 64-bit bounds at every intermediate step. Branch and Boolean
short-circuit conditions guard these safety obligations. Specification terms
use mathematical integer arithmetic over bounded source states.

Unknown names, incompatible types and unsupported effects return errors.
Calls, reference or aggregate mutations, nested loops, early control transfers,
pattern guards, division, remainder and bitwise operations require additional
semantics and are rejected. The legacy `verify_loop_invariant` API supplies no
entry assumption beyond types; `verify_termination` supplies neither a domain
restriction nor an exit condition. Neither infers missing assumptions from the
candidate invariant or rank. These Rust APIs verify the supported AST fragment;
they do not certify arbitrary compiler output or produce kernel certificates.


### Scalar frame conditions

`verify_frame_condition_with_precondition` uses the same checked source
transition to prove that every state variable outside the `modifies` list has
its original value on return. It checks the complete body, including nested
blocks, branches, scoped locals and intermediate arithmetic safety. The
`verify_frame_condition` convenience API assumes only the declared types at
entry. Unknown names in the `modifies` list are errors, and allowing every
variable to change does not bypass body validation. Only a proved obligation
succeeds; counterexamples and inconclusive solver results are errors.

This is a post-state frame for the supported scalar fragment. A temporary
write followed by restoration can satisfy it. It is not a write-footprint,
heap-aliasing or concurrent-interference guarantee; calls and memory effects
need their own checked semantics before these APIs can accept them.

---

## BisimulationConfig — coinductive equivalence

**Owner**: `verum_smt::coinductive::BisimulationChecker`.

**Scope**: the Rust expression-level observation checker. A source type
schema alone cannot establish a greatest fixed point or productivity.

| Field | Default | Effect |
|-------|--------:|--------|
| `max_depth` | `100` | Hard cap on recursive-destructor unfolding. Exhaustion returns `Unknown`. |
| `timeout_ms` | `30 000` | Per-query solver budget. |
| `generate_counterexamples` | `true` | When `false`, leave the counterexample slot as `None` to save formatting work — useful when you only need the boolean answer. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` checks finite observations; exhaustion is inconclusive. `CoinductiveHypothesis` cannot discharge unresolved recursive observations. `GreatestFixpoint` requires a resolved model and returns an unknown result in the expression-only API. `Hybrid` preserves these limitations. |

### Coinduction over a typed model

`verum_smt::coinductive::CoinductionModel` checks a candidate relation `R`
over paired symbolic states. The left and right state representations may have
different sorts; each initial state and successor must retain its side's sort.
Every observation pair must have matching sorts.

The model supplies initial states, observation pairs, and successor pairs.
`verify(ContextConfig)` discharges these obligations:

1. The initial pair belongs to `R`.
2. Every pair in `R` has equal observations, for **every** observation pair.
3. Every successor pair of every pair in `R` belongs to `R`.

Together the last two obligations state `R ⊆ F(R)`, where `F` conjoins
observation equality with membership of all successor pairs in its relation
argument. That argument occurs only positively, so `F` is monotone.
Coinduction then gives membership of the initial pair in the greatest fixed
point of `F`. Expressions may depend on both symbolic states: this is a model
of their joint behavior, not an assumption of independent implementations.

Each obligation is checked by asking whether its negation is satisfiable.
Only `Unsat` discharges it. `CandidateRefuted` identifies the failed obligation
and includes a solver counterexample when available; a failed candidate does
not prove that the initial states are inequivalent. `Unknown` remains
inconclusive, and the configured resource policy applies to each solver query.

This establishes a theorem about the supplied model. Connecting observations
and successors to actual source execution, proving productivity, and replaying
evidence in the Verum proof kernel are separate obligations. The expression-only
checker does not construct that correspondence automatically.

---

## SepLogicConfig — separation logic

**Owner**: `verum_smt::separation_logic::SepLogicEncoder`.

**Used by**: heap-shape verification (linked lists, trees,
graph predicates).

| Field | Default | Effect |
|-------|--------:|--------|
| `entailment_timeout_ms` | `5 000` | Per-entailment solver budget. |
| `max_unfolding_depth` | `10` | Bound on recursive-predicate unfolding (`ListSeg`, `TreePred`). |
| `enable_frame_inference` | `true` | Gates `infer_frame`; when `false`, returns typed failure so callers that only need entailment validity skip the residual computation (~30% encoder reduction on large heaps). |
| `enable_symbolic_execution` | `true` | Reserved — feature not yet enabled by default in encoder. |
| `enable_caching` | `true` | Reserved — encoding-cache infrastructure exists but isn't yet read. |

---

## UnsatCoreConfig — minimal-core extraction

**Owner**: `verum_smt::unsat_core::UnsatCoreExtractor`.

**Used by**: refinement-type error reporting (which clauses
contradict?), proof-search debugging.

| Field | Default | Effect |
|-------|--------:|--------|
| `minimize` | `true` | Iterate to find a *minimal* core. |
| `quick_extraction` | `false` | Trade minimality for speed — return the first unsat-core the solver finds. |
| `max_iterations` | `100` | Bound on minimization iteration count. |
| `timeout_ms` | `Some(10 000)` | Per-extraction solver budget — folded into the same `Params` that sets `unsat_core: true`. |
| `proof_based` | `false` | Use the solver's proof API instead of assumption-tracking — slower but more precise. |

---

## ParallelConfig — portfolio + cube-and-conquer

**Owner**: `verum_smt::parallel::ParallelSolver`.

**Used by**: `@verify(thorough)` and `@verify(certified)`
modes — multiple solver workers race to discharge the same goal.

| Field | Default | Effect |
|-------|--------:|--------|
| `num_workers` | `cpus()` | Worker thread count. |
| `strategies` | `default_strategies()` | Per-worker strategy list (logic, tactics, seed). |
| `timeout_ms` | `Some(30 000)` | Global timeout. |
| `enable_sharing` | `true` | **Broader gate** — must be true for *any* cross-worker exchange. |
| `enable_lemma_exchange` | `true` | Per-feature gate; effective only when `enable_sharing` is also true. |
| `race_mode` | `true` | First-to-finish terminates others. |
| `lemma_exchange_interval_ms` | `500` | How often workers swap learned clauses. |
| `max_lemmas_per_exchange` | `10` | Bound on payload size per round. |
| `enable_cube_and_conquer` | `false` | Search-space partitioning. |
| `cubes_per_worker` | `4` | Partition target. |

**Recipe — deterministic verification**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # no cross-talk
race_mode       = false   # all workers finish; stable result
num_workers     = 1       # single-thread for full reproducibility
```

---

## OptimizerConfig — MaxSAT / Pareto

**Owner**: `verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer` (optimization-modulo-theories subsystem).

**Used by**: optimization-modulo-theories (best-effort
refinement, weighted-soft-constraint solving).

| Field | Default | Effect |
|-------|---------|--------|
| `incremental` | `true` | Gates `push` / `pop` scope manipulation. When `false`, push/pop are no-ops (paired so the stack stays balanced). |
| `max_solutions` | `Some(100)` | Cap for Pareto-front enumeration. Not unbounded — a front wider than 100 is truncated. |
| `timeout_ms` | `Some(30 000)` | Per-query solver budget. |
| `enable_cores` | `true` | Extract unsat cores for soft-constraint debugging. |
| `method` | `Lexicographic` | `Lexicographic` (prioritised) / `Pareto` (frontier) / `Independent` / `Box` (bounding box). |

---

## CacheConfig — verification-result cache

**Owner**: `verum_smt::verification_cache::VerificationCache`.

**Used by**: cross-build SMT result reuse (`.verum/verify-cache`).

| Field | Default | Effect |
|-------|--------:|--------|
| `max_size` | `2 000` | Entry cap. |
| `max_size_bytes` | `524_288_000` (`500 MB`) | Memory cap (`u64` bytes). |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }` (`30 days`) | Result expiry (`std::time::Duration` TOML table). |
| `statistics_driven` | `true` | When `false`, cache everything. When `true`, gate inserts on solver stats. |
| `min_decisions_to_cache` | `1 000` | ≥ this many SMT decisions → cache. |
| `min_conflicts_to_cache` | `100` | ≥ this many conflicts → cache. |
| `min_solve_time_ms` | `100` | ≥ this elapsed → cache. |
| `distributed_cache` | `None` | Opt-in `DistributedCacheConfig` table (`{ s3_url, cache_dir, trust, verify_signatures }`); for a bare URL string use top-level `[verify].distributed_cache`. |

Statistics-driven caching only fires for callers that route
through `VerificationCache::insert_with_stats`. The default
`get_or_verify` path uses unconditional `insert`, so the
stats thresholds above only apply when callers explicitly
provide stats.

---

## Parameter-scope discipline

The SMT layer has three distinct parameter scopes that are **not
interchangeable** — even for the same param key:

| Scope | Mechanism | Persistence |
|-------|-----------|-------------|
| Global | Process-global runtime parameter | Process-wide; most-recent call wins. |
| Context | Verification context construction options | Applied when a new context is initialized. |
| Query | Per-query solver parameters | Scoped to a single check invocation. |

The verified scope placement per verification control:

| Control | Global | Context | Query |
|---------|:------:|:-------:|:-----:|
| Memory ceiling (`memory_limit_mb`) | Supported | Ignored | Mis-routes queries |
| Reproducibility seed | Supported | Partial | Supported |
| Auto-tactic selection (`auto_tactics`) | Supported | Supported | Unsupported |
| Proof generation (`enable_proofs`) | Supported | Supported | Unsupported |
| Timeout (`timeout_ms`) | Partial | Supported | Supported |
| Unsat-core extraction (`enable_unsat_cores`) | Unsupported | Supported | Supported — must fold into the same parameter batch as the timeout |
| Quantifier strategy | n/a | n/a | Supported (per-query option) |

:::warning{title="Don't trust your intuition"}
A parameter that looks settable at any scope frequently
isn't. The adapter's silent-ignore behaviour means an incorrect
choice produces a "config seems to work" failure mode that
only shows up under stress (`memory_max_size` is the
canonical example: setting it on `Config` lets the build
succeed but the adapter ignores the limit; setting it on `Solver`
makes the adapter mis-route easy queries).

If you're adding a new param to the verifier, **empirically
verify** at each scope before committing. The verifier's
conformance suite includes regression tests for every parameter
that has been wired this way.
:::

### Solver-parameter calls are destructive

A subtle gotcha at the adapter boundary: applying a parameter
set to a live solver instance *replaces* its current parameter
state. The verifier folds every per-solver tunable into a single
batched apply per query, so two adjacent calls cannot
accidentally erase each other's settings. The conformance suite has a
regression test that pins this folding behaviour.

---

## Common workflows

### Latency-sensitive (IDE / on-type)

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # cheaper

[verify.solver.cache]
max_size          = 100_000  # bigger reuse window
ttl               = { secs = 604_800, nanos = 0 }  # 7 days (std::time::Duration table; or set [verify].cache_ttl = "7d")
```

### CI / production builds

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # remove heuristic non-determinism
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # determinism
race_mode         = false
num_workers       = 1
```

### Deep proof debugging

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # slow but precise
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # no scope reuse — clean state per query
```

### Ultra-conservative (release / certified artefacts)

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## Telemetry & inspection

After a build with `verum build --smt-stats` or a `verum verify` run,
inspect what each setting actually accomplished:

```bash
verum smt-stats              # human-readable
verum smt-stats --json       # machine-readable
verum smt-stats --reset
```

The output includes total goals, average and total solve time, outcomes,
strategy dispatch counts, cross-validation health, and per-theory goal
counts, solved percentages, and average milliseconds. Use it to validate
that a tuning change had the expected effect before committing the
manifest.

---

## See also

- **[Architecture → SMT integration](/docs/architecture/smt-integration)** —
  how the configs flow from session to solver.
- **[Reference → verum.toml](/docs/reference/verum-toml)** —
  full `[verify]` schema.
- **[Verification → SMT routing](./smt-routing.md)** —
  per-theory backend selection logic.
- **[Verification → performance](./performance.md)** —
  cost / completeness trade-offs across strategies.
- **[Verification → CLI workflow](./cli-workflow.md)** —
  per-invocation overrides and budget management.
