---
title: Generadores (síncronos y asíncronos)
description: 'fn* y async fn* — secuencias perezosas con yield, combinadores, propagación de errores y contrapresión.'
locale: "es"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/es/docs/cookbook/generators"
---

# Generadores {#generators}

Un generador es una función que produce una secuencia **de forma perezosa**,
suspendiéndose entre valores en lugar de calcularlos todos de antemano.
Verum tiene dos variantes:

- `fn*` — generador síncrono, produce un iterador (`Iterator<Item = T>`).
- `async fn*` — generador asíncrono, produce un iterador asíncrono (`AsyncIterator<Item = T>`, se consume con `for await`). La contraparte de menor nivel basada en sondeo en la biblioteca estándar es `Stream<Item = T>` (`core.async.stream`), cuyo protocolo `StreamExt` proporciona los combinadores de flujo.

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
        let next = a + b;
        a = b;
        b = next;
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
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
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
    // `BufReader<R: Read>` envuelve el `File` subyacente mediante `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` devuelve `IoResult<Maybe<Text>>` — EOF es
        // `Maybe.None`, no un conteo de cero bytes. No existe
        // `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Consumo con `for await` {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await` es el análogo asíncrono de `for`. Cada iteración espera con `await`
al siguiente elemento, de modo que consumidor y productor se turnan cooperativamente.

### Los flujos admiten combinadores {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` amplía `Stream` con combinadores y sumideros:

| adaptador | adaptador | adaptador |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Ejemplo: obtención de una lista de URLs mediante una canalización `Stream` con `Http1Client`:

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

Utiliza `.for_each_concurrent(Maybe.Some(16), |url| ...)` cuando necesites
paralelismo acotado entre futuros en vuelo en lugar del `.then(...)` secuencial.

## Cierre de un generador {#closing-a-generator}

Los generadores del lenguaje (`fn*`) liberan los recursos capturados al salir de
ámbito y no definen un método `.close()`. Los tipos generadores de la biblioteca
estándar en `core.async.generator` (`Generator`, `AsyncGenerator`, `FnGenerator`,
`UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`, `SuccessorGenerator`)
ofrecen métodos explícitos `close()` y `has_next()` para una limpieza anticipada
determinista:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // libera el estado y lo marca agotado
assert(!g.has_next());
```

Después de `close()`, las llamadas posteriores a `.next()` devuelven `Maybe.None`.

## Propagación de errores desde generadores {#error-propagation-from-generators}

Un `async fn*` que emite `Result<T, E>` es habitual. Un auxiliar:

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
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
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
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
