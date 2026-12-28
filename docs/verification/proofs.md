---
sidebar_position: 5
title: Proofs
description: "Verum documentation: Proofs."
---

# Proofs

When SMT cannot discharge an obligation — because the theory is
undecidable, the quantifier structure is hard, or the invariant
requires induction — you write a **proof term**.

Verum's proof DSL is inspired by Coq's tactics and Lean's term-mode
proofs, but integrated directly into the language.

## Quick Start {#quick-start}

Declare and discharge a `theorem` with `proof by auto` in the same file as a
runnable `fn main()`:

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## Theorem, lemma, axiom

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — a named proof used in further verification.
- **`lemma`** — a local helper (same as `theorem`, lower visibility).
- **`axiom`** — an unchecked assertion. Used sparingly.
- **`corollary`** — syntactic sugar for "follows from X".

## Choosing a tactic {#choosing-a-tactic}

| Goal shape | Recommended tactic | Example use |
|---|---|---|
| Linear integer arithmetic / inequalities | `omega` | `a <= b => 2 * a <= 2 * b`, array bounds |
| Ring / polynomial equalities | `ring` | `a * (b + c) == a * b + a * c` |
| Algebraic & definitional simplification | `simp` / `unfold` | Expanding pure helper definitions |
| Structural recursion on lists, trees, naturals | `induction x { ... }` | `reverse_reverse`, length preservation |
| Step-by-step equational reasoning | `calc { a == { by ... } b }` | Readable multi-step algebraic derivations |
| General first-order / mixed theories | `auto` / `smt` | Combining inequalities, arrays, and lemmas |
| Refuting an impossible branch | `contradiction` | Discharging unreachable `match` arms |

## Tactics

The grammar's `tactic_name` production lists these names:

### Decision procedures

| Tactic | Role |
|--------|------|
| `auto`    | try SMT + common decision procedures |
| `smt`     | dispatch directly to the capability router |
| `simp`    | simplification rewriting |
| `ring`    | ring-axiom rewriting (for arithmetic) |
| `field`   | field-axiom rewriting |
| `omega`   | linear integer / rational arithmetic |
| `blast`   | aggressive congruence closure + rewriting |
| `trivial` | discharge by reflexivity / immediate |

### Proof structure

| Tactic | Role |
|--------|------|
| `assumption`    | close the goal from an in-scope hypothesis |
| `contradiction` | derive false from the hypothesis set |
| `induction x`   | structural induction on `x` |
| `cases x`       | case-split on `x` |
| `rewrite lemma` / `rewrite < lemma` | rewrite using a lemma (optional `<` reverses direction; optional `at h` targets a hypothesis; `rw` is a shorthand) |
| `unfold name`   | unfold a definition |
| `apply lemma`   | apply a named lemma |
| `exact term`    | close with the given term |
| `intro` / `intros` | introduce hypotheses |

### Cubical / HoTT specific

| Tactic | Role |
|--------|------|
| `cubical`         | route to the cubical normaliser |
| `category_simp`   | category-theoretic rewrites |
| `category_law`    | apply categorical laws automatically on the goal (`category_law<C>()`, no law-name argument) |
| `descent_check`   | verify a descent-style property |

### Combinators

```
try { T } [else { T' }]      // try T, fall back to T' on failure
repeat { T }                 // apply T until fixpoint (bounded repeat(n) is reserved in EBNF)
first { T1; T2; ... }        // try alternatives in order, stop at first success
all_goals { T }              // apply T to every remaining goal
focus { T }                  // apply T to the focused goal (focus(n) is reserved in EBNF)
```

### Structured-proof keywords

```
have   h : T by ...          // introduce a local assumption with proof
show   goal                  // assert what we're proving
suffices T by ...            // reduce to showing T
obtain (a, b) from ex        // destructure an existential
qed                          // close the current goal (terminal)
```

User tactics extend this set via the `tactic` declaration keyword
(see **Tactic extensibility** below).

## `calc` — equational reasoning

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## Machine checking

Every proof term — whether written by hand, produced by a tactic,
or generated from an SMT certificate — reaches **`verum_kernel`**,
the LCF-style trusted checker. The kernel re-checks the proof term
against its declared type using a typing rule per `CoreTerm`
constructor — Var / Universe / Pi / Lam / App / Sigma / Pair /
Fst / Snd / PathTy / Refl / PathOver / HComp / Transport / Glue /
Refine / Quotient / QuotIntro / QuotElim / Inductive / Elim /
Axiom plus the Diakrisis ε/α + modal + cohesive (∫ ⊣ ♭ ⊣ ♯)
operators. The full rule taxonomy enumerates 38 named kernel
rules (`KernelRule` in `proof_tree.rs::full_list()`); see
[trusted kernel](/docs/architecture/trusted-kernel) for the
complete list and exact enforcement boundaries (named `HComp` and `Glue`
currently return `UnsupportedCubical`, and `replay_smt_cert` validates the
certificate envelope and obligation hash before returning
`Err(KernelError.UnsupportedSmtCertificate)` — SMT certificates are not
trusted or replayed in the kernel). Portable closed proof replay (`verum-native/1`
and opt-in `verum-native-funext/1`) runs through `verum_proof`'s dual
substitution + NbE checkers, and exact top-level theorems (including meta-only
rank-2 dependent law hypotheses `fn<i: meta X>() -> E(...)` instantiated via
`law(j)`) elaborate through `verum_source_proof`.

This is why tactics are *outside* Verum's trusted computing base —
a buggy tactic either fails to build a proof term or builds an
ill-typed one that the kernel rejects; it cannot sneak a false
theorem past the gate.

`@verify(certified)` additionally runs cross-validation through an
orthogonal verification technique (via `solve_cross_validate` in
`verum_smt::portfolio_executor`) and kernel formation checks. Closed
native proof certificates use the `.vproof` / `verum-native/1` format
rechecked via `verum check-proof`. Note that `verum export` supports
`typed-ir` and `owl2-fs` and refuses external proof-assistant formats
(Lean, Coq, Agda, Dedukti, Metamath) with exit code `106` before writing
any files — see [Proof export](./proof-export.md). See
**[Architecture → trusted kernel](/docs/architecture/trusted-kernel)**
for the full rule set and
**[Framework axioms](/docs/verification/framework-axioms)** for how
postulated results are audited across a corpus.

## Proof-carrying bytecode

Verum's VBC format optionally embeds proof certificates alongside the
bytecode (via `verum_smt::proof_carrying_code`). A consumer of the
module can:

- verify the proofs independently (without re-running the compiler);
- trust the certificate and skip verification;
- reject the module if the certificate is invalid.

This enables distribution of verified libraries whose consumers can
audit proofs offline.

## Building a proof bottom-up

1. Start with `by auto` and see how far SMT gets.
2. If it fails, examine the counter-example.
3. Introduce lemmas (`have h: T by ...`) that decompose the problem.
4. Induct where needed.
5. Reach `qed`.

Typical experienced-user workflow: 60% of obligations are `by auto`,
30% are `by induction X; auto`, 10% need real work.

## Common patterns

### Structural induction on lists

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### Case analysis on sum types

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### Contradiction

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... derive absurdity from how len() is defined
        qed
    }
}
```

## Tactic extensibility

Users can define reusable custom tactics with the `tactic` declaration
keyword (`grammar/verum.ebnf` `tactic_decl`). Note that direct
proof-search dispatch of custom named tactics from `proof by custom_tactic()`
is not yet wired into `verum verify` (see
[Tactic DSL](./tactic-dsl.md)):

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

See **[Tactic DSL](./tactic-dsl.md)** for parameterized tactics,
combinator algebra, meta-programming primitives, and the standard
tactic library (`core.proof.tactics`).

## See also

- **[Gradual verification](/docs/verification/gradual-verification)**
  — when to reach for proofs; the two-layer strategy dispatch.
- **[Cubical & HoTT](/docs/verification/cubical-hott)** — proof
  techniques for path types.
- **[Framework axioms](/docs/verification/framework-axioms)** —
  postulating external results (Lurie HTT, Connes, Petz, …) with
  explicit citations, consumed by `apply` inside proof bodies.
- **[Architecture → SMT integration](/docs/architecture/smt-integration)**
  — how tactics invoke the solver.
- **[Architecture → trusted kernel](/docs/architecture/trusted-kernel)**
  — the LCF check loop that re-verifies every proof term tactics
  emit; every one of the 22 grammar-tactics is outside the TCB
  because the kernel's check is the sole gate.
