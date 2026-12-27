---
sidebar_position: 24
title: Iteratoren
description: "Das Protokoll Iterator, verzögerte Adapter, Terminatoren und die Referenzregeln, die bestimmen, wie viele Sterne ein Closure-Parameter benötigt."
locale: "de"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/de/docs/language/iterators"
---

# Iteratoren {#iterators}

Ein Iterator ist jeder Typ, der `next` bereitstellt:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Alles Weitere auf dieser Seite — Adapter, Terminatoren, `for`-Schleifen, Comprehensions — baut auf dieser einen Methode auf. Ein Typ, der sie implementiert, erhält die gesamte Oberfläche über die Standardmethoden des Protokolls kostenlos.

## Schnellstart {#quick-start}

Steuern Sie einen zustandsbehafteten, `Maybe`-liefernden Stepper mit `while let`
zusammen mit einer ausleihenden `for`-Schleife über `&List<Int>`:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## Einen Iterator erhalten {#getting-one}

`iter()` auf einer Sammlung erzeugt einen Iterator, der **ausleiht**:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // yields &Int — xs is untouched
```

Das ist wichtiger, als es zunächst scheint, und der Abschnitt zu [Referenzen](#references-and-how-many-stars) weiter unten sollte zuerst gelesen werden, wenn ein Closure jemals die Typprüfung nicht besteht.

## Verzögerte Adapter vs. sofortige Methoden {#lazy-adapters-vs-eager-methods}

Verum bietet beides, und der Unterschied zeigt sich im Typ:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nothing computed yet
let b = xs.map(|x| x + 1);          // List<Int>   — computed, allocated
```

`xs.iter().map(f)` baut einen kleinen Record, der den Quelliterator und das Closure speichert. Noch wurde kein Element angefasst. `xs.map(f)` durchläuft die Liste sofort und gibt eine neue zurück.

Greifen Sie zur verzögerten Form, wenn Sie verketten — sie verschmilzt die gesamte Kette zu einem einzigen Durchlauf ohne Zwischenallokationen:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // one pass, no intermediate List
```

Greifen Sie zur sofortigen Form, wenn Sie den Container selbst benötigen und keine Kette zu verschmelzen ist. `xs.map(f)` drückt das klar aus und spart sich den Adapter.

Eine Kette tut nichts, bis ein **Terminator** einen Wert anfordert. `count`, `sum`, `fold`, `collect`, `any`, `for` — sie treiben die Ausführung an. Ohne Terminator liegt die Kette einfach als Wert in einer Variablen.

## Referenzen und wie viele Sterne nötig sind {#references-and-how-many-stars}

`iter()` liefert `&T`, daher ist `Self.Item` für eine `List<Int>` vom Typ `&Int`. Daraus folgen zwei Regeln, die gemeinsam jedes `*` erklären, das Sie schreiben:

**Arithmetik schaut durch eine Referenz hindurch.** Ein Closure, das `Self.Item` entgegennimmt, erhält `&Int`, und Arithmetik liest den Wert:

```verum
xs.iter().map(|x| x + 1)      // x is &Int; x + 1 is 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Prädikate erhalten eine Referenz auf das Element**, also eine Ebene tiefer. `filter`, `any`, `all`, `find` und `position` sind als `fn(&Self.Item) -> Bool` deklariert. Beim direkten Aufruf auf `xs.iter()` ist `Self.Item` ein `&Int`, sodass ihr Parameter `&&Int` ist und ein Vergleich beide Sterne benötigt (nach `.map(|x| x + 1)` hingegen ist `Self.Item` ein besessenes `Int`, sodass `.filter(|x| *x > 12)` nur einen Stern braucht):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | nicht `*n`, nicht `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

Die Merkregel: **Transformations-Closures erhalten das Element, Prädikats-Closures erhalten eine Referenz darauf.** Wenn ein Vergleich reklamiert, fügen Sie einen Stern hinzu; reklamiert er weiterhin, befinden Sie sich auf der Transformationsseite und sollten einen entfernen.

Ein explizites `*` ist überall zulässig, wo der Wert gewünscht ist, und verbessert die Lesbarkeit in dichten Ausdrücken:

```verum
xs.iter().map(|x| *x * *x)    // same as |x| x * x, easier to read
```

**Auch die Ausgabe schaut durch eine Referenz hindurch.** Ein aus einem `match` gebundenes Element hat den Typ `&Int`, und sowohl der f-String als auch ein explizites `*` lesen den Wert statt der Adresse dahinter:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Dasselbe gilt für Record-Elemente: `p.x` auf einem gebundenen `&Point` liest das Feld ohne Stern.

## Adapter {#adapters}

Jeder Adapter liefert einen neuen verzögerten Iterator. Alle lassen sich beliebig miteinander und mit jedem Terminator kombinieren.

| Adapter | Liefert |
|---|---|
| `map(f)` | `f` angewendet auf jedes Element |
| `filter(p)` | Elemente, für die `p` gilt — `p` erhält `&Item` |
| `filter_map(f)` | Elemente, für die `f` `Maybe.Some` zurückgab |
| `flat_map(f)` / `flatten()` | jedes Element auf einen Iterator abgebildet und abgeflacht |
| `take(n)` | die ersten `n` Elemente |
| `skip(n)` | alles nach den ersten `n` Elementen |
| `take_while(p)` | Elemente bis zum ersten Fehlschlag von `p` |
| `skip_while(p)` | Elemente ab dem ersten Fehlschlag von `p` |
| `step_by(n)` | jedes `n`-te Element |
| `enumerate()` | `(index, item)`-Paare |
| `zip(other)` | Paare bis zum Ende der kürzeren Seite |
| `chain(other)` | diesen Iterator, danach den anderen |
| `rev()` | rückwärts — erfordert `DoubleEndedIterator` |
| `peekable()` | fügt `peek()` / `peek_mut()` zum Vorablesen ohne Konsum hinzu |
| `inspect(f)` | Elemente unverändert, ruft `f` für jedes auf |
| `dedup()` | Elemente mit zusammengefassten aufeinanderfolgenden Duplikaten |
| `copied()` / `cloned()` | besessene Werte aus einem Iterator über `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // min of the two lengths
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminatoren {#terminators}

Jeder Terminator verbraucht den Iterator und liefert einen Wert.

| Terminator | Rückgabe |
|---|---|
| `count()` | Anzahl der Elemente (`Int`) |
| `sum()` / `product()` | Gesamtsumme / Produkt (`Self.Item`, ohne Typargument; außerdem `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | `f` von links über alle Elemente gefaltet |
| `reduce(f)` | wie `fold`, mit dem ersten Element als Startwert — `Maybe<Self.Item>` |
| `collect()` | ein Container, der `FromIterator<Self.Item>` implementiert |
| `any(p)` / `all(p)` | `Bool`, mit Kurzschlussauswertung |
| `find(p)` / `position(p)` | der erste Treffer / sein Index — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | zwei Container — zuerst Elemente mit erfülltem `p`, dann der Rest |
| `for_each(f)` | nichts; ruft `f` für jedes Element auf |

`collect` muss wissen, welchen Container es bauen soll. Annotieren Sie die Bindung (`let doubled: List<Int> = ...collect();`) — oder geben Sie den Containertyp in einem Ausdruckskontext wie `print(...)` direkt am Aufruf an:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` folgt derselben Regel — seine beiden Ergebniscontainer werden durch die Typannotation der Bindung benannt:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## `for`-Schleifen {#for-loops}

Eine `for`-Schleife bindet jedes Element mit seinem deklarierten `Item`-Typ. Für eine Sammlung benennt `IntoIterator.IntoIter` den Iterator, der diese Elemente erzeugt. In generischem Code muss der Aufrufer die Bounds der gewählten Implementierung erfüllen. Beispielsweise erfordert das Iterieren über `BTreeMapIter<K, V>` die Einschränkung `K: Ord` und liefert `(&K, &V)`.

Eine Schleife über einen geteilten Slice `&[T]` liefert `&T`-Referenzen in den ursprünglichen Speicher. Eine Schleife über `&mut [T]` gewährt über `&mut T` Schreibzugriff auf jeden Platz. Ein vorzeitiges Verlassen der Schleife erhält jedes Element in seinem Besitzer. Enthält ein Platz selbst eine Referenz, leiht eine geteilte Schleife diesen Platz als `&&T` aus.

Bei einer Liste von Ganzzahlen unterstützt der Iterator Arithmetik auf den Elementen.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Eigene Iteratoren schreiben {#writing-your-own}

Implementieren Sie `next`, und der Rest der Oberfläche folgt automatisch:

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

Ein Typ, der auch rückwärts durchlaufen werden kann, implementiert `DoubleEndedIterator`, das `Iterator` erweitert (`extends Iterator`) und `next_back` hinzufügt. Genau das verlangt `rev()`.

## Aktuelle Einschränkung {#current-limitation}

Ein **nach** einem Adapter angewendetes `rev()` übernimmt die Transformation des Adapters derzeit nicht:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map is lost
```

`rev()` auf einem nicht adaptierten Iterator (oder **vor** `map` angewendet) funktioniert wie erwartet:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

Dieselbe Form betrifft jeden benutzerdefinierten `DoubleEndedIterator`, dessen `next_back` eine Methode direkt an `self.iter.next_back()` anhängt. Das Binden des Zwischenergebnisses an eine typannotierte lokale Variable ist ein zuverlässiger Workaround:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## Siehe auch {#see-also}

- **[Comprehensions](/de/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}` und `gen{...}`.
- **[Generatorfunktionen](/de/docs/language/functions#generator-functions)** — `fn*` und `async fn*` mit `yield`.
- **[`core.collections`](/de/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set` und Iterator-Methoden der Sammlungen.
