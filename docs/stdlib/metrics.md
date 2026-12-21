---
title: core.metrics — Prometheus- and OTel-compatible instrumentation
description: Lock-free Counter / UpDownCounter / Gauge / Histogram primitives, a bounded-cardinality registry, a Prometheus text-format (0.0.4) encoder, a pluggable exporter protocol, and Dropwizard-style EWMA meters.
status: regression-only
---

# `core.metrics` — metrics registry

The registry groups counters, gauges, and histograms by metric name and label values. The Prometheus encoder writes their observations to a text buffer. Scalar instruments use atomic operations. Histogram observations update each matching cumulative bucket, the sum, and the total count.

## Module layout

| Submodule | Purpose |
|-----------|---------|
| `core.metrics` (mod) | Flat re-exports of the primary public surface |
| `core.metrics.label` | `LabelSet`, `LabelValue` — ordered list keyed by family labels |
| `core.metrics.value` | `AtomicF64` — IEEE-754 double via `AtomicU64` bit-pattern |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` protocol, `ExportResult` |
| `core.metrics.prometheus` | Text-format 0.0.4 encoder (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — smoothed rate estimators |

## Instrument taxonomy

| Instrument | Semantics | Prometheus `# TYPE` | OTel instrument |
|------------|-----------|---------------------|-----------------|
| `Counter` | Monotonic; `inc()`, `add(v)` (panics if `v < 0.0`; ignores `NaN`/infinite), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Bi-directional; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignores `NaN`/infinite) | `gauge` | `UpDownCounter` |
| `Gauge` | Arbitrary `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignores `NaN`/infinite) | `gauge` | `ObservableGauge` |
| `Histogram` | Fixed cumulative bucket bounds + sum + count; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

All scalar instruments are backed by `AtomicF64` (wrapping an `AtomicU64` whose bit pattern represents an IEEE-754 double). Histogram bucket counts use per-bucket `AtomicU64`; the sum is an `AtomicF64` and the total count is an `AtomicU64`. All atomics use `MemoryOrdering.Relaxed` — scrape semantics tolerate slight read skew.

## Registration

Use a configuration record (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, or `HistogramConfig`) to register each metric family. `labels` gives the label names in order. Re-registering an existing name with the same `MetricKind` returns the existing family; re-registering it with a different kind panics. Call `with` with label values in the same order, or `unlabeled()` for a family with no labels. The returned `Shared<Instrument>` owns a reference to the shared instrument; call `get()` to record a value.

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

`LabelSet` also provides `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals`, and `clone`.

## Histogram buckets

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 upper bounds from 5 ms to 10 s
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // sorted and deduplicated on construction
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

The default set (`DEFAULT_BUCKETS`) is the Prometheus `client_golang` default: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Each finite bucket includes all observations at or below its upper bound. The `+Inf` bucket contains the total observation count.

| Bucket recipe | When to use |
|---------------|-------------|
| `defaults()` | HTTP/RPC latency, any phenomenon spanning a few milliseconds to a few seconds |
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

Histograms emit a cumulative `_bucket` line for every upper bound, a `+Inf` bucket, `_sum`, and `_count`. Bidirectional counters (`UpDownCounter`) use the Prometheus `gauge` type.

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

Three layered primitives for "recent-heavy" quantities that need constant memory instead of a full histogram. Used by Unix load averages, the TCP SRTT estimator (RFC 6298 α = 0.125), load balancer response-time tracking, and storage write-amplification monitors.

### Fixed-α `Ewma`

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT per RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` clamps `alpha <= 0.0` to `0.001` and `alpha > 1.0` to `1.0`. Presets align with Unix `uptime` load averages using `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`), and `LOAD_AVG_15` (`0.9945`): `Ewma.one_minute()`, `Ewma.five_minute()`, and `Ewma.fifteen_minute()`. The first `update` seeds without mixing; `is_seeded()` and `reset()` expose and clear the seeded state.

### `TimeDecayingEwma` (Dropwizard-style)

For observations arriving at non-uniform cadence, the decay factor accounts for the actual elapsed time between `Instant` timestamps passed to `update(x, now)`:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Construct with `TimeDecayingEwma.new(tau: Duration)` or `TimeDecayingEwma.one_minute()`. The module computes `exp(-x)` internally using range reduction and a fifth-degree Taylor polynomial (accurate to ~1e-6 for $x \in [0, 20]$) without depending on an external math intrinsic.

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

`RateMeter` tracks events per second across 1-, 5-, and 15-minute windows with a default 5-second tick period. `mark(n)` updates `count()` immediately and triggers a window tick once the tick period has elapsed; before the first tick completes, the three rate accessors return `0.0`.

## Performance notes

| Operation | Cost profile | Concurrency behavior |
|-----------|--------------|----------------------|
| `Counter.inc()` / `add(v)` | Single `AtomicF64` CAS loop (`MemoryOrdering.Relaxed`) | Lock-free; retries only on concurrent update |
| `Gauge.set(v)` | Single `AtomicU64` store (`MemoryOrdering.Relaxed`) | Wait-free |
| `Histogram.observe(v)` | Linear scan over bucket bounds + per-matching-bucket `AtomicU64` add + count & sum atomics | Lock-free; no mutex on observation path |
| `family.with(&labels)` | `O(entries)` linear scan over series | Acquires the family's `Mutex` |
| `encode(&registry)` | Proportional to total `(family × label-set)` entries | Snapshots family list and series entries before formatting |

The intentional linear scan in label lookup avoids hashing overhead for typical low-cardinality metric families (a few dozen label sets). Cache the resolved `Shared<Instrument>` handle on hot paths instead of calling `with` on every event, and keep label cardinality bounded.

## Label-cardinality control

Each family enforces `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 distinct label sets). Once the table is full, existing series remain available. Resolving a new label set returns an unlinked instrument whose values remain local to the handle and are omitted from export. Choose labels with a bounded set of values whenever a series must remain visible.

## See also

- [`stdlib/tracing`](/docs/stdlib/tracing) — distributed-trace spans; complementary to metrics (per-event vs per-aggregate).
- [`stdlib/sync`](/docs/stdlib/sync) — `AtomicU64` and `MemoryOrdering` used by the atomic fast path.
- [`stdlib/time`](/docs/stdlib/time) — `Duration` and `Instant` used by exporter `shutdown(timeout)` and `core.metrics.ewma`.
