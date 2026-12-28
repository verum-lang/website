---
sidebar_position: 30
title: 타입 속성
description: "T.size, T.alignment, T.name 등을 통한 컴파일 타임 타입 메타데이터."
locale: "ko"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/ko/docs/language/type-properties"
---

# 타입 속성 {#type-properties}

Verum은 컴파일 타임에 타입을 일급 값으로 취급합니다. 모든 타입 표현식은 일반 점 표기법(dot notation)으로 접근할 수 있는 **속성(properties)** 집합 — 즉 타입의 형태, 식별성 및 경계를 설명하는 상수 — 을 가집니다.

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

괄호도 없고 내장 함수 호출도 없습니다. 속성은 타입 자체에 연결된 값이며, 컴파일러가 선언과 타입 인자로부터 이를 결정합니다. 인터프리터에서 실행되는 제네릭 호출은 이러한 인자를 증인(witness)으로 유지합니다.

레이아웃과 식별성 조회는 이 속성을 직접 사용하며, `size_of<T>()`, `align_of<T>()`, `stride_of<T>()`, `bits_of<T>()`, `type_id<T>()` 또는 `type_name<T>()` 같은 별도의 표준 라이브러리 함수는 존재하지 않습니다. 이러한 이름은 암묵적인 컴파일러 빌트인이 아닙니다. 프로젝트에서 이러한 이름으로 자체 함수를 선언할 수 있으며, 일반 시그니처와 인자 검사가 적용됩니다. `@size_of(T)`와 `@align_of(T)` 형태는 거부됩니다. 대신 `T.size`와 `T.alignment`를 사용하거나, 배열에서 원소 간 간격을 다룰 때는 `T.stride`를 사용하십시오.

## 전체 속성 집합 {#the-full-property-set}

문법 정의는 다음과 같습니다:

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| 속성           | 타입     | 의미                                                         |
|----------------|----------|--------------------------------------------------------------|
| `T.size`       | `Int`    | `T` 타입 값의 크기(바이트 단위).                             |
| `T.alignment`  | `Int`    | 필요한 정렬(바이트 단위).                                    |
| `T.stride`     | `Int`    | 정렬 단위로 올림한 크기 — 배열에서의 원소 간 간격(stride).   |
| `T.min`        | `T`      | 수치 스칼라 타입의 가장 작은 유한 값.                        |
| `T.max`        | `T`      | 수치 스칼라 타입의 가장 큰 유한 값.                          |
| `T.bits`       | `Int`    | 수치 타입, `Bool` 또는 `Char`의 저장 비트 폭.                |
| `T.name`       | `Text`   | 컴파일 타임 문자열로 된 정규(canonical) 타입 이름.           |
| `T.id`         | `UInt64` | 하나의 링크된 프로그램 내에서 검사된 완전한 타입의 식별자.    |

컴파일러는 선언 메타데이터로부터 속성을 결정합니다. 제네릭 질의는 특수화(specialization)되거나 인터프리터에서 실행될 때까지 타입 증인을 유지합니다. 메타데이터가 누락되면 오류가 발생하며, 속성이 임의의 리플렉션이 상수 표현식 컨텍스트에서 실행될 수 있음을 보장하지는 않습니다.

## 모든 타입 표현식에서 동작 {#works-on-any-type-expression}

적용 가능한 속성은 해석된(resolved) 타입에 따라 달라집니다. 레이아웃 속성은 기본 타입뿐만 아니라 사용자 정의 타입에서도 동작합니다.

```verum
// 기본 타입
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (유니코드 스칼라 값)

// 사용자 정의 타입
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// 배열 및 슬라이스
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// 참조 — 각 티어별 컴파일 타임 상수
&Int.size                      // 16  (ThinRef: ptr + generation + caps)
&checked Int.size              // 8   (tier 1: 원시 포인터)
&unsafe Int.size               // 8   (tier 2: 원시 포인터)
&[Int].size                    // 32  (FatRef: ThinRef + metadata + offset + reserved)

// 다형적 함수에서의 제네릭 타입
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

일반 합 타입은 배리언트 태그와 필드 개수를 위해 8바이트를 예약합니다. 가장 큰 배리언트의 각 필드는 8바이트 값 슬롯 하나를 추가합니다. 유닛 배리언트만 있는 합 타입의 크기는 8입니다. 가장 큰 배리언트가 세 개의 필드를 가지는 합 타입은 크기와 스트라이드가 32이고 정렬이 8입니다. 제네릭 페이로드도 동일한 슬롯을 차지합니다. 이 속성들은 할당 헤더를 제외합니다.

명시적인 부호 없는 판별자(discriminant)를 가진 합 타입은 모든 배리언트가 데이터를 가질 때 이 레이아웃을 사용할 수 있습니다. 컴파일러는 모든 태그가 지정된 비트 폭에 맞는지 검사합니다. 예를 들어 `@repr(UInt8)`은 0부터 255까지의 서수를 허용합니다. 페이로드는 여전히 다음 8바이트 슬롯에서 시작합니다. 따라서 2개 필드를 가진 배리언트는 여전히 24바이트가 필요합니다.

레이아웃 질의는 이러한 합 타입에서 단일 `@repr(UInt8)`, `@repr(UInt16)` 또는 `@repr(UInt32)` 지시문을 지원합니다. 유닛 배리언트가 있거나, 추가 레이아웃 지시문이 있거나, 지원되지 않는 표현이 있는 경우에는 명시적 태그 폭만으로는 크기와 정렬을 확정할 수 없습니다.

`describe<T>` 내부에서는 단형화(monomorphisation)할 때마다 구체적인 `T`가 대입되며, 호출자가 전달한 `T`마다 하나의 버전이 생성되어 각각의 `T.size`가 상수로 폴딩됩니다.

## 수치 속성 {#numeric-properties}

`T.min`과 `T.max`는 등록된 정수 또는 부동소수점 스칼라 타입의 가장 작은 유한 값과 가장 큰 유한 값을 제공합니다. 해석된 선언이 표현 방식, 비트 폭 및 부호 여부를 제공합니다. 투명 별칭(transparent alias)은 `Int128` 및 `UInt128`의 전체 128비트를 포함하여 이러한 경계를 보존합니다.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

여기서 `probe`는 `2^128 - 1`을 반환합니다. 수치 타입처럼 보이는 이름을 가졌다고 해서 그 표현을 자동으로 얻는 것은 아닙니다. `Numeric` 구현만으로도 스칼라 경계가 제공되지 않습니다. 레코드, `Bool`, `Char`는 `min`이나 `max`를 사용할 수 없습니다. 지원되지 않는 구체 질의는 컴파일 오류입니다.

부동소수점 타입에서 `min`은 가장 작은 음의 유한 값이고 `max`는 가장 큰 양의 유한 값입니다. 두 속성 모두 무한대를 반환하지 않으며, `min`이 가장 작은 양수 값을 의미하지도 않습니다.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

이 코드는 유한한 `Float32` 하한인 약 `-3.4028235e38`을 반환합니다. 이에 해당하는 `Float64`의 경계는 약 `-1.7976931348623157e308` 및 `1.7976931348623157e308`입니다.

제네릭 질의는 특수화나 인터프리터 실행을 통해 완전한 타입 증인이 공급될 때까지 지연됩니다.

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

특수화된 `probe`는 `-2^127`을 반환합니다. 인터프리터 호출에서 증인이 누락되거나 스칼라 경계가 없는 타입으로 해석되면 실패합니다.

`T.bits`는 저장 비트 폭을 나타내며 `Bool`과 `Char`에서도 사용할 수 있습니다. 그렇다고 해서 두 타입에 수치 극값(numeric extrema)이 부여되는 것은 아닙니다.

## 이름 및 식별자 {#names-and-identifiers}

`T.name`은 해석된 선언으로부터 파생된 진단용 텍스트입니다. 명목(nominal) 타입은 모듈 이름을 포함하고, 별칭은 대상 이름을 사용하며, 제네릭 인자는 그대로 표시됩니다. 진단용 이름은 캐스트를 허용하거나 식별성을 확립하지 않습니다.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id`는 **하나의 링크된 프로그램 내에서** 완전하게 해석된 타입을 식별합니다. 레코드 값에서 `entry.id`는 자체 타입을 가진 선언된 필드를 읽습니다. 역참조 소유자를 통한 필드 조회도 동일한 규칙을 따릅니다. 별칭은 대상 타입으로 정규화됩니다. 서로 다른 명목 선언, 제네릭 인자, 배열 길이, 참조의 가변성 또는 안전 티어는 여전히 구별됩니다. 표시 이름은 식별성을 결정하지 않습니다. 유닛 타입은 식별자 질의에서 제네릭 인자로 사용할 수 있습니다. 식별자 질의에는 링크된 프로그램의 선언이 필요하며, 독립형 메타 평가기(meta evaluator)는 소스 철자만으로 식별자를 구체화할 수 없습니다.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

각 압축 식별자는 완전한 정규 키(canonical key)에 대해 검사됩니다. 충돌이 발생하면 두 타입을 같다고 보지 않고 실패합니다. 해석되지 않은 증인, 누락된 선언, 순환 별칭 및 과도한 중첩 역시 실패합니다. 메타데이터에 전체 계산 계약(computational contract)이 생략된 호출 가능 타입은 식별할 수 없습니다.

프로그램 내부에서 해석된 타입을 비교할 때 식별자를 사용하십시오. 식별자는 빌드, 별도로 링크된 프로그램 또는 컴파일러 버전 간에 안정적이지 않으므로 데이터베이스 스키마 식별자나 네트워크 프로토콜 태그로 저장하지 마십시오. 두 숫자가 같다는 사실만으로는 캐스트가 허용되거나 검사된 타입 증인을 대체할 수 없습니다.

## 참조, 슬라이스 및 튜플 {#references-slices-and-tuples}

참조 타입은 티어별로 명확히 정의된 크기를 가집니다:

| 참조 형태                 | 크기     | 비고                                               |
|---------------------------|----------|----------------------------------------------------|
| `&T` (Tier 0, 크기 고정)  | 16바이트 | ThinRef — ptr + generation + capabilities          |
| `&T` (Tier 0, 크기 미정)  | 32바이트 | FatRef — ThinRef + metadata + offset + reserved    |
| `&checked T` (Tier 1)     | 8바이트  | 원시 포인터(bare pointer)                          |
| `&unsafe T` (Tier 2)      | 8바이트  | 원시 포인터(bare pointer)                          |

슬라이스 `&[T]`는 항상 FatRef 형태(32바이트)를 취합니다.

튜플은 익명 레코드처럼 배치됩니다:

```verum
(Int, Bool).size               // 16 — Int 8바이트 + Bool 1바이트 + 패딩 7바이트
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## 정제 및 타입에서의 사용 {#use-in-refinements-and-types}

타입 속성은 정제 술어(refinement predicate)와 배열 경계에 참여합니다:

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

속성은 상수이므로 검증 중 SMT 솔버가 이를 구체적인 수치 리터럴로 취급합니다.

## 예제 {#examples}

### 아레나 크기 산정 {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### 리플렉션 디버깅 {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### 컴파일 타임 단언 {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## 참고 {#see-also}

- **[타입](/ko/docs/language/types)** — 타입 문법.
- **[정제 타입](/ko/docs/language/refinement-types)** — 술어에서의 `T.size` 사용.
- **[`stdlib/mem`](/ko/docs/stdlib/mem)** — 메모리 연산.
- **[메타프로그래밍](/ko/docs/language/meta/overview)** — 컴파일 타임 프로그래밍.
