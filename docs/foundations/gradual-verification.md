---
sidebar_position: 3
title: Gradual Verification
description: The thirteen-strategy ladder from runtime assertions to cross-validated proof certificates and coherence checks.
---

# Gradual Verification

Verification in Verum is a **spectrum**, not a mode. A single program
typically spans the thirteen strategies — `runtime` on prototypes,
`formal` on business logic, `certified` on the one page of code that
must be right or the rocket falls out of the sky.

This page explains the ladder, its semantics, its costs, and when to
climb a rung.

## Quick start {#quick-start}

Combine a refined type, a checked function postcondition, and an SMT-discharged theorem in a single executable module:

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## Principle: intent, not backend

`@verify(...)` takes a **strategy**, not a solver name. The compiler
dispatches to a single adapter, the portfolio, synthesis, or pure tactic
search via its capability router based on goal shape. When a future
version adds a better backend, your annotations don't change.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

The `@verify(formal)` attribute says "use whatever works". The router
examines the obligation's theory — linear integer arithmetic,
quantifier-free arrays, bitvectors — and picks an adapter accordingly.

See [verification/smt-routing](/docs/verification/smt-routing) for
the dispatch rules.

## The thirteen strategies

The grammar's own enumeration (`grammar/verum.ebnf`):

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime`

**Intent**: "check it at runtime".

- `assert`, `requires`, `ensures`, and refinement predicates become
  **runtime panics**.
- No SMT. No static proof.
- Cost: per-call nanoseconds to microseconds; the check is elided
  when `debug_assert` is used and the build is release.
- Use: prototypes, exploratory code, hot code where the invariant
  isn't yet fully known.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures checked at runtime
}
```

### `static`

**Intent**: "check what the type system can".

- Dataflow: unused mutable state, uninitialised reads, missing
  matches.
- CBGR: reference tiers (see
  [language/cbgr](/docs/language/cbgr)).
- Refinement typing where the predicate is SMT-native and decidable.
- No solver runs for non-trivial obligations — those become runtime
  checks.
- Cost: compile-time only; opt into it via `@verify(static)`,
  `[verify].default_strategy = "static"`, or `verification = "static"`
  in a build profile.
- Use: everywhere the compiler's static checks suffice.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // no division-by-zero check needed
}
```

### `formal`

**Intent**: "prove every obligation with the SMT engine".

- All SMT-dischargeable goals are sent to the solver.
- The solver runs with the configured timeout (`[verify].solver_timeout_ms`
  defaults to 10 000 ms in `verum.toml`; `verum verify --timeout`
  defaults to 120 s on the CLI).
- Unsatisfiable goals become compile errors with a counter-example.
- Cost: 10 ms – 10 s per obligation.
- Use: business logic, domain invariants, critical functions in
  normal services.
- This is **the recommended starting rung**. It catches the vast
  majority of verification wins without dragging compile times.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof`

**Intent**: "here is my tactic proof — recheck it".

Historically an alias of `formal`; today a **distinct** strategy:

- The user supplies a `proof { … }` tactic block; the trusted kernel
  rechecks it.
- Unbounded user time, mechanically checked result; admits induction
  and everything else SMT alone cannot reach (ν = ω + 1 — the first
  rung that dominates pure SMT).
- Use: theorems (as opposed to code contracts), anything with an
  induction or a lemma decomposition.

### `fast`

**Intent**: "prove as much as we can quickly; degrade the rest to
runtime".

- SMT with a tight timeout (`0.3×` the base `[verify].solver_timeout_ms`).
- Obligations that time out are silently demoted to runtime checks.
- The compiler records verification timings and cost breakdowns (see
  `verum verify --profile --show-cost`).
- Cost: 3× quicker than `formal` on compilation; zero extra runtime
  cost for proved obligations, small cost for demoted ones.
- Use: iterative development loops, CI on branches, low-critical
  code where build time dominates the pain.

Trade-off: you may merge code that the hotter strategy would have
rejected. Run `@verify(formal)` on main before release.

### `complexity_typed`

**Intent**: "discharge the polynomial-time obligations inside a
bounded-arithmetic theory".

- Bounded-arithmetic verification: the obligation is routed through
  the `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` stratum
  chosen at the pragma level.
- Sits strictly between `fast` and `formal` on the ladder (ν = 3).
- CI budget ≤ 30 s; UNKNOWN degrades to a conservative accept, like
  `fast`.
- Use: complexity-sensitive code where the *resource bound itself* is
  part of the contract (polynomial-time guarantees, feasibility
  proofs).

### `thorough`

**Intent**: "throw everything at it in parallel".

- Races available solver adapters and a tactic-search strategy in parallel.
- The first successful close wins.
- Failed strategies are retried with different tactics, lemma sets,
  and heuristics.
- Requires the full specification discipline: mandatory `decreases`,
  `invariant`, `frame` clauses (ν = ω · 2).
- Cost: 2× slower than `formal` on compile time; zero extra runtime
  cost.
- Use: Hard goals that `formal` couldn't close; verification-heavy
  modules; the pre-release tightening pass.

### `reliable`

**Intent**: "two independent solvers must agree".

Historically an alias of `thorough`; today a **distinct** strategy:

- Runs `thorough`, then demands that **independent verification engines**
  return UNSAT in agreement; any disagreement degrades to UNKNOWN
  (ν = ω · 2 + 1).
- Cost: ≈ 2× `thorough`.
- Use: results whose reliability will be cited — review gates,
  solver-bug paranoia, cross-checking before `certified`.

### `certified`

**Intent**: require independently checkable evidence for an exact statement.

A strategy name alone does not supply that evidence. Inspect the report's
actual evidence kind and checker outcome. Agreement between solvers, a
structural certificate envelope, or a source provenance record is not a native
proof term. There is no general foreign certificate archive emitted by
`verum check --export-proofs`.

The [native replay profiles](/docs/tooling/native-proof-replay) provide a
concrete checking path for their admitted judgments. Their exact source
profiles distinguish dependent logical theorems from finite function-body
contracts. Successful replay requires the actual statement and certificate to
pass both native algorithms under the selected foundation and limits.
Unsupported statements and resource exhaustion are explicit non-successes.

[Foreign project proof export](/docs/verification/proof-export) remains
unavailable until the complete typed source statement and proof can be carried
through the translation. A verification label does not establish regulatory
certification or correspondence between proved source and executable behavior.

### `coherent_static`, `coherent_runtime`, `coherent`

**Intent**: "verify not just the claim (α) but its coherence with the
runtime story (ε)".

The coherence family checks two artefacts against each other — the
static α-certificate and the ε-side (the runtime-behaviour claim
attached at `@enact(epsilon = ...)`):

- **`coherent_static`** — the α-side is verified `certified`-style,
  the ε-side is discharged through the *symbolic* ε-claim; no runtime
  monitor. Polynomial; CI budget ≤ 60 s (ν = ω·2 + 3).
- **`coherent_runtime`** — α-side `certified`, ε-side checked at
  runtime through the runtime ε-monitor layer (note that
  `verum audit --coherent` currently reports a pending status while
  the full coherent-rule kernel verification is completed).
  Trace-bounded; CI budget ≤ 5 min (ν = ω·2 + 4).
- **`coherent`** — the strict form: **both** the α-articulation and
  the ε-coordinate are discharged at compile time and the kernel
  re-checks both certificates. Single-exponential; CI budget ≤ 30 min
  (ν = ω·2 + 5).

Backed by the `verum_kernel::eps_mu` coherence machinery (see
[Actic dual](../verification/actic-dual.md) and
[gradual verification in the verification section](../verification/gradual-verification.md)).
Use: proof corpora and kernels where a statically-proved claim must
demonstrably match the executable semantics, not merely coexist with
it.

### `synthesize`

**Intent**: "don't check my implementation; generate one from the
spec".

- Treats the specification as a synthesis problem.
- Produces a function body that provably satisfies the given
  `requires` / `ensures` / type signature.
- Useful for simple algebraic code, lookup tables, state machines
  that are too tedious to write by hand.
- Cost: search-depth-bound — 5× `formal` for practical cases.
- Use: boilerplate generation, "I know what I want, not how to get
  it" problems.

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // body synthesised by the compiler
}
```

The synthesis engine is bounded; complex synthesis goals (with
existentials or recursion) currently fail. Prefer writing the code
and using `formal` unless the function is genuinely mechanical.

## Default without a `@verify` annotation

Unannotated functions follow the active project profile and manifest
defaults: the `application` and `systems` profiles default to
**`runtime`** in both `dev` and `release`, while the `research` profile
defaults to **`formal`** (`dev` / `test`) and **`certified`**
(`release`). Separately, `[verify].default_strategy` in `verum.toml`
defaults to **`"formal"`** (with `solver_timeout_ms = 10000`).

To configure the project-wide verification defaults explicitly:

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## A realistic mixture

```verum
// Hot path, aggressively proven
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Domain logic; SMT at full power
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Ordinary code — follows the active profile default
public fn format_duration(d: Duration) -> Text { ... }

// Prototype code; refine later
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

Every annotation is explicit. At review time you can scan for
strategy labels and ask "why is this `runtime` still?" or "does this
deserve `certified`?".

## Moving up the ladder

Promotion is **mechanical**:

1. Start at `runtime`. Write assertions. Test.
2. Inspect `verum verify --profile --show-cost` (or
   `verum verify --ladder`) — it reports per-function timing, cost
   breakdowns, and strategy verdicts.
3. Annotate hot invariants with refinement types or `ensures` clauses.
4. Upgrade to `@verify(formal)`; the compiler emits SMT obligations.
5. For the critical slice, escalate to `@verify(thorough)` or
   `@verify(certified)`.

At each step **the code does not change** — only the guarantee does.

## Costs summary

| Strategy       | Compile time vs. baseline | Runtime cost       |
|----------------|---------------------------|--------------------|
| `runtime`      | same                      | per-call panic check |
| `static`       | same (baseline)           | zero               |
| `fast`         | +5-15% per function       | some panic checks  |
| `complexity_typed` | bounded (≤ 30 s CI budget) | zero (UNKNOWN demotes like `fast`) |
| `formal`       | +20-50% per function      | zero               |
| `proof`        | user-authored tactic time; kernel recheck is fast | zero |
| `thorough`     | +50-150% per function     | zero               |
| `reliable`     | ≈2× `thorough` (two solvers) | zero            |
| `certified`    | +200-500% per function    | zero               |
| `coherent_static` | polynomial (≤ 60 s CI budget) | zero        |
| `coherent_runtime` | ≤ 5 min CI budget        | ε-monitor on traced paths |
| `coherent`     | single-exponential worst case | zero           |
| `synthesize`   | +500%+ per function       | zero               |

Relative to fully-unverified baseline. Real numbers depend on goal
complexity; expect closer to 10× for well-tuned projects and 100× on
the rare pathological cases.

## What gradual does *not* mean

Gradual verification is not "pay more to get more." SMT discharge is
**free at runtime** — proved obligations are erased entirely.

What you pay for is compile time and the cognitive cost of writing
the invariant. The *product* — the binary — is often **smaller** when
more is proved, because redundant runtime checks fall away.

Gradual is also not a **continuity** of trust: a `runtime` function
is not partially-trusted by a `formal` caller. The caller's own
`formal` annotation means "prove your obligations"; if some come from
a `runtime` callee, the solver will see them as axioms — which is
clearly marked in the proof output and in any elaborated `.vproof`
certificate (re-checked via `verum check-proof`).

## Interaction with `@verify` strategies across call boundaries

When a `@verify(formal)` function calls a `@verify(runtime)` one:

- The callee's `ensures` becomes a **compile-time assumption** in the
  caller's context.
- The callee's `requires` must still be discharged at the call site
  (by the caller's strategy).

This is the one place strategies are not strictly additive — but
it's the right default. It lets the "formal core, runtime shell"
architecture work: shell functions use `runtime`, prove nothing,
but their signatures feed the core's proofs.

## Tooling

- **`verum check`** — type-check and run static checks under the active
  configuration.
- **`verum check -Z verify.default_strategy=formal`** (or
  **`verum build --verify formal`**) — temporarily override the default
  verification strategy from the CLI.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — report
  per-function verification times, cost breakdowns, and 13-strategy
  ladder verdicts (pass `--export <PATH>` to save JSON).
- **[Native proof replay](/docs/tooling/native-proof-replay)** — check an
  exact native judgment or a supported source declaration under an explicit
  profile.

See [tooling/cli](/docs/tooling/cli) for the full command surface.

## See also

- **[Engineering Principles](/docs/foundations/principles)** — principle 4.
- **[verification/gradual-verification](/docs/verification/gradual-verification)** —
  the mechanics of how strategies compose.
- **[verification/smt-routing](/docs/verification/smt-routing)** —
  how the router picks backends.
- **[verification/proofs](/docs/verification/proofs)** — a worked
  example promoting a function up the ladder.
- **[language/proof-dsl](/docs/language/proof-dsl)** — theorem-level
  proofs that back up the `formal` / `certified` strategies.
