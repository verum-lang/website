---
sidebar_position: 8
title: Funciones integradas
description: Registro autorizado de las funciones integradas proporcionadas por el compilador de Verum, los tipos primitivos y las construcciones del lenguaje sin macros.
locale: "es"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/es/docs/reference/builtins"
---

# Funciones integradas {#built-in-functions}

Verum **no tiene macros con sufijo `!`**. Las operaciones cotidianas como
`print`, `assert`, `panic` y `join` se invocan con la sintaxis ordinaria de
llamada a función, la interpolación de cadenas usa literales `f"..."`, las
pruebas de patrones usan el operador `is` y la metaprogramación en tiempo de
compilación usa el prefijo `@` (`@cfg`, `@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Referencia gramatical (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## E/S {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

Da formato a `value` y lo escribe en la salida estándar seguido de un salto de
línea. Usa un literal de formato `f"..."` al imprimir varios valores o campos
formateados:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` es una función integrada del compilador con la **propiedad
computacional** `IO` en tiempo de compilación (por lo que llamarla dentro de una
`pure fn` se rechaza en tiempo de compilación). **No** requiere una cláusula de
contexto en tiempo de ejecución `using [...]` — los contextos en tiempo de
ejecución declarados por el usuario (`Logger`, `Database`, `Clock`, …) siguen
siendo explícitos mediante `using [...]` y `provide`.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

Escribe `value` en la salida de error estándar. Al igual que `print`, posee la
propiedad computacional `IO` y no requiere cláusula de contexto `using [...]`.

```verum
eprint(f"Error: could not open {path}");
```

Para manejadores de flujo de más bajo nivel (`stdout()`, `stderr()`, `stdin()`,
`read_line()`), monta `core.io.stdio`.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Da formato a `value` usando su implementación de `Debug`, lo escribe en la
salida de error estándar seguido de un salto de línea y devuelve `value` sin
modificar para poder insertarlo directamente dentro de una expresión. Exportado
desde `core.base.panic` e incluido en `core.prelude`.

```verum
let total = dbg(a + b) * 2;
```

---

## Aserciones {#assertions}

Las aserciones comprueban invariantes en tiempo de ejecución e invocan `panic`
si fallan. Bajo `@verify(static)` o `@verify(formal)`, el verificador también
las comprueba estáticamente para detectar cualquier contraejemplo demostrable en
tiempo de compilación.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Entra en pánico salvo que `condition` sea `true`.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Ambas aserciones evalúan `left`, y luego `right`, una sola vez cada una, usando
la misma comparación de igualdad que `left == right`. `assert_eq` entra en pánico
cuando difieren; `assert_ne` entra en pánico cuando resultan iguales. Pasa un
tercer argumento `Text` para sobrescribir el mensaje de fallo predeterminado.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Idéntica a `assert` en compilaciones de depuración, y **completamente elidida en
compilaciones de lanzamiento** (`verum build --release`) — la propia condición
ni siquiera se evalúa cuando las aserciones de depuración están desactivadas.
Úsala para comprobaciones costosas de invariantes en rutas críticas.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

El módulo `core.base.panic` (reexportado en `core.prelude`) también proporciona
`debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`,
`assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`,
`assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`,
`catch_unwind_async`, `resume_unwind` y `unsafe fn unreachable_unchecked`.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Evalúa `condition` en tiempo de compilación (plegando literales, aritmética,
comparaciones, `offset_of(T, field)` y propiedades de tipo como `T.size`,
`T.alignment` y `T.stride`). No emite código en tiempo de ejecución si tiene
éxito y falla la compilación si la condición es `false` o no puede plegarse en
tiempo de compilación.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Flujo de control {#control-flow}

Las funciones integradas de flujo de control devuelven el **tipo nunca** (`!`) y
poseen la propiedad computacional `Divergent`. El compilador trata cualquier
código posterior a una llamada como inalcanzable.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Finaliza la tarea o el proceso actual con un mensaje de error (formateado con
`f"..."` cuando sea necesario). En un entorno de ejecución alojado con
desenrollado habilitado, los pánicos se propagan al bloque `nursery` envolvente o
al límite `catch_unwind`; en configuraciones bare-metal
(`@cfg(runtime = "embedded")` o `@cfg(runtime = "no_runtime")`), `panic` invoca
el manejador de pánico embebido o aborta.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Marca una rama que los invariantes del programa garantizan que no puede
ejecutarse, entrando en pánico si se alcanza en tiempo de ejecución.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

Entra en pánico con `"not implemented"` (o con el mensaje suministrado). Úsala
para resguardos de protocolos o interfaces que se dejan intencionadamente sin
implementar.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Entra en pánico con el mensaje predeterminado `"not yet implemented"` (o con
el mensaje suministrado). Úsala como marcador de posición de rama sin terminar
durante el desarrollo; `verum lint` señala las llamadas `todo()` pendientes.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Primitivas asíncronas {#async-primitives}

Los combinadores asíncronos requieren un contexto de ejecución asíncrono; consulta
[Asincronía y concurrencia](/es/docs/language/async-concurrency). La gramática
define seis nombres asíncronos integrados (`join`, `try_join`, `join_all`,
`select_any`, `ready`, `pin`), respaldados por el compilador y por `core.async` /
`core.base.memory`.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// La función integrada del compilador admite 2 o más futuros; core.async también exporta join3, join4, join_all (join5 reside en core.async.select).
```

`join(...)` es una función integrada **variádica** manejada por el compilador:
acepta dos o más futuros, los consulta de forma concurrente y se resuelve en
una tupla con sus salidas de la misma aridad una vez que todos los futuros
completan (a diferencia de los auxiliares de aridad fija `join3` y `join4`
reexportados por `core.async`, y `join5` en `core.async.select`).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

Como `join`, pero cortocircuita en el primer `Result.Err`. `core.async.select`
también proporciona `try_join3` y `try_join_all`.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

Ejecuta concurrentemente una lista dinámica de futuros homogéneos y devuelve sus
salidas en el orden de entrada como una `List<T>`.

### `select_any` / `select_all` {#selectany-selectall}

En la gramática, `select_any` reserva el nombre de llamada para carreras
dinámicas; en `core.async`, la carrera dinámica sobre una lista de futuros la
proporciona `select_all` (junto con `select_either` y `race` para dos futuros, y
la expresión integrada `select { ... }` para ramas heterogéneas):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` devuelve `{ value, index, remaining }`, donde
`remaining` contiene los futuros no completados. Una lista vacía produce
`Result.Err(SelectError.EmptyInput)`.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Envuelve un valor síncrono en un `Future<Output = T>` que se resuelve de
inmediato en su primera consulta (exportada desde `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// Tipo del preludio en core.base.memory:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Fija un valor en una dirección estable para que los futuros y generadores
autorreferenciales puedan consultarse de forma segura. `Pin<T>` vive en
`core.base.memory` (incluido en `core.prelude`); construye un valor fijado con
`Pin.new(value)`.

---

## Tipos primitivos y preludio {#primitive-types-and-prelude}

### Tipos primitivos de la gramática {#grammar-primitive-types}

La gramática (`grammar/verum.ebnf`) y el analizador sintáctico definen
directamente los siguientes tipos integrados:

| Tipo | Significado |
|---|---|
| `Int` | Entero con signo de 64 bits predeterminado (`Int64`). |
| `Float` | Número en punto flotante IEEE 754 de 64 bits predeterminado (`Float64`). |
| `Bool` | Booleano (`true` / `false`). |
| `Char` | Valor escalar Unicode (`'a'`, `'λ'`). |
| `Text` | Tipo de texto semántico UTF-8 en propiedad. |
| `()` | Tipo unidad (valor único `()`). |
| `!` | Tipo nunca / fondo (expresiones divergentes; subtipo de todos los tipos). |
| `unknown` | Tipo superior (supertipo de todos los tipos; requiere estrechamiento mediante `is` o `match`). |
| `Interval` | Tipo de intervalo cúbico con extremos `i0` e `i1`. |
| `Prop` | Universo de proposiciones irrelevantes para la prueba (`Prop : Type(1)`). |

### Tipos numéricos de ancho fijo (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

Además de `Int` y `Float`, `core.base.primitives` (incluido en `core.prelude`)
proporciona tipos enteros y en punto flotante de ancho explícito:

- **Enteros con signo**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Enteros sin signo**: `UInt8` (con alias `Byte`), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **Flotantes IEEE 754**: `Float32`, `Float64`

### Preludio curado (`core.prelude` en `core/mod.vr`) {#curated-prelude-core-prelude-in-core-mod-vr}

Todo módulo de Verum monta automáticamente `core.prelude`, que contiene
únicamente los nombres de los que depende el propio lenguaje:

- **Portadores centrales**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`),
  `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Colecciones semánticas y texto**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Memoria y celdas**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`,
  `drop`
- **Protocolos centrales e iteración**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`,
  `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`,
  `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`,
  `range_inclusive`
- **Auxiliares de pánico y aserción**: `panic`, `abort`, `exit`, `assert`,
  `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Todo lo demás —E/S de sistema de archivos, primitivas de sincronización,
matemáticas, redes, tiempo y contextos estándar— se monta explícitamente
mediante `mount`.

---

## Intrínsecas de tiempo y sistema {#time-system-intrinsics}

Declaradas en `core.intrinsics.runtime.time` (y reexportadas por
`core.intrinsics`). Móntalas explícitamente donde sea necesario:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Estas descienden directamente a primitivas de reloj del sistema operativo sin
dependencias de libc en Linux (`clock_gettime` mediante VDSO), macOS
(`mach_absolute_time` / `gettimeofday` en `libSystem`) y Windows
(`QueryPerformanceCounter` / `GetSystemTimeAsFileTime` en `kernel32`).

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Nanosegundos de un reloj opaco y monótonamente creciente. Úsalo solo para
diferencias de tiempo transcurrido — inmune a ajustes del reloj de pared
(saltos NTP, horario de verano):

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Nanosegundos desde la época Unix (`1970-01-01T00:00:00Z` UTC). Úsalo para
marcas de tiempo y registros; no lo uses para medir intervalos porque el reloj
de pared puede retroceder.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Segundos enteros desde la época Unix. Mismas salvedades que `realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

Número de CPU lógicas notificadas por el sistema operativo. Útil para dimensionar
grupos de trabajadores.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Bloquea el hilo actual del sistema operativo durante al menos la duración
solicitada. Dentro de funciones `async`, prefiere temporizadores cancelables de
`core.async.timer` (`sleep_ms(...).await` / `sleep(...).await`) para no
bloquear el hilo del ejecutor.

---

## Cadenas de formato (`f"..."`) {#format-strings-f}

Verum ofrece literales de formato de primera clase `f"..."` (y multilínea sin
procesar `f"""..."""`) cuyas interpolaciones `{expr}` se analizan y comprueban
en tipos directamente. Consulta
[Literales etiquetados](/es/docs/language/tagged-literals) para conocer la
sintaxis completa de literales.

Las especificaciones de formato siguen a dos puntos dentro de `{...}`:

```verum
f"{value:04}"                 // rellena con ceros hasta ancho 4
f"{price:.2}"                 // 2 decimales
f"{p:>10}"                    // alinea a la derecha, ancho 10
f"{msg:^.20}"                 // centra, trunca a 20
f"{bytes:#x}"                 // hexadecimal con prefijo 0x
f"{value:?}"                  // forma de depuración
```

Minilenguaje de especificación de formato:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Construcciones del lenguaje sin macros {#macro-less-language-constructs}

Varias construcciones que son macros en otros lenguajes son formas gramaticales
nativas o funciones de tiempo de compilación con prefijo `@` en Verum:

| Necesidad | Sintaxis de Verum | Tipo |
|---|---|---|
| Cadena formateada | `f"x = {x}, y = {y}"` | Literal de cadena de formato |
| Predicado de patrón | `value is Some(x)` | Expresión de comparación `is` |
| Multiplexación asíncrona | `select { a = f1.await => ..., b = f2.await => ... }` | Expresión `select` |
| Concurrencia estructurada | `nursery { spawn task_a(); spawn task_b(); }` | Expresión `nursery` |
| Literales de arreglo / colección | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Literales y constructores |
| Metafunciones en tiempo de compilación | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | Metafunciones con prefijo `@` (`verum_ast::meta_fn::REGISTRY`) |
| Propiedades de disposición e identidad en tiempo de compilación | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Propiedades de tipo |

Las llamadas `@name(...)` en posición de expresión se validan contra
`verum_ast::meta_fn::REGISTRY` (además del espacio de nombres abierto
`@builtin_*`). Los nombres de reflexión reservados con
`Status::Unimplemented` (como `@type_name`, `@type_fields`, `@type_of` y
`@size_of`) se rechazan con `E0442` en lugar de devolver silenciosamente
`nil`; usa en su lugar las propiedades de tipo (`T.name`, `T.size`,
`T.alignment`, `T.id`).

---

## Véase también {#see-also}

- **[Metafunciones](/es/docs/reference/meta-functions)** — las contrapartes en
  tiempo de compilación con prefijo `@` (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@file`, `@line`) y la tabla de estado completa de
  `meta_fn::REGISTRY`.
- **[Asincronía y concurrencia](/es/docs/language/async-concurrency)** — `select`,
  `nursery`, `spawn` y `core.async`.
- **[Literales etiquetados](/es/docs/language/tagged-literals)** — `f"..."` y
  literales etiquetados (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Gramática (EBNF)](/es/docs/reference/grammar-ebnf)** — especificación sintáctica completa.
