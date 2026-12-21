---
sidebar_position: 18
title: "Money — currency-aware monetary value"
description: "Currency type with ISO 4217 minor units, Money type with currency-correct arithmetic, fair-split, and explicit errors for incompatible currencies."
status: regression-only
slug: /docs/stdlib/money
---

# `core.money`

`Money` pairs a `BigDecimal` amount with a currency. Every amount has the scale of its currency's smallest unit.

## Currency

`Currency.code()` borrows the currency code as `&Text`. `Currency.minor_units()` returns its decimal precision as an `Int`. `Currency.eq(&other)` (and `==`) compares ISO codes only. Use the predefined factories below, or call `Currency.new(code, minor_units)` for a custom descriptor. `core.money` re-exports `Currency`, all 25 predefined factories, `Money`, and `MoneyError` at the module root.

### Predefined currencies

| Group | Constructors | Minor units |
|---|---|---|
| Zero-decimal | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Two-decimal | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Three-decimal | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Constructing money

`Money.from_minor_units(units, currency)` accepts a signed `BigInt` count of minor units. `Money.zero(currency)` constructs zero at the same scale. Both return `Result<Money, MoneyError>`. If a custom currency requests a scale outside `0..=1024`, the error is `MoneyError.Underlying` carrying `BigDecimalError.ScaleOutOfRange` and the requested scale.

`Money.from_amount(amount, currency)` accepts an existing `BigDecimal` and checks that its scale matches `currency.minor_units()`. A mismatch returns `MoneyError.ScaleMismatch` with the expected and actual scales. `money.amount()` borrows the exact amount for inspection. `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, and `to_text()` (formatting `"<amount> <CODE>"`) operate on any `Money` value without failing.

## Arithmetic and splitting

`add`, `sub`, `compare`, and the comparison helpers `eq`, `lt`, `gt`, `le`, and `ge` require matching currency codes and minor-unit precision. Different codes yield `MoneyError.CurrencyMismatch`. Descriptors with the same code and different precisions yield `MoneyError.ScaleMismatch`. For currency conversion, the caller supplies an exchange rate.

`mul_scalar` and `div_scalar` accept a `BigDecimal` and a `RoundingMode`. They round the result to the currency's precision. Division by zero yields `MoneyError.DivByZero`.

`split(n)` divides a signed amount into `n` shares. Each of the first shares receives one extra minor unit in magnitude until the remainder is exhausted. This preserves the exact total for positive and negative amounts. A nonpositive share count yields `MoneyError.InvalidSplit`.

```verum
mount core.money.currency.usd;
mount core.money.money.Money;
mount core.text.numeric.bigint.BigInt;

fn main() {
    let bill = Money.from_minor_units(BigInt.from_int(10000), usd()).unwrap();
    let thirds = bill.split(3).unwrap();
    assert_eq(thirds[0].to_text(), "33.34 USD");
    assert_eq(thirds[2].to_text(), "33.33 USD");
}
```

## Cross-references

- [Decimal arithmetic and exact conversions](./decimal.md)
