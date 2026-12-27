---
sidebar_position: 2
title: 의미론적 정직성
description: "타입은 값이 어떻게 저장되는지가 아니라 무엇을 의미하는지를 명명합니다."
locale: "ko"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/ko/docs/foundations/semantic-honesty"
---

# 의미론적 정직성 {#semantic-honesty}

> 타입 이름은 값이 **어떻게 저장되는지**가 아니라 **무엇을 의미하는지**에 대한 약속입니다.

일관되게 적용된 이 단 하나의 규칙이 Verum 코드가 지금과 같은 모습으로 읽히는 이유이며, 언어의 [엔지니어링 원칙](/ko/docs/foundations/principles) 중 두 번째 원칙입니다. 이 문서는 이 원칙이 무엇을 의미하고, 어떤 비용이 따르며, 무엇을 금지하는지 설명합니다.

## 빠른 시작 {#quick-start}

실행 가능한 코드 조각을 통해 Verum의 의미론적 어휘(`Text`, `List`, `Map`, `Maybe`)를 직접 경험해 보십시오:

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## 구현 방식 중심 이름의 문제점 {#the-problem-with-operational-names}

대부분의 시스템 언어에서 기본 컬렉션은 `Vec<T>`(Rust), `vector<T>`(C++), 또는 `ArrayList<T>`(Java)라고 불립니다. 이 이름은 메모리 레이아웃, 즉 연속된 저장 공간을 가진 가변 크기 배열을 설명합니다.

하지만 API의 소비자는 레이아웃에 거의 관심이 없습니다. 소비자가 신경 쓰는 것은 다음과 같습니다:

- 순서가 있다는 것;
- 분할 상환(amortised) O(1)로 끝에 추가할 수 있다는 것;
- O(1)로 인덱싱할 수 있다는 것.

저장 공간이 연속적인지, 기하급수적 증가 전략을 쓰는지, 힙 할당을 하는지는 소비자의 관심사가 아닙니다. 그것들은 구현 선택일 뿐입니다.

이름이 곧 *구현*이 되면 세 가지 비용이 누적됩니다:

1. **리팩터링이 이름 변경으로 번짐.** 이제 앞쪽에도 추가해야 해서 `Vec`을 `VecDeque`로 바꾸면, 단지 순서가 있다는 점에만 의존하던 모든 호출 지점까지 전부 고쳐야 합니다.
2. **누수되는 공개 API.** `fn process(xs: &Vec<Int>)` 같은 함수 시그니처는 본문이 버퍼 기하구조나 용량(capacity)에 전혀 의존하지 않는데도 호출자가 대안적 저장 구조를 전달하는 것을 금지합니다.
3. **문서화 의미의 변질.** 타입 이름이 동작 보장이 아니라 미세 최적화 힌트가 되어 버립니다. 읽는 사람은 `HashMap`이 평균 O(1) 때문에 선택된 것인지, 아니면 프로그래머가 아는 맵 타입이 그것뿐이라서 선택된 것인지 알 수 없게 됩니다.

이름이 곧 *의미*일 때 구현은 자유롭게 진화할 수 있으며, 실제로 그렇게 됩니다.

## Verum의 명명 방식 {#how-verum-names-things}

| 개념 | 타입 | 피한 구현 중심 이름 |
|---|---|---|
| 순서가 있는 컬렉션 | `List<T>` | `Vec`, `ArrayList` |
| 키-값 매핑 | `Map<K, V>` | `HashMap`, `Dict` |
| 순서 없는 컬렉션 | `Set<T>` | `HashSet` |
| 정렬된 매핑 | `BTreeMap<K, V>` | `TreeMap` |
| 양방향 큐 | `Deque<T>` | `VecDeque` |
| 우선순위 큐 | `BinaryHeap<T>` | `PriorityQueue` |
| UTF-8 텍스트 | `Text` | `String`, `str` |
| 소유된 힙 할당 | `Heap<T>` | `Box` |
| 원자적 참조 카운팅 할당 | `Shared<T>` | `Arc`, `Rc`, `shared_ptr` |
| 선택적 값 | `Maybe<T>` | `Option`, `Optional` |
| 실패 가능한 결과 | `Result<T, E>` | — |
| 내부 가변성 셀 | `Cell<T>`, `RefCell<T>` | — |
| 관리되는 스코프 참조 | `&T` | `*const T`, `*mut T` |
| 원시 바이트 버퍼 원소 | `Byte`, `Bytes` | `u8`, `Vec<u8>` |

### 까다로운 사례 {#the-tough-cases}

위 표의 몇몇 이름은 *여전히* 구현의 색채를 띠고 있습니다:

- `BTreeMap<K, V>` — "B-트리"는 구체적인 자료구조입니다.
- `BinaryHeap<T>` — "이진 힙"은 구체적인 자료구조입니다.
- `Shared<T>` — 단일 원자적 참조 카운팅 핸들(`core.base.memory`)입니다. "Shared"라는 단어는 `Arc` / `Rc`로 나뉜 어휘를 노출하지 않으면서 스레드 간 공유 소유권을 명명하며, `Weak<T>`는 비소유 핸들을 명명합니다.
- `Cell<T>`와 `RefCell<T>` — `core.base.cell`은 `OnceCell<T>` 및 `LazyCell<T>`와 함께, 값 교체 방식의 내부 가변성(`Cell<T>`)과 동적 대여 검사 방식의 내부 가변성(`RefCell<T>`) 사이의 친숙한 구분을 유지합니다.

이 규칙은 "자료구조를 절대 언급하지 말라"보다 유연합니다. 규칙의 본질은 *합리적으로 바뀔 수 있는 구현 세부 사항을 이름에 고정하지 말라*는 것입니다. `Map<K, V>`의 경우 모든 공개 시그니처의 이름을 바꾸지 않고도 내부 해시 테이블 전략을 발전시킬 수 있으므로 이름이 그대로 유지됩니다. 반면 `BTreeMap<K, V>`에서는 "B-트리"가 핵심 기반입니다 — 사용자는 정렬된 순회, 로그 시간 범위 질의, 캐시 동작 때문에 B-트리를 선택한 것입니다. 이를 단순히 `OrderedMap`이라고 부르면 그 선택을 이끈 알고리즘적 계약이 가려지게 됩니다.

### `Heap` vs `Box` {#heap-vs-box}

`Heap<T>`는 힙에 대한 소유된 할당입니다. 그 이름은 정직합니다: *값이 힙에 존재한다*는 뜻입니다. 스마트 포인터인 척하지도 않고, 마법 같은 방식으로 대여 검사기에 참여한다고 주장하지도 않습니다. 그것은 그저 값을 힙에 살려 두는 대상입니다.

`Box<T>`도 의미론은 같지만, 이 이름을 사용하는 언어들에서 `Box`는 배치가 아니라 저장 형태(*상자*)를 내세웁니다. Verum이 `Heap<T>`를 선호하는 이유는 언어의 나머지 부분이 라이프타임 — 즉 값이 *어디에* 존재하는지 — 을 말하는 반면, `Box`는 레이아웃을 말하기 때문입니다.

## 매일 체감할 수 있는 결과 {#consequences-you-feel-every-day}

### 더 명확한 테스트 {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

이 코드는 기저 메모리를 어떻게 배치하는지에 대해 아무 말도 하지 않습니다. 목(mock), 속성 생성기, 테스트 픽스처가 할당자나 버퍼 전략이 아닌 의미론적 계약을 중심으로 자유롭게 합성됩니다.

### 더 간결한 문서화 {#documentation-is-shorter}

API 문서가 자연스러운 산문처럼 읽힙니다. "사용자 목록(list)을 반환합니다"는 정확하면서도 정밀합니다. `List<T>`에 대한 문서가 "`T` 원소들의 소유되고, 크기 조절 가능하며, 연속적이고, 힙에 할당된 버퍼"로 시작할 필요가 없습니다 — Verum의 `List<T>`는 그저 `T`의 리스트이며, 그것이 전부이기 때문입니다.

### 국소적인 리팩터링 {#refactoring-is-local}

이제 O(1) 앞쪽 추가가 필요해져서 내부의 `List`를 `Deque`로 바꾸더라도, 정의부와 큐 의미론에 의존하는 코드만 수정하면 됩니다. 반복(iteration)만 수행하는 코드는 바뀌지 않습니다.

### 더 쉬워진 검증 {#verification-is-easier}

정제 술어는 버퍼 기하구조가 아니라 `self.is_sorted()`, `self.len() > 0` 같은 논리적 속성을 다룹니다. 검증 엔진은 `Vec<T, A: Allocator>`보다 `List<T>`를 훨씬 쉽게 추론합니다. `Allocator` 매개변수는 논리적 정보를 전혀 담고 있지 않으며, 오직 언어가 모든 컬렉션 시그니처에 이를 노출하기로 결정했기 때문에 존재할 뿐입니다.

### 타깃 간 표현 자유도 {#representation-freedom-across-targets}

사용자 코드가 고정된 저장 메커니즘 대신 의미론적 계약으로 `List<T>`와 `Map<K, V>`를 명명하기 때문에, 표준 라이브러리 구현체와 타깃 프로파일은 호출자 시그니처를 깨뜨리지 않고도 내부 표현과 할당자 백엔드를 조율할 수 있습니다. 이러한 자유는 *사용자가 불필요한 레이아웃 약속을 코드에 적지 않았기에* 비로소 존재합니다.

## 탈출구 {#the-escape-hatches}

FFI 경계, 캐시 지역성 미세 최적화, 특정 정렬(alignment) 등 진정으로 레이아웃이 중요할 때를 위해 Verum은 명시적인 탈출구를 제공합니다.

### 더 좁은 역량 계약 요청하기 {#request-a-narrower-capability-contract}

```verum
// Attenuate a resource or context type to the exact capabilities required:
type ReadOnlyDb is Database with [Read];
```

역량 감쇠는 역량 서브타이핑을 보존하면서 API가 수행할 수 있는 작업을 정확히 필요한 수준으로 좁힙니다. 더 넓은 역량 집합(예: `Database with [Read, Write]`)을 보유한 호출자는 `Database with [Read]`가 기대되는 곳에 이를 전달할 수 있습니다.

### 고정 배열이나 `@repr(C)` 레이아웃으로 내리기 {#drop-to-fixed-arrays-or-repr-c-layouts}

고정되고 패킹된 연속 레이아웃이 필요하거나 C ABI 경계를 넘어야 할 때는 레이아웃 결정을 명시적으로 드러냅니다:

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

`@repr(C)` 어트리뷰트와 원시 포인터 `*mut Byte`는 레이아웃 약속을 명시적으로 만듭니다. 이 타입은 의미론적 `List<Byte>`인 척하지 않습니다. 고정 크기 스택 배열(`[T; N]`)과 슬라이스(`&[T]`) 역시 레이아웃 자체가 계약의 일부일 때 연속 메모리를 직접 표현합니다.

### 성능을 위해 계층화된 참조 사용하기 {#use-a-tiered-reference-for-performance}

[3계층 참조 시스템](/ko/docs/language/references)은 런타임 참조 검사로부터 벗어나는 가장 일반적인 방법입니다. 이스케이프 분석으로 CBGR(권한 기반 세대 참조) 검사가 불필요함을 증명할 수 있을 때는 `&List<T>`를 `&checked List<T>`로 승격하고, 안전성 증명을 직접 책임질 때는 `&unsafe List<T>`로 승격할 수 있습니다.

## 의미론적 정직성이 의미하지 *않는* 것 {#what-semantic-honesty-is-not}

- "어디서도 구현을 언급하지 말라"는 뜻이 아닙니다. B-트리가 핵심인 곳에서는 B-트리를 언급합니다.
- "모든 곳에 추상 프로토콜을 사용하라"는 뜻도 아닙니다. 프로토콜은 더 약한 탈출구입니다 — 추상 컬렉션 프로토콜에 대해서만 제네릭한 함수는 컴파일 시간과 가독성 양쪽에서 비용을 치르는 경우가 많습니다. 구체적이고 의미론적으로 정직한 타입이 기본이며, 제네릭 프로토콜은 일반화를 위한 수단입니다.
- "사용자 코드에서 구현 중심 이름을 금지한다"는 뜻도 아닙니다. 프로그램에 실제로 SwissTable이 필요하다면 `SwissTable`이라고 부르시기 바랍니다. 이 규칙은 *표준 라이브러리의 공개 표면*에 적용됩니다.

## 우리가 지불하는 비용 {#what-we-pay-for}

의미론적 정직성은 공짜가 아닙니다. 구체적으로 다음과 같은 비용이 따릅니다:

- **표준 라이브러리의 명시적 프로토콜 연결.** `List<T>`는 `Index<Int>`, `IndexMut<Int>`, `Length`, `IntoIterator`, `FromIterator<T>`, `Extend<T>`를 구현하여, 제네릭 함수가 구체적인 저장 전략에 결합되지 않고 필요한 정확한 동작 속성에만 의존할 수 있게 합니다.
- **의미론적 타입과 FFI 레이아웃 타입 간의 명확한 분리.** C ABI 경계를 넘으려면 모든 표준 컬렉션이 C 호환 레이아웃을 갖는다고 가정하는 대신 명시적인 `@repr(C)` 레코드, 패킹된 `[Byte; N]` 배열, 또는 원시 포인터를 사용해야 합니다.
- **학습 비용.** `Vec` / `HashMap` / `Option`에 익숙한 학습자는 이름을 대응시키는 데 1~2분 정도를 쓰게 됩니다. 그 이후에는 원래 쓰던 언어보다 Verum 프로그램을 더 빠르게 읽게 됩니다.

이 트레이드오프는 의도적입니다. 표준 라이브러리 규율의 소폭 증가로 언어의 수명 전체에 걸친 사용자 코드의 불필요한 변경(churn)을 대폭 줄일 수 있기 때문입니다.

## 이 규칙이 적용되는 곳 {#where-the-rule-shows-up}

- **컬렉션** — [`stdlib/collections`](/ko/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **메모리** — [`stdlib/mem`](/ko/docs/stdlib/mem) (CBGR 참조 및 할당자) 및 [`stdlib/base`](/ko/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **텍스트** — [`stdlib/text`](/ko/docs/stdlib/text) (`String`이 아닌 `Text`).
- **오류 및 선택적 값** — [`stdlib/base`](/ko/docs/stdlib/base) (`Maybe`, `Result`, `Option` 없음).
- **할당** — [`cookbook/arenas`](/ko/docs/cookbook/arenas).

## 함께 보기 {#see-also}

- **[엔지니어링 원칙](/ko/docs/foundations/principles)** — 원칙 2.
- **[비교](/ko/docs/foundations/comparisons)** — Rust, Swift, Haskell과 나란히 놓았을 때의 모습.
- **[언어 개요](/ko/docs/language/overview)** — 타입 스택에서 의미론적 정직성이 차지하는 위치.
- **[`stdlib/collections`](/ko/docs/stdlib/collections)** — 컬렉션 카탈로그.
