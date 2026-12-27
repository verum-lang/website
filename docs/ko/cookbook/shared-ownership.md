---
title: "Shared<T>와 Weak<T>를 이용한 순환 참조 끊기"
description: "다중 소유자 힙, 참조 카운팅, 메모리 누수 없이 순환 참조 끊기."
locale: "ko"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/ko/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>`는 단일 소유권을 나타내며, `Shared<T>`는 원자적 참조 카운팅을 통한 다중 소유자를 나타냅니다. `Weak<T>`는 순환 참조를 끊는 데 사용합니다.

## 빠른 시작 {#quick-start}

단독으로 소유된 `Shared<Int>`를 `get_mut()`로 제자리에서 변경한 다음, 이를 복제하여 여러 핸들에 걸쳐 읽기 전용 소유권을 공유하고 `strong_count()`를 확인합니다:

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### `Shared`를 사용해야 하는 경우 {#when-to-reach-for-shared}

- 여러 태스크가 동일한 데이터를 필요로 할 때.
- 아무도 참조하지 않게 되면 데이터가 자동으로 해제되기를 원할 때.
- 단일 소유자를 강제할 수 없거나 강제하고 싶지 않을 때.

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // 강한 참조 카운트를 2로 증가
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

모든 복제본은 동일한 페이로드를 가리킵니다. 마지막 강한 소유자가 해제될 때 페이로드가 drop됩니다. 약한(weak) 핸들은 페이로드보다 오래 살아남을 수 있으며 참조 카운트용 할당을 유지합니다.

### `get_mut`을 통한 독점 접근 {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

공유 읽기에는 `borrow()`(또는 `get()`)를 사용하십시오. `get_mut()`을 통한 쓰기는 가변 핸들, 단 하나의 강한 소유자, 그리고 0개의 약한 핸들을 요구합니다. `is_unique()`는 강한 참조 카운트만 확인합니다.

내부적으로 `core/base/memory.vr`에서 `get_mut()`은 `strong_count == 1`을 확인하는 동안 compare-and-swap으로 약한 카운트 워드(`WEAK_COUNT_LOCKED`)에 원자적 잠금 상태를 획득하여 동시 `downgrade()` 호출과 직렬화합니다. `T: Clone`일 때 쓰기 시 복사(clone-on-write) 변경을 위해서는 `make_unique()`를 사용하고, 마지막 강한 소유자일 때 `T`를 밖으로 이동시키려면 `try_unwrap()`을 사용하십시오. 여러 태스크가 동시에 갱신하는 값에는 대신 원자적 카운터나 동기화된 컨테이너를 공유하십시오.

### `Weak` 없이는 순환 참조가 누수를 일으킴 {#cycles-leak-without-weak}

자식이 `Shared`를 통해 부모를 가리키면 ARC가 끊을 수 없는 참조 순환이 생깁니다:

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// 부모가 자식을 소유하고, 자식이 부모를 소유합니다. 어느 쪽 참조 카운트도 0이 되지 않습니다.
// 메모리가 누수됩니다.
```

### `Weak`로 순환 끊기 {#break-with-weak}

다음 선언 스케치는 소유하는 자식 간선과 약한 부모 링크를 보여줍니다:

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // 비소유 참조
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

공유 노드를 갱신하려면 명시적인 변경 API가 필요합니다. 위의 소유권 토폴로지는 복제된 핸들을 통한 변경을 유효하게 만들지 않으며, 원래의 강한 핸들이 살아 있는 동안에는 `clone().get_mut().unwrap()`으로 독점 접근을 확립할 수 없습니다.

- `s.downgrade() -> Weak<T>` — 비소유 핸들을 생성합니다.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — 대상이 아직 살아 있으면 `Some`을, 마지막 `Shared`가 drop되었으면 `None`을 반환합니다.
- `Weak`는 할당을 계속 살려두지 않으므로 `Shared` + `Weak`만 포함된 순환은 올바르게 해제됩니다.

### 전형적인 사례 {#typical-cases}

| 관계 | 패턴 |
|---|---|
| 트리(부모가 자식을 소유) | 부모는 `Shared`, 자식은 `Weak` 역포인터 |
| 옵저버(Observer) | 주체(subject)는 `List<Weak<Observer>>` 보관; 옵저버는 `Shared<Subject>` 보유(또는 미보유) |
| 로드된 값에 대한 약한 참조 캐시 | `Map<Key, Weak<Value>>` |
| 공유 노드가 있는 그래프 | `Shared<Mutex<GraphData>>` — 중앙 데이터 구조 사용으로 순환 자체를 회피 |

### 참조 카운트 조회 {#count-inspection}

```verum
let strong = s.strong_count();      // 현재 Shared 복제본 수
let weak = s.weak_count();          // 현재 Weak 복제본 수
```

### 스레드 안전성 {#thread-safety}

- `Shared<T>`는 `T: Send + Sync`일 때 `Send`이며 `Sync`입니다.
- 복제 / drop은 원자적입니다.
- **내부 가변성에는 여전히 동기화가 필요합니다** — 다중 태스크 쓰기에는 `Mutex<T>` / `RwLock<T>`로 감싸거나 원자적 타입(`AtomicInt`, `AtomicU64`, `AtomicBool`, `AtomicPtr<T>`)을 사용하십시오.

### 주의 사항 — 실수로 순환 참조 구성하기 {#pitfall-accidentally-constructing-a-cycle}

항상 *양방향*을 모두 점검하십시오: `Shared<Parent>`가 `List<Shared<Child>>`를 보유하고 `Shared<Child>`가 `Shared<Parent>`를 보유한다면 순환이 발생한 것입니다. 두 화살표 중 하나는 **반드시** `Weak`여야 합니다.

### 왜 별도의 단일 스레드 `Rc<T>`가 없나요? {#why-no-separate-single-threaded-rc}

Verum은 원자적 카운터를 사용하는 단일 참조 카운트 핸들 `Shared<T>`만 제공합니다. 그 비용은 `.clone()` 시 원자적 fetch-add 한 번과 drop 시 원자적 fetch-sub 한 번이며, 최신 CPU에서는 보통 1–2 ns 수준이고, 경합이 없는 동일 캐시 라인의 원자적 연산은 주변 메모리 트래픽에 비해 비용이 거의 들지 않습니다.

빠듯한 단일 스레드 루프에서 원자적 연산 비용이 문제가 되는 드문 경우에는 인라인 대안을 우선 사용하십시오 — `&T` 참조를 전달하거나, 부모 `Heap<T>` 아래에 소유권을 두거나, `Cow.Borrowed`를 사용하십시오. 그러면 비용 모델이 병렬 참조 카운트 타입 뒤에 숨겨지지 않고 타입 경계에 명시적으로 드러납니다.

### 함께 보기 {#see-also}

- **[base → memory](/ko/docs/stdlib/base#heap-shared-cow-pin)** — `Heap`, `Shared`, `Weak`.
- **[mem](/ko/docs/stdlib/mem#shared-atomically-ref-counted)** — 구현 세부 사항.
- **[공유 상태](/ko/docs/cookbook/shared-state)** — 다중 태스크 변경 패턴.
