---
sidebar_position: 4
title: control
description: Delimited continuations — shift / reset term algebra.
status: partial
status_detail: "Interpreter conformance tests in core-tests/control/continuation cover CcTerm construction, free-variable analysis, capture-avoiding substitution, small-step reduction, budgeted normalisation, and alpha-equivalence. General evaluation-context shift lifting and native AOT parity are tracked separately."
---

# `core.control` — Delimited Continuations

Term algebra and small-step reducer for **delimited continuations** via
`shift` and `reset`.

The module exposes the continuation calculus as a data structure
together with free-variable analysis, capture-avoiding substitution,
small-step reduction, budgeted normalisation, and α-equivalence.
Verum's own concurrency primitives — `async fn`, generator functions
(`fn*`), and the `Result` error ladder — do not use first-class
continuations; they are compiled directly. What this module gives you
is a way to **model**, **prove properties of**, or **translate** code
from languages that do use shift/reset: OCaml effect handlers, Scheme's
delimited `call/cc`, Racket's delimited prompts, F\#'s computation
expressions, and algebraic effect systems.

Use this module when you want to:

- Study a delimited-continuation calculus operationally.
- Translate an effect-handler program into Verum code without a runtime
  shift/reset.
- Verify properties of higher-order control-flow programs.

## Choosing a control-flow mechanism {#choosing-a-control-flow-mechanism}

| Need | Use | Why |
|---|---|---|
| Recoverable errors and early return | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Compiled directly with zero continuation allocation |
| Cooperative concurrency and structured cancellation | `async fn` + `Nursery` ([`core.async`](./async.md)) | State-machine lowering integrated with the executor |
| Lazy pull streams and coroutines | Generator functions (`fn*`) + `Iterator` | Direct state-machine lowering with zero heap capture |
| Modeling, proving, or translating `shift` / `reset` calculi | `core.control.continuation` | Pure-Verum `CcTerm` AST, capture-avoiding substitution, and budgeted small-step reducer |

## Module shape

| File | What's in it |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, smart constructors, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation` is the source-level mirror of the compiler's
`verum_types::continuation_calculus` analysis core, shipping both the
term algebra and an executable small-step reducer in pure Verum.

## Quick start {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Reduce a β-redex inside reset: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. One-shot shift capture: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Terms

```verum
public type CcTerm is
    | Const { payload: Text }                                       // atomic value
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — an atomic value payload. The `Text` field is a free-form
  label; the calculus is polymorphic over the value domain.
- `Var`, `Lam`, `App` — the ordinary lambda-calculus core.
- `Reset` — a **delimiter**. Evaluating `reset M` evaluates `M` fully,
  and any `shift` inside `M` captures up to this boundary.
- `Shift` — **continuation capture**. Inside `reset`, `shift k. M`
  captures the surrounding computation as `k` (a continuation value)
  and evaluates `M` with `k` bound.

`CcTerm` implements `PartialEq`, `Eq`, `Display`, and `Debug`.
`PartialEq` / `Eq` check syntactic equality (`λx. x` and `λy. y`
compare unequal); use `cc_alpha_eq` for α-equivalence.

### Field shape

Children of `Lam`, `App`, `Reset`, and `Shift` are held in `Heap<T>`
because `CcTerm` is recursive. The heap indirection provides a sized
representation for an unbounded syntax tree.

## Smart constructors

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // atomic constant
public fn cc_var(name: Text) -> CcTerm;                      // free variable
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-abstraction
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // application
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Use the smart constructors rather than raw variant literals: all fields of `CcTerm`'s variants are module-private in `core.control.continuation`, and the smart constructors handle `Heap<T>` wrapping.

## Predicates

### `cc_is_value(t: CcTerm) -> Bool`

A term is a **value** if it cannot reduce further on its own. In this
calculus, only `Const` and `Lam` are values. Variables, applications,
`reset`, and `shift` are not values.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool`

Returns `true` if `name` appears free in `t` — that is, not bound by an
enclosing `Lam` or `Shift` with the same name. Used internally by
capture-avoiding substitution to decide when α-renaming is needed.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Capture-avoiding substitution

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm`

Substitutes `to` for every **free** occurrence of the variable named
`from` in `t`. Respects the scoping of binders — skips shadowed subterms
under a `Lam` or `Shift` that rebinds `from`, and α-renames any binder
that would capture a free variable of `to`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Reduction rules

The three-rule operational semantics of shift/reset:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (when V is a value)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**β-reduction** is ordinary function application.

**reset-value** says: once the delimited sub-computation reaches a
value, the delimiter is removed.

**shift-capture** is the distinguishing rule. `E` is the evaluation
context — everything strictly outside `shift` but inside `reset`. The
captured continuation is `λx. reset E[x]`: a function that, when called
with `x`, plugs `x` back into the hole in `E` and resets the resulting
computation so any further `shift` inside `E[x]` binds to *this*
`reset`, not an outer one. In `cc_step`, the immediate-prompt rule fires
as `reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### What makes `shift`/`reset` powerful

A captured continuation is a **first-class value**:

- It can be **called zero times** (abort the continuation).
- It can be **called once** (the usual case — `yield`-style behaviour).
- It can be **called many times** (non-deterministic search,
  backtracking, coroutines).

Almost every higher-order control construct reduces to one of these
patterns.

## Encoding control operators

The three patterns below illustrate the standard shift/reset encodings in the term algebra. Note that `cc_step`'s small-step reducer currently fires shift-capture only directly under a `Reset` (`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) with call-by-name β-reduction on `App(Lam, arg)`, rather than lifting `shift` across an arbitrary surrounding evaluation context `E[...]`.

### `yield` (one-shot capture)

A term using `shift` directly under `reset` invokes `k` once to resume with a yielded value:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

Under `cc_normalise(producer, 100)`, `k` is bound to `λx. reset x` and the term reduces cleanly to `cc_const("yield-value")`.

### Exception handling (zero-shot capture)

An aborting `shift` ignores the captured continuation `k`:

```verum
// reset (shift k. "error!")   (body ignores k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Because `k` is unused, the captured continuation is discarded and `cc_normalise(with_exception, 100)` reduces directly to `cc_const("error!")`.

### Non-deterministic choice (multi-shot capture)

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

The continuation `k` is invoked twice inside the `shift` body, reducing both branches (`k "left"` and `k "right"`) into arguments of `pair`.

## Why Verum ships this as a library, not a language feature

The Verum design picks a **small, specialised** set of control
mechanisms:

- `async fn` for suspension (desugars to a state machine, no
  continuations).
- `fn*` / `async fn*` for generators (iterator protocol, no
  continuations).
- `Result<T, E>` + `?` for recoverable errors (sum types, no unwinding).
- `panic` + `recover` for unwinding (per-task; no continuation capture).

This stack is **zero-cost**, **interoperable with C**, and
**verifiable**. First-class delimited continuations would add a runtime
cost — a call-stack copy on capture — and a verification burden. By
exposing the calculus as a pure term algebra and reducer, Verum lets you
reason about continuation-based programs while keeping the language's
runtime predictable.

## Reduction engine

The three reduction rules ship as a small-step reducer alongside
free-variable analysis, substitution, and α-equivalence:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` also implements `PartialEq`, `Eq`, `Display`, and `Debug`.

- `cc_step` fires β at the top of `App`, the value and immediate `Shift`
  rules inside `Reset`, and reduces beneath congruences (under `App`
  head and argument, and under `Reset`'s body). A `Shift` outside any
  `Reset` is stuck — matching the operational semantics of delimited
  control.
- The captured continuation in the immediate shift rule is reified as
  `λx. reset x` with a fresh `x` (chosen so it does not shadow a free
  variable inside `body`).
- `cc_normalise(t, gas)` runs reduction to a fixed point with a hard
  step budget, returning `(final, steps_used)`. `steps_used < gas`
  guarantees a normal form was reached (reaching a normal form on step
  `gas` itself returns `steps_used == gas`).
- `cc_alpha_eq` compares terms up to consistent renaming of `Lam` /
  `Shift` binders, via scope-tracking parallel traversal like
  [`cbpv_alpha_eq`](/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Status

| File | Status | Conformance suite |
|---|---|---|
| `mod.vr` | **partial** | — (umbrella re-exports) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## See also

- **[Async & Concurrency](/docs/language/async-concurrency)** —
  Verum's chosen suspension story.
- **[`stdlib/eval`](/docs/stdlib/eval)** — Call-by-Push-Value term
  algebra and small-step reducer.
- **[`stdlib/logic`](/docs/stdlib/logic)** — type-level logic,
  orthogonal to this control algebra.
- Paper: *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
