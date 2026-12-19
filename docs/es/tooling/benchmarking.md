---
sidebar_position: 19
title: Benchmarking continuo
description: "Documentación de Verum: Benchmarking continuo."
locale: "es"
canonicalId: "tooling/benchmarking"
canonicalSha256: "6ee12cfdfb54042e"
slug: "/es/docs/tooling/benchmarking"
---

# `verum benchmark` — Comparativa directa frente a Coq / Lean4 / Isabelle / Agda {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` es la superficie de comparación directa para evaluar
el panorama de asistentes de pruebas. Ejecute un conjunto fijo de referencia
frente a uno o más sistemas y emita una matriz de comparación tipada
a lo largo de las dimensiones canónicas de rendimiento / confianza / capacidad.

El propósito es la **reproducibilidad**: cualquiera puede volver a ejecutar el conjunto y
verificar las cifras. Sin afirmaciones comerciales, solo mediciones
verificables.

## Modelo mental {#mental-model}

Verum evalúa cinco asistentes de pruebas:

- **Verum** — el sistema que evaluamos frente al resto.
- **Coq** (también accesible mediante el alias `rocq`) — `coqc`.
- **Lean 4** / **Mathlib** (alias: `lean`, `mathlib`,
  `mathlib4`) — `lean`.
- **Isabelle/HOL** (alias: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Para cada par (sistema, teorema), el ejecutor emite un
`BenchmarkResult` que contiene la etiqueta del sistema, los identificadores del conjunto +
teorema, la métrica medida, el valor, una marca temporal Unix y
una envolvente de reproducibilidad opcional (hash del corpus de entrada).
Las métricas por teorema se agregan en una tabla de clasificación por conjunto mediante
`ComparisonMatrix`.

## Las 9 métricas canónicas {#the-9-canonical-metrics}

| Métrica | Dirección | Qué mide |
|---|---|---|
| `kernel_loc` | menor es mejor | Tamaño de la base de cómputo confiable (TCB): LOC del núcleo + dependencias transitivas de confianza. |
| `lines_per_second` | mayor es mejor | Velocidad de compilación / verificación (LOC/s). |
| `theorems_per_second` | mayor es mejor | Teoremas verificados por segundo. |
| `peak_rss_bytes` | menor es mejor | Tamaño máximo del conjunto residente por teorema (bytes). |
| `elapsed_ms` | menor es mejor | Duración de reloj de pared por teorema (milisegundos). |
| `cross_format_exports` | mayor es mejor | Formatos de núcleo independientes que vuelven a comprobar la prueba. Objetivo de Verum: 4 (Coq + Lean + Isabelle + Dedukti); los sistemas externos solo se recomprueban a sí mismos ⇒ 1. |
| `tactic_coverage_percent` | mayor es mejor | Fracción (`[0, 100]`) de obligaciones estándar que la biblioteca de tácticas cierra mediante invocaciones de 1 línea. |
| `trust_diversification_count` | mayor es mejor | Número de núcleos distintos en el círculo de confianza que coinciden en cada teorema. |
| `llm_acceptance_percent` | mayor es mejor | Fracción (`[0, 100]`) de pruebas propuestas por LLM que superan el núcleo. Solo Verum admite esto hoy mediante el bucle de fallo cerrado de estilo LCF (véase **[Protocolo de tácticas LLM](/es/docs/tooling/llm-tactic)**); los sistemas comparables parten de una base de 0%. |

`verum benchmark metrics` imprime esta lista con la dirección
`higher_is_better`.

## Referencia de subcomandos {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Ejecuta el conjunto frente a un único sistema. Emite un
`BenchmarkResult` por cada par (teorema, métrica) para las métricas por teorema
más uno por métrica para las métricas a nivel de conjunto (p. ej., `kernel_loc`).

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare` {#compare}

Ejecuta el conjunto frente a cada sistema solicitado (o los cinco si se
omite `--system`) y emite la matriz de comparación.

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC ⭐ | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s ⭐ | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 ⭐ | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% ⭐ | 0.0% | 0.0% | 0.0% | 0.0% |
```

El marcador `⭐` decora la celda líder de cada métrica. La salida en
Markdown puede pegarse directamente en un anuncio de lanzamiento o en una
página comparativa. La salida en JSON entrega la matriz estructurada completa
más un resumen `leaders` adecuado para compuertas de CI.

### `metrics` {#metrics}

Imprime cada métrica admitida junto con su dirección `higher_is_better`,
útil para scripts de CI que necesitan saber qué dirección significa
«mejor» para una métrica dada.

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## Ejecutores de producción V0 frente a V1 {#v0-vs-v1-production-runners}

V0 incluye **ejecutores simulados** que emiten valores predefinidos que reflejan
las afirmaciones documentadas del ecosistema:

- TCB del núcleo de Verum: sujeta a un presupuesto de auditoría de un solo revisor y
  una sola sesión: el subconjunto en la frontera de confianza que produce
  veredictos. La infraestructura circundante del núcleo (apply-graph,
  despacho ATS-V, bridge-audit) forma parte del mismo crate pero
  consume veredictos del núcleo en lugar de producirlos, por lo que
  queda fuera de la TCB declarada. En cambio, los asistentes de pruebas
  convencionales distribuyen bases confiables aproximadamente dos órdenes de
  magnitud mayores: el núcleo de Coq ronda los cien mil renglones
  de OCaml, el núcleo de Lean 4 se sitúa en las decenas de
  miles, Isabelle en las decenas bajas de miles y
  Agda tiene un tamaño similar. La TCB más pequeña de Verum es el objetivo del
  diseño al estilo LCF: el resto de este benchmark busca
  medir si esa superficie reducida sigue detectando lo mismo que
  las superficies mayores.
- Velocidad de compilación: objetivo ≥ 50 KLOC/s para Verum; los compiladores
  ahead-of-time convencionales del conjunto comparativo suelen
  situarse en el rango de 15–30 KLOC/s.
- Tasa de aceptación de LLM: el bucle de fallo cerrado de estilo LCF de Verum convierte
  tácticas especulativas en veredictos de aceptación o rechazo; el
  conjunto comparativo convencional no cuenta con una función equivalente.

Estos valores predefinidos son **marcadores de posición para la forma del protocolo**, no
mediciones reales. V1+ los sustituye por ejecutores de producción que invocan
realmente a `coqc` / `lean` / `isabelle` / `agda` y miden los tiempos en
disco. La superficie de traits no cambia, por lo que la CLI, la documentación y los
scripts de CI siguen funcionando de forma idéntica.

El motivo de publicar V0 hoy es fijar el esquema, la forma de la
matriz, el contrato de detección de líderes y los formatos de salida JSON /
markdown / csv. Cuando lleguen los ejecutores de producción, todo flujo de CI
que ya consuma `verum benchmark compare --format json` se actualizará
automáticamente.

## Envolvente de reproducibilidad {#reproducibility-envelope}

Cada resultado incluye un campo opcional `repro_envelope`: un hash
del corpus de entrada + la versión de la herramienta. Cuando está presente, el mismo hash + la misma
versión de herramienta en el mismo hardware debería reproducir el mismo valor.
La envolvente es la afirmación auditable:

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

Un revisor puede tomar el hash de la envolvente, obtener la instantánea del corpus
correspondiente, instalar las versiones coincidentes de las herramientas y volver a ejecutar, obteniendo
el mismo número (dentro del ruido del hardware). La deriva aparece como una diferencia de CI
respecto a la línea base.

## Uso en CI {#ci-usage}

Fije la tabla de clasificación entre sistemas para que cualquier regresión en cualquier sistema
se detecte de inmediato:

```bash
# .github/workflows/bench.yml — se ejecuta semanalmente
verum benchmark compare --suite-name mathcomp-basics \
    --format json > today.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' today.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

El flujo de trabajo estándar para anuncios de lanzamiento:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Esquemas de salida {#output-schemas}

### JSON (`compare --format json`) {#json-compare-format-json}

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV (`compare --format csv`) {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`) {#markdown-compare-format-markdown}

Una tabla dinámica con la celda líder decorada con `⭐` (véase la demostración en vivo
anterior). Lista para pegar directamente en anuncios de lanzamiento.

## Referencias cruzadas {#cross-references}

- **[Catálogo de tácticas](/es/docs/tooling/tactic-catalogue)** — la
  superficie de combinadores que alimenta `tactic_coverage_percent`.
- **[Protocolo de tácticas LLM](/es/docs/tooling/llm-tactic)** — el
  bucle de fallo cerrado de estilo LCF que impulsa
  `llm_acceptance_percent`.
- **[Generador automático de artículos](/es/docs/tooling/auto-paper)** — todo
  borrador de artículo exportado puede incluir la matriz comparativa más reciente
  mediante `verum benchmark compare --format markdown` redirigido a la
  plantilla del artículo.
- **[Importación de sistemas externos](/es/docs/tooling/foreign-import)** — la
  operación inversa a `cross_format_exports`: importar un teorema externo a
  Verum.
- **[Caché incremental](/es/docs/tooling/incremental-cache)** — una vez
  que se verifica un benchmark, la caché de clausura abarata las ejecuciones
  posteriores.
