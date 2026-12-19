---
sidebar_position: 1
title: "Anti-Pattern-Katalog — Überblick"
description: "Vierzig kanonische Architekturdefekte, die ATS-V zur Kompilierzeit erkennt, gegliedert in vier Bänder entsprechend dem kanonischen Anti-Pattern-Katalog."
slug: "/de/docs/architecture-types/anti-patterns"
locale: "de"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "5c6143074519cdf3"
---

# Anti-Pattern-Katalog — Überblick {#anti-pattern-catalog-overview}

Das Architectural Type System für Verum (ATS-V) pflegt einen **kanonischen
Katalog architektonischer Defekte**, die jeweils als Prädikat auf
Verfeinerungsebene registriert sind und vom Compiler geprüft werden. Diese Seite
indiziert den Katalog und erläutert seine Struktur. Jedes Anti-Pattern besitzt
einen ausführlichen Eintrag in einer der vier bandspezifischen Seiten.

Der Katalog selbst — die geschlossene Aufzählung kanonischer Anti-Patterns — ist
die maßgebliche Quelle. Die Website spiegelt den Katalog exakt wider; das
Hinzufügen eines neuen Musters ist der einzige Weg, die Oberfläche zu erweitern,
und die Dokumentation folgt dem Katalog, niemals umgekehrt.

Der Katalog ist *aufzählbar* — `verum audit --arch-discharges` gibt jeden
Eintrag mit seinem aktuellen Urteil für das vorliegende Projekt aus. Der
Katalog ist außerdem *append-only*: Eine zukünftige Verum-Version kann Muster
hinzufügen; bestehende Muster werden niemals neu nummeriert oder entfernt.

## 1. Die vier Bänder {#1-the-four-bands}

Die vierzig Muster teilen sich in vier Bänder nach der *Art des
architektonischen Belangs*, den sie adressieren. Die Bänder sind
dokumentarische Kategorien — sie teilen sich alle dieselbe Diagnose-Infrastruktur,
dasselbe RFC-Codeformat (`ATS-V-AP-NNN`) und dieselbe Audit-Pipeline.

| Band | Bereich | Belang | Seite |
|------|-------|---------|------|
| **Fähigkeits- / Kompositionskern** | AP-001 .. AP-010 | Fähigkeitsdisziplin, Kompositionsalgebra, Lifecycle-Reihenfolge, Foundation-Drift, Register-Vermischung, Transaktions- / Ressourcen-Überschreitung, CVE-Abschluss-Vollständigkeit | [classical](./classical.md) |
| **Grenz- / Lifecycle- / Fähigkeits-Ontologie** | AP-011 .. AP-026 | Stratum-Zulässigkeit, Grenzinvarianten, Wire-Kodierung, Authentifizierung, deterministische Testdisziplin, lineare / affine / relevante Fähigkeitsarten, Persistenz- und Zeitgrenzverträge, transitiver Lifecycle, Deklarations- vs. Rumpf-Drift, Foundation-Inhalts-Abgleich | [ontology](./articulation.md) |
| **Modal-temporaler Architekturkalkül** | AP-027 .. AP-032 | Temporale Stabilität, kontrafaktische Fragilität, Refaktorisierungs-Adjunktionen, Eindeutigkeit universeller Eigenschaften, Erfüllbarkeit von Evolutionstriggern, Yoneda-Beobachter-Funktor-Invarianz | [mtac](./mtac.md) |
| **CVE-Artikulationshygiene** | AP-033 .. AP-040 | Operationalisiert Primitive der [CVE-Architektur](../cve/overview.md): Verwendung zurückgezogener Zitationen, Hypothese ohne Reifungsplan, Interpretation in reifem Korpus, Beobachter-Identitätsanmaßung, grenzenloses Audit, implizites Substrat, Verankerungs-Überdehnung, Selbstreferenz ohne Operator+Fixpunkt | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |

Die Bänder `classical` und `ontology` decken zusammen ab, was die
ATS-V-Spezifikation als *statische Architekturdefekte* bezeichnet —
Verletzungen, die der Compiler entscheiden kann, ohne Zeit oder Kontrafakte zu
simulieren. Das MTAC-Band behandelt die modal-temporale Oberfläche (gemäß
Spezifikation §20–§23): Zeit als nicht-linearen Verband (Lattice), Kontrafakte
als gepaarte Entscheidungstausche, Refaktorisierungen als Adjunktionen,
Beobachter als Yoneda-Funktoren. Das CVE-AH-Band operationalisiert die
tragenden Konzepte der CVE-Architektur-Spezifikation, die in der kanonischen
32-Muster-Veröffentlichung ausgelassen wurden: die drei Bedeutungen von E
(§2.3.0), der deklarierte Zweck (Purpose) für die Audit-Terminierung (§14.6),
die Offenlegung des kognitiven Substrats (§1.5), die formale Verankerungsgrenze
(§4.5) und die CVE-Verletzer-Disziplin von `[I]` / `[H]` / `[✗]` (§3.5).

## 2. Der Katalog im Überblick {#2-the-catalog-at-a-glance}

| Code | Name | Band | Ausgelöst durch |
|------|------|------|--------------|
| AP-001 | CapabilityEscalation | core | Rumpf nutzt eine Fähigkeit, die nicht in `requires` deklariert ist |
| AP-002 | CapabilityLeak | core | lineare / affine Fähigkeit wird über ihren deklarierten Gültigkeitsbereich hinaus weitergegeben |
| AP-003 | DependencyCycle | core | `composes_with`-Graph enthält einen Zyklus |
| AP-004 | TierMixing | core | Cog der Stufe N ruft ohne Brücke in Stufe M auf |
| AP-005 | FoundationDrift | core | Komposition von Cogs mit inkompatiblen Foundations ohne Brücke |
| AP-006 | RegisterMixing | core | Beweis / Entlastung mischt inkompatible MSFS-Register |
| AP-007 | TxStraddling | core | Transaktion überlebt eine `await`-Grenze ohne Gültigkeitsbereich (Scope) |
| AP-008 | ResourceStraddling | core | lineare Ressource (Dateihandle, DB-Verbindung) überlebt ihren Scope |
| AP-009 | LifecycleRegression | core | Zitationskette fällt auf einen strikt niedrigeren Lifecycle-Rang zurück |
| AP-010 | CveIncomplete | core | Strict-Mode-Cog mit mindestens einer fehlenden CVE-Abschlussachse |
| AP-011 | AbsoluteBoundaryAttempt | ontology | Cog deklariert `MsfsStratum::LAbs` (AFN-T-α-Verletzung) |
| AP-012 | InvariantViolation | ontology | deklarierte `BoundaryInvariant` wird vom Verkehr über die Grenze nicht erhalten |
| AP-013 | DanglingMessageType | ontology | Nachrichtentyp ohne Wire-Kodierung deklariert |
| AP-014 | UnauthenticatedCrossing | ontology | `Network`-Grenze ohne `BoundaryInvariant::AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | DST-/Replay-Test hängt von nicht-deterministischen Primitiven ab |
| AP-016 | CapabilityDuplication | ontology | `Linear`-Fähigkeit zweimal verwendet (Multiplizitätsverletzung) |
| AP-017 | OrphanCapability | ontology | `Relevant`-Fähigkeit deklariert, aber niemals ausgeübt |
| AP-018 | MissingHandoff | ontology | Kompositionsfähigkeit nicht in `composes_with` aufgeführt |
| AP-019 | FoundationDowngrade | ontology | starke Foundation wird ohne Brücke durch eine schwächere geleitet |
| AP-020 | TimeBoundLeakage | ontology | `TimeBound`-Fähigkeit überlebt ihre deklarierte TTL |
| AP-021 | PersistenceMismatch | ontology | `Persist`-Fähigkeit für eine Operation, die tatsächlich nicht dauerhaft ist |
| AP-022 | CapabilityLaundering | ontology | mehrstufige Privilegienerweiterung durch eine unmarkierte Grenze |
| AP-023 | FoundationForgery | ontology | deklarierte Foundation widerspricht dem zitierten Axiomenkorpus |
| AP-024 | TransitiveLifecycleRegression | ontology | transitive `[T] → … → [H]`-Zitationskette |
| AP-025 | DeclarationDrift | ontology | deklarierte `@arch_module(...)`-Shape weicht von der inferierten Shape ab |
| AP-026 | FoundationContentMismatch | ontology | Coderumpf verwendet Konstrukte aus einer fremden Foundation |
| AP-027 | TemporalInconsistency | mtac | Invariante gilt nicht über zwei abgetastete Zeitpunkte hinweg |
| AP-028 | CounterfactualBrittleness | mtac | Urteil ist unter kontrafaktischem Entscheidungstausch fragil |
| AP-029 | MissedAdjoint | mtac | Refaktorisierung beansprucht ohne ihr inverses adjungiertes Paar |
| AP-030 | UniversalPropertyViolation | mtac | Eindeutigkeitsbehauptung einer universellen Eigenschaft ohne Zeugen |
| AP-031 | PhantomEvolution | mtac | deklarierter Evolutionspfad durchläuft einen unerfüllbaren Trigger |
| AP-032 | YonedaInequivalentRefactor | mtac | Refaktorisierung verändert den Beobachter-Funktor (Yoneda-inäquivalent) |
| AP-033 | RetractedCitationUse | cve-ah | Zitierung eines `[✗]` Retracted-Artefakts (cve-architecture Spec §3.5) |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `[H]` Hypothesis ohne `@plan(...)` (cve-architecture Spec §3.5) |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` Interpretation im Strict-Mode / reifen Korpus (cve-architecture Spec §3.4) |
| AP-036 | ObserverImpersonation | cve-ah | Beobachterrolle passt nicht zum Assertionsregister (cve-architecture Spec §6.7 L6) |
| AP-037 | BoundlessAudit | cve-ah | Strict-Mode-Audit gegen eine Shape ohne deklarierten `Purpose` (cve-architecture Spec §14.6) |
| AP-038 | ImplicitSubstrate | cve-ah | striktes `[T]`-Cog ohne deklariertes `CognitiveSubstrate` (cve-architecture Spec §1.5) |
| AP-039 | AnchoringOverextension | cve-ah | `[T]`-Cog unter Nicht-CHL-Foundation ohne deklariertes `FormalAnchoring` (cve-architecture Spec §4.5) |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | selbstreferenzielles `Shape`-Muster (self ∈ composes_with / Fähigkeitsziel) ohne deklarierten `SelfReferenceWitness` (cve-architecture Spec §16; schließt Architektur-Revisionsinvariante R4) |

## 3. Die Anatomie eines Anti-Patterns {#3-the-anatomy-of-an-anti-pattern}

Jeder Eintrag im Katalog ist identisch strukturiert. Der Katalog *ist* eine
Spezifikation auf Ebene der Verfeinerungstypen — jedes Muster ist ein Prädikat,
jede Diagnose ist ein Gegenbeispiel.

```text
┌─ AP-NNN — Name ──────────────────────────────────────────────┐
│                                                               │
│  Severity:    error / warning / hint                          │
│  Band:        core | ontology | mtac                          │
│  Phase:       arch-check | post-arch | bundle                 │
│  Stable:      yes (RFC-fixiert)                               │
│                                                               │
│  Predicate:   forall Shape s, DiagnosticContext ctx.          │
│               P(s, ctx) → defect                              │
│                                                               │
│  Diagnostic:  [Fehlervorlage mit Span-Zeigern]                │
│                                                               │
│  Remediation: [kanonisches Behebungsrezept]                   │
│                                                               │
│  Pin test:    kleinstes synthetisches Shape zur Reproduktion  │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

Drei Eigenschaften sind tragend:

1. **Der RFC-Code ist stabil.** `AP-001` bedeutet immer `CapabilityEscalation`,
   selbst wenn die Prosa-Erklärung umgeschrieben wird. Werkzeuge, die
   Audit-Berichte verarbeiten, können sich auf den Code als dauerhaften
   Identifikator verlassen.
2. **Das Prädikat ist veröffentlicht.** Das Prädikat jedes Anti-Patterns ist Teil
   der extern beobachtbaren Oberfläche des Katalogs. Es gibt keine versteckten
   Muster, die ohne einen Eintrag in dieser Tabelle auslösen. Das Prädikat des
   Katalogs ist die kanonische Referenz; die Dokumentation paraphrasiert es.
3. **Der Pin-Test existiert.** Jeder Katalogeintrag besitzt ein synthetisches
   Beispiel als Regressions-Pin. Das Audit-Gate würde ein *Falsch-Negativ*
   melden, wenn das Muster auf seinem Pin nicht mehr auslösen würde — der Pin
   schützt den Katalog vor stiller Degeneration.

## 4. Schweregrade {#4-severity-levels}

Muster lösen auf einem von drei Schweregraden aus:

- **Error** — der Build schlägt fehl. Die meisten Core- und Ontology-Muster sind
  Fehler, wenn sich das Cog im `strict`-Modus befindet. Der Compiler verweigert
  die Code-Ausgabe.
- **Warning** — der Build läuft weiter, aber `verum audit` meldet das Muster.
  Verwendet für Muster, die im Soft-Modus legitime Workarounds haben können
  (z. B. ist `AP-001 CapabilityEscalation` eine Warnung bei `strict = false`,
  ein Fehler im Strict-Modus).
- **Hint** — nur informativ; das Muster ist ein *Kandidat*, vorbehaltlich einer
  Bestätigung durch zusätzlichen Kontext. Verwendet für Inferenz-Hinweise
  (z. B. „erwägen Sie, diese Fähigkeit explizit zu deklarieren“).

Der Schweregrad gilt pro Muster × pro Cog: Viele Muster eskalieren bei
`strict: true` zu Fehlern und bleiben im Soft-Modus Warnungen. Die Eskalation
ist in der `Severity`-Auswahl jeder `check_*`-Funktion kodiert. `verum.toml`
erlaubt projektbezogene Überschreibungen über `[ats_v.severity]`:

```toml
[ats_v.severity]
ap_005_foundation_drift = "warning"   # ← von error herabstufen
ap_019_foundation_downgrade = "error" # ← immer error
```

Einige Muster *können nicht* unter „warning“ herabgestuft werden — jene, die
bei Unterdrückung die Korrektheit gefährden würden (die meisten Ontology-Muster,
die die vertrauenswürdige Basis berühren, sowie alle MTAC-Muster).

## 5. Phasen {#5-phases}

Muster lösen in drei Phasen des Builds aus:

- **arch-check** — während der architektonischen Typprüfungsphase, Cog für Cog.
  Die meisten Core-Muster lösen hier aus.
- **post-arch** — nachdem jedes Cog arch-geprüft wurde, beim Ablaufen des
  cog-übergreifenden Graphen. Transitive Muster
  (`AP-024 TransitiveLifecycleRegression`, `AP-022 CapabilityLaundering`) und
  Invarianten auf Korpusebene lösen hier aus.
- **bundle** — zur Audit-Zeit, wenn `verum audit --bundle` das gesamte Projekt
  abläuft. MTAC-Muster lösen hier aus, weil sie den vollständigen Projektgraphen
  plus die temporalen / kontrafaktischen / Beobachter-Stichproben als Eingabe
  benötigen (siehe `DiagnosticContext::temporal_samples` /
  `counterfactual_pairs` / `yoneda_observer_diff`).

Die Phase eines Musters ist festgelegt; die Audit-Pipeline führt die Phasen
der Reihe nach aus und aggregiert die Urteile.

## 6. Unterdrückungen und Ausnahmen {#6-suppressions-and-exceptions}

ATS-V bietet einen einzigen, im Audit sichtbaren Unterdrückungsmechanismus:

```verum
@arch_module(
    requires: [...],
    @suppress(AP_005_foundation_drift, "explicitly bridged via core.proof.bridges")
)
module my_app.cross_foundation_proof;
```

Das `@suppress`-Attribut:

- Nennt den spezifischen RFC-Code (keine Wildcards).
- Trägt eine *obligatorische Begründungszeichenkette*. Die Begründung bleibt in
  der Audit-Chronik erhalten.
- Verbirgt das Muster *nicht* vor `verum audit`; der Audit-Bericht zeigt
  unterdrückte Muster gesondert mit ihrer Begründung an.

Es gibt kein globales Unterdrückungs-Flag. Es gibt kein `#[allow(...)]`.
Architekturdefekte sind immer beobachtbar.

## 7. Wachstum des Katalogs {#7-catalog-growth}

Der Katalog ist append-only:

- Neue Muster können in jeder Veröffentlichung hinzugefügt werden. Sie erhalten
  den nächsten ungenutzten RFC-Code.
- Bei bestehenden Mustern darf die *Prosa* umgeschrieben oder die Diagnose
  verbessert werden.
- Bestehende Muster können in zwei präzisere Muster *aufgeteilt* werden (der
  ursprüngliche Code bleibt als *veralteter Alias* erhalten).
- Bestehende Muster können im Schweregrad *herabgestuft*, aber niemals entfernt
  werden.
- Bestehende Muster können nur in Major-Releases und nur mit einem
  Deprecation-Zyklus von Warning zu Error *hochgestuft* werden.

Diese Disziplin gibt nachgelagerten Codebasen ein stabiles Ziel. Ein Build, der
heute `verum audit --arch-discharges` besteht, wird dies auch unter zukünftigen
Versionen tun, abgesehen von strikten Opt-in-Mustern.

## 8. Das Audit-Gate {#8-the-audit-gate}

`verum audit --arch-discharges` führt den Katalog aus und gibt einen
strukturierten JSON-Bericht aus:

```json
{
  "schema_version": 2,
  "verum_version": "0.x.y",
  "patterns": [
    {
      "code": "ATS-V-AP-001",
      "name": "CapabilityEscalation",
      "severity": "error",
      "verdict": "ok",
      "occurrences": []
    },
    {
      "code": "ATS-V-AP-009",
      "name": "LifecycleRegression",
      "severity": "error",
      "verdict": "violations",
      "occurrences": [
        {
          "citing": "my_app.checkout",
          "cited":  "my_app.experimental.zk_proof",
          "citing_lifecycle": "Theorem(\"v1.0\")",
          "cited_lifecycle":  "Hypothesis(Medium)",
          "rank_diff": 4
        }
      ]
    }
  ],
  "summary": {
    "total_patterns": 32,
    "ok": 31,
    "violations": 1,
    "suppressed": 0
  }
}
```

Der Bericht eignet sich zur Archivierung in Audit-Chroniken. Schema-Version 2
ist das aktuelle Schema; ältere Schemaversionen bleiben als Adapter erhalten.

## 9. Standard-Schweregrade im Überblick {#9-default-severity-at-a-glance}

Eine häufige Frage: *„Wie viele der vierzig sind standardmäßig Fehler?“* Der
Standardwert ist in jeder `check_*`-Funktion kodiert; viele Muster eskalieren,
wenn `Shape.strict == true`. Die folgende Übersicht zeigt das Bild im
*Strict-Mode*:

| Schweregrad | Anzahl | Muster |
|----------|-------|----------|
| Error | 24 | AP-001..AP-009 (Core), AP-011, AP-012, AP-014, AP-015, AP-016, AP-018, AP-019, AP-022, AP-023, AP-024, AP-025, AP-027, AP-028, AP-029, AP-031 |
| Warning | 6 | AP-010 (CveIncomplete im Soft-Modus), AP-013, AP-017, AP-020, AP-021, AP-026 |
| Hint | 2 | AP-030 (UniversalPropertyViolation-Kandidat), AP-032 (YonedaInequivalentRefactor-Kandidat) |

Ein sauberer Build im Standardmodus gibt null Warnungen aus; ein sauberer Build
im Strict-Modus hat zudem null Hinweise. Viele Codebasen führen den Strict-Modus
inkrementell je Cog ein (über `@arch_module(strict: true)`).

## 10. Verum-seitige Oberfläche {#10-verum-side-surface}

Der 40-Muster-Katalog ist auf Verum-Seite als erstklassiger Aufzählungstyp in
`core.architecture.anti_patterns` verfügbar:

```verum
public type AntiPatternCode is
    | CapabilityEscalation        // AP-001
    | CapabilityLeak              // AP-002
    // ... 30 weitere Varianten
    | YonedaInequivalentRefactor; // AP-032

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text       // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text           // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>     // alle 32
public fn anti_pattern_roster_size_invariant() -> Bool            // Pin: == 32
```

Verum-Cogs können über `anti_pattern_full_roster()` iterieren, um
Laufzeitdurchläufe aufzubauen (z. B. ein In-Process-Audit-Cog, das aufzeichnet,
welche Muster seine Codebasis bestanden hat). Die Größe des Registers wird durch
den seitenübergreifenden Pin-Test in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) fixiert — das Hinzufügen eines Codes
erfordert die Aktualisierung sowohl von `AntiPatternCode::full_list()` auf der
Kernel-Seite als auch des Verum-seitigen Registers im selben Change-Set sowie
die Bereitstellung eines ausführbaren Gegenbeispiels in
`verum_kernel::arch_probe` (`every_roster_code_has_a_probe` weist einen
Registereintrag zurück, den kein Lauf falsifizieren kann).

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
```

`AntiPatternViolation` trägt die Nutzlast für beide Zielgruppen — sowohl
menschenlesbaren Text als auch den maschinenlesbaren RFC-Code — und wird von
der ATS-V-Phase als strukturierte Compiler-Diagnose ausgegeben.

## 11. Implementierungsstatus {#11-implementation-status}

Jeder Code im kanonischen 40-Muster-Register besitzt eine zugehörige
`check_*`-Funktion auf Kernel-Seite. Die Zuordnung lautet:

| AP-Code | Prüffunktion | Liegt in |
|---|---|---|
| AP-001 | `check_capability_escalation` | `arch_anti_pattern.rs` |
| AP-002 | `check_capability_leak` | `arch_anti_pattern.rs` |
| AP-003 | `check_dependency_cycle` | `arch_anti_pattern.rs` |
| AP-004 | `check_tier_mixing` | `arch_anti_pattern.rs` |
| AP-005 | `check_foundation_drift` | `arch_anti_pattern.rs` |
| AP-006 | `check_register_mixing` | `arch_anti_pattern.rs` |
| AP-007 | `check_tx_straddling` | `arch_anti_pattern.rs` |
| AP-008 | `check_resource_straddling` | `arch_anti_pattern.rs` |
| AP-009 | `check_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-010 | `check_cve_incomplete` | `arch_anti_pattern.rs` |
| AP-011 | `check_stratum_admissible` | `arch_anti_pattern.rs` |
| AP-012 | `check_invariant_violation` | `arch_anti_pattern.rs` |
| AP-013 | `check_dangling_message_type` | `arch_anti_pattern.rs` |
| AP-014 | `check_unauthenticated_crossing` | `arch_anti_pattern.rs` |
| AP-015 | `check_deterministic_violation` | `arch_anti_pattern.rs` |
| AP-016 | `check_capability_duplication` | `arch_anti_pattern.rs` |
| AP-017 | `check_orphan_capability` | `arch_anti_pattern.rs` |
| AP-018 | `check_missing_handoff` | `arch_anti_pattern.rs` |
| AP-019 | `check_foundation_downgrade` | `arch_anti_pattern.rs` |
| AP-020 | `check_time_bound_leakage` | `arch_anti_pattern.rs` |
| AP-021 | `check_persistence_mismatch` | `arch_anti_pattern.rs` |
| AP-022 | `check_capability_laundering` | `arch_anti_pattern.rs` |
| AP-023 | `check_foundation_forgery` | `arch_anti_pattern.rs` |
| AP-024 | `check_transitive_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-025 | `check_declaration_drift` | `arch_anti_pattern.rs` |
| AP-026 | `check_foundation_content_mismatch` | `arch_anti_pattern.rs` |
| AP-027 | `check_temporal_inconsistency` | `arch_anti_pattern.rs` |
| AP-028 | `check_counterfactual_brittleness` | `arch_anti_pattern.rs` |
| AP-029 | `check_missed_adjoint` | `arch_anti_pattern.rs` |
| AP-030 | `check_universal_property_violation` | `arch_anti_pattern.rs` |
| AP-031 | `check_phantom_evolution` | `arch_anti_pattern.rs` |
| AP-032 | `check_yoneda_inequivalent_refactor` | `arch_anti_pattern.rs` |

Jede Prüfung liefert `Option<AntiPatternViolation>` — `None` bedeutet, dass das
Prädikat gilt (keine Verletzung), `Some(v)` trägt die strukturierte Diagnose.
`check_all_anti_patterns` durchläuft jede Funktion und aggregiert die
Verletzungen. Der seitenübergreifende Pin-Test in
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
stellt sicher, dass jeder Eintrag in dieser Tabelle eine passende
`pub fn check_*` im Quellcode hat, sodass Aufzählungstyp und Tabelle im
Gleichschritt bleiben.

## 12. Wie ein Muster entlastet wird {#12-how-a-pattern-is-discharged}

Eine `@kernel_discharge("kernel_arch_…")`-Zitation fordert den Kernel auf zu
bestätigen, dass ein Muster durchgesetzt wird. Der Kernel antwortet, indem er
das kanonische Gegenbeispiel dieses Musters gegen die aktiven Prüfer **ausführt**
— denselben `check_all_anti_patterns`-Einstiegspunkt, den die
Architekturphase aufruft — und das Urteil trägt beide Kontrollen:

* Das Gegenbeispiel muss mit dem Code dieses Musters gemeldet werden, sodass eine
  gelöschte, nicht verdrahtete oder nichtssagende Prüfung die Entlastung rot
  werden lässt;
* die saubere Baseline muss stumm bleiben, sodass eine wahllos auslösende
  Prüfung ebenfalls nicht bestehen kann.

Vierzig Behauptungen, die sich einst einen einzigen nicht falsifizierbaren
Stempel teilten, sind daher vierzig getrennt falsifizierbare Fakten. Das Urteil
gibt außerdem an, dass es *berechnet* und nicht auf Zitation akzeptiert wurde
— siehe [Beweisehrlichkeit](/de/docs/verification/proof-honesty#evidence-not-just-a-count)
für die Bedeutung der beiden Evidenzarten und wie das Audit sie zählt.

### Adversarial-Closure-Axiome {#adversarial-closure-axioms}

Über die deklarativen Muster hinaus deklariert das Verum-seitige Cog
`core.architecture.anti_patterns` Kernel-Entlastungsaxiome, die bekannte
Angriffsvektoren gegen die deklarative Oberfläche schließen:

- `kernel_arch_capability_ontology_check` (schließt AT-1) —
  Registry-Validierung für `Capability.CustomCapability(Text)` — die Variante
  trägt ein einzelnes `Text`-Tag, keinen `{ tag, schema }`-Record
  (`core/architecture/types.vr:241`).
- `kernel_arch_theorem_cve_required` (schließt AT-2) —
  `Lifecycle.Theorem(...)` erfordert CVE-Abschluss unabhängig von `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (schließt AT-3) —
  Yoneda-Urteile verlangen das vollständige kanonische 5er-Register.
- `kernel_arch_consumes_format_check` (schließt AT-5) — Durchsetzung des
  Formats des `consumes`-Feldes.

Das Band der CVE-Artikulationshygiene (AP-033 .. AP-040) trägt seine eigenen
Endpunkte — `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` und
`kernel_arch_self_reference_check`.

Siehe [Adversariale Bedrohungsmodellierung](../red-team.md) für die vollständige
Analyse der Angriffsvektoren.

## 13. Querverweise {#13-cross-references}

- [Fähigkeits- / Kompositionskern (AP-001 .. AP-010)](./classical.md)
- [Grenz- / Lifecycle- / Fähigkeits-Ontologie (AP-011 .. AP-026)](./articulation.md)
- [Modal-temporale Anti-Patterns (AP-027 .. AP-032)](./mtac.md)
- [Audit-Protokoll](../audit-protocol.md) — Ausführung der Gates.
- [Adversariale Bedrohungsmodellierung](../red-team.md) — zehn Angriffsvektoren
  und ihre Abschlussaxiome.
- [Operationalisierungsoberfläche](../operationalisation.md) — vollständiger
  Katalog reiner Datenhilfsfunktionen einschließlich der aufzählbaren
  Anti-Pattern-Oberfläche.
- [Seitenübergreifende Pin-Tests](../cross-side-pin.md) — Kernel-↔-Verum-Abgleichsdisziplin,
  die die Registergröße auf 32 fixiert.
- [Drei orthogonale Achsen](../orthogonality.md) — warum `AP-001` eine andere
  Defektklasse abfängt als das Eigenschaftssystem.
