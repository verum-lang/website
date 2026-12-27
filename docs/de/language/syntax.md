---
sidebar_position: 2
title: Syntax
description: Die vollständige lexikalische und syntaktische Oberfläche von Verum.
locale: "de"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/de/docs/language/syntax"
---

# Syntax {#syntax}

Die konkrete Syntax von Verum wird durch die
[Grammatikreferenz](/de/docs/reference/grammar-ebnf) definiert. Diese Seite ist
der leserfreundliche Rundgang, eine Ebene unter der EBNF-Grammatik und eine Ebene
über den Referenzseiten der einzelnen Sprachmerkmale.

Wenn Sie von Rust, TypeScript, Go oder C++ kommen, beginnen Sie mit
**[Mental Model & Rosetta Stone](/de/docs/getting-started/mental-model)**
für eine Gegenüberstellung der wichtigsten Oberflächenkonventionen:

- **Eine Typform**: `type Name is ...;` definiert Records, Summentypen, Newtypes, Aliase, Verfeinerungen und Protokolle.
- **Punkte überall**: `.` trennt Module, Typen, Varianten und assoziierte Elemente — Verum verwendet niemals `::`.
- **`@` für die Kompilierzeit, niemals `!`**: Attribute (`@derive(...)`), Meta-Funktionen (`@cfg(...)`) und Makros (`@sql_query(...)`) nutzen `@`; eingebaute Funktionen (`print(...)`, `assert(...)`, `panic(...)`) sind gewöhnliche Aufrufe.
- **Ausdrucksorientierte Blöcke**: `if`, `match`, `loop` und `{ ... }` liefern Werte; ein abschließendes `;` verwirft den Wert eines Blocks zu `()`.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## Syntax-Kurzreferenz {#syntax-quick-reference}

| Konstrukt | Verum-Syntax | Hinweis |
|---|---|---|
| Record (Struct) | `type Point is { x: Float, y: Float };` | Semikolon beendet `type`-Deklarationen |
| Summentyp (Enum) | `type Result<T, E> is Ok(T) \| Err(E);` | Qualifiziert mit `.` (`Result.Ok(v)`) |
| Protokoll (Trait) | `type Show is protocol { fn show(&self) -> Text; };` | Implementiert über `implement Show for T { ... }` |
| Newtype & Verfeinerung | `type Port is Int { 1 <= self && self <= 65535 };` | Statisch oder per SMT geprüft |
| Import | `mount core.collections.{List, Map};` | Überall Punkte — niemals `::` |
| Format-String | `f"x={x}, y={y:.2}"` | Kein `format!`-Makro |
| Eingebaute Funktionen & Makros | `print("hi")`, `assert(ok)`, `@derive(Clone)` | `@` für die Kompilierzeit; niemals `!` |
| Mustertest | `val is Maybe.Some(x)` | Ersetzt `matches!` |

## Lexikalische Struktur {#lexical-structure}

### Schlüsselwörter {#keywords}

Verum hält sein fest reserviertes Kernvokabular klein: Nur **3 Kernschlüsselwörter**
sind in der gesamten Grammatik bedingungslos reserviert:

```
let   fn   is
```

Darüber hinaus werden **51 weitere Schlüsselwörter** in Bindungspositionen
(`let <name> = ...`, Funktionsparameter und Pattern-Bindungen) abgelehnt —
darunter Kontrollfluss-Wörter (`if`, `else`, `match`, `for`, `while`, `loop`,
`return`, `break`, `continue`), Deklarations- und Modifikatorwörter (`type`,
`mount`, `async`, `mut`, `ref`, `const`, `static`, `unsafe`, `public`, `pub`,
`private`, `where`, `move`, `with`, `checked`, `view`) sowie boolesche Literale
(`true`, `false`).

Die übrigen Schlüsselwörter sind **kontextuell** — sie fungieren nur dort als
Schlüsselwörter, wo die Grammatik sie erwartet, und sonst als gewöhnliche
Bezeichner. Zum Beispiel leitet `protocol` in `type Show is protocol { ... };`
ein Protokoll ein und ist in `let protocol = "https";` ein gewöhnlicher
Variablenname.

Schlüsselwort-Kategorien (siehe **[Schlüsselwörter](/de/docs/reference/keywords)**
für die vollständige normative Aufschlüsselung der 3 fest reservierten
Kernschlüsselwörter, der 51 in Bindungsposition abgelehnten Schlüsselwörter und
aller kontextuellen Schlüsselwörter):

| Kategorie              | Repräsentative Mitglieder                                            |
|------------------------|----------------------------------------------------------------------|
| **Fest reserviert**    | `let`, `fn`, `is`                                                    |
| **Primär**             | `type`, `where`, `using`                                             |
| **Kontrolle**          | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Async & Fehler**     | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modifikatoren**      | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **Sichtbarkeit**       | `public`, `pub`, `internal`, `protected`, `private`                  |
| **Modul & Kontext**    | `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **Verträge**           | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some`    |
| **Beweis**             | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **Typen**              | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **Werte**              | `true`, `false`                                                      |

Verum kennt weder ein Schlüsselwort noch ein Literal `null`; Abwesenheit wird durch `Maybe.None` dargestellt. Die vollständige Aufzählung ist normativ und befindet sich unter
**[Schlüsselwörter](/de/docs/reference/keywords)**.

### Bezeichner {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Bezeichner sind Sequenzen aus Unicode-Buchstaben, Ziffern und Unterstrichen,
die mit einem Buchstaben oder Unterstrich beginnen. Typnamen und Konstruktoren
verwenden konventionell `UpperCamelCase`; Funktionen und Variablen verwenden
`snake_case`; Konstanten verwenden `SCREAMING_SNAKE_CASE`. Diese Konventionen
werden vom Compiler nicht erzwungen.

### Numerische Literale {#numeric-literals}

Ganzzahl- und Gleitkommaliterale dürfen Unterstriche als Zifferntrennzeichen
sowie optionale Typsuffixe enthalten.

```verum
42             // Int (Standard, 64-Bit vorzeichenbehaftet)
42i32          // Int32
42u64          // UInt64
1_000_000      // Unterstrich-Trennzeichen
0xFF           // hexadezimal
0o77           // oktal
0b1010         // binär
0xDEAD_BEEF    // hexadezimal mit Trennzeichen
0xFF_u8        // hexadezimal mit Suffix (Unterstrich trennt Hex-Ziffern vom Suffix)

3.14           // Float (Standard, Float64)
3.14f32        // Float32
2.7e-3         // wissenschaftliche Notation
1.5e10f64      // explizites Float64
```

Dezimale, binäre und oktale Ganzzahlliterale akzeptieren direkte Suffixe
(`42u64`, `0b1010u8`) oder durch Unterstrich getrennte Suffixe (`42_u64`).
Hexadezimale Literale erfordern einen Unterstrich vor dem Suffix (`0xFF_u8`),
damit die Hex-Ziffern `a–f` eindeutig bleiben.

Ganzzahl-Suffixe:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Gleitkomma-Suffixe:

```
f32  f64
```

### String-Literale {#string-literals}

Vier Formen:

```verum
"hello"                           // einfacher String, Escapes werden verarbeitet
"""raw
multiline
no \n escapes"""                  // roher mehrzeiliger String

b"bytes only, ASCII"              // Byte-String — erzeugt &[Byte]
f"interpolated {expr}"            // Format-Literal — erzeugt Text
```

Byte-String-Literale erzeugen unveränderliche `&[Byte]`-Werte. Ihre Länge
schließt eingebettete Null-Bytes ein. Eine `\xNN`-Escape-Sequenz kodiert ein
Byte. Wird die Bindung veränderlich gemacht, lässt sich die Referenz ersetzen,
während der schreibgeschützte Speicher des Literals erhalten bleibt.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` ist ein **Kompilierzeit-Desugar**, das in ein interpoliertes
String-Literal umgeschrieben wird und dieselbe Absenkungs-Pipeline wie `f"…"`
teilt. Beide Formen erzeugen einen `Text`-Wert.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (Spezifizierer wird entfernt)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Unterstützte Platzhalterformen in `format`:

| Form         | Bedeutung                                     |
|--------------|-----------------------------------------------|
| `{}`         | anonymer positionaler Splice                  |
| `{:spec}`    | anonym mit Spezifizierer (Spezifizierer verworfen) |
| `{{` / `}}`  | maskiertes literales `{` / `}`                |

Positionale (`{0}`) und benannte (`{x}`) Platzhalter werden vom
`format(...)`-Desugar **nicht** unterstützt. Verwenden Sie `f"{x}"` direkt für
benannte Splices.

Stelligkeitsregel: Die Anzahl der `{…}`-Platzhalter muss gleich der Anzahl der
übergebenen Argumente nach `fmt` sein. Eine Abweichung belässt den Aufruf
unverändert, und die Typprüfung meldet `undefined function: format`.

### Formatspezifizierer in `f"…"` {#format-specifiers-in-f}

Anders als das obige `format(...)`-Desugar — das Spezifizierer verwirft — **rendert
ein f-String-Literal** sie. Die folgenden Formen werden auf den interpolierten
Wert angewendet:

| Spezifizierer | Wirkung | Beispiel → Ausgabe |
|---------------|---------|--------------------|
| `{:?}` | Debug-Darstellung | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Hexadezimal, klein / groß | `f"{255:x}"` → `ff` |
| `{:b}` | Binär | `f"{5:b}"` → `101` |
| `{:o}` | Oktal | `f"{8:o}"` → `10` |
| `{:N}` | Mindestbreite `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Mit Nullen aufgefüllte Breite | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Links- / Rechtsbündig | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | Zentriert | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | Gleitkomma-Genauigkeit (`N` Nachkommastellen) | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | Explizites Vorzeichen | `f"{42:+}"` → `+42` |

Zahlen werden standardmäßig rechtsbündig ausgerichtet; `<`, `>` und `^`
überschreiben die Ausrichtung. Genauigkeit und Breite lassen sich kombinieren
(`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}` wird akzeptiert und ignoriert"}
`f"{31415.9:e}"` gibt `31415.9` aus, nicht `3.14159e4` — der Spezifizierer wird
geparst und verworfen statt abgelehnt, sodass ein Programm, das wissenschaftliche
Notation anfordert, ohne Diagnose eine einfache Dezimalausgabe erhält. Die
Protokolle `LowerExp` und `UpperExp` existieren in `core/text/format.vr`, aber
die Absenkung von Formatspezifizierern dispatcht noch nicht auf sie.
:::

Rohe mehrzeilige Strings (`"""..."""`) verarbeiten keine Escape-Sequenzen und
interpolieren nicht. Eingebettete `"` und `""` erfordern keine Maskierung;
eine Folge von drei oder mehr aufeinanderfolgenden `"` schließt das Literal,
wobei überzählige Anführungszeichen über das schließende `"""` hinaus als
literale abschließende Anführungszeichen erhalten bleiben:

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 schließende Anführungszeichen -> 1 literales " + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 schließende Anführungszeichen -> 2 literale "" + """)
```

Für mehrzeilige Strings mit Interpolation verwenden Sie `f"""..."""` (mit
`{expr}`-Splices und rohen Literalsegmenten) oder getaggte mehrzeilige Literale
wie `sql#"""..."""` (die `${expr}`-Interpolation unterstützen).

### Getaggte Literale {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Getaggte Literale tragen ein Domänen-Tag, das einen nominalen Typ
(`Json`, `SqlQuery`, `Regex`, `Uri`, `DateTime`, `IpAddr`,
`ShellCommand`, …) statt einfachem `Text` zuweist. In der standardmäßigen
CLI-Pipeline erhalten `json#` und `sh#` strukturelle Prüfungen zur Parse-Zeit,
und `sh#` wird direkt zu `ShellCommand` abgesenkt; vollständiges
Inhaltsparsing zur Kompilierzeit über `LiteralRegistry` läuft in
`MacroExpansionPhase` (`verum_compiler::api::compile_with_config`). Siehe
**[Getaggte Literale](/de/docs/language/tagged-literals)** für die
vollständige Registrierung und aktuelle Validierungsgrenzen.

### Zeichenliterale {#character-literals}

```verum
'a'          // einfacher Unicode-Skalar
'\n'         // Escape
'\\'         // Backslash
'\''         // Apostroph
'\x7F'       // Hex-Byte
'\u{1F600}'  // Unicode-Skalar per Hex-Codepunkt
```

Einzelne Byte-Zeichenliterale verwenden ein `b`-Präfix (`b'a'`, `b'\n'`,
`b'\x41'`) und haben den Typ `Byte`.

### Escape-Sequenzen {#escape-sequences}

| Escape        | Bedeutung             |
|---------------|-----------------------|
| `\n`          | Zeilenumbruch         |
| `\r`          | Wagenrücklauf         |
| `\t`          | Tabulator             |
| `\0`          | Null-Byte             |
| `\a`          | Glocke (Bell)         |
| `\b`          | Rückschritt           |
| `\f`          | Seitenvorschub        |
| `\v`          | vertikaler Tabulator  |
| `\\`          | Backslash             |
| `\'`          | Apostroph             |
| `\"`          | Anführungszeichen     |
| `\xNN`        | Hex-Byte              |
| `\u{NN..NN}`  | Unicode-Codepunkt     |

Escapes werden in `"..."` und `f"..."` verarbeitet, jedoch **nicht** in
`"""..."""`, `f"""..."""` oder rohen getaggten Literalen (`tag#"""..."""`).

### Boolesche Literale {#boolean-literals}

```verum
true   false
```

### Kontextadaptive Literale {#context-adaptive-literals}

Hex-Farbliterale besitzen eine eigene eigenständige Literalsyntax:

```verum
#FF0000             // Hex-Farbe (RGB — 6 Hex-Ziffern)
#FF0000FF           // Hex-Farbe (RGBA — 8 Hex-Ziffern)
```

Hex-Farbliterale nehmen 6 (RGB) oder 8 (RGBA) Hex-Ziffern ohne Typsuffix
entgegen. Andere Sigil-Formen gehören zu bestimmten syntaktischen Kontexten
statt zu eigenständigen Literalen: `@name(...)` ruft eine
Compile-Time-Meta-Funktion auf (unbekannte Namen lösen `E0410` aus), und
`$ident` / `${expr}` sind Staging-Splices, die nur innerhalb von
`quote { ... }`- / `meta`-Rümpfen gültig sind (außerhalb `M401`).

### Kommentare {#comments}

```verum
// Zeilenkommentar
/* Blockkommentar /* verschachtelte Blockkommentare werden unterstützt */ */
/// Doc-Kommentar — gehört zum nachfolgenden Element
//! innerer Doc-Kommentar — gehört zum umschließenden Element
```

Blockkommentare (`/* ... */`) **schachteln sauber** in beliebiger Tiefe, sodass
Sie Bereiche auskommentieren können, die bereits Blockkommentare enthalten.

### Operatoren {#operators}

Die vollständige Präzedenz- und Protokoll-Überladungstabelle findet sich unter
**[Operatoren](/de/docs/reference/operators)**. Die übergeordneten Familien:

| Familie             | Operatoren                                        |
|---------------------|---------------------------------------------------|
| Arithmetik          | `+` `-` `*` `/` `%` `**`                          |
| Vergleich           | `==` `!=` `<` `>` `<=` `>=`                       |
| Logisch             | `&&` `\|\|` `!`                                   |
| Bitweise            | `&` `\|` `^` `<<` `>>` `~`                        |
| Zuweisung           | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Bereich             | `..` `..=`                                        |
| Pipe                | `\|>`                                             |
| Pfeil               | `->` `=>`                                         |
| Spezifikation       | `implies` `<->`                                   |
| Optional            | `?.` `??` `?`                                     |
| Pfad / Mitglied     | `.`                                               |

Verum verwendet `.` einheitlich für Modulpfade, assoziierte Elemente,
Variantenkonstruktoren, Feldzugriffe und Methodenaufrufe — niemals `::`.

Spezielle Operatoren mit schlüsselwortähnlichem Verhalten:

- `is` — Pattern- und Typtest (`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — Typkonvertierung / Cast (`x as Int`, `x as &T`).
- `in` — Zugehörigkeitstest (`k in keys`) und Schleifen-/Quantoren-Iteration.
- `.await` — Warten auf ein Future (`fut.await`).

## Top-Level-Elemente {#top-level-items}

Eine Datei (ein Modul) ist eine Folge von Elementen (Items). Ein **Element** ist eines der folgenden:

```verum
mount core.io;                                           // Import (Stdlib-Modul)
public type Color is Red | Green | Blue;                 // Typdefinition
public const MAX: Int = 1024;                            // Konstante
public static mut LOG_LEVEL: Int = 0;                    // veränderliche Static-Variable
module net { /* verschachteltes Modul */ }               // Submodul
fn main() { /* … */ }                                    // Funktion
implement Display for Color { /* … */ }                  // Protokollimplementierung
context Database { /* … */ }                             // Kontextdefinition
layer AppLayer { provide Database = Pool.new(); }        // Kontext-Layer
type Serializable is protocol { /* … */ };               // Protokoll (als Typ-Art)
extern "C" { fn c_fn(x: Int) -> Int; }                   // externer FFI-Block
ffi OpenSSL extends Crypto { /* … */ }                   // FFI-Grenze
pattern Even(n: Int) -> Bool = n % 2 == 0;               // aktives Pattern
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // Meta-Funktion
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // Theorem
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // Framework-Axiom
@verify(formal) fn critical() { /* … */ }                // attributiertes Element
```

### Sichtbarkeit {#visibility}

`public` ist der kanonische Sichtbarkeitsmodifikator (`pub` wird ebenfalls als
gleichwertige Kurzform akzeptiert). Die Modulzugriffsprüfung unterscheidet diese
Formen, sobald eine Deklaration sie erreicht:

- `public` — für jedes Modul sichtbar.
- `public(cog)` — innerhalb desselben Cog sichtbar.
- `public(super)` — nur für das unmittelbare Elternmodul sichtbar.
- `public(in path)` — innerhalb des benannten Moduls und seines Teilbaums sichtbar.
- *(keiner)* oder `private` — privat für das definierende Modul.
- `internal` und `protected` — von der aktuellen Prüfung auf das definierende
  Modul beschränkt. `internal` ist kein Alias für `public(cog)`; `protected`
  gewährt keinen Zugriff für implementierende Typen oder Submodule.

Quellimporte können eingeschränkte Deklarationen ablehnen, bevor diese Regeln
angewendet werden, und einige Projektladepfade bewahren deren Einschränkungen
nicht. Siehe **[Module → Sichtbarkeit](/de/docs/language/modules#visibility)**
für die Einschränkungen bei Importen und qualifizierten Zugriffen.

### Attribute auf Elementen {#attributes-on-items}

Elementen können ein oder mehrere `@`-Attribute vorangestellt werden:

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Siehe **[Attribute](/de/docs/language/attributes)** und
**[Attribut-Registrierung](/de/docs/reference/attribute-registry)**.

## Ausdrucksorientiert {#expression-oriented}

Fast alles ist ein Ausdruck. `if`, `match`, `{}`, `loop` und
Kontrollflusskonstrukte liefern allesamt Werte.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

Ein Block `{ s1; s2; expr }` gibt `expr` zurück. Ein abschließendes `;` wandelt
`expr` in eine Anweisung um, deren Wert `()` ist.

```verum
fn two() -> Int { 1 + 1 }       // gibt 2 zurück
fn unit() -> ()  { 1 + 1; }     // gibt () zurück
```

### Divergierende Ausdrücke {#divergent-expressions}

Ausdrücke, die niemals zurückkehren, haben den Typ `!` (never). Der Compiler
behandelt jeden auf sie folgenden Ausdruck als unerreichbar.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`,
`continue` und `throw` sind divergierend.

## Anweisungen {#statements}

```verum
let x = 42;                        // Bindung
let (a, b) = pair;                 // destrukturierende Bindung
let mut counter = 0;               // veränderliche Bindung
let Some(user) = find(id) else {   // `let else` — bei Pattern-Fehlschlag divergieren
    return not_found();
};
counter += 1;                      // Zuweisung
(a, b) = (b, a);                   // destrukturierende Zuweisung
defer cleanup();                   // läuft immer beim Verlassen des Scopes
errdefer log_error();              // läuft nur beim Verlassen mit Fehler
provide Clock = SystemClock.new(); // Kontextbereitstellung
foo();                             // Ausdrucksanweisung
```

Anweisungen enden mit `;`, außer blockartigen Ausdrücken in Anweisungsposition
(`if`, `match`, `loop`, `{}`), die automatisch terminieren.

### Pattern-Positionen {#pattern-positions}

Patterns erscheinen in:

- `match`-Zweigen
- `let`-Bindungen
- Funktionsparametern
- `if let`- / `while let`-Guards
- `for`-Schleifenbindungen
- `let else` (refutable)
- Zielen destrukturierender Zuweisungen

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Siehe **[Patterns](/de/docs/language/patterns)** für die vollständige Grammatik.

## Zeilenenden und Semikolons {#line-endings-and-semicolons}

Semikolons trennen Anweisungen. Der letzte Ausdruck in einem Block ist sein Wert
und wird **nicht** von `;` gefolgt. Das Hinzufügen eines `;` macht daraus eine
Anweisung, die zu `()` auswertet.

```verum
fn two() -> Int { 1 + 1 }          // gibt 2 zurück
fn unit() -> ()  { 1 + 1; }        // gibt () zurück
```

Zeilenenden sind nicht signifikant — es spielt für ein Verum-Programm keine Rolle,
ob sich Anweisungen über eine oder mehrere Zeilen erstrecken.

## Pfade {#paths}

Ein **Pfad** ist eine punktgetrennte Folge von Bezeichnern, die ein Element benennt:

| Pfad | Rolle |
|------|-------|
| `core.io.print` | Standardbibliotheksfunktion |
| `core.collections.Map` | Standardbibliothekstyp |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | Framework-Axiom |
| `self.field` | Aktuelle Instanz oder aktuelles Modul |
| `super.function` | Element des Elternmoduls |
| `cog.types.User` | Element an der Wurzel des aktuellen Cog |

Wurzeln:

- `core` — die Wurzel der Standardbibliothek, die mit jeder Verum-Installation
  ausgeliefert wird (`core.io`, `core.collections`, `core.math`, `core.async`,
  `core.net`, `core.security`, …).
- `cog` — die Wurzel des aktuellen Cog (Pakets).
- `self` — das aktuelle Modul.
- `super` — das Elternmodul.

## Generics und Typargumente {#generics-and-type-arguments}

Typparameter stehen in spitzen Klammern nach dem Elementnamen:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

Der Aufruf mit expliziten Typen verwendet dieselben spitzen Klammern — sowohl in
Typposition als auch als Typargumente an der Aufrufstelle:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum kennt **keinen Rust-artigen Turbofish**: `::<T>` ist in der
[Grammatikreferenz](/de/docs/reference/grammar-ebnf) keine gültige Verum-Syntax.
Der Parser unterscheidet `foo<T>(args)` von `foo < T` allein durch Lookahead.

## `using`-Kontextklauseln {#using-context-clauses}

Die `using [...]`-Klausel deklariert Laufzeitabhängigkeiten (Kontexte) und steht
kanonisch nach dem Rückgabetyp einer Funktion oder eines Funktionstyps:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

Bei einem einzelnen Kontext können die eckigen Klammern entfallen:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

Die vollständige Syntax unterstützt **negative**, **bedingte**,
**transformierte** und **aliaste** Kontextspezifikationen:

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // negativ — darf nicht verwendet werden
fn maybe_track() using [Analytics if cfg.prod]       // bedingt
fn tx() using [Database.transactional()]             // transformiert
fn dual() using [Database as primary,                // aliast
                 Database as replica]
```

:::note{title="Kontexttransformations-Grammatik vs. ausgelieferte Transformer"}
Die transformierte Kontextform parst in der Grammatik über
`transformed_context = context_path, context_transform, { ... }` mit
`context_transform = '.', identifier, ['(', [transform_args], ')']`. Die
Transform-Position akzeptiert einen beliebigen Bezeichner; Namen wie
`transactional()` und `scoped()` veranschaulichen die grammatikalische Form und
sind keine in `core/` ausgelieferten eingebauten Transformer.
:::

Siehe **[Kontextsystem](/de/docs/language/context-system)** für Einzelheiten.

## `where`-Klauseln und Verträge {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Signatur-Constraints und Vertragsklauseln folgen vier klar unterschiedenen Formen:

- **`where T: Bound`** / **`where type U.Item: Bound`** — generische und
  assoziierte Typ-Constraints.
- **`where meta ...`** — Kompilierzeit-Invarianten über generische Meta-Parameter.
- **Einfaches `requires` / `ensures` / `decreases`** — Vertragsklauseln an
  Funktions- und Theoremsignaturen. Sowohl kommagetrennte Ausdrücke
  (`requires a > 0, b > 0` / `ensures result >= a, result >= b`) als auch
  wiederholte Klauseln auf separaten Zeilen werden geparst und ihre Prädikate
  konjunktiv verknüpft. `decreases m, n` deklariert ein lexikografisches
  Terminierungsmaß.
- **`where ensures ...`** — kompakte Nachbedingungs-Kurzform
  (`where ensures result >= 0` oder kommagetrennt
  `where ensures p1, ensures p2`), praktisch bei einzeiligen Signaturen.
  Vorbedingungen verwenden immer einfaches `requires` (`where requires` parst
  nicht).

Jeder Vertragsklausel darf `@ghost` für reine Beweisspezifikationen
vorangestellt werden, die zur Laufzeit entfernt werden, und die Vertragsliterale
`contract#"..."` / `contract#"""..."""` werden ebenfalls akzeptiert. Siehe
**[Verifikation → Verträge](/de/docs/verification/contracts)** für die
vollständige Vertragssemantik.

## Annotationen und Verfeinerungen {#annotations-and-refinements}

Typen und Funktionen können Verfeinerungen tragen (Prädikate, die gelten müssen):

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Siehe **[Verfeinerungstypen](/de/docs/language/refinement-types)**.

## Zuweisungen {#assignments}

Destrukturierende Zuweisungen verwenden die Pattern-Grammatik wieder. Siehe
**[Destrukturierung](/de/docs/language/destructuring)** für die vollständige
Matrix der Formen.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Was diese Seite auslässt {#what-this-page-omits}

Viele Sprachmerkmale besitzen eigene dedizierte Seiten. Diese Seite behandelt
die **strukturelle** Oberfläche — die Gestalt der Grammatik und die Regeln für
Terminalsymbole. Semantik und Einzelheiten:

- Typen: **[Typen](/de/docs/language/types)**
- Funktionen: **[Funktionen](/de/docs/language/functions)**
- Patterns: **[Patterns](/de/docs/language/patterns)**
- Speicher: **[Speichermodell](/de/docs/language/memory-model)** und **[Referenzen](/de/docs/language/references)**
- Async: **[Async & Nebenläufigkeit](/de/docs/language/async-concurrency)**
- Kontexte: **[Kontextsystem](/de/docs/language/context-system)**
- Beweise: **[Beweis-DSL](/de/docs/language/proof-dsl)**

## Siehe auch {#see-also}

- **[Mental Model & Rosetta Stone](/de/docs/getting-started/mental-model)** — schnelle Syntax-Übersicht von Rust, TypeScript, Go und C++.
- **[Grammatik (EBNF)](/de/docs/reference/grammar-ebnf)** — normative Grammatik.
- **[Schlüsselwörter](/de/docs/reference/keywords)** — vollständige Schlüsselwortliste.
- **[Operatoren](/de/docs/reference/operators)** — Präzedenztabelle.
- **[Getaggte Literale](/de/docs/language/tagged-literals)** — Tag-Registrierung.
