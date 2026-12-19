---
title: "core.metrics — Prometheus- und OTel-kompatible Instrumentierung"
description: "Sperrfreie Primitiven Counter / UpDownCounter / Gauge / Histogram, eine Registry mit begrenzter Kardinalität, ein Encoder für das Prometheus-Textformat (0.0.4), ein austauschbares Exporter-Protokoll und EWMA-Meter im Dropwizard-Stil."
status: regression-only
locale: "de"
canonicalId: "stdlib/metrics"
canonicalSha256: "cda8a971219cc5e4"
slug: "/de/docs/stdlib/metrics"
---

# `core.metrics` — Metrik-Registry {#core-metrics-metrics-registry}

Die Registry gruppiert Zähler, Pegelstände und Histogramme nach Metriknamen und Labelwerten. Der Prometheus-Encoder schreibt ihre Beobachtungen in einen Textpuffer. Skalare Instrumente verwenden atomare Operationen. Histogramm-Beobachtungen aktualisieren jeden passenden Bucket, die Summe und die Gesamtanzahl.

## Modullayout {#module-layout}

| Submodul | Zweck |
|----------|-------|
| `core.metrics` (mod) | Flache Re-Exporte der öffentlichen Schnittstelle |
| `core.metrics.label` | `LabelSet`, `LabelValue` — geordnete Liste mit Familienschlüsseln |
| `core.metrics.value` | `AtomicF64` — IEEE-754-Double über `AtomicU64`-Bitmuster |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `*Config`-Typen |
| `core.metrics.exporter` | `MetricsExporter`-Protokoll, `ExportResult` |
| `core.metrics.prometheus` | Textformat-0.0.4-Encoder (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter` — geglättete Ratenschätzer |

## Instrumenten-Taxonomie {#instrument-taxonomy}

| Instrument | Semantik | Prometheus `# TYPE` | OTel-Instrument |
|------------|----------|---------------------|-----------------|
| `Counter` | Monoton; `add(v)` mit `v < 0` löst Panic aus | `counter` | `Counter` |
| `UpDownCounter` | Bidirektional; `add(±v)` | `gauge` | `UpDownCounter` |
| `Gauge` | Beliebiges `set(v)` + `add(v)` | `gauge` | `ObservableGauge` |
| `Histogram` | Feste Bucket-Grenzen + Summe + Anzahl | `histogram` | `Histogram` |

Alle skalaren Instrumente basieren auf `AtomicF64` (ein `UInt64`, dessen Bitmuster
einen IEEE-754-Double darstellt). Histogramm-Bucket-Zähler verwenden
pro Bucket ein `AtomicU64`; die Summe ist ein `AtomicF64` und die Gesamtanzahl
ist ein `AtomicU64`. Alle atomaren Operationen verwenden `MemoryOrdering.Relaxed` — die
Scrape-Semantik toleriert geringfügigen Leseversatz.

## Registrierung {#registration}

Verwenden Sie einen Konfigurations-Record, um jede Metrikfamilie zu registrieren. `labels` gibt die Labelnamen in Reihenfolge an. Rufen Sie `with` mit Werten in derselben Reihenfolge auf, oder `unlabeled()` für eine Familie ohne Labels. Das Handle besitzt eine Referenz auf das geteilte Instrument. Rufen Sie `get()` auf, um einen Wert zu erfassen.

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

Der resultierende Text lautet

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Das erneute Auflösen derselben Familie und derselben Labelwerte liefert dasselbe Instrument zurück. Das Behalten des aufgelösten Handles vermeidet bei jeder Beobachtung einen Scan durch die Einträge der Familie.

## Histogramm-Buckets {#histogram-buckets}

```verum
implement HistogramBuckets {
    public fn defaults() -> HistogramBuckets;                       // 11 Obergrenzen von 5 ms bis 10 s
    public fn custom(bounds: &[Float]) -> HistogramBuckets;         // bei Konstruktion sortiert + dedupliziert
    public fn linear(start: Float, width: Float, count: Int) -> HistogramBuckets;
    public fn exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets;
}
```

Die Standardmenge (`DEFAULT_BUCKETS`) entspricht dem Standard von Prometheus
`client_golang`: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`.
Jeder endliche Bucket enthält alle Beobachtungen kleiner oder gleich seiner Obergrenze. Der `+Inf`-Bucket enthält die Gesamtanzahl der Beobachtungen.

| Bucket-Rezept | Wann verwenden |
|---------------|----------------|
| `defaults()` | HTTP-/RPC-Latenz, jedes Phänomen im Bereich „wenige ms bis wenige Sekunden“ |
| `exponential(start, factor, count)` | Weiter Dynamikbereich (Warteschlangentiefe, Dateigrößen) |
| `linear(start, width, count)` | Enger gleichmäßiger Bereich (Fehlerraten-Buckets 0–100 %) |
| `custom(&bounds)` | SLO-Bucket-Ausrichtung (0.2 / 0.5 / 1.0 / … für P95/P99-Dashboards) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` gibt eine `List<Shared<MetricFamily>>` zurück. Für jede Familie liest `family.get().snapshot_entries()` die Zeitreihen aus und gibt eine eigene `List<MetricEntry>` zurück. Jeder Eintrag behält seine geordneten Labelwerte und die zum Zeitpunkt dieses Lesevorgangs erfasste Beobachtung. Spätere Aufzeichnungen lassen den Wert dieses Eintrags unverändert. Jeder Histogrammzähler wird einzeln ausgelesen, sodass eine nebenläufige Beobachtung den Scrape überschneiden kann.

## Prometheus-Textformat {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` gibt den vollständigen Text zurück. `encode_into` hängt ihn an den übergebenen Puffer an. Der Encoder verwendet jeden registrierten Namen unverändert. Er maskiert Backslashes und Zeilenumbrüche im Hilfetext und maskiert zudem Anführungszeichen in Labelwerten. UTF-8-Zeichen bleiben erhalten.

Histogramme geben eine kumulative Zeile für jede Obergrenze, einen `+Inf`-Bucket, die Summe und die Anzahl aus. Bidirektionale Zähler verwenden den Prometheus-Typ `gauge`.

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

Drei geschichtete Primitiven für „aktualitätsgewichtete“ Größen, die
konstanten Speicher statt eines vollständigen Histogramms benötigen. Verwendet von Unix-Load-Averages,
dem TCP-SRTT-Schätzer (RFC 6298 α = 0.125), der Antwortzeitverfolgung von
Load-Balancern und Write-Amplification-Monitoren in Speichersystemen.

### `Ewma` mit festem α {#fixed-α-ewma}

$$S_t = \\alpha \\cdot x_t + (1 - \\alpha) \\cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT gemäß RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

Voreinstellungen orientieren sich an den Unix-`uptime`-Load-Averages:
`Ewma.one_minute()`, `Ewma.five_minute()`, `Ewma.fifteen_minute()`.
Das erste `update` setzt den Startwert ohne Mischung; `is_seeded()` und `reset()`
legen den Zustand vor der Initialisierung offen.

### `TimeDecayingEwma` (Dropwizard-Stil) {#timedecayingewma-dropwizard-style}

Für Beobachtungen, die in ungleichmäßigen Abständen eintreffen — der Abklingfaktor
berücksichtigt die tatsächlich verstrichene Zeit:

$$\\text{decay} = e^{-\\Delta t / \\tau}, \\quad S_t = S_{t-1} \\cdot \\text{decay} + x_t \\cdot (1 - \\text{decay})$$

Das Modul liefert eine eigene `exp(-x)`-Approximation mit (Genauigkeit ~1e-6 für
x ∈ [0, 20]) — keine Abhängigkeit von einem Mathe-Intrinsic.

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

Ereignisse pro Sekunde in drei Fenstern — genau die Form, die jedes
Prometheus- / Grafana- / Datadog-Dashboard direkt darstellt.

## Performance-Hinweise {#performance-notes}

| Operation | Kosten (ohne Konkurrenz) | Unter Konkurrenz |
|-----------|--------------------------|------------------|
| `Counter.inc()` | ~5 ns (einzelnes atomares Add) | ~40 ns |
| `Gauge.set(v)` | ~5 ns | ~40 ns |
| `Histogram.observe(v)` | ~60 ns (11-Bucket-Standard, linearer Bucket-Scan + 2 atomare Ops) | ~150 ns |
| `family.with(&labels)` | O(entries) linearer Scan | gleich |
| `prometheus.encode(&registry)` | proportional zur Gesamtzahl der (Familie × Label-Satz)-Paare | n. z. — Snapshot |

Der bewusste lineare Scan beim Label-Lookup ist um den Faktor ~3× schneller
als Hashing für typische Familien mit ≤ 50 Einträgen; darüber hinaus
kehren sich die Kosten um und der Aufrufer sollte das Label-Schema überprüfen. Hohe
Kardinalität ist fast immer ein Designfehler, kein Fehler der Registry.

## Kontrolle der Label-Kardinalität {#label-cardinality-control}

Eine Familie speichert bis zu 4096 verschiedene Label-Sätze. Sobald die Tabelle voll ist, bleibt eine bestehende Zeitreihe verfügbar. Das Auflösen eines neuen Satzes gibt ein Instrument zurück, dessen Werte lokal am Handle verbleiben und beim Export ausgelassen werden. Wählen Sie Labels mit einer begrenzten Wertemenge, wenn eine Zeitreihe sichtbar bleiben muss.

## Siehe auch {#see-also}

- [`stdlib/tracing`](/de/docs/stdlib/tracing) — Spans verteilter Traces;
  komplementär zu Metriken (pro Ereignis vs. pro Aggregat).
- [`stdlib/sync`](/de/docs/stdlib/sync) — `AtomicU64` / `AtomicF64` für
  den atomaren Fast Path.
- [`stdlib/time`](/de/docs/stdlib/time) — `Duration` für `shutdown(timeout)`
  des Exporters und für `RateMeter`.
