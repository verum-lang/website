---
sidebar_position: 2
title: "컬렉션"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — 모든 의미론적으로 정직한 컬렉션입니다."
status: partial
status_detail: "인터프리터 적합성 스위트는 21개 core.collections 하위 모듈 전체를 포괄합니다: LruCache(complete) 및 List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind, Graph(partial). 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/ko/docs/stdlib/collections"
---

# `core.collections` — 리스트, 맵, 셋, 덱 {#core-collections-lists-maps-sets-deques}

`core/rings.toml`의 두 의존성 링에 걸친 의미론적으로 정직한(semantic-honest) 자료구조입니다.
`collections.{list, map, set, slice}`는 **Ring 0 (`primitive`)**에 위치하며(`List`, `Map`, `Set`은 `core.prelude`에서 자동으로 재내보내기됨), `core.collections` 통합 모듈과 나머지 모든 자료구조(덱, 멀티셋, 힙, B-트리, 캐시, 확률적 스케치, 트라이, 그래프, 서로소 집합 포레스트, 가중치 표본 추출기)는 **Ring 2 (`data`)**에 위치합니다.

### 컨테이너 선택하기 {#choosing-a-container}

| 컨테이너 | 정렬 / 순서 | 조회 | 삽입 / 푸시 | 적합한 용도 |
|---|---|---|---|---|
| `List<T>` | 삽입 / 인덱스 순서 | 인덱스 기준 `O(1)` | 분할 상환 `O(1)` 푸시 | 기본 동적 시퀀스 (`core.prelude`) |
| `Deque<T>` | 삽입 / 링 버퍼 | 인덱스 기준 `O(1)` | 양끝 `O(1)` | FIFO 큐, 슬라이딩 윈도우, 작업 목록 |
| `Map<K, V>` | 비정렬 (해시) | 평균 `O(1)` | 평균 `O(1)` | 빠른 키-값 조회 (`core.prelude`) |
| `BTreeMap<K, V>` | `K: Ord` 기준 정렬 | `O(log n)` | `O(log n)` | 범위 스캔, 결정론적 정렬 순회 |
| `Set<T>` | 비정렬 (해시) | 평균 `O(1)` | 평균 `O(1)` | 중복 제거 및 멤버십 테스트 (`core.prelude`) |
| `BTreeSet<T>` | `T: Ord` 기준 정렬 | `O(log n)` | `O(log n)` | 정렬된 고유 집합 및 최솟값/최댓값 질의 |
| `BinaryHeap<T>` | 최대 힙 (최소 힙은 `Reverse<T>`) | 피크 `O(1)` | `O(log n)` | 우선순위 큐, 스케줄러, 다익스트라 |
| `LruCache<K, V>` | 최근 사용 순서 | `O(1)` | 축출 포함 `O(1)` | 고정 용량 제한 캐시 |

## 빠른 시작 {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map, Set은 core.prelude로 자동 제공되며, 다른 자료구조는 명시적으로 마운트합니다.
    let mut scores: Map<Text, Int> = Map.new();
    scores.insert("alice".clone(), 95);
    assert_eq(scores.get(&"alice".clone()), Maybe.Some(95));

    let mut queue: Deque<Int> = Deque.new();
    queue.push_back(10);
    queue.push_back(20);
    assert_eq(queue.pop_front(), Maybe.Some(10));

    let mut heap: BinaryHeap<Int> = BinaryHeap.from_list([3, 9, 1]);
    assert_eq(heap.pop(), Maybe.Some(9));
}
```

### 마운트 요약표 — 루트 재내보내기 vs 하위 모듈 마운트 {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr`은 핵심 컨테이너와 여러 스케치를 `core.collections` 루트에서 재내보내기하며, 특수 자료구조는 해당 정의 하위 모듈에서 직접 마운트해야 합니다:

| 임포트 경로 | 제공 항목 |
|---|---|
| `core.prelude` *(자동)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(루트 재내보내기)* | `List` (+ 이터레이터, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, 이터레이터, `map`), `Set` (+ 이터레이터, `set`), `Multiset` (+ 이터레이터), `Deque` (+ 이터레이터, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ 엔트리, 이터레이터, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, 상수 `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **하위 모듈 마운트 필요** *(루트에서 재내보내기되지 않음)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## 모듈 상태 {#module-status}

각 `core.collections.*` 모듈은 적합성 스위트에서 다루는 범위를 알 수 있도록
명시적인 적합성 상태를 제공합니다.
이 상태는 `verum test --interp`(Tier 0 VBC(Verum 바이트코드) 인터프리터)와
`verum test --aot`(Tier 1 LLVM AOT) 모두에서 `core-tests/collections/<module>/`로
검증한 모듈 API 표면에 대한 진리표입니다.

:::note{title="백엔드 지원 범위"}

모듈 상태는 적합성 커버리지를 기록한 것이며, 모든 컬렉션 연산이
인터프리터와 네이티브 실행 간에 동일하게 동작함을 보장하지는 않습니다.
모듈별 감사마다 다루는 하위 집합이 다르므로, 실행 모드를 선택할 때는
API별 백엔드 제한 사항을 참고하시기 바랍니다.

**알려진 제한 사항:** 네이티브 `List<Byte>` 할당은 축소 후 재성장(shrink-and-regrow)
경로에서 유효하지 않은 핸들을 반환할 수 있습니다. 해당 경로가 검증될 때까지
프로덕션 환경에서 네이티브 바이트 리스트의 크기 재조정에 의존하지 마시기 바랍니다.
빈 `List<Byte>`/`List<Int>` 및 비어 있지 않은 `List<Byte>`/`List<Int>`의
축소, push, reserve 및 값 보존 검사는 인터프리터에서 통과합니다. 이 결과는
해당 연산에만 적용되며, `List`의 모든 메서드나 다른 컬렉션 전체를 보장하지 않습니다.

:::

| 상태 | 의미 |
|---|---|
| **complete** | **stable**이 요구하는 모든 항목에 더해, 적합성 인벤토리가 최고 등급을 위해 설정한 커버리지 기준을 충족합니다. 즉, 속성 테스트로 대수적 법칙이 고정되어 있고, 표준 라이브러리 간 통합이 검증되었으며, 모듈의 감사 결과가 반영되었거나 추적 경로가 마련되어 있습니다. 완료 등급은 인터프리터와 네이티브 AOT 백엔드 모두에서의 종단 간(end-to-end) 검증을 요구하며, **stable**만으로는 이를 의미하지 않습니다. |
| **stable** | 다루어진 스위트가 인터프리터에서 통과합니다. 네이티브 지원은 별도로 명시되어야 하며, 이 상태가 백엔드 동등성을 입증하지는 않습니다. [공유 상태 규약](./status-convention.md#status-keywords)을 참조하시기 바랍니다. |
| **partial** | API의 일부 하위 집합만 적합성 커버리지를 보유합니다. 사용하기 전에 백엔드별 제한 사항을 확인하시기 바랍니다. 테스트가 통과하거나 무시되지 않았다는 사실만으로는 프로덕션 안전성이 보장되지 않습니다. |
| **regression-only** | 상위 표준 라이브러리/언어 수준 결함으로 인해 모듈이 차단되어 있습니다. 공개 API 테스트는 비활성화 상태이며, `@ignore` 처리된 회귀 테스트만이 결함 형태를 고정합니다. 프로덕션에서 사용하지 마시기 바랍니다. |
| **undocumented** | 이 레퍼런스의 문서가 공식 기준이며, 해당 모듈은 `core-tests/` 적합성 스위트를 거치지 않습니다. 현재 페이지는 소스를 기준으로 최선으로 정리한 스냅샷이므로 런타임 동작과 차이가 있을 수 있습니다. |
| **unverified** | 이 모듈에 대해 적합성 스위트가 실행되지 않았으므로, 해당 행의 어떤 내용도 실제 측정치가 아닙니다. **undocumented**와 달리, 모듈이 `core-tests/`에 연결되어는 있으나 결과를 요구하기 시작한 생존성 검사 이후 기록된 결과가 없는 상태입니다. |

| 모듈 | 상태 | 적합성 스위트 |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — 인터프리터의 축소/재성장 및 reserve 검사는 `Byte` 및 `Int` 값을 보존합니다. 네이티브 바이트 리스트 할당은 해당 경로에서 여전히 안전하지 않습니다(위 백엔드 제한 사항 참조). 기타 메서드 커버리지는 부분적입니다. |
| `map.vr` | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — 인터프리터 커버리지에는 조회, 삽입, 삭제 및 `get_mut`을 통한 변경이 포함됩니다. 엔트리 연산, 이터레이터 헬퍼 및 맵 복사는 불완전합니다. [Map 지원 현황](#map-support)을 참조하시기 바랍니다. 인터프리터 결과만으로 네이티브 지원이 보장되지는 않습니다. |
| `set.vr` | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — 단위, 속성, 통합 및 고정 회귀 커버리지를 포함합니다. `Set.insert`는 `Bool`을 반환하며, `Set.union`과 `Set.intersection`은 CBGR(권한 기반 세대 참조) 참조 탐색 대상을 자동으로 역참조합니다. |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — 생성자, 대여 기반 조회, 개수 대수(count algebra) 및 중단된 보존(interrupted retention)이 인터프리터에서 통과합니다. 네이티브 환경에서 아핀(affine) 키를 중복 삽입하면 잘못된 개수를 보고할 수 있습니다. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr` | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — 인터프리터 커버리지에는 랩어라운드(wrap-around) 상황의 `get`, `get_mut`, `contains`, `clear` + 재채우기, `with_capacity`, 단일 원소 경계 사례, 반복 `push_front`, 완전 비우기 후 재채우기, 교대 push/pop이 포함됩니다. |
| `heap.vr` | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — 생성, 모든 배리언트에서의 `push_pop` 및 `replace`, `try_push`, 단일 원소, 양방향 순서 삽입, 중복 원소, 리스트 변환, `clear`, 일괄 드레인이 안전한 인덱스 접근자를 통해 검증되었습니다. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — 인터프리터는 단위, 속성, 통합 및 회귀 스위트 전반에서 삽입, 가변 조회, 삭제, 루트 분할, 병합 및 사용자 정의 키 정렬을 검증합니다. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — 대여 접근, 키 기반 검색, 아핀 원소의 안정 정렬, 연속 청크, 그리고 window 및 split 이터레이터의 첫 번째 결과가 인터프리터에서 검증되었습니다. [슬라이스 유틸리티](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, 용량 클램핑(capacity clamping), 최근 사용 순서 갱신, 축출(eviction), 해시 충돌, 통계 및 소유된 대체 값을 다룹니다. [캐시](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — 유효 값 대여, 만료 기한 처리, 정리(purging) 및 용량 축출(eviction)이 단위, 속성, 통합 및 회귀 스위트 전반에서 인터프리터 테스트를 통과합니다. [캐시](#caches) |
| `bloom.vr` | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — 생성자, 멤버십, 카운터, 초기화, `BloomFilter.try_new` 및 오류 배리언트가 검증되었습니다. |
| `hyperloglog.vr` | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — 생성자, 정밀도 상수, 오류 배리언트 및 `merge`의 정밀도 불일치 사례가 모두 검증되었습니다. |
| `count_min.vr` | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — 생성 및 오류 대수가 검증되었습니다. |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir)는 인터프리터에서 채우기, 균등 교체, 소유권, 초기화 및 스트림 개수 제한을 포괄합니다. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — 빈 링 표면(`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`)이 검증되었으며, `add_node` 통합은 적합성 스위트에서 다루어지지 않았습니다. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — 고립 정점, 평행 간선, 자기 루프 및 대여된 간선 리스트가 인터프리터에서 검증되었습니다. [그래프 컬렉션](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — 방향 간선 `Edge<V, L>` 생성, 필드 접근, `Clone` 및 레이블 없는 `UEdge<V>` 별칭이 인터프리터에서 검증되었습니다. |
| `alias_sampler.vr` | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — 단위, 속성, 통합 및 회귀 스위트가 `AliasError` 배리언트와 샘플러 메타데이터를 포괄하며 인터프리터에서 통과합니다. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [그래프 컬렉션](#graph-collections)은 인터프리터에서 검증된 의존성 순서, 충돌, 중복 간선, 순환 및 소비 순회를 설명합니다. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — 정확한 조회, 접두사 열거, 빈 키 및 아핀 값 소유권이 인터프리터에서 검증되었습니다. [바이트 트라이](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — 경로 압축과 충돌 처리를 갖춘 밀집(`UnionFindInt`) 및 제네릭(`UnionFind<T>`) 서로소 집합 포레스트가 인터프리터에서 검증되었습니다. [서로소 집합 유니온](#unionfindint-and-unionfind-disjoint-set-union) |

### 바이트 트라이 {#byte-trie}

`Trie<V>`는 빈 키를 포함한 임의의 바이트 슬라이스를 허용합니다. `insert`는
정확히 일치하는 키가 있을 경우 이전 값을 반환합니다. `remove`는 해당 값을
호출자에게 이전하고 더 긴 키들은 계속 도달 가능하게 유지합니다. 두 연산 모두
`Clone`을 구현하지 않은 값을 허용합니다. `contains`는 정확한 키의 존재 여부만
검사합니다.

`get`, `longest_prefix` 및 `entries_with_prefix`는 소유된 복사본을 반환하며
`V: Clone`을 요구합니다. 최장 접두사 조회는 대체 값으로 빈 키를 반환할 수
있습니다. 접두사 열거는 지정되지 않은 순서로 전체 키를 반환하며, 깊은 분기를
반복적(iterative)으로 순회합니다.

macOS arm64에서 2048바이트의 리스트 기반 키를 삽입, 열거 및 삭제하는 작업은
네이티브 코드에서 동작합니다. 여러 관련 키를 채운 뒤 최장 접두사 조회를
수행하면 폴트(fault)가 발생할 수 있습니다. 또한 네이티브 컴파일러는 고정 배열 키를
바이트 슬라이스로 변환할 때 이를 거부할 수 있습니다.

### 그래프 컬렉션 {#graph-collections}

#### 간선 어휘 (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph`는 `core.collections.adjacency_list`와 `core.math.graph`가 공통으로 사용하는 방향 간선 타입을 정의합니다. `mount core.collections.graph.{Edge, UEdge};`로 직접 마운트하십시오(`core.collections`에서는 재내보내기되지 않습니다).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // 레이블이 없는 방향 간선
```

`Edge<V, L>`은 `V: Clone` 및 `L: Clone`일 때 `Clone`을 구현합니다.

#### `AdjacencyList<V, L>` 및 `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>`는 정점 삽입 순서를 보존합니다. `add_edge`는 양 끝점을
등록하고, 평행 간선을 삽입 순서대로 유지하며, 레이블을 간선 내부로 이동시킵니다.
고립된 정점에 대해 `out_edges_ref(&v)`는 빈 리스트를 담은 `Some`을 반환합니다.
알 수 없는 정점은 `None`을 반환합니다. 간선 리스트는 그래프에서 대여된 상태로
유지됩니다.

`TopoGraph<N>`는 구별되는 각 노드를 한 번만 저장합니다. 노드는 `Hash + Eq`를
구현합니다. 해시가 일치하면 그래프는 키의 동등성을 비교합니다. 반복된 간선은
하나의 선행 조건으로 계산됩니다. 준비된 노드의 각 단계(wave)는 정점 삽입
순서를 따릅니다. 순환이 있으면 선행 조건이 순환에 의존하는 노드를 포함하여
해결되지 않은 노드들의 0부터 시작하는 삽입 위치를 나타내는 `"node 0"` 같은
레이블과 함께 `TopoError.Cycle`을 반환합니다.

`toposort()`는 소유된 복사본을 반환하며 `N: Clone`을 요구합니다.
`append_sorted(&mut output)`는 그래프를 소비하고 기존 출력 접두사 뒤에 원본
값을 이동시킵니다. 순환이 발생하면 전체 출력은 변경되지 않은 채로 남습니다.

macOS에서 평행 간선 레이블을 확인하는 네이티브 클라이언트와 동일한 해시를
가진 레코드 키를 정렬하는 네이티브 클라이언트는 인터프리터와 다른 결과를
반환할 수 있습니다.

### 핵심 자료구조 {#core-data-structures}

| 파일 | 구성 요소 |
|---|---|
| `list.vr` | `List<T>` + 어댑터 (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (엄격히 양수인 중복도를 가지는 해시 백) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, 범위 이터레이터 |
| `slice.vr` | 슬라이스 유틸리티 — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | 그래프 간선 어휘 — `Edge<V, L>`, `UEdge<V>` |

### 캐시 + 확률적 스케치 {#caches-probabilistic-sketches}

| 파일 | 구성 요소 |
|---|---|
| `lru.vr` | `LruCache<K,V>` — 순수 용량 제한 LRU |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + 엔트리별 TTL |
| `bloom.vr` | `BloomFilter` — "X가 존재하는가?" 확률적 집합 |
| `hyperloglog.vr` | `HyperLogLog` — "서로 다른 원소가 몇 개인가?" 기수(cardinality) 추정 |
| `count_min.vr` | `CountMinSketch` — "X가 얼마나 자주 나타났는가?" 빈도 추정 |
| `reservoir.vr` | `Reservoir<T>` — Algorithm R 균등 스트리밍 표본 추출 |
| `consistent_hash.vr` | `ConsistentHashRing` — Ketama 호환 분산 링 |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — O(1) 가중치 표본 추출을 위한 Walker의 에일리어스(alias) 기법 |

각 컬렉션은 원소 타입에 대해 사용 가능한 프로토콜을 선언합니다.
예를 들어 `List<T>`는 `IntoIterator`를 구현하며, `list.iter()`는 `Iterator`와
`IntoIterator`를 모두 구현하는 `ListIter<T>`를 반환합니다. `DequeIter<T>`,
`DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`,
`MultisetIter<T>`, `MultisetDistinctIter<T>`를 포함한 `core.collections`의 모든
컬렉션 이터레이터는 `IntoIterator`를 구현하므로, `.iter()`, `.into_iter()` 또는
`.values_mut()`가 반환하는 모든 이터레이터는 `for` 루프에서 바로 동작합니다.
`Set<T>`는 순회를 위해 `T: Hash + Eq`를 요구합니다. 각 컬렉션 섹션은 복제, 비교 및 해싱에 필요한 바운드를 제시합니다.
동등성이 삽입 순서를 무시하는 경우, 동등한 컬렉션은 삽입 순서가 다르더라도
동일한 해시를 생성해야 합니다.

---

## `List<T>` — 동적 배열 {#list-dynamic-array}

### 소유된 저장소와 대여된 원소 {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` 및 `Deque<T>`는 자체 백킹 저장소(backing storage)를
소유합니다. 이들의 할당 포인터 자체만으로는 소유된 반환값이 호출자의 지역 변수를
대여하게 만들지 않습니다. 컴파일러는 해당 저장소와 실제 원소, 키 또는 값 타입이
지니는 참조를 구분합니다. 즉, `List<Int>`를 반환하는 것은 원소가 여전히 다른 값을
대여하고 있는 `List<&Int>`를 반환하는 것과 다릅니다. 중첩 레코드 타입과 타입
별칭도 이러한 구분을 보존합니다.

할당을 소유한다고 해서 그 내부 뷰(view)의 수명이 연장되지는 않습니다.
컬렉션 내부로의 참조를 반환하는 콜백은 컬렉션의 수명을 유지해야 하며,
참조들의 컬렉션은 그 참조 대상(referent)보다 오래 살 수 없습니다.
컴파일된 cog에서 선언이 제공될 때도 동일한 규칙이 적용됩니다.
짧은 이름이 같은 사용자 정의 타입은 표준 컬렉션의 저장소 계약을 상속받지 않습니다.

### 연산 {#operations}

끝에 원소를 추가하거나 제거하는 연산은 분할 상환(amortised) O(1) 시간이 걸립니다.
인덱싱은 O(1)입니다. 중간에 삽입하는 것은 뒤쪽 원소들이 이동하므로 O(n)이 걸립니다.

| 연산 | 원소 요구 사항 | 결과 |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | 각 원소를 포맷팅하고 인접한 원소 사이에 구분자를 삽입합니다. 빈 리스트는 빈 텍스트를 생성합니다. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | `T.zero()`부터 시작하여 복제된 원소를 왼쪽에서 오른쪽으로 더합니다. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | `T.one()`부터 시작하여 복제된 원소를 왼쪽에서 오른쪽으로 곱합니다. |
| `rows.flatten()` | `T: Clone`인 `List<List<T>>` | 각 행의 복제된 원소를 순서대로 담은 새 `List<T>`를 반환합니다. 빈 행은 원소를 추가하지 않습니다. |

### 생성 {#construction}

| 연산 | 결과 |
| --- | --- |
| `List.new()` | 빈 리스트입니다. 주변의 `List<T>` 어노테이션이 원소 타입을 제공할 수 있습니다. |
| `List.with_capacity(n)` | 요청된 원소 수만큼의 공간을 가진 빈 리스트입니다. 할당 실패 시 패닉이 발생합니다. |
| `List<T>.try_with_capacity(n)` | `Result<List<T>, AllocError>`를 반환합니다. 음수 용량은 `AllocError.CapacityOverflow`를 반환합니다. |
| `List.from(array)` | 소유된 배열의 원소를 원본 순서대로 리스트로 이전합니다. |
| `List.from_slice(slice)` | 대여된 슬라이스의 원소를 복제하여 리스트를 만듭니다. |

아핀 값을 포함하는 배열은 `List.from`에 의해 소비됩니다. 원소를 복제하면서
원본 배열을 유지하려면 `List.from_slice(&values[..])`를 사용하시기 바랍니다.
리스트는 원본 값에 대한 독립적인 배타적 참조를 담을 수도 있습니다.

```verum
fn update(first: &mut Int, second: &mut Int) {
    let loans: List<&mut Int> = List.from([first, second]);
    let mut increment: Int = 5;
    for target in loans {
        *target += increment;
        increment += 3;
    }
}
```

예약에 성공해도 길이는 변하지 않습니다. 리스트가 참조를 저장하는 경우,
버퍼를 확장해도 참조 대상은 보존됩니다. 버퍼를 재배치할 수 있는 연산 전에는
원소 슬롯에 대한 대여가 종료되어야 합니다. 특수화된 생성자는 원소 타입이
참조인 경우를 포함하여 `match` 표현식 안에 직접 나타날 수 있습니다.

`[1, 2, 3]`은 배열 리터럴을 생성합니다. `[0; 10]`은 원소를 열 번 반복합니다.
배열 리터럴 생성은 표준(canonical) 컬렉션 선언과 그에 지원되는 생성 연산을
사용합니다. `List`라는 이름의 사용자 타입, 제네릭 타입 인자, 또는 `ArrayCoercible`
마커만으로는 해당 연산이 부여되지 않습니다.

`List<T>`를 반환하는 함수나 클로저는 직접 생성된 패킹된 숫자 배열을 확장이
가능한 새 리스트로 복사할 수 있습니다. 이 변환에는
[특정 반환 경계 제한](../language/types.md#returning-an-array-as-a-list)이 있으며,
모든 배열 값 표현식이나 함수 인자에 적용되지는 않습니다.

### 용량 및 크기 {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()`와 `Deque.len()`은 컨테이너가 아핀 원소를 담고 있을 때를 포함하여 `pure fn`에서 호출할 수 있습니다. 둘 다 컨테이너를 대여하며 원소들을 살아 있는 상태로 유지합니다.

### 접근 {#access}

| 연산 | 결과 | 범위 초과 또는 비어 있음 |
|---|---|---|
| `xs[i]` | 인덱스 `i`의 원소 | 패닉 |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

원소를 제자리에서(in place) 수정하려면 가변 접근자를 사용하시기 바랍니다.
조회에 성공하면 호출자에게 해당 슬롯에 대한 배타적 접근 권한이 주어집니다.
대여의 마지막 사용 이후에는 리스트가 다시 커지거나 이동할 수 있습니다.
음수 인덱스도 `None`을 반환합니다.

```verum
mount core.collections.list.List;
mount core.base.maybe.Maybe;

fn main() {
    let mut xs: List<Int> = [10, 20, 30];
    match xs.get_mut(1) {
        Maybe.Some(item) => *item = *item + 3,
        Maybe.None => panic("missing middle element"),
    };
    assert(xs[1] == 23);
}
```

### 원시 포인터 {#raw-pointers}

`xs.as_ptr()`은 `*const T`를 반환합니다. 배타적 접근 권한이 있으면 `xs.as_mut_ptr()`은 `*mut T`를 반환합니다. 포인터를 사용하는 동안에는 소유자를 살아 있게 두고 할당을 안정적으로 유지해야 합니다. 초기화된 범위에는 `xs.len()`개의 원소가 포함됩니다. 용량이 0인 리스트는 널 포인터를 반환할 수 있습니다.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` 및 선언된 대상 타입이 `List<Byte>`인 리터럴은 연속된 바이트를 저장합니다. 제네릭 코드도 원소 타입이 `Byte`로 해석되면 동일한 레이아웃을 가집니다. 이러한 리스트는 외부 함수(foreign function)에 원시 바이트 스팬(span)을 제공할 수 있습니다.

호스트에서 제공되거나 바이트코드에서 로드된 리스트는 각 바이트를 더 넓은 값 슬롯(value slot)에 저장할 수 있습니다. 두 포인터 메서드는 다중 원소 스팬을 내보내기 전에 스트라이드(stride)를 확인합니다. 인덱싱, 순회 및 대여 슬라이스도 이러한 더 넓은 슬롯에서 동작합니다. 이러한 리스트에서 연속된 바이트를 얻으려면 패킹된 소유자(packed owner)를 생성하고 원소를 복사하십시오.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

값 슬롯 기반(Value-slot-backed) `List<Int>` 및 `Deque<Int>` 할당의 경우, `as_ptr()`과
`as_mut_ptr()`을 통한 8바이트 원시 읽기 및 쓰기(`ptr_read`, `ptr_write`)는 Tier 0과
Tier 1 전반에서 내보낸 힙 백킹(heap backing)을 추적하므로, Verum의 값 슬롯 표현이
일관되게 디코딩 및 인코딩되며 백킹이 해제되기 전에 철회됩니다. 원시 할당, 패킹된
`List<Byte>` 및 외부 버퍼는 일반 머신 워드(machine-word) 의미론을 유지합니다.
외부 API에는 여전히 고유한 명시적 스칼라 또는 레코드 레이아웃이 필요합니다.

### 변경 {#mutation}

| | |
|---|---|
| `xs.push(value)` | 끝에 원소 하나를 추가합니다. |
| `xs.try_push(value) -> Result<(), AllocError>` | 확장 실패 시 할당자 오류를 반환하고 기존 원소와 용량을 유지합니다. 거부된 값은 드롭됩니다. |
| `xs.pop() -> Maybe<T>` | 마지막 원소를 이동시켜 꺼냅니다. |
| `xs.pop_front() -> Maybe<T>` | 첫 번째 원소를 이동시켜 꺼냅니다. 빈 리스트는 `None`을 반환합니다. |
| `xs.append(&mut other)` | 모든 원소를 순서대로 끝에 이동시킵니다. 비워진 리스트는 용량을 유지합니다. |
| `xs.split_off(at) -> List<T>` | `at`부터 시작하는 접미사를 새 리스트로 이동시킵니다. |
| `xs.extract_if(predicate) -> List<T>` | 조건에 맞는 원소들을 새 리스트로 이동시킵니다. 두 리스트 모두 원래 순서를 보존합니다. 조건자가 패닉을 일으키면 원본 리스트는 모든 원소를 유지합니다. |
| `xs.insert(index, value)` | 값을 리스트로 이동시키고 뒤따르는 원소들을 오른쪽으로 한 칸씩 밉니다. |
| `xs.remove(index) -> T` | 저장된 원소를 이동시켜 꺼내고 뒤따르는 원소들을 왼쪽으로 밉니다. 반환된 값이 지닌 참조는 여전히 원래 참조 대상을 대여합니다. |
| `xs.swap_remove(index) -> T` | `index`의 원소를 이동시켜 꺼내고 빈 자리를 마지막 원소로 채우며 O(1) 시간이 걸립니다. |
| `xs.swap(i, j)` | 두 원소를 제자리에서 맞바꿉니다. 인덱스가 같으면 리스트는 변하지 않습니다. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | 이터레이터로부터 확장합니다. |
| `xs.retain(\|x\| pred(x))` | 조건에 맞는 원소만 유지합니다. |
| `xs.dedup()` | 연속된 중복을 제거합니다 (`T: Eq`). |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`, 더 빠르지만 안정 정렬(stable)이 아닙니다. |
| `xs.reverse()` |  |
| `xs.fill(&value)` | 값을 대여하여(`&T`) 원소마다 한 번씩 복제합니다. `T: Clone`을 요구합니다. |
| `xs.fill_with(\|\| make())` | 원소마다 생성기 함수를 한 번씩 호출합니다. 빈 리스트에서는 0회 호출합니다. |
| `xs.resize(new_len, value)` | `T: Clone` |

`swap`과 `swap_remove`는 모두 범위를 벗어난 인덱스에서 패닉을 일으킵니다.
두 메서드의 `@noescape &mut self` 수신자(receiver)는 리스트에 대한 배타적
대여를 호출 기간으로 제한합니다. `List<&Int>`에서 원소를 제거하더라도
반환된 참조는 여전히 원래 정수를 대여합니다.

### 슬라이싱 {#slicing}

```verum
xs[a..b]              // panics on OOB range
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

`T: Clone`인 경우, `xs.take(n)`, `xs.skip(n)` 및 `xs.slice(start, end)`는 각각
독립적으로 소유된 `List<T>`를 반환합니다. 이들은 선택된 각 위치에서 원소의
`clone()`을 원본 순서대로 한 번씩 호출합니다. 빈 결과는 어떤 원소 메서드도
호출하지 않습니다. `slice`의 두 경계는 리스트 길이에 맞춰 클램핑(clamping)되며
끝 경계는 배타적(exclusive)입니다.

### 순회 {#iteration}

```verum
xs.iter()                 // ListIter<T>      lazy, Item = &T
xs.iter_mut()             // ListIterMut<T>   lazy, Item = &mut T
xs.into_iter()            // IntoList<T>      lazy, Item = T; consumes xs
xs.drain(start, end)      // Drain<T> owns the removed range, Item = T

xs.chunks(n)              // List<List<T>>    MATERIALISED
xs.chunks_exact(n)        // List<List<T>>    MATERIALISED, remainder DROPPED
xs.chunks_exact_remainder(n)  // List<T>      the part chunks_exact drops
xs.windows(n)             // List<List<T>>    MATERIALISED
xs.enumerate()            // List<(Int, T)>   MATERIALISED
```

소유권을 가지는 리스트 이터레이터는 원소를 이동시킵니다. `List<(Int, &Int)>`의 경우, 각 쌍은 원래 정수에 대한 참조를 유지합니다. 이 쌍들을 수집하면 두 참조가 원래 순서대로 보존됩니다.

:::caution{title="일부 메서드는 원소 대신 힙 주소를 반환합니다"}
`[1, 2, 3, 4]`에 대해 Tier 0에서 확인한 결과, 그 경계는 짐작하기
어려운 곳에서 갈립니다:

| 올바르게 응답함 | 포인터 또는 그보다 나쁜 값을 응답함 |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first`는 힙에서 전혀 무관한 문자열을 읽어 들이고 있습니다. 전체적으로
길이와 구분자는 맞기 때문에 스모크 테스트를 통과할 수 있는 것처럼 보이지만,
정작 **원소**만 잘못되어 있습니다.

**이 분리가 발생하는 이유.** `List<T>`는 `{ len: Int, cap: Int, ptr: *mut T }`로 선언되어 있지만,
원시 포인터 필드를 기준으로 직접 인덱싱하는 Tier 0 VBC 표준 라이브러리 본문은
여전히 원소를 잘못 해석할 수 있으며, 반대로 올바르게 응답하는 메서드들은 인터프리터가
네이티브 구현으로 가로채어(intercept) 본문이 실행되지 않기 때문에 정상 동작합니다.
포인터를 건드리는 96개 메서드 중 이러한 가로채기가 적용된 메서드는 41개입니다.

이 문제가 수정될 때까지는 위 표에서 가로채기가 적용된 형태를 우선 사용하고,
리스트를 반환하는 메서드에 의존할 때는 한 번 출력하여 확인하시기 바랍니다.
:::

`xs.drain(start, end)`는 반열린(half-open) 범위를 즉시 제거합니다. 제거된 원소들이
양 끝에서 소비되는 동안에도 리스트를 사용할 수 있습니다. 이터레이터를 드롭하면 남은
각 원소가 한 번씩 해제됩니다. 두 경계는 반드시 `0 <= start <= end <= xs.len()`을
만족해야 합니다. 빈 범위는 리스트를 그대로 유지합니다.

**아래쪽 그룹은 메모리를 할당합니다.** `List`는 `Iterator`를 구현하지 않습니다.
`chunks`, `windows` 및 `enumerate`는 `List` 자체의 메서드이며, 각각 결과를 반환하기
전에 전체 결과를 생성합니다. 따라서 100만 개 원소가 있는 리스트에서 `xs.chunks(n)`을
호출하면 결과를 전부 소비하는지 여부와 관계없이 100만 개 원소 분량의 청크를 할당합니다.
지연(lazy) 형태도 존재하며 `Iterator`를 구현하는 `iter()`를 통해 접근할 수 있습니다:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — lazy
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — lazy
xs.iter().enumerate()     // lazy
```

### 검색 {#searching}

```verum
xs.contains(&value) -> Bool                    // T: Eq
xs.position(&value) -> Maybe<Int>              // T: Eq
xs.rposition(&value) -> Maybe<Int>             // T: Eq
xs.position_by(|x| pred(x)) -> Maybe<Int>
xs.binary_search(&value) -> Result<Int, Int>   // T: Ord
xs.binary_search_by(|probe| cmp)
xs.binary_search_by_key(&target, |x| key(x))
xs.partition_point(|x| pred(x)) -> Int
```

### 변환 {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // clone into a new List
```

### 예제 {#example}

```verum
let mut words = ["hello", "world", "verum"];
words.sort();
words.dedup();
for (i, w) in words.iter().enumerate() {
    print(f"{i}: {w}");
}

let counts: Map<Int, Int> = words.iter()
    .map(|w| w.len())
    .fold(Map.new(), |mut m, len| {
        *m.entry(len).or_insert(0) += 1;
        m
    });
```

### 함정 — `swap_remove`는 순서를 파괴합니다 {#pitfall-swapremove-destroys-order}

`swap_remove(i)`는 마지막 원소와 맞바꾸기 때문에 O(1)입니다. 순서가
중요하다면 `remove(i)`(O(n))를 사용하시기 바랍니다.

---

## `Map<K, V>` — 해시 맵 {#map-hash-map}

`K: Hash + Eq`를 사용하는 해시 맵입니다.
[소스 구현](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)은
Robin Hood 탐사(probing)를 사용하며, 인터프리터는 별도의 런타임 표현을 사용합니다.
이로 인해 발생하는 API 제한 사항은 [Map 지원 현황](#map-support)을 참조하시기 바랍니다.

두 맵은 동일한 키를 포함하고 대응하는 각 값이 동등하게 비교되면 삽입 순서와
무관하게 동등한 것으로 비교됩니다. `V: PartialEq`는 비교를 지원하며,
`V: Eq`는 맵에 반사적(reflexive) 동등성을 추가로 부여합니다. 키와 값은 `Debug`를
구현하지 않고도 참여할 수 있습니다.

이 섹션의 시그니처와 호출 형태는 독립 실행형 프로그램이 아니라 참조용 발췌문입니다.
전체 조회 예제는 [컬렉션 쿡북](/ko/docs/cookbook/collections#map-values-and-mutable-access)을
참조하시기 바랍니다.

### 생성 {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### 크기 {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### 접근 {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // panics on missing
```

`get`은 키를 값으로 받아 `Maybe` 안에 담긴 `V`를 반환하며, 맵의 값 슬롯에 대한
참조를 반환하지 않습니다. 이는 깊은 복사(deep copy)를 보장하는 것이 아니므로,
참조를 포함하는 값은 여전히 다른 객체를 별칭(alias)으로 가리킬 수 있습니다.
`get_mut`은 키를 대여하며, 키가 존재할 때 저장된 값에 대한 가변 참조를 반환합니다.
해당 참조를 통해 `*value`를 교체하면 원래 맵이 갱신됩니다.

엔트리 삽입, 삭제, 비우기, 용량 예약, 축소 또는 그 외 테이블을 재구성하는 연산
전에는 맵을 살아 있게 유지하고 반환된 대여를 종료해야 합니다. 이러한 연산은
슬롯을 제거하거나 재배치할 수 있습니다. `&mut V`를 통해 저장된 값을 변경하는
동안에는 맵의 구조를 동시에 변경할 수 없습니다. 이는 유효성 요구 사항이며,
오래된 참조의 모든 사용이 감지된다고 주장하는 것은 아닙니다.

### 변경 {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // returns old value if any
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter yields (K, V)
```

`m.insert_if_absent(key, value)`를 사용하면, 비어 있는 키에 대해서는 새로 저장된
값에 대한 가변 참조와 함께 `Result.Ok`를 반환합니다. 중복된 키는 기존에 저장된 키와
값을 보존합니다. 이 경우 `Result.Err`는 전달된 값을 호출자에게 되돌려 줍니다.
엔트리를 제거하거나 용량을 예약하기 전에 가변 대여를 종료하시기 바랍니다.

### Map 지원 현황 {#map-support}

집중적인 인터프리터 검사는 존재하는 키와 누락된 키, `get_mut`을 통한 스칼라
교체 및 중첩 배리언트 값 내부의 변경을 다룹니다. 이후의 `get`은 변경된 엔트리를
관찰합니다. 이것이 완전한 Map 지원을 입증하지는 않습니다.

소스 메서드와 런타임 표현은 하나의 엔트리 레이아웃을 공유하지 않습니다. 소스는
키, 값, 해시 및 탐사 거리를 포함하는 슬롯을 사용하는 반면, 인터프리터는 키/값
쌍을 저장합니다.

`get_key_value`와 `remove_entry`를 포함하여 소스 레이아웃에 접근하는 Entry API 및
기타 메서드는 여전히 불완전합니다. 실패는 빈 맵에만 국한되지 않습니다. `get`이
성공한다고 해서 이러한 메서드들이 동일한 테이블을 올바르게 읽을 수 있는 것은
아닙니다. 이터레이터 헬퍼와 맵 복사에도 [미해결 결함](#open-defects-in-collections)에
나열된 별도의 제한 사항이 있습니다.

삽입 또는 갱신(insert-or-update) 코드에는 `get` 또는 `get_or` 뒤에 `insert`를
사용하시기 바랍니다. [쿡북](../cookbook/collections.md#the-entry-api)에서 이 패턴을
확인할 수 있습니다. 이러한 인터프리터 결과가 네이티브 AOT 지원, 일반적인 Entry API
지원 또는 모든 대여 무효화 규칙의 강제를 입증하지는 않습니다.

### Entry API — 이중 조회 없는 삽입 또는 갱신 {#entry-api-insert-or-update-without-double-lookup}

```verum
type MapEntry<K: Hash + Eq, V> is
    | Occupied(OccupiedEntry<K, V>)
    | Vacant(VacantEntry<K, V>);

m.entry(key) -> MapEntry<K, V>

entry.or_insert(default) -> &mut V
entry.or_insert_with(|| compute()) -> &mut V
entry.or_insert_with_key(|k| compute(k)) -> &mut V
entry.or_default() -> &mut V           // V: Default
entry.and_modify(|v| mutate(v)) -> MapEntry<K, V>
entry.key() -> &K

// On Occupied only:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // returns old
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### 순회 {#iteration-1}

| 메서드 | 이터레이터 | 항목 |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; 맵을 소비합니다 |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; 엔트리를 소비합니다 |

맵 드레인에서 `next()`를 호출할 때마다 점유된 키와 값 한 쌍을 호출자에게
이동시킵니다. 드레인을 조기에 드롭하면 남은 엔트리들이 드롭됩니다. 빈 맵은
이후 삽입을 위해 용량을 유지합니다.

`keys()`와 `values()`는 이터레이터를 반환합니다. 진행하려면 `next()`를 호출하고,
모두 소진되면 `Maybe.None`을 반환합니다. `keys_list()`와 `values_list()`는 소유된
값들을 리스트로 수집하며 해당 항목 타입에 대해 `Clone`을 요구합니다. 키 또는 값
이터레이터의 경우 `len()`은 여전히 사용 가능한 엔트리 수를 셉니다. `next()`가
성공하면 이 개수가 1씩 줄어듭니다. 빈 맵에 대한 이터레이터의 길이는 0입니다.
이러한 연산은 채워진 맵과 빈 맵 모두에 대해 인터프리터 커버리지를 갖추고 있습니다.

인터프리터는 이 예제에서 두 필드를 제자리에서 읽고 76을 계산합니다.
macOS에서는 네이티브 프로그램이 세그멘테이션 폴트(segmentation fault)로 종료됩니다.

```verum
fn main() {
    let mut scores: Map<Int, Int> = Map.new();
    scores.insert(3, 7);
    scores.insert(5, 11);

    let mut entries = scores.iter();
    let mut total = 0;
    while let Maybe.Some((key, score)) = entries.next() {
        total += *key * *score;
    }
    assert(total == 76);
}
```

**순회 순서는 지정되지 않습니다(UNSPECIFIED).** `Map`은 툼스톤(tombstone)을
사용하는 개방 주소법(open-addressed) 해시 테이블이며 `resize` 시 엔트리를
이동시키므로, 순서는 해시와 삽입 이력의 함수입니다. 예를 들어 `zebra, apple, mango, kiwi`를
삽입하고 키를 순회하면 `mango kiwi apple zebra`가 나올 수 있습니다.
`core/collections/map.vr`의 어떤 부분도 이와 다른 순서를 약속하지 않으며,
아래의 `Hash` 구현도 같은 이유로 의도적으로 순서 독립적입니다. 순서가 필요할 때는
키를 정렬하시고, 테스트에서 `Map`의 순회 결과를 리터럴과 직접 비교하지 마시기 바랍니다.

공유 순회는 맵에 소유권을 유지합니다. 아핀 키와 값은 여러 키가 해시를 공유할 때를
포함하여 반환된 참조를 통해 검사할 수 있습니다. `into_iter()`는 각 키와 값의
소유권을 호출자에게 이전합니다.

`iter_mut()`은 맵을 배타적으로 대여하고 공유 키와 가변 값을 산출합니다. 반환된
값을 통한 쓰기는 `get()`에서 보이는 엔트리를 변경합니다. `values_mut()`은 가변
값만 산출합니다. 이터레이터와 대여된 엔트리의 사용이 끝날 때까지 맵을 살아 있게
유지해야 합니다. `drain()`은 엔트리를 제거하고 소유된 쌍을 산출합니다.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Entry API 스케치 {#entry-api-sketches}

이 참조용 스케치들은 선언된 Entry API를 설명하며 위의
[인터프리터 제한 사항](#map-support)을 그대로 따릅니다.

```verum
// count words
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// group by key
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// insert or update
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### 함정 — 순회 중 변경 {#pitfall-mutating-while-iterating}

이터레이터가 사용 중인 동안에는 맵을 삽입, 삭제, 비우기 또는 크기 조정하지 마시기
바랍니다. 변경 사항을 수집한 뒤 순회 이후에 적용하거나, `retain`을 사용하십시오.

---

## `Set<T>` — 해시 셋 {#set-hash-set}

`T: Hash + Eq`.

### 생성 {#construction-2}

| 생성자 | 결과 |
|---|---|
| `Set.new()` | 빈 셋 |
| `Set.with_capacity(cap)` | 최소 `cap`개의 원소를 담을 수 있는 공간을 가진 빈 셋 |
| `Set.from(values)` | 배열에서 중복을 제거한 고유한 값들을 담은 셋 |

### 크기 및 접근 {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // returns the stored value
```

`s.iter()`는 셋을 대여하며 항목 타입은 `&T`입니다. `s.into_iter()`와 `s.drain()`은
모두 소유된 원소를 산출합니다. 중복 값을 삽입하면 `false`를 반환하고 기존에
저장된 키를 보존합니다. `Clone`을 구현한 원소를 가진 셋을 복제하면 독립적인
셋이 생성됩니다. macOS에서는 `Set<Text>`를 생성하고 복사하거나 사용자 정의
소멸자를 가진 키를 저장하는 네이티브 프로그램이 실행 중 종료될 수 있습니다.

셋 드레인은 제거된 키를 건너뜁니다. 모두 소진된 후 `next()`를 추가로 호출하면 `Maybe.None`을 반환합니다.

`find(predicate)`는 순회 순서에서 조건자와 일치하는 첫 번째 키를 `Maybe.Some`으로
반환하거나, 일치하는 키가 없으면 `Maybe.None`을 반환합니다. 반환된 참조는 셋에
저장된 키를 대여합니다.

### 변경 {#mutation-2}

```verum
s.insert(value) -> Bool        // true if it was new
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // remove + return the stored value
s.replace(value) -> Maybe<T>   // replace if present
s.clear()
s.retain(|v| pred(v))
```

`replace(value)`는 누락된 키를 삽입하고 `Maybe.None`을 반환합니다. 동등한 키가
있는 경우 셋은 전달된 키를 저장하고 이전 키를 `Maybe.Some`으로 반환합니다.
`into_list()`는 셋을 소비하고 지정되지 않은 순서로 키를 반환합니다. 반환된
리스트는 저장된 모든 키의 소유권을 유지합니다. 두 연산 모두 `Hash`와 `Eq`를
구현한 아핀 키를 허용합니다.

### 집합 대수 {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — a NEW set, not an iterator
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**네 가지 연산 모두 즉시(eagerly) 생성된 `Set<T>`를 그대로 반환합니다.** 예를 들어
`union`은 `self`를 복제하고 상대측 원소를 삽입합니다. 이들은 지연 뷰가 아니므로
`.collect()`할 대상이 없고, `Set<T>`에는 `.copied()`도 없습니다. 따라서 각 연산은
`T: Clone`을 요구합니다.

`a.extend_from_set(&b)`는 키를 추가하며 두 셋에 동등한 키가 있을 경우 `a`에 있는
대표 값을 보존합니다. `a.remove_from_set(&b)`는 공통 키를 제거합니다.
`a.symmetric_difference_update(&b)`는 공통 키를 제거하고 `b`에만 있는 키를
추가합니다. 각 갱신 연산은 호출 기간 동안 원본 셋을 대여합니다.

제자리 교집합(in-place intersection) `a.retain_from_set(&b)`는 `a`의 키 중 `b`에
동등한 키가 없는 모든 키를 제거합니다. 살아남은 각 키는 수신 셋에서 원래 값을
유지합니다. 이 연산 역시 아핀 키를 허용합니다.

### 예제 {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### 프로토콜 구현 {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // order-independent
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// 추가로 &Set<T>에 대한 집합 연산자: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// 및 제자리 연산 BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

`Eq`와 `Hash` 구현은 순서 독립적입니다. 즉, 원소는 같지만 삽입 순서가 다른
두 셋은 동등하게 비교되고 동일한 해시값을 가집니다. 구현이 내부 `Map<T, ()>`에
위임되므로 맵의 순서 독립적 불변성으로부터 셋의 의미론이 자연스럽게 도출됩니다.

---

## `Multiset<T>` — 중복도를 가지는 해시 백 {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. `Set<T>`의 일반화로, 모든 원소가 1 이상의 정수 **중복도(multiplicity)**를
가집니다. 이미 존재하는 값을 삽입하면 중복도가 증가하고, 제거하면 감소하며, 0에
도달하면 해당 엔트리가 축출됩니다.

`Set<T>`가 `Map<T, ()>`를 기반으로 하는 것과 정확히 같은 방식으로 `Map<T, Int>`를
기반으로 하며, 동일한 Robin-Hood 해싱과 동일한 원소당 분할 상환 O(1) 연산을 제공합니다.

### 두 가지 서로 다른 크기 {#two-distinct-sizes}

멀티셋에는 자연스러운 두 가지 "크기" 개념이 있으며 둘 다 제공됩니다:

| 메서드 | 반환값 | 비용 |
|---|---|---|
| `distinct_len()` | 고유 원소 수 (= \|support\|) | O(1) |
| `cardinality()` | 중복도의 합 (Σ counts) | O(1) — 캐시됨 |

선택을 강제하기 위해 더 이상 사용되지 않는 `len()`은 **제공되지 않습니다**.
`Set.len()`에는 하나의 답만 있지만 `Multiset.len()`에는 두 가지 답이 있을 수
있으므로, 호출자가 직접 선택하도록 하여 조용한 잘못된 크기 버그를 방지합니다.

### 생성 {#construction-3}

| 생성자 | 동작 |
|---|---|
| `Multiset.new()` | 빈 백을 생성합니다. |
| `Multiset.with_capacity(cap)` | 고유 키를 위한 버킷을 미리 할당합니다. |
| `Multiset.try_with_capacity(cap)` | 백 또는 `AllocError`를 반환합니다. 용량 오버플로는 요청된 크기를 보존합니다. |
| `Multiset.from(values)` | 키 배열을 받아 각 출현 횟수를 셉니다. |
| `Multiset.from_counts(pairs)` | 키와 개수 쌍의 배열을 받습니다. 양수 개수는 합산됩니다. 0 이하의 개수는 아무것도 추가하지 않습니다. |

두 배열 생성자 모두 키의 소유권을 가져갑니다. 키에는 `Hash + Eq`가 필요합니다.
대여 기반 조회와 제거는 `Clone` 구현이 없는 키에서도 동작합니다.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### 접근 {#access-2}

```verum
m.distinct_len() -> Int        // |support|
m.cardinality()  -> Int        // Σ multiplicities
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // multiplicity of v (0 if absent)
m.contains(&v) -> Bool         // count(v) > 0
```

### 변경 {#mutation-3}

```verum
m.insert(value)            -> Int      // returns new multiplicity
m.insert_n(value, n)       -> Int      // increment by n; n ≤ 0 is a no-op
m.remove(&value)           -> Int      // decrement by 1; saturates at 0
m.remove_n(&value, n)      -> Int      // decrement by n; saturates
m.remove_all(&value)       -> Int      // evict entirely; returns evicted count
m.clear()
m.retain(|v, count| pred(v, count))    // keeps `cardinality` consistent
```

실패 가능(fallible) 대응 메서드(`try_insert`, `try_insert_n`, `try_reserve`)는
확장 시 패닉 대신 `Result<_, AllocError>`를 반환합니다.

### 대수적 연산 {#algebraic-operations}

(ℕ, +, max, min) 위의 표준 멀티셋 대수(Knuth TAOCP §4.6.3)입니다:

| 연산 | 원소별 의미론 | 표기 |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (멀티셋 서로소 합) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint`는 멀티셋 정의를 따릅니다
(각각 모든 원소의 중복도 ≤, ≥, 공통 지지집합(support) 없음).

### 순회 {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — distinct + multiplicity
m.distinct_iter()              // Iterator<&T>                  — distinct only
m.to_list()       -> List<T>   // expand by multiplicity (cardinality entries)
m.to_count_list() -> List<(T, Int)>   // (element, count) without expansion
```

두 커서 모두 저장된 키를 빌려줍니다. 대수 메서드로 또 다른 소유된 백을 생성하거나
`to_list` 또는 `to_count_list`로 내용을 펼치려면 `T: Clone`이 필요합니다.

`retain` 조건자가 예외를 던지면 이미 거부된 엔트리는 제거된 상태로 남습니다.
백은 살아남은 키들의 올바른 총 중복도를 유지합니다.

macOS에서는 이미 두 번 존재하는 아핀 키를 세 번 더 추가하면 네이티브 실행 파일에서
잘못된 중복도를 반환할 수 있습니다. 인터프리터는 5를 반환합니다.

### 통계 {#statistics}

```verum
m.mode() -> Maybe<&T>          // element with largest multiplicity (ties broken arbitrarily)
```

### Multiset과 Set 중 선택 기준 {#when-to-choose-multiset-vs-set}

* **Set** — 정체성 / 멤버십만 필요할 때("x가 존재하는가?").
* **Multiset** — 빈도 집계가 필요할 때("x가 몇 번 나타났는가?"). 통계적 집계, 개수를 유지하는 중복 제거, MVCC 백 의미론, 단단체-멀티셋(simplicial-multiset) 구조, 프랙탈-홀론 서브홀론 멀티셋.

### 프로토콜 구현 {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // every element same multiplicity
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

멀티셋 동등성은 구조적입니다 — 동일한 지지집합(support)과 동일한 원소별 중복도를
가집니다. 원소는 같지만 삽입 순서가 다른 두 멀티셋은 동등하게 비교됩니다.

---

## `Deque<T>` — 양방향 큐 {#deque-double-ended-queue}

링 버퍼입니다. 양 끝에서의 push/pop이 O(1)입니다.

| 생성자 | 동작 |
|---|---|
| `Deque.new()` | 빈 덱을 생성합니다. |
| `Deque.with_capacity(cap)` | 최소 `cap`개의 원소를 위한 공간을 미리 할당합니다(할당 실패 시 패닉). |
| `Deque.try_with_capacity(cap)` | `Maybe<Deque<T>>`를 반환하는 실패 가능한 사전 할당입니다. |
| `Deque.from(list)` | 소유된 `List<T>`에서 원소를 이동시킵니다(`From<List<T>>`). |
| `Deque.from_list(&list)` | 대여된 `List<T>`에서 원소를 복제합니다(`T: Clone`). |
| `Deque.from_iter(iter)` | 임의의 `Iterator<Item = T>`를 소비하여 덱을 구성합니다. |
| `deque(&[1, 2, 3])` | 슬라이스에서 원소를 복제하는 편의 헬퍼입니다(`core.collections`에서 재내보내기됨, `T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = front
q[i]                      // panics on OOB
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>`는 `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>` 및 `Length`를 구현합니다.

FIFO(`push_back` + `pop_front`) 또는 LIFO(`push_back` + `pop_back`)로 사용하시기 바랍니다.

`Deque<&Int>`의 앞쪽에서 원소를 제거하면 저장된 참조가 반환됩니다. 이 참조는
참조 대상이 살아 있는 한 덱보다 오래 살 수 있습니다. 큐에 들어갔던 지역 정수에
대한 참조를 반환하는 것은 거부됩니다.

`Deque.from_iter(cursor)`는 커서를 소비하고 `next()`가 반환한 순서대로 각 항목을
추가합니다. 덱은 커서가 외부 값에 대해 가지고 있던 참조를 유지할 수 있습니다.
소비된 커서 내부로의 참조는 저장소보다 오래 살게 되므로 거부됩니다.

`q.split_off(at)`은 접미사를 원래 순서대로 새 덱으로 이동시킵니다. 처음 `at`개의
원소는 `q`에 남습니다. 분할은 아핀 원소를 지원하며, `at`이 음수이거나 `q.len()`을
초과하면 패닉을 일으킵니다.

`q.truncate(n)`은 뒤쪽에서 초과 원소를 드롭하고 할당된 용량을 유지합니다.
음수 길이는 덱을 비웁니다.

`q.resize(n, &value)`는 추가된 원소마다 `value.clone()`을 한 번씩 호출합니다.
축소할 때는 뒤쪽에서 원소를 드롭합니다. `q.intersperse(&separator)`는 원소를
새 덱으로 복제하고 각 쌍 사이에 구분자 복제본 하나를 삽입합니다. 복제본이 원본에
대한 참조를 유지할 수 있으므로, 대여된 견본(exemplar)은 결과 내 그러한 참조보다
오래 살아야 합니다.

`q.fold(seed, step)`은 앞에서 뒤로 원소를 방문합니다. `step`을 호출할 때마다
이전 누산기를 값으로 받고 현재 원소를 대여합니다. 빈 덱은 `seed`를 반환합니다.
`seed`가 지니거나, 원소에서 대여되거나, 콜백이 캡처한 참조는 원래 수명을
유지합니다.

`q.is_sorted()`는 논리적 순서대로 인접한 원소를 비교합니다. `is_sorted_by`에
전달되는 비교 함수와 `is_sorted_by_key`에 전달되는 키 함수는 원래 원소를
대여합니다. 이러한 연산은 아핀 원소에서도 동작합니다.

`q.extract_if(predicate)`는 앞에서 뒤로 각 원소를 방문합니다. 조건에 맞는 원소는
리스트로 이동시키고 나머지는 덱에 유지합니다. 둘 다 원래 순서를 보존합니다.
조건자가 예외를 던지면 모든 원소는 원래 슬롯에 그대로 남습니다.

`q.dedup()`은 연속된 동등한 값들 중 첫 번째 원소만 유지하고 제거된 개수를
반환합니다. `dedup_by`는 동등성 검사를 제공하며, `dedup_by_key`는 마지막으로
유지된 원소와 현재 원소의 키를 비교합니다. 비교 함수나 키 함수가 예외를 던지면
덱은 모든 원래 원소를 순서대로 유지합니다.

---

## `BinaryHeap<T>` / `MinHeap<T>` — 우선순위 큐 {#binaryheap-minheap-priority-queue}

최대 힙: `BinaryHeap<T>`. 최소 힙: `MinHeap<T>`. `T: Ord`.

```verum
let mut heap: BinaryHeap<Int> = BinaryHeap.new();
heap.push(8);
heap.push(5);
assert_eq(heap.push_pop(4), 8);
assert_eq(heap.replace(6).unwrap(), 5);
assert_eq(heap.pop().unwrap(), 6);
assert_eq(heap.pop().unwrap(), 4);
```

```verum
BinaryHeap.new()  BinaryHeap.with_capacity(cap)
BinaryHeap.from_list(list)   // heapify in O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // unordered drain; HeapDrain
h.drain_sorted()          // yields in heap order; HeapDrainSorted
h.into_sorted_list() -> List<T>   // ascending; `to_list` keeps heap order
h.iter()                  // unordered
```

`push_pop(value)`는 힙이 비어 있거나 입력값이 현재 최댓값 이상일 때 입력값을
그대로 반환합니다. 그렇지 않으면 이전 최댓값을 반환하고 입력값을 유지합니다.
`replace(value)`는 항상 입력값을 유지하고 이전 최댓값을 `Maybe<T>`로 반환합니다.
비어 있지 않은 힙에서 `PeekMut.replace(value)`는 가드를 소비하고 이전 최댓값을
직접 반환합니다. 세 연산 모두 반환된 원소의 소유권을 이전하며 `Ord`를 구현하는
아핀 값을 허용합니다.

`BinaryHeap.from_list(items)`는 리스트를 소비하고 기존 할당 안에서 선형 시간에
힙을 구성합니다. `into_sorted_list()`는 해당 할당 안에서 오름차순으로 원소를
반환합니다. 이 연산들과 `heap.extract_if(predicate)`는 아핀 값을 포함한 원소들을
이동시킵니다. 추출 후에는 유지된 원소들에 대해 힙 순서를 복원합니다. 조건자가
패닉을 일으키면 힙은 모든 원소를 유지합니다.

`BinaryHeap.from_iter(cursor)`는 항목을 수집하여 선형 시간에 힙을 구성합니다.
`extend`와 `try_extend`는 기존 힙에 항목을 삽입합니다. 동등한 항목은 pop될 때
중복도를 유지합니다.

`heap.iter()`는 힙 순서로 원소를 방문합니다. 비어 있지 않은 최대 힙에서 `next()`를
처음 호출하면 가장 큰 원소에 대한 참조를 산출합니다. 이 참조는 힙을 대여하며
이를 생성한 지역 커서보다 오래 살 수 있습니다.

`heap.top_k(k)`는 가장 큰 원소들을 내림차순으로 복제합니다.
`heap.bottom_k(k)`는 가장 작은 원소들을 오름차순으로 복제합니다. 둘 다 `k <= 0`이면
빈 리스트를 반환하며 중복을 포함합니다.

```verum
let items: List<Int> = [4, 1, 5, 2, 5, 3];
let mut heap = BinaryHeap.from_list(items);
let high = heap.top_k(3);
assert_eq(high[0], 5);
assert_eq(high[2], 4);
let removed = heap.extract_if(|item: &Int| *item % 2 == 0);
assert_eq(removed.len(), 2);
assert_eq(heap.pop().unwrap(), 5);
```

### 래핑을 통한 최소 힙 {#min-heap-via-wrapping}

"사용자 정의 키 기준 최소값"을 원한다면 값을 `Reverse<T>`로 감싸십시오:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### 프로토콜 구현 {#protocol-implementations-2}

| 바운드 | 프로토콜 | 타입 | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | 우선순위 순서대로 원소를 비교합니다 |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | 오름차순으로 원소를 해싱합니다 |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

동등성과 해싱은 원소들의 위치에 순위를 매기며 힙을 그대로 유지합니다.
원소와 중복도가 같은 힙들은 삽입 순서가 달라도 동등하게 비교되고 동일한 해시를
생성합니다.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — 정렬된 컬렉션 {#btreemap-btreeset-ordered}

B-트리는 `K: Ord`로 정의된 순서대로 키를 유지합니다. 각 노드는 최대 11개의 키를
보관합니다. 노드가 가득 차면 삽입 시 노드를 분할하고 중앙값 키와 그 값을 부모로
이동시킵니다.

삽입과 삭제는 키와 값을 이동시킵니다. 아핀 키는 `Ord` 구현이 필요하며 값 역시
아핀일 수 있습니다. 동등한 키는 저장된 값을 대체합니다. `insert`는 이전 값을
`Maybe.Some`으로 반환하고 엔트리 개수를 유지합니다. 새 키를 삽입하면 `Maybe.None`을
반환합니다. `get(&key)`는 동일한 정렬을 사용하며 키가 없으면 `Maybe.None`을
반환합니다.

`get_mut(&key)`는 기존 키의 값에 대한 가변 참조를 반환합니다. 대여된 값을
변경하면 엔트리가 제자리에서 갱신됩니다. `remove_entry(&key)`는 인자와 동등하게
비교되는 키를 가진 엔트리를 제거합니다. 반환된 쌍에는 저장된 키와 그 값이
포함됩니다. 두 연산 모두 키가 없으면 `Maybe.None`을 반환합니다. `pop_first()`는
가장 작은 엔트리를, `pop_last()`는 가장 큰 엔트리를 제거합니다.

`iter_mut()`은 키 순서대로 엔트리를 방문합니다. 각 쌍은 동일한 트리 노드에서 공유
키와 가변 값을 대여합니다. 키가 필드 중 하나만으로 정렬되는 경우를 포함하여,
값을 갱신한 내용은 이후의 `get`을 통해 확인할 수 있습니다.

`keys_list()`는 키를 복제하고, `values_list()`는 값을 복제하며, `to_entries()`는
각 쌍의 두 필드를 모두 복제합니다. 세 리스트 모두 키의 정렬 순서를 따릅니다.
복제는 저장된 엔트리의 필드를 대여할 수 있습니다. 해당 참조를 사용하는 동안에는
트리를 살아 있게 유지해야 합니다.

`filter`와 `partition`은 키 순서대로 엔트리마다 조건자를 한 번씩 호출합니다.
필터링은 조건자를 통과한 엔트리만 복제합니다. `fold`도 같은 순서로 엔트리를
방문합니다. 매핑된 값은 원래 엔트리의 필드를 대여할 수 있습니다. 해당 필드를
사용하는 동안 트리를 살아 있게 유지하십시오.

`into_iter()`는 트리를 소비하고 저장된 엔트리를 키 순서대로 산출합니다. 맵은
`(K, V)`를, 셋은 `T`를 산출합니다. 이터레이터를 드롭하면 남은 엔트리들이
드롭됩니다. 저장된 참조는 그 참조 대상이 살아 있는 동안 계속 사용할 수 있습니다.
엔트리를 대여하면서 이후 연산을 위해 트리를 유지하려면 `iter()`를 사용하십시오.

`drain()`은 맵을 비우고 저장된 키-값 쌍을 키 순서대로 산출합니다. 드레인
이터레이터가 아직 사용 중인 동안에도 맵은 새 엔트리를 받을 수 있습니다.
`into_keys()`와 `into_values()`는 맵을 소비하고 저장된 키 또는 값을 같은 순서로
반환합니다. `destination.append(&mut source)`는 엔트리를 대상(destination)으로
이동시키고 원본(source)을 비웁니다. 키가 같으면 대상은 기존에 저장된 키를
유지하고 값은 원본에서 가져옵니다.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

여기서 `previous`는 `Maybe.Some(34)`, `current`는 `Maybe.Some(73)`, 그리고 `prices.len()`은 `1`입니다.

### 공통 연산 (BTreeMap/BTreeSet 모두) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove`는 `T: Clone`을 요구합니다 |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap`은 `.get_mut(&k) -> Maybe<&mut V>`도 제공합니다 |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | 오름차순 정렬 |
| `.keys() / .values() / .values_mut()` | 맵 전용 |
| `.into_iter()` | 트리를 소비하고 소유된 엔트리를 산출합니다 |
| `.drain()` | 모든 엔트리를 비워냅니다 (맵은 `K: Clone, V: Clone`, 셋은 `T: Clone` 요구) |
| `.retain(\|k, v\| pred) / \|v\| pred` | 유지되는 키/값에 대해 `Clone`을 요구합니다 |
| `.clear()` |  |

### 정렬 연산 {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // smallest
m.last_key_value()  -> Maybe<(&K, &V)>    // largest
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // iterator in range (shared refs)
m.iter_mut()  m.values_mut()     // mutable iteration is whole-map
m.split_off(&key) -> BTreeMap<K,V>   // split into two halves (K: Clone, V: Clone)
```

### Entry API {#entry-api}

`Map`의 Entry API와 동일한 형태이며 (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), `BTreeEntry`의 변경 메서드에는
`where K: Clone, V: Clone` 제약이 있습니다.

### 예제 — 윈도우 기반 메트릭 {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … populate …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### 선택 가이드 {#choice-guide}

| 요구 사항 | 사용할 타입 |
|---|---|
| 키 조회, 순서 무관 | `Map<K,V>` (해시) |
| 키 조회 **+** 정렬된 순회 | `BTreeMap<K,V>` |
| 셋 멤버십, 순서 무관 | `Set<T>` |
| 셋 멤버십 **+** 정렬된 순회 / 범위 조회 | `BTreeSet<T>` |
| FIFO/LIFO 큐 | `Deque<T>` |
| 우선순위 큐 | `BinaryHeap<T>` (또는 최소 힙을 위해 `Reverse`로 래핑) |
| "그냥 리스트" | `List<T>` |

---

## 슬라이스 유틸리티 (`slice.vr`) {#slice-utilities-slice-vr}

> **상태: partial**.
> `&[T]`는 연속된 `T`의 구간에 대한 대여된 뷰(borrowed view)를 나타내는 소스 수준
> 타입이지만, VBC(Verum 바이트코드) 런타임에서는 슬라이스 수신자가 `List` 런타임
> 종류(kind)를 공유합니다. 따라서 `implement<T> [T] { ... }`에 선언되었으나
> `List<T>`에는 없는 메서드들은 `CallM`을 통해 디스패치되며 `method 'List.<name>' not found`
> 오류로 실패할 수 있습니다. 동작하는 표면(대응하는 `List<T>` 구현이 있는 메서드들)은
> `--interp` 아래에서 적합성 테스트를 거쳤습니다:
>
> | 메서드 | 적합성 |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | 지원됨 |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | 지원됨 |
> | `min`, `max`, `contains` | 지원됨 |
> | `iter()` → `SliceIter.next()` | 지원됨 |
>
> `eq_slice`, `cmp_slice`, `to_list`, `binary_search`, `partition_point`,
> `position` / `rposition`, `is_sorted`, `starts_with` / `ends_with` 같은
> 슬라이스 전용 메서드들은 해당 호출 지점에서 `&[T]`가 `List` 런타임 디스패치
> 종류를 공유하기 때문에 여전히 제한적입니다.

`&[T]`는 "연속된 `T`의 구간에 대한 대여된 뷰"를 나타내는 공유 타입입니다.
모든 컬렉션의 `.iter()`와 인덱싱은 적절한 경우 슬라이스를 산출합니다.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // sliding, size-n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // iterator of sub-slices
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // unsafe bridge (no as_mut_ptr on [T])
```

`List<T>.as_slice()`와 `List<T>.as_mut_slice()`는 슬라이스를 받는 함수들과
상호 운용할 수 있도록 `&[T]` / `&mut [T]`를 제공합니다.

### 분할을 통한 원소 교환 {#exchanging-elements-across-a-split}

가변 슬라이스의 경우 `split_at_mut(middle)`은 `middle` 이전 부분과 `middle`부터
시작하는 부분을 반환합니다. 두 부분은 동일한 소유자를 대여합니다. 각 부분의
원소를 동일한 호출에서 `swap`에 전달할 수 있습니다. 0에서 분할하면 첫 번째 부분이
비어 있게 되고, 전체 길이에서 분할하면 두 번째 부분이 비어 있게 됩니다.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

슬라이스에는 `swap(a, b)` 메서드도 있습니다. 두 인덱스는 해당 슬라이스에 대한
상대 인덱스입니다. 두 인덱스가 같으면 원소는 제자리에 유지되며, 어느 한쪽이라도
슬라이스 범위를 벗어나면 경계 단언문(bounds assertion)이 발생합니다.

### 대여된 슬라이스 검색 및 정렬 {#searching-and-ordering-borrowed-slices}

`binary_search_by_key`는 대여된 질의(query)와 각 원소에서 정렬된 키를 추출하는
함수를 받습니다. 슬라이스는 이미 해당 키 기준으로 정렬되어 있어야 합니다.
일치 항목이 있으면 일치하는 한 원소의 위치에서 `Result.Ok(index)`를 반환합니다.
일치 항목이 없으면 양 끝을 포함한 삽입 위치에서 `Result.Err(index)`를 반환합니다.

`sort_by`와 `sort_by_key`는 동등한 원소들의 원래 순서를 보존합니다. 이들은
대여된 원소를 비교하고 맞바꾸어 이동시키므로, 아핀 원소와 키도 참여할 수 있습니다.
임시 저장소는 슬라이스 길이에 비례하며 정수 위치들을 보관합니다.

```verum
mount core.collections.slice.*;

fn decade(element: &Int) -> Int { *element / 10 }

fn main() -> Int {
    let mut rows: List<Int> = [31, 9, 30, 51];
    rows.as_mut_slice().sort_by_key(decade);
    let values = rows.as_slice();
    let target = 3;
    match values.binary_search_by_key(&target, decade) {
        Result.Ok(index) => {
            if (index == 1 || index == 2) && values[1] == 31 && values[2] == 30 {
                0
            } else { 1 }
        },
        Result.Err(_) => 1,
    }
}
```

`fill`은 제공된 값(donor)을 대여하여 각 원소에 복제합니다. `fill(42)`와 같은
정수는 자동으로 대여됩니다. `copy_from`과 `copy_from_slice`는 동일한 슬라이스
길이와 `Copy` 원소를 요구합니다.

`rows.as_slice().chunks(2)`는 `rows`로부터 대여합니다. `[11, 13, 17]`에 대해
`next()`를 연속 호출하면 `[11, 13]`, 그다음 `[17]`, 그다음 `Maybe.None`을
산출합니다. `rows`가 살아 있는 동안에는 두 번째 청크를 얻은 뒤에도 첫 번째 청크를
여전히 읽을 수 있습니다. 인터프리터는 첫 번째 정확 청크(`chunks_exact`), 슬라이딩
윈도우(`windows`) 및 조건자 구분 조각(`split`)도 반환합니다.
macOS에서는 네이티브 컴파일이 `binary_search_by_key`의 슬라이스 메서드 대상이나
`sort_by`의 비교기 호출을 거부할 수도 있습니다.


---

## 구현 요약 {#implementation-summary}

| 컬렉션 | 기본 구현 | 비고 |
|---|---|---|
| `List<T>` | 확장 가능한 연속 버퍼, 배율 = 2 | `@repr(contiguous, growth = N)`으로 재정의 가능 |
| `Map<K,V>` | 소스의 Robin Hood 탐사; 별도의 인터프리터 저장소 | [Map 지원 현황](#map-support) 참조; 소스와 인터프리터가 서로 다른 엔트리 표현을 사용합니다. |
| `Set<T>` | Robin Hood `Map<T, ()>` | `Map<T, ()>`의 얇은 래퍼; 순서 독립적 `Eq`와 `Hash` 상속 |
| `Multiset<T>` | Robin Hood `Map<T, Int>` | 총 `cardinality()`와 고유 개수 `distinct_len()` 캐싱 |
| `BTreeMap<K,V>` | 최소 차수 6인 B-트리 | 노드당 최대 11개 키 |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | `T: Ord` 기준으로 정렬 |
| `BinaryHeap<T>` | 배열 기반 이진 힙 | 이진 레이아웃 |
| `Deque<T>` | 링 버퍼 | 회전(rotation)은 포인터 갱신만으로 수행 |

## 복잡도 비교 {#complexity-comparison}

| 컬렉션 | 조회 / 접근 | 삽입 | 삭제 | 양 끝 Push / Pop | 정렬 순회 |
|---|---|---|---|---|---|
| `List<T>` | 인덱스 `O(1)`; 검색 `O(n)` | 뒤 `O(1)`*, 중간 `O(n)` | 뒤 / `swap_remove` `O(1)`, 순서 유지 `O(n)` | 뒤 `O(1)`*, 앞 `O(n)` | 인덱스 순서 |
| `Deque<T>` | 인덱스 `O(1)` | 앞/뒤 `O(1)`*, 중간 `O(n)` | 앞/뒤 `O(1)`, 중간 `O(n)` | 양 끝 `O(1)`* | 삽입 / 큐 순서 |
| `Map<K, V>` | 평균 `O(1)` | 평균 `O(1)`* | 평균 `O(1)` | — | 지정되지 않음 |
| `Set<T>` | 평균 `O(1)` | 평균 `O(1)`* | 평균 `O(1)` | — | 지정되지 않음 |
| `Multiset<T>` | 평균 `O(1)` | 평균 `O(1)`* | 평균 `O(1)` | — | 지정되지 않음 |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | 최솟값/최댓값 `O(log n)` (`pop_first`/`pop_last`) | 오름차순 `Ord` 순서 |
| `BinaryHeap<T>` / `MinHeap<T>` | 최댓값/최솟값 peek `O(1)` | `O(log n)` | 최댓값/최솟값 pop `O(log n)` | `O(log n)` | `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | 평균 `O(1)` | 평균 `O(1)` | 평균 `O(1)` | LRU 축출 `O(1)` | 최근 사용 순서 |
| `Trie<V>` | 바이트 `O(\|key\|)` | 바이트 `O(\|key\|)` | 바이트 `O(\|key\|)` | — | 접두사 순회 |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | 가중치 추출당 `O(1)` | 빌드 `O(n)` (`from_weights`) | — | — | — |

*\* 크기 조정 또는 경로 압축 단계에 걸친 분할 상환(amortized) 복잡도.*

---

## 캐시 {#caches}

### `LruCache<K, V>` {#lrucache}

동등한 키를 삽입하면 그 값을 교체하고 이전 값을 반환합니다.
`get(&mut self, key: &K) -> Maybe<V>`는 일치하는 엔트리를 가장 최근에 사용된
위치로 이동시키고 소유된 복사본을 반환합니다(`V: Clone` 필요).
`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` 역시 존재하는 키를
가장 최근에 사용된 항목으로 표시하고 `hits()` / `misses()`를 갱신하지만,
`V: Clone` 없이 저장된 값을 제자리에서 가변 대여하므로 제자리(in-place)
갱신이나 `Clone`이 아닌 상태 저장 값에 적합합니다(`@noescape` 키 바운드는
반환된 `&mut V`가 오직 `&mut self`에만 연결되도록 유지하므로, `insert`,
`remove`, `clear`로 캐시를 변경하기 전에 대여를 종료하십시오).
`peek`는 엔트리의 위치를 변경하지 않고 소유된 복사본을 반환합니다(`V: Clone`).
키는 `Hash + Eq`를 요구합니다. `remove`는 아핀 값을 포함하여 저장된 값을
호출자에게 이전합니다.

```verum
mount core.collections.lru.LruCache;

fn main() -> Int {
    let mut cache: LruCache<Int, Int> = LruCache.new(2);
    cache.insert(10, 100);
    cache.insert(20, 200);
    if let Maybe.Some(slot) = cache.get_mut(&10) {
        *slot += 5;
    }
    let value = cache.get(&10).unwrap_or(-1);
    cache.insert(30, 300);
    if value == 105 && !cache.contains(&20) && cache.stats().evicted() == 1_u64 {
        0
    } else { 1 }
}
```

`stats()`는 읽기 전용 `size()`, `hits()`, `misses()` 및 `evicted()` 카운터를
제공합니다. 두 캐시 모두 1 미만의 용량을 1로 클램핑하며 `clear()` 후에도
카운터를 보존합니다.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)`은 용량과 기본 수명을 설정합니다.
`insert_with_ttl`은 개별 엔트리의 수명을 설정합니다. `get`은 단조(monotonic)
만료 기한을 확인하고 엔트리가 유효한 동안 저장된 값에 대한 참조를 반환합니다.
명시적 타입의 `Maybe<&V>`를 유지하기 전에 질의 값을 바인딩하고, 캐시를 변경하기
전에 해당 참조 사용을 완료하시기 바랍니다.

```verum
mount core.collections.ttl_cache.{TtlCache, TtlCacheConfig};
mount core.time.duration.Duration;

fn main() -> Int {
    let config = TtlCacheConfig.new(2, Duration.from_secs(300));
    let mut cache: TtlCache<Int, Int> = TtlCache.new(config);
    cache.insert(10, 100);
    cache.insert_with_ttl(20, 200, Duration.zero());
    let removed = cache.purge_expired();
    let query = 10;
    let found = match cache.get(&query) {
        Maybe.Some(value) => *value,
        Maybe.None => -1,
    };
    if removed == 1 && found == 100 { 0 } else { 1 }
}
```

`purge_expired()`는 제거된 엔트리 수를 반환합니다. 만료된 엔트리를 제거하는
조회나 정리는 `expired()`를 증가시킵니다. 용량 축출은 `evicted()`를 증가시킵니다.
나머지 통계는 `LruCache`와 동일한 접근자를 사용합니다.

macOS 네이티브 빌드에서는 첫 번째 `insert(5, 19)`가 두 캐시 모두에서 완료되고
LRU가 크기 1을 보고합니다. 그러나 이어지는 `get(&5)`는 두 캐시 중 어느 쪽에서든
잘못된 결과를 줄 수 있습니다. 인터프리터는 두 캐시 모두에서 19를 조회합니다.

---

## 확률적 스케치 {#probabilistic-sketches}

Bloom / HLL / Count-Min 트리오 — "X가 존재하는가?", "서로 다른 원소가 몇 개인가?",
"얼마나 자주 나타났는가?"에 대해 제한된 메모리로 답을 제공합니다. 각 스케치는
`core.random.secure.fill_secure`를 통해 필터별 CSPRNG 키로 시드된 HMAC-SHA256
키 해싱을 사용하므로, 적대적 입력이 이론적 오차 한계를 넘어서도록 왜곡할 수
없습니다.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // expected items
    1000,      // target FP rate × 1,000,000 (0.1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // atomic check-and-set
bf.clear();                                 // new HMAC key generated
```

Kirsch-Mitzenmacher 이중 해싱: 한 번의 HMAC 호출 → 두 개의 64비트 절반 →
`h1 + i × h2 mod m`을 통한 k개의 탐사 오프셋. 일반적인 연산 시간: 종단 간 ~150 ns.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, 0.81% error
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Mergeable sketches across processes share a 32-byte key.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

소범위 선형 카운팅(linear-counting) 보정이 포함된 Flajolet et al. 2007 방식입니다.
정밀도 `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`)이 메모리와
정확도를 제어하며, `DEFAULT_PRECISION` (`14`)은 Redis `PFCOUNT` 기본값과
일치합니다.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0.1% error (ε) at 99.9% confidence (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // may over- but never under-report
```

Cormode & Muthukrishnan 2005 방식입니다. 너비 w = ⌈e / ε⌉, 깊이 d = ⌈ln(1/δ)⌉.
포화(saturating) `UInt32` 셀을 사용하므로 40억 회 이상 관측되는 핫 아이템에서도
래핑(wraparound)이 발생하지 않습니다.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)`는 용량을 최소 1로 클램핑합니다. `offer(item)`은 처음
`capacity()`개의 항목을 유지합니다. 가득 찬 후에는 운영체제의 난수 소스에서
편향 없는 순위(rank)를 추출합니다. 이 순위가 용량보다 작으면 새 항목이 해당
슬롯을 대체합니다. 반환값은 이번 `offer`가 항목을 유지했는지 여부를 알려줍니다.
`n`개의 항목을 관측한 후, 각 항목의 유지 확률은 `min(1, capacity / n)`입니다.

```verum
mount core.collections.reservoir.Reservoir;

fn main() -> Int {
    let mut sample: Reservoir<Int> = Reservoir.new(1);
    if !sample.offer(17) { return 1; }
    let retained = sample.offer(33);
    let rows = sample.take();
    if (retained && rows[0] == 33) || (!retained && rows[0] == 17) { 0 } else { 1 }
}
```

`len()`은 유지된 표본 수를 세고, `seen()`은 입력을 버린 호출을 포함하여
`offer`에 대해 수락된 호출 수를 셉니다. 카운터는 `UInt64` 전체 범위를 지원합니다.
`UInt64.MAX`회 관측 이후에 항목을 하나 더 제공하면 표본이 변경되기 전에 패닉이
발생합니다.

`reset()`은 유지된 원소를 드롭하고 용량을 보존하며 카운트를 0으로 초기화합니다.
`take()`는 저수지(reservoir)를 소비하고 아핀 레코드 타입을 포함한 표본들을 소유된
`List<T>`로 이전합니다. 표본 원소는 `Clone`을 필요로 하지 않습니다.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // 160 vnodes default (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Ketama 호환 위치 유도 방식 — 가상 노드(virtual-node) 위치는
`sha256(node_name + "-" + decimal(vnode_idx))[..8]`을 리틀 엔디안 `UInt64`로
해석한 값입니다. memcached Ketama, Redis ring_hash, Envoy `ring_hash` 로드
밸런서와 와이어 호환됩니다.

노드 하나를 추가하거나 제거하면 전체 키 중 `key_count / node_count`개의 엔트리만
이동합니다(일관된 해싱 속성). `nodes_for_key(key, N)`은 우선순위 순서대로 — 주
노드(primary)가 먼저 오고 그다음 복제본(replica)이 오도록 — 서로 다른 N개의
노드를 반환합니다.

---

## `AliasSampler` — O(1) 가중치 표본 추출 (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

Walker의 에일리어스 기법(Vose의 `O(n)` 이중 큐 알고리즘으로 구성)은 임의의 유한 비음수 가중치로부터 이산 인덱스를 추출당 `O(1)` 시간에 뽑아냅니다. 이때 모듈로 편향(modulo bias)을 제거하기 위해 거절 표본 추출(rejection sampling)이 적용된 CSPRNG 엔트로피(`random_u64`)를 사용합니다. `core.collections.alias_sampler`에서 명시적으로 마운트하십시오(`core.collections`에서는 재내보내기되지 않습니다).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* probability + alias tables */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // 0..self.len() 범위의 인덱스
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // 추출된 항목의 복제본
    public fn len(&self) -> Int;
}
```

`AliasError`는 `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다. 가중치는 정규화되지 않아도 됩니다. 가중치가 0이면 절대 추출되지 않으며, 빈 슬라이스나 모든 가중치가 0인 벡터는 `AliasError.EmptyWeights`를 반환합니다.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="현재 적합성 상태"}
`core.collections.alias_sampler`는 적합성 인벤토리에서 **partial** 상태를 가집니다. 단위, 속성, 통합 및 회귀 스위트가 인터프리터에서 통과하며(`AliasError` 배리언트 및 샘플러 메타데이터 포함), 보다 광범위한 네이티브 AOT 동등성은 별도로 추적됩니다.
:::

---

## `UnionFindInt` 및 `UnionFind<T>` — 서로소 집합 유니온 {#unionfindint-and-unionfind-disjoint-set-union}

간선이 도착함에 따라 연결 요소를 추적하려면 서로소 집합(disjoint-set) 포레스트를
사용하시기 바랍니다. 유니온이 성공하면 두 연결 요소가 병합됩니다. 동일한 유니온을
반복하면 `false`를 반환합니다. 질의를 통해 멤버십, 연결 요소 크기 또는 모든 구성원이
공유하는 대표 원소를 확인할 수 있습니다.

### 밀집 정수 키 {#dense-integer-keys}

`UnionFindInt.new(n)`은 `0..n`의 각 정수마다 하나의 연결 요소를 생성합니다.
공유 대여는 `representative`로 포레스트를 조회할 수 있습니다. 배타적 대여를
사용하면 `find`가 경로 압축(path compression)도 함께 수행하여 이후 질의를 더
빠르게 만듭니다.

```verum
mount core.collections.union_find.UnionFindInt;

fn connected(forest: &UnionFindInt, left: Int, right: Int) -> Bool {
    forest.representative(left) == forest.representative(right)
}

fn main() -> Int {
    let mut forest = UnionFindInt.new(4);
    assert(forest.union(0, 1));
    assert(forest.union(2, 3));
    assert(!connected(&forest, 0, 3));
    assert(forest.union(1, 2));
    assert(connected(&forest, 0, 3));
    assert(forest.component_size(3) == 4);
    forest.clear();
    assert(forest.component_count() == 4);
    0
}
```

### 제네릭 키 {#generic-keys}

`UnionFind<T>`는 `Hash`와 `Eq`를 구현한 키를 허용합니다. 구별되는 각 키를 한
번만 저장하며 동등성을 사용하여 해시 충돌을 해결합니다. 연결 요소는 밀집 정수
포레스트로 추적됩니다. 소유된 키를 반환하는 `find`만 `T: Clone`을 요구합니다.

```verum
mount core.collections.union_find.UnionFind;

fn main() -> Int {
    let mut forest: UnionFind<Int> = UnionFind.new();
    forest.make(41);
    forest.make(41);
    assert(forest.len() == 1);
    assert(forest.union(41, 93));
    assert(forest.same_set(&41, &93));
    assert(forest.component_count() == 1);
    assert(forest.find(&41) == forest.find(&93));
    assert(forest.component_size(&500) == 1);
    assert(forest.len() == 2);
    0
}
```

`make`는 키 하나를 등록하고 `union`은 양 끝점을 등록합니다. 질의는 등록되지 않은
키를 그 자체의 단일 원소 집합(singleton)으로 취급하며 등록된 키 개수를 변경하지
않습니다. 유니온 이후에는 대표 원소가 바뀔 수 있으므로 멤버십을 검사하려면
`same_set`을 사용하십시오.

### 연산 비용 {#operation-costs}

| 연산 | 밀집 포레스트 |
| --- | --- |
| 공유 대여를 통한 `representative` | 랭크 기반 유니온(union by rank)으로 최악 `O(log n)` |
| `find`, `union`, `same_set`, `component_size` | 경로 압축으로 분할 상환 `O(α(n))` |
| `len`, `component_count` | `O(1)` |
| `UnionFindInt`의 `clear` | `O(n)` |

제네릭 연산은 추가로 질의된 각 키를 해싱하고 같은 해시를 공유하는 키들을
비교합니다. 모든 키가 동일한 해시를 가지면 조회 시 등록된 모든 키를 검사할 수
있습니다.

---

## 컬렉션의 미해결 결함 {#open-defects-in-collections}

기록된 채워진 맵(populated-map) 대조군은 세 가지 실패 계열을 식별합니다.
이 결과는 테스트된 인터프리터 표면에 적용되며, 완전한 네이티브 커버리지를
입증하지는 않습니다.

| 결함 | 발생하는 위치 | 근거 |
|---|---|---|
| 소스 레이아웃 접근이 실패할 수 있음: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | 채워진 맵을 포함함; 메서드와 경로에 따라 다름 | 필드 접근 실패; [Map 지원 현황](#map-support) 참조 |
| `clone`과 `partition`이 트랩(trap)될 수 있음 | 맵 복사 및 분할 | `Map.clone`과 `Map.partition`에서의 널 역참조 |
| `extend`가 수신자에서 `next`를 전혀 찾지 못함 | 한 맵을 다른 맵으로 병합 | 이터레이터가 기대되는 자리에 맵이 전달됨 |

`entry` 역시 실패하는 채워진 맵 대조군을 가지고 있습니다. 빈 맵이라는 사실만으로는
해당 실패를 충분히 설명할 수 없습니다.

기본 조회 및 갱신 연산에는 인터프리터 커버리지가 있습니다. 이것이 모든
엔트리 연산, 이터레이터 헬퍼, 용량 변경 또는 네이티브 실행 경로의 정확성을
입증하지는 않으므로, [Map 지원 현황](#map-support)을 확인하시기 바랍니다.

`keys_list()`와 `values_list()`를 포함한 키 및 값 이터레이터에는 인터프리터 실행
커버리지가 있습니다. 맵 복사는 여전히 별도의 제한 사항으로 남아 있으며,
`core.base.data`의 `Data.merge`가 `Map.clone`을 호출하여 동일한 실패를 겪을 수
있습니다.

### 우회 방법 {#workarounds}

`to_entries()`는 정상 응답하므로, 쌍을 산출하는 조회는 이에 대한 필터로 작성할 수
있습니다. `entry` 형태의 코드에서는 별도의 조회와 갱신이 연산에 적합할 경우 `get`
뒤에 `insert`를 사용하시기 바랍니다.

### 집중 점검된 동작 대조군 {#focused-working-controls}

다음 동작들은 개별 실행 대조군을 보유합니다:

* **누락된 키에 대한 `Map.get`** 은 `Maybe.None`을 반환합니다.
* **`Map.get_mut`** 은 누락된 키에는 `Maybe.None`을, 일치하는 키에는 가변 참조를
  반환합니다. 스칼라 교체와 중첩 배리언트 변경은 인터프리터에서 후속 조회를 통해
  관찰됩니다.
* **`Map.contains_key`** 는 존재하는 키에 `true`, 없는 키에 `false`를 반환합니다.
* **바이트가 동일한 리터럴에 대한 `Text` 동등성** 은 `true`이며, 서로 다른 리터럴에
  대해서는 `false`입니다.
* **`Text.from_utf8_unchecked`** 는 `as_bytes().len()`이 `len()`과 일치하는 `Text`를
  생성합니다 — 2바이트 입력 시 2바이트 출력.
* **`Reservoir.offer`** 는 `random_u64`가 제공하는 운영체제 엔트로피를 사용합니다.

실행 가능한 대조군과 연결된 모듈별 감사를 사용하여 관련 API 및 실행 백엔드를
평가하시기 바랍니다.

## 컬렉션 아키텍처 {#collection-architecture}

인터프리터에서 컬렉션 모듈마다 커버리지 수준이 다르며, 아래 표는 지원되는 표면과
알려진 제한 사항을 요약합니다.

| 모듈 | 상태 | 알려진 제한 사항 |
|---|---|---|
| `lru` | stable | — |
| `deque` | stable | — |
| `reservoir` | usable | [Reservoir](#reservoir)에서 교체, 이전 및 카운트 오버플로를 설명합니다. |
| `toposort` | partial | [그래프 컬렉션](#graph-collections)에서 정렬 및 macOS 네이티브 커버리지를 설명합니다. |
| `heap` | usable | `Heap.into_inner`가 제네릭 수신자에서 디스패치되지 않습니다 |
| `set` | usable | `into_list` 및 `extract_if` |
| `map` | partial | [Map 지원 현황](#map-support)에서 조회, 변경, 엔트리 및 이터레이터 제한 사항을 설명합니다. |
| `list` | usable | `List.of`, `from_elem`, `fill` 및 셔플 헬퍼 |
| `slice` | usable | `position`이 잘못된 메서드로 디스패치됩니다 |
| `multiset` | limited | `iter()`가 래퍼를 통해 디스패치되지 않습니다 |
| `trie` | partial | 인터프리터는 정확 조회 및 접두사 연산을 지원합니다. macOS 네이티브 실행에서는 고정 배열 키와 최장 접두사 조회에 제한이 있습니다. [바이트 트라이](#byte-trie) |
| `btree` | partial | 인터프리터는 여러 노드 분할과 병합 전반에서 삽입, 가변 조회, 저장된 엔트리 제거 및 양 끝 추출을 지원합니다. macOS에서의 네이티브 실행은 여러 노드 분할을 거치며 맵을 키우는 프로그램 실행 중 폴트가 발생할 수 있습니다. |
| `bloom` / `hyperloglog` / `count_min` | limited | 세 모듈이 공유하는 해싱 헬퍼가 모듈 경계를 넘어 해석되지 않습니다 |
| `alias_sampler` | limited | 동일한 해석 결함으로 인해 생성이 차단됩니다 |

세 가지 확률적 자료구조와 `alias_sampler`는 하나의 원인을 공유합니다:
모듈 경계를 넘는 호출이 생성 모듈 내부의 숫자 ID로 해석되기 때문에, 프로그램이
홈 모듈을 직접 마운트하지 않고 추이적으로(transitively) 도달한 표준 라이브러리
본문이 전혀 무관한 함수로 연결될 수 있습니다. 네 모듈 모두 이러한 모듈 간 호출
해석 제한 사항을 공유합니다.

---

## 함께 보기 {#see-also}

- **[base](/ko/docs/stdlib/base)** — `Iterator` 프로토콜과 어댑터.
- **[text](/ko/docs/stdlib/text)** — `Text` ("유니코드 스칼라의 컬렉션" 의미론).
- **[math](/ko/docs/stdlib/math)** — 고정 너비 비트 벡터(`core.math.bitvec.BitVec`) 및 수학적 컬렉션.
- **[sync](/ko/docs/stdlib/sync)** — 잠금 래퍼(`Mutex<List<T>>` 등).
- **[언어 → 패턴](/ko/docs/language/patterns)** — 이 타입들에 대한 슬라이스, 레코드, 나머지(rest) 패턴.
