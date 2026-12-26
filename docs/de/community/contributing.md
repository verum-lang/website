---
sidebar_position: 1
title: Mitwirken
description: Wie Sie Änderungen vorschlagen, Issues eröffnen und Pull Requests einreichen.
locale: "de"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/de/docs/community/contributing"
---

# Zu Verum beitragen {#contributing-to-verum}

Vielen Dank für Ihr Interesse am Mitwirken. Das Verum-Projekt wächst
durch Beiträge jeder Größe — Dokumentationskorrekturen, Fehlerberichte,
Konformitätstests, Compiler- und Standardbibliothek-Implementierungen
sowie Forschungsprototypen.

## Erste Schritte {#where-to-start}

### Einen Fehler in Verum gefunden {#using-verum-and-found-a-bug}

Eröffnen Sie ein Issue im Projekt-Repository mit:

- Ausgabe von `verum --version`.
- Minimalem Reproduzierer (möglichst unter 20 Zeilen).
- Erwartetem gegenüber tatsächlichem Verhalten.
- Build-Befehl, Betriebssystem und CPU-Architektur.

**Wenn der Compiler selbst abgestürzt ist (Panic oder
`segmentation fault`),** hat die Toolchain bereits einen strukturierten
Bericht unter `~/.verum/crashes/` abgelegt. Hängen Sie ihn an mit:

```bash
verum diagnose bundle --scrub-paths     # sicher teilbares tar.gz
# oder, falls die `gh`-CLI eingerichtet ist:
verum diagnose submit --dry-run         # Vorschau, danach --dry-run entfernen
```

Der Bericht enthält die aktive Compiler-Phase, einen Backtrace, den
genauen Befehl und eine gefilterte Umgebung (geheimnisverdächtige
Umgebungsvariablen werden automatisch geschwärzt; `--scrub-paths`
ersetzt zudem `$HOME` durch `~` und den Benutzernamen durch `<user>`).
Siehe **[Tooling → Absturzdiagnose](/de/docs/tooling/diagnostics)** für
den vollständigen Ablauf.

### Ein Feature vorschlagen {#want-to-suggest-a-feature}

Kleinere Ergänzungen: Eröffnen Sie ein Issue mit dem Anwendungsfall.

Alles, was Sprachoberfläche, Typsystem, Verifikationsmodell oder
Standardbibliothek-ABI berührt: **Schlagen Sie zuerst ein RFC vor** —
als Design-Issue oder Pull Request mit Motivation, Grammatikauswirkungen,
Typsystemregeln und Alternativen.

RFCs durchlaufen vor dem Merge eine **zweiwöchige Kommentierungsphase**.
Größere Vorschläge (Typsystemänderungen, Verifikationsmodell) können
länger dauern.

### Etwas implementieren {#want-to-implement-something}

1. **Prüfen Sie den [Issue-Tracker](https://github.com/verum-lang/verum/issues)** auf laufende Arbeiten und stimmen Sie Prioritäten mit den Maintainern ab.
2. **Übernehmen Sie die Aufgabe im Issue**, bevor Sie beginnen — das vermeidet Doppelarbeit.
3. **Früh einen Draft-PR öffnen** — im Titel mit „WIP“ kennzeichnen, erste Arbeiten pushen und Feedback einholen, bevor alles auspoliert wird.
4. **Tests und Dokumentation** sind für jede nichttriviale Änderung verpflichtend.

## Entwicklungsumgebung einrichten {#development-setup}

Voraussetzungen:

- **Rust-Toolchain**: in `rust-toolchain.toml` fixiert (Rust Edition 2024; `rustup` installiert den fixierten Nightly-Kanal automatisch beim Aufruf von `cargo`).
- **LLVM 23.1.8**: lokal unter `llvm/install/` über `./llvm/build.sh` gebaut (`verum_llvm_sys` und `verum_codegen` linken dagegen).
- Der Standardbuild kompiliert Z3 5.5.0 aus `vendor/z3`. Das optionale cvc5-Backend benötigt cvc5 1.5.0.
- **Host-Betriebssystem**: nativ unter macOS oder Linux; Windows wird über MSVC oder WSL2 unterstützt.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# Optional: falls Sie am cvc5-Backend arbeiten, initialisieren Sie auch dessen Submodul:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # baut lokales LLVM 23.1.8 unter llvm/install/
cargo build --release -p verum_cli
./target/release/verum --version
```

Um LLVM-Quellen, Build-Dateien und Installation außerhalb des Repositorys abzulegen, setzen Sie `VERUM_LLVM_BUILD_ROOT` vor dem Build auf einen absoluten Verzeichnispfad. Verwenden Sie für eine andere SDK-Version ein neues Verzeichnis.

### Am Compiler arbeiten {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

Zu den zentralen Crates gehören `verum_common`, `verum_lexer`,
`verum_fast_parser`, `verum_parser`, `verum_ast`, `verum_types`,
`verum_cbgr`, `verum_smt`, `verum_kernel`, `verum_vbc`, `verum_codegen`,
`verum_verification`, `verum_modules`, `verum_compiler`, `verum_cli`,
`verum_lsp`, `verum_dap` und `verum_workbench`.

Siehe [Architektur → Crate-Übersicht](/de/docs/architecture/crate-map)
für die vollständige Workspace-Übersicht und die Zuständigkeiten jedes
Crates.

### An Standardbibliothek und Konformitätssuite arbeiten {#working-on-the-stdlib-and-conformance-suite}

Die Quellen der Standardbibliothek liegen unter `core/`, die zugehörigen
Konformitätssuiten unter `core-tests/` und `vcs/specs/`:

```bash
# Verträge der core/-Standardbibliothek über die Compiler-Tests prüfen
cargo test -p verum_compiler --test core_stdlib_validation_test

# Verum Conformance Suite (VCS) ausführen
cd vcs
make test-l0 test-l1
```

### An der Dokumentations-Website arbeiten {#working-on-the-docs-site}

Die öffentliche Dokumentation liegt im separaten `website`-Repository
und wird mit **Omnitron Lumen** und **Prism** unter Node 24 und `pnpm`
gebaut:

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # Lumen-Entwicklungsserver mit Live-Reload
pnpm check           # Lumen-Korpus-, Übersetzungs- und Konformitäts-Gates
pnpm build           # Vollständiger verifizierter Produktions-Build
```

Siehe die `README.md` im `website`-Repository für Registry-Einrichtung
und Release-Prüfgates.

## Code-Standards {#code-standards}

### Rust (Compiler-Code) {#rust-compiler-code}

- **Formatierung**: `cargo fmt --all` vor dem Commit.
- **Warnungen und Lints**: `RUSTFLAGS="-D warnings" cargo build --workspace --locked`
  und `cargo clippy --workspace --all-targets` müssen sauber durchlaufen.
- **Tests**: Tests gehören in `tests/` (nicht in Inline-`#[cfg(test)]`-Blöcke).
  Jede neue `pub fn` benötigt einen Rustdoc-Kommentar.
- **Semantische Typen**: Verwenden Sie an Verum-seitigen Grenzen
  `verum_common::{List, Text, Map, Set, Maybe, Shared}` statt roher
  Rust-Standardkollektionen.
- **Begrenzte Traversierung**: Nutzen Sie keine Stack-Wachstums-Bibliotheken
  oder vergrößerte Thread-Stacks gegen tiefe Rekursion, sondern explizite
  begrenzte Arbeitswarteschlangen und strukturell begrenzte Operationen.
- **VBC-Intrinsics**: Implementieren Sie Sprach- und Standardbibliothek-Primitive
  als VBC-Intrinsics, die direkt im Interpreter und im nativen Backend
  abgesenkt werden — niemals über projektinterne C/C++-Shims.
- **Panic-Richtlinie**: Bibliotheks-Crates **dürfen nicht** bei
  Benutzereingaben abstürzen (`Result` weiterreichen). Binär-Crates
  (`verum_cli`) dürfen nicht behebbare Systemfehler mit klarer Meldung
  ausgeben.
- **Unsafe**: Jeder `unsafe`-Block muss einen `// SAFETY:`-Kommentar
  tragen, der die Invariante begründet.

### Verum (Standardbibliothek + Tests) {#verum-stdlib-tests}

- **Grammatik**: Halten Sie `grammar/verum.ebnf` strikt ein
  (`type Name is ...`, `implement`, `mount`, `Heap`, `List`, `Text`,
  `f"..."`, `@macro(...)`, ohne Rust-artige `!`-Makrosyntax).
- **`verum fmt`** vor dem Commit.
- **`verum lint --deny-warnings`** muss bestehen.
- **Verfeinerungstypen** überall dort, wo die Invariante tragend ist.
- **Verifikationsannotationen**: Projektprofile verwenden standardmäßig
  `runtime` (`application` und `systems`) oder `formal` / `certified`
  (`research`), und `[verify].default_strategy` ist standardmäßig auf
  `"formal"` gesetzt; annotieren Sie sicherheitskritische Stdlib-Funktionen
  explizit mit `@verify(formal)` (oder höher).

### Commit-Nachrichten {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Typen: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. Beispiel:

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Pull-Request-Ablauf {#pull-request-flow}

1. Repository forken.
2. Branch anlegen: `feat/kurze-beschreibung` oder `fix/kurze-beschreibung`.
3. Früh pushen und als Draft markieren.
4. Review-Feedback in zusätzlichen Commits umsetzen, damit Prüfende den
   Fortschritt nachvollziehen können.
5. Commit-Nachrichten klar und eigenständig für die langfristige
   Historie formulieren.

Führen Sie während des Reviews **kein** Force-Push auf PR-Branches aus —
das zerstört den Diskussionskontext.

### Review-Checkliste {#review-checklist}

Vor der Bitte um Review:

- [ ] `cargo fmt --all -- --check` sauber.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` sauber.
- [ ] `cargo clippy --workspace --all-targets` sauber.
- [ ] `cargo test --workspace --lib --bins` besteht.
- [ ] `cd vcs && make test-l0 test-l1` besteht bei Sprach- oder Standardbibliothek-Änderungen.
- [ ] Commit-Nachrichten entsprechen dem Format.
- [ ] Neues Verhalten ist durch Tests abgedeckt.
- [ ] Öffentliche API-Änderungen sind dokumentiert (Rustdoc und Website-Dokumentation).

## Lizenzierung {#licensing}

Verum ist Open Source (siehe die Datei `LICENSE` im Repository und das
Workspace-Manifest `Cargo.toml` für die MIT- / Apache-2.0-Lizenzbedingungen).
Mit dem Einreichen eines Pull Requests bestätigen Sie die Einhaltung des
Developer Certificate of Origin und stimmen der Lizenzierung Ihres
Beitrags unter der Projektlizenz zu.

## Kommunikation {#communication}

- **GitHub**: Issues, Pull Requests und Discussions für offene Fragen.
- **Zulip**: `verum-lang.zulipchat.com` für den täglichen technischen Austausch und Sprechstunden.
- **Sicherheit**: Melden Sie Schwachstellen vertraulich an `security@verum-lang.org`, statt ein öffentliches Issue zu eröffnen.

## Rückwärtskompatibilität {#backwards-compatibility}

### Vor 1.0 {#before-1-0}

Verum befindet sich vor Version 1.0. **Inkompatible Änderungen kommen
vor.** Wir versuchen, sie zu minimieren und in den Release-Notes
anzukündigen; vor 1.0 kann man sich nicht auf Semver verlassen.

### Ab 1.0 {#after-1-0}

Stabiles Semver. `1.x` bricht `1.x-1`-API-Verträge nicht ohne einen
Veraltungspfad von mindestens einem Minor-Release.

## Entscheidungsprozess des Kernteams {#core-team-decision-process}

- **Stiller Konsens** für unstrittige Änderungen. PR 48 Stunden offen
  lassen; ohne Einwände → Merge.
- **Mehrheitsbeschluss** der Kern-Maintainer für Änderungen an Sprache
  oder Standardbibliothek-ABI.
- **RFC-Freigabe** erforderlich für jede Änderung an Grammatik,
  Typsystem, Verifikationsmodell oder VBC-Opcode-Satz.

## Erwartungen {#expectations}

- **Auf Reviews reagieren**: innerhalb einer Woche bei aktiver Prüfung.
- **Eigene Issues betreuen**: nach Lösung zeitnah schließen; Status
  aktualisieren, wenn Sie weiterziehen.
- **Neulinge willkommen heißen**: Jede Verum-Entwicklerin und jeder
  Verum-Entwickler war einmal Erstbeitragende.

## Anerkennung {#recognition}

Beiträge werden in der Commit-Historie und den Release-Notes
festgehalten. Besondere Beiträge — insbesondere kontinuierliche Arbeit
an Standardbibliothek-Modulen oder der Verifikationsinfrastruktur —
werden in Release-Blogbeiträgen gewürdigt.

## Verwandte Seiten {#related}

- **[Verhaltenskodex](/de/docs/community/code-of-conduct)** — die
  Standards, an denen wir uns gegenseitig messen.
- **[Architektur → Crate-Übersicht](/de/docs/architecture/crate-map)** —
  was jedes Crate leistet.
