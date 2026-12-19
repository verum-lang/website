---
title: Iteratoren
description: "Das Protokoll Iterator, verzögerte Adapter, Terminatoren und die Referenzregeln, die bestimmen, wie viele Sterne ein Closure-Parameter benötigt."
locale: "de"
canonicalId: "language/iterators"
canonicalSha256: "25e2ddc420b9b2d3"
slug: "/de/docs/language/iterators"
---

# Iteratoren {#iterators}

Ein Iterator ist ein beliebiger Typ, der auf `next` antwortet:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Alles Weitere auf dieser Seite – rund dreißig Adapter, zwanzig
Terminatoren, `for`-Schleifen, Comprehensions – baut auf dieser einen
Methode auf. Ein Typ, der sie implementiert, erhält die gesamte
Oberfläche kostenlos über die Standardmethoden des Protokolls.

## Einen Iterator erhalten {#getting-one}

`iter()` auf einer Sammlung erzeugt einen Iterator, der **ausleiht**:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // liefert &Int — xs bleibt unangetastet
```

Dies ist wichtiger, als es zunächst scheint, und der Abschnitt über
[Referenzen](#references-and-how-many-stars) unten ist die richtige
Anlaufstelle, falls ein Closure jemals die Typprüfung nicht besteht.

## Verzögerte Adapter vs. sofortige Methoden {#lazy-adapters-vs-eager-methods}

Verum bietet Ihnen beides, und der Unterschied ist am Typ sichtbar:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — noch nichts berechnet
let b = xs.map(|x| x + 1);          // List<Int>   — berechnet, allokiert
```

`xs.iter().map(f)` erzeugt einen kleinen Record, der den Quell-Iterator
und das Closure hält. Kein Element wurde angerührt. `xs.map(f)`
durchläuft die Liste sofort und gibt eine neue zurück.

Greifen Sie zur verzögerten (lazy) Form, wenn Sie verketten möchten –
sie verschmilzt die gesamte Kette zu einem einzigen Durchlauf und
allokiert dazwischen nichts:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // ein Durchlauf, keine Zwischen-List
```

Greifen Sie zur sofortigen (eager) Form, wenn Sie den Container selbst
wollen und keine Kette zu verschmelzen ist. `xs.map(f)` drückt dies
klar aus und überspringt den Adapter.

Eine Kette tut nichts, bis ein **Terminator** einen Wert anfordert.
`count`, `sum`, `fold`, `collect`, `any`, `for` – sie treiben sie an.
Ohne einen Terminator ist die Kette nur ein Wert in einer Variable.

## Referenzen und wie viele Sterne nötig sind {#references-and-how-many-stars}

`iter()` liefert `&T`, also ist `Self.Item` für eine `List<Int>` gleich
`&Int`. Daraus folgen zwei Regeln, die zusammen jedes `*` erklären, das
Sie schreiben werden:

**Arithmetik schaut durch eine Referenz hindurch.** Ein Closure, das
`Self.Item` entgegennimmt, erhält `&Int`, und Arithmetik liest den Wert:

```verum
xs.iter().map(|x| x + 1)      // x ist &Int; x + 1 ergibt 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Prädikate nehmen eine Referenz auf das Element**, eine Ebene tiefer.
`filter`, `any`, `all`, `find` und `position` sind als
`fn(&Self.Item) -> Bool` deklariert, ihr Parameter ist also `&&Int` und
ein Vergleich benötigt beide Sterne:

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | nicht *n, nicht n |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

Die Merkregel: **Transformations-Closures nehmen das Element entgegen,
Prädikat-Closures eine Referenz darauf.** Wenn ein Vergleich sich
beschwert, fügen Sie einen Stern hinzu; wenn er sich weiterhin beschwert,
befinden Sie sich auf der Transformationsseite und sollten einen
entfernen.

Ein explizites `*` ist immer erlaubt, wo der Wert gewünscht wird, und
lohnt sich bei dichten Ausdrücken:

```verum
xs.iter().map(|x| *x * *x)    // identisch zu |x| x * x, leichter lesbar
```

**Ausgabe schaut ebenfalls durch eine Referenz hindurch.** Das Entnehmen
des Elements aus einem `match` bindet ein `&Int`, und sowohl der
f-String als auch ein explizites `*` lesen den Wert statt der Adresse
dahinter:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Dasselbe gilt für ein Record-Element: `p.x` auf einem gebundenen `&Point`
liest das Feld, ohne dass ein Stern nötig ist.

## Adapter {#adapters}

Jeder gibt einen neuen verzögerten Iterator zurück. Alle lassen sich
miteinander und mit jedem Terminator kombinieren.

| Adapter | Liefert |
|---|---|
| `map(f)` | `f` angewendet auf jedes Element |
| `filter(p)` | Elemente, für die `p` gilt – `p` nimmt `&Item` |
| `filter_map(f)` | Elemente, für die `f` `Some` zurückgegeben hat |
| `take(n)` | die ersten `n` |
| `skip(n)` | alles nach den ersten `n` |
| `take_while(p)` | Elemente bis `p` erstmals fehlschlägt |
| `skip_while(p)` | Elemente ab dem ersten Fehlschlag von `p` |
| `step_by(n)` | jedes `n`-te Element |
| `enumerate()` | `(index, item)`-Paare |
| `zip(other)` | Paare, endet bei der kürzeren Seite |
| `chain(other)` | diesen Iterator, danach den anderen |
| `rev()` | von hinten nach vorne – erfordert `DoubleEndedIterator` |
| `peekable()` | ergänzt `peek()`, das ohne zu konsumieren nachsieht |
| `inspect(f)` | Elemente unverändert, ruft `f` für jedes auf |
| `dedup()` | Elemente mit zusammengefassten aufeinanderfolgenden Duplikaten |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // Minimum der beiden Längen
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminatoren {#terminators}

Jeder konsumiert den Iterator und erzeugt einen Wert.

| Terminator | Gibt zurück |
|---|---|
| `count()` | die Anzahl der Elemente |
| `sum()` / `product()` | die Gesamtsumme / das Gesamtprodukt |
| `fold(init, f)` | `f` linksgefaltet über die Elemente |
| `reduce(f)` | wie `fold`, mit dem ersten Element initialisiert – `Maybe` |
| `collect()` | einen Container; annotieren Sie die Bindung oder schreiben Sie `collect<List<Int>>()` |
| `any(p)` / `all(p)` | `Bool`, mit Kurzschlussauswertung |
| `find(p)` / `position(p)` | den ersten Treffer / seinen Index – `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | zwei Container – Elemente, für die `p` gilt, dann der Rest |
| `for_each(f)` | nichts; ruft `f` für jedes Element auf |

`collect` muss wissen, was zu erstellen ist. Annotieren Sie entweder die
Bindung oder geben Sie es beim Aufruf an:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` folgt derselben Regel – seine beiden Ergebniscontainer
werden durch die Bindungsannotation benannt:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## `for`-Schleifen {#for-loops}

Eine `for`-Schleife bindet jedes Element mit seinem deklarierten
`Item`-Typ. Für eine Sammlung benennt `IntoIterator.IntoIter` den
Iterator, der diese Elemente erzeugt. In generischem Code muss der
Aufrufer die Schranken der ausgewählten Implementierung nachweisen.
Beispielsweise erfordert das Iterieren über einen `BTreeMapIter<K, V>`
die Schranke `K: Ord` und liefert `(&K, &V)`.

Eine Schleife über einen geteilten Slice `&[T]` liefert `&T`, das in den
ursprünglichen Speicher zeigt. Eine Schleife über `&mut [T]` gewährt
Schreibzugriff auf jeden Slot über `&mut T`. Ein vorzeitiges Verlassen
der Schleife bewahrt jedes Element in seinem Eigentümer. Hält ein Slot
selbst eine Referenz, leiht eine geteilte Schleife diesen Slot als `&&T`
aus.

Bei einer Liste ganzer Zahlen unterstützt der Iterator Arithmetik auf
den Elementen.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Eigene Iteratoren schreiben {#writing-your-own}

Implementieren Sie `next`, und die übrige Oberfläche folgt von selbst:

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

Ein Typ, der auch von hinten durchlaufen werden kann, implementiert
`DoubleEndedIterator`, das `Iterator` erweitert (`extends Iterator`) und
`next_back` hinzufügt. Genau das erfordert `rev()`.

## Aktuelle Einschränkung {#current-limitation}

Ein **nach** einem Adapter angewendetes `rev()` überträgt derzeit die
Transformation des Adapters nicht:

```verum
xs.iter().map(|x| x + 1).rev()   // liefert 17, 15, 10 — das map geht verloren
```

`rev()` auf einem nicht adaptierten Iterator ist korrekt:

```verum
xs.iter().rev().collect<List<Int>>()          // [17, 15, 10]
```

Dasselbe Muster betrifft jeden benutzerdefinierten `DoubleEndedIterator`,
dessen `next_back` eine Methode an das `next_back()` des inneren
Iterators anhängt. Das Binden des Zwischenergebnisses an eine annotierte
lokale Variable ist ein zuverlässiger Workaround:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```
