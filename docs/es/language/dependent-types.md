---
sidebar_position: 5
title: Tipos dependientes
description: "Documentación de Verum: Tipos dependientes."
locale: "es"
canonicalId: "language/dependent-types"
canonicalSha256: "d140ff99a80e2c05"
slug: "/es/docs/language/dependent-types"
---

# Tipos dependientes {#dependent-types}

Verum admite tipos dependientes completos: tipos que dependen de valores.
Sus aplicaciones prácticas incluyen arreglos indexados por longitud, APIs
portadoras de pruebas y tipos inductivos superiores cúbicos.

:::caution{title="La sección de tipos de camino es la superficie prevista, no una funcional"}

Los tipos Σ, los tipos Π y los ejemplos indexados por longitud de esta página
funcionan. El bloque de **caminos / HoTT** más abajo tiene dos problemas
que cualquier lector encuentra de inmediato.

**Importar la biblioteca incluida se detiene en el comprobador de tipos.**
`core/math/hott.vr` llama al tipo `HottPath`, no `Path`:

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**Escribir las declaraciones por tu cuenta compila y se ejecuta — y no verifica
nada.** Las llamadas `@builtin_*` sí alcanzan el bytecode real `CubicalExtended`,
así que un programa construido de este modo produce un valor. Sin embargo, el
tipo que produce se unifica con cualquier cosa:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

Ese archivo pasa la comprobación limpia, se ejecuta e imprime `x=nil`: un tipo
de camino aceptado donde se exigía un `Int`, y que no entrega nada. No es que el
comprobador no pueda ver esta forma; un tipo ordinario en la misma posición es
rechazado:

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — este bloque es un contraejemplo; el rechazo ES el punto.
```

El rechazo desaparece específicamente para un tipo declarado mediante
`@builtin_path`, y la razón está en el comprobador de tipos más que en la
generación de código. `@builtin_*` es un espacio de nombres abierto cuyo
significado reside en el sitio de declaración en `stdlib`, por lo que la
inferencia asigna a cualquier nombre bajo él una *variable de tipo fresca*,
la cual se unifica con `Int`, con `Wrapped`, con cualquier tipo que la firma
circundante declare.

El `warning<E0410>: unknown meta-function` que solía acompañar estas llamadas
desapareció, y nunca fue el diagnóstico correcto: al analizador sintáctico le
faltaba la regla de prefijo que tanto el comprobador de tipos como el validador
de atributos sí incluyen, por lo que informaba nombres que el compilador acepta
deliberadamente. Lo que lo reemplazó solo habla cuando nada implementa un
nombre, y habla desde la generación de código, donde eso es cognoscible.

Así que los VALORES son reales ahora: `@builtin_refl(x)` alcanza su rama de
`CubicalExtended` en lugar de compilar a `nil`. El TIPO sigue siendo la
variable fresca mencionada arriba, razón por la cual el ejemplo siguiente pasa
la comprobación de tipos donde no debería. Lee la garantía, no la aceptación,
como intención de diseño.
:::

## Tipos sigma (pares dependientes) {#sigma-types-dependent-pairs}

```verum
// Un vector cuya longitud es parte de su tipo.
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

La sintaxis `name: Type` en posición de `type ... is` introduce un enlace
dependiente. El segundo componente y los posteriores pueden hacer referencia a
nombres anteriores.

## Tipos pi (funciones dependientes) {#pi-types-dependent-functions}

```verum
// Una función cuyo tipo de retorno depende de su argumento.
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// Consumidor
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Los tipos Π surgen de forma natural a partir de tipos refinados: el tipo de
retorno `[T; n]` depende del _valor_ `n`, no de un numeral a nivel de tipo.

### Las dos formas superficiales de Π {#the-two-surface-forms-of-π}

Verum te permite escribir una función dependiente de dos maneras equivalentes.
Ambas se elaboran hacia el mismo tipo núcleo de función dependiente (`Π`) en el
núcleo. Ambas fueron compiladas antes de escribirse aquí.

**1. Firma `fn` dependiente de valor** — la forma cotidiana:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. Cláusula `where` / `ensures`** — preferida cuando la relación es compleja
o cuando quieres un nombre aparte para la prueba:

```verum
fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

:::caution{title="No existe sintaxis superficial explícita para `Pi`"}
`Π` es el nombre del núcleo para el tipo de función dependiente, no algo que
escribas directamente. `type ReplicateOf<T> is Pi (n: Int) . [T; n];` es un
error de análisis sintáctico: el analizador se detiene en el `.`. Escribe la
función dependiente en sí, en una de las dos formas anteriores, y deja que se
elabore.

Lo mismo aplica a la escritura de ligador implícito descrita a continuación:
`Pi { k: K } (m: Map<K, V>) . Maybe<V>` tampoco se analiza sintácticamente.
Los parámetros implícitos se escriben en la propia lista de genéricos de la función.
En firmas de teoremas elaboradas bajo `verum-source-pi-id/1`, las hipótesis de leyes
dependientes de orden superior también pueden escribirse como tipos de función de
rango 2 solo con metaparámetros `fn<i: meta X>() -> E(...)` e instanciarse mediante
aplicación explícita de término `law(j)`, coincidiendo con `forall i: X. ...` en la
reproducción nativa.
:::

### Parámetros implícitos {#implicit-parameters}

Un ligador Π escrito entre llaves es **implícito**: lo rellena la inferencia en
el sitio de llamada, del mismo modo que en Agda y Lean:

En Verum ese ligador es la propia lista de parámetros genéricos de la función;
no hay una escritura `Pi` separada en la que escribirlo:

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

El llamador escribe `lookup(my_map)` y el compilador sintetiza `K` y `V` a
partir del argumento. Usa parámetros implícitos para índices relevantes en
pruebas que no deberían recargar el sitio de llamada.

### Universo de un Π {#universe-of-a-π}

Un tipo Π vive en `max(u_domain, u_codomain)` por defecto, donde los universos
son los del ligador y los del cuerpo. Si el cuerpo cae en `Prop`, el Π cae en
`Prop`: esta es la regla `imax` que hace impredicativas a las proposiciones.
Consulta [Universos](./universes.md) para ver la explicación completa.

### Relación con los tipos de refinamiento {#relationship-to-refinement-types}

Un refinamiento `T { P(self) }` es exactamente un Σ (par dependiente)
`Σ (x: T) . P(x)` con `P(x) : Prop`. El dual, un refinamiento sobre la *salida*
de una función, es exactamente un Π: `Π (x: A) . { y: B | Q(x, y) }`. Ambos se
escriben aquí en notación matemática, no en sintaxis Verum. Los refinamientos y
los tipos dependientes son **dos sintaxis para una misma maquinaria**.

## Computación a nivel de tipos {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<const R: Int, const C: Int, T> is
    { data: [[T; C]; R] };

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // la forma se verifica a nivel de tipos
    ...
}
```

Llamar a `mul` con formas incompatibles es un error de compilación, no un
`panic` en tiempo de ejecución.

## Tipos de camino (cúbicos) {#path-types-cubical}

Un `Path<A>(a, b)` es una prueba de que `a` y `b` son iguales como elementos de
`A`. Los tipos de camino tienen significado computacional en Verum: las pruebas
de igualdad son _datos_ a lo largo de los cuales puedes transportar.

```verum
// Reflexividad: todo valor es igual por camino a sí mismo.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// Simetría: invertir un camino.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// Transporte a lo largo de un camino: mueve un valor de un tipo igual a otro.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Al igual que `@builtin_refl` arriba, `@builtin_sym` y `@builtin_transport`
alcanzan sus ramas de bytecode `CubicalExtended` sin `warning<E0410>`, mientras
que la inferencia de tipos asigna actualmente a las llamadas `@builtin_*` una
variable de tipo fresca —por lo que conviene leer este bloque como la superficie
prevista más que como igualdad de caminos exigida por el sistema de tipos.

La `stdlib` incluye estos en `core/math/hott.vr` bajo el nombre `HottPath`
—escrito `Path` aquí por legibilidad, así que copia los nombres desde la
biblioteca en lugar de hacerlo desde este bloque—. Los intrínsecos
`@builtin_*` del lado derecho están realmente enlazados por el compilador a la
familia de códigos de operación VBC `CubicalExtended`, una rama por cada uno en
`verum_vbc::codegen::expressions::try_compile_builtin`.

Lo que *aún* no está implementado es su TIPO —y la razón es más específica que
«sin rama»—. La inferencia tiene una rama dedicada para todo el prefijo
`builtin_`, y lo que esa rama devuelve es una *variable de tipo fresca*: el
tipo real del nombre reside en el sitio de declaración en `stdlib`, no en una
tabla dentro del compilador, por lo que la comprobación bidireccional está
pensada para unificar la variable con el tipo que declara la firma circundante.
Una variable fresca se unifica con cualquier cosa, razón exacta por la cual la
firma se acepta sin que el cuerpo la contradiga nunca; consulta el recuadro al
inicio de esta página para ver qué costo implica esto.

## Tipo intervalo {#interval-type}

El intervalo `I` es el dominio de los caminos: `I` tiene dos extremos `i0, i1`
y una estructura continua.

```verum
type PathLike<A> is fn(i: I) -> A;
// donde p(i0) = a y p(i1) = b
```

Operaciones primitivas:
- `i0, i1` — los extremos.
- `meet(i, j)` — mínimo.
- `join(i, j)` — máximo.
- `rev(i)` — inversión (`1 - i`).

## Tipos inductivos superiores {#higher-inductive-types}

Los HITs te permiten declarar **constructores de camino** — no solo valores,
sino igualdades entre ellos.

Verum acepta dos escrituras equivalentes para los metadatos de extremos en un
constructor de camino. La forma de rango es concisa:

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // camino de Base a Base

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

La **forma de anotación de tipo** refleja la presentación matemática
`Path<C>(a, b)` y es la escritura utilizada en todo `core/math/hott.vr`:

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Ambas formas se reducen a los mismos metadatos `PathConstructor` en la variante,
y ambas admiten cargas útiles unitarias, de tupla y de registro en el
constructor. Los nombres de variantes pueden tomarse del espacio de palabras
clave de Verum (`loop`, `merid`, etc.): los constructores de variantes viven en
su propio espacio de nombres y nunca colisionan con identificadores reservados.

La coincidencia de patrones sobre un HIT debe manejar tanto los constructores de
punto como los constructores de camino (verificado en cuanto a coherencia por el
compilador).

## Univalencia (computacional) {#univalence-computational}

El normalizador cúbico de Verum implementa **univalencia computacional**: una
equivalencia entre tipos se convierte en un camino entre ellos, y el transporte
a lo largo de ese camino se comporta operacionalmente.

`ua` se postula como un axioma de Verum (el postulado canónico de univalencia)
y reside en `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> Path<Type>(A, B);
```

Al ser un axioma en lugar de un metaintrínseco, cualquier uso de `ua` es visible
para las herramientas de frontera confiable posteriores. Con una equivalencia
concreta puedes entonces transportar:

```verum
// Ahora podemos transportar un valor a lo largo de la equivalencia:
let p: Path<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// Y el normalizador cúbico computa lo que hace transport —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — de modo que no hay proxy en tiempo de ejecución; la equivalencia se
// elimina computacionalmente mediante las reglas de reducción cúbica en
// verum_smt.cubical_tactic.
```

## Borrado de pruebas {#proof-erasure}

La maquinaria de tipos dependientes se **borra** durante la fase de generación
de código VBC. Los valores de camino, las aplicaciones de univalencia y los
transportes se convierten en operaciones nulas o identidades en el bytecode. El
modelo de costos:

- Computación a nivel de tipos: solo en tiempo de compilación.
- Términos de prueba: compilados a funciones identidad que el optimizador elimina.
- Coincidencia de patrones dependiente: el mismo código que la coincidencia ordinaria.

## Cuándo recurrir a los tipos dependientes {#when-to-reach-for-dependent-types}

- **Operaciones con arreglos donde importa la forma**: multiplicación de
  matrices, remodelado (*reshape*) de tensores, difusión (*broadcasting*) estática.
- **Invariantes de protocolo**: «esta máquina de estados vuelve a `Idle` antes de
  poder aceptar otra solicitud».
- **Validación de costo nulo**: `Vec` con la longitud en el tipo significa que
  nunca se necesita una comprobación de límites.
- **Razonamiento al estilo HoTT**: tipos cociente, localizaciones, manejadores
  de efectos expresados como equivalencias.

## Cuándo no usarlos {#when-not-to}

- Código CRUD simple. Los tipos de refinamiento suelen bastar.
- Primera lectura de Verum. Comienza con refinamientos y da el salto cuando
  tengas una razón.

## Tensores: la forma en el tipo {#tensors-shape-in-the-type}

El `Tensor<T: Numeric, meta Shape: [USize]>` de la `stdlib` es el uso en
producción de los tipos dependientes. La forma es una lista de tamaños en
tiempo de compilación; el compilador verifica cada operación frente a ella.

```verum
mount core.math.tensor.{Tensor, matmul, softmax, reshape};

fn attention<
    T: Numeric,
    const B: USize,          // lote
    const H: USize,          // cabezas
    const L: USize,          // longitud de secuencia
    const D: USize,          // dimensión por cabeza
>(
    q: &Tensor<T, [B, H, L, D]>,
    k: &Tensor<T, [B, H, L, D]>,
    v: &Tensor<T, [B, H, L, D]>,
) -> Tensor<T, [B, H, L, D]> {
    let kt = k.transpose<[0, 1, 3, 2]>();              // [B, H, D, L]
    let scores: Tensor<T, [B, H, L, L]> = matmul(q, &kt);
    let probs = softmax<_, _, 3>(&scores);             // softmax en la última dim
    matmul(&probs, v)
}
```

Todo lo estructural se *verifica con tipos*:

- `matmul(a: [M, K], b: [K, N]) -> [M, N]` — una discrepancia de dimensiones
  sería un error de compilación, no un `DimensionError` en tiempo de ejecución.
- `transpose<Perm>` lleva `where meta Perm.is_permutation_of(0..ndim)`.
- `softmax<_, _, Dim>` lleva `where meta Dim < ndim`.
- `reshape<NewShape>` lleva `where meta Shape.product() == NewShape.product()`.

El mismo tipo `Tensor` sirve como ruta de código para SIMD de CPU, GPU (MLIR) y
diferenciación automática (`@differentiable`). Bajar a formas en tiempo de
ejecución es explícito: `DynTensor<T>` con una conversión
`try_static<Shape>() -> Maybe<Tensor<T, Shape>>` en las fronteras.

## Ejemplo resuelto — una API de matrices segura por forma {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<const R: Int, const C: Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<const R: Int, const C: Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<const N: Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // OK
    // let d = mul(&a, &a);                     // error de compilación: 4 != 3
}
```

El error de forma es una discrepancia de tipos, no un `DimensionError` en
tiempo de ejecución. Consulta **[Recetario → tensores seguros por forma](/es/docs/cookbook/shape-safe)**
para ver el `Tensor<Dims, T>` de la `stdlib` que generaliza este patrón.

## Relación con el núcleo confiable {#relation-to-the-trusted-kernel}

Π, Σ, Path, `Transport` reflexivo y la eliminación inductiva tienen cada uno
reglas de tipado dedicadas en `verum_kernel` (mientras que `HComp` y `Glue` con
nombre se rechazan actualmente con `UnsupportedCubical`), y la reproducción
portable de certificados `verum-native/1` reside en `verum_proof`. Las pruebas de
tipos dependientes llegan al núcleo como valores `CoreTerm` con la estructura
exacta de dominio / codominio preservada, de modo que la regla `App` del núcleo
sustituye argumentos en los codominios evitando capturas y la regla `Path`
comprueba los tipos de los extremos frente al portador.

El núcleo es el **único** verificador confiable: un error en el evaluador NbE
cúbico, el elaborador dependiente o una táctica no puede aceptar un teorema
falso; solo puede fallar al construir un término de prueba válido o fallar en la
compuerta del núcleo.

Consulta **[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel)**
para ver la tabla completa de reglas de tipado.

## Véase también {#see-also}

- **[Cúbica y HoTT](/es/docs/verification/cubical-hott)** — tratamiento más
  profundo de las características cúbicas.
- **[Pruebas](/es/docs/verification/proofs)** — DSL de teoremas/lemas/pruebas.
- **[Axiomas de marco](/es/docs/verification/framework-axioms)** — postulación
  de resultados dependientes de matemáticas externas (resultados de ∞-topos de
  Lurie HTT, reconstrucción de Connes, etc.) para que los corpus estratificados
  sigan siendo auditables.
- **[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel)**
  — el bucle de verificación al estilo LCF, la reproducción portable `verum-native/1` y los límites de las reglas del núcleo.
- **[Recetario → tensores seguros por forma](/es/docs/cookbook/shape-safe)**
- **[Recetario → pruebas `calc`](/es/docs/cookbook/calc-proofs)** — escritura
  de pruebas ecuacionales con `Path` y el DSL de pruebas.
- **[Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)**
  — los tipos dependientes se unen a los invariantes verificados por SMT.
