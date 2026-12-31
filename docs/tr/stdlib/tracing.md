---
sidebar_position: 44
title: "core.tracing — dağıtık izleme (OpenTelemetry uyumlu)"
description: "OpenTelemetry uyumlu tanımlayıcılar, span bağlamları, canlı span'ler, örnekleyiciler, işlemciler, dışa aktarıcılar (noop, stdout, in-memory, file), W3C Trace Context yayılımı ve TracingTracer bağlam sağlayıcısı."
status: partial
status_detail: "Yorumlayıcı uyumluluk paketleri core-tests/tracing içindeki 12 alt modülün tamamında geçmektedir (id, attribute, context, resource, span, sampler, exporter, processor ve pipeline için stable; propagation, provider ve tracer için partial). Özel protokol nesnesi aşamaları, toplu iş çalışanı çalışma zamanı yolları ve tam yerel AOT eşdeğerliği kısmi kalır."
locale: "tr"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/tr/docs/stdlib/tracing"
---

# `core.tracing` — dağıtık izleme {#core-tracing-distributed-tracing}

**Katman:** Halka 3 (`runtime`) · **Bağlama:** `mount core.tracing.*;` veya alt modül bazında `mount core.tracing.<submodule>.*;`

`core.tracing`, Verum'un OpenTelemetry uyumlu izleme alt katmanını sağlar: 128 bit/64 bit tanımlayıcılar, W3C Trace Context yayılımı, canlı `Span` tutamaçları, baş tabanlı örnekleyiciler, eşzamanlı ve toplu iş (batched) işlemciler, ağaç içi dışa aktarıcılar (`NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`) ve `core.context.standard.Tracer` için üretim `TracingTracer` sağlayıcısı.

Modül, **API** (enstrümantasyonun dokunduğu türler: `Span`, `SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`) ile **SDK** (`TracerProvider` aracılığıyla yapılandırılan örnekleyici → işlemci → dışa aktarıcı iş hattı) ayrımını gözetir. İş hattı aşamaları kapalı tutamaç numaralandırmaları (`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle` ve `TracerHandle`) üzerinden statik olarak dağıtılır; ilk dördü kullanıcı protokolü uygulamaları için bir `*Custom` kaçış varyantı taşırken (bkz. [Sınırlamalar](#current-limitations)), `TracerHandle` ise `ThSdk(Shared<SdkTracer>)` ve `ThNoop(NoopTracer)` arasında dağıtım yapar.

## Bir izleme bileşeni seçme {#choosing-a-tracing-component}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| Enstrümante edilmiş kodda span oluşturmak, öznitelik/olay/bağlantı eklemek ve durum kaydetmek | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Baş tabanlı örnekleme oranlarını veya üst öğe tabanlı kalıtımı yönetmek | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Tamamlanan span'leri eşzamanlı olarak, toplu işler halinde veya birden çok hedefe iletmek | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Span'leri stdout'a, bellek içi test yakalamaya veya dosyalara yaymak ya da atmak | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| W3C `traceparent`/`tracestate` başlıklarını yaymak veya `core.context.standard.Tracer` arayüzünü köprülemek | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| İstek bazlı izler yerine toplulaştırılmış sayaçlar, göstergeler (gauge) ve gecikme histogramları toplamak | [`core.metrics`](./metrics) | Kardeş telemetri modülü |

## Belirtim uyumu {#spec-alignment}

| Belirtim | Kapsam |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API'si, `SpanKind`, durum kafesi, öznitelikler, olaylar, bağlantılar |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Örnekleyici, işlemci, dışa aktarıcı ve `TracerProvider` iş hattı |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP başlık kodeği |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Süreç genelindeki öznitelikler (`service.name`, `service.version`, `schema_url`) |

## Modül düzeni {#module-layout}

| Alt modül | Genel yüzey |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, `IdGenerator` protokolü, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — süreç genelindeki telemetri öznitelikleri |
| `core.tracing.data` | Dondurulmuş veri katmanı ve çekirdek uygulamalar: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | `Sampler` protokolü, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | `SpanExporter` protokolü, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | `SpanProcessor` protokolü, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (canlı tutamaç), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` protokolü, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — `core.context.standard.Tracer` arayüzünü küresel `TracerProvider` ile köprüleyen üretim sağlayıcısı |
| `core.tracing.propagation` | `TextMapPropagator` protokolü, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Şemsiye `core.tracing.*` ad alanı, `FileExporter` ve `TracingTracer` dahil olmak üzere bu birincil yüzeyi yeniden dışa aktarır.

## Hızlı başlangıç {#quick-start}

Yerel bir `TracerProvider` oluşturun, özniteliklere sahip örneklenmiş bir `Span` başlatın, W3C `traceparent` başlığını gidiş-dönüş dönüştürün, durumunu işaretleyin ve iş hattını temiz bir şekilde kapatın:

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

## İş hattı {#pipeline}

```mermaid
flowchart LR
    I[Enstrümantasyon] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|toplu dışa aktar| E[ExporterHandle]
    E --> Back[(Arka uç)]
```

Bir `TracerProvider`, bir örnekleyiciye, isteğe bağlı bir işlemciye (birden çok işlemci kaydedildiğinde `CompositeProcessor` aracılığıyla dağıtılır), bir kimlik üretecine ve paylaşılan bir `Resource` nesnesine sahiptir. `Span.end()` ile bir span'i sonlandırmak onu `SpanData` olarak dondurur ve bağlı işlemciye teslim eder; `end()` çağırmadan bir span'i düşürmek tasarım gereği onu atar.

## Kurulum {#setup}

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

Başlangıçta bir kez sağlayıcı kurun ve bileşen başına bir kez izleyici çözümleyin:

- Yerine yenisini kurmak önceki sağlayıcıyı ve önceden verilmiş tüm izleyicileri kullanılabilir bırakır; arabelleğe alınmış span'ler tutuyorsa önce önceki sağlayıcı üzerinde `shutdown(timeout)` çağırın.

### Dışa aktarıcı seçme {#choosing-an-exporter}

| Dışa aktarıcı | Tutamaç kurucusu | En uygun kullanım |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | En düşük ek yükle üretim kıyaslamaları veya devre dışı bırakılmış telemetri |
| `StdoutExporter` | `ExporterHandle.stdout()` | Yerel CLI geliştirme ve kapsayıcı günlük toplayıcıları |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Dışa aktarılan kesin `SpanData` değerlerini doğrulayan birim ve entegrasyon testleri |
| `FileExporter` | `ExporterHandle.file(path)` | Yerel JSONL/günlük dosyalarına çevrimdışı iz yakalama |
- Herhangi bir sağlayıcı kurulmadan önce `global_tracer_provider()` yeni bir etkisiz (no-op) sağlayıcı döndürür. Sıfır işlemcili bir sağlayıcı, geçerli üst bağlamları yine de yayan `NoopTracer` tutamaçları oluşturur.
- `ProcessorHandle.batch(...)` ve `ProcessorHandle.batch_with(...)`, `spawn_detached` ile bir arka plan çalışanı başlatır ve bu nedenle etkin bir asenkron çalışma zamanı gerektirir. `ProcessorHandle.simple(...)` eşzamanlıdır.

## Tanımlayıcılar (`core.tracing.id`) {#identifiers-core-tracing-id}

| Tür | Bayt | Hex basamağı | Geçersiz nöbetçi |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | tümü sıfır |
| `SpanId` | 8 | 16 | tümü sıfır |

Her iki tür de sabit boyutlu bayt dizilerini (`[UInt8; 16]` ve `[UInt8; 8]`) sarmalar, `from_bytes` veya `invalid()` ile oluşturulur, `as_bytes()` ve `is_invalid()` ile incelenir, `to_hex()` (küçük harf) ve `from_hex(&[Byte]) -> Maybe<Self>` (büyük/küçük harf duyarsız hex; yanlış uzunlukta veya hex olmayan baytlarda `Maybe.None` döndürür) ile dönüştürülür ve `PartialEq`, `Eq`, `Hash`, `Display` (kanonik küçük harfli hex) ve `Debug` uygular.

### Kimlik üretimi {#id-generation}

`generate_trace_id()` ve `generate_span_id()`, platform CSPRNG içkinliğinden (`@intrinsic("random_u64")`) — RFC 9562 UUID'leri tarafından kullanılan aynı entropi kaynağı — 64 bit sözcükler çekerek sıfır olmayan çıktı ve `TraceIdRatio` tarafından kullanılan düşük 63 bit boyunca tekdüze dağılım garanti eder. Yine de iz veya span kimliklerini güvenlik belirteci olarak değerlendirmeyin.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle`, `default_id_generator()` (platform CSPRNG `generate_trace_id()` / `generate_span_id()` işlevlerine devreden `DefaultIdGenerator`) veya `custom_id_generator(Shared<dyn IdGenerator>)` seçer (aşağıdaki özel aşama sınırlamasına tabidir).

## `SpanContext`, `TraceFlags` ve `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` tümü sıfır "üst yok" nöbetçi değeridir; `is_valid()` ancak ve ancak hem `trace_id` hem `span_id` sıfır değilse `true` olur.
- Erişimciler (`trace_id()`, `span_id()`, `flags()`, `trace_state()`, `is_remote()`, `is_sampled()`) sahiplenilmiş kopyalar döndürür.
- `TraceFlags`, W3C bayrak baytını sarmalar (`new`, `default`, `sampled`, `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState`, değişmez tarzda bir W3C §3.3 satıcı listesidir (`empty`, `len`, `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`, `entries()`, `clone()`). `with`, W3C kurallarına göre yeni/güncellenmiş anahtarları başa ekler ve boş anahtarları ya da `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256) veya `TRACESTATE_MAX_MEMBERS` (32) sınırlarını aşan girdileri reddeder.

## Öznitelikler ve `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue`, sekiz OpenTelemetry değer varyantını kapsar: `Text(Text)`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`, `BoolArray(List<Bool>)`, `IntArray(List<Int>)` ve `FloatArray(List<Float>)`; `.kind() -> AttributeKind` (`KText` .. `KFloatArray`) ve değer tabanlı `Eq` içerir.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`, `get(&key) -> Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`, `clone()`) ekleme sırasını korur ve `PartialEq` ile `Eq` uygular (sıraya duyarlıdır). `set` var olan anahtarları yerinde değiştirir ve `ATTRIBUTE_COUNT_LIMIT` (`128`) girdiye ulaşıldığında yeni eklemeleri sessizce düşürerek enstrümantasyonun izlenen bir isteği asla bozmaması için `false` döndürür.

`Resource`, her span'e süreç genelindeki paylaşımlı öznitelikleri ekler:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Kurucular ve yöntemler: `Resource.empty()`, `Resource.service(&name, &version)`, `Resource.from_attributes(set)`, `.with_attribute(key, value)`, `.with_schema_url(url)`, `.merge(&other)` (anahtar çakışmalarında ve boş olmayan `schema_url` değerinde `other` kazanır), `.attributes()`, `.schema_url()`, `.attributes_count()`, `.clone()` ve `Eq`.

## Span'ler (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` ve `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status`, OpenTelemetry geçiş kafesini zorunlu kılar:

| Geçerli durum | `Ok` istendi | `Error` istendi |
| --- | --- | --- |
| `Unset` | uygulanır | uygulanır |
| `Ok` | yok sayılır | uygulanır |
| `Error` | yok sayılır | yok sayılır (son durum) |

### Bir span'i başlatma, değiştirme ve sonlandırma {#starting-mutating-and-ending-a-span}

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

Temel yaşam döngüsü garantileri:

- Örnekleme dışı bırakılan (`SamplingDecision.Drop`) span'ler, giden `traceparent` başlıklarının iz sürekliliğini koruması için geçerli bir `SpanContext` taşıyan kaydetmeyen bir `Span` döndürür.
- `Span.clone()` aynı kayıt ve tamamlanma durumunu paylaşır ve `Span`, `Display` ile `Debug` uygular. `context()` ve `is_recording()` kilitsizdir.
- Üst sınırlar sessizce uygulanır: `ATTRIBUTE_COUNT_LIMIT` (128), `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` ve `end_at(instant)` eşgüçlüdür (idempotent): ilk çağrı span'i kilit altında mühürler ve değişmez `SpanData` verisini işlemciye teslim etmeden önce kilidi serbest bırakır. Sonraki değişiklikler ve `end()` çağrıları etkisizdir.
- `SpanData`; `name()`, `context()`, `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`, `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`, `links()`, `status()`, `resource()`, `instrumentation_scope()` ve `instrumentation_version()` için sahiplenilmiş erişimciler sunar.

## Örnekleyiciler (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` üç varyanta sahiptir: `Drop` (kaydedilmez, dışa aktarılmaz, bağlam yine de yayılır), `RecordOnly` (yerel olarak kaydedilir, asla dışa aktarılmaz) ve `RecordAndSample` (kaydedilir ve dışa aktarılır, örneklendi bayrağını ayarlar).

| Fabrika (`SamplerHandle`) | Karar kuralı |
| --- | --- |
| `always_on()` | Koşulsuz `RecordAndSample` |
| `always_off()` | Koşulsuz `Drop` |
| `trace_id_ratio(r: Float)` | `TraceId`'nin düşük 63 bitinde deterministiktir: `key < r * 2^63` ise örneklenir (`r >= 1.0` taşma olmadan tümünü örnekler) |
| `parent_based(root)` | Kök span'ler `root` örnekleyicisine danışır; alt span'ler üstün örneklendi bayrağını izler (varsayılan `TracerProvider` örnekleyicisi `parent_based(always_on())` değeridir) |
| `custom_sampler(Shared<dyn Sampler>)` | Kullanıcı `Sampler` uygulaması (bkz. [Sınırlamalar](#current-limitations)) |

## İşlemciler (`core.tracing.processor`) {#processors-core-tracing-processor}

| Tutamaç (`ProcessorHandle`) | Kip | Notlar |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Eşzamanlı (`SimpleProcessor`) | Örneklenen her span'i `on_end` sırasında 1 öğeli toplu iş olarak dışa aktarır |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Asenkron çalışan (`BatchProcessor`) | Sınırlı kanal + ayrılmış çalışan görevi; dolu kuyrukta düşürür ve `dropped_spans()` sayacını artırır |
| `ProcessorHandle.composite(children)` | Dağıtım (`CompositeProcessor`) | `SpanData` verisini her alt öğeye klonlar (sonuncusu sahipliği alır); `force_flush` / `shutdown` ilk-hata-kazanır kuralıyla birleştirir |
| `ProcessorHandle.noop()` | Etkisiz | Tüm span'leri atar |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Özel | Kullanıcı `SpanProcessor` uygulaması (bkz. [Sınırlamalar](#current-limitations)) |

`BatchConfig.default()`, `max_queue_size = 2048`, `scheduled_delay = 5 s`, `max_export_batch_size = 512` ve `export_timeout = 30 s` ayarlar (oluşturucular: `with_queue_size`, `with_scheduled_delay`, `with_max_export_batch_size`, `with_export_timeout`). Hem `SimpleProcessor` hem `BatchProcessor` örneklenmemiş (`RecordOnly`) span'leri atlar. `force_flush(timeout)` ve `shutdown(timeout)` kuyruğa ekleme ve çalışan onayı boyunca tek bir paylaşılan son tarihe sahip boşaltma bariyerleri olarak çalışır ve başarısızlıkta `QueueFull`, `Timeout` veya `ShutDown` döndürür.

## Dışa aktarıcılar (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter`, `Send + Sync` protokollerini `export(&self, spans: &List<SpanData>) -> TraceExportResult`, `force_flush(&self, timeout: Duration) -> TraceExportResult` ve `shutdown(&self, timeout: Duration) -> TraceExportResult` ile genişletir.

| Tutamaç (`ExporterHandle`) | Somut tür | Davranış |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Tüm span'leri atar |
| `ExporterHandle.stdout()` | `StdoutExporter` | Span başına stdout'a muteks ile serileştirilmiş insan tarafından okunabilir satır |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Testler için paylaşımlı bellek içi arabellek (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | `path` dosyasına satır sonuyla ayrılmış span satırları ekler (toplu iş başına oku-ekle-yaz; geliştirme/test hacimleri için uygundur; G/Ç hataları `ExportErrorKind.Transport` döndürür) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Özel | Kullanıcı `SpanExporter` uygulaması (bkz. [Sınırlamalar](#current-limitations)) |

`StdoutExporter`, `InMemoryExporter` ve `FileExporter` tarafından üretilen işlenmiş satır biçimi:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Yapılandırılmış iş hattı hataları {#structured-pipeline-errors}

`TraceExportResult`, `is_success()`, `is_failure()`, `clone()` ve ilk-hata `combine(other)` yöntemleriyle `Success | Failure(ExportError)` toplam türüdür.

`ExportErrorKind` dışa aktarma hatalarını sınıflandırır ve `Display`, `Debug`, `PartialEq` ve `Eq` uygular:

| Varyant | `Display` | `Debug` | Varsayılan `retryable` kurucusu |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError`, `kind: ExportErrorKind`, `message: Text` ve `retryable: Bool` alanlarını taşır (`kind()`, `message()`, `is_retryable()`, `clone()` ve `ExportError.new(kind, message, retryable)` aracılığıyla erişilebilir). `ExportError`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular: hem `Display` hem `Debug`, `export error [<kind>, <retryable|permanent>]: <message>` biçiminde biçimlenir ve eşitlik `(kind, message, retryable)` üçlüsünü yapısal olarak karşılaştırır.

## W3C Trace Context yayılımı (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()`, HTTP başlık listeleri `List<(Text, Text)>` üzerinde `TextMapPropagator` (`inject`, `extract`, `fields`) uygular ve tek başlıklı yardımcılar `inject_traceparent(&ctx) -> Text` ile `extract_traceparent(&raw) -> SpanContext` tarafından tamamlanır.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // geçerliyse is_remote == true

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- `traceparent` biçimi: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>` (kesinlikle 55 bayt, sürüm `"00"`, çıkarımda büyük/küçük harf duyarsız hex, tümü sıfır iz/span kimlikleri reddedilir).
- `tracestate` ayrıştırma isteğe bağlı boşlukları kırpar, bozuk girdileri atlar, 32 üye ile sınırlar ve 4096 baytı aşan başlıkları yok sayar.

## Bağlam sistemi entegrasyonu (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard`, `context Tracer` bildirimini yapar ve `core.tracing.provider.TracingTracer` (`core.tracing.TracingTracer` olarak yeniden dışa aktarılır) bu DI dikişini küresel `TracerProvider` ile köprüleyen yerleşik üretim sağlayıcısıdır:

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

### `TracingTracer` API'si {#tracingtracer-api}

| Yöntem | İmza | Davranış |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Boş bir açık-span yığınıyla küresel sağlayıcıdan adlandırılmış bir `TracerHandle` çözümler |
| `start_span` | `fn(&self, name: Text) -> Span` | En içteki açık span'i (veya yığın boşsa yeni bir kökü) otomatik olarak üstlenerek bir span başlatır ve içi değiştirilebilir (interior-mutable) LIFO yığınına iter |
| `end_span` | `fn(&self, span: Span)` | `span.end()` çağırır ve `span.context().span_id()` ile eşleşen en içteki yığın girdisini kaldırır (sıra dışı sonlandırmalar iç span'leri açık bırakır) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | En içteki açık span üzerinde bir `Text` özniteliği ayarlar |
| `add_event` | `fn(&self, name: Text)` | En içteki açık span'e zaman damgalı bir olay ekler |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | En içteki açık span'in 32-hex W3C iz kimliğini veya `Maybe.None` döndürür |

## Sınırlar ve başarım bütçeleri {#limits-and-performance-budgets}

| Sabit / Sınır | Modül | Değer |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | `AttributeSet` başına 128 |
| `SPAN_EVENT_LIMIT` | `span` | `Span` başına 128 |
| `SPAN_LINK_LIMIT` | `span` | `Span` başına 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| `BatchConfig.default()` kuyruk / toplu iş / gecikme / zaman aşımı | `processor` | 2048 / 512 / 5 s / 30 s |

Tüm sınır zorlamaları, izlenen isteği fırlatmadan veya engellemeden sessizce düşürür. Sıcak yolda kaydetmeyen veya sonlanmış span'ler tek bir `Bool` denetimi ve tek bir atomik yükleme ile kısa devre yapar; kayıt değişiklikleri span başına muteksi alır ve yukarıdaki sınırlarla kısıtlı yazmada-kopyalama (copy-on-write) gerçekleştirir; tutamaç dağıtımı doğrudan bir varyant eşlemesine derlenir.

## Sınırlamalar {#current-limitations}

1. **Özel (`*Custom`) iş hattı aşamaları henüz çağrılamaz.** Protokol-nesnesi dağıtımı (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) VBC yorumlayıcısında henüz çalışmamaktadır: özel bir aşamayı oluşturmak ve yapılandırmak başarılı olur ancak çağırmak panikler. Protokol-nesnesi dağıtımı gelene kadar kapalı-dünya ağaç içi tutamaçları kullanın.
2. **`SpanProcessor.on_start` canlı `Span` yerine `&SpanContext` alır.** İşlemciler span başlangıçlarını gözlemleyebilir ancak `on_start` sırasında span özniteliklerini yerinde değiştiremez.
3. **Ağaç içi dışa aktarıcılar `noop`, `stdout`, `in_memory` ve `file` şeklindedir.** Aktarım protokolü dışa aktarıcıları (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) ağaç dışında `SpanExporter` arkasında yer alır ve 1. sınırlamayı miras alır. `FileExporter` toplu iş başına oku-ekle-yaz kullanır ve yüksek hacimli üretim akışlarından ziyade geliştirme/test hacimleri için tasarlanmıştır.
4. **`TracerHandle.start_span` üzerinde açık üst belirleme.** Doğrudan `TracerHandle.start_span` çağrıları açık bir `&SpanContext` üstü gerektirir; bir görev içinde otomatik LIFO geçerli-span üstlenmesi için `Tracer` DI bağlamı aracılığıyla `TracingTracer` kullanın.
5. **Kısmi yerel AOT eşdeğerliği ve toplu iş çalışanı kapsamı.** Tanımlayıcı, bağlam, span ve örnekleyici paketleri AOT altında geçer; tam yerel eşdeğerlik ve asenkron toplu iş çalışanı kapsamı kısmi kalır.

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Uçtan uca teslimat iş hattı | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## Ayrıca bkz. {#see-also}

- [`core.metrics`](./metrics.md) — olay bazlı izlemeyi tamamlayan toplu enstrümantasyon.
- [`core.context`](./context.md) — `Tracer` bağlam dikişini barındıran bağımlılık enjeksiyonu sistemi.
- [`core.net`](./net.md) — W3C Trace Context başlıklarının servisler arasında yayıldığı ağ yığını.
