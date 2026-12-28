---
sidebar_position: 1
title: "Anti-Pattern-Katalog — Überblick"
description: "Sechsundvierzig kanonische Architekturdefekte, die ATS-V in fünf Bändern erkennt: Core, Ontologie, MTAC, CVE-Artikulationshygiene und Beweisehrlichkeit."
slug: "/de/docs/architecture-types/anti-patterns"
locale: "de"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Anti-Pattern-Katalog — Überblick {#anti-pattern-catalog-overview}

Das Architectural Type System für Verum (ATS-V) pflegt einen **kanonischen
Katalog von 46 Architekturdefekten**, die jeweils als Prädikat in
`crates/verum_kernel/src/arch_anti_pattern.rs` geprüft und in
`core/architecture/anti_patterns.vr` gespiegelt werden. Diese Seite indiziert
den Katalog, dokumentiert das Band für Beweisehrlichkeit (`AP-041` .. `AP-046`)
und verlinkt auf die bandspezifischen Referenzseiten.

Die geschlossene Aufzählung `AntiPatternCode` ist die einzige maßgebliche
Quelle; die Dokumentation folgt unmittelbar dem Katalog. Der Katalog ist über
`verum audit --arch-discharges` *aufzählbar* und *append-only*: Künftige
Versionen können neue Codes anfügen, während bestehende Codes niemals neu
nummeriert oder wiederverwendet werden.

## Eine `AP-001`-Verletzung diagnostizieren und beheben {#diagnose-and-fix-ap-001}

Angenommen, `src/fetcher.vr` öffnet eine ausgehende TCP-Verbindung, ohne `Capability.Network` in der `requires`-Liste seines `@arch_module` zu deklarieren:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Modul prüfen:** Führen Sie `verum arch query --at src/fetcher.vr --json` aus, um die aus dem Rumpf inferierte Capability-Oberfläche gegen den angegebenen `@arch_module(...)`-Pin abzugleichen, oder führen Sie `verum check` / `verum build` (`phase_ats_v`) aus, um `ATS-V-AP-NNN`-Diagnosen zur Kompilierzeit auszugeben (`verum arch check src/fetcher.vr` prüft ausschließlich die Attributkonsistenz von `@arch_module(...)`, ohne Rumpf-Capability-Inferenz).
2. **Diagnose lesen:** ATS-V meldet **`AP-001` (`CapabilityEscalation`)**, weil der inferierte Rumpf `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` verwendet, was in `requires` fehlt.
3. **Auf eine von zwei Arten beheben:**
   - **Capability autorisieren**, indem Sie `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` zu `requires: [...]` hinzufügen (sowie `BoundaryInvariant.AuthenticatedFirst` zu `preserves: [...]`, falls eine Netzwerkgrenze überschritten wird, um `AP-014` zu vermeiden).
   - **Unbeabsichtigten Aufruf entfernen** (beispielsweise einen schreibgeschützten Mock-Kontext in Tests injizieren), sodass der Rumpf zu `requires: []` passt.
4. **Erneut ausführen:** `verum arch query --at src/fetcher.vr --json` und `verum check` (sowie `verum audit --arch-discharges` für den Katalog-/Intrinsic-Selbsttest) ausführen, um null Verstöße zu bestätigen.

## 1. Die fünf Bänder {#1-the-four-bands}

Die 46 Muster teilen sich in fünf Bänder entsprechend
`verum_kernel::arch_anti_pattern::AntiPatternBand`:

| Band | Bereich | Belang | Seite |
|---|---|---|---|
| **Capability- und Kompositionskern** (`Core`) | AP-001 .. AP-010 | Capability-Disziplin, Kompositionsalgebra, Lifecycle-Ordnung, Fundament-Drift, Register-Vermischung, Transaktions-/Ressourcenüberspannung, Vollständigkeit der CVE-Closure | [classical](./classical.md) |
| **Grenz-/Lifecycle-/Capability-Ontologie** (`Base`) | AP-011 .. AP-026 | Stratum-Zulässigkeit, Grenzinvarianten, Nachrichtendeklarationen, Authentifizierung, `@deterministic`-Disziplin, lineare / affine / relevante Capability-Varianten, Persistenz- und Zeitgrenzverträge, transitiver Lifecycle, Drift zwischen Deklaration und Rumpf, Fundament-Inhalts-Ausrichtung | [ontology](./articulation.md) |
| **Modal-temporaler Architekturkalkül** (`Mtac`) | AP-027 .. AP-032 | Temporale Stabilität, kontrafaktische Fragilität, Refactoring-Adjunktionen, Eindeutigkeit universeller Eigenschaften, Erfüllbarkeit von Evolutionsauslösern, Yoneda-Beobachter-Funktor-Invarianz | [mtac](./mtac.md) |
| **CVE-Artikulationshygiene** (`CveAh`) | AP-033 .. AP-040 | Operationalisiert Primitive der [CVE-Architektur](../cve/overview.md): Verwendung zurückgezogener Zitate, Hypothese ohne Reifungsplan, Interpretation im reifen Korpus, Beobachter-Impersonation, grenzenloses Audit, implizites Substrat, Überdehnung der Verankerung, Selbstreferenz ohne Operator+Fixpunkt | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Beweisehrlichkeit & Anti-Reward-Hacking** (`ProofHonesty`) | AP-041 .. AP-046 | Operationalisiert Invarianten für Beweisehrlichkeit: vakuöse Verträge, stille `admit`/`sorry`-Lecks, bloße `bool`-Zeugenfelder, fehlende Nicht-Vakuuitätszeugen, unzertifizierte Builtins/Axiome, fehlende semantische Negativkontrollen | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

Die Bänder `Core` und `Base` decken statische Architekturdefekte ab, die anhand
einzelner Cog-Shapes und cog-übergreifender Peer-Graphen entscheidbar sind. Das
Band `Mtac` deckt die modal-temporale Oberfläche ab (nicht-linearer Zeitverband,
kontrafaktische Paare, Refactoring-Adjunktionen, Yoneda-Beobachter). Das Band
`CveAh` erzwingt die Offenlegungs- und Artikulationsregeln von CVE
(deklarierter `Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`SelfReferenceWitness` sowie `[I]`/`[H]`/`[✗]`-Lifecycle-Hygiene). Das Band
`ProofHonesty` schützt vor vakuösen Spezifikationen, unregistrierten
Zulassungen und nicht falsifizierbaren Verifikationsbehauptungen.

## 2. Der Katalog im Überblick {#2-the-catalog-at-a-glance}

| Code | Name | Band | Ausgelöst durch |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | Rumpf verwendet eine Capability, die nicht im angegebenen `requires` deklariert ist |
| AP-002 | CapabilityLeak | core | lineare / affine Capability wird über ihren deklarierten Geltungsbereich hinaus weitergegeben |
| AP-003 | DependencyCycle | core | `composes_with`-Graph enthält einen Zyklus |
| AP-004 | TierMixing | core | Cog der Stufe N ruft ohne Brücke in eine inkompatible Stufe M auf |
| AP-005 | FoundationDrift | core | Komposition von Cogs mit inkompatiblen Fundamenten ohne Brücke |
| AP-006 | RegisterMixing | core | Beweis / Entlastung zitiert ein verbotenes Register |
| AP-007 | TxStraddling | core | affine Transaktion überlebt eine `await`-Grenze ohne Geltungsbereich |
| AP-008 | ResourceStraddling | core | lineare Ressource (Datei-Handle, DB-Verbindung) überlebt ihren Geltungsbereich |
| AP-009 | LifecycleRegression | core | direkte Zitation fällt auf einen strikt niedrigeren Lifecycle-Rang zurück |
| AP-010 | CveIncomplete | core | Strict-Mode- oder `Lifecycle.Theorem`-Cog mit fehlender CVE-Closure-Achse |
| AP-011 | AbsoluteBoundaryAttempt | ontology | Cog deklariert `MsfsStratum.LAbs` (AFN-T-α-Verletzung) |
| AP-012 | InvariantViolation | ontology | deklarierte `BoundaryInvariant` in `preserves` wird nicht eingehalten |
| AP-013 | DanglingMessageType | ontology | modulübergreifender Nachrichtentyp nicht in `messages_in` / `messages_out` deklariert |
| AP-014 | UnauthenticatedCrossing | ontology | Netzwerkgrenze ohne `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | `@deterministic`-Funktion ruft nicht-deterministische Primitive auf |
| AP-016 | CapabilityDuplication | ontology | lineare (`@quantity(1)`) Capability wird mehr als einmal konsumiert |
| AP-017 | OrphanCapability | ontology | relevante Capability in `requires` deklariert, aber niemals ausgeübt |
| AP-018 | MissingHandoff | ontology | Peer in `composes_with` verlangt eine Capability, die nicht in `exposes` enthalten ist |
| AP-019 | FoundationDowngrade | ontology | starkes Fundament wird ohne Brücke auf ein schwächeres herabgestuft |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` wird über ihre deklarierte TTL hinaus verwendet |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` für eine nicht-dauerhafte Operation deklariert |
| AP-022 | CapabilityLaundering | ontology | mehrstufige Privilegienerhöhungskette (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | deklariertes Fundament widerspricht dem zitierten `@framework`-Korpus |
| AP-024 | TransitiveLifecycleRegression | ontology | mehrstufige transitive Zitation erreicht einen niedrigeren Lifecycle-Rang |
| AP-025 | DeclarationDrift | ontology | deklariertes `@arch_module`-Shape weicht vom inferierten Shape ab (oder fehlerhaft formatiertes `consumes`) |
| AP-026 | FoundationContentMismatch | ontology | Coderumpf verwendet Konstrukte aus einem fremden Fundament ohne Brücke |
| AP-027 | TemporalInconsistency | mtac | Fundament driftet über abgetastete Zeitpunkte hinweg |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` lässt `stability_invariants` aus |
| AP-029 | MissedAdjoint | mtac | Refactoring ohne sein inverses adjungiertes Gegenstück deklariert |
| AP-030 | UniversalPropertyViolation | mtac | Eindeutigkeitsbehauptung einer universellen Eigenschaft ohne `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | deklarierte `ArchEvolution` hat einen leeren oder auf `"never"` gesetzten Auslöser |
| AP-032 | YonedaInequivalentRefactor | mtac | Refactoring ändert die Projektion eines kanonischen Beobachters oder lässt kanonische Beobachter aus |
| AP-033 | RetractedCitationUse | cve-ah | aktives Cog zitiert ein `[✗]`-`Lifecycle.Retracted`-Artefakt |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `[H]`-`Lifecycle.Hypothesis`-Cog ohne `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]`-`Lifecycle.Interpretation` im Strict-Modus oder in einem reifen Korpus |
| AP-036 | ObserverImpersonation | cve-ah | Beobachterrolle passt in der Chronikprosa nicht zum Behauptungsregister |
| AP-037 | BoundlessAudit | cve-ah | Strict-Mode-Cog ohne deklariertes Terminierungskriterium `Purpose` |
| AP-038 | ImplicitSubstrate | cve-ah | striktes `[T]`-`Lifecycle.Theorem`-Cog ohne deklariertes `CognitiveSubstrate` |
| AP-039 | AnchoringOverextension | cve-ah | `[T]`-Cog unter einem Nicht-CHL-Fundament ohne deklariertes `FormalAnchoring` |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | selbstreferenzielles `Shape` ohne deklarierten `SelfReferenceWitness` |
| AP-041 | VacuousContract | proof-honesty | Vertrag, Theorem oder Axiom ist vakuös (`ensures true`), wiederholt die Annahme (`requires == ensures`) oder hat unerfüllbare Prämissen |
| AP-042 | SilentAdmitLeak | proof-honesty | Beweisziel über `admit` / `sorry` geschlossen, ohne Beweisunvollständigkeit zu verzeichnen |
| AP-043 | BareBoolWitnessField | proof-honesty | bloßes `Bool`-Zeugenfeld anstelle eines geprüften Kernel-Beweisterms verwendet |
| AP-044 | MissingNonVacuityWitness | proof-honesty | Spezifikation oder Verifikations-Gate fehlt ein Nicht-Vakuuitäts-Erfüllbarkeitszeuge |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | unzertifiziertes Builtin, Intrinsic oder Axiom als Beweisautorität ohne Kernel-Replay beansprucht |
| AP-046 | MissingNegativeControl | proof-honesty | Verifikationsbehauptung oder Testsuite fehlt eine semantische Negativkontrolle als Falsifizierbarkeitsnachweis |

## Band für Beweisehrlichkeit & Anti-Reward-Hacking (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

Die Muster `AP-041` .. `AP-046` erzwingen maschinelle Verifikationsehrlichkeit
über Spezifikationen, Beweisterme und Verifikations-Gates hinweg. Alle sechs
lösen während der `arch-check`-/`ats_v_phase`-Analyse mit Schweregrad `Error`
aus (siehe auch [Audit für Beweisehrlichkeit](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** proof-honesty

**Prädikat.** `DiagnosticContext.vacuous_contracts.is_empty()`. Markiert
Verträge, Theoreme oder Axiome, deren Nachbedingung trivialerweise wahr ist
(`ensures true`, `x == x`, `x - x == 0`), die eigene Vorbedingung wiederholt
(`requires == ensures`) oder eine unerfüllbare Vorbedingung annimmt
(`requires false`, `P && !P`).

**Behebung.** Ersetzen Sie vakuöse Klauseln durch eine gehaltvolle
Spezifikation, die Eingaben, Vorzustand und Ausgaben in Beziehung setzt, und
verifizieren Sie die Erfüllbarkeit der Vorbedingung.

### AP-042 — SilentAdmitLeak {#ap-042}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** proof-honesty

**Prädikat.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Markiert
Beweisverpflichtungen, die über `admit` oder `sorry` entlastet werden, ohne
Beweisunvollständigkeit im Verifikationsergebnis oder auf der Audit-Oberfläche
zu verzeichnen.

**Behebung.** Vervollständigen Sie den Beweisrumpf ohne `admit`/`sorry` oder
stellen Sie sicher, dass der Auswerter mit `allow_admits = false` läuft und
unvollständige Ziele explizit aufzeichnet.

### AP-043 — BareBoolWitnessField {#ap-043}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** proof-honesty

**Prädikat.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`. Markiert
Beweis- oder kategoriale Zeugen-Structs, die ungeprüfte `Bool`-Flags (wie
`has_universal_property: Bool`) anstelle kernel-verifizierter Beweisterme
tragen.

**Behebung.** Ersetzen Sie bloße boolesche Zeugenfelder durch einen typisierten,
vom Kernel prüfbaren Beweisterm oder klassifizieren Sie das Modul explizit als
`verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** proof-honesty

**Prädikat.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Markiert Spezifikationen, Vorbedingungen oder Verifikations-Gates ohne einen
Nicht-Vakuuitätszeugen, der belegt, dass ihre Prämissen gemeinsam erfüllbar
sind.

**Behebung.** Liefern Sie ein konkretes Modell oder einen Erfüllbarkeitszeugen,
der zeigt, dass die angegebenen Vorbedingungen mindestens einen gültigen
Einwohner zulassen.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** proof-honesty

**Prädikat.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
Markiert Builtins, Kernel-Intrinsics oder Framework-Axiome, die ohne
aussagegebundene Kernel-Verifikation oder Replay als Beweisautorität
beansprucht werden.

**Behebung.** Spielen Sie den Beweisterm durch `verum_kernel::verify_full`
erneut ab oder verzeichnen Sie die Abhängigkeit explizit als unverifizierte
unverifizierte Zitation statt als
`verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** proof-honesty

**Prädikat.** `DiagnosticContext.missing_negative_controls.is_empty()`. Markiert
Verifikationsbehauptungen, Anti-Pattern-Prüfer oder Testsuiten ohne eine
semantische Negativkontrolle, die belegt, dass ungültige oder vakuöse Eingaben
zurückgewiesen werden.

**Behebung.** Paaren Sie Positivkontrollen mit einem falsifizierenden
Gegenbeispieltest, der zusichert, dass der Prüfer eine ungültige oder vakuöse
Eingabe zurückweist.

## 3. Die Anatomie eines Anti-Patterns {#3-the-anatomy-of-an-anti-pattern}

Jeder Eintrag im Katalog ist identisch strukturiert. Jedes Muster ist ein
Prädikat auf Verfeinerungsebene, und jede Diagnose ist ein strukturiertes
Gegenbeispiel.

```text
┌─ AP-NNN — Name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-fixiert)                                   │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [kanonisches Behebungsrezept]                       │
│                                                                   │
│  Probe:       kleinstes synthetisches Shape + ctx-Gegenbeispiel   │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Drei Eigenschaften sind tragend:

1. **Der RFC-Code ist stabil.** `ATS-V-AP-001` identifiziert immer
   `CapabilityEscalation`. Werkzeuge, die Audit-Berichte verarbeiten, können
   sich auf den Code als dauerhaften Identifikator verlassen.
2. **Das Prädikat ist veröffentlicht.** Jede von `check_all_anti_patterns`
   aufgerufene Prüfung entspricht einem registrierten Eintrag in
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **Jedes Muster besitzt eine ausführbare Probe.** `verum_kernel::arch_probe`
   paart jeden Code sowohl mit einem verletzenden Gegenbeispiel
   (Positivkontrolle) als auch mit der sauberen Standard-Baseline
   (Negativkontrolle) und verhindert so stilles Entfernen von Prüfern oder
   wahlloses Auslösen.

## 4. Schweregrade {#4-severity-levels}

`Severity` definiert drei Diagnosestufen:

- **Error** — harte Verletzung, die als Compiler-/Audit-Fehler gemeldet wird.
- **Warning** — nicht-blockierende Diagnose, die vom Compiler und von
  `verum audit` ausgegeben wird. Verwendet für Soft-Mode-Eskalationen (`AP-001`,
  `AP-034`, `AP-039`, `AP-040` bei `strict: false`) sowie beratende Prüfungen
  (`AP-017`, `AP-021`, `AP-025`, `AP-028`, `AP-029`, `AP-031`).
- **Hint** — in `Severity` für niedrig priorisierte Hinweise definiert
  (`Error | Warning | Hint`).

Die Auswahl des Schweregrads ist pro `check_*`-Funktion in
`verum_kernel::arch_anti_pattern` kodiert. Vier Prüfungen (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) eskalieren von `Warning` zu `Error`, sobald
`@arch_module(strict: true)` gesetzt ist. `AP-010` (`CveIncomplete`) ist
zusätzlich über `verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()` als unerfüllte
Verpflichtung klassifiziert: Die reguläre Kompilierung gibt es als Warnung
unter demselben stabilen Code aus, sodass offene Beweisschulden nicht über
abhängige Module kaskadieren, während `verum arch check --strict` und
`verum audit` es als fehlschlagenden Fehler behandeln.

## 5. Phasen {#5-phases}

Muster lösen über drei architektonische Prüfphasen hinweg aus:

- **arch-check** — während `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, aufgerufen nach dem Parsen jedes
  Moduls über `on_module_parsed` und vor der Codegenerierung/Ausführung), Cog
  für Cog. Kernprüfungen für Capabilities/CVE, Ontologieprüfungen, lokale
  CVE-AH-Prüfungen und Prüfungen für Beweisehrlichkeit lösen hier aus.
- **post-arch** — beim Durchlaufen der cog-übergreifenden Peer-Registry und des
  transitiven Abhängigkeitsgraphen (`AP-003`, `AP-005`, `AP-009`, `AP-012`,
  `AP-018`, `AP-019`, `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — zur Audit-Zeit, wenn `verum audit --bundle` projektweite
  modal-temporale Eingaben auswertet (`AP-027` .. `AP-032` über die Felder
  `temporal_samples`, `counterfactual_pairs`, `refactorings_without_adjoint`,
  `claimed_universal_property`, `declared_evolutions` und
  `yoneda_observer_diff` von `verum_kernel::arch_anti_pattern::DiagnosticContext`).

## 6. Explizite Brücken und Zeugen (keine stillen Unterdrückungen) {#6-suppressions-and-exceptions}

ATS-V hat kein globales Unterdrückungs-Flag und keinen `@allow(...)`-Ausweg;
Architekturdefekte bleiben in der Compiler- und Audit-Ausgabe beobachtbar. Wo
eine Überschreitung oder ein strukturelles Muster beabsichtigt ist, deklariert
der Autor statt der Unterdrückung der Diagnose die entsprechende typisierte
Brücke oder den Zeugen:

- **Fundamentübergreifende Komposition** (`AP-005`, `AP-019`, `AP-023`,
  `AP-026`) — deklarieren Sie eine Brücke über `@framework(bridge_corpus, ...)`
  oder `@arch_corpus(foundation_bridges: [...])`.
- **Stufenübergreifende Aufrufe** (`AP-004`) — deklarieren Sie
  `@bridge_tier(from: Tier.X, to: Tier.Y)` oder listen Sie die zulässigen
  Stufen in `at_tier: Tier.MultiTier([...])` auf.
- **Beabsichtigte Selbstreferenz** (`AP-040`) — geben Sie einen
  `SelfReferenceWitness` innerhalb von
  `@arch_module(declarations: ShapeDeclarations { ... })` an.
- **Schrittweise Einführung** — lassen Sie `strict: true` weg, während Sie ein
  Cog zur Konformität führen, sodass strikt-eskalierte Prüfungen (`AP-001`,
  `AP-034`, `AP-039`, `AP-040`) Warnungen statt Fehler ausgeben.

## 7. Wachstum des Katalogs {#7-catalog-growth}

Der Katalog ist append-only:

- Neue Muster werden beim nächsten ungenutzten RFC-Code (`ATS-V-AP-NNN`)
  angefügt.
- Bestehende Codes werden niemals wiederverwendet; das Entfernen oder als
  veraltet Markieren eines Musters erfordert einen Deprecation-Zyklus von
  mindestens zwei Minor-Releases.
- Das Hinzufügen eines Codes erfordert im selben Change-Set die Aktualisierung
  von `verum_kernel::arch_anti_pattern::AntiPatternCode`, seiner
  `check_*`-Funktion, seiner Probe in `verum_kernel::arch_probe`, von
  `core/architecture/anti_patterns.vr` sowie des seitenübergreifenden
  Abgleichtests `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 8. Das Audit-Gate {#8-the-audit-gate}

`verum audit --arch-discharges` führt die ATS-V-Kernel-Entlastungs-Intrinsics
aus, zählt
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` auf und schreibt
`target/audit-reports/arch-discharges.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Übergeben Sie `--format json`, um den JSON-Bericht direkt auf stdout
auszugeben. Der Befehl beendet sich mit einem Exit-Code ungleich null, falls
eines der aufgeführten Kernel-Intrinsics nicht ausgeführt werden kann.

## 9. Standard-Schweregrade im Überblick {#9-default-severity-at-a-glance}

Im Modus `strict: true` gliedern sich die 46 `check_*`-Funktionen in
`crates/verum_kernel/src/arch_anti_pattern.rs` wie folgt:

| Schweregrad | Anzahl | Muster |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, außer fehlerhaft formatiertes AT-5-`consumes`, das `Error` ausgibt), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` ist im Enum definiert; keine der 46 Standardprüfungen gibt `Hint` aus |

Bei `strict: false` werden vier Strict-Mode-Fehler (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) zu `Warning` abgeschwächt, und `AP-010` (`CveIncomplete`)
löst nur aus, wenn `lifecycle` gleich `Lifecycle.Theorem(...)` ist (über die
AT-2-Abschlussprüfung).

## 10. Verum-seitige Oberfläche {#10-verum-side-surface}

Der 46-Muster-Katalog ist auf Verum-Seite als erstklassiger Summentyp in
`core.architecture.anti_patterns` verfügbar:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 43 weitere Varianten
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // alle 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // Pin: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Verum-Cogs können über `anti_pattern_full_roster()` iterieren, um
Laufzeitdurchläufe aufzubauen. Die Größe des Registers wird durch
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) sowie durch ausführbare Proben in
`verum_kernel::arch_probe` fixiert (`every_roster_code_has_a_probe` weist jeden
Registereintrag zurück, der nicht falsifiziert werden kann).

Begleittypen:

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` trägt die Nutzlast für beide Zielgruppen — sowohl
menschenlesbare Erklärung als auch maschinenlesbaren RFC-Code — und wird von
der ATS-V-Phase als strukturierte Compiler-Diagnose ausgegeben.

## 11. Implementierungsstatus {#11-implementation-status}

Jeder Code im kanonischen 46-Muster-Register besitzt eine zugehörige
`pub fn check_*`-Implementierung in
`crates/verum_kernel/src/arch_anti_pattern.rs`:

| AP-Code | Prüffunktion | Band |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Jede Prüfung liefert `Option<AntiPatternViolation>` — `None` bedeutet, dass das
Prädikat gilt (keine Verletzung), und `Some(v)` trägt die strukturierte
Diagnose. `check_all_anti_patterns` führt alle 46 Prüfer sowie die vier
Adversarial-Closure-Prüfungen aus und aggregiert Verletzungen. Der Abgleichtest
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
verifiziert, dass jede Variante in `AntiPatternCode` ihre zugehörige
`pub fn check_*`-Implementierung besitzt.

## 12. Wie ein Muster entlastet wird {#12-how-a-pattern-is-discharged}

Eine `@kernel_discharge("kernel_arch_…")`-Zitation ruft die Kernel-Probe für
dieses Muster in `verum_kernel::arch_probe` auf. Der Kernel führt das
kanonische Gegenbeispiel des Musters gegen den aktiven Treiber
`check_all_anti_patterns` mit beiden Kontrollen aus:

- Das verletzende Gegenbeispiel muss mit dem Code dieses Musters gemeldet
  werden, sodass eine gelöschte, nicht verdrahtete oder vakuöse Prüfung
  fehlschlägt (`CheckerSilent`);
- die saubere Baseline
  (`verum_kernel::arch::Shape::default_for_unannotated()` mit einem leeren
  `verum_kernel::arch_anti_pattern::DiagnosticContext`) muss stumm bleiben,
  so dass eine wahllos auslösende Prüfung fehlschlägt (`CheckerIndiscriminate`).

Alle 46 Muster sind somit getrennt falsifizierbare Diagnoseproben. Das Urteil
unterscheidet *berechnete* Diagnoseprüfungen von formalem Beweis-Replay — siehe
[Beweisehrlichkeit](/de/docs/verification/proof-honesty#evidence-not-just-a-count)
dazu, wie Evidenzarten aufgezeichnet und auditiert werden.

### Adversarial-Closure-Axiome {#adversarial-closure-axioms}

Über die 46 deklarativen Muster hinaus deklariert
`core.architecture.anti_patterns` Kernel-Entlastungsaxiome, die bekannte
Angriffsvektoren gegen die deklarative Oberfläche schließen:

- `kernel_arch_capability_ontology_check` (AT-1) — Registry-Validierung für
  `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)`
  erfordert vollständige CVE-Closure unabhängig von `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) —
  Yoneda-Äquivalenzurteile müssen alle fünf kanonischen Beobachter umfassen.
- `kernel_arch_consumes_format_check` (AT-5) — `consumes`-Einträge müssen dem
  Muster `<resource>/<positive_int> <unit>` entsprechen.

Das Band der CVE-Artikulationshygiene (`AP-033` .. `AP-040`) stellt einzelne
Entlastungsendpunkte bereit: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` und
`kernel_arch_self_reference_check`.

Siehe [Adversariale Bedrohungsmodellierung](../red-team.md) für die Analyse der
Angriffsvektoren.

## 13. Querverweise {#13-cross-references}

- [Capability- und Kompositionskern (AP-001 .. AP-010)](./classical.md)
- [Grenz-/Lifecycle-/Capability-Ontologie + CVE-Artikulationshygiene (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Modal-temporale Anti-Patterns (AP-027 .. AP-032)](./mtac.md)
- [Vollständiger Musterindex (AP-001 .. AP-046)](./coherence.md)
- [Audit für Beweisehrlichkeit](../../verification/proof-honesty.md) —
  syntaktisches Beweisrumpf-Audit und Evidenzklassifikation.
- [Audit-Protokoll](../audit-protocol.md) — Ausführung der Gates.
- [Adversariale Bedrohungsmodellierung](../red-team.md) — Angriffsvektoren und
  ihre Abschlussaxiome.
- [Operationalisierungsoberfläche](../operationalisation.md) — Katalog reiner
  Datenhilfsfunktionen einschließlich der aufzählbaren Anti-Pattern-Oberfläche.
- [Seitenübergreifende Pin-Tests](../cross-side-pin.md) —
  Kernel-↔-Verum-Abgleichsdisziplin, die das 46-Muster-Register fixiert.
- [Drei orthogonale Achsen](../orthogonality.md) — warum `AP-001` eine andere
  Defektklasse abfängt als das System der Berechnungseigenschaften.
