---
sidebar_position: 32
title: verify
description: "Stufenweise Verifikationsgrade, Policy-Dispatch für Beweisversuche, Zertifikatsumschlag-Prüfung, AC/OC-Kohärenzzertifikate und Kernel-Korrektheitsinventare."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen für core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} sowie core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*} und decken alle zwölf VerificationLevel-Varianten, Policy-Dispatch für ProofAttempt, Validierung für CertificateSummary, AC/OC-Kohärenzzertifikate, das abstrakte Kernel-Korrektheitsschema sowie die Bootstrap-Terme, Ableitungen, Typisierungsregeln und Entladungslemma-Hilfsfunktionen von kernel_v0 ab. Kernel-Entladungsaxiom-Module und native AOT-Parität werden gesondert verfolgt."
locale: "de"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/de/docs/stdlib/verify"
---

# `core.verify` — Verifikationsrichtlinien, Zertifikate und Korrektheitsinventare {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` ist das Standardbibliotheks-Gegenstück auf Ring 4
(`language-services` in `core/rings.toml`) zur compiler-eigenen
Verifikationspipeline von Verum. Es gliedert sich sauber in zwei Oberflächen:

1. **Benutzerseitige Richtlinien- und Zertifikatsoberfläche** — re-exportiert an
   der Wurzel `core.verify.*`:
   - `core.verify.level`: die 12-stufige Leiter der graduellen Verifikation,
     Ordinalprojektion und Fähigkeitsprädikate.
   - `core.verify.attempt`: Policy-Dispatch über `ProofAttempt` und
     `VerificationOutcome`, passend zur Check-Elisions-Tabelle des Compilers.
   - `core.verify.certificate`: schreibgeschützte Inspektion und
     Schemavalidierung des `CertificateSummary`-Umschlags.
   - `core.verify.coherence`: operationale Kohärenzzertifikate α-Cert ⟺ ε-Cert
     (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`,
     `IdentityCoherenceCert`).
2. **Metatheoretische und Korrektheits-Attestierungsoberfläche** — explizit über
   den qualifizierten Pfad einzubinden, damit der benutzerseitige Namensraum
   übersichtlich bleibt:
   - `core.verify.kernel_soundness`: abstraktes Kernel-Regelschema-Inventar
     mit 38 Regeln.
   - `core.verify.kernel_v0`: Bootstrap-Modell des Calculus of Constructions
     (CoC) und 10-Regel-Audit-Liste.
   - `core.verify.kernel_self_soundness`: Entladungsaxiome für den prädikativen
     Reflexionsturm.
   - `core.verify.codegen_soundness`: sechs Simulations-Entladungsaxiome für
     Compiler-Pässe.
   - `core.verify.separation_soundness`: Entladungsaxiom für die Angleichung
     der Separationslogik-Oberfläche.

## Ein Verifikationsmodul wählen {#choosing-a-verification-module}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| Die 12 graduellen Verifikationsgrade (`Runtime`..`Synthesize`) parsen, vergleichen und darstellen | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (re-exportiert unter `core.verify`) |
| Die Check-Elisions-Richtlinie für einen `ProofAttempt` gegen einen Zielgrad auswerten | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (re-exportiert unter `core.verify`) |
| Ausgegebene Beweiszertifikats-Umschläge inspizieren und gegen das Schema validieren | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (re-exportiert unter `core.verify`) |
| Operationale Kohärenzzeugen α-Cert ⟺ ε-Cert prüfen | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (re-exportiert unter `core.verify`) |
| Kernel-Regelverzeichnisse, CoC-Bootstrap-Terme oder Entladungsaxiome auditieren | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Qualifizierte `core.verify.*`-Submodule |
| Formale Theoreme, Beweisterme oder logische Kombinatoren direkt verfassen | [`core.proof`](./proof) oder [`core.logic`](./logic) | Verwandte Module für formale Methoden |

## Zuordnung von Graden zu Attributen und CLI-Modi {#level-attribute-mapping}

| `@verify(...)`-Annotation | `core.verify.level.VerificationLevel` | `verum verify --mode` | Garantie |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Nur Laufzeit-Assertion-Prüfungen |
| `@verify(static)` | `Static` | `proof` | Schnelle syntaktische / Datenfluss-Entladung ohne schweres SMT |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (Standard) | Standard-SMT-Verifikation von Verfeinerungen und Verträgen |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Erweitertes Timeout, Portfolio-Race, Terminierung & Invarianten |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Kreuzvalidierte Beweisverpflichtungen + kernelgeprüfte Beweiszertifikate |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | Operationale AC/OC-Kohärenz (α-Cert ⟺ ε-Cert symbolisch/Laufzeit/bidirektional) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Zeugensynthese (modal orthogonale obere Schranke) |

:::note{title="Richtlinien- und Attestierungsoberfläche, kein Laufzeit-Solver"}
Der Compiler verantwortet SMT-Solving, Beweisextraktion, Kernel-Replay und
Zertifikatsignierung. Funktionen in `core.verify` arbeiten auf reinen
Richtlinien- und Metadatenwerten, die an Bibliothekscode übergeben werden: der
Aufruf von `evaluate_attempt`, `validate_schema` oder
`verify_alpha_epsilon_correspondence` startet weder einen SMT-Solver noch
erzeugt er eine kernelgeprüfte Beweisspur.
:::

## Schnellstart {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## Modulübersicht {#module-map}

| Submodul | Re-exportiert in `core.verify`? | Rolle |
|---|---|---|
| `core.verify.level` | Ja | `VerificationLevel` mit 12 Varianten, Ordinalprojektion, Parsing und Fähigkeitsprädikate |
| `core.verify.attempt` | Ja | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` und Ergebnisprädikate |
| `core.verify.certificate` | Ja | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, Metadaten-Abfrage |
| `core.verify.coherence` | Ja | α-Cert ⟺ ε-Cert-Kohärenzprotokoll, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | Nein (qualifizierter Mount) | 38-Regel-`KernelRule`-Inventar, `LemmaStatus`-Klassifizierung und Zählungsabfragen |
| `core.verify.kernel_v0` | Nein (qualifizierter Mount) | Bootstrap-CoC-Modell mit 5 Konstruktoren (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) und `soundness_roster()` |
| `core.verify.kernel_self_soundness` | Nein (qualifizierter Mount) | `@kernel_discharge`-Axiome des prädikativen Reflexionsturms |
| `core.verify.codegen_soundness` | Nein (qualifizierter Mount) | Sechs `@kernel_discharge`-Axiome für die Simulation von Codegen-Pässen |
| `core.verify.separation_soundness` | Nein (qualifizierter Mount) | `@kernel_discharge`-Axiom für die `.vr` ↔ Kernel-Oberflächenangleichung der Separationslogik |

---

## Verifikationsstufen {#verification-levels}

`core.verify.level` definiert zwölf Entladungsstrategien, die strikt entlang
einer abzählbaren Ordinalleiter $\nu = \omega \cdot c + k$ geordnet sind. Es
gibt keine Stufe `Off`: `Runtime` ($\nu = 0$) bildet die Untergrenze und behält
dynamische Prüfungen bei. `Refinement` und `Termination` sind keine eigenen
Stufen — Verfeinerungsprüfungen beginnen bei `Static`, und
Terminierungs-/Invariantenpflichten treten bei `Thorough` hinzu.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — dynamische Prüfung
    | Static           // ν = 1     — Datenfluss / CBGR / Konstantenfaltung
    | Fast             // ν = 2     — begrenzter Einzel-Solver-SMT
    | Formal           // ν = ω     — vollständiges SMT-Portfolio
    | Proof            // ν = ω+1   — Taktikbeweis + Kernel-Nachprüfung
    | Thorough         // ν = ω·2   — formal + Invariantenpflichten
    | Reliable         // ν = ω·2+1 — thorough + solverübergreifende Übereinstimmung
    | Certified        // ν = ω·2+2 — reliable + Zertifikatsexport
    | CoherentStatic   // ν = ω·2+3 — α-Cert + symbolischer ε-Anspruch
    | CoherentRuntime  // ν = ω·2+4 — α-Cert + Laufzeit-ε-Monitor
    | Coherent         // ν = ω·2+5 — bidirektionale α/ε-Prüfung
    | Synthesize;      // ν ≤ ω·3+1 — inverse Suche im Syntheseraum
```

`VerificationLevel` implementiert `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`
(gibt den kanonischen Annotations-String aus) und `Debug` (gibt den
Variantennamen aus).

### Ordinalleiter und Fähigkeitsmatrix {#ordinal-ladder-and-capability-matrix}

| Variante | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### Stufen-Abfragefunktionen {#level-query-functions}

Projekt-Verifikationsstufen werden in `Verum.toml` oder über
`@verify(<strategy>)`-Attribute konfiguriert, statt aus einem impliziten
globalen Zustand gelesen zu werden; `core.verify.level` stellt reine Funktionen
über ein übergebenes `VerificationLevel` bereit:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` unterscheidet Groß- und Kleinschreibung und gibt für nicht
  erkannte Strings `Maybe.None` zurück.
- `is_stricter_than(a, b)` vergleicht Ordinalpaare lexikografisch über
  `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` gibt nur für `Runtime` und `Static` `true` zurück;
  `Fast` und alle strengeren Stufen erfordern einen erfolgreichen Beweis.

---

## Beweisversuch-Dispatch (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` spiegelt `verum_verification::level`, sodass Werkzeuge und
Benutzerbibliotheken exakt dieselbe Check-Elisions- und Fehlerpolitik wie der
Compiler anwenden können.

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### Policy-Entscheidungstabelle {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| `Fast` bis `Synthesize` (einschließlich kohärenter Strategien) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` liefert `true` für `EmitRuntimeCheck` und
  `FallbackWithWarning(_)` und `false` für `ElideCheck` und `HardFail(_)`.
- `is_hard_failure` liefert nur für `HardFail(_)` `true`.
- `is_warning` liefert nur für `FallbackWithWarning(_)` `true`.
- Sowohl `ProofAttempt` als auch `VerificationOutcome` implementieren
  `PartialEq`, `Eq`, `Clone` und `Debug`.

---

## Zertifikatsumschlag-Zusammenfassung (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` stellt eine minimale, leseorientierte Sicht auf den
SMT-Zertifikatsumschlag des Kernels (`verum_kernel::SmtCertificate`) bereit. Das
Erstellen eines vollständigen abspielbaren Zertifikats mit Beweisspur-Bytes ist
dem Kernel vorbehalten, damit Benutzercode keine Spuren fälschen kann.

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` liefert genau dann `true`, wenn
  `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`
  (Version `0` wird für ältere vorversionierte Umschläge akzeptiert).
- `get_metadata` durchsucht `cert.metadata` in Einfügereihenfolge; kommt ein
  Schlüssel mehrfach vor, gewinnt der erste passende Wert.
- `metadata_count` liefert `cert.metadata.len()`.
- `has_metadata` prüft die Schlüsselzugehörigkeit per Referenz, ohne `cert` zu
  konsumieren.
- `CertificateSummary` implementiert `PartialEq`, `Eq`, `Clone` und `Debug`.
- Für inhaltsadressierte Bündelspeicherung von Beweisobjekten in VBC-Archiven
  siehe [`core.proof.pcc`](/de/docs/stdlib/proof#proof-carrying-code-pcc-vr).

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## Operationale Kohärenz (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence` definiert die Standardbibliotheks-Zeugenoberfläche für
**operationale AC/OC-Kohärenz** — die Prüfung der Entsprechung zwischen einem
Artikulationszertifikat ($\alpha$-Cert, über `core.action.articulation.Articulation`)
und einem Ausführungszertifikat ($\varepsilon$-Cert, über
`core.action.enactments.Enactment`) unter `@verify(coherent)`-Strategien.

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};
```

### Funktionen und Referenzinstanz {#functions-and-reference-instance}

| Symbol | Signatur / Rolle |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` nur für `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — liefert `"Decidable"`, `"SemiDecidable"` oder `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — liest das Entscheidbarkeitsurteil des Zertifikats |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` genau dann, wenn `cert.is_round_trip_id()` und `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Konkrete `@derive(Clone)`-Implementierung von `CoherenceCert` für trivial kohärente Theoreme, deren $\alpha$-Cert und $\varepsilon$-Cert übereinstimmen (`round_trip_witness` liefert `Maybe.Some(RoundTripWitness.Identity)`, `verdict` liefert `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` implementiert `PartialEq`, `Eq`, `Display` (`"decidable"`,
`"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) und `Debug`.

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## Metatheoretische und Korrektheits-Attestierungsoberfläche {#meta-theoretic-and-soundness-attestation-surface}

Die folgenden fünf Module werden **nicht** pauschal aus `core.verify` exportiert.
Binden Sie sie über ihren qualifizierten Pfad ein, wenn Sie Audit-Walker,
Metatheorie-Prüfungen oder Beweiskorpora schreiben, die
Kernel-Entladungsgrenzen zitieren.

### Kernel-Regel-Korrektheitsinventar (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` spiegelt die 38 Regelkennungen, die mit
`crates/verum_kernel/` geteilt werden (`KERNEL_RULE_COUNT = 38`), über sieben
`RuleCategory`-Fragmente hinweg (`CatStructural`, `CatCubical`, `CatRefinement`,
`CatQuotient`, `CatInductive`, `CatSmtAxiom`, `CatDiakrisis`).

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### Ehrliche Klassifizierung je Regel {#honest-per-rule-classification}

Das Inventar unterscheidet bewusst zwischen abstrakter Schema-Klassifizierung,
fehlenden Modellurteilen, ausführbaren Ablehnungen und externen
Framework-Zitaten:

| Klassifizierung | Anzahl | Regeln | Bedeutung |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Im **abstrakten Regelschema** als bewiesen klassifiziert; ein Korrespondenzbeweis ist weiterhin erforderlich, um die Entscheidungen des ausführbaren Prüfers an das Modell zu binden |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Ausführbare Kernel-Prüfungen, deren Urteil (Modal-Tiefen-Ungleichung, Deklarationsregistry, strikte Positivität, Zweigtypisierung, maßgebliche Axiom-Abfrage) im abstrakten Export nicht ausgedrückt werden kann |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Vom ausführbaren Kernel explizit **abgelehnt** (unterschieden von eingeräumten Annahmen) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Behalten unverifizierte Upstream-`mathlib4`- oder `zfc`-Referenzen über `core.verify.kernel_v0.lemmas.*` bei |
| `Admitted` | 0 | (keine) | Null explizite Zugeständnisse (`Admitted`) im Inventar |

#### Öffentliche API {#public-api}

| Modul / Re-Export | Symbole |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(Record-/Variantenfelder sind privat)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(Record-/Variantenfelder sind privat)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Bootstrap-CoC-Modell (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` definiert eine minimale Term-Sprache des De-Bruijn-Calculus-of-Constructions
mit 5 Konstruktoren und ein Ableitungsmodell mit 10 Regeln. Beachten Sie, dass
die Dachdateien `mod.vr` unter `kernel_v0`, `kernel_v0/lemmas`,
`kernel_self_soundness`, `codegen_soundness` und `separation_soundness` ihre
Submodule nicht öffentlich re-exportieren; binden Sie die Blatt-Submodule direkt
ein (zum Beispiel `core.verify.kernel_v0.soundness.soundness_roster`). Die
Felder von `RuleSoundnessRecord` und `LemmaStatus` in `kernel_v0.soundness`
sind für Audit-Inspektionen öffentlich, während Felder auf niedrigerer Ebene
für Terme, Kontexte und Ableitungen modulprivat bleiben (verwenden Sie die
bereitgestellten Konstruktoren und Akzessoren):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`,
  `Lam`, `App`, mit den Konstruktoren `variable`, `universe`, `type_universe`,
  `product`, `abstraction`, `application` sowie `same_term`, `substitute`,
  `is_strictly_positive` und `occurs_in`.
- **`Context` und `Judgment`** (`core.verify.kernel_v0.{context, judgment}`):
  De-Bruijn-Typ-Stack (`empty`, `depth`, `extend_context`, `lookup`,
  `lookup_shifted`), `ForwardAxiomWitness` und Typisierungsurteil `Judgment`.
- **`Derivation` und `DefinitionalEquality`**: 10-Fälle-`Derivation` (`Var`,
  `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`,
  `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`,
  mit den Konstruktoren `reflexivity`, `beta_step`, `eta_step`, `then_step`),
  `term_of`, `type_of` sowie Regelkonstruktoren unter
  `core.verify.kernel_v0.rules.*`.
- **Audit-Liste (`core.verify.kernel_v0.soundness.soundness_roster()`)**:
  liefert 10 `RuleSoundnessRecord`-Einträge mit
  `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 Regeln
  (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) sind als `Proved` markiert, und 6 Regeln
  (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`) verweisen
  auf fünf `@framework`-Lemma-Deklarationen in Blattdateien unter
  `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`,
  `cartesian_closure_for_pi`, `church_rosser_confluence`,
  `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Bootstrap-Modell vs. nativer Produktions-Kernel"}
`core.verify.kernel_v0` ist ein Verum-seitiges Bootstrap-Modell und **unterscheidet
sich vom produktiven nativen Prüfer** in `crates/verum_kernel/`. Die fünf
Deklarationen in `core.verify.kernel_v0.lemmas/` sind `@framework`-Axiome, die
externe Literatur (`mathlib4` / `zfc`) zitieren, und keine eigenständigen
maschinengeprüften Verum-Beweise. Behandeln Sie `kernel_v0` nicht als
unabhängigen Korrektheitsbeweis des ausführbaren Prüfers.
:::

### Korrektheits-Attestierungsmodule (`@kernel_discharge`-Axiome) {#soundness-attestation-modules-kerneldischarge-axioms}

Drei spezialisierte Submodule deklarieren `@kernel_discharge(...)`-Axiome
zusammen mit `@framework(...)`-Zitaten, sodass Beweiskorpora und
Audit-Unterbefehle metatheoretische und Compiler-Grenzen explizit referenzieren
können:

| Modul | Deklarierte `@kernel_discharge`-Axiome | Geltungsbereich & Vertrauenshinweis |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Hält die metatheoretische Reflexionsturm-Grenze unter `ZFC + 2-inacc` fest (erkennt Gödels Unvollständigkeit ausdrücklich an, statt interne Selbstkonsistenz zu beanspruchen) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Spiegelt die sechs Compiler-Pässe, die von `verum audit --codegen-attestation` verfolgt werden; derzeit mit veröffentlichten Simulationsdiagramm-Zitaten statt mechanisierter Verum-Simulationsbeweise eingeräumt |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Attestiert strukturelle Übereinstimmung zwischen `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) und `crates/verum_kernel/` |

---

## Konformitätsstatus {#conformance-status}

| Submodul | Status | Konformitätssuite & Hinweise |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Dach-Re-Exporte verifizierter Richtlinien- und Zertifikats-Submodule |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 Stufen, Parsing, Ordinalprojektionen, Fähigkeitsprädikate |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — Policy-Dispatch (`evaluate_attempt`), Ergebnisprädikate und `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, Metadaten-Abfrage, `has_metadata` und `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — α/ε-Kohärenzprotokoll und `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — abstraktes Urteilsschema, Universumsmodellstufen, Regelkategorien, Theoremkorpus-Inventar und `LemmaStatus`-Klassifizierung (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — `CoreTerm`-Syntax/Substitution, De-Bruijn-`Context`, `Derivation`/`DefinitionalEquality`, ausführbare Typisierungsregeln (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), Entladungslemma-Hilfsfunktionen (`beta`, `cartesian`, `eta`, `sub`, `subst`) und das 10-Regel-`soundness_roster()` |
| `core.verify.kernel_self_soundness` | **undocumented** | `@kernel_discharge`-Axiome des Reflexionsturms |
| `core.verify.codegen_soundness` | **undocumented** | `@kernel_discharge`-Axiome der Codegen-Pass-Simulation |
| `core.verify.separation_soundness` | **undocumented** | `@kernel_discharge`-Axiom der Separationslogik-Angleichung |

## Compilerseitige Implementierung {#compiler-side-implementation}

Die compilerseitige Verifikationspipeline hinter diesen Deklarationen liegt in:

- `crates/verum_smt/` — solver-agnostischer formaler Verifikations-Dispatch
- `crates/verum_kernel/` — vertrauenswürdiger Beweisprüfer und Zertifikatsverifizierung
- `crates/verum_verification/` — Erzeugung von Verifikationsbedingungen und Stufenprojektion
- `crates/verum_compiler/src/phases/verification_phase.rs` — Integration in die Compiler-Pipeline

## Siehe auch {#see-also}

- **[Verifikation → Graduelle Verifikation](/de/docs/verification/gradual-verification)** — wie `@verify(...)`-Stufen die Kompilierung steuern.
- **[Verifikation → Kohärenz](/de/docs/verification/coherence)** — operationale α/ε-Kohärenzsemantik.
- **[Verifikation → Vertrauenswürdiger Kernel](/de/docs/verification/trusted-kernel)** — Architektur des nativen Beweisprüfers.
- **[Verifikation → Kernel v0](/de/docs/verification/kernel-v0)** — Bootstrap-CoC-Spezifikation.
- **[Verifikation → Codegen-Attestierung](/de/docs/verification/codegen-attestation)** — Simulationsattestierung der Compiler-Pässe.
- **[Verifikation → Reflexionsturm](/de/docs/verification/reflection-tower)** — prädikative Reflexionsgrenze.
- **[Stdlib → Proof](/de/docs/stdlib/proof)** — Beweisbündel, Refinement Reflection, Verträge, Taktiken und Kernel-Brücken.
- **[Stdlib → Logic](/de/docs/stdlib/logic)** — Kripke-Modal-, Linear- und Separationslogik-Algebren.
