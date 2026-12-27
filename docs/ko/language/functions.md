---
sidebar_position: 8
title: 함수
description: "Verum 문서: 함수."
locale: "ko"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/ko/docs/language/functions"
---

# 함수 {#functions}

## 빠른 시작 {#quick-start}

하나의 실행 가능한 예제에서 `pure fn`, 고차 함수 매개변수(`fn(Int) -> Int`), 그리고 `&mut` 매개변수 갱신을 함께 결합해 봅니다:

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## 구조 {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

바깥쪽부터 안쪽으로 살펴보면 다음과 같습니다:

- `public` — 가시성; `pub`도 허용됩니다.
- `async` — 비동기 연산을 허용합니다; 호출은 즉시(eagerly) 실행되며 선언된 결과를 반환합니다.
- `fn` — 함수 선언.
- `callback: async fn(&mut Int) -> Int` — 명시적 비동기 계약을 가진 호출 가능(callable) 매개변수.
- `counter: &mut Int` — 가변 참조 매개변수.
- `-> Int` — 암묵적인 퓨처 래퍼가 없는 결과 타입.
- `{ ... }` — 본문; 마지막 표현식이 결과를 제공합니다.

제네릭 매개변수, `using [...]` 컨텍스트 요구사항, 타입이 지정된 오류 경계, 그리고 선행/후행 조건은 별도의 시그니처 구성 요소입니다. 컨텍스트는 런타임 의존성을 제공하며, 계산 속성(computational properties)은 본문에서 추론된 연산을 기술합니다. 호출 가능 객체 어노테이션이 순수성(purity)을 보장하지는 않습니다. [컨텍스트 주입](./context-system.md), [오류 처리](./error-handling.md), [비동기 및 동시성](./async-concurrency.md)을 참조하세요.

## 함수 수식어 {#function-modifiers}

가시성은 함수 수식어 앞에 위치합니다(`visibility`와 `function_modifiers`는 `verum.ebnf`에서 별도의 생성 규칙입니다). 가시성 형식은 `public`(또는 축약형 `pub`), `public(cog)`, `public(super)`, `public(in path)`, `internal`(현재 정의한 모듈로 제한됨), `protected`, 그리고 `private`(생략 시 기본값)입니다.

`function_modifiers`는 순서가 중요합니다:

| 수식어 | 의미 | 함의 |
|--------|------|------|
| `pure` | 추론된 계산 속성 검사를 요청 | 컨텍스트 절 확장 없음; 아래 제한 사항 참조 |
| `meta` / `meta(N)` | 스테이지 N에서 컴파일 타임 실행 가능 | `pure`; meta 컨텍스트만 `using` 가능 |
| `async` | 즉시 실행되어 선언된 결과를 반환 | 별도 태스크에는 `spawn` 사용; 명시적 퓨처는 자체 폴링(polling) 계약을 가짐 |
| `cofix` | 공귀납적 고정점(공재귀, corecursive) | 생산성(productivity) 검사를 충족해야 함 |
| `unsafe` | 검증되지 않은 연산을 수행할 수 있음 | 호출자에게 `unsafe { ... }` 블록이 필요 |

수식어와 컨텍스트 요구사항은 서로 다른 계약을 표현합니다. 특히 `async`는 순수성을 요청하지 않으며, `using [...]`은 계산 속성 집합이 아니라 런타임 의존성을 선언합니다.

### 시그니처 순서 템플릿 {#signature-order-template}

모든 Verum 함수 시그니처는 하나의 정규 절 순서(`grammar/verum.ebnf`)를 따릅니다:

```verum
@verify(formal)                                 // 1. attributes
public                                          // 2. visibility (public | pub | public(cog) | ...)
pure async unsafe                               // 3. modifiers (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. runtime DI contexts
    where T: Display                            // 6. generic bounds
    requires items.len() > 0                    // 7. preconditions
    ensures result >= 0                         // 8. postconditions
{
    items.len()
}
```

### 순수성과 계산 속성 {#purity-and-computational-properties}

`pure fn`은 본문과 본문이 호출하는 호출 가능 객체들의 계산 요구사항을 검사합니다. 속성 규칙은 `IO`, `Async`, `Mutates`, `ReadsExternal`, `WritesExternal`, `FFI`, `Spawns`를 배제합니다. 반면 `Fallible`, `Divergent`, `Allocates`는 허용합니다. 순수성은 종료(termination)나 실패 없음을 보장하지 않습니다. 리소스별 속성 배리언트 전부가 이 배제 규칙에 포함되는 것은 아닙니다. [속성 요구사항 구현](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs)을 참조하세요.

순수 함수는 자신이 소유한 레코드의 필드를 갱신할 수 있습니다. 가변 참조를 통해 같은 필드에 대입하면 호출자의 레코드를 변경하므로 `Mutates`가 추가됩니다. `DerefMut`을 통한 암묵적 필드 접근도 같은 규칙을 따릅니다. 필드를 읽는 것은 순수성 바운드를 유지합니다.

기본 인자 표현식과 `requires`/`ensures` 절 역시 검사되는 함수 바운드에 기여합니다. 이 표현식들 내의 알 수 없는 연산은 전달 래퍼(forwarding wrapper)를 거쳐도 알 수 없는 상태로 남습니다.

재귀 함수는 컴파일러가 도달 가능한 모든 호출을 추적해 일시 중단(suspension)을 배제할 수 있을 때 동기식 콜백 요구사항을 충족할 수 있습니다. 이는 서로 다른 모듈에 있는 상호 재귀 함수에도 적용됩니다. 도달 가능한 비동기 호출이나 미해결 호출이 있으면 바운드는 열린 상태로 남습니다. 동기식 재귀 함수라도 여전히 무한히 실행될 수 있습니다.

호출 요구사항은 선택된 호출 가능 객체의 타입에서 비롯됩니다. 알려진 본문 풋프린트나 선언된 제한이 필요한 속성을 확립할 수 있지만, 정보가 부족하면 순수성을 확립할 수 없습니다. 특히 `fn(A) -> B`나 `async fn(A) -> B` 어느 쪽도 단독으로 순수 콜백을 약속하지 않습니다.

`pure fn(A) -> B` 타입의 매개변수는 연산이 순수성 바운드를 충족하는 동기식 콜백을 요구합니다. `pure fn<T>(T) -> T`처럼 지역적으로 전칭 양화된 콜백에도 동일한 바운드가 적용됩니다.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

대여된 순수 함수를 호출할 때는 호출 자체를 검사합니다. 소유권을 가져갈 때는 캡처된 값들의 정리(cleanup)도 함께 고려해야 합니다. 타입 인덱스에서 안정적인 입력에 적용된 컨텍스트 없는 순수 콜백은 콜백의 정체성과 인자 순서를 유지합니다. 예를 들어 `p: C.at(f(x))`가 주어졌을 때 `p`를 `C.at(g(x))`로 반환하려면 두 인덱스 값이 일치한다는 증거가 필요합니다.

클로저나 이름 있는 함수는 구체적 소스 메서드들이 다른 동기식 연산만 호출할 때 동기식 콜백 매개변수를 충족할 수 있습니다. 본문이 소유된 값을 순회할 때 검사기는 선택된 `into_iter`와 `next` 메서드를 추적하고 커서 및 그 요소들의 정리를 검사합니다. 함수나 클로저는 반환할 때 여전히 소유하고 있는 값 전달 매개변수를 해제합니다. 매개변수 전체를 반환하면 소유권이 호출자에게 넘어갑니다. 콜백은 두 아핀(affine) 레코드의 유일한 필드들을 동기식 함수에 전달할 수 있습니다. 예를 들어 `sink(left.take(), right.take())`에서 각 `take`는 자신의 레코드를 소비하고 그 필드를 반환합니다. 레코드에 자체 소멸자가 있거나 조기 반환으로 인해 소비되지 않은 채 남으면, 그 정리 비용도 여전히 콜백의 바운드에 반영됩니다.
콜백의 복사본을 저장하는 레코드 생성자는 반환된 레코드 안에 그 캡처를 살아 있게 유지합니다. 자체 `Drop`을 가진 입력 레코드는 원래 복사본이 스코프를 벗어날 때 여전히 그 소멸자를 실행할 수 있습니다. 이 경로들 중 어느 하나라도 알 수 없는 연산이 있으면 콜백 바운드는 열린 채로 남습니다.
예를 들어, 콜백이 `parse_int()`로 `Text`를 파싱하고 `Result.map`으로 성공 값을 변환하며 `Result.map_err`로 오류를 변환할 수 있습니다. 두 변환 모두 선언된 동기식 콜백 타입을 충족해야 합니다. 비동기 변환을 전달하면 이를 요구하는 호출 지점에서 실패합니다.

동일한 규칙이 `@intrinsic(...)`에도 적용됩니다. 피연산자를 검사하는 것만으로는 해당 연산의 계산 속성이 확립되지 않습니다. 알려진 연산 계약이 없으면 검사기는 제한 없는 풋프린트를 유지하며 이를 순수성의 증거로 사용하는 것을 거부합니다. 상수로 하향(lowering)되는 연산은 정규 VBC(Verum 바이트코드) 레지스트리에서 순수 계약을 얻지만, 이것이 런타임 연산이나 그 인자에 순수성을 부여하지는 않습니다. 검사된(checked) 스칼라 덧셈, 뺄셈, 곱셈 및 부호 있는 나눗셈은 값 생성 바운드(value-construction bound)를 가집니다. 즉 `Maybe` 결과를 할당하거나 할당에 실패할 수는 있지만 사용자 코드를 호출하거나 외부 상태에 접근하지는 않습니다. 산술 오버플로는 `Maybe.None`으로 표현됩니다. 이 바운드는 인자의 요구사항과 독립적으로 선택된 데이터 생성자에도 적용됩니다. 컴파일 타깃의 `@cfg` 술어에 의해 제외된 문장은 어떠한 속성도 기여하지 않습니다.

본문 없는 인트린직 선언은 임포트된 별칭을 통한 경우를 포함해 자신이 선택한 VBC 하향(lowering)에 의해 확립된 바운드만 상속합니다. 소스 본문에 붙은 인트린직 어노테이션은 해당 본문 검사를 대체하지 않습니다. 동기식 바운드는 일시 중단을 배제할 뿐 순수성을 확립하거나 인자 표현식의 요구사항을 제거하지는 않습니다. 분류되지 않은 연산은 제한 없는 상태로 남습니다.

텍스트 바이트 길이와 바이트 뷰, 슬라이스 길이, 내장 슬라이스/배열 포인터 뷰는 값 생성 바운드를 가집니다. 이들은 제공된 입력을 읽고 할당하거나 실패할 수 있으며, 피연산자 계산은 자체 요구사항을 유지합니다.

참조 전용 래퍼는 선언된 매개변수를 선택된 연산에 직접 전달하는 경우 전체 본문이 검사되기 전에 인트린직의 바운드를 보존할 수 있습니다. 제네릭 매개변수는 해당 선언에 속해야 하고, 인자 타입은 정확히 일치해야 하며, 스칼라 변환은 일반 캐스트 검사를 통과해야 합니다. 추가 실행 작업, 숨겨진 입력 또는 증명되지 않은 변환은 이 증거를 상속하지 않습니다.

메서드 본문이 검사된 후에는, 직접 호출과 함수 값으로서의 사용을 위해 추론된 바운드가 해당 메서드에 계속 연결됩니다. 같은 이름의 다른 메서드가 그 증거를 대신 제공할 수는 없습니다.

레코드 필드와 인스턴스 메서드의 이름이 같으면 멤버 표현식은 필드를 읽습니다. 그렇지 않으면 `counter.read`처럼 선택된 메서드가 호출 가능 객체가 될 때 구체적 수신자(receiver) 타입을 유지합니다. 일반 매개변수, 결과 및 비동기 바운드도 여전히 적용됩니다. 예를 들어 `async fn read(&self, n: Int) -> Int` 메서드는 `async fn(Int) -> Int`로 저장될 수 있습니다. `fn(Int) -> Int`를 요구하는 소비자는 이를 거부합니다. 임포트된 `pure fn` 시그니처는 구현 본문을 사용할 수 없는 경우에도 동기식 바운드를 제공합니다.

추론된 속성 정보는 전방 호출(forward call)이나 임포트된 선언에서는 사용할 수 없는 경우가 있습니다. 따라서 구현이 순수하더라도 충분한 증거가 없는 호출은 순수 함수 내부에서 거부될 수 있습니다. 선언 순서와 무관한 속성 추론이나 컴파일된 라이브러리를 통한 완전한 속성 전달은 일반적으로 보장되지 않습니다.

컨텍스트 요구사항은 별개입니다. `using [C]`는 런타임 의존성을 선언하며 순수 함수에서는 허용되지 않습니다. `using [!C]`는 순수성 어노테이션이 아니며, 본문에서 컨텍스트 사용 배제가 완전히 강제되지는 않습니다. IO 같은 계산 속성은 암묵적으로 사용 가능한 컨텍스트 선언이 아닙니다. 지원되는 컨텍스트 검사는 [컨텍스트 주입](./context-system.md)을 참조하세요.

## 매개변수 {#parameters}

단순한 이름뿐만 아니라 매개변수 패턴도 사용할 수 있습니다:

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

수신자(receiver) 매개변수는 전용 형태를 사용합니다:

```verum
fn method(&self) { ... }               // 불변 대여
fn mutate(&mut self) { ... }           // 가변 대여
fn consume(self) { ... }               // 값 전달
fn read_checked(&checked self) { ... } // 안전성이 증명된 대여
```

안전한 동기식 함수에서 이름 있는 `&T` 또는 `&mut T` 매개변수에 `@noescape`를 붙이면 대여 범위를 해당 호출로 제한합니다. 구현은 피참조체를 읽을 수 있고 가변 참조를 통해 수정할 수도 있습니다. 대여를 반환하거나, 살아남는 객체에 저장하거나, 반환되는 클로저에 캡처하면 수명(lifetime) 오류가 됩니다. 이미 피참조체 내부에 저장되어 있던 참조는 복사될 때 자신의 수명을 유지합니다.

`move` 클로저는 레코드를 소유하고 매 호출마다 스코프 제한 함수(scoped function)에 전달할 수 있습니다. 그 함수가 레코드에서 공유 참조를 복사해 결과로 반환하면, 결과는 원래의 피참조체를 대여합니다. 캡처 자체의 필드에 대한 참조는 호출 내부에 머무릅니다.

`&self` 또는 `&mut self`에 같은 어트리뷰트를 붙이면 수신자의 대여를 호출로 제한합니다. 메서드는 이전에 수신자에 저장되어 있던 참조의 피참조체가 충분히 오래 살아남을 때 그 참조를 반환할 수 있습니다. 수신자 자신의 저장소를 대여하고 그 대여를 반환하는 것은 수명 오류입니다.
`pair.exchange(first, last)` 같은 메서드는 이전 두 값을 모두 반환하고 두 개의 새 참조를 저장할 수 있습니다. 각 새 피참조체는 호출자가 해당 저장된 참조를 사용하는 동안 계속 살아 있어야 합니다.

프로토콜 구현은 구현이 다른 매개변수 이름을 사용하더라도 수신자 또는 인자 위치에서 이 요구사항을 상속합니다. 호출자는 제네릭 프로토콜 바운드 또는 동적 프로토콜 수신자를 통해 지역 버퍼를 전달할 수 있습니다.

### 기본 매개변수 값 {#default-parameter-values}

후행 매개변수는 호출에서 해당 인자를 생략할 때마다 평가되는 기본값 표현식을 선언할 수 있습니다:

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // 선언 모듈의 seed를 사용해 42로 평가됨
}
```

기본 인자 평가는 네 가지 컴파일 타임 계약을 강제합니다:

- **어휘적 스코프 격리.** 생략된 기본 표현식은 자신이 선언된 모듈의 어휘적 스코프에서 평가됩니다(선언 모듈의 상수, 헬퍼, 타입, 수신자 스코프를 해석함). 호출자의 지역 변수, 호출자 모듈 바인딩, 호출자 반환 타입 힌트 또는 호출자 제네릭 바인딩을 결코 캡처하지 않습니다.
- **순환 및 깊이 거부.** 직접적 및 상호 순환적인 기본 인자 체인은 컴파일 타임에 거부되며, 중첩된 기본 인자 정교화(elaboration)는 최대 중첩 깊이 8로 제한됩니다.
- **선언된 스칼라 캐리어(carrier).** 직렬화된 리터럴 기본값은 소거된 포인터 ABI 슬롯이나 텍스트 타입 힌트가 아니라 매개변수의 선언된 의미적 스칼라 캐리어에 대해 검증됩니다. 포인터 폭 정수 별칭(`USize`, `UIntSize`, `usize`, `ISize`, `IntSize`, `isize` 및 이들에 대한 투명한 타입 별칭)은 부호성과 전체 64비트 도메인(`USize`의 경우 `0..=18446744073709551615`; `ISize`의 경우 `-9223372036854775808..=9223372036854775807`)을 유지합니다. 정수 리터럴 접미사는 선언된 캐리어와 일치해야 하며, 범위를 벗어난 리터럴, 불일치하는 접미사, 그리고 원시 포인터나 안전하지 않은 참조(`*const T`, `*mut T`, `&unsafe T`)에 대한 스칼라 리터럴 기본값은 거부됩니다.
- **아카이브 임포트 기본값.** 스칼라 리터럴 기본값은 모듈 메타데이터에 직렬화되며 컴파일된 아카이브 경계를 넘어 전체 캐리어 검사와 함께 리플레이됩니다. 비리터럴 기본 표현식은 정의된 어휘적 스코프에 의존하므로, 아카이브에서 임포트된 함수를 호출할 때 생략되면 조용히 실패하거나 잘못된 인자 개수 오류를 보고하는 대신 명시적 진단과 함께 거부됩니다.

### 함수 타입 내의 이름 {#names-in-function-types}

함수 타입 내의 이름 있는 입력은 뒤따르는 입력 타입과 결과 타입에 나타날 수 있습니다. 각 호출은 전달된 순서대로 인자를 치환합니다. 여기서는 `op`에 공급된 두 값으로 결과가 인덱싱됩니다.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

컨텍스트 없는 `pure fn` 선언은 인덱스를 제공할 수 있습니다. 예를 들어 `difference(left, right)`와 `difference(right, left)`는 서로 다른 인덱스를 선택합니다. 임포트 별칭은 원래 함수의 정체성을 보존합니다.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

중첩된 함수 타입은 바깥쪽 입력을 사용할 수 있습니다. 같은 이름의 안쪽 입력은 바깥쪽 입력을 가립니다(shadow). `Int where |x| true` 같은 정제(refinement) 내부에 도입된 이름은 그 술어에 지역적입니다.

## 반환 {#return}

본문의 마지막 표현식이 반환값입니다. `return expr;`는 조기 반환을 위한 제어 흐름 연산자입니다.

생략된 반환 타입 어노테이션은 함수 본문에서 추론될 수 있습니다. 공개 경계에서는 명시적 반환 타입을 사용하세요. 값을 반환하지 않는 함수의 타입은 `()`입니다.

제네릭 함수는 자신이 소유한 매개변수에 대해 대여된 메서드를 호출한 결과를 반환할 수 있습니다. 이 예제에서 `take_first`가 반환될 때 커서는 소비됩니다. 선택된 `next` 구현이 해당 항목이 커서보다 오래 살아남을 수 있는지 결정합니다.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

정수를 산출하는 커서는 이를 값으로 반환할 수 있습니다. 필드에서 공유 참조를 복사하는 커서는 원래 대상이 살아 있는 동안 그 참조를 반환할 수 있습니다. 커서 내부에 저장된 정수에 대한 참조를 반환하면 반환 시점에 커서의 저장소가 끝나므로 `E312`가 발생합니다. 동일한 검사가 전달 함수(forwarding function)와 임포트된 선언을 통해서도 적용됩니다.

워커(worker)는 대기 중인(pending) 폴(poll)을 가로질러 호출자 소유 데이터에 대한 참조를 유지할 수 있습니다. 예를 들어 래퍼는 `self.work.read(&mut self.clock)`을 호출하고 워커를 호출자에게 반환할 수 있습니다. 선택된 `read`가 반환된 워커 안에 래퍼의 시계(`clock`)에 대한 참조를 저장하면, 시계가 래퍼와 함께 소멸되므로 해당 호출은 `E312`를 발생시킵니다. 호출자가 아카이브에서 구현을 임포트할 때도 동일한 검사가 적용됩니다.

함수가 가변 `Maybe<F>` 슬롯에서 워커를 꺼낼 때도 같은 규칙이 적용됩니다. 함수는 `Pending` 상태에서 워커를 다시 슬롯에 넣고 다음 폴에서 호출자 소유 데이터로부터 결과를 읽을 수 있습니다. 폴의 임시 컨텍스트에 대한 참조를 워커에 저장하면 함수가 불리언만 반환하는 경우에도 `E312`가 발생합니다.

정적 메서드도 같은 종류의 결과를 반환할 수 있습니다. 예를 들어 `Source<T>`의 구현은 `origin<I: Feed<Item = T>>(input: I) -> T`를 선언할 수 있습니다. 선택된 `read` 메서드가 `input`에서 기존 참조를 복사하면 `Source<&Int>.origin(input)`은 원래 정수에 대한 참조를 반환합니다. 그 정수는 결과보다 오래 살아남아야 합니다. `origin`이 `input`을 `read`를 호출하는 제네릭 헬퍼로 전달할 때도 동일한 요구사항이 적용됩니다.

튜플은 메서드 결과를 원래 입력과 함께 운반할 수 있습니다. 여기서 `pair(73)`은 `(73, 73)`을 반환합니다. 공유 참조 필드를 가진 레코드의 경우, 선택된 `clone`은 그 대상이 반환된 쌍보다 오래 살아남을 때 필드의 기존 참조를 복사할 수 있습니다.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

선언된 `List<T>` 결과는 [배열 반환 제한 사항](./types.md#returning-an-array-as-a-list)의 적용을 받으면서 직접 생성된 패킹된 숫자 배열을 새 확장 가능한 리스트로 복사하는 것을 지원합니다. 이는 함수나 클로저 자체의 반환 경계에 적용됩니다.

`?`를 사용한 오류 전파는 같은 호출 가능 객체 내의 `try`가 실패를 처리하지 않는 한, 가장 가까운 함수나 클로저의 반환 경계를 사용합니다. 레코드 필드, 인자 및 타입 어노테이션이 붙은 지역 변수의 기대 타입은 호출 가능 객체의 반환 타입을 대체하지 않습니다. [오류 전파](/ko/docs/language/error-handling)를 참조하세요.

## 제너레이터 함수 {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**제너레이터는 반환하는 타입이 아니라 산출(YIELD)하는 타입을 선언합니다.** `fn* fibonacci() -> Int`는 호출자가 `Iterator<Item = Int>`를 받는 함수이며, `-> Int`는 한 번의 `yield`를 기술합니다. `-> Iterator<Int>`라고 쓰면 제너레이터가 이터레이터 전체를 산출한다는 뜻이 됩니다.

- `fn*` — 동기 제너레이터; `-> T`를 선언하면 호출자는 `Iterator<Item = T>`를 얻습니다.
- `async fn*` — 비동기 제너레이터; `-> T`를 선언하면 호출자는 `Stream<T>`인 `AsyncIterator<Item = T>`를 얻습니다.

`grammar/verum.ebnf`는 `yield` 생성 규칙에서 이 규칙을 명시하며(`fn* range(n: Int) -> Int`), 표준 라이브러리도 동일하게 작성합니다: `core/shell/command.vr`은 한 번에 하나의 결과를 산출하는 `async fn* stream_lines(&self) -> Result<Text, ShellError>`를 선언합니다.

## 루프 불변식과 감소식 {#loop-invariants-and-decreases}

검증된 함수 내부의 루프는 두 개의 절을 받습니다:

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` — 진입 시와 매 반복 후에 반드시 성립해야 합니다.
- `decreases` — 매 반복마다 엄격하게 감소하는 정초(well-founded) 측도입니다. 종료를 증명합니다.

## 계약 {#contracts}

### `requires` — 선행 조건 {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

여러 선행 조건은 단일 `requires` 절에 쉼표로 구분하여 작성하거나, 별도의 줄에 `requires` 키워드를 반복하여 논리곱으로 연결할 수 있습니다.

### `ensures` — 후행 조건 {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

여러 후행 조건은 단일 `ensures` 절에 쉼표로 구분하여 작성하거나 `ensures` 키워드를 반복하여 작성할 수 있습니다. 후행 조건에는 `where ensures <expr>`도 허용됩니다(`where requires`는 파싱되지 않음). `result`는 반환값을 가리킵니다. 전체 절 문법은 **[검증 → 계약](/ko/docs/verification/contracts)**을 참조하세요.

### 후행 조건에서의 `old(expr)` {#old-expr-in-postconditions}

`old(expr)`는 함수 진입 시점의 `expr` 값을 캡처합니다 — "변화량(delta)" 계약에 유용합니다:

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` — 루프 계약 {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // 매 반복마다 참
        decreases hi - lo                             // 엄격하게 감소 → 종료
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

`invariant`는 루프 조건의 부정과 논리곱으로 결합되었을 때 후행 조건을 함축해야 합니다. `decreases` 표현식은 매 반복마다 엄격하게 감소하는 음이 아닌 정초 값이어야 하며, 이는 루프가 종료됨을 증명합니다.

### 계약이 해소되는 방식 {#how-contracts-are-discharged}

1. `requires` / `ensures` 절은 **Phase 3a**(계약) 및 **Phase 4**(의미 분석)에서 SMT 의무를 생성합니다.
2. `invariant + decreases`는 Phase 4에서 루프 지역 의무를 생성합니다.
3. 각 의무는 함수의 `@verify(...)` 전략에 따라 단일 솔버 어댑터 또는 포트폴리오로 전달됩니다.
4. 결과는 SMT-LIB 지문(fingerprint)을 키로 캐시되며 증분 빌드 간에 재사용됩니다.

전체 의미론은 **[검증 → 계약](/ko/docs/verification/contracts)**을, 단계별 안내는 **[쿡북 → 검증 추가하기](/ko/docs/cookbook/adding-verification)**를 참조하세요.

## 오류 처리 {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?`는 호출 가능 객체의 반환 변환이나 지역 `try` 핸들러를 통해 `Result.Err` 또는 `Maybe.None`을 전파합니다.
- `throw E`는 오류를 생성하여 전파합니다. `try ... recover` 블록 바깥에서 일치하는 `throws(...)` 절 없이 함수에서 `throw`를 사용하면 컴파일러 경고가 발생합니다(시그니처에 `throws(...)`를 선언하거나 `try ... recover`에서 오류를 처리하세요).

## 클로저 {#closures}

일반 `fn(T) -> U` 값은 이름 있는 함수 또는 공유 환경을 가진 클로저를 나타낼 수 있습니다. 클로저는 `|parameters| expression`을 사용하며, 매개변수가 없을 때는 `|| expression`을 씁니다.

호출 가능 계약은 생략된 클로저 매개변수의 타입을 제공합니다. 매개변수에 타입 어노테이션을 붙일 때는 호출자가 전달할 수 있는 모든 입력을 받아들여야 합니다. 예를 들어 `Bool`을 받는 클로저는 `fn(Int) -> Int` 매개변수를 채울 수 없습니다. 동일한 규칙이 모든 `A` 선택에 대한 `fn<A>(A) -> A`에도 적용됩니다.

함수 타입으로의 캐스트는 호환되는 시그니처를 가진 호출 가능 객체를 요구합니다. 정수나 원시 포인터는 `unsafe` 내부에서도 콜백을 제공할 수 없습니다.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

이 함수는 `7`을 반환합니다. 클로저 생성은 캡처된 모든 값의 원래 선언 타입을 검사합니다. 소유된 캡처는 제한 없는 사용(unrestricted usage)이 가능해야 하므로, 아핀(affine) 또는 선형(linear) 리소스는 일반 공유 호출 가능 객체로 들어갈 수 없습니다. 타입 증거의 부재는 복사를 허용하는 것이 아니라 거부 사유입니다. 함수 매개변수 및 결과 타입은 환경의 소유권을 기술하지 않습니다.

인터프리터에서 불변 캡처는 캡처된 타입의 일반 값 복사 규칙을 사용해 만든 복사본을 소유합니다. 결과로 나온 호출 가능 객체를 복사해도 동일한 환경을 유지합니다. 캡처된 값들은 마지막 호출 가능 객체 소유자가 해제될 때 소멸됩니다. 레코드 필드에서 읽은 호출 가능 객체를 바인딩하는 것 역시 소유자를 유지하며, 그 바인딩이 끝나더라도 레코드의 호출 가능 객체가 무효화되지는 않습니다.

제네릭 함수는 전달받은 함수를 호출하는 클로저를 반환할 수 있습니다. 그 함수가 캡처된 공유 참조의 복사본을 반환하면, 반환된 참조는 여전히 원래 값을 가리킵니다. 이 예제에서 `later(4)`는 `value`에 대한 참조를 반환하고 `probe_reference()`는 `73`을 읽습니다.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

원래 값은 참조가 마지막으로 사용될 때까지 살아 있어야 합니다. 전달된 함수가 자신이 캡처한 수신자의 필드를 대여한다면, 결과가 사용되는 동안 그 수신자 역시 살아 있어야 합니다.

반환된 클로저가 순수 콜백을 호출할 때도 순수 콜백은 동일한 저장소 요구사항을 따릅니다. 입력 바운드 `A: Copy`를 통해 각 호출은 인자를 첫 번째 콜백에 전달하고 원래 인자를 동기적으로 해제할 수 있습니다.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

두 배로 만든 뒤 3을 더하면, 합성은 `20`을 `43`으로 매핑합니다. 콜백 순서를 반대로 하면 `20`을 `46`으로, `11`을 `28`로 매핑합니다. 제네릭 콜백이 자신이 캡처한 저장소 내부를 가리키는 참조를 반환할 수 있다면, 호출자는 그 참조가 유효하게 유지됨을 입증해야 합니다. 컴파일된 모듈에서 합성을 임포트해도 이 검사는 보존됩니다.

인스턴스 메서드도 호출 가능 객체로 저장할 수 있습니다. `let read = make_counter().read`를 평가하면 `make_counter()`를 한 번 평가하고 결과 수신자를 매 호출마다 사용할 수 있도록 유지합니다. 원래 임시 객체와 클로저의 복사본은 각각 일반 소멸 규칙을 따릅니다. 레코드에서 `&mut self`를 받는 메서드를 저장하려면 `let loan = &mut counter; let update = loan.update;`처럼 살아 있는 가변 참조를 통해 바인딩하세요. 그러면 `update`를 통한 호출이 `counter`를 변경합니다. 소유하는 캡처 셀이 필요한 가변 레코드는 해당 셀에 타입이 지정된 수명 주기(typed lifecycle)가 없을 때 진단을 받습니다.

가변 캡처는 공유 셀을 사용합니다. 검사는 셀의 내용에 적용되므로 리소스를 박싱하더라도 소유권 제한을 우회할 수 없습니다:

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

이 함수는 `9`를 반환합니다. 두 호출 모두 같은 셀에 접근합니다. 호출 가능 객체를 공유하는 것이 독립적인 상태나 스레드 안전성을 약속하지는 않습니다. 명시적 참조는 자신의 참조 타입을 유지하며 대여 및 수명 규칙의 적용을 받습니다. 이 소유권 검사가 그 규칙들을 스스로 증명하지는 않습니다. 가변 캡처 셀은 소유된 호출 가능 인자나 캡처된 호출 가능 소유자에게 필요한 타입 지정 수명 주기를 갖추고 있지 않습니다. 이러한 경계는 지원되지 않는 캐리어를 거부하며, 지역 셀 기반 호출은 인터프리터에서 계속 사용할 수 있습니다.

제네릭 클로저는 캡처된 값과 독립적으로 생성자의 정확한 타입 인자를 유지합니다. 이 인자들은 클로저가 또 다른 클로저를 생성하는 경우를 포함해 생성자가 반환된 후에도 계속 사용할 수 있습니다:

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

이 함수는 `7`을 반환합니다. 서로 다른 인스턴스화는 별개의 타입 인자를 유지합니다. 호출, 동기식 콜백 및 패닉 복구는 클로저 자체의 증거를 사용합니다. 네이티브 특수화(specialization)는 클로저 생성을 따라가며 중첩된 본문을 특수화해 동적 타입 인자를 제거합니다. 네이티브 실행에서는 호출 가능 객체의 정확한 생성자가 하향기(lowerer)에게 계속 가용해야 합니다. 지역적으로 형성되고 복사된 불변 환경은 타입 지정 수명 주기를 가지지만, 생성자 계약을 확립할 수 없을 때 매개변수, 반환값, 집합체 저장소 또는 제어 흐름 합류점을 건너는 호출 가능 값은 거부됩니다. 일치하는 시그니처나 기대하는 형태를 가진 포인터 어느 쪽도 그 빠진 권한을 부여하지 않습니다. 모든 이름 있는 함수 값과 가변 환경의 완전한 회수는 네이티브 하향 계약의 범위 밖입니다.

누락된 인자, 미해결 연관 타입, 모호한 레거시 제네릭 슬롯은 거부됩니다. 이름 있는 제네릭 함수 값은 타입 인자를 결정하기 위해 완전한 기대 호출 가능 시그니처가 필요합니다. 캡처된 값은 있지만 선언된 캡처 타입이 없는 레거시 바이트코드는 다시 빌드해야 합니다.

클로저는 자체 반환 및 복구 경계를 가집니다. 클로저의 `?`는 명시적으로 작성되었든 호출 가능 시그니처에서 추론되었든 관계없이 자체 반환 타입을 사용합니다. 클로저 표현식을 감싸는 바깥쪽 `try`는 클로저의 핸들러가 되지 않습니다. [중첩된 호출 가능 객체와 복구](/ko/docs/language/error-handling#nested-callables-and-recovery)를 참조하세요.

## 전방 선언 {#forward-declarations}

`extern` 블록과 프로토콜 본문에서 `fn`은 본문 대신 `;`으로 끝납니다:

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
