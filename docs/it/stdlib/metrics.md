---
sidebar_position: 45
title: "core.metrics — Strumentazione compatibile con Prometheus e OTel"
description: "Primitive lock-free Counter, UpDownCounter, Gauge e Histogram, istantanee Registry a cardinalità limitata, AtomicF64, codifica testuale Prometheus (0.0.4), protocollo estensibile MetricsExporter e misuratori di tasso EWMA in stile Dropwizard."
status: partial
status_detail: "I test di conformità nell'interprete passano su tutti gli 8 sottomoduli: core.metrics.ewma è stable, mentre instrument, prometheus, histogram, value, label, registry ed exporter dispongono di copertura partial; la parità AOT nativa richiede una validazione separata."
locale: "it"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/it/docs/stdlib/metrics"
---

# `core.metrics` — registro delle metriche {#core-metrics-metrics-registry}

**Livello:** Ring 3 (`runtime`) · **Mount:** `mount core.metrics.*;` (e `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` per le primitive specializzate)

`core.metrics` fornisce strumentazione aggregata lock-free, compatibile con OpenTelemetry e nativa per Prometheus. Un `Registry` raggruppa strumenti scalari (`Counter`, `UpDownCounter`, `Gauge`) e distribuzioni cumulative `Histogram` in famiglie con nome indicizzate da tuple ordinate `LabelSet`, applica un tetto di cardinalità per famiglia (`MAX_LABEL_CARDINALITY_PER_FAMILY`) e serializza le istantanee tramite il codificatore testuale Prometheus 0.0.4 oppure implementazioni personalizzate di `MetricsExporter`.

Scegliere `core.metrics` per contatori aggregati, gauge, istogrammi di latenza e medie mobili ponderate esponenzialmente. Scegliere [`core.tracing`](./tracing.md) per span distribuiti per singola richiesta e propagazione del contesto W3C Trace Context.

## Avvio rapido {#quick-start}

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

Output codificato:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Scegliere uno strumento di metriche {#choosing-a-metric-instrument}

| Esigenza | Primitiva | Semantica |
| --- | --- | --- |
| Totali monotoni (richieste servite, byte inviati, errori) | `Counter` | `AtomicF64` non decrescente (`inc`, `add`); va in panic su delta negativi |
| Valori regolati tramite incrementi e decrementi relativi (richieste in corso, connessioni attive) | `UpDownCounter` | `AtomicF64` bidirezionale (`inc`, `dec`, `add`, `sub`); esportato come `gauge` Prometheus |
| Misurazioni istantanee puntuali (profondità della coda, byte di memoria, temperatura) | `Gauge` | `set` arbitrario più regolazioni relative (`inc`, `dec`, `add`, `sub`) |
| Distribuzioni di latenza, dimensione del payload e quantili | `Histogram` | `HistogramBuckets` cumulativi lock-free (`DEFAULT_BUCKETS`), conteggio totale e somma |
| Medie mobili ponderate esponenzialmente e tassi di throughput | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Stimatori di carico e tasso di arrivo su 1/5/15 minuti in stile Dropwizard |
| Span distribuiti per singola richiesta e propagazione di W3C Trace Context | [`core.tracing`](./tracing.md) | Alberi causali di span e iniezione/estrazione dell'intestazione `traceparent` |

## Struttura dei moduli {#module-layout}

`mount core.metrics.*;` riesporta `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`, `ExportResult`, `encode` ed `encode_into`.

| Sottomodulo | Superficie pubblica |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — valori di etichetta nell'ordine di inserimento per ciascuna serie temporale |
| `core.metrics.value` | `AtomicF64` — double IEEE-754 lock-free su pattern di bit `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protocollo `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Formato di esposizione testuale Prometheus 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Tassonomia degli strumenti {#instrument-taxonomy}

| Strumento | Metodi | Semantica | `# TYPE` Prometheus | Strumento OTel |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Monotono; va in panic se `v < 0.0`; scarta silenziosamente input `NaN` e infiniti | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Bidirezionale; scarta silenziosamente input `NaN` e infiniti | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Valore arbitrario; scarta silenziosamente input `NaN` e infiniti | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Conteggi cumulativi `AtomicU64` per bucket, conteggio totale `AtomicU64`, somma `AtomicF64` | `histogram` | `Histogram` |

Tutti gli strumenti scalari (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`, `MetricFamily`, `Registry` e tutti e quattro gli handle di registrazione implementano `Send` e `Sync` (oltre a `Default` e `Debug` sugli strumenti scalari, `Default` su `Registry` e `Debug` su `AtomicF64` e `Histogram`). Tutti gli strumenti scalari memorizzano i valori in `AtomicF64` usando `MemoryOrdering.Relaxed`. Anche gli aggiornamenti dei bucket dell'istogramma usano `MemoryOrdering.Relaxed` affinché le osservazioni restino lock-free; gli scrape concorrenti possono osservare un lieve disallineamento in lettura tra bucket, conteggio e somma. A differenza degli strumenti scalari, `Histogram.observe` non filtra gli input `NaN` o infiniti.

### Esempio di `Gauge` e `UpDownCounter` {#gauge-and-updowncounter-example}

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

### `Histogram`, `HistogramBuckets` e `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Tipo | API | Note |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` ordina in modo crescente ed elimina i duplicati; `DEFAULT_BUCKETS` ha 11 limiti (`0.005` fino a `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Incrementa ogni bucket in cui `value <= bound`, oltre a `count` e `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Istantanea posseduta di sola lettura (`core.metrics.histogram.HistogramSnapshot`) |

| Ricetta per i bucket | Ideale per |
| --- | --- |
| `HistogramBuckets.defaults()` | Latenze HTTP/RPC dai millisecondi ai secondi |
| `HistogramBuckets.exponential(start, factor, count)` | Ampi intervalli dinamici come dimensioni dei payload o profondità delle code |
| `HistogramBuckets.linear(start, width, count)` | Intervalli uniformi come rapporti percentuali |
| `HistogramBuckets.custom(&bounds)` | Soglie SLO esplicite per avvisi P95/P99 |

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

## Registrazione, `LabelSet` e istantanee (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Registrazione e handle {#registration-and-handles}

Registrare le famiglie con `registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)` e `registry.histogram(HistogramConfig)`. Registrare nuovamente un nome di metrica esistente restituisce la famiglia esistente quando `MetricKind`, `label_names` ordinati e (per gli istogrammi) i limiti di `HistogramBuckets` corrispondono tutti; qualsiasi discrepanza di tipo, schema di etichette o limiti di bucket genera un panic.

Ciascuna registrazione restituisce un handle (`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`) con `.with(&[&Text]) -> Shared<Instrument>` e `.unlabeled() -> Shared<Instrument>`. Entrambi verificano che il numero di valori di etichetta forniti corrisponda a `label_names.len()` dichiarato dalla famiglia prima di memorizzare o risolvere una serie (generando un panic in caso di valori mancanti o in eccesso). La risoluzione degli stessi valori di etichetta restituisce lo stesso strumento condiviso; memorizzare nella cache l'handle `Shared<Instrument>` sui percorsi critici per evitare di ripetere la scansione lineare protetta da mutex.

### API `LabelSet` (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet` memorizza valori ordinati `List<LabelValue>` (corrispondenti all'ordine di `label_names` della famiglia) e implementa `PartialEq`, `Eq`, `Clone`, `Default` e `Debug`: `LabelSet.new()`, `LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`, `len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool` (sensibile all'ordine) e `clone(&self) -> LabelSet`.

`MetricKind` implementa `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` e `Debug`. `HistogramBuckets` implementa `PartialEq`, `Eq`, `Clone`, `Default` e `Debug`, mentre `HistogramSnapshot` implementa `PartialEq`, `Eq`, `Clone` e `Debug`.

### `Registry.snapshot()` e `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` espone `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets` e `snapshot_entries(&self) -> List<MetricEntry>`.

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

## Formato testuale Prometheus e `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Esposizione Prometheus (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` alloca un buffer e codifica tutte le famiglie registrate; `encode_into(registry: &Registry, out: &mut Text)` accoda direttamente in un buffer fornito dal chiamante. I conteggi dei valori delle etichette vengono verificati rispetto a `label_names` della famiglia anziché essere troncati silenziosamente. Le stringhe di aiuto sottopongono a escape `\` e `\n`; i valori delle etichette sottopongono a escape `\`, `\n` e `"`. I caratteri UTF-8 passano invariati. Gli istogrammi emettono righe cumulative `<name>_bucket{...,le="..."}`, un bucket `+Inf`, `<name>_sum` e `<name>_count`.

### Esportatori personalizzati (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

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

`ExportResult` possiede due varianti — `Success` e `Failure(Text)` — e implementa `PartialEq`, `Eq`, `Clone`, `Display` e `Debug`.

## `AtomicF64` lock-free (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` memorizza un `Float` IEEE-754 come pattern di bit `UInt64` all'interno di `AtomicU64`, fornendo operazioni atomiche lock-free in virgola mobile su tutti i target:

| Metodo | Firma | Comportamento |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Codifica il pattern di bit iniziale del float |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Caricamento atomico dei bit decodificato in `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Scrittura atomica wait-free dei bit |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Ciclo di retry CAS; restituisce il `Float` precedente |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Equivalente a `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Stimatori di tasso smussati (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Tre stimatori a memoria costante per medie ponderate recenti e tassi di eventi:

| Esportazione | API | Semantica |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Costanti di decadimento Unix a 1, 5 e 15 minuti per un periodo di campionamento di 5 secondi |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Smussamento con $\alpha$ fisso: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Porta $\alpha \le 0$ a `0.001` e $\alpha > 1$ a `1.0`. Il primo `update` inizializza direttamente senza mescolamento. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Decadimento basato sul tempo reale: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Calcola internamente $e^{-x}$ tramite riduzione di intervallo e un polinomio di Taylor di quinto grado (accurato fino a ~1e-6 su $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Eventi/sec in stile Dropwizard su finestre da 1, 5 e 15 minuti con periodo di tick di 5 secondi. `count()` si aggiorna immediatamente; i lettori di tasso restituiscono `0.0` finché non trascorre il primo tick di 5 secondi. |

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

## Prestazioni e controllo della cardinalità delle etichette {#performance-and-label-cardinality-control}

| Operazione | Profilo di costo | Comportamento in concorrenza |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Singolo ciclo CAS `AtomicF64` (`MemoryOrdering.Relaxed`) | Lock-free; riprova solo in caso di scritture concorrenti |
| `Gauge.set(v)` | Singola scrittura `AtomicU64` (`MemoryOrdering.Relaxed`) | Wait-free |
| `Histogram.observe(v)` | Scansione lineare dei limiti dei bucket + atomiche `AtomicU64` per bucket + atomiche count/sum | Lock-free; nessun mutex in fase di osservazione |
| `family.with(&labels)` | Scansione lineare $O(\text{entries})$ sulle serie | Acquisisce il `Mutex` della famiglia |
| `encode(&registry)` | Proporzionale al numero totale di serie tra le famiglie | Acquisisce un'istantanea della lista delle famiglie e delle serie prima della formattazione |

Ogni `MetricFamily` limita le serie memorizzate a `MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` insiemi distinti di etichette). Una volta raggiunta la capienza, le serie esistenti restano attive, mentre la risoluzione di un nuovo insieme di etichette restituisce uno `Shared<Instrument>` scollegato i cui incrementi restano locali a quell'handle e sono omessi dalle istantanee e dall'esportazione — prevenendo crescite illimitate di memoria da etichette controllate dal peer senza andare in panic sul percorso delle richieste.

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## Vedere anche {#see-also}

- [`core.tracing`](./tracing.md) — span di tracing distribuito; complementari alle metriche aggregate.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex` e `MemoryOrdering` alla base del percorso rapido atomico.
- [`core.time`](./time.md) — `Duration` e `Instant` usati da `shutdown(timeout)` dell'esportatore e da `core.metrics.ewma`.
