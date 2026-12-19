---
sidebar_position: 3
title: "Grenz-/Lifecycle-/Capability-Ontologie + CVE-Artikulationshygiene (AP-011..AP-026 + AP-033..AP-040)"
description: "Das mittlere Band der ATS-V-Anti-Patterns plus das Band der CVE-Artikulationshygiene: Stratum-Zulässigkeit, Grenzinvarianten, Wire-Encoding, Authentifizierung, Capability-Varianten, Lifecycle-Transitivität, Deklarations-Drift, Fundament-Inhalts-Ausrichtung, Verwendung zurückgezogener Zitate, Hypothese ohne Plan, Beobachter-Impersonation, grenzenloses Audit, implizites Substrat, Überdehnung der Verankerung, Selbstreferenz ohne Operator."
slug: "/de/docs/architecture-types/anti-patterns/articulation"
locale: "de"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "d0a9e6a4873dee0e"
---

# Grenz-/Lifecycle-/Capability-Ontologie + CVE-Artikulationshygiene (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Diese Seite deckt **24 Anti-Patterns** aus zwei benachbarten Bändern ab:

  - **AP-011..AP-026 (16 Patterns)** — die eigentliche
    Grenz-/Lifecycle-/Capability-Ontologie. Sie betreffen die
    **Capability-Ontologie** (lineare / affine / relevante /
    unbeschränkte Varianten), die **Grenzdisziplin** (Wire-Encoding,
    Authentifizierung, Invarianten) sowie die **Lifecycle-/Fundament-Transitivität**
    (transitive Zitationsketten, Drift zwischen Deklaration und Rumpf,
    Fehlanpassung zwischen Fundament und Inhalt).
  - **AP-033..AP-040 (8 Patterns)** — CVE-Artikulationshygiene. Sie
    betreffen die Art und Weise, wie Cogs ihre konstruktive /
    verifizierbare / ausführbare Entlastung *artikulieren* — Verwendung
    zurückgezogener Zitate, Hypothese ohne Reifungsplan, Interpretation
    im reifen Korpus, Beobachter-Impersonation, grenzenloses Audit,
    implizites Substrat, Überdehnung der Verankerung, Selbstreferenz
    ohne Operator.

Die beiden Bänder wurden auf einer einzigen Seite zusammengeführt, da
die CVE-Artikulationsmuster beschreiben, wie Cogs ihre Entlastung
artikulieren — strukturell eng verwandt mit der bestehenden
Artikulationsdisziplin des Bands AP-011..026. Siehe
[anti-patterns/coherence](./coherence.md) §2 für den vollständigen
Hinweis zur Band-Historie.

Patterns in diesem kombinierten Band lösen entweder bei **arch-check**
aus (Prädikate pro Cog, die nur `Shape` sowie
[`DiagnosticContext`](../../reference/glossary) berühren) oder bei
**post-arch** (transitive Prädikate, die den Cog-Graphen durchlaufen).

Diese Seite paraphrasiert das Prädikat jedes Eintrags aus dem
kanonischen Anti-Pattern-Katalog und seinen Prädikaten pro Pattern. Für
die Gesamtstruktur des Katalogs siehe
[Anti-Pattern-Übersicht](./overview.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `Shape.stratum ≠ MsfsStratum::LAbs`. Ein Cog, das
`stratum: LAbs` deklariert, verletzt AFN-T α (MSFS-Theorem 5.1): Das
absolute Fundament-Stratum ist konstruktionsbedingt uniform leer.

**Warum das wichtig ist.** `LAbs` ist der Marker „außerhalb der
Hierarchie“ der MSFS-Hierarchie; ein Algorithmus, der eine Zugehörigkeit
zu `LAbs` *behauptet*, behauptet etwas, das AFN-T α widerlegt. Die
Prüfung schützt den
[Reflexionsturm](../../verification/reflection-tower) vor stillschweigender
Stratum-Korruption.

**Behebung.** Ändern Sie das Stratum entsprechend der tatsächlichen
Position des Cogs im Moduliraum in eines aus `{LFnd, LCls, LClsTop}`.

---

## AP-012 — InvariantViolation {#ap-012}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.2

**Prädikat.** `forall b : Boundary.
forall i ∈ b.invariants. preserves(traffic(b), i)`. Jede deklarierte
`BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`,
`AuthenticatedFirst`, `BackpressureHonoured`, `Custom { name }`) muss
durch den tatsächlichen Datenverkehr der Grenze erhalten bleiben.

**Warum das wichtig ist.** Grenzinvarianten sind der Vertrag, den beide
Seiten festschreiben. Eine Grenze, die `AllOrNothing` *deklariert*, aber
Teilzustands-Datenverkehr zulässt, weist eine unkorrekte
Transaktionssemantik auf — nachgelagerte Konsumenten verlassen sich
darauf, dass der Vertrag eingehalten wird.

**Behebung.** Entfernen Sie entweder die Invariante aus der
Grenzdeklaration (räumen Sie den gelockerten Vertrag ein) oder
strukturieren Sie den Datenverkehr so um, dass er sie einhält
(typischerweise durch Kapselung in einen Koordinator oder ein
Zwei-Phasen-Commit).

---

## AP-013 — DanglingMessageType {#ap-013}

**Schweregrad:** Warnung · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `forall m : MessageType ∈ boundary.messages.
exists e : WireEncoding ∈ boundary.wire_encoding. e.supports(m)`.
Jeder Nachrichtentyp, der über eine Grenze transportiert wird, muss ein
konfiguriertes Wire-Encoding besitzen.

**Warum das wichtig ist.** Ein Nachrichtentyp ohne Encoding ist nicht
implementierbar: Zur Laufzeit kann die Grenze die Nachricht nicht
serialisieren, und der Auditor kann nicht inspizieren, was sie
überschreitet.

**Behebung.** Setzen Sie
`@arch_module(boundary: { wire_encoding: ProtoBuf { schema_path: "..." } })`
oder eines der vier anderen kanonischen Encodings (`VerumNative`,
`Json`, `MsgPack`, `RawBytes` — beachten Sie, dass `RawBytes` selbst ein
Anti-Pattern ist, sofern es nicht ausdrücklich begründet wird).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `boundary.physical_layer = Network ⇒
BoundaryInvariant::AuthenticatedFirst ∈ boundary.invariants`.
Jede `Network`-Grenze muss die Invariante `AuthenticatedFirst`
deklarieren.

**Warum das wichtig ist.** Netzwerkverkehr ohne Authenticated-First ist
aus Sicht der Sicherheitsarchitektur das kanonische Anti-Pattern: Er lässt
unauthentifizierte Befehle zu und ist die Grundursache der meisten
Sicherheitsvorfall-Kategorien. Die Prüfung macht den Vertrag auf der
Architekturebene sichtbar.

**Behebung.** Fügen Sie `BoundaryInvariant::AuthenticatedFirst` den
Invarianten der Grenze hinzu und verdrahten Sie den entsprechenden
Authentifizierungsmechanismus (TLS-Client-Zertifikat, OAuth2-Bearer-Token,
mTLS usw.).

---

## AP-015 — DeterministicViolation {#ap-015}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `Shape.tag = "dst_test" ⇒ ∀ deps. deterministic(deps)`.
Ein deterministischer Simulationstest-Cog (DST) darf nicht von
nicht-deterministischen Primitiven abhängen (Systemzeit, Zufallszahlen,
Netzwerkreihenfolge, Aufzählungsreihenfolge des Dateisystems).

**Warum das wichtig ist.** DST-Tests sind reproduzierbarkeitskritisch:
Ihr Urteil muss eine reine Funktion des Seeds sein. Ein Test, der
`Time::now()` oder `Random::default()` verwendet, erzeugt instabile
Ergebnisse, denen die Audit-Chronik nicht vertrauen kann.

**Behebung.** Injizieren Sie die Nicht-Determinismus-Quelle als
[Kontext](../../language/context-system) (`using [Clock, Rng]`) und
verdrahten Sie im Test-Harness eine deterministische Implementierung.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1`. Eine lineare
Capability darf höchstens einmal verwendet werden.

**Warum das wichtig ist.** Linearität bedeutet Multiplizität 1; eine
lineare Capability zweimal zu verwenden verletzt die substrukturelle
Logikdisziplin, die Verums Sicherheitsmodell stützt.

**Behebung.** Konsumieren Sie die Capability entweder genau einmal oder
schwächen Sie ihr `@quantity(1)` zu `@quantity(omega)` ab, falls
Duplikation für diese Capability akzeptabel ist.

---

## AP-017 — OrphanCapability {#ap-017}

**Schweregrad:** Warnung · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))`. Eine in `requires` deklarierte relevante
Capability muss tatsächlich irgendwo im Rumpf des Cogs ausgeübt werden.

**Warum das wichtig ist.** Relevante Capabilities (substrukturelle
Multiplizität ≥ 1) *müssen verwendet werden*. Eine verwaiste relevante
Capability ist entweder eine zu weit deklarierte Oberfläche (entfernen
Sie sie) oder eine fehlende Implementierung (korrigieren Sie den Rumpf).
In beiden Fällen macht die Architektur falsche Angaben darüber, was das
Cog tut.

**Behebung.** Entfernen Sie entweder die Capability aus `requires` oder
ergänzen Sie die fehlende Verwendung im Rumpf.

---

## AP-018 — MissingHandoff {#ap-018}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.2

**Prädikat.** `forall composition c. c.passes_capability ⇒
c.target ∈ Shape.composes_with`. Ein Cog, das eine Capability an ein
anderes Cog übergibt, muss dieses Cog in `composes_with` aufführen.

**Warum das wichtig ist.** Capability-Übergabe ist Komposition mit
Seiteneffekten: Das empfangende Cog hält nun etwas, das der Auditor vom
`composes_with`-Verzeichnis des sendenden Cogs aus nicht zurückverfolgen
kann. Die Prüfung stellt sicher, dass jede Übergabe architektonisch
sichtbar ist.

**Behebung.** Fügen Sie den Bezeichner des empfangenden Cogs zur
`composes_with`-Liste des sendenden Cogs hinzu.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.2

**Prädikat.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)`. Eine Beweiskette — direkt oder transitiv — darf
das Fundament zwischen Schritten nicht stillschweigend ohne eine
explizite Funktor-Brücke herabstufen.

**Warum das wichtig ist.** Fundamentstärke ist unter Beweiskomposition
monoton: Ein Cubical-Beweis kann in einen HoTT-Kontext importiert
werden, aber die umgekehrte Richtung benötigt eine Brücke, die den
Erhaltungsvertrag beweist. Eine stillschweigende Herabstufung verbirgt
die Tatsache, dass der Beweis im vorgelagerten Fundament nicht länger
tragend ist. Der *transitive* Fall ist subtiler: Eine Kette
`Cubical → HoTT → ZFC` kann jede benachbarte Kante unter einer lokalen
Brückenbehauptung passieren, während die Ende-zu-Ende-Komposition
dennoch um zwei Strata abfällt.

**Implementierung.** Die Prüfung läuft auf zwei Ebenen — der direkten
Ein-Hop-Kantenoberfläche (bereits vorhanden im Band `peer_resolution`)
sowie der transitiven Ebene, komponiert gegen
`verum_kernel::arch_transitive::for_each_transitive_peer`. Indirekte
Verletzungen erscheinen in `PhaseInputs.foundation_downgrades` mit
`depth ≥ 2`; der reguläre AP-019-Emitter konsumiert beide Quellen. Siehe
[Audit-Protokoll → Transitive Peer-Auflösungsschicht](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Behebung.** Fügen Sie eine über `@framework(bridge_corpus, ...)`
zitierte Funktor-Brücke hinzu oder richten Sie die Beweiskette so aus,
dass sie durchgehend im schwächeren Fundament arbeitet.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Schweregrad:** Warnung · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)`. Eine zeitlich begrenzte Capability muss
vor ihrem deklarierten Ablauf ausgeübt werden.

**Warum das wichtig ist.** Eine zeitlich begrenzte Capability, deren
Frist vor der Ausübung verstreichen kann, ist auf Architekturebene toter
Code — sie verbraucht Audit-Budget, ohne eine Grenze zu schützen.

**Behebung.** Engen Sie entweder den ausstellenden Geltungsbereich so
ein, dass die Capability vor Ablauf ausgeübt wird, oder verlängern Sie
die Ablauf-Policy so, dass sie das tatsächliche Verwendungsfenster
abdeckt.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Schweregrad:** Warnung · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))`. Eine `Persist`-Capability muss
Operationen absichern, die tatsächlich dauerhafte Semantik besitzen.

**Warum das wichtig ist.** `Persist { medium: Disk { path } }` für eine
Operation zu deklarieren, die nur in einen Puffer schreibt, ist ein
Kategorienfehler: Die Audit-Chronik verzeichnet „persistiert“, aber die
Operation verflüchtigt sich beim Prozessende.

**Behebung.** Verschieben Sie die Operation entweder auf ein dauerhaftes
Medium (tatsächliches Schreiben auf Datenträger, Datenbank-Commit,
Anhängen an ein verteiltes Log) oder stufen Sie die Capability auf eine
nicht-persistente Variante herab.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.2

**Prädikat.** `forall (A → B → C) ∈ capability_chain.
A.privilege ≤ C.privilege ⇒ visible_handoff(A, B) ∧ visible_handoff(B, C)`.
Mehrstufige Privilegienerhöhung muss bei jedem Schritt durch sichtbare
Grenzen nachverfolgbar sein.

**Warum das wichtig ist.** Capability-Wäsche ist das architektonische
Analogon zur Privilegienerhöhung in einem Sicherheitskontext: Das letzte
Cog verfügt am Ende über erhöhte Privilegien, die der Auditor keiner
bestimmten Quelle zuordnen kann. Jeder Hop muss deklarieren, was er
übergibt, sodass die Chronik die vollständige Kette rekonstruiert.

**Behebung.** Machen Sie jede privilegienerhöhende Übergabe in der
`composes_with`-Liste des sendenden Cogs und der `requires`-Liste des
empfangenden Cogs explizit.

---

## AP-023 — FoundationForgery {#ap-023}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.2

**Prädikat.** `Shape.foundation.consistent_with(cited_axioms)`.
Ein Cog, das `foundation: Hott` deklariert, darf keine
`@framework(corpus, ...)`-Axiome aus einem Fundament zitieren, das HoTT
nicht interpretieren kann.

**Warum das wichtig ist.** Fundamentfälschung ist einer der subtilsten
architektonischen Defekte: Der Auditor, der das Shape liest, sieht
„dieses Cog verwendet HoTT“, aber der Rumpf stützt sich auf Axiome, die
ZFC + zusätzliche unerreichbare Kardinalzahlen benötigen. Das
Audit-Urteil wäre auf dem Papier tragend, aber faktisch nicht.

**Behebung.** Gleichen Sie entweder den zitierten Korpus an das
deklarierte Fundament an oder ändern Sie das deklarierte Fundament in
eines, das alle zitierten Axiome zulässt.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.2

**Prädikat.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
∀ i. A_i.lifecycle.rank() ≥ A_{i+1}.lifecycle.rank()`. Die
Regressionsregel für direkte Zitationen (AP-009), angehoben auf
transitive Ketten.

**Warum das wichtig ist.** Ein Theorem `[T]` darf legitim ein Postulat
`[P]` zitieren, das legitim ein anderes Theorem `[T]` zitiert; führt die
Kette jedoch jemals durch eine Hypothese `[H]`, erbt das ursprüngliche
Theorem die Stärke der Hypothese, obwohl keine einzelne Zitation
regrediert. Transitives Durchlaufen deckt dies auf.

**Implementierung.** Das Prädikat wird über
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`
geprüft — einen Tiefensuch-Walker über `Session.arch_shape_registry` mit
eingebauter Zyklenprävention und `MAX_TRANSITIVE_DEPTH = 32`. Der
Filter ist `depth ≥ 2`: Direkte Regressionen der Tiefe 1 werden von
AP-009 abgefangen. Verletzungen erscheinen in
`PhaseInputs.transitive_lifecycle_regressions` mit dem vollständigen
Zwischen-Cog-Pfad, sodass die Audit-Ausgabe die Kette bewahrt.

**Behebung.** Bringen Sie jedes Glied der Kette mindestens auf den Rang
des zitierenden Artefakts oder fügen Sie einen expliziten
Herabstufungsmarker ein, der den transitiven Anspruch unterbricht.

---

## AP-025 — DeclarationDrift {#ap-025}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `Shape == infer_shape(body(cog))`. Das deklarierte
`@arch_module(...)`-Shape muss mit dem aus dem Rumpf des Cogs
abgeleiteten Shape übereinstimmen.

**Warum das wichtig ist.** Deklarations-Drift ist der
Sammel-Architekturdefekt: Alles, was der Rumpf tut, was die Deklaration
nicht erfasst (und umgekehrt), ist auf Architekturebene eine Unwahrheit.
Auditoren, die Attribute lesen, müssen Wahrheit lesen.

**Behebung.** Aktualisieren Sie entweder die Deklaration, sodass sie zum
Rumpf passt (die bevorzugte Behebung des Audits), oder entfernen Sie den
Rumpfinhalt, den die Deklaration nicht zulässt.

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Schweregrad:** Warnung · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `forall construct ∈ body(cog).
construct.foundation ⊆ Shape.foundation.admitted_constructs()`.
Der Rumpf des Cogs darf keine Sprachkonstrukte aufrufen, die zu einem
anderen Fundament als dem deklarierten gehören.

**Warum das wichtig ist.** Rein kubische Konstrukte (`Path`, `hcomp`,
`transp`) innerhalb eines Cogs mit ZFC-Fundament bedeuten entweder, dass
das Cog falsch deklariert ist oder dass das Konstrukt informell
verwendet wird. In beiden Fällen ist die Fundamentstärken-Argumentation
des Auditors falsch.

**Behebung.** Ändern Sie entweder `Shape.foundation` in eines, das das
Konstrukt zulässt, oder schreiben Sie den Rumpf um, sodass das
fremde Fundamentkonstrukt vermieden wird.

---

## Band der CVE-Artikulationshygiene (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

Das CVE-AH-Band operationalisiert die tragenden Konzepte der
[CVE-Architektur](../cve/overview.md), die ATS-V bei seiner ersten
kanonischen Veröffentlichung noch fehlten: die
[drei Bedeutungen der E-Achse](../cve/three-axes.md#three-senses), die
[Artikulationsdisziplin der sieben Symbole](../cve/seven-symbols.md), die
[Offenlegung des kognitiven Substrats](../cve/overview.md#substrate-disclosure),
die [formale Verankerungsgrenze](../cve/overview.md#anchoring-disclosure),
die [Audit-Terminierung über den deklarierten Zweck](../cve/overview.md#purpose-disclosure),
die L6-Registerverbote (§16) sowie die Operator+Fixpunkt-Disziplin für
Selbstreferenz (§16). AP-040 schließt die
[Architekturrevisions-Invariante **R4**](../cve/architectural-revisions.md).

Patterns in diesem Band lösen entweder bei **arch-check** aus
(Prädikate pro Cog, die `Shape.declarations` berühren) oder bei
**post-arch** (transitive Prädikate, die den Cog-Graphen durchlaufen).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.3

**Prädikat.** `forall c ∈ Shape.composes_with. ¬ matches(lifecycle(c), Lifecycle::Retracted{..})`
sofern das zitierende Cog nicht selbst `Lifecycle::Retracted` ist.

**Warum das wichtig ist.** Abzugrenzen von
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 löst
allgemein bei Rangregression aus; AP-033 löst gezielt bei einer
`[✗]`-Zitation aus, unabhängig vom Rang des zitierenden Cogs. Das Feld
`reason` der Zurückziehung soll tragend sein — stillschweigendes Zitieren
untergräbt die **Negativbeispiel**-Rolle der Audit-Chronik gemäß
[cve-architecture Spec §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Behebung.** Entfernen Sie entweder das Zitat oder migrieren Sie auf
das im Zurückziehungseintrag deklarierte `replacement`-Artefakt.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Schweregrad:** Fehler im Strict-Modus, sonst Warnung · **Phase:** arch-check · **Stabil seit:** v0.3

**Prädikat.**
`matches(Shape.lifecycle, Lifecycle::Hypothesis{..}) ⇒ has_attribute(@plan(...))`.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)
ist eine `[H]`-Hypothese die strukturelle Verpflichtung auf einen
artikulierten Reifungspfad. Ohne `@plan(...)` degradiert das Cog zu
`[I]` Interpretation — einem versteckten CVE-Verletzer —, ohne diese
Degradation zu benennen. AP-034 schließt diesen Defekt der
stillschweigenden Degradation.

**Behebung.** Fügen Sie `@plan(target: "v0.X", milestones: [...])` zum
Cog hinzu oder stufen Sie explizit auf
`Lifecycle::Interpretation { reason: "..." }` herab.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.3

**Prädikat.**
`matches(Shape.lifecycle, Lifecycle::Interpretation{..}) ⇒ ¬ Shape.strict ∧ ¬ in_mature_corpus(cog)`.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself)
dürfen reife Korpora NULL `[I]`-Einträge enthalten. Der Status `[I]` ist
der kanonische CVE-Verletzer: Alle drei Achsen fehlen und es gibt keinen
Plan zur Formalisierung. Reife Praxis schließt jedes `[I]` durch eine
von drei Transformationen: beweisen → `[T]`/`[C]`, herabstufen → `[H]`
mit `@plan(...)` oder das Cog entfernen.

**Behebung.** Wenden Sie eine der drei obigen Transformationen an. Den
Status als `[I]` statt „todo“ oder „draft“ zu benennen erzwingt die
Entscheidung, anstatt stillen Verfall zuzulassen.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.3

**Prädikat.** Jede beobachter-markierte Ausgabe in der Audit-Chronik
muss in ihrem Behauptungsregister mit der Beobachterrolle
übereinstimmen.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §6.7 L6 + §16](../cve/articulation-hygiene.md)
ist eine Registerkollision über Beobachterrollen hinweg (z. B. eine
`EndUser`-Behauptung, die an einer Architektur-Shape-Behauptung im
`Architect`-Register hängt) ein stiller Defekt in der Audit-Chronik.
Abzugrenzen von [AP-029 MissedAdjoint](./mtac.md#ap-029): AP-029 löst bei
Architekturentscheidungen aus; AP-036 löst bei Prosa der Audit-Chronik
aus.

**Behebung.** Engen Sie entweder die Beobachterrolle auf eine zum
Behauptungsinhalt passende ein oder qualifizieren Sie die Behauptung so,
dass sie die Ebene angibt, über die sie quantifiziert. Dies ist ein
Artikulationsprüfkriterium; das aktuelle `verum audit --bundle` erbringt
keinen universellen L6-Beweis dieser Eigenschaft.

---

## AP-037 — BoundlessAudit {#ap-037}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.3

**Prädikat.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §14.6](../audit-protocol.md#purpose-termination)
terminiert das Audit relativ zu einem deklarierten `Purpose`. Ohne einen
solchen hat das Protokoll kein Haltekriterium und entartet zu endlosem
Feinschliff — für Turing-vollständige Systeme durch den Satz von Rice
unmöglich, für trainierte Modelle durch die natürliche Opazität
hochdimensionaler Gewichte unmöglich.

**Behebung.** Fügen Sie zu `@arch_module(...)` hinzu:

```verum
declarations: ShapeDeclarations {
    purpose: Some(Purpose {
        role: "...",
        k_min: CveThresholdK.FullWitness,        // oder TypedSchema, ReferenceImplBounded
        v_min: CveThresholdV.TypecheckPlusTests, // oder FullFormalProof, NamedCertification
        e_min: CveThresholdE.StructurallyReady,  // oder DeployedInOneEnv, FunctorialOnly
    }),
    ..ShapeDeclarations.empty()
}
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.3

**Prädikat.**
`(matches(Shape.lifecycle, Lifecycle::Theorem{..}) ∧ Shape.strict) ⇒ Shape.declarations.substrate.is_some()`.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §1.5](../cve/overview.md#substrate-disclosure)
gehört die Deklaration des kognitiven Substrats zur operationalen
Hygiene — CVE kennt seinen Modus und gibt sich nicht als universeller,
neutraler Apparat aus. Ein `[T]`-Cog im Strict-Modus ohne explizites
Substrat ist operational ununterscheidbar von einer vakuösen
Universalitätsbehauptung.

**Behebung.** Fügen Sie zu `@arch_module(...)` hinzu:

```verum
declarations: ShapeDeclarations {
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    // ... oder HolisticRelational, ActionCentric, TraditionTransmitting
    //     für Cogs in Nicht-Standard-Substratdomänen
    ..ShapeDeclarations.empty()
}
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Schweregrad:** Fehler im Strict-Modus, sonst Warnung · **Phase:** arch-check · **Stabil seit:** v0.3

**Prädikat.**
`(matches(Shape.lifecycle, Lifecycle::Theorem{..}) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

Die CHL-Domäne ist `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation { ... }` liegt **außerhalb** der CHL-Domäne.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §4.5](../cve/overview.md#anchoring-disclosure)
ist die CHL-Verankerung die am weitesten entwickelte der sieben
Verankerungen; die Ausweitung des CVE-Gesetzes auf andere Domänen
(Automatentheorie, Regelungstheorie, verteilte Protokolle, funktionale
Systeme, institutionelles Design) erfordert eine explizite Deklaration.
Ohne sie erbt das Artefakt stillschweigend eine CHL-Semantik, die es
nicht erfüllt.

**Behebung.** Fügen Sie zu `@arch_module(...)` hinzu:

```verum
declarations: ShapeDeclarations {
    anchoring: Some(FormalAnchoring.AutomataTheory),
    // ... oder ControlTheory, DistributedProtocols, FunctionalSystems,
    //     InstitutionalDesign, CustomAnchoring("..."), je nach
    //     tatsächlicher Formalisierungsdomäne
    ..ShapeDeclarations.empty()
}
```

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Schweregrad:** Fehler im Strict-Modus, sonst Warnung · **Phase:** arch-check · **Stabil seit:** v0.4

**Prädikat.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
wobei `self_path` der vollqualifizierte Modulpfad des Cogs ist.

**Warum das wichtig ist.** Gemäß der Artikulationshygiene in
[cve-architecture Spec §16](../cve/articulation-hygiene.md#self-reference-spec)
muss jede Selbst-X-Behauptung als `(Operator T_X, Fixpunkt Fix(T_X))`
mit einem zitierten Fixpunktklassen-Theorem neu artikuliert werden. Eine
bloße Selbst-X-Behauptung (ein Cog, das sich selbst in `composes_with`
zitiert, eine Capability, die auf das eigene Holon des Cogs zielt, eine
Verfassung, die ihren eigenen Änderungsprozess ratifiziert) ist
operational ununterscheidbar von einer Russell-Paradoxon-Konstruktion:
Der Auditor der Kette kann einen legitimen Fixpunkt ohne den Zeugen
nicht von einer zirkulären Selbstreferenz unterscheiden. AP-040 schließt
die [offene Architekturrevisions-Invariante **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Erkennungsumfang.** Die Prüfung untersucht drei textuelle Oberflächen:

1. `shape.composes_with` — direkte Selbstzitation (am häufigsten).
2. `shape.exposes` und `shape.requires` — Capability-Ziele
   (`Read`/`Write`-Ressourcen-Tags, `Custom`-Capability-Tags), deren
   Zieltext den eigenen Pfad des Cogs enthält. Beispiele:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`,
     deklariert vom Cog `synarc.governance.constitution` → Selbst-X
     über Capability-Ziel.
   - `Capability.CustomCapability("synarc:holon/<self>")`, deklariert
     vom Cog, dessen Pfad zu `<self>` passt → Selbst-X über
     benutzerdefinierten Tag.
3. Die Prüfung arbeitet auf **Zeichenkettenebene**, nicht semantisch;
   sie fängt die bloße Behauptung ab. Subtile semantische Selbstreferenz
   (z. B. ein Cog, das auf ein anderes Cog verweist, welches auf das
   erste verweist) wird durch AP-003 `DependencyCycle` begrenzt.

**Behebung.** Fügen Sie `declarations.self_reference: Some(...)` zu
`@arch_module(...)` hinzu:

```verum
declarations: ShapeDeclarations {
    self_reference: Some(SelfReferenceWitness {
        operator:       "path.to.operator_cog",     // T_X
        fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
        fixpoint_class: FixpointClass.Banach,
        //          // oder Tarski / Adamek / CustomFixpoint("...")
    }),
    ..ShapeDeclarations.empty()
}
```

Das Operator-Cog muss einen Lifecycle ≥ `Conditional` besitzen und die
zitierte Fixpunktklassen-Verpflichtung entlasten. Die Fixpunktklasse
benennt, welches Theorem Existenz (und wo zutreffend Eindeutigkeit)
von `Fix(T_X)` abschließt:

| Klasse | Theorem | Wann zu zitieren |
|--------|---------|------------------|
| `Banach` | Banachscher Fixpunktsatz | kontrahierender Operator auf vollständigem metrischem Raum |
| `Tarski` | Tarski-Knaster | monotoner Operator auf vollständigem Verband |
| `Adamek` | Satz von Adámek über initiale Algebren | stetiger Funktor auf kovollständiger Kategorie |
| `CustomFixpoint(citation)` | vom Benutzer zitiertes Theorem | erfordert `@framework(...)`-Attribut |

**Ausgearbeitetes Beispiel.** Ein Verfassungsänderungs-Cog ohne Zeugen
vs. mit Zeugen:

```verum
// Löst AP-040 im Strict-Modus aus:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELBST
    strict:        true,
    // declarations ausgelassen
)
module synarc.governance.constitution;
```

```verum
// Zugelassen (Verfassung als Fixpunkt des Änderungsoperators):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    declarations: ShapeDeclarations {
        self_reference: Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: FixpointClass.Banach,
        }),
        ..ShapeDeclarations.empty()
    },
)
module synarc.governance.constitution;
```

Die zweite Form re-artikuliert das bloße Selbst-X als «die Verfassung
ist der eindeutige Fixpunkt des Änderungsoperators nach dem Satz von
Banach». Das Änderungsoperator-Cog entlastet die
Kontraktionskoeffizienten-Schranke; AP-040 lässt das Cog zu, weil der
Zeuge vorhanden ist.

---

## Siehe auch {#see-also}

- [Übersicht des Anti-Pattern-Katalogs](./overview.md) — die
  Übersichtsseite mit der vollständigen 40-Einträge-Tabelle.
- [Capability- und Kompositionskern (AP-001..AP-010)](./classical.md)
- [Modal-temporale Anti-Patterns (AP-027..AP-032)](./mtac.md)
- [Reflexionsturm](../../verification/reflection-tower) — zur
  Grundlage in MSFS-Theorem 5.1 für die `LAbs`-Behauptung von AP-011.
- [Drei-Stufen-Referenzmodell](../../language/memory-model) — zur
  Linearitätsdisziplin von AP-016 `CapabilityDuplication`.
- [CVE-Übersicht](../cve/overview.md) — die Primitive der
  cve-architecture-Spec, die das CVE-AH-Band (AP-033..AP-040)
  operationalisiert.
- [Audit-Protokoll — Terminierung durch Purpose](../audit-protocol.md#purpose-termination)
  — das tragende Konzept des CVE-AH-Bands für AP-037.
- [Artikulationshygiene §8 — Selbstreferenz](../cve/articulation-hygiene.md#self-reference-spec)
  — die Operator+Fixpunkt-Disziplin hinter AP-040.
- [Chronik der Architekturrevisionen §7 — R4-Abschluss](../cve/architectural-revisions.md)
  — die offene Invariante, die AP-040 schließt.
