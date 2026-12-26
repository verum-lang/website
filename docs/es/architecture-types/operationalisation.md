---
sidebar_position: 90
title: "Operacionalización — auxiliares de datos puros y anclajes de solidez"
description: "Cómo se exponen los conceptos metodológicos de ATS-V como `public fn` en el lado de Verum: rangos de ciclo de vida, admisibilidad de estratos, subsunción de fundamentos, clasificaciones modales y listas de observadores. Además, la disciplina de anclajes de solidez que detecta divergencias antes de CI."
slug: "/es/docs/architecture-types/operationalisation"
locale: "es"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# Operacionalización — auxiliares de datos puros y anclajes de solidez {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V vive en tres capas:

1. **Superficie declarativa** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … la sintaxis que usan los cogs para anotarse a sí
   mismos.
2. **Operacionalización** — funciones auxiliares `public fn` en
   archivos `.vr` que calculan propiedades metodológicamente
   significativas a partir de los tipos de superficie: `lifecycle_rank`,
   `tier_compatible_with`, `foundation_directly_subsumed_by`, …
3. **Descarga en el núcleo** — axiomas `@kernel_discharge(...)` para
   invariantes que la superficie declarativa no puede decidir
   localmente (inferencia de flujo de capacidades, análisis a nivel de
   cuerpo, verificación formal automatizada).

Esta página enumera la superficie de la capa 2 y los **anclajes de
solidez** (*soundness pins*) — funciones en el lado de Verum que
detectan divergencias entre los propios auxiliares.

## 1. Por qué una tercera capa {#1-why-a-third-layer}

Una propiedad que es decidible únicamente a partir de los tipos de
superficie —como `lifecycle_rank`, una expresión `match` con nueve
ramas— no pertenece detrás de un axioma del núcleo. Ocultar cálculos de
datos puros detrás de FFI rompe tres cosas:

1. **Descubribilidad.** El LSP no puede completar campos que el editor
   no puede evaluar. `@arch_module(lifecycle: …)` debería permitir que
   el editor calcule el rango en línea.
2. **Pruebas en el lado de Verum.** Los teoremas sobre ordenamiento de
   ciclo de vida / subsunción de fundamentos / etc. necesitan
   predicados en Verum, no funciones en Rust.
3. **Deriva entre lados.** Sin una contraparte en el lado de Verum no
   hay nada contra lo cual comparar — la función en Rust se convierte
   silenciosamente en la fuente de verdad.

La capa de operacionalización corrige esto: los auxiliares viven en
`.vr` junto a sus tipos; los cogs prueban propiedades sobre ellos; la
prueba de anclaje cruzado compara ambos lados.

## 2. Auxiliares expuestos por `core.architecture` {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | Constructor ergonómico `AfterDuration(d.as_millis())`. |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | Constructor ergonómico `AtUnixTime(unix_seconds)`. |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | Constructor ergonómico `Capability.TimeBound(...)`. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | Constructores ergonómicos `Capability.Spawn(...)`. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | Constructores ergonómicos `Capability.Persist(...)`. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | Constructores ergonómicos `Capability.Network(...)` (6 funciones). |
| `tier_tag(t)`                          | `Tier → Text`                        | Etiqueta estable de un solo token para JSON de auditoría. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Compatibilidad llamador-llamado — identidad, pertenencia a conjunto `MultiTier` o puente explícito (`Check` es incompatible con niveles ejecutables). |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Etiqueta de auditoría estable. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Verdadero si y solo si `s ≠ LAbs` (cierre de frontera α AFN-T). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Etiqueta de auditoría estable. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Inclusiones reflexivas + canónicas: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Etiqueta de auditoría estable. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Glifo CVE de un solo carácter (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, además del legado `Plan`). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Conjunto parcialmente ordenado de rangos para `AP-009 LifecycleRegression`. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Verdadero si y solo si el ciclo de vida es `[I]` Interpretation (prohibido en corpus maduro). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | Etiqueta estable para los tres sentidos de §2.3.0 (`structural_readiness` es canónico para E). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Verdadero si y solo si el sentido es el contenido canónico de CVE-E (solo `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | Etiqueta estable para las variantes de sustrato de §1.5. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | Valor predeterminado para anotaciones ATS-V: `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | Etiqueta estable para las variantes de anclaje de §4.5. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Valor predeterminado para artefactos nativos de Verum: `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Etiqueta estable para el umbral K en `Purpose` declarado. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | Etiqueta estable para el umbral V. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | Etiqueta estable para el umbral E (en el sentido `StructuralReadiness`). |
| `purpose_default()`                    | `() → Purpose`                       | Propósito no especificado por defecto; los cogs en modo estricto `[T]` DEBERÍAN sobrescribirlo. |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | Etiqueta estable para la clase de defecto arquitectónico de §20.4. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | Etiqueta estable para la ruta de resolución de §20.4. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | Constructores inteligentes para clases de punto fijo por propiedad universal. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Etiqueta estable para la clase de punto fijo de §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | Verdadero si y solo si es `Banach`, `Tarski` o `Adamek`. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Constructor por defecto (solo pruebas); los cogs de producción DEBERÍAN suministrar rutas concretas de `operator`/`fixed_point`. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Registro de declaraciones vacío; los valores predeterminados se completan en tiempo de auditoría. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — número de ejes CVE presentes. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Verdadero si y solo si los tres ejes están presentes. |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | Etiqueta estable (`positive` / `partial` / `absent`). |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | Mapa total de migración de 27 ramas desde `CveAxisMode³` hacia glifos CVE productivos. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Etiqueta de auditoría estable. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Orden estricto en la escalera ν de Diakrisis (`Runtime=0` .. `Synthesize=8`). |
| `capability_tag(c)`                    | `Capability → Text`                  | Etiqueta de auditoría estable. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Esquema conservador para capacidades `Custom` no resueltas. |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | `ModuleShape` vacuo para cogs sin `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Etiqueta de auditoría estable. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Orden parcial cronológico; `false` para pares incomparables. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Verdadero si y solo si `d.chosen` es `Maybe.Some(_)`. |
| `observer_tag(o)`                  | `Observer → Text`                | Etiqueta de auditoría estable. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | La lista canónica de 5 observadores (`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Etiqueta de auditoría estable. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Verdadero si y solo si es `Eventually` / `Always` / `Until`. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Verdadero si y solo si es `Necessity` / `Possibility`. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Etiqueta de auditoría estable. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Igualdad especular de pares `(forward_name, backward_name)`. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Código RFC estable `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Nombre corto canónico. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | Los 46 códigos (`AP-001`..`AP-046`) para recorridos en tiempo de ejecución. |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | Verdadero si y solo si `c` pertenece a la banda de honestidad de prueba (`AP-041`..`AP-046`). |
| `severity_tag(s)`                 | `Severity → Text`                | Etiqueta de auditoría estable. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Inicialización por defecto para contexto suministrado por el llamador. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Verdadero si y solo si la composición tuvo éxito. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Etiqueta de auditoría estable (`composed` o `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Número de violaciones en un resultado `Rejected`. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | Etiqueta de auditoría estable. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | Nombre corto canónico. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | Los cuatro invariantes base. |
| `corpus_report_empty()`                | `() → CorpusReport`              | Acumulador inicial vacío. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | Verdadero si y solo si `r.violations` está vacío. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | Verdadero si y solo si no hay errores de análisis sintáctico NI violaciones. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | Acumulador inicial vacío. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | Verdadero si y solo si cada módulo es portante. |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | Suma de violaciones en todos los módulos. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | Suma de errores de análisis sintáctico en todos los módulos. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | Cantidad de módulos con `@arch_module(...)` explícito. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | Verdadero si y solo si cada paso de composición tuvo éxito. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | Etiqueta de auditoría estable. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | Los 13 nombres de campos base anclados de `@arch_module(...)`. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Anclaje: el tamaño de la lista base es exactamente 13. |

`core.architecture.parse.ArchParseError` expone las 5 variantes de error
canónicas de Verum (`UnknownField`, `InvalidValue`, `MissingRequired`,
`UnknownVariant`, `NotAnArchModuleAttribute`) e implementa `Display`, `Debug`,
`PartialEq` y `Eq` (mientras que `verum_kernel::arch_parse::ArchParseError`
añade una sexta variante exclusiva del núcleo, `DuplicateDeclaration`, para
declaraciones o campos repetidos).

Además de los 13 nombres de campos base anclados (`exposes`,
`requires`, `preserves`, `consumes`, `at_tier`, `foundation`,
`stratum`, `lifecycle`, `cve_closure_C`, `cve_closure_V_strategy`,
`cve_closure_E`, `composes_with`, `strict`),
`verum_kernel::arch_parse::parse_arch_module` acepta los campos de
registro `declarations` (`ShapeDeclarations`) y `cve_closure`
(`CveClosure`, equivalente a los tres campos planos `cve_closure_*`).

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | Etiqueta de auditoría estable (12 ramas). |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | Etiqueta de rama estable para serialización sin filtrar la carga interna. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | Etiqueta de auditoría estable (4 ramas). |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | Verdadero si y solo si la rama es `HoldsBoth` — la única rama estable. |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| Estabilidad agregada — una lista vacía produce `false` (rechazo de estabilidad por ausencia de evidencia). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | Cuenta las entradas donde `diverges == true`. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | Etiqueta de auditoría estable (5 ramas). |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | Etiqueta de auditoría estable. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | Etiqueta de auditoría estable (4 ramas). |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | Verdadero si y solo si la rama es `Accepted`. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | Verdadero si y solo si cada entrada de cobertura preservada tiene `held_before ∧ held_after ∧ preserved_actual`. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | Verdadero si y solo si cada entrada de cobertura ganada tiene `¬held_before ∧ held_after ∧ gained_actual`. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | Verdadero si y solo si cada paso fue aceptado Y la cadena no está vacía. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Etiqueta estable de clase de observador para la proyección de `Shape`. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Etiqueta de auditoría estable. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Verdadero si y solo si cada entrada es `Agree`. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Espejo de `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `verdict.equivalent` es sólido si y solo si no está vacío Y todos los acuerdos son `Agree`. El cierre AT-3 requiere además la lista canónica completa de 5 observadores. |

## 3. Anclajes de solidez {#3-soundness-pins}

Un **anclaje de solidez** (*soundness pin*) es una función en el lado
de Verum que afirma una propiedad no trivial de los auxiliares,
derivable únicamente a partir de los propios auxiliares. Los anclajes
sirven como especificación ejecutable — fallan ruidosamente si las
implementaciones de los auxiliares divergen de su contrato, y forman la
base natural para pruebas más fuertes a nivel de Verum.

### 3.1 Anclajes en `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// Primitivas de especificación CVE-architecture (cierre AP-033..AP-040)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — solo StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — los tres umbrales establecidos
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom distintos
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — constructores inteligentes canónicos
public fn seven_configurations_closure_exhaustive() -> Bool; // cierre de 27 celdas CveAxisMode³
```

Cada una se evalúa como `true` en una implementación correcta; la
prueba de anclaje cruzado las ejercita.

### 3.2 Anclajes en `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 Anclajes en `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 base + 8 CVE-AH + 6 honestidad de prueba)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 Anclajes en `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth es la única estable
public fn empty_invariants_unstable_pin() -> Bool;        // lista vacía => inestable

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted único éxito
public fn empty_chain_rejected_pin() -> Bool;             // cadena vacía rechazada

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // vacía => no equivalente
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree distintos
```

## 4. Garantía de alineación cruzada {#4-cross-side-alignment-guarantee}

Los auxiliares en el lado de Verum reflejan los cálculos en el lado de
Rust en `verum_kernel::arch::*`. La deriva rompe el comprobador de
tipos arquitectónicos, por lo que
[`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
ancla ambos lados — conteos de variantes, cadenas de etiquetas,
presencia de auxiliares — y falla en CI ante cualquier divergencia.

## 5. Por qué los auxiliares son datos puros {#5-why-the-helpers-are-pure-data}

Una propiedad es *decidible sobre datos puros* si su evaluación
requiere únicamente los valores de la entrada — sin estado del núcleo,
sin FFI, sin solucionador de verificación, sin recorrido de AST más
allá de la propia entrada. Todos los auxiliares anteriores satisfacen
esto:

- `lifecycle_rank` hace `match` sobre la variante — 9 ramas, tiempo
  constante.
- `stratum_is_admissible` hace `match` sobre la variante — 4 ramas.
- `foundation_directly_subsumed_by` hace `match` sobre el par —
  análisis de casos finito.
- `tier_compatible_with` tiene esencialmente la misma forma con un
  recorrido interno acotado de `tier_list_contains`.
- `cve_closure_degree` cuenta discriminantes `Maybe.Some` en un registro de
  tres campos.
- `time_point_precedes` hace `match` sobre el par — los futuros
  ramificados son explícitamente incomparables.

Lo que *no* es dato puro:

- **Inferencia de flujo de capacidades.** Determinar el conjunto de
  capacidades que realmente ejercita el cuerpo de una función requiere
  recorrer el AST tipado. Esto permanece en el núcleo y en la fase
  ATS-V del compilador (`AP-001 CapabilityEscalation`).
- **Verificación de invariantes de frontera.** Si el código real de
  paso de mensajes del cog preserva los invariantes declarados es una
  propiedad a nivel de cuerpo, no a nivel de `Shape`.
- **Detección de ciclos en el grafo de composición.** Requiere la vista
  completa del grafo de módulos, no un único `Shape`.

Estos permanecen como axiomas `@kernel_discharge(...)`. La disciplina
es: *si* una propiedad es decidible únicamente a partir de los tipos de
superficie, se convierte en una `public fn`; de lo contrario, permanece
como un axioma de descarga en el núcleo.

## 6. Atributos tipados auxiliares {#6-auxiliary-typed-attributes}

Más allá de `@arch_module(...)`, `verum_kernel::arch_parse` incluye
analizadores sintácticos para cuatro atributos tipados auxiliares que
complementan al portador principal con anotaciones focalizadas y
ortogonales. Los cuatro utilizan la gramática estándar de atributos de
Verum (`@name` o `@name(...)` con `named_arg_list`) — no se introdujo
ninguna nueva producción gramatical.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Levanta la prohibición `AP-004 TierMixing` para la función anotada. Un
puente no elimina el costo de la transición entre niveles; la declara
intencional para que la crónica de auditoría pueda registrar cada
transición entre niveles para su revisión.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

El tipo en el lado del núcleo es `verum_kernel::arch::BridgeTier`; el
analizador sintáctico es `verum_kernel::arch_parse::parse_bridge_tier`.
Un puente nulo (`from == to`) es analizable sintácticamente, pero el
comprobador de tipos arquitectónicos lo señala.

### 6.2 `@deterministic` {#6-2-deterministic}

Un atributo marcador (sin argumentos) que declara que una función debe
producir una salida idéntica ante entradas idénticas entre ejecuciones,
anfitriones y dominios de reloj. Consumido por
`AP-015 DeterministicViolation`: las invocaciones a primitivas no
deterministas (`Random`, reloj del sistema, metadatos del sistema de
archivos, red) dentro de la función marcada generan la violación.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

Analizado por `verum_kernel::arch_parse::parse_deterministic` (los
argumentos se rechazan con `ArchParseError.InvalidValue`). El
determinismo es el fundamento de la verificación por reproducción y de
las pruebas de simulación determinista.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Adjunta una afirmación tipada del Cálculo Arquitectónico Modal-Temporal
a una función o cog mediante
`verum_kernel::arch_parse::parse_mtac_decision`. Cada `MtacDecisionAttr`
es un compromiso arquitectónico indexado por tiempo, atestiguado por un
observador y tipado modalmente.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

Los cuatro campos son obligatorios; omitir cualquiera genera
`ArchParseError.MissingRequired`. El analizador de atributos acepta
grafías de variantes sin parámetros (`TimePoint.Now`, las cinco
variantes canónicas de `Observer`, `ArchProposition.FoundationStable` /
`PublicApiUnchanged` y las seis modalidades MAL: `Necessity`,
`Possibility`, `Eventually`, `Always`, `Until`, `Counterfactual` /
`CounterfactualImpl`).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Atributo de ámbito para invariantes entre cogs, analizado por
`verum_kernel::arch_parse::parse_arch_corpus`. Donde `@arch_module(...)`
describe el `Shape` de un único cog, `@arch_corpus(...)` describe
propiedades que se cumplen sobre todo el corpus.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("legacy.zfc_module", "zfc_to_hott_bridge_corpus"),
    ],
)
module my_app.corpus_root;
```

Ambos campos son opcionales; los campos omitidos toman por defecto la
lista canónica de 4 y ningún puente declarado. Las declaraciones de
`foundation_bridges` autorizan la composición entre fundamentos para
los pares nombrados (evitando `AP-005 FoundationDrift`).

## 7. Etiqueta de fundamento — convención de uso {#7-foundation-tag-usage-convention}

La enumeración `Foundation` tiene siete habitantes, siendo
`ZfcTwoInacc` el valor predeterminado activo en todo el corpus de la
biblioteca estándar. Las demás variantes tienen roles precisos definidos
por la metateoría:

| Etiqueta | Cuándo usarla |
|---|---|
| `Foundation.ZfcTwoInacc` | **PREDETERMINADA.** El código fuente `.vr` del cog está implementado en la metateoría estándar de Verum (ZFC + 2 fuertemente inaccesibles). Los cogs de la biblioteca estándar usan esta etiqueta, incluidos `core/math/hott.vr` y `core/math/cubical.vr`, que exponen primitivas HoTT/cúbicas pero están implementados en ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **RESERVADAS.** Para cogs cuya semántica del código fuente `.vr` requiera el fundamento nombrado para ser sólida — es decir, cogs que (a) usen constructos exclusivos de ese fundamento (p. ej., univalencia como igualdad definicional, no como axioma) y (b) tengan predicados de refinamiento cuyos valores de verdad dependan de los propios axiomas del fundamento. Se conservan para el grafo de subsunción (`foundation_directly_subsumed_by`) y la extensibilidad multifundamento. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Para fundamentos definidos por el usuario admitidos mediante el mecanismo de registro `@framework(corpus, ...)`. |

**Anclaje arquitectónico (`AP-023 FoundationForgery`)**: etiquetar un
cog con `Foundation.Hott` (o cualquier variante distinta de
`ZfcTwoInacc`) cuando el código fuente `.vr` está implementado en
realidad en ZFC es en sí mismo un defecto. El comprobador arquitectónico
emite `AP-023` cuando el fundamento declarado no coincide con los
axiomas citados.

Por lo tanto, la etiqueta `Foundation.ZfcTwoInacc` se aplica
correctamente a `core/math/hott.vr` (y afines) porque la implementación
es sólida en ZFC; los cogs descendentes que citen axiomas HoTT mediante
anotaciones `@framework(hott, "...")` no cambian esto — añaden
metadatos de citación para la auditoría de la frontera confiable.

## 8. Nota sobre nombres de variantes — `Tier.Check` {#8-variant-naming-note-tier-check}

Tanto `core.architecture.types.Tier` como `verum_kernel::arch::Tier`
denominan `Check` (no `TierCheck`) al nivel de ejecución de solo
comprobación de tipos. El analizador sintáctico del núcleo
`verum_kernel::arch_parse::parse_tier` acepta `Tier.Check` en
`@arch_module(at_tier: Tier.Check)` y rechaza `Tier.TierCheck` con
`ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`. La prueba de
alineación entre lados `pin_tier_variants_aligned` exige que ambos
lados conserven el identificador `Check`.
