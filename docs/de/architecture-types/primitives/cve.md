---
sidebar_position: 9
title: "CVE — Constructive-/Verifiable-/Executable-Primitive"
description: "Die CVE-Seite von ATS-V: Purpose-Deklarationen mit K/V/E-Schwellenwerten, der Träger ShapeDeclarations, die Klassifikatoren CognitiveSubstrate / FormalAnchoring / ExecutabilitySense sowie SelfReferenceWitness mit FixpointClass. Jeder Wert, den ein Cog unter declarations: ShapeDeclarations { ... } angeben kann."
slug: "/de/docs/architecture-types/primitives/cve"
locale: "de"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — Constructive-/Verifiable-/Executable-Primitive {#cve-constructive-verifiable-executable-primitives}

Die acht Cog-bezogenen Primitive von ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) beschreiben, **was ein Cog tut**. Die auf dieser Seite
beschriebenen **CVE-Primitive** beschreiben, **wie das Cog seine Entladung
bezeugt** — was es als konstruktiv *vorhanden*, was es als verifizierbar
*geprüft* und was es als ausführbar *bereit* beansprucht.

Die CVE-Maschinerie verwandelt architektonische Absicht in auditierbare
Verpflichtung. Ein Cog, das `lifecycle: Lifecycle.Theorem("v1.0")`
deklariert, erhebt einen Anspruch; seine `CveClosure` zusammen mit seinen
`ShapeDeclarations` halten die Entladungszitate und die K-/V-/E-Schwellenwerte
fest, die das Audit dieses Anspruchs begrenzen.

Diese Seite ist der **Primitiv-Einstiegspunkt** für CVE — jede Variante,
jeder Smart-Konstruktor und jede Schwellenwertleiter in
`core.architecture.types` (gespiegelt in `verum_kernel::arch`). Für den
konzeptionellen Rahmen (die Sieben-Symbol-Lifecycle-Taxonomie, das
Sieben-Schichten-Audit-Protokoll und die Drei-Achsen-CVE-Closure) siehe das
Unterverzeichnis [`cve/`](../cve/overview.md).

## 1. Der Träger — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Jede `@arch_module(...)`-Deklaration kann auf oberster Ebene ein Feld
`declarations: ShapeDeclarations { ... }` enthalten. Der Träger-Record:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Alle fünf Felder sind vom Typ `Maybe<...>` — jede CVE-Deklaration ist im
Soft-Modus **optional** (`shape_declarations_empty()` belegt jeden Slot mit
`Maybe.None`). Cogs in frühen Lifecycle-Stufen (`Hypothesis`, `Postulate`)
können `declarations` weglassen; im Modus `strict: true` löst das Auslassen
von `purpose`
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) aus, und
bei einem strikten `[T]`-`Theorem`-Cog löst das Auslassen von `substrate`
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) aus.

Fünf Felder, fünf klar getrennte Anliegen:

| Feld | Frage, die es beantwortet |
|---|---|
| `purpose`        | Was ist die Rolle dieses Cogs, und welche minimalen K/V/E-Schwellenwerte beenden sein Audit? |
| `substrate`      | Welchen kognitiven Artikulationsmodus nimmt das Cog ein — analytisch-dekompositional, holistisch-relational, handlungszentriert oder traditionsüberliefernd? |
| `anchoring`      | Welche formale Tradition trägt den Drei-Achsen-Abschluss — Curry-Howard-Lawvere, Automatentheorie, Regelungstheorie, verteilte Protokolle, funktionale Systeme oder institutionelles Design? |
| `e_sense`        | Welcher Sinn von „ausführbar“ gilt — strukturelle Bereitschaft (kanonisch für CVE-E), gegenwärtige Ausführung oder Post-factum-Chronik? |
| `self_reference` | Falls das Cog ein selbstreferenzielles Shape aufweist: Welcher Operator `T_X`, Fixpunkt `Fix(T_X)` und Fixpunktsatz (`Banach` / `Tarski` / `Adamek` / `Custom`) entlädt die Rekursion? |

## 2. `Purpose` — Rolle + K/V/E-Schwellenwerte {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

Ein `Purpose` ist der **Audit-Terminierungsvertrag** des Cogs. Das Feld
`role` ist eine knappe, menschenlesbare Bezeichnung der Rolle des Cogs, und
die drei Schwellenwertfelder geben die minimalen K-/V-/E-Stufen an, die
ausreichen, um das Audit für diese Rolle abzuschließen. Wird `purpose` im
Soft-Modus weggelassen, liefert `purpose_default()` `role: "unspecified"`
mit den Schwellenwerten
`(FullWitness, TypecheckPlusTests, StructurallyReady)`.

### 2.1 Die K-Achse — Constructive {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // expliziter, berechenbarer, erstklassiger Zeuge
    | TypedSchema            // typisiertes Schema mit Parametern reicht aus
    | ReferenceImplBounded;  // begrenzte Referenzimplementierung reicht aus
```

Lesart: Wie *konstruktiv vorhanden* muss das Artefakt für seine Rolle sein?

| K-Schwellenwert | Lesart | Typischer Einsatz |
|---|---|---|
| `FullWitness`            | Ein expliziter, berechenbarer, erstklassiger konstruktiver Zeuge ohne Lücken. | Cogs auf Theorem-Niveau mit formalen Zeugen |
| `TypedSchema`            | Ein Schema mit typisierten Parametern genügt (z. B. eine generische Schnittstelle unter Typbedingungen). | Die meisten produktiven Standardbibliotheks-Cogs |
| `ReferenceImplBounded`   | Eine auf einen deklarierten Bereich begrenzte Referenzimplementierung genügt. | Frühphasen-Cogs oder Cogs mit begrenztem Einsatzbereich |

### 2.2 Die V-Achse — Verifiable {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Lesart: Durch welche Verifikationsschwelle schließt das Audit auf V?

| V-Schwellenwert | Lesart | Typischer Einsatz |
|---|---|---|
| `FullFormalProof`     | Ein Kernel-geprüfter Maschinenbeweis in der gewählten Metatheorie entlädt die Behauptungen des Cogs. | Kryptografische Primitive, Kernel-Korrektheit |
| `TypecheckPlusTests`  | Verums Typprüfer zuzüglich einer benannten Testbatterie mit deklarierter Abdeckung. | Die meisten Standardbibliotheks-Cogs |
| `NamedCertification`  | Bestehen eines benannten externen Audits oder einer Konformitätssuite (wie FIPS oder Common Criteria). | Compliance-relevante Primitive |

### 2.3 Die E-Achse — Executable {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Lesart: In welchem Sinn von Ausführbarkeit (innerhalb des kanonischen
Rahmens `StructuralReadiness`) muss das Cog auf E schließen?

| E-Schwellenwert | Lesart | Typischer Einsatz |
|---|---|---|
| `StructurallyReady`  | In jeder Umgebung der deklarierten Klasse deploybar. | Portable Bibliotheks- und Produktions-Cogs |
| `DeployedInOneEnv`   | Deploybarkeit in einer bestimmten Zielumgebung genügt. | Umgebungsgebundene Dienste und Integrationen |
| `FunctorialOnly`     | Ein Funktor in einer Kategorie genügt; kein eigenständiges Laufzeit-Deployment erforderlich. | Rein mathematische oder metatheoretische Cogs |

### 2.4 Zusammensetzung der drei Schwellenwerte {#2-4-composing-the-three-thresholds}

Zusammen bilden die drei Schwellenwerte ein **(K, V, E)-Tripel**, das das
Audit begrenzt. Ein Cog mit der Deklaration
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`
verpflichtet sich zur stärksten portablen Entladung.

Übliche Kombinationen:

| Cog-Art | Typisches (K, V, E) |
|---|---|
| Produktives Standardbibliotheks-Cog | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Umgebungsgebundener Dienst | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Kryptografisches Primitiv | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Reines Theorie-Cog | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Exploratives Cog | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — Erklärungsstil {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Vier kanonische Substrate. CVE selbst operiert unter
`AnalyticDecompositional`; alternative Substrate sind in ihren jeweiligen
Geltungsbereichen gleichrangig, und die Offenlegung des Substrats ist Teil
der operationalen CVE-Hygiene:

| Substrat | Lesart | Audit-Fokus |
|---|---|---|
| `AnalyticDecompositional` | Artefakt wird in getrennte K-/V-/E-Projektionen zerlegt, deren Urteile sich zusammensetzen. | Typstruktur, Dekompositionsdisziplin (CVE-Standard) |
| `HolisticRelational`      | Artefakt wird als nicht zerlegbarer Knoten in einem Beziehungsnetz bewertet. | Cog-übergreifende Komposition, Beobachter-Übereinstimmung |
| `ActionCentric`           | Die Handlung selbst ist das primäre Objekt (handwerkliche Meisterschaft, Ausführung). | Capability-Disziplin, beobachtbares Laufzeitverhalten |
| `TraditionTransmitting`   | Identität wird durch mehrgenerationale Reproduktion über eine Traditionslinie bewahrt. | Zitationsdisziplin, Linienausrichtung |

Der Standardhelfer:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

Im Strict-Modus löst ein `[T]`-`Lifecycle.Theorem`-Cog ohne deklariertes
`substrate`
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) aus.

## 4. `FormalAnchoring` — beweistheoretische Verankerung {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Sieben Varianten (sechs benannte Traditionen plus eine offene Erweiterung).
Jede benennt das formale Drei-Register-Gefüge, das die K-/V-/E-Closure des
Cogs verankert:

| Verankerung | Drei-Register-Apparat |
|---|---|
| `CurryHowardLawvere`   | Logik ↔ Typen ↔ Kategorien — die kanonische Verankerung für mathematische und softwaretechnische Artefakte |
| `AutomataTheory`       | Grammatiken ↔ Automaten ↔ Sprachen — formale Sprachen und Parser |
| `ControlTheory`        | Zustandsgleichungen ↔ Übertragungsfunktionen ↔ Realisierungen — dynamische Systeme |
| `DistributedProtocols` | Spezifikationen ↔ Ausführungsmodelle ↔ beobachtbare Traces — verteilte Systeme |
| `FunctionalSystems`    | Afferente Synthese ↔ Handlungsprogramm ↔ Ergebnisakzeptor — verhaltens- und kognitionsphysiologische Systeme |
| `InstitutionalDesign`  | Normative Struktur ↔ Entscheidungsverfahren ↔ stabilisierte Praktiken — soziale und Governance-Institutionen |
| `CustomAnchoring(name)`| Benutzerregistrierte Verankerung außerhalb der sechs benannten Traditionen |

Standard:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Verwendet ein `[T]`-`Lifecycle.Theorem`-Cog eine `Foundation` außerhalb der
sechs Profile der CHL-Domäne (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`), ohne `anchoring` zu deklarieren, löst
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
aus (`Error` im Strict-Modus, `Warning` im Soft-Modus). Beachten Sie, dass
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })` die
sechs Unit-Varianten direkt per Serde-Namensauflösung parst.

## 5. `ExecutabilitySense` — was „ausführbar“ bedeutet {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Drei Bedeutungen zur Disambiguierung der CVE-E-Achse (siehe
[CVE — drei Achsen §3.0](../cve/three-axes.md#three-senses)):

| Bedeutung | Lesart |
|---|---|
| `StructuralReadiness`  | Das Artefakt lässt eine funktionsfähige Repräsentation zu, die in einer geeigneten Umgebung deploybar ist. Die **einzige kanonische Bedeutung** von CVE-E. |
| `CurrentExecution`     | Das Artefakt läuft zum Zeitpunkt der Deklaration tatsächlich in Produktion. Stärker als E, aber nicht äquivalent zu struktureller Redeploybarkeit. |
| `PostFactumChronicle`  | Angesammelte Historie vergangener Ausführungen (Material für die Antifragilitäts-Chronik, kein Beleg für CVE-E). |

Der Helfer `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(fixiert durch `executability_sense_canonical_unique()`) liefert
ausschließlich für `StructuralReadiness` den Wert `true`.

## 6. `SelfReferenceWitness` — Fixpunkt-Entladung {#6-selfreferencewitness-fixed-point-discharge}

Zeigt die `ModuleShape` eines Cogs ein selbstreferenzielles Muster — sein
eigener Modulpfad erscheint in `composes_with` oder als Capability-Ziel in
`exposes` oder `requires` —, muss das Cog einen `SelfReferenceWitness`
deklarieren, der den Operator `T_X`, den Fixpunkt `Fix(T_X)` und die
Fixpunktsatz-Klasse benennt, die die Rekursion entladen:

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Drei Unterklassifikatoren kodieren das universelle Eigenschafts-Tripel
`(category, endomorphism_class, theorem)`:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

`core.architecture.types` stellt vier Smart-Konstruktoren bereit, die
`verum_kernel::arch::FixpointClass` spiegeln:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

Innerhalb von `@arch_module(declarations: ShapeDeclarations { self_reference: ... })`
akzeptiert `verum_kernel::arch_parse::parse_fixpoint_class` diese vier
Smart-Konstruktor-Aufrufe (beispielsweise `fixpoint_class: fixpoint_class_banach()`).

### 6.1 Die drei kanonischen Sätze {#6-1-the-three-canonical-theorems}

| Kategorie | Endomorphismus | Satz | Smart-Konstruktor | Wann verwenden |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Kontrahierender Endomorphismus in einem metrischen Raum (eindeutiger konvergierender Fixpunkt) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Monotoner Operator auf einem vollständigen Verband (kleinster / größter Fixpunkt) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Stetiger Endofunktor auf einer kovollständigen Kategorie (Initialalgebra-Fixpunkt) |

Für benutzerdefinierte Fixpunktsätze
(`fixpoint_class_custom_fixpoint("...")`) koppeln Sie das Zitat mit
`@framework(...)`, sodass `verum audit --framework-axioms` die zitierte
Grundlage aufzählt. (Beachten Sie, dass
`check_self_reference_without_operator` selbst nur
`d.self_reference.is_some()` prüft, wenn `ctx.self_module_path`
nicht-leer ist — es inspiziert weder den Lifecycle des Operator-Cogs noch
gleicht es `@framework(...)` automatisch ab.)

### 6.2 Nicht-selbstreferenzielle Cogs {#6-2-non-self-referential-cogs}

Nicht-selbstreferenzielle Cogs belassen `self_reference: Maybe.None`. In
`verum_kernel::arch_anti_pattern` löst
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
(`Error` im Strict-Modus, `Warning` im Soft-Modus) immer dann aus, wenn
`ctx.self_module_path` nicht-leer ist und in `composes_with` oder als
Capability-Ziel in `exposes` / `requires` auftritt, während
`self_reference` gleich `Maybe.None` ist. (`ctx.self_module_path` wird
durch Kernel-Tests und `arch_probe` abgedeckt; es wird von `phase_ats_v`,
`verum arch check` und `verum audit --arch-corpus` noch nicht befüllt.)

## 7. `CveAxisMode` — achsenbezogenes Präsenzflag {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` modelliert die drei Bewertungen pro Achse über den
3³ = 27-zelligen Konfigurationsraum `CveAxisMode³`. Der totale
27-Zweig-Helfer `seven_configurations_closure_witness(c, v, e) -> Text`
(fixiert durch `seven_configurations_closure_exhaustive()`) bildet jede
Zelle auf ihre kanonische produktive CVE-Glyphe ab (`"[T]"`, `"[D]"`,
`"[C]"`, `"[P]"`, `"[H]"` oder `"[I]"`; `"[✗]"` Retracted ist ein
Rückzugs-Metazustand außerhalb von `CveAxisMode³`).

## 8. `CveClosure` — der Dualform-Record {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Das Entladungs-Tripel für die drei CVE-Achsen:

| Feld | Trägt |
|---|---|
| `constructive`          | Funktions- oder Konstruktorpfad, der den konstruktiven Zeugen erzeugt |
| `verifiable_strategy`   | Strategie aus der strikt geordneten neunstufigen `VerifyStrategy`-Leiter: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Ausführbarer Einstiegspunkt oder Build-/Audit-Befehl, der den Zeugen demonstriert |

Innerhalb von `@arch_module(...)` akzeptiert
`verum_kernel::arch_parse::parse_arch_module` sowohl die Record-Schreibweise
`cve_closure: CveClosure { ... }` als auch die drei flachen Felder
`cve_closure_C`, `cve_closure_V_strategy` und `cve_closure_E`. Die Helfer
`cve_closure_degree(cve) -> Int` (0..=3) und
`cve_closure_is_fully_closed(cve) -> Bool` inspizieren die Vollständigkeit
der Closure direkt. Siehe
[graduelle Verifikation](../../verification/gradual-verification.md) für
die Semantik der Verifikationsleiter.

## 9. CVE lesen und schreiben — vollständiges Beispiel {#9-reading-and-writing-cve-full-example}

Ein Registry-Handler-Cog, das sowohl `cve_closure` als auch vollständige
`ShapeDeclarations` deklariert:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Lesart der Deklaration:

- Das Cog trägt eine vollständige `cve_closure` (`constructive`,
  `verifiable_strategy`, `executable`) und erfüllt damit `AP-010` sowie die
  strikten Parse-Anforderungen.
- Sein `purpose` verpflichtet sich auf die Schwellenwerte
  `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` und erfüllt `AP-037`.
- Sein `substrate` ist `ActionCentric` und erfüllt `AP-038`.
- Sein `anchoring` ist `DistributedProtocols` und benennt die
  Protokoll-Trace-Verifikationsdisziplin.
- Sein `e_sense` ist das kanonische `StructuralReadiness`.
- Sein `self_reference`-Zeuge benennt Operator-Cog, Fixpunkt-Cog und
  `fixpoint_class_banach()` und erfüllt `AP-040` (`d.self_reference.is_some()`).

## 10. Stabile Diagnose-Tags und Helfer {#10-stable-diagnostic-tags-and-helpers}

Jedes CVE-Primitiv liefert reine Daten-Tag- und Konstruktor-Helfer in
`core.architecture.types` (auf Kernel-Seite gespiegelt in
`verum_kernel::arch`):

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Jeder Tag-String wird über den
[seitenübergreifenden Pin](../cross-side-pin.md) auf Übereinstimmung beider
Seiten pin-getestet.

## 11. Standardwerte — was passiert, wenn CVE weggelassen wird {#11-defaults-what-happens-when-cve-is-omitted}

Ein Cog, das `@arch_module(...)` ohne Feld `declarations:` deklariert,
erhält `declarations: Maybe.None`. Zur Audit-Zeit gelten folgende
Standardwerte und Strict-Modus-Regeln:

| Feld | Standard bei Auslassung | Verhalten im Strict-Modus / bei Prüfungen |
|---|---|---|
| `purpose`        | `Maybe.None` (Fallback `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` ohne `purpose` löst `AP-037 BoundlessAudit` (`Error`) aus |
| `substrate`      | `Maybe.None` (Standard `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` ohne `substrate` löst `AP-038 ImplicitSubstrate` (`Error`) aus |
| `anchoring`      | `Maybe.None` (Standard `CurryHowardLawvere`) | `Lifecycle.Theorem` unter einer Nicht-CHL-Foundation ohne `anchoring` löst `AP-039 AnchoringOverextension` aus (`Error` im Strict-, `Warning` im Soft-Modus); beachten Sie, dass `parse_foundation` derzeit nur die 6 CHL-Foundations akzeptiert, sodass `AP-039` programmatisch ausgeübt wird |
| `e_sense`        | `Maybe.None` (kanonischer Standard `StructuralReadiness`) | Nicht-kanonische Bedeutungen werden über `executability_sense_is_canonical_e` von CVE-E unterschieden |
| `self_reference` | `Maybe.None` (nicht selbstreferenziell) | Selbstreferenzielles Shape ohne Zeugen löst `AP-040 SelfReferenceWithoutOperator` aus (`Error` im Strict-, `Warning` im Soft-Modus), wenn `ctx.self_module_path` übergeben wird (noch nicht in Compiler/CLI verdrahtet) |

## 12. Selbstanwendung — die CVE-Maschinerie typisiert sich selbst {#12-self-application-the-cve-machinery-types-itself}

Wie jedes ATS-V-Primitiv typisiert sich auch die CVE-Maschinerie selbst:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
deklariert `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — das Cog, das
`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`, `ExecutabilitySense`,
`SelfReferenceWitness` und `ShapeDeclarations` definiert, wird selbst von
demselben architektonischen Typprüfer geprüft.

Siehe [Selbstanwendung](../self-application.md) dafür, wie ATS-V seine
eigene Implementierung annotiert.

## 13. Querverweise {#13-cross-reference}

- [CVE — Sieben-Symbol-Lifecycle-Taxonomie](../cve/seven-symbols.md)
- [CVE — Sieben-Schichten-Audit-Protokoll](../cve/seven-layers.md)
- [CVE — sieben Konfigurationen](../cve/seven-configurations.md)
- [CVE — Drei-Achsen-Closure](../cve/three-axes.md)
- [Artikulationshygiene — Vertiefung zu `FixpointClass`](../cve/articulation-hygiene.md)
- [Chronik architektonischer Revisionen](../cve/architectural-revisions.md)
- [Audit-Protokoll — Terminierung und Gates](../audit-protocol.md)
- [Selbstanwendung](../self-application.md)
- [Seitenübergreifende Pin-Tests](../cross-side-pin.md)
