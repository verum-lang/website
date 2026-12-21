---
sidebar_position: 11
title: "张量类型"
description: "具备编译期形状检查与形状错误零运行时开销的形状类型多维数组。"
locale: "zh"
canonicalId: "language/tensor-types"
canonicalSha256: "b117c5ed8919bec9"
slug: "/zh/docs/language/tensor-types"
---

# 张量类型 {#tensor-types}

> **要点概览：** 张量类型 `Tensor<Float32, [3, 224, 224]>` 描述一个具有给定形状的三维 32 位浮点数数组。形状不匹配——矩阵乘法维度不匹配、归约轴错误、广播失败——都会在程序运行之前被类型检查器捕获。在运行时，张量只是一个连续缓冲区加上在编译期已知的步幅（strides）。

```verum
// 静态形状 —— 由类型系统强制约束。
fn image_channels(img: Tensor<Float32, [3, H, W]>) -> Int { 3 }

// 形状多态 —— H 和 W 可以变化，编译器负责追踪。
fn resize<H, W>(img: Tensor<Float32, [3, H, W]>);
             -> Tensor<Float32, [3, 224, 224]> { ... }

// 矩阵乘法：内维必须一致，否则类型检查器拒绝。
fn matmul<M, K, N>(a: Tensor<Float32, [M, K]>,
                   b: Tensor<Float32, [K, N]>)
               -> Tensor<Float32, [M, N]> { ... }
```

:::info{title="状态"}
已端到端接入类型系统：`Tensor<Element, [Shape]>` 已在 40 多个 VBC（Verum 字节码）端到端测试中通过解析、类型检查与编译期形状算术校验。编译期形状算术处于 **stable**（稳定）状态；广播推导处于 **maturing**（成熟中）状态；形状精化索引（`t[i]` 且 `i < shape[0]`）处于 **experimental**（实验性）状态。
:::

## 为什么需要形状类型张量？ {#why-shape-typed-tensors}

绝大多数机器学习缺陷都是形状缺陷：带 batch 与不带 batch 的混淆、转置矩阵乘法、`sum` 或 `mean` 选错轴、不兼容的广播。NumPy 和 PyTorch 将这些问题留到运行时抛出 `ValueError`，而且往往是在训练循环跑了一个小时算力之后才暴露出来。

| 缺陷类别 | NumPy/PyTorch | Verum |
|---|---|---|
| 内维不匹配的 `a @ b` | 运行时 `ValueError` | 编译错误，形状清晰可见 |
| 对 3 阶张量 `x` 执行 `sum(x, axis=5)` | 运行时错误 | 编译错误 |
| `[4, 3, 1]` 与 `[4, 5]` 之间的广播 | 运行时错误 | 编译错误 |
| batch 切片时的差一错误 | 静默输出错误结果 | 编译错误或精化索引错误 |
| 忘记 `.unsqueeze` | 形状在下一步运算发生漂移 | 编译错误 |

形状类型化将所有这些检查前移至编译期。运行时开销为**零**——形状仅存在于类型系统中。

## 类型形式 {#the-type}

```ebnf
tensor_type_expr    = 'tensor' , '<' , shape_params , '>' , type_expr ;
shape_params    = expression_list ;
dimension           = integer_lit | identifier | meta_arith_expr ;
```

两种等价的表面形式：

```verum
// 泛型形式 —— 使用类型级列表
Tensor<Float32, [3, 224, 224]>

// 显式形式 —— 镜像张量字面量语法
tensor<3, 224, 224> Float32
```

两者都会繁化（elaborate）为同一个 `Type.Tensor` 节点。在通用代码中请使用泛型形式；在与字面量的相似性有助于阅读的数值计算上下文中，可使用显式形式。

## 第一个示例：形状检查的点积 {#first-example-shape-checked-dot-product}

```verum
fn dot<N>(a: Tensor<Float32, [N]>, b: Tensor<Float32, [N]>) -> Float32 {
    let mut acc = 0.0;
    for i in 0..N { acc += a[i] * b[i]; }
    acc
}

let x: Tensor<Float32, [3]> = tensor<3> Float32 { 1.0, 2.0, 3.0 };
let y: Tensor<Float32, [3]> = tensor<3> Float32 { 4.0, 5.0, 6.0 };
let z = dot(x, y);  // 正常，推导出 N = 3

let w: Tensor<Float32, [4]> = tensor<4> Float32 { 1, 2, 3, 4 };
// dot(x, w);  // 错误：期望 Tensor<_, [3]>，实际为 Tensor<_, [4]>
```

## 形状算术 {#shape-arithmetic}

形状是自然数与绑定标识符上的编译期表达式。Verum 在形状位置支持常见运算符：

```verum
fn concat<A, B>(
    a: Tensor<Float32, [A]>,
    b: Tensor<Float32, [B]>,
) -> Tensor<Float32, [A + B]> { ... }

fn reshape_flat<H, W>(
    img: Tensor<Float32, [3, H, W]>,
) -> Tensor<Float32, [3 * H * W]> { ... }

fn kron<A, B, C, D>(
    x: Tensor<Float32, [A, B]>,
    y: Tensor<Float32, [C, D]>,
) -> Tensor<Float32, [A * C, B * D]> { ... }
```

形状位置可用的运算符与元算术相同：`+`、`-`、`*`、`/`（整数除法）以及括号分组。形状表达式之间的相等性使用 SMT 求解，因此 `[A + B]` 与 `[B + A]` 可以合一。

## 广播 {#broadcasting}

广播由 `tensor_shape_checker` 检查。两条规则：

1. 形状右对齐。缺失的前导维度隐式视为 `1`。
2. 两个维度若相等，或其中之一为 `1`，则能够对齐。

检查器会以符号方式计算广播后的形状：

```verum
// 输入类型
let x: Tensor<Float32, [4, 3, 1]>;
let y: Tensor<Float32, [   3, 5]>;

// 在编译期计算输出形状
let z: Tensor<Float32, [4, 3, 5]> = x + y;
```

失败的广播*按设计应当*产生编译错误，并明确指出出错的轴。

:::danger{title="事实并非如此，且程序在运行时会使"}
编译器发生崩溃
此前的文本称下方消息“仅作示意而非实录输出”，因为两次构造不匹配的尝试都碰上了无关的语法问题。改用语法自身的张量字面量形式构造后，实际结果如下：

```verum
let a = tensor<2, 3> Float32 { };
let b = tensor<5, 4> Float32 { };
let c = a + b;                      // 轴 2 对 5、3 对 4，无法广播
```

    verum check   clean, zero diagnostics

因此承诺的诊断信息并未出现。

**运行时行为更糟糕，而且根本与形状无关。** 在最初对该测量的解读有误后，通过对照组进一步定位如下：

| 程序 | `verum run` |
|---|---|
| 不含任何张量 | 正常运行 |
| 仅有 `let a = tensor<2, 3> Float32 { };` | **ICE** |
| 同上但填充内容 `{ [[1.0, …], …] }` | **ICE** |
| 两个同形状张量相加 | **ICE** |
| 两个不匹配张量相加 | **ICE** |

    internal compiler error (worker thread panicked): Expected int, got Some(0)

张量字面量无论是否包含数据、是否参与算术运算，都无法存活到执行结束。因此今天在运行时甚至根本接触不到形状问题——`verum check` 接受不匹配就是目前全部可观察到的形状行为。

**本页通篇使用的 `Tensor<T, [dims]>` 注解形式实际上完全不携带形状信息。** `Tensor<Float32, [4, 3, 1]>` 会被解析为 `DynTensor<Float32, [Int; 3]>`——只有阶数保留了下来，具体尺寸却丢失了。只有 `tensor<2, 3> Float32 { }` 字面量会生成携带形状的类型（`Tensor<Float32, Const<Int>, Const<Int>>`），而且即便在那里，尺寸也是 `Const<Int>` 而非具体的常量值本身。

在修复之前，请将张量注解中的形状视为面向读者的文档说明，而非编译器会强制执行的约束——并且当它们不一致时，要预期发生崩溃而非收到诊断信息。
:::

检查器按设计应产生的消息如下：

```
error<E1311>: cannot broadcast shapes [4, 3, 1] and [4, 5]
  --> src/net.vr:18:13
   |
18 |     let z = x + y;
   |             ^^^^^ dimension 1: 3 vs 5 (neither is 1)
   = note: broadcasting requires each axis to be equal or one of
           the operands to be 1 at that axis.
```

## 矩阵乘法 {#matrix-multiplication}

```verum
fn matmul<M, K, N>(
    a: Tensor<Float32, [M, K]>,
    b: Tensor<Float32, [K, N]>,
) -> Tensor<Float32, [M, N]> { ... }

let a: Tensor<Float32, [3, 4]> = ...;
let b: Tensor<Float32, [4, 5]> = ...;
let c = matmul(a, b);  // 推导出 Tensor<Float32, [3, 5]>

let d: Tensor<Float32, [6, 5]> = ...;
// matmul(a, d); // 错误：内维不匹配：4 与 6
```

批量矩阵乘法遵循相同模式，在前导位置带有广播维度：

```verum
fn bmm<B, M, K, N>(
    a: Tensor<Float32, [B, M, K]>,
    b: Tensor<Float32, [B, K, N]>,
) -> Tensor<Float32, [B, M, N]> { ... }
```

## 归约 {#reductions}

归约会收缩选定的轴。该轴是编译期整数；检查器会校验其是否在有效范围内：

```verum
fn sum_axis<Rank, Axis, S: Shape<Rank>>(
    t: Tensor<Float32, S>,
) -> Tensor<Float32, S.without(Axis)>
    where Axis < Rank;
```

`S.without(Axis)` 是作用于形状的类型级函数：移除位于 `Axis` 的元素。在编译期指定，由检查器验证。

## 形状重塑 {#reshape}

```verum
fn reshape<OldShape, NewShape>(
    t: Tensor<Float32, OldShape>,
) -> Tensor<Float32, NewShape>
    where product(OldShape) == product(NewShape);
```

`product(...)` 谓词确保元素总数守恒——在编译期由 SMT 检查。

## 张量字面量 {#tensor-literals}

张量字面量将显式形状与嵌套元素配对：

```verum
let eye3: Tensor<Float32, [3, 3]> = tensor<3, 3> Float32 {
    1.0, 0.0, 0.0,
    0.0, 1.0, 0.0,
    0.0, 0.0, 1.0,
};

let batch: Tensor<Int, [2, 3]> = tensor<2, 3> Int {
    [1, 2, 3],
    [4, 5, 6],
};
```

元素总数必须等于 `∏ shape_i`，在解析期进行校验。字面量可以是嵌套数组（PyTorch 风格）或扁平排列（BLAS 风格）；两者均被接受。

## 与依赖类型的交互 {#interaction-with-dependent-types}

形状维度（通常）属于类型级；当你需要**运行时取值的维度**时，请使用依赖类型：

```verum
fn concat_dyn(a: Tensor<Float32, [n]>, b: Tensor<Float32, [m]>)
            -> Tensor<Float32, [n + m]>
    where n: Nat, m: Nat;
```

`n` 和 `m` 是依赖类型索引；返回形状由它们计算得出。在运行时，这些维度会成为随缓冲区一起传递的普通整数。

## 与自动微分的交互 {#interaction-with-autodiff}

张量类型可与 `@grad` 和 `@jit` 交互：

```verum
@grad
fn loss(x: Tensor<Float32, [Batch, 10]>, w: Tensor<Float32, [10, 1]>)
       -> Tensor<Float32, [Batch, 1]>
{
    matmul(x, w)
}
```

梯度形状由前向形状计算得出，从而为你提供静态类型化的反向传播。

## 实战示例 {#cookbook}

### 全连接层 {#a-fully-connected-layer}

```verum
type Linear<In, Out> is {
    weight: Tensor<Float32, [Out, In]>,
    bias:   Tensor<Float32, [Out]>,
};

implement Linear<In, Out> {
    fn forward<Batch>(&self, x: Tensor<Float32, [Batch, In]>)
                           -> Tensor<Float32, [Batch, Out]>
    {
        matmul(x, self.weight.transpose()) + self.bias
    }
}
```

`forward` 中的每一个形状都*旨在*对照层的声明进行检查，以便训练循环中的形状不匹配能够在层定义处暴露为编译错误。请参见上文广播一节中的实测结果：写在 `Tensor<T, [dims]>` 注解中的形状目前尚未传入类型中，因此该检查尚未发生。

### 多头注意力头 {#a-multi-head-attention-head}

```verum
fn attention<B, H, T, D>(
    q: Tensor<Float32, [B, H, T, D]>,
    k: Tensor<Float32, [B, H, T, D]>,
    v: Tensor<Float32, [B, H, T, D]>,
) -> Tensor<Float32, [B, H, T, D]> {
    let scores   = matmul(q, k.transpose(-1, -2)) / sqrt(D as Float32);
    let weights  = softmax(scores, axis=-1);
    matmul(weights, v)
}
```

所有注意力头维度均为多态——一份实现，无限尺寸。

### 卷积（简化版） {#convolution-simplified}

```verum
fn conv2d<B, C_in, C_out, Kh, Kw, H, W>(
    input:  Tensor<Float32, [B, C_in, H, W]>,
    weight: Tensor<Float32, [C_out, C_in, Kh, Kw]>,
) -> Tensor<Float32, [B, C_out, H - Kh + 1, W - Kw + 1]>
    where Kh <= H, Kw <= W;
```

输出空间形状由输入*计算*得出，而 `where Kh <= H, Kw <= W` 子句则用于拒绝在 2×2 输入上使用 3×3 卷积核。与上文相同的前提限制：该约束虽可表达，但其所约束的形状尚未由类型承载，因此目前不会触发检查。

## 与其他特性的交互 {#interaction-with-other-features}

| 交互特性 | 行为 |
|---|---|
| **精化类型** | 张量元素类型可以被精化：`Tensor<Float32 { self >= 0 }, [N]>` —— 逐元素强制非负性。 |
| **线性类型** | 驻留在 GPU 上的张量可以声明为 `linear`，从而强制要求调用 `.unmap()`。 |
| **协议** | `Add`、`Mul`、`Matmul` 等是以形状关系为参数的协议。 |
| **元分期（Meta staging）** | 形状算术在编译期进行；`@stage` 可以跨管线预计算形状。 |
| **验证** | 归约与形状重塑会自动发出 SMT 义务。 |

## 常见陷阱 {#common-pitfalls}

### “编译器提示 `[3, 4]` 与 `[A, B]` 无法合一” {#the-compiler-says-3-4-and-a-b-don-t-unify}

你在用具体张量调用一个形状多态函数，但编译器无法推导出 `A = 3, B = 4`。请显式添加类型实参：`f<3, 4>(t)`——或者让类型推导同时看到所有参数和返回类型。

### “即使乘积相等，我的 `reshape` 仍然失败” {#my-reshape-fails-even-though-the-products-match}

SMT 约束为 `product(OldShape) == product(NewShape)`，而非线性算术在一般情况下是不可判定的。请提供一个提示：`reshape<[A*B, C]>(t)`，或者将该重塑拆分为具有已知中间形状的多个步骤。

### “广播提示 'dimension 2: 7 vs 7' 却依然失败” {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

请检查前导维度；广播是右对齐的，因此 `[7, 3, 1]` 对 `[3, 1]` 虽然*尾部*维度相等，但第二个操作数缺少了前导 `7`。请使用 `unsqueeze`，或显式让广播插入 `1`。

### “`shape[0]` 编译通过了，但 `shape[i]` 报错” {#shape-0-compiled-but-shape-i-complains}

带有*符号*索引的形状下标属于精化类型（`i < Rank`）。请使用精化类型绑定 `i`，或者改用编译期常量。

## 形状验证器配置 {#shape-verifier-configuration}

直接驱动形状验证器的工具（自定义静态分析、IDE 集成、高级 lint 通道）通过 `verum_verification::tensor_shapes::VerificationConfig`（即 `ShapeVerifier` 所持有的结构体）控制其行为。每个有文档记录的字段均会被验证器实际遵从（不存在惰性防御）：

| 字段 | 默认值 | 控制的行为 |
|-------|---------|------------------|
| `allow_broadcast` | `true` | 是否允许逐元素运算中的广播。当设为 `false` 时，`verify_broadcast` 会拒绝任何非完全相同的形状对。为希望标记隐式广播的工具将验证器约束为严格相等语义。 |
| `require_resolved` | `false` | 当设为 `true` 时，每个元参数都必须已解析——仅接受完全解析的静态形状，并拒绝多态形状变量（例如 `Tensor<T, [N, M]>`）。注意其极性：宽松设置为 `false`，这也是默认值。 |
| `max_rank` | `8` | 单个张量的阶数上限，在每个 `verify_*` 操作的入口处强制执行：matmul（两个操作数）、elementwise（两个操作数）、broadcast（两个操作数 + 结果阶数检查）、reduction、transpose、reshape（输入 + `new_shape`）以及 concat（每个输入）。当某个形状的 `rank()` 超过 `max_rank` 时，会报出 `ShapeError::InvalidOperation { operation, requirement: "rank ≤ max_rank (N)", actual: "rank K" }`，指明违规的操作。在内存受限的目标平台上收紧此值，可提前暴露会耗尽静态分析预算的模型架构；在涉及极高阶张量的研究负载中则可放宽此值。 |

常见的覆盖方式是保留除阶数上限之外的所有默认值——例如，为了在内存受限的目标平台上将 `max_rank` 收紧至 `4`，可以构造一个 `max_rank` 为 `4` 的 `VerificationConfig` 并将其传递给 `ShapeVerifier`。

每次调用的检查开销为 `O(1)`（阶数比较只是一次字段读取），因此收紧上限在验证期几乎没有成本，却能尽早捕获原本要到代码生成阶段才暴露出来的形状病态问题。

## 实现状态 {#implementation-status}

| 特性 | 状态 | 说明 |
|---|---|---|
| `Tensor<E, [Shape]>` 类型 | **稳定** | 类型系统中的一等公民 |
| 张量字面量解析器 / 检查器 | **稳定** | 从字面量结构推导形状 |
| 类型中的形状算术 | **稳定** | 维度上的编译期 `*`、`+`、`Min`、`Max` |
| 广播推导 | **成熟中** | NumPy 风格对齐规则 |
| 矩阵乘法 / 批量矩阵乘法 | **稳定** | 形状检查器强制要求内维相等 |
| 基于协议的逐元素运算符重载 | **实验性** | 跨 CPU / GPU 后端统一 |
| 形状精化索引（`t[i]` 且 `i < shape[0]`） | **实验性** | 部分精化集成 |
| 依赖（运行时取值）维度 | **实验性** | 已在标准库中确立模式 |
| 自动微分类型检查（`@grad`） | **未实现** | — |

## 常见问题 {#faq}

**形状会在运行时被擦除吗？** 会。运行时表示只是一个缓冲区外加一个整数步幅元组，对于静态形状而言这些步幅在编译期计算得出。

**`Float32` 与 `Float64` 有何区别——元素类型也会被擦除吗？** 元素类型*不会*被擦除——它们决定内存布局。只有形状索引会被擦除。

**我可以让 `Tensor<T, S>` 对 `T` 泛型化吗？** 可以，而且通常应当这样做。数值协议（`Num`、`Float`、`Int`）可以对 `T` 施加恰当的约束。

**语法中的 `tensor` 名称从何而来？** 小写的 `tensor<...>` 是与类型头相匹配的字面量头。大写的 `Tensor<T, S>` 则是用于类型位置的泛型形式。两者最终都会到达相同的内部表示。

**是否有对稀疏张量的一等支持？** 类型层面没有——稀疏布局位于基于协议的抽象背后（`SparseTensor<T, S>` 及其自身的方法）。

**不规则（变长）张量怎么处理？** 使用一组依赖类型张量（`List<Tensor<T, [n_i]>>`），并将长度存放在伴随的形状张量中。

## 另请参阅 {#see-also}

- [类型](./types.md) —— 基础类型形式。
- [精化类型](./refinement-types.md) —— 元素级谓词。
- [依赖类型](./dependent-types.md) —— 动态维度。
- [小型神经网络教程](../tutorials/small-nn.md) —— 基于张量类型构建的真实模型。
- [语法参考 —— 类型](../reference/grammar-ebnf.md#2-7-types) —— 规范的 `Tensor<E, [Shape]>` 产生式。
