---
title: Adding @verify(formal) to an existing function
description: Walk a plain function up the verification ladder.
---

# Adding `@verify(formal)`

Existing code already gets `@verify(static)` — dataflow + CBGR +
basic refinements. Here's how to graduate one function up to SMT.

## Quick Start {#quick-start}

Graduate a `clamp` helper to `@verify(formal)` with a parameter refinement
(`hi: Int { self >= lo }`) and postcondition clauses (`where ensures ...`):

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Verification levels and loop clauses {#verification-levels-summary}

| Annotation / clause | What it checks | Typical cost | When to reach for it |
|---|---|---|---|
| `@verify(runtime)` | Emits runtime assertions only (no SMT call) | 0 ms compile | Early prototyping and dynamic boundaries |
| `@verify(static)` | Dataflow, CBGR, and structural type checks | &lt; 1 ms | Everyday functions (default fast path) |
| `@verify(fast)` | Capability-routed SMT with short timeout (unknowns do not block) | ~1–10 ms | Fast iterative editing with feedback |
| `@verify(formal)` | Full SMT proof of `requires`, `ensures`, and refinements | ~5–100 ms | Production invariants and business logic |
| `@verify(thorough)` / `reliable` / `certified` | Portfolio race, cross-solver agreement, and kernel-checked certificates | 50 ms – seconds | Security-critical parsers, crypto, and allocators |
| `invariant <pred>` / `decreases <expr>` | Loop inductive invariant + strict termination measure | Proven alongside `@verify(formal)`+ | Every loop inside a formally verified function |

### Starting point

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Step 1 — state the cross-parameter invariant

`hi >= lo` is required for `clamp` to make sense. Encode it:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

Callers who can't prove `hi >= lo` now get a compile error.

### Step 2 — add postcondition

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Step 3 — turn on SMT

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Build and verify:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

Done — the capability router dispatched to the SMT layer and the postcondition
is proven across every branch.

### Graduating a loop — add invariants

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Three ingredients:

- **`invariant`** holds at loop entry and after each iteration.
- **`decreases`** strictly decreases each iteration — proves termination.
- The invariant + loop exit condition `!(i < n)` implies the postcondition.

### Graduating to thorough and cross-solver verification

For the critical 1% of your code, step up beyond `@verify(formal)`:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** pairs full SMT verification with deeper loop
  and type invariant checking.
- **`@verify(reliable)`** checks the obligation across multiple solver
  adapters and requires them to agree; disagreement fails verification
  with diagnostics.

### When SMT fails

Common failure modes and fixes:

**"Timeout after 10000ms (limit 10000ms)"** (default timeout is `10_000` ms): unbounded quantifier, heavy
nonlinearity, or a predicate the solver can't decompose.

- Add an intermediate assertion: `assert(helper_lemma());` — splits
  the proof.
- Move a complex predicate into a named reflected function that the solver
  can reuse.
- Escalate to `@verify(thorough)` (formal verification + full invariant
  checking) or `@verify(reliable)` (cross-solver agreement), or supply
  explicit `lemma` hints and tactic proofs via `@verify(proof)`.
- Bound quantifiers: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: the solver found an input that violates
the contract.

- Read the counter-example carefully — sometimes the contract is
  wrong, not the code.
- Or the code is wrong for a case you hadn't considered.

**"Cannot prove termination"**: missing or wrong `decreases`.

- Every well-founded measure works: `n - i`, `xs.len()`, or lexicographic
  comma-separated measures (`decreases xs.len(), ys.len()`).
- For unusual recursion, supply a `decreases measure_fn(&inputs)`.

### Workflow tip

Start strict, loosen if needed:

```
@verify(runtime)      →   prototype; runtime assertions only
@verify(static)       →   default; conservative dataflow analysis
@verify(fast)         →   bounded SMT
@verify(formal)       →   full SMT portfolio
@verify(proof)        →   user tactic proof
@verify(thorough)     →   formal + full invariants
@verify(reliable)     →   cross-solver agreement
@verify(certified)    →   proof certificate re-checked by the kernel
```

And keep moving items down the list as the code matures.

### See also

- **[Gradual verification](/docs/verification/gradual-verification)**
- **[SMT routing](/docs/verification/smt-routing)** — how solver adapters are chosen.
- **[Verified data structure tutorial](/docs/tutorials/verified-data-structure)**
  — full walkthrough with loop invariants.
