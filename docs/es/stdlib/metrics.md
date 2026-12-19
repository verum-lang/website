---
title: "core.metrics — Instrumentación compatible con Prometheus y OTel"
description: "Primitivas sin bloqueos Counter / UpDownCounter / Gauge / Histogram, registro de cardinalidad acotada, codificador de formato de texto Prometheus (0.0.4), protocolo de exportador conectable y medidores EWMA al estilo Dropwizard."
status: regression-only
locale: "es"
canonicalId: "stdlib/metrics"
canonicalSha256: "cda8a971219cc5e4"
slug: "/es/docs/stdlib/metrics"
---

# `core.metrics` — registro de métricas {#core-metrics-metrics-registry}

El registro agrupa contadores, medidores e histogramas por nombre de métrica y
valores de etiqueta. El codificador de Prometheus escribe sus observaciones en
un búfer de texto. Los instrumentos escalares emplean operaciones atómicas. Las
observaciones de histograma actualizan cada cubeta (*bucket*) coincidente, la
suma y el recuento total.

## Estructura de módulos {#module-layout}

| Submódulo | Propósito |
|-----------|-----------|
| `core.metrics` (mod) | Reexportaciones planas de la superficie pública |
| `core.metrics.label` | `LabelSet`, `LabelValue` — lista ordenada indexada por etiquetas de familia |
| `core.metrics.value` | `AtomicF64` — doble IEEE-754 mediante patrón de bits `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, tipos `*Config` |
| `core.metrics.exporter` | Protocolo `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Codificador de formato de texto 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter` — estimadores de tasa suavizada |

## Taxonomía de instrumentos {#instrument-taxonomy}

| Instrumento | Semántica | `# TYPE` de Prometheus | Instrumento OTel |
|-------------|-----------|------------------------|------------------|
| `Counter` | Monótono; `add(v)` con `v < 0` provoca pánico | `counter` | `Counter` |
| `UpDownCounter` | Bidireccional; `add(±v)` | `gauge` | `UpDownCounter` |
| `Gauge` | `set(v)` + `add(v)` arbitrarios | `gauge` | `ObservableGauge` |
| `Histogram` | Límites de cubeta fijos + suma + recuento | `histogram` | `Histogram` |

Todos los instrumentos escalares están respaldados por `AtomicF64` (un `UInt64`
cuyo patrón de bits representa un doble IEEE-754). Los recuentos de cubetas de
histograma utilizan `AtomicU64` por cubeta; la suma es un `AtomicF64` y el
recuento total es un `AtomicU64`. Todos los atómicos utilizan
`MemoryOrdering.Relaxed`: la semántica de recolección (*scrape*) tolera un ligero
sesgo de lectura.

## Registro {#registration}

Use un registro de configuración para dar de alta cada familia de métricas.
`labels` proporciona los nombres de las etiquetas en orden. Llame a `with` con
los valores en el mismo orden, o a `unlabeled()` para una familia sin etiquetas.
El manejador posee una referencia al instrumento compartido. Llame a `get()`
para registrar un valor.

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

Volver a resolver la misma familia y los mismos valores de etiqueta devuelve el
mismo instrumento. Conservar el manejador resuelto evita recorrer las entradas
de la familia en cada observación.

## Cubetas de histograma {#histogram-buckets}

```verum
implement HistogramBuckets {
    public fn defaults() -> HistogramBuckets;                       // 11 límites superiores de 5 ms a 10 s
    public fn custom(bounds: &[Float]) -> HistogramBuckets;         // ordenados + deduplicados al construir
    public fn linear(start: Float, width: Float, count: Int) -> HistogramBuckets;
    public fn exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets;
}
```

El conjunto predeterminado (`DEFAULT_BUCKETS`) es el valor por defecto de
Prometheus client\_golang:
`[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`.
Cada cubeta finita incluye todas las observaciones iguales o inferiores a su
límite superior. La cubeta `+Inf` contiene el recuento total de observaciones.

| Receta de cubetas | Cuándo usarla |
|-------------------|---------------|
| `defaults()` | Latencia HTTP/RPC, cualquier fenómeno de «unos pocos ms a unos pocos segundos» |
| `exponential(start, factor, count)` | Amplio rango dinámico (profundidad de cola, tamaños de archivo) |
| `linear(start, width, count)` | Rango uniforme estrecho (cubetas de tasa de error 0–100 %) |
| `custom(&bounds)` | Alineación de cubetas SLO (0.2 / 0.5 / 1.0 / … para paneles P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` devuelve una `List<Shared<MetricFamily>>`. Para cada
familia, `family.get().snapshot_entries()` lee la serie y devuelve una
`List<MetricEntry>` propia. Cada entrada conserva sus valores de etiqueta
ordenados y la observación tomada en esa lectura. Registrar después deja sin
cambios el valor de esa entrada. Cada contador de histograma se lee por separado,
de modo que una observación concurrente puede superponerse con la recolección.

## Formato de texto de Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` devuelve el texto completo. `encode_into` lo añade al búfer
proporcionado. El codificador usa cada nombre registrado literalmente. Escapa
barras invertidas y saltos de línea en el texto de ayuda, y también escapa
comillas en los valores de etiqueta. Los caracteres UTF-8 se conservan.

Los histogramas emiten una línea acumulada para cada límite superior, una cubeta
`+Inf`, la suma y el recuento. Los contadores bidireccionales emplean el tipo
`gauge` de Prometheus.

## Protocolo de exportador {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

El módulo `core.metrics.prometheus` proporciona codificación de texto. Una
aplicación de servidor puede incluir ese texto en una respuesta HTTP. Otros
exportadores pueden implementar este protocolo para su transporte.

## `core.metrics.ewma` — estimadores de tasa suavizada {#core-metrics-ewma-smoothed-rate-estimators}

Tres primitivas en capas para magnitudes con peso reciente que requieren memoria
constante en lugar de un histograma completo. Utilizadas por los promedios de
carga de Unix, el estimador TCP SRTT (RFC 6298 α = 0.125), el seguimiento de
tiempos de respuesta en balanceadores de carga y los monitores de amplificación
de escritura en almacenamiento.

### `Ewma` con α fijo {#fixed-α-ewma}

$$S_t = \\alpha \\cdot x_t + (1 - \\alpha) \\cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT según RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

Los preajustes se alinean con los promedios de carga de `uptime` en Unix:
`Ewma.one_minute()`, `Ewma.five_minute()`, `Ewma.fifteen_minute()`.
La primera llamada a `update` inicializa la semilla sin mezclar; `is_seeded()` y
`reset()` exponen el estado previo a la inicialización.

### `TimeDecayingEwma` (estilo Dropwizard) {#timedecayingewma-dropwizard-style}

Para observaciones que llegan con cadencia no uniforme: el factor de decaimiento
tiene en cuenta el tiempo real transcurrido:

$$\\text{decay} = e^{-\\Delta t / \\tau}, \\quad S_t = S_{t-1} \\cdot \\text{decay} + x_t \\cdot (1 - \\text{decay})$$

El módulo incluye su propia aproximación de `exp(-x)` (precisión ~1e-6 para
x ∈ [0, 20]), sin depender de un intrínseco matemático.

### `RateMeter` — tasa de 1/5/15 minutos al estilo Dropwizard {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

Eventos por segundo en tres ventanas: la forma habitual que cualquier panel de
Prometheus / Grafana / Datadog representa de inmediato.

## Notas de rendimiento {#performance-notes}

| Operación | Coste (sin contención) | Con contención |
|-----------|------------------------|----------------|
| `Counter.inc()` | ~5 ns (una suma atómica) | ~40 ns |
| `Gauge.set(v)` | ~5 ns | ~40 ns |
| `Histogram.observe(v)` | ~60 ns (11 cubetas por defecto, recorrido lineal de cubetas + 2 atómicos) | ~150 ns |
| `family.with(&labels)` | recorrido lineal O(entries) | igual |
| `prometheus.encode(&registry)` | proporcional al total de pares (familia × conjunto de etiquetas) | n/a — instantánea |

El recorrido lineal intencionado en la búsqueda de etiquetas es un factor de
~3× más rápido que el hashing para la familia típica de ≤ 50 entradas; por
encima de ese umbral, el coste se invierte y el llamador debería reconsiderar el
esquema de etiquetas. Una cardinalidad alta casi siempre es un error de diseño,
no un error del registro.

## Control de cardinalidad de etiquetas {#label-cardinality-control}

Una familia conserva hasta 4096 conjuntos de etiquetas distintos. Una vez llena
la tabla, cualquier serie existente sigue disponible. Resolver un conjunto nuevo
devuelve un instrumento cuyos valores son locales al manejador y se omiten de la
exportación. Elija etiquetas con un conjunto acotado de valores cuando una serie
deba permanecer visible.

## Véase también {#see-also}

- [`stdlib/tracing`](/es/docs/stdlib/tracing) — tramos (*spans*) de trazado
  distribuido; complementarios a las métricas (por evento frente a por agregado).
- [`stdlib/sync`](/es/docs/stdlib/sync) — `AtomicU64` / `AtomicF64` utilizados
  por la ruta rápida atómica.
- [`stdlib/time`](/es/docs/stdlib/time) — `Duration` utilizado por
  `shutdown(timeout)` del exportador y por `RateMeter`.