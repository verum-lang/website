---
sidebar_position: 2
title: Refinement Reflection
description: "Pure functions become SMT definitions, so refinements and theorems can speak the vocabulary your program already uses."
---

# Refinement Reflection

Refinement predicates and theorem goals can call your own functions —
but the verification engine only knows what a call *means* if the function
has been **reflected** into the SMT logic. Reflection is how Verum extends
the refinement vocabulary with the predicates a program already defines.

This page explains what gets reflected, what a reflected function turns
into, and where the reflection boundary sits.

## Quick Start {#quick-start}

Define a pure, context-free predicate (`is_even`) and use it directly inside a
`@verify(formal)` postcondition (`where ensures is_even(result)`):

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## The problem

The refinement language is decidable on purpose: arithmetic, booleans,
comparisons. That is why `self.len() > 0` needs no extra annotations.

Realistic invariants need domain predicates. Is a witness complete? Is
a tree balanced? Does a configuration satisfy its layer conditions?
These are yours; the verification engine does not know them unless it is
told.

Told *how* matters. An unreflected `p(w)` reaches the verification engine
as an opaque application with no defining axiom: goals mentioning it are
neither true nor false, they are unconstrained — which shows up as an
unproved goal even when the fact is available verbatim as a hypothesis.

## What gets reflected

Reflection is automatic — there is no attribute to write. Every
function in the module is offered to the reflector, and one receives a
definitional axiom when it is:

- **Context-free** — declares no contexts (`using [...]` makes a function
  ineligible; its result may depend on injected state).
- **Parameterised with a body** — nullary functions are constants rather
  than unfolded definitions, and bodyless declarations have nothing to
  unfold.
- **Foldable into a single expression** — the body is one expression, or a
  block ending in a tail expression whose statements consist of `let`
  bindings, plain `=` reassignments to locally introduced variables,
  early-return guards (`if c { return e; }`), and constant-trip-count
  `while` loops (unrolled within the fold's 256-statement and
  `VERUM_FOLD_TERM_BUDGET` node-count budgets, defaulting to 200,000
  nodes).
- **Expressible** — the folded body translates into the SMT-LIB fragment
  below.

When a function declared `pure` (and not `async`, generator, `extern`, or
`throws`) has a body that cannot be folded or translated — for example, a
loop with a dynamic bound or an unsupported operator — reflection emits an
**opaque declaration** `(declare-fun f (S…) R)` with no defining axiom.
That preserves congruence (`f(x) == f(x)`) and keeps goals naming `f`
well-formed without risking an unsound axiom. Non-`pure`, nullary,
bodyless, or context-bearing functions are declined completely. No
incorrect axiom is ever emitted — the translator refuses or stays opaque
rather than approximating.

```verum
// Reflected: pure, one expression, parameterised.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// Reflected: `let` bindings fold into the tail.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// Reflected: early-return guards become nested `if … else`, which is
// what a lexicographic comparison is written as.
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// Reflected: field access over a record witness.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// Reflected: an aggregate over other reflected functions.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## What the translator expresses

`verum_smt::expr_to_smtlib` covers:

| Verum | SMT-LIB |
|---|---|
| integer / boolean / float literals | `42`, `true`, `3.5` |
| parameters and variables | bare symbols |
| `+ - * / %` | `+ - * div mod` |
| `& \| ^` on integers | 64-bit signed `int2bv` / `bv2nat` round trip |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` over nullary variants | right-to-left `ite` chain guarded by `(= k path_K.A)` |
| `match r { K.A(x) => … }` binding a payload | guarded by `(Verum!is!K!A r)`, with `x` bound to `(Verum!payload!K!A!0 r)` |
| `let x = e; …` and plain local reassignment `x = e;` | substituted into what follows |
| `if c { return t; } rest` | `(ite c t rest)` |
| constant-trip-count `while` loop | unrolled by constant-folding the condition against current bindings |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (tuple or newtype positional access) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (indexing) | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`, including chains | `(Verum!method!P!method p args…)` |
| `e as T` (widening cast) | translates `e` directly |

A constructor carrying a payload is not a constant, so its arm cannot
test equality with one. It gets a **discriminant** — a predicate on the
scrutinee — and each payload position gets a **projection**, alongside
three facts: some constructor holds, no two hold together, and a
nullary constructor's discriminant is exactly equality with its
constant. That last one is what lets a `match` mixing both kinds of arm
agree with itself.

The record, positional, index, and method rows are what let a predicate
over a **record witness**, **newtype**, or **protocol receiver** reflect
at all. They lower to uninterpreted projection symbols over the
receiver's sort: the verification engine learns nothing about the field's
*value*, only that one receiver always projects to one value — which is
exactly what a field-conjunction body and a hypothesis about the same
receiver need in order to meet.

Anything outside this fragment — `while` loops whose trip count is not
constant, compound assignments (`+=`), writes to fields or indices,
destructuring `let` patterns, guarded match arms, an `if` whose block
does more than return one value, or a body exceeding the fold budgets —
falls back to an opaque declaration (for `pure` functions) or declines
reflection rather than mistranslating. Run with `VERUM_LOG=debug` to
see which gate a function hit:

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

The `let`, local-reassignment, and guard rows are substitutions into a
body the verification engine then trusts, so their ORDER is part of the
contract: a guard is folded with the bindings written before it and none
of those after, because a binding that follows a guard is only reached
when the guard did not fire — which is exactly the else-branch that
guard becomes.

## Sorts

A reflected signature must name the same sorts the goal side names, or
the two emit conflicting symbols and the verification engine treats them
as unrelated. Both translators therefore answer from one authority:

| Verum type | Sort |
|---|---|
| `Int` and the integer family | `Int` |
| `Float` family | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | the sort of `T` — all three reference tiers carry their referent's facts |
| refined types `T{ ... }` | the sort of `T` |
| a record, variant, newtype, or generic instantiation (`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, uninterpreted |
| a variant constant `K.A` | `Verum!K` — the same sort its parameters carry |
| the function's own bare type parameter `T` in `fn f<T>(x: T)` | `Int` |
| any other unnamed structural type | `Verum!<Tag>` — shared shape tag with the goal translator |

A type the program declares is opaque **under its own name**, never a
scalar. That distinction is load-bearing: substituting `Int` for a
record turns a projection into arithmetic that means nothing, and a
discharge engine can then "prove" unrelated things about it. Generic
instantiations such as `Hash<32>` or `List<Authority>` share the opaque
sort of their base constructor (`Verum!Hash`, `Verum!List`) so field and
method projections resolve across instantiations.

A function's own bare type parameter (`T` in `fn ident<T>(x: T) -> T`)
is the other half: it stands for the caller's type rather than a nominal
type declared in the module, so both the reflected signature and the goal
side map it to `Int` so the two agree at every call site.

Types a module MOUNTS count as declared: the shapes come from every
module the check loaded, not only from the file being verified.

## What a reflected function becomes

Two lines per function, plus whatever declarations its body needs:

```smt2
; declarations the body depends on
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; the function itself
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Sort declarations are emitted before the functions that use them, and
identical declarations coming from several functions are emitted once.
An opaque `pure` function emits only its `(declare-fun …)` line and any
required `(declare-sort …)` lines, with no `(assert (forall …))` axiom.

## The closure gate

A body that names a symbol the block never declares makes the
verification engine reject the **entire** block — every reflection in the
module, not just the offending one. The registry therefore closes itself
under its call graph: an entry whose body references something neither
declared nor reflected is dropped, iterating to a fixpoint because
dropping one entry can open its callers.

Each drop is reported, never silent:

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Reading this warning as "the aggregate is unreflectable" is the wrong
conclusion — it names the *leaf* that failed. Make the leaf reflectable
(or mark it `pure` so it receives an opaque declaration) and the
aggregate follows.

## Seeing what happened

When a goal will not close, the prover explains itself:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

The trace names the tactic, the goal it faced, how a lemma was
instantiated, and — when unification fails — both sides of the failure.
See **[Proof honesty](/docs/verification/proof-honesty)** for the wider
discipline this belongs to.

## Reflection boundary {#current-boundary}

Reflection is **non-recursive**: a function whose body calls itself is
not unfolded, and there is no `decreases`-checked recursive encoding.
Structural predicates over recursive data (tree balance, sortedness of a
cons-list) are therefore stated as protocol methods or record fields and
reasoned about through their projections, rather than unfolded.

Loops with non-constant trip counts, guarded match arms, compound
assignments, writes to fields or indices, and narrowing integer casts
are likewise outside the unfolded fragment. Where a predicate needs
them, keep the function unreflected (or opaque under `pure`) and state
the facts it guarantees as explicit `requires` / `ensures` contracts on
the function or theorem that uses it.

## Related

- **[Gradual verification](/docs/verification/gradual-verification)** —
  the thirteen strategies and where the SMT layer sits in the ladder.
- **[SMT routing](/docs/verification/smt-routing)** — how verification
  routing dispatches an obligation, and why.
- **[Proof honesty](/docs/verification/proof-honesty)** — what a verdict
  is allowed to claim, and how it must say where it came from.
