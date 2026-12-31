---
sidebar_position: 44
title: "core.tracing — tracciamento distribuito (compatibile con OpenTelemetry)"
description: "Identificatori compatibili con OpenTelemetry, contesti di span, span attivi, campionatori, processori, esportatori (noop, stdout, in-memory, file), propagazione W3C Trace Context e il provider di contesto TracingTracer."
status: partial
status_detail: "Le suite di conformità sotto interprete passano su tutti i 12 sottomoduli in core-tests/tracing (stable per id, attribute, context, resource, span, sampler, exporter, processor e pipeline; partial per propagation, provider e tracer). Gli stadi personalizzati tramite protocol-object, i percorsi a runtime del worker batch e la piena parità nativa AOT restano parziali."
locale: "it"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/it/docs/stdlib/tracing"
---

# `core.tracing` — tracciamento distribuito {#core-tracing-distributed-tracing}

**Livello:** Anello 3 (`runtime`) · **Mount:** `mount core.tracing.*;` oppure per singolo sottomodulo `mount core.tracing.<submodule>.*;`

`core.tracing` fornisce il substrato di tracciamento compatibile con
OpenTelemetry di Verum: identificatori a 128 bit/64 bit, propagazione W3C Trace
Context, handle `Span` attivi, campionatori head-based, processori sincroni e in
batch, esportatori integrati (`NoopExporter`, `StdoutExporter`, `InMemoryExporter`,
`FileExporter`) e il provider di produzione `TracingTracer` per
`core.context.standard.Tracer`.

Il modulo separa l'**API** (i tipi toccati dal codice di strumentazione: `Span`,
`SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`)
dall'**SDK** (la pipeline configurabile campionatore → processore → esportatore
configurata tramite `TracerProvider`). Gli stadi della pipeline smistano
staticamente tramite enum di handle chiusi (`SamplerHandle`, `ProcessorHandle`,
`ExporterHandle`, `IdGeneratorHandle` e `TracerHandle`); i primi quattro dispongono di una
variante di escape `*Custom` per implementazioni di protocollo dell'utente (vedi
[Limitazioni](#current-limitations)), mentre `TracerHandle` smista tra `ThSdk(Shared<SdkTracer>)` e `ThNoop(NoopTracer)`.

## Scegliere un componente di tracciamento {#choosing-a-tracing-component}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Creare span, allegare attributi/eventi/collegamenti e registrare lo stato nel codice strumentato | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Controllare i tassi di campionamento head-based o l'ereditarietà basata sul padre | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Inoltrare gli span conclusi in modo sincrono, in batch o verso più sink | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Emettere gli span su stdout, cattura di test in memoria, file oppure scartarli | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| Propagare gli header W3C `traceparent`/`tracestate` o collegare `core.context.standard.Tracer` | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Raccogliere contatori aggregati, gauge e istogrammi di latenza anziché tracce per singola richiesta | [`core.metrics`](./metrics) | Modulo fratello di telemetria |

## Allineamento alle specifiche {#spec-alignment}

| Specifica | Ambito |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, reticolo di stato, attributi, eventi, collegamenti |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Pipeline di campionatore, processore, esportatore e `TracerProvider` |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Codec per gli header HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Attributi a livello di processo (`service.name`, `service.version`, `schema_url`) |

## Struttura del modulo {#module-layout}

| Sottomodulo | Superficie pubblica |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protocollo `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — attributi di telemetria a livello di processo |
| `core.tracing.data` | Livello dati congelato e implementazioni principali: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | Protocollo `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | Protocollo `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | Protocollo `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (handle attivo), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Protocollo `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — provider di produzione che collega `core.context.standard.Tracer` al `TracerProvider` globale |
| `core.tracing.propagation` | Protocollo `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Il namespace ombrello `core.tracing.*` riesporta questa superficie primaria,
inclusi `FileExporter` e `TracingTracer`.

## Avvio rapido {#quick-start}

Costruisci un `TracerProvider` locale, avvia uno `Span` campionato con attributi, esegui il round-trip del relativo header W3C `traceparent`, impostane lo stato e arresta la pipeline in modo pulito:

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

## Pipeline {#pipeline}

```mermaid
flowchart LR
    I[Strumentazione] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|esporta batch| E[ExporterHandle]
    E --> Back[(Backend)]
```

Un `TracerProvider` possiede un campionatore, un processore opzionale (distribuito
a ventaglio tramite `CompositeProcessor` quando sono registrati più processori),
un generatore di ID e una `Resource` condivisa. La chiusura di uno span tramite
`Span.end()` lo congela in `SpanData` e lo consegna al processore associato; il
drop di uno span senza chiamare `end()` lo scarta per progettazione.

## Configurazione {#setup}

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

Installa un provider una volta all'avvio e risolvi un tracer una volta per
componente:

- L'installazione di un provider sostitutivo lascia utilizzabili il provider
  precedente e gli eventuali tracer già distribuiti; chiama prima
  `shutdown(timeout)` sul provider precedente se detiene span in buffer.

### Scegliere un exporter {#choosing-an-exporter}

| Exporter | Costruttore dell'handle | Ideale per |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Benchmark di produzione o telemetria disabilitata con overhead minimo |
| `StdoutExporter` | `ExporterHandle.stdout()` | Sviluppo CLI locale e raccoglitori di log per container |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Test unitari e di integrazione che verificano gli esatti `SpanData` esportati |
| `FileExporter` | `ExporterHandle.file(path)` | Acquisizione offline delle tracce in file JSONL o di log locali |
- Prima che qualsiasi provider venga installato, `global_tracer_provider()`
  restituisce un nuovo provider no-op. Un provider con zero processori crea
  handle `NoopTracer` che propagano comunque contesti padre validi.
- `ProcessorHandle.batch(...)` e `ProcessorHandle.batch_with(...)` avviano un
  worker in background con `spawn_detached` e pertanto richiedono un runtime
  asincrono attivo. `ProcessorHandle.simple(...)` è sincrono.

## Identificatori (`core.tracing.id`) {#identifiers-core-tracing-id}

| Tipo | Byte | Cifre esadecimali | Sentinella non valida |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | tutto-zero |
| `SpanId` | 8 | 16 | tutto-zero |

Entrambi i tipi avvolgono array di byte a dimensione fissa (`[UInt8; 16]` e
`[UInt8; 8]`), si costruiscono tramite `from_bytes` o `invalid()`, si ispezionano
tramite `as_bytes()` e `is_invalid()`, convertono tramite `to_hex()` (minuscolo)
e `from_hex(&[Byte]) -> Maybe<Self>` (esadecimale insensibile alle maiuscole,
restituisce `Maybe.None` su lunghezza errata o byte non esadecimali) e implementano
`PartialEq`, `Eq`, `Hash`, `Display` (esadecimale minuscolo canonico) e `Debug`.

### Generazione degli ID {#id-generation}

`generate_trace_id()` e `generate_span_id()` estraggono parole a 64 bit
dall'intrinseco CSPRNG della piattaforma (`@intrinsic("random_u64")`) — la
stessa sorgente di entropia utilizzata dagli UUID RFC 9562 — garantendo un
output non nullo e una distribuzione uniforme sui 63 bit bassi usati da
`TraceIdRatio`. Ciò nonostante, non trattare gli ID di traccia o di span come
token di sicurezza.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` seleziona `default_id_generator()` (`DefaultIdGenerator`, che
delega alle funzioni CSPRNG di piattaforma `generate_trace_id()` /
`generate_span_id()`) oppure `custom_id_generator(Shared<dyn IdGenerator>)`
(soggetto alla limitazione degli stadi personalizzati riportata sotto).

## `SpanContext`, `TraceFlags` e `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` è la sentinella tutto-zero «nessun genitore»;
  `is_valid()` è `true` sse sia `trace_id` sia `span_id` sono non nulli.
- Gli accessor (`trace_id()`, `span_id()`, `flags()`, `trace_state()`,
  `is_remote()`, `is_sampled()`) restituiscono copie di proprietà.
- `TraceFlags` avvolge il byte dei flag W3C (`new`, `default`, `sampled`,
  `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` è un elenco di vendor W3C §3.3 in stile immutabile (`empty`,
  `len`, `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`,
  `entries()`, `clone()`). `with` prepone chiavi nuove/aggiornate secondo le
  regole W3C e rifiuta chiavi vuote o voci che superano `TRACESTATE_MAX_KEY_LEN`
  (256), `TRACESTATE_MAX_VALUE_LEN` (256) o `TRACESTATE_MAX_MEMBERS` (32).

## Attributi e `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` copre otto varianti di valori OpenTelemetry: `Text(Text)`,
`Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`,
`BoolArray(List<Bool>)`, `IntArray(List<Int>)` e `FloatArray(List<Float>)`, con
`.kind() -> AttributeKind` (`KText` .. `KFloatArray`) ed `Eq` basata sul valore.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`, `get(&key) -> Maybe<AttributeValue>`,
`set(key, value) -> Bool`, `entries()`, `clone()`) preserva l'ordine di
inserimento e implementa `PartialEq` ed `Eq` (sensibile all'ordine). `set` sostituisce le chiavi
esistenti sul posto e scarta silenziosamente gli inserimenti una volta raggiunto
`ATTRIBUTE_COUNT_LIMIT` (`128`) voci, restituendo `false` affinché la
strumentazione non faccia mai fallire una richiesta tracciata.

`Resource` allega attributi condivisi a livello di processo a ogni span:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Costruttori e metodi: `Resource.empty()`, `Resource.service(&name, &version)`,
`Resource.from_attributes(set)`, `.with_attribute(key, value)`,
`.with_schema_url(url)`, `.merge(&other)` (`other` prevale sui conflitti di
chiave e su `schema_url` non vuoto), `.attributes()`, `.schema_url()`,
`.attributes_count()`, `.clone()` ed `Eq`.

## Span (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` e `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` applica il reticolo di transizione OpenTelemetry:

| Stato attuale | `Ok` richiesto | `Error` richiesto |
| --- | --- | --- |
| `Unset` | applicato | applicato |
| `Ok` | ignorato | applicato |
| `Error` | ignorato | ignorato (finale) |

### Avvio, mutazione e chiusura di uno span {#starting-mutating-and-ending-a-span}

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

Garanzie chiave sul ciclo di vita:

- Gli span esclusi dal campionamento (`SamplingDecision.Drop`) restituiscono uno
  `Span` non registrante dotato di un `SpanContext` valido in modo che gli header
  `traceparent` in uscita preservino la continuità della traccia.
- `Span.clone()` condivide lo stesso stato di registrazione e completamento, e
  `Span` implementa `Display` e `Debug`. `context()` e `is_recording()` sono lock-free.
- I limiti sono applicati silenziosamente: `ATTRIBUTE_COUNT_LIMIT` (128),
  `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` ed `end_at(instant)` sono idempotenti: la prima chiamata sigilla lo
  span sotto lock e rilascia il lock prima di consegnare `SpanData` immutabile
  al processore. Le mutazioni successive e le chiamate a `end()` sono no-op.
- `SpanData` espone accessor di proprietà per `name()`, `context()`,
  `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`,
  `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`,
  `links()`, `status()`, `resource()`, `instrumentation_scope()` e
  `instrumentation_version()`.

## Campionatori (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` ha tre varianti: `Drop` (non registrato, non esportato, il
contesto si propaga comunque), `RecordOnly` (registrato localmente, mai
esportato) e `RecordAndSample` (registrato ed esportato, imposta il flag sampled).

| Factory (`SamplerHandle`) | Regola di decisione |
| --- | --- |
| `always_on()` | `RecordAndSample` incondizionatamente |
| `always_off()` | `Drop` incondizionatamente |
| `trace_id_ratio(r: Float)` | Deterministico sui 63 bit bassi di `TraceId`: campionato sse `key < r * 2^63` (`r >= 1.0` campiona tutto senza overflow) |
| `parent_based(root)` | Gli span radice consultano `root`; gli span figli seguono il flag sampled del genitore (il campionatore predefinito di `TracerProvider` è `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | Implementazione utente di `Sampler` (vedi [Limitazioni](#current-limitations)) |

## Processori (`core.tracing.processor`) {#processors-core-tracing-processor}

| Handle (`ProcessorHandle`) | Modalità | Note |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Sincrona (`SimpleProcessor`) | Esporta ogni span campionato come batch da 1 elemento in `on_end` |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Worker asincrono (`BatchProcessor`) | Canale limitato + task worker distaccato; scarta su coda piena e incrementa `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Fan-out (`CompositeProcessor`) | Clona `SpanData` verso ciascun figlio (l'ultimo ne assume la proprietà); `force_flush` / `shutdown` combinano con logica primo-fallimento-vince |
| `ProcessorHandle.noop()` | No-op | Scarta tutti gli span |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Personalizzata | Implementazione utente di `SpanProcessor` (vedi [Limitazioni](#current-limitations)) |

`BatchConfig.default()` imposta `max_queue_size = 2048`, `scheduled_delay = 5 s`,
`max_export_batch_size = 512` ed `export_timeout = 30 s` (builder:
`with_queue_size`, `with_scheduled_delay`, `with_max_export_batch_size`,
`with_export_timeout`). Sia `SimpleProcessor` sia `BatchProcessor` saltano gli
span non campionati (`RecordOnly`). `force_flush(timeout)` e `shutdown(timeout)`
fungono da barriere di svuotamento con un'unica scadenza condivisa tra
accodamento e conferma del worker, restituendo `QueueFull`, `Timeout` o
`ShutDown` in caso di fallimento.

## Esportatori (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` estende `Send + Sync` con
`export(&self, spans: &List<SpanData>) -> TraceExportResult`,
`force_flush(&self, timeout: Duration) -> TraceExportResult` e
`shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Handle (`ExporterHandle`) | Tipo concreto | Comportamento |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Scarta tutti gli span |
| `ExporterHandle.stdout()` | `StdoutExporter` | Riga leggibile dall'uomo serializzata con mutex per ogni span su stdout |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Buffer condiviso in memoria per i test (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Accoda righe di span delimitate da newline in `path` (lettura-accodamento-scrittura per batch; adatto a volumi di sviluppo/test; gli errori I/O restituiscono `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Personalizzato | Implementazione utente di `SpanExporter` (vedi [Limitazioni](#current-limitations)) |

Formato della riga resa prodotta da `StdoutExporter`, `InMemoryExporter` e
`FileExporter`:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Errori strutturati della pipeline {#structured-pipeline-errors}

`TraceExportResult` è `Success | Failure(ExportError)` con `is_success()`,
`is_failure()`, `clone()` e `combine(other)` basato sul primo fallimento.

`ExportErrorKind` classifica i fallimenti di esportazione e implementa `Display`,
`Debug`, `PartialEq` ed `Eq`:

| Variante | `Display` | `Debug` | Costruttore `retryable` predefinito |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` trasporta `kind: ExportErrorKind`, `message: Text` e
`retryable: Bool` (accessibili tramite `kind()`, `message()`,
`is_retryable()`, `clone()`, oltre a `ExportError.new(kind, message, retryable)`).
`ExportError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`: sia `Display`
sia `Debug` formattano come
`export error [<kind>, <retryable|permanent>]: <message>`, e l'uguaglianza
confronta strutturalmente `(kind, message, retryable)`.

## Propagazione W3C Trace Context (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` implementa `TextMapPropagator` (`inject`, `extract`,
`fields`) su liste di header HTTP `List<(Text, Text)>`, completato dagli helper a
singolo header `inject_traceparent(&ctx) -> Text` ed
`extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true quando valido

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- Formato di `traceparent`: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>`
  (rigorosamente 55 byte, versione `"00"`, esadecimale insensibile alle maiuscole
  in estrazione, ID di traccia/span tutto-zero rifiutati).
- Il parsing di `tracestate` rimuove gli spazi bianchi opzionali, salta le voci
  malformate, limita a 32 membri e ignora gli header oltre i 4096 byte.

## Integrazione con il sistema di contesti (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` dichiara `context Tracer`, e `core.tracing.provider.TracingTracer`
(riesportato come `core.tracing.TracingTracer`) è il provider di produzione
distribuito che collega tale punto di iniezione delle dipendenze al
`TracerProvider` globale:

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

### API di `TracingTracer` {#tracingtracer-api}

| Metodo | Firma | Comportamento |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Risolve un `TracerHandle` con nome dal provider globale con uno stack vuoto di span aperti |
| `start_span` | `fn(&self, name: Text) -> Span` | Avvia uno span automaticamente agganciato allo span aperto più interno (o una nuova radice se lo stack è vuoto) e lo inserisce sullo stack LIFO con mutabilità interna |
| `end_span` | `fn(&self, span: Span)` | Chiama `span.end()` e rimuove la voce più interna dello stack corrispondente a `span.context().span_id()` (chiusure fuori ordine lasciano aperti gli span interni) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Imposta un attributo `Text` sullo span aperto più interno |
| `add_event` | `fn(&self, name: Text)` | Aggiunge un evento con timestamp allo span aperto più interno |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Restituisce l'ID di traccia W3C a 32 cifre esadecimali dello span aperto più interno, oppure `Maybe.None` |

## Limiti e budget prestazionali {#limits-and-performance-budgets}

| Costante / Limite | Modulo | Valore |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 per `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 per `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 per `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Coda / batch / ritardo / timeout di `BatchConfig.default()` | `processor` | 2048 / 512 / 5 s / 30 s |

Ogni applicazione dei limiti scarta silenziosamente senza lanciare errori né
bloccare la richiesta tracciata. Sul percorso caldo, gli span non registranti o
terminati eseguono un corto circuito con un controllo `Bool` e un caricamento
atomico; le mutazioni in registrazione acquisiscono il mutex per singolo span ed
eseguono una copy-on-write limitata dalle soglie sopra indicate; lo smistamento
degli handle compila in un match diretto sulle varianti.

## Limitazioni {#current-limitations}

1. **Gli stadi di pipeline personalizzati (`*Custom`) non possono ancora essere invocati.** Il dispatch tramite protocol-object (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) non è ancora operativo nell'interprete VBC: la costruzione e la configurazione di uno stadio personalizzato riescono, ma la sua invocazione genera panic. Usa gli handle a mondo chiuso integrati finché non sarà disponibile il dispatch su protocol-object.
2. **`SpanProcessor.on_start` riceve `&SpanContext`, non lo `Span` attivo.** I processori possono osservare l'avvio degli span ma non possono mutare gli attributi dello span sul posto durante `on_start`.
3. **Gli esportatori integrati sono `noop`, `stdout`, `in_memory` e `file`.** Gli esportatori su protocollo wire (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) risiedono all'esterno dietro `SpanExporter` ed ereditano la limitazione 1. `FileExporter` esegue lettura-accodamento-scrittura per ogni batch ed è destinato a volumi di sviluppo/test anziché a flussi di produzione ad alto throughput.
4. **Genitorialità esplicita su `TracerHandle.start_span`.** Le chiamate dirette a `TracerHandle.start_span` richiedono un genitore `&SpanContext` esplicito; per la genitorialità LIFO automatica dello span corrente all'interno di un task, usa `TracingTracer` tramite il contesto DI `Tracer`.
5. **Parità nativa AOT e copertura del worker batch parziali.** Le suite per identificatori, contesto, span e campionatore superano i test sotto AOT; la piena parità nativa e la copertura del worker batch asincrono restano parziali.

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.tracing.id` | **stabile** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stabile** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stabile** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stabile** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stabile** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stabile** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stabile** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stabile** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Pipeline di consegna end-to-end | **stabile** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **parziale** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **parziale** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **parziale** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## Vedi anche {#see-also}

- [`core.metrics`](./metrics.md) — strumentazione aggregata complementare al tracciamento per singolo evento.
- [`core.context`](./context.md) — sistema di dependency injection che ospita l'interfaccia di contesto `Tracer`.
- [`core.net`](./net.md) — stack di rete in cui gli header W3C Trace Context si propagano tra servizi.
