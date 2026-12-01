---
title: core.metrics — Prometheus- and OTel-compatible instrumentation
description: Lock-free Counter / UpDownCounter / Gauge / Histogram primitives, a bounded-cardinality registry, a Prometheus text-format (0.0.4) encoder, a pluggable exporter protocol, and Dropwizard-style EWMA meters.
status: regression-only
---

# `core.metrics` — metrics registry

The registry groups counters, gauges and histograms by metric name and label values. The Prometheus encoder writes their observations to a text buffer. Scalar instruments use atomic operations. Histogram observations update each matching bucket, the sum and the total count.

## Module layout

| Submodule | Purpose |
|-----------|---------|
| `core.metrics` (mod) | Flat re-exports of the public surface |
| `core.metrics.label` | `LabelSet`, `LabelValue` — ordered list keyed by family labels |
| `core.metrics.value` | `AtomicF64` — IEEE-754 double via `AtomicU64` bit-pattern |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `*Config` types |
| `core.metrics.exporter` | `MetricsExporter` protocol, `ExportResult` |
| `core.metrics.prometheus` | Text-format 0.0.4 encoder (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter` — smoothed rate estimators |

## Instrument taxonomy

| Instrument | Semantics | Prometheus `# TYPE` | OTel instrument |
|------------|-----------|---------------------|-----------------|
| `Counter` | Monotonic; `add(v)` with `v < 0` panics | `counter` | `Counter` |
| `UpDownCounter` | Bi-directional; `add(±v)` | `gauge` | `UpDownCounter` |
| `Gauge` | Arbitrary `set(v)` + `add(v)` | `gauge` | `ObservableGauge` |
| `Histogram` | Fixed bucket bounds + sum + count | `histogram` | `Histogram` |

All scalar instruments are backed by `AtomicF64` (a `UInt64` whose bit
pattern represents an IEEE-754 double). Histogram bucket counts use
per-bucket `AtomicU64`; the sum is an `AtomicF64` and the total count
is an `AtomicU64`. All atomics use `MemoryOrdering.Relaxed` — scrape
semantics tolerate slight read skew.

## Registration

Use a configuration record to register each metric family. `labels` gives the label names in order. Call `with` with values in the same order, or `unlabeled()` for a family with no labels. The handle owns a reference to the shared instrument. Call `get()` to record a value.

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

The resulting text is

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Resolving the same family and label values again returns the same instrument. Keeping the resolved handle avoids a scan through the family's entries on each observation.

## Histogram buckets

```verum
implement HistogramBuckets {
    public fn defaults() -> HistogramBuckets;                       // 11 upper bounds from 5 ms to 10 s
    public fn custom(bounds: &[Float]) -> HistogramBuckets;         // sorted + deduped on construction
    public fn linear(start: Float, width: Float, count: Int) -> HistogramBuckets;
    public fn exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets;
}
```

The default set (`DEFAULT_BUCKETS`) is the Prometheus client\_golang
default: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`.
Each finite bucket includes all observations at or below its upper bound. The `+Inf` bucket contains the total observation count.

| Bucket recipe | When to use |
|---------------|-------------|
| `defaults()` | HTTP/RPC latency, any "a few ms to a few seconds" phenomenon |
| `exponential(start, factor, count)` | Wide dynamic range (queue depth, file sizes) |
| `linear(start, width, count)` | Narrow uniform range (error-rate buckets 0–100%) |
| `custom(&bounds)` | SLO bucket alignment (0.2 / 0.5 / 1.0 / … for P95/P99 dashboards) |

## `Registry` + `MetricKind`

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` returns a `List<Shared<MetricFamily>>`. For each family, `family.get().snapshot_entries()` reads the series and returns an owned `List<MetricEntry>`. Each entry keeps its ordered label values and the observation taken at that read. Recording later leaves that entry's value unchanged. Each histogram counter is read separately, so a concurrent observation can overlap the scrape.

## Prometheus text format

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` returns the complete text. `encode_into` appends it to the supplied buffer. The encoder uses each registered name verbatim. It escapes backslashes and newlines in help text, and also escapes quotation marks in label values. UTF-8 characters are preserved.

Histograms emit a cumulative line for every upper bound, a `+Inf` bucket, the sum and the count. Bidirectional counters use the Prometheus `gauge` type.

## Exporter protocol

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

The `core.metrics.prometheus` module supplies text encoding. A serving application can place that text in an HTTP response. Other exporters can implement this protocol for their transport.

## `core.metrics.ewma` — smoothed rate estimators

Three layered primitives for "recent-heavy" quantities that need
constant memory instead of a full histogram. Used by Unix load
averages, the TCP SRTT estimator (RFC 6298 α = 0.125), load balancer
response-time tracking, and storage write-amplification monitors.

### Fixed-α `Ewma`

$$S_t = \\alpha \\cdot x_t + (1 - \\alpha) \\cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT per RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

Presets align with Unix `uptime` load averages:
`Ewma.one_minute()`, `Ewma.five_minute()`, `Ewma.fifteen_minute()`.
The first `update` seeds without mixing; `is_seeded()` and `reset()`
expose the pre-seeded state.

### `TimeDecayingEwma` (Dropwizard-style)

For observations arriving at non-uniform cadence — the decay factor
accounts for the actual elapsed time:

$$\\text{decay} = e^{-\\Delta t / \\tau}, \\quad S_t = S_{t-1} \\cdot \\text{decay} + x_t \\cdot (1 - \\text{decay})$$

The module ships its own `exp(-x)` approximation (accuracy ~1e-6 for
x ∈ [0, 20]) — no dependency on a math intrinsic.

### `RateMeter` — Dropwizard 1/5/15-minute rate

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

Events-per-second in three windows — the familiar shape every
Prometheus / Grafana / Datadog dashboard renders out of the box.

## Performance notes

| Operation | Cost (uncontended) | Under contention |
|-----------|--------------------|------------------|
| `Counter.inc()` | ~5 ns (single atomic add) | ~40 ns |
| `Gauge.set(v)` | ~5 ns | ~40 ns |
| `Histogram.observe(v)` | ~60 ns (11-bucket default, linear bucket scan + 2 atomics) | ~150 ns |
| `family.with(&labels)` | O(entries) linear scan | same |
| `prometheus.encode(&registry)` | proportional to total (family × label-set) pairs | n/a — snapshotted |

The intentional linear scan in label lookup is a factor of ~3× faster
than hashing for the typical ≤ 50-entry family; beyond that, the
cost flips and the caller should re-examine the label schema. High
cardinality is almost always a design bug, not a registry bug.

## Label-cardinality control

A family retains up to 4096 distinct label sets. Once the table is full, an existing series remains available. Resolving a new set returns an instrument whose values are local to the handle and omitted from export. Choose labels with a bounded set of values when a series must remain visible.

## See also

- [`stdlib/tracing`](/docs/stdlib/tracing) — distributed-trace spans;
  complementary to metrics (per-event vs per-aggregate).
- [`stdlib/sync`](/docs/stdlib/sync) — `AtomicU64` / `AtomicF64` used
  by the atomic fast path.
- [`stdlib/time`](/docs/stdlib/time) — `Duration` used by exporter
  `shutdown(timeout)` and by `RateMeter`.
