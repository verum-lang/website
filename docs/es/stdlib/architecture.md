---
sidebar_position: 4
title: architecture
description: Biblioteca del Sistema de Tipos Arquitectónicos ATS-V — tipos canónicos, catálogo de 46 antipatrones, MTAC y módulos de análisis contrafactual, adjunción, Yoneda, composición, corpus y orquestación de fase.
status: regression-only
locale: "es"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/es/docs/stdlib/architecture"
---

# `core.architecture` — Sistema de Tipos Arquitectónicos ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` es el lado nativo en Verum del **Sistema de Tipos
Arquitectónicos (ATS-V)**. Refleja las primitivas del núcleo en
`crates/verum_kernel/src/arch*.rs` mediante la prueba de alineación
cruzada en `crates/verum_kernel/tests/k_arch_v_alignment.rs`, que hace
fallar CI ante cualquier deriva.

## Disciplina de reutilización frente a invención {#reuse-over-invention-discipline}

La extensión ATS-V NO es intencionadamente un sistema de tipos aparte.
Reutiliza la superficie existente del lenguaje:

1. **Un atributo tipado** — `@arch_module(...)` — reconocido por el
   despacho interno del compilador mediante la forma genérica
   `identifier(args)` en `grammar/verum.ebnf`.
2. **Esta biblioteca** — declaraciones nativas en Verum
   `type X is variant_list` y registros que reflejan las primitivas del
   núcleo.
3. **Puentes de descarga al núcleo por módulo** declarados como axiomas
   `@kernel_discharge(<intrinsic>)` — uno por subsistema arquitectónico,
   siguiendo el mismo patrón que `core.verify.separation_soundness` y
   `core.verify.codegen_soundness`.

Cero palabras clave nuevas; cero producciones gramaticales nuevas; todo
reutiliza la maquinaria existente de atributos, axiomas y pines de
alineación.

## Declaraciones de módulo y cobertura {#module-declarations-and-coverage}

Todo módulo bajo `core/` debe llevar una declaración `@arch_module(...)`
analizada. El portón `pin_universal_arch_module_coverage_in_core` en
`crates/verum_kernel/tests/k_arch_v_alignment.rs` comprueba los
atributos de módulo y valida sus argumentos mediante el analizador de
atributos arquitectónicos. Un comentario que contenga el nombre del
atributo no es una declaración. El portón informa declaraciones faltantes
o malformadas; no establece corrección funcional ni completitud del
análisis arquitectónico de un módulo.

`Lifecycle.Definition` identifica una definición y no un teorema
demostrado. No añadas etiquetas de teorema, invariantes preservados ni
testigos de prueba únicamente para cubrir la comprobación. Añade solo
las restricciones y evidencias que el módulo aporta realmente. En
particular, un campo `requires` o `exposes` omitido no impone ninguna
restricción declarada, mientras que una lista explícitamente vacía
restringe esa superficie a estar vacía. Un valor inferido o por defecto
no constituye evidencia de intención declarada.

El vocabulario tipado se comparte con `core.architecture.types`. Una
declaración debe interpretarse junto con las operaciones resueltas del
compilador, las entradas de análisis disponibles y toda evidencia
comprobada de manera independiente. Consulta
[arquitectura inferida y fijada](../architecture-types/ats-v2-direction.md)
para los papeles separados de declaraciones, dependencias inferidas y
obligaciones de prueba.

## Catálogo de módulos {#module-roster}

| Archivo | Qué ofrece |
|---|---|
| `types.vr` | Primitivas canónicas — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, además de tipos de especificación CVE-architecture (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | Catálogo de 46 patrones — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, funciones auxiliares puras y 20 puentes de descarga al núcleo |
| `mtac.vr` | Cálculo Arquitectónico Modal-Temporal — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` y el registro canónico de 5 observadores |
| `adjunction.vr` | Analizador de adjunciones para refactorizaciones — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Razonamiento contrafactual no destructivo — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Comprobador de equivalencia de Yoneda — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | Superficie del orquestador de la fase ATS-V — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Invariantes entre cogs — `CorpusInvariant`, `CorpusViolation`, `CorpusReport` y 4 comprobaciones base |
| `composition.vr` | Composición tipada `A ⊗ B` — `CompositionResult` y pin de asociatividad |
| `parse.vr` | Tipo de error del analizador `@arch_module(...)` — `ArchParseError` (5 variantes) y pin del registro de 13 campos (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Nombres registrados de capacidades personalizadas (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Raíz del módulo y reexportaciones |

## Primitivas canónicas (`types.vr`) {#canonical-primitives-types-vr}

Cada variante mostrada abajo está declarada en `core/architecture/types.vr`.
Una capacidad especifica las operaciones que un cog puede realizar sobre
un recurso etiquetado.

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
    | CustomCapability(Text);   // registrada en capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // valor por defecto en @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // fundacional — aquí vive la mayoría de módulos
    | LCls
    | LClsTop
    | LAbs;

// Nueve etapas de ciclo de vida; la mayoría lleva un Text justificativo o una lista de condiciones.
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

Una cabecera de módulo puede describir definiciones sin afirmar una
prueba. Por ejemplo, el módulo de códigos de error de Windows declara:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Catálogo de antipatrones (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 antipatrones canónicos organizados en cinco bandas, cada uno con un
código estable `ATS-V-AP-NNN` devuelto por `anti_pattern_code_str`:

- **AP-001..010** — núcleo de capacidades y composición (p. ej. `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — extensiones de frontera, ciclo de vida y ontología de capacidades (p. ej. `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — brazos modal-temporales de MTAC (p. ej. `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — banda de higiene de articulación CVE (p. ej. `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — banda de honestidad de pruebas y anti-reward-hacking (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Cada `AntiPatternViolation` transporta `code`, `severity`, `summary`,
`human_message` y `auto_fix_suggestion: Maybe<Text>`, mientras que
`DiagnosticContext` aporta `cog_name` y `parent_module`.

```verum
public type Severity is
    | Error     // error estricto — hace fallar auditorías estrictas
    | Warning   // no bloqueante — valor por defecto en modo suave
    | Hint;     // sugerencia de mejora
```

## Cálculo Arquitectónico Modal-Temporal (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC formaliza la evolución temporal y de ramificación de decisiones de
las Shapes arquitectónicas mediante `TimePoint`, `Decision`, `Observer`,
`ArchProposition`, `ModalAssertion`, `ArchEvolution`,
`CounterfactualPair` y `AdjunctionWitness`:

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## Razonamiento contrafactual (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Análisis no destructivo de tipo «qué pasaría si» sobre métricas
arquitectónicas: «¿preservaría esta refactorización el invariante X si
tomáramos una decisión alternativa?». Ambas decisiones permanecen como
Shapes tipadas; el motor calcula métricas comparativas sin mutar los
registros fuente.

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

`overall_stable` se cumple si y solo si `invariant_evaluations` no está
vacía y cada evaluación tiene estado `InvariantStatus.HoldsBoth`.

## Analizador de adjunciones (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modela las refactorizaciones arquitectónicas como pares de funtores
adjuntos `F: Old → New ⊣ G: New → Old`, reconociendo cuatro adjunciones
canónicas (`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) más `CustomAdjunction(Text)`. El análisis produce un
`AdjunctionAnalysis` con veredicto `Accepted`, `BrokenAdjointPair`,
`PreservationFailure` o `GainClaimFailure`, y compone secuencias
mediante `RefactoringChain` / `ChainAnalysis`.

## Comprobador de equivalencia de Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` es un registro que resume el acuerdo entre el catálogo
canónico de cinco observadores (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`):

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Dos Shapes arquitectónicas son equivalentes según Yoneda si y solo si
`agreements` no está vacía y cada observador canónico proyecta
`AgreementStatus.Agree`. Inspecciona `agreements` directamente para ver
las `ShapeObservation` base y alternativa de cada observador e
identificar cualquier desacuerdo; `disagreement_count` resume el número
de entradas `Disagree`.

## Composición (`composition.vr`) {#composition-composition-vr}

La composición tipada `A ⊗ B` produce `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) y está
sujeta al pin de asociatividad `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` para toda
terna compatible por pares.

## Invariantes de corpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

Los invariantes entre cogs se aplican a todo el grafo de dependencias en
lugar de a un único módulo. Las cuatro comprobaciones canónicas de
`CorpusInvariant` son:

- `NoCircularDependencies` — el grafo de composición es acíclico en todos los cogs.
- `FoundationConsistency` — todos los cogs comparten fundamento, o los pares con fundamentos distintos declaran un `@framework(bridge_corpus, ...)` explícito.
- `NoLAbsClaim` — ningún cog declara `MsfsStratum.LAbs`.
- `CapabilityClosure` — toda capacidad requerida es expuesta por un cog productor o está registrada con `transfers_privilege: true` en `capability_ontology`.

Cada `CorpusViolation` transporta `kind`, `summary`, `human_message` y
`affected_cogs`.

## Orquestador de fase (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` refleja `verum_kernel::arch_phase`, que se
ejecuta entre la inferencia de tipos y la generación de código VBC
(conectado en `crates/verum_compiler/src/pipeline/ats_v_phase.rs`). La
superficie del lado Verum expone `ModuleArchResult`, `ArchPhaseReport`,
`CompositionStep`, `CompositionVerificationReport`, funciones puras de
validación y agregación (`module_arch_result_is_load_bearing`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`), y el puente
`@kernel_discharge("kernel_arch_phase_orchestrator")` respaldado por
`verum_kernel::arch_phase::run_arch_phase`.

## Estado {#status}

| Archivo | Estado |
|---|---|
| `mod.vr` | **undocumented** — raíz del módulo y reexportaciones |
| `types.vr` | **unverified** — primitivas canónicas — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **unverified** — catálogo de 46 patrones y puentes — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — primitivas MTAC y utilidades — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — métricas contrafactuales e informe — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — analizador y cadena de refactorización — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — comprobador y catálogo de observadores — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — composición `⊗` y pin de asociatividad — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 invariantes base — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — superficie del orquestador — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — error de análisis y pin del registro de 13 campos — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — registro de capacidades personalizadas — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Alineación cruzada {#cross-side-alignment}

Las primitivas del lado del núcleo viven en
`crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` es el pin cruzado:
cualquier deriva (una nueva variante en un lado, un campo renombrado en
el otro o un desajuste de severidades) hace fallar CI antes del merge.

Sigue la misma disciplina de alineación que
`crates/verum_common/src/well_known_types.rs` ↔
`core/base/primitives.vr` — una única fuente canónica de verdad en el
lado del núcleo, una proyección nativa en Verum en la biblioteca y una
prueba pin que falla ante cualquier deriva.
