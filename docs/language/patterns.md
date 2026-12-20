---
sidebar_position: 9
title: Patterns
description: "Verum documentation: Patterns."
---

# Patterns

Patterns appear in `match` arms, `let` bindings, function parameters,
`if let`, `while let`, and `for`.

## Simple patterns

| Pattern | Matches |
|---------|---------|
| `42`, `"str"`, `true`, `'c'` | exact literal |
| `x`, `name` | binds the value |
| `_` | anything, no binding |
| `..` | rest (in tuples / arrays / records) |
| `mut x` | binds and marks as mutable |
| `ref x` | borrows the matched value immutably |
| `ref mut x` | borrows the matched value mutably |

## Borrowing variant payloads

Choose the match input according to whether you need to inspect or change the
original value. Matching `&value` borrows its payloads immutably; matching
`&mut value` borrows them mutably. A method called on a mutable payload binding
updates the original payload, including when the variant is a record field.

A payload reference can also be the result of `match`. It continues to borrow
its source after the pattern's scope ends: the original variant cannot be
replaced while that reference remains live. Every arm that reaches the
continuation contributes its possible source; an arm that returns from the
function contributes no result there. Returning a reference to local storage
does not extend that storage's lifetime.

Some loans are conservatively retained until their enclosing block ends.
Use a block returning an owned result when subsequent code needs to mutate
the original value after inspection.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

An explicit `ref mut` pattern borrows an individual payload field. This works
with both tuple variants and named-field variants. Assign through the reference
with `*binding = value`:

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` makes the local binding assignable; it does not request a mutable
borrow of the original field. Use `ref mut` or a mutable match input when the
change must reach the original value. An immutable borrow does not permit
mutation. The examples above execute through the interpreter.

## Tuples and arrays

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## Records

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// Also available: field shorthand
let User { id, email, .. } = user;
```

## Variants

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## Ranges

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` is exclusive; `..=` is inclusive.

## Or-patterns

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## And-patterns

`&` requires every constituent pattern to match. A binding does not remove
another constituent's restriction:

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## Guards

A guard is a boolean condition evaluated after its pattern matches:

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

A conditional arm does not provide unconditional coverage. The ordinary source
checker does not automatically prove arbitrary guard expressions: even
mathematically complementary conditions require an unconditional covering arm
unless their coverage is independently established by a supported proof path.

## Coverage checking

The compiler checks coverage for booleans, sum types, `Int` and `Float` in both
annotated and inferred expressions. `Int` ranges are checked over the full
signed 64-bit domain, with exact inclusive and exclusive endpoints. For example,
this partition needs no wildcard:

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

Integer refinements can restrict the domain that must be covered. The source
checker recognizes comparisons between the declared subject and integer
literals, combined with `&&`, `||` and `!`, including nested refinements:

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

Unsupported predicates do not establish a narrower domain or justify a
counterexample. For example, a modulo constraint needs unconditional coverage
when the coverage checker cannot establish its admissible values. Checking a
few values from a range never establishes coverage of the whole range.

`Float` literal patterns use IEEE equality. Include a fallback: `NaN` does not
equal any floating-point literal. Or-patterns combine coverage; and-patterns
intersect it.

An established missing case produces `E0601`. When conditional arms prevent
establishing coverage, the diagnostic says **coverage is not established**;
it does not present an unproved candidate as a counterexample. Studio and LSP
preserve that distinction.

Coverage analysis is not complete for all compound patterns. Some nested
record, array, type-test and view patterns produce `W0601` when coverage cannot
be established. This warning does not certify totality. If no arm matches at
runtime, the interpreter reports a non-exhaustive match; it does not execute
the final arm unconditionally.

## Type tests

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` is a pattern that matches values of the compile-time type `T`
and narrows the binding. It also exists as an expression for boolean
predicates:

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## Reference patterns

```verum
match &pair {
    &(a, b)      => ...,     // dereference then destructure
    &(ref a, _)  => ...,     // keep `a` as a reference
}
```

## Active patterns

Active patterns are named, user-defined matchers. They come in two flavours:

### Total (boolean return)

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### Partial (`Maybe` return — extracts a value)

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(n: Int)(s: Text) = parse_int(s);

match input {
    ParseInt(n) => f"got {n}",
    _           => "not a number",
}
```

## Rest

`..` skips fields or elements:

```verum
let Point { x, .. } = p;              // ignore other fields
let [first, .., last] = xs;           // first and last, ignore middle
match tuple { (a, _, _, d) => ..., }  // position-based (for tuples)
```

## Exhaustiveness

`match` is exhaustive by default — that's the design intent. **This
section's transcript has been removed, not corrected, because the
underlying claim is currently an open question, confirmed two
independent ways today:** a `match` on a 5-variant sum type with one
variant's arm omitted and no wildcard, checked with both `verum
check` and `verum verify`, compiled/verified clean with no diagnostic
at all — no missing-arm error, on either entry point. Until that's
resolved, don't rely on this page's specific claim that omitting an
arm is caught.

### How exhaustiveness is decided

Each arm becomes a row in a coverage matrix; each column corresponds to
one component of the scrutinee. The algorithm asks two questions:

1. **Is every value reachable?** — for each constructor of the
   scrutinee type, check that some row covers it. Missing constructors
   produce `E0601`.
2. **Is every arm useful?** — a later row is *useful* only if it
   matches something none of the earlier rows do. Redundant rows
   produce `W0602 unreachable pattern`.

Coverage for each pattern kind:

| Pattern kind | Treatment |
|--------------|-----------|
| Wildcard / identifier | Covers everything (terminates analysis) |
| Literal | Covers exactly one value |
| Variant / record / tuple | Recursive: product or sum decomposition |
| Range | Interval arithmetic — gaps and overlaps detected |
| Or | Union of alternatives |
| And | Conservative intersection (more restrictive than either) |
| Guard | **Conservative** — treated as *may fail* |
| Active (`Bool`) | Conservative, like a guard |
| Active (`Maybe<T>`) | Constructor match, like `Some/None` |
| Active (variant-returning) | Full exhaustiveness on return variants |
| TypeTest (`x is T`) | Coverage over the tested type's variants |
| Stream | Nil / single / two-or-more cases |

### Guards never prove exhaustiveness (by default)

Because a guard can evaluate to false, a match whose arms are all
guarded is **not** exhaustive:

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` not covered — both guards are false for x == 0
}
```

Add an unguarded arm (`0 => zero()` or `_ => other()`) to close the
match.

### Guard verification with SMT

Opt in to SMT verification of boolean/arithmetic guards with
`@verify(exhaustiveness)`:

```verum
@verify(exhaustiveness)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT proves the three guards partition Int
    }
}
```

The solver proves (or refutes) that the guard disjunction covers the
scrutinee type. Unprovable cases degrade to `W0603 match with all
guarded patterns (may fail)` rather than silently passing.

### Variant-returning active patterns

A custom active pattern that returns a *sum type* lets the compiler
prove exhaustiveness even though the match looks user-defined:

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // proven exhaustive — no wildcard needed
}
```

### Range overlap detection

Overlapping ranges trigger `W0606`, and the compiler suggests a
partition:

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### Error and warning codes

| Code  | Severity | Meaning |
|-------|----------|---------|
| E0601 | error    | non-exhaustive pattern match |
| W0602 | warning  | unreachable pattern |
| W0603 | warning  | all arms guarded — match may fail |
| E0604 | error    | invalid pattern for the scrutinee's type |
| W0605 | warning  | `is T` on a concrete type (redundant) |
| W0606 | warning  | overlapping range patterns |
| W0607 | warning  | range fully covered by earlier arms |

### Configuration knobs

The exhaustiveness checker exposes four config surfaces; every
documented field on each is honoured by the consumer (no inert
defenses). The user-facing contract is "set the field, observe
the difference". The main `ExhaustivenessConfig` and the
dependent-pattern variant share the same emission semantics —
toggling `warn_all_guarded` or `max_witnesses` produces
identical observable effects regardless of which checker the
orchestrator routes through.

#### `ExhaustivenessConfig` (main path)

| Field             | Default | What it gates                                       |
|-------------------|---------|-----------------------------------------------------|
| `max_witnesses`   | `3`     | Truncates the uncovered-cases enumeration after the standard / refinement-aware check fills the list. `0` means "unlimited"; any positive value caps the enumeration to bound the diagnostic size on cardinality-exploding scrutinees. |
| `check_redundancy`| `true`  | Toggles the redundancy pass over the matrix. |
| `warn_all_guarded`| `true`  | When every pattern in a non-empty match carries a guard, emits the W0603 `AllGuarded` warning into the result's `warnings` list. |
| `use_refinement`  | `true`  | Routes refined types (`Int{x: x > 0}` etc.) through the refinement-aware analysis that eliminates impossible cases. |
| `use_smt_guards`  | `false` | Master switch over the SMT-backed guard verification path. The path also requires `guard_verifier` to be `Some` (callers inject from `verum_smt::exhaustiveness_backend::SmtGuardVerifier`). |
| `solver_timeout_ms` | `100`   | Forwarded into `SmtGuardConfig.timeout_ms` when formal guard verification runs. |
| `guard_verifier`  | `None`  | Optional injected `&dyn GuardVerifier`. The trait lives in `verum_types`; concrete adapter implementations live in `verum_smt`. |

#### `CacheConfig`

| Field                     | Default        | What it gates                                |
|---------------------------|----------------|----------------------------------------------|
| `max_entries`             | `10_000`       | LRU-style eviction trigger.                  |
| `max_age`                 | `5 min`        | Per-entry expiration before re-computation. |
| `enable_structural_cache` | `true`         | Master switch. When `false`, `get` is miss-only and `put` is a no-op — useful for correctness pinning or debugging cache invariants. |
| `track_type_definitions`  | `true`         | Hash type definitions into the cache key so re-defining a type invalidates dependent entries. |

#### `DependentExhaustivenessConfig`

| Field                     | Default | What it gates                                       |
|---------------------------|---------|-----------------------------------------------------|
| `max_witnesses`           | `3`     | Caps the number of uncovered cases enumerated. |
| `check_redundancy`        | `true`  | Toggles the redundancy pass over the matrix.    |
| `warn_all_guarded`        | `true`  | Emits the W0603 `AllGuarded` diagnostic when every pattern carries a guard. Surfaced via `warn_all_guarded_enabled()`. |
| `use_smt_for_guards`      | `false` | Surfaced via `use_smt_for_guards_enabled()`. Downstream orchestrators that wrap the checker with an `SmtGuardVerifier` (from `verum_smt`) consult this to decide whether to feed guarded patterns through SMT before declaring the match exhaustive. |
| `track_index_refinements` | `true`  | Phase 4 (compute per-pattern index refinements). |

#### `SmtGuardConfig` (verum_types interface, verum_smt implementation)

| Field                | Default | What it gates                                       |
|----------------------|---------|-----------------------------------------------------|
| `timeout_ms`         | `100`   | Per-query timeout forwarded to the active solver adapter. |
| `max_guards`         | `10`    | Skips SMT analysis when guard count exceeds this — falls back to the syntactic-only verdict with `skipped: true`. |
| `extract_witnesses`  | `true`  | Whether SAT counterexamples are surfaced as `SmtWitness` entries. |
| `detect_redundancy`  | `true`  | Whether the redundancy pass runs alongside coverage. |

## Witness generation

For every non-exhaustive match, the compiler is designed to produce a
*concrete* example of an uncovered value — not just "incomplete." As
noted above, exhaustiveness checking itself did not fire in direct
testing today, so this section's witness-format example has been
removed along with the other one rather than left showing output from
a check that currently doesn't run.

The IDE surfaces the witness in real time through the LSP.

## Performance

The usefulness algorithm is O(n²) typical and memoised across match
expressions via an LRU cache. Target budgets: under 10 ms for typical
matches, under 100 ms for deeply-nested ones with dozens of
or-patterns.

## Irrefutable patterns

In `let` and function parameters, the pattern must match every value
of the type (irrefutable). `Point { x, y }` is irrefutable (records
have only one shape); `Shape.Circle { .. }` is not (it is one variant
of several).

## See also

- **[Functions](/docs/language/functions)** — how exhaustiveness
  interacts with `ensures` and totality.
- **[Refinement types](/docs/language/refinement-types)** — narrowing
  a binding via its guard pattern.
- **[Dependent types](/docs/language/dependent-types)** — length- and
  shape-indexed pattern matching.
- **[Cookbook → refinement patterns](/docs/cookbook/refinements)**.
