---
sidebar_position: 7
title: Generics
description: Type parameters, bounds, HKT, existentials, kind annotations, context polymorphism, universe polymorphism.
---

# Generics

Generics in Verum parameterise items by **types**, **compile-time values**,
**kinds**, **contexts**, and (rarely) **universe levels**. This page
walks through every form.

## Quick Start {#quick-start}

Parameterize a record (`BoxPair<A, B>`) and a constrained function (`max_of<T: Ord>`)
resolved with zero-cost monomorphisation:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## Parameter kinds at a glance {#parameter-kinds-at-a-glance}

| Parameter kind | Syntax | Resolved | Runtime cost |
|---|---|---|---|
| **Type** | `<T: Ord>` | Monomorphised at compile time | 0 ns |
| **Meta / const value** | `<N: meta USize>` | Compile-time constant | 0 ns |
| **Higher-kinded (HKT)** | `<F<_>: Functor>` | Compile-time type constructor | 0 ns |
| **Context polymorphism** | `<using C>` | Inherited / propagated DI set | 0–30 ns |
| **Rank-2 polymorphic fn** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | Quantified inside function type | Call-site dispatch |
| **Universe level** | `<universe u>` | Compile-time stratification (proofs) | 0 ns (erased) |

## Type parameters

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

Conventionally:

- `T`, `U`, `V` — general-purpose element types.
- `K`, `V` — map key / value.
- `A`, `B`, `C` — curried composition (functors, transducers).
- `E` — error type.
- `F<_>`, `G<_>` — type constructors (HKT).
- `I` — iterator; `S` — stream.

The compiler doesn't enforce these conventions; the standard library
follows them.

## Explicit type arguments

Place explicit type arguments directly after the function name. A call can also
infer them from the receiver, the value arguments or the expected result type.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

In the first call, `<Int>` fixes the type of the operand. In the second,
the `_i16` suffix determines `Int16` through the negation. The two values
occupy eight and two bytes respectively, so `widths()` returns `10`.
Supply an explicit type argument when the available constraints leave a
parameter undetermined.

## Bounds

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

Semantics:

- `T: Bound1 + Bound2` — intersection (both must hold).
- `T: !Bound` — **negative** bound. The type must **not** implement
  `Bound`.
- `T: Protocol<A, B>` — parameterised bound.
- `T: Protocol<Item = U>` — bound with an associated-type binding.
- `F: fn(Float) -> Float` requires a callable that accepts one `Float`
  and returns a `Float`. A numerical differentiation routine can use this
  bound to call its argument at two nearby points. The compiler checks the
  argument count, parameter types and result type at the call site. A named
  function and a closure that captures a local value can both satisfy the
  same signature. The caller invokes either one as `f(x)`.

A callable bound is directional: a synchronous function can satisfy an
asynchronous call allowance, while an asynchronous function cannot satisfy a
synchronous-only requirement. Nested callable parameters are checked
contravariantly and callable results covariantly; other components retain
exact type identity and context requirements. By contrast, `where F = fn(A)
-> B` is an exact type equation, not a callable allowance. Both the source
checker and retained archive declarations preserve this distinction.

A protocol can put a callable bound on one of its own type parameters.
For example, `Family<A, R: fn(A, A) -> Bool>` accepts
`fn(Int, Int) -> Bool` for `R` when `A` is `Int`. Implementations and
dynamic protocol types check the same callable bound. A second parameter
of type `Bool`, an `Int` result, or an asynchronous callable fails this
example. A generic implementation can supply its own matching callable bound.

### Associated-type bounds

Constrain a protocol's associated type:

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### Conditional implementations

Implementations can themselves be generic over bounds:

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` implements `Display` **only when** `T` does.

### Per-instantiation dispatch

When an inherent `implement` block pins one or more type parameters to
a concrete type, the methods defined there are **only** reachable on
matching instantiations. This is how `core.sys.mmio` models access-tagged
types like `MmioRegister<T, MODE>` (and `VerifiedRegister<T, MODE>`):

```verum
// `read` only exists when MODE = ReadOnly / ReadWrite / WriteOneToClear.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` only exists when MODE = WriteOnly / ReadWrite / …
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly has `read`
    status.write(0x0001);        // ✗ E400 at type check — ReadOnly has no `write`
}
```

Matching uses the selected implementation's complete receiver type:

- Implementation parameters are inferred from the receiver and must satisfy
  their declared bounds. Repeated occurrences of one parameter must agree.
- Concrete and nested arguments retain their declaration identity, reference
  permissions and callable bounds. Aliases resolve to their declared targets.
- Value arguments retain their scalar sort and declared domain. Refinement
  predicates must describe the same permitted values in both directions.
- Ordinary call-site inference variables can be inferred. A caller's universally
  quantified parameter retains its identity and cannot be specialized by a
  candidate implementation.

Method parameters are inferred from that method call independently of the
implementation's receiver parameters.

## Where clauses

When bounds get complex, move them to `where`:

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // associated-type bound
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

Four clause forms stack on one function — two under `where`
(bounds / meta) and two contract clauses (bare keywords, plus
`where ensures` for postconditions):

- `where T: Bound` — generic constraints (after the `where` keyword).
- `where meta <expr>` — compile-time predicates on generics.
- `requires <expr>` — precondition clause. Bare, on its own signature
  line; multiple predicates may be comma-separated (`requires a, b`) or
  written by repeating the `requires` keyword.
- `ensures <expr>` — postcondition clause. Bare (`ensures p, q` or
  repeated `ensures` clauses), or written with `where ensures <expr>`
  (comma-separated `ensures` items).

`where requires` does **not** parse — always write preconditions with
the bare `requires` keyword.

See [language/functions](/docs/language/functions#contracts) and
[verification → contracts](/docs/verification/contracts) for the
full grammar.

## Meta parameters

A **meta parameter** is a compile-time value that participates in type
identity. Write `N: meta Int` to declare a value parameter with carrier `Int`.
Type parameters and value parameters occupy their own declared positions;
a value cannot replace a type argument, or a type replace a value argument.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

Each call instantiates the function's own parameter. In `inferred_call`,
`Cell<7>` determines `N`; in `forward`, the result retains the caller's `M`.
`Cell<1>` and `Cell<2>` are different types. Two independently declared
parameters do not become equal merely because both have carrier `Int` or
share the same name.

A fixed array can carry a value parameter in its length. Given a parameter
`bytes: &mut [Byte; N]`, a caller with a 12-byte array can supply `<12>`
explicitly or let the argument determine `N`. Supplying `<16>` for that
array produces a length mismatch.

### Value domains

A refinement restricts which values may be supplied:

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

Identity and domain are separate obligations:

- A constant must satisfy the declared refinement. `Extent<-1>` is rejected.
- A symbolic argument's declared domain must imply the required domain.
  Here `M > 0` and `M >= 7` each establish `M >= 0`. An unconstrained
  `M: meta Int` cannot be used as the argument of `Extent<M>`.
- Explicit and inferred function arguments must satisfy the same domain.
  Inference does not waive a refinement. Aliases preserve these obligations.

An inline meta domain may name its parameter explicitly. In
`N: meta USize {N > 0}`, `N`, `it` and `self` refer to that same value.
The binding remains attached to its declaration across imports, function
calls and implementation scopes; the caller may use a different parameter
name. A refinement inherited from a type alias keeps the alias's own binding.
An explicit refinement binder binds only its declared name.

Symbolic domain checking supports Boolean combinations of comparisons between
primitive integer parameters and exactly represented integer literals within
their carrier's range. Unknown
predicates and unsupported expressions are refused; identical predicate text
is not itself a proof.

### Const generics

The legacy spelling `const N: Int` declares a value parameter too. Prefer
`N: meta Int` in new code; `const` is retained for existing declarations.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### Const expressions in generic positions

Closed arithmetic such as `2 + 3` is evaluated before checking a value
argument. Passing an existing parameter preserves that parameter's identity.
General symbolic index arithmetic is not represented: `Extent<N + 1>` and
`Extent<N - 1>` are rejected, including when their result would satisfy the
required domain. They cannot be silently treated as `Extent<N>`.

Associated type families also support value parameters (`meta Int`, `meta Bool`,
refined value domains, and mixed type/value telescopes) with declaration-owned
carrier identity and domain checking; see
**[Protocols → Generic Associated Types](/docs/language/protocols#generic-associated-types-gats)**.

### Runtime and library boundaries

VBC preserves declaration-owned value parameters through function signatures,
calls and bytecode serialization. Explicit arguments, inference from nominal
arguments and forwarding from another generic function use the same witness
slots. A method's local parameters remain separate from its receiver's
parameters, including when they have the same name.

VBC stores an integral value argument in a signed 64-bit slot. The declaration
supplies the integer type. An inferred `USize` dimension therefore keeps its
unsigned range when a method forwards it. A value must fit both its declared
type and the slot. For example, `UInt8` can carry 255, while `UInt64` values
above 9,223,372,036,854,775,807 exceed the slot.

The source checker currently rejects an explicit argument such as `7_u8` in a
free call with `N: meta UInt8`. Inference from a nominal receiver works for
positive `USize` matrix dimensions.

Library metadata must retain the declaration's value parameters and domains.
Erased runtime types cannot establish those guarantees. Rebuild libraries
whose metadata lacks the source declarations rather than relying on inferred
parameter names or an unconstrained replacement type.

## Higher-kinded types (HKT)

Type constructors — types that take types — are first-class:

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` is a type constructor of kind `Type -> Type`.
`F<A>` applies it.

### Explicit kind annotations

Two equivalent syntaxes:

```verum
// Placeholder form:
type Functor<F<_>> is protocol { ... };

// Kind-annotation form:
type Functor<F: Type -> Type> is protocol { ... };
```

Higher kinds:

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## Existential types

Hide concrete type behind protocol bounds:

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

The caller sees "*some* iterator of `Int`" — they can iterate, but
they don't know the concrete type. Three related but distinct things:

- `some I: P` (return position) — the existential itself: this
  function hides one concrete type behind the bound `P`, chosen by
  the function, opaque to the caller.
- A plain generic bound, `<T: P>` (parameter position) — the caller
  chooses the concrete type; the function is monomorphised per type,
  same as [Static vs dynamic dispatch](/docs/language/protocols#static-vs-dynamic-dispatch).
  Explicit `<T: P>` parameters are the idiomatic style, while the
  grammar also accepts static protocol types written `implement P`
  (or the contextual alias `impl P`).
- `dyn T` — runtime polymorphism via vtable; less efficient but
  heterogeneous collections work.

Existential type aliases:

```verum
type Plugin is some P: PluginInterface;
```

See [language/types](/docs/language/types#existential-opaque-types).

## Type-level functions

Compute types from types at compile time:

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

The right side is a type expression using the parameters; there's
no function body to run — the compiler substitutes at instantiation.

## Context parameters

A function can abstract over *which* context it uses:

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// Callers specialise:
forward<Kafka>(msg);
forward<Redis>(msg);
```

Context polymorphism lets you write higher-order combinators that
**propagate** contexts from callback to caller:

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // caller must provide C too
{
    items.iter().map(f).collect()
}
```

## Rank-2 polymorphism

A field with type `fn<R>(...)` holds a function that works for every `R`.
Each call supplies its own accumulator type. The field can keep the same
captured values across those calls.

A synchronous rank-2 function can be passed by value to a parameter that
accepts an `async fn<R>` with the same argument types, result and context
requirements. A parameter declared with `fn<R>` requires a synchronous function.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

Both calls consume integer items. The first reducer adds them to an integer
accumulator. The second updates a Boolean when an item equals seven.
Assigning a function specialized to integer accumulators to `step` fails
because the field also accepts other accumulator types.

The name `R` is in scope inside the field's function type. When constructing
the field, the closure parameter `sink` gets its type from that declaration.

In dependent theorem signatures checked under `verum-source-pi-id/1`, a rank-2
function type may also quantify purely over meta parameters with an empty
value-parameter list—such as `fn<i: meta X>() -> E(w(r(i)), w(i))`—requiring no
dummy runtime parameter. Explicit term application (`law(j)`) instantiates the
bound meta parameter and elaborates to the same dependent product as
`forall i: X. ...` under native proof replay; see
[Knowledge-System Verification Profile](/docs/verification/knowledge-systems#exact-verum-source-profile).

## Lifetime / region parameters

The grammar accepts a lifetime wherever a type parameter may appear,
so this parses:

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**It constrains nothing.** Lifetime annotations are parsed and
discarded: `&'static Text` and `&Text` check identically, and a
signature whose annotations disagree with each other is accepted
exactly like one whose annotations agree. Reference safety in Verum
comes from CBGR and escape analysis, which read the code — not from
the annotations.

Write them only as documentation, if at all, and never as a claim the
compiler will hold you to. Region *inference* is where the guarantee
lives; see [References](/docs/language/references).

## Universe polymorphism

Universes distinguish types from the universes that contain them. Explicit
level parameters require the project's type-system setting:

```toml
[types]
universe_polymorphism = true
```

A free function can preserve a type-level value's universe:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

The alternative spelling declares the same kind of level parameter:

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

Each call instantiates `u` independently; checking the function body keeps
it rigid. A level parameter is neither an ordinary type parameter nor a
runtime value. Universe formation bounds such as `A: Type(u)` and
universe-bearing higher-rank signatures are not accepted. For ordinary
value polymorphism, use `fn identity<A>(value: A) -> A { value }`.

See [universes](/docs/language/universes) for the hierarchy, imported
signatures, checked level inference and its limits.

## Defaults on generic parameters

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

The default is used when the caller omits the type argument (note that
`core.collections.Map<K, V>` itself takes two type parameters and uses
`DefaultHasher`):

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H is DefaultHasher by default

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H explicitly CustomHasher
```

A trailing default can use earlier type arguments. For example, with `Packet<A, B = Boxed<A>, C = B>`, writing `Packet<Int>` gives both `B` and `C` the type `Boxed<Int>`. Writing `Packet<Int, Bool>` gives `C` the type `Bool`.

A default such as `V = S.Item` selects `Item` through the protocol bound declared on `S`. This also holds when the concrete type implements another protocol with an associated type called `Item`.

## Coherence and orphan rules

`implement P for T` is coherent only if *either*:

- `T` is defined in the current cog, *or*
- `P` is defined in the current cog.

This is the **orphan rule**: it keeps two cogs from implementing the
same protocol for the same external type in incompatible ways.

Violations are currently reported as a `[coherence]` warning rather
than rejected — the code compiles and runs. See
[Protocols → Coherence](/docs/language/protocols#coherence-orphan-rule)
for the diagnostic and what to write instead.

A specialisation hierarchy allows *more specific* implement blocks to override
*less specific* ones:

```verum
implement<T: Display> MyProto for T { ... }          // generic implement block
@specialize
implement MyProto for Text { ... }                    // wins when T = Text
```

See [language/protocols](/docs/language/protocols#specialisation).

## Generic unification gotchas

### `T: U` instead of `T = U`

`T: U` is a bound (*T implements U*). `T = U` is an equality
constraint (*T is the same type as U*). They look similar but do
different things:

```verum
where T: Into<U>     // T can be converted to U
where T = U          // T is literally U (restrictive)
```

### Variance

Verum does not expose variance annotations on type parameters.
Subtyping between `Container<T>` and `Container<U>` requires `T = U`
except for a few standard-library types (`&T` covariant in `T`,
`fn(T) -> U` contravariant in `T` + covariant in `U`). This keeps
the type system simple; at the cost of a few conversions you'd
otherwise get for free.

### Type inference depth

Deeply nested generics can stall inference. Annotate intermediate
types when the solver complains:

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## See also

- **[Types](/docs/language/types)** — the type grammar.
- **[Protocols](/docs/language/protocols)** — associated types, GATs.
- **[Dependent types](/docs/language/dependent-types)** — Σ / Π / path.
- **[Capability types](/docs/language/capability-types)** — `T with [...]`.
- **[Refinement types](/docs/language/refinement-types)** —
  refinements on parameters.
