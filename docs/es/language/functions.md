---
sidebar_position: 8
title: Funciones
description: "Documentación de Verum: Funciones."
locale: "es"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/es/docs/language/functions"
---

# Funciones {#functions}

## Inicio rápido {#quick-start}

Combina una `pure fn`, un parámetro de función de orden superior
(`fn(Int) -> Int`) y la actualización de un parámetro `&mut` en un único ejemplo
ejecutable:

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## Anatomía {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

De fuera hacia dentro:

- `public` — visibilidad; también se acepta `pub`.
- `async` — permite operaciones asíncronas; la llamada se ejecuta de forma ansiosa y devuelve su resultado declarado.
- `fn` — declaración de función.
- `callback: async fn(&mut Int) -> Int` — un parámetro invocable con un contrato asíncrono explícito.
- `counter: &mut Int` — un parámetro de referencia mutable.
- `-> Int` — el tipo de resultado, sin un envoltorio de futuro implícito.
- `{ ... }` — el cuerpo; su expresión final proporciona el resultado.

Los parámetros genéricos, los requisitos de contexto `using [...]`, las
fronteras de error tipadas y las precondiciones o poscondiciones son
componentes separados de la firma. Los contextos proporcionan dependencias en
tiempo de ejecución; las propiedades computacionales describen operaciones
inferidas del cuerpo. Una anotación de invocable no establece pureza.
Véase [inyección de contextos](./context-system.md),
[manejo de errores](./error-handling.md) y
[asincronía y concurrencia](./async-concurrency.md).

## Modificadores de función {#function-modifiers}

La visibilidad precede a los modificadores de función (`visibility` y
`function_modifiers` son producciones separadas en `verum.ebnf`). Las formas de
visibilidad son `public` (o su forma abreviada `pub`), `public(cog)`,
`public(super)`, `public(in path)`, `internal` (actualmente restringida al
módulo de definición), `protected` y `private` (predeterminada cuando se omite).

El orden importa para `function_modifiers`:

| Modificador | Significado | Implica |
|-------------|-------------|---------|
| `pure` | solicita comprobar las propiedades computacionales inferidas | sin expansión de cláusula de contexto; véanse las limitaciones más abajo |
| `meta` / `meta(N)` | ejecutable en tiempo de compilación en la etapa N | `pure`; solo puede usar `using` con meta contextos |
| `async` | se ejecuta de forma ansiosa y devuelve el resultado declarado | use `spawn` para una tarea separada; los futuros explícitos tienen su propio contrato de sondeo (*polling*) |
| `cofix` | punto fijo coinductivo (correcursivo) | debe satisfacer una comprobación de productividad |
| `unsafe` | puede realizar operaciones sin comprobar | quien llama requiere un bloque `unsafe { ... }` |

Los modificadores y los requisitos de contexto expresan contratos distintos.
En particular, `async` no solicita pureza, y `using [...]` declara dependencias
en tiempo de ejecución en lugar de un conjunto de propiedades computacionales.

### Plantilla de orden de firma {#signature-order-template}

Toda firma de función en Verum sigue un orden canónico de cláusulas (`grammar/verum.ebnf`):

```verum
@verify(formal)                                 // 1. atributos
public                                          // 2. visibilidad (public | pub | public(cog) | ...)
pure async unsafe                               // 3. modificadores (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. contextos de DI en tiempo de ejecución
    where T: Display                            // 6. restricciones genéricas
    requires items.len() > 0                    // 7. precondiciones
    ensures result >= 0                         // 8. poscondiciones
{
    items.len()
}
```

### Pureza y propiedades computacionales {#purity-and-computational-properties}

`pure fn` comprueba los requisitos computacionales de su cuerpo y de los
invocables que llama. Su regla de propiedades excluye `IO`, `Async`, `Mutates`,
`ReadsExternal`, `WritesExternal`, `FFI` y `Spawns`. Permite `Fallible`,
`Divergent` y `Allocates`: la pureza no garantiza la terminación ni la ausencia
de fallos. No todas las variantes de propiedades específicas de recursos están
cubiertas por esta regla de exclusión; véase la
[implementación de requisitos de propiedades](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs).

Una función pura puede actualizar un campo de un registro que posee. Asignar
al mismo campo a través de una referencia mutable modifica el registro de quien
llama y aporta `Mutates`. El acceso implícito a campos mediante `DerefMut` sigue
la misma regla. Leer el campo preserva la cota pura.

Las expresiones de argumentos por defecto y las cláusulas `requires`/`ensures`
también contribuyen a la cota comprobada de la función. Las operaciones
desconocidas en estas expresiones permanecen desconocidas a través de
envoltorios de reenvío.

Una función recursiva puede satisfacer un requisito de retrollamada síncrona
cuando el compilador logra seguir toda llamada alcanzable y descartar la
suspensión. Esto también se aplica a funciones mutuamente recursivas en
distintos módulos. Una llamada asíncrona o sin resolver alcanzable deja la
cota abierta. Una función recursiva síncrona puede seguir ejecutándose
indefinidamente.

Los requisitos de llamada provienen del tipo del invocable seleccionado. Una
huella de cuerpo conocida o una restricción declarada pueden establecer la
propiedad requerida; la falta de información no puede establecer pureza. En
particular, ni `fn(A) -> B` ni `async fn(A) -> B` por sí solos prometen una
retrollamada pura.

Un parámetro de tipo `pure fn(A) -> B` requiere una retrollamada síncrona
cuyas operaciones satisfagan la cota pura. La misma cota se aplica a una
retrollamada cuantificada localmente como `pure fn<T>(T) -> T`.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

Llamar a una función pura prestada comprueba su invocación. Tomar propiedad
también exige contabilizar la limpieza de sus capturas. En un índice de tipo,
una retrollamada pura sin contextos aplicada a entradas estables conserva la
identidad de la retrollamada y el orden de sus argumentos. Por ejemplo, dado
`p: C.at(f(x))`, devolver `p` como `C.at(g(x))` requiere evidencia de que los
valores de índice coinciden.

Una clausura o una función con nombre puede satisfacer un parámetro de
retrollamada síncrona cuando sus métodos concretos de origen llaman a otras
operaciones síncronas. Cuando el cuerpo itera sobre un valor en propiedad, el
comprobador sigue los métodos `into_iter` y `next` seleccionados y verifica la
limpieza del cursor y de sus elementos. Una función o clausura libera los
parámetros por valor que aún posee al retornar. Devolver un parámetro completo
transfiere la propiedad a quien llama. Una retrollamada puede pasar los únicos
campos de dos registros afines a una función síncrona. Por ejemplo, en
`sink(left.take(), right.take())`, cada `take` consume su registro y devuelve
su campo. Si un registro tiene su propio destructor o un retorno anticipado
lo deja sin consumir, su limpieza sigue contando para la cota de la
retrollamada.
Un constructor de registro que almacena una copia de una retrollamada mantiene
vivas sus capturas en el registro devuelto. Un registro de entrada con su propio
`Drop` aún puede ejecutar ese destructor cuando la copia original sale de
ámbito. Una operación desconocida en cualquiera de estas rutas deja abierta
la cota de la retrollamada.
Por ejemplo, una retrollamada puede analizar un `Text` con `parse_int()`,
transformar el valor de éxito con `Result.map` y transformar el error con
`Result.map_err`. Ambas transformaciones deben satisfacer sus tipos de
retrollamada síncrona declarados. Pasar una transformación asíncrona falla en
la llamada que la requiere.

La misma regla se aplica a `@intrinsic(...)`: comprobar sus operandos no
establece las propiedades computacionales de la operación. Sin un contrato de
operación conocido, el comprobador conserva una huella sin restricciones y se
niega a usarla como evidencia de pureza. Las operaciones reducidas a constantes
obtienen su contrato puro del registro canónico de VBC; esto no otorga pureza
a las operaciones en tiempo de ejecución ni a sus argumentos. La suma, resta,
multiplicación y división con signo escalares comprobadas tienen una cota de
construcción de valor: pueden asignar su resultado `Maybe` y fallar al asignar,
pero no llaman a código de usuario ni acceden a estado externo. El
desbordamiento aritmético se representa con `Maybe.None`. Esta cota también se
aplica a constructores de datos seleccionados, con independencia de los
requisitos de sus argumentos. Las sentencias excluidas por los predicados `@cfg`
del objetivo de compilación no aportan propiedades.

Una declaración intrínseca sin cuerpo hereda únicamente la cota establecida
por su reducción VBC seleccionada, incluso a través de alias importados. Una
anotación intrínseca sobre un cuerpo fuente no sustituye la comprobación de
ese cuerpo. Una cota síncrona excluye la suspensión; no establece pureza ni
elimina los requisitos de las expresiones de argumento. Las operaciones no
clasificadas permanecen sin restricciones.

La longitud en bytes y las vistas de bytes de `Text`, la longitud de porciones
y las vistas de puntero integradas de porciones/arreglos tienen una cota de
construcción de valor. Leen la entrada suministrada y pueden asignar o fallar;
los cálculos de sus operandos conservan sus propios requisitos.

Un envoltorio solo de referencia puede preservar la cota de un intrínseco antes
de comprobar su cuerpo completo cuando reenvía parámetros declarados
directamente a esa operación seleccionada. Los parámetros genéricos deben
pertenecer a la declaración, los tipos de argumento deben coincidir con
exactitud y cualquier conversión escalar debe superar la comprobación ordinaria
de conversión (*cast*). El trabajo ejecutable adicional, las entradas ocultas o
una conversión no probada no heredan esta evidencia.

Una vez comprobado el cuerpo de un método, su cota inferida permanece adjunta
a ese método para llamadas directas y uso como valor de función. Otro método
con el mismo nombre no puede suministrar esa evidencia.

Cuando un campo de registro y un método de instancia tienen el mismo nombre,
una expresión de miembro lee el campo. En caso contrario, un método
seleccionado como `counter.read` conserva el tipo concreto del receptor al
convertirse en invocable. Sus parámetros ordinarios, resultado y cota
asíncrona siguen aplicándose. Por ejemplo, un método
`async fn read(&self, n: Int) -> Int` puede almacenarse como `async fn(Int) -> Int`.
Un consumidor que requiera `fn(Int) -> Int` lo rechaza. Una firma `pure fn`
importada aporta una cota síncrona incluso cuando su cuerpo de implementación
no está disponible.

La información de propiedades inferida puede no estar disponible para llamadas
adelantadas y declaraciones importadas. Por tanto, una llamada sin evidencia
suficiente puede rechazarse dentro de una función pura aunque su
implementación sea pura. No hay garantía general de inferencia de propiedades
independiente del orden de declaración ni de transporte completo de propiedades
a través de bibliotecas compiladas.

Los requisitos de contexto son independientes. `using [C]` declara una
dependencia en tiempo de ejecución y no está permitido en una función pura.
`using [!C]` no es una anotación de pureza, y la exclusión del uso de contexto
en el cuerpo no se hace cumplir por completo. Las propiedades computacionales
como IO no son declaraciones de contexto disponibles implícitamente. Véase
[inyección de contextos](./context-system.md) para las comprobaciones de
contexto admitidas.

## Parámetros {#parameters}

Patrones de parámetro, no solo nombres:

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

El parámetro receptor utiliza las formas dedicadas:

```verum
fn method(&self) { ... }               // préstamo inmutable
fn mutate(&mut self) { ... }           // préstamo mutable
fn consume(self) { ... }               // por valor
fn read_checked(&checked self) { ... } // préstamo de seguridad probada
```


En una función síncrona segura, `@noescape` sobre un parámetro nombrado `&T`
o `&mut T` limita el préstamo a la llamada. La implementación puede leer el
referente y modificarlo mediante una referencia mutable. Devolver el préstamo,
almacenarlo en un objeto que sobrevive o capturarlo en una clausura devuelta
es un error de tiempo de vida. Una referencia ya almacenada dentro del
referente conserva su propio tiempo de vida al copiarse.

Una clausura `move` puede poseer un registro y pasarlo a una función acotada
en cada llamada. Si esa función copia una referencia compartida del registro
en su resultado, el resultado toma prestado el referente original. Una
referencia al propio campo de la captura permanece dentro de la llamada.

El mismo atributo sobre `&self` o `&mut self` acota el préstamo del receptor a
la llamada. Un método puede devolver una referencia almacenada previamente en
el receptor cuando su referente vive lo suficiente. Tomar prestado el propio
almacenamiento del receptor y devolver ese préstamo es un error de tiempo de
vida.
Un método como `pair.exchange(first, last)` puede devolver ambos valores
previos y almacenar dos nuevas referencias. Cada nuevo referente debe permanecer
vivo mientras quien llama utilice la referencia almacenada correspondiente.

Una implementación de protocolo hereda este requisito en la posición del
receptor o del argumento, incluso cuando la implementación utiliza un nombre de
parámetro distinto. Quienes llaman pueden pasar un búfer local mediante una
restricción de protocolo genérico o un receptor de protocolo dinámico.

### Valores por defecto de parámetros {#default-parameter-values}

Los parámetros finales pueden declarar expresiones de valor por defecto que se
evalúan siempre que una llamada omita esos argumentos:

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // se evalúa a 42 usando el `seed` del módulo declarante
}
```

La evaluación de argumentos por defecto hace cumplir cuatro contratos en tiempo
de compilación:

- **Aislamiento de ámbito léxico.** Una expresión de valor por defecto omitida
  se evalúa en el ámbito léxico de su módulo declarante (resolviendo las
  constantes, funciones auxiliares, tipos y ámbito de receptor del módulo
  declarante). Nunca captura variables locales del llamador, enlaces del módulo
  llamador, pistas de tipo de retorno del llamador ni enlaces genéricos del
  llamador.
- **Rechazo de ciclos y profundidad.** Las cadenas cíclicas directas y mutuas de
  argumentos por defecto se rechazan en tiempo de compilación, y la elaboración
  de argumentos por defecto anidados está acotada a una profundidad máxima de
  anidamiento de 8.
- **Portadores escalares declarados.** Los valores por defecto literales
  serializados se validan frente al portador escalar semántico declarado del
  parámetro en lugar de frente a una ranura ABI de puntero borrado o una pista
  textual de tipo. Los alias de enteros con ancho de puntero (`USize`,
  `UIntSize`, `usize`, `ISize`, `IntSize`, `isize`, y los alias de tipo
  transparentes sobre ellos) conservan su signo y todo su dominio de 64 bits
  (`0..=18446744073709551615` para `USize`;
  `-9223372036854775808..=9223372036854775807` para `ISize`). Los sufijos de
  literales enteros deben coincidir con el portador declarado; se rechazan los
  literales fuera de rango, los sufijos discordantes y los valores por defecto
  literales escalares sobre punteros sin procesar o referencias inseguras
  (`*const T`, `*mut T`, `&unsafe T`).
- **Valores por defecto importados desde archivos compilados.** Los valores por
  defecto literales escalares se serializan en los metadatos del módulo y se
  reproducen a través de fronteras de archivos compilados con comprobación
  completa del portador. Las expresiones por defecto no literales dependen de su
  ámbito léxico de definición y se rechazan con un diagnóstico explícito cuando
  se omiten en una llamada a una función importada desde un archivo compilado,
  en lugar de fallar en silencio o informar un error de aridad incorrecta.

### Nombres en tipos de función {#names-in-function-types}

Una entrada nombrada en un tipo de función puede aparecer en tipos de entrada
posteriores y en el resultado. Cada llamada sustituye sus argumentos en el
orden en que fueron pasados. Aquí el resultado está indexado por los dos
valores suministrados a `op`.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

Una declaración `pure fn` sin contextos puede proporcionar un índice. Por
ejemplo, `difference(left, right)` y `difference(right, left)` seleccionan
índices distintos. Un alias de importación preserva la identidad de la función
original.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

Un tipo de función anidado puede usar una entrada externa. Una entrada interna
con el mismo nombre la oculta. Un nombre introducido dentro de un refinamiento
como `Int where |x| true` es local a su predicado.

## Retorno {#return}

La última expresión del cuerpo es el valor de retorno. `return expr;` es un
operador de flujo de control para el retorno anticipado.

Una anotación de retorno omitida puede inferirse del cuerpo de la función. Use
un tipo de retorno explícito en una frontera pública; una función que no
devuelve ningún valor tiene tipo `()`.

Una función genérica puede devolver el resultado de un método prestado sobre
un parámetro que posee. En este ejemplo el cursor se consume cuando
`take_first` retorna. La implementación de `next` seleccionada determina si su
elemento puede sobrevivir al cursor.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

Un cursor que produce un entero puede devolverlo por valor. Un cursor que
copia una referencia compartida de un campo puede devolver esa referencia
mientras viva su destino original. Devolver una referencia a un entero
almacenado dentro del cursor produce `E312` porque el almacenamiento del
cursor termina en el retorno. La misma comprobación se aplica a través de una
función de reenvío y a través de una declaración importada.

Un trabajador (*worker*) puede conservar una referencia a datos propiedad de
quien llama a través de un sondeo pendiente (`Pending`). Por ejemplo, un
envoltorio puede llamar a `self.work.read(&mut self.clock)` y devolver el
trabajador a quien llama. Si el `read` seleccionado almacena una referencia al
reloj del envoltorio en el trabajador devuelto, la llamada produce `E312`
porque el reloj se destruye con el envoltorio. La misma comprobación se aplica
cuando quien llama importa la implementación desde un archivo compilado.

La misma regla se aplica cuando una función extrae un trabajador de una ranura
mutable `Maybe<F>`. Puede volver a colocar el trabajador en `Pending` y leer
un resultado de datos propiedad de quien llama en el siguiente sondeo.
Almacenar una referencia al contexto temporal del sondeo en el trabajador
produce `E312` incluso cuando la función solo devuelve un booleano.

Un método estático puede devolver el mismo tipo de resultado. Por ejemplo, una
implementación de `Source<T>` puede declarar
`origin<I: Feed<Item = T>>(input: I) -> T`. Si el método `read` seleccionado
copia una referencia existente de `input`, `Source<&Int>.origin(input)`
devuelve una referencia al entero original. Ese entero debe sobrevivir al
resultado. El mismo requisito se aplica cuando `origin` reenvía `input` a un
auxiliar genérico que llama a `read`.

Una tupla puede transportar el resultado del método junto con su entrada
original. Aquí `pair(73)` devuelve `(73, 73)`. Para un registro con un campo
de referencia compartida, el `clone` seleccionado puede copiar la referencia
existente del campo cuando su destino sobrevive al par devuelto.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

Un resultado declarado `List<T>` admite copiar arreglos numéricos empaquetados
producidos directamente en una nueva lista extensible, sujeto a las
[limitaciones al devolver arreglos](./types.md#returning-an-array-as-a-list).
Esto se aplica en la propia frontera de retorno de la función o clausura.

La propagación de errores con `?` utiliza la frontera de retorno de la función
o clausura más cercana, salvo que un `try` en ese mismo invocable maneje el
fallo. Los tipos esperados para campos de registro, argumentos y variables
locales anotadas no sustituyen el tipo de retorno del invocable. Véase
[propagación de errores](/es/docs/language/error-handling).

## Funciones generadoras {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**Un generador declara el tipo que PRODUCE (`yield`), no el tipo que devuelve.**
`fn* fibonacci() -> Int` es una función cuyos llamadores reciben un
`Iterator<Item = Int>`; el `-> Int` describe un `yield`. Escribir
`-> Iterator<Int>` indica que el generador produce iteradores completos.

- `fn*` — generador síncrono; declare `-> T`, quienes llaman reciben `Iterator<Item = T>`.
- `async fn*` — generador asíncrono; declare `-> T`, quienes llaman reciben
  `AsyncIterator<Item = T>`, que es un `Stream<T>`.

`grammar/verum.ebnf` establece la regla en la producción `yield`
(`fn* range(n: Int) -> Int`), y la biblioteca estándar la escribe de la misma
manera: `core/shell/command.vr` declara
`async fn* stream_lines(&self) -> Result<Text, ShellError>`, produciendo un
resultado cada vez.

## Invariantes de bucle y `decreases` {#loop-invariants-and-decreases}

Los bucles dentro de funciones verificadas aceptan dos cláusulas:

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` — debe cumplirse al entrar y después de cada iteración.
- `decreases` — una medida bien fundada que decrece estrictamente en cada
  iteración. Demuestra la terminación.

## Contratos {#contracts}

### `requires` — precondiciones {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Varias precondiciones pueden separarse con comas en una sola cláusula
`requires` o conjuntarse repitiendo la palabra clave `requires` en líneas
separadas.

### `ensures` — poscondiciones {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Varias poscondiciones pueden escribirse bien separadas con comas en una sola
cláusula `ensures`, bien repitiendo la palabra clave `ensures`; también se acepta
`where ensures <expr>` para poscondiciones (`where requires` no se analiza
sintácticamente). `result` hace referencia al valor de retorno. Véase
**[verificación → contratos](/es/docs/verification/contracts)** para la
gramática completa de cláusulas.

### `old(expr)` en poscondiciones {#old-expr-in-postconditions}

`old(expr)` captura el valor de `expr` al entrar en la función — útil para
contratos «delta»:

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` — contratos de bucle {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // verdadero en cada iteración
        decreases hi - lo                             // estrictamente decreciente → terminación
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

El `invariant` debe implicar la poscondición cuando se conjunta con la negación
de la condición del bucle. La expresión `decreases` debe ser un valor no
negativo y bien fundado que decrezca estrictamente en cada iteración —
demuestra que el bucle termina.

### Cómo se descargan los contratos {#how-contracts-are-discharged}

1. Las cláusulas `requires` / `ensures` generan obligaciones SMT en la
   **Fase 3a** (contratos) y la **Fase 4** (análisis semántico).
2. `invariant + decreases` generan obligaciones locales al bucle en la
   Fase 4.
3. Cada obligación se despacha a un único adaptador de solucionador o al
   portafolio según la estrategia `@verify(...)` de la función.
4. Los resultados se almacenan en caché indexados por huella SMT-LIB y se
   reutilizan entre compilaciones incrementales.

Véase **[verificación → contratos](/es/docs/verification/contracts)** para
la semántica completa y
**[recetario → añadir verificación](/es/docs/cookbook/adding-verification)**
para un recorrido guiado.

## Manejo de errores {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` propaga un `Result.Err` o `Maybe.None` a través de la conversión de
  retorno del invocable o de su manejador `try` local.
- `throw E` construye y propaga un error. Fuera de un bloque `try ... recover`,
  usar `throw` en una función sin una cláusula `throws(...)` coincidente emite
  una advertencia del compilador (declare `throws(...)` en la firma o maneje
  el error en `try ... recover`).

## Clausuras {#closures}

Un valor ordinario `fn(T) -> U` puede representar una función con nombre o una
clausura con un entorno compartido. Una clausura usa `|parameters| expression`;
escriba `|| expression` cuando no haya parámetros.

Un contrato de invocable proporciona los tipos de los parámetros de clausura
omitidos. Cuando usted anota un parámetro, debe aceptar toda entrada que
quien llama pueda pasar. Por ejemplo, una clausura que recibe `Bool` no puede
cubrir un parámetro `fn(Int) -> Int`. La misma regla se aplica a `fn<A>(A) -> A`
para toda elección de `A`.

Una conversión a un tipo de función requiere un invocable con una firma
compatible. Un entero o un puntero sin procesar no pueden suministrar una
retrollamada, ni siquiera dentro de `unsafe`.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

Esta función devuelve `7`. La creación de la clausura comprueba el tipo de
declaración original de cada valor capturado. Las capturas en propiedad deben
tener uso sin restricciones: un recurso afín o lineal no puede entrar en un
invocable compartido ordinario. La falta de evidencia de tipo es un rechazo, no
permiso para copiar. Los tipos de parámetro y resultado de una función no
describen la propiedad de su entorno.

En el intérprete, una captura inmutable posee una copia hecha usando las
reglas ordinarias de copia de valores del tipo capturado. Copiar el invocable
resultante conserva ese mismo entorno. Sus valores capturados se destruyen
cuando se libera el último propietario del invocable. Enlazar un invocable
leído desde un campo de registro también retiene un propietario; terminar ese
enlace no invalida el invocable del registro.

Una función genérica puede devolver una clausura que llama a una función
suministrada. Cuando esa función devuelve una copia de una referencia
compartida capturada, la referencia devuelta sigue apuntando al valor original.
En este ejemplo `later(4)` devuelve una referencia a `value`, y
`probe_reference()` lee `73`.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

El valor original debe vivir hasta el último uso de la referencia. Si la
función suministrada toma prestado un campo de su propio receptor capturado,
ese receptor también debe permanecer vivo mientras el resultado esté en uso.

Las retrollamadas puras conllevan los mismos requisitos de almacenamiento
cuando una clausura devuelta las llama. La restricción de entrada `A: Copy`
permite que cada invocación pase su argumento a la primera retrollamada y
libere el argumento original de forma síncrona.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

Con duplicar seguido de sumar tres, la composición transforma 20 en 43.
Invertir las retrollamadas transforma 20 en 46 y 11 en 28. Si una retrollamada
genérica puede devolver una referencia hacia su propio almacenamiento
capturado, quien llama debe establecer que la referencia sigue siendo válida.
Importar la composición desde un módulo compilado preserva esta comprobación.

Un método de instancia también puede guardarse como invocable. Evaluar
`let read = make_counter().read` evalúa `make_counter()` una vez y mantiene el
receptor resultante disponible para cada llamada. El temporal original y la
copia del invocable siguen cada uno las reglas ordinarias de destrucción. Para
guardar un método que recibe `&mut self` sobre un registro, enlácelo mediante
una referencia mutable viva, como `let loan = &mut counter; let update = loan.update;`.
Las llamadas mediante `update` modifican entonces `counter`. Un registro mutable
que requeriría una celda de captura con propiedad recibe un diagnóstico cuando
esa celda carece de un ciclo de vida tipado.

Las capturas mutables usan celdas compartidas. La comprobación se aplica al
contenido de la celda, de modo que encapsular un recurso no elude su
restricción de propiedad:

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

Esta función devuelve `9`: ambas llamadas acceden a la misma celda. Compartir
un invocable no promete estado independiente ni seguridad entre hilos. Las
referencias explícitas conservan su tipo de referencia y permanecen sujetas a
las reglas de préstamo y tiempo de vida; esta comprobación de propiedad no
demuestra esas reglas por sí sola. Las celdas de captura mutable no portan
el ciclo de vida tipado necesario para argumentos invocables en propiedad ni
para propietarios invocables capturados. Esas fronteras rechazan el portador no
admitido; la invocación local basada en celdas sigue disponible en el
intérprete.

Las clausuras genéricas conservan los argumentos de tipo exactos de su creador,
con independencia de los valores capturados. Esos argumentos permanecen
disponibles después de que el creador retorne, incluso cuando la clausura crea
otra clausura:

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

Esta función devuelve `7`. Instanciaciones distintas conservan argumentos de
tipo separados. La invocación, las retrollamadas síncronas y la recuperación
ante pánico utilizan la evidencia propia de la clausura. La especialización
nativa sigue la creación de la clausura y especializa los cuerpos anidados,
eliminando los argumentos de tipo dinámicos. La ejecución nativa requiere
que el productor exacto del invocable permanezca disponible para
el reductor (*lowerer*). Los entornos inmutables formados y copiados localmente
tienen ciclos de vida tipados; los valores invocables que cruzan parámetros,
valores de retorno, almacenamiento agregado o uniones de flujo de control
se rechazan cuando no puede establecerse su contrato de productor. Ni
una firma coincidente ni un puntero con la forma esperada otorgan esa
autoridad faltante. La recuperación completa de todos los valores de función
con nombre y entornos mutables queda fuera del contrato de reducción nativa.

Los argumentos faltantes, los tipos asociados sin resolver y las ranuras
genéricas heredadas ambiguas se rechazan. Un valor de función genérica con
nombre necesita una firma de invocable esperada completa para determinar sus
argumentos de tipo. El bytecode heredado con valores capturados pero sin
tipos de captura declarados debe recompilarse.

Una clausura tiene su propia frontera de retorno y recuperación. Su `?` usa
su propio tipo de retorno, ya sea escrito explícitamente o inferido de su firma
de invocable. Un `try` externo que rodee la expresión de clausura no se
convierte en el manejador de la clausura. Véase
[invocables anidados y recuperación](/es/docs/language/error-handling#nested-callables-and-recovery).

## Declaraciones adelantadas {#forward-declarations}

En bloques `extern` y cuerpos de protocolo, `fn` termina con `;` en lugar de
un cuerpo:

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
