---
title: 실제로 활용하는 정제 패턴
description: 정제 타입을 활용한 도메인 모델링 — 주요 관용구와 트레이드오프.
locale: "ko"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/ko/docs/cookbook/refinements"
---

# 정제 패턴 {#refinement-patterns}

정제 타입(refinement type)은 타입에 술어(predicate)를 부착하여, 해당 정제 타입의 모든 값이 그 술어를 만족하도록 합니다. 형식 검증 엔진이 컴파일 시점에 이를 검사하므로, 동적 경계(역직렬화, FFI)에서 정제를 검증하지 않는 한 런타임 비용이 전혀 없습니다.

문법과 형식적 세부 사항은 [language/refinement-types](/ko/docs/language/refinement-types)를 참고하시기 바랍니다. 이 페이지는 실전 레시피 모음입니다.

## 빠른 시작 {#quick-start}

타입 시스템이 직접 검사하는 유계 도메인 별칭(`Port`, `Percentage`)과 정제된 매개변수 술어를 정의합니다:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## 정제 형식 선택하기 {#choosing-a-refinement-form}

| 형식 | 구문 | 범위 | 가장 적합한 용도 |
|---|---|---|---|
| 인라인 타입 정제 | `Int { self > 0 }` | 단일 값 또는 별칭 | 재사용 가능한 도메인 스칼라 (`Port`, `Percentage`, `NonEmpty<T>`) |
| 레코드 전체 `where` | `type R is { ... } where self.head < self.capacity;` | 필드 간 불변식 | 필드들이 서로를 제약하는 구조체 (링 버퍼, 구간) |
| 함수 `requires` | `fn f(a: Int, b: Int) where requires b != 0` | 매개변수 간 선행 조건 | 두 개 이상의 인자 간 관계 |
| 함수 `ensures` | `where ensures result >= lo && result <= hi` | `result`에 대한 사후 조건 | 하위 호출자를 위한 출력 속성 보장 |
| 의존 `meta` 매개변수 | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | 컴파일 타임 크기 매개변수 | 고정 배열 없이 매개변수화된 길이/차원 경계 표현 |

## 수치 경계 {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

검증 엔진이 증명할 수 있는 범위 내에서는 산술 연산 후에도 정제가 유지됩니다:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // 여전히 양수; 컴파일러가 검증함
}
```

술어 보존이 자명하지 않은 연산에 대해서는 컴파일러가 증명을 요구하며, 보통 `@verify(formal)` 또는 명시적인 `ensures`를 사용합니다.

## 길이 인덱스 컬렉션 {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // 인덱싱이 안전함 — 정제가 이를 증명함
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // 나눗셈이 안전함 — len > 0
}
```

### 길이 인덱스 벡터 {#length-indexed-vectors}

정적 크기의 벡터에는 정제된 리스트가 아니라 배열 타입을 사용하십시오:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // 길이 검사 불필요
}
```

`[Float; 3]`은 `List<Float>`와는 별개의 타입이며, 길이가 술어가 아니라 타입 자체에 포함됩니다.

## 구조적 불변식 {#structural-invariants}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

내장 산술이나 유계 한정자(bounded quantifier)가 아닌 사용자 정의 함수로 표현된 술어는 리플렉션(reflection)이 필요합니다. 자세한 내용은 [verification/refinement-reflection](/ko/docs/verification/refinement-reflection)을 참고하시기 바랍니다.

## 패턴 검증 텍스트 {#pattern-validated-text}

길이 및 문자 클래스 불변식에는 결정 가능한 술어로 `Text`를 직접 정제하십시오:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

완전한 정규 표현식 형식(이메일, 슬러그, UUID)의 경우 정제 술어 안에서 `self.matches(...)`를 호출하지 **마십시오**: `Text.matches`는 정규 표현식을 평가하는 대신 리터럴 부분 문자열 출현을 순회하며, 컴파일 시점 정제 검사는 임의의 런타임 정규식 호출을 해소(discharge)하지 않습니다. 이러한 형식은 시스템 경계에서 `core.text.regex.Regex.new`로 한 번 검증한 뒤 명목형 뉴타입(nominal newtype)으로 감싸십시오:

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

전체 경계 검증 패턴은 [cookbook/regex](/ko/docs/cookbook/regex) 및 [cookbook/validation](/ko/docs/cookbook/validation)을 참고하시기 바랍니다.

## 매개변수 간 정제 {#cross-parameter-refinements}

한 매개변수가 다른 매개변수를 제약하는 경우:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }`는 "`hi`는 `lo`보다 작지 않아야 한다"는 의미입니다. 반환 타입의 정제는 범위가 제한된 결과값을 나타냅니다.

복잡한 매개변수 간 제약에는 `requires`를 사용하십시오:

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

각 호출 지점에서의 검증 의무(verification obligation)는 `0 <= start && 0 <= len && start + len <= s.len()`이며, 어느 절이라도 만족하지 못하면 컴파일 시 호출이 거부됩니다.

## 레코드 수준 불변식 {#record-level-invariants}

레코드 타입(record type)에 대한 정제는 여러 필드를 함께 묶어 전체 값을 제약합니다:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

뒤따르는 `where` 절은 레코드 전체에 대한 술어입니다: "`balance`가 0이 아닐 때는 항상 `last_activity` 타임스탬프가 기록되어 있어야 한다"와 같이 여러 필드에 걸쳐서만 명시할 수 있는 불변식입니다.

### 튜플 정제 {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // 정제에 의해 음수가 아님이 보장됨
}
```

## 연산 후에도 유지되는 불변식 {#invariants-that-survive-operations}

가변 함수(mutating function)에 `ensures` 절을 사용하여 정제를 유지하십시오:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

형식 검증 엔진이 사후 조건을 해소합니다: `partition_point` 위치에 삽입하면 정렬 상태가 유지되고 길이는 1만큼 증가합니다.

### 읽기 전용 관찰 {#read-only-observation}

정제된 값을 단순히 *관찰*하기만 하는 메서드는 추가 비용이 없습니다:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // 마지막 원소가 최댓값임(정렬됨)
    }
}
```

## 함수 결과에 대한 정제 {#refinement-on-function-results}

반환 타입에 정제를 지정합니다:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

`Bool` 반환값에 대한 `{ self implies u.email.is_some() }` 정제는 "결과가 참이면 `u.email.is_some()`이 성립한다"는 뜻입니다. 플래그와 불변식을 함께 반환하는 *정제된 술어*에 유용합니다.

## 엔진이 이미 이해하는 정제 활용 {#using-refinements-the-engine-already-understands}

때로는 술어가 산술, 비트 연산, 인덱싱, 유계 한정자 같은 내장 결정 가능 이론(decidable theory) 안에 직접 속해 리플렉션이 전혀 필요하지 않습니다:

```verum
type NonNegative is Float { self >= 0.0 };               // 결정 가능 산술
type Bounded     is Int   { 0 <= self && self <= 100 };  // 결정 가능 산술
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // 비트 연산
```

사용자 정의 구조적 보조 함수에는 리플렉션이 필요하므로, 리플렉션 요건(순수 함수, 단일 표현식)을 충족하도록 작성하십시오:

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

[verification/refinement-reflection](/ko/docs/verification/refinement-reflection)을 참고하시기 바랍니다.

## 변환과 강제 변환 {#conversion-and-coercion}

정제 타입은 기반 타입의 **서브타입**입니다. 정제 타입에서 기반 타입으로의 확장(widening)은 자동으로 이루어집니다:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // 자동 확장
}
```

축소(narrowing, `Int` → `Positive<Int>`)하려면 술어를 증명해야 합니다:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // 분기 조건이 self > 0을 증명함
    else     { Maybe.None }
}
```

`if x > 0` 분기는 `x`가 `self > 0`을 만족함을 증명하는 데 필요한 사실을 검증 엔진에 제공합니다. 정제 검사는 매개변수, 반환값, 필드, `let` 바인딩, 배리언트 페이로드 및 이름 있는 정제 타입에 적용되며, 제네릭 타입 인자 내부에 직접 놓인 순수 인라인 술어(예: `Result<Int { self >= 0 }, E>`)에는 적용되지 않는다는 점에 유의하십시오. 정제는 이름 있는 도메인 타입이나 반환 타입에 직접 부여하십시오.

## 주의 사항 {#pitfalls}

### 과도한 제약은 비용이 큽니다 {#overconstraining-is-expensive}

`NonEmpty<T>`를 받는 함수는 모든 호출자가 컴파일 시점에 리스트가 비어 있지 않음을 증명하도록 요구합니다. 정제는 실제로 하중을 지탱하는(load-bearing) 불변식에만 사용하십시오.

정제를 사용하는 것이 좋은 경우:
- 불변식이 안전성을 위한 사전 조건일 때(인덱싱, 나눗셈).
- 불변식이 정확성에 핵심적일 때(잔액 ≥ 0).
- 타입 경계가 불변식이 의미를 갖는 지점일 때.

정제를 피해야 하는 경우:
- 불변식이 기회주의적(성능 힌트 등)일 때.
- 불변식을 지역적으로는 증명하기 쉽지만 전역적으로는 증명하기 어려울 때.
- 런타임 검사 비용이 무시할 수 있는 수준일 때(`if` + 조기 반환).

### 단조롭지 않은 정제 {#non-monotone-refinements}

`Sorted<T>`는 새 원소가 마지막 원소보다 `>=`인 경우에만 `.push`에 의해 보존됩니다. 임의의 원소를 자주 추가한다면 `List<T>`를 사용하고 정렬 상태가 필요할 때만 `.sort()`로 변환하십시오.

### 가변 공유 상태에 대한 정제 {#refinements-on-mutable-shared-state}

`&mut T`에 대한 정제는 관찰 지점 간에 불변식을 추적하지만, 정제된 `T`를 담은 `Shared<Mutex<T>>`는 잠금 경계에서만 불변식을 강제합니다. `lock()`으로 가드를 획득하고 `drop(guard)`하기 전까지 중간 변경 과정에서 내부 값이 일시적으로 명세를 벗어날 수 있습니다. 정제는 변경 중간이 아니라 **해제 지점(release point)**에서 성립하도록 설계하십시오.

### 컴파일 시간 비용 {#cost-at-compile-time}

무거운 정제는 검증 시간을 늘립니다. 빌드 시간이 길어지면 핫 스팟에 `@verify(fast)` 어노테이션을 달거나 비중요 경로에 `@verify(runtime)`을 사용하십시오.

## 함께 보기 {#see-also}

- **[language/refinement-types](/ko/docs/language/refinement-types)** — 문법 레퍼런스.
- **[verification/refinement-reflection](/ko/docs/verification/refinement-reflection)** — 어떤 함수가 리플렉션되며 무엇으로 변환되는지 설명.
- **[language/dependent-types](/ko/docs/language/dependent-types)** — 정제가 타입 내의 값을 필요로 할 때.
- **[verification/smt-routing](/ko/docs/verification/smt-routing)** — 어려운 정제가 디스패치되는 방식.
- **[tutorials/refinement-types](/ko/docs/tutorials/refinement-types)** — 단계별 실습 예제.
- **[tutorials/verified-data-structure](/ko/docs/tutorials/verified-data-structure)** — 변경 후에도 유지되는 정제.
