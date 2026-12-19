---
title: Generadores (síncronos y asíncronos)
description: 'fn* y async fn* — secuencias perezosas con yield, combinadores, propagación de errores y contrapresión.'
locale: "es"
canonicalId: "cookbook/generators"
canonicalSha256: "459156cf8046bff5"
slug: "/es/docs/cookbook/generators"
---

# Generadores {#generators}

Un generador es una función que produce una secuencia **de forma perezosa**,
suspendiéndose entre valores en lugar de calcularlos todos de antemano.
Verum tiene dos variantes:

- `fn*` — generador síncrono, devuelve `Iterator<T>`.
- `async fn*` — generador asíncrono, devuelve `Stream<T>` (se consume con
  `for await`).

El intérprete de bytecode puede rechazar la primera reanudación de un generador `fn*` cuando
tiene un parámetro por valor, antes de su primer `yield`. La biblioteca estándar también
proporciona iteradores y flujos basados en funciones de retorno que pueden ceder el control (`yield`), informar trabajo
pendiente y liberar su estado al completarse. [Constructores de generadores de la biblioteca
estándar](/es/docs/stdlib/async#generators).

Para la contraparte coinductiva (orientada a la observación), consulta
[language/copatterns](/es/docs/language/copatterns). Los generadores son
imperativos — los conduces con `yield`; las funciones `cofix` son
observacionales — los consumidores las conducen pidiendo `.head` / `.tail`.

## Generador síncrono — `fn*` {#sync-generator-fn}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T` declara un generador. `yield value` produce el
siguiente elemento y suspende; la ejecución se reanuda en la siguiente llamada a
`.next()` del iterador.

### Con estado {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Internamente, el compilador compila el generador a una **máquina de
estados** — cada `yield` es un punto de suspensión. Las variables locales del
generador se convierten en campos del estado.

### Parametrizados {#parameterised}

```verum
fn* take_from(n: Int, iter: impl Iterator<Int>) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

Los generadores pueden recibir argumentos e interactuar con otros iteradores.

## Consumo de generadores síncronos {#consuming-sync-generators}

Condúcelo con `for`, o extrae valores con `next()` hasta que se agote:

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

Los generadores son iteradores, por lo que también se aplica la cadena de adaptadores —
aquí sobre una expresión generadora, materializada con `collect`:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Acota una secuencia no acotada en el origen — un `while` con una condición
de salida en el cuerpo del generador, o un rango acotado en un `gen{…}` —
en lugar de depender de un adaptador posterior para detenerla.

Se aplica todo el protocolo `Iterator` — `.map`, `.filter`,
`.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. Consulta
[`stdlib/base`](/es/docs/stdlib/base).

## Generador asíncrono — `async fn*` {#async-generator-async-fn}

Para secuencias que implican suspensión (red, archivos, flujos):

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` toma la ruta como `&Text`, no `&Path`.
    let file = AsyncFile.open(&path.to_text()).await?;
    let mut reader = BufReader.new(file);

    loop {
        // `next_line_async` devuelve `IoResult<Maybe<Text>>` — EOF es
        // `Maybe.None`, no un conteo de cero bytes. No existe
        // `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end().to_text()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Consumo con `for await` {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem, IO] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(f"{e:?}"); break; }
        }
    }
}
```

`for await` es el análogo asíncrono de `for`. Cada iteración espera con `await`
al siguiente elemento, de modo que consumidor y productor se turnan cooperativamente.

### Los flujos admiten combinadores {#streams-are-combinator-friendly}

Un `async fn*` devuelve `Stream<T>`; el protocolo `Stream` dispone de:

| adaptador | adaptador | adaptador |
|---|---|---|
| `.map(\|x\| f(x))` | `.filter(\|x\| pred(x))` | `.take(n)` |
| `.skip(n)` | `.chunks(size)` | `.window(size)` |
| `.throttle(duration)` | `.timeout(duration)` | `.flatten()` |
| `.flat_map(\|x\| stream_expr)` | `.buffer(max_in_flight)` | `.buffer_unordered(max_in_flight)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|acc, x\| update)` |
| `.fold_async(init, \|acc, x\| future)` |  |  |

Ejemplo: peticiones HTTP concurrentes con paralelismo acotado:

```verum
async fn fetch_all(urls: &List<Url>) -> List<Bytes>
    using [Http]
{
    stream.iter(urls.iter())
        .map(|u| Http.get(u.clone()))
        .buffer_unordered(16)                   // 16 concurrentes, orden indefinido
        .filter_map(|r| async { r.ok() })
        .map(|resp| resp.body().await.unwrap())
        .collect<List<_>>()
        .await
}
```

## Cierre de un generador {#closing-a-generator}

Los generadores que mantienen descriptores de archivo / sockets / receptores de canal
los liberan en su implementación de `Drop`. Un `close()` explícito rara vez es
necesario, pero está disponible:

```verum
let mut gen = fibonacci();
print(f"{gen.next().unwrap()}");       // 0
print(f"{gen.next().unwrap()}");       // 1
gen.close();                             // libera los recursos capturados
```

Descartar (`drop`) `gen` sin `close()` tiene el mismo efecto, a menos que
desees una limpieza determinista en un punto concreto.

## Propagación de errores desde generadores {#error-propagation-from-generators}

Un `async fn*` que emite `Result<T, E>` es habitual. Un auxiliar:

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = AsyncFile.open(&path.to_text()).await?;
    let mut reader = BufReader.new(file);
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end().to_text(),
        }
    }
}
```

Con `throws(E)` en un `async fn*`, el generador emite valores `T`;
en caso de error, la propagación corta en cortocircuito el bucle `for await`:

```verum
for await line in try_lines(path) {
    process(line);
}
// Si el generador lanzó un error, `for await` devuelve el error.
```

Equivalente a un generador que emite `Result<T, E>`, pero más
ergonómico.

## Contrapresión {#backpressure}

Los generadores asíncronos se suspenden en los puntos `.await`. Un consumidor que extrae
lentamente frena a un productor que produce rápido — **contrapresión
incorporada**. No hace falta ningún canal.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // source espera por nosotros
    }
}
```

## Expresión generadora — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Para secuencias perezosas de un solo uso, utiliza la forma de expresión generadora —
sin necesidad de definir una función:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Consulta [language/comprehensions](/es/docs/language/comprehensions) — `gen`
es una de las cinco formas de comprensión.

## Errores comunes {#gotchas}

### `yield` fuera de un cuerpo `fn*` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // ERROR DE COMPILACIÓN: yield solo es válido en fn* / async fn*
}
```

### `return value;` en un generador {#return-value-in-a-generator}

Los generadores no pueden devolver (`return`) un valor — solo un `return` vacío para terminar la
secuencia. Si necesitas un valor final, emítelo con `yield` y luego retorna.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for &x in xs {
        if x == 0 { yield 0; return; }
        yield x;
    }
}
```

### Generadores infinitos en un `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` se ejecuta indefinidamente. Añade un `.take(n)`
antes de `.collect()` si deseas un prefijo finito.

### Cancelación solo en puntos `.await` {#cancellation-only-at-await-points}

Los generadores asíncronos respetan la cancelación únicamente entre `.await`. Un bloque
síncrono largo dentro de un `async fn*` retrasa la cancelación.
Inserta `yield_now().await` para añadir puntos de comprobación de cancelación.

## Tiempo de compilación vs. tiempo de ejecución — los generadores son VBC {#compile-time-vs-runtime-generators-are-vbc}

Los generadores se compilan a una máquina de estados en VBC (Verum Bytecode). Las
variables locales capturadas por el generador pasan a ser campos; `yield` se convierte en un retorno más reanudación.
El código resultante es rápido — la sobrecarga es aproximadamente la misma que la de un
registro iterador escrito a mano.

## Véase también {#see-also}

- **[language/async-concurrency](/es/docs/language/async-concurrency#generators-fn-and-async-fn)** —
  la gramática.
- **[language/comprehensions](/es/docs/language/comprehensions)** —
  expresiones `gen{ ... }`.
- **[language/copatterns](/es/docs/language/copatterns)** — `cofix` como
  el dual observacional.
- **[`stdlib/base`](/es/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/es/docs/stdlib/async)** — `Stream`.
