---
title: "何时使用 &checked T、&T 与 &unsafe T"
description: 三层引用，一套决策流程。
locale: "zh"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/zh/docs/cookbook/references"
---

# 引用层级 —— 决策流程图 {#reference-tiers-a-decision-flowchart}

**按顺序问自己以下问题：**

### 1. 我在乎每次解引用 1.2–1.7 ns 的开销吗？ {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **不在乎** → 使用 `&T`。90% 以上的代码默认选它。
- **在乎** → 继续。

### 2. 编译器能否证明该引用绝不会比其目标存活得更久？ {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **能，自动证明** —— 逃逸分析会自动将 `&T` 提升为 `&checked T`。开销：0 ns。你什么都不用做。
- **能，但我希望显式保证** —— 显式请求 `&checked T`。如果逃逸分析无法证明不发生逃逸，编译器会拒绝提升，而不会静默回退到运行时检查。
- **不能，但我愿意自己证明安全性** → `&unsafe T`。

### 3. 其他情况 {#3-otherwise}

使用 `&T`。以 **1.2–1.7 ns** 的开销（远低于 15 ns 的目标）而言，这种检查在几乎所有代码中都微不足道。

## 快速开始 {#quick-start}

在常规 API 中默认使用 `&T` 引用，在需要零开销编译期逃逸验证的地方显式使用 `&checked T`：

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## 三层引用对比 {#three-tier-comparison}

| 层级 | 语法 | 每次解引用开销 | 安全保证来源 | 典型触发场景 / 用例 |
|---|---|---|---|---|
| **Tier 0** | `&T` / `&mut T` | ~1.2–1.7 ns（目标 &lt; 15 ns） | 运行时 CBGR 代际 + 纪元检查 | 90% 以上代码的默认选择；存入集合、作为返回值或跨越不透明边界的引用 |
| **Tier 1** | `&checked T` / `&checked mut T` | 0 ns | 编译期逃逸分析 | 热点内层循环与数值计算内核，希望在借用意外逃逸时直接触发编译错误 |
| **Tier 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | 调用方标注的 `// SAFETY:` 证明 | FFI 边界、`core.mem` 中的自定义分配器以及经验证的无锁数据结构 |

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

当逃逸分析无法确认 `&checked T` 引用停留在其目标的生命周期之内时——例如它被存入可变字段、逃逸出作用域或跨越了不透明边界——编译器会拒绝提升。在这些位置应保留 `&T`，或重构代码以避免借用逃逸，或在附带明确安全论证的前提下使用 `&unsafe T`。关于编译器诊断信息的呈现方式，请参阅 [工具链 → LSP](/zh/docs/tooling/lsp#diagnostics)。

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

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Tier 0** = 带运行时 CBGR 检查的 `&T`。
- **Tier 1** = `&checked T`（显式声明或自动提升）。
- **Tier 2** = `&unsafe T`。

热点函数上的提升率较低，意味着编译器不得不保留运行时检查。请进行排查——`--escape` 报告的常见原因包括：

- 引用逃逸出作用域，或被存入可变字段。
- 引用跨越了 async/await 或异常处理边界。
- 引用被传递给外部函数或不透明边界（闭包、协议对象）。
- 分配点并未支配所有使用点，或置信度低于提升阈值。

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

`Shared<T>` 存储的是一个带引用计数的堆句柄；`&T` 携带的是 16 字节的 `ThinRef`（指针 + 代际 + 纪元/能力）或 32 字节的 `FatRef`。对于长生命周期的记录，拥有一个 `Shared<T>` 能够清晰地表达所有权边界，并避免将引用滞留在 Tier 0。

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
