---
sidebar_position: 8
title: Funktionen
description: "Verum-Dokumentation: Funktionen."
locale: "de"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/de/docs/language/functions"
---

# Funktionen {#functions}

## Schnellstart {#quick-start}

Kombinieren Sie eine `pure fn`, einen Funktionsparameter höherer Ordnung
(`fn(Int) -> Int`) und die Aktualisierung eines `&mut`-Parameters in einem
ausführbaren Beispiel:

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## Aufbau {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

Von außen nach innen:

- `public` – Sichtbarkeit; `pub` wird ebenfalls akzeptiert.
- `async` – erlaubt asynchrone Operationen; der Aufruf läuft eager (sofort)
  und gibt sein deklariertes Ergebnis zurück.
- `fn` – Funktionsdeklaration.
- `callback: async fn(&mut Int) -> Int` – ein aufrufbarer Parameter mit
  einem expliziten asynchronen Vertrag.
- `counter: &mut Int` – ein veränderlicher Referenzparameter.
- `-> Int` – der Ergebnistyp, ohne impliziten Future-Wrapper.
- `{ ... }` – der Rumpf; sein letzter Ausdruck liefert das Ergebnis.

Generische Parameter, `using [...]`-Kontextanforderungen, typisierte
Fehlergrenzen sowie Vor- oder Nachbedingungen sind separate
Signaturbestandteile. Kontexte stellen Laufzeitabhängigkeiten bereit;
Berechnungseigenschaften beschreiben aus dem Rumpf inferierte
Operationen. Eine aufrufbare Annotation begründet keine Reinheit.
Siehe [Kontextinjektion](./context-system.md),
[Fehlerbehandlung](./error-handling.md) und
[Async und Nebenläufigkeit](./async-concurrency.md).

## Funktionsmodifikatoren {#function-modifiers}

Sichtbarkeit steht vor den Funktionsmodifikatoren (`visibility` und
`function_modifiers` sind in `verum.ebnf` getrennte Produktionen).
Sichtbarkeitsformen sind `public` (oder Kurzform `pub`), `public(cog)`,
`public(super)`, `public(in path)`, `internal` (derzeit auf das
definierende Modul beschränkt), `protected` und `private` (Standard, wenn
weggelassen).

Die Reihenfolge ist entscheidend für `function_modifiers`:

| Modifikator | Bedeutung | Impliziert |
|-------------|-----------|------------|
| `pure` | verlangt eine Prüfung der inferierten Berechnungseigenschaften | keine Kontextklausel-Erweiterung; siehe Einschränkungen unten |
| `meta` / `meta(N)` | zur Kompilierzeit auf Stufe N ausführbar | `pure`; darf in `using` nur Meta-Kontexte verwenden |
| `async` | wird eager ausgeführt und gibt das deklarierte Ergebnis zurück | verwenden Sie `spawn` für einen separaten Task; explizite Futures haben ihren eigenen Polling-Vertrag |
| `cofix` | koinduktiver Fixpunkt (korekursiv) | muss eine Produktivitätsprüfung erfüllen |
| `unsafe` | darf ungeprüfte Operationen ausführen | Aufrufer benötigen einen `unsafe { ... }`-Block |

Modifikatoren und Kontextanforderungen drücken unterschiedliche
Verträge aus. Insbesondere verlangt `async` keine Reinheit, und
`using [...]` deklariert Laufzeitabhängigkeiten statt einer Menge von
Berechnungseigenschaften.

### Vorlage für die Signaturreihenfolge {#signature-order-template}

Jede Verum-Funktionssignatur folgt einer einheitlichen kanonischen Klauselreihenfolge (`grammar/verum.ebnf`):

```verum
@verify(formal)                                 // 1. attributes
public                                          // 2. visibility (public | pub | public(cog) | ...)
pure async unsafe                               // 3. modifiers (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. runtime DI contexts
    where T: Display                            // 6. generic bounds
    requires items.len() > 0                    // 7. preconditions
    ensures result >= 0                         // 8. postconditions
{
    items.len()
}
```

### Reinheit und Berechnungseigenschaften {#purity-and-computational-properties}

`pure fn` prüft die Berechnungsanforderungen seines Rumpfes und der
von ihm aufgerufenen Aufrufbaren. Seine Eigenschaftsregel schließt
`IO`, `Async`, `Mutates`, `ReadsExternal`, `WritesExternal`, `FFI` und
`Spawns` aus. Sie erlaubt `Fallible`, `Divergent` und `Allocates`:
Reinheit garantiert weder Terminierung noch Fehlerfreiheit.
Ressourcenspezifische Eigenschaftsvarianten werden nicht alle von dieser
Ausschlussregel erfasst; siehe die
[Implementierung der Eigenschaftsanforderungen](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs).

Eine reine Funktion kann ein Feld eines ihr gehörenden Records
aktualisieren. Das Zuweisen an dasselbe Feld über eine veränderliche
Referenz verändert den Record des Aufrufers und trägt `Mutates` bei.
Impliziter Feldzugriff über `DerefMut` folgt derselben Regel. Das Lesen
des Feldes bewahrt die `pure`-Schranke.

Standardargumentausdrücke und `requires`/`ensures`-Klauseln tragen
ebenfalls zur geprüften Funktionsschranke bei. Unbekannte Operationen in
diesen Ausdrücken bleiben durch weiterleitende Wrapper hindurch
unbekannt.

Eine rekursive Funktion kann eine synchrone Callback-Anforderung
erfüllen, wenn der Compiler jeden erreichbaren Aufruf verfolgen und eine
Unterbrechung (Suspension) ausschließen kann. Dies gilt auch für
wechselseitig rekursive Funktionen in verschiedenen Modulen. Ein
erreichbarer asynchroner oder unaufgelöster Aufruf lässt die Schranke
offen. Eine synchrone rekursive Funktion kann dennoch unbegrenzt
weiterlaufen.

Aufrufanforderungen stammen vom Typ des ausgewählten Aufrufbaren. Ein
bekannter Rumpf-Footprint oder eine deklarierte Einschränkung kann die
erforderliche Eigenschaft begründen; fehlende Informationen können keine
Reinheit begründen. Insbesondere verspricht weder `fn(A) -> B` noch
`async fn(A) -> B` für sich allein einen reinen Callback.

Ein Parameter vom Typ `pure fn(A) -> B` erfordert einen synchronen
Callback, dessen Operationen die `pure`-Schranke erfüllen. Dieselbe
Schranke gilt für einen lokal quantifizierten Callback wie
`pure fn<T>(T) -> T`.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

Der Aufruf einer ausgeliehenen reinen Funktion prüft deren Aufruf. Die
Übernahme der Eigentümerschaft erfordert zusätzlich die Berücksichtigung
der Bereinigung ihrer Captures. In einem Typindex behält ein
kontextfreier reiner Callback, der auf stabile Eingaben angewendet wird,
die Identität des Callbacks und die Reihenfolge seiner Argumente.
Beispielsweise erfordert die Rückgabe von `p: C.at(f(x))` als
`C.at(g(x))` den Nachweis, dass die Indexwerte übereinstimmen.

Ein Closure oder eine benannte Funktion kann einen synchronen
Callback-Parameter erfüllen, wenn seine konkreten Quellmethoden andere
synchrone Operationen aufrufen. Wenn der Rumpf über einen eigenen Wert
iteriert, folgt der Prüfer den ausgewählten Methoden `into_iter` und
`next` und prüft die Bereinigung des Cursors und seiner Elemente. Eine
Funktion oder ein Closure gibt per Wert übergebene Parameter, die es
noch besitzt, bei der Rückkehr frei. Die Rückgabe eines gesamten
Parameters überträgt die Eigentümerschaft an den Aufrufer. Ein Callback
kann die einzigen Felder zweier affiner Records an eine synchrone
Funktion übergeben. Beispielsweise konsumiert in
`sink(left.take(), right.take())` jedes `take` seinen Record und gibt
sein Feld zurück. Besitzt ein Record einen eigenen Destruktor oder lässt
eine vorzeitige Rückgabe ihn unkonsumiert, zählt seine Bereinigung
weiterhin zur Schranke des Callbacks.
Ein Record-Konstruktor, der eine Kopie eines Callbacks speichert, hält
dessen Captures im zurückgegebenen Record am Leben. Ein Eingabe-Record
mit eigenem `Drop` kann diesen Destruktor weiterhin ausführen, wenn die
ursprüngliche Kopie den Gültigkeitsbereich verlässt. Eine unbekannte
Operation in einem dieser Pfade lässt die Callback-Schranke offen.
Beispielsweise kann ein Callback einen `Text` mit `parse_int()` parsen,
den Erfolgswert mit `Result.map` transformieren und den Fehler mit
`Result.map_err` umwandeln. Beide Transformationen müssen ihre
deklarierten synchronen Callback-Typen erfüllen. Das Übergeben einer
asynchronen Transformation schlägt beim Aufruf fehl, der sie erfordert.

Dieselbe Regel gilt für `@intrinsic(...)`: Das Prüfen seiner Operanden
begründet nicht die Berechnungseigenschaften der Operation. Ohne
bekannten Operationsvertrag behält der Prüfer einen uneingeschränkten
Footprint bei und lehnt es ab, ihn als Reinheitsnachweis zu verwenden.
Operationen, die auf Konstanten abgesenkt werden, erhalten ihren
`pure`-Vertrag aus der kanonischen VBC-Registry; dies verleiht
Laufzeitoperationen oder ihren Argumenten keine Reinheit. Geprüfte
skalare Addition, Subtraktion, Multiplikation und vorzeichenbehaftete
Division besitzen eine Wertkonstruktionsschranke: Sie können ihr
`Maybe`-Ergebnis allokieren und bei der Allokation fehlschlagen, rufen
aber keinen Benutzercode auf und greifen nicht auf externen Zustand zu.
Arithmetischer Überlauf wird durch `Maybe.None` dargestellt. Diese
Schranke gilt auch für ausgewählte Datenkonstruktoren, unabhängig von
den Anforderungen ihrer Argumente. Anweisungen, die durch
`@cfg`-Prädikate des Kompilierungsziels ausgeschlossen sind, tragen
keine Eigenschaften bei.

Eine rumpflose Intrinsik-Deklaration erbt nur die Schranke, die durch
ihre ausgewählte VBC-Absenkung festgelegt ist, einschließlich über
importierte Aliase. Eine Intrinsik-Annotation auf einem Quellrumpf
ersetzt nicht die Prüfung dieses Rumpfes. Eine synchrone Schranke
schließt Suspension aus; sie begründet keine Reinheit und entfernt
nicht die Anforderungen von Argumentausdrücken. Unklassifizierte
Operationen bleiben uneingeschränkt.

Byte-Länge und Byte-Ansichten von `Text`, Slice-Länge sowie eingebaute
Slice-/Array-Zeigeransichten haben eine Wertkonstruktionsschranke. Sie
lesen die übergebene Eingabe und können allokieren oder fehlschlagen;
ihre Operandenberechnungen behalten ihre eigenen Anforderungen.

Ein reiner Referenz-Wrapper kann die Schranke einer Intrinsik bewahren,
bevor sein vollständiger Rumpf geprüft wird, wenn er deklarierte
Parameter direkt an diese ausgewählte Operation weiterleitet. Generische
Parameter müssen zur Deklaration gehören, Argumenttypen müssen exakt
übereinstimmen, und jede skalare Konvertierung muss die gewöhnliche
Cast-Prüfung bestehen. Zusätzliche ausführbare Arbeit, versteckte
Eingaben oder eine unbewiesene Konvertierung erben diesen Nachweis
nicht.

Nachdem ein Methodenrumpf geprüft wurde, bleibt seine inferierte
Schranke für direkte Aufrufe und die Verwendung als Funktionswert an
dieser Methode haften. Eine andere Methode mit demselben Namen kann
diesen Nachweis nicht liefern.

Haben ein Record-Feld und eine Instanzmethode denselben Namen, liest ein
Member-Ausdruck das Feld. Andernfalls behält eine ausgewählte Methode wie
`counter.read` den konkreten Empfängertyp, wenn sie zu einem Aufrufbaren
wird. Ihre gewöhnlichen Parameter, ihr Ergebnis und ihre Async-Schranke
gelten weiterhin. Beispielsweise kann eine Methode
`async fn read(&self, n: Int) -> Int` als `async fn(Int) -> Int`
gespeichert werden. Ein Konsument, der `fn(Int) -> Int` verlangt, lehnt
sie ab. Eine importierte `pure fn`-Signatur liefert eine synchrone
Schranke, selbst wenn ihr Implementierungsrumpf nicht verfügbar ist.

Inferierte Eigenschaftsinformationen können für Vorwärtsaufrufe und
importierte Deklarationen nicht verfügbar sein. Ein Aufruf ohne
ausreichenden Nachweis kann daher innerhalb einer reinen Funktion
abgelehnt werden, selbst wenn seine Implementierung rein ist. Es gibt
keine allgemeine Garantie für eine von der Deklarationsreihenfolge
unabhängige Eigenschaftsinferenz oder einen vollständigen
Eigenschaftstransport durch kompilierte Bibliotheken.

Kontextanforderungen sind davon getrennt. `using [C]` deklariert eine
Laufzeitabhängigkeit und ist in einer reinen Funktion unzulässig.
`using [!C]` ist keine Reinheitsannotation, und der Ausschluss einer
Kontextnutzung aus dem Rumpf wird nicht vollständig erzwungen.
Berechnungseigenschaften wie `IO` sind keine implizit verfügbaren
Kontextdeklarationen. Siehe [Kontextinjektion](./context-system.md) für
die unterstützten Kontextprüfungen.

## Parameter {#parameters}

Parametermuster, nicht nur Namen:

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

Der Empfängerparameter verwendet die speziellen Formen:

```verum
fn method(&self) { ... }               // unveränderliche Ausleihe
fn mutate(&mut self) { ... }           // veränderliche Ausleihe
fn consume(self) { ... }               // per Wert
fn read_checked(&checked self) { ... } // nachweislich sichere Ausleihe
```


Bei einer sicheren synchronen Funktion begrenzt `@noescape` auf einem
benannten `&T`- oder `&mut T`-Parameter die Ausleihe auf den Aufruf. Die
Implementierung kann den Referenten lesen und ihn über eine
veränderliche Referenz modifizieren. Das Zurückgeben der Ausleihe, das
Speichern in einem überlebenden Objekt oder das Einfangen in einem
zurückgegebenen Closure ist ein Lebensdauerfehler. Eine bereits im
Referenten gespeicherte Referenz behält beim Kopieren ihre eigene
Lebensdauer.

Ein `move`-Closure kann einen Record besitzen und ihn bei jedem Aufruf
an eine bereichsgebundene Funktion übergeben. Kopiert diese Funktion eine
geteilte Referenz aus dem Record in ihr Ergebnis, leiht das Ergebnis den
ursprünglichen Referenten aus. Eine Referenz auf das eigene Feld des
Captures bleibt innerhalb des Aufrufs.

Dasselbe Attribut auf `&self` oder `&mut self` begrenzt die Ausleihe des
Empfängers auf den Aufruf. Eine Methode kann eine zuvor im Empfänger
gespeicherte Referenz zurückgeben, wenn ihr Referent lange genug lebt.
Das Ausleihen des eigenen Speichers des Empfängers und Zurückgeben
dieser Ausleihe ist ein Lebensdauerfehler.
Eine Methode wie `pair.exchange(first, last)` kann beide vorherigen
Werte zurückgeben und zwei neue Referenzen speichern. Jeder neue
Referent muss am Leben bleiben, solange der Aufrufer die entsprechende
gespeicherte Referenz verwendet.

Eine Protokollimplementierung erbt diese Anforderung an der Empfänger-
oder Argumentposition, einschließlich dann, wenn die Implementierung
einen anderen Parameternamen verwendet. Aufrufer können einen lokalen
Puffer entweder über eine generische Protokollschranke oder über einen
dynamischen Protokollempfänger übergeben.

### Standardparameterwerte {#default-parameter-values}

Nachgestellte Parameter können Standardwert-Ausdrücke deklarieren, die immer
dann ausgewertet werden, wenn ein Aufruf diese Argumente weglässt:

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // wertet zu 42 aus und nutzt das `seed` des deklarierenden Moduls
}
```

Die Auswertung von Standardargumenten setzt vier Kompilierzeit-Verträge durch:

- **Lexikalische Bereichsisolation.** Ein weggelassener Standardausdruck wird
  im lexikalischen Gültigkeitsbereich seines deklarierenden Moduls ausgewertet
  (und löst dessen Konstanten, Hilfsfunktionen, Typen und Empfängerbereich auf).
  Er fängt niemals lokale Variablen des Aufrufers, Bindungen des
  Aufrufermoduls, Rückgabetyp-Hinweise des Aufrufers oder generische Bindungen
  des Aufrufers ein.
- **Ablehnung von Zyklen und übermäßiger Tiefe.** Direkte und wechselseitige
  zyklische Standardargument-Ketten werden zur Kompilierzeit abgelehnt, und
  verschachtelte Standardargument-Elaboration ist auf eine maximale
  Verschachtelungstiefe von 8 begrenzt.
- **Deklarierte skalare Träger.** Serialisierte literale Standardwerte werden
  gegen den deklarierten semantischen skalaren Träger des Parameters validiert
  und nicht gegen einen gelöschten Zeiger-ABI-Slot oder einen textuellen
  Typhinweis. Zeigerbreite Ganzzahl-Aliase (`USize`, `UIntSize`, `usize`,
  `ISize`, `IntSize`, `isize` sowie transparente Typ-Aliase darüber) behalten
  ihre Vorzeichenbehaftung und den vollständigen 64-Bit-Wertebereich
  (`0..=18446744073709551615` für `USize`;
  `-9223372036854775808..=9223372036854775807` für `ISize`). Suffixe von
  Ganzzahlliteralen müssen zum deklarierten Träger passen; Literale außerhalb
  des Wertebereichs, nicht passende Suffixe sowie skalare literale
  Standardwerte auf rohen Zeigern oder unsicheren Referenzen (`*const T`,
  `*mut T`, `&unsafe T`) werden abgelehnt.
- **Aus Archiven importierte Standardwerte.** Skalare literale Standardwerte
  werden in Modulmetadaten serialisiert und über kompilierte Archivgrenzen
  hinweg mit vollständiger Trägerprüfung wiedergegeben. Nicht-literale
  Standardausdrücke hängen von ihrem definierenden lexikalischen
  Gültigkeitsbereich ab und werden mit einer expliziten Diagnose abgelehnt,
  wenn sie bei einem Aufruf einer aus einem Archiv importierten Funktion
  weggelassen werden, anstatt stillschweigend fehlzuschlagen oder einen
  Stelligkeitsfehler (Arity-Fehler) zu melden.

### Namen in Funktionstypen {#names-in-function-types}

Eine benannte Eingabe in einem Funktionstyp kann in späteren
Eingabetypen und im Ergebnis auftreten. Jeder Aufruf setzt seine
Argumente in der Reihenfolge ihrer Übergabe ein. Hier wird das Ergebnis
durch die beiden an `op` übergebenen Werte indiziert.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

Eine kontextfreie `pure fn`-Deklaration kann einen Index liefern.
Beispielsweise wählen `difference(left, right)` und
`difference(right, left)` unterschiedliche Indizes aus. Ein Import-Alias
bewahrt die Identität der ursprünglichen Funktion.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

Ein verschachtelter Funktionstyp kann eine äußere Eingabe verwenden.
Eine innere Eingabe mit demselben Namen verdeckt sie. Ein innerhalb einer
Verfeinerung wie `Int where |x| true` eingeführter Name ist lokal zu
seinem Prädikat.

## Rückgabe {#return}

Der letzte Ausdruck im Rumpf ist der Rückgabewert. `return expr;` ist
ein Kontrollflussoperator für die vorzeitige Rückgabe.

Eine weggelassene Rückgabeannotation kann aus dem Funktionsrumpf
inferiert werden. Verwenden Sie an einer öffentlichen Schnittstelle einen
expliziten Rückgabetyp; eine Funktion, die keinen Wert zurückgibt, hat
den Typ `()`.

Eine generische Funktion kann das Ergebnis einer ausgeliehenen Methode
auf einem Parameter zurückgeben, den sie besitzt. In diesem Beispiel wird
der Cursor konsumiert, wenn `take_first` zurückkehrt. Die ausgewählte
`next`-Implementierung bestimmt, ob ihr Element den Cursor überleben
kann.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

Ein Cursor, der eine ganze Zahl liefert, kann sie per Wert zurückgeben.
Ein Cursor, der eine geteilte Referenz aus einem Feld kopiert, kann diese
Referenz so lange zurückgeben, wie ihr ursprüngliches Ziel lebt. Die
Rückgabe einer Referenz auf eine im Cursor gespeicherte ganze Zahl
erzeugt `E312`, weil der Speicher des Cursors bei der Rückkehr endet.
Dieselbe Prüfung gilt durch eine weiterleitende Funktion hindurch und
über eine importierte Deklaration.

Ein Worker kann eine Referenz auf Daten im Besitz des Aufrufers über
einen ausstehenden Poll hinweg behalten. Beispielsweise kann ein Wrapper
`self.work.read(&mut self.clock)` aufrufen und den Worker an den
Aufrufer zurückgeben. Speichert das ausgewählte `read` eine Referenz auf
die Uhr des Wrappers im zurückgegebenen Worker, erzeugt der Aufruf
`E312`, da die Uhr zusammen mit dem Wrapper zerstört wird. Dieselbe
Prüfung gilt, wenn der Aufrufer die Implementierung aus einem Archiv
importiert.

Dieselbe Regel gilt, wenn eine Funktion einen Worker aus einem
veränderlichen `Maybe<F>`-Slot entnimmt. Sie kann den Worker bei
`Pending` zurücklegen und beim nächsten Poll ein Ergebnis aus den Daten
des Aufrufers lesen. Das Speichern einer Referenz auf den temporären
Kontext des Polls im Worker erzeugt `E312`, selbst wenn die Funktion nur
einen booleschen Wert zurückgibt.

Eine statische Methode kann dieselbe Art von Ergebnis zurückgeben.
Beispielsweise kann eine Implementierung von `Source<T>`
`origin<I: Feed<Item = T>>(input: I) -> T` deklarieren. Kopiert die
ausgewählte `read`-Methode eine bestehende Referenz aus `input`, gibt
`Source<&Int>.origin(input)` eine Referenz auf die ursprüngliche ganze
Zahl zurück. Diese ganze Zahl muss das Ergebnis überleben. Dieselbe
Anforderung gilt, wenn `origin` `input` an einen generischen Helfer
weiterleitet, der `read` aufruft.

Ein Tupel kann das Methodenergebnis zusammen mit seiner ursprünglichen
Eingabe transportieren. Hier gibt `pair(73)` `(73, 73)` zurück. Bei
einem Record mit einem Feld für eine geteilte Referenz darf das
ausgewählte `clone` die bestehende Referenz des Feldes kopieren, wenn
deren Ziel das zurückgegebene Paar überlebt.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

Ein deklariertes `List<T>`-Ergebnis unterstützt das Kopieren direkt
erzeugter gepackter numerischer Arrays in eine neue wachsende Liste,
vorbehaltlich der
[Einschränkungen bei der Array-Rückgabe](./types.md#returning-an-array-as-a-list).
Dies gilt an der eigenen Rückgabegrenze der Funktion oder des Closures.

Die Fehlerweitergabe mit `?` verwendet die nächstgelegene Rückgabegrenze
einer Funktion oder eines Closures, sofern kein `try` in demselben
Aufrufbaren den Fehler abfängt. Erwartete Typen für Record-Felder,
Argumente und annotierte lokale Variablen ersetzen nicht den
Rückgabetyp des Aufrufbaren. Siehe
[Fehlerweitergabe](/de/docs/language/error-handling).

## Generatorfunktionen {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**Eine Generatorfunktion deklariert den Typ, den sie LIEFERT (`yield`), nicht den Typ, den sie zurückgibt.**
`fn* fibonacci() -> Int` ist eine Funktion, deren Aufrufer einen
`Iterator<Item = Int>` erhalten; das `-> Int` beschreibt ein einzelnes
`yield`. Wer `-> Iterator<Int>` schreibt, sagt damit, dass die Generatorfunktion
ganze Iteratoren liefert.

- `fn*` – synchroner Generator; deklarieren Sie `-> T`, Aufrufer
  erhalten `Iterator<Item = T>`.
- `async fn*` – asynchroner Generator; deklarieren Sie `-> T`, Aufrufer
  erhalten `AsyncIterator<Item = T>`, was ein `Stream<T>` ist.

`grammar/verum.ebnf` formuliert die Regel bei der Produktion `yield`
(`fn* range(n: Int) -> Int`), und die Standardbibliothek schreibt es
genauso: `core/shell/command.vr` deklariert
`async fn* stream_lines(&self) -> Result<Text, ShellError>` und liefert
jeweils ein Ergebnis auf einmal.

## Schleifeninvarianten und Abnahmemaße {#loop-invariants-and-decreases}

Schleifen innerhalb verifizierter Funktionen nehmen zwei Klauseln an:

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` – muss beim Eintritt und nach jeder Iteration gelten.
- `decreases` – ein wohlfundiertes Maß, das in jeder Iteration streng
  abnimmt. Beweist Terminierung.

## Verträge {#contracts}

### `requires` – Vorbedingungen {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Mehrere Vorbedingungen können auf einer einzigen `requires`-Klausel durch
Komma getrennt oder durch Wiederholen des Schlüsselworts `requires` auf
eigenen Zeilen konjunktiv verbunden werden.

### `ensures` – Nachbedingungen {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Mehrere Nachbedingungen können entweder durch Komma getrennt in einer
einzigen `ensures`-Klausel oder durch Wiederholen des Schlüsselworts
`ensures` geschrieben werden; für Nachbedingungen wird auch
`where ensures <expr>` akzeptiert (`where requires` lässt sich nicht
parsen). `result` bezieht sich auf den Rückgabewert. Siehe
**[Verifikation → Verträge](/de/docs/verification/contracts)** für die
vollständige Klausel-Grammatik.

### `old(expr)` in Nachbedingungen {#old-expr-in-postconditions}

`old(expr)` erfasst den Wert von `expr` beim Eintritt in die Funktion –
nützlich für „Delta“-Verträge:

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` – Schleifenverträge {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // gilt in jeder Iteration
        decreases hi - lo                             // streng abnehmend → Terminierung
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

Die `invariant` muss in Konjunktion mit der Negation der
Schleifenbedingung die Nachbedingung implizieren. Der
`decreases`-Ausdruck muss ein nicht-negativer, wohlfundierter Wert sein,
der in jeder Iteration streng abnimmt – er beweist, dass die Schleife
terminiert.

### Wie Verträge entladen werden {#how-contracts-are-discharged}

1. `requires`- / `ensures`-Klauseln erzeugen SMT-Verpflichtungen in
   **Phase 3a** (Verträge) und **Phase 4** (semantische Analyse).
2. `invariant + decreases` erzeugen schleifenlokale Verpflichtungen in
   Phase 4.
3. Jede Verpflichtung wird entsprechend der `@verify(...)`-Strategie der
   Funktion an einen einzelnen Solver-Adapter oder das Portfolio
   weitergeleitet.
4. Ergebnisse werden anhand eines SMT-LIB-Fingerabdrucks zwischengespeichert
   und über inkrementelle Builds hinweg wiederverwendet.

Siehe **[Verifikation → Verträge](/de/docs/verification/contracts)** für
die vollständige Semantik und
**[Kochbuch → Verifikation hinzufügen](/de/docs/cookbook/adding-verification)**
für eine geführte Schritt-für-Schritt-Anleitung.

## Fehlerbehandlung {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` propagiert ein `Result.Err` oder `Maybe.None` über die
  Rückgabekonvertierung des Aufrufbaren oder seinen lokalen `try`-Handler.
- `throw E` konstruiert und propagiert einen Fehler. Außerhalb eines
  `try ... recover`-Blocks gibt die Verwendung von `throw` in einer Funktion
  ohne passende `throws(...)`-Klausel eine Compiler-Warnung aus (deklarieren
  Sie `throws(...)` in der Signatur oder behandeln Sie den Fehler in
  `try ... recover`).

## Closures {#closures}

Ein gewöhnlicher Wert vom Typ `fn(T) -> U` kann eine benannte Funktion
oder ein Closure mit einer geteilten Umgebung repräsentieren. Ein
Closure verwendet `|parameters| expression`; schreiben Sie
`|| expression`, wenn es keine Parameter gibt.

Ein aufrufbarer Vertrag liefert die Typen weggelassener
Closure-Parameter. Wenn Sie einen Parameter annotieren, muss er jede
Eingabe akzeptieren, die der Aufrufer übergeben kann. Beispielsweise
kann ein Closure, das `Bool` entgegennimmt, keinen Parameter vom Typ
`fn(Int) -> Int` ausfüllen. Dieselbe Regel gilt für `fn<A>(A) -> A` für
jede Wahl von `A`.

Ein Cast zu einem Funktionstyp erfordert ein Aufrufbares mit einer
kompatiblen Signatur. Eine ganze Zahl oder ein roher Zeiger kann keinen
Callback liefern, auch nicht innerhalb von `unsafe`.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

Diese Funktion gibt `7` zurück. Die Closure-Erzeugung prüft den
ursprünglichen Deklarationstyp jedes eingefangenen Werts. Eigene
Captures müssen uneingeschränkt verwendbar sein: Eine affine oder lineare
Ressource kann nicht in ein gewöhnliches geteiltes Aufrufbares eingehen.
Fehlender Typnachweis ist eine Ablehnung, keine Erlaubnis zum Kopieren.
Parameter- und Ergebnistypen einer Funktion beschreiben nicht die
Eigentümerschaft ihrer Umgebung.

Im Interpreter besitzt ein unveränderliches Capture eine Kopie, die nach
den gewöhnlichen Wertkopierregeln des eingefangenen Typs erstellt wurde.
Das Kopieren des resultierenden Aufrufbaren behält dieselbe Umgebung bei.
Seine eingefangenen Werte werden zerstört, sobald der letzte Eigentümer
des Aufrufbaren freigegeben wird. Das Binden eines aus einem Record-Feld
gelesenen Aufrufbaren behält ebenfalls einen Eigentümer; das Beenden
dieser Bindung macht das Aufrufbare des Records nicht ungültig.

Eine generische Funktion kann ein Closure zurückgeben, das eine
übergebene Funktion aufruft. Gibt diese Funktion eine Kopie einer
eingefangenen geteilten Referenz zurück, zeigt die zurückgegebene
Referenz weiterhin auf den ursprünglichen Wert. In diesem Beispiel gibt
`later(4)` eine Referenz auf `value` zurück, und `probe_reference()`
liest `73`.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

Der ursprüngliche Wert muss bis zur letzten Verwendung der Referenz
leben. Leiht die übergebene Funktion ein Feld ihres eigenen eingefangenen
Empfängers aus, muss dieser Empfänger ebenfalls am Leben bleiben,
solange das Ergebnis verwendet wird.

Reine Callbacks unterliegen denselben Speicheranforderungen, wenn ein
zurückgegebenes Closure sie aufruft. Die Eingabeschranke `A: Copy`
ermöglicht es jedem Aufruf, sein Argument an den ersten Callback zu
übergeben und das ursprüngliche Argument synchron freizugeben.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

Bei Verdopplung gefolgt von Addition von drei bildet die Komposition
20 auf 43 ab. Das Umkehren der Callbacks bildet 20 auf 46 und 11 auf 28
ab. Kann ein generischer Callback eine Referenz in seinen eigenen
eingefangenen Speicher zurückgeben, muss der Aufrufer sicherstellen, dass
die Referenz gültig bleibt. Der Import der Komposition aus einem
kompilierten Modul bewahrt diese Prüfung.

Eine Instanzmethode kann ebenfalls als Aufrufbares gespeichert werden.
Die Auswertung von `let read = make_counter().read` wertet
`make_counter()` einmal aus und hält den resultierenden Empfänger für
jeden Aufruf bereit. Das ursprüngliche Temporär und die Kopie des
Aufrufbaren folgen jeweils den gewöhnlichen Zerstörungsregeln. Um eine
Methode zu speichern, die `&mut self` auf einem Record entgegennimmt,
binden Sie sie über eine gültige veränderliche Referenz, etwa
`let loan = &mut counter; let update = loan.update;`. Aufrufe über
`update` verändern dann `counter`. Ein veränderlicher Record, der eine
besitzende Capture-Zelle erfordern würde, erhält eine Diagnose, wenn
diese Zelle keinen typisierten Lebenszyklus hat.

Veränderliche Captures verwenden geteilte Zellen. Die Prüfung gilt für
den Inhalt der Zelle, sodass das Einpacken (Boxing) einer Ressource ihre
Eigentumsbeschränkung nicht umgeht:

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

Diese Funktion gibt `9` zurück: Beide Aufrufe greifen auf dieselbe Zelle
zu. Das Teilen eines Aufrufbaren garantiert weder unabhängigen Zustand
noch Thread-Sicherheit. Explizite Referenzen behalten ihren Referenztyp
und bleiben den Ausleih- und Lebensdauerregeln unterworfen; diese
Eigentumsprüfung beweist diese Regeln für sich allein nicht.
Veränderliche Capture-Zellen tragen nicht den typisierten
Lebenszyklus, der für eigene aufrufbare Argumente oder eingefangene
aufrufbare Eigentümer benötigt wird. Diese Grenzen lehnen den nicht
unterstützten Träger ab; der lokale zellbasierte Aufruf bleibt im
Interpreter verfügbar.

Generische Closures behalten die exakten Typargumente ihres Erzeugers
unabhängig von eingefangenen Werten bei. Diese Argumente bleiben nach
der Rückkehr des Erzeugers verfügbar, einschließlich dann, wenn das
Closure ein weiteres Closure erzeugt:

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

Diese Funktion gibt `7` zurück. Verschiedene Instanziierungen behalten
getrennte Typargumente. Aufruf, synchrone Callbacks und
Panic-Wiederherstellung nutzen den eigenen Nachweis des Closures. Die
native Spezialisierung folgt der Closure-Erzeugung und spezialisiert
verschachtelte Rümpfe, wobei dynamische Typargumente entfernt werden.
Die native Ausführung erfordert, dass der exakte Erzeuger des
Aufrufbaren für den Lowerer verfügbar bleibt. Unveränderliche
Umgebungen, die lokal gebildet und kopiert werden, haben typisierte
Lebenszyklen; Funktionswerte, die Parameter, Rückgabewerte,
Aggregatspeicher oder Kontrollfluss-Zusammenführungen kreuzen, werden
abgelehnt, wenn ihr Erzeugervertrag nicht festgestellt werden kann.
Weder eine passende Signatur noch ein Zeiger mit der erwarteten Form
verleiht diese fehlende Autorität. Eine vollständige Rückgewinnung
aller benannten Funktionswerte und veränderlichen Umgebungen liegt
außerhalb des nativen Lowering-Vertrags.

Fehlende Argumente, unaufgelöste assoziierte Typen und mehrdeutige
Legacy-Generic-Slots werden abgelehnt. Ein benannter generischer
Funktionswert benötigt eine vollständige erwartete aufrufbare Signatur,
um seine Typargumente zu bestimmen. Älterer Bytecode mit eingefangenen
Werten, aber ohne deklarierte Capture-Typen muss neu kompiliert werden.

Ein Closure besitzt eine eigene Rückgabe- und Wiederherstellungsgrenze.
Sein `?` verwendet seinen eigenen Rückgabetyp, ob explizit geschrieben
oder aus seiner aufrufbaren Signatur inferiert. Ein äußeres `try`, das
den Closure-Ausdruck umschließt, wird nicht zum Handler des Closures.
Siehe
[Verschachtelte Aufrufbare und Wiederherstellung](/de/docs/language/error-handling#nested-callables-and-recovery).

## Vorwärtsdeklarationen {#forward-declarations}

In `extern`-Blöcken und Protokollrümpfen endet `fn` mit `;` statt mit
einem Rumpf:

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
