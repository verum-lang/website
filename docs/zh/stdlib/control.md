---
sidebar_position: 4
title: "control（定界延续）"
description: "定界延续 —— shift / reset 项代数。"
status: partial
status_detail: "core-tests/control/continuation 中的解释器一致性测试覆盖了 CcTerm 构造、自由变量分析、避免变量捕获的替换、小步归约、带预算的范式化以及 α-等价判断。跨一般求值上下文的 shift 提升与原生 AOT 一致性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/zh/docs/stdlib/control"
---

# `core.control` — 定界延续 {#core-control-delimited-continuations}

通过 `shift` 与 `reset` 表达**定界延续（delimited continuations）**的项代数与小步归约器。

本模块将延续演算暴露为一个数据结构，同时提供自由变量分析、避免变量捕获的替换、小步归约、带预算的范式化以及 α-等价判断。Verum 自身的并发原语——`async fn`、生成器函数（`fn*`）以及 `Result` 错误阶梯——并不使用一等延续；它们均由编译器直接编译。本模块为你提供的是用于**建模**、**证明性质**或**转换**来自使用 shift/reset 语言（如 OCaml 效应处理器、Scheme 的定界版 `call/cc`、Racket 的定界提示符、F\# 的计算表达式以及各类代数效应系统）代码的能力。

当你希望完成以下工作时，可以使用本模块：

- 从操作语义角度研究定界延续演算。
- 在没有运行时 shift/reset 的情况下，将基于效应处理器的程序转换到 Verum 代码。
- 验证高阶控制流程序的性质。

## 选择控制流机制 {#choosing-a-control-flow-mechanism}

| 需求 | 使用 | 原因 |
|---|---|---|
| 可恢复错误与提前返回 | `Result<T, E>` + `?`（[`core.base`](./base.md)） | 直接编译，零延续分配 |
| 协作式并发与结构化取消 | `async fn` + `Nursery`（[`core.async`](./async.md)） | 与执行器集成的状态机降级 |
| 惰性拉取流与协程 | 生成器函数（`fn*`）+ `Iterator` | 直接状态机降级，零堆捕获 |
| 对 `shift` / `reset` 演算进行建模、证明或转换 | `core.control.continuation` | 纯 Verum `CcTerm` AST、避免变量捕获的替换以及带预算的小步归约器 |

## 模块结构 {#module-shape}

| 文件 | 内容说明 |
|---|---|
| `continuation.vr` | `CcTerm`、`CcStep`、智能构造器、`cc_is_value`、`cc_occurs_free`、`cc_substitute`、`cc_step`、`cc_normalise`、`cc_alpha_eq` |

`core.control.continuation` 是编译器 `verum_types::continuation_calculus` 分析核心的源码级镜像，以纯 Verum 同时提供项代数与可执行的小步归约器。

## 快速开始 {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. 在 reset 内部归约 β-可归约式：reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. 单次 shift 捕获：reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## 项 {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // 原子值
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` —— 原子值载荷。`Text` 字段是自由格式的标签；该演算对值域是多态的。
- `Var`、`Lam`、`App` —— 标准的 λ-演算核心。
- `Reset` —— **定界符（delimiter）**。对 `reset M` 求值会完整求值 `M`，且 `M` 内部的任何 `shift` 最多只捕获到这一边界为止。
- `Shift` —— **延续捕获**。在 `reset` 内部，`shift k. M` 将外围计算捕获为 `k`（一个延续值），并在绑定 `k` 的环境下求值 `M`。

`CcTerm` 实现了 `PartialEq`、`Eq`、`Display` 和 `Debug`。`PartialEq` / `Eq` 检查的是语法相等性（`λx. x` 与 `λy. y` 会被判定为不相等）；如需判定 α-等价，请使用 `cc_alpha_eq`。

### 字段形态 {#field-shape}

由于 `CcTerm` 是递归类型，`Lam`、`App`、`Reset` 和 `Shift` 的子项均保存在 `Heap<T>` 中。堆间接层为无界语法树提供了定长表示。

## 智能构造器 {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // 原子常量
public fn cc_var(name: Text) -> CcTerm;                      // 自由变量
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-抽象
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // 函数应用
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

请使用智能构造器而非原始变体字面量：`CcTerm` 各变体的所有字段在 `core.control.continuation` 中均为模块私有，且智能构造器会替你处理 `Heap<T>` 的包装。

## 谓词 {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

如果一个项自身无法继续归约，则它是**值（value）**。在该演算中，只有 `Const` 和 `Lam` 是值。变量、应用、`reset` 和 `shift` 都不是值。

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

当 `name` 在 `t` 中自由出现（即未被外层同名的 `Lam` 或 `Shift` 绑定）时返回 `true`。避免变量捕获的替换在内部使用该函数来决定何时需要执行 α-重命名。

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## 避免变量捕获的替换 {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

将 `t` 中名为 `from` 的变量的每一处**自由**出现替换为 `to`。遵循绑定器的作用域规则——跳过重新绑定了 `from` 的 `Lam` 或 `Shift` 下的被遮蔽子项，并对任何可能捕获 `to` 中自由变量的绑定器执行 α-重命名。

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## 归约规则 {#reduction-rules}

shift/reset 的三条规则操作语义：

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (当 V 是值时)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**β-归约**即普通的函数应用。

**reset-value** 表示：一旦定界子计算归约为值，定界符即被移除。

**shift-capture** 是最具特征的规则。`E` 是求值上下文——即严格位于 `shift` 之外但在 `reset` 之内的所有部分。被捕获的延续为 `λx. reset E[x]`：一个当以 `x` 调用时，将 `x` 填回 `E` 的空洞中并重置所得计算的函数，从而使 `E[x]` 内部的任何后续 `shift` 绑定到*这个* `reset`，而不是更外层的某个 `reset`。在 `cc_step` 中，即时提示符（immediate-prompt）规则按 `reset (shift k. M) ↦ reset (M[k := λx. reset x])` 触发。

### 为什么 `shift`/`reset` 如此强大 {#what-makes-shift-reset-powerful}

被捕获的延续是一个**一等值**：

- 它可以被**调用零次**（中止该延续）。
- 它可以被**调用一次**（最常见的情况——类似 `yield` 的行为）。
- 它可以被**调用多次**（非确定性搜索、回溯、协程）。

几乎所有高阶控制结构都可以归约到这三种模式之一。

## 编码控制算子 {#encoding-control-operators}

以下三种模式展示了项代数中标准的 shift/reset 编码方式。请注意，`cc_step` 的小步归约器当前仅直接在 `Reset` 下触发 shift 捕获（`reset (shift k. M) ↦ reset (M[k := λx. reset x])`）并对 `App(Lam, arg)` 执行按名调用（call-by-name）β-归约，而不会跨越任意外围求值上下文 `E[...]` 提升 `shift`。

### `yield`（单次捕获） {#yield-one-shot-capture}

在 `reset` 之下直接使用 `shift` 的项会调用一次 `k` 以携带产出的值恢复执行：

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

在 `cc_normalise(producer, 100)` 下，`k` 被绑定到 `λx. reset x`，该项干净地归约为 `cc_const("yield-value")`。

### 异常处理（零次捕获） {#exception-handling-zero-shot-capture}

会中止计算的 `shift` 忽略所捕获的延续 `k`：

```verum
// reset (shift k. "error!")   (主体忽略 k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

由于 `k` 未被使用，被捕获的延续会被丢弃，且 `cc_normalise(with_exception, 100)` 直接归约为 `cc_const("error!")`。

### 非确定性选择（多次捕获） {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

延续 `k` 在 `shift` 主体内被调用两次，将两个分支（`k "left"` 与 `k "right"`）归约为 `pair` 的参数。

## 为什么 Verum 将其作为库而非语言特性提供 {#why-verum-ships-this-as-a-library-not-a-language-feature}

Verum 的设计选择了一组**小而专精**的控制机制：

- `async fn` 用于挂起（去糖为状态机，不使用延续）。
- `fn*` / `async fn*` 用于生成器（迭代器协议，不使用延续）。
- `Result<T, E>` + `?` 用于可恢复错误（和类型，不进行栈展开）。
- `panic` + `recover` 用于栈展开（按任务隔离，不进行延续捕获）。

这一技术栈具有**零开销**、**可与 C 互操作**且**可验证**的特点。一等定界延续会引入运行时开销——捕获时需要拷贝调用栈——并增加验证负担。通过将该演算作为纯项代数和归约器暴露出来，Verum 既允许你推理基于延续的程序，同时又保持了语言运行时的可预测性。

## 归约引擎 {#reduction-engine}

上述三条归约规则与自由变量分析、替换及 α-等价一同作为一个小步归约器随库提供：

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` 同样实现了 `PartialEq`、`Eq`、`Display` 和 `Debug`。

- `cc_step` 在 `App` 顶层触发 β 规则，在 `Reset` 内部触发值规则与即时 `Shift` 规则，并在同余位置下继续归约（在 `App` 的函数头和参数之下，以及在 `Reset` 的主体之下）。位于任何 `Reset` 之外的 `Shift` 将处于停滞（stuck）状态——这与定界控制的操作语义相一致。
- 即时 shift 规则中被捕获的延续被具体化为 `λx. reset x`，其中 `x` 是一个新鲜变量（其选取确保不会遮蔽 `body` 内部的自由变量）。
- `cc_normalise(t, gas)` 在严格的步数预算下将归约运行至不动点，返回 `(final, steps_used)`。`steps_used < gas` 保证已达到范式（恰好在第 `gas` 步达到范式时返回 `steps_used == gas`）。
- `cc_alpha_eq` 在对 `Lam` / `Shift` 绑定器进行一致重命名的意义下比较两个项，其采用与 [`cbpv_alpha_eq`](/zh/docs/stdlib/eval) 类似的作用域跟踪并行遍历方法。

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## 状态 {#status}

| 文件 | 状态 | 一致性套件 |
| --- | --- | --- |
| `mod.vr` | **partial** | —（伞形重导出） |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## 另请参阅 {#see-also}

- **[异步与并发](/zh/docs/language/async-concurrency)** —— Verum 所采用的挂起机制方案。
- **[`stdlib/eval`](/zh/docs/stdlib/eval)** —— 按推值调用（Call-by-Push-Value）项代数与小步归约器。
- **[`stdlib/logic`](/zh/docs/stdlib/logic)** —— 类型级逻辑，与这一控制代数正交。
- 论文：*A Monadic Framework for Delimited Continuations*（Dybvig, Peyton Jones, Sabry）。
