---
sidebar_position: 18
title: "Money — 通貨対応の金額型"
description: "ISO 4217 の最小単位を持つ Currency 型、通貨整合的な算術演算・均等分割・非互換通貨に対する明示的エラーを備えた Money 型です。"
status: regression-only
slug: "/ja/docs/stdlib/money"
locale: "ja"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` は `BigDecimal` 型の金額と通貨を組み合わせた型です。すべての金額は、その通貨の最小単位に応じたスケール（小数点以下の桁数）を持ちます。

## Currency {#currency}

`Currency.code()` は通貨コードを `&Text` として借用します。`Currency.minor_units()` はその十進精度を `Int` として返します。`Currency.eq(&other)`（および `==`）は ISO コードのみを比較します。下記の定義済みファクトリを使用するか、カスタム通貨記述子を作成するには `Currency.new(code, minor_units)` を呼び出してください。`core.money` はモジュールルートで `Currency`、25 個すべての定義済みファクトリ、`Money`、および `MoneyError` を再エクスポートします。

### 定義済み通貨 {#predefined-currencies}

| グループ | コンストラクタ | 最小単位桁数（Minor units） |
|----------|----------------|-----------------------------|
| 小数なし（0 桁） | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| 小数 2 桁 | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| 小数 3 桁 | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## 金額の構築 {#constructing-money}

`Money.from_minor_units(units, currency)` は最小単位の符号付きカウントである `BigInt` を受け取ります。`Money.zero(currency)` は同じスケールでゼロを構築します。どちらも `Result<Money, MoneyError>` を返します。カスタム通貨で `0..=1024` の範囲外のスケールが要求された場合、エラーは `BigDecimalError.ScaleOutOfRange` と要求されたスケールを保持する `MoneyError.Underlying` になります。

`Money.from_amount(amount, currency)` は既存の `BigDecimal` を受け取り、そのスケールが `currency.minor_units()` と一致するかを検査します。不一致の場合は、期待されるスケールと実際のスケールを伴う `MoneyError.ScaleMismatch` を返します。`money.amount()` は検査のために正確な金額を借用します。`is_zero()`、`is_negative()`、`is_positive()`、`abs()`、`neg()`、および `to_text()`（`"<amount> <CODE>"` 形式で整形）は任意の `Money` 値に対して失敗することなく動作します。

## 算術演算と分割 {#arithmetic-and-splitting}

`add`、`sub`、`compare`、および比較ヘルパー `eq`、`lt`、`gt`、`le`、`ge` では、通貨コードと最小単位精度が一致している必要があります。コードが異なる場合は `MoneyError.CurrencyMismatch` になります。同じコードで精度が異なる記述子の場合は `MoneyError.ScaleMismatch` になります。通貨換算を行う場合は、呼び出し元が為替レートを指定します。

`mul_scalar` と `div_scalar` は `BigDecimal` と `RoundingMode` を受け取ります。これらは結果を通貨の精度へ丸めます。ゼロ除算は `MoneyError.DivByZero` になります。

`split(n)` は符号付きの金額を `n` 個の取り分に分割します。余りがなくなるまで、先頭の各取り分に絶対値ベースで 1 最小単位ずつ余分に加算されます。これにより、正の金額でも負の金額でも正確な合計値が保存されます。正でない分割数を指定すると `MoneyError.InvalidSplit` になります。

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

## 相互参照 {#cross-references}

- [十進算術演算と正確な変換](./decimal.md)
