---
sidebar_position: 18
title: "Money — 통화 인식 화폐 값"
description: "통화 검사 산술, 명시적 반올림 및 잔여액 보존 분할을 지원하는 ISO 4217 Currency 기술자와 BigDecimal 기반 Money 값입니다."
status: partial
status_detail: "core-tests/money/currency와 core-tests/money/money는 ISO 4217 Currency 기술자, MoneyError ADT, 그리고 BigDecimal 기반 Money 생성자, 통화 검사 산술, 명시적 반올림, 잔여액 보존 분할, 비교 및 ISO 포매팅에 대한 인터프리터 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도의 검증이 필요합니다."
slug: "/ko/docs/stdlib/money"
locale: "ko"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — 통화 인식 화폐 값 {#core-money-currency-aware-monetary-values}

`core.money`는 **Ring 5 (domain)**에서 정확한 통화 태그 기반 금융 산술을 제공합니다. 각 `Money` 값은 임의 정밀도 `BigDecimal` 금액과 ISO 4217 `Currency` 기술자를 짝지어, 소수 스케일이 항상 해당 통화의 보조 단위(minor-unit) 정밀도와 일치하도록 강제합니다(예: `USD`는 소수점 `2`자리, `JPY`는 `0`자리, `BHD`는 `3`자리).

모듈 루트(`mount core.money.{Money, MoneyError, Currency, usd, eur};`) 또는 정의 하위 모듈인 `core.money.currency`와 `core.money.money`에서 타입과 미리 정의된 통화 생성자를 직접 마운트하십시오.

## 화폐 또는 수치 API 선택하기 {#choosing-a-monetary-or-numeric-api}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| 통화 및 보조 단위 스케일이 강제되는 정확한 원장 금액, 가격, 청구서 및 잔액 | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (`core.money`에서 재내보내기) |
| ISO 4217 통화 메타데이터 및 미리 정의된 25개의 0/2/3자리 소수 팩토리 | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()` 등 | `core.money.currency` (`core.money`에서 재내보내기) |
| 명시적 반올림을 적용한 세율/비율 스케일링 및 잔여액 보존 청구서 분할 | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| 무차원 비율, 백분율, 베이시스 포인트 및 임의 정밀도 중간 계산식 | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| 비금융 과학 또는 기하 부동소수점 수학 | `Float` / `Float32` | `core.base` / `core.math` |

## 빠른 시작 {#quick-start}

다음 예제는 청구서 소계를 계산하고, 은행원 반올림(`RoundingMode.HalfEven`)으로 8.25%의 판매세를 적용한 뒤, 1센트도 잃거나 만들어내지 않고 세 명의 지불자에게 최종 합계를 분할합니다:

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

    // 108.25 USD = 10825 센트 = 3 * 3608 + 잔여 1센트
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

## 모듈 구성 {#module-layout}

| 모듈 | 내보내는 항목 |
| --- | --- |
| `core.money` | `Currency`, 미리 정의된 25개 ISO 4217 통화 팩토리 전체, `Money`, `MoneyError`의 루트 재내보내기. |
| `core.money.currency` | `Currency` 기술자 타입, 고유 메서드, 프로토콜 구현, 그리고 미리 정의된 25개 통화 팩토리. |
| `core.money.money` | `Money` 값 타입, 생성자, 술어, 산술, 공정 분할, 비교, 렌더링 및 `MoneyError`. |

## `Currency` {#currency}

`Currency`는 통화 코드와 보조 단위 소수 정밀도를 비공개 필드에 저장합니다. `Text`가 참조 카운팅되므로 복제(clone) 비용이 저렴합니다. `Currency`는 `Clone`, `Display`(`"USD"` 같은 ISO 코드만 렌더링), `Debug`, `PartialEq`, `Eq`를 구현합니다.

| 메서드 | 시그니처 | 설명 |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | 사용자 정의 통화 기술자를 생성합니다. ISO 코드의 유효성과 보조 단위 정밀도는 호출자의 책임입니다. |
| `code` | `fn code(&self) -> &Text` | ISO 4217 통화 코드를 대여합니다. |
| `minor_units` | `fn minor_units(&self) -> Int` | 소수 정밀도(1 보조 단위의 소수 자릿수)를 반환합니다. |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | ISO 코드만으로 두 통화를 비교합니다(`PartialEq` / `==`와 일치). |

### 미리 정의된 ISO 4217 팩토리 {#predefined-iso-4217-factories}

인자 없는 25개 팩토리 함수는 모두 `Currency` 값을 반환하며 `core.money`에서 재내보내집니다:

| 보조 단위 자릿수 | 생성자 |
| --- | --- |
| `0` (소수 하위 단위 없음) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (센트 / 표준) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (필스 / 밀림) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money`는 `BigDecimal` 금액과 `Currency`를 비공개로 저장하며, 모든 생성자와 연산에서 `money.amount().scale() == money.currency().minor_units()` 불변식을 유지합니다. 고정 너비 64비트 `Decimal` 대신 `BigDecimal`을 사용하므로 큰 원장 합계나 고정밀 중간 곱에서 조용한 오버플로가 발생하지 않습니다.

### 생성자 및 접근자 {#constructors-and-accessors}

| 메서드 | 시그니처 | 동작 |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | 기존 `BigDecimal`을 감쌉니다. 스케일 불일치는 `MoneyError.ScaleMismatch { expected, actual }`로 거부합니다. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | 보조 단위의 부호 있는 정수 개수로부터 정확한 금액을 생성합니다. `BigDecimal`의 `0..=1024` 범위를 벗어난 스케일은 `MoneyError.Underlying`을 통해 거부합니다. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | `currency.minor_units()` 스케일의 0 금액을 생성합니다. |
| `amount` | `fn amount(&self) -> &BigDecimal` | 기반이 되는 정확한 `BigDecimal` 금액을 대여합니다. |
| `currency` | `fn currency(&self) -> &Currency` | 연결된 `Currency` 기술자를 대여합니다. |

### 술어, 부호 연산 및 렌더링 {#predicates-sign-operations-and-rendering}

이 연산들은 절대로 실패하지 않으며 통화와 스케일을 보존합니다:

| 메서드 | 시그니처 | 설명 |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | 금액이 0과 같을 때만 `true`. |
| `is_negative` | `fn is_negative(&self) -> Bool` | 금액이 엄격히 0보다 작을 때만 `true`. |
| `is_positive` | `fn is_positive(&self) -> Bool` | 금액이 엄격히 0보다 클 때만 `true`. |
| `abs` | `fn abs(&self) -> Money` | 같은 통화로 음이 아닌 절댓값을 반환. |
| `neg` | `fn neg(&self) -> Money` | 같은 통화로 부호가 반전된 금액을 반환. |
| `to_text` | `fn to_text(&self) -> Text` | 후행 소수 0을 유지한 채 `"<amount> <ISO_CODE>"` 형식으로 포맷 (예: `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`). |

### 산술 및 공정 분할 {#arithmetic-and-fair-splitting}

| 메서드 | 시그니처 | 동작 |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | 정확한 합 `self + other`. 통화가 일치하지 않으면 `CurrencyMismatch` 또는 `ScaleMismatch`로 실패. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | 정확한 차 `self - other`. `add`와 동일한 통화 일치 계약 적용. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | 무차원 `BigDecimal` 스칼라를 곱하고 `mode`를 사용하여 `currency.minor_units()`로 반올림. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | 무차원 `BigDecimal` 스칼라로 나누고 `currency.minor_units()`로 반올림. 0으로 나누면 `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | 정확한 합이 `self`와 같은 `n`개의 몫으로 분할. 양수가 아닌 `n`은 `MoneyError.InvalidSplit`. |

### 비교 {#comparisons}

모든 비교 연산은 통화 일치를 검증하고 `Result`를 반환하므로 서로 다른 통화 간의 비교가 조용히 정렬되는 일이 없습니다:

| 메서드 | 시그니처 | 설명 |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | 단일 통화 내 3방향 비교 (`Less`, `Equal`, `Greater`). |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | 동등성 검사 (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | 엄격히 작음. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | 엄격히 큼. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | 작거나 같음. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | 크거나 같음. |

## 공정 잔여액 분할 {#fair-remainder-splitting}

`split(n)`은 금액을 부호 있는 보조 단위 정수 개수 $M$으로 변환한 뒤 0 방향 버림 나눗셈으로 몫 $q = M / n$과 나머지 $r = M \bmod n$을 계산하여, 남은 $|r|$개의 보조 단위를 첫 $|r|$개 몫에 하나씩 분배합니다:

- 양수 금액의 경우, 첫 $r$개의 몫은 $q + 1$ 보조 단위를 받고 나머지 $n - r$개의 몫은 $q$를 받습니다.
- 음수 금액의 경우, 첫 $|r|$개의 몫은 $q - 1$ 보조 단위(0에서 1단위 더 먼 값)를 받고 나머지 $n - |r|$개의 몫은 $q$를 받습니다.

반환된 몫들의 합은 반올림 오차 없이 항상 원래의 `Money` 값과 정확히 일치합니다.

## 오류 분류 체계 {#error-taxonomy}

`MoneyError`는 `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다:

| 배리언트 | 공개 필드 | 반환 조건 |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` 또는 비교 연산에 서로 다른 ISO 통화 코드를 가진 피연산자가 전달된 경우. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount`에 `currency.minor_units()`와 다른 스케일의 `BigDecimal`이 전달되었거나, 두 피연산자가 ISO 코드는 같지만 서로 다른 사용자 정의 `minor_units`를 가진 경우. |
| `DivByZero` | *(없음)* | `div_scalar`에 0인 `divisor`가 전달된 경우. |
| `InvalidSplit` | `reason: Text` | `split(n)`에 `n <= 0`이 전달된 경우. |
| `Underlying` | `source: BigDecimalError` | 기반 `BigDecimal` 연산이 실패한 경우 (예: `0..=1024` 범위를 벗어난 사용자 정의 통화에 대한 `BigDecimalError.ScaleOutOfRange`). |

:::note{title="MoneyError.Underlying의 동등성 비교"}
`BigDecimalError`는 `PartialEq`와 `Eq`를 구현하지만, `MoneyError`의 `PartialEq` 구현은 현재 감싸진 `source` 페이로드를 검사하지 않고 임의의 두 `MoneyError.Underlying` 배리언트를 동등한 것으로 비교합니다. `BigDecimalError` 원인을 구별해야 할 때는 `MoneyError.Underlying { source }`에 직접 매칭하고 `source` 값을 `==`로 비교하십시오.
:::

## 안전성, 정밀도 및 메모리 의미론 {#safety-precision-and-memory-semantics}

- **무제한 정밀도:** `Money`는 고정 너비 64비트 정수 대신 `BigInt`로 뒷받침되는 `BigDecimal`을 저장합니다. 큰 자금 합계와 고정밀 스칼라 곱이 조용히 래핑되거나 유효 숫자를 잃지 않습니다. 작은 금액을 핫 패스의 고정 너비 산술로 연결할 때는 `money.amount().try_to_decimal()`을 확인하십시오.
- **스케일 불변식:** 모든 `Money` 생성자와 연산은 `money.amount().scale() == money.currency().minor_units()`를 보장합니다. `mul_scalar`와 `div_scalar` 모두 명시적인 `RoundingMode`(`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`)를 요구하므로 호출 지점에서 반올림 정책이 항상 드러납니다.
- **무복사 검사:** `amount()`, `currency()`, `Currency.code()`는 기반 버퍼를 복제하지 않고 CBGR(권한 기반 세대 참조) 검사된 빌림(`&BigDecimal`, `&Currency`, `&Text`)을 반환합니다. `Currency`를 복제하면 `Text` 코드의 참조 카운트만 증가합니다.

### 명시적 통화 변환 및 오류 처리 {#explicit-currency-conversion-and-error-handling}

`add`, `sub` 및 비교 연산은 일치하지 않는 통화를 거부하므로, 통화 간 변환은 호출자가 제공한 환율로 명시적으로 수행합니다:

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

## 주의 사항 및 현재 제한 사항 {#pitfalls-and-current-limitations}

:::warning{title="교차 통화 및 사용자 정의 스케일 검사"}
`Currency.eq`(및 `==`)는 ISO 코드만 비교하는 반면, `Money` 연산은 ISO 코드와 `minor_units`를 **모두** 검증합니다. `Currency.new("USD", 2)`와 `Currency.new("USD", 4)` 같은 두 사용자 정의 기술자는 `Currency` 값으로서는 같게 비교되지만, 이들로 생성한 `Money` 값을 더하면 `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`를 반환합니다.
:::

- **`Money`의 프로토콜 구현:** `Money`는 현재 `Clone`, `PartialEq`, `Eq`, `Ord`, `Display`, `Debug`를 구현하지 않습니다. `==`, `<` 또는 직접 포맷 보간 대신 `a.eq(&b)?`, `a.compare(&b)?`, `a.to_text()`를 사용하십시오.
- **내장 환율 변환 없음:** 교차 통화 산술은 항상 거부됩니다. 통화를 변환하려면 명시적 `BigDecimal` 환율을 곱하고 대상 통화의 보조 단위 스케일로 새 `Money` 값을 생성하십시오.
- **런타임 ISO 4217 조회 또는 로캘 포매팅 없음:** 미리 정의된 25개 생성자와 `Currency.new`만 존재하며, `to_text()`는 통화 기호나 로캘 자릿수 구분 없이 항상 `"<amount> <ISO_CODE>"`를 방출합니다.

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 루트 재내보내기 전용. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — 미리 정의된 ISO 4217 팩토리, `Currency.new`, `Currency.eq` 및 속성 법칙이 인터프리터에서 통과함. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — `MoneyError` ADT 커버; `Money` 산술 커버리지는 `BigDecimal` 안정화에 의존. |

## 함께 보기 {#see-also}

- [십진 산술 및 정확한 변환](./decimal.md) — `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `RoundingMode`.
- [텍스트 처리](./text.md) — `Text` 포매팅 및 파싱 프리미티브.
