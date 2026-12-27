---
title: Tablice z typami zależnymi bezpiecznymi pod względem kształtu
description: "Wektory i macierze o stałych wymiarach ze sprawdzaniem kształtu w czasie kompilacji obok tensorów DynTensor<T> o kształcie określanym w czasie wykonania."
locale: "pl"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/pl/docs/cookbook/shape-safe"
---

# Tablice bezpieczne pod względem kształtu {#shape-safe-arrays}

Typy zależne i parametry wymiarów znane w czasie kompilacji kodują kształty
tablic i macierzy bezpośrednio w samym typie. Niezgodne wymiary — takie jak
mnożenie macierzy `2 × 3` przez inną macierz `2 × 3` — są odrzucane w czasie
kompilacji, zamiast kończyć się błędem w czasie wykonania.

W bibliotece standardowej wymiary czasu kompilacji znajdują się w tablicach
o stałym rozmiarze (`[T; N]`) oraz w typach `StaticVector<T, N>` /
`StaticMatrix<T, M, N>` w `core.math.linalg`. Tensory *N*-wymiarowe w
`core.math.tensor` (`DynTensor<T>`, aliasowane jako `Tensor<T>` oraz
`RuntimeShapedTensor<T>`) przechowują swój kształt w czasie wykonania.

## Szybki start {#quick-start}

Utwórz wartości `StaticVector<Float, 2>` oraz `StaticMatrix<Float, M, N>` o wymiarach
znanych w czasie kompilacji za pomocą `from_array` i `from_rows`, pożycz ich
bufory bazowe metodami `as_array()` oraz `as_rows()`, a następnie pomnóż
macierz `2 × 3` przez `3 × 2`, uzyskując `2 × 2`:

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

### Statyczny typ macierzy {#static-matrix-type}

Moduł `core.math.linalg` definiuje wektory i macierze o rozmiarze znanym w
czasie kompilacji, oparte na tablicach o stałym rozmiarze, z uściślonymi
ograniczeniami wymiarów `meta USize`:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Podstawowe definicje w core.math.linalg:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

Możesz także zdefiniować własny alias z parametrem meta, gdy potrzebujesz
zwięzłego typu dziedziny:

```verum
/// Macierz M x N elementów T o kształcie znanym w czasie kompilacji.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Konstrukcja {#construction}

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

`StaticMatrix.from_rows` przyjmuje bezpośrednio `[[T; N]; M]`, więc przekazanie
niewłaściwej liczby wierszy lub kolumn powoduje błąd typu jeszcze przed
uruchomieniem jakiegokolwiek kodu.

### Mnożenie z wnioskowaniem kształtu {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Mnożenie macierzy: (M x K) x (K x N) -> (M x N)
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

Wywołanie `matmul_static(&a, &a)` nie przechodzi kontroli typów, ponieważ
wewnętrzny wymiar `K` nie może zunifikować `3` z `2` — nie potrzeba żadnego
sprawdzenia w czasie wykonania ani testu jednostkowego, aby wykluczyć niezgodne
wymiary wewnętrzne.

### Uściślenia wymiarów kształtu {#refinement-on-shape-dimensions}

Dołącz predykat uściślający do parametru wymiaru `meta USize`, gdy
operacja ma sens wyłącznie dla kształtów niepustych lub kwadratowych:

```verum
mount core.math.linalg.{StaticMatrix};

/// Macierz kwadratowa o ściśle dodatnim rozmiarze N.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Rozgłaszanie (broadcasting) z więzami kształtu {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Dodaj wektor wierszowy długości N do każdego wiersza macierzy M x N.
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

Ponieważ oba parametry współdzielą `N: meta USize{N > 0}`, wektor obciążenia (bias),
którego długość nie odpowiada liczbie kolumn macierzy, jest odrzucany w czasie
kompilacji.

### Konkatenacja z arytmetyką na poziomie typów {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// Złóż dwie macierze wierszowo: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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

`M1 + M2` to arytmetyka na poziomie typów — kompilator wyznacza łączną liczbę
wierszy podczas monomorfizacji.

### Rozmiar zależny w sygnaturze funkcji {#dependent-size-in-a-function-signature}

```verum
/// Zwróć wektor zerowy o długości N znanej w czasie kompilacji.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Tensory o kształcie w czasie wykonania z `DynTensor<T>` {#runtime-shaped-tensors-with-dyntensor}

Gdy kształty pochodzą z plików, danych wejściowych użytkownika lub dowolnych
grafów tensorowych rzędu *N*, użyj `DynTensor<T>` (aliasowanego jako
`Tensor<T>`) z `core.math.tensor`. Operacje tensorowe takie jak `matmul`,
`add` (z rozgłaszaniem w stylu NumPy), `expand`, `cat` oraz `det` są
wolnymi funkcjami działającymi na `&DynTensor<T>`, a sprawdzanie kształtów
odbywa się w czasie wykonania:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Sprawdzane mnożenie macierzy dla tensorów 2D o kształcie w czasie wykonania.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Dodawanie z rozgłaszaniem i konkatenacja wzdłuż osi 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Utwórz `DynTensor<Float>` z płaskich danych za pomocą
`DynTensor.from_slice(data, shape)` albo zaalokuj tensor wypełniony zerami
przez `DynTensor.zeros(shape)` — oba konstruktory wymagają
`using [ComputeDevice]`.

### Typowe wzorce {#common-patterns}

| Co | Jak |
|---|---|
| Tablica o stałym rozmiarze | `[T; N]` |
| Wektor statyczny (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Macierz statyczna (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Macierz o kształcie czasu wykonania | `Matrix<T>` (`core.math.linalg`) |
| Tensor N-wymiarowy czasu wykonania | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### Zobacz także {#see-also}

- **[math → tensor](/pl/docs/stdlib/math#layer-4-tensor-system)** — operacje na
  `DynTensor<T>` / `Tensor<T>`, rozgłaszanie i dekompozycje.
- **[Typy zależne](/pl/docs/language/dependent-types)** — mechanizm systemu
  typów leżący u podstaw.
- **[Samouczek: mała sieć neuronowa](/pl/docs/tutorials/small-nn)** — tensory
  w pętli trenowania.
