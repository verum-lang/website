---
title: "core.tracing — truy vết phân tán (tương thích OpenTelemetry)"
description: "Định danh, ngữ cảnh span, span, bộ lấy mẫu, bộ xử lý, bộ xuất và truyền lan W3C Trace Context — nền tảng đo lường cho các framework và driver Verum."
status: partial
locale: "vi"
canonicalId: "stdlib/tracing"
canonicalSha256: "8216ada8e674812d"
slug: "/vi/docs/stdlib/tracing"
---

# `core.tracing` — Truy vết phân tán {#core-tracing-distributed-tracing}

Các nguyên thủy truy vết tương thích OpenTelemetry. `core.tracing` cung
cấp định danh, ngữ cảnh span, span, bộ lấy mẫu, bộ xử lý, bộ xuất và
định dạng truyền tải W3C Trace Context. Mô-đun được thiết kế làm nền
tảng truy vết duy nhất cho toàn bộ nền tảng: middleware máy chủ (Weft),
driver cơ sở dữ liệu và các tầng RPC đều được kỳ vọng đo lường trên bề
mặt này để các span từ mọi tầng nối liền thành một vết (trace) thống
nhất.

Mô-đun tuân theo sự phân tách của OpenTelemetry giữa một **API** (các
kiểu mà mã đo lường chạm tới: `Span`, `SpanContext`, các thuộc tính) và
một **SDK** (đường ống có thể cấu hình: bộ lấy mẫu → bộ xử lý → bộ xuất,
được kết nối qua `TracerProvider`).

Các giai đoạn đường ống được chọn thông qua **các kiểu liệt kê handle**
— `SamplerHandle`, `ProcessorHandle`, `ExporterHandle`,
`IdGeneratorHandle`, `TracerHandle` — các kiểu biến thể đóng bao phủ
mọi cài đặt có sẵn trong cây mã nguồn, mỗi kiểu có một biến thể
`…Custom` mang theo cài đặt của người dùng cho giao thức công khai
tương ứng (`Sampler`, `SpanProcessor`, `SpanExporter`, `IdGenerator`).
Các handle điều phối tĩnh; các biến thể `…Custom` là khớp nối tương
thích về sau cho điều phối đối tượng giao thức (xem
[Hạn chế hiện tại](#current-limitations)).

## Mức độ tương thích đặc tả {#spec-alignment}

| Đặc tả | Phạm vi |
|--------|---------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, trạng thái, thuộc tính, sự kiện, liên kết |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Đường ống bộ lấy mẫu / bộ xử lý / bộ xuất |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Mã hóa header HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Thuộc tính toàn tiến trình (`service.name`, `service.version`) |

## Bố cục mô-đun {#module-layout}

| Mô-đun con | Bề mặt công khai |
|------------|------------------|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, giao thức `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — các thuộc tính toàn tiến trình |
| `core.tracing.data` | Tầng dữ liệu đóng băng: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | giao thức `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, các hàm nhà máy (factory) |
| `core.tracing.exporter` | giao thức `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | giao thức `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (handle sống), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | giao thức `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | giao thức `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Không gian tên phẳng `core.tracing.*` tái xuất toàn bộ bề mặt này; các
đường dẫn mô-đun con ở trên là dạng chuẩn tắc được dùng trên trang này.

## Đường ống xử lý {#pipeline}

```mermaid
flowchart LR
    I["Đo lường"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[(Backend)]
```

SDK tách biệt *quyết định* (bộ lấy mẫu), *vòng đời* (bộ xử lý) và
*vận chuyển* (bộ xuất) để từng thành phần có thể hoán đổi độc lập. Một
`TracerProvider` sở hữu một bộ lấy mẫu, một danh sách bộ xử lý (phát tán
qua bộ tổng hợp khi có nhiều hơn một), một bộ sinh định danh và một
`Resource`; mọi tracer mà nó cấp ra đều dùng chung các thành phần đó.
`Span.end()` đóng băng span thành một `SpanData` và chuyển nó tới bộ
xử lý đi kèm — kết thúc span là thao tác khiến nó có thể được xuất;
đánh rơi (drop) một span mà không gọi `end()` sẽ làm mất nó theo đúng
thiết kế.

## Thiết lập {#setup}

```verum
mount core.tracing.tracer.{TracerProvider, set_global_tracer_provider, global_tracer_provider, get_tracer};
mount core.tracing.resource.{Resource};
mount core.tracing.sampler.{always_on, parent_based};
mount core.tracing.processor.{ProcessorHandle};
mount core.tracing.exporter.{ExporterHandle};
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

```

Cài đặt provider một lần lúc khởi động và phân giải một tracer cho từng
thành phần. Khi thoát có trật tự, hãy truyền thời gian chờ (timeout) vào
`global_tracer_provider().shutdown(timeout)`. Sổ đăng ký toàn cục giữ
một handle dùng chung tới provider đã cài đặt. Các lần gọi lặp lại tới
`global_tracer_provider()` trả về các handle tới cùng một provider. Mỗi
lần gọi `get_tracer(name, version)` tạo một tracer cho phạm vi và phiên
bản đó, sử dụng provider được chọn dưới mutex.

* Việc cài đặt một provider thay thế vẫn giữ cho provider trước đó cùng
  các tracer của nó sử dụng được đối với những bên gọi còn giữ chúng.
  Để xả các span đang đệm, hãy gọi `shutdown` trên provider trước đó.
* Trước khi cài đặt, `global_tracer_provider()` trả về một provider
  no-op mới. Một provider có danh sách bộ xử lý rỗng sẽ tạo các tracer
  no-op lan truyền ngữ cảnh cha. Một bộ xử lý được cấu hình sẽ chọn
  tracer SDK.
* `ProcessorHandle.batch(...)` khởi tạo worker của nó bằng
  `spawn_detached`, do đó xuất theo lô đòi hỏi runtime bất đồng bộ.
  `ProcessorHandle.simple(...)` hoàn toàn đồng bộ.

## Định danh {#identifiers}

| Kiểu | Số byte | Chữ số hex | Giá trị mốc không hợp lệ |
|------|---------|------------|--------------------------|
| `TraceId` | 16 | 32 | toàn số 0 |
| `SpanId`  |  8 | 16 | toàn số 0 |

Cả hai định danh đều là mảng byte kích thước cố định thuần túy
(`bytes: [UInt8; 16]` / `[UInt8; 8]`), được tạo bằng `from_bytes`,
kiểm tra nội dung bằng `as_bytes()`, kiểm tra tính hợp lệ bằng
`is_invalid()`, và so sánh bằng các cài đặt giao thức `Eq` / `Hash` /
`Display` (`Display` hiển thị chuỗi hex chữ thường chuẩn tắc).

Bộ mã hóa/giải mã hex:

* `to_hex()` tạo ra dạng chữ thường chuẩn tắc (32 / 16 ký tự) dùng bởi
  header `traceparent`.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` chấp nhận chữ số hoa
  hoặc thường và trả về `Maybe.None` khi sai độ dài hoặc gặp bất kỳ byte
  nào không phải hex.

Sinh định danh — `generate_trace_id()` / `generate_span_id()`:

* Các định danh rút các từ 64-bit từ nội tại CSPRNG của nền tảng — cùng
  nguồn mà UUID RFC 9562 sử dụng — nên chúng thực sự ngẫu nhiên, đáp ứng
  kỳ vọng ngẫu nhiên của W3C Trace Context Level 2 và phân bố đều trên
  các bit thấp mà `TraceIdRatio` dựa vào.
* Dù vậy, tuyệt đối không coi trace id hay span id là token bảo mật.
  Các hệ thống triển khai cần sơ đồ khác (định dạng X-Ray, luồng kiểm
  thử có seed) có thể cài đặt một bộ sinh tùy chỉnh:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` chọn nguồn:
`default_id_generator()` (luồng SplitMix64) hoặc
`custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
(xem ghi chú về giai đoạn tùy chỉnh tại
[Hạn chế hiện tại](#current-limitations)).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` là danh tính an toàn cho lan truyền của một span:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — giá trị mốc "không có cha" (các id toàn số 0).
* `is_valid()` — đúng khi và chỉ khi cả hai id đều khác 0.
* `is_remote()` — đúng khi ngữ cảnh được trích xuất từ header đến
  thay vì tạo trong tiến trình.
* `is_sampled()` — viết tắt cho `flags.is_sampled()`.
* `clone()` sao chép các id và cờ, đồng thời sao chép sâu các mục
  `trace_state` (rất rẻ trong trường hợp rỗng phổ biến).

`TraceFlags` bọc byte cờ W3C đơn lẻ: bit 0 là *sampled*, các bit 1–7
được dự phòng. `with_sampled(Bool)` trả về một bản sao đã cập nhật;
`to_byte()` cấp dữ liệu cho bộ mã hóa header.

`TraceState` là danh sách nhà cung cấp theo W3C §3.3 — các mục
`key=value` có thứ tự với các giới hạn đặc tả được thực thi ngay lúc
thay đổi:

| Giới hạn | Giá trị |
|----------|---------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` theo phong cách bất biến: `with(key, value)` trả về một
trạng thái mới với phần tử được **chèn vào đầu** (bên sửa đổi mới nhất
đứng đầu, theo W3C), thay thế bất kỳ phần tử nào trước đó có cùng khóa.
Khóa/giá trị quá cỡ hoặc danh sách đầy sẽ giữ nguyên trạng thái.
`get(&key)` trả về kết quả khớp đầu tiên.

## Thuộc tính {#attributes}

`AttributeValue` bao phủ các dạng giá trị OpenTelemetry — bốn kiểu vô
hướng cộng với bốn mảng đồng nhất:

```verum
public type AttributeValue is
    | Text(Text)
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | TextArray(List<Text>)
    | BoolArray(List<Bool>)
    | IntArray(List<Int>)
    | FloatArray(List<Float>);
```

`kind()` trả về thẻ `AttributeKind` tương ứng (`KText`, `KBool`, …)
cho các bộ xuất cần điều phối theo dạng mà không cần phá cấu trúc.
`AttributeValue` và `AttributeSet` cài đặt `Eq` (nhạy cảm với thứ tự đối
với tập hợp — thứ tự chèn là một phần trong hợp đồng của nó).

`AttributeSet` là bộ sưu tập khóa/giá trị giữ nguyên thứ tự chèn:

* `set(key, value) -> Bool` thay thế tại chỗ nếu khóa đã tồn tại, ngược
  lại nối vào cuối. Hàm trả về `false` — và **âm thầm bỏ qua** lần
  chèn — một khi đã đạt ngưỡng `ATTRIBUTE_COUNT_LIMIT` (128) mục:
  truy vết không bao giờ làm hỏng một yêu cầu chỉ vì mã đo lường đặt
  kích thước tập thuộc tính sai. Giá trị trả về dùng cho những bên gọi
  theo dõi số lần bị loại bỏ.
* `get(&key)` là phép quét tuyến tính tìm khớp đầu tiên — quy mô dự
  kiến là ngân sách thuộc tính mỗi span của OTel, không phải một map
  đa dụng.
* `entries()` phơi bày các cặp `(Text, AttributeValue)` theo đúng thứ tự
  cho các bộ xuất.

## `Resource` {#resource}

Một `Resource` định danh thực thể tạo ra dữ liệu đo lường từ xa
(telemetry) và được đính kèm (dùng chung, không sao chép) vào mọi span
mà các tracer của provider khởi tạo.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — cặp `service.name` +
  `service.version` phổ biến.
* `Resource.empty()`, `Resource.from_attributes(set)` — các dạng tường
  minh.
* `merge(&other)` — trả về một tài nguyên đã hợp nhất trong đó các thuộc
  tính của `other` thắng khi trùng khóa và `schema_url` của `other` được
  ưu tiên khi có mặt (theo quy tắc hợp nhất OTel SDK).
* `Eq` so sánh các tập thuộc tính theo giá trị (cả khóa VÀ giá trị, theo
  thứ tự chèn) cộng với `schema_url`.

## Span {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // mặc định — không có vai trò cụ thể
    | KindClient     // yêu cầu gửi đi
    | KindServer     // yêu cầu đến
    | KindProducer   // phát thông điệp để chuyển phát bất đồng bộ
    | KindConsumer;  // nhận thông điệp từ chuyển phát bất đồng bộ
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Các hàm tạo: `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. Hãy giữ `Unset` trừ khi kết quả đầu ra
được biết chắc chắn — nếu không các backend sẽ tự suy diễn trạng thái
từ ngữ nghĩa giao thức. `set_status` thực thi dàn chuyển trạng thái OTel:

| Hiện tại | Yêu cầu `Ok` | Yêu cầu `Error` |
|----------|--------------|-----------------|
| `Unset` | được áp dụng | được áp dụng |
| `Ok`    | bị bỏ qua | được áp dụng |
| `Error` | bị bỏ qua | bị bỏ qua (chung cuộc) |

### Khởi tạo một span {#starting-a-span}

`start_span` nhận đầy đủ tập đối số — tên, loại (kind), thuộc tính
ban đầu, liên kết và ngữ cảnh cha tường minh. Không có tham số mặc
định; hãy truyền giá trị rỗng một cách tường minh:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // hoặc trích xuất từ header đến
let mut attrs = AttributeSet.new();
let _ = attrs.set("http.method".into(), AttributeValue.Text("GET".into()));
let links: List<SpanLink> = List.new();

let span = tracer.start_span(
    &"handle_request".into(),
    SpanKind.KindServer,
    attrs,
    links,
    &parent,
);
```

Đối với một span có ghi nhận, tracer SDK thực hiện:

1. kế thừa `TraceId` của cha khi cha hợp lệ, ngược lại sinh một mã mới;
2. sinh một `SpanId` mới;
3. tham vấn bộ lấy mẫu;
4. bật cờ *sampled* khi và chỉ khi quyết định là `RecordAndSample` và
   nhận `TraceState` do bộ lấy mẫu trả về;
5. khi quyết định là `Drop`, trả về một **span không ghi nhận nhưng vẫn
   mang ngữ cảnh hợp lệ** — tính liên tục của `traceparent` vẫn được
   duy trì qua các chặng không lấy mẫu;
6. ghi lại `parent_span_id` khi cha hợp lệ;
7. ghi nhận cả thời điểm bắt đầu đơn điệu lẫn thời gian đồng hồ tường
   bắt đầu (mốc neo xuất dữ liệu);
8. đóng dấu `Resource` dùng chung và phạm vi/phiên bản đo lường của
   tracer;
9. gọi `on_start(&context, parent)` trên các bộ xử lý của provider.

### Thay đổi trạng thái span đang hoạt động {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // kèm thuộc tính
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Ngữ nghĩa đồng thời và vòng đời:

* `Span.clone()` trả về một handle khác tới cùng bản ghi. Mỗi handle mang
  ngữ cảnh bất biến phục vụ lan truyền. Việc định dạng một span đang ghi
  nhận sẽ khóa nhanh trạng thái của nó để đọc tên hiện tại.
* Mọi handle đều quan sát được việc đổi tên và hoàn tất. Kết thúc một
  span sẽ niêm phong dữ liệu dưới khóa của nó. Các nỗ lực ghi thêm thuộc
  tính, tên và sự kiện sau đó đều không có tác dụng.
* `is_recording()` không dùng khóa (lock-free).
* Giới hạn mỗi span: `SPAN_EVENT_LIMIT` = 128 sự kiện,
  `SPAN_LINK_LIMIT` = 128 liên kết, giới hạn thuộc tính lấy từ
  `ATTRIBUTE_COUNT_LIMIT`. Các phần bổ sung vượt ngưỡng bị bỏ qua âm thầm.
* `record_exception(type, message)` phát một sự kiện `"exception"` với
  các thuộc tính `exception.type` và `exception.message`.
* `span.context()` trả về một bản sao của `SpanContext` tại bất kỳ thời
  điểm nào trong vòng đời span mà không cần khóa.

### Kết thúc một span {#ending-a-span}

```verum
span.end();                    // đóng băng ngay + chuyển tới bộ xử lý
span.end_at(explicit_instant); // phát lại / kiểm thử
```

`end()` ghi lại thời điểm hiện tại. `end_at(instant)` dùng thời điểm
được cung cấp. Lần gọi đầu tiên từ bất kỳ handle nào sẽ niêm phong span
và giải phóng khóa của nó trước khi chuyển `SpanData` bất biến sang cho
bộ xử lý. Các lần gọi tiếp theo trả về ngay lập tức, kể cả khi gọi qua
một bản sao (`clone`). Tên cuối cùng vẫn khả dụng để định dạng.

`SpanData` là dạng được xuất: tên, ngữ cảnh, `parent_span_id`, loại,
thời điểm bắt đầu/kết thúc đơn điệu (`duration()` được suy ra từ đây),
các mốc đồng hồ tường `start_system_time()` / `end_system_time()`, thuộc
tính, sự kiện, liên kết, trạng thái cuối cùng, `Resource` dùng chung và
phạm vi/phiên bản đo lường. Bộ xử lý và bộ xuất chỉ tiêu thụ `SpanData`.

## Bộ lấy mẫu (Sampler) {#samplers}

Lấy mẫu đầu luồng (head-based sampling) quyết định tại thời điểm
`start_span` xem span có được ghi nhận và có được xuất hay không.

```verum
public type SamplingDecision is
    | Drop             // không ghi nhận, không xuất (ngữ cảnh vẫn lan truyền)
    | RecordOnly       // ghi nhận để kiểm tra cục bộ, không bao giờ xuất
    | RecordAndSample; // ghi nhận VÀ xuất (bật cờ sampled)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // được nhận bởi ngữ cảnh của span mới
};
```

`SamplerHandle` chọn bộ lấy mẫu; các hàm nhà máy tạo ra những bộ chuẩn:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Handle | Quy tắc quyết định |
|--------|--------------------|
| `always_on()` | Luôn `RecordAndSample` |
| `always_off()` | Luôn `Drop` |
| `trace_id_ratio(r)` | Tất định theo trace id: được lấy mẫu khi và chỉ khi 63 bit thấp của id quy đổi nhỏ hơn `r · 2^63`; các trace id giống hệt nhau luôn đồng thuận, và `r = 1.0` là chính xác (không có trường hợp góc tràn số) |
| `parent_based(root)` | Span gốc tham vấn `root`; span con tuân theo cờ sampled của cha (cách nối mặc định của OTel: cha có lấy mẫu → bật, không lấy mẫu → tắt) |
| `custom_sampler(shared_dyn)` | Cài đặt `Sampler` của người dùng — xem ghi chú về giai đoạn tùy chỉnh |

Mặc định của builder, khi không gọi `with_sampler`, là
`parent_based(always_on())` — đi theo cha, lấy mẫu toàn bộ các gốc
cục bộ.

Hợp đồng của giao thức `Sampler` là **thuần túy**: `should_sample` phải
không có tác dụng phụ, vì nó chạy nội tuyến trên bất kỳ luồng nào khởi
tạo span. `TraceIdRatio` dựa vào 8 byte THẤP của trace id (che mặt nạ
còn 63 bit) theo hướng dẫn xác suất nhất quán của OTel — đúng là những
byte mà W3C Trace Context Level 2 chỉ định là ngẫu nhiên, và cũng là các
byte mà bộ sinh id mặc định ngẫu nhiên hóa.

## Bộ xử lý (Processor) {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` chọn giai đoạn xử lý:

| Handle | Chế độ | Khi nào sử dụng |
|--------|--------|-----------------|
| `ProcessorHandle.simple(exporter)` | Đồng bộ — `on_end` xuất từng span được lấy mẫu dưới dạng một lô đơn | Phát triển, kiểm thử, công cụ lưu lượng thấp |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Kênh có chặn + tác vụ worker tách rời | Khối lượng công việc sản xuất (production) |
| `ProcessorHandle.composite(children)` | Phát tán; mỗi nhánh con nhận một bản sao `SpanData` riêng; kết quả tổng hợp theo quy tắc lỗi đầu tiên thắng | Nhiều đích xuất |
| `ProcessorHandle.noop()` | Hủy bỏ mọi thứ | Mặc định cấu trúc |
| `ProcessorHandle.custom(shared_dyn)` | Cài đặt `SpanProcessor` của người dùng — xem ghi chú về giai đoạn tùy chỉnh | — |

Bộ xuất chỉ nhận các span **được lấy mẫu**: cả `simple` lẫn `batch` đều
bỏ qua các span không lấy mẫu (`RecordOnly`) trong `on_end`, đúng theo
hợp đồng OTel SDK.

Cấu hình `BatchProcessor`:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // dung lượng kênh có chặn; mặc định 2048
    scheduled_delay: Duration,     // chu kỳ xả đệm; mặc định 5 s
    max_export_batch_size: Int,    // ngưỡng xuất; mặc định 512
    export_timeout: Duration,      // hạn chót trao cho lệnh xả/tắt của bộ xuất; mặc định 30 s
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` đưa một span được lấy mẫu vào hàng đợi mà không chặn bên gọi.
Hàng đợi đầy sẽ tăng bộ đếm `BatchProcessor.dropped_spans()`. Tác vụ nền
xuất khi đạt `max_export_batch_size` hoặc khi `scheduled_delay` hết hạn.
Nó giữ một bên nhận duy nhất trong suốt vòng đời của bộ xử lý.

`force_flush(timeout)` và `shutdown(timeout)` đưa yêu cầu vào hàng đợi
và chờ bộ xuất xác nhận. Luồng gọi có thể thúc đẩy bộ xử lý này tiến
triển trong khi chờ. Cả hai thao tác dùng chung một hạn chót xuyên suốt
từ lúc đưa vào hàng đợi tới lúc xác nhận. Hàng đợi đầy tại hạn chót đó
trả về `QueueFull`, yêu cầu không được phản hồi trả về `Timeout`, và bộ
xử lý đã đóng trả về `ShutDown`.

## Bộ xuất (Exporter) {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` chọn đích xuất:

| Handle | Hành vi |
|--------|---------|
| `ExporterHandle.noop()` | Hủy bỏ mọi thứ |
| `ExporterHandle.stdout()` | Một dòng dễ đọc cho người trên mỗi span; một mutex tuần tự hóa các lô đồng thời |
| `ExporterHandle.in_memory(exp)` | Các bản sao dùng chung một bộ đệm đầu ra. `lines_len()` đếm số mục và `take_text()` rút cạn chúng. |
| `ExporterHandle.custom(shared_dyn)` | Cài đặt `SpanExporter` của người dùng — xem ghi chú về giai đoạn tùy chỉnh |

Định dạng dòng của `ExporterHandle.stdout()`:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

Các lệnh xuất sau khi `shutdown` đều thất bại với
`ExportErrorKind.ShutDown`. Các bộ xuất giao thức truyền tải (OTLP/gRPC,
OTLP/HTTP, Jaeger, Zipkin, định dạng của nhà cung cấp) được đặt ngoài cây
mã nguồn theo thiết kế: chúng nằm trong các cog riêng biệt và cài đặt
giao thức ba phương thức thay vì đi kèm bên trong `core.tracing`.

### Lỗi đường ống có cấu trúc {#structured-pipeline-errors}

Mỗi giai đoạn báo cáo thông qua `TraceExportResult`:

```verum
public type TraceExportResult is Success | Failure(ExportError);

public type ExportErrorKind is
    Timeout | Transport | Serialization | QueueFull | ShutDown | Internal;

public type ExportError is {
    kind: ExportErrorKind,
    message: Text,
    retryable: Bool,
};
```

Các hàm tạo ghim chặt hợp đồng khả năng thử lại (`timeout` / `transport` /
`queue_full` là có thể thử lại; `serialization` / `shut_down` / `internal`
là lỗi vĩnh viễn). `TraceExportResult.combine(other)` tổng hợp kết quả
đa giai đoạn theo quy tắc lỗi đầu tiên thắng — `force_flush` / `shutdown`
của provider và bộ xử lý tổng hợp đều dùng phương thức này.

## Lan truyền W3C Trace Context {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` là cài đặt chuẩn tắc trên cặp header
`traceparent` / `tracestate`:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Phía máy chủ — header đến → SpanContext cha
let parent = prop.extract(&request_headers);   // is_remote == true

// Phía máy khách — header gửi đi
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Định dạng header:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Ngữ nghĩa bộ mã hóa/giải mã:

* **Inject** không ghi gì đối với ngữ cảnh không hợp lệ; `tracestate`
  chỉ được phát ra khi không rỗng.
* **Extract** khớp tên header không phân biệt hoa thường theo ASCII, phân
  tích cú pháp nghiêm ngặt (chính xác 55 byte, phiên bản đúng nguyên
  văn `"00"`, dấu gạch ngang ở các vị trí cố định, chữ số hex không phân
  biệt hoa thường), từ chối trace id hoặc span id toàn số 0 theo quy định
  W3C, và trả về `SpanContext.invalid()` khi có bất kỳ sai lệch định dạng
  nào — bên gọi chỉ cần rẽ nhánh trên `is_valid()`. Các ngữ cảnh được
  trích xuất đều được đánh dấu `is_remote = true`.
* **Phân tích `tracestate`** cắt bỏ khoảng trắng tùy chọn xung quanh mỗi
  phần tử, bỏ qua các phần tử sai định dạng thay vì làm hỏng cả header,
  chặn cứng số phần tử được chấp nhận ở mức 32, và bỏ qua hoàn toàn các
  header dài quá 4096 byte, để một nguồn ngược dòng độc hại không thể lén
  đưa vào lượng trạng thái không giới hạn.

Các hàm tiện ích cho một header đơn lẻ, hữu ích ở các ranh giới không
dùng đến bản đồ header đầy đủ:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // "" khi ctx không hợp lệ
let ctx2 = extract_traceparent(&value);       // ngữ cảnh không hợp lệ nếu phân tích thất bại
```

## Tích hợp với hệ thống ngữ cảnh {#context-system-integration}

`core.context.standard` khai báo một **ngữ cảnh** `Tracer` — khớp nối
tiêm phụ thuộc cho mã muốn truy vết mà không cần nêu tên một tracer cụ
thể:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

Kiểu `Span` của ngữ cảnh này **chính là** `core.tracing.span.Span` —
không có định nghĩa song song nào. Các bài kiểm thử cung cấp một mock;
môi trường sản xuất cài đặt một provider ủy quyền về
`core.tracing.get_tracer(...)`. Không có provider sản xuất dựng sẵn nào
nối ngữ cảnh tới `TracerProvider` toàn cục đi kèm trong `core.tracing`,
vì vậy các ứng dụng tự kết nối phép ủy quyền đó trực tiếp. Xem
[`stdlib/context`](/vi/docs/stdlib/context) để biết chi tiết về chính
hệ thống ngữ cảnh.

## Tham chiếu giới hạn {#limits-reference}

| Hằng số | Mô-đun | Giá trị |
|---------|--------|---------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 mỗi `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Hàng đợi lô / kích thước lô / độ trễ / thời gian chờ xuất | `processor` | 2048 / 512 / 5 s / 30 s (mặc định) |

Mọi cơ chế thực thi giới hạn đều là *bỏ qua âm thầm* — mã đo lường
không bao giờ ném lỗi, không bao giờ chặn và không bao giờ làm hỏng
yêu cầu đang được truy vết. Các chỉ báo quan sát được duy nhất là giá
trị trả về `Bool` của `AttributeSet.set` và `BatchProcessor.dropped_spans()`.

## Ghi chú về hiệu năng {#performance-notes}

Ngân sách thiết kế cho đường dẫn nóng:

| Thao tác | Mô hình chi phí |
|----------|-----------------|
| `generate_trace_id` / `generate_span_id` | hai / một lần rút từ CSPRNG qua nội tại nền tảng |
| Thao tác sửa đổi trên span không ghi nhận / đã kết thúc | một kiểm tra Bool + một lệnh nạp nguyên tử nới lỏng (relaxed atomic load), trả về ngay — không khóa |
| Thao tác sửa đổi trên span đang ghi nhận | chiếm mutex + cập nhật trạng thái sao-chép-khi-ghi (bị chặn bởi các giới hạn mỗi span) |
| `tracer.start_span` | một cấp phát `SpanInner` + một `Shared<Mutex<…>>` + khớp bộ lấy mẫu nội tuyến + một lần đọc đồng hồ tường |
| `on_end` theo lô | một lệnh `try_send` duy nhất trên kênh có chặn |
| Điều phối handle (bộ lấy mẫu / bộ xử lý / bộ xuất) | một phép khớp biến thể — không tra cứu động |
| `W3CTraceContext.inject` | mã hóa hex độ rộng cố định vào hai chuỗi header |
| `SpanContext.clone()` | sao chép các id + cờ; sao chép sâu các mục trace-state (thường là 0) |

## Hạn chế hiện tại {#current-limitations}

1. **Không thể gọi các giai đoạn đường ống tùy chỉnh (`…Custom`).**
   Điều phối đối tượng giao thức (`Shared<dyn Sampler>` và các kiểu
   tương tự) chưa được cài đặt trong trình thông dịch VBC: việc khởi
   tạo và cấu hình một giai đoạn tùy chỉnh hoạt động bình thường, nhưng
   lần gọi đầu tiên vào nó sẽ gây panic. Các biến thể handle thế giới
   đóng bao phủ mọi giai đoạn có sẵn trong cây mã nguồn; các bộ lấy
   mẫu, bộ xử lý và bộ xuất của bên thứ ba đòi hỏi điều phối đối tượng
   giao thức trước khi có thể chạy.
2. **`SpanProcessor.on_start` nhận ngữ cảnh của span, không phải `Span`
   đang sống** — các bộ xử lý tùy chỉnh có thể quan sát thời điểm bắt
   đầu span nhưng không thể làm giàu thêm thông tin cho span tại chỗ.
3. **Các bộ xuất có sẵn trong cây mã nguồn là `noop`, `stdout` và
   `in_memory`.** OTLP và các bộ xuất của nhà cung cấp là các cog tách
   biệt đứng sau giao thức `SpanExporter` và kế thừa hạn chế 1.
4. **Không có cơ chế lan truyền "span hiện tại" trong cùng tiến trình.**
   Quan hệ cha-con là tường minh — hãy truyền `SpanContext` cha vào
   `start_span`; lan truyền liên tiến trình qua header W3C được hỗ trợ
   đầy đủ.
5. **Ngữ cảnh DI `Tracer` chưa có provider sản xuất dựng sẵn** — các
   ứng dụng tự nối cầu tới `get_tracer` trực tiếp.
6. **Hành vi thời gian chạy của worker theo lô và một phần tầng AOT có
   độ phủ tuân thủ một phần.** Các bộ kiểm thử định danh, ngữ cảnh, span
   và bộ lấy mẫu đạt chuẩn dưới AOT; các bộ còn lại vẫn ở mức một phần.

## Xem thêm {#see-also}

- [`stdlib/metrics`](/vi/docs/stdlib/metrics) — đo lường tổng hợp; bổ
  sung cho các vết theo từng sự kiện.
- [`stdlib/context`](/vi/docs/stdlib/context) — hệ thống ngữ cảnh chứa
  khớp nối DI `Tracer`.
- [`stdlib/net/weft`](/vi/docs/stdlib/net/weft/overview) — tầng
  middleware phía máy chủ mà mô-đun này được thiết kế để đo lường.
