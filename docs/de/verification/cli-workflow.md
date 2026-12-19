---
sidebar_position: 13
title: "CLI-Workflow"
description: "Verum-Dokumentation: CLI-Workflow."
locale: "de"
canonicalId: "verification/cli-workflow"
canonicalSha256: "5563cf698f8b6da8"
slug: "/de/docs/verification/cli-workflow"
---

# CLI-Workflow {#cli-workflow}

> Jede in diesem Abschnitt dokumentierte Verifikationsfähigkeit ist
> über die Kommandozeile erreichbar. Diese Seite ist die einzige
> Referenz: jedes Flag, jeder Unterbefehl und jedes Zusammenspiel
> zwischen ihnen.

Wenn Sie neu bei der Verum-CLI sind, lesen Sie zuerst
[Tooling → CLI](../tooling/cli.md) für einen Überblick über den
gesamten Befehlssatz. Diese Seite setzt voraus, dass Sie wissen, wie
`verum` ausgeführt wird, und konzentriert sich auf die
**Verifikations-Teilmenge**.

---

## 1. Befehlsübersicht {#1-command-overview}

Die CLI-Einstiegspunkte, die die Verifikation berühren:

| Befehl            | Zweck                                                              | Hier behandelt? |
|-------------------|--------------------------------------------------------------------|-----------------|
| `verum check`     | Nur Typprüfung (keine Code-Erzeugung, optional Verfeinerungsprüfung). | §2           |
| `verum verify`    | Vollständige Verifikation; der Flaggschiff-Befehl.                 | §3, §4          |
| `verum analyze`   | Suite für statische Analyse (Escape, Kontext, Verfeinerungsabdeckung). | §5          |
| `verum smt-stats` | Telemetrie-Ausgabe aus dem Sitzungsstatistik-Cache.                | §6              |
| `verum smt-info`  | Bericht über SMT-Backend-Verknüpfung / Version / Fähigkeiten.      | §7              |
| `verum audit`     | Aufzählung der Vertrauensgrenzen (Framework-Axiome, Admits, Kernel-Regeln). | §8     |
| `verum extract`   | Curry-Howard-Programmextraktion aus konstruktiven Beweisen nach Verum/OCaml/Lean/Coq. | [Programmextraktion](./program-extraction.md) |
| `verum export`    | Export von Beweiszertifikaten an externe Beweiser (Lean / Coq / Dedukti / Metamath). | [Beweisexport](./proof-export.md) |

Jedes in diesem Dokument beschriebene Flag, jeder Unterbefehl und
jedes Ausgabeformat ist Teil der ausgelieferten CLI-Oberfläche.

---

## 2. `verum check` — Typprüfung mit optionaler Verfeinerung {#2-verum-check-type-check-with-optional-refinement}

```bash
verum check [FILE] [OPTIONS]
```

### Flags {#flags}

| Flag            | Standard | Wirkung                                                     |
|-----------------|----------|-------------------------------------------------------------|
| `--strict`      | —        | **Nicht akzeptiert.** `verum check` lehnt es ab.            |
| `--verbose`     | aus      | Zeiten pro Modul und Cache-Treffer ausgeben.                |
| `--no-stdlib`   | —        | **Nicht akzeptiert.** `verum check` lehnt es ab.            |

### Exit-Codes {#exit-codes}

| Code | Bedeutung                                                                     |
|------|-------------------------------------------------------------------------------|
| 0    | Typprüfung bestanden; bei `--strict` alle Verfeinerungsverpflichtungen entlastet. |
| 1    | Typfehler.                                                                    |
| 2    | Fehlschlag des Verfeinerungsbeweises unter `--strict`.                        |

`check` ist etwa 10–100× schneller als `verify`, weil es die
vollständige Verifikationspipeline überspringt (SMT wird nur für
Verfeinerungen bei `--strict` aufgerufen). Nutzen Sie es in schnellen
CI-Schleifen.

---

## 3. `verum verify` — Flaggschiff-Verifikation {#3-verum-verify-flagship-verification}

```bash
verum verify [TARGET] [OPTIONS]
```

`TARGET` kann eine Datei, ein Verzeichnis (rekursiv verifiziert) oder
ein Projektwurzelverzeichnis sein.

### Modus-Flags (Schicht 1: `VerificationLevel`) {#mode-flags-layer-1-verificationlevel}

| Flag                  | Bildet ab auf           | Bedeutung                                                      |
|-----------------------|-------------------------|----------------------------------------------------------------|
| `--mode runtime`      | `Runtime`               | Kein SMT; Laufzeit-Assertions kompilieren. (`check` ist meist besser.) |
| `--mode static`       | `Static` (Standard)     | SMT; Build bei unbeweisbaren Verpflichtungen abbrechen.        |
| `--mode proof`        | `Proof`                 | SMT + Kernel-Replay; Zertifikate nach `target/proofs/` ausgeben. |
| `--mode cubical`      | cubical Kernel-Regeln   | `HComp` / `Transp` / `Glue` / `PathTy`-Kernel-Regeln für Pfadtyp-Schließen aktivieren. |
| `--mode dependent`    | Π/Σ-Taktiken            | Abhängige Typ-Taktiken über Π / Σ / induktiven Typen aktivieren. |

### Strategie-Flags (Schicht 2: `VerifyStrategy`) {#strategy-flags-layer-2-verifystrategy}

:::caution{title="`--strategy` wird nicht akzeptiert"}
`verum verify --strategy fast file.vr` beendet sich mit
`error: unexpected argument '--strategy' found`. Die gesamte Tabelle
unten beschreibt eine Schicht, die die ausgelieferte CLI nicht
freigibt — sie wird beibehalten, weil die Strategienamen diejenigen
sind, die die Verifikations-Engine intern verwendet, nicht weil Sie
eine davon auf der Kommandozeile auswählen könnten.

Was `verum verify` für diese Achse heute akzeptiert, sind `--mode`
(`runtime` / `static` / `proof` / `cubical` / `dependent`), `--solver`,
`--timeout` und `--budget`.
:::

| Flag                          | Bildet ab auf           | Zeitlimit | Extras                              |
|-------------------------------|-------------------------|-----------|-------------------------------------|
| `--strategy fast`             | `Fast`                  | 3 s       | Nur statische Kodierung.            |
| `--strategy static` (Standard)| `Static`                | 30 s      | Einzelner Solver-Aufruf.            |
| `--strategy formal`           | `Formal`                | 60 s      | Vollständige Taktikbibliothek.      |
| `--strategy thorough`         | `Thorough`              | 300 s     | Portfolio-Wettlauf über Solver-Adapter. |
| `--strategy certified`        | `Certified`             | 300 s     | Portfolio + Kernel-Replay + Kreuzvalidierung. |
| `--strategy synthesize`       | `Synthesize`            | 600 s     | SyGuS-Rumpfsynthese (erfordert `synth-fun` in der Verpflichtung). |

### Solver-Auswahl {#solver-selection}

| Flag                | Bedeutung                                                     |
|---------------------|---------------------------------------------------------------|
| `--solver auto`     | Capability-Router entscheidet (Standard).                     |
| `--solver smt-backend`| Konfigurierten SMT-Adapter für jede Verpflichtung erzwingen. |
| `--solver portfolio`| Paralleler Wettlauf, erstes `unsat` gewinnt.                  |
| `--solver capability`| Expliziter Aufruf des Capability-Routers (Diagnose).         |

### Zeitlimit und Budget {#timeout-and-budget}

| Flag                          | Bedeutung                                                      |
|-------------------------------|----------------------------------------------------------------|
| `--timeout 60`                | Zeitlimit pro Verpflichtung (Sekunden). Überschreibt den Strategie-Standard. |
| `--budget 5m`                 | Gesamtzeitbudget für den gesamten `verify`-Lauf.               |
| `--budget-policy {fail,skip}` | **Nicht akzeptiert.** `--budget` wird akzeptiert; der Policy-Schalter nicht. |

### Gegenbeispiele {#counterexamples}

Siehe auch [Gegenbeispiele](./counterexamples.md).

| Flag                                                 | Bedeutung                                                     |
|------------------------------------------------------|---------------------------------------------------------------|
| `--counterexample {none,minimal,standard,full,json}` | **Nicht akzeptiert.** Ausführlichkeit der Gegenbeispiele pro Fehlschlag. |
| `--minimize-timeout 30`                              | **Nicht akzeptiert.** Delta-Debugging-Budget pro Gegenbeispiel. |

### Profiling {#profiling}

| Flag                   | Bedeutung                                                                       |
|------------------------|---------------------------------------------------------------------------------|
| `--profile`            | Zeit pro Funktion auf `stderr` ausgeben.                                        |
| `--show-cost`          | Kosten der Theorietaxonomie pro Verpflichtung ausgeben. (Singular — `--show-costs` wird abgelehnt.) |
| `--profile-obligation` | Aufschlüsselungstabelle pro Verpflichtung (langsamste 10 Verpflichtungen, Zeit-ms + Anteil-%). Impliziert `--profile`. |

### Export {#export}

| Flag                               | Bedeutung                                                  |
|------------------------------------|------------------------------------------------------------|
| `verum export --to lean -o PATH`   | Nur-Aussage-Zertifikate für Lean 4 (`axiom` / `theorem … := sorry`). |
| `verum export --to coq -o PATH`    | Nur-Aussage-Zertifikate für Coq (`Axiom` / `Theorem … Admitted.`). |
| `verum export --to dedukti -o PATH`| Aussagen im neutralen Austauschformat `name : type.`.      |
| `verum export --to metamath -o PATH`| Metamath-Grundgerüst `$a` / `$p … $= ? $.`.                |
| `verum export-proofs --to FMT`     | Alias für `verum export --to FMT`.                         |

Die werkzeugübergreifende Nachprüfung läuft wöchentlich über den
GitHub-Actions-Workflow `cert-interop.yml` — er exportiert alle vier
Formate, leitet sie durch `lean4` / `coqc` / `dkcheck` / `mmverify.py`
und veröffentlicht eine Markdown-Matrixzusammenfassung.

### Vergleichs- und interaktive Modi {#comparison-and-interactive-modes}

| Flag              | Bedeutung                                                     |
|-------------------|---------------------------------------------------------------|
| `--compare-modes` | Fast/Static/Formal/Thorough nebeneinander ausführen; Deltas berichten. |
| `--interactive`   | Nach dem ersten Fehlschlag in die REPL wechseln; `help` zeigt Befehle. |

### Leiter-Dispatch (`--ladder`) {#ladder-dispatch-ladder}

Leitet jede `@verify(strategy)`-Annotation im Projekt über den
typisierten 13-Strategien-Leiter-Dispatcher
(`verum_verification::ladder_dispatch::DefaultLadderDispatcher`).

| Flag | Bedeutung |
|---|---|
| `--ladder` | Standard-Verifikation abkürzen und Leiter-Urteile pro Theorem ausgeben. |
| `--ladder-format plain\|json` | Ausgabeformat (Standard `plain`). |

Urteile pro Theorem:

- **Closed** — vom Kernel unter der angeforderten Strategie akzeptiert.
- **Open** — vom Kernel abgelehnt; nennt einen konkreten Fehlergrund.
- **DispatchPending** — Strategie ist annotiert, aber der V0-Dispatcher
  hat noch kein Backend (beratend; Exit nicht fatal).
- **Timeout** — Strategie hat ihr Budget überschritten (harter Fehlschlag).

Der Exit-Code ist nur bei Open / Timeout ungleich Null — DispatchPending
ist für die 11 Strategien zu erwarten, die sich noch im aktuellen
Framework-Hochlauf befinden (Fast, Formal, Proof, Thorough, Reliable,
Certified, CoherentStatic, CoherentRuntime, Coherent, ComplexityTyped,
Synthesize). V0 implementiert nur Runtime + Static Ende-zu-Ende; der
typisierte Bestätigungsvertrag ist das, was Ihnen die Leiter heute
bietet.

Plain-Ausgabe:

```
Ladder dispatch — per-theorem @verify(strategy) verdicts

  Theorem / lemma / corollary       Strategy            Verdict             Detail
  ─────────────────────────────────  ──────────────────  ──────────────────  ────────────────────
  ring_add_comm                      formal              dispatch_pending    V1: portfolio SMT
  cbgr_check_runtime                 runtime             closed              runtime-assertion: cbgr_check_runtime (CBGR check fires at call site) (0ms)

  Verdict totals:
    closed              2
    open                0
    dispatch_pending    8
    timeout             0
    total              10

  Files: 14 scanned, 14 parsed, 0 skipped
```

JSON-Struktur:

```json
{
  "schema_version": 1,
  "theorem_count": 10,
  "totals": { "closed": 2, "open": 0, "dispatch_pending": 8, "timeout": 0 },
  "files": { "scanned": 14, "parsed": 14, "skipped": 0 },
  "theorems": [
    { "kind": "theorem", "name": "ring_add_comm",
      "file": "src/algebra.vr", "strategy": "formal",
      "verdict": "dispatch_pending",
      "detail": "V1: portfolio SMT via verum_smt::backend_switcher" }
  ]
}
```

Die ν-Monotonie-Invariante (entlang des monotonen Rückgrats bilden die
`Implemented`-Strategien ein nach unten abgeschlossenes Anfangssegment)
wird zur Audit-Zeit über
`verum_verification::ladder_dispatch::verify_monotonicity`
durchgesetzt.

### Inkrementelle Closure-Cache-Verifikation (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

Urteils-Cache pro Theorem. Theorembeweise, deren Closure-Hash +
Ok-Urteil bereits gecacht sind, werden übersprungen, ohne die
erneute SMT-/Kernel-Prüfung aufzurufen.

| Flag | Bedeutung |
|---|---|
| `--closure-cache` | Cache aktivieren (Standard aus). |
| `--closure-cache-root PATH` | Überschreibt das Standardverzeichnis `<input.parent>/target/.verum_cache/closure-hashes/`. Impliziert `--closure-cache`. |

Die Zusammenfassungszeile des Verify-Laufs enthält Treffer-/Fehl-Telemetrie:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

Der Cache-Schlüssel enthält `verum_kernel::VVA_VERSION` — jede Änderung
einer Kernel-Regel macht ALLE gecachten Einträge bedingungslos ungültig.
Siehe **[Tooling → Inkrementeller Cache](/de/docs/tooling/incremental-cache)**
für die vollständige Referenz (Speicherlayout, JSON-Schema, verteilte
CI-Muster, Trait-Oberfläche).

### Debug-Flags {#debug-flags}

| Flag                       | Bedeutung                                                         |
|----------------------------|-------------------------------------------------------------------|
| `--dump-smt DIR`           | Jede Solver-Abfrage als `DIR/<prefix>-<NNNNN>.smt2` ausgeben.     |
| `--check-smt-formula FILE` | Eine rohe SMT-LIB-2-Datei über den aktuellen Solver erneut prüfen — umgeht die Verum-Pipeline. |
| `--solver-protocol`        | Mit `[→]`/`[←]` präfigierte Solver-Befehle + Urteile nach `stderr` streamen. |
| `--lsp-mode`               | Eine JSON-Diagnose pro Zeile auf `stdout` ausgeben (LSP-verarbeitbar). |
| `--profile-obligation`     | Zeitaufschlüsselung pro Verpflichtung im Haupt-Profilbericht.     |
| `--diff GIT_REF`           | Verifikation auf `.vr`-Dateien beschränken, die seit `GIT_REF` geändert wurden. |
| `--interactive-tactic`     | In eine Taktikkonsole pro Ziel wechseln statt in die Gesamtprogramm-REPL. |
| `--verify-profile NAME`    | Einen `[verify.profiles.<name>]`-Block aus `verum.toml` anwenden. |
| `--smt-proof-preference`   | `smt-backend` — für den Beweisexport zu bevorzugendes Backend.    |

Die drei SMT-Debug-Flags kommunizieren über
Umgebungsvariablen-Seitenkanäle (`VERUM_DUMP_SMT_DIR`,
`VERUM_SOLVER_PROTOCOL`), die die Solver-Backends an ihren
`assert`- / `check_sat`-Grenzen auswerten. `VERUM_LSP_MODE=1` ist das
Umgebungsvariablen-Äquivalent zu `--lsp-mode` für Nicht-CLI-Aufrufer.

### Exit-Codes {#exit-codes-1}

| Code | Bedeutung                                                                        |
|------|----------------------------------------------------------------------------------|
| 0    | Alle Verpflichtungen entlastet (oder alle Fehlschläge weich auf Laufzeit zurückgefallen, falls konfiguriert). |
| 1    | Typfehler.                                                                       |
| 2    | Mindestens eine Verpflichtung fehlgeschlagen (Fehler-Policy).                    |
| 3    | Budget überschritten.                                                            |
| 4    | Solver-Absturz / Backend nicht verfügbar.                                        |

---

## 4. Typische Aufrufe {#4-typical-invocations}

### 4.1 Schnelle CI-Schleife {#4-1-ci-fast-loop}

```bash
verum check
```

Nur Typprüfung, ruft SMT ausschließlich für Verfeinerungen auf,
jeweils 3 s Zeitlimit.

### 4.2 Vollständiger Pre-Commit-Beweis {#4-2-pre-commit-full-proof}

```bash
verum verify --mode static --timeout 60 \
             --export target/verify-ci.json
```

Jede Verfeinerung + `ensures`-Klausel bewiesen; kurze Gegenbeispiele
bei Fehlschlag; JSON-Export für das Dashboard.

### 4.3 Zertifizierung auf Release-Niveau {#4-3-release-grade-certification}

```bash
verum verify --mode proof \
             --budget 30m \
             --profile --show-cost
verum export-proofs --to lean --output target/lean/export.lean
```

Vollständiges Kernel-Replay, Portfolio-Wettlauf, Kreuzvalidierung,
Zertifikate zur Archivierung geschrieben. Budget-begrenzt.

### 4.4 Gezieltes Debugging {#4-4-targeted-debug}

```bash
verum verify --mode static \
             core/math/arith.vr::safe_div \
             --interactive
```

Einzelne Verpflichtung, maximales Detail, Wechsel in den interaktiven
Explorer bei Fehlschlag.

### 4.5 Migrations-Audit {#4-5-migration-audit}

```bash
verum verify --compare-modes core/
```

Führt für jede Verpflichtung in `core/` Fast / Static / Formal /
Thorough aus und berichtet Zeitdeltas — nützlich bei der Entscheidung,
auf welcher Stufe eine gegebene Datei festgeschrieben werden soll.

---

## 5. `verum analyze` — Suite für statische Analyse {#5-verum-analyze-static-analysis-suite}

```bash
verum analyze [OPTIONS]
```

Getrennt vom SMT-Verifikationspfad; diese Prüfungen laufen auf dem
typisierten AST und dem CBGR-Erreichbarkeitsgraphen.

| Flag              | Standard | Wirkung                                                         |
|-------------------|----------|-----------------------------------------------------------------|
| `--escape`        | ein      | Escape-Analyse für die CBGR-Stufenhochsetzung.                  |
| `--context`       | ein      | Nutzung des Kontextsystems (fehlendes `using [...]`, ungenutzter Kontext). |
| `--refinement`    | ein      | Verfeinerungsabdeckung („welche Funktionen Verfeinerungen haben, welche nicht“). |
| `--lifetime`      | —        | **Nicht akzeptiert.** `verum analyze` lehnt es ab.              |
| `--all`           | aus      | Alle Unteranalysen aktivieren.                                  |
| `--json`          | —        | **Nicht akzeptiert.** `verum analyze` lehnt es ab.              |

`analyze` ergänzt `verify`. `verify` beweist, was Sie geschrieben
haben; `analyze` meldet, was Sie schreiben könnten, um stärkere
Garantien zu erhalten.

---

## 6. `verum smt-stats` — Telemetrie {#6-verum-smt-stats-telemetry}

```bash
verum smt-stats [OPTIONS]
```

Liest aus dem Sitzungsstatistik-Cache unter `target/smt_stats.json`.
Nützlich nach einem CI-Lauf, um zu sehen, wo die Zeit geblieben ist.

| Flag          | Wirkung                                            |
|---------------|----------------------------------------------------|
| `--json`      | JSON-Ausgabe.                                      |
| `--reset`     | Cache leeren.                                      |
| `--top N`     | **Nicht akzeptiert.** `verum smt-stats` lehnt es ab. |
| `--by-theory` | **Nicht akzeptiert.** `verum smt-stats` lehnt es ab. |

Beispielausgabe:

```text
SMT statistics — session 2026-04-24 11:32:17
Total obligations: 4,821
Total time:        18m 42s
Cache hits:        2,314  (48%)

By theory:
    LIA                   1,822   avg 11 ms
    nonlinear arith         412   avg 187 ms
    strings                  83   avg 402 ms
    bitvector               301   avg 9 ms
    arrays + LIA            645   avg 24 ms
    quantifiers (FMF)        89   avg 1,201 ms
    mixed theories          152   avg 88 ms

By backend:
    smt-backend         3,945  (82%)   avg 18 ms
    smt-backend         612  (13%)   avg 142 ms
    portfolio    264   (5%)   avg 98 ms

Top 5 slowest:
    1. core/math/real.vr::integral_convergence     12,400 ms
    2. core/math/linalg.vr::eigen_decomp             8,920 ms
    3. ...
```

---

## 7. `verum smt-info` — Backend-Diagnose {#7-verum-smt-info-backend-diagnostics}

```bash
verum smt-info [OPTIONS]
```

Gibt verknüpfte Solver-Versionen, verfügbare Theorien, Taktiken und
Build-Konfiguration aus.

| Flag      | Wirkung       |
|-----------|---------------|
| `--json`  | JSON-Ausgabe. |

Verwenden Sie dies bei Fehlerberichten — die Solver-Version ist das
wichtigste einzelne Kontextdatum.

---

## 8. `verum audit` — Aufzählung der Vertrauensgrenzen {#8-verum-audit-trusted-boundary-enumeration}

```bash
verum audit [OPTIONS]
```

| Flag                        | Wirkung                                                   |
|-----------------------------|-----------------------------------------------------------|
| `--framework-axioms`        | Alle von der öffentlichen API aus erreichbaren `@framework`-markierten Axiome auflisten. |
| `--admits`                  | **Nicht akzeptiert.** `verum audit` lehnt es ab.          |
| `--kernel-rules`            | Die 38 Kernel-Inferenzregeln auflisten (für das Audit). Das TCB-Fragment (Var/Univ/Pi/Lam/App/Sigma/Pair/Fst/Snd) ist die strukturelle Unterliste; cubical-, Verfeinerungs-, Quotienten-, induktive, SMT-/Axiom- und Diakrisis-Regeln bauen darauf auf. Siehe die Beweisbaum-Regeln des Kernels, `KernelRule`. |
| `--cone MODULE`             | **Nicht akzeptiert.** Auf den transitiven Abhängigkeitskegel eines Moduls einschränken. |
| `--format {plain,json}`     | Ausgabeformat.                                            |
| `--since GIT_REF`           | **Nicht akzeptiert.** Diff-Modus gegen eine Git-Referenz. |

Beispiel:

```bash
verum audit --framework-axioms --format json | jq .
```

Gibt JSON aus, das jedes transitiv in `core.math` verwendete
Framework-Axiom samt Zitationen und Framework-IDs auflistet. Nützlich
für Supply-Chain-Prüfungen.

---

## 9. Referenz der Konfigurationsdatei {#9-configuration-file-reference}

`verum.toml` im Projektwurzelverzeichnis legt Standardwerte fest.
Jedes CLI-Flag kann auf Dateiebene mit `@verify(attr = value)` am
Dateianfang oder auf Deklarationsebene mit `@verify(...)` an der
Deklaration überschrieben werden.

```toml
[verify]
mode       = "static"
strategy   = "formal"
timeout    = 60
counterexample = "standard"
budget     = "10m"

[verify.profiles.release]
mode       = "proof"
strategy   = "certified"
timeout    = 300
counterexample = "full"
budget     = "30m"
export-proofs = "target/release/proofs/"

[verify.exclude]
paths = [ "tests/fixtures/**" ]
```

`verum verify --profile release` wählt den Überschreibungsblock
`release`; zusätzlich übergebene CLI-Flags überschreiben einzelne
Einstellungen daraus.

---

## 10. Interoperabilität {#10-interoperability}

### 10.1 Exit-Code-Vertrag {#10-1-exit-code-contract}

Alle `verum verify`- / `verum check`-Läufe halten den Exit-Code-Vertrag
aus §3 ein. CI-Skripte sollten Exit 1 (Benutzer-Typfehler, kein
Fortfahren möglich) von Exit 2 (Beweis fehlgeschlagen, möglicherweise
bekannt unstabil) und Exit 3 (Budget erschöpft, mit größerem Budget
wiederholen) unterscheiden.

### 10.2 Stabilität des JSON-Schemas {#10-2-json-schema-stability}

Die Ausgabe von `--format json` besitzt eine Schemaversion
(`"schema_version": 1`). `verum audit` nimmt `--format {plain,json}`
entgegen; ein bloßes `--json` wird abgelehnt. Das Schema ist stabil;
untersuchen Sie die ausgegebene Struktur, indem Sie
`verum audit --format json` auf einem kleinen Projekt ausführen —
`verum verify` besitzt kein eigenes `--json`. Eine konsolidierte
Referenz liegt unter `docs/architecture/` neben den anderen
Tooling-Schemas.

### 10.3 LSP {#10-3-lsp}

Der [LSP-Server](../tooling/lsp.md) steuert die Verifikation im
Hintergrund für Diagnosen direkt im Editor. `verum verify` besitzt
genau für diesen Aufrufer das Flag `--lsp-mode`. Benutzer können den
LSP-Verifikationsmodus in den Editoreinstellungen anpassen, ohne
`verum.toml` anzufassen.

:::caution{title="Eine frühere Version dieser Seite nannte als LSP-Aufruf"}
`verify --mode static --strategy fast --counterexample=minimal --json`.
Drei dieser vier Flags existieren beim ausgelieferten `verum verify`
nicht; nur `--mode` existiert.
:::

---

## 11. Kurztabelle zur Fehlerbehebung {#11-troubleshooting-quick-table}

| Symptom                                      | Erster Versuch                                        |
|----------------------------------------------|-------------------------------------------------------|
Die Flags in dieser Tabelle werden von der CLI akzeptiert.

| Symptom                                      | Erster Versuch                                        |
|----------------------------------------------|-------------------------------------------------------|
| „Solver timeout“                             | `--timeout 120` oder das Gesamtbudget `--budget` erhöhen |
| „Solver returned unknown“                    | `--solver portfolio` (Wettlauf der Solver-Adapter)    |
| „Counterexample not minimal“                 | Kein Flag steuert dies; `--interactive` zur manuellen Inspektion |
| „Verification is slow“                       | `--profile-obligation` für die zehn langsamsten, dann `verum smt-stats` |
| „Proof works locally, fails in CI“           | `verum smt-info` auf beiden Seiten; Solver-Versionsabweichung prüfen |
| „Failure diagnostic is cryptic“              | `--interactive` (oder `--interactive-tactic`)         |
| „Framework-axiom count rising“               | `verum audit --framework-axioms`                      |
| „Certificates absent after `--mode proof`“   | Sicherstellen, dass `target/proofs/` existiert        |

---

## 12. Siehe auch {#12-see-also}

- [Graduelle Verifikation](./gradual-verification.md) — die beiden
  Schichten hinter `--mode` und `--strategy`.
- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — was die Strategie
  `Certified` unter der Haube tut.
- [SMT-Routing](./smt-routing.md) — wie `--solver auto` Backends
  auswählt.
- [Gegenbeispiele](./counterexamples.md) — Interpretation der
  `--counterexample`-Ausgabe.
- [Tooling → CLI](../tooling/cli.md) — der übrige Teil der
  Verum-CLI-Oberfläche.
