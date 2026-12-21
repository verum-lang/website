---
sidebar_position: 4
title: Architektur
description: "Bibliothek des ATS-V Architectural Type System — kanonische Typen, 46-Muster-Anti-Pattern-Katalog, MTAC sowie Module für kontrafaktische Analyse, Adjunktion, Yoneda, Komposition, Korpus und Phasen-Orchestrierung."
status: regression-only
locale: "de"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/de/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V Architectural Type System {#core-architecture-ats-v-architectural-type-system}

`core.architecture` ist die Verum-native Seite des **Architectural Type
System (ATS-V)**. Sie spiegelt die Kernel-seitigen Primitive in
`crates/verum_kernel/src/arch*.rs` über den zweiseitigen Pin-Test in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, der CI bei jeder
Abweichung fehlschlagen lässt.

## Disziplin der Wiederverwendung statt Neuerfindung {#reuse-over-invention-discipline}

Die ATS-V-Erweiterung ist bewusst KEIN separates Typsystem. Sie nutzt
die bestehende Sprachoberfläche wieder:

1. **Ein typisiertes Attribut** — `@arch_module(...)` — erkannt durch
   compilerinterne Weiterleitung in der allgemeinen Form
   `identifier(args)` aus `grammar/verum.ebnf`.
2. **Diese Bibliothek** — Verum-native `type X is variant_list`- und
   Record-Deklarationen, die die Kernel-seitigen Primitive spiegeln.
3. **Modulweise Kernel-Entladungsbrücken**, deklariert als
   `@kernel_discharge(<intrinsic>)`-Axiome — eine pro Architektur-Teilsystem,
   nach demselben Muster wie `core.verify.separation_soundness` und
   `core.verify.codegen_soundness`.

Keine neuen Schlüsselwörter, keine neuen Grammatikproduktionen; alles
nutzt die bestehende Attribut-, Axiom- und Alignment-Pin-Maschinerie.

## Moduldeklarationen und Abdeckung {#module-declarations-and-coverage}

Jedes Modul unter `core/` muss eine geparste `@arch_module(...)`-Deklaration
tragen. Das Gate `pin_universal_arch_module_coverage_in_core` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs` prüft Modulattribute
und validiert ihre Argumente mit dem Architektur-Attributparser. Ein
Kommentar mit dem Attributnamen ist keine Deklaration. Das Gate meldet
fehlende oder fehlerhafte Deklarationen; es belegt nicht die funktionale
Korrektheit oder Vollständigkeit der Architekturanalyse eines Moduls.

`Lifecycle.Definition` kennzeichnet eine Definition und kein bewiesenes
Theorem. Fügen Sie keine Theorem-Etiketten, bewahrten Invarianten oder
Beweiszeugen allein zur Abdeckung hinzu. Geben Sie nur die Schranken und
Nachweise an, die das Modul tatsächlich liefert. Insbesondere legt ein
weggelassenes Feld `requires` oder `exposes` keine verfasste Schranke
fest, während eine explizit leere Liste diese Oberfläche auf leer
beschränkt. Ein inferierter oder Standardwert ist kein Nachweis
verfasster Absicht.

Das typisierte Vokabular wird mit `core.architecture.types` geteilt.
Eine Deklaration muss stets gemeinsam mit den aufgelösten Operationen
des Compilers, verfügbaren Analyseeingaben und unabhängig geprüften
Nachweisen interpretiert werden. Siehe
[inferierte und fixierte Architektur](../architecture-types/ats-v2-direction.md)
für die getrennten Rollen von Deklarationen, inferierten Abhängigkeiten
und Beweisverpflichtungen.

## Modulverzeichnis {#module-roster}

| Datei | Inhalt |
|---|---|
| `types.vr` | Kanonische Primitive — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema` sowie CVE-Architektur-Spezifikationstypen (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | 46-Muster-Katalog — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, reine Hilfsfunktionen und 20 Kernel-Entladungsbrücken |
| `mtac.vr` | Modal-Temporaler Architekturkalkül — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` und das kanonische 5-Beobachter-Register |
| `adjunction.vr` | Adjunktions-Analysator für Refactorings — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Zerstörungsfreie kontrafaktische Analyse — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Yoneda-Äquivalenzprüfer — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | Oberfläche des ATS-V-Kompilierphasen-Orchestrators — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Cog-übergreifende Invarianten — `CorpusInvariant`, `CorpusViolation`, `CorpusReport` und 4 Basisprüfungen |
| `composition.vr` | Typisierte Komposition `A ⊗ B` — `CompositionResult` und Assoziativitäts-Pin |
| `parse.vr` | Fehlertyp des `@arch_module(...)`-Parsers — `ArchParseError` (5 Varianten) und 13-Felder-Roster-Pin (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Registrierte benutzerdefinierte Capability-Namen (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Modulwurzel und Re-Exporte |

## Kanonische Primitive (`types.vr`) {#canonical-primitives-types-vr}

Jede Variante unten ist in `core/architecture/types.vr` deklariert. Eine
Capability legt fest, welche Operationen ein Cog auf einer markierten
Ressource ausführen darf.

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // in capability_ontology.vr registriert

public type Foundation is
    | ZfcTwoInacc               // Standard in @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // grundlegend — hier liegen die meisten Module
    | LCls
    | LClsTop
    | LAbs;

// Neun Lebenszyklusstufen; die meisten tragen einen Begründungstext oder eine Bedingungsliste.
public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Ein Modulkopf kann Definitionen beschreiben, ohne einen Beweis zu
behaupten. Beispielsweise deklariert das Windows-Fehlercode-Modul:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Anti-Pattern-Register (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 kanonische Anti-Patterns in fünf Bändern, jedes mit einem stabilen
Code-String `ATS-V-AP-NNN`, den `anti_pattern_code_str` liefert:

- **AP-001..010** — Capability- und Kompositionskern (z. B. `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — Grenz-, Lebenszyklus- und Capability-Ontologie-Erweiterungen (z. B. `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — Modal-temporale MTAC-Zweige (z. B. `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — Band für CVE-Artikulationshygiene (z. B. `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — Band für Beweisehrlichkeit und Anti-Reward-Hacking (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Jede `AntiPatternViolation` trägt `code`, `severity`, `summary`,
`human_message` und `auto_fix_suggestion: Maybe<Text>`, während
`DiagnosticContext` die Felder `cog_name` und `parent_module` liefert.

```verum
public type Severity is
    | Error     // harter Fehler — bricht strikte Audits ab
    | Warning   // nicht blockierend — Standard im Soft-Modus
    | Hint;     // hinweisende Verbesserung
```

## Modal-Temporaler Architekturkalkül (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC formalisiert die zeitliche und entscheidungsverzweigte Entwicklung
von Architektur-Shapes über `TimePoint`, `Decision`, `Observer`,
`ArchProposition`, `ModalAssertion`, `ArchEvolution`,
`CounterfactualPair` und `AdjunctionWitness`:

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## Kontrafaktische Analyse (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Zerstörungsfreie „Was-wäre-wenn“-Analyse über Architekturmetriken:
„Würde dieses Refactoring Invariante X bewahren, wenn wir eine
alternative Entscheidung träfen?“ Beide Entscheidungen bleiben typisierte
Shapes; die Engine berechnet vergleichende Metriken, ohne Quellregister
zu verändern.

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

`overall_stable` gilt genau dann, wenn `invariant_evaluations` nicht
leer ist und jede Auswertung den Status `InvariantStatus.HoldsBoth`
trägt.

## Adjunktions-Analysator (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modelliert Architektur-Refactorings als adjungierte Funktorpaare
`F: Old → New ⊣ G: New → Old` und erkennt vier kanonische Adjunktionen
(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) sowie `CustomAdjunction(Text)`. Die Analyse liefert
eine `AdjunctionAnalysis` mit dem Urteil `Accepted`, `BrokenAdjointPair`,
`PreservationFailure` oder `GainClaimFailure` und komponiert Ketten über
`RefactoringChain` / `ChainAnalysis`.

## Yoneda-Äquivalenzprüfer (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` ist ein Record, der die Übereinstimmung über das
kanonische Fünf-Beobachter-Register (`EndUser`, `PeerCog`,
`Stakeholder`, `Auditor`, `Adversary`) zusammenfasst:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Zwei Architektur-Shapes sind genau dann Yoneda-äquivalent, wenn
`agreements` nicht leer ist und jeder kanonische Beobachter
`AgreementStatus.Agree` projiziert. Prüfen Sie `agreements` direkt, um
die Basis- und Alternativ-`ShapeObservation` jedes Beobachters zu sehen
und abweichende Beobachter zu identifizieren; `disagreement_count` zählt
die `Disagree`-Einträge.

## Komposition (`composition.vr`) {#composition-composition-vr}

Die typisierte Komposition `A ⊗ B` liefert `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) und
unterliegt dem Assoziativitäts-Pin `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` für
jedes paarweise kompatible Tripel.

## Korpus-Invarianten (`corpus.vr`) {#corpus-invariants-corpus-vr}

Cog-übergreifende Invarianten gelten über den gesamten
Abhängigkeitsgraphen statt nur für ein einzelnes Modul. Die vier
kanonischen `CorpusInvariant`-Prüfungen sind:

- `NoCircularDependencies` — der Kompositionsgraph ist über alle Cogs hinweg azyklisch.
- `FoundationConsistency` — alle Cogs teilen dieselbe Grundlage, oder Paare unterschiedlicher Grundlagen deklarieren ein explizites `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` — kein Cog deklariert `MsfsStratum.LAbs`.
- `CapabilityClosure` — jede benötigte Capability wird von einem produzierenden Cog offengelegt oder ist mit `transfers_privilege: true` in `capability_ontology` registriert.

Jede `CorpusViolation` trägt `kind`, `summary`, `human_message` und
`affected_cogs`.

## Phasen-Orchestrator (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` spiegelt `verum_kernel::arch_phase`, das
zwischen Typinferenz und VBC-Codegenerierung läuft (verdrahtet in
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Die Verum-Seite
stellt `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, reine Tragfähigkeits- und
Aggregationshilfsfunktionen (`module_arch_result_is_load_bearing`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`) sowie die Brücke
`@kernel_discharge("kernel_arch_phase_orchestrator")` bereit, die von
`verum_kernel::arch_phase::run_arch_phase` getragen wird.

## Status {#status}

| Datei | Status |
|---|---|
| `mod.vr` | **undocumented** — Modulwurzel und Re-Exporte |
| `types.vr` | **unverified** — kanonische Primitive — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **unverified** — 46-Muster-Katalog und Brücken — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — MTAC-Primitive und Hilfsfunktionen — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — kontrafaktische Metriken und Bericht — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — Analysator und Refactoring-Kette — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — Prüfer und Beobachter-Register — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — `⊗`-Komposition und Assoziativitäts-Pin — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 Basis-Invarianten — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — Orchestrator-Oberfläche — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — Parser-Fehler und 13-Felder-Roster-Pin — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — Register benutzerdefinierter Capabilities — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Zweiseitige Ausrichtung {#cross-side-alignment}

Die Kernel-seitigen Primitive liegen in `crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` bildet den zweiseitigen
Pin: Jede Abweichung (eine neue Variante auf einer Seite, ein
umbenanntes Feld auf der anderen oder eine Abweichung der
Schweregrad-Bänder) lässt CI vor dem Merge fehlschlagen.

Dies folgt derselben Ausrichtungsdisziplin wie
`crates/verum_common/src/well_known_types.rs` ↔
`core/base/primitives.vr` — eine einzige kanonische Wahrheitsquelle auf
der Kernel-Seite, eine Verum-native Projektion auf der Bibliotheksseite
und ein Pin-Test, der bei Drift anschlägt.
