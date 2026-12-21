---
sidebar_position: 1
title: FAQ
description: Antworten auf Fragen, die Sie sich noch vor der Installation gestellt haben.
locale: "de"
canonicalId: "guides/faq"
canonicalSha256: "447b7e531c7b521b"
slug: "/de/docs/guides/faq"
---

# Häufig gestellte Fragen {#frequently-asked-questions}

## Sprache {#language}

### Wie ist der aktuelle Stabilitätsstand? {#what-is-the-current-stability}

Der dokumentierte Funktionsumfang ist implementiert und getestet: Verfeinerungstypen,
abhängige Typen, kubische HoTT, SMT-Verifikation, VBC-Interpreter,
LLVM-AOT — alles wird in einem einzigen `verum`-Binary ausgeliefert.
1 506 von 1 507 Konformitätsprüfungen bestehen (99,93 %). Ecken und Kanten
bestehen noch bei neueren Features (kubische Normalisierung, MLIR-GPU).
Rechnen Sie mit Reibungspunkten für Early Adopters.

### Wie schnell ist Verum? {#how-fast-is-it}

LLVM-AOT-Builds orientieren sich an einer **Parität zu nativem C (1×)** — eine Workload,
die unter Parität läuft, wird als zu schließender Defekt behandelt, nicht als hinzunehmende
Spanne. Das
[CBGR-Referenzmodell](/de/docs/language/cbgr) fügt nicht hochgestuften Dereferenzierungen 1,2–1,7 ns
hinzu (gemessen im Benchmark `production_targets`, deutlich unter dem
Designziel von ≤ 15 ns) — im Großteil des Codes unsichtbar;
messbar in engen Schleifen (wo die Escape-Analyse sie
typischerweise ohnehin eliminiert).

### Kann ich es für Embedded- / Bare-Metal-Entwicklung nutzen? {#can-i-use-it-for-embedded-bare-metal-work}

Ja. `verum.toml` unterstützt `runtime = "embedded"` (Stack-Allokator,
kein Heap) und `runtime = "no_runtime"` (Kernel / Bootloader). Generierte AOT-Programme
erfordern direkte Syscalls unter Linux/FreeBSD, libSystem unter macOS,
kernel32/ntdll unter Windows sowie Bare-Metal-Einrichtungen für Embedded-Ziele.
Native Implementierungslücken bestehen weiterhin; konsultieren Sie den [AOT-Zero-libc-Status](/de/docs/architecture/no-libc-architecture),
bevor Sie sich für ein Freestanding-Deployment auf ein Artefakt verlassen. Die Host-CLI
und der Interpreter unterliegen einer separaten Clean-OS-Kompatibilitätsanforderung und
dürfen libc verwenden.

### Gibt es eine Garbage Collection? {#does-it-have-garbage-collection}

Nein. CBGR (Capability-basierte Generationenreferenzen) ist das Speichermodell: eindeutiger Besitz (`Heap<T>`),
atomar referenzgezähltes Teilen (`Shared<T>`) und geliehene Referenzen
(`&T`), die einen Generationenzähler tragen, der beim Dereferenzieren geprüft wird
(1,2–1,7 ns). Keine GC-Pausen.

### Wie steht es um Async? {#what-about-async}

Erstklassig: `async fn`, `.await`, Work-Stealing-Executor, asynchrone
Channels / Mutexe / RwLocks, strukturierte Nebenläufigkeit über `nursery`,
`select` als Schlüsselwort-Ausdruck. Siehe
[Async](/de/docs/stdlib/async).

### Läuft es unter Windows / macOS / Linux? {#does-it-work-on-windows-macos-linux}

Unter allen dreien, plus WASM, Embedded und No-Runtime. iOS- und Android-Ziele
werden noch nicht unterstützt.

---

## Verifikation {#verification}

### Ist das ein Theorembeweiser? {#is-this-a-theorem-prover}

Die Sprache ist zu Beweisen auf Theorembeweiser-Niveau *fähig* (siehe
[Beweise](/de/docs/verification/proofs)), aber Sie müssen das nicht nutzen.
Der meiste Code nutzt [Verfeinerungstypen](/de/docs/language/refinement-types) +
`@verify(formal)`, was sich wie „sehr starke Typprüfung“ anfühlt, nicht wie
„Theorembeweisen“.

### Muss ich alles beweisen? {#do-i-have-to-prove-everything}

Nein. Verifikation ist ein [Spektrum](/de/docs/foundations/gradual-verification).
Standard ist `@verify(static)` — Datenfluss-, CBGR- und Verfeinerungsprüfung
ohne SMT. Sie schalten `@verify(formal)` oder strengere Stufen nur dort hinzu,
wo es darauf ankommt.

### Welchen SMT-Solver verwendet es? {#which-smt-solver-does-it-use}

Die Sprachschicht ist Backend-agnostisch. Die Toolchain bündelt
Solver-Adapter hinter dem Capability-Router — unterschiedliche Theorien
(LIA / Bitvektoren / Arrays gegenüber Strings, nichtlinearer Arithmetik, SyGuS,
Finite-Model-Finding) werden an unterschiedliche Adapter geleitet; `@verify(thorough)`
kreuzvalidiert über sie hinweg.
Siehe [SMT-Routing](/de/docs/verification/smt-routing).

### Was passiert, wenn der Solver in ein Timeout läuft? {#what-happens-when-the-solver-times-out}

Standardmäßig 5 s pro Beweisverpflichtung. Bei einem Timeout wiederholt der Fallback den Versuch mit einem
anderen Solver. Konfigurierbar in `verum.toml [verify]` über
`solver_timeout_ms` und pro Modul über `[verify.modules."my.module"]`-Überschreibungen.

### Kann ich Beweise einer externen Bibliothek prüfen, ohne sie neu zu verifizieren? {#can-i-check-proofs-of-an-external-library-without-re-verifying}

Ja — Proof-Carrying Code. Ein VBC-Archiv bettet `ProofCertificate`-Einträge
für seine Verpflichtungen ein; ein Konsument verifiziert das Bündel offline, ohne
den vollständigen Compiler auszuführen. Siehe
[Beweis → PCC](/de/docs/stdlib/proof#proof-carrying-code-pcc-vr).

---

## Typen {#types}

### Haben Verfeinerungstypen wirklich null Laufzeitkosten? {#do-refinement-types-really-have-zero-runtime-cost}

Ja. Jede Verfeinerung wird nach der Typprüfung gelöscht. Der Wert ist zur Laufzeit einfach
ein `Int` (oder welcher Basistyp auch immer zugrunde liegt).

### Kann ich sie für Domänenmodellierung verwenden? {#can-i-use-them-for-domain-modelling}

Das ist der Haupteinsatzzweck:

```verum
type Port     is Int  { 1 <= self && self <= 65535 };
type Email    is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type NonEmpty is List { self.len() > 0 };
```

Siehe [Verfeinerungsmuster](/de/docs/cookbook/refinements).

### Was ist der Unterschied zwischen `List<T>` und `Vec<T>`? {#what-s-the-difference-between-list-and-vec}

Es gibt kein `Vec`. [Semantische Ehrlichkeit](/de/docs/foundations/semantic-honesty):
Typen beschreiben Bedeutung, nicht Speicherlayout. `List<T>` ist die Bedeutung einer geordneten
Sammlung. Die Standardimplementierung ist ein zusammenhängender,
wachsender Puffer; die von morgen könnte anders sein — ohne Änderungen am Quellcode.

### Kann ich trotzdem unsichere Low-Level-Dinge tun? {#can-i-still-do-unsafe-low-level-stuff}

Ja: `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn`,
`extern "C"`-Blöcke. Verwendet für FFI, Memory-Mapped-I/O, Allokator-Implementierungen
und Primitiven innerhalb von `core.mem`.

---

## Werkzeuge {#tooling}

### IDE-Unterstützung? {#ide-support}

Vollständiges LSP 3.17. VS-Code-Erweiterung ([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)), Neovim-Konfiguration,
Emacs-`lsp-mode`-Konfiguration unter [Installation](/de/docs/getting-started/installation).
Features: Echtzeit-Diagnosen mit Gegenbeispielen, Vervollständigung,
Inlay-Typhinweise, CBGR-Referenzstufen-Hinweise, Verfeinerungshinweise, Quick-Fixes.

### Debugger? {#debugger}

`verum dap` implementiert das Debug Adapter Protocol. Funktioniert mit jedem
DAP-kompatiblen Frontend (VS Code, nvim-dap, IntelliJ).

### Paket-Registry? {#package-registry}

`verum package publish`, `search` und `install` verwenden die
`[registry].index`-URL des Projekts. Der Registry-Dienst und der vollständige
Workflow von der Veröffentlichung bis zum Build befinden sich in Entwicklung. Die Quellveröffentlichung akzeptiert versionierte Registry-Abhängigkeiten;
lokale und Git-Abhängigkeiten müssen vor der Veröffentlichung explizit ersetzt werden.
Das CLI-Manifest lehnt IPFS-Abhängigkeitsfelder ab. Siehe
[Cog-Pakete](/de/docs/tooling/cog-packages) für unterstützte Befehle und Einschränkungen.

### Kann ich ein einzelnes Binary schreiben, das C aufruft? {#can-i-write-one-binary-that-calls-out-to-c}

Ja. `extern "C"`-Block mit einem Grenzvertrag (Vorbedingungen,
Speichereffekte, Thread-Sicherheit, Eigentumsübergang, Fehlerprotokoll).
Siehe [FFI](/de/docs/language/ffi).

### Wo ist `cargo add`? {#where-s-cargo-add}

`verum deps add <dep>`. Alle Toolchain-Befehle: siehe
[CLI-Referenz](/de/docs/reference/cli-commands).

---

## Lernen {#learning}

### Wo fange ich an? {#where-do-i-start}

1. [Installation](/de/docs/getting-started/installation) (`curl ... | sh`).
2. [Hallo Welt](/de/docs/getting-started/hello-world) (5 Minuten).
3. [Sprachtour](/de/docs/getting-started/tour) (10 Minuten).
4. Wählen Sie ein [Kochbuch-Rezept](/de/docs/cookbook), das zu Ihrer Aufgabe passt.
5. Lesen Sie die [Philosophie](/de/docs/foundations/principles), wenn Sie verstehen möchten,
   *warum* etwas so gestaltet ist.

### Ich kenne Rust / TypeScript / Go. Wo ist die Kurzreferenz? {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Von Rust](/de/docs/migrating/from-rust)
- [Von TypeScript](/de/docs/migrating/from-typescript)
- [Von Go](/de/docs/migrating/from-go)

### Was ist die empfohlene Lernreihenfolge für die fortgeschrittenen Features? {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **Verfeinerungstypen** — werden überall eingesetzt; fangen Sie dort an.
2. **Kontextsystem** — `using [...]` ersetzt globale Zustände.
3. **Strukturierte Nebenläufigkeit** — `nursery`, `select`.
4. **Dreistufige Referenzen** — CBGR ist zunächst unsichtbar; wenn
   Performance zählt, stufen Sie auf `&checked T` hoch.
5. **`@verify(formal)`** — annotieren Sie eine kritische Funktion; schauen Sie, was der
   Solver Ihnen meldet.
6. **Abhängige Typen / kubische Typen** — greifen Sie dazu, wenn Sie einen
   konkreten Grund haben.

---

## Design {#design}

### Warum kein `null`? {#why-no-null}

Weil „standardmäßig nullbar“ zu Milliarden-Dollar-Fehlern führt.
`Maybe<T>` macht Abwesenheit zu einem expliziten Fall, zu dessen Behandlung der Compiler
Sie zwingt.

### Warum drei Referenzstufen? {#why-three-reference-tiers}

Weil eine einzige Stufe entweder die Prüfung immer bezahlt (1,2–1,7 ns — klein,
aber in einer heißen Schleife nicht kostenlos) oder immer null Prüfungskosten hat (zu unsicher als Standard).
Die Escape-Analyse
stuft `&T` automatisch zu `&checked T` hoch, wenn dies beweisbar sicher ist; Sie
behalten die Ergonomie, der Compiler leistet die Arbeit.

### Warum `@` statt `!` für Makros? {#why-not-for-macros}

Weil `!` wie in Rust in Verum das logische NICHT ist und es keine Makro-Argumente gibt,
die positionell übergeben werden; das `@`-Präfix ist konsistent mit
anderen Compile-Time-Konstrukten (`@derive`, `@cfg`, `@verify` und
benutzerdefinierten Makros wie `@sql_query`).

### Warum heißt der Paketmanager `cog`? {#why-name-the-package-manager-cog}

Weil „package“ überladen ist, „crate“ vergeben ist und ein **Cog** (Zahnrad)
etwas ist, das in andere Zahnräder greift, um größere Maschinerie anzutreiben. Die
Metapher hat sich bewährt.

### Warum Latein? {#why-latin}

*Verum* bedeutet „Wahrheit“. Die Sprache ist darauf aufgebaut, Programmwahrheiten
mechanisch prüfbar zu machen. Und es ist der kürzeste prägnante
Name, den wir finden konnten.

---

## Siehe auch {#see-also}

- **[Fehlerbehebung](/de/docs/guides/troubleshooting)** — wenn Dinge
  schiefgehen.
- **[Bewährte Praktiken](/de/docs/guides/best-practices)** — wie erfahrene
  Anwender Code strukturieren.
- **[Philosophie](/de/docs/foundations/principles)** — die Designbegründung.
