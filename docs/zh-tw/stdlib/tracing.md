---
sidebar_position: 44
title: "core.tracing — 分散式追蹤（相容於 OpenTelemetry）"
description: "相容於 OpenTelemetry 的識別碼、span 上下文、作用中 span、取樣器、處理器、匯出器（noop、stdout、記憶體內、檔案）、W3C Trace Context 傳播，以及 TracingTracer 上下文提供者。"
status: partial
status_detail: "core-tests/tracing 中全部 12 個子模組的直譯器一致性測試套件均已通過（id、attribute、context、resource、span、sampler、exporter、processor 與 pipeline 為 stable；propagation、provider 與 tracer 為 partial）。自訂協定物件階段、批次背景工作執行期路徑與完整原生 AOT 對等性仍為部分涵蓋。"
locale: "zh-tw"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/zh-tw/docs/stdlib/tracing"
---

# `core.tracing` — 分散式追蹤 {#core-tracing-distributed-tracing}

**層級：** Ring 3（`runtime`） · **掛載：** `mount core.tracing.*;` 或逐子模組 `mount core.tracing.<submodule>.*;`

`core.tracing` 提供 Verum 相容於 OpenTelemetry 的追蹤基礎設施：128 位元／64 位元識別碼、W3C Trace Context 傳播、作用中 `Span` 控制代碼、頭部取樣器（head-based samplers）、同步與批次處理器、內建匯出器（`NoopExporter`、`StdoutExporter`、`InMemoryExporter`、`FileExporter`），以及用於 `core.context.standard.Tracer` 的正式環境 `TracingTracer` 提供者。

此模組將 **API**（儀表化程式碼接觸的型別：`Span`、`SpanContext`、`AttributeSet`、`AttributeValue`、`SpanKind`、`SpanStatus`）與 **SDK**（透過 `TracerProvider` 設定的可組態取樣器 → 處理器 → 匯出器管線）明確分離。管線各階段透過封閉式控制代碼列舉（`SamplerHandle`、`ProcessorHandle`、`ExporterHandle`、`IdGeneratorHandle` 與 `TracerHandle`）進行靜態派送；前四者各自帶有一個 `*Custom` 跳脫變體以支援使用者協定實作（請參閱[限制說明](#current-limitations)），而 `TracerHandle` 則在 `ThSdk(Shared<SdkTracer>)` 與 `ThNoop(NoopTracer)` 之間派送。

## 選擇追蹤元件 {#choosing-a-tracing-component}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 在儀表化程式碼中建立 Span、附加屬性／事件／連結並記錄狀態 | `Span`、`SpanContext`、`AttributeSet`、`SpanKind`、`SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| 控制頭部取樣率或基於父層的繼承規則 | `always_on`、`always_off`、`trace_id_ratio`、`parent_based`、`SamplerHandle` | `core.tracing.sampler` |
| 以同步、批次或多重接收端方式轉發已完成的 Span | `SimpleProcessor`、`BatchProcessor`、`CompositeProcessor`、`ProcessorHandle` | `core.tracing.processor` |
| 將 Span 輸出至標準輸出、記憶體內測試擷取、檔案或直接捨棄 | `NoopExporter`、`StdoutExporter`、`InMemoryExporter`、`FileExporter`、`ExporterHandle` | `core.tracing.exporter` |
| 傳播 W3C `traceparent`/`tracestate` 標頭或橋接 `core.context.standard.Tracer` | `W3CTraceContext`、`inject_traceparent`、`extract_traceparent`、`TracingTracer` | `core.tracing.{propagation, provider}` |
| 收集彙總計數器、量表與延遲直方圖，而非逐請求追蹤 | [`core.metrics`](./metrics) | 同級遙測模組 |

## 規格對齊 {#spec-alignment}

| 規格 | 涵蓋範圍 |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API、`SpanKind`、狀態格（lattice）、屬性、事件、連結 |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | 取樣器、處理器、匯出器與 `TracerProvider` 管線 |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP 標頭編解碼器 |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | 行程層級屬性（`service.name`、`service.version`、`schema_url`） |

## 模組配置 {#module-layout}

| 子模組 | 公開介面 |
| --- | --- |
| `core.tracing.id` | `TraceId`、`SpanId`、`generate_trace_id`、`generate_span_id`、`IdGenerator` 協定、`DefaultIdGenerator`、`IdGeneratorHandle`、`default_id_generator`、`custom_id_generator` |
| `core.tracing.context` | `SpanContext`、`TraceFlags`、`TraceState`、`TRACESTATE_MAX_MEMBERS`、`TRACESTATE_MAX_KEY_LEN`、`TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`、`AttributeKind`、`AttributeSet`、`ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — 行程層級遙測屬性 |
| `core.tracing.data` | 凍結資料層與核心實作：`SpanKind`、`SpanStatus`、`SpanStatusCode`、`SpanEvent`、`SpanLink`、`SpanData`、`TraceExportResult`、`ExportError`、`ExportErrorKind`、`clone_event_list`、`clone_link_list` |
| `core.tracing.sampler` | `Sampler` 協定、`SamplingDecision`、`SamplingResult`、`SamplerHandle`、`AlwaysOn`、`AlwaysOff`、`TraceIdRatio`、`ParentBased`、`always_on`、`always_off`、`trace_id_ratio`、`parent_based`、`custom_sampler` |
| `core.tracing.exporter` | `SpanExporter` 協定、`ExporterHandle`、`NoopExporter`、`StdoutExporter`、`InMemoryExporter`、`FileExporter` |
| `core.tracing.processor` | `SpanProcessor` 協定、`ProcessorHandle`、`SimpleProcessor`、`BatchProcessor`、`BatchConfig`、`CompositeProcessor` |
| `core.tracing.span` | `Span`（作用中控制代碼）、`SpanInner`、`SPAN_EVENT_LIMIT`、`SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` 協定、`TracerHandle`、`SdkTracer`、`NoopTracer`、`TracerProvider`、`TracerProviderBuilder`、`get_tracer`、`set_global_tracer_provider`、`global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — 將 `core.context.standard.Tracer` 橋接至全域 `TracerProvider` 的正式環境提供者 |
| `core.tracing.propagation` | `TextMapPropagator` 協定、`W3CTraceContext`、`inject_traceparent`、`extract_traceparent` |

傘狀命名空間 `core.tracing.*` 會重新匯出這套主要介面，包括 `FileExporter` 與 `TracingTracer`。

## 快速入門 {#quick-start}

建構本機 `TracerProvider`，啟動一個帶有屬性的已取樣 `Span`，往返轉換其 W3C `traceparent` 標頭，標記其狀態，並乾淨地關閉管線：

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

## 管線 {#pipeline}

```mermaid
flowchart LR
    I[儀表化程式碼] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[(後端)]
```

一個 `TracerProvider` 擁有一個取樣器、一個選用的處理器（當登錄多個處理器時會透過 `CompositeProcessor` 扇出）、一個 ID 產生器，以及一個共用的 `Resource`。透過 `Span.end()` 結束 span 會將其凍結為 `SpanData` 並遞交給附掛的處理器；未呼叫 `end()` 即捨棄 span 會依設計予以丟棄。

## 設定 {#setup}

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

在啟動時安裝一次提供者，並為每個元件解析一次追蹤器：

- 安裝替代提供者時，先前的提供者與任何已發出的追蹤器仍可繼續使用；若先前的提供者尚有緩衝中的 span，請先對其呼叫 `shutdown(timeout)`。

### 選擇匯出器 {#choosing-an-exporter}

| 匯出器 | 控制代碼建構函式 | 最適用於 |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | 正式環境效能基準測試，或以最低開銷停用遙測 |
| `StdoutExporter` | `ExporterHandle.stdout()` | 本機 CLI 開發與容器日誌收集器 |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | 斷言確切匯出 `SpanData` 的單元與整合測試 |
| `FileExporter` | `ExporterHandle.file(path)` | 將追蹤離線擷取至本機 JSONL／日誌檔案 |
- 在尚未安裝任何提供者之前，`global_tracer_provider()` 會回傳一個全新的無操作提供者。未設定任何處理器的提供者會建立 `NoopTracer` 控制代碼，該控制代碼仍會傳播有效的上層上下文。
- `ProcessorHandle.batch(...)` 與 `ProcessorHandle.batch_with(...)` 會以 `spawn_detached` 啟動背景工作任務，因此需要作用中的非同步執行期。`ProcessorHandle.simple(...)` 則為同步運作。

## 識別碼（`core.tracing.id`） {#identifiers-core-tracing-id}

| 型別 | 位元組數 | 十六進位字元數 | 無效哨兵值 |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | 全零 |
| `SpanId` | 8 | 16 | 全零 |

兩個型別皆封裝固定大小的位元組陣列（`[UInt8; 16]` 與 `[UInt8; 8]`），可透過 `from_bytes` 或 `invalid()` 建構、透過 `as_bytes()` 與 `is_invalid()` 檢視、透過 `to_hex()`（小寫）與 `from_hex(&[Byte]) -> Maybe<Self>`（不區分大小寫的十六進位，長度錯誤或含非十六進位位元組時回傳 `Maybe.None`）轉換，並實作 `PartialEq`、`Eq`、`Hash`、`Display`（標準小寫十六進位）與 `Debug`。

### ID 產生 {#id-generation}

`generate_trace_id()` 與 `generate_span_id()` 從平台 CSPRNG 內建函式（`@intrinsic("random_u64")`）抽取 64 位元字組——與 RFC 9562 UUID 所使用的熵來源相同——確保非零輸出以及在 `TraceIdRatio` 所使用之低 63 位元上的均勻分布。即便如此，仍請勿將追蹤或 span ID 當作安全權杖使用。

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` 可選擇 `default_id_generator()`（`DefaultIdGenerator`，委派給平台 CSPRNG `generate_trace_id()` / `generate_span_id()`）或 `custom_id_generator(Shared<dyn IdGenerator>)`（受限於下方自訂階段限制）。

## `SpanContext`、`TraceFlags` 與 `TraceState`（`core.tracing.context`） {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` 是全零的「無上層」哨兵值；當且僅當 `trace_id` 與 `span_id` 皆為非零時，`is_valid()` 為 `true`。
- 存取子（`trace_id()`、`span_id()`、`flags()`、`trace_state()`、`is_remote()`、`is_sampled()`）皆回傳具備所有權的複本。
- `TraceFlags` 封裝 W3C 旗標位元組（`new`、`default`、`sampled`、`is_sampled`、`with_sampled(Bool)`、`to_byte()`）。
- `TraceState` 為不可變風格的 W3C §3.3 廠商清單（`empty`、`len`、`is_empty`、`get(&key) -> Maybe<Text>`、`with(key, value) -> TraceState`、`entries()`、`clone()`）。`with` 依 W3C 規則將新增或更新的鍵置於前端，並拒絕空鍵或超過 `TRACESTATE_MAX_KEY_LEN`（256）、`TRACESTATE_MAX_VALUE_LEN`（256）或 `TRACESTATE_MAX_MEMBERS`（32）的項目。

## 屬性與 `Resource`（`core.tracing.attribute`、`core.tracing.resource`） {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` 涵蓋八種 OpenTelemetry 值變體：`Text(Text)`、`Bool(Bool)`、`Int(Int)`、`Float(Float)`、`TextArray(List<Text>)`、`BoolArray(List<Bool>)`、`IntArray(List<Int>)` 與 `FloatArray(List<Float>)`，並支援 `.kind() -> AttributeKind`（`KText` .. `KFloatArray`）與基於數值的 `Eq`。

`AttributeSet`（`new`、`with_capacity`、`len`、`is_empty`、`get(&key) -> Maybe<AttributeValue>`、`set(key, value) -> Bool`、`entries()`、`clone()`）保留插入順序並實作 `PartialEq` 與 `Eq`（區分順序）。`set` 會原地替換既有鍵，且一旦達到 `ATTRIBUTE_COUNT_LIMIT`（`128`）個項目便會靜默捨棄新插入項目並回傳 `false`，使儀表化永遠不會導致受追蹤的請求失敗。

`Resource` 為每個 span 附掛共用的行程層級屬性：

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

建構子與方法：`Resource.empty()`、`Resource.service(&name, &version)`、`Resource.from_attributes(set)`、`.with_attribute(key, value)`、`.with_schema_url(url)`、`.merge(&other)`（鍵衝突與非空 `schema_url` 時以 `other` 優先）、`.attributes()`、`.schema_url()`、`.attributes_count()`、`.clone()` 與 `Eq`。

## Span（`core.tracing.span`、`core.tracing.data`） {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` 與 `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`：`KindInternal`、`KindClient`、`KindServer`、`KindProducer`、`KindConsumer`。
- `SpanStatusCode`：`Unset`、`Ok`、`Error`。
- `SpanStatus`：`SpanStatus.unset()`、`SpanStatus.ok()`、`SpanStatus.error(description)`、`.code()`、`.description()`。

`Span.set_status` 強制執行 OpenTelemetry 狀態轉換格：

| 目前狀態 | 請求設為 `Ok` | 請求設為 `Error` |
| --- | --- | --- |
| `Unset` | 套用 | 套用 |
| `Ok` | 忽略 | 套用 |
| `Error` | 忽略 | 忽略（最終狀態） |

### 啟動、變更與結束 span {#starting-mutating-and-ending-a-span}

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

關鍵生命週期保證：

- 未被取樣（`SamplingDecision.Drop`）的 span 會回傳一個帶有有效 `SpanContext` 的非記錄用 `Span`，使外寄的 `traceparent` 標頭仍可維持追蹤連續性。
- `Span.clone()` 共享相同的記錄與完成狀態，且 `Span` 實作 `Display` 與 `Debug`。`context()` 與 `is_recording()` 皆為無鎖操作。
- 上限會以靜默方式強制執行：`ATTRIBUTE_COUNT_LIMIT`（128）、`SPAN_EVENT_LIMIT`（128）、`SPAN_LINK_LIMIT`（128）。
- `end()` 與 `end_at(instant)` 皆具冪等性：第一次呼叫會在鎖定保護下封存 span，並在將不可變的 `SpanData` 遞交給處理器前釋放鎖定。後續的變更與 `end()` 呼叫皆為無操作。
- `SpanData` 公開具備所有權的存取子：`name()`、`context()`、`parent_span_id()`、`kind()`、`start_time()`、`start_system_time()`、`end_time()`、`duration()`、`end_system_time()`、`attributes()`、`events()`、`links()`、`status()`、`resource()`、`instrumentation_scope()` 與 `instrumentation_version()`。

## 取樣器（`core.tracing.sampler`） {#samplers-core-tracing-sampler}

`SamplingDecision` 具有三個變體：`Drop`（不記錄、不匯出，上下文仍會傳遞）、`RecordOnly`（僅在本地記錄，永不匯出），以及 `RecordAndSample`（記錄並匯出，設定已取樣旗標）。

| 工廠函式（`SamplerHandle`） | 決策規則 |
| --- | --- |
| `always_on()` | 無條件為 `RecordAndSample` |
| `always_off()` | 無條件為 `Drop` |
| `trace_id_ratio(r: Float)` | 依據 `TraceId` 的低 63 位元決定：當且僅當 `key < r * 2^63` 時取樣（`r >= 1.0` 時取樣全部且不會溢位） |
| `parent_based(root)` | 根 span 詢問 `root`；子 span 跟隨上層的已取樣旗標（`TracerProvider` 預設取樣器為 `parent_based(always_on())`） |
| `custom_sampler(Shared<dyn Sampler>)` | 使用者 `Sampler` 實作（請參閱[限制說明](#current-limitations)） |

## 處理器（`core.tracing.processor`） {#processors-core-tracing-processor}

| 控制代碼（`ProcessorHandle`） | 模式 | 備註 |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | 同步（`SimpleProcessor`） | 在 `on_end` 時將每個已取樣 span 作為單元素批次匯出 |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | 非同步背景工作（`BatchProcessor`） | 有界通道 + 分離背景工作任務；佇列已滿時捨棄並遞增 `dropped_spans()` |
| `ProcessorHandle.composite(children)` | 扇出（`CompositeProcessor`） | 將 `SpanData` 複製給每個子處理器（最後一個取得所有權）；`force_flush` / `shutdown` 採首次失敗優先合併 |
| `ProcessorHandle.noop()` | 無操作 | 捨棄所有 span |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | 自訂 | 使用者 `SpanProcessor` 實作（請參閱[限制說明](#current-limitations)） |

`BatchConfig.default()` 設定 `max_queue_size = 2048`、`scheduled_delay = 5 s`、`max_export_batch_size = 512` 與 `export_timeout = 30 s`（建構器：`with_queue_size`、`with_scheduled_delay`、`with_max_export_batch_size`、`with_export_timeout`）。`SimpleProcessor` 與 `BatchProcessor` 皆會略過未取樣（`RecordOnly`）的 span。`force_flush(timeout)` 與 `shutdown(timeout)` 作為排空屏障運作，在入列與背景工作確認之間共用單一期限，失敗時回傳 `QueueFull`、`Timeout` 或 `ShutDown`。

## 匯出器（`core.tracing.exporter`） {#exporters-core-tracing-exporter}

`SpanExporter` 擴展了 `Send + Sync`，包含 `export(&self, spans: &List<SpanData>) -> TraceExportResult`、`force_flush(&self, timeout: Duration) -> TraceExportResult` 與 `shutdown(&self, timeout: Duration) -> TraceExportResult`。

| 控制代碼（`ExporterHandle`） | 具體型別 | 行為 |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | 捨棄所有 span |
| `ExporterHandle.stdout()` | `StdoutExporter` | 由互斥鎖序列化的每 span 人類可讀單行輸出至標準輸出 |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | 供測試使用的共享記憶體內緩衝區（`lines_len()`、`take_text()`、`clone()`） |
| `ExporterHandle.file(path: Text)` | `FileExporter` | 將換行分隔的 span 行附加至 `path`（每批次執行讀取-附加-寫入；適合開發／測試資料量；I/O 錯誤回傳 `ExportErrorKind.Transport`） |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | 自訂 | 使用者 `SpanExporter` 實作（請參閱[限制說明](#current-limitations)） |

`StdoutExporter`、`InMemoryExporter` 與 `FileExporter` 產生的輸出行格式如下：

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### 結構化管線錯誤 {#structured-pipeline-errors}

`TraceExportResult` 為 `Success | Failure(ExportError)`，具備 `is_success()`、`is_failure()`、`clone()` 與首次失敗優先的 `combine(other)`。

`ExportErrorKind` 分類匯出失敗並實作 `Display`、`Debug`、`PartialEq` 與 `Eq`：

| 變體 | `Display` | `Debug` | 預設 `retryable` 建構子 |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)`（`true`） |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)`（`true`） |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)`（`false`） |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()`（`true`） |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()`（`false`） |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)`（`false`） |

`ExportError` 攜帶 `kind: ExportErrorKind`、`message: Text` 與 `retryable: Bool`（可透過 `kind()`、`message()`、`is_retryable()`、`clone()` 以及 `ExportError.new(kind, message, retryable)` 存取與建構）。`ExportError` 實作 `Display`、`Debug`、`PartialEq` 與 `Eq`：`Display` 與 `Debug` 皆格式化為 `export error [<kind>, <retryable|permanent>]: <message>`，而相等性則在結構上比較 `(kind, message, retryable)`。

## W3C Trace Context 傳播（`core.tracing.propagation`） {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` 在 HTTP 標頭串列 `List<(Text, Text)>` 上實作 `TextMapPropagator`（`inject`、`extract`、`fields`），並輔以單標頭輔助函式 `inject_traceparent(&ctx) -> Text` 與 `extract_traceparent(&raw) -> SpanContext`。

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // 有效時 is_remote == true

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- `traceparent` 格式：`00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>`（嚴格為 55 位元組，版本 `"00"`，擷取時不區分大小寫的十六進位，拒絕全零的追蹤／span ID）。
- `tracestate` 剖析會修剪選用空白、略過格式錯誤項目、上限為 32 個成員，並忽略超過 4096 位元組的標頭。

## 上下文系統整合（`core.tracing.provider`） {#context-system-integration-core-tracing-provider}

`core.context.standard` 宣告了 `context Tracer`，而 `core.tracing.provider.TracingTracer`（重新匯出為 `core.tracing.TracingTracer`）則是將該依賴注入接縫橋接至全域 `TracerProvider` 的正式環境提供者：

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

### `TracingTracer` API {#tracingtracer-api}

| 方法 | 簽章 | 行為 |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | 從全域提供者解析具名 `TracerHandle`，初始為空的開啟 span 堆疊 |
| `start_span` | `fn(&self, name: Text) -> Span` | 啟動一個自動以最內層開啟 span 為上層（堆疊為空時則為新根 span）的 span，並推入內部可變（interior-mutable）的 LIFO 堆疊 |
| `end_span` | `fn(&self, span: Span)` | 呼叫 `span.end()` 並移除符合 `span.context().span_id()` 的最內層堆疊項目（非依序結束時會保留內層 span 為開啟狀態） |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | 在最內層開啟 span 上設定 `Text` 屬性 |
| `add_event` | `fn(&self, name: Text)` | 在最內層開啟 span 上新增帶時間戳記的事件 |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | 回傳最內層開啟 span 的 32 位元組十六進位 W3C 追蹤 ID，或回傳 `Maybe.None` |

## 限制與效能預算 {#limits-and-performance-budgets}

| 常數 / 限制 | 模組 | 值 |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 每個 `AttributeSet` 128 項 |
| `SPAN_EVENT_LIMIT` | `span` | 每個 `Span` 128 項 |
| `SPAN_LINK_LIMIT` | `span` | 每個 `Span` 128 項 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| `BatchConfig.default()` 佇列 / 批次 / 延遲 / 逾時 | `processor` | 2048 / 512 / 5 s / 30 s |

所有上限強制執行皆採靜默捨棄，不會拋出錯誤或阻塞受追蹤的請求。在熱路徑上，非記錄中或已結束的 span 僅需一次 `Bool` 檢查與一次原子載入即可短路；記錄中的變更會取得每 span 互斥鎖並執行受上述上限約束的寫入時複製（copy-on-write）；控制代碼派送則編譯為直接的變體比對。

## 限制說明 {#current-limitations}

1. **尚無法呼叫自訂（`*Custom`）管線階段。** 協定物件派送（`Shared<dyn Sampler>`、`Shared<dyn SpanProcessor>`、`Shared<dyn SpanExporter>`、`Shared<dyn IdGenerator>`）在 VBC 直譯器中尚未可運作：建構與設定自訂階段雖可成功，但呼叫它會觸發 panic。在協定物件派送就緒前，請使用封閉式的內建控制代碼。
2. **`SpanProcessor.on_start` 接收的是 `&SpanContext`，而非作用中的 `Span`。** 處理器可觀測 span 啟動，但無法在 `on_start` 期間原地變更 span 屬性。
3. **內建匯出器包含 `noop`、`stdout`、`in_memory` 與 `file`。** 線路協定匯出器（OTLP/gRPC、OTLP/HTTP、Jaeger、Zipkin）作為外部元件實作於 `SpanExporter` 之後並受限於限制 1。`FileExporter` 每批次執行讀取-附加-寫入，主要適用於開發／測試資料量，而非高吞吐量正式環境串流。
4. **`TracerHandle.start_span` 需要明確的上層上下文。** 直接呼叫 `TracerHandle.start_span` 必須提供明確的 `&SpanContext` 上層；若要在任務內自動以 LIFO 方式對目前 span 建立父子關係，請透過 `Tracer` DI 上下文使用 `TracingTracer`。
5. **原生 AOT 對等性與批次背景工作涵蓋仍為部分。** 識別碼、上下文、span 與取樣器測試套件在 AOT 下通過；完整原生對等性與非同步批次背景工作涵蓋仍為部分狀態。

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| 端對端傳遞管線 | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## 另請參閱 {#see-also}

- [`core.metrics`](./metrics.md) — 與逐事件追蹤互補的彙總儀表化指標。
- [`core.context`](./context.md) — 承載 `Tracer` 上下文接縫的依賴注入系統。
- [`core.net`](./net.md) — 在服務之間傳播 W3C Trace Context 標頭的網路堆疊。
