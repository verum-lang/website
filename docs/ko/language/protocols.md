---
sidebar_position: 6
title: 프로토콜
description: "Verum 문서: 프로토콜."
locale: "ko"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/ko/docs/language/protocols"
---

# 프로토콜 {#protocols}

**프로토콜**(protocol)은 Verum의 인터페이스 메커니즘으로, 타입이 구현할 수 있는 메서드 및 연관 타입 시그니처의 집합입니다.
프로토콜은 개발자가 요청하는 정적 다형성과 컴파일러가 구성하는 디스패치 사이의 다리 역할을 합니다.

## 디스패치 형태 한눈에 보기 {#dispatch-forms-at-a-glance}

| 형태 | 문법 | 디스패치 | 적합한 용도 |
|---|---|---|---|
| **정적 제네릭 바운드** | `fn f<T: Display>(x: &T)` | 단형화 (0 ns) | 핫 패스, 컬렉션, 제로 오버헤드 추상화 |
| **존재 반환 타입** | `fn items() -> some I: Iterator<Item = Int>` | 프로토콜 뒤에 숨겨진 정적 구체 타입 | 복잡한 반복자/퓨처 어댑터를 깔끔하게 반환 |
| **동적 프로토콜 객체** | `&dyn Widget`, `Heap<dyn Shape>` | vtable 간접 참조 | 이질적 컬렉션, 플러그인, 런타임 확장성 |
| **컨텍스트 프로토콜** | `context type Logger is protocol { ... }` | 태스크 로컬 DI (`using [Logger]` / `provide`) | 호출 트리 전반에서 교체 가능한 서비스(DB, Clock, Logger, HTTP) |

## 프로토콜 정의하기 {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }`가 프로토콜을 선언합니다.
- 메서드 시그니처는 본문 없이 `fn name(...) -> ReturnType` 형식을 사용합니다.
- **연관 타입**(associated types, `type Item;`)을 통해 구현체가 타입 수준 매개변수를 제공할 수 있습니다.
- `Self`는 구현하는 타입을 가리키며, `Self.Item`은 그 연관 타입을 가리킵니다.

:::warning{title="protocol P { ... } 단독 구문은 문법에 맞지 않습니다"}

문법상 `protocol`에는 오직 타입 정의를 통해서만 도달할 수 있으므로,
`type P is protocol { ... };`가 정식 구문입니다. 다음과 같이 작성하면

```verum
public protocol P {           // not the grammar
    fn f(&self) -> Int;
}
```

파서에는 여전히 허용되고 같은 파일 내에서는 타입 검사를 통과할 수 있지만,
단독 `protocol` 선언은 모듈 임포트 경계를 넘어 안정적으로 내보내지지 않습니다.

항상 `type P is protocol { ... };` 형식을 사용하십시오.

:::

## 구현하기 {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

구체적인 수신자(receiver)에 적용 가능한 고유 메서드(inherent method)가 있으면,
프로토콜이 같은 이름의 멤버를 정의하고 있더라도 `g.reading()`과 같은 호출은 그 고유 메서드를 선택합니다.
두 구현의 순서는 선택에 영향을 주지 않습니다. `T: Sample` 제약을 가진 제네릭 함수에서는
검사기가 `Sample`에 선언된 시그니처를 사용하여 `T`에 대한 호출을 검사합니다.

구체 구현은 매개변수와 반환값에 선언된 합 타입(sum type)을 보존합니다.
인스턴스 메서드와 연관 메서드는 같은 합 타입의 값을 주고받을 수 있습니다.
별개의 두 선언은 동일한 페이로드 타입을 가진 동일한 배리언트들을 나열하더라도 서로 다른 타입으로 남습니다.

여러 프로토콜이 구체 수신자에 대해 동일한 메서드를 상속할 수 있습니다.
이들이 하나의 선언을 가리키고 수신자가 하나의 구현을 가지면, 그 구현이 반환된 참조가 가리키는 대상을 결정합니다.
예를 들어 `ListIter<Int>.next()`는 원래 리스트 내부로의 참조를 돌려줄 수 있으며,
그 원소가 사용되는 동안 리스트는 살아 있어야 합니다.

자동 정리(automatic cleanup)는 정식 `core.base.protocols.Drop` 선언의 구현을 사용합니다.
경로 한정 임포트나 이름 변경 임포트도 그 정체성을 보존합니다. `Drop`이라는 이름의 무관한 프로토콜이나
`drop`이라는 이름의 고유 메서드는 자동 정리를 등록하지 않습니다.

## 프로토콜 상속 {#protocol-inheritance}

프로토콜은 다른 프로토콜을 확장(상속)할 수 있습니다.

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Marker: types are trivially copyable. No new methods.
};
```

## 기본 메서드 {#default-methods}

`PartialEq`는 비교 메서드를 선언하고, `Eq`는 반사성(reflexivity) 계약을 추가합니다.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Default methods — overridable in implementations.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

본문이 있는 메서드는 구현체에서 재정의(override)할 수 있는 기본 구현을 제공합니다.
본문이 없는 메서드는 필수 구현 항목입니다. `PartialEq`에서는 `eq`를, `Ord`에서는 `cmp`를 구현해야 합니다.
`Eq` 구현은 반드시 `PartialEq`도 만족해야 하며, `Ord` 구현은 `Eq`를 만족해야 합니다.
각 상위 프로토콜 의무는 선언된 타입 인자 및 연관 바인딩과 함께 검사됩니다.

기본 메서드 내부에서 `Self.number()`는 구현하는 타입이 제공하는 수신자 없는 `number` 메서드를 호출합니다.
프로토콜은 해당 메서드를 직접 선언하거나 상위 프로토콜로부터 상속받을 수 있습니다.
이 호출은 상위 프로토콜에 적용된 타입 인자와 필요한 `using` 컨텍스트를 검사합니다.
두 상위 프로토콜이 같은 이름의 독립적인 메서드를 선언하면 호출이 모호해집니다.

예를 들어 정수 키는 비교 메서드를 제공한 뒤 반사적 동등성을 선언할 수 있습니다.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne`는 기본 비교 본문을 사용합니다. `eq`를 마커 구현 블록 안에 넣으면
`PartialEq` 구현이 누락되었다는 진단 오류가 발생합니다.

## 특수화 {#specialisation}

제네릭 구현에는 더 구체적인 재정의(override)를 둘 수 있습니다.

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // generic
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // memcpy fast path
        /* ... */
    }
}
```

컴파일러는 매 컴파일마다 `Verum.toml`의 `[protocols].coherence` 설정(기본값 `strict`,
그 외 `lenient` 및 `unchecked` 지원)에 따라 일관성(coherence) 단계를 실행하며 다음 세 규칙을 검사합니다.

- **중복(Overlap)** — `@specialize` 없이는 두 구현이 동일한 `(protocol, type)` 쌍에 적용될 수 없습니다.
  기본 `strict` 모드에서는 중복 구현이 `error<E405>`로 거부됩니다(`lenient`에서는 경고로 낮춰짐).
- **명시적 선택(Opt-in)** — 중복되는 특수화에는 반드시 `@specialize`가 붙어야 합니다.
- **고아 규칙(Orphan rule)** — 구현은 해당 프로토콜이나 타입 중 하나가 정의된 곳에 위치해야 합니다
  (현재는 `[coherence]` 경고로 보고되며, [일관성(고아 규칙)](#coherence-orphan-rule)을 참고하십시오).

이 단계가 검사하지 **않는** 것은 계약 동치성(contract equivalence)입니다.
특수화된 본문이 제네릭 본문과 동일한 계약을 만족하는지는 아무것도 검증하지 않습니다.
제네릭 구현과 다르게 동작하는 `@specialize` 재정의도 허용되므로, 두 구현이 서로 대체 가능하도록 유지하는 것은 개발자의 책임입니다.

## 연관 타입 투영 — `Self.Item` {#associated-type-projections-self-item}

연관 타입은 이를 선언한 프로토콜에 속합니다. 아래 예시에서는 `Samples`가 `Item`을 선언하고,
하위 프로토콜 `Readable`이 그 동일한 타입을 `read`의 반환 타입으로 사용합니다.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

메서드의 `where` 절은 자신을 선언한 프로토콜의 연관 타입을 사용합니다.
하나의 구체 타입에 대해 `Supplier`와 `Sibling`이 모두 `Item`을 정의한다면,
`where Self.Item: Enabled`를 가진 `Supplier` 메서드는 `Supplier`가 선택한 타입을 검사합니다.
프로토콜을 임포트된 모듈에서 가져온 경우에도 동일한 규칙이 적용됩니다.

구현이 `S: Source`와 `P: fn(&S.Item) -> Bool`을 선언하면 `Source` 제약이 `P`의 인자 타입을 결정합니다.
`Source.Item = Int`이고 `Alternate.Item = Bool`인 타입에 대해 술어는 `&Int`를 받습니다.
연관 타입 등식은 컴파일러가 술어를 검사하기 전에 `S`의 구체 타입을 공급할 수 있습니다.

메서드는 연관 타입 등식에 의해 형태가 고정된 항목을 구조 분해(destructure)할 수 있습니다.
`where Self.Piece = (Int, Int)`가 있으면 `Self.Piece`를 읽는 메서드는 `let (left, right) = self.read();`로 분해할 수 있고,
`where Self.Piece = Choice<Int>`가 있으면 `Choice.Value(value)`와 `Choice.Empty`로 매칭할 수 있습니다.
필드 가시성은 선언된 합 타입을 따릅니다.

기본 메서드는 자신의 항목을 제약을 가진 제네릭 함수에 전달할 수 있습니다.
`fn identity<T: Mark>(value: T) -> T`로 선언된 함수에 대해 `identity(value)`와 `identity<Self.Item>(value)` 모두
메서드의 `Self.Item: Mark` 제약을 사용합니다.

프로토콜 메서드는 제약이 있는 레코드의 인자로 연관 타입을 사용할 수 있습니다.
예를 들어 데이터베이스의 `Pool`은 `type Conn: Connection`을 선언합니다.
`PoolHandle<C>`가 `C: Connection`을 요구하므로, 이 제약을 통해 `acquire` 메서드가 `Result` 내부에 `PoolHandle<Self.Conn>`을 반환할 수 있습니다.
[데이터베이스 풀 프로토콜](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

`Sample<T>`의 경우 `T: Sensor`일 때마다 `Samples` 구현이 `Item = T`로 설정합니다.
`Readable` 구현에도 동일한 제약이 있어야 `read` 메서드가 요구되는 타입을 반환함을 확립할 수 있습니다.
그 제약을 제거하면 상위 프로토콜 구현이 증명되지 않은 상태로 남습니다.

구현은 자신의 프로토콜 인자와 연관 타입을 치환한 뒤에도 상속된 시그니처를 포함한 모든 해당 메서드 시그니처를 보존해야 합니다.
`Item = Bool`을 선택해 놓고 `Self.Item`을 반환해야 하는 메서드를 `Int` 반환 메서드로 충족할 수는 없습니다.
수신자 소유권과 비동기(async) 모드 역시 일치해야 합니다. 메서드 지역 제네릭 이름은 달라질 수 있지만,
구현이 프로토콜 호출자가 제공해야 하는 것보다 더 강한 제약을 요구할 수는 없습니다.
이는 타입 적합성을 검사하는 것이며, 동작 법칙(behavioral laws)에는 별도의 증명이 필요합니다.

정수 정제(integer refinements)의 경우 메서드 적합성은 동일한 기저 타입과 양방향으로 검사된 함의를 요구합니다.
별도의 선언에서 `Int{>=0}`을 반복하는 것은 도메인을 보존하지만, `Int{>0}`으로 바꾸는 것은 보존하지 않습니다.
지원되는 증명 단편 바깥의 술어는 동일하게 선언된 별칭처럼 확립된 공통 정체성이 필요하며, 텍스트만 일치하는 것으로는 충분하지 않습니다.
지원되는 술어와 거부 사례는 [자동 함의 검사](/ko/docs/language/refinement-types#automatic-implication-checks)를 참고하십시오.

연관 타입에 붙은 제약은 제네릭 호출자에게 해당 메서드를 제공합니다.
`Source`가 `type Failure: Render;`와 `issue(&self) -> Self.Failure`를 선언하고 `Render`가 `status`를 선언했다면,
`S: Source`로 제약된 호출자는 `sample.issue().status()`를 호출할 수 있습니다.
선택되는 구현은 실제 실패 타입에 속합니다. 상속된 `Source<Int>` 제약은 `Render<Int>`의 `Int` 인자도 보존합니다.
두 제약이 같은 이름의 메서드를 선언하면 비한정 호출은 모호해집니다.

### 투영 하에서의 메서드 지역 제네릭 {#method-local-generics-under-projection}

프로토콜 메서드는 고유한 제네릭을 도입할 수 있으며, 이는 같은 시그니처 안에서 프로토콜의 연관 타입과 합성됩니다.

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item`은 반복자 구현에서 오며, 각 호출이 `U`를 선택합니다. 시그니처 검사는 두 스코프를 모두 보존합니다.
다만 표준 라이브러리의 `Rev.fold`에서 수신자가 프로토콜 제약을 통해 알려지고 선택된 메서드가 고유한 타입 매개변수를 갖는
`self.iter.rfold(init, f)` 같은 호출은 VBC(Verum 바이트코드) 로어링이 여전히 거부합니다.

### 기본 메서드 본문 {#default-method-bodies}

기본 메서드 본문은 이후 구현체의 정제가 아니라 자신이 선언한 투영 표면에 대해 검사됩니다.
`Maybe<Self.Item>`을 반환하는 기본 본문은 프로토콜 선언 시점에 한 번 타입 검사된 뒤 각 구현마다 재인스턴스화되므로,
본문이 특정 구현체의 `Item` 선택에 의존할 수 없습니다.

## 제네릭 연관 타입(GAT) {#generic-associated-types-gats}

연관 타입은 타입 매개변수나 값 매개변수를 받을 수 있습니다. GAT는 기본적으로 활성화되어 있으며
(`Verum.toml`에서 `[protocols].generic_associated_types = true`, `associated_types = true` 필요),
이 플래그를 비활성화한 프로젝트에서는 제네릭 연관 타입 선언이 거부됩니다.
다음 프로토콜은 각 입력 타입을 출력 타입으로 매핑합니다.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

구현체는 프로토콜이 선언한 것과 **동일한 개수**의 매개변수로 연관 타입을 바인딩해야 합니다.
선언된 `type Out<T>`에 대해 `type Out = Int`로 바인딩하면 바인딩 위치에서 적합성 오류(`E405`)가 보고됩니다.

연관 타입 기본값에는 정제를 포함할 수 있습니다. `type Size = Int{it > 0};`는 기본 타입에 술어를 부여합니다.
`:` 뒤에 오는 제약은 프로토콜 이름을 가리키며, 스칼라 정제는 프로토콜 제약이 아닙니다.
연관 선언은 `where` 절을 기본값 앞이나 뒤 중 한 곳에 둘 수 있지만, 양쪽 모두에 둘 수는 없습니다.

### 연관 패밀리에 대한 제약 {#bounds-on-associated-families}

일반 타입으로 매개변수화된 패밀리에 대해, 소스 검사기는 허용된 모든 인자에 대해 프로토콜 제약과 연관 타입 등식을 검사합니다.
`type Rows<R>: Stream<Item = R>;`와 같은 선언은 선택된 패밀리가 `Stream`을 구현하고 그 `Item`이 정확히 `R`임을 약속합니다.
구현체는 임의의 `R`에 대해 `Text`의 스트림으로 이 약속을 만족할 수 없으며, 선언되지 않은 `R: Row` 가정을 필요로 하는
조건부 구현으로도 만족할 수 없습니다. 해당 요구가 API의 일부라면 프로토콜 패밀리에 직접 선언하십시오.
패밀리에 결과 제약이 없더라도 구현체가 그 요구를 강화할 수는 없습니다.

소유자 매개변수, 패밀리 매개변수, 메서드 매개변수는 서로 별도의 스코프를 가집니다.
상속된 제약과 연관 타입 기본값은 각각을 선언한 스코프를 기준으로 검사됩니다.
가능한 특수화 구현은 패밀리가 약속한 연관 타입 등식을 보존해야 합니다.
근거가 누락되거나 충돌하거나 지원되지 않으면 적합성 진단 오류가 발생합니다.

**구현 경계:** 일반 타입 매개변수를 갖는 패밀리는 소스 검사와 VBC(Verum 바이트코드) 아카이브 전반에 걸쳐
별도의 수신자 스코프와 지역 매개변수 스코프를 유지합니다. 적용(application)은 결과의 고정 타입을 치환하지 않으면서
이름이 변경되었거나 가려진(shadowed) 매개변수를 포함한 구현체 자체의 지역 매개변수를 치환합니다.
순서가 바뀐 수신자 매개변수도 자신의 정체성을 유지합니다. 각 적용은 인자 개수와 선언된 도메인을 검사하며,
호출 가능(callable) 계약을 포함한 구현 조건도 함께 성립해야 합니다.
상속된 패밀리는 자신을 선언한 프로토콜의 실제 인자를 유지합니다.

아카이브 메타데이터는 구현 헤더와 패밀리의 지역 매개변수 및 결과 표현식을 보존합니다.
게시(publication)와 임포트는 이 시그니처를 선언 모듈 안에서 정교화하고 프로토콜 및 수신자 소유권,
선언된 도메인, 결과 제약을 검사합니다. 누락되거나 일관되지 않은 선언 근거는 거부됩니다.
이러한 검사는 시그니처와 타입 적용을 검증하며, 런타임 구현 대응에는 별도의 검증이 필요합니다.

`type Cell<N: meta Int{>= 0}>;`와 같은 값 매개변수는 특정 음이 아닌 정수로 결과를 인덱싱합니다.
구현체가 `Cell<M>`을 `Indexed<M>`으로 정의하면 `Owner.Cell<3>`은 `Indexed<3>` 타입을 갖습니다.
`Indexed<4>`를 요청하는 호출자는 타입 불일치 오류를 받습니다. 동일한 규칙이 기호 인덱스와
`meta Bool`로 선언된 불리언 매개변수에도 적용됩니다. 구현체는 프로토콜이 선언한 도메인 안의 모든 값을 받아들여야 합니다.
컴파일러는 라이브러리를 게시할 때와 아카이브에서 적용을 해석할 때 이러한 규칙을 검사합니다.

고차(higher-kinded) 패밀리 매개변수와 수명(lifetime) 패밀리 매개변수는 여전히 지원되지 않습니다.
명시적으로 프로토콜 한정된 패밀리 적용과 검사된 증명이 없는 연관 결과 정제는 거부됩니다.
프로토콜 선언 자체 내부에서 `Self`를 통해 상속된 패밀리를 참조하는 기능은 아직 완전히 지원되지 않습니다.

### 수명은 GAT를 매개변수화하지 않습니다 {#lifetimes-do-not-parameterise-a-gat}

파서는 `type Item<'a>`를 수용하지만, 소스 검사기는 해당 연관 패밀리 매개변수를 `E405`로 거부합니다.
이는 빈 매개변수 목록이 아니며 Rust 스타일의 수명 한정도 제공하지 않습니다.
결과가 타입에 따라 달라지는 패밀리에는 타입 매개변수를 사용하십시오.

## 정적 디스패치 vs 동적 디스패치 {#static-vs-dynamic-dispatch}

구체적인 수신자가 주어지면 제네릭 호출은 그 수신자의 타입을 보존합니다.
`dyn` 객체는 호출자가 런타임에 서로 다른 수신자 타입 사이에서 선택할 수 있게 합니다.
연관 타입 등식은 그 경계 너머에서도 메서드 시그니처를 가시적으로 유지합니다.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static`은 `R`에 붙은 제약을 사용해 호출을 검사합니다. `read_dynamic`에서는 호출자가 `read()`가 `Int`를 반환함을 알고,
객체가 구현 메서드를 선택합니다. `Item = Bool`인 구현은 두 함수 중 어느 곳에도 전달할 수 없습니다.

메서드가 `Self.Item`을 반환할 때는 객체에 `Item`을 명시적으로 바인딩하십시오.
이는 반환값이 튜플이나 다른 타입 안에 해당 투영을 포함하는 경우에도 마찬가지입니다.
연관 타입 기본값은 구현체가 재정의할 수 있는 기본 선택지를 제공합니다.
수신자 타입 `Self` 자체를 반환하는 메서드는 구체 수신자를 필요로 합니다.

객체 참조는 제네릭 호출 시에도 선언된 프로토콜 근거를 유지합니다.
`&dyn Reading<Item = Int>` 타입의 수신자는 `read_static`에도 전달할 수 있습니다.
이 근거에는 정의 프로토콜, 정확한 연관 등식, 선언된 인자를 포함한 상속 제약이 포함됩니다.
컴파일러는 컴파일된 라이브러리를 로드할 때도 이러한 요구 사항을 보존합니다.

`dyn Policy<Int>`처럼 객체 어노테이션에 위치 기반 프로토콜 인자를 사용하는 것은 현재 `E405`를 발생시킵니다.
`dyn Reading<Item = Int>`처럼 이름 있는 연관 타입 등식이 지원되는 연관 타입 계약을 기술합니다.

VBC(Verum 바이트코드) 로어링은 선언된 `Deref` 구현이나 별칭을 통해 수신자를 해석할 때도 전체 프로토콜 적용을 보존합니다.
객체의 숨겨진 `Self`는 해당 객체의 스코프 안에 머무르며 호출자의 제네릭 매개변수가 될 수 없습니다.
위에서 언급한 프런트엔드 제한은 여전히 적용됩니다. 일반적인 존재 타입 열기(existential opening)와
임의의 연관 타입 결과에는 각자 지원되는 선언 증인이 필요합니다.

소유형 동적 페이로드에는 구체적인 런타임 리소스 서술자가 필요합니다.
인터프리터는 누락되었거나 해석되지 않은 선언 증인을 `generic ownership requires a resolved declaration witness`로 거부합니다.
프로토콜 제약은 사용 가능한 연산을 기술할 뿐, 할당 레이아웃이나 소멸 계획을 확립하지는 않습니다.
감싸는 캐리어는 자신이 선언한 리소스 계약을 유지해야 합니다.
바인딩된 연관 타입을 반환하는 메서드를 포함한 차용 객체 메서드 호출은 VBC를 통해 실행되며 직렬화 후에도 계약을 유지합니다.

소유형 `Heap<dyn P>`는 `Heap.new`가 사용한 구체 타입을 유지합니다.
소유자가 스코프를 벗어나면 인터프리터와 네이티브 코드는 소유된 필드를 포함하여 그 구체 값에 대한 소멸자를 실행합니다.
힙을 다른 함수로 전달하면 동일한 소유자가 이전됩니다.

### 가변 동적 참조 {#mutable-dynamic-references}

직접적인 가변 동적 참조는 `&mut self`로 선언된 메서드를 지원합니다.
선택된 구현은 구체 수신자의 저장소 위에서 동작합니다.
`fn measure(&mut self, q: &Quota) -> Int64` 같은 메서드는 수신자를 갱신하고 각 호출이 제공한 레코드에서 `q.amount`를 읽을 수 있습니다.
가변 객체 참조는 호출되는 메서드를 선언하는 제약을 가진 제네릭 `&mut T` 매개변수로도 전달할 수 있습니다.

명목 컨테이너(nominal containers)에 대한 가변 참조는 정확한 타입 인자를 유지합니다.
레코드 `type Carrier<T> is { value: T };`에 대해 `&mut Carrier<Counter>`는
`&mut Carrier<dyn Reading<Item = Int>>`가 될 수 없습니다. 그러한 참조는 저장된 `Counter`를 다른 구현으로 교체하는 것을 허용하게 됩니다.
별칭, 명시적 캐스트, 함수 값 변환 모두 이 규칙을 보존하며, 관리 참조, 검사 참조, 비안전 참조 티어 모두에 적용됩니다.

타입이 소거된 참조를 통한 전체 값 복사에는 아직 해결되지 않은 저장소 검사 제한이 있습니다.
`*destination = *source`를 대입하는 제네릭 함수는 구체 타입이 서로 다른 독립적으로 소거된 수신자들을 받아들일 수 있습니다.
메서드 디스패치 검사와 컨테이너 불변성(invariance)만으로는 그 연산의 정확성이 확립되지 않습니다.
참조를 통해 전체 값을 복사하거나 교체할 때는 구체적인 피지시자(pointee) 타입을 유지하십시오.

## 부정 제약 {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

"`T`는 반드시 `Send`여야 하지만 `Sync`여서는 _안 된다_"로 읽습니다. 스레드당 단일 소유자(single-owner-per-thread) API에 유용합니다.

## 컨텍스트 프로토콜 {#context-protocols}

프로토콜은 컨텍스트로도 선언할 수 있습니다.

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

컨텍스트 프로토콜은 함수에서 **요구**될 수도 있고(`using [Logger]`),
로거 백엔드 역할을 하는 타입에 의해 **구현**될 수도 있습니다.
**[컨텍스트 시스템](/ko/docs/language/context-system)**을 참고하십시오.

## 일관성(고아 규칙) {#coherence-orphan-rule}

구현 `implement P for T`는 다음 중 하나를 만족할 때만 일관적(coherent)입니다.
- 구현을 제공하는 cog가 프로토콜 `P`를 정의하거나,
- 구현을 제공하는 cog가 타입 `T`를 정의합니다.

두 개의 cog가 모두 `implement P for T`를 제공하면 하위 호출이 모호해지며, 고아 규칙은 이를 방지하기 위해 존재합니다.

`@specialize` 없이 동일한 구체 타입에 대해 같은 프로토콜을 중복 구현하면 기본 `strict` 모드에서는 `error<E405>`로 거부됩니다.
중복되지 않는 고아 구현은 현재 관련된 cog들을 명시하고 뉴타입 래퍼를 제안하는 `[coherence]` 경고를 발생시킵니다.

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

고아 규칙이 엄격하게 강제되는 것처럼 코드를 작성하십시오. 뉴타입 래퍼가 이식 가능한 형태입니다.

## 마커 프로토콜 {#marker-protocols}

메서드 없이 타입 검사기에 사실(fact)을 전달하는 프로토콜입니다. `core/base/protocols.vr`의 정의는 다음과 같습니다.

```verum
type Send  is protocol {};                  // safe to move across threads
type Sync  is protocol {};                  // safe to share across threads
type Copy  is protocol extends Clone {};    // trivial copy semantics
type Sized is protocol {};                  // statically sized
type Unpin is protocol {};                  // can be moved while pinned
```

컴파일러는 증명할 수 있는 경우 이들을 자동으로 도출(auto-derive)하며, `!Send`, `!Sync` 등으로 제외(opt out)할 수 있습니다.
