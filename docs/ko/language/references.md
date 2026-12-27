---
sidebar_position: 11
title: 참조
description: "Verum 문서: 참조."
locale: "ko"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/ko/docs/language/references"
---

# 참조 {#references}

Verum은 세 가지 참조 티어와 원시 포인터(raw pointer)를 제공합니다. 참조 문법은 안전성 의무를 선택하는 것이며, 실행 백엔드를 선택하거나 참조된 값의 소유권을 이전하지는 않습니다.

| 형식 | 유효성을 누가 입증하는가? |
|---|---|
| `&T` / `&mut T` | 관리 참조는 필요한 경우 런타임 CBGR(권한 기반 세대 참조) 검증을 사용합니다. |
| `&checked T` / `&checked mut T` | 컴파일러가 필요한 증명을 입증해야 합니다. |
| `&unsafe T` / `&unsafe mut T` | 프로그래머가 유효성에 대한 책임을 집니다. |

이는 인터프리터/네이티브 [실행 모드](/ko/docs/architecture/runtime-tiers)와 독립적입니다. 아래에 설명된 레이아웃은 CBGR 런타임 구조를 기술한 것이지, 로어링된 모든 참조에 대한 안정적인 외부 함수 ABI를 뜻하지는 않습니다.

## 소유권과 대여 한눈에 보기 {#ownership-and-borrowing-at-a-glance}

| 형태 | 소유권 | 안전성 검사 | 주요 용도 |
|---|---|---|---|
| `T` | 소유 값 (값 복사 / `affine`의 경우 이동) | 컴파일 타임 | 기본 데이터 전달 및 지역 값 |
| `&T` / `&mut T` | 대여된 관리 참조 | CBGR 헤더 검사 (~1.2–1.7 ns; `< 15 ns` 예산) | 모든 곳의 기본 대여 방식 |
| `&checked T` / `&checked mut T` | 대여된 정적 참조 | 컴파일러 이스케이프 증명 (0 ns) | 지역성이 증명된 핫 루프 |
| `&unsafe T` / `&unsafe mut T` | 대여된 비검사 참조 | 프로그래머 안전성 증명 (0 ns) | 감사를 거친 unsafe 내부 구현 및 커널 |
| `Heap<T>` | 고유 힙 할당 | CBGR 헤더 + 결정론적 drop | 재귀 타입, 고정된 안정적 주소 |
| `Shared<T>` | 원자적 참조 카운팅 힙 소유자 | 원자적 참조 카운트 + CBGR | 태스크 간 공유 불변 / 내부 가변 상태 |
| `*const T` / `*mut T` | 원시 C-ABI 포인터 | 역참조 시 `unsafe` 필요 | FFI 경계 (`extern "C"`) 및 MMIO |

## Tier 0 — `&T`(관리 참조) {#tier-0-t-managed}

기본값입니다. 다음 요소로 구성된 16바이트 참조(`ThinRef<T>`)입니다:

- 객체에 대한 8바이트 포인터;
- 4바이트 세대(generation) 태그;
- 4바이트 에포크(epoch)/권한(capability) 메타데이터.

크기가 정해지지 않은 타입(슬라이스, `dyn Protocol`)의 경우, 추가 길이 또는 vtable 포인터를 담는 32바이트 `FatRef<T>`가 됩니다.

**각 역참조(dereference)**는 객체 헤더를 대상으로 `< 15 ns` 설계 목표 예산으로 한 번의 CBGR 검사를 수행합니다(이스케이프 분석이 참조를 `&checked T`로 승격시키면 `0 ns`로 생략됩니다). 세대가 이미 진행(advance)된 경우 검사는 `UseAfterFreeError`로 중단됩니다.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**컴파일러가 참조가 댕글링(dangling)되지 않음을 증명할 수 있는 경우**, 이스케이프 분석(escape analysis)이 해당 사용 지점에 대해 checked 티어를 선택하고 런타임 검증을 제거할 수 있습니다. 승격(promotion)은 실제 참조 흐름에 기반한 컴파일 타임 결정이며, 짧은 예제 코드만으로 승격이 보장되지는 않습니다.

값으로 전달되는(by-value) 레코드는 가변 참조를 보유할 수 있습니다. 예를 들어, 레코드 필드 `entry.current`가 `&mut Cell` 타입이라면 `self`를 받는 메서드가 `self.current.value`에 값을 대입할 수 있습니다. `self.current`에 저장된 참조 자체를 교체하려면 레코드에 대한 가변 접근이 필요합니다. `&Entry`를 통해 레코드를 빌리면 해당 경로를 따라 읽기 접근 권한이 부여됩니다.

## Tier 1 — `&checked T`(제로 코스트) {#tier-1-checked-t-zero-cost}

사용되는 기간 동안 포인터가 살아 있음이 **컴파일 타임에 증명된** 원시 8바이트 포인터입니다.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T`는 컴파일러가 증명한 참조에 대한 요구사항을 표현합니다. 이는 수명과 에일리어싱 사실이 분석기에 제공되는 경계에서 유용합니다. 임의의 메모리를 안전하게 만드는 캐스트가 아니며, 포인터가 `unsafe` 코드에서 유래한 경우 호출자의 의무를 면제해 주지도 않습니다.

`&checked T`는 일반적으로 다음과 같은 경우에 사용됩니다:
- 역참조당 CBGR 검사조차 누적되어 측정 가능한 오버헤드가 되는 핫 패스(프레임당 수십억 회 반복);
- 호출자가 자연스럽게 짧은 수명의 참조를 제공하는 함수 경계;
- 컴파일러의 이스케이프 분석이 견고하게 동작하는 제네릭 수치 / 이터레이터 코드.

## Tier 2 — `&unsafe T`(사용자 증명) {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T`는 `&checked T`와 동일한 8바이트 레이아웃을 가지지만 컴파일러 증명을 요구하지 않습니다. 이를 생성하고, 전달하고, 저장하는 것은 안전하며, 이를 **역참조**할 때만 `unsafe { ... }` 블록이 필요합니다.

`&unsafe T`는 다음과 같은 경우에 사용합니다:
- C 코드와 연동할 때;
- 성립함을 알고 있는 속성을 컴파일러가 실제로 검증할 수 없을 때(예: 메모리 매핑 영역에서 얻은 포인터);
- `core.mem` 내부의 프리미티브를 작성할 때.

애플리케이션 코드에서 `&unsafe T`는 드물게 사용해야 하며 — 일반적으로 그 의무를 설명하는 주석과 함께 단일 함수 내부로 제한해야 합니다.

## 메서드 수신자로서의 티어 {#tiers-as-method-receivers}

메서드의 수신자(receiver)도 다른 참조와 마찬가지로 티어를 지정할 수 있습니다:

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Tier 0
    fn read_fast(&checked self) -> Int { self.value } // Tier 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Tier 2
}
```

세 가지 모두 메서드이며 동일한 방식으로 호출됩니다 — `c.read_fast()`. 티어는 참조 안전성 의무를 바꿀 뿐, 메서드 탐색은 여전히 수신자의 선언된 타입을 사용합니다.
소유권을 갖는 수신자(`%self`)와 값으로 받는 수신자(`self`) 역시 메서드입니다; 수신자가 전혀 없는 함수만이 연관 함수(associated function)이며 `Counter.new()`처럼 호출합니다.

## 강제 변환 규칙 {#coercion-rules}

```
&checked T   ≤   &T             (자동 확장)
&unsafe T    ≤   &checked T     (`unsafe` 필요)
&T           ↛   &checked T     (증명 필요)
&T           ↛   &unsafe T      (`unsafe` 필요)
```

## 래퍼를 통한 역참조 — `Deref` {#reaching-through-a-wrapper-deref}

`Deref`는 래퍼를 `Target`과 연관시키고 해당 대상에 대한 참조를 제공합니다. 필드 접근, 인덱싱, 메서드 탐색은 이 관계를 따라갈 수 있습니다. 명시적 표기 `(*wrapper).method()`를 사용하면 중간 역참조가 소스 코드에 드러납니다.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

이 선언에서 `Boxy<Item>`의 `Target`은 `Item`입니다. 그렇다고 `Boxy<Item>`이 `Item`이 되는 것은 아닙니다: 래퍼는 자신의 타입과 자신에게 선언된 모든 메서드를 유지합니다. 수신자가 직접 소유한 메서드가 `Deref` 체인을 따라 탐색하는 것보다 우선합니다. 가변 연산에는 적절한 가변 참조와 `DerefMut` 계약도 필요하며, `Deref`만으로는 가변 변경 권한이 주어지지 않습니다.

`Deref` 구현의 대상을 빌리려면 `&*guard`를 사용하십시오. 바인딩이 가변이고 그 타입이 `DerefMut`를 구현한다면 `&mut *guard`가 동일한 대상을 배타적으로 빌립니다. 그 참조를 통해 수행한 쓰기는 차용이 끝난 뒤에도 가드를 통해 계속 보입니다.

래퍼에서 조건부 구현을 사용할 수 있는지는 호출자의 제네릭 바운드가 결정합니다. `T: Clone`인 함수에서 `value: &Maybe<T>`에 대해 `value.clone()`을 호출하면 `Maybe<T>`를 반환합니다. 값이 존재하면 페이로드를 한 번 복제하고, 비어 있으면 `None`을 반환합니다.

`Deref` 대상은 래퍼 자체를 소유하고 있더라도 차용된 상태입니다. 따라서 아핀(affine) 또는 선형(linear) 대상을 값으로 받는 메서드를 호출하려면 `Deref`가 제공하지 않는 소유권이 필요합니다. `&self`를 받는 메서드는 대상을 반복해서 검사할 수 있습니다. 이 구분은 참조 별칭과 중첩 역참조를 통해서도 동일하게 적용됩니다.

`Heap<T>`와 `Shared<T>`는 표준 라이브러리에서 이 관계를 선언합니다. 아핀 가드가 `Drop`을 구현하는 경우, 그 `Deref` 또는 `DerefMut` 구현을 통해 얻은 참조는 가드가 살아 있는 동안에만 사용할 수 있습니다. 이는 가드가 자신보다 오래 사는 데이터에 대한 참조를 저장하는 경우에도 적용됩니다. 가드가 스코프를 벗어나기 전에 보호되는 값을 읽거나 갱신하십시오.

**알려진 제한 사항:** 수식된(qualified) 래퍼 수신자, 연쇄 메서드 결과, `Deref`를 통한 중첩 필드는 일부 빌드에서 아직 컴파일러 공백이 있습니다. 특히 인터프리터에서 직접 접근이 동작한다고 해서 임포트된 제네릭 체인이 네이티브 컴파일 과정에서도 타입을 보존한다는 증명이 되지는 않습니다. 검증 중인 수정 사항은 포괄적인 호환성 보증이 아닙니다.

## 수식된 타입 정체성 {#qualified-type-identity}

수식된 이름(qualified name)은 타입뿐만 아니라 선언 모듈도 함께 식별합니다. 타입을 마운트(mount)하면 해당 정체성에 대한 지역 표기가 도입됩니다:

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

여기서 명시적 마운트가 `AtomicBool`을 해당 선언으로 해석하므로 `Shared<AtomicBool>`은 수식된 표기와 동일한 타입 인자를 가리킵니다. `Shared<Int>`는 다른 인스턴스화입니다. 서로 무관한 두 모듈이 같은 짧은 이름으로 타입을 선언하더라도 그 타입들이 상호 호환되지는 않습니다.

동일한 정체성 규칙이 참조 내부와 중첩된 제네릭 인자에도 적용됩니다. 모듈 경계에서는 의도한 선언을 명확히 하도록 명시적 마운트나 수식된 이름을 사용하십시오. 수식은 변환을 수행하지 않습니다. [모듈](/ko/docs/language/modules)을 참고하십시오.

**알려진 제한 사항:** 임포트된 시그니처와 소스로 수식된 참조 매개변수는 일부 컴파일러 경로에서 아직 타입 정체성 전파가 불완전합니다. 무관한 타입을 허용하도록 타입 이름을 줄여 쓰거나, 필드 추측 진단 메시지를 컴파일러가 올바른 레코드 레이아웃을 선택했다는 증거로 취급하지 마십시오.

## 리소스 수명 {#resource-lifetime}

함수 매개변수나 결과가 `Int`를 요구하면 빌린 정수를 받을 수 있습니다. 예를 들어 `fn slot(n: &Int) -> Int`로 선언된 함수는 `n`을 반환할 수 있고, 호출자는 그 결과를 배열 인덱스로 사용할 수 있습니다. 이 방식으로 전달된 비제약 레코드는 독립적인 복사본을 제공합니다. 선택된 타입이 `&T`인 매개변수는 참조와 그 접근 권한을 유지합니다.

레코드는 호출자가 소유한 저장소로의 슬라이스를 보유할 수 있습니다. `data: &[Int]` 필드에 대해 `&cursor.data[i]`는 해당 저장소의 원소를 빌립니다. `&cursor.data[start..end]`는 동일한 수명 바운드로 범위를 빌립니다. 지역 커서는 기반 저장소가 살아 있는 동안 두 값 중 어느 쪽이든 반환할 수 있습니다. `&cursor.data`를 취하면 커서 자체 내부의 디스크립터 필드를 빌립니다. 여러 반환 지점을 가진 메서드는 모든 반환 분기에서 수명 바운드를 만족해야 합니다.

메서드는 리스트에 저장된 원소의 필드를 빌릴 수 있습니다. 예를 들어 `row = &rows[i]`일 때, `row.0`의 `clone` 메서드는 자신의 필드에 대한 참조를 보유한 값을 반환할 수 있습니다. 복사본이 그 참조를 보유하는 동안에는 원본 리스트가 반드시 살아 있어야 합니다.

`@noescape &mut self`와 `@noescape other: &Holder<T>`를 받는 메서드는 두 홀더 중 하나에 이미 저장되어 있던 참조를 반환할 수 있습니다. 두 차용 모두 호출이 반환될 때 종료됩니다. 참조된 값이 살아 있는 한, 호출자는 결과를 사용하는 동안 수신자를 다시 빌릴 수 있습니다.

폴링(polling) 프레임은 워커를 배타적 참조로 보유하고 별도의 스크래치(scratch) 필드를 워커의 메서드에 전달할 수 있습니다. 워커가 이미 자신이 보유하고 있던 `&Int`를 반환하면, 호출자는 프레임이 소비된 뒤에도 그 참조를 유지할 수 있습니다. 원본 정수는 계속 살아 있어야 합니다. 스크래치에 대한 참조를 자신의 상태에 저장하는 워커는 스크래치를 소유한 프레임보다 오래 살게 됩니다. 컴파일러는 메서드가 소유된 정수를 반환하는 경우에도 그러한 호출을 거부합니다. 제네릭 호출자는 컴파일된 아카이브에서 프로토콜과 프레임을 임포트하는 경우를 포함하여 선택된 워커 구현을 검사합니다.

배리언트 내부에 담겨 반환된 클로저는 포획(capture)한 각 값을 유지합니다. `fn command(&self) -> Job`으로 선언된 구체적인 프로토콜 메서드는 `let n = self.n`으로 `Int` 필드를 복사하고 `Job.Run(move || n)`을 반환할 수 있습니다. 이 커맨드는 모델이 스코프를 벗어난 뒤에도 실행될 수 있습니다. `n`이 `&Int` 타입의 필드라면 필드를 복사할 때 원래 참조가 유지되며, 그 참조 대상은 커맨드의 마지막 사용 시점까지 반드시 살아 있어야 합니다. `Int` 필드에 대해 `&self.n`을 취하면 모델 자체를 빌리게 되며, 커맨드가 그 차용을 보유하는 동안 해당 필드의 변경이 금지됩니다. 이러한 수명 검사는 호출자가 컴파일된 아카이브에서 구현을 임포트하는 경우에도 적용됩니다.

참조는 값에 대한 접근 권한을 빌릴 뿐이며, 그 값을 어떻게 소멸시킬지는 리소스 소유자가 결정합니다. `&T`를 전달하거나, 래퍼를 역참조하거나, 주소를 캐스팅한다고 해서 새로운 소유자가 만들어지지는 않습니다. 따라서 참조 유효성 검사가 올바른 `Drop` 동작을 대체할 수는 없습니다.

리소스 규율(discipline)은 값을 가리키는 참조가 아니라 값 자체에 속합니다. 아핀 또는 선형 값에 대한 참조를 매칭하거나 재차용(reborrow)하더라도 소유자를 소비하지는 않습니다. 빌린 저장소에서 리소스를 값으로 읽어 들이는 것은 필드, 튜플 원소, 인덱싱, 암묵적 인자 변환을 통하는 경우를 포함하여 모두 거부됩니다. 참조 티어가 이러한 소유권 요구사항을 없애지는 않습니다.

**알려진 제한 사항:** 일반적인 네이티브 소유 객체 소멸과 락 가드(lock-guard) 해제는 아직 불완전합니다. 인터프리터 뮤텍스 검사 역시 가드가 여전히 스코프 안에 있는 동안 락이 해제되었다고 보고할 수 있습니다. 소유자의 수명이 올바르지 않은 상태에서 차용 접근은 동작할 수 있으므로, 각 백엔드에서 가드의 사용과 정리(cleanup) 전반에 걸쳐 소유권을 검증하십시오.

지연 초기화(lazy-initialization) 접근자를 통해 네이티브 차용 결과를 사용하는 경우에도 초기화 성공 후 실패할 수 있습니다. `root_supervisor()` 접근자 체인이 이에 해당하는 사례 중 하나입니다. 저장된 값만 확인해서는 전체 호출 체인을 통해 반환된 참조를 검증할 수 없습니다. [런타임 커버리지](/ko/docs/stdlib/runtime#submodule-status-overview)를 참고하십시오.

## 소유 값 복사 {#copying-owned-values}

명시적인 `.clone()`은 선택된 메서드와 그 선언된 계약을 사용합니다. 순서쌍 `(A, B)`는 두 구성 요소가 모두 `Clone` 프로토콜을 구현할 때 `Clone`을 구현합니다. 순서쌍을 복제하면 각 구성 요소의 구현이 호출되고 그 위치가 보존됩니다. `T: Clone`을 요구하는 제네릭 코드는 두 증거(witness)를 모두 검사합니다.

고정 길이 배열 `[T; N]`은 `T`가 `Clone`을 구현할 때 `Clone`을 구현합니다. 배열을 복제하면 인덱스 오름차순으로 원소별 메서드를 한 번씩 호출하고 각 결과를 같은 길이의 새 배열에 담습니다. 빈 배열은 원소 메서드를 호출하지 않지만 여전히 `T: Clone`을 요구합니다.

선언된 메서드가 적용되지 않는 경우, 컴파일러는 전체 레이아웃이 알려진 비제약 값에 대해 구조적 복사(structural copy)를 허용할 수 있습니다. 중첩 레코드, 튜플, 합 타입 페이로드, 고정 길이 배열은 소유한 구성 요소를 독립적으로 복사합니다:

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

결과는 `73`입니다: `copied.item`을 변경해도 `original.item`은 변하지 않습니다. 참조 필드는 자신의 참조와 수명을 그대로 유지합니다. 감싸고 있는 레코드를 복사하더라도 참조 대상까지 복사되거나 지역 차용이 바깥으로 탈출할 수 있게 되지는 않습니다.

게터(getter)는 공유 핸들의 유지된 복사본을 담은 레코드를 반환할 수 있습니다. 예를 들어 `CancellationTokenSource.token()`이 반환한 토큰을 소비하더라도 소스는 여전히 `cancel()` 호출에 사용할 수 있습니다. 핸들에 저장된 참조는 원래 수명을 유지합니다. 지역 값에 대한 참조를 지닌 핸들은 반드시 그 값의 수명 범위 안에 머물러야 합니다.

구조적 복사에는 소유한 모든 구성 요소에 대한 허용이 필요합니다. 아핀 및 선형 리소스, 가변 참조, 알 수 없는 호출 가능 객체 포획, 불투명(opaque) 저장소는 거부됩니다. 따라서 제네릭 함수는 임의의 가능한 `T`가 이 연산을 지원한다고 가정할 수 없습니다. 컬렉션과 공유 핸들 메서드는 각각 선언된 소유권 계약을 유지하며, 구조적 규칙은 임의의 객체 그래프에 대한 보편적인 스냅샷이 아닙니다.

소유권 검사에 실패하면 값을 복사하거나 클로저 포획을 공유하는 데 필요한 증거를 구체적으로 지적합니다. 누락된 VBC(Verum 바이트코드) 선언은 바이트코드가 디스크립터를 필요로 하는 타입 이름을 알립니다. 누락된 필드 타입은 바깥 값이 여러 레코드를 포함하고 있더라도 해당 필드를 선언한 레코드와 필드를 가리킵니다. 아핀 또는 선형 소유권 진단은 그 제약을 부과하는 구성 요소를 지목합니다. 복제가 제약을 위반하는 경우 해당 구성 요소를 빌리거나 소유자를 이전하십시오.

## 가변 참조 {#mutable-references}

각 티어에는 가변 변형이 있습니다.

```verum
&mut T            // 배타적, CBGR 검사 적용
&checked mut T    // 배타적, 제로 코스트
&unsafe mut T     // 배타적, 사용자 증명
```

모든 티어에 동일한 표준 에일리어싱 규칙이 적용됩니다: 가변 참조가 존재하는 동안에는 동일한 값에 대한 다른 어떤 참조(어떤 티어이든)도 공존할 수 없습니다.

배타적 참조는 결과 값 안에 담겨 전달될 수 있습니다. 추출된 참조는 원래 소유자를 계속 차용 상태로 유지합니다. 아래 코드에서는 내부 블록이 첫 번째 차용을 해제한 뒤에야 동일한 힙 할당을 다시 빌립니다. 두 참조를 동시에 살아 있게 두면 두 번째 호출에서 차용 오류가 발생합니다.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

레코드는 힙 할당 리스트를 소유할 수 있습니다. 필드가 `children: List<Heap<Node<T>>>`라면 `bucket.children[0].as_mut()` 호출은 저장된 노드를 빌립니다. 선택된 자식 노드는 핸들이 살아 있는 동안 차용 상태로 유지됩니다. 핸들이 스코프를 벗어난 후에는 호출자가 `bucket.keys`와 같은 형제 필드를 갱신할 수 있습니다. 핸들을 통해 노드에 추가되는 참조는 노드가 이를 보관할 수 있을 만큼 충분히 오래 살아야 합니다.

네이티브 Tier 1 AOT는 가변 및 공유 메서드와 함수 호출 전반에서 차용된 튜플 원소 저장소를 보존합니다. 리스트에 저장된 튜플의 원소를 빌리거나(`&mut rows[i].1` 또는 `&rows[i].1`), 직접 스택 튜플을 빌리거나, `Maybe<&mut T>`와 같은 배리언트 내부로 가변 원소 참조를 반환하거나, 읽기 전용 `&self` 메서드를 통해 가변 차용을 전달하는 경우 모두 필드 갱신, 전체 값 교체, 감쇠된(attenuated) 공유 읽기에 대해 슬롯 정체성을 유지합니다.

## 내부 가변성 {#interior-mutability}

때로는 불변 참조를 통해 값을 변경해야 할 때가 있습니다(캐싱, 지연 초기화 등). 표준 라이브러리는 이를 위해 다음 타입을 제공합니다:

- `Cell<T>` — 복사 기반 내부 가변성, `!Sync`.
- `RefCell<T>` — 런타임 차용 검사, `!Sync`.
- `OnceCell<T>` — 단 한 번만 쓰기 가능, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — 락 프리(lock-free) 원자적 연산 (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — 잠금 기반, `Sync`.

이 타입들은 변경 API를 제공하지만, 외부에서 보는 참조 형태는 여전히 `&T`입니다.

## 자료구조 안의 참조 {#references-in-data-structures}

레코드에 참조를 저장해도 참조 대상의 수명이 연장되지는 않습니다. 컴파일러는 `match`로 선택된 참조나 반환 데이터에 실린 참조를 포함하여 알려진 지역 저장소 탈출을 거부합니다. 관리 참조 역시 역참조될 때 CBGR 검사를 받습니다. 자료구조가 내용물을 계속 살려 두어야 한다면 소유 필드를 사용하십시오:

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

레코드는 이미 공유 참조를 보유한 다른 레코드를 빌릴 수 있습니다. 예를 들어 `handle.cell`이 지역 레코드를 가리키고 `cell.loan`이 호출자가 제공한 참조를 보유한다면, `handle.cell.loan`을 읽으면 그 참조가 복사됩니다. 이 참조는 두 레코드보다 오래 살 수 있습니다. 반면 선택된 필드가 지역 정수에 대한 참조를 보유하고 있다면 컴파일러는 이를 반환하는 것을 거부합니다.

합 타입 필드는 호출자가 제공한 공유 참조를 보유할 수 있습니다. `type Slot is Missing | Held(&Int);`의 경우 세터(setter)는 `self.slot = Slot.Held(input);`을 대입할 수 있습니다. 호출자는 원래 참조 대상이 살아 있는 동안 해당 레코드를 반환할 수 있습니다. 스코프를 벗어나는 지역 변수에 대한 참조를 담아 반환하면 수명 오류가 발생합니다.

레코드가 생성 스코프를 넘어 값을 계속 살려 두어야 할 때는 `Shared<T>`와 같은 소유 타입을 사용하십시오. 명시적 수명 매개변수가 있더라도 차용된 참조는 소유권을 이전하거나 참조 대상의 수명을 연장하지 않습니다. 앞서 언급한 리소스 정리 제한 사항은 네이티브 실행에 여전히 적용됩니다.

## 반복 중 차용 {#borrowing-during-iteration}

`for` 반복 대상(iterand)을 위해 생성된 관리 차용은 참조가 탈출하지 않으면 루프가 끝날 때 종료됩니다. 이후에는 컬렉션을 변경할 수 있습니다:

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

원소 참조를 바깥 변수나 자료구조에 저장하면 루프 이후에도 원본이 차용된 상태로 남습니다. 참조를 함수에 통과시킨다고 해서 그 의무가 사라지지는 않습니다. 임시 반복 저장소를 가리키는 참조는 그 저장소보다 오래 사는 위치에 저장할 수 없습니다.

### 임시 차용과 문장 수명 {#temporary-borrows-and-statement-lifetime}

임시 값에 대한 차용은 같은 문장 안에서 소비될 때 유효합니다(예: `Text.from("hello").as_bytes()` 또는 `&['a', 'e', 'i']`를 호출에 직접 전달하는 경우). 임시 소유자를 만든 문장을 넘어 차용을 계속 살려 두면 `E312`로 거부됩니다. 차용이 이후 문장까지 이어져야 한다면 먼저 소유자를 이름 있는 변수에 바인딩하십시오:

```verum
// 유효함: 임시 차용이 같은 문장 안에서 소비됨.
let len = Text.from("hello").as_bytes().len();

// 유효함: 이름 있는 소유자가 차용된 슬라이스보다 오래 삶.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## 주소 취하기 {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // 증명 필요
let u: &unsafe Int  = &unsafe x;    // 명시적 지정
```

주소 연산자는 저장소의 티어를 따릅니다. 지역 변수에 대한 `&x`는 항상 `&T`로 취해지며, 분석이 성공하면 컴파일러가 이를 `&checked T`로 승격할 수 있습니다.

## 원시 포인터 {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

원시 포인터는 FFI 경계를 넘나들 수 있으며 명시적 포인터 캐스트로 생성할 수 있습니다. 원시 포인터는 관리되는 수명을 지니지 않으며, 역참조는 `unsafe`입니다. 캐스트는 원본 할당을 살려 두지 않습니다.

원시 포인터는 다음과 같은 경우에 사용합니다:
- `void*` / `T*`를 받는 C API와의 FFI;
- 메모리 매핑 I/O(`*volatile` 변형은 컴파일러의 명령어 재배치를 금지함);
- 메모리 서브시스템 자체의 구현.

## 참조의 권한 비트 {#capability-bits-on-references}

모든 `ThinRef` / `FatRef`의 `epoch_caps` 워드에는 CBGR 권한 집합에서 가져온 8개의 권한 비트가 담겨 있습니다:

| 비트 | 이름 | 의미 |
|-----|------|---------|
| 0 | `READ` | 읽기 허용 |
| 1 | `WRITE` | 쓰기 허용 |
| 2 | `EXECUTE` | 대상 호출 가능 |
| 3 | `DELEGATE` | 다른 컨텍스트로 전달 가능 |
| 4 | `REVOKE` | 보유자가 복사본을 철회(revoke) 가능 |
| 5 | `BORROWED` | 소유자가 아닌 차용임을 표시 |
| 6 | `MUTABLE` | `&mut` 의미론 |
| 7 | `NO_ESCAPE` | 최적화 힌트 — 참조가 탈출할 수 없음 |

권한은 **단조롭게(monotonically)** 감쇠합니다: `Database with [READ]` 참조는 `WRITE` 비트가 지워져 있으며 다시는 이를 복구할 수 없습니다. 명시적 런타임 참조 감쇠(`r.attenuate(Capability.ReadOnly)` 및 `r.attenuate(Capability.ReadWrite)`)는 Tier 0(VBC 인터프리터)과 Tier 1(네이티브 AOT) 모두에서 권위 있는 CBGR 권한 비트마스크(`READ` 또는 `READ | WRITE`)를 인코딩합니다. 가변 참조를 `Capability.ReadOnly`로 감쇠하면 `ThinRef`, `FatRef`, 프로젝션된 슬롯, 노출된 필드 차용 전반에 걸쳐 쓰기 권한이 제거되며, 읽기 전용이거나 이미 감쇠된 참조에 `Capability.ReadWrite`로 감쇠를 적용하더라도 쓰기 가능 상태로 다시 넓혀지지 않습니다. 지원되지 않는 권한(예: 단독 `WriteOnly`나 사용자 정의 도메인 권한)과 위조되었거나 알 수 없는 와이어 권한 마스크는 코드 생성, 바이트코드 디코드, Tier 0 디스패치, Tier 1 로어링에서 명시적으로 거부됩니다. 런타임 권한 검사는 AND 연산 1회 + 분기 1회(~1 ns)의 비용만 듭니다.

## 해저드 포인터 프로토콜 {#hazard-pointer-protocol}

읽기 측이 `ThinRef`에서 세대를 로드하는 순간과 포인터를 역참조하는 순간 사이에, 할당자가 대상을 해제하고 세대를 증가시킬 수 있습니다. CBGR은 `core/mem/hazard.vr`의 **해저드 포인터(hazard pointer)**와 `ThinRef<T>.try_deref` 및 `deref_thin`이 반환하는 스코프 한정 `affine` `ThinRefGuard<T>` 값을 통해 이 경쟁 상태를 방지합니다:

1. null 포인터와 누락된 읽기 권한을 거부한 후, 읽기 측은 할당 메타데이터를 읽기 전에 `SeqCst` 순서로 스레드별 해저드 슬롯에 대상 주소를 게시합니다.
2. AOT를 포함한 모든 실행 티어에서 전체 CBGR 세대 및 에포크 검증이 실행됩니다(null 검사만 하는 우회 경로 없음).
3. 성공하면 `try_deref` / `deref_thin`은 (`Deref<Target = T>`, `as_ref`, `as_ptr`, `release`, `Drop`을 구현하는) 스코프 한정 `affine` `ThinRefGuard<T>`를 반환하며, 이 가드는 소멸될 때까지 모든 읽기에 걸쳐 게시된 해저드 슬롯을 유지하여 파생된 차용을 가드의 스코프에 정적으로 묶습니다.
4. `Heap<T>.drop`과 `cbgr_dealloc`은 `core/mem/hazard.vr`을 통해 회수를 조율합니다: 세대는 즉시 철회되는 반면, 어떤 해저드 슬롯이라도 대상을 보호하고 있으면 페이로드 소멸과 물리적 할당 해제는 지연되며, 마지막 보호 가드가 소멸될 때 결정론적으로 회수됩니다.

## 티어별 VBC 옵코드 {#vbc-opcodes-per-tier}

티어 결정이 컴파일러에서 실행기까지 그대로 유지되도록 각 티어는 서로 다른 VBC(Verum 바이트코드) 명령어로 로어링됩니다:

| 옵코드 | 16진수 | 티어 | 런타임 동작 |
|--------|-----|------|-------------------|
| `Ref` | 0x70 | 0 | Tier 0 관리 참조 생성 (`&src`) |
| `RefMut` | 0x71 | 0 | 가변 Tier 0 관리 참조 생성 (`&mut src`) |
| `Deref` | 0x72 | — | CBGR 검증을 동반한 역참조 (`< 15 ns` 목표) |
| `DerefMut` | 0x73 | — | CBGR 검증을 동반한 가변 역참조 |
| `ChkRef` | 0x74 | — | 명시적 검증 가드 |
| `RefChecked` | 0x75 | 1 | 0 ns — 컴파일러가 안전성 증명 |
| `RefUnsafe` | 0x76 | 2 | 0 ns — unsafe, 사용자 보증 |
| `DropRef` | 0x77 | — | 참조 해제 (부기 작업) |

백엔드는 이러한 명령어를 로어링할 때 티어와 참조된 값의 주소를 반드시 보존해야 합니다. 필드에 대한 참조를 다른 함수로 전달할 때도 여전히 그 필드의 주소를 가리켜야 하며, 필드의 내용물이 주소를 대신할 수 없습니다. **[CBGR 내부 구조 → VBC 티어 옵코드](/ko/docs/architecture/cbgr-internals#vbc-tier-opcodes)**를 참고하십시오.

## 이스케이프 분석 승격 모델 {#escape-analysis-promotion-model}

컴파일러의 이스케이프 분석 모음(`verum_cbgr`)은 모든 참조를 네 가지 이스케이프 상태 중 하나로 분류합니다:

| 상태 | 의미 | 티어 결정 |
|-------|---------|---------------|
| `NoEscape` | 참조가 지역에 머무름이 증명됨 | → Tier 1 (`RefChecked`) |
| `MayEscape` | 결론을 내릴 수 없음 | → Tier 0 (`Ref`) |
| `Escapes` | 힙 위치에 저장되거나 반환되는 등 탈출함 | → Tier 0 (`Ref`) |
| `Unknown` | 분석 실패 | → Tier 0 (`Ref`, 보수적 선택) |

`NoEscape`만이 승격 자격을 얻습니다. 단순한 분석으로 결론을 내릴 수 없는 경우 SMT 에일리어스 분석(`smt_alias_verification.rs`)이 호출됩니다. 관용적 코드에서의 일반적인 승격률은 60–95%입니다.

## 실전 예제 — 세 가지 티어 모두 사용하기 {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Tier 0 (&T): 참조 `data`가 Logger로 탈출할 가능성이 있음
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Tier 1 (&checked): 컴파일러가 `record`가 루프 본문을
        // 탈출할 수 없음을 증명함. 여기서는 CBGR 오버헤드가 없음.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Tier 2 (&unsafe): 메모리 매핑 버퍼를 가리키는 원시 포인터.
    // 호출자가 mmap 가드를 보유하고 있으므로 버퍼가 이 호출보다
    // 오래 산다는 것을 알고 있음.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## 참고 자료 {#see-also}

- **[메모리 모델](/ko/docs/language/memory-model)** — 소유권, 가변성, 소멸(drop), 할당자 내부 구조.
- **[CBGR](/ko/docs/language/cbgr)** — 세대 검사가 동작하는 방식.
- **[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)** — 헤더 레이아웃, 8-권한-비트 시스템, 컴파일 타임 분석 모음.
- **[쿡북 → 참조](/ko/docs/cookbook/references)** — 실무에서 각 티어를 언제 사용해야 하는지 안내.
