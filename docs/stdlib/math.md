---
sidebar_position: 1
title: math
description: Layered mathematics stack — libm, linalg, calculus, tensors, autodiff, NN, SSM, agents, pure math.
status: partial
status_detail: "Interpreter conformance tests pass for core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), while scientific-computing (including advanced, autodiff, checked, complex, internal, tensor), neural/SSM/agent, pure-mathematics and ∞-topos (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology), and foundational-framework subtrees (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) carry partial interpreter coverage; native AOT parity is tracked separately."
---

# `core.math` — Mathematics

`core.math` is Verum's layered mathematics library: a 10-layer
scientific-computing stack alongside a pure-mathematics, ∞-topos, and
foundational-framework branch. It is libm-free — every scalar,
transcendental, and linear-algebra routine is implemented in Verum on
top of CPU intrinsics.

- **Ring layers** (`core/rings.toml`):
  - **Ring 2 (`data`)**: core mathematical stack (`core.math` and
    `core.math.frameworks.msfs.key_symbols`).
  - **Ring 3 (`runtime`)**: runtime- and vector-bridging submodules
    (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Ring 5 (`domain`)**: external framework-axiom catalogues and
    self-recognition (`core.math.frameworks`, `core.math.foundations`).
- **Mount paths:** `core.math` re-exports commonly used items from
  Layers 0–7, or import individual submodules directly (such as
  `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`,
  `core.math.coding`, `core.math.hott`, or `core.math.frameworks`).
- **When to choose `core.math` vs alternatives:** use `core.math.simple`
  for convenience tensor/training helpers, `core.math.advanced` for
  explicit tiling, buffers, and custom CPU kernels, `core.simd` for raw
  portable SIMD lanes, and `core.random` for scalar pseudorandom or
  cryptographically secure random generation.

## Choosing a `core.math` domain {#choosing-a-math-domain}

| Workload | Start with | Ring | Typical entry points |
|---|---|---|---|
| Scalar math, integer arithmetic, big integers, bitvectors | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, Euclidean/floor/ceil division |
| Vectors, matrices, decompositions, numerical calculus | `linalg`, `calculus`, `complex` | Ring 2 | Matrix ops, transpose, numerical integration/differentiation |
| Tensors, automatic differentiation, neural nets, SSMs | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, forward/reverse autodiff, layers |
| Distributed collectives & vector PRNG | `distributed`, `random_vec` | Ring 3 | Collective metadata, splittable vector RNG |
| Pure math, HoTT/cubical, ∞-topos & framework axioms | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | Paths, fibrations, epistemic theories, OWL 2 FS |

## Quick start {#quick-start}

Mount a focused submodule directly—here `core.math.integers` for Euclidean/floor division and number-theoretic operations:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Module status {#module-status}

Each audited `core.math.*` module tracks conformance in `core-tests/math/`
under the [shared status convention](./status-convention.md#status-keywords):

| Module | Status | Conformance suite |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — `DivMode` variants, Euclidean/floor/ceil division, GCD/LCM, and modular arithmetic |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — `RandomKey` construction and splittable PRNG key operations |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` and agent state primitives |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — `BigUint` arbitrary-precision unsigned arithmetic |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — fixed-width bitvector constructors and operations |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — matrix transpose and linear-algebra data surface |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — observational type theory `OttType` surface |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — MSFS stratification `Stratum` variants and tags |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — byte spans, integer carriers, storage ownership, casts, strided views, and bounds on interpreter and AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — bit-exact comparisons for `exp`, `exp2`, `expm1`, `ln`, and `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — forward/reverse automatic differentiation subset |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — collective communication types and metadata |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — signed extrema, ties, and magnitudes under interpreter and AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` and checked/saturating `Int64` operations |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — finite categories, objects, morphisms, and composition lookup |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — differentiable carriers, GPU descriptors, neural `Module` protocol, RAG/guardrail/SSM primitives, and vector PRNG |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Pure-mathematics, ∞-topos, and categorical suites in [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) covering algebraic/topological/analytic structures, HoTT/cubical paths, cohesive modalities, Kan extensions, Day convolution, quantum-logic density matrices, simplicial/model/∞-category/∞-topos protocols, Giry sigma-algebras, synthetic differential geometry, and epistemic/Diakrisis/MSFS carrier witnesses |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Framework-axiom carrier suites in [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) covering catastrophe classification, epistemic tags, OWL 2 FS sorts/counts, canonical framework registry uniqueness, and categorical/geometric witness protocols |

## Layer overview

Flat submodules in `core/math/` are single `.vr` files (no trailing
`/`); only `frameworks/`, `foundations/`, `rich_s/`, and
`s_definable/` are subdirectories.

```text
Layer 9  Agents, guardrails & RAG              agent  guardrails  rag
Layer 8  State-space models & distributed      ssm  distributed (Ring 3)
Layer 7  Neural networks                       nn
Layer 6  Automatic differentiation             differentiable  autodiff
Layer 5  GPU / accelerator                     gpu
Layer 4  Tensor system                         tensor
Layer 3  Numerical analysis & vector random    calculus  random_vec (Ring 3)  (scalar PRNG: core.random.deterministic)
Layer 2  Linear algebra (BLAS-style)           linalg
Layer 1  Scalar math                           constants  elementary  hyperbolic  special
Layer 0  Foundation                            ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Pure mathematics:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**∞-Topos foundations:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Foundational & framework packages:** subdirectories `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, plus top-level Diakrisis and
MSFS modules (`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`,
`syn_mod`, `syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**Others:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Layer 0 — Foundation

### `math.ieee754`

The decomposition functions return records with three public fields. `sign`
is true for a negative sign bit. `exponent` is the unsigned biased exponent
field. `mantissa` contains the stored fraction bits. The corresponding
composition function accepts the record type shown below.

| Format | Decompose | Record | Compose |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` and `classify_f32` distinguish zero, subnormal, normal,
infinite and NaN values. The module also provides the corresponding
predicates, plus `signbit` and `copysign`. For binary64, `next_up`
and `next_down` return the adjacent representable value in the chosen
direction. `ulp_distance` counts representable steps, treats both
signed zeros as equal and returns `UInt64.MAX` if either input is NaN.

The intrinsic `core.intrinsics.conversion.f64_from_bits` reinterprets a
`UInt64` as binary64. Native bitcasts and serialized float constants
preserve all 64 bits, including NaN payloads.

Interpreter registers preserve every finite value, infinity and signalling
NaN. For a quiet NaN, the sign and the low 48 fraction bits always survive.
The upper three payload bits (fraction bits 50 through 48) determine which
quiet NaNs fit exactly. A positive quiet NaN fits when these bits are zero.
A negative quiet NaN fits for values zero through six. For either remaining
case, an explicit bitcast or a float constant load reports the register
limit. Arithmetic results, floats imported from a script or foreign call, and
floats read from packed storage may already have these three bits cleared
when `f64_to_bits` observes the value.

### `math.ieee754_deterministic`

The module exports `sqrt(x: Float) -> Float` and
`sqrtf(x: Float32) -> Float32`. Both preserve the sign of zero.
They return positive infinity for positive infinity and NaN for negative
nonzero inputs. The interpreter and native code use a square root at the
declared precision.

`hypot(x, y)` and `hypotf(x, y)` compute the length of a two-dimensional
vector. If either component is infinite, the result is positive infinity
even when the other component is NaN. Two zero components give positive
zero.

`cbrt(x)` and `cbrtf(x)` compute the real cube root. They preserve the
sign of zero and infinity and accept negative finite inputs.

These four functions operate on the integer significands and round once
to the nearest representable result, choosing the even significand in a
tie. The names ending in `f` take and return `Float32`. The other two
use `Float` (binary64).

The natural exponential `exp(x)` computes *e* raised to *x*. The base-two
exponential `exp2(x)` computes two raised to *x*. Both use binary64.
The corresponding binary32 functions are `expf(x)` and `exp2f(x)`.
All four return one for either sign of zero, zero for negative infinity
and positive infinity for positive infinity. NaN inputs produce NaN.

Use `expm1(x)` for *e* raised to *x* minus one, or `expm1f(x)` for
binary32. These functions subtract one before rounding. This preserves
small results near zero, where rounding the exponential first can give
exactly one. Both preserve the sign of zero. Negative infinity maps to
−1, positive infinity to positive infinity and NaN to NaN.

The implementation bounds the result with integer arithmetic. For the
natural exponential, it first encloses the remainder after subtracting a
multiple of ln(2). It increases precision until both endpoints round to
the same value, including for subnormal results. If the precision budget
runs out before the endpoints agree, the operation panics.

The remaining trigonometric (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`,
`atan2`), hyperbolic (`sinh`, `cosh`, `tanh`), logarithmic (`ln`, `log2`,
`log10`, `ln1p`), and power (`pow`) functions — along with their binary32 `*f`
counterparts — are likewise implemented in pure Verum in
`core/math/ieee754_deterministic.vr`, using adaptive fixed-point enclosures
built solely on the registered `sqrt_f64`/`sqrt_f32` and
`f{32,64}_{to,from}_bits` intrinsics. For faster general-purpose transcendental
functions without strict bit-exact rounding, see `core.math.libm` or
`core.math.elementary`.

### `math.integers`

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory provides mod_pow
```

`gcd`, `gcd_binary` and `lcm` return nonnegative signed integers. They
panic if the result exceeds `Int.MAX`. The checked forms `try_gcd` and
`try_lcm` return `Maybe<Int>`. For example, `try_gcd(Int.MIN, -12)`
returns `Some(4)`, and `lcm(0, Int.MIN)` returns zero.

`gcd_magnitude(a, b)` returns the exact divisor as `UInt64`. It is also
available as `core.math.number_theory.gcd`. For `(Int.MIN, 0)` the divisor
is 9223372036854775808. To compute a least common multiple with a
`UInt64` result, use `try_lcm_magnitude(a, b)`. It returns `None` once the
product exceeds `UInt64.MAX`.

`core.math.number_theory.prime_factors` factors the magnitude and repeats
each prime according to its multiplicity. For `Int.MIN` it returns 63 twos.
`IntFraction.try_new(p, q)` reduces both components before testing their
signed ranges. It returns `None` for a zero denominator or a reduced
fraction that cannot have a positive denominator with both components in
`Int`.

### `math.bits`

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked`

Overflow-safe arithmetic wrappers (thin layer over intrinsics, but
using refinement types to document invariants).

### `math.big_uint`

Arbitrary-precision unsigned integers (`BigUint`) stored as normalized
little-endian `List<UInt32>` limbs with no trailing zero limbs
(`BigUint.zero()` has zero limbs). Built for public-key RSA/DH
verification and modular arithmetic where fixed 64-bit integers are
insufficient.

| Item | Signature | Semantics |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Additive and multiplicative identities |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Construct from a 64-bit unsigned integer |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Decode big-endian wire bytes (strips leading zero bytes) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Encode big-endian with zero left-padding to `target_len`; returns `Maybe.None` if negative or too small to fit `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` iff `self` has no limbs |
| `BigUint.bit_len` | `fn(&self) -> Int` | Position of highest set bit (`0` for zero) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Three-way comparison (`-1`, `0`, `+1`) and value equality |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Exact unsigned addition |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Returns `Maybe.None` on underflow (`a < b`) |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Schoolbook `O(n · m)` limb multiplication |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Normalized base-`2^32` long division (Algorithm D); returns `BigUint.zero()` if `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Logical left shift by `n` bits |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Right-to-left binary square-and-multiply reducing modulo `modulus` at each step |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="Not constant-time"}
`core.math.big_uint` performs variable-time schoolbook multiplication
and branch-dependent modular exponentiation. It is appropriate for
public-key verification and public exponents, not for secret-key
signing or decryption over sensitive exponents.
:::

### `math.libm`

Pure-Verum scalar math library (`sin`, `cos`, `exp`, `log`, `pow`, etc.)
implemented on top of the bit-level primitives above with zero C library
dependency. `core.math.libm.atan` and `atan2` use a short polynomial series
near `|x| = 1`; prefer `core.math.elementary` for range-reduced `atan`/`atan2`
or `core.math.ieee754_deterministic` for correctly rounded results.

---

## Layer 1 — Scalar math

### Complex multiplication

`core.math.complex.Complex<T>` supports `left * right` when the components
implement `Copy` and addition, subtraction and multiplication each return
`T`. For example, `Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` equals
`Complex<Int>.new(-7, 22)`.

For components that implement `Clone`, `left.product(&right)` borrows both
operands and multiplies their cloned components. Keep the operands alive if
the component type can borrow from a clone's receiver. `left.scale(&factor)`
multiplies both components by a borrowed scalar of type `T`.

:::note{title="Scalar math behaviour and precision"}

The recorded `core.math.elementary` controls use nonzero inputs to
distinguish the selected function from a default-valued result:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Every one is the right number. The remaining departures are ordinary
precision, not a wrong callee: `exp`, `expm1` and `log` land around nine
significant digits, which is this stack's pure-Verum implementation
rather than the platform's libm.

`atan` uses range reduction to preserve its `(−π/2, π/2)` range and
avoid the slow convergence of a short Taylor series near `|x| = 1`.
Recorded comparisons give:

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

The recorded maximum error over `[−40, 40]` is `1.65e-10`; this is a
bounded numerical control, not a guarantee over all floating-point inputs.
`atan2` uses the same implementation.

**Three `atan` implementations.** `core.math.elementary.atan` / `atan2` uses
range reduction and achieves about `1.65e-10` accuracy (`atan(1.0) ≈ 0.7853981636`);
`core.math.libm.atan` / `atan2` evaluates a short Taylor series near
`|x| = 1` (`atan(1.0) ≈ 0.7543`); and `core.math.ieee754_deterministic.atan` /
`atan2` uses adaptive fixed-point enclosures for correctly rounded binary64
results (`atan(1.0) = 0.7853981633974483`). A bare `mount core.math.*` resolves
to `core.math.elementary`; name the module explicitly when strict rounding
matters.

`core.math.elementary.asin` and `acos` take values in `[−1, 1]` and
return radians. At `0.5` the results are π/6 and π/3 to floating-point
precision. Near `1`, `acos` computes the small angle directly.
For an input whose range is unknown, `asin_safe` and `acos_safe`
return `None` for NaN or a value outside the interval.
:::

### `math.constants`

Fundamental binary64/binary32 constants and refinement type aliases for
mathematical domains:

| Symbol | Definition / Value | Domain or role |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | `Float` constants | Circular, exponential, and golden-ratio constants (plus `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | `Float` IEEE 754 constants | Binary64 special values and limits (plus `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` for `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Open interval `(0, 1)` (`Probability` aliases `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Closed interval `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Principal angle `[-π, π)` in radians |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Non-negative angle `[0, 2π)` in radians |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Correlation coefficient `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Non-negative integer, positive integer, and positive matrix dimension |

### `math.elementary`

```verum
// Trigonometry
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Exponentials & logs
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Powers & roots
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Rounding
floor / ceil / round / rint / trunc / fract

// Min/max/clamp
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Fused operations
fma(a, b, c)                            // (a*b + c) with single rounding
lerp(a, b, t)                            // linear interpolation
inverse_lerp(a, b, x) -> Float           // where x sits in [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // remap x from [lo1, hi1] to [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Safe variants — return Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic`

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Pure-Verum hyperbolic and inverse-hyperbolic functions built on `core.math.elementary`
(`exp`, `log`, `sqrt`).

### `math.special`

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Pure-Verum special functions (Lanczos / Stirling approximations and series
expansions) built on `core.math.elementary`.

---

## Layer 2 — Linear algebra

### `math.linalg`

`Matrix.from_data(data, rows, cols)` takes a row-major list. Both dimensions must
be nonnegative, their product must fit in `Int`, and the list must have that
many elements. An empty list can represent a matrix with zero rows or zero
columns. `get(row, col)` and `set(row, col, value)` require both coordinates to
be within their own axis. An out-of-bounds coordinate panics.

`transpose()` exchanges the row and column counts, including when either is
zero. `matmul()` on an `m` by `k` matrix and a `k` by `n` matrix returns an
`m` by `n` matrix in row-major order. When `k` is zero, every output entry
is the additive identity. `matvec()` follows the same rule for each output row.

`Vector.get(i)` and `Matrix.get(row, col)` return the element by value.
Both panic on an out-of-bounds index. Their `@noescape &self` receiver
limits the shared borrow of the container to the call. Any references
stored in the returned element keep their original lifetimes.

`Vector.get_ref(i)` and `Matrix.get_ref(row, col)` return a shared reference to
the stored element. Both check each index, including its lower bound. Use
these accessors to inspect an affine element through its owner.
For a copyable element, `Vector.get_or(i, default)` returns the element when
the index is in bounds and the supplied value otherwise.

`clone()` on either container requires `T: Clone` and calls the element's
clone implementation. `Vector.swap(&mut other)` exchanges the backing lists
of equal-length vectors. `Matrix.swap_rows(i, j)` exchanges the two rows in
place. Both swaps also support elements without a clone implementation.

`gemv` accepts `Transpose.NoTrans`, `Transpose.Trans` and `Transpose.ConjTrans`.
For a matrix with `m` rows and `n` columns, a transposed multiplication reads
`m` input elements and updates `n` output elements. A shape mismatch panics.

`gemm` computes `C = α op(A) op(B) + β C`. The two transpose flags
independently select the original matrix, its transpose or its complex
conjugate transpose. The inner dimensions must agree, and `C` must have
the resulting row and column counts. With an empty inner dimension, the
operation scales `C` by `β`.

`trsm` overwrites `B` with the solution of `op(A) X = α B` on the left
or `X op(A) = α B` on the right. The triangle flag describes the stored
square matrix `A` before transposition. `DiagonalType.Unit` treats its
diagonal as ones.

`syrk` updates the selected triangle of a square output with
`α A Aᵀ + β C` or `α Aᵀ A + β C`. The opposite triangle keeps its
original entries. This symmetric product uses ordinary transpose even when
the caller supplies `Transpose.ConjTrans`.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` and `Matrix<T>` have runtime dimensions. `StaticVector<T, N>`
and `StaticMatrix<T, M, N>` carry their positive dimensions as `meta USize`
parameters. `StaticMatrix.from_rows` takes exactly `M` rows of `N` elements.
Calling `into_rows()` consumes the matrix and returns the rows in their
original order.
The VBC interpreter supports extracting these fixed rows. Native compilation
of a program that extracts and indexes them can stop while proving the
storage of the returned array across control flow.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Level 1 (vector ops)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // index of max |element|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Level 2 (matrix-vector)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // triangular solve
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // symmetric rank-1

// Level 3 (matrix-matrix)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Decompositions
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Solvers
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` selects a pivot by magnitude in each column. `T` is the
matrix element type and `R` is the real type returned by its norm. Use
`lu_solve` with the same square factor for successive right-hand sides.
An exact zero on the diagonal of the upper factor causes `lu_solve` to panic.
`solve<T, R>` returns `Maybe.None` for a singular square matrix. `inverse<T, R>`
solves for every column of the inverse with one LU factorization and also
returns `Maybe.None` for a singular matrix.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` factors a symmetric positive definite square matrix using its
lower triangle. A nonpositive pivot returns `Maybe.None`. Pass the factor
to `cholesky_solve` to solve another system with the same matrix.

For a real matrix with at least as many rows as columns, `qr_solve` uses its
Householder QR factorization to solve least squares. For full column rank,
the residual is orthogonal to the columns of the input. If a diagonal entry
of the triangular factor has magnitude at most machine epsilon, `qr_solve`
sets that solution component to zero.

For a finite real matrix with `m` rows and `n` columns, `svd(&a).into_factors()`
returns `(u, values, vt)`. With `k = min(m, n)`, `u` has `k` orthonormal
columns, `values` contains `k` nonnegative singular values in descending
order, and `vt` is the full `n` by `n` transposed right factor. Multiplying
`u`, the diagonal of `values`, and the first `k` rows of `vt` reconstructs `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` returns `Maybe.Some` of the ratio of the largest to the smallest
singular value. An empty spectrum or a zero smallest singular value yields
`Maybe.None`. `cond(&a)` panics on an empty spectrum. For a singular matrix,
it divides one by zero in the scalar type. `Float` and `Float32` return
positive infinity. `rank(&a, tol)` counts singular values strictly above the
nonnegative absolute tolerance. The columns of `null_space(&a, tol)` form an
orthonormal basis for the corresponding right null space.

For a finite symmetric square matrix, `eigh(&a).into_eigenpairs()` returns
the eigenvalues in descending order and a matrix whose columns are their
corresponding eigenvectors. An asymmetric input triggers an assertion.
`into_eigenvalues()` consumes the same decomposition and returns only its
eigenvalues as a `List<T>`.

For a finite real square matrix, `schur(&a).into_factors()` returns `(t, z)`.
The orthogonal columns of `z` satisfy `a z = z t`. The diagonal of `t`
contains real one-by-one blocks and two-by-two blocks for conjugate pairs.
`eig(&a).into_parts()` returns parallel vectors of real and imaginary parts
in block order. Each conjugate pair lists its positive imaginary part first.
The Schur iteration panics if it reaches its iteration limit.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` starts with the normalized all-ones
vector. It stops when the Euclidean norm of `a v − λ v` is at most `tol`
or the iteration budget runs out. `inverse_iteration(&a, sigma, max_iter, tol)`
reuses the factorization of `a − sigma I`. Successive unit vectors that differ
only by sign represent the same direction. A singular shifted solve panics.

---

## Layer 3 — Numerical analysis & random

### `math.calculus`

```verum
// Differentiation
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // second derivative, O(h²)
diff_central_5pt(f, x, h) -> Float           // 5-point stencil, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // central difference with optimal_h
richardson(f, x, h, order: USize) -> Float   // order in 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Integration
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // requires positive even n
simpson38(f, a, b, n: USize) -> Float        // requires positive n divisible by 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2-, 3-, or 5-point (defaults to 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// ODE solvers — system dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Root finding
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // carries the last approximation

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // explicit derivative df
newton(f, x0, tol, max_iter: USize) -> RootResult               // derivative-free (central diff)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Optimisation
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

Note the distinction between `newton` and `newton_raphson`: `newton` is
derivative-free and approximates `f'(x)` via central differences using
`optimal_h(x)`, whereas `newton_raphson` accepts an analytical
derivative `df`. Every root finder returns `RootResult` (`Found(x)` or
`NoConvergence(last)`), and every optimizer returns `OptimResult`
(carrying the final point `x`, objective value `f_val`, convergence
flag `converged`, and `iterations`).

### Random sampling (`core.random.deterministic`) {#mathrandom}

Deterministic pseudorandom generators and scalar/list distributions
live in `core.random.deterministic` (Ring 1.5). Vector-valued samplers
that return or borrow `core.math.linalg.Vector<Float>` live separately
in `core.math.random_vec` (Ring 3, documented below).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// RAW GENERATORS — a stream of bits, nothing else.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // two words: seed and stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// SAMPLING — `Rng` is a RECORD holding a key, and it owns the
// stateful distribution methods. The raw generators above do NOT have these.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```

```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="Key-taking scalar and list samplers in core.random.deterministic"}
`Rng` is a stateful wrapper around `RandomKey` (`{ high: UInt64, low: UInt64 }`),
while raw generators such as `XorShift128` and `PCG` are separate types.
Stateless key-taking free functions in `core.random.deterministic`
include `uniform_01`, `uniform`, `uniform_int`, `uniform_int_range`,
`normal_01`, `normal`, `truncated_normal`, `exponential`, `bernoulli`,
`bernoulli_vec` (returns `List<Bool>`), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement`, and
`choice_without_replacement`.

`Vector<Float>` samplers — including `categorical`, `categorical_logits`,
`multinomial`, and `*_vec` vector generators — live in
`core.math.random_vec`, not `core.random.deterministic`.
:::

### Vector samplers (`core.math.random_vec`, Ring 3)

`core.math.random_vec` bridges `core.random.deterministic.RandomKey`
(Ring 1.5) and `core.math.linalg.Vector<Float>` (Ring 2), so it is
placed in **Ring 3 (`runtime`)** to preserve strict downward ring
dependencies. Every function splits the supplied `RandomKey` into
independent per-element subkeys via `key.split_n(...)`.

| Function | Signature | Semantics |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Sample `n` independent values in `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Sample `n` independent values in `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Sample `n` standard normal values `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Sample `n` normal values `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Sample `n` exponential draws with rate `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Sample one category index in `0..probs.len()` from normalized probabilities |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Numerically stable Gumbel-max sampling from unnormalized log-probabilities |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Draw `n` independent categorical samples and return per-category counts |

---

## Layer 4 — Tensor system

A `DynTensor<T>` has an element type and a shape determined at runtime.
`Tensor<T>` and `RuntimeShapedTensor<T>` are aliases for the same type.
A `DynTensor<USize>` can carry indices, and a `DynTensor<Bool>` can carry
the predicates produced by an element-wise comparison. Pass that mask to
`where_tensor(&mask, &x, &y)` to select an element from `x` at each true
position and from `y` at each false position. All three tensors must have the
same shape and device. The result retains the shape and element type of `x`.
On CPU, `ge(&scores, &zero)` includes scores equal to zero. For scores
`[-1, 3, 0, -2]`, the mask selects the second and third values from `x`
and the first and fourth from `y`. Each operand uses its own strides.

Shape queries use the same interface for every element type. `rank()` and
`ndim()` give the number of axes. `dim(axis)` reads the length of one axis
and requires `axis < rank()`. Arithmetic functions declare their own
requirements. For example, `tensor_sqrt` requires a `RealField` element.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

The compiler accepts a rank query on an index tensor. Applying
`tensor_sqrt` to that tensor produces a bound error at the call.
The same distinction holds for functions generic over the element type.

`core.math.tensor.Device.from_device_id(id)` converts a registry identifier
to `Maybe<Device>`. The CPU identifier yields `Maybe.Some(Device.CPU)`. An indexed GPU preserves its index. A TPU identifier yields `Maybe.None`.
`Device.current()` reads this placement from the supplied `ComputeDevice`.
Two CPU placements compare equal. Two GPU placements compare equal when their
device indices match. A CPU placement and a GPU placement compare unequal.
`core.math.simple.device()` reads the registry's default placement. Both
report an unsupported placement if the selected identifier cannot be represented.

The `core.math.simple` constructors `zeros`, `ones`, `full`, `arange`,
`linspace`, `eye` and `tensor` require the caller's `ComputeDevice`.
`layer_norm(shape)` uses the same context to create scale and bias tensors.
`rms_norm(width)` uses it to create the scale tensor.
The sampling functions `rand` and `randn`, and the layer constructors
`linear` and `linear_no_bias`, require both `Random` and `ComputeDevice`.
A caller can declare these contexts in its signature or provide them
before the call. For example, the following declarations type-check.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` accepts signed axis lengths. One `-1` requests
the unique length that preserves the input element count. For 24 elements,
`[2, -1, 3]` resolves to `[2, 4, 3]`. An empty shape describes one
scalar. For an empty tensor, `[3, -1]` resolves to `[3, 0]`, while
`[0, -1]` leaves the inferred axis ambiguous. The shape calculation
rejects multiple inferred axes, other negative lengths, a product that
exceeds `USize` and a change in element count.

Filled tensors use the CPU storage selected by the caller's `ComputeDevice`.
`full<Float>` stores 64-bit values and `full<Float32>` stores 32-bit values.
`zeros_like`, `ones_like` and `full_like` allocate on the input tensor's
device with its shape. An empty shape contains one scalar. A zero-length
axis makes the tensor empty and preserves the other axis lengths. The CPU
storage supports up to eight axes. A request to fill on a GPU fails
before allocation.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

With a CPU provider, `make_sheet().get(&[1, 2])` reads `-3.5` and the other
five coordinates retain `7.25`. The CPU factories `eye`, `arange` and
`linspace` expose the shape and element type of their computed storage.
For example, `eye(2)` has shape `[2, 2]`, with ones on its diagonal.

`core.math.tensor.mm` multiplies two rank-two tensors. For example,
`[[1, -2, 3], [4, 0, -1]]` times `[[2, 1], [-1, 3], [0, 2]]`
yields `[[4, 1], [8, 2]]`. `bmm` pairs matrices in two rank-three tensors
with equal batch sizes. `matmul` broadcasts leading batch dimensions and
contracts the last axis of the left operand with the matrix row axis of
the right operand. Singleton batch axes can expand independently.
Two vectors produce a scalar dot product. A vector paired with a matrix
produces a vector. An empty contraction produces zeros. Incompatible
contraction or batch dimensions raise an error.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` counts elements in the logical order of `source`. The offset selects the first element. Shape `[2, 2]`, strides `[3, -1]` and offset `2` select indices `[[2, 1], [5, 4]]`. The view retains the base tensor. Call `to_tensor()` to materialize the selected values.

`core.math.advanced.tensor_with_buffer` borrows a writable slice without copying its elements. With shape `[2, 2]` and strides `[3, 1]`, the two rows occupy positions `0, 1` and `3, 4`. The element at position `2` stays untouched. Keep the view returned by `write` for the next access. For a reversed row order, use `HostTensorView<Float>.at_offset` with strides `[-3, 1]` and origin `3`. Writable axes must have disjoint spans.

`core.math.internal.tensor_debug_info` takes a snapshot of a `DynTensor`. Its `id` identifies the result within the runtime. `storage_size` counts allocated payload bytes, which can differ from the logical element count times the size of the element type.

For two CPU matrices, set `PrecisionMode` to `MatrixFloat32` for `Float32` elements or `MatrixFloat64` for `Float`. Both modes round to nearest, with ties to even, and preserve subnormal values. `core.math.advanced.matmul_precise` uses tiles of size 32 along each axis. `matmul_tiled` takes three positive tile sizes and requires a CPU `ComputeDevice`. Both reject mismatched element types and the `Float16`, `BFloat16` and `TensorFloat32` modes.

In `core.math.advanced`, `CpuStream.new(DeviceId.cpu(), initial, tasks)` takes ownership of a batch of `CpuTask` values. `record_event(&work, 2)` marks the point after two tasks without running them. Keep the stream returned by `wait_event(work, &event)`. The call runs tasks up to that point without repeating completed tasks. `stream_synchronize` runs the rest and returns the stream. `with_stream` runs the remaining tasks and passes the final state to a callback. The stream rejects events from another batch and cannot submit work to a GPU.

To register a CPU kernel in `core.math.advanced`, keep the new `KernelRegistry<T>` that `register_kernel` returns on success. The original registry stays unchanged. `core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` looks up the exact name and borrows the input tensors. It accepts CPU tensors of type `Float` or `Float32` and checks the target’s SIMD support and input count before running either callback. The shape callback runs first. If the kernel returns a different rank or axis length, the call returns `KernelError.ShapeMismatch`.

For an index tensor `indices: DynTensor<USize>`, `indices.cast<Float32>()` preserves the shape and rounds each integer directly to binary32. For example, `16777217` becomes `16777216`. Keep the original index tensor for exact lookups.

### Reductions and classification

In VBC, `core.math.simple.sum`, `mean`, `min` and `max` reduce the whole
tensor to a scalar. `sum_dim` and `mean_dim` remove the selected axis and
keep the remaining axes in order. A negative axis counts from the end.
For a tensor containing the integers from 0 through 23 in shape
`[2, 3, 4]`, the sum along axis 1 has shape `[2, 4]` and its element
at `[1, 2]` is 54. `core.math.tensor.sum_keepdim` preserves that axis
with length one. An axis outside the tensor's rank raises an error.
On the macOS native backend, an axis reduction on shape `[2, 3]` can
produce a one-element tensor where three column sums are required.

In VBC, `core.math.tensor.softmax` and `log_softmax` normalize each lane
along the selected axis. Rows are independent when the axis is `-1`.
For logits `[[1000, 1001], [1000, 999]]`, the first row has probabilities
`[0.26894142, 0.73105858]`. Along axis `0`, the first column has
probabilities `[0.5, 0.5]`. Both functions preserve the tensor's shape and
element type. Native softmax normalizes all elements together rather than per
axis.

`core.math.tensor.one_hot<Float32>(labels, 3)` turns a `DynTensor<USize>`
containing `[2, 0, 1]` into the three rows `[0, 0, 1]`, `[1, 0, 0]` and
`[0, 1, 0]` in VBC. `one_hot<Float>` produces double-precision entries.
Labels must form a rank-one tensor, the class count must be positive, and
each label must be smaller than that count. An empty label vector yields
shape `[0, classes]`. The native one-hot operation raises an error.

`core.math.tensor.accuracy` counts equal elements in tensors of the same
shape. `top_k_accuracy` accepts scores of shape `[rows, classes]` and
one class index per row, which can come from `argmax_axis`. When scores
tie, the lower class index ranks first. Class indices must be in range,
and `k` must be between one and the number of classes. For signed scores
and labels, `true_positives`, `false_positives` and `false_negatives`
use values greater than zero as the positive class.

In VBC with a CPU compute provider, `bernoulli<Float>(shape, p)` takes one
uniform draw from the active `Random` provider per element. A draw below
`p` yields 1.0, and a draw equal to or above `p` yields 0.0. The accepted
range for `p` is 0 through 1 inclusive. For logits of shape
`[rows, classes]`, `categorical_sample<Float>(&logits)` draws once per
logit and returns one integer class index for each row.



---

## Layer 5 — GPU

`get_registry()` discovers devices on its first call and returns a shared
snapshot. The CPU occupies index zero. `get_registry().get_device(DeviceId.cpu())` returns
its processor information, and `select_device(DeviceSelector.ByIndex(i))`
returns `None` for an index beyond the registry. In the default interpreter,
allocations and copies on `DeviceId.cpu()` use host memory. Physical GPU
enumeration through this registry is unavailable for Metal, CUDA, ROCm and
Vulkan.

| Operation | Result |
|---|---|
| `get_registry().device_count()` | Number of registered devices, including the CPU |
| `GPUBuffer.allocate(count, device)` | Owned storage for `count` elements of the declared buffer type |
| `to_device(&values[..], device)` | Owned buffer containing the elements of the host slice |
| `to_host(&buffer)` | A new `List<T>` in the original element order |
| `buffer.free()` | Consumes the buffer and releases its allocation |
| `parallel_devices(&ids[..], &data[..], f)` | Applies `f(device, &element)` in device order and returns the results in a list |

Transfers accept machine-sized integers, 8-, 16-, 32- and 64-bit integers,
`Float32` and `Float`. They check the element type and byte count before
copying. An empty numeric slice yields an empty buffer and reads back as
an empty list. Device mapping requires at least one input element per requested
device.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` advances a `DevicePtr<T>` by `n` elements. The
original handle keeps its address. Advancing by three elements moves three
bytes for `UInt8` and six bytes for `UInt16`. The byte offset must fit in
`ISize`. The result must stay in the same allocation or point one past its
end. Only an in-bounds pointer can be dereferenced.

`MemorySpace` describes placement, and `PinnedBuffer<T>` identifies a pinned
host range. The kernel API declares `launch(config, kernel, args)` and
`device_synchronize()`. Its stream, event and graph types are `GpuStream`,
`GpuEvent` and `CudaGraph`.

See [`simd.gpu`](/docs/stdlib/simd#gpu-simd-gpu) and
[`intrinsics → gpu`](/docs/stdlib/intrinsics#gpu) for device-side
intrinsics.

---

## Layer 6 — Automatic differentiation

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Picks ForwardMode when output_dim > input_dim, else ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Gradients
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Vector-Jacobian products
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Higher-order
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // Hessian-vector product
gnvp(f, &x, &v) -> Vector<Float>            // Gauss–Newton product

// Control
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Memory
core.math.autodiff.checkpoint(f, x)         // mark the active gradient tape
recompute(values)
```

`ComputeGraph.new()` creates an empty graph. The `record_op` method records dependencies in operand order. External inputs contribute no edge. Using a computed value twice adds two edges. Reusing an output ID or using an input as the output returns an error without changing the graph. Recording alone does not compute gradients.

`core.math.autodiff.TensorTape` records CPU operations explicitly. Call `watch(&w)` on each leaf. Use `apply` for `Add`, `Sub`, `Mul`, `Div`, `Neg` and a full `Sum`. For a custom operation, call `register_vjp` and `apply_custom` on the same tape. `backward(&loss)` requires a recorded loss with one element. `get_grad(&w)` returns a gradient only for leaves that contributed to the loss.

To average gradients over two steps, use `accumulated_backward(&first, 2, false)`, call `watch` again on the same weights, record the second graph and call `accumulated_backward(&second, 2, true)`. Only the final step makes the local mean available. For `w = 3` and losses `w²` and `4w`, the gradient is `(6 + 4) / 2 = 5`. Start a new tape for the next batch.

### Recording scopes

`GradientScope.no_grad()` suspends recording on the current tape. `GradientScope.enable_grad()` can resume recording inside a `no_grad` scope. `GradientScope.inference_mode()` keeps recording suspended through nested calls to `enable_grad`. Dropping the guard restores the enclosing mode. A checked exception restores the mode that was active on entry to the recovery block's `try` expression.

Recording follows the active computation and does not require an `AutodiffContext` provider. `with_no_grad(f)` and `with_inference(f)` hold the corresponding guard while `f` runs. Starting a derivative while recording is suspended reports an error. A scalar calculation performed while recording is suspended still contributes its value to the result and contributes zero to its derivative.

### Checkpoint positions

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` returns
layer positions in increasing order. An empty sequence has no positions. For a
nonempty sequence, position zero represents the initial input. The budget limits
how many additional positions the schedule keeps. Nine layers with one extra
slot give `[0, 5]`. With eight slots, square-root spacing gives `[0, 3, 6]`.

### Tensor checkpoints

In the bytecode interpreter, `core.math.advanced.checkpoint(segment, inputs)`
runs a tensor segment once. Its `GradientCheckpoint` owns the segment and its
input tensors. Call `value()` for the forward result and `pullback(seed)` for
a list of input gradients in input order. Each pullback recomputes the segment.
Implement `CheckpointSegment.forward` so that replay produces the same result
from the saved inputs. Its `pullback` receives those inputs, the recomputed
output and the incoming gradient. Supply the vector–Jacobian product for your
operation. The seed must match the output’s shape and device, and each returned
gradient must match its input.

For the square of 3, a seed of −2 gives the gradient −12.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

For a sequence of unary segments, `optimal_checkpoint(layers, input)` keeps
the input at each block boundary. Each block contains up to
`ceil(sqrt(layers.len()))` layers. A backward pass visits the blocks in
reverse order, recomputes the outputs of each block, and applies the segment
pullbacks from last to first. An empty sequence returns the input and passes
the seed through. The separately qualified `core.math.autodiff.checkpoint`
marks the active gradient tape in the interpreter. Use the tensor API above
when a backward pass needs to replay a supplied segment.

### Mixed-precision loss scaling

`core.math.advanced.MixedPrecisionContext.with_scale(s)` takes a positive,
finite `Float`. `scale_loss` applies that scale before rounding the result to
the tensor’s storage precision. For example, with scale 4 a stored Float32
gradient of −10 unscales to −2.5. `unscale_and_check(&mut grads)` updates
every tensor in the list, including strided views. It returns `false` when
any result is infinite or NaN. That step halves the scale and resets the
growth counter. After 2,000 consecutive finite steps the scale doubles.
An update keeps the previous scale if the new value would underflow to zero
or overflow to infinity.

### Hessians of scalar functions

`hessian(f)(&point)` evaluates the callback once and returns a square
`Matrix<Float>` in row-major order. Each input coordinate has its own
derivative, including coordinates with equal values. An empty point gives
a zero-by-zero matrix. The callback takes a shared `Vector<Float>` and
returns a finite `Float`. Use `point.get_or(i, 0.0)` to read a coordinate.

`hvp(f, &point, &direction)` computes the Hessian times a direction in one
directional pass. It takes one finite direction component per input coordinate.
For `f(x, y) = x³ + 2xy + xy²` at `(-2, 3)`, the Hessian rows are
`[-12, 8]` and `[8, -4]`. The direction `(2, -3)` gives `(-48, 28)`.

Both operations differentiate the scalar instructions reached by the callback.
They reject a nonfinite input coordinate and report an error if the callback
stores a differentiated coordinate in a record field.

### Scalar forward-mode derivatives

`jvp(f, x, direction)` returns a `JVPResult`. Call `primal()` to borrow the
value of `f(x)` and `tangent()` to borrow the directional derivative. The
callback runs once. For the square of 3, a direction of −2 gives a primal
value of 9 and a tangent of −12. A zero direction gives a zero tangent.
For a function that always returns 3, the tangent is zero even when its
input also equals 3.

The interpreter and the macOS native backend support these `Float`
polynomials, including a callback that captures an independent coefficient.
A nested gradient recording raises a higher-order differentiation error.
Passing a record with its own `Differentiable` implementation raises an
unsupported-carrier error during scalar forward differentiation.

### Scalar gradients in the interpreter

`grad(f)` returns a derivative function. `value_and_grad(f)` returns a function
that evaluates the primal once and returns both its value and its derivative.
The input type for these synchronous functions implements `Differentiable` and
`Copy`. A `Copy` witness ensures that retiring the input cannot run a user
destructor. The general `vjp` and `jvp` interfaces take a `Differentiable` input.
Their scalar tape executes `Float` arithmetic in the interpreter.

For `f(x) = (x − 2)⁴ + x`, `value_and_grad(f)(4.0)` gives `(20.0, 33.0)`,
and `value_and_grad(f)(-1.0)` gives `(80.0, -107.0)`.

`grad_argnums(f, positions)` takes a callback with one positional argument.
Selecting `[0]` returns a list containing that argument’s cotangent. Selecting
`[]` evaluates the callback once and returns an empty list. A repeated position
or an index outside the callback’s parameter list raises an error when the
transform is constructed.

`jacobian` and `gnvp` take a callback of type `fn(&Vector<Float>) ->
Vector<Float>`. Their inputs and derivatives are vectors. Executing these
products on nonempty vectors requires aggregate recording, which the scalar
interpreter tape does not support.

`vjp(f, x)` evaluates `f` once. The result keeps its primal value and recorded
operations. Call `primal()` to borrow that value and `pullback(seed)` to
multiply the derivative by a cotangent seed. Each pullback starts with the
supplied seed, so you can reuse a result after differentiating another input.

For `f(x) = x³ − 4x + 1`, the primal at 2 is 1 and the derivative is 8.
A seed of −0.5 gives −4. At −1 the primal is 4 and the derivative is −1.
A seed of 3 then gives −3. The interpreter retains the recorded scalar tape
after the result goes out of scope, so repeated recordings can grow memory.

In the interpreter, each scalar recording can hold up to 65,536 tensor nodes. The input, intermediate
results and any separately recorded operands count toward this limit. If the
tape cannot store another operation, the interpreter rejects that derivative.
A new recording starts with its own capacity.

During scalar `Float` gradient recording, a selected numeric source method
contributes the arithmetic executed by its body. The receiver and explicit
arguments retain their gradient connections across the call, as does the
returned scalar. This covers direct values and local references passed to a
by-value `self`. Reference receivers whose gradient-tape origin cannot be
recovered produce an unsupported-gradient error.
A builtin derivative rule for a name such as `sin` applies when that builtin
operation executes. A source method with that name follows its own body.

This interpreter behavior does not establish tensor or native
differentiation, or validate the separate compiler transformation for
`@differentiable` functions. See [autodiff compilation](/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Scaled dot-product attention

`core.math.autodiff.memory_efficient_attention(q, k, v)` takes queries
of shape `[B,H,Q,D]`, keys of shape `[B,H,K,D]` and values of shape
`[B,H,K,V]`. Its output has shape `[B,H,Q,V]`. All three tensors
share a device. Each batch and head computes its own softmax over the
keys with a scale of `1 / sqrt(D)`. The feature width must be positive,
and a nonempty query sequence needs at least one key.

`memory_efficient_attention_pullback(q, k, v, dy)` accepts a cotangent
with the output shape and returns the three input gradients in query,
key and value order. The pullback recomputes one row of attention weights
at a time. Both functions support CPU `Float` and `Float32` tensors in
the interpreter. Call the tensor pullback directly for this operation.

For one batch and one head, queries `[0, ln(3)]` and keys `[0, 1]`
give row probabilities `[1/2, 1/2]` and `[1/4, 3/4]`. With values
`[[2, -1], [6, 3]]`, the output is `[[4, 1], [5, 2]]`. An output
cotangent of `[[2, -1], [-3, 2]]` gives query gradients `[1, -0.75]`.

### Tangent values and scalar coefficients

`core.math.differentiable` defines `Differentiable` and `AutodiffScalar`.
Both are available through `core.math` and `core.math.autodiff`.
Call `primal.zero_tangent()` for an additive identity. A vector keeps its
length, a matrix keeps its row and column counts, and a dynamic tensor uses
the primal tensor's shape and device.

`Float`, `Vector<Float>` and `Matrix<Float>` implement `Differentiable`.
Their tangents have the same type as the primal. `scale_tangent` multiplies
each element by the supplied coefficient and returns the scaled tangent.
Dynamic tensors implement the protocol for elements satisfying
`AutodiffScalar`, which extends `RealField` with
`from_float(value: Float) -> Self`.

The `Float` conversion preserves the coefficient. The `Float32`
conversion rounds to binary32. For example, 16777217 converts to
16777216 as `Float32` and stays 16777217 as `Float`. These conversions
let tensor rules express a constant in the element type.
The standalone scalar implementation of `Differentiable` is for `Float`.
User-defined records can implement the protocol directly.
`@derive(Differentiable)` reports warning `W0507` because the compiler
has no generator for that protocol.

---

## Layer 7 — Neural networks

Choose a forward contract by the dependencies the layer needs. `Module<In, Out>` has a context-free `forward(&self, input: In) -> Out`. `StochasticModule<In, Out>` declares `using [Random, ComputeDevice]` on the same operation. Import `Random` from `core.context.random` and `ComputeDevice` from `core.math.gpu`. Both protocols expose `parameters()` and `parameters_mut()` for borrowing the tensor weights.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` and the normalization layers implement `Module`. Their constructors can require a device or random initialization even when their forward pass is context-free. `Dropout`, `MultiHeadAttention`, `FeedForward` and `TransformerBlock` implement `StochasticModule`. The attention and transformer blocks take `AttentionInput(input, mask)`. For a state-space model containing attention, use the stochastic bound when calling `Jamba`, `JambaLayer` or `MoETransformerBlock`.

`Dropout.new(p)` accepts `0 ≤ p < 1` and starts in training mode. `eval()` switches it to inference. Inference and training with `p == 0` return the input unchanged and make zero random draws. With positive `p`, the forward operation samples a mask and scales retained elements by `1 / (1 - p)`. A call to an injected `Random` provider implemented with ordinary record methods can also fail at runtime when selecting the provider method.

Use `Parameterized.params()` and `params_mut()` for parameter records with gradient state. `Parameter.from_tensor(data)` takes an existing float tensor. `Parameter.new(shape)` creates zeros and requires `ComputeDevice`. An optimizer receives the mutable parameter references in `step` and `zero_grad`. Both `SGD.simple(lr)` and `AdamW.new(lr, weight_decay)` support reading and changing the learning rate through `Optimizer`.

`core.math.simple.train` accepts a model implementing both `Trainable<SimpleTensor, SimpleTensor>` and `Parameterized`. Implement `zero_grad` to clear the model's gradients and `backward` to accumulate the supplied derivative in its parameters. Each nonempty batch supplies one integer class index per row of logits. The training loop clears gradients, runs the model's forward and backward passes, then passes `params_mut()` to `AdamW.step`. The optimizer keeps its moments across epochs in the same call to `train`. An empty epoch leaves the weights unchanged.

For example, consider a two-class model that adds one bias per class to zero inputs. Start both biases at `1.0` and train on class `1`, once per epoch. On the CPU VBC interpreter, two epochs at the built-in learning rate `0.001` and weight decay `0.01` give biases of approximately `0.9979800363` and `1.0019799639`. The reported loss falls from `0.6931` to `0.6921`.

In training mode, `BatchNorm.new(channels).forward(input)` keeps axis 1 for channels and computes each channel’s mean and population variance across the batch and all spatial axes. The output has the same shape as the input. With the initial scale of one and offset of zero, a channel with constant input produces zeros.

| Operation | Inputs |
| --- | --- |
| `Linear.new` | Input width, output width, bias flag |
| `Embedding.new` | Vocabulary size, embedding width |
| `Conv2d.new` | Input channels, output channels, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Shape slice / width / feature count |
| `MultiHeadAttention.new` | Embedding width, head count, dropout probability |
| `FeedForward.new` | Width, hidden width, dropout probability, activation |
| `TransformerBlock.new` | Width, head count, hidden width, dropout probability |
| `RoPE.new` | Positive even width and positive frequency base |
| `SGD.new` | Learning rate, momentum, weight decay |
| `CosineScheduler.new` | Initial rate, minimum rate, warmup steps, total steps |
| `LinearWarmup` | `target_lr` and `warmup_steps` |
| `cross_entropy_loss` | Float logits `[batch, classes]` and integer class indices `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Prediction and target tensors |
| `clip_grad_norm` | Mutable parameter list and nonnegative maximum norm |

The activation functions include `relu`, `gelu`, `silu`, `sigmoid`, `softmax_axis` and `softplus`.

---

## Layer 8 — SSM & distributed

### `math.ssm` — state-space models

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed`

In the bytecode interpreter, `DataParallel<M, I, O>.new(model, devices)` configures a clonable `Module<DynTensor<I>, DynTensor<O>>` to process a row batch. `I` and `O` default to `Float`. Pass a nonempty slice of `Device.CPU` entries. On one CPU entry, `forward` calls the original model once. With multiple entries it visits the nonempty shards in order, giving each a model clone. Shard sizes differ by at most one row, with the extra rows assigned to the first shards. For example, five rows and two entries produce batches of three and two. The outputs are concatenated along axis zero in input order. An empty batch goes through the original model once.

`parameters()` and `parameters_mut()` expose the original model’s weights. Changes made there are visible to clones created by the next `forward`. GPU entries are rejected when constructing the wrapper. On macOS, native compilation of a multi-replica forward can stop before execution when the compiler cannot determine the storage of a packed array across branches.

`ProcessGroup.world()` reads the launched worker's `WORLD_SIZE` and `RANK`,
or Open MPI's `OMPI_COMM_WORLD_SIZE` and `OMPI_COMM_WORLD_RANK`. Each pair
must be supplied together. If both pairs exist, their sizes and ranks must
agree. With neither pair, a process has rank zero in a world of one.
`ProcessGroup.from_ranks(ranks)` takes a nonempty ordered list of distinct
world ranks. Its `rank()` is the caller's position in that list. A caller
outside the group cannot participate. [Worker environment](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Open MPI environment](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

In a singleton group, reductions preserve the supplied values. `all_gather`
and `gather` add a leading axis of length one. `broadcast` and `gather`
identify their source or destination by world rank. A collective that
requires a second process reports that inter-process transport is unavailable.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
splits output features across the group. With gathering disabled each rank
returns its own output columns. `RowParallelLinear.new(in_features,
out_features, group, input_is_parallel)` splits input features. Both
constructors require `Random` and `ComputeDevice`, and the partitioned
feature count must divide evenly by the group size. `with_bias()` adds a
zero-initialized trainable bias. `parameters_mut()` exposes the local weight
matrix followed by its optional bias.

`RowParallelLinear.local_contribution(input)` computes the local product
before summation or bias. For full input `[1, 2, 3, 4]` and local weight
rows `[1, 2]` and `[3, 4]`, the two contributions are `5` and `25`.
With `input_is_parallel` enabled, pass only this rank's input features.
A complete row-parallel `forward` sums the contributions and adds the bias
once. It requires the group collective, as does a gathered column-parallel
`forward`.

`DistributedDataParallel` takes a model and a process group.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` takes an ordered
list of unary `CheckpointSegment<T>` stages and their world ranks. For the
local `OneFOneBSchedule`, `forward_backward_1f1b(inputs, &objective)` runs
each microbatch through every stage, applies the scalar objective, then calls
each stage’s `pullback` in reverse order. A remote placement fails before the
first stage runs. The other schedule variants have no executor.

The objective is a unary `CheckpointSegment<T>` whose output has one element.
Its pullback receives a seed of `1 / num_microbatches`. The returned
`PipelineStep<T>` exposes the mean loss through `mean_loss()` and one input
gradient per microbatch, in input order, through `input_gradients()`. For
inputs `2` and `−1`, stages `x²` and `3x + 1`, and a squared objective, the
mean loss is `92.5` and the input gradients are `156` and `−24`.

`FSDP<M, In, Out>` wraps a `Module<In, Out>`. The input and output types
default to `DynTensor<Float>`. In a singleton group, each parameter and its
gradient retain their original shapes and values. Calls to `parameters_mut()`
change the model used by the next `forward`. `NoShard` and `ShardGradOp` can
run a replicated forward locally. With several participants, `FullShard`
requires a parameter exchange and `reduce_scatter_grads()` requires a
gradient exchange. Requesting either exchange or configuring mixed precision
produces an error before a model call or parameter update.

`ActorMesh.spawn(dims, init, capacity)` creates local actors and bounded FIFO mailboxes. The launcher supports one host. It calls `init(rank)` once per logical GPU and pipeline slot in rank order. For example, `MeshDims.new(1, 2, 2)` creates four actors with ranks 0 through 3. Use `mesh.state_at(rank)` to read an actor’s current state.

Call `mesh.broadcast(message)` with a clonable message of the actor type. Its `List<Bool>` records whether each mailbox accepted the message in rank order. A full or closed mailbox returns `false`. Calling `mesh.process_one(rank)` delivers the oldest message to that actor and returns its optional reply. An empty mailbox reports `TryRecvError.Empty` while open and `TryRecvError.Disconnected` after closing.

`mesh.slice_mesh(selector)` selects ranks along the host, GPU, and pipeline axes. Two overlapping selections address the same actors. Pass the original mesh to a selection’s `broadcast`, `process_one`, or `close` method. For a mesh with two GPUs and two pipeline slots, selecting GPU 1 and all pipeline slots targets ranks 2 and 3.

`RdmaRef<T>.from_local(value, actor)` transfers ownership to the transport. Supply a trusted `RdmaContext` with a unique domain ID and implement `RdmaPayload` for the value type. Each region token identifies a single generation of a registration. `fetch` and `write` check the domain and liveness before transfer. A registration can expire after `is_valid()`, so the provider must recheck the owner and generation when it reads or writes. The standard library supplies no hardware RDMA driver.

---

## Layer 9 — Agents, RAG, guardrails

### `math.agent`

`StructuredOutputPrompt<T>` takes a system message and supplies the JSON
Schema returned by `T.json_schema()`. Implement `JsonSchemaType` and
`TryFrom<JsonValue, Error = AgentParseError>` on the result type. Examples
passed to `add_example` use `core.encoding.json.JsonValue`.
`parse_response` accepts a complete JSON document or a fenced JSON answer,
rejects duplicate object keys and propagates the result type’s conversion
error. A syntax error carries its byte offset in the response.

`FunctionCall.parse_arguments<T>()` reads one complete JSON document from the call. Implement `TryFrom<JsonValue, Error = AgentParseError>` on `T` to validate the decoded arguments. Trailing text, Markdown fences, and values rejected by the conversion return an error.

`PromptTemplate<Params>` uses the text values supplied by `Params.to_map()`. For a template such as `é {name}, {name}`, rendering with the name `Ada` produces `é Ada, Ada`. Rendering preserves unknown placeholders and braces inside replacement values. Use `validate(&params)` to check that each placeholder has a supplied value.

`Agent.think(&mut self, observation: Text)` returns a `Text` response.
`Agent.act(&mut self, action: Text)` returns `Result<JsonValue, Error>`. Its success value uses `core.encoding.json.JsonValue`.
Both methods receive an owned request, which a stateful agent can save
after a call returns.

Register a `Tool` with `LLMAgent.with_tool(tool)` or `ReActAgent.with_tool(tool)` and use the returned agent. `Tool.execute` receives a shared `Map<Text, JsonValue>` and returns `Result<JsonValue, Error>`. A tool that adds a label’s character count to a number receives the text `é,к` and the integer `7` from `score(label="é,к", count=7)`, and can return `JsonValue.JsonInt(10)`. The JSON form `{"name":"score","arguments":{"label":"x","count":3}}` passes the same argument types. An unknown tool or a malformed named argument returns an error.

A successful tool call adds its JSON result to the conversation. A ReAct run presents that result to the model as its next observation, or presents the error when a tool fails. A final answer ends the loop. Exhausting `with_max_iterations(n)` returns an error. Replacing a tool under the same name preserves the tool in any other agent that still owns it. Consecutive direct `act` calls on the same registered `LLMAgent` can report a stored-reference diagnostic during type checking.

An `LLMAgent` includes the system prompt and earlier turns when it generates a response. `generate(&prompt)` reads the conversation history. `think(observation)` also saves the user message and the assistant’s response as one turn. Calling `reset()` clears the turns and preserves the system prompt.

`with_max_tokens(n)` limits each response to `n` generated tokens. A zero budget skips the model call. With a positive budget, the tokenizer must supply a nonempty prefix. The model receives the complete prefix at each step and supplies logits shaped `[1, prefix length, vocabulary]`. Generation stops before adding EOS (token ID 2) to the response.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` accepts
separate implementations of `Guardrail`. For example, an input
`LengthGuardrail.max_only(3).with_truncation()` passes `"écl"` to the
agent for the observation `"éclair"`. The output rule checks the response
from `think`. A blocked action returns an error before `act` reaches the
underlying agent.

`GuardedAgent<A>` defaults both policy types to `GuardrailChain`. A
chain that owns heterogeneous rules raises a runtime error
when it releases an erased rule. Repeated mutable calls on an agent with
these chains can also produce a stored-reference diagnostic during
type checking. Concrete rule types preserve their ownership information.

`LlmTokenizer.encode(&text)` returns a `List<U32>`, and `decode(tokens)` takes a `&[U32]`. To feed token IDs to a model, build a CPU tensor with `DynTensor.from_indices(values, shape)`. The input values are a row-major `&[USize]` and their count must equal the product of the dimensions. `to_indices()` returns the exact integer values in row-major order.

`SpeculativeDecoder.new(draft, target, k)` takes two causal models implementing `Module<DynTensor<USize>, DynTensor<Float>>`. Pass a nonempty CPU token tensor shaped `[1, length]` to `generate_step(&ids)`. Each model receives a complete prefix and returns logits shaped `[1, prefix length, vocabulary]`. The draft proposes `k` greedy tokens. A single target call checks the proposals against the predictions from the preceding input positions.

The result is a pair containing the emitted `List<U32>` and its length. At the first disagreement, the list ends with the target's correction. If all proposals match, the list includes one additional target token. A budget of zero calls the target once and returns one token.

`ContinuousBatcher.new(model, max_batch_size)` accepts a positive batch size. Submit token IDs and a generation budget with `add_request` and keep the returned request ID. Each `step()` admits queued requests in arrival order, makes one model call for the active requests that need tokens, and returns completed `(id, tokens)` pairs. A request completes at its token budget or on EOS (token ID 2). A zero-budget request returns an empty list. A positive budget requires a nonempty prefix.

The model receives a right-padded CPU tensor shaped `[batch, time]` and returns logits shaped `[batch, time, vocabulary]`. The scheduler takes each prediction at the final token of that request. A step containing only zero-budget requests skips the model call.

In the interpreter, `sample_top_p(logits, p)` treats the elements of a nonempty `DynTensor<Float>` as one distribution. It sorts token probabilities from highest to lowest, keeps the shortest prefix whose probabilities sum to at least `p`, and samples within that prefix. The returned `U32` is the index in logical row-major order. At zero probability mass, the sampler selects the most likely token. An empty tensor or a `p` outside `[0, 1]` raises an error. The native backend lowers this operation to argmax for every `p`.

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` builds an inference layer from a `Linear` and preserves its optional bias. Each output row of the weight matrix gets its own scale and zero point. Both supported code widths, 4 and 8 bits, use signed-byte storage. On the interpreter, `forward` accepts an input vector or a batch of vectors whose last dimension is the input width.

`CallableTool<Params, Output>` parses one JSON document and calls the supplied function when `Params.try_from` accepts its value. Implement `JsonSchemaType` and `TryFrom<JsonValue, Error = AgentParseError>` on the parameter type, and `Into<JsonValue>` on the output type. For example, a tool that doubles a nonnegative integer returns `JsonValue.JsonInt(14)` for the argument text `7`. Malformed JSON and values rejected by the parameter type produce an error.

`FunctionCallingAgent.with_tool(tool)` registers an `ExecutableTool`. Its schema supplies the name, description and parameter schema sent to the model. `generate_with_tools(messages)` accepts a model response with a `tool_calls` array. Each entry supplies an ID, a name and a JSON argument value. For example, this response calls two arithmetic tools in order.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

When `offset` adds three and `scale` multiplies by three, the next model input contains `5` under `first` and `12` under `second`. Tool errors also carry their call ID. The model can then return its final text. A batch that exceeds the remaining budget runs zero calls. A missing argument or empty batch returns an error. `ToolChoice.Required` requires an initial call, `Specific(name)` checks the whole batch against that name, and `None` skips tool dispatch.

`FunctionCallResult.success(id, value).to_message_content()` returns `MessageContent.FunctionResultContent`. Its public `name` field contains the call ID and its public `content` field contains the JSON text of the result.

`MemoryStore.new(model, dimension)` takes an embedding model that returns one finite, nonzero vector of the specified dimension for each text. `add(content, metadata)` stores one entry. `add_batch(contents, metadata_list)` pairs each text with the metadata map at the same position and requires equally long lists.

`retrieve(&query, k)` returns up to `k` pairs of text and cosine similarity, ordered by score with earlier entries first on ties. An empty store or a zero limit returns an empty list without invoking the model. `remove(predicate)` removes each entry whose metadata satisfies the predicate.

### `math.guardrails`

Use `ClassificationResult.new()` to create an empty result. Call
`set_score(label, score)` to record or replace a confidence between 0 and 1
inclusive. `get(&label)` returns `Maybe<Float>`. A missing label returns
`Maybe.None`. A score of zero returns `Maybe.Some(0.0)`.
`exceeds_threshold(&label, threshold)` accepts equality and returns `false`
for a missing label.

| API | Purpose |
|---|---|
| `ContentClassifier.new(model)` | Wrap a model with the default category thresholds. |
| `Guardrail` | Protocol for checking input and output text. |
| `PIIFilter.with_patterns(patterns, replacement)` | Use caller-supplied redaction patterns and replacement text. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Check topic scores against the configured lists. |
| `GuardrailChain.new(mode)` | Assemble input and output checks under a `GuardrailMode`. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Attach separate checks to the agent's input and output. |

### `math.rag`

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight defaults to 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` accepts a borrowed slice of documents. A caller can
build a local `List<Document>` and pass its slice to a generic store.
A store that keeps documents beyond the call must own the data it
retains. The HNSW implementation clones documents that have embeddings.

`TextChunker.chunk` measures the size and overlap in Unicode scalar values. The separator counts toward the target size. With a target of four, an overlap of one, and `|` as the separator, `A𝄞|λ|界` produces `A𝄞|λ` and `λ|界`. Paragraphs stay intact, so a chunk can exceed the target.

`TextChunker.chunk_with_metadata(&text, &metadata)` returns a list of documents.
Each document owns a metadata map with the supplied entries, the zero-based
`chunk_index`, and the `total_chunks` count. A text `source` supplies the document
ID prefix. For example, a source of `manual` gives `manual_0` and `manual_1`.
A missing source or a source of another type gives the prefix `doc`.
The input map keeps its original contents.

`Document.clone()` gives the copy its own metadata map. You can replace or add
a metadata entry on the copy while the original document keeps its entries.

`HNSWIndex.search(&query, k)` ranks neighbors by Euclidean distance and returns
up to `k` pairs of document ID and similarity score. The score is
`1 / (1 + distance)`, so nearer neighbors appear first. A search with `k = 0`
returns an empty list.

---

## Pure mathematics

Interfaces, executable models and explicit mathematical assumptions used
by the verification system and `theory_interop`. Support varies by branch:
a declared protocol, a Boolean law check and a kernel-checked proof provide
different guarantees.

- **`algebra`** — groups, rings, fields, lattices, modules.
- **`graph`** — categorical/simplicial/spectral graph structures.
  `graph.dijkstra` computes minimum weights from one vertex in a directed graph
  with nonnegative edge weights. The returned `Map` assigns zero to the starting
  vertex, even if it is absent from the graph, and omits other unreachable vertices.
  Parallel edges and zero-weight edges participate in the same path calculation.
  The interpreter runs the algorithm on `AdjacencyList`. On macOS, native
  compilation stops while resolving the integer range iterator in the
  minimum-distance scan.
- **`category`** — categories, functors, natural transformations,
  adjunctions, monads, limits, colimits.
- **`topology`** — point-set topology, manifolds, homology.
- **`analysis`** (and `analysis_axioms`) — real, functional, measure theory.
- **`logic`** — propositions-as-types, proof terms, decidability.
- **`hott`** — cubical HoTT: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, plus concrete `PathInt` carriers (`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). A quotient provider `Q` uses a relation `R`
  implementing `QuotientRelation<A>`. For an ordered pair `(a, b)`,
  `R.at(a, b)` gives the type of its evidence. Given a witness of that type,
  `Q.relate(a, b, witness)` returns a path from `Q.class(a)` to `Q.class(b)`.
- **`hott_theorems`** — proved HoTT transport, path-groupoid, `ap`, and
  concrete `PathInt` theorems (see below).
- **`cubical`** — interval operations, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`,
  `InfSheaf`, `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — operads, `E_n` operads, ∞-operads.
- **`number_theory`** (and `number_theory_axioms`) — Peano naturals,
  primes, divisibility, modular arithmetic.
- **`coding`** — binary `[7, 4, 3]` Hamming code and Fano plane `PG(2, 2)`
  (see below).

### Homotopy Type Theory theorems (`core.math.hott_theorems`)

`core.math.hott_theorems` proves transport, path-groupoid, functoriality,
and integer-path properties over the primitives in `core.math.hott` with
zero `axiom` declarations:

| Group | Discharge tactic | Proved theorems |
| --- | --- | --- |
| Transport lemmas (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Groupoid structure of types (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Functoriality of `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Concrete `PathInt` & equality laws | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Algebraic coding (`core.math.coding`)

`core.math.coding` implements the perfect `[7, 4, 3]` binary Hamming
code over `F_2` with pure bit arithmetic, together with its weight-3
stratum — the seven-line Fano plane `PG(2, 2)`. Words are `Int` bitmasks
where coordinate `j ∈ 1..=7` corresponds to bit `j - 1` and column `j`
of the parity-check matrix `H` is `binary(j)`, so the syndrome of a
single-bit error at coordinate `j` equals `j`.

| Item | Signature / Value | Semantics |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Parity-check row masks of the `[7, 4]` Hamming code |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Loop-free SWAR population count (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Weight modulo 2 (`0` or `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` on codewords, or coordinate `1..=7` of the unique nearest single-bit error |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` iff `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Corrects any single-bit error (identity on codewords) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Systematic encoder placing `d0..d3` at coordinates `3, 5, 6, 7` and parity bits at `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Extracts the 4-bit data nibble (`0..15`) from a codeword |
| `hamming_codewords` | `fn() -> List<Int>` | All 16 codewords in ascending order |
| `fano_lines` | `fn() -> List<Int>` | Seven Fano lines of `PG(2, 2)` as 7-bit weight-3 codeword masks |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Seven Fano lines as 3-point subsets `{p, (p + 1) % 7, (p + 3) % 7}` of `{0..6}` |

Proved theorems (`proof by auto`) in `core.math.coding`:
`hamming7_perfect_tiling` (radius-1 balls around the 16 codewords tile
all 128 7-bit words uniquely) and `hamming7_weight_census` (exact weight
distribution `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // corrupt coordinate 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Categorical models and law evidence

An `InfinityCategory` declares its object type `Object`, its arrow type
`Arrow` and the pure endpoint operations `source` and `target`. For
`p: &F` with `F: InfPresheaf<C>`, `p.sections(c)` is the type of sections
of that presheaf at the object `c`. Restriction along `f: C.Arrow` takes a
section of type `p.sections(C.target(f))` and returns one of type
`p.sections(C.source(f))`. A section from another presheaf or another
endpoint needs evidence that the two types agree.

A site pairs a category with a topology on that category. Given `category: C`
and `topology: J`, where `J: GrothendieckTopology<C>`,
`Site.new(category, topology)` constructs a `Site<C, J>`. Its `category()`
and `topology()` methods borrow the supplied values. For example, on a
category with one object and its identity arrow, the coarsest topology
requires the sieve to contain the identity. The topology in which every
sieve covers also accepts the empty sieve.

The terminal model `point_simplicial_set()` implements `InfinityTopos` with
one object and one arrow, both of type `()`. Its presheaf presentation uses
the empty category. In each degree, the single empty family of components
corresponds to the constant simplex at vertex zero. Taking a face or a
degeneracy rejects a simplex at a different vertex. On this model,
`is_presentable()` returns `true`, and `is_cocartesian_closed()` checks the
two composites of evaluation and transposition on the unique arrow. Both
methods return `Bool`.
[Terminal point model](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

A `SheafInfinityTopos<C>` model declares its `Topology`, a sheafification
type for each presheaf and a representable sheaf type for its Yoneda
embedding. For a `site: Site<C, X.Topology>`,
`construct_sheaf_topos<C, X>(site)` calls `X.from_site(site)` and returns
the caller's chosen model `X`.
[Sheaf and site declarations](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

For geometric morphisms `f: X → Y` and `g: Y → Z`,
`compose_geometric(f, g)` returns a morphism from `X` to `Z`.
Calling `apply_direct_image(&simplex)` applies the direct actions of
`f` then `g`. Calling `apply_inverse_image(&simplex)` applies the inverse
actions of `g` then `f`. The two middle categories must agree.
`id_geometric<X>()` supplies identity actions that preserve the input
simplex. The library stores the adjunction and left-exactness declarations
as booleans. Evaluating a simplex map checks its action at that input.
[Geometric morphism declarations](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
exposes `Category<Obj, Mor>` with explicit object and morphism carriers.
`Mor` is a flat type: `source` and `target` are operations, not indices that
restrict which objects a morphism connects. `compose(f, g)` means **g after f**.
Its signature does not enforce `target(f) == source(g)`; a general model
must handle that domain condition explicitly.

The `left_identity`, `right_identity` and `associativity` methods return
`Bool`. They are diagnostic queries. Protocol conformance and a returned
`true` do not establish the universal category laws or supply kernel proof
values.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
provides `TerminalCategory`, implementing `Category<(), ()>`. It has one
object and one arrow, so every pair of arrows is composable. Its identity,
composition, source and target operations are executable; the law queries
compare expressions built from those operations. Source checking, a generic
category consumer and VBC serialization/execution exercise this concrete
model. It is not an implementation of Set, Cat or Top, and the module
provides no universal accessibility or Grothendieck-construction witness.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
retains the carriers in `AccessibleCategory<Obj, Mor, kappa>` and
`LambdaPresentable<Obj, Mor, C, lambda>`, where `C` must implement
`Category<Obj, Mor>`. A presentable object's `underlying_object` returns
`Obj`. These interfaces state model requirements; their Boolean queries
are not proofs of regularity, presentability or accessibility. Declarations
written as `axiom` remain explicit assumptions.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
stores finite presentations. Constructing `FiniteCategory` or adding a table
entry does not certify its laws. Its identity and composition lookup APIs
return empty `Text` for missing entries, so callers must not interpret a
missing entry as an established identity or composite.

The separate
[native finite-category checker](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
validates a finite presentation snapshot. It requires an identity for every
object and a composite for every composable pair, checks endpoints, and
checks identity and associativity equations. It also rechecks stored table
entries, including those affected by replacing a morphism. This checker
is not automatically invoked by the Verum presentation API, and success
for an enumerated finite model does not prove a claim about an infinite
category.

### ∞-Topos foundations

The top-level `core.math` module re-exports `OrthomodularLattice` from
`core.math.algebra`, `MeasurableSpace` from `core.math.analysis`, and
`SymmetricMonoidalCategory` from `core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, measure, commutator.
- **`giry`** — `ProbabilityMeasure`, Giry monad, `LlmOracle`.
  Use `FunctorProposal.new(name, log_prob)` to supply scores in vocabulary
  order. The oracle's `softmax_probs(&proposals)` returns one probability per
  proposal in the same order. At temperature 2, scores of `2 * ln(3)`, zero
  and negative infinity give probabilities of 0.75, 0.25 and zero.
  Negative infinity masks a proposal. An empty list produces an empty list.
  A nonempty list must contain a finite score. The method rejects NaN and
  positive infinity, and the oracle requires a positive finite temperature.
- **`epistemic`** — finite claim graphs and status coverage.
  `Theory.is_covered_by(&witnesses)` accepts a list of maps from claim IDs
  to `EpistemicStatus`. Each target claim must occur in at least one map
  at or above its status. Different maps may witness different claims.
  An empty target is covered by the empty family. A retracted target claim
  still needs a witness under its own ID.
  [Theory and status declarations](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — cohesive structure: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — finite Day convolution, the Yoneda unit and
  `CognitiveExtension`.
- **`sdg`** — synthetic differential geometry: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`), and modal
  wrappers `ImModality` / `RhModality`.

#### Expectations and relative entropy

A `MeasuredSpace` supplies `integrate_reference`, which integrates a scalar
observable over its reference measure. Use `Shared.new(space)` once and pass
clones of that handle to densities on the same reference measure.
`ProbabilityMeasure.new(density, reference)` requires a density of type
`fn(Float) -> NonNegative`, where `NonNegative` comes from `core.math.constants`.
The constructor checks that the integrated mass differs from one by at most
`1e-12`. `measure.expect(&observable)` weights the observable by the density.
Points of zero density contribute zero, even when the observable is infinite there.

For example, give points 0 and 1 reference weights 2 and 1. Densities
`p = (1/8, 3/4)` and `q = (1/4, 1/2)` then give probabilities `(1/4, 3/4)`
and `(1/2, 1/2)`. The mean of `p` is 0.75. With natural logarithms,
`kl_divergence(&p, &q)` is about 0.130812 and the reverse is about 0.143841.
A set of positive `p` mass where `q` vanishes gives positive infinity.
`RadonNikodym.new(q, p)` gives the density of `p` relative to `q`, here 0.5
at point 0 and 1.5 at point 1. The constructor rejects positive `p` mass
on a `q`-null set. Its derivative takes the value zero on common null points.

A Dirac measure evaluates the observable at its point. Construct one with
`giry_unit(reference, point)`, or use `measure.into_giry()` for a density.
`giry_map(mu, f, target)` computes expectations by composing the observable
with `f`. `giry_bind(mu, kernel)` integrates the kernel's conditional
expectation against `mu`. Construct the kernel with
`MarkovKernel.new(source, target, conditional)`, using the same shared source
as `mu`. To compose two kernels, share the first target with the second source.

`core.math.quantum_logic.axiom_antitone(a, b)` and `axiom_orthomodular_law(a, b)`
accept an `OrthomodularLattice` with `PartialEq`. Both derive the order from
`a.meet(b).eq(a)`. When `a ≤ b`, the first checks `b⊥ ≤ a⊥` and the second
checks `a ∨ (a⊥ ∧ b) = b`. Both implications hold when `a ≤ b` is false.
`Bool2` and `Pow2` in `core.math.examples` provide this equality.

In `core.math.day_convolution`, `Presheaf<C>` carries the section-set handle,
restriction and functoriality functions for a base category `C: Category<Int, Int>`.
Call `day_conv(base, f, g)` to pair two presheaves on that category.
The five arguments to `convolve` are the borrowed convolution, a borrowed
witness implementing `SmcFull<C>`, the target object, and two functions that
enumerate the sections of `f` and `g` at an object. For each arrow from
`a ⊗ b` to the target, the result contains one `FactorizationTriple` per
pair of sections. Its public fields are `obj_a`, `obj_b`, `mor`, `fa`
and `gb`. This list is the free presentation of the coend. Computing the
coend itself requires quotienting by reindexing along morphisms.
[Day convolution declarations](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` takes a model implementing `CohesiveStructure<H>`
and collects its base topos, four functors, three composed modalities and three
adjunction witnesses in a `CohesiveToposData<H>` record.
`differentially_cohesive_data<H, M>` takes a `DifferentiallyCohesive<H>`
model and includes its three infinitesimal modalities and two further
adjunctions in `DifferentiallyCohesiveData<H>`. Both require
`H: InfinityTopos`. The model supplies synchronous functions on integer
object handles.

`composed_apply<H>(&modality, &handle)` applies the inner function once
and passes its result to the outer function. The modality retains its
declared ambient topos `H`. When the inner function adds four and the outer
function triples the result, the composed shape modality maps the handle
`5` to `27`.
[Cohesive declarations](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Constructing transformed objects and proving the cohesion laws for a payload
requires a concrete ambient model and verified comparison maps. The modal
wrappers in `sdg` expose their underlying values.
[SDG declarations](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Finite Čech covers

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`
returns `Result<CechNerve, CechNerveError>`. At level `k` a component
consists of `k + 1` ordered positions in the cover. The index represents
levels 0 through 5 and accepts at most `MAX_CECH_COMPONENTS` (1,000,000)
components across the requested levels. It checks the count before
allocating its copy of the cover. It computes individual tuples on request.

`component_count(level)` gives the number of tuples. `component(level,
ordinal)` returns their member handles in lexicographic position order.
`face(level, ordinal, position)` removes one position, and
`degeneracy(level, ordinal, position)` repeats it. These operations return
`Maybe`. Equal handles at different positions retain separate ordinals.
For a cover `[1001, -12]`, ordinal 2 at level 1 denotes `[-12, 1001]`.
Its faces have ordinals 0 and 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` checks
a proposed global integer section of a finite set-valued presheaf. Supply
a `CechRestrictions` implementation whose `to_member` restricts the
candidate to a cover member. Its `from_first` and `from_second` restrict
the two local sections to the same ordered overlap. A nonempty cover
requires level 1. The check compares all local sections and every ordered
overlap exactly. A failure identifies the missing data or the first
disagreement. Success verifies this candidate. Existence of a section
for every matching family, uniqueness, and higher descent require
additional mathematical evidence.

Callers supply the restriction maps first and handle the `Result` returned by
`compute_cech_nerve` before checking the candidate.
[Finite Čech declarations](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Miscellaneous

- **`complex`** — complex numbers (`Complex<T>`).
- **`category_finite`** — finite category presentations: objects, morphisms,
  identity and composition tables.
- **`bitvec`** — fixed-width bit vectors for verified hardware and cryptography.
- **`observational`** — observational type theory (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — worked reference implementations covering the algebra,
  category, simplicial, and topology layers.
- **`internal`** — `core.math.bytecode.FunctionBody` exports straight-line VBC for scalar arithmetic, bit counts and tensor metadata. `core.math.mlir.MLIRBuilder` exports scalar MLIR. `emit` infers the result type and `emit_typed` checks the requested type. Both builders check operand types and ownership before appending an instruction. Use `finish` to export the bytes or module text without executing the generated code.

  In `core.math.internal`, `ffi_symbol` looks up an exact library and symbol pair in the `FFIExport` entries you supply. Missing or duplicate matches return an error. `ffi_call_raw` checks the arity before calling the registered adapter. The adapter takes zero to three `USize` arguments and returns one `USize`. Lookup never loads a library or treats an integer as a function address.

  `copy_bytes` and `fill_bytes` validate the entire range before writing. For overlapping ranges within one mutable byte slice use `copy_bytes_within`. The `compare_bytes` function compares unsigned bytes, including zeros. Invalid ranges return `Result.Err(ByteSpanError)`.

  `Value.from_int(n)` returns an `IntegerValue`. Signed 48-bit integers fit in one VBC word. Outside this range the value owns an `I64` payload. Call `to_int()` to recover the original number. A VM table index is invalid as an inline word.

- **`simple` / `advanced`** — convenience API / fine-grained API.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)`
  borrows a range of an existing `List<Byte>`. It returns
  `Maybe.Some(workspace)` when the range fits in the initialized list and
  its bytes occupy consecutive addresses. An empty range is valid.
  Out-of-range positions and nonempty spans of word-sized byte slots return
  `Maybe.None`. The workspace uses the supplied host-addressable storage.

  `workspace.alloc(size, alignment)` returns a mutable slice of exactly
  `size` bytes. Alignment is a positive power of two measured at the
  actual storage address, including the starting position of a subslice.
  Insufficient space and invalid alignment return `Maybe.None` and preserve
  the cursor. A zero-byte request can consume alignment padding. Empty
  storage without a byte address supports alignment one.
  `capacity()` reports the original length, `used()` includes padding and
  `remaining()` reports the space still available. After a returned slice's
  final use, `reset()` makes the whole buffer available again and preserves
  its contents.

  To make successive reservations, pass the workspace to a function taking
  `&mut Workspace`. A second direct `alloc` on a local workspace extracted
  from `Maybe.Some` can report `E312` even after the first slice's final use.
- **`tactics`** — tactic library for proof automation.

---

## Foundational and framework packages

Alongside the scientific-computing and pure-mathematics layers,
`core.math` hosts four subdirectories and a set of top-level MSFS and
Diakrisis modules supporting formal meta-classification, proof-boundary
auditing, and cross-framework interoperation.

:::info{title="Distinguishing proved theorems from @framework axioms"}
Modules in this branch combine two distinct kinds of declarations:

- **Proved `theorem` declarations** are discharged by Verum's
  verification stack (`proof by auto`, `proof by cubical`, etc.) and
  introduce no new external assumptions beyond any symbols they cite.
- **`@framework(<corpus>, "<citation>")` `axiom` declarations** are
  explicit trusted-boundary postulates citing results from external
  mathematical literature. Every transitive dependency on a
  `@framework` axiom is recorded in proof certificates and enumerated
  by `verum audit --framework-axioms`.
:::

### Subdirectories under `core/math/`

| Subdirectory | Ring | Contents | Proved theorems vs `@framework` axioms |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5 (`frameworks.msfs.key_symbols` in Ring 2) | External citation packages: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (meta-classifier), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; nested subdirectories `owl2_fs/` (W3C OWL 2 Direct Semantics across `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); and runtime catalogue `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Almost entirely `@framework` axioms paired with pure runtime registry helpers (`registry.vr`). |
| `foundations/` | Ring 5 | `self_recognition` — witness-parameterised mirror of Verum's kernel rules (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | `@framework(diakrisis, ...)` axioms only (no proved `theorem` declarations). |
| `rich_s/` | Ring 2 | Reasonable Rich-Metatheory `(R1)`–`(R5)` carriers (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), canonical members (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, Lurie ∞-topos, cohesive, NCG, motivic), and independence counter-witnesses (`non_examples`). | `@framework(msfs, ...)` axioms only. |
| `s_definable/` | Ring 2 | Class `S_S` of S-definable structures (`class_s_s`: `SSMembership`, `RefinedSSMembership`), Lemma 3.4 axioms and carrier (`axioms`, `lemma_3_4`: `FormallySDefinable`), and `theorems`. | Mixed: `class_s_s` and `axioms` declare `@framework(msfs, ...)` axioms; `lemma_3_4.vr` re-exports those axioms and proves `msfs_lemma_3_4_outputs_in_s_s_global`; `theorems.vr` proves `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global`, and `msfs_refined_ss_depth_nonneg`. |

### Top-level Diakrisis and MSFS modules

| Module | Ring | Key types & executable carriers | Proved `theorem` vs `@framework` `axiom` boundary |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, constructive witnesses (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | `@framework(msfs, ...)` axioms only (Proposition 2.2 / 2.3 and `L_Abs = ∅` refutation) |
| `core.math.stack_model` | Ring 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | `@framework(diakrisis, ...)` axioms only (universe ascent `κ_1 → κ_2`, Drake reflection, non-representability, tight 2-inaccessibles bound) |
| `core.math.meta_cls` and `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Split: `meta_cls.vr` declares `@framework(msfs, ...)` step axioms; `meta_cls_theorems.vr` proves `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full`, and `msfs_theorem_9_6_meta_classification_stabilization_full` as `theorem`s over those witnesses |
| `core.math.syn_mod_axioms` and `core.math.syn_mod` | Ring 2 | `Syn(F)` / `Mod(F)` categorical carriers and accessibility bridge | Split: `syn_mod_axioms.vr` declares `@framework(msfs, ...)` axioms; `syn_mod.vr` proves `msfs_definition_3_3_o2_via_accessibility` and `syn_mod_lemma_3_4_steps_2_3` as `theorem`s |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | `@framework(msfs, ...)` axioms only (Definition 4.4 and AFN-T step bridges) |
| `core.math.dual_absolute_layer` and `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness`, and witness step protocols | Split: `dual_absolute_layer.vr` declares `@framework(msfs, ...)` axioms; `dual_absolute_layer_theorems.vr` proves `msfs_theorem_10_4_ac_oc_morita_duality_full` as a `theorem` |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | Proved `theorem` (`diakrisis_refined_t_alpha_rank_nonneg`); zero `axiom` declarations |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | Proved `theorem` (`open_question_status_dichotomy`); zero `axiom` declarations |

---

## See also

- **[simd](/docs/stdlib/simd)** — SIMD vectors used under the hood by `math.tensor`.
- **[intrinsics](/docs/stdlib/intrinsics)** — raw CPU/GPU primitives.
- **[theory_interop](/docs/stdlib/theory-interop)** — theory registry, translation, coherence audit, and MSFS coordinates consuming `math.infinity_topos`, `math.kan_extension`, and `math.giry`.
- **[action](/docs/stdlib/action)** — DC-side enactments and Kleisli monad catalogue paired with `core.math`.
- **[architecture](/docs/stdlib/architecture)** — `@arch_module` foundation and MSFS stratum annotations.
- **[proof](/docs/stdlib/proof)** — proof certificates verifying math-module obligations.
- **[Verification → cubical & HoTT](/docs/verification/cubical-hott)** — cubical path types modelled by `math.hott` and `math.hott_theorems`.
- **[Verification → framework axioms](/docs/verification/framework-axioms)** — auditing `@framework` postulates in `core.math.frameworks`.
