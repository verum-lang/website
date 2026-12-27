---
sidebar_position: 24
title: Iterators
description: The Iterator protocol, lazy adapters, terminators, and the reference rules that decide how many stars a closure parameter needs.
---

# Iterators

An iterator is any type that answers `next`:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Everything else on this page — adapters, terminators, `for` loops, comprehensions — is built on that one method. A type that implements it gets the whole surface for free through the protocol's default methods.

## Quick Start {#quick-start}

Drive a stateful `Maybe`-yielding stepper with `while let` alongside a borrowed
`for` loop over `&List<Int>`:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## Getting one

`iter()` on a collection produces an iterator that **borrows**:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // yields &Int — xs is untouched
```

This matters more than it first appears, and the section on
[references](#references-and-how-many-stars) below is the one to read if a
closure ever refuses to typecheck.

## Lazy adapters vs eager methods

Verum gives you both, and the difference is visible in the type:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nothing computed yet
let b = xs.map(|x| x + 1);          // List<Int>   — computed, allocated
```

`xs.iter().map(f)` builds a small record holding the source iterator and
the closure. No element has been touched. `xs.map(f)` walks the list now
and hands back a new one.

Reach for the lazy form when you are going to chain — it fuses the whole
chain into a single pass and allocates nothing in between:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // one pass, no intermediate List
```

Reach for the eager form when you want the container itself and there is
no chain to fuse. `xs.map(f)` says that plainly and skips the adapter.

A chain does nothing until a **terminator** asks for a value. `count`,
`sum`, `fold`, `collect`, `any`, `for` — those drive it. Without one, the
chain is just a value sitting in a variable.

## References, and how many stars

`iter()` yields `&T`, so `Self.Item` is `&Int` for a `List<Int>`. Two
rules follow, and together they explain every `*` you will write:

**Arithmetic sees through a reference.** A closure taking `Self.Item`
gets `&Int`, and arithmetic reads the value:

```verum
xs.iter().map(|x| x + 1)      // x is &Int; x + 1 is 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Predicates take a reference to the item**, one level deeper. `filter`,
`any`, `all`, `find`, and `position` are declared
`fn(&Self.Item) -> Bool`. When called directly on `xs.iter()`, `Self.Item`
is `&Int`, so their parameter is `&&Int` and a comparison needs both stars
(whereas after `.map(|x| x + 1)`, `Self.Item` is owned `Int`, so `.filter(|x| *x > 12)`
needs only one star):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | not `*n`, not `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

The rule to carry: **transform closures take the item, predicate closures
take a reference to it.** If a comparison complains, add a star; if it
still complains, you are on the transform side and should remove one.

An explicit `*` is always allowed where the value is wanted, and is worth
writing when the expression is dense:

```verum
xs.iter().map(|x| *x * *x)    // same as |x| x * x, easier to read
```

**Printing sees through a reference as well.** Taking the item out of a
`match` binds a `&Int`, and both the f-string and an explicit `*` read
the value rather than the address behind it:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

The same is true of a record item: `p.x` on a bound `&Point` reads the
field, no star required.

## Adapters

Each returns a new lazy iterator. All of these compose with each other
and with any terminator.

| Adapter | Yields |
|---|---|
| `map(f)` | `f` applied to each item |
| `filter(p)` | items where `p` holds — `p` takes `&Item` |
| `filter_map(f)` | items where `f` returned `Maybe.Some` |
| `flat_map(f)` / `flatten()` | each item mapped to an iterator and flattened |
| `take(n)` | the first `n` |
| `skip(n)` | everything after the first `n` |
| `take_while(p)` | items until `p` first fails |
| `skip_while(p)` | items from the first `p` failure on |
| `step_by(n)` | every `n`-th item |
| `enumerate()` | `(index, item)` pairs |
| `zip(other)` | pairs, stopping at the shorter side |
| `chain(other)` | this iterator, then the other |
| `rev()` | back to front — needs `DoubleEndedIterator` |
| `peekable()` | adds `peek()` / `peek_mut()`, looking without consuming |
| `inspect(f)` | items unchanged, calling `f` on each |
| `dedup()` | items with consecutive duplicates collapsed |
| `copied()` / `cloned()` | owned values from an iterator of `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // min of the two lengths
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminators

Each consumes the iterator and produces a value.

| Terminator | Returns |
|---|---|
| `count()` | how many items (`Int`) |
| `sum()` / `product()` | the total (`Self.Item`, no type argument; also `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | `f` folded left over the items |
| `reduce(f)` | like `fold`, seeded with the first item — `Maybe<Self.Item>` |
| `collect()` | a container implementing `FromIterator<Self.Item>` |
| `any(p)` / `all(p)` | `Bool`, short-circuiting |
| `find(p)` / `position(p)` | the first match / its index — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | two containers — items where `p` holds, then the rest |
| `for_each(f)` | nothing; calls `f` on each item |

`collect` needs to know what to build. Annotate the binding (`let doubled: List<Int> = ...collect();`) — or specify the container type at the call in an expression context such as `print(...)`:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` follows the same rule — its two result containers are named
by the binding annotation:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## for loops

A `for` loop binds each element with its declared `Item` type. For a
collection, `IntoIterator.IntoIter` names the iterator that produces those
elements. In generic code the caller must establish the bounds on the
selected implementation. For example, iterating a `BTreeMapIter<K, V>`
requires `K: Ord` and yields `(&K, &V)`.

A loop over a shared slice `&[T]` yields `&T` pointing into the original storage. A loop over `&mut [T]` gives write access to each slot through `&mut T`. Leaving the loop early preserves every element in its owner. If a slot itself holds a reference, a shared loop borrows that slot as `&&T`.

For a list of integers, the iterator supports arithmetic on the elements.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Writing your own

Implement `next` and the rest of the surface follows:

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

A type that can also be walked from the back implements
`DoubleEndedIterator`, which `extends Iterator` and adds `next_back`.
That is what `rev()` requires.

## Current limitation

`rev()` applied **after** an adapter does not currently carry the
adapter's transformation:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map is lost
```

`rev()` on an unadapted iterator (or applied **before** `map`) works as expected:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

The same shape affects any user-written `DoubleEndedIterator` whose
`next_back` chains a method onto the inner iterator's `next_back()`.
Binding the intermediate result to an annotated local is a reliable
workaround:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## See also {#see-also}

- **[Comprehensions](/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}`, and `gen{...}`.
- **[Generator functions](/docs/language/functions#generator-functions)** — `fn*` and `async fn*` with `yield`.
- **[`core.collections`](/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set`, and collection iterator methods.
