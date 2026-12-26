---
sidebar_position: 29
title: Copatterns & Coinduction
description: Infinite data structures via observations — `cofix`, copattern bodies, and productivity.
---

# Copatterns & Coinduction

Most data in Verum is **inductive**: built by constructors, consumed by
pattern matching. Lists are `Nil | Cons(head, tail)`; you build them
bottom-up, you destructure top-down.

Coinductive data is the opposite: **built by observations, consumed
one step at a time, potentially infinite**. A `Stream<Int>` is not a
finite list of integers — it is a promise to answer, for every natural
number *n*, "what is the nth element?".

Verum's syntax for this is the `cofix` function modifier with a
**copattern body**.

## The basic shape

Inductive definition, for contrast:

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

Coinductive — a `Stream<T>` defined by its observations `.head` and
`.tail`:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

Each arm answers one observation. The whole value is the *observation
function*: ask `.head`, get `n`; ask `.tail`, get the continuation.

The resulting stream is lazy — no work happens until an observation
fires. `nats_from(0).tail().tail().head()` evaluates to `2` without
constructing an infinite list.

## Grammar

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

The body is *only* valid on functions marked `cofix`. Each arm pairs
an **observation** — a `.name` referring to a protocol method — with
the expression to return when that observation fires.

## Productivity

For a `cofix fn` to be well-defined, every observation must **make
progress** — it must produce *something* before recursing. The
productivity check is structural:

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // progress: delivers 1
    .tail => ones(),            // tail-call into self, but .head was served
}
```

A definition that recurses in `.head` without a guarding constructor
is meant to be rejected:

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // no progress
    .tail => bad(),
}
```

This is the dual of induction's termination check: induction demands
the input shrink; coinduction demands the output grow.

:::warning{title="Copattern type-inference limitation"}
The parser accepts `cofix` functions with copattern bodies and the compiler
wires structural productivity checking (`check_cofix_productivity`), but type
inference for `copattern body` expressions is incomplete and reports
`Type inference for expression kind 'copattern body' requires additional context`
for both productive and unproductive definitions before productivity checking
runs.
:::

## Coinductive protocols and types {#coinductive-protocols}

The protocol a `cofix` function answers against can be declared as an
ordinary protocol:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

The grammar also provides dedicated `coinductive` and `codata` type
definitions (`coinductive_def`) for declaring types directly by their
observations (either as method destructors or as record fields):

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// Record-form spelling (`codata` is a contextual identifier):
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

Any protocol or coinductive type whose observations return the same
type (or another coinductive type) is admissible as a `cofix` target.

## Worked example: Hamming numbers

The Hamming sequence (numbers of the form 2^i · 3^j · 5^k) is a
textbook coinductive definition.

:::caution{title="Illustrative coinductive definition"}
`merge3` and `map_stream` are user-defined stream combinators rather than
`core/` exports (`map_stream` and `take` are shown in the next section;
`core.async.stream` provides an unrelated asynchronous `Stream`). Copattern
bodies are also subject to the type-inference limitation noted above, so treat
this definition as illustrating the copattern shape rather than a runnable
snippet.
:::

```verum
// Illustrative copattern shape (depends on user-defined `merge3` and
// `map_stream`, and subject to the copattern inference limitation above).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## Combinators: `take`, `zip`, `map_stream`

A coinductive library looks familiar:

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` is ordinary (inductive): it peels a finite prefix off the
stream. You consume a coinductive value with inductive recursion and
produce it with coinductive recursion — the two never mix on the same
side of the definition.

## Bisimulation proofs

Proving two streams equal requires bisimulation: agreement on `.head`, and a
bisimulation relation on the two `.tail` observations. While the verification
subsystem includes internal coinductive bisimulation checking
(`CoinductiveChecker`), `bisimulation` is not a surface tactic in
`grammar/verum.ebnf` — writing `proof by bisimulation` in Verum source is
rejected by the proof-step parser.

See [verification/cubical-hott](/docs/verification/cubical-hott) for
path equalities and the `cubical` tactic.

## `cofix` and `async`

`cofix` composes with `async`. An async-coinductive function produces
a `Stream` whose observations perform I/O:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

Each observation performs a bus read; the stream is infinite until
the underlying bus fails.

## Relationship with generators (`fn*`)

Generators (`fn*`) are the imperative counterpart. A generator uses
`yield` to produce values step by step, but its shape is a
**function** whose control returns to the caller at each yield point.
A `cofix` definition is **data**: an object answering observations on
demand.

| Feature                           | `fn* generator`        | `cofix` stream        |
|-----------------------------------|------------------------|-----------------------|
| Shape                             | imperative with `yield`| observational         |
| Required protocol                 | `Iterator`             | user-defined          |
| Natural result                    | `Iterator<T>`          | coinductive type      |
| Bisimulation proofs               | indirect               | direct via `cofix`    |
| Composes with `async`             | yes                    | yes                   |

Use generators for control-flow-heavy producers; use `cofix` for
data-flow-heavy infinite values.

## See also

- **[Patterns](/docs/language/patterns)** — for **inductive** destructuring.
- **[Functions → generators](/docs/language/functions#generator-functions)**.
- **[Proof DSL](/docs/language/proof-dsl)** — structured proofs and surface tactics.
- **[verification/cubical-hott](/docs/verification/cubical-hott)**.
