---
title: "core.metrics — 相容於 Prometheus 與 OTel 的監控埋點"
description: "無鎖 Counter / UpDownCounter / Gauge / Histogram 原語、有界基數登錄表、Prometheus 文字格式（0.0.4）編碼器、可插拔匯出器協定，以及 Dropwizard 風格的 EWMA 計量器。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/zh-tw/docs/stdlib/metrics"
---

# `core.metrics` — 指標登錄表 {#core-metrics-metrics-registry}

登錄表（registry）會依指標名稱與標籤值將計數器、儀表（gauges）與直方圖（histograms）分組。Prometheus 編碼器會將其觀測值寫入文字緩衝區。純量（scalar）儀器使用原子操作；直方圖觀測會更新每個符合的累積桶（cumulative bucket）、總和與總次數。

## 模組配置 {#module-layout}

| 子模組 | 用途 |
|--------|------|
| `core.metrics` (mod) | 主要公開介面的扁平化重新匯出 |
| `core.metrics.label` | `LabelSet`、`LabelValue` — 依家族標籤排序的清單 |
| `core.metrics.value` | `AtomicF64` — 透過 `AtomicU64` 位元模式表示 IEEE-754 倍精度浮點數 |
| `core.metrics.instrument` | `Counter`、`UpDownCounter`、`Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`、`Histogram`、`HistogramSnapshot`、`DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`、`MetricFamily`、`MetricKind`、`MetricSample`、`MetricEntry`、`*Config`、`*Handle`、`MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` 協定、`ExportResult` |
| `core.metrics.prometheus` | 文字格式 0.0.4 編碼器（`encode`、`encode_into`） |
| `core.metrics.ewma` | `Ewma`、`TimeDecayingEwma`、`RateMeter`、`LOAD_AVG_1/5/15` — 平滑速率估計器 |

## 儀器分類學 {#instrument-taxonomy}

| 儀器 | 語意 | Prometheus `# TYPE` | OTel 儀器 |
|------|------|---------------------|-----------|
| `Counter` | 單調遞增；`inc()`、`add(v)`（若 `v < 0.0` 則 panic；忽略 `NaN`/無限值）、`value()` | `counter` | `Counter` |
| `UpDownCounter` | 雙向；`add(v)`、`sub(v)`、`inc()`、`dec()`、`value()`（忽略 `NaN`/無限值） | `gauge` | `UpDownCounter` |
| `Gauge` | 任意設定 `set(v)`、`add(v)`、`sub(v)`、`inc()`、`dec()`、`value()`（忽略 `NaN`/無限值） | `gauge` | `ObservableGauge` |
| `Histogram` | 固定累積桶邊界 + 總和 + 次數；`observe(v)`、`snapshot()` | `histogram` | `Histogram` |

所有純量儀器皆由 `AtomicF64` 支援（包裝一個 `AtomicU64`，其位元模式代表 IEEE-754 倍精度浮點數）。直方圖桶計數使用逐桶的 `AtomicU64`；總和為 `AtomicF64`，總次數為 `AtomicU64`。所有原子操作皆使用 `MemoryOrdering.Relaxed`——抓取（scrape）語意容許輕微的讀取偏移。

## 註冊 {#registration}

使用組態記錄（`CounterConfig`、`UpDownCounterConfig`、`GaugeConfig` 或 `HistogramConfig`）來註冊每個指標家族（metric family）。`labels` 依序提供標籤名稱。以相同的 `MetricKind` 重新註冊既有名稱會回傳現有家族；以不同種類重新註冊則會 panic。以相同順序的標籤值呼叫 `with`，或針對無標籤的家族呼叫 `unlabeled()`。回傳的 `Shared<Instrument>` 擁有對共享儀器的參考；呼叫 `get()` 即可記錄數值。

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

產生的文字輸出為

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

再次解析相同的家族與標籤值會回傳同一個儀器。保留已解析的控制代碼（handle）可避免在每次觀測時掃描家族的條目。

`LabelSet` 亦提供 `LabelSet.new()`、`LabelSet.from_slice(&[&Text])`、`LabelSet.from_list(List<LabelValue>)`、`push`、`values`、`len`、`is_empty`、`equals` 與 `clone`。

## 直方圖桶 {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 從 5 ms 到 10 s 的 11 個上界
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // 建構時排序並去重
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

預設集合（`DEFAULT_BUCKETS`）採用 Prometheus `client_golang` 預設值：`[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`。每個有限桶包含所有小於或等於其上界的觀測值。`+Inf` 桶包含總觀測次數。

| 桶配置方案 | 適用時機 |
|------------|----------|
| `defaults()` | HTTP/RPC 延遲，任何涵蓋數毫秒至數秒的現象 |
| `exponential(start, factor, count)` | 寬動態範圍（佇列深度、檔案大小） |
| `linear(start, width, count)` | 窄均勻範圍（0–100% 錯誤率分桶） |
| `custom(&bounds)` | SLO 分桶對齊（用於 P95/P99 儀表板的 0.2 / 0.5 / 1.0 / …） |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` 會回傳 `List<Shared<MetricFamily>>`。針對每個家族，`family.get().snapshot_entries()` 會讀取時間序列並回傳具所有權的 `List<MetricEntry>`。每個條目保留其有序的標籤值以及在該次讀取時取得的觀測值。後續的記錄不會改變該條目的值。每個直方圖計數器皆個別讀取，因此並行觀測可能會與抓取重疊。

## Prometheus 文字格式 {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` 回傳完整的文字；`encode_into` 將其附加到提供的緩衝區。編碼器會原樣使用每個已註冊的名稱，對說明文字（help text）中的反斜線與換行符號進行跳脫處理，並對標籤值中的引號進行跳脫處理。UTF-8 字元則予以保留。

直方圖會針對每個上界發出一行累積 `_bucket`，加上 `+Inf` 桶、`_sum` 與 `_count`。雙向計數器（`UpDownCounter`）使用 Prometheus 的 `gauge` 型別。

## 匯出器協定 {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

`core.metrics.prometheus` 模組提供文字編碼功能，服務端應用程式可將該文字放入 HTTP 回應中。其他匯出器則可為其各自的傳輸層實作此協定。

## `core.metrics.ewma` — 平滑速率估計器 {#core-metrics-ewma-smoothed-rate-estimators}

三種分層原語，用於需要常數記憶體而非完整直方圖的「近期權重較高（recent-heavy）」數值。適用於 Unix 負載平均值、TCP SRTT 估計器（RFC 6298 α = 0.125）、負載平衡器回應時間追蹤，以及儲存寫入放大監控器。

### 固定 α 的 `Ewma` {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // 依 RFC 6298 的 TCP SRTT
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` 會將 `alpha <= 0.0` 鉗位至 `0.001`，並將 `alpha > 1.0` 鉗位至 `1.0`。預設配置使用 `LOAD_AVG_1`（`0.9200`）、`LOAD_AVG_5`（`0.9835`）與 `LOAD_AVG_15`（`0.9945`），與 Unix `uptime` 負載平均值對齊：`Ewma.one_minute()`、`Ewma.five_minute()` 與 `Ewma.fifteen_minute()`。第一次 `update` 會直接播種（seed）而不進行混合；`is_seeded()` 與 `reset()` 用於公開及清除已播種狀態。

### `TimeDecayingEwma`（Dropwizard 風格） {#timedecayingewma-dropwizard-style}

針對以非均勻節奏抵達的觀測值，衰減因子會考慮傳給 `update(x, now)` 之 `Instant` 時間戳記之間的實際經過時間：

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

使用 `TimeDecayingEwma.new(tau: Duration)` 或 `TimeDecayingEwma.one_minute()` 建構。本模組內部透過範圍縮減（range reduction）與五次泰勒多項式計算 `exp(-x)`（在 $x \in [0, 20]$ 範圍內精確度約達 ~1e-6），無須依賴外部數學內建函式。

### `RateMeter` — Dropwizard 1/5/15 分鐘速率 {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` 以預設 5 秒的計時週期（tick period），追蹤 1 分鐘、5 分鐘與 15 分鐘視窗內的每秒事件數。`mark(n)` 會立即更新 `count()`，並在計時週期經過後觸發視窗計時；在第一個計時週期完成前，三個速率存取器皆回傳 `0.0`。

## 效能說明 {#performance-notes}

| 操作 | 成本概況 | 並行行為 |
|------|----------|----------|
| `Counter.inc()` / `add(v)` | 單一 `AtomicF64` CAS 迴圈（`MemoryOrdering.Relaxed`） | 無鎖；僅在並行更新時重試 |
| `Gauge.set(v)` | 單一 `AtomicU64` 儲存（`MemoryOrdering.Relaxed`） | 無等待（Wait-free） |
| `Histogram.observe(v)` | 對桶邊界線性掃描 + 逐個符合桶的 `AtomicU64` 加法 + 次數與總和原子操作 | 無鎖；觀測路徑上無互斥鎖 |
| `family.with(&labels)` | 對時間序列進行 `O(entries)` 線性掃描 | 取得家族的 `Mutex` |
| `encode(&registry)` | 與總 `(family × label-set)` 條目數成正比 | 格式化前先為家族清單與序列條目建立快照 |

標籤查詢刻意採用線性掃描，以避免在典型的低基數指標家族（數十組標籤集合）上產生雜湊開銷。請在熱路徑上快取已解析的 `Shared<Instrument>` 控制代碼，而非在每個事件上呼叫 `with`，並保持標籤基數有界。

## 標籤基數控制 {#label-cardinality-control}

每個家族皆強制執行 `MAX_LABEL_CARDINALITY_PER_FAMILY`（4096 組相異標籤集合）。一旦表格已滿，現有時間序列仍保持可用；解析新的標籤集合會回傳一個未連結的儀器，其數值僅保留於該控制代碼本地，且不會納入匯出。只要時間序列必須保持可見，請選擇具有有界值域的標籤。

## 另請參閱 {#see-also}

- [`stdlib/tracing`](/zh-tw/docs/stdlib/tracing) — 分散式追蹤區間（spans）；與指標互補（逐事件 vs 逐彙總）。
- [`stdlib/sync`](/zh-tw/docs/stdlib/sync) — 原子快速路徑所使用的 `AtomicU64` 與 `MemoryOrdering`。
- [`stdlib/time`](/zh-tw/docs/stdlib/time) — 匯出器 `shutdown(timeout)` 與 `core.metrics.ewma` 所使用的 `Duration` 與 `Instant`。
