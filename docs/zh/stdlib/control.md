---
sidebar_position: 4
title: "control（定界延续）"
description: "定界延续 —— shift / reset 项代数。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/control"
canonicalSha256: "cbf9a16d6ecd3a0f"
slug: "/zh/docs/stdlib/control"
---

# `core.control` — 定界延续 {#core-control-delimited-continuations}

通过 `shift` 与 `reset` 表达**定界延续（delimited continuations）**的项代数。

本模块将延续演算暴露为一个数据结构及其归约规则。Verum 自身的并发原语——`async fn`、生成器函数（`fn*`）以及 `Result` 错误阶梯——并不使用一等延续；它们均由编译器直接编译。本模块为你提供的是用于**建模**、**证明性质**或**转换**来自使用 shift/reset 语言（如 OCaml 效应处理器、Scheme 的定界版 `call/cc`、Racket 的定界提示符、F\# 的计算表达式以及各类代数效应系统）代码的能力。

当你希望完成以下工作时，可以使用本模块：

- 从操作语义角度研究定界延续演算。
- 在没有运行时 shift/reset 的情况下，将基于效应处理器的程序转换到 Verum 代码。
- 验证高阶控制流程序的性质。

## 模块结构 {#module-shape}

| 文件              | 内容说明                                               |
|-------------------|--------------------------------------------------------|
| `continuation.vr` | `CcTerm` 代数、智能构造器、谓词、避免变量捕获的替换 |

本模块特意保持精简。这里不包含归约器——Verum 的编译器研究使用 [`verum_types.continuation_calculus`]（Rust crate）作为实际的归约引擎；纯 Verum 垫片层仅提供类型代数。

## 项 {#terms}

```verum
public type CcTerm is
    | Const  { payload: Text }                                       // 原子值
    | Var    { name: Text }                                          // x
    | Lam    { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App    { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset  { inner: Heap<CcTerm> }                                 // reset M
    | Shift  { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` —— 原子值载荷。`Text` 字段是自由格式的标签；该演算对值域是多态的。
- `Var`、`Lam`、`App` —— 标准的 λ-演算核心。
- `Reset` —— **定界符（delimiter）**。对 `reset M` 求值会完整求值 `M`，但 `M` 内部的任何 `shift` 最多只捕获到这一边界为止。
- `Shift` —— **延续捕获**。在 `reset` 内部，`shift k. M` 将外围计算捕获为 `k`（一个延续值），并在绑定 `k` 的环境下求值 `M`。

### 字段形态 {#field-shape}

由于 `CcTerm` 是递归类型，`Lam`、`App`、`Reset` 和 `Shift` 的子项均保存在 `Heap<T>` 中。对于无界树结构的定长表示，堆间接层是不可避免的。

## 智能构造器 {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm                 // 原子常量
public fn cc_var(name: Text) -> CcTerm                      // 自由变量
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm       // λ-抽象
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm            // 函数应用
public fn cc_reset(m: CcTerm) -> CcTerm                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm    // shift k. M
```

请优先使用智能构造器而非原始变体构造器——它们会替你处理 `Heap<T>` 的包装。

## 谓词 {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

如果一个项自身无法继续归约，则它是**值（value）**。在该演算中，只有 `Const` 和 `Lam` 是值。变量、应用、`reset` 和 `shift` 都是可归约式（redex）（或包含可归约式）。

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

## 避免变量捕获的替换 {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

将 `t` 中所有名为 `from` 的**自由**出现替换为 `to`。遵循绑定器的作用域规则——不会在重新绑定了 `from` 的 `Lam` 或 `Shift` 内部进行替换。

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e' = cc_substitute(e, "x", cc_const("hello"));
// e' = λy. "hello" y
```

## 归约规则 {#reduction-rules}

三条规则组成的操作语义：

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (当 V 是值时)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**β-归约**即普通的函数应用。

**reset-value** 表示：一旦定界子计算归约为值，定界符即被移除。

**shift-capture** 是最具特征的规则。`E` 是求值上下文——即严格位于 `shift` 之外但在 `reset` 之内的所有部分。被捕获的延续为 `λx. reset E[x]`：一个当以 `x` 调用时，将 `x` 填回 `E` 的空洞中并重置所得计算的函数，从而使 `E[x]` 内部的下一个 `shift` 绑定到*这个* `reset`，而不是更外层的某个 `reset`。

### 为什么 `shift`/`reset` 如此强大 {#what-makes-shift-reset-powerful}

被捕获的延续是一个**一等值**：

- 它可以被**调用零次**（中止该延续）。
- 它可以被**调用一次**（最常见的情况——类似 `yield` 的行为）。
- 它可以被**调用多次**（非确定性搜索、回溯、协程）。

几乎所有高阶控制结构都可以归约到这三种模式之一。

## 编码控制算子 {#encoding-control-operators}

### `yield`（单次捕获） {#yield-one-shot-capture}

产出一次并随后恢复的生成器：

```verum
// reset ( ... shift k. (yield_value, k) ... )
let producer =
    cc_reset(
        cc_app(
            cc_lam("x", cc_app(cc_var("consume"), cc_var("x"))),
            cc_shift("k", cc_const("yield-value"))
        )
    );
```

归约后，`k` 绑定到被捕获的 `consume _`。生成器产出的值为 `"yield-value"`；以新输入调用 `k` 即可驱动生成器继续向前执行。

### 异常处理（零次捕获） {#exception-handling-zero-shot-capture}

忽略所捕获延续的异常：

```verum
// reset ( ... shift k. handler ... )     (丢弃 k)
let with_exception =
    cc_reset(
        cc_app(
            cc_lam("x", cc_var("use_result")),
            cc_shift("k",
                cc_const("error!")          // 处理器主体忽略 k
            )
        )
    );
```

由于 `k` 未被使用，外围计算被**中止**，并被替换为 `shift` 主体的值。这正是某些语言中 `throw` 和 `try/recover` 去糖后的本质形式。

### 非确定性选择（多次捕获） {#non-deterministic-choice-multi-shot-capture}

```verum
// shift k. (k "left", k "right")
let choice_body =
    cc_shift("k",
        cc_app(
            cc_app(cc_var("pair"),
                   cc_app(cc_var("k"), cc_const("left"))),
            cc_app(cc_var("k"), cc_const("right"))
        )
    );

let non_det = cc_reset(cc_app(cc_var("consume"), choice_body));
```

延续 `k` 被调用了两次。结果是一个二元组，包含该延续在两种可能输入下各自产生的结果——经典的“天使非确定性”（angelic non-determinism）。

## 为什么 Verum 将其作为库而非语言特性提供 {#why-verum-ships-this-as-a-library-not-a-language-feature}

Verum 的设计选择了一组**小而专精**的控制机制：

- `async fn` 用于挂起（去糖为状态机，不使用延续）。
- `fn*` / `async fn*` 用于生成器（迭代器协议，不使用延续）。
- `Result<T, E>` + `?` 用于异常（和类型，不进行栈展开）。
- `panic` + `recover` 用于栈展开（按任务隔离，不进行延续捕获）。

这一技术栈具有**零开销**、**可与 C 互操作**且**可验证**的特点。一等定界延续会引入运行时开销——捕获时需要拷贝调用栈——并增加验证负担。通过将该演算作为纯项代数暴露出来，Verum 既允许你推理基于延续的程序，同时又保持了语言运行时的可预测性。

## 归约引擎 {#reduction-engine}

上述三条已文档化的规则与替换及 α-等价一同作为一个小步归约器随库提供：

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

- `cc_step` 在 `App` 顶层触发 β 规则，在 `Reset` 内部触发值/shift 规则，并在同余位置下继续归约（在 `App` 的函数头和参数之下，以及在 `Reset` 的主体之下）。位于任何 `Reset` 之外的 `Shift` 将处于停滞（stuck）状态——这与定界控制的操作语义相一致。
- shift-capture 规则中被捕获的延续被具体化为 `λx. reset x`，其中 `x` 是一个新鲜变量（其选取确保不会意外遮蔽 `body` 内部的自由变量）。
- `cc_normalise(t, gas)` 在严格的步数预算下将 `cc_step` 运行至不动点，返回 `(final, steps_used)`。`steps_used < gas` 表示已达到范式。
- `cc_alpha_eq` 在对 `Lam` / `Shift` 绑定器进行一致重命名的意义下比较两个项，其采用与 [`cbpv_alpha_eq`](/zh/docs/stdlib/eval) 相同的深度跟踪技术。

```verum
// reset (shift k. k 5) ↦ reset (5 5) … 通过具体化的延续
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## 另请参阅 {#see-also}

- **[异步与并发](/zh/docs/language/async-concurrency)** —— Verum 所采用的挂起机制方案。
- **[`stdlib/eval`](/zh/docs/stdlib/eval)** —— 另一个项归约模块：编译期表达式求值。
- **[`stdlib/logic`](/zh/docs/stdlib/logic)** —— 类型级逻辑，与这一运行时项代数正交。
- 论文：*A Monadic Framework for Delimited Continuations*（Dybvig, Peyton Jones, Sabry）。
