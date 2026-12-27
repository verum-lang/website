---
title: 형상 안전 의존 타입 배열
description: "컴파일 시점 형상 검사를 갖춘 고정 차원 벡터 및 행렬과 런타임 형상 DynTensor<T>."
locale: "ko"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/ko/docs/cookbook/shape-safe"
---

# 형상 안전 배열 {#shape-safe-arrays}

의존 타입(dependent type)과 컴파일 시점 차원 매개변수는 배열과 행렬의 형상(shape)을 타입 자체에 인코딩합니다. `2 × 3` 행렬을 또 다른 `2 × 3` 행렬과 곱하는 것과 같은 호환되지 않는 차원은 런타임에 실패하는 대신 컴파일 시점에 거부됩니다.

표준 라이브러리에서 컴파일 시점 차원은 고정 크기 배열(`[T; N]`)과 `core.math.linalg`의 `StaticVector<T, N>` / `StaticMatrix<T, M, N>`에 존재합니다. `core.math.tensor`의 N차원 텐서(`DynTensor<T>`, 별칭 `Tensor<T>` 및 `RuntimeShapedTensor<T>`)는 런타임에 형상을 보유합니다.

## 빠른 시작 {#quick-start}

`from_array`와 `from_rows`로 컴파일 시점 차원을 가진 `StaticVector<Float, 2>` 및 `StaticMatrix<Float, M, N>` 값을 생성하고, `as_array()`와 `as_rows()`로 내부 버퍼를 빌려 `2 × 3`과 `3 × 2`를 곱해 `2 × 2` 행렬을 만듭니다:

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

### 정적 행렬 타입 {#static-matrix-type}

`core.math.linalg`는 정제된 `meta USize` 차원 경계를 가지며 고정 크기 배열로 뒷받침되는 컴파일 시점 크기 벡터와 행렬을 정의합니다:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// core.math.linalg의 핵심 정의:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

간결한 도메인 타입이 필요할 때는 사용자 정의 메타 매개변수화(meta-parameterised) 별칭을 정의할 수도 있습니다:

```verum
/// 컴파일 시점에 형상이 알려진 T 타입의 M x N 행렬.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### 생성 {#construction}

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

`StaticMatrix.from_rows`는 `[[T; N]; M]`을 직접 받으므로 행이나 열의 개수를 잘못 전달하면 코드가 실행되기 전에 타입 오류가 발생합니다.

### 형상 추론을 통한 행렬 곱셈 {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// 행렬 곱셈: (M x K) x (K x N) -> (M x N)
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

`matmul_static(&a, &a)`를 호출하면 내부 차원 `K`가 `3`과 `2`를 단일화(unify)할 수 없으므로 타입 검사에 실패합니다. 일치하지 않는 내부 차원을 배제하기 위한 런타임 가드나 단위 테스트가 필요 없습니다.

### 형상 차원에 대한 정제 {#refinement-on-shape-dimensions}

연산이 비어 있지 않거나 정사각 형상에 대해서만 의미를 가질 때는 `meta USize` 차원 매개변수에 정제 술어를 부착하십시오:

```verum
mount core.math.linalg.{StaticMatrix};

/// 크기가 순양수 N인 정사각 행렬.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### 형상 제약을 통한 브로드캐스팅 {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// M x N 행렬의 모든 행에 길이 N인 행 벡터를 더합니다.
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

두 매개변수가 동일한 `N: meta USize{N > 0}`를 공유하므로, 길이가 행렬의 열 개수와 일치하지 않는 편향 벡터는 컴파일 시점에 거부됩니다.

### 타입 수준 산술을 통한 연결 {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// 두 행렬을 행 방향으로 쌓습니다: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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

`M1 + M2`는 타입 수준 산술 연산이며, 컴파일러가 단형화(monomorphisation) 시점에 합쳐진 행 수를 계산합니다.

### 함수 시그니처의 의존 크기 {#dependent-size-in-a-function-signature}

```verum
/// 컴파일 시점 길이 N인 영 벡터를 반환합니다.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### `DynTensor<T>`를 사용한 런타임 형상 텐서 {#runtime-shaped-tensors-with-dyntensor}

형상이 파일, 사용자 입력 또는 임의의 rank-N 텐서 그래프에서 결정되는 경우에는 `core.math.tensor`의 `DynTensor<T>`(별칭 `Tensor<T>`)를 사용하십시오. `matmul`, `add`(NumPy 스타일 브로드캐스팅 지원), `expand`, `cat`, `det` 같은 텐서 연산은 `&DynTensor<T>`에 대한 자유 함수이며 형상 검사는 런타임에 이루어집니다:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// 런타임 형상 2D 텐서에 대한 검사된 행렬 곱셈.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// 브로드캐스트 덧셈 후 축 0을 따라 연결합니다.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

평탄한 데이터에서 `DynTensor<Float>`를 생성하려면 `DynTensor.from_slice(data, shape)`를 사용하거나 0으로 채워진 텐서를 할당하려면 `DynTensor.zeros(shape)`를 사용하십시오 — 두 생성자 모두 `using [ComputeDevice]`가 필요합니다.

### 자주 쓰는 패턴 {#common-patterns}

| 용도 | 방법 |
|---|---|
| 고정 크기 배열 | `[T; N]` |
| 정적 벡터 (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| 정적 행렬 (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| 런타임 형상 행렬 | `Matrix<T>` (`core.math.linalg`) |
| 런타임 형상 N-D 텐서 | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### 함께 보기 {#see-also}

- **[math → tensor](/ko/docs/stdlib/math#layer-4-tensor-system)** — `DynTensor<T>` / `Tensor<T>` 연산, 브로드캐스팅 및 분해.
- **[의존 타입](/ko/docs/language/dependent-types)** — 기반이 되는 타입 시스템 기능.
- **[작은 신경망 튜토리얼](/ko/docs/tutorials/small-nn)** — 학습 루프에서의 텐서 활용.
