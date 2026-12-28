---
sidebar_position: 12
title: Ajuste de rendimiento
description: "Documentación de Verum: Ajuste de rendimiento."
locale: "es"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/es/docs/verification/performance"
---

# Rendimiento de la verificación {#verification-performance}

> El tiempo de verificación es un recurso fundamentalmente distinto del tiempo de compilación o del tiempo de ejecución. Esta página es la guía de solución de problemas para «mi prueba es lenta» — cubre los costes de la taxonomía de teorías, los costes de despliegue de reflexión, los disparadores de instanciación de cuantificadores, la política de caché y patrones concretos de remediación.

Si su ejecución de `verum verify` termina en segundos, esta página aún no es para usted. Si tarda minutos, horas o no logra terminar, empiece aquí.

:::note{title="Indicadores de CLI en esta página"}
Cada indicador mencionado en esta página —`--profile`, `--profile-obligation`, `--show-cost`, `--dump-smt`, `--solver-protocol`, `--check-smt-formula`, `verum smt-stats`— forma parte de la superficie CLI distribuida.
:::

---

## Inicio rápido {#quick-start}

Factorice las comprobaciones críticas para la verificación en pequeños auxiliares lineales para que el solucionador demuestre los invariantes rápidamente sin explosión no lineal:

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. Dónde se consume el tiempo de verificación {#1-where-verification-time-goes}

Toda obligación atraviesa cinco etapas:

1. **Emisión** — construcción de obligaciones a nivel de IR en `verum_types`. Económica. O(tamaño del cuerpo de la función).
2. **Traducción** — IR → SMT-LIB mediante `verum_smt::translate`. Lineal en el tamaño de la proposición, más un axioma definicional por cada función reflejada que la proposición alcance.
3. **Enrutamiento** — clasificación de capacidades. Económica, O(1) sobre la mezcla de teorías de la fórmula traducida.
4. **Resolución** — el coste dominante para la mayoría de las obligaciones. No lineal en el tamaño de la fórmula; exponencial en el peor caso.
5. **Validación cruzada y comprobaciones del núcleo** — bajo `Certified`, ejecutar técnicas de verificación ortogonales añade tiempo de reloj real del solucionador; comprobar términos de prueba nativos cerrados (`.vproof` / `verum-native/1`) en `verum_kernel` es lineal en el tamaño del término (tenga en cuenta que `replay_smt_cert` valida campos del envoltorio y devuelve `Err(KernelError.UnsupportedSmtCertificate)` en lugar de reproducir trazas opacas del solucionador).

Use `verum verify FILE --profile-obligation` para sacar a la luz hasta las diez obligaciones más lentas, y `verum smt-stats` / `verum smt-stats --json` para el enrutamiento agregado y las estadísticas por teoría.

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. Perfil de coste de la taxonomía de teorías {#2-theory-taxonomy-cost-profile}

Bajo `--solver auto`, el enrutador elige el backend más económico para cada clase de teoría. Presupuestos típicos del solucionador por obligación en cada clase de teoría:

| Teoría                     | Tiempo típico por obligación | Backend              | Coste de escalado                    |
|----------------------------|------------------------------|----------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                      | adaptador primario   | Raro; si ocurre, reflejar.           |
| LRA (reales lineales)      | 5–30 ms                      | adaptador primario   | Salto no lineal.                     |
| Vector de bits (< 64 bits) | 5–20 ms                      | adaptador primario   | Explosión de anchura en 256+.        |
| Arreglos + LIA             | 10–50 ms                     | adaptador primario   | Extensionalidad ~ 200 ms.            |
| Cadenas (básicas)          | 20–200 ms                    | adaptador con cadenas | Las cadenas cuantificadas pueden llegar a segundos. |
| Aritmética no lineal       | 50–5,000 ms                  | adaptador con NLA    | Muy dependiente del grado.           |
| Cuantificadores FMF        | 100–10,000 ms                | adaptador con FMF    | Acotar dominios o usar auxiliares puros; suele reducir 10×. |
| Mixta + cuantificadores    | 500+ ms                      | Portafolio           | Las mayores ganancias provienen de pistas de reflexión. |

Si su obligación se encuentra en las dos filas superiores, ya es rápida. Si se encuentra en las dos inferiores, aplican los patrones de remediación de §5.

---

## 3. Qué cuesta la reflexión {#3-what-reflection-costs}

La reflexión es automática: una función pura, parametrizada y de una sola expresión cuyo cuerpo está dentro del fragmento traducido se convierte en un `declare-fun` más un axioma definicional cuantificado universalmente. No hay ningún ajuste de despliegue que mover, porque no existe codificación recursiva: una función que se llama a sí misma simplemente no se refleja.

Coste por función reflejada:

- **Una definición.** Una igualdad cuantificada que el solucionador instancia bajo demanda. Insignificante por sí sola.
- **Sus declaraciones.** Los tipos de parámetros opacos y cualquier proyección de campo o método que utilice el cuerpo añaden líneas `declare-sort` / `declare-fun`, deduplicadas en todo el módulo.
- **Sus llamadores.** Un predicado compuesto es una llamada, no una copia: el coste de `a() && b()` son las dos definiciones más una adicional, no sus cuerpos expandidos en línea.

Lo que realmente se vuelve costoso es el lado del objetivo: cuantificadores en el cuerpo de un predicado y aritmética no lineal debajo de ellos.

**Patrones de solución**:

1. Mantenga las hojas pequeñas y sin cuantificadores. Una proyección de campo o una comparación es gratuita; un `forall` en un cuerpo no lo es.
2. Cuando un predicado deba ser recursivo, déjelo sin reflejar y declare lo que garantiza como `requires` / `ensures` explícitos. La obligación se vuelve visible en lugar de quedar silenciosamente sin restricciones.
3. Si un objetivo no cierra, ejecute con `VERUM_TRACE_PROOFS=1` antes de ajustar nada: un objetivo no demostrado causado por un predicado que nunca se reflejó luce exactamente igual que uno causado por una obligación difícil, y los remedios son opuestos.

Véase [Reflexión de refinamiento](./refinement-reflection.md) para el fragmento, los géneros (sorts) y el SMT-LIB emitido.

---

## 4. Costes de los disparadores de cuantificadores {#4-quantifier-trigger-costs}

Los cuantificadores universales (`forall x. P(x)`) son la mayor fuente individual de desbordamiento del solucionador. Los solucionadores SMT los manejan mediante *instanciación*: cada vez que el solucionador encuentra un término que coincide con un patrón de disparador, instancia el cuantificador en ese término.

El traductor de Verum (`PatternExtractor` interno en `verum_smt::translate`, que expone registros públicos `TriggerDiagnostic`) extrae disparadores automáticamente de los cuerpos de los cuantificadores — no existe un atributo manual de disparador en la sintaxis superficial. Cuando un cuerpo de cuantificador solo contiene operadores interpretados o ligadores no acotados anidados, la extracción automática de disparadores puede no encontrar un buen patrón o sobre-instanciarse hasta provocar una explosión en la búsqueda de pruebas.

**Diagnóstico**: ejecute `verum smt-stats` (o inspeccione `per_theory` en `verum smt-stats --json`) para comprobar los recuentos de objetivos por teoría y los tiempos medios de resolución.

**Patrones de solución**:

```verum
// Prefiera dominios acotados frente a cuantificadores no acotados siempre que sea posible:
ensures forall i in 0..xs.len(). xs[i] >= 0

// Envuelva expresiones aritméticas interpretadas en un auxiliar puro reflejado para que
// la extracción automática de patrones disponga de una cabeza de función no interpretada
// sobre la cual instanciar:
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// Evite cuantificadores no acotados anidados (`forall x: Int. forall y: Int. ...`);
// descomponga en lemas o inducción explícita en su lugar.
```

### 4.1 Diagnósticos de disparadores (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum aplica validación estructural a cada disparador de cuantificador extraído (`verum_smt::translate::TriggerDiagnostic`). Los disparadores se comprueban frente a tres defectos de forma —el mismo catálogo que la literatura de SMT-LIB / Simplify señala como «el disparador fallará silenciosamente al activarse»:

| Código | Defecto                                       | Solución                                                 |
|--------|-----------------------------------------------|----------------------------------------------------------|
| W502   | Sin referencias a variables ligadas           | El disparador no menciona ninguna variable del cuantificador — nunca se activa. Reestructure el cuerpo del cuantificador para que sus subtérminos referencien las variables ligadas. |
| W503   | Faltan variables ligadas                      | Cobertura parcial — algunas variables ligadas no están cubiertas por el patrón extraído. Introduzca un predicado auxiliar que cubra todas las variables ligadas o divida el cuantificador. |
| W504   | Cabeza interpretada                           | La cabeza más externa del disparador es `+` / `<=` / `=` / combinadores booleanos. Los solucionadores SMT nunca instancian sobre cabezas interpretadas — envuelva el operando en una función auxiliar pura reflejada o acote el dominio. |

La validación se ejecuta incondicionalmente sobre cada disparador extraído: un proyecto que emite miles de disparadores ve cualquier defecto estructural de inmediato. Los diagnósticos con código W llevan `tag()` + `summary()` para su consumo por el renderizador de CLI / LSP.

Ejemplo del antipatrón `W504`:

```verum
// Cabeza interpretada `+`: la extracción automática de patrones sobre `x + y`
// dispara W504 porque `+` es un operador interpretado.
ensures forall x: Int, y: Int. x + y == y + x
```

Reescritura:

```verum
// Use una función auxiliar pura reflejada para que el patrón extraído
// tenga una cabeza de función no interpretada (`sum(x, y)`).
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Recetas concretas de remediación {#5-concrete-remediation-recipes}

### 5.1 "El solucionador devolvió `unknown`" {#5-1-solver-returned-unknown}

Empiece aquí:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Si sigue devolviendo `unknown`, aplique una de estas opciones:

1. Acote los dominios de los cuantificadores (`forall i in 0..n`) o envuelva las cabezas interpretadas en funciones auxiliares puras reflejadas para que la extracción automática de disparadores produzca patrones limpios.
2. Dé a un predicado recursivo una formulación no recursiva, o déjelo sin reflejar y declare su garantía como `requires` / `ensures` explícitos.
3. Divida la obligación en subobjetivos mediante pasos `have` en un bloque de prueba estructurada.
4. Escale a `--mode thorough` (o `@verify(thorough)`) para una carrera de portafolio con mayor tiempo límite si la prueba es real pero un solucionador único falla heurísticamente.

### 5.2 "Mi prueba es lenta en CI" {#5-2-my-proof-is-slow-in-ci}

Compruebe `verum version --verbose` y `verum smt-info` en ambos lados. La deriva
de la cadena de herramientas o presupuestos de verificación distintos son las causas
más comunes de «rápido en local, lento en CI». Fije la versión exacta de la cadena
de herramientas `verum` en CI y declare presupuestos explícitos
`[verify.profiles.ci]` en `Verum.toml`:

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 "El predicado parece no significar nada" {#5-3-the-predicate-seems-to-mean-nothing}

Un objetivo sobre un predicado que nunca se reflejó no es difícil: está sin restricciones, y falla de la misma manera que una obligación genuinamente abierta. Ejecute `VERUM_TRACE_PROOFS=1` y revise primero las advertencias de reflexión: una entrada omitida nombra la hoja que la derribó. Ajustar el solucionador para un objetivo sin restricciones es tiempo invertido en la capa equivocada.

### 5.4 "Desacuerdo en el portafolio" {#5-4-portfolio-disagreement}

La estrategia `Certified` exige que ambos backends coincidan. Si discrepan:

```bash
verum verify --mode proof <target> --compare-modes
```

Esto registra el desacuerdo sin hacer fallar la compilación, para que pueda inspeccionar si un solucionador tiene un error o si la codificación es ambigua. Causas comunes: aritmética no lineal manejada de manera distinta por cada adaptador, o una función definida por el usuario no reflejada cuyo símbolo cada solucionador deja sin interpretar a su manera.

### 5.5 "Tiempo límite por obligación" {#5-5-timeout-per-obligation}

Auméntelo mediante `--timeout`. Pero primero verifique que la obligación sea realmente demostrable:

```bash
verum verify --solver portfolio --timeout 600
```

Si 600 segundos entre ambos backends no logran cerrarla, la obligación probablemente esté más allá de la SMT decidible: necesita estructura (un bloque `proof by induction(…)`) o un axioma de marco.

### 5.6 "Cambié una línea y ahora fallan 100 obligaciones" {#5-6-i-changed-one-line-and-now-100-obligations-fail}

Algo en su cambio invalidó un lema o invariante compartido. Use:

```bash
verum verify --diff HEAD~1
```

para mostrar qué obligaciones sufrieron regresión respecto al commit anterior. La regla de responsabilidad única indica que usted añadió exactamente un cambio de invariante; la salida le muestra qué 99 obligaciones dependían de la que modificó.

### 5.7 "La prueba funciona en local pero falla tras una actualización de stdlib" {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

Los axiomas de refinamiento autorregistrados por la biblioteca estándar cambian entre versiones. Fije la versión de la biblioteca estándar y utilice la guía de migración de cada versión.

---

## 6. Almacenamiento en caché {#6-caching}

Verum almacena en caché los resultados de verificación en múltiples niveles:

1. **Intrasesión**: cada ejecución de `verum verify` recuerda las soluciones a obligaciones cuyo hash SMT-LIB coincide con una consulta previa.
2. **Intersesión**: pase `--cache` a `verum verify` (o `--closure-cache` / `--closure-cache-root PATH` para caché de hash de clausura por teorema en modo proyecto) y configure el almacenamiento y desalojo de la caché en `verum.toml` mediante `[verify]` (`cache_dir`, `cache_max_size`, `cache_ttl`, `distributed_cache`) y `[verify.solver.cache]` (`max_size`, `max_size_bytes`, `ttl`, `statistics_driven`). Véase [Ajuste del solucionador](./solver-tuning.md) para todas las perillas de caché.

Si la reutilización de caché es inferior a la esperada:

- Compruebe que los `obligation_hash` sean estables: dependen de la canonicalización de SMT-LIB. Identificadores inestables (p. ej., constantes `Skolem_<n>` frescas en código de usuario) impiden el almacenamiento en caché.
- Confirme que `--cache` o `--closure-cache` esté habilitado en la invocación y que `[verify.solver.static] enable_caching` no esté establecido en `false`.

### 6.1 Invalidación de caché {#6-1-cache-invalidation}

Las entradas de caché se invalidan cuando:

- Cambia la versión del backend SMT.
- El hash de obligación de la fórmula no coincide.
- Sube la versión del núcleo (cambio de esquema).
- Manualmente eliminando `.verum/verify-cache` o ejecutando `verum clean --all`
  (tenga en cuenta que `verum smt-stats --reset` limpia únicamente la
  telemetría de enrutamiento en `smt-stats.json`, no los veredictos SMT en caché).

---

## 7. Perfilado de una única obligación {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

Si las comprobaciones individuales son rápidas pero el comando tarda mucho, compara `timings.analysis_secs` (carga y comprobación de tipos), `timings.preparation_secs` (preparación de las pruebas) y `timings.verification_secs` (verificación). Su suma equivale a `total_time_secs`.

La verificación ya incluye las llamadas directas al solucionador para los contratos (`contract_solver_secs`) y los cuerpos de las funciones (`body_solver_secs`). Ambos campos están en `timings`. Sumarlos al total duplicaría ese tiempo.

La terminal muestra hasta diez filas. `timings.obligations` incluye todos los intentos registrados, incluso los fallidos. `name` identifica la comprobación, por ejemplo `sort.ensures[0]` o `sort.body obligations`, y `secs` indica su duración en segundos. Si no hay mediciones individuales, la terminal muestra los totales por función.

### 7.2 Canales laterales de depuración SMT {#7-2-smt-debugging-side-channels}

Tres interruptores mediante variables de entorno controlan la salida de diagnóstico (exportados por los indicadores de CLI o por el usuario):

| Variable de entorno     | Indicador de CLI      | Efecto                                                   |
|-------------------------|-----------------------|----------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`    | `--dump-smt DIR`      | Cada consulta al solucionador se escribe como `DIR/<prefix>-<NNNNN>.smt2`. |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`   | Líneas `[→]` send + `[←]` recv transmitidas por flujo a stderr. |
| `VERUM_LSP_MODE`        | `--lsp-mode`          | Diagnósticos de verificación emitidos como JSON delimitado por saltos de línea en stdout. |

Los tres siguen el principio de **pagar solo por lo que se usa**: los motores de verificación cortocircuitan las llamadas de diagnóstico en la comprobación de la variable de entorno, de modo que el valor predeterminado de CI (sin variables de entorno definidas) no paga ninguna sobrecarga observable. Todos los motores internos pasan por los mismos ayudantes `solver_diagnostics` —un único adaptador de IDE puede consumir la salida de diagnóstico de manera uniforme sin casos especiales.

### 7.3 Volcados reproducibles de ida y vuelta {#7-3-round-trippable-dumps}

La salida de `--dump-smt` es directamente reproducible:

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … consultas volcadas como /tmp/queries/<prefix>-<NNNNN>.smt2
#   (prefijos: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

Use este ciclo cuando una obligación específica sea lenta y quiera iterar sobre los indicadores del solucionador sin ejecutar toda la canalización de Verum cada vez.

---

## 8. Cuándo lento es la respuesta correcta {#8-when-slow-is-the-right-answer}

Algunas obligaciones son genuinamente costosas. Ejemplos:

- **Pruebas entre estratos** (un teorema a nivel de física que invoca un axioma de teoría de categorías de una capa distinta) pueden tardar entre 10 s y 60 s en la estrategia Certified. Este es el coste de la validación cruzada.
- **Invariantes de estado grande** en estructuras de datos concurrentes —la combinación de teorías no es trivial.
- **Cadenas de refinamiento** de profundidad 5+ —el predicado desplegado transitivamente se vuelve grande.

La válvula de escape es la **degradación de estrategia**: ejecutar esta obligación con la estrategia `Formal` en CI (compilación rápida) y con la estrategia `Certified` solo en ramas de lanzamiento. Configure perfiles con nombre bajo `[verify.profiles.<name>]` en `verum.toml` (seleccionados mediante `verum verify --verify-profile <name>`; tenga en cuenta que las tablas por módulo `[verify.modules."..."]` se analizan como entradas de manifiesto prospectivas y aún no están conectadas al despacho de verificación):

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. Ejemplo práctico: optimización de una prueba lenta {#9-worked-example-optimising-a-slow-proof}

Suponga que `verum verify src/sort.vr --profile-obligation` informa:

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Paso 1** — vuelque la obligación:

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**Paso 2** — inspeccione el archivo `.smt2` volcado bajo `target/dump/`. Busque:

- Profundidad de cuantificadores no acotada.
- Definiciones reflejadas — un `(declare-fun …)` más su `(assert (forall …))` por cada predicado que el objetivo alcance.
- Falta de descomposición estructural o cabezas de cuantificador interpretadas (`W504`).

**Paso 3** — sustituya el cuantificador externo no acotado por inducción explícita parametrizada sobre `xs`:

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**Paso 4** — reverifique la función individual:

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

Inspeccione la fila de tiempo actualizada para confirmar que la obligación ahora se descarga dentro del presupuesto.

---

## 10. Véase también {#10-see-also}

- [Enrutamiento SMT](./smt-routing.md) — qué backend se elige y por qué.
- [Reflexión de refinamiento](./refinement-reflection.md) — qué funciones se reflejan, en qué y dónde termina el fragmento.
- [Flujo de trabajo de CLI](./cli-workflow.md) §6–7 — comandos `smt-stats` / `smt-info`.
- [Contraejemplos](./counterexamples.md) — cuando una prueba *falla* en lugar de volverse lenta.
