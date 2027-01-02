---
sidebar_position: 5
title: CLI-Befehle
description: "Verum-Dokumentation: CLI-Befehle."
locale: "de"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/de/docs/reference/cli-commands"
---

# CLI-Befehle {#cli-commands}

Vollständige Befehlsreferenz für `verum`. Eine anwendungsorientierte Übersicht finden Sie unter
**[Tooling → CLI](/de/docs/tooling/cli)**.

## Projekt {#project}

### `verum new <name>` {#verum-new}

Erstellt ein neues Verum-Projekt.

Flags:
- `-p, --profile <application|systems|research>` — Sprachprofil, das verfügbare Features steuert.
- `-t, --template <binary|library|web-api|cli-app>` — Projektvorlage für das Scaffolding (Standard `binary`).
- `--lib` — erstellt ein Bibliotheksprojekt (Kurzform für `--template library`).
- `--vcs <git|none>` — zu initialisierendes Versionskontrollsystem (Standard `git`).
- `--path <DIR>` — erstellt das Projekt in einem benutzerdefinierten Verzeichnis statt `./<name>`.

### `verum init --profile <PROFILE>` {#verum-init-profile}

Initialisiert ein Verum-Projekt im aktuellen Verzeichnis.

Flags:
- `-p, --profile <application|systems|research>` (erforderlich) — Sprachprofil, das verfügbare Features steuert.
- `-t, --template <binary|library|web-api|cli-app>` — Projektvorlage für das Scaffolding (Standard `binary`).
- `--lib` — erstellt ein Bibliotheksprojekt (Kurzform für `--template library`).
- `--force` — überschreibt eine vorhandene `verum.toml`.
- `--name <NAME>` — überschreibt den Projektnamen (Standard: Name des aktuellen Verzeichnisses).

### `verum deps add <name>` {#verum-deps-add}

Fügt eine Abhängigkeit hinzu. Flags:
- `--version <version>` — fixiert die Version.
- `--dev` — reine Entwicklungsabhängigkeit.
- `--build` — reine Build-Abhängigkeit.

### `verum deps remove <name>` {#verum-deps-remove}

Entfernt eine Abhängigkeit.

Flags: `--dev`, `--build` — entfernt die Abhängigkeit aus dem `dev`- bzw. `build`-Abschnitt.

### `verum deps update [<package>]` {#verum-deps-update}

Aktualisiert Abhängigkeiten (alle oder eine bestimmte).

### `verum deps list` {#verum-deps-list}

Flags:
- `--tree` — stellt die Abhängigkeiten als Baum dar.

## Kompilieren & Ausführen {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` kompiliert ein Projekt oder eine einzelne `.vr`-Datei. Ohne `PATH` wird das aktuelle Projekt gebaut.

Flags:
- `--profile <NAME>` — Build-Profilname.
- `--refs <managed|checked|mixed>` — Referenzsicherheitsmodus (`managed`, `checked` oder `mixed`).
- `--release` — wählt dasselbe Profil wie `--profile release`. Das Standardprofil für Projekte ist `dev`.
- `--target <triple>` — Cross-Kompilierung.
- `--target-cpu <CPU>` — Prozessormodell für das Ziel wählen. Wählen Sie bei einem AVR-Board den zum Mikrocontroller passenden Prozessortyp, etwa `atmega328p`.
- `--target-features <FEATURES>` — Merkmale mit `+` oder `-` ein- oder ausschalten und durch Kommas ohne Leerzeichen trennen. Bei führendem Minus `=` verwenden. Die beiden Optionen überschreiben `[llvm].target_cpu` und `[llvm].target_features` unabhängig voneinander.
- `--features <list>` — aktiviert Features.
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — parallele Jobs.
- `--timings` — Zeitbericht pro Compiler-Phase.
- `--verify <strategy>` — überschreibt die Verifikationsstrategie
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — gibt Verifikations-Routing-Telemetrie nach der Kompilierung aus.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — Eine verschiebbare Objektdatei (`.o`) ohne Linken erzeugen. Unvereinbar mit `--emit-asm`, `--emit-llvm`, `--emit-bc` und `--emit-vbc`.
- `--emit-asm` — Assemblercode (`.s`) für das gewählte Ziel ohne Linken ausgeben.
- `-o <FILE>` / `--output <FILE>` — Die Ausgabedatei festlegen, nur mit `--emit-obj` oder `--emit-asm`. Der Pfad muss vom Eingabepfad abweichen. Relative Pfade beziehen sich auf das Aufrufverzeichnis.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — Windows-PE-Subsystem (Standard `console` oder `gui`; auf Nicht-Windows-Zielen ignoriert).
- `--keep-temps` — behält Zwischenartefakte bei.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

Mit diesen Optionen prüft der Compiler vor der Codegenerierung, ob die öffentliche API eines Projekts oder einer einzelnen `.vr`-Datei dokumentiert und die Dokumentation konsistent ist.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| Code | Regel | Standard | Abhilfe |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | Über der öffentlichen Deklaration eine Beschreibung mit `///` einfügen. |
| `DOC002` | `doc_integrity` | `-W` | Ein Link wie `[Type](#Type)` muss auf genau eine sichtbare Deklaration im selben Modul verweisen. |
| `DOC003` | `doc_integrity` | `-W` | Nach `@param` den deklarierten Parameternamen und in derselben Zeile eine Beschreibung angeben. Für jeden Parameter nur einen Eintrag verwenden. |
| `DOC004` | `missing_param_docs` | `-A` | Für jeden benannten Parameter `@param value Beschreibung` ergänzen und den Namen aus der Signatur übernehmen. |
| `DOC005` | `doc_integrity` | `-W` | Die Syntax im Codeblock `verum,check` korrigieren. Gewöhnliche `verum`-Beispiele überspringt der Parser. |
| `DOC006` | `doc_integrity` | `-W` | Jeder öffentlichen Deklaration einen eindeutigen Anker in der Dokumentation zuweisen. |

`-A` deaktiviert die Regel, `-W` erzeugt eine Warnung und `-D` oder `-F` brechen den Build bei einem Verstoß ab. Die strengste Einstellung gilt. `-D warnings` macht Warnungen zu Fehlern und lässt mit `-A` deaktivierte Regeln ausgeschaltet.

### `verum run [FILE]` {#verum-run-file}

Führt eine einzelne `.vr`-Datei (standardmäßig im Interpreter), ein
Projektverzeichnis (konfiguriertes `[codegen].tier`, Standard `aot`) oder `-`
zum Ausführen eines Skripts aus der Standardeingabe aus.

Flags:
- `-e, --eval <EXPR>` — wertet Inline-Verum-Code oder einen Ausdruck direkt im
  Speicher aus (reine Ausdrücke werden automatisch ausgegeben; mehrteilige
  Skripte laufen unverändert).
- `--interp` — Ausführung über den Tier-0-VBC-Interpreter (überschreibt die Projektstufe).
- `--aot` — nativ per LLVM-AOT kompilieren und ausführen; schließt sich gegenseitig mit `--interp` aus.
- `--tier <interpret|aot>` — expliziter Ausführungsstufen-Selektor, überschreibt `[codegen].tier`.
- `-r, --release` — wendet die Einstellungen von `release` an und behält die gewählte Ausführungsstufe bei. Ein ausdrücklich gesetzter Wert für `[profile].opt-level` im Skript hat Vorrang.
- `--timings` — gibt den tatsächlichen Ausführungsweg und die Dauer auf `stderr` aus, auch bei einem Cache-Treffer. Bei AOT endet die Messung vor dem Start des nativen Programms.
  Führen Sie `verum run --interp --timings .` im Stammverzeichnis des Projekts erneut aus. Bei
  `ProjectCachedVbc` hat der Interpreter Bytecode aus dem Cache verwendet. Bei `ProjectInterpreter`
  hat Verum das Projekt neu kompiliert.
  Bei VM-Läufen erscheint auch bei Bytecode-Cachetreffern `Baseline JIT` mit anschließendem JSON auf `stderr`. `policy` zeigt die Berechtigung, `code_bytes` die erzeugten Bytes und `returned` zählt die logischen Rückgaben an die VM einschließlich regulärer Schleifenausstiege.
- `--allow <SCOPE>` (wiederholbar) — gewährt eine Skriptberechtigung (`<kind>[=<targets>]`,
  z. B. `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — gewährt alle Skriptberechtigungsarten bedingungslos; schließt sich mit `--deny-all` aus.
- `--deny-all` — entzieht alle Skriptberechtigungen einschließlich Frontmatter-Freigaben; schließt sich mit `--allow-all` aus.
- `--stdin-filepath PATH` — löst interpretiertes `stdin` (`-`) als diese Projektdatei auf,
  ohne sie zu schreiben, einschließlich ihrer Projektimporte.
- `--stdin-mode source|script` — Parsing-Richtlinie für diesen `stdin`-Einstieg. `source`
  behält Moduldeklarationen und Skript-Header bei; `script` erlaubt zusätzlich freie
  Anweisungen auf oberster Ebene. Erfordert `--stdin-filepath`; ohne Angabe bleibt der
  CLI-Standard für `stdin`-Skripting erhalten. Importierte Dateien behalten ihren im Quelltext deklarierten Modus.
- Argumente nach `--` werden an das Programm weitergereicht.
- `--runtime-report FILE` — schreibt begrenzte CBGR-Fehler, VBC-Methoden-Dispatch-Messungen
  und Ergebnisse asynchroner Tasks; erfordert `--interp` und eine Quelldatei, `stdin` (`-`)
  oder einen Ausdruck (`-e`), keinen Projektlauf. Die Ausgabe muss eine neue Datei sein;
  bestehende Dateien und Symlinks werden abgelehnt.
- `--runtime-run-id ID` — optionale Aufrufidentität für `--runtime-report`;
  andernfalls wird eine UUID generiert. Akzeptiert 1–128 ASCII-Buchstaben, Ziffern, `-`, `_` oder `.`.

Der Laufzeitbericht identifiziert den übermittelten Quelltext in Bytes und den von der CLI aufbereiteten
Quelltext getrennt. Bei `-e` ist der übermittelte Quelltext die generierte `print`-Anweisung.
Bei einer Ablehnung durch den Compiler stehen keine Beobachtungen zur Verfügung; das Beenden des Prozesses kann
einen unvollständigen Bericht hinterlassen. Konsumenten müssen vor der Verwendung Schema, Laufidentität und
Quelltext-Hash prüfen. Siehe [Studio-Laufzeitbeobachtungen](../tooling/studio.md#inspect-runtime-diagnostics)
für Erfassungsgrenzen und Quelltextnavigation. Laufzeitbeobachtungen belegen keine
Speichersicherheit für nicht ausgeführte Pfade.

### `verum check [PATH]` {#verum-check-path}

Führt nur die Typprüfung durch.

Flags:
- `--workspace` — prüft jedes Workspace-Mitglied.
- `--parse-only` — beendet explizit nach der Syntaxprüfung.
- `--script` — erlaubt Anweisungen auf oberster Ebene in der ausgewählten Einstiegsdatei; kann nicht
  für ein Projekt oder zusammen mit `--workspace` verwendet werden.

Die reguläre Prüfung führt eine Typanalyse durch. Test-Runner-Kommentare wie `@skip`,
`@test: parser` oder `@expect` verändern die Compiler-Prüfung nicht.

Fehlerfreie Projektprüfungen (`0` Fehler) werden auf der Festplatte in
`target/.verum-check-cache/v1.bin` (`CheckCache`) zwischengespeichert,
geschlüsselt über einen BLAKE3-Projekt-Fingerabdruck, der die Identität der
Compiler-Binärdatei, die aufgelöste Stdlib-Identität samt Überschreibungen,
Target-/cfg-/Verifikations-/Sprachoptionen, Manifest-Bytes sowie jeden
sortierten Eintrag `(module_path, physical_path, content_blake3)` über alle
Projekt- und lokalen Pfadabhängigkeits-Cogs umfasst. Fehlgeschlagene Läufe
werden niemals gecacht; fehlerfreie Läufe mit Warnungen geben bei warmen
Cache-Treffern die exakt serialisierten Diagnosen wieder aus. Setzen Sie
`VERUM_NO_CHECK_CACHE=1`, um den Cache zu umgehen.

### `verum test` {#verum-test}

Findet `@test`-, `@property`- und `@test_case`-Funktionen in `tests/` und `core-tests/`
und führt sie direkt gegen das im Binary eingebettete vorkompilierte
Standardbibliotheksarchiv (`runtime.vbca` und `runtime.core_metadata`) aus, ohne
ein angrenzendes `core/`-Quellverzeichnis zu benötigen. Die Ausführungsebene wird über `--interp` / `--aot` gesteuert (Standard:
AOT; Eigenschaftstests laufen unabhängig davon immer über den Interpreter
— siehe **[Tooling → Property-Testing](/de/docs/tooling/property-testing)**).

Nur bei einem Paket namens `core` in einem Verzeichnis `core/` mit der Datei `mod.vr` wird auch `../core-tests/` durchsucht.

Filterung:
- `--filter <STR>` — Teilstring-Abgleich auf dem Testnamen.
- `--exact` — erfordert exakte Übereinstimmung statt Teilstring.
- `--skip <PATTERN>` — schließt Tests aus, deren Name `PATTERN` enthält; wiederholbar.
- `--include-ignored` — führt alle Tests aus, einschließlich der mit `@ignore` markierten.
- `--ignored` — führt NUR die mit `@ignore` markierten Tests aus.
- `--list` — gibt gefundene Tests aus und beendet ohne Ausführung.

Ausführungsstufe:
- `--interp` — Stufe-0-Interpreter. Bei mehreren ausgewählten Testdateien startet Verum üblicherweise einen eigenen Prozess pro Datei.
- `--aot` — natives Stufe-1-Binary pro Test (Standard).
- `--tier interpret|aot` — dasselbe in Langform.

Laufzeit:
- `--release`.
- `--nocapture` — unterdrückt `stdout`/`stderr` nicht.
- `--test-threads <N>` — Läufe mit demselben Zustandsverzeichnis teilen sich zwei Plätze für `--interp` und `--aot`. Mit `--test-threads 1` läuft eine Testsuite seriell.
- `--coverage` — aktiviert funktionsbezogene Eintrittszähler-Instrumentierung auf AOT-Test-Binaries (ohne externen Profilexport).

Ausgabe:
- `--format pretty|terse|json|junit|tap|sarif` (Standard `pretty`).
  `json` ist NDJSON (ein Ereignis pro Test plus eine Zusammenfassung). `junit`, `tap`
  und `sarif` unterdrücken die Präambel und geben ein einzelnes parsbares
  Dokument für die CI-Integration aus.

### `verum bench` {#verum-bench}

Findet `@bench`-Funktionen und misst die Laufzeit pro Funktion mittels
zeitbudgetgesteuerter Stichprobenentnahme (Criterion-Konvention).

Filterung:
- `--filter <STR>`.

Ausführungsstufe:
- `--interp` / `--aot` / `--tier interpret|aot` — Standard ist AOT.
  Der Interpreter läuft In-Process (kein `fn main()` erforderlich); AOT synthetisiert
  ein Treiber-Binary pro `@bench`-Funktion.

Stichprobenentnahme:
- `--warm-up-time <SECS>` (Standard `3.0`).
- `--measurement-time <SECS>` (Standard `5.0`).
- `--min-samples <N>` (Standard `10`).
- `--max-samples <N>` (Standard `100`).
- `--sample-size <N>` — feste Iterationszahl (überschreibt das Zeitbudget).

Ausgabe:
- `--format table|json|csv|markdown` (Standard `table`).
  Berichtete Statistiken: Median, Mittelwert, Standardabweichung, MAD, Bootstrap-95-%-KI,
  Anzahl der Ausreißer nach Tukey 1,5×IQR.

Baselines:
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — vergleicht den aktuellen Lauf mit der gespeicherten Baseline.
- `--noise-threshold <PCT>` (Standard `2.0`) — Prozentsatz, unterhalb dessen
  eine Regression als Rauschen eingestuft wird.

### `verum fmt` {#verum-fmt}

Flags:
- `--check` — Fehler, wenn unformatiert (CI-Modus).
- `--stdin` — liest Quelltext von der Standardeingabe und gibt die formatierte Ausgabe auf stdout aus.
- `--stdin-filename <PATH>` — Dateiname für Diagnosen beim Lesen von `--stdin`.
- `--threads <N>` — Anzahl der Worker-Threads für die Formatierung mehrerer Dateien.
- `--on-parse-error <MODE>` — Verhalten, wenn eine Datei nicht geparst werden kann (`fallback`, `skip` oder `error`; Standard `fallback`).
- `--verbose`.

### `verum lint` {#verum-lint}

Verums statische Analyse-Suite. Konfigurierbar über den `[lint]`-Block
in `verum.toml`; siehe **[Referenz → Lint-Konfiguration](/de/docs/reference/lint-configuration)**
für das vollständige Schema (Schweregrad pro Regel, Profile, dateispezifische Überschreibungen,
Architekturschichtung, Namenskonventionen sowie verumspezifische Richtlinienblöcke für Verfeinerung /
Capability / Kontext / CBGR-Stufe / Verifikation).

Flags (erweitern die bestehenden `--fix` / `--deny-warnings`):

- `--fix` — wendet automatische Korrekturen an, sofern verfügbar.
- `--deny-warnings` — jede Warnung wird zu einem Fehler (CI-Gate).
- `--profile <NAME>` — wendet `[lint.profiles.<NAME>]` an. Auch über die Umgebungsvariable
  `VERUM_LINT_PROFILE` wählbar.
- `--explain <RULE>` — gibt Dokumentation der Regel, Beispiele für
  Verstöße und die empfohlene Korrektur aus.
- `--open` — öffnet die Online-Dokumentationsseite der Regel im Systembrowser
  (erfordert `--explain <RULE>`).
- `--inspect` — inspiziert gespeicherte Workspace-Quellen und gibt einen
  revisionsgebundenen JSON-Bericht mit geprüften Bearbeitungen aus (schließt
  sich gegenseitig mit Standard-Lint-Flags aus).
- `--list-rules` — jede bekannte Regel samt Kategorie und
  Standard-Schweregrad.
- `--validate-config` — führt nur den Validator des Config-Loaders aus;
  Exit-Code 0 / ungleich 0. Für Pre-Commit-Hooks geeignet.
- `--since <GIT_REF>` — lintet nur Dateien, die seit der Referenz geändert wurden
  (`HEAD~1`, `origin/main`, `abc123`, …).
- `--severity <LEVEL>` — meldet ab diesem Schweregrad oder höher
  (`error | warn | info | hint`).
- `--format <FMT>` — `pretty` (Standard) | `human` | `json` | `sarif` |
  `github-actions` (`gha`) | `tap`.
- `--watch` — führt Linting bei Dateiänderungen erneut aus. Der initiale Scan läuft, danach
  entprellt der Watcher Dateisystem-Ereignisse (300 ms) und startet die
  Pipeline neu. Banner-Zeilen (`Watching for changes`, `change detected`)
  gehen nach `stderr`.
- `--watch-clear` — wie `--watch`, leert jedoch vor jedem erneuten Lauf den Bildschirm
  (ANSI `2J` + Cursor auf Home).
- `--threads <N>` — Anzahl der Rayon-Worker für die dateiweise Phase.
  `0` = sequenziell (Debugging-Hilfe). Standard ist die Anzahl logischer CPUs.
- `--no-cache` — umgeht den dateiweisen Digest-Cache für diesen Lauf
  (auch `VERUM_LINT_NO_CACHE=1`).
- `--clean-cache` — löscht `target/lint-cache/` und beendet. Idempotent.
- `--baseline <FILE>` — liest eine vorab aufgezeichnete Unterdrückungsmenge; aktuelle
  Funde, die einem Eintrag entsprechen, werden stummgeschaltet (mit einer Zählzeile).
- `--write-baseline` — speichert die Fundmenge des aktuellen Laufs als Snapshot nach
  `.verum/lint-baseline.json` (oder den über `--baseline` angegebenen Pfad)
  und beendet unabhängig von der Fundanzahl mit 0.
- `--no-baseline` — deaktiviert das Einlesen der Baseline, selbst wenn eine Datei
  am Standardpfad existiert.
- `--max-warnings <N>` — lässt den Lauf fehlschlagen, wenn die Warnungen `N` überschreiten
  (hat Vorrang vor `--deny-warnings`, wenn beide gesetzt sind; `N=0` ist
  identisch mit `--deny-warnings`).
- `--new-only-since <GIT_REF>` — wie `--since`, filtert aber zusätzlich
  Funde heraus, die bereits bei `<GIT_REF>` vorhanden waren —
  zeigt nur Funde an, die durch den aktuellen Branch eingeführt wurden (schließt
  sich gegenseitig mit `--since` aus).
- `--list-groups` — listet jede Lint-Gruppe (`verum::correctness`,
  `verum::strict`, `verum::pedantic`, `verum::nursery`,
  `verum::deprecated`) und die darin enthaltenen Regeln auf.

Regelspezifische Schweregrad-Überschreibungen für `verum lint` werden in
`[lint.severity]` in `verum.toml` oder mit `@allow`- / `@warn`- /
`@deny`-Attributen im Quelltext konfiguriert; die Flags `-D` / `-W` / `-A` / `-F`
gelten für Compiler-Lints von `verum build` statt für `verum lint`.

#### Ausgabereihenfolge mit `--format json` {#output-ordering-with-format-json}

Wenn `--format json` aktiv ist UND keines von `--baseline` /
`--write-baseline` / `--fix` gesetzt ist, läuft `verum lint` im
**Streaming-Modus**: Die Diagnosen jeder Datei werden nach `stdout` ausgegeben,
sobald die dateiweise Phase dieser Datei abgeschlossen ist. Die Reihenfolge ist
nicht-deterministisch (Abschluss der Worker-Threads). Die schemastabile
Identität ist `(rule, file, line, column)`; Konsumenten, die eine sortierte
Liste benötigen, sortieren nachträglich nach diesen Schlüsseln. Andere Formate (`pretty` /
`human` / `sarif` / `tap` / `gha`) sowie die Baseline- / Fix-Pfade puffern
zu einem einzigen Block in der bestehenden sortierten Reihenfolge.

### `verum doc` {#verum-doc}

Führen Sie den Befehl im Projektstamm aus. Der Generator liest die Modulübersicht aus `//!` und Beschreibungen aus `///` oder `@doc` in `src/**/*.vr`. Eigenständige `.md`-Dateien bleiben unberücksichtigt.

- `--format <html|markdown|md|json>` — Das Verzeichnis `target/doc` enthält den Index der öffentlichen API und die Modulseiten. Der Index heißt standardmäßig `index.html`, für beide Markdown-Varianten `index.md` und für JSON `index.json`.
- `--document-private-items` — Nimmt private Deklarationen auf und schreibt die Ausgabe getrennt nach `target/doc-private`. Veröffentlichen Sie nur das Verzeichnis der öffentlichen API.
- `--open` — Öffnet den Index nach erfolgreichem Abschluss.
- `--no-deps` — Beschränkt die Ausgabe wie in der Standardeinstellung auf das aktuelle Projekt.

Mängel in der Dokumentation führen zu Diagnosemeldungen. Bei einem Syntaxfehler im Quelltext bleiben unvollständige Seiten erhalten (`"partial": true` in JSON) und der Befehl liefert einen Exitcode ungleich null. Der Generator führt Beispiele weder aus noch prüft er ihre Typen. Verifikationsannotationen nennen die angeforderten Prüfungen. Die Beweisergebnisse sind separat zu ermitteln.

### `verum doc-render` {#verum-doc-render}

Der Auto-Paper-Dokumentationsgenerator — rendert einen Korpus aus
gegenseitig verweisenden `.vr`-Dokumenten (Theoreme, Zitate) in ein einzelnes
veröffentlichbares Artefakt. Unterbefehle:

- `render` — rendert den Korpus als einzelnes Dokument.
- `graph` — exportiert den Zitationsgraphen (zitierend → zitiert).
- `check-refs` — prüft defekte Querverweise und **beendet mit Exit-Code ungleich null** bei
  jeder hängenden Zitation (CI-freundlich).

Gemeinsame Flags: `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean` {#verum-clean}

Flags:
- `--all` — löscht auch Caches, nicht nur `target/`.

### `verum watch [COMMAND]` {#verum-watch-command}

Überwacht Quelltextänderungen und erstellt ein Projekt (`build`, `test`, `run`)
neu oder führt ein eigenständiges `.vr`-Skript erneut aus. `COMMAND` ist
standardmäßig `build`. Argumente nach `--` werden an das überwachte Skript weitergereicht.

Flags:
- `--clear` — leert das Terminal vor jedem Lauf.
- `--aot` — kompiliert und startet das überwachte Skript mit Tier-1-AOT statt des Interpreters.

## Verifikation {#verification}

### `verum verify [FILE]` {#verum-verify-file}

Führt die formale Verifikationspipeline für die angegebene Datei aus (oder für das gesamte
Projekt, wenn `FILE` weggelassen wird). Siehe auch
**[Verifikation → CLI-Workflow](/de/docs/verification/cli-workflow)**.

**Strategie**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **Standard `proof`**.
  (`runtime` führt nur Laufzeitprüfungen aus; `thorough` erzwingt
  Schleifeninvarianten und Terminierungsmaße; `certified` prüft vor SMT
  nochmals die Beweiskern-Bildung; `compare` stellt Laufzeit- und
  Beweiskosten gegenüber; `cubical` und `dependent` aktivieren dedizierte
  Taktik-Pipelines.)
- `--solver <auto|portfolio|capability>` — Standard `auto`.
  Wählt den Verifikations-Dispatch-Modus (`auto`, paralleles `portfolio` oder
  `capability`-Routing). Unbekannte Werte führen zu einem Fehler mit der Liste
  akzeptierter Werte.
- `--timeout <SECONDS>` — Basis-Solver-Timeout (Standard `120`).
  Es gelten strategiespezifische Multiplikatoren: `fast 0.3×`, `thorough 2×`,
  `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — bevorzugtes Beweiszertifikatsformat, wenn
  die `Certified`-Strategie Beweisspuren exportiert (`verum-native | canonical |
  alethe`). Standard `verum-native`. Beeinflusst nur den Zertifikatsexport;
  ändert nicht, welche interne Engine eine Verifikationsverpflichtung einlöst.

**Umfang**:
- `--function <NAME>` — verifiziert eine einzelne Funktion.
- `--diff <GIT_REF>` — verifiziert nur die Funktionen, deren Quelltext sich seit
  der angegebenen Referenz geändert hat (`HEAD~1`, `main`, `origin/main`, `abc123`, …).
  Ideal für CI: `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — wendet ein benanntes Profil `[verify.profiles.<NAME>]`
  aus `verum.toml` an. CLI-Flags überschreiben weiterhin das Profil; das
  Profil überschreibt den Top-Level-Block `[verify]`.

**Budget & Cache**:
- `--budget <DURATION>` — Legt das Projektbudget fest (`120s`, `2m`, `1h` oder eine Zahl in Sekunden). Bei Angabe von `FILE` warnt die CLI und ignoriert das Budget.
- `--cache` — befüllt und liest den Festplatten-Beweis-Cache (Standard unter
  `.verum/verify-cache`).
- `--closure-cache` — aktiviert den inkrementellen Verifikations-Cache pro Theorem
  auf Basis von Closure-Hashes (Standardverzeichnis `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — überschreibt das Wurzelverzeichnis des
  Closure-Caches (impliziert `--closure-cache`).
- `--distributed-cache <URL>` — gibt einen gemeinsamen Cache an, z. B.
  `s3://bucket/path` oder `redis://host/`. Durchgereicht für CI-Beweiswiederverwendung
  über Läufe hinweg.
- `--ladder` — leitet `@verify(strategy)`-Verpflichtungen über den typisierten
  Verifikationsleiter-Dispatcher und gibt Urteile pro Theorem aus (`Closed`,
  `Open`, `DispatchPending`, `Timeout`).
  Ein ausstehender Satz zählt einmal für `pending_strict`, wenn mindestens eine deklarierte Strategie `thorough` oder `certified` ist. In `totals` enthält `dispatch_pending` auch `pending_strict`. Ein positiver Wert von `hard_failures` ergibt Exitcode `105`. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — Ausgabeformat für `--ladder` (Standard `plain`).

**Profiling**:
- `--profile` — Zeigt die Dauer von Analyse, Beweisvorbereitung und Verifikation an.
- `--profile-obligation` — Aktiviert `--profile` und zeigt bis zu zehn der zeitaufwendigsten Prüfungen an, auch fehlgeschlagene Versuche.
- `--export <PATH>` — Aktiviert `--profile` und speichert einen JSON-Bericht. Verwenden Sie für eine einzelne Datei `verum verify src/main.vr --export report.json`.
  Im Projektbericht steht das Ergebnis jeder Datei in `files[].status`. Die Beweisstrategie steht in `mode`. Hat `mode` den Wert `compare`, steht die Strategie in `comparison_strategy`. Bei einer Projektprüfung mit `--mode runtime` ohne Vergleich gibt die CLI Klartext aus und ignoriert `--budget` und `--export`.
  Prüfen Sie bei einem Theorem zuerst `status`. Der Wert `timeout` steht für ein abgelaufenes Zeitlimit, `interrupted` für einen unterbrochenen Solver und `inconclusive` für ein unentschiedenes Ergebnis. Steht dort `failed` und ist `counterexample` leer, erklärt `diagnostic`, warum der Beweis offen bleibt. Zum Nachvollziehen eines Gegenbeispiels benötigen Sie die Werte aus dem Modell.

**Debugging**:
- `--dump-smt <DIR>` — schreibt jede erzeugte SMT-LIB-Abfrage heraus, eine Datei pro
  Verifikationsbedingung (`<function>-<idx>.smt2`). Der Verifier läuft weiter; das Herausschreiben
  ist ein Nebeneffekt. Eine herausgeschriebene Abfrage lässt sich mit `--check-smt-formula` wiederholen.
- `--check-smt-formula <SMT_FILE>` — umgeht den Verifier, sendet eine
  rohe SMT-LIB-2-Datei an den konfigurierten Solver und gibt
  `sat | unsat | unknown` aus. Inkompatibel mit dem Positionsargument `FILE`.
- `--solver-protocol` — protokolliert jede Send/Recv-Nachricht des Solvers auf `stderr` (Präfix
  `[→]` / `[←]`). Nützlich zur Diagnose solverübergreifender Eigenheiten.
- `--show-cost` — gibt das Kostenmodell der SMT-Verifikationsbedingung aus.
- Bei Projekten vergleicht `--compare-modes` die Beweisprüfung mit der einfachen Prüfung.

**Interaktiv / Integration**:
- `--interactive` — durchläuft Verifikationsbedingungen einzeln Schritt für Schritt.
- `--interactive-tactic` — Taktik-REPL im Ltac2-Stil, gibt das Ziel aus und
  akzeptiert Taktiken zeilenweise.
- `--lsp-mode` — gibt Diagnosen als zeilengetrennte JSON-LSP-`Diagnostic`s auf
  `stdout` aus (unterdrückt den menschenlesbaren Bericht). Für IDE-Integrationen,
  die `verum verify` über JSON-RPC anbinden.

### `verum analyze` {#verum-analyze}

Führt eine Suite statischer Analysen aus.

Flags:
- `--escape` — CBGR-Escape-Analyse.
- `--context` — Capability-Kontextanalyse.
- `--refinement` — Verfeinerungstyp-Analyse.
- `--all` — führt alle Analysen aus.

### `verum audit` {#verum-audit}

Multimodaler Auditor für Vertrauensgrenzen — ein Befehl, viele orthogonale
Audits, gesteuert über explizite Flags. Der Standardmodus (ohne Flag) führt
**Abhängigkeitshinweise (Advisories)** + **Coord-Audit pro Theorem** aus.

Flags (spezifische Audit-Modi; einen auswählen):
- `--framework-axioms` — listet jeden `@framework(name, "citation")`-Marker
  gruppiert nach Framework auf. Exit-Code ungleich null bei fehlerhaften Markern.
- `--kernel-rules` — gibt die 38 von `verum_kernel` implementierten Kernel-Inferenzregeln
  aus (auditororientierte TCB-Aufzählung: 9 Structural,
  6 Cubical, 4 Refinement, 3 Quotient, 3 Inductive, 2 SMT/Axiom,
  11 Diakrisis).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  prüft Beweisartefakte erneut, untersucht die Abdeckung der Kernel-Korrektheit
  und berichtet registrierte Vertrauenserweiterungen.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — spielt
  exportierte Artefakte gegen konfigurierte externe Beweiser erneut ab.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  vergleicht Zertifikatsurteile über unabhängige Prüfer-Implementierungen hinweg.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  untersucht die Codegen-Pass-Attestierung, Ebenen des Reflexionsturms,
  ATS-V-Architekturentlastungen, rahmenübergreifende Brückenentlastungen oder
  gibt das kombinierte Audit-Paket aus.
- `--dependent-theorems <AXIOM>` — listet jedes Theorem auf, dessen transitiver
  Beweis von `<AXIOM>` abhängt.
- `--epsilon` — jeden `@enact(epsilon = …)`-Marker gruppiert nach
  ε-Primitiv (dual zu `--framework-axioms`).
- `--coord` — MSFS-Koordinate `(Framework, ν, τ)` pro Theorem
  (standardmäßig aktiv; `--no-coord` deaktiviert den Standard-Coord-Durchlauf des bloßen `audit`).
- `--accessibility` — `@enact`- / `EpsilonOf`-Marker ohne
  `@accessibility(λ)`-Annotation (Diakrisis-Axi-4-Abschlussprüfung).
- `--hygiene` — beratende Prüfung, die jede erkannte selbstreferenzielle
  Oberflächenform meldet.
- `--hygiene-strict` — strikte Durchsetzung: durchläuft jeden Rumpf einer freien Top-Level-Funktion
  nach rohem `self`; Nicht-Methoden-Funktionen dürfen `self` rechtmäßig nicht
  binden. Exit-Code ungleich null bei `E_HYGIENE_UNFACTORED_SELF`-Verstößen.
- `--owl2-classify` — OWL-2-Klassifikationsaudit (Unterklassen-Abschluss +
  Zyklen- / Disjunktheitsverstöße).
- `--framework-conflicts` — bekannt inkompatible Framework-Paare
  (`uip` ⊥ `univalence` usw.) — Exit-Code ungleich null bei jedem Konflikt.
- `--round-trip` — 108.T-Round-Trip-Status pro Theorem
  (Decidable / SemiDecidable / Undecidable).
- `--coherent` — `@verify(coherent*)`-α-Zert ⟺ ε-Zert-Korrespondenzstatus
  pro Theorem.
- `--proof-honesty` — [Beweisrumpf-Inventar](../verification/proof-honesty.md).
  Berichtet Deklarationsformen, Einzelanwendungsziele und Dateidiagnosen.
  Verwenden Sie `--format json` für den maschinenlesbaren Bericht. Der Befehl beendet
  mit einem Fehler, wenn Parsing oder Quellprüfungen eine Datei ablehnen.
- `--framework-soundness` — K-FwAx-Klassifikation pro Axiom
  (`sound` / `trivial-placeholder`). Spiegelt das kernel-seitige
  `SubsingletonRegime.ClosedPropositionOnly`-Gate zur Audit-Zeit wider.
- `--coord-consistency` — (Fw, ν, τ)-Supremumsinvariante pro Theorem
  (`consistent` / `verify-lift` / `missing-framework`).
  Spiegelt den kernel-seitigen `check_coord_cite`-Check zur Audit-Zeit wider und
  beendet mit einem Exit-Code ungleich null bei jedem `missing-framework`-Verstoß.

Gemeinsame Flags:
- `--details` — vollständige Details pro Hinweis.
- `--direct-only` — überspringt transitive Abhängigkeiten.
- `--no-coord` — deaktiviert das standardmäßig aktive Coord-Audit pro Theorem.
- `--format <plain|json>` — Standard `plain`. `json` liefert eine schemastabile
  Ausgabe für die CI-Durchsetzung (z. B. um den Build fehlschlagen zu lassen, wenn ein PR eine neue
  Framework-Axiom-Abhängigkeit hinzufügt).

Jeder Audit-Modus erzeugt bei Aufruf mit `--format json` eine der folgenden Dateien:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`.

Details zu einzelnen Audits:
- [Proof-Honesty-Audit](/de/docs/verification/proof-honesty)
- [Coord-Consistency + Framework-Soundness](/de/docs/verification/coord-consistency-audit)
- [MSFS-Koordinate](/de/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

Diagnostiziert die Verifikations-Toolchain — gelinkte Backends, erweiterte
Fähigkeitsmatrix (Interpolation, Synthese, Abduktion) und empfohlene
Feature-Aktivierungen. Greift nicht auf Benutzercode zu.

Flags: `--json`.

### `verum smt-stats` {#verum-smt-stats}

Liest Routing-Statistiken aus der letzten Verifikationssitzung.

Flags:
- `--json`.
- `--reset` — löscht Statistiken nach der Ausgabe.

## Beweis-Tooling {#proof-tooling}

Die Befehle der Beweis-Lane arbeiten mit kernelprüfbaren Zertifikaten
(`.vproof`), Taktikskripten und dem Verifikations-Cache. Alle akzeptieren
die globalen Flags `--verbose` / `--quiet` / `--color <auto|always|never>`,
die in den Listen der einzelnen Befehle unten weggelassen sind.

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

Elaboriert Theoreme aus einer `.vr`-Quelldatei in kernelprüfbare
`.vproof`-Zertifikate.

Flags:
- `--output-dir <DIR>` — Ausgabeverzeichnis für erzeugte `.vproof`-Dateien
  (Standard: `<source-dir>/elaborated/`).
- `--allow-empty` — Exit-Code 0 auch dann, wenn null Zertifikate erzeugt wurden
  (alle Theoreme übersprungen). Ohne dieses Flag ist ein Lauf ohne Zertifikate ein
  Fehler: ein leerer Erfolg ist von einem nicht verdrahteten Gate ununterscheidbar
  und wird in der CI als bestanden gewertet.

### `verum check-proof <FILE>` {#verum-check-proof}

Überprüft ein `.vproof`-Beweiszertifikat erneut über den Kernel.

Flags:
- `--meta-mode` — Universen-Lift-Gegenprüfung: führt den Kernel erneut aus, wobei jedes
  `Universe(n)` als `Universe(n + 1)` interpretiert wird, d. h. der Beweis wird
  auf einem strikt höheren Universum wiedergegeben. Ein geschlossenes Zertifikat muss
  bei Lift 0 genau dann akzeptiert werden, wenn es bei jedem höheren Lift akzeptiert wird
  (Universen-Kumulativität); eine Abweichung weist entweder auf einen
  Shift-Implementierungsfehler oder auf eine unsolide Universumsidentitäts-Abhängigkeit
  in der Beweisstruktur hin. Nützlich als Plausibilitätsprüfung vor der Veröffentlichung.
- `--meta-lift <LIFT>` — explizite Lift-Stufe (`--meta-mode` entspricht
  `--meta-lift 1`; `--meta-lift 0` ist identisch mit dem Standardlauf).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

Entwirft Vorschläge für Verifikationsbedingungen zu einem fokussierten Ziel.

Flags:
- `--theorem <THEOREM>` — Theoremname (verwendet für Diagnosebeschriftung
  und Verlaufszuordnung).
- `--goal <GOAL>` — Aussagendarstellung des fokussierten Ziels; über `stdin`
  mit `--goal -` für mehrzeilige Ziele übergeben.
- `--lemma <NAME:::SIGNATURE>` — ein im Gültigkeitsbereich befindliches Lemma (wiederholbar).
- `--max <MAX>` — maximale Anzahl an Vorschlägen (Standard 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

Schlägt Reparaturen für einen fehlschlagenden Beweis vor, aufgeschlüsselt nach Fehlerart.

Flags:
- `--kind <KIND>` — Tag für die Fehlerart.
- `--field <KEY=VALUE>` — strukturierte Felder je Fehlerart (wiederholbar);
  erforderliche Schlüssel unterscheiden sich je nach Art, und ein fehlender Pflichtschlüssel
  führt zu einem `InvalidArgument`-Fehler, der den Schlüssel nennt.
- `--max <MAX>` (Standard 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

Live-Beweis-REPL mit schrittweisem Taktik-Feedback. Unterbefehle:

- `batch` — führt REPL-Befehle nicht-interaktiv aus, aus einer Datei
  (`--commands`) und/oder wiederholten `--cmd`-Flags, in CLI-Reihenfolge
  aneinandergehängt.
- `tree` — wendet eine Sequenz von Taktiken an und gibt den resultierenden Beweisbaum
  als Graphviz DOT aus (geeignet für `dot -Tsvg`); Exit-Code ungleich null bei
  jeder Zurückweisung durch den Kernel.

### `verum tactic <COMMAND>` {#verum-tactic}

Katalog-Oberfläche für Taktikkombinatoren. Unterbefehle:

- `list` — jeder Kombinator im kanonischen Katalog mit einer einzeiligen
  Semantik-Zusammenfassung.
- `explain` — die vollständige strukturierte Dokumentation zu einem einzelnen Kombinator.
- `laws` — das kanonische Inventar algebraischer Gesetze.

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

Fail-closed-LLM-Taktikvorschlagsmodul im LCF-Stil — Vorschläge werden
immer nur über die Kernelprüfung zugelassen und niemals direkt als vertrauenswürdig eingestuft. Unterbefehle:
`propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

SMT-Zertifikatsinspektion und Adapterberichte. Strukturelle Inspektion ist kein
logisches Beweis-Replay; siehe [unterstütztes Verhalten](/de/docs/tooling/cert-replay).
Unterbefehle: `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

Inkrementeller Verifikations-Cache auf Basis von Closure-Hashes. Unterbefehle:

- `stat` — Zusammenfassungsstatistiken: Einträge, Größe, Trefferquote.
- `list` — jeder zwischengespeicherte Theoremname.
- `get` — ein einzelner Datensatz (Fingerabdruck + Urteil).
- `clear` — entfernt jeden Cache-Eintrag (idempotent).
- `decide` — fragt den Cache ab: meldet `Skip` / `Recheck` für den angegebenen
  Fingerabdruck.

### `verum cubical <COMMAND>` {#verum-cubical}

Katalog kubischer / HoTT-Primitive. Unterbefehle:

- `primitives` — jedes Primitiv mit einer einzeiligen Semantik-Zusammenfassung;
  `--category` filtert nach `identity` / `path_ops` / `induction`
  / `transport` / `composition` / `glue` / `universe`.
- `explain` — vollständige strukturierte Dokumentation zu einem einzelnen Primitiv.
- `rules` — jede Berechnungs- / Reduktionsregel.
- `face` — parst + validiert eine Flächenformel (z. B. `i = 0 ∧ j = 1`).

## Profiling {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

Prüft eine Quelldatei oder das aktuelle Cog und berichtet über die vom Compiler geleistete Arbeit.
Ohne Abschnitts-Flags enthält der Bericht alle verfügbaren Abschnitte.

| Option | Nachweis im Bericht |
| --- | --- |
| `--cpu`, `--compilation` | Verstrichene Echtzeit für die Prüfung sowie einzelne Compiler-Phasen, die Laufzeiten aufgezeichnet haben. |
| `--memory` | Vom Compiler aufgezeichnete Referenzstufen und CBGR-Kostenschätzungen pro Funktion aus dem Quelltext. Der JSON-Bericht enthält die Modellannahmen. |
| `--cache` | Anzahl der im CBGR-Analyse-Cache des Compilers vorgehaltenen Einträge. |
| `--all` | Alle drei Abschnitte aus einer Prüfung. |
| `--functions a,b` | Filtert Funktionsschätzungen nach exaktem einfachem oder qualifiziertem Namen. Compiler-Laufzeiten und Stufenzählungen decken die vollständige Prüfung ab. |
| `--hot-threshold PCT`, `--suggest` | Markiert Funktionen, deren modellierter CBGR-Overhead den Schwellenwert erreicht. Standard sind fünf Prozent. |
| `--precision us`, `--precision ns` | Zeigt die verstrichene Zeit in Mikrosekunden oder Nanosekunden an. |
| `--json`, `-o PATH` | Gibt ein einzelnes JSON-Dokument auf `stdout` aus oder schreibt den Bericht in die angegebene Datei. Die Optionen sind kombinierbar. |

Der Projektmodus prüft Importe und installierte Abhängigkeiten als Teil der regulären Projektprüfung. Ein Prüffehler beendet mit Fehlerstatus. Verwenden Sie einen Benchmark, um die Programmausführung zu messen.

## Dokumentation & Diagnose {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

Gibt die erweiterte Erklärung für einen Fehlercode aus (z. B. `E0312` oder
`0312` ohne Präfix).

Flags: `--no-color`.

### `verum info` {#verum-info}

Compiler-Informationen.

Flags:
- `--features` — aktivierte Build-Features.
- `--llvm` — LLVM-Version / -Features.
- `--all`.

### `verum diagnose` {#verum-diagnose}

Inspiziert und exportiert die vom `verum`-Absturzmelder erfassten Absturzberichte
(Panics + fatale Signale, gespeichert unter
`~/.verum/crashes/`). Siehe
**[Tooling → Absturzdiagnose](/de/docs/tooling/diagnostics)** für das
vollständige Format, die Redaktionsrichtlinie und die Aufbewahrungsregeln.

Alle Unterbefehle lesen aus `~/.verum/crashes/`, sofern
`VERUM_HOME` nichts anderes festlegt.

#### `verum diagnose list` {#verum-diagnose-list}

Listet aktuelle Berichte auf, neueste zuerst.

Flags:
- `--limit <N>` (Standard 20) — begrenzt die Anzahl der angezeigten Einträge.

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

Gibt einen einzelnen Bericht auf `stdout` aus. Standardmäßig den neuesten.

Flags:
- `REPORT` — Pfad zu einer `.log`- oder `.json`-Datei.
- `--json` — gibt die strukturierte Form statt des menschenlesbaren Protokolls aus.
- `--scrub-paths` — ersetzt in der Ausgabe `$HOME` durch `~` und den aktuellen
  Benutzernamen durch `<user>`. Der Bericht auf der Festplatte
  wird nicht verändert.

#### `verum diagnose bundle` {#verum-diagnose-bundle}

Verpackt aktuelle Berichte (gepaarte `.log` + `.json`) in eine einzelne
`.tar.gz`-Datei zum Anhängen an ein Issue.

Flags:
- `-o, --output <path>` (Standard `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>` (Standard 5).
- `--scrub-paths` — bereinigt jede Datei, die in das Archiv aufgenommen wird.
  Originale unter `~/.verum/crashes/` bleiben unberührt.

#### `verum diagnose submit` {#verum-diagnose-submit}

Öffnet über die `gh`-CLI ein neues GitHub-Issue mit den neuesten Berichten.
Pfade werden vor dem Hochladen immer bereinigt; der Pfad des Bundles wird
ausgegeben, damit der Benutzer es manuell anhängen kann (die `gh`-CLI akzeptiert
beim Erstellen eines Issues keine Anhänge).

Flags:
- `--repo <owner/name>` (Standard `verum-lang/verum`).
- `--recent <N>` (Standard 3).
- `--dry-run` — gibt den `gh`-Befehl aus, ohne ihn auszuführen.

Erfordert `gh auth login`. Beendet mit einer klaren Fehlermeldung, wenn `gh` nicht
installiert ist.

#### `verum diagnose env` {#verum-diagnose-env}

Gibt den Build-/Host-Umgebungs-Snapshot aus, den der Melder zur
Installationszeit erfasst hat — `verum`-Version, Git-SHA, Build-Profil,
Target-Triple, `rustc --version`, Betriebssystem, Architektur, Anzahl der CPU-Kerne.

Flags: `--json`.

#### `verum diagnose clean` {#verum-diagnose-clean}

Löscht jeden Bericht im Absturzverzeichnis.

Flags:
- `--yes` — überspringt die Bestätigung.

## Dienste {#services}

### `verum lsp` {#verum-lsp}

Sprachserver (Language Server).

Flags:
- `--transport <stdio|socket>` (Standard `stdio`).
- `--port <N>` (erforderlich für `socket`).
- Überschreibungen von Sprachfeatures.

Clients können `initializationOptions.verumStdlibSource` auf `true` setzen. Enthält das SDK die passenden Quellen und meldet der Server `capabilities.experimental.verumStdlibSource`, können der Sprung zur Definition und die Peek-Vorschau ein schreibgeschütztes `verum-stdlib://<id>/core/…`-Dokument öffnen. Zum Abruf mit `verum/stdlibSource` dient die exakte URI aus der Serverantwort.

### `verum dap` {#verum-dap}

Debug-Adapter.

Flags: gleiche Form wie bei `lsp`.

## Interaktiv {#interactive}

### `verum repl` {#verum-repl}

Flags:
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (Alias `verum playground`) {#verum-studio-workspace-alias-verum-playground}

Öffnet den grafischen Arbeitsbereich lokal oder auf einem entfernten
Entwicklungs-, Build- oder GPU-Knoten. `WORKSPACE` ist standardmäßig das
aktuelle Verzeichnis (`.`).

Flags:
- `--host <IP_OR_HOST>` — Schnittstellen-IP oder Hostname für das Binding
  (Standard `127.0.0.1`; auch über `VERUM_STUDIO_HOST`). Verwenden Sie `0.0.0.0`,
  `::` oder eine spezifische LAN-/WireGuard-/Tailscale-IP für das Hosting auf
  entfernten Knoten.
- `--port <PORT>` — TCP-Listen-Port (`0` wählt einen freien ephemeren Port).
- `--public-origin <ORIGIN>` (wiederholbar) — explizite öffentliche Origins für
  Reverse-Proxy-Hosting (z. B. `https://studio.node1.example.com`; auch
  kommagetrennt über `VERUM_STUDIO_PUBLIC_ORIGIN`). Pinnt zulässige `Host`- und
  `Origin`-Header.
- `--token <TOKEN>` — optionales vorab geteiltes Bearer-Sitzungstoken (`>= 24`
  druckbare Zeichen ohne Leerzeichen; auch über `VERUM_STUDIO_TOKEN`). Bei Weglassen erzeugt Studio beim
  Start ein frisches 256-Bit-CSPRNG-Token.
- `--codex <PATH>` / `--agy <PATH>` — lokale Codex- oder Antigravity-CLI-Binärdateien
  auswählen.
- `--proof <PATH>` — Quell-Beweis-Worker `verum-source-replay` auswählen.

Bei Bindung an eine Wildcard-Adresse (`0.0.0.0` oder `::`) ohne
`--public-origin` verlangt Studio, dass Host und Port von `Origin` mit `Host`
übereinstimmen. Studio spricht auf seinem Listener unverschlüsseltes HTTP;
terminieren Sie TLS über einen HTTPS-Reverse-Proxy, WireGuard/Tailscale oder
SSH-Portweiterleitung, wenn Studio außerhalb von Loopback erreichbar ist.

Siehe **[Verum Studio](/de/studio)** und **[Studio-Referenzhandbuch](../tooling/studio.md#local-and-remote-node-hosting)**.

### `verum cache <COMMAND>` {#verum-cache}

Zeigt den persistenten VBC-Cache an und verwaltet ihn. Skripte und lokale Projekte nutzen getrennte
Einträge im selben Verzeichnis. Standardmäßig ist das `$HOME/.verum/script-cache`. Jeder
Unterbefehl akzeptiert `--root <DIR>` für ein anderes Verzeichnis.

Bei einem lokalen Projekt kann der Interpreter Bytecode wiederverwenden, wenn die letzte Prüfung
ohne Fehler und Warnungen abgeschlossen wurde. Das setzt voraus, dass das Projekt keine externen
Abhängigkeiten hat und keine Umgebungsvariablen die Einstellungen überschreiben. Vor der
Wiederverwendung prüft Verum, ob das Manifest, die Liste der Quelldateien und deren Inhalt
unverändert sind.

Unterbefehle:
- `path` — gibt das aufgelöste Cache-Wurzelverzeichnis aus.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — zeigt zwischengespeicherte Einträge an (`--limit 0` für unbegrenzt; `--json` gibt NDJSON aus).
- `clear [-y|--yes]` — löscht alle Einträge im Cache (`--yes` überspringt die Bestätigung).
- `gc [--max-size BYTES] [--dry-run]` — verdrängt am längsten nicht genutzte Einträge, bis die Gesamtgröße höchstens `--max-size` beträgt (unterstützt die binären Suffixe `K`/`M`/`G`; Standard `256M`).
- `show <KEY>` — zeigt Metadaten für einen einzelnen Eintrag anhand eines 64-stelligen BLAKE3-Hex-Schlüssels oder eines eindeutigen Präfixes (mindestens 4 Hex-Zeichen).

### `verum serve --agent` {#verum-serve-agent}

Stellt das maschinenorientierte Agent-Protokoll über `stdio` mittels JSON-RPC mit
`Content-Length`-Framing bereit (`stdout` gibt ausschließlich Protokoll-Frames aus).

### `verum hooks <COMMAND>` {#verum-hooks}

Verwaltet von Verum verwaltete Git-Hooks für das aktuelle Repository.

Unterbefehle:
- `install` — installiert `.git/hooks/pre-commit`, das `verum lint --since HEAD --severity error` und `verum fmt --check` ausführt.
- `uninstall` — entfernt den von Verum verwalteten Pre-Commit-Hook (weigert sich, nicht verwaltete Hooks zu löschen).
- `status` — meldet, ob ein Hook installiert ist und von Verum verwaltet wird.

## Diagnose, Parität und Architektur {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

Führt eine Zustandsprüfung der Toolchain-Installation durch.

Flags:
- `--json` — gibt ein NDJSON-Objekt pro Prüfung statt menschenlesbarer Ausgabe aus.
- `--strict` — beendet sowohl bei Warnungen als auch bei Fehlern mit Exit-Code ungleich null.

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

Führt die Datei `.vr` einmal mit dem VBC-Interpreter und einmal mit LLVM AOT aus. Status `3` meldet einen fehlgeschlagenen oder unbestätigten Lauf oder einen Unterschied in den Bytes von `stdout`.

Flags:
- `--json` — gibt einen maschinenlesbaren Paritätsbericht aus.

### `verum inspect <BINARY>` {#verum-inspect}

Liest das in ein kompiliertes Verum-AOT-Binary eingebettete ATS-V-`Shape`-Manifest, ohne
Quelldateien zu benötigen.

Flags:
- `--json` — gibt das rohe Manifest-JSON aus.

### `verum arch <COMMAND>` {#verum-arch}

Operationen des ATS-V-Architekturtypsystems.

Unterbefehle:
- `query` — inspiziert die abgeleitete transitive Capability-Oberfläche, `@arch_module`-Pin und das zweiseitige Urteil (`--json` gibt den Maschinenvertrag aus).
- `explain` — gibt strukturierte `Shape`-Daten, Anti-Pattern-Befunde und Vorschläge für ein Cog aus.
- `catalog` — listet kanonische Anti-Pattern-Codes (`ATS-V-AP-NNN`) auf.
- `check` — parst eine `.vr`-Datei, extrahiert `@arch_module(...)`-Attribute, führt den Anti-Pattern-Katalog aus und meldet Verstöße.

### `verum benchmark <COMMAND>` {#verum-benchmark}

Führt formale Verifikations-Benchmark-Suiten über Beweissysteme hinweg aus und vergleicht sie.

Unterbefehle:
- `run` — führt die Suite gegen ein einzelnes System aus und gibt Rohergebnisse aus.
- `compare` — läuft über mehrere Systeme (`--system` filtert Ziele) und gibt eine Vergleichsmatrix aus.
- `metrics` — listet unterstützte Metriken und deren `higher_is_better`-Richtungen auf.

## Paketierung {#packaging}

### `verum package publish` {#verum-package-publish}

Veröffentlicht in der Registry.

Flags:
- `--dry-run`.
- `--allow-dirty` — veröffentlicht trotz nicht committeter Änderungen.

### `verum package search <query>` {#verum-package-search}

Flags: `--limit <N>` (Standard 10).

### `verum package install <name>` {#verum-package-install}

Flags: `--version <version>`.

### `verum cog precompile` {#verum-cog-precompile}

Kompiliert ein lokales Cog zu einem `.vbca`-Archiv vor — dieselbe
globale Registrierungspipeline, mit der die Standardbibliothek selbst gebacken wird, angewendet
auf Ihr Cog. Liest `Verum.toml` für Cog-Name + Version, durchläuft den
Quellbaum und schreibt das Archiv an den kanonischen Registry-Pfad
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`. Die Verteilung eines
vorkompilierten Cogs ermöglicht es Konsumenten, das erneute Kompilieren des Quelltexts zu überspringen,
wenn dessen Format und Deklarationsmetadaten mit der konsumierenden Toolchain kompatibel sind.

Wenn der Compiler unbekannte archivierte Feldsichtbarkeit, mehrdeutige String-Identität
oder fehlende aufrufbare Deklarationsautorität meldet, bauen Sie das deklarierende Cog
mit `verum cog precompile --cog-dir <DIR>` unter Verwendung der aktuellen Toolchain neu. Das
Quellverzeichnis muss `Verum.toml` enthalten. Ein Neubau regeneriert außerdem die
Compiler-Metadaten-Caches für das aktuelle Schema. Das Bearbeiten von Versions-Headern
kann fehlende Feldrichtlinien, Quelltypgleichungen oder Capture-Eigentümerschaft nicht
wiederherstellen. Siehe [Archivkompatibilität](/de/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility).

Flags:
- `--cog-dir <DIR>` — Cog-Verzeichnis mit `Verum.toml` (Standard:
  aktuelles Verzeichnis).
- `--out <FILE>` — überschreibt den Ausgabe-`.vbca`-Pfad.
- `--target <TRIPLE>` — Ziel-Triple für die Kompilierung (Standard: Host).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

Überprüft, ob ein über die Registry verteiltes `.vbca` **byte-identisch** mit einer frischen
lokalen Vorkompilierung seines Quelltexts ist — eine Reproduzierbarkeits- / Manipulationsprüfung. Drei
Modi:

- **Lokal:** `--source-dir <DIR> --reference-vbca <FILE>`.
- **Tarball:** `--source-tar <PATH> --reference-vbca <FILE>`.
- **Remote:** `<name>@<version> [--registry <URL>]` — ruft sowohl den
  Quell-Tarball als auch das Referenzarchiv aus der Registry ab, kompiliert lokal vor
  und vergleicht byteweise.

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Operationen für die Cog-Distributions-Registry.

Unterbefehle: `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>` {#verum-stdlib}

Verwaltung des Standardbibliotheks-`.vbca`-Archivs und der lokalen SDK-Quellen.
Reguläre Befehle wie `verum build`, `verum run` und `verum test` nutzen das im
Binary eingebettete vorkompilierte Archiv direkt, ohne einen angrenzenden
`core/`-Quellbaum zu benötigen; der lokale SDK-Quellbaum wird nur von
quelltextlesenden Werkzeugen benötigt (`verum audit`, LSP-Sprung zur Definition,
Einzelschritt-Debugging).

Unterbefehle:
- `check` — typprüft benannte Standardbibliotheksmodule gegen die Deklarationen der gewählten Zielplattform.
- `precompile` — kompiliert `core/` in ein `.vbca`-Archiv vor (Standard `target/precompiled-stdlib/runtime.vbca`; Quelle mit `--stdlib-path` überschreiben).
- `install` — installiert den passenden Standardbibliotheks-SDK-Quellbaum nach `~/.verum/sdk-<blake3-prefix>/core/` für quelltextlesende Werkzeuge (`verum audit`, LSP, Debugger).
- `verify` — berechnet den BLAKE3-Digest des SDKs auf der Festplatte neu gegen das eingebettete Archivpräfix des laufenden Compilers und beendet bei Abweichung mit Exit-Code ungleich null.
- `list` — listet installierte Verum-SDK-Bäume unter `~/.verum/` auf und markiert den zum laufenden Binary passenden.

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

Inspiziert den Header oder die Bytecode-Nutzlast eines `.vbc`- / `.vbca`-Archivs.

Flags:
- `--raw` — gibt einzeilige `key=value`-Ausgabe für Skripte aus.
- `--dump-fn <SUBSTRING>` — gibt Bytecode für jede Funktion aus, deren Name `<SUBSTRING>` enthält.
- `--string <ID>` — löst einen String-Tabellen-Bezeichner (wie einen `CallM`-Methodenselektor) zu seinem Namen auf.

### `verum tree` {#verum-tree}

Abhängigkeitsbaum.

Flags:
- `--duplicates`.
- `--depth <N>`.

## Workspace {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

Führt einen Befehl in jedem Workspace-Mitglied aus.

## Konfiguration {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` prüft `verum.toml` nach Anwendung der Kommandozeilenoptionen. Der Befehl zeigt den expliziten Wert von `debug_info` einschließlich einer Änderung durch `-Z codegen.debug_info=<MODE>` an. Fehlt der Wert, verwendet er `[profile.dev].debug` und zeigt bei `true` den Wert `line` und bei `false` den Wert `none` an. Das JSON-Feld heißt `features.codegen.debug_info`.

Flags:
- `--json` — maschinenlesbare Ausgabe (über Releases hinweg stabiles Schema).
- `-Z key=val` — eine unterstützte Einstellung für Sprachfunktionen überschreiben.
- `--tier interpret|aot` — Vorschau der Auswirkung beim Überschreiben der Ausführungsstufe.
- Alle anderen Überschreibungen von Sprachfeatures (`--cbgr MODE`, `--scheduler`,
  `--no-cubical`, `--no-refinement`, …) werden berücksichtigt.

### `verum config validate` {#verum-config-validate}

Validiert `verum.toml` ohne zu kompilieren. Beendet bei Erfolg mit 0, sonst mit ungleich 0
samt Diagnosen bei ungültigen Werten (einschließlich „Meinten Sie…“-Vorschlägen
bei Tippfehlern in Enums).

Flags:
- `-Z key=val` und Überschreibungen von Sprachfeatures — die Validierung läuft
  gegen die zusammengeführte effektive Konfiguration, sodass auch nicht unterstützte
  Kombinationen aus CLI-Flags abgefangen werden.

## Beweisexport {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

Exportiert versionierte typisierte IR (`typed-ir`) für eine einzelne
Quelldatei oder eine Ontologie in funktionaler OWL-2-Syntax (`owl2-fs`) für
ein Projekt. Fremde Beweisassistenten-Ziele (`dedukti`, `coq`, `lean`, `agda`,
`metamath`) werden erkannt und zurückgewiesen, bevor Ausgabedateien angelegt
oder ersetzt werden, da keine exakte aussagenerhaltende Beweisübersetzung
verfügbar ist.

`verum export-proofs` ist ein Alias für `verum export` mit denselben
Formatbeschränkungen und derselben Zurückweisung fremder Beweisziele — siehe
[Beweisexport](../verification/proof-export.md) und
[Verifikations-CLI-Workflow](../verification/cli-workflow.md).

Flags:
- `--to <FORMAT>` — `typed-ir` (versionierter typisierter AST) oder `owl2-fs` (Ontologie).
- `[FILE]` — erforderliche Quelldatei für `typed-ir`; von `owl2-fs` ungenutzt.
- `-o <PATH>` / `--output <PATH>` — Ausgabedateipfad (Standard: `<source>.vtir`
  für `typed-ir`, `certificates/owl2-fs/export.ofn` für `owl2-fs`).
- `--with-provenance` — erzeugt eine Ontologie-Provenienz-Begleitdatei unter
  `<output>.provenance.json` (erfasst Quellzuordnung, kein geprüftes Theorem;
  von `typed-ir` ungenutzt).

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

Das eingehende Gegenstück zu `verum export` — übernimmt Theoremaussagen
*aus* einem anderen Beweissystem nach Verum. Parst eine Quelldatei aus
`coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle` oder
`hol` und rendert die gefundenen Deklarationen.

Flags:
- `--from <SYSTEM>` — das Quellsystem (siehe die Liste oben).
- `--out <PATH>` — schreibt die gerenderte Ausgabe in eine Datei statt auf `stdout`.
- `--format <FORMAT>` — `skeleton` (Standard — gibt `.vr`-Quelltext aus),
  `json` (strukturierte Nutzlast für Tooling) oder `summary` (menschenlesbare
  Liste).

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

Importiert ein Wissensbasis-Format in Verum-Typen. Das unterstützte
Quellformat ist **OWL 2** in funktionaler Syntax (`--from owl2-fs`, auch
`ofn` geschrieben); der Importer erzeugt eine `.vr`-Datei (Standard `<input>.vr`,
überschreibbar mit `-o/--output`), die die Klassen und Relationen der Ontologie als
Verum-Deklarationen modelliert.

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

Durchläuft `@extract`- / `@extract_witness`- / `@extract_contract`-Marker
im gesamten Projekt und erzeugt zielspezifische Programmdateien (Verum, OCaml,
Lean oder Coq) unter `<DIR>/<decl>.<ext>` (Standard `extracted/`).

Dies ist *Programmextraktion* (der rechnerische Curry-Howard-Gehalt)
im Unterschied zu `verum export`, das *Beweiszertifikate* für
externe Beweiser ausgibt.

Flags:
- `[FILE]` — optionale explizite `.vr`-Eingabe. Ohne sie werden alle `.vr`-Dateien
  unter dem Manifestverzeichnis gescannt.
- `--output <DIR>` — Ausgabeverzeichnis (Standard `extracted/`).

Verhalten:
- Jeder Marker erzeugt eine Datei pro Ziel. Eine Deklaration mit
  mehreren `@extract(<target>)`-Attributen produziert eine Datei pro
  Ziel.
- Das Schlüsselwort `realize="<fn_name>"` auf einem beliebigen `@extract*`-Attribut
  überbrückt die Rumpfsynthese und erzeugt einen schlanken Wrapper, der
  an die benannte native Funktion delegiert — nützlich, um eine verifizierte
  Oberfläche an ein Laufzeit-Intrinsikum zu binden.

Siehe **[Verifikation → Programmextraktion](/de/docs/verification/program-extraction)**
für den vollständigen Leitfaden.

### `verum completions <SHELL>` {#verum-completions}

Erzeugt Shell-Vervollständigungsskripte.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

Shells: `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## Version {#version}

### `verum version` {#verum-version}

Flags: `--verbose`.

Die ausführliche Ausgabe enthält die eingebettete Git-Revision und den Dirty-Status, den
Build-Zeitstempel in Unix-Sekunden, die tatsächliche Rust-Compilerversion und das Target-Triple.
Dies sind dieselben anwendungseigenen Werte, die in Absturzberichten verwendet werden. Git-freie
Quell-Builds melden `unknown` für Revision und Dirty-Status.

## Überschreibungen von Sprachfeatures {#language-feature-overrides}

Alle Befehle, die Code kompilieren oder prüfen (`build`, `run`, `check`,
`test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`,
`config show`, `config validate`), akzeptieren denselben Satz an
Überschreibungen von Sprachfeatures:

:::caution{title="verum verify gehört nicht dazu"}
`verum verify` akzeptiert die Kompilierungs-Feature-Überschreibungs-Flags nicht —
`verum verify --tier interpret file.vr` beendet mit `error: unexpected
argument '--tier' found`. Es besitzt stattdessen eine eigene Verifikationsachse
(`--mode`, `--solver`, `--timeout`, `--budget`); siehe
[Verifikation → CLI-Workflow](../verification/cli-workflow.md).
:::

**High-Level-Flags:**

| Flag | `verum.toml`-Äquivalent |
|------|-------------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**Generischer Ausweg:**

```
-Z <section>.<field>=<value>
```

Jeder mit Punkten getrennte Pfad in das Manifest (z. B. `-Z types.cubical=false`,
`-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**Vorrang** (niedrig → hoch): Standardwerte < `verum.toml` < High-Level-Flags < `-Z`-Überschreibungen.

Ungültige `-Z`-Schlüssel erzeugen eine aussagekräftige Fehlermeldung, die alle gültigen
Präfixe auflistet. Tippfehler lösen „Meinten Sie…“-Vorschläge aus.

## Umgebungsvariablen {#environment-variables}

```
VERUM_HOME                  # Toolchain-Wurzelverzeichnis (Standard ~/.verum)
VERUM_LOG                   # Log-Stufe (trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # Bearer-Token für package publish
VERUM_NO_CHECK_CACHE        # auf 1 setzen, um den persistenten CheckCache von verum check zu umgehen
VERUM_STUDIO_HOST           # Standardwert für --host bei verum studio / verum-studio
VERUM_STUDIO_PUBLIC_ORIGIN  # kommagetrennte --public-origin-Liste für Studio-Reverse-Proxys
VERUM_STUDIO_TOKEN          # vorab geteiltes Studio-Sitzungstoken (>= 24 Zeichen)
```

Die SMT-Routing-Telemetrie wird über `verum build --smt-stats` oder
`[verify].enable_telemetry` / `[verify].persist_stats` in `verum.toml`
statt über eine Umgebungsvariable konfiguriert.

`verum package publish` liest `VERUM_REGISTRY_TOKEN` vor seiner
Zugangsdatendatei. Siehe [Cog-Pakete](/de/docs/tooling/cog-packages#publishing) für Authentifizierung
und Veröffentlichungsanforderungen.

## Siehe auch {#see-also}

- **[Tooling → CLI](/de/docs/tooling/cli)** — anwendungsorientierte Übersicht.
- **[Verifikation → Graduelle Verifikation](/de/docs/verification/gradual-verification)** — `--mode`-Strategien von `verify`.
- **[Architektur → SMT-Integration](/de/docs/architecture/smt-integration)** — Interna von `smt-info` / `smt-stats`.
