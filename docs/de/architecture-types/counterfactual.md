---
sidebar_position: 11
title: "Engine für kontrafaktisches Reasoning"
description: "Zerstörungsfreies ‚Was-wäre-wenn?‘-Reasoning über architektonische Shapes — Basis- und Alternativentscheidungen über 11 Baseline-Metriken und vier relationale InvariantStatus-Urteile vergleichen."
slug: "/de/docs/architecture-types/counterfactual"
locale: "de"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# Engine für kontrafaktisches Reasoning {#counterfactual-reasoning-engine}

ATS-V liefert einen **zerstörungsfreien kontrafaktischen Evaluator** mit — eine
Reasoning-Engine, die die architektonische Form (`Shape`) eines Cogs unter einer
Basisentscheidung und einer Alternativentscheidung auswertet, ohne Quellcode zu
verändern, ohne Implementierungen auszutauschen und ohne den laufenden Build zu
stören.

Beide Entscheidungen bleiben reine Daten (`Shape` auf der Kernel-Seite,
`ModuleShape` auf der Verum-Seite). Die Engine ist in
`crates/verum_kernel/src/arch_counterfactual.rs` implementiert, in
`core/architecture/counterfactual.vr` gespiegelt und wird über das Audit-Gate
`verum audit --counterfactual` ausgeführt, das
`target/audit-reports/counterfactual.json` schreibt.

Diese Seite dokumentiert das Vier-Arm-Urteil der Engine, ihre kanonischen
Aussagen- und Metrikkataloge, das `CounterfactualReport`-Schema, den
Korrektheitsvertrag für leere Invarianten sowie die Standard-Audit-Testbatterie.

## 1. Die motivierenden Anwendungsfälle {#1-the-motivating-use-cases}

Drei konkrete Architekturfragen, die die Engine beantwortet.

### 1.1 *„Ist diese Invariante fragil?“* {#1-1-is-this-invariant-fragile}

Ein Cog deklariert Stabilitätsinvarianten in einem `CounterfactualPair` — zum
Beispiel, dass sein Fundament unverändert bleibt (`FoundationStable`) und seine
exponierten Capabilities erhalten bleiben (`PublicApiUnchanged`), wenn von einer
Backend-Entscheidung (`use_pgsql`) zu einer Alternative (`use_sqlite`)
gewechselt wird.

Die Engine wertet jede deklarierte `ArchProposition` über beide
`(base_shape, alt_shape)` aus, klassifiziert jedes Ergebnis in einen der vier
`InvariantStatus`-Arme und meldet, ob `overall_stable` gilt.

### 1.2 *„Welche Metriken verschieben sich unter einer Alternativentscheidung?“* {#1-2-what-metrics-shift-under-an-alternative-decision}

Bevor man sich auf eine Änderung bei Speicher, Netzwerk oder Framework
festlegt, konstruiert der Entwickler das alternative Shape und vergleicht es
gegen das Basis-Shape über den kanonischen 11-Metriken-Baseline-Katalog
`ArchMetric`. Die Engine projiziert jede Metrik auf beide Shapes, markiert
jeden Eintrag mit `diverges: true` und zählt `diverging_metric_count`, ohne eine
der beiden Implementierungen zu instanziieren.

### 1.3 *„Bleibt der kontrafaktische Evaluator selbst lebendig?“* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Ein skeptischer Prüfer fragt sich, ob das kontrafaktische Gate verschiedene
Urteile stillschweigend in einen einzigen bestehenden Arm kollabieren lassen
kann. Das Gate `verum audit --counterfactual` führt eine Korrektheits-Testbatterie
mit fünf Einträgen aus, die alle vier `InvariantStatus`-Arme (`HoldsBoth`,
`HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) abdeckt. Driftet das
Arm-Routing in der Kernel-Engine, schlägt mindestens ein Eintrag an seinem Pin
fehl und das Gate beendet sich mit einem Exit-Code ungleich null.

## 2. Das Vier-Arm-Urteil {#2-the-four-arm-verdict}

Für jede Stabilitätsinvariante, die über `(base_shape, alt_shape)` ausgewertet
wird, gibt die Engine eine von vier `InvariantStatus`-Varianten aus:

| Urteil | Diagnose-Tag | Bedeutung |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | Die Aussage gilt sowohl unter dem Basis- als auch unter dem Alternativ-Shape. Dies ist der **einzige** Arm, der kontrafaktische Stabilität erfüllt (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | Die Aussage gilt nur unter dem Basis-Shape und bricht unter der Alternative — die Architektur ist unter dem Wechsel brüchig. |
| **`HoldsAltOnly`** | `holds_alt_only` | Die Aussage gilt nur unter dem Alternativ-Shape und nicht unter der Basis — der Wechsel würde die Eigenschaft einführen, weshalb sie entscheidungsabhängig statt stabil ist. |
| **`HoldsNeither`** | `holds_neither` | Die Aussage schlägt unter beiden Shapes fehl, oder eine relationale Invariante (`FoundationStable` / `PublicApiUnchanged`) divergiert zwischen Basis und Alternative. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

Stabilität ist strikt relational: `overall_stable` ist genau dann `true`, wenn
`invariant_evaluations` nicht leer ist und **jeder** Eintrag zu `HoldsBoth`
auswertet. Der Korrektheits-Pin `invariant_status_uniqueness_pin()` in
`core/architecture/counterfactual.vr` (gespiegelt durch
`architectural_pin_only_holds_both_is_stable` in
`crates/verum_kernel/src/arch_counterfactual.rs`) erzwingt, dass `HoldsBoth` der
einzige stabile Arm ist.

## 3. Primitive Typen — `ArchProposition` und `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Die Engine operiert über zwei kanonischen Enums sowie dem Eingabe-Record
`CounterfactualPair` aus `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`):

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — symbolische Invarianten {#3-1-archproposition-symbolic-invariants}

`ArchProposition` (deklariert in `core/architecture/mtac.vr` und
`crates/verum_kernel/src/arch_mtac.rs`) besitzt vier kanonische Varianten:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (Tag `"has_capability"`, Kernel
  `HasCapability { capability_tag }`): prüft, ob irgendeine Capability in
  `shape.exposes` oder `shape.requires` über `capability_tag(c)` / `c.tag()` mit
  `capability_tag` übereinstimmt. Wird unabhängig auf beiden Shapes ausgewertet
  und kann daher alle vier `InvariantStatus`-Arme erzeugen.
- **`FoundationStable`** (Tag `"foundation_stable"`): relationale Prüfung über
  das Paar — `HoldsBoth`, wenn `base_shape.foundation == alt_shape.foundation`,
  sonst `HoldsNeither`.
- **`PublicApiUnchanged`** (Tag `"public_api_unchanged"`): relationale Prüfung
  über das Paar — `HoldsBoth`, wenn `base_shape.exposes == alt_shape.exposes`,
  sonst `HoldsNeither`.
- **`CustomProposition(description)`** (Tag `"custom"`, Kernel
  `Custom { name }`): Erweiterungsarm ohne eingebauten Kernel-Evaluator;
  `proposition_holds` gibt konservativ `false` (`HoldsNeither`) zurück.

### 3.2 `ArchMetric` — quantitative Baseline {#3-2-archmetric-quantitative-baseline}

`ArchMetric` projiziert numerische oder kategoriale Messwerte aus einem
`Shape` / `ModuleShape` in einen `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric` auf der
Verum-Seite; `Integer(i64)` / `Float(f64)` / `Categorical(String)` / `Unknown`
auf der Kernel-Seite).

Übergibt ein Aufrufer ein leeres Metrik-Slice an `evaluate_counterfactual`,
führt die Engine die kanonische **11-Metriken-Baseline**
(`ArchMetric::baseline_set()`) aus:

| Variante | Diagnose-Tag | Projiziert aus `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | `Capability.Read`-Einträge über `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | `Capability.Write`-Einträge über `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | `Capability.Network`-Einträge über `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1`, wenn `shape.strict` gleich `true` ist, sonst `0` |

Eine zwölfte erweiterbare Variante, `CustomMetric(Text)` (Kernel
`Custom { name }`, Tag `"custom"`), projiziert als Erweiterungspunkt für
selbstgehostete Analysen auf `UnknownMetric` / `MetricValue::Unknown`.

Jeder `MetricComparison`-Eintrag vergleicht `base` und `alt` mittels
`MetricValue::equivalent` und setzt `diverges: !base.equivalent(&alt)`.

## 4. Das `CounterfactualReport`-Schema {#4-the-counterfactualreport-schema}

Jeder Aufruf von `evaluate_counterfactual` liefert einen `CounterfactualReport`
(`core/architecture/counterfactual.vr` und
`crates/verum_kernel/src/arch_counterfactual.rs`):

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

Mit `schema_version: 1` serialisiert besitzt ein `CounterfactualReport` das
folgende JSON-Layout (hier im Vergleich eines unannotierten Shapes mit einem,
das `Capability.Read(ResourceTag.Logger)` exponiert):

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

Der CLI-Befehl `verum audit --counterfactual` schreibt einen äußeren
Berichtsumschlag nach `target/audit-reports/counterfactual.json` mit
`schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5` und `entries` (ein Objekt pro
Batteriefall mit `entry`, `pair_name`, `base_decision`, `alt_decision`,
`expected_status`, `observed_statuses`, `diverging_metric_count`,
`overall_stable`, `metric_comparisons`, `invariant_evaluations`, `pin_ok` und
`schema_version`).

## 5. Behandlung leerer Invarianten {#5-empty-invariant-handling}

Ist `pair.stability_invariants` leer, setzt die Engine **`overall_stable: false`**
mit `invariant_evaluations: []` — sie weigert sich, aus dem Fehlen von Belegen
ein positives Stabilitätsurteil zu synthetisieren.

Beide Seiten erzwingen diesen Vertrag:

- Kernel-Seite (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  festgepinnt durch `report_no_invariants_is_unstable_by_default`.
- Verum-Seite (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)` gibt `false` zurück, wenn
  `r.invariant_evaluations.len() == 0`, festgepinnt durch
  `empty_invariants_unstable_pin()`.
- Anti-Pattern-Katalog: Das Einreichen eines `CounterfactualPair` mit leerer
  `stability_invariants`-Liste löst
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028) aus.

## 6. Die Standard-Testbatterie mit fünf Einträgen {#6-the-five-entry-default-battery}

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`) führt
eine synthetische Testbatterie mit fünf Einträgen gegen die 11-Metriken-Baseline
(`ArchMetric::baseline_set()`) aus, um jeden `InvariantStatus`-Arm festzupinnen:

| # | Batterie-Eintrag | `pair_name` | Invariante(n) | Erwarteter Status |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` vs. `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (leeres `exposes` vs. `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (leer vs. `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` vs. leer) | `holds_base_only` (`HoldsBaseOnly`) |

Alle vier `InvariantStatus`-Arme werden ausgeübt. Jeder Eintrag verifiziert,
dass der beobachtete Status der Engine mit `expected_status` übereinstimmt
(`pin_ok: true`); `load_bearing` ist nur dann `true`, wenn jeder Eintrag in der
Batterie erfolgreich pinnt.

## 7. Einen `HoldsBaseOnly`-Bericht lesen {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (und sein symmetrisches Gegenstück `HoldsAltOnly`) signalisiert,
dass eine Architektureigenschaft davon abhängt, welche Entscheidung gewählt
wurde:

1. Prüfen Sie `invariant_evaluations` im `CounterfactualReport`, um zu erkennen,
   welche `ArchProposition` das Ergebnis `HoldsBaseOnly` oder `HoldsAltOnly`
   geliefert hat (wodurch `overall_stable` zu `false` wird).
2. Prüfen Sie die `metric_comparisons`-Einträge mit `diverges: true` sowie
   `diverging_metric_count`, um genau zu sehen, welche Capability-Zahlen,
   Grenzinvarianten, Kompositionsgrade, Strata, CVE-Grade oder
   Strictness-Flags sich zwischen `base_decision` und `alt_decision` verändert
   haben.
3. Entscheiden Sie, ob die Abhängigkeit beabsichtigt ist:
   - **Beabsichtigt** — die Capability- oder API-Oberfläche gehört tatsächlich
     zu einem Zweig; halten Sie die Entscheidung explizit im Architekturprotokoll
     fest.
   - **Unbeabsichtigt** — gleichen Sie das Alternativ-Shape an (oder verengen
     Sie die exponierte/benötigte Capability-Oberfläche) und werten Sie erneut
     aus, bis jede deklarierte Stabilitätsinvariante `HoldsBoth` meldet.

## 8. Benutzerdefinierte kontrafaktische Szenarien {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` führt die eingebaute Korrektheits-Testbatterie
mit fünf Einträgen aus; benutzerdefinierte Szenariotabellen aus `verum.toml`
werden nicht geladen. Benutzerdefinierte kontrafaktische Vergleiche werden
programmatisch gegen die Kernel-Engine konstruiert oder über das Verum-seitige
Datenspiegelbild repräsentiert:

- **Einzelnes Paar (Kernel):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — das Übergeben von `&[]` für `metrics` wertet automatisch alle 11
  Baseline-Metriken aus.
- **Batch mit mehreren Alternativen (Kernel):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — wertet ein Basis-Shape gegen ein Slice von `(alt_name, alt_shape)`-Paaren
  aus und liefert einen `CounterfactualReport` pro Alternative mit `pair_name`
  im Format `"{pair_name}::{alt_name}"`.
- **Verum-seitige Analyseoberfläche:** `core.architecture.counterfactual`
  exponiert `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`,
  `InvariantEvaluation`, `CounterfactualReport`, reine Datenprädikate
  (`report_overall_stable_predicate`, `report_diverging_metric_count_predicate`)
  sowie das `@kernel_discharge("kernel_arch_counterfactual_engine")`-Brückenaxiom
  `kernel_arch_counterfactual_engine`.

## 9. Die Dispatch-Tabelle — Invarianten-Prädikate {#9-the-dispatch-table-invariant-predicates}

Die Invariantenauswertung in `crates/verum_kernel/src/arch_counterfactual.rs`
dispatcht statisch über die vier `ArchProposition`-Varianten in
`evaluate_invariant` (gestützt auf `proposition_holds` für Prädikate pro Shape):

| `ArchProposition`-Variante | Auswertungsregel in `evaluate_invariant` | Mögliche `InvariantStatus`-Ergebnisse |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth` bei Gleichheit, `HoldsNeither` bei Abweichung |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth` bei Gleichheit, `HoldsNeither` bei Abweichung |
| `HasCapability(tag)` | `proposition_holds` prüft `exposes ∪ requires` auf `c.tag() == tag` je Shape | Alle vier Arme (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Kein eingebauter Evaluator (`proposition_holds` gibt auf beiden Shapes `false` zurück) | `HoldsNeither` |

Auf der Verum-Seite stellt `core/architecture/counterfactual.vr` die passenden
reinen Tag- und Korrektheitshelfer bereit; sieben davon werden direkt durch
`pin_counterfactual_helpers_present` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs` festgepinnt:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` ist ebenfalls in
`core/architecture/counterfactual.vr` neben diesen sieben festgepinnten
Helfern definiert.)

## 10. Querverweise {#10-cross-references}

- [Anti-Pattern-Überblick](./anti-patterns/overview.md) — der vollständige
  46-Muster-Katalog einschließlich `AP-028 CounterfactualBrittleness`.
- [Adjunktionen](./adjunctions.md) — komplementärer Analysator, der
  umkehrbare Architektur-Refactorings (`F ⊣ G`) klassifiziert.
- [MTAC](./mtac.md) — modal-temporales Vokabular, das `CounterfactualPair`,
  `Decision` und `ArchProposition` definiert.
- [Audit-Protokoll](./audit-protocol.md) — Gate-Runner und Integration von
  `verum audit --counterfactual`.
- [Verifikation → Korrektheits-Gates](../verification/soundness-gates.md) —
  Formalisierung auf Prädikatsebene über Audit-Gates hinweg.
