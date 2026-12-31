---
sidebar_position: 45
title: "core.metrics — 相容於 Prometheus 與 OTel 的監控埋點"
description: "無鎖 Counter、UpDownCounter、Gauge 與 Histogram 原語、有界基數 Registry 快照、AtomicF64、Prometheus 文字格式（0.0.4）編碼器、可插拔 MetricsExporter 協定與 Dropwizard 風格的 EWMA 速率計量器。"
status: partial
status_detail: "直譯器一致性測試已於全部 8 個子模組通過：core.metrics.ewma 為 stable，而 instrument、prometheus、histogram、value、label、registry 與 exporter 具備 partial 涵蓋；原生 AOT 一致性需另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/zh-tw/docs/stdlib/metrics"
---

# `core.metrics` — 指標登錄表 {#core-metrics-metrics-registry}

**層級：** Ring 3（`runtime`） · **掛載：** `mount core.metrics.*;`（針對專用原語亦可使用 `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;`）

`core.metrics` 提供無鎖、相容於 OpenTelemetry 且原生支援 Prometheus 的彙總監控埋點。`Registry` 會將純量儀器（`Counter`、`UpDownCounter`、`Gauge`）與累積 `Histogram` 分布分組至以已排序 `LabelSet` 元組為鍵的具名家族中，強制執行每個家族的基數上限（`MAX_LABEL_CARDINALITY_PER_FAMILY`），並透過 Prometheus 0.0.4 文字編碼器或自訂 `MetricsExporter` 實作輸出快照。

彙總計數器、儀表、延遲直方圖與指數加權移動平均請選用 `core.metrics`。針對逐請求的分散式 span 與 W3C Trace Context 傳播請選用 [`core.tracing`](./tracing.md)。

## 快速入門 {#quick-start}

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

編碼後的輸出：

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## 選擇指標儀器 {#choosing-a-metric-instrument}

| 需求 | 原語 | 語意 |
| --- | --- | --- |
| 單調遞增總計（已服務請求數、已傳送位元組數、錯誤數） | `Counter` | 非遞減 `AtomicF64`（`inc`、`add`）；傳入負增量時觸發 panic |
| 透過相對增減調整的數值（處理中請求數、作用中連線數） | `UpDownCounter` | 雙向 `AtomicF64`（`inc`、`dec`、`add`、`sub`）；匯出為 Prometheus `gauge` |
| 時間點瞬時量測值（佇列深度、記憶體位元組、溫度） | `Gauge` | 任意 `set` 以及相對調整（`inc`、`dec`、`add`、`sub`） |
| 延遲、酬載大小與分位數分布 | `Histogram` | 無鎖累積 `HistogramBuckets`（`DEFAULT_BUCKETS`）、總次數與總和 |
| 指數加權移動平均與輸送量速率 | `Ewma` / `TimeDecayingEwma` / `RateMeter`（`core.metrics.ewma`） | Dropwizard 風格的 1/5/15 分鐘負載與抵達率估計器 |
| 逐請求分散式 span 與 W3C Trace Context 傳播 | [`core.tracing`](./tracing.md) | 因果 span 樹與 `traceparent` 標頭注入／擷取 |

## 模組配置 {#module-layout}

`mount core.metrics.*;` 會重新匯出 `LabelSet`、`LabelValue`、`Counter`、`UpDownCounter`、`Gauge`、`Histogram`、`HistogramBuckets`、`DEFAULT_BUCKETS`、`Registry`、`CounterConfig`、`UpDownCounterConfig`、`GaugeConfig`、`HistogramConfig`、`MetricFamily`、`MetricEntry`、`MetricSample`、`MetricKind`、`MetricsExporter`、`ExportResult`、`encode` 與 `encode_into`。

| 子模組 | 公開介面 |
| --- | --- |
| `core.metrics.label` | `LabelSet`、`LabelValue`（`Text`）— 依插入順序排列的每個時間序列標籤值 |
| `core.metrics.value` | `AtomicF64` — 建構於 `AtomicU64` 位元模式之上的無鎖 IEEE-754 倍精度浮點數 |
| `core.metrics.instrument` | `Counter`、`UpDownCounter`、`Gauge` |
| `core.metrics.histogram` | `Histogram`、`HistogramBuckets`、`HistogramSnapshot`、`DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`、`MetricFamily`、`MetricKind`、`MetricSample`、`MetricEntry`、`CounterConfig`、`UpDownCounterConfig`、`GaugeConfig`、`HistogramConfig`、`CounterHandle`、`UpDownCounterHandle`、`GaugeHandle`、`HistogramHandle`、`MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` 協定、`ExportResult` |
| `core.metrics.prometheus` | Prometheus 文字展示格式 0.0.4（`encode`、`encode_into`） |
| `core.metrics.ewma` | `Ewma`、`TimeDecayingEwma`、`RateMeter`、`LOAD_AVG_1`、`LOAD_AVG_5`、`LOAD_AVG_15` |

## 儀器分類學 {#instrument-taxonomy}

| 儀器 | 方法 | 語意 | Prometheus `# TYPE` | OTel 儀器 |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`、`inc()`、`add(v: Float)`、`value() -> Float` | 單調遞增；若 `v < 0.0` 則觸發 panic；靜默捨棄 `NaN` 與無限大輸入 | `counter` | `Counter` |
| `UpDownCounter` | `new()`、`inc()`、`dec()`、`add(v: Float)`、`sub(v: Float)`、`value() -> Float` | 雙向增減；靜默捨棄 `NaN` 與無限大輸入 | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`、`set(v: Float)`、`inc()`、`dec()`、`add(v: Float)`、`sub(v: Float)`、`value() -> Float` | 任意數值；靜默捨棄 `NaN` 與無限大輸入 | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`、`observe(value: Float)`、`snapshot() -> HistogramSnapshot` | 每個桶（bucket）的累積 `AtomicU64` 計數、`AtomicU64` 總次數、`AtomicF64` 總和 | `histogram` | `Histogram` |

所有純量儀器（`Counter`、`UpDownCounter`、`Gauge`）、`AtomicF64`、`Histogram`、`MetricFamily`、`Registry` 與四種登錄控制代碼皆實作 `Send` 與 `Sync`（此外純量儀器實作 `Default` 與 `Debug`，`Registry` 實作 `Default`，而 `AtomicF64` 與 `Histogram` 實作 `Debug`）。所有純量儀器皆使用 `MemoryOrdering.Relaxed` 將數值儲存於 `AtomicF64` 中。直方圖桶更新同樣使用 `MemoryOrdering.Relaxed` 以維持觀測操作的無鎖特性；並行擷取（scrape）時，在各個桶、總次數與總和之間可能會觀察到輕微的讀取偏差。與純量儀器不同，`Histogram.observe` 不會過濾 `NaN` 或無限大輸入。

### `Gauge` 與 `UpDownCounter` 範例 {#gauge-and-updowncounter-example}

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

### `Histogram`、`HistogramBuckets` 與 `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| 型別 | API | 備註 |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`、`custom(bounds: &[Float])`、`linear(start: Float, width: Float, count: Int)`、`exponential(start: Float, factor: Float, count: Int)`、`bounds(&self) -> &List<Float>`、`len(&self) -> Int`、`clone(&self)` | `custom` 會由小到大排序並去重；`DEFAULT_BUCKETS` 包含 11 個邊界（`0.005` 至 `10.0`） |
| `Histogram` | `new(buckets: HistogramBuckets)`、`observe(&self, value: Float)`、`snapshot(&self) -> HistogramSnapshot` | 對每個滿足 `value <= bound` 的桶遞增計數，並更新 `count` 與 `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`、`counts(&self) -> &List<UInt64>`、`count(&self) -> UInt64`、`sum(&self) -> Float` | 具所有權的唯讀快照（`core.metrics.histogram.HistogramSnapshot`） |

| 桶配置配方 | 最適合的情境 |
| --- | --- |
| `HistogramBuckets.defaults()` | 橫跨毫秒至秒等級的 HTTP/RPC 延遲 |
| `HistogramBuckets.exponential(start, factor, count)` | 寬動態範圍，例如酬載大小或佇列深度 |
| `HistogramBuckets.linear(start, width, count)` | 均勻範圍，例如百分比比例 |
| `HistogramBuckets.custom(&bounds)` | 用於 P95/P99 告警的明確 SLO 門檻 |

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

## 登錄、`LabelSet` 與快照（`core.metrics.registry`、`core.metrics.label`） {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### 登錄與控制代碼 {#registration-and-handles}

使用 `registry.counter(CounterConfig)`、`registry.up_down_counter(UpDownCounterConfig)`、`registry.gauge(GaugeConfig)` 與 `registry.histogram(HistogramConfig)` 登錄家族。當 `MetricKind`、依序排列的 `label_names` 以及（針對直方圖）`HistogramBuckets` 邊界皆相符時，重新登錄既有的指標名稱會回傳原有的家族；若種類、標籤結構描述（label schema）或桶邊界有任何不符，則會觸發 panic。

每次登錄都會回傳一個控制代碼（`CounterHandle`、`UpDownCounterHandle`、`GaugeHandle`、`HistogramHandle`），具有 `.with(&[&Text]) -> Shared<Instrument>` 與 `.unlabeled() -> Shared<Instrument>`。兩者在儲存或解析序列前，皆會驗證所提供的標籤值數量是否與該家族宣告的 `label_names.len()` 相符（若缺少或有多餘的值則觸發 panic）。解析相同的標籤值會回傳同一份共享儀器；請在熱路徑上快取該 `Shared<Instrument>` 控制代碼，以避免重複執行受互斥鎖保護的線性掃描。

### `LabelSet` API（`core.metrics.label`） {#labelset-api-core-metrics-label}

`LabelSet` 儲存依序排列的 `List<LabelValue>` 值（對應家族的 `label_names` 順序）並實作 `PartialEq`、`Eq`、`Clone`、`Default` 與 `Debug`：`LabelSet.new()`、`LabelSet.from_slice(values: &[&Text])`、`LabelSet.from_list(values: List<LabelValue>)`、`push(&mut self, value: LabelValue)`、`values(&self) -> &List<LabelValue>`、`len(&self) -> Int`、`is_empty(&self) -> Bool`、`equals(&self, other: &LabelSet) -> Bool`（區分順序），以及 `clone(&self) -> LabelSet`。

`MetricKind` 實作 `PartialEq`、`Eq`、`Clone`、`Copy`、`Display` 與 `Debug`。`HistogramBuckets` 實作 `PartialEq`、`Eq`、`Clone`、`Default` 與 `Debug`，而 `HistogramSnapshot` 實作 `PartialEq`、`Eq`、`Clone` 與 `Debug`。

### `Registry.snapshot()` 與 `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` 公開了 `name(&self) -> &Text`、`help(&self) -> &Text`、`kind(&self) -> MetricKind`、`label_names(&self) -> &List<Text>`、`buckets(&self) -> &HistogramBuckets` 與 `snapshot_entries(&self) -> List<MetricEntry>`。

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

## Prometheus 文字格式與 `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Prometheus 展示格式（`core.metrics.prometheus`） {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` 會配置緩衝區並將所有已登錄的家族編碼；`encode_into(registry: &Registry, out: &mut Text)` 則直接附加到呼叫端提供的緩衝區中。標籤值數量會對照家族的 `label_names` 進行驗證，而非靜默截斷。說明字串會跳脫 `\` 與 `\n`；標籤值會跳脫 `\`、`\n` 與 `"`。UTF-8 字元則原樣通過。直方圖會輸出累積的 `<name>_bucket{...,le="..."}` 行、一個 `+Inf` 桶、`<name>_sum` 以及 `<name>_count`。

### 自訂匯出器（`core.metrics.exporter`） {#custom-exporters-core-metrics-exporter}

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

`ExportResult` 有兩個變體——`Success` 與 `Failure(Text)`——並實作 `PartialEq`、`Eq`、`Clone`、`Display` 與 `Debug`。

## 無鎖 `AtomicF64`（`core.metrics.value`） {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` 將 IEEE-754 `Float` 以 `UInt64` 位元模式儲存於 `AtomicU64` 之中，在所有目標平台上提供無鎖的原子浮點數操作：

| 方法 | 簽章 | 行為 |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | 編碼初始浮點數的位元模式 |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | 原子讀取位元並解碼為 `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | 無等待（wait-free）原子位元寫入 |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | CAS 重試迴圈；回傳先前的 `Float` |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | 等效於 `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## 平滑速率估計器（`core.metrics.ewma`） {#smoothed-rate-estimators-core-metrics-ewma}

三種常數記憶體估計器，用於計算近期加權平均值與事件速率：

| 匯出項目 | API | 語意 |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`、`0.9835`、`0.9945` | 適用於 5 秒取樣週期的 Unix 1、5 與 15 分鐘衰減常數 |
| `Ewma` | `new(alpha: Float)`、`one_minute()`、`five_minute()`、`fifteen_minute()`、`update(&mut self, x: Float)`、`value(&self) -> Float`、`is_seeded(&self) -> Bool`、`reset(&mut self)` | 固定 $\alpha$ 平滑法：$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$。將 $\alpha \le 0$ 夾限至 `0.001`，並將 $\alpha > 1$ 夾限至 `1.0`。首次 `update` 會直接作為種子寫入而不進行混合。 |
| `TimeDecayingEwma` | `new(tau: Duration)`、`one_minute()`、`update(&mut self, x: Float, now: Instant)`、`value(&self) -> Float`、`is_seeded(&self) -> Bool`、`reset(&mut self)` | 牆鐘時間衰減：$\text{decay} = e^{-\Delta t / \tau}$，$S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$。內部透過範圍縮減與五次泰勒多項式計算 $e^{-x}$（在 $[0, 20]$ 上精確度約為 1e-6）。 |
| `RateMeter` | `new()`、`mark(&mut self, n: UInt64)`、`one_minute_rate(&self) -> Float`、`five_minute_rate(&self) -> Float`、`fifteen_minute_rate(&self) -> Float`、`count(&self) -> UInt64` | Dropwizard 風格的每秒事件數，跨越 1、5 與 15 分鐘視窗，滴答週期為 5 秒。`count()` 會立即更新；速率存取子在第一個 5 秒滴答流逝前皆回傳 `0.0`。 |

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

## 效能與標籤基數控制 {#performance-and-label-cardinality-control}

| 操作 | 成本特性 | 並行行為 |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | 單一 `AtomicF64` CAS 迴圈（`MemoryOrdering.Relaxed`） | 無鎖；僅在並行寫入時重試 |
| `Gauge.set(v)` | 單一 `AtomicU64` 寫入（`MemoryOrdering.Relaxed`） | 無等待 |
| `Histogram.observe(v)` | 桶邊界線性掃描 + 逐桶 `AtomicU64` + 次數／總和原子操作 | 無鎖；觀測路徑無互斥鎖 |
| `family.with(&labels)` | 對時間序列執行 `O(entries)` 線性掃描 | 取得家族 `Mutex` |
| `encode(&registry)` | 與跨家族的總序列數成正比 | 格式化前先建立家族清單與序列快照 |

每個 `MetricFamily` 會將儲存的序列數上限限制在 `MAX_LABEL_CARDINALITY_PER_FAMILY`（`4096` 個不同的標籤集）。一旦額滿，既有的序列仍維持活躍，而解析新的標籤集會回傳一個未連結的 `Shared<Instrument>`，其遞增僅保留於該控制代碼本地且不會出現在快照與匯出結果中——藉此防止受對端控制的標籤造成無界記憶體增長，同時避免在請求路徑上觸發 panic。

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## 另請參閱 {#see-also}

- [`core.tracing`](./tracing.md) — 分散式追蹤 span；與彙總指標互補。
- [`core.sync`](./sync.md) — 支撐原子快速路徑的 `AtomicU64`、`Mutex` 與 `MemoryOrdering`。
- [`core.time`](./time.md) — 匯出器 `shutdown(timeout)` 與 `core.metrics.ewma` 所使用的 `Duration` 與 `Instant`。
