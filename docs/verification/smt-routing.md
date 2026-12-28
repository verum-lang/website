---
sidebar_position: 3
title: SMT Routing
description: "Verum documentation: SMT Routing."
---

# SMT Routing

Verum's verification layer dispatches each obligation through a
**capability router** that classifies the obligation by theory
and picks an appropriate backend. This page documents the
routing policy.

:::note{title="Implementation detail vs language contract"}
The language itself makes **no commitment to a specific
verification backend**. The current release bundles multiple
SMT backends behind the router because that combination covers
the theories Verum's verification layer needs. Anywhere a
specific backend profile is named below, treat it as a note
about the current implementation — the router's contract is
what is load-bearing. A future revision may replace the
underlying solvers entirely with a Verum-native verifier; the
contract above this page does not change.
:::

## Quick Start {#quick-start}

Prove an overflow-safe midpoint calculation (`bounded_mid`) under `@verify(formal)`
using linear integer arithmetic routed automatically to the SMT backend:

```verum
@verify(formal)
fn bounded_mid(lo: Int, hi: Int { self >= lo }) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    assert_eq(bounded_mid(10, 20), 15);
    assert_eq(bounded_mid(5, 5), 5);
    print(f"smt-routing ok: mid={bounded_mid(10, 20)}");
}
```

## Why more than one backend

No single decision procedure is best at every theory.
Empirically, theories cluster into capability profiles, and the
router classifies obligations into one of these profiles before
dispatching:

| Theory                                    | Capability profile |
|-------------------------------------------|--------------------|
| Linear integer arithmetic (LIA)           | `arith-core` |
| Bitvectors                                | `bv` |
| Arrays                                    | `array` |
| Quantifiers (general, MBQI-style)         | `quantifier-mbqi` |
| Strings                                   | `strings` |
| Nonlinear real arithmetic                 | `nlra` |
| Finite model finding                      | `fmf` |
| Synthesis (SyGuS)                         | `synthesis` |
| Abductive reasoning                       | `abduction` |
| Optimisation (MaxSMT)                     | `optimisation` |
| Interpolation                             | `interpolation` |

Verum's **capability router** classifies each obligation by
the theories it uses and dispatches to a backend whose profile
covers them.

## How you request routing

You do not select backends directly. The capability router
picks the backend based on the obligation's theory mix; you
pick the *strategy* (how much effort to spend). The strategies
that touch the SMT layer:

### `@verify(formal)` — single backend via the router (default)

The router inspects each obligation. Obligations that mix
classical theories (LIA + bitvectors + arrays) take the
`arith-core` path; obligations involving strings, nonlinear
arithmetic, or finite-model finding take the
`strings`/`nlra`/`fmf` paths. Mixed obligations go to whichever
profile covers all the theories involved.

### `@verify(fast)` — single backend, tight timeout

Same router decision, but the backend gets 30 % of the base
timeout and expensive techniques (portfolio, proof extraction)
are skipped. Obligations that don't resolve quickly come back
as `unknown` and fall through to a runtime check.

### `@verify(thorough)` / `@verify(reliable)` — portfolio

Each obligation is dispatched to **multiple backends** plus
tactic-based proof search, all in parallel. The first `unsat`
wins:

- Both `unsat`: accepted.
- Both `sat` with matching counter-examples: rejected with the
  counter-example.
- `unsat` from one, `sat` from another: **backend disagreement**
  — the goal is flagged and requires manual review (very rare).
- Timeouts: handled per `[verify]` policy.

Timeout multiplier: 2× the base. Recommended for safety-critical
code.

### `@verify(certified)` — portfolio plus orthogonal cross-validation

Runs `thorough` and additionally re-checks the resulting obligation
with an orthogonal technique (`solve_cross_validate`). Disagreement is
a hard build error. Closed native proof terms are checked through
`verum check-proof` (`.vproof` / `verum-native/1`). Note that
`verum export` supports `typed-ir` and `owl2-fs` and refuses external
proof-assistant formats (Lean, Coq, Agda, Dedukti, Metamath) with exit
code `106` before writing any output — see
[Proof export](./proof-export.md). Timeout multiplier: 3×.

### `@verify(synthesize)` — synthesis

Treats the obligation as a *synthesis problem* — given a
specification, the verifier should generate a term that
satisfies it rather than check a provided one. The router
dispatches to a backend whose capability profile covers the
synthesis surface. The obligation must carry an explicit
`SyGuSProblem` synthesis target specification; synthesis requests
without a target function signature are rejected with a clear error
rather than silently routed through satisfiability. Used for
invariant generation, hole filling, and tactic search.
Timeout multiplier: 5×.

## Classification

The capability router classifies each obligation by walking its
AST:

1. Walk the obligation's AST.
2. Tag each node with its theory:
   - arithmetic (LIA / NIA)
   - bitvector
   - array
   - string
   - sequence
   - datatype
   - quantifier
3. Compute the theory union.
4. Look up `(theory-set, preference) → backend profile` in the
   capability table.

Inspect aggregate routing decisions and per-theory statistics with
`verum smt-stats` (or `verum smt-stats --json`):

```text
  Strategy dispatch
    Single-engine routing:     3783  ( 98.8%)
    Parallel (thorough):         47  (  1.2%)
    Cross-validated:              0  (  0.0%)

  Per-theory breakdown
    LIA        3281 goals,  100.0% solved,    12.00 ms avg
    String      502 goals,   98.4% solved,    34.00 ms avg
```

## Fallback

Verum treats secondary backends not as a "second choice" but as
a **complementary decision-procedure portfolio**. Different
backends have disjoint strengths: when one returns `unknown` on
an obligation, another frequently decides it, and vice
versa. The fallback is automatic and transparent — users never
select backends manually.

### Two levels of routing

**Level 1 — top-level capability router.** Inspects the
obligation's theory mix and picks the *preferred* backend
profile upfront. This is what `@verify(formal)` uses: one
backend per obligation, decided by theory classification (see
table above).

**Level 2 — proof-path discharge fallback.** Fires inside the
theorem-proof pipeline (`proof by auto`, `proof by smt`,
tactic-level SMT dispatch). The pipeline submits the goal to
the primary backend first. On `Unknown`, the fallback
re-submits the *same obligation* to a complementary backend
with a different decision procedure. Results:

- `Unsat` from any backend → goal is valid; the proof record
  notes which backend profile decided it.
- `Sat` → counterexample, reject.
- All `Unknown` → `SmtTimeout`, falls through to the next
  tactic or reports as unproved.

Telemetry and envelope metadata retain the deciding backend tag so
auditors know which decision procedure discharged an obligation.

### Fallback triggers

```
primary Unknown    →  complementary backend (same obligation, new context)
complementary Tmo  →  primary (symmetric — less common in practice)
```

Configurable via `verum.toml` (`[verify.modules."..."]` is parsed in the manifest schema as a forward-looking per-module override key):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Caching

Every obligation has an SMT-LIB fingerprint. Proof results
(ignoring provenance) are cached across builds. The cache:

- is per-project (`.verum/verify-cache`, configurable via `[verify].cache_dir`);
- survives backend upgrades if the obligation's SMT-LIB is
  identical;
- is invalidated when backend versions change in ways that
  could alter semantics (patched theories, new decision
  procedures).

Inspect routing statistics or clear cached verdicts:

```bash
$ verum smt-stats              # print aggregated routing statistics
$ verum smt-stats --reset      # clear .verum/state/smt-stats.json telemetry
$ rm -rf .verum/verify-cache   # clear cached SMT verdicts to force re-verification
```

## Telemetry

Enable persistent routing statistics with `verum build --smt-stats` or
`[verify].enable_telemetry = true` / `[verify].persist_stats = true` in
`verum.toml`. Aggregated counts and timings are written to
`.verum/state/smt-stats.json` (or `$VERUM_STATE_DIR/smt-stats.json`) and
inspected via `verum smt-stats [--json] [--reset]`.

## Writing solver-friendly obligations

- **Avoid unbounded quantifiers** where possible.
  `forall i: Int. P(i)` is a last resort;
  `forall i in 0..n. P(i)` is usually enough.
- **Keep nonlinearity local**. `a * b * c` is fine;
  `(a * b * c) / (d * e * f)` invites slowness.
- **Prefer named predicates** (via reflection) over inlined
  formulas — the verifier can reuse proof fragments.

## Limitations

- Backend upgrades are tested against the full VCS conformance
  suite, but backend behaviour is not bit-reproducible across
  versions.
- The router is tuned against a benchmark set; unusual
  workloads may see suboptimal routing. Escalate the strategy
  (`@verify(thorough)`) rather than forcing a backend — the
  router always picks correctly given enough time.

## The router, the kernel, and the TCB

The capability router picks *which* backend to dispatch to; it does
not admit a solver result into the minimal proof kernel. An
`SmtCertificate` envelope carries opaque solver trace bytes, a backend
tag, a rule tag, and an obligation hash. Inside `verum_kernel`,
`replay_smt_cert` validates those envelope fields (schema version,
known backend, non-empty trace, rule tag, and obligation hash) and
then unconditionally returns `Err(KernelError.UnsupportedSmtCertificate)`
— SMT solver traces are **not** independently reconstructed or trusted
by the proof kernel.

Consequently, SMT-discharged obligations retain trust in the routed
solver backend and `verum_smt::translate` translation layer (cross-
validation under `@verify(reliable)` / `@verify(certified)` mitigates
single-solver defects by requiring independent agreement, rather than
replaying solver steps in the kernel). Independent kernel admission
applies to closed native proof terms (`.vproof` / `verum-native/1`)
checked by `verum check-proof` and `verum_proof`. See
**[Architecture → trusted kernel](/docs/architecture/trusted-kernel)**
for the full trust-boundary accounting.

## The `SolverChoice` decision surface

Internally, `verum_smt::capability_router::SolverChoice` classifies
every dispatch outcome into four routing categories:

| Category | When the router picks it |
|---|---|
| Single primary backend (`confidence`, `reason`) | The obligation matches a profile the primary backend handles efficiently (LIA, bitvectors, arrays, MaxSMT, interpolation). |
| Single complementary backend (`confidence`, `reason`) | Strings, sequences, finite model finding, synthesis, abductive reasoning, or nonlinear-with-quantifiers where the complementary backend is preferred. |
| `Portfolio { timeout_ms, tie_breaker }` | Both backends run in parallel and the first definitive answer wins; `tie_breaker` (`TieBreaker`) orders simultaneous returns. |
| `CrossValidate { strictness, timeout_ms }` | `@verify(reliable)` and `@verify(certified)` — both backends must independently agree according to `CrossValidationStrictness` (`ResultOnly`, `WithModel`, or `WithProof`). |

The `confidence` (`[0.0, 1.0]`) and `reason` fields are recorded on
the internal `SolverChoice` struct for routing diagnostics and logging.
On the CLI, aggregate routing counts (single-engine, parallel
portfolio, cross-validated) and per-theory statistics are inspected
with `verum smt-stats` and `verum smt-stats --json` (and cleared with
`verum smt-stats --reset`).

## Specialised backends beyond the general-purpose pool

Three additional backends are registered:

| Backend | Purpose |
|---------|---------|
| `dependent_backend` | Π/Σ obligations the general SMT layer cannot discharge directly |
| `exhaustiveness_backend` | pattern-match exhaustiveness proofs |
| `refinement_backend` | refinement-type subsumption checks |

The router classifies each obligation into the *narrowest*
backend that can decide it; the broader general-purpose
backends are fallback when the specialised ones reject. This
keeps fast specialised paths fast and the slow general path
slow only when needed.

## Domain-specific dispatchers

Beyond the general-purpose backends, Verum ships focused
*dispatchers* — one per Verum-language concept that has a
verification-level decision procedure. Each dispatcher reuses
the existing capability-router infrastructure (no new FFI
surface) and produces a structured outcome the verifier maps
onto a diagnostic level.

| Dispatcher | Purpose |
|---|---|
| `count_o_dispatch` | OWL 2 `count_o_unbounded` → Finite Model Finding when the surrounding refinement type carries a cardinality bound. See [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | AST-walking pre-pass invoked from `RefinementVerifier::verify_refinement`. Detects the canonical conjunctive `count_o_unbounded` shape, builds a `CountOQuery`, and routes through the dispatcher above — making the extended framework load-bearing rather than standalone. |

The `count_o_dispatch` example is illustrative of the pattern:

1. Verum-side refinement check encounters
   `count_o_unbounded(None, P)` in a context like
   `{x : Int | x ≤ K ∧ x = count_o(_, P)}`.
2. The dispatcher constructs a `CountOQuery` (predicate body
   in SMT-LIB, individual-sort name, cardinality bound).
3. A capability-router flag indicates "finite model finding
   required", routing the query to a backend whose profile
   covers FMF.
4. The dispatcher emits an `FmfQuery` over an uninterpreted
   sort with cardinality ≤ K, calls the FMF backend, and
   extracts the count from the discovered model.
5. The 4-variant `CountOResult` (`Decided` / `BoundExceeded` /
   `Unsupported` / `Timeout`) maps onto promote-to-error /
   silent-fallback / fail-soft per the diagnostic level.

In stub mode (the FMF backend not linked) the dispatcher
returns `Unsupported` and the caller's V1 `Maybe.None`
fallback runs — keeping the build path open without
hard-depending on a specific external solver.

## See also

- **[Gradual verification](/docs/verification/gradual-verification)**
  — the 13-strategy surface and the two-layer dispatch architecture.
- **[Refinement reflection](/docs/verification/refinement-reflection)**
  — how reflected predicates extend the verifier's vocabulary
  without expanding the TCB.
- **[Framework axioms](/docs/verification/framework-axioms)** —
  explicit postulates (Lurie HTT, Connes, Petz, ...) for results
  no SMT backend can discharge.
- **[Architecture → SMT integration](/docs/architecture/smt-integration)**
  — the compiler's internal handling of obligations.
- **[Architecture → trusted kernel](/docs/architecture/trusted-kernel)**
  — trust boundaries separating native proof-term checking from SMT
  envelope validation (`Err(KernelError.UnsupportedSmtCertificate)`).
