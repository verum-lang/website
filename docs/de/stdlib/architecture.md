---
sidebar_position: 4
title: Architektur
description: "Bibliothek für das ATS-V Architectural Type System — kanonische Typen + 32-Muster-Anti-Patterns + MTAC + kontrafaktische Analyse / Adjunktion / Yoneda / Komposition / Korpus / Phasen-Orchestrierung."
status: regression-only
locale: "de"
canonicalId: "stdlib/architecture"
canonicalSha256: "0b9f4b909a06ac43"
slug: "/de/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V Architectural Type System {#core-architecture-ats-v-architectural-type-system}

`core.architecture` ist die Verum-native Seite des **Architectural
Type System v6.5 (ATS-V)**. Es spiegelt die Kernel-seitigen Primitive
in `crates/verum_kernel::arch*` über den seitenübergreifenden Pin-Test in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, der die CI bei jeder
Abweichung fehlschlagen lässt.

## Disziplin der Wiederverwendung vor Neuerfindung {#reuse-over-invention-discipline}

Die ATS-V-Erweiterung ist absichtlich KEIN separates Typsystem. Sie
verwendet die bestehende Sprachoberfläche wieder:

1. **EIN typisiertes Attribut** — `@arch_module(...)` — erkannt durch
   compiler-internen Dispatch. Folgt dem Architekturprinzip V8.1 META1
   und der generischen `identifier(args)`-Form in
   `grammar/verum.ebnf`.
2. **DIESE Bibliothek** — Verum-native `type X is variant_list`-Deklarationen,
   die die Kernel-seitigen Primitive spiegeln.
3. **Kernel-Entladungsbrücken pro Modul**, deklariert als
   `@kernel_discharge(<intrinsic>)`-Axiome — eines pro
   Architektur-Subsystem. Dasselbe Muster wie `core.verify.separation_soundness`
   und `core.verify.codegen_soundness`.

Null neue Schlüsselwörter; null neue Compiler-Phasen; alles nutzt die
bestehende Attribut-, Axiom- und seitenübergreifende Pin-Maschinerie wieder.

## Moduldeklarationen und Abdeckung {#module-declarations-and-coverage}

Jedes Modul unter `core/` muss über eine geparste `@arch_module(...)`-Deklaration
verfügen. Das Gate `pin_universal_arch_module_coverage_in_core` prüft
Modulattribute und validiert deren Argumente über den Architektur-Attributparser.
Ein Kommentar mit dem Attributnamen ist keine Deklaration.
Das Gate meldet fehlende oder fehlerhafte Deklarationen; es weist weder die
funktionale Korrektheit noch die Vollständigkeit der Architekturanalyse eines Moduls nach.

`Lifecycle.Definition` kennzeichnet eine Definition und kein bewiesenes Theorem.
Fügen Sie Theorem-Labels, erhaltene Invarianten oder Beweiszeugen nicht allein
zur Erfüllung der Abdeckung hinzu. Ergänzen Sie nur die Einschränkungen und
Nachweise, die das Modul tatsächlich liefert. Insbesondere erlegt ein weggelassenes
Feld `requires` oder `exposes` keine autorisierte Einschränkung auf, während eine
explizit leere Liste diese Oberfläche auf leer einschränkt. Ein abgeleiteter oder
Standardwert ist kein Nachweis für eine autorisierte Absicht.

Das typisierte Vokabular wird mit `core.architecture.types` geteilt. Eine Deklaration
muss weiterhin zusammen mit den aufgelösten Operationen des Compilers, den verfügbaren
Analyseeingaben und etwaigen unabhängig geprüften Nachweisen interpretiert werden. Siehe
[abgeleitete und fixierte Architektur](../architecture-types/ats-v2-direction.md) für die
getrennten Rollen von Deklarationen, abgeleiteten Abhängigkeiten und Beweisverpflichtungen.

## Modulverzeichnis (12 Dateien, 4 703 Zeilen) {#module-roster-12-files-4-703-lines}

| Datei | Zeilen | Inhalt |
|---|---:|---|
| `types.vr`              | 1767 | Kanonische Primitive — Capability / Boundary / Composition / Lifecycle / Foundation / Tier / MsfsStratum / CveClosure / Shape / CapabilitySchema |
| `anti_patterns.vr`      |  691 | 32-Muster-Katalog — AntiPatternCode / AntiPatternViolation / Severity / DiagnosticContext + 12 Kernel-Entladungsbrücken |
| `mtac.vr`               |  458 | Modal-Temporal Architectural Calculus — Modal-/Temporal-/Adjunktionszeugen + kanonischer Beobachterkatalog |
| `adjunction.vr`         |  294 | Adjunktionsanalysator für Refactorings — CanonicalAdjunction / Refactoring / AdjunctionAnalysis / RefactoringChain |
| `counterfactual.vr`     |  283 | Nicht-destruktives kontrafaktisches Schließen — ArchMetric / MetricValue / InvariantStatus / CounterfactualReport |
| `yoneda.vr`             |  244 | Yoneda-Äquivalenzprüfer — ShapeObservation / AgreementStatus / YonedaVerdict |
| `phase.vr`              |  183 | Orchestrator für ATS-V Phase 6.5 — ModuleArchResult / ArchPhaseReport / CompositionStep / CompositionVerificationReport |
| `corpus.vr`             |  143 | Cog-übergreifende Invarianten — CorpusInvariant / CorpusViolation / CorpusReport + 4 Basisprüfungen |
| `composition.vr`        |  128 | Typisierte Operation A ⊗ B — CompositionResult + Assoziativitäts-Pin |
| `parse.vr`              |  117 | `@arch_module(...)`-Parser-Fehlertyp — ArchParseError (5 Varianten) + Pin für kanonischen Feldkatalog |
| `capability_ontology.vr`|  112 | Registrierte Custom-Capability-Namen |
| `mod.vr`                |  283 | Re-Exporte + Modulkopf |

## Kanonische Primitive (`types.vr`) {#canonical-primitives-types-vr}

Jede Variante unten ist direkt aus `core/architecture/types.vr` übernommen. Eine
Capability legt fest, welche Operationen ein Cog auf einer markierten Ressource
ausführen darf.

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
    | ZfcTwoInacc               // der Standardwert in @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // fundamental — die meisten Module liegen hier
    | LCls
    | LClsTop
    | LAbs;

// Neun Lebenszyklusstufen, und die meisten tragen ein Begründungs-Text.
// Es gibt kein `Sketch`, `Lemma` oder `Deprecated`.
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

Ein Modulkopf kann Definitionen beschreiben, ohne einen Beweis zu behaupten. Zum
Beispiel deklariert das Windows-Fehlercode-Modul:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Anti-Pattern-Katalog (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

32 kanonische Anti-Patterns, jeweils mit einem stabilen AntiPatternCode (z. B.
`AP001_GodModule`, `AP017_FoundationDowngrade`,
`AP032_CorpusObservationGap`). Jede Verletzung erscheint mit einem
DiagnosticContext (Modul / Span / Schweregrad / Kernel-Entladungszeuge),
der durch die Standard-Diagnosepipeline fließt — keine
Seitenkanal-Berichterstattung.

Schweregradstufen: `Hint | Info | Warning | Error | KernelBlock`. Die
oberste Stufe (`KernelBlock`) lässt die Verifikationsphase hart fehlschlagen;
die übrigen erscheinen als Diagnosen, ohne anzuhalten.

## Modal-Temporal Architectural Calculus (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC formalisiert die zeitliche Entwicklung von Architekturformen:

```verum
public type ModalKind is Necessity | Possibility | Strict | Weak;
public type TemporalKind is Always | Eventually | Until | Since;

public fn modal_is_temporal(m: &ModalKind) -> Bool;
public fn modal_is_modal(m: &ModalKind) -> Bool;
public fn time_point_precedes(a: &TimePoint, b: &TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    w: &AdjunctionWitness, f: &Functor, g: &Functor
) -> Bool;
```

## Kontrafaktisches Schließen (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Nicht-destruktive „Was-wäre-wenn“-Analyse auf Architekturmetriken:
„Würde dieses Refactoring die Invariante X bewahren, wenn ich es anwende?“ Die
Engine mutiert niemals die maßgeblichen Register — jedes Kontrafaktum
wird gegen ein temporäres Overlay berechnet und verworfen.

```verum
// Zehn Metriken, jeweils ein ZÄHLER oder eine Ordinalzahl über eine Dimension —
// nicht die fünf Aggregatnamen, die diese Seite früher auflistete.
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
    | CveCompleteness;

// Der Bericht benennt die beiden ENTSCHEIDUNGEN, die er vergleicht, und enthält
// Ergebnisse pro Metrik und pro Invariante; es gibt kein Basis-/Kontrafaktum-Map-Paar
// und kein `is_safe`.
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

## Adjunktionsanalysator (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Identifiziert kanonische Adjunktionen in der Codebasis und schlägt
Refactoring-Ketten vor, die sie bewahren. Das Muster „F ⊣ G“ wird
strukturell erkannt (Hom-Mengen-Isomorphie, bezeugt an der Aufrufgrenze);
Refactorings, die die Adjunktion stören, erscheinen als Diagnosen.

## Yoneda-Äquivalenzprüfer (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` ist ein RECORD, kein Summentyp:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Zwei Architekturformen sind genau dann Yoneda-äquivalent, wenn sie bei allen
Beobachtern übereinstimmen, was `equivalent` meldet; der Prüfer zählt den
kanonischen Beobachterkatalog auf und protokolliert die Übereinstimmung JEDES
Beobachters in `agreements`, mit `disagreement_count` als Zusammenfassung.
Lesen Sie die abweichenden Beobachter aus `agreements` aus — das Urteil
trägt kein einzelnes Gegenbeispiel.

Das Urteil und die Beobachtungstypen sind in `core/architecture/yoneda.vr` deklariert.

## Komposition (`composition.vr`) {#composition-composition-vr}

Operation A ⊗ B mit einem Assoziativitäts-Pin: `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`
muss für jedes komponierbare Tripel gelten. Der Pin-Test lässt die CI bei
jeder Abweichung der `CompositionResult`-Semantik fehlschlagen.

## Korpusinvarianten (`corpus.vr`) {#corpus-invariants-corpus-vr}

Cog-übergreifende Invarianten, die über den gesamten Abhängigkeitsgraphen
gelten — nicht pro Modul, sondern auf Korpusebene. Vier Basisprüfungen:
Fundament-Monotonie, Lebenszyklus-Monotonie, Stratum-Einhaltung,
CVE-Abschluss-Erhaltung. Jede Verletzung trägt die beiden beteiligten Cogs
plus den Zeugen.

## Phasen-Orchestrator (`phase.vr`) {#phase-orchestrator-phase-vr}

Der Einstiegspunkt für ATS-V Phase 6.5. Die Kompilierung pro Modul läuft
über `phase::run_module(...)`; die modulübergreifende Komposition läuft
über `phase::compose(...)`. Beide geben strukturierte Berichte mit
vollständigen Diagnose-Payloads zurück.

## Status {#status}

| Datei | Status |
|---|---|
| `mod.vr` / `types.vr` | **undokumentiert** — kanonische Primitive + Re-Exporte — noch keine Konformitäts-Suite |
| `anti_patterns.vr` | **unverifiziert** — vollständiger 32-Muster-Katalog — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverifiziert** — vollständige MTAC-Primitive + Hilfsfunktionen — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverifiziert** — vollständige Berichtsoberfläche — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverifiziert** — Analysator + Refactoring-Kette — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverifiziert** — Prüfer + Beobachterkatalog — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **nur Regression** — ⊗ + Assoziativitäts-Pin — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **nur Regression** — 4 Basis-Invarianten — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **nur Regression** — Orchestrator-Oberfläche — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **nur Regression** — Parser-Fehler + Katalog-Pin — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverifiziert** — Custom-Capability-Register — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Seitenübergreifende Ausrichtung {#cross-side-alignment}

Die Kernel-seitigen Primitive liegen in `crates/verum_kernel::arch*`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` ist der seitenübergreifende
Pin: Jede Abweichung (neue Variante auf einer Seite, umbenanntes Feld auf der
anderen, Umsortierung der Schweregradstufen) lässt die CI vor dem Merge
fehlschlagen.

Dies ist dieselbe Ausrichtungsdisziplin wie
`crates/verum_common/src/well_known_types.rs`
↔ `core/base/primitives.vr` — eine einzige kanonische Quelle der Wahrheit auf
der Kernel-Seite, eine Verum-native Projektion auf der Bibliotheksseite, und ein
Pin-Test, der bei Abweichungen fehlschlägt.
