---
title: "core.metrics — Prometheus- und OTel-kompatible Instrumentierung"
description: "Sperrfreie Primitiven Counter / UpDownCounter / Gauge / Histogram, eine Registry mit begrenzter Kardinalität, ein Encoder für das Prometheus-Textformat (0.0.4), ein austauschbares Exporter-Protokoll und EWMA-Meter im Dropwizard-Stil."
status: regression-only
locale: "de"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/de/docs/stdlib/metrics"
---

# `core.metrics` — Metrik-Registry {#core-metrics-metrics-registry}

Die Registry gruppiert Counter, Gauges und Histogramme nach Metriknamen und Label-Werten. Der Prometheus-Encoder schreibt ihre Beobachtungen in einen Textpuffer. Skalare Instrumente nutzen atomare Operationen. Histogramm-Beobachtungen aktualisieren jeden passenden kumulativen Bucket, die Summe und die Gesamtanzahl.

## Modullayout {#module-layout}

| Submodul | Zweck |
|----------|-------|
| `core.metrics` (mod) | Flache Re-Exports der wichtigsten öffentlichen Oberfläche |
| `core.metrics.label` | `LabelSet`, `LabelValue` — geordnete Liste passend zu den Familien-Labels |
| `core.metrics.value` | `AtomicF64` — IEEE-754-Double über das Bitmuster eines `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protokoll `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Encoder für das Textformat 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — geglättete Ratenschätzer |

## Instrumenten-Taxonomie {#instrument-taxonomy}

| Instrument | Semantik | Prometheus `# TYPE` | OTel-Instrument |
|------------|----------|---------------------|-----------------|
| `Counter` | Monoton; `inc()`, `add(v)` (löst bei `v < 0.0` eine Panic aus; ignoriert `NaN`/unendliche Werte), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Bidirektional; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignoriert `NaN`/unendliche Werte) | `gauge` | `UpDownCounter` |
| `Gauge` | Beliebiges `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignoriert `NaN`/unendliche Werte) | `gauge` | `ObservableGauge` |
| `Histogram` | Feste kumulative Bucket-Grenzen + Summe + Zähler; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Alle skalaren Instrumente basieren auf `AtomicF64` (einem Wrapper um `AtomicU64`, dessen Bitmuster ein IEEE-754-Double darstellt). Histogramm-Bucket-Zähler verwenden pro Bucket ein `AtomicU64`; die Summe ist ein `AtomicF64` und die Gesamtanzahl ein `AtomicU64`. Alle atomaren Operationen verwenden `MemoryOrdering.Relaxed` — die Scrape-Semantik toleriert geringfügigen Leseversatz.

## Registrierung {#registration}

Verwenden Sie einen Konfigurations-Record (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig` oder `HistogramConfig`), um jede Metrikfamilie zu registrieren. `labels` gibt die Label-Namen in fester Reihenfolge an. Eine erneute Registrierung desselben Namens mit demselben `MetricKind` gibt die vorhandene Familie zurück; ein abweichender Typ löst eine Panic aus. Rufen Sie `with` mit Label-Werten in derselben Reihenfolge oder `unlabeled()` für eine Familie ohne Labels auf. Das zurückgegebene `Shared<Instrument>` hält eine Referenz auf das geteilte Instrument; rufen Sie `get()` auf, um einen Wert zu erfassen.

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

Der resultierende Text lautet:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Ein erneutes Auflösen derselben Familie und derselben Label-Werte gibt dasselbe Instrument zurück. Das Zwischenspeichern des aufgelösten Handles vermeidet bei jeder Beobachtung einen Durchlauf durch die Einträge der Familie.

`LabelSet` bietet außerdem `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals` und `clone`.

## Histogramm-Buckets {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 Obergrenzen von 5 ms bis 10 s
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // bei Konstruktion sortiert und dedupliziert
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

Der Standardsatz (`DEFAULT_BUCKETS`) entspricht dem Standard von Prometheus `client_golang`: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Jeder endliche Bucket umfasst alle Beobachtungen bis einschließlich seiner Obergrenze. Der Bucket `+Inf` enthält die Gesamtanzahl aller Beobachtungen.

| Bucket-Rezept | Einsatzbereich |
|---------------|----------------|
| `defaults()` | HTTP/RPC-Latenz, beliebige Vorgänge im Bereich weniger Millisekunden bis weniger Sekunden |
| `exponential(start, factor, count)` | Großer Dynamikbereich (Warteschlangentiefe, Dateigrößen) |
| `linear(start, width, count)` | Enger, gleichmäßiger Bereich (Fehlerraten-Buckets 0–100 %) |
| `custom(&bounds)` | Ausrichtung an SLO-Buckets (0.2 / 0.5 / 1.0 / … für P95/P99-Dashboards) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` gibt ein `List<Shared<MetricFamily>>` zurück. Für jede Familie liest `family.get().snapshot_entries()` die Reihen und gibt ein besessenes `List<MetricEntry>` zurück. Jeder Eintrag behält seine geordneten Label-Werte und die zum Lesezeitpunkt erfasste Beobachtung. Spätere Aufzeichnungen ändern den Wert dieses Eintrags nicht. Jeder Histogramm-Zähler wird einzeln gelesen, sodass eine gleichzeitige Beobachtung sich mit dem Scrape überschneiden kann.

## Prometheus-Textformat {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` gibt den vollständigen Text zurück. `encode_into` hängt ihn an den übergebenen Puffer an. Der Encoder übernimmt jeden registrierten Namen unverändert. Er maskiert Backslashes und Zeilenumbrüche im Hilfetext sowie Anführungszeichen in Label-Werten. UTF-8-Zeichen bleiben erhalten.

Histogramme geben eine kumulative `_bucket`-Zeile für jede Obergrenze, einen `+Inf`-Bucket, `_sum` und `_count` aus. Bidirektionale Counter (`UpDownCounter`) verwenden den Prometheus-Typ `gauge`.

## Exporter-Protokoll {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

Das Modul `core.metrics.prometheus` stellt die Textkodierung bereit. Eine Server-Anwendung kann diesen Text in eine HTTP-Antwort einsetzen. Andere Exporter können dieses Protokoll für ihren jeweiligen Transport implementieren.

## `core.metrics.ewma` — geglättete Ratenschätzer {#core-metrics-ewma-smoothed-rate-estimators}

Drei geschichtete Primitiven für Größen mit Schwerpunkt auf aktuellen Werten, die konstanten Speicher statt eines vollständigen Histogramms benötigen. Eingesetzt für Unix-Load-Averages, den TCP-SRTT-Schätzer (RFC 6298 α = 0.125), Antwortzeitverfolgung in Load-Balancern und Write-Amplification-Monitore in Speichersystemen.

### `Ewma` mit festem α {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT per RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` begrenzt `alpha <= 0.0` auf `0.001` und `alpha > 1.0` auf `1.0`. Die Voreinstellungen entsprechen den Load-Averages von Unix `uptime` anhand von `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`) und `LOAD_AVG_15` (`0.9945`): `Ewma.one_minute()`, `Ewma.five_minute()` und `Ewma.fifteen_minute()`. Der erste Aufruf von `update` initialisiert ohne Mischung; `is_seeded()` und `reset()` fragen den Initialisierungszustand ab und setzen ihn zurück.

### `TimeDecayingEwma` (Dropwizard-Stil) {#timedecayingewma-dropwizard-style}

Für Beobachtungen in ungleichmäßigen Abständen berücksichtigt der Abklingfaktor die tatsächlich verstrichene Zeit zwischen den an `update(x, now)` übergebenen `Instant`-Zeitstempeln:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Konstruktion über `TimeDecayingEwma.new(tau: Duration)` oder `TimeDecayingEwma.one_minute()`. Das Modul berechnet `exp(-x)` intern über Bereichsreduktion und ein Taylor-Polynom fünften Grades (Genauigkeit ~1e-6 für $x \in [0, 20]$), ohne von einem externen Mathe-Intrinsic abzuhängen.

### `RateMeter` — Dropwizard-1/5/15-Minuten-Rate {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` misst Ereignisse pro Sekunde über Zeitfenster von 1, 5 und 15 Minuten mit einem Standard-Tick-Intervall von 5 Sekunden. `mark(n)` aktualisiert `count()` sofort und löst einen Fenster-Tick aus, sobald das Tick-Intervall abgelaufen ist; vor dem ersten abgeschlossenen Tick liefern die drei Raten-Zugriffsmethoden `0.0`.

## Performance-Hinweise {#performance-notes}

| Operation | Kostenprofil | Nebenläufigkeitsverhalten |
|-----------|--------------|---------------------------|
| `Counter.inc()` / `add(v)` | Einzelne `AtomicF64`-CAS-Schleife (`MemoryOrdering.Relaxed`) | Sperrfrei; Wiederholung nur bei paralleler Aktualisierung |
| `Gauge.set(v)` | Einzelner `AtomicU64`-Store (`MemoryOrdering.Relaxed`) | Wartefrei |
| `Histogram.observe(v)` | Linearer Scan über Bucket-Grenzen + `AtomicU64`-Addition je passendem Bucket + Zähler- und Summen-Atomics | Sperrfrei; kein Mutex auf dem Beobachtungspfad |
| `family.with(&labels)` | Linearer Scan `O(entries)` über die Zeitreihen | Erwirbt den `Mutex` der Familie |
| `encode(&registry)` | Proportional zur Gesamtzahl der Einträge `(family × label-set)` | Erstellt vor dem Formatieren einen Snapshot der Familienliste und Einträge |

Der bewusste lineare Scan bei der Label-Suche vermeidet Hashing-Overhead für typische Metrikfamilien mit niedriger Kardinalität (einige Dutzend Label-Kombinationen). Cachen Sie auf heißen Pfaden das aufgelöste `Shared<Instrument>`-Handle, statt bei jedem Ereignis `with` aufzurufen, und halten Sie die Label-Kardinalität begrenzt.

## Kontrolle der Label-Kardinalität {#label-cardinality-control}

Jede Familie erzwingt `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 verschiedene Label-Sätze). Sobald die Tabelle voll ist, bleiben bestehende Reihen verfügbar. Das Auflösen eines neuen Label-Satzes gibt ein nicht verknüpftes Instrument zurück, dessen Werte lokal am Handle bleiben und vom Export ausgeschlossen sind. Wählen Sie Labels mit begrenzter Wertemenge, wenn eine Reihe sichtbar bleiben muss.

## Siehe auch {#see-also}

- [`stdlib/tracing`](/de/docs/stdlib/tracing) — Spans für verteiltes Tracing; ergänzend zu Metriken (pro Ereignis statt aggregiert).
- [`stdlib/sync`](/de/docs/stdlib/sync) — `AtomicU64` und `MemoryOrdering`, die vom atomaren Schnellpfad verwendet werden.
- [`stdlib/time`](/de/docs/stdlib/time) — `Duration` und `Instant`, die von `shutdown(timeout)` im Exporter und von `core.metrics.ewma` verwendet werden.
