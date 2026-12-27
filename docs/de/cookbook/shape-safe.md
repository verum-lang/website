---
title: Formensichere Arrays mit abhängigen Typen
description: "Vektoren und Matrizen mit festen Dimensionen und Dimensionsprüfungen zur Kompilierzeit neben zur Laufzeit geformtem DynTensor<T>."
locale: "de"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "bf8f1f3229e05fc3"
slug: "/de/docs/cookbook/shape-safe"
---

# Formensichere Arrays {#shape-safe-arrays}

Abhängige Typen und Dimensionsparameter zur Kompilierzeit kodieren Array-
und Matrixformen direkt im Typ. Inkompatible Dimensionen — etwa die
Multiplikation einer `2 × 3`-Matrix mit einer weiteren `2 × 3`-Matrix —
werden bereits zur Kompilierzeit zurückgewiesen statt erst zur Laufzeit
fehlzuschlagen.

In der Standardbibliothek leben Kompilierzeit-Dimensionen auf Arrays fester
Größe (`[T; N]`) sowie auf `StaticVector<T, N>` und `StaticMatrix<T, M, N>`
in `core.math.linalg`. N-dimensionale Tensoren in `core.math.tensor`
(`DynTensor<T>`, auch unter den Aliasen `Tensor<T>` und
`RuntimeShapedTensor<T>`) tragen ihre Form zur Laufzeit.

## Schnellstart {#quick-start}

Erstellen Sie zur Kompilierzeit dimensionierte `StaticMatrix<Float, 2, 3>`- und
`StaticMatrix<Float, 3, 2>`-Werte über `from_rows`, multiplizieren Sie sie zu einer
`StaticMatrix<Float, 2, 2>` und entpacken Sie die Zeilen mit `into_rows()`:

```verum
mount core.math.linalg.{StaticMatrix};

fn matmul_2x3_3x2(
    a: StaticMatrix<Float, 2, 3>,
    b: StaticMatrix<Float, 3, 2>,
) -> StaticMatrix<Float, 2, 2> {
    let ar = a.into_rows();
    let br = b.into_rows();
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
    let a: StaticMatrix<Float, 2, 3> = StaticMatrix.from_rows([
        [1.0, 2.0, 3.0],
        [4.0, 5.0, 6.0],
    ]);
    let b: StaticMatrix<Float, 3, 2> = StaticMatrix.from_rows([
        [7.0, 8.0],
        [9.0, 10.0],
        [11.0, 12.0],
    ]);
    let c = matmul_2x3_3x2(a, b).into_rows();
    assert_eq(c[0][0], 58.0);
    assert_eq(c[0][1], 64.0);
    assert_eq(c[1][0], 139.0);
    assert_eq(c[1][1], 154.0);
    print(f"shape-safe ok: c00={c[0][0]}, c11={c[1][1]}");
}
```

### Statischer Matrix-Typ {#static-matrix-type}

`core.math.linalg` definiert zur Kompilierzeit dimensionierte Vektoren und
Matrizen auf Basis von Arrays fester Größe mit verfeinerten
`meta USize`-Dimensionsschranken:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Kerndefinitionen in core.math.linalg:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

Sie können auch einen eigenen `meta`-parametrisierten Alias definieren, wenn
Sie einen kompakten Domänentyp bevorzugen:

```verum
/// M x N Matrix aus T, Form zur Kompilierzeit bekannt.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Konstruktion {#construction}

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

`StaticMatrix.from_rows` nimmt `[[T; N]; M]` direkt entgegen, sodass eine
falsche Zeilen- oder Spaltenzahl bereits vor dem Ausführen als Typfehler
gemeldet wird.

### Multiplikation mit Forminferenz {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Matrixmultiplikation: (M x K) x (K x N) -> (M x N)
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
                sum += a.data[i][k] * b.data[k][j];
            }
            out[i][j] = sum;
        }
    }
    StaticMatrix.from_rows(out)
}

let c = matmul_static(&a, &b);   // c: StaticMatrix<Float, 2, 2>
```

Ein Aufruf von `matmul_static(&a, &a)` scheitert bei der Typprüfung, weil
die innere Dimension `K` nicht gleichzeitig `3` und `2` sein kann — es sind
weder Laufzeitwächter noch Unit-Tests nötig, um inkompatible innere
Dimensionen auszuschließen.

### Verfeinerung auf Formdimensionen {#refinement-on-shape-dimensions}

Versehen Sie den `meta USize`-Dimensionsparameter mit einem
Verfeinerungsprädikat, wenn eine Operation nur für nichtleere oder
quadratische Formen sinnvoll ist:

```verum
mount core.math.linalg.{StaticMatrix};

/// Quadratische Matrix mit strikt positiver Größe N.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.data[i][i];
    }
    sum
}
```

### Broadcasting mit Formbedingungen {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Zeilenvektor der Länge N zu jeder Zeile einer M x N Matrix addieren.
fn add_row_bias<M: meta USize{M > 0}, N: meta USize{N > 0}>(
    a: &StaticMatrix<Float, M, N>,
    bias: &StaticVector<Float, N>,
) -> StaticMatrix<Float, M, N> {
    let mut out = [[0.0; N]; M];
    for i in 0..M {
        for j in 0..N {
            out[i][j] = a.data[i][j] + bias.data[j];
        }
    }
    StaticMatrix.from_rows(out)
}
```

Da beide Parameter dasselbe `N: meta USize{N > 0}` teilen, wird ein Bias-Vektor,
dessen Länge nicht zur Spaltenzahl der Matrix passt, zur Kompilierzeit
zurückgewiesen.

### Konkatenation mit Typ-Arithmetik {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// Zwei Matrizen zeilenweise stapeln: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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
        out[i] = a.data[i];
    }
    for i in 0..M2 {
        out[M1 + i] = b.data[i];
    }
    StaticMatrix.from_rows(out)
}
```

`M1 + M2` ist Arithmetik auf Typebene — der Compiler löst die kombinierte
Zeilenzahl bei der Monomorphisierung auf.

### Abhängige Größe in einer Funktionssignatur {#dependent-size-in-a-function-signature}

```verum
/// Nullvektor der Kompilierzeit-Länge N zurückgeben.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Zur Laufzeit geformte Tensoren mit `DynTensor<T>` {#runtime-shaped-tensors-with-dyntensor}

Wenn Formen aus Dateien, Benutzereingaben oder beliebigen N-dimensionalen
Tensorgraphen stammen, verwenden Sie `DynTensor<T>` (Alias `Tensor<T>`) aus
`core.math.tensor`. Tensor-Operationen wie `matmul`, `add` (mit
NumPy-artigem Broadcasting), `expand`, `cat` und `det` sind freie
Funktionen über `&DynTensor<T>`, und die Formprüfungen finden zur Laufzeit
statt:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Geprüfte Matrixmultiplikation über zur Laufzeit geformte 2D-Tensoren.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Broadcast-Addition und Konkatenation entlang Achse 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Erzeugen Sie ein `DynTensor<Float>` aus flachen Daten mit
`DynTensor.from_slice(data, shape)` oder allokieren Sie einen mit Nullen
gefüllten Tensor mit `DynTensor.zeros(shape)` — beide Konstruktoren erfordern
`using [ComputeDevice]`.

### Typische Muster {#common-patterns}

| Anwendungsfall | Typ |
|---|---|
| Array fester Größe | `[T; N]` |
| Statischer Vektor (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Statische Matrix (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Zur Laufzeit geformte Matrix | `Matrix<T>` (`core.math.linalg`) |
| Zur Laufzeit geformter N-D-Tensor | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### Siehe auch {#see-also}

- **[math → tensor](/de/docs/stdlib/math#layer-4-tensor-system)** —
  Operationen, Broadcasting und Zerlegungen auf `DynTensor<T>` / `Tensor<T>`.
- **[Abhängige Typen](/de/docs/language/dependent-types)** — die zugrunde
  liegende Typsystem-Funktion.
- **[Kleines-NN-Tutorial](/de/docs/tutorials/small-nn)** — Tensoren in einer
  Trainingsschleife.
