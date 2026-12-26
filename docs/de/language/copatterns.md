---
sidebar_position: 29
title: Copatterns & Koinduktion
description: "Unendliche Datenstrukturen durch Beobachtungen — `cofix`, Copattern-Rümpfe und Produktivität."
locale: "de"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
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

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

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

:::warning{title="Einschränkung der Typinferenz bei Copatterns"}
Der Parser akzeptiert `cofix`-Funktionen mit Copattern-Rümpfen und der Compiler bindet die strukturelle Produktivitätsprüfung (`check_cofix_productivity`) ein, jedoch ist die Typinferenz für `copattern body`-Ausdrücke unvollständig und meldet sowohl für produktive als auch für unproduktive Definitionen `Type inference for expression kind 'copattern body' requires additional context`, bevor die Produktivitätsprüfung ausgeführt wird.
:::

## Koinduktive Protokolle und Typen {#coinductive-protocols}

Das Protokoll, das eine `cofix`-Funktion bedient, kann als gewöhnliches
Protokoll deklariert werden:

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

Die Grammatik bietet außerdem dedizierte `coinductive`- und
`codata`-Typdefinitionen (`coinductive_def`), um Typen direkt über ihre
Beobachtungen zu deklarieren (entweder als Methoden-Destruktoren oder als
Record-Felder):

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// Schreibweise in Record-Form (`codata` ist ein kontextueller Bezeichner):
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

Jedes Protokoll und jeder koinduktive Typ, dessen Beobachtungen denselben Typ
(oder einen anderen koinduktiven Typ) zurückgeben, ist als `cofix`-Ziel
zulässig.

## Ausgearbeitetes Beispiel: Hamming-Zahlen {#worked-example-hamming-numbers}

Die Hamming-Folge (Zahlen der Form 2^i · 3^j · 5^k) ist ein klassisches Beispiel einer koinduktiven Definition.

:::caution{title="Veranschaulichende koinduktive Definition"}
`merge3` und `map_stream` sind benutzerdefinierte Stream-Kombinatoren und keine `core/`-Exporte (`map_stream` und `take` werden im nächsten Abschnitt gezeigt; `core.async.stream` stellt einen davon unabhängigen asynchronen `Stream` bereit). Copattern-Rümpfe unterliegen zudem der oben genannten Einschränkung bei der Typinferenz; betrachten Sie diese Definition daher als Veranschaulichung der Copattern-Struktur und nicht als ausführbaren Codeausschnitt.
:::

```verum
// Veranschaulichende Copattern-Struktur (setzt benutzerdefiniertes `merge3`
// und `map_stream` voraus und unterliegt der obigen Inferenz-Einschränkung).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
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
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` ist gewöhnlich (induktiv): Es schält ein endliches Präfix vom Stream ab. Man konsumiert einen koinduktiven Wert mit induktiver Rekursion und erzeugt ihn mit koinduktiver Rekursion — beides mischt sich niemals auf derselben Seite der Definition.

## Bisimulationsbeweise {#bisimulation-proofs}

Der Gleichheitsbeweis für zwei Streams erfordert Bisimulation: Übereinstimmung bei `.head` sowie eine Bisimulationsrelation auf den beiden `.tail`-Beobachtungen. Obwohl das Verifikations-Subsystem intern eine koinduktive Bisimulationsprüfung (`CoinductiveChecker`) umfasst, ist `bisimulation` keine Oberflächen-Taktik in `grammar/verum.ebnf` — `proof by bisimulation` im Verum-Quelltext wird vom Beweisschritt-Parser abgelehnt.

Siehe [verification/cubical-hott](/de/docs/verification/cubical-hott) für Pfadgleichheiten und die `cubical`-Taktik.

## `cofix` und `async` {#cofix-and-async}

`cofix` lässt sich mit `async` kombinieren. Eine asynchron-koinduktive Funktion erzeugt einen `Stream`, dessen Beobachtungen I/O ausführen:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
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
- **[Beweis-DSL](/de/docs/language/proof-dsl)** — strukturierte Beweise und Oberflächen-Taktiken.
- **[verification/cubical-hott](/de/docs/verification/cubical-hott)**.
