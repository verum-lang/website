---
sidebar_position: 5
title: Dependent Types
description: "Verum documentation: Dependent Types."
---

# Dependent Types

Verum supports full dependent types — types that depend on values.
Practical applications include length-indexed arrays, proof-carrying
APIs, and cubical higher-inductive types.

:::note{title="Standard-library spelling for path types"}
The standard library exports cubical path types from `core.math.hott` under the name **`HottPath`** (with `refl`, `sym`, `trans`, and `transport`). The type checker enforces path types strictly — assigning a `HottPath<Int>(7, 7)` value to an `Int` binding fails with `error<E400>: Type mismatch`:

```verum
mount core.math.hott.{HottPath, refl};

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p: HottPath<Int>(7, 7) = same_value(7);
}
```
:::

## Sigma types (dependent pairs)

```verum
// A vector whose length is carried as the first component of a Sigma pair.
type Vec is n: Int, data: [Int; n];

// Fixed-size arrays `[Int; n]` do not have an in-place `.push` method;
// length-changing operations return a new Sigma pair backed by a fresh array
// or use a dynamic `List<Int>` with a length refinement (`List<Int> { self.len() == n }`).
type RefinedVec is n: Int, data: List<Int> { self.len() == n };

fn push(mut v: RefinedVec, x: Int) -> RefinedVec {
    v.data.push(x);
    (v.n + 1, v.data)
}
```

The syntax `name: Type` in a `type ... is` position introduces a
dependent binding. The second and later components can refer to earlier
names.

## Pi types (dependent functions)

```verum
// A function whose return type depends on its compile-time length parameter.
fn replicate<T, N: meta USize>(x: T) -> [T; N] {
    [x; N]
}

// Consumer
fn main() {
    let xs: [Int; 10] = replicate(0);
    assert_eq(xs[0], 0);
}
```

Fixed-size array types `[T; N]` require a compile-time `meta N: USize` length
parameter so layout and bounds are known statically; for runtime-chosen
lengths, express the invariant on a dynamically sized collection such as
`List<T>{self.len() == n}`.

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

:::caution{title="There is no explicit Pi surface syntax"}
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

The standard library ships these in `core.math.hott` under the name
`HottPath` — spelled `Path` in the conceptual signatures above for readability.
The `@builtin_refl`, `@builtin_sym`, and `@builtin_transport` intrinsics lower
to the `CubicalExtended` VBC opcode family and are type-checked against their
path-equality signatures, so returning or binding a `HottPath` where an unrelated
type such as `Int` is expected is rejected with `error<E400>`.

## Interval type

The built-in cubical interval is declared in `core.math.hott` as
`public type I is @builtin_interval;` (the domain of paths, with endpoints
`i0` and `i1` and a continuous De Morgan algebra structure). Its interval
operations live in `core.math.cubical`:

```verum
mount core.math.hott.I;
type PathLike<A> is fn(i: I) -> A;
// where p(i0) = a and p(i1) = b
```

Primitive operations (`core.math.hott` / `core.math.cubical`):
- `i0, i1` — the endpoints (`core.math.hott` / `core.math.cubical`).
- `meet(i, j)` — minimum (`core.math.cubical`, wrapping `@builtin_interval_meet`).
- `join(i, j)` — maximum (`core.math.cubical`, wrapping `@builtin_interval_join`).
- `rev(i)` — reversal `1 - i` (`core.math.cubical`, wrapping `@builtin_interval_rev`).

## Higher-inductive types

HITs allow you to declare **path constructors** — not just values, but
equalities between them.

`grammar/verum.ebnf` specifies the concise range-endpoint form (`= a..b`),
used in `core/math/hott.vr` for `S1` and `Susp`:

```verum
type S1 is
    | base
    | loop_path() = base..base;          // path from base to base

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;
```

The live parser (`verum_fast_parser`) also accepts a **type-annotation form**
mirroring `HottPath<C>(a, b)` (used for `Pushout` in `core/math/hott.vr`):

```verum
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
meta fn shape_product(dims: &[USize]) -> USize {
    let mut acc: USize = 1;
    for d in dims { acc = acc * *d; }
    acc
}

type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta shape_product(&OldShape) == shape_product(&NewShape)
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
