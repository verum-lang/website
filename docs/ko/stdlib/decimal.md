---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational & Modular"
description: "표준 라이브러리의 정확 수치 연산: 고정 정밀도 Decimal, 임의 정밀도 BigInt 및 BigDecimal, 정규 Rational 유리수, 모듈러 정수론 프리미티브를 제공합니다."
status: partial
status_detail: "인터프리터 적합성 테스트가 5개 하위 모듈 전체를 다룹니다: bigint, rational, modular는 stable 상태이며, decimal과 bigdecimal은 partial 상태입니다(bigdecimal은 인터프리터 및 네이티브 회귀 커버리지 보유)."
slug: "/ko/docs/stdlib/decimal"
locale: "ko"
canonicalId: "stdlib/decimal"
canonicalSha256: "ac2e541ca9136215"
---

# `core.text.numeric` — 정확 수치 연산 {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric`은 IEEE 754 이진 부동소수점(`Float`)이 표현 오차를 일으키는 워크로드를 위한 Verum의 Ring 2 (`core/rings.toml`의 `data`) 정확 수치 제품군입니다. 다섯 개의 하위 모듈은 모두 컴파일러 내장 함수나 AST 확장 없이 순수 Verum으로 구현되어 있으며, 핵심 항목들은 `core.text.numeric`에서 재내보내집니다:

- **`Decimal`** (`core.text.numeric.decimal`) — 힙 할당이 없는 고정 정밀도 64비트 계수 십진수($\text{coefficient} \times 10^{-\text{scale}}$, $0 \le \text{scale} \le 18$).
- **`BigInt`** (`core.text.numeric.bigint`) — Knuth Algorithm D 나눗셈과 부호 없는 바이트 직렬화를 지원하는 리틀 엔디안 $10^9$ 기수 저장 방식의 임의 정밀도 부호 있는 정수.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — `BigInt` 계수를 기반으로 하는 임의 정밀도 십진수($0 \le \text{scale} \le 1024$); PostgreSQL `NUMERIC`, MySQL `DECIMAL` 및 `core.money.Money`에 사용됩니다.
- **`Rational`** (`core.text.numeric.rational`) — 나눗셈 시 정밀도 손실이 없는 `BigInt` 기반의 정확한 기약분수 `numerator / denominator`($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — `BigInt` 기반 정수론 프리미티브: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`(Tonelli-Shanks), Miller-Rabin `is_probable_prime`, 중국인의 나머지 정리(`crt`, `crt2`).

## 알맞은 수치 타입 선택하기 {#choosing-the-right-numeric-type}

| 워크로드 | 권장 타입 | 이유 |
|---|---|---|
| 약 18자리 유효 숫자 범위 내의 빠른 정확 소수 | `core.text.numeric.Decimal` | 검사된 오버플로와 명시적 `RoundingMode`를 갖춘 무할당 64비트 `Int` 계수 |
| 임의 정밀도 정수, 대용량 카운터, 정수론 | `core.text.numeric.BigInt` | `div_rem`과 바이트 변환을 지원하는 $10^9$ 기수 청크 기반 무제한 부호 있는 정수 |
| 고정밀 소수, 연쇄 금융 승수, PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | 최대 `1024` 스케일을 지원하는 무제한 `BigInt` 계수; 중간 계수 오버플로 없음 |
| 무손실 나눗셈, 정확한 정산 비율 | `core.text.numeric.Rational` | 정규 기약 `BigInt` 분수; `to_bigdecimal`을 통해 표시 시점까지 반올림 지연 가능 |
| 통화 안전 화폐 금액 | [`core.money.Money`](./money.md) | `BigDecimal`과 ISO 4217 `Currency`를 짝지어 최소 단위 스케일을 강제하고 통화 불일치 거부 |
| 모듈러 산술, 소수 판정, CRT, 모듈러 제곱근 | `core.text.numeric.modular` | `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Miller-Rabin의 순수 `BigInt` 구현 |
| 부호 없는 다중 정밀도 RSA / 공개키 바이트 림(limb) | `core.math.big_uint.BigUint` | RFC 8017 바이트 레이아웃과 모듈러 거듭제곱에 최적화된 $2^{32}$ 기수 부호 없는 림 |
| 과학 계산 루프, ML 텐서, 통계 | `Float` | 이진 반올림이 허용될 때의 하드웨어 IEEE 754 `f64` 처리량 |
| 타임스탬프, 바이트 오프셋, 정확한 카운터 | `Int` | 반올림이나 힙 할당 없는 정확한 64비트 정수 |

## 빠른 시작 {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // 은행원 반올림이 적용된 고정 정밀도 Decimal
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // 무손실 Rational 산술
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // 임의 정밀도 BigDecimal -> 정확한 Rational -> 반올림된 BigDecimal
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // BigInt 기반 모듈러 산술
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## 고정 정밀도 십진수 (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal`은 두 개의 64비트 정수로 정확한 10진수 값 $\text{coefficient} \times 10^{-\text{scale}}$을 저장합니다. 모든 연산은 오버플로와 스케일 범위를 검사하고 `Result<Decimal, DecimalError>`를 반환합니다.

### 타입 및 상수 {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // 부호 있는 64비트 정수; 부호를 담음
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
    | HalfEven    // 은행원 반올림 (IEEE 754 기본값; +0.5 편향 제거)
    | HalfUp      // 0에서 멀어지는 방향으로 반올림
    | HalfDown    // 0에 가까운 방향으로 반올림
    | Truncate;   // 0을 향해 무조건 버림
```

- `Decimal`은 `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord`를 구현합니다(`Display`는 `to_text()`를 출력하고, `Debug`는 `Decimal(<value>)`를 출력하며, 동등성/순서는 `compare`를 통해 수치적으로 비교합니다).
- `RoundingMode`는 `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다.
- `DecimalError`는 `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다.

### 생성자, 구성 요소 및 술어 {#constructors-components-and-predicates}

| 메서드 | 시그니처 | 비고 |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | 정규 `(0, 0)` 및 `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | 실패 없는 `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | `scale < 0` 또는 `scale > 18`이면 `ScaleOutOfRange`로 거부 |
| `coefficient` / `scale` | `fn(&self) -> Int` | 정확한 부호 있는 계수 및 소수 자릿수(유지된 후행 0 포함, 예: `-12.340` → `-12340` 및 `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | 부호 분류 |
| `abs` / `neg` | `fn(&self) -> Decimal` | 절댓값 및 부호 반전(스케일 보존) |

### 산술 및 반올림 {#arithmetic-and-rounding}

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

- `add`와 `sub`는 19개 항목의 `10^k` 조회 테이블을 통해 작은 스케일의 피연산자를 정렬하고 검사된 64비트 산술을 수행하며, 정렬이나 덧셈이 64비트 부호 있는 범위를 초과하면 `DecimalError.Overflow`를 반환합니다.
- `mul`은 스케일을 합산하고(`scale > 18`이면 `ScaleOutOfRange`로 거부) 부호 있는 64비트 곱셈 오버플로를 검사합니다(`{0, 1}` 이외의 `k`에 대한 `Int64.MIN * k` 거부).
- `div`는 피연산자 스케일을 정렬하고, 남은 잔여분에 대한 스티키 비트(sticky bit)와 함께 `precision + 1`개의 긴 나눗셈 자릿수를 추출한 뒤 `mode`에 따라 반올림합니다. 나눗셈은 부호를 인식합니다(`precision = 1`일 때 `(-7) / 2`는 `-3.5`).
- `div_round`는 기본값으로 `RoundingMode.HalfEven`을 사용하며, `div_trunc`는 `RoundingMode.Truncate`를 사용하여 `scale = 0`에서 정수 몫을 계산합니다.

`precision = 0`에서 대표적인 절반 동점 `5 / 2 = 2.5`의 결과는 다음과 같습니다:

| 모드 | 결과 | 동점 처리 규칙 |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | 정확한 절반 동점을 짝수 끝자리 쪽으로 반올림 (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | 절반을 0에서 멀어지는 방향으로 반올림 |
| `RoundingMode.HalfDown` | `2` | 절반을 0에 가까운 방향으로 반올림 (스티키 비트가 설정된 경우에만 올림) |
| `RoundingMode.Truncate` | `2` | 반올림 자릿수를 무조건 버림 |

### 비교, 파싱 및 렌더링 {#comparison-parsing-and-rendering}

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

- `compare`는 부호가 다를 때 부호 빠른 경로를 타고, 부호가 같을 때는 스케일을 정렬하며 스케일 정렬 자체가 오버플로될 경우 텍스트 비교로 폴백합니다.
- `parse_decimal`은 선택적 선행/후행 ASCII 공백(`' '`, `'\t'`, `'\n'`, `'\r'`), 선택적 `+` 또는 `-`, 정수 자릿수, 그리고 선택적 `.`과 소수 자릿수를 수락합니다. 음수 경계 쪽으로 누적하여 `Int64.MIN`을 허용하고, 후행 소수 0을 보존하며(`"1.50"` → `coefficient: 150, scale: 2`), 과학적 표기법(`e`/`E`)은 `ParseInvalidShape`로 거부합니다.
- `to_text`는 모든 유효한 `Decimal`을 왕복 변환합니다: `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## 임의 정밀도 정수 (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt`는 부호 플래그와 기수 $10^9$ 청크(`BIGINT_BASE = 1_000_000_000`, `BIGINT_DIGITS_PER_CHUNK = 9`)의 리틀 엔디안 `List<Int>`로 임의로 큰 부호 있는 정수를 표현합니다. 모든 공개 진입점에서 정규 불변식이 유지됩니다: 선행 0 청크가 없고, 각 청크는 `[0, 999_999_999]` 범위에 있으며, 0은 `sign = false`, `digits = []`로 표현됩니다.

### 타입 및 오류 표면 {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // 음수일 때만 true; 0은 항상 sign = false
    public digits: List<Int>,  // 리틀 엔디안 base-10^9 청크
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt`는 `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord`를 구현합니다(`Display`는 `to_text()`를 출력하고, `Debug`는 `BigInt(<value>)`를 출력하며, 동등성/순서는 `compare`에 위임합니다).
- `BigIntError`는 `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다.

### API 요약 {#api-summary}

| 범주 | 시그니처 | 비고 |
|---|---|---|
| 생성자 | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint`는 선행/후행 ASCII 공백과 선택적 `+`/`-`를 허용하며 소수점과 지수는 거부 |
| 술어 및 단항 연산 | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()`은 최하위 청크만 검사($10^9$은 짝수) |
| 산술 | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | 교과서식 `O(N·M)` 곱셈; 다중 청크 나눗셈은 단일 청크 빠른 경로 또는 Knuth Algorithm D 사용. `div_rem`은 0 방향 버림 부호 규약 사용(`rem`은 `self`의 부호를 따름) |
| 비교 | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | 부호 빠른 경로 후 청크 수 및 절댓값 비교 |
| 스칼라 및 텍스트 변환 | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()`는 값이 부호 있는 64비트 `Int`(`Int64.MIN` 포함)에 들어갈 때만 `Maybe.Some(n)` 반환 |
| 부호 없는 바이트 상호 운용 | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | 절댓값 기준 동작(부호 무시); `0`은 빈 리스트로 인코딩됨; 패딩 인코더는 `byte_length() > length`일 때 빈 리스트 반환 |

### 예제 {#example}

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

## 임의 정밀도 십진수 (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal`은 `BigInt` 계수와 최대 `MAX_SCALE_BIG = 1024`까지의 정수 스케일을 결합합니다. 64비트 계수 상한 없이 `Decimal`의 정확한 의미론과 `RoundingMode`를 공유하므로, 연쇄적인 금융 또는 데이터베이스 계산에서 중간 계수 오버플로를 제거합니다.

### 타입 및 상수 {#types-and-constants-1}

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

`BigInt` 계수에 상한이 없으므로 `BigDecimalError`에는 `Overflow` 배리언트가 없습니다. `mul`과 `div`는 결과 스케일이 `MAX_SCALE_BIG`를 초과할 때만 `ScaleOutOfRange`를 반환합니다.

- `BigDecimal`은 `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord`를 구현합니다(`Display`는 `to_text()`를 출력하고, `Debug`는 `BigDecimal(<value>)`를 출력하며, 동등성/순서는 `compare`를 통해 스케일 전반에서 수치적으로 비교합니다).
- `BigDecimalError`는 `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다.

### API 요약 {#api-summary-1}

| 범주 | 시그니처 | 비고 |
|---|---|---|
| 생성자 | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal`은 계수와 스케일을 모두 무손실 보존 |
| 구성 요소 및 술어 | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | 축소 없이 정확한 `&BigInt` 계수 대여 |
| 산술 | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | 모두 `Result<BigDecimal, BigDecimalError>` 반환; `div`는 유지된 자릿수가 0일 때도 정확한 몫의 부호 처리 |
| 비교 및 변환 | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()`은 `coefficient`가 `Int`에 들어가고 `scale`이 `0..=18` 범위일 때만 `Maybe.Some` 반환 (스케일 `19`의 0은 `Maybe.None` 반환) |

---

## 정확한 유리수 (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational`은 `BigInt` 기반의 정규 기약분수 `numerator / denominator`로 정확한 유리수를 표현합니다:

- `denominator > 0`이 항상 성립합니다(부호는 `numerator`에 담김).
- 모든 연산 후 `gcd(|numerator|, denominator) == 1`이 유지됩니다.
- 0은 정규적으로 `0 / 1`입니다.

### 타입 및 오류 표면 {#types-and-error-surface-1}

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

- `Rational`은 `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord`를 구현합니다(`Display`는 `to_text()`를 출력하고, `Debug`는 `Rational(<value>)`를 출력하며, 동등성/순서는 `compare`에 위임합니다).
- `RationalError`는 `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다.

### API 요약 {#api-summary-2}

| 범주 | 시그니처 | 비고 |
|---|---|---|
| 생성자 | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational`은 슬래시 형식(`"3/4"`, `"-22/7"`), 정수 형식(`"-7"`), 소수 형식(`"-12.340"` → `-617/50`) 수락; `"x/0"`은 `DenominatorIsZero`로 거부 |
| 술어 및 단항 연산 | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()`은 `0`에 대해 `DenominatorIsZero` 오류 반환 |
| 정확한 산술 | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | 네 연산 모두 정확하며 유클리드 GCD를 통해 자동 기약분수화 |
| 비교, 렌더링 및 반올림 | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()`는 `denominator == 1`이면 `"num"`, 그렇지 않으면 `"num/den"` 렌더링; `to_bigdecimal`은 경계에서 유한 스케일로 변환 |

### 정확한 타입 간 변환 {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)`는 정확한 계수와 스케일을 보존합니다.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()`은 계수가 `Int`에 들어가고 스케일이 `0..=18`일 때만 성공합니다.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)`와 `Rational.from_bigdecimal(&bd)`는 기약분수를 정확히 구성합니다(예: `-12.340`은 `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)`는 정확한 분수를 요청된 십진 스케일로 반올림합니다.

---

## 모듈러 산술 및 정수론 (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular`는 `[0, m)`(음이 아닌 잉여류)으로의 수학적 유클리드 축약을 사용하여 `BigInt` 기반의 정수론 알고리즘을 제공합니다.

### 오류 분류 체계 {#error-taxonomy}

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

`ModularError`는 `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다.

### 함수 {#functions}

| 함수 | 시그니처 | 의미론 및 오류 조건 |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | 음이 아닌 유클리드 최대공약수; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | 음이 아닌 최소공배수 `\|a * b\| / gcd(a, b)`; 피연산자 중 하나가 `0`이면 `0` 반환 |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | `a * s + b * t == g`를 만족하는 `(g, s, t)`를 반환하는 반복적 확장 유클리드 알고리즘 |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | 제곱-곱셈법 $base^{exp} \bmod m$; `m == 1`이면 `0`, (`m > 1`에서) `exp == 0`이면 `1`; `m == 0`(`ZeroModulus`) 및 `exp < 0`(`NegativeExponent`) 거부 |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | `ext_gcd`를 통해 $a \cdot x \equiv 1 \pmod m$을 만족하는 유일한 $x \in [0, m)$ 계산; `m == 0`(`ZeroModulus`) 또는 $\gcd(a, m) \ne 1`(`NoInverse`) 거부 |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Tonelli-Shanks 모듈러 제곱근(홀수 소수 `p`에 대해 $x^2 \equiv a \pmod p$), $p \equiv 3 \pmod 4$에 대한 닫힌 형식 빠른 경로 포함. $p < 3$ 또는 짝수 `p`(`NotPrime`)와 오일러 판정법에 의한 비잉여(`NotQuadraticResidue`) 거부. 호출자는 `p`가 소수임을 보장해야 함 |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | 호출자가 제공한 증거자(witness)에 대한 결정론적 Miller-Rabin 소수 판별법(`[2, n - 2]` 바깥의 증거자는 건너뜀). `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}`을 사용하면 $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$에 대해 결정론적 |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | 유일한 $x \in [0, \prod m_i)$를 반환하는 구성적 중국인의 나머지 정리; 길이 불일치(`LengthMismatch`), 빈 리스트(`EmptyInput`), 0 모듈러스(`ZeroModulus`) 또는 서로소가 아닌 모듈러스(`NotCoprime`) 거부 |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | 두 모듈러스에 대한 `crt` 편의 래퍼 |

### 예제: CRT, Tonelli-Shanks 및 Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // 확장 유클리드 항등식: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // 중국인의 나머지 정리: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // 모듈러 제곱근: r^2 ≡ 10 (mod 13) => r = 6 또는 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // 결정론적 Miller-Rabin 검사
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## 표준 프로토콜 구현 {#standard-protocol-implementations}

`core.text.numeric`의 모든 수치 값 타입과 오류 타입은 표준 포매팅, 복제 및 동등성 프로토콜을 구현합니다(순서가 있는 모든 수치 값에는 `Ord`, 스택 할당 타입에는 `Copy` 구현):

| 타입 | 구현된 프로토콜 | 비고 |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord`는 `compare`를 통해 스케일 전반에서 수치적으로 비교; `Display`는 `to_text()`, `Debug`는 `Decimal(<value>)` 출력 |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display`와 `Debug`는 배리언트 이름(`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) 출력 |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | 힙 기반 `List<Int>`(`Copy` 아님); `Display`는 `to_text()`, `Debug`는 `BigInt(<value>)` 출력 |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `BigInt` 기반(`Copy` 아님); `PartialEq`/`Eq`/`Ord`는 `compare`를 통해 스케일 전반에서 수치적으로 비교 |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `BigInt` 기반(`Copy` 아님); `Display`는 `to_text()`, `Debug`는 `Rational(<value>)` 출력 |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | 배리언트 및 필드 전반의 구조적 동등성 |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | 배리언트 및 필드 전반의 구조적 동등성 |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | 배리언트 및 필드 전반의 구조적 동등성 |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | 배리언트 및 필드 전반의 구조적 동등성 |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | 배리언트 및 필드 전반의 구조적 동등성 |

---

## PostgreSQL `NUMERIC`과의 통합 {#integration-with-postgresql-numeric}

`core.database.postgres.wire.codec`의 PostgreSQL 바이너리 와이어 코덱은 `Decimal`과 임의 정밀도 `BigDecimal`을 모두 PostgreSQL의 10000진법 `NUMERIC` 와이어 포맷에 직접 연결합니다:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// 무할당 정수 빠른 경로:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// 고정 정밀도 Decimal 인코더 (BigDecimal을 거쳐 공유 10000진법 인코더로 위임):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// 임의 정밀도 BigDecimal 인코더 (전체 PostgreSQL NUMERIC 범위):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// 편의 텍스트 인코더 (parse_bigdecimal로 파싱하여 18자리 제한 제거):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// BigDecimal로의 바이너리 와이어 디코더 (PostgreSQL NaN 및 ±Infinity 거부):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## 현재 경계 {#v0-boundaries-and-v1-follow-ups}

| 표면 | 현재 동작 | 비고 |
|---|---|---|
| `Decimal` 정밀도 및 스케일 | 64비트 `Int` 계수(유효 숫자 약 18자리), 스케일 `0..=18` | 값이 64비트 범위나 스케일 `18`을 초과할 때는 `BigDecimal` 사용 |
| `BigDecimal` 정밀도 및 스케일 | 무제한 `BigInt` 계수, 스케일 `0..=1024`(`MAX_SCALE_BIG`) | 곱셈 연쇄에서 과도한 메모리 증가를 막기 위해 스케일 상한 적용 |
| `Decimal` / `BigDecimal` 혼합 연산 | 명시적 변환 필요 | `BigDecimal.from_decimal(&d)` 또는 `bd.try_to_decimal()`로 변환 |
| 나눗셈 및 반올림 | `div(&other, precision, mode)`, `div_round`(`HalfEven`), `div_trunc` 지원 | `Decimal`과 `BigDecimal` 모두에서 사용 가능; `Rational.div`는 정확함 |
| 과학적 표기법 파싱 | `parse_decimal` / `parse_bigdecimal`에서 미지원 | 표준 십진 형식 제공 필요(예: `"1.5e3"` 대신 `"1500"`) |
| 제곱근 및 초월 함수 | `Decimal` / `BigDecimal`에서 미지원 | 홀수 소수 기반 `BigInt`에서는 모듈러 제곱근(`mod_sqrt`) 지원 |
| `BigInt` 곱셈 및 바이트 상호 운용 | 교과서식 `O(N·M)` 곱셈; `O(N^2)` $10^9$ 기수 ↔ 256 기수 변환 | 큰 부호 없는 $2^{32}$ 기수 암호화 림에는 `core.math.big_uint.BigUint` 사용 |
| `mod_sqrt` 및 `is_probable_prime` | `mod_sqrt`는 홀수 소수 `p`를 가정(비잉여 탐색 최대 `10_000`, 루프 반복 최대 `1_024`); `is_probable_prime`은 명시적 증거자 전달 | 소수성이 이미 보장되지 않은 경우 `is_probable_prime`으로 `p` 검증 필요 |

## 적합성 상태 {#conformance-status}

| 하위 모듈 | 상태 | 적합성 스위트 |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## 함께 보기 {#see-also}

- **[표준 라이브러리 → money](./money.md)** — `BigDecimal` 위에 구축된 통화 인식 `Money`.
- **[표준 라이브러리 → PostgreSQL](./database-postgres.md)** — `Decimal`과 `BigDecimal`을 사용하는 바이너리 `NUMERIC` 와이어 코덱.
- **[표준 라이브러리 → text](./text.md)** — `Text`, 포매팅 및 파싱 유틸리티.
- **[표준 라이브러리 → math](./math.md)** — 부동소수점 수학 및 `core.math.big_uint.BigUint`.
