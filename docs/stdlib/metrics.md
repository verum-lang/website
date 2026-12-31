---
sidebar_position: 45
title: core.metrics — Prometheus- and OTel-compatible instrumentation
description: Lock-free Counter, UpDownCounter, Gauge, and Histogram primitives, bounded-cardinality Registry snapshots, AtomicF64, Prometheus text-format (0.0.4) encoding, pluggable MetricsExporter protocol, and Dropwizard-style EWMA rate meters.
status: partial
status_detail: "Interpreter conformance tests pass across all 8 submodules: core.metrics.ewma is stable, while instrument, prometheus, histogram, value, label, registry, and exporter carry partial coverage; native AOT parity requires separate validation."
---

# `core.metrics` — metrics registry

**Layer:** Ring 3 (`runtime`) · **Mount:** `mount core.metrics.*;` (and `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` for specialized primitives)

`core.metrics` provides lock-free, OpenTelemetry-compatible and Prometheus-native aggregate instrumentation. A `Registry` groups scalar instruments (`Counter`, `UpDownCounter`, `Gauge`) and cumulative `Histogram` distributions into named families keyed by ordered `LabelSet` tuples, enforces a per-family cardinality cap (`MAX_LABEL_CARDINALITY_PER_FAMILY`), and renders snapshots through the Prometheus 0.0.4 text encoder or custom `MetricsExporter` implementations.

Choose `core.metrics` for aggregate counters, gauges, latency histograms, and exponentially weighted moving averages. Choose [`core.tracing`](./tracing.md) for per-request distributed spans and W3C Trace Context propagation.

## Quick start {#quick-start}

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

Encoded output:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Choosing a metric instrument {#choosing-a-metric-instrument}

| Need | Primitive | Semantics |
| --- | --- | --- |
| Monotonic totals (requests served, bytes sent, errors) | `Counter` | Non-decreasing `AtomicF64` (`inc`, `add`); panics on negative deltas |
| Values adjusted by relative increments and decrements (in-flight requests, active connections) | `UpDownCounter` | Bi-directional `AtomicF64` (`inc`, `dec`, `add`, `sub`); exported as Prometheus `gauge` |
| Point-in-time instantaneous measurements (queue depth, memory bytes, temperature) | `Gauge` | Arbitrary `set` plus relative adjustments (`inc`, `dec`, `add`, `sub`) |
| Latency, payload-size, and quantile distributions | `Histogram` | Lock-free cumulative `HistogramBuckets` (`DEFAULT_BUCKETS`), total count, and sum |
| Exponentially weighted moving averages and throughput rates | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Dropwizard-style 1/5/15-minute load and arrival-rate estimators |
| Per-request distributed spans and W3C Trace Context propagation | [`core.tracing`](/docs/stdlib/tracing) | Causal span trees and `traceparent` header injection/extraction |

## Module layout

`mount core.metrics.*;` re-exports `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`, `ExportResult`, `encode`, and `encode_into`.

| Submodule | Public surface |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — insertion-ordered label values per time series |
| `core.metrics.value` | `AtomicF64` — lock-free IEEE-754 double over `AtomicU64` bit patterns |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` protocol, `ExportResult` |
| `core.metrics.prometheus` | Prometheus text exposition format 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Instrument taxonomy

| Instrument | Methods | Semantics | Prometheus `# TYPE` | OTel instrument |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Monotonic; panics if `v < 0.0`; silently drops `NaN` and infinite inputs | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Bi-directional; silently drops `NaN` and infinite inputs | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Arbitrary value; silently drops `NaN` and infinite inputs | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Cumulative per-bucket `AtomicU64` counts, `AtomicU64` total count, `AtomicF64` sum | `histogram` | `Histogram` |

All scalar instruments (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`, `MetricFamily`, `Registry`, and all four registration handles implement `Send` and `Sync` (plus `Default` and `Debug` on the scalar instruments, `Default` on `Registry`, and `Debug` on `AtomicF64` and `Histogram`). All scalar instruments store values in `AtomicF64` using `MemoryOrdering.Relaxed`. Histogram bucket updates also use `MemoryOrdering.Relaxed` so observations stay lock-free; concurrent scrapes may observe slight read skew across buckets, count, and sum. Unlike scalar instruments, `Histogram.observe` does not filter `NaN` or infinite inputs.

### `Gauge` and `UpDownCounter` example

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

### `Histogram`, `HistogramBuckets`, and `HistogramSnapshot`

| Type | API | Notes |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` sorts ascending and deduplicates; `DEFAULT_BUCKETS` has 11 bounds (`0.005` to `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Increments every bucket where `value <= bound`, plus `count` and `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Read-only owned snapshot (`core.metrics.histogram.HistogramSnapshot`) |

| Bucket recipe | Best suited for |
| --- | --- |
| `HistogramBuckets.defaults()` | HTTP/RPC latency spanning milliseconds to seconds |
| `HistogramBuckets.exponential(start, factor, count)` | Wide dynamic ranges such as payload sizes or queue depths |
| `HistogramBuckets.linear(start, width, count)` | Uniform ranges such as percentage ratios |
| `HistogramBuckets.custom(&bounds)` | Explicit SLO thresholds for P95/P99 alerting |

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

## Registration, `LabelSet`, and snapshots (`core.metrics.registry`, `core.metrics.label`)

### Registration and handles

Register families with `registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)`, and `registry.histogram(HistogramConfig)`. Re-registering an existing metric name returns the existing family when `MetricKind`, ordered `label_names`, and (for histograms) `HistogramBuckets` bounds all match; any kind, label-schema, or bucket-bounds mismatch panics.

Each registration returns a handle (`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`) with `.with(&[&Text]) -> Shared<Instrument>` and `.unlabeled() -> Shared<Instrument>`. Both validate that the supplied label value count matches the family's declared `label_names.len()` before storing or resolving a series (panicking on missing or extra values). Resolving the same label values returns the same shared instrument; cache the `Shared<Instrument>` handle on hot paths to avoid repeating the mutex-protected linear scan.

### `LabelSet` API (`core.metrics.label`)

`LabelSet` stores ordered `List<LabelValue>` values (matching the family's `label_names` order) and implements `PartialEq`, `Eq`, `Clone`, `Default`, and `Debug`: `LabelSet.new()`, `LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`, `len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool` (order-sensitive), and `clone(&self) -> LabelSet`.

`MetricKind` implements `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`, and `Debug`. `HistogramBuckets` implements `PartialEq`, `Eq`, `Clone`, `Default`, and `Debug`, and `HistogramSnapshot` implements `PartialEq`, `Eq`, `Clone`, and `Debug`.

### `Registry.snapshot()` and `MetricFamily`

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` exposes `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets`, and `snapshot_entries(&self) -> List<MetricEntry>`.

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

## Prometheus text format and `MetricsExporter`

### Prometheus exposition (`core.metrics.prometheus`)

`encode(registry: &Registry) -> Text` allocates a buffer and encodes all registered families; `encode_into(registry: &Registry, out: &mut Text)` appends directly into a caller-supplied buffer. Label value counts are verified against the family's `label_names` rather than silently truncated. Help strings escape `\` and `\n`; label values escape `\`, `\n`, and `"`. UTF-8 characters pass through verbatim. Histograms emit cumulative `<name>_bucket{...,le="..."}` lines, a `+Inf` bucket, `<name>_sum`, and `<name>_count`.

### Custom exporters (`core.metrics.exporter`)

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

`ExportResult` has two variants — `Success` and `Failure(Text)` — and implements `PartialEq`, `Eq`, `Clone`, `Display`, and `Debug`.

## Lock-free `AtomicF64` (`core.metrics.value`)

`AtomicF64` stores an IEEE-754 `Float` as a `UInt64` bit pattern inside `AtomicU64`, providing lock-free atomic float operations across all targets:

| Method | Signature | Behavior |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Encodes initial float bit pattern |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Atomic bit load decoded to `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Wait-free atomic bit store |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | CAS retry loop; returns previous `Float` |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Equivalent to `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Smoothed rate estimators (`core.metrics.ewma`)

Three constant-memory estimators for recent-weighted averages and event rates:

| Export | API | Semantics |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Unix 1-, 5-, and 15-minute decay constants for a 5-second sampling period |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Fixed-$\alpha$ smoothing: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Clamps $\alpha \le 0$ to `0.001` and $\alpha > 1$ to `1.0`. First `update` seeds directly without mixing. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Wall-clock decay: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Computes $e^{-x}$ internally via range reduction and a fifth-degree Taylor polynomial (accurate to ~1e-6 on $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Dropwizard-style events/sec across 1-, 5-, and 15-minute windows with a 5-second tick period. `count()` updates immediately; rate accessors return `0.0` until the first 5-second tick elapses. |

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

## Performance and label-cardinality control

| Operation | Cost profile | Concurrency behavior |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Single `AtomicF64` CAS loop (`MemoryOrdering.Relaxed`) | Lock-free; retries only on concurrent writes |
| `Gauge.set(v)` | Single `AtomicU64` store (`MemoryOrdering.Relaxed`) | Wait-free |
| `Histogram.observe(v)` | Linear scan over bucket bounds + per-bucket `AtomicU64` + count/sum atomics | Lock-free; no mutex on observation |
| `family.with(&labels)` | `O(entries)` linear scan over series | Acquires family `Mutex` |
| `encode(&registry)` | Proportional to total series across families | Snapshots family list and series before formatting |

Each `MetricFamily` caps stored series at `MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` distinct label sets). Once full, existing series remain active, while resolving a new label set returns an unlinked `Shared<Instrument>` whose increments stay local to that handle and are omitted from snapshots and export—preventing unbounded memory growth from peer-controlled labels without panicking on the request path.

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## See also

- [`core.tracing`](./tracing.md) — distributed-trace spans; complementary to aggregate metrics.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex`, and `MemoryOrdering` backing the atomic fast path.
- [`core.time`](./time.md) — `Duration` and `Instant` used by exporter `shutdown(timeout)` and `core.metrics.ewma`.
