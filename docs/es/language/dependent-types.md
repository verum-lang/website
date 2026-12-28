---
sidebar_position: 5
title: Tipos dependientes
description: "Documentación de Verum: Tipos dependientes."
locale: "es"
canonicalId: "language/dependent-types"
canonicalSha256: "da359e09c2b000bf"
slug: "/es/docs/language/dependent-types"
---

# Tipos dependientes {#dependent-types}

Verum admite tipos dependientes completos: tipos que dependen de valores.
Sus aplicaciones prácticas incluyen arreglos indexados por longitud, APIs
portadoras de pruebas y tipos inductivos superiores cúbicos.

:::note{title="Grafía de la biblioteca estándar para los tipos de camino"}
La biblioteca estándar exporta tipos de camino cúbicos desde `core.math.hott` bajo el nombre **`HottPath`** (con `refl`, `sym`, `trans` y `transport`). El comprobador de tipos exige los tipos de camino de forma estricta — asignar un valor `HottPath<Int>(7, 7)` a un enlace `Int` falla con `error<E400>: Type mismatch`:

```verum
mount core.math.hott.{HottPath, refl};

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p: HottPath<Int>(7, 7) = same_value(7);
}
```
:::

## Tipos sigma (pares dependientes) {#sigma-types-dependent-pairs}

```verum
// Un vector cuya longitud se transporta como el primer componente de un par Sigma.
type Vec is n: Int, data: [Int; n];

// Los arreglos de tamaño fijo `[Int; n]` no tienen un método `.push` en el lugar;
// las operaciones que cambian la longitud devuelven un nuevo par Sigma respaldado por un arreglo nuevo
// o utilizan un `List<Int>` dinámico con un refinamiento de longitud (`List<Int> { self.len() == n }`).
type RefinedVec is n: Int, data: List<Int> { self.len() == n };

fn push(mut v: RefinedVec, x: Int) -> RefinedVec {
    v.data.push(x);
    (v.n + 1, v.data)
}
```

La sintaxis `name: Type` en posición de `type ... is` introduce un enlace
dependiente. El segundo componente y los posteriores pueden hacer referencia a
nombres anteriores.

## Tipos pi (funciones dependientes) {#pi-types-dependent-functions}

```verum
// Una función cuyo tipo de retorno depende de su parámetro de longitud en tiempo de compilación.
fn replicate<T, N: meta USize>(x: T) -> [T; N] {
    [x; N]
}

// Consumidor
fn main() {
    let xs: [Int; 10] = replicate(0);
    assert_eq(xs[0], 0);
}
```

Los tipos de arreglo de tamaño fijo `[T; N]` requieren un parámetro de longitud
`meta N: USize` en tiempo de compilación para que la disposición en memoria y
los límites se conozcan estáticamente; para longitudes elegidas en tiempo de
ejecución, expresa la invariante en una colección de tamaño dinámico como
`List<T>{self.len() == n}`.

### Las dos formas superficiales de Π {#the-two-surface-forms-of-π}

Verum te permite escribir una función dependiente de dos maneras equivalentes.
Ambas se elaboran hacia el mismo tipo núcleo de función dependiente (`Π`) en el
núcleo.

**1. Firma `fn` dependiente de valor** — la forma cotidiana:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. Cláusula de contrato `requires` / `ensures`** — preferida cuando la
relación es compleja o cuando quieres relacionar entradas y salidas
explícitamente:

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
```

:::caution{title="No existe sintaxis superficial explícita para Pi"}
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

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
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

La biblioteca estándar incluye estos en `core.math.hott` bajo el nombre
`HottPath` — escrito `Path` en las firmas conceptuales anteriores por legibilidad.
Los intrínsecos `@builtin_refl`, `@builtin_sym` y `@builtin_transport` se reducen
a la familia de códigos de operación VBC `CubicalExtended` y se comprueban en tipos
frente a sus firmas de igualdad de caminos, por lo que devolver o enlazar un `HottPath`
donde se espera un tipo no relacionado como `Int` se rechaza con `error<E400>`.

## Tipo intervalo {#interval-type}

El intervalo cúbico integrado se declara en `core.math.hott` como
`public type I is @builtin_interval;` (el dominio de los caminos, con extremos
`i0` e `i1` y una estructura continua de álgebra de De Morgan). Sus operaciones
de intervalo residen en `core.math.cubical`:

```verum
mount core.math.hott.I;
type PathLike<A> is fn(i: I) -> A;
// donde p(i0) = a y p(i1) = b
```

Operaciones primitivas (`core.math.hott` / `core.math.cubical`):
- `i0, i1` — los extremos (`core.math.hott` / `core.math.cubical`).
- `meet(i, j)` — mínimo (`core.math.cubical`, que envuelve `@builtin_interval_meet`).
- `join(i, j)` — máximo (`core.math.cubical`, que envuelve `@builtin_interval_join`).
- `rev(i)` — inversión `1 - i` (`core.math.cubical`, que envuelve `@builtin_interval_rev`).

## Tipos inductivos superiores {#higher-inductive-types}

Los HITs te permiten declarar **constructores de camino** — no solo valores,
sino igualdades entre ellos.

`grammar/verum.ebnf` especifica la forma concisa de extremos por rango (`= a..b`),
utilizada en `core/math/hott.vr` para `S1` y `Susp`:

```verum
type S1 is
    | base
    | loop_path() = base..base;          // camino de base a base

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;
```

El analizador sintáctico actual (`verum_fast_parser`) también acepta una **forma
de anotación de tipo** que refleja `HottPath<C>(a, b)` (utilizada para `Pushout`
en `core/math/hott.vr`):

```verum
type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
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
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

Al ser un axioma en lugar de un metaintrínseco, cualquier uso de `ua` es visible
para las herramientas de frontera confiable posteriores. Con una equivalencia
concreta puedes entonces transportar:

```verum
// Ahora podemos transportar un valor a lo largo de la equivalencia:
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// Y el normalizador cúbico computa lo que hace transport —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — de modo que no hay proxy en tiempo de ejecución; la equivalencia se
// elimina computacionalmente mediante las reglas de reducción cúbica en
// verum_types::cubical y verum_smt::cubical_tactic.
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
- **Razonamiento al estilo HoTT**: tipos cociente, localizaciones y estructuras
  algebraicas expresadas salvo equivalencia.

## Cuándo no usarlos {#when-not-to}

- Código CRUD simple. Los tipos de refinamiento suelen bastar.
- Primera lectura de Verum. Comienza con refinamientos y da el salto cuando
  tengas una razón.

## Tensores: formas estáticas y en tiempo de ejecución {#tensors-shape-in-the-type}

Verum separa el seguimiento de formas en tiempo de compilación del cálculo con
tensores N-dimensionales de forma en tiempo de ejecución en tres superficies:

1. **Literales de tensor en CPU a nivel de lenguaje** (`tensor<D1, D2> Float32 { ... }`) —
   el compilador rastrea directamente las extensiones concretas y detecta
   discordancias de difusión (*broadcasting*) antes de la ejecución (consulta
   **[Tipos tensor](/es/docs/language/tensor-types)**).
2. **Arreglos y matrices con forma en tiempo de compilación** (`[T; N]`, además
   de `StaticVector<T, N>` y `StaticMatrix<T, M, N>` en `core.math.linalg`) —
   las dimensiones son parámetros `meta` (`N: meta USize`), y el código de
   usuario puede construir envoltorios con forma estática parametrizados por
   `Shape: meta [USize]`.
3. **Tensores N-dimensionales con forma en tiempo de ejecución** (`core.math.tensor`) —
   `public type Tensor<T> is DynTensor<T>;` recibe un único parámetro de tipo de
   elemento y expone operaciones libres (`matmul`, `transpose`, `permute`,
   `softmax`, `reshape`) que validan las formas dinámicamente.

Un núcleo de atención por producto escalar escalado sobre
`core.math.tensor.Tensor<T>` utiliza esas funciones libres con forma en tiempo
de ejecución:

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // forma [B, H, L, D]
    k: &Tensor<Float>,   // forma [B, H, L, D]
    v: &Tensor<Float>,   // forma [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // softmax en el último eje
    matmul(&probs, v)                            // [B, H, L, D]
}
```

Cuando quieras comprobar invariantes de forma de manera estática en
envoltorios propios de rango N, parametriza un tipo envoltorio con la sintaxis
canónica `name: meta Type` y adjunta restricciones `where meta`:

```verum
meta fn shape_product(dims: &[USize]) -> USize {
    let mut acc: USize = 1;
    for d in dims { acc = acc * *d; }
    acc
}

type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta shape_product(&OldShape) == shape_product(&NewShape)
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## Ejemplo resuelto — una API de matrices segura por forma {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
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
para ver `StaticMatrix<T, M, N>` en `core.math.linalg` junto con
`DynTensor<T>` / `Tensor<T>` con forma en tiempo de ejecución en
`core.math.tensor`.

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
