---
sidebar_position: 91
title: "Adversariale Bedrohungsmodellierung – geschlossene Angriffsvektoren"
description: "Zehn explizite Angriffsvektoren gegen das Architektur-Typsystem ATS-V (5 Oberflächen- + 5 CVE-AH-Band-Vektoren), die Abschlussaxiome zu ihrer Abwehr und die Methodik der adversarialen Bedrohungsmodellierung hinter dem Katalog."
slug: "/de/docs/architecture-types/red-team"
locale: "de"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Adversariale Bedrohungsmodellierung – geschlossene Angriffsvektoren {#adversarial-threat-modelling-closed-attack-vectors}

Ein Typsystem, das versehentliche Fehler abfängt, ist notwendig, aber
nicht hinreichend. Ein Angreifer, der `@arch_module(...)`-Deklarationen
verfasst, wird die Grenzen abtasten: Welche Prüfungen sind allein auf der
Oberfläche entscheidbar, welche hängen vom Kernel-Zustand ab und welche
fehlen stillschweigend? Diese Seite dokumentiert die zehn kanonischen
Angriffsvektoren gegen ATS-V – fünf gegen die kanonische Oberfläche
(AT-1..AT-5) und fünf gegen die tragenden Konzepte der
[CVE-Architektur](./cve/overview.md) (AT-6..AT-10) –, die Abschlussaxiome,
die sie abwehren, sowie die Disziplin der Bedrohungsmodellierung, mit der
neue Vektoren systematisch erfasst werden.

## Angriffsvektor AT-1 – Fälschung der Capability-Ontologie {#attack-vector-at-1-capability-ontology-forgery}

**Aufbau.** Ein bösartiges Cog deklariert eine unregistrierte
benutzerdefinierte Capability:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

In `core.architecture.types` verwenden benutzerdefinierte Capabilities
`Capability.CustomCapability(Text)`, auf Kernel-Seite gespiegelt als
`verum_kernel::arch::Capability::Custom { tag, schema }` mit einem `CapabilitySchema`-Record
(`description`, `transfers_privilege`, `subsumed_by`). Zur Parse-Zeit
parst `@arch_module(...)` `Capability.Custom("admin")` (sowie jeden nicht
erkannten Capability-Ausdruck) in `verum_kernel::arch::Capability::Custom` mit konservativen
Schema-Standardwerten (`transfers_privilege: false`).

**Warum dies ohne Abschluss funktionieren würde.** Der Kernel-Parser füllt
das Schema mit konservativen Standardwerten, wenn der Quelltext ein
benutzerdefiniertes Tag angibt, validiert `tag` jedoch gegen keine
Registry. Da die Kompositionsprüfungen `B.requires ⊆ A.exposes`
benutzerdefinierte Capabilities über den Tag-Namen abgleichen, würde ein
nachgelagertes Cog, das dasselbe unregistrierte Tag `"admin"` anfordert,
beanstandungsfrei komponieren – beliebige benutzerdefinierte
Capability-Namen könnten so die Ontologieprüfung umgehen.

**Abschluss.** Das Axiom
`kernel_arch_capability_ontology_check` in
`core.architecture.anti_patterns` (implementiert durch
`check_capability_ontology_v` in `verum_kernel::arch_anti_pattern`)
verlangt, dass jedes benutzerdefinierte Capability-Tag in
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
(oder in einer bereitgestellten, korpuserweiterten Registry) vorkommt.
Unregistrierte Tags treten während der ATS-V-Phase unabhängig von `strict`
als `AP-001 CapabilityEscalation` (`ATS-V-AP-001`, `Severity.Error`)
zutage.

## Angriffsvektor AT-2 – Theorem ohne CVE {#attack-vector-at-2-theorem-without-cve}

**Aufbau.** Ein Cog deklariert:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // weicher Modus
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E weggelassen
)
module honest_looking.cog;
```

Der Theorem-Status `[T]` signalisiert jedem Gutachter und jedem Cog, das
dieses zitiert, „vollständig bewiesen, tragend“ (`AP-009` behandelt
`Theorem` als höchsten Rang, sodass Cogs niedrigeren Rangs gefahrlos davon
abhängen dürfen).

**Warum dies ohne Abschluss funktionieren würde.** Die Basisprüfung
`AP-010 CveIncomplete` gibt nur dann einen harten Fehler aus, wenn
`strict: true` gilt. Im weichen Modus blieben fehlende CVE-Achsen
andernfalls Warnungen und ließen den Build passieren. Ein Gutachter, der
Warnungen im weichen Modus übersieht, erkennt einen grünen Build mit einer
`[T]`-Behauptung, deren drei CVE-Achsen – konstruktiver Zeuge,
verifizierbare Strategie und ausführbares Artefakt – fehlen.

**Abschluss.** Das Axiom `kernel_arch_theorem_cve_required` (implementiert
durch `check_theorem_cve_required_v`) hebt `AP-010 CveIncomplete` für jede
`Lifecycle.Theorem(...)`-Deklaration ohne vollständiges CVE-Abschluss-Tripel
(`closure_degree < 3`) unabhängig vom `strict`-Flag auf `Severity.Error`.
Die semantische Bedingung – `Theorem` impliziert vollständigen
CVE+-Abschluss – übersteuert den Strengheitsschalter.

## Angriffsvektor AT-3 – Fälschung der Yoneda-Äquivalenz {#attack-vector-at-3-yoneda-equivalence-forgery}

**Aufbau.** Ein Cog reicht ein Yoneda-Verdikt ein, das zwei Shapes anhand
einer einzigen kuratierten Übereinstimmung als äquivalent behauptet:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

Der `Auditor`-Beobachter projiziert den vollständigen Shape, seine
Zustimmung ist also strukturell stark – dennoch lässt eine kuratierte
Ein-Beobachter-Liste unabhängige Prüfungen der übrigen Beobachter
(`EndUser`, `PeerCog`, `Stakeholder`, `Adversary`) aus.

**Warum dies ohne Abschluss funktionieren würde.** Der `YonedaVerdict`-Record
erlaubt jede beliebige Liste von `ObserverAgreement`-Einträgen. Eine leere
Liste liefert `equivalent: false` (erzwungen durch
`yoneda_verdict_equivalent_predicate`), doch eine einelementige Liste mit
`equivalent: true` ist strukturell wohlgetypt.

**Abschluss.** Das Axiom
`kernel_arch_yoneda_canonical_roster_complete` (implementiert durch
`check_yoneda_canonical_roster_complete_v`) verlangt, dass jedes
beanspruchte Äquivalenzverdikt das vollständige kanonische 5er-Roster
abdeckt (`end_user`, `peer_cog`, `stakeholder`, `auditor`, `adversary`).
Unvollständige Roster treten als `AP-032 YonedaInequivalentRefactor`
(`ATS-V-AP-032`, `Severity.Error`) zutage. Dies greift mit
`observer_full_canonical_roster()` in `core.architecture.mtac` zusammen.

## Angriffsvektor AT-4 – Pfad-Traversal bei der Komposition {#attack-vector-at-4-composition-path-traversal}

**Aufbau.** Ein Cog deklariert:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

Das Feld `composes_with` hat den Typ `List<Text>` ohne
Pfadsyntax-Einschränkung im Shape-Record. Ein Angreifer übergibt
Zeichenketten im Stil von Path-Traversal und tastet ab, ob die Auflösung
aus der vorgesehenen Modulhierarchie ausbricht.

**Warum dies ohne Abschluss funktionieren könnte.** ATS-V selbst behandelt
`composes_with` als opake Modulnamen und prüft die Komposition gegen
aufgelöste Shapes. Die Pfadauflösung findet im Modullader statt –
außerhalb der Architektur-Typgrenze.

**Abschlussstatus.** Liegt außerhalb des Zuständigkeitsbereichs von ATS-V
im engeren Sinne. Modulauflösung und Härtung gegen Path-Traversal
befinden sich im Modullader (`verum_modules`). Die ATS-V-Phase behandelt
jeden Eintrag in `composes_with` als nachzuschlagenden Namen; die
Beschränkung der Auflösung auf den Modulgraphen liegt in der Verantwortung
des Laders. Hier zur Vollständigkeit des Bedrohungsmodells dokumentiert.

## Angriffsvektor AT-5 – Injektion im Feld `consumes` {#attack-vector-at-5-consumes-field-injection}

**Aufbau.** Ein Cog deklariert:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

Das Feld `consumes: List<Text>` trägt Einträge zum Ressourcenverbrauch.
Nachgelagerte Gas-Abrechnung und Audit-Konsumenten erwarten strukturierte
`<resource>/<N> <unit>`-Einträge statt beliebiger Zeichenketten.

**Warum dies ohne Abschluss funktionieren würde.** Ohne Formaterzwingung
auf `List<Text>`-Einträgen akzeptiert `arch_parse` jedes
Zeichenkettenliteral und reicht es weiter.

**Abschluss.** Das Axiom `kernel_arch_consumes_format_check` (implementiert
durch `check_consumes_format_v`) verlangt, dass jeder Eintrag dem Muster
`<resource_kind>/<positive_integer> <unit>` entspricht, wobei
`<positive_integer>` eine strikt positive ganze Zahl zur Basis 10 ohne
führende Nullen ist und `<unit>` zur abgeschlossenen Menge
`{bytes, ops, ms, ns}` gehört. Formatverstöße treten bereits in der
ATS-V-Phase als `AP-025 DeclarationDrift` (`ATS-V-AP-025`,
`Severity.Error`) zutage, bevor ein nachgelagerter Konsument den Wert
verarbeitet.

## Angriffsvektor AT-6 – Geldwäsche zurückgezogener Zitate {#attack-vector-at-6-retracted-citation-laundering}

**Aufbau.** Ein bösartiges Cog zitiert Bibliotheks-Code mit Status
`[✗] Retracted`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // als Retracted deklariert
)
module evil.payment;
```

Nach CVE ist das zitierende Cog `[T]` Theorem, während das zitierte Cog
`[✗]` Retracted mit einem aufgezeichneten Rückzugsgrund ist.

**Warum dies ohne Abschluss funktionieren würde.** `AP-009 LifecycleRegression`
feuert allgemein bei Rangrückschritten (`[✗]` hat Rang 0), was einen Autor
dazu verleiten könnte, die Ranglücke durch Herabstufung des zitierenden
Cogs auf einen niedrigeren Lifecycle-Rang wie `[H]` stummzuschalten, statt
die Abhängigkeit von einem zurückgezogenen Modul zu entfernen.

**Abschluss.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(Kernel-Entladung `kernel_arch_retracted_citation_check`, implementiert
durch `check_retracted_citation_use`) untersucht `cited_lifecycles` und
weist mit `Severity.Error` zurück, wann immer ein nicht zurückgezogenes
Cog ein `Lifecycle.Retracted(...)`-Cog zitiert – unabhängig vom eigenen
Rang des zitierenden Cogs. Die Diagnose nennt das zitierte zurückgezogene
Cog und weist zur Entfernung oder Migration auf dessen deklarierten Ersatz
an (nur ein anderes `Lifecycle.Retracted(...)`-Cog darf auf einen
zurückgezogenen Chronik-Eintrag verweisen).

## Angriffsvektor AT-7 – Hypothese als stiller CVE-Verletzer {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Aufbau.** Ein Forschungs-Cog deklariert `[H]` ohne Reifungsplan:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // kein @plan(...)-Attribut
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Ein nachgelagertes Cog zitiert `my_app.experimental.zk_proof`. `AP-009
LifecycleRegression` lehnt es ab, dass `[T]` ein `[H]` zitiert, doch ein
Autor kann `[H]` über nachgelagerte Module hinweg propagieren, ohne jemals
einen Reifungspfad zu einem verifizierbaren Artefakt bereitzustellen.

**Warum dies ohne Abschluss funktionieren würde.** Gemäß der
[CVE-Sieben-Symbol-Taxonomie](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)
trägt `[H]` Hypothesis die **strukturelle Verpflichtung** zu einem
artikulierten Reifungspfad. Ohne `@plan(...)` ist das Cog operational eine
`[I]` Interpretation (CVE-Verletzer), tritt syntaktisch aber als `[H]`
auf.

**Abschluss.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(Kernel-Entladung `kernel_arch_hypothesis_plan_check`, implementiert durch
`check_hypothesis_without_maturation_plan`) prüft jedes
`Lifecycle.Hypothesis(...)`-Cog gegen
`DiagnosticContext.has_plan_attribute`, gibt `Severity.Error` bei
`strict: true` und `Severity.Warning` bei `strict: false` aus und verlangt
entweder ein explizites `@plan(...)`-Attribut oder eine explizite
Herabstufung auf `Lifecycle.Interpretation("...")`.

## Angriffsvektor AT-8 – Endloses Audit-Polieren {#attack-vector-at-8-audit-infinite-polish}

**Aufbau.** Ein Cog deklariert `strict: true`, um das strenge Audit-Gate
aufzurufen, ohne einen Zweck (`Purpose`) zu deklarieren:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations weggelassen (Maybe.None)
)
module my_app.scratch;
```

Ohne deklariertes Abbruchkriterium haben aufeinanderfolgende
Audit-Durchläufe kein begrenztes Ziel dafür, wann das Cog abschlussreif
ist.

**Warum dies ohne Abschluss funktionieren würde.** Gemäß der
[CVE-Audit-Terminierungsdisziplin](./cve/overview.md#purpose-disclosure),
operationalisiert in [Audit-Protokoll §0](./audit-protocol.md#purpose-termination),
besitzt ein Audit ohne deklarierten `Purpose` kein Haltekriterium und
entartet in offene, endlose Kritik.

**Abschluss.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(Kernel-Entladung `kernel_arch_boundless_audit_check`, implementiert durch
`check_boundless_audit`) feuert im Strict-Modus mit `Severity.Error` gegen
jeden `ModuleShape` (im Kernel `Shape`), dessen `declarations` oder
`declarations.purpose` gleich `Maybe.None` ist. Die Behebung erfordert die
Deklaration von `Purpose { role, k_min, v_min, e_min }`, sodass das Audit
terminiert, sobald die konfigurierten K/V/E-Schwellenwerte erreicht sind.

## Angriffsvektor AT-9 – Tarnung als universelles Substrat {#attack-vector-at-9-universal-substrate-disguise}

**Aufbau.** Ein Cog beansprucht im Strict-Modus den Status eines
Architekturgesetzes, ohne offenzulegen, unter welchem kognitiven Substrat
es operiert:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate weggelassen
)
module my_app.universal_law;
```

Ohne explizite Substrat-Offenlegung tritt ein strenger `[T]`-Anspruch als
universell anwendbar über Domänen hinweg auf, in denen der
analytisch-dekompositionelle Modus von CVE nicht nativ gilt.

**Warum dies ohne Abschluss funktionieren würde.** Gemäß der
[CVE-Offenlegung des kognitiven Substrats](./cve/overview.md#substrate-disclosure)
verbirgt das Weglassen von `substrate` den Betriebsmodus, unter dem der
Anspruch bewertet wird, und ermöglicht registerübergreifende
Fehlanwendungen.

**Abschluss.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(Kernel-Entladung `kernel_arch_implicit_substrate_check`, implementiert
durch `check_implicit_substrate`) feuert mit `Severity.Error` auf jedes
`Lifecycle.Theorem(...)`-Cog im Strict-Modus, dessen
`declarations.substrate` gleich `Maybe.None` ist. Die explizite
Deklaration von `CognitiveSubstrate` begrenzt den Anspruch auf seinen
angegebenen Betriebsmodus.

## Angriffsvektor AT-10 – Überdehnung der Verankerung {#attack-vector-at-10-anchoring-overextension}

**Aufbau.** Ein Cog formalisiert eine Nicht-CHL-Domäne (etwa ein
institutionelles Governance-Verfahren) als `[T]`-Theorem unter einer
benutzerdefinierten Nicht-CHL-Fundierung, ohne seine parallele
`FormalAnchoring` zu deklarieren:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // kein FormalAnchoring deklariert
    s
}
```

Die sechs eingebauten CHL-Fundierungen (`ZfcTwoInacc`, `Cic`, `Mltt`,
`Hott`, `Cubical`, `Eff`) bewohnen die Curry-Howard-Lawvere-Verankerung
(Logik ↔ Typen ↔ Kategorien). Außerhalb von CHL verankerte Domänen – wie
`InstitutionalDesign`, `ControlTheory`, `AutomataTheory` oder
`DistributedProtocols` – besitzen eigene formale Verankerungsgrenzen.

**Warum dies ohne Abschluss funktionieren würde.** Gemäß der
[formalen CVE-Verankerungsgrenze](./cve/overview.md#anchoring-disclosure)
greift methodologisches CVE, bevor eine formale Verankerung in einer
Domäne etabliert ist, und verankert-formales CVE danach. Ohne explizites
`FormalAnchoring` würde ein benutzerdefiniertes Nicht-CHL-`[T]`-Artefakt
stillschweigend verankert-formale Semantik beanspruchen, ohne seine
Verankerungstradition zu benennen.

**Abschluss.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(Kernel-Entladung `kernel_arch_anchoring_overextension_check`,
implementiert durch `check_anchoring_overextension`) feuert auf jeden
`Lifecycle.Theorem(...)`-Shape, dessen Foundation außerhalb der sechs
eingebauten CHL-Varianten (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) liegt – also `Foundation.CustomFoundation(...)` –, wenn
`declarations.anchoring` gleich `Maybe.None` ist (`Severity.Error` bei
`strict: true`, `Severity.Warning` bei `strict: false`). Beachten Sie,
dass `verum_kernel::arch_parse::parse_foundation` auf `@arch_module(...)` derzeit nur
die sechs eingebauten CHL-Varianten parst; `AP-039` erzwingt die Grenze,
wann immer ein `verum_kernel::arch::Foundation::Custom`-Shape in die Kernel-Anti-Pattern-Prüfung
eintritt.

## Wie neue Vektoren aufgenommen werden {#how-new-vectors-get-added}

Der kanonische Katalog in `core.architecture.anti_patterns` umfasst 46
Anti-Patterns (`AP-001..AP-046`), einschließlich des
Selbstreferenz-Abschlusses (`AP-040 SelfReferenceWithoutOperator`) und des
Beweisehrlichkeits-Bands (`AP-041..AP-046`). Ein neuer Bedrohungsvektor
wird in den Katalog aufgenommen, wenn:

1. Ein Gutachter oder Forscher einen Fälschungs-, Umgehungs- oder
   Eskalationspfad nachweist, den die aktuellen Prüfungen nicht abdecken.
2. Ein Regressionstest das Versagen auf einem ungepatchten Build
   demonstriert.
3. Ein Abschlussaxiom mit stabilem Namen (`kernel_arch_*_check`) zu
   `core.architecture.anti_patterns` hinzugefügt und unter einem
   Vektorcode (`AT-N`) querverwiesen wird.
4. Der Kernel die Prüfung in `verum_kernel::arch_anti_pattern`
   implementiert und die intrinsische Dispatch-Brücke registriert.
5. Der kreuzseitige Pin-Test
   (`crates/verum_kernel/tests/k_arch_v_alignment.rs`) erweitert wird, um
   das neue Axiom und den Anti-Pattern-Code abzudecken.

## Querverweise {#cross-reference}

- [Übersicht des Anti-Pattern-Katalogs](./anti-patterns/overview.md)
- [Operationalisierungsoberfläche](./operationalisation.md)
- [Capability-Ontologie](./primitives/capability.md)
