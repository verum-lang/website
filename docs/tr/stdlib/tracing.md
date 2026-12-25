---
title: "core.tracing — dağıtık izleme (OpenTelemetry uyumlu)"
description: "Tanımlayıcılar, span bağlamları, span'ler, örnekleyiciler, işlemciler, dışa aktarıcılar ve W3C Trace Context yayılımı — Verum çerçevelerinin ve sürücülerinin enstrümantasyon için dayandığı temel katman."
status: partial
locale: "tr"
canonicalId: "stdlib/tracing"
canonicalSha256: "8216ada8e674812d"
slug: "/tr/docs/stdlib/tracing"
---

# `core.tracing` — dağıtık izleme {#core-tracing-distributed-tracing}

OpenTelemetry uyumlu izleme temel birimleri. `core.tracing` modülü;
tanımlayıcılar, span bağlamları, span'ler, örnekleyiciler, işlemciler,
dışa aktarıcılar ve W3C Trace Context kablo biçimini (wire format)
sağlar. Platform için tek izleme alt katmanı olarak tasarlanmıştır:
her katmandan gelen span'lerin tek bir izde (trace) birleşebilmesi için
sunucu ara yazılımının (Weft), veritabanı sürücülerinin ve RPC
katmanlarının bu arayüz üzerinden enstrümantasyon yapması beklenir.

Modül, OpenTelemetry'nin **API** (enstrümantasyon kodunun dokunduğu
türler: `Span`, `SpanContext`, öznitelikler) ve **SDK** (yapılandırılabilir
iş hattı: örnekleyici → işlemci → dışa aktarıcı, bir `TracerProvider`
üzerinden bağlanır) ayrımını izler.

İş hattı aşamaları **tutamak numaralandırmaları (handle enums)** —
`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`,
`IdGeneratorHandle`, `TracerHandle` — aracılığıyla seçilir; bunlar
ağaç içi her gerçeklemeyi kapsayan kapalı varyant türleridir ve her
birinin karşılık gelen açık protokolün (`Sampler`, `SpanProcessor`,
`SpanExporter`, `IdGenerator`) kullanıcı gerçeklemesini taşıyan bir
`…Custom` varyantı vardır. Tutamaklar statik olarak dağıtılır;
`…Custom` varyantları, protokol nesnesi dağıtımı için ileriye dönük
uyumluluk ek yeridir (bkz. [Sınırlamalar](#current-limitations)).

## Belirtim uyumu {#spec-alignment}

| Belirtim | Kapsam |
|----------|--------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API'si, `SpanKind`, durum, öznitelikler, olaylar, bağlantılar |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Örnekleyici / işlemci / dışa aktarıcı iş hattı |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP başlık kodlaması |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Süreç genelindeki öznitelikler (`service.name`, `service.version`) |

## Modül düzeni {#module-layout}

| Alt modül | Açık arayüz |
|-----------|-------------|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, `IdGenerator` protokolü, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — süreç genelindeki öznitelikler |
| `core.tracing.data` | Donmuş veri katmanı: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | `Sampler` protokolü, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, fabrika işlevleri |
| `core.tracing.exporter` | `SpanExporter` protokolü, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | `SpanProcessor` protokolü, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (canlı tutamak), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` protokolü, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | `TextMapPropagator` protokolü, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Düz `core.tracing.*` ad alanı bu arayüzün tamamını yeniden dışa aktarır;
yukarıdaki alt modül yolları bu sayfada kullanılan kanonik biçimdir.

## İş hattı {#pipeline}

```mermaid
flowchart LR
    I["Enstrümantasyon"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|toplu dışa aktarım| E[ExporterHandle]
    E --> Back[("Arka Uç")]
```

SDK, her birinin bağımsız olarak değiştirilebilmesi için *karar*
(örnekleyici), *yaşam döngüsü* (işlemci) ve *gönderim* (dışa aktarıcı)
aşamalarını ayırır. Bir `TracerProvider`, bir örnekleyiciye, bir
işlemci listesine (birden fazla olduğunda bir bileşik üzerinden dağıtılır),
bir kimlik üretecine ve bir `Resource` nesnesine sahiptir; dağıttığı her
izleyici bunları paylaşır. `Span.end()`, span'i bir `SpanData` içinde
dondurur ve bağlı işlemciye iletir — bir span'i dışa aktarılabilir kılan
şey onun sonlandırılmasıdır; bir span'i `end()` çağrılmadan düşürmek
tasarım gereği onu kaybeder.

## Kurulum {#setup}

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

Başlangıçta sağlayıcıyı bir kez kurun ve her bileşen için bir izleyici
çözümleyin. Düzenli çıkışta `global_tracer_provider().shutdown(timeout)`
çağrısına bir zaman aşımı geçirin. Küresel kayıt defteri, kurulu
sağlayıcıya paylaşılan bir tutamak tutar. `global_tracer_provider()`
çağrılarının yinelenmesi aynı sağlayıcıya tutamaklar döndürür. Her
`get_tracer(name, version)` çağrısı, mutex altında seçilen sağlayıcıyı
kullanarak o kapsam ve sürüm için bir izleyici oluşturur.

* Yerine yeni bir sağlayıcı kurmak, önceki sağlayıcıyı ve izleyicilerini
  hâlâ tutan çağırıcılar için kullanılabilir bırakır. Arabelleğe alınmış
  span'leri boşaltmak için önceki sağlayıcıda `shutdown` çağırın.
* Kurulumdan önce `global_tracer_provider()` yeni bir boş (no-op)
  sağlayıcı döndürür. Boş işlemci listesine sahip bir sağlayıcı, üst
  bağlamları yayan boş izleyiciler oluşturur. Yapılandırılmış bir işlemci
  bir SDK izleyicisi seçer.
* `ProcessorHandle.batch(...)` işçisini `spawn_detached` ile başlatır;
  dolayısıyla toplu dışa aktarım asenkron çalışma zamanını gerektirir.
  `ProcessorHandle.simple(...)` tamamen eşzamanlıdır.

## Tanımlayıcılar {#identifiers}

| Tür | Bayt | Onaltılık basamak | Geçersiz nöbetçi (sentinel) |
|-----|------|-------------------|-----------------------------|
| `TraceId` | 16 | 32 | tamamı sıfır |
| `SpanId`  |  8 | 16 | tamamı sıfır |

Her iki tanımlayıcı da `from_bytes` ile oluşturulan, `as_bytes()` ile
incelenen, `is_invalid()` ile denetlenen ve `Eq` / `Hash` / `Display`
protokol gerçeklemeleriyle karşılaştırılan düz sabit boyutlu bayt
dizileridir (`bytes: [UInt8; 16]` / `[UInt8; 8]`); `Display` kanonik
küçük harfli onaltılık gösterimi üretir.

Onaltılık kodek:

* `to_hex()`, `traceparent` başlığı tarafından kullanılan kanonik küçük
  harfli biçimi (32 / 16 karakter) üretir.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` büyük veya küçük harfli
  basamakları kabul eder ve yanlış uzunlukta ya da onaltılık olmayan
  herhangi bir baytta `Maybe.None` döndürür.

Üretim — `generate_trace_id()` / `generate_span_id()`:

* Tanımlayıcılar platform CSPRNG içselinden (intrinsic) 64 bitlik
  sözcükler çeker — RFC 9562 UUID'lerinin kullandığı kaynakla aynıdır —
  bu nedenle gerçekten rastgeledir, W3C Trace Context Level 2 rastgelelik
  beklentisini karşılar ve `TraceIdRatio`'nun anahtar olarak kullandığı
  düşük bitlere düzgün şekilde yayılır.
* Yine de bir iz veya span kimliğini asla bir güvenlik belirteci (token)
  olarak kullanmayın. Farklı bir şemaya (X-Ray biçimleri, tohumlanmış
  test akışları) gereksinim duyan dağıtımlar özel bir üreteç kurar:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` kaynağı seçer:
`default_id_generator()` (SplitMix64 akışı) veya
`custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
([Sınırlamalar](#current-limitations) altındaki özel aşama notuna bakın).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext`, bir span'in yayılıma uygun kimliğidir:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — "üst yok" nöbetçisi (tamamı sıfır kimlikler).
* `is_valid()` — yalnızca ve yalnızca her iki kimlik de sıfırdan farklıysa `true`.
* `is_remote()` — bağlam süreç içinde oluşturulmak yerine gelen
  başlıklardan çıkarıldığında `true`.
* `is_sampled()` — `flags.is_sampled()` için kısaltma.
* `clone()` kimlikleri ve bayrakları kopyalar ve `trace_state` girdilerini
  derin kopyalar (yaygın boş durumda ucuzdur).

`TraceFlags` tek W3C bayrak baytını sarmalar: bit 0 *örneklendi*
(sampled), 1–7. bitler ayrılmıştır. `with_sampled(Bool)` güncellenmiş bir
kopya döndürür; `to_byte()` başlık kodlayıcısını besler.

`TraceState`, W3C §3.3 satıcı listesidir — değiştirme anında belirtim
sınırlarının uygulandığı sıralı `key=value` üyeleri:

| Sınır | Değer |
|-------|-------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` değişmez (immutable) tarzdadır: `with(key, value)` aynı
anahtara sahip önceki üyeyi değiştirerek üyenin **başına eklendiği**
(W3C uyarınca en son değiştiren ilk sırada gelir) yeni bir durum döndürür.
Aşırı büyük anahtarlar/değerler veya dolu bir liste durumu değiştirmeden
bırakır. `get(&key)` ilk eşleşmeyi döndürür.

## Öznitelikler {#attributes}

`AttributeValue`, OpenTelemetry değer biçimlerini kapsar — dört skaler
artı dört homojen dizi:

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

`kind()`, yapı bozumu (destructuring) yapmadan biçime göre dağıtım yapan
dışa aktarıcılar için eşleşen `AttributeKind` etiketini (`KText`, `KBool`,
…) döndürür. `AttributeValue` ve `AttributeSet`, `Eq` gerçekler (küme
için sıraya duyarlıdır — ekleme sırası sözleşmesinin parçasıdır).

`AttributeSet`, ekleme sıralı bir anahtar/değer derlemidir:

* `set(key, value) -> Bool`, anahtar varsa yerinde değiştirir, yoksa sona
  ekler. `ATTRIBUTE_COUNT_LIMIT` (128) girdiye ulaşıldığında `false`
  döndürür ve eklemeyi **sessizce düşürür**: izleme, enstrümantasyon bir
  öznitelik kümesini yanlış boyutlandırdığı için hiçbir isteği başarısız
  kılmaz. Göstergesi, düşürme sayılarını izleyen çağırıcılar içindir.
* `get(&key)` doğrusal ilk-eşleşme taramasıdır — amaçlanan ölçek genel
  amaçlı bir harita değil, OTel span başına öznitelik bütçesidir.
* `entries()` dışa aktarıcılar için sıralı `(Text, AttributeValue)`
  çiftlerini açığa çıkarır.

## `Resource` {#resource}

Bir `Resource`, telemetri üreten varlığı tanımlar ve sağlayıcının
izleyicilerinin başlattığı her span'e eklenir (kopyalanmaz, paylaşılır).

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — yaygın `service.name` +
  `service.version` çifti.
* `Resource.empty()`, `Resource.from_attributes(set)` — açık biçimler.
* `merge(&other)` — anahtar çakışmasında `other`'ın özniteliklerinin
  kazandığı ve `other`'ın `schema_url` alanı mevcutsa öncelik aldığı
  birleştirilmiş bir kaynak döndürür (OTel SDK birleştirme kuralı uyarınca).
* `Eq`, öznitelik kümelerini değere göre (ekleme sırasıyla anahtarlar VE
  değerler) artı `schema_url` alanını karşılaştırır.

## Span'ler {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // varsayılan — belirli bir rol yok
    | KindClient     // giden istek
    | KindServer     // gelen istek
    | KindProducer   // asenkron teslimat için ileti yayma
    | KindConsumer;  // asenkron teslimattan ileti alma
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Kurucular: `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. Sonuç kesin olarak bilinmedikçe `Unset`
bırakın — aksi hâlde arka uçlar durumu protokol anlambiliminden çıkarır.
`set_status`, OTel geçiş kafesini (lattice) uygular:

| Mevcut | `Ok` istendi | `Error` istendi |
|--------|--------------|-----------------|
| `Unset` | uygulanır | uygulanır |
| `Ok`    | yoksayılır | uygulanır |
| `Error` | yoksayılır | yoksayılır (nihai) |

### Bir span başlatma {#starting-a-span}

`start_span` tam argüman kümesini alır — ad, tür (kind), başlangıç
öznitelikleri, bağlantılar ve açık bir üst bağlam. Varsayılanlanmış
parametre yoktur; boş değerleri açıkça geçirin:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // veya gelen başlıklardan çıkarılmış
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

Kaydeden bir span için SDK izleyicisi:

1. üst bağlam geçerliyse üstün `TraceId` değerini devralır, aksi hâlde
   yeni bir tane üretir;
2. yeni bir `SpanId` üretir;
3. örnekleyiciye danışır;
4. karar `RecordAndSample` ise *örneklendi* bayrağını ayarlar ve
   örnekleyicinin döndürdüğü `TraceState` değerini benimser;
5. `Drop` durumunda, **geçerli bağlamı hâlâ taşıyan, kayıt yapmayan bir
   span** döndürür — `traceparent` sürekliliği örneklenmeyen atlamalar
   boyunca korunur;
6. üst bağlam geçerliyse `parent_span_id` değerini kaydeder;
7. hem monotonik başlangıç anını hem de duvar saati (wall-clock) başlangıç
   zamanını (dışa aktarım çapası) yakalar;
8. paylaşılan `Resource` nesnesini ve izleyicinin enstrümantasyon
   kapsamını/sürümünü damgalar;
9. sağlayıcının işlemcilerinde `on_start(&context, parent)` çağrısını yapar.

### Canlı bir span'i değiştirme {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // özniteliklerle
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Eşzamanlılık ve yaşam döngüsü anlambilimi:

* `Span.clone()` aynı kayda başka bir tutamak döndürür. Her tutamak
  yayılım için değişmez bağlamı taşır. Kaydeden bir span'i biçimlendirmek,
  geçerli adını okumak için durumunu kısaca kilitler.
* Her tutamak yeniden adlandırmaları ve tamamlanmayı gözlemler. Bir
  span'i sonlandırmak verileri kilidi altında mühürler. Öznitelik, ad ve
  olay kaydetmeye yönelik sonraki girişimlerin hiçbir etkisi olmaz.
* `is_recording()` kilitsizdir.
* Span başına sınırlar: `SPAN_EVENT_LIMIT` = 128 olay,
  `SPAN_LINK_LIMIT` = 128 bağlantı, öznitelik sınırı `ATTRIBUTE_COUNT_LIMIT`.
  Sınır aşan eklemeler sessizce düşürülür.
* `record_exception(type, message)`, `exception.type` ve
  `exception.message` öznitelikleriyle bir `"exception"` olayı yayar.
* `span.context()`, span'in yaşamının herhangi bir noktasında kilitleme
  olmadan `SpanContext` kopyasını döndürür.

### Bir span'i sonlandırma {#ending-a-span}

```verum
span.end();                    // şimdi dondur + işlemciye teslim et
span.end_at(explicit_instant); // yeniden oynatma / testler
```

`end()` geçerli anı kaydeder. `end_at(instant)` sağlanan anı kullanır.
Herhangi bir tutamaktan gelen ilk çağrı span'i mühürler ve değişmez
`SpanData` nesnesini işlemciye aktarmadan önce kilidini serbest bırakır.
Bir klon üzerinden yapılan çağrılar dahil sonraki çağrılar hemen döner.
Son ad biçimlendirme için erişilebilir kalır.

`SpanData` dışa aktarılan biçimdir: ad, bağlam, `parent_span_id`, tür,
monotonik başlangıç/bitiş anları (`duration()` türetilir), duvar saati
`start_system_time()` / `end_system_time()` çapaları, öznitelikler,
olaylar, bağlantılar, son durum, paylaşılan `Resource` ve enstrümantasyon
kapsamı/sürümü. İşlemciler ve dışa aktarıcılar yalnızca `SpanData`
tüketir.

## Örnekleyiciler {#samplers}

Başlangıç tabanlı (head-based) örnekleme, `start_span` anında span'in
kaydedilip kaydedilmeyeceğine ve dışa aktarılıp aktarılmayacağına karar
verir.

```verum
public type SamplingDecision is
    | Drop             // kaydedilmez, dışa aktarılmaz (bağlam yine de yayılır)
    | RecordOnly       // yerel inceleme için kaydedilir, asla dışa aktarılmaz
    | RecordAndSample; // kaydedilir VE dışa aktarılır (örneklendi bayrağını ayarlar)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // yeni span'in bağlamı tarafından benimsenir
};
```

`SamplerHandle` örnekleyiciyi seçer; fabrika işlevleri standart olanları
oluşturur:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Tutamak | Karar kuralı |
|---------|--------------|
| `always_on()` | Her zaman `RecordAndSample` |
| `always_off()` | Her zaman `Drop` |
| `trace_id_ratio(r)` | İz kimliğine göre belirlenimci: kimliğin düşük 63 biti `r · 2^63` değerinin altına ölçekleniyorsa örneklenir; özdeş iz kimlikleri her zaman anlaşır ve `r = 1.0` tamdır (taşma köşe durumu yoktur) |
| `parent_based(root)` | Kök span'ler `root`'a danışır; alt span'ler üstün örneklendi bayrağını izler (OTel varsayılan bağlantısı: örneklenen üstler → açık, örneklenmeyenler → kapalı) |
| `custom_sampler(shared_dyn)` | Kullanıcı `Sampler` gerçeklemesi — özel aşama notuna bakın |

`with_sampler` çağrılmadığında kurucunun varsayılanı
`parent_based(always_on())` olur — üstü izle, tüm yerel kökleri örnekle.

`Sampler` protokol sözleşmesi **saftır (pure)**: `should_sample`, span'i
hangi iş parçacığı başlatırsa başlatsın satır içi çalıştığı için yan
etkisiz olmalıdır. `TraceIdRatio`, OTel tutarlı olasılık rehberliği
uyarınca iz kimliğinin DÜŞÜK 8 baytını (63 bite maskelenmiş) anahtar
olarak kullanır — bunlar W3C Trace Context Level 2'nin rastgele olarak
belirlediği ve varsayılan kimlik üretecinin rastgeleleştirdiği aynı
baytlardır.

## İşlemciler {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` aşamayı seçer:

| Tutamak | Kip | Ne zaman kullanılır |
|---------|-----|---------------------|
| `ProcessorHandle.simple(exporter)` | Eşzamanlı — `on_end` örneklenen her span'i tekli bir toplu iş olarak dışa aktarır | Geliştirme, testler, düşük hacimli araçlar |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Sınırlı kanal + ayrılmış işçi görevi | Üretim iş yükleri |
| `ProcessorHandle.composite(children)` | Dağıtım (fan-out); her alt öğe kendi `SpanData` kopyasını alır; sonuçlar ilk-hata-kazanır biçiminde birleştirilir | Çoklu havuzlar (sinks) |
| `ProcessorHandle.noop()` | Her şeyi atar | Yapısal varsayılan |
| `ProcessorHandle.custom(shared_dyn)` | Kullanıcı `SpanProcessor` gerçeklemesi — özel aşama notuna bakın | — |

Dışa aktarıcılar yalnızca **örneklenmiş** span'leri alır: hem `simple` hem
de `batch`, OTel SDK sözleşmesi uyarınca `on_end` içinde örneklenmemiş
(`RecordOnly`) span'leri atlar.

`BatchProcessor` yapılandırması:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // sınırlı kanal kapasitesi; varsayılan 2048
    scheduled_delay: Duration,     // boşaltma aralığı; varsayılan 5 sn
    max_export_batch_size: Int,    // dışa aktarım eşiği; varsayılan 512
    export_timeout: Duration,      // dışa aktarıcı flush/shutdown için teslim süresi; varsayılan 30 sn
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end`, örneklenen bir span'i çağırıcısını engellemeden kuyruğa alır.
Dolu bir kuyruk `BatchProcessor.dropped_spans()` değerini artırır. Arka
plan görevi `max_export_batch_size` değerinde veya `scheduled_delay`
süresi dolduğunda dışa aktarım yapar. İşlemcinin süresi boyunca bir
alıcıyı elinde tutar.

`force_flush(timeout)` ve `shutdown(timeout)` bir istek kuyruğa alır ve
dışa aktarıcının bunu onaylamasını bekler. Çağırıcı iş parçacığı beklerken
bu işlemciyi ilerletebilir. Her iki işlem de kuyruğa alma ve onay
arasında tek bir son tarih (deadline) kullanır. Bu son tarihte dolu olan
bir kuyruk `QueueFull`, yanıtlanmamış bir istek `Timeout` ve kapalı bir
işlemci `ShutDown` döndürür.

## Dışa aktarıcılar {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` havuzu seçer:

| Tutamak | Davranış |
|---------|----------|
| `ExporterHandle.noop()` | Her şeyi atar |
| `ExporterHandle.stdout()` | Span başına bir insan tarafından okunabilir satır; bir mutex eşzamanlı toplu işleri sıraya sokar |
| `ExporterHandle.in_memory(exp)` | Klonlar bir çıktı arabelleğini paylaşır. `lines_len()` girdilerini sayar ve `take_text()` bunları boşaltır. |
| `ExporterHandle.custom(shared_dyn)` | Kullanıcı `SpanExporter` gerçeklemesi — özel aşama notuna bakın |

`ExporterHandle.stdout()` satır biçimi:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

`shutdown` sonrasındaki dışa aktarımlar `ExportErrorKind.ShutDown` ile
başarısız olur. Kablo protokolü dışa aktarıcıları (OTLP/gRPC, OTLP/HTTP,
Jaeger, Zipkin, satıcı biçimleri) tasarım gereği ağaç dışındadır:
`core.tracing` içinde dağıtılmak yerine ayrı `cog`'larda yaşarlar ve bu
üç yöntemli protokolü gerçeklerler.

### Yapılandırılmış iş hattı hataları {#structured-pipeline-errors}

Her aşama `TraceExportResult` üzerinden rapor verir:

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

Kurucular yeniden denenebilirlik sözleşmesini sabitler (`timeout` /
`transport` / `queue_full` yeniden denenebilir; `serialization` /
`shut_down` / `internal` kalıcıdır). `TraceExportResult.combine(other)`
çok aşamalı sonuçları ilk-hata-kazanır biçiminde birleştirir —
sağlayıcının `force_flush` / `shutdown` yöntemleri ve bileşik işlemci
bunu kullanır.

## W3C Trace Context yayılımı {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext`, `traceparent` / `tracestate` başlık çifti üzerindeki
kanonik gerçeklemedir:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Sunucu tarafı — gelen başlıklar → üst SpanContext
let parent = prop.extract(&request_headers);   // is_remote == true

// İstemci tarafı — giden başlıklar
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Başlık biçimi:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Kodek anlambilimi:

* **Inject**, geçersiz bir bağlam için hiçbir şey yazmaz; `tracestate`
  yalnızca boş olmadığında yayılır.
* **Extract**, başlık adlarını ASCII-büyük/küçük-harf-duyarsız olarak
  eşleştirir, katı şekilde ayrıştırır (tam olarak 55 bayt, sürüm
  bire bir `"00"`, sabit konumlarda tireler, büyük/küçük harf duyarsız
  onaltılık basamaklar), W3C zorunluluğu gereği tamamı sıfır olan iz
  veya span kimliklerini reddeder ve herhangi bir biçim bozukluğunda
  `SpanContext.invalid()` döndürür — çağırıcılar yalnızca `is_valid()`
  üzerinden dallanır. Çıkarılan bağlamlar `is_remote = true` olarak
  işaretlenir.
* **`tracestate` ayrıştırması**, her üyenin etrafındaki isteğe bağlı
  boşlukları kırpar, başlığı başarısız kılmak yerine bozuk üyeleri
  atlar, kabul edilen üyeleri kesin olarak 32 ile sınırlar ve kötü
  niyetli bir üst akışın sınırsız durum kaçırmasını önlemek için 4096
  bayttan uzun başlıkları doğrudan yoksayar.

Tam bir başlık haritasının devrede olmadığı uç noktalarda yararlı olan
tek başlıklı kolaylık işlevleri:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // ctx geçersiz olduğunda ""
let ctx2 = extract_traceparent(&value);       // ayrıştırma hatasında geçersiz bağlam
```

## Bağlam sistemi entegrasyonu {#context-system-integration}

`core.context.standard`, somut bir izleyici adı vermeden izleme isteyen
kodlar için bağımlılık enjeksiyonu ek yeri olan bir `Tracer` **bağlamı**
bildirir:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

Bağlamın `Span` türü **bizzat** `core.tracing.span.Span` türüdür —
paralel bir tanım yoktur. Testler bir taklit (mock) sağlar; üretim ise
`core.tracing.get_tracer(...)` işlevine devreden bir sağlayıcı kurar.
`core.tracing` içinde bağlamı küresel `TracerProvider`'a bağlayan hazır
bir üretim sağlayıcısı gelmez; bu nedenle uygulamalar bu devri doğrudan
bağlar. Bağlam sisteminin kendisi için [`stdlib/context`](/tr/docs/stdlib/context)
sayfasına bakın.

## Sınırlar referansı {#limits-reference}

| Sabit | Modül | Değer |
|-------|-------|-------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | `AttributeSet` başına 128 |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Toplu iş kuyruğu / toplu iş boyutu / gecikme / dışa aktarım zaman aşımı | `processor` | 2048 / 512 / 5 sn / 30 sn (varsayılanlar) |

Tüm sınır uygulamaları *sessiz düşürme* biçimindedir — enstrümantasyon
asla istisna fırlatmaz, asla engellemez, izlenen isteği asla başarısız
kılmaz. Gözlemlenebilir tek göstergeler `AttributeSet.set`'in Bool dönüş
değeri ve `BatchProcessor.dropped_spans()` işlevidir.

## Başarım notları {#performance-notes}

Sıcak yol (hot path) için tasarım bütçeleri:

| İşlem | Maliyet modeli |
|-------|----------------|
| `generate_trace_id` / `generate_span_id` | platform içseli üzerinden iki / bir CSPRNG sözcük çekimi |
| Kaydetmeyen / sonlanmış bir span üzerinde değiştirici | bir Bool denetimi + bir gevşek (relaxed) atomik okuma, anında dönüş — kilit yok |
| Kaydeden bir span üzerinde değiştirici | mutex edinme + yazmada kopyala (copy-on-write) durum güncellemesi (span başına sınırlarla kısıtlı) |
| `tracer.start_span` | bir `SpanInner` + bir `Shared<Mutex<…>>` ayırması + satır içi örnekleyici eşleşmesi + bir duvar saati okuması |
| Toplu `on_end` | sınırlı bir kanalda tek `try_send` |
| Tutamak dağıtımı (örnekleyici / işlemci / dışa aktarıcı) | bir varyant eşleşmesi — dinamik arama yok |
| `W3CTraceContext.inject` | iki başlık dizesine sabit genişlikli onaltılık kodlama |
| `SpanContext.clone()` | kimlikleri + bayrakları kopyalar; trace-state girdilerini derin kopyalar (genellikle sıfır) |

## Sınırlamalar {#current-limitations}

1. **Özel (`…Custom`) iş hattı aşamaları çağrılamaz.**
   Protokol nesnesi dağıtımı (`Shared<dyn Sampler>` ve benzerleri) VBC
   yorumlayıcısında henüz gerçeklenmemiştir: özel bir aşamayı oluşturmak
   ve yapılandırmak çalışır ancak ona yapılan ilk çağrı panikler. Kapalı
   dünya tutamak varyantları ağaç içi her aşamayı kapsar; üçüncü taraf
   örnekleyiciler, işlemciler ve dışa aktarıcılar çalışabilmeden önce
   protokol nesnesi dağıtımını gerektirir.
2. **`SpanProcessor.on_start` canlı `Span` yerine span'in bağlamını
   alır** — özel işlemciler span başlangıçlarını gözlemleyebilir ancak
   span'i yerinde zenginleştiremez.
3. **Ağaç içi dışa aktarıcılar `noop`, `stdout` ve `in_memory` ile
   sınırlıdır.** OTLP ve satıcı dışa aktarıcıları `SpanExporter`
   protokolünün arkasındaki ayrı `cog`'lardır ve 1. sınırlamayı
   devralır.
4. **Süreç içi "geçerli span" yayılımı yoktur.** Üst-alt ilişkilendirme
   açıktır — üst `SpanContext`'i `start_span` çağrısına geçirin; W3C
   başlıkları üzerinden süreçler arası yayılım tam olarak desteklenir.
5. **`Tracer` DI bağlamının yerleşik bir üretim sağlayıcısı yoktur** —
   uygulamalar bunu doğrudan `get_tracer`'a köprüler.
6. **Toplu işçi çalışma zamanı davranışı ve AOT katmanının bazı bölümleri
   kısmi uyumluluk kapsamına sahiptir.** Tanımlayıcı, bağlam, span ve
   örnekleyici paketleri AOT altında geçer; kalan paketler kısmi
   durumunu korur.

## Ayrıca bakınız {#see-also}

- [`stdlib/metrics`](/tr/docs/stdlib/metrics) — toplu enstrümantasyon;
  olay başına izleri tamamlar.
- [`stdlib/context`](/tr/docs/stdlib/context) — `Tracer` DI ek yerini
  barındıran bağlam sistemi.
- [`stdlib/net/weft`](/tr/docs/stdlib/net/weft/overview) — bu modülün
  enstrümantasyon için tasarlandığı sunucu tarafı ara yazılım katmanı.
