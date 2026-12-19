---
sidebar_position: 4
title: 契约
description: "Verum 文档：契约。"
locale: "zh"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/zh/docs/verification/contracts"
---

# 契约 {#contracts}

契约为函数与循环附加前置条件、后置条件与不变量。它们是将“我认为这成立”转化为“编译器已证明这成立”的桥梁。

:::note{title="`verum check` 不会运行 SMT 义务验证阶段"}
`verum check` 仅执行类型检查，对于无法静态消解的部分会回退为运行时断言——它不会调用求解器，因此无法报告任何类型的契约失败。`verum verify` 才是专用入口，它通过 SMT 消解 `requires`/`ensures`/精化义务并可据此报错。如果你试图触发契约违反但 `verum check` 未报告任何问题，这属于预期行为——请改用 `verum verify`。
:::

## 子句语法概览 {#clause-syntax-at-a-glance}

Verum 接受两种等价形式的契约子句。

**独立行形式（Bare form）** —— 每个子句关键字各自独占一行签名。每个前置条件使用各自的 `requires`；每个后置条件使用各自的 `ensures`。这是整个标准库以及 `vcs/specs/L1-core/proof/contracts/` 下 VCS 一致性规范所采用的形式：

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

**`where` 形式** —— 适用于带单个 `ensures` 的单行签名：

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

当前编译器强制执行的两条注意事项：

1. `where requires` 无法通过语法解析——请在独立签名行上使用裸 `requires` 关键字。
2. 每个前置条件 / 后置条件都必须使用各自的关键字；在同一行用逗号拼接（例如 `requires a, b, c` 或 `ensures x, y`）会导致解析失败。请为每条子句重复关键字。

## `requires` — 前置条件 {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

多个前置条件：重复 `requires` 关键字（不要在同一行用逗号拼接）。

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

每个调用方都必须满足所有 `requires` 子句的合取——这是本节所作的声明，但按目前实测结果来看，该行为尚未兑现。我们曾直接用 `verum verify` 检查以字面量 `0` 参数调用 `fn divide(a: Int, b: Int) -> Int requires b != 0 { a / b }` 的情形：`divide` 与其调用方均报告 `Proved`，而非失败。**此处原有的示例输出记录已被移除，而非进行“修正”**——该输出在形态上从未与真实的 `verum verify` 输出一致（真实输出为带有原始反例的逐函数报告，而非锚定源码的 `error[...]` 代码块），且鉴于该声明本身无法复现，展示一份“修正后”的输出记录反而会将实际通过检查的结果误报为失败。调用方侧的前置条件履行是否真正受到强制检查仍是一个悬而未决的问题，而非文档遗漏。

前置条件可以自然地与精化类型组合。上述定义等价于：

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

当前置条件仅涉及单个参数时，优先使用精化类型形式；当其跨越多个参数或引用外部状态时，优先使用 `requires` 子句：

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — 后置条件 {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

每个 `ensures` 关键字接收一个布尔表达式；通过重复该关键字来对多条子句取合取。`result` 指代返回值。

## 循环 `invariant` 与 `decreases` {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** 在进入循环时及每次迭代结束后均成立。
- **`decreases`** 是一个在每次迭代中严格递减的良基度量（well-founded measure）——用于证明终止性。

若未显式给出 `decreases`，编译器会尝试根据循环形态（例如 `while i < n` 配合 `i += 1`）进行推断。当推断失败时，你需要手动提供。

## `throw` 与错误帧 {#throw-and-the-error-frame}

带有 `throws(E)` 的函数同样承诺了其错误分支的契约：

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int64 = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## 契约中的 `forall` / `exists` {#forall-exists-in-contracts}

有界量词是一等公民：

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

允许使用无界量词（`forall i: Int. ...`），但可能会降低证明性能；求解器通常需要触发器（triggers）。

## `old()` — 引用先前状态 {#old-referring-to-prior-state}

在发生可变操作的方法的后置条件中，`old(self.field)` 引用调用入口处该字段的值：

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## 契约继承 {#contract-inheritance}

协议可以声明契约；实现必须满足这些契约：

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

每个 `implement Stack<T> for X` 都必须满足这些契约；编译器会为每个实现的每个方法生成一条验证义务。

## 将契约作为文档 {#contracts-as-documentation}

通过验证的契约同时充当文档。文档生成工具（`verum doc`）会将其提取到生成的参考文档中：

```verum
/// 从 `from` 向 `to` 转账 `amount`，前提是两个账户互不相同
/// 且 `from` 余额充足。
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## 分离逻辑（特定情况） {#separation-logic-selected-cases}

分离断言用于表达堆单元的精确所有权及其不相交组合。显式的 SMT API 为 `verum_smt::separation_logic::SepLogicEncoder`。它负责检查断言之间的蕴含关系；其本身并不证明函数体内的内存访问，也不提供可回放的证明内核证书。源码中的函数调用保留其声明语义；函数名称不会触发空间语义的选择。

当前受支持的核心涵盖空堆、单元素所有权、分离合取以及作用域标量逻辑。通用数组划分与递归内存布局尚不能由此编码器证明。请参阅[分离逻辑](./separation-logic.md)了解精确语义、不支持的情形以及源码集成边界。

## 另请参阅 {#see-also}

- **[渐进式验证](/zh/docs/verification/gradual-verification)** —— 每条契约在何时接受检查。
- **[精化反射](/zh/docs/verification/refinement-reflection)** —— 使用反射谓词扩展契约词汇表。
- **[证明](/zh/docs/verification/proofs)** —— 当契约需要手动消解时。
