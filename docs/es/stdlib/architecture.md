---
sidebar_position: 4
title: arquitectura
description: "Biblioteca del Sistema de Tipos Arquitectónicos ATS-V — tipos canónicos + 32 patrones de antipatrones + MTAC + análisis contrafáctico / adjunción / Yoneda / composición / corpus / orquestación de fases."
status: regression-only
locale: "es"
canonicalId: "stdlib/architecture"
canonicalSha256: "0b9f4b909a06ac43"
slug: "/es/docs/stdlib/architecture"
---

# `core.architecture` — Sistema de Tipos Arquitectónicos ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` es el lado nativo de Verum del **Sistema de Tipos
Arquitectónicos v6.5 (ATS-V)**. Refleja las primitivas del lado del núcleo
en `crates/verum_kernel::arch*` mediante la prueba de fijación entre lados en
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, que hace fallar la CI ante
cualquier divergencia.

## Disciplina de reutilización frente a invención {#reuse-over-invention-discipline}

La extensión ATS-V no es intencionadamente un sistema de tipos separado. Reutiliza
la superficie existente del lenguaje:

1. **UN atributo tipado** — `@arch_module(...)` — reconocido por el
   despacho interno del compilador. Sigue el principio arquitectónico
   V8.1 META1 y la forma genérica `identifier(args)` de
   `grammar/verum.ebnf`.
2. **ESTA biblioteca** — declaraciones nativas de Verum `type X is variant_list`
   que reflejan las primitivas del lado del núcleo.
3. **Puentes de descarga al núcleo por módulo** declarados como
   axiomas `@kernel_discharge(<intrinsic>)`: uno por subsistema
   arquitectónico. El mismo patrón que `core.verify.separation_soundness`
   y `core.verify.codegen_soundness`.

Cero palabras clave nuevas; cero fases nuevas del compilador; todo reutiliza la
maquinaria existente de atributos + axiomas + fijación entre lados.

## Declaraciones de módulo y cobertura {#module-declarations-and-coverage}

Cada módulo bajo `core/` debe tener una declaración `@arch_module(...)`
analizada sintácticamente. La puerta `pin_universal_arch_module_coverage_in_core` comprueba
los atributos de módulo y valida sus argumentos mediante el analizador de atributos
de arquitectura. Un comentario que contenga el nombre del atributo no es una declaración.
La puerta informa declaraciones faltantes o malformadas; no establece
la corrección funcional ni la completitud del análisis arquitectónico de un módulo.

`Lifecycle.Definition` identifica una definición en lugar de un teorema demostrado.
No añada etiquetas de teoremas, invariantes preservados ni testigos de prueba únicamente para
satisfacer la cobertura. Añada solo las restricciones y la evidencia que el módulo realmente
aporta. En particular, un campo `requires` o `exposes` omitido no impone ninguna
restricción declarada por el autor, mientras que una lista explícitamente vacía restringe esa superficie
a estar vacía. Un valor inferido o predeterminado no es evidencia de intención del autor.

El vocabulario tipado se comparte con `core.architecture.types`. Una declaración
debe interpretarse aún junto con las operaciones resueltas por el compilador,
las entradas de análisis disponibles y cualquier evidencia verificada de forma independiente. Consulte
[arquitectura inferida y fijada](../architecture-types/ats-v2-direction.md) para conocer las
funciones diferenciadas de las declaraciones, las dependencias inferidas y las obligaciones de prueba.

## Inventario de módulos (12 archivos, 4 703 líneas) {#module-roster-12-files-4-703-lines}

| Archivo | Líneas | Contenido |
|---|---:|---|
| `types.vr`              | 1767 | Primitivas canónicas — Capability / Boundary / Composition / Lifecycle / Foundation / Tier / MsfsStratum / CveClosure / Shape / CapabilitySchema |
| `anti_patterns.vr`      |  691 | Catálogo de 32 patrones — AntiPatternCode / AntiPatternViolation / Severity / DiagnosticContext + 12 puentes de descarga al núcleo |
| `mtac.vr`               |  458 | Cálculo Arquitectónico Modal-Temporal — testigos modales/temporales/de adjunción + catálogo canónico de observadores |
| `adjunction.vr`         |  294 | Analizador de adjunciones para refactorización — CanonicalAdjunction / Refactoring / AdjunctionAnalysis / RefactoringChain |
| `counterfactual.vr`     |  283 | Razonamiento contrafáctico no destructivo — ArchMetric / MetricValue / InvariantStatus / CounterfactualReport |
| `yoneda.vr`             |  244 | Verificador de equivalencia de Yoneda — ShapeObservation / AgreementStatus / YonedaVerdict |
| `phase.vr`              |  183 | Orquestador de fase 6.5 de ATS-V — ModuleArchResult / ArchPhaseReport / CompositionStep / CompositionVerificationReport |
| `corpus.vr`             |  143 | Invariantes entre cogs — CorpusInvariant / CorpusViolation / CorpusReport + 4 comprobaciones base |
| `composition.vr`        |  128 | Operación tipada A ⊗ B — CompositionResult + fijación de asociatividad |
| `parse.vr`              |  117 | Tipo de error del analizador `@arch_module(...)` — ArchParseError (5 variantes) + fijación del catálogo de campos canónicos |
| `capability_ontology.vr`|  112 | Nombres de capacidades `Custom` registradas |
| `mod.vr`                |  283 | Reexportaciones + cabecera del módulo |

## Primitivas canónicas (`types.vr`) {#canonical-primitives-types-vr}

Cada variante a continuación se toma directamente de `core/architecture/types.vr`. Una
capacidad especifica las operaciones que un cog puede realizar sobre un recurso etiquetado.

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
    | CustomCapability(Text);   // registrado en capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // el valor predeterminado en @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // fundacional — la mayoría de módulos residen aquí
    | LCls
    | LClsTop
    | LAbs;

// Nueve etapas de ciclo de vida, y la mayoría llevan un Text de justificación. No
// existen `Sketch`, `Lemma` ni `Deprecated`.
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

Una cabecera de módulo puede describir definiciones sin afirmar una prueba. Por
ejemplo, el módulo de códigos de error de Windows declara:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Catálogo de antipatrones (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

32 antipatrones canónicos, cada uno con un `AntiPatternCode` estable (p. ej.
`AP001_GodModule`, `AP017_FoundationDowngrade`,
`AP032_CorpusObservationGap`). Cada violación aparece con un
`DiagnosticContext` (módulo / rango / severidad / testigo de descarga al
núcleo) que fluye por la canalización estándar de diagnósticos, sin
informes por canal lateral.

Bandas de severidad: `Hint | Info | Warning | Error | KernelBlock`. La
banda superior (`KernelBlock`) hace fallar de forma estricta la fase de verificación; las
demás aparecen como diagnósticos sin detenerla.

## Cálculo Arquitectónico Modal-Temporal (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC formaliza la evolución temporal de las formas arquitectónicas:

```verum
public type ModalKind is Necessity | Possibility | Strict | Weak;
public type TemporalKind is Always | Eventually | Until | Since;

public fn modal_is_temporal(m: &ModalKind) -> Bool;
public fn modal_is_modal(m: &ModalKind) -> Bool;
public fn time_point_precedes(a: &TimePoint, b: &TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    w: &AdjunctionWitness, f: &Functor, g: &Functor
) -> Bool;
```

## Razonamiento contrafáctico (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Análisis no destructivo de tipo «qué pasaría si» sobre métricas arquitectónicas:
«¿preservaría esta refactorización el invariante X si la aplicara?». El
motor nunca muta los registros fuente de verdad: cada
contrafáctico se calcula sobre una capa temporal y se
descarta.

```verum
// Diez métricas, cada una un CONTEO o un ordinal sobre una dimensión — no los
// cinco nombres agregados que esta página enumeraba anteriormente.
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
    | CveCompleteness;

// El informe nombra las dos DECISIONES que compara y contiene resultados por métrica
// y por invariante; no hay par de mapas línea base/contrafáctico
// ni `is_safe`.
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

## Analizador de adjunciones (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Identifica adjunciones canónicas en el código base y propone
cadenas de refactorización que las preservan. El patrón «F ⊣ G» se
detecta estructuralmente (isomorfismo de conjuntos Hom testificado en la frontera de
llamada); las refactorizaciones que rompen la adjunción aparecen como
diagnósticos.

## Verificador de equivalencia de Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` es un REGISTRO, no una suma:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Dos formas arquitectónicas son Yoneda-equivalentes si y solo si coinciden en
todos los observadores, que es lo que informa `equivalent`; el verificador
enumera el catálogo canónico de observadores y registra la coincidencia de CADA observador
en `agreements`, con `disagreement_count` como resumen.
Lea los observadores discordantes directamente de `agreements` — el veredicto
no porta un único contraejemplo.

Los tipos de veredicto y observación se declaran en `core/architecture/yoneda.vr`.

## Composición (`composition.vr`) {#composition-composition-vr}

Operación A ⊗ B con fijación de asociatividad: `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`
debe cumplirse para toda terna componible. La prueba de fijación hace fallar la CI ante
cualquier divergencia en la semántica de `CompositionResult`.

## Invariantes de corpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

Invariantes entre cogs que se mantienen en todo el grafo de dependencias
— no por módulo, sino a nivel de corpus. Cuatro comprobaciones
base: monotonicidad de fundamento, monotonicidad de ciclo de vida,
respeto de estrato y conservación de clausura CVE. Cada violación porta
los dos cogs implicados + el testigo.

## Orquestador de fase (`phase.vr`) {#phase-orchestrator-phase-vr}

El punto de entrada para la fase 6.5 de ATS-V. La compilación por módulo fluye
a través de `phase::run_module(...)`; la composición entre módulos fluye
a través de `phase::compose(...)`. Ambas devuelven informes estructurados
con cargas diagnósticas completas.

## Estado {#status}

| Archivo | Estado |
|---|---|
| `mod.vr` / `types.vr` | **sin documentar** — primitivas canónicas + reexportaciones — sin suite de conformidad aún |
| `anti_patterns.vr` | **sin verificar** — catálogo completo de 32 patrones — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **sin verificar** — primitivas MTAC completas + auxiliares — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **sin verificar** — superficie completa de informes — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **sin verificar** — analizador + cadena de refactorización — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **sin verificar** — verificador + catálogo de observadores — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **solo regresión** — ⊗ + fijación de asociatividad — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **solo regresión** — 4 invariantes base — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **solo regresión** — superficie del orquestador — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **solo regresión** — error del analizador + fijación de catálogo — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **sin verificar** — registro de capacidades `Custom` — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Alineación entre lados {#cross-side-alignment}

Las primitivas del lado del núcleo residen en `crates/verum_kernel::arch*`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` es la fijación entre
lados: cualquier divergencia (una nueva variante en un lado, un campo renombrado en el
otro, una reorganización de bandas de severidad) hace fallar la CI antes de fusionar.

Esta es la misma disciplina de alineación que
`crates/verum_common/src/well_known_types.rs`
↔ `core/base/primitives.vr`: una única fuente de verdad canónica en
el lado del núcleo, una proyección nativa en Verum en el lado de la biblioteca y una prueba
de fijación que falla ante cualquier divergencia.
