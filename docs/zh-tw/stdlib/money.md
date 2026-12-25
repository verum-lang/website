---
sidebar_position: 18
title: "Money — 具幣別意識的貨幣值"
description: "具備 ISO 4217 最小單位的 Currency 型別、具幣別正確性運算的 Money 型別、公平拆分，以及針對不相容幣別的明確錯誤處理。"
status: regression-only
slug: "/zh-tw/docs/stdlib/money"
locale: "zh-tw"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` 將一個 `BigDecimal` 金額與一個幣別（currency）配對。每筆金額的小數位數（scale）皆與其幣別的最小單位一致。

## 幣別 {#currency}

`Currency.code()` 以 `&Text` 形式借用幣別代碼。`Currency.minor_units()` 以 `Int` 回傳其十進位精確度。`Currency.eq(&other)`（與 `==`）僅比較 ISO 代碼。您可使用下方的預定義工廠函式，或呼叫 `Currency.new(code, minor_units)` 建立自訂描述元。`core.money` 會在模組根層級重新匯出 `Currency`、全部 25 個預定義工廠函式、`Money` 與 `MoneyError`。

### 預定義幣別 {#predefined-currencies}

| 群組 | 建構子 | 最小單位位數 |
|---|---|---|
| 零位小數 | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| 兩位小數 | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| 三位小數 | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## 建構貨幣值 {#constructing-money}

`Money.from_minor_units(units, currency)` 接受以最小單位計算的有號 `BigInt` 數量。`Money.zero(currency)` 以相同小數位數建構零值。兩者皆回傳 `Result<Money, MoneyError>`。若自訂幣別要求的小數位數超出 `0..=1024`，錯誤將是帶有 `BigDecimalError.ScaleOutOfRange` 與所要求位數的 `MoneyError.Underlying`。

`Money.from_amount(amount, currency)` 接受既有的 `BigDecimal`，並檢查其小數位數是否符合 `currency.minor_units()`。若不符則回傳帶有預期與實際位數的 `MoneyError.ScaleMismatch`。`money.amount()` 借用精確金額以供檢視。`is_zero()`、`is_negative()`、`is_positive()`、`abs()`、`neg()` 與 `to_text()`（格式化為 `"<amount> <CODE>"`）可對任何 `Money` 值運作且不會失敗。

## 算術與拆分 {#arithmetic-and-splitting}

`add`、`sub`、`compare` 與比較輔助函式 `eq`、`lt`、`gt`、`le` 與 `ge` 皆要求幣別代碼與最小單位精確度相符。不同代碼會產生 `MoneyError.CurrencyMismatch`；相同代碼但不同精確度的描述元則產生 `MoneyError.ScaleMismatch`。若要進行幣別轉換，請由呼叫端提供匯率。

`mul_scalar` 與 `div_scalar` 接受一個 `BigDecimal` 與一個 `RoundingMode`，並將結果捨入至該幣別的精確度。除以零會產生 `MoneyError.DivByZero`。

`split(n)` 將有號金額拆分為 `n` 份。前幾份各依量值多分配一個最小單位，直到餘數分配完畢。這對正數與負數金額皆能保持精確總和。非正數的份數會產生 `MoneyError.InvalidSplit`。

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

## 交叉參考 {#cross-references}

- [十進位算術與精確轉換](./decimal.md)
