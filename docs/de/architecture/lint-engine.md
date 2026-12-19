---
sidebar_position: 14
title: Lint-Engine
description: "Verum-Dokumentation: Lint-Engine."
locale: "de"
canonicalId: "architecture/lint-engine"
canonicalSha256: "a802c703a0a19b4f"
slug: "/de/docs/architecture/lint-engine"
---

# Architektur der Lint-Engine {#lint-engine-architecture}

`verum lint` liefert **zwei zusammenarbeitende Engines** in derselben
Binärdatei, die beide über `commands::lint::lint_file` aufgerufen werden:

1. **Text-Scan-Engine** – schnell, zeilenbasiert, günstig. Erfasst die Klasse
   der „Rust-Ismen“ (`Box::new`, `Vec`, `String`, …) sowie jede Regel, deren
   Nachweis eine Regex-Form ist. Inline im Modul `lint` implementiert.
2. **AST-Engine** – parst die Datei über `verum_lexer` + `verum_parser` und
   durchläuft das resultierende `Module` mit dem produktiven Trait
   `verum_ast::Visitor`. Wird von jeder Regel verwendet, die strukturelles
   Wissen benötigt: Verfeinerungsprädikate, Attributlisten,
   `using [...]`-Klauseln, Mount-Pfade, Typsignaturen. Im Modul `lint_engine`
   implementiert.

Die Engines sind orthogonal – Text-Scan-Regeln haben keinen AST, AST-Regeln
haben keine String-Ansicht. Jede läuft unabhängig pro Datei und führt Diagnosen
zu einem einzigen `Vec<LintIssue>` zusammen, gefiltert durch
`LintConfig::effective_level`.

## Warum zwei Engines {#why-two-engines}

Text-Scan eignet sich gut für:

- Musterabgleich gegen einen regulären Ausdruck (`\.unwrap\(\)`),
- Geschwindigkeit (kein Parsing – ein Durchlauf, zeilenbasiert),
- Arbeiten auf Dateien, die noch nicht parsen (IDE-Zustand mitten in der
  Bearbeitung).

AST eignet sich gut für:

- Attribut-Introspektion (ist `@verify` vorhanden? ist `@hot` vorhanden?),
- Typform-Inspektion (`TypeKind::Refined { predicate, .. }`),
- Kenntnis des *Bindungs-Scopes* eines Namens (verwendete vs. ungenutzte
  Importe, Erkennung von Verschattungen, Auflösung von `it` in
  Verfeinerungsprädikaten),
- Immunität gegen Fehlalarme (ein `TODO` in einem String-Literal ist *kein*
  TODO-Kommentar im AST).

Eine einheitliche Engine, die beides mit voller Leistungsfähigkeit erledigt,
müsste entweder einen parser-toleranten Textscanner neu bauen (Clippys Wahl –
und Clippy lebt in rustc) oder auf die Resilienz des Text-Scans verzichten.
Verums Aufteilung in zwei Engines holt aus beiden das Beste heraus.

## Die Lint-Pass-Schnittstelle {#the-lint-pass-interface}

Jede AST-Regel ist ein *Pass*. Ein Pass ist eine kleine Einheit, die fünf
Fakten über sich selbst sowie einen einzigen Einstiegspunkt zu ihrer Ausführung
bereitstellt:

| Element         | Rolle |
|-----------------|-------|
| `name`          | Stabiler Bezeichner, der in der `[lint]`-Konfiguration referenziert wird. |
| `description`   | Einzeilige benutzerseitige Zusammenfassung, angezeigt durch `verum lint --explain`. |
| `default_level` | Der Schweregrad, den der Pass ausgibt, wenn der Benutzer ihn nicht überschrieben hat. |
| `category`      | Kategorie, die von Presets verwendet wird (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Führt den Pass gegen einen dateibezogenen Kontext aus und gibt seine Rohbefunde zurück. |

Die Menge der Passes ist ein **statisches Verzeichnis**: Die Engine liefert zur
Kompilierzeit jeden verfügbaren Pass mit, und es gibt keinen Plugin-Loader. Das
Hinzufügen einer Regel bedeutet, einen Eintrag an das Verzeichnis und einen
Deskriptor an die Regeltabelle anzuhängen – ohne Build-Skript und ohne
Registrierungsmakro.

Passes sind typischerweise zustandslos – pro Aufruf lebt der Zustand in einem
frischen Visitor, den der Pass innerhalb von `check` konstruiert. Der Visitor ist
der produktive AST-Visitor, den `verum_ast` exportiert; die Lint-Engine pflegt
keinen parallelen Walker. Neue Passes überschreiben nur die für ihr Anliegen
relevanten Visit-Methoden; jeder andere Knoten durchläuft sich standardmäßig
selbst.

## Der Lint-Kontext {#the-lint-context}

Jeder Pass erhält einen dateibezogenen Kontext mit drei Feldern:

| Feld     | Rolle |
|----------|-------|
| `file`   | Der geprüfte Pfad, verwendet für die Diagnoseposition. |
| `source` | Der ursprüngliche Quelltext, verwendet von Passes, die Byte-genaue Nachschlagevorgänge benötigen. |
| `module` | Der bereits geparste AST. |

Passes sehen immer das **bereits geparste** Modul – Datei-I/O und Parsing
finden einmal pro Datei statt, nicht einmal pro Pass. Das Hinzufügen neuer
Passes ist im Wesentlichen kostenlos.

## Span → (Zeile, Spalte) {#span-line-column}

Verum-Spans sind Byte-Bereiche. Lint-Diagnosen benötigen `(line, column)` für
Editoren, daher liefert die Engine einen Helfer mit, der den Quelltext einmal
pro Aufruf durchläuft (linear zur Dateigröße). Bei typischer Lint-Kardinalität –
Dutzende Befunde pro Datei – sind diese Kosten vernachlässigbar.

## Engine-Integration {#engine-integration}

`lint_file` führt die beiden Engines nacheinander aus:

1. Die Datei einmal **einlesen**.
2. **Text-Scan-Regeln** laufen auf dem Rohtext unter Verwendung eines
   leichtgewichtigen zeilenbasierten Deskriptors, der in einem einzigen
   Quelltextdurchlauf erzeugt wird. Diese Phase ist parse-tolerant und feuert
   immer.
3. **AST-Passes** laufen nur, wenn die Datei sauber parst. Das geparste Modul
   wird über den Lint-Kontext mit jedem Pass geteilt.
4. Die resultierende Befundliste **aggregieren** und an den Aufrufer
   zurückgeben.

Schlägt das Parsing fehl, feuern die AST-Passes schlicht nicht –
Text-Scan-Befunde werden weiterhin gemeldet. Das verleiht dem Linter dieselbe
Robustheit, die eine IDE von einer halb eingetippten Datei erwartet.

## Auflösung des Schweregrads {#severity-resolution}

Beide Engines geben Befunde auf dem *Standardniveau* der jeweiligen Regel aus.
Die Filterung erfolgt **nach** dem Einsammeln: Für jeden Rohbefund wird das
effektive Niveau ermittelt, indem die Präzedenzkette durchlaufen wird, und der
Befund wird entweder auf dem aufgelösten Niveau ausgegeben oder verworfen, wenn
die Regel deaktiviert ist.

Die Präzedenzkette ist unter
[Lint-Konfiguration → Präzedenzkette](/de/docs/reference/lint-configuration#precedence-stack)
dokumentiert:
`severity_map` → Preset → disabled / denied / allowed / warned → Standard.

## Übernommene Konzepte {#lessons-borrowed}

| Quelle | Was wir übernommen haben |
|--------|--------------------------|
| **rustc / clippy** (LateLintPass) | Das Idiom „Pass durchläuft AST“ und das Visitor-Default-Walks-Muster. Wir weichen ab, indem wir kein MIR-Äquivalent haben – jeder Pass ist einstufig auf dem AST. |
| **scalafix** (Regelermittlung) | Modell eines statischen Verzeichnisses statt eines Plugin-Loaders. Regel hinzufügen = an das Slice anhängen; kein Build-Skript, kein Registrierungsmakro. |
| **biome / oxc** (JS/TS) | Ergebnisaggregation – Passes geben Rohbefunde aus, die Engine filtert nachgelagert nach Schweregrad. Konsistent mit unserem `LintLevel::Off`-Kurzschluss. |
| **golangci-lint** | Die Idee, *mehrere Linter mit gemeinsamem Dateizustand auszuführen*. Unsere Aufteilung in zwei Engines spiegelt dies wider; jeder Pass teilt sich das geparste `Module`, statt pro Regel neu zu parsen. |

## Hinzufügen einer neuen Regel {#adding-a-new-rule}

1. Fügen Sie im Modul `lint_engine` ein Struct mit einer `LintPass`-Impl hinzu.
2. Fügen Sie einen `LintRule { name, level, description, category }`-Eintrag in
   die Konstante `LINT_RULES` in `lint.rs` ein, damit `--list-rules`, `--explain`
   und `--validate-config` ihn sehen.
3. Fügen Sie das Struct zum Slice `PASSES` in `lint_engine::passes()` hinzu.
4. Dokumentieren Sie es unter [Lint-Regeln → Kategorie](/de/docs/reference/lint-rules).

Das ist alles – keine weiteren Dateien werden angefasst. Die CLI, die
JSON-/GitHub-Actions-Formatierer sowie die `severity-map`-/Preset-/`--validate-config`-Anbindung
funktionieren alle automatisch.

## Benutzerdefinierte AST-Regeln {#user-authored-ast-rules}

Eingebaute Passes sind nicht der einzige Weg, strukturelle Lints hinzuzufügen –
`[[lint.custom]]` akzeptiert einen `[lint.custom.ast_match]`-Block, der eine
AST-Form deklarativ beschreibt. Der `CustomAstRulesPass` liest jede
Benutzerregel aus der geladenen `LintConfig` und führt pro Datei einen winzigen
`Visitor` gegen das geparste Modul aus.

Warum ein einziger Pass für *alle* benutzerdefinierten AST-Regeln statt eines
Passes pro Regel:

- Die Namen der Benutzerregeln leben in `LintConfig`, nicht im statischen
  `PASSES`-Verzeichnis – sie werden zur Laufzeit entdeckt, nicht zur
  Kompilierzeit.
- Der Matcher jeder Benutzerregel entspricht einer von vier festen Formen – es
  gibt keine benutzerbereitgestellte Logik, sondern nur Daten. Daher decken ein
  Pass + ein `match` auf `spec.kind` alle Regeln ab.
- Ein Visitor pro Datei, in dem alle Regeln zusammengefasst sind, sorgt dafür,
  dass der AST unabhängig von der Anzahl definierter Benutzerregeln genau
  einmal durchlaufen wird.

Benutzerdefinierte AST-Regeln unterstützen genau vier `kind`-Werte, die jeweils
auf eine wohldefinierte AST-Form passen:

| `kind`         | Passt auf |
|----------------|-----------|
| `method_call`  | Methodenaufruf-Ausdrücke (`receiver.name(args)`). |
| `call`         | Funktionsaufruf-Ausdrücke. |
| `attribute`    | Attribute, die an Elementen auf Modulebene hängen. |
| `unsafe_block` | `unsafe { ... }`-Ausdrucksblöcke. |

Benutzerregeln sind Daten, kein Code: Der Matcher ist eine der vier obigen
Formen, und die Engine verzweigt rein über das Feld `kind`. Die Diagnose jeder
Benutzerregel wird mit dem konfigurierten `name` der Regel markiert und
automatisch von jedem nachgelagerten Formatierer übernommen.

Benutzerregeln nehmen kostenlos an jeder nachgelagerten Funktion teil:
`[lint.severity]`, dateibezogene Überschreibungen, `@allow(...)`-Attribute,
`--severity`-Filterung, `--format sarif|tap|json|github-actions`.

## Leistungsvertrag {#performance-contract}

Der Linter besitzt drei unterschiedliche Kostenmodelle, die jeweils durch Tests
festgepinnt sind, sodass eine zukünftige Regression die CI bricht, statt durch
das Review zu schlüpfen:

| Szenario | Ziel | Wo es verifiziert wird |
|----------|------|------------------------|
| Eine ~1-KLOC-Datei, alle Regeln aktiv | < 5 ms | Criterion-Benchmark `lint_single_file` |
| 100-Dateien-Kaltscan, 8 Threads | < 500 ms | Criterion-Benchmark `lint_repo_parallel` + Integrationstest begrenzt Laufzeit auf 2 s |
| 100-Dateien-Warm-Cache-Scan, 8 Threads | < 50 ms | Criterion-Benchmark `lint_cache_hit` + Integrationstest begrenzt Laufzeit auf 1 s |
| Paralleler Runner vs. sequenziell bei 200 Dateien | innerhalb von ±50 % | `lint_perf_contract::parallel_speedup_is_at_least_1_5x` (Untergrenze gegen katastrophale Regression) |

Führen Sie die Benchmarks aus mit:

```bash
cargo bench -p verum_cli --bench lint_throughput
cargo bench -p verum_cli --bench lint_throughput -- --save-baseline main
cargo bench -p verum_cli --bench lint_throughput -- --baseline main
```

Die Integrationstests laufen als Teil von `cargo test -p verum_cli` und haben
bewusst Laufzeitobergrenzen beim ~3-Fachen der Criterion-Ziele, damit sie auf
langsamen Runnern nicht sporadisch fehlschlagen und dennoch den Fall abfangen,
dass jemand O(n²)-Verhalten wieder einführt.

## Siehe auch {#see-also}

- **[Referenz → Lint-Regeln](/de/docs/reference/lint-rules)** – jede Regel, die der Linter aktuell prüft.
- **[Referenz → Lint-Konfiguration](/de/docs/reference/lint-configuration)** – das `[lint]`-Schema.
- Modul `lint_engine` – der Quelltext der AST-Engine.
- Modul `lint` – Text-Scan-Engine + `LintConfig` + Presets.
