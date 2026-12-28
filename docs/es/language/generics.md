---
sidebar_position: 7
title: Genéricos
description: "Parámetros de tipo, restricciones, HKT, existenciales, anotaciones de kind, polimorfismo de contextos y polimorfismo de universos."
locale: "es"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/es/docs/language/generics"
---

# Genéricos {#generics}

Los genéricos en Verum parametrizan elementos mediante **tipos**, **valores en
tiempo de compilación**, **kinds**, **contextos** y (en raras ocasiones)
**niveles de universo**. Esta página recorre cada forma.

## Inicio rápido {#quick-start}

Parametriza un registro (`BoxPair<A, B>`) y una función con restricción
(`max_of<T: Ord>`) resueltos mediante monomorfización de costo cero:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## Clases de parámetros de un vistazo {#parameter-kinds-at-a-glance}

| Clase de parámetro | Sintaxis | Resolución | Costo en tiempo de ejecución |
|---|---|---|---|
| **Tipo** | `<T: Ord>` | Monomorfizado en tiempo de compilación | 0 ns |
| **Valor meta / constante** | `<N: meta USize>` | Constante en tiempo de compilación | 0 ns |
| **Orden superior (HKT)** | `<F<_>: Functor>` | Constructor de tipos en tiempo de compilación | 0 ns |
| **Polimorfismo de contextos** | `<using C>` | Conjunto DI heredado / propagado | 0–30 ns |
| **Función polimórfica de rango 2** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | Cuantificado dentro del tipo de función | Despacho en el punto de llamada |
| **Nivel de universo** | `<universe u>` | Estratificación en tiempo de compilación (pruebas) | 0 ns (borrado) |

## Parámetros de tipo {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

Por convención:

- `T`, `U`, `V` — tipos de elementos de propósito general.
- `K`, `V` — clave / valor de mapa.
- `A`, `B`, `C` — composición currificada (funtores, transductores).
- `E` — tipo de error.
- `F<_>`, `G<_>` — constructores de tipos (HKT).
- `I` — iterador; `S` — flujo (*stream*).

El compilador no impone estas convenciones; la biblioteca estándar las sigue.

## Argumentos de tipo explícitos {#explicit-type-arguments}

Coloque los argumentos de tipo explícitos directamente después del nombre de la
función. Una llamada también puede inferirlos del receptor, de los argumentos de
valor o del tipo de resultado esperado.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

En la primera llamada, `<Int>` fija el tipo del operando. En la segunda, el
sufijo `_i16` determina `Int16` a través de la negación. Los dos valores
ocupan ocho y dos bytes respectivamente, por lo que `widths()` devuelve `10`.
Suministre un argumento de tipo explícito cuando las restricciones disponibles
dejen un parámetro indeterminado.

## Restricciones {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

Semántica:

- `T: Bound1 + Bound2` — intersección (ambas deben cumplirse).
- `T: !Bound` — restricción **negativa**. El tipo **no** debe implementar
  `Bound`.
- `T: Protocol<A, B>` — restricción parametrizada.
- `T: Protocol<Item = U>` — restricción con un enlace de tipo asociado.
- `F: fn(Float) -> Float` exige un invocable que acepte un `Float` y devuelva
  un `Float`. Una rutina de diferenciación numérica puede usar esta restricción
  para llamar a su argumento en dos puntos cercanos. El compilador comprueba el
  número de argumentos, los tipos de parámetro y el tipo de resultado en el
  punto de llamada. Tanto una función con nombre como una clausura que capture
  un valor local pueden satisfacer la misma firma. Quien llama invoca a
  cualquiera de ellas como `f(x)`.

Una restricción de invocable es direccional: una función síncrona puede
satisfacer una concesión de llamada asíncrona, mientras que una función
asíncrona no puede satisfacer un requisito exclusivamente síncrono. Los
parámetros invocables anidados se comprueban de forma contravariante y los
resultados invocables de forma covariante; otros componentes conservan su
identidad de tipo exacta y sus requisitos de contexto. En cambio,
`where F = fn(A) -> B` es una ecuación exacta de tipos, no una concesión de
invocable. Tanto el comprobador de código fuente como las declaraciones
conservadas en archivo compilado preservan esta distinción.

Un protocolo puede poner una restricción de invocable sobre uno de sus propios
parámetros de tipo. Por ejemplo, `Family<A, R: fn(A, A) -> Bool>` acepta
`fn(Int, Int) -> Bool` para `R` cuando `A` es `Int`. Las implementaciones y los
tipos de protocolo dinámicos comprueban la misma restricción de invocable. Un
segundo parámetro de tipo `Bool`, un resultado `Int` o un invocable asíncrono
hacen fallar este ejemplo. Una implementación genérica puede suministrar su
propia restricción de invocable coincidente.

### Restricciones sobre tipos asociados {#associated-type-bounds}

Restrinja el tipo asociado de un protocolo:

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### Implementaciones condicionales {#conditional-implementations}

Las implementaciones pueden ser genéricas a su vez sobre restricciones:

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` implementa `Display` **solo cuando** `T` lo hace.

### Despacho por instanciación {#per-instantiation-dispatch}

Cuando un bloque `implement` inherente fija uno o más parámetros de tipo a un
tipo concreto, los métodos definidos allí **solo** son alcanzables en las
instanciaciones coincidentes. Así es como `core.sys.mmio` modela tipos
etiquetados por acceso como `MmioRegister<T, MODE>` (y `VerifiedRegister<T, MODE>`):

```verum
// `read` solo existe cuando MODE = ReadOnly / ReadWrite / WriteOneToClear.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` solo existe cuando MODE = WriteOnly / ReadWrite / …
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly tiene `read`
    status.write(0x0001);        // ✗ E400 al comprobar tipos — ReadOnly no tiene `write`
}
```

La coincidencia utiliza el tipo de receptor completo de la implementación
seleccionada:

- Los parámetros de implementación se infieren del receptor y deben satisfacer
  sus restricciones declaradas. Las apariciones repetidas de un mismo
  parámetro deben coincidir.
- Los argumentos concretos y anidados conservan su identidad de declaración,
  permisos de referencia y restricciones de invocable. Los alias se resuelven
  a sus destinos declarados.
- Los argumentos de valor conservan su clase escalar y dominio declarado. Los
  predicados de refinamiento deben describir los mismos valores permitidos en
  ambas direcciones.
- Las variables ordinarias de inferencia en el punto de llamada pueden
  inferirse. Un parámetro cuantificado universalmente de quien llama conserva
  su identidad y no puede ser especializado por una implementación candidata.

Los parámetros de método se infieren desde esa llamada al método con
independencia de los parámetros del receptor de la implementación.

## Cláusulas `where` {#where-clauses}

Cuando las restricciones se vuelven complejas, muévalas a `where`:

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // restricción sobre tipo asociado
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

Cuatro formas de cláusula se apilan en una función — dos bajo `where`
(restricciones / meta) y dos cláusulas de contrato (palabras clave sin prefijo,
además de `where ensures` para poscondiciones):

- `where T: Bound` — restricciones genéricas (después de la palabra clave `where`).
- `where meta <expr>` — predicados en tiempo de compilación sobre genéricos.
- `requires <expr>` — cláusula de precondición. Sin prefijo, en su propia línea
  de firma; varios predicados pueden separarse por comas (`requires a, b`) o
  escribirse repitiendo la palabra clave `requires`.
- `ensures <expr>` — cláusula de poscondición. Sin prefijo (`ensures p, q` o
  cláusulas `ensures` repetidas), o escrita con `where ensures <expr>`
  (elementos `ensures` separados por comas).

`where requires` **no** se analiza sintácticamente — escriba siempre las
precondiciones con la palabra clave `requires` sin prefijo.

Véase [lenguaje/funciones](/es/docs/language/functions#contracts) y
[verificación → contratos](/es/docs/verification/contracts) para la gramática
completa.

## Meta parámetros {#meta-parameters}

Un **meta parámetro** es un valor en tiempo de compilación que participa en la
identidad del tipo. Escriba `N: meta Int` para declarar un parámetro de valor
con portador `Int`. Los parámetros de tipo y los parámetros de valor ocupan
sus propias posiciones declaradas; un valor no puede sustituir a un argumento
de tipo, ni un tipo puede sustituir a un argumento de valor.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

Cada llamada instancia el parámetro propio de la función. En `inferred_call`,
`Cell<7>` determina `N`; en `forward`, el resultado conserva el `M` de quien
llama. `Cell<1>` y `Cell<2>` son tipos distintos. Dos parámetros declarados de
forma independiente no se vuelven iguales simplemente porque ambos tengan
portador `Int` o compartan el mismo nombre.

Un arreglo fijo puede llevar un parámetro de valor en su longitud. Dado un
parámetro `bytes: &mut [Byte; N]`, quien llama con un arreglo de 12 bytes
puede suministrar `<12>` explícitamente o dejar que el argumento determine `N`.
Suministrar `<16>` para ese arreglo produce una discordancia de longitud.

### Dominios de valor {#value-domains}

Un refinamiento restringe qué valores pueden suministrarse:

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

La identidad y el dominio son obligaciones independientes:

- Una constante debe satisfacer el refinamiento declarado. `Extent<-1>` es
  rechazado.
- El dominio declarado de un argumento simbólico debe implicar el dominio
  requerido. Aquí `M > 0` y `M >= 7` establecen cada uno `M >= 0`. Un
  `M: meta Int` sin restricciones no puede usarse como argumento de `Extent<M>`.
- Los argumentos de función explícitos e inferidos deben satisfacer el mismo
  dominio. La inferencia no exime de un refinamiento. Los alias preservan
  estas obligaciones.

Un meta dominio en línea puede nombrar su parámetro explícitamente. En
`N: meta USize {N > 0}`, `N`, `it` y `self` se refieren a ese mismo valor. El
enlace permanece unido a su declaración a través de importaciones, llamadas a
funciones y ámbitos de implementación; quien llama puede usar un nombre de
parámetro diferente. Un refinamiento heredado de un alias de tipo conserva el
enlace propio del alias. Un ligador de refinamiento explícito enlaza únicamente
su nombre declarado.

La comprobación de dominios simbólicos admite combinaciones booleanas de
comparaciones entre parámetros enteros primitivos y literales enteros
representados con exactitud dentro del rango de su portador. Los predicados
desconocidos y las expresiones no admitidas se rechazan; un texto de predicado
idéntico no constituye por sí mismo una prueba.

### Genéricos `const` {#const-generics}

La grafía heredada `const N: Int` también declara un parámetro de valor.
Prefiera `N: meta Int` en código nuevo; `const` se conserva para declaraciones
existentes.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### Expresiones `const` en posiciones genéricas {#const-expressions-in-generic-positions}

La aritmética cerrada como `2 + 3` se evalúa antes de comprobar un argumento de
valor. Pasar un parámetro existente conserva la identidad de ese parámetro.
La aritmética simbólica general de índices no se representa: `Extent<N + 1>` y
`Extent<N - 1>` se rechazan, incluso cuando su resultado satisfaría el dominio
requerido. No pueden tratarse silenciosamente como `Extent<N>`.

Las familias de tipos asociados también admiten parámetros de valor (`meta Int`,
`meta Bool`, dominios de valor refinados y telescopios mixtos de tipo/valor) con
identidad de portador propia de la declaración y comprobación de dominios; véase
**[Protocolos → Tipos asociados genéricos](/es/docs/language/protocols#generic-associated-types-gats)**.

### Fronteras en tiempo de ejecución y bibliotecas {#runtime-and-library-boundaries}

VBC preserva los parámetros de valor propios de la declaración a través de
firmas de función, llamadas y serialización de bytecode. Los argumentos
explícitos, la inferencia a partir de argumentos nominales y el reenvío desde
otra función genérica utilizan las mismas ranuras de testigo (*witness slots*).
Los parámetros locales de un método permanecen separados de los parámetros de
su receptor, incluso cuando tienen el mismo nombre.

VBC almacena un argumento de valor integral en una ranura con signo de 64
bits. La declaración aporta el tipo entero. Una dimensión inferida de tipo
`USize` conserva por tanto su rango sin signo cuando un método la reenvía. Un
valor debe caber tanto en su tipo declarado como en la ranura. Por ejemplo,
`UInt8` puede transportar 255, mientras que los valores de `UInt64` por encima
de 9,223,372,036,854,775,807 exceden la ranura.

El comprobador de código fuente rechaza actualmente un argumento explícito
como `7_u8` en una llamada libre con `N: meta UInt8`. La inferencia a partir
de un receptor nominal funciona para dimensiones de matriz `USize` positivas.

Los metadatos de biblioteca deben conservar los parámetros de valor y los
dominios de la declaración. Los tipos borrados en tiempo de ejecución no pueden
establecer esas garantías. Recompile las bibliotecas cuyos metadatos carezcan
de las declaraciones fuente en lugar de depender de nombres de parámetros
inferidos o de un tipo de reemplazo sin restricciones.

## Tipos de orden superior (HKT) {#higher-kinded-types-hkt}

Los constructores de tipos — tipos que toman tipos — son de primera clase:

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` es un constructor de tipos de kind `Type -> Type`.
`F<A>` lo aplica.

### Anotaciones explícitas de kind {#explicit-kind-annotations}

Dos sintaxis equivalentes:

```verum
// Forma con marcador de posición:
type Functor<F<_>> is protocol { ... };

// Forma con anotación de kind:
type Functor<F: Type -> Type> is protocol { ... };
```

Kinds superiores:

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## Tipos existenciales {#existential-types}

Oculte un tipo concreto tras restricciones de protocolo:

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

Quien llama ve «*algún* iterador de `Int`» — puede iterar, pero no conoce el
tipo concreto. Tres cosas relacionadas pero distintas:

- `some I: P` (posición de retorno) — el existencial propiamente dicho: esta
  función oculta un tipo concreto tras la restricción `P`, elegido por la
  función y opaco para quien llama.
- Una restricción genérica simple, `<T: P>` (posición de parámetro) — quien
  llama elige el tipo concreto; la función se monomorfiza por tipo, igual que
  en [Despacho estático frente a dinámico](/es/docs/language/protocols#static-vs-dynamic-dispatch).
  Los parámetros explícitos `<T: P>` son el estilo idiomático, mientras que la
  gramática también acepta tipos de protocolo estáticos escritos `implement P`
  (o el alias contextual `impl P`).
- `dyn T` — polimorfismo en tiempo de ejecución mediante vtable; menos
  eficiente, pero admite colecciones heterogéneas.

Alias de tipos existenciales:

```verum
type Plugin is some P: PluginInterface;
```

Véase [lenguaje/tipos](/es/docs/language/types#existential-opaque-types).

## Funciones a nivel de tipos {#type-level-functions}

Calcule tipos a partir de tipos en tiempo de compilación:

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

El lado derecho es una expresión de tipo que usa los parámetros; no hay
cuerpo de función que ejecutar — el compilador sustituye en la instanciación.

## Parámetros de contexto {#context-parameters}

Una función puede abstraer sobre *qué* contexto utiliza:

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// Quienes llaman especializan:
forward<Kafka>(msg);
forward<Redis>(msg);
```

El polimorfismo de contextos le permite escribir combinadores de orden
superior que **propagan** contextos desde la retrollamada hacia quien llama:

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // quien llama también debe proveer C
{
    items.iter().map(f).collect()
}
```

## Polimorfismo de rango 2 {#rank-2-polymorphism}

Un campo con tipo `fn<R>(...)` guarda una función que funciona para todo `R`.
Cada llamada suministra su propio tipo de acumulador. El campo puede conservar
los mismos valores capturados entre esas llamadas.

Una función síncrona de rango 2 puede pasarse por valor a un parámetro que
acepta un `async fn<R>` con los mismos tipos de argumento, resultado y
requisitos de contexto. Un parámetro declarado con `fn<R>` requiere una
función síncrona.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

Ambas llamadas consumen elementos enteros. El primer reductor los suma a un
acumulador entero. El segundo actualiza un booleano cuando un elemento es
igual a siete. Asignar a `step` una función especializada a acumuladores
enteros falla porque el campo también acepta otros tipos de acumulador.

El nombre `R` está en ámbito dentro del tipo de función del campo. Al
construir el campo, el parámetro de clausura `sink` obtiene su tipo de esa
declaración.

En firmas de teoremas dependientes comprobadas bajo `verum-source-pi-id/1`, un
tipo de función de rango 2 también puede cuantificar únicamente sobre
metaparámetros con una lista vacía de parámetros de valor —por ejemplo,
`fn<i: meta X>() -> E(w(r(i)), w(i))`— sin requerir ningún argumento ficticio
en tiempo de ejecución. La aplicación explícita de término (`law(j)`) instancia
el metaparámetro ligado y se elabora al mismo producto dependiente que
`forall i: X. ...` bajo la reproducción nativa de pruebas; consulte
[Perfil de verificación para sistemas de conocimiento](/es/docs/verification/knowledge-systems#exact-verum-source-profile).

## Parámetros de tiempo de vida / región {#lifetime-region-parameters}

La gramática acepta un tiempo de vida en cualquier lugar donde pueda aparecer
un parámetro de tipo, por lo que esto se analiza sintácticamente:

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**No restringe nada.** Las anotaciones de tiempo de vida se analizan y se
descartan: `&'static Text` y `&Text` se comprueban de forma idéntica, y una
firma cuyas anotaciones discrepan entre sí se acepta exactamente igual que una
cuya anotaciones concuerdan. La seguridad de referencias en Verum proviene de
CBGR y del análisis de escape, que leen el código — no de las anotaciones.

Escríbalas solo como documentación, si acaso, y nunca como una afirmación que
el compilador vaya a hacer cumplir. La *inferencia* de regiones es donde vive
la garantía; véase [Referencias](/es/docs/language/references).

## Polimorfismo de universos {#universe-polymorphism}

Los universos distinguen los tipos de los universos que los contienen. Los
parámetros explícitos de nivel requieren el ajuste del sistema de tipos del
proyecto:

```toml
[types]
universe_polymorphism = true
```

Una función libre puede preservar el universo de un valor a nivel de tipos:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

La grafía alternativa declara el mismo tipo de parámetro de nivel:

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

Cada llamada instancia `u` de forma independiente; comprobar el cuerpo de la
función lo mantiene rígido. Un parámetro de nivel no es ni un parámetro de
tipo ordinario ni un valor en tiempo de ejecución. No se aceptan
restricciones de formación de universo como `A: Type(u)` ni firmas de rango
superior que porten universos. Para polimorfismo de valores ordinario, use
`fn identity<A>(value: A) -> A { value }`.

Véase [universos](/es/docs/language/universes) para la jerarquía, las firmas
importadas, la inferencia comprobada de niveles y sus límites.

## Valores por defecto en parámetros genéricos {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

El valor por defecto se usa cuando quien llama omite el argumento de tipo
(tenga en cuenta que `core.collections.Map<K, V>` propiamente dicho toma dos
parámetros de tipo y usa `DefaultHasher`):

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H es DefaultHasher por defecto

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H explícitamente CustomHasher
```

Un valor por defecto posterior puede usar argumentos de tipo anteriores. Por
ejemplo, con `Packet<A, B = Boxed<A>, C = B>`, escribir `Packet<Int>` asigna
tanto a `B` como a `C` el tipo `Boxed<Int>`. Escribir `Packet<Int, Bool>`
asigna a `C` el tipo `Bool`.

Un valor por defecto como `V = S.Item` selecciona `Item` a través de la
restricción de protocolo declarada en `S`. Esto también se mantiene cuando el
tipo concreto implementa otro protocolo con un tipo asociado llamado `Item`.

## Coherencia y reglas de huérfanos {#coherence-and-orphan-rules}

`implement P for T` solo es coherente si *bien*:

- `T` está definido en el `cog` actual, *o bien*
- `P` está definido en el `cog` actual.

Esta es la **regla de huérfanos**: impide que dos `cog` implementen el mismo
protocolo para el mismo tipo externo de maneras incompatibles.

Las infracciones se notifican actualmente como una advertencia `[coherence]`
en lugar de rechazarse — el código compila y se ejecuta. Véase
[Protocolos → Coherencia](/es/docs/language/protocols#coherence-orphan-rule)
para el diagnóstico y qué escribir en su lugar.

Una jerarquía de especialización permite que bloques `implement` *más
específicos* anulen a otros *menos específicos*:

```verum
implement<T: Display> MyProto for T { ... }          // bloque implement genérico
@specialize
implement MyProto for Text { ... }                    // gana cuando T = Text
```

Véase [lenguaje/protocolos](/es/docs/language/protocols#specialisation).

## Trampas en la unificación de genéricos {#generic-unification-gotchas}

### `T: U` en lugar de `T = U` {#t-u-instead-of-t-u}

`T: U` es una restricción (*T implementa U*). `T = U` es una restricción de
igualdad (*T es el mismo tipo que U*). Parecen similares, pero hacen cosas
distintas:

```verum
where T: Into<U>     // T puede convertirse a U
where T = U          // T es literalmente U (restrictivo)
```

### Varianza {#variance}

Verum no expone anotaciones de varianza sobre parámetros de tipo. La
subtipificación entre `Container<T>` y `Container<U>` exige `T = U`, salvo en
unos pocos tipos de la biblioteca estándar (`&T` covariante en `T`,
`fn(T) -> U` contravariante en `T` + covariante en `U`). Esto mantiene simple
el sistema de tipos; a costa de unas pocas conversiones que de otro modo
obtendría gratis.

### Profundidad de inferencia de tipos {#type-inference-depth}

Los genéricos profundamente anidados pueden estancar la inferencia. Anote
los tipos intermedios cuando el solucionador se queje:

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## Véase también {#see-also}

- **[Tipos](/es/docs/language/types)** — la gramática de tipos.
- **[Protocolos](/es/docs/language/protocols)** — tipos asociados, GATs.
- **[Tipos dependientes](/es/docs/language/dependent-types)** — Σ / Π / camino.
- **[Tipos de capacidad](/es/docs/language/capability-types)** — `T with [...]`.
- **[Tipos de refinamiento](/es/docs/language/refinement-types)** —
  refinamientos sobre parámetros.
