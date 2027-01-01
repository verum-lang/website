---
sidebar_position: 3
title: eval
description: Call-by-push-value（按推值调用）项代数 —— 计算属性与求值策略的理论基础。
status: partial
status_detail: "core-tests/eval/cbpv 中的解释器一致性测试覆盖了 CbpvTerm 代数、类别（kind）划分、规范值谓词、避免变量捕获的替换、小步归约、带预算的范式化以及 α-等价判断。原生 AOT 一致性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/zh/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

**Call-by-Push-Value**（CBPV，按推值调用）的项代数与小步归约器 —— 由 Levy 提出的统一框架，介于按值调用（call-by-value）与按名调用（call-by-name）之间。本模块是 [`verum_types::cbpv`](/zh/docs/architecture/crate-map) 中 CBPV 分析核心面向用户的镜像，以纯 Verum 提供语法代数、语法类别分类、避免变量捕获的替换、小步归约、带预算的范式化以及 α-等价判断。

可使用本模块来：

- 将 CBPV 作为一种演算进行研究。
- 在 CBV 与 CBN 程序之间进行翻译。
- 构建需要规范处理延迟计算（thunked）与强制求值（forced）的中间表示（IR）。
- 验证求值策略翻译的各项性质。

## 为什么选择 CBPV？ {#why-cbpv}

CBPV 将语法划分为**值（values）**和**计算（computations）**：

- **值**是纯的、可复制的且可擦除的——变量、lambda 与 thunk。
- **计算**是可能带有副作用的动作。它**必须**通过序列化来产生一个值，不能被随意复制。

这种划分让求值策略各得其所。按值调用和按名调用都可以编码为 CBPV：

- CBV = 先通过 `SeqTo` 求值实参，再传入值。
- CBN = 将实参挂起为 `thunk (return V)` 值，并在每个使用点对其 `force`。

当你同时推理惰性求值与严格求值时，CBPV 是理想的中间表示。正因如此，Verum 编译器使用它来分析 `pure` 函数、降级（lower）分阶段元编程代码，以及检查 `Async` / `IO` 的分离。

## 选择求值模型 {#choosing-an-evaluation-model}

| 模型 | 在 `core.eval.cbpv` 中的表示 | 典型用途 |
|---|---|---|
| **按值调用（CBV）** | 通过 `SeqTo` 顺序求值实参，再传入 `CbpvKind.Value` 项 | 及早求值语义与严格 IR 降级 |
| **按名调用（CBN）** | 使用 `Thunk(Return(V))` 挂起实参，并在每个使用点执行 `Force` | 惰性求值语义与非严格翻译证明 |
| **按推值调用（CBPV）** | 显式分离 `CbpvKind.Value` 与 `CbpvKind.Computation` | 统一分析严格/惰性混合、纯度以及分阶段执行 |
| **定界延续** | [`core.control.continuation`](./control.md)（`shift` / `reset`） | 对效应处理器与高阶控制流演算进行建模 |

## 模块结构 {#module-shape}

| 文件 | 内容说明 |
|---|---|
| `cbpv.vr` | `CbpvKind`、`CbpvTerm`、`CbpvStep`、智能构造函数、`cbpv_kind_of`、`cbpv_is_canonical`、`cbpv_occurs_free`、`cbpv_substitute`、`cbpv_step`、`cbpv_normalise`、`cbpv_alpha_eq` |

## 快速开始 {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) 一步归约为 return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. 顺序绑定：(return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## 种类 {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

每个 CBPV 项都有唯一的语法类别（`CbpvKind.Value` 或 `CbpvKind.Computation`）。`CbpvKind` 实现了 `PartialEq`、`Eq`、`Display` 和 `Debug`。

## 项 {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

在 `core.eval.cbpv` 的统一编码中，两种语法类别共用同一个 ADT，并由 `cbpv_kind_of` 分类：

- `Var` —— 变量引用（**值**）。
- `Lam` —— 函数体为计算的 lambda **值**。
- `Thunk` —— 打包为**值**的挂起计算。
- `Return` —— 将值提升为一个平凡的**计算**。
- `SeqTo` —— 顺序组合**计算**：运行生产者，将其返回的值绑定到 `binder`，再继续执行 `body`。
- `Force` —— 运行一个挂起计算（thunk）的**计算**。
- `App` —— 将函数项应用到值实参上的**计算**。

`CbpvTerm` 实现了 `PartialEq`、`Eq`、`Display` 和 `Debug`。`PartialEq` / `Eq` 检查语法相等性；如需判定 α-等价，请使用 `cbpv_alpha_eq`。

## 智能构造函数 {#smart-constructors}

请优先使用这些构造函数而非原始变体构造函数 —— 它们会自动将子项包装在 `Heap<T>` 中：

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## 谓词 {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

返回 `t` 的语法类别。永不失败 —— 每个格式良好的项都有唯一的种类（`Var`、`Lam`、`Thunk` → `CbpvKind.Value`；`Return`、`SeqTo`、`Force`、`App` → `CbpvKind.Computation`）。

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

当 `t` 是**规范值（canonical value）**——具体而言是 `Lam` 或 `Thunk`（而不是未实例化的 `Var`，也不是 `Return`、`SeqTo`、`Force` 或 `App` 等计算节点）——时返回 `true`。

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## 归约规则 {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

这三条规则对纯 CBPV 而言是完备的。`cbpv_step` 会在顶层及同余位置下应用这些规则（在 `Force` 之下、在 `SeqTo` 的生产者之下、在 `App` 的操作数之下以及在 `Return` 之下）。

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

`CbpvStep` 实现了 `PartialEq`、`Eq`、`Display` 和 `Debug`。

- `cbpv_occurs_free` 检查 `name` 是否在 `t` 中自由出现（即未被外层 `Lam.param` 或 `SeqTo.binder` 绑定）。
- `cbpv_substitute` 具有**捕获避免（capture-avoiding）**语义：当深入到一个会捕获替换项自由变量的绑定器内部时，该绑定器会被 α-重命名为一个新鲜名称。
- `cbpv_step` 在两个分支（`Stepped` / `Normal`）中都会把项返回，从而使迭代无需克隆 —— 该 ADT 持有 `Heap<CbpvTerm>` 子节点，所有权会在循环中传递。
- `cbpv_normalise(t, gas)` 在严格的步数预算下驱动小步归约器运行至不动点。返回 `(final_term, steps_used)`；`steps_used < gas` 表示已达到范式，`steps_used == gas` 表示在非终止归约（例如 `ω = thunk (force x)`）上耗尽了预算。
- `cbpv_alpha_eq` 使用并行作用域栈，在一致重命名绑定变量的意义下比较两个项是否相等。

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## 实例演练 —— CBV 与 CBN 编码对比 {#worked-example-cbv-vs-cbn-encoding}

考虑将函数 `f` 应用到实参计算 `arg`。

### CBV 编码（通过 `SeqTo` 先求值 `arg`） {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

实参生产者**先运行**，将其返回的值绑定到 `y`，然后将 `y` 传入 `fn_val`。

### CBN 编码（将 `arg` 挂起为 `Thunk`） {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

在 CBN 下，实参被挂起为一个 thunk；函数体中每次对 `x` 执行 `cbpv_force` 都会重新运行该挂起的计算。

CBPV 使这两种形态在语法上显式可见，从而让各类分析能够统一地检查与转换严格求值和惰性求值。

## Verum 编译器中的用途 {#use-by-the-verum-compiler}

编译器在 `verum_types::cbpv` 中将用户级构造映射为 CBPV 以进行求值顺序分析：

- `pure fn` 函数体 → 纯 CBPV 计算。
- `async fn` 函数体 → 带有 `IO`/`Async` 属性的 CBPV 计算。
- `@const` 表达式 → 在编译期求值的 CBPV 计算。
- `fn*` 生成器 yield → 带有可恢复绑定器的 CBPV `SeqTo`。

编译器的内部降级并未作为用户 API 暴露 —— 本模块提供与之匹配的用户空间项代数与归约器。

## 局限性 {#limitations}

本模块在设计上保持专注：

- 不包含静态种类/类型判断检查器 —— `cbpv_kind_of` 对单个节点进行分类，而完整的种类与类型验证位于 `verum_types::cbpv`。
- 不包含代数效应层 —— Verum 通过从代码推断出的**计算属性**跟踪副作用，既不依赖 CBPV 效应算子，也不使用代数效应系统。

## 与 `core.control` 的关系 {#relationship-to-core-control}

这两个模块都暴露了用于控制流与求值研究的项代数和小步归约器：

| 模块 | 演算 |
|---|---|
| `core.control` | 定界延续（`shift`/`reset`）。 |
| `core.eval` | 按推值调用（Call-by-push-value，CBPV）。 |

两者是**正交的** —— 各自适用于不同类型的语义研究。CBPV 是单子语义与求值顺序分析的规范基础；而 shift/reset 则是高表达力定界控制（协程、回溯、处理器）的规范基础。

## 状态 {#status}

| 文件 | 状态 | 一致性套件 |
| --- | --- | --- |
| `mod.vr` | **partial** | —（伞形重导出） |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## 另请参阅 {#see-also}

- **[`stdlib/control`](/zh/docs/stdlib/control)** —— 定界延续。
- **[函数 → 修饰符](/zh/docs/language/functions#function-modifiers)** —— `pure` 使用 CBPV 纯片段。
- **[架构 → 编译管线](/zh/docs/architecture/compilation-pipeline)** —— CBPV 在降级过程中的位置。
- 论文：*Call-by-Push-Value: A Subsuming Paradigm*（Paul Blain Levy，2003 年）。
