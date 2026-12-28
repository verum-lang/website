---
sidebar_position: 12
title: Performance Tuning
description: "Verum documentation: Performance Tuning."
---

# Verification Performance

> Verification time is a fundamentally different resource from
> compile time or runtime. This page is the troubleshooting guide
> for "my proof is slow" — covering theory-taxonomy costs,
> reflection-unfolding costs, quantifier-instantiation triggers,
> cache policy, and concrete remediation patterns.

If your `verum verify` run completes in seconds, this page is
not for you yet. If it takes minutes, hours, or fails to finish
— start here.

:::note{title="CLI flags on this page"}
Every flag referenced on this page — `--profile`,
`--profile-obligation`, `--show-cost`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum smt-stats` — is
part of the shipping CLI surface.
:::

---

## Quick start {#quick-start}

Factor verification-critical checks into small linear helpers so the solver proves invariants quickly without non-linear blowup:

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. Where verification time goes

Every obligation passes through five stages:

1. **Emission** — IR-level obligation construction in
   `verum_types`. Cheap. O(size of function body).
2. **Translation** — IR → SMT-LIB via `verum_smt::translate`.
   Linear in proposition size, plus one defining axiom per
   reflected function the proposition reaches.
3. **Routing** — capability classification. Cheap, O(1) on the
   translated formula's theory mix.
4. **Solving** — the dominant cost for most obligations.
   Non-linear in formula size; exponential in the worst case.
5. **Cross-validation and kernel checks** — under `Certified`, running
   orthogonal verification techniques adds solver wall-clock time;
   checking closed native proof terms (`.vproof` / `verum-native/1`)
   in `verum_kernel` is linear in term size (note that
   `replay_smt_cert` validates envelope fields and returns
   `Err(KernelError.UnsupportedSmtCertificate)` rather than replaying
   opaque solver traces).

Use `verum verify FILE --profile-obligation` to surface the up to ten
slowest obligations, and `verum smt-stats` / `verum smt-stats --json`
for aggregate routing and per-theory statistics.

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. Theory taxonomy cost profile

Under `--solver auto`, the router picks the cheapest backend for
each theory class. Typical per-obligation solver budgets across theory
classes:

| Theory                     | Typical time per obligation | Backend             | Escalation cost                     |
|----------------------------|------------------------------|---------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                      | primary adapter     | Rare; if it happens, reflect.        |
| LRA (linear reals)         | 5–30 ms                      | primary adapter     | Nonlinear bump.                      |
| Bitvector (< 64 bits)      | 5–20 ms                      | primary adapter     | Width blow-up at 256+.               |
| Arrays + LIA               | 10–50 ms                     | primary adapter     | Extensionality ~ 200 ms.             |
| Strings (basic)            | 20–200 ms                    | string-capable adapter | Quantified strings can hit seconds. |
| Nonlinear arith            | 50–5,000 ms                  | NLA-capable adapter | Highly dependent on degree.          |
| FMF quantifiers            | 100–10,000 ms                | FMF-capable adapter | Bound domains or use pure helpers; often cuts 10×. |
| Mixed + quantifiers        | 500+ ms                      | Portfolio           | Biggest wins from reflection hints.  |

If your obligation sits in the top two rows, it's already fast.
If it sits in the bottom two, the remediation patterns in §5
apply.

---

## 3. What reflection costs

Reflection is automatic: a pure, single-expression, parameterised
function whose body is inside the translated fragment becomes one
`declare-fun` plus one universally-quantified defining axiom. There is
no unfolding knob to turn, because there is no recursive encoding —
a self-calling function is simply not reflected.

Cost per reflected function:

- **One definition.** A quantified equality the solver instantiates on
  demand. Negligible on its own.
- **Its declarations.** Opaque parameter sorts and any field or method
  projections the body uses add `declare-sort` / `declare-fun` lines,
  deduplicated across the module.
- **Its callers.** A composite predicate is a call, not a copy: the
  cost of `a() && b()` is the two definitions plus one more, not their
  inlined bodies.

What actually gets expensive is the goal side — quantifiers in a
predicate body, and non-linear arithmetic underneath them.

**Fix patterns**:

1. Keep leaves small and non-quantified. A field projection or a
   comparison is free; a `forall` in a body is not.
2. Where a predicate must be recursive, leave it unreflected and state
   what it guarantees as explicit `requires` / `ensures`. The
   obligation becomes visible instead of silently unconstrained.
3. If a goal will not close, run with `VERUM_TRACE_PROOFS=1` before
   tuning anything — an unproved goal caused by a predicate that never
   reflected looks exactly like one caused by a hard obligation, and
   the remedies are opposite.

See [Refinement reflection](./refinement-reflection.md) for the
fragment, the sorts and the emitted SMT-LIB.

---

## 4. Quantifier trigger costs

Universal quantifiers (`forall x. P(x)`) are the single biggest
source of solver runaway. SMT solvers handle them via
*instantiation*: each time the solver finds a term matching a
trigger pattern, it instantiates the quantifier at that term.

Verum's translator (internal `PatternExtractor` in `verum_smt::translate`,
surfacing public `TriggerDiagnostic` records)
extracts triggers automatically from quantifier bodies — there is no
manual trigger attribute in the surface syntax. When a quantifier body
only contains interpreted operators or nested unbounded binders,
automatic trigger extraction can either fail to find a good pattern or
over-instantiate into a proof-search explosion.

**Diagnostic**: run `verum smt-stats` (or inspect `per_theory` in
`verum smt-stats --json`) to check per-theory goal counts and average
solve times.

**Fix patterns**:

```verum
// Prefer bounded domains over unbounded quantifiers whenever possible:
ensures forall i in 0..xs.len(). xs[i] >= 0

// Wrap interpreted arithmetic expressions in a pure reflected helper so
// automatic pattern extraction has an uninterpreted function head to
// instantiate on:
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// Avoid nested unbounded quantifiers (`forall x: Int. forall y: Int. ...`);
// decompose into lemmas or explicit induction instead.
```

### 4.1 Trigger diagnostics (W502 / W503 / W504)

Verum applies structural validation to every extracted quantifier
trigger (`verum_smt::translate::TriggerDiagnostic`). Triggers are
checked against three shape-level defects — the same catalogue the
SMT-LIB / Simplify literature flags as "trigger will silently fail to
fire":

| Code  | Defect                                        | Fix                                                      |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | No bound-var references                       | Trigger mentions no quantifier variable — it never fires. Restructure the quantifier body so its subterms reference the bound variables. |
| W503  | Missing bound vars                            | Partial coverage — some bound variables are not covered by the extracted pattern. Introduce a helper predicate covering all bound variables or split the quantifier. |
| W504  | Interpreted head                              | Trigger's outermost head is `+` / `<=` / `=` / Boolean combinators. SMT solvers never instantiate on interpreted heads — wrap the operand in a pure reflected helper function or bound the domain. |

The validation runs unconditionally on every extracted
trigger — a project that emits thousands of triggers sees
any structural defect immediately. The W-coded diagnostics
carry `tag()` + `summary()` for consumption by the CLI /
LSP renderer.

Example of the `W504` anti-pattern:

```verum
// Interpreted head `+`: automatic pattern extraction over `x + y`
// triggers W504 because `+` is an interpreted operator.
ensures forall x: Int, y: Int. x + y == y + x
```

Rewrite:

```verum
// Use an auxiliary pure reflected function so the extracted pattern
// has an uninterpreted function head (`sum(x, y)`).
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Concrete remediation recipes

### 5.1 "Solver returned `unknown`"

Start here:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

If still unknown, one of:

1. Bound quantifier domains (`forall i in 0..n`) or wrap interpreted
   heads in pure reflected helper functions so automatic trigger
   extraction produces clean patterns.
2. Give a recursive predicate a non-recursive formulation, or
   leave it unreflected and state its guarantee as an explicit
   `requires` / `ensures`.
3. Split the obligation into subgoals via `have` steps in a
   structured proof block.
4. Escalate to `--mode thorough` (or `@verify(thorough)`) for a
   portfolio race with a longer timeout if the proof is real but a
   single solver is failing heuristically.

### 5.2 "My proof is slow in CI"

Check `verum version --verbose` and `verum smt-info` on both sides. Toolchain
drift or differing verification budgets are the most common causes of "fast
locally, slow in CI." Pin the exact `verum` toolchain release in CI and declare
explicit `[verify.profiles.ci]` budgets in `Verum.toml`:

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 "The predicate seems to mean nothing"

A goal over a predicate that never reflected is not hard — it is
unconstrained, and it fails the same way a genuinely open obligation
does. Run `VERUM_TRACE_PROOFS=1` and check the reflection warnings
first: a skipped entry names the leaf that took it down. Tuning the
solver for an unconstrained goal is time spent on the wrong layer.

### 5.4 "Portfolio disagreement"

`Certified` strategy requires both backends to agree. If they
disagree:

```bash
verum verify --mode proof <target> --compare-modes
```

This logs the disagreement without failing the build, so you can
inspect whether a solver is buggy or the encoding is ambiguous.
Common causes: non-linear arithmetic handled differently by each
adapter, or an unreflected user-defined function whose symbol each
solver leaves uninterpreted in its own way.

### 5.5 "Timeout per obligation"

Increase via `--timeout`. But first verify the obligation is
actually provable:

```bash
verum verify --solver portfolio --timeout 600
```

If 600 seconds across both backends cannot close it, the
obligation is probably beyond decidable SMT — you need structure
(a `proof by induction(…)` block) or a framework axiom.

### 5.6 "I changed one line and now 100 obligations fail"

Something about your change invalidated a shared lemma or
invariant. Use:

```bash
verum verify --diff HEAD~1
```

to show which obligations regressed versus the previous commit.
The single-responsibility rule says you added exactly one
invariant change; the output tells you which 99 obligations
depended on the one you changed.

### 5.7 "Proof works locally but fails after a stdlib upgrade"

Refinement axioms auto-registered by the stdlib change between
releases. Pin the stdlib version and use the migration guide for
each release.

---

## 6. Caching

Verum caches verification results at multiple levels:

1. **Intra-session**: each `verum verify` run remembers
   solutions to obligations whose SMT-LIB hash matches a prior
   query.
2. **Cross-session**: pass `--cache` on `verum verify` (or
   `--closure-cache` / `--closure-cache-root PATH` for per-theorem
   closure-hash caching in project mode) and configure cache storage
   and eviction in `verum.toml` via `[verify]` (`cache_dir`,
   `cache_max_size`, `cache_ttl`, `distributed_cache`) and
   `[verify.solver.cache]` (`max_size`, `max_size_bytes`, `ttl`,
   `statistics_driven`). See [Solver tuning](./solver-tuning.md) for
   all cache knobs.

If cache reuse is lower than expected:

- Check that `obligation_hash`es are stable — they depend on
  SMT-LIB canonicalization. Unstable identifiers (e.g. fresh
  `Skolem_<n>` constants in user code) defeat caching.
- Confirm that `--cache` or `--closure-cache` is enabled for the
  invocation and that `[verify.solver.static] enable_caching` is not
  set to `false`.

### 6.1 Cache invalidation

Cache entries are invalidated when:

- The SMT backend version changes.
- The formula's obligation hash doesn't match.
- The kernel version bumps (schema change).
- Manually by removing `.verum/verify-cache` or running `verum clean --all`
  (note that `verum smt-stats --reset` clears only `smt-stats.json` routing
  telemetry, not cached SMT verdicts).

---

## 7. Profiling a single obligation

### 7.1 `--profile-obligation`

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

If individual checks are fast but the command is slow, compare `timings.analysis_secs` (loading and type checking), `timings.preparation_secs` (proof setup) and `timings.verification_secs` (checking). Together they account for `total_time_secs`.

The verification phase includes direct solver calls for contracts (`contract_solver_secs`) and function bodies (`body_solver_secs`). Both fields are under `timings`. Adding them to the total would count that time twice.

The terminal shows up to ten rows. `timings.obligations` contains all recorded attempts, including failures. Each `name` identifies a check such as `sort.ensures[0]` or `sort.body obligations`, and `secs` gives its duration. If no individual checks were recorded, the terminal falls back to function totals.

### 7.2 SMT debugging side channels

Three env-var toggles control diagnostic output (exported by
the CLI flags or by the user):

| Env var                | CLI flag                | Effect                                                  |
|------------------------|-------------------------|---------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`   | `--dump-smt DIR`        | Every solver query written as `DIR/<prefix>-<NNNNN>.smt2`. |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`    | `[→]` send + `[←]` recv lines streamed to stderr.      |
| `VERUM_LSP_MODE`       | `--lsp-mode`            | Verification diagnostics emitted as newline-delimited JSON on stdout. |

All three are **pay-for-only-what-you-use**: verification engines
short-circuit the diagnostic calls at the env-var check, so
the CI default (no env vars set) pays no observable
overhead. All internal engines thread through the same
`solver_diagnostics` helpers — a single IDE adapter can
consume diagnostic output uniformly without special-casing.

### 7.3 Round-trippable dumps

The `--dump-smt` output is directly replayable:

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … queries dumped as /tmp/queries/<prefix>-<NNNNN>.smt2
#   (prefixes: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

Use this loop when a specific obligation is slow and you
want to iterate on solver flags without running the full
Verum pipeline each time.

---

## 8. When slow is the right answer

Some obligations are genuinely expensive. Examples:

- **Cross-stratum proofs** (a physics-level theorem invoking a
  category-theory axiom from a different layer) can run
  10s–60s in the Certified strategy. This is the cost of
  cross-validation.
- **Large-state invariants** in concurrent data structures —
  the theory combination is non-trivial.
- **Refinement chains** 5+ deep — the transitively-unfolded
  predicate gets large.

The escape valve is **strategy demotion**: run this obligation
at `Formal` strategy in CI (fast build) and at `Certified`
strategy only on release branches. Configure named profiles under
`[verify.profiles.<name>]` in `verum.toml` (selected via
`verum verify --verify-profile <name>`; note that per-module
`[verify.modules."..."]` tables are parsed as forward-looking manifest
entries and are not yet wired into verification dispatch):

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. Worked example: optimising a slow proof

Suppose `verum verify src/sort.vr --profile-obligation` reports:

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Step 1** — dump the obligation:

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**Step 2** — inspect the dumped `.smt2` file under `target/dump/`.
Look for:

- Unbounded quantifier depth.
- Reflected definitions — a `(declare-fun …)` plus its
  `(assert (forall …))` per predicate the goal reaches.
- Missing structural decomposition or interpreted quantifier heads
  (`W504`).

**Step 3** — replace the outer unbounded quantifier with explicit
parameterized induction on `xs`:

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**Step 4** — re-verify the single function:

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

Inspect the updated timing row to confirm the obligation now
discharges within budget.

---

## 10. See also

- [SMT routing](./smt-routing.md) — which backend gets picked
  and why.
- [Refinement reflection](./refinement-reflection.md) — which
  functions reflect, into what, and where the fragment ends.
- [CLI workflow](./cli-workflow.md) §6–7 — `smt-stats` /
  `smt-info` commands.
- [Counterexamples](./counterexamples.md) — when a proof
  *fails* rather than slows.
