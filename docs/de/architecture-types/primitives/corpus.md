---
sidebar_position: 10
title: "Corpus — Cog-übergreifende Primitive"
description: "Die Korpus-Seite von ATS-V: CorpusInvariant-Varianten, @arch_corpus-Deklarationen, transitiver Peer-Walker (AP-019 / AP-024) und Foundation-übergreifende Brücken. Das Architekturprimitiv eine Ebene über dem einzelnen Cog-Shape."
slug: "/de/docs/architecture-types/primitives/corpus"
locale: "de"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — Cog-übergreifende Primitive {#corpus-cross-cog-primitives}

Die acht Cog-bezogenen Primitive ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
beschreiben die architektonische Absicht eines *einzelnen Cogs*. Manche
Architekturdefekte sind jedoch nicht auf ein einzelnes Cog beschränkt: Sie
manifestieren sich erst, wenn zwei oder mehr Cogs komponieren. Die
**Corpus-Primitive** bilden die Maschinerie für diese Cog-übergreifenden
Prüfungen.

Diese Seite vervollständigt den Primitiv-Katalog. Während die
Cog-bezogenen Primitive beantworten „Wie sieht *dieses* Cog aus?“,
beantworten die Corpus-Primitive „Wie sieht der *gesamte Graph aus Cogs* im
Zusammenspiel aus?“

## 1. Warum ein eigenes Primitiv {#1-why-a-separate-primitive}

Cog-bezogene `@arch_module(...)`-Prüfungen greifen während der eigenen
Kompilierung des Cogs — Capability-Disziplin, Lifecycle-Integrität und der
46-Muster-Katalog (`AP-001`..`AP-046`) architektonischer Defekte. Doch ein
Cog kann für sich allein nicht wissen:

- ob seine `composes_with`-Kette einen mehrstufigen Zyklus bildet,
- ob die von ihm beanspruchte Foundation mit jedem transitiv erreichbaren
  Cog *konsistent* ist,
- ob die Capabilities in `requires` irgendwo im Korpus von einem Cog
  *exponiert* werden (oder als extern registriert sind),
- ob ein zwei oder mehr Hops entferntes Cog den Lifecycle unter den Rang
  herabstuft, den dieses Cog beansprucht.

Jede dieser Fragen betrifft eine emergente Eigenschaft des gesamten
Kompositionsgraphen. ATS-V modelliert sie mit dem Attributschema
`@arch_corpus(...)` und `verum_kernel::arch_corpus::verify_corpus`
(ausgeführt durch Kernel-Tests und `verum audit --arch-discharges` über
`arch_probe`), flankiert vom korpusweiten CLI-Walker
`verum audit --arch-corpus`. (Derzeit hat `parse_arch_corpus` noch keine
Compiler-/CLI-Aufrufer, und `verum audit --arch-corpus` führt die
Cog-bezogene Anti-Pattern-Engine über annotierten Modulen aus, statt
`verify_corpus` direkt aufzurufen.) Die Verum-seitige Oberfläche liegt in
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
die Kernel-seitige Implementierung liegt in
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Die vier kanonischen Korpus-Invarianten {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

Die Größe des Registers ist auf exakt **4** fixiert (durchgesetzt durch
`corpus_invariant_roster_size_invariant()` auf Verum-Seite und
`architectural_pin_4_invariants_in_canonical_list` im Kernel; siehe
[Seitenübergreifender Pin](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

Der transitive Abschluss der `composes_with`-Kanten ist ein DAG. Diese
Invariante ist korpusbezogen statt Cog-bezogen, weil Zykluserkennung den
vollständigen Graphen erfordert: Die lokale Deklaration von Cog `A`, mit
`B` zu komponieren, enthält keine Information darüber, ob `B` (oder der
transitive Abschluss von `B`) wieder `A` erreicht.

Der Kernel führt eine Tiefensuche zur Zykluserkennung
(`check_no_circular_dependencies`) über den `composes_with`-Graphen
ausgehend von jedem Cog durch und meldet eine `CorpusViolation`, die jedes
an einem Zyklus beteiligte Cog in `affected_cogs` aufführt (sowohl direkte
Selbstschleifen als auch mehrstufige Ringe).

**Hinweis:** Der Cog-bezogene Defekt
[`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003) prüft die
Zyklusbeteiligung eines einzelnen Cogs gegen den übergebenen
`composes_graph`; `NoCircularDependencies` aggregiert alle zyklischen Cogs
des gesamten Korpus in einen einzigen Bericht auf Korpusebene.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Jedes Paar von Cogs `(A, B)` im Korpus muss kompatible Foundations
bewohnen:

- Gilt `A.foundation == B.foundation`, ist das Paar trivial konsistent.
- Wird `A.foundation` direkt von `B.foundation` subsumiert (oder umgekehrt)
  gemäß den kanonischen Inklusionen `Mltt → Cic` und `Hott → Cubical`, ist
  das Paar ohne Brücke konsistent.
- Andernfalls meldet `check_foundation_consistency` eine `CorpusViolation`
  (es prüft Gleichheit und direkte Subsumtion über die Korpus-Shapes
  hinweg, ohne `foundation_bridges` oder `@framework(...)`-Marker zu
  konsultieren; explizite Brücken dokumentieren die Grenze für menschliche
  und Framework-Axiom-Audits).

Ohne Brücke können Verfeinerungen, die in der Foundation von `A` gültig
sind, in der Foundation von `B` inkompatibel ausgewertet werden. Direkte
Peer-Abweichungen lösen
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) aus;
mehrstufige Ketten lösen
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) über
den transitiven Peer-Walker (§5) aus.

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Kein Cog im Korpus darf `stratum: MsfsStratum.LAbs` deklarieren. `LAbs` ist
die leere absolute Grenze, die durch AFN-T α (MSFS-Theorem 5.1)
ausgeschlossen wird — niemals beanspruchbar durch ein produktives Cog. Der
Cog-bezogene Defekt
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
fängt die lokale Deklaration ab; `NoLAbsClaim` ist sein Sicherheitsnetz als
Korpus-Gate über jedes Cog in der Registry hinweg.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Für jedes Cog `A` im Korpus muss jeder Eintrag in `A.requires` mindestens
eine der folgenden Bedingungen erfüllen:

- Ein Cog `B` im Korpus exponiert die passende Capability (`B.exposes`
  enthält sie).
- Die Capability ist eine benutzerdefinierte Capability, deren Tag in der
  kanonischen Basis-Capability-Ontologie
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  erscheint (`ATS_V_CANONICAL_CAPABILITIES`, 7 Basiseinträge: `logger`,
  `metrics`, `tracing`, `config_read`, `config_admin`, `supervisor_spawn`,
  `kernel_intrinsic`, wovon `config_admin` und `kernel_intrinsic`
  `transfers_privilege: true` setzen).

Ohne Abschluss besitzt das Korpus *unerfüllte Anforderungen* — ein Cog
verlangt eine Capability, die weder ein Peer-Cog exponiert noch die
Basis-Ontologie als extern registriert.

## 3. Die strukturierten Diagnosetypen {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

Auf Rust-Kernel-Seite (`verum_kernel::arch_corpus::CorpusViolation`) heißt
das erste Feld `invariant: CorpusInvariant`. `CorpusReport` ist das
aggregierte Ergebnis. Eine leere `violations`-Liste bedeutet, dass das
Korpus alle vier Invarianten bestanden hat:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Begleitende reine Datenhelfer in `core.architecture.corpus` umfassen
`corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant` und
`corpus_report_empty`. Auf der CLI führt `verum audit --arch-corpus` die
korpusweite Cog-übergreifende Analyse aus und beendet sich mit einem
Exit-Code ungleich null, wenn Verstöße gefunden werden.

## 4. Die Annotation — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Während `@arch_module(...)` ein einzelnes Cog annotiert, ist
`@arch_corpus(...)` das Attributschema auf Wurzelebene für ein
Multi-Cog-Binary oder eine Multi-Cog-Bibliothek. Der Kernel-Parser
(`verum_kernel::arch_parse::parse_arch_corpus` — derzeit durch
Kernel-Unit-Tests abgedeckt und noch nicht in den Compiler- oder
CLI-Treiber verdrahtet) parst zwei optionale benannte Felder in
`verum_kernel::arch::ArchCorpusAttr`:

- **`invariants`** — `List<CorpusInvariant>` zur Auswahl der zu prüfenden
  Invarianten (das Auslassen oder die Angabe von `[]` wählt standardmäßig
  alle vier Basis-Invarianten).
- **`foundation_bridges`** — Liste zweielementiger Tupel
  `(peer_cog, framework_corpus_label)`, welche Foundation-übergreifende
  Komposition für den benannten Peer autorisieren.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Die Übergabe nicht erkannter Feldnamen an `@arch_corpus(...)` erzeugt
`ArchParseError.UnknownField`. Wird `invariants` ausgelassen, gilt
standardmäßig das vollständige kanonische 4-Invarianten-Register.

## 5. Transitiver Peer-Walker (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Zwei Anti-Patterns im 46-Muster-Katalog führen eine **mehrstufige**
Korpusanalyse durch — sie lösen aus, wenn eine `composes_with`-Kette der
Länge `≥ 2` ein Cog erreicht, das das Prädikat verletzt, und ergänzen so
die einstufigen Prüfungen `AP-005` und `AP-009`:

| Anti-Pattern | Prädikat (Tiefe ≥ 2) | Resolver |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` und keine Seite subsumiert die andere direkt | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` entlang der Kette | `resolve_transitive_lifecycle_regressions` |

Das gemeinsame graphentheoretische Primitiv liegt in
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
als Tiefensuch-Walker mit `for_each_transitive_peer`:

| Parameter | Rolle |
|-----------|-------|
| `start`    | Der Name des Start-Cogs (`&str`). |
| `registry` | Die Cog-Shape-Registry (`&BTreeMap<String, Shape>`), indiziert nach Namen. |
| `visit`    | Ein Callback, der einmal pro erreichbarem Peer aufgerufen wird und `ControlFlow<()>` zurückgibt. |

Der Walker liefert `PeerVisit { path, shape }` für jedes erreichbare Cog
ab Tiefe `≥ 1` (`start` selbst wird nicht ausgegeben), wobei `path` die
Kette von `start` bis einschließlich zum besuchten Cog aufzeichnet. Die
AP-spezifischen Resolver filtern auf `visit.depth() >= 2` (äquivalent zu
`path.len() >= 3`, da Tiefe 1 bereits durch `AP-005` und `AP-009`
abgedeckt ist).

### 5.1 Warum ein gemeinsamer Walker {#5-1-why-a-shared-walker}

Die Bündelung von DFS-Traversierung, Zyklus-Deduplizierung und
Tiefenbegrenzung in einem einzigen Kernel-Modul verhindert Drift zwischen
mehrstufigen Prüfungen:

- **Konsistente Zyklussemantik** — jeder transitive Prüfer teilt dieselbe
  Besuchtenmengen-Deduplizierung.
- **Gemeinsame Tiefenschranke** — eine einzige Konstante
  `MAX_TRANSITIVE_DEPTH` begrenzt alle transitiven Durchläufe.
- **Einziger Wiederverwendungspunkt** — weitere mehrstufige Prüfungen
  (wie die mehrstufige Analyse von `AP-022 CapabilityLaundering`) bauen auf
  `for_each_transitive_peer` auf, statt DFS-Logik zu duplizieren.

### 5.2 Zyklusvermeidung {#5-2-cycle-prevention}

`composes_with`-Graphen sollten azyklisch sein (`AP-003` und
`NoCircularDependencies` erzwingen Azyklizität). Der Walker schützt sich
dennoch gegen Zyklen, wenn `AP-003` noch nicht ausgelöst wurde oder die
Registry nur teilweise befüllt ist: Jeder besuchte Cog-Name wird in einem
`BTreeSet<String>` verzeichnet, und das erneute Betreten eines bereits
gesehenen Cogs bricht sofort ab.

### 5.3 Tiefenschranke {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` begrenzt die Rekursionstiefe auf feindlichen
oder degenerierten Graphen. Sobald `path.len() >= MAX_TRANSITIVE_DEPTH`
erreicht ist, steigt der Walker entlang dieses Zweigs nicht weiter ab und
setzt den restlichen Durchlauf fort, ohne tiefere Besuche auszugeben.

## 6. Foundation-übergreifende Brücken — `@framework(...)` {#6-cross-foundation-bridges-framework}

Wenn ein Korpus Foundations mischt, die nicht in einer kanonischen
Subsumtionsbeziehung stehen (beispielsweise `Foundation.ZfcTwoInacc` und
`Foundation.Cic`), wird das Brückenzitat an der überbrückenden Deklaration
mit `@framework(bridge_corpus, "...")` festgehalten, während
stufenübergreifende Übergänge das dedizierte Attribut
`@bridge_tier(from: ..., to: ...)` nutzen:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Attribut / Variante | Entlädt / markiert | Hinweise |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Foundation-Brückenzitat | Aufgezählt von `verum audit --framework-axioms`; benennt den zitierten Interpretationsfunktor, ohne ihn im Kernel neu zu beweisen (unterdrückt `AP-005` / `FoundationConsistency` nicht) |
| `@arch_corpus(foundation_bridges: [...])` | Korpusweite Brückenliste `(peer_cog, corpus_label)` | Geparst von `verum_kernel::arch_parse::parse_arch_corpus` (durch Kernel-Unit-Tests geprüft; noch nicht in Compiler-/CLI-Prüfungen verdrahtet) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Annotation für stufenübergreifenden Aufruf | Geparst von `verum_kernel::arch_parse::parse_bridge_tier` (noch nicht von `check_tier_mixing` konsultiert) |
| `@framework(ats_v, "...")` | ATS-V-Kernel-Entladungszitat | Dokumentiert den Kernel-seitigen Entladungsvertrag |

`@framework(...)`-Marker zeichnen die Vertrauensgrenze transparent auf,
sodass Auditoren (oder externe Beweisartefakte unter
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
jede Foundation-übergreifende Festlegung über
`verum audit --framework-axioms` und `verum audit --foundation-profiles`
überprüfen können.

## 7. Cog-bezogene Disziplin, die das Korpus schließt {#7-per-cog-discipline-that-closes-the-corpus}

Mehrere Cog-bezogene ATS-V-Annotationen sind für Korpusprüfungen tragend,
obwohl sie zunächst lokale Fakten eines Cogs deklarieren:

| Cog-bezogene Deklaration | Korpus-Abschluss, der sie konsumiert |
|---|---|
| `composes_with: [...]` | Graphkante für `NoCircularDependencies` + transitiver Peer-Walker |
| `foundation: F` | Paarweise Prüfung für `FoundationConsistency` + `AP-019` |
| `stratum: S` | Filter für `NoLAbsClaim` (weist `LAbs` zurück) |
| `requires: [...]` / `exposes: [...]` | Produzenten-/Konsumenten-Paarung für `CapabilityClosure` |
| `lifecycle: L` | Kettenanalyse für transitive Lifecycle-Regression (`AP-024`) |

Genau darin liegt die Hebelwirkung von ATS-V: Jede lokale Cog-Aussage
speist direkt die Invarianten auf Korpusebene. Einzelne Cogs deklarieren
nur ihre lokale `ModuleShape`; der Korpusprüfer leitet die
Cog-übergreifenden Eigenschaften aus der Registry ab.

## 8. Komposition mit `@arch_module` {#8-composition-with-archmodule}

Jedes Cog in einem Multi-Cog-Korpus deklariert seine lokale Absicht über
`@arch_module(...)`; die Korpuswurzel deklariert die Cog-übergreifende
Disziplin über `@arch_corpus(...)`. Beide komponieren *durch Aggregation*:

```verum
// Cog-bezogen (jedes Cog im Korpus besitzt eine)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// Korpuswurzel (eine pro Binary/Bibliothek)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Während der Kompilierung führt die ATS-V-Phase pro Modul
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` aus und erzeugt
`AntiPatternViolation`-Diagnosen mit stabilen `ATS-V-AP-NNN`-Codes. Auf
Kernel-Korpusebene wertet `verum_kernel::arch_corpus::verify_corpus(...)`
(ausgeführt von `arch_probe` unter `verum audit --arch-discharges` sowie in
Kernel-Unit-Tests) alle vier `CorpusInvariant`-Prüfungen über einer
Shape-Registry aus und emittiert strukturierte `CorpusViolation`-Records
mit dem Invarianten-Tag (`"no_circular_dependencies"`,
`"foundation_consistency"`, `"no_l_abs_claim"` oder `"capability_closure"`).

## 9. Integration ins Audit-Bundle {#9-audit-bundle-integration}

Sowohl Cog-bezogene als auch Cog-übergreifende Prüfungen werden über
`verum audit` zugänglich gemacht:

- **`verum audit --arch-corpus`** durchläuft jede annotierte `.vr`-Datei,
  aggregiert aufgelöste `mount`-Kanten in `composes_graph`, führt den
  Anti-Pattern-Prüfer mit eingebundenen Peers, Peer-Tiers/-Foundations/-Lifecycles
  und transitiver Peer-Auflösung aus (ruft `verify_corpus` nicht auf und
  befüllt keine unverdrahteten Rumpf-Durchlauffelder) und schreibt
  `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** führt die 20 ATS-V-Kernel-Entladungs-Intrinsics
  (einschließlich `kernel_arch_corpus_verify`, das `verify_corpus` über
  `arch_probe` ausführt) aus und schreibt
  `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** führt die Audit-Gate-Suite aus und zeichnet
  laufgebundene Diagnosen in `target/audit-reports/bundle.json` auf.

Ein sauberer `CorpusReport` (`corpus_report_is_load_bearing(r) == true`)
und null Verstöße in `verum audit --arch-corpus` weisen die geprüften
Cog-übergreifenden architektonischen Eigenschaften nach.

## 10. Selbstanwendung — das Korpus typisiert sich selbst {#10-self-application-the-corpus-types-itself}

Das Cog `core.architecture.corpus` deklariert *selbst*
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`. Das Korpus, das den
Korpusprüfer enthält, wird vom Korpusprüfer selbst geprüft. Dies ist die
Disziplin der [Selbstanwendung](../self-application.md): ATS-V typisiert
seine eigene Implementierung mit derselben Maschinerie, die es
Anwendungscode anbietet. Die vier kanonischen Invarianten gelten für
`core.architecture.corpus` ebenso wie für jedes Benutzer-Cog:

- **`NoCircularDependencies`** — `core.architecture.corpus` komponiert mit
  nichts, das es transitiv wieder importiert.
- **`FoundationConsistency`** — jeder transitive Peer von
  `core.architecture.corpus` nutzt `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` deklariert `LFnd`, nicht
  `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` erfordert keine
  unproduzierte Capability.

## 11. Querverweise {#11-cross-reference}

- [Anti-Pattern-Katalog — Überblick](../anti-patterns/overview.md)
- [Capability-Primitiv — AT-1-Ontologie](./capability.md)
- [Seitenübergreifende Pin-Tests](../cross-side-pin.md)
- [Operationalisierungsoberfläche](../operationalisation.md)
- [Selbstanwendung](../self-application.md)
- [Adversariale Bedrohungsmodellierung](../red-team.md)
