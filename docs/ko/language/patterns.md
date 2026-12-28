---
sidebar_position: 9
title: 패턴
description: "Verum 문서: 패턴."
locale: "ko"
canonicalId: "language/patterns"
canonicalSha256: "f0e48fd72746ec25"
slug: "/ko/docs/language/patterns"
---

# 패턴 {#patterns}

패턴은 `match` 갈래(arm), `let` 바인딩, 함수 매개변수,
`if let`, `while let` 및 `for`에서 사용됩니다.

## 단순 패턴 {#simple-patterns}

| 패턴 | 일치 대상 |
|------|----------|
| `42`, `"str"`, `true`, `'c'` | 정확한 리터럴 |
| `x`, `name` | 값을 바인딩 |
| `_` | 모든 값에 일치, 바인딩 없음 |
| `..` | 나머지 (튜플 / 배열 / 레코드에서) |
| `mut x` | 바인딩하고 가변으로 표시 |
| `ref x` | 일치한 값을 불변으로 대여 |
| `ref mut x` | 일치한 값을 가변으로 대여 |

## 배리언트 페이로드 대여 {#borrowing-variant-payloads}

원본 값을 조회할 것인지 수정할 것인지에 따라 매치 입력을 선택하십시오.
`&value`를 매치하면 페이로드를 불변으로 대여하고, `&mut value`를 매치하면
페이로드를 가변으로 대여합니다. 가변 페이로드 바인딩에서 메서드를 호출하면
배리언트가 레코드 필드인 경우를 포함해 원본 페이로드가 갱신됩니다.

페이로드 참조는 `match`의 결과로도 반환될 수 있습니다. 이 참조는 패턴의 스코프가
끝난 뒤에도 원본을 계속 대여하므로, 해당 참조가 살아 있는 동안에는 원본 배리언트를
교체할 수 없습니다. 연속 지점(continuation)에 도달하는 모든 갈래가 가능한 원본에
기여하며, 함수에서 반환하는 갈래는 그곳에 결과를 기여하지 않습니다. 지역 저장소에 대한
참조를 반환하더라도 해당 저장소의 수명이 연장되지는 않습니다.

일부 대여는 자신을 감싼 블록이 끝날 때까지 보수적으로 유지됩니다.
조회 이후 후속 코드에서 원본 값을 변경해야 한다면 소유된 결과(owned result)를
반환하는 블록을 사용하십시오.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

명시적인 `ref mut` 패턴은 개별 페이로드 필드를 대여합니다. 이는 튜플 배리언트와
이름 지정 필드 배리언트 모두에서 동작합니다. 참조를 통해 대입할 때는 `*binding = value`를
사용하십시오:

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding`은 지역 바인딩을 재대입 가능하게 만들 뿐, 원본 필드에 대한 가변 대여를
요청하지 않습니다. 변경 사항이 원본 값에 반영되어야 할 때는 `ref mut` 또는 가변
매치 입력을 사용하십시오. 불변 대여에서는 변경이 허용되지 않습니다. 위 예제들은
인터프리터를 통해 실행됩니다.

## 튜플과 배열 {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## 레코드 {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// 필드 축약 표기도 사용 가능
let User { id, email, .. } = user;
```

## 배리언트 {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## 범위 {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..`는 끝값을 포함하지 않으며(배타적), `..=`는 끝값을 포함합니다(포함적).

## Or 패턴 {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## And 패턴 {#and-patterns}

`&`는 모든 구성 패턴이 일치할 것을 요구합니다. 바인딩이 다른 구성 패턴의 제약을
제거하지는 않습니다:

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## 가드 {#guards}

가드는 패턴이 일치한 후 평가되는 불리언 조건입니다:

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

조건부 갈래는 무조건적인 커버리지를 제공하지 않습니다. 일반 소스 검사기는
임의의 가드 표현식을 자동으로 증명하지 않으므로, 수학적으로 상호 보완적인
조건이라도 지원되는 증명 경로에 의해 커버리지가 독립적으로 확립되지 않는 한
무조건적인 커버 갈래가 필요합니다.

## 커버리지 검사 {#coverage-checking}

컴파일러는 타입 주석이 달린 표현식과 타입이 추론된 표현식 모두에서 불리언,
합 타입, `Int` 및 `Float`에 대한 커버리지를 검사합니다. `Int` 범위는 정확한 포함/배타
끝점을 사용하여 부호 있는 64비트 전체 도메인에 대해 검사됩니다. 예를 들어 다음 분할에는
와일드카드가 필요하지 않습니다:

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

정수 정제 타입은 커버해야 하는 도메인을 제한할 수 있습니다. 소스 검사기는 중첩된
정제를 포함해 선언된 검사 대상과 정수 리터럴 사이의 비교가 `&&`, `||` 및 `!`로
결합된 형태를 인식합니다:

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

지원되지 않는 술어는 더 좁은 도메인을 확립하거나 반례의 근거로 사용되지 않습니다.
예를 들어 모듈로(modulo) 제약은 커버리지 검사기가 허용 가능한 값을 확립할 수
없을 때 무조건적인 커버리지가 필요합니다. 범위에서 몇 개의 값만 검사하는 것으로는
결코 전체 범위의 커버리지가 확립되지 않습니다.

`Float` 리터럴 패턴은 IEEE 동등성을 사용합니다. `NaN`은 어떠한 부동소수점 리터럴과도
같지 않으므로 폴백(fallback)을 포함하십시오. Or 패턴은 커버리지를 합치고, And 패턴은
커버리지의 교집합을 취합니다.

누락된 경우가 확립되면 `E0601`이 발생합니다. 조건부 갈래로 인해 커버리지를 확립할 수
없는 경우, 진단은 증명되지 않은 후보를 반례로 제시하지 않고 **커버리지가 확립되지 않음(coverage is not established)**이라고
보고합니다. Studio와 LSP는 이 구분을 유지합니다.

커버리지 분석은 모든 복합 패턴에 대해 완전하지는 않습니다. 일부 중첩된 레코드,
배열, 타입 테스트 및 뷰 패턴은 커버리지를 확립할 수 없을 때 `W0601`을 발생시킵니다.
이 경고는 전성(totality)을 보증하지 않습니다. 런타임에 일치하는 갈래가 없으면
인터프리터는 비망라적 매치(non-exhaustive match)를 보고하며, 마지막 갈래를
무조건 실행하지는 않습니다.

## 타입 테스트 {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T`는 런타임 타입이 `T`인 값과 일치하고 바인딩을 좁히는 패턴입니다.
이는 불리언 술어를 위한 표현식으로도 존재합니다:

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## 참조 패턴 {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // 역참조한 뒤 구조 분해
    &(ref a, _)  => ...,     // `a`를 참조로 유지
}
```

## 액티브 패턴 {#active-patterns}

액티브 패턴은 이름이 붙은 사용자 정의 패턴 매처입니다. 두 가지 형태가 있습니다:

### 전체 패턴 (불리언 반환) {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### 부분 패턴 (`Maybe` 반환 — 값 추출) {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(s: Text) -> Maybe<Int> = parse_int(s);

match input {
    ParseInt()(n) => f"got {n}",
    _             => "not a number",
}
```

## 나머지 패턴 {#rest}

`..`는 필드나 요소를 건너뜁니다:

```verum
let Point { x, .. } = p;              // 다른 필드 무시
let [first, .., last] = xs;           // 첫 번째와 마지막만 취하고 중간 무시
match tuple { (a, _, _, d) => ..., }  // 위치 기반 (튜플용)
```

## 망라성 {#exhaustiveness}

`match` 표현식은 `Bool`, 합 타입(`Variant`), `Int` 및 `Float`(참조와 인식된
정수 정제 타입 포함) 전반에 걸쳐 커버리지가 검사됩니다. 누락된 경우는 `E0601`을
생성하며, 전체 행렬 커버리지를 확립할 수 없는 복잡한 중첩 패턴은 `W0601`을
발생시킵니다([커버리지 검사](#coverage-checking) 참조).

### 망라성 판정 방식 {#how-exhaustiveness-is-decided}

각 갈래는 커버리지 행렬의 하나의 행이 되며, 각 열은 검사 대상(scrutinee)의
한 구성 요소에 대응합니다. 알고리즘은 두 가지 질문을 던집니다:

1. **모든 값에 도달 가능한가?** — 검사 대상 타입의 각 생성자에 대해 이를 커버하는
   행이 있는지 확인합니다. 누락된 생성자는 `E0601`을 생성합니다.
2. **모든 갈래가 유용한가?** — 뒤쪽의 행은 앞선 행들이 전혀 일치하지 않는 무언가에
   일치할 때만 *유용(useful)*합니다. 중복되는 행은 `W0602 unreachable pattern`을
   생성합니다.

각 패턴 종류별 커버리지 처리 방식:

| 패턴 종류 | 처리 방식 |
|-----------|----------|
| 와일드카드 / 식별자 | 모든 것을 커버함 (분석 종료) |
| 리터럴 | 정확히 하나의 값을 커버함 |
| 배리언트 / 레코드 / 튜플 | 재귀적: 곱 타입(product) 또는 합 타입(sum) 분해 |
| 범위 | 구간 산술 — 간격(gap)과 겹침(overlap) 감지 |
| Or | 대안들의 합집합 |
| And | 보수적 교집합 (양쪽 어느 쪽보다도 더 제한적) |
| 가드 | **보수적** — *실패할 수 있음*으로 처리 |
| 액티브 (`Bool`) | 가드와 마찬가지로 보수적 처리 |
| 액티브 (`Maybe<T>`) | `Some/None`과 같은 생성자 매칭 |
| 액티브 (배리언트 반환) | 반환 배리언트에 대한 완전한 망라성 검사 |
| 타입 테스트 (`x is T`) | 테스트된 타입의 배리언트들에 대한 커버리지 |
| 스트림 | 빈 스트림(Nil) / 단일 요소 / 두 개 이상 요소 경우 |

### 가드는 기본적으로 망라성을 증명하지 않음 {#guards-never-prove-exhaustiveness-by-default}

가드는 거짓으로 평가될 수 있기 때문에, 모든 갈래에 가드가 붙은 `match`는
**망라적이지 않습니다**:

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0`이 커버되지 않음 — x == 0일 때 두 가드 모두 거짓임
}
```

가드가 없는 갈래(`0 => zero()` 또는 `_ => other()`)를 추가해 `match`를
닫으십시오.

### SMT를 통한 가드 검증 {#guard-verification-with-smt}

SMT 가드 검증이 활성화된 경우 `@verify(formal)`을 사용하여 불리언 및 산술
가드의 정형 SMT 검증을 선택적으로 활성화할 수 있습니다:

```verum
@verify(formal)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT가 세 가드가 Int를 분할함을 증명함
    }
}
```

솔버는 가드들의 논리합(disjunction)이 검사 대상 타입을 커버하는지 증명(또는
반증)합니다. 증명할 수 없는 경우는 조용히 통과하는 대신
`W0603 match with all guarded patterns (may fail)`로 강등됩니다.

### 배리언트를 반환하는 액티브 패턴 {#variant-returning-active-patterns}

*합 타입*을 반환하는 사용자 정의 액티브 패턴을 사용하면, 매치가 사용자 정의처럼
보이더라도 컴파일러가 망라성을 증명할 수 있습니다:

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // 망라성이 증명됨 — 와일드카드 불필요
}
```

### 범위 겹침 감지 {#range-overlap-detection}

겹치는 범위는 `W0606`을 발생시키며, 컴파일러는 분할안을 제안합니다:

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### 오류 및 경고 코드 {#error-and-warning-codes}

| 코드 | 심각도 | 의미 |
|------|--------|------|
| E0601 | 오류 | 비망라적 패턴 매치 |
| W0602 | 경고 | 도달할 수 없는 패턴 |
| W0603 | 경고 | 모든 갈래에 가드가 있음 — 매치가 실패할 수 있음 |
| E0604 | 오류 | 검사 대상의 타입에 맞지 않는 잘못된 패턴 |
| W0605 | 경고 | 구체 타입에 대한 `is T` (중복됨) |
| W0606 | 경고 | 겹치는 범위 패턴 |
| W0607 | 경고 | 앞선 갈래들에 의해 완전히 커버된 범위 |

### 설정 옵션 {#configuration-knobs}

망라성 검사기는 네 가지 설정 인터페이스를 노출하며, 각 인터페이스의 모든
필드는 분석 동작을 직접 제어합니다. 기본 `ExhaustivenessConfig`와 의존 패턴
변형은 동일한 방출(emission) 시맨틱을 공유하므로, 어느 검사기를 통해서든
`warn_all_guarded`나 `max_witnesses`를 전환하면 동일하게 관찰 가능한 동작을
보입니다.

#### `ExhaustivenessConfig` (주 경로) {#exhaustivenessconfig-main-path}

| 필드 | 기본값 | 제어 대상 |
|------|--------|----------|
| `max_witnesses` | `3` | 표준 / 정제 인식 검사가 목록을 채운 뒤 커버되지 않은 경우의 열거를 자릅니다. `0`은 "무제한"을 의미하며, 양수 값은 기수(cardinality)가 폭발하는 검사 대상에서 진단 크기를 제한하기 위해 열거 수를 상한으로 제한합니다. |
| `check_redundancy` | `true` | 행렬에 대한 중복성 검사 패스를 전환합니다. |
| `warn_all_guarded` | `true` | 비어 있지 않은 매치의 모든 패턴에 가드가 있는 경우, 결과의 `warnings` 목록에 W0603 `AllGuarded` 경고를 방출합니다. |
| `use_refinement` | `true` | 정제 타입(`Int{x: x > 0}` 등)을 정제 인식 분석으로 라우팅하여 불가능한 경우를 제거합니다. |
| `use_smt_guards` | `false` | SMT 기반 가드 검증 경로의 마스터 스위치입니다. 이 경로를 사용하려면 `guard_verifier`도 `Some`이어야 합니다(호출자는 `verum_smt::exhaustiveness_backend::SmtGuardVerifier`에서 주입함). |
| `smt_timeout_ms` | `100` | 정형 가드 검증이 실행될 때 `SmtGuardConfig.timeout_ms`로 전달됩니다. |
| `guard_verifier` | `None` | 선택적으로 주입되는 `&dyn GuardVerifier`입니다(`verum_types`의 컴파일러 내부 Rust 트레이트이며, 구체 어댑터 구현은 `verum_smt`에 있습니다). |

#### `CacheConfig` {#cacheconfig}

| 필드 | 기본값 | 제어 대상 |
|------|--------|----------|
| `max_entries` | `10_000` | LRU 스타일 축출(eviction) 트리거. |
| `max_age` | `5 min` | 재계산 전 항목별 만료 시간. |
| `enable_structural_cache` | `true` | 마스터 스위치입니다. `false`이면 `get`은 항상 미스(miss)만 반환하고 `put`은 아무 작업도 하지 않으므로, 정확성 고정이나 캐시 불변식 디버깅에 유용합니다. |
| `track_type_definitions` | `true` | 타입 정의를 캐시 키에 해싱하여 타입 재정의 시 의존 항목들을 무효화합니다. |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| 필드 | 기본값 | 제어 대상 |
|------|--------|----------|
| `max_witnesses` | `3` | 열거되는 미커버 사례의 수를 제한합니다. |
| `check_redundancy` | `true` | 행렬에 대한 중복성 검사 패스를 전환합니다. |
| `warn_all_guarded` | `true` | 모든 패턴에 가드가 있을 때 W0603 `AllGuarded` 진단을 방출합니다. `warn_all_guarded_enabled()`를 통해 노출됩니다. |
| `use_smt_for_guards` | `false` | `use_smt_for_guards_enabled()`를 통해 노출됩니다. (`verum_smt`의) `SmtGuardVerifier`로 검사기를 감싸는 하위 오케스트레이터는 매치를 망라적이라고 선언하기 전에 가드 패턴을 SMT로 전달할지 결정할 때 이 값을 참조합니다. |
| `track_index_refinements` | `true` | 의존 및 인덱싱된 검사 대상에 대해 패턴별 인덱스 정제를 추적합니다. |

#### `SmtGuardConfig` (verum_types 인터페이스, verum_smt 구현) {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| 필드 | 기본값 | 제어 대상 |
|------|--------|----------|
| `timeout_ms` | `100` | 활성 솔버 어댑터로 전달되는 쿼리당 타임아웃. |
| `max_guards` | `10` | 가드 개수가 이 값을 초과하면 SMT 분석을 건너뛰고 `skipped: true`와 함께 구문 전용 판정으로 폴백합니다. |
| `extract_witnesses` | `true` | SAT 반례를 `SmtWitness` 항목으로 표면화할지 여부. |
| `max_witnesses` | `1` | 매치당 추출하는 SMT 가드 반례 개수의 상한을 제한합니다. |
| `detect_redundancy` | `true` | 커버리지와 함께 중복성 패스를 실행할지 여부. |

## 반례 생성 {#witness-generation}

커버리지 검사가 누락된 경우를 확립하면, `E0601`은 커버되지 않은 구체적인 반례(witness)
패턴을 직접 보고합니다(`non-exhaustive patterns: \`...\` not covered`, `max_witnesses`로
상한 제한). 조건부 가드나 지원되지 않는 복합 패턴 때문에 구체적인 반례를 확립할 수 없는
경우, 진단은 반례를 지어내는 대신 매치 커버리지가 확립되지 않았음을 명시적으로 보고합니다.

IDE는 이러한 진단을 LSP를 통해 실시간으로 표시합니다.

## 성능 {#performance}

유용성 알고리즘은 일반적으로 O(n²)이며 LRU 캐시를 통해 `match` 표현식 전반에 걸쳐
메모이제이션됩니다. 목표 예산은 일반 매치의 경우 10 ms 미만, 수십 개의 Or 패턴이 포함된
깊은 중첩 매치의 경우 100 ms 미만입니다.

## 반박 불가능한 패턴 {#irrefutable-patterns}

`let`과 함수 매개변수에서는 패턴이 해당 타입의 모든 값과 일치해야 합니다(반박 불가능).
`Point { x, y }`는 반박 불가능하지만(레코드는 형태가 하나뿐임), `Shape.Circle { .. }`는
그렇지 않습니다(여러 배리언트 중 하나임).

## 참고 항목 {#see-also}

- **[함수](/ko/docs/language/functions)** — 망라성이 `ensures` 및 전성(totality)과
  상호작용하는 방식.
- **[정제 타입](/ko/docs/language/refinement-types)** — 가드 패턴을 통한 바인딩 좁히기.
- **[의존 타입](/ko/docs/language/dependent-types)** — 길이 및 형상 인덱싱 기반
  패턴 매칭.
- **[쿡북 → 정제 패턴](/ko/docs/cookbook/refinements)**.
