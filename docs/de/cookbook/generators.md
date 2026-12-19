---
title: Generatoren (synchron und asynchron)
description: 'fn* und async fn* — verzögerte Sequenzen mit yield, Kombinatoren, Fehlerpropagation und Gegendruck (Backpressure).'
locale: "de"
canonicalId: "cookbook/generators"
canonicalSha256: "459156cf8046bff5"
slug: "/de/docs/cookbook/generators"
---

# Generatoren {#generators}

Ein Generator ist eine Funktion, die eine Sequenz **verzögert (lazy)** erzeugt
und zwischen den einzelnen Werten pausiert, statt alle vorab zu berechnen.
Verum bietet zwei Varianten:

- `fn*` — synchroner Generator, gibt `Iterator<T>` zurück.
- `async fn*` — asynchroner Generator, gibt `Stream<T>` zurück (Verbrauch mit
  `for await`).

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
        (a, b) = (b, a + b);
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
fn* take_from(n: Int, iter: impl Iterator<Int>) -> Int {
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
    let file = AsyncFile.open(&path.to_text()).await?;
    let mut reader = BufReader.new(file);

    loop {
        // `next_line_async` liefert `IoResult<Maybe<Text>>` — EOF ist
        // `Maybe.None`, kein Null-Byte-Zähler. Es gibt kein `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end().to_text()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Mit `for await` konsumieren {#consume-with-for-await}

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

`for await` ist das asynchrone Gegenstück zu `for`. Jede Iteration wartet per
`await` auf das nächste Element, sodass Konsument und Produzent kooperativ
abwechseln.

### Streams sind kombinatorfreundlich {#streams-are-combinator-friendly}

Ein `async fn*` gibt `Stream<T>` zurück; das `Stream`-Protokoll bietet:

| Adapter | Adapter | Adapter |
|---|---|---|
| `.map(\|x\| f(x))` | `.filter(\|x\| pred(x))` | `.take(n)` |
| `.skip(n)` | `.chunks(size)` | `.window(size)` |
| `.throttle(duration)` | `.timeout(duration)` | `.flatten()` |
| `.flat_map(\|x\| stream_expr)` | `.buffer(max_in_flight)` | `.buffer_unordered(max_in_flight)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|acc, x\| update)` |
| `.fold_async(init, \|acc, x\| future)` |  |  |

Beispiel: nebenläufige HTTP-Abrufe mit begrenzter Parallelität:

```verum
async fn fetch_all(urls: &List<Url>) -> List<Bytes>
    using [Http]
{
    stream.iter(urls.iter())
        .map(|u| Http.get(u.clone()))
        .buffer_unordered(16)                   // 16 nebenläufig, Reihenfolge undefiniert
        .filter_map(|r| async { r.ok() })
        .map(|resp| resp.body().await.unwrap())
        .collect<List<_>>()
        .await
}
```

## Einen Generator schließen {#closing-a-generator}

Generatoren, die Datei-Handles, Sockets oder Channel-Empfänger halten, geben
diese in ihrer `Drop`-Implementierung frei. Ein explizites `close()` ist
selten erforderlich, steht aber zur Verfügung:

```verum
let mut gen = fibonacci();
print(f"{gen.next().unwrap()}");       // 0
print(f"{gen.next().unwrap()}");       // 1
gen.close();                             // erfasste Ressourcen freigeben
```

`gen` ohne `close()` zu verwerfen hat denselben Effekt, es sei denn, Sie
benötigen deterministische Bereinigung an einem bestimmten Punkt.

## Fehlerpropagation aus Generatoren {#error-propagation-from-generators}

Ein `async fn*`, der `Result<T, E>` liefert, ist weit verbreitet. Ein Helfer:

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
    for &x in xs {
        if x == 0 { yield 0; return; }
        yield x;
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
