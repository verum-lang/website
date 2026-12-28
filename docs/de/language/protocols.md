---
sidebar_position: 6
title: Protokolle
description: "Verum-Dokumentation: Protokolle."
locale: "de"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/de/docs/language/protocols"
---

# Protokolle {#protocols}

Ein **Protokoll** ist Verums Schnittstellenmechanismus — eine Menge von
Methoden- und assoziierten Typ-Signaturen, die ein Typ implementieren kann.
Protokolle bilden die Brücke zwischen dem statischen Polymorphismus, den Sie
anfordern, und dem Dispatch, den der Compiler einrichtet.

## Dispatch-Formen auf einen Blick {#dispatch-forms-at-a-glance}

| Form | Syntax | Dispatch | Am besten geeignet für |
|---|---|---|---|
| **Statische generische Schranke** | `fn f<T: Display>(x: &T)` | Monomorphisiert (0 ns) | Hot Paths, Sammlungen, Zero-Overhead-Abstraktionen |
| **Existentieller Rückgabetyp** | `fn items() -> some I: Iterator<Item = Int>` | Statischer konkreter Typ hinter Protokoll verborgen | Saubere Rückgabe komplexer Iterator-/Future-Adapter |
| **Dynamisches Protokollobjekt** | `&dyn Widget`, `Heap<dyn Shape>` | Vtable-Indirektion | Heterogene Sammlungen, Plugins, Erweiterbarkeit zur Laufzeit |
| **Kontext-Protokoll** | `context type Logger is protocol { ... }` | Task-lokale DI (`using [Logger]` / `provide`) | Austauschbare Dienste (DB, Clock, Logger, HTTP) über Aufrufbäume hinweg |

## Ein Protokoll definieren {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` deklariert das Protokoll.
- Methodensignaturen verwenden `fn name(...) -> ReturnType` ohne Rumpf.
- **Assoziierte Typen** (`type Item;`) erlauben es Implementierungen,
  Parameter auf Typebene bereitzustellen.
- `Self` bezeichnet den implementierenden Typ; `Self.Item` seinen
  assoziierten Typ.

:::warning{title="protocol P { ... } allein entspricht nicht der Grammatik"}

Die Grammatik erreicht `protocol` nur über eine Typdefinition, sodass
`type P is protocol { ... };` die kanonische Sprachoberfläche darstellt.
Das Schreiben von

```verum
public protocol P {           // entspricht nicht der Grammatik
    fn f(&self) -> Int;
}
```

wird vom Parser zwar noch akzeptiert und kann innerhalb der eigenen Datei
typgeprüft werden, bloße `protocol`-Deklarationen exportieren jedoch nicht
zuverlässig über Modulimporte hinweg.

Verwenden Sie stets die Form `type P is protocol { ... };`.

:::

## Implementierung {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

Wenn ein konkreter Empfänger eine anwendbare inhärente Methode besitzt, wählt
ein Aufruf wie `g.reading()` diese Methode aus, selbst wenn ein Protokoll ein
Member mit demselben Namen definiert. Die Reihenfolge der beiden Implementierungen
beeinflusst diese Auswahl nicht. In einer generischen Funktion mit `T: Sample`
verwendet die Prüfung die von `Sample` deklarierte Signatur zur Überprüfung
von Aufrufen auf `T`.

Eine konkrete Implementierung bewahrt die deklarierten Summentypen ihrer
Parameter und Ergebnisse. Ihre Instanz- und assoziierten Methoden können
Werte desselben Summentyps austauschen. Zwei getrennte Deklarationen bleiben
verschieden, auch wenn sie dieselben Varianten mit denselben Nutzlasttypen
aufführen.

Mehrere Protokolle können dieselbe Methode für einen konkreten Empfänger erben.
Wenn sie auf eine gemeinsame Deklaration verweisen und der Empfänger eine
Implementierung besitzt, bestimmt diese Implementierung, wohin eine zurückgegebene
Referenz zeigt. Beispielsweise kann `ListIter<Int>.next()` eine Referenz in die
ursprüngliche Liste liefern. Die Liste muss lebendig bleiben, solange ihr Element
verwendet wird.

Automatische Bereinigung verwendet eine Implementierung der kanonischen
Deklaration `core.base.protocols.Drop`; qualifizierte und umbenannte Einbindungen
(`mount`) bewahren diese Identität. Ein nicht verwandtes Protokoll namens `Drop`
oder eine inhärente Methode namens `drop` registriert keine automatische Bereinigung.

## Protokollvererbung {#protocol-inheritance}

Protokolle können andere erweitern:

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Marker: Typen sind trivial kopierbar. Keine neuen Methoden.
};
```

## Standardmethoden {#default-methods}

`PartialEq` deklariert Vergleichsmethoden. `Eq` ergänzt den Reflexivitätsvertrag.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Standardmethoden — in Implementierungen überschreibbar.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

Eine Methode mit Rumpf liefert einen Standard, den Implementierungen überschreiben
können. Eine Methode ohne Rumpf ist erforderlich. Implementieren Sie `eq` in
`PartialEq` und `cmp` in `Ord`. Eine `Eq`-Implementierung muss auch `PartialEq`
erfüllen, und eine `Ord`-Implementierung muss `Eq` erfüllen. Jede Elternverpflichtung
wird mit den deklarierten Typargumenten und assoziierten Bindungen geprüft.

Innerhalb einer Standardmethode ruft `Self.number()` die empfängerfreie Methode
`number` auf, die der implementierende Typ bereitstellt. Das Protokoll kann diese
Methode selbst deklarieren oder von einem Elternprotokoll erben. Der Aufruf prüft
die angewandten Typargumente des Elternprotokolls sowie eventuell erforderliche
`using`-Kontexte. Wenn zwei Elternprotokolle unabhängige Methoden mit demselben
Namen deklarieren, ist der Aufruf mehrdeutig.

Zum Beispiel kann ein ganzzahliger Schlüssel seinen Vergleich bereitstellen und
anschließend reflexive Gleichheit deklarieren.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` verwendet den Standard-Vergleichsrumpf. Wird `eq` innerhalb der
Marker-Implementierung platziert, erzeugt dies eine Diagnose über eine fehlende
`PartialEq`-Implementierung.

## Spezialisierung {#specialisation}

Eine generische Implementierung kann eine spezifischere Überschreibung erhalten:

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // generisch
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // schneller memcpy-Pfad
        /* ... */
    }
}
```

Der Compiler führt bei jeder Übersetzung eine Kohärenzphase aus, gesteuert über
`[protocols].coherence` in `Verum.toml` (standardmäßig `strict`, mit `lenient`
und `unchecked` als weiteren Optionen). Sie prüft drei Regeln:

- **Überlappung** — zwei Implementierungen dürfen nicht ohne `@specialize` für
  dasselbe `(protocol, type)`-Paar gelten. Im Standardmodus `strict` werden
  überlappende Implementierungen mit `error<E405>` abgewiesen (und unter
  `lenient` zu Warnungen herabgestuft).
- **Opt-in** — eine überlappende Spezialisierung muss `@specialize` tragen.
- **Orphan-Regel** — eine Implementierung muss dort stehen, wo entweder das
  Protokoll oder der Typ definiert ist (derzeit als `[coherence]`-Warnung
  gemeldet; siehe [Kohärenz (Orphan-Regel)](#coherence-orphan-rule)).

Was sie **nicht** prüft, ist Vertragsäquivalenz. Nichts verifiziert, dass der
spezialisierte Rumpf dieselben Verträge wie der generische erfüllt: Eine
`@specialize`-Überschreibung, die sich anders verhält als die generische
Implementierung, wird akzeptiert — die Austauschbarkeit beider liegt in Ihrer
Verantwortung.

## Projektionen assoziierter Typen — `Self.Item` {#associated-type-projections-self-item}

Ein assoziierter Typ gehört zu dem Protokoll, das ihn deklariert. In diesem
Beispiel deklariert `Samples` den Typ `Item`. Sein Kind `Readable` verwendet
denselben Typ als Ergebnis von `read`.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

Die `where`-Klausel einer Methode verwendet den assoziierten Typ ihres
deklarierenden Protokolls. Wenn sowohl `Supplier` als auch `Sibling` für einen
konkreten Typ `Item` definieren, prüft eine `Supplier`-Methode mit
`where Self.Item: Enabled` den von `Supplier` gewählten Typ. Dieselbe Regel
gilt, wenn das Protokoll aus einem importierten Modul stammt.

Wenn eine Implementierung `S: Source` und `P: fn(&S.Item) -> Bool` deklariert,
bestimmt die `Source`-Schranke das Argument für `P`. Bei einem Typ mit
`Source.Item = Int` und `Alternate.Item = Bool` erhält das Prädikat `&Int`.
Eine Gleichheitsbedingung für assoziierte Typen kann den konkreten Typ von `S`
festlegen, bevor der Compiler das Prädikat prüft.

Eine Methode kann ein Element destrukturieren, dessen Form durch eine Gleichheit
assoziierter Typen festgelegt ist. Mit `where Self.Piece = (Int, Int)` kann eine
Methode, die ein `Self.Piece` liest, es mittels `let (left, right) = self.read();`
entpacken. Mit `where Self.Piece = Choice<Int>` kann sie gegen `Choice.Value(value)`
und `Choice.Empty` matchen. Die Feldsichtbarkeit folgt dem deklarierten Summentyp.

Eine Standardmethode kann ihr Element an eine beschränkte generische Funktion
übergeben. Bei einer als `fn identity<T: Mark>(value: T) -> T` deklarierten
Funktion nutzen sowohl `identity(value)` als auch `identity<Self.Item>(value)`
die Schranke `Self.Item: Mark` der Methode.

Eine Protokollmethode kann einen assoziierten Typ als Argument eines
eingeschränkten Records verwenden. Beispielsweise deklariert der Datenbank-`Pool`
`type Conn: Connection`. Diese Schranke erlaubt es seiner `acquire`-Methode,
`PoolHandle<Self.Conn>` innerhalb eines `Result` zurückzugeben, da `PoolHandle<C>`
`C: Connection` voraussetzt.
[Datenbank-Pool-Protokoll](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

Für `Sample<T>` setzt die `Samples`-Implementierung `Item = T`, wann immer
`T: Sensor` gilt. Dieselbe Schranke an der `Readable`-Implementierung weist nach,
dass ihre `read`-Methode den erforderlichen Typ zurückgibt. Das Entfernen dieser
Schranke lässt die Elternimplementierung unbewiesen.

Eine Implementierung muss jede anwendbare Methodensignatur, einschließlich
geerbter Signaturen, nach dem Einsetzen ihrer Protokollargumente und assoziierten
Typen bewahren. Die Wahl `Item = Bool` kann eine Methode mit Rückgabetyp
`Self.Item` nicht durch eine Methode mit Rückgabetyp `Int` erfüllen.
Empfänger-Ownership und Async-Modus müssen ebenfalls übereinstimmen.
Methodenlokale generische Namen dürfen abweichen, doch eine Implementierung darf
keine stärkeren Schranken fordern, als Aufrufer des Protokolls bereitstellen müssen.
Dies prüft Typkonformität; Verhaltensgesetze benötigen weiterhin eigene Beweise.

Bei Ganzzahl-Verfeinerungen erfordert Methodenkonformität denselben Basistyp und
eine geprüfte Implikation in beide Richtungen. Das Wiederholen von `Int{>=0}` in
getrennten Deklarationen bewahrt den Wertebereich; das Ersetzen durch `Int{>0}`
hingegen nicht. Prädikate außerhalb des unterstützten Beweisfragments benötigen
eine etablierte gemeinsame Identität, etwa denselben deklarierten Alias;
textuelle Übereinstimmung allein genügt nicht. Siehe
[automatische Implikationsprüfungen](/de/docs/language/refinement-types#automatic-implication-checks)
für unterstützte Prädikate und Ablehnungsfälle.

Eine Schranke auf einem assoziierten Typ stellt generischen Aufrufern dessen
Methoden zur Verfügung. Wenn `Source` `type Failure: Render;` und
`issue(&self) -> Self.Failure` deklariert, kann ein durch `S: Source`
beschränkter Aufrufer `sample.issue().status()` aufrufen, wenn `Render` `status`
deklariert. Die gewählte Implementierung gehört zum tatsächlichen Fehlertyp.
Eine geerbte `Source<Int>`-Schranke bewahrt zudem das `Int`-Argument von
`Render<Int>`. Wenn zwei Schranken dieselbe Methode deklarieren, ist der
unqualifizierte Aufruf mehrdeutig.

### Methodenlokale Generics unter Projektion {#method-local-generics-under-projection}

Eine Protokollmethode kann eigene Generics einführen, die sich mit den
assoziierten Typen des Protokolls in derselben Signatur kombinieren lassen:

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` stammt aus der Iterator-Implementierung. Jeder Aufruf wählt `U`.
Die Signaturprüfung bewahrt beide Gültigkeitsbereiche. Die VBC-Absenkung weist
einen Aufruf wie `self.iter.rfold(init, f)` im `Rev.fold` der Standardbibliothek
noch ab, bei dem der Empfänger über eine Protokollschranke bekannt ist und die
gewählte Methode eigene Typparameter besitzt.

### Rümpfe von Standardmethoden {#default-method-bodies}

Rümpfe von Standardmethoden werden gegen die Projektionsoberfläche geprüft,
die sie deklarieren, nicht gegen die spätere Verfeinerung des Implementierers.
Ein Standardrumpf, der `Maybe<Self.Item>` zurückgibt, wird einmal zur Zeit der
Protokolldeklaration typgeprüft und pro Implementierung neu instanziiert; der
Rumpf kann nicht von einer spezifischen `Item`-Wahl des Implementierers abhängen.

## Generische assoziierte Typen (GATs) {#generic-associated-types-gats}

Ein assoziierter Typ kann Typ- oder Wertparameter annehmen. GATs sind
standardmäßig aktiviert (`[protocols].generic_associated_types = true` in
`Verum.toml`, wofür `associated_types = true` erforderlich ist); Projekte, die
das Flag deaktivieren, weisen Deklarationen generischer assoziierter Typen ab.
Das folgende Protokoll bildet jeden Eingabetyp auf einen Ausgabetyp ab.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

Die Implementierung muss den assoziierten Typ mit **derselben Anzahl** von
Parametern binden, die das Protokoll deklariert hat. Das Binden von
`type Out = Int` gegen ein deklariertes `type Out<T>` ist ein Konformitätsfehler
(`E405`), der an der Bindung gemeldet wird.

Standards für assoziierte Typen dürfen Verfeinerungen enthalten: `type Size = Int{it > 0};`
legt das Prädikat auf den Standardtyp. Schranken nach `:` benennen Protokolle;
eine skalare Verfeinerung ist keine Protokollschranke. Eine assoziierte
Deklaration darf ihre `where`-Klausel vor oder nach dem Standard platzieren,
aber nicht an beiden Positionen.

### Schranken auf assoziierten Familien {#bounds-on-associated-families}

Bei Familien, die durch gewöhnliche Typen parametrisiert sind, prüft der
Quelltext-Checker Protokollschranken und Gleichheiten assoziierter Typen für
jedes zugelassene Argument. Eine Deklaration wie `type Rows<R>: Stream<Item = R>;`
verspricht, dass die gewählte Familie `Stream` implementiert und ihr `Item`
genau `R` ist. Eine Implementierung kann dieses Versprechen nicht durch einen
Stream von `Text` für beliebiges `R` oder durch eine bedingte Implementierung
erfüllen, die eine undeklarierte Annahme `R: Row` benötigt. Deklarieren Sie
diese Anforderung an der Protokollfamilie, wenn sie Teil der API ist. Eine
Implementierung darf diese Anforderung selbst dann nicht verschärfen, wenn die
Familie keine Ergebnisschranken hat.

Eigentümerparameter, Familienparameter und Methodenparameter haben getrennte
Gültigkeitsbereiche. Geerbte Schranken und Standards für assoziierte Typen werden
in ihren deklarierenden Gültigkeitsbereichen geprüft. Eine mögliche spezialisierte
Implementierung muss die versprochenen Gleichheiten assoziierter Typen der
Familie bewahren. Fehlende, widersprüchliche oder nicht unterstützte Evidenz
erzeugt eine Konformitätsdiagnose.

**Implementierungsgrenze:** Familien mit gewöhnlichen Typparametern behalten
getrennte Empfänger- und lokale Parameter-Gültigkeitsbereiche über die
Quelltextprüfung und VBC-Archive hinweg. Die Anwendung ersetzt die eigenen
lokalen Parameter der Implementierung, einschließlich umbenannter oder
verschatteter Parameter, ohne feste Typen im Ergebnis zu ersetzen. Neu geordnete
Empfängerparameter behalten ihre Identität. Jede Anwendung prüft ihre
Argumentanzahl und ihren deklarierten Wertebereich; Implementierungsbedingungen,
einschließlich aufrufbarer Verträge, müssen ebenfalls gelten. Geerbte Familien
behalten die tatsächlichen Argumente ihres deklarierenden Protokolls.

Archivmetadaten bewahren den Implementierungskopf sowie die lokalen Parameter
und den Ergebnisausdruck der Familie. Veröffentlichung und Import elaborieren
diese Signatur in ihrem deklarierenden Modul und prüfen Protokoll- und
Empfänger-Ownership, den deklarierten Wertebereich sowie Ergebnisschranken.
Fehlende oder inkonsistente Deklarationsevidenz wird abgewiesen. Diese Prüfungen
validieren Signaturen und Typanwendungen; die Übereinstimmung der
Laufzeitimplementierung erfordert eine gesonderte Verifikation.

Ein Wertparameter wie `type Cell<N: meta Int{>= 0}>;` indiziert das Ergebnis
durch eine bestimmte nichtnegative ganze Zahl. Definiert eine Implementierung
`Cell<M>` als `Indexed<M>`, so hat `Owner.Cell<3>` den Typ `Indexed<3>`. Ein
Aufrufer, der `Indexed<4>` verlangt, erhält eine Typunverträglichkeit. Dieselbe
Regel gilt für symbolische Indizes und für mit `meta Bool` deklarierte boolesche
Parameter. Eine Implementierung muss jeden Wert im deklarierten Wertebereich des
Protokolls akzeptieren. Der Compiler prüft diese Regeln beim Veröffentlichen einer
Bibliothek und beim Auflösen einer Anwendung aus ihrem Archiv.

Höherstufige (*higher-kinded*) Familienparameter und Lebensdauer-Familienparameter
werden weiterhin nicht unterstützt. Explizit protokollqualifizierte
Familienanwendungen und Verfeinerungen assoziierter Ergebnisse ohne geprüften
Beweis werden abgewiesen. Verweise auf geerbte Familien über `Self` innerhalb
der eigenen Deklaration eines Protokolls werden nicht vollständig unterstützt.

### Lebensdauern parametrisieren keinen GAT {#lifetimes-do-not-parameterise-a-gat}

Der Parser akzeptiert `type Item<'a>`, doch die Quelltextprüfung weist diesen
Parameter einer assoziierten Familie mit `E405` ab. Es handelt sich nicht um
eine leere Parameterliste und bietet keine Rust-artige Lebensdauerquantifizierung.
Verwenden Sie einen Typparameter für eine Familie, deren Ergebnis mit einem Typ
variiert.

## Statischer vs. dynamischer Dispatch {#static-vs-dynamic-dispatch}

Bei einem konkreten Empfänger bewahrt ein generischer Aufruf den Typ dieses
Empfängers. Ein `dyn`-Objekt lässt Aufrufer zur Laufzeit zwischen verschiedenen
Empfängertypen wählen. Gleichheiten assoziierter Typen halten die
Methodensignatur über diese Grenze hinweg sichtbar.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` prüft den Aufruf mithilfe der Schranke auf `R`. In `read_dynamic`
weiß der Aufrufer, dass `read()` ein `Int` zurückgibt, und das Objekt wählt
die implementierende Methode aus. Eine Implementierung mit `Item = Bool` kann
an keine der beiden Funktionen übergeben werden.

Wenn eine Methode `Self.Item` zurückgibt, binden Sie `Item` explizit am Objekt.
Dies gilt auch, wenn das Ergebnis die Projektion innerhalb eines Tupels oder
eines anderen Typs enthält. Ein Standard für einen assoziierten Typ stellt den
Implementierern eine Vorgabe bereit, die sie überschreiben dürfen. Eine Methode,
die den Empfängertyp `Self` selbst zurückgibt, erfordert einen konkreten Empfänger.

Eine Objektreferenz bewahrt ihre deklarierte Protokollevidenz bei generischen
Aufrufen. Ein Empfänger vom Typ `&dyn Reading<Item = Int>` kann auch an
`read_static` übergeben werden. Die Evidenz umfasst das definierende Protokoll,
seine exakten assoziierten Gleichheiten und geerbte Schranken mit ihren
deklarierten Argumenten. Der Compiler bewahrt diese Anforderungen beim Laden
einer kompilierten Bibliothek.

Positionale Protokollargumente in einer Objektannotation, wie etwa `dyn Policy<Int>`,
erzeugen derzeit `E405`. Benannte Gleichheiten assoziierter Typen, wie
`dyn Reading<Item = Int>`, beschreiben den unterstützten Vertrag für
assoziierte Typen.

Die VBC-Absenkung bewahrt die vollständige Protokollanwendung, wenn ein Empfänger
über eine deklarierte `Deref`-Implementierung oder einen Alias aufgelöst wird.
Das verborgene `Self` des Objekts bleibt an dieses Objekt gebunden; es kann kein
generischer Parameter des Aufrufers werden. Die obige Frontend-Einschränkung
gilt weiterhin. Allgemeine existenzielle Öffnung und beliebige Ergebnisse
assoziierter Typen erfordern jeweils eigene unterstützte Deklarationszeugen.

Besitzende dynamische Nutzlasten erfordern einen konkreten Laufzeit-Ressourcendeskriptor.
Der Interpreter weist einen fehlenden oder unaufgelösten Deklarationszeugen mit
`generic ownership requires a resolved declaration witness` ab.
Protokollschranken beschreiben verfügbare Operationen; sie legen weder ein
Allokationslayout noch einen Zerstörungsplan fest. Ein umschließender Träger
muss seinen eigenen deklarierten Ressourcenvertrag bewahren. Ausgeliehene
Objekt-Methodenaufrufe, einschließlich Methoden, die einen gebundenen assoziierten
Typ zurückgeben, werden über VBC ausgeführt und behalten ihren Vertrag nach der
Serialisierung.

Ein besitzendes `Heap<dyn P>` behält den von `Heap.new` verwendeten konkreten Typ.
Wenn der Eigentümer den Gültigkeitsbereich verlässt, führen Interpreter und
nativer Code den Destruktor für diesen konkreten Wert aus, einschließlich seiner
besessenen Felder. Die Übergabe des Heaps an eine andere Funktion überträgt
denselben Eigentümer.

### Veränderliche dynamische Referenzen {#mutable-dynamic-references}

Eine direkte veränderliche dynamische Referenz unterstützt Methoden, die mit
`&mut self` deklariert sind. Die ausgewählte Implementierung arbeitet auf dem
Speicher des konkreten Empfängers. Eine Methode wie
`fn measure(&mut self, q: &Quota) -> Int64` kann den Empfänger aktualisieren und
`q.amount` aus dem bei jedem Aufruf übergebenen Record lesen. Eine veränderliche
Objektreferenz kann ebenfalls an einen generischen `&mut T`-Parameter
weitergeleitet werden, dessen Schranke die aufgerufenen Methoden deklariert.

Veränderliche Referenzen auf nominale Container behalten ihre exakten
Typargumente. Für einen Record `type Carrier<T> is { value: T };` kann ein
`&mut Carrier<Counter>` nicht zu einem `&mut Carrier<dyn Reading<Item = Int>>`
werden. Eine solche Referenz würde erlauben, den gespeicherten `Counter` durch
eine andere Implementierung zu ersetzen. Aliase, explizite Casts und
Funktionswert-Konversionen bewahren diese Regel. Sie gilt für verwaltete,
geprüfte und unsichere Referenzstufen.

Das Kopieren ganzer Werte über eine typgelöschte Referenz weist noch eine
ungelöste Einschränkung bei der Speicherprüfung auf. Eine generische Funktion,
die `*destination = *source` zuweist, kann unabhängig gelöschte Empfänger
akzeptieren, deren konkrete Typen sich unterscheiden. Methoden-Dispatch-Prüfungen
und Container-Invarianz weisen nicht die Korrektheit dieser Operation nach.
Behalten Sie den konkreten Zieltyp bei, wenn Sie einen ganzen Wert über eine
Referenz kopieren oder ersetzen.

## Negative Schranken {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

Lesart: „`T` muss `Send` sein, darf aber _nicht_ `Sync` sein.“ Nützlich für
APIs mit genau einem Eigentümer pro Thread.

## Kontextprotokolle {#context-protocols}

Ein Protokoll kann als Kontext deklariert werden:

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

Kontextprotokolle können sowohl von Funktionen **angefordert** (`using [Logger]`)
als auch von Typen **implementiert** werden, die als Logger-Backends dienen.
Siehe **[Kontextsystem](/de/docs/language/context-system)**.

## Kohärenz (Orphan-Regel) {#coherence-orphan-rule}

Eine Implementierung `implement P for T` ist nur dann kohärent, wenn entweder:
- Das Cog, das die Implementierung bereitstellt, das Protokoll `P` definiert, oder
- das Cog, das die Implementierung bereitstellt, den Typ `T` definiert.

Wenn zwei Cogs beide ein `implement P for T` bereitstellen, bleiben
nachgelagerte Aufrufe mehrdeutig — genau dies soll die Regel verhindern.

Überlappende Implementierungen desselben Protokolls für denselben konkreten Typ
ohne `@specialize` werden im Standardmodus `strict` mit `error<E405>`
abgewiesen. Eine nicht überlappende verwaiste (*Orphan-*)Implementierung gibt
derzeit eine `[coherence]`-Warnung aus, die die beteiligten Cogs nennt und
einen Newtype-Wrapper vorschlägt:

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

Schreiben Sie Code so, als wäre die Orphan-Regel strikt durchgesetzt — der
Newtype-Wrapper ist die portable Form.

## Marker-Protokolle {#marker-protocols}

Protokolle ohne Methoden, die dem Typprüfer eine Tatsache mitteilen. Aus
`core/base/protocols.vr`:

```verum
type Send  is protocol {};                  // sicher über Threads hinweg bewegbar
type Sync  is protocol {};                  // sicher zwischen Threads teilbar
type Copy  is protocol extends Clone {};    // triviale Kopiersemantik
type Sized is protocol {};                  // statisch bemessene Größe
type Unpin is protocol {};                  // im gepinnten Zustand bewegbar
```

Der Compiler leitet diese automatisch ab, wo er sie beweisen kann; Sie können sie
mit `!Send`, `!Sync` usw. abwählen.
