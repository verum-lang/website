---
sidebar_position: 17
title: "core.text.numeric.decimal — 고정 정밀도 십진 산술"
description: "통화, 금융 및 무손실 수치 워크로드를 위한 기본 고정 정밀도 Decimal 타입입니다. 은행원 반올림 시맨틱으로 파싱, 렌더링, 덧셈, 뺄셈, 곱셈, 나눗셈 및 비교를 지원합니다."
status: partial
slug: "/ko/docs/stdlib/decimal"
locale: "ko"
canonicalId: "stdlib/decimal"
canonicalSha256: "d8e2af3e56f2a031"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal`은 이진 부동소수점(`Float = f64`)이 적합하지 않은 통화 금액,
금융 계산, 과학 계측기 측정값, PostgreSQL `NUMERIC` 매개변수 바인딩 등의
사례를 위한 기본 표준 라이브러리 타입입니다. 값은 정확히 다음과 같이
표현됩니다.

```text
value = coefficient × 10^(-scale)
```

이 구현은 **순수 표준 라이브러리(pure stdlib)**로 작성되어 새로운 AST 노드나
새로운 컴파일러 내장 함수(intrinsic)가 필요하지 않습니다. 모든 연산은
오버플로우를 검사하며, 표현 범위가 결과를 담을 수 없을 때는 정확한
`DecimalError` 배리언트를 반환합니다.

## Decimal을 사용해야 하는 경우 {#when-to-use-decimal}

| 워크로드 | 권장 타입 | 이유 |
|---|---|---|
| 통화 (USD, EUR, JPY 등) | `Decimal` | 부동소수점 반올림은 대규모 연산에서 실제 금액 손실을 유발합니다. |
| PG `NUMERIC` 매개변수 바인딩 | `Decimal` | 이제 바이너리 인코딩이 `encode_numeric_from_decimal`을 통해 연결됩니다. |
| 자릿수(scale)가 알려진 과학 측정값 | `Decimal` | 계측기의 분해능을 손실 없이 정확히 보존합니다. |
| 통계, 고속 루프, 머신러닝 | `Float` | `Decimal`은 연산당 비용이 더 크므로, 정확성이 반드시 필요한 경우에만 사용합니다. |
| 나노초 미만 타임스탬프 | `Int` ns | 시간 값은 반올림되어서는 안 됩니다. |

## 타입 인터페이스 {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // 부호 있는 i64; 값의 부호는 coefficient의 부호를 따름
    scale:       Int,    // 0 ≤ scale ≤ 18
};

public type DecimalError is
      ParseEmpty
    | ParseInvalidChar { byte_offset: Int, byte: Int }
    | ParseInvalidShape { reason: Text }
    | ScaleOutOfRange   { scale: Int }
    | Overflow          { op: Text }
    | DivByZero;

public type RoundingMode is
      HalfEven    // 은행원 반올림 (IEEE 754 기본값; +0.5 편향 제거)
    | HalfUp      // 0에서 먼 쪽으로 반올림 (사사오입)
    | HalfDown    // 0에 가까운 쪽으로 반올림
    | Truncate;   // 0을 향해 무조건 버림
```

`MAX_SCALE = 18`은 적어도 하나의 유효 숫자를 유지하면서 `i64`
가수부(`coefficient`) 안에 들어갈 수 있는 최대 자릿수(scale)입니다.
이 범위를 벗어나 생성하려고 하면 `ScaleOutOfRange { scale }` 오류가 발생합니다.

## 생성자 {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero`와 `one`은 각각 정규 표현인 `(coefficient: 0, scale: 0)`과
`(coefficient: 1, scale: 0)`을 반환합니다. `from_int`는 실패하지 않습니다.
`from_parts`는 `scale ∉ [0, 18]`인 경우를 거부합니다.

## 정확한 구성 요소 및 변환 {#exact-components-and-conversions}

`coefficient()`는 부호 있는 정수를 반환하고, `scale()`은 후행 0을 포함한 소수점 이하 자릿수를 반환합니다. 예를 들어 `-12.340`의 구성 요소는 `-12340`과 `3`입니다. 두 메서드 모두 십진수 값을 차용(borrow)합니다. 고정 크기 `Decimal`은 `Int` 가수부를 반환하고, `BigDecimal`은 공유 참조 `&BigInt`를 반환합니다.

`BigDecimal.from_decimal(&value)`는 두 구성 요소를 모두 보존합니다. 반대 방향으로, `try_to_decimal()`은 가수부가 `Int` 범위 안에 들어가고 scale이 `0..=18` 범위 안에 있을 때 `Maybe.Some`을 반환합니다. 가수부나 scale이 이보다 크면(scale이 19인 0 포함) `Maybe.None`을 반환합니다. `Rational.from_decimal`과 `Rational.from_bigdecimal`은 기약 분수를 정확하게 구성합니다. 예를 들어 `-12.340`은 `-617/50`이 됩니다.

## 술어 {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## 산술 연산 {#arithmetic}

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
public fn div_trunc(&self, other: &Decimal)                  -> Result<Decimal, DecimalError>;
```

`add`와 `sub`는 19개 항목으로 구성된 `POW10` 테이블을 통해 소수점 자릿수(scale)를 맞춘 뒤
`checked_add` / `checked_sub`로 가수부를 더하거나 뺍니다. `mul`은 가수부 곱셈을 위해
`i128` 중간 표현을 사용한 뒤 다시 범위를 좁힙니다.

`div`는 i64 가수부에 대해 표준 필산 나눗셈(long division)을 수행하며,
`precision + 1`단계의 나눗셈을 반복합니다(+1은 반올림 자리입니다).
루프 이후의 나머지를 통해 스티키 비트(sticky bit)를 추적하고,
`(round_digit, sticky)` 튜플에 반올림 정책을 적용합니다. 나눗셈은 **부호를 인식**하므로
`(-7) / 2`를 `HalfEven`으로 계산하면 `-3.5`가 됩니다.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### 반올림 모드 시맨틱 {#rounding-mode-semantics}

대표적인 중간값 경계인 `5/2 = 2.5`의 경우:

| 모드 | 결과 | 비고 |
|---|---|---|
| `HalfEven` | `2` | 마지막으로 표현 가능한 자릿수가 짝수가 되도록 선택 (2는 짝수, 3은 홀수 → 2) |
| `HalfUp` | `3` | 절반값을 0에서 먼 쪽으로 반올림 |
| `HalfDown` | `2` | 절반값을 0에 가까운 쪽으로 반올림 |
| `Truncate` | `2` | 반올림 자릿수를 버림 |

`HalfEven`은 일반적인 `HalfUp`이 여러 연산에 걸쳐 누적시키는 체계적인
+0.5 편향을 제거하므로 `div_round`의 기본값으로 사용됩니다.

## 비교 {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare`는 부호 빠른 경로(sign-fast-path)를 사용하여 부호가 다르면 가수부를 확인하지 않고
순서를 결정합니다. 부호가 같은 경우에는 자릿수(scale)를 맞추어 가수부를 직접 비교합니다.
자릿수 정렬 과정에서 오버플로우가 발생하는 예외적인 경우에는, 느리지만 항상 정확한
렌더링된 텍스트 비교로 대체(fallback)합니다.

## 파싱 및 렌더링 {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal`은 표준 십진수 문법을 허용합니다.

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

현재 `parse_decimal`에서는 과학적 표기법(지수 표기)을 지원하지 않습니다.
소수부의 후행 0은 **보존**되므로, `parse_decimal("1.50")`은
`(coefficient: 150, scale: 2)`를 생성하고 `to_text`는 `"1.50"`을 출력합니다.

`to_text`는 정규 텍스트 형식과 바이트 단위로 정확히 일치합니다.
왕복 변환(round-trip) 속성: 올바르게 구성된 모든 `Decimal d`에 대해
`parse_decimal(d.to_text()) = Ok(d)`가 성립합니다.

## PostgreSQL `NUMERIC`과의 통합 {#integration-with-postgresql-numeric}

`core.db.postgres.codec`에 위치한 PG 와이어 코덱은 모두 `Decimal`을 통해
연결되는 두 가지 인코더를 제공합니다.

```verum
// 정수 빠른 경로 (Decimal 할당 없음).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Decimal 기반 인코더 (정수가 아닌 값).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// 편의 래퍼: Text → Decimal → 인코딩.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

모든 `NUMERIC` 매개변수 바인딩은 PostgreSQL 측 정밀도를 온전히 유지하는
바이너리 와이어 경로를 사용합니다.

## 현재 제약 사항 {#v0-boundaries-and-v1-follow-ups}

| 기능 영역 | 현재 동작 | 비고 |
|---|---|---|
| 가수부 정밀도 | `Int` (i64, 약 18자리 유효 숫자) | 임의 정밀도 `BigInt` 가수부는 구현되어 있지 않음 |
| 자릿수(scale) 범위 | `[0, 18]` | 64비트 가수부 범위로 제한됨 |
| 과학적 표기법 파싱 | 지원하지 않음 | 십진수 형식 사용 필요 (예: `"1.5e3"` 대신 `"1500"`) |
| 제곱근, 초월 함수 | 지원하지 않음 | 확장 정밀도 중간 표현이 필요함 |
| 나눗셈 | 지원됨 (`RoundingMode.HalfEven` 기본값) | `div_rounded`를 통한 명시적 반올림 모드 지원 |
| 은행원 반올림 | 지원됨 (`RoundingMode.HalfEven`) | 기본 동점 처리(tie-breaking) 모드 |

## 테스트 {#testing}

포괄적인 기능 테스트 픽스처는
`vcs/specs/L2-standard/text/numeric_decimal.vr`에 있으며 다음 항목을 검증합니다.

- 모든 생성자 및 모든 오류 경로
- 덧셈 / 뺄셈 / 곱셈의 자릿수 정렬 및 오버플로우 감지
- 대표적인 `5/2` 중간값에 대한 네 가지 반올림 모드 전부
- `i64::MIN` 포화를 포함한 부호 전파
- 후행 0 보존을 포함한 왕복 파싱 / 렌더링 정확성

## 상호 참조 {#cross-references}

- [PostgreSQL 와이어 코덱](./database-postgres.md) — 주요 1차 활용처
- [`stdlib/text`](./text.md) — 텍스트 파싱 유틸리티
- [`stdlib/math`](./math.md) — 부동소수점 대응 기능
