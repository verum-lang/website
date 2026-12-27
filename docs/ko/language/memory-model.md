---
sidebar_position: 10
title: "메모리 모델"
description: "Verum의 메모리 모델 — 값 복사 기본값, 선택적 아핀 및 선형 소유권, 3단계 CBGR 참조, 값 복사 시맨틱스 및 할당자 아키텍처를 설명합니다."
locale: "ko"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/ko/docs/language/memory-model"
---

# 메모리 모델 {#memory-model}

Verum의 메모리 모델은 하나의 질문을 중심으로 설계되었습니다: **첫날부터 수명(lifetime) 씨름 없이 어떻게 보장된 메모리 안전성을 얻을 수 있을까요?**

## 첫날부터 익히는 멘탈 모델 {#the-day-1-mental-model}

세 가지 규칙이 여러분이 작성하는 거의 모든 Verum 프로그램을 다룹니다:

1. **일반 값은 값으로 복사됩니다.** 숫자, 레코드(`Point`), `List<T>`, `Text`는 무제한(unrestricted)입니다. `let b = a`를 대입하거나 함수에 `a`를 전달해도 독립적으로 소유된 저장소를 가진 `a`가 그대로 보존됩니다. 일상적인 코드를 작성하기 위해 대여 검사기와 싸울 필요가 없습니다.
2. **힙 및 단일 사용 소유권은 명시적이며 선택적(opt-in)입니다.** 고유 힙 할당에는 `Heap<T>`를, 원자적으로 참조 카운팅되는 공유 소유권에는 `Shared<T>`를 사용하며, 리소스(파일 디스크립터, 소켓, 트랜잭션)가 복제되거나 조용히 폐기되어서는 안 될 때는 `type affine` / `type linear`를 사용합니다.
3. **참조는 세 가지 계층으로 나뉩니다.** 기본값은 `&T`(Tier 0, CBGR(권한 기반 세대 참조) 세대 검사, 목표 예산 `< 15 ns`, 수명 어노테이션 불필요)입니다. 이스케이프 분석은 이스케이프하지 않는 참조를 자동으로 `&checked T`(Tier 1, `0 ns`)로 승격시킵니다. `&unsafe T`(Tier 2, `0 ns`)는 `unsafe` 코드 내부에서의 수동 안전성 증명용으로 남겨 둡니다.

```verum
type Point is { x: Float, y: Float };          // 무제한: 값 복사
type affine FileHandle is { fd: Int };         // 선택적: 이동 전용 리소스

fn distance_sq(p: &Point) -> Float {           // Tier 0 대여 (&T) — 이스케이프하지 않으면 승격됨
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // 값 복사: a와 b는 독립적임
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b는 영향을 받지 않음

    let d = distance_sq(&b);                   // 복사 없이 대여
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // 고유 힙 소유자
    let shared: Shared<Point> = Shared.new(a); // 원자적 참조 카운팅 소유자
    let shared2 = shared.clone();              // 동일한 할당을 공유
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

이 세 가지 기둥 뒤에 있는 저수준 VBC(Verum 바이트코드)/LLVM 규칙에 대해서는 **[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)** 및 **[값 복사 계약](/ko/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**을 참조하십시오.

## 소유권과 값 {#ownership-and-values}

값 복사, 값 대여, 리소스 이전은 서로 다른 계약을 따릅니다. `Heap<T>`는 할당에 대한 고유 소유권을 선언하고, `Shared<T>`는 동일한 할당에 대한 여러 소유 핸들을 제공합니다. 참조는 접근 권한을 대여할 뿐 복사될 때 소유자가 되지 않습니다.

### 복사 깊이 {#copy-depth}

**[값 복사 계약](/ko/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**은 선언된 소유권을 따릅니다. 지원되는 타입 지정 복사는 명시적 대여와 공유를 보존하면서 소유된 구성 요소를 복제합니다:

| 복사되는 값 | 복사 깊이 계약 |
|-------------|----------------|
| 스칼라 또는 불변 텍스트 | 값을 보존합니다. |
| 레코드, 배리언트 또는 튜플 | 독립적인 저장소를 가지며, 소유된 필드는 각 선언에 따라 복사됩니다. |
| 고정 배열 | 독립적인 요소를 가지며, 각 요소는 선언된 타입에 따라 복사됩니다. |
| 지원되는 컬렉션 저장소(`List<T>`, `Map<K, V>`, `Deque<T>`) | 초기화된 소유 요소의 복사본을 포함한 독립적인 백킹 저장소. |
| 참조(`&T`, `&mut T`, …) | 동일한 피참조 대상에 대한 또 다른 참조; 복사해도 피참조 대상의 수명이 연장되지 않습니다. |
| `Shared<T>` | 강한 참조 카운트 증가와 함께 동일한 할당을 가리키는 또 다른 소유 핸들. |

예를 들어, 복사된 레코드는 중첩된 레코드를 독립적으로 소유합니다:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

`P.Output`으로 선언된 소유 필드는 `P`에 대해 선택된 구현으로부터 복사 및 정리 규칙을 가져옵니다. `Output`이 레코드인 경우 감싸는 값이 복사될 때 해당 필드는 독립적인 저장소를 얻습니다. `Output`이 아핀(affine)인 경우 감싸는 값도 이전(transfer)을 필요로 합니다. 연관 타입 정보가 누락되었거나 모호하면 런타임이 복사를 승인할 수 없습니다.

참조 필드나 공유 핸들은 명시적인 공유 경계를 유지합니다. 따라서 임의의 객체 그래프를 복사하는 것은 깊이 격리된 스냅샷이 아닙니다. 런타임은 소유 저장소를 통한 순환을 거부하고 작업 및 할당 제한을 강제합니다. 임의의 원시 포인터를 순회하거나 누락된 소유권 선언을 조용히 수락하지 않습니다.

단일 사용 리소스는 해당 타입의 **[아핀 또는 선형 규칙](/ko/docs/language/linearity)**을 따릅니다. 이러한 규칙은 배타적 리소스를 복제하거나 두 번째 소멸 의무를 생성하는 것을 허용하지 않습니다. 지원되는 소스 경계와 현재 제한 사항은 [아래](#move-vs-copy)에 설명되어 있습니다.

## 참조: 세 가지 계층 {#references-the-three-tiers}

### `&T` — 관리형 (Tier 0, 기본값) {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **개요**: CBGR로 검사되는 참조입니다.
- **크기**: 크기 지정 타입(sized type)의 경우 16바이트(`ThinRef<T>`), 크기 미지정 타입(슬라이스, `dyn`) 및 내부 대여의 경우 32바이트(`FatRef<T>`).
- **목표 비용**: 역참조당 세대/에포크 검증 1회, 설계 예산 `< 15 ns`(이스케이프 분석이 Tier 1로 승격할 때마다 `0 ns`로 생략됨).
- **안전성**: 해제 후 사용(use-after-free) 및 이중 해제(double-free)가 런타임에 감지됩니다.

이것이 기본값입니다. 먼저 `&T`를 사용하고 컴파일러가 이스케이프하지 않는 참조를 자동으로 승격하도록 하십시오.

### `&checked T` — 컴파일러 검증, 제로 비용 (Tier 1) {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **개요**: 댕글링(dangling)될 수 없음을 컴파일러가 정적으로 증명한 참조입니다.
- **크기**: 8바이트(포인터 너비).
- **런타임 비용**: `0 ns`.
- **획득 방법**: 이스케이프 분석이 안전성을 증명할 수 있는 모든 곳에서 `&T`를 `&checked T`로 자동 승격합니다. 컴파일러가 해당 증명을 강제하거나 코드를 거부하도록 하려면 `&checked T`를 명시적으로 작성할 수도 있습니다.

### `&unsafe T` — 비검사, 제로 비용 (Tier 2) {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **개요**: 수동 안전성 증명으로 뒷받침되는 비검사 참조입니다.
- **크기**: 8바이트.
- **런타임 비용**: `0 ns`.
- **안전성**: 프로그래머가 보장하며, 역참조에는 `unsafe` 블록이 필요합니다.

이스케이프 분석 범위 밖의 이유로 불변성이 유지되는 FFI, 할당자 및 내부 루프에 사용됩니다.

### 계층 선택하기 {#choosing-a-tier}

```text
기본 안전:           &T 사용
속도 중요:           &T 사용 후 이스케이프 분석이 &checked T로 승격하도록 함 (또는 고정하려면 &checked T 작성)
FFI / 수동 증명:     unsafe 내부에서 // SAFETY: 주석과 함께 &unsafe T 사용
```

전체 계층 강제 변환(coercion) 규칙, VBC 연산 코드 및 이스케이프 분석 세부 정보는 **[참조](/ko/docs/language/references)** 및 **[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)**를 참조하십시오.

## 가변성 {#mutability}

참조는 기본적으로 불변입니다. 가변 배리언트는 다음과 같습니다:

```verum
&mut T            // 가변 관리형 참조 (Tier 0)
&checked mut T    // 가변 검사 참조 (Tier 1)
&unsafe mut T     // 가변 비검사 참조 (Tier 2)
```

**별칭(Aliasing) 규칙**:

- 여러 `&T` 참조는 공존할 수 있으며 읽기는 자유롭게 공유 가능합니다.
- `&mut T` 참조는 배타적이며, 이 참조가 존재하는 동안에는 동일한 값에 대한 다른 참조가 존재할 수 없습니다.

이는 별칭 요구 사항입니다. 세대 검사는 검증하는 접근에 대한 생존성(liveness)을 확립할 뿐, 그 자체로 배타적 접근이나 올바른 리소스 정리를 확립하지는 않습니다. 현재 수명 제한 사항은 **[참조 → 리소스 수명](/ko/docs/language/references#resource-lifetime)**을 참조하십시오.

## 원시 포인터 {#raw-pointers}

```verum
*const T        // 불변 원시 포인터
*mut T          // 가변 원시 포인터
*volatile T     // volatile 읽기 (MMIO)
*volatile mut T // volatile 쓰기 (MMIO)
```

원시 포인터는 크기 메타데이터도, 수명도, 세대 검사도 없는 순수한 주소입니다. `extern "C"` 및 `ffi` 블록을 통해 C와 상호 운용되며 역참조에는 `unsafe`가 필요합니다.

헬퍼가 반환한 요소 포인터는 레코드 배열에서의 위치를 유지합니다. 다중 필드 레코드 `Reading`의 경우 `*mut Reading`을 통해 필드를 읽거나 쓰면 선택된 요소의 해당 필드에 도달하며, `*const Reading`을 사용하면 필드를 읽을 수 있습니다.

macOS 네이티브 빌드에서 제네릭 `ptr_write`는 대상이 `base.offset(i)`에서 온 경우 다중 필드 레코드를 부분적으로만 초기화된 상태로 남길 수 있습니다. 할당된 요소에 대한 개별 필드 대입은 두 실행 계층 모두에서 레코드를 안정적으로 초기화합니다.

## 힙 할당 {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // 원자적 참조 카운트 증가
```

- **`Heap<T>`** — 고유한 소유 힙 할당.
- **`Shared<T>`** — 원자적으로 참조 카운팅되고 CBGR로 추적되는 공유 할당.

`Heap<T>`와 `Shared<T>` 모두 VBC 인터프리터와 네이티브 AOT 실행 전반에서 동작합니다.

## 드롭과 소멸자 {#drops-and-destructors}

`Drop` 프로토콜은 소유 값에 대한 정리를 정의합니다:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

올바른 리소스 소유권에 따라 어느 스코프 또는 소비 호출이 정리를 담당하는지가 결정됩니다. 값을 복사하거나 인수를 값으로 전달하는 것 자체만으로는 독립적인 소멸자를 가진 새로운 소유자가 성립하지 않습니다. 바이트코드 컴파일러는 증명된 직접 지역 변수(direct local)와 지원되는 새 집합체 생성자(fresh aggregate constructor)로부터의 명시적 아핀 반환을 지원합니다. 함수나 메서드 인수로의 소유권 이전은 그 결과에 대한 소유권을 증명하지 않으므로, 리소스를 담은 결과 생성자가 확립될 때까지 다른 생성자 내부를 포함하여 해당 결과를 반환하는 것은 거부됩니다. 호출자가 나머지 지역 변수를 정리하는 동안에도 무제한 결과는 계속 반환할 수 있습니다. 지연되거나 이스케이프하는 정리 역시 이러한 반환 경로를 제한합니다. 일반적인 네이티브 소유 객체 소멸은 계속 **[리소스 수명 제한 사항](/ko/docs/language/references#resource-lifetime)**의 적용을 받습니다.

## 이동 대 복사 {#move-vs-copy}

일반 복사 가능 값의 경우 명명된 위치(named place)에서 지원되는 복사를 수행하면 원본이 그대로 사용 가능한 상태로 남습니다. 즉 `let b = a`는 `b`에 자체 외부 값을 부여합니다. 새로운 임시 값(fresh temporary)은 추가 복사 없이 직접 이전됩니다. 이 구분은 `Copy` 프로토콜 및 `affine` 또는 `linear` 리소스 이전과 별개이며, `Copy`가 없다고 해서 모든 대입이나 인수가 자동으로 소유권을 이동시키는 것은 아닙니다.

가변 참조를 통해 대입하면 호출자 슬롯의 값이 교체됩니다. `*slot = next`에서 교체는 이전 소유자의 소멸자가 실행되기 전에 가시화되며, 새 소유자는 자신의 수명이 끝날 때 소멸됩니다. 이는 다른 함수가 참조를 전달할 때도 동일하게 적용됩니다. 살아 있는 `linear` 값을 덮어쓰면 미해결 의무가 소실되므로, 검사기는 필드를 통한 경우를 포함하여 해당 대입을 거부합니다.

명시적 `.clone()`은 선택된 타입의 복제 계약을 따릅니다. 선언된 `clone` 메서드가 없는 일반 레코드의 경우 검사기는 VM이 외부 레코드를 복사하도록 허용하기 전에 필드 타입을 검사합니다. 배타적 참조, 아핀 리소스 또는 쓰기 가능한 저장소를 가진 중첩 레코드는 이러한 암묵적 복제를 막습니다. 중첩 값에 독립적인 소유자를 부여하려면 외부 값을 구성하고 소유 필드를 복사하는 `clone` 메서드를 정의하십시오. 가변 수신자(mutable receiver)를 가진 선언된 메서드는 배타적 접근을 요구합니다. 필드별 복제는 여전히 명시적 공유 경계를 보존합니다. 즉 `Shared<T>`를 복제하면 동일한 셀이 유지되고, 참조를 복제하면 동일한 피참조 대상이 유지됩니다. 별도의 파생 생성기 규칙은 **[파생 → Clone](/ko/docs/language/meta/derives#clone)**을 참조하십시오.

완전한 매개변수 선언을 갖춘 동기 소스 호출은 인수 경계에서 소유자를 확립합니다. 복사 가능한 위치는 선언된 값 복사를 통해 호출자의 소유자를 유지하고, 아핀 값은 소유권을 이전하며, 새 임시 값은 직접 전달됩니다. 불변 및 가변 값 매개변수는 모두 반환 시 정리됩니다. 반환된 매개변수는 자신의 의무를 유지하는 반면, 반환된 필드나 요소는 감싸는 매개변수가 정리되기 전에 복사됩니다. 참조와 원시 주소는 피참조 대상의 소유권을 이전하지 않습니다.

인터프리터는 레코드와 배리언트에 저장된 것을 포함하여 함수와 빈 클로저를 복사할 때 실제 생성자(producer), 시맨틱 시그니처 및 활성 환경 영수증(live environment receipt)을 검사한 후에만 복사하며, 함수 타입만으로는 충분하지 않습니다. 네이티브 지역 복사 및 호출 역시 정확한 빈 환경 생성자를 요구하며, 레지스터 덮어쓰기, 제어 흐름 합류 및 이 정보를 무효화하는 중간 연산은 이를 재사용할 수 없습니다. 클로저 본문은 생성된 이름과 무관하게 자신의 환경과 사용자 매개변수를 명시적으로 선언합니다.

**구현 제한:** 런타임이 가로채는 일부 컬렉션 인수 및 반복 초기화 경로는 여전히 구형 복사 생성자를 사용합니다. 네이티브 집합체 내부에서 호출 가능 객체(callable)를 복사하는 것은 페이로드가 아직 필요한 생성자 증거를 유지하지 못하므로 여전히 지원되지 않습니다. 소유권 수명 주기가 증명되지 않은 캡처된 호출 가능 환경은 복사 및 소유 매개변수 정리 중에 거부됩니다. 네이티브 호출 가능 객체 정리는 여전히 환경 소유권 영수증을 필요로 합니다. 호환되지 않는 아카이브 호출 규약은 선택된 본문이 실행되기 전에 거부되며, 선언만으로는 정리를 보증하지 않습니다. 이러한 경계는 모든 컬렉션 API, 클로저 수명 주기 또는 네이티브 소멸을 인증하지는 않습니다.

매개변수 정리가 참조 수명을 증명하지도 않습니다. 검사기는 호출자 소유 상태에 저장된 값 전달 매개변수에 대한 참조를 수락할 수 있지만, 이것이 매개변수의 수명을 연장하지는 않습니다. 스냅샷 격리를 약속하는 API는 참조, 공유 핸들 및 가변 중첩 구성 요소가 어떻게 처리되는지 명시해야 하며, 범용 `.clone()`이나 성공적인 외부 복사만으로는 그러한 약속이 성립하지 않습니다.

VBC 및 LLVM 전반에 걸친 전체 로워링 사양은 **[값 복사 계약](/ko/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** 및 **[반환 참조 계약](/ko/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**을 참조하십시오.

## 요약 {#summary}

| 개념 | 구문 | 소유권 / 런타임 비용 |
|------|------|----------------------|
| 일반 값 | `let b = a;` | 값 복사 (독립적인 소유 저장소) |
| 아핀 / 선형 타입 | `type affine T`, `type linear T` | 컴파일 타임 이동 전용 / 필수 소비 (`0 ns`) |
| 관리형 참조 (Tier 0) | `&T`, `&mut T` | `< 15 ns` CBGR 검사 목표 (승격 시 `0 ns`) |
| 검사 참조 (Tier 1) | `&checked T`, `&checked mut T` | `0 ns` (컴파일러가 안전성 증명) |
| 비검사 참조 (Tier 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (`unsafe` 내부에서 수동 증명) |
| 원시 포인터 | `*const T`, `*mut T` | `0 ns`, `unsafe` 필요 |
| 고유 힙 할당 | `Heap<T>` | 힙 할당 1회 + CBGR 헤더 |
| 공유 힙 핸들 | `Shared<T>` | 힙 할당 1회 + 원자적 참조 카운트 |

## 할당 내부 구조 {#allocation-internals}

네이티브 할당 설계는 `Heap<T>`, `Shared<T>` 및 컬렉션 백킹 저장소를 위해 세 가지 계층적 규모를 갖춘 **mimalloc에서 영감을 받은 할당자**를 사용합니다. 생성된 AOT 할당은 **[libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture)**(Linux/FreeBSD에서는 직접 OS 시스템 콜, macOS에서는 `libSystem`, Windows에서는 `kernel32`/`ntdll`)를 따릅니다. 호스트 인터프리터는 동일한 값 및 수명 시맨틱스를 유지하면서 호스트 라이브러리를 사용할 수 있습니다. 아래 구조는 안정적인 표현 ABI라기보다는 할당 모델을 설명합니다.

### 3단계 계층 구조 {#three-tier-hierarchy}

```text
Heap (thread-local)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — 스레드별이며 TLS 컨텍스트 슬롯에 저장됩니다. 73개의 페이지 큐와 ≤ 1 KiB 할당을 위한 직접 접근 배열을 소유합니다. 빠른 경로에는 잠금이 없습니다.
- **Segment** — 단일 `mmap`(Linux) / `mach_vm_allocate`(macOS) / `VirtualAlloc`(Windows)으로 뒷받침되는 32 MiB 청크입니다. 512 × 64 KiB 슬라이스 중 어느 것이 커밋되었고 어느 것이 퍼징 예정인지 추적합니다.
- **Page** — 페이지당 단일 크기 클래스를 가집니다. 스레드 로컬(`free`), 지연 로컬(`local_free`) 및 스레드 간(`xthread_free`, 원자적)의 세 가지 자유 목록(free list)을 가집니다.

### 73개 크기 클래스 (옥타브당 4개 서브 빈) {#73-size-classes-12-5-spacing}

| 범위             | 클래스 | 간격 |
|------------------|--------|------|
| 8 – 64 B         | 8      | 정확한 8바이트 빈 |
| 80 – 1 024 B     | 16     | 로그 스케일, 옥타브당 4개 빈 |
| 1 280 B – 64 KiB | 24     | 로그 스케일, 옥타브당 4개 빈 |
| 80 KiB – 4 MiB   | 24     | 로그 스케일, 옥타브당 4개 빈 |
| 5 MiB            | 1      | 최상위 일반 빈 (`5 242 880` B) |
| > 5 MiB          | —      | `huge` 빈 — 전용 세그먼트 |

할당 클래스:

| 클래스 | 크기     | 페이지 크기 |
|--------|----------|-------------|
| small  | ≤ 8 KiB  | 64 KiB |
| medium | ≤ 64 KiB | 512 KiB |
| large  | ≤ 5 MiB  | 전용 |
| huge   | > 5 MiB  | 전용 세그먼트 |

### 빠른 경로 (약 7개 명령어) {#fast-path-7-instructions}

작은 할당의 시퀀스는 TLS에서 `CURRENT_HEAP`을 로드하고, 워드 크기로 직접 접근 배열을 색인하고, 스레드 로컬 자유 목록의 헤드를 꺼낸 다음 `used`를 증가시키는 것입니다. 원자적 연산도, 잠금도, 시스템 콜도 없습니다.

### 스레드 간 해제 {#cross-thread-frees}

소유 스레드가 현재 스레드가 아닌 블록을 해제할 때는 단일 CAS로 블록을 `page.xthread_free`에 푸시합니다. 소유 스레드는 다음에 해당 페이지에서 할당할 때 그 목록을 지연 비우기(drain)합니다. 이를 통해 매 해제마다 캐시 라인을 왕복시키지 않고도 해제 경로를 대칭으로 유지합니다.

### 세그먼트 포기 {#segment-abandonment}

스레드가 종료되면 해당 세그먼트는 즉시 해제되지 않고 **포기(abandoned)**되며 `thread_id`가 0으로 설정됩니다. 포기된 세그먼트의 블록을 할당 해제하는 다른 스레드는 CAS로 소유권을 획득하여 세그먼트의 활성 페이지를 자신의 힙으로 회수할 수 있습니다.

### 지연 퍼징 {#lazy-purging}

페이지가 비면 해당 슬라이스는 타임스탬프와 함께 `purge_mask`에 추가됩니다. 10 ms 유예 기간이 경과하면 퍼지 패스가 `madvise(MADV_FREE)`(Linux), `MADV_FREE`(macOS) 또는 `VirtualFree(MEM_DECOMMIT)`(Windows)를 호출하여 일시적인 할당 급증 중에도 워킹 셋 메모리를 상주 상태로 유지합니다.

### CBGR 통합 {#cbgr-integration}

할당은 `(ptr, generation, epoch)` 삼중항을 반환합니다:

- **`ptr`**은 슬롯을 식별합니다.
- **`generation`**은 페이지의 기본 세대에 블록의 세대 카운터를 더한 값입니다.
- **`epoch`**는 페이지가 초기화될 때 저장된 에포크입니다(전용 거대 할당은 세그먼트 헤더의 세대와 에포크를 사용함).

`ThinRef<T>`는 16바이트에 `(ptr, generation, epoch_caps)`를 저장합니다(`FatRef<T>`는 크기 미지정 및 내부 참조용으로 32바이트임). 역참조 시 검증 경로는 할당 헤더의 결합된 `generation` 및 `epoch` 워드를 원자적으로 로드하고 둘 중 하나라도 증가했으면 트랩을 발생시킵니다. 블록을 해제하면 슬롯 세대가 증가하므로 남아 있는 모든 참조가 다음 역참조 시 불일치를 감지합니다.

### 성능 목표 {#performance-targets}

| 연산                           | 목표 예산 |
|--------------------------------|-----------|
| 작은 할당, 핫 경로             | `< 20 ns` |
| 작은 할당, 콜드 (새 페이지)    | `< 100 ns` |
| 큰 할당                        | `< 5 µs` |
| 스레드 로컬 해제               | `< 15 ns` |
| 스레드 간 해제                 | `< 50 ns` |
| CBGR 역참조 검증               | `< 15 ns` (`&checked T`로 승격 시 `0 ns`) |
| 메모리 오버헤드                | `< 5 %` |

확장성: 스레드 로컬 빠른 경로는 최대 약 32코어까지 경합 없이 실행되며, 그 이상에서는 포기된 세그먼트 회수가 지배적입니다.

## 참고 항목 {#see-also}

- **[멘탈 모델 및 로제타 스톤](/ko/docs/getting-started/mental-model)** — 한눈에 보는 값 복사 기본값과 3단계 참조.
- **[참조](/ko/docs/language/references)** 및 **[CBGR](/ko/docs/language/cbgr)** — 사용자 대상 참조 및 CBGR 가이드.
- **[선형성](/ko/docs/language/linearity)** — `affine` 및 `linear` 부분 구조(substructural) 리소스 타입.
- **[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)** — 헤더, 권한(capability) 비트, 이스케이프 분석 패스 및 VBC 연산 코드.
- **[내장 함수, 값 복사 및 ABI 계약](/ko/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — VBC/LLVM 값 복사 및 반환 참조 계약.
- **[런타임 계층 → 메모리 비용](/ko/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — 런타임 계층 전반의 할당자 비용 산정.
