---
title: "core.metrics — Instrumentación compatible con Prometheus y OTel"
description: "Primitivas sin bloqueos Counter / UpDownCounter / Gauge / Histogram, un registro de cardinalidad acotada, un codificador en formato de texto Prometheus (0.0.4), un protocolo de exportador conectable y medidores EWMA al estilo Dropwizard."
status: regression-only
locale: "es"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/es/docs/stdlib/metrics"
---

# `core.metrics` — registro de métricas {#core-metrics-metrics-registry}

El registro agrupa contadores, indicadores y histogramas por nombre de métrica y valores de etiquetas. El codificador de Prometheus escribe sus observaciones en un búfer de texto. Los instrumentos escalares utilizan operaciones atómicas. Las observaciones de histograma actualizan cada cubeta acumulativa coincidente, la suma y el recuento total.

## Estructura de módulos {#module-layout}

| Submódulo | Propósito |
|-----------|-----------|
| `core.metrics` (mod) | Reexportaciones planas de la superficie pública principal |
| `core.metrics.label` | `LabelSet`, `LabelValue` — lista ordenada alineada con las etiquetas de la familia |
| `core.metrics.value` | `AtomicF64` — doble IEEE-754 mediante el patrón de bits de `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protocolo `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Codificador en formato de texto 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — estimadores suavizados de tasa |

## Taxonomía de instrumentos {#instrument-taxonomy}

| Instrumento | Semántica | `# TYPE` de Prometheus | Instrumento OTel |
|-------------|-----------|------------------------|------------------|
| `Counter` | Monotónico; `inc()`, `add(v)` (entra en pánico si `v < 0.0`; ignora `NaN`/infinito), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Bidireccional; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignora `NaN`/infinito) | `gauge` | `UpDownCounter` |
| `Gauge` | `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` arbitrarios (ignora `NaN`/infinito) | `gauge` | `ObservableGauge` |
| `Histogram` | Límites de cubeta acumulativos fijos + suma + recuento; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Todos los instrumentos escalares se apoyan en `AtomicF64` (un envoltorio sobre `AtomicU64` cuyo patrón de bits representa un doble IEEE-754). Los contadores de cubetas de histograma usan un `AtomicU64` por cubeta; la suma es un `AtomicF64` y el recuento total es un `AtomicU64`. Todas las operaciones atómicas usan `MemoryOrdering.Relaxed` — la semántica de recolección (scrape) tolera un ligero desfase de lectura.

## Registro {#registration}

Usa un registro de configuración (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig` o `HistogramConfig`) para registrar cada familia de métricas. `labels` indica los nombres de etiquetas en orden. Volver a registrar un nombre existente con el mismo `MetricKind` devuelve la familia existente; hacerlo con un tipo distinto produce un pánico. Llama a `with` con valores de etiquetas en el mismo orden, o a `unlabeled()` para una familia sin etiquetas. El `Shared<Instrument>` devuelto posee una referencia al instrumento compartido; llama a `get()` para registrar un valor.

```verum
mount core.metrics.{Registry, CounterConfig, encode};

fn scrape() -> Text {
    let registry = Registry.new();
    let requests = registry.counter(CounterConfig {
        name: "http_requests_total",
        help: "Completed requests",
        labels: ["method"],
    });
    let method: Text = "GET";
    let counter = requests.with(&[&method]);
    counter.get().inc();
    counter.get().add(2.0);
    encode(&registry)
}
```

El texto resultante es

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Resolver de nuevo la misma familia y los mismos valores de etiquetas devuelve el mismo instrumento. Conservar el manejador resuelto evita recorrer las entradas de la familia en cada observación.

`LabelSet` también proporciona `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals` y `clone`.

## Cubetas de histograma {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 límites superiores de 5 ms a 10 s
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // ordenados y deduplicados al construirse
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

El conjunto predeterminado (`DEFAULT_BUCKETS`) coincide con el valor por defecto de `client_golang` de Prometheus: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Cada cubeta finita incluye todas las observaciones menores o iguales a su límite superior. La cubeta `+Inf` contiene el número total de observaciones.

| Receta de cubetas | Cuándo usarla |
|-------------------|---------------|
| `defaults()` | Latencia HTTP/RPC, cualquier fenómeno que abarque de unos milisegundos a unos segundos |
| `exponential(start, factor, count)` | Amplio rango dinámico (profundidad de colas, tamaños de archivo) |
| `linear(start, width, count)` | Rango uniforme estrecho (cubetas de tasa de error 0–100 %) |
| `custom(&bounds)` | Alineación con cubetas SLO (0.2 / 0.5 / 1.0 / … para paneles P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` devuelve un `List<Shared<MetricFamily>>`. Para cada familia, `family.get().snapshot_entries()` lee las series y devuelve un `List<MetricEntry>` propio. Cada entrada conserva sus valores de etiquetas ordenados y la observación tomada en esa lectura. Registrar valores después no modifica esa entrada. Cada contador de histograma se lee por separado, por lo que una observación concurrente puede solaparse con la recolección.

## Formato de texto de Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` devuelve el texto completo. `encode_into` lo añade al búfer proporcionado. El codificador usa cada nombre registrado literalmente. Escapa barras invertidas y saltos de línea en el texto de ayuda, y también escapa comillas en los valores de etiquetas. Los caracteres UTF-8 se conservan.

Los histogramas emiten una línea acumulativa `_bucket` para cada límite superior, una cubeta `+Inf`, `_sum` y `_count`. Los contadores bidireccionales (`UpDownCounter`) utilizan el tipo `gauge` de Prometheus.

## Protocolo de exportador {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

El módulo `core.metrics.prometheus` aporta la codificación en texto. Una aplicación servidor puede colocar ese texto en una respuesta HTTP. Otros exportadores pueden implementar este protocolo para su propio transporte.

## `core.metrics.ewma` — estimadores suavizados de tasa {#core-metrics-ewma-smoothed-rate-estimators}

Tres primitivas en capas para magnitudes que priorizan los valores recientes y requieren memoria constante en lugar de un histograma completo. Se emplean en los promedios de carga de Unix, el estimador TCP SRTT (RFC 6298 α = 0.125), el seguimiento de tiempos de respuesta en balanceadores de carga y monitores de amplificación de escritura en almacenamiento.

### `Ewma` con α fijo {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT per RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` acota `alpha <= 0.0` a `0.001` y `alpha > 1.0` a `1.0`. Los ajustes predefinidos se alinean con los promedios de carga de `uptime` en Unix mediante `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`) y `LOAD_AVG_15` (`0.9945`): `Ewma.one_minute()`, `Ewma.five_minute()` y `Ewma.fifteen_minute()`. La primera llamada a `update` inicializa sin mezclar; `is_seeded()` y `reset()` consultan y reinician ese estado inicial.

### `TimeDecayingEwma` (estilo Dropwizard) {#timedecayingewma-dropwizard-style}

Para observaciones que llegan con cadencia no uniforme, el factor de decaimiento tiene en cuenta el tiempo real transcurrido entre las marcas `Instant` pasadas a `update(x, now)`:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Se construye con `TimeDecayingEwma.new(tau: Duration)` o `TimeDecayingEwma.one_minute()`. El módulo calcula `exp(-x)` internamente mediante reducción de rango y un polinomio de Taylor de quinto grado (precisión ~1e-6 para $x \in [0, 20]$) sin depender de un intrínseco matemático externo.

### `RateMeter` — tasa de 1/5/15 minutos (Dropwizard) {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` registra eventos por segundo en ventanas de 1, 5 y 15 minutos con un periodo de tick predeterminado de 5 segundos. `mark(n)` actualiza `count()` de inmediato y dispara un tick de ventana cuando transcurre el periodo de tick; antes de completarse el primer tick, los tres lectores de tasa devuelven `0.0`.

## Notas de rendimiento {#performance-notes}

| Operación | Perfil de coste | Comportamiento bajo concurrencia |
|-----------|-----------------|----------------------------------|
| `Counter.inc()` / `add(v)` | Bucle CAS único sobre `AtomicF64` (`MemoryOrdering.Relaxed`) | Sin bloqueos; solo reintenta ante actualización concurrente |
| `Gauge.set(v)` | Escritura atómica única en `AtomicU64` (`MemoryOrdering.Relaxed`) | Sin esperas (wait-free) |
| `Histogram.observe(v)` | Recorrido lineal sobre límites de cubeta + suma `AtomicU64` por cubeta coincidente + atómicos de recuento y suma | Sin bloqueos; sin mutex en la ruta de observación |
| `family.with(&labels)` | Búsqueda lineal `O(entries)` sobre las series | Adquiere el `Mutex` de la familia |
| `encode(&registry)` | Proporcional al total de entradas `(family × label-set)` | Toma instantáneas de la lista de familias y entradas antes de formatear |

La búsqueda lineal deliberada para etiquetas evita el coste de hashing en familias de métricas habituales con baja cardinalidad (unas decenas de conjuntos de etiquetas). Guarda en caché el manejador `Shared<Instrument>` resuelto en rutas calientes en lugar de llamar a `with` en cada evento, y mantén acotada la cardinalidad de etiquetas.

## Control de cardinalidad de etiquetas {#label-cardinality-control}

Cada familia aplica `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 conjuntos distintos de etiquetas). Cuando la tabla está llena, las series existentes siguen disponibles. Resolver un nuevo conjunto devuelve un instrumento no vinculado cuyos valores son locales al manejador y se omiten en la exportación. Elige etiquetas con un conjunto acotado de valores siempre que una serie deba permanecer visible.

## Véase también {#see-also}

- [`stdlib/tracing`](/es/docs/stdlib/tracing) — trazas y spans distribuidos; complementarios a las métricas (por evento frente a agregados).
- [`stdlib/sync`](/es/docs/stdlib/sync) — `AtomicU64` y `MemoryOrdering` usados por la ruta atómica rápida.
- [`stdlib/time`](/es/docs/stdlib/time) — `Duration` e `Instant` usados por `shutdown(timeout)` del exportador y por `core.metrics.ewma`.
