---
sidebar_position: 4
title: Architektur
description: "Bibliothek des ATS-V Architectural Type System — kanonische Primitive, Smart-Konstruktoren, CVE-Spezifikationstypen, 46-Muster-Anti-Pattern-Katalog, MTAC, kontrafaktische Analyse, Adjunktion, Yoneda, Komposition, Korpus, Fähigkeits-Ontologie und Phasen-Orchestrierung."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen über alle 11 Submodul-Suiten in core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus und phase). Kernel-Discharge-Brücken und native AOT-Parität werden separat nachverfolgt."
locale: "de"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/de/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V Architectural Type System {#core-architecture-ats-v-architectural-type-system}

`core.architecture` ist die Verum-native Seite des **Architectural Type
System (ATS-V)**. Sie spiegelt die Beweiskern-Primitive in
`crates/verum_kernel/src/arch*.rs`, abgesichert gegen Abweichungen durch die
zweiseitige Abgleich-Testsuite in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Ring-Schicht:** Ring 5 (`domain`) in `core/rings.toml`.
- **Mount-Pfad:** `core.architecture` (re-exportiert Typen, reine
  Hilfsfunktionen und Kernel-Discharge-Brücken aus `types`,
  `capability_ontology`, `anti_patterns`, `mtac`, `counterfactual`,
  `adjunction`, `yoneda`, `composition`, `corpus`, `phase` und `parse`).
- **Wann `core.architecture` statt Alternativen wählen:** Verwenden Sie
  `@arch_module(...)` und `core.architecture`, um Architekturgrenzen auf
  Cog-Ebene, Fähigkeiten, Grundlagen, Lebenszyklen und Refactoring-Invarianten zu
  deklarieren und zu inspizieren. Für Laufzeit-Dependency-Injection verwenden Sie
  [`core.context`](./context.md); für Beweiszertifikate und Taktik-Entladung
  verwenden Sie [`core.proof`](./proof.md).

## Disziplin der Wiederverwendung statt Neuerfindung {#reuse-over-invention-discipline}

ATS-V führt kein separates Typsystem und keine neuen Grammatikproduktionen
ein. Es baut auf drei bestehenden Verum-Mechanismen auf:

1. **Ein typisiertes Attribut** — `@arch_module(...)` — geparst über die
   Standard-Attributargument-Syntax in `grammar/verum.ebnf`.
2. **Diese Bibliothek** — gewöhnliche Verum-Summentypen, Records und reine
   Funktionen, die die kernel-seitigen Primitive spiegeln.
3. **Kernel-Discharge-Brücken** — `@kernel_discharge("<intrinsic>")`-Axiome,
   die nicht entscheidbare statische Analysen an den Beweiskern binden, nach
   demselben Muster wie `core.verify.separation_soundness` und
   `core.verify.codegen_soundness`.

Substrukturelle Nutzungsdisziplin (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) wird orthogonal an der Bindungsstelle über `@quantity(...)`
angeheftet, statt `Capability`-Varianten zu duplizieren.

## Ein ATS-V-Submodul auswählen {#choosing-an-atsv-submodule}

| Bedarf | Greifen Sie zu | Primäre Oberfläche |
| --- | --- | --- |
| Modulfähigkeiten, Grenzen, Stufen, Strata und Lebenszyklen deklarieren | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Benutzerdefinierte Fähigkeiten registrieren oder den 46-Muster-Anti-Pattern-Katalog inspizieren | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Architekturevolution, kontrafaktische Abwägungen und adjungierte Refactorings modellieren | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Fünf-Beobachter-Yoneda-Äquivalenz, typisierte `A ⊗ B`-Komposition und Korpus-Invarianten verifizieren | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Laufzeit-Dependency-Injection oder formale Beweiszertifikats-Entladung | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Schnellstart {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## Moduldeklarationen, Attributsyntax und Abdeckung {#module-declarations-attribute-syntax-and-coverage}

### Durchsetzungsbereich {#enforcement-scope}

- **Standardbibliotheks-Abdeckungs-Gate:** Die `@arch_module(...)`-Attestierungsabdeckung
  über `core/` hinweg ist vollständig — jede `.vr`-Datei, die einen Dateikopf
  `module core;` oder `module core.<path>;` trägt, deklariert eine einzelne,
  gültig geparste `@arch_module(...)`-Modulgrenze, kontinuierlich durchgesetzt
  vom zweiseitigen Abgleichtest `pin_universal_arch_module_coverage_in_core` in
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **Was ausgeschlossen oder zurückgewiesen wird:** Dateien ohne
  `module core...;`-Header werden von diesem Stdlib-Abdeckungs-Gate nicht
  geprüft. Kommentare, die `@arch_module` erwähnen, Attribute auf Funktionen
  sowie Attribute auf eingebetteten Kindmodulen zählen nicht als
  Deklarationen auf Dateiebene. Wiederholte `@arch_module(...)`-Attribute an
  derselben Modulgrenze oder doppelte Feldnamen innerhalb eines Attributs
  werden als doppelte Deklarationen zurückgewiesen.
- **Nicht annotierte Benutzermodule:** Während der Kompilierung erhalten
  Module ohne `@arch_module(...)`-Deklaration
  `shape_default_for_unannotated()` und bestehen Prüfungen im Soft-Modus
  (`strict: false`) leer (vakuös).
- **Umfang der Prüfung:** Das Abdeckungs-Gate validiert das Vorhandensein des
  Attributs und die Argumentsyntax; es belegt weder funktionale Korrektheit noch
  Vollständigkeit der Architekturanalyse eines Moduls.

### Attributargument-Syntax (`:` vs `=`) {#attribute-argument-syntax-vs}

Die kanonische `@arch_module(...)`-Syntax verwendet durch Doppelpunkt getrennte
benannte Argumente (`field: value`):

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

Der Kernel-Attributparser (`crates/verum_kernel/src/arch_parse.rs`) akzeptiert
auch durch Gleichheitszeichen getrennte benannte Argumente (`field = value`),
wie etwa:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Beide Formen werden auf denselben 13-Felder-Parser-Dispatch abgebildet.
Positionelle Argumente ohne Feldnamen werden stets mit
`ArchParseError.InvalidValue` zurückgewiesen.

### Verfasste Absicht und `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` kennzeichnet eine Definition statt eines bewiesenen
Theorems. Fügen Sie keine Theorem-Labels, erhaltenen Invarianten oder
Beweiszeugen allein zur Erfüllung der Abdeckung hinzu. Ergänzen Sie nur die
Einschränkungen und Nachweise, die das Modul tatsächlich liefert. Insbesondere
zeichnet ein weggelassenes `requires`- oder `exposes`-Feld `false` in
`ModuleShape.capability_fields` (`CapabilityFieldPresence`) auf und erlegt keine
verfasste Einschränkung auf, während eine explizit leere Liste (`requires: []`)
`true` aufzeichnet und diese Oberfläche auf Leerheit festlegt.

Eine Deklaration muss weiterhin zusammen mit den aufgelösten Operationen des
Compilers, verfügbaren Analyseeingaben und unabhängig geprüften Nachweisen
interpretiert werden. Siehe
[Abgeleitete und fixierte Architektur](../architecture-types/ats-v2-direction.md)
für die getrennten Rollen von Deklarationen, abgeleiteten Abhängigkeiten und
Beweispflichten.

## Modulverzeichnis {#module-roster}

| Datei | Rolle |
| --- | --- |
| `types.vr` | Kanonische Primitive (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), `capability_*`-Smart-Konstruktoren, CVE-Spezifikationstypen und reine Hilfsfunktionen |
| `parse.vr` | `@arch_module(...)`-Parse-Fehlertyp (`ArchParseError`) und die kanonische 13-Felder-Liste (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Registry benutzerdefinierter Fähigkeiten (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | 46-Muster-Katalog (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), reine Verzeichnis-Hilfsfunktionen und Kernel-Discharge-Brücken |
| `mtac.vr` | Modal-Temporaler Architekturkalkül (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Nicht-destruktive kontrafaktische Argumentation (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Refactoring-Adjunktionsanalysator (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Yoneda-Äquivalenzprüfer (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Typisierte `A ⊗ B`-Komposition (`CompositionResult`) und Assoziativitätsbrücke |
| `corpus.vr` | Cog-übergreifende Invarianten (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Kompilierungsphasen-Orchestrierungsoberfläche (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Dachmodul-Wurzel und Re-Exporte |

## Kanonische `@arch_module`-Felder und Parser-Fehler (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` gibt die exakt 13 innerhalb von
`@arch_module(...)` akzeptierten Feldnamen zurück, fixiert durch
`arch_module_field_count_invariant()`.

| Feld | Akzeptierte Wertform | Bedeutung |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Vom Modul nach außen bereitgestellte Fähigkeiten |
| `requires` | `List<Capability>` | Von Peer-Modulen benötigte Fähigkeiten |
| `preserves` | `List<BoundaryInvariant>` | Über interne Aufrufe hinweg eingehaltene Grenzinvarianten |
| `consumes` | `List<Text>` | Lineare/affine Ressourcenbudgets im Format `<resource_kind>/<positive_int> <unit>` (`bytes`, `ops`, `ms` oder `ns`) |
| `at_tier` | `Tier` | Zulässige Ausführungsstufe (`Interp`, `Aot`, `Gpu`, `Check` oder `MultiTier([...])`) |
| `foundation` | `Foundation` | Metatheoretisches Grundlagenprofil (Standard: `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Position im MSFS-Modulraum (Standard: `MsfsStratum.LFnd`; `LAbs` ist verboten) |
| `lifecycle` | `Lifecycle` | Epistemische Reifestufe |
| `cve_closure_C` | `Text` | Konstruktiver Zeugenpfad (K/C-Achse von `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Schritt der Verifikationsleiter (V-Achse von `CveClosure`) |
| `cve_closure_E` | `Text` | Ausführbarer Einstiegspunkt oder Audit-Befehl (E-Achse von `CveClosure`) |
| `composes_with` | `List<Text>` | Mit diesem Cog komponierte Peer-Modulpfade |
| `strict` | `Bool` | Strict-Modus-Schalter (`true` macht fehlenden CVE-Abschluss und weiche Warnungen zu harten Fehlern) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` stellt die fünfvariantige Aufzählung `ArchParseError`
— die `Display`, `Debug`, `PartialEq` und `Eq` implementiert — zusammen mit
`arch_parse_error_tag(e: ArchParseError) -> Text` bereit:

| Variante | `arch_parse_error_tag` | Wann ausgelöst |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | Feldname liegt außerhalb des 13-Felder-Verzeichnisses (enthält bei Verfügbarkeit einen Schreibvorschlag für nahe Treffer) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | Argumentwert besitzt eine falsche AST-Form oder wurde positionell übergeben |
| `MissingRequired { field: Text }` | `"missing_required"` | Ein erforderliches Feld wurde im Strict-Modus weggelassen |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Nicht erkannter Variantenname für `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier` usw. |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | Der an den Parser übergebene Ausdruck ist kein `@arch_module(...)`-Aufruf |

Auf Kernel-Seite (`crates/verum_kernel/src/arch_parse.rs`) werden doppelte
`@arch_module`-Attribute oder doppelte Feldnamen innerhalb eines einzelnen
Attributs zusätzlich mit einem Fehler wegen doppelter Deklaration
zurückgewiesen.

## Kanonische Primitive und Smart-Konstruktoren (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Fähigkeiten und Tag-Familien {#capabilities-and-tag-families}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Unterstützende Tag-Typen:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (Millisekunden), `OnEvent(Text)`, mit Hilfsfunktionen `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` und `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` mit konservativem Rückfallwert `capability_schema_inferred_default()`.

#### `Capability`-Smart-Konstruktoren (`capability_*`) {#capability-smart-constructors-capability}

| Konstruktor | Signatur | Äquivalenter `Capability`-Wert |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### Grenzen, Grundlagen, Stufen, Strata und Lebenszyklen {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

- **Grenz-Hilfstypen:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`) und `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Grundlagen-Subsumtion (`foundation_directly_subsumed_by`):** reflexiv auf allen nicht benutzerdefinierten Varianten zuzüglich zweier kanonischer Inklusionen ohne Brücke — `Mltt` in `Cic` und `Hott` in `Cubical`. Paradigmenübergreifende Paare (wie `ZfcTwoInacc` und `Hott`) erfordern ein explizites `@framework(bridge_corpus, ...)`. Das Markieren von Code, der in Standard-Verum (`ZfcTwoInacc`) implementiert ist, mit `Foundation.Hott` oder `Foundation.Cubical` löst `FoundationForgery` (`ATS-V-AP-023`) aus.
- **Stufen-Kompatibilität (`tier_compatible_with`):** reflexiv auf `Interp`, `Aot` und `Gpu` sowie Mengenmitgliedschaft gegen `MultiTier`. `Tier.Check` (nur Typprüfung) ist mit jeder ausführbaren Stufe inkompatibel.
- **Stratum-Zulässigkeit (`stratum_is_admissible`):** `true` für `LFnd`, `LCls` und `LClsTop`; `false` ausschließlich für `LAbs` (das Beanspruchen von `LAbs` löst `ATS-V-AP-011` aus).
- **Lebenszyklus-Rangordnung (`lifecycle_rank` und `lifecycle_cve_glyph`):**
  `Theorem` (Rang 6, `"T"`) `>` `Definition` / `Conditional` (Rang 5, `"D"` / `"C"`) `>` `Postulate` (Rang 4, `"P"`) `>` `Plan` (Rang 3, `"Plan"`) `>` `Hypothesis` (Rang 2, `"H"`) `>` `Interpretation` (Rang 1, `"I"`, in reifen Korpora durch `lifecycle_is_mature_corpus_forbidden` zurückgewiesen) `>` `Retracted` / `Obsolete` (Rang 0, `"✗"` / `"O"`).
- **CVE-Abschluss (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy` ordnet die neun Strategien von `Runtime` (0) über `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified` bis `Synthesize` (8) mittels `verify_strategy_rank`. `cve_closure_degree(cve)` zählt belegte Achsen (`0..=3`), und `cve_closure_is_fully_closed(cve)` gilt genau dann, wenn alle drei Achsen gesetzt sind. `CveAxisMode` (`Positive`, `Partial`, `Absent`) und `seven_configurations_closure_witness(c, v, e)` bilden jedes Tripel des 27-Zellen-Konfigurationsraums auf seine kanonische produktive Lebenszyklus-Glyphe (`"[T]"`, `"[C]"`, `"[H]"` oder `"[I]"`) ab.

### `ModuleShape` und reine Korrektheits-Pins {#moduleshape-and-pure-soundness-pins}

`ModuleShape` ist der aus `@arch_module(...)` aufgebaute aggregierte
Fingerabdruck (`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`, `cve_closure`,
`lifecycle`, `composes_with`, `strict` und `declarations: Maybe<ShapeDeclarations>`).
Reine Tag-Hilfsfunktionen (`tier_tag`, `stratum_tag`, `foundation_tag`,
`lifecycle_tag`, `verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`)
sowie entscheidbare Invarianten-Pins (`lifecycle_rank_strict_order_holds`,
`stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`,
`tier_check_runs_nothing`, `seven_configurations_closure_exhaustive`) laufen
direkt in Verum, ohne in den Kernel überzugehen.

## CVE-Spezifikationstypen (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types` operationalisiert die CVE-Architekturgesetz-Primitive,
die optional in `ShapeDeclarations` verpackt sind (leer konstruiert über
`shape_declarations_empty()`).

| Typ | Varianten / Felder | Reine Hilfsfunktionen & Semantik |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Nur `StructuralReadiness` ist der kanonische Gehalt der CVE-E-Achse. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. `[T]`-Cogs im Strict-Modus ohne explizite Offenlegung lösen `ATS-V-AP-038` aus. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Nicht-CHL-Behauptungen ohne Verankerung lösen `ATS-V-AP-039` aus. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — hinreichender Schwellenwert der konstruktiven Achse |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — hinreichender Schwellenwert der Verifikationsachse |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — hinreichender Schwellenwert der strukturellen Bereitschaft |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Beendet strenge Audits, sobald die Schwellenwerte erreicht sind; das Weglassen im Strict-Modus löst `ATS-V-AP-037` (`BoundlessAudit`) aus. |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` ändert das Architekturgesetz; `L2Refinement` verfeinert die Methodik) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Strukturierter Herkunftsnachweis für gegen die Architektur selbst eingereichte Defekte |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Fixpunktklassifikator über universelle Eigenschaften mit Smart-Konstruktoren `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Artikuliert selbstreferenzielle Modulformen als `(T_X, Fix(T_X))` neu; Fehlen bei selbstreferenziellen Formen löst `ATS-V-AP-040` (`SelfReferenceWithoutOperator`) aus. Test-Platzhalter: `self_reference_witness_unspecified()`. |

`FixpointCategory` besitzt die Varianten `CompleteMetricSpace`,
`CompleteLattice`, `CocompleteCategory` und `CustomCategory(Text)`;
`EndomorphismClass` besitzt `Contracting`, `Monotone`, `ContinuousFunctor`
und `CustomEndomorphismClass(Text)`; `FixpointTheorem` besitzt `Banach`,
`Tarski`, `Adamek` und `Custom(Text)`.

## Ontologie benutzerdefinierter Fähigkeiten (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Jedes in einer `@arch_module(...)`-Deklaration verwendete
`Capability.CustomCapability(name)` muss in `ATS_V_CANONICAL_CAPABILITIES`
(oder einer korpusweit erweiterten Registry) erscheinen. Nicht registrierte
benutzerdefinierte Namen scheitern an der Fähigkeits-Ontologie-Prüfung, sodass
ein Cog keine privilegierten Tags inline erfinden kann.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Beschreibung |
| --- | --- | --- |
| `"logger"` | `false` | Strukturierte Logging-Senke zur Ausgabe von Log-Einträgen |
| `"metrics"` | `false` | Metrik-Emitter für Counter, Gauges und Histogramme |
| `"tracing"` | `false` | Emitter für Spans im verteilten Tracing |
| `"config_read"` | `false` | Nur-lesender Zugriff auf den Konfigurationsspeicher |
| `"config_admin"` | `true` | Konfigurationsmutation auf Admin-Ebene |
| `"supervisor_spawn"` | `false` | Starten eines Kind-Tasks in einem strukturierten Supervisionsbaum |
| `"kernel_intrinsic"` | `true` | Aufrufen eines Kernel-Intrinsics über `@kernel_discharge` |

Alle kanonischen Einträge tragen derzeit `deprecation: Maybe.None`.

## Anti-Pattern-Katalog (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` zählt 46 kanonische Anti-Patterns über fünf Bänder hinweg
auf, die jeweils durch `anti_pattern_code_str` auf einen stabilen
`ATS-V-AP-NNN`-Code und durch `anti_pattern_name` auf einen kurzen Bezeichner
abgebildet werden. `anti_pattern_full_roster()` liefert alle 46 Einträge
(fixiert durch `anti_pattern_roster_size_invariant()`), und
`anti_pattern_is_proof_honesty` identifiziert das Band für Beweisehrlichkeit.

| Band | Codes | Repräsentative Muster |
| --- | --- | --- |
| Fähigkeits- & Kompositionskern | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Grenz-, Lebenszyklus- & Ontologie-Erweiterungen | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| Modal-temporale MTAC-Arme | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| Band für CVE-Artikulationshygiene | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Band für Beweisehrlichkeit & Anti-Reward-Hacking | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Jedes `AntiPatternViolation` trägt `code`, `severity: Severity` (`Error`,
`Warning` oder `Hint`, gekennzeichnet durch `severity_tag`), `summary`,
`human_message` sowie `auto_fix_suggestion: Maybe<Text>`. `DiagnosticContext`
liefert `cog_name` und `parent_module: Maybe<Text>` (Standard über
`diagnostic_context_default()`).

## Modal-Temporaler Architekturkalkül (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC modelliert Architektur als Funktor von Zeit, Entscheidungen und
Beobachtern auf Modulformen mittels `TimePoint` (`Past(Int)`, `Now`,
`Future(Int)`, `Counterfactual(Text)`), `Decision` / `DecisionOption`,
`Observer` (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`),
`ArchProposition` (`HasCapability(Text)`, `FoundationStable`,
`PublicApiUnchanged`, `CustomProposition(Text)`), `ModalAssertion`,
`ArchEvolution` (`ComplexityClass`, `Reversibility`), `CounterfactualPair` und
`AdjunctionWitness`.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

Reine Hilfsfunktionen und Korrektheits-Pins: `time_point_tag`,
`time_point_precedes` (nichtlinearer Verband; verschiedene kontrafaktische
Zweige sind unvergleichbar), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster` (exakte Fünf-Beobachter-Liste, fixiert durch
`observer_roster_size_invariant`), `modal_assertion_tag`, `modal_is_temporal`,
`modal_is_modal` (`modal_temporal_disjoint`), `arch_proposition_tag`,
`adjunction_witness_is_adjoint_of` (`adjunction_mirror_symmetry`) und
`time_counterfactual_branches_isolated`.

## Kontrafaktische Argumentation (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Nicht-destruktive „Was-wäre-wenn“-Auswertung vergleicht Basis- und
Alternativentscheidungen von `ModuleShape` über 11 Basis-`ArchMetric`-Projektionen
plus `CustomMetric(Text)` (`MetricValue`: `IntegerMetric`, `FloatMetric`,
`CategoricalMetric`, `UnknownMetric`) hinweg und wertet jede
Stabilitätsaussage zu einem `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`,
`HoldsAltOnly`, `HoldsNeither`) aus.

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

Reine Hilfsfunktionen und Pins: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (gibt genau dann `true` zurück, wenn
`invariant_evaluations` nicht leer ist und jeder Eintrag
`InvariantStatus.HoldsBoth` lautet), `report_diverging_metric_count_predicate`,
`invariant_status_uniqueness_pin` und `empty_invariants_unstable_pin`.

## Adjunktionsanalysator (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modelliert Refactorings als adjungierte Funktorenpaare
`F: Old → New ⊣ G: New → Old` über vier kanonische Erkenner (`InlineExtract`,
`SpecialiseGeneralise`, `DecomposeCompose`, `StrengthenWeaken`) sowie
`CustomAdjunction(Text)` mit `RefactoringDirection` (`Forward` oder
`Backward`). Die Analyse liefert eine `AdjunctionAnalysis` mit
`PreservedCoverage`, `GainedCoverage` und `AdjunctionVerdict` (`Accepted`,
`BrokenAdjointPair`, `PreservationFailure`, `GainClaimFailure`). Sequentielle
Ketten komponieren über `RefactoringChain` und `ChainAnalysis`; leere Ketten
werden von `chain_acceptance_predicate` zurückgewiesen (fixiert durch
`empty_chain_rejected_pin` und `verdict_acceptance_uniqueness_pin`). Reine Hilfsfunktionen:
`canonical_adjunction_tag`, `refactoring_direction_tag`,
`adjunction_verdict_tag`, `adjunction_verdict_is_accepted`,
`all_preservation_holds` und `all_gain_holds`.

## Yoneda-Äquivalenzprüfer (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` aggregiert `ObserverAgreement`-Records (`AgreementStatus`:
`Agree` oder `Disagree`), die `ShapeObservation`-Projektionen (`EndUserView`,
`PeerCogView`, `StakeholderView`, `AuditorView`, `AdversaryView`) über die
kanonische Fünf-Beobachter-Liste hinweg vergleichen:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` gibt genau dann `true` zurück, wenn
`agreements` nicht leer ist und `all_agreements_agree` gilt;
`count_disagreements` zählt `Disagree`-Einträge, und die Kernel-Brücke
`kernel_arch_yoneda_canonical_roster_complete` erfordert das Vorhandensein der
vollständigen Fünf-Beobachter-Liste. Unterstützende Hilfsfunktionen und Pins:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` und
`agreement_status_disjoint_pin`.

## Komposition (`composition.vr`) {#composition-composition-vr}

Typisierte `A ⊗ B`-Komposition gibt `CompositionResult` (`Composed(ModuleShape)`
oder `Rejected(List<AntiPatternViolation>)`) zurück, mit den Hilfsfunktionen
`composition_result_is_composed`, `composition_result_tag` und
`composition_result_violation_count`. Wohlgeformte Komposition prüft
Fähigkeitsfluss (`B.requires ⊆ A.exposes`), Grundlagen-Kompatibilität,
Stufen-Kompatibilität, Stratum-Zulässigkeit (kein `LAbs`) und Azyklizität;
Assoziativität `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` ist durch
`kernel_arch_composition_associative` abgesichert.

## Korpus-Invarianten (`corpus.vr`) {#corpus-invariants-corpus-vr}

Cog-übergreifende Verifikation prüft vier kanonische `CorpusInvariant`-Regeln
über den eingebundenen Abhängigkeitsgraphen hinweg (zurückgegeben durch
`corpus_invariant_full_list`, fixiert durch
`corpus_invariant_roster_size_invariant`):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — Kompositionsgraph ist über alle Cogs hinweg azyklisch.
- `FoundationConsistency` (`"foundation_consistency"`) — Cogs teilen eine Grundlage oder deklarieren ein explizites `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — kein Cog deklariert `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — jede benötigte Fähigkeit wird von einem Producer-Cog bereitgestellt oder ist mit `transfers_privilege: true` in `capability_ontology` registriert.

`CorpusReport` aggregiert `total_cogs` und `violations: List<CorpusViolation>`
mit den Hilfsfunktionen `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()` und `corpus_report_is_load_bearing`.

## Phasen-Orchestrierung (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` spiegelt den Kernel-Phasentreiber in
`crates/verum_kernel/src/arch_phase.rs` (eingebunden in die Compiler-Pipeline
zwischen Typinferenz und VBC-Codegenerierung in
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Die Phase durchläuft
jedes Modul ohne vorzeitigen Abbruch, sodass alle Parse-Fehler und
Anti-Pattern-Verstöße in einem Durchgang sichtbar werden.

Stellt `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport` sowie die reinen Hilfsfunktionen
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count`
und `composition_verification_is_load_bearing` bereit.

## Kernel-Discharge-Brücken (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

Jede nicht entscheidbare Architekturprüfung in `core.architecture` ist als
`@framework(ats_v, ...)`-Axiom deklariert, das eine
`@kernel_discharge("<intrinsic>")`-Annotation trägt und direkt an den
Beweiskern weiterleitet:

| Submodul | `@kernel_discharge`-Axiome | Entladener Belang |
| --- | --- | --- |
| `anti_patterns.vr` (Basiskern) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Kern-Fähigkeit, Grenze, Komposition, Lebenszyklus, Grundlage, CVE-Abschluss, vollständiger 46-Muster-Dispatch und End-to-End-Korrektheitszeuge |
| `anti_patterns.vr` (Härtungsabschlüsse) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Validierung registrierter benutzerdefinierter Fähigkeiten, vollständige Fünf-Beobachter-Yoneda-Vollständigkeit, unbedingter CVE-Abschluss für `Lifecycle.Theorem` und Validierung der `consumes`-Ressourcengrammatik |
| `anti_patterns.vr` (CVE-Artikulationshygiene) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Entladung pro Muster für `ATS-V-AP-033` bis `ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Modal-temporale Strukturinvarianten und `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Nicht-destruktive kontrafaktische Metrik- und Invarianten-Engine |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Adjungierte Refactoring-Klassifikation und Kettenanalyse |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Fünf-Beobachter-Yoneda-Äquivalenzprüfer |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | `A ⊗ B`-Wohlgeformtheit und Assoziativitäts-Pin |
| `corpus.vr` | `kernel_arch_corpus_verify` | Cog-übergreifender Korpusinvarianten-Prüfer (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | ATS-V-Phasentreiber des Compilers (`run_arch_phase`) |

## Zweiseitiger Abgleich {#cross-side-alignment}

Die kernel-seitigen Primitive liegen in `crates/verum_kernel/src/arch*.rs`, und
`crates/verum_kernel/tests/k_arch_v_alignment.rs` fixiert beide Seiten
aufeinander, sodass jede Abweichung bei Varianten, Feldern, Tags oder
Hilfsfunktionen die CI vor dem Merge fehlschlagen lässt. Dies folgt derselben
Single-Source-of-Truth-Disziplin wie
`crates/verum_common/src/well_known_types.rs` und `core/base/primitives.vr`.

## Status {#status}

| Datei | Status | Konformitätssuite |
| --- | --- | --- |
| `mod.vr` | **partial** | — (Dachmodul-Re-Exporte verifizierter Submodule) |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## Siehe auch {#see-also}

- [Abgeleitete und fixierte Architektur](../architecture-types/ats-v2-direction.md) — getrennte Rollen von verfassten Deklarationen, abgeleiteten Abhängigkeiten und Beweispflichten.
- [Stdlib → proof](./proof.md) — Beweiskern-Entladung und Zertifikate.
- [Stdlib → math](./math.md) — von `@arch_module` referenzierte MSFS-Strata und Framework-Registries.
- [Stdlib → action](./action.md) — DC-seitige Enactments und Kohärenzverifikation.
