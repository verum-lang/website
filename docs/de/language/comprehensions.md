---
sidebar_position: 26
title: Comprehensions
description: "Listen-, Stream-, Map-, Set- und Generator-Comprehensions mit einheitlicher Klauselsyntax."
locale: "de"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/de/docs/language/comprehensions"
---

# Comprehensions {#comprehensions}

Verum kennt fünf Formen der Comprehension, die sich alle dieselbe Klauselgrammatik teilen. Einzig der **Container** — also das, was der Ausdruck erzeugt — unterscheidet sich.

| Form                              | Syntax                                 | Ergebnistyp         |
|-----------------------------------|----------------------------------------|---------------------|
| Listen-Comprehension              | `[expr for p in iter …]`               | `List<T>`           |
| Stream-Comprehension              | `stream[expr for p in iter …]`         | `Stream<T>`         |
| Map-Comprehension                 | `{key: val for p in iter …}`           | `Map<K, V>`         |
| Set-Comprehension                 | `set{expr for p in iter …}`            | `Set<T>`            |
| Generator-Ausdruck                | `gen{expr for p in iter …}`            | existenzieller `Iterator<T>` (`some I: Iterator<Item = T>`) |

Die Klauselgrammatik ist einheitlich:

```text
for pattern in iterable         // Elemente entnehmen
let pattern [: Type] = expr     // Zwischenwert binden
if condition                    // filtern
```

Nach dem ersten `for` lassen sich beliebig viele Klauseln in beliebiger Reihenfolge aneinanderketten.

Eine eager Liste, ein Array fester Größe, eine Map oder ein Set kann Referenzen speichern. Jede Referenz behält die Lebensdauer des Speichers, auf den sie verweist, auch wenn eine `let`-Klausel ihr einen neuen Namen gibt. Eine Funktion kann Referenzen in ein Eingabe-Slice zurückgeben, solange der Aufrufer dieses Slice am Leben hält. Eine Referenz auf eine lokale Variable oder auf einen Wert je Schleifendurchlauf läuft ab, sobald ihr Eigentümer den Gültigkeitsbereich verlässt.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## Listen — `[expr for ... ]` {#lists-expr-for}

Eine Listen-Comprehension wird sofort (eager) ausgewertet. Ihr Standardergebnis ist eine `List<T>`. Wenn der erwartete Typ ein Array fester Größe ist, kann eine einzige ungefilterte halboffene Range dessen exakte Länge festlegen. Zum Beispiel speichert `let sequence: [Int; 3] = [i for i in 1..4];` die Werte 1, 2 und 3. Eine Range `0..N` passt ebenfalls zu `[T; N]`, wenn `N` derselbe Konstantenparameter ist. Eine Laufzeitgrenze oder ein Filter kann die Array-Länge nicht festlegen.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

Der Compiler unifiziert den Ausdruckstyp, um den Elementtyp zu bestimmen; annotieren Sie die Zielbindung zur Desambiguierung, falls die Typinferenz fehlschlägt.

## Streams — `stream[expr for ...]` {#streams-stream-expr-for}

Verzögerte (lazy), pull-basierte Comprehension-Syntax (akzeptiert auch ein explizites `yield`, etwa `stream[yield n for n in source]`). Der Ausdruck wird zum Typ `Stream<T>` typgeprüft.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="Aktuelle Einschränkungen bei stream[...]-Comprehensions"}
Im aktuellen Typprüfer erzeugt eine `stream[...]`-Comprehension den generischen Typ `Stream<T>`, der noch keine `StreamExt`-Kombinatoren (`take`, `collect`, `next`, …) und keine `Iterator`-Implementierung direkt bereitstellt:

- Der Aufruf von `.collect()`, `.take()` oder `.next()` auf einem `stream[...]`-Wert wird mit `error<E400>: no method named ... found for type 'Stream<Int>'` abgelehnt.
- Das Iterieren über einen `stream[...]`-Wert mit `for` wird mit `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator` abgelehnt.

Für funktionsfähige asynchrone Streams mit Kombinatoren (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …) konstruieren Sie einen konkreten Stream über die Konstruktoren aus `core.async.stream` (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) und die Protokolle `Stream` / `StreamExt`.
:::

Stream-Comprehensions akzeptieren beliebige iterierbare Quellen oder `Stream<T>`, etwa Zeilen aus Text:

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Siehe [`stdlib/async`](/de/docs/stdlib/async) für `Stream`- und `StreamExt`-Kombinatoren (`take`, `filter`, `map`, `chunks`, `throttle`, …).

## Maps — `{key: val for ... }` {#maps-key-val-for}

Erzeugt eine `Map<K, V>`. Wird von einem Map-Literal durch das Schlüsselwort `for` nach dem Wertausdruck unterschieden.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Schlüssel/Werte vertauschen:
let inverse = {v: k for (k, v) in original};
```

Der Schlüsselausdruck wird zuerst ausgewertet, danach der Wert; doppelte Schlüssel folgen dem dokumentierten Verhalten der Map (siehe [`stdlib/collections`](/de/docs/stdlib/collections)).

## Sets — `set{expr for ... }` {#sets-set-expr-for}

Das Präfix `set` unterscheidet den Ausdruck von einem Block und einem Map-Literal. Erzeugt ein `Set<T>`.

```verum
// `split_once` liefert `Maybe<(Text, Text)>` — die Hälften auf beiden Seiten
// des Trennzeichens. Es gibt kein `Text.after_at`.
//
// Eine Klausel ist `if <expression>`, `let <pattern> = <expression>` oder ein weiteres
// `for` (Grammatik: `comprehension_clause`). Es gibt kein `if let`: der Guard
// und die Bindung sind zwei Klauseln in genau dieser Reihenfolge.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="Eine let-Klausel muss unwiderlegbar sein — sie filtert nicht"}

Eine `let`-Klausel einer Comprehension bindet genau einmal pro Zeile und muss immer passen.
Ein widerlegbares qualifiziertes Variantenmuster wie `let Maybe.Some((_, domain)) = email.split_once(&"@")` wird zur Kompilierzeit mit `error<E429>: a qualified variant pattern cannot bind in a comprehension's 'let' clause — the clause binds once per row and must always match` abgelehnt.

Filtern Sie zuerst mit einer `if`-Klausel und binden Sie danach mit `let`:

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // `if` filtert zuerst, danach bindet `let` den gefundenen Wert.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## Generatoren — `gen{expr for ... }` {#generators-gen-expr-for}

Die verzögertste aller Container-Formen — keine Materialisierung, kein Stream-Unterbau, nur das Iterator-Protokoll. Ein `gen{…}`-Ausdruck wird zu einem `Generator<T>` ausgewertet; eine Funktion kann ihn unter diesem konkreten Namen zurückgeben oder ihn hinter der kanonischen existenziellen Rückgabetyp-Syntax `some I: Iterator<Item = T>` verbergen (die Grammatik akzeptiert für statische Protokolltypen auch `implement Protocol` und `impl Protocol`, während `some` die idiomatische existenzielle Form ist; siehe [Generics → Existenzielle Typen](/de/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Konsumieren Sie einen Generator über das Iterator-Protokoll (oder verbergen Sie ihn hinter `some I: Iterator<Item = T>`):

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="Aktuelle Einschränkung bei gen{...}-Ausdrücken"}
Obwohl `core.async.generator.Generator<T>` das Protokoll `Iterator` implementiert, verknüpft der für einen `gen{...}`-Ausdruck inferierte generische Typ `Generator<T>` im Typprüfer noch keinen `Iterator`-Methoden-Dispatch: Der Aufruf von `.collect()` oder `.next()` erzeugt `error<E400>`, und eine Iteration mit `for` erzeugt `error<E405>`. Verwenden Sie für lauffähige verzögerte Iteratoren die Konstruktoren aus `core.async.generator` (`Generator.from_fn`, `generator_from_fn`, `generator_unfold`, `generator_range`, `generator_repeat`, `generator_successors`) oder definieren Sie eine Generatorfunktion (`fn*`).
:::

Ein Parser-Hinweis: Direkt in einer iterierbaren Position (`for v in gen{…}`) wird `{` als Schleifenrumpf gelesen — binden Sie den Generator zuerst an ein `let` oder klammern Sie `(gen{…})` ein. Das ist dieselbe Desambiguierungsregel wie bei Record-Literalen in `if`-Bedingungen.

Ein Generator-Ausdruck ist der einfachste Weg, einen Iterator zurückzugeben, ohne einen benannten Iterator-Typ zu definieren. Für zustandsbehaftete Iteratoren — solche mit `yield`-Punkten — definieren Sie stattdessen eine Generatorfunktion (`fn*`). Siehe **[Generatoren in Funktionen](/de/docs/language/functions#generator-functions)**.

## Klauseln im Detail {#clauses-in-detail}

### `for`-Klausel {#for-clause}

Eine Listen-Comprehension verwendet denselben Iterator und Elementtyp wie eine `for`-Schleife. Das Iterieren über eine ausgeliehene (borrowed) Liste leiht jedes Element aus, sodass ein Ausdruck dessen Felder inspizieren kann, während der Aufrufer die Liste behält.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Mehrere `for`-Klauseln schachteln sich (die am weitesten links stehende ist die äußerste):

```verum
[(a, b)
    for a in xs
    for b in ys]       // kartesisches Produkt von xs × ys
```

### `let`-Klausel {#let-clause}

Bindet einen Zwischenwert — vermeidet die Neuberechnung eines Werts im Rumpf und in nachfolgenden Klauseln:

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### `if`-Klausel {#if-clause}

Filtert. Läuft, nachdem alle vorangehenden `for`-/`let`-Klauseln im Gültigkeitsbereich liegen:

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // Kreisscheibe mit Radius r
```

## Stream-Literale {#stream-literals}

Über Comprehensions hinaus besitzen Streams eine **Literal**-Syntax für gängige Formen:

```verum
let fives  = stream[5, 5, 5, ...];       // unendlicher Zyklus von 5
let nats   = stream[0, 1, 2, ...];       // erkanntes Muster: 0, 1, 2, 3, ...
let counts = stream[0..];                // unendlicher aufsteigender Bereich
let lazy_r = stream[0..100];             // verzögert [0, 100)
let inc    = stream[0..=100];            // verzögert [0, 100]
```

Stream-Literale werden vom Parser (`stream_literal_expr`) akzeptiert und besitzen ein VBC-Lowering, doch die eigenständige Typinferenz für Stream-Literale erfordert derzeit zusätzlichen Typkontext. Verwenden Sie für lauffähige Streams die Konstruktoren aus `core.async.stream` (`iter`, `stream_once`, `stream_empty`, `stream_repeat`, `stream_repeat_n`, `stream_from_fn`, `stream_unfold`, `interval`; siehe [`stdlib/async`](/de/docs/stdlib/async)).

## Stream-Muster {#stream-patterns}

Das Gegenstück zu Stream-Literalen und Comprehensions ist **Pattern Matching** auf Stream-Präfixen:

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` ist ein Bezeichner, der den verbleibenden (weiterhin verzögerten) Stream erfasst. `stream[...all]` bindet den gesamten Stream, ohne ihn zu konsumieren.

Stream-Muster konsumieren Elemente **verzögert (lazy)**: `stream[a, b, ...rest]` zieht genau zwei Werte und lässt `rest` für weitere Iteration verfügbar.

## Entzuckerung (für Neugierige) {#desugaring-for-the-curious}

Eine Comprehension entspricht verschachtelten Aufrufen auf dem zugrunde liegenden Iterator-Protokoll. Zum Beispiel:

```verum
[f(x) for x in xs if p(x)]
```

entzuckert zu:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

Der Compiler emittiert die verschachtelte Form für die Nicht-Listen-Container direkt: `Stream`, `Map`, `Set` und das existenzielle `some I: Iterator`. Es wird keine temporäre `List` allokiert.

## Wann welche Form wählen {#when-to-choose-which}

| Wenn Sie Folgendes brauchen                               | Verwenden Sie             |
|-----------------------------------------------------------|---------------------------|
| Eine Sammlung sofort im Speicher                          | **Listen-Comprehension**  |
| Unendliche oder kostspielige Eingaben                     | **Stream-Comprehension**  |
| Eine Nachschlagestruktur mit berechneten Schlüsseln       | **Map-Comprehension**     |
| Deduplizierung                                            | **Set-Comprehension**     |
| Einen Iterator zur Übergabe an einen anderen Kombinator   | **Generator-Ausdruck**    |

## Grammatik {#grammar}

Aus der [Grammatikreferenz](/de/docs/reference/grammar-ebnf):

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## Siehe auch {#see-also}

- **[Muster](/de/docs/language/patterns)** — Destrukturierung in `for`-/`let`-Klauseln.
- **[Funktionen → Generatoren](/de/docs/language/functions#generator-functions)** — die `fn*`-Form.
- **[`stdlib/async`](/de/docs/stdlib/async)** — `Stream`-API.
- **[`stdlib/collections`](/de/docs/stdlib/collections)** — `List`, `Map`, `Set`.
