---
sidebar_position: 12
title: Lint-Regeln
description: "Verum-Dokumentation: Lint-Regeln."
locale: "de"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/de/docs/reference/lint-rules"
---

# Katalog der Lint-Regeln {#lint-rules-catalogue}

Die hier gruppierten Lint-Regeln fallen in vier Kategorien —
**Sicherheit**, **Verifikation**, **Performance** und **Stil** —, von
denen jede bei der Wahl einer Voreinstellung eine eigene Bedeutung hat:

- Die Voreinstellung `strict` stuft jede **Sicherheits**- und
  **Verifikations**-Warnung zu einem *Fehler* hoch. CI-Gates, die eine
  harte „Nichts darf durchrutschen“-Linie verlangen, verwenden diese.
- Die Voreinstellung `relaxed` stuft Warnungen zu *Info* und Infos zu
  *Hinweis* herab. Ein IDE-freundlicher Vorschlagsmodus, der niemals
  einen Build abbricht.
- Die Voreinstellung `recommended` (Standard) belässt jede Regel bei
  ihrem integrierten Schweregrad. Der Mittelweg.

Jede Regel besitzt einen stabilen Namen in Kebab-Case. Genau diesen
Namen übergeben Sie an `[lint.severity]`, an `@allow / @deny / @warn`-Attribute
und an den `--severity`-Filter — der Linter verlangt niemals, dass Sie
dasselbe auf zwei verschiedene Arten schreiben.

Um Regeln direkt aus dem Binary anzuzeigen oder auszugeben, ohne das
Terminal zu verlassen:

```bash
verum lint --list-rules                # alphabetische Liste mit Kategorien
verum lint --explain unused-import     # vollständige Dokumentation + Beispiel einer Regel
```

Zur Konfiguration siehe **[Referenz → Lint-Konfiguration](/de/docs/reference/lint-configuration)**.
Zur CLI-Nutzung siehe **[Referenz → CLI-Befehle → `verum lint`](/de/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Regeldokumentations-Vorlage"}
Jeder Regeleintrag unten folgt demselben Aufbau:

- Überschrift `` ### `<rule-name>` — *<level>* [— <category>] ``.
- Einzeilige Zusammenfassung des Fehlermusters, das die Regel abfängt.
- Ein **fires-on**-Beispiel — der kleinste Codeausschnitt, der die Regel auslöst.
- Ein **silent-on**-Beispiel, das die korrigierte Form zeigt.
- Konfigurationsschalter (sofern die Regel welche hat) unter `[lint.<section>]`.
- Querverweise auf verwandte Regeln.

Wenn Sie eine eigene Regel schreiben, folgen Sie derselben Vorlage — die
generierte Dokumentationsseite liest sich dann wie der Rest des Katalogs.
:::

## Verifikation {#verification}

Verum-spezifisch. Diese Regeln decken Lücken bei Verfeinerungstypen,
formaler Verifikation und Beweiskorrektheit ab, die kein anderer Linter
ausdrücken kann, weil keine andere Sprache diese Schicht besitzt.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

Eine Funktion mit verfeinerungstypisierten Parametern oder einem
verfeinerungstypisierten Rückgabewert besitzt keine `@verify`-Annotation.
Verfeinerungstypen beschreiben eine Verpflichtung; eine Funktion, die
sie niemals beweist, verlangt von der Laufzeit, diese Arbeit zu
übernehmen.

```verum
// löst aus
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// bringt den Lint zum Schweigen — die Verpflichtung wird jetzt formal geprüft.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — AST-gesteuert {#redundant-refinement-hint-ast-driven}

Ein Verfeinerungsprädikat, das immer zu `true` ausgewertet wird, fügt
gegenüber dem unverfeinerten Basistyp nichts hinzu — lassen Sie `{ … }`
zur Vereinfachung weg.

```verum
// löst aus (Prädikat ist immer wahr)
type Always is Int{ true };

// stummgeschaltet — die Schranke ist aussagekräftig
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — AST-gesteuert {#empty-refinement-bound-error-ast-driven}

Eine Verfeinerungsschranke **ohne Elemente (Inhabitants)** — der Typ
kann niemals einen Wert haben. Fast immer ein Copy-Paste-Fehler. Die
Diagnose gibt den leeren Bereich aus:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Eine öffentliche Funktion nimmt einen rohen `Int`- / `Text`-Parameter
entgegen oder gibt einen solchen ohne Verfeinerung zurück. Das
Typsystem kann Nutzungsbeschränkungen nicht ausdrücken, sodass jeder
Aufrufer alles übergeben darf; Fehler werden erst zur Laufzeit erkannt.
Standardmäßig deaktiviert; aktivieren mit:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// löst aus (rohe Int-Parameter)
public fn add(a: Int, b: Int) -> Int { a + b }

// stummgeschaltet — Nutzung ist auf Typebene explizit
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Eine Funktion verwendet Verfeinerungstypen an irgendeiner
Signaturposition, hat aber kein `@verify(...)`. Die Verpflichtung auf
Typebene wird dann nur zur Laufzeit geprüft, was den statischen
Verifikationswert von Verfeinerungen zunichtemacht. Aktivieren mit:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// löst aus
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// stummgeschaltet — besitzt @verify (beliebige Strategie)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Jede öffentliche Funktion sollte ihre Verifikationsstrategie deklarieren
— `runtime`, `static`, `formal` usw. Der Standard ist `hint`, weil
nicht jedes Projekt jede öffentliche Funktion formal verifiziert haben
möchte. Aktivieren mit:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

Für sicherheitskritische Codebasen macht dies aus „Sie haben `@verify`
vergessen“ einen Build-Fehler.

## Sicherheit {#safety}

### `parse-error` — *error* {#parse-error-error}

Metaregel. Stellt Parserfehler als strukturierte Diagnose dar, sodass
der Benutzer weiß, dass die AST-Hälfte der Lint-Pipeline für diese
Datei übersprungen wurde. Die obigen Textscan-Regeln liefen weiterhin;
die AST-gesteuerten Durchläufe (Verfeinerung / Capability / Kontext /
Linearität / dateiübergreifend) liefen NICHT, da sie ein geparstes
`Module` benötigen.

Ein Problem pro Parserfehler (der Parser kann eine kleine Liste melden,
wenn er sich erholen kann). Die Diagnose trägt den eigenen Span und die
Nachricht des Parsers; das Feld `suggestion` ist, falls vorhanden, der
Wiederherstellungshinweis des Parsers.

```text
// löst aus — unausgeglichene geschweifte Klammer
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// stummgeschaltet — wohlgeformt
fn main() { let x = 1; }
```

Diese Regel ist immer aktiv. Sie kann nicht über `[lint.severity]`
oder `@allow` unterdrückt werden, da der Verlust der AST-Abdeckung
niemals eine bewusste Wahl des Benutzers ist — er spiegelt immer eine
defekte Datei wider. Beheben Sie den Parse-Fehler, um sie zum Schweigen
zu bringen.

### `missing-context-decl` — *error* {#missing-context-decl-error}

Eine Funktion verwendet einen Kontext (z. B. `Logger.info(...)`), ohne
eine passende `using [Logger]`-Deklaration im Gültigkeitsbereich zu
besitzen. Die Laufzeit würde mit einer Missing-Context-Panic
fehlschlagen; dies fängt den Fehler bereits zur Lint-Zeit ab.

```verum
// löst aus — Database nicht deklariert
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// stummgeschaltet
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Eine `mut`-Variable wird von einer `spawn`-Closure erfasst. Dies ist ein
Data-Race-Risiko — sowohl der übergeordnete als auch der gestartete
Task können denselben Speicher beschreiben.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // löst aus
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Fehlerweiterleitung ohne Kontext — `?` wirft den inneren Fehler erneut,
ohne zu sagen, *was versucht wurde*. Fügen Sie `.context("…")` hinzu,
damit die resultierende Fehlermeldung handlungsleitend ist.

```verum
let bytes = fs.read("config.json")?;            // löst aus
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

Das Ergebnis einer Funktion, die `Result<T, E>` (oder einen beliebigen
`@must_use`-Typ) zurückgibt, wird ohne Prüfung verworfen. Fehler
verschwinden stillschweigend.

```verum
// löst aus — Fehler wird verworfen
write_to_disk(&buf);

// stummgeschaltet — explizite Behandlung
let _ = write_to_disk(&buf);          // absichtliches Verwerfen
write_to_disk(&buf)?;                 // weiterleiten
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

Einem Typ, der Methoden zur manuellen Ressourcenfreigabe (`close()` oder
`free()`) definiert, fehlt eine automatische Destruktor-Implementierung.
Sich darauf zu verlassen, dass Aufrufer an einen expliziten `close()`-Aufruf
denken, führt bei vorzeitigen Rückgaben oder auf Fehlerpfaden zu
Ressourcenlecks.

Das Destruktor-Protokoll der Standardbibliothek von Verum in
`core.base.protocols` ist `Drop` (`fn drop(&mut self)`), das von der
Laufzeitumgebung automatisch aufgerufen wird, wenn ein besessener Wert den
Gültigkeitsbereich verlässt:

```verum
// löst aus — manuelles close() ohne Destruktor-Protokoll
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// idiomatische RAII-Bereinigung mit core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Aktuelle Textscan-Prüfung"}
Der Textscan-Pass für `missing-cleanup` sucht derzeit nach einem
`implement Cleanup for <Type>`-Kopf anstelle von `implement Drop for <Type>`.
Wenn ein Ressourcentyp `Drop` implementiert und dennoch `missing-cleanup`
auslöst, unterdrücken Sie die Meldung an der Deklaration mit
`@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Ein blockierender Aufruf (`recv`, `await`, `join`) ohne Timeout. Ein
hängender Peer kann den Aufrufer für immer blockieren; geben Sie eine
Frist an.

```verum
let v = rx.recv();                              // löst aus — blockiert ewig
let v = timeout(5.secs(), rx.recv_fut()).await; // stummgeschaltet
```

Es gibt kein `recv_with_timeout`. Ein `Receiver` bietet das synchrone
`recv` / `try_recv` und das awaitable `recv_fut()`; die Frist kommt vom
generischen `timeout(duration, future)`-Kombinator in
`core.async.timer`. (`send_timeout` existiert zwar und bildet die
asymmetrische Hälfte — sein eigener Doc-Kommentar nennt ein
`recv_timeout`, das nie geschrieben wurde.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Eine öffentliche Funktion exponiert `&unsafe T` in ihrer API. Die
unsichere Stufe (Stufe 2) hat zwar keinen Overhead, erfordert aber an
jeder Aufrufstelle einen manuellen Sicherheitsbeweis; sie von
öffentlichen Schnittstellen fernzuhalten zwingt den Beweis in den Code
des Implementierers statt zu jedem Konsumenten.

```verum
// löst aus
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// stummgeschaltet — unsicheres Inneres hinter einer geprüften Oberfläche kapseln
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // Die Stufe ist Teil der REFERENZ, keine Cast-Methode: `&unsafe x`,
    // niemals `x.as_unsafe()` — das nirgends deklariert ist und auch nicht
    // in der Grammatik steht.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

Eine Funktion deklariert `unsafe { ... }`-Blöcke, trägt aber kein
`@cap(...)`-Attribut. Das Capability-System von Verum macht jede
Sicherheitslockerung auf Typebene explizit; diese Regel macht diese
Konvention zu einer statischen Prüfung. (Hinweis: `@cap(...)` ist derzeit im
Attribut-Validator des Compilers nicht registriert und gibt `W0400` aus;
siehe die [Attribut-Registry](/de/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // löst aus

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // stummgeschaltet
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

Dieselbe Idee für FFI-Deklarationen. Elemente mit `@ffi(...)` oder
`@extern(...)` sollten ebenfalls `@cap(...)` deklarieren, damit die
Fremdschnittstellen-Capability nachvollziehbar bleibt.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // löst aus

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // stummgeschaltet
```

### `forbidden-context` — *error* {#forbidden-context-error}

Eine Funktion verwendet einen Kontext (`using [X]`), den
`[lint.context_policy.modules]` des Projekts in ihrem Modulpfad
verbietet. Standardmäßig deaktiviert; aktivieren durch Deklaration von
Regeln:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

Der spezifischste Treffer gewinnt (`"core.math.*"` schlägt `"core.*"`).
Die Diagnose nennt den Modulpfad, den beanstandeten Kontext, das
getroffene Glob-Muster und den Grund:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Performance {#performance}

### `large-copy` — *warn* {#large-copy-warn}

Ein Record ≥ 256 Bytes (Standard) wird als Wert statt als Referenz
übergeben, wodurch pro Aufruf viele Bytes kopiert werden.

```verum
fn render(scene: Scene) { … }         // löst aus (Scene ist groß)
fn render(scene: &Scene) { … }        // stummgeschaltet
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Eine enge Schleife mit vielen Dereferenzierungen von durch CBGR
(Capability-basierte Generationenreferenzen) verwalteten Referenzen.
Jede Dereferenzierung hat einen Ziel-Overhead von `< 15 ns`; das
Hochstufen auf `&checked` (vom Compiler als sicher bewiesen) senkt ihn
auf 0 ns.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // löst aus — &data ist verwaltet
}
// nach der Hochstufung:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

`unbounded_channel()` ohne Kapazitätsgrenze kann unter ungleichmäßiger
Produktivlast bis zum OOM wachsen. Geben Sie explizit eine Schranke an.

```verum
let (tx, rx) = unbounded_channel();              // löst aus
let (tx, rx) = bounded(1024);       // stummgeschaltet
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

`.clone()` auf einem Wert, der danach nicht mehr verwendet wird — ein
Move wäre kostenlos gewesen. Häufig beim Herausfaktorisieren von
Borrows.

```verum
// löst aus — `name` wird bei letzter Verwendung konsumiert, kein Clone nötig
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// stummgeschaltet — die Move-Variante ist kürzer und schneller
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` entfernt das abschließende `.clone()` automatisch; die
`fix.edits`-Nutzlast des Bots enthält den genauen Bytebereich für
LSP-Code-Actions.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

Erzwingt pro Modul unter `[lint.cbgr_budgets]` deklarierte Budgets für
CBGR-Dereferenzierungskosten. Eine verwaltete CBGR-Referenz (`&` / `&mut`)
in einem Modul, dessen `max_check_ns`-Budget unter den effektiven Kosten pro
Dereferenzierung liegt, löst diese Regel aus; stufen Sie heiße Referenzen
auf `&checked` (vom Compiler bewiesen, 0 ns) oder `&unsafe` (manueller
Sicherheitsnachweis, 0 ns) hoch.

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # optionale Profil-JSON-Datei

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = verwaltete Refs verboten
```

Die Auflösung wählt das spezifischste Modulmuster und fällt auf
`default_check_ns` zurück. Wenn `measurements` auf ein lesbares JSON-Profil
verweist, das dem untenstehenden Schema entspricht, wird das für das Modul
aufgezeichnete `deref_ns_p99` mit `max_check_ns` verglichen (und löst aus,
wenn `max_check_ns < deref_ns_p99`):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

Wenn `measurements` weggelassen wird, fehlt oder nicht parsbar ist,
verwendet die Durchsetzung die statische Schätzung von 15 ns pro
Dereferenzierung (mit einer Warnung auf stderr, falls eine konfigurierte
Datei nicht geparst werden kann): Jedes Modul, dessen Budget unter 15 ns
liegt, markiert jede verwaltete `&`- / `&mut`-Referenz statisch.

## Stil {#style}

### `unused-import` — *warn* {#unused-import-warn}

Eine `mount`-Anweisung, deren Importe in der Datei nirgends verwendet
werden. AST-basiert, wenn die Datei geparst werden kann; fällt
andernfalls auf Textscan zurück.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Rust-Ismen oder andere veraltete Syntax, die sich nicht zu gültigem
Verum kompilieren lässt oder einst gültig war und entfernt wurde. Die
Diagnose gibt den korrekten Ersatz aus:

| Rust-Ismus | Verum |
|------------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` Pfadtrennzeichen | `.` |

Bei `Box::new(x)` wenden Sie die vorgeschlagene Änderung von Hand an.
Andere Befunde, etwa `Vec<T>`, besitzen Edits, die `verum lint --fix`
anwenden kann.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Ein `match`-Zweig mit leerem Rumpf oder einem Rumpf, der nur `()`
enthält. Entfernen Sie entweder den Zweig (und lassen Sie den
`_`-Auffangzweig ihn behandeln) oder fügen Sie einen Rumpf hinzu.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Ein `TODO`- / `FIXME`- / `HACK`-Kommentar im Produktivcode (d. h. nicht
in `tests/` / `benches/`). Konfigurieren Sie den Schweregrad oder
unterdrücken Sie die Regel pfadspezifisch über `[lint.severity]` oder
`[lint.per_file_overrides]`.

### `single-variant-match` — *hint* {#single-variant-match-hint}

Ein `match` mit nur einem Nicht-`_`-Zweig. Ein `if let` ist kürzer und
klarer.

```verum
// löst aus
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// bevorzugt
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Ein komplexer Ausdruck (verkettete Methodenaufrufe, generischer Aufruf)
ohne explizite Typannotation. Annotationen machen den inferierten Typ
für Leser sichtbar.

### `shadow-binding` — *info* {#shadow-binding-info}

Eine `let`-Bindung überschattet eine Bindung aus einem äußeren
Gültigkeitsbereich. Unterdrücken Sie dies lokal mit
`@allow("shadow-binding")` oder passen Sie den Schweregrad unter
`[lint.severity]` an.

```verum
let x = 1;
{
    let x = 2;     // löst aus
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

Bezeichner entspricht nicht der `[lint.naming]`-Konvention des Projekts.
Pro Konstrukt: `fn`, `type`, `const`, `variant`, `field`, `module`,
`generic`. Erkannte Werte:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # FFI- / Konventionsausnahmen
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // löst aus (fn muss snake_case sein)
type bad_type is Int;    // löst aus (type muss PascalCase sein)
```

### `max-line-length` — *hint* {#max-line-length-hint}

Quellzeile überschreitet `[lint.style].max_line_length` Zeichen. Zählt
UTF-8-*Zeichen*, nicht Bytes. Standard 100; zum Deaktivieren auf 0
setzen.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

Funktionsrumpf überschreitet `[lint.style].max_fn_lines`. Die Länge
wird aus dem Quell-Span des Elements berechnet — vom Schlüsselwort `fn`
bis zur schließenden geschweiften Klammer. Standard 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

Funktion deklariert mehr Parameter als `[lint.style].max_fn_params`.
Standard 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Ein `match`-Ausdruck hat mehr Zweige als `[lint.style].max_match_arms`.
Durchläuft den AST, sodass verschachtelte `match`-Ausdrücke unabhängig
geprüft werden. Standard 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Öffentlicher Funktion oder öffentlichem Typ fehlt ein
`///`-Dokumentationskommentar. Die Erkennung prüft die Quellzeilen
unmittelbar über dem Element, überspringt Leerzeilen und `@`-Attribute,
bis sie entweder `///` sieht (stummgeschaltet) oder irgendetwas anderes
(löst aus).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // löst aus

/// Gibt Null zurück.
public fn yes_doc() -> Int { 0 }   // stummgeschaltet
```

### `architecture-violation` — *error* {#architecture-violation-error}

Ein `mount` überschreitet eine Schichtgrenze (nicht in `allow_imports`)
oder trifft auf ein explizites Verbot. Standardmäßig deaktiviert;
aktivieren durch Deklaration von Schichten und/oder Verboten:

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Schichtauflösung: spezifischster Abgleich des obersten Segmentpräfixes.
Verbotsauflösung: Ein Schlüssel wie `"core.crypto"` deckt `core.crypto`
und jeden verschachtelten Pfad darunter (`core.crypto.sign`, …) ab;
Glob-Muster funktionieren ebenfalls (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Eine Metaregel, die jeden benutzerdefinierten Eintrag in
`[[lint.custom]]` abdeckt, der den Block `[lint.custom.ast_match]`
anstelle eines Regex-`pattern` verwendet. Jede Benutzerregel gibt
Diagnosen unter ihrem eigenen `name` aus und nimmt am regulären
Schweregradfluss (`[lint.severity]`, Überschreibungen pro Datei,
`@allow(...)` im Quelltext, `--severity`-Filter) teil.

Der AST-Matcher stellt vier Formen bereit — eine erschöpfende Abdeckung
der Muster, die die meisten Teams ausdrücken möchten, ohne einen eigenen
Rust-Pass schreiben zu müssen:

| `kind` | Selektoren | Löst aus bei |
|--------|------------|--------------|
| `method_call` | `method = "<name>"` | `recv.method(args)`-Aufrufen |
| `call` | `path = "<a.b.c>"` | freien Aufrufen mit gepunktetem Pfad (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | Elementen mit der Annotation `@attr` |
| `unsafe_block` | (keine) | jedem `unsafe { … }`-Block |

Ausgearbeitetes Beispiel:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

AST-Musterregeln sind deutlich präziser als Regex-Regeln — sie
durchlaufen das geparste Modul über `verum_ast.Visitor`, sodass sie
nicht auf Text in Zeichenkettenliteralen oder Kommentaren auslösen. Das
vollständige Schema ist unter
[`[[lint.custom]]` · AST-Musterregeln](/de/docs/reference/lint-configuration#ast-pattern-rules)
dokumentiert.

## Dateiübergreifende Regeln {#cross-file-rules}

Diese Regeln arbeiten auf dem zusammengesetzten Korpus, nicht jeweils
auf einer einzelnen Datei. Sie laufen in der Phase nach der Aggregation,
nachdem jeder Einzeldatei-Durchlauf abgeschlossen ist, sodass sie den
vollständigen `mount`-Graph, die vollständige Menge öffentlicher Symbole
sowie den Quelltext jeder Datei sehen. Nützlich für Regeln, die eine
projektweite Sicht erfordern: Zykluserkennung, Suche nach totem Code,
Konsistenz öffentlicher APIs.

### `circular-import` — *error* {#circular-import-error}

Tiefensuche (DFS) über den `mount`-Graph; meldet jeden Zyklus einmal an
seinem Eintrittsknoten, mit der vollständigen Kette in der Meldung
(`a → b → c → a`). Löst nur bei Zyklen vollständig innerhalb des Korpus
aus — `mount-cycle-via-stdlib` fängt die schwierigere Variante ab, bei
der der Zyklus über einen Re-Export der Standardbibliothek geleitet wird.

```verum
// löst aus — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a hängt von b ab
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // und b hängt von a ab — Zyklus
public fn from_b() { a.from_a(); }
```

Standardlösung: Extrahieren Sie die gemeinsamen Typen in ein drittes
Blattmodul, das beide einbinden können.

### `orphan-module` — *hint* {#orphan-module-hint}

Eine `.vr`-Datei unter `src/`, die von keiner anderen Datei per `mount`
eingebunden wird. Überspringt Einstiegspunktkonventionen
(`main.vr` / `lib.vr` / `mod.vr`) sowie jede Datei, deren gepunkteter
Name ein Präfix besitzt, das bereits eingebunden wird — `mount foo`
deckt `foo.bar` implizit ab.

### `dead-module` — *hint* {#dead-module-hint}

Eine Datei ist von keinem Einstiegspunkt entlang des `mount`-Graphen
aus erreichbar. Unterscheidet sich von `orphan-module`: `orphan-module`
bedeutet *„niemand bindet sie ein“*; `dead-module` bedeutet *„keine
Kette von Mounts ab einem Einstiegspunkt erreicht sie“* — eine Datei
kann eingebunden und dennoch unerreichbar sein, wenn die Kette selbst
tot ist.

### `unused-public` — *hint* — Opt-in {#unused-public-hint-opt-in}

Öffentliches Symbol, dessen Name in keiner anderen Datei als
eigenständiger Bezeichner vorkommt. Heuristik — qualifizierte
Umbenennungen und reflektive Nutzung liegen außerhalb des
Erfassungsbereichs; standardmäßig deaktiviert, um störende Meldungen
bei Bibliotheksprojekten zu vermeiden, deren Konsumenten außerhalb des
Workspace leben. Aktivierung per:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Nicht-öffentliches Symbol ohne Aufrufer in seiner eigenen Datei.
Ergänzt `unused-public`; zusammen decken sie toten Code auf beiden
Seiten der Sichtbarkeitsgrenze ab. Überspringt `main` / `init` /
`_start` — Laufzeit-Einstiegspunkte werden extern referenziert.

```verum
// löst aus — helper ist privat und wird nie aufgerufen
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// stummgeschaltet — main ruft helper auf
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Verwenden Sie `@allow("unused-private")` an der Deklaration, wenn das
Symbol absichtlich für künftige Nutzung beibehalten wird; die Regel
bleibt für dieses eine Element ruhig, ohne sich für die gesamte Datei
zu deaktivieren.

### `inconsistent-public-doc` — *hint* — Opt-in {#inconsistent-public-doc-hint-opt-in}

Ein Modul exportiert K öffentliche Symbole, M davon besitzen
`///`-Dokumentationskommentare. Löst aus, wenn 0 < M < K — der Fall
der Inkonsistenz. Alles-oder-nichts bleibt unbeanstandet (manche Module
brauchen berechtigterweise keine Dokumentation; das entscheidet der
Benutzer). Aktivierung per:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Eine Datei im Benutzerkorpus bindet einen Standardbibliothekspfad (`core.X`
oder das ältere `stdlib.X`) ein, dessen erstes Segment nach dem Präfix sich
mit einem Top-Level-Benutzernamensraum überschneidet. Fängt den
Roundtrip-Zyklus ab, den `circular-import` übersieht, weil die
Standardbibliothek aus Sicht des Linters eine Black Box ist. Fehlalarme sind
selten, aber möglich — unterdrücken Sie sie mit
`@allow("mount-cycle-via-stdlib")`, wenn der Pfad eine legitime
Weiterleitung eines anderen Namens ist.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

Die Signatur eines öffentlichen Symbols erwähnt `&unsafe` oder
`unsafe fn`. Fängt unbeabsichtigtes Durchsickern unsicherer
Oberflächen an der öffentlichen API-Grenze des Projekts ab. Der
Signaturscan erfolgt auf Textebene auf dem Quelltext der Deklaration;
die Fehlalarmrate ist gering, da diese Token in sicherem Code
praktisch nie vorkommen.

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

Ein AST-gestützter Verifikationsdurchlauf (`BoolEqInConjunctionPass` in
`lint_engine.rs`), der Prüfungen auf boolesche Gleichheit innerhalb
logischer Konjunktionen (zum Beispiel `flag == true && ...` oder
`a == false && ...`) meldet, wo ein direktes boolesches Prädikat oder
eine Negation klarer ist und redundante SMT-Kodierung vermeidet.

## Querverweis: Schweregrad / Kategorie {#severity-category-cross-reference}

| Regel | Kat. | Standard | Implementierung |
|-------|------|----------|-----------------|
| `missing-context-decl` | safety | error | Textscan |
| `deprecated-syntax` | style | error | Textscan + Autofix |
| `mutable-capture-in-spawn` | safety | error | Textscan |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | Textscan |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | Textscan |
| `missing-error-context` | safety | warn | Textscan |
| `large-copy` | performance | warn | Textscan |
| `unused-result` | safety | warn | Textscan |
| `missing-cleanup` | safety | warn | Textscan |
| `unbounded-channel` | performance | warn | Textscan |
| `missing-timeout` | safety | warn | Textscan |
| `redundant-clone` | performance | warn | Textscan |
| `empty-match-arm` | style | warn | Textscan |
| `todo-in-code` | style | warn | Textscan |
| `unsafe-ref-in-public` | safety | warn | Textscan |
| `cbgr-hotspot` | performance | info | Textscan |
| `single-variant-match` | style | hint | Textscan |
| `missing-type-annotation` | style | hint | Textscan |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST**  |
| `verify-implied-by-refinement` | verification | warn | **AST**  |
| `public-must-have-verify` | verification | hint | **AST**  |
| `unsafe-without-capability` | safety | warn | **AST**  |
| `ffi-without-capability` | safety | warn | **AST**  |
| `forbidden-context` | safety | error | **AST**  |
| `architecture-violation` | style | error | **AST**  |
| `cbgr-budget-exceeded` | performance | warn | **AST**  |
| `naming-convention` | style | warn | **AST**  |
| `max-line-length` | style | hint | **AST**  |
| `max-fn-lines` | style | hint | **AST**  |
| `max-fn-params` | style | hint | **AST**  |
| `max-match-arms` | style | hint | **AST**  |
| `public-must-have-doc` | style | hint | **AST**  |
| `circular-import` | style | error | **AST** (Korpus) |
| `orphan-module` | style | hint | **AST** (Korpus) |
| `unused-public` | style | hint | **AST** (Korpus, Opt-in) |
| `unused-private` | style | hint | **AST** (Korpus) |
| `dead-module` | style | hint | **AST** (Korpus) |
| `inconsistent-public-doc` | style | hint | **AST** (Korpus, Opt-in) |
| `mount-cycle-via-stdlib` | style | warn | **AST** (Korpus) |
| `pub-exports-unsafe` | safety | warn | Textscan |
| `parse-error` | safety | error | Parser-Metaregel |
| `custom-ast-rule` | style | warn | **AST** (benutzerdefiniert) |
| `shadow-binding` | style | info | Textscan |

AST-gestützte Regeln (auf Basis von `verum_ast.Visitor`) haben bei
ihrem Prüfgegenstand null Fehlalarme — `redundant-refinement` lässt
sich nicht durch ein `{ true }` innerhalb eines Zeichenkettenliterals
oder Kommentars täuschen, wie es bei einer Textscan-Regel der Fall
wäre. Beide Engines ergänzen einander: AST-Regeln lesen *Struktur*,
Textscan-Regeln lesen *Zeichenketten*, und jede ist für eine Form von
Evidenz das richtige Werkzeug.

## Compiler-interne Lint-Familien {#compiler-internal-lint-families}

Die obigen eigenständigen `verum lint`-Regeln verwenden Bezeichner in
**Kebab-Case** und werden von `verum lint --list-rules` aufgezählt. Eine
separate Gruppe compiler-interner Lints (definiert in `verum_compiler::lint`)
löst während der Kompilierung (`verum build`) aus, um Abweichungen in den
Subsystemen für Intrinsics, Staged-Meta und die Standardbibliothek
abzufangen. Diese verwenden Bezeichner in **Snake_Case** sowie `Wxxxx`- /
`Exxxx`-Codes aus drei Bereichen:

* `09xx` — Intrinsics-Aufruf-Diagnosen (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — Staged-Meta-Auswertungsdiagnosen (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — Stdlib-API-Gefahren (`W0505` / `E0500`).

Bei `verum build` konfigurieren `-D <name>`, `-W <name>`, `-A <name>` und
`-F <name>` die von `verum_compiler::lint::LintConfig` akzeptierten
Build-Lints (alle `intrinsic_*`- / `missing_intrinsic`-Regeln, `missing_docs`,
`missing_param_docs`, `doc_integrity` und `warnings`). Diese
compiler-internen Familien sind vom `verum lint`-Katalog getrennt und
erscheinen nicht in `verum lint --list-rules`.

### `intrinsic_*` — Intrinsics-Aufruf-Diagnosen {#intrinsic-intrinsic-call-diagnostics}

Löst aus, wenn eine mit `@intrinsic("name")` annotierte Funktion auf
eine Weise referenziert wird, die nicht zur Form in der Registry passt.

| Regel                        | Standard | Warn- / Fehlercode | Löst aus bei                                                                      |
|------------------------------|----------|--------------------|-----------------------------------------------------------------------------------|
| `missing_intrinsic`          | warn     | `W0901` / `E0901`  | Verweis auf ein `@intrinsic("name")`, dessen Registry-Eintrag fehlt.              |
| `intrinsic_arg_count`        | error    | `W0900` / `E0902`  | Falsche Argumentanzahl an einer registrierten Intrinsic-Aufrufstelle.             |
| `intrinsic_arg_type`         | error    | `W0900` / `E0903`  | Falscher Argumenttyp — die Intrinsic-Typprüfung hat die Aufrufform abgelehnt.     |
| `intrinsic_protocol_bound`   | error    | `W0900` / `E0904`  | Argumenttyp verfehlt die Protokollschranke des Intrinsics (z. B. `Add` für `+`).  |
| `intrinsic_platform`         | error    | `W0900` / `E0905`  | Intrinsic ist auf der aktuellen Zielplattform nicht verfügbar.                    |
| `intrinsic_const_eval`       | error    | `W0900` / `E0906`  | `@const`-ausgewerteter Intrinsic-Aufruf divergierte oder lieferte einen typisierten Fehler. |
| `intrinsic_deprecated`       | warn     | `W0902` / `E0900`  | Verweis auf ein registriertes, aber veraltetes Intrinsic; schlägt den Ersatz vor. |
| `intrinsic_unstable`         | warn     | `W0903` / `E0900`  | Verweis auf ein instabiles Intrinsic; Hochstufen auf `allow` schaltet die Warnung aus. |

### Staged-Meta-Diagnosen {#staged-meta-diagnostics}

Löst aus dem Staged-Meta-Evaluator (`meta fn`- / `meta(N)`- / `@const`- /
`@derive`- / `@cfg`-Auswertungsdurchläufe) aus, wenn die Stufendisziplin
verletzt wird.

| Regel                   | Standard | Warn- / Fehlercode | Löst aus bei                                                                                          |
|-------------------------|----------|--------------------|-------------------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error    | `W1000` / `E1001`  | `quote { ... }` in einer `meta`- / `meta(N)`-Funktion erzeugt Code für die falsche Stufe (Stufe N muss Stufe N−1 erzeugen). |
| `cross_stage_call`      | error    | `W1000` / `E1002`  | `meta`-Funktion höherer Stufe ruft eine Funktion niedrigerer Stufe direkt auf, statt Code zu erzeugen, der sie aufruft. |
| `stage_overflow`        | error    | `W1000` / `E1003`  | Funktion deklariert eine Stufe, die das in `Verum.toml` konfigurierte `max_stage_level` überschreitet. |
| `cyclic_stage`          | error    | `W1000` / `E1004`  | Stufen-Aufrufgraph zwischen `meta`-Funktionen enthält einen Zyklus (würde zur Kompilierzeit nicht terminieren). |
| `invalid_stage_escape`  | error    | `W1000` / `E1005`  | Stufen-Escape `$(stage N){ expr }` (oder `lift(expr)`) gibt eine ungültige oder ungebundene Stufe an. |
| `unused_stage`          | warn     | `W1001` / `E1000`  | Eine `meta(N)`-Funktion ist definiert, wird aber während der Kompilierung nie aufgerufen.             |
| `stage_downgrade`       | warn     | `W1002` / `E1000`  | Eine `meta(N)`-Funktion erzeugt nur Code für Stufe N−2 oder niedriger und kann auf eine niedrigere Stufe herabgestuft werden. |

### Stdlib-API-Gefahren {#stdlib-api-hazards}

| Regel             | Standard | Warn- / Fehlercode | Löst aus bei                                                                                          |
|-------------------|----------|--------------------|-------------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn     | `W0505` / `E0500`  | `Map.get(key)` wird verwendet, wo `Map.get_or(key, default)` oder Pattern-Matching auf den `Maybe`-Rückgabewert das empfohlene Idiom ist. |

## Steuerung des Regel-Schweregrads {#how-to-control-rule-severity}

Drei Wege, von fein nach grob:

```toml
# 1. Pro Regel, über den Namen (am präzisesten)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. Über eine Voreinstellung
[lint]
extends = "strict"           # stuft Sicherheits-/Verifikationswarnungen zu Fehlern hoch

# 3. Nach Kategorie — implizit über die obige Voreinstellungstabelle.
```

Zusätzlich die Steuerung an der Aufrufstelle direkt im Quelltext — Regelnamen
in Kebab-Case müssen als Zeichenkettenliterale in Anführungszeichen stehen
(ohne Anführungszeichen wird `unused-import` als Subtraktion geparst). Bei
Überlappung gewinnt die spezifischste Quellspanne, und `@allow` unterdrückt
passende Diagnosen, bevor die Suche nach dem konfigurierten Schweregrad läuft:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* diesen Typ wieder in eine strengere Prüfung einbeziehen */ };
```

Der an `@allow` / `@deny` / `@warn` übergebene Regelname ist derselbe
Bezeichner in Kebab-Case, der in `verum lint --list-rules` angezeigt wird.

## Siehe auch {#see-also}

- **[Referenz → Lint-Konfiguration](/de/docs/reference/lint-configuration)** — vollständiges Schema.
- **[Referenz → CLI-Befehle → `verum lint`](/de/docs/reference/cli-commands#verum-lint)** — Flags.
- **[Referenz → Attribut-Registry](/de/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
