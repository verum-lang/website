---
sidebar_position: 3
title: 타입
description: "Verum의 통합 타입 시스템 — 원시 타입, 레코드, 합 타입, 튜플, 배열, 슬라이스, 함수, 제네릭, 정제 타입, 의존 타입 및 역량 타입."
locale: "ko"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/ko/docs/language/types"
---

# 타입 {#types}

Verum은 `type Name is ...;`라는 단일 타입 정의 형식을 사용합니다. `is` 뒤에 오는
내용에 따라 정의하는 타입의 종류(레코드, 합 타입, 뉴타입, 타입 별칭, 정제 타입,
의존 쌍, 프로토콜)가 결정됩니다.

```verum
type Point is { x: Float, y: Float };                     // 레코드
type Shape is Circle { radius: Float } | Point;           // 합 타입
type UserId is (Int);                                     // 뉴타입
type NonEmptyText is Text { self.len() > 0 };             // 정제 타입
type Show is protocol { fn show(&self) -> Text; };        // 프로토콜
```

모든 의미론적 컬렉션 및 문자열 타입은 구현 세부 사항을 드러내는 이름 대신
의도를 드러내는 이름(`List<T>`, `Map<K, V>`, `Set<T>`, `Text`, `Maybe<T>`,
`Result<T, E>`, `Heap<T>`)을 사용합니다.

## 원시 타입 {#primitives}

| 타입 | 설명 |
|------|------|
| `Bool` | `true` 또는 `false` (1바이트) |
| `Int` | 표준 64비트 부호 있는 정수 |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | 크기가 지정된 부호 있는 정수 |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | 크기가 지정된 부호 없는 정수 |
| `ISize`, `USize` | 플랫폼 포인터 크기의 정수 |
| `Float` / `Float64` | 표준 64비트 IEEE 754 부동소수점 |
| `Float32` | 32비트 IEEE 754 부동소수점 (아래 Tier 0 참고 사항 참조) |
| `Char` | 유니코드 스칼라 값 (4바이트, U+0000..U+10FFFF) |
| `Text` | UTF-8 문자열 (`core.text`에 정의) |
| `Byte` | `UInt8`의 별칭 |
| `()` | 유닛 (0바이트) |
| `!` / `Never` | 네버 (값이 존재하지 않는 바닥 타입) |
| `unknown` | 최상위 타입 (사용 전에 타입을 좁혀야 함) |

:::warning{title="Tier 0에서는 `Float32`가 축소되지 않습니다"}
Tier 0 VBC(Verum 바이트코드) 인터프리터에서 `Float32` 값은 `f64` 비트 패턴을
유지하며 `Float` 메서드로 디스패치됩니다.

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (f64 인코딩; f32는 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1, f32로 표현 불가
print(f"{y}");                  // 16777217 (실제 f32는 16777216으로 반올림)

let small: Float32 = 1e-40;     // f32 기준 비정규(subnormal) 수
print(f"{small.is_normal()}");  // true (f64 범위에서 평가됨)
```

`Float32` 표기는 타입 시스템에서 검사되지만, Tier 0은 런타임 저장소로
64비트를 유지합니다. 비트 폭에 따라 결과가 달라지는 모든 `Float32` 메서드
(`to_bits`, `from_bits`, `is_normal`, `is_subnormal` 및 반올림 경계)는
인터프리터에서 64비트 정밀도로 평가되며, 비트 폭과 무관한 검사(`is_finite`,
`is_nan`)는 두 비트 폭에서 동일하게 동작합니다.
:::

## 빈 타입 {#empty-type}

타입 `!`에는 값이 존재하지 않습니다. 발산하는(diverging) 표현식은 어떤 결과
타입이 기대되는 위치에서도 사용할 수 있지만, 그렇다고 해서 `!`가 그 타입과
동일해지는 것은 아닙니다. `()`, `unknown` 값, 레코드 리터럴 중 어느 것도 이
타입을 구성할 수 없습니다. 별칭에서도 이 규칙은 그대로 유지되며, 무관한 명목
타입(nominal type)의 표기라고 해서 특별한 동작이 부여되지는 않습니다.

`core.math.logic.Void`는 `!`의 별칭입니다. 해당 모듈의 `Proof<P>` 레코드는
증거(witness)로서 실제 `P`의 값을 보유하며, 임의의 정수가 임의의 명제를
증명하지는 않습니다.

## 레코드(곱 타입) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

레코드 리터럴:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

레코드 리터럴은 해당 타입이 선언한 **모든** 필드를 반드시 명시해야 합니다.

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

이 규칙은 레코드 리터럴이 등장하는 모든 위치에서 적용되며, 헤드가
`Point { … }`로 쓰이든 `implement` 블록 내부의 `Self { … }`로 쓰이든,
타입이 명시된 `let` 바인딩이나 함수 반환 표현식으로 쓰이든 관계없이
동일하게 적용됩니다.

레코드 갱신(record update)은 기준 값으로부터 나머지 필드를 채워 넣으며,
필드의 일부만 지정할 수 있는 유일한 형식입니다.

```verum
let p2 = Point { x: 3.0, ..p };    // p에서 y를 복사
```

### 필드 가시성 {#field-visibility}

레코드를 내보내더라도 별도 표시가 없는 필드는 선언된 모듈 비공개로 남습니다.
다른 모듈에서 직접 접근을 허용하려면 필드를 `public`으로 지정하십시오. 대신
공개 팩토리 함수와 접근자(accessor)를 통해 제어된 접근을 제공할 수도
있습니다. 위 예제들은 선언된 모듈 내부에서 필드를 사용합니다.

패턴에서 필드를 읽거나 쓰거나 이름을 지정하려면 해당 필드에 대한 접근
권한이 필요합니다. 레코드를 생성하려면 `..base`나 기본값으로 제공되는
필드를 포함하여 모든 필드에 대한 접근 권한이 필요합니다. 비공개 필드에
접근하지 않고도 명목 타입의 값을 전달하거나 빌릴(borrow) 수 있습니다.

닫힌 구조적 레코드(closed structural record)로 변환하더라도 비공개 필드를
노출할 수는 없습니다. 다시 명목 타입으로 변환하려면 필드의 이름과 타입이
완전히 일치하더라도 해당 타입을 생성할 권한이 필요합니다.

### 행 다형성 {#row-polymorphism}

레코드 타입은 *확장 가능(extensible)*하게 선언할 수 있습니다. 즉, 알려진
필드를 지정하고 나머지는 뒤쪽의 행 변수(row variable)를 통해 열어 둘 수
있습니다. 행 다형(row-polymorphic) 함수는 나열된 필드를 최소한으로 포함하는
모든 레코드와 함께 동작합니다.

```verum
// `x: Int` 필드를 가진 모든 레코드를 받으며, 그 외 어떤 필드가 있는지는
// 상관하지 않습니다. 행 변수 `r`이 나머지 필드를 포착합니다.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // 정상 — r이 { y: Int }와 단일화됨
get_x(p3d);  // 정상 — r이 { y: Int, z: Int }와 단일화됨
```

여러 개의 알려진 필드와 하나의 행 변수를 함께 사용할 수도 있습니다.

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

중첩 행 다형성 — 각 내부 레코드가 자신만의 행 변수를 가질 수 있습니다.

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

행 변수가 없는 닫힌 레코드(closed record)는 필드 집합의 정확한 일치를
요구하며, 행 다형 코드는 이보다 엄격하게 더 허용적으로 동작하도록
설계되었습니다. 다만 현재 열린 형식은 *파싱*만 수행하고 필드 존재
제약은 강제하지 않으므로, 지정된 필드가 누락된 레코드가 아직 거부되지
않는다는 점에 유의하십시오. 현재 지원 상태는
**[행 다형성](/ko/docs/language/row-polymorphism)**을 참조하십시오.

## 합 타입(배리언트) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

페이로드가 없는 배리언트, 이름 있는 필드를 가진 배리언트, 튜플 페이로드를
가진 배리언트를 모두 같은 선언 안에 함께 사용할 수 있습니다.

이름 있는 배리언트 필드는 저마다의 가시성을 가집니다. 합 타입을 내보내더라도
비공개 필드까지 내보내지는 않습니다. 선언된 모듈 밖에서 생성하려면 선택한
페이로드의 모든 필드에 대한 접근 권한이 필요합니다. 패턴에서는 가시적인
필드를 바인딩하고 나머지를 `..`로 생략할 수 있으며, `_`를 사용하더라도
비공개 필드의 이름을 명시적으로 적는 것은 거부됩니다. 이름을 바꾸어
임포트하거나 타입 별칭을 사용해도 원래 선언의 필드 가시성이 유지됩니다.

튜플 페이로드 생성자는 이름이 있는 위치(named place)나 명시적 역참조에서
읽은 비제한(unrestricted) 값을 복사합니다. 아핀 또는 선형 지역 변수는
소유권을 페이로드로 이동(transfer)합니다. 참조 페이로드는 자신의 참조 타입을
유지하고 원래 값을 가리킵니다. 새로 계산된 값은 그대로 페이로드가 됩니다.

네이티브 출력에는 명시적 역참조로부터 생성된 레코드 페이로드에 관한 제약이
아직 남아 있습니다. `Choice.Value(*borrowed)`와 같이 작성하면 이후 원래
레코드를 변경할 때 페이로드가 함께 바뀔 수 있습니다.

생성자는 타입 이름 아래에 네임스페이스로 배치됩니다.

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

생성자는 자신을 선언한 합 타입과 타입 인자를 유지합니다. 예를 들어
`Color.Red`의 타입은 `Color`이며, 프로토콜 바운드도 이 선언된 타입을
기준으로 검사됩니다. 선언된 케이스나 튜플 레코드를 생성하는 연산은
메모리 할당과 실패 가능성이 있지만 사용자 콜백을 호출하거나 외부 상태에
접근하지 않으므로 `pure fn` 내부에서도 허용됩니다. 페이로드를 계산하는
호출은 각자 본래의 계산 속성을 유지하므로, 비동기적이거나 비순수(impure)한
호출을 생성자로 감싼다고 해서 그 호출이 순수해지지는 않습니다. 생성자
이름을 가리는(shadowing) 함수는 함수 자체의 계약을 유지합니다.

서로 다른 합 타입 선언은 케이스와 페이로드가 일치하거나 한 선언이 다른
선언의 모든 케이스를 포함하더라도 여전히 별개의 타입입니다. 두 타입
사이를 변환하려면 대상 케이스를 명시적으로 생성해야 합니다. 투명한
[별칭](#type-aliases)은 원래 선언을 유지하며, 패턴 매칭으로 케이스를
검사하더라도 그 정체성이 바뀌지 않습니다.

## 튜플 {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

뒤따르는 쉼표는 값 `(42,)`와 타입 `(Int,)` 모두에서 단일 원소 튜플을
구성합니다. 쉼표 없이 괄호만 쓰면 감싼 표현식이나 타입을 그룹화할 뿐입니다.

튜플의 앞선 요소는 뒤따르는 요소의 타입을 지정하는 데 사용되는 값에 이름을
붙일 수 있습니다. `(key: Int, C.at(key))`에서는 순수 메서드 `C.at`가
두 번째 요소의 타입을 선택합니다. 쌍 `p`는 `p.1: C.at(p.0)`를 가집니다.
두 요소를 함께 구조 분해(destructuring)하면 이 관계가 보존됩니다. 한 쌍의
첫 번째 요소와 다른 쌍의 두 번째 요소를 섞어 쓰려면 두 인덱스가 일치한다는
증거가 필요합니다.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

`p.0`에 값을 쓰거나 가변 빌림(mutable borrow)을 수행하면 `p.1`이 무효화될
수 있습니다. 이전 페이로드를 폐기할 수 있을 때는 쌍 전체를 교체하십시오.
`(key: Int, Int where |value| value == key)`와 같은 원시 정제 표기는 진단을
발생시키므로, 이전 값에 대한 의존성을 표현할 때는 검증된 타입 패밀리(checked
type family)를 사용하십시오.

함수가 방금 반환한 튜플에서 아핀 필드를 선택하면 해당 필드의 소유권이
이전되고 나머지 형제 필드는 드롭(drop)됩니다. 예를 들어
`let sender = oneshot<Int>().0;`는 송신자를 유지하고 버려진 수신자는
다음 문장 이전에 채널을 닫으므로, 이후 `sender.send(73)`을 호출하면
`Result.Err(73)`이 반환됩니다.

`type Position is (Int, Int);`와 같은 선언은 이름 있는 튜플 레코드를
도입합니다. 이는 `Position(12, 5)`로 생성합니다. 반면 표현식 `(12, 5)`는
익명 타입 `(Int, Int)`를 가집니다. 두 형식 모두 위치 기반 패턴(positional
pattern)을 지원합니다. `(first, .., last)`와 같은 패턴에서 마지막 바인딩은
곱 타입이 합 타입 케이스 내부에 중첩된 경우를 포함해 선언된 마지막 필드를
선택합니다.

## 배열과 슬라이스 {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // 고정 크기 배열
let zeros: [Int; 10] = [0; 10];                // 반복 원소
let ys: &[Int]       = &xs[..];                // 슬라이스 (길이를 포함하는 참조)
```

`[T; N]`은 **고정 크기** 타입입니다. `N`이 타입의 일부이므로 `xs.len()`은
컴파일 타임 상수이며, 바인딩 아래에서 변경될 수 없습니다.

고정 배열에서도 슬라이스에 선언된 메서드를 호출할 수 있습니다. 예를 들어
`mac.finalize().to_list()`는 고정 배열 다이제스트를 한 번 평가하고 그
바이트를 리스트로 복사합니다. 공유 수신자(shared receiver)는 원본 배열을
읽을 수 있으며, 가변 슬라이스 메서드는 쓰기 가능한 배열이나 새로 생성된
배열 값을 요구합니다.

`[T; _]` 타입의 매개변수는 원소 타입 `T`를 유지한 채 길이를 지정하지 않은
상태로 둡니다. `pairs: &[(Int, Bool); _]`가 주어지면 `for pair in pairs`
루프는 `pair.0`에서 `Int`를, `pair.1`에서 `Bool`을 읽습니다.

배열에 대한 참조는 **슬라이스로 크기 일반화(unsize)됩니다**. 아래의 세
가지 표기 모두 길이를 포함하는 슬라이스 참조를 생성하므로, `&[T]`를 받는
함수는 배열을 직접 받을 수 있습니다.

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // 단순 참조 — 길이 5로 크기 일반화됨
total(&xs[..]);     // 명시적 전체 범위 부분 슬라이스 — 길이 5
total(&xs[1..3]);   // 더 좁은 구간 — 길이 2
```

배열, 슬라이스, 또는 `List<T>`에 대한 범위 연산은 해당 원소들을 빌립니다.
`xs[1..3]`과 `&xs[1..3]` 모두 동일한 두 원소에 대한 공유 참조 `&[T]`를
생성합니다. `xs`가 쓰기 가능한 경우 `&mut xs[1..3]`을 통해 해당 원소들을
갱신할 수 있습니다. 이 뷰(view)는 자신의 수명 동안 기반 저장소를 빌립니다.

가변 슬라이스를 통해 값을 쓰면 호출자의 배열이 갱신됩니다.

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys는 이제 [0, 10, 20, 30]
```

### 배열을 리스트로 반환하기 {#returning-an-array-as-a-list}

반환 타입이 `List<T>`로 선언된 함수나 클로저에서는 직접 반환되는 패킹된
수치 배열을 새 리스트로 복사할 수 있습니다. 반환 시 리스트 저장소를 할당하고
각 원소를 복사하므로 호출자는 `push`로 결과를 확장할 수 있습니다. 빈 배열도
마찬가지로 확장 가능한 빈 리스트를 생성합니다. 복사에 걸리는 시간은 원소
개수에 비례합니다.

이 변환은 표준 `List` 선언과 그에 지원되는 생성 연산을 사용합니다. 이름이
같은 사용자 정의 타입이나 일치하는 제네릭 인자, 또는 `ArrayCoercible`
마커만으로는 이 변환이 허용되지 않습니다.

이 지원은 지역에서 생성된 바이트, 정수, 부동소수점 배열에 대한 명시적
`return`과 꼬리 표현식(tail expression)에 적용됩니다. 컴파일러는 단순한
중첩 블록을 포함해 배열 생성부터 반환까지의 직접적인 값 이동을 추적할 수
있어야 합니다. 클로저는 자신에게 선언된 결과 타입을 사용합니다.

임의의 배열 매개변수, 다른 함수 호출의 결과, 분기와 루프를 거쳐 선택된
값에 대해서는 자동 변환이 성립하지 않습니다. 배열 타입 표기만으로는 이
변환이 활성화되지 않습니다. 기존 리스트를 반환하면 리스트 저장소가 그대로
유지되며, 인자, 레코드 필드, 또는 지역 변수에 리스트 타입을 선언한다고 해서
해당 다른 위치에서 동일한 반환 변환이 활성화되지는 않습니다.

### 바이트 버퍼와 FFI {#byte-buffers-and-ffi}

명시적으로 타입이 지정된 바이트 배열 리터럴은 연속된 `N`바이트를 담는
패킹된 버퍼를 생성합니다. 타입 표기가 없는 `[0; N]`은 일반 리스트 저장소를
사용합니다. 호출에서 반환된 값에 `[Byte; N]` 타입을 표기하는 것만으로는
그 값이 연속된 바이트 버퍼로 복사되지 않습니다. 원시 바이트 접근 시에는
실제 버퍼 생성 및 대상 백엔드에 대해
**[FFI 바이트 버퍼 계약](/ko/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**을
따라야 합니다.

```verum
let mut buf: [Byte; 128] = [0; 128];   // 패킹됨, ABI 연속 배치
let ptr = buf.as_ptr();                 // 헤더가 아닌 buf[0]의 주소를 가리킴
```

위와 같은 패킹된 버퍼에서 `.as_ptr()`과 `.as_mut_ptr()`은 버퍼 자체에서
호출하든 부분 슬라이스에서 호출하든 첫 번째 원소의 주소를 반환합니다.
인덱싱 산술도 성립하므로, `&buf[1..]`의 포인터는 `&buf[..]`의 포인터보다
정확히 1바이트 뒤를 가리킵니다.

## 함수 타입 {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

함수 **타입**에는 다음 요소가 포함됩니다.

- 선택적 `async` 또는 `pure` 표지,
- 매개변수 타입(의존 시그니처에서는 선택적으로 이름을 붙일 수 있음),
- 반환 타입,
- 선택적 `using [...]` 컨텍스트 절,
- 고차 랭크 타입을 위한 랭크-2 전칭 양화(rank-2 universal quantification):
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (호출자가 `R`을 선택하지 *않으며*,
  함수는 모든 `R`에 대해 동작해야 합니다).

`async fn(A) -> B`의 결과는 `B`이며, 이를 호출해도 암묵적인 퓨처(future)를
생성하지는 않습니다. 동기 호출 가능 객체는 비동기 호출 가능 매개변수를
만족할 수 있지만, 그 역방향은 동기 계약이 성립해야 합니다. 어느 표기도
순수성을 보장하지는 않습니다. `using [...]`는 추론된 계산 속성과 별도로
런타임 컨텍스트 의존성을 기술합니다. 타입이 지정된 오류 경계는 함수 선언에
속하며, `throws(E)`는 호출 가능 타입 문법이 아닙니다.

## 타입 별칭 {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

별칭은 투명(transparent)합니다. 즉, 컴파일러는 단일화(unification) 과정에서
`UserId`와 그 기저의 정제된 `Int`를 동일한 타입으로 취급합니다.

타입 별칭을 통한 정적 호출은 선택된 메서드의 매개변수 타입과 계산 속성을
유지합니다. 동기 콜백은 두 표기 중 어느 쪽을 통해서든 동일한 동기 메서드를
호출할 수 있습니다. 별칭을 통해 도달한 페이로드 생성자 역시 인자의 계산
속성을 검사합니다.

제네릭 팩토리는 콜백을 보유한 레코드를 반환할 수 있습니다. 예를 들어
`Rule<Int>.new(even)`은 이름 있는 함수 `even`을 `Rule<Int>`에 저장할 수
있습니다. 빌린 인자를 저장하는 팩토리는 해당 수명 또한 반환되는 레코드로
전달합니다.

언어 스코프에는 저수준 별칭인 `Epoch`(`Int`), `u32`(`UInt32`),
`RawPtr`(`*mut Int`)가 포함됩니다. 선언된 타입 매개변수, 지역 타입 선언,
명시적으로 마운트된 타입은 이러한 이름을 가릴(shadow) 수 있습니다. 정규화된
아카이브 선언은 짧은 이름이 일치하더라도 언어 별칭을 대체하지 않고 자신의
소유자를 유지합니다.

원시 포인터의 VBC(Verum 바이트코드) ABI 표현은 불투명합니다. 레이아웃만으로는
소유권이나 타입 지정 복사/소멸 증거(witness)가 성립하지 않습니다. 소스 필드
메타데이터는 모든 구성 요소가 선언된 표현을 가질 때만 의미론적 타입을
유지합니다. 자세한 내용은
`crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`을
참조하십시오.

:::note{title="최상위 `is` 대 연관 타입 `=`"}
최상위 타입 정의는 항상 `is`를 사용하며 `=`를 사용하지 않습니다. `=` 형식은
**`implement` 및 `protocol` 블록 내부의 연관 타입 바인딩** 전용입니다(예:
`implement Iterator for Watch { … }` 내부의 `type Item = WatchEvent<T>;`).
전체 규칙은
[문법 레퍼런스 — 타입 정의](/ko/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)를
참조하십시오.
:::

## 뉴타입 {#newtypes}

뉴타입은 단일 페이로드를 감싸는 구별된 명목 타입입니다.

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)`은 변환 없이 `Fahrenheit`에 대입할 수 없습니다.
```

뉴타입은 페이로드의 런타임 표현을 사용합니다. 값 복사와 구조적 정리는
페이로드에 선언된 소유권 규칙을 따르므로, 아핀 또는 선형 페이로드가 복사
가능해지지는 않습니다. 자세한 내용은
**[소유된 값 복사하기](/ko/docs/language/references#copying-owned-values)**를
참조하십시오.

타입 지정 소멸(typed destruction)은 현재 투명한 뉴타입에 명시적 `Drop`
구현을 두는 것을 거부하며, 페이로드만 조용히 드롭하여 선언된 소멸자를
우회하도록 허용하지 않습니다.

## 유닛 타입 {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

일반적인 이름 있는 유닛 타입은 크기와 스트라이드(stride)가 0이고 정렬(alignment)이
1바이트입니다. 제네릭 유닛 타입은 모든 타입 인자에 대해 동일한 레이아웃을
가집니다.

## 존재(불투명) 타입 {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

호출자는 구체 타입이 시그니처에 노출되지 않은 채 `Iterator<Item = Int>`를
구현하는 *어떤(some)* 타입만을 보게 됩니다.

## 동적(프로토콜) 객체 {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P`는 크기가 정해지지 않은(unsized) 런타임 다형 프로토콜 객체이므로,
이질적인(heterogeneous) 컬렉션에는 언박싱된 값 대신 박싱된 소유 핸들
(`Heap<dyn P>`)이나 대여 참조(`&dyn P`)를 저장합니다. `List<T>`는 배열 리터럴
`[a, b, c]`에서 직접 생성되므로 컬렉션 매크로가 필요하지 않습니다. `dyn`보다
정적 제네릭 바운드를 우선해야 하는 경우는
**[프로토콜](/ko/docs/language/protocols)**을 참조하십시오.

## 제네릭 {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

바운드는 `:`로 작성하고 `+`로 결합합니다. 부정 바운드(negative bound)는
`!`를 사용합니다.

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

전체 타입 매개변수 문법은 **[제네릭](/ko/docs/language/generics)**을
참조하십시오.

## 정제 타입(미리 보기) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

자세한 내용은 **[정제 타입](/ko/docs/language/refinement-types)**에서
다룹니다.

## 의존 타입(미리 보기) {#dependent-types-preview}

```verum
// 시그마 타입 — 길이 인덱싱된 벡터
type SizedVec is n: Int, data: [Int; n];

// 경로 타입 생성자 (큐비컬 HoTT): `A`에서 `a`로부터 `b`로의 경로
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

자세한 내용은 **[의존 타입](/ko/docs/language/dependent-types)**에서
다룹니다.

## where 절 {#where-clauses}

값 정제는 더 자연스럽게 읽히는 경우 `where` 절 뒤에 작성할 수도 있습니다.

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## 아핀 타입 {#affine-types}

일반적인 Verum 타입은 비제한(값 복사) 타입입니다. 배타적 자원을 모델링할 때는
타입 정의 앞에 `affine`(최대 한 번: 이동 전용, 드롭 가능) 또는 `linear`(정확히
한 번: 명시적으로 소비해야 함)를 붙이십시오.

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

자세한 내용은 **[선형성](/ko/docs/language/linearity)**과
**[메모리 모델](/ko/docs/language/memory-model)**을 참조하십시오.

## 역량 제한 타입 {#capability-restricted-types}

역량 제한 타입(`T with [...]`)은 컴파일 타임에 값에서 호출할 수 있는
메서드의 범위를 좁힙니다.

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

내장 역량 어휘에는 `Read`, `Write`, `ReadWrite`, `Admin`, `Transaction`,
`Network`, `FileSystem`, `Query`, `Execute`, `Logging`, `Metrics`,
`Config`, `Cache`, `Auth`가 포함되며, 어떤 식별자로든 사용자 정의 역량을
정의할 수 있습니다.

역량 감쇠(capability attenuation)는 **단조 축소(monotonically narrowing)**
방식으로 동작합니다. `Database with [Read, Write]`는 `Database with [Read]`의
하위 타입이므로, 더 좁은 집합이 기대되는 곳에 더 풍부한 핸들을 전달하면
자동으로 성공하는 반면 역량을 확장하는 시도는 컴파일 타임에 거부됩니다.
역량 제한 타입은 `using [...]` 절과도 직접 조합됩니다(예:
`using [Database with [Read], Logger]`).

전체 타입 수준 규칙은 **[역량 타입](/ko/docs/language/capability-types)**을,
CBGR(권한 기반 세대 참조) 참조에 실리는 8비트 런타임 역량 마스크는
**[CBGR 내부 구조 → 역량 비트](/ko/docs/architecture/cbgr-internals#capability-bits)**를
참조하십시오.
