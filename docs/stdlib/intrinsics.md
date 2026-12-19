---
sidebar_position: 5
title: intrinsics
description: 700+ compiler intrinsics — arithmetic, bitwise, float, memory, atomic, tensor, GPU, runtime, low-level.
status: partial
---

# `core.intrinsics` — Compiler intrinsics

The compiler-provided bridge between Verum code and CPU/runtime
operations. Higher-level stdlib modules wrap these with safe APIs;
this page enumerates the raw surface for runtime authors, driver
writers, and micro-optimisation specialists.

**~700 public intrinsics** across 26 files, grouped by category.

| Category | File | Rough count |
|---|---|---|
| [Arithmetic](#arithmetic) | `arithmetic.vr` | 100+ |
| [Bitwise](#bitwise) | `bitwise.vr` | 40+ |
| [Float](#float) | `float.vr` | 100+ |
| [Atomic](#atomic) | `atomic.vr` | 80+ |
| [Memory](#memory) | `memory.vr` | 50+ |
| [Type info](#type-info) | `type_info.vr` | 10 |
| [Conversion](#conversion) | `conversion.vr` | 40+ |
| [Control](#control) | `control.vr` | 20 |
| [Platform](#platform) | `platform.vr` | 10 |
| [SIMD](#simd) | `simd.vr` | 10 |
| [Tensor](#tensor) | `tensor.vr` | 70+ |
| [GPU](#gpu) | `gpu.vr` | 50+ |
| [Runtime](#runtime) | `runtime/*.vr` | 80+ |
| [Low-level](#low-level) | `lowlevel/*.vr` | 90+ |

Annotations you will see:
- `@vbc_direct_lowering` — VBC has a dedicated opcode.
- `@llvm_only` — only available when lowered to LLVM (not in the VBC
  interpreter).
- `@requires_runtime` — needs a specific runtime feature (threads, etc.).
- `@inline(always)` — compiler will always inline.
- `@target_feature("…")` — requires a specific CPU feature.

---

## Unimplemented intrinsic keys

A function declared with an unregistered `@intrinsic` key traps when called.
For example, deriving an Ed25519 public key requires `verum.ed25519.keygen`.
The diagnostic names the missing key. X25519 scalar multiplication has a
registered VBC operation.

The following families still have operations without a registered implementation.
Counts refer to distinct keys in the source tree. Target selection can exclude
a declaration from a particular build.

| Family | Keys | Affected code |
|---|---|---|
| `verum.crypto.*` | 54 | Accelerated digest and cipher backends |
| `verum.libm_deterministic.*` | 34 | Reproducible floating-point operations |
| `verum.quic.*` | 17 | QUIC transport |
| `verum.tls.*` | 17 | TLS record layer |
| `verum.k8s.*` | 12 | Kubernetes client |
| `verum.p256.*` | 10 | NIST P-256 |
| `verum.bpf.*` | 11 | eBPF program loading |
| `verum.spiffe.*` | 11 | SPIFFE identity |
| `verum.h3.*` | 10 | HTTP/3 client and server |
| `verum.pq.*` | 9 | Post-quantum signatures and key encapsulation |
| `verum.vault.*` | 9 | Vault secrets |

The [precompiler report](/docs/tooling/cli) identifies affected modules and
operations in a particular build. A declared API can still fail when called.

## Conformance status by submodule

Statuses follow the [status convention](./status-convention.md); the
per-module deep findings live in `core-tests/intrinsics/<module>/audit.md`.
"Both tiers" means the suite passes under `verum test --interp` AND `--aot`.

| Submodule | Status | State |
|---|---|---|
| `arithmetic` | ⚠️ partial | For integer addition, subtraction and multiplication, generic checked and saturating functions use the declared range of the operands. Other operation families need separate validation. |
| `bitwise` | ✅ complete | Both tiers green (127/127). |
| `float` | ⚠️ partial | Interp 85 live; 7 pins (`roundeven/rint/nearbyint`, `minimum/maximum`, `is_subnormal`/sign classify need opcodes); AOT libm cluster open (`fneg`/`fms`, `hypot`/`cbrt`/`expm1`/`log1p`/`powi`). |
| `memory` | ⚠️ partial | Value-level operations and the raw-pointer bridge are covered. `memcpy`, `memmove`, `memset`, `memcmp` and `secure_zero` accept either an integer address or a pointer, and `ptr_is_aligned_to` is available.  |
| `atomic` | ⚠️ partial | Interp 30/30; AOT 25/30 (compare-and-swap `(observed, succeeded)` tuple under AOT — ATOMIC-CAS-AOT). |
| `type_info` | partial | Type properties preserve declaration witnesses in both execution tiers. `needs_drop<T>()` reads the declared destruction plan; incomplete witnesses are refused. |
| `conversion` | ⚠️ partial | Endian byte results have representation failures in the interpreter and AOT; see [byte conversion limitations](#byte-conversion-limitations). Float32 bit reinterpretation also has an AOT limitation. |
| `control` | ⚠️ partial | Both tiers 36/36; 1 pin (generic `expect<T>` result mis-tag under arithmetic). |
| `platform` | ✅ complete | Both tiers green. |
| `tensor` | ⚠️ partial | The full surface runs under the interpreter with real CPU kernels, and its conformance suite passes with nothing skipped. The wire format every tensor intrinsic uses — `[dst][mode?][arg-registers]` — is now one authority shared by the emitter and the interpreter; an earlier audit found roughly thirty of seventy operations had drifted from it, which is why the op tables on this page are verified against the enums rather than maintained by hand. **Ahead of time:** the core operations (`new`, `fill`, `from_slice`, element access, `binop`, `unop`, `matmul`, `reduce`, `reshape`, `transpose`, `softmax`, `clone`) compile to real code; every other operation raises a runtime error naming itself rather than failing at link time. |
| `simd` / `gpu` | ❔ undocumented | Neither surface is documented yet. `simd` is waiting on a name-resolution defect that makes intrinsic lookup non-deterministic, and on the splat and reduce operations landing; `gpu` is waiting on a correction to its operand shape and on its first conformance suite. Treat both as unavailable rather than as untested. |
| `lowlevel/*` | ⚠️ partial | Arch files (x86_64/aarch64/kernel/mmio) audit-only (privileged/@llvm_only). The umbrella's cross-platform surface (`CpuCapabilities`, `detect_capabilities()`, SIMD width constants) is suite-covered; **CFG-CONST-SELECT-1** pinned (@cfg on const items takes the fallback branch — `MAX_SIMD_WIDTH` = 128 on aarch64). |
| `runtime/tier,time,text,mem_raw,cbgr` | ⚠️ partial | Full suites, interp green; see audits for per-module AOT residuals. |
| `runtime/sync` | ⚠️ partial | Interpreter controls and targeted AOT checks under `--exact` cover the declared reference-tier and mutability signatures. |
| `runtime/os` | ⚠️ partial | Unit + integration + **property laws** (round-trip identity over a UTF-8 domain, seek algebra, delete lifecycle) — 9/9 interp. |
| `runtime/io` | ⚠️ partial | Unit + **engine-algebra property laws** (fd-free drift probes) — 6/6 interp. Registration surface belongs to the net suites. |
| `runtime/tls` | ⚠️ partial | Slot algebra and absent-slot behaviour have regression controls: reading an absent slot returns a null pointer. |
| `runtime/scripting` | ⚠️ partial | Interpreter controls cover outcome classification, sticky `last_error_kind`, globals, sandbox fuel and List marshaling. AOT reports failed outcome kind 4 because it has no compiler hook. |
| `runtime/async_ops` / `runtime/syscall` | ❔ undocumented | Deliberate audit-only exceptions: async surface is conformance-tested at `core-tests/async/intrinsics/`; raw syscalls are a portability landmine (platform-specific numbers). |
| `mod` umbrellas | ⚠️ partial | Explicit re-export lists pinned green. **UMBRELLA-REEXPORT-RESOLVE-1**: wildcard re-exports through umbrella brace-mounts resolve NONDETERMINISTICALLY per run (map-walk name index) — acceptance blocks committed in the suites. |

Open cross-cutting classes: MEM-PTR-DEREF-TIER0-1,
UMBRELLA-REEXPORT-RESOLVE-1, ARCHIVE-GENERIC-BODY-NIL-1 (baked generic
bodies vs local twins — fixed by SERIALIZE-STUB-IDENTITY-1/v20 for the
arithmetic battery; broader sweep pending), LITERAL-SIZED-ALIAS-COERCE-1
(bare `Int` literals vs `USize`/`ISize` params of baked free fns),
CFG-CONST-SELECT-1, INTERP-SWEEP-ISOLATION-1 (threads=16 cross-test
pollution).

---

## Arithmetic

Generic arithmetic over `T: Numeric`. Multiple flavours cover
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
checked_rem / checked_neg / checked_shl / checked_shr

// Overflow-reporting — returns (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr

// Wrapping — modular arithmetic, no overflow
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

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

### Conformance status — arithmetic ⚠️ partial

Suite: `core-tests/intrinsics/arithmetic/`
(unit + property + integration + regression + `audit.md`).
**106 live tests GREEN under `--interp`; 42 `@ignore` pins.**

**Verified (interp):** `add` `sub` `mul` `div` `rem` `neg` `abs`
`abs_signed` `signum`; `checked_add/sub/mul/div` (+ `_u64`);
`add_overflow` `sub_overflow` `mul_overflow` **and the
`overflowing_add/sub/mul` aliases**; `wrapping_add/sub/mul/neg/shl/shr`
(Int) and the width-specific `wrapping_*_u8/_i8/_u32`;
`saturating_mul/neg/abs` and `saturating_*_u8/_u16/_u32/_i32`;
`ilog2`. The arithmetic suite also exercises `min`, `max` and `clamp` on
small integers. These generic free functions use floating-point `minnum`
and `maxnum` in their source definitions. For exact integer ordering, use
the receiver methods `x.min(y)`, `x.max(y)` and `x.clamp(lo, hi)`.

**Arithmetic lowering:**

- **Comparison wrappers `eq/ne/lt/le/gt/ge`** — `emit_intrinsic_direct_opcode`
  had no arm for the `EqI/NeI/LtI/LeI/GtI/GeI` DirectOpcodes, so these
  Bool-returning wrappers fell through to a `LoadNil` fallback (nil stub). Now
  emit `CmpI`. GREEN.
- **`overflowing_add/sub/mul`** — added the missing registry aliases (they had
  no entry and silently lowered to `nil`). GREEN.
- **`checked_neg` / `checked_abs` width** — the generic forms now emit the
  `width=64, signed=1` bytes the interpreter's `CheckedNeg`/`CheckedAbs`
  handlers read (correct for AOT + direct `@intrinsic` + fresh user wrapper).
  Still gated under the stdlib wrapper by the name-collision below.

**Mounted-name resolution:**

- **`checked_neg`/`checked_abs` + `saturating_add/sub/neg/abs` — bare-name
  collision FIXED.** These were resolving to the unmounted
  `core.math.checked.*` overloads (returning `CheckedResult`/`nil`) instead of
  the explicitly-mounted intrinsics versions, because resolution ranked
  candidates by argument type and a typed `Int` arg (`Int.MAX`) matched the
  concrete `Int64` signature. An explicit `mount X.{name}` now owns the bare
  name. `SaturatingNeg`/`SaturatingAbs` width-byte emission was also fixed
  (exposed once the collision stopped masking it).

**Open defects (pinned `@ignore`):**

- **(B) Missing registry entries — `is_power_of_two`, `checked_rem`.** No
  `lookup_intrinsic` entry → archived body is a `LoadNil` stub.
- **(D) Nested-call dispatch — `mul(a, add(b,c))`.** The outer intrinsic is
  mis-computed as the inner one (`a + b + c` instead of `a·(b+c)`).
- **`ARITH-MISSING-INTRINSICS-1`.** `overflowing_neg/shl/shr`,
  `wrapping_div/rem/abs`, `wrapping_next_power_of_two`, `widening_mul[_signed]`,
  `carrying_add`, `borrowing_sub`, `checked_shl/shr`,
  `checked_next_power_of_two`, `ilog10`, `leading_sign_bits`, `saturating_div`
  have no registry/dispatch implementation yet.

Until (A)–(D) are fixed, prefer operator forms (`==`, `<`, `+`, `*`, …) and the
width-specific intrinsics (`saturating_add_u32`, …) over the generic free
functions.

---

## Bitwise

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: Int) -> T      shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n) -> T          rotr<T>(a, n) -> T
fshl<T>(a, b, n) -> T       fshr<T>(a, b, n) -> T       // funnel shift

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

### Conformance status — bitwise ✅ complete

Suite: `core-tests/intrinsics/bitwise/`
(unit + property + integration + regression + `audit.md`).
**Both tiers GREEN via `verum test`: interp 127/127, AOT 127/127; 0 `@ignore`.**
Every public function is exercised; Boolean-algebra laws (commutativity,
associativity, De Morgan, distributivity, idempotence) and bit-manip invariants
(involutions, popcnt-preservation, rotate-inverse) are pinned by the property
suite.

**Bitwise lowering** (registry, codegen, interpreter and LLVM):

- **`bitnot` / `lshr` / `ashr` returned `nil`.** The registry held only the
  semantic *wrapper* names (`bitand` …); the authoritative `@intrinsic` body
  names (`and`/`or`/`xor`/`not`) and the logical/arithmetic right shifts were
  unregistered.  Now `and`/`or`/`xor`/`not` → `Band`/`Bor`/`Bxor`/`Bnot`,
  `lshr` → `Ushr`, `ashr` → `Shr`; the missing `Ushr` emit arm was added.
- **`clz_u32`/`ctz_u32` ignored width** (`clz_u32(1)` was `63`, not `31`).
  New width-correct inline sequences.
- **`byte_swap_bits` was unregistered.** New `bswap ∘ bitreverse` inline
  sequence.

**Tier-1 (AOT):** the bitwise suite passes **127/127 under `verum test --aot`**.
This required a systemic compiler fix (`SYSTEMIC-AOT-EAGER-CORE-1`): the test
harness writes its merged file inside the `core` cog, and
`load_project_modules` was eager-loading the *whole* `core` crate as a project
— pulling unreachable stdlib modules into native codegen and aborting on
undefined leaf functions.  In `Normal` build mode the stdlib `core` cog is now
served exclusively from the embedded precompiled archive and never
eager-compiled as a project, which unblocks AOT for **every** `core-tests`
suite.

---

## Float

```verum
// Elementary
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int) -> T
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

infinity<T>() -> T        nan<T>() -> T         epsilon<T>() -> T
min_positive<T>() -> T    max_float<T>() -> T
```

Runtime model: VBC floats are IEEE **f64** (Float32 widens to f64 at runtime);
the generic forms are f64-natural and `_f32`/`_f64` carry their width. Most
functions dispatch via a `MathExtended` opcode (~2 ns).

### Conformance status — float ⚠️ partial

Suite: `core-tests/intrinsics/float/`
(unit + property + integration + regression + `audit.md`).
**Green under the interpreter (a few `@ignore`d pins); the AOT path has a tail of failures.**

**Fixes landed:**

- **`trunc` returned its input unchanged** — float `trunc<T>` shared the bare
  `@intrinsic("trunc")` name with integer `conversion.itrunc` (which is a no-op
  `Mov` at i64/f64 width). Routed float `trunc` to its dedicated `trunc_f64`
  (round toward zero).
- **`fneg` → `nil` (and `fms` garbage)** — `fneg` had no registry entry; aliased
  it to the polymorphic `neg` (`PolyNeg`, float-aware). Closes `fneg` + `fms`.
- **`epsilon`/`min_positive`/`max_float` → `nil`** — used unregistered
  `@intrinsic` names; now plain IEEE-754 literals.

**Open — interp (need new opcodes):**

- `FLOAT-ROUNDMODES-1` — `roundeven`/`rint`/`nearbyint` (round-half-to-even).
- `FLOAT-MINMAX-1` — `minimum`/`maximum` (IEEE 754-2019, NaN-propagating).
- `FLOAT-CLASSIFY-1` — `is_subnormal`/`is_sign_negative`/`is_sign_positive`.

**Open — AOT only (`FLOAT-AOT-LIBM-1`, interp green):** `fneg`/`fms` (the
`PolyNeg` AOT path doesn't negate floats) and the libm-backed
`hypot`/`cbrt`/`expm1`/`log1p`/`powi` (AOT lowering).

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

The generic wrappers are not fully qualified for runtime use. Their current VBC
aliases select 64-bit operations even for a narrower type; use the explicit
width-specific primitives for such storage. Generic forwarding functions can
also be rejected with `E312` while the checker establishes stored-reference
provenance. These limitations are in the generic wrapper path, independently
of the target capability query. See the
[intrinsic dispatch implementation](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### VBC-direct width-specific primitives

```verum
atomic_load_u8/u16/u32/u64/i32/ptr(ptr, order)
atomic_store_u8/u16/u32/u64/i32/ptr(ptr, value, order)
atomic_cas_u32/u64/i32/ptr(ptr, old, new, s, f) -> Result<T, T>
atomic_fetch_add_u32/u64/u16(ptr, delta, order) -> T
atomic_fetch_sub_u32/u64
atomic_fetch_and_u32/u64/u16         atomic_fetch_or_u64      atomic_fetch_xor_u64
atomic_exchange_u32/u64/i32(ptr, new, order) -> T
```

### Int-sized (platform-pointer-width)

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

`atomic_cas_*` returns a `(observed_value, succeeded)` pair: on success
`observed == expected` and the new value is installed; on failure `observed` is
the current value and the cell is untouched. The `ORDERING_*` constants are the
`UInt8` strength ladder (`Relaxed`=0 … `SeqCst`=4) the width-typed intrinsics
consume; the `MemoryOrder` ADT is the typed surface over them.

### Conformance status — atomic ⚠️ partial

Suite: `core-tests/intrinsics/atomic/`
(unit + property + integration + regression + `audit.md`).
**Green under the interpreter; roughly half the suite fails under AOT.**

A single-threaded conformance test pins each operation's **value semantics**
(read-modify-write result + returned previous value) over a live atomic cell,
not inter-thread ordering. **No atomic-intrinsic fix was needed** — the full
operational surface (load/store, `fetch_add/sub/and/or/xor`, `exchange`,
compare-and-swap, fences) is correct under interp.

**Open — AOT only (`ATOMIC-AOT-RAWPTR-1`):** the 14 operational tests drive
atomic ops through a `List.as_mut_ptr()` raw pointer; that AOT raw-pointer /
`List`-backing path fails (even `store`/`load`), so it's the same family as the
byte-array AOT defect, not the atomic ops. The `MemoryOrder` ADT + ORDERING
constants + fences pass on both tiers. Inter-thread ordering semantics belong to
a concurrency suite (out of scope here).

---

## Memory

```verum
// Bulk
memmove(dst: *mut Byte, src: *const Byte, n: Int)
memcpy(dst, src, n)
memset(dst, byte: Byte, n)
memcmp(a, b, n) -> Int

// Typed
copy<T>(dst: *mut T, src: *const T, count: Int)
copy_nonoverlapping<T>(dst, src, count)           // UB if overlapping
swap<T>(a: *mut T, b: *mut T)
replace<T>(ptr: *mut T, value: T) -> T
forget<T>(value: T)                                // leak, no drop
transmute<S, D>(value: S) -> D                    // reinterpret bits

// Pointer
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: Int)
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
slice_get_unchecked<T>(s: &[T], i: Int) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: Int) -> &mut T
slice_subslice<T>(s: &[T], start, end) -> &[T]
slice_split_at<T>(s: &[T], at: Int) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: Int) -> (&mut [T], &mut [T])

// Raw initialization
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Single-register operations from core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Unsafe block operations from core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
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
`zeroed<T>()` return `T` directly. Initialize the storage from `uninit<T>()`
before reading or dropping it. Use the result of `zeroed<T>()` as a value
only when the all-zero bit pattern is valid for `T`.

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
address that may lack the natural alignment of `T`. The caller still needs
a live, readable or writable region covering the complete value. A value
read from storage must have a valid representation for its declared type.
Call `volatile_copy` and `volatile_set` in an `unsafe` block. The count is in
elements. Supply a concrete integer of width 8, 16, 32 or 64 bits, `Float32`,
`Float64`, `Bool` or `Char`. An open type parameter or a record of the same
size cannot establish the element type.

For a nonzero count, provide aligned pointers and enough writable space
at the destination. A copy also needs initialized, readable source elements.
Overlapping ranges are allowed. A self-copy still performs each volatile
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

### Conformance status — conversion ⚠️ partial

Suite: `core-tests/intrinsics/conversion/`
(unit + property + integration + regression + `audit.md`).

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
unreachable() -> !                   // UB hint
debugtrap()                          // breakpoint
nop()                                 // no-op placeholder
assume(cond: Bool)                    // optimiser hint
likely(cond: Bool) -> Bool            // branch prediction hint
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T)
prefetch_write<T>(p: *mut T)

panic(msg: Text) -> !
abort() -> !                          // immediate; no unwinding
debug_assert(cond, msg)
unreachable_unchecked(msg) -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> Never

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // OS RNG
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` runs a synchronous callback and returns its value in `Result.Ok`. If it catches a panic, the error is an `IntrinsicPanicInfo`. Call `message()` to borrow its text and `location()` to obtain an optional borrowed `IntrinsicSourceLocation`. Read the site with `file()`, `line()`, `column()` and `offset()`. The `panic_impl` entry supplies the file, line and column and records a zero offset. [Panic payload tests](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Conformance status — control ✅ value surface (both tiers)

**Green on both the interpreter and AOT** (one `@ignore`d pin), via
`core-tests/intrinsics/control/` (`verum test`).

The **branch-hint** intrinsics are semantically transparent — they steer the
optimiser but must return their primary operand unchanged: `likely(c)` /
`unlikely(c)` return `c`, and `expect<T>(v, hint)` returns `v` (the hint is
advisory only).

**Fix landed (`CONTROL-EXPECT-NIL`):** `likely` / `unlikely` / `expect` all
lower to `@intrinsic("expect", value, hint)`, which had **no registry entry** —
so the name resolved to `LoadNil` and every branch-hint call returned `nil`.
Registered `expect` with the identity-`Mov`-of-first-argument inline sequence
(it returns the value and ignores the hint operand). Fixed on both tiers.

Verified green: branch-hint identity (Int / Bool / Text), `nop()` /
`assume(true)` / `debug_assert(true)` callable no-ops, `random_float()` ∈
`[0.0, 1.0)`, `random_u64()` non-constant, and hints embedded in realistic
control flow (a `likely` hot loop, an `unlikely` rare branch) computing
identical results to the un-hinted form.

**Known residual (`@ignore`d):** generic `expect<T>` returns the value with a
mis-tagged (boxed) representation — correct for compare/print/assign but
**arithmetic on the result yields garbage** (`acc + expect(i*i, 0)`); the
non-generic `likely` / `unlikely` are unaffected.

Panic-payload tests cover normal callback completion and recovery of a located panic in the interpreter, including execution from serialized bytecode. The control conformance suite lists the remaining coverage for diverging and prefetch operations. [Control conformance audit](https://github.com/verum-lang/verum/blob/main/core-tests/intrinsics/control/audit.md)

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

Lane-level primitives. Higher-level API lives in [`simd`](/docs/stdlib/simd).

```verum
simd_extract<V, T>(v: V, lane: Int) -> T
simd_insert<V, T>(v: V, lane: Int, value: T) -> V
simd_shuffle<V, const MASK: [UInt32]>(a: V, b: V) -> V

simd_reduce_add<V, T>(v: V) -> T
simd_reduce_mul<V, T>(v: V) -> T
simd_reduce_min<V, T>(v: V) -> T
simd_reduce_max<V, T>(v: V) -> T

simd_reduce_and<V, T>(v: V) -> T
simd_reduce_or<V, T>(v: V) -> T
simd_reduce_xor<V, T>(v: V) -> T
```

---

## Tensor

Runtime tensor compute over **opaque handles** (`Int` at the surface
until the dedicated handle type lands). Backs
`math.tensor` and the autodiff stack. The interpreter executes real
CPU kernels (`interpreter/tensor.rs`; SVD/QR/eig/einsum/conv2d
included); Tier-1 lowers to `verum_tensor_*` IR bodies.

**Wire contract.** Every tensor intrinsic emits
`TensorExtended` with operands `[dst][mode?][arg-registers…]` — all
values arrive in registers, never as inline immediates, and the
operand-byte envelope (not the arm's reads) advances the instruction
stream. This is the single authority shared by the emitter, the
interpreter arms, and the AOT lowering.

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
directions, including F32 and integer tensors.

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
`tensor_cumulative`: 0 sum · 1 prod.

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
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float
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

### Single-output contracts (until the multi-output surface lands)

The `.vr` surface returns ONE handle, so each decomposition returns
its documented **primary factor**: `tensor_qr → Q`,
`tensor_svd → singular values`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → eigenvalues`, `tensor_topk → values`,
`tensor_split`/`split_at → List of handles`. The full multi-factor
surface is still being filled in.

### Tier contract

* **Interpreter (Tier 0)** — full surface, real kernels;
  conformance: `core-tests/intrinsics/tensor`.
* **AOT (Tier 1)** — the core group (`new`/`fill`/`from_slice`/
  element access/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) has real IR bodies; every other op
  currently lowers to a **loud runtime panic** naming the op
  (`"<op>: no Tier-1 lowering yet"`) rather than to a
  declared-but-undefined extern, so an unsupported op fails where you
  called it instead of at link time. Axis-honouring reduce and softmax
  are among those not yet lowered.

### Open defects

| Limitation | What it means for you |
|---|---|
| Broadcasting returns nothing for a row-tile against a matrix | Expand the operand explicitly before the operation. |
| `det` and `trace` answer through the wrong value channel | Their results are not usable; compute from a factorisation instead. |
| Reduction and softmax ignore `axis` when compiled ahead of time | They reduce over everything. Under the interpreter `axis` is honoured. |
| A tensor handle carries no header | It renders as noise inside an f-string, and tensors are not reclaimed — a long-running loop grows. |
| Element access ignores the strides of a view | Read through the base tensor rather than through a view. |

---

## GPU

Orchestration intrinsics used by `math.gpu` and `@kernel`.

```verum
// Device management
gpu_get_device() -> GpuDevice
gpu_set_device(id: Int)
gpu_device_reset()
gpu_mem_info() -> (free: Int, total: Int)
gpu_can_peer(a, b) -> Bool
gpu_enable_peer(a, b) / gpu_disable_peer(a, b)

// Allocation
gpu_malloc<T>(count: Int) -> GpuBuffer<T>
gpu_malloc_managed<T>(count: Int) -> GpuBuffer<T>
gpu_free(buf)
gpu_pin_memory<T>(host: *mut T, count) / gpu_unpin_memory
gpu_prefetch(buf, device_id)

// Transfers
gpu_memcpy(dst, src, bytes, kind: TransferKind)
gpu_memcpy_async(dst, src, bytes, kind, stream)
gpu_memcpy_h2d / d2h / d2d
gpu_memset / gpu_memset_async

// Streams & events
gpu_stream_create()                          gpu_stream_create_prio(priority)
gpu_stream_destroy(stream)                   gpu_stream_query(stream) -> Bool
gpu_stream_wait_event(stream, event)
gpu_sync(stream) / gpu_sync_all()

gpu_event_create()                           gpu_event_create_f()
gpu_event_destroy(event)                     gpu_event_record(event, stream)
gpu_event_sync(event)                        gpu_event_query(event) -> Bool
gpu_event_elapsed(start, stop) -> Float

// Kernel launch
gpu_launch(grid, block, kernel, args)
gpu_launch_coop(grid, block, kernel, args)

// Graph API (capture + replay)
gpu_graph_create() / gpu_graph_destroy
gpu_graph_begin(stream) / gpu_graph_end(stream)
gpu_graph_inst(graph) -> GpuExecutable
gpu_graph_launch(exec, stream)

// Enumeration
gpu_enumerate_cuda() -> List<GpuDevice>
gpu_enumerate_metal() -> List<GpuDevice>
gpu_enumerate_rocm() / vulkan()

// Profiling
gpu_marker_push(name: Text)
gpu_marker_pop()
```

---

## Runtime

Intrinsics annotated `@requires_runtime`. See [`runtime`](/docs/stdlib/runtime)
for configured flavours.

### Async (`runtime/async_ops.vr`)

This module declares the raw runtime ABI. Its opaque handles do not implement
`Future`, and a declaration alone does not establish backend support.

The typed one-shot polling function is
`core.async.intrinsics.future_poll_sync<F: Future>(&mut F) -> Maybe<F.Output>`.
It invokes the selected `Future.poll` implementation once with a no-op waker,
returning `Some(value)` for `Poll.Ready(value)` and `None` for `Poll.Pending`.
It does not drive an executor or arrange later wakeups.

The raw `@intrinsic("future_poll_sync")` and
`@intrinsic("exec_with_recovery")` operations have no implementation.
Calls to these declarations are rejected by the VM; AOT lowering rejects
reachable unsupported declarations. Neither a pending result nor successful
recovery may be inferred from these raw operations. Use the typed Future
interface for polling; recovery APIs require their own implementation and
validation.

Other raw declarations include `spawn_with_env`, `executor_spawn`,
`executor_block_on`, `default_executor`, `spawn_supervised`, and
`supervisor_set_parent`. Their contracts use the `Raw*` handle types declared
in the module. See [async](/docs/stdlib/async) and
[runtime](/docs/stdlib/runtime) for the typed APIs and their limitations.

### TLS (`runtime/tls.vr`)

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() / tls_frame_pop()

tls_read_ptr<T>(slot) -> *const T        tls_write_ptr<T>(slot, ptr)
tls_read_i32(slot) / tls_write_i32(slot, v)
tls_read_usize(slot) / tls_write_usize(slot, v)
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
under `core/intrinsics/memory.vr`'s typed pointers.  Addresses are plain
integers (obtain one from `cbgr_allocate` or FFI); all offsets are BYTES.

```verum
memcpy(dst: Int, src: Int, n: Int) -> Int      // non-overlapping
memmove(dst: Int, src: Int, n: Int) -> Int     // overlap-safe
memset(dst: Int, value: Int, n: Int) -> Int    // fills value % 256
memzero(dst: Int, n: Int) -> Int
memcmp(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0

strlen(s: Int) -> Int                          // to first NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Conformance: `core-tests/intrinsics/runtime/mem_raw/` (overlap laws both
directions, first-NUL strlen, byte-granular addressing, platform-endianness
cross-check), driven over live `cbgr_allocate` blocks on both tiers.

### Sync (`runtime/sync.vr`)

```verum
futex_wait(uaddr: *mut Int32, expected, timeout) -> Int
futex_wake(uaddr, n) -> Int                futex_wake_one(uaddr) / futex_wake_all(uaddr)

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)
```

### CBGR (`runtime/cbgr.vr`)

```verum
// Validation — non-trapping (returns the verdict; ChkRef-style traps are
// the deref-site checks, not this API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
cbgr_get_generation(ptr: *const Byte) -> UInt32

// Public allocation bridge — user-pointer API over the 32-byte
// AllocationHeader model (size@0, align@4, generation@8, epoch@12,
// flags@20).  Both tiers share the layout: AOT via the verum_cbgr_*
// runtime, the interpreter via a bit-identical implementation.
// Alignment is honoured up to 32 (power of two); 0 = failure.
cbgr_allocate(size: Int, align: Int) -> Int
cbgr_deallocate(user_ptr: Int)            // no-op on 0
cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // preserves min(old,new)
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
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` and `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | Owned `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` and `(Char, Int)` for a byte slice |
| `char_encode_utf8(ch, buf)` | Number of UTF-8 bytes written to the mutable byte slice |


### Execution mode (`runtime/mode.vr`)

```verum
is_interpreted() -> Bool       // true when running under the VBC interpreter
current_mode() -> ExecutionMode  // Interpreter | Aot
get_tier() -> ExecutionTier      // Tier0_Full | Tier1_Epoch |
                                 //   Tier2_Gen | Tier3_Unchecked
```

`ExecutionTier` is the CBGR safety tier of the *current reference*,
not the execution mode of the process. Execution mode is always one
of two values — Verum does not have a JIT.

---

## Low-level (`@llvm_only`) {#low-level}

Direct hardware intrinsics. **Not** available in the VBC interpreter.

### `lowlevel/mod.vr`

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| | |
|---|---|
| `detect_capabilities() -> CpuCapabilities` |  |
| `const MAX_SIMD_WIDTH: Int` |  |
| `const PREFERRED_SIMD_WIDTH: Int` |  |


### `lowlevel/x86_64.vr` (x86_64 only)

```verum
type CpuFeatures is { has_sse3, ssse3, sse41, sse42, avx, avx2, avx512f,
                      avx512dq, avx512bw, avx512vl, fma, bmi1, bmi2,
                      popcnt, lzcnt, aes, pclmulqdq, sha, cx16 : Bool };
cpu_features() -> CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<const MASK: UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(a, b, mask)      fmadd_ps_512_mask(a, b, c, mask)
compress_ps_512(a, mask) / expand_ps_512(a, mask)
conflict_d_512(a)

// Bit manipulation
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Cryptographic
aesenc / aesenclast / aesdec
pclmulqdq<const IMM>(a, b)
sha256msg1 / sha256rnds2

// Privileged
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr3 / write_cr3 / invlpg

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

// Dot-product
vdotq_s32(a, b) / vdotq_u32(a, b)

// Cryptographic
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE atomics
ldadd_i64 / swp_i64 / cas_i64

// System registers
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0

// Memory barriers
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Cache
dc_cvac / dc_civac / ic_ivau

// Hints
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr`

```verum
// Startup entries
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Interrupt prologues / epilogues
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
```

---

## Cross-references

- **[simd](/docs/stdlib/simd)** — high-level wrappers around SIMD intrinsics.
- **[math](/docs/stdlib/math)** — libm, tensor, GPU layers built on these intrinsics.
- **[mem](/docs/stdlib/mem)** — CBGR uses the atomic + memory intrinsics.
- **[sys](/docs/stdlib/sys)** — syscall intrinsics drive platform operations.
- **[Language → attributes](/docs/language/attributes)** — `@llvm_only`, `@requires_runtime`, `@target_feature`.
