---
sidebar_position: 44
title: "core.tracing — Verteiltes Tracing (OpenTelemetry-kompatibel)"
description: "OpenTelemetry-kompatible Identifikatoren, Span-Kontexte, Live-Spans, Sampler, Prozessoren, Exporter (noop, stdout, in-memory, file), W3C-Trace-Context-Propagierung und der Context-Provider TracingTracer."
status: partial
status_detail: "Interpreter-Konformitätssuites bestehen für alle 12 Submodule in core-tests/tracing (stabil für id, attribute, context, resource, span, sampler, exporter, processor und pipeline; partiell für propagation, provider und tracer). Benutzerdefinierte Protokollobjekt-Stufen, Laufzeitpfade des Batch-Workers und vollständige native AOT-Parität bleiben partiell."
locale: "de"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/de/docs/stdlib/tracing"
---

# `core.tracing` — Verteiltes Tracing {#core-tracing-distributed-tracing}

**Schicht:** Ring 3 (`runtime`) · **Mount:** `mount core.tracing.*;` oder pro Submodul `mount core.tracing.<submodule>.*;`

`core.tracing` liefert Verums OpenTelemetry-kompatibles Tracing-Substrat:
128-Bit-/64-Bit-Identifikatoren, W3C-Trace-Context-Propagierung, Live-`Span`-Handles,
Head-basierte Sampler, synchrone und gebündelte Prozessoren, eingebaute Exporter
(`NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`) sowie den
produktiven `TracingTracer`-Provider für `core.context.standard.Tracer`.

Das Modul trennt die **API** (Typen, die Instrumentierungscode berührt: `Span`,
`SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`) vom
**SDK** (der über `TracerProvider` konfigurierten Pipeline Sampler → Prozessor →
Exporter). Pipeline-Stufen verteilen statisch über geschlossene Handle-Enums
(`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle` und
`TracerHandle`); die ersten vier besitzen jeweils eine `*Custom`-Ausstiegsvariante
für eigene Protokollimplementierungen (siehe [Einschränkungen](#current-limitations)),
während `TracerHandle` zwischen `ThSdk(Shared<SdkTracer>)` und `ThNoop(NoopTracer)`
unterscheidet.

## Eine Tracing-Komponente wählen {#choosing-a-tracing-component}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| Spans erstellen, Attribute/Events/Links anhängen und Status im instrumentierten Code aufzeichnen | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Head-basierte Sampling-Raten oder Parent-basierte Vererbung steuern | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Abgeschlossene Spans synchron, gebündelt oder an mehrere Senken weiterleiten | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Spans auf stdout, in eine In-Memory-Testerfassung oder in Dateien ausgeben bzw. verwerfen | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| W3C-Header `traceparent`/`tracestate` propagieren oder `core.context.standard.Tracer` anbinden | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Aggregierte Zähler, Gauges und Latenzhistogramme statt anfragebezogener Traces erfassen | [`core.metrics`](./metrics) | Geschwister-Telemetriemodul |

## Spezifikationsabgleich {#spec-alignment}

| Spezifikation | Umfang |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span`-API, `SpanKind`, Statusverband, Attribute, Events, Links |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Sampler-, Prozessor-, Exporter- und `TracerProvider`-Pipeline |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | HTTP-Header-Codec für `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Prozessweite Attribute (`service.name`, `service.version`, `schema_url`) |

## Modulaufbau {#module-layout}

| Submodul | Öffentliche Oberfläche |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, `IdGenerator`-Protokoll, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — prozessweite Telemetrie-Attribute |
| `core.tracing.data` | Eingefrorene Datenschicht & Kernimplementierungen: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | `Sampler`-Protokoll, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | `SpanExporter`-Protokoll, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | `SpanProcessor`-Protokoll, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (Live-Handle), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer`-Protokoll, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — Produktiv-Provider, der `core.context.standard.Tracer` an den globalen `TracerProvider` anbindet |
| `core.tracing.propagation` | `TextMapPropagator`-Protokoll, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Der Dachnamensraum `core.tracing.*` re-exportiert diese primäre Oberfläche
einschließlich `FileExporter` und `TracingTracer`.

## Schnellstart {#quick-start}

Erstellen Sie einen lokalen `TracerProvider`, starten Sie einen gesampelten `Span` mit Attributen, führen Sie einen Roundtrip über seinen W3C-`traceparent`-Header aus, setzen Sie seinen Status und fahren Sie die Pipeline sauber herunter:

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
    I[Instrumentierung] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|Batch exportieren| E[ExporterHandle]
    E --> Back[(Backend)]
```

Ein `TracerProvider` besitzt einen Sampler, einen optionalen Prozessor (bei
Registrierung mehrerer Prozessoren über `CompositeProcessor` aufgefächert), einen
ID-Generator und eine geteilte `Resource`. Das Beenden eines Spans über
`Span.end()` friert ihn zu `SpanData` ein und liefert ihn an den angehängten
Prozessor aus; das Verwerfen eines Spans ohne Aufruf von `end()` verwirft ihn
absichtlich.

## Einrichtung {#setup}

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

Installieren Sie einen Provider einmalig beim Start und lösen Sie je Komponente
einen Tracer auf:

- Das Installieren eines Ersatz-Providers belässt den vorherigen Provider und
  bereits ausgegebene Tracer nutzbar; rufen Sie auf dem vorherigen Provider
  zuerst `shutdown(timeout)` auf, falls er gepufferte Spans hält.

### Einen Exporter wählen {#choosing-an-exporter}

| Exporter | Handle-Konstruktor | Am besten geeignet für |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Produktions-Benchmarks oder deaktivierte Telemetrie mit minimalem Overhead |
| `StdoutExporter` | `ExporterHandle.stdout()` | Lokale CLI-Entwicklung und Container-Log-Sammler |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Unit- und Integrationstests, die exakte exportierte `SpanData` prüfen |
| `FileExporter` | `ExporterHandle.file(path)` | Offline-Trace-Erfassung in lokale JSONL-/Log-Dateien |
- Bevor ein Provider installiert wird, liefert `global_tracer_provider()` einen
  frischen No-Op-Provider. Ein Provider ohne Prozessoren erzeugt
  `NoopTracer`-Handles, die dennoch gültige Elternkontexte propagieren.
- `ProcessorHandle.batch(...)` und `ProcessorHandle.batch_with(...)` starten
  einen Hintergrund-Worker mit `spawn_detached` und erfordern daher eine aktive
  asynchrone Laufzeitumgebung. `ProcessorHandle.simple(...)` arbeitet synchron.

## Identifikatoren (`core.tracing.id`) {#identifiers-core-tracing-id}

| Typ | Bytes | Hex-Ziffern | Ungültiger Sentinel |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | nur Nullen |
| `SpanId` | 8 | 16 | nur Nullen |

Beide Typen kapseln Byte-Arrays fester Größe (`[UInt8; 16]` und `[UInt8; 8]`),
werden über `from_bytes` oder `invalid()` konstruiert, über `as_bytes()` und
`is_invalid()` inspiziert, über `to_hex()` (Kleinschreibung) und
`from_hex(&[Byte]) -> Maybe<Self>` (Groß-/Kleinschreibung unabhängig; liefert
`Maybe.None` bei falscher Länge oder Nicht-Hex-Bytes) konvertiert und
implementieren `PartialEq`, `Eq`, `Hash`, `Display` (kanonische Kleinschreibung)
sowie `Debug`.

### ID-Erzeugung {#id-generation}

`generate_trace_id()` und `generate_span_id()` beziehen 64-Bit-Wörter aus dem
Plattform-CSPRNG-Intrinsic (`@intrinsic("random_u64")`) — derselben
Entropiequelle wie RFC-9562-UUIDs — und garantieren eine Ausgabe ungleich null
sowie Gleichverteilung über die unteren 63 Bits, die `TraceIdRatio` nutzt.
Behandeln Sie Trace- oder Span-IDs dennoch niemals als Sicherheitstoken.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` wählt entweder `default_id_generator()`
(`DefaultIdGenerator`, delegiert an das Plattform-CSPRNG `generate_trace_id()` /
`generate_span_id()`) oder `custom_id_generator(Shared<dyn IdGenerator>)`
(unterliegt der Einschränkung für benutzerdefinierte Stufen weiter unten).

## `SpanContext`, `TraceFlags` und `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` ist der Null-Sentinel für „kein Elternteil“;
  `is_valid()` ist genau dann `true`, wenn sowohl `trace_id` als auch `span_id`
  ungleich null sind.
- Zugriffsmethoden (`trace_id()`, `span_id()`, `flags()`, `trace_state()`,
  `is_remote()`, `is_sampled()`) geben eigene Kopien zurück.
- `TraceFlags` kapselt das W3C-Flags-Byte (`new`, `default`, `sampled`,
  `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` ist eine unveränderliche W3C-§3.3-Anbieterliste (`empty`, `len`,
  `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`,
  `entries()`, `clone()`). `with` stellt neue/aktualisierte Schlüssel gemäß
  W3C-Regeln voran und lehnt leere Schlüssel oder Einträge oberhalb von
  `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256) oder
  `TRACESTATE_MAX_MEMBERS` (32) ab.

## Attribute und `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` deckt acht OpenTelemetry-Wertvarianten ab: `Text(Text)`,
`Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`,
`BoolArray(List<Bool>)`, `IntArray(List<Int>)` und `FloatArray(List<Float>)`,
mit `.kind() -> AttributeKind` (`KText` .. `KFloatArray`) und wertbasierter `Eq`.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`, `get(&key) -> Maybe<AttributeValue>`,
`set(key, value) -> Bool`, `entries()`, `clone()`) bewahrt die Einfügereihenfolge
und implementiert `PartialEq` und `Eq` (Gleichheit ist reihenfolgeabhängig). `set` ersetzt bestehende Schlüssel direkt
und verwirft neue Einfügungen stillschweigend, sobald `ATTRIBUTE_COUNT_LIMIT`
(`128`) Einträge erreicht sind, wobei `false` zurückgegeben wird, sodass die
Instrumentierung niemals eine verfolgte Anfrage scheitern lässt.

`Resource` heftet gemeinsame prozessweite Attribute an jeden Span:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Konstruktoren und Methoden: `Resource.empty()`, `Resource.service(&name, &version)`,
`Resource.from_attributes(set)`, `.with_attribute(key, value)`,
`.with_schema_url(url)`, `.merge(&other)` (`other` gewinnt bei Schlüsselkonflikten
und nichtleerer `schema_url`), `.attributes()`, `.schema_url()`,
`.attributes_count()`, `.clone()` und `Eq`.

## Spans (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` und `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` erzwingt den OpenTelemetry-Übergangsverband:

| Aktueller Status | `Ok` angefordert | `Error` angefordert |
| --- | --- | --- |
| `Unset` | übernommen | übernommen |
| `Ok` | ignoriert | übernommen |
| `Error` | ignoriert | ignoriert (endgültig) |

### Einen Span starten, mutieren und beenden {#starting-mutating-and-ending-a-span}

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

Wesentliche Lebenszyklusgarantien:

- Aussortierte (`SamplingDecision.Drop`) Spans geben einen nicht aufzeichnenden
  `Span` mit gültigem `SpanContext` zurück, sodass ausgehende `traceparent`-Header
  die Trace-Kontinuität bewahren.
- `Span.clone()` teilt denselben Aufzeichnungs- und Abschlusszustand, und `Span`
  implementiert `Display` und `Debug`. `context()` und `is_recording()` sind
  sperrfrei.
- Obergrenzen werden stillschweigend durchgesetzt: `ATTRIBUTE_COUNT_LIMIT` (128),
  `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` und `end_at(instant)` sind idempotent: Der erste Aufruf versiegelt den
  Span unter Sperre und gibt die Sperre frei, bevor unveränderliche `SpanData`
  an den Prozessor übergeben werden. Nachfolgende Mutationen und `end()`-Aufrufe
  sind No-Ops.
- `SpanData` stellt eigene Zugriffsmethoden bereit für `name()`, `context()`,
  `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`,
  `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`,
  `links()`, `status()`, `resource()`, `instrumentation_scope()` und
  `instrumentation_version()`.

## Sampler (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` besitzt drei Varianten: `Drop` (nicht aufgezeichnet, nicht
exportiert, Kontext wird weiterhin propagiert), `RecordOnly` (lokal
aufgezeichnet, niemals exportiert) und `RecordAndSample` (aufgezeichnet und
exportiert, setzt das Sampled-Flag).

| Fabrik (`SamplerHandle`) | Entscheidungsregel |
| --- | --- |
| `always_on()` | Bedingungslos `RecordAndSample` |
| `always_off()` | Bedingungslos `Drop` |
| `trace_id_ratio(r: Float)` | Deterministisch über die unteren 63 Bits von `TraceId`: gesampelt genau dann, wenn `key < r * 2^63` (`r >= 1.0` sampelt alle ohne Überlauf) |
| `parent_based(root)` | Root-Spans befragen `root`; Kind-Spans folgen dem Sampled-Flag des Elternteils (Standard-Sampler von `TracerProvider` ist `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | Benutzerdefinierte `Sampler`-Implementierung (siehe [Einschränkungen](#current-limitations)) |

## Prozessoren (`core.tracing.processor`) {#processors-core-tracing-processor}

| Handle (`ProcessorHandle`) | Modus | Hinweise |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Synchron (`SimpleProcessor`) | Exportiert jeden gesampelten Span bei `on_end` als 1-Element-Batch |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Asynchroner Worker (`BatchProcessor`) | Begrenzter Kanal + abgekoppelter Worker-Task; verwirft bei voller Warteschlange und erhöht `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Fan-out (`CompositeProcessor`) | Klont `SpanData` an jedes Kind (das letzte übernimmt den Besitz); `force_flush` / `shutdown` kombinieren nach First-Failure-Wins |
| `ProcessorHandle.noop()` | No-op | Verwirft alle Spans |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Benutzerdefiniert | Benutzerdefinierte `SpanProcessor`-Implementierung (siehe [Einschränkungen](#current-limitations)) |

`BatchConfig.default()` setzt `max_queue_size = 2048`, `scheduled_delay = 5 s`,
`max_export_batch_size = 512` und `export_timeout = 30 s` (Builder:
`with_queue_size`, `with_scheduled_delay`, `with_max_export_batch_size`,
`with_export_timeout`). Sowohl `SimpleProcessor` als auch `BatchProcessor`
überspringen nicht gesampelte (`RecordOnly`) Spans. `force_flush(timeout)` und
`shutdown(timeout)` wirken als Drain-Barrieren mit einer gemeinsamen Frist über
Einreihung und Worker-Quittierung hinweg und liefern im Fehlerfall `QueueFull`,
`Timeout` oder `ShutDown`.

## Exporter (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` erweitert `Send + Sync` um `export(&self, spans: &List<SpanData>) -> TraceExportResult`,
`force_flush(&self, timeout: Duration) -> TraceExportResult` und
`shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Handle (`ExporterHandle`) | Konkreter Typ | Verhalten |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Verwirft alle Spans |
| `ExporterHandle.stdout()` | `StdoutExporter` | Mutex-serialisierte, menschenlesbare Zeile pro Span auf stdout |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Geteilter In-Memory-Puffer für Tests (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Hängt zeilenumbruchgetrennte Span-Zeilen an `path` an (Read-Append-Write pro Batch; geeignet für Entwicklungs-/Testvolumina; E/A-Fehler liefern `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Benutzerdefiniert | Benutzerdefinierte `SpanExporter`-Implementierung (siehe [Einschränkungen](#current-limitations)) |

Ausgegebenes Zeilenformat von `StdoutExporter`, `InMemoryExporter` und `FileExporter`:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Strukturierte Pipeline-Fehler {#structured-pipeline-errors}

`TraceExportResult` ist `Success | Failure(ExportError)` mit `is_success()`,
`is_failure()`, `clone()` und erstfehlerbewahrendem `combine(other)`.

`ExportErrorKind` klassifiziert Exportfehler und implementiert `Display`,
`Debug`, `PartialEq` und `Eq`:

| Variante | `Display` | `Debug` | Standard-`retryable`-Konstruktor |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` trägt `kind: ExportErrorKind`, `message: Text` und `retryable: Bool`
(abrufbar über `kind()`, `message()`, `is_retryable()`, `clone()`, sowie
`ExportError.new(kind, message, retryable)`). `ExportError` implementiert
`Display`, `Debug`, `PartialEq` und `Eq`: Sowohl `Display` als auch `Debug`
formatieren als `export error [<kind>, <retryable|permanent>]: <message>`, und
Gleichheit vergleicht `(kind, message, retryable)` strukturell.

## W3C-Trace-Context-Propagierung (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` implementiert `TextMapPropagator` (`inject`, `extract`,
`fields`) über HTTP-Header-Listen `List<(Text, Text)>`, ergänzt durch die
Einzelheader-Helfer `inject_traceparent(&ctx) -> Text` und
`extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true, wenn gültig

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- `traceparent`-Format: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>`
  (strikt 55 Bytes, Version `"00"`, beim Extrahieren unabhängig von
  Groß-/Kleinschreibung, Null-Trace-/Span-IDs werden abgelehnt).
- Das Parsen von `tracestate` entfernt optionalen Whitespace, überspringt
  fehlerhafte Einträge, begrenzt auf 32 Mitglieder und ignoriert Header über
  4096 Bytes.

## Integration in das Kontextsystem (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` deklariert `context Tracer`, und
`core.tracing.provider.TracingTracer` (re-exportiert als `core.tracing.TracingTracer`)
ist der mitgelieferte Produktiv-Provider, der diese DI-Nahtstelle an den
globalen `TracerProvider` anbindet:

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

### `TracingTracer`-API {#tracingtracer-api}

| Methode | Signatur | Verhalten |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Löst ein benanntes `TracerHandle` vom globalen Provider mit leerem Stack offener Spans auf |
| `start_span` | `fn(&self, name: Text) -> Span` | Startet einen Span, der automatisch dem innersten offenen Span untergeordnet ist (oder als neuer Root bei leerem Stack), und legt ihn auf den innerlich veränderlichen LIFO-Stack |
| `end_span` | `fn(&self, span: Span)` | Ruft `span.end()` auf und entfernt den innersten Stack-Eintrag, der zu `span.context().span_id()` passt (außerhalb der Reihenfolge beendete Spans lassen innere Spans offen) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Setzt ein `Text`-Attribut auf dem innersten offenen Span |
| `add_event` | `fn(&self, name: Text)` | Fügt dem innersten offenen Span ein Ereignis mit Zeitstempel hinzu |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Liefert die 32-stellige W3C-Hex-Trace-ID des innersten offenen Spans oder `Maybe.None` |

## Grenzen und Leistungsbudgets {#limits-and-performance-budgets}

| Konstante / Grenze | Modul | Wert |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 pro `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 pro `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 pro `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| `BatchConfig.default()` Warteschlange / Batch / Verzögerung / Timeout | `processor` | 2048 / 512 / 5 s / 30 s |

Jede Grenzdurchsetzung verwirft stillschweigend, ohne eine Ausnahme auszulösen
oder die verfolgte Anfrage zu blockieren. Auf dem Hot Path schließen nicht
aufzeichnende oder beendete Spans mit einer `Bool`-Prüfung und einem atomaren
Lesezugriff kurz; aufzeichnende Mutationen erwerben den Span-eigenen Mutex und
führen ein durch die obigen Grenzen beschränktes Copy-on-Write aus; die
Handle-Verteilung kompiliert zu einem direkten Varianten-Match.

## Einschränkungen {#current-limitations}

1. **Benutzerdefinierte (`*Custom`) Pipeline-Stufen können noch nicht aufgerufen werden.** Der Protokollobjekt-Dispatch (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) ist im VBC-Interpreter noch nicht betriebsbereit: Das Konstruieren und Konfigurieren einer benutzerdefinierten Stufe gelingt, ihr Aufruf führt jedoch zu einem Panic. Verwenden Sie bis zur Fertigstellung des Protokollobjekt-Dispatch die eingebauten Closed-World-Handles.
2. **`SpanProcessor.on_start` erhält `&SpanContext`, nicht den lebenden `Span`.** Prozessoren können Span-Starts beobachten, Span-Attribute während `on_start` jedoch nicht direkt mutieren.
3. **Eingebaute Exporter sind `noop`, `stdout`, `in_memory` und `file`.** Wire-Protokoll-Exporter (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) liegen außerhalb des Kernbaums hinter `SpanExporter` und erben Einschränkung 1. `FileExporter` nutzt Read-Append-Write pro Batch und ist für Entwicklungs-/Testvolumina gedacht, nicht für produktive Hochdurchsatz-Streams.
4. **Explizite Elternangabe bei `TracerHandle.start_span`.** Direkte Aufrufe von `TracerHandle.start_span` erfordern ein explizites `&SpanContext` als Elternteil; für automatisches LIFO-Parenting des aktuellen Spans innerhalb eines Tasks verwenden Sie `TracingTracer` über den `Tracer`-DI-Kontext.
5. **Partielle native AOT-Parität und Batch-Worker-Abdeckung.** Identifikator-, Kontext-, Span- und Sampler-Suiten bestehen unter AOT; vollständige native Parität und asynchrone Batch-Worker-Abdeckung bleiben partiell.

## Status {#status}

| Submodul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Ende-zu-Ende-Auslieferungspipeline | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## Siehe auch {#see-also}

- [`core.metrics`](./metrics.md) — aggregierte Instrumentierung ergänzend zum ereignisbezogenen Tracing.
- [`core.context`](./context.md) — Dependency-Injection-System, das die `Tracer`-Kontextschnittstelle beherbergt.
- [`core.net`](./net.md) — Netzwerk-Stack, über den W3C-Trace-Context-Header zwischen Diensten propagiert werden.
