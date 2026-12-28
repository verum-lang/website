---
title: 集合
description: List、Map、Set、Deque、BinaryHeap、BTreeMap——各类操作的惯用法与实用配方。
locale: "zh"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/zh/docs/cookbook/collections"
---

# 集合 {#collections}

Verum 的标准集合类型——`List`、`Map`、`Set`、`Deque`、`BinaryHeap`、`BTreeMap`、`BTreeSet`——共享一套一致且语义诚实（semantic-honest）的命名体系。集合实现了 `IntoIterator`、`Clone`、`Debug`、`Eq` 和 `Default`，并提供 `.iter()` / `.iter_mut()` 迭代器。

有关各类型的规范化 API 接口，请参阅 [`stdlib/collections`](/zh/docs/stdlib/collections)。

## 构造集合 {#constructing}

```verum
// 空集合
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// 字面量与显式构造器
let xs = [1, 2, 3, 4, 5];                    // 列表字面量
let ys = [0; 10];                             // 10 个 0 的拷贝
let zs = List.from([1, 2, 3]);               // 从数组显式构造

// 从迭代器构造
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// 指定初始容量的构造函数
let big: List<Int> = List.with_capacity(1024);

// 从区间构造
let r: List<Int> = (0..100).collect();
```

`Map`、`Set` 等类型也是如此：

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## 访问元素 {#access}

下方的调用形式为 API 参考摘录，并非独立可运行的完整程序。

```verum
xs[0]                                // 越界时触发 panic
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // 键缺失时触发 panic
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

当索引或键可能不存在时，优先使用 `.get` 而非 `[]`——`.get` 返回 `Maybe`，可以优雅地配合 `?` 进行短路返回。

### Map 值与可变访问 {#map-values-and-mutable-access}

`get` 按值接收键。它返回的 `Maybe<V>` 并不是对映射存储区的借用，不过 `V` 内部包含的引用仍然可能与其他对象构成别名。`get_mut` 接收借用的键，并返回指向现有值槽位的可变引用。请将该借用的作用域限制在 Map 的生命周期之内，并在执行插入、删除、清空、容量变更或其他重建哈希表的操作之前结束该借用。借用语法本身并不能保证所有失效的引用都会被检测到。

下方完整示例对比了 `get` 返回的标量值与通过 `get_mut` 进行的原地写入。该示例可在解释器下运行；原生 AOT 及其他 Map 操作有各自独立的支持边界，详见[支持限制](/zh/docs/stdlib/collections#map-support)。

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

## 修改集合 {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1)；会打乱顺序

map.insert(key, value) -> Maybe<V>  // 返回旧值
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // 若为新插入则返回 true
set.remove(value) -> Bool           // 若原本存在则返回 true
```

## Entry API {#the-entry-api}

**entry API** 是标准库为“不存在则插入，存在则更新”模式声明的接口形式：

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

只需一次查找，取代了 `.contains_key + .get + .insert` 的繁琐步骤。

:::warning

**已知限制：** 解释器中的 entry API 尚不完善。无论是在非空映射还是空映射上，它都可能失败。解释器内部维护了一套独立的 `Map` 条目表示，导致诸如 `entry`、`get_key_value` 和 `remove_entry` 等源码方法无法可靠读取。本节中的 entry 代码片段描述的是已声明的 API，目前尚非受支持的可运行配方。有关当前后端边界，请参阅 [Map 支持情况](/zh/docs/stdlib/collections#map-support)。

基本的查找与更新操作由解释器的运行时路径处理；基础查找能成功并不代表 entry API 已经可用。

请改用显式查找后接插入的方式：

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

这样做虽然会多一次查找，但可以避开尚不完善的 entry API。

:::

```verum
// Or-insert、or-insert-with、or-default：
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify：
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// 对 entry 进行模式匹配：
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## 迭代 {#iteration}

所有集合都支持迭代：

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - 拥有所有权的 T（消费 xs）

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // 拥有所有权的 (K, V)（消费 map）
```

对于 Map，`iter_mut` 和 `values_mut` 产出借用值，而 `drain` 会移除条目并产出拥有所有权的 `(K, V)` 键值对。在修改哈希表结构之前，请先结束迭代器并释放所有未归还的借用。有关迭代器限制，请参阅 [Map 支持情况](/zh/docs/stdlib/collections#map-support)。

### 组合子栈 {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// 分组是 `List` 上的方法，而非迭代器适配器：不存在 `into_group_map`。
// `group_by` 直接返回 `Map<K, List<T>>`，因此统计数量只需对各组调用 `len()`。
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## 计数 {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

该写法使用了 entry API，因此带有与上方 [Entry API](#the-entry-api) 相同的解释器限制；请在 `fold` 内部改用 `get_or` + `insert`。

或者使用推导式（comprehension）：

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

（请参阅 [language/comprehensions](/zh/docs/language/comprehensions)。）

## 分组 {#grouping}

```verum
// `List.group_by(&self, key_fn)` — 定义在列表本身上，直接返回映射。
// 不存在 `into_group_map_by`。
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

除了该方法之外，`core.collections` 还提供了两个同名的自由函数 `group_by`，但它们的返回类型不同：位于 `map.vr` 中的版本接收一个迭代器并返回 `Map<K, List<T>>`，而位于 `list.vr` 中的版本接收一个 `&List` 并返回 `List<(K, List<T>)>`——也就是关联列表而非映射。请根据所需的返回类型进行选择。

或者手动编写：

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

带有与上方 [Entry API](#the-entry-api) 相同的限制。请先用 `get_or` 读取分组列表，执行 `push`，然后再通过 `insert` 写回。

## 排序 {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // 稳定排序，原地修改
xs.sort_unstable();                   // 速度更快，不稳定
xs.sort_by(|a, b| a.cmp(b));          // 自定义比较器
xs.sort_by_key(|x| key(x));           // T → K

// 生成一个新的已排序列表：
let ys = xs.sorted();                 // 克隆 + 排序

// BTreeMap/BTreeSet 本身即是有序的——按键的顺序迭代。
for (k, v) in &btree_map { ... }
```

### Top-K {#top-k}

要找出最大的 K 个元素，`BinaryHeap` 的复杂度是 O(n log k)，而不是 O(n log n)：

```verum
// `BinaryHeap` 已经内置了 `top_k` 和 `bottom_k`；这里展示的正是它们的实现形态，
// 保留这段代码是为了演示 `Reverse` 包装器。实际代码中请直接使用 `heap.top_k(k)`。
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` 能将最大堆转换为最小堆。`BinaryHeap`（默认为最大堆）配合 `Reverse` 是实现 Top-K 的惯用手法。

## 去重 {#deduplication}

```verum
// 保留首次出现的顺序：
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// 无序唯一元素（哈希 Set 不保留顺序）：
let unique: Set<Int> = xs.iter().cloned().collect();

// 按排序后顺序：
xs.sort();
xs.dedup();                           // 移除连续的重复项

// 按键去重：
xs.dedup_by_key(|x| x.id);
```

## 滑动窗口与分块 {#sliding-windows-and-chunks}

在 `List<T>` 上，`windows` 和 `chunks` 及早返回一个 `List<List<T>>`（要求 `T: Clone`）。在切片（`&[T]`）上，它们返回惰性的 `Windows<T>` 和 `Chunks<T>` 迭代器，逐项产出 `&[T]`：

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## 集合运算 {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// 以下四个方法均直接返回一个完整的新 `Set<T>`——及早构建，而非惰性视图。
// 这里没有迭代器可供调用 `.cloned().collect()`。
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — 双端队列 {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // 向左旋转
d.rotate_right(3);
```

## BTreeMap — 有序映射 {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// 通过有序迭代进行有界切片（BTreeMap.range 期望 RangeBounds<K>，
// 而内置 Range 类型尚未实现该协议）：
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 和 2
}
```

当你需要**有序迭代**或按键排序的遍历（`first_key_value`、`last_key_value`、`keys`、`values`）时，请使用 `BTreeMap`。对于单纯的按键查找，`Map`（哈希表）速度更快，但不保证顺序。

## 容量与重分配 {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // 确保还能再容纳 500 个元素
xs.shrink_to_fit();                   // 收缩多余容量
xs.shrink_to(100);                    // 收缩至至少保留 100 的容量

let cap = xs.capacity();
let n = xs.len();
```

在已知最终大小的场景下提前预分配，可以避免重复哈希或扩容带来的开销。

## 内存布局说明 {#memory-layout-notes}

依据[语义诚实原则](/zh/docs/foundations/semantic-honesty)：

- `List<T>` 的底层可能是连续缓冲区、环形缓冲区或 Rope——由基于剖面的优化（PGO）决定。切勿依赖某种特定布局。
- `Map<K, V>` 的底层可能是 Swiss-table、B 树或完美哈希。
- `Set<T>` 在底层即 `Map<T, ()>`。
- `Deque<T>` 和 `BinaryHeap<T>` 则以其名称承诺了具体的实现结构。

`with [...]` 子句用于**能力衰减（capability attenuation）**——它收窄某个值允许被用于哪些操作（`Read`、`Write`、`Network`、`FileSystem` 或自定义能力），而不会改变其内存布局：

```verum
type ReadOnlyLog is List<Text> with [Read];
```

语义类型上没有任何用于指定**特定**内存布局的开关。若要进行面向字节的 FFI，请使用[紧致字节缓冲区构造](../language/types.md#byte-buffers-and-ffi)：诸如 `[Byte; 64]` 这样的类型本身并不足以保证任意返回值的存储布局。`@repr(C)` 可以固定记录类型在 FFI 中的字段顺序。受支持的[数组转列表返回转换](../language/types.md#returning-an-array-as-a-list)会重新分配列表存储并拷贝元素；其结果并不保证表现为连续的原始字节。

## 常见陷阱 {#pitfalls}

### `xs.remove(i)` 是 O(n) 操作 {#xs-remove-i-is-o-n}

它会移动后续所有元素。如果不需要保持顺序，O(1) 的删除请使用 `.swap_remove(i)`。

### `map[key]` 在键缺失时会 panic {#map-key-panics-on-missing}

在生产代码中，请使用 `.get(key)` 配合 `match`/`?`，而不要直接写 `map[key]`。

### 迭代器失效 {#iterator-invalidation}

修改 `List`/`Map` 会使指向其中的借用失效：

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // 编译错误：&xs 仍处于活跃借用状态
```

请将借用移出当前作用域，或重构代码结构。

### 不要为了读取而 `clone()` 整个集合 {#don-t-clone-a-collection-to-read}

```verum
// 错误 — 会克隆整个集合：
for x in xs.clone() { ... }

// 正确：
for x in &xs { ... }
```

## 另见 {#see-also}

- **[`stdlib/collections`](/zh/docs/stdlib/collections)** — 规范化 API 参考。
- **[`stdlib/base`](/zh/docs/stdlib/base)** — `Iterator` 与适配器。
- **[language/types](/zh/docs/language/types)** — 类型文法中的集合类型。
- **[推导式](/zh/docs/language/comprehensions)** — 列表/映射/集合推导式。
- **[泛型](/zh/docs/language/generics)** — 对集合元素类型进行参数化。
