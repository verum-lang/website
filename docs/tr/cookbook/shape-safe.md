---
title: Şekil güvenli bağımlı tipli diziler
description: "Çalışma zamanı şekilli DynTensor<T> ile birlikte derleme zamanı şekil denetimlerine sahip sabit boyutlu vektörler ve matrisler."
locale: "tr"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/tr/docs/cookbook/shape-safe"
---

# Şekil güvenli diziler {#shape-safe-arrays}

Bağımlı türler (dependent types) ve derleme zamanı boyut parametreleri,
dizi ve matris şekillerini doğrudan türün içinde kodlar. Uyumsuz
boyutlar — örneğin `2 × 3` boyutlu bir matrisi başka bir `2 × 3`
matrisle çarpmak — çalışma zamanında başarısız olmak yerine derleme
zamanında reddedilir.

Standart kütüphanede derleme zamanı boyutları sabit boyutlu dizilerde
(`[T; N]`) ve `core.math.linalg` içindeki `StaticVector<T, N>` /
`StaticMatrix<T, M, N>` türlerinde yaşar. `core.math.tensor` içindeki
N-boyutlu tensörler (`DynTensor<T>`, takma adlarıyla `Tensor<T>` ve
`RuntimeShapedTensor<T>`) ise şekillerini çalışma zamanında taşır.

## Hızlı Başlangıç {#quick-start}

`from_array` ve `from_rows` aracılığıyla derleme zamanı boyutlu `StaticVector<Float, 2>` ve
`StaticMatrix<Float, M, N>` değerleri oluşturun, destekleyici bellek
arabelleklerini `as_array()` ve `as_rows()` ile ödünç alın ve
`2 × 3` boyutlu bir matrisi `3 × 2` boyutlu bir matrisle çarparak `2 × 2` elde edin:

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

### Statik matris türü {#static-matrix-type}

`core.math.linalg`, iyileştirilmiş `meta USize` boyut sınırlarıyla
sabit boyutlu diziler tarafından desteklenen, derleme zamanında
boyutlandırılmış vektörler ve matrisler tanımlar:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// core.math.linalg içindeki temel tanımlar:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

Özlü bir alan türü istediğinizde özel bir meta-parametreli takma ad da
tanımlayabilirsiniz:

```verum
/// M x N boyutlu T matrisi, şekli derleme zamanında bilinir.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Oluşturma {#construction}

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

`StaticMatrix.from_rows` doğrudan `[[T; N]; M]` alır; dolayısıyla yanlış
sayıda satır veya sütun geçirmek, herhangi bir kod çalışmadan önce bir tür
hatasına neden olur.

### Şekil çıkarımı ile çarpma {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Matris çarpımı: (M x K) x (K x N) -> (M x N)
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

`matmul_static(&a, &a)` çağrısı tür denetiminde başarısız olur çünkü
iç boyut `K`, `3` ile `2` değerlerini birleştiremez — uyumsuz iç
boyutları elemek için hiçbir çalışma zamanı korumasına veya birim testine
gerek yoktur.

### Şekil boyutları üzerinde iyileştirme {#refinement-on-shape-dimensions}

Bir işlem yalnızca boş olmayan veya kare şekiller için anlamlı olduğunda
`meta USize` boyut parametresine bir iyileştirme yüklemi ekleyin:

```verum
mount core.math.linalg.{StaticMatrix};

/// Kesinlikle pozitif N boyutunda kare matris.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Şekil kısıtlamalarıyla yayın (broadcasting) {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// M x N boyutlu bir matrisin her satırına N uzunluklu bir satır vektörü ekle.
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

Her iki parametre de `N: meta USize{N > 0}` değerini paylaştığından, uzunluğu
matris sütun sayısıyla eşleşmeyen bir sapma (bias) vektörü derleme
zamanında reddedilir.

### Tür düzeyinde aritmetik ile birleştirme {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// İki matrisi satır bazında istifle: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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

`M1 + M2` tür düzeyinde aritmetiktir — derleyici birleştirilmiş satır
sayısını tekbiçimlileştirme (monomorphisation) sırasında çözümler.

### Fonksiyon imzasında bağımlı boyut {#dependent-size-in-a-function-signature}

```verum
/// Derleme zamanı uzunluğu N olan bir sıfır vektörü döndür.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### `DynTensor<T>` ile çalışma zamanı şekilli tensörler {#runtime-shaped-tensors-with-dyntensor}

Şekiller dosyalardan, kullanıcı girdisinden veya keyfi N-dereceli tensör
çizgelerinden geldiğinde `core.math.tensor` içinden `DynTensor<T>`
(takma adı `Tensor<T>`) kullanın. `matmul`, `add` (NumPy tarzı yayın
ile), `expand`, `cat` ve `det` gibi tensör işlemleri `&DynTensor<T>`
üzerindeki serbest fonksiyonlardır ve şekil denetimleri çalışma
zamanında gerçekleşir:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Çalışma zamanı şekilli 2B tensörler üzerinde denetimli matris çarpımı.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Yayın-toplama ve eksen 0 boyunca birleştirme.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Düz veriden bir `DynTensor<Float>` oluşturmak için
`DynTensor.from_slice(data, shape)` veya sıfırlarla doldurulmuş bir
tensör ayırmak için `DynTensor.zeros(shape)` kullanın — her iki
kurucu da `using [ComputeDevice]` gerektirir.

### Yaygın örüntüler {#common-patterns}

| Ne | Nasıl |
|---|---|
| Sabit boyutlu dizi | `[T; N]` |
| Statik vektör (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Statik matris (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Çalışma zamanı şekilli matris | `Matrix<T>` (`core.math.linalg`) |
| Çalışma zamanı şekilli N-B tensör | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### Ayrıca bakınız {#see-also}

- **[math → tensör](/tr/docs/stdlib/math#layer-4-tensor-system)** — `DynTensor<T>`
  / `Tensor<T>` işlemleri, yayın ve ayrıştırmalar.
- **[Bağımlı türler](/tr/docs/language/dependent-types)** — temel tür
  sistemi özelliği.
- **[Küçük sinir ağı öğreticisi](/tr/docs/tutorials/small-nn)** — bir
  eğitim döngüsünde tensörler.
