---
sidebar_position: 4
title: 정제 타입
description: "Verum 문서: 정제 타입."
locale: "ko"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/ko/docs/language/refinement-types"
---

# 정제 타입 {#refinement-types}

**정제 타입(refinement type)**은 해당 타입의 모든 값이 반드시 만족해야 하는 술어(predicate)를 함께 지닌 타입입니다. 술어는 SMT 계층이 직접 추론할 수 있는 결정 가능(decidable)한 부분집합인 Verum의 정제 단편(refinement fragment)으로 작성합니다.

## 빠른 시작 {#quick-start}

양수 조건과 0이 아닌 나눗셈 사전 조건을 컴파일 타임에 검증되는 정제 타입(`Positive`, `NonZero`)으로 직접 인코딩합니다:

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## 문법 {#syntax}

세 가지 동등한 형식이 있습니다:

```verum
// 1. 타입 정의에 인라인으로 작성
type Positive is Int { self > 0 };

// 2. 타입 표현식에 작성
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. 필드에 작성
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

이 세 형식은 모두 동일한 핵심 구문으로 탈설탕(desugar)됩니다: 기반 타입 `B`와 술어 `P(x)`의 조합이며, 문헌에서는 `{x: B | P(x)}`로 표기합니다.

## 술어에 사용할 수 있는 요소 {#what-can-go-in-a-predicate}

정제 언어는 의도적으로 작고 결정 가능하도록 설계되었습니다:

- **비교 연산**: `==`, `!=`, `<`, `<=`, `>`, `>=`.
- **불리언 연결사**: `&&`, `||`, `!`.
- **산술 연산**: `+`, `-`, `*`, `/`, `%` (비선형 연산은 더 강력한 비선형 코어를 가진 백엔드로 라우팅됩니다).
- **비트 연산**: `&`, `|`, `^`, `<<`, `>>`.

:::info{title="값을 가리키는 이름과 오타 발생 시 동작"}
술어의 형식에 따라 값을 바인딩하는 이름이 결정됩니다:

- 인라인 정제는 `Int{ it >= 0 }`처럼 `self` 또는 `it`을 허용합니다.
- 인라인 메타 도메인에서는 매개변수 이름도 허용됩니다:
  `N: meta USize {N > 0}`.
- `T where |x| x > 0`와 같은 명시적 바인더는 `x`만 바인딩합니다.
  `it`이나 `self`는 함께 바인딩되지 않습니다.

**술어 안의 그 밖의 모든 이름은 스코프 내에 존재해야 합니다.** 알 수 없는 이름을 사용하면 `error<E100>: unbound variable in refinement predicate` 오류가 발생합니다. 예를 들어 `type P is Int { slef > 0 };`는 `slef`가 정제 대상 값을 가리키지 않으므로 거부됩니다.

이 검사는 **타입 선언 자체의** 술어에 적용됩니다. 매개변수의 정제는 형제 매개변수의 이름을 참조할 수 있으며(`fn combinations(n: Int{>= 0}, k: Int{>= 0, <= n})`는 올바릅니다), 이러한 이름들은 함수 지역 변수이므로 해당 위치는 추측으로 판정하지 않고 판정 대상에서 제외합니다.
:::

- **필드 접근**: `self.field`, `self.field.subfield`.
- **인덱싱**: `xs[i]`, `xs[i..j]`.
- **리플렉션 함수 호출**: 순수한 단일 표현식 사용자 함수는 솔버에 정의로 리플렉션됩니다([정제 리플렉션](/ko/docs/verification/refinement-reflection) 참고).
- **한정자(Quantifiers)**(유계): `forall i in 0..n. P(i)`, `exists i in xs. P(i)`.
- **내장 술어**: `self.is_sorted()`, `self.is_empty()`, `self.contains(x)` 등.

일반 함수 호출, 재귀, 가변 변경(mutation), 입출력(I/O)은 술어에서 허용되지 **않습니다**.

### 의존 호출은 어휘적 스코프를 보존합니다 {#dependent-calls-preserve-lexical-scope}

술어는 앞선 함수 매개변수에 의존할 수 있습니다. 호출 시 이러한 매개변수는 동시에 치환됩니다: 호출자의 표현식은 그 변수 이름이 피호출자에도 등장하더라도 원래 의미를 유지합니다. 술어 자체의 대상은 별도로 바인딩된 상태를 유지합니다. 지역 `let`, 클로저, `match` 및 한정자 바인딩은 호출자의 변수를 포획할 수 없으며, 이 구분을 보존하기 위해 내부 바인더의 이름이 변경될 수 있습니다.

지원되지 않는 스코프 또는 의존 타입 전달 규칙을 필요로 하는 구문은 컴파일러 오류를 발생시킵니다. 스코프 보존만으로는 술어가 참임을 증명하지 못합니다. 특히 `W0500`은 해당 의무가 검증되지 않았으며 그 지점에서 강제되지 않음을 의미합니다. 이 경고가 발생한 채로 컴파일이 성공하더라도 이는 증명이 아니며 런타임 검사를 보장하는 것도 아닙니다.

## 정제가 검사되는 위치 {#where-refinements-get-checked}

정제되지 않은 타입에서 정제된 타입으로 값이 흘러 들어가는 모든 위치에서 검사됩니다.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // 구체적인 0이 아닌 제수
    if x != 0 {
        divide(10, x);  // 정상: 흐름 민감 정제가 x를 강화함
    }
}
```

컴파일러의 흐름 민감 분석(flow-sensitive analysis)은 `if` 분기 내부에서 `x`의 타입을 `Int`에서 `Int { self != 0 }`으로 좁히므로 두 번째 호출이 성공합니다.

### 검사를 수행하는 위치 {#which-positions-carry-a-check}

"정제된 타입으로 값이 흘러 들어가는 모든 위치"가 설계 의도입니다. 현재 실제로 검사를 수행하는 위치는 다음과 같습니다:

| 정제가 작성된 위치 | 검사 여부 |
|---|---|
| 매개변수의 타입 | 예 |
| 반환 타입 | 예 |
| 레코드 필드의 타입 | 예 |
| 구조 분해를 포함한 `let` 타입 표기 | 예 |
| 배리언트 페이로드 — `Consistent(Int{it >= 0})` | 예 |
| **이름 있는 타입** 뒤 — `type Positive is Int{it > 0}` | 예 |
| **제네릭 인자** 내부 — `Result<Int{it >= 0}, E>`, `List<Int{it > 0}>` | **아니오** |

이름 있는 타입 행은 프로그램에서 실제로 사용하는 표기법이므로 명시할 가치가 있습니다. 도메인 타입(`Positive`, `Port`, `NonEmpty`)에 한 번 이름을 붙여 두면 그 뒤로는 어디서든 그 이름을 쓰면 됩니다. 컴파일러가 반증할 수 있는 값은 컴파일 타임에 거부되며(`error<E500>: refinement constraint failed`), 해결되지 않은 의무는 진단 메시지와 검증 모드를 확인해야 하며 런타임 검사가 수행된다고 가정해서는 안 됩니다.

라이브러리 아카이브는 이름 있는 정제 타입의 선언된 기반 표현(base representation)과 원래 술어를 모두 보존합니다. 레이아웃과 소유권은 기반 표현을 사용하며, 타입 검사와 생성된 런타임 검사는 선택된 선언의 술어를 사용합니다. 수식된(qualified) 임포트와 이름이 변경된 임포트는 다른 모듈이 동일한 타입 이름을 선언하더라도 해당 소유 모듈을 보존합니다. 기반 표현은 술어를 증명하지 않으며 기반 타입과의 의미적 동등성도 성립시키지 않습니다. VBC(Verum 바이트코드) 타입 정체성 질의는 술어를 표현할 수 없는 경우 기반 타입의 정체성을 반환하는 대신 정제된 캐리어(carrier)를 거부합니다.

바이트코드 생성 단계에서 런타임 술어가 선택되면, 이를 해석하거나 컴파일하는 데 실패할 경우 오류가 발생합니다. 컴파일러는 단언(assertion)을 조용히 생략할 수 없습니다. 배리언트 페이로드 검사 역시 선택된 타입의 선언이 필요하며, 생성자 이름과 태그만으로는 충분하지 않습니다. 런타임 검사는 암묵적 대상 이름(`it`과 `self`)을 모두 보존하며, 명시적 바인더가 선언된 경우에는 해당 바인더만 보존합니다.

이름 있는 매개변수, 반환값 및 바인딩 타입 표기의 경우, 런타임 로어링(lowering)은 선언된 별칭(alias) 체인을 따라가며 각 술어를 선언된 타입 인자 및 값 인자 아래에서 해당 술어 자체의 모듈에서 검사합니다. 소비자(consumer) 측의 지역 변수나 같은 이름의 도우미 함수 또는 상수는 이러한 바인딩을 대체할 수 없습니다. 컴파일된 술어는 반드시 `Bool`을 생성해야 하며, 정수나 이터레이터는 진리값이 아닙니다. 비제네릭 배리언트 페이로드 술어 역시 선언 모듈을 보존합니다.

복합 대입을 포함한 레코드 생성과 필드 대입은 완전히 선언된 레코드 적용에서 필드를 선택합니다. 이들의 런타임 검사는 소유 모듈 내의 정제된 필드 별칭을 따릅니다. 컴파일된 라이브러리는 새로운 소비자에서 이러한 검사를 수행하는 데 필요한 선언과 도우미 의존성을 보존합니다. 선언이나 술어를 사용할 수 없는 경우 바이트코드 생성이 중단됩니다.

저장된 다른 필드 값에 의존하는 술어와 완전히 인스턴스화된 제네릭 배리언트 페이로드는 아직 완전한 선언 스코프 전달을 지원하지 않습니다. 이름 있는 타입 표기에 대한 지원이 이러한 보장까지 성립시키는 것은 아닙니다.

표의 마지막 행은 선언부에 아무 표시가 없으므로 반드시 알아 두어야 하는 부분입니다: 해당 정제는 구문상 허용되고 보장처럼 읽히지만, 실제로는 검사가 생성되지 않습니다. 이는 자체 선언(`Result<T, E>`)에 정제가 없는 제네릭을 *인스턴스화*하면서 발생하므로, 술어를 보관하는 선언 지점이 존재하지 않기 때문입니다.

그 위치에서 보장이 필요하다면 검사가 유지되는 곳에 정제를 배치하십시오 — 정제된 필드를 가진 이름 있는 타입이나 값을 생성하는 함수의 정제된 반환 타입을 사용하십시오:

```verum
// 검사되지 않음: 정제가 타입 인자에 실려 있음.
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// 정제가 반환 타입 자체임.
fn count() -> Int{it >= 0} { 0 }
```

### 복합 값의 읽기와 교체 {#reading-and-replacing-compound-values}

정제는 캐리어(carrier)의 읽기 가능한 구조를 보존합니다. `.0` 및 `.1`과 같은 튜플 프로젝션은 이름 있는 정제 타입, 별칭, 그리고 세 가지 티어 모든 참조를 통해 동작합니다. 인덱스와 결과 타입은 캐리어에 대해 검사되며, 스칼라 타입을 정제한다고 해서 그 스칼라가 튜플이 되지는 않습니다.

필드를 읽는다고 해서 감싸고 있는 값을 변경할 권한까지 주어지지는 않습니다. 프로젝션 대입과 가변 필드 차용(borrow)은 정제된 캐리어의 일부를 가변 변경에 노출하는 경우 거부됩니다. 대신 선언된 타입을 만족하는 다른 값으로 전체 값을 교체하십시오. 이 제한은 함수가 반환한 별칭과 참조를 통해서도 적용됩니다. 컴파일러는 아직 임의의 필드 업데이트에 대해 불변식 보존을 증명하지 못합니다.

별칭을 통해 선택된 메서드는 선언된 계산 속성(computational properties)과 제네릭 의무를 유지합니다. 순수(pure) 호출자는 별칭을 경유하더라도 비순수(impure) 메서드를 호출할 권한을 얻을 수 없습니다.

## 일반적인 패턴 {#common-patterns}

### 0이 아닌 값 / 양수 {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### 유계 구간 {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### 길이 정제 컬렉션 {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### 정렬 상태 / 구조 {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### 텍스트 형태 {#textual-shape}

`Bool`을 반환하는 명시적 검증기(validator)를 사용하십시오. `Text.matches`는 정규 표현식 술어가 아니라 부분 문자열 이터레이터이므로 텍스트 정제를 성립시킬 수 없습니다. 표준 라이브러리의 [설정 식별자](/ko/docs/stdlib/configuration#error-taxonomy)는 유계 ASCII 명명 문법에 대해 바이트 검증기를 사용합니다.

## 생성 시 정제 증명 {#proving-the-refinement-at-construction}

정제된 값을 생성할 때는 SMT 솔버가 해당 술어가 성립함을 반드시 증명해야 합니다.

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // 안전: xs.len() > 0 이므로 xs[0]는 잘 정의됨
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // 이 분기 내부에서 xs의 정제가 승격됨.
        let nonempty: &NonEmpty<T> = xs;  // 해소(discharge): xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## 정제로서의 사후 조건 {#postconditions-as-refinements}

`where ensures P`는 반환 타입에 대한 정제입니다:

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

반환 타입 정제의 `self`는 반환값을 가리키며, `ensures` 절에서는 `result`도 사용할 수 있습니다.

## 자동 함의 검사 {#automatic-implication-checks}

서브타입 검사기는 솔버를 호출하지 않고도 직접적인 `Int` 정제 간의 함의(implication)를 증명할 수 있습니다. 여기에는 불리언 리터럴, 논리곱(conjunction), 논리합(disjunction), 그리고 정제 대상과 `Int`로 표현 가능한 접미사 없는 정수 리터럴 간의 비교가 지원됩니다. 기록된 바인딩도 보존됩니다: `self`와 `it`은 암묵적 대상을 가리키며, 명시적 바인더는 자기 자신의 대상만 가리킵니다.

맨 앞에 오는 비교는 대상을 생략할 수 있습니다. 일반적인 연산자 우선순위가 적용되므로 `== 1 || == 2 && > 1`은 `it == 1 || (it == 2 && it > 1)`을 의미합니다. 값 `1`은 첫 번째 대안을 만족합니다.

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

이 검사기는 유계 불리언 연역을 구성하고, 정확한 표현식 및 함의 방향에 대해 그 증명서(certificate)를 검사합니다. 수치 약화(numeric weakening)는 경계값에서 오버플로우 없이 정수 비교 규칙을 사용합니다. 함수 호출, 자유 변수, 대상에 대한 산술 연산, 사용자 정의 비교, 부동소수점 술어는 다른 검증 메커니즘을 필요로 하며, 소스 텍스트가 비슷해 보인다고 해서 유효해지는 것은 아닙니다.

증명되지 않은 함의나 탐색 예산 소진은 어떠한 증거도 제공하지 않습니다. 특히 어떤 값이 `Int` 타입이라는 사실만으로는 `Int`에 대한 임의의 정제가 성립하지 않습니다. 이 자동 경로는 SMT 기반 의무와는 별개이며, 모든 언어 위치가 정제를 강제한다는 것을 보장하지 않습니다. 아래의 제한 사항은 여전히 적용됩니다.

## 프로토콜 증거 {#protocol-evidence}

프로토콜 구현은 정확히 그 수신자(receiver) 타입에 속합니다. 정제 타입에서 캐리어로의 값 변환은 프로토콜 증거(witness)를 전달하지 않습니다. 반대로, 캐리어에 대한 구현이 생성자나 가변 메서드가 정제를 보존한다는 것을 증명하지도 않습니다. 필요한 구현은 정제된 타입 자체에 대해 선언하고 검사해야 합니다.

캐리어 구현과 정제 타입 구현은 서로 다른 연관 출력(associated output)을 가질 수 있으며, 의무는 일치하는 구현의 출력을 검사합니다. 심볼릭 수신자는 자체 바운드의 증거 없이 구체적인 정제된 증거를 빌려올 수 없습니다.

## SMT와의 관계 {#relation-to-smt}

정제는 다음과 같은 생명주기를 거칩니다:
- Verum의 표현식 문법으로 **작성되고**;
- 컴파일 타임에 SMT-LIB으로 **번역되며**;
- SMT 계층에 의해 **해소(discharge)되고**(기능 라우터가 어댑터를 선택함);
- 최종 바이너리에서는 **제거됩니다**.

컴파일러가 정적으로 알려진 값에 대해 직접적인 정제를 반증하면(예: `b: Int { self != 0 }`에 `0`을 전달하는 경우), `verum check`는 `error<E500>: refinement constraint failed` 오류로 해당 호출을 거부합니다. 함수 계약 절(`requires` / `ensures`)은 `verum verify`가 해소하며, 함수별 판정 결과를 보고하고 실패 시 위반된 의무를 식별합니다 — 예를 들어 `requires b != 0`인 함수를 `0`으로 호출하면 `verum verify`가 `Violates: call to '...' requires b != 0 (precondition)` 오류로 실패합니다.

## 제한 사항 {#limitations}

- **결정 가능 단편 밖의 술어는 거부되는 대신 보고됩니다.** 컴파일러는 술어를 파싱하고, 해당 지점에서 제약 조건이 강제되지 않음을 알리는 `warning<W0500>`을 출력한 뒤 계속 진행합니다 — 이는 Verum의 점진적 검증(gradual verification) 모델과 일치합니다. 결정된 검사와 결정되지 않은 술어를 구분할 수 있도록 위반하는 값과 만족하는 값 모두 아래에 나타냈습니다:

  | 술어 | 위반 시 | 만족 시 |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | 통과 |
  | `Int{it * 2 >= 10}` | `error<E500>` | 통과 |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | 통과 |
  | `Int{f"{it}" == "…"}` | `error<E500>` | 통과 |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  처음 네 개의 술어는 결정됩니다: 이를 위반하는 값은 거부하고 만족하는 값은 허용합니다. 마지막 두 개는 결정되지 않으며, 추측하는 대신 양쪽 극성 모두에서 경고를 출력합니다 — 솔버가 펼칠 수 없는 함수를 호출하거나 리스트를 인덱싱하는 술어는 파싱되지만 강제되지 않은 채 남습니다. 음수 또는 괄호로 감싼 컴파일 타임 값(`-5`, `(5)`)과 단순 술어 이름(`Int{is_positive}` 또는 `Int where is_positive`)에 대해서도 동일한 `W0500` 경고가 발생합니다.

  경고는 술어 이름과 함께 해야 할 조치를 안내합니다:

  > refinement `{… >= 10}` was NOT verified against a value known
  > at compile time (SMT solver returned unknown), so the constraint is
  > not enforced here — express the predicate in terms the solver decides
  > (comparisons, arithmetic, `&&`/`||`/`!`), or check it explicitly in
  > code

  정제에 의존하는 개발자라면 두 가지 사실을 유념해야 합니다. 경고 없이 컴파일된 술어는 *검사된* 것이고, `W0500`과 함께 컴파일된 술어는 *파싱만 된* 것입니다. 또한 이 경고는 컴파일 타임에 값을 알 수 있는 위치에서만 발생합니다 — 솔버는 아직 보지 못한 값에 대한 모든 술어에 대해 `unknown`을 반환하므로, 함수 매개변수의 정제에서는 선언 시점에 이러한 경고가 나타나지 않습니다.

- **재귀 술어는 리플렉션되지 않습니다**: `decreases`로 검사되는 재귀 인코딩이 없으므로, 자기 자신을 호출하는 함수는 미해석(uninterpreted) 상태로 남고 그 목표(goal)도 제약되지 않은 채 유지됩니다.
- **가변 변경(mutation)은 표현할 수 없습니다**: 정제 술어는 순수합니다; `self.is_sorted()`는 지속적인 불변식이 아니라 특정 스냅샷에 대해 말합니다.

가변 변경 전반에 걸쳐 유지되는 불변식에 대해서는 **[계약](/ko/docs/verification/contracts)**과 **[함수](/ko/docs/language/functions)**의 루프 불변식을 참고하십시오.

## 실전 예제 {#worked-examples}

### 정제된 은행 계좌 레코드(시스템 경계) {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

호출자가 `from != to`와 `from.balance >= amount`를 성립시키면 SMT 솔버가 사후 조건을 해소합니다.

### 검증된 정렬 리스트 불변식 {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

[검증된 자료구조 튜토리얼](/ko/docs/tutorials/verified-data-structure)에서 루프 불변식 및 병합(merge)과 함께 이 전체 예제를 단계별로 다룹니다.

## 신뢰 커널과의 관계 {#relation-to-the-trusted-kernel}

정제 타입은 `verum_kernel::CoreTerm`의 `Refine { base, binder, predicate }` 생성자로 커널에 전달됩니다. 커널의 규칙은 다음과 같습니다:

> `base`는 어떤 `Universe(u)`에 속하고, `predicate`는 확장된 컨텍스트 `ctx ∪ binder : base` 아래에서 타입이 올바르며, 정제 타입 역시 `Universe(u)`에 속합니다.

술어가 문법적으로 자명하지 않은 경우 SMT 해소는 TCB(신뢰 컴퓨팅 기반) 외부에서 수행됩니다. `SmtCertificate`는 `verum_kernel::cert`에 정의되어 있으며(`verum_verification::cert_replay`에 대응 인증서 레코드가 있음), `verum_kernel`의 `replay_smt_cert`는 솔버 출력을 암묵적으로 신뢰하거나 외부 SMT 증명으로부터 `CoreTerm` 증거(witness)를 재구성하는 대신 현재 닫힌 실패(`Err(KernelError::UnsupportedSmtCertificate)`)로 처리합니다.

`Refine` 규칙과 이를 둘러싼 신뢰 구조에 대해서는 **[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)**을 참고하십시오.

## 컴파일러 설정 옵션(Rust 크레이트 내부) {#configuration-knobs}

컴파일러의 `verum_types` 크레이트에서 (`RefinementChecker::new`에 전달되는) `RefinementConfig`는 네 개의 설정 필드를 제공하며, 모두 검사기에서 그대로 반영됩니다:

| 필드 | 기본값 | 제어 대상 |
|---|---|---|
| `enable_smt` | `true` | SMT 기반 포섭(subsumption) 검사의 마스터 스위치입니다. `false`이면 문법적 검사기만 동작하며, SMT 전용 의무는 `Unknown`을 반환합니다. |
| `timeout_ms` | `100` | 쿼리당 SMT 타임아웃이며, **모든 `check` 호출 직전에** `SmtBackend::set_timeout_ms(ms)`를 통해 백엔드로 전달됩니다. 백엔드는 쿼리당 타임아웃 예산을 기반 솔버로 전파합니다. |
| `enable_cache` | `true` | 검증 조건(VC) 메모이제이션입니다. 캐시 키는 `hash(predicate, value)`이며, 동일한 의무는 즉시 단락 평가(short-circuit)됩니다. |
| `max_cache_size` | `10000` | 캐시가 이 항목 수에 도달하면 가장 오래되거나 빈도가 낮은 1/10을 제거합니다(LRU 방식 정리). |

컴파일러 내부의 사용자 정의 솔버 어댑터는 `verum_smt`에 정의된 Rust `SmtBackend` 트레이트를 구현하며, 쿼리당 예산을 전달하기 위해 `set_timeout_ms`를 오버라이드할 수 있습니다(오버라이드하지 않으면 소스 호환성을 유지하는 no-op 기본 구현을 상속받습니다).

## 상호 참조 {#cross-references}

- **[쿡북 → 정제 패턴](/ko/docs/cookbook/refinements)** — 실제로 자주 쓰이는 관용구들.
- **[쿡북 → 검증(Validation)](/ko/docs/cookbook/validation)** — 시스템 경계에서의 정제 활용.
- **[쿡북 → 리플렉션 친화적 술어](/ko/docs/cookbook/logic-functions)** — 정제 어휘 확장하기.
- **[쿡북 → SMT 디버깅](/ko/docs/cookbook/smt-debug)** — 솔버가 의무를 증명하지 못할 때.
- **[검증된 자료구조 튜토리얼](/ko/docs/tutorials/verified-data-structure)** — 루프 불변식을 포함한 종단간(end-to-end) 활용.
- **[검증 → 점진적 검증](/ko/docs/verification/gradual-verification)** — 아홉 가지 실행 전략(`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`)과 2계층 디스패치 아키텍처.
- **[검증 → 정제 리플렉션](/ko/docs/verification/refinement-reflection)** — 리플렉션되는 단편과 잘못된 리프가 모듈을 오염시키지 않도록 막는 폐쇄(closure) 게이트.
- **[검증 → 프레임워크 공리](/ko/docs/verification/framework-axioms)** — 외부 수학에서 정제와 관련된 결과를 공리로 도입하기(Petz 양자 계량 단조성, Bures 경계 등).
- **[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)** — `Refine` 규칙과 SMT 해소가 TCB 밖에 머무는 방식.
