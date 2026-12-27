---
sidebar_position: 8
title: Counterexamples
description: "Verum documentation: Counterexamples."
---

# Counterexamples

> When the solver cannot prove an obligation, it returns `sat` on
> the negated goal — a concrete assignment of values that violates
> the claim. Verum turns those raw models into **actionable
> counterexamples** that point at real values in the user's code.

Counterexamples are the proof system's equivalent of a test
failure with a recorded input. Understanding what's in one, how
it's extracted, and how it's minimized is the difference between
a quick fix and a morning spent squinting at raw solver model dumps.

---

## Quick Start {#quick-start}

Verify a total non-negative difference function (`non_negative_diff`) with
`@verify(formal)` so no counterexample exists for `ensures result >= 0`:

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. When a counterexample is emitted

| Strategy | On failure emits a solver counterexample? |
|---|---|
| `runtime` | No — runtime assertions panic with the violating value during execution. |
| `static` | No SMT model — syntactic/dataflow diagnostics are reported without invoking the solver. |
| `fast` / `complexity_typed` / `formal` | Yes — when the solver returns `sat` on the negated goal, `verum verify` reports the extracted counterexample. |
| `proof` | No SMT model unless a tactic delegates to SMT; tactic failures report the failing tactic and residual goal. |
| `thorough` / `reliable` / `certified` | Yes — on `sat`, reports the extracted counterexample (and flags any cross-validation disagreement). |
| `coherent_static` / `coherent_runtime` / `coherent` | Yes on SMT-discharged α-obligations; ε-monitor / coherence failures report their own coherence diagnostic. |
| `synthesize` | No counterexample model; synthesis reports when no candidate body satisfies the specification. |

Obligations that return `unknown` (solver timed out or hit its
resource limit) do NOT produce counterexamples — the solver could
not decide, so no violating instance was constructed. An
`unknown` outcome is reported separately with a diagnostic
distinguishing it from `sat`.

---

## 2. Anatomy of a counterexample

When `verum verify` encounters a falsifiable contract or safety
obligation, it renders the extracted model via
`CounterExample::format_with_suggestions`:

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

Each rendered counterexample has up to three blocks:

1. **Variable assignments** (`Counterexample:`) — sorted `name = value`
   pairs extracted from the solver model (omitted when the violated
   obligation contains only constants).
2. **Violated constraint** (`Violates:`) — the obligation text that the
   model falsifies.
3. **Suggestions** (`Suggestions:`) — optional plain-language fixes
   derived from the violated constraint and assignments.

---

## 3. CLI and JSON reporting

`verum verify` prints counterexamples directly in its terminal report on
failure (exiting with code `105`). To capture the same results in
machine-readable JSON for CI dashboards or editor integrations, pass
`--export <PATH>` when verifying a file:

```bash
verum verify src/arith.vr --function quotient --export report.json
```

Each failed entry in `results[]` carries the rendered model in its
`counterexample` text field:

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

An `inconclusive` or `timeout` entry does not carry a counterexample
because the solver produced no falsifying model. See
[CLI workflow](./cli-workflow.md) for the full `--export` report schema.

At the Rust library layer (`verum_smt::counterexample`), callers can
inspect the structured fields directly on `CounterExample`
(`assignments: Map<Text, CounterExampleValue>`, `description: Text`,
`violated_constraint: Text`) and classify runtime-safety violations via
`FailureCategory::meta()`.

---

## 4. Extraction pipeline

A counterexample is built in five stages inside
`verum_smt::counterexample`.

### 4.1 Model extraction and naming

When the SMT layer returns `sat`, `CounterExampleExtractor::new`
takes the solver's model and `extract(var_names, constraint)`
walks it once, keeping the constants whose declaration name
matches one of the variables asked for and converting each
interpretation into a `CounterExampleValue` (`Int`, `Bool`,
`Float`, `Text`, `Array`, `Record`, or `Unknown`).

Extraction and naming are the SAME pass, not two: `extract_value`
finds a constant BY ITS VERUM NAME in the model's declarations,
so there is no separate raw stage to translate back from.

Implementation: `verum_smt::counterexample::CounterExampleExtractor`
— `new(&model)` then `extract(&var_names, constraint)`.

### 4.2 Description formatting

`CounterExample::new` derives its `description` from the
assignments and the violated constraint: an empty assignment map
yields `Constraint '<c>' is always false`, and otherwise the
description lists `name = value` pairs in sorted order alongside
the constraint.

This is a formatting step over the model, not an abstract
interpretation of the goal.

Implementation: `CounterExample::new` (its private
`generate_description`); rendered for the user by
`CounterExample::format_with_suggestions`.

### 4.3 Minimization

Verum applies minimization in two phases — one pure, one
solver-backed:

**Phase 1: syntactic minimization** (always applied). Pure
zero-callback pass (`CounterExample::minimize_syntactic`) that drops
every assignment whose variable name doesn't appear in the violated
constraint string. SMT solvers frequently report helper-predicate
constants the user never wrote; the syntactic pass removes
those so the counterexample mentions only the variables the
violation actually depends on.

Word-boundary matching: `x` is kept only when the constraint
contains `x` as a whole identifier token — substring match in
`xyz` does NOT count. This keeps the pruner conservative on
false negatives (false positives are cheap — we keep an
unused variable; false negatives are bugs — we'd hide a
relevant one).

**Phase 2: delta-debugging minimization**
(`CounterExampleMinimizer::minimize`, reached through
`CounterExampleAnalyzer::minimize`). It takes a caller-supplied
`is_failing` predicate and drops assignments one at a time,
keeping a variable only when removing it stops the obligation
failing. The predicate is where a re-solve happens, so both the
cost and any per-query timeout belong to the caller rather than
to `CounterExampleMinimizer` itself.

Pipeline composition: `extract → minimize_syntactic →
minimize`. The syntactic pass reduces the input domain for the
delta-debugging pass; a caller that supplies no predicate runs
only the syntactic one (no re-solve cost).

The reductions are per-ASSIGNMENT (drop a variable and retest).
Value-narrowing inside a variable — binary-searching an integer
toward zero, shrinking a `List<T>` element by element — is not
implemented, and neither is a separate built-in timeout on the
minimizer pass.

### 4.4 Suggestions

`verum_smt::counterexample::generate_suggestions(counterexample,
constraint)` reads the CONSTRAINT TEXT and the assignments and
emits plain-language advice. The rules it has today:

- a numeric comparison whose witness violates it — "Add
  precondition: require `x > 0`", naming the variable and the
  bound taken from the constraint;
- a constraint containing `/` — check for division by zero;
- a constraint mentioning `length` or `size` — verify indices are
  within bounds;
- otherwise a single fallback: "Add stronger preconditions to
  rule out this case".

The output is rendered by `CounterExample::format_with_suggestions`.

The rule base is a fixed `if`-chain over the constraint string, not
a plugin surface and not AST-driven; there is no rule module to
extend.

### 4.5 Failure-category classification

Every counterexample carries a structured `FailureCategory` tag
that classifies the runtime-safety failure mode. The category
drives IDE quick-fix dispatch, telemetry counters, and
documentation links — consumers branch on the category
rather than parsing the human-readable contradiction string.

The taxonomy is **closed** (six tags, additions are
language-version events) and partitions into three orthogonal
axes via classifier flags. The full table:

| Category              | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

Two cross-cutting invariants are pinned by the
`meta_pin_failure_category_round_trip_and_partitions`
drift-test in `verum_smt::counterexample` and surface as a
test failure if they ever diverge:

* **Arithmetic ⊕ memory** — a category is arithmetic, memory,
  or neither (the catch-all), never both. Pinned so a future
  hybrid category (e.g. "pointer arithmetic overflow") forces
  an explicit reclassification.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — exact equality.
  Every named category has a structured guard the IDE can
  offer (`x != 0` for `DivisionByZero`, bounds check for
  `IndexOutOfBounds`, etc.); only the catch-all `Other`
  doesn't. Adding a new named category that lacks a quick-fix
  pattern surfaces here.

Each variant carries a `display_name` field
(e.g. `"Division by Zero"`, `"Index Out of Bounds"`) that the
JSON wire and the human emitter share — single source of truth
for the human-readable category label. The legacy `Display`
impl that previously hardcoded the six display strings inline
now reduces to one line that reads from the
`FailureCategory::meta()` table.

The category is exposed in the JSON wire as the `category`
field alongside the per-variant flag set:

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

IDE plugins that want to render a "show only memory-safety
failures" filter, or a CI dashboard that wants to count
arithmetic-domain regressions separately, branch on the
classifier flags rather than enumerating variant names. New
categories ship with their classifier-flag answers
pre-decided in `core_metadata`-style fact-pack tables, which
means consumers never need to handle "unknown category"
fallback paths — every `FailureCategory` value the runtime
emits has a complete fact-pack.

---

## 5. Counterexamples for quantified obligations

Universal claims (`forall x in domain. P(x)`) need special care.
The solver returns a single `x` that falsifies `P`; the
counterexample framework elaborates:

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

Existential claims (`exists x. P(x)`) report "no witness found
within search depth" with the search depth used; the claim may
still be true beyond that depth — the report says so explicitly.

---

## 6. Counterexamples and framework axioms

If the proof uses a `@framework(id, "citation")` axiom, and the
proof fails, the diagnostic lists the framework dependency:

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan.aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

This helps the user distinguish "I'm missing a step" from "I
cited the wrong axiom."

See [Framework axioms](./framework-axioms.md).

---

## 7. When the solver returns `unknown`

Not a counterexample: the solver could not decide. Typical
causes and diagnostics:

| Cause                              | Mitigation                                                        |
|------------------------------------|-------------------------------------------------------------------|
| Timeout                            | `--timeout 120` (or `Thorough` strategy).                         |
| Nonlinear arithmetic explosion     | Switch to `--solver portfolio` or `--mode thorough`; or decompose manually.        |
| Unbounded quantifier instantiation | Bound the quantifier domain (`forall i in 0..n`), wrap expressions in pure reflected helper functions so automatic pattern extraction yields non-interpreted heads, or decompose manually with `have` steps. |
| Predicate never reflected          | Check the reflection warnings — a skipped entry names the leaf.   |
| Theory combination at a hard boundary | Use the Certified strategy to race both backends.              |

The diagnostic for `unknown` is distinct from a counterexample —
it does NOT assert the claim is false, only that the solver could
not conclude either way.

---

## 8. Interactive counterexample exploration

`verum verify --interactive` scans the project, lists the files
with verification issues, and offers a small prompt over them:

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

So the loop is per-FILE re-verification with a longer budget, plus
a tactics reminder. Per-obligation interactive subcommands over a
counterexample (`show failed`, `explain <n>`, `reduce <var>`, `trace`)
are not implemented.

Implementation: `verum_cli::commands::verify::execute_interactive`.

---

## 9. What counterexamples are NOT

- **Not tests.** Running the function on the counterexample
  value may or may not crash; the counterexample is a logical
  counterexample to the *specification*, not necessarily a
  runtime crash.
- **Not guaranteed minimal.** Syntactic minimization drops only
  unreferenced variables, and per-assignment delta-debugging does not
  shrink individual scalar or list values toward zero (with any
  re-solving governed by the caller's `--timeout`). For large
  obligations, reported values may still be reducible.
- **Not a proof of `P(x)` for all other `x`.** A counterexample
  proves `¬∀ P`, i.e. there exists one falsifier. It does NOT
  say "almost all inputs falsify."
- **Not stable across solver versions.** Different solver adapters
  may pick different models for the same falsifiable (`sat`) query; the
  reported counterexample is whichever came first in the portfolio race.

---

## 10. Extensions

- **Delta-debugging at the AST level**: minimize the
  program, not just the inputs, to isolate the contradiction.
- **Counterexample diffing**: when a proof starts failing, diff
  the new counterexample against the last-known-good one.
- **Counterexample replay**: treat the counterexample as a
  property-test seed; plug it into `verum run` to
  exercise the concrete machine.
- **Counterexamples for quantifier-heavy goals**: improved
  Skolemization reporting so "exists x" failures name the
  quantifier bound rather than a synthetic Skolem constant.
- **IDE integration**: counterexamples as inline hover tooltips
  in VS Code (see [LSP](../tooling/lsp.md)).

---

## See also

- [SMT routing](./smt-routing.md) — which backend produced the
  `sat` verdict.
- [Proofs](./proofs.md) — when you write a proof, the failing
  tactic and its residual goal are shown instead.
- [Performance tuning](./performance.md) — how to
  profile and accelerate verification.
- [CLI workflow](./cli-workflow.md) — counterexample flags in
  context.
