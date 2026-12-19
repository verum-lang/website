---
sidebar_position: 13
title: Flujo de trabajo en la CLI
description: "Documentación de Verum: Flujo de trabajo en la CLI."
locale: "es"
canonicalId: "verification/cli-workflow"
canonicalSha256: "5563cf698f8b6da8"
slug: "/es/docs/verification/cli-workflow"
---

# Flujo de trabajo en la CLI {#cli-workflow}

> Toda capacidad de verificación documentada en esta sección es
> accesible desde la línea de comandos. Esta página es la referencia
> única: cada indicador, cada subcomando y cada interacción entre ellos.

Si es nuevo en la CLI de Verum, lea primero
[Herramientas → CLI](../tooling/cli.md) para conocer el conjunto general
de comandos. Esta página asume que sabe ejecutar `verum` y se centra en
el **subconjunto de verificación**.

---

## 1. Resumen de comandos {#1-command-overview}

Los puntos de entrada de la CLI que intervienen en la verificación:

| Comando           | Propósito                                                                  | ¿Cubierto aquí? |
|-------------------|----------------------------------------------------------------------------|-----------------|
| `verum check`     | Solo comprobación de tipos (sin generación de código; comprobación de refinamientos opcional). | §2 |
| `verum verify`    | Verificación completa; el comando insignia.                                | §3, §4          |
| `verum analyze`   | Suite de análisis estático (escape, contexto, cobertura de refinamientos). | §5              |
| `verum smt-stats` | Volcado de telemetría desde la caché de estadísticas de sesión.            | §6              |
| `verum smt-info`  | Informe de enlace / versión / capacidades del backend SMT.                 | §7              |
| `verum audit`     | Enumeración de la frontera confiable (axiomas de marco, admisiones, reglas del núcleo). | §8 |
| `verum extract`   | Extracción de programas Curry-Howard desde demostraciones constructivas hacia Verum/OCaml/Lean/Coq. | [Extracción de programas](./program-extraction.md) |
| `verum export`    | Exportación de certificados de prueba a demostradores externos (Lean / Coq / Dedukti / Metamath). | [Exportación de pruebas](./proof-export.md) |

Cada indicador, subcomando y formato de salida descrito en este
documento forma parte de la superficie distribuida de la CLI.

---

## 2. `verum check` — comprobación de tipos con refinamiento opcional {#2-verum-check-type-check-with-optional-refinement}

```bash
verum check [FILE] [OPTIONS]
```

### Indicadores {#flags}

| Indicador       | Valor predeterminado | Efecto                                       |
|-----------------|----------------------|----------------------------------------------|
| `--strict`      | —                    | **No aceptado.** `verum check` lo rechaza.   |
| `--verbose`     | desactivado          | Imprime tiempos por módulo y aciertos de caché. |
| `--no-stdlib`   | —                    | **No aceptado.** `verum check` lo rechaza.   |

### Códigos de salida {#exit-codes}

| Código | Significado                                                                      |
|--------|----------------------------------------------------------------------------------|
| 0      | Comprobación de tipos superada; si `--strict`, todas las obligaciones de refinamiento descargadas. |
| 1      | Error de tipos.                                                                  |
| 2      | Fallo de demostración de refinamiento con `--strict`.                            |

`check` es ~10-100× más rápido que `verify` porque omite la
canalización completa de verificación (SMT solo se invoca para
refinamientos cuando se usa `--strict`). Úselo en bucles rápidos de CI.

---

## 3. `verum verify` — verificación insignia {#3-verum-verify-flagship-verification}

```bash
verum verify [TARGET] [OPTIONS]
```

`TARGET` puede ser un archivo, un directorio (verificado
recursivamente) o la raíz de un proyecto.

### Indicadores de modo (capa 1: `VerificationLevel`) {#mode-flags-layer-1-verificationlevel}

| Indicador             | Mapea a                | Significado                                                  |
|-----------------------|------------------------|--------------------------------------------------------------|
| `--mode runtime`      | `Runtime`              | Sin SMT; compila aserciones en tiempo de ejecución. (`check` suele ser mejor.) |
| `--mode static`       | `Static` (predeterminado) | SMT; falla la compilación ante obligaciones no demostrables. |
| `--mode proof`        | `Proof`                | SMT + reproducción de pruebas en el núcleo; emite certificados a `target/proofs/`. |
| `--mode cubical`      | reglas cúbicas del núcleo | Habilita las reglas del núcleo `HComp` / `Transp` / `Glue` / `PathTy` para razonamiento sobre tipos de camino. |
| `--mode dependent`    | tácticas Π/Σ           | Habilita tácticas de tipos dependientes sobre tipos Π / Σ / inductivos. |

### Indicadores de estrategia (capa 2: `VerifyStrategy`) {#strategy-flags-layer-2-verifystrategy}

:::caution{title="No se acepta `--strategy`"}
`verum verify --strategy fast file.vr` termina con
`error: unexpected argument '--strategy' found`. Toda la tabla siguiente
describe una capa que la CLI distribuida no expone — se conserva porque
los nombres de estrategia son los que utiliza internamente el motor de
verificación, no porque pueda seleccionar uno desde la línea de comandos.

Lo que `verum verify` sí acepta hoy para este eje es `--mode`
(`runtime` / `static` / `proof` / `cubical` / `dependent`), `--solver`,
`--timeout` y `--budget`.
:::

| Indicador                     | Mapea a                | Límite de tiempo | Extras                              |
|-------------------------------|------------------------|------------------|-------------------------------------|
| `--strategy fast`             | `Fast`                 | 3 s              | Solo codificación estática.         |
| `--strategy static` (predeterminado) | `Static`        | 30 s             | Llamada única al solucionador.      |
| `--strategy formal`           | `Formal`               | 60 s             | Biblioteca completa de tácticas.    |
| `--strategy thorough`         | `Thorough`             | 300 s            | Carrera de portafolio entre adaptadores de solucionador. |
| `--strategy certified`        | `Certified`            | 300 s            | Portafolio + reproducción de pruebas en el núcleo + validación cruzada. |
| `--strategy synthesize`       | `Synthesize`           | 600 s            | Síntesis de cuerpo SyGuS (requiere `synth-fun` en la obligación). |

### Selección de solucionador {#solver-selection}

| Indicador              | Significado                                                    |
|------------------------|----------------------------------------------------------------|
| `--solver auto`        | El enrutador de capacidades decide (predeterminado).           |
| `--solver smt-backend` | Fuerza el adaptador SMT configurado para cada obligación.      |
| `--solver portfolio`   | Carrera en paralelo; gana el primer `unsat`.                   |
| `--solver capability`  | Invocación explícita del enrutador de capacidades (diagnóstico). |

### Límite de tiempo y presupuesto {#timeout-and-budget}

| Indicador                     | Significado                                                      |
|-------------------------------|------------------------------------------------------------------|
| `--timeout 60`                | Límite de tiempo por obligación (segundos). Sobrescribe el valor predeterminado de la estrategia. |
| `--budget 5m`                 | Presupuesto de tiempo total para toda la ejecución de `verify`.  |
| `--budget-policy {fail,skip}` | **No aceptado.** `--budget` se acepta; el selector de política no. |

### Contraejemplos {#counterexamples}

Véase también [Contraejemplos](./counterexamples.md).

| Indicador                                          | Significado                                                     |
|----------------------------------------------------|-----------------------------------------------------------------|
| `--counterexample {none,minimal,standard,full,json}` | **No aceptado.** Verbosidad del contraejemplo por fallo.        |
| `--minimize-timeout 30`                            | **No aceptado.** Presupuesto de depuración delta por contraejemplo. |

### Perfilado {#profiling}

| Indicador              | Significado                                                                        |
|------------------------|------------------------------------------------------------------------------------|
| `--profile`            | Emite el tiempo por función a stderr.                                              |
| `--show-cost`          | Emite el costo de taxonomía de teorías por obligación. (En singular — `--show-costs` se rechaza.) |
| `--profile-obligation` | Tabla de desglose por obligación (las 10 obligaciones más lentas, tiempo en ms + porcentaje). Implica `--profile`. |

### Exportación {#export}

| Indicador                           | Significado                                                  |
|-------------------------------------|--------------------------------------------------------------|
| `verum export --to lean -o PATH`    | Certificados de solo enunciado en Lean 4 (`axiom` / `theorem … := sorry`). |
| `verum export --to coq -o PATH`     | Certificados de solo enunciado en Coq (`Axiom` / `Theorem … Admitted.`). |
| `verum export --to dedukti -o PATH` | Enunciados en formato neutro de intercambio `name : type.`.  |
| `verum export --to metamath -o PATH` | Plantilla Metamath `$a` / `$p … $= ? $.`.                    |
| `verum export-proofs --to FMT`      | Alias de `verum export --to FMT`.                            |

La recomprobación entre herramientas se ejecuta semanalmente mediante el
flujo de trabajo de GitHub Actions `cert-interop.yml` — exporta los
cuatro formatos, los canaliza a través de `lean4` / `coqc` / `dkcheck` /
`mmverify.py` y publica una matriz resumen en Markdown.

### Modos de comparación e interactivo {#comparison-and-interactive-modes}

| Indicador           | Significado                                                     |
|---------------------|-----------------------------------------------------------------|
| `--compare-modes`   | Ejecuta Fast/Static/Formal/Thorough en paralelo; informa las diferencias. |
| `--interactive`     | Entra en el REPL tras el primer fallo; use `help` para ver los comandos. |

### Despacho por escalera (`--ladder`) {#ladder-dispatch-ladder}

Enruta cada anotación `@verify(strategy)` del proyecto a través del
despachador tipado de escalera de 13 estrategias
(`verum_verification::ladder_dispatch::DefaultLadderDispatcher`).

| Indicador | Significado |
|---|---|
| `--ladder` | Cortocircuita la verificación estándar y emite veredictos de escalera por teorema. |
| `--ladder-format plain\|json` | Formato de salida (predeterminado `plain`). |

Veredictos por teorema:

- **Closed** — el núcleo aceptó con la estrategia solicitada.
- **Open** — el núcleo rechazó; cita una razón concreta de fallo.
- **DispatchPending** — la estrategia está anotada, pero el despachador
  V0 aún no tiene backend (informativo; salida no fatal).
- **Timeout** — la estrategia agotó su presupuesto de tiempo (fallo
  grave).

El código de salida es distinto de cero solo en `Open` / `Timeout` —
`DispatchPending` es lo esperado para las 11 estrategias aún en fase de
despliegue dentro del marco actual (`Fast`, `Formal`, `Proof`,
`Thorough`, `Reliable`, `Certified`, `CoherentStatic`, `CoherentRuntime`,
`Coherent`, `ComplexityTyped`, `Synthesize`). V0 solo implementa
`Runtime` + `Static` de extremo a extremo; el contrato de
reconocimiento tipado es lo que la escalera proporciona hoy.

Salida en texto plano:

```
Ladder dispatch — per-theorem @verify(strategy) verdicts

  Theorem / lemma / corollary       Strategy            Verdict             Detail
  ─────────────────────────────────  ──────────────────  ──────────────────  ────────────────────
  ring_add_comm                      formal              dispatch_pending    V1: portfolio SMT
  cbgr_check_runtime                 runtime             closed              runtime-assertion: cbgr_check_runtime (CBGR check fires at call site) (0ms)

  Verdict totals:
    closed              2
    open                0
    dispatch_pending    8
    timeout             0
    total              10

  Files: 14 scanned, 14 parsed, 0 skipped
```

Estructura JSON:

```json
{
  "schema_version": 1,
  "theorem_count": 10,
  "totals": { "closed": 2, "open": 0, "dispatch_pending": 8, "timeout": 0 },
  "files": { "scanned": 14, "parsed": 14, "skipped": 0 },
  "theorems": [
    { "kind": "theorem", "name": "ring_add_comm",
      "file": "src/algebra.vr", "strategy": "formal",
      "verdict": "dispatch_pending",
      "detail": "V1: portfolio SMT via verum_smt::backend_switcher" }
  ]
}
```

El invariante de monotonicidad ν (a lo largo de la columna vertebral
monótona, las estrategias `Implemented` forman un segmento inicial
cerrado hacia abajo) se exige en tiempo de auditoría mediante
`verum_verification::ladder_dispatch::verify_monotonicity`.

### Verificación incremental con caché de clausura (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

Caché de veredictos por teorema. Las demostraciones de teoremas cuyo
hash de clausura + veredicto `Ok` ya estén en caché se omiten sin
invocar la recomprobación SMT/núcleo.

| Indicador | Significado |
|---|---|
| `--closure-cache` | Activa la caché (desactivada por defecto). |
| `--closure-cache-root PATH` | Sobrescribe la ruta predeterminada `<input.parent>/target/.verum_cache/closure-hashes/`. Implica `--closure-cache`. |

La línea resumen de la ejecución de `verify` incluye telemetría de
aciertos/fallos:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

La clave de caché incluye `verum_kernel::VVA_VERSION` — cualquier edición
en las reglas del núcleo invalida TODAS las entradas en caché
incondicionalmente. Véase
**[Herramientas → Caché incremental](/es/docs/tooling/incremental-cache)**
para la referencia completa (disposición de almacenamiento, esquema JSON,
patrones de CI distribuida, superficie de rasgos).

### Indicadores de depuración {#debug-flags}

| Indicador                  | Significado                                                       |
|----------------------------|-------------------------------------------------------------------|
| `--dump-smt DIR`           | Vuelca cada consulta al solucionador como `DIR/<prefix>-<NNNNN>.smt2`. |
| `--check-smt-formula FILE` | Recomprueba un archivo SMT-LIB 2 sin procesar mediante el solucionador actual — cortocircuita la canalización de Verum. |
| `--solver-protocol`        | Transmite a stderr comandos del solucionador con prefijo `[→]`/`[←]` + veredictos. |
| `--lsp-mode`               | Emite un diagnóstico JSON por línea en stdout (consumible por LSP). |
| `--profile-obligation`     | Desglose de tiempos por obligación bajo el informe principal de perfilado. |
| `--diff GIT_REF`           | Limita la verificación a los archivos `.vr` modificados desde `GIT_REF`. |
| `--interactive-tactic`     | Entra en una consola de tácticas por objetivo en lugar del REPL de programa completo. |
| `--verify-profile NAME`    | Aplica un bloque `[verify.profiles.<name>]` desde `verum.toml`.   |
| `--smt-proof-preference`   | `smt-backend` — backend preferido para exportación de pruebas.    |

Los tres indicadores de depuración SMT se comunican con canales
laterales de variables de entorno (`VERUM_DUMP_SMT_DIR`,
`VERUM_SOLVER_PROTOCOL`) que los backends del solucionador consumen en
sus fronteras `assert` / `check_sat`. `VERUM_LSP_MODE=1` es la variable
de entorno equivalente a `--lsp-mode` para invocadores externos a la CLI.

### Códigos de salida {#exit-codes-1}

| Código | Significado                                                                      |
|--------|----------------------------------------------------------------------------------|
| 0      | Todas las obligaciones descargadas (o todos los fallos degradados a tiempo de ejecución, si está configurado). |
| 1      | Error de tipos.                                                                  |
| 2      | Al menos una obligación falló (política de nivel de error).                      |
| 3      | Presupuesto excedido.                                                            |
| 4      | Caída del solucionador / backend no disponible.                                  |

---


## 4. Invocaciones típicas {#4-typical-invocations}

### 4.1 Bucle rápido de CI {#4-1-ci-fast-loop}

```bash
verum check
```

Solo comprobación de tipos, invoca SMT únicamente para refinamientos,
límite de tiempo de 3 s cada uno.

### 4.2 Prueba completa previa al commit {#4-2-pre-commit-full-proof}

```bash
verum verify --mode static --timeout 60 \
             --export target/verify-ci.json
```

Cada refinamiento + cláusula `ensures` demostrada; contraejemplos breves
en caso de fallo; exportación JSON para el panel de control.

### 4.3 Certificación de grado de lanzamiento {#4-3-release-grade-certification}

```bash
verum verify --mode proof \
             --budget 30m \
             --profile --show-cost
verum export-proofs --to lean --output target/lean/export.lean
```

Reproducción completa de pruebas en el núcleo, carrera de portafolio,
validación cruzada y certificados escritos para archivo. Acotado por
presupuesto.

### 4.4 Depuración dirigida {#4-4-targeted-debug}

```bash
verum verify --mode static \
             core/math/arith.vr::safe_div \
             --interactive
```

Obligación única, máximo detalle, entrada en el explorador interactivo
en caso de fallo.

### 4.5 Auditoría de migración {#4-5-migration-audit}

```bash
verum verify --compare-modes core/
```

Para cada obligación en `core/`, ejecuta Fast / Static / Formal /
Thorough e informa las diferencias de tiempo — útil para decidir en qué
nivel fijar un archivo determinado.

---

## 5. `verum analyze` — suite de análisis estático {#5-verum-analyze-static-analysis-suite}

```bash
verum analyze [OPTIONS]
```

Independiente de la ruta de verificación SMT; estas comprobaciones se
ejecutan sobre el AST tipado y el grafo de alcanzabilidad de CBGR.

| Indicador      | Valor predeterminado | Efecto                                                |
|----------------|----------------------|-------------------------------------------------------|
| `--escape`     | activado             | Análisis de escape de promoción de nivel CBGR.        |
| `--context`    | activado             | Uso del sistema de contextos (`using [...]` faltante, contexto sin usar). |
| `--refinement` | activado             | Cobertura de refinamientos («qué funciones tienen refinamientos y cuáles no»). |
| `--lifetime`   | —                    | **No aceptado.** `verum analyze` lo rechaza.          |
| `--all`        | desactivado          | Habilita todos los subanálisis.                       |
| `--json`       | —                    | **No aceptado.** `verum analyze` lo rechaza.          |

`analyze` es complementario a `verify`. `verify` demuestra lo que
escribió; `analyze` informa lo que podría escribir para obtener mejores
garantías.

---

## 6. `verum smt-stats` — telemetría {#6-verum-smt-stats-telemetry}

```bash
verum smt-stats [OPTIONS]
```

Lee desde la caché de estadísticas de sesión en
`target/smt_stats.json`. Útil tras una ejecución de CI para ver en qué
se empleó el tiempo.

| Indicador     | Efecto                                              |
|---------------|-----------------------------------------------------|
| `--json`      | Salida en JSON.                                     |
| `--reset`     | Limpia la caché.                                    |
| `--top N`     | **No aceptado.** `verum smt-stats` lo rechaza.      |
| `--by-theory` | **No aceptado.** `verum smt-stats` lo rechaza.      |

Salida de ejemplo:

```text
SMT statistics — session 2026-04-24 11:32:17
Total obligations: 4,821
Total time:        18m 42s
Cache hits:        2,314  (48%)

By theory:
    LIA                   1,822   avg 11 ms
    nonlinear arith         412   avg 187 ms
    strings                  83   avg 402 ms
    bitvector               301   avg 9 ms
    arrays + LIA            645   avg 24 ms
    quantifiers (FMF)        89   avg 1,201 ms
    mixed theories          152   avg 88 ms

By backend:
    smt-backend         3,945  (82%)   avg 18 ms
    smt-backend         612  (13%)   avg 142 ms
    portfolio    264   (5%)   avg 98 ms

Top 5 slowest:
    1. core/math/real.vr::integral_convergence     12,400 ms
    2. core/math/linalg.vr::eigen_decomp             8,920 ms
    3. ...
```

---

## 7. `verum smt-info` — diagnósticos del backend {#7-verum-smt-info-backend-diagnostics}

```bash
verum smt-info [OPTIONS]
```

Imprime las versiones enlazadas del solucionador, teorías disponibles,
tácticas y configuración de compilación.

| Indicador | Efecto          |
|-----------|-----------------|
| `--json`  | Salida en JSON. |

Úselo al informar errores — la versión del solucionador es el dato de
contexto más importante.

---

## 8. `verum audit` — enumeración de la frontera confiable {#8-verum-audit-trusted-boundary-enumeration}

```bash
verum audit [OPTIONS]
```

| Indicador                  | Efecto                                                    |
|----------------------------|-----------------------------------------------------------|
| `--framework-axioms`       | Lista todos los axiomas etiquetados con `@framework` alcanzables desde la API pública. |
| `--admits`                 | **No aceptado.** `verum audit` lo rechaza.                |
| `--kernel-rules`           | Lista las 38 reglas de inferencia del núcleo (para auditoría). El fragmento TCB (`Var`/`Univ`/`Pi`/`Lam`/`App`/`Sigma`/`Pair`/`Fst`/`Snd`) es la subnómina estructural; las reglas cúbicas, de refinamiento, cociente, inductivas, SMT/axioma y Diakrisis se superponen encima. Véanse las reglas del árbol de pruebas del núcleo, `KernelRule`. |
| `--cone MODULE`            | **No aceptado.** Restringe al cono de dependencias transitivas de un módulo. |
| `--format {plain,json}`    | Formato de salida.                                        |
| `--since GIT_REF`          | **No aceptado.** Modo de comparación contra una referencia git. |

Ejemplo:

```bash
verum audit --framework-axioms --format json | jq .
```

Emite JSON que lista cada axioma de marco usado transitivamente en
`core.math`, con citas e identificadores de marco. Útil para revisión
de la cadena de suministro.

---

## 9. Referencia del archivo de configuración {#9-configuration-file-reference}

`verum.toml` en la raíz del proyecto establece los valores
predeterminados. Cualquier indicador de la CLI puede sobrescribirse a
nivel de archivo con `@verify(attr = value)` al principio del archivo,
o a nivel de declaración con `@verify(...)` sobre la declaración.

```toml
[verify]
mode       = "static"
strategy   = "formal"
timeout    = 60
counterexample = "standard"
budget     = "10m"

[verify.profiles.release]
mode       = "proof"
strategy   = "certified"
timeout    = 300
counterexample = "full"
budget     = "30m"
export-proofs = "target/release/proofs/"

[verify.exclude]
paths = [ "tests/fixtures/**" ]
```

`verum verify --profile release` selecciona el bloque de sobrescritura
`release`; los indicadores de la CLI encima de este sobrescriben ajustes
individuales.

---

## 10. Interoperabilidad {#10-interoperability}

### 10.1 Contrato de códigos de salida {#10-1-exit-code-contract}

Todas las ejecuciones de `verum verify` / `verum check` respetan el
contrato de códigos de salida de §3. Los scripts de CI deben distinguir
la salida 1 (error de tipos del usuario, no puede continuar) de la
salida 2 (demostración fallida, puede ser inestable) y de la salida 3
(presupuesto agotado, reintentar con mayor presupuesto).

### 10.2 Estabilidad del esquema JSON {#10-2-json-schema-stability}

La salida `--format json` tiene una versión de esquema
(`"schema_version": 1`). `verum audit` acepta `--format {plain,json}`; un
`--json` sin más se rechaza. El esquema es estable; inspeccione la
estructura emitida ejecutando `verum audit --format json` sobre un
proyecto pequeño — `verum verify` no tiene su propio `--json`. Una
referencia consolidada reside bajo `docs/architecture/` junto con los
demás esquemas de herramientas.

### 10.3 LSP {#10-3-lsp}

El [servidor LSP](../tooling/lsp.md) impulsa la verificación en segundo
plano para los diagnósticos dentro del editor. `verum verify` dispone de
un indicador `--lsp-mode` exactamente para ese invocador. Los usuarios
pueden ajustar el modo de verificación del LSP en la configuración del
editor sin tocar `verum.toml`.

:::caution{title="Una versión anterior de esta página indicaba la invocación del LSP como"}
`verify --mode static --strategy fast --counterexample=minimal --json`.
Tres de esos cuatro indicadores no existen en el `verum verify` distribuido; solo `--mode` existe.
:::

---

## 11. Tabla rápida de resolución de problemas {#11-troubleshooting-quick-table}

| Síntoma                                      | Qué probar primero                                    |
|----------------------------------------------|--------------------------------------------------------|
Los indicadores de esta tabla son aceptados por la CLI.

| Síntoma                                      | Qué probar primero                                    |
|----------------------------------------------|--------------------------------------------------------|
| «Solver timeout»                             | `--timeout 120`, o aumentar el `--budget` de toda la ejecución |
| «Solver returned unknown»                    | `--solver portfolio` (carrera entre adaptadores de solucionador) |
| «Counterexample not minimal»                 | Ningún indicador ajusta esto; `--interactive` para inspeccionarlo manualmente |
| «Verification is slow»                       | `--profile-obligation` para las diez más lentas y luego `verum smt-stats` |
| «Proof works locally, fails in CI»           | `verum smt-info` en ambos lados; comprobar deriva de versión del solucionador |
| «Failure diagnostic is cryptic»              | `--interactive` (o `--interactive-tactic`)            |
| «Framework-axiom count rising»               | `verum audit --framework-axioms`                       |
| «Certificates absent after `--mode proof`»   | Asegurarse de que `target/proofs/` existe              |

---

## 12. Véase también {#12-see-also}

- [Verificación gradual](./gradual-verification.md) — las dos capas
  detrás de `--mode` y `--strategy`.
- [Núcleo confiable](./trusted-kernel.md) — lo que hace internamente la
  estrategia `Certified`.
- [Enrutamiento SMT](./smt-routing.md) — cómo `--solver auto` elige
  los backends.
- [Contraejemplos](./counterexamples.md) — interpretación de la salida
  de `--counterexample`.
- [Herramientas → CLI](../tooling/cli.md) — el resto de la superficie
  de la CLI de Verum.
