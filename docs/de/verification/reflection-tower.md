---
sidebar_position: 9
title: "Reflexionsturm — strukturelle Diagnosen"
description: "Deklarierte Universen-Footprints und endliche Reflexionsstichproben mit verum audit --reflection-tower inspizieren, ohne sie mit geprüften mathematischen Beweisen zu verwechseln."
slug: "/de/docs/verification/reflection-tower"
locale: "de"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Reflexionsturm {#reflection-tower}

`verum audit --reflection-tower` inspiziert deklarierte Kernel-Regel-Footprints,
vier benannte Reflexionsstufen-Deskriptoren sowie endliche skalare Stichproben
über Universenindizes. Es führt **kein** Beweis-Replay für Konsistenz,
Stabilisierung der Metaklassifikation, eine Kardinalschranke oder eine leere
absolute Schicht durch. Sein `proof_status` ist stets `structural_only` und
`load_bearing` stets `false`, selbst wenn jede beobachtete strukturelle
Diagnose erfüllt ist.

:::caution{title="Beendet sich als Beweis-Gate stets ungleich null"}
Da dieses Audit kein mathematisches Theorem wiederholt, beendet sich
`verum audit --reflection-tower` nach dem Schreiben von
`target/audit-reports/reflection-tower.json` mit dem Exit-Status `1`. Positive
strukturelle Diagnosen können einen Bericht vom Typ `structural_only` nicht in
ein bestandenes Beweis-Gate umwandeln.
:::

Diese Unterscheidung bestimmt, wie der Bericht zu verwenden ist. Er deckt
Metadaten-Drift, Verletzungen der Footprint-Obergrenze und Regressionen in
abgetasteten skalaren Berechnungen auf. Er kann aus einer endlichen Indexmenge
kein universelles Theorem belegen, ein Literaturzitat nicht in einen Beweis
verwandeln und Gödels Unvollständigkeitssätze nicht umgehen.

## Schnellstart {#quick-start}

Modellieren Sie den begrenzten Fixpunkt-Stabilitätsdurchlauf, der über die Stufen des Reflexionsturms hinweg verfolgt wird:

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## Befehlsaufruf {#command-invocation}

```bash
# Menschenlesbare Diagnosetabelle (schreibt auch den JSON-Bericht)
verum audit --reflection-tower

# Maschinenlesbares JSON nach Schema v4 auf stdout (schreibt auch den JSON-Bericht)
verum audit --reflection-tower --format json
```

Beide Modi schreiben die vollständige Nutzlast mit `schema_version: 4` relativ
zum Projekt-Manifestverzeichnis nach
`target/audit-reports/reflection-tower.json`, geben ihren formatierten Bericht
auf stdout aus und beenden sich anschließend mit einem Exit-Code ungleich null
samt einer Diagnose, die auf diesen Berichtspfad verweist.

## Was die vier Stufen beschreiben {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` führt vier benannte
Stufen-Deskriptoren in kanonischer Reihenfolge, jeweils gepaart mit einem
historischen `MsfsCitation`-Tag und Korpuspfad:

| Konstruktor | Stufenname | Stufen-Tag | Zitat-Tag | Inspizierte strukturelle Daten | Was nicht belegt ist |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Deklarierte ZFC-Axiome pro Regel und Footprint unerreichbarer Kardinalzahlen (`kernel_meta_soundness_holds()`). | Dass die Kernel-Regeln aus diesen Annahmen ableitbar oder semantisch korrekt sind. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Verwendet das Basis-Footprint-Flag zusammen mit abgetasteten Index-Deskriptoren (`k ∈ {0, 1, 2, 3, 7, 42}`) und einem endlichen Stabilitätsdurchlauf (`k ∈ 0..=10`). | Stabilisierung an jedem Universenindex oder kategorische Äquivalenz der zugrunde liegenden Theorien. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | Vergleicht `max_inaccessible_required()` über die 7-Regel-Registry hinweg mit der konfigurierten Obergrenze (`<= 3`). | Ein relatives Konsistenztheorem für einen gesamten Reflexionsturm. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Erfasst das konstante Rand-Flag des Modells (`true`) und den historischen Zitatpfad. | Nichtexistenz eines mathematischen Objekts, das die Quellaussage erfüllt. |

Historische API-Namen wie `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge` sowie Felder mit `discharge` werden aus
Kompatibilitätsgründen beibehalten. Ihre booleschen Werte sind skalare
Beobachtungen, keine Bewohner der vom Modell benannten Propositionen. Die
maßgeblichen Felder `proof_status: "structural_only"` und `discharges: false`
begleiten sie ausdrücklich in jedem Stufen- und Stichprobeneintrag.

## Abgetastete Indizes und endlicher Stabilitätsdurchlauf {#sampled-indices-and-finite-stability-walk}

Wenn `build_tower_report()` einen `ReflectionTowerReport` erstellt, wertet es
`discharge_at_universe_index(k)` an sechs reproduzierbaren Universenindizes
aus: `k ∈ {0, 1, 2, 3, 7, 42}`.

Für jeden abgetasteten Index `k`:

1. `synthesize_witness(k)` baut einen `ConstructiveMetaStabilisationWitness`
   mit `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)` und
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` wertet zwei skalare Diagnosen aus:
   `kernel_truncate_to_level(k, 0)` und
   `kernel_straightening_equivalence(k)`.
3. Für `k = 0` entspricht `diagnostic_holds` dem Wert `base_discharges()`. Für
   `k >= 1` erfordert `diagnostic_holds` sowohl die Zeugen-Flags als auch beide
   Intrinsic-Entscheidungen.

Parallel dazu vergleicht `walk_stability_up_to(10)` die Indizes `k = 1..=10` mit
dem Deskriptor `k = 1`, um zu prüfen, ob die skalaren Flags über dieses
endliche Intervall invariant bleiben.

## Eingebetteter `base_footprint`-Unterblock {#embedded-basefootprint-sub-block}

Der JSON-Bericht bettet den deklarierten 7-Regel-`KernelRuleId`-Footprint aus
`verum_kernel::zfc_self_recognition` unter `base_footprint` ein:

| Regel (`KernelRuleId`) | Deklarierte ZFC-Axiome | Deklarierte Unerreichbare |
|---|---|---|
| `K-Refine` | Aussonderung, Ersetzung, Fundierung | — |
| `K-Univ` | Ersetzung, Paarmenge, Vereinigung, Potenzmenge | `κ_1`, `κ_2` |
| `K-Pos` | Fundierung, Aussonderung | — |
| `K-Norm` | Fundierung, Ersetzung, Aussonderung | `κ_1` |
| `K-FwAx` | Paarmenge, Vereinigung, Aussonderung | — |
| `K-Adj-Unit` | Ersetzung, Paarmenge, Vereinigung | `κ_1` |
| `K-Adj-Counit` | Ersetzung, Paarmenge, Vereinigung | `κ_1` |

Über alle sieben Regeln hinweg deckt die Vereinigung sechs der neun ZFC-Axiome
(`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`) und
zwei Stufen unerreichbarer Kardinalzahlen (`κ_1`, `κ_2`) ab, was
`max_inaccessible_required: 2` ergibt (innerhalb der Obergrenze `3`).

## Beispielhafte Klartextausgabe {#sample-plain-text-output}

Der Aufruf von `verum audit --reflection-tower` gibt die Stufentabelle,
abgetastete numerische Beobachtungen, Zusammenfassungszähler und den
Berichtspfad aus:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

Beachten Sie die bewusste Trennung in der Zusammenfassungszeile: Alle vier
Stufen und sechs Stichproben melden `✓ yes` für ihre strukturellen Diagnosen,
während `Stages discharged: 0/4` und `Constructive discharges held: 0/6` null
wiederholte Beweise bestätigen.

## JSON-Schema (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` schreibt das folgende Schema
sowohl auf stdout als auch nach `target/audit-reports/reflection-tower.json`:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### Schemafeld-Referenz {#schema-field-reference}

| Feld | Wert / Typ | Bedeutung |
|---|---|---|
| `schema_version` | `4` | Aktuelle Version des Berichtsschemas. |
| `discipline` | `"reflection_structure_inspection"` | Kennzeichnet die Audit-Disziplin. |
| `proof_status` | `"structural_only"` | Durch dieses Audit wurde kein mathematischer Beweis wiederholt. |
| `load_bearing` | `false` | Strukturelle Diagnosen entlasten die angegebenen Beweisverpflichtungen nicht. |
| `structurally_consistent` | `bool` | `true` genau dann, wenn alle vier Stufendiagnosen gelten, alle sechs abgetasteten Indizes gelten und `walk_stability_up_to(10)` keine Abweichung meldet. |
| `structurally_positive_stage_count` | `0..=4` | Anzahl der Stufen mit `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Anzahl der abgetasteten Indizes mit `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Anzahl durch Beweis entlasteter Stufen; niemals ein Alias für `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Anzahl durch Beweis entlasteter Stichproben; niemals ein Alias für `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Größter deklarierter Unerreichbaren-Index über `KernelRuleId::full_list()`. |
| `stages[]` | Array aus 4 Objekten | Jedes trägt `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"` und `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | Array aus 6 Objekten | Zeugen-Flags je Index (`0, 1, 2, 3, 7, 42`), Intrinsic-Boolesche-Werte, `diagnostic_holds`, `proof_status: "structural_only"` und `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Ob die Vereinigung aller 7 deklarierten Regel-Footprints innerhalb von ZFC + 2 Unerreichbaren bleibt. |
| `base_footprint.rules[]` | Array aus 7 Objekten | ZFC-Axiomenliste, Unerreichbaren-Liste, Zitat und Obergrenzenprüfung je Regel. |

## Ausgearbeitete Interpretationsbeispiele {#worked-interpretation-examples}

### 1. Strukturelle Konsistenz von Beweisentlastung in der CI unterscheiden {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

Eine CI-Pipeline, die `target/audit-reports/reflection-tower.json` prüft,
sollte strukturelle Gesundheit und Beweisautorität aus getrennten Feldern
auslesen:

- `structurally_consistent == true` und
  `base_footprint.declared_footprint_within_ceiling == true` bestätigen, dass
  der deklarierte 7-Regel-Footprint innerhalb von `ZFC + 2·κ` bleibt, der
  Obergrenzenvergleich `max_inaccessible_required <= 3` gilt und die sechs
  abgetasteten Indizes samt dem Stabilitätsdurchlauf `0..=10` intern konsistent
  bleiben.
- `proof_status == "structural_only"`, `load_bearing == false` und
  `discharged_stage_count == 0` bestätigen, dass der Exit-Code `1` für ein
  Beweiszulassungs-Gate erwartet ist: Durch das Ausführen dieses Befehls
  wurde kein Reflexionstheorem bewiesen.

### 2. Eine Footprint-Obergrenze oder Intrinsic-Regression diagnostizieren {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

Fällt `structurally_consistent` auf `false`, prüfen Sie den Bericht von oben
nach unten:

1. Prüfen Sie `base_footprint.declared_footprint_within_ceiling` sowie jeden
   Regeleintrag in `base_footprint.rules[]`. Eine neu hinzugefügte Regel, die
   die Obergrenze `ZFC + 2·κ` überschreitet, setzt `REF^0` (`base_discharges()`)
   und `REF^≥1` auf `diagnostic_holds: false`.
2. Prüfen Sie `max_inaccessible_required`. Ein Wert über `3` setzt `REF^ω`
   (`omega_bounded_discharges()`) auf `diagnostic_holds: false`.
3. Prüfen Sie `constructive_discharges_at_sampled_indices[]` auf
   `kernel_truncate_to_level_holds: false` oder
   `kernel_straightening_equivalence_holds: false`, was eher auf eine Änderung in
   `verum_kernel::intrinsic_dispatch` als auf eine Footprint-Verletzung
   hinweist.

### 3. Warum `k = 0` `b_* = false` hat, während `diagnostic_holds = true` gilt {#3-why-k-0-has-b-false-while-diagnosticholds-true}

Bei `k = 0` sind die Zeugen-Flags `b_pi_inf_inf_plus_1_equivalent` und
`b_universe_ascent_with_theory_idempotence` konstruktionsbedingt `false`, da
die Deskriptor-Konvention den Zweig für positive Indizes nur für `k >= 1`
aktiviert. Die Zeile `k = 0` meldet dennoch `diagnostic_holds: true`, wenn
`base_discharges()` gilt.

## Vertrauensgrenze {#trust-boundary}

`VerificationVerdict::StructuralOnly` verhindert, dass die Audit-Aggregation
(wie etwa `verum audit --bundle`) positive strukturelle Diagnosen zu entlasteten
Beweisen hochstuft. Ein akzeptiertes natives Zertifikat für eine andere,
unabhängige Aussage kann diese verbleibenden Reflexionsverpflichtungen nicht
entlasten.

Um eine der genannten mathematischen Behauptungen zu belegen, liefern Sie ihre
exakte formale Aussage, alle Annahmen und einen gegen diese Aussage geprüften
Beweisterm. Der native Beweispfad wiederholt geschlossene Urteile mithilfe
der Substitutions- und Normalisierungsprüfer in `verum_proof`. Eine
Zertifizierung auf Quellebene erfordert zudem eine originalgetreue Elaboration
der ausgewählten Quelldeklaration. Keiner der beiden Pfade leitet ein externes
Metatheorem aus den Flags des Reflexionsmodells ab.

Das Diagnosemodell befindet sich in `crates/verum_kernel/src/reflection_tower.rs`
(unter Verwendung von `crates/verum_kernel/src/zfc_self_recognition.rs`);
CLI-Serialisierung, Berichtsausgabe und Exit-Verhalten befinden sich in
`crates/verum_cli/src/commands/audit.rs`.

## Verwandte Dokumentation {#related-documentation}

- [Beweisaufrichtigkeits-Audit](./proof-honesty.md): Form des Beweiskörpers und Evidenzinventare.
- [Beweisexport](./proof-export.md): Quellentsprechung und Zertifikatsgrenzen.
- [Vertrauenswürdiger Kernel](./trusted-kernel.md): 7-Regel-Footprint-Registry der Schicht C und Meta-Korrektheitsprädikat.
- [Kernel-Modulkarte](./kernel-module-map.md): getrennte Verifikations- und Audit-Bereiche.
- [Audit-Protokoll](../architecture-types/audit-protocol.md): Interpretation von Berichten pro Gate.
