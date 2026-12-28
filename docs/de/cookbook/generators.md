---
title: Generatoren (synchron und asynchron)
description: 'fn* und async fn* — verzögerte Sequenzen mit yield, Kombinatoren, Fehlerpropagation und Gegendruck (Backpressure).'
locale: "de"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/de/docs/cookbook/generators"
---

# Generatoren {#generators}

Ein Generator ist eine Funktion, die eine Sequenz **verzögert (lazy)** erzeugt
und zwischen den einzelnen Werten pausiert, statt alle vorab zu berechnen.
Verum bietet zwei Varianten:

- `fn*` — synchroner Generator, erzeugt einen Iterator (`Iterator<Item = T>`).
- `async fn*` — asynchroner Generator, erzeugt einen asynchronen Iterator (`AsyncIterator<Item = T>`, Verbrauch mit `for await`). Das tieferliegende poll-basierte Gegenstück in der Standardbibliothek ist `Stream<Item = T>` (`core.async.stream`), dessen Protokoll `StreamExt` Stream-Kombinatoren bereitstellt.

Der Bytecode-Interpreter kann die erste Wiederaufnahme eines `fn*`-Generators
ablehnen, wenn dieser einen Wertparameter hat, noch vor seinem ersten `yield`.
Die Standardbibliothek stellt außerdem callbackbasierte Iteratoren und Streams
bereit, die Werte liefern, ausstehende Arbeit melden und ihren Zustand bei
Abschluss freigeben können. [Generatorkonstruktoren der
Standardbibliothek](/de/docs/stdlib/async#generators).

Für das koinduktive (beobachtungsorientierte) Gegenstück siehe
[language/copatterns](/de/docs/language/copatterns). Generatoren sind
imperativ — Sie treiben sie mit `yield` voran; `cofix`-Funktionen sind
beobachtungsbasiert — Konsumenten treiben sie durch Abfragen von `.head` /
`.tail` an.

## Synchroner Generator — `fn*` {#sync-generator-fn}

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

`fn* name() -> T` deklariert einen Generator. `yield value` liefert das nächste
Element und unterbricht die Ausführung; beim nächsten Aufruf von `.next()` des
Iterators wird sie fortgesetzt.

### Mit Zustand {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Intern übersetzt der Compiler den Generator in einen **Zustandsautomaten** —
jedes `yield` ist ein Unterbrechungspunkt. Die lokalen Variablen des Generators
werden zu Feldern des Zustands.

### Parametrisiert {#parameterised}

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

Generatoren können Argumente entgegennehmen und mit anderen Iteratoren
zusammenarbeiten.

## Synchrone Generatoren konsumieren {#consuming-sync-generators}

Treiben Sie einen Generator mit `for` an oder ziehen Sie Werte mit `next()`
heraus, bis er erschöpft ist:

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

Generatoren sind Iteratoren, daher gilt auch die Adapterkette — hier auf
einem Generatorausdruck, materialisiert mit `collect`:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Begrenzen Sie eine unendliche Sequenz bereits an der Quelle — durch ein
`while` mit Abbruchbedingung im Generatorrumpf oder einen begrenzten Bereich
in `gen{…}` —, statt sich darauf zu verlassen, dass ein nachgelagerter
Adapter sie anhält.

Das gesamte `Iterator`-Protokoll ist anwendbar — `.map`, `.filter`,
`.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. Siehe
[`stdlib/base`](/de/docs/stdlib/base).

## Asynchroner Generator — `async fn*` {#async-generator-async-fn}

Für Sequenzen mit Unterbrechungspunkten (Netzwerk, Dateien, Streams):

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` erwartet den Pfad als `&Text`, nicht als `&Path`.
    // `BufReader<R: Read>` umschließt die zugrunde liegende `File` über `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` liefert `IoResult<Maybe<Text>>` — EOF ist
        // `Maybe.None`, kein Null-Byte-Zähler. Es gibt kein `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Mit `for await` konsumieren {#consume-with-for-await}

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

`for await` ist das asynchrone Gegenstück zu `for`. Jede Iteration wartet per
`await` auf das nächste Element, sodass Konsument und Produzent kooperativ
abwechseln.

### Streams sind kombinatorfreundlich {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` erweitert `Stream` um Kombinatoren und Senken:

| Adapter | Adapter | Adapter |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Beispiel: Abrufen einer Liste von URLs über eine `Stream`-Pipeline mit `Http1Client`:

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

Verwenden Sie `.for_each_concurrent(Maybe.Some(16), |url| ...)`, wenn Sie
begrenzte Parallelität über laufende Futures hinweg statt sequenziellem `.then(...)`
benötigen.

## Einen Generator schließen {#closing-a-generator}

Sprachgeneratoren (`fn*`) geben erfasste Ressourcen beim Verwerfen frei und
definieren keine Methode `.close()`. Die Generatortypen der Standardbibliothek in
`core.async.generator` (`Generator`, `AsyncGenerator`, `FnGenerator`,
`UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`, `SuccessorGenerator`)
bieten explizite Methoden `close()` und `has_next()` für eine deterministische
vorzeitige Bereinigung:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // Zustand freigeben und als erschöpft markieren
assert(!g.has_next());
```

Nach `close()` liefern nachfolgende Aufrufe von `.next()` `Maybe.None`.

## Fehlerpropagation aus Generatoren {#error-propagation-from-generators}

Ein `async fn*`, der `Result<T, E>` liefert, ist weit verbreitet. Ein Helfer:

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

Mit `throws(E)` an einem `async fn*` liefert der Generator `T`-Werte; bei
einem Fehler bricht die Fehlerpropagation die `for await`-Schleife vorzeitig ab:

```verum
for await line in try_lines(path) {
    process(line);
}
// Wenn der Generator einen Fehler ausgelöst hat, gibt `for await` den Fehler zurück.
```

Entspricht einem Generator, der `Result<T, E>` liefert, ist aber
ergonomischer.

## Gegendruck (Backpressure) {#backpressure}

Asynchrone Generatoren pausieren an `.await`-Punkten. Ein Konsument, der
langsam zieht, drosselt einen Produzenten, der schnell erzeugt — **eingebauter
Gegendruck**. Es wird kein Channel benötigt.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // source wartet auf uns
    }
}
```

## Generatorausdruck — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Für einmalige verzögerte Sequenzen nutzen Sie die Ausdrucksform des
Generators — ohne eine eigene Funktion definieren zu müssen:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Siehe [language/comprehensions](/de/docs/language/comprehensions) — `gen`
ist eine von fünf Comprehension-Formen.

## Stolperfallen {#gotchas}

### `yield` außerhalb eines `fn*`-Rumpfes {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // KOMPILIERFEHLER: yield nur in fn* / async fn* gültig
}
```

### `return value;` in einem Generator {#return-value-in-a-generator}

Generatoren können keinen Wert per `return` zurückgeben — nur ein bloßes
`return` zum Beenden der Sequenz. Wenn Sie einen Abschlusswert benötigen,
liefern Sie ihn per `yield` und beenden Sie dann mit `return`.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### Unendliche Generatoren mit `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` läuft unendlich weiter. Fügen Sie vor
`.collect()` ein `.take(n)` ein, wenn Sie ein endliches Präfix benötigen.

### Abbruch nur an `.await`-Punkten {#cancellation-only-at-await-points}

Asynchrone Generatoren berücksichtigen Abbrüche (Cancellation) nur zwischen
`.await`-Aufrufen. Ein langer synchroner Block in einem `async fn*` verzögert
den Abbruch. Fügen Sie `yield_now().await` ein, um Prüfpunkte für den
Abbruch zu schaffen.

## Kompilierzeit vs. Laufzeit — Generatoren sind VBC {#compile-time-vs-runtime-generators-are-vbc}

Generatoren werden zu einem Zustandsautomaten in VBC (Verum Bytecode)
kompiliert. Die erfassten lokalen Variablen des Generators werden zu Feldern;
`yield` wird zu einem Return-plus-Resume. Der resultierende Code ist schnell —
der Overhead entspricht in etwa dem eines handgeschriebenen Iterator-Records.

## Siehe auch {#see-also}

- **[language/async-concurrency](/de/docs/language/async-concurrency#generators-fn-and-async-fn)** —
  die Grammatik.
- **[language/comprehensions](/de/docs/language/comprehensions)** —
  `gen{ ... }`-Ausdrücke.
- **[language/copatterns](/de/docs/language/copatterns)** — `cofix` als
  beobachtungsorientiertes Dual.
- **[`stdlib/base`](/de/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/de/docs/stdlib/async)** — `Stream`.
