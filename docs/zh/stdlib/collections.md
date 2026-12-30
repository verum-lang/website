---
sidebar_position: 2
title: 集合
description: "List、Map、Set、Deque、BinaryHeap、BTreeMap、BTreeSet —— 全面覆盖语义诚实的集合类型。"
status: partial
status_detail: "解释器一致性测试套件已覆盖全部 21 个 core.collections 子模块：LruCache（complete）以及 List、Map、Set、Multiset、Deque、BinaryHeap、BTree、Slice、TtlCache、BloomFilter、HyperLogLog、CountMinSketch、Reservoir、ConsistentHash、AdjacencyList、AliasSampler、Toposort、ByteTrie、UnionFind 与 Graph（partial）；原生 AOT 一致性单独追踪。"
locale: "zh"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/zh/docs/stdlib/collections"
---

# `core.collections` — 列表、映射、集合与双端队列 {#core-collections-lists-maps-sets-deques}

语义诚实的数据结构分布在 `core/rings.toml` 的两个依赖环中：`collections.{list, map, set, slice}` 位于 **Ring 0（`primitive`）**（其中 `List`、`Map` 和 `Set` 会由 `core.prelude` 自动重导出），而 `core.collections` 伞形模块及所有其余结构（双端队列、多重集、堆、B 树、缓存、概率草图、字典树、图、并查集森林以及加权采样）则位于 **Ring 2（`data`）**。

### 选择容器 {#choosing-a-container}

| 容器 | 排序方式 | 查找 | 插入 / 压入 | 最适用场景 |
|---|---|---|---|---|
| `List<T>` | 插入顺序 / 索引 | 按索引 `O(1)` | 均摊 `O(1)` 压入 | 默认动态序列（`core.prelude`） |
| `Deque<T>` | 插入顺序 / 环形队列 | 按索引 `O(1)` | 两端 `O(1)` | FIFO 队列、滑动窗口、工作列表 |
| `Map<K, V>` | 无序（哈希） | 平均 `O(1)` | 平均 `O(1)` | 快速键值查找（`core.prelude`） |
| `BTreeMap<K, V>` | 按 `K: Ord` 排序 | `O(log n)` | `O(log n)` | 范围扫描、确定性有序迭代 |
| `Set<T>` | 无序（哈希） | 平均 `O(1)` | 平均 `O(1)` | 去重与成员测试（`core.prelude`） |
| `BTreeSet<T>` | 按 `T: Ord` 排序 | `O(log n)` | `O(log n)` | 有序唯一集合与最小/最大值查询 |
| `BinaryHeap<T>` | 最大堆（最小堆用 `Reverse<T>`） | 窥视 `O(1)` | `O(log n)` | 优先队列、调度器、Dijkstra 算法 |
| `LruCache<K, V>` | 最近使用顺序 | `O(1)` | `O(1)`（含淘汰） | 固定容量的有界缓存 |

## 快速开始 {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List、Map 和 Set 通过 core.prelude 自动可用；其他结构需显式挂载。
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

### 导入速查表 —— 根重导出与子模块挂载 {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` 在 `core.collections` 根路径重导出了核心容器与若干草图，而专用结构则必须从其定义所在的子模块挂载：

| 导入方式 | 可用条目 |
|---|---|
| `core.prelude` *(自动)* | `List`、`Map`、`Set` |
| `mount core.collections.prelude.*;` | `List`、`list`、`Map`、`map`、`Set`、`set`、`Deque`、`deque`、`BinaryHeap`、`BTreeMap`、`BTreeSet` |
| `mount core.collections.{...};` *(根重导出)* | `List`（及迭代器、`Drain`、`list`）、`SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`、`Map`（及 `MapEntry`、`OccupiedEntry`、`VacantEntry`、迭代器、`map`）、`Set`（及迭代器、`set`）、`Multiset`（及迭代器）、`Deque`（及迭代器、`deque`）、`BinaryHeap`、`MinHeap`、`Reverse`、`heap`、`min_heap`、`list_heap_sort`、`BTreeMap`、`BTreeSet`（及条目、迭代器、`RangeBounds`）、`TtlCache`/`TtlCacheConfig`/`TtlCacheStats`、`BloomFilter`/`BloomConfig`、`ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`、`HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`、`CountMinSketch`/`CountMinError`、常量 `DEFAULT_CAPACITY`（`4`）与 `GROWTH_FACTOR`（`2`） |
| **需要子模块挂载** *(未在根路径重导出)* | `core.collections.lru.LruCache`、`core.collections.reservoir.Reservoir`、`core.collections.trie.Trie`、`core.collections.graph.{Edge, UEdge}`、`core.collections.adjacency_list.AdjacencyList`、`core.collections.toposort.{TopoGraph, TopoError}`、`core.collections.union_find.{UnionFindInt, UnionFind}`、`core.collections.alias_sampler.{AliasSampler, AliasError}` |

## 模块状态 {#module-status}

每个 `core.collections.*` 模块都带有明确的一致性状态标识，
以说明各模块在一致性测试套件下的覆盖情况。
该状态是对模块 API 接口在 `core-tests/collections/<module>/` 下分别使用
`verum test --interp`（Tier 0 VBC（Verum 字节码）解释器）与
`verum test --aot`（Tier 1 LLVM AOT）运行后所得的真值表。

:::note{title="后端覆盖范围"}

模块状态记录的是一致性测试的覆盖情况，并不保证所有集合操作在解释器与原生执行之间的行为完全一致。各模块的审计覆盖了不同的子集；在选择执行模式时，请参考针对具体 API 的后端限制说明。

**已知限制：** 原生 `List<Byte>` 分配在缩容后再扩容（shrink-and-regrow）的路径上可能会返回无效句柄。在该路径完成验证之前，请勿在生产环境中依赖原生字节列表的动态调整大小。空列表与非空 `List<Byte>` 及 `List<Int>` 的缩容、压入（push）、预留（reserve）和值保持检查在解释器下均已通过。这些结果仅覆盖上述操作，并不代表覆盖所有 `List` 方法或其他集合类型。

:::

| 状态 | 含义 |
|---|---|
| **complete** | 满足 **stable** 的全部要求，并达到一致性清单为其最高等级设定的覆盖标准：由基于属性的测试（property tests）固定的代数定律、跨标准库集成验证，以及模块审计发现的问题均已解决或分流处理。达到 complete 还要求在解释器与原生 AOT 后端中都完成端到端检查；仅达到 **stable** 并不意味着这一点。 |
| **stable** | 所覆盖的测试套件在解释器下通过。原生覆盖情况必须单独说明；该状态并不确立后端一致性。参见[共享状态约定](./status-convention.md#status-keywords)。 |
| **partial** | 仅 API 的一个子集具有一致性覆盖率。使用前请查阅特定于后端的限制；测试通过或未被忽略本身并不构成生产安全保证。 |
| **regression-only** | 模块受制于上游标准库或语言级缺陷。公共 API 测试保持禁用状态；仅存在带 `@ignore` 的回归测试用于锁定缺陷形态。请勿在生产环境使用。 |
| **undocumented** | 本文档中的参考说明具有权威性，且该模块未接入 `core-tests/` 一致性测试套件。当前页面是基于源码的最佳努力快照，可能与运行时行为存在偏差。 |
| **unverified** | 一致性测试套件尚未针对该模块运行，因此其对应行中的内容并非实测结果。与 **undocumented** 的区别在于：该模块已经接入 `core-tests/`，但自要求提供实测结果的活跃性检查启用以来尚未记录到任何结果。 |

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) —— 解释器下的缩容/再扩容及预留检查均能正确保留 `Byte` 与 `Int` 的值。原生字节列表分配在该路径上仍不安全；参见上方的后端限制说明。其余方法的覆盖仍处于部分完成状态。 |
| `map.vr` | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) —— 解释器覆盖范围包括查找、插入、移除以及通过 `get_mut` 进行可变修改。Entry 操作、迭代器辅助方法与映射复制尚不完整。参见 [Map 支持情况](#map-support)。解释器结果并不代表已建立原生支持。 |
| `set.vr` | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) —— 包含单元测试、属性测试、集成测试与固定的回归测试。`Set.insert` 返回 `Bool`；`Set.union` 与 `Set.intersection` 会自动解引用 CBGR（基于能力与代际的引用）引用查找键。 |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) —— 构造器、借用查询、计数代数以及中断保留（interrupted retention）在解释器中通过。原生环境下对仿射键重复插入可能会报告错误的计数。[Multiset](#multiset-hash-bag-with-multiplicities)。 |
| `deque.vr` | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) —— 解释器覆盖范围包括 `get`、环形回绕时的 `get_mut`、`contains`、`clear` 后重新填充、`with_capacity`、单元素边界情况、连续 `push_front`、耗尽至空后再填充以及交替压入/弹出。 |
| `heap.vr` | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) —— 基于安全的索引访问器覆盖了构造、各变体的 `push_pop` 与 `replace`、`try_push`、单元素、正反序插入、重复元素、列表转换、`clear` 以及批量耗尽。 |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) —— 解释器跨单元、属性、集成与回归测试套件测试了插入、可变查找、移除、根节点分裂、合并以及用户定义键的排序。 |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) —— 借用访问、按键搜索、仿射元素的稳定排序、连续分块（chunks），以及窗口（window）与分割（split）迭代器的首个结果在解释器中均已覆盖。[切片工具](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) —— 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖容量限幅、最近使用更新、驱逐、冲突、统计信息以及拥有所有权的替换值。[缓存](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) —— 存活值借用、截止时间过期、清理与容量驱逐在解释器下通过了单元、属性、集成与回归测试套件。[缓存](#caches) |
| `bloom.vr` | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) —— 已覆盖构造器、成员查询、计数器、重置、`BloomFilter.try_new` 及各错误变体。 |
| `hyperloglog.vr` | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) —— 构造器、精度常量、错误变体以及 `merge` 的精度不匹配情形均已覆盖。 |
| `count_min.vr` | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) —— 构造与错误代数均已覆盖。 |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) —— [Reservoir](#reservoir) 在解释器下涵盖填充、均匀替换、所有权、重置与流计数上限。 |
| `consistent_hash.vr` | **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) —— 已覆盖空环接口（`new`、`with_virtual_nodes`、`node_count`、`position_count`、`node_for_key`、`nodes_for_key`、`DEFAULT_VIRTUAL_NODES`）；`add_node` 集成未包含在一致性测试套件覆盖范围内。 |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) —— 孤立顶点、平行边、自环以及借用边列表在解释器中均已覆盖。[图集合](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) —— 有向边 `Edge<V, L>` 构造、字段访问、`Clone` 以及无标签 `UEdge<V>` 别名在解释器下均已覆盖。 |
| `alias_sampler.vr` | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) —— 单元、属性、集成与回归测试套件在解释器下通过，覆盖 `AliasError` 变体与采样器元数据。 |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) —— [图集合](#graph-collections) 说明了在解释器下覆盖的依赖顺序、冲突、重复边、环路与消费式遍历。 |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) —— 精确查找、前缀枚举、空键与仿射值所有权在解释器中均已覆盖。[字节字典树](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) —— 带有路径压缩与冲突处理的稠密（`UnionFindInt`）与泛型（`UnionFind<T>`）并查集森林在解释器下均已覆盖。[并查集](#unionfindint-and-unionfind-disjoint-set-union) |

### 字节字典树 {#byte-trie}

`Trie<V>` 接受任意字节切片，包括空键。`insert`
在精确匹配时返回先前的值。`remove` 将该值的所有权转移给调用者，
并保持更长的键仍可访问。两种操作都接受非 `Clone` 的值。
`contains` 仅测试精确键是否存在。

`get`、`longest_prefix` 与 `entries_with_prefix` 返回拥有所有权的副本，
并要求 `V: Clone`。最长前缀查找可以将空键作为回退结果返回。
前缀枚举以未指定顺序返回完整键，并以迭代方式遍历深层分支。

在 macOS arm64 上，原生代码可以正常执行 2048 字节列表支持键的插入、枚举和移除。
在填充了若干相关键之后执行最长前缀查找可能会触发错误（fault）。
原生编译器在将定长数组键转换为字节切片时也可能会拒绝编译。

### 图集合 {#graph-collections}

#### 边词汇（`core.collections.graph`） {#edge-vocabulary-core-collections-graph}

`core.collections.graph` 定义了 `core.collections.adjacency_list` 与 `core.math.graph` 共用的有向边类型。请通过 `mount core.collections.graph.{Edge, UEdge};` 直接挂载（未在 `core.collections` 根路径重导出）。

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // 无标签有向边
```

当 `V: Clone` 且 `L: Clone` 时，`Edge<V, L>` 实现了 `Clone`。

#### `AdjacencyList<V, L>` 与 `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` 保留顶点的插入顺序。`add_edge` 会注册两个端点，
按插入顺序保留平行边，并将标签移动到边中。对于孤立顶点，`out_edges_ref(&v)`
返回包含空列表的 `Some`。未知顶点返回 `None`。边列表保持从图中借用。

`TopoGraph<N>` 对每个不同节点仅存储一次。节点需实现 `Hash + Eq`。
当哈希值相同时，图会比较键是否相等。重复的边视为同一个前置依赖。
每一波就绪节点遵循顶点插入顺序。遇到环路时返回 `TopoError.Cycle`，
并带有诸如 `"node 0"` 的标签，表示未解决节点的从零开始的插入位置，
其中包括前置依赖依赖于环路的节点。

`toposort()` 返回拥有所有权的副本，并要求 `N: Clone`。
`append_sorted(&mut output)` 消费图本身，并将原始值追加到已有输出前缀之后。
存在环路时，整个输出保持不变。

在 macOS 上，检查平行边标签的原生客户端程序，以及对哈希值相等的记录键进行排序的原生客户端程序，可能会返回与解释器不同的结果。

### 核心数据结构 {#core-data-structures}

| 文件 | 包含内容 |
|---|---|
| `list.vr` | `List<T>` + 适配器（`ListIter`、`ListIterMut`、`IntoList`、`Drain`、`list`） |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`、`OccupiedEntry`、`VacantEntry`、`MapIter`、`MapIterMut`、`MapIntoIter`、`MapKeys`、`MapValues`、`MapValuesMut`、`MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`、`SetDrain` |
| `multiset.vr` | `Multiset<T>`（带严格正重数的哈希多重集）+ `MultisetIter`、`MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`、`DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`、`MinHeap<T>`、`HeapDrainSorted`、`Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`、`BTreeSet<T>`、`BTreeEntry`、范围迭代器 |
| `slice.vr` | 切片工具 —— `SliceIter`、`SliceIterMut`、`Chunks`、`ChunksExact`、`Windows` |
| `graph.vr` | 图边词汇 —— `Edge<V, L>`、`UEdge<V>` |

### 缓存与概率草图 {#caches-probabilistic-sketches}

| 文件 | 包含内容 |
|---|---|
| `lru.vr` | `LruCache<K,V>` —— 纯容量受限的 LRU 缓存 |
| `ttl_cache.vr` | `TtlCache<K,V>` —— LRU + 逐条目 TTL |
| `bloom.vr` | `BloomFilter` —— “X 是否存在？”的概率集合 |
| `hyperloglog.vr` | `HyperLogLog` —— “有多少个不重复项？”的基数估算 |
| `count_min.vr` | `CountMinSketch` —— “X 出现了多少次？”的频次估算 |
| `reservoir.vr` | `Reservoir<T>` —— Algorithm R 均匀流式采样 |
| `consistent_hash.vr` | `ConsistentHashRing` —— 兼容 Ketama 的分布环 |
| `alias_sampler.vr` | `AliasSampler`、`AliasError` —— 用于 O(1) 加权采样的 Walker 别名法 |

每个集合都声明了其元素类型可用的协议。
例如，`List<T>` 实现了 `IntoIterator`，而 `list.iter()` 返回的 `ListIter<T>` 同时实现了 `Iterator` 和 `IntoIterator`。`core.collections` 中的每个集合迭代器——包括 `DequeIter<T>`、`DequeIntoIter<T>`、`MapIter<K, V>`、`MapIntoIter<K, V>`、`BTreeMapValuesMut<K, V>`、`MultisetIter<T>` 和 `MultisetDistinctIter<T>`——均实现了 `IntoIterator`，因此通过 `.iter()`、`.into_iter()` 或 `.values_mut()` 返回的任何迭代器都可以直接用于 `for` 循环。
`Set<T>` 在迭代时要求 `T: Hash + Eq`。各集合小节分别给出了克隆、比较与哈希所需的约束。
如果集合的相等性忽略插入顺序，那么即使插入顺序不同，相等的集合也必须产生相同的哈希值。

---

## `List<T>` —— 动态数组 {#list-dynamic-array}

### 拥有所有权的存储与借用元素 {#owned-storage-and-borrowed-elements}

`List<T>`、`Map<K, V>`、`Set<T>` 和 `Deque<T>` 各自拥有其底层存储。
它们的分配指针本身并不会使一个拥有所有权的结果去借用调用者的局部变量。
编译器会将底层存储与实际元素、键或值类型所携带的引用区分开来：
返回 `List<Int>` 与返回元素仍借用其他值的 `List<&Int>` 是不同的。
嵌套记录与类型别名均保留这种区分。

拥有该分配并不延长指向其中的视图的生命周期。
返回指向集合内部引用的回调必须保留集合的生命周期，且包含引用的集合不能比其被引用对象活得更久。
当声明来自已编译的 cog 时，适用相同的规则。具有相同短名称的用户类型不会继承标准集合的存储契约。

### 操作 {#operations}

在末尾压入或弹出元素具有摊还 $O(1)$ 的时间复杂度。按索引访问为 $O(1)$。
在中间插入元素需要 $O(n)$ 时间，因为后续元素需要移动。

| 操作 | 元素要求 | 结果 |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | 格式化每个元素并在相邻元素之间插入分隔符。空列表产生空文本。 |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | 从 `T.zero()` 开始，从左到右累加克隆后的元素。 |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | 从 `T.one()` 开始，从左到右累乘克隆后的元素。 |
| `rows.flatten()` | `List<List<T>>` 且 `T: Clone` | 返回一个新的 `List<T>`，按顺序包含每一行克隆后的元素。空行不贡献任何元素。 |

### 构造 {#construction}

| 操作 | 结果 |
| --- | --- |
| `List.new()` | 一个空列表。外围的 `List<T>` 类型标注可以提供元素类型。 |
| `List.with_capacity(n)` | 一个具备所请求元素容量的空列表。分配失败会触发 panic。 |
| `List<T>.try_with_capacity(n)` | 返回 `Result<List<T>, AllocError>`。负数容量产生 `AllocError.CapacityOverflow`。 |
| `List.from(array)` | 将拥有所有权的数组中的元素按原顺序转移到列表中。 |
| `List.from_slice(slice)` | 将借用切片中的元素克隆到列表中。 |

包含仿射值的数组会被 `List.from` 消费。若要克隆元素并保留原数组，请使用
`List.from_slice(&values[..])`。列表也可以携带指向各自原始值的独立独占引用。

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

成功的容量预留不会改变列表长度。如果列表中存储了引用，扩容其缓冲区会保留它们的被引用对象。
对元素槽位的借用必须在可能重新分配缓冲区的操作之前结束。
特化构造器可以直接出现在 `match` 表达式中，包括当元素类型为引用时。

`[1, 2, 3]` 构造一个数组字面量。`[0; 10]` 将元素重复十次。
数组字面量构造使用规范的集合声明及其受支持的构造操作。
仅凭名为 `List` 的用户类型、泛型类型参数或 `ArrayCoercible` 标记本身并不会赋予该操作。

返回 `List<T>` 的函数或闭包可以将直接生成的紧凑数值数组复制到支持增长的新列表中。
此转换具有[特定的返回边界限制](../language/types.md#returning-an-array-as-a-list)；
它并不适用于所有数组值的表达式或函数参数。

### 容量与大小 {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` 和 `Deque.len()` 可以在 `pure fn` 中调用，包括当容器持有仿射元素时。两者都只是借用容器，并使其元素保持存活。

### 访问 {#access}

| 操作 | 结果 | 越界或为空时 |
|---|---|---|
| `xs[i]` | 索引 `i` 处的元素 | 触发 panic |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

使用可变访问器可就地修改元素。成功的查找会使调用者获得该槽位的独占访问权。
在该借用最后一次使用之后，列表可以再次扩容或移动。负索引同样返回 `None`。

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

### 裸指针 {#raw-pointers}

`xs.as_ptr()` 返回 `*const T`。在拥有独占访问权时，`xs.as_mut_ptr()` 返回 `*mut T`。在使用指针期间请确保所有者存活且底层分配保持稳定。已初始化区域包含 `xs.len()` 个元素。零容量的列表可能会返回空指针。

`List<Byte>.new()`、`List<Byte>.with_capacity(n)` 以及带有显式 `List<Byte>` 目标类型的字面量会连续存储字节。当泛型代码的元素类型解析为 `Byte` 时，会获得相同的布局。这些列表可以向外部函数提供原始字节跨度（span）。

由宿主提供或从字节码加载的列表可能会将每个字节存储在更宽的值槽（value slot）中。两种指针方法都会在提供多元素跨度前检查步长（stride）。索引、迭代和借用切片也适用于这些较宽的槽位。若要从此类列表获取连续字节，请创建一个紧凑存储的所有者并将元素逐个复制进去。

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

对于由值槽（Value-slot）支持的 `List<Int>` 与 `Deque<Int>` 分配，通过 `as_ptr()` 和 `as_mut_ptr()` 进行的 8 字节原始读写（`ptr_read`、`ptr_write`）会在 Tier 0 和 Tier 1 中追踪导出的堆底层存储区域，使 Verum 的值槽表示得到一致的编解码，并在底层存储释放前撤销映射。原始内存分配、紧凑存储的 `List<Byte>` 以及外部缓冲区仍保持普通机器字语义；外部 API 仍然需要其自身显式的标量或记录布局。

### 变更操作 {#mutation}

| | |
|---|---|
| `xs.push(value)` | 在末尾追加一个元素。 |
| `xs.try_push(value) -> Result<(), AllocError>` | 当扩容失败时返回分配器错误，并保留现有元素和容量。被拒绝的值会被丢弃。 |
| `xs.pop() -> Maybe<T>` | 移出并返回最后一个元素。 |
| `xs.pop_front() -> Maybe<T>` | 移出并返回第一个元素。空列表返回 `None`。 |
| `xs.append(&mut other)` | 按顺序将所有元素移动到末尾。被清空的列表保留其容量。 |
| `xs.split_off(at) -> List<T>` | 将从 `at` 开始的后缀移动到新列表中。 |
| `xs.extract_if(predicate) -> List<T>` | 将满足谓词的元素移动到新列表中。两个列表均保留原有顺序。如果谓词触发 panic，源列表会保留所有元素。 |
| `xs.insert(index, value)` | 将值移入列表，并将后续元素向右移动一位。 |
| `xs.remove(index) -> T` | 移出所存储的元素，并将后续元素左移。返回值携带的引用仍借用其原始被引用对象。 |
| `xs.swap_remove(index) -> T` | 以 $O(1)$ 时间移出 `index` 处的元素，并用最后一个元素填补空缺。 |
| `xs.swap(i, j)` | 就地交换两个元素。索引相等时列表保持不变。 |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | 从迭代器扩展 |
| `xs.retain(\|x\| pred(x))` | 仅保留满足条件的元素 |
| `xs.dedup()` | 移除连续重复元素（`T: Eq`） |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`，更快但不稳定 |
| `xs.reverse()` |  |
| `xs.fill(&value)` | 借用该值（`&T`）并为每个元素克隆一次。要求 `T: Clone`。 |
| `xs.fill_with(\|\| make())` | 为每个元素调用一次生成器。空列表会调用零次。 |
| `xs.resize(new_len, value)` | `T: Clone` |

`swap` 和 `swap_remove` 在索引越界时均会触发 panic。它们的 `@noescape &mut self` 接收者
将对列表的独占借用限制在该次调用之内。如果你从 `List<&Int>` 中移除一个元素，
返回的引用仍然借用原始整数。

### 切片 {#slicing}

```verum
xs[a..b]              // 范围越界时触发 panic
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

对于 `T: Clone`，`xs.take(n)`、`xs.skip(n)` 和 `xs.slice(start, end)` 各自返回一个独立拥有所有权的 `List<T>`。
它们按源顺序对每个选中位置调用一次元素的 `clone()`。结果为空时不会调用任何元素方法。
`slice` 的两个边界会被钳制在列表范围之内，且结束位置是排他的（左闭右开）。

### 迭代 {#iteration}

```verum
xs.iter()                 // ListIter<T>      惰性，Item = &T
xs.iter_mut()             // ListIterMut<T>   惰性，Item = &mut T
xs.into_iter()            // IntoList<T>      惰性，Item = T; 消费 xs
xs.drain(start, end)      // Drain<T> 拥有被移除范围的所有权，Item = T

xs.chunks(n)              // List<List<T>>    已物化（MATERIALISED）
xs.chunks_exact(n)        // List<List<T>>    已物化，余数被丢弃
xs.chunks_exact_remainder(n)  // List<T>      chunks_exact 丢弃的部分
xs.windows(n)             // List<List<T>>    已物化
xs.enumerate()            // List<(Int, T)>   已物化
```

拥有所有权的列表迭代器会移动其元素。对于 `List<(Int, &Int)>`，每个数对都保留指向原始整数的引用。收集这些数对会按原始顺序保留这两个引用。

:::caution{title="其中部分方法返回的是堆地址而非元素"}
在 Tier 0 下针对 `[1, 2, 3, 4]` 进行了检查，其表现差异的分界线并不符合直觉：

| 返回正确结果 | 返回指针甚至更糟的结果 |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` 从堆中读取了一段无关的字符串。各处返回的长度和分隔符都是正确的，这也是它在冒烟测试中容易蒙混过关的原因：只有**元素本身**是错的。

**造成这种分界的原因：** 尽管 `List<T>` 声明了 `{ len: Int, cap: Int, ptr: *mut T }`，直接基于原始指针字段进行索引的 Tier 0 VBC 标准库方法体仍可能错误解析元素，而能够正确回答的方法是因为解释器用原生实现拦截了它们，使其方法体从未执行。此类拦截共有 41 个，而实际触及该指针的方法共有 96 个。

在该问题修复之前，请优先使用上方列出的已拦截写法，并在依赖任何返回列表的方法前先打印检查一次结果。
:::

`xs.drain(start, end)` 会立即移除该半开区间。在从两端消费被移除元素的同时，原列表仍可继续使用。
提前丢弃该迭代器会释放每个剩余元素一次。两个边界必须满足 `0 <= start <= end <= xs.len()`。空范围会使列表保持原样。

**下方的那一组方法会直接分配内存。** `List` 本身并不实现 `Iterator` ——
`chunks`、`windows` 和 `enumerate` 是 `List` 自身的方法，每一个都会在返回前构建出完整的结果，
因此在一百万个元素的列表上调用 `xs.chunks(n)` 会分配一百万个元素规模的分块，无论你是否会消费全部内容。
惰性形式确实存在，需要通过实现了 `Iterator` 的 `iter()` 来获取：

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — 惰性
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — 惰性
xs.iter().enumerate()     // 惰性
```

### 查找 {#searching}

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

### 转换 {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // 克隆到一个新的 List 中
```

### 示例 {#example}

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

### 常见陷阱 —— `swap_remove` 会破坏顺序 {#pitfall-swapremove-destroys-order}

`swap_remove(i)` 之所以是 $O(1)$，是因为它会用最后一个元素与待移除元素交换。如果顺序很重要，请使用 `remove(i)`（$O(n)$）。

---

## `Map<K, V>` —— 哈希映射 {#map-hash-map}

要求 `K: Hash + Eq` 的哈希映射。其[源码实现](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)使用 Robin Hood 探测法；解释器则使用一套独立的运行时表示。由此产生的 API 限制请参阅 [Map 支持情况](#map-support)。

当两个映射包含相同的键，且每个对应的键所关联的值也相等时，无论插入顺序如何，这两个映射都比较相等。`V: PartialEq` 支持比较。`V: Eq` 进一步赋予映射自反相等性。键和值无需实现 `Debug` 即可参与。

本节中的签名与调用形式为参考摘录，而非独立可运行的程序。完整的查找示例请参阅[集合实用指南](/zh/docs/cookbook/collections#map-values-and-mutable-access)。

### 构造 {#construction-1}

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

### 访问 {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // 缺失时触发 panic
```

`get` 按值接收键，并在 `Maybe` 中返回 `V`；它不返回指向映射值槽位的引用。
这并非深拷贝保证：包含引用的值仍然可以与其他对象构成别名。
`get_mut` 借用键，当键存在时，返回指向所存储值的可变引用。
通过该引用替换 `*value` 会更新原映射。

在插入、移除或清空条目、预留容量、缩容或以其他方式重建哈希表之前，
请保持映射存活并结束所返回的借用。这些操作可能会移除或重新定位槽位。
通过 `&mut V` 修改存储值时，不允许同时修改映射的结构。
这是一项有效性要求；并不意味着能检测到所有悬垂引用的使用。

### 变更操作 {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // 若存在旧值则返回旧值
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter 产出 (K, V)
```

使用 `m.insert_if_absent(key, value)` 时，空缺的键会返回 `Result.Ok`，并附带指向新存储值的可变引用。重复的键会保留原存储的键和值。此时 `Result.Err` 会将传入的值返回给调用者。在移除条目或预留容量前请先结束该可变借用。

### Map 支持情况 {#map-support}

专项解释器检查涵盖了已存在和缺失的键、通过 `get_mut` 进行标量替换，以及嵌套变体值内部的修改。随后的 `get` 可以观测到变更后的条目。但这并不代表 Map 已得到完整支持。

源码方法与运行时表示不共享同一种条目布局：源码使用的是包含键、值、哈希与探测距离的槽位，而解释器存储的则是键/值对。

Entry API 以及其他访问源码布局的方法（包括 `get_key_value` 和 `remove_entry`）仍然不完整。失败不仅限于空映射。`get` 成功并不代表这些方法也能正确读取同一个表。迭代器辅助方法和映射复制也存在单独的限制，列于[已知缺陷](#open-defects-in-collections)中。

对于插入或更新（insert-or-update）逻辑，请使用 `get` 或 `get_or` 后接 `insert`；[实用指南](../cookbook/collections.md#the-entry-api)中展示了这一模式。这些解释器测试结果并不代表已支持原生 AOT、通用的 entry-API，或对每一条借用失效规则的强制执行。

### Entry API —— 无需二次查找的插入或更新 {#entry-api-insert-or-update-without-double-lookup}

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

// 仅适用于 Occupied：
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // 返回旧值
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### 迭代 {#iteration-1}

| 方法 | 迭代器 | 元素类型 |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`；消费映射 |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`；消费条目 |

每次在映射 drain 上调用 `next()`，都会将一个已占用槽位的键和值移交给调用者。提前丢弃 drain 会释放剩余条目。被清空的映射会保留其容量以供后续插入。

`keys()` 和 `values()` 返回迭代器。调用 `next()` 来推进它们；耗尽时返回 `Maybe.None`。
`keys_list()` 和 `values_list()` 会将拥有所有权的值收集到列表中，并要求对应元素类型实现 `Clone`。
对于键或值迭代器，`len()` 统计仍可用的条目数。每次成功的 `next()` 会将该计数减一。
空映射上的迭代器长度为零。这些操作在已填充和空的映射上均已具备解释器覆盖。

解释器就地读取两个字段并在下面的示例中计算出 76。在 macOS 上，原生程序会因段错误（segmentation fault）而终止。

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

**迭代顺序是不确定的（UNSPECIFIED）。** `Map` 采用带有墓碑标记的开放寻址实现，且 `resize` 会移动条目，因此迭代顺序取决于哈希值及插入历史 —— 例如，插入 `zebra, apple, mango, kiwi` 后迭代键可能得到 `mango kiwi apple zebra`。`core/collections/map.vr` 中没有任何地方保证顺序，下方 `Hash` 实现刻意设计为与顺序无关也是出于同样原因。当你需要确定顺序时请先对键进行排序，切勿在测试中将 `Map` 的迭代结果直接与字面量进行比较。

共享迭代将所有权保留在映射中。即使多个键共享同一个哈希值，也可以通过返回的引用来检查仿射键和仿射值。`into_iter()` 会将每个键和值的所有权转移给调用者。

`iter_mut()` 独占借用映射，并产出共享的键与可变的值。通过返回值进行的写入会反映在后续 `get()` 观测到的条目中。`values_mut()` 仅产出可变的值。在迭代器和借用条目结束使用之前，请保持映射存活。`drain()` 会移除条目并产出拥有所有权的键值对。

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Entry API 示例草图 {#entry-api-sketches}

以下参考草图展示了已声明的 Entry API，并仍受限于上方的[解释器限制](#map-support)。

```verum
// 统计词频
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// 按键分组
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// 插入或更新
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### 常见陷阱 —— 迭代期间变更映射 {#pitfall-mutating-while-iterating}

不要在迭代器使用期间对映射进行插入、移除、清空或调整大小操作。请收集变更并在迭代结束后统一应用，或者使用 `retain`。

---

## `Set<T>` —— 哈希集合 {#set-hash-set}

要求 `T: Hash + Eq`。

### 构造 {#construction-2}

| 构造器 | 结果 |
|---|---|
| `Set.new()` | 一个空集合 |
| `Set.with_capacity(cap)` | 一个至少可容纳 `cap` 个元素的空集合 |
| `Set.from(values)` | 包含数组中不重复值的集合 |

### 大小与访问 {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // 返回存储的值
```

`s.iter()` 借用集合，其元素类型为 `&T`。`s.into_iter()` 与 `s.drain()` 均产出拥有所有权的元素。
插入重复元素会返回 `false` 并保留原存储的键。克隆元素实现了 `Clone` 的集合会生成一个独立的集合。
在 macOS 上，创建并复制 `Set<Text>` 或存储带有自定义析构函数键的原生程序可能会在执行期间终止。

集合 drain 会跳过已移除的键。耗尽后，后续调用 `next()` 将返回 `Maybe.None`。

`find(predicate)` 返回 `Maybe.Some`，其中包含按遍历顺序找到的第一个匹配键；当谓词不匹配任何键时返回 `Maybe.None`。返回的引用从集合中借用所存储的键。

### 变更操作 {#mutation-2}

```verum
s.insert(value) -> Bool        // 如果是新元素则返回 true
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // 移除并返回所存储的值
s.replace(value) -> Maybe<T>   // 若存在则替换
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` 在键缺失时将其插入并返回 `Maybe.None`。对于相等的键，集合会存储新传入的键并在 `Maybe.Some` 中返回先前的键。
`into_list()` 消费集合并以未指定顺序返回其键。该列表保留每个所存储键的所有权。
这两种操作均接受实现了 `Hash` 和 `Eq` 的仿射键。

### 集合代数 {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — 返回一个新的 Set，而非迭代器
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**这四个方法全部直接返回一个新的 `Set<T>`**，采用及早求值（eager）构建 —— `union` 会克隆
`self` 并插入另一侧的元素。它们不是惰性视图，不需要调用 `.collect()`，且 `Set<T>` 没有 `.copied()`。
因此每个方法都要求 `T: Clone`。

`a.extend_from_set(&b)` 会添加键，并在两个集合存在相等键时保留 `a` 中的代表元素。
`a.remove_from_set(&b)` 移除两者的共有键。
`a.symmetric_difference_update(&b)` 移除共有键并添加仅存在于 `b` 中的键。
每次更新都会在调用期间借用源集合。

就地交集 `a.retain_from_set(&b)` 会移除 `a` 中所有在 `b` 中没有相等键的元素。
每个留存下来的键在接收集合中保持其原有值。该操作同样接受仿射键。

### 示例 {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### 协议实现 {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // 与顺序无关
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// 此外 &Set<T> 上还提供集合运算符：BitOr (|)、BitAnd (&)、Sub (-)、BitXor (^)
// 以及原地赋值的 BitOrAssign、BitAndAssign、SubAssign、BitXorAssign。
```

`Eq` 和 `Hash` 实现与顺序无关 —— 包含相同元素但插入顺序不同的两个集合比较结果相等，
且生成相同的哈希值。其实现委托给底层的 `Map<T, ()>`，因此集合语义自然承接自映射的顺序无关不变量。

---

## `Multiset<T>` —— 带重数的哈希多重集 {#multiset-hash-bag-with-multiplicities}

要求 `T: Hash + Eq`。它是 `Set<T>` 的推广：每个元素都携带一个整数**重数**（multiplicity）$\ge 1$。
插入已存在的值 → 重数递增；移除 → 递减；降为零时逐出该条目。

其底层由 `Map<T, Int>` 支持，正如同 `Set<T>` 由 `Map<T, ()>` 支持一样 —— 采用相同的 Robin-Hood 哈希，具有相同的摊还 $O(1)$ 单元素操作开销。

### 两种不同的大小概念 {#two-distinct-sizes}

多重集有两种自然的“大小”概念，两者均有公开方法：

| 方法 | 返回值 | 开销 |
|---|---|---|
| `distinct_len()` | 不重复元素的数量（= \|支撑集\|） | $O(1)$ |
| `cardinality()` | 所有重数之和（$\Sigma$ 计数） | $O(1)$ —— 已缓存 |

之所以**不**提供已弃用的 `len()`，是为了强制调用者做出明确选择 ——
`Set.len()` 只有一个明确含义，而 `Multiset.len()` 则会有两种解释；强制调用者显式指定可避免静默的大小错误 bug。

### 构造 {#construction-3}

| 构造器 | 行为 |
|---|---|
| `Multiset.new()` | 创建一个空多重集。 |
| `Multiset.with_capacity(cap)` | 为不重复键预分配桶空间。 |
| `Multiset.try_with_capacity(cap)` | 返回多重集或 `AllocError`。容量溢出时会保留所请求的大小。 |
| `Multiset.from(values)` | 接收键数组并统计每次出现。 |
| `Multiset.from_counts(pairs)` | 接收键与计数的二元组数组。正计数会累加。零与负计数不产生贡献。 |

两个数组构造器均会接管其键的所有权。键需要满足 `Hash + Eq`。对于未实现 `Clone` 的键，借用查找与移除操作同样适用。

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### 访问 {#access-2}

```verum
m.distinct_len() -> Int        // |支撑集|
m.cardinality()  -> Int        // Σ 重数
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // v 的重数（不存在时为 0）
m.contains(&v) -> Bool         // count(v) > 0
```

### 变更操作 {#mutation-3}

```verum
m.insert(value)            -> Int      // 返回新的重数
m.insert_n(value, n)       -> Int      // 增加 n；n ≤ 0 时为空操作
m.remove(&value)           -> Int      // 减 1；下限饱和为 0
m.remove_n(&value, n)      -> Int      // 减 n；下限饱和为 0
m.remove_all(&value)       -> Int      // 完全逐出；返回被逐出的计数
m.clear()
m.retain(|v, count| pred(v, count))    // 保持 `cardinality` 一致
```

可失败的对应版本（`try_insert`、`try_insert_n`、`try_reserve`）
在扩容时返回 `Result<_, AllocError>`，而不是触发 panic。

### 代数运算 {#algebraic-operations}

基于 $(\mathbb{N}, +, \max, \min)$ 的标准多重集代数（Knuth TAOCP §4.6.3）：

| 运算 | 逐元素语义 | 记号 |
|---|---|---|
| `union(&other)` | $\max(\text{count}_a, \text{count}_b)$ | $A \cup B$ |
| `intersection(&other)` | $\min(\text{count}_a, \text{count}_b)$ | $A \cap B$ |
| `sum(&other)` | $\text{count}_a + \text{count}_b$ | $A \uplus B$（多重集不交并） |
| `difference(&other)` | $\max(0, \text{count}_a - \text{count}_b)$ | $A - B$ |

`is_subset / is_superset / is_disjoint` 遵循多重集定义
（分别为逐元素重数 $\le$、$\ge$，以及支撑集不相交）。

### 迭代 {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — 不重复元素 + 重数
m.distinct_iter()              // Iterator<&T>                  — 仅不重复元素
m.to_list()       -> List<T>   // 按重数展开（共 cardinality 项）
m.to_count_list() -> List<(T, Int)>   // 不展开，直接返回 (元素, 计数)
```

两个游标均出借所存储的键。使用代数方法创建另一个拥有所有权的多重集，或使用 `to_list` / `to_count_list` 展开其内容时，要求 `T: Clone`。

如果 `retain` 的谓词抛出异常，已被拒绝的条目仍保持移除状态。该多重集仍会保持留存键的正确总重数。

在 macOS 上，如果原生可执行程序向一个已存在两次的仿射键再添加三次出现，可能会返回错误的重数。解释器则会正确返回 5。

### 统计 {#statistics}

```verum
m.mode() -> Maybe<&T>          // 重数最大的元素（平局时任意打破）
```

### 何时选择 Multiset 与 Set {#when-to-choose-multiset-vs-set}

* **Set** —— 仅关心身份与成员资格；“x 是否存在？”。
* **Multiset** —— 频次统计；“x 出现了多少次？”。适用于统计聚合、带计数去重、MVCC 多重集语义、单纯形多重集（simplicial-multiset）结构以及分形全息子（fractal-holon）子全息多重集。

### 协议实现 {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // 每个元素具有相同重数
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

多重集相等性是结构化的 —— 相同的支撑集、相同的逐元素重数。包含相同元素但插入顺序不同的两个多重集比较结果相等。

---

## `Deque<T>` —— 双端队列 {#deque-double-ended-queue}

环形缓冲区。在两端压入/弹出均为 $O(1)$。

| 构造器 | 行为 |
|---|---|
| `Deque.new()` | 创建一个空的双端队列。 |
| `Deque.with_capacity(cap)` | 预分配至少可容纳 `cap` 个元素的空间（分配失败时触发 panic）。 |
| `Deque.try_with_capacity(cap)` | 可失败的预分配，返回 `Maybe<Deque<T>>`。 |
| `Deque.from(list)` | 从拥有所有权的 `List<T>` 移动元素（`From<List<T>>`）。 |
| `Deque.from_list(&list)` | 从借用的 `List<T>` 克隆元素（`T: Clone`）。 |
| `Deque.from_iter(iter)` | 通过消费任意 `Iterator<Item = T>` 构建双端队列。 |
| `deque(&[1, 2, 3])` | 便捷辅助函数（在 `core.collections` 处重导出），从切片克隆元素（`T: Clone`）。 |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = 队首
q[i]                      // 越界时触发 panic
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` 实现了 `Drop`、`Clone`、`IntoIterator`、`Default`、`Ord`、`Hash`、`PartialEq`、`Eq`、`Debug`、`Display`、`FromIterator`、`Extend`、`Index<Int>`、`IndexMut<Int>`、`From<List<T>>` 以及 `Length`。

可用作 FIFO（`push_back` + `pop_front`）或 LIFO（`push_back` + `pop_back`）。

从 `Deque<&Int>` 的队首移除一个元素会返回所存储的引用。当其被引用对象比队列活得更久时，该引用也可以比队列活得更久。返回指向曾放入队列的局部整数的引用会被拒绝。

`Deque.from_iter(cursor)` 会消费游标，并按 `next()` 返回的顺序追加每一项。双端队列可以保留游标对外部值持有的引用。指向被消费游标内部的引用会比其存储活得更久，因而会被拒绝。

`q.split_off(at)` 会将后缀按原顺序移动到新的双端队列中。前 `at` 个元素保留在 `q` 中。切分支持仿射元素，当 `at` 为负或超过 `q.len()` 时触发 panic。

`q.truncate(n)` 从队尾丢弃多余元素并保留已分配的容量。传入负长度会清空双端队列。

`q.resize(n, &value)` 为每个新增元素调用一次 `value.clone()`。缩容时会从队尾丢弃元素。`q.intersperse(&separator)` 将元素克隆到一个新的双端队列中，并在每对相邻元素之间插入一个分隔符的克隆。由于克隆可能会保留指向其来源的引用，借用的样本值必须比结果中的任何此类引用活得更久。

`q.fold(seed, step)` 从队首到队尾访问元素。每次调用 `step` 会按值接收先前的累加器，并借用当前元素。空双端队列返回 `seed`。由 `seed` 携带、从元素借用或被回调捕获的引用均保持其原始生命周期。

`q.is_sorted()` 按逻辑顺序比较相邻元素。传给 `is_sorted_by` 的比较函数与传给 `is_sorted_by_key` 的键提取函数均借用原元素。这些操作也适用于仿射元素。

`q.extract_if(predicate)` 从队首到队尾访问每个元素。它将满足谓词的元素移入一个列表中，其余元素保留在双端队列中。两者都保留原有顺序。如果谓词抛出异常，所有元素仍保留在各自原来的槽位中。

`q.dedup()` 在每段连续相等的值中保留第一个元素，并返回被移除的数量。`dedup_by` 提供相等性测试，而 `dedup_by_key` 比较上一个保留元素与当前元素的键。如果比较函数或键函数抛出异常，双端队列会按原顺序保留所有原始元素。

---

## `BinaryHeap<T>` / `MinHeap<T>` —— 优先队列 {#binaryheap-minheap-priority-queue}

最大堆：`BinaryHeap<T>`。最小堆：`MinHeap<T>`。要求 `T: Ord`。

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
BinaryHeap.from_list(list)   // 以 O(n) 建堆

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // 无序排空；HeapDrain
h.drain_sorted()          // 按堆序产出；HeapDrainSorted
h.into_sorted_list() -> List<T>   // 升序；`to_list` 保留堆序
h.iter()                  // 无序
```

当堆为空或输入元素的优先级不低于当前最大值时，`push_pop(value)` 返回输入值。否则返回旧的最大值并保留输入值。`replace(value)` 总是保留输入值，并以 `Maybe<T>` 返回先前的最大值。在非空堆上，`PeekMut.replace(value)` 会消费守卫并直接返回旧的最大值。这三个操作均转移返回值的所有权，并接受实现了 `Ord` 的仿射值。

`BinaryHeap.from_list(items)` 消费列表并在其现有分配空间内以线性时间建堆。`into_sorted_list()` 在该分配空间内按升序返回元素。这些操作以及 `heap.extract_if(predicate)` 会移动元素，包括仿射值。提取操作会为留存元素恢复堆序。如果谓词触发 panic，堆会保留所有元素。

`BinaryHeap.from_iter(cursor)` 收集各项并在线性时间内建堆。`extend` 和 `try_extend` 将元素插入现有堆中。相等的元素在弹出时保留其重数。

`heap.iter()` 按堆序访问元素。在非空最大堆上首次调用 `next()` 会返回指向其最大元素的引用。该引用借用堆本身，且可以比生成它的局部游标活得更久。

`heap.top_k(k)` 按降序克隆最大的元素。`heap.bottom_k(k)` 按升序克隆最小的元素。当 `k <= 0` 时两者都返回空列表，并且均包含重复元素。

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

### 通过包装实现最小堆 {#min-heap-via-wrapping}

若要按自定义键构建最小堆，请将值包装在 `Reverse<T>` 中：

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### 协议实现 {#protocol-implementations-2}

| 约束 | 协议 | 类型 | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | 按优先级顺序比较元素 |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | 按升序对元素计算哈希 |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

相等性比较与哈希计算会对元素位置进行排序，并保持堆本身完整不变。具有相同元素和重数的堆在不同插入顺序下仍会比较相等并产生相同的哈希值。

---

## `BTreeMap<K, V>` / `BTreeSet<T>` —— 有序集合 {#btreemap-btreeset-ordered}

B 树按照 `K: Ord` 定义的顺序保存键。每个节点最多容纳十一个键。当节点填满时，插入操作会分裂该节点，并将中位键及其值移入父节点。

插入与移除操作会移动键和值。仿射键需要实现 `Ord`，值也可以是仿射的。相等的键会替换所存储的值。`insert` 在 `Maybe.Some` 中返回先前的值并保持条目数不变。插入新键则返回 `Maybe.None`。`get(&key)` 使用相同的排序，当键不存在时返回 `Maybe.None`。

`get_mut(&key)` 为已存在的键返回指向其值的可变引用。通过借用的值进行修改会就地更新条目。`remove_entry(&key)` 移除键与参数比较相等的条目。返回的二元组包含所存储的键及其值。当键不存在时，两种操作均返回 `Maybe.None`。`pop_first()` 移除最小条目，`pop_last()` 移除最大条目。

`iter_mut()` 按键序访问条目。每一对都从同一个树节点借用其共享的键与可变的值。对值的更新可以通过后续的 `get` 观察到，即便键仅按其某个字段进行排序也是如此。

`keys_list()` 克隆键，`values_list()` 克隆值，而 `to_entries()` 克隆每对中的两个字段。这三个列表均遵循键的顺序。克隆可能会借用所存储条目的某个字段。在使用该引用期间，树必须保持存活。

`filter` 和 `partition` 按键序对每个条目调用一次谓词。`filter` 仅克隆通过谓词的条目。`fold` 按相同顺序访问条目。映射后的值可以借用原始条目的字段。在使用该字段期间请保持树存活。

`into_iter()` 消费树并按键序产出存储的条目。映射产出 `(K, V)`，集合产出 `T`。丢弃迭代器会释放其剩余条目。存储的引用在其被引用对象存活期间仍然可用。若要借用条目并保留树以供后续操作，请使用 `iter()`。

`drain()` 清空映射并按键序产出所存储的键值对。在 drain 迭代器仍在使用期间，映射可以接收新条目。`into_keys()` 与 `into_values()` 消费映射并按相同顺序返回所存储的键或值。`destination.append(&mut source)` 将条目移动到目标中并清空源。对于相等的键，目标保留其已存储的键并采用来自源的值。

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

此处 `previous` 为 `Maybe.Some(34)`，`current` 为 `Maybe.Some(73)`，且 `prices.len()` 为 `1`。

### 通用操作（BTreeMap/BTreeSet 共用） {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` 要求 `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` 还提供 `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | 按升序排列 |
| `.keys() / .values() / .values_mut()` | 仅映射可用 |
| `.into_iter()` | 消费树并产出拥有所有权的条目 |
| `.drain()` | 排空所有条目（映射要求 `K: Clone, V: Clone`；集合要求 `T: Clone`） |
| `.retain(\|k, v\| pred) / \|v\| pred` | 要求保留的键/值实现 `Clone` |
| `.clear()` |  |

### 有序操作 {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // 最小
m.last_key_value()  -> Maybe<(&K, &V)>    // 最大
m.pop_first() -> Maybe<(K, V)>            // K: Clone（BTreeSet -> Maybe<T>，T: Clone）
m.pop_last()  -> Maybe<(K, V)>            // K: Clone（BTreeSet -> Maybe<T>，T: Clone）

m.range(lo..hi)                  // 范围内的迭代器（共享引用）
m.iter_mut()  m.values_mut()     // 可变迭代作用于整棵映射树
m.split_off(&key) -> BTreeMap<K,V>   // 拆分为两半（K: Clone，V: Clone）
```

### Entry API {#entry-api}

与 `Map` 的 Entry API 形式相同（`or_insert`、`or_insert_with`、`and_modify`、`or_default`），其中 `BTreeEntry` 的变更方法带有 `where K: Clone, V: Clone` 约束。

### 示例 —— 窗口指标 {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … 填充数据 …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### 选型指南 {#choice-guide}

| 需求 | 选用 |
|---|---|
| 按键查找，不限顺序 | `Map<K,V>`（哈希） |
| 按键查找 **+** 有序迭代 | `BTreeMap<K,V>` |
| 集合成员判断，不限顺序 | `Set<T>` |
| 集合成员判断 **+** 有序迭代 / 范围查询 | `BTreeSet<T>` |
| FIFO/LIFO 队列 | `Deque<T>` |
| 优先队列 | `BinaryHeap<T>`（或用 `Reverse` 包装实现最小堆） |
| “仅需一个列表” | `List<T>` |

---

## 切片工具（`slice.vr`） {#slice-utilities-slice-vr}

> **状态：partial。**
> `&[T]` 在源码层面表示对连续一段 `T` 的借用视图，但在 VBC 运行时中，切片接收者与 `List` 共享运行时种类，因此声明在 `implement<T> [T] { ... }` 中、但未同时存在于 `List<T>` 上的方法会通过 `CallM` 分派，并可能因 `method 'List.<name>' not found` 失败。在 `List<T>` 上具有并行实现的方法已在 `--interp` 下通过一致性测试：
>
> | 方法 | 一致性 |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | 支持 |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | 支持 |
> | `min`, `max`, `contains` | 支持 |
> | `iter()` → `SliceIter.next()` | 支持 |
>
> 仅属于切片的方法（`eq_slice`、`cmp_slice`、`to_list`、`binary_search`、`partition_point`、`position` / `rposition`、`is_sorted`、`starts_with` / `ends_with`）仍存在限制，因为 `&[T]` 在这些调用点共享 `List` 的运行时分派种类。

`&[T]` 是表示“连续一段 `T` 的借用视图”的共享类型。在合理之处，所有集合的 `.iter()` 与索引操作都会产出切片。

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // 滑动窗口，大小为 n，Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // 子切片迭代器
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // unsafe 桥接（[T] 上无 as_mut_ptr）
```

`List<T>.as_slice()` 与 `List<T>.as_mut_slice()` 可为你提供 `&[T]` / `&mut [T]`，以便与接收切片的函数进行互操作。

### 跨分段交换元素 {#exchanging-elements-across-a-split}

对于可变切片，`split_at_mut(middle)` 返回 `middle` 之前的部分以及从 `middle` 开始的部分。这两部分借用同一个所有者。可以在同一次调用中将来自每一部分的元素传给 `swap`。在零处切分会使第一部分为空。在长度处切分会使第二部分为空。

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

切片还提供一个 `swap(a, b)` 方法。两个索引均相对于该切片。相等的索引会使元素保持原位，而任一索引越界都会触发边界断言。

### 搜索与排序借用切片 {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` 接收一个借用的查询值以及一个从每个元素中提取有序键的函数。切片必须已经按该键排好序。命中时返回位于某个匹配元素处的 `Result.Ok(index)`。未命中时返回位于插入位置（包括两端）的 `Result.Err(index)`。

`sort_by` 和 `sort_by_key` 会保留相等元素的原始顺序。它们比较借用的元素并通过交换来移动元素，因此仿射元素与仿射键均可参与。其临时存储大小与切片长度成正比，用于保存整数位置。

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

`fill` 借用其提供值并将其克隆到每个元素中。诸如 `fill(42)` 这样的整数会自动借用。`copy_from` 和 `copy_from_slice` 要求切片长度相等且元素实现 `Copy`。

`rows.as_slice().chunks(2)` 从 `rows` 中借用。对于 `[11, 13, 17]`，连续调用 `next()` 将依次产出 `[11, 13]`、`[17]`，然后是 `Maybe.None`。只要 `rows` 仍然存活，你在获取第二个分块之后仍然可以读取第一个分块。解释器也能正确返回首个精确分块、滑动窗口或由谓词分隔的片段。
在 macOS 上，原生编译还可能会拒绝 `binary_search_by_key` 的切片方法目标或 `sort_by` 中的比较器调用。

---

## 实现摘要 {#implementation-summary}

| 集合 | 默认实现 | 备注 |
|---|---|---|
| `List<T>` | 可扩容连续缓冲区，增长因子 = 2 | 可通过 `@repr(contiguous, growth = N)` 覆写 |
| `Map<K,V>` | 源码中使用 Robin Hood 探测；解释器使用独立存储 | 参见 [Map 支持情况](#map-support)；源码与解释器使用各自独立的条目表示。 |
| `Set<T>` | Robin Hood `Map<T, ()>` | `Map<T, ()>` 的薄包装器；继承与顺序无关的 `Eq` 与 `Hash` |
| `Multiset<T>` | Robin Hood `Map<T, Int>` | 缓存总数 `cardinality()` 与不重复计数 `distinct_len()` |
| `BTreeMap<K,V>` | 最小度数为 6 的 B 树 | 每个节点最多 11 个键 |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | 按 `T: Ord` 排序 |
| `BinaryHeap<T>` | 数组支持的二叉堆 | 二叉堆布局 |
| `Deque<T>` | 环形缓冲区 | 旋转仅需更新指针 |

## 复杂度对比 {#complexity-comparison}

| 集合 | 查找 / 访问 | 插入 | 移除 | 两端压入 / 弹出 | 有序迭代 |
|---|---|---|---|---|---|
| `List<T>` | 按索引 `O(1)`；搜索 `O(n)` | 尾部 `O(1)`*，中间 `O(n)` | 尾部 / `swap_remove` `O(1)`，保序移除 `O(n)` | 尾部 `O(1)`*，头部 `O(n)` | 索引顺序 |
| `Deque<T>` | 按索引 `O(1)` | 首尾 `O(1)`*，中间 `O(n)` | 首尾 `O(1)`，中间 `O(n)` | 两端均为 `O(1)`* | 插入 / 队列顺序 |
| `Map<K, V>` | 平均 `O(1)` | 平均 `O(1)`* | 平均 `O(1)` | — | 未指定 |
| `Set<T>` | 平均 `O(1)` | 平均 `O(1)`* | 平均 `O(1)` | — | 未指定 |
| `Multiset<T>` | 平均 `O(1)` | 平均 `O(1)`* | 平均 `O(1)` | — | 未指定 |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | 最小/最大 `O(log n)`（`pop_first`/`pop_last`） | `Ord` 升序 |
| `BinaryHeap<T>` / `MinHeap<T>` | 查看最大/小值 `O(1)` | `O(log n)` | 弹出最大/小值 `O(log n)` | `O(log n)` | 通过 `drain_sorted` / `into_sorted_list`（`O(n log n)`） |
| `LruCache<K, V>` | 平均 `O(1)` | 平均 `O(1)` | 平均 `O(1)` | LRU 驱逐 `O(1)` | 最近使用顺序 |
| `Trie<V>` | `O(\|key\|)` 字节 | `O(\|key\|)` 字节 | `O(\|key\|)` 字节 | — | 前缀遍历 |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`*（`find`），`O(log n)`（`representative`） | `O(1)` | — | — | — |
| `AliasSampler` | 每次加权采样 `O(1)` | 构建 `O(n)`（`from_weights`） | — | — | — |

*\* 跨越扩容或路径压缩步骤的摊还复杂度。*

---

## 缓存 {#caches}

### `LruCache<K, V>` {#lrucache}

插入相等的键会替换其值并返回先前的值。`get(&mut self, key: &K) -> Maybe<V>` 会将匹配条目移至最近使用位置并返回拥有所有权的副本（要求 `V: Clone`）。`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` 同样会将存在的键标记为最近使用并更新 `hits()` / `misses()`，但会就地可变借用所存储的值而无需 `V: Clone`——适用于就地更新或非 `Clone` 的有状态值（`@noescape` 键约束使返回的 `&mut V` 仅绑定于 `&mut self`；请在通过 `insert`、`remove` 或 `clear` 修改缓存之前结束该借用）。`peek` 保持条目位置不变并返回拥有所有权的副本（`V: Clone`）。键需要实现 `Hash + Eq`。`remove` 将所存储的值转移给调用者，包括仿射值。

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

`stats()` 提供只读的 `size()`、`hits()`、`misses()` 与 `evicted()` 计数器。两种缓存都会将小于 1 的容量钳制为 1，并在 `clear()` 之后保留其计数器。

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` 设置容量与默认生存期。`insert_with_ttl` 为单个条目设置生存期。
`get` 会检查单调时钟截止时间，并在条目仍有效时返回指向所存储值的引用。
在保留显式类型的 `Maybe<&V>` 之前请先绑定查询变量，并在对缓存执行变更操作之前结束使用该引用。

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

`purge_expired()` 返回被移除的条目数。在查找或清理过程中移除了已过期条目时，`expired()` 计数递增。容量驱逐会递增 `evicted()`。其余统计信息使用与 `LruCache` 相同的访问器。

在 macOS 原生构建中，首次 `insert(5, 19)` 在两种缓存中均可完成，且 LRU 报告大小为 1。但随后的 `get(&5)` 在任一缓存中都可能返回错误结果。解释器则能从两者中正确取回 19。

---

## 概率草图 {#probabilistic-sketches}

Bloom / HLL / Count-Min 三件套 —— 在有界内存下回答“X 是否存在？”、“有多少个不重复项？”、“出现了多少次？”。
每个草图都通过 `core.random.secure.fill_secure` 为各自过滤器生成独立的 CSPRNG 密钥并用于 HMAC-SHA256 键控哈希，使对抗性输入无法使误差突破理论边界。

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // 预期元素数量
    1000,      // 目标假阳性率 × 1,000,000 (0.1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // 原子检查并设置
bf.clear();                                 // 生成新的 HMAC 密钥
```

采用 Kirsch-Mitzenmacher 双重哈希：一次 HMAC 调用 → 两个 64 位半区 → 通过 `h1 + i × h2 mod m` 计算 $k$ 个探测偏移量。典型操作：端到端约 150 ns。

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB，误差 0.81%
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// 跨进程可合并的草图共享一个 32 字节密钥。
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

采用 Flajolet 等人（2007）算法并带有小范围线性计数修正。
精度 `p ∈ [MIN_PRECISION, MAX_PRECISION]`（`4..=16`）控制内存与精度之间的权衡；`DEFAULT_PRECISION`（`14`）与 Redis `PFCOUNT` 默认值一致。

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0.1% 误差 (ε)，99.9% 置信度 (1 - δ) —— 76 KiB。

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // 可能高估，但绝不低估
```

Cormode & Muthukrishnan 2005 算法。宽度 $w = \lceil e / \varepsilon \rceil$，深度 $d = \lceil \ln(1/\delta) \rceil$。使用饱和 `UInt32` 单元 —— 即使热点项观测次数超过 40 亿次也不会发生回绕。

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` 将容量钳制为至少 1。`offer(item)` 会保留前 `capacity()` 个元素。填满之后，它会从操作系统的随机源抽取一个无偏秩。当该秩小于容量时，新元素将替换该槽位中的旧元素。返回值表示本次 `offer` 是否保留了该元素。在观测了 $n$ 个元素之后，每个元素被保留的概率均为 $\min(1, \text{capacity} / n)$。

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

`len()` 统计已保留的样本数，而 `seen()` 统计已接受的 `offer` 调用次数，包括丢弃了输入的调用。该计数器支持完整的 `UInt64` 范围。在观测次数达到 `UInt64.MAX` 后再次 `offer` 新元素，会在样本发生变化之前触发 panic。

`reset()` 丢弃已保留的元素、保留容量并将计数重置为零。`take()` 消费蓄水池并将样本（包括仿射记录）转移到拥有所有权的 `List<T>` 中。样本元素无需实现 `Clone`。

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // 默认 160 个虚拟节点 (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

兼容 Ketama 的位置推导 —— 虚拟节点位置取
`sha256(node_name + "-" + decimal(vnode_idx))[..8]` 作为小端序 `UInt64`。
在线路协议层面兼容 memcached Ketama、Redis `ring_hash` 以及 Envoy `ring_hash` 负载均衡器。

添加或移除一个节点仅会迁移 `key_count / node_count` 个条目（一致性哈希特性）。
`nodes_for_key(key, N)` 按优先级顺序返回 $N$ 个不重复节点 —— 主节点在前，副本节点在后。

---

## `AliasSampler` —— O(1) 加权采样（`core.collections.alias_sampler`） {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

Walker 别名法（通过 Vose 的 $O(n)$ 双队列算法构建）利用 CSPRNG 熵（`random_u64` 结合拒绝采样以消除取模偏差），以每次采样 $O(1)$ 的时间从任意有限非负权重中抽取离散索引。请从 `core.collections.alias_sampler` 显式挂载（未在 `core.collections` 根路径重导出）。

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* 概率表 + 别名表 */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // 0..self.len() 范围内的索引
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // 所采样元素的克隆
    public fn len(&self) -> Int;
}
```

`AliasError` 实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`。权重无需归一化；零权重永远不会被采样，而空切片或全零权重向量会返回 `AliasError.EmptyWeights`。

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="当前一致性状态"}
`core.collections.alias_sampler` 在一致性清单中标记为 **partial**：其单元、属性、集成与回归测试套件在解释器下均已通过（涵盖 `AliasError` 变体与采样器元数据），而更广泛的原生 AOT 一致性仍在单独追踪中。
:::

---

## `UnionFindInt` 与 `UnionFind<T>` —— 并查集 {#unionfindint-and-unionfind-disjoint-set-union}

使用不相交集合森林（disjoint-set forest）在边不断到达时追踪连通分量。一次成功的 `union` 会合并两个分量。重复合并会返回 `false`。查询操作可以判断连通性、分量大小或每个成员共享的代表元。

### 稠密整数键 {#dense-integer-keys}

`UnionFindInt.new(n)` 为 `0..n` 中的每个整数创建一个独立分量。通过共享借用可以使用 `representative` 检查森林。在独占借用下，`find` 还会执行路径压缩，使后续查询更加高效。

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

### 泛型键 {#generic-keys}

`UnionFind<T>` 接受实现了 `Hash` 和 `Eq` 的键。它对每个不同的键只存储一次，并通过相等性比较解决哈希冲突。底层使用稠密整数森林来追踪连通分量。仅返回拥有所有权键的 `find` 要求 `T: Clone`。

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

`make` 注册一个键，`union` 同时注册两个端点。查询会将未注册的键视作其自身的单元素分量，且不改变已注册键的数量。合并后代表元可能会发生变化。请使用 `same_set` 测试成员是否属于同一集合。

### 操作复杂度 {#operation-costs}

| 操作 | 稠密森林 |
| --- | --- |
| 通过共享借用调用 `representative` | 按秩合并下最坏为 `O(log n)` |
| `find`、`union`、`same_set`、`component_size` | 配合路径压缩后摊还 `O(α(n))` |
| `len`、`component_count` | `O(1)` |
| `UnionFindInt` 上的 `clear` | `O(n)` |

泛型操作还会对每个被查询的键计算哈希，并比较共享相同哈希的键。当所有键都具有相同的哈希值时，一次查找可能需要检查所有已注册的键。

---

## 集合模块中的已知缺陷 {#open-defects-in-collections}

针对已填充映射的对照组测试记录了三类失败模式。
这些结果适用于已测试的解释器接口；它们并不确立完整的原生覆盖率。

| 缺陷 | 表现位置 | 证据 |
|---|---|---|
| 访问源码布局可能失败：`entry`、`get_key_value`、`get_or_default`、`remove_entry`、`into_keys`、`into_values`、`invert` | 包括已填充映射；具体方法与调用路径均有关 | 字段访问失败；参见 [Map 支持情况](#map-support) |
| `clone` 与 `partition` 可能触发 trap | 复制与划分映射时 | `Map.clone` 与 `Map.partition` 处发生空指针解引用 |
| `extend` 完全无法在其接收者上找到 `next` | 将一个映射合并到另一个映射中时 | 映射本身被传到了期望迭代器的位置 |

`entry` 在已填充映射对照组中也存在失败记录。仅用空映射并不足以解释该失败。

基础的查找与更新操作已具备解释器覆盖。但这并不确立每个 entry 操作、迭代器辅助方法、容量变更或原生执行路径的正确性；请参阅 [Map 支持情况](#map-support)。

包括 `keys_list()` 与 `values_list()` 在内的键和值迭代器已具备解释器执行覆盖。映射复制仍是一项独立限制：`core.base.data` 中的 `Data.merge` 会调用 `Map.clone`，从而可能触发其失败。

### 变通方案 {#workarounds}

`to_entries()` 可以正常工作，因此需要产出键值对的查找可以通过在其上过滤来实现。
对于 `entry` 风格的逻辑，当拆分后的查找与更新符合操作语义时，请使用 `get` 后接 `insert`。

### 专项可运行对照组 {#focused-working-controls}

以下行为具备独立的执行对照组验证：

* **未命中时的 `Map.get`** 返回 `Maybe.None`。
* **`Map.get_mut`** 在未命中时返回 `Maybe.None`，在命中时返回可变引用。在解释器下，标量替换与嵌套变体修改均可被随后的查找观测到。
* **`Map.contains_key`** 对已存在的键返回 `true`，对不存在的键返回 `false`。
* **字节完全相同的字面量上的 `Text` 相等性**返回 `true`，不同时返回 `false`。
* **`Text.from_utf8_unchecked`** 构造的 `Text` 其 `as_bytes().len()` 与 `len()` 一致 —— 输入两个字节，输出两个字节。
* **`Reservoir.offer`** 使用由 `random_u64` 提供的操作系统熵源。

请结合可运行的对照组与链接的各模块审计记录来评估相关 API 及执行后端。

## 集合架构状态 {#collection-architecture}

各集合模块在解释器下的覆盖程度有所不同；下表汇总了已支持的接口范围及已知限制。

| 模块 | 状态 | 已知限制 |
|---|---|---|
| `lru` | stable | — |
| `deque` | stable | — |
| `reservoir` | usable | [Reservoir](#reservoir) 说明了替换、所有权转移与计数溢出行为。 |
| `toposort` | partial | [图集合](#graph-collections) 说明了排序与 macOS 原生覆盖情况。 |
| `heap` | usable | `Heap.into_inner` 无法在泛型接收者上分派 |
| `set` | usable | `into_list` 与 `extract_if` |
| `map` | partial | [Map 支持情况](#map-support) 说明了查找、变更、entry 与迭代器的限制。 |
| `list` | usable | `List.of`、`from_elem`、`fill` 以及洗牌（shuffle）辅助函数 |
| `slice` | usable | `position` 分派到了错误的方法 |
| `multiset` | limited | `iter()` 无法通过包装器正确分派 |
| `trie` | partial | 解释器支持精确与前缀操作。macOS 原生执行在定长数组键与最长前缀查找上存在限制。[字节字典树](#byte-trie) |
| `btree` | partial | 解释器支持插入、可变查找、移除已存储条目以及跨节点分裂和合并的两端提取。macOS 原生执行在经过多次节点分裂扩容映射的程序中可能会发生错误（fault）。 |
| `bloom` / `hyperloglog` / `count_min` | limited | 它们共用的哈希辅助函数无法跨模块边界解析 |
| `alias_sampler` | limited | 构造过程受阻于同一个解析缺陷 |

这三种概率数据结构与 `alias_sampler` 共享同一个根因：跨模块边界的调用是按生成模块内的数字 ID 解析的，因此当某个标准库函数体被传递性地调用 —— 且其所属模块从未被程序直接挂载（mount）时 —— 调用就可能落到一个毫不相干的函数上。这四个模块共享同一跨模块调用解析限制。

---

## 另见 {#see-also}

- **[base](/zh/docs/stdlib/base)** —— `Iterator` 协议与适配器。
- **[text](/zh/docs/stdlib/text)** —— `Text`（语义上的“Unicode 标量集合”）。
- **[math](/zh/docs/stdlib/math)** —— 定宽位向量（`core.math.bitvec.BitVec`）与数学集合。
- **[sync](/zh/docs/stdlib/sync)** —— 锁包装器（`Mutex<List<T>>` 等）。
- **[语言参考 → 模式](/zh/docs/language/patterns)** —— 针对这些类型的切片模式、记录模式与剩余（rest）模式。
