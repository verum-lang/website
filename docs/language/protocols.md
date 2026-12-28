---
sidebar_position: 6
title: Protocols
description: "Verum documentation: Protocols."
---

# Protocols

A **protocol** is Verum's interface mechanism — a set of method and
associated-type signatures that a type can implement. Protocols are
the bridge between the static polymorphism you ask for and the
dispatch the compiler arranges.

## Dispatch forms at a glance {#dispatch-forms-at-a-glance}

| Form | Syntax | Dispatch | Best used for |
|---|---|---|---|
| **Static generic bound** | `fn f<T: Display>(x: &T)` | Monomorphised (0 ns) | Hot paths, collections, zero-overhead abstractions |
| **Existential return** | `fn items() -> some I: Iterator<Item = Int>` | Static concrete type hidden behind protocol | Returning complex iterator/future adapters cleanly |
| **Dynamic protocol object** | `&dyn Widget`, `Heap<dyn Shape>` | Vtable indirection | Heterogeneous collections, plugins, runtime extensibility |
| **Context protocol** | `context type Logger is protocol { ... }` | Task-local DI (`using [Logger]` / `provide`) | Swappable services (DB, Clock, Logger, HTTP) across call trees |

## Defining a protocol

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` declares the protocol.
- Method signatures use `fn name(...) -> ReturnType` with no body.
- **Associated types** (`type Item;`) let implementations supply
  type-level parameters.
- `Self` refers to the implementing type; `Self.Item` to its
  associated type.

:::warning{title="protocol P { ... } on its own is not the grammar"}

The grammar reaches `protocol` only through a type definition, so
`type P is protocol { ... };` is the canonical surface. Writing

```verum
public protocol P {           // not the grammar
    fn f(&self) -> Int;
}
```

is still accepted by the parser and may type-check within its own file,
but bare `protocol` declarations do not export reliably across module
imports.

Always use the `type P is protocol { ... };` form.

:::

## Implementing

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

When a concrete receiver has an applicable inherent method, a call such as
`g.reading()` selects that method even if a protocol defines a member with
the same name. The order of the two implementations does not affect the
selection. In a generic function with `T: Sample`, the checker uses the
signature declared by `Sample` to check calls on `T`.

A concrete implementation preserves the declared sum types of its
parameters and results. Its instance and associated methods can exchange
values of the same sum type. Two separate declarations remain distinct
even when they list the same variants with the same payload types.

Several protocols can inherit the same method for a concrete receiver.
When they refer to one declaration and the receiver has one implementation,
that implementation determines where a returned reference points. For
example, `ListIter<Int>.next()` can yield a reference into the original
list. The list must remain alive while its element is used.

Automatic cleanup uses an implementation of the canonical
`core.base.protocols.Drop` declaration; qualified and renamed mounts preserve
that identity. An unrelated protocol named `Drop` or an inherent method named
`drop` does not register automatic cleanup.

## Protocol inheritance

Protocols can extend others:

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Marker: types are trivially copyable. No new methods.
};
```

## Default methods

`PartialEq` declares comparison methods. `Eq` adds the reflexivity contract.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Default methods — overridable in implementations.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

A method with a body supplies a default that implementations may override.
A method without a body is required. Implement `eq` in `PartialEq` and
`cmp` in `Ord`. An `Eq` implementation must also satisfy `PartialEq`, and
an `Ord` implementation must satisfy `Eq`. Each parent obligation is
checked with the declared type arguments and associated bindings.

Inside a default method, `Self.number()` calls the receiver-free `number`
method supplied by the implementing type. The protocol can declare that
method itself or inherit it from a parent. The call checks the parent's
applied type arguments and any required `using` contexts. If two parents
declare independent methods with the same name, the call is ambiguous.

For example, an integer key can provide its comparison and then declare
reflexive equality.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` uses the default comparison body. Placing `eq` inside the marker
implementation produces a missing `PartialEq` implementation diagnostic.

## Specialisation

A generic implementation can have a more specific override:

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // generic
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // memcpy fast path
        /* ... */
    }
}
```

The compiler runs a coherence phase on every compile, governed by
`[protocols].coherence` in `Verum.toml` (`strict` by default, with
`lenient` and `unchecked` available). It checks three rules:

- **Overlap** — two implementations may not apply to the same
  `(protocol, type)` pair without `@specialize`. Under default `strict`
  mode, overlapping implementations are rejected with `error<E405>` (and
  downgraded to warnings under `lenient`).
- **Opt-in** — an overlapping specialisation must carry `@specialize`.
- **Orphan rule** — an implementation must live where either the
  protocol or the type is defined (currently reported as a `[coherence]`
  warning; see [Coherence (orphan rule)](#coherence-orphan-rule)).

What it does **not** check is contract equivalence. Nothing verifies
that the specialised body satisfies the same contracts as the generic
one: a `@specialize` override that behaves differently from the generic
implementation is accepted — keeping the two interchangeable is yours to
guarantee.

## Associated-type projections — `Self.Item`

An associated type belongs to the protocol that declares it. In this
example, `Samples` declares `Item`. Its child `Readable` uses that same
type as the result of `read`.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

A method’s `where` clause uses the associated type from its declaring protocol. If both `Supplier` and `Sibling` define `Item` for one concrete type, a `Supplier` method with `where Self.Item: Enabled` checks the type selected by `Supplier`. The same rule applies when the protocol comes from an imported module.

When an implementation declares `S: Source` and `P: fn(&S.Item) -> Bool`, the `Source` bound determines the argument to `P`. For a type with `Source.Item = Int` and `Alternate.Item = Bool`, the predicate receives `&Int`. An associated-type equality can supply the concrete type of `S` before the compiler checks the predicate.

A method can destructure an item whose shape is fixed by an associated type equality. With `where Self.Piece = (Int, Int)`, a method that reads a `Self.Piece` can unpack it with `let (left, right) = self.read();`. With `where Self.Piece = Choice<Int>`, it can match `Choice.Value(value)` and `Choice.Empty`. Field visibility follows the declared sum type.

A default method can pass its item to a bounded generic function. For a function declared as `fn identity<T: Mark>(value: T) -> T`, both `identity(value)` and `identity<Self.Item>(value)` use the method’s `Self.Item: Mark` bound.

A protocol method can use an associated type as an argument to a constrained
record. For example, the database `Pool` declares `type Conn: Connection`.
That bound allows its `acquire` method to return `PoolHandle<Self.Conn>` inside
a `Result`, since `PoolHandle<C>` requires `C: Connection`.
[Database pool protocol](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

For `Sample<T>`, the `Samples` implementation sets `Item = T` whenever
`T: Sensor`. The same bound on the `Readable` implementation establishes
that its `read` method returns the required type. Removing that bound
leaves the parent implementation unproven.

An implementation must preserve every applicable method signature, including
inherited signatures, after substituting its protocol arguments and associated
types. Choosing `Item = Bool` cannot satisfy a method returning `Self.Item`
with a method returning `Int`. Receiver ownership and async mode must also
agree. Method-local generic names may differ, but an implementation cannot
require stronger bounds than callers of the protocol must provide. This
checks type conformance; behavioral laws still need their own proofs.

For integer refinements, method conformance requires the same base type and
checked implication in both directions. Repeating `Int{>=0}` in separate
declarations preserves the domain; replacing it with `Int{>0}` does not.
Predicates outside the supported proof fragment need an established common
identity, such as the same declared alias; matching text alone is insufficient.
See [automatic implication checks](/docs/language/refinement-types#automatic-implication-checks)
for supported predicates and refusal cases.

A bound on an associated type supplies its methods to generic callers. If
`Source` declares `type Failure: Render;` and `issue(&self) -> Self.Failure`,
a caller constrained by `S: Source` can call `sample.issue().status()` when
`Render` declares `status`. The selected implementation belongs to the actual
failure type. An inherited `Source<Int>` bound also preserves the `Int`
argument of `Render<Int>`. If two bounds declare the same method, the
unqualified call is ambiguous.

### Method-local generics under projection

A protocol method may introduce its own generics, which
compose with the protocol's associated types in the same
signature:

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` comes from the iterator implementation. Each call chooses
`U`. Signature checking preserves both scopes. VBC lowering still
rejects a call such as `self.iter.rfold(init, f)` in the standard
library's `Rev.fold`, where the receiver is known through a protocol
bound and the selected method has its own type parameters.

### Default-method bodies

Default-method bodies are checked against the projection
surface they declare, not the implementer's later refinement.
A default body that returns `Maybe<Self.Item>` is type-checked
once at protocol-declaration time and re-instantiated per
implementation; the body cannot depend on a specific
implementer's `Item` choice.

## Generic associated types (GATs)

An associated type can take type or value parameters. GATs are enabled by
default (`[protocols].generic_associated_types = true` in `Verum.toml`,
requiring `associated_types = true`); projects that disable the flag
reject generic associated-type declarations. The following protocol maps
each input type to an output type.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

The implementation must bind the associated type with the **same
number** of parameters the protocol declared.  Binding
`type Out = Int` against a declared `type Out<T>` is a conformance
error (`E405`), reported at the binding.

Associated-type defaults may include refinements: `type Size = Int{it > 0};`
places the predicate on the default type. Bounds following `:` name protocols;
a scalar refinement is not a protocol bound. An associated declaration may
place its `where` clause before or after the default, but not in both positions.

### Bounds on associated families

For families parameterised by ordinary types, the source checker checks
protocol bounds and associated-type equalities for every admitted argument.
A declaration such as `type Rows<R>: Stream<Item = R>;` promises that the
selected family implements `Stream` and that its `Item` is exactly `R`.
An implementation cannot satisfy this promise with a stream of `Text` for
arbitrary `R`, or with a conditional implementation that needs an undeclared
`R: Row` assumption. Declare that requirement on the protocol family when it
is part of the API. An implementation cannot strengthen that requirement
even when the family has no result bounds.

Owner parameters, family parameters and method parameters have separate
scopes. Inherited bounds and associated-type defaults are checked using
their declaring scopes. A possible specialised implementation must preserve
the family's promised associated-type equalities. Missing, conflicting or
unsupported evidence produces a conformance diagnostic.

**Implementation boundary:** Families with ordinary type parameters retain
separate receiver and local parameter scopes through source checking and
VBC archives. Application substitutes the implementation's own local
parameters, including renamed or shadowed parameters, without replacing
fixed types in the result. Reordered receiver parameters retain their
identity. Each application checks its argument count and declared domain;
implementation conditions, including callable contracts, must also hold.
Inherited families retain their declaring protocol's actual arguments.

Archive metadata retains the implementation header and the family's local
parameters and result expression. Publication and import elaborate this
signature in its declaring module and check protocol and receiver ownership,
the declared domain and result bounds. Missing or inconsistent declaration
evidence is rejected. These checks validate signatures and type applications;
runtime implementation correspondence requires separate verification.

A value parameter such as `type Cell<N: meta Int{>= 0}>;` indexes the
result by a particular nonnegative integer. If an implementation defines
`Cell<M>` as `Indexed<M>`, then `Owner.Cell<3>` has type `Indexed<3>`.
A caller requesting `Indexed<4>` receives a type mismatch. The same rule
applies to symbolic indices and to Boolean parameters declared with
`meta Bool`. An implementation must accept every value in the protocol's
declared domain. The compiler checks these rules when publishing a library
and when resolving an application from its archive.

Higher-kinded and lifetime family parameters remain unsupported.
Explicitly protocol-qualified family applications and associated result
refinements without checked proof are rejected. References to inherited
families through `Self` inside a protocol's own declaration are not fully
supported.

### Lifetimes do not parameterise a GAT

The parser accepts `type Item<'a>`, but source checking rejects that
associated-family parameter with `E405`. It is not an empty parameter list
and does not provide Rust-style lifetime quantification. Use a type
parameter for a family whose result varies with a type.

## Static vs dynamic dispatch

With a concrete receiver, a generic call preserves that receiver's type. A `dyn` object lets callers choose between different receiver types at runtime. Associated type equalities keep the method signature visible across that boundary.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` checks the call using the bound on `R`. In `read_dynamic`, the caller knows that `read()` returns an `Int` and the object selects the implementing method. An implementation with `Item = Bool` cannot be passed to either function.

When a method returns `Self.Item`, bind `Item` explicitly on the object. This also applies when the result contains the projection inside a tuple or another type. An associated type default supplies a choice for implementers, who may override it. A method that returns the receiver type `Self` itself requires a concrete receiver.

An object reference retains its declared protocol evidence at generic calls.
A receiver of type `&dyn Reading<Item = Int>` can also be passed to `read_static`.
The evidence includes the defining protocol, its exact associated equalities
and inherited bounds with their declared arguments. The compiler preserves
these requirements when loading a compiled library.

Positional protocol arguments in an object annotation, such as
`dyn Policy<Int>`, currently produce `E405`. Named associated type equalities,
such as `dyn Reading<Item = Int>`, describe the supported associated-type
contract.

VBC lowering preserves the complete protocol application when resolving a
receiver through a declared `Deref` implementation or an alias. The object's
hidden `Self` remains scoped to that object; it cannot become a caller's
generic parameter. The frontend limitation above still applies. General
existential opening and arbitrary associated-type results require their own
supported declaration witnesses.

Owning dynamic payloads require a concrete runtime resource descriptor.
The interpreter refuses a missing or unresolved declaration witness with
`generic ownership requires a resolved declaration witness`. Protocol bounds
describe available operations; they do not establish an allocation layout
or destruction plan. An enclosing carrier must retain its own declared
resource contract. Borrowed object method calls, including methods returning
a bound associated type, execute through VBC and retain their contract
after serialization.

An owning `Heap<dyn P>` retains the concrete type used by `Heap.new`.
When the owner goes out of scope, the interpreter and native code run the
destructor for that concrete value, including its owned fields. Passing the
heap to another function transfers the same owner.

### Mutable dynamic references

A direct mutable dynamic reference supports methods declared with `&mut self`.
The selected implementation operates on the concrete receiver's storage.
A method such as `fn measure(&mut self, q: &Quota) -> Int64` can update
the receiver and read `q.amount` from the record supplied by each call.
A mutable object reference can also be forwarded to a generic `&mut T`
parameter whose bound declares the invoked methods.

Mutable references to nominal containers retain their exact type arguments.
For a record `type Carrier<T> is { value: T };`, an `&mut Carrier<Counter>`
cannot become an `&mut Carrier<dyn Reading<Item = Int>>`. Such a reference
would permit replacing the stored `Counter` with a different implementation.
Aliases, explicit casts and function-value conversions preserve this rule.
It applies to managed, checked and unsafe reference tiers.

Whole-value copying through an erased reference still has an unresolved
storage-checking limitation. A generic function that assigns `*destination = *source`
can accept independently erased receivers whose concrete types differ.
Method-dispatch checks and container invariance do not establish correctness of
that operation. Keep the concrete pointee type when copying or replacing a whole
value through a reference.

## Negative bounds

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

Reads "`T` must be `Send` but must _not_ be `Sync`." Useful for
single-owner-per-thread APIs.

## Context protocols

A protocol can be declared as a context:

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

Context protocols can be both **required** by functions (`using
[Logger]`) and **implemented** by types that serve as logger backends.
See **[Context system](/docs/language/context-system)**.

## Coherence (orphan rule)

An implementation `implement P for T` is coherent only if either:
- The cog providing the implementation defines the protocol `P`, or
- The cog providing the implementation defines the type `T`.

Two cogs both providing an `implement P for T` leaves downstream calls
ambiguous, which is what the rule exists to prevent.

Overlapping implementations of the same protocol for the same concrete
type without `@specialize` are rejected with `error<E405>` under default
`strict` mode. A non-overlapping orphan implementation currently emits a
`[coherence]` warning naming the cogs involved and suggesting a newtype
wrapper:

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

Write code as though the orphan rule were strictly enforced — the
newtype wrapper is the portable form.

## Marker protocols

Protocols with no methods that communicate a fact to the type
checker. From `core/base/protocols.vr`:

```verum
type Send  is protocol {};                  // safe to move across threads
type Sync  is protocol {};                  // safe to share across threads
type Copy  is protocol extends Clone {};    // trivial copy semantics
type Sized is protocol {};                  // statically sized
type Unpin is protocol {};                  // can be moved while pinned
```

The compiler auto-derives these where it can prove them; you can opt
out with `!Send`, `!Sync`, etc.
