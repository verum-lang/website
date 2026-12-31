---
sidebar_position: 44
title: core.tracing — distributed tracing (OpenTelemetry-compatible)
description: OpenTelemetry-compatible identifiers, span contexts, live spans, samplers, processors, exporters (noop, stdout, in-memory, file), W3C Trace Context propagation, and the TracingTracer context provider.
status: partial
status_detail: "Interpreter conformance suites pass across all 12 submodules in core-tests/tracing (stable on id, attribute, context, resource, span, sampler, exporter, processor, and pipeline; partial on propagation, provider, and tracer). Custom protocol-object stages, batch-worker runtime paths, and full native AOT parity remain partial."
---

# `core.tracing` — distributed tracing

**Layer:** Ring 3 (`runtime`) · **Mount:** `mount core.tracing.*;` or per-submodule `mount core.tracing.<submodule>.*;`

`core.tracing` supplies Verum's OpenTelemetry-compatible tracing substrate: 128-bit/64-bit identifiers, W3C Trace Context propagation, live `Span` handles, head-based samplers, synchronous and batched processors, in-tree exporters (`NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`), and the production `TracingTracer` provider for `core.context.standard.Tracer`.

The module separates the **API** (types instrumentation touches: `Span`, `SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`) from the **SDK** (the configurable sampler → processor → exporter pipeline configured via `TracerProvider`). Pipeline stages dispatch statically through closed handle enums (`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle`, and `TracerHandle`); the first four carry a `*Custom` escape variant for user protocol implementations (see [Limitations](#current-limitations)), while `TracerHandle` dispatches between `ThSdk(Shared<SdkTracer>)` and `ThNoop(NoopTracer)`.

## Choosing a tracing component {#choosing-a-tracing-component}

| Need | Use | Module |
| --- | --- | --- |
| Create spans, attach attributes/events/links, and record status in instrumented code | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Control head-based sampling rates or parent-based inheritance | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Forward finished spans synchronously, in batches, or to multiple sinks | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Emit spans to stdout, in-memory test capture, files, or discard | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| Propagate W3C `traceparent`/`tracestate` headers or bridge `core.context.standard.Tracer` | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Collect aggregated counters, gauges, and latency histograms rather than per-request traces | [`core.metrics`](./metrics) | Sibling telemetry module |

## Spec alignment

| Spec | Scope |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API, `SpanKind`, status lattice, attributes, events, links |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Sampler, processor, exporter, and `TracerProvider` pipeline |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP header codec |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Process-wide attributes (`service.name`, `service.version`, `schema_url`) |

## Module layout

| Submodule | Public surface |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, `IdGenerator` protocol, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — process-wide telemetry attributes |
| `core.tracing.data` | Frozen data layer & core implementations: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | `Sampler` protocol, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | `SpanExporter` protocol, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | `SpanProcessor` protocol, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (live handle), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` protocol, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — production provider bridging `core.context.standard.Tracer` to the global `TracerProvider` |
| `core.tracing.propagation` | `TextMapPropagator` protocol, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

The umbrella `core.tracing.*` namespace re-exports this primary surface, including `FileExporter` and `TracingTracer`.

## Quick start {#quick-start}

Build a local `TracerProvider`, start a sampled `Span` with attributes, round-trip its W3C `traceparent` header, mark its status, and shut down the pipeline cleanly:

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

## Pipeline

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

A `TracerProvider` owns one sampler, an optional processor (fanned out through `CompositeProcessor` when multiple processors are registered), an ID generator, and one shared `Resource`. Ending a span via `Span.end()` freezes it into `SpanData` and delivers it to the attached processor; dropping a span without calling `end()` discards it by design.

## Setup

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

Install a provider once at startup and resolve a tracer once per component:

- Installing a replacement leaves the previous provider and any tracers already handed out usable; call `shutdown(timeout)` on the previous provider first if it holds buffered spans.

### Choosing an exporter {#choosing-an-exporter}

| Exporter | Handle constructor | Best for |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Production benchmarks or disabled telemetry with minimal overhead |
| `StdoutExporter` | `ExporterHandle.stdout()` | Local CLI development and container log collectors |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Unit and integration tests asserting exact exported `SpanData` |
| `FileExporter` | `ExporterHandle.file(path)` | Offline trace capture to local JSONL/log files |
- Before any provider is installed, `global_tracer_provider()` returns a fresh no-op provider. A provider with zero processors creates `NoopTracer` handles that still propagate valid parent contexts.
- `ProcessorHandle.batch(...)` and `ProcessorHandle.batch_with(...)` spawn a background worker with `spawn_detached` and therefore require an active async runtime. `ProcessorHandle.simple(...)` is synchronous.

## Identifiers (`core.tracing.id`)

| Type | Bytes | Hex digits | Invalid sentinel |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | all-zero |
| `SpanId` | 8 | 16 | all-zero |

Both types wrap fixed-size byte arrays (`[UInt8; 16]` and `[UInt8; 8]`), construct via `from_bytes` or `invalid()`, inspect via `as_bytes()` and `is_invalid()`, convert via `to_hex()` (lowercase) and `from_hex(&[Byte]) -> Maybe<Self>` (case-insensitive hex, returns `Maybe.None` on wrong length or non-hex bytes), and implement `PartialEq`, `Eq`, `Hash`, `Display` (canonical lowercase hex), and `Debug`.

### ID generation

`generate_trace_id()` and `generate_span_id()` draw 64-bit words from the platform CSPRNG intrinsic (`@intrinsic("random_u64")`)—the same entropy source used by RFC 9562 UUIDs—guaranteeing non-zero output and uniform distribution across the low 63 bits used by `TraceIdRatio`. Even so, do not treat trace or span IDs as security tokens.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` selects either `default_id_generator()` (`DefaultIdGenerator`, delegating to the platform CSPRNG `generate_trace_id()` / `generate_span_id()`) or `custom_id_generator(Shared<dyn IdGenerator>)` (subject to the custom-stage limitation below).

## `SpanContext`, `TraceFlags`, and `TraceState` (`core.tracing.context`)

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` is the all-zero "no parent" sentinel; `is_valid()` is `true` iff both `trace_id` and `span_id` are non-zero.
- Accessors (`trace_id()`, `span_id()`, `flags()`, `trace_state()`, `is_remote()`, `is_sampled()`) return owned copies.
- `TraceFlags` wraps the W3C flags byte (`new`, `default`, `sampled`, `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` is an immutable-style W3C §3.3 vendor list (`empty`, `len`, `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`, `entries()`, `clone()`). `with` prepends new/updated keys per W3C rules and rejects empty keys or entries exceeding `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256), or `TRACESTATE_MAX_MEMBERS` (32).

## Attributes and `Resource` (`core.tracing.attribute`, `core.tracing.resource`)

`AttributeValue` covers eight OpenTelemetry value variants: `Text(Text)`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`, `BoolArray(List<Bool>)`, `IntArray(List<Int>)`, and `FloatArray(List<Float>)`, with `.kind() -> AttributeKind` (`KText` .. `KFloatArray`) and value-based `Eq`.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`, `get(&key) -> Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`, `clone()`) preserves insertion order and implements `PartialEq` and `Eq` (order-sensitive). `set` replaces existing keys in place and silently drops inserts once `ATTRIBUTE_COUNT_LIMIT` (`128`) entries are reached, returning `false` so instrumentation never fails a traced request.

`Resource` attaches shared process-wide attributes to every span:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Constructors and methods: `Resource.empty()`, `Resource.service(&name, &version)`, `Resource.from_attributes(set)`, `.with_attribute(key, value)`, `.with_schema_url(url)`, `.merge(&other)` (`other` wins on key conflicts and non-empty `schema_url`), `.attributes()`, `.schema_url()`, `.attributes_count()`, `.clone()`, and `Eq`.

## Spans (`core.tracing.span`, `core.tracing.data`)

### `SpanKind` and `SpanStatus`

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` enforces the OpenTelemetry transition lattice:

| Current status | `Ok` requested | `Error` requested |
| --- | --- | --- |
| `Unset` | applied | applied |
| `Ok` | ignored | applied |
| `Error` | ignored | ignored (final) |

### Starting, mutating, and ending a span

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

Key lifecycle guarantees:

- Sampled-out (`SamplingDecision.Drop`) spans return a non-recording `Span` carrying a valid `SpanContext` so outbound `traceparent` headers preserve trace continuity.
- `Span.clone()` shares the same recording and completion state, and `Span` implements `Display` and `Debug`. `context()` and `is_recording()` are lock-free.
- Caps are enforced silently: `ATTRIBUTE_COUNT_LIMIT` (128), `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` and `end_at(instant)` are idempotent: the first call seals the span under lock and releases the lock before delivering immutable `SpanData` to the processor. Subsequent mutations and `end()` calls are no-ops.
- `SpanData` exposes owned accessors for `name()`, `context()`, `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`, `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`, `links()`, `status()`, `resource()`, `instrumentation_scope()`, and `instrumentation_version()`.

## Samplers (`core.tracing.sampler`)

`SamplingDecision` has three variants: `Drop` (not recorded, not exported, context still propagates), `RecordOnly` (recorded locally, never exported), and `RecordAndSample` (recorded and exported, sets the sampled flag).

| Factory (`SamplerHandle`) | Decision rule |
| --- | --- |
| `always_on()` | `RecordAndSample` unconditionally |
| `always_off()` | `Drop` unconditionally |
| `trace_id_ratio(r: Float)` | Deterministic on low 63 bits of `TraceId`: sampled iff `key < r * 2^63` (`r >= 1.0` samples all without overflow) |
| `parent_based(root)` | Root spans consult `root`; child spans follow the parent's sampled flag (default `TracerProvider` sampler is `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | User `Sampler` implementation (see [Limitations](#current-limitations)) |

## Processors (`core.tracing.processor`)

| Handle (`ProcessorHandle`) | Mode | Notes |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Synchronous (`SimpleProcessor`) | Exports each sampled span as a 1-element batch on `on_end` |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Async worker (`BatchProcessor`) | Bounded channel + detached worker task; drops on full queue and increments `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Fan-out (`CompositeProcessor`) | Clones `SpanData` to each child (last takes ownership); `force_flush` / `shutdown` combine first-failure-wins |
| `ProcessorHandle.noop()` | No-op | Discards all spans |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Custom | User `SpanProcessor` implementation (see [Limitations](#current-limitations)) |

`BatchConfig.default()` sets `max_queue_size = 2048`, `scheduled_delay = 5 s`, `max_export_batch_size = 512`, and `export_timeout = 30 s` (builders: `with_queue_size`, `with_scheduled_delay`, `with_max_export_batch_size`, `with_export_timeout`). Both `SimpleProcessor` and `BatchProcessor` skip unsampled (`RecordOnly`) spans. `force_flush(timeout)` and `shutdown(timeout)` act as drain barriers with one shared deadline across enqueue and worker acknowledgement, returning `QueueFull`, `Timeout`, or `ShutDown` on failure.

## Exporters (`core.tracing.exporter`)

`SpanExporter` extends `Send + Sync` with `export(&self, spans: &List<SpanData>) -> TraceExportResult`, `force_flush(&self, timeout: Duration) -> TraceExportResult`, and `shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Handle (`ExporterHandle`) | Concrete type | Behavior |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Discards all spans |
| `ExporterHandle.stdout()` | `StdoutExporter` | Mutex-serialized human-readable line per span to stdout |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Shared in-memory buffer for tests (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Appends newline-delimited span lines to `path` (read-append-write per batch; suited to dev/test volumes; I/O errors return `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Custom | User `SpanExporter` implementation (see [Limitations](#current-limitations)) |

Rendered line format produced by `StdoutExporter`, `InMemoryExporter`, and `FileExporter`:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Structured pipeline errors

`TraceExportResult` is `Success | Failure(ExportError)` with `is_success()`, `is_failure()`, `clone()`, and first-failure `combine(other)`.

`ExportErrorKind` classifies export failures and implements `Display`, `Debug`, `PartialEq`, and `Eq`:

| Variant | `Display` | `Debug` | Default `retryable` constructor |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` carries `kind: ExportErrorKind`, `message: Text`, and `retryable: Bool` (accessible via `kind()`, `message()`, `is_retryable()`, `clone()`, plus `ExportError.new(kind, message, retryable)`). `ExportError` implements `Display`, `Debug`, `PartialEq`, and `Eq`: both `Display` and `Debug` format as `export error [<kind>, <retryable|permanent>]: <message>`, and equality compares `(kind, message, retryable)` structurally.

## W3C Trace Context propagation (`core.tracing.propagation`)

`W3CTraceContext.new()` implements `TextMapPropagator` (`inject`, `extract`, `fields`) over HTTP header lists `List<(Text, Text)>`, complemented by single-header helpers `inject_traceparent(&ctx) -> Text` and `extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true when valid

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- `traceparent` format: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>` (strictly 55 bytes, version `"00"`, case-insensitive hex on extract, all-zero trace/span IDs rejected).
- `tracestate` parsing trims optional whitespace, skips malformed entries, caps at 32 members, and ignores headers exceeding 4096 bytes.

## Context-system integration (`core.tracing.provider`)

`core.context.standard` declares `context Tracer`, and `core.tracing.provider.TracingTracer` (re-exported as `core.tracing.TracingTracer`) is the shipped production provider bridging that DI seam to the global `TracerProvider`:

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

### `TracingTracer` API

| Method | Signature | Behavior |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Resolves a named `TracerHandle` from the global provider with an empty open-span stack |
| `start_span` | `fn(&self, name: Text) -> Span` | Starts a span automatically parented on the innermost open span (or a new root when stack is empty) and pushes it onto the interior-mutable LIFO stack |
| `end_span` | `fn(&self, span: Span)` | Calls `span.end()` and removes the innermost stack entry matching `span.context().span_id()` (out-of-order ends leave inner spans open) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Sets a `Text` attribute on the innermost open span |
| `add_event` | `fn(&self, name: Text)` | Adds a timestamped event to the innermost open span |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Returns the 32-hex W3C trace ID of the innermost open span, or `Maybe.None` |

## Limits and performance budgets

| Constant / Limit | Module | Value |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 per `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 per `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 per `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| `BatchConfig.default()` queue / batch / delay / timeout | `processor` | 2048 / 512 / 5 s / 30 s |

All limit enforcement drops silently without throwing or blocking the traced request. On the hot path, non-recording or ended spans short-circuit with one `Bool` check and one atomic load; recording mutations acquire the per-span mutex and perform copy-on-write bounded by the limits above; handle dispatch compiles to a direct variant match.

## Limitations {#current-limitations}

1. **Custom (`*Custom`) pipeline stages cannot be invoked yet.** Protocol-object dispatch (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) is not yet operational in the VBC interpreter: constructing and configuring a custom stage succeeds, but invoking it panics. Use the closed-world in-tree handles until protocol-object dispatch lands.
2. **`SpanProcessor.on_start` receives `&SpanContext`, not the live `Span`.** Processors can observe span starts but cannot mutate span attributes in place during `on_start`.
3. **In-tree exporters are `noop`, `stdout`, `in_memory`, and `file`.** Wire-protocol exporters (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) live out-of-tree behind `SpanExporter` and inherit limitation 1. `FileExporter` uses read-append-write per batch and is intended for dev/test volumes rather than high-throughput production streams.
4. **Explicit parenting on `TracerHandle.start_span`.** Direct `TracerHandle.start_span` calls require an explicit `&SpanContext` parent; for automatic LIFO current-span parenting within a task, use `TracingTracer` through the `Tracer` DI context.
5. **Partial native AOT parity and batch-worker coverage.** Identifier, context, span, and sampler suites pass under AOT; full native parity and async batch-worker coverage remain partial.

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| End-to-end delivery pipeline | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## See also

- [`core.metrics`](./metrics.md) — aggregate instrumentation complementary to per-event tracing.
- [`core.context`](./context.md) — dependency-injection system hosting the `Tracer` context seam.
- [`core.net`](./net.md) — networking stack where W3C Trace Context headers propagate across services.
