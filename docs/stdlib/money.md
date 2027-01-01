---
sidebar_position: 18
title: "Money — currency-aware monetary value"
description: "ISO 4217 Currency descriptors and BigDecimal-backed Money values with currency-checked arithmetic, explicit rounding, and remainder-preserving splitting."
status: partial
status_detail: "core-tests/money/currency and core-tests/money/money carry interpreter coverage over ISO 4217 Currency descriptors, the MoneyError ADT, and BigDecimal-backed Money constructors, currency-checked arithmetic, explicit rounding, remainder-preserving split, comparisons, and ISO formatting; native AOT parity requires separate validation."
slug: /docs/stdlib/money
---

# `core.money` — Currency-aware monetary values

`core.money` provides exact, currency-tagged financial arithmetic at **Ring 5 (domain)**. Each `Money` value pairs an arbitrary-precision `BigDecimal` amount with an ISO 4217 `Currency` descriptor, enforcing that the decimal scale always equals the currency's minor-unit precision (for example, `2` decimal places for `USD`, `0` for `JPY`, and `3` for `BHD`).

Mount types and predefined currency constructors directly from the module root (`mount core.money.{Money, MoneyError, Currency, usd, eur};`) or from the defining submodules `core.money.currency` and `core.money.money`.

## Choosing a monetary or numeric API {#choosing-a-monetary-or-numeric-api}

| Need | Use | Module |
| --- | --- | --- |
| Exact ledger amounts, prices, invoices, and balances with enforced currency & minor-unit scale | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (re-exported at `core.money`) |
| ISO 4217 currency metadata and 25 predefined zero/two/three-decimal factories | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()`, etc. | `core.money.currency` (re-exported at `core.money`) |
| Tax/rate scaling with explicit rounding and remainder-preserving bill splitting | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Dimensionless rates, percentages, basis points, and arbitrary-precision intermediate formulas | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Non-financial scientific or geometric floating-point math | `Float` / `Float32` | `core.base` / `core.math` |

## Quick start {#quick-start}

This example computes an invoice subtotal, applies an 8.25% sales tax with banker's rounding (`RoundingMode.HalfEven`), and splits the final total across three payers without losing or fabricating a cent:

```verum
mount core.money.{Money, MoneyError, usd};
mount core.text.numeric.{BigInt, RoundingMode, parse_bigdecimal};

fn invoice_per_person() -> Result<List<Money>, MoneyError> {
    let subtotal = Money.from_minor_units(BigInt.from_int(10000), usd())?;
    let tax_rate = parse_bigdecimal(&"0.0825").unwrap();

    let tax = subtotal.mul_scalar(&tax_rate, RoundingMode.HalfEven)?;
    let total = subtotal.add(&tax)?;
    assert_eq(total.currency().code(), &"USD");
    assert_eq(total.to_text(), "108.25 USD");

    // 108.25 USD = 10825 cents = 3 * 3608 + 1 remainder cent
    let shares = total.split(3)?;
    assert_eq(shares[0].to_text(), "36.09 USD");
    assert_eq(shares[1].to_text(), "36.08 USD");
    assert_eq(shares[2].to_text(), "36.08 USD");
    Result.Ok(shares)
}

fn main() {
    let shares = invoice_per_person().unwrap();
    print(f"shares: {shares[0].to_text()}, {shares[1].to_text()}, {shares[2].to_text()}\n");
}
```

## Module layout

| Module | Exports |
| --- | --- |
| `core.money` | Root re-exports of `Currency`, all 25 predefined ISO 4217 currency factories, `Money`, and `MoneyError`. |
| `core.money.currency` | `Currency` descriptor type, inherent methods, protocol implementations, and the 25 predefined currency factories. |
| `core.money.money` | `Money` value type, constructors, predicates, arithmetic, fair split, comparisons, rendering, and `MoneyError`. |

## `Currency`

`Currency` stores a currency code and its minor-unit decimal precision in private fields. Cloning is inexpensive because `Text` is reference-counted. `Currency` implements `Clone`, `Display` (rendering only the ISO code such as `"USD"`), `Debug`, `PartialEq`, and `Eq`.

| Method | Signature | Description |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Construct a custom currency descriptor. Caller is responsible for ISO code validity and minor-unit precision. |
| `code` | `fn code(&self) -> &Text` | Borrow the ISO 4217 currency code. |
| `minor_units` | `fn minor_units(&self) -> Int` | Return the decimal precision (number of fractional digits in one minor unit). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Compare two currencies by ISO code only (matches `PartialEq` / `==`). |

### Predefined ISO 4217 factories

All 25 zero-argument factory functions return a `Currency` value and are re-exported at `core.money`:

| Minor units | Constructors |
| --- | --- |
| `0` (no fractional subunit) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (cents / standard) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (fils / millimes) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money`

`Money` stores its `BigDecimal` amount and `Currency` privately and preserves the invariant `money.amount().scale() == money.currency().minor_units()` across every constructor and operation. Using `BigDecimal` rather than fixed-width 64-bit `Decimal` avoids silent overflow on large ledgers or high-precision intermediate products.

### Constructors and accessors

| Method | Signature | Behavior |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Wrap an existing `BigDecimal`. Rejects any scale mismatch with `MoneyError.ScaleMismatch { expected, actual }`. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Construct an exact amount from a signed integer count of minor units. Rejects scales outside `BigDecimal`'s `0..=1024` range via `MoneyError.Underlying`. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Construct a zero amount at `currency.minor_units()` scale. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Borrow the exact underlying `BigDecimal` amount. |
| `currency` | `fn currency(&self) -> &Currency` | Borrow the attached `Currency` descriptor. |

### Predicates, sign operations, and rendering

These operations never fail and preserve the currency and scale:

| Method | Signature | Description |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | `true` iff the amount equals zero. |
| `is_negative` | `fn is_negative(&self) -> Bool` | `true` iff the amount is strictly less than zero. |
| `is_positive` | `fn is_positive(&self) -> Bool` | `true` iff the amount is strictly greater than zero. |
| `abs` | `fn abs(&self) -> Money` | Return the nonnegative magnitude in the same currency. |
| `neg` | `fn neg(&self) -> Money` | Return the negated amount in the same currency. |
| `to_text` | `fn to_text(&self) -> Text` | Format as `"<amount> <ISO_CODE>"` (for example, `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`), keeping trailing fractional zeros. |

### Arithmetic and fair splitting

| Method | Signature | Behavior |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Exact sum `self + other`. Fails with `CurrencyMismatch` or `ScaleMismatch` if currencies do not agree. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Exact difference `self - other`. Same currency-agreement contract as `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Multiply by a dimensionless `BigDecimal` scalar and round back to `currency.minor_units()` using `mode`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Divide by a dimensionless `BigDecimal` scalar, rounding to `currency.minor_units()`. Zero divisor yields `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Partition into `n` shares whose exact sum equals `self`. Nonpositive `n` yields `MoneyError.InvalidSplit`. |

### Comparisons

All comparison operations validate currency agreement and return `Result` so cross-currency comparisons are never silently ordered:

| Method | Signature | Description |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Three-way comparison (`Less`, `Equal`, `Greater`) within a single currency. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Equality check (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Strictly less than. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Strictly greater than. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Less than or equal. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Greater than or equal. |

## Fair remainder splitting

`split(n)` converts the amount to its signed integer count of minor units $M$, computes quotient $q = M / n$ and remainder $r = M \bmod n$ via truncated division, and distributes the $|r|$ leftover minor units one per share across the first $|r|$ elements:

- For positive amounts, the first $r$ shares receive $q + 1$ minor units and the remaining $n - r$ shares receive $q$.
- For negative amounts, the first $|r|$ shares receive $q - 1$ minor units (one unit further from zero) and the remaining $n - |r|$ shares receive $q$.

The sum of the returned shares always equals the original `Money` value identically, with no rounding drift.

## Error taxonomy

`MoneyError` implements `Display`, `Debug`, `PartialEq`, and `Eq`:

| Variant | Public fields | When returned |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub`, or any comparison receives operands with different ISO currency codes. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` receives a `BigDecimal` whose scale differs from `currency.minor_units()`, or two operands share an ISO code but carry different custom `minor_units`. |
| `DivByZero` | *(none)* | `div_scalar` receives a zero `divisor`. |
| `InvalidSplit` | `reason: Text` | `split(n)` receives `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | An underlying `BigDecimal` operation fails (such as `BigDecimalError.ScaleOutOfRange` for a custom currency outside `0..=1024`). |

:::note{title="Equality on MoneyError.Underlying"}
Although `BigDecimalError` implements `PartialEq` and `Eq`, `MoneyError`'s `PartialEq` implementation currently compares any two `MoneyError.Underlying` variants as equal without inspecting their wrapped `source` payload. Match on `MoneyError.Underlying { source }` directly (and compare `source` values with `==`) when you need to distinguish `BigDecimalError` causes.
:::

## Safety, precision, and memory semantics

- **Unbounded precision:** `Money` stores a `BigDecimal` backed by `BigInt` rather than a fixed-width 64-bit integer. Large treasury sums and high-precision scalar products never silently wrap or lose significant digits. When bridging small amounts into hot-path fixed-width arithmetic, inspect `money.amount().try_to_decimal()`.
- **Scale invariant:** Every `Money` constructor and operation guarantees `money.amount().scale() == money.currency().minor_units()`. Both `mul_scalar` and `div_scalar` require an explicit `RoundingMode` (`HalfEven`, `HalfUp`, `HalfDown`, or `Truncate`) so rounding policy is always visible at the call site.
- **Zero-copy inspection:** `amount()`, `currency()`, and `Currency.code()` return CBGR-checked borrows (`&BigDecimal`, `&Currency`, `&Text`) without cloning underlying buffers. Cloning a `Currency` only bumps the reference count on its `Text` code.

### Explicit currency conversion and error handling

Because `add`, `sub`, and comparisons refuse mismatched currencies, cross-currency conversion is performed explicitly with a caller-supplied exchange rate:

```verum
mount core.money.{Currency, Money, MoneyError, eur, usd};
mount core.text.numeric.{BigDecimal, BigInt, RoundingMode, parse_bigdecimal};

fn convert_currency(
    source: &Money,
    fx_rate: &BigDecimal,
    target: Currency,
    mode: RoundingMode,
) -> Result<Money, MoneyError> {
    let raw = match source.amount().mul(fx_rate) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    let one = BigDecimal.one();
    let rounded = match raw.div(&one, target.minor_units(), mode) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    Money.from_amount(rounded, target)
}

fn reject_mixed_currencies() {
    let a = Money.from_minor_units(BigInt.from_int(500), usd()).unwrap();
    let b = Money.from_minor_units(BigInt.from_int(500), eur()).unwrap();
    assert(a.add(&b) is Result.Err(MoneyError.CurrencyMismatch { left: _, right: _ }));

    let rate = parse_bigdecimal(&"0.92").unwrap();
    let converted = convert_currency(&a, &rate, eur(), RoundingMode.HalfEven).unwrap();
    assert_eq(converted.to_text(), "4.60 EUR");
}
```

## Pitfalls and current limitations

:::warning{title="Cross-currency and custom-scale checks"}
`Currency.eq` (and `==`) compares ISO codes only, whereas `Money` operations verify **both** the ISO code and `minor_units()`. Two custom descriptors such as `Currency.new("USD", 2)` and `Currency.new("USD", 4)` compare equal as `Currency` values, yet adding `Money` values built from them returns `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Protocol implementations on `Money`:** `Money` does not currently implement `Clone`, `PartialEq`, `Eq`, `Ord`, `Display`, or `Debug`. Use `a.eq(&b)?`, `a.compare(&b)?`, and `a.to_text()` instead of `==`, `<`, or direct format interpolation.
- **No built-in FX conversion:** Cross-currency arithmetic is always rejected. To convert currencies, multiply by an explicit `BigDecimal` exchange rate and construct a new `Money` value in the target currency at its minor-unit scale.
- **No runtime ISO 4217 lookup or locale formatting:** Only the 25 predefined constructors and `Currency.new` exist; `to_text()` always emits `"<amount> <ISO_CODE>"` without currency symbols or locale grouping.

## Status

| File | Status | Notes |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Root re-exports only. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — predefined ISO 4217 factories, `Currency.new`, `Currency.eq`, and property laws pass under the interpreter. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — covers the `MoneyError` ADT; `Money` arithmetic coverage depends on `BigDecimal` stabilization. |

## See also

- [Decimal arithmetic and exact conversions](./decimal.md) — `Decimal`, `BigInt`, `BigDecimal`, `Rational`, and `RoundingMode`.
- [Text processing](./text.md) — `Text` formatting and parsing primitives.
