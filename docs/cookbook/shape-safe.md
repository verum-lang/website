---
title: Shape-safe dependent-typed arrays
description: Fixed-dimension vectors and matrices with compile-time shape checks alongside runtime-shaped DynTensor<T>.
---

# Shape-safe arrays

Dependent types and compile-time dimension parameters encode array and
matrix shapes in the type itself. Incompatible dimensions — such as
multiplying a `2 × 3` matrix by another `2 × 3` matrix — are rejected at
compile time instead of failing at runtime.

In the standard library, compile-time dimensions live on fixed-size arrays
(`[T; N]`) and on `StaticVector<T, N>` / `StaticMatrix<T, M, N>` in
`core.math.linalg`. N-dimensional tensors in `core.math.tensor`
(`DynTensor<T>`, aliased as `Tensor<T>` and `RuntimeShapedTensor<T>`) carry
their shape at runtime.

## Quick Start {#quick-start}

Construct compile-time-dimensioned `StaticVector<Float, 2>` and
`StaticMatrix<Float, M, N>` values via `from_array` and `from_rows`, borrow
their backing buffers with `as_array()` and `as_rows()`, and multiply
`2 × 3` by `3 × 2` into `2 × 2`:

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

### Static matrix type

`core.math.linalg` defines compile-time-sized vectors and matrices backed by
fixed-size arrays, with refined `meta USize` dimension bounds:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Core definitions in core.math.linalg:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

You can also define a custom meta-parameterised alias when you want a
compact domain type:

```verum
/// M x N matrix of T, shape known at compile time.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Construction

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

`StaticMatrix.from_rows` takes `[[T; N]; M]` directly, so passing the wrong
number of rows or columns is a type error before any code runs.

### Multiplication with shape inference

```verum
mount core.math.linalg.{StaticMatrix};

/// Matrix multiply: (M x K) x (K x N) -> (M x N)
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

Calling `matmul_static(&a, &a)` fails type checking because the inner
dimension `K` cannot unify `3` with `2` — no runtime guard or unit test is
needed to rule out mismatched inner dimensions.

### Refinement on shape dimensions

Attach a refinement predicate to the `meta USize` dimension parameter
when an operation only makes sense for non-empty or square shapes:

```verum
mount core.math.linalg.{StaticMatrix};

/// Square matrix of strictly positive size N.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Broadcasting with shape constraints

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Add a length-N row vector to every row of an M x N matrix.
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

Because both parameters share `N: meta USize{N > 0}`, a bias vector whose
length does not match the matrix column count is rejected at compile time.

### Concatenation with type-level arithmetic

```verum
mount core.math.linalg.{StaticMatrix};

/// Stack two matrices row-wise: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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

`M1 + M2` is type-level arithmetic — the compiler resolves the combined row
count at monomorphisation.

### Dependent size in a function signature

```verum
/// Return a zero vector of compile-time length N.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Runtime-shaped tensors with `DynTensor<T>`

When shapes come from files, user input, or arbitrary rank-N tensor graphs,
use `DynTensor<T>` (aliased as `Tensor<T>`) from `core.math.tensor`. Tensor
operations such as `matmul`, `add` (with NumPy-style broadcasting), `expand`,
`cat`, and `det` are free functions over `&DynTensor<T>`, and shape checks
happen at runtime:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Checked matrix multiply over runtime-shaped 2D tensors.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Broadcast-add and concatenate along axis 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Construct a `DynTensor<Float>` from flat data with
`DynTensor.from_slice(data, shape)` or allocate a zero-filled tensor with
`DynTensor.zeros(shape)` — both constructors require `using [ComputeDevice]`.

### Common patterns

| What | How |
|---|---|
| Fixed-size array | `[T; N]` |
| Static vector (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Static matrix (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Runtime-shaped matrix | `Matrix<T>` (`core.math.linalg`) |
| Runtime-shaped N-D tensor | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### See also

- **[math → tensor](/docs/stdlib/math#layer-4-tensor-system)** — `DynTensor<T>`
  / `Tensor<T>` operations, broadcasting, and decompositions.
- **[Dependent types](/docs/language/dependent-types)** — the underlying
  type-system feature.
- **[Small NN tutorial](/docs/tutorials/small-nn)** — tensors in a training loop.
