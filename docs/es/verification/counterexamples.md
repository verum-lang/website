---
sidebar_position: 8
title: Contraejemplos
description: "Documentación de Verum: Contraejemplos."
locale: "es"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
slug: "/es/docs/verification/counterexamples"
---

# Contraejemplos {#counterexamples}

> Cuando el solucionador no puede demostrar una obligación, devuelve `sat` sobre
> el objetivo negado — una asignación concreta de valores que viola
> la afirmación. Verum convierte esos modelos sin procesar en **contraejemplos
> accionables** que señalan valores reales en el código del usuario.

Los contraejemplos son el equivalente en el sistema de pruebas a un fallo de
prueba con una entrada registrada. Entender qué contiene uno, cómo
se extrae y cómo se minimiza marca la diferencia entre
una solución rápida y pasar la mañana descifrando volcados de modelos del solucionador.

---

## Inicio rápido {#quick-start}

Verifique una función total de diferencia no negativa (`non_negative_diff`) con
`@verify(formal)` para que no exista ningún contraejemplo para `ensures result >= 0`:

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. Cuándo se emite un contraejemplo {#1-when-a-counterexample-is-emitted}

| Estrategia | ¿Emite un contraejemplo del solucionador al fallar? |
|---|---|
| `runtime` | No — las aserciones en tiempo de ejecución entran en pánico con el valor infractor durante la ejecución. |
| `static` | Sin modelo SMT — se informan diagnósticos sintácticos y de flujo de datos sin invocar al solucionador. |
| `fast` / `complexity_typed` / `formal` | Sí — cuando el solucionador devuelve `sat` sobre el objetivo negado, `verum verify` informa el contraejemplo extraído. |
| `proof` | Sin modelo SMT salvo que una táctica delegue en SMT; los fallos de táctica informan la táctica que falla y el objetivo residual. |
| `thorough` / `reliable` / `certified` | Sí — ante `sat`, informa el contraejemplo extraído (y marca cualquier desacuerdo de validación cruzada). |
| `coherent_static` / `coherent_runtime` / `coherent` | Sí en obligaciones α descargadas por SMT; los fallos de monitor ε o de coherencia informan su propio diagnóstico de coherencia. |
| `synthesize` | Sin modelo de contraejemplo; la síntesis informa cuando ningún cuerpo candidato satisface la especificación. |

Las obligaciones que devuelven `unknown` (el solucionador agotó el tiempo o alcanzó su
límite de recursos) NO producen contraejemplos — el solucionador no pudo
decidir, por lo que no se construyó ninguna instancia infractora. Un
resultado `unknown` se informa por separado con un diagnóstico que lo
distingue de `sat`.

---

## 2. Anatomía de un contraejemplo {#2-anatomy-of-a-counterexample}

Cuando `verum verify` encuentra un contrato falsificable o una obligación
de seguridad, renderiza el modelo extraído mediante
`CounterExample::format_with_suggestions`:

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

Cada contraejemplo renderizado tiene hasta tres bloques:

1. **Asignaciones de variables** (`Counterexample:`) — pares `name = value`
   ordenados extraídos del modelo del solucionador (se omite cuando la
   obligación violada contiene solo constantes).
2. **Restricción violada** (`Violates:`) — el texto de la obligación que el
   modelo falsifica.
3. **Sugerencias** (`Suggestions:`) — correcciones opcionales en lenguaje
   claro derivadas de la restricción violada y las asignaciones.

---

## 3. Informes por CLI y JSON {#3-cli-and-json-reporting}

`verum verify` imprime los contraejemplos directamente en su informe de terminal
al fallar (saliendo con código `105`). Para capturar los mismos resultados en
JSON legible por máquina para paneles de CI o integraciones con editores, pasa
`--export <PATH>` al verificar un archivo:

```bash
verum verify src/arith.vr --function quotient --export report.json
```

Cada entrada fallida en `results[]` incluye el modelo renderizado en su campo
de texto `counterexample`:

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

Una entrada `inconclusive` o `timeout` no lleva contraejemplo porque el
solucionador no produjo ningún modelo falsificador. Consulta
[Flujo de trabajo de CLI](./cli-workflow.md) para ver el esquema completo del
informe de `--export`.

En la capa de biblioteca Rust (`verum_smt::counterexample`), quienes llaman
pueden inspeccionar directamente los campos estructurados en `CounterExample`
(`assignments: Map<Text, CounterExampleValue>`, `description: Text`,
`violated_constraint: Text`) y clasificar violaciones de seguridad en tiempo de
ejecución mediante `FailureCategory::meta()`.

---

## 4. Flujo de extracción {#4-extraction-pipeline}

Un contraejemplo se construye en cinco etapas dentro de
`verum_smt::counterexample`.

### 4.1 Extracción del modelo y nombrado {#4-1-model-extraction-and-naming}

Cuando la capa SMT devuelve `sat`, `CounterExampleExtractor::new`
toma el modelo del solucionador y `extract(var_names, constraint)`
lo recorre una vez, conservando las constantes cuyo nombre de declaración
coincide con una de las variables solicitadas y convirtiendo cada
interpretación en un `CounterExampleValue` (`Int`, `Bool`,
`Float`, `Text`, `Array`, `Record` o `Unknown`).

La extracción y el nombrado son la MISMA pasada, no dos: `extract_value`
busca una constante POR SU NOMBRE VERUM en las declaraciones del modelo,
de modo que no hay una etapa previa sin procesar desde la cual retraducir.

Implementación: `verum_smt::counterexample::CounterExampleExtractor`
— `new(&model)` y luego `extract(&var_names, constraint)`.

### 4.2 Formato de descripción {#4-2-description-formatting}

`CounterExample::new` deriva su `description` de las
asignaciones y la restricción violada: un mapa de asignaciones vacío
produce `Constraint '<c>' is always false` y, en caso contrario, la
descripción enumera pares `name = value` en orden ordenado junto con
la restricción.

Este es un paso de formateo sobre el modelo, no una interpretación
abstracta del objetivo.

Implementación: `CounterExample::new` (su función privada
`generate_description`); renderizada para el usuario por
`CounterExample::format_with_suggestions`.

### 4.3 Minimización {#4-3-minimization}

Verum aplica la minimización en dos fases — una pura y otra
respaldada por el solucionador:

**Fase 1: minimización sintáctica** (siempre aplicada). Pasada pura
sin devoluciones de llamada (`CounterExample::minimize_syntactic`) que descarta
toda asignación cuyo nombre de variable no aparezca en la cadena de la
restricción violada. Los solucionadores SMT informan con frecuencia constantes de
predicados auxiliares que el usuario nunca escribió; la pasada sintáctica elimina
esas constantes para que el contraejemplo mencione solo las variables de las
que depende realmente la violación.

Coincidencia por límites de palabra: `x` se conserva solo cuando la restricción
contiene `x` como un token identificador completo — la coincidencia de subcadena en
`xyz` NO cuenta. Esto mantiene al podador conservador frente a
falsos negativos (los falsos positivos son baratos — conservamos una
variable no usada; los falsos negativos son errores — ocultaríamos una
relevante).

**Fase 2: minimización por depuración delta**
(`CounterExampleMinimizer::minimize`, alcanzada mediante
`CounterExampleAnalyzer::minimize`). Toma un predicado
`is_failing` suministrado por el llamador y descarta asignaciones de una en una,
conservando una variable solo cuando eliminarla hace que la obligación deje de
fallar. El predicado es donde ocurre una nueva resolución, por lo que tanto el
costo como cualquier tiempo límite por consulta pertenecen al llamador y no al
propio `CounterExampleMinimizer`.

Composición del flujo: `extract → minimize_syntactic →
minimize`. La pasada sintáctica reduce el dominio de entrada para la
pasada de depuración delta; un llamador que no suministre ningún predicado ejecuta
únicamente la sintáctica (sin costo de nueva resolución).

Las reducciones son por ASIGNACIÓN (descartar una variable y volver a probar).
El estrechamiento de valores dentro de una variable — búsqueda binaria de un entero
hacia cero, o encogimiento de una `List<T>` elemento por elemento — no está
implementado, ni tampoco un tiempo límite integrado separado en la pasada del
minimizador.

### 4.4 Sugerencias {#4-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample,
constraint)` lee el TEXTO DE LA RESTRICCIÓN y las asignaciones y
emite recomendaciones en lenguaje natural. Las reglas que tiene hoy:

- una comparación numérica cuyo testigo la viola — «Add
  precondition: require `x > 0`», nombrando la variable y la
  cota tomada de la restricción;
- una restricción que contiene `/` — comprobar división por cero;
- una restricción que menciona `length` o `size` — verificar que los índices estén
  dentro de los límites;
- en caso contrario, un único respaldo: «Add stronger preconditions to
  rule out this case».

La salida es renderizada por `CounterExample::format_with_suggestions`.

La base de reglas es una cadena fija de `if` sobre la cadena de la restricción, no
una superficie de complementos ni guiada por AST; no hay ningún módulo de reglas que
extender.

### 4.5 Clasificación por categoría de fallo {#4-5-failure-category-classification}

Cada contraejemplo lleva una etiqueta estructurada `FailureCategory`
que clasifica el modo de fallo de seguridad en tiempo de ejecución. La categoría
dirige el despacho de correcciones rápidas en el IDE, los contadores de telemetría y
los enlaces de documentación — los consumidores bifurcan sobre la categoría
en lugar de analizar la cadena de contradicción legible por humanos.

La taxonomía es **cerrada** (seis etiquetas; las adiciones son
eventos de versión del lenguaje) y se particiona en tres ejes
ortogonales mediante indicadores de clasificación. La tabla completa:

| Categoría             | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

Dos invariantes transversales están fijados por la prueba de deriva
`meta_pin_failure_category_round_trip_and_partitions`
en `verum_smt::counterexample` y aparecen como un
fallo de prueba si alguna vez divergen:

* **Aritmética ⊕ memoria** — una categoría es aritmética, de memoria,
  o ninguna de las dos (el comodín), nunca ambas. Fijado para que una futura
  categoría híbrida (p. ej. «desbordamiento en aritmética de punteros») fuerce
  una reclasificación explícita.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — igualdad exacta.
  Cada categoría con nombre tiene una guarda estructurada que el IDE puede
  ofrecer (`x != 0` para `DivisionByZero`, comprobación de límites para
  `IndexOutOfBounds`, etc.); solo el comodín `Other`
  no la tiene. Agregar una nueva categoría con nombre que carezca de patrón de
  corrección rápida aflora aquí.

Cada variante lleva un campo `display_name`
(p. ej. `"Division by Zero"`, `"Index Out of Bounds"`) que el
formato JSON de transmisión y el emisor humano comparten — fuente única de verdad
para la etiqueta de categoría legible por humanos. La implementación heredada de `Display`
que antes codificaba en duro las seis cadenas de visualización en línea
ahora se reduce a una línea que lee de la tabla
`FailureCategory::meta()`.

La categoría se expone en el formato JSON de transmisión como el campo `category`
junto con el conjunto de indicadores por variante:

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

Los complementos de IDE que desean renderizar un filtro «mostrar solo fallos
de seguridad de memoria», o un panel de CI que quiere contar por separado las
regresiones del dominio aritmético, bifurcan sobre los
indicadores de clasificación en lugar de enumerar nombres de variantes. Las nuevas
categorías se publican con sus respuestas de indicadores de clasificación
predecididas en tablas de paquetes de hechos al estilo `core_metadata`, lo que
significa que los consumidores nunca necesitan manejar rutas de respaldo de
«categoría desconocida» — cada valor `FailureCategory` que emite el entorno de ejecución
tiene un paquete de hechos completo.

---

## 5. Contraejemplos para obligaciones cuantificadas {#5-counterexamples-for-quantified-obligations}

Las afirmaciones universales (`forall x in domain. P(x)`) requieren cuidado especial.
El solucionador devuelve un único `x` que falsifica `P`; el
marco de contraejemplos lo elabora:

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

Las afirmaciones existenciales (`exists x. P(x)`) informan «no witness found
within search depth» junto con la profundidad de búsqueda utilizada; la afirmación puede
seguir siendo verdadera más allá de esa profundidad — el informe lo indica explícitamente.

---

## 6. Contraejemplos y axiomas de marco {#6-counterexamples-and-framework-axioms}

Si la prueba usa un axioma `@framework(id, "citation")`, y la
prueba falla, el diagnóstico lista la dependencia de marco:

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan.aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

Esto ayuda al usuario a distinguir «me falta un paso» de «cité
el axioma equivocado».

Consulta [Axiomas de marco](./framework-axioms.md).

---

## 7. Cuándo el solucionador devuelve `unknown` {#7-when-the-solver-returns-unknown}

No es un contraejemplo: el solucionador no pudo decidir. Causas
típicas y diagnósticos:

| Causa                              | Mitigación                                                        |
|------------------------------------|-------------------------------------------------------------------|
| Tiempo de espera agotado           | `--timeout 120` (o estrategia `Thorough`).                        |
| Explosión de aritmética no lineal  | Cambiar a `--solver portfolio` o `--mode thorough`; o descomponer manualmente. |
| Instanciación de cuantificador no acotado | Acotar el dominio del cuantificador (`forall i in 0..n`), envolver las expresiones en funciones auxiliares puras reflejadas para que la extracción automática de patrones produzca cabezas no interpretadas, o descomponer manualmente con pasos `have`. |
| Predicado nunca reflejado          | Comprobar las advertencias de reflexión — una entrada omitida nombra la hoja. |
| Combinación de teorías en una frontera difícil | Usar la estrategia Certified para competir con ambos motores. |

El diagnóstico para `unknown` es distinto de un contraejemplo —
NO afirma que la afirmación sea falsa, solo que el solucionador no pudo
concluir en ningún sentido.

---

## 8. Exploración interactiva de contraejemplos {#8-interactive-counterexample-exploration}

`verum verify --interactive` escanea el proyecto, lista los archivos
con problemas de verificación y ofrece un pequeño intérprete interactivo sobre ellos:

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

Así que el bucle es de reverificación por ARCHIVO con un presupuesto mayor, además de
un recordatorio de tácticas. Los subcomandos interactivos por obligación sobre un
contraejemplo (`show failed`, `explain <n>`, `reduce <var>`, `trace`) no están
implementados.

Implementación: `verum_cli::commands::verify::execute_interactive`.

---

## 9. Qué NO son los contraejemplos {#9-what-counterexamples-are-not}

- **No son pruebas unitarias.** Ejecutar la función con el valor del contraejemplo
  puede o no fallar en ejecución; el contraejemplo es un contraejemplo
  lógico a la *especificación*, no necesariamente un
  fallo en tiempo de ejecución.
- **No se garantiza que sean mínimos.** La minimización sintáctica descarta
  únicamente las variables no referenciadas, y la depuración delta por
  asignación no reduce valores escalares o de lista individuales hacia cero
  (y cualquier nueva resolución se rige por el `--timeout` del llamador). Para
  obligaciones grandes, los valores informados pueden ser aún reducibles.
- **No son una prueba de `P(x)` para todo otro `x`.** Un contraejemplo
  demuestra `¬∀ P`, es decir, existe un falsificador. NO
  dice «casi todas las entradas falsifican».
- **No son estables entre versiones del solucionador.** Diferentes adaptadores del solucionador
  pueden elegir distintos modelos para la misma consulta falsificable (`sat`); el contraejemplo
  informado es el que llegó primero en la carrera del portafolio.

---

## 10. Extensiones {#10-extensions}

- **Depuración delta a nivel de AST**: minimizar el
  programa, no solo las entradas, para aislar la contradicción.
- **Comparación de contraejemplos**: cuando una prueba empieza a fallar, comparar
  el nuevo contraejemplo con el último conocido como válido.
- **Reproducción de contraejemplos**: tratar el contraejemplo como una
  semilla de prueba por propiedades; conectarlo a `verum run` para
  ejercitar la máquina concreta.
- **Contraejemplos para objetivos ricos en cuantificadores**: informe mejorado de
  skolemización para que los fallos «exists x» nombren la
  cota del cuantificador en lugar de una constante de Skolem sintética.
- **Integración con IDE**: contraejemplos como descripciones emergentes en línea
  en VS Code (consulta [LSP](../tooling/lsp.md)).

---

## Véase también {#see-also}

- [Enrutamiento SMT](./smt-routing.md) — qué motor produjo el
  veredicto `sat`.
- [Pruebas](./proofs.md) — cuando escribes una prueba, en su lugar se muestran
  la táctica que falla y su objetivo residual.
- [Ajuste de rendimiento](./performance.md) — cómo
  perfilar y acelerar la verificación.
- [Flujo de trabajo de CLI](./cli-workflow.md) — banderas de contraejemplos en
  contexto.
