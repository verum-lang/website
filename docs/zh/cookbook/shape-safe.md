---
title: 形状安全的依赖类型数组
description: 具备编译期形状检查的固定维度向量与矩阵，以及运行时确定形状的 DynTensor<T>。
locale: "zh"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/zh/docs/cookbook/shape-safe"
---

# 形状安全的数组 {#shape-safe-arrays}

依赖类型与编译期维度参数可以将数组和矩阵的形状直接编码进类型本身。维度不兼容的操作——例如将 `2 × 3` 矩阵与另一个 `2 × 3` 矩阵相乘——会在编译期被直接拒绝，而不会留到运行时才失败。

在标准库中，编译期维度承载于定长数组（`[T; N]`）以及 `core.math.linalg` 中的 `StaticVector<T, N>` / `StaticMatrix<T, M, N>`。而 `core.math.tensor` 中的 N 维张量（`DynTensor<T>`，别名 `Tensor<T>` 和 `RuntimeShapedTensor<T>`）则在运行时携带形状信息。

## 快速开始 {#quick-start}

通过 `from_array` 和 `from_rows` 构造具备编译期维度的 `StaticVector<Float, 2>` 与 `StaticMatrix<Float, M, N>` 值，使用 `as_array()` 和 `as_rows()` 借用其底层缓冲区，并将 `2 × 3` 与 `3 × 2` 相乘得到 `2 × 2`：

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

fn matmul_2x3_3x2(
    a: &StaticMatrix<Float, 2, 3>,
    b: &StaticMatrix<Float, 3, 2>,
) -> StaticMatrix<Float, 2, 2> {
    let ar = a.as_rows();
    let br = b.as_rows();
    let mut out = [[0.0; 2]; 2];
    for i in 0..2 {
        for j in 0..2 {
            let mut sum = 0.0;
            for k in 0..3 {
                sum += ar[i][k] * br[k][j];
            }
            out[i][j] = sum;
        }
    }
    StaticMatrix.from_rows(out)
}

fn main() {
    let bias: StaticVector<Float, 2> = StaticVector.from_array([1.0, 2.0]);
    assert_eq(bias.as_array()[0] + bias.as_array()[1], 3.0);

    let a: StaticMatrix<Float, 2, 3> = StaticMatrix.from_rows([
        [1.0, 2.0, 3.0],
        [4.0, 5.0, 6.0],
    ]);
    let b: StaticMatrix<Float, 3, 2> = StaticMatrix.from_rows([
        [7.0, 8.0],
        [9.0, 10.0],
        [11.0, 12.0],
    ]);
    let c = matmul_2x3_3x2(&a, &b);
    let rows = c.as_rows();
    assert_eq(rows[0][0], 58.0);
    assert_eq(rows[1][1], 154.0);
    print(f"shape-safe v2 ok: c00={rows[0][0]}, c11={rows[1][1]}");
}
```

### 静态矩阵类型 {#static-matrix-type}

`core.math.linalg` 基于定长数组定义了编译期定长向量与矩阵，并带有经精化约束的 `meta USize` 维度边界：

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// core.math.linalg 中的核心定义：
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

如果需要更紧凑的领域类型名，也可以定义自定义的元参数化（meta-parameterised）别名：

```verum
/// 编译期已知形状的 M x N 阶 T 类型矩阵。
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### 构造 {#construction}

```verum
mount core.math.linalg.{StaticMatrix};

let a: StaticMatrix<Float, 2, 3> = StaticMatrix.from_rows([
    [1.0, 2.0, 3.0],
    [4.0, 5.0, 6.0],
]);

let b: StaticMatrix<Float, 3, 2> = StaticMatrix.from_rows([
    [7.0,  8.0],
    [9.0, 10.0],
    [11.0, 12.0],
]);
```

`StaticMatrix.from_rows` 直接接收 `[[T; N]; M]`，因此传入错误的行数或列数在任何代码运行前就会报类型错误。

### 带形状推导的乘法 {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// 矩阵乘法：(M x K) x (K x N) -> (M x N)
fn matmul_static<
    M: meta USize{M > 0},
    K: meta USize{K > 0},
    N: meta USize{N > 0},
>(
    a: &StaticMatrix<Float, M, K>,
    b: &StaticMatrix<Float, K, N>,
) -> StaticMatrix<Float, M, N> {
    let mut out = [[0.0; N]; M];
    for i in 0..M {
        for j in 0..N {
            let mut sum = 0.0;
            for k in 0..K {
                sum += a.as_rows()[i][k] * b.as_rows()[k][j];
            }
            out[i][j] = sum;
        }
    }
    StaticMatrix.from_rows(out)
}

let c = matmul_static(&a, &b);   // c: StaticMatrix<Float, 2, 2>
```

调用 `matmul_static(&a, &a)` 会在类型检查阶段失败，因为内部维度 `K` 无法同时合一 `3` 和 `2`——无需运行时检查或单元测试即可排除内部维度不匹配。

### 形状维度的精化约束 {#refinement-on-shape-dimensions}

当操作仅对非空或方形矩阵有意义时，可以为 `meta USize` 维度参数附加精化谓词：

```verum
mount core.math.linalg.{StaticMatrix};

/// 尺寸 N 严格为正的方阵。
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### 带形状约束的广播 {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// 将长度为 N 的行向量加到 M x N 矩阵的每一行。
fn add_row_bias<M: meta USize{M > 0}, N: meta USize{N > 0}>(
    a: &StaticMatrix<Float, M, N>,
    bias: &StaticVector<Float, N>,
) -> StaticMatrix<Float, M, N> {
    let mut out = [[0.0; N]; M];
    for i in 0..M {
        for j in 0..N {
            out[i][j] = a.as_rows()[i][j] + bias.as_array()[j];
        }
    }
    StaticMatrix.from_rows(out)
}
```

由于两个参数共享同一个 `N: meta USize{N > 0}`，长度与矩阵列数不匹配的偏置向量会在编译期被拒绝。

### 带类型级算术的拼接 {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// 按行堆叠两个矩阵：(M1 x N) + (M2 x N) -> ((M1 + M2) x N)。
fn vstack<
    M1: meta USize{M1 > 0},
    M2: meta USize{M2 > 0},
    N: meta USize{N > 0},
>(
    a: &StaticMatrix<Float, M1, N>,
    b: &StaticMatrix<Float, M2, N>,
) -> StaticMatrix<Float, M1 + M2, N> {
    let mut out = [[0.0; N]; M1 + M2];
    for i in 0..M1 {
        out[i] = a.as_rows()[i];
    }
    for i in 0..M2 {
        out[M1 + i] = b.as_rows()[i];
    }
    StaticMatrix.from_rows(out)
}
```

`M1 + M2` 是类型级算术——编译器会在单态化阶段解析合并后的行数。

### 函数签名中的依赖尺寸 {#dependent-size-in-a-function-signature}

```verum
/// 返回编译期长度为 N 的零向量。
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### 使用 `DynTensor<T>` 处理运行时形状张量 {#runtime-shaped-tensors-with-dyntensor}

当形状来自文件、用户输入或任意秩的 N 维张量图时，使用 `core.math.tensor` 中的 `DynTensor<T>`（别名 `Tensor<T>`）。`matmul`、`add`（支持 NumPy 风格广播）、`expand`、`cat` 与 `det` 等张量操作均为作用于 `&DynTensor<T>` 的自由函数，形状检查在运行时进行：

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// 对运行时形状的二维张量执行带检查的矩阵乘法。
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// 广播相加并沿轴 0 拼接。
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

可使用 `DynTensor.from_slice(data, shape)` 从扁平数据构造 `DynTensor<Float>`，或使用 `DynTensor.zeros(shape)` 分配零填充张量——这两个构造函数均需要 `using [ComputeDevice]`。

### 常见模式 {#common-patterns}

| 场景 | 写法 |
|---|---|
| 定长数组 | `[T; N]` |
| 静态向量（`N > 0`） | `StaticVector<T, N>`（`core.math.linalg`） |
| 静态矩阵（`M > 0`, `N > 0`） | `StaticMatrix<T, M, N>`（`core.math.linalg`） |
| 运行时形状矩阵 | `Matrix<T>`（`core.math.linalg`） |
| 运行时形状 N 维张量 | `DynTensor<T>` / `Tensor<T>`（`core.math.tensor`） |

### 另请参阅 {#see-also}

- **[math → tensor](/zh/docs/stdlib/math#layer-4-tensor-system)** —— `DynTensor<T>` / `Tensor<T>` 的运算、广播与分解。
- **[依赖类型](/zh/docs/language/dependent-types)** —— 底层的类型系统特性。
- **[小型神经网络教程](/zh/docs/tutorials/small-nn)** —— 训练循环中的张量实战。
