---
sidebar_position: 11
title: Lint-Konfiguration
description: "Verum-Dokumentation: Lint-Konfiguration."
locale: "de"
canonicalId: "reference/lint-configuration"
canonicalSha256: "4485597efed66d56"
slug: "/de/docs/reference/lint-configuration"
---

# `[lint]`-Konfiguration {#lint-configuration}

`verum lint` liest seine Richtlinien aus dem `[lint]`-Block in `verum.toml`
oder — wenn Sie das Manifest lieber schlank halten möchten — aus einer
eigenen `.verum/lint.toml`. Das Schema spiegelt den Rest des Manifests
(`[verify]`, `[linker]`, `[codegen]`), sodass es sich sofort vertraut
anfühlt, sobald Sie irgendetwas anderes in Verum konfiguriert haben.

Was es von bisherigen Lintern unterscheidet, ist, dass die Regeln auf
eine Weise **sprachbewusst** sind, wie es ein generischer AST-Visitor
nicht sein kann:

- **Verfeinerungsbewusst** — Regeln können Prädikatformen lesen
  (`Int{ x > 0 }`) und auf redundante oder fehlende Einschränkungen
  reagieren.
- **Capability-bewusst** — `[lint.capability_policy]`-Regeln sind für
  explizite Capability-Annotationen konfiguriert (Hinweis: `@cap(...)` ist
  derzeit im Attribut-Validator nicht registriert und gibt `W0400` aus;
  siehe die [Attribut-Registry](/de/docs/reference/attribute-registry)).
- **Kontextbewusst** — die `using [Database, Logger]`-Klausel ist eine
  erstklassige Regeleingabe.
- **CBGR-Stufen-bewusst** — verwaltetes `&` (~15 ns) gegenüber
  `&checked` (0 ns) gegenüber `&unsafe` erscheint in den Diagnosen, und
  Budgetregeln setzen Kostenobergrenzen pro Modul durch.

Die folgende Referenz dokumentiert das vollständige Konfigurationsschema
von `verum lint`.

## Schnellstart {#quick-start}

Die Standardwerte sind vernünftig — ein Projekt ohne `[lint]`-Block
verwendet die Voreinstellung `recommended`. Zur Anpassung:

```toml
# verum.toml
[lint]
extends = "recommended"           # oder "minimal" | "strict" | "relaxed"

# Schweregrad pro Regel anpassen
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# regelspezifische Einstellungen
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# Überschreibungen pro Datei
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

Das war's. Die übrigen Abschnitte zeigen jede verfügbare Stellschraube.

### Ausführbares Lint-konformes Beispiel {#runnable-lint-clean-example}

Speichern Sie die folgende Datei und führen Sie `verum lint` zusammen mit `verum run` aus, um zu bestätigen, dass verfeinerte Typen, ausgeliehene Parameter und explizite Zusicherungen die Voreinstellungen `recommended` und `strict` beanstandungslos bestehen:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## `[lint]` auf oberster Ebene {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # Basisvoreinstellung (§ Voreinstellungen)
disabled = []                     # stummgeschaltete Regeln (Synonym: severity = "off")
denied   = ["deprecated-syntax"]  # Regeln, die auf Schweregrad error erzwungen werden
allowed  = []                     # stummgeschaltete Regeln („allow“-Verb der Lint-Klasse)
warned   = []                     # Regeln, die auf warn erzwungen werden

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| Schlüssel | Typ | Standard | Bedeutung |
|-----------|-----|----------|-----------|
| `extends` | Zeichenkette | `"recommended"` | Integrierte Voreinstellung, von der geerbt wird. Siehe [§ Voreinstellungen](#presets). |
| `disabled` | Liste von Zeichenketten | `[]` | Vollständig zu deaktivierende Regeln. Gleiche Wirkung wie `severity.<rule> = "off"`. |
| `denied` | Liste von Zeichenketten | `[]` | Schweregrad auf `error` erzwingen. |
| `warned` | Liste von Zeichenketten | `[]` | Schweregrad auf `warn` erzwingen. |
| `allowed` | Liste von Zeichenketten | `[]` | Stummschalten (Synonym für `disabled`; libtest-Konvention). |
| `include` | Glob-Liste | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | Dateien, die der Linter durchläuft. |
| `exclude` | Glob-Liste | `["target/**", "vendor/**"]` | Wird von `include` abgezogen. |

## Schweregrad pro Regel {#per-rule-severity}

Überschreibt die Standardstufe einer Regel, ohne sie zu deaktivieren:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # entspricht disabled = ["todo-in-code"]
```

Akzeptierte Werte: `error | warn | info | hint | off`.

Die Liste der Regelnamen wird beim Laden validiert — Tippfehler
erscheinen als `error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`.

## Konfiguration pro Regel {#per-rule-configuration}

Regeln mit Parametern stehen unter `[lint.rules.<rule_name>]`:

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # TODO-Form erforderlich

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # `mount foo.*` ohne Treffer

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

Jede Regel dokumentiert ihre Optionen unter `verum lint --explain
<rule>`. Unbekannte Schlüssel innerhalb des Abschnitts einer bekannten
Regel sind Fehler.

## Überschreibungen pro Datei {#per-file-overrides}

Glob- (oder Teilstring-)Abgleich gegen den relativen Pfad:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Jede Überschreibung akzeptiert dieselben Schlüssel wie die oberste
Ebene: `allow`, `deny`, `warn`, `disable`, `include` (ersetzt
Elterneintrag), `exclude`.

## Profile {#profiles}

Benannte Profile werden über `verum lint --profile <name>` (oder die
Umgebungsvariable `VERUM_LINT_PROFILE`) ausgewählt. Profile erben
standardmäßig und können jeden Schlüssel auf oberster Ebene
überschreiben:

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

Dies spiegelt `[verify.profiles.<name>]` wider.

## Architektur / Schichtenbildung {#architecture-layering}

Schichtenbildung und Verbotslisten verwandeln Modulimport-Beschränkungen
in mechanisch durchgesetzte Regeln:

```toml
[lint.architecture]
strict_layering = true                 # Fehler bei jedem verbotenen Import
report_metrics  = true                 # Fan-in- / Fan-out-Hinweise ausgeben

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# richtungsbewusst: „X darf nicht aus Y importieren“
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Auflösung: Jedes `mount X.Y.Z` wird mit den Regeln der Schicht der
importierenden Datei sowie allen expliziten Verboten abgeglichen.
Verstöße erscheinen als `architecture-violation`-Lint-Treffer.

## Namenskonventionen {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # FFI-Typen folgen fremder Konvention
```

Erkannte Werte: `snake_case`, `kebab-case`, `PascalCase`, `camelCase`,
`SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`. Nicht erkannte Werte
führen zu Fehlern beim Laden der Konfiguration.

## Verum-spezifische Richtlinienblöcke {#verum-unique-policy-blocks}

Diese Blöcke sind das herausragende Merkmal des Linters — keine andere
Sprache bietet sie, weil keine andere Sprache Verfeinerungstypen, ein
Kontextsystem, Capabilities und ein abgestuftes Speichermodell auf
Typebene offenlegt.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # öffentliche fns: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # verfeinerte Parameter implizieren @verify
disallow_redundant_refinements    = true   # `Int{ true }` usw.
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="Vorausschauender Status des @cap(...)-Attributs"}
Die untenstehenden Schemaschlüssel unter `[lint.capability_policy]` werden in
`verum.toml` geparst, aber `@cap(...)` ist im Attribut-Validator des Compilers
noch nicht registriert (die Verwendung von `@cap(...)` gibt derzeit `W0400`
aus; siehe [Referenz → Attribut-Registry](/de/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ @cap-Deklaration
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

Die Schlüssel `forbid`, `allow`, `forbid_all` spiegeln explizite Listen
im VPN-Stil wider. Die Auflösung folgt der Glob-Rangfolge der
Manifestabschnitte (der spezifischere Pfad gewinnt).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ &checked / &unsafe erforderlich
```

Wird von `cbgr-budget-exceeded` gelesen. Wenn über `measurements` eine
gültige Profildatei konfiguriert ist, vergleicht der Lint den aufgezeichneten
`deref_ns_p99`-Wert mit dem Budget; andernfalls greift er auf die statische
Schätzung von 15 ns pro Dereferenzierung zurück.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # public fn ⇒ @verify(...) erforderlich
default_strategy_for_lint     = "fast"     # Modus, den die automatische Empfehlung nutzt
```

## Dokumentationsrichtlinie {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # hoher Aufwand — Opt-in
example_must_compile      = true           # /// @example-Blöcke müssen `verum check` bestehen
```

## Stilrichtlinie über die Benennung hinaus {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## Schweregrad-, Ausgabe- und Korrekturrichtlinie {#severity-output-fix-policy}

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # Tippfehler-Schutz

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

`auto_fix`-Stufen:

- `off` — niemals anwenden, nur in der Ausgabe vorschlagen.
- `safe-only` (Standard) — Regeln anwenden, die nachweislich die
  Semantik nicht verändern (Leerraum, redundantes Klonen,
  Glob-zu-explizit-Importe).
- `all` — jede Regel mit einem `suggestion`-Feld anwenden. Kann für
  bessere Lesbarkeit neu formatieren; prüfen Sie den Diff.
- `manual` — ein Unified Diff nach `target/lint/fixes.diff` ausgeben,
  das der Benutzer selbst anwenden kann.

## Ausgabeschemata {#output-schemas}

Jedes `--format` erzeugt einen stabilen, dokumentierten Datenstrom —
CI-Skripte und Dashboards können sich darauf verlassen, dass die Form
über Patch-Releases hinweg gleich bleibt.

### `--format human` — Diagnoseausgaben mit Span-Unterstreichung {#format-human-span-underlined-diagnostics}

Die Darstellung, die jeder Rust- / Python- / JS-Entwickler kennt:
Regelcode in Klammern, Dateipfad mit `--> `, die beanstandete
Quellzeile, eine Caret-Unterstreichung an der Spalte, auf die das
Problem zeigt, und eine Hilfezeile, wenn die Regel einen Vorschlag
bietet. Bei `Box::new(5)` erscheint die Allokationsdiagnose in Spalte 13.
Eine zweite Diagnose zeigt auf das `::`-Trennzeichen in Spalte 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

Die Caret-Länge läuft durch das bezeichnerähnliche Token ab der Spalte
und ist auf 80 Zeichen begrenzt, sodass eine extrem lange Zeile niemals
den Bildschirm füllt. ANSI-Farbe wird über den bestehenden
`--color`-fähigen Pfad hinzugefügt; das Setzen von `NO_COLOR=1` erzeugt
dieselbe Diagnose monochrom — nützlich für CI-Logs, die ANSI entfernen.

Dieses Format ist der empfohlene Standard für menschliche Leser. Das
`pretty`-Format bleibt (und ist der Standard) aus
Kompatibilitätsgründen für bestehende Skripte verfügbar, die seine
Ausgabe parsen.

### `--format json` — zeilenweise getrenntes JSON {#format-json-newline-delimited-json}

Ein Problem pro Zeile. Jede Zeile trägt `schema_version`, sodass ein
Konsument vor dem Parsen der Felder prüfen kann, ob er das Format
versteht. Das Hinzufügen neuer Felder ist abwärtskompatibel; das
Umbenennen oder Entfernen von Feldern erhöht die Version. Die folgende
Allokationsdiagnose ist zur besseren Lesbarkeit formatiert dargestellt.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Feld | Typ | Hinweise |
|------|-----|----------|
| `event` | Zeichenkette | Für Diagnosezeilen immer `"lint"` |
| `schema_version` | Ganzzahl | `1` |
| `rule` | Zeichenkette | Regelname in Kebab-Case |
| `level` | Zeichenkette | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | Zeichenkette | Pfad relativ zum Aufrufverzeichnis |
| `line` | Ganzzahl | 1-basiert |
| `column` | Ganzzahl | 1-basiert |
| `message` | Zeichenkette | Menschenlesbare Zusammenfassung |
| `fixable` | Boolean | `true`, wenn `--fix` dieses Problem beheben kann |
| `suggestion` | Zeichenkette | Ersetzungs- / Hinweistext. Vorhanden, wenn `fixable` gleich `true` ist; kann auch bei nicht automatisch behebbaren Problemen als Hinweis auf eine manuelle Aktion erscheinen |
| `fix.edits` | Array | Strukturierte Edits im LSP-Stil, wenn ein Autofix verfügbar ist. Nur bei `fixable`-Problemen mit präziser Ersetzung vorhanden. Jedes Element: `{start_line, start_column, end_line, end_column, new_text}`, alle 1-basiert. Das Hinzufügen dieses Felds ist nicht brechend — `schema_version` bleibt auf 1; Konsumenten, die `fix` nicht kennen, ignorieren es |

#### Streaming und Reihenfolge {#streaming-ordering}

`--format json` läuft im **Streaming-Modus**, wenn der Lauf weder
`--baseline` (Lesen oder `--write-baseline`) noch `--fix` verwendet.
Diagnosen werden nach Abschluss der Einzeldatei-Phase jeder Datei nach
stdout ausgegeben, während dateiübergreifende Befunde am Ende der
dateiübergreifenden Phase ausgegeben werden. Die Time-to-First-Byte
sinkt von „Latenz über das gesamte Korpus“ auf „Einzeldatei-Latenz“ —
nützlich für IDE-/CI-Konsumenten, die die ersten Probleme bereits
anzeigen möchten, während spätere Dateien noch analysiert werden.

Konsequenz: **Die Reihenfolge ist nicht nach Dateien sortiert**. Die
Streaming-Reihenfolge richtet sich nach dem Abschluss der
Worker-Threads, was unter Rayon-Parallelität nicht deterministisch ist.
Die schemastabile Identität einer Diagnose lautet
`(rule, file, line, column)` — Konsumenten, die eine sortierte Liste
benötigen, sollten nachträglich nach diesen Schlüsseln sortieren.

Sobald eine der Optionen `--baseline` / `--write-baseline` / `--fix`
aktiv ist, fällt der Runner auf den nicht-streamenden Pfad zurück:
Jede Diagnose wird gepuffert, sortiert, gefiltert und als ein einziger
Block ausgegeben. Das Schema und die Feldmenge sind identisch; nur die
Reihenfolge ändert sich.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Ein JSON-Dokument pro Lauf, konform zum OASIS-SARIF-2.1.0-Schema.
Verwendet von GitHub Code Scanning, Azure DevOps und den meisten
Aggregatoren für statische Analyse. Das Stufenvokabular wird wie folgt
abgebildet:

| Verum-Stufe | SARIF-Stufe |
|-------------|-------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | (ausgelassen) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13`, gefolgt von einem `1..N`-Plan und einer `ok`- /
`not ok`-Zeile pro Problem. Fehler und Warnungen geben `not ok` aus;
Info und Hinweis geben `ok ... # SKIP info` aus, damit strikte
TAP-Konsumenten bei nicht blockierenden Problemen nicht fehlschlagen.
Jedes `not ok` trägt einen YAML-Diagnoseblock mit Regel, Stufe, Datei,
Zeile und Spalte.

### `--format github-actions` {#format-github-actions}

Eine Workflow-Annotationszeile pro Problem:
`::error file=path,line=N,col=M,title=<rule><message>`. Zeilenumbrüche
in der Nachricht werden als `%0A` kodiert, sodass mehrzeilige
Nachrichten den zeilenorientierten Annotationsparser von GitHub
überstehen.

## Attribute im Quelltext {#in-source-attributes}

Überschreibung für ein einzelnes Element, ohne `verum.toml` anzufassen.
Regelnamen im Kebab-Case müssen als Zeichenkettenliterale in
Anführungszeichen gesetzt werden (ohne Anführungszeichen wird `unused-import`
als Subtraktion `unused - import` geparst):

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

`reason = "..."` ist erforderlich, wenn `require_allow_reason = true`
(Standard in der Voreinstellung `strict`). Die Begründung landet in der
`--format json`-Ausgabe, sodass Prüfer sehen, *warum* ein Lint
stummgeschaltet wurde.

Geltungsbereich von Attributen:

- an einer `fn` → deckt die Quellcode-Spanne der Funktion ab
- an einem `type` → deckt die Quellcode-Spanne der Typdeklaration ab
- an einem `theorem`, `lemma`, `corollary` oder `axiom` → deckt die Quellcode-Spanne dieser Deklaration ab
- auf Modul- (Datei-)Ebene → deckt jede Zeile in der Datei ab

## Regel-Veraltung & Migration {#rule-deprecations-migration}

Wenn eine Regel umbenannt wird (oder zur Entfernung vorgesehen ist),
verschwindet sie nicht sofort — das würde jede Konfiguration brechen,
die auf sie verweist. Stattdessen wechselt die Regel in den Status
*Deprecated*: Sie löst keine eigenen Diagnosen mehr aus, aber Verweise
auf sie (`[lint.severity]`, `@allow / @deny / @warn`, CLI-Flags)
funktionieren ein Minor-Release lang weiter und geben einen Hinweis auf
den Ersatz aus.

Der Veraltungszyklus:

1. **Als veraltet markieren.** Die Regel wandert in die Nebentabelle
   `DEPRECATED_RULES` mit `since: "<version>"` und
   `replacement: Some(...)`. `--list-rules` kommentiert sie mit:
   `[DEPRECATED — use new-name]`.
2. **Übergangsfrist von einem Release.** Während dieses Fensters
   funktionieren beide Namen; die Unterdrückungen des alten Namens
   gelten weiterhin für die Auslösungen des neuen Namens.
3. **Entfernung.** Das nächste Minor-Release entfernt den Eintrag sowohl
   aus dem Katalog als auch aus der Veraltungsliste. Konfigurationen,
   die noch auf den alten Namen verweisen, scheitern bei
   `--validate-config`.

Die Liste der veralteten Regeln ist leer, solange keine Regeln über
diesen Veraltungs-Workflow umbenannt oder zurückgezogen wurden.

## Lint-Gruppen {#lint-groups}

`extends` akzeptiert die vier integrierten Voreinstellungen *sowie*
`verum::<group>`-Handles für optionale Regelfamilien. Verwenden Sie eine
Gruppe, wenn Sie ein benanntes Bündel von Regeln einschalten möchten,
ohne jeden Namen einzeln in `[lint.severity]` aufzuzählen.

```toml
[lint]
extends = "verum::strict"
```

Verfügbare Gruppen:

| Gruppe | Mitglieder |
|--------|------------|
| `verum::correctness` | jede Regel auf Fehlerstufe. Das Mindest-Gate, das echte Bugs abfängt. |
| `verum::strict` | jede Sicherheits- + Verifikationsregel sowie jede Regel auf Fehlerstufe. CI-tauglich. |
| `verum::pedantic` | jede Regel auf Hinweisstufe. Modus für Codebasis-Refactoring. |
| `verum::nursery` | experimentelle Regeln (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). In jeder anderen Voreinstellung standardmäßig aus. |
| `verum::deprecated` | Regeln, die zur Entfernung vorgesehen sind; leer, wenn keine Regeln als veraltet markiert sind. |

Führen Sie `verum lint --list-groups` aus, um jede Gruppe mit ihren
aktuellen Mitgliedsregeln auszugeben — die Registry ist die
Wahrheitsquelle, sodass dieser Befehl immer genau mit dem übereinstimmt,
was das Binary tatsächlich anwendet.

## Benutzerdefinierte Regeln {#custom-rules}

Zwei Varianten: **Regex**-Regeln (Textscan — schnell, unscharf,
nützlich zum Abfangen von Zeichenkettenkonventionen wie TODO-Formaten)
und **AST-Muster**-Regeln (AST-bewusst, deutlich präziser — sie
durchlaufen das geparste Modul, sodass sie nicht auf Teilstrings in
Zeichenkettenliteralen oder Kommentaren auslösen können). Eine Regel
gibt genau eines von `pattern` oder `[lint.custom.ast_match]` an.

### Regex-Regeln {#regex-rules}

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # Auto-Fix-Ersetzung (optional)
```

### AST-Musterregeln {#ast-pattern-rules}

```toml
# 1. Methodenaufruf-Abgleich: jeder `.method(...)`-Aufruf.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Freier Funktionsaufruf-Abgleich: gepunkteter Pfad-Aufruf.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Attribut-Abgleich: jedes Element mit diesem @Attribut.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Unsafe-Block-Abgleich: jeder `unsafe { ... }`-Block.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Die vier `kind`-Werte decken die AST-Formen erschöpfend ab, die die
meisten Teams benötigen — Methodenaufrufe, freie Aufrufe,
Attributprüfungen und `unsafe`-Blöcke. Jede Regel durchläuft das
geparste Modul über `verum_ast.Visitor` und gibt Diagnosen unter ihrem
`name` aus, sodass dasselbe `[lint.severity]`, dieselben
Überschreibungen pro Datei, `@allow(...)`-Attribute und der
`--severity`-Filter der integrierten Regeln einheitlich auch für
benutzerdefinierte Regeln gelten.

| Feld | Erforderlich | Bedeutung |
|------|--------------|-----------|
| `name` | ja | Regelname (Kebab-Case, keine Konflikte mit integrierten Regeln) |
| `pattern` | eines von pattern / ast_match | PCRE-artiger regulärer Ausdruck |
| `ast_match.kind` | eines von pattern / ast_match | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | für `method_call` | der Methodenname (z. B. `"unwrap"`); leer passt auf jede Methode |
| `ast_match.path` | für `call` | gepunkteter Zielpfad (z. B. `"core.unsafe.from_raw"`); leer passt auf jeden freien Aufruf |
| `ast_match.name` | für `attribute` | Attributname ohne `@` (z. B. `"deprecated"`) |
| `message` / `description` | ja | was angezeigt werden soll |
| `level` / `severity` | nein | `error \| warn \| info \| hint`; Standard `warn` |
| `paths` | nein | Glob-Einschlüsse |
| `exclude` | nein | Glob-Ausschlüsse |
| `suggestion` | nein | Ersetzungstext für `--fix` (nur Regex-Regeln) |

## Voreinstellungen {#presets}

Integrierte `extends`-Werte. Jede Voreinstellung füllt die
Schweregrad-Zuordnung aus der folgenden Tabelle; explizite
`[lint.severity]`-Einträge gewinnen immer gegenüber den Vorgaben der
Voreinstellung, sodass `extends = "strict"` mit
`severity.deprecated-syntax = "warn"` überall außer bei dieser einen
Regel streng bleibt.

| Voreinstellung | Verhalten |
|----------------|-----------|
| `minimal` | Nur Regeln auf `Error`-Stufe bleiben als Fehler erhalten; alles andere ist `Off`. Nützlich beim Portieren von Legacy-Code nach Verum ohne eine Flut von Warnungen. |
| `recommended` *(Standard)* | Jede Regel behält ihre integrierte Stufe. Standardverhalten, wenn keine Voreinstellung gesetzt ist. |
| `strict` | Jeder Fehler bleibt ein Fehler; **Sicherheits**- und **Verifikations**-Warnungen werden *zu Fehlern hochgestuft*; alles andere behält seine Stufe. CI-tauglich. |
| `relaxed` | Fehler bleiben Fehler; Warnungen → Info; Infos → Hinweis. Nützlich als reiner IDE-„Vorschlagsmodus“, ohne den Build zu brechen. |

Die Tabelle zeigt, wie sich die Voreinstellungen auf gängige Regeln
auswirken. Verwenden Sie `verum lint --list-rules` für den vollständigen
Katalog.

| Regel | Kategorie | Standard | minimal | recommended | strict | relaxed |
|-------|-----------|----------|---------|-------------|--------|---------|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

Implementierung: siehe `LintPreset.level_for` im Modul `lint`.

## Rangfolgestapel {#precedence-stack}

Wenn `verum lint` den effektiven Schweregrad für `(rule, file, item)`
auflöst, wendet es die Regeln in dieser Reihenfolge an — höchste Priorität
zuerst:

1. **Attribute im Quelltext** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` am Element oder an der umschließenden Datei (die kleinste
   passende Zeilenspanne gewinnt). `@allow` verwirft passende Diagnosen,
   bevor die Konfigurationsabfrage des Schweregrads läuft; `@deny` und
   `@warn` legen die Diagnosestufe des Elements fest, sofern sie nicht durch
   einen Datei- oder Regelkonfigurationseintrag überschrieben werden.
2. **Aktives Profil** — ausgewählt über `--profile <name>` oder
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), auf die
   Basiskonfiguration aufgesetzt.
3. **Überschreibung pro Datei** — `[lint.per_file_overrides]` (das längste
   passende Glob-Muster gewinnt).
4. **Schweregrad pro Regel** — `[lint.severity]`.
5. **Allow- / Deny- / Warn- / Disable-Listen** — Top-Level `[lint]`
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Extends-Voreinstellung oder -Gruppe** — `recommended` / `strict` /
   `minimal` / `relaxed` oder `verum::<group>`.
7. **Integrierter Standard** — die inhärente Stufe der Regel.

Leere oder nicht gesetzte Einträge fallen durch. Ein explizites `off` (oder
`allow` / `disable`) unterdrückt die Regel auf dieser Ebene. Nachdem der
Schweregrad pro Regel aufgelöst wurde, greifen die Laufzeitoptionen der CLI:
`--severity <level>` filtert die Ausgabe auf Diagnosen ab diesem
Schwellenwert, `--baseline` blendet erfasste Bestandsprobleme aus, und
`--deny-warnings` / `--max-warnings <N>` steuern den Exit-Code.

## CLI-Oberfläche {#cli-surface}

Über `--fix` und `--deny-warnings` hinaus:

```bash
verum lint --profile ci                  # aktives Profil
verum lint --explain unused-import       # Dokumentation + Beispiele für eine Regel
verum lint --list-rules                  # jede bekannte Regel + Kategorie
verum lint --list-groups                 # jede Lint-Gruppe + Mitgliedsregeln
verum lint --validate-config             # reine Konfigurationsvalidierung, Exit-Code 0/ungleich 0
verum lint --since origin/main           # nur gegenüber Ref geänderte Dateien
verum lint --new-only-since origin/main  # nur gegenüber Ref neu eingeführte Probleme
verum lint --severity error              # auf dieser Stufe oder höher melden
verum lint --format human                # menschenlesbare Ausgabe mit Span-Unterstreichung
verum lint --format sarif > x.sarif      # maschinenlesbar
verum lint --format github-actions       # ::warning file=…::msg-Annotationen
verum lint --max-warnings 50             # fehlschlagen, wenn Warnungen das Budget überschreiten
verum lint --no-cache                    # den Digest-Cache pro Datei umgehen
verum lint --clean-cache                 # target/lint-cache/ leeren und beenden
verum lint --watch                       # auf Änderungen warten, beim Speichern neu linten
verum lint --threads 4                   # Anzahl der Worker (0 = sequenziell)
```

`verum lint` akzeptiert **keine** `-D`-, `-W`-, `-A`- oder `-F`-Flags — diese
Flags gehören zu `verum build` für Compiler-Build-Lints (wie
`missing_intrinsic`, `missing_docs`, `missing_param_docs` und
`doc_integrity`). Um einzelne `verum lint`-Regeln anzupassen, verwenden Sie
`[lint.severity]`, `[lint.per_file_overrides]`, `[lint.profiles.*]` oder
Quelltext-Attribute wie `@allow` / `@deny` / `@warn`.

### `--max-warnings N`-Budget — `verum lint` {#--max-warnings-n-budget}

Lässt den Lauf fehlschlagen, wenn mehr als N Warnungen ausgegeben werden
(nach jedem Filter — `severity_map`, Überschreibungen pro Datei,
`--severity`, Baseline, `@allow`). Fehler schlagen unabhängig von N
immer fehl — das Budget gilt nur für die Kategorie der Warnungen.

| Aufruf | Wirkung |
|--------|---------|
| `--max-warnings 0` | Jede Warnung schlägt fehl. Entspricht `--deny-warnings`. |
| `--max-warnings 50` | Besteht bei ≤ 50 Warnungen, schlägt fehl bei > 50. |
| (weggelassen) | Keine Obergrenze. Bei gesetztem `--deny-warnings` gilt dessen Semantik. |

Ein typisches CI-Gate während einer schrittweisen Bereinigung:

```bash
verum lint --severity warn --max-warnings 50
```

Wenn das Team Warnungen behebt, wird das Budget gesenkt. Der Build
schlägt in dem Moment fehl, in dem jemand eine 51. Warnung hinzufügt,
sodass sich die Grenze niemals rückwärts bewegt.

## Validierung {#validation}

Konfigurationsfehler müssen hilfreich sein. Der Loader validiert in
dieser Reihenfolge:

1. **Schema** — jeder Schlüssel wird erkannt; unbekannte Schlüssel geben
   `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`
   aus.
2. **Regelname** — jede referenzierte Regel muss eine bekannte Regel
   sein. Tippfehler enthalten Vorschläge.
3. **Schwellenwertbereiche** — negative Werte oder Werte außerhalb des
   zulässigen Bereichs werden abgelehnt.
4. **Profilzyklen** — `extends`-Zyklen zwischen Profilen werden mit
   einer Zyklus-Spur abgefangen.
5. **Schichtverweise** — Verbote, die auf nicht deklarierte Schichten
   verweisen, erzeugen eine Warnung.

`verum lint --validate-config` führt nur den Validator aus. Der
Exit-Code ist 0 / ungleich 0 — verwendbar in Pre-Commit-Hooks und CI.

## Beispielkonfigurationen {#sample-configs}

### Eine kleine Bibliothek — minimaler Aufwand {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Eine Produktivanwendung — streng {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # heiße Pfade müssen stufenhochgestuft werden

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### Eine Forschungscodebasis — nur IDE-Vorschläge {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## Siehe auch {#see-also}

- **[Referenz → CLI-Befehle → verum lint](/de/docs/reference/cli-commands#verum-lint)** — jedes Flag.
- **[Referenz → verum.toml](/de/docs/reference/verum-toml)** — vollständiges Manifest-Schema.
- **[Referenz → Attribut-Registry](/de/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Werkzeuge → CLI](/de/docs/tooling/cli)** — die Kurzreferenz.
