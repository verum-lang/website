---
sidebar_position: 6
title: Tactic DSL
description: "Verum documentation: Tactic DSL."
---

# Tactic DSL

> A tactic is a structured proof strategy that transforms or closes a
> proof goal. Verum's tactic DSL is built directly into the grammar
> via the `tactic` keyword, composes through an algebraic combinator
> layer, and ships a standard library of 56 tactics across eight
> topic-specific modules under `core.proof.tactics`.

The built-in tactics described in [Proofs](./proofs.md) form the
primitives of the DSL; user libraries and the standard library build
higher-level strategies on the exact same surface. This page covers
custom `tactic` declarations, proof-state types, combinator algebra,
meta-programming primitives, and the standard library layout.

:::note{title="Surface forms and trust boundary"}
Custom tactics are declared with the `tactic` keyword (`tactic
name(...) { ... }`), not as attributes. All tactics —
built-in, standard-library, and user-authored — live outside Verum's
trusted computing base: any proof term a tactic constructs is
rechecked by `verum_kernel`, and SMT-backed tactics remain subject to
the solver trust boundary (`replay_smt_cert` returns
`Err(KernelError.UnsupportedSmtCertificate)` rather than admitting
opaque solver traces as kernel derivations).
:::

---

## Quick start — custom tactics and verified theorems {#quick-start}

Declare reusable tactic combinators with the `tactic` keyword alongside
`@verify(formal)` theorems discharged by built-in tactics (`auto`,
`omega`, `cases`, `refl`, `apply`):

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Run `verum verify` to type-check the tactic declaration and discharge
the theorem through the solver and proof kernel:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Current tactic-expansion boundary"}
User-defined `tactic` declarations parse, type-check, and compile through
`compile_tactic` / `tactic_laws::normalize()`. Direct proof-search
dispatch of custom named tactics from `proof by custom_tactic()` is still
being wired into `verum verify`; use built-in tactics (`auto`, `omega`,
`cases`, `refl`, `apply`) to discharge obligations end to end today.
:::

---

### Runnable tactic example {#runnable-tactic-example}

Run a self-contained file whose theorem is closed by the built-in `auto` tactic alongside an executable `main`:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. The execution model

A tactic runs during the proof-search phase of `verum verify`, after
the type checker has elaborated the theorem's statement and before
proof-term validation.

```mermaid
flowchart LR
    A[Theorem statement<br/>elaborated AST] --> B[Tactic parser<br/>TacticExpr]
    B --> C[compile_tactic +<br/>tactic_laws::normalize]
    C --> D[TacticCombinator<br/>executor]
    D -->|subgoals| D
    D -->|proof term| E[Kernel validation]
    E --> F[Theorem checked]
```

Surface tactic expressions (`grammar/verum.ebnf` `tactic_expr`) parse
into `verum_ast::decl::TacticExpr` (distinct from the internal
`verum_smt::user_tactic::TacticExpr` representation), compile into
`TacticCombinator` trees via `compile_tactic`, and normalize through
`verum_smt::tactic_laws::normalize()` before execution.

At the Verum stdlib level (`core.math.tactics`), tactic execution is
modeled through `ProofState` and `TacticResult`:

| Variant | Semantics |
|---|---|
| `TacticResult.Success { remaining_goals }` | The tactic succeeded; an empty `remaining_goals` list closes the proof, while non-empty entries represent open subgoals. |
| `TacticResult.Failure { reason }` | The tactic could not close or advance the goal; `reason` carries the diagnostic text. |

---

## 2. Writing a tactic

### 2.1 Declaration grammar

Custom tactics are declared with the `tactic` keyword (`tactic_decl` in
`grammar/verum.ebnf`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // let bindings, if/else, match, fail(...), and tactic expressions
}
```

Parameters accept both tactic-DSL kinds (`Expr`, `Type`, `Tactic`,
`Hypothesis`, `Int`, `Prop`) and arbitrary concrete Verum types (such as
`Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`), with optional
default values.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Parameterized polymorphic tactics can constrain type parameters and
compose other named tactics:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

Inside a theorem's proof block, invoke custom tactics by name (with
optional type arguments and parentheses):

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 Proof state and goal types (`core.math.tactics`)

The standard library exposes the proof-state data model in
`core/math/tactics.vr`:

```verum
// Source: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

Helper functions in `core.math.tactics` manipulate `ProofState`
directly:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — build an
  initial proof state from top-level propositions.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — apply a state-transforming tactic function.
- `all_solved(state: ProofState) -> Bool` — return `true` when
  `state.goals` is empty.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — prepend a local hypothesis to the focused goal.
- `close_goal(state: ProofState) -> ProofState` — drop the focused goal
  after discharge.

### 2.3 Control flow inside tactic blocks

Tactic block bodies (`tactic_stmt` in `grammar/verum.ebnf`) support
local `let` bindings, `if`/`else` chains, `match` dispatch, and
explicit `fail(expr)` exits:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle is not a registered meta-function"}
`@llm_oracle` is not registered in `verum_ast::meta_fn::REGISTRY`. In ordinary
expression position, calling an unknown `@name(...)` is refused with
`error<E0410>: unknown meta-function`. Inside a `tactic` body, the body is
parsed without expression-position meta-function checking; read the block above
as the intended shape of an oracle tactic rather than an executable runtime
oracle.
:::

### 2.4 Composition and combinators

Tactics compose with the block and list combinators defined by
`grammar/verum.ebnf` (`tactic_expr`):

```verum
// Try alternatives in order; first success wins (block form uses `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// List form uses `,` inside brackets.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Sequential composition: apply first, then apply second to subgoals.
tactic split_and_close() {
    split; auto
}

// Try with explicit fallback.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Repeat until fixpoint (`repeat(n)` is reserved in grammar/verum.ebnf
// and not yet accepted by verum_fast_parser).
tactic simplify_loop() {
    repeat { simp }
}

// Apply to every remaining open goal, or focus the active goal (`focus(n)`
// is reserved in grammar/verum.ebnf and not yet accepted by verum_fast_parser).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Tactic combinators: the algebra

Internally, `compile_tactic` lowers surface tactic expressions into
`TacticCombinator` trees (`Single`, `AndThen`, `OrElse`, `Repeat`,
`TryFor`, `WithParams`, `IfThenElse`, `ParOr`).

Twelve semantic laws govern these combinators. The complete list lives
in [the tactic catalogue](/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
backed by `crates/verum_smt/src/tactic_laws.rs` — the single source of
truth read by the simplifier, the `verum tactic laws` CLI, and
`verum_verification::tactic_combinator`.

Two algebraic identities are especially important:

- The identity element for sequential composition (`;`) is **`skip`**
  (a zero-iteration repeat of `Simplify`: succeeds with no effect).
- The identity element for alternation (`|`) is **`fail`**
  (`Single(Custom("fail"))`: always fails).

Sequential composition `(; , skip)` and alternation `(| , fail)` each
form a monoid, enabling canonical normalization without changing proof
semantics.

---

## 4. Algebraic laws and normalization

`verum_smt::tactic_laws::normalize()` is a fixed-point simplifier
invoked on every `Ok` output of `compile_tactic`. By the time a
compiled tactic reaches the executor, right-association and identity
elimination have already run.

### 4.1 Core rewrite laws

| Law | Statement |
|---|---|
| L1 AndThen left identity | `skip ; t ≡ t` |
| L2 AndThen right identity | `t ; skip ≡ t` |
| L3 AndThen associativity | `(a ; b) ; c ≡ a ; (b ; c)` (right-associated canonical form) |
| L4 OrElse left identity | `fail \| t ≡ t` |
| L5 OrElse right identity | `t \| fail ≡ t` |
| L6 OrElse associativity | `(a \| b) \| c ≡ a \| (b \| c)` (right-associated canonical form) |
| L7 Repeat zero-unfold | `Repeat(t, 0) ≡ skip` |
| L8 Repeat one-unfold | `Repeat(t, 1) ≡ t` |
| L9 OrElse-idempotent (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Not** simplified: `t ; t ≡ t`. Solver trace side effects and
statistics counters may differ across repeated invocations, so
AndThen-idempotence is deliberately omitted. L9 applies only to leaf
`Single` tactics where short-circuiting guarantees the second branch
never executes if the first succeeds.

### 4.2 Why normalization matters

Meta-programming nodes such as `Quote` and `GoalIntro` compile to
`skip` steps at the combinator layer. Running `normalize()` inside
`compile_tactic` eliminates redundant `AndThen(skip, body)` wrappers
and produces deterministic canonical combinator trees so structurally
equivalent tactics compare equal across packages.

---

## 5. Meta-programming primitives

Four standard-library meta tactics live in `core/proof/tactics/meta.vr`
and map onto the `Quote`, `Unquote`, and `GoalIntro` variants of
`verum_smt::user_tactic::TacticExpr`:

### 5.1 `quote { ... }`

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` captures a tactic expression as a first-class value
without executing it. (There is no backtick shorthand in the lexer;
`quote { ... }` is the grammar form.) At compilation, `Quote(t)`
lowers to `skip()` — the inner tactic's effects do not fire until a
matching `unquote` executes it.

### 5.2 `unquote(handle)`

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` splices a quoted tactic into the current proof
context and executes it. The roundtrip invariant
`Unquote(Quote(t)) ≡ t` is enforced structurally by `compile_tactic`,
which strips redundant quote/unquote wrappers directly.

### 5.3 `goal_intro` and `hypotheses_intro`

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` snapshots the current proof goal into a local handle that
can be inspected or passed to helper tactics; `hypotheses_intro`
snapshots the local hypothesis list. Subsequent tactics that transform
the proof state do not retroactively mutate an earlier snapshot.

---

## 6. Framework-axiom-aware proofs and tactics {#6-framework-axiom-aware-tactics}

Place `@framework(id, "citation")` attributes on `axiom`, `theorem`,
`lemma`, or `corollary` declarations (`verum_fast_parser` currently drops
outer attributes on `tactic` items, and `verum audit --framework-axioms`
inspects `Theorem`, `Lemma`, `Corollary`, and `Axiom` declarations):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

The framework identifier in `@framework(id, "citation")` is an
unquoted identifier (not a string literal). To inspect every framework
citation across the project and trace which theorems depend on a given
axiom, run:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

See [Framework axioms](./framework-axioms.md) for the trust model and
citation rules.

---

## 7. Diagnostics and profiling

### 7.1 Tactic failure diagnostics

When a tactic fails to close a goal, the verifier reports the failing
tactic step along with the residual goal and in-scope hypotheses:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Profiling verification time

Use `--profile-obligation` to inspect per-obligation verification time
(including theorem proofs and contract checks) and `verum smt-stats`
for aggregate solver and per-theory statistics:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Modular tactic packaging

To share a family of domain-specific tactics across modules or cogs,
declare parameterized `tactic` items in a dedicated module and
re-export them with `public mount`:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

Downstream modules mount the entire family with
`mount my_cog.ring_tactics.*;`, just as `core.proof.tactics` re-exports
its eight submodules.

---

## 9. Testing tactics

Test proof-state helper functions with standard `@test` functions and
exercise custom `tactic` declarations on representative `theorem`
declarations:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Run unit tests with `verum test` (filtering with `--filter`) and verify
tactic-discharged theorems with `verum verify`:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Authoring guidelines

Keep custom tactics predictable and maintainable by following five
practical rules:

1. **Guard `repeat` loops.** Unbounded `repeat { smt }` can spin on
   undecidable goals; prefer terminating simplification steps or wrap
   fallible steps in `try { ... } else { ... }` (note that bounded
   `repeat(n)` is reserved in EBNF and not yet parsed).
2. **Avoid brittle hypothesis names.** Users rename local bindings;
   prefer tactics that search by proposition shape (`assumption`,
   `contradiction`, `rewrite`) rather than hard-coding local variable
   names.
3. **Keep tactics pure.** Tactics run during proof elaboration and
   search; do not rely on external I/O or hidden mutable state.
4. **Provide clear failure reasons.** When calling `fail(...)`, include
   the missing prerequisite or unsupported goal shape so callers can
   act on the diagnostic.
5. **Always cite framework axioms.** Every `@framework(id, "citation")`
   marker must carry a non-empty citation string; malformed markers
   fail `verum audit --framework-axioms`.

---

## 11. Stdlib tactic library layout

The standard tactic library (`core/proof/tactics/`) is organized across
**eight** topic-specific files declaring **56** tactics (all publicly
re-exported by `core/proof/tactics/mod.vr`):

| File | Tactics | Count |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Total: **56 declared tactics** across **8 files**.
`mount core.proof.tactics.*;` brings the entire library into scope;
topic-specific imports such as `mount core.proof.tactics.arithmetic.*;`
are idiomatic when only one family is needed.

Domain-specific algebraic, categorical, and HoTT tactics (`ring_law`,
`field_law`, `group_law`, `lattice_law`, `category_law`,
`category_simp`, `functor_law`, `cubical`, `descent_check`,
`topos_simp`, `homotopy`, `oracle`, `norm_num`, `decide`, `assumption`,
`contradiction`) additionally live in `core.math.tactics`.

---

## 12. Tactic-package registry

`verum_smt::tactic_registry::TacticPackageRegistry` binds tactic names
at the cog-dependency layer rather than as hardcoded compiler
intrinsics. It serves four consumer scopes:

1. **Stdlib (`Stdlib` scope)** — `core.proof.tactics.*`.
2. **User project (`Project` scope)** — local `tactic` declarations in
   the current project's `.vr` files.
3. **Imported cogs (`ImportedCog` scope)** — third-party tactic
   packages added to the project manifest (e.g. via
   `verum deps add <package>`).
4. **Verifier CLI** — name resolution for tactic references in proof
   scripts.

### 12.1 Shadowing

Lookup searches scopes in deterministic precedence order:

```text
Project > ImportedCog (registration order) > Stdlib
```

The first match wins. A project-local tactic shadows an imported cog or
stdlib tactic of the same name, and among imported cogs the
earlier-registered package wins deterministically.

### 12.2 Duplicate registration and scope conflicts

Registering the same `(package, name)` pair twice returns
`E701 duplicate_tactic_registration`. Registering a package under two
different scopes (for example, once as `Project` and once as `Stdlib`)
returns `E702 package_scope_conflict`.

---

## 13. See also

- [Proofs](./proofs.md) — built-in tactics and structured proof syntax.
- [Tooling → Tactic catalogue](../tooling/tactic-catalogue.md) — the 12
  algebraic combinator laws and `verum tactic` CLI subcommands.
- [Trusted kernel](./trusted-kernel.md) — the kernel rules that check
  native proof terms.
- [Framework axioms](./framework-axioms.md) — explicit trust citations
  audited across a corpus.
- [Reference → tactics](../reference/tactics.md) — syntactic reference
  for `proof by …` blocks.
