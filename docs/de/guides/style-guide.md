---
sidebar_position: 2
title: Styleguide
description: Benennung, Formatierung, Importe, Idiome – die Konventionen, denen die Standardbibliothek folgt.
locale: "de"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/de/docs/guides/style-guide"
---

# Styleguide {#style-guide}

Konventionen, die von `core/` und dem Compiler selbst verwendet werden. Angewendet durch
`verum fmt`; durchgesetzt (mit Überschreibungen) durch `verum lint`.

## Schnellstart {#quick-start}

Referenz-Snippet, das jede Benennungs- und Formatierungsregel in diesem Leitfaden
befolgt (`SCREAMING_SNAKE_CASE`-Konstanten, `UpperCamelCase`-Typen und -Varianten,
`snake_case`-Funktionen sowie qualifiziertes Varianten-Matching):

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Spickzettel auf einen Blick {#style-cheat-sheet}

| Element | Konvention | Beispiel |
|---|---|---|
| Typen, Records, Summenvarianten, Protokolle | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Funktionen, Methoden, lokale Variablen, Felder, Module | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Konstanten & Statics | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Sichtbarkeit | `public`, `public(cog)`, `public(super)`, Standard privat | `public fn open(...)` |
| Formatierung (`verum.toml` `[fmt]`) | 4 Leerzeichen, `max_width = 100`, nachgestellte Kommas, sortierte Mounts | `verum fmt --check` |
| Tests | Top-Level `@test` / `@property` unter `tests/*.vr` | `verum test` |

## Benennung {#naming}

### Typen {#types}

`UpperCamelCase`. Typkonstruktoren (Varianten) verwenden dieselbe Schreibweise.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Protokolle {#protocols}

`UpperCamelCase`, üblicherweise ein Verb oder Adjektiv.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Funktionen, Methoden, Variablen {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Konstanten und Statics {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Module {#modules}

`lower_snake_case`, Singular für Konzepte, Plural, wenn das Modul
Instanzen sammelt.

```
core.net.tcp           // Konzept
core.collections       // Sammlung von Typen
core.math.linalg       // Teilgebiet
```

### Generische Parameter {#generic-parameters}

Ein Buchstabe, großgeschrieben, möglichst aussagekräftig. Verwenden Sie `T` für einzelne
Typparameter, `K`/`V` für Schlüssel/Werte, `E` für Fehler, `F` für
Funktionen, `S` für Zustand, `I` für Iteratoren.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Lebensdauern {#lifetimes}

Verum erfordert keine Lebensdauer-Annotationen in Signaturen — CBGR und
Escape-Analyse gewährleisten die Referenzsicherheit. Lebensdauer-Tokens (`'a`, `'b`)
werden vom Parser zur besseren Lesbarkeit oder bei der Migration aus anderen
Sprachen akzeptiert, jedoch verworfen und setzen keine Borrow-Einschränkungen durch.
Lassen Sie sie in idiomatischem Verum-Code weg.

## Formatierung {#formatting}

`verum fmt` ist die maßgebliche Instanz. Wichtige durchgesetzte Regeln:

- **4 Leerzeichen Einrückung.** Keine Tabs.
- **Zeilenbreite 100 Zeichen.** Ausnahmen für URLs und lange
  Literale.
- **Nachgestellte Kommas** in mehrzeiligen Listen / Tupeln / Records.
- **Eine Anweisung pro Zeile.** Ausnahme: einzeiliger Kontrollfluss
  (`if x { foo() } else { bar() }`) bis zu 80 Zeichen.
- **Typannotationen stehen bei der Bindung**: `let x: Int = 42;`, nicht
  `let x = 42 : Int;`.

### Geschweifte Klammern {#braces}

Öffnende geschweifte Klammer in derselben Zeile wie die Deklaration:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Niemals:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Feldinitialisierer {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

`..other` für Record-Updates steht zuletzt, ohne nachgestelltes Komma:

```verum
let v2 = User { name: "Bob", ..user };
```

## Importe {#imports}

### Reihenfolge {#ordering}

1. Standardbibliothek (`mount core.*`).
2. Externe Cogs.
3. Aktuelles Cog (`mount self.*`, `mount super.*`, `mount cog.*`, oder kindrelativ `mount .submod.*`).

Eine Leerzeile zwischen den Gruppen. Innerhalb einer Gruppe alphabetisch.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Beispielhafte externe Cogs
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Glob-Importe {#glob-imports}

Erlaubt für Prelude-artige Module (`mount core.*`). Anderswo vermeiden;
machen Sie explizit, was Sie hereinholen.

## Sichtbarkeit {#visibility}

- Standardmäßig privat. Verwenden Sie `public` (`pub` ist ein akzeptiertes Synonym) für
  die exportierte API.
- Verwenden Sie `public(cog)` (oder `pub(cog)`), um Cog-weiten Zugriff auszudrücken.
  `internal` ist ein eigenständiger Modifikator und bleibt in der Zugriffsprüfung
  auf das definierende Modul beschränkt.
- Prüfen Sie die [Einschränkungen der Import-Sichtbarkeit](/de/docs/language/modules#visibility),
  bevor Sie sich auf eingeschränkten Zugriff verlassen: Quell-Importe können diese Elemente ablehnen,
  und einige Projektladepfade bewahren ihre Einschränkungen nicht.
- Dokumentierte öffentliche Elemente erhalten `///`-Dokumentationskommentare.

## Dokumentation {#documentation}

- `///`-Dokumentationskommentare gehören zum folgenden Element.
- `//!`-innere Dokumentationskommentare gehören zum umschließenden Modul.
- Bevorzugen Sie beispielreiche Dokumentationskommentare; die Standardbibliothek nutzt dies intensiv.

```verum
/// Verdoppelt den Wert und sättigt bei `Int.MAX`.
///
/// # Beispiele
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Fehler {#errors}

- Bevorzugen Sie einen typisierten Fehler-Summentyp gegenüber Textfehlern für nicht-triviale Funktionen:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Reservieren Sie `core.base.Error` (den textbasierten Sammeltyp) für schnelle
  Skripte und den innersten Wrapper.
- Implementieren Sie `Display` (und wo sinnvoll `Debug`) explizit für Ihre
  Fehlertypen, damit Fehlerketten klar dargestellt werden, und verwenden Sie
  `@derive(Clone, Eq)` für strukturelle Gleichheit und Klonen (vermeiden Sie
  `@derive(Debug, Display, Error)` auf dem regulären Quellpfad, da dies
  `W0507` auslöst).

## Verfeinerungskonventionen {#refinement-conventions}

- Halten Sie Verfeinerungen kurz und entscheidbar. Lange gehören in reine
  Hilfsfunktionen mit einem benannten Prädikat.

  ```verum
  // Gut
  type Positive is Int { self > 0 };

  // Refaktorieren
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Verfeinern Sie nicht nur zur Dekoration. Wenn weder Aufrufer noch Aufgerufener davon profitieren,
  lassen Sie die Verfeinerung weg.

## Referenzen {#references}

- Standardmäßig `&T`. Lassen Sie die Escape-Analyse hochstufen.
- Verwenden Sie `&checked T`, wenn Sie eine Compile-Time-Garantie möchten, dass die
  Prüfung eliminiert wurde (kritische heiße Pfade).
- Verwenden Sie `&unsafe T` nur mit einem `// SAFETY: ...`-Kommentar, der
  die Verpflichtung erklärt.

## Kontextklauseln {#context-clauses}

- Injizierte Abhängigkeiten in logischer Reihenfolge auflisten: Datenressourcen zuerst,
  Logging- oder Benachrichtigungskontexte als Zweites, Instrumentierung/Metriken als Drittes.
  (Kontexte deklarieren Laufzeit-Dependency-Injection über `using [...]`;
  vom Compiler inferierte Berechnungseigenschaften wie `Pure`, `IO`,
  `Async` oder `Mutates` werden getrennt verfolgt und erscheinen niemals in
  `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Deklarieren Sie genau das, was Sie verwenden — nehmen Sie keinen Kontext „nur für alle Fälle“ auf. Der
  statische Analysator meldet ungenutzte Kontexte.

## Async {#async}

- Benennen Sie asynchrone Futures nach der Aufgabe, nicht nach dem Zustand: `fetch_user`, nicht
  `user_future`.
- Kurze `.await`-Ketten statt tief verschachtelter `match`-Ausdrücke auf `Poll`.
- Bevorzugen Sie `nursery { }` gegenüber freistehendem `spawn` für nebenläufige Arbeit,
  die vor der Rückkehr des Aufrufers abgeschlossen sein muss.

## Tests {#tests}

- Bewahren Sie Tests unter `tests/` getrennt von `src/` auf — `verum test`
  erkennt `.vr`-Dateien rekursiv unter `tests/`.
- Verwenden Sie `@test` für Unit- und Integrationstests, `@test_case(...)` für
  parametrisierte Fälle und `@property` für eigenschaftsbasierte Tests.
- Benennen Sie Tests `fn test_<was>_<umstand>()` oder `fn <was>_should_<ergebnis>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Commit-Nachrichten (Cog-weite Konvention) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - neues Feature
fix(area): ...        - Fehlerbehebung
perf(area): ...       - Performance-Verbesserung
refactor(area): ...   - keine funktionale Änderung
docs(area): ...       - nur Dokumentation
test(area): ...       - nur Tests
build(area): ...      - Build-System
```

## Formatierer-Konfiguration {#formatter-configuration}

Konfigurieren Sie `verum fmt` in `verum.toml` (oder `.verum.toml`):

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

Verwenden Sie `verum fmt --check` in CI und `verum fmt --stdin` für
Format-on-Save-Integrationen im Editor. Inline-Kommentarmarker wie `fmt: off`
werden von `verum fmt` nicht erkannt; überschreiben Sie die Behandlung von
Parse-Fehlern pro Lauf mit `--on-parse-error fallback|skip|error`.

## Siehe auch {#see-also}

- **[Bewährte Praktiken](/de/docs/guides/best-practices)** — übergeordnete
  Muster.
- **[FAQ](/de/docs/guides/faq)** — schnelle Antworten auf häufige Fragen.
