---
sidebar_position: 11
title: Tipos tensor
description: "Arreglos multidimensionales con tipado de forma, comprobación de formas en tiempo de compilación y costo cero en tiempo de ejecución para errores de forma."
locale: "es"
canonicalId: "language/tensor-types"
canonicalSha256: "b117c5ed8919bec9"
slug: "/es/docs/language/tensor-types"
---

# Tipos tensor {#tensor-types}

> **En resumen.** Un tipo tensor `Tensor<Float32, [3, 224, 224]>` describe
> un arreglo tridimensional de flotantes de 32 bits con la forma dada.
> Las incompatibilidades de forma —multiplicación matricial incompatible, eje
> incorrecto para una reducción, difusión (*broadcasting*) rota— son
> detectadas por el comprobador de tipos antes de que el programa se ejecute.
> En tiempo de ejecución, un tensor es simplemente un búfer contiguo más
> pasos (*strides*) conocidos en tiempo de compilación.

```verum
// Forma estática — el sistema de tipos la hace cumplir.
fn image_channels(img: Tensor<Float32, [3, H, W]>) -> Int { 3 }

// Polimórfico en la forma — H y W pueden variar, el compilador lleva la cuenta.
fn resize<H, W>(img: Tensor<Float32, [3, H, W]>);
             -> Tensor<Float32, [3, 224, 224]> { ... }

// Matmul: las dimensiones internas deben coincidir, o el comprobador de tipos lo rechaza.
fn matmul<M, K, N>(a: Tensor<Float32, [M, K]>,
                   b: Tensor<Float32, [K, N]>)
               -> Tensor<Float32, [M, N]> { ... }
```

:::info{title="Estado"}
Conectado de extremo a extremo a través del sistema de tipos:
`Tensor<Element, [Shape]>` se analiza sintácticamente, se comprueba su tipo
y valida la aritmética de formas en tiempo de compilación en más de 40
pruebas VBC de extremo a extremo. La aritmética de formas en tiempo de
compilación es **estable**; la inferencia de difusión (*broadcasting*) está
**madurando**; el indexado refinado por forma (`t[i]` con `i < shape[0]`) es
**experimental**.
:::

## ¿Por qué tensores con tipado de forma? {#why-shape-typed-tensors}

La gran mayoría de los errores en aprendizaje automático son errores de forma:
lote (*batch*) vs. sin lote, multiplicación matricial transpuesta, eje
incorrecto para `sum` o `mean`, difusión incompatible. NumPy y PyTorch los
convierten en `ValueError` en tiempo de ejecución, a menudo dentro de un
bucle de entrenamiento tras una hora de cómputo.

| Clase de error | NumPy/PyTorch | Verum |
|---|---|---|
| `a @ b` con dimensiones internas incompatibles | `ValueError` en tiempo de ejecución | Error de compilación, forma visible |
| `sum(x, axis=5)` sobre `x` de rango 3 | Error en tiempo de ejecución | Error de compilación |
| Difusión entre `[4, 3, 1]` y `[4, 5]` | Error en tiempo de ejecución | Error de compilación |
| Desfase por uno al rebanar un lote | Salida errónea silenciosa | Error de compilación o error de índice refinado |
| `.unsqueeze` olvidado | Deriva de forma en la siguiente operación | Error de compilación |

El tipado de formas traslada todo esto al tiempo de compilación. El costo en
tiempo de ejecución es **cero** —las formas existen únicamente en el sistema
de tipos.

## El tipo {#the-type}

```ebnf
tensor_type_expr    = 'tensor' , '<' , shape_params , '>' , type_expr ;
shape_params    = expression_list ;
dimension           = integer_lit | identifier | meta_arith_expr ;
```

Dos formas superficiales equivalentes:

```verum
// forma genérica — usa una lista a nivel de tipo
Tensor<Float32, [3, 224, 224]>

// forma explícita — refleja la sintaxis del literal de tensor
tensor<3, 224, 224> Float32
```

Ambas se elaboran al mismo nodo `Type.Tensor`. Use la forma genérica en
código general; use la forma explícita en contextos numéricos donde la
semejanza con el literal facilite la lectura.

## Primer ejemplo: producto punto con comprobación de forma {#first-example-shape-checked-dot-product}

```verum
fn dot<N>(a: Tensor<Float32, [N]>, b: Tensor<Float32, [N]>) -> Float32 {
    let mut acc = 0.0;
    for i in 0..N { acc += a[i] * b[i]; }
    acc
}

let x: Tensor<Float32, [3]> = tensor<3> Float32 { 1.0, 2.0, 3.0 };
let y: Tensor<Float32, [3]> = tensor<3> Float32 { 4.0, 5.0, 6.0 };
let z = dot(x, y);  // ok, N = 3 inferido

let w: Tensor<Float32, [4]> = tensor<4> Float32 { 1, 2, 3, 4 };
// dot(x, w);  // ERROR: expected Tensor<_, [3]>, found Tensor<_, [4]>
```

## Aritmética de formas {#shape-arithmetic}

Las formas son expresiones en tiempo de compilación sobre números naturales e
identificadores enlazados. Verum admite los operadores habituales dentro de
posiciones de forma:

```verum
fn concat<A, B>(
    a: Tensor<Float32, [A]>,
    b: Tensor<Float32, [B]>,
) -> Tensor<Float32, [A + B]> { ... }

fn reshape_flat<H, W>(
    img: Tensor<Float32, [3, H, W]>,
) -> Tensor<Float32, [3 * H * W]> { ... }

fn kron<A, B, C, D>(
    x: Tensor<Float32, [A, B]>,
    y: Tensor<Float32, [C, D]>,
) -> Tensor<Float32, [A * C, B * D]> { ... }
```

Los operadores disponibles en posiciones de forma son los mismos que en la
meta-aritmética: `+`, `-`, `*`, `/` (división entera) y agrupación entre
paréntesis. La igualdad entre expresiones de forma utiliza SMT, por lo que
`[A + B]` y `[B + A]` se unifican.

## Difusión (Broadcasting) {#broadcasting}

La difusión es comprobada por `tensor_shape_checker`. Dos reglas:

1. Las formas se alinean por la derecha. Las dimensiones iniciales faltantes
   son implícitamente `1`.
2. Las dimensiones se alinean si son iguales o si cualquiera de ellas es `1`.

El comprobador calcula simbólicamente la forma de difusión:

```verum
// Tipos de entrada
let x: Tensor<Float32, [4, 3, 1]>;
let y: Tensor<Float32, [   3, 5]>;

// Forma de salida calculada en tiempo de compilación
let z: Tensor<Float32, [4, 3, 5]> = x + y;
```

Una difusión fallida está *destinada* a ser un error de compilación que
señale el eje infractor.

:::danger{title="no lo es, y el programa hace fallar al"}
compilador en tiempo de ejecución
El texto anterior aquí decía que el mensaje siguiente era «ilustrativo en
lugar de una transcripción capturada» porque dos intentos de construir una
incompatibilidad tropezaron con problemas de sintaxis no relacionados.
Construido con la propia forma de literal de tensor de la gramática, produce
esto:

```verum
let a = tensor<2, 3> Float32 { };
let b = tensor<5, 4> Float32 { };
let c = a + b;                      // ejes 2vs5 y 3vs4, sin difusión
```

    verum check   limpio, cero diagnósticos

por lo que el diagnóstico prometido no aparece.

**El comportamiento en tiempo de ejecución es peor, y no tiene que ver con
las formas en absoluto.** Acotado con controles después de que la primera
lectura de esta medición fuera errónea:

| programa | `verum run` |
|---|---|
| sin ningún tensor | se ejecuta |
| `let a = tensor<2, 3> Float32 { };` y nada más | **ICE** |
| lo mismo con un cuerpo relleno `{ [[1.0, …], …] }` | **ICE** |
| dos tensores de la misma forma sumados | **ICE** |
| dos tensores incompatibles sumados | **ICE** |

    internal compiler error (worker thread panicked): Expected int, got Some(0)

Un literal de tensor no sobrevive a la ejecución, con o sin datos, con o sin
aritmética. Por lo tanto, hoy en día ni siquiera se puede alcanzar la cuestión
de las formas en tiempo de ejecución —que `verum check` acepte una
incompatibilidad es todo el comportamiento de forma observable.

**La forma de anotación `Tensor<T, [dims]>` usada a lo largo de esta página
no transporta las formas en absoluto.** `Tensor<Float32, [4, 3, 1]>` se
resuelve a `DynTensor<Float32, [Int; 3]>` —el rango sobrevive, los tamaños no.
Únicamente el literal `tensor<2, 3> Float32 { }` produce un tipo portador de
forma (`Tensor<Float32, Const<Int>, Const<Int>>`), e incluso ahí los tamaños
son `Const<Int>` en lugar de las propias constantes.

Hasta que esto se repare, trate las formas en una anotación de tensor como
documentación para el lector, no como una restricción que el compilador vaya
a hacer cumplir —y espere un colapso en lugar de un diagnóstico cuando
discrepen.
:::

El mensaje que el comprobador está destinado a producir:

```
error<E1311>: cannot broadcast shapes [4, 3, 1] and [4, 5]
  --> src/net.vr:18:13
   |
18 |     let z = x + y;
   |             ^^^^^ dimension 1: 3 vs 5 (neither is 1)
   = note: broadcasting requires each axis to be equal or one of
           the operands to be 1 at that axis.
```

## Multiplicación matricial {#matrix-multiplication}

```verum
fn matmul<M, K, N>(
    a: Tensor<Float32, [M, K]>,
    b: Tensor<Float32, [K, N]>,
) -> Tensor<Float32, [M, N]> { ... }

let a: Tensor<Float32, [3, 4]> = ...;
let b: Tensor<Float32, [4, 5]> = ...;
let c = matmul(a, b);  // Tensor<Float32, [3, 5]>, inferido

let d: Tensor<Float32, [6, 5]> = ...;
// matmul(a, d); // ERROR: incompatibilidad de dims internas: 4 vs 6
```

La multiplicación matricial por lotes sigue el mismo patrón con dimensiones
iniciales de difusión:

```verum
fn bmm<B, M, K, N>(
    a: Tensor<Float32, [B, M, K]>,
    b: Tensor<Float32, [B, K, N]>,
) -> Tensor<Float32, [B, M, N]> { ... }
```

## Reducciones {#reductions}

Las reducciones contraen un eje elegido. El eje es un entero en tiempo de
compilación; el comprobador verifica que esté dentro del rango:

```verum
fn sum_axis<Rank, Axis, S: Shape<Rank>>(
    t: Tensor<Float32, S>,
) -> Tensor<Float32, S.without(Axis)>
    where Axis < Rank;
```

`S.without(Axis)` es una función a nivel de tipo sobre formas: elimina el
elemento en `Axis`. Especificado en tiempo de compilación, verificado por el
comprobador.

## Remodelado (Reshape) {#reshape}

```verum
fn reshape<OldShape, NewShape>(
    t: Tensor<Float32, OldShape>,
) -> Tensor<Float32, NewShape>
    where product(OldShape) == product(NewShape);
```

El predicado `product(...)` garantiza la preservación del número de elementos
—comprobado por SMT en tiempo de compilación.

## Literales de tensor {#tensor-literals}

Los literales de tensor emparejan una forma explícita con elementos anidados:

```verum
let eye3: Tensor<Float32, [3, 3]> = tensor<3, 3> Float32 {
    1.0, 0.0, 0.0,
    0.0, 1.0, 0.0,
    0.0, 0.0, 1.0,
};

let batch: Tensor<Int, [2, 3]> = tensor<2, 3> Int {
    [1, 2, 3],
    [4, 5, 6],
};
```

El número de elementos debe ser igual a `∏ shape_i`, verificado en tiempo de
análisis sintáctico. Los literales pueden ser arreglos anidados (estilo
PyTorch) o planos (estilo BLAS); ambos son aceptados.

## Interacción con tipos dependientes {#interaction-with-dependent-types}

Las dimensiones de forma son (normalmente) a nivel de tipo; cuando necesita
una **dimensión con valor en tiempo de ejecución** utiliza tipos dependientes:

```verum
fn concat_dyn(a: Tensor<Float32, [n]>, b: Tensor<Float32, [m]>)
            -> Tensor<Float32, [n + m]>
    where n: Nat, m: Nat;
```

`n` y `m` son índices con tipado dependiente; la forma de retorno se calcula
a partir de ellos. En tiempo de ejecución, las dimensiones pasan a ser enteros
ordinarios transportados junto al búfer.

## Interacción con autodiff {#interaction-with-autodiff}

Los tipos tensor interactúan con `@grad` y `@jit`:

```verum
@grad
fn loss(x: Tensor<Float32, [Batch, 10]>, w: Tensor<Float32, [10, 1]>)
       -> Tensor<Float32, [Batch, 1]>
{
    matmul(x, w)
}
```

Las formas de los gradientes se calculan a partir de las formas hacia
adelante, proporcionándole pasadas hacia atrás tipadas estáticamente.

## Recetario {#cookbook}

### Una capa totalmente conectada {#a-fully-connected-layer}

```verum
type Linear<In, Out> is {
    weight: Tensor<Float32, [Out, In]>,
    bias:   Tensor<Float32, [Out]>,
};

implement Linear<In, Out> {
    fn forward<Batch>(&self, x: Tensor<Float32, [Batch, In]>)
                           -> Tensor<Float32, [Batch, Out]>
    {
        matmul(x, self.weight.transpose()) + self.bias
    }
}
```

Cada forma en `forward` está *destinada* a comprobarse frente a la declaración
de la capa, de modo que una incompatibilidad de forma en el bucle de
entrenamiento aflore como un error de compilación en la definición de la capa.
Véase la medición en la sección de difusión más arriba: las formas escritas en
una anotación `Tensor<T, [dims]>` no se transportan hoy al tipo, por lo que
esta comprobación aún no ocurre.

### Una cabeza de atención multicabeza {#a-multi-head-attention-head}

```verum
fn attention<B, H, T, D>(
    q: Tensor<Float32, [B, H, T, D]>,
    k: Tensor<Float32, [B, H, T, D]>,
    v: Tensor<Float32, [B, H, T, D]>,
) -> Tensor<Float32, [B, H, T, D]> {
    let scores   = matmul(q, k.transpose(-1, -2)) / sqrt(D as Float32);
    let weights  = softmax(scores, axis=-1);
    matmul(weights, v)
}
```

Todas las dimensiones de cabeza son polimórficas —una implementación,
infinitos tamaños.

### Convolución (simplificada) {#convolution-simplified}

```verum
fn conv2d<B, C_in, C_out, Kh, Kw, H, W>(
    input:  Tensor<Float32, [B, C_in, H, W]>,
    weight: Tensor<Float32, [C_out, C_in, Kh, Kw]>,
) -> Tensor<Float32, [B, C_out, H - Kh + 1, W - Kw + 1]>
    where Kh <= H, Kw <= W;
```

La forma espacial de salida se *calcula* a partir de la entrada, y la cláusula
`where Kh <= H, Kw <= W` es lo que debería rechazar un núcleo 3×3 sobre una
entrada 2×2. Misma salvedad que antes: la restricción es expresable y las
formas que restringe aún no son transportadas por el tipo, por lo que hoy
no se dispara.

## Interacción con otras características {#interaction-with-other-features}

| Con... | Comportamiento |
|---|---|
| **Tipos de refinamiento** | Los tipos de elementos de un tensor pueden refinarse: `Tensor<Float32 { self >= 0 }, [N]>` — exige no negatividad entrada por entrada. |
| **Linealidad** | Los tensores residentes en GPU pueden declararse `linear` de modo que `.unmap()` sea obligatorio. |
| **Protocolos** | `Add`, `Mul`, `Matmul`, etc., son protocolos parametrizados por relaciones de forma. |
| **Escalonamiento meta** | La aritmética de formas es en tiempo de compilación; `@stage` puede precalcular formas a lo largo de una tubería (*pipeline*). |
| **Verificación** | Las reducciones y el remodelado emiten obligaciones SMT automáticamente. |

## Errores frecuentes {#common-pitfalls}

### «El compilador dice que `[3, 4]` y `[A, B]` no unifican» {#the-compiler-says-3-4-and-a-b-don-t-unify}

Está llamando a una función polimórfica en forma con tensores concretos, pero
el compilador no puede deducir `A = 3, B = 4`. Añada argumentos de tipo:
`f<3, 4>(t)` —o espere a que la inferencia vea tanto los argumentos como el
tipo de retorno.

### «Mi `reshape` falla aunque los productos coinciden» {#my-reshape-fails-even-though-the-products-match}

La restricción SMT es `product(OldShape) == product(NewShape)`, y la
aritmética no lineal es indecidible en general. Proporcione una pista:
`reshape<[A*B, C]>(t)` o divida el remodelado en pasos con formas intermedias
conocidas.

### «La difusión dice 'dimension 2: 7 vs 7' y aun así falla» {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Compruebe las dimensiones iniciales; la difusión se alinea por la derecha, por
lo que `[7, 3, 1]` vs `[3, 1]` tiene dimensiones *finales* iguales pero al
segundo operando le falta un `7` inicial. Use `unsqueeze` o deje que la
difusión inserte `1`s explícitamente.

### «`shape[0]` compiló, pero `shape[i]` se queja» {#shape-0-compiled-but-shape-i-complains}

Los subíndices de forma con índices *simbólicos* tienen tipado de
refinamiento (`i < Rank`). Enlace `i` con un tipo de refinamiento o use una
constante en tiempo de compilación.

## Configuración del verificador de formas {#shape-verifier-configuration}

Las herramientas que controlan directamente el verificador de formas (análisis
estático personalizado, integraciones de IDE, pasadas de lint avanzadas)
configuran su comportamiento mediante
`verum_verification::tensor_shapes::VerificationConfig`, la estructura que
mantiene `ShapeVerifier`. Cada campo documentado es respetado por el
verificador (sin defensas inertes):

| Campo | Predeterminado | Qué controla |
|-------|----------------|--------------|
| `allow_broadcast` | `true` | Permite la difusión en operaciones elemento a elemento. Cuando es `false`, `verify_broadcast` rechaza cualquier par de formas que no sean idénticas. Limita el verificador a una semántica de igualdad estricta para herramientas que deseen marcar difusiones implícitas. |
| `require_resolved` | `false` | Cuando es `true`, cada parámetro meta debe estar resuelto —solo se aceptan formas estáticas completamente resueltas, y se rechazan variables de forma polimórficas (p. ej., `Tensor<T, [N, M]>`). Tenga en cuenta la polaridad: la configuración permisiva es `false`, que es la predeterminada. |
| `max_rank` | `8` | Techo de rango por tensor, exigido a la entrada de cada operación `verify_*`: matmul (ambos operandos), elemento a elemento (ambos), difusión (ambos + comprobación del rango resultante), reducción, transposición, remodelado (entrada + `new_shape`) y concatenación (cada entrada). Una forma cuyo `rank()` supera `max_rank` produce `ShapeError::InvalidOperation { operation, requirement: "rank ≤ max_rank (N)", actual: "rank K" }`, nombrando la operación infractora. Redúzcalo en objetivos con memoria limitada para detectar arquitecturas de modelos que desbordarían el presupuesto de análisis estático; relájelo para cargas de investigación con tensores de rango muy alto. |

Una sobrescritura típica mantiene todos los valores predeterminados excepto el
techo de rango —p. ej., para ajustar `max_rank` a `4` para un objetivo con
memoria limitada, construya una `VerificationConfig` cuyo `max_rank` sea `4` y
pásela a `ShapeVerifier`.

La comprobación se ejecuta en `O(1)` por llamada (la comparación de rango es
una única lectura de campo), por lo que ajustar el límite no cuesta nada en
tiempo de verificación pero aporta un diagnóstico de fallo temprano para
patologías de forma que de otro modo aflorarían mucho más tarde en la
generación de código.

## Estado de implementación {#implementation-status}

| Característica | Estado | Notas |
|---|---|---|
| Tipo `Tensor<E, [Shape]>` | **Estable** | ciudadano de primera clase en el sistema de tipos |
| Analizador / comprobador de literales de tensor | **Estable** | forma inferida a partir de la estructura del literal |
| Aritmética de formas en tipos | **Estable** | `*`, `+`, `Min`, `Max` en tiempo de compilación sobre dimensiones |
| Inferencia de difusión (*broadcasting*) | **Madurando** | reglas de alineación al estilo NumPy |
| Matmul / matmul por lotes | **Estable** | el comprobador de formas exige igualdad de dimensiones internas |
| Sobrecarga de ops elemento a elemento vía protocolos | **Experimental** | unificada entre backends de CPU / GPU |
| Indexado refinado por forma (`t[i]` con `i < shape[0]`) | **Experimental** | integración parcial con refinamientos |
| Dimensiones dependientes (con valor en tiempo de ejecución) | **Experimental** | patrón establecido en la biblioteca estándar |
| Tipado de autodiff (`@grad`) | **No implementado** | — |

## Preguntas frecuentes {#faq}

**¿Se borran las formas en tiempo de ejecución?** Sí. La representación en
tiempo de ejecución es simplemente un búfer más una tupla de pasos enteros,
calculados en tiempo de compilación para formas estáticas.

**¿Qué es `Float32` vs `Float64` — también se borra el tipo de elemento?**
Los tipos de elemento *no* se borran —controlan la disposición en memoria.
Solo se borran los índices de forma.

**¿Puedo tener `Tensor<T, S>` genérico sobre `T`?** Sí, y a menudo debería
hacerlo. Los protocolos numéricos (`Num`, `Float`, `Int`) restringen `T`
adecuadamente.

**¿De dónde proviene el nombre `tensor` en la gramática?** `tensor<...>` en
minúsculas es una cabecera literal que coincide con la cabecera de tipo.
`Tensor<T, S>` en mayúsculas es la forma genérica usada en tipos. Ambas
alcanzan la misma representación interna.

**¿Hay soporte de primera clase para tensores dispersos?** No a nivel de
tipo —las disposiciones dispersas viven detrás de abstracciones basadas en
protocolos (`SparseTensor<T, S>` con sus propios métodos).

**¿Qué hay de los tensores irregulares (*ragged*, de longitud variable)?**
Use una fila de tensores con tipado dependiente (`List<Tensor<T, [n_i]>>`)
con las longitudes en un tensor de forma acompañante.

## Véase también {#see-also}

- [Tipos](./types.md) — formas base de tipos.
- [Tipos de refinamiento](./refinement-types.md) — predicados a nivel de
  elemento.
- [Tipos dependientes](./dependent-types.md) — dimensiones dinámicas.
- [Tutorial de red neuronal pequeña](../tutorials/small-nn.md) — un modelo
  real construido sobre tipos tensor.
- [Referencia de la gramática — Tipos](../reference/grammar-ebnf.md#2-7-types) —
  la producción formal `Tensor<E, [Shape]>`.
