---
sidebar_position: 4
title: Fehlerbehebung
description: Häufige Fehler und wie Sie sie beheben.
locale: "de"
canonicalId: "guides/troubleshooting"
canonicalSha256: "8cab7c3adac74881"
slug: "/de/docs/guides/troubleshooting"
---

# Fehlerbehebung {#troubleshooting}

Kurze Lösungsrezepte für häufige Fehler. Für einen bestimmten Fehlercode führen Sie
`verum explain V####` aus.

## Build-Fehler {#build-errors}

### Verfeinerung an der Aufrufstelle verletzt {#refinement-violated-at-call-site}

**Dieser Abschnitt zeigte zuvor ein erfundenes Protokoll für diesen
Fehler und wurde vollständig korrigiert statt nur nachgebessert.** Direkt getestet:
Eine Funktion, die `b != 0` erfordert und mit dem Literal `0` aufgerufen wird,
meldete unter `verum verify` den Status `Proved` — keinen Fehlschlag. Die zugrunde
liegende Behauptung („der SMT-Solver weist eine nicht nachgewiesene Verpflichtung an
der Aufrufstelle zurück“) lässt sich daher derzeit nicht reproduzieren, unabhängig
davon, wie die Fehlerausgabe aussehen würde. Falls Sie auf einen tatsächlichen Fall
dieser Art stoßen, ist die echte Ausgabe von `verum verify` ein funktionsbezogener
Bericht mit einem rohen Gegenbeispiel und kein im Quellcode verankerter
`error[...]`-Block — siehe [Tooling → LSP](/de/docs/tooling/lsp#diagnostics) für
ein erfasstes Beispiel der tatsächlichen Form (für eine Nachbedingung, nicht für
eine Vorbedingung — diese Hälfte ist unabhängig bestätigt).

Wenn weder das Eingrenzen des Werts vor dem Aufruf (`if input != 0 { divide(10,
input) }`) noch das Ändern des Parametertyps auf `Int { self != 0 }` das beobachtete
Problem behebt, sind Sie auf etwas gestoßen, das eher eine Fehlermeldung wert ist
als ein bekanntes Muster.

### `[V5201]: cannot prove reference is safe for &checked T` {#v5201-cannot-prove-reference-is-safe-for-checked-t}

Die Escape-Analyse konnte eine `&T`-Referenz nicht zu `&checked T` hochstufen. Entweder:
1. Verzichten Sie auf `checked` — und akzeptieren Sie die Laufzeitprüfung (1,2–1,7 ns); *oder*
2. Strukturieren Sie den Aufruf so um, dass das Ziel der Referenz nachweislich lokal bleibt.

### `[V4101]: non-exhaustive patterns` {#v4101-non-exhaustive-patterns}

Fügen Sie die fehlenden Zweige hinzu. Der Compiler gibt aus, was fehlt:

```
note: pattern `Err(ConnectionError.Timeout { .. })` not covered
```

### `[V1001]: `mount` target not found` {#v1001-mount-target-not-found}

Tippfehler im Pfad, oder die Abhängigkeit ist nicht in `verum.toml` deklariert.
Führen Sie `verum check` aus — der Befehl validiert Importe vor dem Kompilieren.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

Auf Ihrer Plattform fehlt ein Linker. Unter Debian/Ubuntu:
`apt install build-essential`; unter Arch: `pacman -S base-devel`; unter
macOS: `xcode-select --install`.

## SMT-Probleme {#smt-issues}

### „Zeitüberschreitung des Solvers“ {#the-solver-timed-out}

Das Standard-Timeout beträgt 5 s pro Verpflichtung. Ursachen:
- Unbeschränkter Quantor: `forall x: Int. P(x)` → schränken Sie ihn ein — `forall x in 0..n. P(x)`.
- Starke Nichtlinearität: Eskalieren Sie auf `@verify(thorough)` — dabei läuft der
  Standard-Adapter im Wettlauf mit einem CAD-fähigen Adapter (besser bei nichtlinearer Arithmetik).
- Veraltetes zwischengespeichertes Ergebnis: `verum clean` ausführen und erneut versuchen.

Pro Projekt erhöhen: `verum.toml [verify] solver_timeout_ms = 30_000`.

### „Solver sind sich bei einer Verpflichtung uneinig“ {#solvers-disagreed-on-obligation}

Bei einem Portfolio-Lauf widersprachen sich zwei Adapter. Sehr selten — meist ein
Solver-Fehler. Melden Sie dies mit dem fehlschlagenden Quellcode und dem Prover-Trace
(`VERUM_TRACE_PROOFS=1 verum verify …`),
damit das Verum-Team das Problem upstream melden kann.

### „Ich sehe, dass meine Verpflichtung wahr ist, aber der Solver nicht“ {#i-can-see-my-obligation-is-true-but-the-solver-can-t}

Drei Hebel:
1. **Ein reines Hilfsprädikat hinzufügen**, das das zentrale Prädikat benennt. Der Solver
   kann das Fragment dann wiederverwenden, statt es neu herzuleiten.
2. **Einen Hinweis über `have` angeben** innerhalb eines Beweisblocks:
   `have h: x < y by auto;`.
3. **Auf `@verify(certified)` hochstufen** und den Beweis manuell verfassen.

### „Funktion kann nicht reflektiert werden — NotReflectable“ {#cannot-reflect-a-reflected-function-notreflectable}

Die Funktion hat die Korrektheitsprüfung (rein + total + abgeschlossen) verletzt.
Prüfen Sie:
- Rein: kein I/O, keine Mutation, kein Kontext.
- Total: deckt jede Eingabe ab. Verwenden Sie bei Rekursion ein `decreases`-Maß.
- Abgeschlossen: keine erfassten freien Variablen aus der Umgebung.

Siehe [Verfeinerungsreflektion → Einschränkungen](/de/docs/verification/refinement-reflection).

## Laufzeitprobleme {#runtime-issues}

### „UseAfterFreeError“ {#useafterfreeerror}

CBGR (Capability-basierte Generationenreferenzen) hat eine hängende Referenz abgefangen. Der Fehler enthält:
- Die Zeigeradresse.
- Die erwartete gegenüber der tatsächlichen Generation + Epoche.
- Einen Stacktrace bei der Erstellung und bei der versuchten Dereferenzierung.

Bedeutet fast immer, dass eine `&unsafe T`-Referenz über die Lebensdauer ihres
Ziels hinaus gehalten wurde oder eine Referenz in einer statischen/globalen Variable
gespeichert wurde und die Allokation überlebt hat. Prüfen Sie den `SAFETY`-Kommentar
des `&unsafe`-Blocks; stellen Sie sicher, dass die behauptete Invariante tatsächlich gilt.

### „stack overflow“ (Stapelüberlauf) {#stack-overflow}

Tiefe Rekursion. Entweder:
- Als Iteration neu schreiben.
- Stack-Größe erhöhen: `verum.toml [runtime] stack_size = 4_194_304`.
- Ein Trampolin / CPS für gegenseitig rekursive Aufrufketten verwenden.

### „attempt to panic during panic“ (Panik während einer Panik) {#attempt-to-panic-during-panic}

Ein Destruktor (`fn drop`) hat eine Panik ausgelöst, während der Prozess bereits
abwickelte. Machen Sie `drop` unfehlbar: fangen oder protokollieren Sie Fehler darin,
propagieren Sie sie nicht.

### „Nursery-Task hat eine Panik ausgelöst“ {#nursery-task-panicked}

```
NurseryError.Panic { task_name, info }
```

Mit `on_error: cancel_all` werden Geschwister-Tasks abgebrochen; die Nursery
gibt den Fehler zurück. Fangen Sie ihn mit `recover { NurseryError.Panic(_) => ... }` ab,
falls die Panik behebbar ist; andernfalls lassen Sie ihn weiterlaufen.

## Performance-Probleme {#performance-issues}

### „Meine Hot Loop ist langsam“ {#my-hot-loop-is-slow}

Führen Sie `verum analyze --escape` aus:

```
function          total   tier0   tier1   tier2   promoted
tight_loop           48      45       3       0     3/48 (6.3%)
```

Eine niedrige Hochstufungsrate bedeutet, dass die meisten `&T`-Referenzen
Laufzeitprüfungen ausführen. Optionen:
1. So umstrukturieren, dass Referenzen nicht entkommen — zum Beispiel durch
   Iteration über ein lokales Array.
2. Explizit `&checked T` anfordern; der Compiler teilt Ihnen dann
   genau mit, warum er die Sicherheit nicht beweisen kann.
3. Für nachweislich heiße innere Schleifen `&unsafe T` mit einem begründenden
   `SAFETY`-Block verwenden.

### „Der Build ist langsam“ {#build-is-slow}

```bash
verum build --timings
```

zeigt die Zeit pro Phase. Übliche Verursacher:
- Phase 3a (Verträge) oder Phase 4 (Verfeinerungsverifikation) bei einer großen
  Datei mit vielen `@verify(formal)`-Funktionen: grenzen Sie ein, was SMT benötigt,
  oder erhöhen Sie `[verify] solver_timeout_ms` gezielt über `[verify.modules.*]`
  nur für die Funktionen, die es benötigen.
- Phase 7 (AOT: VBC → LLVM) bei einem großen Cog: erhöhen Sie `codegen_units`
  in `[profile.release]` (mehr Parallelität, etwas weniger Inlining).

### „Release-Binary ist zu groß“ {#release-binary-too-large}

```toml
[profile.release]
optimize = "aggressive"
lto      = "full"
strip    = true
panic    = "abort"
```

Geben Sie den VBC (Verum Bytecode) mit `verum build --emit-vbc` aus und untersuchen Sie
`target/release/*.vbc.txt` auf überdimensionierte Funktionen
(eine stark ausufernde Makro-Expansion ist eine häufige Ursache).

## Toolchain-Probleme {#toolchain-issues}

### „verum: command not found“ nach der Installation {#verum-command-not-found-after-install}

Der Installer legt das Binary unter `~/.verum/bin` ab. Fügen Sie es zu `PATH` hinzu:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### „verum.toml not found“ {#verum-toml-not-found}

Sie führen `verum build` außerhalb eines Projektverzeichnisses aus. Wechseln Sie
entweder mit `cd` in eines hinein oder übergeben Sie `--manifest-path path/to/verum.toml`.

### „LSP reagiert nicht“ {#lsp-not-responding}

Prüfen Sie in Ihrem Editor das Protokoll: Befehl `VerumLSPLog` in VS Code oder
`:LspLog` in Neovim. Übliche Ursachen:
- Falsches `verum`-Binary im `PATH`; prüfen Sie `verum --version`.
- Workspace ohne `verum.toml`; der LSP benötigt ein Projekt-Stammverzeichnis.
- Sehr großes Projekt beim ersten Öffnen; die initiale Indexierung kann einige
  Dutzend Sekunden dauern.

### „`@verify(certified)` benötigt einen Beweis-Term, aber ich habe keinen angegeben“ {#verify-certified-needs-a-proof-term-but-i-didn-t-supply-one}

Das zuvor hier gezeigte Protokoll wurde nicht unabhängig erneut
verifiziert, bevor sich die anderen `error[V####]`-Beispiele dieser Seite
als der Form nach erfunden herausstellten (siehe den Hinweis oben); daher
wurde es entfernt, statt ungeprüft übernommen zu werden. Wenn `@verify(certified)`
eine Deklaration ohne Beweis-Term ablehnt, beginnen Sie mit `proof by auto`
und verfeinern Sie von dort aus. Siehe
[Verifikation → Beweise](/de/docs/verification/proofs).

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

```
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Aktualisieren Sie `cog-a`, um serde 2.0 zu verwenden (sofern verfügbar), oder fixieren Sie
`cog-b` unter `[overrides]` auf eine mit serde 1.4 kompatible Version.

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

- `verum explain V####` — ausführliche Erklärung eines Fehlercodes.
- [Absturzdiagnose](/de/docs/tooling/diagnostics) — Berichte,
  Breadcrumbs, Signalbehandlung.
- [Glossar](/de/docs/reference/glossary) — jeder Begriff definiert.
- [FAQ](/de/docs/guides/faq) — häufige konzeptionelle Fragen.
- GitHub Discussions im Projekt-Repository
- IRC / Matrix: #verum auf libera.chat
