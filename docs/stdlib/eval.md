---
sidebar_position: 3
title: eval
description: Call-by-push-value term algebra — foundations for computational properties and evaluation strategies.
status: partial
status_detail: "Interpreter conformance tests in core-tests/eval/cbpv cover the CbpvTerm algebra, kind classification, canonical-value predicate, capture-avoiding substitution, small-step reduction, budgeted normalisation, and alpha-equivalence. Native AOT parity is tracked separately."
---

# `core.eval` — Call-by-Push-Value

Term algebra and small-step reducer for **Call-by-Push-Value** (CBPV) —
Levy's unifying framework that sits between call-by-value and
call-by-name. This module is the user-facing mirror of the CBPV
analysis core in [`verum_types::cbpv`](/docs/architecture/crate-map),
shipping the syntactic algebra, syntactic-category classification,
capture-avoiding substitution, small-step reduction, budgeted
normalisation, and α-equivalence in pure Verum.

Use this module to:

- Study CBPV as a calculus.
- Translate between CBV and CBN programs.
- Build IRs that need a principled treatment of thunked / forced
  computations.
- Verify properties of evaluation-strategy translations.

## Why CBPV?

CBPV separates syntax into **values** and **computations**:

- A **value** is pure, copyable, and erasable — variables, lambdas, and
  thunks.
- A **computation** is a potentially effectful action. It **must** be
  sequenced to yield a value; it cannot be casually duplicated.

This division gives evaluation strategy a clean home. Call-by-value and
call-by-name are both encodable in CBPV:

- CBV = evaluate arguments first via `SeqTo`, then pass values.
- CBN = suspend arguments as `thunk (return V)` values and `force` them
  at each use site.

CBPV is the intermediate representation of choice when reasoning about
both laziness and strictness together, which is why Verum's compiler
uses it to analyse `pure` functions, lower staged meta code, and check
`Async` / `IO` separation.

## Choosing an evaluation model {#choosing-an-evaluation-model}

| Model | Representation in `core.eval.cbpv` | Typical use |
|---|---|---|
| **Call-by-value (CBV)** | Sequence arguments via `SeqTo`, then pass `CbpvKind.Value` terms | Eager evaluation semantics and strict IR lowering |
| **Call-by-name (CBN)** | Suspend arguments with `Thunk(Return(V))` and `Force` at each use site | Lazy evaluation semantics and non-strict translation proofs |
| **Call-by-push-value (CBPV)** | Explicit separation of `CbpvKind.Value` and `CbpvKind.Computation` | Unified analysis of strict/lazy mixing, purity, and staged execution |
| **Delimited continuations** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Modeling effect handlers and higher-order control-flow calculi |

## Module shape

| File | What's in it |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, smart constructors, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Quick start {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) reduces in one step to return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Sequence-bind: (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Kinds

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Every CBPV term has a unique syntactic category (`CbpvKind.Value` or
`CbpvKind.Computation`). `CbpvKind` implements `PartialEq`, `Eq`,
`Display`, and `Debug`.

## Terms

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

In `core.eval.cbpv`'s unified encoding, both syntactic categories share
a single ADT classified by `cbpv_kind_of`:

- `Var` — variable reference (**value**).
- `Lam` — lambda **value** whose body is a computation.
- `Thunk` — suspended computation, packaged as a **value**.
- `Return` — lift a value into a trivial **computation**.
- `SeqTo` — sequencing **computation**: run the producer, bind its
  returned value to `binder`, continue with `body`.
- `Force` — **computation** that runs a thunked computation.
- `App` — **computation** applying a function term to a value argument.

`CbpvTerm` implements `PartialEq`, `Eq`, `Display`, and `Debug`.
`PartialEq` / `Eq` check syntactic equality; use `cbpv_alpha_eq` for
α-equivalence.

## Smart constructors

Prefer these over raw variant constructors — they wrap children in
`Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Predicates

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind`

Returns the syntactic category of `t`. Never fails — every well-formed
term has a unique kind (`Var`, `Lam`, `Thunk` → `CbpvKind.Value`;
`Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool`

Returns `true` if `t` is a **canonical value** — specifically `Lam` or
`Thunk` (not an uninstantiated `Var` and not a computation node such as
`Return`, `SeqTo`, `Force`, or `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Reduction rules

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

These three rules are complete for pure CBPV. `cbpv_step` applies them
at top level and beneath congruences (under `Force`, under the producer
of `SeqTo`, under `App` operands, and under `Return`).

## Substitution + reduction surface

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

`CbpvStep` implements `PartialEq`, `Eq`, `Display`, and `Debug`.

- `cbpv_occurs_free` checks whether `name` occurs free in `t` (not bound
  by an enclosing `Lam.param` or `SeqTo.binder`).
- `cbpv_substitute` is **capture-avoiding**: when descending under a
  binder that would capture a free variable of the replacement, the
  binder is α-renamed to a fresh name.
- `cbpv_step` returns the term back in either branch (`Stepped` /
  `Normal`) so iteration does not require cloning — the ADT carries
  `Heap<CbpvTerm>` children and ownership is threaded through the loop.
- `cbpv_normalise(t, gas)` drives the small-step reducer to a fixed
  point with a hard step budget. Returns `(final_term, steps_used)`;
  `steps_used < gas` means a normal form was reached, `steps_used == gas`
  means the budget was exhausted on a non-terminating reduction (e.g.
  `ω = thunk (force x)`).
- `cbpv_alpha_eq` compares two terms up to consistent renaming of bound
  variables using a parallel scope stack.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Worked example — CBV vs. CBN encoding

Consider applying a function `f` to an argument computation `arg`.

### CBV encoding (evaluate `arg` first via `SeqTo`)

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

The argument producer runs **first**, binds its returned value to `y`,
and then passes `y` into `fn_val`.

### CBN encoding (suspend `arg` as a `Thunk`)

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

Under CBN, the argument is suspended as a thunk; each `cbpv_force` of
`x` inside the function body runs the suspended computation again.

CBPV makes both shapes syntactically explicit so analyses can inspect
and transform strict and lazy evaluation uniformly.

## Use by the Verum compiler

The compiler maps user-level constructs into CBPV in `verum_types::cbpv`
for evaluation-order analysis:

- `pure fn` body → a pure CBPV computation.
- `async fn` body → a CBPV computation with `IO`/`Async` properties.
- `@const` expressions → CBPV computations evaluated at compile time.
- `fn*` generator yields → CBPV `SeqTo` with a resumable binder.

The compiler's internal lowering is not exposed as user API — this
module provides the matching user-space term algebra and reducer.

## Limitations

The module is intentionally focused:

- No static kind/type judgement checker — `cbpv_kind_of` classifies
  individual nodes, while full kind and type verification lives in
  `verum_types::cbpv`.
- No algebraic-effects layer — Verum tracks side effects with
  **computational properties** inferred from the code, not with CBPV
  effect operators and not with an algebraic effect system.

## Relationship to `core.control`

Both modules expose term algebras and small-step reducers for
control-flow and evaluation studies:

| Module | Calculus |
|---|---|
| `core.control` | Delimited continuations (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

They are **orthogonal** — each suits a different kind of semantic study.
CBPV is the canonical home for monadic semantics and evaluation-order
analysis; shift/reset is the canonical home for expressive delimited
control (coroutines, backtracking, handlers).

## Status

| File | Status | Conformance suite |
|---|---|---|
| `mod.vr` | **partial** | — (umbrella re-exports) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## See also

- **[`stdlib/control`](/docs/stdlib/control)** — delimited
  continuations.
- **[Functions → modifiers](/docs/language/functions#function-modifiers)**
  — `pure` uses the CBPV pure fragment.
- **[Architecture → compilation pipeline](/docs/architecture/compilation-pipeline)**
  — where CBPV fits in the lowering.
- Paper: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy,
  2003).
