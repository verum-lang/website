---
sidebar_position: 3
title: interoperabilidad de teorías
description: Registro de teorías, traducción, auditoría de coherencia y protocolo de intercambio JSON-RPC.
status: partial
locale: "es"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/es/docs/stdlib/theory-interop"
---

# `core.theory_interop` — primitivas de intercambio de teorías {#core-theoryinterop-theory-interchange-primitives}

Un módulo de la biblioteca estándar orientado a la investigación que organiza,
traduce y audita **teorías representadas formalmente** como objetos en un
∞-topos. Está destinado a infraestructura de pruebas y herramientas externas que
necesiten intercambiar o comparar teorías entre herramientas (puentes con
demostradores de teoremas, complementos de IDE, traductores impulsados por LLM).

:::note{title="Ruta canónica del módulo"}
Importe las API de interoperabilidad de teorías desde `core.theory_interop` (o
sus submódulos `core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure` y `bridges`).
:::

:::caution{title="Audiencia"}
Si está escribiendo código de aplicación, no necesita este módulo.
Si está construyendo un demostrador de teoremas sobre Verum o integrando
razonadores automáticos externos, siga leyendo.
:::

## Estructura del módulo {#module-layout}

| Módulo | Operaciones |
|---|---|
| `core` | Cargar teorías, traducir afirmaciones, comprobar coherencia y auditar dependencias |
| `protocol` | Despachar solicitudes y codificar resultados JSON |
| `coord` | Resolver marcos publicados a coordenadas |
| `congruence_closure` | Decidir la igualdad entre términos con símbolos de función no interpretados |
| `bridges` | Traducir entre representaciones de teorías admitidas |

## Pila de arquitectura {#architecture-stack}

`core.theory_interop` es la **capa de aplicación** de una pila matemática mucho
mayor bajo [`math`](/es/docs/stdlib/math). El llamador obtiene una API de una
sola línea; la teoría de categorías permanece fuera del sitio de llamada.

La separación es deliberada. `core/math/` es el hogar canónico de las
primitivas matemáticas y es reutilizable desde cualquier lugar; este módulo es
la superficie estrecha orientada al usuario para la interoperabilidad de
teorías. Otras partes construidas sobre `core/math/` —verificación,
metateoremas de solidez del núcleo, lógica de separación— no pagan el coste de
importar un servidor JSON-RPC ni un registro de puentes.

```
Capa de aplicación de interoperabilidad de teorías (este módulo)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — servidor JSON-RPC (theory/list, claim/translate, …)
        │
        ▼
Fundamento matemático (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory y cobertura finita de afirmaciones
 ├── infinity_topos.vr  — ∞-topos, descenso, violaciones de coherencia
 ├── kan_extension.vr   — Lan/Ran, categorías coma, obstrucción
 ├── quantum_logic.vr   — estados epistémicos cuánticos, matrices de densidad
 ├── giry.vr            — mónada de Giry, oráculo LLM
 ├── cohesive.vr        — modalidades cohesivas (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — convolución de Day ⊗, extensión cognitiva
 └── hott.vr            — HoTT cúbica, tipos de camino, equivalencias
```

## Inicio rápido {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Tipos principales {#core-types}

### Registro {#registry}

`new_registry()` devuelve un registro vacío. `list_theories(&registry)`
devuelve los nombres en orden de carga. `find_theory(&registry, &name)`
devuelve una entrada prestada cuando ese nombre está presente. `load_theory`
devuelve `None` para un nombre vacío o ya registrado. La siguiente carga
correcta recibe el siguiente identificador (*handle*).

### `LoadedTheory` {#loadedtheory}

`handle()` identifica la entrada. `claim_count()` cuenta los enunciados y
`dependency_count()` cuenta las aristas dirigidas individuales. `snapshot()`
devuelve un grafo en propiedad para operaciones como la propagación de estados.

### Carga {#loading}

`Theory.new(name)` crea un grafo de afirmaciones con nombre vacío.
`add_claim(claim)` acepta cada identificador de afirmación no vacío una sola
vez. Los identificadores conservan su orden de inserción, lo que define los
índices utilizados en una correspondencia de afirmaciones. `add_dependency(source,
target)` registra una arista desde una afirmación conocida hacia un
prerrequisito. Rechaza destinos vacíos y aristas duplicadas. Conserva un destino
faltante para el auditor.

## Traducción {#translation}

### `TranslationResult` {#translationresult}

Cada destino tiene un lugar en el resultado. `optimistic_rank(index)` devuelve
el estado más fuerte entre las afirmaciones asignadas allí.
`conservative_rank(index)` devuelve el más débil. Ambos devuelven `None` si el
destino no tiene contribución o el índice está fuera de rango.
`target_count()` incluye los destinos no asignados.

Para un destino asignado, la obstrucción es la distancia absoluta entre los
rangos de estado conservador y original, dividida por el mayor entre uno y el
rango original, acotada en uno. Un destino no asignado aporta uno. `quality()`
equivale a uno menos la obstrucción media. Un destino vacío tiene calidad uno.

### Operaciones {#operations}

`translate(&source, &target, &mapping)` devuelve `Some(result)` para una función
parcial válida. Cada par conecta un índice de origen con un índice de destino.
Varios orígenes pueden asignarse a un mismo destino. Un origen repetido o un
índice fuera de rango devuelve `None`.

`registry.translate_claims(&source_name, &target_name, &mapping)` también
registra la correspondencia para comprobaciones de coherencia. Una llamada
correcta reemplaza la correspondencia anterior para ese par ordenado. Una
correspondencia no válida deja disponible el registro previo.

## Coherencia {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` informa el veredicto. `coherence_quality(&result)`
informa la calidad global. Un resultado obstruido también expone
`violation_count()` y `obstruction_severity()`.

### Operaciones {#operations-1}

`check_coherence(&registry, &pairs)` examina las traducciones registradas para
los pares ordenados de nombres de teorías proporcionados. Los registros
faltantes producen violaciones. Para un par componible, comprueba que las
afirmaciones asignadas puedan continuar hacia la teoría siguiente. Cuando existe
una traducción directa, compara los destinos reales de las afirmaciones y la
desviación entre las traducciones directa y compuesta.

## Auditoría {#auditing}

`audit_theory(&mut theory)` propaga los estados a través del grafo de
afirmaciones. Una afirmación con un prerrequisito más débil puede degradarse.
El resultado informa el número de cambios de estado, los ciclos de dependencias y
las referencias colgantes detectados, así como el recuento de afirmaciones y
aristas. La operación RPC audita una instantánea en propiedad. `audit_meta()`
audita el grafo integrado de tres afirmaciones.

## Protocolo JSON-RPC (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### Tipos de sobre {#envelope-types}

Construya una solicitud con `JsonRpcRequest.new(id, method, params)`. El ID es
un entero y los parámetros son texto de objeto JSON. La respuesta conserva el
ID. Las respuestas correctas llevan texto JSON en `result()`. En caso de fallo,
`error_code(&response)` devuelve el código numérico.

### Registros de parámetros tipados {#typed-parameter-records}

El decodificador lee un documento JSON completo y rechaza claves de objeto
decodificadas duplicadas. Un cuerpo de carga contiene los arreglos opcionales
`claims` y `dependencies`. Una afirmación suministra su `id` único,
`claim_type`, texto `content` y `status` usando los nombres de variantes de
`core.math.epistemic`. Cada dependencia es un par de identificadores de
afirmación. Un mapa de traducción contiene pares de índices enteros. Una
solicitud de coherencia contiene pares de nombres de teorías. Un cuerpo o un
arreglo de pares también puede suministrarse como una cadena codificada en JSON.

### Servidor {#server}

`new_server()` devuelve un servidor vacío. `handle_request(&mut server, request)`
(también reexportada en la raíz paraguas como `serve_request`)
consume una solicitud y devuelve su respuesta. Una afirmación, correspondencia
o dependencia malformada produce el error `-32602` antes de que el servidor
publique el nuevo estado. Cargar un nombre existente también es un error. Una
teoría desconocida produce `1001`. Una solicitud de coherencia sin una
traducción registrada produce `1002`. Los métodos desconocidos producen `-32601`.

### Catálogo de métodos {#method-catalogue}

| Método | Parámetros | Resultado |
|---|---|---|
| `theory/list` | Objeto | Nombres de teorías registrados en orden de carga |
| `theory/load` | `name`, `body` | Nombre registrado e identificador (*handle*) |
| `theory/audit` | `theory` | Recuentos, cambios de estado, recuento de ciclos y referencias colgantes, salud |
| `claim/translate` | `source`, `target`, `map` opcional | Recuentos de extensión, obstrucción media y máxima, calidad |
| `theory/coherence` | `pairs` | Veredicto de coherencia y calidad global o severidad |
| `meta/audit` | Objeto | Resultado de auditoría integrado |

## Ejemplo {#example}

Una solicitud de carga puede transportar un objeto JSON ordinario como cuerpo.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Puentes entre marcos (`bridges/`) {#cross-framework-bridges-bridges}

Traducciones concretas entre marcos externos con nombre. Cada puente es un
artefacto fundamental registrado con marcadores `@framework(...)` y auditado
mediante `verum audit --bridge-discharge`.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — par de Morita {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

El **par equivalente de Morita** OWL 2 Direct Semantics ↔ Higher Topos Theory.
El puente directo (`owl2_to_htt.vr`) asigna cada operador de OWL 2 a su imagen
categórica en HTT (prehaces / monomorfismos / pares adjuntos / categorías de
funtores); el puente inverso (`htt_to_owl2.vr`) asigna cada imagen HTT de vuelta
a su preimagen en OWL 2. **31 marcadores en cada dirección**, emparejados 1 a 1.

**Entrada única de registro.** El par se registra en `bridges/mod.vr` como
`MORITA_PAIR_OWL2_HTT`, consumiendo el registro unificado `MoritaBridgePair`
que captura cada par de puentes que Verum incluye. No hay ningún clasificador
`Fidelity` por puente ni módulo de ida y vuelta por puente: la enumeración
canónica `TranslationVerdict` de `core.theory_interop.coord` clasifica cada par
de manera uniforme, y un único axioma `bridge_round_trip_property` respalda la
afirmación de solidez de cada par.

**Afirmación de solidez.** Traducción fiel según W3C OWL 2 Direct Semantics
§5.6: no se inyecta silenciosamente ninguna suposición de mundo cerrado. La
equivalencia de Morita queda estructuralmente comprometida mediante el
emparejamiento unificado de marcadores y el único axioma
`bridge_round_trip_property` que respalda cada par registrado.

**Referencias cruzadas:**

- [Verificación → integración con OWL 2](/es/docs/verification/owl2)
  — la pila completa de OWL 2.
- [Recetario → razonamiento OWL 2](/es/docs/cookbook/owl2-reasoning)
  — demostración de extremo a extremo al estilo Pizza.
- [Paquete de marco `owl2_fs`](/es/docs/verification/framework-axioms)
  — el inventario de axiomas de marco.

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

El puente opera sobre los registros `Articulation` y `Enactment` de
`core.action`. `translate(articulation)` crea un *enactment* que contiene la
articulación proporcionada. `inverse(enactment)` devuelve esa articulación
almacenada, conservando su marco, cita y linaje.

`canonicalize(articulation)` devuelve su entrada. `decide_gauge_on_fragment`
compara articulaciones canonicalizadas y devuelve una `GaugeDecision`
constructiva (`Equivalent { canonical_rep }` o
`Distinct { left_normal, right_normal }`). El predicado de calibración
`gauge_verdict_for(&left, &right)` acepta dos articulaciones y devuelve
`GaugeVerdict.SemiDecidable` para cada par. El módulo también define los
registros testigo `RoundTripCertificate`, `Sigma1Certificate` y
`UndecidabilityReduction`, junto con los axiomas del marco Diakrisis sobre estos
tipos. `bridges/mod.vr` registra tanto `MORITA_PAIR_OC_DC` como
`MORITA_PAIR_OWL2_HTT` en `registered_morita_pairs()`.

---

## Coordenada MSFS (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)` devuelve un `MsfsCoord` que contiene el nombre de su
marco, un ordinal ν y el booleano τ. Un τ verdadero se representa como
intensional y un τ falso se representa como extensional. El nombre del marco
determina la coordenada. Dos articulaciones con el mismo marco y distintas citas
tienen la misma coordenada.

| Marco | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | extensional |
| `petz_classification` | 2 | extensional |
| `arnold_catastrophe` | 2 | intensional |
| `owl2_fs` | 1 | intensional |
| `lurie_htt` | ω | intensional |
| `connes_reconstruction` | ω | extensional |
| `baez_dolan` | ω + 1 | intensional |
| `schreiber_dcct` | ω + 2 | intensional |
| Cualquier otro nombre de marco | 0 | intensional |

`Ordinal` almacena un coeficiente entero de ω y un desplazamiento finito.
`ord_omega_times_plus(n, k)` construye ω·n + k. `ord_lt` compara primero el
coeficiente y luego el desplazamiento. `theorem_coord` conserva los nombres de
marco en orden de entrada y toma el mayor ordinal. Su τ es intensional cuando
toda entrada es intensional. Una entrada vacía tiene ordinal cero y un τ
intensional.

`verdict_of(obstruction)` clasifica la traducción según su puntuación de
obstrucción. `verdict_admits` acepta los cuatro primeros veredictos de la tabla.

| Obstrucción | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| Por encima de 0 hasta 0.05 | `Strong` |
| Por encima de 0.05 hasta 0.20 | `Moderate` |
| Por encima de 0.20 hasta 0.50 | `Weak` |
| Por encima de 0.50 | `Untranslatable` |

---

## Cierre de congruencia (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

Una maquinaria de cierre de congruencia basada en *union-find* para el
fragmento de igualdad de teorías importadas. La utiliza la ruta de
reproducción SMT cuando la base confiable necesita reconocer igualdades
estructurales extraídas del objeto de prueba del demostrador externo. La
implementación es el grafo E estándar al estilo Nelson-Oppen más representantes
de cociente.

---

## Estado {#status}

| Archivo | Estado | Notas |
|---|---|---|
| `core.vr` | **sin documentar** | load / translate / check_coherence / audit completos — sin suite de conformidad en `core-tests/` |
| `protocol.vr` | **sin documentar** | seis métodos JSON-RPC (`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) — sin suite de conformidad en `core-tests/` |
| `congruence_closure.vr` | **sin documentar** | union-find + regla de congruencia + saturación — sin suite de conformidad en `core-tests/` |
| `coord.vr` | **sin verificar** | registro + resolvedor de coordenadas ordinales completos — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **completo** / mixto | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) cubre `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` y `registered_morita_pairs()`; `htt_to_owl2` cubre el fragmento decidible de DL sin ∞-grupoides |

## Véase también {#see-also}

- **[math → infinity_topos](/es/docs/stdlib/math)** — las construcciones
  subyacentes de ∞-topos.
- **[math → kan_extension](/es/docs/stdlib/math)** — traducción funtorial que
  preserva teoremas.
- **[proof](/es/docs/stdlib/proof)** — certificados de prueba para teoremas
  traducidos.
- **[Verificación → pruebas](/es/docs/verification/proofs)** — cómo los
  teoremas traducidos por interoperabilidad se convierten en declaraciones
  `theorem` de Verum.
- **[Verificación → coord MSFS](/es/docs/verification/msfs-coord)** — la
  maquinaria operativa de consistencia de coordenadas.
- **[Verificación → OWL 2](/es/docs/verification/owl2)** — el lado OWL 2 del
  puente `owl2_to_htt`.
- **[Verificación → actic-dual](/es/docs/verification/actic-dual)** — la
  dualidad AC/OC que materializa `oc_dc_bridge`.
