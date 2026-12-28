---
sidebar_position: 10
title: Tactic Catalogue
description: Every built-in tactic — signatures, semantics, and when to reach for which.
---

# Tactic Catalogue

Tactics are the verbs of Verum's proof DSL. A tactic transforms a proof
state — zero or more open goals, each with a context of hypotheses —
into a new proof state. A `proof by T` succeeds when `T` drives the
proof state to zero goals.

This page is the reference to every **built-in** tactic. For the DSL
syntax, see [Proof DSL](/docs/language/proof-dsl).

Grammar:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Quick Start {#quick-start}

Discharge arithmetic identities automatically using `proof by auto` inside
`theorem` declarations alongside a runnable `fn main()`:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Trivial tactics

### `trivial`

Solves goals that are definitionally true: `true`, `0 <= 0`,
`forall x: Unit. x == ()`, and simple reflexive equalities.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption`

Closes a goal if it is **exactly** one of the current hypotheses.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction`

Closes any goal if the hypotheses include a logical contradiction
(e.g. `h: False`, or `a > b` together with `a <= b`).

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Introduction tactics

### `intro`

Introduces one variable or hypothesis from the goal:

- `forall x: T. P(x)` → `P(x)` with `x: T` in context.
- `P -> Q` → goal becomes `Q` with `h: P` in context.

```text
// Goal: forall n: Int. n == n
proof {
    intro n;
    // Now: n: Int, goal: n == n
    exact Eq.refl(n)
}
```

### `intros`

Repeats `intro` until the goal is no longer a `forall` or an
implication. A common opening move.

### `exact(term)`

Provides the exact proof term — used when the caller has a witness.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)`

Applies a lemma or hypothesis. Matches the goal against the lemma's
conclusion; remaining premises become new subgoals. The tactic backend
substitutes the same inferred arguments into the conclusion and every premise.
Only declared lemma parameters can be inferred; function and predicate names
remain fixed. Explicit arguments retain their expression structure and must
match the declared arity. They cannot be replaced by different inferred values
to make a goal fit. Existential binders are not universally instantiable lemma
parameters.

```text
// Goal: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Simplification tactics

### `simp`

Rewrite-based simplifier. Applies the built-in simplification lemma set
and in-scope equalities until a fixed point is reached.

```text
proof by simp
```

`simp` is the first thing to try for algebraic identities, trivial
containers, and standard-library lemmas.

Verum has no named-argument call syntax; to supply extra lemmas to
simplification, use `simp_with([lemma1, lemma2])`. The tactic backend
refuses `simp at hypothesis` until it can check the transformation of
that particular hypothesis; it does not substitute unfolding or goal
simplification for the requested operation.

### `unfold(name)`

Expands a definition one step. Useful when `simp` refuses because of
opacity:

```text
proof {
    unfold is_sorted;          // expand the predicate
    simp;
    omega
}
```

### `rewrite(eq)`

Rewrites the goal left-to-right by the given equality (`rewrite` or its
short alias `rw`). For right-to-left (reverse) rewriting, place `<`
before the equality term (`rewrite < eq`). An optional `at hyp` clause
targets a hypothesis where supported by the proof backend:

```text
proof {
    rewrite add_comm(a, b);    // replaces `a + b` with `b + a`
    rewrite < add_zero(a);     // reverse direction
    simp
}
```

## Arithmetic tactics

### `omega`

Decision procedure for **Presburger arithmetic** — linear integer
arithmetic with +, −, ·-by-constant, <, ≤, =, ≠, and quantifiers.

Solves:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

Does **not** solve non-linear goals (`a * b == b * a` may fail,
`a * a >= 0` fails). Use `ring` for those.

### `ring`

Decides equalities in commutative rings — polynomial identities in
`Int`, `Float`, `Rational`, and user-defined rings.

```verum
proof by ring          // for (a + b)² = a² + 2ab + b²
```

### `field`

Like `ring` but over fields — allows division by nonzero. Requires
hypotheses that denominators are nonzero.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Structural tactics

### `induction(target)`

The legacy tactic backend supports signed integer induction. It creates
obligations at zero, at `k + 1` for nonnegative `k`, and at `k - 1` for
nonpositive `k`. The theorem's preconditions are substituted at each target;
they are not granted at an unrelated predecessor.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Every generated obligation needs a branch. Written branch proofs are checked
whether or not the original goal is automatically decidable. A `have` must
be proved from the actual generated context; it cannot invent an induction
hypothesis. Named constructor patterns, general structural induction, strong
induction and well-founded induction require checked typed eliminators that
this backend does not yet supply, and are explicitly refused.

### `cases(target)`

A named tactic can split a Boolean parameter or disjunctive hypothesis.
Structured cases use binding-free literal patterns or explicit predicates.
They must prove guard coverage and establish the original conclusion in
every branch. Binder and constructor patterns require separate typed
correspondence evidence.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast`

Heavy structural search — tries `intro`s, `cases`, `simp`,
`assumption`, and a bounded set of lemma applications. Best when
`auto` is not strong enough but the goal is still propositional or
simply quantified.

## Automation

### `auto`

The workhorse. Composes `intros`, `simp`, `assumption`, `omega`, and a
bounded search over in-scope lemmas. The default when no tactic is
specified by an `@verify(formal)` function.

`auto` takes **no parameters** — `tactic auto() { auto }`. There is no
`depth`, `lemmas` or `timeout` setting to pass, and no named-argument
call form in the language at all: `arg_list` in `grammar/verum.ebnf` is
a list of expressions, so `auto(depth = 8)` parses `depth = 8` as an
assignment and fails with `unbound variable: depth`.

The library's way of varying a tactic is a **separate tactic**, not an
options bag — `simp()` beside `simp_with(lemmas)`, `intro()` beside
`intro_as(name)`, `destruct(var)` beside `destruct_as(...)`. To bring
extra lemmas into a search, name them:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt`

Hands the goal to the SMT layer — a single adapter or a portfolio,
selected by the router. See
[verification/smt-routing](/docs/verification/smt-routing).

```text
proof by smt
```

`smt` takes no parameters either — `tactic smt() { smt }`. Backend,
logic and timeout are the router's decision, not a call argument; see
[verification/smt-routing](/docs/verification/smt-routing) for what
steers it.

## Cubical type theory

### `cubical`

Solves equalities by cubical reasoning: `transport`, `hcomp`, and
coherence laws in cubical type theory. Required for proofs involving
`HottPath<T>(a, b)` paths.

See [verification/cubical-hott](/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Category theory

### `category_simp`

Simplifies commutative diagrams and categorical identities. Knows
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, functor laws, monad laws,
adjunction laws.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

Declared in `core.math.tactics` as `tactic category_law<C: Category>()`
(no value parameter). Dispatches automatically on the categorical goal —
applying identity, associativity, and functor/monad laws without taking a
law-name argument.

### `descent_check`

Verifies that a construction over a category of covers coheres — used
in sheaf-theoretic and scheme-theoretic verification contexts.

## Combinators

### `;`  (sequencing)

Runs tactics in order. Common idiom:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }`

If `t` fails (leaves goals unchanged or errors), run `t2` instead.

```text
proof by try { auto } else { smt }
```

### `try { t }`

Short for `try { t } else { trivial }` — never fails, even if `t`
did nothing.

### `repeat { t }` and `repeat(n) { t }`

`repeat { t }` applies `t` until it stops making progress
(`TacticExpr::Repeat(Heap<TacticExpr>)`). The bounded `repeat(n) { t }`
form is reserved in `grammar/verum.ebnf` and is not yet accepted by
`verum_fast_parser` or the tactic evaluator.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }`

Try each `t_i` in order; the first one that succeeds wins. If all
fail, `first` fails.

```text
proof by first {
    omega ;         // cheap, often works
    ring ;
    smt             // heavy last resort
}
```

### `all_goals { t }`

Apply `t` to each subgoal generated by the preceding tactic:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }`

The implemented unindexed form applies `t` to the active goal. Indexed
selection across an explicit goal stack is not supported by this tactic
surface; do not rely on `focus(i)` to select a branch. Use explicit checked
case bodies when branches need different evidence.

## User-defined tactics

:::caution{title="A tactic body is parsed but not checked"}

Name resolution and type checking do not enter a
`tactic` body. The same two lines are refused inside `fn` and accepted
inside `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Only syntactic damage is caught — the parser does enter the body. So a
clean `verum check` over a file containing a tactic says nothing about
what the tactic's body refers to or whether its types line up. Read the
bodies on this page as illustrations of the shape, and expect no
compiler help while writing your own.

:::

`tactic name<generics>(params) { body }` declares a tactic that
composes built-in and user-defined tactics. Tactics are polymorphic,
typed, and structured — they can take typed parameters with defaults,
open type variables, and build their proof search with `let`, `match`,
`if`, and `fail` in addition to the usual combinators.

### Minimal form

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Generic tactics

Tactics can be parameterised by types — essential for writing once,
applying across every model of a theory:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Type arguments are passed with angle brackets at call sites:
`category_law<C>()`, `functor_law<F.Source>()`.

### Typed parameters

Parameters accept both the classical *kind* forms (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`) and any concrete type. An
optional default value is supplied with `= expr`:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle is not a registered meta-function"}

`@llm_oracle` is not registered in `verum_ast::meta_fn::REGISTRY`. In
ordinary expression position, calling an unknown `@name(...)` is refused
with `error<E0410>: unknown meta-function`. Inside a `tactic` body (such
as `core/math/tactics.vr`, which uses `TacticProp`), the body is parsed
without type checking. Read the block above as the intended shape of an
oracle tactic; the parameter-kind table below is unaffected.
:::

| Parameter kind | Meaning                                                     |
|----------------|-------------------------------------------------------------|
| `Expr`         | Any expression — bound as-is, substituted into the body     |
| `Type`         | A type expression                                            |
| `Tactic`       | A higher-order tactic (a tactic that takes tactics)         |
| `Hypothesis`   | A simple identifier referring to an in-scope hypothesis     |
| `Int`          | An integer literal                                          |
| `Prop`         | A first-class proposition                                   |
| *any type*     | Arbitrary typed parameter — `Float`, `List<T>`, `Maybe<U>`, …|

### Structured tactic bodies

Tactic bodies are not only sequences of combinators — they can thread
local state and branch on values:

- `let name: T = expr;` — local binding, analogous to Lean's monadic
  `let x ← …`. The bound value is available to the rest of the tactic
  sequence.
- `match scrutinee { P => tactic, … }` — pattern-directed branching;
  each arm is a full tactic expression.
- `if cond { t1 } else { t2 }` — conditional tactic execution.
- `fail("reason")` — abort this proof branch with a diagnostic; feeds
  into enclosing `try`/`first` combinators for recovery.

### Grammar

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Cheat-sheet: when to reach for which

| Goal kind                                   | First try       | Fallback           |
|---------------------------------------------|-----------------|--------------------|
| Trivial equality                            | `trivial`       | —                  |
| `H ⊢ H`                                     | `assumption`    | —                  |
| Linear integer arithmetic                   | `omega`         | `smt`              |
| Polynomial identity                         | `ring`          | `field`, `smt`     |
| Signed integer induction                    | `induction`     | `auto` on each generated obligation |
| One-shot case split                         | `cases`         | `blast`            |
| Rewrite by a known lemma                    | `rewrite`       | `simp_with([...])` |
| Expand a named definition                   | `unfold`        | `simp`             |
| Unknown — general SMT theory                 | `smt`           | `auto`             |
| Cubical path / HoTT                         | `cubical`       | —                  |
| Category / functor / monad law              | `category_simp` | `category_law`     |
| "I have a witness"                           | `exact`         | `apply`            |
| "Eliminate universals and implications"     | `intros`        | `auto`             |
| Don't know — just let the engine try        | `auto`          | `smt`, `blast`     |

## See also

- **[Proof DSL](/docs/language/proof-dsl)** — theorem/lemma/axiom
  declarations, `calc`, structured proofs.
- **[verification/smt-routing](/docs/verification/smt-routing)** — how
  `smt` picks between a single adapter and a portfolio.
- **[verification/cubical-hott](/docs/verification/cubical-hott)** —
  the `cubical` tactic in depth.
- **[cookbook/calc-proofs](/docs/cookbook/calc-proofs)** — calc-chain
  examples.
