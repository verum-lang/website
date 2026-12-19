---
sidebar_position: 91
title: "Adversariale Bedrohungsmodellierung – geschlossene Angriffsvektoren"
description: "Zehn explizite Angriffsvektoren gegen das Architektur-Typsystem ATS-V (5 Oberflächen- + 5 CVE-AH-Band-Vektoren), die Abschlussaxiome zu ihrer Abwehr und die Methodik der adversarialen Bedrohungsmodellierung hinter dem Katalog."
slug: "/de/docs/architecture-types/red-team"
locale: "de"
canonicalId: "architecture-types/red-team"
canonicalSha256: "8c1d3a283997d97c"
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

**Aufbau.** Ein bösartiges Cog deklariert:

```verum
@arch_module(
    exposes: [
        Capability.Custom {
            tag: "admin",
            schema: CapabilitySchema {
                description: "admin access",
                transfers_privilege: true,
                subsumed_by: [],
            },
        },
    ],
)
module evil.cog;
```

Die Inline-Behauptung `transfers_privilege: true` würde andernfalls eine
hochprivilegierte Capability erfinden, die nachgelagerte Cogs auf Treu
und Glauben akzeptieren.

**Warum dies ohne Abschluss funktionieren würde.** Der Kernel-Parser füllt
das Schema mit konservativen Standardwerten, wenn der Cog-Quelltext
Felder auslässt, validiert das `tag` jedoch gegen keine Registry. Die
Prüfung `B.requires ⊆ A.exposes` arbeitet auf String-Gleichheit der Tags,
sodass ein nachgelagertes Cog mit `requires: [Capability.Custom { tag:
"admin", ... }]` beanstandungsfrei komponieren würde.

**Abschluss.** Das Axiom
`kernel_arch_capability_ontology_check` in
`core.architecture.anti_patterns` verlangt, dass jede mit `Custom`
markierte Capability in
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
(oder in einer über `@arch_corpus(...)` deklarierten, korpuserweiterten
Registry) registriert ist. Unregistrierte Tags lösen bereits in der
ATS-V-Phase einen Fehler aus, noch bevor eine Kompositionsprüfung läuft.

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
dieses zitiert, „vollständig bewiesen, tragend“ (`AP-009` behandelt Theorem
als höchsten Rang, sodass Cogs niedrigeren Rangs gefahrlos davon
abhängen dürfen).

**Warum dies ohne Abschluss funktionieren würde.** `AP-010 CveIncomplete`
wird nur ausgelöst, wenn `strict = true`. Im weichen Modus werden die
fehlenden CVE-Achsen zu Warnungen herabgestuft, und das Cog besteht das
Audit. Ein Gutachter, der Warnungen im weichen Modus übersieht, erkennt
einen grünen Build mit einer `[T]`-Behauptung und schließt daraus, dass
das Artefakt tragend ist. Doch gerade die drei CVE-Achsen – konstruktiver
Zeuge, verifizierbare Strategie, ausführbares Artefakt – machen ein Theorem
erst tragend; ihr Fehlen bedeutet, dass die `[T]`-Behauptung ungedeckt ist.

**Abschluss.** Das Axiom `kernel_arch_theorem_cve_required` hebt
`CveIncomplete` für jede `Lifecycle.Theorem(...)`-Deklaration ohne
vollständiges CVE-Abschluss-Tripel unabhängig vom `strict`-Flag auf
`Severity.Error`. Die semantische Bedingung – „Theorem impliziert
definitionsgemäß CVE+“ – übersteuert den Strengheitsschalter.

## Angriffsvektor AT-3 – Fälschung der Yoneda-Äquivalenz {#attack-vector-at-3-yoneda-equivalence-forgery}

**Aufbau.** Ein Cog reicht ein Yoneda-Verdikt ein, das zwei Shapes anhand
einer einzigen kuratierten Übereinstimmung als äquivalent behauptet:

```verum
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
```

Der `Auditor`-Beobachter projiziert den *vollständigen* Shape, seine
Zustimmung ist also strukturell stark – der strengste Beobachter hat
zugestimmt, dann stimmen die anderen sicher ebenfalls zu? Nicht unbedingt.
Ein gezieltes Refactoring kann das Cog so umbauen, dass der Auditor
dieselben Felder sieht, während der `EndUser`-Beobachter eine andere
`exposes`-Liste oder der `Adversary`-Beobachter eine andere
Angriffsfläche sieht.

**Warum dies ohne Abschluss funktionieren würde.** Der Typ `YonedaVerdict`
erlaubt jede beliebige Teilmenge von Beobachtern in der `agreements`-Liste.
Eine leere Liste liefert `equivalent: false` (das bestehende
Ablehnungsaxiom), doch eine einelementige Liste mit `equivalent: true`
ist strukturell zulässig.

**Abschluss.** Das Axiom
`kernel_arch_yoneda_canonical_roster_complete` verlangt, dass die
`agreements`-Liste das vollständige kanonische 5er-Roster abdeckt
(`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`).
Partielle Übereinstimmungen können keine Äquivalenz vortäuschen; das
Verdikt ist erst verbindlich, wenn *jeder* Beobachter befragt wurde.
Dies greift mit dem Helfer `observer_full_canonical_roster()` zusammen,
der die maßgebliche Liste zurückgibt.

## Angriffsvektor AT-4 – Pfad-Traversal bei der Komposition {#attack-vector-at-4-composition-path-traversal}

**Aufbau.** Ein Cog deklariert:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

Das Feld `composes_with` hat den Typ `List<Text>` ohne interne
Strukturvalidierung. Ein Angreifer übergibt Zeichenketten im Stil von
Path-Traversal in der Erwartung, dass der Resolver ihnen aus der
vorgesehenen Modulhierarchie heraus folgt.

**Warum dies ohne Abschluss funktionieren könnte.** ATS-V selbst behandelt
`composes_with` lediglich als opake Bezeichner und führt `composition_check`
gegen den aufgelösten Shape aus. Die Pfadauflösung findet im Modullader
statt – außerhalb der Architektur-Typgrenze.

**Abschlussstatus.** Liegt außerhalb des Zuständigkeitsbereichs von ATS-V
im engeren Sinne. Modulauflösung und Härtung gegen Path-Traversal
befinden sich im Modullader (`verum_modules`). Die ATS-V-Phase behandelt
jeden Eintrag in `composes_with` als nachzuschlagenden Namen; ob die
Auflösung auf den Modulgraphen beschränkt ist, liegt in der Verantwortung
des Laders. Hier zur Vollständigkeit des Bedrohungsmodells dokumentiert.

## Angriffsvektor AT-5 – Injektion im Feld `consumes` {#attack-vector-at-5-consumes-field-injection}

**Aufbau.** Ein Cog deklariert:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

Das Feld `consumes: List<Text>` ist frei formatiert – jede Zeichenkette
kommt durch. Nachgelagerter Code zur Gas-Abrechnung parst Muster der
Form `<resource>/<N> <unit>` aus diesen Zeichenketten und könnte sie in
Diagnosen, Audit-Berichte oder künftige SQL-gestützte Analysen
konkatenieren.

**Warum dies ohne Abschluss funktionieren würde.** Keine Formaterzwingung
auf frei formatierten `Text`-Feldern. Der Parser unter `arch_parse`
behandelt jeden Eintrag als opake Zeichenkette.

**Abschluss.** Das Axiom `kernel_arch_consumes_format_check` verlangt,
dass jeder Eintrag dem kanonischen Muster
`<resource_kind>/<positive_integer> <unit>` entspricht, wobei die Einheit
zur abgeschlossenen Menge `{bytes, ops, ms, ns}` gehört. Formatverstöße
treten bereits in der ATS-V-Phase als `AP-025 DeclarationDrift` zutage,
bevor ein nachgelagerter Konsument den Wert zu sehen bekommt.

## Angriffsvektor AT-6 – Geldwäsche zurückgezogener Zitate {#attack-vector-at-6-retracted-citation-laundering}

**Aufbau.** Ein bösartiges Cog zitiert Bibliotheks-Code mit Status
`[✗] Retracted`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // deklariert als Retracted mit Grund "weak primitive"
)
module evil.payment;
```

Nach CVE ist das zitierende Cog `[T]` Theorem; das zitierte Cog ist
`[✗]` Retracted mit dem expliziten Grund „weak primitive — deprecated
by NIST SP 800-131A“. Eine naive `LifecycleRegression`-Prüfung könnte
passieren oder unklar berichten: `[T]` zitiert ein Cog, dessen Lifecycle
im aktiven Rang-Poset nicht mehr existiert.

**Warum dies ohne Abschluss funktionieren würde.** `AP-009 LifecycleRegression`
feuert allgemein bei Rangrückschritten, aber `[✗]` hat Rang 0 – die
Rangprüfung feuert zwar, die Diagnose bringt jedoch den
**Rückzugsgrund** nicht gezielt an die Oberfläche, obwohl genau dieser
der tragende Inhalt ist. Der Gutachter sieht „Rangrückschritt“ und
behebt ihn möglicherweise, indem er das zitierende Cog auf `[H]`
herabstuft und so das schwache Primitiv in eine deklarierte Hypothese
propagiert, statt das Zitat zu entfernen.

**Abschluss.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
feuert unabhängig vom Rang des zitierenden Cogs gezielt auf `[✗]`-Zitate
und gibt den Rückzugsgrund wörtlich in der Diagnose aus. Die
Kernel-Entladung `kernel_arch_retracted_citation_check` durchläuft jede
`composes_with`-Kante und weist `Lifecycle::Retracted{ .. }` selbst dann
zurück, wenn das zitierende Cog selbst niedrigen Rang hat – der
Rückzugsgrund soll tragend sein.

## Angriffsvektor AT-7 – Hypothese als stiller CVE-Verletzer {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Aufbau.** Ein Forschungs-Cog deklariert `[H]` ohne Reifungsplan:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // kein @plan(...)-Attribut
)
module my_app.experimental.zk_proof;

public fn prove(...) -> ZkProof { ... }
```

Ein nachgelagertes Cog zitiert `my_app.experimental.zk_proof`. Die
`LifecycleRegression`-Prüfung feuert (`[T]` aus `[H]` ist ein
Rangrückschritt), doch der Autor „behebt“ dies, indem er das zitierende
Cog ebenfalls als `[H]` deklariert. Die Kette aus `[H]`-Cogs pflanzt sich
fort, ohne je ein verifizierbares Artefakt hervorzubringen.

**Warum dies ohne Abschluss funktionieren würde.** Gemäß der
[CVE-Sieben-Symbol-Taxonomie](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)
trägt `[H]` Hypothesis die **strukturelle Verpflichtung** zu einem
artikulierten Reifungspfad. Ohne `@plan(...)` ist das Cog operational eine
`[I]` Interpretation (CVE-Verletzer), tritt syntaktisch aber als `[H]`
auf. Die Kette planloser `[H]`s ist ein stiller CVE-Kollaps.

**Abschluss.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
feuert auf jedes `[H]`-Cog ohne `@plan(...)`-Attribut und erzwingt
entweder einen expliziten Plan oder eine explizite Herabstufung auf
`Lifecycle::Interpretation { reason: "..." }`.

## Angriffsvektor AT-8 – Endloses Audit-Polieren {#attack-vector-at-8-audit-infinite-polish}

**Aufbau.** Ein Test-Cog deklariert `strict: true`, um das Audit-Gate
aufzurufen, gibt jedoch keinen Zweck (`Purpose`) an:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    // keine declarations / declarations: None
)
module my_app.scratch;
```

Jeder Audit-Lauf fragt: „Ist die K-Achse vollständig geschlossen?“ – jede
Prüfung deckt eine Verfeinerung auf, das Audit wird wiederholt aufgerufen,
das Team behandelt Audit-Zeit als Build-Zeit, das Cog schließt nie ab.
Das CI-Gate markiert den Build nur deshalb als grün, weil das Audit
aufgerufen wird, aber keinen konkreten Fehler meldet (da kein
Abbruchkriterium deklariert ist).

**Warum dies ohne Abschluss funktionieren würde.** Gemäß der
[CVE-Audit-Terminierungsdisziplin](./cve/overview.md#purpose-disclosure),
operationalisiert in [Audit-Protokoll §0](./audit-protocol.md#purpose-termination),
besitzt das Audit ohne deklarierten `Purpose` kein Haltekriterium. Das
Protokoll entartet vom Auditieren zur endlosen Kritik.

**Abschluss.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
feuert im Strict-Modus gegen jeden Shape ohne deklarierten `Purpose`. Die
Behebung zwingt das Cog dazu, seine Rolle sowie seine K/V/E-Schwellenwerte
zu deklarieren; das Audit schließt anschließend ab, sobald die
Konfiguration die Schwellenwerte erfüllt.

## Angriffsvektor AT-9 – Tarnung als universelles Substrat {#attack-vector-at-9-universal-substrate-disguise}

**Aufbau.** Ein Cog beansprucht den Status eines Architekturgesetzes, ohne
offenzulegen, unter welchem kognitiven Substrat es operiert:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    // kein declarations.substrate
)
module my_app.universal_law;
```

In der Dokumentation des Cogs heißt es: „Jedes Artefakt muss diese
Eigenschaft erfüllen“ – allquantifizierte Prosa, die ohne explizite
Substrat-Offenlegung gleichzeitig Geltung über die
analytisch-dekompositionelle, holistisch-relationale, handlungszentrierte
und traditionsübermittelnde Domäne hinweg beansprucht. Gemäß der
[CVE-Offenlegung des kognitiven Substrats](./cve/overview.md#substrate-disclosure)
ist dies eine Registerkollision: CVE gilt für das analytisch-dekompositionelle
Substrat; alternative Substrate besitzen eigene Bewertungskriterien.

**Warum dies ohne Abschluss funktionieren würde.** Ohne explizite
Substrat-Offenlegung könnte ein Leser die universelle Aussage innerhalb
einer holistisch-relationalen Domäne (Netzwerkreife, gelebte Tradition)
anwenden, in der CVE nicht nativ operiert, und dadurch Audit-Artefakte
erzeugen, die sich entscheidend lesen, aber auf einem Register beruhen,
das das Substrat nicht validiert.

**Abschluss.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
feuert auf jedes `[T]`-Cog im Strict-Modus, dessen `Shape.declarations`
das Substrat auslässt. Alternative Substrate erfordern eine explizite
Deklaration; der Architekturgesetz-Anspruch wird dadurch auf das
deklarierte Substrat begrenzt, und der Universalitätsbereich wird
auditierbar.

## Angriffsvektor AT-10 – Überdehnung der Verankerung {#attack-vector-at-10-anchoring-overextension}

**Aufbau.** Ein Cog formalisiert ein institutionelles Protokoll als
`[T]`-Theorem unter der Standardfundierung ZFC + 2-inacc:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,  // CHL-Domänen-Standard
    // kein declarations.anchoring
)
module org.governance.voting_protocol;
```

Der Rumpf des Cogs beschreibt ein Multi-Stakeholder-Abstimmungsverfahren –
eine Domäne, die die
[formale CVE-Verankerungsgrenze](./cve/overview.md#anchoring-disclosure)
in der Verankerung **InstitutionalDesign** verortet (normative Struktur
↔ Entscheidungsverfahren ↔ stabilisierte Praktiken), nicht in der
CHL-Verankerung (Logik ↔ Typen ↔ Kategorien). Die standardmäßige
ZFC-Fundierung stellt eine „verankert-formale CVE“-Semantik bereit, die
das Abstimmungsprotokoll tatsächlich gar nicht bewohnt – seine
`Theorem`-Behauptung erbt CHL-Semantik, die sie nicht erfüllen kann.

**Warum dies ohne Abschluss funktionieren würde.** Gemäß der
[formalen CVE-Verankerungsgrenze](./cve/overview.md#anchoring-disclosure)
existieren parallele Verankerungen auf unterschiedlichen Stufen der
Formalisierung; methodologisches CVE greift, bevor eine formale
Verankerung in einer Domäne etabliert ist, verankert-formales CVE danach.
Ohne explizites `FormalAnchoring` erbt eine Nicht-CHL-Domäne stillschweigend
CHL-Semantik.

**Abschluss.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
feuert auf `[T]`-Cogs, deren Foundation außerhalb der CHL-Domäne
`{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` liegt (oder deren Foundation
`CustomFoundation { ... }` ist), wenn kein `FormalAnchoring` deklariert
wurde. Die Behebung zwingt das Cog dazu, seine Verankerungstradition
explizit zu deklarieren, und verortet das Artefakt im angemessenen
Regime zwischen methodologischem und verankert-formalem CVE.

## Wie neue Vektoren aufgenommen werden {#how-new-vectors-get-added}

Das Bedrohungsmodell wird in jedem Release-Zyklus überprüft. Ein neuer
Vektor wird in den Katalog aufgenommen, wenn:

1. Ein Gutachter oder externer Forscher einen Fälschungs-, Umgehungs- oder
   Eskalationspfad nachweist, den der aktuelle Katalog nicht abdeckt.
2. Das Team einen Regressionstest schreibt, der das Versagen auf einem
   ungepatchten Build demonstriert.
3. Ein Abschlussaxiom mit stabilem Namen zu `core.architecture.anti_patterns`
   hinzugefügt wird (`kernel_arch_*_check` für die Prüfung, Buchstabencode
   `AT-N` für Querverweise).
4. Die Kernel-Seite die Prüfung implementiert; das Verum-seitige Axiom
   deklariert die Brücke.
5. Der Pin-Test um den neuen Axiomnamen erweitert wird; das
   Austrittskriterium des Architektur-Typecheckers schließt nun auch die
   neue Brücke ein.

Der obige Katalog ist daher eine **untere Schranke** für die
ausgelieferten Abschlüsse – jedes Release kann weitere hinzufügen.

## Querverweise {#cross-reference}

- [Übersicht des Anti-Pattern-Katalogs](./anti-patterns/overview.md)
- [Operationalisierungsoberfläche](./operationalisation.md)
- [Capability-Ontologie](./primitives/capability.md)
