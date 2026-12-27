---
title: "Mảng kiểu phụ thuộc an toàn hình dạng"
description: "Vectơ và ma trận kích thước cố định với kiểm tra hình dạng tại thời điểm biên dịch cùng với DynTensor<T> định hình lúc chạy."
locale: "vi"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/vi/docs/cookbook/shape-safe"
---

# Mảng an toàn hình dạng {#shape-safe-arrays}

Kiểu phụ thuộc (dependent types) và tham số chiều tại thời điểm biên dịch
mã hóa hình dạng của mảng và ma trận ngay trong chính kiểu dữ liệu. Các
kích thước không tương thích — chẳng hạn nhân một ma trận `2 × 3` với một
ma trận `2 × 3` khác — sẽ bị từ chối tại thời điểm biên dịch thay vì thất
bại lúc chạy.

Trong thư viện chuẩn, các chiều tại thời điểm biên dịch nằm trên mảng
kích thước cố định (`[T; N]`) và trên `StaticVector<T, N>` /
`StaticMatrix<T, M, N>` trong `core.math.linalg`. Các tensor N chiều trong
`core.math.tensor` (`DynTensor<T>`, có bí danh là `Tensor<T>` và
`RuntimeShapedTensor<T>`) mang hình dạng của chúng lúc chạy.

## Bắt đầu nhanh {#quick-start}

Khởi tạo các giá trị `StaticVector<Float, 2>` và `StaticMatrix<Float, M, N>`
có kích thước tại thời điểm biên dịch thông qua `from_array` và `from_rows`,
mượn các bộ đệm nền của chúng bằng `as_array()` và `as_rows()`, và nhân
`2 × 3` với `3 × 2` thành `2 × 2`:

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

### Kiểu ma trận tĩnh {#static-matrix-type}

`core.math.linalg` định nghĩa vectơ và ma trận có kích thước biết trước
lúc biên dịch dựa trên mảng kích thước cố định, với giới hạn chiều dạng
`meta USize` được tinh chỉnh:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Định nghĩa cốt lõi trong core.math.linalg:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

Bạn cũng có thể định nghĩa một bí danh tham số hóa meta tùy chỉnh khi muốn
có một kiểu miền gọn nhẹ:

```verum
/// Ma trận M x N chứa T, hình dạng biết trước tại thời điểm biên dịch.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Khởi tạo {#construction}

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

`StaticMatrix.from_rows` nhận trực tiếp `[[T; N]; M]`, nên truyền sai số
hàng hoặc số cột là lỗi kiểu ngay trước khi bất kỳ dòng mã nào được chạy.

### Phép nhân với suy luận hình dạng {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Nhân ma trận: (M x K) x (K x N) -> (M x N)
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

Lời gọi `matmul_static(&a, &a)` sẽ thất bại ở bước kiểm tra kiểu vì chiều
bên trong `K` không thể hợp nhất `3` với `2` — không cần kiểm tra bảo vệ
lúc chạy hay kiểm thử đơn vị để loại trừ trường hợp lệch chiều bên trong.

### Tinh chỉnh trên kích thước hình dạng {#refinement-on-shape-dimensions}

Gắn một vị từ tinh chỉnh vào tham số chiều `meta USize` khi phép toán
chỉ có ý nghĩa với các hình dạng không rỗng hoặc hình vuông:

```verum
mount core.math.linalg.{StaticMatrix};

/// Ma trận vuông kích thước dương nghiêm ngặt N.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Phát tán (broadcasting) với ràng buộc hình dạng {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Cộng vectơ hàng độ dài N vào từng hàng của ma trận M x N.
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

Vì cả hai tham số dùng chung `N: meta USize{N > 0}`, một vectơ độ lệch (bias) có
độ dài không khớp số cột của ma trận sẽ bị từ chối tại thời điểm biên dịch.

### Nối mảng với số học cấp kiểu {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// Xếp chồng hai ma trận theo hàng: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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

`M1 + M2` là số học ở cấp kiểu — trình biên dịch phân giải tổng số hàng
trong quá trình đơn hình hóa (monomorphisation).

### Kích thước phụ thuộc trong chữ ký hàm {#dependent-size-in-a-function-signature}

```verum
/// Trả về vectơ không có độ dài N biết trước tại thời điểm biên dịch.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Tensor định hình lúc chạy với `DynTensor<T>` {#runtime-shaped-tensors-with-dyntensor}

Khi hình dạng đến từ tệp, đầu vào người dùng, hoặc đồ thị tensor bậc N tùy
ý, hãy dùng `DynTensor<T>` (bí danh là `Tensor<T>`) từ `core.math.tensor`.
Các phép toán tensor như `matmul`, `add` (với phát tán kiểu NumPy),
`expand`, `cat`, và `det` là các hàm tự do trên `&DynTensor<T>`, và việc
kiểm tra hình dạng diễn ra lúc chạy:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Nhân ma trận có kiểm tra trên các tensor 2D định hình lúc chạy.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Cộng phát tán và nối dọc theo trục 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Khởi tạo `DynTensor<Float>` từ dữ liệu phẳng bằng
`DynTensor.from_slice(data, shape)` hoặc cấp phát một tensor điền toàn số 0
bằng `DynTensor.zeros(shape)` — cả hai hàm tạo đều yêu cầu `using [ComputeDevice]`.

### Các mẫu thường gặp {#common-patterns}

| Cần gì | Dùng gì |
|---|---|
| Mảng kích thước cố định | `[T; N]` |
| Vectơ tĩnh (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Ma trận tĩnh (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Ma trận định hình lúc chạy | `Matrix<T>` (`core.math.linalg`) |
| Tensor N chiều định hình lúc chạy | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### Xem thêm {#see-also}

- **[math → tensor](/vi/docs/stdlib/math#layer-4-tensor-system)** — các phép toán
  `DynTensor<T>` / `Tensor<T>`, phát tán và phân rã.
- **[Kiểu phụ thuộc](/vi/docs/language/dependent-types)** — tính năng hệ thống
  kiểu nền tảng.
- **[Hướng dẫn mạng nơ-ron nhỏ](/vi/docs/tutorials/small-nn)** — tensor trong
  một vòng lặp huấn luyện.
