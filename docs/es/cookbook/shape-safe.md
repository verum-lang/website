---
title: "Arreglos con tipos dependientes seguros por forma"
description: "Vectores y matrices de dimensiones fijas con comprobación de formas en tiempo de compilación junto a DynTensor<T> con forma en tiempo de ejecución."
locale: "es"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/es/docs/cookbook/shape-safe"
---

# Arreglos seguros por forma {#shape-safe-arrays}

Los tipos dependientes y los parámetros de dimensión en tiempo de
compilación codifican las formas de arreglos y matrices en el propio tipo.
Las dimensiones incompatibles — como multiplicar una matriz `2 × 3` por
otra matriz `2 × 3` — se rechazan en tiempo de compilación en lugar de
fallar en tiempo de ejecución.

En la biblioteca estándar, las dimensiones conocidas en compilación viven
en los arreglos de tamaño fijo (`[T; N]`) y en `StaticVector<T, N>` /
`StaticMatrix<T, M, N>` de `core.math.linalg`. Los tensores N-dimensionales
en `core.math.tensor` (`DynTensor<T>`, con alias `Tensor<T>` y
`RuntimeShapedTensor<T>`) llevan su forma en tiempo de ejecución.

## Inicio rápido {#quick-start}

Construye valores `StaticVector<Float, 2>` y `StaticMatrix<Float, M, N>`
dimensionados en tiempo de compilación mediante `from_array` y `from_rows`,
toma prestados sus búferes de respaldo con `as_array()` y `as_rows()`, y
multiplica `2 × 3` por `3 × 2` en `2 × 2`:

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

### Tipo matriz estático {#static-matrix-type}

`core.math.linalg` define vectores y matrices dimensionados en tiempo de
compilación sobre arreglos de tamaño fijo, con cotas refinadas `meta USize`:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Definiciones base en core.math.linalg:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

También puedes definir un alias propio parametrizado con `meta` cuando
quieras un tipo de dominio más compacto:

```verum
/// Matriz M x N de T, forma conocida en tiempo de compilación.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Construcción {#construction}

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

`StaticMatrix.from_rows` recibe `[[T; N]; M]` directamente, de modo que
pasar un número incorrecto de filas o columnas produce un error de tipos
antes de ejecutar código.

### Multiplicación con inferencia de forma {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Multiplicación de matrices: (M x K) x (K x N) -> (M x N)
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

Llamar a `matmul_static(&a, &a)` falla en la comprobación de tipos porque
la dimensión interna `K` no puede unificar `3` con `2`: no hacen falta
comprobaciones en ejecución ni pruebas unitarias para descartar dimensiones
internas incompatibles.

### Refinamiento sobre dimensiones de forma {#refinement-on-shape-dimensions}

Añade un predicado de refinamiento al parámetro de dimensión `meta USize`
cuando una operación solo tenga sentido para formas no vacías o cuadradas:

```verum
mount core.math.linalg.{StaticMatrix};

/// Matriz cuadrada de tamaño estrictamente positivo N.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Difusión con restricciones de forma {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Sumar un vector fila de longitud N a cada fila de una matriz M x N.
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

Como ambos parámetros comparten `N: meta USize{N > 0}`, un vector de sesgo
cuya longitud no coincida con el número de columnas de la matriz es rechazado en
tiempo de compilación.

### Concatenación con aritmética a nivel de tipos {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// Apilar dos matrices por filas: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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

`M1 + M2` es aritmética a nivel de tipos: el compilador resuelve el número
combinado de filas durante la monomorfización.

### Tamaño dependiente en la firma de una función {#dependent-size-in-a-function-signature}

```verum
/// Devuelve un vector de ceros de longitud N conocida en compilación.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Tensores con forma en tiempo de ejecución con `DynTensor<T>` {#runtime-shaped-tensors-with-dyntensor}

Cuando las formas proceden de archivos, entrada del usuario o grafos de
tensores de rango N arbitrario, usa `DynTensor<T>` (alias `Tensor<T>`) de
`core.math.tensor`. Operaciones como `matmul`, `add` (con difusión estilo
NumPy), `expand`, `cat` y `det` son funciones libres sobre `&DynTensor<T>`,
y la comprobación de formas ocurre en tiempo de ejecución:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Multiplicación matricial comprobada sobre tensores 2D de forma dinámica.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Suma con difusión y concatenación a lo largo del eje 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Construye un `DynTensor<Float>` a partir de datos planos con
`DynTensor.from_slice(data, shape)` o asigna un tensor inicializado a ceros con
`DynTensor.zeros(shape)` — ambos constructores requieren `using [ComputeDevice]`.

### Patrones habituales {#common-patterns}

| Qué necesitas | Cómo expresarlo |
|---|---|
| Arreglo de tamaño fijo | `[T; N]` |
| Vector estático (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Matriz estática (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Matriz de forma dinámica | `Matrix<T>` (`core.math.linalg`) |
| Tensor N-D de forma dinámica | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### Véase también {#see-also}

- **[math → tensor](/es/docs/stdlib/math#layer-4-tensor-system)** —
  operaciones, difusión y descomposiciones sobre `DynTensor<T>` / `Tensor<T>`.
- **[Tipos dependientes](/es/docs/language/dependent-types)** — la
  característica subyacente del sistema de tipos.
- **[Tutorial de red neuronal pequeña](/es/docs/tutorials/small-nn)** — uso
  de tensores en un bucle de entrenamiento.
