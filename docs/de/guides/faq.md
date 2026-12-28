---
sidebar_position: 1
title: FAQ
description: Antworten auf Fragen, die Sie sich noch vor der Installation gestellt haben.
locale: "de"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/de/docs/guides/faq"
---

# Häufig gestellte Fragen {#frequently-asked-questions}

## Schnellstart {#quick-start}

Kombinieren Sie einen Verfeinerungstyp (`MetricValue`), semantische
Sammlungen (`List<T>`) und standardmäßige ausgeliehene Stufe-0-Referenzen
(`&List<MetricValue>`) in einem minimalen ausführbaren Beispiel:

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## Sprache {#language}

### Wie ist der aktuelle Stabilitätsstand? {#what-is-the-current-stability}

Der dokumentierte Kernfunktionsumfang ist implementiert und wird von der
Konformitätssuite geprüft: Verfeinerungstypen, abhängige Typen, kubische HoTT,
SMT-Verifikation, VBC-Interpreter und LLVM-AOT werden allesamt in einem einzigen
`verum`-Binary ausgeliefert. Ecken und Kanten bestehen noch bei neueren Features
(kubische Normalisierung, MLIR-GPU). Rechnen Sie mit Reibungspunkten für Early
Adopters.

### Wie schnell ist Verum? {#how-fast-is-it}

LLVM-AOT-Builds orientieren sich an einer **Parität zu nativem C (1×)** — eine Workload,
die unter Parität läuft, wird als zu schließender Defekt behandelt, nicht als hinzunehmende
Spanne. Das
[CBGR-Referenzmodell](/de/docs/language/cbgr) trägt ein **< 15 ns**-Designziel
für nicht hochgestufte Stufe-0-Dereferenzierungen — im Großteil des Codes
unsichtbar und vollständig eliminiert (`0 ns`), wo die Escape-Analyse Referenzen
zu `&checked T` hochstuft.

### Kann ich es für Embedded- / Bare-Metal-Entwicklung nutzen? {#can-i-use-it-for-embedded-bare-metal-work}

Ja. Die Standardbibliothek trennt freistehende und minimale Ziele mit
`@cfg(runtime = "embedded")` (nur Stack, kein Heap) und
`@cfg(runtime = "none")` (keine Laufzeitumgebung, `core/sys/no_runtime.vr`); in
`verum.toml` konfiguriert `[runtime]` das Laufzeitverhalten (`cbgr_mode`,
`async_scheduler`, `heap_policy` usw.), statt einen String-Schlüssel
`runtime = "..."` entgegenzunehmen — siehe
[Laufzeitstufen und Profile](/de/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
für die genaue Profilmatrix und aktuelle Einschränkungen des CLI-Selektors.
Generierte AOT-Programme erfordern direkte Syscalls unter Linux/FreeBSD,
libSystem unter macOS, kernel32/ntdll unter Windows sowie Bare-Metal-Einrichtungen
für Embedded-Ziele. Native Implementierungslücken bestehen weiterhin;
konsultieren Sie den
[AOT-Zero-libc-Status](/de/docs/architecture/no-libc-architecture),
bevor Sie sich für ein Freestanding-Deployment auf ein Artefakt verlassen.
Die Host-CLI und der Interpreter unterliegen einer separaten
Clean-OS-Kompatibilitätsanforderung und dürfen libc verwenden.

### Gibt es eine Garbage Collection? {#does-it-have-garbage-collection}

Nein. CBGR (Capability-basierte Generationenreferenzen) ist das Speichermodell: eindeutiger Besitz (`Heap<T>`),
atomar referenzgezähltes Teilen (`Shared<T>`) und geliehene Referenzen
(`&T`), die einen Generationenzähler tragen, der beim Dereferenzieren geprüft wird
(`< 15 ns`-Designziel oder `0 ns`, wenn durch die Escape-Analyse hochgestuft).
Keine GC-Pausen.

### Wie steht es um Async? {#what-about-async}

Erstklassig: `async fn`, `.await`, Work-Stealing-Executor, asynchrone
Channels, Broadcast und Semaphore, strukturierte Nebenläufigkeit über
`nursery` und `select` als Schlüsselwort-Ausdruck (neben synchronem `Mutex`
und `RwLock` in `core.sync`). Siehe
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
Die Profile `application` und `systems` verwenden standardmäßig `runtime` (während
das Profil `research` in `dev`/`test` standardmäßig `formal` und in `release`
`certified` verwendet, und `[verify].default_strategy` standardmäßig `"formal"` ist).
Sie schalten `@verify(static)`, `@verify(formal)` oder strengere Stufen nur dort
hinzu, wo es darauf ankommt.

### Welchen SMT-Solver verwendet es? {#which-smt-solver-does-it-use}

Die Sprachschicht ist Backend-agnostisch. Die Toolchain bündelt
Solver-Adapter hinter dem Capability-Router — unterschiedliche Theorien
(LIA / Bitvektoren / Arrays gegenüber Strings, nichtlinearer Arithmetik, SyGuS,
Finite-Model-Finding) werden an unterschiedliche Adapter geleitet; `@verify(thorough)`
kreuzvalidiert über sie hinweg.
Siehe [SMT-Routing](/de/docs/verification/smt-routing).

### Was passiert, wenn der Solver in ein Timeout läuft? {#what-happens-when-the-solver-times-out}

Standardmäßig 10 s pro Beweisverpflichtung (`solver_timeout_ms = 10000`). Bei einem Timeout wiederholt der Fallback den Versuch mit einem
anderen Solver. Konfigurierbar in `verum.toml [verify]` über
`solver_timeout_ms` und benannte Profile `[verify.profiles.<name>]`
(ausgewählt mit `--verify-profile <name>`; beachten Sie, dass `[verify.modules.*]`
als zukunftsgerichtete Option geparst wird, aber noch nicht in das Dispatch
verdrahtet ist).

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
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

Für vollständige reguläre Ausdrucksformate wie E-Mail-Adressen validieren Sie
an der Grenze mit `core.text.regex.Regex.new` und verpacken das Ergebnis in
einem Newtype. Siehe [Verfeinerungsmuster](/de/docs/cookbook/refinements).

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

Weil eine einzige Stufe entweder die Prüfung immer bezahlt (`< 15 ns`-Designziel —
klein, aber in einer heißen Schleife nicht kostenlos) oder immer null Prüfungskosten hat (zu unsicher als Standard).
Die Escape-Analyse
stuft `&T` automatisch zu `&checked T` hoch, wenn dies beweisbar sicher ist; Sie
behalten die Ergonomie, der Compiler leistet die Arbeit.

### Warum `@` statt `!` für Makros? {#why-not-for-macros}

Weil `!` für das logische NICHT und den Never-Typ reserviert ist, verwendet
Verum das `@`-Präfix einheitlich für Kompilierzeitkonstrukte (`@derive`,
`@cfg`, `@verify` und benutzerdefinierte Makros wie `@sql_query`), während
eingebaute Operationen wie `print(...)` und `assert(...)` gewöhnliche
Funktionen sind und `f"..."` ein Format-Literal ist.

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
