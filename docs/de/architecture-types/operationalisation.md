---
sidebar_position: 90
title: "Operationalisierung — reine Daten-Hilfsfunktionen und Soundness-Pins"
description: "Wie methodologische Konzepte von ATS-V auf der Verum-Seite als `public fn` bereitgestellt werden: Lifecycle-Ränge, Stratum-Zulässigkeit, Foundation-Subsumtion, modale Klassifikationen, Beobachter-Listen sowie die Soundness-Pin-Disziplin."
slug: "/de/docs/architecture-types/operationalisation"
locale: "de"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# Operationalisierung — reine Daten-Hilfsfunktionen und Soundness-Pins {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V existiert auf drei Schichten:

1. **Deklarative Oberfläche** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … die Syntax, mit der Cogs sich selbst annotieren.
2. **Operationalisierung** — `public fn`-Hilfsfunktionen in `.vr`-Dateien,
   die methodologisch bedeutsame Eigenschaften aus den Oberflächentypen
   berechnen: `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Kernel-Entladung (Kernel-discharge)** — `@kernel_discharge(...)`-Axiome für
   Invarianten, welche die deklarative Oberfläche nicht lokal entscheiden kann
   (Capability-Fluss-Inferenz, Rumpf-Analyse, automatisierte formale
   Verifikation).

Diese Seite listet die Oberfläche der Schicht 2 sowie die **Soundness-Pins**
auf — Verum-seitige Funktionen, die Abweichungen zwischen den Hilfsfunktionen
selbst abfangen.

## 1. Warum eine dritte Schicht {#1-why-a-third-layer}

Eine Eigenschaft, die allein anhand der Oberflächentypen entscheidbar ist — wie
`lifecycle_rank`, ein Match-Ausdruck mit neun Zweigen — gehört nicht
hinter ein Kernel-Axiom. Reine Datenberechnungen hinter FFI zu verbergen,
bricht drei Dinge:

1. **Auffindbarkeit.** Der LSP kann keine Felder vervollständigen, die der Editor
   nicht auswerten kann. `@arch_module(lifecycle: …)` sollte es dem
   Editor ermöglichen, den Rang inline zu berechnen.
2. **Verum-seitige Beweise.** Theoreme über Lebenszyklus-Ordnung /
   Foundation-Subsumtion / usw. benötigen Verum-Prädikate, keine
   Rust-Funktionen.
3. **Seitenübergreifender Drift.** Ohne ein Verum-seitiges Gegenstück gibt
   es nichts, womit man vergleichen kann — die Rust-Funktion wird stillschweigend
   zur alleinigen Quelle der Wahrheit.

Die Operationalisierungsschicht behebt dies: Hilfsfunktionen leben in `.vr`
direkt neben ihren Typen; Cogs beweisen Eigenschaften über sie; der
seitenübergreifende Pin-Test vergleicht beide Seiten.

## 2. Von `core.architecture` bereitgestellte Hilfsfunktionen {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Hilfsfunktion | Typ | Zweck |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | Ergonomischer Konstruktor für `AfterDuration(d.as_millis())`. |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | Ergonomischer Konstruktor für `AtUnixTime(unix_seconds)`. |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | Ergonomischer Builder für `Capability.TimeBound(...)`. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | Ergonomische Builder für `Capability.Spawn(...)`. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | Ergonomische Builder für `Capability.Persist(...)`. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | Ergonomische Builder für `Capability.Network(...)` (6 Funktionen). |
| `tier_tag(t)`                          | `Tier → Text`                        | Stabiles Einzel-Token-Tag für Audit-JSON. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Aufrufer-Aufgerufener-Kompatibilität — Identität, `MultiTier`-Mengenzugehörigkeit oder explizite Bridge (`Check` ist mit ausführbaren Tiers inkompatibel). |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Stabiles Audit-Tag. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Wahr genau dann, wenn `s ≠ LAbs` (AFN-T-α-Grenzabschluss). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Stabiles Audit-Tag. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Reflexiv + kanonische Inklusionen: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Stabiles Audit-Tag. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Ein-Zeichen-CVE-Glyphe (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, plus Altvariante `Plan`). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Rang-Halbordnung für `AP-009 LifecycleRegression`. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Wahr genau dann, wenn Lifecycle `[I]` Interpretation ist (im reifen Korpus verboten). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | Stabiles Tag für die drei Bedeutungen aus §2.3.0 (`structural_readiness` ist kanonisch für E). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Wahr genau dann, wenn die Bedeutung der kanonische Inhalt von CVE-E ist (nur `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | Stabiles Tag für Substratvarianten aus §1.5. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | Standardwert für ATS-V-Annotationen: `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | Stabiles Tag für Verankerungsvarianten aus §4.5. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Standardwert für Verum-native Artefakte: `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Stabiles Tag für den K-Schwellenwert im deklarierten `Purpose`. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | Stabiles Tag für den V-Schwellenwert. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | Stabiles Tag für den E-Schwellenwert (im Sinne von `StructuralReadiness`). |
| `purpose_default()`                    | `() → Purpose`                       | Standardmäßiger unspezifizierter Zweck; Cogs im `[T]`-Strict-Modus SOLLTEN dies überschreiben. |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | Stabiles Tag für die Architekturdefekt-Art aus §20.4. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | Stabiles Tag für den Lösungspfad aus §20.4. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | Smart-Konstruktoren für Fixpunktklassen universeller Eigenschaften. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Stabiles Tag für die Fixpunktklasse aus §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | Wahr genau dann, wenn `Banach`, `Tarski` oder `Adamek`. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Standardkonstruktor (nur für Tests); Produktions-Cogs SOLLTEN konkrete `operator`/`fixed_point`-Pfade angeben. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Leerer Deklarations-Record; Standardwerte werden zur Audit-Zeit ausgefüllt. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — Anzahl der vorhandenen CVE-Achsen. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Wahr genau dann, wenn alle drei Achsen vorhanden sind. |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | Stabiles Tag (`positive` / `partial` / `absent`). |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | Totale 27-Zweig-Migrationsabbildung von `CveAxisMode³` auf produktive CVE-Glyphen. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Stabiles Audit-Tag. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Strikte Ordnung auf der Diakrisis-ν-Leiter (`Runtime=0` .. `Synthesize=8`). |
| `capability_tag(c)`                    | `Capability → Text`                  | Stabiles Audit-Tag. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Konservatives Schema für nicht aufgelöste Custom-Capabilities. |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | Leeres (vakuöses) `ModuleShape` für Cogs ohne `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Hilfsfunktion | Typ | Zweck |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Stabiles Audit-Tag. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Chronologische Halbordnung; `false` für unvergleichbare Paare. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Wahr genau dann, wenn `d.chosen` gleich `Maybe.Some(_)` ist. |
| `observer_tag(o)`                  | `Observer → Text`                | Stabiles Audit-Tag. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | Die kanonische 5er-Liste (`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Stabiles Audit-Tag. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Wahr genau dann, wenn `Eventually` / `Always` / `Until`. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Wahr genau dann, wenn `Necessity` / `Possibility`. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Stabiles Audit-Tag. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Spiegelgleichheit der `(forward_name, backward_name)`-Paare. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Hilfsfunktion | Typ | Zweck |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Stabiler RFC-Code `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Kanonischer Kurzname. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | Alle 46 Codes (`AP-001`..`AP-046`) für Laufzeitdurchläufe. |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | Wahr genau dann, wenn `c` zum Band für Beweisehrlichkeit (`AP-041`..`AP-046`) gehört. |
| `severity_tag(s)`                 | `Severity → Text`                | Stabiles Audit-Tag. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Standardinitialisierung für vom Aufrufer bereitgestellten Kontext. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Hilfsfunktion | Typ | Zweck |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Wahr genau dann, wenn die Komposition erfolgreich war. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Stabiles Audit-Tag (`composed` oder `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Anzahl der Verstöße in einem `Rejected`-Ergebnis. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Hilfsfunktion | Typ | Zweck |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | Stabiles Audit-Tag. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | Kanonischer Kurzname. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | Die vier Basis-Invarianten. |
| `corpus_report_empty()`                | `() → CorpusReport`              | Leerer initialer Akkumulator. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | Wahr genau dann, wenn `r.violations` leer ist. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Hilfsfunktion | Typ | Zweck |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | Wahr genau dann, wenn keine Parse-Fehler UND keine Verstöße vorliegen. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | Leerer initialer Akkumulator. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | Wahr genau dann, wenn jedes Modul tragend (load-bearing) ist. |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | Summe der Verstöße über alle Module hinweg. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | Summe der Parse-Fehler über alle Module hinweg. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | Anzahl der Module mit explizitem `@arch_module(...)`. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | Wahr genau dann, wenn jeder Kompositionsschritt erfolgreich war. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Hilfsfunktion | Typ | Zweck |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | Stabiles Audit-Tag. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | Die 13 gepinnten Basisfeldnamen von `@arch_module(...)`. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Pin: Die Größe der Basisliste beträgt exakt 13. |

`core.architecture.parse.ArchParseError` stellt die 5 kanonischen
Verum-Fehlervarianten (`UnknownField`, `InvalidValue`, `MissingRequired`,
`UnknownVariant`, `NotAnArchModuleAttribute`) bereit und implementiert
`Display`, `Debug`, `PartialEq` und `Eq` (während
`verum_kernel::arch_parse::ArchParseError` eine 6., nur im Kernel vorhandene
Variante `DuplicateDeclaration` für wiederholte Deklarationen oder Felder
hinzufügt).

Zusätzlich zu den 13 gepinnten Basisfeldnamen (`exposes`, `requires`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`) akzeptiert
`verum_kernel::arch_parse::parse_arch_module` die Record-Felder
`declarations` (`ShapeDeclarations`) und `cve_closure` (`CveClosure`,
äquivalent zu den drei flachen `cve_closure_*`-Feldern).

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Hilfsfunktion | Typ | Zweck |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | Stabiles Audit-Tag (12 Zweige). |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | Stabiles Zweig-Tag zur Serialisierung ohne Preisgabe innerer Nutzdaten. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | Stabiles Audit-Tag (4 Zweige). |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | Wahr genau dann, wenn der Zweig `HoldsBoth` ist — der einzige stabile Zweig. |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| Aggregierte Stabilität — eine leere Liste liefert `false` (Ablehnung von Stabilität aus Mangel an Evidenz). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | Zählt Einträge, bei denen `diverges == true` gilt. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Hilfsfunktion | Typ | Zweck |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | Stabiles Audit-Tag (5 Zweige). |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | Stabiles Audit-Tag. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | Stabiles Audit-Tag (4 Zweige). |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | Wahr genau dann, wenn der Zweig `Accepted` vorliegt. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | Wahr genau dann, wenn jeder erhaltene Abdeckungseintrag `held_before ∧ held_after ∧ preserved_actual` erfüllt. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | Wahr genau dann, wenn jeder gewonnene Abdeckungseintrag `¬held_before ∧ held_after ∧ gained_actual` erfüllt. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | Wahr genau dann, wenn jeder Schritt akzeptiert wurde UND die Kette nicht leer ist. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Hilfsfunktion | Typ | Zweck |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Stabiles Beobachter-Art-Tag für die Shape-Projektion. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Stabiles Audit-Tag. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Wahr genau dann, wenn jeder Eintrag `Agree` ist. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Spiegel von `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `verdict.equivalent` ist genau dann korrekt, wenn nicht leer UND alle Übereinstimmungen `Agree` sind. Der AT-3-Abschluss erfordert zusätzlich die vollständige kanonische 5er-Liste. |

## 3. Soundness-Pins {#3-soundness-pins}

Ein **Soundness-Pin** ist eine Verum-seitige Funktion, die eine
nicht-triviale Eigenschaft der Hilfsfunktionen zusichert, welche allein
aus den Hilfsfunktionen ableitbar ist. Pins dienen als ausführbare
Spezifikation — sie schlagen lautstark fehl, wenn die Implementierungen
der Hilfsfunktionen von ihrem Vertrag abweichen, und bilden die
natürliche Grundlage für stärkere Beweise auf Verum-Ebene.

### 3.1 Pins in `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// Primitive der CVE-Architekturspezifikation (AP-033..AP-040-Abschluss)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — nur StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — alle drei Schwellenwerte gesetzt
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom verschieden
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — kanonische Smart-Konstruktoren
public fn seven_configurations_closure_exhaustive() -> Bool; // 27-Zellen-CveAxisMode³-Abschluss
```

Jede Funktion wertet bei einer korrekten Implementierung zu `true` aus;
der seitenübergreifende Pin-Test prüft sie ab.

### 3.2 Pins in `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 Pins in `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 Basis + 8 CVE-AH + 6 Beweisehrlichkeit)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 Pins in `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth eindeutig stabil
public fn empty_invariants_unstable_pin() -> Bool;        // leere Liste => instabil

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted einziger Erfolg
public fn empty_chain_rejected_pin() -> Bool;             // leere Kette zurückgewiesen

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // leer => nicht äquivalent
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree verschieden
```

## 4. Garantie der seitenübergreifenden Ausrichtung {#4-cross-side-alignment-guarantee}

Die Verum-seitigen Hilfsfunktionen spiegeln Rust-seitige Berechnungen in
`verum_kernel::arch::*`. Drift bricht den architektonischen Typprüfer,
daher pinnt [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
beide Seiten — Variantenanzahlen, Tag-Strings, Vorhandensein der Hilfsfunktionen —
und lässt die CI bei jeder Abweichung fehlschlagen.

## 5. Warum die Hilfsfunktionen reine Daten sind {#5-why-the-helpers-are-pure-data}

Eine Eigenschaft ist *auf reinen Daten entscheidbar*, wenn ihre Auswertung
ausschließlich die Werte der Eingabe benötigt — keinen Kernel-Zustand, kein FFI,
keinen Verifikations-Solver, keine AST-Traversierung über die Eingabe selbst
hinaus. Alle obigen Hilfsfunktionen erfüllen dies:

- `lifecycle_rank` matcht auf der Variante — 9 Zweige, konstante Zeit.
- `stratum_is_admissible` matcht auf der Variante — 4 Zweige.
- `foundation_directly_subsumed_by` matcht auf dem Paar —
  endliche Fallunterscheidung.
- `tier_compatible_with` hat im Wesentlichen dieselbe Form mit einem
  beschränkten inneren `tier_list_contains`-Durchlauf.
- `cve_closure_degree` zählt `Maybe.Some`-Diskriminanten auf einem
  dreifeldrigen Record.
- `time_point_precedes` matcht auf dem Paar — verzweigende Zukünfte
  sind explizit unvergleichbar.

Was *nicht* reine Daten sind:

- **Capability-Fluss-Inferenz.** Die Bestimmung der Capability-Menge, die ein
  Funktionsrumpf tatsächlich ausübt, erfordert das Durchlaufen des typisierten
  AST. Dies verbleibt im Kernel und in der ATS-V-Compilerphase
  (`AP-001 CapabilityEscalation`).
- **Verifikation von Boundary-Invarianten.** Ob der tatsächliche
  Message-Passing-Code des Cogs die deklarierten Invarianten bewahrt, ist eine
  Eigenschaft auf Rumpf-Ebene, nicht auf Shape-Ebene.
- **Zyklen-Erkennung im Kompositionsgraphen.** Erfordert die vollständige
  Sicht auf den Modulgraphen, nicht nur ein einzelnes Shape.

Diese verbleiben `@kernel_discharge(...)`-Axiome. Die Disziplin lautet:
*Wenn* eine Eigenschaft allein aus den Oberflächentypen entscheidbar ist, wird
sie eine `public fn`; andernfalls bleibt sie ein Kernel-Discharge-Axiom.

## 6. Typisierte Hilfsattribute {#6-auxiliary-typed-attributes}

Über `@arch_module(...)` hinaus liefert `verum_kernel::arch_parse`
Parser für vier typisierte Hilfsattribute, die den Hauptträger mit
fokussierten, orthogonalen Annotationen ergänzen. Alle vier nutzen die
reguläre Verum-Attributgrammatik (`@name` oder `@name(...)` mit
`named_arg_list`) — es wurde keine neue Grammatikproduktion eingeführt.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Hebt das Verbot `AP-004 TierMixing` für die annotierte Funktion auf. Eine
Bridge eliminiert nicht die Kosten des tierübergreifenden Übergangs; sie
deklariert ihn als beabsichtigt, sodass die Audit-Chronik jeden
tierübergreifenden Übergang zur Prüfung aufzeichnen kann.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

Der Kernel-seitige Typ ist `verum_kernel::arch::BridgeTier`; der
Parser ist `verum_kernel::arch_parse::parse_bridge_tier`. Eine
No-Op-Bridge (`from == to`) ist parsbar, wird aber vom architektonischen
Typprüfer beanstandet.

### 6.2 `@deterministic` {#6-2-deterministic}

Ein Marker-Attribut (ohne Argumente), das deklariert, dass eine Funktion bei
identischen Eingaben über Läufe, Hosts und Taktdomänen hinweg identische
Ausgaben liefern muss. Konsumiert durch `AP-015 DeterministicViolation`:
Aufrufe nicht-deterministischer Primitive (`Random`, Systemuhr,
Dateisystem-Metadaten, Netzwerk) innerhalb der markierten Funktion lösen den
Verstoß aus.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

Geparst durch `verum_kernel::arch_parse::parse_deterministic` (Argumente
werden mit `ArchParseError.InvalidValue` zurückgewiesen). Determinismus
ist das Fundament für Replay-Verifikation und deterministische
Simulationstests.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Heftet über `verum_kernel::arch_parse::parse_mtac_decision` eine
typisierte Aussage des Modal-Temporalen Architekturkalküls (MTAC) an eine
Funktion oder ein Cog. Jedes `MtacDecisionAttr` ist eine zeitindizierte,
durch einen Beobachter bezeugte, modal typisierte Architekturverpflichtung.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

Alle vier Felder sind Pflichtfelder; fehlt eines, wird
`ArchParseError.MissingRequired` ausgelöst. Der Attribut-Parser
akzeptiert parameterfreie Variantenschreibweisen (`TimePoint.Now`, alle
fünf kanonischen `Observer`-Varianten, `ArchProposition.FoundationStable`
/ `PublicApiUnchanged` sowie alle sechs MAL-Modalitäten `Necessity`,
`Possibility`, `Eventually`, `Always`, `Until`, `Counterfactual` /
`CounterfactualImpl`).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Geltungsbereichs-Attribut für Cog-übergreifende Invarianten, geparst von
`verum_kernel::arch_parse::parse_arch_corpus`. Während `@arch_module(...)`
das Shape eines einzelnen Cogs beschreibt, beschreibt `@arch_corpus(...)`
Eigenschaften, die über den gesamten Korpus hinweg gelten.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("legacy.zfc_module", "zfc_to_hott_bridge_corpus"),
    ],
)
module my_app.corpus_root;
```

Beide Felder sind optional; fehlende Felder verwenden standardmäßig die
kanonische 4er-Liste bzw. keine deklarierten Bridges. Die Deklarationen
in `foundation_bridges` autorisieren Foundation-übergreifende Komposition
für die benannten Paare (wodurch `AP-005 FoundationDrift` verhindert wird).

## 7. Foundation-Tag — Verwendungskonvention {#7-foundation-tag-usage-convention}

Das Enum `Foundation` besitzt sieben Bewohner, wobei `ZfcTwoInacc` als
aktiver Standard im gesamten Standardbibliotheks-Korpus dient. Die
übrigen Varianten haben präzise Rollen, die durch die Metatheorie
definiert sind:

| Tag | Wann zu verwenden |
|---|---|
| `Foundation.ZfcTwoInacc` | **STANDARD.** Der `.vr`-Quelltext des Cogs ist in Verums Standard-Metatheorie implementiert (ZFC + 2 stark unerreichbare Kardinalzahlen). Standardbibliotheks-Cogs verwenden dieses Tag, einschließlich `core/math/hott.vr` und `core/math/cubical.vr`, die zwar HoTT-/kubische Primitive exponieren, aber selbst in ZFC implementiert sind. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **RESERVIERT.** Für Cogs, deren `.vr`-Quelltext-Semantik die benannte Foundation erfordert, um korrekt zu sein — d. h. Cogs, die (a) Konstrukte verwenden, die nur in dieser Foundation existieren (z. B. Univalenz als definitorische Gleichheit statt als Axiom), und (b) Verfeinerungsprädikate besitzen, deren Wahrheitswerte von den eigenen Axiomen der Foundation abhängen. Beibehalten für den Subsumtionsgraphen (`foundation_directly_subsumed_by`) und Multi-Foundation-Erweiterbarkeit. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Für benutzerdefinierte Foundations, die über den Registrierungsmechanismus `@framework(corpus, ...)` zugelassen werden. |

**Architektonischer Pin (`AP-023 FoundationForgery`)**: Ein Cog mit
`Foundation.Hott` (oder einer anderen Nicht-`ZfcTwoInacc`-Variante) zu
markieren, wenn der `.vr`-Quelltext tatsächlich in ZFC implementiert ist,
stellt selbst einen Defekt dar. Der architektonische Typprüfer löst
`AP-023` aus, wenn die deklarierte Foundation nicht mit den zitierten
Axiomen übereinstimmt.

Das Tag `Foundation.ZfcTwoInacc` trifft daher korrekt auf `core/math/hott.vr`
(und verwandte Module) zu, weil die Implementierung ZFC-korrekt ist;
nachgelagerte Cogs, die HoTT-Axiome über `@framework(hott, "...")`-Annotationen
zitieren, ändern daran nichts — sie fügen lediglich Zitationsmetadaten für
das Audit der vertrauenswürdigen Grenze hinzu.

## 8. Hinweis zur Variantenbenennung — `Tier.Check` {#8-variant-naming-note-tier-check}

Sowohl `core.architecture.types.Tier` als auch `verum_kernel::arch::Tier`
benennen das reine Typprüfungs-Ausführungs-Tier `Check` (nicht `TierCheck`).
Der Kernel-Parser `verum_kernel::arch_parse::parse_tier` akzeptiert
`Tier.Check` in `@arch_module(at_tier: Tier.Check)` und weist
`Tier.TierCheck` mit `ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`
zurück. Der seitenübergreifende Ausrichtungstest `pin_tier_variants_aligned`
erzwingt, dass beide Seiten den Bezeichner `Check` beibehalten.
