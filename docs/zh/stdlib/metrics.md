---
sidebar_position: 45
title: "core.metrics — 兼容 Prometheus 与 OTel 的指标监控"
description: "无锁 Counter、UpDownCounter、Gauge 与 Histogram 原语、有界基数 Registry 快照、AtomicF64、Prometheus 文本格式（0.0.4）编码、可插拔 MetricsExporter 协议以及 Dropwizard 风格的 EWMA 速率计。"
status: partial
status_detail: "解释器一致性测试已通过全部 8 个子模块：core.metrics.ewma 为 stable，而 instrument、prometheus、histogram、value、label、registry 与 exporter 具有 partial 覆盖；原生 AOT 一致性仍需单独验证。"
locale: "zh"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/zh/docs/stdlib/metrics"
---

# `core.metrics` — 指标注册表 {#core-metrics-metrics-registry}

**层级：** Ring 3（`runtime`） · **挂载：** `mount core.metrics.*;`（以及专用原语 `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;`）

`core.metrics` 提供无锁、兼容 OpenTelemetry 且原生支持 Prometheus 的聚合指标监控能力。`Registry` 将标量仪表（`Counter`、`UpDownCounter`、`Gauge`）和累积 `Histogram` 分布分组到以有序 `LabelSet` 元组为键的命名指标族中，强制执行每族基数上限（`MAX_LABEL_CARDINALITY_PER_FAMILY`），并通过 Prometheus 0.0.4 文本编码器或自定义 `MetricsExporter` 实现渲染快照。

聚合计数器、仪表盘、延迟直方图和指数加权移动平均请选用 `core.metrics`；单请求分布式跨度（span）与 W3C Trace Context 传播请选用 [`core.tracing`](/zh/docs/stdlib/tracing)。

## 快速开始 {#quick-start}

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

编码输出：

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## 选择指标仪表 {#choosing-a-metric-instrument}

| 需求 | 原语 | 语义 |
| --- | --- | --- |
| 单调递增总量（已处理请求数、已发送字节数、错误数） | `Counter` | 非递减 `AtomicF64`（`inc`、`add`）；遇到负增量时 panic |
| 按相对增量与减量调整的值（处理中请求数、活跃连接数） | `UpDownCounter` | 双向 `AtomicF64`（`inc`、`dec`、`add`、`sub`）；导出为 Prometheus `gauge` |
| 瞬时点测量值（队列深度、内存字节数、温度） | `Gauge` | 任意 `set` 以及相对调整（`inc`、`dec`、`add`、`sub`） |
| 延迟、载荷大小及分位数分布 | `Histogram` | 无锁累积 `HistogramBuckets`（`DEFAULT_BUCKETS`）、总计数与总和 |
| 指数加权移动平均与吞吐率 | `Ewma` / `TimeDecayingEwma` / `RateMeter`（`core.metrics.ewma`） | Dropwizard 风格的 1/5/15 分钟负载与到达率估计器 |
| 单请求分布式跨度与 W3C Trace Context 传播 | [`core.tracing`](/zh/docs/stdlib/tracing) | 因果跨度树与 `traceparent` 头部注入/提取 |

## 模块布局 {#module-layout}

`mount core.metrics.*;` 重新导出了 `LabelSet`、`LabelValue`、`Counter`、`UpDownCounter`、`Gauge`、`Histogram`、`HistogramBuckets`、`DEFAULT_BUCKETS`、`Registry`、`CounterConfig`、`UpDownCounterConfig`、`GaugeConfig`、`HistogramConfig`、`MetricFamily`、`MetricEntry`、`MetricSample`、`MetricKind`、`MetricsExporter`、`ExportResult`、`encode` 和 `encode_into`。

| 子模块 | 公开接口 |
| --- | --- |
| `core.metrics.label` | `LabelSet`、`LabelValue`（`Text`）—— 每个时间序列按插入顺序排列的标签值 |
| `core.metrics.value` | `AtomicF64` —— 基于 `AtomicU64` 位模式的无锁 IEEE-754 双精度浮点数 |
| `core.metrics.instrument` | `Counter`、`UpDownCounter`、`Gauge` |
| `core.metrics.histogram` | `Histogram`、`HistogramBuckets`、`HistogramSnapshot`、`DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`、`MetricFamily`、`MetricKind`、`MetricSample`、`MetricEntry`、`CounterConfig`、`UpDownCounterConfig`、`GaugeConfig`、`HistogramConfig`、`CounterHandle`、`UpDownCounterHandle`、`GaugeHandle`、`HistogramHandle`、`MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` 协议、`ExportResult` |
| `core.metrics.prometheus` | Prometheus 文本暴露格式 0.0.4（`encode`、`encode_into`） |
| `core.metrics.ewma` | `Ewma`、`TimeDecayingEwma`、`RateMeter`、`LOAD_AVG_1`、`LOAD_AVG_5`、`LOAD_AVG_15` |

## 仪表分类 {#instrument-taxonomy}

| 仪表 | 方法 | 语义 | Prometheus `# TYPE` | OTel 仪表 |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`、`inc()`、`add(v: Float)`、`value() -> Float` | 单调递增；若 `v < 0.0` 则 panic；静默丢弃 `NaN` 与无穷大输入 | `counter` | `Counter` |
| `UpDownCounter` | `new()`、`inc()`、`dec()`、`add(v: Float)`、`sub(v: Float)`、`value() -> Float` | 双向增减；静默丢弃 `NaN` 与无穷大输入 | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`、`set(v: Float)`、`inc()`、`dec()`、`add(v: Float)`、`sub(v: Float)`、`value() -> Float` | 任意值；静默丢弃 `NaN` 与无穷大输入 | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`、`observe(value: Float)`、`snapshot() -> HistogramSnapshot` | 累积的每桶 `AtomicU64` 计数、`AtomicU64` 总计数、`AtomicF64` 总和 | `histogram` | `Histogram` |

所有标量仪表（`Counter`、`UpDownCounter`、`Gauge`）、`AtomicF64`、`Histogram`、`MetricFamily`、`Registry` 以及全部四个注册句柄均实现了 `Send` 与 `Sync`（此外标量仪表还实现了 `Default` 与 `Debug`，`Registry` 实现了 `Default`，`AtomicF64` 与 `Histogram` 实现了 `Debug`）。所有标量仪表均使用 `MemoryOrdering.Relaxed` 将值存储在 `AtomicF64` 中。直方图分桶更新同样使用 `MemoryOrdering.Relaxed` 以保持观测操作无锁；并发抓取时可能会在各桶、总计数与总和之间观察到轻微的读取偏差。与标量仪表不同，`Histogram.observe` 不会过滤 `NaN` 或无穷大输入。

### `Gauge` 与 `UpDownCounter` 示例 {#gauge-and-updowncounter-example}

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

### `Histogram`、`HistogramBuckets` 与 `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| 类型 | API | 说明 |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`、`custom(bounds: &[Float])`、`linear(start: Float, width: Float, count: Int)`、`exponential(start: Float, factor: Float, count: Int)`、`bounds(&self) -> &List<Float>`、`len(&self) -> Int`、`clone(&self)` | `custom` 会按升序排序并去重；`DEFAULT_BUCKETS` 包含 11 个边界（`0.005` 至 `10.0`） |
| `Histogram` | `new(buckets: HistogramBuckets)`、`observe(&self, value: Float)`、`snapshot(&self) -> HistogramSnapshot` | 递增每个满足 `value <= bound` 的桶，以及 `count` 和 `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`、`counts(&self) -> &List<UInt64>`、`count(&self) -> UInt64`、`sum(&self) -> Float` | 只读的拥有所有权快照（`core.metrics.histogram.HistogramSnapshot`） |

| 分桶配方 | 最适用场景 |
| --- | --- |
| `HistogramBuckets.defaults()` | 跨越毫秒到秒级的 HTTP/RPC 延迟 |
| `HistogramBuckets.exponential(start, factor, count)` | 较宽动态范围，如载荷大小或队列深度 |
| `HistogramBuckets.linear(start, width, count)` | 均匀范围，如百分比比率 |
| `HistogramBuckets.custom(&bounds)` | 用于 P95/P99 告警的显式 SLO 阈值 |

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

## 注册、`LabelSet` 与快照（`core.metrics.registry`、`core.metrics.label`） {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### 注册与句柄 {#registration-and-handles}

使用 `registry.counter(CounterConfig)`、`registry.up_down_counter(UpDownCounterConfig)`、`registry.gauge(GaugeConfig)` 和 `registry.histogram(HistogramConfig)` 注册指标族。当 `MetricKind`、有序的 `label_names` 以及（对于直方图）`HistogramBuckets` 边界全部匹配时，重新注册已有指标名称会返回现有的指标族；任何类型、标签模式或桶边界不匹配都会触发 panic。

每次注册都返回一个句柄（`CounterHandle`、`UpDownCounterHandle`、`GaugeHandle`、`HistogramHandle`），提供 `.with(&[&Text]) -> Shared<Instrument>` 和 `.unlabeled() -> Shared<Instrument>`。两者在存储或解析序列之前都会校验传入的标签值数量是否与指标族声明的 `label_names.len()` 一致（缺少或多余标签值都会触发 panic）。解析相同的标签值会返回同一个共享仪表；请在热路径上缓存 `Shared<Instrument>` 句柄，以避免重复执行受互斥锁保护的线性扫描。

### `LabelSet` API（`core.metrics.label`） {#labelset-api-core-metrics-label}

`LabelSet` 存储有序的 `List<LabelValue>` 值（与指标族的 `label_names` 顺序一致），并实现了 `PartialEq`、`Eq`、`Clone`、`Default` 与 `Debug`：`LabelSet.new()`、`LabelSet.from_slice(values: &[&Text])`、`LabelSet.from_list(values: List<LabelValue>)`、`push(&mut self, value: LabelValue)`、`values(&self) -> &List<LabelValue>`、`len(&self) -> Int`、`is_empty(&self) -> Bool`、`equals(&self, other: &LabelSet) -> Bool`（顺序敏感）以及 `clone(&self) -> LabelSet`。

`MetricKind` 实现了 `PartialEq`、`Eq`、`Clone`、`Copy`、`Display` 与 `Debug`。`HistogramBuckets` 实现了 `PartialEq`、`Eq`、`Clone`、`Default` 与 `Debug`，而 `HistogramSnapshot` 实现了 `PartialEq`、`Eq`、`Clone` 与 `Debug`。

### `Registry.snapshot()` 与 `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` 暴露 `name(&self) -> &Text`、`help(&self) -> &Text`、`kind(&self) -> MetricKind`、`label_names(&self) -> &List<Text>`、`buckets(&self) -> &HistogramBuckets` 以及 `snapshot_entries(&self) -> List<MetricEntry>`。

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

## Prometheus 文本格式与 `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Prometheus 暴露格式（`core.metrics.prometheus`） {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` 分配缓冲区并编码所有已注册的指标族；`encode_into(registry: &Registry, out: &mut Text)` 直接追加到调用方提供的缓冲区中。标签值数量会对照指标族的 `label_names` 进行校验，而非静默截断。Help 字符串会转义 `\` 和 `\n`；标签值会转义 `\`、`\n` 和 `"`。UTF-8 字符原样透传。直方图输出累积的 `<name>_bucket{...,le="..."}` 行、`+Inf` 桶、`<name>_sum` 以及 `<name>_count`。

### 自定义导出器（`core.metrics.exporter`） {#custom-exporters-core-metrics-exporter}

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

`ExportResult` 有两个变体 —— `Success` 与 `Failure(Text)` —— 并实现了 `PartialEq`、`Eq`、`Clone`、`Display` 与 `Debug`。

## 无锁 `AtomicF64`（`core.metrics.value`） {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` 将 IEEE-754 `Float` 作为 `UInt64` 位模式存储在 `AtomicU64` 中，在所有目标平台上提供无锁原子浮点运算：

| 方法 | 签名 | 行为 |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | 编码初始浮点位模式 |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | 原子加载位模式并解码为 `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | 无等待原子位存储 |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | CAS 重试循环；返回先前的 `Float` |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | 等价于 `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## 平滑速率估计器（`core.metrics.ewma`） {#smoothed-rate-estimators-core-metrics-ewma}

三个用于近期加权平均值与事件速率的常数内存估计器：

| 导出项 | API | 语义 |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`、`0.9835`、`0.9945` | 针对 5 秒采样周期的 Unix 1 分钟、5 分钟和 15 分钟衰减常数 |
| `Ewma` | `new(alpha: Float)`、`one_minute()`、`five_minute()`、`fifteen_minute()`、`update(&mut self, x: Float)`、`value(&self) -> Float`、`is_seeded(&self) -> Bool`、`reset(&mut self)` | 固定 $\alpha$ 平滑：$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$。将 $\alpha \le 0$ 钳制为 `0.001`，将 $\alpha > 1$ 钳制为 `1.0`。首次 `update` 直接作为种子而不进行混合。 |
| `TimeDecayingEwma` | `new(tau: Duration)`、`one_minute()`、`update(&mut self, x: Float, now: Instant)`、`value(&self) -> Float`、`is_seeded(&self) -> Bool`、`reset(&mut self)` | 挂钟时间衰减：$\text{decay} = e^{-\Delta t / \tau}$，$S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$。内部通过范围归约与五阶泰勒多项式计算 $e^{-x}$（在 $[0, 20]$ 区间内精度约为 ~1e-6）。 |
| `RateMeter` | `new()`、`mark(&mut self, n: UInt64)`、`one_minute_rate(&self) -> Float`、`five_minute_rate(&self) -> Float`、`fifteen_minute_rate(&self) -> Float`、`count(&self) -> UInt64` | Dropwizard 风格的 1、5、15 分钟窗口事件/秒速率，具有 5 秒滴答周期。`count()` 立即更新；在第一个 5 秒滴答经过前，速率访问器返回 `0.0`。 |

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

## 性能与标签基数控制 {#performance-and-label-cardinality-control}

| 操作 | 开销特征 | 并发行为 |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | 单次 `AtomicF64` CAS 循环（`MemoryOrdering.Relaxed`） | 无锁；仅在并发写入时重试 |
| `Gauge.set(v)` | 单次 `AtomicU64` 存储（`MemoryOrdering.Relaxed`） | 无等待 |
| `Histogram.observe(v)` | 对分桶边界线性扫描 + 每桶 `AtomicU64` + count/sum 原子操作 | 无锁；观测路径无互斥锁 |
| `family.with(&labels)` | 在时间序列上执行 `O(entries)` 线性扫描 | 获取指标族 `Mutex` |
| `encode(&registry)` | 与各指标族中的总时间序列数成正比 | 在格式化前对指标族列表与序列拍摄快照 |

每个 `MetricFamily` 将存储的时间序列上限设为 `MAX_LABEL_CARDINALITY_PER_FAMILY`（`4096` 个不同的标签集）。达到上限后，已有序列保持活跃，而解析新的标签集将返回一个未链接的 `Shared<Instrument>`，其增量仅保留在该句柄本地，不会出现在快照和导出结果中——从而在请求路径上不发生 panic 的前提下防止来自对端可控标签的无界内存增长。

## 状态 {#status}

| 子模块 | 状态 | 一致性套件 |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## 另见 {#see-also}

- [`core.tracing`](/zh/docs/stdlib/tracing) — 分布式追踪跨度；与聚合指标互补。
- [`core.sync`](/zh/docs/stdlib/sync) — 支撑原子快速路径的 `AtomicU64`、`Mutex` 与 `MemoryOrdering`。
- [`core.time`](/zh/docs/stdlib/time) — 导出器 `shutdown(timeout)` 与 `core.metrics.ewma` 使用的 `Duration` 与 `Instant`。
