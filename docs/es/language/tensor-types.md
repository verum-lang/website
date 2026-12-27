---
sidebar_position: 11
title: Tipos tensor
description: Literales de tensores en CPU, inferencia de forma y diagnóstico de operaciones elemento a elemento.
locale: "es"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/es/docs/language/tensor-types"
---

# Tipos tensor {#tensor-types}

En CPU, escribe `tensor<2,3> Float32` antes de los valores para crear dos filas y tres columnas.

## ¿Por qué tensores con tipado de forma? {#why-shape-typed-tensors}

El compilador sigue la forma a través de los enlaces `let` y señala los ejes incompatibles en la expresión que combina los operandos.

## El tipo {#the-type}

La forma `[2,3]` tiene rango 2. Un literal admite hasta 8 ejes. Elige el mismo tipo para ambos operandos entre `Float32`, `Float64` y `Float`.

## Primer ejemplo: producto punto con comprobación de forma {#first-example-shape-checked-dot-product}

Multiplica cada fila por los pesos. La segunda comienza en el índice lineal 3. Sus productos suman `4 + 10 + 18 = 32`. El programa devuelve 0 si la suma coincide.

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## Referencia rápida de operaciones tensoriales {#tensor-ops-reference}

| Operación | Regla de forma | Ejemplo | Diagnóstico ante discrepancia |
|---|---|---|---|
| Elemento a elemento `+`, `-`, `*`, `/` | Difusión alineada a la derecha; el tamaño `1` se expande | `[2,3] * [3] → [2,3]` | `E405` con dimensiones incompatibles &gt; 1 |
| Multiplicación matricial | Contrae la dimensión interior | `[2,3] × [3,4] → [2,4]` | Discrepancia de forma antes de la ejecución |
| Reducción por eje | Elimina el eje reducido | `[2,3] → [2]` | Eje fuera de los límites del rango |
| Remodelado (Reshape) | Conserva el número total de elementos | `[2,3] → [6]` | Discrepancia en el recuento de elementos |
| Literal relleno de ceros | `{}` vacío inicializa todos los elementos a `0.0` | `tensor<2,3> Float32 {}` | Rango &gt; 8 rechazado |

## Aritmética de formas {#shape-arithmetic}

Multiplica las dimensiones para contar los elementos. Las formas `[2,3]` y `[3,2]` contienen seis valores con ejes distintos.

## Difusión (Broadcasting) {#broadcasting}

Para `+`, `-`, `*` y `/`, alinea los ejes por la derecha. Los ejes que faltan a la izquierda tienen tamaño 1. Los tamaños iguales coinciden y el tamaño 1 se expande hasta el del otro eje. Dos tamaños distintos mayores que 1 provocan `E405` antes de ejecutar el programa.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## Multiplicación matricial {#matrix-multiplication}

La multiplicación matricial contrae un eje. Aquí `*` multiplica los elementos correspondientes y conserva ambos ejes.

```text
[2,3] × [3,4] → [2,4]
```

## Reducciones {#reductions}

La suma por filas da dos valores. El ejemplo solo lee los tres productos de la segunda fila.

```text
[2,3] → [2]
```

## Remodelado (Reshape) {#reshape}

Cambiar la forma conserva el número de elementos sin transponer la matriz.

```text
[2,3] → [6]
```

## Literales de tensor {#tensor-literals}

Escribe valores de coma flotante explícitos como `1.0`. Un inicializador vacío llena el tensor de ceros.

```text
tensor<2,3> Float32 {}
```

## Interacción con tipos dependientes {#interaction-with-dependent-types}

La inferencia parte de tamaños concretos. Las igualdades simbólicas requieren una justificación aparte.

## Interacción con autodiff {#interaction-with-autodiff}

Comprueba la forma del gradiente por separado. Una suma puede ocultar un error de eje.

## Recetario {#cookbook}

Estas formas muestran cómo aplicar un sesgo o una máscara.

### Una capa totalmente conectada {#a-fully-connected-layer}

Aplica un sesgo por columna a las cuatro muestras.

```text
[4,3] + [3] → [4,3]
```

### Una cabeza de atención multicabeza {#a-multi-head-attention-head}

Comparte una máscara cuadrada entre lotes y cabezas de atención.

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### Convolución (simplificada) {#convolution-simplified}

Si los canales preceden a los ejes espaciales, usa un sesgo por canal y dimensiones espaciales unitarias.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## Interacción con otras características {#interaction-with-other-features}

Nombra los resultados intermedios con `let` para localizar la operación incompatible.

## Errores frecuentes {#common-pitfalls}

### «El compilador dice que `[3, 4]` y `[A, B]` no unifican» {#the-compiler-says-3-4-and-a-b-don-t-unify}

Especifica tamaños concretos en el literal y revisa cada operando.

### «Mi `reshape` falla aunque los productos coinciden» {#my-reshape-fails-even-though-the-products-match}

Comprueba también la disposición de los datos y el orden de los ejes.

### «La difusión dice 'dimension 2: 7 vs 7' y aun así falla» {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Compara todos los ejes. Aquí coinciden los últimos tamaños y difieren los primeros.

```text
[2,7] + [3,7] → E405
```

### «`shape[0]` compiló, pero `shape[i]` se queja» {#shape-0-compiled-but-shape-i-complains}

Comprueba que el índice calculado sea mayor o igual que cero y menor que el rango.

## Configuración del verificador de formas {#shape-verifier-configuration}

Guarda el ejemplo como `tensor_example.vr` y ejecuta `verum check tensor_example.vr`. Sustituye los pesos por `tensor<2> Float32 { 1.0, 2.0 }` para ver `E405`.

## Estado de implementación {#implementation-status}

La comprobación cubre literales en CPU y expresiones elemento a elemento. Las anotaciones de tipo y los tensores dinámicos tienen sus propias reglas.

## Preguntas frecuentes {#faq}

**¿Cómo pondero las filas?** Usa `[2,1]`. Un vector `[2]` se alinearía con las tres columnas.

## Véase también {#see-also}

- [Tipos](./types.md)
- [Tipos de refinamiento](./refinement-types.md)
- [Tipos dependientes](./dependent-types.md)
- [Tutorial de red neuronal pequeña](../tutorials/small-nn.md)
- [Referencia de la gramática — Tipos](../reference/grammar-ebnf.md#2-7-types)
