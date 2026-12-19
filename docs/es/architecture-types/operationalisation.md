---
sidebar_position: 90
title: "Operacionalización — auxiliares de datos puros y anclajes de solidez"
description: "Cómo se exponen los conceptos metodológicos de ATS-V como `public fn` en el lado de Verum: rangos de ciclo de vida, admisibilidad de estratos, subsunción de fundamentos, clasificaciones modales y listas de observadores. Además, la disciplina de anclajes de solidez que detecta divergencias antes de CI."
slug: "/es/docs/architecture-types/operationalisation"
locale: "es"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "9d5b223b7084f092"
---

# Operacionalización — auxiliares de datos puros y anclajes de solidez {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V vive en tres capas:

1. **Superficie declarativa** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … la sintaxis que usan los cogs para anotarse a sí mismos.
2. **Operacionalización** — funciones auxiliares `public fn` en archivos `.vr`
   que calculan propiedades metodológicamente significativas a partir de los
   tipos de superficie: `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Descarga en el núcleo** — axiomas `@kernel_discharge(...)` para
   invariantes que la superficie declarativa no puede decidir localmente
   (inferencia de flujo de capacidades, análisis a nivel de cuerpo, SMT).

Esta página enumera la superficie de la capa 2 y los **anclajes de solidez**
(*soundness pins*) — funciones en el lado de Verum que detectan divergencias
entre los propios auxiliares.

## 1. Por qué una tercera capa {#1-why-a-third-layer}

Una propiedad que es decidible únicamente a partir de los tipos de superficie
— como `lifecycle_rank`, una expresión `match` con nueve ramas — no
pertenece detrás de un axioma del núcleo. Ocultar cálculos de datos puros
detrás de FFI rompe tres cosas:

1. **Descubribilidad.** El LSP no puede completar campos que el editor
   no puede evaluar. `@arch_module(lifecycle = …)` debería permitir que el
   editor calcule el rango en línea.
2. **Pruebas en el lado de Verum.** Los teoremas sobre ordenamiento de ciclo de vida /
   subsunción de fundamentos / etc. necesitan predicados en Verum, no
   funciones en Rust.
3. **Deriva entre lados.** Sin una contraparte en el lado de Verum no
   hay nada contra lo cual comparar — la función en Rust se convierte
   silenciosamente en la fuente de verdad.

La capa de operacionalización corrige esto: los auxiliares viven en `.vr`
junto a sus tipos; los cogs prueban propiedades sobre ellos; la
prueba de anclaje cruzado compara ambos lados.

## 2. Auxiliares expuestos por `core.architecture` {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `tier_tag(t)`                          | `Tier → Text`                        | Etiqueta estable de un solo token para JSON de auditoría. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Compatibilidad llamador-llamado — identidad, pertenencia a conjunto MultiTier o puente explícito. |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Etiqueta de auditoría estable. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Verdadero si y solo si `s ≠ LAbs` (cierre de frontera α AFN-T). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Etiqueta de auditoría estable. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Inclusiones reflexivas + canónicas: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Etiqueta de auditoría estable. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Glifo CVE de un solo carácter (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, además del legado `Plan`). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Conjunto parcialmente ordenado de rangos para AP-009 LifecycleRegression. |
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
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Etiqueta estable para la clase de punto fijo de §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Constructor por defecto (solo pruebas); los cogs de producción DEBERÍAN suministrar rutas concretas de `operator`/`fixed_point`. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Registro de declaraciones vacío; los valores predeterminados se completan en tiempo de auditoría. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — número de ejes CVE presentes. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Verdadero si y solo si los tres ejes están presentes. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Etiqueta de auditoría estable. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Orden estricto en la escalera ν de Diakrisis (Runtime=0 .. Synthesize=8). |
| `capability_tag(c)`                    | `Capability → Text`                  | Etiqueta de auditoría estable. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Esquema conservador para capacidades Custom no resueltas. |
| `shape_default_for_unannotated()`      | `() → Shape`                         | Shape vacuo para cogs sin `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Etiqueta de auditoría estable. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Orden parcial cronológico; `false` para pares incomparables. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Verdadero si y solo si `d.chosen` es `Some(_)`. |
| `observer_tag(o)`                  | `Observer → Text`                | Etiqueta de auditoría estable. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | La lista canónica de 5 observadores (EndUser / PeerCog / Stakeholder / Auditor / Adversary). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Etiqueta de auditoría estable. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Verdadero si y solo si es Eventually / Always / Until. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Verdadero si y solo si es Necessity / Possibility. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Etiqueta de auditoría estable. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Igualdad especular de pares de nombres (forward, backward). |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Código RFC estable `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Nombre corto canónico. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | Los 32 códigos para recorridos en tiempo de ejecución. |
| `severity_tag(s)`                 | `Severity → Text`                | Etiqueta de auditoría estable. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Inicialización por defecto para contexto suministrado por el llamador. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Auxiliar | Tipo | Propósito |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Verdadero si y solo si la composición tuvo éxito. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Etiqueta de auditoría estable (`composed` o `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Número de violaciones en un resultado Rejected. |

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
| `arch_module_canonical_fields()`       | `() → List<Text>`              | Los 13 nombres de campos que reconoce el analizador sintáctico. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Anclaje: el tamaño de la lista es exactamente 13. |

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
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Etiqueta estable de clase de observador para la proyección de Shape. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Etiqueta de auditoría estable. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Verdadero si y solo si cada entrada es `Agree`. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Espejo de `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | Verdict.equivalent es sólido si y solo si no está vacío Y todos los acuerdos son Agree. El cierre AT-3 requiere además la lista canónica completa de 5 observadores. |

## 3. Anclajes de solidez {#3-soundness-pins}

Un **anclaje de solidez** (*soundness pin*) es una función en el lado de Verum que afirma una
propiedad no trivial de los auxiliares, derivable únicamente a partir de los propios
auxiliares. Los anclajes sirven como especificación ejecutable — fallan ruidosamente
si las implementaciones de los auxiliares divergen de su contrato, y
forman la base natural para pruebas más fuertes a nivel de Verum.

### 3.1 Anclajes en `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool
public fn stratum_l_abs_unique_inadmissible() -> Bool
public fn foundation_canonical_inclusions_hold() -> Bool
public fn tier_check_runs_nothing() -> Bool
// Primitivas de especificación CVE-architecture (cierre AP-033..AP-040)
public fn executability_sense_canonical_unique() -> Bool   // §2.3.0 — solo StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool             // §14.6 — los tres umbrales establecidos
public fn fixpoint_class_tags_distinct() -> Bool            // §16   — Banach/Tarski/Adamek/Custom distintos
```

Cada una se evalúa como `true` en una implementación correcta; la
prueba de anclaje cruzado las ejercita.

### 3.2 Anclajes en `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool
public fn modal_temporal_disjoint() -> Bool
public fn time_counterfactual_branches_isolated() -> Bool
public fn adjunction_mirror_symmetry() -> Bool
```

### 3.3 Anclajes en `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool   // 40 (32 base + banda CVE-AH de 8)
public fn corpus_invariant_roster_size_invariant() -> Bool  // 4
public fn arch_module_field_count_invariant() -> Bool    // 13
```


### 3.4 Anclajes en `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool      // HoldsBoth es la única estable
public fn empty_invariants_unstable_pin() -> Bool        // lista vacía ⇒ inestable

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool    // Accepted único éxito
public fn empty_chain_rejected_pin() -> Bool             // cadena vacía rechazada

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool  // vacía ⇒ ¬equivalent
public fn agreement_status_disjoint_pin() -> Bool        // Agree / Disagree distintos
```

## 4. Garantía de alineación cruzada {#4-cross-side-alignment-guarantee}

Los auxiliares en el lado de Verum reflejan los cálculos en el lado de Rust en
`verum_kernel::arch::*`. La deriva rompe el comprobador de tipos
arquitectónicos, por lo que [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
ancla ambos lados — conteos de variantes, cadenas de etiquetas, presencia de auxiliares —
y falla en CI ante cualquier divergencia.

## 5. Por qué los auxiliares son datos puros {#5-why-the-helpers-are-pure-data}

Una propiedad es *decidible sobre datos puros* si su evaluación requiere
únicamente los valores de la entrada — sin estado del núcleo, sin FFI, sin
solucionador SMT, sin recorrido de AST más allá de la propia entrada. Todos los
auxiliares anteriores satisfacen esto:

- `lifecycle_rank` hace `match` sobre la variante — 9 ramas, tiempo constante.
- `stratum_is_admissible` hace `match` sobre la variante — 4 ramas.
- `foundation_directly_subsumed_by` hace `match` sobre el par —
  análisis de casos finito.
- `tier_compatible_with` tiene esencialmente la misma forma con un
  recorrido interno acotado de `tier_list_contains`.
- `cve_closure_degree` cuenta discriminantes `Some` en un
  registro de tres campos.
- `time_point_precedes` hace `match` sobre el par — los futuros ramificados
  son explícitamente incomparables.

Lo que *no* es dato puro:

- **Inferencia de flujo de capacidades.** Determinar el conjunto de capacidades
  que realmente ejercita el cuerpo de una función requiere recorrer el AST
  tipado. Esto permanece en el núcleo (AP-001 CapabilityEscalation).
- **Verificación de invariantes de frontera.** Si el código real de paso de
  mensajes del cog preserva los invariantes declarados es una
  propiedad a nivel de cuerpo, no a nivel de Shape.
- **Detección de ciclos en el grafo de composición.** Requiere la vista completa
  del grafo de módulos, no un único Shape.

Estos permanecen como axiomas `@kernel_discharge(...)`. La disciplina es:
*si* una propiedad es decidible únicamente a partir de los tipos de superficie,
se convierte en una `public fn`; de lo contrario, permanece como un axioma de descarga en el núcleo.

## 6. Atributos tipados auxiliares {#6-auxiliary-typed-attributes}

Más allá de `@arch_module(...)`, la superficie de ATS-V incluye cuatro atributos
tipados auxiliares que complementan al portador principal con anotaciones
focalizadas y ortogonales. Los cuatro utilizan la misma forma gramatical genérica
`attribute_args = named_arg_list` — no se introdujo ninguna nueva producción
gramatical. El analizador sintáctico del núcleo despacha según el
nombre del atributo mediante funciones dedicadas en `arch_parse.rs`.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Levanta la prohibición AP-004 TierMixing para la función anotada. Un
puente no elimina el costo de la transición entre niveles;
simplemente la declara intencional. El entorno de ejecución inserta la
transición apropiada (llamada Interp desde Aot, lanzamiento GPU desde Aot,
etc.) en el sitio de llamada, y la crónica de auditoría registra cada
puente para su revisión.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ()
```

El tipo en el lado del núcleo es `verum_kernel::arch::BridgeTier`; el
analizador sintáctico es `verum_kernel::arch_parse::parse_bridge_tier`. Un
puente nulo (`from == to`) es analizable sintácticamente, pero el comprobador
de tipos arquitectónicos lo señala.

### 6.2 `@deterministic` {#6-2-deterministic}

Un atributo marcador (sin argumentos) que declara que una función debe
producir una salida idéntica ante entradas idénticas entre ejecuciones / anfitriones /
dominios de reloj. Consumido por AP-015 DeterministicViolation:
las invocaciones a primitivas no deterministas (Random, SystemTime,
FilesystemMtime, red) dentro de la función marcada generan la
violación.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32
```

El determinismo es el fundamento de la verificación por reproducción y las pruebas
DST.

### 6.3 `@mtac_decision { point, by_observer, proposition, modality }` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Adjunta una afirmación tipada del Cálculo Arquitectónico Modal-Temporal a una
función o cog. Cada MtacDecision es un compromiso arquitectónico
fechado, atestiguado por un observador y tipado modalmente — la unidad de registro
histórico en el corpus MTAC.

```verum
@mtac_decision {
    point: TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality: ModalAssertion.Necessity,
}
public fn checkout_payment(amount: Money) -> Result<...>
```

Los cuatro campos son obligatorios; omitir cualquiera genera
`ArchParseError::MissingRequired`. La fase ATS-V registra la
afirmación para las comprobaciones de antipatrones MTAC (AP-027 TemporalInconsistency,
AP-028 CounterfactualBrittleness, AP-031 PhantomEvolution).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Atributo de ámbito para invariantes entre cogs. Donde `@arch_module(...)`
describe el Shape de un único cog, `@arch_corpus(...)` describe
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

Ambos campos son opcionales; los campos omitidos toman por defecto «usar la
lista canónica de 4» / «sin puentes declarados». Las declaraciones de
`foundation_bridges` suprimen AP-005 FoundationDrift
para los pares nombrados.

## 7. Etiqueta de fundamento — convención de uso {#7-foundation-tag-usage-convention}

La enumeración `Foundation` tiene siete habitantes, pero solo uno
(`ZfcTwoInacc`) está en uso activo en todo el corpus. Esto **no es
un descuido** — los demás tienen un rol preciso definido por
la metateoría.

| Etiqueta | Cuándo usarla |
|---|---|
| `Foundation.ZfcTwoInacc` | **PREDETERMINADA.** El código fuente `.vr` del cog está implementado en la metateoría estándar de Verum (ZFC + 2 fuertemente inaccesibles). Todo cog actual de `core/` usa esta etiqueta, incluidos `core/math/hott.vr` y `core/math/cubical.vr`, que EXPONEN primitivas HoTT/cúbicas pero están implementados en ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **RESERVADAS.** Para futuros cogs cuya SEMÁNTICA del código fuente `.vr` requiera el fundamento nombrado para ser sólida — es decir, cogs que (a) usen constructos exclusivos de ese fundamento (p. ej., univalencia como igualdad definicional, no como axioma) y (b) tengan predicados de refinamiento cuyos valores de verdad dependan de los propios axiomas del fundamento. No existe tal cog en el corpus actual; las variantes se conservan para el grafo de subsunción (`foundation_directly_subsumed_by`) y para extensibilidad futura. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Para fundamentos definidos por el usuario admitidos mediante el mecanismo de registro `@framework(corpus, ...)`. |

**Anclaje arquitectónico (AP-023 FoundationForgery)**: etiquetar un cog
con `Foundation.Hott` (o cualquier variante distinta de ZfcTwoInacc) cuando el
código fuente `.vr` está implementado en realidad en ZFC es en sí mismo un defecto.
El comprobador de tipos arquitectónicos emite AP-023 en ese caso —
el fundamento declarado no coincide con los axiomas citados.

Por lo tanto, la etiqueta `Foundation.ZfcTwoInacc` se aplica correctamente a
`core/math/hott.vr` (y afines) porque la implementación es
sólida en ZFC; los cogs aguas abajo que CITEN axiomas HoTT mediante
anotaciones `@framework(hott, "...")` no cambian esto —
simplemente añaden metadatos de citación para la auditoría de la frontera confiable.

## 8. Nota de migración — `Tier::TierCheck` → `Tier::Check` {#8-migration-note-tier-tiercheck-tier-check}

Borradores anteriores de `core.architecture.types.Tier` exponían una
variante llamada `TierCheck`. El analizador sintáctico del núcleo en
`verum_kernel::arch_parse` acepta únicamente el nombre simple `Check`
(que coincide con la variante `Tier::Check` del enum de Rust). Por lo tanto, el código escrito
como `@arch_module(at_tier = Tier.TierCheck)` nunca
compilaba — el analizador emitía `UnknownVariant{kind: "Tier", value:
"TierCheck"}`.

La variante se renombró a `Tier.Check` para coincidir con el analizador sintáctico.
La prueba de anclaje cruzado ahora verifica que ambos lados usen el mismo
identificador. Si tiene código existente que haga referencia a `Tier.TierCheck`,
renómbrelo a `Tier.Check`.