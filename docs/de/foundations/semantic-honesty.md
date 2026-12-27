---
sidebar_position: 2
title: Semantische Ehrlichkeit
description: Typen benennen, was Werte bedeuten, nicht wie sie gespeichert sind.
locale: "de"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/de/docs/foundations/semantic-honesty"
---

# Semantische Ehrlichkeit {#semantic-honesty}

> Ein Typname ist ein Versprechen darüber, **was ein Wert bedeutet**,
> nicht **wie er gespeichert ist**.

Diese eine Regel, konsequent angewandt, erklärt, warum sich Verum so
liest, wie es sich liest — und sie ist das zweite der
[Konstruktionsprinzipien](/de/docs/foundations/principles) der Sprache.
Diese Seite erklärt, was sie bedeutet, was sie kostet und was sie
verbietet.

## Schnellstart {#quick-start}

Erleben Sie Verums semantisches Vokabular (`Text`, `List`, `Map`, `Maybe`) direkt in einem ausführbaren Codebeispiel:

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## Das Problem mit operationalen Namen {#the-problem-with-operational-names}

In den meisten Systemsprachen heißt die Standardkollektion `Vec<T>`
(Rust), `vector<T>` (C++) oder `ArrayList<T>` (Java). Der Name
beschreibt das Speicherlayout: ein wachsendes Array in zusammenhängendem
Speicher.

Doch Konsumenten der API interessiert das Layout selten. Sie
interessiert, dass:

- die Kollektion geordnet ist;
- sie am Ende in amortisierter Zeit O(1) anfügen können;
- sie in O(1) indizieren können.

Sie interessiert nicht, ob der Speicher zusammenhängend ist, ob
geometrisches Wachstum verwendet wird oder ob auf dem Heap allokiert
wird. Das sind Implementierungsentscheidungen.

Wenn der Name *die Implementierung ist*, summieren sich drei Kosten:

1. **Umbenennung als Refactoring.** Ein Wechsel von `Vec` zu `VecDeque`,
   weil nun auch am Anfang eingefügt wird, erzwingt Änderungen an jeder
   Aufrufstelle — selbst an denen, die nur eine geordnete Folge
   erwarten.
2. **Undichte öffentliche APIs.** Eine Funktionssignatur
   `fn process(xs: &Vec<Int>)` schließt alternative Speicherstrukturen
   aus, selbst wenn der Rumpf weder Puffergeometrie noch Kapazität
   berührt.
3. **Dokumentationsdrift.** Typnamen werden zu Mikrooptimierungshinweisen
   statt zu Verhaltensgarantien. Leser erkennen nicht mehr, ob `HashMap`
   wegen O(1) im Mittel gewählt wurde oder weil nur ein Map-Typ bekannt
   war.

Wenn der Name *die Bedeutung ist*, kann sich die Implementierung
weiterentwickeln — und tut es auch.

## Wie Verum Dinge benennt {#how-verum-names-things}

| Konzept                                  | Typ                     | Vermiedener operationaler Name |
|------------------------------------------|-------------------------|-------------------------------|
| Geordnete Kollektion                     | `List<T>`               | `Vec`, `ArrayList`            |
| Schlüssel-Wert-Zuordnung                 | `Map<K, V>`             | `HashMap`, `Dict`             |
| Ungeordnete Menge                        | `Set<T>`                | `HashSet`                     |
| Geordnete Zuordnung                      | `BTreeMap<K, V>`        | `TreeMap`                     |
| Doppelseitige Warteschlange              | `Deque<T>`              | `VecDeque`                    |
| Prioritätswarteschlange                  | `BinaryHeap<T>`         | `PriorityQueue`               |
| UTF-8-Text                               | `Text`                  | `String`, `str`               |
| Besessene Heap-Allokation                | `Heap<T>`               | `Box`                         |
| Atomar referenzgezählte Allokation       | `Shared<T>`             | `Arc`, `Rc`, `shared_ptr`     |
| Optionaler Wert                          | `Maybe<T>`              | `Option`, `Optional`          |
| Fehlschlagfähiges Ergebnis               | `Result<T, E>`          | —                             |
| Zellen mit innerer Veränderlichkeit      | `Cell<T>`, `RefCell<T>` | —                             |
| Verwaltete bereichsgebundene Referenz    | `&T`                    | `*const T`, `*mut T`          |
| Rohes Byte-Pufferelement                 | `Byte`, `Bytes`         | `u8`, `Vec<u8>`               |

### Die schwierigen Fälle {#the-tough-cases}

Einige Namen in der Tabelle oben tragen *noch* Implementierungsfärbung:

- `BTreeMap<K, V>` — der „B-Baum“ ist eine konkrete Datenstruktur.
- `BinaryHeap<T>` — der „binäre Heap“ ist eine konkrete Datenstruktur.
- `Shared<T>` — ein einzelnes atomar referenzgezähltes Handle
  (`core.base.memory`); das Wort „Shared“ benennt gemeinsamen Besitz
  über Threads hinweg ohne eine `Arc`/`Rc`-Aufspaltung, während
  `Weak<T>` das nicht-besitzende Handle benennt.
- `Cell<T>` und `RefCell<T>` — `core.base.cell` bewahrt die klare
  Unterscheidung zwischen werttauschender innerer Veränderlichkeit
  (`Cell<T>`) und dynamisch zur Laufzeit geprüfter Ausleihe
  (`RefCell<T>`), neben `OnceCell<T>` und `LazyCell<T>`.

Die Regel ist differenzierter als „nenne niemals eine Datenstruktur“.
Sie lautet: *Lass den Namen niemals auf ein Implementierungsdetail
festlegen, das sich vernünftigerweise ändern kann.* Bei `Map<K, V>` kann
sich die interne Hash-Strategie weiterentwickeln, ohne jede öffentliche
Signatur umzubenennen; der Name bleibt. Bei `BTreeMap<K, V>` ist der
„B-Baum“ tragend — man wählt ihn wegen geordneter Traversierung,
logarithmischer Bereichsabfragen und seines Cache-Verhaltens. Ihn bloß
`OrderedMap` zu nennen, würde den algorithmischen Vertrag verbergen, der
die Wahl begründet.

### `Heap` vs. `Box` {#heap-vs-box}

`Heap<T>` ist eine besessene Allokation auf dem Heap. Der Name ist
ehrlich: *der Wert lebt auf dem Heap*. Er behauptet nicht, ein
Smart-Pointer zu sein oder auf magische Weise am Borrow-Checker
teilzunehmen. Er ist das Konstrukt, das einen Wert auf dem Heap am Leben
hält.

`Box<T>` hat dieselbe Semantik, aber der Name bewirbt in den Sprachen,
die ihn verwenden, Verpackung (eine *Box*) statt Platzierung. Verum
bevorzugt `Heap<T>`, weil der Rest der Sprache über Lebensdauern spricht
— *wo* ein Wert lebt —, während `Box` über Layout spricht.

## Folgen im Entwicklungsalltag {#consequences-you-feel-every-day}

### Tests werden klarer {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

sagt nichts über das interne Speicherlayout aus. Mocks,
Property-Generatoren und Test-Fixtures setzen frei am semantischen
Vertrag an, statt an einem Allokator oder einer Pufferstrategie.

### Dokumentation wird kürzer {#documentation-is-shorter}

API-Dokumentation liest sich wie klare Prosa. „Gibt eine Liste von
Benutzern zurück“ ist zugleich korrekt und präzise. Die Dokumentation
von `List<T>` muss nicht mit „ein besessener, wachsender,
zusammenhängender, auf dem Heap allokierter Puffer von `T`-Elementen“
beginnen — denn `List<T>` in Verum *ist* schlicht eine Liste von `T`.

### Refactorings bleiben lokal {#refactoring-is-local}

Ein interner Wechsel von `List` zu `Deque`, weil nun O(1)-Einfügen am
Anfang nötig ist, berührt nur die Definition und den Code, der
Warteschlangensemantik benötigt. Code, der lediglich iteriert, bleibt
unverändert.

### Verifikation wird einfacher {#verification-is-easier}

Verfeinerungsprädikate sprechen über logische Eigenschaften —
`self.is_sorted()`, `self.len() > 0` —, nicht über Puffergeometrie. Die
Verifikations-Engine schließt über `List<T>` deutlich direkter als über
`Vec<T, A: Allocator>`. Der Parameter `Allocator` trägt keine logische
Information; er existiert nur, weil sich die Sprache verpflichtet hat,
ihn in jeder Kollektionssignatur offenzulegen.

### Darstellungsfreiheit über Ziele hinweg {#representation-freedom-across-targets}

Weil Benutzercode `List<T>` und `Map<K, V>` nach ihrem semantischen
Vertrag statt nach einem starren Speichermechanismus benennt, können
Standardbibliothek-Implementierungen und Zielprofile interne
Darstellungen und Allokator-Backings anpassen, ohne Aufrufsignaturen zu
brechen. Diese Freiheit besteht nur, *weil der Benutzer keine unnötige
Layout-Festlegung niedergeschrieben hat*.

## Die Ausstiegsmöglichkeiten {#the-escape-hatches}

Wenn das Speicherlayout tatsächlich zählt — an FFI-Grenzen, bei
Cache-Lokalität oder bestimmter Ausrichtung — bietet Verum explizite
Mechanismen.

### Einen engeren Capability-Vertrag anfordern {#request-a-narrower-capability-contract}

```verum
// Ressource oder Kontexttyp auf die exakt benötigten Capabilities einschränken:
type ReadOnlyDb is Database with [Read];
```

Capability-Abschwächung grenzt ein, was eine API tun darf, und bewahrt
dabei Capability-Subtyping: Aufrufer mit breiterer Berechtigungsmenge
(etwa `Database with [Read, Write]`) können ihren Wert übergeben, wo
`Database with [Read]` erwartet wird.

### Auf feste Arrays oder `@repr(C)`-Layouts zurückgreifen {#drop-to-fixed-arrays-or-repr-c-layouts}

Wenn ein festes, gepacktes zusammenhängendes Layout oder eine
C-ABI-Grenze erforderlich ist, machen Sie die Layout-Entscheidung
explizit:

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

Das Attribut `@repr(C)` und der Rohzeiger `*mut Byte` machen die
Layout-Festlegung explizit; der Typ gibt nicht vor, eine semantische
`List<Byte>` zu sein. Feste Stack-Arrays (`[T; N]`) und Slices (`&[T]`)
drücken zusammenhängenden Speicher ebenso direkt aus, wenn das Layout
selbst Teil des Vertrags ist.

### Gestufte Referenzen für Leistung nutzen {#use-a-tiered-reference-for-performance}

Das [dreistufige Referenzsystem](/de/docs/language/references) ist der
häufigste Weg aus Laufzeitprüfungen: Stufen Sie `&List<T>` zu
`&checked List<T>` hoch, wenn die Escape-Analyse beweist, dass die
CBGR-Prüfung entfallen kann, oder zu `&unsafe List<T>`, wenn Sie den
Sicherheitsbeweis selbst tragen.

## Was semantische Ehrlichkeit *nicht* ist {#what-semantic-honesty-is-not}

- Sie bedeutet nicht „erwähne niemals Implementierungen“. Wir nennen
  B-Bäume, wenn der B-Baum der Kern der Sache ist.
- Sie bedeutet nicht „verwende überall abstrakte Protokolle“. Protokolle
  sind eine schwächere Alternative — eine Funktion, die ausschließlich
  über ein abstraktes Kollektionsprotokoll generisch ist, zahlt oft bei
  Kompilierzeit und Lesbarkeit. Konkrete semantisch ehrliche Typen sind
  der Standard; generische Protokolle sind die Verallgemeinerung.
- Sie bedeutet nicht „verbiete operationale Namen im Benutzercode“. Wenn
  Ihr Programm gezielt eine `SwissTable` benötigt, nennen Sie sie
  `SwissTable`. Die Regel gilt für die *öffentliche Oberfläche der
  Standardbibliothek*.

## Was wir dafür zahlen {#what-we-pay-for}

Semantische Ehrlichkeit ist nicht kostenlos. Konkret:

- **Explizite Protokollanbindung in der Standardbibliothek.** `List<T>`
  implementiert `Index<Int>`, `IndexMut<Int>`, `Length`, `IntoIterator`,
  `FromIterator<T>` und `Extend<T>`, sodass generische Funktionen genau
  die benötigten Verhaltenseigenschaften voraussetzen können, ohne sich
  an eine konkrete Speicherstrategie zu koppeln.
- **Klare Trennung zwischen semantischen Typen und FFI-Layout-Typen.**
  Das Überschreiten einer C-ABI-Grenze erfordert explizite
  `@repr(C)`-Records, gepackte `[Byte; N]`-Arrays oder Rohzeiger, statt
  anzunehmen, dass jede Standardkollektion C-kompatibel aufgebaut ist.
- **Einarbeitungskosten.** Lernende mit Erfahrung in `Vec` / `HashMap` /
  `Option` benötigen ein bis zwei Minuten für die Zuordnung der Namen.
  Danach lesen sie Verum-Programme oft schneller als ihre
  Ausgangssprache.

Der Kompromiss ist bewusst: etwas mehr Disziplin in der
Standardbibliothek erkauft deutlich weniger Umbauten im Benutzercode
über die Lebensdauer der Sprache.

## Wo sich die Regel zeigt {#where-the-rule-shows-up}

- **Kollektionen** — [`stdlib/collections`](/de/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **Speicher** — [`stdlib/mem`](/de/docs/stdlib/mem) (CBGR-Referenzen und Allokatoren) und [`stdlib/base`](/de/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **Text** — [`stdlib/text`](/de/docs/stdlib/text) (`Text`, nicht `String`).
- **Fehler und Optionalität** — [`stdlib/base`](/de/docs/stdlib/base) (`Maybe`, `Result`, kein `Option`).
- **Allokation** — [`cookbook/arenas`](/de/docs/cookbook/arenas).

## Siehe auch {#see-also}

- **[Konstruktionsprinzipien](/de/docs/foundations/principles)** — Prinzip 2.
- **[Vergleiche](/de/docs/foundations/comparisons)** — wie dies neben
  Rust, Swift und Haskell aussieht.
- **[Sprachüberblick](/de/docs/language/overview)** — wo semantische
  Ehrlichkeit im Typ-Stack sitzt.
- **[`stdlib/collections`](/de/docs/stdlib/collections)** — der
  Kollektionskatalog.
