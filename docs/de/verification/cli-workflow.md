---
sidebar_position: 13
title: "CLI-Workflow"
description: "Verum-Verträge prüfen, fehlgeschlagene Beweise untersuchen und JSON-Berichte in der CI zuverlässig auswerten."
locale: "de"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/de/docs/verification/cli-workflow"
---

# CLI-Workflow {#cli-workflow}

Suchen Sie zunächst mit `verum check` nach Syntax- und Typfehlern. Prüfen Sie anschließend mit `verum verify` den Vertrag selbst. Das [Beispiel](#4-typical-invocations) zeigt eine erfüllte und eine verletzte Nachbedingung sowie eine Division durch null.

## Schnellstart {#quick-start}

Speichern Sie dieses eigenständige Modul, um `verum check`, `verum verify` und `verum run --interp` nacheinander zu testen:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Befehlsübersicht {#1-command-overview}

Verwenden Sie beim Entwickeln `check` und `verify`. `analyze` untersucht das Projekt, `audit` die zugrunde liegenden Annahmen. `smt-info` beschreibt die verfügbaren Solver, `smt-stats` liest Telemetriedaten. Weitere Befehle finden Sie in der [CLI-Referenz](../tooling/cli.md).

## 2. `verum check` — Eine Datei oder ein Projekt prüfen {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Flags {#flags}

Bei einer einzelnen Datei beendet `--parse-only` die Prüfung nach der Syntaxanalyse. Verwenden Sie `--script` für eine Datei mit Skriptsyntax oder `--workspace` für einen Arbeitsbereich. Diese beiden Optionen schließen sich aus.

### Exit-Codes {#exit-codes}

Bei Erfolg liefert der Befehl `0`. Ein Kompilierungsfehler bei der Syntax- oder Typprüfung einer Datei liefert `101`. Prüfen Sie bei anderen Fehlercodes die Diagnose.

## 3. `verum verify` — Verträge und Theoreme verifizieren {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

Mit `FILE` prüft der Verifizierer eine Datei. Wählen Sie mit `--function NAME` eine Deklaration aus. Ohne Pfad starten Sie den Befehl im Projektverzeichnis. Führen Sie für getrennte Berichte je Datei einen eigenen Aufruf mit eigenem Ausgabepfad aus.

### Verifikationsmodi {#mode-flags-layer-1-verificationlevel}

Die Voreinstellung ist `--mode proof`. Mit `thorough` oder `certified` wählen Sie die entsprechende Strategie. Bei einzelnen Dateien führen auch `cubical` und `dependent` zur Beweisprüfung. Im Projektmodus `runtime` werden die Dateien ohne Vertragsbeweise geprüft.

### Strategie wählen {#strategy-flags-layer-2-verifystrategy}

`verum verify` lehnt `--mode static` ab und kennt keine Option `--strategy`. Die [Strategieauswahl](#ladder-dispatch-ladder) zeigt, wie die Angaben in `@verify(...)` je Deklaration verarbeitet werden.

### Solver-Auswahl {#solver-selection}

Standardmäßig gilt `--solver auto`. `--solver capability` wählt nach Fähigkeiten des Solvers aus, `--solver portfolio` fordert mehrere Strategien an. Halten Sie für Vergleiche die Auswahl fest.

### Zeitlimit und Budget {#timeout-and-budget}

`--timeout 60` gibt das Zeitlimit des Solvers in Sekunden an. `--budget 5m` begrenzt einen Projektlauf. Bereits laufende Anfragen können später enden. Bei Angabe von `FILE` ignoriert die CLI `--budget` mit einer Warnung.

### Gegenbeispiele {#counterexamples}

Bei `failed` kann `counterexample` ein Modell als Text enthalten. Prüfen Sie die Werte anhand der verletzten Bedingung. Ein fehlendes Modell oder `timeout` belegt kein [Gegenbeispiel](./counterexamples.md).

### Profiling {#profiling}

`--profile` weist die Zeiten für Analyse, Beweisvorbereitung und Verifikation getrennt aus. `--profile-obligation` zeigt zusätzlich bis zu zehn der langsamsten Prüfungen. `--profile-obligation` und `--export PATH` aktivieren jeweils die Profilierung. `--show-cost` ergänzt Empfehlungen.

### Export {#export}

`verum verify FILE --export report.json` schreibt einen Verifikationsbericht. Wählen Sie bei jedem Aufruf einen neuen Pfad, der sich von der Quelldatei unterscheidet. Bei einem frühen Fehler kann ein älterer Bericht unverändert bleiben.

Im Projektbericht steht das Ergebnis jeder Datei in `files[].status`. Die Beweisstrategie steht in `mode`. Hat `mode` den Wert `compare`, steht die Strategie in `comparison_strategy`. `budget_status` hat den Wert `exhausted`, wenn wegen des Zeitlimits eine Datei oder ein Vergleichsschritt (`runtime_check`) mit `skipped_budget` übersprungen wurde. Der Wert `exceeded` bedeutet, dass alle Schritte erst nach Ablauf der Frist abgeschlossen waren. Beide Fälle liefern `105`.

`verum export` und sein Alias `verum export-proofs` unterstützen `typed-ir` und `owl2-fs`. Bei Beweiszertifikaten für Lean, Coq, Agda, Dedukti oder Metamath liefert die CLI vor dem Schreiben `106`. Siehe [Beweisexport](./proof-export.md).

### Vergleichs- und interaktive Modi {#comparison-and-interactive-modes}

Bei Projekten vergleicht `--compare-modes` die Beweisprüfung mit der einfachen Prüfung. `--interactive` und `--interactive-tactic` starten dieselbe interaktive Sitzung. Lassen Sie bei diesen Optionen `FILE` weg.

### Leiter-Dispatch (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` ruft den Strategiedispatcher für das Projekt separat auf. In `theorems[].verdict` kennzeichnen `open` und `timeout` einen Fehler. `dispatch_pending` ist für `thorough` und `certified` ein Fehler, sonst ein Hinweis. Nur `closed` kennzeichnet eine abgeschlossene Beweispflicht.

Ein ausstehender Satz zählt einmal für `pending_strict`, wenn mindestens eine deklarierte Strategie `thorough` oder `certified` ist. In `totals` enthält `dispatch_pending` auch `pending_strict`. Ein positiver Wert von `hard_failures` ergibt Exitcode `105`. `hard_failures = open + timeout + pending_strict`.

### Inkrementelle Closure-Cache-Verifikation (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

Bei Projekten fordert `--closure-cache` die Zwischenspeicherung von Theoremergebnissen an. `--closure-cache-root PATH` legt zusätzlich das Verzeichnis fest. Vergleichen Sie dieselben [Eingaben](../tooling/incremental-cache.md) und prüfen Sie die Cache-Treffer, bevor Sie eine Beschleunigung auf den Cache zurückführen.

### Debug-Flags {#debug-flags}

`--dump-smt DIR` und `--solver-protocol` helfen bei der Analyse von Solver-Anfragen. `--check-smt-formula FILE` prüft separat eine SMT-Formel. `--smt-proof-preference` allein erzeugt kein Zertifikat.

Die mit `--diff` ermittelte Liste geänderter Dateien garantiert keine Beschränkung der Prüfung auf diese Dateien. Geben Sie für eine isolierte Prüfung einen Dateipfad an.

### Exit-Codes {#exit-codes-1}

Ein normaler Aufruf von `verum verify FILE` liefert bei Erfolg `0`. Verifikationsfehler einschließlich verletzter Beweispflichten und Zeitüberschreitungen liefern `105`. Die CLI kann vor der Rückgabe von `105` bereits JSON schreiben. Andere Fehler wie ungültige Argumente können andere Codes haben.

## 4. Drei Verifikationsergebnisse auswerten {#4-typical-invocations}

Speichern Sie den Code als `sample.vr` in einem neuen Verzeichnis. Alle drei Funktionen bestehen die Typprüfung. Nur die erste erfüllt alle Beweispflichten.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Eingabe prüfen {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

Dieser Schritt erkennt Fehler im Quelltext vor der Verifikation.

### 4.2 Den unveränderten Wert prüfen {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

Erwarten Sie `0` und genau einen Eintrag mit `unchanged` in `function` und `proved` in `status`. Der Funktionsrumpf liefert genau den zugesicherten Wert.

### 4.3 Die Nachbedingung widerlegen {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

Erwarten Sie für `broken` den Code `105` und `failed`. Die Funktion liefert weiterhin `x`. Jedes Modell mit `result = x` widerspricht der strikten Ungleichung. Entscheidend ist dieses Verhältnis, die konkrete Zahl kann variieren.

### 4.4 Einen Fehler im Funktionsrumpf finden {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

Erwarten Sie für `quotient` den Code `105` und `failed`. Auch ohne explizite Nachbedingung muss die Division sicher sein. Das Modell zeigt `b = 0`. Schließen Sie null per Vorbedingung aus oder behandeln Sie den Fall im Funktionsrumpf.

Diese Felder stammen aus `results[0]` in `quotient.json`. Das Modell liegt als Text vor und die Formatierung kann variieren.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 Änderungen in der CI prüfen {#4-5-migration-audit}

Prüfen Sie das Original und eine Kopie mit genau einer geänderten Bedingung. Das Original muss bestehen, die geänderte Deklaration muss wie erwartet scheitern und alle übrigen Ergebnisse müssen gleich bleiben. Syntaxfehler, Zeitüberschreitungen oder andere Fehler machen den Test ungültig.

## 5. `verum analyze` — Suite für statische Analyse {#5-verum-analyze-static-analysis-suite}

`--escape` untersucht den Gültigkeitsbereich von Referenzen, `--context` die Kontextnutzung und `--refinement` die Abdeckung durch Verfeinerungen. `--all` fordert alle drei Analysen an.

## 6. `verum smt-stats` — Solver-Statistiken {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` liest gespeicherte Solver-Statistiken. Sichern Sie die Daten vor `--reset`. Eine Sitzung kann mehrere Dateien umfassen.

## 7. `verum smt-info` — Backend-Diagnose {#7-verum-smt-info-backend-diagnostics}

Vergleichen Sie bei abweichenden Ergebnissen für dieselben Eingaben die Ausgabe von `verum smt-info --json` lokal und in der CI.

## 8. `verum audit` — Aufzählung der Vertrauensgrenzen {#8-verum-audit-trusted-boundary-enumeration}

Prüfen Sie mit `verum audit --proof-honesty` die Beweisqualität und mit `--framework-axioms` die Annahmen. `--format json` liefert maschinenlesbare Auditdaten.

## 9. Referenz der Konfigurationsdatei {#9-configuration-file-reference}

Legen Sie in der `verum.toml` des Projekts ein Zeitbudget fest und überschreiben Sie es bei Bedarf in einem benannten Profil.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Wählen Sie das Projektprofil mit `verum verify --verify-profile release`. Ein explizites `--budget` hat Vorrang.

## 10. Interoperabilität {#10-interoperability}

### 10.1 Exit-Code-Vertrag {#10-1-exit-code-contract}

Prüfen Sie in der CI den Exitcode und suchen Sie jede erwartete Deklaration anhand von `results[].function`. Prüfen Sie `status` und gegebenenfalls `diagnostic`. Weisen Sie fehlende und doppelte Ergebnisse zurück.

Zählen Sie `proved` und `tactic_checked` getrennt. `no_obligations` bedeutet, dass keine Beweispflicht entstand. `assumed`, `admitted`, `skipped` und `timeout` belegen keinen abgeschlossenen Beweis.

Bei einem Theorem kann `function` den Wert `theorem workspace_window_fits` enthalten. Behalten Sie beim Namensvergleich das Präfix bei. Prüfen Sie beim Negativtest zusätzlich die erwarteten Werte in `counterexample`.

Der Gesamtwert `failed` umfasst drei Ergebnisse. Prüfe `results[].status` für jede Deklaration. Bei `failed` kann ein Gegenbeispiel vorliegen. Bei `interrupted` wurde die Prüfung abgebrochen, bei `inconclusive` blieb sie ergebnislos. In beiden Fällen bleibt die Aussage offen.

### 10.2 Das passende JSON-Format lesen {#10-2-json-schema-stability}

`verify FILE --export PATH` liefert `results` und Summen. `verify --ladder --ladder-format json` liefert `theorems` und `totals`. `audit --format json` hat ein eigenes Format. `verum verify` kennt kein allgemeines `--json`.

### 10.3 LSP und Studio {#10-3-lsp}

`--lsp-mode` oder `VERUM_LSP_MODE` gibt pro Zeile eine JSON-Diagnose aus. `--export` und die üblichen Exitcodes gelten weiterhin. Bei einer Projektprüfung mit `--mode runtime` ohne Vergleich gibt die CLI Klartext aus und ignoriert `--budget` und `--export`.

[Studio](../tooling/studio.md) verwendet `verum-source-replay` für einzelne Beweisprüfungen. Halten Sie die gewählte Deklaration und das Profil zusammen mit einem separaten CLI-Bericht fest.

## 11. Kurztabelle zur Fehlerbehebung {#11-troubleshooting-quick-table}

| Symptom | Maßnahme |
| --- | --- |
| Bericht fehlt | Prüfen Sie Zielverzeichnis, Quelldiagnosen und LSP-Modus. |
| Unerwarteter Erfolg | Prüfen Sie den Deklarationsnamen, `no_obligations` und eine eventuell leere Ergebnismenge. |
| Lange Laufzeit | Trennen Sie mit `--profile-obligation` Solver-Zeit von Analyse und Vorbereitung. |
| Zertifikat fehlt | Prüfen Sie das gewünschte Format und die Diagnose für `106`. |

## 12. Siehe auch {#12-see-also}

- [Graduelle Verifikation](./gradual-verification.md)
- [Vertrauenswürdiger Kernel](./trusted-kernel.md)
- [SMT-Routing](./smt-routing.md)
- [Gegenbeispiele](./counterexamples.md)
- [Tooling → CLI](../tooling/cli.md)
