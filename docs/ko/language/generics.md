---
sidebar_position: 7
title: 제네릭
description: "타입 매개변수, 바운드, 고계 타입(HKT), 존재 타입, 카인드 어노테이션, 컨텍스트 다형성, 우주 다형성."
locale: "ko"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/ko/docs/language/generics"
---

# 제네릭 {#generics}

Verum의 제네릭은 항목을 **타입**, **컴파일 타임 값**, **카인드(kind)**, **컨텍스트**, 그리고 (드물게) **우주 레벨(universe level)**에 대해 매개변수화합니다. 이 문서는 모든 형태를 차례대로 살펴봅니다.

## 빠른 시작 {#quick-start}

무비용 단형화(zero-cost monomorphisation)로 해석되는 레코드(`BoxPair<A, B>`)와 제약된 함수(`max_of<T: Ord>`)를 매개변수화합니다:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## 매개변수 종류 한눈에 보기 {#parameter-kinds-at-a-glance}

| 매개변수 종류 | 문법 | 해석 시점 | 런타임 비용 |
|---|---|---|---|
| **타입** | `<T: Ord>` | 컴파일 타임에 단형화(monomorphise) | 0 ns |
| **메타 / 상수 값** | `<N: meta USize>` | 컴파일 타임 상수 | 0 ns |
| **고계 타입 (HKT)** | `<F<_>: Functor>` | 컴파일 타임 타입 생성자 | 0 ns |
| **컨텍스트 다형성** | `<using C>` | 상속 / 전파되는 DI 집합 | 0–30 ns |
| **랭크-2 다형 함수** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | 함수 타입 내부에서 전칭 양화 | 호출 지점 디스패치 |
| **우주 레벨** | `<universe u>` | 컴파일 타임 계층화 (증명용) | 0 ns (소거됨) |

## 타입 매개변수 {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

관례적인 표기:

- `T`, `U`, `V` — 범용 원소 타입.
- `K`, `V` — 맵의 키 / 값.
- `A`, `B`, `C` — 커링된 합성(펑터, 트랜스듀서).
- `E` — 오류 타입.
- `F<_>`, `G<_>` — 타입 생성자(HKT).
- `I` — 반복자; `S` — 스트림.

컴파일러가 이 관례를 강제하지는 않지만, 표준 라이브러리는 이 관례를 따릅니다.

## 명시적 타입 인자 {#explicit-type-arguments}

명시적 타입 인자는 함수 이름 바로 뒤에 놓습니다. 호출 지점의 수신자(receiver), 값 인자 또는 기대 반환 타입으로부터 타입 인자를 추론할 수도 있습니다.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

첫 번째 호출에서는 `<Int>`가 피연산자의 타입을 고정합니다. 두 번째 호출에서는 `_i16` 접미사가 부정 연산을 거쳐 `Int16`을 결정합니다. 두 값은 각각 8바이트와 2바이트를 차지하므로 `widths()`는 `10`을 반환합니다. 주어진 제약만으로 매개변수가 결정되지 않을 때 명시적 타입 인자를 제공하십시오.

## 바운드 {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

의미론:

- `T: Bound1 + Bound2` — 교집합(둘 다 충족해야 함).
- `T: !Bound` — **부정(negative)** 바운드. 타입이 `Bound`를 구현하지 **않아야** 합니다.
- `T: Protocol<A, B>` — 매개변수화된 바운드.
- `T: Protocol<Item = U>` — 연관 타입 바인딩을 포함한 바운드.
- `F: fn(Float) -> Float`는 `Float` 하나를 받아 `Float`를 반환하는 호출 가능 객체(callable)를 요구합니다. 수치 미분 루틴은 이 바운드를 사용하여 인접한 두 점에서 인자를 호출할 수 있습니다. 컴파일러는 호출 지점에서 인자 개수, 매개변수 타입, 반환 타입을 검사합니다. 이름 있는 함수와 지역 값을 캡처하는 클로저 모두 동일한 시그니처를 충족할 수 있으며, 호출자는 어느 쪽이든 `f(x)`로 호출합니다.

호출 가능 바운드는 방향성을 갖습니다. 동기 함수는 비동기 호출 허용 바운드를 충족할 수 있지만, 비동기 함수는 동기 전용 요구사항을 충족할 수 없습니다. 중첩된 호출 가능 매개변수는 반공변적으로(contravariantly), 호출 가능 반환 타입은 공변적으로(covariantly) 검사되며, 나머지 구성 요소는 정확한 타입 동일성과 컨텍스트 요구사항을 유지합니다. 반면 `where F = fn(A) -> B`는 호출 가능 허용 바운드가 아니라 정확한 타입 등식입니다. 소스 검사기와 보존된 아카이브 선언 모두 이 구분을 유지합니다.

프로토콜은 자신의 타입 매개변수 중 하나에 호출 가능 바운드를 둘 수 있습니다. 예를 들어 `Family<A, R: fn(A, A) -> Bool>`는 `A`가 `Int`일 때 `R`로 `fn(Int, Int) -> Bool`을 허용합니다. 구현 블록과 동적 프로토콜 타입도 동일한 호출 가능 바운드를 검사합니다. 두 번째 매개변수가 `Bool`이거나, 반환 타입이 `Int`이거나, 비동기 호출 가능 객체인 경우 이 예시에서는 실패합니다. 제네릭 구현은 일치하는 자체 호출 가능 바운드를 제공할 수 있습니다.

### 연관 타입 바운드 {#associated-type-bounds}

프로토콜의 연관 타입을 제약합니다.

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### 조건부 구현 {#conditional-implementations}

구현 자체도 바운드에 대해 제네릭일 수 있습니다.

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>`는 `T`가 `Display`를 구현할 **때에만** `Display`를 구현합니다.

### 인스턴스화별 디스패치 {#per-instantiation-dispatch}

고유(inherent) `implement` 블록이 하나 이상의 타입 매개변수를 구체적인 타입으로 고정하면, 그 안에 정의된 메서드는 일치하는 인스턴스화에서만 접근할 수 **있습니다**. `core.sys.mmio`가 `MmioRegister<T, MODE>`(및 `VerifiedRegister<T, MODE>`) 같은 접근 태그 타입을 모델링하는 방식이 바로 이것입니다.

```verum
// `read`는 MODE = ReadOnly / ReadWrite / WriteOneToClear일 때만 존재함.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write`는 MODE = WriteOnly / ReadWrite / …일 때만 존재함.
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly에는 `read`가 있음
    status.write(0x0001);        // ✗ 타입 검사 시 E400 — ReadOnly에는 `write`가 없음
}
```

매칭에는 선택된 구현의 완전한 수신자 타입이 사용됩니다.

- 구현 매개변수는 수신자로부터 추론되며 선언된 바운드를 충족해야 합니다. 동일 매개변수가 여러 번 나타나면 서로 일치해야 합니다.
- 구체 인자와 중첩 인자는 선언 정체성, 참조 권한, 호출 가능 바운드를 유지합니다. 별칭은 선언된 대상으로 해석됩니다.
- 값 인자는 스칼라 종류(sort)와 선언된 정의역(domain)을 유지합니다. 정제 술어는 양방향으로 동일한 허용 값을 기술해야 합니다.
- 일반 호출 지점 추론 변수는 추론될 수 있습니다. 호출자의 전칭 양화된 매개변수는 자신의 정체성을 유지하며 후보 구현에 의해 특수화될 수 없습니다.

메서드 매개변수는 구현의 수신자 매개변수와 독립적으로 해당 메서드 호출에서 추론됩니다.

## Where 절 {#where-clauses}

바운드가 복잡해지면 `where`로 옮깁니다.

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // 연관 타입 바운드
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

하나의 함수에는 네 가지 절 형태가 중첩될 수 있습니다. 두 가지는 `where` 아래에(바운드 / 메타), 두 가지는 계약 절(단독 키워드, 그리고 후행 조건을 위한 `where ensures`)입니다.

- `where T: Bound` — 제네릭 제약(`where` 키워드 뒤).
- `where meta <expr>` — 제네릭에 대한 컴파일 타임 술어.
- `requires <expr>` — 선행 조건 절. `where` 없이 별도 시그니처 줄에 단독으로 작성하며, 여러 술어는 쉼표로 구분하거나(`requires a, b`) `requires` 키워드를 반복해 작성할 수 있습니다.
- `ensures <expr>` — 후행 조건 절. 단독 키워드(`ensures p, q` 또는 `ensures` 절 반복)로 작성하거나 `where ensures <expr>`(쉼표로 구분된 `ensures` 항목)로 작성합니다.

`where requires`는 파싱되지 **않으므로** — 선행 조건은 항상 단독 `requires` 키워드로 작성하십시오.

전체 문법은 [language/functions](/ko/docs/language/functions#contracts)와 [검증 → 계약](/ko/docs/verification/contracts)을 참고하십시오.

## 메타 매개변수 {#meta-parameters}

**메타 매개변수(meta parameter)**는 타입 정체성에 참여하는 컴파일 타임 값입니다. 운반체(carrier)가 `Int`인 값 매개변수를 선언하려면 `N: meta Int`와 같이 작성합니다. 타입 매개변수와 값 매개변수는 각자 선언된 위치를 차지하며, 값이 타입 인자를 대신하거나 타입이 값 인자를 대신할 수 없습니다.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

각 호출은 함수 자신의 매개변수를 인스턴스화합니다. `inferred_call`에서는 `Cell<7>`이 `N`을 결정하고, `forward`에서는 결과가 호출자의 `M`을 유지합니다. `Cell<1>`과 `Cell<2>`는 서로 다른 타입입니다. 독립적으로 선언된 두 매개변수는 둘 다 운반체가 `Int`라거나 이름이 같다는 이유만으로 같아지지 않습니다.

고정 길이 배열은 길이에 값 매개변수를 담을 수 있습니다. 매개변수가 `bytes: &mut [Byte; N]`일 때, 12바이트 배열을 가진 호출자는 `<12>`를 명시적으로 전달하거나 인자로부터 `N`이 결정되도록 둘 수 있습니다. 그 배열에 대해 `<16>`을 제공하면 길이 불일치 오류가 발생합니다.

### 값 정의역 {#value-domains}

정제(refinement)는 어떤 값을 제공할 수 있는지 제한합니다.

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

정체성과 정의역은 별개의 의무입니다.

- 상수는 선언된 정제를 충족해야 합니다. `Extent<-1>`은 거부됩니다.
- 기호 인자의 선언된 정의역은 요구되는 정의역을 함의해야 합니다. 여기서 `M > 0`과 `M >= 7`은 각각 `M >= 0`을 성립시킵니다. 제약 없는 `M: meta Int`는 `Extent<M>`의 인자로 사용할 수 없습니다.
- 명시적 함수 인자와 추론된 함수 인자는 동일한 정의역을 충족해야 합니다. 추론은 정제를 면제해 주지 않습니다. 타입 별칭도 이러한 의무를 보존합니다.

인라인 메타 정의역은 자신의 매개변수 이름을 명시적으로 지칭할 수 있습니다. `N: meta USize {N > 0}`에서 `N`, `it`, `self`는 모두 같은 값을 가리킵니다. 이 바인딩은 임포트, 함수 호출, 구현 스코프를 가로질러 선언에 계속 부착되어 있으며, 호출자는 다른 매개변수 이름을 사용할 수 있습니다. 타입 별칭에서 상속된 정제는 별칭 자체의 바인딩을 유지합니다. 명시적 정제 바인더는 선언된 이름만 바인딩합니다.

기호 정의역 검사는 기본 정수 매개변수와 해당 운반체 범위 내에서 정확히 표현되는 정수 리터럴 사이의 비교식들의 불리언 조합을 지원합니다. 알 수 없는 술어와 지원되지 않는 표현식은 거부되며, 술어 텍스트가 동일하다고 해서 그 자체가 증명이 되지는 않습니다.

### const 제네릭 {#const-generics}

레거시 표기인 `const N: Int` 역시 값 매개변수를 선언합니다. 새 코드에서는 `N: meta Int`를 권장하며, `const`는 기존 선언을 위해 유지됩니다.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### 제네릭 위치의 상수 표현식 {#const-expressions-in-generic-positions}

`2 + 3` 같은 닫힌 산술 식은 값 인자를 검사하기 전에 평가됩니다. 기존 매개변수를 그대로 전달하면 그 매개변수의 정체성이 보존됩니다. 일반 기호 인덱스 산술은 표현되지 않습니다. 즉, 결과가 요구 정의역을 충족하더라도 `Extent<N + 1>`과 `Extent<N - 1>`은 거부됩니다. 이들을 암묵적으로 `Extent<N>`처럼 취급할 수는 없습니다.

연관 타입 패밀리 역시 선언 소유의 운반체 정체성과 정의역 검사를 갖춘 값 매개변수(`meta Int`, `meta Bool`, 정제된 값 정의역, 그리고 타입/값 혼합 텔레스코프(telescope))를 지원합니다. 자세한 내용은 **[프로토콜 → 제네릭 연관 타입(GAT)](/ko/docs/language/protocols#generic-associated-types-gats)**를 참고하십시오.

### 런타임과 라이브러리 경계 {#runtime-and-library-boundaries}

VBC(Verum 바이트코드)는 함수 시그니처, 호출, 바이트코드 직렬화 전반에 걸쳐 선언 소유의 값 매개변수를 보존합니다. 명시적 인자, 명목(nominal) 인자에서의 추론, 그리고 다른 제네릭 함수로부터의 전달은 모두 동일한 증거(witness) 슬롯을 사용합니다. 메서드의 지역 매개변수는 이름이 같더라도 수신자의 매개변수와 분리되어 유지됩니다.

VBC는 정수 값 인자를 부호 있는 64비트 슬롯에 저장합니다. 정수 타입 자체는 선언이 제공합니다. 따라서 추론된 `USize` 차원은 메서드가 이를 전달할 때도 부호 없는 범위를 유지합니다. 값은 선언된 타입과 슬롯 양쪽 모두에 맞아야 합니다. 예를 들어 `UInt8`은 255를 담을 수 있지만, 9,223,372,036,854,775,807을 초과하는 `UInt64` 값은 슬롯 범위를 넘어섭니다.

현재 소스 검사기는 `N: meta UInt8`에 대한 자유 호출에서 `7_u8` 같은 명시적 인자를 거부합니다. 명목 수신자로부터의 추론은 양의 `USize` 행렬 차원에 대해 동작합니다.

라이브러리 메타데이터는 선언의 값 매개변수와 정의역을 반드시 유지해야 합니다. 소거된(erased) 런타임 타입만으로는 그러한 보장을 확립할 수 없습니다. 추론된 매개변수 이름이나 제약 없는 대체 타입에 의존하지 말고, 메타데이터에 소스 선언이 누락된 라이브러리는 다시 빌드하십시오.

## 고계 타입(HKT) {#higher-kinded-types-hkt}

타입을 인자로 받는 타입 생성자 역시 일급 시민입니다.

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>`는 카인드가 `Type -> Type`인 타입 생성자입니다. `F<A>`는 이를 적용한 것입니다.

### 명시적 카인드 어노테이션 {#explicit-kind-annotations}

서로 동등한 두 가지 문법이 있습니다.

```verum
// 플레이스홀더 형태:
type Functor<F<_>> is protocol { ... };

// 카인드 어노테이션 형태:
type Functor<F: Type -> Type> is protocol { ... };
```

더 높은 차수의 카인드:

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## 존재 타입 {#existential-types}

구체 타입을 프로토콜 바운드 뒤에 숨깁니다.

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

호출자는 "`Int`의 *어떤* 반복자"만 보게 되므로, 순회할 수는 있지만 구체 타입이 무엇인지는 알지 못합니다. 관련이 있지만 서로 구분되는 세 가지 개념이 있습니다.

- `some I: P` (반환 위치) — 존재 타입(existential type) 자체입니다. 이 함수는 바운드 `P` 뒤에 하나의 구체 타입을 숨기며, 그 타입은 함수가 선택하고 호출자에게는 불투명(opaque)합니다.
- 일반 제네릭 바운드 `<T: P>` (매개변수 위치) — 호출자가 구체 타입을 선택하며, 함수는 타입별로 단형성화(monomorphise)됩니다. 이는 [정적 디스패치 vs 동적 디스패치](/ko/docs/language/protocols#static-vs-dynamic-dispatch)와 동일합니다. 명시적 `<T: P>` 매개변수가 관용적인 스타일이지만, 문법은 `implement P`(또는 문맥적 별칭 `impl P`)로 표기되는 정적 프로토콜 타입도 허용합니다.
- `dyn T` — vtable을 통한 런타임 다형성입니다. 효율은 낮지만 이질적인(heterogeneous) 컬렉션을 다룰 수 있습니다.

존재 타입 별칭:

```verum
type Plugin is some P: PluginInterface;
```

[language/types](/ko/docs/language/types#existential-opaque-types)를 참고하십시오.

## 타입 수준 함수 {#type-level-functions}

컴파일 타임에 타입으로부터 타입을 계산합니다.

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

우변은 매개변수를 사용하는 타입 표현식이며, 실행할 함수 본문은 없습니다. 컴파일러가 인스턴스화 시점에 치환을 수행합니다.

## 컨텍스트 매개변수 {#context-parameters}

함수는 자신이 사용하는 *컨텍스트*가 무엇인지에 대해서도 추상화할 수 있습니다.

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// 호출자가 구체화:
forward<Kafka>(msg);
forward<Redis>(msg);
```

컨텍스트 다형성을 사용하면 콜백에서 호출자로 컨텍스트를 **전파**하는 고차 조합기(combinator)를 작성할 수 있습니다.

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // 호출자도 C를 제공해야 함
{
    items.iter().map(f).collect()
}
```

## 2차 다형성(Rank-2 polymorphism) {#rank-2-polymorphism}

타입이 `fn<R>(...)`인 필드는 모든 `R`에 대해 동작하는 함수를 보관합니다. 각 호출은 자신만의 누적기(accumulator) 타입을 제공합니다. 이 필드는 해당 호출들 사이에서 동일하게 캡처된 값을 계속 유지할 수 있습니다.

동기 2차 함수는 동일한 인자 타입, 결과, 컨텍스트 요구사항을 갖는 `async fn<R>`을 받는 매개변수에 값으로 전달할 수 있습니다. `fn<R>`로 선언된 매개변수는 동기 함수를 요구합니다.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

두 호출 모두 정수 원소를 소비합니다. 첫 번째 리듀서는 이를 정수 누적기에 더합니다. 두 번째 리듀서는 원소가 7과 같을 때 불리언 값을 갱신합니다. 정수 누적기에 특수화된 함수를 `step`에 대입하려고 하면, 이 필드가 다른 누적기 타입도 허용해야 하므로 실패합니다.

이름 `R`은 필드의 함수 타입 내부에서 스코프에 들어옵니다. 필드를 생성할 때 클로저 매개변수 `sink`는 그 선언으로부터 자신의 타입을 얻습니다.

`verum-source-pi-id/1`로 검사되는 의존 정리(dependent theorem) 시그니처에서는, 2차 함수 타입이 더미 런타임 매개변수 없이 빈 값 매개변수 목록을 가지고 순수하게 메타 매개변수에 대해서만 양화할 수도 있습니다(예: `fn<i: meta X>() -> E(w(r(i)), w(i))`). 명시적 항 적용(`law(j)`)은 바인딩된 메타 매개변수를 인스턴스화하며, 네이티브 증명 리플레이에서 `forall i: X. ...`와 동일한 의존 곱으로 정교화(elaborate)됩니다. [지식 시스템 검증 프로파일](/ko/docs/verification/knowledge-systems#exact-verum-source-profile)을 참고하십시오.

## 수명 / 영역 매개변수 {#lifetime-region-parameters}

문법은 타입 매개변수가 올 수 있는 곳이면 어디든 수명(lifetime)을 허용하므로 다음 코드는 파싱됩니다.

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**하지만 이는 아무것도 제약하지 않습니다.** 수명 어노테이션은 파싱된 뒤 버려집니다. `&'static Text`와 `&Text`는 완전히 똑같이 검사되며, 어노테이션들이 서로 어긋나는 시그니처도 서로 일치하는 시그니처와 똑같이 허용됩니다. Verum의 참조 안전성은 어노테이션이 아니라 코드를 직접 읽는 CBGR(권한 기반 세대 참조)과 이스케이프 분석에서 나옵니다.

굳이 작성하더라도 문서화 용도로만 사용하시고, 컴파일러가 강제해 줄 약속으로 간주하지 마십시오. 보장이 실제로 존재하는 곳은 영역 *추론*입니다. [참조](/ko/docs/language/references)를 참고하십시오.

## 우주 다형성 {#universe-polymorphism}

우주(universe)는 타입과 그 타입을 담고 있는 우주를 구분합니다. 명시적 레벨 매개변수를 사용하려면 프로젝트의 타입 시스템 설정이 필요합니다.

```toml
[types]
universe_polymorphism = true
```

자유 함수는 타입 수준 값의 우주를 보존할 수 있습니다.

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

다른 표기법도 동일한 종류의 레벨 매개변수를 선언합니다.

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

각 호출은 `u`를 독립적으로 인스턴스화하며, 함수 본문을 검사할 때는 이를 고정된(rigid) 것으로 유지합니다. 레벨 매개변수는 일반 타입 매개변수도 아니고 런타임 값도 아닙니다. `A: Type(u)` 같은 우주 형성 바운드나 우주를 포함하는 고차 랭크 시그니처는 허용되지 않습니다. 일반 값 다형성에는 `fn identity<A>(value: A) -> A { value }`를 사용하십시오.

계층 구조, 임포트된 시그니처, 검사된 레벨 추론과 그 한계에 대해서는 [우주](/ko/docs/language/universes)를 참고하십시오.

## 제네릭 매개변수의 기본값 {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

호출자가 타입 인자를 생략하면 기본값이 사용됩니다(`core.collections.Map<K, V>` 자체는 두 개의 타입 매개변수를 받으며 `DefaultHasher`를 사용한다는 점에 유의하십시오).

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H는 기본값으로 DefaultHasher

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H는 명시적으로 CustomHasher
```

뒤쪽의 기본값은 앞선 타입 인자를 사용할 수 있습니다. 예를 들어 `Packet<A, B = Boxed<A>, C = B>`에서 `Packet<Int>`를 쓰면 `B`와 `C` 모두 `Boxed<Int>` 타입이 됩니다. `Packet<Int, Bool>`을 쓰면 `C`는 `Bool` 타입이 됩니다.

`V = S.Item` 같은 기본값은 `S`에 선언된 프로토콜 바운드를 통해 `Item`을 선택합니다. 이는 구체 타입이 `Item`이라는 연관 타입을 가진 다른 프로토콜을 함께 구현할 때도 성립합니다.

## 일관성과 고아 규칙 {#coherence-and-orphan-rules}

`implement P for T`는 다음 *둘 중 하나*를 만족할 때만 일관성(coherent)을 가집니다.

- `T`가 현재 cog에 정의되어 있거나, *또는*
- `P`가 현재 cog에 정의되어 있는 경우입니다.

이것이 **고아 규칙(orphan rule)**입니다. 서로 다른 두 cog가 동일한 외부 타입에 대해 같은 프로토콜을 서로 호환되지 않는 방식으로 구현하는 것을 막아 줍니다.

현재 위반 사항은 거부되는 대신 `[coherence]` 경고로 보고되므로 코드는 컴파일되고 실행됩니다. 진단 내용과 대안 작성법은 [프로토콜 → 일관성](/ko/docs/language/protocols#coherence-orphan-rule)을 참고하십시오.

특수화(specialisation) 계층 구조를 사용하면 *더 구체적인* `implement` 블록이 *덜 구체적인* 블록을 재정의할 수 있습니다.

```verum
implement<T: Display> MyProto for T { ... }          // 제네릭 implement 블록
@specialize
implement MyProto for Text { ... }                    // T = Text일 때 우선함
```

[language/protocols](/ko/docs/language/protocols#specialisation)를 참고하십시오.

## 제네릭 단일화 함정 {#generic-unification-gotchas}

### `T = U` 대신 `T: U` {#t-u-instead-of-t-u}

`T: U`는 바운드(*T가 U를 구현함*)이고, `T = U`는 등식 제약(*T가 U와 같은 타입임*)입니다. 비슷해 보이지만 전혀 다른 역할을 합니다.

```verum
where T: Into<U>     // T를 U로 변환할 수 있음
where T = U          // T가 문자 그대로 U임 (매우 제한적)
```

### 변성(Variance) {#variance}

Verum은 타입 매개변수에 대한 변성 어노테이션을 노출하지 않습니다. 몇몇 표준 라이브러리 타입(`&T`는 `T`에 대해 공변, `fn(T) -> U`는 `T`에 대해 반공변 + `U`에 대해 공변)을 제외하면, `Container<T>`와 `Container<U>` 사이의 서브타이핑은 `T = U`를 요구합니다. 이는 타입 시스템을 단순하게 유지해 주는 대신, 다른 곳에서는 자동으로 얻어질 몇몇 변환을 명시적으로 처리해야 함을 뜻합니다.

### 타입 추론 깊이 {#type-inference-depth}

깊게 중첩된 제네릭은 추론을 멈추게 할 수 있습니다. 솔버가 오류를 보고하면 중간 타입을 명시하십시오.

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## 참고 {#see-also}

- **[타입](/ko/docs/language/types)** — 타입 문법.
- **[프로토콜](/ko/docs/language/protocols)** — 연관 타입, GAT.
- **[의존 타입](/ko/docs/language/dependent-types)** — Σ / Π / path.
- **[권한 타입](/ko/docs/language/capability-types)** — `T with [...]`.
- **[정제 타입](/ko/docs/language/refinement-types)** — 매개변수의 정제.
