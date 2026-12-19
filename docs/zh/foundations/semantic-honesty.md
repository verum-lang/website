---
sidebar_position: 2
title: 语义诚实
description: "类型命名描述值的语义，而非其底层存储方式。"
locale: "zh"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "79bd9957b59478c5"
slug: "/zh/docs/foundations/semantic-honesty"
---

# 语义诚实 {#semantic-honesty}

> 类型名称是对**值表达何种语义**的承诺，而非对**它如何存储**的承诺。

这一准则被一以贯之地贯彻于全语言之中，正是它塑造了 Verum 如今的阅读体验——同时它也是 Verum [工程原则](/zh/docs/foundations/principles)中的基石之一。本页阐述其具体含义、所需代价以及它所禁止的做法。

## 操作型命名的弊端 {#the-problem-with-operational-names}

在大多数系统级语言中，默认集合类型被称为 `Vec<T>`（Rust）、`vector<T>`（C++）或 `ArrayList<T>`（Java）。这些名称描述的是内存布局：一块连续存储的可增长数组。

但 API 的调用方极少关心底层布局。他们真正关心的是：

- 它是有序的；
- 可以以均摊 $O(1)$ 时间向末尾追加元素；
- 可以以 $O(1)$ 时间按索引访问。

他们并不关心存储是否连续、是否采用几何倍数扩容，也不关心是否在堆上分配。这些都只是实现细节。

当名称**绑定于实现**时，三类成本会不断累积：

1. **改名式重构。** 当你需要支持头部插入而将 `Vec` 改为 `VecDeque` 时，你必须修改每一处调用点——哪怕那些调用方只关心该类型是有序集合。
2. **泄露细节的公开 API。** 函数签名 `fn process(xs: &Vec<Int>)` 会禁止调用方传入 `SmallVec`，即便函数体从未涉及尾部操作或容量信息。
3. **文档漂移。** 类型名称沦为微优化提示，而非行为契约。阅读者无从判断选用 `HashMap` 是为了其 $O(1)$ 平均复杂度，还是仅仅因为开发者只知道这一种映射类型。

当名称**表达语义**时，底层实现就可以独立演进——而且也确实如此。

## Verum 如何命名事物 {#how-verum-names-things}

| 概念                           | 类型            | 弃用的名称    |
|-----------------------------------|-----------------|------------------|
| 有序集合                | `List<T>`       | `Vec`, `ArrayList` |
| 键值映射                 | `Map<K, V>`     | `HashMap`, `Dict` |
| 无序集合              | `Set<T>`        | `HashSet`         |
| 有序映射                   | `BTreeMap<K,V>` | `TreeMap`         |
| 双端队列                | `Deque<T>`      | `VecDeque`        |
| 优先队列                    | `BinaryHeap<T>` | `PriorityQueue`   |
| UTF-8 文本                        | `Text`          | `String`, `str`   |
| 所有权堆分配                  | `Heap<T>`       | `Box`             |
| 原子引用计数分配 | `Shared<T>`     | `Arc`, `Rc`, `shared_ptr` |
| 可选值                    | `Maybe<T>`      | `Option`, `Optional` |
| 可失败结果                   | `Result<T, E>`  | —                 |
| 可变共享单元               | `Cell<T>`       | `RefCell`         |
| 作用域生命周期指针           | `&T`            | `*const T`, `*mut T` |
| 不透明外部句柄             | `Opaque<T>`     | `c_void*`         |

### 棘手的边界案例 {#the-tough-cases}

上表中有几个名称**依然**带有一定的实现色彩：

- `BTreeMap<K, V>` —— “B-tree” 是一种具体的数据结构。
- `BinaryHeap<T>` —— “binary heap” 是一种具体的数据结构。
- `Shared<T>` —— 单一的引用计数句柄；原子计数器具有语义含义（Verum 的线程模型默认支持共享），但“Shared”一词仍透出了一种实现选择（引用计数）。

这条规则比“绝不提及任何数据结构”更温和。它的真实要求是：**绝不让名称承诺那些日后可能会合理变更的实现细节。** 对于 `Map<K, V>`，底层实现可以在 Swiss-table、B 树、完美哈希以及用户配置文件指定的策略之间切换，而名称保持不变。但对于 `BTreeMap<K, V>`，“B 树”本身是核心契约——用户选用 B 树正是为了其有序遍历、对数时间复杂度范围查询以及缓存局部性特征。若只称其为 `OrderedMap` 反而不够诚实（跳表也能满足这个名字，却无法满足同样的性能契约）。

### `Heap` 与 `Box` 的对比 {#heap-vs-box}

`Heap<T>` 表示堆上的所有权分配。它的名称十分诚实：**该值存活于堆上**。它不自诩为智能指针，也不宣称以某种神奇方式参与借用检查。它就是负责让值在堆上保持存活的载体。

`Box<T>` 具有相同的语义，但在使用它的语言中，这个名字宣传的是存储形态（一个*盒子*），而非放置位置。Verum 更倾向于使用 `Heap<T>`，因为语言的其他部分讨论的是生命周期——值存活在**何处**——而 `Box` 讨论的则是内存布局。

## 日常开发中可感知的收益 {#consequences-you-feel-every-day}

### 测试更清晰 {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int { ... }
```

该签名并未对传入方式做出任何限制。Mock 对象、属性生成器与测试夹具都可以自由组合。而在参数类型绑定具体缓冲区的语言中，每个测试适配器都不得不按照所宣传的内存布局进行分配。

### 文档更简练 {#documentation-is-shorter}

API 文档读起来就像自然散文。“返回一个用户列表”既准确又精确。`List<T>` 的文档无需以“一个拥有所有权、可增长、连续且在堆上分配的 `T` 元素缓冲区”开头——因为 Verum 中的 `List<T>` **就是** `T` 的列表，仅此而已。

### 重构保持局部化 {#refactoring-is-local}

因为需要 $O(1)$ 的头部插入而将内部 `List` 改为 `Deque` 时，只需改动定义处以及真正依赖队列语义的代码。仅执行迭代的代码无需任何修改。

### 验证更轻松 {#verification-is-easier}

精化类型谓词描述的是逻辑性质——`self.is_sorted()`、`self.len() > 0`——而非缓冲区几何形态。SMT 求解器处理 `List` 比处理 `Vec<T, A: Allocator>` 要轻松得多。`Allocator` 参数不携带任何逻辑信息，它的存在纯粹是因为语言承诺将其暴露在外。

### 支持基于剖析数据的动态分派 {#profile-guided-dispatch-is-possible}

Verum 编译器被允许根据 PGO（Profile-Guided Optimization，基于剖析的优化）数据替换 `List` 的底层实现：如果实测工作负载以头部插入为主，编译器可将 `List<Int>` 编译为环形缓冲区；如果以中间插入为主，则可将同一个 `List<Int>` 编译为绳索数据结构（rope）。这一切之所以可行，**正是因为用户从未在代码中写死底层实现承诺**。

## 逃生通道 {#the-escape-hatches}

当你确实关心底层布局时——例如 FFI 边界、缓存局部性微优化或特定内存对齐——Verum 提供了显式的逃生通道。

### 通过能力衰减请求特定底层实现 {#request-a-specific-backing-via-capability-attenuation}

```verum
// 要求连续存储并指定增长因子：
type PackedList<T> is List<T> with [Contiguous, GrowthFactor<2>];
```

此时 `PackedList<Int>` 是一个其底层实现**必须**连续且按两倍扩容的 `List<Int>`。衰减后的类型名表达了更强的契约；而仅需有序访问的调用方仍然可以接收 `&List<T>`（能力子类型允许传入更窄的类型）。

### 下探到底层原始存储 {#drop-to-the-raw-backing-store}

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

当需要调用期望特定内存布局的 C 代码时，可以使用这种写法。`@repr(C)` 显式声明了布局决策；该类型不会伪装成 Verum 列表。

### 使用分层引用提升性能 {#use-a-tiered-reference-for-performance}

[三层引用系统](/zh/docs/language/references)是最常用的从语义层向下穿透的手段：当逃逸分析能够证明无需 CBGR（基于能力与代际的引用）计数器时，可将 `&List<T>` 升级为 `&checked List<T>`；当你自己承担安全性证明责任时，则可升级为 `&unsafe List<T>`。

## 语义诚实*不是*什么 {#what-semantic-honesty-is-not}

- 它不是“在任何地方都禁止提及实现细节”。当 B 树本身就是核心语义时，我们会直接命名 `BTreeMap`。
- 它不是“处处使用抽象协议”。协议是一种较弱的逃生手段——一个**仅**对 `Sequence` 泛化的函数往往会在编译时间和可读性上付出代价。具体的语义诚实类型才是默认选择，泛型协议用于更广泛的抽象。
- 它不是“禁止在用户代码中使用操作型命名”。如果你的程序确实需要一个 SwissTable，尽管叫它 `SwissTable`。这项规则约束的是**标准库的公开接口表面**。

## 我们为此付出的代价 {#what-we-pay-for}

语义诚实并非毫无代价。具体而言：

- **标准库中需要略多一些协议基础设施。** `List<T>` 实现了 `Sequence`、`RandomAccess`、`MutableSequence` 以及 `FromIterator<T>`，以便函数能够对这些保证成立的性质进行泛型编程。这会增加少量标准库复杂度。
- **基于剖析数据的实现分派增加了构建系统的复杂度。** 必须有可用的 PGO 数据；在没有 PGO 数据时，系统会采用一套合理的默认实现。
- **学习成本。** 熟悉 `Vec` / `HashMap` / `Option` 的学习者需要花一两分钟完成名称映射。但在此之后，他们阅读 Verum 程序的速度会比阅读原本使用的语言更快。

这是一项深思熟虑的权衡：用标准库复杂度的微小增加，换取语言整个生命周期内用户代码重构与演进成本的大幅降低。

## 该原则在标准库中的体现 {#where-the-rule-shows-up}

- **集合** —— [`stdlib/collections`](/zh/docs/stdlib/collections)。
- **内存** —— [`stdlib/mem`](/zh/docs/stdlib/mem)、[Heap, Shared, Rc]。
- **文本** —— [`stdlib/text`](/zh/docs/stdlib/text)（使用 `Text`，而非 `String`）。
- **错误** —— [`stdlib/base`](/zh/docs/stdlib/base)（使用 `Maybe`、`Result`，没有 `Option`）。
- **内存分配** —— [`cookbook/arenas`](/zh/docs/cookbook/arenas)。

## 延伸阅读 {#see-also}

- **[工程原则](/zh/docs/foundations/principles)** —— 原则 1 与原则 2。
- **[语言对比](/zh/docs/foundations/comparisons)** —— 这一理念在 Rust、Swift、Haskell 身旁呈现出的面貌。
- **[语言概览](/zh/docs/language/overview)** —— 语义诚实在整个类型栈中所处的位置。
- **[`stdlib/collections`](/zh/docs/stdlib/collections)** —— 标准库集合目录。
