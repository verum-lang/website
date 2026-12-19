---
title: 形状安全的依赖类型数组
description: 将矩阵/张量形状作为类型——维度不匹配的乘法会产生编译错误。
locale: "zh"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "b654b610e6306176"
slug: "/zh/docs/cookbook/shape-safe"
---

# 形状安全的数组 {#shape-safe-arrays}

依赖类型可以在编译期编码数组形状。经典示例：在无需运行时检查的情况下拒绝形状不兼容的矩阵乘法。

### 静态矩阵类型 {#static-matrix-type}

```verum
mount core.math.tensor.*;

/// 编译期已知形状的 M x N 阶 T 类型矩阵。
type Matrix<const M: Int, const N: Int, T> is Tensor<T, [M, N]>;
```

Verum 的 `Tensor<T, Shape>` 已经在类型中携带了形状信息。`Matrix` 只是更友好的别名。

### 构造 {#construction}

```verum
let a: Matrix<2, 3, Float> = Tensor.from_slice<Float, [2, 3]>(&[
    1.0, 2.0, 3.0,
    4.0, 5.0, 6.0,
]);

let b: Matrix<3, 2, Float> = Tensor.from_slice<Float, [3, 2]>(&[
    7.0,  8.0,
    9.0, 10.0,
    11.0, 12.0,
]);
```

### 带形状推断的乘法 {#multiplication-with-shape-inference}

```verum
/// 矩阵乘法：(M x K) × (K x N) -> (M x N)
fn matmul<const M: Int, const K: Int, const N: Int>(
    a: &Matrix<M, K, Float>,
    b: &Matrix<K, N, Float>,
) -> Matrix<M, N, Float> {
    a.matmul(b)      // 标准库张量运算；形状在编译期证明
}

let c = matmul(&a, &b);          // c: Matrix<2, 2, Float>
```

尝试调用 `matmul(&a, &a)`——这预期会在编译期因形状不匹配而被拒绝。本页原先附带的报错输出记录已被移除而非修正：今天在本站其他位置核查到的每一份 `error[V####]: ... --> file:line:col` 格式的输出记录在形式上都是编造的（真实的 `verum verify` 输出是按函数报告并附带原始反例，而非带源码行号锚点的诊断信息——参见[工具链 → LSP](/zh/docs/tooling/lsp#diagnostics) 中截取的真实示例），而在发现该问题模式之前，此处具体示例尚未经过独立复现。

该错误发生在**编译期**，不需要编写测试来覆盖。

### 对形状维度施加精化约束 {#refinement-on-shape-dimensions}

```verum
/// 阶数为 N 的方阵。
type SquareMatrix<const N: Int, T> is Matrix<N, N, T>
    where N > 0;

fn determinant<const N: Int { self > 0 }>(m: &SquareMatrix<N, Float>) -> Float {
    // 形状为 [N, N]；可安全地进行 LU 分解。
    m.det()
}
```

### 带形状约束的广播 {#broadcasting-with-shape-constraints}

```verum
/// 带广播的逐元素加法。
fn add_broadcast<const M: Int, const N: Int>(
    a: &Matrix<M, N, Float>,
    b: &Tensor<Float, [N]>,          // 行向量
) -> Matrix<M, N, Float> {
    a + b.broadcast<[M, N]>()
}
```

`broadcast<shape![M, N]>()` 调用会告知编译器目标形状；如果源形状无法广播到目标形状，就会产生编译错误。

### 拼接 {#concatenation}

```verum
/// 按行堆叠两个矩阵。
fn vstack<const M1: Int, const M2: Int, const N: Int>(
    a: &Matrix<M1, N, Float>,
    b: &Matrix<M2, N, Float>,
) -> Matrix<M1 + M2, N, Float> {
    concat(&[a, b], axis = 0)
}
```

`{M1 + M2}` 是类型级算术——编译器会在单态化阶段对其求值解析。

### 需要时使用动态形状 {#dynamic-shapes-when-you-need-them}

```verum
/// 相同功能的函数，采用动态形状。不兼容时在运行时失败。
fn matmul_dyn(a: &DynTensor<Float>, b: &DynTensor<Float>) -> Result<DynTensor<Float>, Error> {
    if a.shape().dim(-1) != b.shape().dim(0) {
        return Result.Err(Error.new(&"shape mismatch"));
    }
    Result.Ok(a.matmul(b))
}
```

当形状直到运行时才可知（例如从文件加载张量）时，请使用 `DynTensor<T>`。它可以与静态张量自由混用——通过 `tensor.to_dyn()` 和 `tensor.try_reshape_static<Shape>()` 进行转换。

### 函数签名中的依赖类型 {#dependent-type-in-function-signature}

```verum
/// 返回长度为 n 的零向量（n 在调用点确定）。
fn zeros<const n: Int { self >= 0 }>() -> Tensor<Float, [n]> {
    Tensor.zeros<Float, [n]>()
}

let z: Tensor<Float, [10]> = zeros<10>();
```

### 常见模式 {#common-patterns}

| 用途 | 写法 |
|---|---|
| 固定长度向量 | `Tensor<T, shape![N]>` |
| 固定尺寸矩阵 | `Matrix<M, N, T>`（见上文别名） |
| 批量矩阵 | `Tensor<T, shape![B, M, N]>` |
| 运行时形状 | `DynTensor<T>` |
| 形状多态 | `fn f<const S: Shape>(t: &Tensor<T, S>)` |

### 延伸阅读 {#see-also}

- **[math → tensor](/zh/docs/stdlib/math#layer-4-tensor-system)**
- **[依赖类型](/zh/docs/language/dependent-types)** — 背后的类型系统特性。
- **[小型神经网络教程](/zh/docs/tutorials/small-nn)** — 在训练中实际使用带形状类型的张量。
