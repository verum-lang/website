---
title: "Arreglos con tipos dependientes seguros por forma"
description: "Formas de matrices y tensores como tipos: la multiplicación incompatible es un error de compilación."
locale: "es"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "b654b610e6306176"
slug: "/es/docs/cookbook/shape-safe"
---

# Arreglos seguros por forma {#shape-safe-arrays}

Los tipos dependientes codifican las formas de los arreglos en tiempo de
compilación. El ejemplo clásico: multiplicación de matrices que rechaza formas
incompatibles sin ninguna comprobación en tiempo de ejecución.

### Tipo matriz estático {#static-matrix-type}

```verum
mount core.math.tensor.*;

/// Matriz M x N de T, forma conocida en tiempo de compilación.
type Matrix<const M: Int, const N: Int, T> is Tensor<T, [M, N]>;
```

`Tensor<T, Shape>` en Verum ya lleva la forma en el tipo. `Matrix` es
simplemente un alias más amigable.

### Construcción {#construction}

```verum
let a: Matrix<2, 3, Float> = Tensor.from_slice<Float, [2, 3]>(&[
    1.0, 2.0, 3.0,
    4.0, 5.0, 6.0,
]);

let b: Matrix<3, 2, Float> = Tensor.from_slice<Float, [3, 2]>(&[
    7.0,  8.0,
    9.0, 10.0,
    11.0, 12.0,
]);
```

### Multiplicación con inferencia de forma {#multiplication-with-shape-inference}

```verum
/// Multiplicación de matrices: (M x K) × (K x N) -> (M x N)
fn matmul<const M: Int, const K: Int, const N: Int>(
    a: &Matrix<M, K, Float>,
    b: &Matrix<K, N, Float>,
) -> Matrix<M, N, Float> {
    a.matmul(b)      // op. tensorial de stdlib; forma demostrada en compilación
}

let c = matmul(&a, &b);          // c: Matrix<2, 2, Float>
```

Intenta llamar a `matmul(&a, &a)`: se espera un rechazo por incompatibilidad de
formas en tiempo de compilación. La transcripción de esta página para ese error
se ha eliminado en lugar de corregirse: cada transcripción `error[V####]: ...
--> file:line:col` revisada en otros lugares de este sitio resultó tener un
formato fabricado (la salida real de `verum verify` es un informe por función
con un contraejemplo sin formato de fuente, no un diagnóstico anclado al código
fuente — consulta [tooling → LSP](/es/docs/tooling/lsp#diagnostics) para ver un
ejemplo capturado), y este caso concreto no se reprodujo de forma independiente
antes de detectar ese patrón.

El error se produce en **tiempo de compilación**. No hacen falta pruebas.

### Refinamiento en las dimensiones de forma {#refinement-on-shape-dimensions}

```verum
/// Matriz cuadrada de tamaño N.
type SquareMatrix<const N: Int, T> is Matrix<N, N, T>
    where N > 0;

fn determinant<const N: Int { self > 0 }>(m: &SquareMatrix<N, Float>) -> Float {
    // La forma es [N, N]; puede manejarse con seguridad mediante descomposición LU.
    m.det()
}
```

### Broadcasting con restricciones de forma {#broadcasting-with-shape-constraints}

```verum
/// Suma elemento a elemento con broadcasting.
fn add_broadcast<const M: Int, const N: Int>(
    a: &Matrix<M, N, Float>,
    b: &Tensor<Float, [N]>,          // vector fila
) -> Matrix<M, N, Float> {
    a + b.broadcast<[M, N]>()
}
```

La llamada `broadcast<shape![M, N]>()` indica al compilador la forma de
destino; si la forma de origen no puede hacer broadcast hacia ella, se produce
un error de compilación.

### Concatenación {#concatenation}

```verum
/// Apila dos matrices por filas.
fn vstack<const M1: Int, const M2: Int, const N: Int>(
    a: &Matrix<M1, N, Float>,
    b: &Matrix<M2, N, Float>,
) -> Matrix<M1 + M2, N, Float> {
    concat(&[a, b], axis = 0)
}
```

`{M1 + M2}` es aritmética a nivel de tipos: el compilador la resuelve durante
la monomorfización.

### Formas dinámicas cuando las necesitas {#dynamic-shapes-when-you-need-them}

```verum
/// Misma función, formas dinámicas. Falla en ejecución si son incompatibles.
fn matmul_dyn(a: &DynTensor<Float>, b: &DynTensor<Float>) -> Result<DynTensor<Float>, Error> {
    if a.shape().dim(-1) != b.shape().dim(0) {
        return Result.Err(Error.new(&"shape mismatch"));
    }
    Result.Ok(a.matmul(b))
}
```

Usa `DynTensor<T>` cuando las formas no se conocen hasta el tiempo de ejecución
(p. ej., tensores cargados desde un archivo). Mézclalos libremente con tensores
estáticos: `tensor.to_dyn()` y `tensor.try_reshape_static<Shape>()` realizan la
conversión.

### Tipo dependiente en la firma de función {#dependent-type-in-function-signature}

```verum
/// Devuelve un vector de ceros de longitud n (n determinada en el punto de llamada).
fn zeros<const n: Int { self >= 0 }>() -> Tensor<Float, [n]> {
    Tensor.zeros<Float, [n]>()
}

let z: Tensor<Float, [10]> = zeros<10>();
```

### Patrones habituales {#common-patterns}

| Qué | Cómo |
|---|---|
| Vector de tamaño fijo | `Tensor<T, shape![N]>` |
| Matriz de tamaño fijo | `Matrix<M, N, T>` (alias anterior) |
| Matriz por lotes | `Tensor<T, shape![B, M, N]>` |
| Forma en tiempo de ejecución | `DynTensor<T>` |
| Polimórfico en forma | `fn f<const S: Shape>(t: &Tensor<T, S>)` |

### Véase también {#see-also}

- **[math → tensor](/es/docs/stdlib/math#layer-4-tensor-system)**
- **[Tipos dependientes](/es/docs/language/dependent-types)** — la
  característica subyacente del sistema de tipos.
- **[Tutorial de red neuronal pequeña](/es/docs/tutorials/small-nn)** — uso
  real de tensores con tipos de forma en entrenamiento.
