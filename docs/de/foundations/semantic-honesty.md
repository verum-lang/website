---
sidebar_position: 2
title: Semantische Ehrlichkeit
description: Typen benennen, was Werte bedeuten, nicht wie sie gespeichert sind.
locale: "de"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "79bd9957b59478c5"
slug: "/de/docs/foundations/semantic-honesty"
---

# Semantische Ehrlichkeit {#semantic-honesty}

> Ein Typname ist ein Versprechen darüber, **was ein Wert bedeutet**,
> nicht **wie er gespeichert ist**.

Diese eine Regel, konsequent angewandt, erklärt, warum sich Verum so
liest, wie es sich liest — und sie ist das erste der
[Designprinzipien](/de/docs/foundations/principles) der Sprache. Diese
Seite erklärt, was sie bedeutet, was sie kostet und was sie verbietet.

## Das Problem mit operationalen Namen {#the-problem-with-operational-names}

In den meisten Systemsprachen heißt die Standardkollektion `Vec<T>`
(Rust), `vector<T>` (C++) oder `ArrayList<T>` (Java). Der Name
beschreibt das Speicherlayout: ein wachsendes Array in zusammenhängendem
Speicher.

Doch Konsumentinnen und Konsumenten der API interessiert das Layout
selten. Sie interessiert, dass:

- sie geordnet ist;
- sie am Ende in amortisiert O(1) anfügen können;
- sie in O(1) indizieren können.

Es ist ihnen gleichgültig, ob der Speicher zusammenhängend ist, ob
geometrisches Wachstum verwendet wird oder ob auf dem Heap allokiert
wird. Das sind Implementierungsentscheidungen.

Wenn der Name *die Implementierung* ist, häufen sich drei Arten von
Kosten an:

1. **Umbenennung als Refactoring.** Der Wechsel von `Vec` zu `VecDeque`,
   weil Sie nun auch am Anfang einfügen, erfordert Änderungen an jeder
   Aufrufstelle — selbst an jenen, die nur darauf angewiesen sind, dass
   der Typ geordnet ist.
2. **Undichte öffentliche APIs.** Eine Funktionssignatur `fn process(xs:
   &Vec<Int>)` verbietet Aufrufenden, ein `SmallVec` zu übergeben, selbst
   wenn der Rumpf weder das Ende noch die Kapazität anfasst.
3. **Dokumentations-Drift.** Typnamen werden zu Mikrooptimierungshinweisen
   statt zu Verhaltensgarantien. Lesende erkennen nicht mehr, ob
   `HashMap` wegen seines Durchschnitts von O(1) gewählt wurde oder
   weil der oder die Programmierende nur einen einzigen Map-Typ kannte.

Wenn der Name *die Bedeutung* ist, kann sich die Implementierung
weiterentwickeln — und tut es auch.

## Wie Verum Dinge benennt {#how-verum-names-things}

| Konzept                              | Typ             | Abgelehnter Name          |
|--------------------------------------|-----------------|---------------------------|
| Geordnete Kollektion                 | `List<T>`       | `Vec`, `ArrayList`        |
| Schlüssel-Wert-Abbildung             | `Map<K, V>`     | `HashMap`, `Dict`         |
| Ungeordnete Kollektion               | `Set<T>`        | `HashSet`                 |
| Geordnete Abbildung                  | `BTreeMap<K,V>` | `TreeMap`                 |
| Doppelseitige Warteschlange          | `Deque<T>`      | `VecDeque`                |
| Prioritätswarteschlange              | `BinaryHeap<T>` | `PriorityQueue`           |
| UTF-8-Text                           | `Text`          | `String`, `str`           |
| Eigene Allokation                    | `Heap<T>`       | `Box`                     |
| Atomar referenzgezählte Allokation   | `Shared<T>`     | `Arc`, `Rc`, `shared_ptr` |
| Optionaler Wert                      | `Maybe<T>`      | `Option`, `Optional`      |
| Fehlschlagfähiges Ergebnis           | `Result<T, E>`  | —                         |
| Veränderliche geteilte Zelle         | `Cell<T>`       | `RefCell`                 |
| Zeiger mit bereichsgeb. Lebensdauer  | `&T`            | `*const T`, `*mut T`      |
| Opakes Fremd-Handle                  | `Opaque<T>`     | `c_void*`                 |

### Die schwierigen Fälle {#the-tough-cases}

Einige Namen in der obigen Tabelle sind *immer noch*
implementierungsgefärbt:

- `BTreeMap<K, V>` — der „B-Baum“ ist eine konkrete Datenstruktur.
- `BinaryHeap<T>` — der „binäre Heap“ ist eine konkrete Datenstruktur.
- `Shared<T>` — ein einzelnes referenzgezähltes Handle; der atomare
  Zähler ist semantisch (Verums Threading-Modell teilt standardmäßig),
  aber das Wort „Shared“ verrät noch eine Implementierungsentscheidung
  (Referenzzählung).

Die Regel ist weicher als „erwähne niemals eine Datenstruktur“. Sie
lautet: *Lass den Namen niemals auf ein Implementierungsdetail
festlegen, das sich vernünftigerweise ändern könnte.* Bei `Map<K, V>`
kann die Implementierung zwischen Swiss-Table, B-Baum, perfektem
Hashing und nutzerprofilgesteuerten Strategien wechseln; der Name
bleibt. Bei `BTreeMap<K, V>` ist der „B-Baum“ tragend — man wählt
einen B-Baum wegen seiner geordneten Traversierung, der logarithmischen
Bereichsabfragen und seines Cache-Verhaltens. Ihn einfach `OrderedMap`
zu nennen wäre eine Lüge (eine Skip-List würde dem Namen genügen, ohne
den Vertrag zu erfüllen).

### `Heap` vs. `Box` {#heap-vs-box}

`Heap<T>` ist eine eigene Allokation auf dem Heap. Der Name ist ehrlich:
*Der Wert lebt auf dem Heap*. Er behauptet nicht, ein Smart Pointer zu
sein. Er behauptet nicht, auf irgendeine magische Weise am
Borrow-Checker teilzunehmen. Er ist das, was einen Wert auf dem Heap am
Leben hält.

`Box<T>` hat dieselbe Semantik, aber der Name — in den Sprachen, die
ihn verwenden — wirbt für eine Speicherform (eine *Box*), nicht für den
Speicherort. Verum bevorzugt `Heap<T>`, weil der Rest der Sprache über
Lebensdauern spricht — *wo* ein Wert lebt — während `Box` über Layout
spricht.

## Konsequenzen im Alltag {#consequences-you-feel-every-day}

### Testen wird klarer {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int { ... }
```

sagt nichts darüber aus, wie Sie die Werte übergeben. Mocks,
Property-Generatoren und Test-Fixtures lassen sich frei zusammensetzen.
In Sprachen, in denen der Parametertyp auf einen Puffer festlegt, muss
jeder Testadapter exakt das angekündigte Layout allokieren.

### Dokumentation wird kürzer {#documentation-is-shorter}

API-Dokumentation liest sich wie Prosa. „Gibt eine Liste von Benutzern
zurück“ ist zugleich exakt und präzise. Die Dokumentation für
`List<T>` muss nicht mit „ein eigener, wachsender, zusammenhängender,
auf dem Heap allokierter Puffer von `T`-Elementen“ beginnen — denn
Verums `List<T>` *ist* eine Liste von `T`, und damit basta.

### Refactoring bleibt lokal {#refactoring-is-local}

Eine interne `List` auf eine `Deque` umzustellen, weil Sie nun
O(1)-Einfügungen am Anfang benötigen, berührt nur die Definition und
jenen Code, der sich auf Queue-Semantik stützt. Code, der nur iteriert,
ändert sich nicht.

### Verifikation wird einfacher {#verification-is-easier}

Verfeinerungsprädikate sprechen über logische Eigenschaften —
`self.is_sorted()`, `self.len() > 0` — nicht über Puffergeometrie.
SMT-Solver haben mit `List` wesentlich leichteres Spiel als mit
`Vec<T, A: Allocator>`. Der `Allocator`-Parameter trägt keinerlei
logische Information; er existiert nur, weil sich die Sprache
verpflichtet hat, ihn offenzulegen.

### Profilgesteuertes Dispatching wird möglich {#profile-guided-dispatch-is-possible}

Verums Compiler darf auf Basis von PGO-Daten eine andere
`List`-Implementierung einsetzen: Eine gemessene Arbeitslast aus
überwiegenden Voranstellungen kann `List<Int>` zu einem Ringpuffer
kompilieren; eine von Einfügungen in der Mitte dominierte Arbeitslast
kann dasselbe `List<Int>` zu einem Rope kompilieren. Das ist nur
*deshalb* möglich, *weil auf Nutzerseite keine Festlegung
niedergeschrieben wurde*.

## Die Ausstiegsluken {#the-escape-hatches}

Wenn es Ihnen tatsächlich auf das Layout ankommt — FFI-Grenzen,
Mikrooptimierung der Cache-Lokalität, bestimmte Ausrichtung — bietet
Verum explizite Ausstiegsluken.

### Eine bestimmte Implementierung über Capability-Abschwächung anfordern {#request-a-specific-backing-via-capability-attenuation}

```verum
// Zusammenhängenden Speicher mit Wachstumsfaktor verlangen:
type PackedList<T> is List<T> with [Contiguous, GrowthFactor<2>];
```

Nun ist `PackedList<Int>` eine `List<Int>`, deren Implementierung
zusammenhängend sein und beim Wachsen verdoppeln *muss*. Der
abgeschwächte Name drückt einen stärkeren Vertrag aus; Aufrufende, die
lediglich geordneten Zugriff wünschen, akzeptieren weiterhin
`&List<T>` (Capability-Subtypisierung lässt den engeren Typ zu).

### Auf die rohe Speicherrepräsentation heruntersteigen {#drop-to-the-raw-backing-store}

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

Verwenden Sie dies, wenn Sie C-Code aufrufen müssen, der ein bestimmtes
Speicherlayout erwartet. Das `@repr(C)` macht die Layout-Entscheidung
explizit; der Typ gibt nicht vor, eine Verum-Liste zu sein.

### Eine abgestufte Referenz für Leistung verwenden {#use-a-tiered-reference-for-performance}

Das [dreistufige Referenzsystem](/de/docs/language/references) ist der
häufigste Ausstieg aus der semantischen Schicht: Stufen Sie ein
`&List<T>` auf `&checked List<T>` hoch, wenn die Escape-Analyse beweisen
kann, dass der CBGR-Zähler (Capability-basierte Generationenreferenzen)
unnötig ist, oder auf `&unsafe List<T>`, wenn Sie selbst die
Verantwortung für den Sicherheitsbeweis tragen.

## Was semantische Ehrlichkeit *nicht* ist {#what-semantic-honesty-is-not}

- Sie bedeutet nicht „erwähne nirgends Implementierungen“. Wir erwähnen
  B-Bäume, wenn der B-Baum der entscheidende Punkt ist.
- Sie bedeutet nicht „verwende überall abstrakte Protokolle“. Protokolle
  sind ein schwächerer Ausweg — eine Funktion, die *nur* über
  `Sequence` generisch ist, zahlt oft sowohl bei der Kompilierungszeit
  als auch bei der Lesbarkeit. Konkrete, semantisch ehrliche Typen sind
  der Standard; generische Protokolle sind die Verallgemeinerung.
- Sie bedeutet nicht „verbiete operationale Namen im Benutzercode“.
  Wenn Ihr Programm berechtigterweise ein `SwissTable` benötigt, nennen
  Sie es `SwissTable`. Die Regel gilt für die *öffentliche Oberfläche
  der Standardbibliothek*.

## Was wir dafür bezahlen {#what-we-pay-for}

Semantische Ehrlichkeit ist nicht kostenlos. Konkret:

- **Etwas mehr Protokollmaschinerie in der Stdlib.** `List<T>`
  implementiert `Sequence`, `RandomAccess`, `MutableSequence` und
  `FromIterator<T>`, damit Funktionen über die garantierten
  Eigenschaften generisch sein können. Das kostet etwas Komplexität in
  der Stdlib.
- **Profilgesteuertes Implementierungs-Dispatching erhöht die
  Komplexität** im Build-System. PGO-Daten müssen vorliegen. Liegen
  keine vor, wird ein sinnvoller Standard fest einkompiliert.
- **Lernkosten.** Lernende, die mit `Vec` / `HashMap` / `Option`
  vertraut sind, verbringen ein bis zwei Minuten damit, die Namen
  zuzuordnen. Danach lesen sie Verum-Programme schneller als Programme
  ihrer Ursprungssprache.

Der Tausch ist bewusst gewählt: Ein kleiner Zuwachs an Komplexität in
der Stdlib erkauft eine deutliche Verringerung von Umbrüchen im
Benutzercode über die gesamte Lebensdauer der Sprache hinweg.

## Wo die Regel sichtbar wird {#where-the-rule-shows-up}

- **Kollektionen** — [`stdlib/collections`](/de/docs/stdlib/collections).
- **Speicher** — [`stdlib/mem`](/de/docs/stdlib/mem), [Heap, Shared, Rc].
- **Text** — [`stdlib/text`](/de/docs/stdlib/text) (`Text`, nicht
  `String`).
- **Fehler** — [`stdlib/base`](/de/docs/stdlib/base) (`Maybe`, `Result`,
  kein `Option`).
- **Allokation** — [`cookbook/arenas`](/de/docs/cookbook/arenas).

## Siehe auch {#see-also}

- **[Designprinzipien](/de/docs/foundations/principles)** — Prinzip 1.
- **[Vergleiche](/de/docs/foundations/comparisons)** — wie dies neben
  Rust, Swift und Haskell aussieht.
- **[Sprachübersicht](/de/docs/language/overview)** — wo semantische
  Ehrlichkeit im Typ-Stack sitzt.
- **[`stdlib/collections`](/de/docs/stdlib/collections)** — der
  Kollektionskatalog.
