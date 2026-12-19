---
sidebar_position: 2
title: 集合（collections）
description: "List、Map、Set、Deque、BinaryHeap、BTreeMap、BTreeSet —— 语义诚实的各类集合类型。"
status: partial
locale: "zh"
canonicalId: "stdlib/collections"
canonicalSha256: "4e8fb8f10ed4c0e1"
slug: "/zh/docs/stdlib/collections"
---

# `core.collections` —— 列表、映射、集合与双端队列 {#core-collections-lists-maps-sets-deques}

语义诚实的数据结构。你只需面向协议编程，编译器会为你选择底层实现。

## 模块状态 {#module-status}

每个 `core.collections.*` 模块都带有明确的一致性状态标识，让你清楚目前哪些能力可以依赖、哪些仍在演进中。
该状态是基于 `core-tests/collections/<module>/` 在 `verum test --interp`（Tier 0 VBC（Verum 字节码）解释器）和 `verum test --aot`（Tier 1 LLVM AOT）下对模块 API 表面进行测试所得出的真值表。

:::note{title="后端覆盖范围"}

模块状态记录的是一致性测试的覆盖情况，并不保证解释器与原生执行之间所有集合操作的行为完全一致。各模块的审计覆盖了不同的子集；在选择执行模式时，请结合具体 API 的后端限制进行判断。

**已知限制：** 原生 `List<Byte>` 分配在收缩后重新扩容的路径上可能返回无效句柄。在该路径得到验证之前，请勿在生产环境中依赖原生字节列表的重新调整大小操作。
空和非空 `List<Byte>` 与 `List<Int>` 的收缩、压入（push）、预留（reserve）以及值保留检查均已在解释器下通过。这些结果仅覆盖上述操作，并不涵盖所有 `List` 方法或其他集合。

:::

| 状态 | 含义 |
|---|---|
| **complete** | 包含 **stable** 所需的全部条件，并达到一致性清单对其最高评级设定的覆盖标准：通过基于属性的测试固化代数定律、验证跨标准库集成，并且该模块的审计发现已落地或已有处理路径。达到 complete 还要求在解释器和原生 AOT 后端中均通过端到端检查；仅有 **stable** 并不意味着这一点。 |
| **stable** | 已覆盖的测试套件在解释器下通过。原生覆盖情况必须单独说明；该状态并不确立后端一致性。请参阅[共享状态约定](./status-convention.md#status-keywords)。 |
| **partial** | 仅 API 的一部分子集具有实测覆盖率。使用前请查阅特定后端的限制；单个测试通过或未被忽略并不构成生产环境安全性保证。 |
| **regression-only** | 模块受上游标准库或语言级缺陷阻塞。公开 API 测试尚未通过——目前仅有带 `@ignore` 的回归测试用于锁定缺陷形态。在升级状态前请避免在生产环境中使用。 |
| **undocumented** | 本参考文档具有权威性，但该模块尚未接入 `core-tests/` 一致性测试套件。当前页面是对源码尽力而为的快照，可能与运行时行为存在偏差。 |
| **unverified** | 一致性测试套件尚未针对该模块运行，因此其行内没有任何实测依据。与 **undocumented** 不同：该模块**已**接入 `core-tests/`，但自要求记录实测结果的活跃性检查以来尚无运行结果记录。 |

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) —— 解释器下的收缩/重新扩容与预留检查可正确保留 Byte 和 Int 值。原生字节列表分配在该路径上仍不安全；参见上文的后端限制。其余方法覆盖仍为部分覆盖。 |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) —— 解释器覆盖范围包括查找、插入、移除以及通过 `get_mut` 进行原地修改。Entry 操作、迭代器辅助方法与映射复制仍未完善。参见 [Map 支持情况](#map-support)。解释器结果不能确立原生覆盖率。 |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) —— 包含 23 个单元测试 + 10 个属性测试 + 5 个集成测试 + 4 个已固化的回归测试。`Set.insert` 返回 `Bool`（原为 `Unit`）；`Set.union` / `Set.intersection` 会对 CBGR（基于能力与代际的引用）引用查找键自动解引用。 |
| `multiset.vr` | **partial** | 构造函数、借用查询、计数代数以及中断保留（interrupted retention）均在解释器下通过。使用仿射键进行原生重复插入时可能会报告错误的计数。[多重集](#multiset-hash-bag-with-multiplicities)。 |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) —— 当前活跃的一致性测试套件在解释器下全部通过。已新增第 8–14 节（环回后的 get / get_mut / contains / 清空并重填 / with_capacity / 单元素边界情况 / 连续 push_front / 耗尽后重填 / 交替推入弹出）。标准库类型声明字段顺序与运行时拦截分配相匹配。 |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) —— 构造、各变体下的 `push_pop` 与 `replace`、`try_push`、单元素场景、任意顺序插入、重复元素、列表转换、`clear` 以及批量耗尽（drain）均已覆盖。内部实现已从原始指针读取迁移至安全的索引访问器。 |
| `btree.vr` | partial | 解释器支持在非空映射上进行插入、可变查找与移除。测试覆盖了根节点分裂、合并以及用户自定义键的排序。[B-tree 测试](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) |
| `slice.vr` | **partial** | 借用访问、按键查找、仿射元素的稳定排序、连续分块以及窗口迭代器与分割迭代器的首个结果均在解释器下覆盖。[切片工具](#slice-utilities-slice-vr) |
| `lru.vr` | **partial** | 最近使用顺序、键冲突与所有权替换值均在解释器下覆盖。[缓存](#caches) |
| `ttl_cache.vr` | **partial** | 存活值借用、截止时间过期、清理（purging）与容量驱逐均在解释器下覆盖。[缓存](#caches) |
| `bloom.vr`          | **regression-only** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) —— `BloomFilter.try_new` 及错误变体已覆盖。 |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) —— 构造函数、精度常量、错误变体以及 `merge` 的精度不匹配情况均已覆盖。 |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) —— 构造与错误代数已覆盖。 |
| `reservoir.vr` | **partial** | [蓄水池采样](#reservoir)覆盖了填充、均匀替换、所有权、重置与流计数上限。 |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) —— 5 个单元测试 + 5 个属性测试 + 2 个集成测试 + 4 个 PASS-GUARD + 1 个带有 `@ignore` 的非空环测试。空环接口（new / with_virtual_nodes / node_count / position_count / node_for_key-on-empty / nodes_for_key-on-empty / DEFAULT_VIRTUAL_NODES）已全部通过；`add_node` 集成测试因等待 `Text.from` 可达性而延后。 |
| `adjacency_list.vr` | **partial** | 孤立顶点、平行边、自环与借用边列表均在解释器下覆盖。[图集合](#graph-collections) |
| `alias_sampler.vr`  | **regression-only** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) —— 1 个单元测试 + 1 个属性测试 + 1 个集成测试 + 4 个回归测试。`AliasSampler` 构造受限于 RNG 与包装记录布局。当前可用表面：`AliasError` 变体。 |
| `toposort.vr` | **partial** | 解释器覆盖了稳定依赖顺序、哈希冲突、重复边、环检测以及自有键的消费式遍历。[图集合](#graph-collections) |
| `trie.vr` | **partial** | 精确查找、前缀枚举、空键与仿射值所有权均在解释器下覆盖。[字节前缀树](#byte-trie) |
| `union_find.vr` | 稠密与泛型森林 | [共享查询、路径压缩与键冲突](#unionfindint-and-unionfind-disjoint-set-union) |

### 字节前缀树 {#byte-trie}

`Trie<V>` 接受任意字节切片，包括空键。对于精确匹配，`insert` 会返回先前的值。`remove` 会将该值的所有权转移给调用方，并保持更长键的可达性。这两个操作均接受非 `Clone` 值。`contains` 仅测试精确键是否存在。

`get`、`longest_prefix` 与 `entries_with_prefix` 返回自有副本，因此要求 `V: Clone`。最长前缀查找在无更长匹配时可以返回空键作为兜底。前缀枚举以未指定的顺序返回完整键，并采用迭代方式遍历深层分支。

在 macOS arm64 上，对由列表支持的 2048 字节键进行插入、枚举与移除可在原生代码中正常工作。在填充若干相关键后执行最长前缀查找可能会触发错误。原生编译器在将定长数组键转换为字节切片时也可能会拒绝编译。

### 图集合 {#graph-collections}

`AdjacencyList<V, L>` 保留顶点的插入顺序。`add_edge` 会注册两个端点、按插入顺序保留平行边，并将标签移入边中。对于孤立顶点，`out_edges_ref(&v)` 返回包含空列表的 `Some`。未知顶点则产生 `None`。边列表保持从图中借用。

`TopoGraph<N>` 对每个不同的节点仅存储一次。节点须实现 `Hash + Eq`。当哈希值相同时，图会比较键是否相等。重复的边视为单个前置依赖。每一轮就绪节点均遵循顶点插入顺序。遇到环时将返回 `TopoError.Cycle`，其中包含诸如 `"node 0"` 等标签，表示未解决节点基于零的插入位置（包括前置依赖依赖于环的节点）。

`toposort()` 返回自有副本并要求 `N: Clone`。`append_sorted(&mut output)` 消费该图，并将原始值移动到既有输出前缀之后。若存在环，则整个输出保持不变。

在 macOS 上，检查平行边标签的原生客户端以及对具有相等哈希的记录键进行排序的原生客户端可能会返回与解释器不同的结果。

### 核心数据结构 {#core-data-structures}

| 文件 | 内容 |
|---|---|
| `list.vr` | `List<T>` 与适配器（`ListIter`、`Drain`、`Chunks`、`Windows` 等） |
| `map.vr` | `Map<K,V>` 与 `MapEntry<K,V>`、`OccupiedEntry`、`VacantEntry`、`MapIter`、`Keys`、`Values`、`Drain` |
| `set.vr` | `Set<T>` 与 `SetIter`、`SetDrain` |
| `multiset.vr` | `Multiset<T>`（带严格正重数的哈希袋）与 `MultisetIter`、`MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` 与 `DequeIter`、`DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`、`MinHeap<T>`、`HeapDrainSorted`、`Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`、`BTreeSet<T>`、`BTreeEntry`、范围迭代器 |
| `slice.vr` | 切片工具 —— `slice_iter`、`chunks`、`windows`、`split_at` |

### 缓存与概率草图 {#caches-probabilistic-sketches}

| 文件 | 内容 |
|---|---|
| `lru.vr` | `LruCache<K,V>` —— 纯容量受限的 LRU 缓存 |
| `ttl_cache.vr` | `TtlCache<K,V>` —— LRU + 单条目 TTL |
| `bloom.vr` | `BloomFilter` —— “X 是否存在？”概率集合 |
| `hyperloglog.vr` | `HyperLogLog` —— “有多少不同元素？”基数估计 |
| `count_min.vr` | `CountMinSketch` —— “X 出现了多少次？”频率估计 |
| `reservoir.vr` | `Reservoir<T>` —— Algorithm R 均匀流式采样 |
| `consistent_hash.vr` | `ConsistentHashRing` —— 兼容 Ketama 的一致性哈希分布 |

每个集合都为其元素类型声明了可用的协议。
例如，`List<T>` 实现了 `IntoIterator`，而 `list.iter()` 返回一个实现了 `Iterator` 的 `ListIter<T>`。`Set<T>` 在迭代时要求 `T: Hash + Eq`。各个集合小节给出了克隆、比较与哈希所需的约束。如果集合的相等性判断忽略插入顺序，则相等的集合即使插入顺序不同也必须产生相同的哈希值。

---

## `List<T>` —— 动态数组 {#list-dynamic-array}

### 自有存储与借用元素 {#owned-storage-and-borrowed-elements}

`List<T>`、`Map<K, V>`、`Set<T>` 和 `Deque<T>` 各自拥有其底层存储空间。
它们的分配指针本身并不会让一个自有结果借用调用方的局部变量。编译器将这种底层存储与实际元素、键或值类型中所携带的引用区分开来：返回 `List<Int>` 不同于返回 `List<&Int>`，后者的元素仍然借用着其他值。嵌套记录和类型别名同样保留这一区分。

拥有底层分配并不会延长指向其中视图的生命周期。
返回集合内部引用的回调必须保留该集合的生命周期，且包含引用的集合不能比其所指对象存活更久。当声明来自已编译的 cog 时，适用相同的规则。具有相同短名称的用户自定义类型不会继承标准集合的存储契约。

### 操作 {#operations}

在末尾压入或弹出元素的均摊时间复杂度为 O(1)。索引访问为 O(1)。在中间插入需要移动后续元素，因此为 O(n)。

| 操作 | 元素要求 | 结果 |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | 格式化每个元素并在相邻元素之间插入分隔符。空列表产生空文本。 |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | 从 `T.zero()` 开始，从左到右累加克隆后的元素。 |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | 从 `T.one()` 开始，从左到右累乘克隆后的元素。 |
| `rows.flatten()` | `List<List<T>>` 且 `T: Clone` | 返回一个新的 `List<T>`，按顺序包含每一行的克隆元素。空行不贡献任何元素。 |

### 构造 {#construction}

| 操作 | 结果 |
| --- | --- |
| `List.new()` | 创建一个空列表。外围的 `List<T>` 类型标注可提供元素类型。 |
| `List.with_capacity(n)` | 创建一个具有足够空间容纳指定数量元素的空列表。分配失败将触发 panic。 |
| `List<T>.try_with_capacity(n)` | 返回 `Result<List<T>, AllocError>`。负数容量产生 `AllocError.CapacityOverflow`。 |
| `List.from(array)` | 按原顺序将自有数组中的元素转移至列表中。 |
| `List.from_slice(slice)` | 将借用切片中的元素克隆到列表中。 |

包含仿射值的数组会被 `List.from` 消费。若要克隆元素并保留原数组，请使用 `List.from_slice(&values[..])`。
列表也可以携带指向原始值的独立独占引用。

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

成功的容量预留会保持长度不变。如果列表中存储的是引用，扩充其缓冲区时仍会保留它们的所指对象。对元素槽位的借用必须在可能重新分配缓冲区的操作之前结束。
特化构造函数可以直接出现在 `match` 表达式中，包括当元素类型为引用时。

`[1, 2, 3]` 构造一个数组字面量。`[0; 10]` 将元素重复十次。
数组字面量构造使用的是规范的集合声明及其受支持的构造操作。仅凭名为 `List` 的用户类型、泛型类型参数或 `ArrayCoercible` 标记并不足以获得该构造能力。

返回 `List<T>` 的函数或闭包可以直接将生成的紧凑数值数组复制到一个支持增长的新列表中。此转换具有[特定的返回边界限制](../language/types.md#returning-an-array-as-a-list)；它并不适用于所有数组值表达式或函数参数。

### 容量与大小 {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` 和 `Deque.len()` 可以在 `pure fn` 中调用，包括当容器持有仿射元素时。两者均借用容器并保持其元素存活。

### 访问 {#access}

| 操作 | 结果 | 越界或为空 |
|---|---|---|
| `xs[i]` | 索引 `i` 处的元素 | 触发 panic |
| `get(i)`、`first()`、`last()` | `Maybe<T>` | `None` |
| `get_mut(i)`、`first_mut()`、`last_mut()` | `Maybe<&mut T>` | `None` |

使用可变访问器就地修改元素。查找成功会赋予调用方对该槽位的独占访问权。在最后一次使用该借用之后，列表便可以再次增长或移动。负索引同样返回 `None`。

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

### 原始指针 {#raw-pointers}

`xs.as_ptr()` 返回 `*const T`。在拥有独占访问权的情况下，`xs.as_mut_ptr()` 返回 `*mut T`。在使用指针期间，请保持所有者存活且分配稳定。已初始化范围为 `xs.len()` 个元素。零容量的列表可能会返回空指针。

`List<Byte>.new()`、`List<Byte>.with_capacity(n)` 以及声明目标类型为 `List<Byte>` 的字面量会连续存储字节。当泛型代码的元素类型解析为 `Byte` 时，也会获得相同的内存布局。这些列表可以向外部函数提供原始字节跨度。

由宿主提供或从字节码加载的列表可能会将每个字节存放在更宽的值槽中。两种指针方法在返回多元素跨度前都会检查步幅（stride）。索引、迭代以及借用切片同样适用于这些更宽的值槽。若要从此类列表获取连续字节，请创建一个紧凑的自有列表并逐一复制元素。

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

对于其他元素类型，外部 API 也需要其自身的标量或记录编码。指向 Verum 值槽分配的指针将直接暴露该分配的内部表示。

### 修改 {#mutation}

| | |
|---|---|
| `xs.push(value)` | 在末尾追加一个元素。 |
| `xs.try_push(value) -> Result<(), AllocError>` | 扩容失败时返回分配器错误，并保留现有元素与容量。被拒绝的值将被丢弃（drop）。 |
| `xs.pop() -> Maybe<T>` | 移出最后一个元素。 |
| `xs.pop_front() -> Maybe<T>` | 移出第一个元素。空列表返回 `None`。 |
| `xs.append(&mut other)` | 按顺序将所有元素移动至末尾。被清空的列表保留其容量。 |
| `xs.split_off(at) -> List<T>` | 将从 `at` 开始的后缀移入新列表。 |
| `xs.extract_if(predicate) -> List<T>` | 将匹配的元素移入新列表。两个列表均保留其原有顺序。若谓词触发 panic，源列表会保留所有元素。 |
| `xs.insert(index, value)` | 将值移入列表，并将后续元素向右移动一位。 |
| `xs.remove(index) -> T` | 移出存储的元素并将后续元素左移。返回值携带的引用仍借用其原始所指对象。 |
| `xs.swap_remove(index) -> T` | 移出 `index` 处的元素，并在 O(1) 时间内用最后一个元素填补空缺。 |
| `xs.swap(i, j)` | 就地交换两个元素。索引相等时列表保持不变。 |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | 从迭代器扩展 |
| `xs.retain(\|x\| pred(x))` | 仅保留匹配的元素 |
| `xs.dedup()` | 移除连续重复项（`T: PartialEq`） |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`，速度更快，非稳定排序 |
| `xs.reverse()` |  |
| `xs.fill(value)` | 借用该值并为每个元素克隆一次。要求 `T: Clone`。 |
| `xs.fill_with(\|\| make())` | 为每个元素调用一次生成器。空列表会进行零次调用。 |
| `xs.resize(new_len, value)` | `T: Clone` |

`swap` 和 `swap_remove` 在索引越界时均会触发 panic。它们的 `@noescape &mut self` 接收者将对列表的独占借用限制在本次调用范围内。如果你从 `List<&Int>` 中移除一个元素，返回的引用依然借用着原始整数。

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

对于 `T: Clone`，`xs.take(n)`、`xs.skip(n)` 与 `xs.slice(start, end)` 各自返回一个独立自有的 `List<T>`。它们按源顺序对每个选定位置调用一次元素的 `clone()`。若结果为空，则不调用任何元素方法。`slice` 的两个边界会被钳制（clamp）到列表范围内，且结束位置是排他的（左闭右开）。

### 迭代 {#iteration}

```verum
xs.iter()                 // ListIter<T>      惰性，Item = &T
xs.iter_mut()             // ListIterMut<T>   惰性，Item = &mut T
xs.into_iter()            // IntoList<T>      惰性，Item = T；消费 xs
xs.drain(start, end)      // Drain<T> 拥有被移除的范围，Item = T

xs.chunks(n)              // List<List<T>>    已物化（MATERIALISED）
xs.chunks_exact(n)        // List<List<T>>    已物化，余数被丢弃（DROPPED）
xs.chunks_exact_remainder(n)  // List<T>      chunks_exact 丢弃的部分
xs.windows(n)             // List<List<T>>    已物化
xs.enumerate()            // List<(Int, T)>   已物化
```

自有列表迭代器会移动其元素。对于 `List<(Int, &Int)>`，每个二元组都保留其对原始整数的引用。收集这些二元组时，会按原始顺序保留两个引用。

:::caution{title="其中部分方法会返回堆地址而非元素"}
在 Tier 0 上针对 `[1, 2, 3, 4]` 实测，表现正常与异常的界限并不符合直觉：

| 返回正确结果 | 返回指针或更糟的结果 |
|---|---|
| `chunks(2)`、`windows(2)` | `chunks_exact(2)`、`rchunks(2)` |
| `take(2)`、`skip(2)`、`filter`、`find` | `tail()`、`intersperse(0)`、`unique()` |
| `product()`、`is_sorted()`、`xs[i]` | `reduce(+)`、`take_while`、`split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` 正在从堆中读取一个毫不相干的字符串。自始至终长度和分隔符都是正确的，这使得该问题在冒烟测试中容易漏过：只有**元素本身**是错的。

**为什么会出现这种分化。** `List` 声明的记录类型与其运行时布局不一致——运行时将 `len` 存放在槽位 0，而从记录的指针字段进行索引的标准库方法体会将 `Int` 解析为指针。那些能给出正确结果的方法之所以正确，是因为解释器使用原生实现**拦截**（INTERCEPT）了它们，所以它们的标准库方法体从未运行。触及指针的方法共有 96 个，而此类拦截共有 41 个。

在该问题修复之前，请优先使用上方列出的被拦截写法，并在依赖任何返回列表的方法前先打印检查一次结果。
:::

`xs.drain(start, end)` 会立即移除半开区间范围内的元素。在从两端消费其被移除元素的同时，列表仍可继续使用。提前丢弃该迭代器会对每个剩余元素执行一次释放。两个边界必须满足 `0 <= start <= end <= xs.len()`。空范围使列表保持原样。

**下组方法会立即分配内存。** `List` 并没有实现 `Iterator` —— `chunks`、`windows` 和 `enumerate` 是 `List` 自身的方法，且每个方法都会在返回前构建完整结果，因此在一百万个元素的列表上调用 `xs.chunks(n)` 会直接分配一百万个元素规模的分块，无论你是否会消费它们。惰性形式同样存在，需要通过实现了 `Iterator` 的 `iter()` 来获取：

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   —— 惰性
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  —— 惰性
xs.iter().enumerate()     // 惰性
```

### 查找 {#searching}

```verum
xs.contains(&value) -> Bool                 // T: PartialEq
xs.position(|x| pred(x)) -> Maybe<Int>
xs.rposition(|x| pred(x)) -> Maybe<Int>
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

`swap_remove(i)` 之所以是 O(1)，是因为它会用最后一个元素与待删元素交换。如果元素顺序很重要，请使用 `remove(i)`（O(n)）。

---

## `Map<K, V>` —— 哈希映射 {#map-hash-map}

要求 `K: Hash + Eq` 的哈希映射。[源码实现](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)采用 Robin Hood 探测法；而解释器使用了单独的运行时表示。由此产生的 API 限制参见 [Map 支持情况](#map-support)。

当两个映射包含相同的键，且每个对应的值相等时，它们即判定为相等，与插入顺序无关。`V: PartialEq` 支持比较。`V: Eq` 进一步赋予映射自反相等性。键和值无需实现 `Debug` 即可参与。

本节中的签名与调用形式为参考节选，并非独立可运行程序。完整的查找示例请参阅[集合实践指南](/zh/docs/cookbook/collections#map-values-and-mutable-access)。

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
m.get_mut(&key) -> Maybe<&mut V>       // 要求 K: Clone
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // 键不存在时触发 panic
```

`get` 按值获取键并返回包裹在 `Maybe` 中的 `V`；它不会返回指向映射值槽位的引用。这并不承诺深拷贝：包含引用的值仍可能与其他对象产生别名关联。`get_mut` 借用键，并在键存在时返回指向已存值的可变引用。通过该引用替换 `*value` 将更新原映射。

在插入、移除或清空条目、预留容量、收缩或以其他方式重建哈希表之前，必须保持映射存活并结束所返回的借用。这些操作可能会移除或重新定位槽位。通过 `&mut V` 修改存储值时，不允许对映射结构进行并发修改。这是一项有效性要求，并不表示当前已能检测到所有悬垂引用（stale-reference）使用。

### 修改 {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // 若存在则返还旧值
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter 产出 (K, V)
```

使用 `m.insert_if_absent(key, value)` 时，若键不存在，则返回包含指向新存储值的可变引用的 `Result.Ok`。若键已存在，则保留原有键值，此时 `Result.Err` 会将传入的值返还给调用方。在移除条目或预留容量之前，请结束该可变借用。

### Map 支持情况 {#map-support}

针对性的解释器检查已覆盖存在和缺失的键、通过 `get_mut` 进行标量替换以及在嵌套变体值内部进行修改。随后的 `get` 能够观察到被修改的条目。但这并不代表 `Map` 已获得完整支持。

源码实现的方法与运行时表示尚未共享同一套条目布局：源码使用的是包含键、值、哈希与探测距离的槽位，而解释器则直接存储键值对。

Entry API 以及其他访问源码布局的方法（包括 `get_key_value` 和 `remove_entry`）目前仍不完善。失败情况并不仅限于空映射。`get` 调用成功并不能说明这些方法能够正确读取同一张表。迭代器辅助方法与映射复制也存在单独的限制，详见[集合中的已知缺陷](#open-defects-in-collections)。

在编写“不存在则插入，存在则更新”的代码时，请使用 `get` 或 `get_or` 后接 `insert`；[实践指南](../cookbook/collections.md#the-entry-api)展示了这一模式。
这些解释器测试结果并不意味着原生 AOT 已提供支持、Entry API 已全面可用，也不代表所有借用失效规则均已强制执行。

### Entry API —— 无需两次查找的插入或更新 {#entry-api-insert-or-update-without-double-lookup}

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

// 仅限 Occupied：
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

每次在映射排空迭代器（drain）上调用 `next()`，都会将一个已占用的键和值移动给调用方。提前丢弃该排空迭代器将丢弃剩余条目。清空后的映射会保留其容量以供后续插入使用。

`keys()` 与 `values()` 返回迭代器。调用 `next()` 推进它们；耗尽时返回 `Maybe.None`。`keys_list()` 与 `values_list()` 将自有值收集到列表中，并要求对应元素类型实现 `Clone`。
对于键迭代器或值迭代器，`len()` 统计仍可获取的条目数量。
成功调用一次 `next()` 会使该计数减一。空映射上的迭代器长度为零。
这些操作在非空和空映射上均已获得解释器覆盖。

在该示例中，解释器就地读取两个字段并计算出 76。
在 macOS 上，原生程序会因段错误（segmentation fault）而终止。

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

**迭代顺序未指定（UNSPECIFIED）。** `Map` 采用带墓碑标记（tombstone）的开放寻址实现，且 `resize` 会移动条目，因此迭代顺序取决于哈希值及插入历史——实测依次插入 `zebra, apple, mango, kiwi` 后遍历键会得到 `mango kiwi apple zebra`。`core/collections/map.vr` 中没有任何地方保证特定顺序，下方的 `Hash` 实现也正是为此而刻意设计为与顺序无关。当你需要确定顺序时请对键进行排序，且切勿在测试中将 `Map` 的迭代结果与字面量直接比较。

共享迭代将所有权保留在映射中。即使多个键共享同一哈希值，也可以通过返回的引用检查仿射键与值。`into_iter()` 则将每个键和值的所有权转移给调用方。

`iter_mut()` 独占借用该映射，并产出共享键与可变值。通过返回的值进行写入会更新映射中的条目，且后续的 `get()` 可观察到该变更。`values_mut()` 仅产出可变值。在迭代器及其借用条目使用结束之前，请保持映射存活。`drain()` 移除条目并产出自有二元组。

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Entry API 用法示例 {#entry-api-sketches}

以下参考片段展示了声明的 Entry API，并仍受限于上方的[解释器限制](#map-support)。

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

### 常见陷阱 —— 迭代期间修改映射 {#pitfall-mutating-while-iterating}

当迭代器正在使用时，切勿对映射执行插入、移除、清空或调整容量操作。请先收集变更并在迭代结束后应用，或改用 `retain`。

---

## `Set<T>` —— 哈希集合 {#set-hash-set}

要求 `T: Hash + Eq`。

### 构造 {#construction-2}

| 构造函数 | 结果 |
|---|---|
| `Set.new()` | 空集合 |
| `Set.with_capacity(cap)` | 至少可容纳 `cap` 个元素的空集合 |
| `Set.from(values)` | 包含数组中所有不同值的集合 |

### 大小与访问 {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // 返回存储的值
```

`s.iter()` 借用集合，元素类型为 `&T`。`s.into_iter()` 与 `s.drain()` 均产出自有元素。插入重复元素返回 `false` 并保留已存储的键。克隆元素实现了 `Clone` 的集合会生成一个独立的集合。在 macOS 上，创建并复制 `Set<Text>` 或存储带有自定义析构函数的键的原生程序可能在执行期间终止。

集合排空迭代器会跳过已移除的键。耗尽后继续调用 `next()` 将返回 `Maybe.None`。

`find(predicate)` 在遍历顺序下返回 `Maybe.Some` 包裹的首个匹配键，若谓词不匹配任何键则返回 `Maybe.None`。返回的引用借用集合中存储的键。

### 修改 {#mutation-2}

```verum
s.insert(value) -> Bool        // 若为新元素则返回 true
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // 移除并返回存储的值
s.replace(value) -> Maybe<T>   // 若存在则替换
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` 会插入缺失的键并返回 `Maybe.None`。若存在相等的键，集合会存入传入的新键，并通过 `Maybe.Some` 返回先前的键。
`into_list()` 消费该集合并以未指定的顺序返回其中的键。返回的列表拥有每个存储键的所有权。
这两个操作均接受实现了 `Hash` 和 `Eq` 的仿射键。

### 集合代数 {#set-algebra}

```verum
a.union(&b)                 // Set<T>   —— 新建一个集合，而非迭代器
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**这四个方法全部直接返回一个 `Set<T>`**，均为及早求值（eager）构建——`union` 会克隆 `self` 并插入另一侧的元素。它们不是惰性视图，不需要调用 `.collect()`，且 `Set<T>` 也没有 `.copied()`。因此它们各自要求 `T: Clone`。

`a.extend_from_set(&b)` 会添加键，并在两个集合包含相等的键时保留 `a` 中的原有代表键。`a.remove_from_set(&b)` 移除两者的共有键。`a.symmetric_difference_update(&b)` 移除共有键并添加仅存在于 `b` 中的键。每次更新操作在调用期间都会借用源集合。

原地交集 `a.retain_from_set(&b)` 会移除 `a` 中所有在 `b` 中没有相等键的键。每个保留下来的键在接收集合中保持其原有值。该操作同样接受仿射键。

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
implement<T: Hash + Eq + Clone>     Clone   for Set<T>;
implement<T: Hash + Eq>             Default for Set<T>;
implement<T: Hash + Eq>             Eq      for Set<T>;
implement<T: Hash + Eq>             Hash    for Set<T>;  // 与顺序无关
implement<T: Hash + Eq + Debug>     Debug   for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display for Set<T>;  // {a, b, c}
```

`Eq` 和 `Hash` 实现与顺序无关——包含相同元素但插入顺序不同的两个集合判等时相等，且产生相同的哈希值。内部实现委托给底层的 `Map<T, ()>`，因此集合语义直接继承了映射与顺序无关的不变量。

---

## `Multiset<T>` —— 带重数的哈希袋 {#multiset-hash-bag-with-multiplicities}

要求 `T: Hash + Eq`。它是 `Set<T>` 的泛化：每个元素都携带一个 ≥ 1 的整数**重数（multiplicity）**。插入一个已存在的值 → 重数加一；移除 → 重数减一；当重数归零时驱逐该条目。

底层由 `Map<T, Int>` 支撑，正如 `Set<T>` 由 `Map<T, ()>` 支撑一样——采用相同的 Robin-Hood 哈希，具有相同的均摊 O(1) 单元素操作复杂度。

### 两种不同的大小概念 {#two-distinct-sizes}

多重集有两种自然的“大小”概念，两者均有提供：

| 方法 | 返回值 | 复杂度 |
|---|---|---|
| `distinct_len()` | 唯一元素的数量（= \|support\|） | O(1) |
| `cardinality()` | 重数之和（Σ counts） | O(1) —— 已缓存 |

为强制调用方显式选择，刻意**未提供**已弃用的 `len()`——`Set.len()` 只有一个答案，而 `Multiset.len()` 会产生歧义；让调用方显式挑选可以避免静默的尺寸错误。

### 构造 {#construction-3}

| 构造函数 | 行为 |
|---|---|
| `Multiset.new()` | 创建一个空的多重集。 |
| `Multiset.with_capacity(cap)` | 为不同键预分配桶空间。 |
| `Multiset.try_with_capacity(cap)` | 返回多重集或 `AllocError`。容量溢出时保留请求的大小信息。 |
| `Multiset.from(values)` | 接收键数组并统计每个键的出现次数。 |
| `Multiset.from_counts(pairs)` | 接收键值对数组。正计数值会累加，零或负计数值不产生贡献。 |

两个数组构造函数都会取得键的所有权。键需要满足 `Hash + Eq`。对于未实现 `Clone` 的键，借用查找与移除操作同样适用。

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### 访问 {#access-2}

```verum
m.distinct_len() -> Int        // |support|
m.cardinality()  -> Int        // Σ multiplicities
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // v 的重数（若不存在则为 0）
m.contains(&v) -> Bool         // count(v) > 0
```

### 修改 {#mutation-3}

```verum
m.insert(value)            -> Int      // 返回新的重数
m.insert_n(value, n)       -> Int      // 增加 n；n ≤ 0 时为空操作
m.remove(&value)           -> Int      // 减 1；饱和至 0
m.remove_n(&value, n)      -> Int      // 减 n；饱和至 0
m.remove_all(&value)       -> Int      // 彻底驱逐；返回被驱逐的数量
m.clear()
m.retain(|v, count| pred(v, count))    // 保持 `cardinality` 一致性
```

对应的可失败方法（`try_insert`、`try_insert_n`、`try_reserve`）在扩容失败时返回 `Result<_, AllocError>` 而非触发 panic。

### 代数运算 {#algebraic-operations}

基于 (ℕ, +, max, min) 的标准多重集代数（Knuth TAOCP §4.6.3）：

| 运算 | 逐元素语义 | 记号 |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B（多重集不交和） |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` 遵循多重集定义
（分别为逐元素重数 ≤、≥ 以及支集无交集）。

### 迭代 {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           —— 唯一元素 + 重数
m.distinct_iter()              // Iterator<&T>                  —— 仅唯一元素
m.to_list()       -> List<T>   // 按重数展开（共 cardinality 项）
m.to_count_list() -> List<(T, Int)>   // 不展开的（元素, 计数）列表
```

两个游标均借出存储的键。使用代数运算方法创建另一个自有袋，或者使用 `to_list`、`to_count_list` 展开内容时，要求 `T: Clone`。

如果 `retain` 谓词抛出异常，已被拒绝的条目将保持移除状态。多重集仍会保留存活键的正确总重数。

在 macOS 上，向一个已存在两次的仿射键再添加三次出现，在原生可执行文件中可能会返回错误的重数。解释器则会正确返回 5。

### 统计 {#statistics}

```verum
m.mode() -> Maybe<&T>          // 重数最大的元素（相同时任意打破平局）
```

### 何时选择 Multiset 与 Set {#when-to-choose-multiset-vs-set}

* **Set** —— 仅关注身份/成员关系；“x 是否存在？”。
* **Multiset** —— 频次统计；“x 出现了多少次？”。适用于统计聚合、带计数的去重、MVCC 多重集（bag）语义、单纯形多重集结构以及分形整体子整体（fractal-holon sub-holon）多重集。

### 协议实现 {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone for Multiset<T>;
implement<T: Hash + Eq>         Eq    for Multiset<T>;   // 每个元素的重数相同
implement<T: Hash + Eq + Debug> Debug for Multiset<T>;   // Multiset {a×2, b×3}
```

多重集的相等性是结构性的——支集相同且每个元素的重数相同。包含相同元素与重数但插入顺序不同的两个多重集判等时相等。

---

## `Deque<T>` —— 双端队列 {#deque-double-ended-queue}

环形缓冲区。两端推入/弹出均为 O(1)。

| | |
|---|---|
| `Deque.new()` |  |
| `Deque.with_capacity(cap)` |  |
| `let q = [1, 2, 3]` |  |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 表示队首
q[i]                      // 越界时触发 panic
q.iter() / q.iter_mut() / q.into_iter() / q.drain(range)
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

可作为 FIFO（`push_back` + `pop_front`）或 LIFO（`push_back` + `pop_back`）使用。

从 `Deque<&Int>` 前端移除元素会返回存储的引用。当其所指对象存活更久时，该引用可以比双端队列本身存活更久。返回指向曾放入队列的局部整数的引用将被拒绝。

`Deque.from_iter(cursor)` 会消费游标并按 `next()` 返回的顺序追加每一项。双端队列可以保留游标对外部值持有的引用。指向被消费游标自身存储的引用因无法在游标销毁后存活而会被拒绝。

`q.split_off(at)` 按原顺序将后缀移入新的双端队列。前 `at` 个元素留在 `q` 中。切分支持仿射元素，且当 `at` 为负数或超出 `q.len()` 时触发 panic。

`q.truncate(n)` 从队尾丢弃多余元素，同时保留已分配的容量。负数长度会清空双端队列。

`q.resize(n, &value)` 为每个新增元素调用一次 `value.clone()`。缩容则会从队尾丢弃元素。`q.intersperse(&separator)` 将元素克隆到一个新的双端队列中，并在每对相邻元素之间插入一个分隔符的克隆。克隆可能保留对其源对象的引用，因此被借用的样本必须比结果中的任何此类引用存活更久。

`q.fold(seed, step)` 从队首到队尾访问元素。每次调用 `step` 会按值接收上一个累加器并借用当前元素。空双端队列返回种子值 `seed`。由种子携带、从元素借用或由回调捕获的引用均保留其原始生命周期。

`q.is_sorted()` 按逻辑顺序比较相邻元素。传递给 `is_sorted_by` 的比较函数与传递给 `is_sorted_by_key` 的键提取函数均借用原始元素。这些操作同样适用于仿射元素。

`q.extract_if(predicate)` 从队首到队尾访问每个元素。它将匹配的元素移入列表，并将其余元素保留在双端队列中。两者均保持原始顺序。若谓词抛出异常，所有元素仍留在原位。

`q.dedup()` 在每段连续相等的值中保留第一个元素，并返回移除的数量。`dedup_by` 提供自定义相等测试，而 `dedup_by_key` 比较上一个保留元素与当前元素的键。如果比较函数或键函数抛出异常，双端队列会按原顺序保留所有原始元素。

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
BinaryHeap.from_list(list)   // O(n) 建堆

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

当堆为空或输入值不小于当前最大值时，`push_pop(value)` 直接返回该输入值；否则返回旧的最大值并保留输入值。`replace(value)` 总是保留输入值并以 `Maybe<T>` 返回先前的最大值。在非空堆上，`PeekMut.replace(value)` 消费守卫并直接返回旧的最大值。这三个操作均转移所返回元素的所有权，并接受实现了 `Ord` 的仿射值。

`BinaryHeap.from_list(items)` 消费该列表并在其现有内存分配中原地以线性时间构建堆。`into_sorted_list()` 在同一块分配中按升序返回元素。这些操作以及 `heap.extract_if(predicate)` 会移动元素，包括仿射值。提取操作会为保留的元素恢复堆序。如果谓词触发 panic，堆会保留所有元素。

`BinaryHeap.from_iter(cursor)` 收集条目并以线性时间构建堆。`extend` 与 `try_extend` 将条目插入现有堆中。相等的条目在弹出时保留其重数。

`heap.iter()` 按堆内部存储顺序访问元素。在非空最大堆上首次调用 `next()` 会产出指向其最大元素的引用。该引用借用堆本身，可以比生成它的局部游标存活更久。

`heap.top_k(k)` 按降序克隆最大的元素。`heap.bottom_k(k)` 按升序克隆最小的元素。当 `k <= 0` 时两者均返回空列表，且结果包含重复项。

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

如需“按自定义键的最小堆”，请将值包装在 `Reverse<T>` 中：

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse((3, "three".to_string())));
h.push(Reverse((1, "one".to_string())));
let Reverse((k, v)) = h.pop().unwrap();  // (1, "one")
```

### 协议实现 {#protocol-implementations-2}

| 约束 | 协议 | 类型 | 说明 |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `Eq` | `BinaryHeap<T>` | 按优先级顺序比较元素 |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | 按升序对元素进行哈希 |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |

判等与哈希会对元素位置进行排序，同时保持堆本身完整无损。具有相同元素与重数的堆即使插入顺序不同，也会判等为相等并产生相同的哈希值。

---

## `BTreeMap<K, V>` / `BTreeSet<T>` —— 有序集合 {#btreemap-btreeset-ordered}

B 树按照 `K: Ord` 定义的顺序维护键。每个节点最多容纳 11 个键。当节点填满时，插入操作会将其分裂，并将中位键及其值上移至父节点。

插入和移除会移动键与值。仿射键需要实现 `Ord`，值也可以是仿射类型。插入相等的键会替换已存储的值。`insert` 通过 `Maybe.Some` 返回先前的值并保持条目数量不变。插入新键则返回 `Maybe.None`。`get(&key)` 使用相同的排序规则，在键缺失时返回 `Maybe.None`。

`get_mut(&key)` 为已存在的键返回指向其值的可变引用。通过该借用修改值会就地更新条目。`remove_entry(&key)` 移除键与参数相等的条目，并返回包含所存键与值的二元组。当键缺失时，这两个操作均返回 `Maybe.None`。`pop_first()` 移除最小条目，而 `pop_last()` 移除最大条目。

`iter_mut()` 按键序访问条目。每个二元组均从同一个树节点借用共享键与可变值。对值的更新可以通过后续的 `get` 观察到，即使键仅依据其某个字段进行排序也是如此。

`keys_list()` 克隆键，`values_list()` 克隆值，而 `to_entries()` 克隆每个二元组的两个字段。这三个列表均遵循键的排序顺序。克隆过程可以借用已存储条目的某个字段。在使用该引用期间，树必须保持存活。

`filter` 与 `partition` 按键序对每个条目调用一次谓词。过滤仅克隆通过谓词的条目。`fold` 按相同顺序访问条目。映射后的值可以借用原始条目的某个字段。使用该字段期间请保持树存活。

`into_iter()` 消费这棵树并按键序产出存储的条目。映射产出 `(K, V)`，集合产出 `T`。丢弃该迭代器将释放剩余条目。在所指对象存活期间，存储的引用仍然可用。如需借用条目并保留树以便后续操作，请使用 `iter()`。

`drain()` 清空映射并按键序产出存储的键值对。在排空迭代器仍在使用期间，该映射仍可接受新条目。`into_keys()` 与 `into_values()` 消费映射并按相同顺序返回存储的键或值。`destination.append(&mut source)` 将条目移入目标映射并清空源映射。对于相等的键，目标映射保留其原有的键并采用源映射中的值。

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

此处 `previous` 为 `Maybe.Some(34)`，`current` 为 `Maybe.Some(73)`，且 `prices.len()` 为 `1`。

### 常见操作（BTreeMap 与 BTreeSet 通用） {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` |  |
| `.get(&k) / .get_mut(&k)` |  |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | 按升序排列 |
| `.keys() / .values() / .values_mut()` | 仅限 map |
| `.into_iter()` | 消费树并产出自有条目 |
| `.drain()` | 排空所有条目 |
| `.retain(\|k, v\| pred) / \|v\| pred` |  |
| `.clear()` |  |

### 有序操作 {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // 最小键条目
m.last_key_value()  -> Maybe<(&K, &V)>    // 最大键条目
m.pop_first() -> Maybe<(K, V)>
m.pop_last()  -> Maybe<(K, V)>

m.range(lo..hi)                  // 范围内的迭代器（共享引用）
m.iter_mut()  m.values_mut()     // 可变迭代面向整张映射
m.split_off(&key) -> BTreeMap<K,V>   // 拆分为两半
```

### Entry API {#entry-api}

形态与 `Map` 的 Entry API 相同（`or_insert`、`or_insert_with`、`and_modify`、`or_default`）。

### 示例 —— 窗口指标 {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// …… 填充数据 ……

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
| “只需一个列表” | `List<T>` |

---

## 切片工具（`slice.vr`） {#slice-utilities-slice-vr}

> **状态：regression-only**。
> `&[T]` 是源码级别用于表示“连续 `T` 序列的借用视图”的类型，但在 VBC（Verum 字节码）运行时中，切片接收者携带的是 `List` 类型标识，因此声明在 `implement<T> [T] { ... }` 中但未**同时**存在于 `List<T>` 上的方法会通过 `CallM` 分派，并因 `method 'List.<name>' not found` 触发 panic。目前可用的 API 表面——即具有并行 `List<T>` 实现的方法——已在 `--interp` 下通过一致性测试：
>
> | 方法 | 一致性状态 |
> |---|---|
> | `len`、`is_empty`、`first`、`last`、`get` | 通过（green） |
> | `slice(a,b)`、`slice_from`、`slice_to`、`split_at` | 通过（green） |
> | `min`、`max`、`contains` | 通过（green） |
> | `iter()` → `SliceIter.next()` | 通过（green） |
>
> 仅限切片的方法表面——`eq_slice`、`cmp_slice`、`to_list`、`binary_search`、`partition_point`、`position` / `rposition`、`is_sorted`、`starts_with` / `ends_with`——目前受阻于架构修复：需要赋予 `&[T]` 独立的运行时类型标识（或者让代码生成在接收者静态类型为 `&[T]` 时生成 `Call(Slice.<m>_fid)` 而非 `CallM`）。
> 相关缺陷已固化在 `core-tests/collections/slice/regression_test.vr` §A–§E 中。

`&[T]` 是“连续 `T` 序列的借用视图”的共享类型。所有集合的 `.iter()` 以及在合适场景下的索引操作都会产生切片。

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // 滑动窗口，大小为 n，WindowsIter
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // 子切片迭代器
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: PartialEq
s.starts_with(&prefix) / s.ends_with(&suffix)
s.as_ptr() / s.as_mut_ptr() -> *const/mut T    // 不安全桥接
```

`List<T>.as_slice()` 与 `List<T>.as_mut_slice()` 为你提供 `&[T]` / `&mut [T]`，以便与接受切片的函数互操作。

### 跨分割点交换元素 {#exchanging-elements-across-a-split}

对于可变切片，`split_at_mut(middle)` 返回 `middle` 之前的部分以及从该位置开始的部分。这两部分借用同一个所有者。可以在同一次调用中将来自两部分的各一个元素传递给 `swap`。在零处分割会使第一部分为空；在长度处分割会使第二部分为空。

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

切片还提供 `swap(a, b)` 方法。两个索引均相对于该切片。索引相等时元素保持原位，任一索引超出切片范围都会触发边界断言失败。

### 借用切片的查找与排序 {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` 接收一个借用查询值以及一个从每个元素中提取有序键的函数。切片必须已按该键排好序。命中时返回匹配某一元素的 `Result.Ok(index)`；未命中时返回包含插入位置（包括两端）的 `Result.Err(index)`。

`sort_by` 与 `sort_by_key` 会保留相等元素的原始顺序。它们比较借用的元素并通过交换来移动元素，因此仿射元素和仿射键均可参与。其临时存储空间与切片长度成正比，用于保存整数位置索引。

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

`fill` 借用其提供值并将其克隆到每个元素中。诸如 `fill(42)` 的整数会自动被借用。`copy_from` 与 `copy_from_slice` 要求切片长度相等且元素实现 `Copy`。

`rows.as_slice().chunks(2)` 从 `rows` 借用数据。对于 `[11, 13, 17]`，连续调用 `next()` 将依次产出 `[11, 13]`、`[17]`，最后是 `Maybe.None`。在 `rows` 依然存活期间，你在获取第二个分块后仍然可以读取第一个分块。解释器同样可以返回首个精确分块、滑动窗口或由谓词界定的片段。
在 macOS 上，原生编译也可能会拒绝 `binary_search_by_key` 的切片方法目标或 `sort_by` 中的比较器调用。


---

## 实现概览 {#implementation-summary}

| 集合 | 默认实现 | 说明 |
|---|---|---|
| `List<T>` | 可增长连续缓冲区，扩容因子 = 2 | 可通过 `@repr(contiguous, growth = N)` 覆盖 |
| `Map<K,V>` | 源码采用 Robin Hood 探测法；解释器采用独立存储 | 参见 [Map 支持情况](#map-support)；尚未确立统一的条目表示。 |
| `Set<T>` | Swiss-set | 与 `Map` 相同 |
| `BTreeMap<K,V>` | 最小度数（minimum degree）为 6 的 B 树 | 每个节点最多 11 个键 |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | 按 `T: Ord` 排序 |
| `BinaryHeap<T>` | 基于数组的二叉堆 | 四叉堆（4-ary）待评估 |
| `Deque<T>` | 环形缓冲区 | 旋转操作仅需更新指针 |

---

## 另请参阅 {#see-also}

- **[base](/zh/docs/stdlib/base)** —— `Iterator` 协议与适配器。
- **[text](/zh/docs/stdlib/text)** —— `Text`（语义上的“Unicode 标量值集合”）。
- **[sync](/zh/docs/stdlib/sync)** —— 带锁包装器（`Mutex<List<T>>` 等）。
- **[语言参考 → 模式](/zh/docs/language/patterns)** —— 针对这些类型的切片、记录与剩余模式（rest pattern）。

---

## 缓存 {#caches}

### `LruCache<K, V>` {#lrucache}

插入相等的键会替换其值并返回先前的值。
`get` 会将匹配的条目移动到最近使用的位置。
`peek` 保持其位置不变。两者均返回自有副本并要求 `V: Clone`。键要求实现 `Hash + Eq`。`remove` 将存储的值转移给调用方，包括仿射值。

```verum
mount core.collections.lru.LruCache;

fn main() -> Int {
    let mut cache: LruCache<Int, Int> = LruCache.new(2);
    cache.insert(10, 100);
    cache.insert(20, 200);
    let value = cache.get(&10).unwrap_or(-1);
    cache.insert(30, 300);
    if value == 100 && !cache.contains(&20) && cache.stats().evicted() == 1_u64 {
        0
    } else { 1 }
}
```

`stats()` 提供只读的 `size()`、`hits()`、`misses()` 与 `evicted()` 计数器。两种缓存都会将小于 1 的容量钳制为 1，并在调用 `clear()` 后保留其计数器。

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` 设置容量和默认生存时间（TTL）。`insert_with_ttl` 设置单个条目的生存时间。
`get` 检查单调截止时间，并在条目仍有效时返回指向存储值的引用。在保留显式标注类型的 `Maybe<&V>` 之前请先绑定查询键，并在修改缓存前结束该引用的使用。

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

`purge_expired()` 返回被移除的条目数。因查找或清理而移除过期条目时，会递增 `expired()` 计数。因容量满而发生的驱逐则会递增 `evicted()`。其余统计信息使用与 `LruCache` 相同的访问器。

在 macOS 原生构建中，两种缓存均能完成首次 `insert(5, 19)`，且 LRU 报告大小为 1；但随后的 `get(&5)` 在任一缓存中都可能给出错误结果。解释器在两种缓存中均能正确取回 19。

---

## 概率草图 {#probabilistic-sketches}

布隆过滤器（Bloom）/ HLL / Count-Min 三剑客 —— 以有界内存回答“X 是否存在？”、“有多少不同元素？”、“出现频率多高？”。采用带密钥的 HMAC-SHA256 哈希，且每个过滤器使用源于 CSPRNG 的独立密钥；对抗性输入无法使其偏差超过理论误差界限。

:::caution{title="三者均无法在 Tier 0 上构造"}
经检查，`BloomFilter.new(...)`、`HyperLogLog.new(12)` 与 `CountMinSketch.with_target(...)` 均在构造函数处中止：

```text
Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

原因正是上一段提到的 CSPRNG 密钥：三者都通过 `random.secure.fill_secure` 初始化自身种子，而该调用无法在标准库内部解析。从你自己的程序中直接调用同一函数是可以工作的——`fill_secure(&mut buf)` 会填充一个四字节的 `List<Byte>`，4 个字节全为非零值——因此随机数本身没有问题，问题出在模块链接上。传入任何参数都无法绕过这几个构造函数的问题。

下文描述的是设计目标接口，一致性表格中引用的错误变体覆盖也是真实的；但实际运行时路径尚不可用。
:::

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // 预期元素数量
    1000,      // 目标误报率 × 1,000,000 (0.1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // 原子检查并设置
bf.clear();                                 // 生成新的 HMAC 密钥
```

采用 Kirsch-Mitzenmacher 双重哈希：一次 HMAC 调用 → 拆分为两个 64 位半区 → 通过 `h1 + i × h2 mod m` 生成 k 个探测偏移量。典型操作耗时：端到端约 150 ns。

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB，误差约 0.81%
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// 跨进程可合并草图共享同一个 32 字节密钥。
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

采用 Flajolet 等人（2007）的算法，并结合小范围线性计数（linear-counting）修正。精度 `p ∈ [4, 16]` 控制内存与精度之间的权衡：p=14 是 Redis `PFCOUNT` 的默认值。

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// 在 99.9% 置信度 (1 - δ) 下误差 ≤ 0.1% (ε) —— 约 76 KiB。

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // 可能高估但绝不会低估
```

采用 Cormode 与 Muthukrishnan（2005）的算法。宽度 w = ⌈e / ε⌉，深度 d = ⌈ln(1/δ)⌉。使用饱和 `u32` 单元格——即使热点项的观测次数超过 40 亿次也不会发生回绕。

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` 将容量钳制为至少 1。`offer(item)` 会保留前 `capacity()` 个元素。蓄水池填满后，它会从操作系统的随机源抽取一个无偏序号。当该序号小于容量时，新元素将替换该槽位中的元素。返回值表示本次 `offer` 是否保留了该元素。在观测了 `n` 个元素之后，每个元素的保留概率均为 `min(1, capacity / n)`。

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

`len()` 统计当前保留的样本数量，`seen()` 统计已受理的 `offer` 调用次数（包括丢弃输入元素的调用）。该计数器支持完整的 `UInt64` 范围。在达到 `UInt64.MAX` 次观测后再次提供元素将在样本发生变化前触发 panic。

`reset()` 会释放保留的元素、保留容量并将计数重置为零。`take()` 消费蓄水池并将其样本（包括仿射记录）转移到一个自有的 `List<T>` 中。样本元素无需实现 `Clone`。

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

兼容 Ketama 的虚拟节点位置推导——虚拟节点位置取自 `sha256(node_name + "-" + decimal(vnode_idx))[..8]` 的小端序 u64。在线路协议上兼容 memcached Ketama、Redis `ring_hash` 以及 Envoy `ring_hash` 负载均衡器。

添加或移除一个节点仅会迁移约 `key_count / node_count` 个条目（一致性哈希性质）。`nodes_for_key(key, N)` 按优先级顺序返回 N 个不同的节点——主节点在最前，随后是副本节点。

---

## `UnionFindInt` 与 `UnionFind<T>` —— 并查集 {#unionfindint-and-unionfind-disjoint-set-union}

使用不相交集森林（disjoint-set forest）随着边的到达来跟踪连通分量。一次成功的合并会将两个连通分量合并为一个；重复合并同一分量则返回 `false`。查询可以确定成员连通性、分量大小或每个成员共享的代表元。

### 稠密整数键 {#dense-integer-keys}

`UnionFindInt.new(n)` 为 `0..n` 中的每个整数创建一个独立分量。共享借用可以通过 `representative` 查看森林结构。使用独占借用时，`find` 还会执行路径压缩，从而降低后续查询的开销。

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

`UnionFind<T>` 接受实现了 `Hash` 与 `Eq` 的键。它对每个不同的键仅存储一次，并使用相等性比较来解决哈希冲突。内部由一个稠密整数森林跟踪各连通分量。只有返回自有键的 `find` 方法才要求 `T: Clone`。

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

`make` 注册一个键，`union` 会注册两个端点。查询操作会将未注册的键视作其自身的单元素集合，并保持已注册键数量不变。合并之后代表元可能会发生变化；请使用 `same_set` 测试连通关系。

### 操作开销 {#operation-costs}

| 操作 | 稠密森林 |
| --- | --- |
| 通过共享借用调用 `representative` | 按秩合并下最坏 `O(log n)` |
| `find`、`union`、`same_set`、`component_size` | 配合路径压缩均摊 `O(α(n))` |
| `len`、`component_count` | `O(1)` |
| `UnionFindInt` 上的 `clear` | `O(n)` |

泛型操作还会对每次查询的键计算哈希，并比较共享同一哈希值的键。当所有键具有相同哈希值时，一次查找可能会检查全部已注册的键。

---

## 集合中的已知缺陷 {#open-defects-in-collections}

已记录的非空映射控制测试揭示了三类失败模式。
这些结果适用于已测试的解释器接口；它们并不能确立完整的原生执行覆盖率。

| 缺陷 | 表现位置 | 实证 |
|---|---|---|
| 源码布局访问可能失败：`entry`、`get_key_value`、`get_or_default`、`remove_entry`、`into_keys`、`into_values`、`invert` | 包括非空映射；具体方法与执行路径有关 | 字段访问失败；参见 [Map 支持情况](#map-support) |
| `clone` 与 `partition` 可能触发陷阱（trap） | 复制与划分映射时 | `Map.clone` 与 `Map.partition` 处的空指针解引用 |
| `extend` 在其接收者上完全找不到 `next` | 将一个映射合并到另一个映射时 | 映射被当成了迭代器传递 |

`entry` 在非空映射控制测试上同样失败。映射为空并不能作为该失败原因的充分解释。

基础的查找与更新操作已具备解释器覆盖率。但这并不代表所有 Entry 操作、迭代器辅助方法、容量变更或原生执行路径均已正确；请查阅 [Map 支持情况](#map-support)。

键和值迭代器（包括 `keys_list()` 与 `values_list()`）已具备解释器执行覆盖。映射复制仍是一项独立限制：`core.base.data` 中的 `Data.merge` 会调用 `Map.clone`，从而可能遇到其失败路径。

### 变通方案 {#workarounds}

`to_entries()` 可以正常工作，因此产出键值对的查找可以通过对其结果进行过滤来实现。
对于 `entry` 风格的代码，在适合分开执行查找与更新的场景下，可采用先 `get` 再 `insert` 的方式。

### 专项运行对照 {#focused-working-controls}

以下行为均具有单独的执行对照验证：

* **未命中时的 `Map.get`** 产出 `Maybe.None`。
* **`Map.get_mut`** 在未命中时产出 `Maybe.None`，在命中时产出可变引用。标量替换与嵌套变体修改在解释器下可通过后续查找观察到。
* **`Map.contains_key`** 对存在的键返回 `true`，对不存在的键返回 `false`。
* **`Text` 判等** 在字节完全相同的字面量上为 `true`，在不同字面量上为 `false`。
* **`Text.from_utf8_unchecked`** 构建出的 `Text` 其 `as_bytes().len()` 与 `len()` 一致——输入两个字节，输出两个字节。
* **`Reservoir.offer`** 使用由 `random_u64` 提供的操作系统熵源。

请结合可运行的对照测试以及各模块的审计链接来评估相关 API 与执行后端。

## 集合架构 {#collection-architecture}

并非所有集合都处于相同的就绪程度。下表列出了目前在解释器下可用的模块，以及在不可用时应选用的替代方案。

| 模块 | 状态 | 尚不可用的功能 |
|---|---|---|
| `lru` | stable | —— |
| `deque` | stable | —— |
| `reservoir` | usable | [蓄水池采样](#reservoir)说明了替换、所有权转移与计数溢出行为。 |
| `toposort` | partial | [图集合](#graph-collections)说明了排序与 macOS 原生覆盖情况。 |
| `heap` | usable | `Heap.into_inner` 无法在泛型接收者上分派 |
| `set` | usable | `into_list` 与 `extract_if` |
| `map` | partial | [Map 支持情况](#map-support)说明了查找、修改、Entry 与迭代器的限制。 |
| `list` | usable | `List.of`、`from_elem`、`fill` 以及洗牌辅助函数 |
| `slice` | usable | `position` 会分派到错误的方法 |
| `multiset` | limited | `iter()` 无法通过包装器正确分派 |
| `trie` | partial | 解释器支持精确查找与前缀操作。macOS 原生执行对定长数组键与最长前缀查找存在限制。[字节前缀树](#byte-trie) |
| `btree` | partial | 解释器支持跨越节点分裂与合并的插入、可变查找、移除存储条目及两端弹出。在 macOS 原生执行中，当程序通过多次节点分裂不断扩容映射时可能会触发错误。 |
| `bloom` / `hyperloglog` / `count_min` | limited | 它们共享的哈希辅助函数无法跨模块边界解析 |
| `alias_sampler` | limited | 构造受限于同一跨模块解析缺陷 |

这三种概率数据结构与 `alias_sampler` 共享**同一个**根本原因，而非四个独立问题：跨模块边界的调用是按提供方模块内的数字 ID 解析的，因此当标准库函数体被传递性地到达——即调用方程序从未直接挂载其所属模块时——调用可能会落到一个无关的函数上。这只需要一次修复，解决后这四个模块将同时打通。
