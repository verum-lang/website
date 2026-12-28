---
sidebar_position: 9
title: Metafunktionen
description: Vollständiges Verzeichnis der @-Präfix-Kompilierzeitfunktionen und Compiler-Primitive in Ausdrucksposition.
locale: "de"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/de/docs/reference/meta-functions"
---

# Metafunktionen {#meta-functions}

Verum verwendet das `@`-Präfix durchgängig für Kompilierzeit- und
Compiler-Intrinsic-Konstrukte: Deklarationsattribute (`@derive(Clone)`),
benutzerdefinierte Makros (`@sql_query("...")`) und die hier dokumentierten
**Metafunktionen** in Ausdrucksposition. Ein `!`-Suffix im Rust-Stil existiert
nirgendwo in der Sprache.

Der Compiler validiert jeden `@name(...)`-Aufruf in Ausdrucksposition anhand
eines einzigen autoritativen Registers
(`crates/verum_ast/src/meta_fn.rs::REGISTRY`), das vom Parser
(`verum_fast_parser`), vom Typprüfer (`verum_types`) und vom
VBC-Codegenerator (`verum_vbc`) gemeinsam genutzt wird.

## Mentales Modell und Grammatik {#mental-model-and-grammar}

Die Grammatik zählt einundzwanzig Kernnamen von Metafunktionen direkt unter
`meta_function_name` auf; die übrigen registrierten Formen in Ausdrucksposition
gelangen über `meta_call` in die Ausdrucksposition:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Ein minimales Beispiel, das Kompilierzeitkonfiguration, Token-Stringifizierung
und polymorphe numerische Operationen kombiniert:

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### Durchsetzung des Registers und Diagnosen {#registry-enforcement-and-diagnostics}

Jedes `@name(...)` in Ausdrucksposition wird gegen
`verum_ast::meta_fn::REGISTRY` (sowie den offenen Namensraum `@builtin_*`)
geprüft, bevor die Typinferenz einen Ergebnistyp zuweist. Nichts fällt
stillschweigend auf `Unit` oder `nil` zurück.

| Code | Bedingung | Beispiel |
|------|-----------|---------|
| `E0410` | Unbekannte Metafunktion (harter Kompilierfehler): `@name` ist weder in `verum_ast::meta_fn::REGISTRY` noch in `@builtin_*` noch eine im Gültigkeitsbereich deklarierte `meta`-Deklaration. Enthält innerhalb von Editierdistanz 3 einen „Meinten Sie“-Vorschlag. | `@zzznotathing(1)` |
| `E0441` | `@name` entspricht einem im Modul deklarierten `meta`-Makro, aber Makroexpansion auf Ausdrucksebene wird noch nicht abgesenkt (lowered). | `@my_macro(1)` |
| `E0442` | `@name` ist mit `Status::Unimplemented` registriert (von der Sprache reserviert, keine Absenkung vorhanden). Wird namentlich abgelehnt, statt `nil` zurückzugeben. | `@type_name(Int)` |
| `E0443` | Die Argumentanzahl verletzt den registrierten `Arity`-Vertrag (`Exact`, `Range` oder `AtLeast`). | `@abs(1, 2, 3)` oder `@abs()` |
| `E0444` | Die Argumentart verletzt den registrierten `ArgKind`-Vertrag (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), oder eine kubische Typmarkierung wird in Wertposition verwendet. | `@sqrt("text")` oder `@intrinsic(foo)` |
| `E0445` | Kompilierzeitdiagnose, ausgelöst durch einen eigenen `@error("...")`-Aufruf des Programms. | `@error("unsupported target")` |
| `E0446` | Metafunktion mit Stelligkeit ungleich null ohne Klammern benannt (kann nicht als Wert erster Klasse übergeben werden; in ein Lambda einwickeln). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="Bloßes @name vs. @name()"}

Nullstellige Metafunktionen (`@file`, `@line`, `@column`, `@module`, `@function`,
`@builtin_i0`, `@builtin_i1`) können mit oder ohne Klammern geschrieben werden:
`@file` und `@file()` sind identisch.

Metafunktionen mit exakter Stelligkeit ungleich null können nicht bloß als
Funktionswerte übergeben werden. Wickeln Sie sie in ein Lambda ein:

```verum
// Mit E0446 abgelehnt:
// integrate(@sin, 0.0, 3.14159265, 100000)

// Gültig:
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## Kompilierzeitauswertung und kubische Intervalle {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **Stelligkeit:** `AtLeast(1)` (`[Any]`) · **Grammatikliste:** ja · **Status:** Implementiert

Erzwingt die Kompilierzeitauswertung eines Ausdrucks in Kontexten, in denen
konstante Auswertung erforderlich ist (zum Beispiel Array-Größen oder
Konstantendeklarationen). `@const` erfordert eine Kompilierzeit-Wertabsenkung;
ein Ausdruck, der vor der VBC-Codegenerierung nicht materialisiert werden kann,
wird abgelehnt.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### Kubische Intervall-Primitive {#cubical-interval-primitives}

Sechs registrierte Intervalloperationen werden im kubischen Typkernel mit
geprüften `Interval`-Operanden ausgeführt:

| Funktion | Stelligkeit | Argumente | Rückgabe | Status |
|----------|-------------|-----------|----------|--------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | Implementiert |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | Implementiert |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | Implementiert |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implementiert |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implementiert |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | Implementiert |

- `@builtin_i0` und `@builtin_i1` erzeugen die Intervallendpunkte `0` und `1`.
- `@builtin_interval_rev(i)` berechnet die Endpunktumkehrung (`1 - i`).
- `@builtin_interval_meet(i, j)` und `@builtin_interval_join(i, j)` berechnen
  das Infimum (`i ∧ j`) und Supremum (`i ∨ j`) im De-Morgan-Verband.
- `@builtin_interval_eq(i, j)` vergleicht zwei Intervallterme auf Gleichheit.

### `Glue` auf der leeren Seite {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` erzeugt einen Wert vom Typ `Glue<A>(@builtin_i0, family, evidence)`. Geben Sie den primitiven Endpunkt `@builtin_i0` direkt an. Eine Variable namens `i0` beweist nicht, dass die Seite leer ist. Der Compiler prüft `family: pure fn(Interval) -> Type`, `evidence: fn(i: Interval) -> Equiv<family(i), A>` (wobei `core.math.hott.I` der Stdlib-Alias für `Interval` ist) und `base: A`. Auf der leeren Seite gibt es keine Wände, daher wird keine Abbildung der Äquivalenz angewendet.

Die Projektion kann denselben Basiswert mehrfach zurückgeben. Deshalb weist `@builtin_glue_empty` einen affinen Basiswert oder eine exklusive Ausleihe mit dem Fehler `E405` zurück.

`@builtin_unglue(g)` gibt den globalen Basiswert vom Typ `A` aus dem geprüften Wert `g` zurück. Ein Argument außerhalb von `Glue` führt zum Fehler `E0444`. Diese Laufzeitregel erlaubt keine Konstruktion von Graphen auf nichtleeren Seiten. Der Kern weist ungeprüfte `Glue`-Terme zurück.

### Der offene `@builtin_*`-Namensraum {#the-open-builtin-namespace}

Der Namensraum `@builtin_*` umfasst die oben registrierten Intervall- und `Glue`-Operationen. Bei Namen ohne Eintrag in `REGISTRY` verwendet der Compiler die Deklaration aus der Standardbibliothek und die jeweiligen Typisierungsregeln. Für die folgenden kubischen Operationen gelten eigene Regeln.

- `@builtin_hcomp(phi, walls, base)` — homogene Komposition über eine
  Intervallausdehnung `phi: Interval`, eine Wandfamilie `Interval -> A` und
  einen Basiszeugen `base: A` (3 Argumente).
- `@builtin_path_app(p, i)` — wendet einen kubischen `Path` `p` bei `i: Interval`
  an (2 Argumente).
- `@builtin_transport(p, x)` — transportiert `x` entlang eines Pfads von Typen
  `p` (2 Argumente).

Die Verwendung einer kubischen **Typ**-Markierung (wie dem Ziel eines
`@builtin_*`-Alias auf Typebene) in Wertposition wird mit `E0444` abgelehnt.

## Kompilierzeitdiagnosen {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **Stelligkeit:** `Exact(1)` (`[TextLiteral]`) · **Grammatikliste:** ja · **Status:** Implementiert

Gibt einen Kompilierzeitfehler (`E0445`) mit der literalen Meldung aus und
bricht die Kompilierung ab. Das Argument muss ein Textliteral sein (andernfalls
`E0444`).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **Stelligkeit:** `Exact(1)` (`[TextLiteral]`) · **Grammatikliste:** ja · **Status:** Implementiert

Gibt eine Kompilierzeitwarnung mit der literalen Meldung aus, setzt die
Kompilierung fort und wertet zu `()` aus. Das Argument muss ein Textliteral
sein.

```verum
@warning("deprecated configuration flag enabled");
```

## Token-Manipulation {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **Stelligkeit:** `Exact(1)` (`[Any]`) · **Grammatikliste:** ja · **Status:** Implementiert

Gibt den formatierten Quelltext von `expr` als Kompilierzeit-`Text`-Konstante
zurück, ohne `expr` auszuwerten.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **Stelligkeit:** `AtLeast(0)` (`[Any]`) · **Grammatikliste:** ja · **Status:** Implementiert

Faltet null oder mehr literale Argumente zur Kompilierzeit zu einer einzigen
`Text`-Konstante. `@concat()` mit null Argumenten ist gültig und wertet zum
leeren String `""` aus. Nicht-literale Argumente werden beim Lowering
abgelehnt.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## Build-Konfiguration {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **Stelligkeit:** `Exact(1)` (`[CfgPredicate]`) · **Grammatikliste:** ja · **Status:** Implementiert

Wertet ein Kompilierzeit-Konfigurationsprädikat über `CfgEvaluator` aus und
erzeugt eine `Bool`-Konstante. Unterstützte Prädikatformen:

- Feature-Flag: `@cfg(feature = "async")`
- Ziel-OS / -Architektur / -Zeigerbreite / -Endianness:
  `@cfg(target_os = "linux")`, `@cfg(target_arch = "aarch64")`,
  `@cfg(target_pointer_width = "64")`
- Plattformfamilie / -Modus: `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`,
  `@cfg(test)`
- Kombinatoren: `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`,
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

Als Deklarations- oder Blockattribut schließt `@cfg` inaktive Elemente,
Methoden, Variantenfälle, Payload-Felder und Anweisungsblöcke vor der
Typprüfung aus. Siehe
[Attribute](/de/docs/language/attributes#conditional-compilation-cfg) und
[Attributregister](/de/docs/reference/attribute-registry#conditional-compilation).

## Quellposition {#source-location}

Alle fünf Quellpositions-Metafunktionen nehmen null Argumente (`Exact(0)`), sind
in `meta_function_name` aufgeführt und können bloß (`@file`) oder als Aufruf
(`@file()`) geschrieben werden.

:::caution{title="Aktuelle Codegen-Ausgabe für @file, @line und @column"}

`@module()` und `@function()` erzeugen den umschließenden Modulpfad und
Funktionsnamen. `@line()` und `@column()` werten derzeit zu `0` aus, und
`@file()` gibt das umschließende Modulpräfix zurück, solange pro Aufruf
erfasste Quellpositionen noch nicht in die VBC-Codegenerierung durchgereicht
werden.

:::

### `@file()` {#file}

Gibt den Dateibezeichner der aktuellen Quellposition als `Text` zurück.

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

Gibt die Quellzeilennummer als `Int` zurück.

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

Gibt die 1-basierte Quellspaltennummer als `Int` zurück.

### `@module()` {#module}

Gibt den gepunkteten Pfad des aktuellen Moduls als `Text` zurück (zum Beispiel
`"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

Gibt den einfachen Namen der umschließenden Funktion als `Text` zurück.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## Numerik {#numeric}

Vierzehn numerische Metafunktionen werden direkt auf einzelne
VBC-Instruktionen abgesenkt. Sie gelangen über `meta_call` in die
Ausdrucksposition, und jede einzelne ist mit fester Stelligkeit und
numerischen Argumentprüfungen implementiert.

Fünf sind **polymorph über `Numeric`** (`Int` oder `Float`): Sind alle Argumente
`Int`, ist das Ergebnis `Int`; ist ein Argument `Float`, wird das Ergebnis auf
`Float` erweitert:

| Funktion | Stelligkeit | Argumente | Rückgabe | Status |
|----------|-------------|-----------|----------|--------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` oder `Float` | Implementiert |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` oder `Float` | Implementiert |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` oder `Float` | Implementiert |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` oder `Float` | Implementiert |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` oder `Float` | Implementiert |

Neun nehmen **Gleitkommazahlen entgegen und geben `Float` zurück**
(Ganzzahlargumente werden konvertiert):

| Funktion | Stelligkeit | Argumente | Rückgabe | Status |
|----------|-------------|-----------|----------|--------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | Implementiert |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | Implementiert |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | Implementiert |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | Implementiert |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | Implementiert |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | Implementiert |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | Implementiert |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | Implementiert |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | Implementiert |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// Polymorphe Int-Rekurrenz:
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## Backend-Ausstiegspunkte {#backend-escape-hatches}

Diese Low-Level-Formen zielen direkt auf VBC, Inline-Assembly, LLVM oder MLIR.
Anwendungscode sollte reguläre Standardbibliotheksfunktionen bevorzugen; diese
Namen existieren vor allem für `core/` und systemnahen Low-Level-Code.

| Funktion | Stelligkeit | Argumente | Rückgabe | Status | Hinweise |
|----------|-------------|-----------|----------|--------|----------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | vom Intrinsic abgeleitet | Implementiert | Ruft ein benanntes VBC-Intrinsic auf. Erstes Argument muss ein Textliteral sein (`E0444` bei bloßen Bezeichnern). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | kontextabgeleitet | Implementiert | Emittiert ein VBC-Intrinsic über einen bloßen Opcode-Bezeichner (verwendet in `core/math/`). Erstes Argument muss ein Bezeichner sein. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | Implementiert | Inline-Assembly- / Barriere-Anweisung (z. B. `@asm("lfence")`). Wertet im sequentiellen Stufe-0-Interpreter als No-Op zu `()` aus; native Ausgabe zielt auf Stufe 1. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | kontextabgeleitet / `()` | Implementiert | LLVM-Backend-Ausstiegspunkt in Ausdrucksposition; wertet in Stufe 0 zu `()` aus. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | kontextabgeleitet / `()` | Implementiert | Wird meist als Deklarationsattribut geschrieben (`@llvm_only(reason = "...")`); wird auch in Ausdrucksposition mit demselben Lowering wie `@llvm` akzeptiert. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **Nicht implementiert** (`E0442`) | Reserviert; wird beim Aufruf abgelehnt. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Nicht implementiert** (`E0442`) | Reserviert; wird beim Aufruf abgelehnt. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Nicht implementiert** (`E0442`) | Reserviert; wird beim Aufruf abgelehnt. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **Nicht implementiert** (`E0442`) | Reserviert; wird beim Aufruf abgelehnt. |

## Laufzeit-Introspektion {#runtime-introspection}

| Funktion | Stelligkeit | Argumente | Rückgabe | Status | Hinweise |
|----------|-------------|-----------|----------|--------|----------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | Implementiert | Extrahiert den Diskriminanten-Tag-Index eines Summentyp-Werts über VBC `GetTag`. |
| `@has_gpu()` | `Exact(0)` | — | — | **Nicht implementiert** (`E0442`) | Reserviert; wird beim Aufruf abgelehnt. |

## Fehlerbehandlung und Asynchronität {#error-handling-and-async}

| Funktion | Stelligkeit | Argumente | Rückgabe | Status | Hinweise |
|----------|-------------|-----------|----------|--------|----------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implementiert | Wertet `expr` (und ruft eine nullstellige Closure auf, falls übergeben) innerhalb einer VBC-`TryBegin`/`TryEnd`-Grenze aus und gibt `Result.Ok(v)` oder `Result.Err(exc)` zurück. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implementiert | Fängt CBGR-Speichersicherheitsverletzungen aus `expr` oder einer nullstelligen Closure als `Result.Err(...)` ab. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | Implementiert | Führt einen asynchronen Ausdruck synchron in Stufe 0 aus und liefert sein Ergebnis. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | Implementiert | Akzeptiert 1 oder 2 Argumente (verwendet sowohl als 1-argumentiger `nursery`-Modifikator wie `nursery @timeout(100.ms) { ... }` als auch in 2-argumentiger Aufrufform); liefert das ausgewertete erste Argument. |

## Speicher und CBGR {#memory-and-cbgr}

| Funktion | Stelligkeit | Argumente | Rückgabe | Status | Hinweise |
|----------|-------------|-----------|----------|--------|----------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | Implementiert | Überträgt den Besitz von `val` und unterdrückt dessen Destruktor. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | Implementiert | Prüft Referenz-/Zeigeridentität (`CmpI::Eq`). |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implementiert | Liest die von einer Referenz getragene CBGR-Generation. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implementiert | Liest die im Allokationsheader gespeicherte CBGR-Generation. |

## Kollektionen und Entpacken {#collections-and-unwrapping}

| Funktion | Stelligkeit | Argumente | Rückgabe | Status | Hinweise |
|----------|-------------|-----------|----------|--------|----------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | Implementiert | Extrahiert Nutzlastfeld 0 eines `Maybe<T>` oder einer datentragenden Variante; löst bei Fehlen eine Panic aus. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | Implementiert | Allokiert eine leere `List<T>` mit optionalem Kapazitätshinweis. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | Implementiert | Allokiert eine leere gepackte Byte-Liste `List<Byte>` (1 Byte pro Element; Standardkapazität 16 bei Auslassung). |

## Typ-Introspektion {#type-introspection}

:::caution{title="Reserviert und abgelehnt (E0442)"}

Alle dreizehn nachfolgenden Typ-Introspektions-Metafunktionen in
Ausdrucksposition sind in `verum_ast::meta_fn::REGISTRY` mit
`Status::Unimplemented` registriert. Ein Aufruf jeder dieser Funktionen in
Ausdrucksposition wird mit `E0442` unter Nennung der Metafunktion abgelehnt,
statt `nil` zurückzugeben:

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Verwenden Sie für Größe, Ausrichtung, Stride, Typnamen und Typ-ID
[Typeigenschaften](/de/docs/language/type-properties) (`T.size`,
`T.alignment`, `T.stride`, `T.name`, `T.id`). Verwenden Sie innerhalb von
`meta fn`-Deklarationen den Meta-Kontext `TypeInfo`
(`core.meta.contexts.TypeInfo`).

:::

Alle Formen, die einen Typ entgegennehmen, übergeben den Typ als
**Positionsargument** in Klammern (`@type_name(T)`, `@fields_of(T)`,
`@size_of(T)`), nicht als generisches Typargument.

| Funktion | Stelligkeit | Argumente | Grammatikliste | Vorgesehene Rückgabe | Status |
|----------|-------------|-----------|----------------|----------------------|--------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | ja | `Text` (bevorzugt `T.name`) | **Nicht implementiert** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | ja | `List<(Text, Type)>` | **Nicht implementiert** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | ja | `Type` | **Nicht implementiert** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | ja | `List<(Text, Type)>` | **Nicht implementiert** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | ja | `List<(Text, Type)>` | **Nicht implementiert** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | ja | Feldausdruck | **Nicht implementiert** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | ja | `Bool` | **Nicht implementiert** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | ja | `Bool` | **Nicht implementiert** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | ja | `Bool` | **Nicht implementiert** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | ja | `Bool` | **Nicht implementiert** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | nein | `Int` (verwende `T.size`) | **Nicht implementiert** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | nein | `Int` (verwende `T.alignment`) | **Nicht implementiert** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | nein | `Int` (verwende `T.id`) | **Nicht implementiert** (`E0442`) |

### Vorgesehene Oberflächensignaturen {#intended-surface-signatures}

- **`@type_name(T)`** — kanonischer Name von `T` als `Text` (zum Beispiel
  `"cog.models.User"`). Entspricht `T.name`.
- **`@type_of(expr)`** — Kompilierzeit-Typwert von `expr`.
- **`@type_fields(T)` / `@fields_of(T)`** — Felddeskriptoren eines Record-Typs
  in Deklarationsreihenfolge.
- **`@variants_of(T)`** — Variantendeskriptoren eines Summentyps.
- **`@field_access(instance, "field")`** — Kompilierzeit-Feldzugriff über
  literalen Feldnamen.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** —
  `Bool`-Klassifikationsprädikate.
- **`@implements(T, P)`** — `Bool`-Protokoll-Konformitätsprüfung.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — abgelöst durch die
  Typeigenschaften `T.size`, `T.alignment` und `T.id`.

```verum
// Vorgesehene Reflektionsform innerhalb einer meta fn (unter Verwendung von TypeInfo-Methoden):
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## Meta-Builtins für Build-Assets und Projektinformationen {#build-asset-and-project-info-meta-builtins}

:::caution{title="Nicht im @-Ausdrucksregister (E0410 bei Aufruf mit @)"}

Die nachfolgenden Hilfsfunktionen zum Laden von Assets und zur
Versionsstempelung sind als Meta-Interpreter-Builtins unter `BuildAssets` und
`ProjectInfo` (`crates/verum_compiler/src/meta/builtins/build_assets.rs` und
`project_info.rs`) registriert, **nicht** in `verum_ast::meta_fn::REGISTRY`.
Das Schreiben von `@embed(...)`, `@embed_glob(...)`, `@codegen(...)`,
`@version_stamp()`, `@project_git_revision()` oder
`@project_build_time_ms()` in gewöhnlicher Ausdrucksposition schlägt mit dem
harten Kompilierfehler `E0410` fehl.

Greifen Sie innerhalb einer `meta fn` über die Kontexte `BuildAssets` und
`ProjectInfo` (`core.meta.contexts`) auf Build-Assets und Projektmetadaten zu.

:::

### Sandbox-Builtins für Build-Assets (`BuildAssets`) {#build-asset-sandbox-builtins-buildassets}

Alle Pfade werden relativ zum Projektwurzelverzeichnis und den konfigurierten
Asset-Verzeichnissen aufgelöst:

- Absolute Pfade (wie `/etc/passwd`) werden vor jedem Dateisystemaufruf
  abgelehnt.
- Pfadtraversierung (`..`) schlägt mit einem Sandbox-Fehler fehl.
- Symlinks, die aus dem Projektwurzelverzeichnis ausbrechen, scheitern an der
  Pfadauflösungsprüfung.
- Pfade sind literale projektrelative Pfade ohne Expansion von
  Umgebungsvariablen.

| Builtin | Signatur | Beschreibung | `@`-Ausdrucksstatus |
|---------|----------|--------------|----------------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | Dateibytes relativ zum Projektwurzelverzeichnis laden | `E0410` als `@embed` (nur Meta-Builtin) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | Projektdateien rekursiv in lexikographischer Reihenfolge abgleichen (max. Suchtiefe 64; unterstützt `*`, `?` und alleinstehendes `**`) | `E0410` als `@embed_glob` (nur Meta-Builtin) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | UTF-8-Text relativ zum Projektwurzelverzeichnis lesen | nur Meta-Builtin |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | TOML-Datei der obersten Tabelle in eine Kompilierzeit-`Map` parsen | nur Meta-Builtin |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | TOML-Datei parsen (`1` Argument gibt `Map<Text, Any>` zurück); mit `fn_name` (`2` Argumente) die Benutzer-`meta fn` `fn_name` auf dieser Map aufrufen und `Any` (typischerweise `List<Item>`) zurückgeben | `E0410` als `@codegen` (nur Meta-Builtin) |
| `asset_exists(path)` | `(Text) -> Bool` | Prüfen, ob ein Asset-Pfad existiert | nur Meta-Builtin |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | Verzeichniseinträge unter dem Projektwurzelverzeichnis auflisten | nur Meta-Builtin |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | `(size, mtime_ns, is_dir, is_file, is_symlink)` zurückgeben | nur Meta-Builtin |

### Versionsstempel-Builtins (`ProjectInfo`) {#version-stamping-builtins-projectinfo}

Die Pipeline befüllt Projektmetadaten (`Verum.toml`-Version, Git-Revision und
Build-Zeitstempel) in den Meta-Kontext. Wenn die Erfassung der Git-Revision oder
der Systemuhr nicht verfügbar (oder im Meta-Kontext nicht befüllt) ist, fällt
`project_git_revision()` auf `""` und `project_build_time_ms()` auf `0` zurück:

| Builtin | Signatur | Fallback | `@`-Ausdrucksstatus |
|---------|----------|----------|----------------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `E0410` als `@version_stamp` (nur Meta-Builtin) |
| `project_git_revision()` | `() -> Text` | `""` | `E0410` als `@project_git_revision` (nur Meta-Builtin) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `E0410` als `@project_build_time_ms` (nur Meta-Builtin) |

## Vollständige Registerübersicht {#complete-registry-summary-all-66-rows-builtin}

Alle 68 nachstehenden registrierten Einträge entsprechen wörtlich
`crates/verum_ast/src/meta_fn.rs::REGISTRY` (zuzüglich des offenen Namensraums
`@builtin_*`). Mit **Nicht implementiert** gekennzeichnete Zeilen werden beim
Aufruf mit `E0442` abgelehnt.

| Metafunktion | Stelligkeit | Argumentarten | Grammatikliste | Rückgabe | Status |
|--------------|-------------|---------------|----------------|----------|--------|
| `@const` | `AtLeast(1)` | `[Any]` | ja | Wert von `expr` | Implementiert |
| `@builtin_i0` | `Exact(0)` | `[]` | nein | `Interval` | Implementiert |
| `@builtin_i1` | `Exact(0)` | `[]` | nein | `Interval` | Implementiert |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | nein | `Interval` | Implementiert |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | nein | `Interval` | Implementiert |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | nein | `Interval` | Implementiert |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | nein | `Bool` | Implementiert |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | nein | `Glue<A>(@builtin_i0, family, evidence)` | Implementiert |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | nein | `A` | Implementiert |
| `@builtin_*` (offener Namensraum) | deklarationsdefiniert | deklarationsdefiniert | nein | deklarationsdefiniert | deklarationsdefiniert |
| `@error` | `Exact(1)` | `[TextLiteral]` | ja | `!` (`E0445`) | Implementiert |
| `@warning` | `Exact(1)` | `[TextLiteral]` | ja | `()` | Implementiert |
| `@stringify` | `Exact(1)` | `[Any]` | ja | `Text` | Implementiert |
| `@concat` | `AtLeast(0)` | `[Any]` | ja | `Text` | Implementiert |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | ja | `Bool` | Implementiert |
| `@file` | `Exact(0)` | `[]` | ja | `Text` | Implementiert (Modulpräfix) |
| `@line` | `Exact(0)` | `[]` | ja | `Int` | Implementiert (gibt `0` zurück) |
| `@column` | `Exact(0)` | `[]` | ja | `Int` | Implementiert (gibt `0` zurück) |
| `@module` | `Exact(0)` | `[]` | ja | `Text` | Implementiert |
| `@function` | `Exact(0)` | `[]` | ja | `Text` | Implementiert |
| `@type_name` | `Exact(1)` | `[TypeName]` | ja | — | Nicht implementiert (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | ja | — | Nicht implementiert (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | ja | — | Nicht implementiert (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | ja | — | Nicht implementiert (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | ja | — | Nicht implementiert (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | ja | — | Nicht implementiert (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | ja | — | Nicht implementiert (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | ja | — | Nicht implementiert (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | ja | — | Nicht implementiert (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | ja | — | Nicht implementiert (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | nein | — (verwende `T.size`) | Nicht implementiert (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | nein | — (verwende `T.alignment`) | Nicht implementiert (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | nein | — (verwende `T.id`) | Nicht implementiert (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | nein | durch Intrinsic definiert | Implementiert |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | nein | kontextabgeleitet | Implementiert |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | nein | — | Nicht implementiert (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | nein | — | Nicht implementiert (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | nein | — | Nicht implementiert (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | nein | `()` | Implementiert |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | nein | kontextabgeleitet | Implementiert |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | nein | kontextabgeleitet | Implementiert |
| `@with_params` | `AtLeast(1)` | `[Any]` | nein | — | Nicht implementiert (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | nein | `Int` | Implementiert |
| `@has_gpu` | `Exact(0)` | `[]` | nein | — | Nicht implementiert (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | nein | `Int` oder `Float` | Implementiert |
| `@sqrt` | `Exact(1)` | `[Float]` | nein | `Float` | Implementiert |
| `@sin` | `Exact(1)` | `[Float]` | nein | `Float` | Implementiert |
| `@cos` | `Exact(1)` | `[Float]` | nein | `Float` | Implementiert |
| `@tan` | `Exact(1)` | `[Float]` | nein | `Float` | Implementiert |
| `@log` | `Exact(1)` | `[Float]` | nein | `Float` | Implementiert |
| `@exp` | `Exact(1)` | `[Float]` | nein | `Float` | Implementiert |
| `@floor` | `Exact(1)` | `[Float]` | nein | `Float` | Implementiert |
| `@ceil` | `Exact(1)` | `[Float]` | nein | `Float` | Implementiert |
| `@round` | `Exact(1)` | `[Float]` | nein | `Float` | Implementiert |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | nein | `Int` oder `Float` | Implementiert |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | nein | `Int` oder `Float` | Implementiert |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | nein | `Int` oder `Float` | Implementiert |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | nein | `Int` oder `Float` | Implementiert |
| `@catch` | `Exact(1)` | `[Any]` | nein | `Result<T, E>` | Implementiert |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | nein | `Result<T, E>` | Implementiert |
| `@block_on` | `Exact(1)` | `[Any]` | nein | `T` | Implementiert |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | nein | `T` | Implementiert |
| `@forget` | `Exact(1)` | `[Any]` | nein | `()` | Implementiert |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | nein | `Bool` | Implementiert |
| `@get_generation` | `Exact(1)` | `[Any]` | nein | `Int` | Implementiert |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | nein | `Int` | Implementiert |
| `@unwrap` | `Exact(1)` | `[Any]` | nein | `T` | Implementiert |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | nein | `List<T>` | Implementiert |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | nein | `List<Byte>` | Implementiert |

## Siehe auch {#see-also}

- **[Attribute](/de/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg` und Regeln für Deklarationsattribute.
- **[Attributregister](/de/docs/reference/attribute-registry)** — jedes
  registrierte Deklarationsattribut mit Zielen und Semantik.
- **[Metaprogrammierung](/de/docs/language/meta/overview)** — `meta fn`,
  `quote` und gestufte Makros.
- **[Eingebaute Funktionen](/de/docs/reference/builtins)** —
  Laufzeit-Gegenstücke (`print`, `assert`, `panic`).
- **[Typeigenschaften](/de/docs/language/type-properties)** — `T.name`,
  `T.size`, `T.alignment`, `T.stride` und `T.id`.
