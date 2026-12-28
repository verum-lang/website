---
sidebar_position: 13
title: "Audit-Protokoll — Ausführung der Gates"
description: "Wie die Architektur-Audit-Gates ausgeführt, interpretiert und archiviert werden. Der Bundle-Aggregator, die Semantik pro Gate und die duale Urteilsoberfläche."
slug: "/de/docs/architecture-types/audit-protocol"
locale: "de"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# Audit-Protokoll — Ausführung der Gates {#audit-protocol-running-the-gates}

Die Kompilierzeit-Maschinerie von ATS-V gibt Diagnosen aus; das
**Audit-Protokoll** ist der Laufzeit-Workflow, der diese Diagnosen in
archivierbare Berichte umwandelt, die zur Freigabe geeignet sind. Das Protokoll
dreht sich um eine einzige CLI-Oberfläche (`verum audit ...`) mit einer kleinen
Reihe von Gates, die sich zu einem übergeordneten **Bundle-Aggregator**
zusammensetzen.

Diese Seite dokumentiert:

1. Den Katalog der Audit-Gates und was jedes einzelne verifiziert.
2. Den Bundle-Aggregator und die Reichweite seiner Evidenz.
3. Wie die JSON-Ausgaben zu lesen, zu archivieren und in CI zu integrieren sind.
4. Die duale Urteilsoberfläche (entwicklerorientierte Zusammenfassung +
   prüferorientiertes Detail).

## 0. Terminierung durch deklarierten Purpose {#purpose-termination}

Ein naives Audit hat kein eingebautes Terminierungskriterium: Jede Prüfung
könnte eine weitere Verfeinerung aufdecken, und das Protokoll driftet in
endloses Nachpolieren ab. Gemäß
[CVE — Audit-Terminierung über deklarierten Purpose](./cve/overview.md#purpose-disclosure)
schließt das Audit relativ zum **deklarierten Purpose** jedes Artefakts ab:
der Rolle, für die es gebaut ist, mit expliziten Schwellenwerten auf den
K/V/E-Achsen.

Das Verum-seitige Feld `Shape.declarations.purpose: Maybe<Purpose>` trägt
diese Deklaration:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

Das Audit ist **abgeschlossen**, wenn die Konfiguration jedes Artefakts seine
deklarierten Schwellenwerte erfüllt. Ein Strict-Mode-Aufruf gegen eine Shape
ohne deklarierten `Purpose` ist die kanonische Registerkollision
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037): Das Audit hat
kein Terminierungskriterium und degeneriert zu fortwährender Kritik.

**Vier Funktionen jeder Audit-Runde** (gemäß
[CVE — Audit-Terminierung über deklarierten Purpose](./cve/overview.md#purpose-disclosure)):

1. **Differenzierend** — bestimmt, auf welcher Achse das Artefakt abgeschlossen
   ist und auf welcher nicht.
2. **Zielgerichtet** — vergleicht die beobachtete Konfiguration mit den
   deklarierten Schwellenwerten.
3. **Übersetzend** — überführt beobachtete Defekte in eine der drei Aktionen:
   ergänzen (Aktion A), herabstufen (Aktion B), löschen (Aktion C).
4. **Terminierend** — gibt das Urteil „Audit abgeschlossen“ oder „weitere Runde
   erforderlich“ aus.

Die vierte Funktion ist es, die ein Audit von fortwährender Kritik unterscheidet.
Ohne eine explizite terminierende Funktion laufen die ersten drei leer.

## 1. Der Katalog der Audit-Gates — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` stellt jedes Gate als Flag bereit. Gate-Flags dispatchen
über eine wechselseitig ausschließende `if / else if`-Kette (ein Gate pro
Aufruf; nur Modifikator-Flags wie `--format`, `--backend`, `--strict`,
`--docker`, `--no-coord`, `--details` und `--direct-only` lassen sich mit
einem Gate kombinieren). Der Katalog gliedert seine Gates in acht Bänder:

### 1.1 Band: Kernel-Korrektheit {#1-1-kernel-soundness-band}

| Flag | Verifiziert | Ausgabe |
|------|----------|--------|
| `--kernel-rules` | Die Liste der Inferenzregeln der vertrauenswürdigen Basis (eine Zeile pro Regel mit Zitation) | stdout (`--format plain\|json`) |
| `--kernel-recheck` | Prüft jedes Theorem im Projekt erneut gegen die vertrauenswürdige Basis | stdout (`--format plain\|json`) |
| `--kernel-soundness` | Abstraktes Regel-Inventar, Abdeckung je Backend und Lean-/Coq-Schemadateien | `kernel-soundness/` (mehrere Dateien) |
| `--trust-extension-report` | Schnappschuss pro Regel, der jede Kernel-Regel nach Entlastungs- / Zitationsstatus klassifiziert | `trust-extension/report.json` |
| `--external-prover-replay` | Treibt den Kernel-Korrektheits-Schemakatalog durch Lake (Lean 4), `coqc` (Coq/Rocq) und Isabelle; unterstützt `--backend` und `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | Zertifikat-für-Zertifikat-Übereinstimmung zwischen Rust und Leans `ReferenceChecker` über die kanonische Batterie | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | Das selbst-gehostete Verum-Manifest `kernel_v0` gegenüber dem Dateisystem | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | Kernel-Intrinsic-Registry — jeder `kernel_*`-Dispatch-Eintrag | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | Inventar intrinsischer Evidenz; struktureller Status und null Beweisentlastungen | `kernel-discharged-axioms.json` |
| `--differential-kernel` | Übereinstimmung der drei Kernel-Slots (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | Mutationsbasierter Property-Fuzzer über die Kernel-Registry | `differential-kernel-fuzz.json` |
| `--reflection-tower` | Deklarierte Footprints und endliche Reflexionsdiagnosen, ohne Theorem-Replay | `reflection-tower.json` |
| `--codegen-attestation` | Kernel-Entlastungsstatus je Codegen-Pass (6 Codegen-Passes) | `codegen-attestation.json` |

### 1.2 Band: ATS-V (Architekturtypen) {#1-2-ats-v-architectural-types-band}

| Flag | Verifiziert | Ausgabe |
|------|----------|--------|
| `--arch-discharges` | Den 46-Muster-Anti-Pattern-Katalog und 20 ATS-V-Kernel-Intrinsics | `arch-discharges.json` |
| `--arch-coverage` | Annotationsdichte + Bericht über fehlende Shapes | `arch-coverage.json` |
| `--arch-corpus` | Inventar annotierter Cogs je Lifecycle | `arch-corpus.json` |
| `--counterfactual` | Zerstörungsfreie Szenariobatterie über Shapes | `counterfactual.json` |
| `--adjunctions` | Erkennung architektonischer Adjunktionen (4 kanonische Paare) | `adjunctions.json` |
| `--yoneda` | Yoneda-Äquivalenzprüfer gemäß Spec §20.7 | `yoneda.json` |

### 1.3 Band: Framework-Axiome und Zitationen {#1-3-framework-axiom-citation-band}

| Flag | Verifiziert | Ausgabe |
|------|----------|--------|
| `--framework-axioms` | Zitationsregister — jeder `@framework(name, "...")`-Marker | stdout (`--format plain\|json`) |
| `--framework-conflicts` | Erkennt Zitationspaare, deren Beweise wechselseitig inkonsistent sind | stdout (`--format plain\|json`) |
| `--framework-soundness` | Korpusseitiger Klassifikator für Zitationsmetadaten; Verweise zertifizieren keine Beweise | stdout (`--format plain\|json`) |
| `--foundation-profiles` | Foundation-Inventar je Cog (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | Aufzählung der `@accessibility(λ)`-Diakrisis-Axi-4-Marker | stdout (`--format plain\|json`) |
| `--soundness-iou` | Ungelöste Regeln nach Kategorie, mit getrennten Zählungen für Zulassungen (Admissions), unverifizierte Referenzen, nicht unterstützte Operationen und fehlende Modellurteile | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | Apply-Graph-Walker für nachgelagerte Theorem-Auswirkungen | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | Abhängigkeitsauflösung, getrennt gemeldete unverifizierte Theorem-Verpflichtungen | `apply-graph.json` |
| `--bridge-discharge` | Replay von `apply kernel_*_strict(...)`-Aufrufstellen im Beweisrumpf über `verum_kernel::dispatch_intrinsic` | `bridge-discharge.json` |
| `--bridge-admits` | Brücken-Marker-Zulassungen + ihre Zitations-IOUs | stdout (`--format plain\|json`) |

### 1.4 Band: Hygiene und Kohärenz {#1-4-hygiene-coherence-band}

| Flag | Verifiziert | Ausgabe |
|------|----------|--------|
| `--hygiene` | Artikulationshygiene-Prüfung: Jedes self-X faktorisiert als `(Φ, κ, t)` | stdout (`--format plain\|json`) |
| `--hygiene-strict` | Durchläuft freie Top-Level-Funktionen und lehnt unfaktorisierte rohe `self`-Vorkommen ab (`E_HYGIENE_UNFACTORED_SELF`) | stdout (`--format plain\|json`) |
| `--coord` | MSFS-Koordinaten-Aufzählung pro Cog (Foundation × Stratum) | stdout (`--format plain\|json`) |
| `--coord-consistency` | Cog-übergreifende MSFS-Koordinaten-Konsistenz (Gate des Supremums zitierter Koordinaten) | stdout (`--format plain\|json`) |
| `--no-coord` | Modifikator für bloßes `verum audit`, der das standardmäßige Koordinaten-Audit pro Theorem überspringt | Modifikator für bloßes `verum audit` |
| `--coherent` | Operationale Kohärenz: bidirektionale α/ε-Zertifikatsurteile | stdout (`--format plain\|json`) |
| `--epsilon` | ε-seitiges Umsetzungs-Audit (Diakrisis-108.T-Dualität) | stdout (`--format plain\|json`) |
| `--proof-honesty` | Syntaktische Beweisrumpf-Klassifikation über 9 Kategorien (kein Beweis-Replay); ergänzt `verum_verification::contract_honesty` (`ARH-001..004`) | stdout (`--format plain\|json`) |

### 1.5 Band: Formatübergreifend und Export {#1-5-cross-format-export-band}

| Flag | Verifiziert | Ausgabe |
|------|----------|--------|
| `--round-trip` | 108.T-AC/OC-Dualitäts-Round-Trip-Statusklassifikation (`Decidable` / `SemiDecidable` / `Undecidable`) | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | Coq- (`.v`) und Lean-4-Emission (`.lean`) pro Theorem, geprüft durch `coqc` / `lean` (unterstützt `--docker`) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | Formatübergreifendes hartes CI-Gate über die erforderlichen externen Backends (`Coq`, `Lean4`, `Dedukti`) | stdout (`--format plain\|json`) |
| `--owl2-classify` | OWL-2-FS-Ontologie-Klassifikationsgraph für den Korpus | stdout (`--format plain\|json`) |

### 1.6 Mechanisierungs- und Abdeckungsband {#16-roadmap-coverage-band}

| Flag | Verifiziert | Ausgabe |
|------|----------|--------|
| `--htt-roadmap` | Mechanisierungsabdeckung von Luries Higher Topos Theory (`verum_kernel::mechanisation_roadmap`) | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Mechanisierungsabdeckung lokal präsentierbarer und zugänglicher Kategorien nach Adámek–Rosický (1994) | stdout (`--format plain\|json`) |
| `--manifest-coverage` | Verdrahtungsstatus der `Verum.toml`-Manifestfelder (`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`) | `manifest-coverage.json` |
| `--mls-coverage` | Multi-Level-Security-(MLS)-Klassifikationstopologie (klassifizierte Funktionen/Parameter, `@declassify`-Grenzen, Sink-Kontexte) | `mls-coverage.json` |
| `--verify-ladder` | Aufzählung der Verifikationsstrategie-Leiter je Cog | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | Die ν-Ordinal-Monotonieprüfung auf der Verifikationsleiter | stdout (`--format plain\|json`) |

### 1.7 Band: Tooling-Seite {#1-7-tooling-side-band}

| Flag | Verifiziert | Ausgabe |
|------|----------|--------|
| `--proof-term-library` | Inventar kanonischer Beweisterm-Beispiele | `proof-term-library.json` |
| `--signatures` | Audit der Herkunftssignaturen des formatübergreifenden Round-Trips | `signatures.json` |
| `--attribute-registry` | Export der Compiler-Attributregistry (`name`, `category`, `doc`) | `attribute-registry.json` (mit `--format json`) |
| `--stdlib-layers` | Klassifikation der eingebetteten Standardbibliotheks-Schichten (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | Theorem-Beleg und Integritäts-Audit des eingebetteten VBC-Beweisarchivs | `proof-archive.{md,json}` |
| `--docker` | Container-Backend-Modifikator für `--cross-format-roundtrip` (führt `coqc` / `lean` in kanonischen Images aus) | Modifikator für `--cross-format-roundtrip` |

### 1.8 Aggregator {#1-8-aggregator}

| Flag | Verifiziert | Ausgabe |
|------|----------|--------|
| `--bundle` | Live-Gate-Ausführungsdiagnosen mit Lauf- und Executable-Identität; keine aggregierte Beweisbehauptung | `bundle.json` |

Laufgebundene Belege (Receipts) besitzen unterschiedliche Aufrufidentitäten,
selbst wenn die Eingaben unverändert sind. Deterministische semantische
Ergebnisse machen zwei Ausführungen nicht zu demselben Lauf.

## 2. Der Bundle-Aggregator {#2-the-bundle-aggregator}

`verum audit --bundle` orchestriert konfigurierte Audit-Gates und zeichnet ihre
Ausführungsergebnisse unter einer frischen Lauf-ID und einem Executable-Hash auf.
Es importiert keine Legacy-Berichtsdateien, deren Eingaben und Aufruf ungebunden
sind. `checks_passed` meldet die Ausführung konfigurierter Gates;
`l4_load_bearing` ist `false`. Das Bundle ist keine Beweisevidenz und kein
implizites Replay jedes Theorems in einem Repository. Siehe
[Natives Replay](../tooling/native-proof-replay.md) für exakte Lauf-Beweisbelege.

Die Bedeutung von Erfolg ist für jedes Gate spezifisch. Abhängigkeitsauflösung,
Metadatenkonsistenz, endliche Diagnose-Stichproben und Zertifikat-Replay
beantworten unterschiedliche Fragen. Ein positives Ergebnis in einem Gate
entlastet keine unverifizierte Verpflichtung in einem anderen.
`verum_kernel::verdict::VerificationVerdict::StructuralOnly` hält diese Unterscheidung während der
Urteilsaggregation aufrecht.

Für einen Beweis-Zulassungs-Workflow archivieren Sie die exakte Quellaussage,
ihre expliziten Annahmen, den Elaborationsbeleg und das native
Zertifikatsergebnis. Ein grünes Architektur-Audit oder eine erfolgreiche externe
Kompilierung eines generierten Gerüsts kann diese Artefakte nicht ersetzen.

## 3. Semantik der einzelnen Gates {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — das Katalog-Gate {#3-1-arch-discharges-the-catalog-gate}

Führt die 20 ATS-V-Kernel-Entlastungs-Intrinsics (8 Basis-, 4 Oberflächen-,
4 Operational-Engine- und 4 Adversarial-Closure-Intrinsics) aus und zählt
alle 46 Einträge im [46-Muster-Katalog](./anti-patterns/overview.md)
(`AP-001`..`AP-046`) mit stabilen RFC-Codes und Dokumentations-URLs auf,
wobei `target/audit-reports/arch-discharges.json` geschrieben wird. Das Gate
beendet sich mit einem Wert ungleich null, falls ein aufgeführtes Intrinsic
nicht ausgeführt werden kann.

Die Anti-Pattern-Prüfung pro Cog läuft während der Kompilierung in
`phase_ats_v` sowie korpusweit unter `--arch-corpus`. ATS-V besitzt **kein**
Unterdrückungsattribut und keine globale Unterdrückungsüberschreibung:
Beabsichtigte Grenzüberschreitungen werden über typisierte Brücken oder Zeugen
deklariert (siehe
[Explizite Brücken und Zeugen](./anti-patterns/overview.md#6-suppressions-and-exceptions)).

### 3.2 `--counterfactual` — zerstörungsfreie Szenariobatterie {#3-2-counterfactual-non-destructive-scenario-battery}

Das kontrafaktische Gate führt eine synthetische Batterie aus, die jedes
kanonische [`ArchProposition`](./mtac.md) im Kreuzprodukt mit dem
[11-Metriken-Baseline-Set `ArchMetric`](./counterfactual.md) abdeckt. Jeder
Eintrag der Batterie fragt:

> *Gegeben diese Shape: Wenn wir eine Primitive ändern, gilt die Invariante
> dann immer noch?*

Das CLI-Gate führt eine feste 5-Einträge-Pin-Batterie aus, die gezielt alle
vier `InvariantStatus`-Ergebnisse testet (`HoldsBoth` bei Eintrag 1,
`HoldsNeither` bei den Einträgen 2 und 3, `HoldsAltOnly` bei Eintrag 4 und
`HoldsBaseOnly` bei Eintrag 5), und besteht (`load_bearing: true`) genau dann,
wenn jeder Eintrag zu seinem `expected_status` passt (`pin_ok: true`).

Das Ausgabe-JSON enthält sowohl den beobachteten als auch den erwarteten
`InvariantStatus` jedes Batterie-Eintrags (vier Arme: `HoldsBoth` /
`HoldsBaseOnly` / `HoldsAltOnly` / `HoldsNeither`), sodass Prüfer bestätigen
können, dass alle vier Zweige aktiv bleiben, ohne das Gate erneut auszuführen.

### 3.3 `--differential-kernel` — Übereinstimmung über drei Kernel-Slots {#3-3-differential-kernel-two-kernel-agreement}

Führt die kanonische Zertifikatsbatterie durch die **3-Slot**-Registry
`verum_kernel::kernel_registry::KernelRegistry::default()`:

1. **`proof_checker`** (Algorithmus A) — bidirektionale Typprüfung mit
   expliziter Substitution + WHNF (`verum_proof::proof_checker`,
   re-exportiert unter `verum_kernel::proof_checker`), die LCF-artige
   vertrauenswürdige Basis.
2. **`proof_checker_nbe`** (Algorithmus B) — unabhängige
   Normalisation-by-Evaluation-Implementierung mit Closures + level-indiziertem
   Quote (`verum_proof::proof_checker_nbe`, re-exportiert unter
   `verum_kernel::proof_checker_nbe`).
3. **`kernel_v0`** (Slot C) — Bootstrap-Metadaten-Konsistenzwrapper um
   Algorithmus A (`verum_kernel::kernel_registry::KernelV0Kernel`), der
   Zertifikatsakzeptanz sowie Manifestsauberkeit, begrenzten
   Fundament-Footprint und strikten Intrinsic-Dispatch prüft (keine
   unabhängige Termprüfungs-Implementierung).

Pro Zertifikat gibt das Gate `verum_kernel::kernel_registry::AgreementVerdict`
aus:

- `Unanimous` (JSON-Tag `"unanimous_accept"`) — alle registrierten Kernel
  akzeptieren das Zertifikat.
- `UnanimousReject` (JSON-Tag `"unanimous_reject"`) — alle registrierten
  Kernel weisen es zurück (beabsichtigter Negativtest).
- `Disagreement` (JSON-Tag `"disagreement"`) — Kernel widersprechen einander,
  unter Angabe der Namen der `accepting`- und `rejecting`-Kernel (lässt das
  Gate fehlschlagen; weist auf einen Divergenz-Bug im Prüfer hin).
- `Incomplete` (JSON-Tag `"incomplete"`) — ein Prüfer konnte operational nicht
  abschließen oder es liefen weniger als zwei verschiedene Kernel.

Die Übereinstimmung bezieht sich auf die bereitgestellten Zertifikate. Sie
bedeutet nicht, dass jedes Quelltheorem elaboriert und geprüft wurde, und
stellt keinen Beweis für die Korrektheit der Prüfer selbst dar. Ein Widerspruch
lässt das Audit fehlschlagen.

### 3.4 `--differential-kernel-fuzz` — Mutationsbasiertes Property-Fuzzing {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

Aufgesetzt auf `--differential-kernel`. Nimmt das kanonische Zertifikatsregister,
wendet eine 11-Varianten-Mutationsgrammatik an (Universums-Anhebungen,
Teilterm-Vertauschungen, Binder-Umschreibungen, Applikations-Injektionen, ...)
und führt jeden Mutanten durch jeden Kernel. Die Property-Invariante: Jeder
Mutant erzeugt einstimmige Übereinstimmung zwischen den Kerneln. Jeder
Widerspruch ist ein Kernel-Bug.

Die Kampagne ist begrenzt (Standard: 500 Iterationen, deterministischer
`xorshift64*`-Seed), sodass Widersprüche über Läufe hinweg reproduzierbar sind.

### 3.5 `--reflection-tower` — strukturelle Diagnostik {#3-5-reflection-tower-structural-diagnostics}

Inspiziert die vier benannten Stufen des Modells: `Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible` und
`AbsoluteBoundaryEmpty`. Ihre Daten bestehen aus deklarierten Regel-Footprints,
endlichen Zeugen-Stichproben und Zitationen.

Der Bericht trägt `proof_status: "structural_only"` und `load_bearing: false`.
Positive Stufen- und Stichprobenzählungen bleiben als Diagnosen verfügbar; beide
Beweisentlastungs-Zählungen sind null. Der Befehl gibt einen Wert ungleich null
zurück, da kein Beweis der genannten mathematischen Verpflichtungen per Replay
nachgeprüft wurde.

Das Vergleichen deklarierter Kardinalindizes begründet keine
Konsistenzschranke. Das Prüfen endlich vieler Universumsindizes begründet
keine universelle Stabilisierung. Siehe
[Reflexionsturm](../verification/reflection-tower.md) für den vollständigen
Feldvertrag.

### 3.6 `--codegen-attestation` — Entlastungsstatus je Codegen-Pass {#3-6-codegen-attestation-per-pass-discharge-status}

Verums Codegen-Pipeline ist eine Kette von Passes (VBC-Lowering,
SSA-Konstruktion, Registerallokation, Linear-Scan-Registerallokation,
LLVM-Emission, Maschinencode-Emission). Jeder Pass besitzt eine veröffentlichte
Korrektheitsinvariante (z. B. „Registerallokation erhält die Programmsemantik“).
Das Codegen-Attestierungs-Gate meldet je Pass:

- `Discharged` — die Invariante besitzt einen veröffentlichten Verum-internen
  Beweis.
- `DischargedByFramework` — die Invariante wird durch einen zitierten
  vorgelagerten Beweis in einem registrierten Framework aufgelöst
  `(lemma_path, framework, citation)`.
- `AdmittedWithIou` — die Invariante ist mit einem benannten, aber ungelösten
  IOU zugelassen, das veröffentlichte externe Literatur zitiert (CompCert,
  Vellvm, CompCertELF, ...) und eine passende Deklaration unter
  `core/verify/codegen_soundness/<tag>.vr` besitzt.
- `NotYetAttested` — der Invariante wird allein durch Code-Review vertraut,
  ohne erfasste Attestierung.

Alle sechs Pässe in `verum_kernel::codegen_attestation::manifest()` tragen
`AdmittedWithIou` mit Literaturzitaten und passenden `.vr`-Deklarationen;
einzelne Einträge rücken zu `DischargedByFramework` oder `Discharged` vor,
sobald ihre Simulationsbeweise mechanisiert sind.

### 3.7 `--framework-axioms` — Zitationsregister {#3-7-framework-axioms-citation-roster}

Durchläuft jeden `@framework(name, "citation")`-Marker an Axiomen, Theoremen
und Lemmata; gruppiert nach Framework; gibt das strukturierte Inventar aus.
Dies *ist* die externe Vertrauensgrenze des Projekts.

Prüfer, die das Inventar lesen, sollten in der Lage sein, nach Zitation exakt
aufzuzählen, von welchen externen Korpora die Beweiskorrektheit des Projekts
abhängt. Fundament- und Zitationskonflikte werden von
[`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)
(deklariertes Fundament widerspricht dem zitierten `@framework`-Korpus) und
[`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)
(Code-Rumpf verwendet Konstrukte eines fremden Fundaments ohne Brücke)
abgefangen, während `--coord-consistency` verifizierte Theoreme markiert,
denen `@framework(...)`-Zitationen fehlen.

### 3.8 `--kernel-soundness` — externe Regelmodelle {#3-8-kernel-soundness-external-rule-models}

Gibt Regelmodelldateien unter `target/audit-reports/kernel-soundness/` aus.
Diese Modelle und ihre Annahmen müssen gesondert geprüft werden. Dass ein
externer Beweisassistent eine generierte Definition oder Axiomatisierung
akzeptiert, beweist nicht, dass sie Verums Implementierung oder ein
Quelltheorem getreu abbildet. Dieses Audit unterscheidet sich vom öffentlichen
Befehl `verum export`, der nicht unterstützte fremde Theoremexporte ablehnt.
Siehe [Beweisexport](../verification/proof-export.md).

## 4. JSON-Schema {#4-json-schema}

Schemaversionen gehören zu einzelnen Berichtstypen. Konsumenten müssen anhand
der Berichtsart und ihrer unterstützten Version dispatchen und dürfen nicht
annehmen, dass alle Audit-Befehle ein gemeinsames Schema teilen.

| Bericht | Version | Felder für Beweisautorität |
|---|---|---|
| `--proof-honesty` | `3` | Syntaktische Klassifikation über neun Beweisrumpf-Kategorien (`crates/verum_cli/src/commands/audit/proof_honesty.rs`); kein Beweis-Replay-Ergebnis. Spezifikationsehrlichkeit (`ARH-001` leere/standardmäßige `true`-Proposition, `ARH-002` leere Nachbedingung/Tautologie, `ARH-003` Wiederholung von Annahmen `ensures ⊆ requires`, `ARH-004` widersprüchliche Vorbedingung) wird gesondert in `crates/verum_verification/src/contract_honesty.rs` mit tiefenbegrenzter Traversierung (`MAX_ANALYSIS_DEPTH = 256`) durchgesetzt. |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models` zählt abstrakte Typschema-Herleitungen. `external_replay` ist `not_run`. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies` und `implementation_correspondence`. |
| `--trust-extension-report` | `2` | Regelklassifikationen, ungelöste Zitationen und Gründe. |
| `--soundness-iou` | `3` | Getrennte Summen und Zeilen für jede Art ungelöster Regel. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, positive Diagnosezählungen und getrennte Null-Entlastungszählungen. |

Der Apply-Graph-Bericht legt `dependencies_resolved` für jedes Theorem getrennt
von `proof_status` und der Gesamtzahl `unverified_theorems` offen. Unbekannte
Schemata erfordern einen expliziten Adapter; interpretieren Sie einen fehlenden
Beweisstatus niemals stillschweigend als erfolgreiche Zertifizierung.

Bei Intrinsic-Berichten beschreiben `computed`, `cited` und
`needs_structural_args` die Herkunft der Evidenz. Bei Reflexionsberichten
beschreibt `diagnostic_holds` eine Beobachtung und `discharges: false` benennt
ihre Beweisgrenze. Bewahren Sie diese Unterscheidungen in Dashboards und
Archiven.

## 5. CI-Integration {#5-ci-integration}

Eine typische CI-Pipeline führt `verum audit --bundle` bei jedem PR und auf
der Spitze des Main-Branches aus:

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Verum CLI installieren (Workspace-Crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

Zwei Muster, die sich zu etablieren lohnen:

1. **Jede `bundle.json` auf `main` archivieren.** Die `bundle.json`-Dateien
   bilden die *Audit-Chronik* des Projekts — eine chronologisch geordnete
   Aufzeichnung des Urteils jeder Revision. Prüfer begutachten die Chronik,
   nicht nur den neuesten Schnappschuss.
2. **Gate-Urteile über PRs hinweg vergleichen (Diff).** Ein PR, der
   `arch-discharges` von `ok` auf `violations` kippt, ist aufschlussreicher
   als die absolute Anzahl der Verletzungen. Die CI sollte Deltas sichtbar
   machen.

## 6. Die duale Urteilsoberfläche {#6-the-dual-verdict-surface}

Die Klartextausgabe liefert eine prägnante Entwickler-Zusammenfassung; JSON
bewahrt detaillierte Beobachtungen für Review und Archivierung. Beide müssen den
Geltungsbereich des Ergebnisses beibehalten. Eine Benutzeroberfläche darf
`structural_only` nicht bloß deshalb in ein Verifikationsabzeichen verwandeln,
weil alle Diagnose-Flags positiv sind.

## 7. Was „load-bearing“ (tragend) bedeutet {#7-what-load-bearing-means}

Interpretieren Sie `load_bearing` unter dem Vertrag des Berichts, der es
erzeugt hat. Eine architektonische Konsistenzprüfung ist kein Beweis für jedes
Theorem im Projekt. Ein erfolgreiches natives Replay etabliert ein bestimmtes
formales Urteil unter seinen deklarierten Annahmen; die Quellkorrespondenz ist
ein separater Bestandteil der Zertifizierung auf Quellebene.

Die Intrinsic-, Reflexions- und Apply-Graph-Audits tragen nicht die
Beweisterme, die für ihre genannten mathematischen Verpflichtungen erforderlich
sind. Ihre strukturellen Beobachtungen bleiben nützlich, können aber weder
durch eine Bundle-Zusammenfassung, eine Zitation noch durch eine erfolgreiche
Prüfung einer anderen Aussage Beweisautorität erlangen.

## 8. Liveness-Pins — das Audit des Audits {#8-liveness-pins-the-audit-s-audit}

Eine naheliegende Frage: *„Woher weiß ich, dass die Audit-Gates nicht
stillschweigend bestehen?“* Verums Antwort sind **Liveness-Pins** —
synthetische Eingaben, die gezielt darauf ausgelegt sind, das Gate zum
*Fehlschlagen* zu bringen. Jedes Gate wird mit mindestens einem Liveness-Pin
ausgeliefert:

- Die Unit-Testsuite von `verum_kernel` (`crates/verum_kernel/src/kernel_registry.rs`)
  pinnt ein synthetisches `AlwaysAcceptKernel` neben den echten Kerneln fest,
  sodass jede stille Akzeptanz-Regression in `KernelRegistry::verify_all` in
  der CI fehlschlägt (während das CLI-Gate `--differential-kernel`
  `KernelRegistry::default()` mit den drei echten Slots ausführt:
  `proof_checker`, `proof_checker_nbe` und `kernel_v0`).

Diese Negativkontrollen erkennen stille Akzeptanz und defekte Diagnosen in den
getesteten Fällen. Sie stärken die Testevidenz, stellen aber keinen Beweis für
die Korrektheit des Prüfers dar und zertifizieren keine ungetesteten
Korpusdeklarationen.

## 9. Adversariale Diagnose-Intrinsics {#9-adversarial-diagnostic-intrinsics}

Die Intrinsic-Registry enthält Prüfungen, die Angriffsmuster auf die
deklarative ATS-V-Oberfläche adressieren. Ihre Ergebnisse sind strukturelle
Diagnosen, keine Beweise der annotierten Axiomdeklarationen. Siehe
[Adversariale Bedrohungsmodellierung](./red-team.md) für den Angriffskatalog:

| Intrinsic | Muster | Diagnosezweck |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | Jedes `Capability.CustomCapability(tag)` muss sein `tag` registriert haben, bevor es die ATS-V-Phase passiert. Blockiert das Einschleusen gefälschter hochprivilegierter Fähigkeiten. |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)` erfordert vollständigen CVE-Abschluss unabhängig vom `strict`-Flag — Theorem-Status impliziert semantisch CVE+. |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | Ein Yoneda-Äquivalenzurteil ist nur bindend, wenn die `agreements`-Liste das vollständige kanonische 5er-Register abdeckt. Verhindert die Fabrikation durch einzelne Beobachter. |
| `kernel_arch_consumes_format_check`                | AT-5   | Einträge im `consumes`-Feld müssen dem Muster `<resource>/<positive_int> <unit>` entsprechen. Formatverletzungen erscheinen als AP-025 DeclarationDrift. |

AT-4 (Kompositions-Pfadtraversierung bei der `composes_with`-Auflösung) wird
an den Modul-Loader delegiert; der Vollständigkeit halber dokumentiert in
[Adversariale Bedrohungsmodellierung](./red-team.md).

Diese Namen besitzen Verum-Deklarationen und entsprechende
`dispatch_intrinsic`-Zweige. Seitenübergreifende Abgleichsprüfungen,
einschließlich `crates/verum_kernel/tests/k_arch_v_alignment.rs`, können Drift
zwischen diesen Registries erkennen. Ein Abgleich liefert keinen Beweis für
ein annotiertes Theorem: Seine Aussage, Prämissen und sein Beweisterm erfordern
weiterhin tatsächliche Verifikation.

## 10. Die transitive Peer-Auflösungsschicht {#10-the-transitive-peer-resolution-layer}

Die meisten ATS-V-Prüfungen sind *lokal* — sie inspizieren die deklarierte Shape
eines einzelnen Cogs gegen seinen eigenen Rumpf. Zwei Prüfungen arbeiten auf
*cog-übergreifender* Ebene: AP-019 `FoundationDowngrade` und AP-024
`TransitiveLifecycleRegression`. Beide laufen den `composes_with`-Graphen ab,
aber die Durchläufe verhalten sich in zweierlei Hinsicht anders als lokale
Prüfungen:

1. **Der Graph wird inkrementell aufgebaut.** Jede geparste
   `@arch_module(...)`-Shape eines Cogs wird während der Kompilierung
   registriert und bildet eine sitzungsweite Peer-Registry. Ein nicht
   registrierter Peer wird beim Lauf des Resolvers still übersprungen (kein
   Falsch-Positiv). Die Single-Pass-Architektur bleibt erhalten.
2. **Der Durchlauf ist tiefenbewusst.** Direkte Ein-Hop-Drift wird bereits von
   der regulären Peer-Auflösungsprüfung abgefangen. Die transitive Schicht läuft
   *tiefer* — ausschließlich Tiefe `≥ 2` — und erzeugt so eine strikt andere
   Diagnoseklasse.

### 10.1 Der transitive Walker {#10-1-the-transitive-walker}

Ein Tiefensuch-Walker iteriert den Peer-Graphen ausgehend von einem Start-Cog
und besucht jedes erreichbare Cog mit Zyklusverhinderung und einer
Tiefensicherung von **32** Hops (ausreichend für jeden beobachteten
realen Graphen). Jeder Besuch trägt den durchlaufenen `path`, die `shape` des
besuchten Cogs und die aktuelle `depth`; Aufrufer filtern nach `depth ≥ 2`, um
die transitive Klasse zu isolieren.

Zwei Policy-Adapter verwenden den Walker:

- `resolve_transitive_lifecycle_regressions` — meldet jeden erreichbaren Peer,
  dessen `Lifecycle.rank()` strikt **kleiner ist als** der des Start-Cogs
  (`Theorem(6) > ... > Retracted(0)`), und gibt das Tupel
  `(intermediate, terminal, regressed_lifecycle)` zurück.
- `resolve_transitive_foundation_downgrades` — meldet jeden erreichbaren Peer,
  dessen `foundation` sich von der Foundation des Start-Cogs unterscheidet und
  wechselseitig nicht von ihr subsumiert wird, und gibt das Tupel
  `(peer, peer_foundation, self_foundation)` zurück.

Beide Adapter sind *reine Funktionen* über dem Schnappschuss der Peer-Registry —
wiederholbar, deterministisch, idempotent.

### 10.2 Einbindung in die Audit-Pipeline {#10-2-wiring-into-the-audit-pipeline}

Die ATS-V-Phase jedes Cogs ruft die beiden Adapter gegen die Peer-Registry der
Sitzung auf und befüllt zwei neue Diagnosekontext-Felder. Die regulären Emitter
für AP-019 und AP-024 konsumieren diese dann zusammen mit den Befunden direkter
Kanten, sodass der Audit-Bericht eines einzelnen Cogs sowohl unmittelbare als
auch transitive Verletzungen enthält.

Der attributbezogene Fast-Path (verwendet, wenn keine Peer-Registry verfügbar
ist) belässt diese Felder leer: Cog-übergreifende Behauptungen werden nur in
dem Registry-bewussten Einstiegspunkt unterstützt, der den Peer-Graphen vor der
Auflösung als Schnappschuss erfasst.

### 10.3 Verifikation der Schicht {#10-3-verifying-the-layer}

Die seitenübergreifende Pin-Suite umfasst vier Pins, die dieser Schicht
gewidmet sind; siehe
[Seitenübergreifende Pin-Tests §7](./cross-side-pin#7-transitive-peer-walker-pins)
für den vollständigen Vertrag.

Beachten Sie, dass `verum audit --arch-discharges` die 20 statischen
`arch_intrinsics` ausführt und `AntiPatternCode::full_list()` aufzählt,
ohne pro Cog Graphen zu durchlaufen; die transitive Lifecycle- und
Foundation-Auflösung läuft über `verum_kernel::arch_transitive` während
sitzungsbewusster Kompilierungsdurchläufe (`phase_ats_v`), während
`verum audit --arch-corpus` Verletzungszusammenfassungen je Cog
(`{"code", "name", "summary"}`) über den geparsten Korpus meldet.

### 10.4 Wiederverwendung des Walkers {#10-4-reusing-the-walker}

Cog-übergreifende Anti-Patterns, die eine tiefenbewusste Traversierung
erfordern, können sich diesen Walker teilen, sodass Zyklusverhinderung und
die 32-Hop-Tiefenschranke im gesamten Audit-Katalog einheitlich bleiben:

- AP-018 `MissingHandoff` — inspiziert direkte Kanten auf erforderliche
  Peer-Capabilities, die in `exposes` fehlen; transitive Fähigkeitsübergaben
  über Zwischen-Cogs hinweg liegen außerhalb seiner Direktkantenprüfung.
- AP-022 `CapabilityLaundering` — führt einen eigenen mehrstufigen Durchlauf
  auf der Privilegienkette aus, statt den transitiven Peer-Walker
  mitzunutzen.

Adapter, die nur die *erste* Verletzung benötigen, können die Traversierung
kurzschließen — eine nützliche Optimierung für Peer-Graphen mit hohem Fanout.

## 11. Querverweise {#11-cross-references}

- [Anti-Pattern-Überblick](./anti-patterns/overview.md) — der 46-Muster-Katalog,
  den das `--arch-discharges`-Gate konsumiert.
- [Adversariale Bedrohungsmodellierung](./red-team.md) — detaillierte
  Darstellung der Angriffsvektoren AT-1..AT-10 und ihrer Abschlüsse.
- [Seitenübergreifende Pin-Tests](./cross-side-pin.md) — Kernel-↔-Verum-Abgleichsdisziplin,
  die Drift im Entlastungskatalog verhindert.
- [Operationalisierungsoberfläche](./operationalisation.md) — die reinen
  Datenhilfsfunktionen, die die Audit-Berichte zitieren.
- [Kontrafaktisches Reasoning](./counterfactual.md) — die zugrunde liegende
  Engine für das `--counterfactual`-Gate.
- [Adjunktionen](./adjunctions.md) — der Erkenner für das `--adjunctions`-Gate.
- [Verifikation → Korrektheits-Gates](../verification/soundness-gates.md) — die
  Formalisierung jedes Gates auf Prädikatsebene.
- [Verifikation → Vertrauenswürdiger Kernel](../verification/trusted-kernel.md) —
  die vertrauenswürdige Basis, gegen die die Kernel-Recheck- und
  Differential-Kernel-Gates verifizieren.
- [Tooling → CLI](../tooling/cli.md) — die vollständige `verum audit`-CLI-Oberfläche.
