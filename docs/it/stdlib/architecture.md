---
sidebar_position: 4
title: architecture
description: "Libreria dell'Architectural Type System ATS-V — primitive canoniche, smart constructor, tipi di specifica CVE, catalogo di 46 anti-pattern, MTAC, ragionamento controfattuale, aggiunzione, Yoneda, composizione, corpus, ontologia delle capability e orchestrazione delle fasi."
status: partial
status_detail: "I test di conformità dell'interprete passano su tutte le 11 suite di sottomoduli in core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus e phase). I ponti di scarico verso il kernel e la parità AOT nativa sono tracciati separatamente."
locale: "it"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/it/docs/stdlib/architecture"
---

# `core.architecture` — Architectural Type System ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` è il lato nativo Verum dell'**Architectural
Type System (ATS-V)**. Rispecchia le primitive del kernel di dimostrazione in
`crates/verum_kernel/src/arch*.rs`, mantenute allineate dalla suite di test di
coerenza tra i due lati in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Livello di ring:** Ring 5 (`domain`) in `core/rings.toml`.
- **Percorso di mount:** `core.architecture` (riesporta tipi, helper puri
  e ponti di scarico verso il kernel da `types`, `capability_ontology`,
  `anti_patterns`, `mtac`, `counterfactual`, `adjunction`, `yoneda`,
  `composition`, `corpus`, `phase` e `parse`).
- **Quando scegliere `core.architecture` rispetto alle alternative:** usare
  `@arch_module(...)` e `core.architecture` per dichiarare e ispezionare
  confini architetturali a livello di cog, capability, fondazioni,
  cicli di vita e invarianti di refactoring. Per l'iniezione delle dipendenze a
  runtime usare [`core.context`](./context.md); per i certificati di dimostrazione
  e lo scarico delle tattiche usare [`core.proof`](./proof.md).

## Disciplina del riutilizzo rispetto all'invenzione {#reuse-over-invention-discipline}

ATS-V non introduce un sistema di tipi separato né nuove produzioni
grammaticali. Si fonda su tre meccanismi esistenti di Verum:

1. **Un solo attributo tipizzato** — `@arch_module(...)` — analizzato tramite la
   sintassi standard degli argomenti di attributo in `grammar/verum.ebnf`.
2. **Questa libreria** — ordinari tipi somma, record e funzioni pure di Verum
   che rispecchiano le primitive lato kernel.
3. **Ponti di scarico verso il kernel** — assiomi `@kernel_discharge("<intrinsic>")`
   che collegano analisi statiche non decidibili al kernel di dimostrazione,
   seguendo lo stesso schema di `core.verify.separation_soundness`
   e `core.verify.codegen_soundness`.

La disciplina d'uso sottostrutturale (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) si collega ortogonalmente al sito di binding tramite
`@quantity(...)` anziché duplicare le varianti di `Capability`.

## Scegliere un sottomodulo ATS-V {#choosing-an-atsv-submodule}

| Esigenza | Usa | Superficie principale |
| --- | --- | --- |
| Dichiarare capability del modulo, confini, livelli, strati e cicli di vita | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Registrare capability personalizzate o ispezionare il catalogo di 46 anti-pattern | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Modellare l'evoluzione architetturale, i compromessi controfattuali e i refactoring aggiunti | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Verificare l'equivalenza di Yoneda a cinque osservatori, la composizione tipizzata `A ⊗ B` e gli invarianti di corpus | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Iniezione delle dipendenze a runtime o scarico formale dei certificati di dimostrazione | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Avvio rapido {#quick-start}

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

## Dichiarazioni dei moduli, sintassi degli attributi e copertura {#module-declarations-attribute-syntax-and-coverage}

### Ambito di applicazione {#enforcement-scope}

- **Gate di copertura della libreria standard:** la copertura dell'attestazione
  `@arch_module(...)` in `core/` è completa — ogni file `.vr` che reca
  un'intestazione `module core;` o `module core.<path>;` dichiara un singolo
  confine di modulo `@arch_module(...)` valido e analizzato correttamente,
  imposto in modo continuo dal test di allineamento tra i due lati
  `pin_universal_arch_module_coverage_in_core` in
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **Cosa è escluso o rifiutato:** i file privi di intestazione `module core...;`
  non sono controllati da quel gate di copertura della stdlib. I commenti che
  menzionano `@arch_module`, gli attributi posti su funzioni e gli attributi posti
  su moduli figli inline non valgono come dichiarazioni a livello di file.
  Attributi `@arch_module(...)` ripetuti sullo stesso confine di modulo o nomi
  di campo ripetuti all'interno di un attributo vengono rifiutati come
  dichiarazioni duplicate.
- **Moduli utente non annotati:** durante la compilazione, i moduli privi di
  dichiarazione `@arch_module(...)` ricevono `shape_default_for_unannotated()`
  e superano i controlli in modo vacuo in modalità soft (`strict: false`).
- **Ambito della verifica:** il gate di copertura convalida la presenza
  dell'attributo e la sintassi degli argomenti; non stabilisce la correttezza
  funzionale né la completezza dell'analisi architetturale di un modulo.

### Sintassi degli argomenti dell'attributo (`:` vs `=`) {#attribute-argument-syntax-vs}

La sintassi canonica di `@arch_module(...)` usa argomenti nominali separati da
due punti (`field: value`):

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

Il parser degli attributi del kernel (`crates/verum_kernel/src/arch_parse.rs`)
accetta anche argomenti nominali separati dal segno uguale (`field = value`),
come:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Entrambe le forme convergono sullo stesso dispatch del parser a 13 campi. Gli
argomenti posizionali privi di nome di campo vengono sempre rifiutati con
`ArchParseError.InvalidValue`.

### Intento dichiarato e `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` identifica una definizione anziché un teorema
dimostrato. Non aggiungere etichette di teorema, invarianti preservati o
testimoni di dimostrazione unicamente per soddisfare la copertura. Aggiungere
soltanto i vincoli e le evidenze effettivamente forniti dal modulo. In
particolare, un campo `requires` o `exposes` omesso registra `false` in
`ModuleShape.capability_fields` (`CapabilityFieldPresence`) e non impone alcun
vincolo dichiarato, mentre una lista esplicitamente vuota (`requires: []`)
registra `true` e vincola quella superficie a essere vuota.

Una dichiarazione va comunque interpretata insieme alle operazioni risolte dal
compilatore, agli input di analisi disponibili e a eventuali evidenze
verificate in modo indipendente. Vedere
[architettura inferita e fissata](../architecture-types/ats-v2-direction.md)
per i ruoli distinti di dichiarazioni, dipendenze inferite e obblighi di
dimostrazione.

## Elenco dei moduli {#module-roster}

| File | Ruolo |
| --- | --- |
| `types.vr` | Primitive canoniche (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), smart constructor `capability_*`, tipi di specifica CVE e helper puri |
| `parse.vr` | Tipo di errore di parsing `@arch_module(...)` (`ArchParseError`) ed elenco canonico dei 13 campi (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Registro delle capability personalizzate (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | Catalogo di 46 pattern (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), helper puri dell'elenco e ponti di scarico verso il kernel |
| `mtac.vr` | Calcolo Architetturale Modale-Temporale (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Ragionamento controfattuale non distruttivo (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Analizzatore di aggiunzione per refactoring (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Verificatore di equivalenza di Yoneda (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Composizione tipizzata `A ⊗ B` (`CompositionResult`) e ponte di associatività |
| `corpus.vr` | Invarianti trasversali tra cog (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Superficie dell'orchestratore di fase della compilazione (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Radice del modulo ombrello e riesportazioni |

## Campi canonici di `@arch_module` ed errori del parser (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` restituisce gli esatti 13 nomi di campo
accettati all'interno di `@arch_module(...)`, fissati da
`arch_module_field_count_invariant()`.

| Campo | Forma del valore accettata | Significato |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Capability esposte esternamente dal modulo |
| `requires` | `List<Capability>` | Capability richieste dai moduli pari |
| `preserves` | `List<BoundaryInvariant>` | Invarianti di confine rispettati attraverso le chiamate interne |
| `consumes` | `List<Text>` | Budget di risorse lineari/affini nel formato `<resource_kind>/<positive_int> <unit>` (`bytes`, `ops`, `ms` o `ns`) |
| `at_tier` | `Tier` | Livello di esecuzione consentito (`Interp`, `Aot`, `Gpu`, `Check` o `MultiTier([...])`) |
| `foundation` | `Foundation` | Profilo di fondazione meta-teorica (predefinito `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Posizione nello spazio dei moduli MSFS (predefinito `MsfsStratum.LFnd`; `LAbs` è vietato) |
| `lifecycle` | `Lifecycle` | Stadio di maturazione epistemica |
| `cve_closure_C` | `Text` | Percorso del testimone costruttivo (asse K/C di `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Passo della scala di verifica (asse V di `CveClosure`) |
| `cve_closure_E` | `Text` | Punto di ingresso eseguibile o comando di audit (asse E di `CveClosure`) |
| `composes_with` | `List<Text>` | Percorsi dei moduli pari composti con questo cog |
| `strict` | `Bool` | Selettore della modalità strict (`true` trasforma una chiusura CVE mancante e gli avvisi soft in errori bloccanti) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` espone l'enum a cinque varianti `ArchParseError`
— che implementa `Display`, `Debug`, `PartialEq` ed `Eq` — insieme a
`arch_parse_error_tag(e: ArchParseError) -> Text`:

| Variante | `arch_parse_error_tag` | Quando viene sollevata |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | Il nome del campo è esterno all'elenco dei 13 campi (include un suggerimento ortografico vicino quando disponibile) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | Il valore dell'argomento ha una forma AST errata o è stato passato posizionalmente |
| `MissingRequired { field: Text }` | `"missing_required"` | Un campo obbligatorio è stato omesso in modalità strict |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Nome di variante non riconosciuto per `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier`, ecc. |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | L'espressione passata al parser non è una chiamata `@arch_module(...)` |

Lato kernel (`crates/verum_kernel/src/arch_parse.rs`), gli attributi
`@arch_module` duplicati o i nomi di campo duplicati all'interno di un singolo
attributo vengono inoltre rifiutati con un errore di dichiarazione duplicata.

## Primitive canoniche e smart constructor (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Capability e famiglie di tag {#capabilities-and-tag-families}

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

Tipi di tag di supporto:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (millisecondi), `OnEvent(Text)`, con gli helper `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` ed `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` con ripiego conservativo `capability_schema_inferred_default()`.

#### Smart constructor di `Capability` (`capability_*`) {#capability-smart-constructors-capability}

| Costruttore | Firma | Valore `Capability` equivalente |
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

### Confini, fondazioni, livelli, strati e cicli di vita {#boundaries-foundations-tiers-strata-and-lifecycles}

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

- **Tipi di supporto per `Boundary`:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`) e `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Sussunzione di fondazione (`foundation_directly_subsumed_by`):** riflessiva su tutte le varianti non personalizzate, più due inclusioni canoniche senza ponte — `Mltt` in `Cic` e `Hott` in `Cubical`. Coppie tra paradigmi diversi (come `ZfcTwoInacc` e `Hott`) richiedono un `@framework(bridge_corpus, ...)` esplicito. Etichettare `Foundation.Hott` o `Foundation.Cubical` su codice implementato in Verum standard (`ZfcTwoInacc`) attiva `FoundationForgery` (`ATS-V-AP-023`).
- **Compatibilità di livello (`tier_compatible_with`):** riflessiva su `Interp`, `Aot` e `Gpu`, e appartenenza all'insieme rispetto a `MultiTier`. `Tier.Check` (solo type-checking) è incompatibile con ogni livello eseguibile.
- **Ammissibilità dello strato (`stratum_is_admissible`):** `true` per `LFnd`, `LCls` e `LClsTop`; `false` esclusivamente per `LAbs` (rivendicare `LAbs` attiva `ATS-V-AP-011`).
- **Poset di rango del ciclo di vita (`lifecycle_rank` e `lifecycle_cve_glyph`):**
  `Theorem` (rango 6, `"T"`) `>` `Definition` / `Conditional` (rango 5, `"D"` / `"C"`) `>` `Postulate` (rango 4, `"P"`) `>` `Plan` (rango 3, `"Plan"`) `>` `Hypothesis` (rango 2, `"H"`) `>` `Interpretation` (rango 1, `"I"`, rifiutato nei corpus maturi da `lifecycle_is_mature_corpus_forbidden`) `>` `Retracted` / `Obsolete` (rango 0, `"✗"` / `"O"`).
- **Chiusura CVE (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy` ordina le nove strategie da `Runtime` (0) attraverso `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified` fino a `Synthesize` (8) tramite `verify_strategy_rank`. `cve_closure_degree(cve)` conta gli assi popolati (`0..=3`), e `cve_closure_is_fully_closed(cve)` vale se e solo se tutti e tre gli assi sono impostati. `CveAxisMode` (`Positive`, `Partial`, `Absent`) e `seven_configurations_closure_witness(c, v, e)` mappano ogni tripla nello spazio di configurazione a 27 celle sul suo glifo canonico di ciclo di vita produttivo (`"[T]"`, `"[C]"`, `"[H]"` o `"[I]"`).

### `ModuleShape` e vincoli puri di soundness {#moduleshape-and-pure-soundness-pins}

`ModuleShape` è l'impronta aggregata costruita da `@arch_module(...)`
(`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`,
`cve_closure`, `lifecycle`, `composes_with`, `strict` e
`declarations: Maybe<ShapeDeclarations>`). Gli helper puri dei tag
(`tier_tag`, `stratum_tag`, `foundation_tag`, `lifecycle_tag`,
`verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`) e i
vincoli di invariante decidibili (`lifecycle_rank_strict_order_holds`,
`stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`,
`tier_check_runs_nothing`, `seven_configurations_closure_exhaustive`)
vengono eseguiti direttamente in Verum senza attraversare il kernel.

## Tipi di specifica CVE (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types` rende operative le primitive delle leggi
architetturali CVE racchiuse opzionalmente in `ShapeDeclarations` (costruito
vuoto tramite `shape_declarations_empty()`).

| Tipo | Varianti / Campi | Helper puri e semantica |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Solo `StructuralReadiness` è il contenuto canonico dell'asse CVE-E. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. I cog `[T]` in modalità strict senza dichiarazione esplicita attivano `ATS-V-AP-038`. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Le asserzioni non-CHL prive di ancoraggio attivano `ATS-V-AP-039`. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — soglia sufficiente per l'asse costruttivo |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — soglia sufficiente per l'asse di verifica |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — soglia sufficiente per la prontezza strutturale |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Termina gli audit in modalità strict una volta raggiunte le soglie; ometterlo in modalità strict attiva `ATS-V-AP-037` (`BoundlessAudit`). |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` modifica la legge architetturale; `L2Refinement` affina la metodologia) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Record strutturato di provenienza per i difetti segnalati contro l'architettura stessa |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Classificatore di punto fisso mediante proprietà universale con smart constructor `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Riarticola le forme di modulo autoreferenziali come `(T_X, Fix(T_X))`; la sua assenza su forme autoreferenziali attiva `ATS-V-AP-040` (`SelfReferenceWithoutOperator`). Segnaposto per i test: `self_reference_witness_unspecified()`. |

`FixpointCategory` possiede le varianti `CompleteMetricSpace`, `CompleteLattice`,
`CocompleteCategory` e `CustomCategory(Text)`; `EndomorphismClass` possiede
`Contracting`, `Monotone`, `ContinuousFunctor` e
`CustomEndomorphismClass(Text)`; `FixpointTheorem` possiede `Banach`,
`Tarski`, `Adamek` e `Custom(Text)`.

## Ontologia delle capability personalizzate (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Ogni `Capability.CustomCapability(name)` usato in una dichiarazione
`@arch_module(...)` deve comparire in `ATS_V_CANONICAL_CAPABILITIES` (o in un
registro esteso dal corpus). I nomi personalizzati non registrati falliscono
il controllo dell'ontologia delle capability, impedendo a un cog di fabbricare
tag privilegiati inline.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Descrizione |
| --- | --- | --- |
| `"logger"` | `false` | Sink di logging strutturato per l'emissione di record di log |
| `"metrics"` | `false` | Emettitore di metriche per contatori, gauge e istogrammi |
| `"tracing"` | `false` | Emettitore di span di tracing distribuito |
| `"config_read"` | `false` | Accesso in sola lettura all'archivio di configurazione |
| `"config_admin"` | `true` | Modifica della configurazione a livello amministrativo |
| `"supervisor_spawn"` | `false` | Avvio di un task figlio in un albero di supervisione strutturato |
| `"kernel_intrinsic"` | `true` | Invocazione di un intrinsic del kernel tramite `@kernel_discharge` |

Tutte le voci canoniche recano attualmente `deprecation: Maybe.None`.

## Catalogo degli anti-pattern (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` enumera 46 anti-pattern canonici distribuiti su cinque fasce,
ciascuno associato a un codice stabile `ATS-V-AP-NNN` da `anti_pattern_code_str`
e a un identificatore breve da `anti_pattern_name`. `anti_pattern_full_roster()`
restituisce tutte le 46 voci (fissato da
`anti_pattern_roster_size_invariant()`), e `anti_pattern_is_proof_honesty`
identifica la fascia di onestà delle dimostrazioni.

| Fascia | Codici | Pattern rappresentativi |
| --- | --- | --- |
| Nucleo capability e composizione | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Estensioni di confine, ciclo di vita e ontologia | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| Rami modali-temporali MTAC | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| Fascia di igiene dell'articolazione CVE | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Fascia di onestà delle dimostrazioni e anti-reward-hacking | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Ogni `AntiPatternViolation` trasporta `code`, `severity: Severity` (`Error`,
`Warning` o `Hint`, etichettato da `severity_tag`), `summary`, `human_message` e
`auto_fix_suggestion: Maybe<Text>`. `DiagnosticContext` fornisce `cog_name` e
`parent_module: Maybe<Text>` (valore predefinito tramite
`diagnostic_context_default()`).

## Calcolo Architetturale Modale-Temporale (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC modella l'architettura come un funtore da tempo, decisioni e osservatori
verso forme di modulo usando `TimePoint` (`Past(Int)`, `Now`, `Future(Int)`,
`Counterfactual(Text)`), `Decision` / `DecisionOption`, `Observer` (`EndUser`,
`PeerCog`, `Stakeholder`, `Auditor`, `Adversary`), `ArchProposition`
(`HasCapability(Text)`, `FoundationStable`, `PublicApiUnchanged`,
`CustomProposition(Text)`), `ModalAssertion`, `ArchEvolution`
(`ComplexityClass`, `Reversibility`), `CounterfactualPair` e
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

Helper puri e vincoli di soundness: `time_point_tag`, `time_point_precedes`
(reticolo non lineare; rami controfattuali distinti sono incomparabili),
`decision_is_resolved`, `observer_tag`, `observer_full_canonical_roster` (elenco
esatto dei cinque osservatori, fissato da `observer_roster_size_invariant`),
`modal_assertion_tag`, `modal_is_temporal`, `modal_is_modal`
(`modal_temporal_disjoint`), `arch_proposition_tag`,
`adjunction_witness_is_adjoint_of` (`adjunction_mirror_symmetry`) e
`time_counterfactual_branches_isolated`.

## Ragionamento controfattuale (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

La valutazione non distruttiva «what if» confronta le decisioni `ModuleShape`
di base e alternative su 11 proiezioni `ArchMetric` di riferimento più
`CustomMetric(Text)` (`MetricValue`: `IntegerMetric`, `FloatMetric`,
`CategoricalMetric`, `UnknownMetric`) e valuta ciascuna proposizione di stabilità
in uno stato `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`,
`HoldsNeither`).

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

Helper puri e vincoli: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (restituisce `true` se e solo se
`invariant_evaluations` non è vuoto e ogni voce è `InvariantStatus.HoldsBoth`),
`report_diverging_metric_count_predicate`, `invariant_status_uniqueness_pin` e
`empty_invariants_unstable_pin`.

## Analizzatore di aggiunzione (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modella i refactoring come coppie di funtori aggiunti `F: Old → New ⊣ G: New → Old`
su quattro riconoscitori canonici (`InlineExtract`, `SpecialiseGeneralise`,
`DecomposeCompose`, `StrengthenWeaken`) più `CustomAdjunction(Text)` con
`RefactoringDirection` (`Forward` o `Backward`). L'analisi restituisce un
`AdjunctionAnalysis` contenente `PreservedCoverage`, `GainedCoverage` e
`AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`, `PreservationFailure`,
`GainClaimFailure`). Le catene sequenziali si compongono tramite
`RefactoringChain` e `ChainAnalysis`; le catene vuote sono rifiutate da
`chain_acceptance_predicate` (fissato da `empty_chain_rejected_pin` e
`verdict_acceptance_uniqueness_pin`). Helper puri:
`canonical_adjunction_tag`, `refactoring_direction_tag`,
`adjunction_verdict_tag`, `adjunction_verdict_is_accepted`,
`all_preservation_holds` e `all_gain_holds`.

## Verificatore di equivalenza di Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` aggrega i record `ObserverAgreement` (`AgreementStatus`: `Agree`
o `Disagree`) confrontando le proiezioni `ShapeObservation` (`EndUserView`,
`PeerCogView`, `StakeholderView`, `AuditorView`, `AdversaryView`) sull'elenco
canonico dei cinque osservatori:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` restituisce `true` se e solo se
`agreements` non è vuoto e `all_agreements_agree` vale; `count_disagreements`
conteggia le voci `Disagree`, mentre il ponte del kernel
`kernel_arch_yoneda_canonical_roster_complete` richiede la presenza dell'intero
elenco dei cinque osservatori. Helper di supporto e pin:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` e
`agreement_status_disjoint_pin`.

## Composizione (`composition.vr`) {#composition-composition-vr}

La composizione tipizzata `A ⊗ B` restituisce `CompositionResult`
(`Composed(ModuleShape)` o `Rejected(List<AntiPatternViolation>)`) con gli helper
`composition_result_is_composed`, `composition_result_tag` e
`composition_result_violation_count`. La buona formazione della composizione
verifica il flusso delle capability (`B.requires ⊆ A.exposes`), la compatibilità
delle fondazioni, la compatibilità dei livelli, l'ammissibilità dello strato
(nessun `LAbs`) e l'aciclicità; l'associatività `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`
è supportata da `kernel_arch_composition_associative`.

## Invarianti di corpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

La verifica trasversale tra cog controlla quattro regole canoniche
`CorpusInvariant` lungo il grafo delle dipendenze montato (restituite da
`corpus_invariant_full_list`, fissate da
`corpus_invariant_roster_size_invariant`):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — il grafo di composizione è aciclico su tutti i cog.
- `FoundationConsistency` (`"foundation_consistency"`) — i cog condividono una fondazione o dichiarano un `@framework(bridge_corpus, ...)` esplicito.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — nessun cog dichiara `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — ogni capability richiesta è esposta da un cog produttore oppure registrata con `transfers_privilege: true` in `capability_ontology`.

`CorpusReport` aggrega `total_cogs` e `violations: List<CorpusViolation>` con gli
helper `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()` e `corpus_report_is_load_bearing`.

## Orchestratore di fase (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` rispecchia il driver di fase del kernel in
`crates/verum_kernel/src/arch_phase.rs` (collegato nella pipeline del
compilatore tra l'inferenza dei tipi e la generazione di codice VBC in
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). La fase percorre ogni
modulo senza uscita anticipata, così da far emergere tutti gli errori di parsing e
le violazioni di anti-pattern in un solo passaggio.

Espone `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport` e gli helper puri
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count` e
`composition_verification_is_load_bearing`.

## Ponti di scarico verso il kernel (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

Ogni controllo architetturale non decidibile in `core.architecture` è dichiarato
come assioma `@framework(ats_v, ...)` dotato di un'annotazione
`@kernel_discharge("<intrinsic>")` che instrada direttamente verso il kernel di
dimostrazione:

| Sottomodulo | Assiomi `@kernel_discharge` | Aspetto scaricato |
| --- | --- | --- |
| `anti_patterns.vr` (nucleo base) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Disciplina base di capability, confini, composizione, ciclo di vita, fondazione, chiusura CVE, dispatch completo dei 46 pattern e testimone di soundness end-to-end |
| `anti_patterns.vr` (chiusure di hardening) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Validazione delle capability personalizzate registrate, completezza di Yoneda su tutti i cinque osservatori, chiusura CVE incondizionata per `Lifecycle.Theorem` e validazione della grammatica delle risorse `consumes` |
| `anti_patterns.vr` (igiene dell'articolazione CVE) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Scarico per singolo pattern da `ATS-V-AP-033` a `ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Invarianti strutturali modali-temporali e `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Motore non distruttivo di metriche e invarianti controfattuali |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Classificazione dei refactoring aggiunti e analisi delle catene |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Verificatore di equivalenza di Yoneda a cinque osservatori |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | Buona formazione di `A ⊗ B` e vincolo di associatività |
| `corpus.vr` | `kernel_arch_corpus_verify` | Verificatore degli invarianti di corpus tra cog (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Driver della fase ATS-V del compilatore (`run_arch_phase`) |

## Allineamento tra i due lati {#cross-side-alignment}

Le primitive lato kernel risiedono in `crates/verum_kernel/src/arch*.rs`, e
`crates/verum_kernel/tests/k_arch_v_alignment.rs` vincola insieme entrambi i
lati in modo che qualsiasi divergenza di varianti, campi, tag o helper faccia
fallire la CI prima del merge. Ciò segue la stessa disciplina di unica fonte di
verità adottata da `crates/verum_common/src/well_known_types.rs` e
`core/base/primitives.vr`.

## Stato {#status}

| File | Stato | Suite di conformità |
| --- | --- | --- |
| `mod.vr` | **partial** | — (riesportazioni ombrello dei sottomoduli verificati) |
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

## Vedere anche {#see-also}

- [Architettura inferita e fissata](../architecture-types/ats-v2-direction.md) — ruoli distinti di dichiarazioni scritte, dipendenze inferite e obblighi di dimostrazione.
- [Stdlib → proof](./proof.md) — scarico verso il kernel di dimostrazione e certificati.
- [Stdlib → math](./math.md) — strati MSFS e registri dei framework referenziati da `@arch_module`.
- [Stdlib → action](./action.md) — attuazioni lato DC e verifica di coerenza.
