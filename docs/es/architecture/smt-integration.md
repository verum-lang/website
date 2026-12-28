---
sidebar_position: 8
title: Integración SMT
description: Cómo verum_smt traduce obligaciones a SMT-LIB, enruta teorías entre adaptadores de solucionadores, ejecuta portafolios, almacena resultados en caché y aplica la frontera de confianza entre el solucionador y el núcleo.
locale: "es"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/es/docs/architecture/smt-integration"
---

# Integración SMT {#smt-integration}

`verum_smt` es el puente entre el comprobador de tipos y el subsistema
SMT. Se ejecuta durante la **Fase 3a** (verificación de contratos)
y el subpaso de verificación de refinamientos / tipos dependientes de la **Fase 4**
(análisis semántico); consulta el
**[pipeline de verificación](/es/docs/architecture/verification-pipeline)**
para ver las etapas internas del subsistema (5.1–5.7 más abajo corresponden a la
numeración propia del subsistema SMT, no a las fases públicas de compilación).

:::note{title="Sobre la elección del solucionador"}
La capa de verificación de Verum es **agnóstica al backend** a nivel del
lenguaje. El compilador despacha las obligaciones a adaptadores de solucionadores
detrás de un enrutador por capacidades mediante el trait adaptador `SmtBackend`.
El contrato del adaptador con el resto del compilador es lo que resulta
estructuralmente crítico, no ningún solucionador externo concreto.
:::

## Inicio rápido {#quick-start}

Ejecuta un teorema aritmético enrutado a través del traductor SMT de Verum y descargado automáticamente junto con código ejecutable:

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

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

Cada caja aguas arriba de `CACHE` reside en `verum_smt`. La frontera
con el resto del compilador es el trait adaptador `SmtBackend`
(`backend_trait.rs` + `solver.rs`), con `PortfolioSolver` en
`solver_adapters.rs` y metadatos de capacidades en `solver_capability.rs`;
los adaptadores concretos se encuentran detrás de banderas de características (*feature flags*)
para que el mismo pipeline de compilación pueda enlazarse contra un conjunto
distinto de solucionadores sin tocar el verificador.

## Traducción {#translation}

`expr_to_smtlib.rs` recorre una expresión de refinamiento / contrato y
emite SMT-LIB:

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Los tipos de datos, genéricos y tipos de refinamiento se codifican en el
sistema nativo de tipos de datos / clases (*sorts*) del solucionador mediante la API
abstracta del adaptador: el verificador nunca incrusta sintaxis específica de un
adaptador en su propio código.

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

Esto significa que las definiciones reflejadas son ciudadanos de primera clase en el
lenguaje de obligaciones: los predicados de refinamiento pueden invocarlas, y el
adaptador SMT ve la misma estructura recursiva que ve el verificador.

## Enrutamiento por capacidades {#capability-routing}

`capability_router.rs` clasifica cada obligación según las teorías que
toca (aritmética lineal / no lineal, vectores de bits, arreglos,
cadenas, modelos finitos, tipos de datos recursivos, alternancia de cuantificadores,
…). La clasificación es mecánica: el enrutador recorre el árbol
SMT-LIB, etiqueta cada nodo con su contribución de teoría, une las
etiquetas hasta formar la signatura de la obligación y consulta dicha signatura
en una tabla de capacidades que sabe qué adaptadores pueden demostrar qué fragmentos.

La salida del enrutador es una lista ordenada de adaptadores por obligación, no
una única elección: el ejecutor (más abajo) decide si ejecutar
el mejor adaptador en solitario, lanzar una carrera entre dos adaptadores o ejecutar un portafolio.

## Selector de backend {#backend-switcher}

`backend_switcher.rs` implementa cuatro estrategias de ejecución sobre
la clasificación del enrutador:

- **Manual**: un adaptador fijo, ignorando la clasificación.
- **Auto**: el adaptador en cabeza de la clasificación; la opción predeterminada para
  obligaciones baratas.
- **Fallback**: intenta el adaptador en cabeza; ante tiempo agotado / `unknown`,
  retrocede a lo largo de la clasificación.
- **Portfolio**: compite varios adaptadores en paralelo.

## Portafolio {#portfolio}

`portfolio_executor.rs`:

1. Lanza todos los adaptadores disponibles sobre la misma obligación.
2. Espera el primer resultado concluyente o el agotamiento del tiempo límite.
3. Realiza validación cruzada:
   - todos los adaptadores devuelven `unsat` → aceptado.
   - todos devuelven `sat` (contraejemplo) → rechazado; se muestra al usuario
     un contraejemplo.
   - los adaptadores discrepan (uno `unsat`, otro `sat`) →
     la **discrepancia** se señala como un error grave y nunca se resuelve
     en silencio.
   - tiempos agotados gestionados según política (véase *Parámetros de configuración* más abajo).

Se utiliza para `@verify(thorough)` y `@verify(certified)`. Una
discrepancia se trata como un error de la capa SMT, no como un veredicto de
verificación: la obligación no avanza.

## Caché {#caching}

Cada obligación tiene una huella digital canonizada en SMT-LIB
(SHA-256). Los resultados de las pruebas se almacenan en caché por proyecto bajo
`.verum/verify-cache`. Reglas de invalidación:

- **Acierto de caché**: vuelve a validar el resultado guardado frente a la
  huella actual de la obligación; si coincide, la obligación
  se cortocircuita y el resultado se reutiliza.
- **Actualización de adaptador**: las huellas incluyen la versión del adaptador,
  por lo que actualizar un adaptador invalida entradas parciales conservando
  cualquier obligación cuyo adaptador no haya cambiado de versión.
- **Actualización del compilador**: `config_hash` participa en la
  huella, de modo que un incremento de versión del compilador limpia la caché como
  efecto colateral.

## Telemetría y estadísticas de enrutamiento {#telemetry-routing-statistics}

Cada llamada `check()` de un adaptador registra la elección de enrutamiento, el resultado
(`SAT` / `UNSAT` / `unknown`), el tiempo transcurrido y la clase de teoría en un
`Arc<RoutingStats>` compartido sobre `Session`. La CLI expone estos
datos:

```bash
verum build --smt-stats      # persiste estadísticas en .verum/state/smt-stats.json
verum smt-stats              # imprime informe legible por humanos
verum smt-stats --json       # JSON legible por máquinas
verum smt-stats --reset      # limpia tras imprimir
```

El `Context` de la sesión (`verum_smt/context.rs`) registra automáticamente en
cada llamada `check()` cuando se instala un recolector de estadísticas de enrutamiento
mediante `context.with_routing_stats(arc)`. Tanto la fase de verificación de
contratos como el verificador de refinamientos conectan automáticamente el
recolector de la sesión.

## Búsqueda de pruebas {#proof-search}

`proof_search.rs` implementa las primitivas de tácticas:

- `auto`: llamada al adaptador con configuración predeterminada.
- `omega`: fragmento entero lineal (Presburger).
- `ring`: reescritura por axiomas de anillo.
- `simp [rules]`: reescritura de simplificación.
- `induction`: inducción estructural.
- `cases`: división por casos.

Las tácticas se componen mediante el lenguaje combinador de `tactics.rs`; los usuarios
las escriben mediante el atributo `@verify` y la superficie DSL de pruebas
documentada en
**[Verificación → pruebas](/es/docs/verification/proofs)**.

## Frontera de extracción y reproducción de pruebas {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` solicita objetos de prueba de solucionadores y núcleos
insatisfacibles (`unsat cores`) a partir de una respuesta `unsat`, los analiza en
registros diagnósticos de prueba estructurados y permite exportar dichas estructuras
para inspección y almacenamiento en caché.

:::caution{title="Frontera de reproducción de certificados SMT"}
La reconstrucción completa regla por regla de términos de prueba SMT dentro del
núcleo confiable **no** está implementada. En `verum_kernel`, `replay_smt_cert` y
`replay_smt_cert_with_obligation` validan la envoltura `SmtCertificate`
(versión del esquema, etiqueta de backend reconocida, traza no vacía, etiqueta de regla y
hash de obligación proporcionado por el llamador) y luego **rechazan explícitamente
las trazas opacas de solucionadores con `KernelError::UnsupportedSmtCertificate`**.

La inspección diagnóstica o estructural sin una derivación del núcleo reproducida
de forma independiente produce `VerificationVerdict::StructuralOnly`, nunca la descarga
de un teorema. En consecuencia, **los solucionadores SMT permanecen dentro de la
base de confianza para las obligaciones descargadas mediante SMT**. Retirar a los
solucionadores de la base de computación confiable se aplica únicamente a las pruebas
comprobadas directamente como términos de prueba nativos cerrados bajo
`verum_proof` (`verum-native/1`); consulta
**[Fronteras de confianza del núcleo](/es/docs/architecture/trusted-kernel)**.
:::

## Táctica cúbica {#cubical-tactic}

`cubical_tactic.rs` gestiona obligaciones cúbicas / HoTT que el
SMT ordinario no puede descargar:

- Reducción de caminos (*path reduction*).
- Coherencia de HIT.
- Normalización de transporte.
- Simplificación de *glue* / *unglue*.
- Reescrituras categóricas (asociatividad, leyes de identidad, …).

Descompone las obligaciones en fragmentos más pequeños, despacha los
decidibles a la capa SMT y aplica el sistema de reescritura cúbica
para el resto.

## Características de rendimiento {#performance-characteristics}

La latencia de resolución depende principalmente de las teorías que toca cada obligación
y de los presupuestos configurados de tiempo límite y portafolio:

| Fragmento de teoría | Perfil típico del solucionador |
|---|---|
| Aritmética entera lineal (`LIA`) y vectores de bits de ancho fijo (`BV`) | Fragmentos decidibles gestionados rápidamente en la ruta predeterminada de un solo adaptador. |
| Arreglos + cuantificadores | Sensible a la instanciación de disparadores y a la profundidad de definiciones reflejadas; acotado por el tiempo límite por consulta. |
| Cadenas y aritmética no lineal (`NIA`) | Coste de búsqueda sustancialmente mayor; enrutado a adaptadores especializados o carreras en portafolio. |
| Reescritura cúbica / de caminos | Descompuesta por `cubical_tactic.rs` antes de entregar las subobligaciones decidibles a SMT. |

Mide la mezcla real de obligaciones y los tiempos del solucionador en tu proyecto con
`verum build --smt-stats`, `verum smt-stats`, o `[verify].enable_telemetry` /
`[verify].persist_stats` en `verum.toml`, y reutiliza veredictos de obligaciones
sin cambios entre compilaciones mediante `.verum/verify-cache`.

## Parámetros de configuración {#configuration-knobs}

El verificador expone sus parámetros ajustables mediante structs de configuración
tipados, cada uno con un `Default` que coincide con los valores predeterminados de la especificación. Los
campos descritos a continuación son los parámetros de **nivel de lenguaje**: describen
comportamiento que un autor de proyecto en Verum puede configurar razonablemente, no
parámetros internos del solucionador específicos de un adaptador. El ajuste específico
del adaptador pertenece a la propia superficie de configuración del adaptador.

### `RefinementConfig` — verificación de tipos de refinamiento {#refinementconfig-refinement-type-verification}

Utilizado por `RefinementChecker::check_with_smt` y
`verify_refinement_with_assumptions` para consultas de subtipado de
refinamientos (`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`).

| Campo            | Predeterminado | Efecto |
|------------------|---------------:|--------|
| `enable_smt`     | `true`   | Activa o desactiva la ruta SMT; cuando es `false`, recurre a subsunción puramente sintáctica. |
| `timeout_ms`     |   `100`  | Presupuesto por consulta. |
| `enable_cache`   | `true`   | Almacena en caché las condiciones de verificación por huella SHA-256. |
| `max_cache_size` | `10 000` | Límite del tamaño del mapa de caché; las entradas más antiguas se desalojan al desbordarse. |

El tiempo límite llega a la capa SMT mediante el setter tipado de tiempo límite
del trait adaptador, no escribiendo claves de parámetros específicas del solucionador
desde el verificador.

### `QEConfig` — eliminación de cuantificadores {#qeconfig-quantifier-elimination}

Utilizado por `QuantifierEliminator` para síntesis de invariantes,
cálculo de precondición más débil y proyección de refinamientos.

| Campo                  | Predeterminado | Efecto |
|------------------------|---------------:|--------|
| `timeout_ms`           | `5 000` | Presupuesto por consulta. |
| `use_qe_lite`          | `true`  | Eliminación de cuantificadores de ruta rápida para aritmética lineal. |
| `use_qe_sat`           | `true`  | Eliminación de cuantificadores preprocesada con SAT para fórmulas con carga booleana. |
| `use_model_projection` | `true`  | Proyección basada en modelos para casos no lineales. |
| `use_skolemization`    | `true`  | Respaldo por skolemización. |
| `simplify_level`       |     `2` | Cadena de simplificación escalonada (`0` omite, `1` simplifica, `2` simplifica + propaga, `3+` añade simplificación contextual). |

### `InterpolationConfig` — interpolación de Craig {#interpolationconfig-craig-interpolation}

Utilizado por `InterpolationEngine` para verificación composicional y
síntesis de invariantes inductivos.

| Campo                    | Predeterminado | Efecto |
|--------------------------|----------------|--------|
| `algorithm`              | `MBI`          | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength`               | `Balanced`     | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify`               | `true`         | Ejecuta un simplificador de interpolantes sobre el resultado. |
| `timeout_ms`             | `5 000`        | Presupuesto por consulta. |
| `quantifier_elimination` | `true`         | Cuando es `false`, la proyección omite QE: la mitad `A ⇒ I` de McMillan sigue siendo sólida; la mitad `I ∧ B ⇒ ⊥` degrada en precisión. |
| `max_projection_vars`    | `100`          | Rechaza la proyección MBI cuando el conjunto de eliminación supera este límite (exponencial en el número de variables para algunas teorías). |

### `StaticVerificationConfig` — verificación de límites / seguridad {#staticverificationconfig-bounds-safety-verification}

Utilizado por `StaticVerifier` para la eliminación en tiempo de compilación de
comprobaciones en tiempo de ejecución.

| Campo                  | Predeterminado | Efecto |
|------------------------|---------------:|--------|
| `timeout_ms`           | `30 000` | Tiempo de reloj global para el verificador. |
| `constraint_timeout_ms`|    `100` | Presupuesto por restricción. |
| `enable_proofs`        |  `true`  | Solicita generación de pruebas. |
| `enable_unsat_cores`   |  `true`  | Extrae núcleos insatisfacibles mínimos. |
| `minimize_cores`       |  `true`  | Itera para encontrar un núcleo mínimo. |
| `enable_caching`       |  `true`  | Búsquedas en caché de pruebas. |
| `max_cache_size`       | `10 000` | Límite de entradas en la caché de pruebas. |
| `auto_tactics`         |  `true`  | Usa la selección automática de tácticas del adaptador. |
| `memory_limit_mb`      |  `4096`  | Techo de memoria a nivel de proceso. |

### `SubsumptionConfig` — subtipado de refinamientos {#subsumptionconfig-refinement-subtyping}

Utilizado internamente por `SubsumptionChecker`.

| Campo            | Predeterminado | Efecto |
|------------------|---------------:|--------|
| `cache_size`     | `10 000` | Límite LRU de la caché de resultados de subsunción. |
| Tiempo límite de consulta de subsunción | `100` ms | Presupuesto por consulta en `SubsumptionConfig`; se actualiza dinámicamente siempre que cambie `[verify].solver_timeout_ms` o `RefinementConfig.timeout_ms`. |

### `BisimulationConfig` — bisimulación coinductiva {#bisimulationconfig-coinductive-bisimulation}

Utilizado por `BisimulationChecker` para comprobaciones de observación finita. Un límite
de despliegue o una clausura recursiva sin resolver devuelve `Unknown`. Los esquemas de tipos
no establecen pruebas de punto fijo mayor ni de productividad. Para modelos tipados explícitos,
véase [coinducción sobre un modelo tipado](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Campo                       | Predeterminado     | Efecto |
|-----------------------------|--------------------|--------|
| `max_depth`                 |              `100` | Tope estricto para el despliegue de destructores recursivos. |
| `timeout_ms`                |           `30 000` | Presupuesto por consulta. |
| `generate_counterexamples`  |             `true` | Cuando es `false`, deja vacío el espacio de contraejemplo para ahorrar trabajo de formateo. |
| `infinite_strategy`         | `BoundedUnfolding` | Uno de `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — lógica de separación {#seplogicconfig-separation-logic}

Utilizado por `SepLogicEncoder` para verificación de forma del montículo (*heap*).

| Campo                     | Predeterminado | Efecto |
|---------------------------|---------------:|--------|
| `entailment_timeout_ms`   | `5 000` | Presupuesto por implicación (*entailment*). |
| `max_unfolding_depth`     |    `10` | Límite de despliegue de predicados recursivos. |
| `enable_frame_inference`  | `true`  | Controla `infer_frame`; cuando es `false`, devuelve un fallo tipado para que los llamadores que solo necesitan la validez de la implicación omitan el cálculo residual. |

### `UnsatCoreConfig` — extracción de núcleos insatisfacibles mínimos {#unsatcoreconfig-minimal-unsat-core-extraction}

Utilizado por `UnsatCoreExtractor`.

| Campo              | Predeterminado | Efecto |
|--------------------|---------------:|--------|
| `minimize`         |    `true` | Itera para encontrar un núcleo mínimo. |
| `quick_extraction` |   `false` | Sacrifica minimalidad por velocidad. |
| `max_iterations`   |     `100` | Límite en el número de iteraciones de minimización. |
| `timeout_ms`       |  `10 000` | Presupuesto por extracción. |
| `proof_based`      |   `false` | Usa la API de pruebas del adaptador en lugar del seguimiento de suposiciones. |

### `ParallelConfig` — portafolio + dividir y vencer (cube-and-conquer) {#parallelconfig-portfolio-cube-and-conquer}

Utilizado por `ParallelSolver` para resolución multiestrategia / multihilo.

| Campo                       | Predeterminado         | Efecto |
|-----------------------------|------------------------|--------|
| `num_workers`               | `cpus()`               | Número de hilos. |
| `strategies`                | `default_strategies()` | Lista de estrategias por trabajador. |
| `timeout_ms`                | `30 000`               | Tiempo límite global. |
| `enable_sharing`            | `true`                 | Interruptor maestro para cualquier intercambio entre trabajadores. |
| `enable_lemma_exchange`     | `true`                 | Interruptor por característica; solo efectivo cuando `enable_sharing` también es verdadero. |
| `race_mode`                 | `true`                 | El primer trabajador concluyente termina a los demás. |
| `lemma_exchange_interval_ms`| `500`                  | Frecuencia con la que los trabajadores intercambian cláusulas aprendidas. |
| `max_lemmas_per_exchange`   | `10`                   | Límite en el tamaño de carga útil por ronda de intercambio. |
| `enable_cube_and_conquer`   | `false`                | Particionado del espacio de búsqueda. |
| `cubes_per_worker`          | `4`                    | Objetivo de particionado. |

### `OptimizerConfig` — optimización MaxSAT / Pareto {#optimizerconfig-maxsat-pareto-optimisation}

Utilizado por `SmtOptimizer` para optimización con restricciones blandas.

| Campo            | Predeterminado     | Efecto |
|------------------|--------------------|--------|
| `incremental`    | `true`             | Controla la manipulación de ámbitos `push` / `pop`. Cuando es `false`, `push` / `pop` son operaciones nulas (emparejadas para que la pila permanezca equilibrada). |
| `max_solutions`  | `Some(100)`        | Tope para la enumeración del frente de Pareto: un límite, no ilimitado. |
| `timeout_ms`     | `30 000`           | Presupuesto por consulta. |
| `enable_cores`   | `true`             | Extrae núcleos insatisfacibles para depuración de restricciones blandas. |
| `method`         | `Lexicographic`    | Uno de `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — caché de resultados de verificación {#cacheconfig-verification-result-cache}

Utilizado por `VerificationCache` para reutilización de resultados SMT entre compilaciones.

| Campo                   | Predeterminado | Efecto |
|-------------------------|----------------|--------|
| `max_size`              | `2 000`        | Tope de entradas LRU. |
| `max_size_bytes`        | `500 MB`       | Tope de memoria. |
| `ttl`                   | `30 days`      | Caducidad de resultados. |
| `statistics_driven`     | `true`         | Cuando es `false`, almacena todo en caché; cuando es `true`, condiciona las inserciones a estadísticas de trabajo por consulta (decisiones / conflictos / tiempo transcurrido) para que las consultas triviales no contaminen la caché. |
| `min_decisions_to_cache`| `1 000`        | Umbral para la compuerta guiada por estadísticas. |
| `min_conflicts_to_cache`| `100`          | Umbral para la compuerta guiada por estadísticas. |
| `min_solve_time_ms`     | `100`          | Umbral para la compuerta guiada por estadísticas. |

## Capas de conexión {#wiring-layers}

Un mismo ajuste conceptual puede necesitar conectarse en varias
capas porque los llamadores pueden desactivarlo de forma independiente. El verificador
sigue esta jerarquía al propagar un parámetro ajustable:

```text
intención del llamador (bandera CLI / verum.toml / atributo @verify)
    ↓
Opciones a nivel de sesión (CompilerOptions)
    ↓
Configuración de fase (p. ej., VerificationPhaseConfig)
    ↓
Configuración de subsistema (p. ej., RefinementConfig)
    ↓
Setters del trait adaptador (tipados; nunca claves brutas de parámetros del solucionador)
```

Cuando un parámetro está documentado pero falta una capa en esta cadena,
el campo queda **inerte**: parece configurable pero las capas inferiores
ignoran el cambio. La CI del verificador fija cada campo de configuración
con ramas emparejadas de activación/no activación (*fire / no-fire*) de modo que
una conexión incompleta provoque un fallo estricto de prueba y no una opción
silenciosamente ignorada.

## Véase también {#see-also}

- **[Verificación → enrutamiento SMT](/es/docs/verification/smt-routing)**:
  política de enrutamiento orientada al usuario.
- **[Verificación → reflexión de refinamientos](/es/docs/verification/refinement-reflection)**:
  qué funciones se reflejan y en qué se convierten.
- **[Verificación → pruebas](/es/docs/verification/proofs)**: el DSL
  de tácticas.
- **[Referencia → verum.toml](/es/docs/reference/verum-toml)**:
  cómo se asignan los campos del manifiesto a estas configuraciones.
