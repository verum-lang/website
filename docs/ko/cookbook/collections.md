---
title: "컬렉션"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap — 모든 연산에 대한 관용구와 레시피를 다룹니다."
locale: "ko"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/ko/docs/cookbook/collections"
---

# 컬렉션 {#collections}

Verum의 표준 컬렉션인 `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`은 일관된 의미론적으로 정직한(semantic-honest) 명명 체계를 공유합니다. 컬렉션들은 `IntoIterator`, `Clone`, `Debug`, `Eq`, `Default`를 구현하며 `.iter()` / `.iter_mut()` 이터레이터를 제공합니다.

각 타입의 규범적 API 표면은 [`stdlib/collections`](/ko/docs/stdlib/collections)를 참조하십시오.

## 생성 {#constructing}

```verum
// 빈 컬렉션
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// 리터럴 및 명시적 생성자
let xs = [1, 2, 3, 4, 5];                    // 리스트 리터럴
let ys = [0; 10];                             // 0의 복사본 10개
let zs = List.from([1, 2, 3]);               // 배열로부터의 명시적 생성자

// 이터레이터로부터 생성
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// 용량을 지정한 생성자
let big: List<Int> = List.with_capacity(1024);

// 범위로부터 생성
let r: List<Int> = (0..100).collect();
```

`Map`, `Set` 등도 마찬가지입니다:

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## 접근 {#access}

아래의 호출 형태는 독립 실행형 프로그램이 아니라 API 참조 발췌문입니다.

```verum
xs[0]                                // 범위 초과 시 패닉
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // 키가 없으면 패닉
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

인덱스나 키가 없을 수 있는 경우에는 `[]`보다 `.get`을 사용하십시오. `.get`은 `Maybe`를 반환하며 `?`로 깔끔하게 단락 평가(short-circuit)할 수 있습니다.

### Map 값과 가변 접근 {#map-values-and-mutable-access}

`get`은 키를 값으로 받습니다. 반환되는 `Maybe<V>` 결과는 맵 저장소에 대한 대여(borrow)가 아니지만, `V` 내부의 참조가 여전히 다른 객체를 가리킬(alias) 수는 있습니다. `get_mut`은 대여된 키를 받아 기존 값 슬롯에 대한 가변 참조를 반환합니다. 해당 대여는 맵의 수명 안에만 유지하고, 삽입, 제거, 비우기, 용량 변경, 또는 기타 테이블 재구성 전에 끝내십시오. 대여 문법이 모든 무효화된 참조의 감지를 보장하는 것은 아닙니다.

아래의 완전한 예제는 `get`이 반환하는 스칼라 값과 `get_mut`를 통한 쓰기를 대조해서 보여줍니다. 이 예제는 인터프리터에서 실행되며, 네이티브 AOT 및 기타 Map 연산에는 별도의 [지원 제한](/ko/docs/stdlib/collections#map-support)이 있습니다.

```verum
mount core.collections.map.Map;
mount core.base.maybe.Maybe;

fn main() {
    let mut counts: Map<Text, Int> = Map.new();
    counts.insert("apple", 3);
    let before = counts.get("apple").unwrap();
    assert(counts.get("pear") is Maybe.None);
    assert(counts.get_mut(&"pear") is Maybe.None);

    match counts.get_mut(&"apple") {
        Maybe.Some(value) => { *value = *value + 1; },
        Maybe.None => panic("missing key"),
    }

    assert_eq(before, 3);
    assert_eq(counts.get("apple").unwrap(), 4);
    print("map-access: ok");
}
```

```text
map-access: ok
```

## 변경 {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); 순서를 바꿈

map.insert(key, value) -> Maybe<V>  // 이전 값 반환
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // 새로 삽입되었으면 true
set.remove(value) -> Bool           // 존재했으면 true
```

## Entry API {#the-entry-api}

**entry API**는 표준 라이브러리가 "삽입 또는 갱신"을 위해 선언한 형태입니다:

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

`.contains_key + .get + .insert`를 번갈아 호출하는 대신 한 번의 조회로 처리합니다.

:::warning

**알려진 제한 사항:** 인터프리터의 entry API는 불완전합니다. 비어 있는 맵뿐만 아니라 채워진 맵에서도 실패할 수 있습니다. 인터프리터가 별도의 `Map` 엔트리 표현을 유지하기 때문에 `entry`, `get_key_value`, `remove_entry`와 같은 소스 메서드가 이를 안정적으로 읽지 못합니다. 여기의 entry 스니펫은 선언된 API를 설명할 뿐이며 지원되는 레시피가 아닙니다. 현재 백엔드 경계에 대해서는 [Map 지원](/ko/docs/stdlib/collections#map-support)을 참조하십시오.

기본적인 조회와 갱신 연산은 인터프리터의 런타임 경로에서 처리되므로, 조회가 성공한다고 해서 entry API가 검증된 것은 아닙니다.

대신 명시적 조회 후 삽입하는 방식을 사용하십시오:

```verum
mount core.collections.{Map, List};

fn main() {
    let words: List<Text> = List.from([ "a", "b", "a" ]);
    let mut counts: Map<Text, Int> = Map.new();
    for word in words.iter() {
        let n = counts.get_or(word.clone(), 0);
        counts.insert(word.clone(), n + 1);
    }
    print(f"a={counts.get_or(\"a\", 0)} b={counts.get_or(\"b\", 0)}");
}
```

```text
a=2 b=1
```

이 방식은 조회를 한 번 더 수행하지만 불완전한 entry API를 피할 수 있습니다.

:::

```verum
// or-insert, or-insert-with, or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// and-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// 엔트리에 대한 패턴 매칭:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## 순회 {#iteration}

모든 컬렉션은 순회할 수 있습니다:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - 소유된 T (xs 소비)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // 소유된 (K, V) (map 소비)
```

Map의 경우 `iter_mut`과 `values_mut`은 대여된 값을 산출하는 반면, `drain`은 엔트리를 제거하고 소유된 `(K, V)` 쌍을 산출합니다. 테이블의 구조를 변경하기 전에 이터레이터와 남아 있는 대여를 종료하십시오. 이터레이터 제한은 [Map 지원](/ko/docs/stdlib/collections#map-support)을 참조하십시오.

### 콤비네이터 스택 {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// 그룹화는 이터레이터 어댑터가 아니라 `List`의 메서드입니다:
// `into_group_map`은 없습니다. `group_by`가 `Map<K, List<T>>`를 직접 반환하므로
// 개수는 각 그룹에 대해 `len()`을 호출하면 됩니다.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## 개수 세기 {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

이 코드는 entry API를 사용하므로 위의 [Entry API](#the-entry-api)와 동일한 인터프리터 제한을 갖습니다. 대신 폴드(fold) 내부에서 `get_or` + `insert`를 사용하십시오.

또는 컴프리헨션을 사용할 수도 있습니다:

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

([language/comprehensions](/ko/docs/language/comprehensions)를 참조하십시오.)

## 그룹화 {#grouping}

```verum
// `List.group_by(&self, key_fn)` — 리스트 자체의 메서드이며,
// 이미 맵을 반환합니다. `into_group_map_by`는 존재하지 않습니다.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections`에는 메서드 외에 두 개의 자유 함수 `group_by`가 있으며, 반환값이 서로 다릅니다. `map.vr`에 있는 함수는 이터레이터를 받아 `Map<K, List<T>>`를 반환하는 반면, `list.vr`에 있는 함수는 `&List`를 받아 맵이 아니라 연관 리스트인 `List<(K, List<T>)>`를 반환합니다. 원하는 반환 타입에 따라 선택하십시오.

또는 수동으로 작성할 수 있습니다:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

[Entry API](#the-entry-api)와 동일한 제한이 있습니다. `get_or`로 그룹을 읽고 push한 뒤 다시 `insert`하십시오.

## 정렬 {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // 안정 정렬, 제자리(in place)
xs.sort_unstable();                   // 더 빠름, 불안정 정렬
xs.sort_by(|a, b| a.cmp(b));          // 커스텀 비교기
xs.sort_by_key(|x| key(x));           // T → K

// 정렬된 새 리스트 생성:
let ys = xs.sorted();                 // 복제 + 정렬

// BTreeMap/BTreeSet은 이미 정렬되어 있음 — 키 순서대로 순회.
for (k, v) in &btree_map { ... }
```

### 상위 K개(Top-K) {#top-k}

가장 큰 K개의 항목을 구할 때 `BinaryHeap`은 O(n log n)이 아니라 O(n log k)입니다:

```verum
// `BinaryHeap`은 이미 `top_k`와 `bottom_k`를 제공합니다. 아래 코드는
// `Reverse` 래퍼를 보여주기 위해 그 형태를 그대로 작성한 것입니다.
// 실제 코드에서는 `heap.top_k(k)`를 사용하십시오.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>`는 최대 힙을 최소 힙으로 바꿉니다. `BinaryHeap`(기본적으로 최대 힙) + `Reverse`가 관용적인 Top-K 패턴입니다.

## 중복 제거 {#deduplication}

```verum
// 처음 등장한 순서 유지:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// 순서 없는 고유 원소(해시 Set은 순서를 유지하지 않음):
let unique: Set<Int> = xs.iter().cloned().collect();

// 정렬된 순서:
xs.sort();
xs.dedup();                           // 연속된 중복 제거

// 키 기준:
xs.dedup_by_key(|x| x.id);
```

## 슬라이딩 윈도우와 청크 {#sliding-windows-and-chunks}

`List<T>`에서 `windows`와 `chunks`는 즉시 평가된 `List<List<T>>`를 반환합니다(`T: Clone` 필요). 슬라이스(`&[T]`)에서는 `&[T]`를 산출하는 지연 이터레이터 `Windows<T>`와 `Chunks<T>`를 반환합니다:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## 집합 연산 {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// 네 메서드 모두 지연 뷰가 아니라 즉시 생성된 `Set<T>`를 바로 반환합니다.
// `.cloned().collect()`를 호출할 이터레이터는 여기에 없습니다.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — 앞과 뒤 {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // 회전
d.rotate_right(3);
```

## BTreeMap — 정렬된 맵 {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// 정렬된 순회를 통한 범위 슬라이스 (BTreeMap.range는 RangeBounds<K>를 기대하지만,
// 내장 Range 타입은 아직 이를 구현하지 않음):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1과 2
}
```

**정렬된 순회**나 정렬된 키 탐색(`first_key_value`, `last_key_value`, `keys`, `values`)이 필요할 때는 `BTreeMap`을 사용하십시오. 일반 키 조회에서는 해시 기반인 `Map`이 더 빠르지만 순서를 유지하지는 않습니다.

## 용량과 재할당 {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // 500개를 추가로 담을 공간 확보
xs.shrink_to_fit();                   // 미사용 공간 축소
xs.shrink_to(100);                    // 최소 100까지 축소

let cap = xs.capacity();
let n = xs.len();
```

최종 크기를 미리 알고 있다면 사전 할당을 통해 재해싱이나 재확장 오버헤드를 피할 수 있습니다.

## 메모리 레이아웃 참고 사항 {#memory-layout-notes}

[의미론적 정직성(semantic honesty)](/ko/docs/foundations/semantic-honesty)에 따라:

- `List<T>`는 프로파일 기반 최적화에 의해 연속 버퍼, 링 버퍼, 또는 로프(rope) 중 하나로 선택될 수 있습니다. 특정 레이아웃에 의존하지 마십시오.
- `Map<K, V>`는 스위스 테이블(Swiss-table), B-트리, 또는 완전 해시일 수 있습니다.
- `Set<T>`는 내부적으로 `Map<T, ()>`입니다.
- `Deque<T>`와 `BinaryHeap<T>`는 이름 자체가 구현을 명시합니다.

`with [...]` 절은 값이 어떻게 배치되는지가 아니라 **권한(capability)** 감쇠 — 값이 어떤 용도(`Read`, `Write`, `Network`, `FileSystem`, 또는 직접 지정한 권한)로 사용될 수 있는지 좁히는 것 — 를 나타냅니다:

```verum
type ReadOnlyLog is List<Text> with [Read];
```

의미론적 타입에는 **특정** 레이아웃을 강제하는 조절 장치가 없습니다. 바이트 지향 FFI에는 [패킹된 바이트 버퍼 구성](../language/types.md#byte-buffers-and-ffi)을 사용하십시오. `[Byte; 64]`와 같은 타입만으로는 임의의 반환값의 저장소 레이아웃이 보장되지 않습니다. `@repr(C)`는 FFI를 위해 레코드의 필드 순서를 고정합니다. 지원되는 [배열에서 리스트로의 반환 변환](../language/types.md#returning-an-array-as-a-list)은 리스트 저장소를 할당하고 원소를 복사하므로, 그 결과가 연속된 원시 바이트임을 약속하지는 않습니다.

## 주의사항 {#pitfalls}

### `xs.remove(i)`는 O(n)입니다 {#xs-remove-i-is-o-n}

뒤따르는 모든 원소를 한 칸씩 당깁니다. 순서를 보존할 필요가 없는 O(1) 제거에는 `.swap_remove(i)`를 사용하십시오.

### `map[key]`는 키가 없으면 패닉합니다 {#map-key-panics-on-missing}

프로덕션 코드에서는 `map[key]` 대신 `.get(key)`와 `match`/`?`를 사용하십시오.

### 이터레이터 무효화 {#iterator-invalidation}

`List`/`Map`을 변경하면 그 안을 가리키는 대여가 무효화됩니다:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // 컴파일 오류: &xs가 활성 상태임
```

대여를 스코프 밖으로 내보내거나 구조를 변경하십시오.

### 읽기만 하려고 컬렉션을 `clone()`하지 마십시오 {#don-t-clone-a-collection-to-read}

```verum
// 잘못됨 — 전체를 복제함:
for x in xs.clone() { ... }

// 올바름:
for x in &xs { ... }
```

## 참고 {#see-also}

- **[`stdlib/collections`](/ko/docs/stdlib/collections)** — 규범적 API 레퍼런스.
- **[`stdlib/base`](/ko/docs/stdlib/base)** — `Iterator`, 어댑터.
- **[language/types](/ko/docs/language/types)** — 타입 문법에서의 컬렉션 타입.
- **[컴프리헨션](/ko/docs/language/comprehensions)** — 리스트/맵/집합 컴프리헨션.
- **[제네릭](/ko/docs/language/generics)** — 컬렉션 원소 타입에 대한 매개변수화.
