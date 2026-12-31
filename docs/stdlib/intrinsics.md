---
sidebar_position: 5
title: intrinsics
description: Compiler intrinsics — arithmetic, bitwise, float, memory, atomic, tensor, GPU, runtime, and low-level hardware operations.
status: partial
status_detail: "Interpreter and native conformance coverage spans arithmetic, bitwise, conversion, float, memory, atomic, control, type_info, simd, tensor, and gpu intrinsics, with documented per-submodule Tier-1 AOT gaps tracked in INVENTORY.md."
---

# `core.intrinsics` — Compiler intrinsics

The compiler-provided bridge between Verum code and CPU/runtime
operations. Higher-level stdlib modules wrap these with safe APIs;
this page enumerates the raw surface for runtime authors, driver
writers, and micro-optimisation specialists.

## Prefer high-level stdlib APIs {#prefer-high-level-apis}

Most application code should mount the safe higher-level wrappers rather than calling `core.intrinsics.*` directly:

| Intrinsic area | Use this high-level module instead |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | Inherent methods on `Int`, `Float`, `UInt*`, `Int*` in [`core.base`](./base) |
| `float` (elementary trig, exp, sqrt, rounding) | [`core.math`](./math) |
| `atomic` (loads, stores, CAS, fences) | `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` in [`core.sync`](./sync) |
| `memory` (allocation, copy, uninit) | `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` in [`core.base`](./base) and [`core.mem`](./mem) |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd), `core.math.tensor`, and [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) and [`core.runtime`](./runtime) |

## Choosing an intrinsic group {#choosing-an-intrinsic-group}

Use this decision table when implementing low-level runtime, allocator, or kernel primitives that cannot be expressed through higher-level standard-library wrappers:

| Task | Intrinsic submodule | Ring | Notes |
| --- | --- | --- | --- |
| Checked, wrapping, saturating, or widening integer math | `core.intrinsics.arithmetic` | Ring 0 | Width-exact primitives backing `Int`/`UInt*` inherent ops |
| Shifts, rotates, funnel shifts, `clz`/`ctz`/`popcnt`, byte swaps | `core.intrinsics.bitwise` | Ring 0 | Deterministic across Tier 0 and Tier 1 |
| IEEE 754 rounding, FMA/FMS, classification, bit reinterpretation | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Prefer `core.math` for portable scalar math |
| Lock-free loads, stores, CAS, RMW ops, memory/compiler fences | `core.intrinsics.atomic` | Ring 0 | Prefer `core.sync` (`AtomicInt`, `AtomicBool`, `AtomicPtr`) |
| Raw pointer copies, `uninit`/`zeroed`, volatile blocks, slice raw ops | `core.intrinsics.memory` | Ring 0 | Preserve layout witnesses; prefer `core.mem` safe wrappers |
| Compile-time type layout (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Declaration-owned layout properties |
| Branch hints, traps, `catch_unwind`, target metadata, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | OS RNG and unwind boundaries |
| Vector lanes, opaque tensor ops, and GPU device/stream kernels | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | Prefer `core.simd` and `core.math.tensor` |
| Direct runtime ABI hooks (async, CBGR, raw memory, sync, TLS, scripting) | `core.intrinsics.runtime.*` | Ring 0 | Internal runtime boundary; use `core.async`/`core.runtime`/`core.sys` |
| Architecture-specific registers, CPU features, kernel and MMIO ops | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64`, and `kernel` are `@llvm_only`; `mmio` runs on both tiers |

## Quick start {#quick-start}

Call checked arithmetic, width-exact bit counting, and declaration-owned type layout properties directly:

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### Ring layering: Ring 0 vs Ring 1

| Subtree | Ring | Reason |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Ring 0 (`primitive`, cohesive)** | Core compiler-recognized primitives mutually dependent with `core.base` (`Maybe`, `Result`) and `core.types`. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Ring 1 (`platform`, cohesive)** | Hardware feature probing (`lowlevel.aarch64`) reads `core.sys.linux.auxv`, and `core.sys` builds directly on these intrinsics. |

| Category | Module / Files | Role |
|---|---|---|
| [Arithmetic](#arithmetic) | `arithmetic.vr` | Checked, wrapping, saturating, overflowing, and widening integer/numeric arithmetic |
| [Bitwise](#bitwise) | `bitwise.vr` | Bit manipulation, shifts, rotates, funnel shifts, population/zero counts, byte/bit swaps |
| [Float](#float) | `float.vr` | Elementary math, rounding, FMA/FMS, IEEE 754 classification and bit reinterpretation |
| [Atomic](#atomic) | `atomic.vr` | Generic and width-typed atomic loads, stores, CAS, RMW ops, and memory/compiler fences |
| [Memory](#memory) | `memory.vr` | Bulk/typed copy, raw pointers, slices, `uninit`/`zeroed`, `list_storage_move`, volatile blocks |
| [Type info](#type-info) | `type_info.vr` | Compile-time layout properties (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Conversion](#conversion) | `conversion.vr` | Numeric casts, `bitcast`, endian byte conversions, IEEE 754 bit codecs |
| [Control](#control) | `control.vr` | Branch hints (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, OS RNG |
| [Platform](#platform) | `platform.vr` | Target queries (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Lane-level vector splat, extract/insert, shuffle, arithmetic, reductions, masks |
| [Tensor](#tensor) | `tensor.vr` | Opaque-handle tensor creation, shape, linear algebra, reductions, convolutions, normalization |
| [GPU](#gpu) | `gpu.vr` | Device management, allocation, transfers, streams, events, graph capture, kernel launch |
| [Runtime](#runtime) | `runtime/*.vr` | Runtime ABI for async ops, CBGR, I/O engine, raw memory, OS syscalls, scripting, sync, text, tier, time, TLS |
| [Low-level](#low-level) | `lowlevel/*.vr` | Ring 1 architecture-specific hardware intrinsics (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Annotations you will see on intrinsic declarations:
- `@intrinsic("…")` — binds a declaration to a registered VBC intrinsic key.
- `@llvm_only` — only available when lowered to LLVM (not in the VBC
  interpreter).
- `@inline(always)` — compiler will always inline.
- `@target_feature(enable = "…")` — requires a specific target CPU feature.

---

## Unregistered intrinsic keys {#unimplemented-intrinsic-keys}

A function declared with an unregistered `@intrinsic` key fails closed:
compiling user code warns on the unknown key, and calling the function raises
a runtime trap naming the missing key rather than returning a placeholder value.

All namespaced `verum.*` intrinsic keys declared in `core/`
(`verum.io.write_stderr`, `verum.process.exit`, and
`verum.x25519.scalar_mult`) are registered in the VBC registry, leaving zero
unimplemented `verum.*` keys in the standard library. Cryptographic primitives
(SHA-2, SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256, and post-quantum schemes),
TLS 1.3, QUIC, HTTP/3, deterministic IEEE 754 floating-point operations
(`core.math.ieee754_deterministic`), SPIFFE identity, Kubernetes, and
secret-store clients (`core.security.secrets`) are implemented in pure Verum
on top of registered VBC primitives rather than unimplemented host intrinsics.

Language and standard-library primitives are implemented directly as registered
VBC intrinsics lowered by the interpreter and native LLVM backend, with zero
project-authored C/C++ shims. Target selection and tier restrictions apply (for
example, `@llvm_only` hardware intrinsics are unavailable in the VBC
interpreter). The [CLI tooling](/docs/tooling/cli) reports build-specific
intrinsic diagnostics for the selected target.

## Conformance status by submodule

Statuses follow the [status convention](./status-convention.md), with
conformance suites under `core-tests/intrinsics/<module>/`.

| Submodule | Status | Conformance suite & notes |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — generic checked and saturating integer ops honor declared operand widths; other operation families require separate validation. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — core shifts, rotates, bit counts, and swaps are covered; subset regressions remain tracked. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — elementary, rounding (`roundeven`/`rint`/`nearbyint` via `RoundEvenF64`), extrema (`minimum`/`maximum`), and classification helpers are covered on both tiers; polymorphic float negation (`fneg`/`fms`) remains limited in AOT lowering. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — value-level operations and raw-pointer bridge; `uninit<T>()` and `zeroed<T>()` preserve declared storage layout metadata (`InitMemory`) across generic instantiation on both tiers. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — interpreter suite exercises load/store/RMW/CAS/fences; AOT compare-and-swap `(observed, succeeded)` tuple handling and raw-pointer `List`-backed atomic storage remain partial. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — type properties preserve declaration witnesses in both tiers; `needs_drop<T>()` reads the declared destruction plan and refuses incomplete witnesses. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — see [byte conversion limitations](#byte-conversion-limitations); Float32 bit reinterpretation also has an AOT limitation. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — branch hints, no-ops, and OS random helpers pass under the interpreter; `catch_unwind` panic-payload recovery and generic `expect<T>` unboxing under arithmetic remain limited. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — target metadata, atomic capability, CPU feature queries, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — interpreter runs full CPU kernels; AOT lowers the core group and traps explicitly on unsupported ops. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` currently lowers to single-lane scalar fallback; `gpu` lacks complete backend conformance. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` works on both tiers; `x86_64`, `aarch64`, and `kernel` are privileged/`@llvm_only` and unavailable in the interpreter. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — runtime bridge suites covering tier queries, clocks, raw memory, CBGR, futex/spinlock/fences/waitgroup, and TLS slots pass under the interpreter. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — low-level UTF-8 and text-encoding runtime bridge passes unit/property suites under the interpreter; selected integration paths remain partial. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — low-level I/O engine and OS syscall intrinsic bridges remain unverified. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — interpreter covers outcome classification, `last_error_kind`, globals, sandbox fuel, and `List` marshaling; AOT without a compiler hook reports error kind `4`. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — raw ABI declarations; prefer typed wrappers in `core.async` and `core.sys`. |
| `mod` umbrellas | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — prefer explicit re-export lists over wildcard brace-mounts. |

Open cross-cutting limitations: raw-pointer dereferencing under Tier-0
checks, non-deterministic resolution of wildcard umbrella brace-mounts,
selected precompiled generic intrinsic bodies outside the arithmetic suite,
coercion of bare `Int` literals into `USize`/`ISize` parameters on
precompiled free functions, `@cfg` fallback selection on `const` items, and
cross-test state isolation under high-concurrency interpreter test runs.

---

## Arithmetic

Generic arithmetic over unconstrained `<T>` or `<T: Integer>`. Multiple flavours cover
checked / wrapping / saturating / overflowing semantics.

For integer arguments of the same type, `checked_add`, `checked_sub`
and `checked_mul` return `None` if the exact result falls outside that
type's range. The corresponding `saturating_add`, `saturating_sub` and
`saturating_mul` clamp the result to the nearest bound. For example,
adding 250 and 10 as `UInt8` gives `None` for checked addition and
255 for saturating addition. With `Int64` operands, the same calls
return `Some(260)` and 260.

```verum
// Basic
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Checked — return Maybe<T>; None on overflow
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// Overflow-reporting — returns (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Wrapping — modular arithmetic, no overflow
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Saturating — clamp at T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Comparison
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Wide arithmetic
widening_mul<T: Integer>(a, b) -> (T, T)          // low, high
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Utilities
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` returns the low and high halves of the unsigned product at the
declared integer width. `widening_mul_signed` interprets both operands as
signed two's-complement values of that width. `carrying_add` and
`borrowing_sub` return an unsigned carry or borrow at the same width, including
when the arguments have a signed type. For example, multiplying two
`255_u8` values produces `(1_u8, 254_u8)`. The word operations accept primitive
integers and their transparent aliases through `core.base.protocols.Integer`.
Converting a `UInt128` value with `as T` uses the destination’s width and signedness
when `T: Integer`. For example, `254_u128` becomes `-2_i8` for `Int8` and `254_u8` for `UInt8`.
User-defined records can provide arithmetic with operator protocols such as `Mul`.

Width-specific variants (e.g. `wrapping_add_u32`, `saturating_mul_u8`)
are provided to avoid generic instantiation in hot paths.

### Panic conditions on the trapping forms

The non-`checked` / non-`wrapping` / non-`saturating` operations
panic on the inputs below. Use the `checked_*` family to recover
without panicking.

| Op | Panics on (signed integer T) | Float behaviour |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | overflow / underflow | IEEE 754 — saturates to `±inf` |
| `div` | `b == 0`; **also** `T.MIN / -1` (mathematical result is unrepresentable) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (mathematical result `\|T.MIN\|` is not representable) | flips sign / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (the `T.MIN / -1` pair wraps instead of panicking) | n/a |

`signum` is total: returns `-1` / `0` / `1` for ints; for float
NaN it returns NaN. `add` / `sub` / `mul` on unsigned T are the
ordinary modular operations on bit widths and never panic from
overflow.

### Conformance status — arithmetic (partial) {#conformance-status-arithmetic-partial}

Suite: `core-tests/intrinsics/arithmetic/`.

**Covered under `--interp`:** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`,
`abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(plus `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow`, and
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) and width-specific `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` and `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`;
comparison wrappers (`eq`/`ne`/`lt`/`le`/`gt`/`ge`); and integer utilities
(`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Operations without
dedicated VBC opcodes (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
are implemented directly as pure Verum bodies in `core/intrinsics/arithmetic.vr`.
Explicit `mount X.{name}` declarations bind the mounted intrinsic name directly
without colliding with unmounted overloads. The generic free functions `min`,
`max`, and `clamp` lower through the generic comparison intrinsics (`le` / `ge`)
for exact ordering across integer and floating-point types (matching `x.min(y)`,
`x.max(y)`, and `x.clamp(lo, hi)`).

**Known limitation:**

- **Nested-call dispatch:** nested generic intrinsic calls such as
  `mul(a, add(b, c))` can mis-dispatch the outer call. Prefer operator forms
  (`==`, `<`, `+`, `*`, …) and width-specific intrinsics (`saturating_add_u32`, …)
  in nested generic expressions.

---

## Bitwise

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // funnel shift

clz<T>(a) -> Int            // count leading zeros
ctz<T>(a) -> Int            // count trailing zeros
popcnt<T>(a) -> Int         // population count
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Sized variants: `clz_u32`, `ctz_u64`, `popcnt_u64`, etc.

All generic forms operate at **64-bit width** (VBC integer Values are i64 at
runtime — same model as [arithmetic](#arithmetic)).  The `_u32` count
variants are width-correct: `clz_u32` subtracts the 32-bit carrier slack
(`clz64(x) - 32`) and `ctz_u32` sets a guard bit (`ctz64(x | 1<<32)`) so an
all-zero word yields `32`, not `64`.

`byte_swap_bits` reverses the bit order *within* each byte (byte positions
unchanged) — the identity `byte_swap_bits = bswap ∘ bitreverse`.  `ashr`
sign-extends; `lshr` zero-fills; the bare `shr` is arithmetic.

### Conformance status — bitwise (partial) {#conformance-status-bitwise-complete}

Suite: `core-tests/intrinsics/bitwise/`. Both `verum test --interp` and
`verum test --aot` exercise the public bitwise surface, including Boolean-algebra
laws (commutativity, associativity, De Morgan, distributivity, idempotence),
bit-manipulation invariants (involutions, popcnt preservation, rotate inverse),
width-accurate `clz_u32`/`ctz_u32`, logical and arithmetic right shifts
(`lshr`/`ashr`), and `byte_swap_bits`. Selected regressions remain tracked in
the conformance inventory.

In normal AOT build mode, the standard library `core` cog is served from the
embedded precompiled archive so native codegen compiles only reachable
functions.

---

## Float

```verum
// Elementary
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Rounding
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Fused
fma<T>(a, b, c) -> T       // single-rounded a*b+c
fms<T>(a, b, c) -> T       // a*b-c

// Sign / magnitude
copysign<T>(mag, sign) -> T
minnum / maxnum            // NaN-handling IEEE 754
minimum / maximum          // signed-zero-aware
fmod / remquo              fabs / fneg

// Trigonometry
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Hyperbolic
sinh / cosh / tanh / asinh / acosh / atanh

// Classification
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

For `Float32` and `Float64`, `exp10(x)` computes ten raised to `x`. Both
signed zeros give one. Negative infinity gives positive zero and positive
infinity gives positive infinity.

`remquo(x, y)` returns the IEEE remainder and an `Int`. It rounds the
quotient to the nearest integer, breaking ties toward the even integer.
The integer result keeps the low seven bits of the quotient magnitude
with the sign of the quotient. A zero remainder keeps the sign of `x`.
A NaN input, infinite dividend or zero divisor gives `(NaN, 0)`. For a
finite dividend and infinite divisor, the result is `(x, 0)`.

### IEEE 754 bit operations

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Runtime model: VBC floats are IEEE **f64** (Float32 widens to f64 at runtime);
the generic forms are f64-natural and `_f32`/`_f64` carry their width. Most
functions dispatch via a `MathExtended` opcode (~2 ns).

### Conformance status — float (partial) {#conformance-status-float-partial}

Suite: `core-tests/intrinsics/float/`. Both tiers register and lower elementary
math, ties-to-even rounding (`roundeven`, `rint`, `nearbyint` via
`MathSubOpcode::RoundEvenF64`), `trunc` (via `trunc_f64`), extrema (`minimum`,
`maximum`), classification predicates (`is_subnormal`, `is_sign_negative`,
`is_sign_positive`), `expm1`, `log1p`, `hypot`, `cbrt`, `powi`, and IEEE-754
constants (`epsilon`, `min_positive`, `max_float`).

**Known limitation — AOT only (interpreter passes):** polymorphic float
negation (`fneg`/`fms`) does not negate floats in AOT lowering.

---

## Atomic

`MemoryOrder` has five variants: `Relaxed`, `Acquire`, `Release`, `AcqRel`
and `SeqCst`. Every operation takes an explicit ordering.

| Operation | Generic bound | Storage and result |
|---|---|---|
| `atomic_load` | `T: Atomic` | Reads `&T`, returns `T` |
| `atomic_store` | `T: Atomic` | Writes a value to `&mut T` |
| `atomic_xchg` | `T: Atomic` | Exchanges through `&mut T`, returns the old value |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | Compares and exchanges through `&mut T`, returns `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Updates through `&mut T`, returns the old value |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Uses signed comparison and returns the old value |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Uses unsigned comparison and returns the old value |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Performs a bitwise update and returns the old value |

Compare-and-exchange takes separate success and failure orderings. The weak
variant may fail spuriously. `atomic_fence(order)` and `compiler_fence(order)`
provide fences without a storage operand.

`Atomic` and `Integer` are independent capabilities: integer arithmetic includes
128-bit values, while the standard atomic implementations cover scalar widths
up to 64 bits. `target_has_atomic<T>()` checks support for the selected target;
a protocol implementation alone does not establish target support or lock freedom.

The 11 generic RMW operations (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) have direct width-preserving
registry entries (`DeclaredAtomicRmw`); `atomic_load`, `atomic_store`,
`atomic_cmpxchg`, and `atomic_cmpxchg_weak` still alias to 64-bit VBC
operations, so use the explicit width-specific primitives for narrower
storage. Generic forwarding functions can also be rejected with `E312` while
the checker establishes stored-reference provenance. These limitations are in
the generic wrapper path, independently of the target capability query. See the
[intrinsic dispatch implementation](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### VBC-direct width-specific primitives

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Int-sized (platform-pointer-width)

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Every `atomic_cas_*` intrinsic returns `(T, Bool)` — `(observed_value, succeeded)`:
on success `observed == expected` and `desired` is installed (`succeeded == true`);
on failure `observed` is the current cell value and the cell is untouched
(`succeeded == false`). The `ORDERING_*` constants are the `UInt8` strength ladder
(`Relaxed` = `0` … `SeqCst` = `4`) consumed by the width-typed intrinsics; the
`MemoryOrder` ADT is the typed surface over them.

### Conformance status — atomic (partial) {#conformance-status-atomic-partial}

Suite: `core-tests/intrinsics/atomic/`. Single-threaded conformance tests
verify value semantics (read-modify-write result and returned previous value)
for load/store, `fetch_add`/`sub`/`and`/`or`/`xor`, `exchange`,
compare-and-swap, and fences under the interpreter. Atomic load, store,
compare-exchange, and RMW operations also operate uniformly across call
boundaries on both exposed local scalar registers and record fields across
Tier 0 and Tier 1, while cleanly refusing incompatible carriers (managed heap
object headers, mismatched scalar widths, retired exposed register addresses,
non-integer operands, and writes through read-only borrows) before memory
access.

**Known limitations — AOT only:** operational tests that drive atomic operations through a
raw pointer obtained from `List.as_mut_ptr()` fail under AOT (including plain
`store` and `load`) due to the AOT `List`-backed raw-pointer storage path
rather than the atomic instructions themselves. The `MemoryOrder` type,
`ORDERING_*` constants, and fences pass on both tiers. Inter-thread ordering
semantics belong to a concurrency suite (out of scope here).

---

## Memory

```verum
// Bulk
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Typed
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // UB if overlapping
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // leak, no drop
transmute<S, D>(value: S) -> D                    // reinterpret bits

// Pointer
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Slice (unsafe)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// Raw initialization
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Single-register operations from core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Unsafe block & list-storage operations from core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Sibling helpers: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Reference conversion
ptr_to_ref<T>(p: *const T) -> &T                   // UB if null
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

A raw slice over `*const Byte` reads contiguous bytes beginning at the supplied
address. To write bytes in place, supply a `*mut Byte` to
`slice_from_raw_parts_mut`. The length counts elements. When the owner is a
`List<Byte>`, use its `as_slice()` or `as_mut_slice()` method so the view
retains the list’s storage layout.

`list_storage_move` moves `count` element slots within one exclusively
borrowed list and returns `()`. Both ranges must fit within the list’s
capacity and may overlap. The operation leaves the length unchanged and
runs no element clones or drops. The caller must track which slots remain
initialized and ensure each live value is dropped exactly once. Moving a
reference between slots preserves its original lifetime.

Direct `@intrinsic("replace", slot, replacement)` calls follow the same
checked slot-write contract as `core.base.memory.replace`: the type checker
verifies arity, requires an exclusive mutable slot reference, checks
replacement typing, enforces call-loan and affine consumption rules, rejects
checked-reference escapes, preserves old-payload origin tracking on the
returned value, and retains stored-loan write provenance on the destination
slot.

### Tracking initialization

Use `Maybe<T>` when you need to check whether a slot holds a value.
`is_some()` checks the variant without reading raw storage. `replace(value)`
stores `Some(value)` and returns the previous option. `take()` returns the
current option and leaves `None`. Zero is a valid payload.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

In `core.intrinsics.memory`, the unsafe functions `uninit<T>()` and
`zeroed<T>()` return `T` directly and preserve `T`'s declared storage layout
(`InitMemory`) across generic instantiation on both execution tiers. Initialize
the storage from `uninit<T>()` before reading or dropping it. Use the result of
`zeroed<T>()` as a value only when the all-zero bit pattern is valid for `T`.

For manual initialization, `core.base.memory.MaybeUninit<T>` wraps a
single `T` without an initialization tag. Track successful writes yourself,
including writes through `as_mut_ptr()`. Call `assume_init()`,
`assume_init_ref()` or `assume_init_mut()` only after establishing that the
slot contains a valid `T`. A raw reference cannot establish that fact.

The wrapper's `write(value)` overwrites the slot without dropping the old
payload. Dropping the wrapper also skips the payload's destructor. Before
reusing or releasing the storage, move out or drop any live value exactly once.

### Raw memory and alignment

Use `ptr_is_aligned<T>` to check the address against `T.alignment`. This
check does not read the value or establish that the address is live.
Use `ptr_read_unaligned<T>` or `ptr_write_unaligned<T>` for a value at an
address that may lack the natural alignment of `T`. The caller requires
a live, readable or writable region covering the complete value. A value
read from storage must have a valid representation for its declared type.
Call `volatile_copy` and `volatile_set` in an `unsafe` block. The count is in
elements. Supply a concrete integer of width 8, 16, 32 or 64 bits, `Float32`,
`Float64`, `Bool` or `Char`. An open type parameter or a record of the same
size cannot establish the element type.

For a nonzero count, provide aligned pointers and enough writable space
at the destination. A copy also needs initialized, readable source elements.
Overlapping ranges are allowed. A self-copy performs each volatile
read and write. A zero count permits null pointers. Volatile access supplies
no atomicity or synchronization.

A raw write transfers ownership of its argument and skips the destructor
of the previous contents. Release any previous owner first. After reading an
affine value back, consume that owner once and treat the old bytes as
uninitialized. A record with multiple fields occupies complete Verum value
slots. For an external wire format, read individual scalar fields and account
for byte order explicitly.

---

## Type info

Use type properties for storage layout and identity. They retain exact type
arguments through generic calls and saved bytecode.

| Property | Result | Meaning |
|----------|--------|---------|
| `T.size` | `Int` | Declared storage size in bytes |
| `T.alignment` | `Int` | Required storage alignment |
| `T.stride` | `Int` | Aligned array-element stride |
| `T.bits` | `Int` | Declared storage size in bits |
| `T.id` | `UInt64` | Checked identity within one linked program |
| `T.name` | `Text` | Diagnostic name of the complete type |

Sizes come from the resolved declaration, including aliases and generic
arguments. A type's spelling does not establish its layout. Missing layout
metadata is an error; it does not produce a default machine-word size.

`T.id` identifies the complete resolved type within one linked program.
Aliases share identity with their targets; nominal declarations and generic
arguments remain distinct. The implementation checks the complete key before
accepting a compact identifier. Missing witnesses or a collision produce an
error. These numbers are not persistent schema or cross-build identifiers.
See [type properties](/docs/language/type-properties#names-and-identifiers).

`T.name` resolves aliases and includes nominal owners and generic arguments.
It is diagnostic text, not a unique key or authorization to cast a value.
Callable types whose complete computational contract is unavailable to VBC
and unresolved projections are refused rather than assigned an erased name.

`core.intrinsics.type_info` exports two additional queries:

- `needs_drop<T>() -> Bool` reports whether the actual declaration-owned
  destruction plan performs cleanup. Missing field or destructor evidence is
  an error. An owned record requires cleanup even if its fields are scalars.
- `min_align() -> USize` obtains the minimum primitive alignment from the
  declared byte layout.


---

## Conversion

```verum
// Integer ↔ float
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Precision
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Bit-level reinterpret
unsafe fn bitcast<S, D>(x: S) -> D   // equal-width numeric scalars

// Byte layouts
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Width-specific: Int input/output, with arrays of 2, 4 or 8 bytes
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Endianness
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Convenience
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Use `bitcast` inside an `unsafe` block to reinterpret the bits of an
integer or IEEE floating-point value. Both type arguments must resolve to
numeric scalars of equal bit width. A reference, record or handle cannot
serve as a numeric scalar just because its storage has the same size.

For the fixed IEEE pairs, use `f32_to_bits`, `f32_from_bits`, `f64_to_bits`
and `f64_from_bits`. The interpreter rejects binary64 NaN patterns that
would conflict with its value tags. On little-endian targets `to_le`
and `from_le` preserve byte order and `to_be` and `from_be` reverse it.

### Conformance status — conversion (partial) {#conformance-status-conversion-partial}

Suite: `core-tests/intrinsics/conversion/`.

Byte conversion support depends on the selected numeric declaration and
execution backend. The declarations in
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
specify result shapes; the selected producer also determines their storage.

### Byte conversion limitations

Ordinary interpreter checks on macOS arm64 verify every output byte for
these forms:

| Call and result binding | Interpreter |
|---|---|
| `UInt64.to_be_bytes()`, inferred result type | Expected bytes pass, including indexed reads in a loop. |
| `UInt64.to_be_bytes()` or `UInt64.to_le_bytes()`, explicit `[Byte; 8]` result | Expected bytes pass. |
| Typed `[Byte; 8]` literal | Expected bytes pass. |
| `UInt16.to_be_bytes()` with `[Byte; 2]`, or `UInt32.to_be_bytes()` with `[Byte; 4]` | Expected bytes pass. |

AOT validation remains separate. Focused LLVM/JIT controls cover selected
numeric bodies and array call-result storage, but do not establish complete
AOT programs, reverse conversions or arbitrary function-boundary use.
Native consumers with unproved storage retain the
[documented compilation refusals](/docs/architecture/codegen#storage-of-array-call-results).

Fixed-size byte arrays do not have one universal storage layout. Selected
functions with identical array signatures can return packed or list-backed
values. Binding a result to `[Byte; N]` does not itself copy it into a
contiguous byte buffer. Neither a declared return type nor a passing element
check establishes a safe raw byte pointer for FFI. Follow the
[byte-buffer contract](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
for the actual producer and consumer on the target backend.

[`Sha256.digest`](/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
also returns the expected digest for a known-answer input through the ordinary
interpreter, including its internal big-endian length conversion. Other hashes
and native digest execution need their own validation.

Float32 bit reinterpretation has a separate AOT limitation:
`f32_to_bits` and `f32_from_bits` can return `0` instead of the expected bit
pattern.

---

## Control

```verum
trap() -> !                         // abort — "should not execute"
unsafe fn unreachable() -> !         // UB hint
debugtrap()                          // breakpoint
nop()                                 // no-op placeholder
unsafe fn assume(cond: Bool)          // optimiser hint
likely(cond: Bool) -> Bool            // branch prediction hint
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // immediate; no unwinding
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // OS RNG
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` runs a synchronous callback and returns its value in `Result.Ok`. If it catches a panic, the error is an `IntrinsicPanicInfo`. Call `message()` to borrow its text and `location()` to obtain an optional borrowed `IntrinsicSourceLocation`. Read the site with `file()`, `line()`, `column()` and `offset()`. The `panic_impl` entry supplies the file, line and column and records a zero offset. [Panic payload tests](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Conformance status — control (unverified) {#conformance-status-control-value-surface-both-tiers}

Suite: `core-tests/intrinsics/control/` (`verum test --interp` and `--aot`).

The **branch-hint** intrinsics are semantically transparent — they steer the
optimiser while returning their primary operand unchanged: `likely(c)` /
`unlikely(c)` return `c`, and `expect<T>(v, hint)` returns `v` (the hint is
advisory only).

`likely`, `unlikely`, and `expect` lower through the registered `expect`
intrinsic, which returns its first argument unchanged and treats the hint
operand as advisory on both execution tiers.

Covered operations include branch-hint identity (`Int` / `Bool` / `Text`),
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈
`[0.0, 1.0)`, `random_u64()`, and hints embedded in control flow.

**Known limitation:** generic `expect<T>` can return a boxed value
representation whose arithmetic use (`acc + expect(i * i, 0)`) produces an
incorrect result; the non-generic `likely` and `unlikely` hints are unaffected.

Panic-payload tests cover normal callback completion and recovery of a located panic in the interpreter, including execution from serialized bytecode. Coverage for diverging and prefetch operations remains partial.

---

## Platform

The target and build-mode constants use the selected compilation configuration.
`is_debug()` follows its debug-assertions flag; `is_release()` is its complement.
These queries describe the target, not the machine running the compiler.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // compact encoding, see platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // pause / yield instruction
```

On x86_64, `rdtscp()` reads the time-stamp counter and `IA32_TSC_AUX`
together. The operating system chooses the auxiliary value. It may have a
different meaning from a processor ID. Execution requires permission to use
CPUID and read the counter, and fails on a CPU without RDTSCP. This operation
does not provide a full memory fence or synchronization across cores.

`target_has_atomic<T>()` reports atomic storage support for a declared integer,
boolean or pointer type, including aliases. It combines the selected backend's
atomic-width limit with the widths implemented by VBC. Equal size does not make
a record atomic; unresolved type arguments are rejected. Generic bytecode keeps
the type witness and evaluates it against the execution target.

`target_has_feature(feature: Text)` checks the selected CPU feature catalog by
exact name. Disabled and unknown names return `false`; unavailable target
metadata is an error. CPU and feature options govern both queries and native
code generation. Invalid CPU names and feature toggles are rejected.

Atomic storage support follows the target's execution model; it does not promise
shared-memory threading. For example, WebAssembly can support atomic storage
operations in its single-threaded model without the `atomics` CPU feature. Use
the feature query when that distinction matters. These functions do not extend
the supported `@cfg` predicates. Standalone VBC embedders must supply target
capabilities explicitly; missing capabilities never become a guessed answer.

---

## SIMD

Lane-level primitives (`core/intrinsics/simd.vr`). Higher-level API lives in
[`simd`](/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Horizontal reductions
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Element-wise arithmetic
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Comparisons and masked select
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Bitwise and shift operations
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Tensor

Runtime tensor compute over **opaque handles** (`Int` at the surface). Backs
`math.tensor` and the autodiff stack. The interpreter executes CPU kernels
(`crates/verum_vbc/src/interpreter/tensor.rs`; SVD/QR/eig/einsum/conv2d
included); Tier-1 lowers directly to LLVM IR without C/C++ shims.

**Wire contract and sub-opcode encoding.** Every tensor intrinsic emits
`Opcode::TensorExtended` (`0xFC`) with operands `[dst][mode?][arg-registers…]` —
all values arrive in registers, never as inline immediates, and the
operand-byte envelope (not the arm's reads) advances the instruction stream.
This is the single authority shared by the emitter, the interpreter arms, and
the AOT lowering. Within `TensorSubOpcode`:

- `TensorSubOpcode::BatchNorm` is assigned sub-opcode **`0xB9`**.
- Sub-opcode byte **`0xFF`** is permanently reserved as
  `TENSOR_EXT_ESCAPE_SUB_OP` for extended `TensorExtSubOpcode` escape envelopes
  (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`).
  `TensorSubOpcode::from_byte(0xFF)` is permanently `None`, ensuring `BatchNorm`
  operands cannot collide with escape envelopes.

### Element dtypes (`DTYPE_*` constants)

Pass these to `tensor_new` / `tensor_fill` / `tensor_from_slice` /
`tensor_cast` — they mirror the runtime `DType` byte encoding:

| Constant | Id | | Constant | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Reads (`tensor_get_scalar → Float`) and writes (`tensor_set_scalar`,
fills, `from_slice` copies) are **dtype-converting** in both
directions, including F32 and integer tensors. Native tensor allocation,
slice initialization, and deallocation (`verum_tensor_free`) compute
backing-buffer byte sizes from the stored `u8` `dtype` in the tensor
header (`16` bytes per element for `DTYPE_COMPLEX128`, `8` bytes per
element for scalar dtypes) so allocation and deallocation widths always
match.

### Op-code tables

| `tensor_unop` op | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (Bool tensor).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 reduces all).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

The byte values are defined by `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` and `CompareOp` in the VBC instruction definitions.

### Surface by group

```verum
// Creation                        // Factories
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Shape                           // Indexing
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // List of handles
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // List of handles
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Element-wise                    // Linear algebra
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// Reductions                      // Normalisation
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // per-lane
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // stable LSE
tensor_argmax(t, axis)  // → I64 index TENSOR (axis<0 ⇒ flat global)
tensor_topk(t, k, axis) // → VALUES tensor, sorted desc
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Convolutions (valid padding, stride 1)
tensor_conv(input, kernel)     // 1-D operands auto-wrapped to NCHW
tensor_conv2d(input, kernel)   // NCHW input, OIHW kernel

// Advanced
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Single-output contracts

The `.vr` surface returns ONE handle, so each decomposition returns
its documented **primary factor**: `tensor_qr → Q`,
`tensor_svd → singular values`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → eigenvalues`, `tensor_topk → values`,
`tensor_split → handle` (returning a handle to the split list). Multi-factor return tuples are not
exposed through this raw handle surface; use `core.math.linalg` decompositions
when all factors are needed.

### Tier contract

* **Interpreter (Tier 0)** — full surface, CPU kernels;
  conformance: `core-tests/intrinsics/tensor`.
* **AOT (Tier 1)** — the core group (`new`/`fill`/`from_slice`/
  element access/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) lowers to native IR bodies; every other op
  lowers to a runtime trap naming the unsupported operation rather than to an
  undefined extern, so an unsupported op fails at the call site instead of at
  link time. Axis-honoring reduce and softmax are among the operations without
  Tier-1 lowering.

### Known limitations {#open-defects}

| Limitation | What it means for you |
|---|---|
| Broadcasting returns nothing for a row-tile against a matrix | Expand the operand explicitly before the operation. |
| `det` and `trace` answer through the wrong value channel | Their results are not usable; compute from a factorisation instead. |
| Reduction and softmax ignore `axis` when compiled ahead of time | They reduce over everything. Under the interpreter `axis` is honoured. |
| Tensors lack automatic reclamation and `Display` formatting | Native tensors store internal `dtype`/shape header metadata for allocation and `verum_tensor_free`, but tensors are not automatically reclaimed across long loops and render as raw handles inside f-strings. |
| Element access ignores the strides of a view | Read through the base tensor rather than through a view. |

---

## GPU

Low-level orchestration intrinsics (`core/intrinsics/gpu.vr`) used by `math.gpu` and `@kernel`. Every function at this raw layer is non-generic and exchanges opaque `Int` handles/status codes:

```verum
// Device management
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Allocation
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Transfers
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Streams & events
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Kernel launch (6 args: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// Graph API (capture + replay)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Enumeration
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Profiling
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Runtime

Runtime-layer intrinsics under `core/intrinsics/runtime/` that back active runtime features. See [`runtime`](/docs/stdlib/runtime)
for configured flavours.

### Async (`runtime/async_ops.vr`)

This module declares the raw runtime ABI. Its opaque handles do not implement
`Future`, and a declaration alone does not establish backend support.

The typed one-shot polling function is
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
It invokes the selected `Future.poll` implementation once with the caller's
`&mut Context`, returning `Some(value)` for `Poll.Ready(value)` and `None` for
`Poll.Pending`. A pending future may clone the supplied waker for later
notification, and a ready value preserves any reference lifetime supplied by
the future or context. It does not drive an executor.

The raw `@intrinsic("future_poll_sync")` and
`@intrinsic("exec_with_recovery")` operations have no implementation.
Calls to these declarations are rejected by the VM; AOT lowering rejects
reachable unsupported declarations. Neither a pending result nor successful
recovery may be inferred from these raw operations. Use the typed Future
interface for polling; recovery APIs require their own implementation and
validation.

Other raw declarations re-exported from `core.intrinsics` include
`spawn_with_env`, `executor_spawn`, `executor_block_on`, `default_executor`,
`default_io_driver`, `global_allocator`, `middleware_chain_empty`,
`single_thread_block_on`, `async_sleep_ms`, `async_sleep_ns`,
`spawn_supervised`, `supervisor_log_escalation`, and `supervisor_set_parent`,
along with `RecoveryError` (re-exported from `RawRecoveryError`) and the opaque
handle wrappers `RawJoinHandleOpaque`, `RawExecutorHandle`, `RawFutureHandle`,
`RawSupervisorHandleOpaque`, `RawChildSpecOpaque`, `RawExecutionEnvOpaque`,
`RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`, `RawIODriverHandle`,
`RawMiddlewareChainOpaque`, and `RawSingleThreadExecutorOpaque`. See
[async](/docs/stdlib/async) and [runtime](/docs/stdlib/runtime) for the typed
APIs and their limitations.

### TLS (`runtime/tls.vr`)

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### Syscalls (`runtime/syscall.vr`)

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Time (`runtime/time.vr`)

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` queries the execution host at runtime. AOT lowering supplies
an implementation for Linux and macOS; unsupported targets are rejected.
An operating-system query failure is reported as an error rather than a
fabricated processor count.

### Raw memory (`runtime/mem_raw.vr`)

Raw-address (`Int`-pointer) memory operations — the byte-granular layer
under `core/intrinsics/memory.vr`'s typed pointers. Addresses are plain
integers (obtain one from `cbgr_allocate` or FFI); all offsets are in bytes.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // non-overlapping (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // overlap-safe (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // fills value % 256 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // wrapper over memset_addr(dst, 0, n)
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // to first NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

The `_addr` suffix on `memcpy_addr`, `memmove_addr`, `memset_addr`, and
`memcmp_addr` distinguishes these `Int`-address functions from the typed-pointer
`memcpy`, `memmove`, `memset`, and `memcmp` declarations in `core.intrinsics.memory`.

### OS syscalls (`runtime/os.vr`)

Centralised kernel-boundary intrinsics backing `core.sys`, `core.io`, `core.net`,
and `core.base.panic`. Declarations preserve the `__*_raw` naming convention;
Tier 0 dispatches through the VBC runtime handlers while Tier 1 emits target-triple
LLVM IR (`syscall`/`svc #0` on Linux, `libSystem` on macOS, `kernel32`/`ntdll` on Windows).

| Group | Functions |
|---|---|
| **File I/O** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **Reactor timeout I/O** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (status: `>0` progress, `0` empty/none, `-1` EOF, `-2` timeout, `-3` reactor error, `-4` I/O error) |
| **Time & raw alloc** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Process & env** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Context, defer & sync** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr & exit** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### I/O engine and sockets (`runtime/io.vr`)

Low-level readiness multiplexer and socket-option intrinsics backing
`core.io.engine` (`epoll` on Linux, `kqueue` on macOS, IOCP + WinSock on Windows):

```verum
// Readiness multiplexer
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Socket options
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// Engine-mediated async socket I/O
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Embedded scripting (`runtime/scripting.vr`)

Host-to-script VBC interpreter bindings beneath the ergonomic
[`core.script`](/docs/stdlib/script) API. Application code should prefer
`core.script`; use these intrinsics only when building custom host bindings.
Source compilation requires an installed compiler hook (available in the CLI
and REPL); stripped AOT binaries without a compiler hook report error kind `4`
(`compiler-unavailable`).

| Group | Types / Functions |
|---|---|
| **Opaque handles** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Engine & sandbox** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Eval & linked sessions** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` none, `1` compile, `2` runtime, `3` entry-not-found, `4` compiler-unavailable, `5` internal) |
| **Outcome inspection** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` opaque), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Collection marshaling** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Globals & callbacks** | Host-side: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. Script-side: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Shared worlds** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Sync (`runtime/sync.vr`)

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Raw WaitGroup primitives:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`)

```verum
// Validation — non-trapping (returns the verdict; ChkRef-style traps are
// the deref-site checks, not this API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Public allocation bridge — user-pointer API over the 32-byte
// AllocationHeader model (size@0, align@4, generation@8, epoch@12,
// flags@20).  Both tiers share the layout: AOT via the verum_cbgr_*
// runtime, the interpreter via a bit-identical implementation.
// Alignment is honoured up to 32 (power of two); 0 = failure.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // no-op on 0
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // preserves min(old,new)

// Additional runtime lifecycle & check primitives:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Text (`runtime/text.vr`)

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

The copy owns its UTF-8 bytes and preserves embedded NULs. The length counts bytes. Both operations accept borrowed text, including values created at runtime.

| Operation | Result |
| --- | --- |
| `text_capacity(&Text)` | Usable storage capacity in bytes |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Raw byte view and owned-storage lifecycle helpers |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` and `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | Owned `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` and `(Char, Int)` for a byte slice |
| `char_encode_utf8(ch, buf)` | Number of UTF-8 bytes written to the mutable byte slice |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Unicode character classification predicates (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Case mapping, debug escaping, and Unicode general-category lookup |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Text-message runtime panic and debug assertion hooks |


### Execution tier (`runtime/tier.vr`)

```verum
is_interpreted() -> Bool        // true in the VBC interpreter (Tier 0); false in AOT
get_tier() -> UInt8             // 0 = VBC interpreter, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // tier-promotion hint
```

`get_tier()` reports the VBC/AOT execution tier (`0` for the VBC interpreter,
`3` for LLVM AOT); Verum compiles to the VBC interpreter or native AOT without
a JIT. CBGR reference safety tiers (`ExecutionTier`) are a separate type
defined in `core.runtime.env`.

---

## Low-level (Ring 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel` sits in **Ring 1 (`platform`)** rather than Ring 0
because hardware detection interacts with `core.sys` (for example,
`lowlevel.aarch64` inspects `core.sys.linux.auxv`). Architecture-specific
intrinsics in `x86_64`, `aarch64`, and `kernel` are `@llvm_only` and are not
available in the VBC interpreter; volatile register primitives in `lowlevel.mmio`
are supported on both tiers.

### `lowlevel/mod.vr`

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Item | Signature / Type | Description |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Portable target CPU capability snapshot. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Maximum target SIMD register width in bits. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Preferred target SIMD register width in bits. |

### `lowlevel/mmio.vr`

Volatile memory-mapped I/O register accesses and memory barriers, shared
between bare-metal drivers (`core.sys.mmio`) and low-level synchronization.
Both the interpreter and native AOT emit volatile accesses of the register's
width (pointers must address live, naturally aligned storage).

```verum
// Volatile register loads and stores
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Memory barriers (BarrierKind is re-exported by core.sys.mmio)
public type BarrierKind is
    | Compiler    // Prevent compiler reordering only
    | Acquire     // Load barrier
    | Release     // Store barrier
    | AcqRel      // Acquire + release
    | SeqCst;     // Full sequential consistency

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Data synchronization barrier

@intrinsic("isb")
public fn isb();   // Instruction synchronization barrier
```

On hosted targets (interpreter and AOT), `barrier(kind)` is currently a no-op
wrapper while `volatile_load_acquire` / `volatile_store_release` and the atomic
intrinsics carry explicit ordering semantics; kernel and embedded builds pair
`volatile_*` with `dsb()` and `isb()`.


### `lowlevel/x86_64.vr` (x86_64 only)

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// Bit manipulation
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Cryptographic
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Privileged & kernel control
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Timing / serialisation
rdtsc / rdtscp / mfence / lfence / sfence / pause

// Port I/O
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (aarch64 only)

```verum
// Every capability field carries the `has_` prefix, including the ones
// abbreviated here before; `sve_width` is the sole UInt32.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // the portable alias
cpu_features() -> Aarch64CpuFeatures

// NEON float
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON integer
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Dot-product (accumulating: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Cryptographic
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE atomics
ldadd_i64 / swp_i64 / cas_i64

// System registers & exceptions
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Memory barriers
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Cache & TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// Hints
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr`

```verum
// Startup entries
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Interrupt prologues / epilogues & interrupt control
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Cross-references

- **[simd](/docs/stdlib/simd)** — high-level wrappers around SIMD intrinsics.
- **[math](/docs/stdlib/math)** — libm, tensor, GPU layers built on these intrinsics.
- **[mem](/docs/stdlib/mem)** — CBGR uses the atomic + memory intrinsics.
- **[sys](/docs/stdlib/sys)** — syscall intrinsics drive platform operations.
- **[Language → attributes](/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
