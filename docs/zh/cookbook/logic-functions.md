---
title: "反射友好的谓词"
description: "编写求解器可展开的纯函数，以及当谓词超出可反射片段时的处理方法。"
locale: "zh"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/zh/docs/cookbook/logic-functions"
---

# 反射友好的谓词 {#reflection-friendly-predicates}

当精化类型和定理目标能够调用程序里已经定义好的谓词时，它们会变得更加实用。这要求谓词是**可反射的（reflected）**——即被转换为可供求解器展开的 SMT 定义。反射是自动进行的：无需编写任何属性标注。你需要控制的，只是让函数*符合资格*。

该机制、精确的转换片段以及生成的 SMT-LIB 代码均记录在
**[验证 → 精化反射](/zh/docs/verification/refinement-reflection)** 中。
本页侧重于如何编写能够落在可反射范围内的代码。

## 快速开始 {#quick-start}

定义符合 SMT 精化反射条件的纯函数、无上下文谓词，并在运行时直接求值：

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## 符合资格的形式 {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

共四项要求，全部由编译器机械检查：

- **无上下文依赖** —— 不带 `using [...]` 上下文。结果可能依赖注入状态的函数没有固定的语义可供公理化。
- **带参数且有函数体** —— 零参数函数是常量而非可展开的定义，没有函数体的声明也无从展开。
- **可折叠为单个表达式** —— 函数体是单个表达式，或以尾随表达式结尾的代码块，其中的语句仅由顺序 `let` 绑定、对局部变量的普通 `=` 重新赋值、提前返回守卫（`if c { return e; }`）以及迭代次数为常量的 `while` 循环（在受限的语句数与节点数预算内展开）组成。
- **处于受支持片段内** —— 算术运算、64 位整数按位运算（`&`、`|`、`^`）、比较运算、布尔连接词、`if`/`else`、对其他已反射函数的调用、针对无参及带载荷变体的无守卫 `match`、宽化类型转换、记录字段访问、元组/新类型位置访问（`a.0`）、下标索引（`xs[i]`）以及协议/实现方法调用。

声明为 `pure`（且不是 `async`、生成器、`extern` 或 `throws`）、带参数但函数体超出该片段的函数不会被拒绝——它会获得一条不含定义公理的**不透明声明** `(declare-fun f …)`，因此同余性（`f(x) == f(x)`）依然成立，提及它的目标也保持良构，只是函数体不会被展开。非 `pure`、零参数、无函数体或带有上下文的函数则会被完全跳过。这种“静默”正是需要留意的地方。

顺序 `let` 绑定与提前返回守卫会自动折叠进尾随表达式：

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## 面向记录的谓词 {#predicates-over-records}

字段访问支持反射，因此见证（witness）记录的谓词就是一个普通函数：

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

两者都会被反射：第一个通过字段投影实现，第二个则通过该投影加上对第一个函数的调用实现。

## 面向协议接收者的谓词 {#predicates-over-protocol-receivers}

方法调用同样支持反射，包括链式调用——外层调用的接收者类型就是内层调用的返回类型：

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## 组合 {#composing}

可以自由组合；每个已反射的函数都是一个独立定义，在求解器看来，复合函数只是一次函数调用。

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

保持叶子函数足够小巧。如果一个叶子函数落出可反射片段，它的调用者也会一并受影响——见下文。

## 当叶子函数失败时，会报告聚合函数 {#when-a-leaf-fails-the-aggregate-is-reported}

反射注册表对其调用图做闭包处理：如果某个叶子函数不可反射，那么所有调用它的函数也会被一并跳过，因为引用未声明符号的代码块会导致求解器拒绝整个块。警告信息会点名该**叶子函数**：

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

请将其视为指向 `helper` 的线索，而不是对 `chain_predicate` 的否定。只要让叶子函数符合条件，聚合函数便会随之生效。

## 递归 {#recursion}

递归谓词目前**不会**被反射：当前还没有经 `decreases` 检查的递归编码，因此调用自身的函数会保持为未解释符号。因此，递归数据上的结构性性质（例如单向链表的有序性、树的平衡性）需要表达为协议方法或记录字段，并通过它们的投影来进行推理。

当确实需要递归形式的表达时，请保持函数不进行反射，并在消费它的定理上以显式的 `requires` / `ensures` 陈述其保证。这种方式更加诚实：证明义务被放到了读者清晰可见的位置，而不是依赖一次实际上不会发生的展开。

## 当目标无法闭合时 {#when-a-goal-will-not-close}

查看证明器究竟做了什么：

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

追踪输出会列出每个策略（tactic）、它面对的目标、引理是如何实例化的，以及合一失败时的左右两侧。有两种失败从外部看起来一模一样，但内部原因截然相反：一种是谓词从未被反射（目标不受约束），另一种则是前提确实不在假设之中。使用 `VERUM_LOG=debug` 运行可以查看具体是哪一道反射门控跳过了函数或将其声明为不透明符号。

## 常见陷阱 {#pitfalls}

- **运行时函数与逻辑定义是同一个实体。**
  由于反射是自动进行的，并直接读取你编写的函数体，两者绝不会产生漂移——但这也意味着修改一个 `pure fn` 就是在修改一条公理。请将此类修改视为会影响证明的变更。
- **高阶谓词。** 已反射的函数不能接受函数参数；请将其特化。
- **负位置上的无界存在量词。** `!exists x: Int. P(x)` 会要求求解器在所有整数上证明不存在性；请限定搜索范围或提供显式证明。
- **量词下的非线性算术。** 请升级验证策略——有关策略阶梯及各层级的开销，请参阅
  **[渐进式验证](/zh/docs/verification/gradual-verification)**。

## 另请参阅 {#see-also}

- **[验证 → 精化反射](/zh/docs/verification/refinement-reflection)**
  —— 可反射片段、排序（sort）、生成的 SMT-LIB 以及闭包门控。
- **[证明诚实性](/zh/docs/verification/proof-honesty)** —— 判定结果可以声明什么，以及必须如何说明其来源。
- **[proof](/zh/docs/stdlib/proof#refinement-reflection-reflection-vr)** ——
  内部数据类型。
