---
sidebar_position: 3
title: Types
description: "Verum documentation: Types."
---

# Types

Verum has a single type-definition form: `type T is ...`. What
follows the `is` determines what kind of type you get.

## Primitives

| Type | Description |
|------|-------------|
| `Bool` | `true` or `false` (1 byte) |
| `Int` | canonical 64-bit signed integer |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | sized signed |
| `UInt8..UInt128` | sized unsigned |
| `ISize`, `USize` | platform-pointer-sized |
| `Float` / `Float64` | canonical 64-bit IEEE 754 |
| `Float32` | 32-bit IEEE 754 — **as declared; see the note below** |
| `Char` | Unicode scalar value (4 bytes, U+0000..U+10FFFF) |
| `Text` | UTF-8 string (heap-backed, in `core.text`) |
| `Byte` | alias for `UInt8` |
| `()` | unit (0 bytes) |
| `!` / `Never` | never (uninhabited bottom) |
| `unknown` | top |

:::warning{title="`Float32` does not narrow at Tier 0"}
Checked on the interpreter. A `Float32` carries the **f64**
bit pattern and dispatches to `Float`'s methods:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 = 0x3FF0000000000000
                                // the f64 encoding; f32's is 1065353216

let y: Float32 = 16777217.0;    // 2^24+1, not representable in f32
print(f"{y}");                  // 16777217 — a real f32 prints 16777216

let small: Float32 = 1e-40;     // subnormal as an f32
print(f"{small.is_normal()}");  // true — the answer for a DOUBLE
```

The annotation is checked and carried through the type system; what is
missing is the runtime width. Every `Float32` method whose answer
differs by width — `to_bits`, `from_bits`, `is_normal`, `is_subnormal`,
and every rounding boundary — answers for 64 bits. Methods that agree at
both widths (`is_finite`, `is_nan`) are correct, which is why this stayed
invisible.
:::

## Empty type

The type `!` has no values. A diverging expression can be used where any
result type is expected; this does not make `!` equal to that type.
Neither `()`, an `unknown` value, nor a record literal can construct it.
Aliases preserve this rule, while the spelling of an unrelated nominal
type grants no special behavior.

`core.math.logic.Void` is an alias of `!`. Its `Proof<P>` record retains
an actual value of `P` as its witness; an arbitrary integer does not prove
an arbitrary proposition.

## Records (product types)

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Record literals:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User   { id: my_id, email: em, age: 28 };
```

A literal must name **every** field the type declares:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

That holds wherever the literal appears and however its head is spelled —
`Point { … }`, `Self { … }` inside an `implement` block, a `let` with or
without a type annotation, a function's return position. It held only
*sometimes* until recently: an annotated binding and every `Self { … }`
were accepted with fields missing, and the omitted slot then read back as
a value of the wrong type — a field declared `Int` printing `0.0`.

Struct update fills the rest from a base, and is the one form that may
name a subset:

```verum
let p2 = Point { x: 3.0, ..p };    // same y as p
```

### Row polymorphism

Record types can be *extensible* — specify some fields, leave the rest
open via a trailing row variable. Row-polymorphic functions work with
any record that has at least the listed fields:

```verum
// Accepts any record with an `x: Int` field, regardless of what else
// it contains. The row variable `r` captures the remaining fields.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r unifies with {y: Int}
get_x(p3d);  // OK — r unifies with {y: Int, z: Int}
```

Multiple known fields + a row variable:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Nested row polymorphism — each inner record can carry its own row
variable:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

A closed record — no row variable — requires an exact match on the
field set; row-polymorphic code is meant to be strictly more permissive.
Note that the open form currently *parses* without *checking*: a record
missing the named fields is accepted today. See
[Row polymorphism](/docs/language/row-polymorphism) for the measured
status.

## Sum types (variants)

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Variants with no data, with named fields, or with tuple payloads are
all supported in the same declaration.

Named variant fields have their own visibility. Exporting a sum type does not
export its private fields. Outside the declaring module, construction requires
access to every field in the selected payload. Patterns may bind visible fields
and omit the rest with `..`; explicitly naming a private field is rejected even
with `_`. Renamed imports and type aliases preserve the original declaration’s
field visibility.

A tuple-payload constructor copies an unrestricted value read from a named
place or explicit dereference. An affine or linear local transfers its
ownership into the payload. A reference payload keeps its reference type and
points to the original value. A freshly computed value becomes the payload
directly.

Native output still has a limitation for record payloads constructed from an
explicit dereference. With `Choice.Value(*borrowed)`, later mutation of the
original record can change the payload.

Constructors are namespaced under the type name:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

A constructor retains its declaring sum type and type arguments. For example,
`Color.Red` has type `Color`; protocol bounds are checked against that declared
type. Constructing a declared case or tuple record can allocate and fail, but
does not invoke a user callback or access external state. It is permitted in a
`pure fn`. Calls that compute the payload retain their own computational
properties; wrapping an asynchronous or impure call in a constructor does not
make that call pure. A function that shadows a constructor name keeps the
function’s own contract.

Distinct sum declarations remain different types even when their cases and
payloads coincide, or one declaration contains all the cases of another. Convert
between them by explicitly constructing the destination cases. A transparent
[alias](#type-aliases) retains the original declaration; inspecting its cases
with pattern matching does not change that identity.

## Tuples

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

The comma constructs a one-element tuple in both the value `(42,)` and the
type `(Int,)`. Parentheses alone group the enclosed expression or type.

A tuple component can name the value used to type a later component. In
`(key: Int, C.at(key))`, the pure method `C.at` selects the type of the
second component. A pair `p` has `p.1: C.at(p.0)`. Destructuring both
components together preserves that relationship. Mixing the first component
of one pair with the second component of another requires evidence that their
indices agree.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

A write to `p.0` or a mutable borrow of it would invalidate `p.1`. Replace
the whole pair when its old payload can be discarded. A raw refinement such
as `(key: Int, Int where |value| value == key)` currently receives a
diagnostic. Use a checked type family for a dependency on an earlier value.

Selecting an affine field from a freshly returned tuple transfers that field
and drops its siblings. For example, `let sender = oneshot<Int>().0;` keeps
the sender. The discarded receiver closes the channel before the next statement.
Calling `sender.send(73)` then returns `Result.Err(73)`.

A declaration such as `type Position is (Int, Int);` introduces a named tuple record. Construct it with `Position(12, 5)`. The expression `(12, 5)` has the anonymous type `(Int, Int)`. Both forms support positional patterns. In a pattern such as `(first, .., last)`, the last binding selects the last declared field, including when the product is nested inside a sum case.

## Arrays and slices

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // fixed-size array
let zeros: [Int; 10] = [0; 10];                // repeated element
let ys: &[Int]       = &xs[..];                // slice (length-carrying reference)
```

`[T; N]` is a **fixed-size** type: `N` is part of it, so `xs.len()` is a
compile-time constant and cannot change under a binding.

A fixed array can call methods declared on slices. For example,
`mac.finalize().to_list()` evaluates a fixed-array digest once and copies
its bytes into the list. A shared receiver can read the original array.
A mutable slice method requires a writable array or a fresh array value.

A parameter of type `[T; _]` leaves the length unspecified and retains the
element type `T`. With `pairs: &[(Int, Bool); _]`, a `for pair in pairs`
loop reads an `Int` from `pair.0` and a `Bool` from `pair.1`.

A reference to an array **unsizes to a slice**. All four spellings below
produce the same length-carrying reference, so a function that takes
`&[T]` accepts an array directly:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // bare reference — unsizes
total(&xs[..]);     // explicit whole-range subslice
total(&xs[1..3]);   // a narrower window: length 2
```

A range on an array, slice or `List<T>` borrows its elements. Both
`xs[1..3]` and `&xs[1..3]` produce a shared `&[T]` over the same two
elements. When `xs` is writable, `&mut xs[1..3]` allows updates to
those elements. The view borrows its backing storage for its lifetime.

Writing through a mutable slice updates the caller's array.

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys is now [0, 10, 20, 30]
```

### Returning an array as a list

For a function or closure with a declared `List<T>` result, a directly
returned packed numeric array can be copied into a new list. The return
allocates list storage and copies each element, so the caller can grow the
result with `push`. An empty array produces an empty list that can also
grow. The copy takes time proportional to the number of elements.

This conversion uses the canonical `List` declaration and its supported
construction operation. A same-named user type, matching generic
arguments or an `ArrayCoercible` marker alone does not authorize it.

This support covers explicit `return` and tail expressions for locally
constructed byte, integer and floating-point arrays. The compiler must be
able to follow the array construction and direct value moves to the return,
including through simple nested blocks. A closure uses its own declared
result type.

Automatic conversion is not established for arbitrary array parameters,
results from other function calls, or values selected across branches and
loops. An array type annotation alone does not establish this conversion.
Returning an existing list preserves list storage; declaring a list type on
an argument, record field or local variable does not enable the same return
conversion at that other location.

### Byte buffers and FFI

An explicitly typed byte-array literal such as the one below creates a
packed buffer containing `N` contiguous bytes. An unannotated `[0; N]` uses
general list storage. Annotating a value returned by a call as `[Byte; N]`
does not itself copy that value into a contiguous byte buffer. Raw byte
access must follow the
[byte-buffer contract](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
for the actual buffer construction and target backend.

```verum
let mut buf: [Byte; 128] = [0; 128];   // packed, ABI-contiguous
let ptr = buf.as_ptr();                 // addresses buf[0], not a header
```

For the packed buffer above, `.as_ptr()` / `.as_mut_ptr()` answer the
address of the first element, whether called on the buffer or a subslice.
Indexing arithmetic holds: the pointer of `&buf[1..]` is exactly one byte past
the pointer of `&buf[..]`.

## Function types

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

Function **types** include:

- an optional `async` marker,
- parameter types,
- return type,
- `using [...]` context clause,
- rank-2 / universal quantification for higher-rank types:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (the caller does _not_
  choose `R` — the function must work for every `R`).

The result of `async fn(A) -> B` is `B`: calling it does not construct an
implicit future. A synchronous callable can satisfy an asynchronous callable
parameter; the reverse requires the synchronous contract to be established.
Neither annotation promises purity. `using [...]` describes runtime context
dependencies, separately from inferred computational properties. Typed error
boundaries belong to function declarations; `throws(E)` is not callable-type
syntax.

## Type aliases

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Aliases are transparent — the compiler treats `UserId` and the
underlying refined `Int` as the same type for unification.

A static call through a type alias retains the selected method’s parameter
types and computational properties. A synchronous callback can call the
same synchronous method through either spelling. A payload constructor
reached through an alias also checks the computations in its arguments.

A generic factory can return a record holding a callback. For example,
`Rule<Int>.new(even)` can store the named function `even` in a
`Rule<Int>`. A factory that stores a borrowed argument also carries its
lifetime into the returned record.

The language scope includes the low-level aliases `Epoch` (`Int`), `u32`
(`UInt32`), and `RawPtr` (`*mut Int`). Declared type parameters, local type
declarations, and explicitly mounted types can shadow these names. Qualified
archive declarations retain their owner instead of replacing a language alias
through a matching short name.

The VBC ABI representation of a raw pointer is opaque. Its layout alone does
not establish ownership or a typed copy/destruction witness. Source field
metadata retains a semantic type only when every component has a declared
representation; see
`crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

> **Note:** Top-level type definitions use `is`, not `=`. The `=` form is
> reserved for **associated-type bindings inside `implement` / `protocol`
> blocks** (e.g. `type Item = WatchEvent<T>;` inside an
> `implement Iterator for Watch { … }`). See the
> [Grammar reference — Type definitions](../reference/grammar-ebnf.md#2-4-type-definitions-unified-is-syntax)
> for the full rules.

## Newtypes

A newtype is a distinct nominal type over a single payload:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` is NOT assignable to `Fahrenheit` without a conversion.
```

Newtypes use their payload's runtime representation. Value copies and
structural cleanup follow the payload's declared ownership rules; an affine
or linear payload does not become copyable. See
[copying owned values](./references.md#copying-owned-values).

Typed destruction currently rejects an explicit `Drop` implementation on a
transparent newtype. It does not bypass the declared destructor by silently
dropping only the payload.

## Unit type

```verum
type Marker is ();
let m: Marker = Marker;
```

An ordinary named unit type has size and stride zero and an alignment of one byte.
A generic unit type has the same layout for every type argument.

## Existential (opaque) types

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

The caller sees _some_ type implementing `Iterator<Item = Int>` without
the concrete type leaking into the signature.

## Dynamic (protocol) objects

```verum
let shapes: List<dyn Drawable> = [Circle(1.0), Square(2.0)];
```

`dyn P` is a runtime-polymorphic pointer. `List<T>` is constructed
from a literal array with the canonical `[a, b, c]` syntax — no
`list!` macro, no `List.from_array`; the compiler coerces the
array literal at the let-binding boundary. See
**[Protocols](/docs/language/protocols)** for when to prefer a generic bound.

## Generics

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Bounds are written with `:` and combined with `+`. Negative bounds
use `!`:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

See **[Generics](/docs/language/generics)** for full type-parameter syntax.

## Refinement types (preview)

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Covered in **[Refinement types](/docs/language/refinement-types)**.

## Dependent types (preview)

```verum
// Sigma type — length-indexed vector
type Vec is n: Int, data: [Int; n];

// Path type constructor (cubical HoTT): the type of paths
// from `a` to `b` in carrier `A`.
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Covered in **[Dependent types](/docs/language/dependent-types)**.

## Where clauses

Constraints that are more natural at the end:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Affine types

```verum
type affine Resource is { handle: Int, ... };
// A `Resource` value must be used exactly zero or one times — never
// duplicated. The compiler enforces this.
```

## Capability-restricted types

CBGR references carry a monotonically-attenuating capability set
drawn from the eight bits `READ | WRITE | EXECUTE | DELEGATE |
REVOKE | BORROWED | MUTABLE | NO_ESCAPE`. A capability-restricted
reference declares which subset it carries:

```verum
type DatabaseReadOnly is Database with [READ];
type DatabaseFull     is Database with [READ, WRITE];

fn analyse(db: Database with [READ]) -> Stats { ... }
```

A capability set restricts which methods are callable on the value;
reducing the set (`db.readonly()`) is always allowed, but expanding
it is not — the compiler enforces monotonic attenuation across every
conversion. See
**[architecture → CBGR internals](/docs/architecture/cbgr-internals#capability-bits)**
for the full 8-bit table.
