---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational & Modular"
description: "Exact numeric arithmetic in the standard library: fixed-precision Decimal, arbitrary-precision BigInt and BigDecimal, canonical Rational fractions, and modular number-theory primitives."
status: partial
status_detail: "Interpreter conformance covers all five submodules: bigint, rational, and modular are stable; decimal and bigdecimal are partial (with interpreter and native regression coverage on bigdecimal)."
slug: /docs/stdlib/decimal
---

# `core.text.numeric` — Exact numeric arithmetic

`core.text.numeric` is Verum's Ring 2 (`data` in `core/rings.toml`) exact
numeric family for workloads where IEEE 754 binary floating-point (`Float`)
introduces representation error. All five submodules are implemented in pure
Verum with no compiler intrinsics or AST extensions, and their core items are
re-exported from `core.text.numeric`:

- **`Decimal`** (`core.text.numeric.decimal`) — fixed-precision 64-bit
  coefficient decimal ($\text{coefficient} \times 10^{-\text{scale}}$,
  $0 \le \text{scale} \le 18$), zero heap allocation.
- **`BigInt`** (`core.text.numeric.bigint`) — arbitrary-precision signed integer
  in little-endian base-$10^9$ storage with Knuth Algorithm D division and
  unsigned byte serialization.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — arbitrary-precision
  decimal backed by a `BigInt` coefficient ($0 \le \text{scale} \le 1024$),
  used for PostgreSQL `NUMERIC`, MySQL `DECIMAL`, and `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — exact reduced fractions
  `numerator / denominator` over `BigInt` where division never loses precision
  ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — number-theoretic primitives over
  `BigInt`: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`
  (Tonelli-Shanks), Miller-Rabin `is_probable_prime`, and Chinese Remainder
  Theorem (`crt`, `crt2`).

## Choosing the right numeric type {#choosing-the-right-numeric-type}

| Workload | Recommended type | Why |
|---|---|---|
| Fast exact decimals within ~18 significant digits | `core.text.numeric.Decimal` | Zero-allocation 64-bit `Int` coefficient with checked overflow and explicit `RoundingMode` |
| Arbitrary-precision integers, big counters, number theory | `core.text.numeric.BigInt` | Unbounded signed integer in base-$10^9$ chunks with `div_rem` and byte conversion |
| High-precision decimals, chained financial multipliers, PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | Unbounded `BigInt` coefficient with scale up to `1024`; no intermediate coefficient overflow |
| Lossless division, exact reconciliation ratios | `core.text.numeric.Rational` | Canonical reduced `BigInt` fraction; defer rounding until display via `to_bigdecimal` |
| Currency-safe monetary amounts | [`core.money.Money`](./money.md) | Pairs `BigDecimal` with an ISO 4217 `Currency`, enforcing minor-unit scale and rejecting currency mismatches |
| Modular arithmetic, primality, CRT, modular square roots | `core.text.numeric.modular` | Pure `BigInt` implementations of `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Miller-Rabin |
| Unsigned multi-precision RSA / public-key byte limbs | `core.math.big_uint.BigUint` | Base-$2^{32}$ unsigned limbs optimized for RFC 8017 byte layouts and modular exponentiation |
| Scientific loops, ML tensors, statistics | `Float` | Hardware IEEE 754 `f64` throughput when binary rounding is acceptable |
| Timestamps, byte offsets, exact counters | `Int` | Exact 64-bit integer without rounding or heap allocation |

## Quick start {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Fixed-precision Decimal with banker's rounding
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Lossless Rational arithmetic
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // Arbitrary-precision BigDecimal -> exact Rational -> rounded BigDecimal
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Modular arithmetic over BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Fixed-precision decimal (`core.text.numeric.decimal`)

`Decimal` stores an exact base-10 value $\text{coefficient} \times 10^{-\text{scale}}$
in two 64-bit integers. Every operation checks for overflow and scale bounds and
returns `Result<Decimal, DecimalError>`.

### Types and constants

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // signed 64-bit integer; carries the sign
    scale:       Int,    // 0 <= scale <= MAX_SCALE (18)
};

public type DecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | Overflow          { public op: Text }
    | DivByZero;

public type RoundingMode is
    | HalfEven    // banker's rounding (IEEE 754 default; eliminates +0.5 bias)
    | HalfUp      // halves away from zero
    | HalfDown    // halves toward zero
    | Truncate;   // unconditional truncation toward zero
```

- `Decimal` implements `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, and `Ord` (`Display` writes `to_text()`, `Debug` writes `Decimal(<value>)`, and equality/ordering compare numerically via `compare`).
- `RoundingMode` implements `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, and `Eq`.
- `DecimalError` implements `Clone`, `Display`, `Debug`, `PartialEq`, and `Eq`.

### Constructors, components, and predicates

| Method | Signature | Notes |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | Canonical `(0, 0)` and `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | Infallible `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Rejects `scale < 0` or `scale > 18` with `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | Exact signed coefficient and fractional digit count (including retained trailing zeros, e.g. `-12.340` → `-12340` and `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Sign classification |
| `abs` / `neg` | `fn(&self) -> Decimal` | Magnitude and sign negation (preserving scale) |

### Arithmetic and rounding

```verum
public fn add(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn sub(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn mul(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn div(
    &self,
    other:     &Decimal,
    precision: Int,
    mode:      RoundingMode,
) -> Result<Decimal, DecimalError>;
public fn div_round(&self, other: &Decimal, precision: Int) -> Result<Decimal, DecimalError>;
public fn div_trunc(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
```

- `add` and `sub` align the smaller-scale operand via a 19-entry `10^k` lookup
  table and perform checked 64-bit arithmetic, returning `DecimalError.Overflow`
  if alignment or addition exceeds 64-bit signed range.
- `mul` sums scales (rejecting `scale > 18` with `ScaleOutOfRange`) and checks
  for signed 64-bit multiplication overflow (rejecting `Int64.MIN * k` for
  `k` outside `{0, 1}`).
- `div` aligns operand scales, extracts `precision + 1` long-division digits
  with a sticky bit for any remaining residue, and rounds according to `mode`.
  Division is sign-aware (`(-7) / 2` with `precision = 1` yields `-3.5`).
- `div_round` defaults to `RoundingMode.HalfEven`; `div_trunc` computes the
  integer quotient at `scale = 0` with `RoundingMode.Truncate`.

For the canonical `5 / 2 = 2.5` half-tie at `precision = 0`:

| Mode | Result | Tie-breaking rule |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Rounds exact ties toward the even trailing digit (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Rounds halves away from zero |
| `RoundingMode.HalfDown` | `2` | Rounds halves toward zero (bumps up only when the sticky bit is set) |
| `RoundingMode.Truncate` | `2` | Discards the rounding digit unconditionally |

### Comparison, parsing, and rendering

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;

public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self) -> Text;
```

- `compare` takes a sign fast path for differing signs and aligns scales for
  matching signs, falling back to text comparison if scale alignment itself
  would overflow.
- `parse_decimal` accepts optional leading/trailing ASCII whitespace
  (`' '`, `'\t'`, `'\n'`, `'\r'`), optional `+` or `-`, integer digits, and an
  optional `.` with fractional digits. It admits `Int64.MIN` by accumulating
  toward the negative bound, preserves trailing fractional zeros
  (`"1.50"` → `coefficient: 150, scale: 2`), and rejects scientific notation
  (`e`/`E`) with `ParseInvalidShape`.
- `to_text` round-trips every valid `Decimal`:
  `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Arbitrary-precision integers (`core.text.numeric.bigint`)

`BigInt` represents arbitrarily large signed integers as a sign flag plus a
little-endian `List<Int>` of base-$10^9$ chunks (`BIGINT_BASE = 1_000_000_000`,
`BIGINT_DIGITS_PER_CHUNK = 9`). Canonical invariants hold across every public
entry point: no leading zero chunks, each chunk in `[0, 999_999_999]`, and zero
is represented as `sign = false`, `digits = []`.

### Types and error surface

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // true iff negative; zero always has sign = false
    public digits: List<Int>,  // little-endian base-10^9 chunks
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` implements `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, and `Ord` (`Display` writes `to_text()`, `Debug` writes `BigInt(<value>)`, and equality/ordering delegate to `compare`).
- `BigIntError` implements `Clone`, `Display`, `Debug`, `PartialEq`, and `Eq`.

### API summary

| Category | Signatures | Notes |
|---|---|---|
| Constructors | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` allows leading/trailing ASCII whitespace and optional `+`/`-`; rejects decimal points and exponents |
| Predicates & unary | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` inspects only the least-significant chunk (`10^9` is even) |
| Arithmetic | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Schoolbook `O(N·M)` multiplication; single-chunk fast path or Knuth Algorithm D for multi-chunk division. `div_rem` uses truncated-toward-zero sign convention (`rem` takes the sign of `self`) |
| Comparison | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Sign fast path, then chunk-count and magnitude comparison |
| Scalar & text conversion | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` returns `Maybe.Some(n)` iff the value fits in signed 64-bit `Int` (including `Int64.MIN`) |
| Unsigned byte interop | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Operates on magnitude (sign ignored); `0` encodes to an empty list; padded encoders return an empty list if `byte_length() > length` |

### Example

```verum
mount core.text.numeric.bigint.{BigInt, parse_bigint};

fn bigint_example() {
    let a = parse_bigint(&"123456789012345678901234567890").unwrap();
    let b = BigInt.from_int(987654321);
    let (q, r) = a.div_rem(&b).unwrap();
    assert(q.mul(&b).add(&r).eq(&a));

    let bytes = BigInt.from_int(0x0102).to_unsigned_bytes_be_padded(4);
    assert_eq(bytes.len(), 4);
    assert(BigInt.from_unsigned_bytes_be(&bytes).eq(&BigInt.from_int(0x0102)));
}
```

---

## Arbitrary-precision decimals (`core.text.numeric.bigdecimal`)

`BigDecimal` pairs a `BigInt` coefficient with an integer scale up to
`MAX_SCALE_BIG = 1024`. It shares the exact semantics and `RoundingMode` of
`Decimal` without the 64-bit coefficient ceiling, eliminating intermediate
coefficient overflow in chained financial or database calculations.

### Types and constants

```verum
public const MAX_SCALE_BIG: Int = 1024;

public type BigDecimal is {
    coefficient: BigInt,
    scale:       Int,       // 0 <= scale <= MAX_SCALE_BIG (1024)
};

public type BigDecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | DivByZero;
```

Notice that `BigDecimalError` has no `Overflow` variant because the `BigInt`
coefficient is unbounded; `mul` and `div` only return `ScaleOutOfRange` when the
resulting scale exceeds `MAX_SCALE_BIG`.

- `BigDecimal` implements `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, and `Ord` (`Display` writes `to_text()`, `Debug` writes `BigDecimal(<value>)`, and equality/ordering compare numerically across scales via `compare`).
- `BigDecimalError` implements `Clone`, `Display`, `Debug`, `PartialEq`, and `Eq`.

### API summary

| Category | Signatures | Notes |
|---|---|---|
| Constructors | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` preserves both coefficient and scale losslessly |
| Components & predicates | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Borrows the exact `&BigInt` coefficient without narrowing |
| Arithmetic | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | All return `Result<BigDecimal, BigDecimalError>`; `div` handles exact-quotient sign even when retained digits are zero |
| Comparison & conversion | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` returns `Maybe.Some` iff `coefficient` fits in `Int` and `scale` is in `0..=18` (returning `Maybe.None` for zero at scale `19`) |

---

## Exact rationals (`core.text.numeric.rational`)

`Rational` represents exact rational numbers as canonical reduced fractions
`numerator / denominator` over `BigInt`:

- `denominator > 0` always (the sign lives in `numerator`).
- `gcd(|numerator|, denominator) == 1` after every operation.
- Zero is canonically `0 / 1`.

### Types and error surface

```verum
public type Rational is {
    numerator:   BigInt,
    denominator: BigInt,
};

public type RationalError is
    | DenominatorIsZero
    | ParseEmpty
    | ParseInvalidShape { public reason: Text }
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int };
```

- `Rational` implements `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, and `Ord` (`Display` writes `to_text()`, `Debug` writes `Rational(<value>)`, and equality/ordering delegate to `compare`).
- `RationalError` implements `Clone`, `Display`, `Debug`, `PartialEq`, and `Eq`.

### API summary

| Category | Signatures | Notes |
|---|---|---|
| Constructors | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` accepts slash form (`"3/4"`, `"-22/7"`), integer form (`"-7"`), or decimal form (`"-12.340"` → `-617/50`); rejects `"x/0"` with `DenominatorIsZero` |
| Predicates & unary | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` errors with `DenominatorIsZero` on `0` |
| Exact arithmetic | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | All four operations are exact and auto-reduced via Euclidean GCD |
| Comparison, render & rounding | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` renders `"num"` when `denominator == 1`, otherwise `"num/den"`; `to_bigdecimal` commits to a finite scale at the boundary |

### Exact cross-type conversions

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` preserves exact
  coefficient and scale.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()` succeeds iff the coefficient
  fits in `Int` and `scale` is in `0..=18`.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` and
  `Rational.from_bigdecimal(&bd)` construct the reduced fraction exactly
  (for example, `-12.340` becomes `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` rounds the
  exact fraction to the requested decimal scale.

---

## Modular arithmetic and number theory (`core.text.numeric.modular`)

`core.text.numeric.modular` provides number-theoretic algorithms over `BigInt`
using mathematical Euclidean reduction into `[0, m)` (non-negative residues).

### Error taxonomy

```verum
public type ModularError is
    | ZeroModulus
    | NoInverse           { reason: Text }
    | NegativeExponent    { reason: Text }
    | LengthMismatch      { residues_len: Int, moduli_len: Int }
    | EmptyInput          { what: Text }
    | NotCoprime          { reason: Text }
    | NotQuadraticResidue { reason: Text }
    | NotPrime            { reason: Text };
```

`ModularError` implements `Clone`, `Display`, `Debug`, `PartialEq`, and `Eq`.

### Functions

| Function | Signature | Semantics & error conditions |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Non-negative Euclidean greatest common divisor; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Non-negative least common multiple `\|a * b\| / gcd(a, b)`; returns `0` if either operand is `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Iterative extended Euclidean algorithm returning `(g, s, t)` such that `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Square-and-multiply $base^{exp} \bmod m$; `m == 1` yields `0`, `exp == 0` yields `1` (for `m > 1`); rejects `m == 0` (`ZeroModulus`) and `exp < 0` (`NegativeExponent`) |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Unique $x \in [0, m)$ with $a \cdot x \equiv 1 \pmod m$ via `ext_gcd`; rejects `m == 0` (`ZeroModulus`) or $\gcd(a, m) \ne 1$ (`NoInverse`) |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Tonelli-Shanks modular square root ($x^2 \equiv a \pmod p$ for odd prime `p`), with closed-form fast path for $p \equiv 3 \pmod 4$. Rejects $p < 3$ or even `p` (`NotPrime`) and non-residues via Euler's criterion (`NotQuadraticResidue`). Caller must ensure `p` is prime |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Deterministic Miller-Rabin primality test over caller-supplied witnesses (witnesses outside `[2, n - 2]` are skipped). Using `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` is deterministic for $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Constructive Chinese Remainder Theorem returning unique $x \in [0, \prod m_i)$; rejects length mismatch (`LengthMismatch`), empty lists (`EmptyInput`), zero modulus (`ZeroModulus`), or non-coprime moduli (`NotCoprime`) |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Two-modulus convenience wrapper over `crt` |

### Example: CRT, Tonelli-Shanks, and Miller-Rabin

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Extended Euclidean identity: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Chinese Remainder Theorem: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Modular square root: r^2 ≡ 10 (mod 13) => r = 6 or 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Deterministic Miller-Rabin check
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Standard protocol implementations

Every numeric value type and error type in `core.text.numeric` implements standard formatting, cloning, and equality protocols (with `Ord` on all ordered numeric values and `Copy` on the stack-allocated types):

| Type | Protocols implemented | Notes |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` compare numerically across scales via `compare`; `Display` writes `to_text()`, `Debug` writes `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` and `Debug` write the variant name (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Heap-backed `List<Int>` (not `Copy`); `Display` writes `to_text()`, `Debug` writes `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Backed by `BigInt` (not `Copy`); `PartialEq`/`Eq`/`Ord` compare numerically across scales via `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Backed by `BigInt` (not `Copy`); `Display` writes `to_text()`, `Debug` writes `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Structural equality across variants and fields |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Structural equality across variants and fields |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Structural equality across variants and fields |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Structural equality across variants and fields |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Structural equality across variants and fields |

---

## Integration with PostgreSQL `NUMERIC`

The PostgreSQL binary wire codec at `core.database.postgres.wire.codec` bridges
both `Decimal` and arbitrary-precision `BigDecimal` directly to PostgreSQL's
base-10000 `NUMERIC` wire format:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Zero-allocation integer fast path:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Fixed-precision Decimal encoder (delegates through BigDecimal to shared base-10000 encoder):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Arbitrary-precision BigDecimal encoder (full PostgreSQL NUMERIC range):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Convenience text encoder (parses via parse_bigdecimal, removing the 18-digit limit):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Binary wire decoder into BigDecimal (rejects PostgreSQL NaN and ±Infinity):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Current boundaries {#v0-boundaries-and-v1-follow-ups}

| Surface | Current behaviour | Notes |
|---|---|---|
| `Decimal` precision & scale | 64-bit `Int` coefficient (~18 significant digits), scale `0..=18` | Use `BigDecimal` when values exceed 64-bit range or scale `18` |
| `BigDecimal` precision & scale | Unbounded `BigInt` coefficient, scale `0..=1024` (`MAX_SCALE_BIG`) | Caps scale to prevent runaway memory growth in multiplication chains |
| Mixed `Decimal` / `BigDecimal` operations | Explicit conversion required | Convert via `BigDecimal.from_decimal(&d)` or `bd.try_to_decimal()` |
| Division & rounding | Supported via `div(&other, precision, mode)`, `div_round` (`HalfEven`), and `div_trunc` | Available on both `Decimal` and `BigDecimal`; `Rational.div` is exact |
| Scientific-notation parsing | Not supported in `parse_decimal` / `parse_bigdecimal` | Supply standard decimal form (e.g. `"1500"` instead of `"1.5e3"`) |
| Square root & transcendentals | Not supported on `Decimal` / `BigDecimal` | Modular square root (`mod_sqrt`) is supported on `BigInt` over odd primes |
| `BigInt` multiplication & byte interop | Schoolbook `O(N·M)` multiply; `O(N^2)` base-$10^9$ ↔ base-256 conversion | Use `core.math.big_uint.BigUint` for large unsigned base-$2^{32}$ cryptographic limbs |
| `mod_sqrt` & `is_probable_prime` | `mod_sqrt` assumes odd prime `p` (caps non-residue search at `10_000` and loop iterations at `1_024`); `is_probable_prime` takes explicit witnesses | Validate `p` with `is_probable_prime` when primality is not already guaranteed |

## Conformance status

| Submodule | Status | Conformance suite |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## See also

- **[Stdlib → money](./money.md)** — currency-aware `Money` built on `BigDecimal`.
- **[Stdlib → PostgreSQL](./database-postgres.md)** — binary `NUMERIC` wire codec using `Decimal` and `BigDecimal`.
- **[Stdlib → text](./text.md)** — `Text`, formatting, and parsing utilities.
- **[Stdlib → math](./math.md)** — floating-point math and `core.math.big_uint.BigUint`.
