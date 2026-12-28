---
sidebar_position: 4
title: 契约
description: "Verum 文档：契约。"
locale: "zh"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/zh/docs/verification/contracts"
---

# 契约 {#contracts}

契约为函数与循环附加前置条件、后置条件与不变量。它们是将“我认为这成立”转化为“编译器已证明这成立”的桥梁。

:::note{title="verum check 不会运行 SMT 义务验证阶段"}
`verum check` 仅执行类型检查，对于无法静态消解的部分会回退为运行时断言——它不会调用求解器，因此无法报告任何类型的契约失败。`verum verify` 才是专用入口，它通过 SMT 消解 `requires`/`ensures`/精化义务并可据此报错。如果你试图触发契约违反但 `verum check` 未报告任何问题，这属于预期行为——请改用 `verum verify`。
:::

## 选择契约形式 {#choosing-a-contract-form}

| 形式 | 依附位置 | 最适用场景 |
|---|---|---|
| 精化类型（`Int { self != 0 }`） | 类型定义或参数 | 随值在传递与存储过程中始终携带的不变量 |
| `requires` | 函数签名 | 关联多个实参的前置条件（例如 `lo <= hi`、`idx < xs.len()`） |
| `ensures` | 函数签名 | 对 `result` 的后置条件及与输入之间的关系 |
| `old(expr)` | `ensures` 内部 | 将发生变更后的状态关联到调用前状态（例如 `self.len == old(self.len) + 1`） |
| `invariant` / `decreases` | `while` / `for` 循环与递归 | 归纳循环性质与良基终止度量 |

## 快速开始——通过与反例 {#quick-start}

编写一个带有前置条件和后置条件的函数，然后运行 `verum verify`，让 SMT 求解器证明（或反驳）该验证义务：

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

运行 `verum verify` 可针对所有满足 `hi >= 0` 的输入消解该后置条件：

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

如果你破坏了 `else if` 分支（`if x < 0 { 0 } else { x }`），求解器会给出具体反例，而不是留下静默的运行时缺陷：

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### 可运行的契约检查 {#runnable-contract-check}

运行一个由 `requires` 与 `ensures` 子句守护的函数，验证器会在执行前对其完成检查：

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## 子句语法概览 {#clause-syntax-at-a-glance}

Verum 接受两种等价形式的契约子句。

**独立行形式（Bare form）** —— 每个子句关键字可引出一条或多条以逗号分隔的谓词（对应 `grammar/verum.ebnf` 中的 `requires_clause` / `ensures_clause`）。在各自独立签名行上重复该关键字，是整个标准库以及 `vcs/specs/L1-core/proof/contracts/` 下 VCS 一致性规范所采用的约定：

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

在单个 `requires` 或 `ensures` 子句中以逗号分隔多个谓词（例如 `requires pre1, pre2` 或 `ensures post1, post2`）由同一语法规则解析，并同样取合取。

**`where` 形式** —— 适用于后置条件（`where ensures expr`）：

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

注意，`where requires` 无法通过语法解析——请始终在签名上使用裸 `requires` 关键字编写前置条件。

## `requires` — 前置条件 {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

多个前置条件既可以重复使用 `requires` 关键字，也可以在一条 `requires` 子句中用逗号分隔多个谓词：

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

从语义上讲，`requires` 子句在验证被调用方函数体时会被假定为前提条件，并陈述对调用方的期望前置条件。

:::note{title="当前调用方侧强制检查边界"}
`verum verify` 在检查被调用方函数体时会假定 `requires` 子句成立，但在任意调用点上对 `requires` 子句的调用方侧履行消解目前尚未统一强制实施。若需要立即在调用点拒绝非法实参，请直接将精化类型附加到参数上（例如 `b: Int { self != 0 }`）或显式守卫该调用。
:::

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

每条 `ensures` 子句接收一个或多个以逗号分隔的布尔表达式；重复 `ensures` 会对所有后置条件取合取。`result` 指代返回值。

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
    let n: Int = s.parse_int()?;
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
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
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
