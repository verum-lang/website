---
sidebar_position: 1
title: Mitwirken
description: Wie Sie Änderungen vorschlagen, Issues eröffnen und Pull Requests einreichen.
locale: "de"
canonicalId: "community/contributing"
canonicalSha256: "a3e7e883368e78a5"
slug: "/de/docs/community/contributing"
---

# Zu Verum beitragen {#contributing-to-verum}

Vielen Dank für Ihre Bereitschaft zu helfen. Das Verum-Projekt ist durch
Beiträge jeder Größe gewachsen — Dokumentationskorrekturen, Fehlerberichte,
Implementierungen umfangreicher Features und Forschungsprototypen.

## Erste Schritte {#where-to-start}

### Sie verwenden Verum und haben einen Fehler gefunden {#using-verum-and-found-a-bug}

Eröffnen Sie ein Issue im Projekt-Repository mit:
- Ausgabe von `verum --version`.
- Minimalem Reproduzierer (möglichst unter 20 Zeilen).
- Erwartetem Verhalten im Vergleich zum tatsächlichen Verhalten.
- Build-Befehl, Betriebssystem und CPU-Architektur.

Label-Vorlagen im Wurzelverzeichnis des Repositories automatisieren den Rest.

**Wenn der Compiler selbst abgestürzt ist (Panic oder `segmentation fault`),**
hat die Toolchain bereits einen strukturierten Bericht unter
`~/.verum/crashes/` abgelegt. Hängen Sie ihn an mit:

```bash
verum diagnose bundle --scrub-paths     # gefahrlos teilbares tar.gz
# oder, falls `gh`-CLI konfiguriert ist:
verum diagnose submit --dry-run         # Vorschau, danach --dry-run weglassen
```

Der Bericht enthält die Phase, in der sich der Compiler befand, einen Backtrace,
den exakten Befehl sowie eine gefilterte Umgebung (Umgebungsvariablen, die nach
Geheimnissen aussehen, werden automatisch unkenntlich gemacht; `--scrub-paths`
ersetzt zudem `$HOME` durch `~` und den Benutzernamen durch `<user>`). Siehe
**[Werkzeuge → Absturzdiagnose](/de/docs/tooling/diagnostics)** für den
vollständigen Ablauf.

### Sie möchten ein Feature vorschlagen {#want-to-suggest-a-feature}

Kleine Ergänzungen: Eröffnen Sie ein Issue, das den Anwendungsfall beschreibt.

Alles, was die Sprachoberfläche, das Typsystem oder das Stdlib-ABI berührt:
**Schreiben Sie zuerst ein RFC**. Vorlage: `docs/rfcs/TEMPLATE.md` (noch nicht
vorhanden — verfassen Sie das RFC formlos, bis die Vorlage eingepflegt ist).

RFCs durchlaufen vor dem Merge eine **zweiwöchige Kommentierungsphase**.
Größere Vorschläge (Änderungen am Typsystem oder am Verifikationsmodell) können länger dauern.

### Sie möchten etwas implementieren {#want-to-implement-something}

1. **Prüfen Sie den [Issue-Tracker](https://github.com/verum-lang/verum/issues)** auf laufende Arbeiten und stimmen Sie Prioritäten mit den Maintainern ab.
2. **Beanspruchen Sie die Aufgabe in einem Issue**, bevor Sie beginnen — das verhindert Doppelarbeit.
3. **Erstellen Sie frühzeitig einen Draft-PR** — kennzeichnen Sie den Titel mit „WIP“,
   pushen Sie erste Ergebnisse und holen Sie Feedback ein, bevor Sie ins Detail gehen.
4. **Tests + Dokumentation** sind für alle nicht-trivialen Änderungen verpflichtend.

## Entwicklungsumgebung einrichten {#development-setup}

```bash
git clone <repository-url>
cd verum
./scripts/bootstrap.sh           # installiert Rust 1.82+, LLVM 21, gebündelte SMT-Solver
cargo build --release -p verum_cli
./target/release/verum --version
```

Das Bootstrap dauert beim ersten Durchlauf 20–40 Minuten (die Kompilierung von
LLVM nimmt den größten Teil ein).

### Arbeit am Compiler {#working-on-the-compiler}

```bash
cargo build -p verum_compiler
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench smt_obligations
```

Crate-Übersicht:
- `verum_lexer`, `verum_fast_parser`, `verum_ast`, `verum_types`,
  `verum_cbgr`, `verum_smt`, `verum_vbc`, `verum_codegen`,
  `verum_verification`, `verum_compiler`, `verum_cli`, `verum_lsp`,
  `verum_workbench`.

Siehe [Architektur → Crate-Übersicht](/de/docs/architecture/crate-map) für
die Aufgaben der einzelnen Crates.

### Arbeit an der Standardbibliothek {#working-on-the-stdlib}

```bash
cd core
# .vr-Dateien; direkt an Ort und Stelle bearbeiten
cd ..
cargo test -p verum_compiler --test stdlib
```

### Arbeit an der Dokumentations-Website {#working-on-the-docs-site}

Die Dokumentation liegt im Website-Repository
(separates Repository). Die Website ist ein Docusaurus-Projekt:

```bash
cd website
npm ci
npm run start
```

Siehe die README im Website-Repository.

## Code-Standards {#code-standards}

### Rust (Compiler-Code) {#rust-compiler-code}

- **Formatierung**: `cargo fmt` vor dem Commit ausführen. Die CI erzwingt dies.
- **Lints**: `cargo clippy --all-targets --all-features -- -D warnings`
  muss ohne Fehler durchlaufen.
- **Tests**: Unit-Tests direkt in der Datei mit `#[cfg(test)]`; Integrationstests
  unter `tests/`. Jede neue `pub fn` benötigt einen Rustdoc-Kommentar mit
  Beispiel.
- **Panic-Richtlinie**: Bibliotheks-Crates **dürfen bei Benutzereingaben nicht**
  paniken (`Result` propagieren). Binary-Crates (`verum_cli`) dürfen bei nicht
  behebbaren Systemfehlern mit einer klaren Fehlermeldung paniken.
- **Unsafe**: muss mit einem `// SAFETY:`-Kommentar versehen sein, der die
  Invariante begründet.

### Verum (Stdlib + Tests) {#verum-stdlib-tests}

- **`verum fmt`** vor dem Commit ausführen.
- **`verum lint --strict`** muss bestehen.
- **Verfeinerungstypen**, wo immer die Invariante tragend ist.
- **`@verify(static)`** ist der Standard; für sicherheitskritische Funktionen auf
  `@verify(formal)` hochstufen.

### Commit-Nachrichten {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Typen: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`. Beispiel:

```
feat(smt): add SyGuS adapter integration

Route synthesis obligations (@verify(synthesize)) to a SyGuS-capable
adapter. The default adapter doesn't support SyGuS; the router now
checks the obligation kind at classification time and dispatches
accordingly.

Closes #1234.
```

### Ablauf von Pull Requests {#pull-request-flow}

1. Forken Sie das Repository.
2. Erstellen Sie einen Branch: `feat/short-description` oder `fix/short-description`.
3. Pushen Sie frühzeitig und markieren Sie den PR als Draft.
4. Setzen Sie Review-Feedback in zusätzlichen Commits um, damit Reviewer
   den Fortschritt nachvollziehen können.
5. Nach der Freigabe führt ein Maintainer Squash + Merge durch.

Führen Sie während des Reviews **kein** Force-Push auf PR-Branches aus — dadurch
geht der Diskussionskontext verloren. Additive Commits werden bevorzugt; das
Squashen erfolgt beim Merge.

### Review-Checkliste {#review-checklist}

Vor der Anfrage nach einem Review:

- [ ] `cargo fmt` ohne Beanstandungen.
- [ ] `cargo clippy -- -D warnings` ohne Beanstandungen.
- [ ] `cargo test --workspace` besteht.
- [ ] Commit-Nachrichten entsprechen dem Format.
- [ ] Neues Verhalten ist durch Tests abgedeckt.
- [ ] Änderungen an öffentlichen APIs sind dokumentiert (Rustdoc oder Website-Dokumentation).

## Lizenzierung {#licensing}

Verum ist dual lizenziert unter **Apache-2.0 ODER MIT**. Ihre Beiträge
werden zu denselben Bedingungen angenommen. Mit dem Einreichen eines PR
bestätigen Sie die Einhaltung des Developer Certificate of Origin.

## Kommunikation {#communication}

- **GitHub**: Issues und PRs.
- **Discussions**: für offene Fragen, die keine Fehlerberichte sind.
- **Matrix**: `#verum:matrix.org`.
- **Wöchentliche Sprechstunde**: Donnerstags um 18:00 UTC auf Matrix.
- **Sicherheit**: `security@verum-lang.org` — PGP-Schlüssel in `SECURITY.md`.

## Abwärtskompatibilität {#backwards-compatibility}

### Vor 1.0 {#before-1-0}

Verum befindet sich vor Version 1.0. **Breaking Changes kommen vor.** Wir bemühen
uns, sie auf ein Minimum zu beschränken und in den Release Notes anzukündigen;
vor 1.0 kann man sich nicht auf Semver verlassen.

### Nach 1.0 {#after-1-0}

Stabiles Semver. `1.x` bricht keine API-Verträge von `1.x-1` ohne einen
Deprecation-Pfad über mindestens ein Minor-Release.

## Entscheidungsprozess des Kernteams {#core-team-decision-process}

- **Stiller Konsens (Lazy Consensus)** bei unstrittigen Änderungen. Lassen Sie
  den PR 48 Stunden offen; keine Einwände → Merge.
- **Mehrheitsbeschluss** unter den Core-Maintainern bei Änderungen an der
  Sprache oder dem Stdlib-ABI.
- **RFC-Genehmigung** erforderlich für alles, was die Grammatik, das Typsystem,
  das Verifikationsmodell oder den VBC-Opcode-Satz ändert.

## Erwartungen {#expectations}

- **Auf Reviews reagieren**: innerhalb einer Woche, sofern sich die Änderung im
  aktiven Review befindet.
- **Eigene Issues begleiten**: Schließen Sie Issues zeitnah nach der Behebung;
  aktualisieren Sie den Status, falls Sie sich anderen Aufgaben zuwenden.
- **Neulinge willkommen heißen**: Jeder Verum-Entwickler war einmal ein
  Erstbeitragender.

## Anerkennung {#recognition}

Beiträge werden in den Release Notes und in der Datei
AUTHORS
festgehalten. Bemerkenswerte Beiträge — insbesondere nachhaltige Arbeit an
Stdlib-Modulen oder neuen Verifikations-Backends — werden in
Release-Blogbeiträgen gewürdigt.

## Weiterführendes {#related}

- **[Verhaltenskodex](/de/docs/community/code-of-conduct)** — Standards, an
  denen wir uns gegenseitig messen.
- **[Architektur → Crate-Übersicht](/de/docs/architecture/crate-map)** —
  Aufgaben der einzelnen Crates.
