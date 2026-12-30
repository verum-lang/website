---
sidebar_position: 2
title: "集合（collections）"
description: "List、Map、Set、Deque、BinaryHeap、BTreeMap、BTreeSet —— 每一種具備語意誠實性的集合。"
status: partial
status_detail: "直譯器一致性測試套件涵蓋全部 21 個 core.collections 子模組：LruCache（complete），以及 List、Map、Set、Multiset、Deque、BinaryHeap、BTree、Slice、TtlCache、BloomFilter、HyperLogLog、CountMinSketch、Reservoir、ConsistentHash、AdjacencyList、AliasSampler、Toposort、ByteTrie、UnionFind 與 Graph（partial）；原生 AOT 對等性則另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/zh-tw/docs/stdlib/collections"
---

# `core.collections` — 清單、映射、集合與雙端佇列 {#core-collections-lists-maps-sets-deques}

橫跨 `core/rings.toml` 中兩個相依層級（ring）、具備語意誠實性的資料結構：`collections.{list, map, set, slice}` 位於 **Ring 0（`primitive`）**（其中 `List`、`Map` 與 `Set` 會透過 `core.prelude` 自動重新匯出），而 `core.collections` 傘狀模組與其餘所有結構（雙端佇列、多重集、堆積、B-tree、快取、機率性草圖、字典樹、圖形、不交集森林與加權抽樣）則位於 **Ring 2（`data`）**。

### 選擇容器 {#choosing-a-container}

| 容器 | 排序特性 | 查詢 | 插入／推入 | 最適合用於 |
|---|---|---|---|---|
| `List<T>` | 插入順序／索引 | `O(1)` 依索引 | `O(1)` 均攤推入 | 預設動態序列（`core.prelude`） |
| `Deque<T>` | 插入順序／環形 | `O(1)` 依索引 | `O(1)` 兩端 | FIFO 佇列、滑動視窗、工作清單 |
| `Map<K, V>` | 無序（雜湊） | `O(1)` 平均 | `O(1)` 平均 | 快速鍵值查詢（`core.prelude`） |
| `BTreeMap<K, V>` | 依 `K: Ord` 排序 | `O(log n)` | `O(log n)` | 範圍掃描、確定性有序迭代 |
| `Set<T>` | 無序（雜湊） | `O(1)` 平均 | `O(1)` 平均 | 去重與成員測試（`core.prelude`） |
| `BTreeSet<T>` | 依 `T: Ord` 排序 | `O(log n)` | `O(log n)` | 有序唯一集合與最小／最大查詢 |
| `BinaryHeap<T>` | 最大堆積（最小堆積可用 `Reverse<T>`） | `O(1)` 查看頂端 | `O(log n)` | 優先佇列、排程器、Dijkstra 演算法 |
| `LruCache<K, V>` | 最近使用順序 | `O(1)` | `O(1)` 含汰除 | 固定容量的有界快取 |

## 快速入門 {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List、Map 與 Set 可透過 core.prelude 直接使用；其他結構則需明確掛載。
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

### 掛載速查表 — 根目錄重新匯出與子模組掛載 {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` 會在 `core.collections` 根目錄重新匯出核心容器與數種機率性草圖，而特化結構則必須從其定義的子模組掛載：

| 匯入介面 | 可用項目 |
|---|---|
| `core.prelude` *（自動）* | `List`、`Map`、`Set` |
| `mount core.collections.prelude.*;` | `List`、`list`、`Map`、`map`、`Set`、`set`、`Deque`、`deque`、`BinaryHeap`、`BTreeMap`、`BTreeSet` |
| `mount core.collections.{...};` *（根目錄重新匯出）* | `List`（+ 迭代器、`Drain`、`list`）、`SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`、`Map`（+ `MapEntry`、`OccupiedEntry`、`VacantEntry`、迭代器、`map`）、`Set`（+ 迭代器、`set`）、`Multiset`（+ 迭代器）、`Deque`（+ 迭代器、`deque`）、`BinaryHeap`、`MinHeap`、`Reverse`、`heap`、`min_heap`、`list_heap_sort`、`BTreeMap`、`BTreeSet`（+ 項目、迭代器、`RangeBounds`）、`TtlCache`/`TtlCacheConfig`/`TtlCacheStats`、`BloomFilter`/`BloomConfig`、`ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`、`HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`、`CountMinSketch`/`CountMinError`、常數 `DEFAULT_CAPACITY`（`4`）、`GROWTH_FACTOR`（`2`） |
| **需指定子模組掛載** *（未於根目錄重新匯出）* | `core.collections.lru.LruCache`、`core.collections.reservoir.Reservoir`、`core.collections.trie.Trie`、`core.collections.graph.{Edge, UEdge}`、`core.collections.adjacency_list.AdjacencyList`、`core.collections.toposort.{TopoGraph, TopoError}`、`core.collections.union_find.{UnionFindInt, UnionFind}`、`core.collections.alias_sampler.{AliasSampler, AliasError}` |

## 模組狀態 {#module-status}

每個 `core.collections.*` 模組都附帶明確的一致性狀態，讓你清楚知道每個模組在一致性測試套件中的覆蓋範圍。此狀態是根據 `core-tests/collections/<module>/` 在 `verum test --interp`（Tier 0 VBC 直譯器）與 `verum test --aot`（Tier 1 LLVM AOT）下實際測試模組 API 表面所得出的真值表。

:::note{title="後端覆蓋率"}

模組狀態記錄的是實際的一致性覆蓋率，並不保證直譯器與原生執行在所有集合操作上皆表現一致。各模組的稽核涵蓋不同的子集；選擇執行模式時，請參考針對特定 API 的後端限制說明。

**已知限制：**原生的 `List<Byte>` 配置在縮容並重新擴容的路徑上可能會回傳無效的控制代碼。在該路徑完成驗證前，請勿在生產環境中依賴原生的位元組清單大小調整功能。空的與非空的 `List<Byte>` 及 `List<Int>` 在縮容、推入、預留空間與數值保留檢查上皆已通過直譯器測試。這些結果僅涵蓋上述操作，並不代表所有 `List` 方法或其他集合型別。

:::

| 狀態 | 意義 |
|---|---|
| **complete** | 滿足 **stable** 所需的一切條件，再加上一致性清單為最高等級設定的覆蓋門檻：由性質測試固定代數定律、跨標準程式庫整合已驗證，且模組的稽核發現皆已完成落地或分派處理。完成狀態也要求在直譯器與原生 AOT 後端皆具備端到端檢查；僅有 **stable** 並不足以代表達到此標準。 |
| **stable** | 所涵蓋的測試套件在直譯器下通過。原生覆蓋率必須分開說明；此狀態並不代表後端對等性。請參閱[共用狀態慣例](./status-convention.md#status-keywords)。 |
| **partial** | 僅有部分 API 具備一致性覆蓋率。使用前請先查閱特定後端的限制；單憑測試通過或未被忽略，並不能作為生產環境安全性的保證。 |
| **regression-only** | 模組受上游標準程式庫或語言層級的缺陷所阻擋。公開 API 測試維持停用狀態；僅以標記為 `@ignore` 的迴歸測試來鎖定缺陷形狀。請勿在生產環境中使用。 |
| **undocumented** | 本參考文件中的說明具權威性，但該模組尚未納入 `core-tests/` 一致性測試套件的路徑中。目前頁面是依據原始碼盡力整理的快照；可能與執行期行為有所落差。 |
| **unverified** | 一致性測試套件尚未針對此模組執行，因此該列中的內容均非實測結果。與 **undocumented** 不同：該模組「已經」納入 `core-tests/`，但自從活性檢查開始要求記錄結果以來，尚未留下任何測試紀錄。 |

| 模組 | 狀態 | 一致性測試套件 |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) —— 直譯器下的縮容／重新擴容與預留檢查會保留 Byte 與 Int 數值。原生位元組清單配置在該路徑上仍不安全；請參閱上方的後端限制。其他方法的覆蓋率仍為部分覆蓋。 |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) —— 直譯器覆蓋範圍包含查詢、插入、移除以及透過 `get_mut` 進行變更。項目（entry）操作、迭代器輔助函式與映射複製仍不完整。請參閱 [Map 支援狀況](#map-support)。直譯器結果不代表具備原生覆蓋率。 |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) —— 包含單元、性質、整合與固定的迴歸測試覆蓋率。`Set.insert` 回傳 `Bool`；`Set.union` 與 `Set.intersection` 會自動解參考 CBGR（基於權能與世代的參考）參考查詢鍵。 |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) —— 建構子、借用查詢、計數代數與中斷保留在直譯器中皆可通過。原生的仿射（affine）鍵重複插入可能會回報錯誤的計數。[Multiset](#multiset-hash-bag-with-multiplicities)。 |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) —— 直譯器覆蓋範圍包含跨環繞邊界的 `get`、`get_mut`、`contains`、`clear` + 重新填充、`with_capacity`、單元素邊界案例、重複 `push_front`、排空至空後的重新填充，以及交替進行推入與彈出。 |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) —— 建構、所有變體的 `push_pop` 與 `replace`、`try_push`、單元素、任意順序插入、重複元素、清單轉換、`clear` 與批次排空，皆已透過安全的索引存取器完成覆蓋測試。 |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) —— 直譯器跨單元、性質、整合與迴歸測試套件實測了插入、可變查詢、移除、根節點分裂、合併與使用者定義鍵的排序。 |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) —— 借用存取、依鍵搜尋、仿射元素的穩定排序、連續區塊以及視窗與分割迭代器的第一個結果，皆已在直譯器中覆蓋。[Slice 公用程式](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) —— 單元、性質、整合與迴歸測試套件皆在 `--interp` 下通過，涵蓋容量鉗制（clamping）、最近使用順序更新、驅逐、碰撞、統計資料與擁有權替換值。[快取](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) —— 活躍值的借用、期限過期、清除與容量驅逐在直譯器下通過了單元、性質、整合與迴歸測試套件。[快取](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) —— 建構子、成員測試、計數器、重設、`BloomFilter.try_new` 與錯誤變體皆已覆蓋。 |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) —— 建構子、精度常數、錯誤變體以及 `merge` 的精度不符案例皆已覆蓋。 |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) —— 建構與錯誤代數皆已覆蓋。 |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) —— [Reservoir](#reservoir) 在直譯器下涵蓋填充、均勻替換、擁有權、重設與串流計數上限。 |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) —— 空環介面（`new`、`with_virtual_nodes`、`node_count`、`position_count`、`node_for_key`、`nodes_for_key`、`DEFAULT_VIRTUAL_NODES`）已覆蓋；`add_node` 整合尚未在一致性測試套件中覆蓋。 |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) —— 孤立頂點、平行邊、自環與借用邊清單已在直譯器中覆蓋。[圖形集合](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) —— 有向邊 `Edge<V, L>` 建構、欄位存取、`Clone` 以及無標籤 `UEdge<V>` 別名已在直譯器下覆蓋。 |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) —— 單元、性質、整合與迴歸測試套件在直譯器下通過，涵蓋 `AliasError` 變體與抽樣器中繼資料。 |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) —— [圖形集合](#graph-collections) 說明了在直譯器下覆蓋的相依順序、碰撞、重複邊、循環與消耗性走訪。 |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) —— 精確查詢、前綴列舉、空鍵與仿射值擁有權已在直譯器中覆蓋。[位元組字典樹（Byte trie）](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) —— 具備路徑壓縮與碰撞處理的密集（`UnionFindInt`）與泛型（`UnionFind<T>`）不交集森林已在直譯器下覆蓋。[不交集並查集](#unionfindint-and-unionfind-disjoint-set-union) |

### 位元組字典樹（Byte trie） {#byte-trie}

`Trie<V>` 接受任意位元組切片，包括空鍵。`insert` 會在精確比對時回傳先前的值。`remove` 會將該值轉移給呼叫端，並保持更長的鍵仍然可達。這兩種操作皆接受非 `Clone` 的值。`contains` 僅測試精確鍵是否存在。

`get`、`longest_prefix` 與 `entries_with_prefix` 會回傳擁有權複本，且要求 `V: Clone`。最長前綴查詢在備援時可能回傳空鍵。前綴列舉會以未指定的順序回傳完整鍵，並以迭代方式走訪深層分支。

在 macOS arm64 上，於原生程式碼中對 2048 位元組的清單支援鍵進行插入、列舉與移除皆可正常運作。在填入數個相關鍵之後執行最長前綴查詢可能會發生錯誤（fault）。原生編譯器在將固定長度陣列鍵轉換為位元組切片時，也可能會拒絕編譯。

### 圖形集合 {#graph-collections}

#### 邊詞彙（`core.collections.graph`） {#edge-vocabulary-core-collections-graph}

`core.collections.graph` 定義了由 `core.collections.adjacency_list` 與 `core.math.graph` 共用的有向邊型別。請透過 `mount core.collections.graph.{Edge, UEdge};` 直接掛載（未於 `core.collections` 重新匯出）。

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // 無標籤有向邊
```

當 `V: Clone` 且 `L: Clone` 時，`Edge<V, L>` 實作了 `Clone`。

#### `AdjacencyList<V, L>` 與 `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` 會保留頂點的插入順序。`add_edge` 會註冊兩個端點、依插入順序保留平行邊，並將標籤移入該邊中。對於孤立頂點，`out_edges_ref(&v)` 會回傳包含空清單的 `Some`。未知頂點則產生 `None`。邊清單仍維持向圖形借用的狀態。

`TopoGraph<N>` 會將每個相異節點儲存一次。節點需實作 `Hash + Eq`。當雜湊值相符時，圖形會比較鍵是否相等。重複的邊僅算作一個前置條件。每一波就緒節點皆依循頂點的插入順序。循環會回傳 `TopoError.Cycle`，並附上例如 `"node 0"` 的標籤，對應未解決節點（包含其前置條件依賴於循環的節點）之零基底插入位置。

`toposort()` 會回傳擁有權複本，並要求 `N: Clone`。`append_sorted(&mut output)` 會消耗圖形，並將原始值移至現有輸出前綴之後。發生循環時，整個輸出會保持不變。

在 macOS 上，檢查平行邊標籤的原生用戶端，以及排序具有相同雜湊值之記錄鍵的另一原生用戶端，其回傳結果可能與直譯器不同。

### 核心資料結構 {#core-data-structures}

| 檔案 | 內容 |
|---|---|
| `list.vr` | `List<T>` + 轉接器（`ListIter`、`ListIterMut`、`IntoList`、`Drain`、`list`） |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`、`OccupiedEntry`、`VacantEntry`、`MapIter`、`MapIterMut`、`MapIntoIter`、`MapKeys`、`MapValues`、`MapValuesMut`、`MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`、`SetDrain` |
| `multiset.vr` | `Multiset<T>`（具嚴格正多重性的雜湊多重集）+ `MultisetIter`、`MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`、`DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`、`MinHeap<T>`、`HeapDrainSorted`、`Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`、`BTreeSet<T>`、`BTreeEntry`、範圍迭代器 |
| `slice.vr` | 切片公用程式 —— `SliceIter`、`SliceIterMut`、`Chunks`、`ChunksExact`、`Windows` |
| `graph.vr` | 圖形邊詞彙 —— `Edge<V, L>`、`UEdge<V>` |

### 快取與機率性草圖結構 {#caches-probabilistic-sketches}

| 檔案 | 內容 |
|---|---|
| `lru.vr` | `LruCache<K,V>` —— 純容量受限的 LRU 快取 |
| `ttl_cache.vr` | `TtlCache<K,V>` —— LRU + 逐項目 TTL |
| `bloom.vr` | `BloomFilter` —— 「X 是否存在？」機率集合 |
| `hyperloglog.vr` | `HyperLogLog` —— 「有多少個相異項目？」基數估計 |
| `count_min.vr` | `CountMinSketch` —— 「X 出現了多少次？」頻率估計 |
| `reservoir.vr` | `Reservoir<T>` —— Algorithm R 均勻串流抽樣 |
| `consistent_hash.vr` | `ConsistentHashRing` —— 相容於 Ketama 的分佈雜湊環 |
| `alias_sampler.vr` | `AliasSampler`、`AliasError` —— 用於 $O(1)$ 加權抽樣的 Walker 別名法 |

每個集合都為其元素型別宣告了可用的協定。例如，`List<T>` 實作了 `IntoIterator`，而 `list.iter()` 會回傳同時實作 `Iterator` 與 `IntoIterator` 的 `ListIter<T>`。`core.collections` 中的每個集合迭代器——包含 `DequeIter<T>`、`DequeIntoIter<T>`、`MapIter<K, V>`、`MapIntoIter<K, V>`、`BTreeMapValuesMut<K, V>`、`MultisetIter<T>` 與 `MultisetDistinctIter<T>`——皆實作了 `IntoIterator`，因此任何由 `.iter()`、`.into_iter()` 或 `.values_mut()` 回傳的迭代器都能直接用於 `for` 迴圈。`Set<T>` 在迭代時需要 `T: Hash + Eq`。各集合章節均會列出複製、比較與雜湊的約束條件。若兩個相等集合的相等性不考慮插入順序，即使它們的插入順序不同，也必須產生相同的雜湊值。

---

## `List<T>` — 動態陣列 {#list-dynamic-array}

### 擁有儲存空間與借用元素 {#owned-storage-and-borrowed-elements}

`List<T>`、`Map<K, V>`、`Set<T>` 與 `Deque<T>` 皆擁有其底層儲存空間。它們的配置指標本身並不會使擁有權結果向呼叫端的區域變數借用。編譯器會將該儲存空間與實際元素、鍵或值型別所攜帶的參考區分開來：回傳 `List<Int>` 與回傳元素仍借用其他值的 `List<&Int>` 並不相同。巢狀記錄與型別別名亦保留此區別。

擁有配置空間並不會延長指向其中之檢視（view）的生命週期。回傳指向集合內部參考的回呼函式必須保留集合的生命週期，且參考的集合不能比其所指涉的對象存活得更久。當宣告來自已編譯的 cog 時，亦適用相同規則。具有相同短名稱的使用者自訂型別並不會繼承標準集合的儲存空間合約。

### 操作 {#operations}

在尾端推入或彈出需均攤 $O(1)$ 時間。索引存取需 $O(1)$ 時間。在中間插入需要 $O(n)$ 時間，因為後續元素必須移動。

| 操作 | 元素要求 | 結果 |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | 格式化每個元素並在相鄰元素之間插入分隔符號。空清單會產生空文字。 |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | 從左到右將複製的元素相加，起始值為 `T.zero()`。 |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | 從左到右將複製的元素相乘，起始值為 `T.one()`。 |
| `rows.flatten()` | 具 `T: Clone` 的 `List<List<T>>` | 回傳新的 `List<T>`，依序包含每一列經過複製的元素。空列不會貢獻任何元素。 |

### 建構 {#construction}

| 操作 | 結果 |
| --- | --- |
| `List.new()` | 建立一個空清單。外圍的 `List<T>` 型別註記可提供元素型別。 |
| `List.with_capacity(n)` | 建立一個可容納請求數量元素的空清單。配置失敗會觸發 panic。 |
| `List<T>.try_with_capacity(n)` | 回傳 `Result<List<T>, AllocError>`。負的容量會產生 `AllocError.CapacityOverflow`。 |
| `List.from(array)` | 依來源順序將擁有權陣列的元素轉移至清單中。 |
| `List.from_slice(slice)` | 將借用切片的元素複製到清單中。 |

包含仿射值的陣列會被 `List.from` 消耗。若要複製元素並保留原始陣列，請使用 `List.from_slice(&values[..])`。清單也可以攜帶指向其原始值的獨立獨佔參考。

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

成功的空間預留會維持長度不變。若清單儲存的是參考，擴充其緩衝區時會保留它們的參考目標。對元素插槽的借用必須在任何可能重新定位緩衝區的操作之前結束。特化的建構子可直接出現在 `match` 運算式中，包含元素型別為參考的情況。

`[1, 2, 3]` 會建構陣列字面值。`[0; 10]` 會將其元素重複十次。陣列字面值建構使用正規的集合宣告及其支援的建構操作。僅名為 `List` 的使用者型別、泛型型別引數或 `ArrayCoercible` 標記本身，並不會賦予該操作能力。

回傳 `List<T>` 的函式或閉包，可以將直接產生的緊密數值陣列複製到支援擴容的新清單中。這項轉換具有[特定的回傳邊界限制](../language/types.md#returning-an-array-as-a-list)；它並不適用於所有陣列型別的運算式或函式引數。

### 容量與大小 {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` 與 `Deque.len()` 可從 `pure fn` 中呼叫，包含容器持有仿射元素的情況。兩者皆會借用容器並使其元素保持存活。

### 存取 {#access}

| 操作 | 結果 | 越界或為空時 |
|---|---|---|
| `xs[i]` | 位於索引 `i` 的元素 | Panic |
| `get(i)`、`first()`、`last()` | `Maybe<T>` | `None` |
| `get_mut(i)`、`first_mut()`、`last_mut()` | `Maybe<&mut T>` | `None` |

使用可變存取器來就地編輯元素。查詢成功會賦予呼叫端對該插槽的獨佔存取權。在該借用最後一次使用之後，清單才能再次擴容或移動。負數索引同樣會回傳 `None`。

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

### 原始指標 {#raw-pointers}

`xs.as_ptr()` 回傳 `*const T`。擁有獨佔存取權時，`xs.as_mut_ptr()` 回傳 `*mut T`。在使用指標期間，請保持擁有者存活並確保配置空間穩定。已初始化的範圍包含 `xs.len()` 個元素。零容量的清單可能會回傳空指標（null pointer）。

`List<Byte>.new()`、`List<Byte>.with_capacity(n)` 以及具有已宣告 `List<Byte>` 目標的字面值會以連續位元組儲存。當泛型程式碼的元素型別解析為 `Byte` 時，也會取得相同的記憶體佈局。這些清單可以向外部函式提供原始位元組跨度（byte span）。

由主機提供或從位元組碼載入的清單，可能會將每個位元組儲存在較寬的值插槽（value slot）中。兩個指標方法在核發多元素跨度之前都會先檢查步幅（stride）。索引、迭代與借用切片也可搭配這些較寬的插槽運作。若要從此類清單取得連續位元組，請建立緊密排列的擁有者並複製元素。

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

對於以 Value 插槽支援的 `List<Int>` 與 `Deque<Int>` 配置，透過 `as_ptr()` 與 `as_mut_ptr()` 進行的 8 位元組原始讀寫（`ptr_read`、`ptr_write`）會跨 Tier 0 與 Tier 1 追蹤匯出的堆積支援空間，以確保 Verum 的 Value 插槽表示法能一致地解碼與編碼，並在底層空間釋放前撤銷權限。原始配置、緊密排列的 `List<Byte>` 與外部緩衝區仍保有純粹的機器字組語意；外部 API 仍要求各自明確的純量或記錄佈局。

### 變更操作 {#mutation}

| | |
|---|---|
| `xs.push(value)` | 附加一個元素。 |
| `xs.try_push(value) -> Result<(), AllocError>` | 擴容失敗時會回傳配置器錯誤，並保留現有的元素與容量。被拒絕的值會被丟棄（dropped）。 |
| `xs.pop() -> Maybe<T>` | 移出最後一個元素。 |
| `xs.pop_front() -> Maybe<T>` | 移出第一個元素。空清單會回傳 `None`。 |
| `xs.append(&mut other)` | 依序將所有元素移至尾端。被清空的清單會保留其容量。 |
| `xs.split_off(at) -> List<T>` | 將從 `at` 開始的後綴移入新的清單。 |
| `xs.extract_if(predicate) -> List<T>` | 將符合條件的元素移入新的清單。兩個清單皆保留其原始順序。若述詞發生 panic，來源清單會保留其所有元素。 |
| `xs.insert(index, value)` | 將值移入清單，並將後續元素向右移動一個位置。 |
| `xs.remove(index) -> T` | 移出儲存的元素，並將後續元素向左移動。回傳值所攜帶的參考仍借用其原始參考目標。 |
| `xs.swap_remove(index) -> T` | 移出位於 `index` 的元素，並以 $O(1)$ 時間用最後一個元素填補空缺。 |
| `xs.swap(i, j)` | 就地交換兩個元素。索引相同時清單保持不變。 |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | 從迭代器擴充 |
| `xs.retain(\|x\| pred(x))` | 僅保留符合條件的元素 |
| `xs.dedup()` | 移除連續的重複項目（`T: Eq`） |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`，較快但不具穩定性 |
| `xs.reverse()` |  |
| `xs.fill(&value)` | 借用該值（`&T`）並為每個元素複製一次。需要 `T: Clone`。 |
| `xs.fill_with(\|\| make())` | 為每個元素呼叫一次產生器。空清單則呼叫零次。 |
| `xs.resize(new_len, value)` | `T: Clone` |

`swap` 與 `swap_remove` 在索引越界時皆會觸發 panic。它們的 `@noescape &mut self` 接收者將對清單的獨佔借用限制在該次呼叫內。若你從 `List<&Int>` 中移除一個元素，回傳的參考仍然借用原本的整數。

### 切片 {#slicing}

```verum
xs[a..b]              // panics on OOB range
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

對於 `T: Clone`，`xs.take(n)`、`xs.skip(n)` 與 `xs.slice(start, end)` 各自會回傳一個獨立擁有權的 `List<T>`。它們會依來源順序，對每個選取的位置呼叫一次元素的 `clone()`。空結果不會呼叫任何元素方法。`slice` 的兩個邊界會被限制（clamped）在清單範圍內，且結尾為不包含（exclusive）。

### 迭代 {#iteration}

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

擁有權清單迭代器會移動其元素。對於 `List<(Int, &Int)>`，每個數對都會保留其指向原始整數的參考。收集這些數對時，會依原始順序保留兩個參考。

:::caution{title="部分方法會回傳堆積位址而非元素"}
在 Tier 0 上以 `[1, 2, 3, 4]` 實測後，可運作與異常的界線並不在你直覺猜想的位置：

| 回傳正確結果 | 回傳指標或更糟的結果 |
|---|---|
| `chunks(2)`、`windows(2)` | `chunks_exact(2)`、`rchunks(2)` |
| `take(2)`、`skip(2)`、`filter`、`find` | `tail()`、`intersperse(0)`、`unique()` |
| `product()`、`is_sorted()`、`xs[i]` | `reduce(+)`、`take_while`、`split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` 正在從堆積中讀取一個毫不相干的字串。整個過程中長度與分隔符號都是正確的，這也是為什麼這問題能在冒煙測試中存活下來：只有「元素」是錯的。

**為何界線會落在那裡。**雖然 `List<T>` 宣告為 `{ len: Int, cap: Int, ptr: *mut T }`，但直接依原始指標欄位進行索引的 Tier-0 VBC 標準程式庫主體仍可能會錯誤解析元素，而能正確回傳結果的方法，是因為直譯器以原生實作攔截了它們，使其主體從未執行。共有 41 個這類攔截，相對於 96 個會觸及該指標的方法。

在該問題修復之前，請優先使用上表中受攔截的寫法，並對你依賴的任何回傳清單之方法先列印一次以確認結果。
:::

`xs.drain(start, end)` 會立即移除該半開區間。當從任一端消耗其被移除的元素時，仍可使用該清單。丟棄（dropping）迭代器會將剩餘元素各釋放一次。兩個邊界都必須滿足 `0 <= start <= end <= xs.len()`。空區間會使清單保持完好。

**下方那一組會配置記憶體。**`List` 並未實作 `Iterator` —— `chunks`、`windows` 與 `enumerate` 是 `List` 本身的方法，每個方法都會在回傳前先建構出完整結果，因此在百萬元素的清單上呼叫 `xs.chunks(n)`，不論你是否會將它們全部消耗，都會先配置相當於百萬元素份量的區塊。惰性版本確實存在，可透過確實實作了 `Iterator` 的 `iter()` 來取得：

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — lazy
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — lazy
xs.iter().enumerate()     // lazy
```

### 搜尋 {#searching}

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

### 轉換 {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // clone into a new List
```

### 範例 {#example}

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

### 常見陷阱 — `swap_remove` 會破壞順序 {#pitfall-swapremove-destroys-order}

`swap_remove(i)` 之所以是 $O(1)$，是因為它會與最後一個元素交換。若順序很重要，請使用 `remove(i)`（$O(n)$）。

---

## `Map<K, V>` — 雜湊映射 {#map-hash-map}

具備 `K: Hash + Eq` 的雜湊映射。[原始碼實作](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)採用 Robin Hood 探測法；直譯器則使用獨立的執行期表示法。由此產生的 API 限制請參閱 [Map 支援狀況](#map-support)。

無論插入順序為何，只要兩個映射包含相同的鍵，且每個對應的值皆相等，兩者即判定為相等。`V: PartialEq` 支援比較。`V: Eq` 額外賦予映射自反相等性。鍵與值無須實作 `Debug` 即可參與。

本節中的簽章與呼叫形式為參考摘錄，而非獨立可執行的程式。如需完整的查詢範例，請參閱[集合實戰手冊](/zh-tw/docs/cookbook/collections#map-values-and-mutable-access)。

### 建構 {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### 大小 {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### 存取 {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // panics on missing
```

`get` 以傳值方式接受鍵，並在 `Maybe` 中回傳 `V`；它不會回傳指向映射值插槽的參考。這並不保證是深層複製：包含參考的值仍然可能與其他物件形成別名。`get_mut` 會借用鍵，並在存在時回傳指向已儲存值的可變參考。透過該參考取代 `*value` 會更新原始映射。

在進行插入、移除或清除項目、預留容量、縮容或以其他方式重建其表格之前，請保持映射存活並結束所回傳的借用。這些操作可能會移除或重新定位插槽。透過 `&mut V` 修改已儲存的值時，不允許同時對映射結構進行變更。這是一項有效性要求；它並非宣稱所有過時參考的使用都會被偵測出來。

### 變更操作 {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // returns old value if any
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter yields (K, V)
```

使用 `m.insert_if_absent(key, value)` 時，空缺的鍵會回傳 `Result.Ok` 並附帶指向新儲存值的可變參考。重複的鍵則會保留已儲存的鍵與值。在此情況下，`Result.Err` 會將傳入的值回傳給呼叫端。在移除項目或預留容量之前，請先結束該可變借用。

### Map 支援狀況 {#map-support}

針對性的直譯器檢查涵蓋了存在與不存在的鍵、透過 `get_mut` 進行純量替換，以及在巢狀變體值內進行變更。隨後的 `get` 會觀察到變更後的項目。這並不代表具備完整的 Map 支援。

原始碼方法與執行期表示法並未共用同一套項目記憶體佈局：原始碼使用包含鍵、值、雜湊與探測距離的插槽，而直譯器則儲存鍵／值數對。

Entry API 以及其他存取原始碼佈局的方法（包含 `get_key_value` 與 `remove_entry`）仍不完整。失敗的情況並不限於空映射。一次成功的 `get` 並不代表這些方法能正確讀取同一張表格。迭代器輔助函式與映射複製也各自有列於[已知缺陷](#open-defects-in-collections)中的限制。

對於插入或更新程式碼，請使用 `get` 或 `get_or` 搭配 `insert`；[實戰手冊](../cookbook/collections.md#the-entry-api)展示了此模式。這些直譯器結果不代表具備原生 AOT 支援、通用的 entry-API 支援，或對所有借用失效規則的強制執行。

### Entry API — 不必雙重查詢即可插入或更新 {#entry-api-insert-or-update-without-double-lookup}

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

### 迭代 {#iteration-1}

| 方法 | 迭代器 | 項目 |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`；消耗映射 |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`；消耗項目 |

對映射排空器（drain）每次呼叫 `next()`，會將一個已佔用的鍵與值移轉給呼叫端。提早丟棄排空器會丟棄剩餘項目。空映射會保留其容量以供後續插入使用。

`keys()` 與 `values()` 會回傳迭代器。呼叫 `next()` 以推進它們；耗盡時會回傳 `Maybe.None`。`keys_list()` 與 `values_list()` 會將擁有權的值收集進清單中，並要求對應的項目型別實作 `Clone`。對於鍵或值迭代器，`len()` 會計算仍可用的項目數量。一次成功的 `next()` 會使此計數減一。空映射的迭代器長度為零。這些操作在非空映射與空映射上皆具備直譯器測試覆蓋率。

直譯器會就地讀取這兩個欄位並在此範例中計算出 76。在 macOS 上，原生程式會以區段錯誤（segmentation fault）終止。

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

**迭代順序是「未指定」的。**`Map` 採用帶有墓碑（tombstones）的開放定址法，且 `resize` 會移動項目，因此順序取決於雜湊值與插入歷史 —— 例如，依序插入 `zebra, apple, mango, kiwi` 後再迭代鍵，可能會產生 `mango kiwi apple zebra`。`core/collections/map.vr` 中並未承諾其他行為，且下方的 `Hash` 實作也基於相同理由刻意設計為與順序無關。當你需要特定順序時請排序鍵，且切勿在測試中將 `Map` 的迭代結果與字面值做比較。

共享迭代會將擁有權保留在映射中。即使有多個鍵共用相同雜湊值，仍可透過回傳的參考檢視仿射鍵與值。`into_iter()` 會將每個鍵與值的擁有權轉移給呼叫端。

`iter_mut()` 會獨佔借用映射，並產生共享鍵與可變值。透過回傳值進行的寫入，會改變後續 `get()` 所看到的項目。`values_mut()` 則僅產生可變值。在迭代器與其借用項目結束使用前，請保持映射存活。`drain()` 會移除項目並產生擁有權數對。

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Entry API 草圖 {#entry-api-sketches}

這些參考草圖描述了所宣告的 entry API，並仍適用上方的[直譯器限制](#map-support)。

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

### 常見陷阱 — 在迭代期間變更內容 {#pitfall-mutating-while-iterating}

請勿在迭代器使用期間對映射進行插入、移除、清除或調整大小。請收集變更並在迭代結束後套用，或改用 `retain`。

---

## `Set<T>` — 雜湊集合 {#set-hash-set}

`T: Hash + Eq`。

### 建構 {#construction-2}

| 建構子 | 結果 |
|---|---|
| `Set.new()` | 建立一個空集合 |
| `Set.with_capacity(cap)` | 建立一個至少可容納 `cap` 個元素的空集合 |
| `Set.from(values)` | 建立包含來自陣列之相異值的集合 |

### 大小與存取 {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // returns the stored value
```

`s.iter()` 會借用集合，其項目型別為 `&T`。`s.into_iter()` 與 `s.drain()` 皆會產生擁有權元素。插入重複項目會回傳 `false` 並保留已儲存的鍵。複製元素實作 `Clone` 的集合會產生一個獨立的新集合。在 macOS 上，建立並複製 `Set<Text>` 或儲存帶有自訂解構子之鍵的原生程式，可能會在執行期間終止。

集合排空器會略過已移除的鍵。耗盡之後，再次呼叫 `next()` 會回傳 `Maybe.None`。

`find(predicate)` 會回傳 `Maybe.Some` 並包含走訪順序中第一個符合條件的鍵；若述詞未匹配任何鍵則回傳 `Maybe.None`。回傳的參考向集合借用該已儲存的鍵。

### 變更操作 {#mutation-2}

```verum
s.insert(value) -> Bool        // true if it was new
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // remove + return the stored value
s.replace(value) -> Maybe<T>   // replace if present
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` 若鍵不存在則插入並回傳 `Maybe.None`。對於相等的鍵，集合會儲存傳入的鍵，並在 `Maybe.Some` 中回傳先前的鍵。`into_list()` 會消耗集合並以未指定順序回傳其鍵。清單會保留每個已儲存鍵的擁有權。這兩個操作皆接受實作 `Hash` 與 `Eq` 的仿射鍵。

### 集合代數 {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — a NEW set, not an iterator
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**這四個方法都直接回傳一個全新的 `Set<T>`**，且採用急切（eager）建構 —— `union` 會複製 `self` 並插入另一方的元素。它們不是惰性檢視，不需要 `.collect()`，且 `Set<T>` 也沒有 `.copied()`。因此每一個都要求 `T: Clone`。

`a.extend_from_set(&b)` 會加入鍵，且當兩個集合包含相等鍵時保留 `a` 中的代表鍵。`a.remove_from_set(&b)` 會移除兩者的共同鍵。`a.symmetric_difference_update(&b)` 會移除共同鍵並加入僅存在於 `b` 中的鍵。每個更新操作僅在呼叫期間借用來源集合。

就地交集 `a.retain_from_set(&b)` 會移除 `a` 中所有在 `b` 裡沒有相等鍵的鍵。每個存活的鍵在接收集合中皆保留其原始值。此操作亦接受仿射鍵。

### 範例 {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### 協定實作 {#protocol-implementations}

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
// 另包含對 &Set<T> 的集合運算子：BitOr (|)、BitAnd (&)、Sub (-)、BitXor (^)
// 以及就地運算子 BitOrAssign、BitAndAssign、SubAssign、BitXorAssign。
```

`Eq` 與 `Hash` 實作與順序無關 —— 兩個具有相同元素但插入順序不同的集合會判定為相等，並產生相同的雜湊值。其實作委派給底層的 `Map<T, ()>`，因此集合語意可直接由映射與順序無關的不變量自然導出。

---

## `Multiset<T>` — 具多重性的雜湊多重集 {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`。這是 `Set<T>` 的推廣：每個元素都帶有一個大於等於 1 的整數**多重性（multiplicity）**。插入已存在的值 → 多重性遞增；移除 → 遞減；歸零時則驅逐該項目。

其底層由 `Map<T, Int>` 支援，正如 `Set<T>` 由 `Map<T, ()>` 支援一樣 —— 採用相同的 Robin-Hood 雜湊與均攤 $O(1)$ 的單元素操作。

### 兩種不同的大小定義 {#two-distinct-sizes}

多重集有兩種自然的大小概念，兩者皆有提供：

| 方法 | 回傳 | 成本 |
|---|---|---|
| `distinct_len()` | 相異元素的數量（$= \|\text{support}\|$） | $O(1)$ |
| `cardinality()` | 多重性的總和（$\Sigma\ \text{counts}$） | $O(1)$ —— 已快取 |

這裡**刻意不提供**已棄用的 `len()` 以強制做出選擇 —— `Set.len()` 只有一種答案，而 `Multiset.len()` 會有兩種；要求呼叫端明確選擇可避免無聲的大小錯誤臭蟲。

### 建構 {#construction-3}

| 建構子 | 行為 |
|---|---|
| `Multiset.new()` | 建立一個空的多重集。 |
| `Multiset.with_capacity(cap)` | 為相異鍵預先配置桶位（buckets）。 |
| `Multiset.try_with_capacity(cap)` | 回傳多重集或 `AllocError`。容量溢位時會保留所請求的大小。 |
| `Multiset.from(values)` | 接受一個鍵陣列並計算每個鍵的出現次數。 |
| `Multiset.from_counts(pairs)` | 接受一個鍵與計數數對的陣列。正數計數會相加。零與負數計數不會產生任何影響。 |

這兩個陣列建構子都會取得鍵的擁有權。鍵需要實作 `Hash + Eq`。借用查詢與移除也適用於未實作 `Clone` 的鍵。

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### 存取 {#access-2}

```verum
m.distinct_len() -> Int        // |support|
m.cardinality()  -> Int        // Σ multiplicities
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // multiplicity of v (0 if absent)
m.contains(&v) -> Bool         // count(v) > 0
```

### 變更操作 {#mutation-3}

```verum
m.insert(value)            -> Int      // returns new multiplicity
m.insert_n(value, n)       -> Int      // increment by n; n ≤ 0 is a no-op
m.remove(&value)           -> Int      // decrement by 1; saturates at 0
m.remove_n(&value, n)      -> Int      // decrement by n; saturates
m.remove_all(&value)       -> Int      // evict entirely; returns evicted count
m.clear()
m.retain(|v, count| pred(v, count))    // keeps `cardinality` consistent
```

可失敗的對應方法（`try_insert`、`try_insert_n`、`try_reserve`）在擴容時會回傳 `Result<_, AllocError>`，而非觸發 panic。

### 代數操作 {#algebraic-operations}

基於 $(\mathbb{N}, +, \max, \min)$ 的標準多重集代數（Knuth TAOCP §4.6.3）：

| 操作 | 逐元素語意 | 記法 |
|---|---|---|
| `union(&other)` | $\max(\text{count}_a, \text{count}_b)$ | $A \cup B$ |
| `intersection(&other)` | $\min(\text{count}_a, \text{count}_b)$ | $A \cap B$ |
| `sum(&other)` | $\text{count}_a + \text{count}_b$ | $A \uplus B$（多重集互斥和） |
| `difference(&other)` | $\max(0, \text{count}_a - \text{count}_b)$ | $A - B$ |

`is_subset` / `is_superset` / `is_disjoint` 遵循多重集定義（分別對應每個元素的多重性 $\le$、$\ge$、以及沒有共同支撐集）。

### 迭代 {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — distinct + multiplicity
m.distinct_iter()              // Iterator<&T>                  — distinct only
m.to_list()       -> List<T>   // expand by multiplicity (cardinality entries)
m.to_count_list() -> List<(T, Int)>   // (element, count) without expansion
```

兩個游標皆會借出已儲存的鍵。使用代數方法建立另一個擁有權多重集，或以 `to_list` 或 `to_count_list` 展開其內容，皆需要 `T: Clone`。

若 `retain` 述詞拋出異常，已被拒絕的項目仍維持移除狀態。多重集會保留存活鍵的正確總多重性。

在 macOS 上，對已存在兩次的仿射鍵再加入三次出現次數，在原生執行檔中可能會回傳不正確的多重性。直譯器則會回傳 5。

### 統計資訊 {#statistics}

```verum
m.mode() -> Maybe<&T>          // element with largest multiplicity (ties broken arbitrarily)
```

### 何時選擇 Multiset 與 Set {#when-to-choose-multiset-vs-set}

* **Set** —— 僅需識別或成員檢查；「x 是否存在？」。
* **Multiset** —— 頻率計數；「x 出現了幾次？」。統計聚合、帶計數的去重、MVCC 多重集語意、單純多重集（simplicial-multiset）結構、碎形全息子（fractal-holon）子全息多重集。

### 協定實作 {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // every element same multiplicity
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

多重集相等性是結構性的 —— 相同的支撐集、相同的逐元素多重性。兩個具有相同元素但插入順序不同的多重集會判定為相等。

---

## `Deque<T>` — 雙端佇列 {#deque-double-ended-queue}

環狀緩衝區。兩端推入與彈出皆為 $O(1)$。

| 建構子 | 行為 |
|---|---|
| `Deque.new()` | 建立一個空的雙端佇列。 |
| `Deque.with_capacity(cap)` | 預先配置至少可容納 `cap` 個元素的空間（配置失敗會觸發 panic）。 |
| `Deque.try_with_capacity(cap)` | 可失敗的預先配置，回傳 `Maybe<Deque<T>>`。 |
| `Deque.from(list)` | 從擁有權 `List<T>` 轉移元素（`From<List<T>>`）。 |
| `Deque.from_list(&list)` | 從借用的 `List<T>` 複製元素（`T: Clone`）。 |
| `Deque.from_iter(iter)` | 消耗任意 `Iterator<Item = T>` 以建構雙端佇列。 |
| `deque(&[1, 2, 3])` | 便利輔助函式（於 `core.collections` 重新匯出），從切片複製元素（`T: Clone`）。 |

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

`Deque<T>` 實作了 `Drop`、`Clone`、`IntoIterator`、`Default`、`Ord`、`Hash`、`PartialEq`、`Eq`、`Debug`、`Display`、`FromIterator`、`Extend`、`Index<Int>`、`IndexMut<Int>`、`From<List<T>>` 與 `Length`。

可作為 FIFO（`push_back` + `pop_front`）或 LIFO（`push_back` + `pop_back`）使用。

從 `Deque<&Int>` 前端移除元素會回傳已儲存的參考。當其參考目標存活更久時，該參考可以比雙端佇列存活得更久。回傳指向已放入佇列中之區域整數的參考則會被拒絕。

`Deque.from_iter(cursor)` 會消耗游標，並依 `next()` 回傳的順序附加每個項目。雙端佇列可以保留游標對外部值所持有的參考。指向已消耗游標內部的參考會超出其儲存空間的生命週期，因此會被拒絕。

`q.split_off(at)` 會依原始順序將後綴移至新的雙端佇列。前 `at` 個元素會留在 `q` 中。分割支援仿射元素，且若 `at` 為負數或超過 `q.len()` 會觸發 panic。

`q.truncate(n)` 會從尾端丟棄多餘元素並保留已配置的容量。負數長度會清空雙端佇列。

`q.resize(n, &value)` 會為每個新增的元素呼叫一次 `value.clone()`。縮減時會從尾端丟棄元素。`q.intersperse(&separator)` 會將元素複製到新的雙端佇列中，並在每對相鄰元素之間插入一份分隔符號的複本。複製結果可能會保留對其來源的參考，因此被借用的範本必須比結果中的任何此類參考存活得更久。

`q.fold(seed, step)` 會從頭到尾走訪元素。每次呼叫 `step` 時會以傳值方式接收先前的累加器並借用目前元素。空的雙端佇列會回傳起始值 `seed`。由起始值攜帶、從元素借用或被回呼函式擷取的參考，皆保留其原始生命週期。

`q.is_sorted()` 會依邏輯順序比較相鄰元素。傳入 `is_sorted_by` 的比較函式與傳入 `is_sorted_by_key` 的鍵函式會借用原始元素。這些操作也適用於仿射元素。

`q.extract_if(predicate)` 會從頭到尾走訪每個元素。它會將符合條件的元素移入清單中，並將其他元素保留在雙端佇列中。兩者皆保留原始順序。若述詞拋出異常，每個元素仍維持在其原始插槽中。

`q.dedup()` 會保留每段連續相等值中的第一個元素，並回傳移除的數量。`dedup_by` 提供相等性測試，而 `dedup_by_key` 則比較上一個保留元素與目前元素的鍵。若比較函式或鍵函式拋出異常，雙端佇列會依序保留所有原始元素。

---

## `BinaryHeap<T>` / `MinHeap<T>` — 優先佇列 {#binaryheap-minheap-priority-queue}

最大堆積：`BinaryHeap<T>`。最小堆積：`MinHeap<T>`。`T: Ord`。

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

當堆積為空或輸入值的排名至少高於目前最大值時，`push_pop(value)` 會直接回傳輸入值。否則它會回傳舊的最大值並保留輸入值。`replace(value)` 總是保留輸入值並以 `Maybe<T>` 回傳先前的最大值。在非空堆積上，`PeekMut.replace(value)` 會消耗防護（guard）並直接回傳舊的最大值。這三個操作皆會轉移回傳元素的擁有權，並接受實作 `Ord` 的仿射值。

`BinaryHeap.from_list(items)` 會消耗清單並在其現有配置空間中以線性時間建立堆積。`into_sorted_list()` 會在該配置空間中依遞增順序回傳元素。這些操作與 `heap.extract_if(predicate)` 會移動包含仿射值在內的元素。擷取操作會為保留的元素恢復堆積順序。若述詞發生 panic，堆積會保留其所有元素。

`BinaryHeap.from_iter(cursor)` 會收集項目並以線性時間建立堆積。`extend` 與 `try_extend` 會將項目插入現有堆積。相等的項目在彈出時會保留其多重性。

`heap.iter()` 會依堆積順序走訪元素。在非空最大堆積上首次呼叫 `next()` 會產生指向其最大元素的參考。該參考向堆積借用，且可以比產生它的區域游標存活得更久。

`heap.top_k(k)` 會依遞減順序複製最大的元素。`heap.bottom_k(k)` 則依遞增順序複製最小的元素。當 `k <= 0` 時兩者皆回傳空清單，且包含重複元素。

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

### 透過包裝實作最小堆積 {#min-heap-via-wrapping}

若需要「依自訂鍵實作最小堆積」，請將值包裝在 `Reverse<T>` 中：

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### 協定實作 {#protocol-implementations-2}

| 約束條件 | 協定 | 型別 | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | 依優先順序比較元素 |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | 依遞增順序對元素進行雜湊 |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

相等性與雜湊會依元素位置排序，並使堆積保持不變。在不同插入順序下，具有相同元素與多重性的堆積會判定為相等並產生相同的雜湊值。

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — 有序集合 {#btreemap-btreeset-ordered}

B-tree 會依照 `K: Ord` 定義的順序維護鍵。每個節點最多可容納 11 個鍵。當節點滿載時，插入操作會將其分裂，並將中位數鍵及其值移入父節點。

插入與移除會移動鍵與值。仿射鍵需要實作 `Ord`，而值也可以是仿射型別。相等的鍵會取代已儲存的值。`insert` 會在 `Maybe.Some` 中回傳先前的值並維持項目數量不變。插入新的鍵則回傳 `Maybe.None`。`get(&key)` 使用相同的排序方式，並在鍵不存在時回傳 `Maybe.None`。

`get_mut(&key)` 會回傳指向現有鍵之值的可變參考。透過該借用值進行變更會就地更新該項目。`remove_entry(&key)` 會移除鍵與引數比較為相等的項目。回傳的數對包含已儲存的鍵與其值。當鍵不存在時，這兩個操作皆會回傳 `Maybe.None`。`pop_first()` 會移除最小的項目，而 `pop_last()` 會移除最大的項目。

`iter_mut()` 會依鍵的順序走訪項目。每個數對皆向同一個樹節點借用其共享鍵與可變值。即使鍵僅依其單一欄位進行排序，更新該值後仍可透過後續的 `get` 觀察到變更。

`keys_list()` 會複製鍵、`values_list()` 會複製值，而 `to_entries()` 會複製每個數對的兩個欄位。這三個清單皆遵循鍵的順序。複製結果可能會借用已儲存項目的欄位。在使用該參考期間，樹必須保持存活。

`filter` 與 `partition` 會依鍵的順序為每個項目呼叫一次述詞。過濾僅會複製通過述詞的項目。`fold` 依相同順序走訪項目。映射後的值可能會借用原始項目的欄位。使用該欄位時請保持樹存活。

`into_iter()` 會消耗樹並依鍵的順序產生其儲存的項目。映射會產生 `(K, V)`，集合則產生 `T`。丟棄迭代器會丟棄其剩餘的項目。只要其參考目標仍存活，已儲存的參考就依然可用。若要借用項目並保留樹以供後續操作，請使用 `iter()`。

`drain()` 會清空映射並依鍵的順序產生其儲存的鍵值對。當排空迭代器仍在使用時，映射仍可接受新項目。`into_keys()` 與 `into_values()` 會消耗映射並依相同順序回傳已儲存的鍵或值。`destination.append(&mut source)` 會將項目移入目標並清空來源。對於相等的鍵，目標會保留其已儲存的鍵，並取用來自來源的值。

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

此處 `previous` 為 `Maybe.Some(34)`，`current` 為 `Maybe.Some(73)`，且 `prices.len()` 為 `1`。

### 常見操作（BTreeMap 與 BTreeSet 皆適用） {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` 需要 `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` 亦提供 `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | 依遞增順序排列 |
| `.keys() / .values() / .values_mut()` | 僅適用於映射 |
| `.into_iter()` | 消耗樹並產生擁有權項目 |
| `.drain()` | 排空所有項目（映射需 `K: Clone, V: Clone`；集合需 `T: Clone`） |
| `.retain(\|k, v\| pred) / \|v\| pred` | 保留的鍵／值需要 `Clone` |
| `.clear()` |  |

### 有序操作 {#ordered-operations}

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

形狀與 `Map` 的 entry API 相同（`or_insert`、`or_insert_with`、`and_modify`、`or_default`），且 `BTreeEntry` 變更方法皆帶有 `where K: Clone, V: Clone` 約束。

### 範例 — 視窗指標 {#example-windowed-metrics}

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

### 選用指南 {#choice-guide}

| 需求 | 使用 |
|---|---|
| 鍵查詢，任意順序 | `Map<K,V>`（雜湊） |
| 鍵查詢**加上**有序迭代 | `BTreeMap<K,V>` |
| 集合成員測試，任意順序 | `Set<T>` |
| 集合成員測試**加上**有序迭代／範圍查詢 | `BTreeSet<T>` |
| FIFO/LIFO 佇列 | `Deque<T>` |
| 優先佇列 | `BinaryHeap<T>`（或以 `Reverse` 包裝實作最小堆積） |
| 「就是一個清單」 | `List<T>` |

---

## Slice 公用程式（`slice.vr`） {#slice-utilities-slice-vr}

> **狀態：partial**。
> `&[T]` 是代表連續一段 `T` 之借用檢視的原始碼層級型別，但在 VBC（Verum 位元組碼）執行期中，切片接收者共用 `List` 執行期種類，因此宣告於 `implement<T> [T] { ... }` 中卻未同時存在於 `List<T>` 上的方法，會透過 `CallM` 分派，並可能因 `method 'List.<name>' not found` 而失敗。可正常運作的 API 表面 —— 亦即具備平行 `List<T>` 實作的方法 —— 已在 `--interp` 下通過一致性測試：
>
> | 方法 | 一致性狀態 |
> |---|---|
> | `len`、`is_empty`、`first`、`last`、`get` | 支援 |
> | `slice(a,b)`、`slice_from`、`slice_to`、`split_at` | 支援 |
> | `min`、`max`、`contains` | 支援 |
> | `iter()` → `SliceIter.next()` | 支援 |
>
> 僅限切片的方法 —— `eq_slice`、`cmp_slice`、`to_list`、`binary_search`、`partition_point`、`position` / `rposition`、`is_sorted`、`starts_with` / `ends_with` —— 仍受限，因為 `&[T]` 在這些呼叫點上共用 `List` 執行期分派種類。

`&[T]` 是代表「連續一段 `T` 的借用檢視」的共享型別。所有集合的 `.iter()` 與索引操作在合理之處皆會產生切片。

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

`List<T>.as_slice()` 與 `List<T>.as_mut_slice()` 會提供 `&[T]` / `&mut [T]`，以與接受切片的函式互通。

### 跨分割點交換元素 {#exchanging-elements-across-a-split}

對於可變切片，`split_at_mut(middle)` 會回傳 `middle` 之前的部分與從該處開始的部分。這兩部分借用同一個擁有者。來自兩部分的元素可以在同一次呼叫中傳遞給 `swap`。在零處分割會使第一部分為空。在長度處分割則會使第二部分為空。

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

切片也具備 `swap(a, b)` 方法。兩個索引皆相對於該切片。索引相同會使元素留在原位，而任一索引超出切片範圍則會觸發邊界斷言失敗。

### 搜尋與排序借用切片 {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` 接受一個借用查詢以及一個從每個元素擷取有序鍵的函式。切片必須已經依該鍵排好序。命中時會回傳指向某個匹配元素的 `Result.Ok(index)`。未命中時則回傳代表插入位置（包含兩端）的 `Result.Err(index)`。

`sort_by` 與 `sort_by_key` 會保留相等元素的原始順序。它們會比較借用的元素並透過交換來移動元素，因此仿射元素與鍵皆可參與。其暫存空間與切片長度成正比，用於存放整數位置。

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

`fill` 會借用其提供者並將其複製進每個元素。諸如 `fill(42)` 的整數會自動進行借用。`copy_from` 與 `copy_from_slice` 要求切片長度相等且元素實作 `Copy`。

`rows.as_slice().chunks(2)` 會向 `rows` 借用。對於 `[11, 13, 17]`，連續呼叫 `next()` 會依序產生 `[11, 13]`、接著 `[17]`，然後是 `Maybe.None`。只要 `rows` 仍然存活，你在取得第二個區塊後仍可讀取第一個區塊。直譯器也會正確回傳第一個精確區塊、滑動視窗或依述詞分隔的片段。在 macOS 上，原生編譯也可能會拒絕 `binary_search_by_key` 的切片方法目標，或拒絕 `sort_by` 中的比較器呼叫。


---

## 實作摘要 {#implementation-summary}

| 集合 | 預設實作 | 備註 |
|---|---|---|
| `List<T>` | 可成長的連續緩衝區，倍數 = 2 | 可透過 `@repr(contiguous, growth = N)` 覆寫 |
| `Map<K,V>` | 原始碼中使用 Robin Hood 探測法；直譯器使用獨立儲存空間 | 請參閱 [Map 支援狀況](#map-support)；原始碼與直譯器使用不同的項目表示法。 |
| `Set<T>` | Robin Hood `Map<T, ()>` | `Map<T, ()>` 的輕量包裝；繼承順序無關的 `Eq` 與 `Hash` |
| `Multiset<T>` | Robin Hood `Map<T, Int>` | 已快取的總計 `cardinality()` 與相異計數 `distinct_len()` |
| `BTreeMap<K,V>` | 最小度數為 6 的 B-tree | 每個節點最多 11 個鍵 |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | 依 `T: Ord` 排序 |
| `BinaryHeap<T>` | 陣列支援的二元堆積 | 二進位記憶體佈局 |
| `Deque<T>` | 環狀緩衝區 | 旋轉僅需更新指標 |

## 複雜度比較 {#complexity-comparison}

| 集合 | 查詢／存取 | 插入 | 移除 | 兩端推入／彈出 | 有序迭代 |
|---|---|---|---|---|---|
| `List<T>` | 依索引 `O(1)`；搜尋 `O(n)` | 尾端 `O(1)`\*、中間 `O(n)` | 尾端／`swap_remove` `O(1)`、維持順序 `O(n)` | 尾端 `O(1)`\*、前端 `O(n)` | 索引順序 |
| `Deque<T>` | 依索引 `O(1)` | 前端／尾端 `O(1)`\*、中間 `O(n)` | 前端／尾端 `O(1)`、中間 `O(n)` | 兩端皆 `O(1)`\* | 插入／佇列順序 |
| `Map<K, V>` | 平均 `O(1)` | 平均 `O(1)`\* | 平均 `O(1)` | — | 未指定 |
| `Set<T>` | 平均 `O(1)` | 平均 `O(1)`\* | 平均 `O(1)` | — | 未指定 |
| `Multiset<T>` | 平均 `O(1)` | 平均 `O(1)`\* | 平均 `O(1)` | — | 未指定 |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | 最小／最大值 `O(log n)`（`pop_first`/`pop_last`） | 依 `Ord` 遞增順序 |
| `BinaryHeap<T>` / `MinHeap<T>` | 窺視最大／最小值 `O(1)` | `O(log n)` | 彈出最大／最小值 `O(log n)` | `O(log n)` | 透過 `drain_sorted` / `into_sorted_list`（`O(n log n)`） |
| `LruCache<K, V>` | 平均 `O(1)` | 平均 `O(1)` | 平均 `O(1)` | LRU 驅逐 `O(1)` | 最近使用順序 |
| `Trie<V>` | `O(\|key\|)` 位元組 | `O(\|key\|)` 位元組 | `O(\|key\|)` 位元組 | — | 前綴走訪 |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`\*（`find`）、`O(log n)`（`representative`） | `O(1)` | — | — | — |
| `AliasSampler` | 每次加權抽樣 `O(1)` | 建構（`from_weights`）`O(n)` | — | — | — |

*\* 跨越擴容或路徑壓縮步驟的均攤複雜度。*

---

## 快取 {#caches}

### `LruCache<K, V>` {#lrucache}

插入相等的鍵會取代其值並回傳先前的值。`get(&mut self, key: &K) -> Maybe<V>` 會將匹配的項目移至最近使用的位置並回傳擁有權複本（要求 `V: Clone`）。`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` 同樣會將存在的鍵標記為最近使用並更新 `hits()` / `misses()`，但會直接就地可變借用已儲存的值而無需 `V: Clone` —— 適合用於就地更新或非 `Clone` 的有狀態值（`@noescape` 鍵約束會讓回傳的 `&mut V` 僅繫結於 `&mut self`；在透過 `insert`、`remove` 或 `clear` 變更快取之前，請先結束該借用）。`peek` 則維持該項目的位置不變並回傳擁有權複本（`V: Clone`）。鍵要求 `Hash + Eq`。`remove` 會將儲存的值轉移給呼叫端，包含仿射值。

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

`stats()` 提供唯讀的 `size()`、`hits()`、`misses()` 與 `evicted()` 計數器。這兩種快取都會將小於 1 的容量限制為 1，並在 `clear()` 期間保留其計數器。

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` 用於設定容量與預設存活時間。`insert_with_ttl` 則設定個別項目的存活時間。`get` 會檢查單調遞增的截止時間，並在項目仍存活時回傳指向已儲存值的參考。在保留明確標註型別的 `Maybe<&V>` 之前請先綁定查詢，並在變更快取之前結束使用該參考。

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

`purge_expired()` 會回傳已移除的項目數量。若查詢或清除移除了過期項目，會遞增 `expired()`。容量驅逐則會遞增 `evicted()`。其餘統計資訊使用與 `LruCache` 相同的存取器。

在 macOS 原生建置中，第一次 `insert(5, 19)` 在兩種快取中皆會完成，且 LRU 會回報大小為 1。隨後的 `get(&5)` 在任一快取中皆可能產生不正確的結果。直譯器則能從兩者中取回 19。

---

## 機率性草圖結構 {#probabilistic-sketches}

Bloom / HLL / Count-Min 三重奏 —— 以有界記憶體回答「X 是否存在？」、「有多少個相異項目？」、「出現頻率有多高？」。每個草圖皆使用透過 `core.random.secure.fill_secure` 產生的逐過濾器 CSPRNG 金鑰作為種子，進行 HMAC-SHA256 金鑰雜湊，因此對抗性輸入無法使誤差偏移超過理論誤差上界。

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

Kirsch-Mitzenmacher 雙重雜湊：一次 HMAC 呼叫 → 兩個 64 位元半段 → 透過 `h1 + i × h2 mod m` 產生 k 個探測偏移量。典型操作：端到端約 ~150 ns。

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

Flajolet 等人（2007）演算法搭配小範圍線性計數修正。精度 `p ∈ [MIN_PRECISION, MAX_PRECISION]`（`4..=16`）控制記憶體與精確度；`DEFAULT_PRECISION`（`14`）符合 Redis `PFCOUNT` 預設值。

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0.1% error (ε) at 99.9% confidence (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // may over- but never under-report
```

Cormode & Muthukrishnan 2005。寬度 w = ⌈e / ε⌉，深度 d = ⌈ln(1/δ)⌉。飽和 `UInt32` 儲存格 —— 即使熱門項目超過 40 億次觀測也不會發生迴繞溢位。

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` 會將容量限制為至少 1。`offer(item)` 會保留前 `capacity()` 個項目。一旦滿載，它會從作業系統的隨機來源抽取一個無偏排序值。當該排序值小於容量時，新項目就會取代該插槽。回傳值表示此次 `offer` 是否保留了該項目。在觀測了 `n` 個項目後，每個項目的保留機率皆為 `min(1, capacity / n)`。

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

`len()` 會計算保留的樣本數，而 `seen()` 則計算已接受的 `offer` 呼叫次數，包括丟棄輸入的呼叫。該計數器支援完整的 `UInt64` 範圍。在觀測達到 `UInt64.MAX` 之後再提供一個項目，會在樣本變更前觸發 panic。

`reset()` 會丟棄保留的元素、維持容量並將計數重設為零。`take()` 會消耗蓄水池並將其樣本（包含仿射記錄）轉移至擁有權 `List<T>` 中。樣本元素不需要實作 `Clone`。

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

相容於 Ketama 的位置推導 —— 虛擬節點位置為 `sha256(node_name + "-" + decimal(vnode_idx))[..8]` 的小端序（little-endian）`UInt64`。在傳輸格式上相容於 memcached Ketama、Redis ring_hash 與 Envoy `ring_hash` 負載平衡器。

新增或移除一個節點僅會移動 `key_count / node_count` 個項目（即一致性雜湊性質）。`nodes_for_key(key, N)` 會依偏好順序回傳 N 個相異節點 —— 優先節點在前，接著是複本節點。

---

## `AliasSampler` — O(1) 加權抽樣（`core.collections.alias_sampler`） {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

Walker 別名法（透過 Vose 的 $O(n)$ 雙佇列演算法建構）使用 CSPRNG 熵源（搭配拒絕採樣以消除模偏差的 `random_u64`），以每次抽樣 $O(1)$ 的時間從任意有限非負權重中抽取離散索引。請從 `core.collections.alias_sampler` 明確掛載（未於 `core.collections` 重新匯出）。

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* 機率與別名表 */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // 位於 0..self.len() 的索引
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // 抽樣項目之複本
    public fn len(&self) -> Int;
}
```

`AliasError` 實作了 `Display`、`Debug`、`PartialEq` 與 `Eq`。權重不須先行正規化；零權重永遠不會被抽中，而空切片或全為零的權重向量會回傳 `AliasError.EmptyWeights`。

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="目前一致性狀態"}
`core.collections.alias_sampler` 在一致性清單中的狀態為 **partial**：其單元、性質、整合與迴歸測試套件皆在直譯器下通過（涵蓋 `AliasError` 變體與抽樣器中繼資料），而更廣泛的原生 AOT 對等性則另行追蹤。
:::

---

## `UnionFindInt` 與 `UnionFind<T>` — 不交集並查集 {#unionfindint-and-unionfind-disjoint-set-union}

使用不交集森林（disjoint-set forest）在邊到達時追蹤連通分量。成功的合併（union）會合併兩個分量。重複進行相同的合併會回傳 `false`。查詢可判斷成員歸屬、分量大小，或由每個成員共用的代表元素。

### 密集整數鍵 {#dense-integer-keys}

`UnionFindInt.new(n)` 會為 `0..n` 中的每個整數建立一個分量。共享借用可透過 `representative` 檢視森林。搭配獨佔借用時，`find` 還會執行路徑壓縮，使後續查詢更快速。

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

### 泛型鍵 {#generic-keys}

`UnionFind<T>` 接受實作 `Hash` 與 `Eq` 的鍵。它會將每個相異鍵儲存一次，並使用相等性比較來解決雜湊碰撞。底層以密集整數森林來追蹤分量。只有回傳擁有權鍵的 `find` 需要 `T: Clone`。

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

`make` 會註冊一個鍵，而 `union` 會註冊兩個端點。查詢會將未註冊的鍵視為其自身的單元素集合，並保持已註冊的鍵數量不變。合併之後代表元素可能會改變。請使用 `same_set` 來測試成員歸屬。

### 操作成本 {#operation-costs}

| 操作 | 密集森林 |
| --- | --- |
| 透過共享借用的 `representative` | 透過按秩合併，最壞情況為 $O(\log n)$ |
| `find`、`union`、`same_set`、`component_size` | 搭配路徑壓縮，均攤 $O(\alpha(n))$ |
| `len`、`component_count` | $O(1)$ |
| `UnionFindInt` 上的 `clear` | $O(n)$ |

泛型操作也會對每個查詢的鍵進行雜湊，並比較共用相同雜湊值的鍵。當所有鍵都具有相同雜湊值時，一次查詢可能會檢查所有已註冊的鍵。

---

## 集合中的已知缺陷 {#open-defects-in-collections}

所記錄的非空映射控制組辨識出三個失敗家族。這些結果適用於受測的直譯器表面；它們不代表具備完整的原生覆蓋率。

| 缺陷 | 出現位置 | 證據 |
|---|---|---|
| 原始碼佈局存取可能失敗：`entry`、`get_key_value`、`get_or_default`、`remove_entry`、`into_keys`、`into_values`、`invert` | 包含非空映射；與方法及路徑有關 | 欄位存取失敗；請參閱 [Map 支援狀況](#map-support) |
| `clone` 與 `partition` 可能觸發陷阱（trap） | 複製與分割映射 | `Map.clone` 與 `Map.partition` 發生空指標解參考 |
| `extend` 完全無法在其接收者上找到 `next` | 將一個映射合併到另一個映射 | 傳入預期為迭代器的地方時，實際抵達的是映射本身 |

`entry` 也有一個失敗的非空映射控制組。空映射不足以解釋該失敗原因。

基本的查詢與更新操作具備直譯器覆蓋率。這並不代表每個 entry 操作、迭代器輔助函式、容量變更或原生執行路徑皆正確無誤；請查閱 [Map 支援狀況](#map-support)。

鍵與值迭代器（包含 `keys_list()` 與 `values_list()`）具備直譯器執行覆蓋率。映射複製仍是另一項獨立限制：`core.base.data` 中的 `Data.merge` 會呼叫 `Map.clone`，因此可能會遭遇該失敗。

### 變通方法 {#workarounds}

`to_entries()` 可以正常回傳，因此產生數對的查詢可以透過對其進行過濾來實現。對於 `entry` 形式的程式碼，當分開的查詢與更新符合操作需求時，請使用 `get` 搭配 `insert`。

### 重點運作驗證控制組 {#focused-working-controls}

這些行為具備個別的執行驗證控制組：

* **未命中時的 `Map.get`** 會產生 `Maybe.None`。
* **`Map.get_mut`** 在未命中時產生 `Maybe.None`，在命中時產生可變參考。在直譯器下，純量替換與巢狀變體變更皆可透過後續查詢觀察到。
* **`Map.contains_key`** 對存在的鍵回答 `true`，對不存在的鍵回答 `false`。
* **`Text` 相等性**在位元組完全相同的字面值上為 `true`，在不同字面值上為 `false`。
* **`Text.from_utf8_unchecked`** 會建立一個 `as_bytes().len()` 與其 `len()` 相符的 Text —— 輸入兩個位元組，輸出兩個位元組。
* **`Reservoir.offer`** 使用由 `random_u64` 提供的作業系統熵源。

請使用可執行的控制組與連結的逐模組稽核報告來評估相關的 API 與執行後端。

## 集合架構 {#collection-architecture}

直譯器下各集合模組的覆蓋率有所不同；下表摘要了支援的介面與已知限制。

| 模組 | 狀態 | 已知限制 |
|---|---|---|
| `lru` | stable | —— |
| `deque` | stable | —— |
| `reservoir` | usable | [Reservoir](#reservoir) 說明了替換、轉移與計數溢位。 |
| `toposort` | partial | [圖形集合](#graph-collections) 說明了排序與 macOS 原生覆蓋率。 |
| `heap` | usable | `Heap.into_inner` 無法在泛型接收者上分派 |
| `set` | usable | `into_list` 與 `extract_if` |
| `map` | partial | [Map 支援狀況](#map-support) 說明了查詢、變更、entry 與迭代器的限制。 |
| `list` | usable | `List.of`、`from_elem`、`fill` 與隨機洗牌輔助函式 |
| `slice` | usable | `position` 分派至錯誤的方法 |
| `multiset` | limited | `iter()` 無法透過包裝器分派 |
| `trie` | partial | 直譯器支援精確與前綴操作。macOS 原生執行在固定長度陣列鍵與最長前綴查詢上有所限制。[位元組字典樹（Byte trie）](#byte-trie) |
| `btree` | partial | 直譯器支援跨節點分裂與合併的插入、可變查詢、移除已儲存項目以及兩端擷取。在 macOS 上原生執行時，若程式跨越多次節點分裂使映射成長，可能會發生錯誤（fault）。 |
| `bloom` / `hyperloglog` / `count_min` | limited | 它們共用的雜湊輔助函式無法跨模組邊界解析 |
| `alias_sampler` | limited | 建構受阻於相同的解析缺陷 |

這三個機率性結構與 `alias_sampler` 共用同一個成因：跨模組邊界的呼叫是透過來源模組內的數值 ID 進行解析的，因此遞移到達的標準程式庫主體 —— 其所屬模組從未被程式直接掛載（mounted）—— 可能會落到不相關的函式上。這四者皆受限於該跨模組呼叫解析問題。

---

## 延伸閱讀 {#see-also}

- **[base](/zh-tw/docs/stdlib/base)** —— `Iterator` 協定與轉接器。
- **[text](/zh-tw/docs/stdlib/text)** —— `Text`（語意上的「Unicode 純量集合」）。
- **[math](/zh-tw/docs/stdlib/math)** —— 固定寬度位元向量（`core.math.bitvec.BitVec`）與數學集合。
- **[sync](/zh-tw/docs/stdlib/sync)** —— 鎖定包裝型別（`Mutex<List<T>>` 等）。
- **[語言 → 模式](/zh-tw/docs/language/patterns)** —— 涵蓋這些型別的切片、記錄與剩餘模式。
