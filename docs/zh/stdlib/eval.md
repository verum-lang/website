---
sidebar_position: 3
title: eval
description: Call-by-push-value（按推值调用）项代数 —— 副作用与求值策略的理论基础。
status: regression-only
locale: "zh"
canonicalId: "stdlib/eval"
canonicalSha256: "37707d28933641dc"
slug: "/zh/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

**Call-by-Push-Value**（CBPV，按推值调用）的项代数 —— 由 Levy 提出的统一框架，介于按值调用（call-by-value）与按名调用（call-by-name）之间。本模块是 [`verum_types.cbpv`](/zh/docs/architecture/crate-map) 中 CBPV 分析核心面向用户的接口；底层的 Rust crate 负责归约，而此 Verum 模块向你提供语法代数。

可使用本模块来：

- 将 CBPV 作为一种演算进行研究。
- 在 CBV 与 CBN 程序之间进行翻译。
- 构建需要规范处理延迟计算（thunked）与强制求值（forced）的中间表示（IR）。
- 验证副作用跟踪翻译的各项性质。

## 为什么选择 CBPV？ {#why-cbpv}

CBPV 将语法划分为**值（values）**和**计算（computations）**：

- **值**是纯的、可复制的且可擦除的。函数、变量、数字字面量、thunk —— 都是值。
- **计算**是可能带有副作用的动作。它**必须**通过序列化来产生一个值，不能被随意复制。

这种划分让副作用与求值策略各得其所。按值调用和按名调用都可以编码为 CBPV：

- CBV = “每个实参都是一个 `return V` 计算”。
- CBN = “每个实参都是一个 `thunk (return V)` 值”。

当你同时关心惰性求值与严格求值时，CBPV 是理想的中间表示。正因如此，Verum 编译器使用它来分析 `pure` 函数、降级（lower）分阶段元编程代码，以及验证 `Async` / `IO` 的分离。

## 模块结构 {#module-shape}

| 文件 | 内容 |
|---|---|
| `cbpv.vr` | `CbpvKind`、`CbpvTerm`、智能构造函数、种类谓词、规范性谓词 |

## 种类 {#kinds}

```verum
public type CbpvKind is Value | Computation;
```

每个 CBPV 项都有唯一的种类。掌握项的种类能够让编译器拒绝诸如直接强制求值一个计算，或者将 thunk 包装的值直接当作计算返回之类的非法结构。

## 项 {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (C)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // C to x. C'     (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // C V            (C)
```

- `Var` —— 变量引用（**值**）。
- `Lam` —— 函数抽象（**计算**）。与普通 λ-演算不同，lambda 是一个计算而非值，因为对其强制求值会运行其函数体。
- `Thunk` —— 挂起的计算，作为值持有。
- `Return` —— 将值提升为一个平凡的计算。
- `SeqTo` —— 顺序组合：运行生产者计算，绑定其返回的值，然后继续执行后续主体。
- `Force` —— 运行一个 thunk。
- `App` —— 将一个函数计算应用到一个值实参上。

## 智能构造函数 {#smart-constructors}

请优先使用这些构造函数而非原始变体构造函数 —— 它们会自动将子项包装在 `Heap<T>` 中：

```verum
public fn cbpv_var(name: Text) -> CbpvTerm
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm
```

## 谓词 {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

返回 `t` 的语法种类。永不失败 —— 每个格式良好的项都有唯一的种类。

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")),      CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

若项处于范式（normal form），则称其为**规范的（canonical）**：包括 `Var`、`Lam`、`Thunk`，以及当其中的 `V` 本身也是规范项时的 `Return(V)`。规范项是观察者无需进一步归约即可检查的值。

```verum
assert(cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## 归约规则 {#reduction-rules}

```
(λx. C) V                     ↦   C[x := V]                         (β)
force (thunk C)               ↦   C                                  (force/thunk)
(return V) to x. C            ↦   C[x := V]                         (bind)
```

这三条规则对纯 CBPV 而言是完备的。引入副作用时会对其进行扩展 —— 真实实现会为 `IO`、`State` 等添加规则；上述纯代数正是 Verum 的 `pure` 检查器所操作的对象。

## 替换与归约接口 {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

- `cbpv_substitute` 具有**捕获避免（capture-avoiding）**语义：当深入到一个会捕获替换项自由变量的绑定器内部时，该绑定器会被 α-重命名为一个新鲜名称。
- `cbpv_step` 在两个分支（`Stepped` / `Normal`）中都会把项返回，从而使迭代无需 `Clone` —— 该 ADT 持有 `Heap<CbpvTerm>` 子节点，所有权会在循环中传递。
- `cbpv_normalise(t, gas)` 在严格的步数预算下驱动小步归约器运行至不动点。返回 `(final_term, steps_used)`；`steps_used < gas` 表示已达到范式，`steps_used == gas` 表示在非终止归约（例如 `ω = thunk (force x)`）上耗尽了预算。
- `cbpv_alpha_eq` 通过跟踪深度的重命名上下文（类似 de Bruijn 层级的方法），在一致重命名绑定变量的意义下比较两个项是否相等。

```verum
let prog   = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                      cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## 实例演练 —— CBV 与 CBN 编码对比 {#worked-example-cbv-vs-cbn-encoding}

考虑表达式 `(λx. x + x) (1 + 2)`。

### CBV 编码（实参是 `return V`） {#cbv-encoding-argument-is-a-return-v}

```verum
// 源码：(λx. x + x) (1 + 2)
// CBV：(1 + 2) to y. (λx. x + x) y

let arg = cbpv_return(/* 已编码的 1 + 2 */);
let fn_ = cbpv_lam("x", /* x + x */);

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_, cbpv_var("y")));
```

实参**先被求值**，然后绑定，最后传入函数。

### CBN 编码（实参是 `thunk (return V)`） {#cbn-encoding-argument-is-a-thunk-return-v}

```verum
// CBN：(λx. (force x) + (force x)) (thunk (return (1 + 2)))

let arg  = cbpv_thunk(cbpv_return(/* 1 + 2 */));
let fn_  = cbpv_lam(
    "x",
    /* cbpv_force(x) + cbpv_force(x) — 使用 x 两次，重新运行 */
);

let program = cbpv_app(fn_, arg);
```

在 CBN 下，实参处于挂起状态；函数体中每次使用 `x` 都会重新强制求值该 thunk —— `1 + 2` 的计算会运行两次。

CBPV 使这两种形态在语法上显式可见。编译器可以选择任一编码 —— 或者通过分析按每次调用决定哪种方式更快。

## Verum 编译器中的用途 {#use-by-the-verum-compiler}

编译器将用户级构造映射为 CBPV 以进行验证：

- `pure fn` 函数体 → 纯 CBPV 计算。
- `async fn` 函数体 → 带有 `IO`/`Async` 副作用的 CBPV 计算。
- `@const expr` → 在编译期求值的 CBPV 计算。
- `fn*` 生成器 yield → 带有可恢复绑定器的 CBPV `SeqTo`。

此映射并未作为用户 API 暴露 —— 本模块正是这些翻译所产生的*项代数*。

## 局限性 {#limitations}

本模块在设计上保持极简：

- 未内置归约器 —— 如需单步归约器，请结合 `cbpv_is_canonical` 与模式匹配自行驱动。
- 不包含类型判断 —— 预期使用时机为类型检查之后（Rust 核心已验证过种类）。
- 不包含效应层 —— Verum 通过从代码推断出的**计算属性**跟踪副作用，既不依赖 CBPV 算子，也不使用代数效应系统。

## 与 `core.control` 的关系 {#relationship-to-core-control}

这两个模块都暴露了用于控制流研究的项代数：

| 模块 | 演算 |
|---|---|
| `core.control` | 定界续延（delimited continuations，shift/reset）。 |
| `core.eval` | 按推值调用（Call-by-push-value，CBPV）。 |

两者是**正交的** —— 各自适用于不同类型的语义研究。CBPV 是单子语义与副作用分析的规范基础；而 shift/reset 则是高表达力控制流（协程、回溯、处理器）的规范基础。

## 另请参阅 {#see-also}

- **[`stdlib/control`](/zh/docs/stdlib/control)** —— 定界续延。
- **[函数 → 修饰符](/zh/docs/language/functions#function-modifiers)** —— `pure` 使用 CBPV 纯片段。
- **[架构 → 编译管线](/zh/docs/architecture/compilation-pipeline)** —— CBPV 在降级过程中的位置。
- 论文：*Call-by-Push-Value: A Subsuming Paradigm*（Paul Blain Levy，2003 年）。
