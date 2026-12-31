---
sidebar_position: 4
title: architecture
description: "Biblioteca del Sistema de Tipos Arquitectónicos ATS-V — primitivas canónicas, constructores inteligentes, tipos de especificación CVE, catálogo de 46 antipatrones, MTAC, análisis contrafactual, adjunción, Yoneda, composición, corpus, ontología de capacidades y orquestación de fase."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en las 11 suites de submódulos de core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus y phase). Los puentes de descargo del núcleo y la paridad AOT nativa se siguen por separado."
locale: "es"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/es/docs/stdlib/architecture"
---

# `core.architecture` — Sistema de Tipos Arquitectónicos ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` es el lado nativo en Verum del **Sistema de Tipos
Arquitectónicos (ATS-V)**. Refleja las primitivas del núcleo de demostración en
`crates/verum_kernel/src/arch*.rs`, fijadas frente a derivas mediante la
suite de pruebas de alineación cruzada en
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Capa de anillo:** Anillo 5 (`domain`) en `core/rings.toml`.
- **Ruta de importación:** `core.architecture` (reexporta tipos, funciones
  auxiliares puras y puentes de descargo del núcleo desde `types`,
  `capability_ontology`, `anti_patterns`, `mtac`, `counterfactual`,
  `adjunction`, `yoneda`, `composition`, `corpus`, `phase` y `parse`).
- **Cuándo elegir `core.architecture` frente a alternativas:** utilice
  `@arch_module(...)` y `core.architecture` para declarar e inspeccionar
  límites arquitectónicos a nivel de `cog`, capacidades, fundamentos,
  ciclos de vida e invariantes de refactorización. Para inyección de
  dependencias en tiempo de ejecución utilice [`core.context`](./context.md);
  para certificados de demostración y descargo de tácticas utilice
  [`core.proof`](./proof.md).

## Disciplina de reutilización frente a invención {#reuse-over-invention-discipline}

ATS-V no introduce un sistema de tipos separado ni nuevas producciones
gramaticales. Se apoya en tres mecanismos existentes de Verum:

1. **Un atributo tipado** — `@arch_module(...)` — analizado mediante la
   sintaxis estándar de argumentos de atributo en `grammar/verum.ebnf`.
2. **Esta biblioteca** — tipos suma, registros y funciones puras ordinarias
   de Verum que reflejan las primitivas del lado del núcleo.
3. **Puentes de descargo del núcleo** — axiomas `@kernel_discharge("<intrinsic>")`
   que vinculan análisis estáticos no decidibles al núcleo de demostración,
   siguiendo el mismo patrón que `core.verify.separation_soundness` y
   `core.verify.codegen_soundness`.

La disciplina de uso subestructural (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) se adjunta de forma ortogonal en el punto de enlace mediante
`@quantity(...)` en lugar de duplicar variantes de `Capability`.

## Elección de un submódulo de ATS-V {#choosing-an-atsv-submodule}

| Necesidad | Qué utilizar | Superficie principal |
| --- | --- | --- |
| Declarar capacidades, límites, niveles, estratos y ciclos de vida de módulos | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Registrar capacidades personalizadas o inspeccionar el catálogo de 46 antipatrones | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Modelar la evolución arquitectónica, los compromisos contrafactuales y las refactorizaciones adjuntas | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Verificar la equivalencia de Yoneda de cinco observadores, la composición tipada `A ⊗ B` y los invariantes de corpus | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Inyección de dependencias en tiempo de ejecución o descargo formal de certificados de demostración | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Inicio rápido {#quick-start}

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

## Declaraciones de módulo, sintaxis de atributos y cobertura {#module-declarations-attribute-syntax-and-coverage}

### Alcance de la verificación {#enforcement-scope}

- **Puerta de cobertura de la biblioteca estándar:** la cobertura de
  atestación `@arch_module(...)` en `core/` es completa — cada archivo `.vr`
  que lleva una cabecera de archivo `module core;` o `module core.<path>;`
  declara un único límite de módulo `@arch_module(...)` válido y analizado,
  impuesto de forma continua por la prueba de alineación cruzada
  `pin_universal_arch_module_coverage_in_core` en
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **Qué se excluye o rechaza:** los archivos sin una cabecera `module core...;`
  no son comprobados por esa puerta de cobertura de stdlib. Los comentarios que
  mencionan `@arch_module`, los atributos colocados en funciones y los atributos
  colocados en submódulos en línea no cuentan como declaraciones a nivel de
  archivo. Los atributos `@arch_module(...)` repetidos en el mismo límite de
  módulo o los nombres de campo repetidos dentro de un mismo atributo se rechazan
  como declaraciones duplicadas.
- **Módulos de usuario sin anotar:** durante la compilación, los módulos sin una
  declaración `@arch_module(...)` reciben `shape_default_for_unannotated()` y
  superan las comprobaciones de forma vacua en modo blando (`strict: false`).
- **Alcance de la comprobación:** la puerta de cobertura valida la presencia del
  atributo y la sintaxis de sus argumentos; no establece la corrección funcional
  ni la completitud del análisis arquitectónico de un módulo.

### Sintaxis de argumentos de atributo (`:` frente a `=`) {#attribute-argument-syntax-vs}

La sintaxis canónica de `@arch_module(...)` utiliza argumentos con nombre
separados por dos puntos (`field: value`):

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

El analizador de atributos del núcleo (`crates/verum_kernel/src/arch_parse.rs`)
también acepta argumentos con nombre separados por igual (`field = value`), como:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Ambas formas se asignan al mismo despacho del analizador de 13 campos. Los
argumentos posicionales sin nombre de campo se rechazan siempre con
`ArchParseError.InvalidValue`.

### Intención declarada y `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` identifica una definición y no un teorema demostrado.
No añada etiquetas de teorema, invariantes preservados ni testigos de
demostración únicamente para satisfacer la cobertura. Añada solo las restricciones
y evidencias que el módulo proporcione realmente. En particular, un campo
`requires` o `exposes` omitido registra `false` en
`ModuleShape.capability_fields` (`CapabilityFieldPresence`) y no impone
ninguna restricción declarada, mientras que una lista explícitamente vacía
(`requires: []`) registra `true` y restringe esa superficie a ser vacía.

Una declaración debe seguir interpretándose junto con las operaciones resueltas
por el compilador, las entradas de análisis disponibles y cualquier evidencia
verificada de forma independiente. Véase
[arquitectura inferida y fijada](../architecture-types/ats-v2-direction.md)
para los roles separados de las declaraciones, las dependencias inferidas y las
obligaciones de demostración.

## Catálogo de módulos {#module-roster}

| Archivo | Función |
| --- | --- |
| `types.vr` | Primitivas canónicas (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), constructores inteligentes `capability_*`, tipos de especificación CVE y auxiliares puros |
| `parse.vr` | Tipo de error de análisis de `@arch_module(...)` (`ArchParseError`) y la lista canónica de 13 campos (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Registro de capacidades personalizadas (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | Catálogo de 46 patrones (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), auxiliares puros de catálogo y puentes de descargo del núcleo |
| `mtac.vr` | Cálculo Arquitectónico Modal-Temporal (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Razonamiento contrafactual no destructivo (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Analizador de adjunción de refactorizaciones (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Verificador de equivalencia de Yoneda (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Composición tipada `A ⊗ B` (`CompositionResult`) y puente de asociatividad |
| `corpus.vr` | Invariantes entre cogs (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Superficie del orquestador de fase de compilación (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Raíz del módulo paraguas y reexportaciones |

## Campos canónicos de `@arch_module` y errores de análisis (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` devuelve los 13 nombres de campo exactos
aceptados dentro de `@arch_module(...)`, fijados por
`arch_module_field_count_invariant()`.

| Campo | Forma de valor aceptada | Significado |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Capacidades expuestas externamente por el módulo |
| `requires` | `List<Capability>` | Capacidades requeridas de módulos pares |
| `preserves` | `List<BoundaryInvariant>` | Invariantes de límite respetados entre llamadas internas |
| `consumes` | `List<Text>` | Presupuestos de recursos lineales/afines con formato `<resource_kind>/<positive_int> <unit>` (`bytes`, `ops`, `ms` o `ns`) |
| `at_tier` | `Tier` | Nivel de ejecución permitido (`Interp`, `Aot`, `Gpu`, `Check` o `MultiTier([...])`) |
| `foundation` | `Foundation` | Perfil de fundamento metateórico (por defecto `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Posición en el espacio de moduli MSFS (por defecto `MsfsStratum.LFnd`; `LAbs` está prohibido) |
| `lifecycle` | `Lifecycle` | Etapa de maduración epistémica |
| `cve_closure_C` | `Text` | Ruta del testigo constructivo (eje K/C de `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Paso de la escalera de verificación (eje V de `CveClosure`) |
| `cve_closure_E` | `Text` | Punto de entrada ejecutable o comando de auditoría (eje E de `CveClosure`) |
| `composes_with` | `List<Text>` | Rutas de módulos pares compuestos con este cog |
| `strict` | `Bool` | Interruptor de modo estricto (`true` convierte el cierre CVE faltante y las advertencias suaves en errores duros) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` expone el enumerado de cinco variantes `ArchParseError`
— que implementa `Display`, `Debug`, `PartialEq` y `Eq` — junto con
`arch_parse_error_tag(e: ArchParseError) -> Text`:

| Variante | `arch_parse_error_tag` | Cuándo se produce |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | El nombre del campo está fuera de la lista de 13 campos (incluye sugerencia ortográfica cercana cuando está disponible) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | El valor del argumento tiene una forma AST incorrecta o se pasó posicionalmente |
| `MissingRequired { field: Text }` | `"missing_required"` | Se omitió un campo obligatorio en modo estricto |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Nombre de variante no reconocido para `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier`, etc. |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | La expresión pasada al analizador no es una llamada `@arch_module(...)` |

En el lado del núcleo (`crates/verum_kernel/src/arch_parse.rs`), los atributos
`@arch_module` duplicados o los nombres de campo duplicados dentro de un mismo
atributo se rechazan adicionalmente con un error de declaración duplicada.

## Primitivas canónicas y constructores inteligentes (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Capacidades y familias de etiquetas {#capabilities-and-tag-families}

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

Tipos de etiqueta auxiliares:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (milisegundos), `OnEvent(Text)`, con los auxiliares `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` y `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` con respaldo conservador `capability_schema_inferred_default()`.

#### Constructores inteligentes de `Capability` (`capability_*`) {#capability-smart-constructors-capability}

| Constructor | Firma | Valor `Capability` equivalente |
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

### Límites, fundamentos, niveles, estratos y ciclos de vida {#boundaries-foundations-tiers-strata-and-lifecycles}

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

- **Tipos auxiliares de límite:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`) y `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Subsunción de fundamentos (`foundation_directly_subsumed_by`):** reflexiva sobre todas las variantes no personalizadas más dos inclusiones canónicas sin puente — `Mltt` en `Cic` y `Hott` en `Cubical`. Los pares entre paradigmas (como `ZfcTwoInacc` y `Hott`) requieren un `@framework(bridge_corpus, ...)` explícito. Etiquetar `Foundation.Hott` o `Foundation.Cubical` en código implementado en Verum estándar (`ZfcTwoInacc`) dispara `FoundationForgery` (`ATS-V-AP-023`).
- **Compatibilidad de niveles (`tier_compatible_with`):** reflexiva sobre `Interp`, `Aot` y `Gpu`, y pertenencia a conjunto frente a `MultiTier`. `Tier.Check` (solo comprobación de tipos) es incompatible con todo nivel ejecutable.
- **Admisibilidad de estratos (`stratum_is_admissible`):** `true` para `LFnd`, `LCls` y `LClsTop`; `false` exclusivamente para `LAbs` (reclamar `LAbs` dispara `ATS-V-AP-011`).
- **Conjunto parcialmente ordenado de rango de ciclo de vida (`lifecycle_rank` y `lifecycle_cve_glyph`):**
  `Theorem` (rango 6, `"T"`) `>` `Definition` / `Conditional` (rango 5, `"D"` / `"C"`) `>` `Postulate` (rango 4, `"P"`) `>` `Plan` (rango 3, `"Plan"`) `>` `Hypothesis` (rango 2, `"H"`) `>` `Interpretation` (rango 1, `"I"`, rechazado en corpus maduros por `lifecycle_is_mature_corpus_forbidden`) `>` `Retracted` / `Obsolete` (rango 0, `"✗"` / `"O"`).
- **Cierre CVE (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy` ordena las nueve estrategias desde `Runtime` (0) pasando por `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified` hasta `Synthesize` (8) mediante `verify_strategy_rank`. `cve_closure_degree(cve)` cuenta los ejes poblados (`0..=3`), y `cve_closure_is_fully_closed(cve)` se cumple si y solo si los tres ejes están establecidos. `CveAxisMode` (`Positive`, `Partial`, `Absent`) y `seven_configurations_closure_witness(c, v, e)` asignan cada terna en el espacio de configuración de 27 celdas a su glifo de ciclo de vida productivo canónico (`"[T]"`, `"[C]"`, `"[H]"` o `"[I]"`).

### `ModuleShape` y anclajes puros de solidez {#moduleshape-and-pure-soundness-pins}

`ModuleShape` es la huella agregada construida a partir de `@arch_module(...)`
(`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`,
`cve_closure`, `lifecycle`, `composes_with`, `strict` y
`declarations: Maybe<ShapeDeclarations>`). Los auxiliares puros de etiquetas
(`tier_tag`, `stratum_tag`, `foundation_tag`, `lifecycle_tag`,
`verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`) y los anclajes
de invariantes decidibles (`lifecycle_rank_strict_order_holds`,
`stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`,
`tier_check_runs_nothing`, `seven_configurations_closure_exhaustive`)
se ejecutan directamente en Verum sin cruzar al núcleo.

## Tipos de especificación CVE (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types` operacionaliza las primitivas de ley arquitectónica
CVE empaquetadas opcionalmente dentro de `ShapeDeclarations` (construidas vacías
mediante `shape_declarations_empty()`).

| Tipo | Variantes / Campos | Auxiliares puros y semántica |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Solo `StructuralReadiness` es el contenido canónico del eje CVE-E. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. Los cogs `[T]` en modo estricto sin declaración explícita disparan `ATS-V-AP-038`. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Las afirmaciones no CHL sin anclaje disparan `ATS-V-AP-039`. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — umbral suficiente del eje constructivo |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — umbral suficiente del eje de verificación |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — umbral suficiente de preparación estructural |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Finaliza las auditorías estrictas una vez cumplidos los umbrales; omitirlo en modo estricto dispara `ATS-V-AP-037` (`BoundlessAudit`). |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` modifica la ley arquitectónica; `L2Refinement` refina la metodología) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Registro estructurado de procedencia para defectos presentados contra la propia arquitectura |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Clasificador de punto fijo por propiedad universal con constructores inteligentes `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Rearticula formas de módulo autorreferenciales como `(T_X, Fix(T_X))`; su ausencia en formas autorreferenciales dispara `ATS-V-AP-040` (`SelfReferenceWithoutOperator`). Marcador de posición de pruebas: `self_reference_witness_unspecified()`. |

`FixpointCategory` tiene las variantes `CompleteMetricSpace`, `CompleteLattice`,
`CocompleteCategory` y `CustomCategory(Text)`; `EndomorphismClass`
tiene `Contracting`, `Monotone`, `ContinuousFunctor` y
`CustomEndomorphismClass(Text)`; `FixpointTheorem` tiene `Banach`,
`Tarski`, `Adamek` y `Custom(Text)`.

## Ontología de capacidades personalizadas (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Cada `Capability.CustomCapability(name)` utilizado en una declaración
`@arch_module(...)` debe aparecer en `ATS_V_CANONICAL_CAPABILITIES` (o en un
registro extendido por el corpus). Los nombres personalizados no registrados
fallan la comprobación de ontología de capacidades para que un cog no pueda
fabricar etiquetas privilegiadas en línea.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Descripción |
| --- | --- | --- |
| `"logger"` | `false` | Sumidero de registro estructurado para emitir registros de log |
| `"metrics"` | `false` | Emisor de métricas para contadores, indicadores e histogramas |
| `"tracing"` | `false` | Emisor de intervalos (*spans*) de trazado distribuido |
| `"config_read"` | `false` | Acceso de solo lectura al almacén de configuración |
| `"config_admin"` | `true` | Mutación de configuración a nivel de administrador |
| `"supervisor_spawn"` | `false` | Lanzar una tarea hija en un árbol de supervisión estructurado |
| `"kernel_intrinsic"` | `true` | Invocar un intrínseco del núcleo mediante `@kernel_discharge` |

Todas las entradas canónicas llevan actualmente `deprecation: Maybe.None`.

## Catálogo de antipatrones (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` enumera 46 antipatrones canónicos en cinco bandas, cada uno
asignado a un código estable `ATS-V-AP-NNN` mediante `anti_pattern_code_str`
y a un identificador corto mediante `anti_pattern_name`.
`anti_pattern_full_roster()` devuelve las 46 entradas (fijadas por
`anti_pattern_roster_size_invariant()`), y `anti_pattern_is_proof_honesty`
identifica la banda de honestidad de demostración.

| Banda | Códigos | Patrones representativos |
| --- | --- | --- |
| Núcleo de capacidades y composición | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Extensiones de límite, ciclo de vida y ontología | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| Brazos modal-temporales MTAC | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| Banda de higiene de articulación CVE | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Banda de honestidad de demostración y antimanipulación de recompensas | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Cada `AntiPatternViolation` lleva `code`, `severity: Severity`
(`Error`, `Warning` o `Hint`, etiquetado por `severity_tag`), `summary`,
`human_message` y `auto_fix_suggestion: Maybe<Text>`.
`DiagnosticContext` suministra `cog_name` y `parent_module: Maybe<Text>`
(por defecto mediante `diagnostic_context_default()`).

## Cálculo Arquitectónico Modal-Temporal (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC modela la arquitectura como un funtor desde tiempo, decisiones y observadores
hacia formas de módulo usando `TimePoint` (`Past(Int)`, `Now`, `Future(Int)`,
`Counterfactual(Text)`), `Decision` / `DecisionOption`,
`Observer` (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`),
`ArchProposition` (`HasCapability(Text)`, `FoundationStable`,
`PublicApiUnchanged`, `CustomProposition(Text)`), `ModalAssertion`,
`ArchEvolution` (`ComplexityClass`, `Reversibility`),
`CounterfactualPair` y `AdjunctionWitness`.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

Auxiliares puros y anclajes de solidez: `time_point_tag`,
`time_point_precedes` (retículo no lineal; las ramas contrafactuales distintas
son incomparables), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster` (lista exacta de cinco observadores, fijada por
`observer_roster_size_invariant`), `modal_assertion_tag`,
`modal_is_temporal`, `modal_is_modal` (`modal_temporal_disjoint`),
`arch_proposition_tag`, `adjunction_witness_is_adjoint_of`
(`adjunction_mirror_symmetry`) y `time_counterfactual_branches_isolated`.

## Razonamiento contrafactual (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

La evaluación no destructiva «qué pasaría si» compara decisiones base y
alternativas de `ModuleShape` en 11 proyecciones base de `ArchMetric` más
`CustomMetric(Text)` (`MetricValue`: `IntegerMetric`, `FloatMetric`,
`CategoricalMetric`, `UnknownMetric`) y evalúa cada proposición de estabilidad
hacia un `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`,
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

Auxiliares puros y anclajes: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (devuelve `true` si y solo si
`invariant_evaluations` no es vacía y cada entrada es `InvariantStatus.HoldsBoth`),
`report_diverging_metric_count_predicate`,
`invariant_status_uniqueness_pin` y `empty_invariants_unstable_pin`.

## Analizador de adjunción (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modela refactorizaciones como pares de funtores adjuntos `F: Old → New ⊣ G: New → Old`
en cuatro reconocedores canónicos (`InlineExtract`, `SpecialiseGeneralise`,
`DecomposeCompose`, `StrengthenWeaken`) más `CustomAdjunction(Text)`
con `RefactoringDirection` (`Forward` o `Backward`). El análisis devuelve
un `AdjunctionAnalysis` con `PreservedCoverage`, `GainedCoverage`
y `AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`). Las cadenas secuenciales se componen
mediante `RefactoringChain` y `ChainAnalysis`; las cadenas vacías son rechazadas
por `chain_acceptance_predicate` (fijado por `empty_chain_rejected_pin`
y `verdict_acceptance_uniqueness_pin`). Auxiliares puros:
`canonical_adjunction_tag`, `refactoring_direction_tag`,
`adjunction_verdict_tag`, `adjunction_verdict_is_accepted`,
`all_preservation_holds` y `all_gain_holds`.

## Verificador de equivalencia de Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` agrega registros `ObserverAgreement`
(`AgreementStatus`: `Agree` o `Disagree`) comparando proyecciones
`ShapeObservation` (`EndUserView`, `PeerCogView`, `StakeholderView`,
`AuditorView`, `AdversaryView`) a través de la lista canónica de cinco observadores:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` devuelve `true` si y solo si `agreements`
no es vacía y se cumple `all_agreements_agree`; `count_disagreements`
contabiliza las entradas `Disagree`, y el puente del núcleo
`kernel_arch_yoneda_canonical_roster_complete` exige que esté presente la lista
completa de cinco observadores. Auxiliares y anclajes de soporte:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` y
`agreement_status_disjoint_pin`.

## Composición (`composition.vr`) {#composition-composition-vr}

La composición tipada `A ⊗ B` devuelve `CompositionResult`
(`Composed(ModuleShape)` o `Rejected(List<AntiPatternViolation>)`)
con los auxiliares `composition_result_is_composed`, `composition_result_tag`
y `composition_result_violation_count`. La composición bien formada comprueba
el flujo de capacidades (`B.requires ⊆ A.exposes`), la compatibilidad de fundamentos,
la compatibilidad de niveles, la admisibilidad de estratos (sin `LAbs`) y la aciclicidad;
la asociatividad `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` está respaldada por
`kernel_arch_composition_associative`.

## Invariantes del corpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

La verificación entre cogs comprueba cuatro reglas canónicas `CorpusInvariant`
a través del grafo de dependencias montado (devueltas por
`corpus_invariant_full_list`, fijadas por
`corpus_invariant_roster_size_invariant`):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — el grafo de composición es acíclico entre todos los cogs.
- `FoundationConsistency` (`"foundation_consistency"`) — los cogs comparten un fundamento o declaran un `@framework(bridge_corpus, ...)` explícito.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — ningún cog declara `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — cada capacidad requerida es expuesta por un cog productor o está registrada con `transfers_privilege: true` en `capability_ontology`.

`CorpusReport` agrega `total_cogs` y `violations: List<CorpusViolation>`
con los auxiliares `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()` y `corpus_report_is_load_bearing`.

## Orquestador de fase (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` refleja el controlador de fase del núcleo en
`crates/verum_kernel/src/arch_phase.rs` (conectado en la canalización del compilador
entre la inferencia de tipos y la generación de código VBC en
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). La fase recorre cada
módulo sin salida temprana para que todos los errores de análisis y violaciones de
antipatrones afloren en una sola pasada.

Expone `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport` y los auxiliares puros
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count`
y `composition_verification_is_load_bearing`.

## Puentes de descargo del núcleo (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

Toda comprobación arquitectónica no decidible en `core.architecture` se
declara como un axioma `@framework(ats_v, ...)` que lleva una anotación
`@kernel_discharge("<intrinsic>")` y enruta directamente al núcleo de demostración:

| Submódulo | Axiomas `@kernel_discharge` | Aspecto descargado |
| --- | --- | --- |
| `anti_patterns.vr` (núcleo base) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Disciplina central de capacidades, límites, composición, ciclo de vida, fundamento, cierre CVE, despacho completo de 46 patrones y testigo de solidez de extremo a extremo |
| `anti_patterns.vr` (cierres de endurecimiento) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Validación de capacidades personalizadas registradas, completitud de Yoneda de cinco observadores, cierre CVE incondicional para `Lifecycle.Theorem` y validación de la gramática de recursos `consumes` |
| `anti_patterns.vr` (higiene de articulación CVE) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Descargo por patrón desde `ATS-V-AP-033` hasta `ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Invariantes estructurales modal-temporales y `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Motor no destructivo de métricas e invariantes contrafactuales |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Clasificación de refactorizaciones adjuntas y análisis de cadenas |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Verificador de equivalencia de Yoneda de cinco observadores |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | Buena formación `A ⊗ B` y anclaje de asociatividad |
| `corpus.vr` | `kernel_arch_corpus_verify` | Recorrido de invariantes de corpus entre cogs (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Controlador de fase ATS-V del compilador (`run_arch_phase`) |

## Alineación cruzada entre lados {#cross-side-alignment}

Las primitivas del lado del núcleo residen en `crates/verum_kernel/src/arch*.rs`,
y `crates/verum_kernel/tests/k_arch_v_alignment.rs` fija ambos lados entre sí
de modo que cualquier deriva de variante, campo, etiqueta o auxiliar hace fallar
CI antes de fusionarse. Esto sigue la misma disciplina de fuente única de verdad
que `crates/verum_common/src/well_known_types.rs` y `core/base/primitives.vr`.

## Estado {#status}

| Archivo | Estado | Suite de conformidad |
| --- | --- | --- |
| `mod.vr` | **partial** | — (reexportaciones paraguas de submódulos verificados) |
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

## Véase también {#see-also}

- [Arquitectura inferida y fijada](../architecture-types/ats-v2-direction.md) — roles separados de las declaraciones autorales, dependencias inferidas y obligaciones de demostración.
- [Stdlib → proof](./proof.md) — descargo del núcleo de demostración y certificados.
- [Stdlib → math](./math.md) — estratos MSFS y registros de marcos referenciados por `@arch_module`.
- [Stdlib → action](./action.md) — actuaciones del lado DC y verificación de coherencia.
