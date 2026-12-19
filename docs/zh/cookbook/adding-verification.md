---
title: "为现有函数添加 `@verify(formal)`"
description: 逐步将普通函数沿着验证阶梯向上提升。
locale: "zh"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "5294c8969cfbc4c4"
slug: "/zh/docs/cookbook/adding-verification"
---

# 添加 `@verify(formal)` {#adding-verify-formal}

现有代码默认已经具备 `@verify(static)`——包含数据流分析、CBGR（基于能力与代际的引用）检查以及基础精化类型检查。下面介绍如何将一个函数逐步提升至 SMT 验证级别。

### 起点 {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### 第 1 步 — 声明跨参数不变量 {#step-1-state-the-cross-parameter-invariant}

`clamp` 成立的前提是 `hi >= lo`。将其编码进类型签名：

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

现在，无法证明 `hi >= lo` 的调用方都会收到编译错误。

### 第 2 步 — 添加后置条件 {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### 第 3 步 — 开启 SMT 验证 {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

构建：

```
[verify] clamp   ✓ (formal/smt-backend, 6 ms)
```

完成——能力路由器已将任务分发给 SMT 层，且后置条件在所有分支上均已得证。

### 提升循环函数 — 添加不变量 {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

三个核心要素：

- **`invariant`** 在进入循环时以及每次迭代结束后都必须成立。
- **`decreases`** 在每次迭代中严格递减——用于证明终止性。
- 循环不变量加上循环退出条件 `!(i < n)` 蕴含后置条件。

### 提升至组合求解（portfolio） {#graduating-to-portfolio}

针对代码中最关键的 1%：

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

该模式会并行运行多个求解器适配器并确认它们的结果一致。仅在该单个函数上带来约 2× 的编译开销。若结果不一致，则直接导致 CI 失败并输出详细诊断信息。

### 当 SMT 验证失败时 {#when-smt-fails}

常见失败模式与修复方法：

**"Timed out after 5000 ms"（5000 ms 后超时）**：无界量词、重度非线性运算，或求解器无法自行拆解的谓词。

- 添加中间断言：`assert(helper_lemma());`——拆分证明过程。
- 将复杂谓词移入命名的反射函数（reflected function），以便求解器复用。
- 升级至 `@verify(thorough)`——让可用的求解器适配器与基于策略（tactic）的证明搜索并行竞速；不同适配器在非线性算术和字符串处理上各有优势，竞速往往能攻克棘手的证明目标。
- 限定量词范围：`forall x: Int. P(x)` → `forall x in 0..n. P(x)`。

**"Counter-example: …"（反例：…）**：求解器找到了违反契约的输入。

- 仔细阅读反例——有时出错的是契约本身，而不是代码。
- 或者是代码在某个未曾考虑到的边界情况上确实有误。

**"Cannot prove termination"（无法证明终止性）**：缺少 `decreases` 子句或度量表达式有误。

- 任何良基度量都适用：`n - i`、`xs.len()`，以及按字典序排列的序对 `(xs.len(), ys.len())`。
- 对于非常规递归，可提供自定义的 `decreases measure_fn(&inputs)`。

### 工作流提示 {#workflow-tip}

从严格开始，必要时再放宽：

```
@verify(runtime)      →   原型阶段；仅运行时断言
@verify(static)       →   默认模式；零开销
@verify(formal)       →   标注不变量；由 SMT 层负责证明
@verify(thorough)     →   安全关键代码；多适配器并行校验
@verify(certified)    →   内核级验证；需要生成证明项
```

随着代码不断成熟，持续将函数沿着上述列表向下推进。

### 另见 {#see-also}

- **[渐进式验证](/zh/docs/verification/gradual-verification)**
- **[SMT 路由](/zh/docs/verification/smt-routing)** — 求解器适配器的选择机制。
- **[已验证数据结构教程](/zh/docs/tutorials/verified-data-structure)** — 包含循环不变量的完整实战演练。
