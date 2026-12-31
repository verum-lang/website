---
sidebar_position: 45
title: "core.metrics — Prometheus- und OTel-kompatible Instrumentierung"
description: "Sperrfreie Primitive für Counter, UpDownCounter, Gauge und Histogram, Registry-Momentaufnahmen mit begrenzter Kardinalität, AtomicF64, Prometheus-Textformat-Kodierung (0.0.4), erweiterbares MetricsExporter-Protokoll und EWMA-Ratenmesser im Dropwizard-Stil."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen in allen 8 Submodulen: core.metrics.ewma ist stabil, während instrument, prometheus, histogram, value, label, registry und exporter eine partielle Abdeckung aufweisen; native AOT-Parität erfordert eine gesonderte Validierung."
locale: "de"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/de/docs/stdlib/metrics"
---

# `core.metrics` — Metrik-Registry {#core-metrics-metrics-registry}

**Schicht:** Ring 3 (`runtime`) · **Mount:** `mount core.metrics.*;` (sowie `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` für spezialisierte Primitive)

`core.metrics` bietet sperrfreie, OpenTelemetry-kompatible und
Prometheus-native aggregierte Instrumentierung. Eine `Registry` gruppiert
skalare Instrumente (`Counter`, `UpDownCounter`, `Gauge`) und kumulative
`Histogram`-Verteilungen in benannte Familien mit geordneten `LabelSet`-Tupeln
als Schlüssel, setzt eine Kardinalitätsobergrenze pro Familie
(`MAX_LABEL_CARDINALITY_PER_FAMILY`) durch und gibt Momentaufnahmen über den
Prometheus-0.0.4-Text-Encoder oder benutzerdefinierte
`MetricsExporter`-Implementierungen aus.

Wählen Sie `core.metrics` für aggregierte Zähler, Pegelstände (Gauges),
Latenzhistogramme und exponentiell gewichtete gleitende Durchschnitte. Wählen
Sie [`core.tracing`](./tracing.md) für verteilte Spans pro Anfrage und
W3C-Trace-Context-Weitergabe.

## Schnellstart {#quick-start}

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

Kodierte Ausgabe:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Ein Metrik-Instrument wählen {#choosing-a-metric-instrument}

| Bedarf | Primitiv | Semantik |
| --- | --- | --- |
| Monotone Summen (bediente Anfragen, gesendete Bytes, Fehler) | `Counter` | Nicht fallender `AtomicF64` (`inc`, `add`); löst bei negativen Deltas Panic aus |
| Durch relative Inkremente und Dekremente angepasste Werte (laufende Anfragen, aktive Verbindungen) | `UpDownCounter` | Bidirektionaler `AtomicF64` (`inc`, `dec`, `add`, `sub`); wird als Prometheus-`gauge` exportiert |
| Punktuelle Momentanmessungen (Warteschlangentiefe, Speicherbytes, Temperatur) | `Gauge` | Beliebiges `set` zuzüglich relativer Anpassungen (`inc`, `dec`, `add`, `sub`) |
| Latenz-, Payload-Größen- und Quantilverteilungen | `Histogram` | Sperrfreie kumulative `HistogramBuckets` (`DEFAULT_BUCKETS`), Gesamtanzahl und Summe |
| Exponentiell gewichtete gleitende Durchschnitte und Durchsatzraten | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Last- und Ankunftsraten-Schätzer im Dropwizard-Stil über 1/5/15 Minuten |
| Verteilte Spans pro Anfrage und W3C-Trace-Context-Weitergabe | [`core.tracing`](./tracing.md) | Kausale Span-Bäume sowie Injektion/Extraktion des `traceparent`-Headers |

## Modullayout {#module-layout}

`mount core.metrics.*;` re-exportiert `LabelSet`, `LabelValue`, `Counter`,
`UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`,
`Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`,
`HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`,
`MetricsExporter`, `ExportResult`, `encode` und `encode_into`.

| Submodul | Öffentliche Oberfläche |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — in Einfügereihenfolge geordnete Label-Werte pro Zeitreihe |
| `core.metrics.value` | `AtomicF64` — sperrfreier IEEE-754-Double über `AtomicU64`-Bitmuster |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter`-Protokoll, `ExportResult` |
| `core.metrics.prometheus` | Prometheus-Textexpositionsformat 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Instrumenten-Taxonomie {#instrument-taxonomy}

| Instrument | Methoden | Semantik | Prometheus `# TYPE` | OTel-Instrument |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Monoton; löst Panic aus, falls `v < 0.0`; verwirft `NaN` und unendliche Eingaben stillschweigend | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Bidirektional; verwirft `NaN` und unendliche Eingaben stillschweigend | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Beliebiger Wert; verwirft `NaN` und unendliche Eingaben stillschweigend | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Kumulative `AtomicU64`-Zähler pro Bucket, `AtomicU64`-Gesamtanzahl, `AtomicF64`-Summe | `histogram` | `Histogram` |

Alle skalaren Instrumente (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`,
`Histogram`, `MetricFamily`, `Registry` sowie alle vier Registrierungs-Handles
implementieren `Send` und `Sync` (zudem `Default` und `Debug` auf den skalaren
Instrumenten, `Default` auf `Registry` sowie `Debug` auf `AtomicF64` und
`Histogram`). Alle skalaren Instrumente speichern Werte in `AtomicF64` mit
`MemoryOrdering.Relaxed`. Histogramm-Bucket-Aktualisierungen verwenden
ebenfalls `MemoryOrdering.Relaxed`, sodass Beobachtungen sperrfrei bleiben;
nebenläufige Abrufe (Scrapes) können leichte Leseabweichungen zwischen
Buckets, Anzahl und Summe beobachten. Anders als skalare Instrumente filtert
`Histogram.observe` keine `NaN`- oder unendlichen Eingaben heraus.

### Beispiel für `Gauge` und `UpDownCounter` {#gauge-and-updowncounter-example}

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

### `Histogram`, `HistogramBuckets` und `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Typ | API | Hinweise |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` sortiert aufsteigend und dedupliziert; `DEFAULT_BUCKETS` hat 11 Grenzen (`0.005` bis `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Erhöht jeden Bucket mit `value <= bound` sowie `count` und `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Nur-lesende besessene Momentaufnahme (`core.metrics.histogram.HistogramSnapshot`) |

| Bucket-Rezept | Am besten geeignet für |
| --- | --- |
| `HistogramBuckets.defaults()` | HTTP-/RPC-Latenzen im Bereich von Millisekunden bis Sekunden |
| `HistogramBuckets.exponential(start, factor, count)` | Große Dynamikbereiche wie Payload-Größen oder Warteschlangentiefen |
| `HistogramBuckets.linear(start, width, count)` | Gleichmäßige Bereiche wie Prozentanteile |
| `HistogramBuckets.custom(&bounds)` | Explizite SLO-Schwellenwerte für P95-/P99-Alarmierung |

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

## Registrierung, `LabelSet` und Momentaufnahmen (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Registrierung und Handles {#registration-and-handles}

Registrieren Sie Familien mit `registry.counter(CounterConfig)`,
`registry.up_down_counter(UpDownCounterConfig)`,
`registry.gauge(GaugeConfig)` und `registry.histogram(HistogramConfig)`. Das
erneute Registrieren eines bestehenden Metriknamens gibt die bestehende
Familie zurück, wenn `MetricKind`, die geordneten `label_names` und (bei
Histogrammen) die `HistogramBuckets`-Grenzen übereinstimmen; jede Abweichung bei
Kind, Label-Schema oder Bucket-Grenzen löst eine Panic aus.

Jede Registrierung gibt ein Handle (`CounterHandle`, `UpDownCounterHandle`,
`GaugeHandle`, `HistogramHandle`) mit `.with(&[&Text]) -> Shared<Instrument>`
und `.unlabeled() -> Shared<Instrument>` zurück. Beide prüfen vor dem
Speichern oder Auflösen einer Zeitreihe, dass die übergebene Anzahl an
Label-Werten mit der deklarierten `label_names.len()` der Familie übereinstimmt
(und lösen bei fehlenden oder überzähligen Werten eine Panic aus). Das Auflösen
derselben Label-Werte liefert dasselbe geteilte Instrument; cachen Sie das
`Shared<Instrument>`-Handle auf Hot Paths, um die mutexgeschützte lineare Suche
nicht zu wiederholen.

### `LabelSet`-API (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet` speichert geordnete `List<LabelValue>`-Werte (passend zur
Reihenfolge von `label_names` der Familie) und implementiert `PartialEq`, `Eq`,
`Clone`, `Default` und `Debug`: `LabelSet.new()`,
`LabelSet.from_slice(values: &[&Text])`,
`LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`,
`values(&self) -> &List<LabelValue>`, `len(&self) -> Int`,
`is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool`
(reihenfolgesensitiv) und `clone(&self) -> LabelSet`.

`MetricKind` implementiert `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` und
`Debug`. `HistogramBuckets` implementiert `PartialEq`, `Eq`, `Clone`,
`Default` und `Debug`, und `HistogramSnapshot` implementiert `PartialEq`,
`Eq`, `Clone` und `Debug`.

### `Registry.snapshot()` und `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` stellt `name(&self) -> &Text`, `help(&self) -> &Text`,
`kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`,
`buckets(&self) -> &HistogramBuckets` und
`snapshot_entries(&self) -> List<MetricEntry>` bereit.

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

## Prometheus-Textformat und `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Prometheus-Exposition (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` allokiert einen Puffer und kodiert alle
registrierten Familien; `encode_into(registry: &Registry, out: &mut Text)` hängt
direkt an einen vom Aufrufer bereitgestellten Puffer an. Die Anzahl der
Label-Werte wird gegen `label_names` der Familie geprüft, statt stillschweigend
abgeschnitten zu werden. Hilfetexte maskieren `\` und `\n`; Label-Werte
maskieren `\`, `\n` und `"`. UTF-8-Zeichen werden unverändert durchgereicht.
Histogramme geben kumulative `<name>_bucket{...,le="..."}`-Zeilen, einen
`+Inf`-Bucket, `<name>_sum` und `<name>_count` aus.

### Benutzerdefinierte Exporter (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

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

`ExportResult` besitzt zwei Varianten — `Success` und `Failure(Text)` — und implementiert `PartialEq`, `Eq`, `Clone`, `Display` und `Debug`.

## Sperrfreies `AtomicF64` (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` speichert ein IEEE-754-`Float` als `UInt64`-Bitmuster in einem
`AtomicU64` und bietet damit sperrfreie atomare Gleitkommaoperationen auf allen
Zielplattformen:

| Methode | Signatur | Verhalten |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Kodiert das anfängliche Float-Bitmuster |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Atomares Laden der Bits, dekodiert zu `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Wartefreies atomares Speichern der Bits |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | CAS-Wiederholungsschleife; gibt das vorherige `Float` zurück |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Äquivalent zu `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Geglättete Ratenschätzer (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Drei Schätzer mit konstantem Speicherbedarf für zeitlich gewichtete
Durchschnitte und Ereignisraten:

| Export | API | Semantik |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Unix-Abklingkonstanten für 1-, 5- und 15-Minuten-Last bei einer 5-Sekunden-Abtastperiode |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Glättung mit festem $\alpha$: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Begrenzt $\alpha \le 0$ auf `0.001` und $\alpha > 1$ auf `1.0`. Das erste `update` initialisiert direkt ohne Mischung. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Echtzeit-Abklingen: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Berechnet $e^{-x}$ intern über Bereichsreduktion und ein Taylor-Polynom fünften Grades (Genauigkeit ca. ~1e-6 auf $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Ereignisse/Sekunde im Dropwizard-Stil über 1-, 5- und 15-Minuten-Fenster mit einer 5-Sekunden-Tick-Periode. `count()` aktualisiert sofort; Ratenzugriffe geben `0.0` zurück, bis der erste 5-Sekunden-Tick verstrichen ist. |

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

## Leistung und Kontrolle der Label-Kardinalität {#performance-and-label-cardinality-control}

| Operation | Kostenprofil | Nebenläufigkeitsverhalten |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Einzelne `AtomicF64`-CAS-Schleife (`MemoryOrdering.Relaxed`) | Sperrfrei; wiederholt nur bei konkurrierenden Schreibzugriffen |
| `Gauge.set(v)` | Einzelner `AtomicU64`-Store (`MemoryOrdering.Relaxed`) | Wartefrei |
| `Histogram.observe(v)` | Lineare Suche über Bucket-Grenzen + `AtomicU64` pro Bucket + Count/Sum-Atomics | Sperrfrei; kein Mutex bei der Beobachtung |
| `family.with(&labels)` | Lineare `O(entries)`-Suche über Zeitreihen | Erwirbt Familien-`Mutex` |
| `encode(&registry)` | Proportional zur Gesamtzahl der Zeitreihen über alle Familien | Erstellt Momentaufnahmen der Familienliste und -reihen vor der Formatierung |

Jede `MetricFamily` begrenzt gespeicherte Zeitreihen auf
`MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` unterschiedliche Label-Sets). Sobald
sie voll ist, bleiben bestehende Zeitreihen aktiv, während das Auflösen eines
neuen Label-Sets ein nicht verknüpftes `Shared<Instrument>` zurückgibt, dessen
Erhöhungen lokal auf diesem Handle bleiben und in Momentaufnahmen sowie beim
Export ausgelassen werden — so wird unbegrenztes Speicherwachstum durch von
Peers gesteuerte Labels verhindert, ohne auf dem Anfragepfad eine Panic
auszulösen.

## Status {#status}

| Submodul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## Siehe auch {#see-also}

- [`core.tracing`](./tracing.md) — Spans für verteiltes Tracing; komplementär zu aggregierten Metriken.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex` und `MemoryOrdering` hinter dem atomaren Fast Path.
- [`core.time`](./time.md) — `Duration` und `Instant`, verwendet von Exporter-`shutdown(timeout)` und `core.metrics.ewma`.
