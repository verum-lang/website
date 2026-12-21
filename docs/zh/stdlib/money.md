---
sidebar_position: 18
title: "Money — 具备货币感知的货币金额类型"
description: "带有 ISO 4217 最小货币单位的 Currency 类型、支持货币一致性算术与公平分摊的 Money 类型，以及针对不兼容货币的显式错误。"
status: regression-only
slug: "/zh/docs/stdlib/money"
locale: "zh"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` 将 `BigDecimal` 金额与货币绑定在一起。每个金额都采用其货币最小单位的小数标度（scale）。

## 货币（Currency） {#currency}

`Currency.code()` 以 `&Text` 借用货币代码。`Currency.minor_units()` 以 `Int` 返回其十进制精度。`Currency.eq(&other)`（以及 `==`）仅比较 ISO 代码。请使用下方的预定义工厂函数，或调用 `Currency.new(code, minor_units)` 创建自定义描述符。`core.money` 在模块根部重导出了 `Currency`、全部 25 个预定义工厂函数、`Money` 以及 `MoneyError`。

### 预定义货币 {#predefined-currencies}

| 分组 | 构造器 | 最小单位小数位 |
|---|---|---|
| 零位小数 | `jpy`、`krw`、`vnd`、`clp`、`isk` | 0 |
| 两位小数 | `usd`、`eur`、`gbp`、`cad`、`aud`、`nzd`、`chf`、`cny`、`inr`、`brl`、`mxn`、`zar`、`sek`、`nok`、`dkk` | 2 |
| 三位小数 | `bhd`、`kwd`、`omr`、`jod`、`tnd` | 3 |

## 构造货币金额 {#constructing-money}

`Money.from_minor_units(units, currency)` 接受一个带符号的 `BigInt` 最小单位计数。`Money.zero(currency)` 以相同标度构造零值。两者均返回 `Result<Money, MoneyError>`。如果自定义货币请求的标度超出 `0..=1024`，则返回携带 `BigDecimalError.ScaleOutOfRange` 及所请求标度的 `MoneyError.Underlying`。

`Money.from_amount(amount, currency)` 接受现有的 `BigDecimal` 并检查其标度是否与 `currency.minor_units()` 一致。不匹配时返回包含预期标度与实际标度的 `MoneyError.ScaleMismatch`。`money.amount()` 借用精确金额以供检查。`is_zero()`、`is_negative()`、`is_positive()`、`abs()`、`neg()` 以及 `to_text()`（按 `"<amount> <CODE>"` 格式化）可在任意 `Money` 值上无错误运行。

## 算术与分摊 {#arithmetic-and-splitting}

`add`、`sub`、`compare` 以及比较辅助方法 `eq`、`lt`、`gt`、`le` 和 `ge` 要求货币代码和最小单位精度均匹配。不同的代码产生 `MoneyError.CurrencyMismatch`。代码相同但精度不同的描述符产生 `MoneyError.ScaleMismatch`。进行货币兑换时，由调用方提供汇率。

`mul_scalar` 和 `div_scalar` 接受一个 `BigDecimal` 和一个 `RoundingMode`。它们将结果舍入至货币的精度。除以零产生 `MoneyError.DivByZero`。

`split(n)` 将带符号的金额均分为 `n` 份。前若干份在绝对值上依次多分配一个最小单位，直至余数分配完毕。这对正数和负数金额都能保持精确总额不变。非正的份数产生 `MoneyError.InvalidSplit`。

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

## 交叉引用 {#cross-references}

- [十进制算术与精确转换](./decimal.md)
