---
sidebar_position: 45
title: "core.metrics — Đo lường tương thích Prometheus và OTel"
description: "Các nguyên thủy Counter, UpDownCounter, Gauge và Histogram không khóa, ảnh chụp Registry giới hạn lực lượng nhãn, AtomicF64, mã hóa định dạng văn bản Prometheus (0.0.4), giao thức MetricsExporter có thể cắm ghép và bộ ước lượng tốc độ EWMA kiểu Dropwizard."
status: partial
status_detail: "Các kiểm thử tuân thủ dưới trình thông dịch vượt qua trên cả 8 mô-đun con: core.metrics.ewma ở trạng thái stable, trong khi instrument, prometheus, histogram, value, label, registry và exporter có độ bao phủ partial; tương đương AOT gốc đòi hỏi xác thực riêng."
locale: "vi"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/vi/docs/stdlib/metrics"
---

# `core.metrics` — registry chỉ số đo lường {#core-metrics-metrics-registry}

**Tầng:** Ring 3 (`runtime`) · **Mount:** `mount core.metrics.*;` (và `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` cho các nguyên thủy chuyên biệt)

`core.metrics` cung cấp công cụ đo lường tổng hợp không khóa, tương thích OpenTelemetry và hỗ trợ gốc Prometheus. Một `Registry` nhóm các công cụ đo vô hướng (`Counter`, `UpDownCounter`, `Gauge`) và các phân phối tích lũy `Histogram` thành các họ có tên được định khóa bởi các bộ giá trị nhãn có thứ tự `LabelSet`, cưỡng chế giới hạn lực lượng nhãn trên từng họ (`MAX_LABEL_CARDINALITY_PER_FAMILY`), và kết xuất ảnh chụp thông qua bộ mã hóa văn bản Prometheus 0.0.4 hoặc các triển khai `MetricsExporter` tùy chỉnh.

Chọn `core.metrics` cho các bộ đếm tổng hợp, gauge, histogram độ trễ và trung bình động lũy thừa có trọng số. Chọn [`core.tracing`](./tracing.md) cho các span phân tán theo từng yêu cầu và lan truyền W3C Trace Context.

## Bắt đầu nhanh {#quick-start}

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

Đầu ra đã mã hóa:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Chọn công cụ đo chỉ số {#choosing-a-metric-instrument}

| Nhu cầu | Nguyên thủy | Ngữ nghĩa |
| --- | --- | --- |
| Tổng tích lũy đơn điệu (yêu cầu đã phục vụ, byte đã gửi, lỗi) | `Counter` | `AtomicF64` không giảm (`inc`, `add`); panic khi độ lệch âm |
| Giá trị điều chỉnh theo bước tăng giảm tương đối (yêu cầu đang xử lý, kết nối hoạt động) | `UpDownCounter` | `AtomicF64` hai chiều (`inc`, `dec`, `add`, `sub`); xuất ra dưới dạng `gauge` Prometheus |
| Phép đo tức thời tại một thời điểm (độ sâu hàng đợi, byte bộ nhớ, nhiệt độ) | `Gauge` | Đặt giá trị tùy ý bằng `set` kèm các điều chỉnh tương đối (`inc`, `dec`, `add`, `sub`) |
| Phân phối độ trễ, kích thước tải trọng và phân vị | `Histogram` | `HistogramBuckets` tích lũy không khóa (`DEFAULT_BUCKETS`), tổng số đếm và tổng giá trị |
| Trung bình động lũy thừa có trọng số và tốc độ thông lượng | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Bộ ước lượng tải và tốc độ đến 1/5/15 phút kiểu Dropwizard |
| Các span phân tán theo từng yêu cầu và lan truyền W3C Trace Context | [`core.tracing`](./tracing.md) | Cây span nhân quả cùng tiêm/trích xuất tiêu đề `traceparent` |

## Bố cục mô-đun {#module-layout}

`mount core.metrics.*;` xuất lại `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`, `ExportResult`, `encode` và `encode_into`.

| Mô-đun con | Bề mặt công khai |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — các giá trị nhãn giữ thứ tự chèn trên mỗi chuỗi thời gian |
| `core.metrics.value` | `AtomicF64` — số thực dấu phẩy động kép IEEE-754 không khóa trên các mẫu bit `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Giao thức `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Định dạng trình bày văn bản Prometheus 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Phân loại công cụ đo {#instrument-taxonomy}

| Công cụ đo | Phương thức | Ngữ nghĩa | `# TYPE` Prometheus | Công cụ OTel |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Đơn điệu tăng; panic nếu `v < 0.0`; âm thầm bỏ qua `NaN` và đầu vào vô cực | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Hai chiều; âm thầm bỏ qua `NaN` và đầu vào vô cực | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Giá trị tùy ý; âm thầm bỏ qua `NaN` và đầu vào vô cực | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Số đếm `AtomicU64` tích lũy theo từng ngăn, tổng số đếm `AtomicU64`, tổng giá trị `AtomicF64` | `histogram` | `Histogram` |

Mọi công cụ đo vô hướng (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`, `MetricFamily`, `Registry` và cả bốn handle đăng ký đều triển khai `Send` và `Sync` (cộng thêm `Default` và `Debug` trên các công cụ đo vô hướng, `Default` trên `Registry`, và `Debug` trên `AtomicF64` và `Histogram`). Mọi công cụ đo vô hướng đều lưu trữ giá trị trong `AtomicF64` sử dụng `MemoryOrdering.Relaxed`. Các cập nhật ngăn histogram cũng dùng `MemoryOrdering.Relaxed` để các lượt quan sát luôn không khóa; các lần thu thập đồng thời có thể gặp độ lệch đọc nhẹ giữa các ngăn, tổng số đếm và tổng giá trị. Khác với các công cụ vô hướng, `Histogram.observe` không lọc `NaN` hoặc đầu vào vô cực.

### Ví dụ `Gauge` và `UpDownCounter` {#gauge-and-updowncounter-example}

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

### `Histogram`, `HistogramBuckets` và `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Kiểu | API | Ghi chú |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` sắp xếp tăng dần và loại bỏ trùng lặp; `DEFAULT_BUCKETS` có 11 ngưỡng (`0.005` đến `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Tăng mọi ngăn thỏa `value <= bound`, cộng thêm `count` và `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Ảnh chụp sở hữu chỉ đọc (`core.metrics.histogram.HistogramSnapshot`) |

| Công thức chia ngăn | Phù hợp nhất cho |
| --- | --- |
| `HistogramBuckets.defaults()` | Độ trễ HTTP/RPC trải dài từ mili-giây đến giây |
| `HistogramBuckets.exponential(start, factor, count)` | Dải động rộng như kích thước tải trọng hoặc độ sâu hàng đợi |
| `HistogramBuckets.linear(start, width, count)` | Dải đồng đều như tỷ lệ phần trăm |
| `HistogramBuckets.custom(&bounds)` | Ngưỡng SLO tường minh cho cảnh báo P95/P99 |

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

## Đăng ký, `LabelSet` và ảnh chụp (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Đăng ký và handle {#registration-and-handles}

Đăng ký các họ bằng `registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)` và `registry.histogram(HistogramConfig)`. Việc đăng ký lại một tên chỉ số đã tồn tại sẽ trả về họ hiện có khi `MetricKind`, danh sách `label_names` theo đúng thứ tự, và (đối với histogram) các cận `HistogramBuckets` đều khớp; mọi sai lệch về loại, lược đồ nhãn hoặc cận ngăn (bucket bounds) đều sẽ gây panic.

Mỗi lượt đăng ký trả về một handle (`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`) với `.with(&[&Text]) -> Shared<Instrument>` và `.unlabeled() -> Shared<Instrument>`. Cả hai đều xác thực rằng số lượng giá trị nhãn được truyền vào khớp với `label_names.len()` đã khai báo của họ trước khi lưu trữ hoặc phân giải một chuỗi (gây panic nếu thiếu hoặc thừa giá trị). Phân giải cùng các giá trị nhãn trả về cùng một công cụ dùng chung; hãy lưu đệm handle `Shared<Instrument>` trên đường dẫn nóng để tránh lặp lại việc quét tuyến tính dưới khóa mutex.

### API `LabelSet` (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet` lưu trữ các giá trị `List<LabelValue>` có thứ tự (khớp thứ tự `label_names` của họ) và triển khai `PartialEq`, `Eq`, `Clone`, `Default` và `Debug`: `LabelSet.new()`, `LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`, `len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool` (có phân biệt thứ tự) và `clone(&self) -> LabelSet`.

`MetricKind` triển khai `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` và `Debug`. `HistogramBuckets` triển khai `PartialEq`, `Eq`, `Clone`, `Default` và `Debug`, và `HistogramSnapshot` triển khai `PartialEq`, `Eq`, `Clone` và `Debug`.

### `Registry.snapshot()` và `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` công khai `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets` và `snapshot_entries(&self) -> List<MetricEntry>`.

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

## Định dạng văn bản Prometheus và `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Trình bày Prometheus (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` cấp phát một bộ đệm và mã hóa tất cả các họ đã đăng ký; `encode_into(registry: &Registry, out: &mut Text)` nối trực tiếp vào bộ đệm do bên gọi cung cấp. Số lượng giá trị nhãn được kiểm chứng đối chiếu với `label_names` của họ (gây panic khi không khớp) thay vì bị cắt bớt âm thầm. Các chuỗi trợ giúp thoát ký tự `\` và `\n`; giá trị nhãn thoát ký tự `\`, `\n` và `"`. Các ký tự UTF-8 đi qua nguyên vẹn. Histogram xuất ra các dòng tích lũy `<name>_bucket{...,le="..."}`, một ngăn `+Inf`, `<name>_sum` và `<name>_count`.

### Bộ xuất tùy chỉnh (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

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

`ExportResult` có hai biến thể — `Success` và `Failure(Text)` — và triển khai `PartialEq`, `Eq`, `Clone`, `Display` và `Debug`.

## `AtomicF64` không khóa (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` lưu trữ một giá trị `Float` chuẩn IEEE-754 dưới dạng mẫu bit `UInt64` bên trong `AtomicU64`, cung cấp các phép toán số thực nguyên tử không khóa trên mọi nền tảng đích:

| Phương thức | Chữ ký | Hành vi |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Mã hóa mẫu bit số thực ban đầu |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Đọc bit nguyên tử rồi giải mã thành `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Ghi bit nguyên tử không chờ |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Vòng lặp thử lại CAS; trả về `Float` trước đó |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Tương đương `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Bộ ước lượng tốc độ làm mịn (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Ba bộ ước lượng bộ nhớ hằng số cho trung bình có trọng số gần đây và tốc độ sự kiện:

| Thành phần xuất | API | Ngữ nghĩa |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Các hằng số suy giảm 1, 5 và 15 phút kiểu Unix cho chu kỳ lấy mẫu 5 giây |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Làm mịn với $\alpha$ cố định: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Kẹp $\alpha \le 0$ về `0.001` và $\alpha > 1$ về `1.0`. Lần `update` đầu tiên gieo trực tiếp mà không trộn. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Suy giảm theo thời gian thực: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Tính $e^{-x}$ nội bộ qua rút gọn miền và đa thức Taylor bậc năm (chính xác tới ~1e-6 trên $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Sự kiện/giây kiểu Dropwizard qua các cửa sổ 1, 5 và 15 phút với chu kỳ nhịp 5 giây. `count()` cập nhật ngay lập tức; các hàm đọc tốc độ trả về `0.0` cho đến khi nhịp 5 giây đầu tiên trôi qua. |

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

## Hiệu năng và kiểm soát lực lượng nhãn {#performance-and-label-cardinality-control}

| Thao tác | Hồ sơ chi phí | Hành vi đồng thời |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Một vòng lặp CAS `AtomicF64` (`MemoryOrdering.Relaxed`) | Không khóa; chỉ thử lại khi có ghi đồng thời |
| `Gauge.set(v)` | Một phép lưu `AtomicU64` (`MemoryOrdering.Relaxed`) | Không chờ |
| `Histogram.observe(v)` | Quét tuyến tính qua các ngưỡng ngăn + `AtomicU64` mỗi ngăn + nguyên tử count/sum | Không khóa; không giữ mutex khi quan sát |
| `family.with(&labels)` | Quét tuyến tính $O(\text{entries})$ qua các chuỗi | Giữ `Mutex` của họ |
| `encode(&registry)` | Tỷ lệ với tổng số chuỗi trên các họ | Chụp nhanh danh sách họ và chuỗi trước khi định dạng |

Mỗi `MetricFamily` giới hạn số chuỗi lưu trữ ở mức `MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` tập nhãn phân biệt). Khi đã đầy, các chuỗi hiện có vẫn hoạt động, trong khi việc phân giải một tập nhãn mới sẽ trả về một `Shared<Instrument>` không liên kết mà các lần tăng chỉ có hiệu lực cục bộ trên handle đó và bị bỏ qua khỏi ảnh chụp và kết xuất — ngăn chặn tăng trưởng bộ nhớ không giới hạn từ các nhãn do đối tác kiểm soát mà không gây panic trên đường dẫn xử lý yêu cầu.

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## Xem thêm {#see-also}

- [`core.tracing`](./tracing.md) — các span truy vết phân tán; bổ trợ cho các chỉ số tổng hợp.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex` và `MemoryOrdering` hậu thuẫn cho đường dẫn nhanh nguyên tử.
- [`core.time`](./time.md) — `Duration` và `Instant` được dùng bởi `shutdown(timeout)` của exporter và `core.metrics.ewma`.
