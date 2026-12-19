---
sidebar_position: 2
title: Syntax
description: "Die vollständige lexikalische und syntaktische Oberfläche von Verum."
locale: "de"
canonicalId: "language/syntax"
canonicalSha256: "275d43e5ead39b76"
slug: "/de/docs/language/syntax"
---

# Syntax {#syntax}

Die konkrete Syntax von Verum wird durch die
[Grammatikreferenz](/de/docs/reference/grammar-ebnf) definiert. Diese Seite ist der
leserfreundliche Rundgang — eine Ebene unterhalb der Grammatik und eine Ebene oberhalb
der Dokumentation einzelner Features.

## Lexikalische Struktur {#lexical-structure}

### Schlüsselwörter {#keywords}

Nur drei Schlüsselwörter sind **reserviert** und können nicht als Bezeichner verwendet werden:

```
let   fn   is
```

Die übrigen 109 Schlüsselwörter sind **kontextuell** — sie sind Schlüsselwörter dort, wo
die Grammatik sie erwartet, und anderswo gewöhnliche Bezeichner. Beispielsweise
ist `async` nur vor `fn` oder am Anfang eines
Blockausdrucks ein Schlüsselwort; ansonsten ist es ein gültiger Variablenname.

Kategorien kontextueller Schlüsselwörter (siehe [Schlüsselwörter](/de/docs/reference/keywords)
für die vollständige Liste):

| Kategorie           | Mitglieder (Auszug)                                                  |
|---------------------|----------------------------------------------------------------------|
| **Primär**          | `type`, `where`, `using`                                             |
| **Kontrollfluss**   | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Async**           | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modifikatoren**   | `pub`, `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `default` |
| **Sichtbarkeit**    | `public`, `internal`, `protected`, `private`                         |
| **Modul**           | `module`, `mount`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `crate`, `as`, `provide`, `ffi` |
| **Verträge**        | `ensures`, `requires`, `invariant`, `decreases`, `result`, `some`    |
| **Beweis**          | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `tactic` |
| **Typen**           | `affine`, `linear`, `stream`, `tensor`, `dyn`, `checked`, `view`, `Self`, `Type`, `Level`, `universe` |
| **Werte**           | `true`, `false`, `null`                                              |

Die vollständige Aufzählung ist normativ und befindet sich unter
**[Schlüsselwörter](/de/docs/reference/keywords)**.

### Bezeichner {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Bezeichner sind Folgen aus Unicode-Buchstaben, Ziffern und Unterstrichen,
die mit einem Buchstaben oder Unterstrich beginnen. Typnamen und Konstruktoren
verwenden konventionell `UpperCamelCase`; Funktionen und Variablen verwenden
`snake_case`; Konstanten verwenden `SCREAMING_SNAKE_CASE`. Diese Konventionen
werden vom Compiler nicht erzwungen.

### Numerische Literale {#numeric-literals}

Ganzzahl- und Gleitkommaliterale dürfen Unterstriche als Zifferntrennzeichen
sowie optionale Typsuffixe enthalten.

```verum
42             // Int (Standard)
42i32          // i32
42u64          // u64
1_000_000      // Unterstrich als Trennzeichen
0xFF           // hexadezimal
0o77           // oktal
0b1010         // binär
0xDEAD_BEEF    // hexadezimal mit Trennzeichen
0xFFu8         // hexadezimal mit Suffix

3.14           // Float (Standard, f64)
3.14f32        // f32
2.7e-3         // wissenschaftlich
1.5e10f64      // explizites f64
```

Ganzzahlsuffixe:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Gleitkommasuffixe:

```
f32  f64
```

### Zeichenkettenliterale {#string-literals}

Vier Formen:

```verum
"hello"                           // einfach, Escape-Sequenzen verarbeitet
"""raw
multiline
no \n escapes"""                  // roh, mehrzeilig

b"bytes only, ASCII"              // Byte-String — erzeugt &[Byte]
f"interpolated {expr}"            // Format-Literal — Einsetzungen geprüft
```

Byte-String-Literale erzeugen unveränderliche `&[Byte]`-Werte. Ihre Länge umfasst
eingebettete Nullbytes. Eine `\xNN`-Escape-Sequenz kodiert ein Byte. Eine veränderliche
Bindung erlaubt das Ersetzen der Referenz, während der schreibgeschützte Speicher des Literals
erhalten bleibt.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` ist ein **Kompilierzeit-Desugar**, das in ein
interpoliertes Zeichenkettenliteral umgeschrieben wird und exakt dieselbe Lowering-Pipeline
wie `f"…"` nutzt. Beide Formen erzeugen einen `Text`-Wert.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (Formatangabe wird entfernt)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Unterstützte Platzhalterformen in `format`:

| Form         | Bedeutung                             |
|--------------|---------------------------------------|
| `{}`         | anonyme positionale Einsetzung        |
| `{:spec}`    | anonym mit Angabe (Angabe verworfen)  |
| `{{` / `}}`  | maskierte literale `{` / `}`          |

Positionale (`{0}`) und benannte (`{x}`) Platzhalter werden vom
`format(...)`-Desugar **nicht** unterstützt. Verwenden Sie für benannte Einsetzungen direkt `f"{x}"`.

Stelligkeitsregel: Die Anzahl der `{…}`-Platzhalter muss gleich der Anzahl der
nach `fmt` übergebenen Argumente sein. Eine Abweichung lässt den Aufruf unverändert —
die Typprüfung meldet dann `undefined function: format`.

### Formatangaben in `f"…"` {#format-specifiers-in-f}

Im Gegensatz zum `format(...)`-Desugar oben — der Formatangaben verwirft — **rendert** ein
f-String-Literal sie. Die folgenden Formen werden auf den interpolierten Wert
angewendet:

| Angabe | Wirkung | Beispiel → Ausgabe |
|--------|---------|--------------------|
| `{:?}` | Debug-Repräsentation | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Hexadezimal, klein / groß | `f"{255:x}"` → `ff` |
| `{:b}` | Binär | `f"{5:b}"` → `101` |
| `{:o}` | Oktal | `f"{8:o}"` → `10` |
| `{:N}` | Mindestbreite `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Mit Nullen aufgefüllte Breite | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Links- / rechtsbündig | `f"[{42:<6}]"` → `[42    ]` |
| `{:.N}` | Gleitkomma-Genauigkeit (N Nachkommastellen) | `f"{3.14159:.2}"` → `3.14` |
| `{:^N}` | Zentriert | `f"[{42:^6}]"` → `[  42  ]` |
| `{:+}` | Explizites Vorzeichen | `f"{42:+}"` → `+42` |

Zahlen werden standardmäßig rechtsbündig ausgerichtet; `<`/`>`/`^` überschreiben dies. Genauigkeit und
Breite lassen sich kombinieren (`f"{3.14159:8.2}"` → `    3.14`).

Die obigen Zeilen sind durch Formatierungsproben abgedeckt; sowohl Zentrierung als auch das
`+`-Flag, die diese Seite früher als „noch in Verdrahtung“ führte, funktionieren beide.

:::note{title="`{:e}` wird akzeptiert und ignoriert"}
`f"{31415.9:e}"` gibt `31415.9` aus, nicht `3.14159e4` — die Formatangabe wird
geparst und verworfen statt abgelehnt, sodass ein Programm, das wissenschaftliche Notation anfordert,
ohne Diagnose einfache Notation erhält. Die Protokolle `LowerExp` / `UpperExp`
existieren in `core/text/format.vr`, doch nichts routet zu ihnen.

Dies fällt besonders dort ins Gewicht, wo die einfache Darstellung unbrauchbar ist: `Float.max`
gibt 309 Dezimalziffern aus.
:::

Die **einzige** Regel für verdoppelte Anführungszeichen bei rohen mehrzeiligen Literalen:

```verum
r1 = """content with " inside""";        // in Ordnung — einzelnes Anführungszeichen ok
r2 = """""value""""";                    // """ innen: verdoppelt als """"
```

Inhalt in dreifachen Anführungszeichen ist roh (`\n`, `\t`, `\x00` sind literale Zeichen),
mit Ausnahme der `${...}`-Interpolation, die immer interpoliert.

### Getaggte Literale {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Getaggte Literale werden durch die Grammatik des Tags **zur Kompilierzeit validiert**
und erzeugen typisierte Werte (`JsonValue`, `SqlQuery`, `Regex`, `Url`,
`DateTime`, `IpAddress`…). Siehe
**[Getaggte Literale](/de/docs/language/tagged-literals)** für die vollständige
Registrierung.

### Zeichenliterale {#character-literals}

```verum
'a'          // einfach
'\n'         // Escape-Sequenz
'\\'         // Backslash
'\''         // Apostroph
'\x7F'       // hexadezimal
'\u{1F600}'  // Unicode-Skalarwert über hexadezimalen Codepunkt
```

### Escape-Sequenzen {#escape-sequences}

| Escape        | Bedeutung             |
|---------------|-----------------------|
| `\n`          | Zeilenumbruch         |
| `\r`          | Wagenrücklauf         |
| `\t`          | Tabulator             |
| `\0`          | Nullbyte              |
| `\a`          | Glocke                |
| `\b`          | Rückschritt           |
| `\f`          | Seitenvorschub        |
| `\v`          | Vertikaltabulator     |
| `\\`          | Backslash             |
| `\'`          | Apostroph             |
| `\"`          | Anführungszeichen     |
| `\xNN`        | Hex-Byte              |
| `\u{NN..NN}`  | Unicode-Codepunkt     |

Escape-Sequenzen werden in `"..."` und `f"..."` verarbeitet, **nicht** aber in `"""..."""` oder
getaggten rohen Literalen.

### Boolesche Literale {#boolean-literals}

```verum
true   false
```

### Kontextadaptive Literale {#context-adaptive-literals}

Eine kleine Gruppe nicht-textueller Literale besitzt eine eigene Syntax:

```verum
#FF0000             // Hex-Farbe (RGB — 6 Hex-Ziffern)
#FF0000FFu8         // RGBA — 8 Hex-Ziffern
@tag                // At-Literal (Tag-Wert)
$identifier         // Dollar-Literal (Shell-/Makrovariable)
```

### Kommentare {#comments}

```verum
// Zeilenkommentar
/* Blockkommentar, keine Verschachtelung — endet beim ersten */ */
/// Dok-Kommentar — gehört zum nachfolgenden Element
//! innerer Dok-Kommentar — gehört zum umschließenden Element
```

### Operatoren {#operators}

Die vollständige Präzedenztabelle finden Sie unter
**[Operatoren](/de/docs/reference/operators)**. Die übergeordneten Familien:

| Familie             | Operatoren                                       |
|---------------------|--------------------------------------------------|
| Arithmetik          | `+` `-` `*` `/` `%` `**`                         |
| Vergleich           | `==` `!=` `<` `>` `<=` `>=`                      |
| Logisch             | `&&` `\|\|` `!`                                  |
| Bitweise            | `&` `\|` `^` `<<` `>>` `~`                       |
| Zuweisung           | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Bereich             | `..` `..=`                                       |
| Pipe                | `\|>`                                            |
| Komposition         | `>>` `<<`                                        |
| Pfeil               | `->` `=>`                                        |
| Optional            | `?.` `??` `?`                                    |
| Pfad/Mitglied       | `.` `::`                                         |

Besondere Operatoren mit schlüsselwortähnlichem Verhalten:

- `is` — Mustertest (`value is Some(x)`, `x is Int`).
- `as` — Typzuschreibung (`x as Int`, `x as &T`).
- `.await` — Warten auf ein Future (`fut.await`).

## Top-Level-Elemente {#top-level-items}

Eine Datei (Modul) ist eine Folge von Elementen. Ein **Element** ist eines der folgenden:

```verum
mount core.io;                             // Import (Stdlib-Modul)
public type Color is Red | Green | Blue;   // Typdefinition
public const MAX: Int = 1024;              // Konstante
public static mut LOG_LEVEL: Int = 0;      // veränderliche Static-Variable
module net { /* verschachteltes Modul */ } // Submodul
fn main() { /* … */ }                      // Funktion (kein ctx für Built-ins nötig)
implement Display for Color { /* … */ }    // Protokollimplementierung
context Database { /* … */ }               // Kontextdefinition
type Serializable is protocol { /* … */ }; // Protokoll (als Typart)
extern "C" { fn c_fn(x: Int) -> Int; }     // FFI
ffi OpenSSL extends Crypto { /* … */ }     // FFI-Grenze
pattern Even(n: Int) -> Bool = n % 2 == 0; // aktives Muster
meta fn sql_query(input: tt) { /* … */ }   // Meta-(Makro-)Definition
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
    proof by auto;                         // Theorem
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C>(c: C) -> Bool
    ensures true;                          // Framework-Axiom
@verify(formal) fn critical() { /* … */ }  // annotiertes Element
```

### Sichtbarkeit {#visibility}

`public` und `pub` sind äquivalent. Der Modul-Zugriffsprüfer unterscheidet
diese Formen, sobald eine Deklaration ihn erreicht:

- `pub` — für jedes Modul sichtbar.
- `pub(cog)` — innerhalb desselben Cogs sichtbar; `pub(crate)` ist eine akzeptierte Schreibweise.
- `pub(super)` — nur für das unmittelbar übergeordnete Modul sichtbar.
- `pub(in path)` — innerhalb des benannten Moduls und seines Teilbaums sichtbar.
- *(keine)* oder `private` — privat für das definierende Modul.
- `internal` und `protected` — werden vom aktuellen Prüfer auf das definierende Modul
  beschränkt. `internal` ist kein Alias von `pub(cog)`; `protected` gewährt
  keinen Zugriff für implementierende Typen oder Submodule.

Quellimporte können eingeschränkte Deklarationen ablehnen, bevor diese Regeln
angewendet werden, und manche Projektladepfade bewahren ihre Einschränkungen nicht.
Siehe **[Module → Sichtbarkeit](/de/docs/language/modules#visibility)** für die
Einschränkungen bei Importen und qualifizierten Zugriffen.

### Attribute an Elementen {#attributes-on-items}

Elementen können ein oder mehrere `@`-Attribute vorangestellt werden:

```verum
@derive(Debug, Clone, Eq)
@repr(C)
pub type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Siehe **[Attribute](/de/docs/language/attributes)** und
**[reference/attribute-registry](/de/docs/reference/attribute-registry)**.

## Ausdrucksorientiert {#expression-oriented}

Fast alles ist ein Ausdruck. `if`, `match`, `{}`, `loop` und
Kontrollfluss-Schlüsselwörter erzeugen allesamt Werte.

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
behandelt jeden Ausdruck, der ihnen folgt, als unerreichbar.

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
let Some(user) = find(id) else {   // `let else` — bei Musterfehlschlag divergieren
    return not_found();
};
counter += 1;                      // Zuweisung
(a, b) = (b, a);                   // destrukturierende Zuweisung
defer cleanup();                   // läuft immer beim Verlassen des Gültigkeitsbereichs
errdefer log_error();              // läuft nur beim Verlassen mit Fehler
provide Clock = SystemClock.new(); // Kontextbereitstellung
foo();                             // Ausdrucksanweisung
```

Anweisungen enden mit `;`, außer blockartigen Ausdrücken in Anweisungsposition
(`if`, `match`, `loop`, `{}`), die automatisch abschließen.

### Musterpositionen {#pattern-positions}

Muster erscheinen in:

- `match`-Zweigen
- `let`-Bindungen
- Funktionsparametern
- `if let`- / `while let`-Bedingungen
- `for`-Schleifenbindungen
- `let else` (widerlegbar)
- Zielen destrukturierender Zuweisungen

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Siehe **[Muster](/de/docs/language/patterns)** für die vollständige Grammatik.

## Zeilenenden und Semikolons {#line-endings-and-semicolons}

Semikolons trennen Anweisungen. Der letzte Ausdruck in einem Block ist dessen
Wert und wird **nicht** von einem `;` gefolgt. Das Hinzufügen eines `;` macht ihn zu einer
Anweisung, die zu `()` ausgewertet wird.

```verum
fn two() -> Int { 1 + 1 }          // gibt 2 zurück
fn unit() -> ()  { 1 + 1; }        // gibt () zurück
```

Zeilenenden sind nicht signifikant — ein Verum-Programm ist unempfindlich dagegen,
ob Anweisungen über eine oder viele Zeilen verteilt sind.

## Pfade {#paths}

Ein **Pfad** ist eine mit Punkten getrennte Folge von Bezeichnern, die ein Element benennt:

| | |
|---|---|
| `core.io.print` |  |
| `core.collections.Map` |  |
| `core.math.frameworks.lurie_htt.sheafification_is_infinity_topos` |  |
| `self.field` |  |
| `super.function` |  |
| `crate.types.User` |  |

Wurzeln:

- `core` — die Wurzel der Standardbibliothek (das Paket, das mit jeder Verum-Installation
  ausgeliefert wird: `core.io`, `core.collections`, `core.math`, `core.async`,
  `core.net`, `core.security`, ...).
- `crate` — die Wurzel des aktuellen Cogs.
- `self` — das aktuelle Modul.
- `super` — das übergeordnete Modul.

## Generics und Typargumente {#generics-and-type-arguments}

Typparameter werden in spitzen Klammern nach dem Elementnamen geschrieben:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

Der Aufruf mit expliziten Typen verwendet dieselben spitzen Klammern — sowohl in Typposition
als auch als Typargumente an der Aufrufstelle:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum hat **keinen Turbofish im Rust-Stil**: Die Syntax `::<T>` ist kein
Token in [`grammar/verum.ebnf`](../reference/grammar-ebnf.md). Die
Grammatik unterscheidet `foo<T>(args)` von `foo < T` allein durch Lookahead.

## `using`-Kontextklauseln {#using-context-clauses}

Die `using [...]`-Klausel erscheint nach dem Rückgabetyp einer Funktion
oder eines Funktionstyps:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

Ein einzelner Kontext kann auf die eckigen Klammern verzichten:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

Die vollständige Syntax unterstützt **negative**, **bedingte**, **transformierte**
und **aliasierte** Kontextspezifikationen:

```verum
fn pure() using [!IO, !Random, !State<_>]            // negativ — darf nicht verwendet werden
fn maybe_track() using [Analytics if cfg.prod]       // bedingt
fn tx() using [Database.transactional()]             // transformiert
fn dual() using [Database as primary,                // aliasiert
                 Database as replica]
```

:::note{title="`transactional()` ist die SYNTAX, kein ausgelieferter Transformer"}
Die transformierte Form ist echte Grammatik —
`transformed_context = context_path, context_transform, {…}` mit
`context_transform = '.', identifier, ['(', [transform_args], ')']` in
`grammar/verum.ebnf` — und sie wird geparst; eine Konformitätsspezifikation schreibt
`using TransactionalContexts = [Database.transactional(), Cache.scoped()]`.

Aber `transactional` ist kein Transformer, den `core/` bereitstellt. Ebenso wenig
`scoped`. Die Transformationsposition akzeptiert jeden Bezeichner, und die
Standardbibliothek liefert keinen für diese Stelle aus, sodass die obige Zeile eher die
Form zeigt als einen Aufruf, den Sie heute ausführen können. (Sie liest sich als laufendes
Beispiel auf dieser Seite und im eigenen Dok-Kommentar von `core/context/provider.vr`,
woher sie auch stammt.)
:::

Siehe **[Kontextsystem](/de/docs/language/context-system)** für Einzelheiten.

## `where`-Klauseln {#where-clauses}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    requires from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }
```

Drei `where`-Varianten für Schranken / abhängige Typisierung — plus
verwandte Vertragsklauseln, die ihre eigenen Schlüsselwörter verwenden:

- `where T: Bound` — generische Einschränkungen.
- `where meta ...` — Kompilierzeit-Invarianten über generische Parameter.
- `requires ...` / `ensures ...` — Vertragsspezifikationen. Dies
  sind **bloße** Klauseln in eigenen Signaturzeilen; jede
  Vorbedingung erhält ihr eigenes `requires`, jede Nachbedingung erhält
  ihr eigenes `ensures` (keine Komma-Verbindung in einer Zeile). `where
  requires`- / `where ensures`-Formen, die das Schlüsselwort mit
  `where` kombinieren, werden **nicht** geparst — siehe
  [Verifikation → Verträge](/de/docs/verification/contracts) für die
  vollständige Grammatik und die Zusammenfassung der beiden Fallstricke.

## Annotationen und Verfeinerungen {#annotations-and-refinements}

Typen und Funktionen können Verfeinerungen tragen (Prädikate, die gelten müssen):

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Siehe **[Verfeinerungstypen](/de/docs/language/refinement-types)**.

## Zuweisungen {#assignments}

Destrukturierende Zuweisungen verwenden die Mustergrammatik wieder. Siehe
**[Destrukturierung](/de/docs/language/destructuring)** für die vollständige Matrix
der Formen.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Was diese Seite auslässt {#what-this-page-omits}

Viele Features haben ihre eigenen dedizierten Seiten. Diese Seite deckt nur die
**strukturelle** Oberfläche ab — die Form der Grammatik und die Regeln für
Terminale. Semantik und Details:

- Typen: **[Typen](/de/docs/language/types)**
- Funktionen: **[Funktionen](/de/docs/language/functions)**
- Muster: **[Muster](/de/docs/language/patterns)**
- Speicher: **[Referenzen](/de/docs/language/references)**
- Async: **[Async & Nebenläufigkeit](/de/docs/language/async-concurrency)**
- Kontexte: **[Kontextsystem](/de/docs/language/context-system)**
- Beweise: **[Beweis-DSL](/de/docs/language/proof-dsl)**

## Siehe auch {#see-also}

- **[Grammatik (EBNF)](/de/docs/reference/grammar-ebnf)** — normative Grammatik.
- **[Schlüsselwörter](/de/docs/reference/keywords)** — vollständige Schlüsselwortliste.
- **[Operatoren](/de/docs/reference/operators)** — Präzedenztabelle.
- **[Getaggte Literale](/de/docs/language/tagged-literals)** — Tag-Registrierung.
