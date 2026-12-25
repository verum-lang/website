---
sidebar_position: 18
title: "Money — 통화 인식 화폐 값"
description: "ISO 4217 보조 단위를 지원하는 Currency 타입, 통화 정합성 산술 연산과 균등 분할(fair-split)을 제공하는 Money 타입, 호환되지 않는 통화에 대한 명시적 오류 처리."
status: regression-only
slug: "/ko/docs/stdlib/money"
locale: "ko"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money`는 `BigDecimal` 금액과 통화를 짝짓습니다. 모든 금액은 해당 통화의 최소 단위에 맞는 스케일(자릿수)을 가집니다.

## 통화 (`Currency`) {#currency}

`Currency.code()`는 통화 코드를 `&Text`로 빌려줍니다. `Currency.minor_units()`는 소수점 정밀도를 `Int`로 반환합니다. `Currency.eq(&other)`(및 `==`)는 ISO 코드만 비교합니다. 아래의 사전 정의된 팩토리 함수를 사용하거나, 사용자 정의 서술자(descriptor)를 위해 `Currency.new(code, minor_units)`를 호출하십시오. `core.money`는 모듈 루트에서 `Currency`, 25개의 사전 정의된 팩토리 전체, `Money`, 그리고 `MoneyError`를 재내보내기합니다.

### 사전 정의된 통화 {#predefined-currencies}

| 그룹 | 생성자 | 보조 단위(소수 자릿수) |
|---|---|---|
| 소수점 없음(0자리) | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| 소수점 2자리 | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| 소수점 3자리 | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## `Money` 생성하기 {#constructing-money}

`Money.from_minor_units(units, currency)`는 부호 있는 `BigInt` 단위의 보조 단위 개수를 받습니다. `Money.zero(currency)`는 동일한 스케일의 0을 생성합니다. 두 함수 모두 `Result<Money, MoneyError>`를 반환합니다. 사용자 정의 통화가 `0..=1024` 범위를 벗어난 스케일을 요청하면 `BigDecimalError.ScaleOutOfRange`와 요청된 스케일을 담은 `MoneyError.Underlying` 오류가 발생합니다.

`Money.from_amount(amount, currency)`는 기존 `BigDecimal`을 받아 스케일이 `currency.minor_units()`와 일치하는지 검사합니다. 일치하지 않으면 예상 스케일과 실제 스케일을 담은 `MoneyError.ScaleMismatch`를 반환합니다. `money.amount()`는 검사를 위해 정확한 금액을 빌려줍니다. `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, 그리고 `to_text()`(`"<amount> <CODE>"` 형식)는 어떤 `Money` 값에서도 실패 없이 동작합니다.

## 산술 연산 및 분할 {#arithmetic-and-splitting}

`add`, `sub`, `compare` 및 비교 헬퍼 `eq`, `lt`, `gt`, `le`, `ge`는 통화 코드와 보조 단위 정밀도가 모두 일치해야 합니다. 코드가 다르면 `MoneyError.CurrencyMismatch`를 반환합니다. 코드는 같지만 정밀도가 다른 서술자의 경우 `MoneyError.ScaleMismatch`를 반환합니다. 환전 시에는 호출자가 환율을 제공해야 합니다.

`mul_scalar`와 `div_scalar`는 `BigDecimal`과 `RoundingMode`를 인자로 받습니다. 결과는 해당 통화의 정밀도로 반올림됩니다. 0으로 나누면 `MoneyError.DivByZero`를 반환합니다.

`split(n)`은 부호 있는 금액을 `n`개의 몫으로 나눕니다. 나머지가 소진될 때까지 앞쪽의 각 몫에 절댓값 기준으로 1 보조 단위씩 추가로 배분됩니다. 이를 통해 양수와 음수 금액 모두에서 정확한 합계가 보존됩니다. 양수가 아닌 분할 수를 전달하면 `MoneyError.InvalidSplit`을 반환합니다.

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

## 상호 참조 {#cross-references}

- [십진 산술 및 정확한 변환](./decimal.md)
