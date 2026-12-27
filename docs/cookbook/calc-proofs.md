---
title: Writing a small proof with calc
description: Equational proofs that read like algebra — step by step.
---

# `calc` proofs

A `calc` block proves an equality or ordering relation by showing a chain of
steps, each justified by a tactic or lemma. It reads like algebra homework.

## Quick Start {#quick-start}

Prove the binomial expansion step by step in a `calc` theorem block and check
the identity on concrete integers in `fn main()`:

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a * a + 2 * a * b + b * b {
    calc {
        (a + b) * (a + b)
      == { by distributivity } (a + b) * a + (a + b) * b
      == { by distributivity } a * a + b * a + a * b + b * b
      == { by commutativity }  a * a + a * b + a * b + b * b
      == { by arithmetic }     a * a + 2 * a * b + b * b
    }
}

fn main() {
    let a = 3;
    let b = 5;
    assert_eq((a + b) * (a + b), a * a + 2 * a * b + b * b);
    print(f"calc ok: {(a + b) * (a + b)}");
}
```

### The simplest chain

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a*a + 2*a*b + b*b {
    calc {
        (a + b) * (a + b)
      == { by distributivity }   (a + b) * a + (a + b) * b
      == { by distributivity }   a*a + b*a + a*b + b*b
      == { by commutativity }    a*a + a*b + a*b + b*b
      == { by arithmetic }       a*a + 2*a*b + b*b
    }
}
```

Each `==` is a step. The `{ by ... }` block justifies the rewrite (you can also
write the postfix form `== target by justification`).

### Mixed relations

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

A chain can mix `==`, `<=`, `<`, `>=`, `>` (monotonic in one direction). The
final relation established by the chain is the **loosest** relation used.

### With a named lemma

```verum
pure fn rev<T>(xs: List<T>) -> List<T> {
    match xs {
        [] => [],
        [head, ..tail] => rev(tail).concat([head]),
    }
}

lemma rev_involutive<T>(xs: List<T>): rev(rev(xs)) == xs {
    proof by induction xs {
        case [] => qed
        case [head, ..tail] => {
            calc {
                rev(rev([head, ..tail]))
              == { by unfold rev }           rev(rev(tail).concat([head]))
              == { by reverse_append_lemma } [head].concat(rev(rev(tail)))
              == { by IH }                   [head].concat(tail)
              == { by unfold concat }        [head, ..tail]
            };
            qed
        }
    }
}
```

`by IH` (or `by induction_hypothesis`) references the inductive hypothesis
inside an `induction` proof.

### Sum-of-first-n proof

```verum
pure fn sum_to(n: Int { self >= 0 }) -> Int {
    if n == 0 { 0 } else { sum_to(n - 1) + n }
}

lemma sum_first_n(n: Int { self >= 0 }): sum_to(n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum_to(0)
              == { by unfold sum_to } 0
              == { by arithmetic }    0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum_to(k + 1)
              == { by unfold sum_to } sum_to(k) + (k + 1)
              == { by IH }            k * (k + 1) / 2 + (k + 1)
              == { by ring }          (k + 1) * (k + 2) / 2
              == { by arithmetic }    (k + 1) * ((k + 1) + 1) / 2
            }
        }
    }
}
```

### Named tactics

Common `by` justifications in `calc` steps:

| Tactic | Use |
|---|---|
| `by auto` | run the full automated verification ladder (trivial, structural, and formal discharge) |
| `by omega` | linear integer arithmetic |
| `by ring` | ring-axiom rewriting |
| `by field` | field-axiom rewriting |
| `by simp [rules]` | simplification rewriting with optional lemma list |
| `by arithmetic` | integer arithmetic discharge via the automated prover |
| `by unfold NAME` | unfold definition of `NAME` (or bare `by definition` / `by def` without an argument) |
| `by distributivity`, `by commutativity`, `by associativity` | algebraic laws |
| `by precondition`, `by assumption` | close a step from in-scope preconditions or hypotheses |
| `by IH` | inductive hypothesis (inside `induction`; alias: `by induction_hypothesis`) |
| `by <lemma_name>` | reference a previously proven lemma (shorthand for `by apply <lemma_name>`) |

### Why `calc`?

Compared to a single `by auto`:

- **Readable**: each step documents *why* — useful in code review.
- **Robust**: if one step fails, you know exactly which step failed.
- **Compositional**: named lemmas become reusable building blocks.
- **Fast**: the formal verification engine discharges each step separately;
  small local steps verify faster than one monolithic goal.

### When `calc` isn't enough

- Proof requires case-splitting → use `proof by cases x { case ... => ... }`.
- Requires induction → wrap in `proof by induction x { case ... => calc { ... } }`.
- Requires intermediate facts → introduce them with `have h: P by ...;` before
  the `calc` block.
- Requires path equality or higher-order reasoning → combine `by cubical`,
  structured proof steps, or explicit proof terms (`proof = ...`).

### See also

- **[Verification → proofs](/docs/verification/proofs)** — full tactic
  DSL.
- **[Verified data structure tutorial](/docs/tutorials/verified-data-structure)**
  — loop invariants and formal verification in practice.
