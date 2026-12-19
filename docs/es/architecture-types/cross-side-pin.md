---
sidebar_position: 92
title: "Alineación entre lados — pruebas de anclaje núcleo ↔ Verum"
description: "Cómo las declaraciones `core.architecture.*` del lado de Verum se mantienen alineadas con los enumerados y funciones auxiliares de `verum_kernel::arch::*` del lado de Rust entre versiones. Disciplina de anclaje, detección de deriva y el contrato de pruebas de alineación."
slug: "/es/docs/architecture-types/cross-side-pin"
locale: "es"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "9c4ed70e9ee53e12"
---

# Alineación entre lados — pruebas de anclaje núcleo ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V divide su implementación en dos lados:

- El **lado de Verum** (`core/architecture/*.vr`) es la superficie
  que ven los cogs cuando escriben `@arch_module(...)`. Tipos,
  variantes, funciones auxiliares y axiomas de descarga del núcleo.
- El **lado del núcleo** (`crates/verum_kernel/src/arch*.rs`) es
  la implementación en Rust que efectivamente analiza
  `@arch_module(...)`, construye `Shape`, ejecuta el catálogo de
  40 patrones y descarga invariantes arquitectónicos mediante
  intrínsecos.

Ambos lados deben coincidir. El analizador sintáctico acepta la cadena
de variante `"Check"` para construir `Tier::Check`; si el tipo del
lado de Verum se llama `Tier.TierCheck`, ningún cog podrá producir
jamás una declaración analizable. La prueba de anclaje entre lados
elimina esta categoría de deriva silenciosa.

## 1. Qué se mantiene sincronizado {#1-what-stays-in-sync}

La disciplina de anclaje cubre **cada variante, cada etiqueta de
variante, cada función auxiliar, cada tamaño de nómina y cada código
RFC estable** para el sistema de tipos arquitectónicos. Concretamente
(todos los conteos de variantes corresponden a la línea base de 53
anclajes; véase la §10 para el inventario bidireccional completo):

### 1.1 Primitivas de capacidad/frontera {#1-1-capability-boundary-primitives}

| Elemento | Lado de Verum | Lado del núcleo | Variantes |
|---|---|---|---|
| `Capability`            | `core.architecture.types.Capability`            | `verum_kernel::arch::Capability`            | 9 |
| `ResourceTag`           | `core.architecture.types.ResourceTag`           | `verum_kernel::arch::ResourceTag`           | 7 |
| `ExecTarget`            | `core.architecture.types.ExecTarget`            | `verum_kernel::arch::ExecTarget`            | 4 |
| `PrivilegeRealm`        | `core.architecture.types.PrivilegeRealm`        | `verum_kernel::arch::PrivilegeRealm`        | 4 |
| `TaskLifetime`          | `core.architecture.types.TaskLifetime`          | `verum_kernel::arch::TaskLifetime`          | 3 |
| `ExpirationPolicy`      | `core.architecture.types.ExpirationPolicy`      | `verum_kernel::arch::ExpirationPolicy`      | 3 |
| `PersistenceMedium`     | `core.architecture.types.PersistenceMedium`     | `verum_kernel::arch::PersistenceMedium`     | 3 |
| `NetProtocol`           | `core.architecture.types.NetProtocol`           | `verum_kernel::arch::NetProtocol`           | 12 |
| `NetDirection`          | `core.architecture.types.NetDirection`          | `verum_kernel::arch::NetDirection`          | 3 |
| `Boundary` (registro)   | `core.architecture.types.Boundary`              | `verum_kernel::arch::Boundary`              | 6 campos |
| `MessageType`           | `core.architecture.types.MessageType`           | `verum_kernel::arch::MessageType`           | 4 |
| `BoundaryInvariant`     | `core.architecture.types.BoundaryInvariant`     | `verum_kernel::arch::BoundaryInvariant`     | 5 |
| `WireEncoding`          | `core.architecture.types.WireEncoding`          | `verum_kernel::arch::WireEncoding`          | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema`      | `core.architecture.types.CapabilitySchema`      | `verum_kernel::arch::CapabilitySchema`      | registro |

### 1.2 Ciclo de vida / fundamento / nivel / estrato {#1-2-lifecycle-foundation-tier-stratum}

| Elemento | Lado de Verum | Lado del núcleo | Variantes |
|---|---|---|---|
| `Lifecycle`        | `core.architecture.types.Lifecycle`        | `verum_kernel::arch::Lifecycle`        | 9 (7 canónicas + 2 heredadas) |
| `ConfidenceLevel`  | `core.architecture.types.ConfidenceLevel`  | `verum_kernel::arch::ConfidenceLevel`  | 3 |
| `Foundation`       | `core.architecture.types.Foundation`       | `verum_kernel::arch::Foundation`       | 7 |
| `Tier`             | `core.architecture.types.Tier`             | `verum_kernel::arch::Tier`             | 5 |
| `MsfsStratum`      | `core.architecture.types.MsfsStratum`      | `verum_kernel::arch::MsfsStratum`      | 4 |
| `VerifyStrategy`   | `core.architecture.types.VerifyStrategy`   | `verum_kernel::arch::VerifyStrategy`   | 9 |

### 1.3 Primitivas CVE (Constructivo / Verificable / Ejecutable) {#1-3-cve-primitives-constructive-verifiable-executable}

| Elemento | Lado de Verum | Lado del núcleo | Variantes |
|---|---|---|---|
| `Purpose` (registro)   | `core.architecture.types.Purpose`             | `verum_kernel::arch::Purpose`             | 4 campos (rol + K/V/E) |
| `ShapeDeclarations`    | `core.architecture.types.ShapeDeclarations`   | `verum_kernel::arch::ShapeDeclarations`   | 5 campos |
| `Shape`                | `core.architecture.types.Shape`               | `verum_kernel::arch::Shape`               | registro |
| `ExecutabilitySense`   | `core.architecture.types.ExecutabilitySense`  | `verum_kernel::arch::ExecutabilitySense`  | 3 |
| `CognitiveSubstrate`   | `core.architecture.types.CognitiveSubstrate`  | `verum_kernel::arch::CognitiveSubstrate`  | 4 |
| `FormalAnchoring`      | `core.architecture.types.FormalAnchoring`     | `verum_kernel::arch::FormalAnchoring`     | 7 |
| `CveThresholdK`        | `core.architecture.types.CveThresholdK`       | `verum_kernel::arch::CveThresholdK`       | 3 |
| `CveThresholdV`        | `core.architecture.types.CveThresholdV`       | `verum_kernel::arch::CveThresholdV`       | 3 |
| `CveThresholdE`        | `core.architecture.types.CveThresholdE`       | `verum_kernel::arch::CveThresholdE`       | 3 |
| `CveAxisMode`          | `core.architecture.types.CveAxisMode`         | `verum_kernel::arch::CveAxisMode`         | enumerado |
| `CveClosure` (registro)| `core.architecture.types.CveClosure`          | `verum_kernel::arch::CveClosure`          | registro |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness`| `verum_kernel::arch::SelfReferenceWitness`| 3 campos |
| `FixpointClass`        | `core.architecture.types.FixpointClass`       | `verum_kernel::arch::FixpointClass`       | 3 campos |
| `FixpointCategory`     | `core.architecture.types.FixpointCategory`    | `verum_kernel::arch::FixpointCategory`    | 4 |
| `EndomorphismClass`    | `core.architecture.types.EndomorphismClass`   | `verum_kernel::arch::EndomorphismClass`   | 4 |
| `FixpointTheorem`      | `core.architecture.types.FixpointTheorem`     | `verum_kernel::arch::FixpointTheorem`     | 4 |

### 1.4 Taxonomía de defectos {#1-4-defect-taxonomy}

| Elemento | Lado de Verum | Lado del núcleo | Variantes |
|---|---|---|---|
| `ArchitecturalDefect`  | `core.architecture.types.ArchitecturalDefect`         | `verum_kernel::arch::ArchitecturalDefect`            | registro |
| `DefectKind`           | `core.architecture.types.DefectKind`                  | `verum_kernel::arch::DefectKind`                     | 4 |
| `Resolution`           | `core.architecture.types.Resolution`                  | `verum_kernel::arch::Resolution`                     | 3 |
| `AntiPatternCode`      | `core.architecture.anti_patterns.AntiPatternCode`     | `verum_kernel::arch_anti_pattern::AntiPatternCode`   | 40 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation`| `verum_kernel::arch_anti_pattern::AntiPatternViolation` | registro |
| `Severity`             | `core.architecture.anti_patterns.Severity`            | `verum_kernel::arch_anti_pattern::Severity`          | 3 |
| `DiagnosticContext`    | `core.architecture.anti_patterns.DiagnosticContext`   | `verum_kernel::arch_anti_pattern::DiagnosticContext` | registro |

### 1.5 Nivel de corpus {#1-5-corpus-level}

| Elemento | Lado de Verum | Lado del núcleo | Variantes |
|---|---|---|---|
| `CorpusInvariant`   | `core.architecture.corpus.CorpusInvariant`   | `verum_kernel::arch_corpus::CorpusInvariant`   | 4 |
| `CorpusViolation`   | `core.architecture.corpus.CorpusViolation`   | `verum_kernel::arch_corpus::CorpusViolation`   | registro |
| `CorpusReport`      | `core.architecture.corpus.CorpusReport`      | `verum_kernel::arch_corpus::CorpusReport`      | registro |

### 1.6 Alineación de funciones auxiliares {#1-6-helper-function-alignment}

La prueba de anclaje exige que cada método `tag()` / `code()` /
`name()` del núcleo tenga una rama `public fn <tag>` coincidente en
el lado de Verum:

  - `tier_compatible_with`, `lifecycle_rank`, `lifecycle_cve_glyph`
  - `foundation_directly_subsumed_by`, `stratum_is_admissible`
  - `cve_closure_degree`, `verify_strategy_rank`
  - `executability_sense_tag`, `executability_sense_is_canonical_e`
  - `cognitive_substrate_tag`, `cognitive_substrate_default`
  - `formal_anchoring_tag`, `formal_anchoring_default`
  - `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`
  - `fixpoint_category_tag`, `endomorphism_class_tag`,
    `fixpoint_theorem_tag`, `fixpoint_class_tag`
  - `anti_pattern_code_str`, `anti_pattern_full_roster`
  - `corpus_invariant_full_list`, `corpus_invariant_tag`
  - `arch_module_canonical_fields`
  - 13 constructores ergonómicos de capacidades
    (`capability_time_bounded`, `capability_spawn_structured`, …)
  - 2 constructores ergonómicos de ExpirationPolicy
    (`expiration_after_duration`, `expiration_at_seconds`)

## 2. El contrato de pruebas de anclaje {#2-the-pin-test-contract}

La prueba de anclaje entre lados reside en
`crates/verum_kernel/tests/k_arch_v_alignment.rs` y hace cumplir
**53 pruebas de anclaje** que cubren: tipado real de 38 reglas en los
tres fundamentos, el cierre completo de antipatrones y el cierre
transitivo multisalto. Las pruebas de anclaje se dividen en ocho
bandas:

| Banda | Conteo de anclajes | Cobertura |
|---|---|---|
| Alineación de variantes      | 14 | conjunto de variantes de cada enumerado compartido ↔ gemelo en Verum |
| Tamaños de nómina           |  5 | auxiliares de nómina completa anclados al entero exacto |
| Presencia de módulos        |  4 | módulos de composición / corpus / fase / análisis existen en el lado de Verum |
| Presencia de auxiliares     |  6 | analizadores de atributos tipados / atributo auxiliar / equipo rojo / contrafactual / adjunción / auxiliares de Yoneda |
| Cobertura universal     |  6 | cada cog bajo `core/`, `core/math/`, `core/verify/`, `core/proof/` lleva `@arch_module(...)` |
| Cableado del compilador        |  9 | entradas de fase, auxiliares de sesión, conexión del paquete de auditoría |
| Ontología de capacidades    |  3 | registro de cierre AT-1; nómina canónica de 7 etiquetas |
| Recorredor transitivo      |  4 | recorredor presente + campos de entrada de fase + resolvedor de sesión + vivacidad de corrección funcional |

**Los tres invariantes estructurales:**

1. **Igualdad del conjunto de variantes.** Para cada enumerado seguido
   en la §1, el conjunto de etiquetas de variante calculado por los
   métodos `tag()` / `code()` / `name()` del lado del núcleo es igual
   al conjunto de etiquetas de variante calculado por el auxiliar del
   mismo nombre en el lado de Verum.
2. **Anclaje de tamaño de nómina.** Cada auxiliar de nómina completa
   (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) tiene su tamaño fijado
   de manera estricta al entero exacto en la prueba. Un cambio en el
   tamaño de la nómina requiere actualizar explícitamente la prueba —
   una salvaguarda contra la extensión silenciosa del catálogo.
3. **Presencia de auxiliares.** Cada auxiliar listado anteriormente
   debe existir en ambos lados con el mismo nombre y signatura. Un
   grep sobre `core/architecture/*.vr` comprueba la presencia de
   `public fn <helper_name>` y el lado del núcleo exige su presencia
   mediante el sistema de tipos de Rust.

Cuando la CI ejecuta la prueba de anclaje, una deriva en cualquier
dirección falla con un mensaje concreto que nombra el elemento
faltante o discordante.

## 3. Por qué una prueba real en lugar de un comentario {#3-why-a-real-test-rather-than-a-comment}

Borradores anteriores de `core.architecture.types` incluían un
comentario que afirmaba «la alineación entre lados está anclada por la
suite de pruebas del núcleo». Ese comentario era un *invariante
mentiroso* — no existía tal prueba. La variante del lado de Verum
`Tier.TierCheck` no coincidió con `Tier::Check` del núcleo durante
meses sin que nadie lo notara, porque el analizador sintáctico
rechazaba silenciosamente las declaraciones `TierCheck` que ningún cog
escribía en la práctica.

La prueba de anclaje vuelve verdadero el comentario. Los invariantes
mentirosos son en sí mismos defectos arquitectónicos: crean una falsa
sensación de seguridad que impide al equipo invertir en seguridad
real.

## 4. Añadir una nueva variante — el flujo de trabajo {#4-adding-a-new-variant-the-workflow}

Añadir un nuevo concepto arquitectónico (una nueva variante de
Capability, una nueva etapa de Lifecycle, un nuevo código de
antipatrón) sigue un conjunto de cambios de forma fija:

1. **Actualizar primero el lado del núcleo.** Añadir la variante del
   enumerado en Rust en `crates/verum_kernel/src/arch*.rs`, junto
   con su rama `tag()` / `code()` / `name()` y cualquier extensión de
   método `impl`.
2. **Actualizar el lado de Verum.** Añadir la variante al archivo
   `core/architecture/*.vr` correspondiente, junto con cualquier rama
   auxiliar `public fn`.
3. **Actualizar la prueba de anclaje.** Incrementar el tamaño
   esperado de la nómina y añadir la nueva etiqueta a las listas
   canónicas en `k_arch_v_alignment.rs`.
4. **Actualizar la documentación.** Ampliar la página de catálogo
   pertinente (antipatrones, primitivas, MTAC, …) para describir la
   nueva variante.

Un conjunto de cambios que omita cualquiera de estos pasos falla en
CI: o bien la prueba de anclaje detecta la deriva, o bien el
verificador de tipos la detecta porque el lado de Verum y el lado del
núcleo discrepan.

## 5. Anclajes de disciplina de la biblioteca estándar {#5-stdlib-discipline-pins}

Además de la alineación superficial núcleo ↔ Verum, el archivo de
pruebas de anclaje hace cumplir tres invariantes de disciplina sobre
la biblioteca estándar de Verum (`core/`):

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Cada archivo `.vr` directamente bajo `core/math/` debe llevar una
declaración de autoatestación
`@arch_module(foundation, stratum, lifecycle)`. Esto cerró una brecha
de anotación ATS-V en la que cuatro archivos (`distributed.vr`,
`guardrails.vr`, `examples.vr`, `stack_model.vr`) carecían del
atributo a pesar de que los más de 60 archivos hermanos circundantes
lo llevaban. El anclaje lee cada `.vr` directamente bajo el
directorio y afirma su presencia; los subdirectorios (`frameworks/`,
`foundations/`) se comprueban mediante sus propios anclajes.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Cada declaración pública `mount core.math.frameworks.X` en
`frameworks/mod.vr` debe tener una llamada coincidente
`framework_record_new(...)` en algún lugar de
`frameworks/registry.vr`. Concretamente:

- Los 15 objetivos de `mount` (`lurie_htt`, `schreiber_dcct`, …,
  `diakrisis*`, `msfs`, `bounded_arithmetic`, …) aparecen todos en
  `mod.vr`.
- Los 29 marcos registrados (15 del nivel Standard — 7 paquetes de
  citas + 6 implementaciones fundacionales + metaclasificador +
  `actic.raw` especial — más 14 entradas VerifiedExtension — 4
  extensiones de diakrisis + 4 catálogos MSFS + 6 entradas de
  aritmética acotada) aparecen todos en `registry.vr` como
  invocaciones `registry_register(r, framework_record_new(...))`.
- El valor devuelto por `expected_full_canonical_count()` es
  exactamente 29, coincidiendo con la auditoría de conteo literal.

Este anclaje cierra la deriva anterior de cadenas de documentación en
la que `registry.vr` afirmaba «Marcos estándar: ZFC, HoTT, MLTT, CIC,
NCG, ∞-topos, cohesivo» pero nunca los registraba. El nivel Standard
contiene ahora genuinamente entradas de implementación fundacional para
`zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, cada una
apuntando al cog `core/math/<tag>.vr` correspondiente.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` no debe contener referencias cruzadas a
especificaciones no públicas ni a rutas de repositorio no publicadas —
cada referencia de este tipo fue sustituida por una exposición
detallada en línea durante el barrido de endurecimiento de ATS-V.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

El método estático del núcleo `arch::canonical_capability_registry()`
devuelve las mismas 7 etiquetas canónicas de capacidad (`logger` /
`metrics` / `tracing` / `config_read` / `config_admin` /
`supervisor_spawn` / `kernel_intrinsic`) que declara el lado de Verum
en `core/architecture/capability_ontology.vr::ATS_V_CANONICAL_CAPABILITIES`.
Añadir una nueva capacidad canónica requiere actualizar ambos lados Y
este anclaje en el mismo conjunto de cambios.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`run_arch_phase_one_with` (el punto de entrada que invoca la tubería
del compilador) rellena `DiagnosticContext.capability_ontology_registry`
a partir de la nómina canónica estática del núcleo. Esto activa el
cierre AT-1 en compilaciones reales — sin este cableado, el cierre
solo se dispara en pruebas unitarias (riesgo de regresión silenciosa).

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

El componente del lado del compilador
`verum_compiler::pipeline::ats_v_phase` invoca
`run_arch_phase_one_with` (no `run_arch_phase_one` a secas) y
construye `PhaseInputs` con `foreign_foundation_constructs` rellenado
a partir de las anotaciones en el cuerpo `@framework(corpus, "...")`.
Esto activa la comprobación `AP-026 FoundationContentMismatch` en
compilaciones reales.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

La disciplina de anotación `@arch_module(...)` se aplica a
`core/verify/*.vr` y `core/proof/*.vr`. Cada cog de la pila de
verificación se autoatesta.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

**Anclaje universal.** Cada archivo `.vr` bajo `core/`
(recursivamente, 2158 cogs en el momento de escribir esto) debe llevar
`@arch_module(...)`. Esta es la promesa arquitectónica más fuerte que
hace la biblioteca estándar: la disciplina de anotación ATS-V no es
opcional ni está acotada a un directorio — es el contrato universal que
firma cada cog.

El anclaje recorre `core/` recursivamente (excluyendo los artefactos de
compilación de `target/`), cuenta los cogs por su declaración
`^module core.X.Y;` y exige que cada cog lleve el atributo. También se
exige un piso de 1500 cogs como límite de cordura contra la eliminación
accidental de directorios.

Añadir un nuevo cog requiere anotarlo con `@arch_module(...)` O bien
añadir una exención explícita al anclaje con justificación. Los
archivos sin declaración `module` (auxiliares adicionales, fixtures)
quedan exentos automáticamente.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Tres anclajes de operacionalización exigen que cada cog incluya su
superficie completa de auxiliares (funciones de etiqueta, auxiliares
de predicado y anclajes de solidez). Añadir una nueva variante o
eliminar un auxiliar requiere actualizar al unísono el anclaje
correspondiente.

## 7. Anclajes del recorredor transitivo de pares {#7-transitive-peer-walker-pins}

El cierre transitivo multisalto (AP-019 + AP-024) introduce su propia
banda de anclajes — cuatro anclajes adicionales que bloquean la
frontera núcleo ↔ compilador para el recorrido DFS entre cogs.

El propio recorredor reside en el lado del núcleo. Dos adaptadores de
política (`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) se componen sobre
`for_each_transitive_peer` y filtran las visitas por `depth ≥ 2` — la
banda directa de un salto ya está cubierta por la superficie estándar
de resolución de pares. El `Session` del lado del compilador expone
dos auxiliares (`resolve_transitive_lifecycle_regressions`,
`resolve_foundation_downgrades`) que toman una instantánea de
`arch_shape_registry` y despachan al núcleo. `PhaseInputs` incorporó
dos campos correspondientes (`transitive_lifecycle_regressions`,
`foundation_downgrades`) que se propagan a `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Exige que `crates/verum_kernel/src/arch_transitive.rs` proporcione la
superficie canónica:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

Renombrar el recorredor, eliminar el límite de profundidad o retirar
los adaptadores públicos hace fallar el anclaje.
`MAX_TRANSITIVE_DEPTH = 32` es el piso predeterminado de prevención de
ciclos — suficiente para todo grafo del mundo real observado en el
corpus.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Exige tanto que `PhaseInputs` exponga los dos nuevos campos
(`transitive_lifecycle_regressions`, `foundation_downgrades`) como que
`run_arch_phase_one_with` los propague hacia `DiagnosticContext`. Sin
esta propagación, los resolvedores rellenan las entradas pero los
emisores de diagnósticos nunca las ven, por lo que las infracciones
solo aflorarían en pruebas unitarias.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Exige que el crate del compilador exponga los dos auxiliares de
`Session` y que `verum_compiler/src/pipeline/ats_v_phase.rs` los
invoque. Esto cierra el modo de fallo «cableado en pruebas unitarias
pero no en compilaciones reales». El anclaje inspecciona
`crates/verum_compiler/src/session.rs` en busca de las declaraciones
`resolve_transitive_lifecycle_regressions` /
`resolve_foundation_downgrades` y `ats_v_phase.rs` en busca de los
sitios de llamada coincidentes más las referencias de los campos
rellenados.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Un pequeño anclaje funcional que construye un registro de tres cogs
(teorema `start` → teorema `A` → hipótesis `B`), invoca
`resolve_transitive_lifecycle_regressions` y exige que se informe
exactamente una cadena de regresión con `intermediate = "A"` y
`terminal = "B"`. La arista directa `start → A` no regresa (ambos son
teoremas); solo infringe la cadena de profundidad 2 a través de `A`
hacia `B`.

Este anclaje es el *anclaje de vivacidad* del resolvedor: fallaría si
el filtro de profundidad `≥2` estuviera invertido, si la prevención de
ciclos fuera excesivamente estricta o si la recursión terminara
incorrectamente.

Estos cuatro anclajes de cierre transitivo forman parte del **total de
53 anclajes** que cubre la superficie de alineación entre lados.
Añadir un nuevo resolvedor en la misma banda (por ejemplo, un futuro
adaptador `CompositionPathDeception`, que también necesitaría
semántica de profundidad `≥2`) requiere componerse sobre
`for_each_transitive_peer` — reimplementar DFS en un archivo aparte no
supera la revisión.

## 8. Integración con el paquete de diagnóstico {#8-diagnostic-bundle-integration}

El agregador de paquetes de auditoría (`verum audit --bundle`) recorre
cada axioma de descarga del núcleo ATS-V y resume el estado de
descarga por cog y por corpus. Tras esta versión, el paquete cubre los
doce intrínsecos canónicos de descarga del núcleo:

- `kernel_arch_capability_discipline`
- `kernel_arch_boundary_check`
- `kernel_arch_composition_check`
- `kernel_arch_lifecycle_check`
- `kernel_arch_foundation_consistency`
- `kernel_arch_anti_pattern_check`
- `kernel_arch_cve_closure`
- `kernel_arch_soundness_v0`
- `kernel_arch_capability_ontology_check` (cierre AT-1)
- `kernel_arch_yoneda_canonical_roster_complete` (cierre AT-3)
- `kernel_arch_theorem_cve_required` (cierre AT-2)
- `kernel_arch_consumes_format_check` (cierre AT-5)

La prueba de anclaje verifica que cada entrada de despacho en la tabla
de intrínsecos del núcleo tenga una declaración `axiom` coincidente en
el lado de Verum, evitando que descargas exclusivas del núcleo se
filtren eludiendo las declaraciones de Verum.

## 9. Referencias cruzadas {#9-cross-reference}

- [Superficie de operacionalización](./operationalisation.md)
- [Modelado adversarial de amenazas — vectores de ataque cerrados](./red-team.md)
- [Resumen del catálogo de antipatrones](./anti-patterns/overview.md)

## 10. Diferencia completa de inventario bidireccional {#10-full-bidirectional-inventory-diff}

Las pruebas de anclaje cubren la *superficie alineada* — tipos y
auxiliares que deben coincidir a través de la frontera núcleo/Verum.
Pero el ecosistema de tipos arquitectónicos también tiene zonas que
residen intencionadamente en un solo lado. Esta sección enumera las
tres zonas.

### 10.1 Zona compartida (47 tipos) — anclada por alineación {#10-1-shared-zone-47-types-alignment-pinned}

Existen tanto declaraciones `pub enum` / `pub struct` (Rust) como
`public type` (Verum); cada variante o campo está anclado por una
prueba en `k_arch_v_alignment.rs`. Cualquier deriva hace fallar la CI
con un diagnóstico concreto.

Los 47 tipos compartidos se enumeran en la §1 anterior, particionados
en las cinco bandas semánticas (capacidad/frontera, ciclo de
vida/fundamento, primitivas CVE, taxonomía de defectos y nivel de
corpus).

### 10.2 Zona exclusiva del núcleo (9 tipos) — atributos internos del analizador {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Estos tipos de Rust existen solo en el lado del núcleo porque son
**representaciones internas de atributos** — el núcleo analiza la
sintaxis en línea `@arch_module(...)` / `@arch_corpus(...)` /
`@framework(...)` HACIA estas estructuras, ejecuta el análisis sobre
ellas y luego las descarta. Nunca aparecen en código Verum escrito por
el usuario; no tienen gemelo `public type` en
`core/architecture/*.vr` porque no hay nada a lo que el usuario deba
hacer referencia.

| Tipo exclusivo del núcleo | Archivo | Rol |
|---|---|---|
| `ArchCorpusAttr`        | `arch.rs`              | Carga útil analizada de `@arch_corpus(...)` |
| `MtacDecisionAttr`      | `arch.rs`              | Carga útil analizada de `@mtac_decision(...)` |
| `BridgeTier`            | `arch.rs`              | Declaración de puente de nivel analizada de `@framework(bridge_tier, ...)` |
| `DeterministicMarker`   | `arch.rs`              | Marcador `@deterministic` |
| `ShapeDelta`            | `arch_anti_pattern.rs` | Diferencia entre la forma declarada y la forma inferida — alimenta AP-025 |
| `ForbiddenCitation`     | `arch_anti_pattern.rs` | Entrada del grafo de citas para infracciones AP-009 / AP-024 |
| `ForbiddenRegisterKind` | `arch_anti_pattern.rs` | Clasificador de mezcla de registros para AP-006 |
| `MtacModality`          | `arch.rs`              | Etiqueta de modalidad interna del analizador (□ / ◇ / etc.) antes de construir `ModalAssertion` |
| `PeerVisit`             | `arch_transitive.rs`   | Estado por paso del recorredor DFS; nunca escapa del recorredor |

**Justificación para no exponerlos.** Cada uno de estos tipos es (a)
un intermedio del analizador que el núcleo acuña a partir del texto
fuente, (b) un estado interno del recorredor que no debe ser
observable desde el código de usuario, o (c) un artefacto de detección
de defectos cuyo tiempo de vida está acotado por una sola invocación de
`arch_phase_one`. Exponerlos obligaría a comprometerse con la
estabilidad del formato de transmisión para un estado transitorio — una
carga de mantenimiento sin valor compensatorio para el usuario.

### 10.3 Zona exclusiva de Verum (37 tipos) — bibliotecas de análisis {#10-3-verum-only-zone-37-types-analysis-libraries}

Estas declaraciones `public type` existen solo en el lado de Verum
porque son **bibliotecas de análisis de la biblioteca estándar**
construidas sobre las primitivas compartidas. Son código puro de
espacio de usuario: un cog que quiera calcular evaluaciones
contrafactuales, auditar el acuerdo de observadores o verificar
testigos de adjunción usa estos tipos sin que el núcleo necesite saber
de ellos.

| Módulo | Tipos exclusivos de Verum | Propósito |
|---|---|---|
| `core.architecture.composition`     | `CompositionResult` | Retorno de dos ramas Ok/Err para `compose_cogs(a, b)` |
| `core.architecture.adjunction`      | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `RefactoringChain`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `AdjunctionWitness`, `Reversibility`, `PreservedCoverage`, `GainedCoverage`, `ChainAnalysis` | Cálculo de adjunción como refactorización según [`adjunctions.md`](./adjunctions.md) |
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Entrada de ontología por cog para el cierre AT-1 |
| `core.architecture.counterfactual`  | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualPair`, `CounterfactualReport`, `ArchEvolution` | Razonamiento modal-contrafactual según [`counterfactual.md`](./counterfactual.md) |
| `core.architecture.mtac`            | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass` | Cálculo arquitectónico modal-temporal según [`mtac.md`](./mtac.md) |
| `core.architecture.parse`           | `ArchParseError` | Espejo de cinco ramas en el lado de Verum de los errores de análisis del núcleo (el núcleo devuelve su propio tipo de error interno; este republica una superficie estable para los consumidores) |
| `core.architecture.phase`           | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` | Resultados de fase por cog y por corpus emitidos por `arch_phase_one` |
| `core.architecture.yoneda`          | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` | Comprobación cruzada de observadores al estilo Yoneda según [`audit-protocol.md`](./audit-protocol.md) |

**Justificación para no anclarlos.** Cada uno de estos tipos opera
**aguas abajo** de la frontera del núcleo. El núcleo emite un valor de
zona compartida (un `Shape`, un `ArchitecturalDefect`, un
`AntiPatternViolation`); los tipos exclusivos de Verum ingieren ese
valor y producen artefactos analíticos de mayor nivel (series métricas
contrafactuales, cadenas de testigos de adjunción, veredictos de
acuerdo de observadores). Añadir un gemelo en el lado del núcleo
crearía una dependencia circular: la biblioteca de análisis tendría que
vivir en el núcleo y el núcleo perdería su separación entre núcleo y
espacio de usuario.

La disciplina de anclaje sigue aplicando *transitivamente*: cada tipo
exclusivo de Verum que consume un valor de zona compartida se comprueba
en tiempo de verificación de tipos frente al conjunto de variantes de
ese valor compartido. Si el núcleo añade una nueva variante de
`Lifecycle`, las ramas `match` del tipo Verum
`counterfactual.ArchEvolution` se rompen hasta que la manejan — la
comprobación de exhaustividad exige la detección de deriva sin
necesidad de un anclaje explícito.

### 10.4 Cómo leer el inventario {#10-4-reading-the-inventory}

Para auditar la salud de alineación de un concepto dado (p. ej., «¿está
`ResourceTag` debidamente sincronizado?»):

1. Busque el tipo en las subtablas de la §1 para confirmar que está en
   la zona compartida con N variantes ancladas.
2. Abra `crates/verum_kernel/tests/k_arch_v_alignment.rs` y busque una
   prueba `pin_<name>_variants_aligned`. Si está presente, la
   alineación de variantes está exigida.
3. Si no existe un anclaje específico, el tipo está cubierto por los
   anclajes de cobertura universal (`pin_universal_arch_module_coverage_in_core`,
   `pin_mod_re_exports_full_surface`) — el anclaje de reexportación de
   `mod.vr` fallará si la superficie pública deriva.

Para auditar una biblioteca de análisis exclusiva de Verum (p. ej.,
`core.architecture.mtac.ModalAssertion`):

1. Abra el archivo de biblioteca de análisis correspondiente bajo
   `core/architecture/`.
2. Confirme que el archivo está incluido en la nómina
   `pin_<module>_module_present` en la banda 3 de la §2.
3. Confirme que el anclaje de presencia de auxiliares
   (`pin_<helper>_helpers_present` para `counterfactual` /
   `adjunction` / `yoneda`) cubre los auxiliares exportados por el
   cog.
