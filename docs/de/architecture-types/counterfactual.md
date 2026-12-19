---
sidebar_position: 11
title: "Engine für kontrafaktisches Reasoning"
description: "Zerstörungsfreies ‚Was-wäre-wenn?‘-Reasoning über architektonische Shapes — eine Primitive entfernen, eine Foundation ändern, einen Lifecycle herabstufen und prüfen, welche Invarianten unter beiden Szenarien gelten."
slug: "/de/docs/architecture-types/counterfactual"
locale: "de"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "ea7e2bebe345c0f6"
---

# Engine für kontrafaktisches Reasoning {#counterfactual-reasoning-engine}

ATS-V liefert einen **zerstörungsfreien kontrafaktischen Evaluator** mit — eine
Reasoning-Engine, die die Frage *„Was würde mit den Invarianten dieses Projekts
geschehen, wenn wir eine architektonische Primitive ändern würden?“* beantwortet,
ohne Quellcode zu verändern, ohne das Projekt neu zu kompilieren und ohne das
laufende Audit zu stören.

Die Engine ist Teil der Audit-Pipeline (`verum audit --counterfactual`) und
erzeugt strukturierte Berichte, die sich zur Archivierung in Audit-Chroniken
eignen. Die Berichte steuern Entwurfsentscheidungen: *Ist diese Invariante fragil?
Bricht das Weglassen einer Foundation-Einschränkung unsere Korrektheitsargumentation?
Würde das Anheben einer `[H]`-Hypothese zu einem `[T]`-Theorem unseren Import-Graphen
stabilisieren?*

Diese Seite erläutert die Primitiven der Engine, welche Arten von Kontrafakten
sie verarbeitet und wie die Berichte zu lesen sind.

## 1. Die motivierenden Anwendungsfälle {#1-the-motivating-use-cases}

Drei konkrete Fragen, die die Engine beantwortet.

### 1.1 *„Ist diese Invariante fragil?“* {#1-1-is-this-invariant-fragile}

Ein Projekt deklariert eine Invariante — zum Beispiel: „Kein Cog auf
`Tier.Aot` darf ein Cog auf `Tier.Interp` importieren“. Die Invariante gilt
heute. Der Entwickler möchte wissen: *Wenn wir die Einschränkung lockern, indem
wir eine neue Tier-Brücke einführen, gilt die Invariante dann unter dem
gelockerten Szenario weiterhin?*

Die Engine wertet die Invariante sowohl im Basisszenario als auch im
kontrafaktischen Szenario aus, klassifiziert das Ergebnis und berichtet darüber.

### 1.2 *„Was wäre, wenn wir eine Primitive entfernen?“* {#1-2-what-if-we-dropped-a-primitive}

Das Verum-Projekt erwägt, eine veraltete Primitive auszumustern — etwa die
Legacy-Variante `Lifecycle.Plan`. Vor dem Entfernen möchte der Entwickler
wissen: *Welche Invarianten gelten derzeit dank der Existenz von `Plan`? Würde
das Entfernen nachgelagerte Regressionen auslösen?*

Die Engine simuliert ein Projekt, in dem `Plan` nicht existiert, wertet jede
Invariante neu aus und meldet die Deltas.

### 1.3 *„Ist das Audit nicht-leer?“* {#1-3-is-the-audit-non-vacuous}

Ein skeptischer Prüfer fragt sich: *Das Audit meldet 31 von 32 Anti-Patterns
als `ok` — aber spiegeln diese `ok`-Urteile tatsächlich Substanz wider oder sind
sie tautologisch?*

Die Engine konstruiert kontrafaktische Szenarien, die gezielt darauf ausgelegt
sind, jedes Anti-Pattern zu *verletzen*, und bestätigt, dass das Audit die
Verletzung meldet. Ein tautologisch bestehendes Audit würde melden, dass alle
Kontrafakte weiterhin bestehen; ein substanzielles Audit meldet jede Verletzung
korrekt. Dies ist der *Liveness-Pin* des Audits.

## 2. Das Vier-Arm-Urteil {#2-the-four-arm-verdict}

Für jede kontrafaktische Auswertung gibt die Engine eines von vier Urteilen aus:

| Urteil | Bedeutung |
|---------|---------|
| **HoldsBoth** | Die Invariante gilt sowohl im Basis- als auch im kontrafaktischen Szenario. ✓ — die Invariante ist *stabil*. |
| **HoldsBaseOnly** | Die Invariante gilt in der Basis, bricht aber im Kontrafakt. ✗ — die Invariante ist *fragil* (hängt von der unveränderten Primitive ab). |
| **HoldsVarOnly** | Die Invariante gilt im Kontrafakt, aber nicht in der Basis. ⚠ — die Invariante ist eine *unrealisierte Verbesserung*; die Änderung würde etwas *reparieren*. |
| **HoldsNeither** | Die Invariante schlägt in beiden Szenarien fehl. ✗✗ — die Invariante ist *grundlegend instabil*; die Behauptung des Projekts ist falsch. |

Ein *stabiles* Projekt weist für jeden kontrafaktischen Bericht `HoldsBoth` auf.
Ein Projekt mit `HoldsBaseOnly`-Ergebnissen hat fragile Invarianten; der
Entwickler liest jede fragile Invariante und entscheidet, ob die Abhängigkeit
beabsichtigt ist (z. B. „ja, diese Invariante erfordert Tier.Aot — das ist Teil
des Designs“) oder unbeabsichtigt (Refaktorisierung zum Entfernen der Abhängigkeit).

## 3. Primitive Typen — `ArchProposition` und `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Die Engine arbeitet auf zwei Ebenen:

### 3.1 `ArchProposition` — symbolische Invarianten {#3-1-archproposition-symbolic-invariants}

`ArchProposition` ist die symbolische Form einer architektonischen Invariante.
Die kanonische Testbatterie deckt Aussagen wie die folgenden ab:

- „Jedes Cog mit `[T]`-Lifecycle komponiert nur mit `[T]/[D]/[C]`-Cogs“
  (Lifecycle-Regression).
- „Kein Cog importiert über Foundations hinweg ohne Brücke“ (Foundation-Drift).
- „Jedes Framework-Axiom ist aufgezählt“ (Vollständigkeit des Axiomen-Inventars).
- „Jeder Codegen-Pass ist entweder entlastet (discharged) oder besitzt ein
  veröffentlichtes IOU“ (Codegen-Attestierung).

Eine Aussage wird gegen einen Projektzustand ausgewertet — die Vereinigung der
`Shape`-Deklaration jedes annotierten Cogs plus des cog-übergreifenden Graphen.

### 3.2 `ArchMetric` — quantitative Baseline {#3-2-archmetric-quantitative-baseline}

`ArchMetric` ist eine projektbezogene numerische Baseline. Die Standard-Testbatterie
umfasst 11 Metriken:

| Metrik | Was sie zählt |
|--------|----------------|
| `total_annotated_cogs` | Cogs mit `@arch_module(...)` |
| `theorem_cogs` | Cogs mit `Lifecycle.Theorem(...)` |
| `definition_cogs` | Cogs mit `Lifecycle.Definition` |
| `conditional_cogs` | Cogs mit `Lifecycle.Conditional(...)` |
| `postulate_cogs` | Cogs mit `Lifecycle.Postulate(...)` |
| `hypothesis_cogs` | Cogs mit `Lifecycle.Hypothesis(...)` |
| `interpretation_cogs` | Cogs mit `Lifecycle.Interpretation(...)` |
| `framework_axioms` | Verschiedene `@framework(...)`-Marker |
| `composes_with_edges` | Gesamtzahl der Kanten im Kompositionsgraphen |
| `cross_foundation_edges` | Kanten über inkompatible Foundations hinweg |
| `boundary_invariant_count` | Verschiedene `BoundaryInvariant`-Deklarationen |

Die Metriken sind *Deltas* unter dem Kontrafakt: Der Bericht zeigt, wie viele
Cogs ihren Lifecycle ändern, wie viele Kanten hinzugefügt/entfernt werden und
wie viele Framework-Axiome eingeführt werden.

## 4. Das CounterfactualReport-Schema {#4-the-counterfactualreport-schema}

Jede Auswertung erzeugt einen `CounterfactualReport`:

```json
{
  "schema_version": 1,
  "verum_version": "0.x.y",
  "generated_at": "2026-05-02T15:30:00Z",
  "scenario": {
    "base":          { "name": "current", "primitives_dropped": [], "primitives_added": [] },
    "counterfactual":{ "name": "without-Plan", "primitives_dropped": ["Lifecycle.Plan"] }
  },
  "propositions": [
    {
      "proposition": "lifecycle_regression_zero",
      "verdict": "HoldsBoth",
      "base_witness":         { "regressions": 0 },
      "counterfactual_witness":{ "regressions": 0 }
    },
    {
      "proposition": "no_legacy_plan_in_strict",
      "verdict": "HoldsBaseOnly",
      "base_witness":         { "violations": 0, "reason": "Plan exists" },
      "counterfactual_witness":{ "violations": 4, "offending_cogs": [...] }
    }
  ],
  "metrics": [
    {
      "metric": "total_annotated_cogs",
      "base":           267,
      "counterfactual": 263,
      "delta":          -4
    }
  ]
}
```

Schema-Version 1 ist das aktuelle Schema; zukünftige Schemaversionen wahren
Vorwärtskompatibilität.

## 5. Behandlung leerer Invarianten {#5-empty-invariant-handling}

Eine subtile Korrektheitsfrage: *Was meldet die Engine, wenn die
Invariantenmenge leer ist?* Die Standardrichtlinie lautet **„leere Invarianten
→ standardmäßig instabil“**. Eine leere Invariantenmenge zeigt an, dass der
Entwickler vergessen hat anzugeben, was wahr sein soll; `HoldsBoth` zu melden
wäre nichtssagend (vacuous).

Diese Vorgabe erscheint als `HoldsNeither` im Bericht — beide Szenarien
bestehen die Prüfung auf leere Invarianten nicht. Die Abhilfe: explizite
Invarianten deklarieren. Die Vorgabe schützt vor stillen Tautologien.

## 6. Die Standard-Testbatterie mit fünf Einträgen {#6-the-five-entry-default-battery}

Der Standardaufruf `--counterfactual` führt eine Testbatterie mit fünf Einträgen
aus, die darauf ausgelegt ist, jeden `InvariantStatus`-Arm auszuüben:

| # | Name in der Batterie | Vorgesehenes Urteil |
|---|--------------|------------------|
| 1 | `lifecycle_regression_zero_base` | `HoldsBoth` (✓) |
| 2 | `legacy_plan_removal` | `HoldsBaseOnly` (fragil) |
| 3 | `tier_bridge_introduction` | `HoldsVarOnly` (Verbesserung) |
| 4 | `empty_invariant_pin` | `HoldsNeither` (Sentinel) |
| 5 | `foundation_drift_recovery` | `HoldsBoth` nach Brücke |

Jeder Urteilsarm wird ausgeübt. Ein Fehler in der Engine, der zwei Arme
vermengt, würde sofort auffallen, da sich mindestens das Urteil eines Eintrags
ändern würde.

## 7. Einen `HoldsBaseOnly`-Bericht lesen {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` ist der aufschlussreichste Arm — er identifiziert fragile
Invarianten. Ein typischer Arbeitsablauf:

1. Der Entwickler führt `verum audit --counterfactual` aus und bemerkt einen
   `HoldsBaseOnly`-Eintrag.
2. Das `counterfactual_witness`-Feld des Eintrags listet die Cogs/Kanten auf,
   die unter dem Kontrafakt fehlschlagen würden.
3. Der Entwickler fragt: *Ist diese Abhängigkeit beabsichtigt?*
   - **Ja** — die Invariante ist architektonisch an die unveränderte Primitive
     gebunden. Dokumentieren Sie die Abhängigkeit in der Annotation der Aussage.
   - **Nein** — refaktorisieren Sie, um die Abhängigkeit zu entfernen, und
     führen Sie die Prüfung erneut aus.
4. Erneut ausführen; der Eintrag meldet nun `HoldsBoth`.

Diese Disziplin verwandelt „wir hoffen, die Architektur ist stabil“ in „wir
haben explizite Berichte über jede Fragilität, mit Dokumentation darüber, welche
Fragilitäten beabsichtigt sind“.

## 8. Benutzerdefinierte kontrafaktische Szenarien {#8-custom-counterfactual-scenarios}

Die Standard-Testbatterie ist nicht erschöpfend. Benutzerdefinierte Szenarien
werden in `verum.toml` deklariert:

```toml
[ats_v.counterfactual.scenarios.demote-research]
description = "What if research cogs lose [T] status?"
primitives_dropped = []
primitives_modified = [
    { cog = "research.*", lifecycle = "Lifecycle.Hypothesis(Medium)" }
]
invariants = [
    "no_research_cited_from_production",
    "production_audit_remains_load_bearing"
]
```

Benutzerdefinierte Szenarien laufen parallel zur Standard-Testbatterie. Der
kombinierte Bericht wird als einzelnes Bundle archiviert.

## 9. Die Dispatch-Tabelle — Invarianten-Prädikate {#9-the-dispatch-table-invariant-predicates}

Jede Aussage, die die Engine auswertet, ist in einer **Dispatch-Tabelle**
registriert — einer statischen Abbildung vom Namen der Aussage auf eine
Prädikatsfunktion:

| Aussage | Prädikat |
|-------------|-----------|
| `lifecycle_regression_zero` | jede Kompositionskante ablaufen, Rangverletzungen zählen |
| `no_legacy_plan_in_strict` | jedes Cog mit `strict: true` ablaufen, `Plan(...)` zählen |
| `tier_bridge_present_for_mixing` | jede Tier.Aot ↔ Tier.Interp-Kante ablaufen, Brücken-Attribut prüfen |
| `framework_axiom_inventory_complete` | `@framework(...)`-Marker aufzählen, Übereinstimmung mit dem Audit-Register prüfen |
| `codegen_attestation_no_orphans` | Codegen-Passes aufzählen, prüfen ob jeder Eintrag Discharged/AdmittedWithIou hat |
| `kernel_v0_roster_filesystem_match` | kernel_v0-Manifest ablaufen, Dateisystem prüfen |
| `differential_kernel_zero_disagreements` | Diff-Kernel auf kanonischen Zertifikaten ausführen |

Die Dispatch-Tabelle ist selbst ein Architektur-Artefakt — das Hinzufügen einer
Aussage erfordert das Hinzufügen eines Prädikats, seine Registrierung in der
Tabelle und das Hinzufügen eines Batterie-Eintrags, der es ausübt. Die
Audit-Chronik enthält dann das Urteil der neuen Aussage.

## 10. Querverweise {#10-cross-references}

- [Anti-Pattern-Überblick](./anti-patterns/overview.md) — der Katalog
  architektonischer Defekte, den die Aussagen ausdrücken.
- [Adjunktionen](./adjunctions.md) — eine verwandte Engine, die
  *wiederherstellbare* kontrafaktische Züge erkennt.
- [MTAC](./mtac.md) — das modal-temporale Vokabular, das Beobachterrollen im
  kontrafaktischen Reasoning formalisiert.
- [Audit-Protokoll](./audit-protocol.md) — der Gate-Runner.
- [Verifikation → Korrektheits-Gates](../verification/soundness-gates.md) — die
  Formalisierung auf Prädikatsebene.
