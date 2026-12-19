---
sidebar_position: 3
title: Typen
description: "Verum-Dokumentation: Typen."
locale: "de"
canonicalId: "language/types"
canonicalSha256: "47f29671f9eab609"
slug: "/de/docs/language/types"
---

# Typen {#types}

Verum hat eine einzige Form der Typdefinition: `type T is ...`. Was nach dem `is` folgt, bestimmt, welche Art von Typ entsteht.

## Primitive {#primitives}

| Typ | Beschreibung |
|-----|--------------|
| `Bool` | `true` oder `false` (1 Byte) |
| `Int` | kanonische vorzeichenbehaftete 64-Bit-Ganzzahl |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | vorzeichenbehaftet mit fester Größe |
| `UInt8..UInt128` | vorzeichenlos mit fester Größe |
| `ISize`, `USize` | in Plattform-Zeigergröße |
| `Float` / `Float64` | kanonischer 64-Bit-IEEE-754-Gleitkommawert |
| `Float32` | 32-Bit-IEEE-754-Gleitkommawert — **wie deklariert; siehe den Hinweis unten** |
| `Char` | Unicode-Skalarwert (4 Bytes, U+0000..U+10FFFF) |
| `Text` | UTF-8-Zeichenkette (heap-basiert, in `core.text`) |
| `Byte` | Alias für `UInt8` |
| `()` | Unit (0 Bytes) |
| `!` / `Never` | Never (unbewohnter Bottom-Typ) |
| `unknown` | Top-Typ |

:::warning{title="`Float32` wird auf Stufe 0 nicht verengt"}
Auf dem Interpreter geprüft. Ein `Float32` trägt das **f64**-Bitmuster und dispatches auf die Methoden von `Float`:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 = 0x3FF0000000000000
                                // die f64-Kodierung; die von f32 ist 1065353216

let y: Float32 = 16777217.0;    // 2^24+1, in f32 nicht darstellbar
print(f"{y}");                  // 16777217 — ein echtes f32 gibt 16777216 aus

let small: Float32 = 1e-40;     // subnormal als f32
print(f"{small.is_normal()}");  // true — die Antwort für ein DOUBLE
```

Die Annotation wird geprüft und durch das Typsystem mitgeführt; was fehlt, ist die Laufzeitbreite. Jede `Float32`-Methode, deren Ergebnis sich nach Breite unterscheidet — `to_bits`, `from_bits`, `is_normal`, `is_subnormal` und jede Rundungsgrenze — antwortet für 64 Bit. Methoden, die bei beiden Breiten übereinstimmen (`is_finite`, `is_nan`), sind korrekt, weshalb dies unbemerkt blieb.
:::

## Leerer Typ {#empty-type}

Der Typ `!` hat keine Werte. Ein divergierender Ausdruck kann verwendet werden, wo ein beliebiger Ergebnistyp erwartet wird; das macht `!` nicht gleich diesem Typ. Weder `()`, ein `unknown`-Wert noch ein Record-Literal kann ihn konstruieren. Aliase bewahren diese Regel, während die Schreibweise eines nicht verwandten nominalen Typs kein besonderes Verhalten verleiht.

`core.math.logic.Void` ist ein Alias von `!`. Sein `Proof<P>`-Record bewahrt einen tatsächlichen Wert von `P` als seinen Zeugen auf; eine beliebige Ganzzahl beweist keine beliebige Proposition.

## Records (Produkttypen) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Record-Literale:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User   { id: my_id, email: em, age: 28 };
```

Ein Literal muss **jedes** Feld benennen, das der Typ deklariert:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Das gilt überall, wo das Literal erscheint, und unabhängig davon, wie sein Kopf geschrieben wird — `Point { … }`, `Self { … }` innerhalb eines `implement`-Blocks, ein `let` mit oder ohne Typannotation, die Rückgabeposition einer Funktion. Bis vor Kurzem galt dies nur *manchmal*: Eine annotierte Bindung und jedes `Self { … }` wurden mit fehlenden Feldern akzeptiert, und der ausgelassene Slot wurde anschließend als Wert des falschen Typs zurückgelesen — ein als `Int` deklariertes Feld gab `0.0` aus.

Struct-Update füllt den Rest aus einer Basis auf und ist die einzige Form, die eine Teilmenge benennen darf:

```verum
let p2 = Point { x: 3.0, ..p };    // gleiches y wie p
```

### Zeilenpolymorphismus {#row-polymorphism}

Record-Typen können *erweiterbar* sein — geben Sie einige Felder an und lassen Sie den Rest über eine abschließende Zeilenvariable offen. Zeilenpolymorphe Funktionen arbeiten mit jedem Record, der mindestens die aufgeführten Felder besitzt:

```verum
// Akzeptiert jeden Record mit einem Feld `x: Int`, unabhängig davon, was er sonst noch
// enthält. Die Zeilenvariable `r` erfasst die übrigen Felder.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r unifiziert mit {y: Int}
get_x(p3d);  // OK — r unifiziert mit {y: Int, z: Int}
```

Mehrere bekannte Felder + eine Zeilenvariable:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Verschachtelter Zeilenpolymorphismus — jeder innere Record kann seine eigene Zeilenvariable tragen:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Ein geschlossener Record — ohne Zeilenvariable — erfordert eine exakte Übereinstimmung der Feldmenge; zeilenpolymorpher Code soll strikt permissiver sein. Beachten Sie, dass die offene Form derzeit *geparst* wird, ohne *geprüft* zu werden: Ein Record, dem die benannten Felder fehlen, wird heute akzeptiert. Siehe [Zeilenpolymorphismus](/de/docs/language/row-polymorphism) für den gemessenen Status.

## Summentypen (Varianten) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Varianten ohne Daten, mit benannten Feldern oder mit Tupel-Nutzdaten werden alle in derselben Deklaration unterstützt.

Benannte Variantenfelder haben ihre eigene Sichtbarkeit. Das Exportieren eines Summentyps exportiert nicht seine privaten Felder. Außerhalb des deklarierenden Moduls erfordert die Konstruktion Zugriff auf jedes Feld in den ausgewählten Nutzdaten. Muster dürfen sichtbare Felder binden und den Rest mit `..` auslassen; das explizite Benennen eines privaten Felds wird auch mit `_` zurückgewiesen. Umbenannte Importe und Typaliase bewahren die Feldsichtbarkeit der ursprünglichen Deklaration.

Ein Tupel-Nutzdaten-Konstruktor kopiert einen uneingeschränkten Wert, der aus einem benannten Ort oder einer expliziten Dereferenzierung gelesen wird. Eine affine oder lineare lokale Variable überträgt ihren Besitz in die Nutzdaten. Eine Referenz-Nutzlast behält ihren Referenztyp und zeigt auf den ursprünglichen Wert. Ein frisch berechneter Wert wird direkt zu den Nutzdaten.

Die native Ausgabe hat noch eine Einschränkung bei Record-Nutzdaten, die aus einer expliziten Dereferenzierung konstruiert wurden. Bei `Choice.Value(*borrowed)` kann eine spätere Mutation des ursprünglichen Records die Nutzdaten verändern.

Konstruktoren sind unter dem Typnamen im Namensraum organisiert:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Ein Konstruktor behält seinen deklarierenden Summentyp und seine Typargumente bei. Zum Beispiel hat `Color.Red` den Typ `Color`; Protokollschranken werden gegen diesen deklarierten Typ geprüft. Das Konstruieren eines deklarierten Falls oder eines Tupel-Records kann allozieren und fehlschlagen, ruft aber keinen Benutzer-Callback auf und greift nicht auf externen Zustand zu. Es ist in einer `pure fn` erlaubt. Aufrufe, welche die Nutzdaten berechnen, behalten ihre eigenen Berechnungseigenschaften; das Einwickeln eines asynchronen oder unreinen Aufrufs in einen Konstruktor macht diesen Aufruf nicht rein. Eine Funktion, die einen Konstruktornamen überschattet, behält den eigenen Vertrag der Funktion.

Unterschiedliche Summen-Deklarationen bleiben verschiedene Typen, selbst wenn ihre Fälle und Nutzdaten übereinstimmen oder eine Deklaration alle Fälle einer anderen enthält. Konvertieren Sie zwischen ihnen, indem Sie explizit die Zielfälle konstruieren. Ein transparenter [Alias](#type-aliases) behält die ursprüngliche Deklaration bei; die Inspektion seiner Fälle mittels Pattern Matching ändert diese Identität nicht.

## Tupel {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

Das Komma konstruiert sowohl im Wert `(42,)` als auch im Typ `(Int,)` ein einelementiges Tupel. Klammern allein gruppieren den umschlossenen Ausdruck oder Typ.

Eine Tupelkomponente kann den Wert benennen, der zur Typisierung einer späteren Komponente verwendet wird. In `(key: Int, C.at(key))` wählt die reine Methode `C.at` den Typ der zweiten Komponente aus. Ein Paar `p` hat `p.1: C.at(p.0)`. Das Destrukturieren beider Komponenten zusammen bewahrt diese Beziehung. Das Mischen der ersten Komponente eines Paars mit der zweiten Komponente eines anderen erfordert Evidenz dafür, dass ihre Indizes übereinstimmen.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Ein Schreibzugriff auf `p.0` oder eine veränderliche Ausleihe davon würde `p.1` invalidieren. Ersetzen Sie das gesamte Paar, wenn seine alten Nutzdaten verworfen werden können. Eine rohe Verfeinerung wie `(key: Int, Int where |value| value == key)` erhält derzeit eine Diagnosemeldung. Verwenden Sie eine geprüfte Typfamilie für eine Abhängigkeit von einem früheren Wert.

Das Auswählen eines affinen Felds aus einem frisch zurückgegebenen Tupel überträgt dieses Feld und verwirft seine Geschwisterfelder. Zum Beispiel behält `let sender = oneshot<Int>().0;` den Sender. Der verworfene Empfänger schließt den Kanal vor der nächsten Anweisung. Der Aufruf von `sender.send(73)` gibt dann `Result.Err(73)` zurück.

Eine Deklaration wie `type Position is (Int, Int);` führt einen benannten Tupel-Record ein. Konstruieren Sie ihn mit `Position(12, 5)`. Der Ausdruck `(12, 5)` hat den anonymen Typ `(Int, Int)`. Beide Formen unterstützen positionale Muster. In einem Muster wie `(first, .., last)` wählt die letzte Bindung das letzte deklarierte Feld aus, auch wenn das Produkt in einem Summenfall verschachtelt ist.

## Arrays und Slices {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // Array fester Größe
let zeros: [Int; 10] = [0; 10];                // wiederholtes Element
let ys: &[Int]       = &xs[..];                // Slice (längentragende Referenz)
```

`[T; N]` ist ein Typ **fester Größe**: `N` ist Teil davon, sodass `xs.len()` eine Kompilierzeitkonstante ist und sich unter einer Bindung nicht ändern kann.

Ein festes Array kann Methoden aufrufen, die auf Slices deklariert sind. Beispielsweise wertet `mac.finalize().to_list()` einen Digest als festes Array einmal aus und kopiert dessen Bytes in die Liste. Ein gemeinsamer Empfänger kann das ursprüngliche Array lesen. Eine veränderliche Slice-Methode erfordert ein beschreibbares Array oder einen frischen Array-Wert.

Ein Parameter vom Typ `[T; _]` lässt die Länge unspezifiziert und behält den Elementtyp `T`. Mit `pairs: &[(Int, Bool); _]` liest eine Schleife `for pair in pairs` ein `Int` aus `pair.0` und ein `Bool` aus `pair.1`.

Eine Referenz auf ein Array **verallgemeinert zu einem Slice (Unsizing)**. Alle vier Schreibweisen unten erzeugen dieselbe längentragende Referenz, sodass eine Funktion, die `&[T]` erwartet, ein Array direkt akzeptiert:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // bloße Referenz — verallgemeinert zu einem Slice
total(&xs[..]);     // expliziter Subslice über den gesamten Bereich
total(&xs[1..3]);   // ein engeres Fenster: Länge 2
```

Ein Bereich auf einem Array, Slice oder `List<T>` leiht seine Elemente aus. Sowohl `xs[1..3]` als auch `&xs[1..3]` erzeugen ein gemeinsames `&[T]` über dieselben zwei Elemente. Wenn `xs` beschreibbar ist, erlaubt `&mut xs[1..3]` Aktualisierungen dieser Elemente. Die Ansicht leiht ihren zugrunde liegenden Speicher für ihre Lebensdauer aus.

Das Schreiben durch ein veränderliches Slice aktualisiert das Array des Aufrufers.

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys is now [0, 10, 20, 30]
```

### Rückgabe eines Arrays als Liste {#returning-an-array-as-a-list}

Bei einer Funktion oder einem Closure mit einem deklarierten Ergebnis vom Typ `List<T>` kann ein direkt zurückgegebenes gepacktes numerisches Array in eine neue Liste kopiert werden. Die Rückgabe alloziert Listenspeicher und kopiert jedes Element, sodass der Aufrufer das Ergebnis mit `push` erweitern kann. Ein leeres Array erzeugt eine leere Liste, die ebenfalls wachsen kann. Das Kopieren benötigt Zeit proportional zur Anzahl der Elemente.

Diese Konvertierung verwendet die kanonische `List`-Deklaration und deren unterstützte Konstruktionsoperation. Ein gleichnamiger Benutzertyp, übereinstimmende generische Argumente oder ein `ArrayCoercible`-Marker allein autorisieren sie nicht.

Diese Unterstützung deckt explizites `return` und Tail-Ausdrücke für lokal konstruierte Byte-, Ganzzahl- und Gleitkomma-Arrays ab. Der Compiler muss die Array-Konstruktion und direkte Wertverschiebungen bis zur Rückgabe verfolgen können, einschließlich durch einfache verschachtelte Blöcke hindurch. Ein Closure verwendet seinen eigenen deklarierten Ergebnistyp.

Eine automatische Konvertierung ist für beliebige Array-Parameter, Ergebnisse aus anderen Funktionsaufrufen oder über Verzweigungen und Schleifen ausgewählte Werte nicht etabliert. Eine Array-Typannotation allein begründet diese Konvertierung nicht. Die Rückgabe einer bestehenden Liste bewahrt den Listenspeicher; die Deklaration eines Listentyps an einem Argument, einem Record-Feld oder einer lokalen Variable aktiviert dieselbe Rückgabekonvertierung an dieser anderen Stelle nicht.

### Byte-Puffer und FFI {#byte-buffers-and-ffi}

Ein explizit typisiertes Byte-Array-Literal wie das folgende erzeugt einen gepackten Puffer, der `N` zusammenhängende Bytes enthält. Ein nicht annotiertes `[0; N]` verwendet allgemeinen Listenspeicher. Die Annotation eines von einem Aufruf zurückgegebenen Werts als `[Byte; N]` kopiert diesen Wert nicht von selbst in einen zusammenhängenden Byte-Puffer. Der direkte Byte-Zugriff muss für die tatsächliche Pufferkonstruktion und das Ziel-Backend dem [Byte-Puffer-Vertrag](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md) folgen.

```verum
let mut buf: [Byte; 128] = [0; 128];   // gepackt, ABI-zusammenhängend
let ptr = buf.as_ptr();                 // adressiert buf[0], keinen Header
```

Für den obigen gepackten Puffer liefern `.as_ptr()` / `.as_mut_ptr()` die Adresse des ersten Elements, unabhängig davon, ob sie auf dem Puffer oder einem Subslice aufgerufen werden. Die Indexarithmetik gilt: Der Zeiger von `&buf[1..]` liegt exakt ein Byte hinter dem Zeiger von `&buf[..]`.

## Funktionstypen {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

Funktions**typen** umfassen:

- einen optionalen `async`-Marker,
- Parametertypen,
- Rückgabetyp,
- die Kontextklausel `using [...]`,
- Rang-2 / universelle Quantifizierung für höherstufige Typen:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (der Aufrufer wählt `R` _nicht_ — die Funktion muss für jedes `R` funktionieren).

Das Ergebnis von `async fn(A) -> B` ist `B`: Sein Aufruf konstruiert kein implizites Future. Ein synchrones Callable kann einen asynchronen Callable-Parameter erfüllen; umgekehrt muss der synchrone Vertrag nachgewiesen sein. Keine der beiden Annotationen verspricht Reinheit. `using [...]` beschreibt Laufzeit-Kontextabhängigkeiten, getrennt von inferierten Berechnungseigenschaften. Typisierte Fehlergrenzen gehören zu Funktionsdeklarationen; `throws(E)` ist keine Callable-Typsyntax.

## Typaliase {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Aliase sind transparent — der Compiler behandelt `UserId` und das zugrunde liegende verfeinerte `Int` bei der Unifikation als denselben Typ.

Ein statischer Aufruf über einen Typalias behält die Parametertypen und Berechnungseigenschaften der ausgewählten Methode bei. Ein synchroner Callback kann dieselbe synchrone Methode über beide Schreibweisen aufrufen. Ein über einen Alias erreichter Nutzdaten-Konstruktor prüft ebenfalls die Berechnungen in seinen Argumenten.

Eine generische Fabrik kann einen Record zurückgeben, der einen Callback hält. Beispielsweise kann `Rule<Int>.new(even)` die benannte Funktion `even` in einem `Rule<Int>` speichern. Eine Fabrik, die ein ausgeliehenes Argument speichert, überträgt auch dessen Lebensdauer in den zurückgegebenen Record.

Der Sprachbereich umfasst die Low-Level-Aliase `Epoch` (`Int`), `u32` (`UInt32`) und `RawPtr` (`*mut Int`). Deklarierte Typparameter, lokale Typdeklarationen und explizit eingebundene Typen können diese Namen überschatten. Qualifizierte Archivdeklarationen behalten ihren Eigentümer bei, anstatt einen Sprachalias über einen übereinstimmenden Kurznamen zu ersetzen.

Die VBC-ABI-Repräsentation eines rohen Zeigers ist opak. Sein Layout allein begründet weder Besitz noch einen typisierten Kopier-/Destruktionszeugen. Quellfeld-Metadaten behalten einen semantischen Typ nur dann bei, wenn jede Komponente eine deklarierte Repräsentation hat; siehe `crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

> **Hinweis:** Typdefinitionen auf oberster Ebene verwenden `is`, nicht `=`. Die `=`-Form ist für **Bindungen assoziierter Typen innerhalb von `implement`- / `protocol`-Blöcken** reserviert (z. B. `type Item = WatchEvent<T>;` innerhalb eines `implement Iterator for Watch { … }`). Die vollständigen Regeln finden Sie in der [Grammatikreferenz — Typdefinitionen](../reference/grammar-ebnf.md#2-4-type-definitions-unified-is-syntax).

## Newtypes {#newtypes}

Ein Newtype ist ein eigenständiger nominaler Typ über einer einzelnen Nutzlast:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` ist ohne Konvertierung NICHT an `Fahrenheit` zuweisbar.
```

Newtypes verwenden die Laufzeitrepräsentation ihrer Nutzlast. Wertkopien und strukturelle Bereinigung folgen den deklarierten Besitzregeln der Nutzlast; eine affine oder lineare Nutzlast wird nicht kopierbar. Siehe [Kopieren besessener Werte](./references.md#copying-owned-values).

Typisierte Destruktion weist derzeit eine explizite `Drop`-Implementierung auf einem transparenten Newtype zurück. Sie umgeht den deklarierten Destruktor nicht, indem sie stillschweigend nur die Nutzlast verwirft.

## Unit-Typ {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Ein gewöhnlicher benannter Unit-Typ hat Größe und Stride null sowie eine Ausrichtung von einem Byte. Ein generischer Unit-Typ hat für jedes Typargument dasselbe Layout.

## Existenzielle (opake) Typen {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

Der Aufrufer sieht _irgendeinen_ Typ, der `Iterator<Item = Int>` implementiert, ohne dass der konkrete Typ in die Signatur durchsickert.

## Dynamische (Protokoll-)Objekte {#dynamic-protocol-objects}

```verum
let shapes: List<dyn Drawable> = [Circle(1.0), Square(2.0)];
```

`dyn P` ist ein laufzeitpolymorpher Zeiger. `List<T>` wird aus einem Array-Literal mit der kanonischen `[a, b, c]`-Syntax konstruiert — kein `list!`-Makro, kein `List.from_array`; der Compiler koerziert das Array-Literal an der `let`-Bindungsgrenze. Siehe **[Protokolle](/de/docs/language/protocols)** für Hinweise, wann eine generische Schranke vorzuziehen ist.

## Generics {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Schranken werden mit `:` geschrieben und mit `+` kombiniert. Negative Schranken verwenden `!`:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Siehe **[Generics](/de/docs/language/generics)** für die vollständige Typparameter-Syntax.

## Verfeinerungstypen (Vorschau) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Behandelt in **[Verfeinerungstypen](/de/docs/language/refinement-types)**.

## Abhängige Typen (Vorschau) {#dependent-types-preview}

```verum
// Sigma-Typ — längenindizierter Vektor
type Vec is n: Int, data: [Int; n];

// Pfadtyp-Konstruktor (kubische HoTT): der Typ von Pfaden
// von `a` nach `b` im Träger `A`.
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Behandelt in **[Abhängige Typen](/de/docs/language/dependent-types)**.

## Where-Klauseln {#where-clauses}

Einschränkungen, die am Ende natürlicher stehen:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Affine Typen {#affine-types}

```verum
type affine Resource is { handle: Int, ... };
// Ein `Resource`-Wert muss genau null- oder einmal verwendet werden — niemals
// dupliziert. Der Compiler erzwingt dies.
```

## Fähigkeitsbeschränkte Typen {#capability-restricted-types}

CBGR-Referenzen tragen eine monoton abschwächende Fähigkeitsmenge aus den acht Bits `READ | WRITE | EXECUTE | DELEGATE | REVOKE | BORROWED | MUTABLE | NO_ESCAPE`. Eine fähigkeitsbeschränkte Referenz deklariert, welche Teilmenge sie trägt:

```verum
type DatabaseReadOnly is Database with [READ];
type DatabaseFull     is Database with [READ, WRITE];

fn analyse(db: Database with [READ]) -> Stats { ... }
```

Eine Fähigkeitsmenge schränkt ein, welche Methoden auf dem Wert aufrufbar sind; das Verkleinern der Menge (`db.readonly()`) ist immer erlaubt, das Erweitern jedoch nicht — der Compiler erzwingt bei jeder Konvertierung eine monotone Abschwächung. Siehe **[Architektur → CBGR-Interna](/de/docs/architecture/cbgr-internals#capability-bits)** für die vollständige 8-Bit-Tabelle.
