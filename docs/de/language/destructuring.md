---
sidebar_position: 31
title: Destrukturierung
description: "Tupel-, Array-, Record- und verschachtelte Destrukturierung in `let`, Zuweisungen und Parametern."
locale: "de"
canonicalId: "language/destructuring"
canonicalSha256: "1d92d4f71d4b32d5"
slug: "/de/docs/language/destructuring"
---

# Destrukturierung {#destructuring}

Verum erlaubt Muster auf der linken Seite von `let`-Bindungen, Zuweisungen, zusammengesetzten Zuweisungen und Funktionsparametern. Diese Seite ist die vollständige Grammatik- und Semantikreferenz; die Musterformen selbst sind unter [Muster](/de/docs/language/patterns) beschrieben.

Die gemeinsame Eigenschaft: Überall dort, wo ein Bindungsname zulässig ist, ist auch ein strukturelles Muster zulässig.

## Destrukturierendes `let` {#destructuring-let}

### Tupel {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Komponenten ignorieren:
let (first, _, _, fourth) = four_tuple();

// Ein-Element-Tupel erfordert ein abschließendes Komma:
let (a,) = (5,);
```

Das Destrukturieren eines benannten, besessenen affinen oder linearen Tupels
(einschließlich Funktionsparametern, Teilmustern wie `let (key, _) = entry;`
und transparenter Typaliase) überträgt das Eigentum jeder gebundenen Komponente
direkt ohne Klonen und bereinigt übersprungene Komponenten am Gültigkeitsbereichsende
sowohl auf Stufe 0 als auch unter Stufe-1-AOT:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // verschiebt `first`; bereinigt das übersprungene zweite Element
    first
}
```

Uneingeschränkte Tupel werden weiterhin normal kopiert; der Versuch, ein
affines oder lineares Element über eine dereferenzierte Ausleihe zu verschieben,
wird zurückgewiesen.

### Arrays und Slices {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // Rest verwerfen
let [.., last] = list;                      // nur das letzte Element nehmen
let [a, b, .., y, z] = list;                // Präfix und Suffix

// Exakte Größe — die Annotation gibt die Länge an:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Längenprüfung und Initialisierung"}
**Die Länge wird geprüft.** Ein Muster, dessen Länge nicht mit `[T; N]` übereinstimmt, erzeugt `error<E400>: this pattern binds 2 element(s), but the type is [_; 3]`.

Eine Array-Annotation mit fester Größe bewahrt den Initialisierer, einschließlich der von Funktionsaufrufen zurückgegebenen Werte.

Ein Slice-Muster ist eine **untere** Schranke, sodass nur eine Überschreitung der Länge ein Fehler ist: `[first, ..]`, `[.., last]` und `[a, .., z]` gegen `[Int; 3]` sind alle zulässig, während `[a, b, c, d, ..]` zu `error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]` führt.
:::

`..` darf höchstens **einmal** pro Muster vorkommen. `..tail` bindet den verbleibenden Slice; ein bloßes `..` verwirft ihn.

### Records {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // gleichnamige Felder binden
let Point { x, y, .. } = origin();           // zwei entnehmen, z verwerfen
let Point { x: px, y: py, .. } = origin();   // beim Binden umbenennen
```

Die Record-Destrukturierung erfordert den Pfad zum Typ:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Varianten {#variants}

Die Destrukturierung von Varianten kombiniert Record- und Tupelformen:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev;                   // Tupel-Variante
let Event.Keypress { code, modifiers } = ev; // Record-Variante
let Event.Tick = ev;                         // Unit-Variante
```

## Destrukturierende Zuweisung {#destructuring-assignment}

Bestehende Bindungen auf der linken Seite lassen sich mit denselben Mustern **neu zuweisen**:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // paralleler Tausch

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // Zuweisung an Array-Positionen
```

Record-destrukturierende Zuweisung:

```verum
let mut cfg = Config.default();
Config { timeout, .. } = load_override();    // Feld timeout aktualisieren
```

### Zusammengesetzte Zuweisung mit Destrukturierung {#compound-assignment-with-destructuring}

Zusammengesetzte Operatoren werden komponentenweise angewendet:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Wenn eine Destrukturierung fehlschlagen kann — ein widerlegbares Muster (refutable pattern) — verwenden Sie `let else`, um einen divergierenden Ausweichzweig zu erzwingen:

```verum
let Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// Der `else`-Block muss divergieren (return, continue, break, panic usw.)
```

Nach `let else` ist die Bindung im Gültigkeitsbereich und hat den **verengten** Typ: `user: User` (nicht `Maybe<User>`).

Temporäre Prüflinge in `let ... else` bleiben während des gesamten Musterabgleichs im Eigentum und werden sauber freigegeben, falls die Ausführung in den divergierenden `else`-Block eintritt (auch beim Stack-Unwinding). Extrahiert ein `let ... else`-Muster verschachtelte besessene, affine, `Drop`-behaftete oder generische Felder aus einem auslaufenden Temporärwert oder einem affinen/linearen Prüfling (etwa die Nutzlast einer Variante in einem affinen Datensatz), geht das Eigentum einmalig ohne doppeltes Freigeben oder unzulässiges Klonen an die lokalen Bindungen über, während nicht passende oder übersprungene Geschwisterfelder beim Verlassen des Gültigkeitsbereichs auf Ebene 0 und im nativen Ebene-1-AOT genau einmal freigegeben werden.

## `if let`-Ketten {#if-let-chains}

Mehrere widerlegbare Muster können in `if`/`while` mit `&&` verkettet werden:

```verum
if let Some(a) = ra
   && let Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

Die Bindungen akkumulieren: `a` ist bei der Auswertung von `b`s Muster im Gültigkeitsbereich, und beide sind im Rumpf sichtbar. Ein `else`-Zweig sieht **keine** von ihnen.

`while let` funktioniert genauso:

```verum
while let Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Destrukturierung in `for` {#destructuring-in-for}

Schleifenvariablen nutzen die vollständige Muster-Grammatik:

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## Destrukturierung in Funktionsparametern {#destructuring-in-function-parameters}

Das Muster eines Parameters kann ein beliebiges Muster sein:

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn handle(Event.Keypress { code, .. }: &Event) {
    if code == 27 { exit_app(); }
}
```

Muster in Parametern müssen **unwiderlegbar** (irrefutable) sein — sie müssen immer passen. Ein widerlegbares Muster (z. B. eine Variante) an einer Parameterposition ist ein Kompilierungsfehler. Verwenden Sie stattdessen `match` im Rumpf, wenn Sie eine widerlegbare Form benötigen.

## Rest und Ignorieren {#rest-and-ignore}

| Konstrukt  | In Tupeln/Arrays   | In Records            |
|------------|--------------------|-----------------------|
| `_`        | eine Position ignorieren | ein Feld ignorieren |
| `..`       | Mitte ignorieren   | Rest ignorieren       |
| `..name`   | Rest als Slice binden | — (in Records ungültig) |

```verum
let [_, _, x, ..] = items;             // erste zwei ignorieren, drittes binden
let [a, _, b, _, c] = five_slot();     // gerade Positionen überspringen
let Point { x, .. } = pt;              // Records verwenden .. zum Überspringen
```

## Verschachtelte Muster {#nested-patterns}

Muster lassen sich beliebig tief verschachteln:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

Destrukturierung, Zuweisung und `let else` unterstützen allesamt verschachtelte Formen.

## Attribute an Mustern {#attributes-on-patterns}

Einzelne Musterbindungen können Attribute tragen, etwa für Optimierungshinweise oder zur Dokumentation:

```verum
fn process(@unused x: Int, @must_use result: &mut Out) { ... }

let @cold (fallback, recovery) = disaster_path();
```

## Grammatik {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## Siehe auch {#see-also}

- **[Muster](/de/docs/language/patterns)** — Muster-Grammatik und `match`-Zweige.
- **[Aktive Muster](/de/docs/language/active-patterns)** — benutzerdefinierte Musterabgleiche.
- **[Syntax](/de/docs/language/syntax)** — Ausdrücke und Anweisungen.
