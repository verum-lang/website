---
title: "何时使用 `&checked T`、`&T` 与 `&unsafe T`"
description: 三层引用，一套决策流程。
locale: "zh"
canonicalId: "cookbook/references"
canonicalSha256: "4c2f3beb60e872c1"
slug: "/zh/docs/cookbook/references"
---

# 引用层级 —— 决策流程图 {#reference-tiers-a-decision-flowchart}

**按顺序问自己以下问题：**

### 1. 我在乎每次解引用 1.2–1.7 ns 的开销吗？ {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **不在乎** → 使用 `&T`。90% 以上的代码默认选它。
- **在乎** → 继续。

### 2. 编译器能否证明该引用绝不会比其目标存活得更久？ {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **能，自动证明** —— 逃逸分析会自动将 `&T` 提升为 `&checked T`。开销：0 ns。你什么都不用做。
- **能，但我希望显式保证** —— 显式请求 `&checked T`。如果编译器无法证明，你会得到一条准确指出问题所在的错误。
- **不能，但我愿意自己证明安全性** → `&unsafe T`。

### 3. 其他情况 {#3-otherwise}

使用 `&T`。以 **1.2–1.7 ns** 的开销而言，这种检查在几乎所有代码中都微不足道。

---

## 默认情况 {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // 带 CBGR 检查的解引用
}
```

95% 的时间里这就是你想要的。逃逸分析通常会在 AOT 编译期间消除该检查。

---

## 显式 `&checked T` {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

在以下情况使用 `&checked T`：

- 函数处于性能关键路径上（经性能剖析确认）。
- 你希望编译器拒绝任何需要运行时检查的代码。
- 调用者在调用期间自然持有该引用（栈上局部引用，中间不存入其他容器）。

如果编译器无法证明其安全性，该函数就会被拒绝——这正是其设计承诺。本页原本展示的示例输出记录已被移除而非直接修改：本站其他位置检查过的所有 `error[V####]: ... --> file:line:col` 格式的输出记录，结果都被证实是编造出来的输出形态（真实的 `verum verify` 输出是按函数组织的报告，附带原始反例，而非带源码定位的诊断——捕获的真实示例请参阅 [工具链 → LSP](/zh/docs/tooling/lsp#diagnostics)），而本页这一具体输出在发现该模式前并未被独立复现。

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: 调用者保证 dst.len() >= src.len()，且两块内存区域不重叠。
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

在以下情况使用 `&unsafe T`：

- 编写 FFI 包装器——指针来自 C 代码。
- 在 `core.mem` 中实现底层原语。
- 你需要零开销，且编译器无法证明其安全性，同时你能够用注释清晰阐明其安全理由。

每一次使用 `&unsafe T` 都必须给出理由。约定写法如下：

```verum
// SAFETY: <你所依赖的不变量，以及它是如何得到保证的>.
let out: &unsafe T = ...;
```

---

## 提升情况检查 {#promotion-inspection}

```bash
verum analyze --escape
```

```
function             total   tier0   tier1   tier2   promoted
process                  42       3      39       0     39/42 (92.9%)
tight_loop                8       0       8       0      8/8  (100%)
vec_sum                  64      44      18       2     18/64 (28.1%)
```

- **tier0** = 带运行时 CBGR（基于能力与代际的引用）检查的 `&T`。
- **tier1** = `&checked T`（或已被提升的引用）。
- **tier2** = `&unsafe T`。

热点函数上的提升率较低，意味着编译器不得不保留运行时检查。排查一下——通常是因为：

- 引用被存储进了记录类型中（破坏了逃逸追踪）。
- 引用是从一个所有输入均为所有权值的函数中返回的（没有任何借用来源）。
- 它跨越了不透明的函数边界（闭包、协议对象、异步挂起点）。

---

## 习惯用法 {#idioms}

### 循环中的短生命周期借用 {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item 为 &Item，会被提升
    process(item);
}
```

几乎总能成为零开销的 `&checked`。

### 存储引用 → 改为拥有它 {#stored-reference-own-it-instead}

```verum
// 可以通过解析，但 `'a` 会被丢弃——它不提供任何保证
type Cache<'a> is { data: &'a Map<Key, Value> };

// 表达你真正的意图：该记录拥有一个引用计数句柄
type Cache is { data: Shared<Map<Key, Value>> };
```

使用 `Shared<T>` 需要一个指针 + 引用计数；`&T` 需要一个指针 + 代际（generation）+ 纪元与能力（epoch+caps）。实践中 `Shared` 版本的内联效果往往更好。

### 链式方法调用 {#chained-methods}

```verum
user.address.city.name       // 若未提升，每次 `.` 解引用耗时 1.2–1.7 ns
```

优化器通常会将相邻的 CBGR 检查折叠为链条头部的一次校验。

---

## 另请参阅 {#see-also}

- **[语言 → CBGR](/zh/docs/language/cbgr)** —— 检查机制如何工作。
- **[架构 → CBGR 内部原理](/zh/docs/architecture/cbgr-internals)** ——
  数据结构、逃逸分析与提升算法。
- **[性能](/zh/docs/guides/performance)** —— 何时连 1.2–1.7 ns 也很关键。
