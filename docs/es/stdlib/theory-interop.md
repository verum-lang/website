---
sidebar_position: 3
title: interoperabilidad de teorías
description: Registro de teorías, traducción mediante extensión de Kan, auditoría de coherencia de descenso, protocolo de intercambio JSON-RPC, coordenadas MSFS, clausura de congruencia de Nieuwenhuis-Oliveras y puentes de Morita entre marcos.
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en los 5 submódulos de core-tests/theory_interop: bridges es complete (donde oc_dc_bridge cuenta con su propia suite parcial), y core, protocol, congruence_closure, coord y coord_ordinal cuentan con cobertura partial; la paridad AOT nativa y las suites MsfsCoord/MsfsTheoremCoord se siguen por separado."
locale: "es"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/es/docs/stdlib/theory-interop"
---

# `core.theory_interop` — primitivas de intercambio de teorías {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` organiza, traduce y audita **teorías representadas
formalmente** como objetos en un ∞-topos. Está destinado a infraestructura de
pruebas y herramientas externas (puentes con demostradores de teoremas,
complementos de IDE y traductores asistidos por LLM) que intercambian o comparan
teorías formales entre sistemas.

- **Capa de anillos:** Anillo 5 (`domain`) en `core/rings.toml`; el submódulo
  ligero en dependencias `core.theory_interop.coord` reside más abajo en el
  **Anillo 3 (`runtime`)** para que `core.math.frameworks.registry` y las
  herramientas de auditoría puedan resolver coordenadas sin arrastrar toda la
  capa de ∞-topos ni JSON-RPC.
- **Ruta de importación:** `core.theory_interop` (submódulos `core`,
  `protocol`, `coord`, `congruence_closure` y `bridges`).

:::caution{title="Audiencia"}
Si está escribiendo código de aplicación ordinario no necesita este módulo.
Si está construyendo herramientas de verificación, puentes con asistentes de
demostración o servicios automatizados de comparación de teorías sobre Verum,
siga leyendo.
:::

## Disposición de módulos {#module-layout}

| Submódulo | Anillo | Operaciones |
| --- | --- | --- |
| `core.theory_interop.core` | Anillo 5 | Cargar teorías, traducir afirmaciones (manual o asistido por oráculo), comprobar coherencia de descenso, auditar grafos de dependencias y clasificar veredictos |
| `core.theory_interop.protocol` | Anillo 5 | Tipos de cable JSON-RPC 2.0, analizadores de parámetros tipados, servidor con estado y despachador de métodos |
| `core.theory_interop.coord` | Anillo 3 | Clasificación de veredictos de obstrucción (`TranslationVerdict`), álgebra de `Ordinal` numerables y coordenadas MSFS `(framework, ν, τ)` |
| `core.theory_interop.congruence_closure` | Anillo 5 | Clausura de congruencia de Nieuwenhuis–Oliveras sobre DAGs finitos de términos cerrados |
| `core.theory_interop.bridges` | Anillo 5 | Registro de puentes de Morita entre marcos (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) y marcadores direccionales de traducción |

## Pila de arquitectura {#architecture-stack}

`core.theory_interop` es la **capa de aplicación** por encima de los fundamentos
matemáticos bajo [`core.math`](/es/docs/stdlib/math). Otros consumidores de
`core.math` —verificación, metateoremas de solidez del núcleo y lógica de
separación— no pagan el costo de importación de un servidor JSON-RPC ni de un
registro de puentes.

```text
Capa de aplicación theory-interop (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — servidor JSON-RPC (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Anillo 3)
 ├── congruence_closure.vr — clausura de congruencia de términos cerrados de Nieuwenhuis-Oliveras
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, registro MoritaBridgePair
        │
        ▼
Fundamento matemático (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, propagación de estados
 ├── infinity_topos.vr  — ∞-topos, descenso, violaciones de coherencia
 ├── kan_extension.vr  — Lan/Ran, categorías coma, obstrucción
 ├── quantum_logic.vr  — estados epistémicos cuánticos, matrices de densidad
 ├── giry.vr            — mónada de Giry, LlmOracle, sample_above
 ├── cohesive.vr        — modalidades cohesivas (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, extensión cognitiva
 └── hott.vr            — HoTT cúbica, tipos de camino, equivalencias
```

## Cómo elegir un submódulo de interoperabilidad de teorías {#choosing-a-theory-interop-submodule}

| Necesidad | Usar | Superficie principal |
| --- | --- | --- |
| Cargar grafos de afirmaciones, ejecutar traducciones manuales o asistidas por oráculo, comprobar coherencia de descenso y auditar ciclos/enlaces colgantes | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Exponer el registro de teorías, traducciones, auditorías y comprobaciones de coherencia sobre una frontera estricta JSON-RPC 2.0 | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Resolver coordenadas MSFS `(framework, ν, τ)`, comparar ordinales numerables o clasificar veredictos de obstrucción en el Anillo 3 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Decidir la igualdad de términos cerrados sobre DAGs finitos con terminación garantizada | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Inspeccionar registros de puentes bidireccionales de Morita (`OC ↔ DC`, `OWL 2 ↔ HTT`) o ejecutar decisiones constructivas de calibre (*gauge*) | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Usar las primitivas matemáticas subyacentes o la descarga independiente de pruebas del núcleo sin JSON-RPC ni puentes | [`core.math`](/es/docs/stdlib/math), [`core.proof`](/es/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Inicio rápido {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Operaciones básicas (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Registro y carga de teorías {#registry-and-theory-loading}

`new_registry()` devuelve un `TheoryRegistry` vacío. `list_theories(&registry)`
devuelve los nombres registrados en orden de carga. `find_theory(&registry, &name)`
devuelve `Maybe<&LoadedTheory>`. `load_theory(&mut registry, theory)` devuelve
`Maybe.None` para un nombre vacío o duplicado sin consumir un manejador; cada
teoría aceptada recibe el siguiente manejador entero secuencial empezando en `1`.

`Theory.new(name)` crea un grafo de afirmaciones con nombre vacío.
`add_claim(claim)` acepta cada identificador de afirmación no vacío una vez en
orden de inserción (lo que define los índices enteros usados en los mapeos de
afirmaciones). `add_dependency(source, target)` registra una arista de
prerrequisito desde una afirmación conocida, rechazando destinos vacíos y
aristas duplicadas mientras retiene destinos ausentes para que el auditor pueda
informarlos como referencias colgantes.

| Tipo / Función | Firma | Semántica |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | Registro en memoria de teorías cargadas y traducciones registradas |
| `new_registry` | `fn() -> TheoryRegistry` | Crea un registro vacío (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Métodos: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Registra un nombre de teoría único y no vacío |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Toma prestada una entrada de teoría registrada por nombre |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Nombres registrados en orden de admisión |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `true` si y solo si existe un registro de traducción para `(source, target)` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Valida y registra (o reemplaza atómicamente) un mapeo de afirmaciones; los mapeos inválidos preservan cualquier registro previo |

### Traducción y mapeo asistido por oráculo {#translation-and-oracle-assisted-mapping}

Cada afirmación destino recibe una ranura en `TranslationResult`.
`optimistic_rank(index)` devuelve el rango de estado de origen más fuerte
asignado a ese destino, y `conservative_rank(index)` devuelve el más débil
(ambos devuelven `Maybe.None` para destinos sin mapear o índices fuera de rango).
`target_count()` cuenta todas las afirmaciones destino, incluidas las no
mapeadas.

Para cada destino mapeado, la obstrucción local es
`min(|conservative - original| / max(original, 1), 1.0)`. Cada destino no
mapeado aporta `1.0`. `quality()` equivale a `1.0 - average_obstruction()`, y una
teoría destino vacía tiene calidad `1.0`.

| Tipo / Función | Firma | Semántica |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Correspondencia almacenada entre dos teorías con nombre |
| `TranslationResult` | Métodos: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Cotas de estado por destino y estadísticas agregadas de obstrucción |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Evalúa una función parcial de pares `(source_idx, target_idx)`; devuelve `Maybe.None` ante índices fuente repetidos o fuera de rango |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Consulta `sample_above(oracle, &ctx, confidence)` para cada afirmación fuente usando un `ContextEmbedding` derivado del ID de la afirmación, resuelve los IDs destino coincidentes, omite entradas fuera de vocabulario o de baja confianza y delega en `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Clasifica `result.average_obstruction()` mediante `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` para todo veredicto distinto de `TranslationVerdict.Untranslatable` |

### Comprobación de coherencia {#coherence-checking}

`check_coherence(&registry, &pairs)` inspecciona las traducciones registradas
para los pares ordenados de nombres de teoría suministrados. Los registros
ausentes producen violaciones; para pares componibles comprueba que las
afirmaciones mapeadas continúen hacia la teoría siguiente y compara las
traducciones directas frente a las traducciones compuestas y sus desviaciones.

`CoherenceResult` implementa `Display` y `Debug` (`Eq` se omite
intencionadamente porque `Obstruction` transporta una
`List<CoherenceViolation>`).

| Tipo / Función | Firma | Semántica |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Métodos: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Comprobación de coherencia de descenso sobre traducciones registradas |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` para `Coherent`, `false` para `Obstruction` (incluso si `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Devuelve `global_quality` cuando es `Coherent`, o `max(0.0, 1.0 - severity)` cuando es `Obstruction` |

### Auditoría de dependencias (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` propaga los estados a través del grafo de
afirmaciones (degradando las afirmaciones cuyos prerrequisitos tienen estados más
débiles) y recorre el grafo iterativamente para detectar ciclos y referencias
colgantes. La salud se calcula como `1.0 - min(total_issues / claim_count, 1.0)`
(o `1.0` cuando `claim_count == 0`). `audit_meta()` audita la metateoría
integrada de tres afirmaciones `T_meta`.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

Métodos descriptores de acceso en `AuditResult` (cuyos campos son privados al módulo): `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int` y `health(&self) -> Float`.

Teoremas formales internos demostrados (`@verify(formal)`, `proof by auto`,
privados al módulo en `core.theory_interop.core`): `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds` y `zero_obstruction_exact`.

## Protocolo de cable JSON-RPC (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Tipos de sobre y ayudantes de respuesta {#envelope-types-and-response-helpers}

| Tipo / Función | Firma / Campos | Semántica |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(campos privados)* | Constructor `JsonRpcRequest.new(id, method, params)`; `id = -1` marca notificaciones |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(campos privados)* | Descriptores de acceso `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; exactamente uno de `result` o `error` está poblado |
| `JsonRpcError` | `{ code: Int, message: Text }` *(campos privados)* | Implementa `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Constructor conveniente que asigna `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` si y solo si `resp.result` es `Maybe.Some(_)` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` si y solo si `resp.error` es `Maybe.Some(_)` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Devuelve el código numérico de error, o `0` cuando no hay error |

### Registros de parámetros tipados y analizadores {#typed-parameter-records-and-parsers}

Los decodificadores de parámetros analizan un documento JSON completo mediante
análisis JSON estricto (`core.encoding.json.parse_strict`) y rechazan claves de
objeto duplicadas, campos desconocidos dentro de los cuerpos de teoría o
identificadores vacíos. Un `body` de carga o un arreglo de pares
(`map` / `pairs`) puede pasarse directamente como JSON o anidado como cadena
codificada en JSON.

| Registro | Campos | Función analizadora |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(campo privado)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — espera `name` y `body` (`claims` y/o `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(campos privados)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — espera `source`, `target` y `map` opcional |
| `AuditParams` | `{ theory_name: Text }` *(campo privado)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — espera `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(campo privado)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — espera `pairs` |

Cada objeto de afirmación en `body.claims` debe llevar exactamente cuatro
campos: `id`, `claim_type` (nombre de variante de `ClaimType`), `content` y
`status` (nombre de variante de `EpistemicStatus`).

### Catálogo de servidor y métodos {#server-and-method-catalogue}

`new_server()` devuelve un `TheoryInteropServer` vacío.
`handle_request(&mut server, req)` (envuelta por `serve_request`, que se
reexporta en la raíz del paraguas `core.theory_interop`) despacha una
solicitud y devuelve su respuesta.

| Método | Parámetros | Resultado JSON exitoso |
| --- | --- | --- |
| `theory/list` | Objeto JSON (`{}`) | Arreglo de nombres de teorías registradas en orden de carga |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, conteos (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) y `health` (audita una instantánea en propiedad) |
| `claim/translate` | `source`, `target`, `map` opcional | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` o `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | Objeto JSON (`{}`) | Resultado de auditoría de la metateoría integrada `T_meta` |

**Códigos de error devueltos por el despachador:**

| Código | Significado |
| --- | --- |
| `-32601` | Método desconocido |
| `-32602` | Parámetros inválidos o malformados, nombre de teoría duplicado o mapeo de afirmación fuera de rango |
| `1001` | Teoría con nombre no encontrada en el registro |
| `1002` | El par de teorías solicitado no tiene traducción registrada durante `theory/coherence` |

Ejemplo de carga útil de parámetros `theory/load`:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Puentes entre marcos (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` registra paquetes de marcadores de traducción
dirigidos como entradas unificadas `MoritaBridgePair` auditadas por
`verum audit --bridge-discharge`.

| Elemento | Firma / Valor | Semántica |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Registro de metadatos para un par de puente bidireccional |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` si y solo si `pair.verdict` es `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Delega en `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` si y solo si `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `axiom` `@framework(diakrisis, ...)` | Afirmación genérica de solidez que afirma emparejamiento equilibrado e ida y vuelta admisible |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, `1` / `1` marcadores | Par de Morita AC/OC registrado |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, `31` / `31` marcadores | Par de Morita OWL 2 ↔ HTT registrado para el fragmento decidible DL |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Devuelve `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` y `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

El puente directo (`owl2_to_htt.vr`) asigna operadores de semántica directa de
OWL 2 (`core.math.frameworks.owl2_fs`) a imágenes categóricas de HTT de Lurie
(prehaces, monomorfismos, pares adjuntos, límites/colímites y funtores
enriquecidos), y el puente inverso (`htt_to_owl2.vr`) asigna esas imágenes HTT
de vuelta a preimágenes OWL 2 para el fragmento decidible DL. Ambos puentes declaran **31 axiomas públicos
emparejados de traducción** que coinciden con `MORITA_PAIR_OWL2_HTT`
(`forward_markers: 31`, `inverse_markers: 31`) en seis niveles: 5 axiomas de
clase, 6 axiomas de propiedad de objeto, 8 axiomas de indicador característico,
7 axiomas de expresión de clase, 2 axiomas de individuo y 3 axiomas de propiedad
de datos (`DataProperty`, `DataSomeValuesFrom` y `DataAllValuesFrom`).

Cada axioma tanto en `owl2_to_htt.vr` como en `htt_to_owl2.vr` está
parametrizado por testigos sobre el protocolo `Interpretation` de OWL 2 y
expresiones fuente, con cláusulas `ensures` no vacuas condicionadas por
`Interpretation`.

:::note{title="Alcance del fragmento OWL 2 ↔ HTT"}
La equivalencia de Morita es fiel para el fragmento de semántica directa OWL 2
DL sin inyectar una suposición de mundo cerrado; los objetos HTT superiores
fuera del fragmento decidible DL solo se aproximan.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

Opera sobre `Articulation` y `Enactment` de `core.action`:

| Elemento | Tipo / Firma | Semántica |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Adjunto izquierdo `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Adjunto derecho `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Representante canónico identidad en el fragmento actual |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Testigo constructivo de equivalencia/separación |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Compara articulaciones canonizadas constructivamente |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Clasificación operacional de decidibilidad |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Actualmente devuelve `GaugeVerdict.SemiDecidable` de forma conservadora para cada par |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Registros testigo | Testigos estructurados para los axiomas del capítulo 16 de Diakrisis (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## Coordenadas MSFS y álgebra ordinal (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` codifica ordinales numerables de la forma `ω · n + k` por debajo de
`ε_0` usando `{ public omega_coefficient: Int, public finite_offset: Int }`, ordenados
lexicográficamente. Ambos componentes deben ser no negativos; los constructores
conservan las entradas `Int` sin procesar para diagnósticos, mientras que los pares
negativos inválidos no tienen orden ordinal ni etiqueta válida.

| Función | Firma | Semántica |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Ordinal finito `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Orden estricto lexicográfico (`omega_coefficient` y luego `finite_offset`); `false` si cualquiera de los operandos tiene un componente negativo |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Igualdad estructural componente a componente (incluidos los pares inválidos) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Máximo lexicográfico; propaga un operando inválido si un lado es inválido |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `true` si y solo si `o` es válido y `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `true` si y solo si `o` es válido y `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Renderiza `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"`, etc., o `"invalid"` cuando cualquiera de los componentes es negativo |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` y `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Las declaraciones de coordenadas distinguen la procedencia de la etiqueta `(ν, τ)`
de un marco (`tau == true` para intensional, `false` para extensional) en lugar de
fabricar una etiqueta de respaldo para marcos desconocidos:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — una etiqueta de
  coordenada `(ν, τ)` válida.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — empareja el nombre de
  un marco con su procedencia (`msfs_coord(framework, ordinal, tau)` construye una
  entrada `MsfsCoordOrigin.Supplied`; `coord_of(articulation)` busca el marco de la
  articulación en el catálogo integrado).
- Accesores: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (devuelve `Maybe.None` para
  `Unregistered`, `MetaClassifier` o ordinales negativos inválidos
  suministrados), `coord_as_text(c) -> Text` y `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` preserva el mismo `MsfsCoord`
  (verificado por `auto_induced_epsilon_coord_preserves(c)`).

| Marco | Origen / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (etiqueta no aplicable) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | extensional (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | extensional (`false`) |
| `owl2_fs` | `Catalogue(1)` | intensional (`true`) |
| `petz_classification` | `Catalogue(2)` | extensional (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | intensional (`true`) |
| `lurie_htt` | `Catalogue(ω)` | intensional (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | extensional (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | intensional (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | intensional (`true`) |
| Cualquier otro nombre de marco | `Unregistered` (`coord_label` devuelve `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
agrega las dependencias multimarco de un teorema mediante
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` y las renderiza
mediante `theorem_coord_as_text(t)`:

- `dependency_coords(t) -> List<MsfsCoord>` devuelve las coordenadas de entrada
  en orden (incluidas repeticiones y procedencia).
- `dependency_label(t) -> Maybe<MsfsLabel>` devuelve `Maybe.Some` con el máximo
  ordinal (`ord_max`) y la conjunción de `tau` sobre todas las entradas cuando
  `coords` no es vacía y cada dependencia tiene un `coord_label` válido; las
  entradas vacías o cualquier dependencia sin etiqueta o inválida producen
  `Maybe.None`. Este pliegue calcula una cota superior de dependencia y nunca
  establece un mínimo de juicio (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`,
`Untranslatable`; implementa `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`,
`Debug`) clasifica una puntuación de obstrucción mediante
`verdict_of(obstruction: Float)`. `verdict_as_text` renderiza etiquetas en
minúsculas (`"morita"`, `"strong"`, `"moderate"`, `"weak"`,
`"untranslatable"`), y `verdict_admits` devuelve `true` para toda variante
excepto `Untranslatable`.

| Obstrucción | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Clausura de congruencia (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` implementa el procedimiento de clausura
de congruencia sobre términos cerrados de **Nieuwenhuis–Oliveras** sobre
`core.collections.union_find.UnionFindInt`. La compleción de Knuth–Bendix se
evita intencionadamente porque puede divergir; la clausura de congruencia por
tabla de firmas sobre un DAG finito de términos cerrados siempre termina en a
lo sumo `O(|terms|)` rondas (cada ronda aplica hash a firmas de términos no
constantes `"symbol|c0,c1,..."` en
`O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### Referencia de API {#api-reference}

| Tipo / Función | Firma / Campos | Semántica |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(campos privados)* | Nodo en un DAG de términos cerrados indexado por enteros (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Construye un término y almacena en caché `arity` |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` si y solo si `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Igualdad sintáctica previa a la clausura sobre `symbol`, `arity` y `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(campos privados)* | Igualdad de entrada `lhs ≡ rhs` sobre IDs de término |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Construye una ecuación |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(campos privados)* | Universo completo finito de términos y ecuaciones a cerrar |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Construye un conjunto de ecuaciones |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(campos privados)* | Clases de equivalencia finales y conteo de iteraciones hasta el punto fijo |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Inicializa `UnionFindInt` con `eqs.equations` e itera fusiones en la tabla de firmas hasta el punto fijo |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | ID representante canónico de la clase de equivalencia de `t_id` |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `true` si y solo si `t1_id` y `t2_id` comparten representante |

Axiomas de frontera confiable `@framework(diakrisis, ...)` en
`congruence_closure.vr`: `congruence_close_terminates`,
`congruence_close_sound`, `congruence_close_complete` y
`gauge_decidability_via_congruence_closure`.

### Ejemplo: derivar `f(a) ≡ f(b)` a partir de `a ≡ b` {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) cubre `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta` y los ayudantes de veredicto |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) cubre los analizadores de parámetros JSON-RPC 2.0, los seis métodos del servidor y las rutas de error `-32601`/`-32602`/`1001`/`1002` |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) cubre los constructores de `Term`, la igualdad sintáctica, la propagación de congruencia de Nieuwenhuis–Oliveras y la convergencia al punto fijo |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) y `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) pasan bajo el intérprete; las suites de `MsfsCoord` / `MsfsTheoremCoord` se siguen por separado |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) cubre `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` y `registered_morita_pairs()`, y [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) cubre `translate`, `inverse`, `canonicalize` y `decide_gauge_on_fragment`; `htt_to_owl2` es fiel en el fragmento decidible DL con 31 marcadores inversos parametrizados por testigos emparejados 1 a 1 con `owl2_to_htt` |

## Véase también {#see-also}

- **[Stdlib → math](/es/docs/stdlib/math)** — las construcciones subyacentes de ∞-topos, extensión de Kan, epistémicas y de Giry.
- **[Stdlib → action](/es/docs/stdlib/action)** — tipos `Articulation` y `Enactment` consumidos por `oc_dc_bridge` y `coord`.
- **[Stdlib → proof](/es/docs/stdlib/proof)** — certificados de prueba para teoremas traducidos.
- **[Verificación → proofs](/es/docs/verification/proofs)** — cómo afloran los teoremas traducidos como declaraciones `theorem` de Verum.
- **[Verificación → MSFS coord](/es/docs/verification/msfs-coord)** — auditorías operacionales de consistencia de coordenadas.
- **[Verificación → OWL 2](/es/docs/verification/owl2)** — el lado OWL 2 del puente `owl2_to_htt`.
- **[Verificación → framework axioms](/es/docs/verification/framework-axioms)** — auditoría de fronteras `@framework` y `@framework_translate`.
- **[Verificación → actic-dual](/es/docs/verification/actic-dual)** — la dualidad AC/OC realizada por `oc_dc_bridge`.
- **[Recetario → razonamiento OWL 2](/es/docs/cookbook/owl2-reasoning)** — ejemplo de razonamiento de ontologías de extremo a extremo.
