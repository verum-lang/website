---
sidebar_position: 92
title: "Alineación entre lados — pruebas de anclaje núcleo ↔ Verum"
description: "Cómo las declaraciones `core.architecture.*` del lado de Verum se mantienen alineadas con los enumerados, estructuras y funciones auxiliares de `verum_kernel::arch*` del lado de Rust. Disciplina de anclaje, detección de deriva e inventario bidireccional completo."
slug: "/es/docs/architecture-types/cross-side-pin"
locale: "es"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Alineación entre lados — pruebas de anclaje núcleo ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V divide su implementación en dos lados:

- El **lado de Verum** (`core/architecture/*.vr`) es la superficie
  que ven los cogs cuando escriben `@arch_module(...)` y auxiliares de
  análisis sobre datos puros: tipos, variantes, funciones auxiliares y
  axiomas `@kernel_discharge(...)`.
- El **lado del núcleo** (`crates/verum_kernel/src/arch*.rs`) es
  la implementación en Rust que analiza `@arch_module(...)`, construye
  los `Shape`, ejecuta el catálogo de 46 patrones
  (`AP-001`..`AP-046`) y descarga invariantes arquitectónicos mediante
  intrínsecos.

Ambos lados deben coincidir. El analizador sintáctico acepta la cadena
de variante `"Check"` para construir `verum_kernel::arch::Tier::Check`; si el tipo del
lado de Verum se llamara `Tier.TierCheck`, ningún cog podría producir
una declaración analizable. La suite de pruebas de anclaje entre lados
elimina esta categoría de deriva silenciosa.

## 1. Qué se mantiene sincronizado {#1-what-stays-in-sync}

La disciplina de anclaje cubre **cada variante compartida, cada
etiqueta de variante, cada función auxiliar anclada, cada tamaño de
nómina y cada código RFC estable** del sistema de tipos
arquitectónicos. Véase la §10 para el inventario bidireccional completo
de todos los módulos `core/architecture/*.vr` y
`crates/verum_kernel/src/arch*.rs`.

### 1.1 Primitivas de capacidad/frontera {#1-1-capability-boundary-primitives}

| Elemento | Lado de Verum | Lado del núcleo | Forma / variantes |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary` (registro) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 campos |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 campos |

### 1.2 Ciclo de vida / fundamento / nivel / estrato {#1-2-lifecycle-foundation-tier-stratum}

| Elemento | Lado de Verum | Lado del núcleo | Variantes |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 canónicas + 2 heredadas) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 Primitivas CVE (Constructivo / Verificable / Ejecutable) {#1-3-cve-primitives-constructive-verifiable-executable}

| Elemento | Lado de Verum | Lado del núcleo | Forma / variantes |
|---|---|---|---|
| `Purpose` (registro) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 campos (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 campos |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 campos (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 campos |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (registro) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 campos |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 campos |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 campos |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Taxonomía de defectos {#1-4-defect-taxonomy}

| Elemento | Lado de Verum | Lado del núcleo | Forma / variantes |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 campos |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 campos |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | registro (espejo resumido en Verum / contexto completo del núcleo) |

### 1.5 Nivel de corpus {#1-5-corpus-level}

| Elemento | Lado de Verum | Lado del núcleo | Forma / variantes |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | registro |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | registro |

Para el análisis de atributos, `core.architecture.parse.ArchParseError` refleja
las 5 variantes canónicas de error en Verum (`UnknownField`, `InvalidValue`,
`MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`) e
implementa `Display`, `Debug`, `PartialEq` y `Eq`, mientras que
`verum_kernel::arch_parse::ArchParseError` añade una 6.ª variante exclusiva del núcleo
`DuplicateDeclaration` para declaraciones o campos repetidos sin
precedencia de sobrescritura implícita.

### 1.6 Alineación de funciones auxiliares {#1-6-helper-function-alignment}

La suite de anclaje exige que los métodos anclados `tag()` / `code()` /
`rank()` / predicado del núcleo cuenten con funciones auxiliares
`public fn` coincidentes en el lado de Verum en
`core/architecture/*.vr`:

- `tier_tag`, `tier_compatible_with`, `stratum_tag`, `stratum_is_admissible`
- `foundation_tag`, `foundation_directly_subsumed_by`
- `lifecycle_tag`, `lifecycle_rank`, `lifecycle_cve_glyph`,
  `lifecycle_is_mature_corpus_forbidden`
- `capability_tag`, `cve_closure_degree`, `cve_closure_is_fully_closed`,
  `verify_strategy_tag`, `verify_strategy_rank`
- `executability_sense_tag`, `executability_sense_is_canonical_e`,
  `executability_sense_canonical_unique`
- `cognitive_substrate_tag`, `cognitive_substrate_default`
- `formal_anchoring_tag`, `formal_anchoring_default`
- `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`,
  `purpose_default`, `shape_declarations_empty`
- `defect_kind_tag`, `resolution_tag`, `self_reference_witness_unspecified`
- `fixpoint_class_tag`, `fixpoint_class_is_canonical`,
  `fixpoint_class_banach`, `fixpoint_class_tarski`,
  `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`,
  `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`, `seven_configurations_closure_witness`,
  `seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`, `anti_pattern_name`, `anti_pattern_full_roster`
- `corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`,
  `corpus_invariant_tag`
- `arch_module_canonical_fields`, `arch_module_field_count_invariant`
- `observer_full_canonical_roster`, `observer_roster_size_invariant`,
  `modal_is_temporal`, `modal_is_modal`
- 13 constructores ergonómicos de capacidades en
  `core/architecture/types.vr` (`capability_time_bounded`,
  `capability_spawn_structured`, `capability_spawn_detached`,
  `capability_spawn_deadlined`, `capability_persist_database`,
  `capability_persist_disk`, `capability_persist_log`,
  `capability_http_inbound`, `capability_http2_inbound`,
  `capability_http3_inbound`, `capability_http_outbound`,
  `capability_grpc_inbound`, `capability_websocket_inbound`)
- 2 constructores ergonómicos de `ExpirationPolicy`
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. El contrato de pruebas de anclaje {#2-the-pin-test-contract}

La suite de pruebas de anclaje entre lados reside en
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (ejecutada mediante
`cargo test -p verum_kernel --test k_arch_v_alignment`) y organiza sus
invariantes en nueve bandas estructurales:

| Banda | Cobertura |
|---|---|
| Alineación de variantes y formato | Conjunto de variantes y cadenas de etiqueta de cada enumerado compartido (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, primitivas CVE, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Anclajes de nómina y cierre | Tamaños exactos de nómina (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) y el cierre exhaustivo de 27 celdas `seven_configurations_closure_exhaustive` |
| Presencia de módulos y reexportaciones | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr` y reexportaciones hermanas en `core/architecture/mod.vr` |
| Presencia de auxiliares, analizadores y comprobaciones | Funciones `check_*` para los 46 antipatrones, comprobaciones y axiomas de equipo rojo, analizadores de atributos tipados, tipos de atributos auxiliares y auxiliares de operacionalización para `counterfactual`, `adjunction` y `yoneda` |
| Cobertura de la biblioteca estándar y registro | Cobertura de `@arch_module(...)` en `core/math/`, `core/verify/`, `core/proof/`, cobertura universal en `core/` y `frameworks/registry.vr` frente a `frameworks/mod.vr` |
| Ontología de capacidades y datos de equipo rojo | `canonical_capability_registry()` del núcleo (7 etiquetas canónicas) ↔ `capability_ontology.vr` y propagación de `PhaseInputs` |
| Tubería del compilador e inferencia de capacidades | `Session.arch_shape_registry`, ranuras entre cogs de `PhaseInputs`, agregación de citas `@framework` a escala de módulo, ontología de inferencia de capacidades a nivel de cuerpo y recorredores de AST |
| Recorredor transitivo de pares | Recorredor DFS `arch_transitive.rs`, propagación de `PhaseInputs`, resolvedores de `Session` y comprobación de vivacidad a profundidad `≥ 2` |
| Higiene de archivos públicos | `pin_no_internal_references_in_arch_vr` garantiza que `core/architecture/*.vr` no contenga referencias a rutas de especificaciones internas |

**Los tres invariantes estructurales:**

1. **Igualdad del conjunto de variantes.** Para cada enumerado anclado
   en la §1, el conjunto de etiquetas de variante producido por los
   métodos `tag()` / `code()` / `name()` del lado del núcleo es igual
   a la nómina canónica anclada, y cada token de variante
   correspondiente existe en el lado de Verum.
2. **Anclaje de tamaño de nómina.** Cada auxiliar de nómina completa
   (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) está anclado a su tamaño
   exacto o a su dominio exhaustivo. Extender un catálogo requiere
   actualizar el anclaje en el mismo conjunto de cambios.
3. **Presencia de auxiliares.** Cada auxiliar de operacionalización
   debe existir como `public fn <helper_name>` en
   `core/architecture/*.vr`, mientras que el sistema de tipos de Rust
   exige la contraparte en el lado del núcleo.

Cuando la CI ejecuta la suite de anclaje, una deriva en cualquier
dirección falla con un diagnóstico que nombra el elemento faltante o
discordante.

## 3. Por qué una prueba real en lugar de un comentario {#3-why-a-real-test-rather-than-a-comment}

Los comentarios que afirman «la alineación entre lados está anclada»
sin una prueba ejecutable crean un *invariante mentiroso*: la
declaración del lado de Verum puede divergir silenciosamente del
analizador del núcleo (por ejemplo, declarar `| TierCheck` cuando
`verum_kernel::arch_parse::parse_tier` solo acepta `"Check"`).
`pin_tier_variants_aligned` exige explícitamente tanto que `| Check`
esté presente como que `| TierCheck` esté ausente, convirtiendo la
regla de alineación en una comprobación aplicada en compilación en
lugar de prosa.

## 4. Añadir una nueva variante — el flujo de trabajo {#4-adding-a-new-variant-the-workflow}

Añadir un nuevo concepto arquitectónico (una nueva variante de
`Capability`, una nueva etapa de `Lifecycle` o un nuevo código de
antipatrón) sigue un conjunto de cambios de forma fija:

1. **Actualizar primero el lado del núcleo.** Añadir la variante del
   enumerado en Rust en `crates/verum_kernel/src/arch*.rs`, su rama
   `tag()` / `code()` / `name()` y cualquier método `impl` o extensión
   `check_*`.
2. **Actualizar el lado de Verum.** Añadir la variante al archivo
   `core/architecture/*.vr` correspondiente, junto con su rama
   auxiliar `public fn` y su reexportación en
   `core/architecture/mod.vr` si procede.
3. **Actualizar la prueba de anclaje.** Incrementar el tamaño esperado
   de la nómina y añadir la nueva variante/etiqueta/comprobación en
   `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
4. **Actualizar la documentación.** Ampliar la página de catálogo
   pertinente (antipatrones, primitivas, MTAC, CVE) para describir la
   nueva variante.

Un conjunto de cambios que omita cualquiera de los pasos de código
falla en CI inmediatamente.

## 5. Anclajes de disciplina de la biblioteca estándar {#5-stdlib-discipline-pins}

Además de la alineación superficial núcleo ↔ Verum,
`k_arch_v_alignment.rs` hace cumplir invariantes de disciplina de la
biblioteca estándar sobre `core/`:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Cada archivo `.vr` directamente bajo `core/math/` debe llevar una
declaración de autoatestación `@arch_module(...)` (con un piso de al
menos 60 archivos). Los subdirectorios (`frameworks/`, `foundations/`)
se comprueban mediante el anclaje de cobertura universal y el anclaje
de registro.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Cada objetivo público `mount core.math.frameworks.X` en
`core/math/frameworks/mod.vr` debe estar registrado mediante
`registry_register(r, framework_record_new(...))` en
`core/math/frameworks/registry.vr`:

- Los 15 objetivos canónicos de `mount` (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
  `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`,
  `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`,
  `bounded_arithmetic`, `registry`, `msfs`) aparecen en `mod.vr`.
- Los 29 marcos registrados — 15 del nivel Standard (7 paquetes de
  citas + 6 implementaciones fundacionales `zfc_two_inacc`, `hott`,
  `cubical`, `mltt`, `cic`, `eff` + `diakrisis` + `actic.raw`) más 14
  entradas VerifiedExtension (4 extensiones de diakrisis + 4 catálogos
  MSFS + 6 entradas de aritmética acotada) — aparecen en `registry.vr`.
- `populate_full_canonical` y `expected_full_canonical_count()` están
  expuestos y coinciden con el conteo literal exacto de 29 registros.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

Los doce archivos bajo `core/architecture/*.vr` no deben contener
referencias a rutas de especificaciones internas, manteniendo
autocontenida la superficie de la biblioteca estándar.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

El método estático del núcleo
`verum_kernel::arch::canonical_capability_registry()` devuelve las
mismas 7 etiquetas canónicas de capacidad (`logger`, `metrics`,
`tracing`, `config_read`, `config_admin`, `supervisor_spawn`,
`kernel_intrinsic`) declaradas en
`core/architecture/capability_ontology.vr`. Añadir una nueva capacidad
canónica requiere actualizar ambos lados y este anclaje a la vez.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` rellena por
defecto `DiagnosticContext.capability_ontology_registry` a partir de
`canonical_capability_registry()`, activando las comprobaciones AT-1
de ontología de capacidades personalizadas en compilaciones reales del
compilador y no solo en pruebas unitarias aisladas.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` invoca
`run_arch_phase_one_with` (no `run_arch_phase_one` a secas) y
construye `PhaseInputs` con `foreign_foundation_constructs` extraído
mediante `extract_foreign_foundation_constructs`, activando
`AP-026 FoundationContentMismatch` en compilaciones reales.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Cada archivo `.vr` directamente bajo `core/verify/` y `core/proof/`
debe llevar una declaración de autoatestación `@arch_module(...)`.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

La biblioteca estándar `core/` mantiene una **cobertura del 100 % de `@arch_module`**
en todos los archivos `.vr` que declaran un módulo: cada archivo `.vr` recursivamente
bajo `core/` (excluyendo `target/`) que se analiza con una cabecera `module core...;`
debe portar metadatos válidos de frontera de módulo `@arch_module(...)` aceptados
por `verum_fast_parser::FastParser` y
`verum_kernel::arch_parse::declared_arch_shape_of_module`. Esto comprueba la
cobertura completa de declaraciones con cero archivos portadores de módulo sin anotar
(no la cobertura de pruebas ni la conformidad del módulo), respaldado por el
piso de cordura de regresión en `k_arch_v_alignment.rs` (al menos 1500
cogs anotados) contra el borrado accidental de directorios. Los
archivos sin cabecera `module core...;` se omiten automáticamente.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Tres anclajes de operacionalización exigen que
`core/architecture/counterfactual.vr`, `adjunction.vr` y `yoneda.vr`
incluyan sus superficies completas de auxiliares `public fn` de
etiqueta, predicado y anclaje de solidez.

## 6. Anclajes de la tubería del compilador e inferencia de capacidades {#6-compiler-pipeline-and-capability-inference-pins}

Seis anclajes bloquean la frontera entre `verum_kernel` y
`verum_compiler` para que la resolución entre cogs y la inferencia de
capacidades a nivel de cuerpo se ejecuten en compilaciones reales:

- **`pin_phase_inputs_cross_cog_fields_present`** — verifica que
  `PhaseInputs` exponga `composed_foundations`, `cited_lifecycles` y
  `callee_tiers`, y que `run_arch_phase_one_with` propague los tres
  hacia `DiagnosticContext` (activando `AP-005`, `AP-009` y `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** — verifica
  que `verum_compiler::session::Session` exponga
  `arch_shape_registry`, `register_arch_shape`,
  `resolve_composed_foundations`, `resolve_cited_lifecycles` y
  `resolve_callee_tiers`, y que `ats_v_phase.rs` los invoque mediante
  `run_arch_phase_for_attrs_registry_aware`.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`**
  — verifica que `ats_v_phase.rs` recorra `module.items` mediante
  `collect_module_wide_foreign_foundations(module)` para que `AP-026`
  vea las citas `@framework(...)` en todo el cuerpo del módulo.
- **`pin_capability_inference_ontology_present`** — verifica que
  `verum_kernel::arch_capability_inference::ontology_size()` tenga al
  menos 30 entradas, que las rutas canónicas de la biblioteca estándar
  (como `core.io.fs.read_file`, `core.net.http.get`,
  `core.shell.exec`) se resuelvan mediante `lookup_capability` y que
  las rutas desconocidas devuelvan `None`.
- **`pin_phase_inputs_inferred_used_capabilities_present`** — verifica
  que `PhaseInputs.inferred_used_capabilities` se propague hacia
  `DiagnosticContext.inferred_used_capabilities` para `AP-001`.
- **`pin_compiler_phase_walks_body_for_capability_inference`** —
  verifica que `ats_v_phase.rs` conecte tanto el recorrido por
  elemento (`infer_used_capabilities_in_item`) como la inferencia
  transitiva de módulos basada en filas (`infer_module_summaries`,
  `extract_module_facts`, `walk_expr_for_facts`) a través de
  `lookup_capability`.

## 7. Anclajes del recorredor transitivo de pares {#7-transitive-peer-walker-pins}

El cierre transitivo multisalto (`AP-019` + `AP-024`) cuenta con su
propia banda de cuatro anclajes que bloquean la frontera núcleo ↔
compilador para el recorrido DFS entre cogs.

El recorredor reside en el lado del núcleo en
`crates/verum_kernel/src/arch_transitive.rs`. Dos adaptadores de
política (`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) se componen sobre
`for_each_transitive_peer` y filtran las visitas por `depth ≥ 2` — las
comprobaciones directas de un salto ya las atiende la superficie
estándar de resolución de pares. El `Session` del compilador expone
`resolve_transitive_lifecycle_regressions` y
`resolve_foundation_downgrades`, rellenando los campos
correspondientes de `PhaseInputs` (`transitive_lifecycle_regressions`,
`foundation_downgrades`) que se propagan hacia `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Exige que `crates/verum_kernel/src/arch_transitive.rs` proporcione la
superficie canónica:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` es la cota de profundidad segura frente a
ciclos.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Exige tanto que `PhaseInputs` exponga
`transitive_lifecycle_regressions` y `foundation_downgrades` como que
`run_arch_phase_one_with` los propague hacia `DiagnosticContext`.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Exige que `crates/verum_compiler/src/session.rs` exponga
`resolve_transitive_lifecycle_regressions` y
`resolve_foundation_downgrades` y que
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` los invoque y
rellene los campos correspondientes de `PhaseInputs`.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Un anclaje funcional de vivacidad que construye un registro de tres
cogs (teorema `start` → teorema `A` → hipótesis `B`), invoca
`resolve_transitive_lifecycle_regressions` y exige que se informe
exactamente una cadena de regresión con `intermediate = "A"` y
`terminal = "B"`. La arista directa `start → A` no regresa; solo
infringe la cadena de profundidad 2 a través de `A` hacia `B`.

Cualquier resolvedor multisalto adicional en esta banda se compone
sobre `for_each_transitive_peer` en lugar de duplicar el recorrido DFS
y la prevención de ciclos.

## 8. Integración con el paquete de diagnóstico {#8-diagnostic-bundle-integration}

La compuerta `verum audit --arch-discharges` (también invocada por
`verum audit --bundle`, que emite diagnósticos de ejecución ligados a
la ejecución con `l4_load_bearing: false`) recorre la lista estática
`arch_intrinsics` en `crates/verum_cli/src/commands/audit.rs`.
`pin_audit_bundle_walks_all_ats_v_intrinsics` ancla las **20**
entradas recorridas por `audit.rs`:

- **Base (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Superficie (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Motor operacional (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Cierres de equipo rojo (4):**
  `kernel_arch_capability_ontology_check` (AT-1),
  `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

Además, `crates/verum_kernel/src/intrinsic_dispatch.rs` y
`core/architecture/anti_patterns.vr` registran **8 intrínsecos
CVE-AH** (`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`), lo que suma 28 intrínsecos
`kernel_arch_*` en total en la tabla de despacho del núcleo.

## 9. Referencias cruzadas {#9-cross-reference}

- [Superficie de operacionalización](./operationalisation.md)
- [Modelado adversarial de amenazas — vectores de ataque cerrados](./red-team.md)
- [Resumen del catálogo de antipatrones](./anti-patterns/overview.md)

## 10. Diferencia completa de inventario bidireccional {#10-full-bidirectional-inventory-diff}

El ecosistema de tipos arquitectónicos se divide en tres zonas entre
`core/architecture/*.vr` y `crates/verum_kernel/src/arch*.rs`.

### 10.1 Zona compartida reflejada (84 tipos) {#10-1-shared-zone-47-types-alignment-pinned}

Existen declaraciones tanto en Rust (`pub enum` / `pub struct` en
`crates/verum_kernel/src/arch*.rs`) como en Verum (`public type` en
`core/architecture/*.vr`) para **84 tipos** repartidos en diez módulos
emparejados:

| Módulo emparejado (`core/architecture/` ↔ `verum_kernel::`) | Conteo | Tipos |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | Las primitivas de capacidad/frontera, ciclo de vida/fundamento/nivel/estrato, CVE, punto fijo, defectos, `CapabilityFieldPresence` y `ModuleShape`/`Shape` listadas en las §1.1–§1.4 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 variantes de Verum que implementan `Display`, `Debug`, `PartialEq`, `Eq`; el núcleo añade la 6.ª variante `DuplicateDeclaration`) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Los enumerados centrales, tamaños de nómina y superficies auxiliares
de estos diez módulos están anclados por
`crates/verum_kernel/tests/k_arch_v_alignment.rs` y reexportados a
través de `core/architecture/mod.vr`.

### 10.2 Zona exclusiva del núcleo (24 tipos) — internos del analizador, fase y resolvedor {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Estos tipos de Rust existen solo en el lado del núcleo porque son
**representaciones internas de atributos, cableado de fase,
descriptores de sonda, estado de inferencia por filas o estado del
recorredor DFS** que el código `.vr` de usuario nunca construye
directamente:

| Archivo | Tipos exclusivos del núcleo | Rol |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Tabla de metadatos de ciclo de vida por variante y cargas útiles analizadas de los atributos `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)` y `@arch_corpus(...)` |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Clasificación/metadatos de bandas del catálogo y entradas internas de defectos para `AP-006`, `AP-009`, `AP-024` y `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Entrada estática de la tabla de ontología ruta de llamada → `Capability` para inferencia a nivel de cuerpo |
| `arch_phase.rs` | `PhaseInputs` | Entradas suministradas por el compilador y reenviadas por `run_arch_phase_one_with` hacia `DiagnosticContext` |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Tipos sintéticos del arnés de sondas de vivacidad para autopruebas de antipatrones |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Estado del resolvedor de inferencia de capacidades interprocedimental con polimorfismo de filas |
| `arch_transitive.rs` | `PeerVisit` | Registro de visita por paso emitido por `for_each_transitive_peer` |

Mantener los componentes transitorios internos del analizador, de la
fase y del resolvedor en el lado del núcleo evita comprometer los
módulos `.vr` orientados al usuario con disposiciones internas
inestables del compilador.

### 10.3 Zona exclusiva de Verum (1 tipo) — registro de ontología de capacidades {#10-3-verum-only-zone-37-types-analysis-libraries}

| Módulo | Tipo exclusivo de Verum | Propósito |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Registro por capacidad (`name`, descripción, indicador de privilegio, metadatos de obsolescencia) que respalda `ATS_V_CANONICAL_CAPABILITIES` para el cierre AT-1 |

En el lado del núcleo,
`verum_kernel::arch::canonical_capability_registry()` expone los
nombres de etiqueta canónicos directamente como `Vec<String>`, y
`pin_capability_ontology_aligned` verifica la igualdad exacta del
conjunto de etiquetas entre ambos lados.

### 10.4 Cómo leer el inventario {#10-4-reading-the-inventory}

Para auditar la salud de alineación de un concepto dado (por ejemplo,
`ResourceTag` o `CounterfactualReport`):

1. Localice el tipo en la §1 o en la §10.1 para confirmar su módulo en
   el lado de Verum y su contraparte en el lado del núcleo.
2. Abra `crates/verum_kernel/tests/k_arch_v_alignment.rs` y busque el
   anclaje correspondiente:
   - Anclajes a nivel de variante (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`,
     `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators`, etc.).
   - Anclajes de módulo/auxiliar (`pin_composition_module_present`,
     `pin_corpus_module_present`, `pin_phase_module_present`,
     `pin_parse_module_present`, `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Anclajes de reexportación y cobertura de la biblioteca estándar
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
