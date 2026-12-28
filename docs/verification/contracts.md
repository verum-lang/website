---
sidebar_position: 4
title: Contracts
description: "Verum documentation: Contracts."
---

# Contracts

Contracts attach preconditions, postconditions, and invariants to
functions and loops. They are the bridge between "I think this holds"
and "the compiler proved this holds."

:::note{title="verum check does not run the SMT obligation pass"}
`verum check` type-checks and, for anything it can't dispatch
statically, falls back to a runtime assertion — it does not invoke
the solver, so it cannot report a contract failure of any kind.
`verum verify` is the dedicated entry point that discharges
`requires`/`ensures`/refinement obligations through SMT and can fail
on them. If you're trying to see a contract violation and `verum
check` reports nothing, that's expected — reach for `verum verify`.
:::

## Choosing a contract form {#choosing-a-contract-form}

| Form | Attached to | Best used for |
|---|---|---|
| Refinement type (`Int { self != 0 }`) | Type definition or parameter | Invariants that travel with the value everywhere it is passed or stored |
| `requires` | Function signature | Preconditions relating multiple arguments (e.g. `lo <= hi`, `idx < xs.len()`) |
| `ensures` | Function signature | Postconditions on `result` and relationships to inputs |
| `old(expr)` | Inside `ensures` | Relating mutated post-state to pre-call state (e.g. `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | `while` / `for` loops & recursion | Inductive loop properties and well-founded termination measures |

## Quick start — pass vs counterexample {#quick-start}

Write a function with a precondition and postcondition, then run
`verum verify` so the SMT solver proves (or refutes) the obligation:

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

Running `verum verify` discharges the postcondition across all inputs
satisfying `hi >= 0`:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

If you break the `else if` branch (`if x < 0 { 0 } else { x }`), the
solver produces a concrete counterexample instead of a silent runtime
bug:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Runnable contract check {#runnable-contract-check}

Run a function guarded by `requires` and `ensures` clauses that the verifier checks before execution:

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## Clause syntax at a glance

Verum accepts contract clauses in two equivalent shapes.

**Bare form** — each clause keyword introduces one or more
comma-separated predicates (`requires_clause` / `ensures_clause` in
`grammar/verum.ebnf`). Repeating the keyword on its own line is the
convention used throughout the stdlib and the VCS conformance specs
under `vcs/specs/L1-core/proof/contracts/`:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

Comma-separated lists on a single `requires` or `ensures` clause
(e.g. `requires pre1, pre2` or `ensures post1, post2`) are parsed by
the same rule and conjoined identically.

**`where` form** — accepted for postconditions (`where ensures expr`):

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Note that `where requires` does not parse — always write preconditions
with the bare `requires` keyword on the signature.

## `requires` — preconditions

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Multiple preconditions can either repeat the `requires` keyword or
separate predicates with commas on one `requires` clause:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Semantically, `requires` clauses are assumed as hypotheses when
verifying the callee body and state the precondition expected of
callers.

:::note{title="Current caller-side enforcement boundary"}
`verum verify` assumes `requires` clauses when checking the callee
body, but caller-side discharge of `requires` clauses across arbitrary
call sites is not yet uniformly enforced. When immediate call-site
rejection is required, attach a refinement type directly to the
parameter (such as `b: Int { self != 0 }`) or guard the call explicitly.
:::

Preconditions compose naturally with refinement types. The above is
equivalent to:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Prefer the refinement form when the precondition concerns a single
parameter; prefer the `requires` clause when it spans several
parameters or references external state:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — postconditions

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Each `ensures` clause accepts one or more comma-separated boolean
expressions; repeating `ensures` conjoins all postconditions. `result`
refers to the return value.

## Loop `invariant` and `decreases`

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** holds at entry and after every iteration.
- **`decreases`** is a well-founded measure that strictly decreases
  each iteration — proves termination.

Without an explicit `decreases`, the compiler tries to infer one from
the loop shape (`while i < n` with `i += 1`). When inference fails,
you supply it.

## `throw` and the error frame

A function with `throws(E)` commits to a contract on its error cases:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## `forall` / `exists` in contracts

Bounded quantifiers are first class:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Unbounded quantifiers (`forall i: Int. ...`) are allowed but may
degrade proof performance; the solver will often need triggers.

## `old()` — referring to prior state

In postconditions of methods that mutate, `old(self.field)` refers to
the field's value at call-entry:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Contract inheritance

A protocol can declare contracts; implementations must satisfy them:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Every `implement Stack<T> for X` is required to satisfy the
contracts; the compiler emits one obligation per method per
implementation.

## Contracts as documentation

Contracts that pass verification double as documentation. The docgen
tool (`verum doc`) extracts them into the generated reference:

```verum
/// Transfers `amount` from `from` to `to`, assuming both accounts
/// are distinct and `from` has sufficient balance.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Separation logic (selected cases)

Separation assertions express exact ownership of heap cells and disjoint
composition. The explicit SMT API is
`verum_smt::separation_logic::SepLogicEncoder`. It checks implications
between assertions; it does not by itself prove a function body's memory
accesses or provide a replayable kernel certificate. Source calls retain
their declared meanings; a function name does not select spatial semantics.

The supported core covers empty heaps, singleton ownership, separating
conjunction and scoped scalar logic. General array partitions and recursive
layouts are not established by this encoder. See [Separation logic](./separation-logic.md)
for the exact semantics, unsupported cases and source-integration boundary.

## See also

- **[Gradual verification](/docs/verification/gradual-verification)** —
  when each contract is checked.
- **[Refinement reflection](/docs/verification/refinement-reflection)**
  — extending the contract vocabulary with reflected predicates.
- **[Proofs](/docs/verification/proofs)** — when contracts need a
  manual discharge.
