---
title: Larik bertipe dependen yang aman-bentuk
description: "Vektor dan matriks berdimensi tetap dengan pemeriksaan bentuk waktu kompilasi di samping DynTensor<T> berbentuk waktu jalan."
locale: "id"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/id/docs/cookbook/shape-safe"
---

# Larik aman-bentuk {#shape-safe-arrays}

Tipe dependen dan parameter dimensi waktu kompilasi menyandikan bentuk larik
dan matriks langsung di dalam tipenya sendiri. Dimensi yang tidak cocok —
seperti mengalikan matriks `2 × 3` dengan matriks `2 × 3` lainnya — ditolak
pada waktu kompilasi alih-alih gagal pada waktu jalan.

Di pustaka standar, dimensi waktu kompilasi berada pada larik berukuran tetap
(`[T; N]`) serta pada `StaticVector<T, N>` / `StaticMatrix<T, M, N>` di
`core.math.linalg`. Tensor berdimensi N di `core.math.tensor`
(`DynTensor<T>`, beralias `Tensor<T>` dan `RuntimeShapedTensor<T>`) membawa
bentuknya pada waktu jalan.

## Mulai cepat {#quick-start}

Bangun nilai `StaticVector<Float, 2>` dan `StaticMatrix<Float, M, N>`
berdimensi waktu kompilasi melalui `from_array` dan `from_rows`, pinjam
buffer penyangganya dengan `as_array()` dan `as_rows()`, lalu kalikan
`2 × 3` dengan `3 × 2` menjadi `2 × 2`:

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

### Tipe matriks statis {#static-matrix-type}

`core.math.linalg` mendefinisikan vektor dan matriks berukuran waktu kompilasi
yang didukung oleh larik berukuran tetap, dengan batas dimensi `meta USize`
yang disempurnakan:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Definisi inti di core.math.linalg:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

Anda juga dapat mendefinisikan alias berparameter-meta khusus saat menginginkan
tipe domain yang ringkas:

```verum
/// Matriks M x N dari T, bentuk diketahui pada waktu kompilasi.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Konstruksi {#construction}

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

`StaticMatrix.from_rows` menerima `[[T; N]; M]` secara langsung, sehingga
memberikan jumlah baris atau kolom yang salah akan menjadi galat tipe sebelum
kode apa pun dijalankan.

### Perkalian dengan inferensi bentuk {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Perkalian matriks: (M x K) x (K x N) -> (M x N)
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

Memanggil `matmul_static(&a, &a)` gagal pada pemeriksaan tipe karena dimensi
dalam `K` tidak dapat menyatukan `3` dengan `2` — tidak diperlukan penjagaan
waktu jalan atau pengujian unit untuk menyingkirkan dimensi dalam yang tidak
cocok.

### Penyempurnaan pada dimensi bentuk {#refinement-on-shape-dimensions}

Lampirkan predikat penyempurnaan pada parameter dimensi `meta USize` ketika
suatu operasi hanya masuk akal untuk bentuk tak-kosong atau persegi:

```verum
mount core.math.linalg.{StaticMatrix};

/// Matriks persegi dengan ukuran N positif ketat.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Penyiaran (broadcasting) dengan batasan bentuk {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Tambahkan vektor baris sepanjang N ke setiap baris matriks M x N.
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

Karena kedua parameter berbagi `N: meta USize{N > 0}`, vektor bias yang
panjangnya tidak cocok dengan jumlah kolom matriks akan ditolak pada waktu
kompilasi.

### Penggabungan dengan aritmetika tingkat tipe {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// Tumpuk dua matriks per baris: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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

`M1 + M2` adalah aritmetika tingkat tipe — kompiler menyelesaikan jumlah baris
gabungan saat monomorfisasi.

### Ukuran dependen dalam tanda tangan fungsi {#dependent-size-in-a-function-signature}

```verum
/// Kembalikan vektor nol dengan panjang waktu kompilasi N.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Tensor berbentuk waktu jalan dengan `DynTensor<T>` {#runtime-shaped-tensors-with-dyntensor}

Ketika bentuk berasal dari berkas, masukan pengguna, atau graf tensor
berperingkat N sembarang, gunakan `DynTensor<T>` (beralias `Tensor<T>`) dari
`core.math.tensor`. Operasi tensor seperti `matmul`, `add` (dengan penyiaran
bergaya NumPy), `expand`, `cat`, dan `det` merupakan fungsi bebas atas
`&DynTensor<T>`, dan pemeriksaan bentuk terjadi pada waktu jalan:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Perkalian matriks terperiksa atas tensor 2D berbentuk waktu jalan.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Penjumlahan-siaran dan penggabungan sepanjang sumbu 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Bangun `DynTensor<Float>` dari data datar dengan
`DynTensor.from_slice(data, shape)` atau alokasikan tensor berisi nol dengan
`DynTensor.zeros(shape)` — kedua konstruktor memerlukan `using [ComputeDevice]`.

### Pola umum {#common-patterns}

| Apa | Bagaimana |
|---|---|
| Larik berukuran tetap | `[T; N]` |
| Vektor statis (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Matriks statis (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Matriks berbentuk waktu jalan | `Matrix<T>` (`core.math.linalg`) |
| Tensor N-D berbentuk waktu jalan | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### Lihat juga {#see-also}

- **[math → tensor](/id/docs/stdlib/math#layer-4-tensor-system)** — operasi
  `DynTensor<T>` / `Tensor<T>`, penyiaran, dan dekomposisi.
- **[Dependent types](/id/docs/language/dependent-types)** — fitur sistem tipe
  yang mendasarinya.
- **[Small NN tutorial](/id/docs/tutorials/small-nn)** — tensor dalam kalang
  pelatihan.
