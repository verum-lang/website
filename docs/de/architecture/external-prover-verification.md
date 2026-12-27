---
sidebar_position: 10
title: Verifikation mit externen Beweisern
description: "Umfang, Annahmen und Backend-Abdeckung der exportierten Kernel-Regelschemata."
locale: "de"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/de/docs/architecture/external-prover-verification"
---

# Verifikation mit externen Beweisern {#external-prover-verification}

Verum exportiert ein abstraktes Typisierungsurteil zur externen Überprüfung.
Lean und Coq können prüfen, dass die Konklusion einer Regel aus ihren
angegebenen Prämissen folgt, indem sie den entsprechenden Konstruktor dieses
Urteils anwenden. Beispielsweise nimmt die Anwendungsregel einen Beleg dafür
entgegen, dass die Funktion einen abhängigen Funktionstyp besitzt und ihr
Argument den Domain-Typ hat. Sie schließt daraus, dass die Anwendung den
Codomain-Typ mit dem für den Binder substituierten Argument besitzt.

Dieses Ergebnis betrifft die Definition der Typisierung in der exportierten
Datei. Zu zeigen, dass Rust diese Prämissen prüft, erfordert einen
Korrespondenzbeweis für den ausführbaren Checker. Die Verknüpfung des Urteils
mit Verum-Quelltext erfordert zudem eine Rechtfertigung des Parsings und der
Elaboration. [Verifikationspipeline](./verification-pipeline.md)

## Schnellstart {#quick-start}

Verifizieren Sie eine korrekte Monotonieaussage lokal über Verums SMT-Pipeline, bevor Sie die Audit-Batterie für externe Beweiser ausführen:

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## Regelabdeckung {#rule-coverage}

Das Rust-Regelverzeichnis und das Verum-Inventar unter
`core/verify/kernel_soundness/` beschreiben 38 Regelbezeichner.

| Inventarstatus | Regeln | Bedeutung |
|---|---:|---|
| `Proved` | 21 | Die Lean- und Coq-Modelle besitzen eine lokale Herleitung der deklarierten Regel aus ihren Prämissen. |
| `UnverifiedFrameworkReference` | 7 | Eine strukturelle Regel besitzt eine lokale Schema-Herleitung und eine separate Zitation. Die Anwendbarkeit des zitierten Ergebnisses bleibt unverifiziert. |
| `Unsupported` | 5 | Der ausführbare Kernel weist die Operation zurück oder besitzt keine Regel, die den angegebenen Schluss autorisiert. Der Export lässt die Inferenzregel weg. |
| `ModelUnavailable` | 5 | Die native Prüfung erfordert Informationen, die im Modell fehlen. Der Export lässt die Inferenzregel weg. |
| `Admitted` | 0 | Der Exporter zeichnet den Grund für die ungelöste Verpflichtung auf und lässt ihr Theorem weg. |

Die sieben Verweise begleiten die Bildung abhängiger Funktionstypen,
Lambda-Einführung, Anwendung, Bildung abhängiger Paartypen, Paarbildung sowie die
beiden Projektionen. Die zugehörigen Lean- und Coq-Regellemmas verwenden lokale
Konstruktoren. Ein Beweis-Checker, der Abhängigkeiten dieser Lemmas auflistet,
sieht die von ihnen verwendeten Deklarationen. Die Framework-Bezeichner und
bibliografischen Zitationen sind im Vertrauensbericht verfügbar.
[Framework-Axiome](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Die fünf `Unsupported`-Einträge decken unterschiedliche Zurückweisungen ab.

| Regeln | Grund für die Auslassung |
|---|---|
| `K_HComp`, `K_Glue` | Der native Checker lehnt Komposition und Gluing ab, weil deren Grenz- und Kohärenzprüfungen nicht verfügbar sind. |
| `K_Smt` | Ein opaker Solver-Umschlag liefert keine geprüfte Rekonstruktion. Der Kernel lehnt ihn ab, selbst wenn er das Solver-Tag erkennt. |
| `K_Eps_Mu`, `K_Round_Trip` | Keine native Regel autorisiert die Übertragung eines beliebigen Typs von einer Enactment-Stelle zu einer Artikulation oder die Zuweisung eines wiederhergestellten Typs allein aufgrund einer Round-Trip-Behauptung. |

Bei `ModelUnavailable` ist der Unterschied am nativen Einstiegspunkt sichtbar.
Eine Axiomreferenz erhält ihren Typ aus dem Axiom-Verzeichnis. Die induktive
Bildung benötigt das Deklarationsverzeichnis und Parameterprüfungen. Positivität
erfordert eine Analyse der Konstruktorargumente, und Elimination prüft Zweige
gegen die registrierte Deklaration. Die Omega-Verfeinerungsbildung prüft eine
Ordinalschranke für die modale Tiefe. Dem Modell fehlen diese Urteile für
`K_FwAx`, `K_Inductive`, `K_Pos`, `K_Elim` und `K_Refine_Omega`. Das Weglassen
einer Inferenzregel erlaubt es dem Export weiterhin, die Termsyntax für diese
Operation zu beschreiben.

## Was jedes Backend prüft {#what-each-backend-checks}

| Backend | Umfang |
|---|---|
| Lean 4 | Kodiert die unterstützten Schemata als induktive `Typing`-Relation. Die Lemmas pro Regel wenden deren Konstruktoren an. |
| Coq / Rocq | Kodiert die unterstützten Schemata als induktive `Typing`-Relation und prüft Konstruktorbeweise der entsprechenden Lemmas. |
| Isabelle/HOL | Prüft die neun strukturellen Regeln für Variablen, Universen, abhängige Funktionen und abhängige Paare. Seine Beweisabdeckung endet an diesem Fragment. |
| Cubical Agda | Stellt das Regelverzeichnis dar und zeichnet Zitationen und Auslassungen auf. Es liefert keine Typisierungsbeweise pro Regel. |

Für die Einführung von Verfeinerungstypen umfassen die deklarierten Prämissen
einen Zeugen des am vorgeschlagenen Wert instantiierten Prädikats. Für die
Quotientenelimination umfassen sie einen Beleg dafür, dass die Fallfunktion
die Relation respektiert. Für die modale Konjunktion besitzt jede Komponente
eine Typisierungsprämisse und die Konklusion hat die Sorte `Prop`. Die
Korrektheit der Substitution, die Korrespondenz dieser Prämissen mit Rust und
die Konsistenz des gesamten Kalküls sind separate metatheoretische
Verpflichtungen.

## Ausführen der Audits {#running-the-audits}

Führen Sie in einem Verum-Checkout diese Befehle im Projektverzeichnis `core/`
mit der Verum-CLI im `PATH` aus. Der erste Befehl meldet die deklarierte
Abdeckung und schreibt die Lean- und Coq-Dateien unter
`target/audit-reports/kernel-soundness/`. Seine JSON-Einträge `backend_models`
zählen Typisierungsschema-Herleitungen gegen alle 38 Katalogregeln. Lean und
Coq decken jeweils 28 ab, Isabelle deckt neun ab und Agda null. Die
Autoritätsfelder lauten `external_replay: "not_run"` und
`implementation_correspondence: "not_established"`. Der zweite Befehl listet
Klassifikationen, Zitationen und Gründe für Auslassungen auf.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` erzeugt die Lean- (`KernelSoundness.lean`),
Coq- (`kernel_soundness.v`) und Isabelle-Dateien (`KernelSoundness.thy`)
unter `target/audit-reports/kernel-soundness/` neu und ruft anschließend
Lean über `lake build`, Coq über `coqc` und Isabelle über `isabelle build`
auf. `--backend` akzeptiert `lean`, `coq`, `isabelle` oder `all` und wählt
standardmäßig alle drei abspielbaren Backends. Mit `--format json` schreibt
der Treiber zudem
`target/audit-reports/kernel-soundness/external-prover-replay.json`.
Installieren Sie die in `verification/external/lean/lean-toolchain` genannte
Lean-Version. Das Agda-Inventar in
`verification/external/agda/KernelSoundness.agda` liegt außerhalb dieses
CLI-Replays.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| JSON-Replay-Urteil | Interpretation |
|---|---|
| `SchemaElaborated` | Das Werkzeug hat sein generiertes Schema unter den Definitionen und Annahmen des Ziels akzeptiert. |
| `IouOnly` | Der Replay-Treiber hat einen expliziten Zulassungsmarker gemeldet. |
| `HardError` | Das Replay ist fehlgeschlagen. Der Bericht enthält Diagnoseausgaben. |
| `NotAvailable` | Das ausgewählte Werkzeug oder sein Projekt wurde nicht gefunden. Mit `--strict` führt dies zum Fehlschlagen des Befehls. |

Die JSON-Zusammenfassung unterscheidet `execution_passes` von
`schema_elaboration_complete`. Beispielsweise kann ein fehlender Beweiser
hinweisenden Charakter haben, während die Elaboration unvollständig bleibt.
Lesen Sie die Scope-Felder zusammen mit dem Prozessergebnis. Der Treiber meldet
`axiom_dependencies: "not_inspected"` und
`implementation_correspondence: "not_established"`.

Um ausführbare Entscheidungen auf einer Menge von Zertifikaten zu vergleichen,
verwenden Sie den differentiellen Checker. Er vergleicht die Akzeptanz oder
Ablehnung durch Rust und Lean für jede Eingabe in der Batterie. Sein Ergebnis
gilt für die geprüften Zertifikate.
[Differentieller Lean-Checker](./differential-lean-checker.md)
