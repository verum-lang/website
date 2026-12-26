---
sidebar_position: 5
title: Dependent Types
description: "Verum documentation: Dependent Types."
---

# Dependent Types

Verum supports full dependent types — types that depend on values.
Practical applications include length-indexed arrays, proof-carrying
APIs, and cubical higher-inductive types.

:::caution{title="The path-type section is the intended surface, not a working one"}

Σ-types, Π-types and the length-indexed examples
on this page work. The **path / HoTT** block further down has two
problems a reader meets immediately.

**Bringing in the shipped library stops at the type checker.**
`core/math/hott.vr` calls the type `HottPath`, not `Path`:

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**Writing the declarations out yourself compiles and runs — and checks
nothing.** The `@builtin_*` calls do reach real `CubicalExtended`
bytecode, so a program built this way produces a value. The type it
produces, though, unifies with anything:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

That file checks clean, runs, and prints `x=nil` — a path type accepted
where an `Int` was demanded, and delivering nothing. It is not that the
checker cannot see this shape; an ordinary type in the same position is
refused:

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — this block is a counter-example; the refusal IS the point.
```

The refusal goes missing specifically for a type declared through
`@builtin_path`, and the reason is in the type checker rather than in
codegen. `@builtin_*` is an open namespace whose meaning lives at the
stdlib declaration site, so inference gives any name under it a *fresh
type variable* — which unifies with `Int`, with `Wrapped`, with anything
the surrounding signature happens to declare.

Although `@builtin_refl(x)` compiles to its `CubicalExtended` bytecode
arm without emitting `E0410`, inference still assigns `@builtin_*` calls
that fresh type variable — so a mismatched signature such as `let x: Int
= myrefl(7);` is not rejected at type-check time. Treat the type-level
guarantees in the HoTT examples below as design intent until `@builtin_*`
typing is wired to its stdlib declarations.
:::

## Sigma types (dependent pairs)

```verum
// A vector whose length is part of its type.
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

The syntax `name: Type` in a `type ... is` position introduces a
dependent binding. The second and later components can refer to earlier
names.

## Pi types (dependent functions)

```verum
// A function whose return type depends on its argument.
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// Consumer
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Π-types arise naturally from refined types: the return type `[T; n]`
depends on the _value_ `n`, not on a type-level numeral.

### The two surface forms of Π

Verum lets you write a dependent function in two equivalent ways.
Both elaborate to the same core dependent-function (`Π`) type in the
kernel.

**1. Value-dependent `fn` signature** — the everyday form:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. `requires` / `ensures` contract clause** — preferred when the
relation is complex or when you want to relate inputs and outputs
explicitly:

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
```

:::caution{title="There is no explicit `Pi` surface syntax"}
`Π` is the kernel's name for the dependent-function type, not
something you write. `type ReplicateOf<T> is Pi (n: Int) . [T; n];`
is a parse error — the parser stops at the `.`. Write the dependent
function itself, in one of the two forms above, and let it elaborate.

The same applies to the implicit-binder spelling described below:
`Pi { k: K } (m: Map<K, V>) . Maybe<V>` does not parse either.
Implicit parameters are written on the function's own generics. In theorem
signatures elaborated under `verum-source-pi-id/1`, higher-order dependent law
hypotheses can also be written as meta-only rank-2 function types
`fn<i: meta X>() -> E(...)` and instantiated via explicit term application
`law(j)`, matching `forall i: X. ...` under native replay.
:::

### Implicit parameters

A Π-binder written with curly braces is **implicit** — filled in by
inference at the call site, the way Agda and Lean handle them:

In Verum that binder is the function's own generic parameter list —
there is no separate `Pi` spelling to write it in:

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

The caller writes `lookup(my_map)` and the compiler synthesises `K`
and `V` from the argument. Use implicit parameters for
proof-relevant indices that should not clutter the call site.

### Universe of a Π

A Π-type lives in `max(u_domain, u_codomain)` by default, where the
universes are those of the binder and the body. If the body lands in
`Prop`, the Π lands in `Prop` — this is the `imax` rule that makes
propositions impredicative. See [Universes](./universes.md) for the
full story.

### Relationship to refinement types

A refinement `T { P(self) }` is exactly a Σ (dependent pair)
`Σ (x: T) . P(x)` with `P(x) : Prop`. The dual, a refinement on a
function's *output*, is exactly a Π: `Π (x: A) . { y: B | Q(x, y) }`.
Both are written here in mathematical notation, not Verum syntax.
Refinements and dependent types are **two syntaxes for one machinery**.

## Type-level computation

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // shape is checked at the type level
    ...
}
```

Calling `mul` with incompatible shapes is a compile error, not a
runtime panic.

## Path types (cubical)

A `Path<A>(a, b)` is a proof that `a` and `b` are equal as elements of
`A`. Path types are computationally meaningful in Verum — equality
proofs are _data_ you can transport along.

```verum
// Reflexivity: every value is path-equal to itself.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// Symmetry: flip a path.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// Transport along a path: moves a value from one equal type to another.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Like `@builtin_refl` above, `@builtin_sym` and `@builtin_transport` reach their
`CubicalExtended` bytecode arms without `warning<E0410>`, while type inference
currently assigns `@builtin_*` calls a fresh type variable—so treat this block
as the intended surface rather than type-enforced path equality.

The stdlib ships these in `core/math/hott.vr` under the name
`HottPath` — spelled `Path` here for readability, so copy the names
from the library rather than from this block. The `@builtin_*`
intrinsics on the right-hand side really are bound to the
`CubicalExtended` VBC opcode family by the compiler, one arm apiece in
`verum_vbc::codegen::expressions::try_compile_builtin`.

What is *not* yet in place is their TYPE — and the reason is more
specific than "no arm". Inference has a dedicated arm for the whole
`builtin_` prefix, and what that arm returns is a *fresh type variable*:
the name's real type lives at the stdlib declaration site, not in a table
inside the compiler, so bidirectional checking is meant to unify the
variable against the type the surrounding signature declares. A fresh
variable unifies with anything, which is exactly why the signature is
accepted without the body ever contradicting it — see the box at the top
of this page for what that costs you.

## Interval type

The built-in primitive `Interval` (aliased as `I` in `core.math.hott`) is
the domain of paths: it has two endpoints `i0` and `i1` and a continuous
De Morgan algebra structure.

```verum
type PathLike<A> is fn(i: Interval) -> A;
// where p(i0) = a and p(i1) = b
```

Primitive operations:
- `i0, i1` — the endpoints.
- `meet(i, j)` — minimum.
- `join(i, j)` — maximum.
- `rev(i)` — reversal (`1 - i`).

## Higher-inductive types

HITs allow you to declare **path constructors** — not just values, but
equalities between them.

Verum accepts two equivalent spellings for the endpoint metadata on a
path constructor. The range form is concise:

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // path from Base to Base

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

The **type-annotation form** mirrors the mathematical `Path<C>(a, b)`
presentation (and uses `HottPath<...>` in `core/math/hott.vr`, as in
`Pushout`):

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Both forms lower to the same `PathConstructor` metadata on the
variant, and both support unit, tuple, and record payloads on the
constructor. Variant names may be drawn from Verum's keyword space
(`loop`, `merid`, etc.) — variant constructors live in their own
namespace and never collide with reserved identifiers.

Pattern matching on a HIT must handle both point and path constructors
(checked for coherence by the compiler).

## Univalence (computational)

Verum's cubical normaliser implements **computational univalence** —
an equivalence between types becomes a path between them, and
transport along that path behaves operationally.

`ua` is postulated as a Verum axiom (the canonical univalence
postulate) and lives in `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

Because it's an axiom rather than a meta-intrinsic, any use of `ua`
is visible to downstream trusted-boundary tooling. With a concrete
equivalence you can then transport:

```verum
// Now we can transport a value along the equivalence:
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// And the cubical normaliser computes what transport does —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — so there is no runtime proxy; the equivalence is computationally
// eliminated by the cubical reduction rules in
// verum_types::cubical and verum_smt::cubical_tactic.
```

## Proof erasure

Dependent-type machinery is **erased** during the VBC codegen phase.
Path values, univalence applications, and transports become no-ops or
identity operations in the bytecode. The cost model:

- Type-level computation: compile time only.
- Proof terms: compiled to identity functions that the optimiser
  eliminates.
- Dependent pattern matching: same code as ordinary matching.

## When to reach for dependent types

- **Array operations where shape matters**: matrix multiplication,
  tensor reshape, static broadcasting.
- **Protocol invariants**: "this state machine returns to `Idle`
  before it can accept another request".
- **Zero-cost validation**: `Vec` with length in the type means no
  bounds check is ever needed.
- **HoTT-style reasoning**: quotient types, localisations, and algebraic
  structures expressed up to equivalence.

## When not to

- Plain CRUD code. Refinement types usually suffice.
- First-time reading of Verum. Start with refinements, graduate when
  you have a reason.

## Tensors — static and runtime shapes {#tensors-shape-in-the-type}

Verum separates compile-time shape tracking from runtime-shaped
N-dimensional tensor computation across three surfaces:

1. **Language-level CPU tensor literals** (`tensor<D1, D2> Float32 { ... }`) —
   concrete extents are tracked directly by the compiler, flagging
   broadcasting mismatches before execution (see
   **[Tensor types](/docs/language/tensor-types)**).
2. **Compile-time-shaped arrays and matrices** (`[T; N]`, plus
   `StaticVector<T, N>` and `StaticMatrix<T, M, N>` in `core.math.linalg`) —
   dimensions are `meta` parameters (`N: meta USize`), and user code can
   build statically-shaped wrappers parameterised by `Shape: meta [USize]`.
3. **Runtime-shaped N-dimensional tensors** (`core.math.tensor`) —
   `public type Tensor<T> is DynTensor<T>;` takes a single element-type
   parameter and exposes free operations (`matmul`, `transpose`, `permute`,
   `softmax`, `reshape`) that validate shapes dynamically.

A scaled dot-product attention kernel over `core.math.tensor.Tensor<T>`
uses those runtime-shaped free functions:

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // shape [B, H, L, D]
    k: &Tensor<Float>,   // shape [B, H, L, D]
    v: &Tensor<Float>,   // shape [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // softmax on last axis
    matmul(&probs, v)                            // [B, H, L, D]
}
```

When you want shape invariants checked statically across custom rank-N
wrappers, parameterise a wrapper type with canonical `name: meta Type`
syntax and attach `where meta` constraints:

```verum
type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta OldShape.product() == NewShape.product()
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## Worked example — a shape-safe matrix API

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // OK
    // let d = mul(&a, &a);                     // compile error: 4 != 3
}
```

The shape error is a type mismatch, not a runtime `DimensionError`.
See **[Cookbook → shape-safe tensors](/docs/cookbook/shape-safe)**
for `StaticMatrix<T, M, N>` in `core.math.linalg` alongside
runtime-shaped `DynTensor<T>` / `Tensor<T>` in `core.math.tensor`.

## Relation to the trusted kernel

Π, Σ, Path, reflexive `Transport`, and inductive elimination each have
dedicated typing rules in `verum_kernel` (while named `HComp` and `Glue` are
currently refused with `UnsupportedCubical`), and portable `verum-native/1`
certificate replay lives in `verum_proof`. Dependent-type proofs reach the
kernel as `CoreTerm` values with the exact domain / codomain structure
preserved, so the kernel's App rule substitutes arguments into codomains
capture-avoidingly and the Path rule checks endpoint types against the carrier.

The kernel is the **sole** trusted checker — a bug in the cubical
NbE evaluator, the dependent elaborator, or a tactic cannot accept
a false theorem; it can only fail to construct a valid proof term
or fail at the kernel gate.

See **[Architecture → trusted kernel](/docs/architecture/trusted-kernel)**
for the full typing-rule table.

## See also

- **[Cubical & HoTT](/docs/verification/cubical-hott)** — deeper
  treatment of cubical features.
- **[Proofs](/docs/verification/proofs)** — theorem/lemma/proof DSL.
- **[Framework axioms](/docs/verification/framework-axioms)** —
  postulating dependent results from external mathematics
  (Lurie HTT ∞-topos results, Connes reconstruction, etc.) so
  stratified corpora stay audit-able.
- **[Architecture → trusted kernel](/docs/architecture/trusted-kernel)**
  — the LCF-style check loop, portable `verum-native/1` replay, and kernel rule boundaries.
- **[Cookbook → shape-safe tensors](/docs/cookbook/shape-safe)**
- **[Cookbook → calc proofs](/docs/cookbook/calc-proofs)** — writing
  equational proofs with `Path` and the proof DSL.
- **[Verified data structure tutorial](/docs/tutorials/verified-data-structure)**
  — dependent types meet SMT-verified invariants.
