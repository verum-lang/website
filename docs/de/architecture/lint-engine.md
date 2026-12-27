---
sidebar_position: 19
title: Lint-Engine
description: "Wie verum lint eine parsertolerante Text-Scan-Engine und eine AST-Pass-Engine auf Basis von verum_fast_parser mit deklarativen benutzerdefinierten Regeln und pro-Datei-Digest-Caching kombiniert."
locale: "de"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/de/docs/architecture/lint-engine"
---

# Architektur der Lint-Engine {#lint-engine-architecture}

`verum lint` liefert **zwei zusammenarbeitende Engines** im selben Binary aus,
die beide von `commands::lint::lint_file` aufgerufen werden:

1. **Text-Scan-Engine** — schnell, zeilenbasiert, kostengünstig. Erkennt die
   Klasse der „Rust-ismen“ (`Box::new`, `Vec`, `String`, …) sowie jede Regel,
   deren Evidenz eine Regex-Form ist. Inline implementiert im
   Modul `lint`.
2. **AST-Engine** — parst die Datei direkt in den Compiler-AST
   (`verum_ast::Module`) über `verum_lexer` + `verum_fast_parser`
   (`verum_fast_parser::VerumParser`) und durchläuft dann das resultierende
   `Module` mit dem produktiven `verum_ast::Visitor`-Trait. Wird von
   jeder Regel verwendet, die strukturelles Wissen benötigt: Verfeinerungsprädikate,
   Attributlisten, `using [...]`-Klauseln, Mount-Pfade und Typsignaturen.
   Implementiert im Modul `lint_engine`.

   Verlustfreie Red-Green-Syntaxbäume (`verum_parser` / `verum_syntax`)
   sind ausschließlich für IDE/LSP (`verum_lsp`) gedacht und werden weder von `verum lint` noch
   von der Compiler-Pipeline verwendet.

Die Engines sind orthogonal — Text-Scan-Regeln haben keinen AST, AST-Regeln
haben keine String-Ansicht. Jede läuft unabhängig pro Datei und führt
Diagnosen in einer einzigen Problemliste zusammen, die durch
`LintConfig::effective_level` gefiltert wird.

## Schnellstart {#quick-start}

Führen Sie eine kompakte verfeinerte Funktion aus, die sowohl den schnellen syntaktischen Lint-Durchlauf als auch den semantischen Verfeinerungs-/CBGR-Lint-Durchlauf besteht:

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## Warum zwei Engines {#why-two-engines}

Text-Scan eignet sich gut für:

- Musterabgleich gegen einen regulären Ausdruck (`\.unwrap\(\)`),
- Geschwindigkeit (kein Parsen — ein einziger Durchlauf, zeilenbasiert),
- Arbeiten auf Dateien, die noch nicht parsen (IDE-Zustand während der Bearbeitung).

Der AST eignet sich gut für:

- Attribut-Introspektion (ist `@verify` vorhanden? ist `@hot` vorhanden?),
- Typform-Inspektion (`TypeKind::Refined { predicate, .. }`),
- Kenntnis des *Bindungs-Scopes* eines Namens (verwendete vs. ungenutzte Importe,
  Shadowing-Erkennung, Auflösung von `it` in Verfeinerungsprädikaten),
- Immunität gegen Fehlalarme (ein `TODO` in einem String-Literal ist *kein*
  TODO-Kommentar im AST).

Eine vereinheitlichte Engine, die beides mit voller Leistungsfähigkeit abdeckt, müsste entweder einen
parsertoleranten Text-Scanner neu bauen (der Weg von Clippy — und Clippy lebt
in `rustc`) oder die Robustheit des Text-Scans aufgeben. Verums Aufteilung in zwei Engines
lässt beide ihre Stärken ausspielen.

## Die Lint-Pass-Schnittstelle {#the-lint-pass-interface}

Jede AST-Regel ist ein *Pass*. Ein Pass ist eine kleine Einheit, die
fünf Fakten über sich selbst sowie einen einzigen Einstiegspunkt zu ihrer Ausführung bereitstellt:

| Element         | Rolle |
|-----------------|-------|
| `name`          | Stabiler Bezeichner, der von der `[lint]`-Konfiguration referenziert wird. |
| `description`   | Einzeilige benutzerseitige Zusammenfassung, angezeigt durch `verum lint --explain`. |
| `default_level` | Der Schweregrad, den der Pass ausgibt, sofern nicht durch den Benutzer überschrieben. |
| `category`      | Kategorie für Presets (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Führt den Pass gegen einen dateibezogenen Kontext aus und gibt seine Rohbefunde zurück. |

Die Menge der Pässe ist eine **statische Registry**: Die Engine liefert
jeden verfügbaren Pass zur Kompilierzeit aus, und es gibt keinen Plugin-Loader.
Eine Regel hinzuzufügen bedeutet, einen Eintrag an die Registry
und einen Deskriptor an die Regeltabelle anzuhängen — ohne Build-Skript und ohne
Registrierungs-Makro.

Pässe sind typischerweise zustandslos — pro Aufruf benötigter Zustand lebt in einem
frischen Visitor, den der Pass innerhalb von `check` konstruiert. Der
Visitor ist der produktive AST-Visitor, der von `verum_ast` exportiert wird;
die Lint-Engine pflegt keinen parallelen Walker. Neue Pässe
überschreiben nur die für ihr Anliegen relevanten Visit-Methoden; jeder
andere Knoten wird standardmäßig weiter durchlaufen.

## Der Lint-Kontext {#the-lint-context}

Jeder Pass erhält einen dateibezogenen Kontext mit drei Feldern:

| Feld     | Rolle |
|----------|-------|
| `file`   | Der geprüfte Pfad, verwendet für die Diagnose-Position. |
| `source` | Der ursprüngliche Quelltext, verwendet von Pässen, die Byte-genaue Lookups benötigen. |
| `module` | Der bereits geparste AST. |

Pässe sehen immer das **bereits geparste** Modul — Datei-I/O und
Parsing finden einmal pro Datei statt, nicht einmal pro Pass. Das Hinzufügen neuer
Pässe ist im Wesentlichen kostenlos.

## Span → (Zeile, Spalte) {#span-line-column}

Verum-Spans sind Byte-Bereiche. Lint-Diagnosen benötigen `(Zeile,
Spalte)` für Editoren; daher liefert die Engine einen Helfer mit, der
den Quelltext einmal pro Aufruf durchläuft (linear zur Dateigröße). Bei typischer
Lint-Kardinalität — einige zehn Probleme pro Datei — sind diese Kosten
vernachlässigbar.

## Engine-Integration {#engine-integration}

`lint_file` führt die beiden Engines nacheinander aus:

1. **Einlesen** der Datei (einmalig).
2. **Text-Scan-Regeln** laufen auf dem Rohtext mithilfe eines leichtgewichtigen
   zeilenbasierten Deskriptors, der in einem einzigen Quelldurchlauf erzeugt wird. Diese
   Stufe ist parsertolerant und greift immer.
3. **AST-Pässe** laufen nur, wenn die Datei sauber parst. Das
   geparste Modul wird über den Lint-Kontext mit jedem Pass geteilt.
4. **Aggregieren** der resultierenden Problemliste und Rückgabe an den
   Aufrufer.

Schlägt das Parsing fehl, laufen die AST-Pässe schlicht nicht — Text-Scan-Befunde
werden dennoch gemeldet. Das verleiht dem Linter dieselbe
Robustheit, die eine IDE von einer halb getippten Datei erwartet.

## Auflösung des Schweregrads {#severity-resolution}

Beide Engines geben Probleme auf dem *Standard*-Level der jeweiligen Regel aus.
Die Filterung erfolgt **nach** der Sammlung: Für jedes Rohproblem wird das
effektive Level durch Ablaufen des Vorrangstapels berechnet und das
Problem entweder mit dem aufgelösten Level ausgegeben oder verworfen,
wenn die Regel deaktiviert ist.

Der Vorrangstapel ist unter
[Lint-Konfiguration → Vorrangstapel](/de/docs/reference/lint-configuration#precedence-stack) dokumentiert:
`severity_map` → Preset → disabled / denied / allowed /
warned → Standard.

## Übernommene Design-Lehren {#lessons-borrowed}

| Quelle | Was wir übernommen haben |
|--------|--------------------------|
| **rustc / clippy** (LateLintPass) | Das Idiom „Pass durchläuft AST“ und das Visitor-Default-Walks-Muster. Wir weichen ab, indem wir kein MIR-Äquivalent haben — jeder Pass ist ein einstufiger AST-Pass. |
| **scalafix** (Regel-Erkennung) | Statisches Registry-Modell statt Plugin-Loader. Eine Regel hinzufügen = an den Slice anhängen; kein Build-Skript, kein Registrierungs-Makro. |
| **biome / oxc** (JS/TS) | Ergebnisaggregation — Pässe geben Rohbefunde aus, die Engine filtert nachgelagert nach Schweregrad. Konsistent mit unserem `LintLevel::Off`-Kurzschluss. |
| **golangci-lint** | Das Konzept, *mehrere Linter mit gemeinsamem Dateizustand auszuführen*. Unsere Zwei-Engine-Aufteilung spiegelt dies wider; jeder Pass teilt sich das geparste `Module`, anstatt pro Regel neu zu parsen. |

## Eine neue Regel hinzufügen {#adding-a-new-rule}

1. Fügen Sie einen Struct mit einer `LintPass`-Implementierung im
   Modul `lint_engine` hinzu.
2. Fügen Sie einen `LintRule { name, level, description, category }`-Eintrag in
   der Konstanten `LINT_RULES` in `lint.rs` hinzu, sodass `--list-rules`,
   `--explain` und `--validate-config` ihn sehen.
3. Fügen Sie den Struct zum Slice `PASSES` in `lint_engine::passes()` hinzu.
4. Dokumentieren Sie die Regel unter [Lint-Regeln → Kategorie](/de/docs/reference/lint-rules).

Das ist alles — keine weiteren Dateien müssen angefasst werden. Die CLI, JSON-/GitHub-Actions-Formatierer
sowie die Anbindung an Severity-Map, Presets und `--validate-config`
funktionieren automatisch.

## Benutzerdefinierte AST-Regeln {#user-authored-ast-rules}

Eingebaute Pässe sind nicht die einzige Möglichkeit, strukturelle Lints hinzuzufügen —
`[[lint.custom]]` akzeptiert einen `[lint.custom.ast_match]`-Block, der
eine AST-Form deklarativ beschreibt. Der `CustomAstRulesPass` liest
jede Benutzerregel aus der geladenen `LintConfig` aus und führt pro Datei einen kleinen `Visitor`
über das geparste Modul aus.

Warum ein einziger Pass für *alle* benutzerdefinierten AST-Regeln statt eines Passes pro
Regel:

- Die Namen der Benutzerregeln leben in `LintConfig`, nicht in der statischen
  `PASSES`-Registry — sie werden zur Laufzeit entdeckt, nicht zur Kompilierzeit.
- Der Matcher jeder Benutzerregel ist eine von vier festen Formen — es gibt keine
  benutzerbereitgestellte Logik, nur Daten. Ein Pass + ein `match` auf
  `spec.kind` deckt also alle ab.
- Ein Visitor pro Datei, in dem alle Regeln zusammengefasst sind, sorgt dafür, dass der AST
  unabhängig von der Anzahl definierter Benutzerregeln genau einmal durchlaufen wird.

Benutzerdefinierte AST-Regeln unterstützen genau vier `kind`-Werte, die jeweils
auf eine wohldefinierte AST-Form passen:

| `kind`         | Passt auf |
|----------------|-----------|
| `method_call`  | Methodenaufruf-Ausdrücke (`receiver.name(args)`). |
| `call`         | Funktionsaufruf-Ausdrücke. |
| `attribute`    | Attribute an Elementen auf Modulebene. |
| `unsafe_block` | `unsafe { ... }`-Ausdrucksblöcke. |

Benutzerregeln sind Daten, kein Code: Der Matcher ist eine der vier
obigen Formen, und die Engine verzweigt ausschließlich anhand des Feldes
`kind`. Jede Diagnose einer Benutzerregel wird mit dem konfigurierten
`name` der Regel markiert und automatisch von jedem nachgelagerten
Formatierer übernommen.

Benutzerregeln nutzen kostenlos alle nachgelagerten Features mit:
`[lint.severity]`, pro-Datei-Überschreibungen, `@allow(...)`-Attribute,
`--severity`-Filterung, `--format sarif|tap|json|github-actions`.

## Pro-Datei-Digest-Cache {#per-file-digest-cache}

Da Lint-Diagnosen für ein gegebenes `(source, LintConfig, verum_cli version)` deterministisch sind,
persistiert der Linter dateibezogene Ergebnisse in
`target/lint-cache/<config-hash>/<source-hash>.json` zusammen mit einer übergeordneten
`index.json` (implementiert in `commands::lint_cache`). Jede Änderung an
`[lint]`-Einstellungen, Presets, benutzerdefinierten Regeln oder der `verum_cli`-Version
erzeugt ein frisches `<config-hash>`-Verzeichnis; pro-Datei-Schlüssel falten sowohl den
Dateipfad als auch die Quellbytes ein, sodass pfadabhängige Regeln exakt invalidiert werden.

Siehe **[inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation)**
für die getrennten Cache-Verzeichnisse von Kompilierung und Verifikation.

## Leistungsvereinbarung {#performance-contract}

Der Linter ist auf vorhersagbare Latenzbudgets sowohl für interaktive
Einzeldateiläufe als auch für parallele Repository-Scans ausgelegt:

| Szenario | Ziel | Kostenprofil |
|----------|------|--------------|
| Einzeldatei (~1.000 Zeilen, alle Regeln aktiviert) | `< 5 ms` | Einmaliges Einlesen der Quelle, ein Zeilendurchlauf und ein gemeinsamer AST-Walk über alle registrierten Pässe |
| 100-Dateien-Kaltscan eines Repositorys (8 Threads) | `< 500 ms` | Dateibezogene Arbeit über Worker-Threads verteilt, ohne gemeinsamen veränderlichen AST-Zustand |
| 100-Dateien-Warm-Cache-Scan eines Repositorys (8 Threads) | `< 50 ms` | Aus `target/lint-cache/` nach Konfigurations- und Quell-Digest-Prüfungen bedient |
| Parallele Skalierung über mehrere Dateien (200 Dateien) | `>= 1,5x` Beschleunigung gegenüber sequenziell | Lineare Skalierung mit der Dateianzahl zum Schutz vor versehentlichen quadratischen Scans |

Die CI prüft diese Budgets kontinuierlich mit Regressionstests über
Einzel- und Mehrdatei-Workloads hinweg, sodass versehentliche
$O(n^2)$-Regressionen vor einer Veröffentlichung fehlschlagen.

## Siehe auch {#see-also}

- **[Referenz → Lint-Regeln](/de/docs/reference/lint-rules)** — jede Regel, die der Linter derzeit prüft.
- **[Referenz → Lint-Konfiguration](/de/docs/reference/lint-configuration)** — das `[lint]`-Schema.
- Modul `lint_engine` — der Quelltext der AST-Engine.
- Modul `lint` — Text-Scan-Engine + `LintConfig` + Presets.
