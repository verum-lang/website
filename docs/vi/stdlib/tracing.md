---
sidebar_position: 44
title: "core.tracing — truy vết phân tán (tương thích OpenTelemetry)"
description: "Định danh tương thích OpenTelemetry, ngữ cảnh span, span trực tiếp, bộ lấy mẫu, bộ xử lý, bộ xuất (noop, stdout, in-memory, file), truyền lan W3C Trace Context và nhà cung cấp ngữ cảnh TracingTracer."
status: partial
status_detail: "Các bộ kiểm thử tuân thủ trên trình thông dịch vượt qua trên tất cả 12 mô-đun con trong core-tests/tracing (stable đối với id, attribute, context, resource, span, sampler, exporter, processor và pipeline; partial đối với propagation, provider và tracer). Các giai đoạn đối tượng giao thức tùy chỉnh, đường dẫn runtime của batch-worker và tương đương AOT mã gốc đầy đủ vẫn ở mức một phần."
locale: "vi"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/vi/docs/stdlib/tracing"
---

# `core.tracing` — Truy vết phân tán {#core-tracing-distributed-tracing}

**Tầng:** Vòng 3 (`runtime`) · **Gắn kết:** `mount core.tracing.*;` hoặc theo từng mô-đun con `mount core.tracing.<submodule>.*;`

`core.tracing` cung cấp hạ tầng truy vết tương thích OpenTelemetry của Verum: định danh 128-bit/64-bit, truyền lan W3C Trace Context, tay cầm `Span` trực tiếp, bộ lấy mẫu theo đầu (head-based), bộ xử lý đồng bộ và theo lô, các bộ xuất tích hợp sẵn (`NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`), và nhà cung cấp sản xuất `TracingTracer` cho `core.context.standard.Tracer`.

Mô-đun tách biệt **API** (các kiểu mà mã đo lường chạm tới: `Span`, `SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`) khỏi **SDK** (đường ống bộ lấy mẫu → bộ xử lý → bộ xuất có thể cấu hình qua `TracerProvider`). Các giai đoạn đường ống điều phối tĩnh thông qua các kiểu liệt kê handle đóng (`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle`, và `TracerHandle`); bốn kiểu đầu mang một biến thể thoát `*Custom` cho phần triển khai giao thức của người dùng (xem [Giới hạn](#current-limitations)), trong khi `TracerHandle` điều phối giữa `ThSdk(Shared<SdkTracer>)` và `ThNoop(NoopTracer)`.

## Chọn thành phần truy vết {#choosing-a-tracing-component}

| Nhu cầu | Sử dụng | Mô-đun |
| --- | --- | --- |
| Tạo span, gắn thuộc tính/sự kiện/liên kết và ghi lại trạng thái trong mã được đo lường | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Điều khiển tỷ lệ lấy mẫu theo đầu (head-based) hoặc kế thừa theo span cha | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Chuyển tiếp các span đã hoàn tất một cách đồng bộ, theo lô hoặc tới nhiều đích | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Xuất span ra stdout, bộ thu trong bộ nhớ phục vụ kiểm thử, tệp, hoặc loại bỏ | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| Truyền lan các header W3C `traceparent`/`tracestate` hoặc bắc cầu `core.context.standard.Tracer` | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Thu thập bộ đếm tổng hợp, đồng hồ đo (gauge) và biểu đồ tần suất độ trễ thay vì truy vết theo từng yêu cầu | [`core.metrics`](./metrics) | Mô-đun đo xa cùng cấp |

## Đối chiếu đặc tả {#spec-alignment}

| Đặc tả | Phạm vi |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, dàn trạng thái, thuộc tính, sự kiện, liên kết |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Đường ống bộ lấy mẫu, bộ xử lý, bộ xuất và `TracerProvider` |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Bộ mã hóa/giải mã header HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Các thuộc tính phạm vi tiến trình (`service.name`, `service.version`, `schema_url`) |

## Bố cục mô-đun {#module-layout}

| Mô-đun con | Bề mặt công khai |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, giao thức `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — các thuộc tính đo xa phạm vi tiến trình |
| `core.tracing.data` | Tầng dữ liệu bất biến & triển khai cốt lõi: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | Giao thức `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | Giao thức `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | Giao thức `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (handle trực tiếp), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Giao thức `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — nhà cung cấp sản xuất bắc cầu `core.context.standard.Tracer` tới `TracerProvider` toàn cục |
| `core.tracing.propagation` | Giao thức `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Không gian tên bao quát `core.tracing.*` tái xuất bề mặt chính này, bao gồm cả `FileExporter` và `TracingTracer`.

## Bắt đầu nhanh {#quick-start}

Xây dựng một `TracerProvider` cục bộ, bắt đầu một `Span` được lấy mẫu kèm các thuộc tính, truyền khứ hồi header `traceparent` chuẩn W3C của nó, đánh dấu trạng thái và tắt đường ống gọn gàng:

```verum
mount core.collections.List;
mount core.time.duration.Duration;
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.SpanContext;
mount core.tracing.data.{SpanKind, SpanLink, SpanStatus};
mount core.tracing.exporter.ExporterHandle;
mount core.tracing.processor.ProcessorHandle;
mount core.tracing.propagation.{extract_traceparent, inject_traceparent};
mount core.tracing.resource.Resource;
mount core.tracing.sampler.always_on;
mount core.tracing.tracer.TracerProvider;

fn main() {
    let provider = TracerProvider.builder()
        .with_resource(Resource.service(&"billing".to_text(), &"1.0".to_text()))
        .with_sampler(always_on())
        .with_processor(ProcessorHandle.simple(ExporterHandle.noop()))
        .build();

    let tracer = provider.tracer(&"billing.api".to_text(), &"1.0".to_text());
    let mut attrs = AttributeSet.new();
    let _ = attrs.set("http.method", AttributeValue.Text("POST"));
    let links: List<SpanLink> = List.new();

    let span = tracer.start_span(
        &"charge_card".to_text(),
        SpanKind.KindServer,
        attrs,
        links,
        &SpanContext.invalid(),
    );
    assert(span.is_recording());

    // W3C traceparent propagation round-trip
    let header = inject_traceparent(&span.context());
    let extracted = extract_traceparent(&header);
    assert(extracted.is_valid());
    assert_eq(extracted.trace_id(), span.context().trace_id());

    span.set_status(SpanStatus.ok());
    span.end();
    assert(!span.is_recording());
    assert(provider.shutdown(Duration.from_secs(1)).is_success());
}
```

## Đường ống {#pipeline}

```mermaid
flowchart LR
    I[Instrumentation] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[(Backend)]
```

Một `TracerProvider` sở hữu một bộ lấy mẫu, một bộ xử lý tùy chọn (phân nhánh qua `CompositeProcessor` khi đăng ký nhiều bộ xử lý), một trình sinh ID và một `Resource` dùng chung. Kết thúc một span qua `Span.end()` sẽ đóng băng nó thành `SpanData` và chuyển tới bộ xử lý đã gắn; hủy bỏ một span mà không gọi `end()` sẽ chủ đích loại bỏ nó.

## Thiết lập {#setup}

```verum
mount core.tracing.tracer.{
    TracerProvider, set_global_tracer_provider, global_tracer_provider, get_tracer,
};
mount core.tracing.resource.Resource;
mount core.tracing.sampler.{always_on, parent_based};
mount core.tracing.processor.ProcessorHandle;
mount core.tracing.exporter.ExporterHandle;
mount core.time.duration.Duration;

let service_name = "weft-edge".to_text();
let scope_name = "edge.handler".to_text();
let version = "1.0".to_text();

set_global_tracer_provider(
    TracerProvider.builder()
        .with_resource(Resource.service(&service_name, &version))
        .with_sampler(parent_based(always_on()))
        .with_processor(ProcessorHandle.simple(ExporterHandle.stdout()))
        .build()
);

let tracer = get_tracer(&scope_name, &version);
// ...
let _ = global_tracer_provider().shutdown(Duration.from_secs(5));
```

Cài đặt một nhà cung cấp một lần lúc khởi động và phân giải một tracer một lần cho mỗi thành phần:

- Cài đặt một nhà cung cấp thay thế vẫn giữ cho nhà cung cấp trước đó và mọi tracer đã cấp phát khả dụng; hãy gọi `shutdown(timeout)` trên nhà cung cấp trước đó trước tiên nếu nó đang giữ các span trong bộ đệm.

### Chọn bộ xuất dữ liệu (exporter) {#choosing-an-exporter}

| Bộ xuất | Hàm tạo tay cầm | Phù hợp nhất cho |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Đo hiệu năng sản xuất hoặc tắt đo từ xa với chi phí phụ trội tối thiểu |
| `StdoutExporter` | `ExporterHandle.stdout()` | Phát triển CLI cục bộ và các bộ thu thập log trong container |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Kiểm thử đơn vị và tích hợp kiểm chứng chính xác `SpanData` được xuất |
| `FileExporter` | `ExporterHandle.file(path)` | Thu vết ngoại tuyến ra tệp JSONL/log cục bộ |
- Trước khi bất kỳ nhà cung cấp nào được cài đặt, `global_tracer_provider()` trả về một nhà cung cấp rỗng (no-op) mới. Một nhà cung cấp không có bộ xử lý tạo ra các tay cầm `NoopTracer` vẫn truyền lan các ngữ cảnh cha hợp lệ.
- `ProcessorHandle.batch(...)` và `ProcessorHandle.batch_with(...)` khởi chạy một worker nền bằng `spawn_detached` và do đó đòi hỏi một runtime bất đồng bộ đang hoạt động. `ProcessorHandle.simple(...)` là đồng bộ.

## Định danh (`core.tracing.id`) {#identifiers-core-tracing-id}

| Kiểu | Số byte | Chữ số hex | Giá trị canh gác không hợp lệ |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | toàn số 0 |
| `SpanId` | 8 | 16 | toàn số 0 |

Cả hai kiểu đều bọc các mảng byte kích thước cố định (`[UInt8; 16]` và `[UInt8; 8]`), khởi tạo qua `from_bytes` hoặc `invalid()`, kiểm tra qua `as_bytes()` và `is_invalid()`, chuyển đổi qua `to_hex()` (chữ thường) và `from_hex(&[Byte]) -> Maybe<Self>` (hex không phân biệt hoa thường, trả về `Maybe.None` khi sai độ dài hoặc chứa byte không phải hex), và triển khai `PartialEq`, `Eq`, `Hash`, `Display` (hex chữ thường chuẩn tắc) và `Debug`.

### Sinh ID {#id-generation}

`generate_trace_id()` và `generate_span_id()` lấy các từ 64-bit từ nội hàm CSPRNG của nền tảng (`@intrinsic("random_u64")`) — cùng nguồn entropy mà UUID RFC 9562 sử dụng — đảm bảo đầu ra khác 0 và phân phối đều trên 63 bit thấp được `TraceIdRatio` sử dụng. Dù vậy, không nên coi trace ID hay span ID như token bảo mật.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` chọn `default_id_generator()` (`DefaultIdGenerator`, ủy quyền cho `generate_trace_id()` / `generate_span_id()` từ CSPRNG nền tảng) hoặc `custom_id_generator(Shared<dyn IdGenerator>)` (chịu giới hạn giai đoạn tùy chỉnh bên dưới).

## `SpanContext`, `TraceFlags`, và `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` là giá trị canh gác toàn 0 "không có cha"; `is_valid()` là `true` khi và chỉ khi cả `trace_id` và `span_id` đều khác 0.
- Các hàm truy cập (`trace_id()`, `span_id()`, `flags()`, `trace_state()`, `is_remote()`, `is_sampled()`) trả về các bản sao thuộc sở hữu.
- `TraceFlags` bọc byte cờ W3C (`new`, `default`, `sampled`, `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` là danh sách nhà cung cấp theo phong cách bất biến chuẩn W3C §3.3 (`empty`, `len`, `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`, `entries()`, `clone()`). `with` chèn các khóa mới/cập nhật lên đầu theo quy tắc W3C và từ chối khóa rỗng hoặc mục vượt quá `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256) hoặc `TRACESTATE_MAX_MEMBERS` (32).

## Thuộc tính và `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` bao phủ tám biến thể giá trị OpenTelemetry: `Text(Text)`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`, `BoolArray(List<Bool>)`, `IntArray(List<Int>)` và `FloatArray(List<Float>)`, với `.kind() -> AttributeKind` (`KText` .. `KFloatArray`) và `Eq` theo giá trị.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`, `get(&key) -> Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`, `clone()`) bảo toàn thứ tự chèn và triển khai `PartialEq` cùng `Eq` (nhạy cảm với thứ tự). `set` thay thế các khóa hiện có tại chỗ và âm thầm bỏ qua lượt chèn khi đạt `ATTRIBUTE_COUNT_LIMIT` (`128`) mục, trả về `false` để mã đo lường không bao giờ làm hỏng một yêu cầu đang được truy vết.

`Resource` gắn các thuộc tính dùng chung phạm vi tiến trình vào mọi span:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Các hàm tạo và phương thức: `Resource.empty()`, `Resource.service(&name, &version)`, `Resource.from_attributes(set)`, `.with_attribute(key, value)`, `.with_schema_url(url)`, `.merge(&other)` (`other` thắng khi xung đột khóa và `schema_url` khác rỗng), `.attributes()`, `.schema_url()`, `.attributes_count()`, `.clone()` và `Eq`.

## Span (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` và `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` cưỡng chế dàn chuyển đổi của OpenTelemetry:

| Trạng thái hiện tại | Yêu cầu `Ok` | Yêu cầu `Error` |
| --- | --- | --- |
| `Unset` | áp dụng | áp dụng |
| `Ok` | bỏ qua | áp dụng |
| `Error` | bỏ qua | bỏ qua (trạng thái cuối) |

### Bắt đầu, biến đổi và kết thúc một span {#starting-mutating-and-ending-a-span}

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.SpanContext;

let parent = SpanContext.invalid();
let mut attrs = AttributeSet.new();
let _ = attrs.set("http.method", AttributeValue.Text("GET"));
let links: List<SpanLink> = List.new();

let span = tracer.start_span(
    &"handle_request".to_text(),
    SpanKind.KindServer,
    attrs,
    links,
    &parent,
);

span.set_attribute("http.status_code", AttributeValue.Int(200));
span.add_event_now("request.validated");
span.add_link(SpanLink.new(parent, AttributeSet.new()));
span.update_name("handle_request GET /orders");
span.record_exception(&"TimeoutError".to_text(), &"upstream timed out".to_text());
span.set_status(SpanStatus.ok());
span.end();
```

Các đảm bảo vòng đời chính:

- Các span bị loại mẫu (`SamplingDecision.Drop`) trả về một `Span` không ghi nhận mang theo `SpanContext` hợp lệ để các header `traceparent` gửi đi bảo toàn tính liên tục của dấu vết.
- `Span.clone()` chia sẻ cùng trạng thái ghi nhận và hoàn tất, đồng thời `Span` triển khai `Display` và `Debug`. `context()` và `is_recording()` là không khóa.
- Các trần được cưỡng chế âm thầm: `ATTRIBUTE_COUNT_LIMIT` (128), `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` và `end_at(instant)` có tính lũy đẳng: lời gọi đầu tiên niêm phong span dưới khóa và nhả khóa trước khi chuyển `SpanData` bất biến tới bộ xử lý. Các biến đổi và lời gọi `end()` sau đó đều không làm gì.
- `SpanData` phơi bày các hàm truy cập trả về giá trị sở hữu cho `name()`, `context()`, `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`, `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`, `links()`, `status()`, `resource()`, `instrumentation_scope()` và `instrumentation_version()`.

## Bộ lấy mẫu (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` có ba biến thể: `Drop` (không ghi nhận, không xuất, ngữ cảnh vẫn truyền lan), `RecordOnly` (ghi nhận cục bộ, không bao giờ xuất) và `RecordAndSample` (ghi nhận và xuất, bật cờ đã lấy mẫu).

| Hàm tạo (`SamplerHandle`) | Quy tắc quyết định |
| --- | --- |
| `always_on()` | `RecordAndSample` vô điều kiện |
| `always_off()` | `Drop` vô điều kiện |
| `trace_id_ratio(r: Float)` | Tất định trên 63 bit thấp của `TraceId`: lấy mẫu khi và chỉ khi `key < r * 2^63` (`r >= 1.0` lấy mẫu tất cả mà không tràn) |
| `parent_based(root)` | Span gốc hỏi `root`; span con theo cờ đã lấy mẫu của span cha (bộ lấy mẫu mặc định của `TracerProvider` là `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | Triển khai `Sampler` của người dùng (xem [Giới hạn](#current-limitations)) |

## Bộ xử lý (`core.tracing.processor`) {#processors-core-tracing-processor}

| Tay cầm (`ProcessorHandle`) | Chế độ | Ghi chú |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Đồng bộ (`SimpleProcessor`) | Xuất từng span đã lấy mẫu thành lô 1 phần tử tại `on_end` |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Worker bất đồng bộ (`BatchProcessor`) | Kênh có giới hạn + tác vụ worker tách rời; loại bỏ khi hàng đợi đầy và tăng `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Phân nhánh (`CompositeProcessor`) | Sao chép `SpanData` tới từng thành phần con (thành phần cuối nhận quyền sở hữu); `force_flush` / `shutdown` kết hợp theo quy tắc lỗi đầu tiên thắng |
| `ProcessorHandle.noop()` | Rỗng (No-op) | Loại bỏ toàn bộ span |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Tùy chỉnh | Triển khai `SpanProcessor` của người dùng (xem [Giới hạn](#current-limitations)) |

`BatchConfig.default()` đặt `max_queue_size = 2048`, `scheduled_delay = 5 s`, `max_export_batch_size = 512` và `export_timeout = 30 s` (các bộ dựng: `with_queue_size`, `with_scheduled_delay`, `with_max_export_batch_size`, `with_export_timeout`). Cả `SimpleProcessor` và `BatchProcessor` đều bỏ qua các span không được lấy mẫu (`RecordOnly`). `force_flush(timeout)` và `shutdown(timeout)` đóng vai trò rào chắn xả cạn với một hạn chót dùng chung xuyên qua khâu xếp hàng đợi và xác nhận từ worker, trả về `QueueFull`, `Timeout` hoặc `ShutDown` khi thất bại.

## Bộ xuất (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` mở rộng `Send + Sync` với `export(&self, spans: &List<SpanData>) -> TraceExportResult`, `force_flush(&self, timeout: Duration) -> TraceExportResult` và `shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Tay cầm (`ExporterHandle`) | Kiểu cụ thể | Hành vi |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Loại bỏ toàn bộ span |
| `ExporterHandle.stdout()` | `StdoutExporter` | Xuất một dòng dễ đọc cho mỗi span ra stdout, tuần tự hóa bằng mutex |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Bộ đệm trên bộ nhớ dùng chung cho kiểm thử (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Nối các dòng span phân tách bằng xuống dòng vào `path` (đọc-nối-ghi theo từng lô; phù hợp cho dung lượng phát triển/kiểm thử; lỗi I/O trả về `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Tùy chỉnh | Triển khai `SpanExporter` của người dùng (xem [Giới hạn](#current-limitations)) |

Định dạng dòng kết xuất được tạo bởi `StdoutExporter`, `InMemoryExporter` và `FileExporter`:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Lỗi đường ống có cấu trúc {#structured-pipeline-errors}

`TraceExportResult` là `Success | Failure(ExportError)` với `is_success()`, `is_failure()`, `clone()`, và `combine(other)` giữ lỗi đầu tiên.

`ExportErrorKind` phân loại các lỗi xuất và triển khai `Display`, `Debug`, `PartialEq`, và `Eq`:

| Biến thể | `Display` | `Debug` | Hàm tạo `retryable` mặc định |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` mang `kind: ExportErrorKind`, `message: Text`, và `retryable: Bool` (truy cập qua `kind()`, `message()`, `is_retryable()`, `clone()`, cùng `ExportError.new(kind, message, retryable)`). `ExportError` triển khai `Display`, `Debug`, `PartialEq`, và `Eq`: cả `Display` lẫn `Debug` đều định dạng thành `export error [<kind>, <retryable|permanent>]: <message>`, và phép bằng nhau so sánh `(kind, message, retryable)` theo cấu trúc.

## Truyền lan W3C Trace Context (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` triển khai `TextMapPropagator` (`inject`, `extract`, `fields`) trên danh sách header HTTP `List<(Text, Text)>`, bổ sung thêm các hàm trợ giúp đơn header `inject_traceparent(&ctx) -> Text` và `extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true khi hợp lệ

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- Định dạng `traceparent`: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>` (chính xác 55 byte, phiên bản `"00"`, hex không phân biệt hoa thường khi trích xuất, từ chối trace/span ID toàn số 0).
- Phân tích `tracestate` cắt khoảng trắng tùy chọn, bỏ qua các mục sai định dạng, giới hạn ở 32 thành viên và bỏ qua các header vượt quá 4096 byte.

## Tích hợp hệ thống ngữ cảnh (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` khai báo `context Tracer`, và `core.tracing.provider.TracingTracer` (được tái xuất thành `core.tracing.TracingTracer`) là nhà cung cấp sản xuất đi kèm bắc cầu điểm nối DI đó tới `TracerProvider` toàn cục:

```verum
mount core.tracing.{
    TracerProvider, set_global_tracer_provider, TracingTracer,
    ProcessorHandle, ExporterHandle, Resource,
};
mount core.context.standard.Tracer;

fn process_order(order_id: Text) using [Tracer] {
    let span = Tracer.start_span("process_order");

    Tracer.add_attribute("order.id", order_id);
    Tracer.add_event("order.validated");
    let _tid: Maybe<Text> = Tracer.current_trace_id();
    Tracer.end_span(span.clone());
}

fn main() {
    set_global_tracer_provider(
        TracerProvider.builder()
            .with_resource(Resource.service(&"order-service".to_text(), &"1.0.0".to_text()))
            .with_processor(ProcessorHandle.simple(ExporterHandle.file("/tmp/orders.trace")))
            .build()
    );

    provide Tracer = TracingTracer.new("order-service", "1.0.0") {
        process_order("ord-42");
    }
}
```

### API `TracingTracer` {#tracingtracer-api}

| Phương thức | Chữ ký | Hành vi |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Phân giải một `TracerHandle` có tên từ nhà cung cấp toàn cục với ngăn xếp span đang mở rỗng |
| `start_span` | `fn(&self, name: Text) -> Span` | Khởi tạo một span tự động nhận span đang mở sâu nhất làm cha (hoặc gốc mới khi ngăn xếp rỗng) và đẩy lên ngăn xếp LIFO có tính khả biến nội tại (interior-mutable) |
| `end_span` | `fn(&self, span: Span)` | Gọi `span.end()` và gỡ bỏ mục sâu nhất trong ngăn xếp khớp với `span.context().span_id()` (kết thúc lệch thứ tự giữ nguyên các span bên trong đang mở) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Đặt một thuộc tính `Text` trên span đang mở sâu nhất |
| `add_event` | `fn(&self, name: Text)` | Thêm một sự kiện có dấu thời gian vào span đang mở sâu nhất |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Trả về trace ID W3C 32 ký tự hex của span đang mở sâu nhất, hoặc `Maybe.None` |

## Giới hạn và ngân sách hiệu năng {#limits-and-performance-budgets}

| Hằng số / Giới hạn | Mô-đun | Giá trị |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 mỗi `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 mỗi `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 mỗi `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Hàng đợi / lô / độ trễ / timeout của `BatchConfig.default()` | `processor` | 2048 / 512 / 5 s / 30 s |

Mọi giới hạn đều âm thầm bỏ qua phần vượt ngưỡng mà không ném lỗi hay chặn yêu cầu đang truy vết. Trên đường dẫn nóng, các span không ghi nhận hoặc đã kết thúc đoản mạch với một phép kiểm tra `Bool` và một lệnh nạp nguyên tử; các phép biến đổi có ghi nhận chiếm mutex theo span và thực hiện sao chép khi ghi (copy-on-write) bị chặn bởi các giới hạn trên; việc điều phối tay cầm biên dịch thành phép khớp mẫu biến thể trực tiếp.

## Giới hạn {#current-limitations}

1. **Chưa thể gọi các giai đoạn đường ống tùy chỉnh (`*Custom`).** Điều phối đối tượng giao thức (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) chưa vận hành trong trình thông dịch VBC: khởi tạo và cấu hình một giai đoạn tùy chỉnh thành công, nhưng việc gọi nó sẽ hoảng loạn. Hãy sử dụng các tay cầm đóng sẵn trong cây mã nguồn cho đến khi điều phối đối tượng giao thức hoàn thiện.
2. **`SpanProcessor.on_start` nhận `&SpanContext`, không nhận `Span` trực tiếp.** Bộ xử lý có thể quan sát thời điểm span bắt đầu nhưng không thể biến đổi thuộc tính của span tại chỗ trong `on_start`.
3. **Các bộ xuất tích hợp sẵn gồm `noop`, `stdout`, `in_memory` và `file`.** Các bộ xuất giao thức dây (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) nằm ngoài cây mã nguồn sau `SpanExporter` và kế thừa giới hạn 1. `FileExporter` dùng thao tác đọc-nối-ghi theo từng lô và dành cho dung lượng phát triển/kiểm thử hơn là các luồng sản xuất thông lượng cao.
4. **Chỉ định cha tường minh trên `TracerHandle.start_span`.** Các lời gọi `TracerHandle.start_span` trực tiếp đòi hỏi một `&SpanContext` cha tường minh; để tự động gán cha LIFO theo span hiện tại trong một tác vụ, hãy dùng `TracingTracer` thông qua ngữ cảnh DI `Tracer`.
5. **Tương đương AOT mã gốc và độ bao phủ batch-worker ở mức một phần.** Các bộ kiểm thử định danh, ngữ cảnh, span và bộ lấy mẫu đạt dưới AOT; độ tương đương mã gốc đầy đủ và độ bao phủ batch-worker bất đồng bộ vẫn ở mức một phần.

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Đường ống phân phối đầu-cuối | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## Xem thêm {#see-also}

- [`core.metrics`](/vi/docs/stdlib/metrics) — đo lường tổng hợp bổ sung cho truy vết theo từng sự kiện.
- [`core.context`](/vi/docs/stdlib/context) — hệ thống tiêm phụ thuộc chứa điểm nối ngữ cảnh `Tracer`.
- [`core.net`](/vi/docs/stdlib/net) — ngăn xếp mạng nơi các header W3C Trace Context lan truyền qua các dịch vụ.
