---
sidebar_position: 29
title: Copatterns & Koinduktion
description: "Unendliche Datenstrukturen durch Beobachtungen — `cofix`, Copattern-Rümpfe und Produktivität."
locale: "de"
canonicalId: "language/copatterns"
canonicalSha256: "6a92e244d1a2946f"
slug: "/de/docs/language/copatterns"
---

# Copatterns & Koinduktion {#copatterns-coinduction}

Die meisten Daten in Verum sind **induktiv**: Sie werden über Konstruktoren aufgebaut und per Pattern Matching konsumiert. Listen sind `Nil | Cons(head, tail)`; man konstruiert sie von unten nach oben und destrukturiert sie von oben nach unten.

Koinduktive Daten sind das Gegenstück dazu: **Sie werden über Beobachtungen definiert, Schritt für Schritt konsumiert und sind potenziell unendlich**. Ein `Stream<Int>` ist keine endliche Liste ganzer Zahlen — er ist ein Versprechen, für jede natürliche Zahl *n* die Frage „Was ist das *n*-te Element?“ zu beantworten.

Verums Syntax hierfür ist der Funktionsmodifizierer `cofix` mit einem **Copattern-Rumpf**.

## Die Grundform {#the-basic-shape}

Induktive Definition zum Vergleich:

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

Koinduktiv — ein `Stream<T>`, definiert über seine Beobachtungen `.head` und `.tail`:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

Jeder Zweig beantwortet genau eine Beobachtung. Der gesamte Wert ist die *Beobachtungsfunktion*: Frag nach `.head` und du erhältst `n`; frag nach `.tail` und du erhältst die Fortsetzung.

Der resultierende Stream ist träge (lazy) — es findet keine Berechnung statt, bis eine Beobachtung ausgelöst wird. `nats_from(0).tail().tail().head()` wird zu `2` ausgewertet, ohne jemals eine unendliche Liste zu konstruieren.

## Grammatik {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

Dieser Rumpf ist *ausschließlich* bei Funktionen zulässig, die mit `cofix` markiert sind. Jeder Zweig paart eine **Beobachtung** — ein `.name`, das auf eine Methode des Protokolls verweist — mit dem Ausdruck, der beim Auslösen dieser Beobachtung zurückgegeben wird.

## Produktivität {#productivity}

Damit eine `cofix fn` wohldefiniert ist, muss jede Beobachtung **Fortschritt machen** — sie muss vor der Rekursion *etwas* produzieren. Die Produktivitätsprüfung ist strukturell:

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // Fortschritt: liefert 1
    .tail => ones(),            // Tail-Call auf sich selbst, aber .head wurde bedient
}
```

Eine Definition, die in `.head` ohne schützenden Konstruktor rekursiert, soll zurückgewiesen werden:

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // kein Fortschritt
    .tail => bad(),
}
```

Dies ist das Dual zur Terminierungsprüfung bei der Induktion: Induktion verlangt, dass die Eingabe kleiner wird; Koinduktion verlangt, dass die Ausgabe wächst.

:::warning{title="Die Produktivitätsprüfung ist derzeit nicht der Grund für die Zurückweisung"}
Sowohl die produktive Definition als auch die unproduktive erzeugen **dieselbe** Diagnosemeldung; die Zurückweisung stammt also nicht von der Produktivitätsprüfung.

    cofix fn nats_from(n: Int) -> Stream<Int> { .head => n, .tail => ... }
      -> error: Type inference for expression kind 'copattern body'
                requires additional context.

    cofix fn bad() -> Stream<Int> { .head => bad().head(), .tail => bad() }
      -> dieselbe Fehlermeldung

Ein Copattern-Rumpf durchläuft die Typinferenz derzeit überhaupt nicht — die Kontrollprobe scheitert genauso wie das Gegenbeispiel —, sodass ein Negativtest auf das obige `bad()` aus dem falschen Grund bestehen würde. `check_cofix_productivity` existiert zwar in der Pipeline und wird aufgerufen, wird aber nicht erreicht, da die Inferenz zuvor abbricht. Die Konformitätsspezifikation `070_copattern_basic.vr` trägt `@expect: pass` und meldet neun Fehler.
:::

## Koinduktive Protokolle {#coinductive-protocols}

Das Protokoll, das eine `cofix`-Funktion bedient, ist ein gewöhnliches Protokoll:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

Jedes Protokoll, dessen Methoden dasselbe Protokoll (oder einen anderen koinduktiven Typ) zurückgeben, ist als `cofix`-Ziel zulässig.

## Ausgearbeitetes Beispiel: Hamming-Zahlen {#worked-example-hamming-numbers}

Die Hamming-Folge (Zahlen der Form 2^i · 3^j · 5^k) ist ein klassisches Beispiel einer koinduktiven Definition.

:::caution{title="Dieses Beispiel kompiliert derzeit nicht"}
Es zeigt, wie die Sprachfunktion gedacht ist, nicht wie sie sich aktuell verhält. Zwei Dinge fehlen, beide wurden überprüft:

* Copattern-Rümpfe scheitern weiterhin in der Typinferenz mit derselben Diagnose wie in der Warnung oben — `hamming()` durchläuft die Typprüfung also nicht;
* `merge3` und `map_stream` sind nirgendwo in `core/` deklariert, und `.take(10)` steht hier nicht zur Verfügung: Das Protokoll `Stream<T>` auf dieser Seite deklariert `.head` und `.tail` und nichts weiter.

  ```bash
  grep -rlE '\b(merge3|map_stream)\b' core/ --include='*.vr' | wc -l   # 0
  grep -n 'fn take' core/async/stream.vr                              # :211, :216
  ```

  Die Wortgrenzen sind entscheidend: Ohne sie liefert der erste Befehl **1**, nämlich bei `fn test_map_stream()` in `core/async/stream.vr` — einem Test, dessen Name die Zeichenkette lediglich enthält.

  Der zweite Befehl erklärt, warum der Aufruf plausibel wirkt: `core.async.stream` besitzt tatsächlich ein `take`, allerdings auf einem anderen, asynchronen `Stream`.

Lesen Sie das Beispiel als strukturelle Skizze der Definition. Der `.head`/`.tail`-Durchlauf im Abschnitt zuvor ist der Teil, den Sie heute bereits schreiben können.
:::

```verum
// Kompiliert nicht — siehe Warnhinweis oben. `merge3`, `map_stream` und
// `.take` sind für diesen `Stream` nicht deklariert, und Copattern-Rümpfe
// werden noch nicht inferiert. Dies ist die Skizze der Definition, kein
// direkt ausführbares Codebeispiel.
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = hamming().take(10).collect();
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## Kombinatoren: `take`, `zip`, `map_stream` {#combinators-take-zip-mapstream}

Eine koinduktive Bibliothek folgt vertrauten Mustern:

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n == 0 { List.new() }
    else      { List.prepend(s.head(), take(s.tail(), n - 1)) }
}
```

`take` ist gewöhnlich (induktiv): Es schält ein endliches Präfix vom Stream ab. Man konsumiert einen koinduktiven Wert mit induktiver Rekursion und erzeugt ihn mit koinduktiver Rekursion — beides mischt sich niemals auf derselben Seite der Definition.

## Bisimulationsbeweise {#bisimulation-proofs}

Um zu beweisen, dass zwei Streams gleich sind, benötigt man Bisimulation: Übereinstimmung auf `.head` und eine Bisimulation auf den beiden `.tail`-Werten. Der Verifizierer implementiert dies — `verum_smt::coinductive::CoinductiveChecker` entlädt Stream-Gleichheit über den formalen Verifizierer —, ist aber heute nur aus Rust heraus erreichbar. Es gibt noch keine Oberflächen-Taktik: `bisimulation` kommt nirgendwo in `grammar/verum.ebnf` vor, und der folgende Block wird mit `expected proof step (have, show, suffices, let, obtain, …)` zurückgewiesen.

Die geplante Gestalt der Oberflächensyntax:

```verum
// Noch nicht unterstützt: `bisimulation` ist keine Oberflächen-Taktik — siehe oben
theorem nat_plus_zero(n: Int)
    ensures nats_from(n) == map_stream(|x| x + 0, nats_from(n))
{
    proof by bisimulation {
        head_step => by omega,
        tail_step => by induction,
    }
}
```

Siehe [verification/cubical-hott](/de/docs/verification/cubical-hott) für Pfadgleichheiten zwischen koinduktiven Werten und die `cubical`-Taktik.

## `cofix` und `async` {#cofix-and-async}

`cofix` lässt sich mit `async` kombinieren. Eine asynchron-koinduktive Funktion erzeugt einen `Stream`, dessen Beobachtungen I/O ausführen:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

Jede Beobachtung führt einen Lesevorgang auf dem Bus aus; der Stream ist unendlich, bis der zugrunde liegende Bus fehlschlägt.

## Verhältnis zu Generatoren (`fn*`) {#relationship-with-generators-fn}

Generatoren (`fn*`) sind das imperative Gegenstück. Ein Generator verwendet `yield`, um Werte schrittweise zu erzeugen, hat aber die Form einer **Funktion**, deren Kontrollfluss an jedem Yield-Punkt an den Aufrufer zurückkehrt. Eine `cofix`-Definition ist **Daten**: ein Objekt, das Beobachtungen bei Bedarf beantwortet.

| Eigenschaft                       | `fn*`-Generator        | `cofix`-Stream         |
|-----------------------------------|------------------------|------------------------|
| Form                              | imperativ mit `yield`  | beobachtungsbasiert    |
| Erforderliches Protokoll          | `Iterator`             | benutzerdefiniert      |
| Natürliches Ergebnis              | `Iterator<T>`          | koinduktiver Typ       |
| Bisimulationsbeweise              | indirekt               | direkt über `cofix`    |
| Kombinierbar mit `async`          | ja                     | ja                     |

Verwenden Sie Generatoren für kontrollflusslastige Erzeuger; verwenden Sie `cofix` für datenflusslastige unendliche Werte.

## Siehe auch {#see-also}

- **[Muster](/de/docs/language/patterns)** — für **induktive** Destrukturierung.
- **[Funktionen → Generatoren](/de/docs/language/functions#generator-functions)**.
- **[Beweis-DSL](/de/docs/language/proof-dsl)** — Taktik `bisimulation`.
- **[verification/cubical-hott](/de/docs/verification/cubical-hott)**.
