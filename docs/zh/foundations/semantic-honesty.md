---
sidebar_position: 2
title: 语义诚实
description: 类型名表达值的语义，而非其存储布局。
locale: "zh"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/zh/docs/foundations/semantic-honesty"
---

# 语义诚实 {#semantic-honesty}

> 类型名承诺的是**值代表什么意义**，而非**它如何存储**。

将这一条规则贯彻到底，正是 Verum 代码呈现如今面貌的原因——也是语言[工程原则](/zh/docs/foundations/principles)中的第二条。本页阐明它的含义、代价与禁忌。

## 快速开始 {#quick-start}

通过一段可直接运行的代码片段，直观体验 Verum 的语义化词表（`Text`、`List`、`Map`、`Maybe`）：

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

## 操作性命名的问题 {#the-problem-with-operational-names}

在大多数系统编程语言中，默认集合叫做 `Vec<T>`（Rust）、`vector<T>`（C++）或 `ArrayList<T>`（Java）。这些名字描述的是内存布局：一块连续存储的可增长数组。

但 API 调用方很少关心布局。他们关心的是：

- 元素有序；
- 尾部追加均摊 O(1)；
- 下标索引为 O(1)。

他们并不关心底层存储是否连续、是否按几何倍数扩容、是否在堆上分配。这些属于实现选择。

当名称*等同于实现*时，会累积三种代价：

1. **重构变成改名。** 当你需要同时支持头部追加、把 `Vec` 换成 `VecDeque` 时，所有调用点都要跟着改名——哪怕其中绝大多数只关心集合有序。
2. **公开 API 泄露细节。** `fn process(xs: &Vec<Int>)` 这样的签名阻止调用方传入其他底层表示，即便函数体从未依赖缓冲区形状或容量。
3. **文档语义漂移。** 类型名沦为微优化暗示而非行为契约。读者无从判断作者选择 `HashMap` 是为了均摊 O(1)，还是因为语言里只熟悉这一种映射类型。

当名称*等同于语义*时，实现就能演进——也确实在演进。

## Verum 的命名体系 {#how-verum-names-things}

| 概念                 | 类型                    | 避免使用的操作性名称      |
|----------------------|-------------------------|---------------------------|
| 有序集合             | `List<T>`               | `Vec`, `ArrayList`        |
| 键值映射             | `Map<K, V>`             | `HashMap`, `Dict`         |
| 无序集合             | `Set<T>`                | `HashSet`                 |
| 有序映射             | `BTreeMap<K, V>`        | `TreeMap`                 |
| 双端队列             | `Deque<T>`              | `VecDeque`                |
| 优先队列             | `BinaryHeap<T>`         | `PriorityQueue`           |
| UTF-8 文本           | `Text`                  | `String`, `str`           |
| 独占堆分配           | `Heap<T>`               | `Box`                     |
| 原子引用计数共享分配 | `Shared<T>`             | `Arc`, `Rc`, `shared_ptr` |
| 可选值               | `Maybe<T>`              | `Option`, `Optional`      |
| 可失败结果           | `Result<T, E>`          | —                         |
| 内部可变单元格       | `Cell<T>`, `RefCell<T>` | —                         |
| 托管作用域引用       | `&T`                    | `*const T`, `*mut T`      |
| 原始字节缓冲区元素   | `Byte`, `Bytes`         | `u8`, `Vec<u8>`           |

### 棘手的边界案例 {#the-tough-cases}

上表中仍有少数名称带有实现色彩：

- `BTreeMap<K, V>`——“B 树”是具体的数据结构。
- `BinaryHeap<T>`——“二叉堆”是具体的数据结构。
- `Shared<T>`——统一的原子引用计数句柄（`core.base.memory`）；“Shared”直接表达跨线程共享所有权，无需引入 `Arc` / `Rc` 两套分裂词汇，非所有权引用则称为 `Weak<T>`。
- `Cell<T>` 与 `RefCell<T>`——`core.base.cell` 保留了值替换式内部可变性（`Cell<T>`）与运行时动态借用检查（`RefCell<T>`）之间的清晰区分，并配套提供 `OnceCell<T>` 与 `LazyCell<T>`。

原则并非僵硬的“绝不提及数据结构”，而是：*绝不让类型名绑定到合理情况下可能变更的实现细节。* 对于 `Map<K, V>`，内部哈希策略可以在不更改公开签名的前提下演进，名称保持不变；而对于 `BTreeMap<K, V>`，“B 树”本身正是契约核心——选用它就是为了有序遍历、对数时间区间查询与缓存局部性。若仅称之为 `OrderedMap`，反而掩盖了驱动选型的算法保证。

### `Heap` 与 `Box` {#heap-vs-box}

`Heap<T>` 是堆上的独占分配。它的名字直白诚实：*值存放在堆上*。它既不标榜自己是智能指针，也不宣称以某种神秘方式介入借用检查器，只是让值存活于堆上的载体。

`Box<T>` 具有相同语义，但在采用该名称的语言里，它强调的是封装外壳（*盒子*）而非存放位置。Verum 选择 `Heap<T>`，因为语言其余部分围绕生命周期——值*住在哪里*——展开，而 `Box` 谈论的是布局。

## 日常开发中的直接收益 {#consequences-you-feel-every-day}

### 测试更清晰 {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

这个签名不对底层内存布局做任何预设。模拟对象、属性测试生成器与测试夹具都围绕语义契约自由组合，而无需迎合特定分配器或缓冲区策略。

### 文档更简洁 {#documentation-is-shorter}

API 文档读起来像自然散文。“返回用户列表”既准确又凝练。`List<T>` 的文档不必以“一个拥有所有权、可增长、连续且分配在堆上的 `T` 元素缓冲区”开头——因为 Verum 中的 `List<T>` 本身就是一个 `T` 的列表。

### 重构局限于局部 {#refactoring-is-local}

当你需要 O(1) 头部追加而把内部的 `List` 换成 `Deque` 时，改动仅限于定义本身及依赖队列语义的代码；仅做迭代的代码无需变动。

### 验证更容易 {#verification-is-easier}

精化谓词表达的是逻辑性质——`self.is_sorted()`、`self.len() > 0`——而非缓冲区几何。验证引擎推理 `List<T>` 远比推理 `Vec<T, A: Allocator>` 直接：`Allocator` 参数不携带任何逻辑信息，仅仅是语言将底层实现暴露进每个集合签名所遗留的负担。

### 跨目标的表示自由 {#representation-freedom-across-targets}

由于用户代码通过语义契约而非固定存储机制来引用 `List<T>` 与 `Map<K, V>`，标准库实现和目标配置文件可以在不破坏调用签名的前提下调整内部表示与分配器后端。这种自由的存在，正是*因为用户没有写下多余的布局承诺*。

## 逃生通道 {#the-escape-hatches}

当你确实关心内存布局——例如 FFI 边界、缓存局部性微优化或精确对齐——Verum 提供显式的逃生通道。

### 请求更窄的能力契约 {#request-a-narrower-capability-contract}

```verum
// 将资源或上下文类型衰减为恰好所需的能力集合:
type ReadOnlyDb is Database with [Read];
```

能力衰减在收敛 API 允许执行的操作的同时保留能力子类型关系：持有更宽权限集合（如 `Database with [Read, Write]`）的调用方可直接传入需要 `Database with [Read]` 的位置。

### 下沉到定长数组或 `@repr(C)` 布局 {#drop-to-fixed-arrays-or-repr-c-layouts}

当需要定长紧凑连续布局或跨越 C ABI 边界时，应显式声明布局决策：

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

`@repr(C)` 属性与裸指针 `*mut Byte` 让布局承诺一目了然；该类型并不冒充语义化的 `List<Byte>`。当连续内存本身就是契约的一部分时，定长栈数组 `[T; N]` 与切片 `&[T]` 也同样直接表达内存布局。

### 借助分级引用获取极致性能 {#use-a-tiered-reference-for-performance}

[三级引用模型](/zh/docs/language/references)是最常用的零开销通道：当逃逸分析证明无需 CBGR 检查时将 `&List<T>` 升级为 `&checked List<T>`；当你自行承担安全证明时则使用 `&unsafe List<T>`。

## 语义诚实*不是*什么 {#what-semantic-honesty-is-not}

- 它不是“任何地方都不能提实现”。当 B 树本身就是重点时，我们就叫它 B 树。
- 它不是“到处使用抽象协议”。仅对抽象集合协议泛化的函数往往同时牺牲编译速度与可读性。语义诚实的具体类型是默认选择，泛型协议用于确有需要的抽象泛化。
- 它不是“禁止用户代码使用操作性名称”。如果你的程序确实需要 `SwissTable`，尽可以命名为 `SwissTable`。该规则约束的是*标准库的公开接口面*。

## 我们付出的代价 {#what-we-pay-for}

语义诚实并非零成本，具体体现在：

- **标准库中显式的协议装配。** `List<T>` 实现了 `Index<Int>`、`IndexMut<Int>`、`Length`、`IntoIterator`、`FromIterator<T>` 与 `Extend<T>`，使泛型函数可以精准依赖所需行为性质，而不与具体存储策略耦合。
- **语义类型与 FFI 布局类型的清晰区隔。** 跨越 C ABI 边界必须使用显式的 `@repr(C)` 记录、紧凑 `[Byte; N]` 数组或裸指针，而不能默认所有标准集合都具备 C 兼容布局。
- **迁移认知成本。** 熟悉 `Vec` / `HashMap` / `Option` 的开发者需要一两分钟完成名称映射；之后阅读 Verum 程序往往比原语言更加顺畅。

这一权衡是有意为之的：以标准库层面极小的纪律成本，换取整个语言生命周期内用户代码改动量的大幅下降。

## 该原则的落点 {#where-the-rule-shows-up}

- **集合** — [`stdlib/collections`](/zh/docs/stdlib/collections)（`List`、`Map`、`Set`、`Deque`、`BTreeMap`、`BinaryHeap`）。
- **内存** — [`stdlib/mem`](/zh/docs/stdlib/mem)（CBGR 引用与分配器）以及 [`stdlib/base`](/zh/docs/stdlib/base)（`Heap`、`Shared`、`Weak`）。
- **文本** — [`stdlib/text`](/zh/docs/stdlib/text)（`Text`，而非 `String`）。
- **错误与可选值** — [`stdlib/base`](/zh/docs/stdlib/base)（`Maybe`、`Result`，无 `Option`）。
- **内存分配** — [`cookbook/arenas`](/zh/docs/cookbook/arenas)。

## 延伸阅读 {#see-also}

- **[工程原则](/zh/docs/foundations/principles)** — 原则 2。
- **[语言对比](/zh/docs/foundations/comparisons)** — 与 Rust、Swift、Haskell 的对照。
- **[语言概览](/zh/docs/language/overview)** — 语义诚实在类型体系中的位置。
- **[`stdlib/collections`](/zh/docs/stdlib/collections)** — 集合目录。
