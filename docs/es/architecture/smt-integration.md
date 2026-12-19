---
sidebar_position: 7
title: Integración SMT
description: "Documentación de Verum: Integración SMT."
locale: "es"
canonicalId: "architecture/smt-integration"
canonicalSha256: "e5c5aba492cc8732"
slug: "/es/docs/architecture/smt-integration"
---

# Integración SMT {#smt-integration}

`verum_smt` es el puente entre el verificador de tipos y el subsistema SMT.
Se ejecuta durante la **Fase 3a** (verificación de contratos) y el subpaso de
refinamiento / verificador dependiente de la **Fase 4** (análisis semántico) —
consulte la **[tubería de verificación](/es/docs/architecture/verification-pipeline)**
para ver las etapas internas del subsistema (5.1–5.7 más abajo corresponden a la
numeración propia del subsistema SMT, no a fases públicas de compilación).

:::note{title="Sobre la elección del solucionador"}
La capa de verificación de Verum es **agnóstica respecto al backend** a nivel de
lenguaje. La versión actual incluye un portafolio de adaptadores de solucionadores
detrás de un enrutador de capacidades; un solucionador SMT nativo de Verum integrado
en el árbol está en la hoja de ruta y se conectará al mismo trait adaptador. En
cualquier lugar donde se aluda a un solucionador externo específico más abajo,
léalo como *la implementación actual* — lo fundamental es el contrato del subsistema
con el resto del compilador, no el solucionador concreto.
:::

## Arquitectura {#architecture}

```mermaid
flowchart TD
    IN[["Obligación (IR tipada)"]]
    ES["expr_to_smtlib<br/><i>IR tipada → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>inyectar definiciones reflejadas</i>"]
    CR["capability_router<br/><i>clasificar teoría → elegir adaptador</i>"]
    A1[["Adaptador A"]]
    A2[["Adaptador B"]]
    PF["portfolio_executor"]
    CACHE[["caché + telemetría"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

Cada bloque aguas arriba de `CACHE` reside en `verum_smt`. El límite con el resto
del compilador es el trait adaptador `SmtBackend` (`solver_adapters.rs` +
`solver_capability.rs`); los adaptadores concretos residen tras banderas de
características (*feature flags*) de modo que la misma tubería de compilación pueda
enlazarse contra un conjunto distinto de solucionadores sin tocar el verificador.

## Traducción {#translation}

`expr_to_smtlib.rs` recorre una expresión de refinamiento / contrato y emite SMT-LIB:

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Los tipos de datos, genéricos y tipos de refinamiento se codifican en el sistema
nativo de tipos de datos / clases (*sorts*) del solucionador mediante la API abstracta
del adaptador — el verificador nunca incrusta sintaxis específica de un adaptador
en su propio código.

## Reflexión de refinamientos {#refinement-reflection}

Una función reflejada se convierte en una declaración más un axioma definitorio:

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

Esto significa que las definiciones reflejadas son de primera clase en el lenguaje
de obligaciones — los predicados de refinamiento pueden invocarlas, y el adaptador
SMT ve la misma estructura de recursión que ve el verificador.

## Enrutamiento por capacidades {#capability-routing}

`capability_router.rs` clasifica cada obligación según las teorías que toca
(aritmética lineal / no lineal, vector de bits, arreglo, cadena, modelo finito,
tipos de datos recursivos, alternancia de cuantificadores, …). La clasificación es
mecánica: el enrutador recorre el árbol SMT-LIB, etiqueta cada nodo con su
contribución de teoría, une las etiquetas hasta obtener la firma de la obligación y
consulta la firma en una tabla de capacidades que sabe qué adaptadores pueden
demostrar qué fragmentos.

La salida del enrutador es una lista ordenada de adaptadores por obligación, no
una elección única — el ejecutor (abajo) decide si ejecutar solo el primer
adaptador, competir entre dos adaptadores o ejecutar un portafolio.

## Selector de backend {#backend-switcher}

`backend_switcher.rs` implementa cuatro estrategias de ejecución sobre la
clasificación del enrutador:

- **Manual** — un adaptador fijo, ignorando la clasificación.
- **Auto** — el adaptador en cabeza de la clasificación; el valor predeterminado
  para obligaciones económicas.
- **Fallback** — probar el primer adaptador; ante tiempo agotado / `unknown`,
  descender por la clasificación.
- **Portfolio** — competir con varios adaptadores en paralelo.

## Portafolio {#portfolio}

`portfolio_executor.rs`:

1. Lanza todos los adaptadores disponibles sobre la misma obligación.
2. Espera el primer resultado concluyente o el vencimiento del tiempo límite.
3. Realiza validación cruzada:
   - todos los adaptadores devuelven `unsat` → aceptada.
   - todos devuelven `sat` (contraejemplo) → rechazada, se muestra al usuario un
     contraejemplo.
   - los adaptadores discrepan (uno `unsat`, otro `sat`) → la **discrepancia** se
     marca como error duro, nunca se resuelve en silencio.
   - tiempos agotados gestionados según política (véase *Configuración* más abajo).

Se usa para `@verify(thorough)` y `@verify(certified)`. Una discrepancia se trata
como un error de la capa SMT, no como un veredicto de verificación — la obligación
no avanza.

## Caché {#caching}

Cada obligación tiene una huella digital canónica en SMT-LIB (SHA-256). Los
resultados de prueba se almacenan en caché por proyecto bajo `target/smt-cache/`.
Reglas de invalidación:

- **Acierto en caché**: revalida el resultado guardado frente a la huella digital
  actual de la obligación; si coincide, la obligación se cortocircuita y se
  reutiliza el resultado.
- **Actualización de adaptador**: las huellas incluyen la versión del adaptador,
  de modo que actualizar un adaptador invalida entradas parciales conservando
  cualquier obligación cuyo adaptador no haya cambiado de versión.
- **Actualización del compilador**: `config_hash` participa en la huella digital,
  de modo que un incremento de versión del compilador limpia la caché como efecto
  secundario.

## Telemetría y estadísticas de enrutamiento {#telemetry-routing-statistics}

Cada llamada `check()` de un adaptador registra la elección de enrutamiento, el
resultado (SAT / UNSAT / unknown), el tiempo transcurrido y la clase de teoría en
un `Arc<RoutingStats>` compartido sobre `Session`. La CLI expone estos datos:

```bash
verum build --smt-stats      # persiste estadísticas en .verum/state/smt-stats.json
verum smt-stats              # imprime un informe legible por humanos
verum smt-stats --json       # JSON legible por máquinas
verum smt-stats --reset      # limpia tras imprimir
```

El `Context` de la sesión (`verum_smt/context.rs`) registra automáticamente en
cada llamada `check()` cuando se instala un recolector de estadísticas de
enrutamiento mediante `context.with_routing_stats(arc)`. Tanto la fase de
verificación de contratos como el verificador de refinamientos conectan
automáticamente el recolector de la sesión.

## Búsqueda de pruebas {#proof-search}

`proof_search.rs` implementa las primitivas de táctica:

- `auto` — llamada al adaptador con la configuración predeterminada.
- `omega` — fragmento entero lineal (Presburger).
- `ring` — reescritura con axiomas de anillo.
- `simp [rules]` — reescritura de simplificación.
- `induction` — inducción estructural.
- `cases` — análisis por casos.

Las tácticas se componen mediante el lenguaje combinador de `tactics.rs`; los
usuarios las programan mediante el atributo `@verify` y la superficie DSL de pruebas
documentada en **[Verificación → pruebas](/es/docs/verification/proofs)**.

## Extracción de pruebas {#proof-extraction}

`proof_extraction.rs` extrae un término de prueba a partir de una respuesta `unsat`.
Cada adaptador emite un registro de prueba; el traductor normaliza los registros
nativos del adaptador a la representación de términos de prueba de Verum, que el
**[núcleo confiable](/es/docs/architecture/trusted-kernel)** puede volver a
comprobar de forma independiente. Esto es lo que retira al solucionador SMT de la
base de cómputo confiable.

## Táctica cúbica {#cubical-tactic}

`cubical_tactic.rs` gestiona obligaciones cúbicas / HoTT que un SMT ordinario no
puede descargar:

- Reducción de caminos.
- Coherencia de HIT.
- Normalización de transporte.
- Simplificación de glue / unglue.
- Reescrituras de teoría de categorías (asociatividad, leyes de identidad, …).

Descompone las obligaciones en fragmentos más pequeños, despacha los decidibles a
la capa SMT y aplica el sistema de reescritura cúbica al resto.

## Rendimiento {#performance}

Mezcla típica de obligaciones, medida en un proyecto Verum de 50 KLOC:

| Teoría          | Cantidad | Tiempo prom. (ms) |  p95 |
|-----------------|---------:|------------------:|-----:|
| Solo LIA        |    2 100 |                 8 |   35 |
| LIA + bitvector |      940 |                14 |   60 |
| LIA + cadena    |      110 |                45 |  180 |
| No lineal       |       42 |               320 | 1800 |
| Cúbica          |       18 |               120 |  400 |

En conjunto: aproximadamente el **92 %** de las obligaciones se descargan en menos
de 50 ms.

## Opciones de configuración {#configuration-knobs}

El verificador expone sus parámetros ajustables mediante structs de configuración
tipadas, cada una con un `Default` que coincide con los valores predeterminados de
la especificación. Los campos descritos a continuación son las opciones a **nivel
de lenguaje** — describen un comportamiento que un autor de proyectos Verum puede
configurar razonablemente, no parámetros internos del solucionador del adaptador.
El ajuste específico de un adaptador pertenece a la propia superficie de
configuración de dicho adaptador.

### `RefinementConfig` — verificación de tipos de refinamiento {#refinementconfig-refinement-type-verification}

Utilizado por `RefinementChecker::check_with_smt` y
`verify_refinement_with_assumptions` para consultas de subtipado por refinamiento
(`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`).

| Campo            | Predeterminado | Efecto |
|------------------|---------------:|--------|
| `enable_smt`     | `true`   | Habilita la ruta SMT; cuando es `false`, recurre a subsunción únicamente sintáctica. |
| `timeout_ms`     |   `100`  | Presupuesto por consulta. |
| `enable_cache`   | `true`   | Almacena en caché las condiciones de verificación por huella digital SHA-256. |
| `max_cache_size` | `10 000` | Límite sobre el tamaño del mapa de caché; las entradas más antiguas se expulsan por desbordamiento. |

El tiempo límite llega a la capa SMT a través del setter tipado de tiempo límite del
trait adaptador, nunca escribiendo claves de parámetros específicas del solucionador
desde el verificador.

### `QEConfig` — eliminación de cuantificadores {#qeconfig-quantifier-elimination}

Utilizado por `QuantifierEliminator` para síntesis de invariantes, cálculo de
precondiciones más débiles y proyección de refinamientos.

| Campo                  | Predeterminado | Efecto |
|------------------------|---------------:|--------|
| `timeout_ms`           | `5 000` | Presupuesto por consulta. |
| `use_qe_lite`          | `true`  | Ruta rápida de eliminación de cuantificadores en aritmética lineal. |
| `use_qe_sat`           | `true`  | Eliminación de cuantificadores preprocesada por SAT para fórmulas con carga booleana. |
| `use_model_projection` | `true`  | Proyección basada en modelos para casos no lineales. |
| `use_skolemization`    | `true`  | Respaldo por skolemización. |
| `simplify_level`       |     `2` | Cadena escalonada de simplificación (`0` omitir, `1` simplificar, `2` simplificar + propagar, `3+` más simplificación de contexto). |

### `InterpolationConfig` — interpolación de Craig {#interpolationconfig-craig-interpolation}

Utilizado por `InterpolationEngine` para verificación composicional y síntesis de
invariantes inductivos.

| Campo                    | Predeterminado | Efecto |
|--------------------------|----------------|--------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify`               | `true`       | Ejecuta un simplificador de interpolantes sobre el resultado. |
| `timeout_ms`             | `5 000`      | Presupuesto por consulta. |
| `quantifier_elimination` | `true`       | Cuando es `false`, la proyección omite QE — la mitad `A ⇒ I` de McMillan sigue siendo sólida; la mitad `I ∧ B ⇒ ⊥` pierde precisión. |
| `max_projection_vars`    | `100`        | Rechaza la proyección MBI cuando el conjunto de eliminación supera este límite — exponencial en el número de variables para algunas teorías. |

### `StaticVerificationConfig` — verificación de límites / seguridad {#staticverificationconfig-bounds-safety-verification}

Utilizado por `StaticVerifier` para la eliminación en tiempo de compilación de
comprobaciones en tiempo de ejecución.

| Campo                  | Predeterminado | Efecto |
|------------------------|---------------:|--------|
| `timeout_ms`           | `30 000` | Reloj de pared global para el verificador. |
| `constraint_timeout_ms`|    `100` | Presupuesto por restricción. |
| `enable_proofs`        |  `true`  | Solicita la generación de pruebas. |
| `enable_unsat_cores`   |  `true`  | Extrae núcleos insatisfacibles mínimos. |
| `minimize_cores`       |  `true`  | Itera para encontrar un núcleo mínimo. |
| `enable_caching`       |  `true`  | Consultas a la caché de pruebas. |
| `max_cache_size`       | `10 000` | Límite sobre las entradas de la caché de pruebas. |
| `auto_tactics`         |  `true`  | Usa la selección automática de tácticas del adaptador. |
| `memory_limit_mb`      |  `4096`  | Techo de memoria a nivel de proceso. |

### `SubsumptionConfig` — subtipado por refinamiento {#subsumptionconfig-refinement-subtyping}

Utilizado internamente por `SubsumptionChecker`.

| Campo            | Predeterminado | Efecto |
|------------------|---------------:|--------|
| `cache_size`     | `10 000` | Límite LRU sobre la caché de resultados de subsunción. |
| `smt_timeout_ms` |    `100` | Presupuesto por consulta; se actualiza dinámicamente para que cada cambio en `RefinementConfig.timeout_ms` surta efecto de inmediato. |

### `BisimulationConfig` — bisimulación coinductiva {#bisimulationconfig-coinductive-bisimulation}

Utilizado por `BisimulationChecker` para comprobaciones de observación finita.
Un límite de despliegue o una clausura recursiva sin resolver devuelve `Unknown`.
Los esquemas de tipos no establecen pruebas de punto fijo mayor ni de productividad.
Para modelos tipados explícitos, consulte
[coinducción sobre un modelo tipado](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Campo                       | Predeterminado | Efecto |
|-----------------------------|----------------|--------|
| `max_depth`                 |        `100` | Tope estricto para el despliegue de destructores recursivos. |
| `timeout_ms`                |     `30 000` | Presupuesto por consulta. |
| `generate_counterexamples`  |       `true` | Cuando es `false`, deja vacía la ranura de contraejemplo para ahorrar trabajo de formateo. |
| `infinite_strategy`         | `BoundedUnfolding` | Uno de `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — lógica de separación {#seplogicconfig-separation-logic}

Utilizado por `SepLogicEncoder` para verificación de forma del montículo (*heap*).

| Campo                     | Predeterminado | Efecto |
|---------------------------|---------------:|--------|
| `entailment_timeout_ms`   | `5 000` | Presupuesto por implicación (*entailment*). |
| `max_unfolding_depth`     |    `10` | Límite sobre el despliegue de predicados recursivos. |
| `enable_frame_inference`  | `true`  | Habilita `infer_frame`; cuando es `false`, devuelve un fallo tipado para que los llamadores que solo necesitan validez de implicación omitan el cálculo residual. |

### `UnsatCoreConfig` — extracción de núcleo insatisfacible mínimo {#unsatcoreconfig-minimal-unsat-core-extraction}

Utilizado por `UnsatCoreExtractor`.

| Campo              | Predeterminado | Efecto |
|--------------------|---------------:|--------|
| `minimize`         |    `true` | Itera para encontrar un núcleo mínimo. |
| `quick_extraction` |   `false` | Intercambia minimalidad por velocidad. |
| `max_iterations`   |     `100` | Límite sobre el número de iteraciones de minimización. |
| `timeout_ms`       |  `10 000` | Presupuesto por extracción. |
| `proof_based`      |   `false` | Usa la API de pruebas del adaptador en lugar del seguimiento de supuestos. |

### `ParallelConfig` — portafolio + dividir y conquistar (*cube-and-conquer*) {#parallelconfig-portfolio-cube-and-conquer}

Utilizado por `ParallelSolver` para resolución multiestrategia / multihilo.

| Campo                        | Predeterminado | Efecto |
|------------------------------|----------------|--------|
| `num_workers`                | `cpus()`    | Número de hilos. |
| `strategies`                 | `default_strategies()` | Lista de estrategias por trabajador. |
| `timeout_ms`                 | `30 000`    | Tiempo límite global. |
| `enable_sharing`             | `true`      | Interruptor maestro para cualquier intercambio entre trabajadores. |
| `enable_lemma_exchange`      | `true`      | Interruptor por característica; solo efectivo cuando `enable_sharing` también es verdadero. |
| `race_mode`                  | `true`      | El primer trabajador concluyente termina a los demás. |
| `lemma_exchange_interval_ms` |       `500` | Con qué frecuencia intercambian cláusulas aprendidas los trabajadores. |
| `max_lemmas_per_exchange`    |        `10` | Límite sobre el tamaño de carga útil por ronda de intercambio. |
| `enable_cube_and_conquer`    |     `false` | Particionamiento del espacio de búsqueda. |
| `cubes_per_worker`           |         `4` | Objetivo de particionamiento. |

### `OptimizerConfig` — optimización MaxSAT / Pareto {#optimizerconfig-maxsat-pareto-optimisation}

Utilizado por `SmtOptimizer` para optimización de restricciones blandas.

| Campo            | Predeterminado | Efecto |
|------------------|----------------|--------|
| `incremental`    | `true`             | Habilita la manipulación de ámbitos `push` / `pop`. Cuando es `false`, `push` / `pop` son operaciones nulas (emparejadas para mantener equilibrada la pila). |
| `max_solutions`  | `Some(100)`        | Tope para la enumeración del frente de Pareto — un límite, no ilimitado. |
| `timeout_ms`     | `30 000`           | Presupuesto por consulta. |
| `enable_cores`   | `true`             | Extrae núcleos insatisfacibles para depuración de restricciones blandas. |
| `method`         | `Lexicographic`    | Uno de `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — caché de resultados de verificación {#cacheconfig-verification-result-cache}

Utilizado por `VerificationCache` para reutilización de resultados SMT entre compilaciones.

| Campo                    | Predeterminado | Efecto |
|--------------------------|----------------|--------|
| `max_size`               | `2 000`       | Tope de entradas LRU. |
| `max_size_bytes`         | `500 MB`      | Tope de memoria. |
| `ttl`                    | `30 days`     | Caducidad de resultados. |
| `statistics_driven`      | `true`        | Cuando es `false`, almacena todo en caché; cuando es `true`, condiciona las inserciones a las estadísticas de trabajo por consulta (decisiones / conflictos / tiempo transcurrido) para que consultas triviales no contaminen la caché. |
| `min_decisions_to_cache` | `1 000`       | Umbral para la puerta guiada por estadísticas. |
| `min_conflicts_to_cache` | `100`         | Umbral para la puerta guiada por estadísticas. |
| `min_solve_time_ms`      | `100`         | Umbral para la puerta guiada por estadísticas. |

## Capas de cableado {#wiring-layers}

Un mismo ajuste conceptual puede necesitar conectarse en varias capas porque
los llamadores pueden desactivarlo de forma independiente. El verificador sigue
esta jerarquía al propagar un parámetro ajustable:

```text
intención del llamador (opción CLI / verum.toml / atributo @verify)
    ↓
Opciones a nivel de sesión (CompilerOptions)
    ↓
Configuración de fase (p. ej., VerificationPhaseConfig)
    ↓
Configuración de subsistema (p. ej., RefinementConfig)
    ↓
Setters del trait adaptador (tipados; nunca claves crudas de parámetros del solucionador)
```

Cuando una opción está documentada pero falta una capa en esta cadena, el campo es
**inerte** — parece configurable pero las capas inferiores ignoran el cambio. La
CI del verificador fija cada campo de configuración con ramas emparejadas de
no-activación / activación para que un cableado incompleto sea un fallo duro de
prueba, no una opción ignorada en silencio.

## Véase también {#see-also}

- **[Verificación → enrutamiento SMT](/es/docs/verification/smt-routing)** —
  política de enrutamiento orientada al usuario.
- **[Verificación → reflexión de refinamientos](/es/docs/verification/refinement-reflection)**
  — qué funciones se reflejan y en qué se convierten.
- **[Verificación → pruebas](/es/docs/verification/proofs)** — el
  DSL de tácticas.
- **[Referencia → verum.toml](/es/docs/reference/verum-toml)** —
  cómo los campos del manifiesto se mapean a estas configuraciones.
