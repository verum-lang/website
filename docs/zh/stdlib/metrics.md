---
title: "core.metrics — 兼容 Prometheus 与 OTel 的指标监控"
description: "无锁 Counter / UpDownCounter / Gauge / Histogram 原语、有界基数注册表、Prometheus 文本格式（0.0.4）编码器、可插拔导出器协议以及 Dropwizard 风格的 EWMA 速率计。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/zh/docs/stdlib/metrics"
---

# `core.metrics` — 指标注册表 {#core-metrics-metrics-registry}

注册表按指标名称和标签值对计数器、仪表盘和直方图进行分组。Prometheus 编码器将它们的观测结果写入文本缓冲区。标量仪表使用原子操作。直方图观测会更新每个匹配的累积桶、总和以及总计数。

## 模块布局 {#module-layout}

| 子模块 | 用途 |
|--------|------|
| `core.metrics` (mod) | 主要公开 API 的扁平重导出 |
| `core.metrics.label` | `LabelSet`, `LabelValue` — 按指标族标签顺序排列的值列表 |
| `core.metrics.value` | `AtomicF64` — 基于 `AtomicU64` 位模式的 IEEE-754 双精度浮点数 |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` 协议、`ExportResult` |
| `core.metrics.prometheus` | 0.0.4 文本格式编码器（`encode`, `encode_into`） |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — 平滑速率估计器 |

## 仪表分类 {#instrument-taxonomy}

| 仪表 | 语义 | Prometheus `# TYPE` | OTel 仪表 |
|------|------|---------------------|-----------|
| `Counter` | 单调递增；`inc()`、`add(v)`（`v < 0.0` 时触发 panic；忽略 `NaN`/无穷大）、`value()` | `counter` | `Counter` |
| `UpDownCounter` | 双向增减；`add(v)`、`sub(v)`、`inc()`、`dec()`、`value()`（忽略 `NaN`/无穷大） | `gauge` | `UpDownCounter` |
| `Gauge` | 任意 `set(v)`、`add(v)`、`sub(v)`、`inc()`、`dec()`、`value()`（忽略 `NaN`/无穷大） | `gauge` | `ObservableGauge` |
| `Histogram` | 固定累积桶边界 + 总和 + 计数；`observe(v)`、`snapshot()` | `histogram` | `Histogram` |

所有标量仪表均由 `AtomicF64`（封装一个位模式表示 IEEE-754 双精度浮点数的 `AtomicU64`）支撑。直方图每个桶的计数使用独立的 `AtomicU64`；总和为 `AtomicF64`，总计数为 `AtomicU64`。所有原子操作均采用 `MemoryOrdering.Relaxed` —— 抓取语义容忍轻微的读取偏移。

## 注册 {#registration}

使用配置记录（`CounterConfig`、`UpDownCounterConfig`、`GaugeConfig` 或 `HistogramConfig`）注册每个指标族。`labels` 按顺序指定标签名。使用相同 `MetricKind` 重复注册已有名称会返回现有指标族；若种类不匹配则触发 panic。调用 `with` 按相同顺序传入标签值，或对无标签指标族调用 `unlabeled()`。返回的 `Shared<Instrument>` 持有共享仪表的引用；调用 `get()` 记录数值。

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

生成的文本如下：

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

再次解析相同的指标族和标签值会返回同一个仪表。保留已解析的句柄可避免在每次观测时扫描该指标族的条目。

`LabelSet` 还提供了 `LabelSet.new()`、`LabelSet.from_slice(&[&Text])`、`LabelSet.from_list(List<LabelValue>)`、`push`、`values`、`len`、`is_empty`、`equals` 和 `clone`。

## 直方图分桶 {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 从 5 ms 到 10 s 的 11 个上界
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // 构造时自动排序并去重
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

默认分桶集合（`DEFAULT_BUCKETS`）与 Prometheus `client_golang` 的默认配置一致：`[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`。每个有限桶包含所有小于等于其上界的观测值。`+Inf` 桶包含总观测次数。

| 分桶方案 | 适用场景 |
|----------|----------|
| `defaults()` | HTTP/RPC 延迟，任何跨越数毫秒到数秒的现象 |
| `exponential(start, factor, count)` | 宽动态范围（队列深度、文件大小） |
| `linear(start, width, count)` | 窄均匀范围（0–100% 错误率分桶） |
| `custom(&bounds)` | 与 SLO 阈值对齐（用于 P95/P99 仪表板的 0.2 / 0.5 / 1.0 / …） |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` 返回 `List<Shared<MetricFamily>>`。对于每个指标族，`family.get().snapshot_entries()` 读取其时间序列并返回拥有所有权的 `List<MetricEntry>`。每条记录保留有序的标签值以及读取时捕获的观测结果，后续写入不会改变该条目的值。由于直方图的各个计数器是分别读取的，并发观测可能与抓取重叠。

## Prometheus 文本格式 {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` 返回完整文本。`encode_into` 将结果追加到提供的缓冲区中。编码器按原样输出已注册的指标名称，并对帮助文本中的反斜杠与换行符以及标签值中的引号进行转义，同时保留 UTF-8 字符。

直方图会为每个上界输出一条累积 `_bucket` 行，以及 `+Inf` 桶、`_sum` 和 `_count`。双向计数器（`UpDownCounter`）使用 Prometheus 的 `gauge` 类型。

## 导出器协议 {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

`core.metrics.prometheus` 模块提供文本编码功能。服务端应用可以直接将该文本放入 HTTP 响应中。其他导出器可为其传输方式实现此协议。

## `core.metrics.ewma` — 平滑速率估计器 {#core-metrics-ewma-smoothed-rate-estimators}

面向偏重近期观测值、且只需常数内存而非完整直方图的场景，提供三层递进原语。常用于 Unix 负载均值、TCP SRTT 估计器（RFC 6298 α = 0.125）、负载均衡器响应时间追踪以及存储写放大监控。

### 固定 α 的 `Ewma` {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT per RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` 会将 `alpha <= 0.0` 钳制为 `0.001`，将 `alpha > 1.0` 钳制为 `1.0`。预设构造函数基于 `LOAD_AVG_1`（`0.9200`）、`LOAD_AVG_5`（`0.9835`）和 `LOAD_AVG_15`（`0.9945`），与 Unix `uptime` 负载均值一致：`Ewma.one_minute()`、`Ewma.five_minute()` 和 `Ewma.fifteen_minute()`。首次 `update` 直接设值而不做混合；`is_seeded()` 与 `reset()` 可查询和重置初始化状态。

### `TimeDecayingEwma`（Dropwizard 风格） {#timedecayingewma-dropwizard-style}

当观测以非均匀间隔到达时，衰减因子会根据传入 `update(x, now)` 的 `Instant` 时间戳之间的实际耗时进行计算：

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

使用 `TimeDecayingEwma.new(tau: Duration)` 或 `TimeDecayingEwma.one_minute()` 构造。该模块通过区间归约和五次泰勒多项式在内部计算 `exp(-x)`（在 $x \in [0, 20]$ 范围内精度约为 1e-6），不依赖外部数学内建函数。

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

`RateMeter` 以默认 5 秒的滴答周期追踪 1 分钟、5 分钟和 15 分钟窗口内的每秒事件数。`mark(n)` 会立即更新 `count()`，并在经过一个滴答周期后触发窗口更新；在首个滴答完成之前，三个速率访问器均返回 `0.0`。

## 性能说明 {#performance-notes}

| 操作 | 开销特征 | 并发行为 |
|------|----------|----------|
| `Counter.inc()` / `add(v)` | 单次 `AtomicF64` CAS 循环（`MemoryOrdering.Relaxed`） | 无锁；仅在并发更新时重试 |
| `Gauge.set(v)` | 单次 `AtomicU64` 写入（`MemoryOrdering.Relaxed`） | 无等待（wait-free） |
| `Histogram.observe(v)` | 线性扫描分桶上界 + 对每个匹配桶执行 `AtomicU64` 累加 + 计数与总和原子更新 | 无锁；观测路径不加互斥锁 |
| `family.with(&labels)` | 在时间序列上执行 `O(entries)` 线性扫描 | 获取指标族的 `Mutex` |
| `encode(&registry)` | 与 `(family × label-set)` 总条目数成正比 | 格式化前先对指标族列表与序列条目生成快照 |

标签查找有意采用线性扫描，在典型的低基数指标族（几十组标签集合）中可避免哈希开销。在热路径上请缓存已解析的 `Shared<Instrument>` 句柄，避免每次事件都调用 `with`，并保持标签基数有界。

## 标签基数控制 {#label-cardinality-control}

每个指标族强制执行 `MAX_LABEL_CARDINALITY_PER_FAMILY`（4096 组不同的标签集合）。当表满时，已有序列仍可继续使用；解析新的标签集合会返回一个未挂接到指标族的独立仪表，其数值仅对当前句柄本地可见，不会被导出。当某个序列必须保持可见时，请选择取值范围有界的标签。

## 另请参阅 {#see-also}

- [`stdlib/tracing`](/zh/docs/stdlib/tracing) — 分布式链路追踪 span；与指标互补（逐事件 vs 聚合统计）。
- [`stdlib/sync`](/zh/docs/stdlib/sync) — 原子快速路径使用的 `AtomicU64` 与 `MemoryOrdering`。
- [`stdlib/time`](/zh/docs/stdlib/time) — 导出器 `shutdown(timeout)` 及 `core.metrics.ewma` 使用的 `Duration` 与 `Instant`。
