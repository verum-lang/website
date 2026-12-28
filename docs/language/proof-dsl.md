---
sidebar_position: 27
title: Proof DSL
description: Theorems, lemmas, tactics, and calculational proofs in Verum.
---

# The Proof DSL

Verum's proof DSL is the language-level surface for formal verification
beyond refinement types and `ensures` clauses. It lets you state and
prove theorems directly in source, write custom tactics, and extract
machine-checkable certificates.

This page documents the syntax and semantics of `theorem`, `lemma`,
`axiom`, `corollary`, `tactic`, `calc`, and structured proofs
(`have`/`show`). For the tactic catalogue, see
**[reference/tactics](/docs/reference/tactics)**. For how the engine
chooses a backend, see
**[verification/smt-routing](/docs/verification/smt-routing)**.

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

## Quick Start {#quick-start}

State a `theorem` and a `lemma` discharged automatically with `proof by auto`,
alongside a runnable `fn main()` checking the identities on concrete integers:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## Five declaration forms

### `theorem` — the canonical form

A theorem is a named proposition with a proof.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- The parameter list gives the universally quantified variables.
- `requires` / `ensures` state the pre- and post-conditions.
- If `: P` follows one or more `ensures` clauses, the proof must establish every postcondition and `P` under the same assumptions.
- The `proof` body is the proof term — a tactic expression, an explicit
  term, or a structured block.

### `lemma` — auxiliary results

Syntactically identical to `theorem`; intended for helpers used only
inside other proofs. Lemmas participate in tactic search
(`auto`, `blast`, `smt`) when their name is in scope.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — unproven assumptions

An `axiom` states a proposition without proof. The compiler accepts it;
the **certified** verification strategy refuses to terminate on a proof
that transitively depends on axioms (so axiom use is visible and
audited).

The body of an axiom is its asserted proposition — universally
quantified over the parameters. `ensures` is the canonical way to
write it:

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  AND  0 + a == a  AND  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

Semantics:

| Clauses present                 | Asserted proposition                 |
|---------------------------------|--------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                        |
| `requires R` + `ensures E`      | `R → E`                              |
| `requires R₁, …, Rₖ` (legacy)   | `R₁ ∧ … ∧ Rₖ` (treated as ensures)   |
| Neither                         | `true`                               |

Use sparingly — each axiom is a leak in the trust model.

#### Protocol-level axioms

Axioms can live inside a protocol body. They become part of the
protocol's **theory** — every `implement` block for that protocol
carries a proof obligation for each axiom, enforcing the
model-theoretic reading of protocol:

> An `implement P for T` block **is** a model of theory `P` iff
> every axiom of `P` holds on `T`'s concrete operations.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

During verification, every `implement P for T` block instantiates each axiom of
`P` against `T`'s concrete operations and checks them fail-closed:

- Explicit `proof <name> by <tactic>;` clauses inside the `implement` block
  must match a declared axiom of `P` (unknown names are rejected) and close
  every subgoal without disallowed `admit`/`sorry`.
- Protocol axioms without an explicit `proof` clause are discharged
  automatically by the verification backend (`auto`), refuting law-violating
  implementations with a counterexample rather than accepting them silently.

### `corollary` — consequences

A corollary states a consequence as an explicit proposition or postcondition.
Its proof uses the same checked mechanisms as a theorem or lemma; the name
alone introduces no assumptions or dependency on another declaration.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — custom proof strategies

A user-defined tactic composes existing tactics into new ones:

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

Named tactics can then appear in `by` positions anywhere:

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

Tactics are **generic**, **typed**, and **structured**. A single
tactic declaration can:

- open type variables — `tactic category_law<C>() { … }`,
  invoked with `category_law<F.Source>()`;
- take typed parameters with defaults — `oracle(goal: Prop, confidence: Float = 0.9)`;
- use `let`, `match`, `if`/`else`, and `fail` inside the body for
  monadic composition and pattern-directed proof search.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle is not a registered compiler meta-function"}

Every `@name(...)` in expression position is checked against the single
`verum_ast::meta_fn::REGISTRY` authority before type inference. Because
`@llm_oracle` is neither a registered compiler meta-function nor a `meta`
declaration in scope, calling it in checked code is refused outright with

    error<E0410>: unknown meta-function `@llm_oracle`

rather than typed as `Unit` or lowered to `nil` (calls to an unexpanded
local `meta` declaration are similarly refused with `error<E0441>`).
Inside a `tactic` body, type checking does not enter the body (as noted
above), so only the parser's `E0410` warning applies there. In
`core/math/tactics.vr`, `tactic oracle` carries `@verify(formal)` (not a
`@cfg` feature gate) as a template tactic. Read the block above as the
intended shape of an oracle tactic rather than runnable code.
:::

See **[reference/tactics — User-defined tactics](/docs/reference/tactics#user-defined-tactics)**
for the full grammar, parameter-kind table, and combinator reference.

## Three proof-body shapes

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic`

The compact form. The tactic expression can be a single tactic, a
sequence (`t1; t2`), or any combinator.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

A structured `proof by induction`, `proof by cases` or
`proof by contradiction` method owns its branch proofs. Following such a
method with more tactics is rejected: no trailing tactic may be discarded.
Put branch evidence inside the method. Named elimination tactics without a
case block, such as `induction path; exact(base)`, remain ordinary tactic
sequences; support depends on the selected proof backend.

Proof syntax is checked without discarding supplied evidence. Strong and
well-founded induction keep their distinct method identities; well-founded
induction requires its `ordered_by` relation. The legacy tactic backend refuses
both methods without checked eliminator and well-foundedness evidence;
it does not substitute ordinary induction. Unknown method names are rejected.
Nested method or term bodies used as individual structured proof steps,
`using` modifiers and unsupported tactic configuration blocks are also rejected.
Use ordinary typed theorem parameters for named hypotheses and state a
corollary's conclusion explicitly; `verum_fast_parser` rejects legacy `given`
and `from` clauses (which remain only in older `grammar/verum.ebnf` productions)
and accepts `proof by cases on <expr> { case ... }`.

Type annotations on structured proof `let` bindings are retained in the syntax
tree. Retention is separate from verification: the legacy tactic backend
refuses local definitions, existential witness extraction and pattern-binding
operations because it does not check their scope, typing and definedness.
It must not turn a computed value into an assumed proposition or introduce an
equation about an existing free name.
The [source proof profiles](../tooling/proof-repl.md) specify the forms that
produce checked certificates.

### `proof = term`

A proof term — an explicit expression of the proposition's type. Used
when you already have a constructive witness.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

Proof terms interoperate with dependent types — the body is an ordinary
expression at the type level.

### Structured proofs — `proof { ... }`

Human-readable, step-by-step proofs that name intermediate facts.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` checks an intermediate proposition before adding it
  to the context. An omitted justification does not grant an induction hypothesis.
- `show prop by ...` checks a stated proposition; the enclosing proof must also
  close its own conclusion.
- A bare tactic is checked against the actual active goal. Failure is an error,
  even when another tactic could prove the theorem.
- `obtain` is parsed, and the legacy backend refuses it because scoped witness
  introduction is unchecked.

### Case coverage and induction obligations

Guarded cases first prove that their guards cover the original context, then
check the original conclusion under every guard. Pattern and `where` guards
are conjoined. Overlapping guards are allowed; missing coverage is not.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

For the legacy tactic backend, integer induction uses three obligations:
zero, a nonnegative successor step and a nonpositive predecessor step.
For a theorem `H(n) → P(n)`, the step hypothesis is `H(n) → P(n)`;
the precondition is checked at the step's actual target. This covers the
entire mathematical integer domain, including negative values. It does not
establish fixed-width machine arithmetic correspondence.

Generated induction obligations accept wildcard branches in order. Named
constructor patterns require typed correspondence evidence and are refused
by this backend. See [the tactic reference](/docs/reference/tactics#induction-target)
for a complete example. The legacy backend reports tactic/SMT discharge,
not a replayed native kernel certificate. The source proof profiles retain
their separate supported fragments and independent replay requirements.

## Calculational proofs — `calc`

Chain of relations, each justified, useful for algebraic manipulation:

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

The relation can be any of `==`, `!=`, `<`, `<=`, `>`, `>=`. Each
step's justification feeds the named tactic or lemma.

## Tactic combinators

The tactic grammar supports five combinators that let you build larger
strategies:

| Combinator                           | Meaning                                                   |
|--------------------------------------|-----------------------------------------------------------|
| `t1 ; t2`                            | Apply `t1`, then `t2` on the remaining goal(s).           |
| `try { t } else { t2 }`              | Run `t`; on failure fall back to `t2`.                    |
| `try { t }`                          | Run `t`; on failure do nothing.                           |
| `repeat { t }`                       | Apply `t` until it fails, or `repeat(n) { t }` for bounded. |
| `first { t1 ; t2 ; t3 }`             | Apply the first `t*` that succeeds.                       |
| `all_goals { t }`                    | Apply `t` to every open goal.                             |
| `focus(i) { t }`                     | Apply `t` to only the *i*-th open goal.                   |

Example:

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## Built-in tactic catalogue

A concise summary — see [reference/tactics](/docs/reference/tactics)
for signatures and counterexamples.

| Group         | Tactics                                                                 |
|---------------|-------------------------------------------------------------------------|
| Trivial       | `trivial`, `assumption`, `contradiction`                                |
| Introduction  | `intro`, `intros`, `exact`, `apply`                                     |
| Simplification | `simp`, `unfold`, `rewrite`                                            |
| Arithmetic    | `omega` (Presburger), `ring` (commutative rings), `field`               |
| Structural    | `induction`, `cases`, `blast`                                           |
| Automation    | `auto`, `smt`                                                           |
| Cubical       | `cubical`                                                               |
| Category      | `category_simp`, `category_law`, `descent_check`                        |

`auto` is the workhorse — it composes `simp`, `assumption`, and a
bounded search over hypotheses and lemmas in scope.

`smt` dispatches to the SMT engine with whichever backend wins
the **capability router** — see
[verification/smt-routing](/docs/verification/smt-routing).

## Interaction with `@verify`

A function with `@verify(formal)` and an `ensures` clause is
equivalent to generating an anonymous theorem at the function's
boundary:

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

is, to the verifier, the same as:

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

When `@verify(formal)` fails, you can drop into the explicit `theorem`
form, write a structured proof, and diagnose why `auto` could not
close the goal.

### `@verify` placement on theorems

In addition to the decl-attribute placement before `theorem`, an
attribute may also sit **between the parameter list and the contract
clauses** — this is the spelling the HoTT / ∞-topos stdlib uses:

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

This example comes from inside the Day convolution module. Its contract
checks that exchanging the presheaves preserves the stored base-category handle.

The parser attaches mid-declaration `@attr(args)` attributes to the
declaration's attribute list alongside leading attributes, so verification
admission honors the requested regime identically in both placements
(`formal | certified | runtime`).

## Quantifiers

Quantifier expressions can appear anywhere an expression is expected —
in specifications, refinements, and tactic arguments.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

These are solver-discharged statements. An existential premise supplies only
its stated constraints: existence of a nonnegative witness does not imply
existence of a witness below an arbitrary upper bound. Typed or guarded
quantifiers also cannot be erased when a backend instantiates a lemma.

See [Quantifiers](/docs/language/quantifiers) for the full grammar.

## Trust boundaries and certificates

A verification annotation requests a mode; it is not evidence that a proof
has been checked. Solver discharge, native proof checking, foreign translation,
and correspondence with executable code have different trust boundaries.

The [native source profiles](/docs/tooling/native-proof-replay) check supported
source judgments using both native checker algorithms. The logical profile
preserves dependent types and identity proofs; the finite-function profile
connects supported function bodies, helper calls and contracts. Each profile
has explicit admission limits. Unsupported syntax and exhausted resources do
not count as proved statements. Independent Lean replay provides a separate
check of supported certificates, not a proof of the whole Rust compiler.

The project exporter refuses foreign proof targets because it does not
preserve complete typed source statements. There is no supported
`verum check --export-proofs` certificate shortcut. The retained renderer
components preserve supported explicit arguments and refuse proof bodies whose
propositions, bindings or generic instantiations they cannot translate. A
fallback or unfinished scaffold is not a certificate. See
[Proof Export](/docs/verification/proof-export) for artifact meanings and the
conditions required for foreign proof targets.

## See also

- **[reference/tactics](/docs/reference/tactics)** — tactic catalogue.
- **[verification/gradual-verification](/docs/verification/gradual-verification)** — the full ladder.
- **[verification/smt-routing](/docs/verification/smt-routing)** — how solver adapters are picked.
- **[verification/proofs](/docs/verification/proofs)** — a worked tutorial.
- **[verification/cubical-hott](/docs/verification/cubical-hott)** — cubical
  tactics and path types.
- **[language/quantifiers](/docs/language/quantifiers)** — `forall`, `exists`.
