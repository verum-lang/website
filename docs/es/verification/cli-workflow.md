---
sidebar_position: 13
title: Flujo de trabajo en la CLI
description: "Cómo verificar contratos de Verum, diagnosticar pruebas fallidas y usar informes JSON en la integración continua."
locale: "es"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/es/docs/verification/cli-workflow"
---

# Flujo de trabajo en la CLI {#cli-workflow}

Empieza con `verum check` para detectar errores de sintaxis y tipos. Después comprueba el contrato con `verum verify`. El [ejemplo](#4-typical-invocations) muestra una poscondición válida, otra que se incumple y una división por cero.

## Inicio rápido {#quick-start}

Guarda este módulo autónomo para probar `verum check`, `verum verify` y `verum run --interp` en secuencia:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Resumen de comandos {#1-command-overview}

Al editar, utiliza `check` y `verify`. Para examinar el proyecto, ejecuta `analyze` y, para revisar los supuestos, `audit`. `smt-info` describe los motores disponibles y `smt-stats` lee la telemetría. Consulta el resto de los [comandos de la CLI](../tooling/cli.md).

## 2. `verum check` — Comprobar un archivo o proyecto {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Indicadores {#flags}

Al comprobar un archivo, `--parse-only` se detiene tras el análisis sintáctico. Usa `--script` para un archivo con sintaxis de script o `--workspace` para un espacio de trabajo. Estas dos opciones son incompatibles.

### Códigos de salida {#exit-codes}

Una comprobación satisfactoria devuelve `0`. Los errores de compilación durante el análisis sintáctico o de tipos de un archivo devuelven `101`. Si recibes otro código distinto de cero, consulta el diagnóstico.

## 3. `verum verify` — Verificar contratos y teoremas {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

Con `FILE` el verificador analiza un archivo. Selecciona una declaración con `--function NAME`. Si omites la ruta, ejecuta el comando desde la raíz del proyecto. Para obtener informes separados, comprueba los archivos individualmente con rutas de salida distintas.

### Modos de verificación {#mode-flags-layer-1-verificationlevel}

El valor por defecto es `--mode proof`. `thorough` y `certified` seleccionan sus respectivas estrategias. Para un archivo, `cubical` y `dependent` también activan la vía de demostración. El modo `runtime` del proyecto comprueba los archivos sin demostrar los contratos.

### Elegir una estrategia {#strategy-flags-layer-2-verifystrategy}

`verum verify` rechaza `--mode static` y no admite `--strategy`. Consulta el [despacho de estrategias](#ladder-dispatch-ladder) para inspeccionar las solicitudes `@verify(...)` de cada declaración.

### Selección de solucionador {#solver-selection}

El valor por defecto es `--solver auto`. Usa `--solver capability` para elegir según las capacidades del motor o `--solver portfolio` para solicitar varias estrategias. Anota la elección al comparar ejecuciones.

### Límite de tiempo y presupuesto {#timeout-and-budget}

`--timeout 60` fija en segundos el límite del motor. `--budget 5m` limita el tiempo de una verificación de proyecto. Una consulta en curso puede finalizar más tarde. Con `FILE`, la CLI avisa de que ignora `--budget`.

### Contraejemplos {#counterexamples}

Un resultado `failed` puede incluir el texto del modelo en `counterexample`. Contrasta los valores con la condición incumplida. La ausencia de modelo o un `timeout` no demuestran que exista un [contraejemplo](./counterexamples.md).

### Perfilado {#profiling}

`--profile` separa los tiempos de análisis, preparación y verificación. `--profile-obligation` también enumera hasta diez de las comprobaciones más lentas. Tanto `--profile-obligation` como `--export PATH` activan la medición. Añade `--show-cost` para ver sugerencias.

### Exportación {#export}

`verum verify FILE --export report.json` guarda un informe de verificación. Elige una ruta nueva en cada ejecución, distinta de la ruta del código fuente. Si se produce un error al principio, el informe anterior puede quedar intacto.

Los informes de proyecto indican el resultado de cada archivo en `files[].status`. La estrategia de prueba figura en `mode`, salvo cuando `mode` vale `compare`. En ese caso figura en `comparison_strategy`. `budget_status` vale `exhausted` si el límite de tiempo obliga a omitir un archivo o un paso de comparación (`runtime_check`) con la marca `skipped_budget`. Vale `exceeded` si se completa todo fuera de plazo. Ambos casos devuelven `105`.

`verum export` y su alias `verum export-proofs` admiten `typed-ir` y `owl2-fs`. Al solicitar certificados para Lean, Coq, Agda, Dedukti o Metamath, el comando devuelve `106` antes de escribir el archivo. Consulta la [exportación de pruebas](./proof-export.md).

### Modos de comparación e interactivo {#comparison-and-interactive-modes}

En un proyecto, `--compare-modes` compara la demostración con la comprobación simple. `--interactive` y `--interactive-tactic` abren la misma sesión interactiva. Omite `FILE` al usar estas opciones.

### Despacho por escalera (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` ejecuta por separado el despachador de estrategias del proyecto. En `theorems[].verdict`, `open` y `timeout` indican un fallo. `dispatch_pending` es un fallo con `thorough` y `certified` y un aviso en los demás casos. Solo `closed` indica que se cerró la obligación.

Cada teorema pendiente cuenta una vez para `pending_strict` si alguna estrategia declarada es `thorough` o `certified`. En `totals`, `dispatch_pending` incluye `pending_strict`. Un valor positivo de `hard_failures` devuelve `105`. `hard_failures = open + timeout + pending_strict`.

### Verificación incremental con caché de clausura (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

En proyectos, `--closure-cache` solicita el almacenamiento de resultados de teoremas en caché. `--closure-cache-root PATH` también elige el directorio. Compara las mismas [entradas](../tooling/incremental-cache.md) y comprueba los aciertos de caché antes de atribuirle una mejora de tiempo.

### Indicadores de depuración {#debug-flags}

`--dump-smt DIR` y `--solver-protocol` ayudan a examinar las consultas al motor. `--check-smt-formula FILE` comprueba una fórmula SMT por separado. `--smt-proof-preference` por sí solo no genera un certificado.

La lista de cambios de `--diff` no garantiza que solo se verifiquen esos archivos. Indica una ruta concreta para aislar la comprobación.

### Códigos de salida {#exit-codes-1}

En una ejecución normal, `verum verify FILE` devuelve `0` si tiene éxito. Los errores de verificación, como una obligación incumplida o el tiempo agotado, devuelven `105`. La CLI puede escribir el JSON antes de devolver `105`. Otros errores, por ejemplo argumentos no válidos, pueden tener códigos distintos.

## 4. Interpretar tres resultados de verificación {#4-typical-invocations}

Guarda el código en `sample.vr` dentro de un directorio nuevo. Las tres funciones pasan la comprobación de tipos. Solo la primera cumple todas las obligaciones.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Comprobar la entrada {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

Este paso detecta errores del código fuente antes de ejecutar el verificador.

### 4.2 Verificar el valor sin cambios {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

Espera `0` y un solo resultado con `unchanged` en `function` y `proved` en `status`. El cuerpo devuelve exactamente el valor prometido.

### 4.3 Refutar la poscondición {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

Para `broken`, espera `105` y `failed`. La función sigue devolviendo `x`. Cualquier modelo con `result = x` contradice la desigualdad estricta. Comprueba esa relación sin depender de un entero concreto.

### 4.4 Localizar un fallo en el cuerpo {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

Para `quotient`, espera `105` y `failed`. La división debe ser segura incluso sin una poscondición explícita. El modelo da `b = 0`. Decide si exigir un divisor distinto de cero en la precondición o tratar el cero en el cuerpo.

Estos campos proceden de `results[0]` en `quotient.json`. El modelo se incluye como texto y su formato puede variar.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 Comprobar un cambio en CI {#4-5-migration-audit}

Verifica el original y una copia con una sola condición modificada. El original debe pasar, la declaración modificada debe fallar como se esperaba y las demás deben conservar sus resultados. Un error sintáctico, el tiempo agotado o un fallo ajeno invalidan esta prueba.

## 5. `verum analyze` — suite de análisis estático {#5-verum-analyze-static-analysis-suite}

Usa `--escape` para el escape de referencias, `--context` para el uso de contextos y `--refinement` para la cobertura de refinamientos. `--all` solicita los tres análisis.

## 6. `verum smt-stats` — Estadísticas del motor {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` lee las estadísticas registradas del motor. Guárdalas antes de usar `--reset`. El resumen de la sesión puede incluir varios archivos.

## 7. `verum smt-info` — diagnósticos del backend {#7-verum-smt-info-backend-diagnostics}

Si los mismos datos producen resultados distintos en local y en CI, compara la salida de `verum smt-info --json` en ambos entornos.

## 8. `verum audit` — enumeración de la frontera confiable {#8-verum-audit-trusted-boundary-enumeration}

Usa `verum audit --proof-honesty` para revisar la calidad de las pruebas y `--framework-axioms` para examinar los supuestos. Selecciona `--format json` para procesar la auditoría automáticamente.

## 9. Referencia del archivo de configuración {#9-configuration-file-reference}

En el `verum.toml` del proyecto, fija un presupuesto de tiempo predeterminado y, si hace falta, sustituye su valor en un perfil con nombre.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Selecciona el perfil del proyecto con `verum verify --verify-profile release`. Un valor explícito de `--budget` tiene prioridad.

## 10. Interoperabilidad {#10-interoperability}

### 10.1 Contrato de códigos de salida {#10-1-exit-code-contract}

En CI, comprueba el código de salida y busca cada declaración esperada en `results[].function`. Revisa `status` y, si existe, `diagnostic`. Rechaza los resultados duplicados o ausentes.

Cuenta `proved` y `tactic_checked` por separado. `no_obligations` indica que no había nada que demostrar. `assumed`, `admitted`, `skipped` y `timeout` no acreditan una demostración completa.

Para un teorema, `function` puede contener `theorem workspace_window_fits`. Conserva el prefijo al comparar nombres. En una prueba negativa, confirma también que `counterexample` contiene los valores esperados.

El total `failed` agrupa tres resultados. Consulta `results[].status` para cada declaración. Una fila con `failed` puede incluir un contraejemplo. Con `interrupted` se interrumpió la comprobación y con `inconclusive` no se llegó a una conclusión. En ambos casos la cuestión sigue abierta.

### 10.2 Leer el formato JSON correspondiente {#10-2-json-schema-stability}

`verify FILE --export PATH` produce `results` y recuentos agregados. `verify --ladder --ladder-format json` produce `theorems` y `totals`. `audit --format json` tiene su propio formato. `verum verify` carece de una opción general `--json`.

### 10.3 LSP y Studio {#10-3-lsp}

`--lsp-mode` o `VERUM_LSP_MODE` emite un diagnóstico JSON por línea. Se mantienen `--export` y los códigos de salida habituales. Al verificar un proyecto con `--mode runtime` sin comparación, la CLI emite texto plano e ignora `--budget` y `--export`.

[Studio](../tooling/studio.md) utiliza `verum-source-replay` para comprobar pruebas individuales. Registra la declaración y el perfil elegidos junto con el informe independiente de la CLI.

## 11. Tabla rápida de resolución de problemas {#11-troubleshooting-quick-table}

| Síntoma | Acción |
| --- | --- |
| Falta el informe | Comprueba el directorio de destino, los diagnósticos del código y el modo LSP. |
| Éxito inesperado | Revisa el nombre de la declaración, `no_obligations` y si el conjunto de resultados está vacío. |
| Verificación lenta | Separa el tiempo del motor del análisis y la preparación con `--profile-obligation`. |
| Falta el certificado | Revisa el formato solicitado y el diagnóstico del código `106`. |

## 12. Véase también {#12-see-also}

- [Verificación gradual](./gradual-verification.md)
- [Núcleo confiable](./trusted-kernel.md)
- [Enrutamiento SMT](./smt-routing.md)
- [Contraejemplos](./counterexamples.md)
- [Herramientas → CLI](../tooling/cli.md)
