---
sidebar_position: 3
title: 已验证的数据结构
description: "实现一个有序列表——并使用 SMT 证明其排序不变量。"
locale: "zh"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "7f5ff687dc614634"
slug: "/zh/docs/tutorials/verified-data-structure"
---

# 已验证的数据结构 {#a-verified-data-structure}

**耗时：60 分钟。前置条件：[精化类型](/zh/docs/language/refinement-types)、[渐进式验证](/zh/docs/verification/gradual-verification)。**

我们将构建 `SortedList<T>`——一个由类型系统保证有序的列表。编译器会证明每一次修改操作都保持其排序不变量。

## 1. 类型定义 {#1-the-type}

`src/sorted_list.vr`：

```verum
mount core.collections.List;

/// 带精化类型的有序列表：每次操作都保持
/// `xs[i] <= xs[i+1]`。
pub type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// 具名谓词 — 可反射至 SMT。
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

至此，`SortedList<T>` 已成为 `List<T>` 的一个精化类型——编译器要求该类型的每一个值都必须满足 `is_sorted`。

## 2. 构造 {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // 虚真（Vacuously true）：空列表不存在相邻元素对。
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

编译器会检查这两条 `ensures` 子句。虚真量词会立即被消解——第一个证明在求解器中耗时约 8 ms。

## 3. 插入 {#3-insertion}

难点在这里。我们需要证明在正确位置插入元素后仍然保持有序性。

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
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
fn remove_at<T: Ord>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(result.0),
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
fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(result),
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
        invariant is_sorted(&out)
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant is_sorted(&out)
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

循环不变量才是这里真正的核心工作。各条不变量分别刻画了：
1. 循环索引处于合法边界内。
2. 输出长度等于已消费索引之和。
3. 到目前为止，输出列表是有序的。
4. 输出中的每一个元素都 ≤ `a` 中尚未消费的每一个元素。
5. 对 `b` 同理。

具备这全部五条不变量后，求解器就能消解后置条件。若缺少 (4) 和 (5)，证明将无法完成——追加末尾元素时将无法证明相邻元素满足序关系。

## 6. 测试 {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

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
    fn insert_preserves_sort_forall(xs: SortedList<Int>, x: Int) {
        let ys = insert(xs.clone(), x);
        assert(is_sorted(&ys));
        assert_eq(ys.len(), xs.len() + 1);
    }
}
```

属性测试对于带有精化类型的代码尤其有价值——它们用随机输入对求解器的证明进行交叉检验。

## 7. 运行 {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal/smt-backend,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal/smt-backend,   9 ms)
   [verify] SortedList.merge       ✓ (formal/smt-backend, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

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
