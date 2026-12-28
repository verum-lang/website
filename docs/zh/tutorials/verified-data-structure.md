---
sidebar_position: 3
title: 已验证的数据结构
description: "实现一个有序列表——并使用 SMT 证明其排序不变量。"
locale: "zh"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/zh/docs/tutorials/verified-data-structure"
---

# 已验证的数据结构 {#a-verified-data-structure}

**耗时：60 分钟。前置条件：[精化类型](/zh/docs/language/refinement-types)、[渐进式验证](/zh/docs/verification/gradual-verification)。**

我们将构建 `SortedList<T>`——一个由类型系统保证有序的列表。编译器会证明每一次修改操作都保持其排序不变量。

## 快速开始 {#quick-start}

在添加形式化 SMT 证明之前，先直接在 `fn main()` 中运行核心的有序插入不变量检查：

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## 项目设置 {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

按如下所示创建 `src/sorted_list.vr`，然后运行 `verum verify` 消解 `@verify(formal)` 义务（注意：`List<T>` 也提供了用于运行时检查的内置方法 `is_sorted(&self)`；此处我们定义一个纯自由谓词，以便 SMT 求解器直接对其进行反射）。

## 1. 类型定义 {#1-the-type}

`src/sorted_list.vr`：

```verum
mount core.collections.List;

/// 带精化类型的有序列表：每次操作都保持
/// `xs[i] <= xs[i+1]`。
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// 具名谓词 — 可反射至 SMT。
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

至此，`SortedList<T>` 已成为 `List<T>` 的一个精化类型——编译器要求该类型的每一个值都必须满足 `is_sorted`。

## 2. 构造 {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // 虚真（Vacuously true）：空列表不存在相邻元素对。
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

编译器会检查这两条 `ensures` 子句。虚真量词会立即被消解。

## 3. 插入 {#3-insertion}

难点在这里。我们需要证明在正确位置插入元素后仍然保持有序性。

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point 返回满足 out[i] >= x 的第一个索引 i。
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**求解器需要证明的内容**：

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

SMT 后端通过以下事实完成推导：

1. `pos` 满足 `∀ j < pos. xs[j] < x` 且 `∀ j ≥ pos. xs[j] ≥ x`（来自 `partition_point` 的反射定义）。
2. 原列表 `xs` 本身有序（由输入类型保证）。
3. 对 `i` 分情况讨论：唯一需要重点验证的情形是 `i = pos - 1` 或 `i = pos`，即新元素与之相邻的位置。

## 4. 删除 {#4-removal}

```verum
@verify(formal)
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

前置条件 `0 <= index < xs.len()` 保证了索引访问安全；求解器证明删除一个元素后列表依然保持有序（留下的任意相邻元素对原本在输入中就是有序对，且传递性保持序关系不变）。

## 5. 归并 {#5-merge}

```verum
@verify(formal)
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

循环不变量才是这里真正的核心工作。每个循环都携带了保持 `is_sorted(&out)` 与 `out.len() == i + j` 所需的归纳事实：
1. 循环索引保持在合法边界内（`0 <= i <= a.len()`、`0 <= j <= b.len()`），并且一旦主循环退出，至少有一个输入列表已经耗尽（`i == a.len() || j == b.len()`）。
2. 输出长度等于已消费索引之和（`out.len() == i + j`）。
3. 到目前为止，输出列表是有序的。
4. 输出中的每一个元素都 ≤ `a` 中尚未消费的每一个元素（以及在 `b` 仍可能有剩余元素时，≤ `b` 中尚未消费的每一个元素）。

两个尾部循环同样必须保持长度与上界不变量——缺少它们，求解器就无法消解 `result.len() == a.len() + b.len()`，也无法证明尾部追加的每个元素都 ≥ `out` 此前的最大值。

## 6. 测试 {#6-tests}

`verum test` 会自动发现 `tests/` 目录下 `.vr` 文件中的顶层 `@test` 与 `@property` 函数。创建 `tests/sorted_list_test.vr`：

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

@test
fn insert_preserves_sort() {
    let xs: SortedList<Int> = empty();
    let xs = insert(xs, 3);
    let xs = insert(xs, 1);
    let xs = insert(xs, 2);
    assert(is_sorted(&xs));
    assert_eq(xs, [1, 2, 3]);
}

@test
fn merge_produces_sorted() {
    let a: SortedList<Int> = [1, 3, 5];
    let b: SortedList<Int> = [2, 4, 6];
    let c = merge(a, b);
    assert_eq(c, [1, 2, 3, 4, 5, 6]);
}

@property
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

注意，`insert_preserves_sort_forall` 先生成一个普通的 `List<Int>`，再在调用 `insert` 之前对其进行排序。`@property` 运行器会自动为数值型 `Int` 精化（例如 `Int{ it >= 0 && it <= 100 }`）派生有界生成器，而诸如 `is_sorted(self)` 之类的结构化集合谓词若直接写在参数上，则会回退为无约束生成——从生成的 `List<Int>` 构造合法的 `SortedList<Int>` 可确保每个采样用例都满足前置条件并能干净地收缩（shrink）。

## 7. 运行 {#7-run}

使用 `verum verify` 运行形式化验证，并使用 `verum test` 执行单元测试与属性测试：

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

默认情况下，`@property` 会运行 256 个生成用例（可通过 `verum.toml` 中的 `[test].proptest_cases` 或 `@property(runs = ...)` 进行配置）。

## 故障排查 {#troubleshooting}

如果 `merge` 的验证耗时超过 5 秒，可以尝试：

- 单独为 `merge` 升级到 `@verify(thorough)`——这会并行竞争可用的求解器适配器与基于策略的证明搜索；专门的适配器量词推理在处理嵌套 `forall` 时通常会快得多。
- 将不变量 4 和 5 拆分为独立的辅助谓词，为相邻性属性命名。
- 保留跨次运行的证明缓存（默认开启），首次较慢的构建后续就不会再重复耗时。

## 你学到了什么 {#what-you-learned}

- 将 `SortedList<T>` 定义为 `List<T>` 的精化类型。
- 反射谓词——成为 SMT 定义的纯函数。
- `where ensures` 后置条件。
- 循环不变量：**每一个**归纳步都必须明确写出。
- 用于证明终止性的 `decreases`。
- 负责证明不变量的是 SMT 求解器；负责写出不变量的是你。

## 下一步 {#next}

- **[证明](/zh/docs/verification/proofs)**——当仅靠 SMT 还不够时，手写证明项。
- **[SMT 路由](/zh/docs/verification/smt-routing)**——求解器适配器如何决定分派策略。
- **[精化类型模式](/zh/docs/cookbook/refinements)**——常见实用惯用法。
