---
title: "core.tracing — 分散式追蹤（相容於 OpenTelemetry）"
description: "識別碼、span 上下文、span、取樣器、處理器、匯出器與 W3C Trace Context 傳播 —— Verum 框架與驅動程式進行儀表化追蹤的基礎設施。"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/tracing"
canonicalSha256: "8216ada8e674812d"
slug: "/zh-tw/docs/stdlib/tracing"
---

# `core.tracing` — 分散式追蹤 {#core-tracing-distributed-tracing}

相容於 OpenTelemetry 的追蹤原語。`core.tracing` 提供識別碼、span 上下文、span、取樣器、處理器、匯出器以及 W3C Trace Context 線路格式。它被設計為整個平台的單一追蹤基礎設施：伺服器中介軟體（Weft）、資料庫驅動程式與 RPC 層都應針對此介面進行儀表化追蹤，使每一層產生的 span 都能串接成同一條追蹤鏈（trace）。

此模組遵循 OpenTelemetry 將介面劃分為 **API**（儀表化程式碼會接觸到的型別：`Span`、`SpanContext`、屬性）與 **SDK**（可設定的管線：取樣器 → 處理器 → 匯出器，透過 `TracerProvider` 串接）的架構設計。

管線各階段是透過**控制代碼列舉（handle enum）**來選取 — `SamplerHandle`、`ProcessorHandle`、`ExporterHandle`、`IdGeneratorHandle`、`TracerHandle` — 這些封閉式變體型別涵蓋了所有內建實作，且各自都包含一個 `…Custom` 變體，用以攜帶使用者對對應公開協定（`Sampler`、`SpanProcessor`、`SpanExporter`、`IdGenerator`）的實作。這些控制代碼採用靜態派送；而 `…Custom` 變體則是為了未來支援協定物件派送（protocol-object dispatch）所預留的相容性接縫（請參閱[限制說明](#current-limitations)）。

## 規格對齊 {#spec-alignment}

| 規格 | 涵蓋範圍 |
|------|------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API、`SpanKind`、狀態、屬性、事件、連結 |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | 取樣器／處理器／匯出器管線 |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP 標頭編碼 |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | 行程層級屬性（`service.name`、`service.version`） |

## 模組配置 {#module-layout}

| 子模組 | 公開介面 |
|-----------|----------------|
| `core.tracing.id` | `TraceId`、`SpanId`、`generate_trace_id`、`generate_span_id`、`IdGenerator` 協定、`DefaultIdGenerator`、`IdGeneratorHandle`、`default_id_generator`、`custom_id_generator` |
| `core.tracing.context` | `SpanContext`、`TraceFlags`、`TraceState` |
| `core.tracing.attribute` | `AttributeValue`、`AttributeKind`、`AttributeSet`、`ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — 行程層級屬性 |
| `core.tracing.data` | 凍結資料層：`SpanKind`、`SpanStatus`、`SpanStatusCode`、`SpanEvent`、`SpanLink`、`SpanData`、`TraceExportResult`、`ExportError`、`ExportErrorKind` |
| `core.tracing.sampler` | `Sampler` 協定、`SamplingDecision`、`SamplingResult`、`SamplerHandle`、`AlwaysOn`、`AlwaysOff`、`TraceIdRatio`、`ParentBased`、工廠函式 |
| `core.tracing.exporter` | `SpanExporter` 協定、`ExporterHandle`、`NoopExporter`、`StdoutExporter`、`InMemoryExporter` |
| `core.tracing.processor` | `SpanProcessor` 協定、`ProcessorHandle`、`SimpleProcessor`、`BatchProcessor`、`BatchConfig`、`CompositeProcessor` |
| `core.tracing.span` | `Span`（即時控制代碼）、`SpanInner`、`SPAN_EVENT_LIMIT`、`SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` 協定、`TracerHandle`、`SdkTracer`、`NoopTracer`、`TracerProvider`、`TracerProviderBuilder`、`get_tracer`、`set_global_tracer_provider`、`global_tracer_provider` |
| `core.tracing.propagation` | `TextMapPropagator` 協定、`W3CTraceContext`、`inject_traceparent`、`extract_traceparent` |

扁平化的 `core.tracing.*` 命名空間會重新匯出上述完整介面；上表中的子模組路徑則是本頁所使用的標準形式。

## 管線架構 {#pipeline}

```mermaid
flowchart LR
    I["儀表化程式碼"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[("後端")]
```

SDK 將*決策*（取樣器）、*生命週期*（處理器）與*傳送*（匯出器）加以分離，使每一層都能獨立替換。一個 `TracerProvider` 擁有一組取樣器、一份處理器清單（當數量超過一個時透過複合處理器進行扇出）、一個識別碼產生器以及一個 `Resource`；它所分發出去的每個追蹤器（tracer）皆共享這些元件。`Span.end()` 會將 span 凍結為 `SpanData` 並交付給附加的處理器 — 結束一個 span 才會使其變得可匯出；若未呼叫 `end()` 就丟棄 span，依照設計該筆資料將會遺失。

## 初始設定 {#setup}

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

在啟動時安裝一次提供者（provider），並為每個元件解析一個追蹤器。在依序終止時，請將逾時時間傳入 `global_tracer_provider().shutdown(timeout)`。全域登錄表會持有已安裝提供者的共享控制代碼。重複呼叫 `global_tracer_provider()` 會回傳指向同一個提供者的控制代碼。每次呼叫 `get_tracer(name, version)` 都會在互斥鎖保護下選取目前的提供者，並為該作用域與版本建立一個追蹤器。

* 安裝替代提供者時，先前的提供者及其追蹤器對於仍持有它們的呼叫端依然可用。若要清倉緩衝的 span，請在先前的提供者上呼叫 `shutdown`。
* 在安裝之前，`global_tracer_provider()` 會回傳一個全新的無操作（no-op）提供者。處理器清單為空的提供者會建立無操作追蹤器，僅負責傳播父上下文；已設定處理器時則會選取 SDK 追蹤器。
* `ProcessorHandle.batch(...)` 會使用 `spawn_detached` 生成背景工作任務，因此批次匯出需要非同步執行時期。`ProcessorHandle.simple(...)` 則是完全同步的。

## 識別碼 {#identifiers}

| 型別 | 位元組數 | 十六進位字元數 | 無效哨兵值 |
|------|-------|------------|------------------|
| `TraceId` | 16 | 32 | 全零 |
| `SpanId`  |  8 | 16 | 全零 |

這兩種識別碼皆為純固定大小的位元組陣列（`bytes: [UInt8; 16]` / `[UInt8; 8]`），透過 `from_bytes` 建構、以 `as_bytes()` 檢視、以 `is_invalid()` 檢查，並支援 `Eq` / `Hash` / `Display` 協定實作（`Display` 會輸出標準小寫十六進位字串）。

十六進位編解碼器：

* `to_hex()` 產生供 `traceparent` 標頭使用的標準小寫格式（32 / 16 個字元）。
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` 接受大寫或小寫十六進位字元，並在長度錯誤或出現任何非十六進位位元組時回傳 `Maybe.None`。

產生方式 — `generate_trace_id()` / `generate_span_id()`：

* 識別碼透過平台 CSPRNG 內建函式抽取 64 位元字組 — 與 RFC 9562 UUID 所使用相同的來源 — 因此它們具備真正的隨機性、符合 W3C Trace Context Level 2 的隨機性期望，並在 `TraceIdRatio` 所依據的低位元上均勻分布。
* 即便如此，切勿將 trace id 或 span id 視為安全性權杖（security token）。需要不同格式方案（例如 X-Ray 格式、固定種子的測試串流）的部署環境可安裝自訂產生器：

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` 用於選取來源：
`default_id_generator()`（SplitMix64 串流）或 `custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`（請參閱[限制說明](#current-limitations)中關於自訂階段的說明）。

## `SpanContext`、`TraceFlags`、`TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` 是可安全跨界傳播的 span 身分識別：

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — 「無父節點」的哨兵值（全零識別碼）。
* `is_valid()` — 若且唯若兩個識別碼皆非零時為 true。
* `is_remote()` — 當上下文是從傳入標頭擷取而非於行程內建立時為 true。
* `is_sampled()` — `flags.is_sampled()` 的簡寫。
* `clone()` 會複製識別碼與旗標，並深度複製 `trace_state` 項目（在常見的空狀態下開銷極低）。

`TraceFlags` 封裝單一 W3C 旗標位元組：第 0 位元為 *sampled*，第 1–7 位元保留。`with_sampled(Bool)` 回傳更新後的複本；`to_byte()` 則提供給標頭編碼器使用。

`TraceState` 是 W3C §3.3 廠商清單 — 有序的 `key=value` 成員集合，並在變更時強制套用規格上限：

| 上限 | 數值 |
|-------|-------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` 採用不可變風格：`with(key, value)` 會回傳一個新狀態，將該成員**置於最前方**（依 W3C 規範，最新的變更者排在最前面），並取代任何具有相同鍵值的舊成員。若鍵／值超過長度上限或清單已滿，狀態將維持不變。`get(&key)` 回傳第一個符合的項目。

## 屬性 {#attributes}

`AttributeValue` 涵蓋 OpenTelemetry 的值形狀 — 四種純量外加四種同質陣列：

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

`kind()` 回傳對應的 `AttributeKind` 標籤（`KText`、`KBool` 等），供匯出器在不解構的情況下依型態分派。`AttributeValue` 與 `AttributeSet` 實作了 `Eq`（集合對順序敏感 — 插入順序是其契約的一部分）。

`AttributeSet` 是依插入順序排列的鍵／值集合：

* `set(key, value) -> Bool` 在鍵已存在時就地取代，否則附加於尾端。一旦達到 `ATTRIBUTE_COUNT_LIMIT`（128）筆上限，它會回傳 `false` 並**靜默捨棄**該次插入：追蹤機制絕不會因為儀表化程式碼誤設屬性數量而導致請求失敗。此布林回傳值僅供追蹤捨棄次數的呼叫端使用。
* `get(&key)` 採用線性首次比對掃描 — 其設計規模是針對 OTel 單一 span 的屬性預算，而非通用型映射表。
* `entries()` 暴露有序的 `(Text, AttributeValue)` 配對清單供匯出器使用。

## `Resource` {#resource}

`Resource` 用以識別產生遙測資料的實體，並附加（以共享而非複製的方式）至該提供者的追蹤器所啟動的每一個 span。

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — 常見的 `service.name` + `service.version` 配對。
* `Resource.empty()`、`Resource.from_attributes(set)` — 明確建構形式。
* `merge(&other)` — 回傳合併後的資源，在鍵衝突時以 `other` 的屬性優先，且當 `other` 具有 `schema_url` 時亦以之為準（依循 OTel SDK 合併規則）。
* `Eq` 依值比較屬性集合（包含鍵與值，且依插入順序）以及 `schema_url`。

## Span {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // 預設 — 無特定角色
    | KindClient     // 傳出請求
    | KindServer     // 傳入請求
    | KindProducer   // 發送非同步傳遞訊息
    | KindConsumer;  // 接收非同步傳遞訊息
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

建構子：`SpanStatus.unset()`、`SpanStatus.ok()`、`SpanStatus.error(description)`。除非已明確得知結果，否則請保留為 `Unset` — 如此後端才能依據協定語意推斷狀態。`set_status` 強制執行 OTel 狀態轉移晶格：

| 目前狀態 | 請求設為 `Ok` | 請求設為 `Error` |
|---------|----------------|-------------------|
| `Unset` | 套用 | 套用 |
| `Ok`    | 忽略 | 套用 |
| `Error` | 忽略 | 忽略（最終狀態） |

### 啟動 Span {#starting-a-span}

`start_span` 接收完整引數集 — 名稱、種類、初始屬性、連結以及明確的父上下文。此處沒有預設參數；請明確傳入空值：

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // 或從傳入標頭擷取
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

對於需要記錄的 span，SDK 追蹤器會執行以下步驟：

1. 當父上下文有效時繼承父節點的 `TraceId`，否則產生一個新的；
2. 產生一個新的 `SpanId`；
3. 諮詢取樣器；
4. 若且唯若決策為 `RecordAndSample` 時設定 *sampled* 旗標，並採用取樣器回傳的 `TraceState`；
5. 若決策為 `Drop`，則回傳一個**仍攜帶有效上下文的非記錄 span** — 如此即使經過未被取樣的節點，`traceparent` 的連續性仍可維持；
6. 當父上下文有效時記錄 `parent_span_id`；
7. 擷取單調遞增的起始瞬間（instant）與掛鐘起始時間（匯出錨點）；
8. 標記共享的 `Resource` 以及追蹤器的儀表化作用域／版本；
9. 在提供者的處理器上呼叫 `on_start(&context, parent)`。

### 變更執行中的 Span {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // 附帶屬性
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

並行與生命週期語意：

* `Span.clone()` 回傳指向同一筆記錄的另一個控制代碼。每個控制代碼皆攜帶不可變的上下文以供傳播。格式化記錄中的 span 時會短暫鎖定其狀態以讀取目前名稱。
* 每個控制代碼都能觀察到重新命名與完成狀態。結束 span 會在鎖定下封存資料；之後再嘗試記錄屬性、名稱與事件皆不會產生任何效果。
* `is_recording()` 為無鎖（lock-free）操作。
* 單一 span 上限：`SPAN_EVENT_LIMIT` = 128 筆事件、`SPAN_LINK_LIMIT` = 128 筆連結，屬性上限取自 `ATTRIBUTE_COUNT_LIMIT`。超過上限的新增項目會被靜默捨棄。
* `record_exception(type, message)` 會發出名為 `"exception"` 的事件，並附帶 `exception.type` 與 `exception.message` 屬性。
* `span.context()` 可在 span 生命週期的任何時間點回傳 `SpanContext` 的複本，且無需上鎖。

### 結束 Span {#ending-a-span}

```verum
span.end();                    // 立即凍結並交付給處理器
span.end_at(explicit_instant); // 重播／測試用途
```

`end()` 會記錄當下瞬間。`end_at(instant)` 則使用傳入的瞬間。來自任何控制代碼的首次呼叫會封存該 span，並在將不可變的 `SpanData` 傳遞給處理器之前先釋放鎖。後續的呼叫（包含透過複本控制代碼的呼叫）皆會立即返回。最終名稱仍可保留供格式化之用。

`SpanData` 是匯出用的形態：名稱、上下文、`parent_span_id`、種類、單調起訖瞬間（`duration()` 由其推導）、掛鐘 `start_system_time()` / `end_system_time()` 時間錨點、屬性、事件、連結、最終狀態、共享的 `Resource` 以及儀表化作用域／版本。處理器與匯出器僅消耗 `SpanData`。

## 取樣器 {#samplers}

頭部取樣（head-based sampling）在 `start_span` 時決定是否記錄以及是否匯出該 span。

```verum
public type SamplingDecision is
    | Drop             // 不記錄、不匯出（上下文仍會傳播）
    | RecordOnly       // 僅記錄供本地檢視，永不匯出
    | RecordAndSample; // 記錄並匯出（設定 sampled 旗標）

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // 由新 span 的上下文採用
};
```

`SamplerHandle` 用於選取取樣器；工廠函式則用來建構標準取樣器：

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| 控制代碼 | 決策規則 |
|--------|---------------|
| `always_on()` | 永遠為 `RecordAndSample` |
| `always_off()` | 永遠為 `Drop` |
| `trace_id_ratio(r)` | 依 trace id 決定：若且唯若該識別碼的低 63 位元縮放後小於 `r · 2^63` 時進行取樣；相同的 trace id 永遠得到一致結果，且 `r = 1.0` 為精確值（無溢位邊界問題） |
| `parent_based(root)` | 根 span 諮詢 `root`；子 span 追隨父節點的 sampled 旗標（OTel 預設接線：已取樣的父節點 → 開啟，未取樣的父節點 → 關閉） |
| `custom_sampler(shared_dyn)` | 使用者 `Sampler` 實作 — 請參閱自訂階段說明 |

當未呼叫 `with_sampler` 時，建構器的預設值為 `parent_based(always_on())` — 追隨父節點，並對所有本地根節點進行取樣。

`Sampler` 協定契約要求必須是**純函式（pure）**：`should_sample` 必須不具副作用，因為它會在啟動 span 的任何執行緒上內聯執行。`TraceIdRatio` 依據 OTel 一致機率指引，取用 trace id 的低 8 個位元組（遮罩為 63 位元）進行判斷 — 這正是 W3C Trace Context Level 2 指定為隨機的位元組，也是預設識別碼產生器所隨機化的位元組。

## 處理器 {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` 用於選取此階段：

| 控制代碼 | 模式 | 適用時機 |
|--------|------|-------------|
| `ProcessorHandle.simple(exporter)` | 同步 — `on_end` 將每個已取樣的 span 以單筆批次方式匯出 | 開發、測試、低流量工具 |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | 有界通道 + 分離背景工作任務 | 正式環境工作負載 |
| `ProcessorHandle.composite(children)` | 扇出；每個子處理器取得各自的 `SpanData` 複本；結果以首次失敗優先方式彙整 | 多重輸出目的地 |
| `ProcessorHandle.noop()` | 捨棄所有資料 | 結構預設值 |
| `ProcessorHandle.custom(shared_dyn)` | 使用者 `SpanProcessor` 實作 — 請參閱自訂階段說明 | — |

匯出器僅接收**已取樣**的 span：依據 OTel SDK 契約，`simple` 與 `batch` 兩者在 `on_end` 中都會略過未取樣（`RecordOnly`）的 span。

`BatchProcessor` 設定：

```verum
public type BatchConfig is {
    max_queue_size: Int,           // 有界通道容量；預設 2048
    scheduled_delay: Duration,     // 清倉週期；預設 5 秒
    max_export_batch_size: Int,    // 匯出門檻；預設 512
    export_timeout: Duration,      // 交給匯出器執行清倉／關閉的期限；預設 30 秒
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` 會在不阻塞呼叫端的情況下將已取樣的 span 放入佇列。當佇列已滿時，會遞增 `BatchProcessor.dropped_spans()`。背景任務會在達到 `max_export_batch_size` 或 `scheduled_delay` 到期時進行匯出，並在處理器的整個生命週期內持有單一接收端。

`force_flush(timeout)` 與 `shutdown(timeout)` 會將請求排入佇列並等待匯出器確認。呼叫端執行緒在等待期間可推進此處理器的執行。這兩個操作在排入佇列與確認之間共用同一份期限（deadline）。在該期限到達時若佇列仍滿則回傳 `QueueFull`，未獲回應的請求回傳 `Timeout`，而已關閉的處理器則回傳 `ShutDown`。

## 匯出器 {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` 用於選取輸出端：

| 控制代碼 | 行為 |
|--------|-----------|
| `ExporterHandle.noop()` | 捨棄所有資料 |
| `ExporterHandle.stdout()` | 每個 span 輸出一行人類可讀的文字；使用互斥鎖序列化並行批次 |
| `ExporterHandle.in_memory(exp)` | 複本共享同一份輸出緩衝區。`lines_len()` 計算其項目數，`take_text()` 則將其排空。 |
| `ExporterHandle.custom(shared_dyn)` | 使用者 `SpanExporter` 實作 — 請參閱自訂階段說明 |

`ExporterHandle.stdout()` 輸出行格式：

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

在 `shutdown` 之後進行匯出會失敗並回傳 `ExportErrorKind.ShutDown`。線路協定匯出器（OTLP/gRPC、OTLP/HTTP、Jaeger、Zipkin、各廠商格式）依照設計置於主樹之外：它們位於獨立的 cog 中並實作此三方法協定，而不隨附於 `core.tracing` 內部。

### 結構化管線錯誤 {#structured-pipeline-errors}

每個階段皆透過 `TraceExportResult` 回報結果：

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

建構子已固定可重試性契約（`timeout` / `transport` / `queue_full` 可重試；`serialization` / `shut_down` / `internal` 為永久性錯誤）。`TraceExportResult.combine(other)` 會以首次失敗優先的方式彙整多階段結果 — 提供者的 `force_flush` / `shutdown` 以及複合處理器皆使用此函式。

## W3C Trace Context 傳播 {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` 是針對 `traceparent` / `tracestate` 標頭組的標準實作：

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// 伺服器端 — 傳入標頭 → 父級 SpanContext
let parent = prop.extract(&request_headers);   // is_remote == true

// 客戶端 — 傳出標頭
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

標頭格式：

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

編解碼語意：

* **Inject（注入）** 遇到無效上下文時不寫入任何內容；僅當 `tracestate` 非空時才會輸出。
* **Extract（擷取）** 以不區分 ASCII 大小寫的方式比對標頭名稱、進行嚴格剖析（精確為 55 位元組、版本字面為 `"00"`、固定偏移處為連字號、十六進位字元不區分大小寫）、依據 W3C 規範拒絕全零的 trace id 或 span id，並在出現任何格式錯誤時回傳 `SpanContext.invalid()` — 呼叫端只需針對 `is_valid()` 進行分支判斷即可。擷取出的上下文會標記為 `is_remote = true`。
* **`tracestate` 剖析** 會修剪每個成員周圍的可選空白、略過格式錯誤的成員而非讓整個標頭失敗、硬性限制最多接受 32 個成員，並直接忽略長度超過 4096 位元組的標頭，使惡意上游無法夾帶無界狀態。

單一標頭便利函式，適用於未涉及完整標頭映射表的邊界場景：

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // 當 ctx 無效時為 ""
let ctx2 = extract_traceparent(&value);       // 剖析失敗時為無效上下文
```

## 上下文系統整合 {#context-system-integration}

`core.context.standard` 宣告了一個 `Tracer` **上下文（context）** — 這是針對希望在不指定具體追蹤器的情況下進行追蹤的程式碼所設計的相依性注入接縫：

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

此上下文的 `Span` 型別**就是** `core.tracing.span.Span` — 並不存在平行的雙重定義。測試可提供模擬（mock）實作；正式環境則安裝委派給 `core.tracing.get_tracer(...)` 的提供者。`core.tracing` 並未內建將此上下文橋接至全域 `TracerProvider` 的現成正式環境提供者，因此應用程式需直接撰寫該委派橋接。關於上下文系統本身，請參閱 [`stdlib/context`](/zh-tw/docs/stdlib/context)。

## 上限參考 {#limits-reference}

| 常數 | 模組 | 數值 |
|----------|--------|-------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 每個 `AttributeSet` 128 筆 |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| 批次佇列／批次大小／延遲／匯出逾時 | `processor` | 2048 / 512 / 5 秒 / 30 秒（預設值） |

所有上限強制執行皆採*靜默捨棄（silent drop）*策略 — 儀表化程式碼絕不會拋出例外、不會阻塞，也不會導致被追蹤的請求失敗。唯一可觀測的指標是 `AttributeSet.set` 的布林回傳值以及 `BatchProcessor.dropped_spans()`。

## 效能說明 {#performance-notes}

熱路徑（hot path）的設計預算：

| 操作 | 成本模型 |
|-----------|-----------|
| `generate_trace_id` / `generate_span_id` | 透過平台內建函式抽取兩次／一次 CSPRNG 字組 |
| 對未記錄／已結束的 span 執行變更操作 | 一次布林檢查 + 一次 relaxed 原子載入，立即返回 — 無需上鎖 |
| 對記錄中的 span 執行變更操作 | 取得互斥鎖 + 寫入時複製（copy-on-write）狀態更新（受單一 span 上限約束） |
| `tracer.start_span` | 一次 `SpanInner` + 一次 `Shared<Mutex<…>>` 配置 + 內聯取樣器比對 + 一次掛鐘讀取 |
| 批次 `on_end` | 對有界通道執行單次 `try_send` |
| 控制代碼派送（取樣器／處理器／匯出器） | 單次變體比對 — 無動態查找 |
| `W3CTraceContext.inject` | 固定寬度十六進位編碼至兩個標頭字串 |
| `SpanContext.clone()` | 複製識別碼與旗標；深度複製 trace-state 項目（通常為零筆） |

## 限制說明 {#current-limitations}

1. **自訂（`…Custom`）管線階段目前無法呼叫。**
   VBC（Verum 位元組碼）直譯器尚未實作協定物件派送（`Shared<dyn Sampler>` 及其同類）：建構與設定自訂階段可以成功，但首次呼叫進入該階段時會觸發 panic。封閉世界的控制代碼變體已涵蓋所有內建階段；第三方取樣器、處理器與匯出器仍需等待協定物件派送完成實作後方可執行。
2. **`SpanProcessor.on_start` 接收的是 span 的上下文，而非執行中的 `Span`** — 自訂處理器可以觀測 span 啟動，但無法就地豐富 span 的內容。
3. **內建匯出器包含 `noop`、`stdout` 與 `in_memory`。** OTLP 與各廠商匯出器屬於實作 `SpanExporter` 協定的獨立 cog，並受限於第 1 點限制。
4. **尚無行程內「目前 span（current span）」自動傳播機制。** 父子關係必須明確指定 — 請將父級 `SpanContext` 傳入 `start_span`；透過 W3C 標頭進行的跨行程傳播則已完整支援。
5. **`Tracer` DI 上下文沒有內建的正式環境提供者** — 應用程式需自行將其橋接至 `get_tracer`。
6. **批次背景工作執行時期行為與部分 AOT 層級目前僅具備部分一致性測試覆蓋率。** 識別碼、上下文、span 與取樣器測試套件在 AOT 下已通過；其餘測試套件仍為部分覆蓋狀態。

## 延伸閱讀 {#see-also}

- [`stdlib/metrics`](/zh-tw/docs/stdlib/metrics) — 聚合指標儀表化；與逐一事件追蹤相輔相成。
- [`stdlib/context`](/zh-tw/docs/stdlib/context) — 承載 `Tracer` DI 接縫的上下文系統。
- [`stdlib/net/weft`](/zh-tw/docs/stdlib/net/weft/overview) — 本模組所設計用於儀表化追蹤的伺服器端中介軟體層。
