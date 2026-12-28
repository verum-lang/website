---
sidebar_position: 3
title: A verified data structure
description: Implement a sorted list — and prove the sort invariant with SMT.
---

# A verified data structure

**Time: 60 minutes. Prerequisites: [Refinement types](/docs/language/refinement-types),
[Gradual verification](/docs/verification/gradual-verification).**

We'll build `SortedList<T>` — a list that the type system guarantees
is sorted. The compiler proves every mutation preserves the invariant.

## Quick Start {#quick-start}

Run the core sorted-insertion invariant directly in `fn main()` before adding
formal SMT proofs:

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## Project setup {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Create `src/sorted_list.vr` as shown below, then run `verum verify` to discharge the `@verify(formal)` obligations (Note: `List<T>` also provides a built-in `is_sorted(&self)` method for runtime checks; here we define a pure free predicate so the SMT solver can reflect it directly).

## 1. The type

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// A refinement-typed sorted list: every operation preserves
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// The named predicate — reflectable into SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

At this point `SortedList<T>` is a refinement of `List<T>` — the
compiler requires every value of this type to satisfy `is_sorted`.

## 2. Construction

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Vacuously true: empty list has no adjacent pairs.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

The compiler checks both `ensures` clauses. Vacuous quantifiers
discharge immediately.

## 3. Insertion

The hard case. We need to prove that inserting at the correct
position preserves sortedness.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point returns the first index i s.t. out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**What the solver needs to prove**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

The SMT backend gets this from:

1. `pos` satisfies `∀ j < pos. xs[j] < x` and `∀ j ≥ pos. xs[j] ≥ x`
   (the reflected definition of `partition_point`).
2. The original `xs` is sorted (from the input type).
3. Case-split on `i`: the only interesting case is when `i = pos - 1`
   or `i = pos`, where the new element is adjacent.

## 4. Removal

```verum
@verify(formal)
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

The precondition `0 <= index < xs.len()` makes the indexing safe;
the solver proves that deleting one element preserves sortedness
(any remaining adjacent pair was already a pair in the input).

## 5. Merge

```verum
@verify(formal)
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

The invariants are the real work. Each loop carries the inductive
facts needed to preserve both `is_sorted(&out)` and `out.len() == i + j`:
1. Loop indices stay in bounds (`0 <= i <= a.len()`, `0 <= j <= b.len()`),
   and once the main loop exits at least one input is exhausted (`i == a.len() || j == b.len()`).
2. The output's length equals the sum of consumed indices (`out.len() == i + j`).
3. The output is sorted so far.
4. Every element in the output is ≤ every not-yet-consumed element
   from `a` (and from `b` while `b` may still have remaining elements).

Both tail loops must preserve the length and upper-bound invariants too —
without them, the solver cannot discharge `result.len() == a.len() + b.len()`
or prove that each appended tail element stays ≥ the previous maximum of `out`.

## 6. Tests

`verum test` discovers top-level `@test` and `@property` functions in `.vr`
files under `tests/`. Create `tests/sorted_list_test.vr`:

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

@test
fn insert_preserves_sort() {
    let xs: SortedList<Int> = empty();
    let xs = insert(xs, 3);
    let xs = insert(xs, 1);
    let xs = insert(xs, 2);
    assert(is_sorted(&xs));
    assert_eq(xs, [1, 2, 3]);
}

@test
fn merge_produces_sorted() {
    let a: SortedList<Int> = [1, 3, 5];
    let b: SortedList<Int> = [2, 4, 6];
    let c = merge(a, b);
    assert_eq(c, [1, 2, 3, 4, 5, 6]);
}

@property
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

Notice that `insert_preserves_sort_forall` generates a plain `List<Int>`
and sorts it before calling `insert`. The `@property` runner derives
bounded generators automatically for numeric `Int` refinements (such as
`Int{ it >= 0 && it <= 100 }`), while structural collection predicates
like `is_sorted(self)` fall back to unconstrained generation if placed
directly on the parameter — constructing a valid `SortedList<Int>` from
a generated `List<Int>` ensures every sampled case satisfies the
precondition and shrinks cleanly.

## 7. Run

Run formal verification with `verum verify`, and execute the unit and
property tests with `verum test`:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

By default, `@property` runs 256 generated cases (configurable via
`[test].proptest_cases` in `verum.toml` or `@property(runs = ...)`).

## Troubleshooting

If `merge` takes > 5 s to verify, try:

- Escalate to `@verify(thorough)` on merge specifically — this races
  the available solver adapters and tactic-based proof search; specialised
  adapter quantifier reasoning is often faster on nested foralls.
- Split invariants 4 and 5 into separate helper predicates that
  name the adjacency property.
- Let the proof cache persist across runs (on by default) and the
  first slow build won't recur.

## What you learned

- `SortedList<T>` as a refinement of `List<T>`.
- Reflected predicates — the pure functions that become SMT
  definitions.
- `where ensures` postconditions.
- Loop invariants: **every** inductive step must be spelled out.
- `decreases` for termination.
- The SMT solver proves the invariants; you write them.

## Next

- **[Proofs](/docs/verification/proofs)** — when SMT isn't enough,
  write a proof term.
- **[SMT routing](/docs/verification/smt-routing)** — how solver adapters
  decide what to dispatch.
- **[Refinement patterns](/docs/cookbook/refinements)** — the common
  idioms.
