---
sidebar_position: 9
title: "CVE — Konstruktive / Verifizierbare / Ausführbare Primitive"
description: "Die CVE-Seite von ATS-V: Purpose-Deklarationen mit K/V/E-Schwellenwerten, der Träger ShapeDeclarations, die Klassifikatoren CognitiveSubstrate / FormalAnchoring / ExecutabilitySense sowie SelfReferenceWitness mit FixpointClass. Jeder Wert, den ein Cog unter `declarations: ShapeDeclarations { ... }` ablegen kann."
slug: "/de/docs/architecture-types/primitives/cve"
locale: "de"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "df0aba5500f1e070"
---

# CVE — Konstruktive / Verifizierbare / Ausführbare Primitive {#cve-constructive-verifiable-executable-primitives}

Die acht Cog-bezogenen Primitive von ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) beschreiben, **was ein Cog tut**. Die auf dieser
Seite beschriebenen **CVE-Primitive** beschreiben, **wie das Cog seine
Entlastung bezeugt** — was es als konstruktiv *vorhanden*, was es als
verifizierbar *geprüft* und was es als ausführbar *demonstrierbar*
beansprucht.

Die CVE-Maschinerie verwandelt architektonische Absicht in eine
prüfbare Verpflichtung. Ein Cog, das `lifecycle: Theorem("v1.0")`
deklariert, erhebt einen Anspruch; sein `Purpose` zusammen mit seinen
`ShapeDeclarations` halten genau fest, welcher Schwellenwert der
K-/V-/E-Entlastung diesen Anspruch trägt.

Diese Seite ist der **Primitive-Einstiegspunkt** für CVE — jede
Variante, jeder Smart-Konstruktor, jede Schwellenwertleiter. Für die
tiefere Konzeption (die Sieben-Symbol-Taxonomie des Lifecycles, das
siebenstufige Audit-Protokoll, der dreiachsige CVE-Abschluss) siehe das
Unterverzeichnis [`cve/`](../cve/overview.md).

## 1. Der Träger — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Jede `@arch_module(...)`-Deklaration darf ein Top-Level-Feld
`declarations: ShapeDeclarations { ... }` enthalten. Der
Träger-Record:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Alle fünf Felder haben den Typ `Maybe<...>` — jede CVE-Deklaration
ist **optional**. Cogs in frühen Lifecycle-Stufen (Hypothesis,
Postulate) müssen keines davon deklarieren; Cogs auf Theorem-Niveau
deklarieren typischerweise mindestens `purpose` und `substrate`. Das
Audit-Gate wertet fehlende Deklarationen als Herabstufungssignal auf
der K-Achse (kein `purpose` → K-Achse fällt standardmäßig auf
`ReferenceImplBounded`).

Fünf Felder, fünf verschiedene Belange:

| Feld | Frage, die es beantwortet |
|---|---|
| `purpose`        | Welche Rolle hat dieses Cog, und auf welche minimalen K/V/E-Schwellenwerte verpflichtet es sich? |
| `substrate`      | Welchen kognitiven Erklärungsstil nimmt das Cog an — analytisch / relational / handlungszentriert / traditionsvermittelnd? |
| `anchoring`      | Welcher formale mathematische Apparat trägt die Beweise — Curry-Howard? Automaten? Regelungstheorie? Verteilte Protokolle? |
| `e_sense`        | Welcher Sinn von „ausführbar“ greift — strukturell bereit, aktuell ausgeführt oder im Nachhinein chroniziert? |
| `self_reference` | Falls das Cog selbstreferenziell ist: Welcher Fixpunktoperator benennt den Abschluss, und welcher kanonische Fixpunktsatz (Banach / Tarski / Adámek) entlastet ihn? |

## 2. `Purpose` — Rolle + K/V/E-Schwellenwerte {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

Ein `Purpose` ist der **deklarative Vertrag** des Cogs mit dem
Audit-Gate. Das Feld `role` ist menschliche Prosa („OCSP client
end-to-end: request encode + HTTP fetch + signature verify + freshness
check“), und die drei Schwellenwertfelder besagen: „Das Audit-Gate
darf davon ausgehen, dass dieses Cog mindestens diese K/V/E-Niveaus
einhält.“

### 2.1 Die K-Achse — Konstruktiv {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // explizites konstruktives Beweisartefakt
    | TypedSchema            // typisierte Oberfläche, Beweis aber ausgelagert
    | ReferenceImplBounded;  // Referenzimplementierung dient als Zeuge
```

Lesart: Wie *konstruktiv präsent* ist das Artefakt?

| K-Schwellenwert | Lesart | Typische Verwendung |
|---|---|---|
| `FullWitness`            | Ein vollständiger konstruktiver Beweis oder ein ausführbarer Zeuge wird mit dem Cog ausgeliefert. | Cogs auf Theorem-Niveau mit formalen Beweisen |
| `TypedSchema`            | Die Schnittstelle ist vollständig typisiert, aber der konstruktive Beweis liegt außerhalb des Cogs (z. B. in einem Schwesterartefakt unter `verification/`). | Die meisten Produktiv-Cogs der Standardbibliothek |
| `ReferenceImplBounded`   | Eine (möglicherweise partielle) Referenzimplementierung dient als Zeuge; abweichende Implementierungen können existieren. | Cogs in frühen Phasen, explorative Arbeit |

### 2.2 Die V-Achse — Verifizierbar {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Lesart: Durch welches Mittel ist das Cog *verifizierbar*?

| V-Schwellenwert | Lesart | Typische Verwendung |
|---|---|---|
| `FullFormalProof`     | Ein maschinengeprüftes Beweisartefakt (Lean / Coq / Isabelle) entlastet die Ansprüche des Cogs. | Kryptographische Primitive, Kernel-Korrektheit |
| `TypecheckPlusTests`  | Verums Typprüfer zusammen mit der Test-Suite bilden die Verifikationsautorität. | Die meisten Cogs der Standardbibliothek |
| `NamedCertification`  | Eine externe Zertifizierungsstelle hat das Cog auditiert (FIPS, Common Criteria). | Compliance-taugliche Primitive |

### 2.3 Die E-Achse — Ausführbar {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Lesart: In welchem Sinne ist das Cog *ausführbar*?

| E-Schwellenwert | Lesart | Typische Verwendung |
|---|---|---|
| `StructurallyReady`  | Das Cog kompiliert sauber und seine Typen lösen auf, es wurde aber noch nicht produktiv eingesetzt. | Neue Cogs, Bibliothekscode |
| `DeployedInOneEnv`   | Das Cog wurde in mindestens einer Produktivumgebung ausgerollt. | Praxiserprobter Produktivcode |
| `FunctorialOnly`     | Das Cog existiert nur als kategorialer Funktor; es wird keine Ausführungssemantik beansprucht. | Reine Theorie-Cogs in `verification/` |

### 2.4 Komposition der drei Schwellenwerte {#2-4-composing-the-three-thresholds}

Die drei Schwellenwerte bilden gemeinsam ein **(K, V, E)-Tripel**,
das das Audit-Gate mit dem tatsächlichen Entlastungszustand des Cogs
vergleicht. Ein Cog, das
`Purpose { k_min: FullWitness, v_min: FullFormalProof, e_min: DeployedInOneEnv }`
deklariert, verpflichtet sich auf die stärkste Entlastung — das
Audit-Gate beanstandet es, sobald die tatsächliche Entlastung auch nur
einen einzigen Schwellenwert unterschreitet.

Konventionelle Kombinationen:

| Cog-Art | Typisches (K, V, E) |
|---|---|
| Produktiv-Cog der Stdlib | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Praxiserprobte Stdlib  | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Kryptographisches Primitiv | `(FullWitness, FullFormalProof, DeployedInOneEnv)` |
| Reines Theorie-Cog       | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Exploratives Cog       | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — Erklärungsstil {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Vier kanonische Substrate. Dies ist keine subjektive Philosophie — es
ist ein *Konsumhinweis* für das Audit-Bundle und die IDE: Ein Cog, das
`substrate: ActionCentric` deklariert, bittet den Prüfer, sich auf sein
beobachtbares Verhalten statt auf seine interne Ontologie zu
konzentrieren; ein Cog, das `substrate: AnalyticDecompositional`
deklariert, bittet um eine strukturelle Prüfung seiner Teile.

| Substrat | Lesart | Audit-Fokus |
|---|---|---|
| `AnalyticDecompositional` | „Verstehe dies durch Zerlegung in seine Teile.“ | Typstruktur, Zerlegungsdisziplin |
| `HolisticRelational`      | „Verstehe dies durch Lesen der Beziehungen zwischen Elementen.“ | Cog-übergreifende Komposition, Beobachter-Übereinstimmung |
| `ActionCentric`           | „Verstehe dies durch das, was es tut.“ | Capability-Disziplin, Laufzeitverhalten |
| `TraditionTransmitting`   | „Verstehe dies durch Lesen dessen, was es zitiert.“ | Zitationsdisziplin, Framework-Ausrichtung |

Die Standard-Hilfsfunktion:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

…spiegelt Verums Ausrichtung auf ein zerlegungsorientiertes Lesen der
typisierten Oberfläche wider.

## 4. `FormalAnchoring` — beweistheoretische Fundierung {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | ProcessAlgebra
    | CustomAnchoring(Text);
```

Sieben kanonische Verankerungen. Jede benennt den formalen Apparat,
auf dem die Verifikationsansprüche des Cogs beruhen. Der Prüfer nutzt
dies, um die passende Beweisprüfungsdisziplin zu wählen.

| Verankerung | Apparat |
|---|---|
| `CurryHowardLawvere`  | Curry-Howard-Korrespondenz + Lawvere-Universalien — das kanonische Verum-Substrat |
| `AutomataTheory`      | Endliche Automaten / Kellerautomaten / Turingmaschinen |
| `ControlTheory`       | Stabilität, Steuerbarkeit, Beobachtbarkeit |
| `DistributedProtocols` | Quorum, Konsens, totale Ordnung, byzantinische Fehlertoleranz |
| `FunctionalSystems`   | Lambda-Kalkül, Typtheorie, Monadentheorie |
| `ProcessAlgebra`      | π-Kalkül, CSP, CCS — nebenläufigkeitszentriert |
| `CustomAnchoring(...)`| Ausweg mit Zitation |

Standardwert:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

## 5. `ExecutabilitySense` — was „ausführbar“ bedeutet {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Drei Bedeutungsarten. Dies ist ein feinkörnigeres Gegenstück zum
E-Schwellenwert aus `Purpose`: Der Schwellenwert sagt „mindestens
`DeployedInOneEnv`“; der `ExecutabilitySense` sagt „und die Art, wie
dieses Cog *ausführbar* meint, ist …“.

| Sinn | Lesart |
|---|---|
| `StructuralReadiness`  | Das Cog ist *strukturell* bereit zur Ausführung — Typen lösen auf, Abhängigkeiten sind erfüllt. Der kanonische Standardwert. |
| `CurrentExecution`     | Das Cog *wird zum Zeitpunkt der Deklaration aktuell* in der Produktion ausgeführt. |
| `PostFactumChronicle`  | Das Cog *wurde in der Vergangenheit ausgeführt*; die aktuelle Deklaration ist eine Chronik dieses früheren Laufs. |

Die Hilfsfunktion `executability_sense_is_canonical_e(s) -> Bool` gibt
nur für `StructuralReadiness` `true` zurück — der Kernel behandelt die
kanonische E-Achse als *strukturelle Bereitschaft* statt als
Laufzeitpräsenz. Eine `CurrentExecution`-Behauptung ist nur schwach
prüfbar (eine Momentaufnahme von `verum run` zu einem Zeitpunkt), und
`PostFactumChronicle` ist rein deskriptiv.

## 6. `SelfReferenceWitness` — Fixpunkt-Entlastung {#6-selfreferencewitness-fixed-point-discharge}

Wenn ein Cog in seiner funktionalen Verpflichtung *auf sich selbst
verweist* (die Registry, die die Registry veröffentlicht; das
Audit-Bundle, das das Audit-Bundle auditiert), muss das Cog den
Fixpunktoperator und das kanonische Theorem deklarieren, das die
Rekursion entlastet. Der Zeuge:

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

Drei Unterklassifikatoren — das Tripel der universellen Eigenschaft
jedes Fixpunktsatzes:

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

### 6.1 Die drei kanonischen Theoreme {#6-1-the-three-canonical-theorems}

| Kategorie | Endomorphismus | Theorem | Wann verwenden |
|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | Die Rekursion ist eine Kontraktion in einer Metrik (die meisten technischen Rekursionen: jede Iteration konvergiert) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | Die Rekursion ist monoton in einer Verbandsordnung (logikartige Rekursionen: kleinster / größter Fixpunkt) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | Die Rekursion ist ein stetiger Funktor auf einer kovollständigen Kategorie (algebraische Datentypen als initiale Algebren) |

Wenn ein Cog `self_reference: Some(witness)` ausliefert, verifiziert
das Audit-Gate, dass das benannte Theorem tatsächlich auf den
benannten Operator anwendbar ist. Beispielsweise sollte der
Selbstveröffentlichungs-Abschluss der Registry
(„`registry.publish(registry-cog)` baut `registry-cog` neu“)
`FixpointClass { CompleteMetricSpace, Contracting, Banach }`
deklarieren, da Semver-Monotonie jede Neuveröffentlichung zu einer
Kontraktion macht — Versionen wachsen nur vorwärts.

### 6.2 Nicht-selbstreferenzielle Cogs {#6-2-non-self-referential-cogs}

Nicht-selbstreferenzielle Cogs belassen `self_reference: None`. Dies
ist der Normalfall. Das Anti-Pattern AP-040
`SelfReferenceWithoutOperator` greift, wenn ein Cog *implizit* auf
sich selbst verweist (`composes_with` erreicht sich selbst transitiv
oder erfasst seine eigene Veröffentlichungsoberfläche), ohne den
Zeugen anzugeben.

## 7. `CveAxisMode` — achsenspezifisches Präsenzflag {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

Wird in der Ausgabe des Audit-Bundles verwendet, um den
Entlastungsstatus pro Cog zusammenzufassen: Jede der Achsen K / V / E
wird als positiv entlastet, partiell entlastet oder abwesend gemeldet.
Das Audit-Gate liest drei `CveAxisMode`-Werte pro Cog ein und wendet
die Schwellenwertleiter aus dem deklarierten `Purpose` des Cogs an.

## 8. `CveClosure` — der Dualform-Record {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Die Entlastungsform für die drei CVE-Achsen. Jedes Feld trägt die
Zitation, die diese Achse stützt:

| Feld | Trägt |
|---|---|
| `constructive`          | Zitation des konstruktiven Zeugen (z. B. Pfad zum Beweisartefakt) |
| `verifiable_strategy`   | Verweis auf die `VerifyStrategy`-Variante, die V entlastet (eine von neun: `BasicTypecheck`, `RefinementTypecheck`, `SmtBacked`, `KernelDischarge`, `MetaProgrammatic`, `RuntimeContract`, `ExternalProver`, `ManualReview`, `NoProof`) |
| `executable`            | Zitation des Laufzeitartefakts (Deployment-URL, Binär-Hash, Replay-Protokoll) |

Das Feld `verifiable_strategy: Maybe<VerifyStrategy>` ist die Brücke zu
Verums bestehender neunstufiger Verifikationsleiter — siehe
[Audit-Protokoll](../audit-protocol.md) §3.

## 9. CVE lesen und schreiben — vollständiges Beispiel {#9-reading-and-writing-cve-full-example}

Ein Registry-Handler-Cog, das Pakete veröffentlicht:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    declarations:  ShapeDeclarations {
        purpose: Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway".to_text(),
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Some(ExecutabilitySense.CurrentExecution),
        self_reference: Some(SelfReferenceWitness {
            operator:    "registry.publish(registry-cog)".to_text(),
            fixed_point: "the registry republishing itself".to_text(),
            fixpoint_class: FixpointClass {
                category:           FixpointCategory.CompleteMetricSpace,
                endomorphism_class: EndomorphismClass.Contracting,
                theorem:            FixpointTheorem.Banach,
            },
        }),
    },
    exposes:       [...],
    requires:      [...],
)
module verum_registry.http.handlers.publish;
```

Lesen der Deklaration:

- Die Rolle des Cogs ist „publish-flow handler“; es verpflichtet sich
  auf die Schwellenwerte
  `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)`.
- Sein Substrat ist `ActionCentric` — die Prüfung konzentriert sich
  darauf, was es tut, nicht auf seine internen Typen.
- Seine Verankerung ist `DistributedProtocols` — Beweise stützen sich
  auf Sigstore-/OIDC-Protokollgarantien, nicht auf Curry-Howard.
- Sein E-Sinn ist `CurrentExecution` — das Cog läuft zum Zeitpunkt
  der Deklaration produktiv.
- Sein Selbstreferenz-Zeuge ist der Abschluss
  „Registry veröffentlicht Registry“, entlastet durch Banach, da
  Semver-Monotonie den Operator kontrahierend macht.

## 10. Stabile Diagnosetags {#10-stable-diagnostic-tags}

Jedes CVE-Primitiv liefert eine `_tag`-Hilfsfunktion für die Ausgabe im
Audit-Bundle:

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn cognitive_substrate_tag(s: CognitiveSubstrate)   -> Text;
public fn formal_anchoring_tag(a: FormalAnchoring)         -> Text;
public fn cve_threshold_k_tag(t: CveThresholdK)            -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV)            -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE)            -> Text;
public fn cve_axis_mode_tag(m: CveAxisMode)                -> Text;
public fn fixpoint_category_tag(f: FixpointCategory)       -> Text;
public fn endomorphism_class_tag(e: EndomorphismClass)     -> Text;
public fn fixpoint_theorem_tag(t: FixpointTheorem)         -> Text;
public fn fixpoint_class_tag(f: FixpointClass)             -> Text;
```

Jeder Tag ist über Verum-Versionen hinweg stabil und über
[`cross-side-pin`](../cross-side-pin.md) pin-getestet. Das
Audit-Bundle-JSON verwendet diese Tags direkt — das Hinzufügen einer
neuen Variante erfordert die gleichzeitige Aktualisierung der
Tag-Funktion.

## 11. Standardwerte — was geschieht, wenn CVE weggelassen wird {#11-defaults-what-happens-when-cve-is-omitted}

Ein Cog, das `@arch_module(...)` ganz ohne `declarations:`-Feld
deklariert, erhält:

| Feld | Standardwert |
|---|---|
| `purpose`        | `None` (Audit-Gate: K-Achse = Untergrenze `ReferenceImplBounded`) |
| `substrate`      | `None` (wird zur Audit-Zeit als Standard `AnalyticDecompositional` ausgegeben) |
| `anchoring`      | `None` (wird zur Audit-Zeit als Standard `CurryHowardLawvere` ausgegeben) |
| `e_sense`        | `None` (wird zur Audit-Zeit als Standard `StructuralReadiness` ausgegeben) |
| `self_reference` | `None` (Audit-Gate: AP-040 greift nur, wenn implizite Selbstreferenz erkannt wird) |

Das bedeutet, dass eine minimale
`@arch_module(lifecycle: Theorem("v0.1"))`-Deklaration auditierbar,
aber konservativ ist — jede CVE-Achse fällt auf ihren schwächsten
Standardwert zurück. Cogs, die eine stärkere Entlastung wünschen,
müssen sich durch explizite Deklaration der Felder dafür entscheiden.

## 12. Selbstanwendung — die CVE-Maschinerie typisiert sich selbst {#12-self-application-the-cve-machinery-types-itself}

Wie jedes ATS-V-Primitiv typisiert sich die CVE-Maschinerie selbst:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
deklariert `@arch_module(foundation: ZfcTwoInacc, stratum: LFnd,
lifecycle: Theorem("v0.1"))` — das Cog, das `Purpose` definiert,
*hat* einen eigenen `Purpose`; das Cog, das `CognitiveSubstrate`
definiert, deklariert sein eigenes Substrat. Die Zeugendisziplin ist
dieselbe Maschinerie, mit der sie verifiziert wird.

Siehe [Selbstanwendung](../self-application.md) für das
Framework rekursiver Operatoren, das dem Verifier erlaubt, sich
selbst zu verifizieren.

## 13. Querverweise {#13-cross-reference}

- [CVE-Sieben-Symbol-Taxonomie des Lifecycles](../cve/seven-symbols.md)
- [CVE-siebenstufiges Audit-Protokoll](../cve/seven-layers.md)
- [CVE-sieben Konfigurationen](../cve/seven-configurations.md)
- [CVE-dreiachsiger Abschluss](../cve/three-axes.md)
- [Artikulationshygiene — Vertiefung zu `FixpointClass`](../cve/articulation-hygiene.md)
- [Chronik architektonischer Revisionen](../cve/architectural-revisions.md)
- [Audit-Protokoll — Verifikationsleiter der V-Achse](../audit-protocol.md)
- [Selbstanwendung](../self-application.md)
- [Cross-Side-Pin-Tests](../cross-side-pin.md)
