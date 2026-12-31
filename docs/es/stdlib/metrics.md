---
sidebar_position: 45
title: "core.metrics — Instrumentación compatible con Prometheus y OTel"
description: "Primitivas sin bloqueos Counter, UpDownCounter, Gauge e Histogram, instantáneas de Registry con cardinalidad acotada, AtomicF64, codificación en formato de texto Prometheus (0.0.4), protocolo conectable MetricsExporter y medidores de tasa EWMA al estilo Dropwizard."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en los 8 submódulos: core.metrics.ewma es estable, mientras que instrument, prometheus, histogram, value, label, registry y exporter cuentan con cobertura parcial; la paridad nativa AOT requiere validación por separado."
locale: "es"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/es/docs/stdlib/metrics"
---

# `core.metrics` — registro de métricas {#core-metrics-metrics-registry}

**Capa:** Anillo 3 (`runtime`) · **Importación:** `mount core.metrics.*;` (y `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` para primitivas especializadas)

`core.metrics` proporciona instrumentación agregada sin bloqueos, compatible con OpenTelemetry y nativa de Prometheus. Un `Registry` agrupa instrumentos escalares (`Counter`, `UpDownCounter`, `Gauge`) y distribuciones acumulativas `Histogram` en familias con nombre indexadas por tuplas ordenadas `LabelSet`, aplica un límite de cardinalidad por familia (`MAX_LABEL_CARDINALITY_PER_FAMILY`) y renderiza instantáneas mediante el codificador de texto Prometheus 0.0.4 o implementaciones personalizadas de `MetricsExporter`.

Elija `core.metrics` para contadores agregados, indicadores, histogramas de latencia y medias móviles ponderadas exponencialmente. Elija [`core.tracing`](./tracing.md) para intervalos distribuidos por petición y propagación de W3C Trace Context.

## Inicio rápido {#quick-start}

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

fn main() {
    let body = scrape();
    assert(body.contains(&"# TYPE http_requests_total counter"));
    assert(body.contains(&"http_requests_total{method=\"GET\"} 3"));
}
```

Salida codificada:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Cómo elegir un instrumento de métricas {#choosing-a-metric-instrument}

| Necesidad | Primitiva | Semántica |
| --- | --- | --- |
| Totales monótonos (peticiones atendidas, bytes enviados, errores) | `Counter` | `AtomicF64` no decreciente (`inc`, `add`); entra en pánico con incrementos negativos |
| Valores ajustados por incrementos y decrementos relativos (peticiones en curso, conexiones activas) | `UpDownCounter` | `AtomicF64` bidireccional (`inc`, `dec`, `add`, `sub`); se exporta en Prometheus como `gauge` |
| Mediciones instantáneas en un punto del tiempo (profundidad de cola, bytes de memoria, temperatura) | `Gauge` | Asignación arbitraria `set` más ajustes relativos (`inc`, `dec`, `add`, `sub`) |
| Distribuciones de latencia, tamaño de carga útil y cuantiles | `Histogram` | `HistogramBuckets` acumulativos sin bloqueos (`DEFAULT_BUCKETS`), conteo total y suma |
| Medias móviles ponderadas exponencialmente y tasas de rendimiento | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Estimadores de carga y tasa de llegada de 1/5/15 minutos al estilo Dropwizard |
| Intervalos distribuidos por petición y propagación de W3C Trace Context | [`core.tracing`](/es/docs/stdlib/tracing) | Árboles causales de intervalos e inyección/extracción del encabezado `traceparent` |

## Estructura de módulos {#module-layout}

`mount core.metrics.*;` reexporta `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`, `ExportResult`, `encode` y `encode_into`.

| Submódulo | Superficie pública |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — valores de etiqueta ordenados por inserción para cada serie temporal |
| `core.metrics.value` | `AtomicF64` — doble IEEE-754 sin bloqueos sobre patrones de bits `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protocolo `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Formato de exposición de texto Prometheus 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Taxonomía de instrumentos {#instrument-taxonomy}

| Instrumento | Métodos | Semántica | `# TYPE` de Prometheus | Instrumento OTel |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Monótono; entra en pánico si `v < 0.0`; descarta en silencio entradas `NaN` e infinitas | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Bidireccional; descarta en silencio entradas `NaN` e infinitas | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Valor arbitrario; descarta en silencio entradas `NaN` e infinitas | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Conteos acumulativos por cubeta en `AtomicU64`, conteo total `AtomicU64`, suma `AtomicF64` | `histogram` | `Histogram` |

Todos los instrumentos escalares (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`, `MetricFamily`, `Registry` y los cuatro manejadores de registro implementan `Send` y `Sync` (además de `Default` y `Debug` en los instrumentos escalares, `Default` en `Registry` y `Debug` en `AtomicF64` e `Histogram`). Todos los instrumentos escalares almacenan valores en `AtomicF64` usando `MemoryOrdering.Relaxed`. Las actualizaciones de cubetas de histograma también usan `MemoryOrdering.Relaxed` para que las observaciones permanezcan sin bloqueos; los raspados concurrentes pueden observar un ligero desfase de lectura entre cubetas, conteo y suma. A diferencia de los instrumentos escalares, `Histogram.observe` no filtra entradas `NaN` ni infinitas.

### Ejemplo de `Gauge` y `UpDownCounter` {#gauge-and-updowncounter-example}

```verum
mount core.metrics.{Registry, GaugeConfig, UpDownCounterConfig};

fn track_pool_state(registry: &Registry) {
    let active_conns = registry.up_down_counter(UpDownCounterConfig {
        name: "db_connections_active",
        help: "Active pooled database connections",
        labels: ["pool"],
    });
    let queue_depth = registry.gauge(GaugeConfig {
        name: "worker_queue_depth",
        help: "Current queued jobs",
        labels: [],
    });

    let primary: Text = "primary";
    let conn_metric = active_conns.with(&[&primary]);
    conn_metric.get().inc();
    conn_metric.get().add(3.0);
    conn_metric.get().dec();
    assert_eq(conn_metric.get().value(), 3.0);

    let depth = queue_depth.unlabeled();
    depth.get().set(42.0);
    depth.get().sub(2.0);
    assert_eq(depth.get().value(), 40.0);
}
```

### `Histogram`, `HistogramBuckets` y `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Tipo | API | Notas |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` ordena ascendentemente y elimina duplicados; `DEFAULT_BUCKETS` tiene 11 límites (`0.005` a `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Incrementa cada cubeta donde `value <= bound`, además de `count` y `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Instantánea en propiedad de solo lectura (`core.metrics.histogram.HistogramSnapshot`) |

| Receta de cubetas | Más adecuada para |
| --- | --- |
| `HistogramBuckets.defaults()` | Latencia HTTP/RPC que abarca de milisegundos a segundos |
| `HistogramBuckets.exponential(start, factor, count)` | Rangos dinámicos amplios como tamaños de carga útil o profundidades de cola |
| `HistogramBuckets.linear(start, width, count)` | Rangos uniformes como proporciones porcentuales |
| `HistogramBuckets.custom(&bounds)` | Umbrales SLO explícitos para alertas P95/P99 |

```verum
mount core.metrics.{Registry, HistogramConfig, HistogramBuckets};
mount core.metrics.histogram.HistogramSnapshot;

fn record_latency(registry: &Registry) -> HistogramSnapshot {
    let latency = registry.histogram(HistogramConfig {
        name: "http_request_duration_seconds",
        help: "Request duration in seconds",
        labels: ["route"],
        buckets: HistogramBuckets.custom(&[0.01, 0.05, 0.25, 1.0]),
    });

    let route: Text = "/orders";
    let hist = latency.with(&[&route]);
    hist.get().observe(0.032);
    hist.get().observe(0.180);

    let snap: HistogramSnapshot = hist.get().snapshot();
    assert_eq(snap.count(), 2_u64);
    assert(snap.sum() > 0.21);
    snap
}
```

## Registro, `LabelSet` e instantáneas (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Registro y manejadores {#registration-and-handles}

Registre familias con `registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)` y `registry.histogram(HistogramConfig)`. Volver a registrar un nombre de métrica existente devuelve la familia existente cuando coinciden `MetricKind`, el orden de `label_names` y (para histogramas) los límites de `HistogramBuckets`; cualquier discrepancia en el tipo, el esquema de etiquetas o los límites de cubetas entra en pánico.

Cada registro devuelve un manejador (`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`) con `.with(&[&Text]) -> Shared<Instrument>` y `.unlabeled() -> Shared<Instrument>`. Ambos validan que la cantidad de valores de etiqueta suministrada coincida con `label_names.len()` declarado en la familia antes de almacenar o resolver una serie (entrando en pánico si faltan valores o sobran). Resolver los mismos valores de etiqueta devuelve el mismo instrumento compartido; almacene en caché el manejador `Shared<Instrument>` en rutas críticas para evitar repetir el recorrido lineal protegido por mutex.

### API de `LabelSet` (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet` almacena valores ordenados `List<LabelValue>` (que coinciden con el orden `label_names` de la familia) e implementa `PartialEq`, `Eq`, `Clone`, `Default` y `Debug`: `LabelSet.new()`, `LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`, `len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool` (sensible al orden) y `clone(&self) -> LabelSet`.

`MetricKind` implementa `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` y `Debug`. `HistogramBuckets` implementa `PartialEq`, `Eq`, `Clone`, `Default` y `Debug`, y `HistogramSnapshot` implementa `PartialEq`, `Eq`, `Clone` y `Debug`.

### `Registry.snapshot()` y `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` expone `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets` y `snapshot_entries(&self) -> List<MetricEntry>`.

```verum
mount core.metrics.{Registry, MetricEntry, MetricSample};

fn inspect_registry(registry: &Registry) {
    for family_ref in registry.snapshot() {
        let family = family_ref.get();
        let entries: List<MetricEntry> = family.snapshot_entries();
        for entry in entries {
            match entry.sample {
                MetricSample.Scalar(v) => print(f"{family.name()} = {v}\n"),
                MetricSample.Distribution(h) => print(f"{family.name()} count={h.count()} sum={h.sum()}\n"),
            }
        }
    }
}
```

## Formato de texto Prometheus y `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Exposición Prometheus (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` asigna un búfer y codifica todas las familias registradas; `encode_into(registry: &Registry, out: &mut Text)` añade directamente en un búfer proporcionado por el llamador. La cantidad de valores de etiqueta se verifica frente a `label_names` de la familia en lugar de truncarse silenciosamente. Las cadenas de ayuda escapan `\` y `\n`; los valores de etiqueta escapan `\`, `\n` y `"`. Los caracteres UTF-8 pasan literalmente. Los histogramas emiten líneas acumulativas `<name>_bucket{...,le="..."}`, una cubeta `+Inf`, `<name>_sum` y `<name>_count`.

### Exportadores personalizados (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

```verum
mount core.metrics.{Registry, MetricsExporter, ExportResult, encode};
mount core.time.duration.Duration;

type StdoutPrometheusExporter is {};

implement MetricsExporter for StdoutPrometheusExporter {
    fn export(&self, registry: &Registry) -> ExportResult {
        let payload = encode(registry);
        print(payload);
        ExportResult.Success
    }

    fn shutdown(&self, _timeout: Duration) -> ExportResult {
        ExportResult.Success
    }
}
```

`ExportResult` tiene dos variantes — `Success` y `Failure(Text)` — e implementa `PartialEq`, `Eq`, `Clone`, `Display` y `Debug`.

## `AtomicF64` sin bloqueos (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` almacena un `Float` IEEE-754 como un patrón de bits `UInt64` dentro de `AtomicU64`, proporcionando operaciones atómicas de punto flotante sin bloqueos en todos los destinos:

| Método | Firma | Comportamiento |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Codifica el patrón de bits inicial del flotante |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Carga atómica de bits decodificada a `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Almacenamiento atómico sin espera de bits |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Bucle de reintento CAS; devuelve el `Float` anterior |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Equivalente a `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Estimadores suavizados de tasa (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Tres estimadores de memoria constante para promedios ponderados recientes y tasas de eventos:

| Exportación | API | Semántica |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Constantes de decaimiento Unix de 1, 5 y 15 minutos para un período de muestreo de 5 segundos |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Suavizado con $\alpha$ fijo: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Acota $\alpha \le 0$ a `0.001` y $\alpha > 1$ a `1.0`. El primer `update` inicializa directamente sin mezcla. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Decaimiento por tiempo de reloj real: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Calcula $e^{-x}$ internamente mediante reducción de rango y un polinomio de Taylor de quinto grado (precisión de ~1e-6 en $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Eventos/seg al estilo Dropwizard en ventanas de 1, 5 y 15 minutos con un período de pulso de 5 segundos. `count()` se actualiza de inmediato; los accesores de tasa devuelven `0.0` hasta que transcurre el primer pulso de 5 segundos. |

```verum
mount core.metrics.ewma.{Ewma, TimeDecayingEwma, RateMeter};
mount core.time.duration.Duration;
mount core.time.instant.Instant;

fn sample_estimators(rtt_ms: Float) {
    let mut srtt = Ewma.new(0.125);  // RFC 6298 TCP SRTT
    srtt.update(rtt_ms);
    let _smoothed: Float = srtt.value();

    let mut latency_ema = TimeDecayingEwma.new(Duration.from_secs(30));
    latency_ema.update(rtt_ms, Instant.now());

    let mut meter = RateMeter.new();
    meter.mark(1_u64);
    let _total: UInt64 = meter.count();
    let _rate_1m: Float = meter.one_minute_rate();
}
```

## Rendimiento y control de cardinalidad de etiquetas {#performance-and-label-cardinality-control}

| Operación | Perfil de coste | Comportamiento concurrente |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Bucle CAS único de `AtomicF64` (`MemoryOrdering.Relaxed`) | Sin bloqueos; solo reintenta ante escrituras concurrentes |
| `Gauge.set(v)` | Almacenamiento único de `AtomicU64` (`MemoryOrdering.Relaxed`) | Sin esperas (*wait-free*) |
| `Histogram.observe(v)` | Recorrido lineal sobre límites de cubeta + atómicos `AtomicU64` por cubeta + atómicos de conteo/suma | Sin bloqueos; sin mutex en la observación |
| `family.with(&labels)` | Recorrido lineal `O(entries)` sobre las series | Adquiere el `Mutex` de la familia |
| `encode(&registry)` | Proporcional al total de series entre familias | Toma instantánea de la lista de familias y series antes de formatear |

Cada `MetricFamily` limita las series almacenadas a `MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` conjuntos de etiquetas distintos). Una vez llena, las series existentes permanecen activas, mientras que resolver un nuevo conjunto de etiquetas devuelve un `Shared<Instrument>` no enlazado cuyos incrementos quedan locales a ese manejador y se omiten de las instantáneas y la exportación — evitando el crecimiento ilimitado de memoria por etiquetas controladas por el par sin entrar en pánico en la ruta de petición.

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## Véase también {#see-also}

- [`core.tracing`](./tracing.md) — intervalos de traza distribuida; complementario a las métricas agregadas.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex` y `MemoryOrdering` que respaldan la ruta rápida atómica.
- [`core.time`](./time.md) — `Duration` e `Instant` usados por `shutdown(timeout)` del exportador y `core.metrics.ewma`.
