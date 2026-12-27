---
title: "シェイプ安全な依存型付き配列"
description: "コンパイル時の次元チェックを備えた固定次元ベクトル・行列と、実行時シェイプの DynTensor<T> の使い分け。"
locale: "ja"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/ja/docs/cookbook/shape-safe"
---

# シェイプ安全な配列 {#shape-safe-arrays}

依存型とコンパイル時次元パラメータを用いると、配列や行列のシェイプ（次元・形状）を型そのものにエンコードできます。たとえば `2 × 3` 行列と別の `2 × 3` 行列の乗算のような非互換な次元は、実行時エラーになるのではなくコンパイル時に拒否されます。

標準ライブラリでは、コンパイル時次元は固定長配列（`[T; N]`）および `core.math.linalg` の `StaticVector<T, N>` / `StaticMatrix<T, M, N>` に載っています。一方、`core.math.tensor` の N 次元テンソル（`DynTensor<T>`、エイリアスとして `Tensor<T>` および `RuntimeShapedTensor<T>`）は実行時にシェイプを保持します。

## クイックスタート {#quick-start}

コンパイル時に次元が決まる `StaticVector<Float, 2>` と `StaticMatrix<Float, M, N>` の値を `from_array` と `from_rows` で構築し、`as_array()` と `as_rows()` で背後バッファを借用して、`2 × 3` と `3 × 2` を乗算し `2 × 2` を得ます：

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

### 静的行列型 {#static-matrix-type}

`core.math.linalg` は、篩付きの `meta USize` 次元境界を持つ固定長配列ベースの静的ベクトル・静的行列を定義しています：

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// core.math.linalg の中核定義:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

簡潔なドメイン型が欲しい場合は、`meta` パラメータ化された独自エイリアスを定義することもできます：

```verum
/// コンパイル時にシェイプが既知である M x N の T 型行列。
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### 構築 {#construction}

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

`StaticMatrix.from_rows` は `[[T; N]; M]` を直接受け取るため、行数や列数が誤っているとコード実行前に型エラーになります。

### シェイプ推論を伴う乗算 {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// 行列乗算: (M x K) x (K x N) -> (M x N)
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

`matmul_static(&a, &a)` を呼び出すと、内側次元 `K` で `3` と `2` を単一化できないため型チェックに失敗します。非互換な内側次元を排除するための実行時ガードや単体テストは不要です。

### シェイプ次元に対する篩 {#refinement-on-shape-dimensions}

空でない形状や正方行列でのみ意味を持つ演算では、`meta USize` 次元パラメータに篩述語を付与します：

```verum
mount core.math.linalg.{StaticMatrix};

/// 厳密に正のサイズ N を持つ正方行列。
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### シェイプ制約付きブロードキャスト {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// 長さ N の行ベクトルを M x N 行列のすべての行に加算する。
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

両パラメータが同じ `N: meta USize{N > 0}` を共有しているため、行列の列数と一致しない長さのバイアスベクトルはコンパイル時に拒否されます。

### 型レベル算術による連結 {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// 2 つの行列を行方向に結合: (M1 x N) + (M2 x N) -> ((M1 + M2) x N)。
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

`M1 + M2` は型レベル算術であり、コンパイラが単相化（モノモーフィゼーション）時に結合後の行数を解決します。

### 関数シグネチャにおける依存サイズ {#dependent-size-in-a-function-signature}

```verum
/// コンパイル時長さ N のゼロベクトルを返す。
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### `DynTensor<T>` による実行時シェイプテンソル {#runtime-shaped-tensors-with-dyntensor}

シェイプがファイル、ユーザー入力、あるいは任意ランクのテンソルグラフから与えられる場合は、`core.math.tensor` の `DynTensor<T>`（エイリアス `Tensor<T>`）を使用します。`matmul`、`add`（NumPy 形式のブロードキャスト対応）、`expand`、`cat`、`det` などのテンソル演算は `&DynTensor<T>` に対する自由関数であり、シェイプ検査は実行時に行われます：

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// 実行時シェイプの 2D テンソルに対する検査付き行列乗算。
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// ブロードキャスト加算と軸 0 方向の連結。
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

フラットなデータから `DynTensor<Float>` を構築するには `DynTensor.from_slice(data, shape)` を、ゼロ埋めされたテンソルを確保するには `DynTensor.zeros(shape)` を使用します — どちらのコンストラクタも `using [ComputeDevice]` が必要です。

### よくあるパターン {#common-patterns}

| 用途 | 記述方法 |
|---|---|
| 固定長配列 | `[T; N]` |
| 静的ベクトル（`N > 0`） | `StaticVector<T, N>`（`core.math.linalg`） |
| 静的行列（`M > 0`, `N > 0`） | `StaticMatrix<T, M, N>`（`core.math.linalg`） |
| 実行時シェイプ行列 | `Matrix<T>`（`core.math.linalg`） |
| 実行時シェイプ N 次元テンソル | `DynTensor<T>` / `Tensor<T>`（`core.math.tensor`） |

### 関連項目 {#see-also}

- **[math → tensor](/ja/docs/stdlib/math#layer-4-tensor-system)** — `DynTensor<T>` / `Tensor<T>` の演算、ブロードキャスト、行列分解。
- **[依存型](/ja/docs/language/dependent-types)** — 基盤となる型システム機能。
- **[小規模 NN チュートリアル](/ja/docs/tutorials/small-nn)** — 学習ループにおけるテンソルの実例。
