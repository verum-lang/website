---
sidebar_position: 2
title: Semantic Honesty
description: Types name what values mean, not how they are stored.
---

# Semantic Honesty

> A type name is a promise about **what a value means**, not **how it
> is stored**.

This single rule, applied consistently, is why Verum reads the way it
does — and it is the second of the language's
[engineering principles](/docs/foundations/principles). This page explains
what it means, what it costs, and what it forbids.

## Quick start {#quick-start}

Experience Verum's semantic vocabulary (`Text`, `List`, `Map`, `Maybe`) directly in a runnable snippet:

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## The problem with operational names

In most systems languages, the default collection is called `Vec<T>`
(Rust), `vector<T>` (C++), or `ArrayList<T>` (Java). The name
describes the layout: a growable array of contiguous storage.

But consumers of the API rarely care about the layout. They care
that:

- it is ordered;
- they can push to the end in amortised O(1);
- they can index in O(1).

They do not care whether the storage is contiguous, whether it uses
geometric growth, or whether it heap-allocates. Those are
implementation choices.

When the name *is* the implementation, three costs accumulate:

1. **Rename-as-refactor.** Changing `Vec` to `VecDeque` because
   you now also push to the front means changing every call site —
   even the ones that only care that the type is ordered.
2. **Leaky public APIs.** A function signature `fn process(xs:
   &Vec<Int>)` forbids callers from passing an alternative backing even when
   the body never depends on the buffer geometry or capacity.
3. **Documentation drift.** Type names become micro-optimisation
   hints, not behavioural guarantees. Readers can no longer tell
   whether `HashMap` was chosen for its O(1) average or
   because the programmer only knew one map type.

When the name *is the meaning*, the implementation can evolve — and
does.

## How Verum names things

| Concept                           | Type            | Operational name avoided |
|-----------------------------------|-----------------|--------------------------|
| Ordered collection                | `List<T>`       | `Vec`, `ArrayList` |
| Key-value mapping                 | `Map<K, V>`     | `HashMap`, `Dict` |
| Unordered collection              | `Set<T>`        | `HashSet`         |
| Ordered mapping                   | `BTreeMap<K, V>` | `TreeMap`         |
| Double-ended queue                | `Deque<T>`      | `VecDeque`        |
| Priority queue                    | `BinaryHeap<T>` | `PriorityQueue`   |
| UTF-8 text                        | `Text`          | `String`, `str`   |
| Owned allocation                  | `Heap<T>`       | `Box`             |
| Atomically ref-counted allocation | `Shared<T>`     | `Arc`, `Rc`, `shared_ptr` |
| Optional value                    | `Maybe<T>`      | `Option`, `Optional` |
| Fallible result                   | `Result<T, E>`  | —                 |
| Interior mutability cells         | `Cell<T>`, `RefCell<T>` | —          |
| Managed scoped reference          | `&T`            | `*const T`, `*mut T` |
| Raw byte buffer element           | `Byte`, `Bytes` | `u8`, `Vec<u8>`   |

### The tough cases

A few names in the table above are *still* implementation-flavoured:

- `BTreeMap<K, V>` — the "B-tree" is a concrete data structure.
- `BinaryHeap<T>` — the "binary heap" is a concrete data structure.
- `Shared<T>` — single atomically reference-counted handle (`core.base.memory`);
  the word "Shared" names shared ownership across threads without exposing
  `Arc` / `Rc` split vocabulary, while `Weak<T>` names the non-owning handle.
- `Cell<T>` and `RefCell<T>` — `core.base.cell` keeps the familiar distinction
  between value-replacement interior mutability (`Cell<T>`) and dynamically
  borrow-checked interior mutability (`RefCell<T>`), alongside `OnceCell<T>`
  and `LazyCell<T>`.

The rule is softer than "never mention a data structure". It is:
*never let the name commit to an implementation detail that could
reasonably change.* For `Map<K, V>`, the internal hash-table strategy can
evolve without renaming every public signature; the name stays. For
`BTreeMap<K, V>`, the "B-tree" is load-bearing — the user chose a B-tree for
its ordered traversal, log-time range queries, and cache behaviour. Calling it
just `OrderedMap` would hide the algorithmic contract that motivated the choice.

### `Heap` vs `Box`

`Heap<T>` is an owned allocation on the heap. The name is honest:
*the value lives on the heap*. It does not claim to be a smart
pointer. It does not claim to participate in the borrow checker in
any magical way. It is the thing that keeps a value alive on the
heap.

`Box<T>` has the same semantics but the name — in the languages that
use it — advertises storage (a *box*), not placement. Verum prefers
`Heap<T>` because the rest of the language speaks about
lifetimes — *where* a value lives — while `Box` speaks about layout.

## Consequences you feel every day

### Testing is clearer

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

says nothing about how you lay out the backing memory. Mocks, property
generators, and test fixtures compose freely around the semantic contract
rather than an allocator or buffer strategy.

### Documentation is shorter

API docs read like prose. "Returns a list of users" is both accurate
and precise. Documentation for `List<T>` does not need to start with
"an owned, growable, contiguous, heap-allocated buffer of `T`
elements" — because the Verum `List<T>` *is* a list of `T`, and
that's it.

### Refactoring is local

Changing an internal `List` to a `Deque` because you now need O(1)
front-push touches only the definition and the code that relies on
queue semantics. Code that only iterates does not change.

### Verification is easier

Refinement predicates talk about logical properties —
`self.is_sorted()`, `self.len() > 0` — not about buffer geometry.
The verification engine has a much easier time reasoning about `List<T>`
than about `Vec<T, A: Allocator>`. The `Allocator` parameter carries no
logical information; it only exists because the language committed to
exposing it in every collection signature.

### Representation freedom across targets

Because user code names `List<T>` and `Map<K, V>` by their semantic
contract rather than a fixed storage mechanism, standard-library
implementations and target profiles can tune internal representations
and allocator backings without breaking caller signatures. That freedom
exists only *because the user did not write down an unnecessary layout
commitment*.

## The escape hatches

When you genuinely care about layout — FFI boundaries, cache-locality
micro-optimisation, specific alignment — Verum provides explicit
hatches.

### Request a narrower capability contract

```verum
// Attenuate a resource or context type to the exact capabilities required:
type ReadOnlyDb is Database with [Read];
```

Capability attenuation narrows what an API is permitted to do while
preserving capability subtyping: callers holding a broader capability
set (such as `Database with [Read, Write]`) can pass it where
`Database with [Read]` is expected.

### Drop to fixed arrays or `@repr(C)` layouts

When you need a fixed, packed contiguous layout or must cross a C ABI
boundary, make the layout decision explicit:

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

The `@repr(C)` attribute and raw pointer `*mut Byte` make the layout
commitment explicit; the type does not pretend to be a semantic `List<Byte>`.
Fixed-size stack arrays (`[T; N]`) and slices (`&[T]`) likewise express
contiguous memory directly when the layout itself is part of the contract.

### Use a tiered reference for performance

The [three-tier reference system](/docs/language/references) is the
most common escape from runtime reference checks: upgrade a `&List<T>` to
`&checked List<T>` when escape analysis can prove the CBGR check
is unnecessary, or to `&unsafe List<T>` when you own the safety
proof.

## What semantic honesty is *not*

- It is not "don't mention implementations anywhere." We mention
  B-trees when the B-tree is the point.
- It is not "use abstract protocols everywhere." Protocols are a
  weaker escape — a function that is *only* generic over an abstract
  collection protocol often pays in both compile time and readability.
  Concrete semantically-honest types are the default; generic protocols
  are the generalisation.
- It is not "forbid operational names in user code." If your program
  legitimately needs a SwissTable, call it `SwissTable`. The rule
  applies to the *standard library's public surface*.

## What we pay for

Semantic honesty is not free. Specifically:

- **Explicit protocol wiring in the stdlib.** `List<T>` implements
  `Index<Int>`, `IndexMut<Int>`, `Length`, `IntoIterator`,
  `FromIterator<T>`, and `Extend<T>` so that generic functions can
  depend on the exact behavioural properties they need without coupling
  to a concrete storage strategy.
- **Clear separation between semantic types and FFI layout types.**
  Crossing a C ABI boundary requires explicit `@repr(C)` records, packed
  `[Byte; N]` arrays, or raw pointers rather than assuming every
  standard collection has a C-compatible layout.
- **Teaching cost.** Learners familiar with `Vec` / `HashMap` /
  `Option` spend one or two minutes mapping names. After that they
  read Verum programs faster than they read their origin language.

The trade is deliberate: a small increase in stdlib discipline buys
a large reduction in user-code churn over the lifetime of the
language.

## Where the rule shows up

- **Collections** — [`stdlib/collections`](/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **Memory** — [`stdlib/mem`](/docs/stdlib/mem) (CBGR references and allocators) and [`stdlib/base`](/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **Text** — [`stdlib/text`](/docs/stdlib/text) (`Text`, not `String`).
- **Errors and optionality** — [`stdlib/base`](/docs/stdlib/base) (`Maybe`, `Result`, no `Option`).
- **Allocation** — [`cookbook/arenas`](/docs/cookbook/arenas).

## See also

- **[Engineering Principles](/docs/foundations/principles)** — principle 2.
- **[Comparisons](/docs/foundations/comparisons)** — how this looks
  next to Rust, Swift, Haskell.
- **[Language Overview](/docs/language/overview)** — where semantic
  honesty fits in the type stack.
- **[`stdlib/collections`](/docs/stdlib/collections)** — the
  collections catalogue.
