---
sidebar_position: 31
title: "Ajuste del solucionador"
description: "Referencia completa para ajustar el motor de verificación formal de Verum: presupuestos independientes del solucionador, estrategias, perfiles, anulaciones por módulo, parámetros de subsistemas y recetas de flujos de trabajo."
locale: "es"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/es/docs/verification/solver-tuning"
---

# Ajuste del solucionador {#solver-tuning}

Esta página es el **manual del operador** para el motor de verificación
independiente del solucionador de Verum: presupuestos, estrategias, perfiles,
anulaciones por módulo y parámetros de ajuste de subsistemas para eliminación
de cuantificadores, interpolación, verificación estática, lógica de separación,
núcleos insatisfacibles, portafolios paralelos y almacenamiento en caché de
resultados.

Si solo necesitas aumentar un presupuesto por función, usa
`@verify(thorough)` y no hace falta seguir leyendo. Si necesitas acotar
la memoria en CI, ajustar la eliminación de cuantificadores o la interpolación,
o depurar una prueba atascada, esta es la página que debes guardar en marcadores.

Las implementaciones de solucionadores subyacentes son detalles internos del
compilador; los manifiestos públicos y las opciones de CLI exponen controles a
nivel de estrategia y de subsistema en lugar de tablas de backend específicas de
cada proveedor.

## Recetas rápidas — del síntoma al parámetro {#symptom-to-knob}

| Síntoma | Primer parámetro a ajustar | Dónde |
|---|---|---|
| Una función difícil agota el tiempo límite | `@verify(thorough)` (2× tiempo límite + carrera de portafolio) | Atributo de función |
| Inspeccionar consultas generadas del solucionador o tiempos por cláusula | `verum verify --dump-smt <DIR>` / `--profile-obligation` | Opción de CLI |
| La compilación en CI tarda demasiado en verificar | `--timeout <SECS>` o `[verify] total_budget` | CLI / `verum.toml` |
| Bucles de cuantificadores / `forall` devuelve `Unknown` | Ajustar eliminación de cuantificadores / límites de MBQI / E-matching | `[verify.solver.qe]` |
| Prueba de nivel de auditoría que requiere verificación cruzada | `@verify(certified)` o `verum verify --mode certified` | Atributo / CLI |
| Iteración rápida durante el prototipado | `@verify(runtime)` o `verum verify --mode runtime` | Atributo / CLI |

---

## Inicio rápido {#quick-start}

Mantén los objetivos de prueba en aritmética lineal de enteros decidible (`QF_LIA`) para que el solucionador SMT los descargue en milisegundos bajo el presupuesto predeterminado del solucionador:

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## Cómo leer esta página {#how-to-read-this-page}

Cada subsección cubre **una estructura de configuración** de la
pila de verificación. Para cada una verás:

- **Propietario** — qué subsistema es dueño de la estructura.
- **Dónde se configura** — sección del manifiesto, opción de CLI o
  atributo `@verify`.
- **Valor predeterminado** — el valor que obtienes de `Default::default()`.
- **Efecto** — qué hace realmente cambiar el valor.
- **Alcance de enlace** — qué alcance de parámetros del adaptador del
  solucionador (`Global`, `Config` o `Solver`) alcanza el campo; consulta
  la [disciplina de alcance](#parameter-scope-discipline) para saber por qué importa.

Cada campo listado controla la invocación correspondiente del solucionador.

:::info{title="Configuración del manifiesto"}
`[verify.solver]` y sus subtablas se deserializan con `deny_unknown_fields`:
una clave o tabla mal escrita hace fallar el análisis e indica el elemento
incorrecto. Una tabla parcial es válida — todos los campos tienen valor
predeterminado, por lo que fijar una clave deja intactas a sus hermanas y
al resto de tablas.

Los nombres de las subtablas siguen el subsistema de verificación:
`[verify.solver.qe]`, `[verify.solver.interpolation]`, `[verify.solver.static]`,
`[verify.solver.bisimulation]`, `[verify.solver.sep_logic]`,
`[verify.solver.unsat_core]`, `[verify.solver.optimizer]`,
`[verify.solver.parallel]` y `[verify.solver.cache]`.

Los presupuestos de verificación de nivel superior (`solver_timeout_ms`,
`default_strategy`, `total_budget`, `slow_threshold`), los perfiles con nombre
`[verify.profiles.<name>]` y las anulaciones `[verify.modules."<path>"]` residen
directamente bajo `[verify]`. Dos estructuras internas de esta página —`RefinementConfig`
y `SubsumptionConfig`— heredan sus presupuestos desde `[verify]` en lugar de
exponer tablas dedicadas en el manifiesto.
:::

---

## Tres capas de ajuste {#three-layers-of-tuning}

Cuando ajustas el solucionador, el valor fluye a través de tres
capas anidadas:

```
verum.toml [verify.*]            ← política persistente del proyecto
   ↓
CLI flag (--solver, --timeout)   ← anulación por invocación
   ↓
@verify(strategy) attribute      ← anulación por función
```

La capa **más específica** prevalece. El orden de precedencia previsto
(de mayor a menor; ten en cuenta que `[verify.modules."<path>"]` y
`fail_on_divergence` se analizan actualmente como claves de manifiesto
previstas para uso futuro y aún no están conectadas al despacho de verificación):

1. Opción de CLI (`verum verify --timeout 60`, en segundos enteros)
2. Perfil activo del manifiesto (`[verify.profiles.<name>]` cuando se usa
   `--verify-profile <name>`)
3. Anulación por módulo en el manifiesto (`[verify.modules."<path>"]`)
4. `[verify]` / `[verify.solver]` de nivel superior
5. Atributo `@verify(strategy)` en la función
6. Valor predeterminado integrado

Dentro de la capa 4 (manifiesto), las estructuras siguientes constituyen
el esquema autoritativo.

---

## Presupuestos de verificación, perfiles y anulaciones por módulo {#verification-budgets-profiles-and-module-overrides}

La mayoría de los proyectos solo necesitan los ajustes de nivel superior de
`[verify]`, perfiles con nombre seleccionados mediante
`verum verify --verify-profile <name>` y anulaciones por módulo:

```toml
[verify]
default_strategy      = "formal"     # valor predeterminado de @verify (la CLI `verum verify` usa `--mode proof` por defecto)
solver_timeout_ms     = 10_000       # presupuesto base; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # clave de manifiesto prevista para uso futuro

[verify.modules."crypto.signing"]    # clave de anulación por módulo prevista para uso futuro
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — subtipado de tipos de refinamiento {#refinementconfig-refinement-type-subtyping}

**Propietario**: `verum_types::refinement::RefinementChecker`.

**Dónde se configura**: `[verify]` de nivel superior (`solver_timeout_ms`) y
anulaciones por módulo (`[verify.modules."<path>"]`).

**Cuándo se usa**: cada vez que el comprobador de tipos demuestra una
relación de subtipado de refinamiento `T{φ1} <: T{φ2}` — lo cual ocurre
en cualquier lugar donde aparezcan refinamientos, incluidos argumentos de
función, tipos de retorno y enlaces `let`.

| Campo | Predeterminado | Efecto |
|-------|---------------:|--------|
| `enable_smt` | `true` | Cuando es `false`, recurre a la subsunción puramente sintáctica — rápida pero conservadora (rechaza programas válidos que necesitan resolución formal). |
| `timeout_ms` | `100` | Presupuesto de verificación por consulta. La especificación exige entre 10 y 500 ms para las comprobaciones de refinamiento; valores fuera de ese rango emiten una advertencia durante la comprobación de tipos. |
| `enable_cache` | `true` | Memoriza las condiciones de verificación mediante su huella SHA-256. Desactivarlo añade ~30% al tiempo total de verificación. |
| `max_cache_size` | `10 000` | Límite LRU. Cada entrada ocupa ~512 B, así que 10 k entradas ≈ 5 MB. |

**Receta — respuesta rápida en el IDE**:

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # caché más grande = mayor reutilización
```

**Receta — CI estricto**:

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # generoso; en CI importa la corrección, no la latencia
```

---

## QEConfig — eliminación de cuantificadores {#qeconfig-quantifier-elimination}

**Propietario**: `verum_smt::quantifier_elim::QuantifierEliminator`.

**Usado por**: síntesis de invariantes, cálculo de precondición más débil
(*weakest precondition*), proyección de refinamientos.

| Campo | Predeterminado | Efecto |
|-------|---------------:|--------|
| `timeout_ms` | `5 000` | Presupuesto del solucionador por llamada a QE. |
| `max_iterations` | `10` | Reservado para la eliminación iterativa de cuantificadores (actualmente sin uso). |
| `use_qe_lite` | `true` | Prueba primero la táctica `qe-light` del solucionador — rápida para aritmética lineal. |
| `use_qe_sat` | `true` | Preprocesa con SAT fórmulas con gran peso booleano antes de QE. |
| `use_model_projection` | `true` | Proyección basada en modelos para casos no lineales. |
| `use_skolemization` | `true` | Recurso a funciones de Skolem cuando fallan QE-lite y la proyección. |
| `simplify_level` | `2` | Consulta la tabla de cadenas más abajo. |

`simplify_level` se asigna a cadenas crecientes de tácticas del solucionador:

| Nivel | Cadena |
|-------|--------|
| `0` | `skip` (identidad — sin reescritura) |
| `1` | `simplify` |
| `2` (predeterminado) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

Los niveles más altos producen invariantes más pequeños o legibles, pero
consumen más tiempo. `0` resulta útil cuando quieres pasar el resultado de
QE directamente a un reescritor posterior que dispone de su propio
simplificador.

---

## InterpolationConfig — interpolación de Craig {#interpolationconfig-craig-interpolation}

**Propietario**: `verum_smt::interpolation::InterpolationEngine`.

**Usado por**: verificación composicional (dividir un objetivo difícil en
A ⇒ I, I ∧ B ⇒ ⊥), síntesis de invariantes inductivos (usar el interpolante
como invariante candidato).

| Campo | Predeterminado | Efecto |
|-------|----------------|--------|
| `algorithm` | `MBI` | Opciones: `McMillan` (basado en pruebas, el más fuerte), `Pudlak` (dual, el más débil), `Dual` (combina ambos), `Symmetric` (evita el sesgo McMillan/Pudlak), `MBI` (basado en modelos, nativo del solucionador), `PingPong` / `Pogo` (especializados). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Ejecuta `simplify` sobre el resultado antes de devolverlo. |
| `timeout_ms` | `Some(5 000)` | Presupuesto del solucionador por interpolación; `None` = sin límite (solo para ejecuciones fuera de línea). |
| `proof_based` | `false` | Reservado para respaldo basado en pruebas. |
| `model_based` | `true` | Reservado para sugerencia de respaldo MBI. |
| `quantifier_elimination` | `true` | Cuando es `false`, `project_onto_shared` de MBI omite QE y devuelve la fórmula original. Se preserva la corrección de McMillan (`A ⇒ I`); la mitad `I ∧ B ⇒ ⊥` se degrada. |
| `max_projection_vars` | `100` | Rechaza la proyección MBI cuando el conjunto de eliminación es mayor — exponencial en algunas teorías. |

**Receta — montículos grandes**:

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # ~30% de reducción en el codificador
max_projection_vars  = 50         # abortar antes ante explosión combinatoria
```

---

## StaticVerificationConfig — límites / seguridad {#staticverificationconfig-bounds-safety}

**Propietario**: `verum_smt::static_verification::StaticVerifier`.

**Usado por**: eliminación en tiempo de compilación de comprobaciones en
tiempo de ejecución (controlado internamente mediante `CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination`).

| Campo | Predeterminado | Efecto |
|-------|---------------:|--------|
| `timeout_ms` | `30 000` | Tiempo de reloj global para toda la pasada del verificador. |
| `constraint_timeout_ms` | `100` | Presupuesto del solucionador por restricción — activa la degradación controlada (la restricción permanece en el CFG en tiempo de ejecución en lugar de eliminarse). |
| `enable_proofs` | `true` | Solicita generación de pruebas al solucionador. |
| `enable_unsat_cores` | `true` | Extrae núcleos insatisfacibles mínimos para diagnósticos. |
| `minimize_cores` | `true` | Itera para encontrar un núcleo *mínimo* (más costoso). |
| `enable_caching` | `true` | Búsquedas en caché de pruebas entre ejecuciones. |
| `max_cache_size` | `10 000` | Límite LRU en la caché de pruebas. |
| `enable_parallel` | `false` | Reservado — los contextos actuales del adaptador del solucionador no son `Send`/`Sync`. |
| `num_workers` | `cpus().max(4)` | Reservado. Tiene un mínimo de 4, por lo que una máquina de 2 núcleos sigue registrando 4. |
| `auto_tactics` | `true` | Usa la selección automática de tácticas del solucionador al construir solucionadores. |
| `memory_limit_mb` | `Some(4096)` | Techo de memoria para todo el proceso — consulta la [disciplina de alcance de parámetros](#parameter-scope-discipline) para saber por qué es global y no por solucionador. |

---

## Motor de punto fijo — cláusulas de Horn y relaciones recursivas {#fixedpoint-engine-horn-clauses-and-recursive-relations}

La API de integración en Rust `verum_smt::fixedpoint::FixedPointEngine` resuelve
cláusulas de Horn restringidas (CHC) y relaciones recursivas sobre el solucionador
interno de punto fijo del compilador. Registrar una relación transfiere
su declaración al motor y devuelve un identificador compartido. La declaración
conserva los tipos exactos de sus argumentos, incluidos los anchos de vectores de bits
y los géneros nombrados (*named sorts*). Los hechos preservan los valores literales;
las cláusulas de Horn vinculan universalmente sus variables declaradas y conservan sus
restricciones. `RecursivePredicate.vars`, `DatalogRule.vars` y `CHC.vars` declaran
esos ligadores explícitamente; las constantes simbólicas no declaradas se rechazan.
Cada premisa recursiva y cada guarda participan en la implicación. Las definiciones
recursivas se validan por completo antes de instalar sus reglas. Registrar una relación
por sí sola no añade hechos. Por tanto, un ciclo recursivo sin semilla no deriva nada
en el punto fijo mínimo.

Para una consulta de derivabilidad, `Sat` significa que el átomo consultado se deduce
de las reglas registradas, y `Unsat` significa que no. `Unknown` no es concluyente;
no debe descargar una obligación de prueba. Establece los límites del motor y de
recursos mediante parámetros del motor independientes del solucionador pasados a `set_params`.
La respuesta de un solucionador no es un certificado de prueba comprobado por el núcleo.

`validate_solution` comprueba una interpretación propuesta completa frente a cada
regla original, aserción de contexto y propiedad global suministrada. Cada relación
tiene parámetros simbólicos explícitos y distintos en el orden de argumentos registrado.
Su cuerpo debe ser una fórmula de teoría libre de cuantificadores sobre esos parámetros;
se rechazan las referencias a predicados recursivos, los símbolos libres y las
definiciones ocultas de funciones. Las interpretaciones faltantes o desconocidas y los
tipos de argumentos incompatibles son errores. Una aserción de contexto falsa se
comprueba como obligación, en lugar de asumirse para hacer vacua toda prueba.

La validación utiliza un solucionador nuevo y solo acepta cuando toda obligación negada
es insatisfacible. `validate_solution_with_config` acepta una `ContextConfig` para
esta comprobación; un resultado desconocido conserva su motivo como error. La aceptación
establece una sobreaproximación inductiva, no el punto fijo mínimo ni la corrección del
programa fuente. Las respuestas brutas de las consultas se exponen por separado y no se
convierten en soluciones vacías. Un cuerpo de predicado como `x >= 0` es una propiedad
de los estados de esa relación, no un invariante global incondicional.

`RecursiveProgramVerifier.verify_recursive_program` comprueba un `RecursiveProgram`
explícito: declaraciones de relaciones, reglas de Horn y valores `VerificationCondition`
cuantificados universalmente. Cada condición vincula sus entradas, salidas y variables
intermedias, especifica hipótesis de relaciones alcanzables y restricciones de camino,
y enuncia la aserción requerida. Todas las relaciones se registran antes que las reglas,
lo que permite la recursión mutua. Las definiciones o condiciones de seguridad faltantes,
las relaciones desconocidas, las variables no vinculadas y los tipos incompatibles son
errores; una relación intencionadamente vacía necesita una regla explícita con guarda falsa.

El verificador reduce la negación de cada aserción a una relación de violación nueva.
Devuelve `Verified` solo cuando toda violación es inalcanzable, o `Refuted` con el
índice de la condición fallida y cualquier respuesta bruta del backend. Un resultado
desconocido es un error, incluido el agotamiento de recursos. Cada llamada utiliza un
motor nuevo para que modelos anteriores y registros fallidos no puedan afectar a
comprobaciones posteriores. `verify_recursive_program_with_params` acepta parámetros del
motor de punto fijo y de recursos; la llamada predeterminada usa el algoritmo
CHC SPACER y el tiempo límite estándar de verificación.

Esto constituye corrección parcial del modelo suministrado. Quien llama debe establecer
que sus reglas cubren el programa real y que sus condiciones expresan el contrato
previsto. La terminación es una comprobación separada sobre el modelo explícito de
autollamadas y la función de rango; ninguno de los dos resultados establece
correspondencia con el código fuente ni proporciona un certificado comprobado por el núcleo.

Esta es una API de integración con el solucionador en Rust, no una anotación en código fuente Verum.

---

## SubsumptionConfig — aspectos internos de subtipado de refinamiento {#subsumptionconfig-refinement-subtyping-internals}

**Propietario**: `verum_smt::subsumption::SubsumptionChecker`.

| Campo | Predeterminado | Efecto |
|-------|---------------:|--------|
| `cache_size` | `10 000` | Límite LRU en la caché de resultados. |
| Tiempo límite por consulta | `100` ms | Presupuesto de verificación por consulta en `SubsumptionConfig`. **Actualizado dinámicamente** siempre que cambie `RefinementConfig.timeout_ms` o `[verify].solver_timeout_ms` para que el nuevo presupuesto surta efecto de inmediato. |

Esta es una estructura interna; normalmente no la configuras
directamente — `[verify].solver_timeout_ms` y `RefinementConfig.timeout_ms` se propagan aquí.

---

## Funciones de rango sobre transiciones con guarda {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` acepta parámetros simbólicos explícitos,
un predicado de dominio, argumentos sucesores con guarda y una `ContextConfig`. Demuestra
que el dominio implica tanto un rango entero no negativo como la restricción adicional
del candidato. Para cada transición, el dominio y la guarda de camino deben implicar que
los argumentos sucesores simultáneos permanecen en el dominio y hacen decrecer
estrictamente el rango. La restricción adicional se demuestra, nunca se asume para
ocultar contraejemplos.

Solo `Unsat` de cada obligación negada cuenta como éxito. `false` refuta el rango
candidato; no demuestra la no terminación. `Unknown` del solucionador y los modelos mal
formados devuelven errores. Los parámetros deben ser constantes simbólicas distintas, y
cada sucesor debe tener exactamente el género correspondiente. Los ajustes de recursos se
aplican a cada obligación.

`RecursiveProgramVerifier::verify_termination` usa el mismo comprobador con los
parámetros explícitos de la función y sus autollamadas con guarda. Estas son API de
modelo en Rust; no certifican cuerpos fuente arbitrarios, aristas recursivas omitidas,
recursión mutua, semántica de desbordamiento entero ni reproducción en el núcleo. Los
adaptadores de código fuente deben suministrar cada transición relevante y dar cuenta de
la ejecución intermedia.


### Comprobación de cuerpos de bucle estructurados {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` comprueba un predicado de entrada explícito,
un invariante, un cuerpo, una condición de salida y una poscondición. La inicialización
debe deducirse del predicado de entrada y de los tipos escalares declarados. La
preservación comprueba el invariante en el estado sucesor real, y la suficiencia de
salida comprueba la poscondición. `verify_termination_in_domain` usa el mismo descenso
de cuerpo y el verificador de rango compartido para demostrar no negatividad, cierre
del dominio y decrecimiento estricto. Quien llama debe establecer también la entrada en
el dominio suministrado.

El cuerpo soportado consiste en expresiones de tipo `Int` y `Bool`, asignaciones
secuenciales, enlaces locales de ámbito simple, bloques y ramas condicionales. Cada
asignación lee el estado precedente. Las ramas se fusionan mediante expresiones
condicionales tipadas, preservando ambos caminos sin enumerar combinaciones de caminos;
las colas de bloque y los enlaces ocultos por sombreado conservan su significado léxico.
Las sumas, restas, multiplicaciones y negaciones ejecutadas deben permanecer dentro de
los límites de enteros con signo de 64 bits en cada paso intermedio. Las condiciones de
ramas y cortocircuitos booleanos resguardan estas obligaciones de seguridad. Los términos
de especificación emplean aritmética entera matemática sobre estados fuente acotados.

Los nombres desconocidos, los tipos incompatibles y los efectos no soportados devuelven
errores. Las llamadas, mutaciones de referencias o agregados, bucles anidados,
transferencias tempranas de control, guardas de patrones, división, resto y operaciones
bit a bit requieren semántica adicional y son rechazados. La API heredada
`verify_loop_invariant` no proporciona ninguna suposición de entrada más allá de los
tipos; `verify_termination` no proporciona ni una restricción de dominio ni una condición
de salida. Ninguna infiere suposiciones faltantes a partir del invariante o rango
candidato. Estas API en Rust verifican el fragmento de AST soportado; no certifican
salidas arbitrarias del compilador ni producen certificados de núcleo.


### Condiciones de marco escalares {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` utiliza la misma transición fuente comprobada
para demostrar que toda variable de estado fuera de la lista `modifies` conserva su
valor original al retornar. Comprueba el cuerpo completo, incluidos bloques anidados,
ramas, variables locales con ámbito y seguridad aritmética intermedia. La API de
conveniencia `verify_frame_condition` asume solo los tipos declarados en la entrada. Los
nombres desconocidos en la lista `modifies` son errores, y permitir que cambie cada
variable no omite la validación del cuerpo. Solo tiene éxito una obligación demostrada;
los contraejemplos y los resultados no concluyentes del solucionador son errores.

Este es un marco de estado posterior para el fragmento escalar soportado. Una escritura
temporal seguida de restauración puede satisfacerlo. No es una garantía de huella de
escritura, alias en montículo ni interferencia concurrente; las llamadas y los efectos de
memoria necesitan su propia semántica comprobada antes de que estas API puedan aceptarlos.

---

## BisimulationConfig — equivalencia coinductiva {#bisimulationconfig-coinductive-equivalence}

**Propietario**: `verum_smt::coinductive::BisimulationChecker`.

**Alcance**: el comprobador de observaciones a nivel de expresiones en Rust. Un esquema
de tipo fuente por sí solo no puede establecer un punto fijo máximo ni productividad.

| Campo | Predeterminado | Efecto |
|-------|---------------:|--------|
| `max_depth` | `100` | Tope estricto en el despliegue de destructores recursivos. El agotamiento devuelve `Unknown`. |
| `timeout_ms` | `30 000` | Presupuesto del solucionador por consulta. |
| `generate_counterexamples` | `true` | Cuando es `false`, deja la ranura de contraejemplo en `None` para ahorrar trabajo de formateo — útil cuando solo necesitas la respuesta booleana. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` comprueba observaciones finitas; el agotamiento no es concluyente. `CoinductiveHypothesis` no puede descargar observaciones recursivas no resueltas. `GreatestFixpoint` requiere un modelo resuelto y devuelve un resultado desconocido en la API de solo expresiones. `Hybrid` conserva estas limitaciones. |

### Coinducción sobre un modelo tipado {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` comprueba una relación candidata `R`
sobre estados simbólicos emparejados. Las representaciones de estado izquierda y derecha
pueden tener géneros distintos; cada estado inicial y cada sucesor deben conservar el
género de su lado. Cada par de observaciones debe tener géneros coincidentes.

El modelo suministra estados iniciales, pares de observaciones y pares sucesores.
`verify(ContextConfig)` descarga estas obligaciones:

1. El par inicial pertenece a `R`.
2. Todo par en `R` tiene observaciones iguales, para **cada** par de observaciones.
3. Todo par sucesor de cada par en `R` pertenece a `R`.

En conjunto, las dos últimas obligaciones enuncian `R ⊆ F(R)`, donde `F` conjuga la
igualdad de observaciones con la pertenencia de todos los pares sucesores en su argumento
de relación. Ese argumento aparece solo positivamente, por lo que `F` es monótono. La
coinducción da entonces la pertenencia del par inicial en el punto fijo máximo de `F`.
Las expresiones pueden depender de ambos estados simbólicos: este es un modelo de su
comportamiento conjunto, no una suposición de implementaciones independientes.

Cada obligación se comprueba preguntando si su negación es satisfacible. Solo `Unsat` la
descarga. `CandidateRefuted` identifica la obligación fallida e incluye un contraejemplo
del solucionador cuando está disponible; un candidato fallido no demuestra que los
estados iniciales no sean equivalentes. `Unknown` sigue sin ser concluyente, y la política
de recursos configurada se aplica a cada consulta al solucionador.

Esto establece un teorema sobre el modelo suministrado. Conectar las observaciones y
sucesores con la ejecución fuente real, demostrar la productividad y reproducir la
evidencia en el núcleo de pruebas de Verum son obligaciones separadas. El comprobador de
solo expresiones no construye esa correspondencia automáticamente.

---

## SepLogicConfig — lógica de separación {#seplogicconfig-separation-logic}

**Propietario**: `verum_smt::separation_logic::SepLogicEncoder`.

**Usado por**: verificación de forma del montículo (listas enlazadas, árboles,
predicados de grafos).

| Campo | Predeterminado | Efecto |
|-------|---------------:|--------|
| `entailment_timeout_ms` | `5 000` | Presupuesto del solucionador por implicación (*entailment*). |
| `max_unfolding_depth` | `10` | Límite en el despliegue de predicados recursivos (`ListSeg`, `TreePred`). |
| `enable_frame_inference` | `true` | Controla `infer_frame`; cuando es `false`, devuelve un fallo tipado para que quienes solo necesitan validez de implicación omitan el cálculo residual (~30% de reducción en el codificador en montículos grandes). |
| `enable_symbolic_execution` | `true` | Reservado — característica aún no activada de forma predeterminada en el codificador. |
| `enable_caching` | `true` | Reservado — existe la infraestructura de caché de codificación pero aún no se lee. |

---

## UnsatCoreConfig — extracción de núcleo mínimo {#unsatcoreconfig-minimal-core-extraction}

**Propietario**: `verum_smt::unsat_core::UnsatCoreExtractor`.

**Usado por**: informe de errores de tipos de refinamiento (¿qué cláusulas se
contradicen?), depuración de búsqueda de pruebas.

| Campo | Predeterminado | Efecto |
|-------|---------------:|--------|
| `minimize` | `true` | Itera para encontrar un núcleo *mínimo*. |
| `quick_extraction` | `false` | Intercambia minimalidad por velocidad — devuelve el primer núcleo insatisfacible que encuentre el solucionador. |
| `max_iterations` | `100` | Límite en el número de iteraciones de minimización. |
| `timeout_ms` | `Some(10 000)` | Presupuesto del solucionador por extracción — integrado en el mismo `Params` que fija `unsat_core: true`. |
| `proof_based` | `false` | Usa la API de pruebas del solucionador en lugar del seguimiento de suposiciones — más lento pero más preciso. |

---

## ParallelConfig — portafolio + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

**Propietario**: `verum_smt::parallel::ParallelSolver`.

**Usado por**: modos `@verify(thorough)` y `@verify(certified)` — múltiples
trabajadores del solucionador compiten para descargar el mismo objetivo.

| Campo | Predeterminado | Efecto |
|-------|---------------:|--------|
| `num_workers` | `cpus()` | Número de hilos trabajadores. |
| `strategies` | `default_strategies()` | Lista de estrategias por trabajador (lógica, tácticas, semilla). |
| `timeout_ms` | `Some(30 000)` | Tiempo límite global. |
| `enable_sharing` | `true` | **Puerta más amplia** — debe ser true para *cualquier* intercambio entre trabajadores. |
| `enable_lemma_exchange` | `true` | Puerta por característica; solo surte efecto cuando `enable_sharing` también es true. |
| `race_mode` | `true` | El primero en terminar detiene a los demás. |
| `lemma_exchange_interval_ms` | `500` | Con qué frecuencia intercambian cláusulas aprendidas los trabajadores. |
| `max_lemmas_per_exchange` | `10` | Límite del tamaño de carga útil por ronda. |
| `enable_cube_and_conquer` | `false` | Particionamiento del espacio de búsqueda. |
| `cubes_per_worker` | `4` | Objetivo de partición. |

**Receta — verificación determinista**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # sin comunicación cruzada
race_mode       = false   # todos los trabajadores terminan; resultado estable
num_workers     = 1       # un solo hilo para reproducibilidad total
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**Propietario**: `verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer` (subsistema de optimización módulo teorías).

**Usado por**: optimización módulo teorías (refinamiento de mejor esfuerzo,
resolución de restricciones blandas ponderadas).

| Campo | Predeterminado | Efecto |
|-------|----------------|--------|
| `incremental` | `true` | Controla la manipulación de ámbitos `push` / `pop`. Cuando es `false`, push/pop son operaciones nulas (emparejadas para mantener la pila equilibrada). |
| `max_solutions` | `Some(100)` | Tope para la enumeración del frente de Pareto. No es ilimitado — un frente más ancho que 100 se trunca. |
| `timeout_ms` | `Some(30 000)` | Presupuesto del solucionador por consulta. |
| `enable_cores` | `true` | Extrae núcleos insatisfacibles para depurar restricciones blandas. |
| `method` | `Lexicographic` | `Lexicographic` (priorizado) / `Pareto` (frontera) / `Independent` / `Box` (caja delimitadora). |

---

## CacheConfig — caché de resultados de verificación {#cacheconfig-verification-result-cache}

**Propietario**: `verum_smt::verification_cache::VerificationCache`.

**Usado por**: reutilización de resultados SMT entre compilaciones (`.verum/verify-cache`).

| Campo | Predeterminado | Efecto |
|-------|---------------:|--------|
| `max_size` | `2 000` | Límite de entradas. |
| `max_size_bytes` | `524_288_000` (`500 MB`) | Límite de memoria (bytes `u64`). |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }` (`30 days`) | Caducidad de resultados (tabla TOML `std::time::Duration`). |
| `statistics_driven` | `true` | Cuando es `false`, almacena todo en caché. Cuando es `true`, condiciona las inserciones a las estadísticas del solucionador. |
| `min_decisions_to_cache` | `1 000` | ≥ este número de decisiones SMT → almacenar en caché. |
| `min_conflicts_to_cache` | `100` | ≥ este número de conflictos → almacenar en caché. |
| `min_solve_time_ms` | `100` | ≥ este tiempo transcurrido → almacenar en caché. |
| `distributed_cache` | `None` | Tabla `DistributedCacheConfig` opcional (`{ s3_url, cache_dir, trust, verify_signatures }`); para una cadena de URL simple, usa `[verify].distributed_cache` de nivel superior. |

El almacenamiento en caché guiado por estadísticas solo se activa para quienes
enrutan mediante `VerificationCache::insert_with_stats`. La ruta predeterminada
`get_or_verify` usa `insert` incondicional, por lo que los umbrales de estadísticas
anteriores solo se aplican cuando quien llama proporciona estadísticas explícitamente.

---

## Disciplina de alcance de parámetros {#parameter-scope-discipline}

La capa SMT tiene tres alcances de parámetros distintos que **no son
intercambiables** — ni siquiera para la misma clave de parámetro:

| Alcance | Mecanismo | Persistencia |
|---------|-----------|--------------|
| Global | Parámetro de ejecución global del proceso | Todo el proceso; prevalece la llamada más reciente. |
| Contexto | Opciones de construcción del contexto de verificación | Se aplica al inicializar un nuevo contexto. |
| Consulta | Parámetros de solucionador por consulta | Acotado a una única invocación de comprobación. |

La ubicación verificada de ámbito por control de verificación:

| Control | Global | Contexto | Consulta |
|---------|:------:|:--------:|:--------:|
| Techo de memoria (`memory_limit_mb`) | Soportado | Ignorado | Enruta mal las consultas |
| Semilla de reproducibilidad | Soportado | Parcial | Soportado |
| Selección automática de tácticas (`auto_tactics`) | Soportado | Soportado | No soportado |
| Generación de pruebas (`enable_proofs`) | Soportado | Soportado | No soportado |
| Tiempo límite (`timeout_ms`) | Parcial | Soportado | Soportado |
| Extracción de núcleos insatisfacibles (`enable_unsat_cores`) | No soportado | Soportado | Soportado — debe integrarse en el mismo lote de parámetros que el tiempo límite |
| Estrategia de cuantificadores | n/a | n/a | Soportado (opción por consulta) |

:::warning{title="No confíes en tu intuición"}
Un parámetro que parece configurable en cualquier alcance con frecuencia
no lo es. El comportamiento de ignorar en silencio del adaptador significa que
una elección incorrecta produce un modo de fallo donde «la configuración parece
funcionar» y solo aparece bajo carga (`memory_max_size` es el ejemplo
canónico: fijarlo en `Config` deja que la compilación tenga éxito, pero el
adaptador ignora el límite; fijarlo en `Solver` hace que el adaptador enrute
mal consultas sencillas).

Si vas a añadir un nuevo parámetro al verificador, **verifícalo empíricamente**
en cada alcance antes de hacer commit. La suite de conformidad del verificador
incluye pruebas de regresión para cada parámetro enlazado de este modo.
:::

### Las llamadas a parámetros del solucionador son destructivas {#solver-parameter-calls-are-destructive}

Un detalle sutil en la frontera del adaptador: aplicar un conjunto de parámetros
a una instancia viva del solucionador *reemplaza* su estado de parámetros actual.
El verificador combina cada parámetro configurable por solucionador en una sola
aplicación por lotes por consulta, de modo que dos llamadas adyacentes no puedan
borrar accidentalmente la configuración de la otra. La suite de conformidad tiene
una prueba de regresión que fija este comportamiento de combinación.

---

## Flujos de trabajo habituales {#common-workflows}

### Sensible a la latencia (IDE / al escribir) {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # más barato

[verify.solver.cache]
max_size          = 100_000  # ventana de reutilización más grande
ttl               = { secs = 604_800, nanos = 0 }  # 7 días (tabla std::time::Duration; o fija [verify].cache_ttl = "7d")
```

### CI / compilaciones de producción {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # eliminar el no determinismo heurístico
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # determinismo
race_mode         = false
num_workers       = 1
```

### Depuración profunda de pruebas {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # lento pero preciso
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # sin reutilización de ámbitos — estado limpio por consulta
```

### Ultraconservador (lanzamiento / artefactos certificados) {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## Telemetría e inspección {#telemetry-inspection}

Después de una compilación con `verum build --smt-stats` o una ejecución de
`verum verify`, inspecciona lo que realmente logró cada ajuste:

```bash
verum smt-stats              # legible por humanos
verum smt-stats --json       # legible por máquinas
verum smt-stats --reset
```

La salida incluye el total de objetivos, el tiempo promedio y total de resolución,
los resultados, los conteos de despacho por estrategia, el estado de la
validación cruzada y, por teoría, los conteos de objetivos, los porcentajes
resueltos y los milisegundos promedio. Úsala para validar que un cambio de
ajuste tuvo el efecto esperado antes de confirmar el manifiesto.

---

## Véase también {#see-also}

- **[Arquitectura → Integración SMT](/es/docs/architecture/smt-integration)** —
  cómo fluyen las configuraciones desde la sesión hasta el solucionador.
- **[Referencia → verum.toml](/es/docs/reference/verum-toml)** —
  esquema completo de `[verify]`.
- **[Verificación → Enrutamiento SMT](./smt-routing.md)** —
  lógica de selección de backend por teoría.
- **[Verificación → Rendimiento](./performance.md)** —
  compromisos entre coste y completitud entre estrategias.
- **[Verificación → Flujo de trabajo CLI](./cli-workflow.md)** —
  anulaciones por invocación y gestión de presupuestos.
