---
title: Array con sicurezza di forma tramite tipi dipendenti
description: "Vettori e matrici a dimensione fissa con controlli di forma a tempo di compilazione accanto a DynTensor<T> con forma a runtime."
locale: "it"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/it/docs/cookbook/shape-safe"
---

# Array sicuri per forma {#shape-safe-arrays}

I tipi dipendenti e i parametri dimensionali a tempo di compilazione
codificano le forme di array e matrici nel tipo stesso. Dimensioni
incompatibili — come moltiplicare una matrice `2 × 3` per un'altra matrice
`2 × 3` — vengono rifiutate a tempo di compilazione invece di fallire a
runtime.

Nella libreria standard, le dimensioni a tempo di compilazione vivono
negli array a dimensione fissa (`[T; N]`) e in `StaticVector<T, N>` /
`StaticMatrix<T, M, N>` dentro `core.math.linalg`. I tensori
N-dimensionali in `core.math.tensor` (`DynTensor<T>`, con alias `Tensor<T>`
e `RuntimeShapedTensor<T>`) portano invece la propria forma a runtime.

## Avvio rapido {#quick-start}

Costruisci valori `StaticVector<Float, 2>` e `StaticMatrix<Float, M, N>`
dimensionati a tempo di compilazione tramite `from_array` e `from_rows`, prendi
in prestito i loro buffer sottostanti con `as_array()` e `as_rows()`, e
moltiplica `2 × 3` per `3 × 2` in `2 × 2`:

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

### Tipo matrice statica {#static-matrix-type}

`core.math.linalg` definisce vettori e matrici dimensionati a tempo di
compilazione e supportati da array a dimensione fissa, con limiti
dimensionali raffinati `meta USize`:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Definizioni di base in core.math.linalg:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

Puoi anche definire un alias meta-parametrizzato personalizzato quando vuoi
un tipo di dominio compatto:

```verum
/// Matrice M x N di T, con forma nota a tempo di compilazione.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Costruzione {#construction}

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

`StaticMatrix.from_rows` accetta direttamente `[[T; N]; M]`, quindi passare
il numero sbagliato di righe o colonne produce un errore di tipo prima che
venga eseguito qualsiasi codice.

### Moltiplicazione con inferenza della forma {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Moltiplicazione matriciale: (M x K) x (K x N) -> (M x N)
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

Chiamare `matmul_static(&a, &a)` fallisce il controllo dei tipi perché la
dimensione interna `K` non può unificare `3` con `2` — non serve alcuna
guardia a runtime o test unitario per escludere dimensioni interne
incompatibili.

### Raffinamento sulle dimensioni della forma {#refinement-on-shape-dimensions}

Associa un predicato di raffinamento al parametro dimensionale `meta USize`
quando un'operazione ha senso solo per forme non vuote o quadrate:

```verum
mount core.math.linalg.{StaticMatrix};

/// Matrice quadrata di dimensione N strettamente positiva.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Broadcasting con vincoli di forma {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Somma un vettore riga di lunghezza N a ogni riga di una matrice M x N.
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

Poiché entrambi i parametri condividono `N: meta USize{N > 0}`, un vettore
di bias la cui lunghezza non corrisponde al numero di colonne della matrice
viene rifiutato a tempo di compilazione.

### Concatenazione con aritmetica a livello di tipo {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// Impila due matrici per riga: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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

`M1 + M2` è aritmetica a livello di tipo — il compilatore risolve il
numero combinato di righe durante la monomorfizzazione.

### Dimensione dipendente nella firma di una funzione {#dependent-size-in-a-function-signature}

```verum
/// Restituisce un vettore nullo di lunghezza N nota a tempo di compilazione.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Tensori con forma a runtime tramite `DynTensor<T>` {#runtime-shaped-tensors-with-dyntensor}

Quando le forme provengono da file, input dell'utente o grafi tensoriali
di rango N arbitrario, usa `DynTensor<T>` (con alias `Tensor<T>`) da
`core.math.tensor`. Operazioni tensoriali come `matmul`, `add` (con
broadcasting in stile NumPy), `expand`, `cat` e `det` sono funzioni libere
su `&DynTensor<T>`, e i controlli di forma avvengono a runtime:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Moltiplicazione matriciale controllata su tensori 2D con forma a runtime.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Somma con broadcast e concatenazione lungo l'asse 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Costruisci un `DynTensor<Float>` da dati piatti con
`DynTensor.from_slice(data, shape)` oppure alloca un tensore riempito di
zeri con `DynTensor.zeros(shape)` — entrambi i costruttori richiedono
`using [ComputeDevice]`.

### Pattern comuni {#common-patterns}

| Che cosa | Come |
|---|---|
| Array a dimensione fissa | `[T; N]` |
| Vettore statico (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Matrice statica (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Matrice con forma a runtime | `Matrix<T>` (`core.math.linalg`) |
| Tensore N-D con forma a runtime | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### Vedi anche {#see-also}

- **[math → tensor](/it/docs/stdlib/math#layer-4-tensor-system)** —
  operazioni su `DynTensor<T>` / `Tensor<T>`, broadcasting e decomposizioni.
- **[Tipi dipendenti](/it/docs/language/dependent-types)** — la
  funzionalità sottostante del sistema di tipi.
- **[Tutorial piccola rete neurale](/it/docs/tutorials/small-nn)** —
  tensori in un ciclo di addestramento.
