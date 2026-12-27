---
sidebar_position: 11
title: "张量类型"
description: CPU 张量字面量、形状推断与逐元素运算的早期诊断。
locale: "zh"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/zh/docs/language/tensor-types"
---

# 张量类型 {#tensor-types}

在 CPU 上创建两行三列的张量时，在数值前写上 `tensor<2,3> Float32`。

## 为什么需要形状类型张量？ {#why-shape-typed-tensors}

编译器通过 `let` 绑定跟踪形状，并指出轴尺寸不兼容的表达式。

## 类型形式 {#the-type}

形状 `[2,3]` 的秩为 2。字面量最多有 8 个轴。请从 `Float32`、`Float64` 和 `Float` 中选择两个操作数共用的元素类型。

## 第一个示例：形状检查的点积 {#first-example-shape-checked-dot-product}

将每行与权重逐元素相乘。第二行的起始线性索引为 3。若乘积之和符合 `4 + 10 + 18 = 32`，程序返回 0。

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## 张量运算快速参考 {#tensor-ops-reference}

| 运算 | 形状规则 | 示例 | 不匹配时的诊断 |
|---|---|---|---|
| 逐元素 `+`、`-`、`*`、`/` | 右对齐广播；尺寸 `1` 自动扩展 | `[2,3] * [3] → [2,3]` | 存在不兼容且 &gt; 1 的维度尺寸时报错 `E405` |
| 矩阵乘法 | 收缩内部维度 | `[2,3] × [3,4] → [2,4]` | 执行前报告形状不匹配 |
| 轴归约 | 移除被归约的轴 | `[2,3] → [2]` | 轴索引超出秩范围 |
| 形状重塑 | 保留元素总数 | `[2,3] → [6]` | 元素总数不匹配 |
| 零填充字面量 | 空 `{}` 将所有元素初始化为 `0.0` | `tensor<2,3> Float32 {}` | 拒绝秩 &gt; 8 的张量 |

## 形状算术 {#shape-arithmetic}

各轴尺寸相乘得到元素总数。`[2,3]` 和 `[3,2]` 都有六个元素，但轴尺寸不同。

## 广播 {#broadcasting}

`+`、`-`、`*` 和 `/` 从右侧对齐各轴。左侧缺少的轴视为尺寸 1。相等的尺寸可以直接匹配，尺寸 1 则扩展到对方的尺寸。若两个尺寸都大于 1 且不相等，编译器会在运行前报告 `E405`。

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## 矩阵乘法 {#matrix-multiplication}

矩阵乘法会收缩一个轴。示例中的 `*` 将对应元素相乘，保留两个轴。

```text
[2,3] × [3,4] → [2,4]
```

## 归约 {#reductions}

逐行求和得到两个值。示例只读取第二行的三个乘积。

```text
[2,3] → [2]
```

## 形状重塑 {#reshape}

改变形状会保留元素总数。交换轴的尺寸不会自动转置矩阵。

```text
[2,3] → [6]
```

## 张量字面量 {#tensor-literals}

请显式写出浮点数，例如 `1.0`。空初始化器会将张量全部填零。

```text
tensor<2,3> Float32 {}
```

## 与依赖类型的交互 {#interaction-with-dependent-types}

形状推断从具体尺寸开始。含符号维度的等式需要单独证明。

## 与自动微分的交互 {#interaction-with-autodiff}

请单独检查梯度形状。求和可能掩盖选错轴的问题。

## 实战示例 {#cookbook}

以下形状展示了偏置或掩码的作用范围。

### 全连接层 {#a-fully-connected-layer}

将每个输出列的偏置加到四个样本上。

```text
[4,3] + [3] → [4,3]
```

### 多头注意力头 {#a-multi-head-attention-head}

所有批次和注意力头共用一个方形掩码。

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### 卷积（简化版） {#convolution-simplified}

若通道轴位于空间轴之前，为每个通道设置一个偏置，并将各空间轴尺寸设为 1。

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## 与其他特性的交互 {#interaction-with-other-features}

用 `let` 为中间结果命名，以定位形状不匹配的运算。

## 常见陷阱 {#common-pitfalls}

### “编译器提示 `[3, 4]` 与 `[A, B]` 无法合一” {#the-compiler-says-3-4-and-a-b-don-t-unify}

在字面量中指定具体尺寸并分别检查两个操作数。

### “即使乘积相等，我的 `reshape` 仍然失败” {#my-reshape-fails-even-though-the-products-match}

还要检查数据布局和轴的顺序。

### “广播提示 'dimension 2: 7 vs 7' 却依然失败” {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

逐轴比较。这里末轴尺寸相等，首轴尺寸不同。

```text
[2,7] + [3,7] → E405
```

### “`shape[0]` 编译通过了，但 `shape[i]` 报错” {#shape-0-compiled-but-shape-i-complains}

检查计算所得的索引是否大于等于零且小于秩。

## 形状验证器配置 {#shape-verifier-configuration}

将示例保存为 `tensor_example.vr` 并运行 `verum check tensor_example.vr`。将权重改为 `tensor<2> Float32 { 1.0, 2.0 }` 即可看到 `E405`。

## 实现状态 {#implementation-status}

这项检查涵盖 CPU 字面量及其逐元素表达式。类型注解和动态张量各有自己的规则。

## 常见问题 {#faq}

**如何为每行设置权重？** 使用 `[2,1]`。向量 `[2]` 会与三列所在的轴对齐。

## 另请参阅 {#see-also}

- [类型](./types.md)
- [精化类型](./refinement-types.md)
- [依赖类型](./dependent-types.md)
- [小型神经网络教程](../tutorials/small-nn.md)
- [语法参考 —— 类型](../reference/grammar-ebnf.md#2-7-types)
