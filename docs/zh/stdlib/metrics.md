---
title: "core.metrics — 兼容 Prometheus 与 OTel 的指标监控"
description: "无锁 Counter / UpDownCounter / Gauge / Histogram 原语、有界基数注册表、Prometheus 文本格式（0.0.4）编码器、可插拔导出器协议以及 Dropwizard 风格 EWMA 速率计。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/metrics"
canonicalSha256: "cda8a971219cc5e4"
slug: "/zh/docs/stdlib/metrics"
---

# `core.metrics` — 指标注册表 {#core-metrics-metrics-registry}

该注册表按指标名称和标签值对计数器、仪表和直方图进行分组。Prometheus 编码器将它们的观测值写入文本缓冲区。标量仪表工具使用原子操作。直方图观测会更新每个匹配的桶、总和以及总计数。

## 模块布局 {#module-layout}

| 子模块 | 用途 |
|-----------|---------|
| `core.metrics` (mod) | 公共接口的扁平重导出 |
| `core.metrics.label` | `LabelSet`、`LabelValue` —— 按指标族标签排序的列表 |
| `core.metrics.value` | `AtomicF64` —— 通过 `AtomicU64` 位模式表示的 IEEE-754 双精度浮点数 |
| `core.metrics.instrument` | `Counter`、`UpDownCounter`、`Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`、`Histogram`、`DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`、`MetricFamily`、`MetricKind`、`*Config` 类型 |
| `core.metrics.exporter` | `MetricsExporter` 协议、`ExportResult` |
| `core.metrics.prometheus` | 文本格式 0.0.4 编码器（`encode`、`encode_into`） |
| `core.metrics.ewma` | `Ewma`、`TimeDecayingEwma`、`RateMeter` —— 平滑速率估计器 |

## 指标工具分类 {#instrument-taxonomy}

| 指标工具 | 语义 | Prometheus `# TYPE` | OTel 工具 |
|------------|-----------|---------------------|-----------------|
| `Counter` | 单调递增；传入 `v < 0` 调用 `add(v)` 会触发 panic | `counter` | `Counter` |
| `UpDownCounter` | 双向增减；`add(±v)` | `gauge` | `UpDownCounter` |
| `Gauge` | 任意 `set(v)` + `add(v)` | `gauge` | `ObservableGauge` |
| `Histogram` | 固定桶上界 + 总和 + 计数 | `histogram` | `Histogram` |

所有标量指标工具均由 `AtomicF64` 支持（一种用位模式表示 IEEE-754 双精度浮点数的 `UInt64`）。直方图桶计数使用每桶 `AtomicU64`；总和为 `AtomicF64`，总计数为 `AtomicU64`。所有原子操作均使用 `MemoryOrdering.Relaxed` —— 抓取语义允许轻微的读取偏差。

## 注册 {#registration}

使用配置记录注册每个指标族。`labels` 按顺序给出标签名称。以相同顺序传入标签值调用 `with`，或对无标签指标族调用 `unlabeled()`。返回的句柄持有对共享指标工具的引用。调用 `get()` 记录观测值。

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

生成的文本为

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

再次解析相同的指标族和标签值会返回同一个指标工具。保留已解析的句柄可以避免每次观测时扫描指标族条目。

## 直方图桶 {#histogram-buckets}

```verum
implement HistogramBuckets {
    public fn defaults() -> HistogramBuckets;                       // 从 5 ms 到 10 s 的 11 个上界
    public fn custom(bounds: &[Float]) -> HistogramBuckets;         // 构造时自动排序并去重
    public fn linear(start: Float, width: Float, count: Int) -> HistogramBuckets;
    public fn exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets;
}
```

默认集合（`DEFAULT_BUCKETS`）采用 Prometheus client\_golang 的默认值：`[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`。每个有限桶包含所有小于或等于其上界的观测值。`+Inf` 桶包含总观测计数。

| 桶方案 | 适用场景 |
|---------------|-------------|
| `defaults()` | HTTP/RPC 延迟，以及任何“几毫秒到几秒”量级的现象 |
| `exponential(start, factor, count)` | 宽动态范围（队列深度、文件大小） |
| `linear(start, width, count)` | 窄均匀范围（0–100% 错误率桶） |
| `custom(&bounds)` | SLO 桶对齐（0.2 / 0.5 / 1.0 / …，用于 P95/P99 仪表盘） |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` 返回 `List<Shared<MetricFamily>>`。对于每个指标族，`family.get().snapshot_entries()` 读取序列并返回带所有权的 `List<MetricEntry>`。每个条目保留其有序标签值以及该次读取时获取的观测值。后续记录不会改变该条目的值。每个直方图计数器是分别读取的，因此并发观测可能与抓取重叠。

## Prometheus 文本格式 {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` 返回完整文本。`encode_into` 将其追加到提供的缓冲区中。编码器按原样使用每个已注册的名称。它会转义帮助文本中的反斜杠和换行符，并转义标签值中的引号。UTF-8 字符将被保留。

直方图会为每个上界输出一行累积计数，并附带一个 `+Inf` 桶、总和与计数。双向计数器使用 Prometheus 的 `gauge` 类型。

## 导出器协议 {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

`core.metrics.prometheus` 模块提供文本编码功能。服务端应用可以将该文本放入 HTTP 响应中。其他导出器可为其传输方式实现此协议。

## `core.metrics.ewma` — 平滑速率估计器 {#core-metrics-ewma-smoothed-rate-estimators}

面向“偏重近期”物理量的三层原语，只需常量内存而非完整直方图。常用于 Unix 负载均值、TCP SRTT 估计器（RFC 6298 α = 0.125）、负载均衡器响应时间追踪以及存储写放大监控。

### 固定 α 的 `Ewma` {#fixed-α-ewma}

$$S_t = \\alpha \\cdot x_t + (1 - \\alpha) \\cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // 符合 RFC 6298 的 TCP SRTT
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

预设对齐 Unix `uptime` 负载均值：`Ewma.one_minute()`、`Ewma.five_minute()`、`Ewma.fifteen_minute()`。第一次 `update` 直接作为种子值而不混合；`is_seeded()` 与 `reset()` 暴露预置种子的状态。

### `TimeDecayingEwma`（Dropwizard 风格） {#timedecayingewma-dropwizard-style}

适用于到达间隔不均匀的观测值——衰减因子会考虑实际经过的时间：

$$\\text{decay} = e^{-\\Delta t / \\tau}, \\quad S_t = S_{t-1} \\cdot \\text{decay} + x_t \\cdot (1 - \\text{decay})$$

该模块自带 `exp(-x)` 近似实现（在 x ∈ [0, 20] 上精度约为 ~1e-6）——不依赖数学内置函数。

### `RateMeter` — Dropwizard 1/5/15 分钟速率 {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

三个时间窗口内的每秒事件数——每个 Prometheus / Grafana / Datadog 仪表盘开箱即用渲染的熟悉形态。

## 性能说明 {#performance-notes}

| 操作 | 开销（无竞争） | 存在竞争时 |
|-----------|--------------------|------------------|
| `Counter.inc()` | ~5 ns（单次原子加法） | ~40 ns |
| `Gauge.set(v)` | ~5 ns | ~40 ns |
| `Histogram.observe(v)` | ~60 ns（默认 11 桶，线性桶扫描 + 2 次原子操作） | ~150 ns |
| `family.with(&labels)` | O(entries) 线性扫描 | 相同 |
| `prometheus.encode(&registry)` | 与总（指标族 × 标签集）对数成正比 | 不适用——基于快照 |

在标签查找中故意采用线性扫描，对于典型的 ≤ 50 个条目的指标族而言比哈希快约 ~3×；超过该规模后，成本会反转，调用方应重新审视其标签设计。高基数几乎总是设计缺陷，而不是注册表缺陷。

## 标签基数控制 {#label-cardinality-control}

每个指标族最多保留 4096 个不同的标签集。表满后，现有序列仍可正常访问。解析新的标签集将返回一个指标工具，其值仅保存在该句柄本地且不会导出。当序列必须保持可见时，请选择取值集合有界的标签。

## 另请参阅 {#see-also}

- [`stdlib/tracing`](/zh/docs/stdlib/tracing) —— 分布式追踪 Span；与指标互补（逐事件 vs. 逐聚合）。
- [`stdlib/sync`](/zh/docs/stdlib/sync) —— 原子快速路径使用的 `AtomicU64` / `AtomicF64`。
- [`stdlib/time`](/zh/docs/stdlib/time) —— 导出器 `shutdown(timeout)` 和 `RateMeter` 使用的 `Duration`。
