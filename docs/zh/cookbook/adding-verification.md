---
title: "为现有函数添加 @verify(formal)"
description: 逐步将普通函数沿着验证阶梯向上提升。
locale: "zh"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/zh/docs/cookbook/adding-verification"
---

# 添加 `@verify(formal)` {#adding-verify-formal}

现有代码默认已经具备 `@verify(static)`——包含数据流分析、CBGR（基于能力与代际的引用）检查以及基础精化类型检查。下面介绍如何将一个函数逐步提升至 SMT 验证级别。

## 快速开始 {#quick-start}

通过参数精化约束（`hi: Int { self >= lo }`）与后置条件子句（`where ensures ...`），将 `clamp` 辅助函数提升至 `@verify(formal)`：

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## 验证级别与循环子句 {#verification-levels-summary}

| 标注 / 子句 | 检查内容 | 典型开销 | 适用场景 |
|---|---|---|---|
| `@verify(runtime)` | 仅生成运行时断言（不调用 SMT） | 编译耗时 0 ms | 早期原型开发与动态边界 |
| `@verify(static)` | 数据流分析、CBGR 与结构类型检查 | &lt; 1 ms | 日常函数（默认快速路径） |
| `@verify(fast)` | 带短超时的能力路由 SMT（未知结果不阻塞） | ~1–10 ms | 需要即时反馈的快速迭代编辑 |
| `@verify(formal)` | 对 `requires`、`ensures` 与精化约束进行完整 SMT 证明 | ~5–100 ms | 生产级不变量与核心业务逻辑 |
| `@verify(thorough)` / `reliable` / `certified` | 组合求解器竞速、跨求解器一致性验证与内核校验的证明证书 | 50 ms – 数秒 | 安全性关键的解析器、密码学与内存分配器 |
| `invariant <pred>` / `decreases <expr>` | 循环归纳不变量 + 严格终止性度量 | 随 `@verify(formal)`+ 一并证明 | 形式化验证函数中的每一个循环 |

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

构建并验证：

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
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

### 提升至深度验证与跨求解器验证 {#graduating-to-thorough-and-cross-solver-verification}

针对代码中最关键的 1%，超越 `@verify(formal)` 更进一步：

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** 将完整 SMT 验证与更深度的循环及类型不变量检查结合在一起。
- **`@verify(reliable)`** 会跨多个求解器适配器检查同一证明义务并要求它们结果一致；若出现分歧则验证失败并输出诊断信息。

### 当 SMT 验证失败时 {#when-smt-fails}

常见失败模式与修复方法：

**"Timeout after 10000ms (limit 10000ms)"**（默认超时时间为 `10_000` ms）：无界量词、重度非线性运算，或求解器无法自行拆解的谓词。

- 添加中间断言：`assert(helper_lemma());`——拆分证明过程。
- 将复杂谓词移入命名的反射函数（reflected function），以便求解器复用。
- 升级至 `@verify(thorough)`（形式化验证 + 完整不变量检查）或 `@verify(reliable)`（跨求解器一致性校验），或通过 `@verify(proof)` 提供显式 `lemma` 提示与策略证明。
- 限定量词范围：`forall x: Int. P(x)` → `forall x in 0..n. P(x)`。

**"Counter-example: …"（反例：…）**：求解器找到了违反契约的输入。

- 仔细阅读反例——有时出错的是契约本身，而不是代码。
- 或者是代码在某个未曾考虑到的边界情况上确实有误。

**"Cannot prove termination"（无法证明终止性）**：缺少 `decreases` 子句或度量表达式有误。

- 任何良基度量都适用：`n - i`、`xs.len()`，或以逗号分隔的字典序度量（`decreases xs.len(), ys.len()`）。
- 对于非常规递归，可提供自定义的 `decreases measure_fn(&inputs)`。

### 工作流提示 {#workflow-tip}

从严格开始，必要时再放宽：

```
@verify(runtime)      →   原型阶段；仅运行时断言
@verify(static)       →   默认模式；保守的数据流分析
@verify(fast)         →   有界 SMT
@verify(formal)       →   完整 SMT 组合求解
@verify(proof)        →   用户策略证明
@verify(thorough)     →   形式化验证 + 完整不变量检查
@verify(reliable)     →   跨求解器一致性校验
@verify(certified)    →   由内核重新检查的证明证书
```

随着代码不断成熟，持续将函数沿着上述列表向下推进。

### 另见 {#see-also}

- **[渐进式验证](/zh/docs/verification/gradual-verification)**
- **[SMT 路由](/zh/docs/verification/smt-routing)** — 求解器适配器的选择机制。
- **[已验证数据结构教程](/zh/docs/tutorials/verified-data-structure)** — 包含循环不变量的完整实战演练。
