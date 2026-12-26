---
sidebar_position: 3
title: Typen
description: Verums einheitliches Typsystem — Primitive, Records, Summentypen, Tupel, Arrays, Slices, Funktionen, Generics, Verfeinerungstypen, abhängige Typen und Capability-Typen.
locale: "de"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/de/docs/language/types"
---

# Typen {#types}

Verum kennt genau eine Form der Typdefinition: `type Name is ...;`. Was nach
`is` folgt, bestimmt, welche Art von Typ Sie definieren — einen Record, einen
Summentyp, einen Newtype, einen Typalias, einen Verfeinerungstyp, ein
abhängiges Paar oder ein Protokoll:

```verum
type Point is { x: Float, y: Float };                     // Record
type Shape is Circle { radius: Float } | Point;           // Summentyp
type UserId is (Int);                                     // Newtype
type NonEmptyText is Text { self.len() > 0 };             // Verfeinerungstyp
type Show is protocol { fn show(&self) -> Text; };        // Protokoll
```

Alle semantischen Sammlungs- und Zeichenkettentypen verwenden
absichtserklärende Namen — `List<T>`, `Map<K, V>`, `Set<T>`, `Text`,
`Maybe<T>`, `Result<T, E>` und `Heap<T>` — anstelle
implementierungsspezifischer Namen.

## Primitive {#primitives}

| Typ | Beschreibung |
|-----|--------------|
| `Bool` | `true` oder `false` (1 Byte) |
| `Int` | kanonische 64-Bit-Ganzzahl mit Vorzeichen |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | vorzeichenbehaftete Ganzzahlen fester Breite |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | vorzeichenlose Ganzzahlen fester Breite |
| `ISize`, `USize` | Ganzzahlen in Plattform-Zeigergröße |
| `Float` / `Float64` | kanonische 64-Bit-Gleitkommazahl nach IEEE 754 |
| `Float32` | 32-Bit-Gleitkommazahl nach IEEE 754 (siehe Hinweis zu Stufe 0 unten) |
| `Char` | Unicode-Skalarwert (4 Bytes, U+0000..U+10FFFF) |
| `Text` | UTF-8-Zeichenkette (in `core.text`) |
| `Byte` | Alias für `UInt8` |
| `()` | Unit (0 Bytes) |
| `!` / `Never` | Never (unbewohnter Bottom-Typ) |
| `unknown` | Top-Typ (muss vor der Verwendung eingegrenzt werden) |

:::warning{title="`Float32` wird auf Stufe 0 nicht verengt"}
Im VBC-Interpreter der Stufe 0 trägt ein `Float32`-Wert ein `f64`-Bitmuster
und delegiert an Methoden von `Float`:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (f64-Kodierung; f32 ist 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1, in f32 nicht darstellbar
print(f"{y}");                  // 16777217 (echtes f32 rundet auf 16777216)

let small: Float32 = 1e-40;     // subnormal als f32
print(f"{small.is_normal()}");  // true (im f64-Wertebereich ausgewertet)
```

Die Annotation `Float32` wird vom Typsystem geprüft, aber Stufe 0 behält zur
Laufzeit eine 64-Bit-Speicherung bei. Jede `Float32`-Methode, deren Ergebnis
von der Bitbreite abhängt (`to_bits`, `from_bits`, `is_normal`, `is_subnormal`
sowie Rundungsgrenzen), wird im Interpreter mit 64-Bit-Genauigkeit ausgewertet,
während breiteninvariante Prüfungen (`is_finite`, `is_nan`) bei beiden Breiten
übereinstimmen.
:::

## Leerer Typ {#empty-type}

Der Typ `!` besitzt keine Werte. Ein divergierender Ausdruck kann überall dort
verwendet werden, wo ein beliebiger Ergebnistyp erwartet wird; dadurch wird
`!` jedoch nicht gleich diesem Typ. Weder `()`, noch ein `unknown`-Wert, noch
ein Record-Literal kann ihn konstruieren. Aliase bewahren diese Regel, während
die Schreibweise eines unabhängigen nominalen Typs kein besonderes Verhalten
verleiht.

`core.math.logic.Void` ist ein Alias von `!`. Sein Record `Proof<P>` behält
einen tatsächlichen Wert von `P` als Zeugen bei; eine beliebige Ganzzahl
beweist keine beliebige Aussage.

## Records (Produkttypen) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Record-Literale:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

Ein Record-Literal muss **jedes** Feld benennen, das der Typ deklariert:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Diese Regel gilt überall dort, wo ein Record-Literal erscheint, und unabhängig
davon, wie sein Kopf geschrieben ist — `Point { … }`, `Self { … }` innerhalb
eines `implement`-Blocks, eine annotierte `let`-Bindung oder ein
Funktionsrückgabeausdruck.

Die Record-Aktualisierung füllt die übrigen Felder aus einem Basiswert auf und
ist die einzige Form, die eine Teilmenge der Felder benennen darf:

```verum
let p2 = Point { x: 3.0, ..p };    // kopiert y aus p
```

### Sichtbarkeit von Feldern {#field-visibility}

Beim Export eines Records bleiben Felder ohne Modifikator im deklarierenden Modul
privat. Für den direkten Zugriff aus anderen Modulen deklarieren Sie das Feld als
`public`. Sie können auch öffentliche Fabrikfunktionen und Zugriffsmethoden
anbieten. Die Beispiele oben verwenden die Felder im deklarierenden Modul.

Lesen, Schreiben und die Angabe eines Feldnamens in einem Muster erfordern Zugriff
auf das Feld. Die Konstruktion erfordert Zugriff auf alle Felder, auch auf die aus
`..base` oder mit Standardwerten. Sie können einen Wert seines benannten Typs ohne
Zugriff auf private Felder übergeben oder ausleihen.

Eine Konvertierung in einen geschlossenen strukturellen Record darf keine privaten
Felder offenlegen. Die Rückkonvertierung in den benannten Typ erfordert die
Berechtigung zur Konstruktion, selbst wenn Feldnamen und Feldtypen übereinstimmen.

### Row-Polymorphismus {#row-polymorphism}

Record-Typen können *erweiterbar* sein — geben Sie bekannte Felder an und lassen
Sie den Rest über eine abschließende Row-Variable offen. Row-polymorphe
Funktionen arbeiten mit jedem Record, der mindestens die aufgeführten Felder
besitzt:

```verum
// Akzeptiert jeden Record mit einem Feld `x: Int`, unabhängig davon, was er
// sonst enthält. Die Row-Variable `r` erfasst die übrigen Felder.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r unifiziert mit { y: Int }
get_x(p3d);  // OK — r unifiziert mit { y: Int, z: Int }
```

Mehrere bekannte Felder plus eine Row-Variable:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Verschachtelter Row-Polymorphismus — jeder innere Record kann eine eigene
Row-Variable tragen:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Ein geschlossener Record — ohne Row-Variable — erfordert eine exakte
Übereinstimmung der Feldmenge; row-polymorpher Code ist darauf ausgelegt,
strikt permissiver zu sein. Beachten Sie, dass die offene Form derzeit
*geparst* wird, ohne die Feldpräsenz-Bedingung durchzusetzen: Ein Record, dem
die benannten Felder fehlen, wird noch nicht abgewiesen. Den aktuellen Stand
finden Sie unter **[Row-Polymorphismus](/de/docs/language/row-polymorphism)**.

## Summentypen (Varianten) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Varianten ohne Nutzdaten, mit benannten Feldern oder mit Tupel-Nutzdaten
werden alle in derselben Deklaration unterstützt.

Benannte Variantenfelder haben eine eigene Sichtbarkeit. Der Export eines
Summentyps exportiert nicht seine privaten Felder. Außerhalb des
deklarierenden Moduls erfordert die Konstruktion Zugriff auf jedes Feld der
gewählten Nutzdaten. Muster dürfen sichtbare Felder binden und den Rest mit
`..` auslassen; die explizite Benennung eines privaten Feldes wird selbst mit
`_` abgewiesen. Umbenannte Importe und Typaliase bewahren die
Feldsichtbarkeit der ursprünglichen Deklaration.

Ein Konstruktor mit Tupel-Nutzdaten kopiert einen unbeschränkten Wert, der aus
einer benannten Speicherstelle oder einer expliziten Dereferenzierung gelesen
wird. Eine affine oder lineare lokale Variable überträgt ihren Besitz in die
Nutzdaten. Eine Referenz-Nutzlast behält ihren Referenztyp und zeigt auf den
ursprünglichen Wert. Ein frisch berechneter Wert wird direkt zu den Nutzdaten.

Die native Ausgabe weist bei Record-Nutzdaten, die aus einer expliziten
Dereferenzierung konstruiert werden, noch eine Einschränkung auf: Bei
`Choice.Value(*borrowed)` kann eine spätere Mutation des ursprünglichen Records
die Nutzdaten verändern.

Konstruktoren sind unter dem Typnamen im Namensraum angeordnet:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Ein Konstruktor behält seinen deklarierenden Summentyp und seine Typargumente
bei. Beispielsweise hat `Color.Red` den Typ `Color`; Protokollbindungen werden
gegen diesen deklarierten Typ geprüft. Das Konstruieren eines deklarierten
Falls oder Tupel-Records kann Speicher allokieren und fehlschlagen, ruft
jedoch keinen Benutzer-Callback auf und greift nicht auf externen Zustand zu,
weshalb es in einer `pure fn` erlaubt ist. Aufrufe, welche die Nutzdaten
berechnen, behalten ihre eigenen Berechnungseigenschaften; das Einbetten eines
asynchronen oder unreinen Aufrufs in einen Konstruktor macht diesen Aufruf
nicht rein. Eine Funktion, die einen Konstruktornamen verschattet, behält den
eigenen Vertrag der Funktion.

Unterschiedliche Summendeklarationen bleiben verschiedene Typen, selbst wenn
ihre Fälle und Nutzdaten übereinstimmen oder wenn eine Deklaration alle Fälle
einer anderen enthält. Konvertieren Sie zwischen ihnen, indem Sie die
Zielfälle explizit konstruieren. Ein transparenter [Alias](#type-aliases)
behält die ursprüngliche Deklaration bei; die Inspektion seiner Fälle mittels
Pattern Matching ändert diese Identität nicht.

## Tupel {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

Das abschließende Komma konstruiert sowohl beim Wert `(42,)` als auch beim Typ
`(Int,)` ein einelementiges Tupel. Klammern allein gruppieren den umschlossenen
Ausdruck oder Typ.

Eine Tupelkomponente kann den Wert benennen, der zur Typisierung einer späteren
Komponente verwendet wird. In `(key: Int, C.at(key))` wählt die reine Methode
`C.at` den Typ der zweiten Komponente aus. Ein Paar `p` hat `p.1: C.at(p.0)`.
Das gemeinsame Destrukturieren beider Komponenten bewahrt diese Beziehung. Das
Mischen der ersten Komponente eines Paares mit der zweiten Komponente eines
anderen erfordert den Nachweis, dass ihre Indizes übereinstimmen.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Ein Schreibzugriff auf `p.0` oder ein veränderlicher Borrow davon würde `p.1`
ungültig machen. Ersetzen Sie das gesamte Paar, wenn seine alten Nutzdaten
verworfen werden können. Eine rohe Verfeinerung wie
`(key: Int, Int where |value| value == key)` erzeugt eine Diagnosemeldung;
verwenden Sie eine geprüfte Typfamilie für die Abhängigkeit von einem früheren
Wert.

Die Auswahl eines affinen Feldes aus einem frisch zurückgegebenen Tupel
überträgt dieses Feld und verwirft seine Geschwisterfelder. Beispielsweise
behält `let sender = oneshot<Int>().0;` den Sender; der verworfene Empfänger
schließt den Kanal vor der nächsten Anweisung, und ein anschließender Aufruf
von `sender.send(73)` gibt `Result.Err(73)` zurück.

Eine Deklaration wie `type Position is (Int, Int);` führt einen benannten
Tupel-Record ein. Konstruieren Sie ihn mit `Position(12, 5)`. Der Ausdruck
`(12, 5)` hat den anonymen Typ `(Int, Int)`. Beide Formen unterstützen
positionelle Muster. In einem Muster wie `(first, .., last)` wählt die letzte
Bindung das letzte deklarierte Feld aus, auch dann, wenn das Produkt innerhalb
eines Summenfalls verschachtelt ist.

## Arrays und Slices {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // Array fester Größe
let zeros: [Int; 10] = [0; 10];                // wiederholtes Element
let ys: &[Int]       = &xs[..];                // Slice (längenführende Referenz)
```

`[T; N]` ist ein Typ **fester Größe**: `N` ist Teil des Typs, sodass `xs.len()`
eine Kompilierzeitkonstante ist und sich unter einer Bindung nicht ändern kann.

Ein Array fester Größe kann Methoden aufrufen, die auf Slices deklariert sind.
Beispielsweise wertet `mac.finalize().to_list()` einen Digest fester Größe
einmal aus und kopiert seine Bytes in die Liste. Ein geteilter Empfänger kann
das ursprüngliche Array lesen; eine veränderliche Slice-Methode erfordert ein
beschreibbares Array oder einen frischen Array-Wert.

Ein Parameter vom Typ `[T; _]` lässt die Länge unspezifiziert und behält dabei
den Elementtyp `T` bei. Mit `pairs: &[(Int, Bool); _]` liest eine
`for pair in pairs`-Schleife ein `Int` aus `pair.0` und ein `Bool` aus
`pair.1`.

Eine Referenz auf ein Array **wird zu einem Slice entgrößt (Unsizing)**. Alle
drei unten stehenden Schreibweisen erzeugen eine längenführende Slice-Referenz,
sodass eine Funktion, die `&[T]` erwartet, ein Array direkt akzeptiert:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // reine Referenz — Unsizing auf Länge 5
total(&xs[..]);     // explizites Teil-Slice über den gesamten Bereich — Länge 5
total(&xs[1..3]);   // engeres Fenster — Länge 2
```

Ein Bereich auf einem Array, einem Slice oder einer `List<T>` leiht dessen
Elemente aus. Sowohl `xs[1..3]` als auch `&xs[1..3]` erzeugen ein geteiltes
`&[T]` über dieselben zwei Elemente. Wenn `xs` beschreibbar ist, erlaubt
`&mut xs[1..3]` Aktualisierungen an diesen Elementen. Die Ansicht leiht ihren
zugrunde liegenden Speicher für ihre Lebensdauer aus.

Das Schreiben über ein veränderliches Slice aktualisiert das Array des
Aufrufers:

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys ist jetzt [0, 10, 20, 30]
```

### Rückgabe eines Arrays als Liste {#returning-an-array-as-a-list}

Bei einer Funktion oder Closure mit einem deklarierten Rückgabetyp `List<T>`
kann ein direkt zurückgegebenes gepacktes numerisches Array in eine neue Liste
kopiert werden. Die Rückgabe allokiert Listenspeicher und kopiert jedes
Element, sodass der Aufrufer das Ergebnis mit `push` erweitern kann. Ein leeres
Array erzeugt eine leere Liste, die ebenfalls wachsen kann. Das Kopieren benötigt
Zeit proportional zur Anzahl der Elemente.

Diese Konvertierung verwendet die kanonische `List`-Deklaration und ihre
unterstützte Konstruktionsoperation. Ein gleichnamiger Benutzertyp,
übereinstimmende generische Argumente oder ein `ArrayCoercible`-Marker allein
autorisieren sie nicht.

Diese Unterstützung deckt explizite `return`-Anweisungen und abschließende
Ausdrücke für lokal konstruierte Byte-, Ganzzahl- und Gleitkomma-Arrays ab.
Der Compiler muss die Array-Konstruktion und direkte Wertverschiebungen bis
zur Rückgabe verfolgen können, einschließlich durch einfache verschachtelte
Blöcke. Eine Closure verwendet ihren eigenen deklarierten Rückgabetyp.

Eine automatische Konvertierung ist für beliebige Array-Parameter, Ergebnisse
anderer Funktionsaufrufe oder über Verzweigungen und Schleifen ausgewählte
Werte nicht etabliert. Eine Array-Typannotation allein etabliert diese
Konvertierung nicht. Die Rückgabe einer bestehenden Liste behält den
Listenspeicher bei; die Deklaration eines Listentyps bei einem Argument,
Record-Feld oder einer lokalen Variable aktiviert dieselbe
Rückgabekonvertierung an jener anderen Stelle nicht.

### Byte-Puffer und FFI {#byte-buffers-and-ffi}

Ein explizit typisiertes Byte-Array-Literal erzeugt einen gepackten Puffer, der
`N` zusammenhängende Bytes enthält. Ein nicht annotiertes `[0; N]` verwendet
allgemeinen Listenspeicher. Die Annotation eines von einem Aufruf
zurückgegebenen Wertes als `[Byte; N]` kopiert diesen Wert selbst nicht in
einen zusammenhängenden Byte-Puffer. Der rohe Byte-Zugriff muss dem
**[FFI-Byte-Puffer-Vertrag](/de/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**
für die tatsächliche Pufferkonstruktion und das Ziel-Backend folgen.

```verum
let mut buf: [Byte; 128] = [0; 128];   // gepackt, ABI-zusammenhängend
let ptr = buf.as_ptr();                 // adressiert buf[0], keinen Header
```

Für den obigen gepackten Puffer geben `.as_ptr()` und `.as_mut_ptr()` die
Adresse des ersten Elements zurück, unabhängig davon, ob sie auf dem Puffer
oder auf einem Teil-Slice aufgerufen werden. Zeigerarithmetik über Indizes
gilt: Der Zeiger von `&buf[1..]` liegt genau ein Byte hinter dem Zeiger von
`&buf[..]`.

## Funktionstypen {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

Funktions-**Typen** umfassen:

- einen optionalen Marker `async` oder `pure`,
- Parametertypen (optional benannt für abhängige Signaturen),
- Rückgabetyp,
- optionale `using [...]`-Kontextklausel,
- Allquantifizierung vom Rang 2 (Rank-2) für höherstufige Typen:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (der Aufrufer wählt `R` _nicht_ — die
  Funktion muss für jedes `R` funktionieren).

Das Ergebnis von `async fn(A) -> B` ist `B`: Der Aufruf konstruiert kein
implizites Future. Ein synchrones aufrufbares Objekt kann einen asynchronen
aufrufbaren Parameter erfüllen; die Umkehrung erfordert, dass der synchrone
Vertrag nachgewiesen ist. Keine der beiden Annotationen verspricht Reinheit.
`using [...]` beschreibt Laufzeit-Kontextabhängigkeiten, getrennt von
inferierten Berechnungseigenschaften. Typisierte Fehlergrenzen gehören zu
Funktionsdeklarationen; `throws(E)` ist keine Syntax für aufrufbare Typen.

## Typaliase {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Aliase sind transparent — der Compiler behandelt `UserId` und das zugrunde
liegende verfeinerte `Int` bei der Unifikation als denselben Typ.

Ein statischer Aufruf über einen Typalias behält die Parametertypen und
Berechnungseigenschaften der gewählten Methode bei. Ein synchroner Callback
kann über beide Schreibweisen dieselbe synchrone Methode aufrufen. Ein
Nutzdaten-Konstruktor, der über einen Alias erreicht wird, prüft ebenfalls die
Berechnungen in seinen Argumenten.

Eine generische Fabrik kann einen Record zurückgeben, der einen Callback hält.
Beispielsweise kann `Rule<Int>.new(even)` die benannte Funktion `even` in einem
`Rule<Int>` speichern. Eine Fabrik, die ein geliehenes Argument speichert,
überträgt auch dessen Lebensdauer in den zurückgegebenen Record.

Der Sprach-Gültigkeitsbereich umfasst die Low-Level-Aliase `Epoch` (`Int`),
`u32` (`UInt32`) und `RawPtr` (`*mut Int`). Deklarierte Typparameter, lokale
Typdeklarationen und explizit eingebundene Typen können diese Namen
verschatten. Qualifizierte Archivdeklarationen behalten ihren Eigentümer, statt
einen Sprachalias über einen übereinstimmenden Kurznamen zu ersetzen.

Die VBC-ABI-Repräsentation eines Rohzeigers ist opak. Sein Layout allein
begründet weder Besitz noch einen typisierten Kopier-/Destruktionszeugen.
Quell-Feldmetadaten behalten einen semantischen Typ nur dann bei, wenn jede
Komponente eine deklarierte Repräsentation besitzt; siehe
`crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

:::note{title="Top-Level-`is` vs. `=` für assoziierte Typen"}
Top-Level-Typdefinitionen verwenden immer `is`, niemals `=`. Die `=`-Form ist
**Bindungen assoziierter Typen innerhalb von `implement`- und
`protocol`-Blöcken** vorbehalten (zum Beispiel `type Item = WatchEvent<T>;`
innerhalb von `implement Iterator for Watch { … }`). Die vollständigen Regeln
finden Sie in der
[Grammatikreferenz — Typdefinitionen](/de/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax).
:::

## Newtypes {#newtypes}

Ein Newtype ist ein eigenständiger nominaler Typ über einzelnen Nutzdaten:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` ist ohne Konvertierung NICHT an `Fahrenheit` zuweisbar.
```

Newtypes verwenden die Laufzeitrepräsentation ihrer Nutzdaten. Wertkopien und
strukturelle Bereinigung folgen den deklarierten Besitzregeln der Nutzdaten;
affine oder lineare Nutzdaten werden dadurch nicht kopierbar. Siehe
**[Kopieren besitzender Werte](/de/docs/language/references#copying-owned-values)**.

Die typisierte Destruktion weist derzeit eine explizite `Drop`-Implementierung
auf einem transparenten Newtype ab, statt den deklarierten Destruktor zu
umgehen und stillschweigend nur die Nutzdaten freizugeben.

## Unit-Typ {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Ein gewöhnlicher benannter Unit-Typ hat Größe und Stride null sowie eine
Ausrichtung von einem Byte. Ein generischer Unit-Typ hat für jedes Typargument
dasselbe Layout.

## Existenzielle (opake) Typen {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

Der Aufrufer sieht _irgendeinen_ Typ, der `Iterator<Item = Int>` implementiert,
ohne dass der konkrete Typ in die Signatur durchsickert.

## Dynamische (Protokoll-)Objekte {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` ist ein unsized, zur Laufzeit polymorphes Protokollobjekt, sodass
heterogene Sammlungen geboxte besitzende Handles (`Heap<dyn P>`) oder
geliehene Referenzen (`&dyn P`) statt ungeboxter Werte speichern. `List<T>` wird
direkt aus einem Array-Literal `[a, b, c]` konstruiert — kein Sammlungs-Makro
erforderlich. Wann eine statische generische Bindung gegenüber `dyn`
vorzuziehen ist, finden Sie unter
**[Protokolle](/de/docs/language/protocols)**.

## Generics {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Bindungen werden mit `:` geschrieben und mit `+` kombiniert. Negative
Bindungen verwenden `!`:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Die vollständige Syntax für Typparameter finden Sie unter
**[Generics](/de/docs/language/generics)**.

## Verfeinerungstypen (Vorschau) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Behandelt unter **[Verfeinerungstypen](/de/docs/language/refinement-types)**.

## Abhängige Typen (Vorschau) {#dependent-types-preview}

```verum
// Sigma-Typ — längenindizierter Vektor
type SizedVec is n: Int, data: [Int; n];

// Pfadtyp-Konstruktor (kubische HoTT): Pfade von `a` nach `b` in `A`
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Behandelt unter **[Abhängige Typen](/de/docs/language/dependent-types)**.

## Where-Klauseln {#where-clauses}

Wertverfeinerungen können auch nach einer `where`-Klausel geschrieben werden,
wenn sich das natürlicher liest:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Affine Typen {#affine-types}

Gewöhnliche Verum-Typen sind unbeschränkt (Copy-by-Value). Stellen Sie einer
Typdefinition `affine` (höchstens einmal: nur verschiebbar, darf verworfen
werden) oder `linear` (genau einmal: muss explizit verbraucht werden) voran,
wenn Sie eine exklusive Ressource modellieren:

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

Siehe **[Linearität](/de/docs/language/linearity)** und
**[Speichermodell](/de/docs/language/memory-model)**.

## Capability-eingeschränkte Typen {#capability-restricted-types}

Ein Capability-eingeschränkter Typ (`T with [...]`) grenzt zur Kompilierzeit
ein, welche Methoden auf einem Wert aufgerufen werden dürfen:

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

Das eingebaute Capability-Vokabular umfasst `Read`, `Write`, `ReadWrite`,
`Admin`, `Transaction`, `Network`, `FileSystem`, `Query`, `Execute`,
`Logging`, `Metrics`, `Config`, `Cache` und `Auth`, und jeder Bezeichner kann
eine benutzerdefinierte Capability definieren.

Die Capability-Abschwächung ist **monoton verengend**:
`Database with [Read, Write]` ist ein Subtyp von `Database with [Read]`, sodass
die Übergabe eines umfangreicheren Handles dort, wo eine engere Menge erwartet
wird, automatisch gelingt, während das Erweitern von Capabilities zur
Kompilierzeit abgewiesen wird. Capability-eingeschränkte Typen lassen sich
außerdem direkt mit `using [...]`-Klauseln kombinieren (zum Beispiel
`using [Database with [Read], Logger]`).

Die vollständigen Regeln auf Typebene finden Sie unter
**[Capability-Typen](/de/docs/language/capability-types)**, und die
8-Bit-Laufzeit-Capability-Maske auf CBGR-Referenzen (Capability-basierte
Generationenreferenzen) unter
**[CBGR-Interna → Capability-Bits](/de/docs/architecture/cbgr-internals#capability-bits)**.