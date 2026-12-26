---
sidebar_position: 3
title: "Grenz-/Lifecycle-/Capability-Ontologie + CVE-Artikulationshygiene (AP-011..AP-026 + AP-033..AP-040)"
description: "Anti-Patterns für Grenz-, Lifecycle- und Capability-Ontologie (AP-011..AP-026) sowie das Band der CVE-Artikulationshygiene (AP-033..AP-040): Stratum-Zulässigkeit, Grenzinvarianten, Nachrichtendeklarationen, Authentifizierung, Determinismus, Capability-Varianten, Lifecycle-Transitivität, Deklarations-Drift, Fundament-Ausrichtung und CVE-Artikulationsdisziplin."
slug: "/de/docs/architecture-types/anti-patterns/articulation"
locale: "de"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Grenz-/Lifecycle-/Capability-Ontologie + CVE-Artikulationshygiene (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Diese Seite deckt **24 Anti-Patterns** aus zwei Bändern ab:

- **AP-011..AP-026 (16 Patterns)** — Grenz-, Lifecycle- und
  Capability-Ontologie. Sie betreffen die **Capability-Ontologie** (lineare /
  affine / relevante / unbeschränkte Varianten), die **Grenzdisziplin**
  (Nachrichtendeklarationen, Authentifizierung, Invarianten) sowie die
  **Lifecycle-/Fundament-Transitivität** (transitive Zitationsketten, Drift
  zwischen Deklaration und Rumpf, Ausrichtung zwischen Fundament und Inhalt).
- **AP-033..AP-040 (8 Patterns)** — CVE-Artikulationshygiene. Sie betreffen die
  Art und Weise, wie Cogs ihre konstruktive / verifizierbare / ausführbare
  Entlastung *artikulieren*: Verwendung zurückgezogener Zitate, Hypothese ohne
  Reifungsplan, Interpretation im reifen Korpus, Beobachter-Impersonation,
  grenzenloses Audit, implizites Substrat, Überdehnung der Verankerung und
  Selbstreferenz ohne expliziten Operator-Zeugen.

Patterns auf dieser Seite lösen entweder bei **arch-check** aus (Prädikate pro
Cog über `Shape` und [`DiagnosticContext`](../../reference/glossary)) oder bei
**post-arch** (transitive Prädikate, die den Cog-Graphen durchlaufen).

Jeder Eintrag paraphrasiert das in
`crates/verum_kernel/src/arch_anti_pattern.rs` durchgesetzte Prädikat. Für den
vollständigen 46-Pattern-Katalogindex siehe
[Anti-Pattern-Übersicht](./overview.md) und [Katalogindex](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** ontology

**Prädikat.** `Shape.stratum ≠ MsfsStratum.LAbs`. Ein Cog, das
`stratum: MsfsStratum.LAbs` deklariert, verletzt AFN-T α (MSFS-Theorem 5.1):
Das absolute Fundament-Stratum ist konstruktionsbedingt uniform leer.

**Warum das wichtig ist.** `LAbs` ist der Marker „außerhalb der Hierarchie“ der
MSFS-Hierarchie; ein Cog, das eine Zugehörigkeit zu `LAbs` *behauptet*,
behauptet etwas, das AFN-T α widerlegt. Die Prüfung schützt den
[Reflexionsturm](../../verification/reflection-tower) vor stillschweigender
Stratum-Korruption.

**Behebung.** Ändern Sie das Stratum entsprechend der tatsächlichen Position
des Cogs im Moduliraum in eines aus `{LFnd, LCls, LClsTop}`.

---

## AP-012 — InvariantViolation {#ap-012}

**Schweregrad:** Fehler · **Phase:** post-arch · **Band:** ontology

**Prädikat.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. Jede in `preserves`
deklarierte `BoundaryInvariant` (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`,
`CustomInvariant(Text)`) muss durch die Implementierung des Cogs erhalten
bleiben.

**Warum das wichtig ist.** Grenzinvarianten sind der Vertrag, den beide Seiten
festschreiben. Eine Grenze, die `AllOrNothing` *deklariert*, aber
Teilzustands-Datenverkehr zulässt, weist eine unkorrekte Transaktionssemantik
auf — nachgelagerte Konsumenten verlassen sich darauf, dass der Vertrag
eingehalten wird.

**Behebung.** Entfernen Sie entweder die Invariante aus `preserves` (räumen Sie
den gelockerten Vertrag ein) oder strukturieren Sie den Rumpf so um, dass er
sie einhält (etwa durch Kapselung von Zustandsänderungen in einen Koordinator
oder ein Zwei-Phasen-Commit).

---

## AP-013 — DanglingMessageType {#ap-013}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** ontology

**Prädikat.** `DiagnosticContext.dangling_message_types.is_empty()`. Jeder
modulübergreifende Nachrichtentyp, der vom Rumpf des Cogs gesendet oder
empfangen wird, muss in der `messages_in`- oder `messages_out`-Liste der Grenze
deklariert sein.

**Warum das wichtig ist.** Undeklarierter modulübergreifender Datenverkehr
verursacht stillen Schema-Drift: Konsumenten können nicht validieren, was die
Kante überschreitet, und der Auditor kann die Kompatibilität zwischen Sender
und Empfänger nicht verifizieren.

**Behebung.** Nehmen Sie jeden grenzüberschreitenden Typ als deklarierten
`MessageType` in die `messages_in`-/`messages_out`-Liste der Grenze auf (zum
Beispiel `MessageType.TypedMessage(name, schema_hash)` in
`core.architecture.types`), gepaart mit einem typisierten `WireEncoding`
(`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)` oder `MsgPack`;
vermeiden Sie unbegründetes `RawBytes`).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** ontology

**Prädikat.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (geprüft über
`DiagnosticContext.network_boundaries_without_auth`). Jede Netzwerkgrenze muss
`BoundaryInvariant.AuthenticatedFirst` deklarieren.

**Warum das wichtig ist.** Netzwerkverkehr ohne Authenticated-First lässt
unauthentifizierte Befehle über Vertrauensgrenzen hinweg zu. Die Prüfung macht
die Peer-Authentifizierung vor der Nutzlastverarbeitung zu einer expliziten
architektonischen Anforderung.

**Behebung.** Fügen Sie `BoundaryInvariant.AuthenticatedFirst` der
`invariants`-Liste der Grenze hinzu und verdrahten Sie den entsprechenden
Authentifizierungsmechanismus (mTLS, TLS-Client-Zertifikate,
OAuth2-Bearer-Tokens oder SPIFFE-Identitäten).

---

## AP-015 — DeterministicViolation {#ap-015}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** ontology

**Prädikat.** `DiagnosticContext.deterministic_violations.is_empty()`. Keine mit
`@deterministic` annotierte Funktion darf nicht-deterministische Primitive
aufrufen (Systemzeit, Zufallszahlengenerierung, Dateisystem-mtime oder
Netzwerkreihenfolge).

**Warum das wichtig ist.** `@deterministic`-Funktionen tragen
Replay-Verifikation und deterministische Simulationstests (DST): Ihre Ausgabe
muss über Läufe, Hosts und Taktdomänen hinweg eine reine Funktion ihrer
Eingaben und des Seeds sein.

**Behebung.** Entfernen Sie entweder `@deterministic` oder injizieren Sie die
nicht-deterministische Abhängigkeit explizit als
[Kontext](../../language/context-system) (`using [Clock, Rng]`) oder Parameter
und liefern Sie in Tests eine deterministische Implementierung.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** ontology

**Prädikat.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (geprüft über
`DiagnosticContext.linear_capability_duplications`). Eine lineare Capability
(`@quantity(1)`) darf pro Bindung höchstens einmal konsumiert werden.

**Warum das wichtig ist.** Linearität bedeutet Multiplizität 1; eine lineare
Capability zweimal zu verwenden entspricht dem Erzeugen einer neuen Capability
und verletzt die substrukturelle Logikdisziplin, die der ATS-V-Ressourcenbuchhaltung
zugrunde liegt.

**Behebung.** Konsumieren Sie die Capability genau einmal, heben Sie die Bindung
von `@quantity(1)` auf `@quantity(omega)` an, sofern Duplikation zulässig ist,
oder verwenden Sie einen expliziten Split-Kombinator, falls die Ressource eine
Partitionierung unterstützt.

---

## AP-017 — OrphanCapability {#ap-017}

**Schweregrad:** Warnung · **Phase:** arch-check · **Band:** ontology

**Prädikat.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (geprüft über
`DiagnosticContext.relevant_capability_orphans`). Eine in `requires` deklarierte
relevante Capability muss im Rumpf des Cogs mindestens einmal ausgeübt werden.

**Warum das wichtig ist.** Relevante Capabilities tragen einen
Mindestens-einmal-Vertrag. Eine ungenutzte relevante Capability deutet entweder
auf toten Code oder auf eine veraltete `requires`-Deklaration hin, die mehr
beansprucht, als das Cog tatsächlich benötigt.

**Behebung.** Entfernen Sie entweder die verwaiste Capability aus `requires`
oder ergänzen Sie die fehlende Konsumstelle im Rumpf.

---

## AP-018 — MissingHandoff {#ap-018}

**Schweregrad:** Fehler · **Phase:** post-arch · **Band:** ontology

**Prädikat.** Für jede Komposition `A ⊗ B` gilt `B.requires ⊆ A.exposes`
(geprüft über `DiagnosticContext.composition_handoff_gaps`). Jede Capability,
die ein Peer-Cog in `composes_with` verlangt, muss bei der Übergabe exponiert
werden.

**Warum das wichtig ist.** Die Komposition `A ⊗ B` kann nicht typgeprüft werden,
wenn ein Peer Capabilities verlangt, die das sendende Cog nicht exponiert;
nicht verzeichnete Übergaben verbergen den Capability-Fluss vor dem Auditor.

**Behebung.** Fügen Sie die fehlende Capability zu `exposes` hinzu oder
entfernen Sie den Peer aus `composes_with` und leiten Sie über ein
Zwischen-Cog, das die Übergabe bereitstellt.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Schweregrad:** Fehler · **Phase:** post-arch · **Band:** ontology

**Prädikat.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (geprüft über `DiagnosticContext.foundation_downgrades`).
Eine Beweiskette — direkt oder transitiv — darf das Fundament zwischen
Schritten nicht stillschweigend ohne explizite Funktor-Brücke herabstufen.

**Warum das wichtig ist.** Das Komponieren mit einem Peer, dessen Fundament
strikt schwächer ist, stuft tragende Beweise stillschweigend herab. Im
transitiven Fall kann eine mehrstufige Kette wie `Cubical → HoTT → ZFC` lokal
plausibel wirken und dennoch Ende zu Ende Fundamente herabstufen.

**Implementierung.** Die Prüfung läuft sowohl auf der direkten
Ein-Hop-Kantenoberfläche als auch auf der transitiven Ebene, gestützt auf
`verum_kernel::arch_transitive::for_each_transitive_peer`. Indirekte
Verletzungen erscheinen in `PhaseInputs.foundation_downgrades` mit `depth ≥ 2`;
der AP-019-Prüfer konsumiert beide Quellen. Siehe
[Audit-Protokoll → Transitive Peer-Auflösungsschicht](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Behebung.** Fügen Sie eine über `@framework(bridge_corpus, ...)` oder
`@arch_corpus(foundation_bridges: [...])` zitierte Funktor-Brücke hinzu oder
richten Sie die gesamte Beweiskette an einem kompatiblen Fundament aus.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** ontology

**Prädikat.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (geprüft über
`DiagnosticContext.time_bound_leaks`). Eine `Capability.TimeBound` darf nicht
über ihre deklarierte TTL hinaus verwendet werden.

**Warum das wichtig ist.** Eine zeitlich begrenzte Capability nach ihrem
deklarierten Ablauf zu verwenden ist das Capability-Lebensdauer-Äquivalent zu
einem Use-after-Free: Der Aussteller ging davon aus, dass die Berechtigung vor
der Ausführung der Aufrufstelle abläuft.

**Behebung.** Engen Sie entweder den ausstellenden Geltungsbereich ein oder
passen Sie die TTL an das Verwendungsfenster an, oder lagern Sie die späte
Operation in ein eigenes Cog aus, das eine frische zeitlich begrenzte
Capability erwirbt.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Schweregrad:** Warnung · **Phase:** arch-check · **Band:** ontology

**Prädikat.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (geprüft über
`DiagnosticContext.persistence_mismatches`). Eine Deklaration von
`Capability.Persist` muss Operationen mit dauerhafter Semantik entsprechen.

**Warum das wichtig ist.** `Capability.Persist(PersistenceMedium.Disk(path))`
(oder `capability_persist_disk(path)`) für einen Schreibvorgang in einen
In-Memory-Puffer zu deklarieren übertreibt die Dauerhaftigkeitsgarantie: Die
Audit-Chronik verzeichnet dauerhafte Persistenz, obwohl sich der Zustand beim
Prozessende verflüchtigt.

**Behebung.** Fügen Sie der Operation entweder die Dauerhaftigkeitsbarriere
hinzu (fsync, Datenbank-Commit oder Anhängen an ein dauerhaftes Log) oder
ersetzen Sie `Persist` durch eine nicht-dauerhafte Capability wie `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Schweregrad:** Fehler · **Phase:** post-arch · **Band:** ontology

**Prädikat.** `DiagnosticContext.capability_laundering_chain_length < 2`.
Mehrstufige Privilegienerhöhungsketten (wie `Escalate → Persist → Network`)
über Zwischen-Cogs ohne explizite Rechtfertigung je Hop werden abgewiesen.

**Warum das wichtig ist.** Capability-Wäsche ist das architektonische Analogon
zur mehrstufigen Privilegienerhöhung: Das am Ende der Kette tatsächlich
ausgeübte Privileg übersteigt das, was irgendeine einzelne Deklaration
explizit rechtfertigt.

**Behebung.** Machen Sie jeden privilegienerhöhenden Hop in den
`composes_with`-/`exposes`-Listen des sendenden Cogs und der `requires`-Liste
des empfangenden Cogs explizit, oder fassen Sie die Kette an einer einzigen
prüfbaren Eskalationsstelle zusammen.

---

## AP-023 — FoundationForgery {#ap-023}

**Schweregrad:** Fehler · **Phase:** post-arch · **Band:** ontology

**Prädikat.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation` muss zu dem Axiomenkorpus passen, der von
`@framework(...)`-Deklarationen innerhalb des Cogs zitiert wird.

**Warum das wichtig ist.** Ein Cog, das `foundation: Foundation.Hott`
deklariert und zugleich Axiome zitiert, die ZFC erfordern, importiert Annahmen
aus dem falschen metatheoretischen Universum und macht den lokalen Beweiskorpus
inkonsistent.

**Behebung.** Gleichen Sie entweder den zitierten Korpus an das deklarierte
Fundament an, ändern Sie `Shape.foundation` passend zum zitierten Korpus oder
fügen Sie eine explizite Fundament-Brücke ein.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Schweregrad:** Fehler · **Phase:** post-arch · **Band:** ontology

**Prädikat.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Ein Cog darf nicht transitiv ein
Artefakt mit strikt niedrigerem Lifecycle-Rang zitieren (eine Verletzung löst
immer dann aus, wenn ein erreichbares End-Cog `lc.rank() < self_rank` erfüllt).
Dies hebt [AP-009 LifecycleRegression](./classical.md#ap-009) auf mehrstufige
Ketten an.

**Warum das wichtig ist.** Ein Theorem `[T]`, das ein Conditional `[C]`
zitiert, welches seinerseits eine Hypothese `[H]` oder Interpretation `[I]`
zitiert, ruht dennoch auf unbewiesenen Grundlagen, selbst wenn die direkte
Zitation harmlos wirkt.

**Implementierung.** Geprüft über
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`,
einen Tiefensuch-Walker über `Session.arch_shape_registry` mit Zyklenprävention
und `MAX_TRANSITIVE_DEPTH = 32`. Regressionen der Tiefe 1 werden von AP-009
abgefangen; mehrstufige Ketten (`depth ≥ 2`) erscheinen in
`PhaseInputs.transitive_lifecycle_regressions` unter Beibehaltung des
Zwischen-Cog-Pfads.

**Behebung.** Bringen Sie jedes Glied der Kette mindestens auf den Rang des
zitierenden Artefakts oder ziehen Sie die zitierende Abhängigkeit zurück bzw.
stufen Sie sie herab.

---

## AP-025 — DeclarationDrift {#ap-025}

**Schweregrad:** Warnung (Fehler für fehlerhaft formatierte AT-5-`consumes`-Einträge) · **Phase:** arch-check · **Band:** ontology

**Prädikat.** `Shape == infer_shape(body(cog))` (geprüft über
`DiagnosticContext.declaration_drift`), und jeder Eintrag in `Shape.consumes`
muss dem Muster `<resource>/<positive_int> <unit>` mit
`unit ∈ {bytes, ops, ms, ns}` entsprechen (geprüft durch
`check_consumes_format_v`, das `AP-025` mit Schweregrad `Error` ausgibt).

**Warum das wichtig ist.** Deklarations-Drift bedeutet, dass der
`@arch_module(...)`-Fingerabdruck von dem abweicht, was der Rumpf tatsächlich
tut — entweder werden verwendete Capabilities ausgelassen (verdeckte Oberfläche)
oder ungenutzte beansprucht (veralteter Fußabdruck). Frei formatierte
`consumes`-Zeichenketten brechen zudem die nachgelagerte Ressourcenbuchhaltung.

**Behebung.** Aktualisieren Sie `@arch_module(...)` passend zum inferierten
Shape (oder passen Sie den Rumpf an die Deklaration an) und schreiben Sie jeden
`consumes`-Eintrag in die kanonische Form um (zum Beispiel
`"randomness/16384 bytes"` oder `"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** ontology

**Prädikat.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Jedes im Rumpf verwendete
fundamentspezifische Konstrukt muss zum deklarierten Fundament des Cogs oder zu
einem direkt davon subsumierten Fundament gehören (Identität, `Mltt → Cic`,
`Hott → Cubical`).

**Warum das wichtig ist.** Während AP-023 Fundamentfälschung auf der Ebene von
Deklaration und Korpus prüft, fängt AP-026 fremde Fundamentkonstrukte im Rumpf
selbst ab (etwa reine CIC-Eliminatoren in einem als HoTT deklarierten Cog ohne
Brücke).

**Behebung.** Fügen Sie entweder eine Fundament-Brücke für das Konstrukt ein,
ändern Sie `Shape.foundation` in ein Fundament, das es subsumiert, oder
schreiben Sie den Rumpf mit Konstrukten um, die im deklarierten Fundament nativ
sind.

---

## Band der CVE-Artikulationshygiene (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

Das Band der CVE-Artikulationshygiene operationalisiert die tragenden Konzepte
der [CVE-Architektur](../cve/overview.md): die
[drei Bedeutungen der E-Achse](../cve/three-axes.md#three-senses), die
[Artikulationsdisziplin der sieben Symbole](../cve/seven-symbols.md), die
[Offenlegung des kognitiven Substrats](../cve/overview.md#substrate-disclosure),
die [formale Verankerungsgrenze](../cve/overview.md#anchoring-disclosure), die
[Audit-Terminierung über den deklarierten Zweck](../cve/overview.md#purpose-disclosure),
die L6-Registerdisziplin sowie die Operator-plus-Fixpunkt-Regel für
Selbstreferenz. AP-040 erzwingt die
[Architekturrevisions-Invariante **R4**](../cve/architectural-revisions.md).

Patterns in diesem Band lösen entweder bei **arch-check** aus (Prädikate pro
Cog, die `Shape.lifecycle` und `Shape.declarations` inspizieren) oder bei
**post-arch** (Graph- und Chronikprüfungen).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Schweregrad:** Fehler · **Phase:** post-arch · **Band:** cve-ah

**Prädikat.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. Kein aktives (nicht zurückgezogenes)
Cog darf ein `[✗]`-`Lifecycle.Retracted`-Cog zitieren.

**Warum das wichtig ist.** Abzugrenzen von
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 löst allgemein bei
Rangregression aus; AP-033 löst gezielt bei einer `[✗]`-Zitation aus,
unabhängig vom Rang des zitierenden Cogs. Das Feld `reason` der Zurückziehung
ist tragend — stillschweigendes Zitieren untergräbt die Negativbeispiel-Rolle
der Audit-Chronik gemäß
[cve-architecture Spec §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Behebung.** Entfernen Sie das Zitat oder migrieren Sie auf das im
Zurückziehungseintrag deklarierte Ersatzartefakt.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Schweregrad:** Fehler im Strict-Modus, sonst Warnung · **Phase:** arch-check · **Band:** cve-ah

**Prädikat.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)
trägt eine `[H]`-Hypothese eine strukturelle Verpflichtung auf einen
artikulierten Reifungspfad. Ohne `@plan(...)` degradiert das Cog operational zu
`[I]` Interpretation — einem unbenannten CVE-Verletzer.

**Behebung.** Fügen Sie `@plan(target: "...", milestones: [...])` zum Cog hinzu
oder stufen Sie explizit auf `Lifecycle.Interpretation("...")` herab.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** cve-ah

**Prädikat.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself)
dürfen reife oder strikte Korpora null `[I]`-Einträge enthalten. Der Status
`[I]` markiert, dass alle drei CVE-Achsen ohne Formalisierungsplan fehlen.
Schließen Sie jedes `[I]`, indem Sie es beweisen (`[T]`/`[C]`), mit
`@plan(...)` zu `[H]` herabstufen oder das Cog entfernen.

**Behebung.** Wenden Sie eine der drei obigen Transformationen an, statt
`[I]`-Einträge in strikten oder reifen Korpora zu belassen.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Schweregrad:** Fehler · **Phase:** post-arch · **Band:** cve-ah

**Prädikat.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Jede beobachter-markierte Ausgabe in der Audit-Chronik muss in ihrem
Behauptungsregister mit der deklarierten Beobachterrolle übereinstimmen.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §6.7 L6 + §16](../cve/articulation-hygiene.md) führt eine
Registerkollision über Beobachterrollen hinweg (zum Beispiel eine
`EndUser`-Behauptung, die an einer Architektur-Shape-Behauptung im `Auditor`-
oder `Architect`-Register hängt) einen stillen Defekt in die Audit-Chronik ein.
Abzugrenzen von [AP-029 MissedAdjoint](./mtac.md#ap-029): AP-029 löst bei
ungepaarten Refactorings aus; AP-036 löst bei Beobachter-/Register-Fehlanpassungen
in der Chronikprosa aus.

**Behebung.** Engen Sie entweder die Beobachterrolle auf eine zum
Behauptungsinhalt passende ein oder qualifizieren Sie die Behauptung so, dass
sie die Ebene angibt, über die sie quantifiziert. Dies ist ein
Artikulationsprüfkriterium; `verum audit --bundle` erbringt keinen universellen
L6-Beweis dieser Eigenschaft.

---

## AP-037 — BoundlessAudit {#ap-037}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** cve-ah

**Prädikat.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §14.6](../audit-protocol.md#purpose-termination)
terminiert ein Audit relativ zu einem deklarierten `Purpose`. Ohne einen
solchen hat das Protokoll kein Haltekriterium und entartet zu endlosem
Feinschliff.

**Behebung.** Fügen Sie einen `Purpose` in `@arch_module(declarations: ...)`
hinzu:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // oder TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // oder FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // oder DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Schweregrad:** Fehler · **Phase:** arch-check · **Band:** cve-ah

**Prädikat.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §1.5](../cve/overview.md#substrate-disclosure) gehört
die Deklaration des kognitiven Substrats zur operationalen Hygiene — CVE legt
seinen analytischen Modus offen, statt sich als neutralen universellen Apparat
darzustellen.

**Behebung.** Fügen Sie `substrate` zu `@arch_module(declarations: ...)` hinzu:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... oder HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Schweregrad:** Fehler im Strict-Modus, sonst Warnung · **Phase:** arch-check · **Band:** cve-ah

**Prädikat.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

Die CHL-Domäne ist `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation(name, corpus)` liegt **außerhalb** der CHL-Domäne.

**Warum das wichtig ist.** Gemäß
[cve-architecture Spec §4.5](../cve/overview.md#anchoring-disclosure) erfordert
die Ausweitung des CVE-Gesetzes über die Curry-Howard-Lawvere-Verankerung
hinaus (Automatentheorie, Regelungstheorie, verteilte Protokolle, funktionale
Systeme, institutionelles Design) eine explizite Deklaration, damit das
Artefakt nicht stillschweigend eine CHL-Semantik erbt, die es nicht erfüllt.

**Behebung.** Geben Sie `anchoring` innerhalb von `ShapeDeclarations` an,
wann immer ein `Lifecycle.Theorem(...)`-Cog unter einem benutzerdefinierten
Nicht-CHL-Fundament operiert. Da `verum_kernel::arch_parse::parse_foundation`
in `@arch_module(foundation: ...)` derzeit nur die sechs kanonischen
CHL-Varianten (`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)
akzeptiert und `CustomFoundation(...)` mit `ArchParseError.UnknownVariant`
ablehnt, wird ein benutzerdefiniertes Fundament programmatisch auf `ModuleShape`
konstruiert (oder über `@framework(<corpus>, "<citation>")` neben der
Attributdeklaration zitiert):

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... oder ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

Wenn Sie `@arch_module(...)` auf einem Modul verwenden, dessen externer
Korpus außerhalb von CHL liegt, fügen Sie `@framework(dfa_corpus, "...")`
hinzu und deklarieren Sie
`declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
direkt am Attribut.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Schweregrad:** Fehler im Strict-Modus, sonst Warnung · **Phase:** arch-check · **Band:** cve-ah

**Prädikat.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
wobei `self_path` der vollqualifizierte Modulpfad des Cogs ist
(`DiagnosticContext.self_module_path`; bei leerem Pfad wird die Erkennung
übersprungen).

**Warum das wichtig ist.** Gemäß der Artikulationshygiene in
[cve-architecture Spec §16](../cve/articulation-hygiene.md#self-reference-spec)
muss jede Selbst-X-Behauptung als `(Operator T_X, Fixpunkt Fix(T_X))` mit einem
zitierten Fixpunktklassen-Theorem neu artikuliert werden. Eine bloße
Selbst-X-Behauptung (ein Cog, das sich selbst in `composes_with` zitiert oder
in einer Capability auf seinen eigenen Pfad zielt) lässt sich ohne den Zeugen
nicht von einer unkorrekten zirkulären Konstruktion unterscheiden. AP-040
erzwingt die
[Architekturrevisions-Invariante **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Erkennungsumfang.** Die Prüfung untersucht drei textuelle Oberflächen:

1. `shape.composes_with` — direkte Selbstzitation.
2. `shape.exposes` und `shape.requires` — `Read`-/`Write`-Ressourcen-Tags und
   `CustomCapability`-Tags, deren Zieltext `self_path` enthält:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`,
     deklariert von `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")`, deklariert von dem
     Cog, dessen Pfad zu `<self>` passt.
3. Die Prüfung arbeitet auf **Zeichenkettenebene**, nicht semantisch; Zyklen
   über mehrere Cogs werden durch
   [AP-003 `DependencyCycle`](./classical.md#ap-003) abgefangen.

**Behebung.** Fügen Sie `declarations.self_reference: Maybe.Some(...)` zu
`@arch_module(...)` hinzu und verwenden Sie einen der Smart-Konstruktoren von
`FixpointClass` aus `core.architecture.types` (geparst von
`verum_kernel::arch_parse::parse_fixpoint_class`):

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // oder fixpoint_class_tarski() / fixpoint_class_adamek()
            // oder fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` ist ein Record `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }`, dessen
Smart-Konstruktoren das Theorem auswählen, das Existenz (und wo zutreffend
Eindeutigkeit) von `Fix(T_X)` entlastet:

| Smart-Konstruktor | `FixpointTheorem` | Kategorie & Endomorphismusklasse |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Vom Benutzer zitiertes Theorem (erfordert `@framework(...)`) |

Das Operator-Cog muss einen Lifecycle ≥ `Conditional` besitzen und die zitierte
Fixpunktklassen-Verpflichtung entlasten.

**Ausgearbeitetes Beispiel.** Ein Verfassungsänderungs-Cog ohne Zeugen vs. mit
Zeugen:

```verum
// Löst AP-040 im Strict-Modus aus:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELBST
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations ausgelassen
)
module synarc.governance.constitution;
```

```verum
// Zugelassen (Verfassung als Fixpunkt des Änderungsoperators):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Die zweite Form re-artikuliert das bloße Selbst-X als eindeutigen Fixpunkt von
`synarc.governance.amendment_operator` nach dem Banachschen Fixpunktsatz. Das
Änderungsoperator-Cog entlastet die Kontraktionskoeffizienten-Schranke; AP-040
lässt das Cog zu, weil der Zeuge vorhanden ist.

---

## Siehe auch {#see-also}

- [Übersicht des Anti-Pattern-Katalogs](./overview.md) — Übersichtsseite mit
  der vollständigen 46-Einträge-Tabelle und dem Band für Beweisehrlichkeit
  (AP-041..AP-046).
- [Capability- und Kompositionskern (AP-001..AP-010)](./classical.md)
- [Modal-temporale Anti-Patterns (AP-027..AP-032)](./mtac.md)
- [Reflexionsturm](../../verification/reflection-tower) — Grundlage in
  MSFS-Theorem 5.1 für AP-011 (`LAbs`).
- [Drei-Stufen-Referenzmodell](../../language/memory-model) — substrukturelle
  Disziplin im Zusammenhang mit AP-016 `CapabilityDuplication`.
- [CVE-Übersicht](../cve/overview.md) — Primitive, die durch das CVE-AH-Band
  (AP-033..AP-040) operationalisiert werden.
- [Audit-Protokoll — Terminierung durch Purpose](../audit-protocol.md#purpose-termination)
  — Terminierungsdisziplin für AP-037.
- [Artikulationshygiene — Selbstreferenz](../cve/articulation-hygiene.md#self-reference-spec)
  — Operator+Fixpunkt-Disziplin hinter AP-040.
- [Chronik der Architekturrevisionen — R4-Abschluss](../cve/architectural-revisions.md)
  — durch AP-040 erzwungene Invariante.
