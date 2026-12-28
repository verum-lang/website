---
sidebar_position: 30
title: Type Properties
description: "Compile-time type metadata via T.size, T.alignment, T.name, and friends."
---

# Type Properties

Verum treats types as first-class values at compile time. Any type
expression carries a set of **properties** — constants that describe
its shape, its identity, and its bounds — accessible with ordinary dot
notation:

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

No parentheses. No intrinsic function. Properties are values attached
to the type itself; the compiler resolves them from the declaration and
its type arguments. Interpreted generic calls retain those arguments as witnesses.

Layout and identity use these properties directly; there are no parallel
`size_of<T>()`, `align_of<T>()`, `stride_of<T>()`, `bits_of<T>()`,
`type_id<T>()` or `type_name<T>()` standard-library functions.
These names are not implicit compiler builtins. A project can declare its own
functions with these names; ordinary signature and argument checks apply.
The `@size_of(T)` and `@align_of(T)` forms are refused: use `T.size` and
`T.alignment`, or `T.stride` when spacing elements in an array.

## The full property set

From the grammar:

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| Property     | Type    | Meaning                                              |
|--------------|---------|------------------------------------------------------|
| `T.size`     | `Int`   | Size of a value of `T` in bytes.                     |
| `T.alignment`| `Int`   | Required alignment in bytes.                         |
| `T.stride`   | `Int`   | Size rounded up to alignment — the stride in an array. |
| `T.min`      | `T`     | Least finite value of a numeric scalar type.        |
| `T.max`      | `T`     | Greatest finite value of a numeric scalar type.     |
| `T.bits`     | `Int`   | Storage width of a numeric type, `Bool` or `Char`.   |
| `T.name`     | `Text`  | The canonical type name as a compile-time string.    |
| `T.id`       | `UInt64` | Checked identity of the complete type within one linked program. |

The compiler resolves properties from declaration metadata. Generic queries
retain their type witnesses until specialization or interpreted execution.
Missing metadata is an error; a property is not a promise that arbitrary
reflection can execute in a constant-expression context.

## Works on any type expression

The applicable properties depend on the resolved type. Layout properties
work on user-defined types as well as primitives.

```verum
// Primitives
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (Unicode scalar value)

// User-defined types
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// Arrays and slices
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// References — compile-time constants for each tier
&Int.size                      // 16  (ThinRef: ptr + generation + caps)
&checked Int.size              // 8   (tier 1: raw pointer)
&unsafe Int.size               // 8   (tier 2: raw pointer)
&[Int].size                    // 32  (FatRef: ThinRef + metadata + offset + reserved)

// Generic types in a polymorphic function
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

An ordinary sum type reserves eight bytes for the variant tag and field count.
Each field of the largest variant adds one eight-byte value slot. A sum with
only unit variants has size eight. A sum whose largest variant carries three
fields has size and stride 32 and alignment eight. Generic payloads occupy
the same slots. These properties exclude the allocation header.

A sum with an explicit unsigned discriminant can use this layout when
every variant carries data. The compiler checks that every tag fits in
the specified width. For example, `@repr(UInt8)` admits ordinals 0 through
255. The payload still begins at the next eight-byte slot. A two-field
variant therefore still needs 24 bytes.

The layout query supports a single `@repr(UInt8)`, `@repr(UInt16)` or
`@repr(UInt32)` directive on such a sum. With a unit variant, an additional
layout directive or an unsupported representation, an explicit tag width
alone cannot establish the size and alignment.

Inside `describe<T>`, each monomorphisation substitutes the concrete
`T` — there is one version per `T` the caller supplies, each with
`T.size` folded to its constant.

## Numeric properties

`T.min` and `T.max` give the least and greatest finite values of a
registered integer or floating-point scalar type. The resolved declaration
supplies the representation, width and signedness. Transparent aliases
preserve those bounds, including all 128 bits of `Int128` and `UInt128`.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

Here `probe` returns `2^128 - 1`. A type named like a numeric type does not
acquire its representation. Implementing `Numeric` alone also does not supply
scalar bounds: records, `Bool` and `Char` cannot use `min` or `max`.
An unsupported concrete query is a compile error.

For floating-point types, `min` is the most negative finite value, and `max`
is the greatest positive finite value. Neither property returns infinity;
`min` does not mean the smallest positive value.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

This returns the finite `Float32` lower bound, approximately `-3.4028235e38`.
The corresponding `Float64` bounds are approximately `-1.7976931348623157e308`
and `1.7976931348623157e308`.

A generic query remains deferred until specialization or interpreted
execution supplies the complete type witness:

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

The specialized `probe` returns `-2^127`. An interpreted call fails if its
witness is missing or resolves to a type without scalar bounds.

`T.bits` describes storage width and is also available for `Bool` and `Char`;
that availability does not give either type numeric extrema.

## Names and identifiers

`T.name` is diagnostic text derived from the resolved declaration. Nominal
types include their module; aliases use the target name, and generic arguments
remain visible. A diagnostic name does not authorize a cast or establish identity.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` identifies a complete resolved type **within one linked program**.
On a record value, `entry.id` reads the declared field with its own type.
Field lookup through a dereferencing owner follows the same rule.
Aliases normalize to their targets. Distinct nominal declarations, generic
arguments, array lengths, and reference mutability or safety tiers remain
distinct. Display names do not establish identity.
The unit type can be used as a generic argument in an identity query.
Identity queries need the linked program's declarations; a standalone meta
evaluator cannot materialize an identity from source spelling.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

Each compact identifier is checked against its complete canonical key. A
collision fails instead of equating two types. Unresolved witnesses, missing
declarations, cyclic aliases and excessive nesting also fail. Callable types
whose metadata omits the full computational contract cannot be identified.

Use identities to compare resolved types inside the program. They are not
stable across builds, separately linked programs or compiler versions; do not
store them as database schema identifiers or network protocol tags. Equality
of two numbers alone does not authorize a cast or replace a checked type witness.

## References, slices, and tuples

Reference types have well-defined sizes per tier:

| Reference form     | Size     | Notes                                   |
|--------------------|----------|-----------------------------------------|
| `&T` (tier 0, sized) | 16 bytes | ThinRef — ptr + generation + capabilities |
| `&T` (tier 0, unsized) | 32 bytes | FatRef — ThinRef + metadata + offset + reserved |
| `&checked T` (tier 1) | 8 bytes | bare pointer |
| `&unsafe T` (tier 2)  | 8 bytes | bare pointer |

A slice `&[T]` always takes the FatRef form (32 bytes).

Tuples are laid out as anonymous records:

```verum
(Int, Bool).size               // 16 — 8 for Int + 1 for Bool + 7 padding
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## Use in refinements and types

Type properties participate in refinement predicates and array
bounds:

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

Because the properties are constant, the SMT solver treats them as
concrete numeric literals during verification.

## Examples

### Arena sizing

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### Reflective debug

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### Compile-time assertion

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## See also

- **[Types](/docs/language/types)** — the type grammar.
- **[Refinement Types](/docs/language/refinement-types)** — using `T.size` in predicates.
- **[`stdlib/mem`](/docs/stdlib/mem)** — memory operations.
- **[Metaprogramming](/docs/language/meta/overview)** — compile-time programming.
