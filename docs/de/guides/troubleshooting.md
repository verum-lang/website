---
sidebar_position: 4
title: Fehlerbehebung
description: Häufige Fehler und wie Sie sie beheben.
locale: "de"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/de/docs/guides/troubleshooting"
---

# Fehlerbehebung {#troubleshooting}

Kurze Lösungsrezepte für häufige Fehler. Für einen bestimmten Diagnosecode führen Sie
`verum explain E####` aus (zum Beispiel `verum explain E310` oder
`verum explain E0601`).

## Schnellstart {#quick-start}

Halten Sie `match`-Ausdrücke über jede Variante eines Summentyps hinweg erschöpfend,
damit der Compiler niemals `E0601` auslöst:

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## Schnelldiagnose — vom Symptom zum Befehl {#symptom-to-command}

| Symptom | Erster auszuführender Befehl | Was er Ihnen zeigt |
|---|---|---|
| Syntax-, Mount- oder Typfehler | `verum check` | Schnelle Frontend-Diagnosen ohne Codegen oder Linking |
| Unbekannter Fehlercode (`E####` / `W####`) | `verum explain E####` | Regelerklärung, minimales Reproduktionsbeispiel und Lösungsmuster |
| Verfeinerungs- / `requires`- / `ensures`-Fehlschlag | `verum verify` (oder `verum verify --dump-smt <DIR>`) | Gibt konkrete Solver-Gegenbeispiele aus und exportiert optional `.smt2`-Anfragen |
| `&checked T`-Escape-Fehler (`E310`) oder unerwartete CBGR-Prüfung | `verum analyze --escape` | Escape-Analyse-Bericht, der zeigt, warum eine Referenz auf Tier 0 geblieben ist |
| Compiler-Absturz oder interner Fehlerbericht | `verum diagnose show` | Untersucht das erfasste lokale Absturzpaket und Breadcrumbs |
| Problem mit Toolchain, Linker oder Zielumgebung | `verum doctor` | Prüft Toolchain-Status, Targets und Umgebungspfade |

## Build-Fehler {#build-errors}

### Verfeinerungs- oder Vertragsverletzung {#refinement-or-contract-violation}

Wenn `verum verify` eine verletzte Nachbedingung oder
Verfeinerungsverpflichtung erkennt, gibt es einen funktionsbezogenen
Verifikationsbericht mit der fehlgeschlagenen Verpflichtung und einem
Gegenbeispiel aus statt eines rustc-ähnlichen Kompilierfehler-Blocks. Siehe
[Tooling → LSP](/de/docs/tooling/lsp#diagnostics) für ein erfasstes Beispiel
der Diagnoseausgabe.

Um eine Vorbedingung oder Verfeinerungsverpflichtung an einer Aufrufstelle zu erfüllen:
1. Grenzen Sie den Wert vor dem Aufruf mit einer Prüfung ein (`if input != 0 { divide(10, input) }`), *oder*
2. Übernehmen Sie die Verfeinerung in den Parameter der aufrufenden Funktion (`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

Die Escape-Analyse konnte nicht beweisen, dass eine `&checked T`-Referenz innerhalb
der Lebensdauer ihres Ziels verbleibt (oder hat einen Borrow-Konflikt bzw. ein
Use-after-Move erkannt). Entweder:
1. Verwenden Sie eine verwaltete `&T`-Referenz und akzeptieren Sie die CBGR-Prüfung
   (Warnung `W1009` kennzeichnet Referenzen, die auf Tier 0 bleiben); *oder*
2. Strukturieren Sie den Aufruf so um, dass das Ziel der Referenz nachweislich
   lokal bleibt und nicht entkommt.

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

Fügen Sie die fehlenden Match-Zweige hinzu. Der Compiler meldet, welche Muster
durch den `match`-Ausdruck nicht abgedeckt sind.

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

Tippfehler im `mount`-Pfad, oder die Abhängigkeit ist nicht in `verum.toml`
deklariert. Führen Sie `verum check` aus — der Befehl validiert Importe und
Modulauflösung vor der Codegenerierung.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

Auf Ihrer Plattform fehlt ein Linker. Unter Debian/Ubuntu:
`apt install build-essential`; unter Arch: `pacman -S base-devel`; unter
macOS: `xcode-select --install`.

## Verifikationsprobleme {#verification-issues}

### „Zeitüberschreitung der Verifikations-Engine“ {#the-verification-engine-timed-out}

In `verum.toml` ist `[verify].solver_timeout_ms` standardmäßig auf `10_000` ms
(10 s) eingestellt, mit Strategie-Multiplikatoren (`fast` 0,3×, `thorough` 2×,
`certified` 3×, `synthesize` 5×). Auf der CLI liegt der Standardwert von
`verum verify --timeout` bei `120` Sekunden. Häufige Ursachen für Zeitüberschreitungen:

- Unbeschränkter Quantor: `forall x: Int. P(x)` → schränken Sie ihn ein — `forall x in 0..n. P(x)`.
- Starke Nichtlinearität: Eskalieren Sie auf `@verify(thorough)` oder führen Sie
  `verum verify --solver portfolio` aus, um mehrere Verifikationsstrategien zu versuchen.
- Veraltetes zwischengespeichertes Ergebnis: `verum clean` ausführen und erneut versuchen.

Pro Projekt in `verum.toml` erhöhen:

```toml
[verify]
solver_timeout_ms = 30_000
```

### „Verifikations-Backends sind sich bei einer Verpflichtung uneinig“ {#verification-backends-disagreed-on-obligation}

Bei einer Dual-Engine-Kreuzvalidierung (`@verify(reliable)` oder
`@verify(certified)`) kamen zwei unabhängige Backends zu widersprüchlichen
Ergebnissen. Erfassen Sie den fehlschlagenden Quellcode zusammen mit dem
Verifikations-Trace und den ausgegebenen Abfragen, damit das Problem untersucht
werden kann:

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### „Ich sehe, dass meine Verpflichtung wahr ist, aber die automatische Verifikation nicht“ {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

Drei Hebel:
1. **Ein reines Hilfsprädikat hinzufügen**, das die zentrale Eigenschaft benennt,
   damit der Verifizierer das Fragment wiederverwenden kann, statt es neu herzuleiten.
2. **Einen Hinweis über `have` angeben** innerhalb eines Beweisblocks:
   `have h: x < y by auto;`.
3. **Auf `@verify(proof)` hochstufen** (oder auf `@verify(certified)`, wenn Sie
   zusätzlich ein exportierbares Beweiszertifikat benötigen) und den Taktikbeweis
   explizit verfassen.

### „Funktion kann nicht reflektiert werden — NotReflectable“ {#cannot-reflect-a-reflected-function-notreflectable}

Die Funktion hat die Korrektheitsprüfung (rein + total + abgeschlossen) verletzt.
Prüfen Sie:
- Rein: kein I/O, keine Mutation, kein Kontext.
- Total: deckt jede Eingabe ab. Verwenden Sie bei Rekursion ein `decreases`-Maß.
- Abgeschlossen: keine erfassten freien Variablen aus der Umgebung.

Siehe [Verfeinerungsreflektion → Einschränkungen](/de/docs/verification/refinement-reflection).

## Laufzeitprobleme {#runtime-issues}

### „UseAfterFreeError“ {#useafterfreeerror}

CBGR hat eine hängende Referenz oder einen ungültigen Generations-/Epochen-Header
abgefangen. `UseAfterFreeError` enthält:
- Den Namen des Zieltyps (`type_name`).
- Die erwartete Generation und Epoche (`expected_gen`, `expected_epoch`)
  im Vergleich zum beobachteten `(actual_gen, actual_epoch)`-Paar (`actual`).
- Eine diagnostische Beschreibung (`description`).

Dies deutet meist auf eine `&unsafe T`-Referenz hin, die über die Lebensdauer
ihres Ziels hinaus gehalten wurde, auf ein Zurücksetzen einer Arena bei noch
aktivem Handle oder auf eine Referenz, die ihre Allokation überlebt hat. Prüfen
Sie den `SAFETY`-Kommentar jedes `&unsafe`-Blocks und stellen Sie sicher, dass
die behauptete Invariante tatsächlich gilt.

### „stack overflow“ (Stapelüberlauf) {#stack-overflow}

Tiefe Rekursion. Entweder:
- Als Iteration mit expliziter Arbeitsliste neu schreiben.
- Die Stack-Größe gestarteter Tasks in `verum.toml` erhöhen:
  `[runtime] task_stack_size = 4_194_304` (0 nutzt den Betriebssystem-Standard).
- Ein Trampolin / Continuation-Passing-Style für gegenseitig rekursive
  Aufrufketten verwenden.

### „attempt to panic during panic“ (Panik während einer Panik) {#attempt-to-panic-during-panic}

Ein Destruktor (`fn drop`) hat eine Panik ausgelöst, während der Prozess bereits
abwickelte. Machen Sie `drop` unfehlbar: fangen oder protokollieren Sie Fehler darin,
propagieren Sie sie nicht.

### „Nursery-Task hat eine Panik ausgelöst“ {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

Mit `on_error: cancel_all` werden Geschwister-Tasks abgebrochen und die Nursery
gibt `NurseryError.Panic(msg)` zurück. Fangen Sie den Fehler mit
`recover { NurseryError.Panic(msg) => ... }` ab, falls die Panik behebbar ist;
andernfalls lassen Sie ihn weiterlaufen.

## Performance-Probleme {#performance-issues}

### „Meine Hot Loop ist langsam“ {#my-hot-loop-is-slow}

Führen Sie `verum analyze --escape` aus, um CBGR-Hochstufungsraten zu prüfen und
zu sehen, warum einzelne Referenzen auf Tier 0 verblieben sind:

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

Eine niedrige Hochstufungsrate bedeutet, dass die meisten `&T`-Referenzen
Laufzeitprüfungen ausführen. Optionen:
1. So umstrukturieren, dass Referenzen nicht entkommen — zum Beispiel durch
   Iteration über eine lokale Sammlung oder ein Slice.
2. Explizit `&checked T` anfordern; der Compiler teilt Ihnen dann
   mit, warum er die Sicherheit nicht beweisen kann.
3. Für nachweislich heiße innere Schleifen `&unsafe T` mit einer
   `// SAFETY: ...`-Begründung verwenden.

### „Der Build ist langsam“ {#build-is-slow}

```bash
verum build --timings
```

gibt die Zeiten pro Phase aus. Übliche Verursacher:
- Vertrags- und Verfeinerungsverifikation bei einer großen Datei mit vielen
  `@verify(formal)`-Funktionen: beschränken Sie die formale Verifikation auf
  kritische Funktionen oder definieren Sie benannte `[verify.profiles.<name>]`-Profile
  in `verum.toml` und wählen Sie diese mit `verum verify --verify-profile <name>` aus.
- AOT-LLVM-Codegenerierung bei einem großen Cog: erhöhen Sie `codegen_units`
  in `[profile.release]` (mehr Parallelität, etwas weniger einheitsübergreifendes
  Inlining).

### „Release-Binary ist zu groß“ {#release-binary-too-large}

Passen Sie Release-Optimierung und LTO in `verum.toml` an:

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

Entfernen Sie Symbole zur Build-Zeit über CLI-Flags:

```bash
verum build --release --lto full --strip
```

Geben Sie den VBC mit `verum build --emit-vbc` aus und untersuchen Sie das
ausgegebene `.vbc.txt`-Disassembly auf überdimensionierte Funktionen (eine stark
ausufernde Makro-Expansion ist eine häufige Ursache).

## Toolchain-Probleme {#toolchain-issues}

### „verum: command not found“ nach der Installation {#verum-command-not-found-after-install}

Der Installer legt das Binary unter `~/.verum/bin` ab. Fügen Sie es zu `PATH` hinzu:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### „verum.toml not found“ {#verum-toml-not-found}

Sie führen `verum build` außerhalb eines Projektverzeichnisses aus. Wechseln Sie
entweder mit `cd` in das Projektverzeichnis oder übergeben Sie den Projektpfad
(oder die `.vr`-Datei) als Positionsargument: `verum build path/to/project`.

### „LSP reagiert nicht“ {#lsp-not-responding}

Prüfen Sie in Ihrem Editor den Ausgabekanal des Verum Language Server (zum
Beispiel Ausgabe → Verum Language Server in VS Code oder `:LspLog` in Neovim).
Übliche Ursachen:
- Falsches `verum`-Binary im `PATH`; prüfen Sie `verum --version`.
- Workspace ohne `verum.toml`; der LSP benötigt ein Projekt-Stammverzeichnis.
- Großes Projekt beim ersten Öffnen; die initiale Indexierung kann einige
  Dutzend Sekunden dauern.

### „`@verify(proof)` oder `@verify(certified)` benötigt einen Beweis-Term“ {#verify-proof-or-verify-certified-needs-a-proof-term}

Strategien, die kernelgeprüfte Beweis-Terme verlangen, weisen Deklarationen
zurück, deren Verpflichtungen ohne Beweisrumpf nicht entladen werden können.
Beginnen Sie beim Theorem oder Lemma mit `proof by auto;` und verfeinern Sie
schrittweise mithilfe von Taktiken (`have`, `induction`, `rewrite`, `smt`).
Siehe [Verifikation → Beweise](/de/docs/verification/proofs).

## Paketierungsprobleme {#packaging-issues}

### „Prüfsummenabweichung im Publikationsarchiv“ {#publication-archive-checksum-mismatch}

Der Client hasht die exakten Bytes des Quellarchivs und vergleicht das Ergebnis vor
dem Senden einer HTTP-Anfrage mit der Prüfsumme in den Publikationsmetadaten. Erstellen
Sie das Archiv und seine Metadaten gemeinsam neu und stellen Sie sicher, dass sich das
Archiv zwischen der Berechnung seines Digests und dem Hochladen nicht ändert.

Ein Registry-Versionskonflikt ist eine separate Antwort vom Server. Siehe
[Veröffentlichen](/de/docs/tooling/cog-packages#publishing) für die Client-Prüfungen und
die Grenzen der Registry-Integration.

### „Versionskonflikt bei Abhängigkeiten“ {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Gleichen Sie die Versionsbedingungen unter `[dependencies]` zwischen den Cogs ab
(indem Sie beispielsweise `cog-a` auf eine zu `2.0` kompatible Version
aktualisieren oder eine kompatible `cog-b`-Version wählen) und aktualisieren Sie
anschließend `Verum.lock` mit `verum deps update`.

## Compiler-Abstürze (Panics, SIGSEGV, …) {#compiler-crashes-panics-sigsegv}

Wenn `verum` abstürzt — eine Panik auslöst oder mit `[1] … segmentation fault` abbricht —
hat die Toolchain die Details bereits erfasst. Führen Sie den Befehl nicht erneut mit
eigener Protokollierung aus; lesen Sie einfach den Bericht, den der Reporter gerade geschrieben hat.

### Bericht lokalisieren {#locate-the-report}

```bash
verum diagnose list
```

Jede Zeile zeigt den Berichtspfad, die Art (`panic` vs. fatales Signal),
die Meldung, die Build-Identität und die *zuletzt bekannte Phase* der
Kompilierungspipeline. Diese Phase reicht meist aus, um den Absturz zu kategorisieren.

### Den neuesten Bericht lesen {#read-the-most-recent-report}

```bash
verum diagnose show                       # vollständige menschenlesbare Form
verum diagnose show --json                # strukturierte Form
verum diagnose show --scrub-paths         # sicher für öffentliche Veröffentlichung
```

Der Bericht enthält:

- den exakten `verum …`-Befehl, das Arbeitsverzeichnis (`cwd`) und die gefilterte Umgebung (`env`);
- die Build-Identität (`verum`-Version, Git-SHA, Profil, Target,
  `rustc`-Version) — ausreichend, damit jeder den Build reproduzieren kann;
- eine Breadcrumb-Spur hinunter bis zur fehlschlagenden Phase
  (z. B. `compiler.phase.generate_native`, `compiler.phase.verify`);
- einen Rust-Backtrace.

Wenn der Backtrace nur gemangelte LLVM-Symbole zeigt, bauen Sie mit dem
Profil `release-debug-tables` neu und versuchen Sie es erneut — Zeilentabellen landen in einem
externen `.dSYM`- / `.dwp`-Bundle und der Reporter bindet sie
automatisch ein:

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # Absturz reproduzieren
verum diagnose show                              # file:line wird nun aufgelöst
```

### Ein Issue melden {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # tar.gz zum Anhängen
verum diagnose submit --dry-run                  # oder gh das erledigen lassen
```

`submit` erstellt über die `gh`-CLI ein GitHub-Issue, vorausgefüllt
mit der Zusammenfassung des neuesten Berichts (Pfade bereinigt). Siehe
**[Tooling → Absturzdiagnose](/de/docs/tooling/diagnostics)** für den
vollständigen Ablauf.

## Weitere Hilfe erhalten {#getting-more-help}

- `verum explain E####` — ausführliche Erklärung eines Diagnosecodes.
- [Absturzdiagnose](/de/docs/tooling/diagnostics) — Berichte,
  Breadcrumbs, Signalbehandlung.
- [Glossar](/de/docs/reference/glossary) — jeder Begriff definiert.
- [FAQ](/de/docs/guides/faq) — häufige konzeptionelle Fragen.
- GitHub Discussions im Projekt-Repository
- IRC / Matrix: #verum auf libera.chat
