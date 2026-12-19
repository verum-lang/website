---
sidebar_position: 8
title: Funciones integradas
description: El registro completo de funciones provistas por el compilador — `print`, `assert`, `panic`, `join` y afines.
locale: "es"
canonicalId: "reference/builtins"
canonicalSha256: "847a9c509f72cf90"
slug: "/es/docs/reference/builtins"
---

# Funciones integradas {#built-in-functions}

Un pequeño conjunto de funciones es **provisto por el compilador** en lugar de
la biblioteca estándar. Se escriben como llamadas a función ordinarias —
Verum no tiene macros con sufijo `!` como Rust —, pero su implementación está
integrada directamente en el compilador.

Esta página es el registro autorizado, organizado por categoría.

Referencia gramatical:

```ebnf
builtin_call = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io            = 'print' | 'eprint' ;
builtin_assertion     = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow  = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async         = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
```

## E/S {#i-o}

### `print` {#print}

```verum
fn print(args: ...Display);
```

Escribe sus argumentos en la salida estándar, separados por espacios y seguidos
de un salto de línea. Acepta cualquier cantidad de valores que implementen `Display`.

```verum
print("hello");                     // hello
print("x =", x, "y =", y);          // x = 3 y = 4
print(f"value: {x}");               // value: 3   (cadena con formato)
```

`print` es una **función integrada**: las funciones que la llaman **no**
necesitan una cláusula `using [...]`. La salida estándar forma parte de un
pequeño conjunto de efectos integrados (`print`, `eprint`, `println`, `assert`,
`panic`, `unreachable`, `todo`, `unimplemented`) que omiten el mecanismo de
contextos de usuario. Los contextos declarados por el usuario (Logger, Database, Clock, ...)
siguen requiriendo su declaración explícita `using [...]`.

### `eprint` {#eprint}

```verum
fn eprint(args: ...Display);
```

Idéntica a `print`, pero escribe en la salida de error estándar.

```verum
eprint(f"Error: could not open {path}");
```

## Aserciones {#assertions}

Las aserciones son comprobaciones en tiempo de ejecución que llaman a `panic`
si fallan. Bajo `@verify(static)` o `@verify(formal)`, el motor SMT también las
verifica en tiempo de compilación: una aserción fallida con un contraejemplo
demostrable produce un error de compilación.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, message: Text);
```

Produce un pánico a menos que `condition` sea `true`.

```verum
assert(x > 0);
assert(list.len() > 0, "list must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T);
fn assert_ne<T: Eq + Debug>(left: T, right: T);
```

Ambas aserciones evalúan el operando izquierdo y luego el operando derecho, una
vez cada uno. Utilizan la misma operación de igualdad que `left == right`.
`assert_eq` falla cuando los operandos difieren. `assert_ne` falla cuando son
iguales. Pase un literal de cadena como tercer argumento para identificar la
expectativa fallida. Con dos argumentos, el mensaje de fallo es
`assertion failed: left != right` o `assertion failed: left == right`, respectivamente.

```verum
assert_eq(result, expected);
assert_ne(connection_id, 0);
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, message: Text);
```

Igual que `assert`, pero **se omite en compilaciones de lanzamiento** (`verum build
--release`). Úsela para invariantes costosos en rutas críticas.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

## Flujo de control {#control-flow}

Estas funciones devuelven el **tipo nunca** (*never type*, `!`). El compilador
trata a sus llamadores como divergentes: ningún código posterior en el ámbito es
alcanzable.

### `panic` {#panic}

```verum
fn panic(message: Text) -> !;
fn panic(args: ...Display) -> !;
```

Termina la tarea o el proceso actual con un mensaje de error. En un hilo,
desenrolla la pila (si el desenrollado está habilitado) y se propaga al *nursery*;
en `#[no_std]`, aborta.

```verum
panic(f"unexpected state {state}");
panic("not implemented for tagged variant");
```

### `unreachable` {#unreachable}

```verum
fn unreachable() -> !;
fn unreachable(message: Text) -> !;
```

Produce un pánico con el mensaje "unreachable code reached". Úsela en ramas
`match` que agotan la entrada pero cuya exhaustividad no puede demostrarse ante
el compilador, o en puntos donde los invariantes garantizan que nunca se ejecutarán.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented() -> !;
fn unimplemented(reason: Text) -> !;
```

Produce un pánico con "not yet implemented". Semánticamente equivalente a
`todo()`; use `unimplemented` cuando planee dejar el cuerpo sin implementar
(por ejemplo, un *stub* de interfaz que el usuario debe completar).

### `todo` {#todo}

```verum
fn todo() -> !;
fn todo(note: Text) -> !;
```

Produce un pánico con "todo". Úsela durante el desarrollo para dejar marcadores
de posición. La herramienta `verum lint` informa las llamadas a `todo()` como advertencias.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

## Primitivas asíncronas {#async-primitives}

Todas las funciones asíncronas integradas requieren un contexto de ejecución asíncrona;
véase [concurrencia asíncrona](/es/docs/language/async-concurrency).

### `join` {#join}

```verum
async fn join<A, B>(a: Future<A>, b: Future<B>) -> (A, B);
async fn join<A, B, C>(a: Future<A>, b: Future<B>, c: Future<C>) -> (A, B, C);
// … hasta aridad 8
```

Ejecuta todos los *futures* concurrentemente. Devuelve sus resultados como una
tupla una vez que todos hayan finalizado. Si algún *future* entra en pánico, los
demás se cancelan y el pánico se vuelve a lanzar.

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(fetch_header(), fetch_body(), fetch_footer()).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E>(
    a: Future<Result<A, E>>,
    b: Future<Result<B, E>>,
) -> Result<(A, B), E>;
// … hasta aridad 8
```

Igual que `join`, pero hace cortocircuito en el primer `Err`. Todos los elementos
de la tupla deben tener el mismo tipo de error.

```verum
let (rows, meta) = try_join(db.rows(), db.meta()).await?;
```

### `join_all` {#joinall}

```verum
async fn join_all<T>(futures: List<Future<T>>) -> List<T>;
```

Ejecuta una cantidad variable de *futures* con idéntico tipo de resultado.
Devuelve todos los resultados como una `List<T>`. Cualquier pánico se propaga.

### `select_any` {#selectany}

```verum
async fn select_any<T>(futures: List<Future<T>>) -> (T, Int, List<Future<T>>);
```

Finaliza cuando completa el **primer** *future*. Devuelve el resultado, el
índice del *future* ganador y los *futures* restantes (sin consultar).

```verum
let (winner, idx, rest) = select_any([fast, medium, slow]).await;
print(f"task {idx} won with {winner}");
// `rest` sigue activo — descártelo o vuelva a esperarlo con `.await`.
```

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> Future<T>;
```

Envuelve un valor síncrono en un `Future<T>` que está inmediatamente listo.
Útil para *stubs* y flujos de control que esperan un *future*.

```verum
let fut: Future<Int> = ready(42);
let x = fut.await;      // 42
```

### `pin` {#pin}

```verum
fn pin<T>(value: T) -> Pin<T>;
```

Fija un valor en su ubicación actual de memoria para que los *futures*
autorreferenciales puedan consultarse de forma segura. La mayoría de los usuarios
solo encuentran `pin` a través de la expansión de `async`; rara vez se necesita
su uso manual.

## Intrínsecos de tiempo y sistema {#time-system-intrinsics}

Procedentes de `core.intrinsics.runtime.time` — montados automáticamente en
cada *cog*. Son envoltorios directos sobre los relojes del sistema operativo; el
costo es una llamada al sistema o una única llamada a `mach_absolute_time` /
`QueryPerformanceCounter` en la plataforma respectiva.

### `monotonic_nanos` {#monotonicnanos}

```verum
fn monotonic_nanos() -> UInt64
```

Nanosegundos desde un punto de referencia opaco y monótonamente creciente
(arranque del núcleo en Linux; `mach_absolute_time` en macOS). El valor devuelto
no tiene significado de época Unix: úselo solo para *diferencias*.

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

Inmune a los ajustes del reloj de pared (saltos NTP, horario de verano, ajustes
del usuario). La única opción correcta para *benchmarks*, tiempos de espera y
limitación de tasa.

### `realtime_nanos` {#realtimenanos}

```verum
fn realtime_nanos() -> UInt64
```

Nanosegundos desde la época Unix (1970-01-01T00:00:00Z UTC). Úsela para marcas
de tiempo y registros; **no** para medir intervalos, ya que el reloj puede
retroceder.

### `realtime_secs` {#realtimesecs}

```verum
fn realtime_secs() -> Int64
```

Segundos enteros desde la época Unix. Mismas salvedades que `realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
fn num_cpus() -> Int
```

Número de CPU lógicas tal como lo ve el núcleo. Úsela al dimensionar grupos de
hilos o distribución en colas de trabajo. Coincide con lo que el planificador
asíncrono elegiría automáticamente cuando `async_worker_threads = 0`.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
fn sleep_ms(ms: Int);
fn sleep_ns(ns: Int);
```

Bloquea el hilo actual (o la tarea, cuando se llama desde una `async fn`)
durante al menos la duración indicada. La precisión depende del sistema operativo:
en Linux `sleep_ns` se resuelve a `nanosleep`; en macOS a `mach_wait_until`.

Úsela con moderación desde código asíncrono: prefiera esperas cancelables
expuestas por el entorno de ejecución asíncrono (`time.sleep(...).await`).

## Cadenas de formato (`f"..."`) {#format-strings-f}

No es una función, pero está estrechamente acoplada a `print`. `f"..."` es un
literal cuyas interpolaciones `{expr}` se comprueban en tiempo de compilación.
Véase [Literales etiquetados](/es/docs/language/tagged-literals) para la gramática.

Las especificaciones de formato usan el separador de dos puntos:

```verum
f"{value:04}"                 // rellenar con ceros hasta ancho 4
f"{price:.2}"                 // 2 decimales
f"{p:>10}"                    // alinear a la derecha, ancho 10
f"{msg:^.20}"                 // centrar, truncar a 20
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

## Qué *no* es una función integrada {#what-is-not-a-built-in}

Algunas construcciones parecen funciones integradas, pero pertenecen a la
biblioteca estándar o a la gramática:

- `select { … }` — una expresión, no una llamada. Véase
  [concurrencia asíncrona](/es/docs/language/async-concurrency).
- `nursery { … }` — una expresión con opciones y manejadores.
- `format` — no existe tal función; use `f"..."`.
- `matches!` — Verum usa el operador `is`: `value is Some(x)`.
- `vec!` / `list!` / `hashmap!` — use sintaxis literal
  (`[1, 2]`, `{k: v, ...}`) o constructores (`Set.from(...)`,
  `Map.from(...)`).

## Véase también {#see-also}

- **[Metafunciones](/es/docs/reference/meta-functions)** — las contrapartes en
  tiempo de compilación con prefijo `@` (`@const`, `@cfg`, `@stringify`).
- **[concurrencia asíncrona](/es/docs/language/async-concurrency)** — `select`,
  `nursery`, `spawn`.
- **[Literales etiquetados](/es/docs/language/tagged-literals)** — `f"..."`.
