---
sidebar_position: 1
title: CLI
description: "Verum-Dokumentation: CLI."
locale: "de"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/de/docs/tooling/cli"
---

# `verum` — Befehlszeilenschnittstelle {#verum-command-line-interface}

Die Binärdatei `verum` ist eigenständig: Compiler, Interpreter, Linker,
Paketmanager, LSP-Server und Formatierer in einer einzigen ausführbaren Datei. Sie
stellt folgende Unterbefehle bereit.

## Schnellstart — Aufgabe zu Befehl {#task-to-command}

| Ziel | Befehl |
|---|---|
| Ein neues Projekt anlegen | `verum new my_app` (oder `--template cli-app` / `web-api` / `library`) |
| Eine einzelne `.vr`-Datei schnell ausführen (Tier-0-Interpreter) | `verum run --interp src/main.vr` |
| Typprüfung ohne Erzeugung einer Binärdatei | `verum check` |
| Verfeinerungen & Verträge per SMT entlasten | `verum verify` (standardmäßig `--mode proof`) |
| Unit- & Property-Tests unter `tests/` ausführen | `verum test` (oder `verum test --interp --filter <substr>`) |
| Optimierte native AOT-Binärdatei bauen (Tier 1) | `verum build --release` |
| Code in CI formatieren und linten | `verum fmt --check && verum lint --deny-warnings` |
| Die visuelle Studio-IDE starten | `verum studio` |

### Ausführbares CLI-Ziel {#runnable-cli-target}

Speichern Sie diese Datei als `src/main.vr` (oder übergeben Sie sie direkt an `verum run --interp`), um `verum check`, `verum run --interp`, `verum build` und `verum test` mit einem Smoke-Test zu prüfen:

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Projektlebenszyklus {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Bauen, Ausführen, Testen {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` verwendet standardmäßig den Interpreter. Beim Ausführen eines Projekts mit
`verum run` oder `verum run ./my-project` wird `[codegen].tier` aus dessen
Manifest verwendet, dessen Standardwert `"aot"` ist. Übergeben Sie `--interp` oder `--aot`, um
das Backend explizit auszuwählen; `--tier interpret` und `--tier aot` sind gleichwertige
benannte Selektoren. `--release` ändert Build-Einstellungen, ohne
das gewählte Backend zu überschreiben. Siehe [Ausführungsmodi](/de/docs/architecture/runtime-tiers#selecting-the-execution-mode)
für Rangfolge und Konfiguration.

Eine explizit interpretierte Datei wählt ihren eigenen Einstiegspunkt, auch
wenn der Compiler zwischengespeicherten Bytecode wiederverwendet. Wenn mehrere Module in einem
Projekt `main` deklarieren, geben Sie die Datei an, die den auszuführenden Einstiegspunkt enthält.
Siehe [Einstiegspunkte](/de/docs/getting-started/project-structure#entry-points).

### Skriptaufruf {#script-invocation}

**Einzeldatei-Skripte** verwenden eine `#!`-Shebang-Zeile oder einen
Inline-Metadatenblock `// /// script`, um Anweisungen auf oberster Ebene ohne
umschließendes `fn main()` zu ermöglichen. Der direkte Aufruf `verum file.vr`
(ohne den Unterbefehl `run`) und die direkte Ausführung `./file.vr` erfordern
einen `#!`-Shebang an Byte 0 und verwenden standardmäßig den Interpreter. Um ein
Skript in nativen Code zu kompilieren, verwenden Sie `verum run --aot file.vr`
(oder setzen Sie `[profile] tier = 1` in `// /// script`); der Skript-Header
aktiviert weiterhin das Parsen als Skript. Für schnelle Einzeiler und
Shell-Pipelines verwenden Sie `verum -e '<code_or_expr>'` oder leiten Quelltext
über `verum -` ein.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # Shebang-Ausführung auf Betriebssystemebene (zuvor chmod +x)
$ verum hello.vr                # direkter Aufruf ohne `run` (erfordert #!)
$ verum -e '21 * 2'             # Inline-Ausdruck (gibt automatisch 42 aus)
$ echo 'print(42);' | verum -   # Skript von der Standardeingabe
```

Eine `.vr`-Datei ohne Shebang muss die explizite Form `verum run` verwenden —
die verkürzte Form gibt einen handlungsweisenden Hinweis aus, der auf
`verum run` verweist. Der vollständige Vertrag, das Frontmatter-Schema und die
Exit-Code-Weitergabe finden sich in
**[Erste Schritte → Skriptmodus](/de/docs/getting-started/script-mode)**.

#### Berechtigungs-Flags {#permission-flags}

Verwenden Sie die explizite Form `verum run`, um Berechtigungs-Flags für ein
Skript zu setzen. Diese Flags ergänzen die Frontmatter-Deklarationen:

```bash
verum run --allow=<scope>[=<target>] script.vr  # einzelne Freigabe hinzufügen
verum run --allow-all script.vr               # universelle Freigabemenge
verum run --deny-all script.vr                # leere Freigabemenge
```

`--allow` ist wiederholbar: `--allow=net=api.example.com:443
--allow=fs:read=./data` richtet beide ein. `--allow-all` und
`--deny-all` schließen sich gegenseitig aus und überschreiben wiederholte
`--allow`-Flags.

Argumente nach der Datei bei direkten `verum script.vr ...`-Aufrufen
werden an das Skript übergeben. Verwenden Sie `verum run`, wenn Sie Runner-Flags setzen.

Explizite Berechtigungs-Flags richten auch ohne Frontmatter eine Richtlinie ein. Explizite
leere Berechtigungs-Arrays und `--deny-all` wählen erzwungene leere Freigaben; das Weglassen
beider Deklarationen und Flags behält die herkömmliche uneingeschränkte Ausführung bei. Berechtigungsmodus
und Freigaben fließen in die VBC- (Verum Bytecode) und AOT-Cache-Identitäten ein.

Dateisystem-Freigaben für `fs:read` und `fs:write` werden getrennt mit lexikalischer
Pfadnormalisierung durchgesetzt, `env`-Freigaben steuern Lese-, Schreib- und
`env.vars()`-Aufzählungszugriffe, und `net`-Freigaben unterstützen `*.domain`-Platzhalter-Subdomains.
Nicht klassifizierte rohe FFI-Symbole außerhalb der Laufzeit-Grenztabelle umgehen weiterhin das
FFI-Gate, und diese Laufzeitkontrollen ersetzen keine Betriebssystem-Isolation für nicht
vertrauenswürdigen Code. Siehe
[Skriptberechtigungen und Durchsetzungsgrenzen](/de/docs/getting-started/script-mode#enforcement-limits).

`verum test` und `verum bench` bilden die entwicklerseitige Testoberfläche —
eigenschaftsbasiertes Testen mit integriertem Shrinking,
parametrisierte Tests, deterministisches Seed-Replay, CI-Ausgabeformate
(JUnit / TAP / SARIF) und Benchmarks mit Zeitbudget im Criterion-Stil.
Vollständiger Leitfaden unter **[Tooling → Testen](/de/docs/tooling/testing)**;
PBT-Vertiefung unter **[Tooling → Eigenschaftsbasiertes Testen](/de/docs/tooling/property-testing)**.

## Kompilierung der Standardbibliothek {#standard-library-compilation}

Um während der Entwicklung einzelne Module zu prüfen, übergeben Sie deren qualifizierte Dateimodulnamen. Der Compiler löst Importe gegen den vollständigen zielspezifischen Quellbaum auf und typprüft die Rümpfe der benannten Module.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

Standardmäßig verwendet die Prüfung die Host-Plattform. Verwenden Sie `--target`, um die durch `@cfg` aktivierten Deklarationen und Funktionsrümpfe für eine andere Plattform auszuwählen. So können Sie beispielsweise Linux-Quellen unter macOS prüfen.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

Ein vom Ziel ausgeschlossenes Modul besteht die Prüfung nicht. Quellprüfungen veröffentlichen kein Archiv und führen keinen Zielcode aus.

Um jedes Modul zu prüfen und das Archiv sowie dessen Metadaten zu erzeugen, führen Sie den vollständigen Build aus.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` begrenzt die Anzahl unabhängiger Worker für die Quellzulassung.
Verwenden Sie `1` für eine sequenzielle Zulassung; lassen Sie die Option weg, um den
Standardwert des Compilers für verfügbare Parallelität zu nutzen. Null und nicht-ganzzahlige Werte werden abgelehnt.
Das Worker-Budget parallelisiert nicht jede Kompilierungsphase. Jeder Worker
besitzt seinen eigenen Inferenzzustand, während Deklarationen über einen unveränderlichen
Projekt-Snapshot geteilt werden. Quelldiagnosen behalten ihre ursprüngliche Reihenfolge bei und verweisen
auf Dateien im ausgewählten Quellbaum. Wenn eine Methode fehlschlägt, prüft der Compiler
weiterhin die übrigen aktiven Methoden derselben Implementierung.
Jede Diagnose verweist auf die Methode, die sie verursacht hat.

Wenn mehrere Module denselben zugehörigen Quellbereich melden, listet die
Fehlerzusammenfassung dessen Datei, Zeile, den Diagnosecode (sofern verfügbar) und die
Anzahl der betroffenen Module auf. Beispielsweise können mehrere Feldzugriffsfehler
auf dieselbe Sichtbarkeitsdeklaration zurückführen. Jeder einzelne Fehler benennt weiterhin
die Verwendung, die der Compiler abgelehnt hat.

Jeder Fehler bei der Quellzulassung verhindert die Veröffentlichung des Archivs. Ein erfolgreicher
Produktionsaufruf schreibt das Archiv, Typmetadaten, den Symbolgraphen und deren
Validierungsquittung. `--target`, sofern angegeben, muss mit dem Build-Ziel des
Archiv-Erzeugers übereinstimmen.

`Modules with unavailable operations` zählt eindeutige Quellmodule, in denen
der Compiler ein nicht verfügbares Intrinsic oder eine nicht verfügbare Meta-Funktion gefunden hat. Ein Archivmitglied
kann mehrere Quellmodule enthalten. Der Build kann das Archiv auch mit einer
Anzahl ungleich null veröffentlichen. Das Erreichen einer gemeldeten Operation löst eine Panic aus.

Mit `--verbose` schreibt `verum stdlib precompile` nach der Veröffentlichung eine Berichtszeile
auf die Standardfehlerausgabe. Entfernen Sie das Präfix `[stdlib-unavailable] ` einschließlich
des nachfolgenden Leerzeichens und parsen Sie den Rest der Zeile als JSON. Das Feld
`affected_modules` gibt die obige Anzahl an. Jeder Eintrag in `operations`
identifiziert das Quell-`module`, den nullbasierten Byte-`offset` in dessen Quelldatei,
die umschließende `function` (oder `<top-level>`) sowie die `operation`.
Ein leeres Array bedeutet, dass der Compiler in diesem Build keine solchen Stellen gefunden hat.
Führen Sie das Projekt aus, um die von ihm genutzten Codepfade zu prüfen.

Wenn Sie die Rust-Toolchain bauen, setzen Sie `VERUM_PRECOMPILE_THREADS` auf dieselbe
positive Worker-Anzahl, um die automatische Stdlib-Kompilierung zu steuern. Diese Scheduling-Einstellung
macht weder ein veraltetes Archiv gültig noch deaktiviert sie semantische Prüfungen.

## Architekturabfragen & Stufen-Identität {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # was darf dieser Code tun?
verum diff-tiers FILE [--json]        # stimmen beide Stufen darin überein?
```

**`verum arch query`** beantwortet die maschinenlesbare Frage der
Inferenz-zuerst-Disziplin von ATS-V-2: die *inferierte*
Fähigkeitsoberfläche des Moduls (zeilenpolymorph gelöst und transitiv — das `Network` einer Hilfsfunktion
erreicht die Moduloberfläche über den Aufrufgraphen, und eingebundene (`mount`)
Aufrufziele werden über Modulgrenzen hinweg aufgelöst), den `@arch_module`-*Pin*,
sofern deklariert, sowie die zweiseitige Bewertung zwischen beiden —
**Eskalationen** (Code überschreitet den Pin) und **tote Rechte** (gepinnt, aber
nie ausgeübt). Zusammenfassungen pro Funktion tragen ihre offenen Zeilenvariablen
(benannte fähigkeitstragende Parameter), und unaufgelöste lokale
Aufrufe werden *offengelegt, niemals erraten*. `--json` gibt das nur anhängbare
Maschinenschema aus, das Coding-Agenten im Zyklus Frage → Patch → Diff
verarbeiten; jedes Atom trägt seine Herkunft (`computed`, oder die Zitationsquelle
für externe Pins und `@max_shape`-Deklarationen von Protokollen).

**`verum diff-tiers`** führt das Programm zweimal aus. Verwenden Sie dieselben Eingaben und isolieren Sie Schreibzugriffe. Nur wenn beide Ausführungswege bestätigt sind, beide Prozesse mit `0` enden und `stdout` bytegenau übereinstimmt, lautet das Ergebnis `identical`. Andernfalls meldet der Befehl `DIVERGENT` und endet mit `3`. Der Bericht von `--json` enthält den Grund in `reason` und den Ausführungsweg jedes Laufs in `route`. Bei abweichender Ausgabe nennt er die erste betroffene Zeile und den Byteversatz.

## Binär-Shape-Manifeste {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # was beansprucht diese Binärdatei zu tun?
```

Jede AOT-Binärdatei bettet ein **Shape-Manifest** ein: einen mit Magic-Kennung versehenen JSON-Block,
der die Schemaversion, die erstellende Toolchain und die
Fähigkeitsoberfläche des Programms (gepinnt und inferiert) gemäß dem Urteil des Compilers
enthält. `verum inspect` liest es **ohne den Compiler** aus —
aus jeder Verum-Binärdatei, überall — sodass ein bereitgestelltes Artefakt noch Jahre nach
seinem Build beantworten kann: „Was darfst du tun?“. Eine Nicht-Verum-Binärdatei wird
mit einer Diagnose abgewiesen (Exit 1) und niemals erraten.

## Verifikation & Analyse {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` betreibt zwei zusammenarbeitende Engines: einen schnellen Textscan-Pfad
(20 Regeln — Rust-Ismen, fehlende Kontextdeklarationen, CBGR-Hot-Paths, …)
und einen AST-gestützten Pfad (Regeln für Verfeinerungstypen und weitere Verum-spezifische
Regeln, deren Nachweis strukturell ist). Siehe **[Referenz →
Lint-Regeln](/de/docs/reference/lint-rules)** für den integrierten Regelsatz,
**[Architektur → Lint-Engine](/de/docs/architecture/lint-engine)**
für das Design sowie **[Kochbuch → Linter-Rezepte](/de/docs/cookbook/linter-recipes)**
für Pre-Commit- / CI- / Migrationsrezepte.

Verifikationsmodi werden auf Strategien abgebildet, die in **[Verifikation →
Graduelle Verifikation](/de/docs/verification/gradual-verification)** dokumentiert sind.

### Audit-Unterbefehle — `verum audit` {#audit-subcommands}

`verum audit` ist das projektweite Werkzeug für Vertrauensgrenzen. Es stellt
**52 Gates** (51 einzelne Gates in neun Bändern zuzüglich des Aggregators `--bundle`)
sowie Gate-Modifikatoren (`--no-coord`, `--docker`, `--backend` und `--strict`) bereit.
Jedes Gate gibt sowohl menschenlesbare als auch strukturierte JSON-Ausgaben
(unter `target/audit-reports/*.json`) aus; das JSON ist per `schema_version`
für die Archivierung fixiert. Für die Prädikat-Formalisierung siehe
[Verifikation → Korrektheits-Gates](../verification/soundness-gates.md);
für den Arbeitsablauf siehe
[ATS-V → Audit-Protokoll](../architecture-types/audit-protocol.md).

#### Kernel-Korrektheits-Band (13 Gates) {#kernel-soundness-band-13-gates}

| Flag | Prüft |
|------|----------|
| `--kernel-rules` | Die Liste der Inferenzregeln der vertrauenswürdigen Basis (eine Zeile pro Regel mit Zitation) |
| `--kernel-recheck` | Prüft jedes Theorem im Projekt erneut gegen die vertrauenswürdige Basis |
| `--kernel-soundness` | Prüft das abstrakte Regelinventar und erzeugt Lean- und Coq-Schemadateien. Der Bericht listet nicht unterstützte Operationen und fehlende Modellurteile auf. Externe Werkzeugausführung und Rust-Korrespondenz verfügen über getrennte Nachweise. |
| `--trust-extension-report` | Listet für jede Regel Schemastatus, ungeprüfte Framework-Referenz, explizite Zulassung, ausführbare Zurückweisung oder fehlendes Modellurteil auf. [Framework-Axiome](/de/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Führt Lean, Coq und Isabelle auf ihren jeweiligen Exporten aus. Lean und Coq prüfen die unterstützten Regelschemata. Isabelle deckt das strukturelle Fragment ab. Das Ergebnis `SchemaElaborated` bedeutet, dass das Werkzeug sein generiertes Schema akzeptiert hat. `--backend` wählt den Beweiser und `--strict` verlangt, dass jeder ausgewählte Beweiser verfügbar ist. [Verifikation durch externe Beweiser](/de/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Führt die kanonische Zertifikatsbatterie durch Rust und die ausführbare Lean-Datei aus und vergleicht Akzeptanz-/Ablehnungsentscheidungen für jede Eingabe. [Differentieller Lean-Checker](/de/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | Das selbstgehostete Verum-Manifest von kernel_v0 im Vergleich zum Dateisystem |
| `--kernel-intrinsics` | Kernel-Intrinsic-Registry — jeder `kernel_*`-Dispatch-Eintrag |
| `--kernel-discharged-axioms` | Inventar der Intrinsic-Nachweise; `structural_only`, null Beweisentlastungen, ungleich null bei ungeprüften Verpflichtungen |
| `--differential-kernel` | N-Wege-Übereinstimmungs-Gate über die kanonische 24-Zertifikate-Batterie. Führt jedes Zertifikat durch die Standard-Kernel-Registry aus — Slot A (bidirektional + WHNF), Slot B (Normalisation by Evaluation mit Closures + level-indiziertem Quote), Slot C (manifestgesteuerter Meta-Korrektheits-Verifikator) — und prüft einstimmiges Akzeptieren/Ablehnen. Ergänzend zu `--differential-lean-checker`: Jenes Gate vergleicht den Kernel der vertrauenswürdigen Basis sprachübergreifend mit einer unabhängigen Lean-Neuimplementierung; dieses Gate vergleicht drei strukturell unterschiedliche Algorithmen innerhalb desselben Prozesses auf derselben Batterie. Siehe [Drei-Kernel-Differential](/de/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Eigenschaftsbasiertes Mutations-Fuzzing über den Seed-Bestand der kanonischen Batterie. Jede Iteration wählt einen Seed, zieht eine Mutationskette (Länge 1–3 aus einer 11-Varianten-Grammatik — Universum-Lifts, Subterm-Tausche, Binder-Domänen-Umschreibungen, Applikations-Injektionen, Substitutionen freier Variablen), wendet sie an und lässt den Mutanten durch die Standard-Kernel-Registry laufen (Slot A / B / C). Abweichungen werden automatisch durch gierige Entfernung einzelner Elemente auf einen minimalen Fehlerfall geschrumpft. Der Audit-Bericht enthält Trefferzahlen pro Mutation + Trefferzahlen pro Seed + Verteilung der Kettenlängen, sodass Sampling-Bias bei bestandenem Gate sichtbar bleibt. Siehe [Eigenschafts-Fuzzing](/de/docs/architecture/property-fuzz). |
| `--reflection-tower` | Deklarierte Footprints und endliche Reflexionsstichproben; strukturelle Diagnosen, keine Theorembeweise |
| `--codegen-attestation` | Kernel-Entlastungsstatus der Codegenerierung pro Pass |

#### ATS-V-Band (Architekturtypen, 6 Gates) {#ats-v-architectural-types-band-6-gates}

| Flag | Prüft |
|------|----------|
| `--arch-discharges` | Den 46-Muster-Katalog für Anti-Pattern (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Annotationsdichte + Bericht über fehlende Shapes |
| `--arch-corpus` | Bestandsaufnahme annotierter Cogs pro Lebenszyklus |
| `--counterfactual` | Zerstörungsfreie Szenariobatterie über Shapes |
| `--adjunctions` | Erkennung architektonischer Adjunktionen (4 kanonische Paare) |
| `--yoneda` | Yoneda-Äquivalenzprüfer gemäß ATS-V-Spezifikation §20.7 |

#### Framework- & Zitationsband (10 Gates) {#framework-citation-band-10-gates}

| Flag | Prüft |
|------|----------|
| `--framework-axioms` | jede `@framework(name, "citation")`-Markierung, gruppiert |
| `--framework-conflicts` | bekannte inkompatible Framework-Paare |
| `--framework-soundness` | K-FwAx-Klassifizierung pro Axiom (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | Inventar der Grundlagenprofile nach Cog |
| `--accessibility` | `enact` / `EpsilonOf` ohne `@accessibility(λ)` |
| `--soundness-iou` | Listet ungelöste Regeln nach Kategorie auf und unterscheidet explizite Zulassungen, ungeprüfte Referenzen, nicht unterstützte Operationen sowie native Prüfungen außerhalb des Modells. |
| `--dependent-theorems <axiom>` | Apply-Graph-Walker für nachgelagerte Auswirkungen |
| `--apply-graph` | Abhängigkeitsauflösung und Inventar ungeprüfter Theoreme; Auflösung beweist keine Anwendungen |
| `--bridge-discharge` | Durchläuft Aufrufe von `apply kernel_*_strict(args)` in Beweisrümpfen und wiederholt Aufrufe mit Literalargumenten über `verum_kernel::dispatch_intrinsic` |
| `--bridge-admits` | Brücken-Markierungs-Zulassungen (`admits`) + deren Zitations-IOUs |

#### Hygiene- & Kohärenzband (7 Gates) {#hygiene-coherence-band-7-gates}

| Flag | Prüft |
|------|----------|
| `--hygiene` | Klassifizierung selbstreferenzieller Oberflächenformen (Faktorisierungsbericht) |
| `--hygiene-strict` | lehnt rohes `self` in freien Funktionen ab (CI-Gate) |
| `--coord` | MSFS-Koordinate `(Framework, ν, τ)` pro Theorem (Nur-Koordinaten-Modus, überspringt das Abhängigkeitsaudit) |
| `--coord-consistency` | Supremum-Gate zitierter Koordinaten pro Theorem |
| `--coherent` | `@verify(coherent*)`-Status `α-cert ⟺ ε-cert` pro Theorem |
| `--epsilon` | jede `@enact(epsilon = …)`-Markierung, gruppiert nach ε-Primitiv |
| `--proof-honesty` | Formklassifizierung des Beweisrumpfs pro Theorem |

#### Formatübergreifendes & Export-Band (3 Gates) {#cross-format-export-band-3-gates}

| Flag | Prüft |
|------|----------|
| `--round-trip` | 108.T-Round-Trip-Status pro Theorem (Decidable / SemiDecidable / Undecidable) |
| `--cross-format` | formatübergreifende Abdeckungsmatrix (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | OWL-2-Unterklassenabschluss + Zyklen- / Disjunktheitsverletzungen |

#### Mechanisierungs- & Abdeckungsband (6 Gates) {#mechanisation-coverage-band-6-gates}

| Flag | Prüft |
|------|----------|
| `--htt-roadmap` | Mechanisierungs-Abdeckungsstatus von Luries HTT |
| `--ar-roadmap` | Mechanisierungs-Abdeckungsstatus von Adámek-Rosický |
| `--manifest-coverage` | Prüft jedes Manifestfeld in `verum.toml` und meldet dessen Verdrahtungsstatus im Compiler (`load-bearing` / `partial` / `forward-looking`) |
| `--mls-coverage` | Prüft die Multi-Level-Security-Abdeckung über `.vr`-Quellen hinweg (`@declassify`-Grenzen, klassifizierte Funktionen und Parameter sowie Senken-Kontext-Konsumenten) |
| `--verify-ladder` | Aufzählung der Verifikationsstrategie-Leiter pro Cog |
| `--ladder-monotonicity` | Prüfung der ν-Ordinal-Monotonie auf der Verifikationsleiter |

#### Tooling-Band (2 Gates) {#tooling-band-2-gates}

| Flag | Prüft |
|------|----------|
| `--proof-term-library` | Inventar kanonischer Beweisterm-Beispiele |
| `--signatures` | Audit der Signaturen für formatübergreifenden Round-Trip |

#### Gate-Modifikator-Flags {#gate-modifier-flags}

Diese Flags modifizieren einen bestimmten Audit-Modus, statt als eigenständige Audit-Gates zu fungieren:

| Flag | Modifiziert | Wirkung |
|------|----------|--------|
| `--no-coord` | Reines `verum audit` | Überspringt den standardmäßig aktiven Koordinaten-Durchlauf pro Theorem, den `verum audit` ohne Parameter neben dem Abhängigkeitsaudit ausführt; wird ignoriert, wenn ein spezifisches Audit-Gate-Flag gesetzt ist. |
| `--docker` | `--cross-format-roundtrip` | Führt fremde Beweiswerkzeuge in Container-Images statt über `PATH`-Binärdateien des Hosts aus (entspricht `VERUM_FOREIGN_TOOL_BACKEND=docker`). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Wählt aus, welche Beweiser-Backends aufgerufen werden (wiederholbar; Standard `all`). |
| `--strict` | `--external-prover-replay` | Lässt das Gate sowohl bei nicht verfügbaren Beweisern als auch bei harten Fehlern fehlschlagen. |

#### Vorkompilierte Stdlib & Registry-Band (4 Gates) {#precompiled-stdlib-registry-band-4-gates}

| Flag | Prüft |
|------|----------|
| `--stdlib-layers` | Schichtklassifizierung (Runtime / Proof / Meta) über das eingebettete Stdlib-Archiv |
| `--proof-archive` | Dekodiert die `theorems`-Tabelle des eingebetteten Archivs und prüft jede Entlastungsquittung erneut |
| `--cross-format-roundtrip` | Coq-/Lean-4-Export pro Theorem sowie Round-Trip-Prüfung mit externen Werkzeugen |
| `--attribute-registry` | Exportiert jedes vom Compiler erkannte Attribut mit seinen Zielen und seiner Stelligkeit |

#### Domänenspezifisches Dispatcher-Band {#domain-specific-dispatcher-band}

Fokussierte Dispatcher leiten bestimmte Prädikatformen über die bestehende Capability-Router-Infrastruktur weiter (ohne neue FFI-Oberfläche) und erzeugen strukturierte Ergebnisse, die auf Verifikationsurteile abgebildet werden. Diese Dispatcher laufen automatisch und nicht hinter einem separaten CLI-Flag von `verum audit` (es gibt keine Option `--count-o-dispatch` in `verum audit`):

| Dispatcher | Leitet weiter |
|------------|---------------|
| `verum_smt::count_o_dispatch` | OWL-2-Prädikate `count_o_unbounded` innerhalb verfeinerungsbegrenzter Kontexte → SMT Finite Model Finding (siehe [Verifikation → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Aggregator (1 Gate) {#aggregator-1-gate}

| Flag | Prüft |
|------|----------|
| `--bundle` | Aggregiert die konfigurierten Audits; eine Zusammenfassung ist kein Zertifikat für jedes Korpus-Theorem |

`--format plain` (Standard) erzeugt menschenlesbare Ausgabe. `--format json`
gibt ein stabiles maschinenlesbares Schema aus, das für CI-Dashboards
und die Archivierung unter `audit-reports/*.json` geeignet ist. Jeder Unterbefehl kann
einzeln übergeben werden (z. B. `verum audit --framework-axioms`); prüfen Sie den Bundle-Bericht
auf die tatsächlich einbezogenen Gates.

Die Proof-Gates für Intrinsics, Reflexion und den Apply-Graph melden strukturelle
Nachweise getrennt vom Beweisstatus. Sie geben einen Wert ungleich null zurück, wenn ungeprüfte
Verpflichtungen verbleiben. Weder eine positive Diagnose noch ein Literaturverweis
liefert einen nativen Beweisterm. Siehe [Proof-Honesty-Audit](../verification/proof-honesty.md).

### Verifikations-Profiling & Budgets — `verum verify` {#verification-profiling--budgets}

Die Voreinstellung ist `--mode proof`. Mit `thorough` oder `certified` wählen Sie die entsprechende Strategie. Bei einzelnen Dateien führen auch `compare`, `cubical` und `dependent` zur Beweisprüfung. Im Projektmodus `runtime` werden die Dateien ohne Vertragsbeweise geprüft. Dateiberichte und Exitcodes finden Sie im [Leitfaden zur Verifikation](../verification/cli-workflow.md).

| Flag | Zweck |
|------|---------|
| `--profile` | Zeigt die Dauer von Analyse, Beweisvorbereitung und Verifikation an. |
| `--profile-obligation` | Aktiviert `--profile` und zeigt bis zu zehn der zeitaufwendigsten Prüfungen an, auch fehlgeschlagene Versuche. |
| `--budget DURATION` | Legt das Projektbudget fest (`120s`, `2m`, `1h` oder eine Zahl in Sekunden). Bei Angabe von `FILE` warnt die CLI und ignoriert das Budget. Bei einer Projektprüfung mit `--mode runtime` ohne Vergleich gibt die CLI Klartext aus und ignoriert `--budget` und `--export`. |
| `--export PATH` | Aktiviert `--profile` und speichert einen JSON-Bericht. Verwenden Sie für eine einzelne Datei `verum verify src/main.vr --export report.json`. Im Projektbericht steht das Ergebnis jeder Datei in `files[].status`. Die Beweisstrategie steht in `mode`. Hat `mode` den Wert `compare`, steht die Strategie in `comparison_strategy`. |
| `--distributed-cache URL` | Gemeinsamer S3- / Redis-Beweiscache (z. B. `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | Wählt ein Projektprofil aus `[verify.profiles]` in der `verum.toml` aus. |
| `--diff GIT_REF` | Die mit `--diff` ermittelte Liste geänderter Dateien garantiert keine Beschränkung der Prüfung auf diese Dateien. Geben Sie für eine isolierte Prüfung einen Dateipfad an. |
| `--dump-smt DIR` | Schreibt jede SMT-LIB-Anfrage nach `DIR/<function>-<idx>.smt2`. |
| `--check-smt-formula FILE` | Sendet eine rohe `.smt2`-Datei an den konfigurierten Solver; gibt `sat/unsat/unknown` aus. Ignoriert das `FILE`-Argument. |
| `--solver-protocol` | Protokolliert jedes Senden/Empfangen des Solvers auf stderr mit Präfix `[→]` / `[←]`. |
| `--lsp-mode` | `--lsp-mode` oder `VERUM_LSP_MODE` gibt pro Zeile eine JSON-Diagnose aus. `--export` und die üblichen Exitcodes gelten weiterhin. |
| `--interactive-tactic` | Öffnet dieselbe Projektsitzung wie `--interactive`. Lassen Sie `FILE` weg. |
| `--smt-proof-preference FORMAT` | Validiert das Format (Standard `verum-native`, alternativ `canonical` oder `alethe`). Erzeugt kein Zertifikat. |
| `--closure-cache` | Bei Projekten fordert `--closure-cache` die Zwischenspeicherung von Theoremergebnissen an. `--closure-cache-root PATH` legt zusätzlich das Verzeichnis fest. Vergleichen Sie dieselben [Eingaben](../tooling/incremental-cache.md) und prüfen Sie die Cache-Treffer, bevor Sie eine Beschleunigung auf den Cache zurückführen. |
| `--closure-cache-root PATH` | Wählt das Verzeichnis für den Theorem-Cache des Projekts und impliziert `--closure-cache`. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) ruft den Strategiedispatcher für das Projekt separat auf. In `theorems[].verdict` kennzeichnen `open` und `timeout` einen Fehler. `dispatch_pending` ist für `thorough` und `certified` ein Fehler, sonst ein Hinweis. Nur `closed` kennzeichnet eine abgeschlossene Beweispflicht. Ein ausstehender Satz zählt einmal für `pending_strict`, wenn mindestens eine deklarierte Strategie `thorough` oder `certified` ist. In `totals` enthält `dispatch_pending` auch `pending_strict`. Ein positiver Wert von `hard_failures` ergibt Exitcode `105`. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | Ausgabeformat für `--ladder`. JSON ist für die Verarbeitung durch CI / IDE geeignet. |

Manifest-Entsprechungen in `[verify]`: `total_budget`, `slow_threshold`,
`distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`,
`profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`.
CLI-Flags überschreiben stets das Manifest.

## Taktikkatalog {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Legt den kanonischen 15-Kombinatoren-Katalog + 12 algebraische Gesetze offen.
Wird von der IDE-Vervollständigung, dem Dokumentationsgenerator und dem CI-Shape-Pinning genutzt.
Vollständiger Leitfaden unter **[Tooling → Taktikkatalog](/de/docs/tooling/tactic-catalogue)**.

## Beweisentwurf {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Gerankte Taktikvorschläge für den nächsten Schritt eines fokussierten Beweiszustands.
Steuert LSP- / REPL-Hover-Panels.
Vollständiger Leitfaden unter **[Tooling → Beweisentwurf](/de/docs/tooling/proof-drafting)**.

## Beweisreparatur {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Wobei `<K>` eines der folgenden ist: `refine-depth`, `positivity`, `universe`,
`fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`,
`apply-mismatch`, `tactic-open`.

Strukturierte Engine für Reparaturvorschläge bei typisierten Beweis- / Kernel-Fehlern.
Vollständiger Leitfaden unter **[Tooling → Beweisreparatur](/de/docs/tooling/proof-repair)**.

## Inkrementeller Closure-Hash-Cache {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Inspektions- / Steuerungsoberfläche für den Closure-Hash-Cache pro Theorem
(`target/.verum_cache/closure-hashes/`). Das Flag `verum verify
--closure-cache` ist der Produktiv-Leser/-Schreiber; dieser
Unterbefehl dient der Ad-hoc-Inspektion und CI-Skripten. Vollständiger Leitfaden unter
**[Tooling → Inkrementeller Cache](/de/docs/tooling/incremental-cache)**.

## Theorem-Import aus Fremdsystemen {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Liest eine Coq- / Lean-4- / Mizar- / Isabelle-Quelldatei und erzeugt ein
Verum-`.vr`-Skelett mit einer `proof by axiom;`-zugelassenen Deklaration
pro importiertem Theorem, zurückverfolgt auf die Quelle mittels
`@framework(<system>, "<source>:<line>")`. Beachten Sie, dass `verum export`
derzeit fremde Beweisziele (`coq`, `lean`, `dedukti`, `agda`, `metamath`)
ablehnt; siehe **[Tooling → Import aus Fremdsystemen](/de/docs/tooling/foreign-import)**
für den vollständigen Ablauf und den Hinweis zum `axiom`-Skelett.

## LLM-Taktikprotokoll {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

Fail-closed LLM-Beweisvorschlagsdienst im LCF-Stil. Ein LLM darf
Taktiksequenzen für ein fokussiertes Ziel vorschlagen, aber der Kernel prüft jeden
Schritt erneut vor der Übernahme — jede Ablehnung verwirft den Vorschlag.
Jeder Aufruf wird in einem nur anhängbaren Audit-Trail erfasst, indiziert
über Modell-ID + Prompt-Hash + Completion-Hash, sodass der Beweis aus dem
Protokoll reproduzierbar bleibt. Vollständiger Leitfaden unter **[Tooling → LLM-Taktikprotokoll](/de/docs/tooling/llm-tactic)**.

## Beweis-REPL {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Nicht-interaktiver Batch-Treiber für die Zustandsmaschine der Beweis-REPL.
Taktiken anwenden, mit `undo` / `redo` navigieren, Hinweise anfordern und
den Beweisbaum als Graphviz-DOT ausgeben — alles aus der Shell, mit
vollständigem Kernel-Feedback bei jedem Schritt. Exit-Code ungleich null bei jeder
Kernel-Ablehnung (CI-freundlich). Vollständiger Leitfaden unter **[Tooling →
Beweis-REPL](/de/docs/tooling/proof-repl)**.

## Cog-Distributionsregistry {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

Diese Befehle pflegen einen lokalen Katalog von JSON-Verifikationsmanifesten.
`publish` und `verify` berechnen den Ketten-Hash aus den im Umschlag gespeicherten
Hash-Zeichenketten neu. Sie hashen keine Quelldateien oder Build-Ausgaben, authentifizieren
keine Attestierungen und begründen keine Reproduzierbarkeit.

Bei vorhandenem Namen und vorhandener Version wird ein abweichender gespeicherter Ketten-Hash abgelehnt.
Derselbe Ketten-Hash wird als No-op akzeptiert und lässt das gespeicherte Manifest
unverändert, selbst wenn übermittelte Beschreibung, Tags oder Attestierungen abweichen.
`consensus` vergleicht gespeicherte Ketten-Hashes über Dateisystem-Wurzeln hinweg.

Siehe die [lokale Cog-Manifest-Registry](/de/docs/tooling/cog-registry) für diese
Befehle und ihre Grenzen. Die Veröffentlichung von Quellarchiven nutzt den separaten
[Cog-Paket-Workflow](/de/docs/tooling/cog-packages).

## SMT-Zertifikats-Replay {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

SMT-Zertifikatsinspektion und Adapterberichte. Der reine Kernel-Adapter prüft
Integrität und Struktur; er begründet keine logische Gültigkeit und entfernt Solver nicht
aus der vertrauenswürdigen Rechnerbasis. Externe Inferenz-Replay-Adapter werden nicht
unterstützt. Beide Replay-Befehle geben ihre Berichte aus und schlagen fehl, wenn Beweisautorität
fehlt, einschließlich Gegenprüfungen ohne `--require-consensus`. Siehe
[SMT-Zertifikatsinspektion](/de/docs/tooling/cert-replay) für Ergebnisbedeutungen und Grenzen.

## Kontinuierliches Benchmarking {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Direkte Vergleichsoberfläche gegenüber Coq / Lean4 / Isabelle / Agda
über neun kanonische Metriken (Kernel-LOC, Kompilierungsgeschwindigkeit,
Speicherspitze, Abdeckung des formatübergreifenden Exports, Abdeckung der Taktikbibliothek,
Diversifikation des Vertrauens, LLM-Taktik-Akzeptanz usw.).
Die Markdown-Ausgabe hebt die führende Zelle jeder Metrik hervor.
Vollständiger Leitfaden unter **[Tooling → Kontinuierliches Benchmarking](/de/docs/tooling/benchmarking)**.

## Auto-Paper-Dokumentation {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Durchläuft jede `theorem`-, `lemma`-, `corollary`- und `axiom`-Deklaration
im Projekt (oder nur `public`-Deklarationen, wenn `--public` übergeben wird)
und rendert Markdown / LaTeX / HTML direkt aus dem Korpus. Beseitigt das
Problem doppelter Quellen (`paper.tex` + Verum-Korpus): Der Korpus IST der
Paper-Entwurf. Vollständiger Leitfaden unter
**[Tooling → Auto-Paper-Generator](/de/docs/tooling/auto-paper)**.

## Profiling — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

Der erste Befehl misst die Zeit einer Prüfung des aktuellen Cogs. Der zweite prüft eine
Datei und speichert denselben Bericht, den er ausgibt. Der letzte beschränkt das statische
Kostenmodell auf die benannte Funktion. Ein Projektbericht qualifiziert Funktionsnamen
mit ihren Modulen, sodass zwei Funktionen gleichen Namens
unterscheidbar bleiben.

Verwenden Sie Compiler-Laufzeiten, um langsame Prüfungen zu untersuchen. Nutzen Sie das CBGR-Modell,
um Referenzen zu inspizieren und auszuwählen, was gebenchmarkt werden soll. Laufzeitausführung und
Beweisverifikation besitzen eigene Messungen.

## Dokumentation & Diagnose {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # z. B. verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # Verifikations-Backends
verum smt-stats [--json] [--reset]     # Routing-Telemetrie der letzten Sitzung
```

`verum explain` nimmt den Code exakt so entgegen, wie ihn die Diagnose ausgibt — das
`E400` in `error<E400>: type mismatch`. Das führende `E` ist optional, sodass
`verum explain 400` ebenfalls funktioniert. Codes gliedern sich nach Fehlerursache in Bänder:

| Band | Bedeutung | Beispiel |
|------|-----------|----------|
| `E0xx` | Parsen | `E001` unerwartetes Token |
| `E1xx` | Namensauflösung | `E100` undefinierte Variable, `E102` falsche Stelligkeit |
| `E2xx` | Module | `E201` zirkulärer Import |
| `E3xx` | Speicher und Lebensdauern | `E305` nicht initialisierter Wert, `E310` Verwendung nach Move |
| `E4xx` | Typen | `E400` Typinkompatibilität, `E404` unbekanntes Mitglied, nicht aufgelöster Typ oder fehlende Protokoll-Implementierung |
| `E5xx` | Verifikation | `E502` Verfeinerungsprädikat falsch |
| `E6xx` | Kontexte | `E600` Kontext nicht bereitgestellt |
| `E8xx` | FFI | `E800` Konvention für Fremdaufruf |
| `E9xx` | Intern | `E900` interner Compilerfehler |

Führen Sie `verum explain E404` aus, um zu sehen, wie ein Record-Feld korrigiert und wie
einer leeren Liste ein Elementtyp gegeben wird. Bei einem falsch geschriebenen Record-Feld
verweist die Diagnose auf das Label. Der Compiler berücksichtigt sichtbare Felder auf dem
gewählten Typ und lässt den Änderungsvorschlag weg, wenn mehrere Namen gleich nah sind.

Wenn Sie einen Entwurf über die Standardeingabe mit `--stdin-filepath` ausführen, zeigt die
Diagnose den Text, den der Compiler geprüft hat. Die Datei auf der Festplatte bleibt
unverändert. Wenn sich eine Stelle auf mehrere verschiedene Revisionen in
derselben Sitzung beziehen könnte, gibt der Compiler die Stelle ohne Quellausschnitt aus.

Eine fehlgeschlagene Projektprüfung gibt eine Zusammenfassung aus. Zwei Fehler auf verschiedenen Zeilen
behalten dennoch getrennte Stellen, selbst wenn ihre Meldungen übereinstimmen.

Eine Meldung wie `source dependencies changed while loading` benennt eine
Deklaration, deren frühere Typprüfung von einer anderen Modul-Registry
abhing. Suchen Sie in der Meldung nach der geänderten Suche, dem Modulalias oder dem Katalog.
Eine widersprüchliche Deklaration bedeutet, dass zwei Definitionen unter
einem qualifizierten Namen vorgelegt wurden. Kollidierende aufrufbare
Deklarationen melden sowohl unter `--interp` (Stufe 0) als auch unter `--aot`
(Stufe 1) beide physischen Quellpositionen `file:line:column` in der
menschenlesbaren (`pretty`) wie auch in der strukturierten (`--format json`)
Diagnoseausgabe und nennen den kollidierenden Namen einmal, ohne interne
Funktionskennungen preiszugeben. Der Compiler weigert sich, eines der
inkonsistenten Ergebnisse wiederzuverwenden. Tritt dies in einem sauberen
Projekt auf, fügen Sie Importe, Ziel, CLI-Version und genaue Diagnose dem
Fehlerbericht bei.

Behalten Sie führende Nullen bei. `verum explain E0801` erläutert einen Fehler bei der
Spezialisierung generischen Codes für einen nativen Build. Prüfen Sie die erste Meldung auf den
konkreten Typ und jedes erforderliche Protokoll. Meldet sie einen ungültigen Bytecode-Bereich,
bauen Sie die betroffene Bibliothek mit dem aktuellen Compiler neu. `E801` verweist
auf einen ABI-Konflikt und `E613` benennt eine nicht deklarierte Kontextanforderung.

Schlägt die native Kompilierung beim Prüfen eines Laufzeittyps oder beim Droppen eines
Wertes fehl, kann die Meldung eine Funktion, eine VBC-Instruktion und ein
Register benennen. Der Instruktionsindex beginnt bei null innerhalb dieser Funktion. Beispielsweise
prüft `IsType` die Identität eines Wertes zur Laufzeit. Eine fehlende
Identität bedeutet, dass der Compiler nicht bestimmen konnte, wie diese Prüfung auf dem Ziel
auszuführen ist. Fügen Sie die vollständige Meldung und das Ziel Ihrem Bericht bei.
Verwenden Sie die Quellstelle zur Navigation, sofern eine verfügbar ist.

Bei einem typisierten Callback identifiziert `CallClosureTyped` die Aufrufstelle und das
Register, das den Callback hält. Hat der Compiler für diesen Aufruf eine bestimmte Funktion
ausgewählt, kann die Meldung sie auch als Erzeuger benennen. Eine nicht aufgelöste
Signatur bedeutet, dass der Compiler den vollständigen Typ des Callbacks für nativen Code
nicht ermitteln konnte. Fügen Sie bei der Meldung dieses Fehlers die Callback-Deklaration
und die an der Aufrufstelle verwendeten Typen bei.

## Absturzberichte {#crash-reports}

Die Toolchain erfasst Panics und fatale Signale in strukturierten Berichten
unter `~/.verum/crashes/`. Siehe
**[Tooling → Absturzdiagnose](/de/docs/tooling/diagnostics)** für den
vollständigen Arbeitsablauf; die Befehle selbst lauten:

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Interaktiv {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (Alias `verum playground`) verwendet standardmäßig
`--host 127.0.0.1` und `--port 0` (ephemerer Port). Für das Hosting auf
entfernten Knoten, im LAN/VPN oder hinter einem HTTPS-Reverse-Proxy konfigurieren
Sie `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin`
(`VERUM_STUDIO_PUBLIC_ORIGIN`) und optional ein vorab geteiltes `--token`
(`VERUM_STUDIO_TOKEN`, mindestens 24 druckbare Zeichen ohne Leerzeichen). Eine
Bearer-Token-Authentifizierung ist immer erforderlich; terminieren Sie TLS über
einen HTTPS-Reverse-Proxy, WireGuard/Tailscale oder SSH-Portweiterleitung, wenn
Sie außerhalb von Loopback binden. Siehe
**[Verum Studio — Lokales und Remote-Node-Hosting](./studio.md#local-and-remote-node-hosting)**.

## Paketierung {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Cog-Vorkompilierung & Reproduzierbarkeit (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` kompiliert den Quellbaum eines lokalen Cogs (aus
`--cog-dir` oder der `Verum.toml` des aktuellen Verzeichnisses) in ein `.vbca`-Archiv
unter `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`, sofern mit
`--out` nichts anderes angegeben wird.

`verum cog reproduce` prüft, ob ein Referenz-`.vbca`-Archiv byte-identisch zur
lokalen Vorkompilierung seines Quelltexts ist. Der Befehl arbeitet in drei
Modi: mit einem lokalen Quellbaum (`--source-dir` + `--reference-vbca`),
einem lokalen Quell-Tarball (`--source-tar` + `--reference-vbca`) oder einer
Remote-Registry-Angabe (`<name>@<version> [--registry URL]`). Übergeben Sie
`--keep-workdir`, um das temporäre Build-Verzeichnis nach Abschluss des
Vergleichs beizubehalten.

## Arbeitsbereich {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Architektur-Typsystem (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

Diese Befehle bieten strukturierte maschinenlesbare Oberflächen für
Coding-Agenten neben einer menschenfreundlichen CLI-Ausgabe (Dual-Audience-Design):

| Unterbefehl | Was er offenlegt |
|---|---|
| `query`   | „Was darf der Code an diesem Pfad tun?“ — die inferierte Fähigkeitsoberfläche (zeilenpolymorph gelöst, transitiv), der `@arch_module`-Pin und das Urteil zwischen beiden. `--json` ist der nur anhängbare Maschinenvertrag. |
| `explain` | Strukturierte Architekturtyp-Informationen für ein Cog: `Shape` + Anti-Pattern-Verletzungen + Vorschläge. |
| `catalog` | Der Anti-Pattern-Katalog mit stabilen Codes `ATS-V-AP-NNN`. 46 Einträge (`ATS-V-AP-001`..`ATS-V-AP-046`). Äquivalent zu `verum audit --arch-discharges`, gefiltert auf die Katalogtabelle. |
| `check`   | ATS-V-Invarianten für eine `.vr`-Datei: parst sie, durchläuft jede Moduldeklaration, liest `@arch_module(...)`, wendet den Katalog an und meldet Verletzungen. Ein Modul ohne die Annotation besteht leer (vakuös). |

Für das Kernel-Inventar der Inferenzregeln verwenden Sie `verum audit --kernel-rules`.
Für den Katalog selbst siehe
**[Architektur als Typen → Anti-Pattern-Übersicht](/de/docs/architecture-types/anti-patterns)**.

## Kubische / HoTT-Primitive (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Inventar der typisierten kubischen / HoTT-Primitive (Path / Refl /
J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence + 7
weitere), die Berechnungsregel-Registry und der Face-Formula-Validator.
Architektonisches Fundament für grundlagenneutrale
kubische Typentheorie in Verum. Siehe
**[Tooling → Kubisch](/de/docs/tooling/cubical)**.

## Wissensbasis-Import (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

Gegenstück zu `verum export`. Liest ein externes Wissensbasis-Format
und erzeugt eine `.vr`-Datei mit den entsprechenden typisierten
Attributen. Unterstützt OWL 2 Functional-Style Syntax;
Round-Trip mit `verum export --to owl2-fs`.

Für den Theorem-Import aus Coq / Lean4 / Mizar / Isabelle siehe
`verum foreign-import` oben.

## Programmextraktion (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

Durchläuft das Projekt nach Deklarationen, die mit `@extract` /
`@extract_witness` / `@extract_contract` markiert sind, leitet jede an die
Programmextraktions-Pipeline am `ExtractTarget` des Attributs weiter
und gibt zielspezifische Dateien unter `<output>/<decl>.{vr,ml,lean,v}` aus.
Standard-Ausgabeverzeichnis ist `extracted/`. Siehe
**[Verifikation → Programmextraktion](/de/docs/verification/program-extraction)**.

## Beweisterm-Verifikation {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` verifiziert ein `.vproof`-JSON-Zertifikat
(`{ term, claimed_type, metadata }`) erneut über den portablen nativen
Prüfer (`proof_checker`). Gibt genau dann 0 zurück, wenn der Term den
beanspruchten Typ hat. Der Prüfer implementiert 17 Typisierungs- und
Konversionsregeln (`T-Var`..`T-Conv`, zuzüglich `T-Data`, `T-Construct`,
`T-Induct` und `T-Let`, die Π, Σ, Id, erststufige induktive Typen und
transparente lokale Definitionen mit Universumspolymorphie abdecken).
Übergeben Sie `--meta-mode` (entspricht `--meta-lift 1`) oder `--meta-lift N`,
um das Zertifikat mit jedem `Universe(n)` verschoben auf `Universe(n + N)`
erneut zu prüfen.

`elaborate-proof` durchläuft jedes `theorem`, `lemma` und `corollary` in
`<FILE>` und erzeugt eine `<theorem-name>.vproof`-Datei pro elaborierter
Deklaration in `<output-dir>` (Standard: `<source-dir>/elaborated/`). Die
Ausgabe kann von `check-proof` konsumiert werden. Ohne `--allow-empty`
endet ein Lauf, bei dem alles übersprungen wird und null Zertifikate entstehen,
mit einem Exit-Code ungleich null.

## Skriptmodus-Cache (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # Cache-Wurzel anzeigen
verum cache list                 # Einträge nach Hash
verum cache show <ENTRY>         # Eintragsdetails
verum cache gc [--max-size BYTES]  # LRU verdrängen bis unter Größenlimit
verum cache clear                # alles löschen
```

Der Skriptmodus-VBC-Cache liegt unter `~/.verum/script-cache/`. Sein Schlüssel
umfasst Quellbytes, den Inhalts-Digest der ausführbaren Datei, die Identität der
Standardbibliothek, Compilerversion und Ausführungs-Flags. Die Cache-Suche validiert
ebenfalls aufgezeichnete Quellabhängigkeiten. Eine Änderung der Compilerbytes macht Einträge
ungültig, selbst wenn Version, Dateigröße und Zeitstempel gleich bleiben; das Kopieren
einer identischen ausführbaren Datei erhält deren Identität. Die ausführbare Datei muss während
der Ausführung unverändert bleiben. Kann ihre Inhaltsidentität nicht gelesen werden, meldet die
Skriptausführung einen Fehler, anstatt einen reinen Versionsschlüssel wiederzuverwenden.

`gc` verdrängt die am längsten nicht genutzten Einträge bis unter ein Budget; `clear`
entfernt alles.

## Systemzustand & Diagnose (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Zustandsprüfung der Verum-Installation. Verifiziert, dass das Home-Verzeichnis
beschreibbar ist, untersucht Skript-Cache und Content-Store,
parst jede `verum.lock` im aktuellen Arbeitsverzeichnis und prüft die
Oberfläche der Berechtigungsgrammatik. `--json` gibt NDJSON für Skripting aus;
`--strict` beendet bei Warnungen ebenso wie bei Fehlern mit einem Exit-Code ungleich null.

Für Absturzberichte bei Panics / fatalen Signalen siehe die Familie
[`verum diagnose`](#crash-reports) oben.

## VBC-Archivinspektion (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

Für ein einzelnes `.vbc`-Modul liest der Standardbefehl den festen Header
und meldet Magic-Kennung, Version, Sektions-Offsets, Hashes und Kompatibilität
mit dieser Toolchain. Verwenden Sie `--raw` für eine Zeile aus `key=value`-Feldern.
Die Header-Prüfung validiert keine Funktionsrümpfe.

Für ein `.vbca`-Archiv wählen Sie eine Abfrage. Jede Abfrage liest die Module
in Archivreihenfolge und unterstützt sowohl komprimierte als auch unkomprimierte Mitglieder.

- `--dump-fn` gibt die Bytes und dekodierten Instruktionen jeder Funktion aus,
  deren Name die Teilzeichenkette enthält. Eine Deklaration ohne Bytecode wird
  mit `EMPTY BODY` markiert.
- `--string` schlägt eine numerische String-ID in jedem Modul nach. IDs sind lokal
  zu einem Modul. Wenn Sie eine Methoden-ID aus einer Disassemblierung lesen, verwenden Sie die Zeile
  für das Modul, das diese Funktion enthält.
- `--find-strings` sucht nach einer groß-/kleinschreibungsabhängigen Teilzeichenkette in jeder
  String-Tabelle, einschließlich Literalen und Diagnosemeldungen. Der JSON-Bericht
  enthält `is_stdlib`, `module_count`, `modules_scanned`, `string_count`,
  `match_count` und ein `matches`-Array. Jeder Treffer hat `module`, `id` und
  `text`. Eine erfolgreiche Suche ohne Treffer liefert ein leeres Array
  in `matches`.
  Das Feld `archive_blake3` enthält den Hash aller Bytes des Archivs einschließlich der Komprimierung. Er lässt sich mit `archive=` im Build-Nachweis der Standardbibliothek vergleichen.

String-Abfragen validieren den gesamten Bytecode. `--dump-fn` prüft Mitglieder-Hashes
und dekodiert nur die passenden Funktionsrümpfe. Eine fehlgeschlagene Prüfung lässt
den Befehl mit einem Fehler beenden. Prüfen Sie den Exit-Status, bevor Sie bereits ausgegebene
Zeilen verwenden. Der JSON-Bericht wird erst geschrieben, nachdem der Scan
abgeschlossen ist.

## Git-Hooks (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Verwaltet Git-Hooks für das aktuelle Projekt. Der Unterbefehl `install`
verknüpft
`verum lint --since HEAD --severity error` + `verum fmt --check`
in `.git/hooks/pre-commit`. Jeder erzeugte Hook trägt eine
Header-Markierung, sodass `uninstall` nur von uns geschriebene Dateien berührt, und
`status` meldet, ob ein Hook installiert ist und ob er von uns stammt.

## Shell-Vervollständigungen (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Erzeugt ein Shell-Vervollständigungsskript für die genannte Shell. Legen Sie es im
Vervollständigungspfad der Shell ab (z. B. `~/.zsh/completions/_verum`),
um die Tab-Vervollständigung für jeden `verum`-Unterbefehl und jedes Flag zu aktivieren.

## Dienste {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` stellt das maschinenorientierte Agent Protocol über
stdio mittels JSON-RPC mit `Content-Length`-Framing bereit (`stdout` gibt
ausschließlich Protokoll-Frames aus).

## Konfiguration {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # Tippfehler-Prüfung für verum.toml

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # Alias

verum clean [--all]
verum version [--verbose]
```

`config show` löst `verum.toml` + CLI-Überschreibungen auf und gibt die
effektive Konfiguration aus — die maßgebliche Quelle dafür, „was tatsächlich
kompiliert wird“. Siehe **[Referenz → verum.toml](/de/docs/reference/verum-toml)**
für das Manifest-Schema.

`typed-ir` exportiert einen versionierten typisierten AST für eine Quelldatei. `owl2-fs`
exportiert die Projektontologie; die optionale Provenance-Begleitdatei erfasst
die Zuschreibung statt einer Theorem-Zertifizierung.

Fremde Beweisformate `lean`, `coq`, `dedukti`, `agda` und `metamath` werden
erkannt, aber vor dem Erstellen oder Ersetzen von Dateien abgelehnt: Ihre Exporter
bewahren nicht die exakte Quellaussage und den exakten Beweis. `export-proofs` unterliegt
denselben Einschränkungen. Siehe
**[Verifikation → Beweisexport](/de/docs/verification/proof-export)** für den
separaten nativen Zertifizierungspfad.

## Globale und gemeinsame Kompilierungs-Flags {#global-and-shared-compilation-flags}

```
--verbose / -v          # ausführliche Ausgabe (global)
--quiet / -q            # nicht wesentliche Ausgabe unterdrücken (global)
--color auto|always|never
--tier interpret|aot|check  # Ausführungsstufe überschreiben
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # Manifest- / Sprachfeature-Überschreibung
-D <lint>               # Lint verbieten (`verum build`)
-W <lint>               # bei Lint warnen (`verum build`)
-A <lint>               # Lint erlauben (`verum build`)
-F <lint>               # Lint strikt untersagen (`verum build`)
```

`--tier`, `--cbgr` und `-Z` werden von Kompilierungs- und
Konfigurations-Unterbefehlen akzeptiert (`build`, `run`, `test`, `bench`,
`check`, `fmt`, `lint`, `doc`, `repl`, `lsp`, `dap`, `config show`,
`config validate`). `-D`, `-W`, `-A` und `-F` steuern Lint-Stufen bei
`verum build`.

## Umgebungsvariablen {#environment-variables}

```
VERUM_HOME=~/.verum               # Toolchain-Wurzelverzeichnis
VERUM_LOG=debug                   # Protokollebene
VERUM_REGISTRY_TOKEN=...          # Bearer-Token für package publish
```

SMT-Routing-Statistiken werden über `verum build --smt-stats` oder
`[verify].enable_telemetry` / `[verify].persist_stats` in `verum.toml`
aktiviert (mit Persistierung nach `.verum/state/smt-stats.json`) statt über
eine Umgebungsvariable.

`verum package publish` liest `VERUM_REGISTRY_TOKEN` vor seiner
Anmeldeinformationsdatei. Siehe [Cog-Pakete](/de/docs/tooling/cog-packages#publishing)
für Authentifizierungs- und Veröffentlichungsanforderungen.

## Konfigurationsdateien {#configuration-files}

- **`verum.toml`** — Projektmanifest (siehe [verum.toml](/de/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — Cache für die vorkompilierte Stdlib-Core-Bibliothek.
- **`target/.verum-check-cache/v1.bin`** — inkrementeller Typprüfungs-Cache.
- **`target/aot-object-cache/`** — Cache für AOT-Objektdateien.
- **`target/.verum_cache/closure-hashes/`** — Verifikationscache für Closure-Hashes.
- **`.verum/verify-cache`** — persistenter SMT-Verifikationscache.

## Siehe auch {#see-also}

- **[Build-System](/de/docs/tooling/build-system)** — wie Aufrufe
  die Pipeline speisen.
- **[Cog-Pakete](/de/docs/tooling/cog-packages)** — `verum package`-Abläufe.
- **[Referenz → CLI-Befehle](/de/docs/reference/cli-commands)** — vollständige
  Befehlsreferenz mit allen Flags.