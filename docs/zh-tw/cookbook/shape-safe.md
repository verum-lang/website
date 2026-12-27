---
title: 形狀安全的相依型別陣列
description: "具備編譯期形狀檢查的固定維度向量與矩陣，以及執行期動態形狀的 DynTensor<T>。"
locale: "zh-tw"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/zh-tw/docs/cookbook/shape-safe"
---

# 形狀安全陣列 {#shape-safe-arrays}

相依型別（Dependent types）與編譯期維度參數會將陣列與矩陣的形狀直接編碼在型別本身之中。不相容的維度 — 例如將一個 `2 × 3` 矩陣與另一個 `2 × 3` 矩陣相乘 — 會在編譯期就遭到拒絕，而不會留到執行期才失敗。

在標準程式庫中，編譯期維度位於固定大小陣列（`[T; N]`）以及 `core.math.linalg` 中的 `StaticVector<T, N>` / `StaticMatrix<T, M, N>`。而 `core.math.tensor` 中的 N 維張量（`DynTensor<T>`，亦別名為 `Tensor<T>` 與 `RuntimeShapedTensor<T>`）則是在執行期攜帶其形狀資訊。

## 快速入門 {#quick-start}

透過 `from_array` 與 `from_rows` 建構具備編譯期維度的 `StaticVector<Float, 2>` 與 `StaticMatrix<Float, M, N>` 值，使用 `as_array()` 與 `as_rows()` 借用其底層緩衝區，並將 `2 × 3` 與 `3 × 2` 矩陣相乘為 `2 × 2`：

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

### 靜態矩陣型別 {#static-matrix-type}

`core.math.linalg` 定義了以固定大小陣列為底層、且具備精化 `meta USize` 維度邊界的編譯期大小向量與矩陣：

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// core.math.linalg 中的核心定義：
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

當你需要簡潔的領域型別時，也可以自訂一個後設參數化（meta-parameterised）別名：

```verum
/// 元素為 T 的 M x N 矩陣，形狀於編譯期已知。
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### 建構 {#construction}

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

`StaticMatrix.from_rows` 直接接收 `[[T; N]; M]`，因此只要傳入錯誤的列數或行數，在任何程式碼執行前就會成為型別錯誤。

### 具形狀推斷的乘法 {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// 矩陣乘法：(M x K) x (K x N) -> (M x N)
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

呼叫 `matmul_static(&a, &a)` 會無法通過型別檢查，因為內部維度 `K` 無法將 `3` 與 `2` 合一（unify）— 不需要執行期防衛檢查或單元測試，就能直接排除內部維度不符的錯誤。

### 形狀維度上的精化 {#refinement-on-shape-dimensions}

當某個操作僅對非空或方陣形狀有意義時，請為 `meta USize` 維度參數附加精化述詞：

```verum
mount core.math.linalg.{StaticMatrix};

/// 大小為嚴格正數 N 的方陣。
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### 具形狀約束的廣播 {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// 將長度為 N 的列向量加到 M x N 矩陣的每一列。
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

由於兩個參數共用 `N: meta USize{N > 0}`，只要偏差向量的長度與矩陣行數不相符，在編譯期就會被拒絕。

### 使用型別層級算術進行串接 {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// 依列方向堆疊兩個矩陣：(M1 x N) + (M2 x N) -> ((M1 + M2) x N)。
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

`M1 + M2` 是型別層級算術 — 編譯器會在單態化（monomorphisation）階段解析出合併後的列數。

### 函式簽章中的相依大小 {#dependent-size-in-a-function-signature}

```verum
/// 回傳編譯期長度為 N 的零向量。
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### 使用 `DynTensor<T>` 處理執行期形狀張量 {#runtime-shaped-tensors-with-dyntensor}

當形狀來自檔案、使用者輸入或任意階數 N 的張量圖時，請使用 `core.math.tensor` 中的 `DynTensor<T>`（別名為 `Tensor<T>`）。諸如 `matmul`、`add`（支援 NumPy 風格的廣播）、`expand`、`cat` 與 `det` 等張量運算都是作用於 `&DynTensor<T>` 上的自由函式，其形狀檢查會在執行期進行：

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// 對執行期形狀的二維張量進行經檢查的矩陣乘法。
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// 沿著軸 0 進行廣播加法與串接。
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

可使用 `DynTensor.from_slice(data, shape)` 從扁平資料建構 `DynTensor<Float>`，或使用 `DynTensor.zeros(shape)` 配置填滿零的張量 — 兩個建構子都需要 `using [ComputeDevice]`。

### 常見模式 {#common-patterns}

| 需求 | 做法 |
|---|---|
| 固定大小陣列 | `[T; N]` |
| 靜態向量（`N > 0`） | `StaticVector<T, N>`（`core.math.linalg`） |
| 靜態矩陣（`M > 0`, `N > 0`） | `StaticMatrix<T, M, N>`（`core.math.linalg`） |
| 執行期形狀矩陣 | `Matrix<T>`（`core.math.linalg`） |
| 執行期形狀 N 維張量 | `DynTensor<T>` / `Tensor<T>`（`core.math.tensor`） |

### 延伸閱讀 {#see-also}

- **[math → tensor](/zh-tw/docs/stdlib/math#layer-4-tensor-system)** — `DynTensor<T>` / `Tensor<T>` 運算、廣播與矩陣分解。
- **[相依型別](/zh-tw/docs/language/dependent-types)** — 背後的型別系統特性。
- **[小型神經網路教學](/zh-tw/docs/tutorials/small-nn)** — 在訓練迴圈中使用張量。
