---
title: "core.metrics — Đo lường tương thích Prometheus và OTel"
description: "Các thành phần cơ bản Counter / UpDownCounter / Gauge / Histogram không khóa (lock-free), registry giới hạn lực lượng nhãn, bộ mã hóa định dạng văn bản Prometheus (0.0.4), giao thức exporter có thể cắm ghép, và bộ đo EWMA kiểu Dropwizard."
status: regression-only
locale: "vi"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/vi/docs/stdlib/metrics"
---

# `core.metrics` — registry chỉ số đo lường {#core-metrics-metrics-registry}

Registry nhóm các counter, gauge và histogram theo tên chỉ số và các giá trị nhãn. Bộ mã hóa Prometheus ghi các quan sát của chúng vào bộ đệm văn bản. Các công cụ đo vô hướng sử dụng thao tác nguyên tử (atomic). Các quan sát histogram cập nhật từng nhóm tích lũy (cumulative bucket) khớp điều kiện, tổng giá trị và tổng số lần đếm.

## Bố cục mô-đun {#module-layout}

| Mô-đun con | Mục đích |
|------------|----------|
| `core.metrics` (mod) | Tái xuất phẳng toàn bộ bề mặt công khai chính |
| `core.metrics.label` | `LabelSet`, `LabelValue` — danh sách có thứ tự được khóa theo nhãn của họ chỉ số |
| `core.metrics.value` | `AtomicF64` — số thực dấu phẩy động kép IEEE-754 qua mẫu bit của `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Giao thức `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Bộ mã hóa định dạng văn bản 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — các bộ ước lượng tốc độ làm mịn |

## Phân loại công cụ đo {#instrument-taxonomy}

| Công cụ đo | Ngữ nghĩa | `# TYPE` của Prometheus | Công cụ OTel |
|------------|-----------|--------------------------|--------------|
| `Counter` | Đơn điệu tăng; `inc()`, `add(v)` (panic nếu `v < 0.0`; bỏ qua `NaN`/vô cực), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Hai chiều; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (bỏ qua `NaN`/vô cực) | `gauge` | `UpDownCounter` |
| `Gauge` | Tùy ý `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (bỏ qua `NaN`/vô cực) | `gauge` | `ObservableGauge` |
| `Histogram` | Cận nhóm tích lũy cố định + tổng + số lượng; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Tất cả công cụ đo vô hướng đều được hậu thuẫn bởi `AtomicF64` (bao bọc một `AtomicU64` có mẫu bit biểu diễn số thực IEEE-754 độ chính xác kép). Số đếm các nhóm histogram dùng `AtomicU64` cho mỗi nhóm; tổng giá trị là một `AtomicF64` và tổng số lần đếm là một `AtomicU64`. Mọi thao tác nguyên tử đều dùng `MemoryOrdering.Relaxed` — ngữ nghĩa thu thập (scrape) chấp nhận độ lệch đọc nhẹ.

## Đăng ký {#registration}

Sử dụng bản ghi cấu hình (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, hoặc `HistogramConfig`) để đăng ký từng họ chỉ số. `labels` chỉ định tên các nhãn theo đúng thứ tự. Việc đăng ký lại một tên đã tồn tại với cùng `MetricKind` sẽ trả về họ hiện có; đăng ký lại với kiểu khác sẽ gây panic. Gọi `with` kèm các giá trị nhãn theo đúng thứ tự đó, hoặc `unlabeled()` cho họ không có nhãn. `Shared<Instrument>` trả về sở hữu một tham chiếu tới công cụ đo dùng chung; gọi `get()` để ghi nhận giá trị.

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

Văn bản kết quả là

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Phân giải lại cùng một họ và cùng các giá trị nhãn sẽ trả về đúng công cụ đo đó. Việc giữ lại tay cầm (handle) đã phân giải giúp tránh quét tuyến tính qua các mục của họ trên mỗi lần quan sát.

`LabelSet` cũng cung cấp `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals`, và `clone`.

## Nhóm histogram {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 cận trên từ 5 ms đến 10 s
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // sắp xếp và khử trùng lặp khi khởi tạo
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

Tập mặc định (`DEFAULT_BUCKETS`) là mặc định của `client_golang` trong Prometheus: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Mỗi nhóm hữu hạn bao gồm toàn bộ các quan sát nhỏ hơn hoặc bằng cận trên của nó. Nhóm `+Inf` chứa tổng số lần quan sát.

| Công thức tạo nhóm | Khi nào nên dùng |
|--------------------|------------------|
| `defaults()` | Độ trễ HTTP/RPC, mọi đại lượng trải dài từ vài mili-giây đến vài giây |
| `exponential(start, factor, count)` | Dải động rộng (độ sâu hàng đợi, kích thước tệp) |
| `linear(start, width, count)` | Dải đồng đều hẹp (các nhóm tỷ lệ lỗi 0–100%) |
| `custom(&bounds)` | Căn chỉnh nhóm theo SLO (0.2 / 0.5 / 1.0 / … cho bảng điều khiển P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` trả về `List<Shared<MetricFamily>>`. Với mỗi họ, `family.get().snapshot_entries()` đọc các chuỗi dữ liệu và trả về `List<MetricEntry>` sở hữu riêng. Mỗi mục giữ lại các giá trị nhãn theo đúng thứ tự và quan sát được lấy tại thời điểm đọc đó. Các lần ghi nhận sau đó không làm thay đổi giá trị của mục này. Từng bộ đếm histogram được đọc riêng rẽ, do đó một quan sát đồng thời có thể xen kẽ với quá trình thu thập.

## Định dạng văn bản Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` trả về toàn bộ văn bản. `encode_into` nối thêm vào bộ đệm được cung cấp. Bộ mã hóa sử dụng nguyên văn từng tên đã đăng ký. Nó thoát ký tự (escape) dấu gạch chéo ngược và ký tự xuống dòng trong văn bản trợ giúp (`help`), đồng thời thoát dấu ngoặc kép trong các giá trị nhãn. Các ký tự UTF-8 được giữ nguyên.

Các histogram phát ra một dòng `_bucket` tích lũy cho mỗi cận trên, một nhóm `+Inf`, `_sum`, và `_count`. Các bộ đếm hai chiều (`UpDownCounter`) sử dụng kiểu `gauge` của Prometheus.

## Giao thức exporter {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

Mô-đun `core.metrics.prometheus` cung cấp mã hóa văn bản. Một ứng dụng phục vụ có thể đặt văn bản đó vào phản hồi HTTP. Các exporter khác có thể triển khai giao thức này cho tầng truyền tải của riêng chúng.

## `core.metrics.ewma` — bộ ước lượng tốc độ làm mịn {#core-metrics-ewma-smoothed-rate-estimators}

Ba thành phần cơ bản phân lớp dành cho các đại lượng "thiên về gần đây" cần bộ nhớ hằng số thay vì một histogram đầy đủ. Được sử dụng bởi tải trung bình (load average) của Unix, bộ ước lượng TCP SRTT (RFC 6298 α = 0.125), theo dõi thời gian phản hồi của bộ cân bằng tải, và bộ giám sát khuếch đại ghi (write-amplification) của hệ thống lưu trữ.

### `Ewma` với α cố định {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT theo RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` kẹp giá trị `alpha <= 0.0` thành `0.001` và `alpha > 1.0` thành `1.0`. Các thiết lập sẵn khớp với tải trung bình `uptime` của Unix thông qua `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`), và `LOAD_AVG_15` (`0.9945`): `Ewma.one_minute()`, `Ewma.five_minute()`, và `Ewma.fifteen_minute()`. Lần gọi `update` đầu tiên nạp giá trị khởi tạo (seed) mà không pha trộn; `is_seeded()` và `reset()` cho phép kiểm tra và xóa trạng thái đã khởi tạo.

### `TimeDecayingEwma` (kiểu Dropwizard) {#timedecayingewma-dropwizard-style}

Đối với các quan sát đến theo nhịp không đều, hệ số suy giảm tính đến thời gian thực tế đã trôi qua giữa các dấu thời gian `Instant` được truyền vào `update(x, now)`:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Khởi tạo bằng `TimeDecayingEwma.new(tau: Duration)` hoặc `TimeDecayingEwma.one_minute()`. Mô-đun tính `exp(-x)` nội bộ bằng phương pháp thu gọn miền và đa thức Taylor bậc năm (chính xác tới ~1e-6 với $x \in [0, 20]$) mà không phụ thuộc vào intrinsic toán học bên ngoài.

### `RateMeter` — tốc độ 1/5/15 phút kiểu Dropwizard {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` theo dõi số sự kiện trên giây qua các cửa sổ 1, 5 và 15 phút với chu kỳ nhịp (tick period) mặc định là 5 giây. `mark(n)` cập nhật `count()` ngay lập tức và kích hoạt một nhịp cửa sổ khi chu kỳ nhịp đã trôi qua; trước khi nhịp đầu tiên hoàn tất, cả ba phương thức truy cập tốc độ đều trả về `0.0`.

## Ghi chú hiệu năng {#performance-notes}

| Thao tác | Hồ sơ chi phí | Hành vi đồng thời |
|----------|---------------|-------------------|
| `Counter.inc()` / `add(v)` | Vòng lặp CAS đơn trên `AtomicF64` (`MemoryOrdering.Relaxed`) | Không khóa (lock-free); chỉ thử lại khi có cập nhật đồng thời |
| `Gauge.set(v)` | Lệnh ghi đơn `AtomicU64` (`MemoryOrdering.Relaxed`) | Không chờ (wait-free) |
| `Histogram.observe(v)` | Quét tuyến tính qua các cận nhóm + cộng `AtomicU64` trên mỗi nhóm khớp + các biến nguyên tử đếm & tổng | Không khóa; không dùng mutex trên đường dẫn quan sát |
| `family.with(&labels)` | Quét tuyến tính `O(entries)` qua các chuỗi | Chiếm `Mutex` của họ chỉ số |
| `encode(&registry)` | Tỷ lệ thuận với tổng số mục `(họ × tập nhãn)` | Chụp nhanh danh sách họ và các mục chuỗi trước khi định dạng |

Việc quét tuyến tính có chủ đích khi tra cứu nhãn giúp tránh chi phí băm cho các họ chỉ số có lực lượng nhãn thấp điển hình (vài chục tập nhãn). Hãy lưu đệm (cache) tay cầm `Shared<Instrument>` đã phân giải trên các đường dẫn nóng (hot path) thay vì gọi `with` ở mỗi sự kiện, và giữ cho lực lượng nhãn được giới hạn.

## Kiểm soát lực lượng nhãn {#label-cardinality-control}

Mỗi họ áp đặt giới hạn `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 tập nhãn phân biệt). Khi bảng đã đầy, các chuỗi hiện có vẫn khả dụng. Việc phân giải một tập nhãn mới sẽ trả về một công cụ đo không liên kết, có các giá trị nằm cục bộ trong tay cầm và bị bỏ qua khi xuất dữ liệu. Hãy chọn các nhãn có tập giá trị hữu hạn bất cứ khi nào chuỗi dữ liệu cần tiếp tục hiển thị.

## Xem thêm {#see-also}

- [`stdlib/tracing`](/vi/docs/stdlib/tracing) — khoảng dấu vết phân tán (distributed-trace spans); bổ trợ cho metrics (theo từng sự kiện so với theo tổng hợp).
- [`stdlib/sync`](/vi/docs/stdlib/sync) — `AtomicU64` và `MemoryOrdering` được dùng trên đường dẫn nhanh nguyên tử.
- [`stdlib/time`](/vi/docs/stdlib/time) — `Duration` và `Instant` được dùng bởi `shutdown(timeout)` của exporter và `core.metrics.ewma`.
