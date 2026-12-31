---
sidebar_position: 44
title: "core.tracing — rastreo distribuido (compatible con OpenTelemetry)"
description: "Identificadores compatibles con OpenTelemetry, contextos de span, spans activos, muestreadores, procesadores, exportadores (noop, stdout, en memoria, archivo), propagación W3C Trace Context y el proveedor de contexto TracingTracer."
status: partial
status_detail: "Las suites de conformidad en el intérprete pasan en los 12 submódulos de core-tests/tracing (stable en id, attribute, context, resource, span, sampler, exporter, processor y pipeline; partial en propagation, provider y tracer). Las etapas de objetos de protocolo personalizados, las rutas de ejecución con trabajador por lotes y la paridad nativa AOT completa siguen siendo parciales."
locale: "es"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/es/docs/stdlib/tracing"
---

# `core.tracing` — rastreo distribuido {#core-tracing-distributed-tracing}

**Capa:** Anillo 3 (`runtime`) · **Importación:** `mount core.tracing.*;` o por submódulo `mount core.tracing.<submodule>.*;`

`core.tracing` proporciona el sustrato de rastreo compatible con OpenTelemetry de
Verum: identificadores de 128/64 bits, propagación W3C Trace Context, manejadores
`Span` activos, muestreadores basados en cabecera, procesadores síncronos y por
lotes, exportadores integrados (`NoopExporter`, `StdoutExporter`,
`InMemoryExporter`, `FileExporter`) y el proveedor de producción
`TracingTracer` para `core.context.standard.Tracer`.

El módulo separa la **API** (tipos que toca la instrumentación: `Span`,
`SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`) del
**SDK** (la canalización configurable muestreador → procesador → exportador
configurada mediante `TracerProvider`). Las etapas de la canalización despachan
estáticamente mediante enumeraciones cerradas de manejadores (`SamplerHandle`,
`ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle` y `TracerHandle`); las
cuatro primeras incorporan una variante de escape `*Custom` para implementaciones de
protocolos de usuario (véase [Limitaciones](#current-limitations)), mientras que
`TracerHandle` despacha entre `ThSdk(Shared<SdkTracer>)` y `ThNoop(NoopTracer)`.

## Cómo elegir un componente de rastreo {#choosing-a-tracing-component}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Crear spans, adjuntar atributos/eventos/enlaces y registrar el estado en código instrumentado | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Controlar las tasas de muestreo basado en cabecera o la herencia desde el span padre | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Reenviar spans finalizados de forma síncrona, por lotes o hacia múltiples destinos | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Emitir spans a stdout, captura en memoria para pruebas, archivos o descartarlos | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| Propagar cabeceras W3C `traceparent`/`tracestate` o enlazar con `core.context.standard.Tracer` | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Recopilar contadores agregados, indicadores e histogramas de latencia en lugar de trazas por solicitud | [`core.metrics`](./metrics) | Módulo hermano de telemetría |

## Alineación con especificaciones {#spec-alignment}

| Especificación | Alcance |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, retículo de estado, atributos, eventos y enlaces |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Canalización de muestreador, procesador, exportador y `TracerProvider` |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Códec de cabeceras HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Atributos a nivel de proceso (`service.name`, `service.version`, `schema_url`) |

## Disposición de módulos {#module-layout}

| Submódulo | Superficie pública |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protocolo `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — atributos de telemetría a nivel de proceso |
| `core.tracing.data` | Capa de datos congelada e implementaciones base: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | Protocolo `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | Protocolo `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | Protocolo `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (manejador activo), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Protocolo `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — proveedor de producción que conecta `core.context.standard.Tracer` al `TracerProvider` global |
| `core.tracing.propagation` | Protocolo `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

El espacio de nombres paraguas `core.tracing.*` reexporta esta superficie
principal, incluidos `FileExporter` y `TracingTracer`.

## Inicio rápido {#quick-start}

Construya un `TracerProvider` local, inicie un `Span` muestreado con atributos, realice la ida y vuelta de su cabecera W3C `traceparent`, marque su estado y cierre la canalización limpiamente:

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

## Canalización {#pipeline}

```mermaid
flowchart LR
    I[Instrumentación] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|exportar lote| E[ExporterHandle]
    E --> Back[(Backend)]
```

Un `TracerProvider` posee un muestreador, un procesador opcional (distribuido
mediante `CompositeProcessor` cuando se registran varios procesadores), un
generador de identificadores y un `Resource` compartido. Finalizar un span
mediante `Span.end()` lo congela en `SpanData` y lo entrega al procesador
adjunto; descartar un span sin llamar a `end()` lo desecha por diseño.

## Configuración {#setup}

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

Instale un proveedor una vez al arrancar y resuelva un rastreador una vez por
componente:

- Instalar un reemplazo deja utilizables el proveedor anterior y cualquier rastreador ya entregado; llame primero a `shutdown(timeout)` en el proveedor anterior si contiene spans en búfer.

### Cómo elegir un exportador {#choosing-an-exporter}

| Exportador | Constructor del manejador | Ideal para |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Pruebas de rendimiento en producción o telemetría desactivada con sobrecarga mínima |
| `StdoutExporter` | `ExporterHandle.stdout()` | Desarrollo local en CLI y recolectores de registros (*logs*) en contenedores |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Pruebas unitarias y de integración que verifican los `SpanData` exportados exactos |
| `FileExporter` | `ExporterHandle.file(path)` | Captura de trazas sin conexión en archivos locales JSONL o de registro |
- Antes de instalar ningún proveedor, `global_tracer_provider()` devuelve un nuevo proveedor *no-op*. Un proveedor sin procesadores crea manejadores `NoopTracer` que aun así propagan contextos padre válidos.
- `ProcessorHandle.batch(...)` y `ProcessorHandle.batch_with(...)` generan un trabajador en segundo plano con `spawn_detached` y, por tanto, requieren un entorno de ejecución asíncrono activo. `ProcessorHandle.simple(...)` es síncrono.

## Identificadores (`core.tracing.id`) {#identifiers-core-tracing-id}

| Tipo | Bytes | Dígitos hexadecimales | Centinela inválido |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | todo ceros |
| `SpanId` | 8 | 16 | todo ceros |

Ambos tipos envuelven arreglos de bytes de tamaño fijo (`[UInt8; 16]` y
`[UInt8; 8]`), se construyen mediante `from_bytes` o `invalid()`, se
inspeccionan mediante `as_bytes()` e `is_invalid()`, se convierten mediante
`to_hex()` (minúsculas) y `from_hex(&[Byte]) -> Maybe<Self>` (hexadecimal
insensible a mayúsculas, devuelve `Maybe.None` si la longitud es incorrecta o
hay bytes no hexadecimales), e implementan `PartialEq`, `Eq`, `Hash`, `Display`
(hexadecimal canónico en minúsculas) y `Debug`.

### Generación de identificadores {#id-generation}

`generate_trace_id()` y `generate_span_id()` extraen palabras de 64 bits del
intrínseco CSPRNG de la plataforma (`@intrinsic("random_u64")`) —la misma fuente
de entropía usada por los UUID RFC 9562—, garantizando una salida distinta de
cero y distribución uniforme sobre los 63 bits bajos utilizados por
`TraceIdRatio`. Aun así, no trate los identificadores de traza o span como
tokens de seguridad.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` selecciona `default_id_generator()` (`DefaultIdGenerator`,
que delega en el CSPRNG de la plataforma `generate_trace_id()` /
`generate_span_id()`) o `custom_id_generator(Shared<dyn IdGenerator>)` (sujeto a
la limitación de etapas personalizadas descrita más abajo).

## `SpanContext`, `TraceFlags` y `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` es el centinela todo ceros «sin padre»; `is_valid()` es `true` si y solo si tanto `trace_id` como `span_id` son distintos de cero.
- Los descriptores de acceso (`trace_id()`, `span_id()`, `flags()`, `trace_state()`, `is_remote()`, `is_sampled()`) devuelven copias en propiedad.
- `TraceFlags` envuelve el byte de banderas W3C (`new`, `default`, `sampled`, `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` es una lista de proveedores W3C §3.3 de estilo inmutable (`empty`, `len`, `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`, `entries()`, `clone()`). `with` antepone claves nuevas o actualizadas según las reglas del W3C y rechaza claves vacías o entradas que superen `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256) o `TRACESTATE_MAX_MEMBERS` (32).

## Atributos y `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` cubre ocho variantes de valores OpenTelemetry: `Text(Text)`,
`Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`,
`BoolArray(List<Bool>)`, `IntArray(List<Int>)` y `FloatArray(List<Float>)`, con
`.kind() -> AttributeKind` (`KText` .. `KFloatArray`) y `Eq` basado en valor.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`,
`get(&key) -> Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`,
`clone()`) conserva el orden de inserción e implementa `PartialEq` y `Eq` (la igualdad es sensible al orden).
`set` reemplaza las claves existentes en su posición y descarta silenciosamente
inserciones una vez alcanzado `ATTRIBUTE_COUNT_LIMIT` (`128`) entradas,
devolviendo `false` para que la instrumentación nunca haga fallar una solicitud
rastreada.

`Resource` adjunta atributos compartidos a nivel de proceso a cada span:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Constructores y métodos: `Resource.empty()`, `Resource.service(&name, &version)`,
`Resource.from_attributes(set)`, `.with_attribute(key, value)`,
`.with_schema_url(url)`, `.merge(&other)` (`other` prevalece en conflictos de
claves y en `schema_url` no vacía), `.attributes()`, `.schema_url()`,
`.attributes_count()`, `.clone()` y `Eq`.

## Spans (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` y `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` impone el retículo de transiciones de OpenTelemetry:

| Estado actual | `Ok` solicitado | `Error` solicitado |
| --- | --- | --- |
| `Unset` | aplicado | aplicado |
| `Ok` | ignorado | aplicado |
| `Error` | ignorado | ignorado (final) |

### Iniciar, mutar y finalizar un span {#starting-mutating-and-ending-a-span}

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

Garantías clave de ciclo de vida:

- Los spans excluidos del muestreo (`SamplingDecision.Drop`) devuelven un `Span` que no registra datos pero porta un `SpanContext` válido, de modo que las cabeceras `traceparent` salientes preserven la continuidad de la traza.
- `Span.clone()` comparte el mismo estado de grabación y finalización, y `Span` implementa `Display` y `Debug`. `context()` e `is_recording()` son libres de bloqueos.
- Los topes se aplican silenciosamente: `ATTRIBUTE_COUNT_LIMIT` (128), `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` y `end_at(instant)` son idempotentes: la primera llamada sella el span bajo cerrojo y libera el cerrojo antes de entregar un `SpanData` inmutable al procesador. Las mutaciones y llamadas posteriores a `end()` son operaciones nulas.
- `SpanData` expone descriptores de acceso en propiedad para `name()`, `context()`, `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`, `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`, `links()`, `status()`, `resource()`, `instrumentation_scope()` e `instrumentation_version()`.

## Muestreadores (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` tiene tres variantes: `Drop` (no grabado, no exportado, el
contexto aún se propaga), `RecordOnly` (grabado localmente, nunca exportado) y
`RecordAndSample` (grabado y exportado, activa la bandera de muestreo).

| Factoría (`SamplerHandle`) | Regla de decisión |
| --- | --- |
| `always_on()` | `RecordAndSample` incondicionalmente |
| `always_off()` | `Drop` incondicionalmente |
| `trace_id_ratio(r: Float)` | Determinista sobre los 63 bits bajos de `TraceId`: muestreado si y solo si `key < r * 2^63` (`r >= 1.0` muestrea todos sin desbordamiento) |
| `parent_based(root)` | Los spans raíz consultan a `root`; los spans hijo siguen la bandera de muestreo del padre (el muestreador predeterminado de `TracerProvider` es `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | Implementación personalizada de `Sampler` (véase [Limitaciones](#current-limitations)) |

## Procesadores (`core.tracing.processor`) {#processors-core-tracing-processor}

| Manejador (`ProcessorHandle`) | Modo | Notas |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Síncrono (`SimpleProcessor`) | Exporta cada span muestreado como un lote de 1 elemento en `on_end` |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Trabajador asíncrono (`BatchProcessor`) | Canal acotado + tarea trabajadora desacoplada; descarta cuando la cola está llena e incrementa `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Distribución en abanico (`CompositeProcessor`) | Clona `SpanData` a cada hijo (el último toma posesión); `force_flush` / `shutdown` combinan con criterio «primer fallo gana» |
| `ProcessorHandle.noop()` | No-op | Descarta todos los spans |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Personalizado | Implementación personalizada de `SpanProcessor` (véase [Limitaciones](#current-limitations)) |

`BatchConfig.default()` establece `max_queue_size = 2048`,
`scheduled_delay = 5 s`, `max_export_batch_size = 512` y
`export_timeout = 30 s` (constructores: `with_queue_size`,
`with_scheduled_delay`, `with_max_export_batch_size`, `with_export_timeout`).
Tanto `SimpleProcessor` como `BatchProcessor` omiten los spans no muestreados
(`RecordOnly`). `force_flush(timeout)` y `shutdown(timeout)` actúan como barreras
de drenado con un único plazo compartido entre el encolamiento y la confirmación
del trabajador, devolviendo `QueueFull`, `Timeout` o `ShutDown` en caso de fallo.

## Exportadores (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` extiende `Send + Sync` con
`export(&self, spans: &List<SpanData>) -> TraceExportResult`,
`force_flush(&self, timeout: Duration) -> TraceExportResult` y
`shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Manejador (`ExporterHandle`) | Tipo concreto | Comportamiento |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Descarta todos los spans |
| `ExporterHandle.stdout()` | `StdoutExporter` | Línea legible por humanos serializada con mutex por cada span hacia stdout |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Búfer compartido en memoria para pruebas (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Añade líneas de span delimitadas por salto de línea a `path` (lectura-adición-escritura por lote; adecuado para volúmenes de desarrollo/pruebas; los errores de E/S devuelven `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Personalizado | Implementación personalizada de `SpanExporter` (véase [Limitaciones](#current-limitations)) |

Formato de línea renderizado por `StdoutExporter`, `InMemoryExporter` y `FileExporter`:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Errores estructurados de la canalización {#structured-pipeline-errors}

`TraceExportResult` es `Success | Failure(ExportError)` con `is_success()`,
`is_failure()`, `clone()` y `combine(other)` (primer fallo).

`ExportErrorKind` clasifica los fallos de exportación e implementa `Display`,
`Debug`, `PartialEq` y `Eq`:

| Variante | `Display` | `Debug` | Constructor `retryable` predeterminado |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` porta `kind: ExportErrorKind`, `message: Text` y
`retryable: Bool` (accesibles mediante `kind()`, `message()`, `is_retryable()`,
`clone()`, además de `ExportError.new(kind, message, retryable)`).
`ExportError` implementa `Display`, `Debug`, `PartialEq` y `Eq`: tanto
`Display` como `Debug` se formatean como
`export error [<kind>, <retryable|permanent>]: <message>`, y la igualdad
compara `(kind, message, retryable)` estructuralmente.

## Propagación W3C Trace Context (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` implementa `TextMapPropagator` (`inject`, `extract`,
`fields`) sobre listas de cabeceras HTTP `List<(Text, Text)>`, complementado con
los ayudantes de cabecera única `inject_traceparent(&ctx) -> Text` y
`extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true cuando es válido

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- Formato de `traceparent`: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>` (estrictamente 55 bytes, versión `"00"`, hexadecimal insensible a mayúsculas al extraer, se rechazan IDs de traza o span todo ceros).
- El análisis de `tracestate` recorta espacios opcionales, omite entradas malformadas, limita a 32 miembros e ignora cabeceras que superen 4096 bytes.

## Integración con el sistema de contextos (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` declara `context Tracer`, y
`core.tracing.provider.TracingTracer` (reexportado como
`core.tracing.TracingTracer`) es el proveedor de producción incluido que conecta
ese punto de inyección de dependencias con el `TracerProvider` global:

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

### API de `TracingTracer` {#tracingtracer-api}

| Método | Firma | Comportamiento |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Resuelve un `TracerHandle` con nombre desde el proveedor global con una pila vacía de spans abiertos |
| `start_span` | `fn(&self, name: Text) -> Span` | Inicia un span emparentado automáticamente con el span abierto más interno (o una raíz nueva si la pila está vacía) y lo apila en la pila LIFO con mutabilidad interior |
| `end_span` | `fn(&self, span: Span)` | Llama a `span.end()` y retira la entrada de pila más interna que coincida con `span.context().span_id()` (los cierres fuera de orden dejan abiertos los spans internos) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Establece un atributo `Text` en el span abierto más interno |
| `add_event` | `fn(&self, name: Text)` | Añade un evento con marca de tiempo al span abierto más interno |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Devuelve el identificador W3C de traza de 32 dígitos hexadecimales del span abierto más interno, o `Maybe.None` |

## Límites y presupuestos de rendimiento {#limits-and-performance-budgets}

| Constante / Límite | Módulo | Valor |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 por `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 por `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 por `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Cola / lote / retardo / tiempo de espera de `BatchConfig.default()` | `processor` | 2048 / 512 / 5 s / 30 s |

Toda aplicación de límites descarta silenciosamente sin lanzar errores ni
bloquear la solicitud rastreada. En la ruta caliente, los spans que no registran
o ya finalizados cortocircuitan con una comprobación `Bool` y una carga atómica;
las mutaciones en grabación adquieren el mutex por span y realizan copia al
escribir acotada por los límites anteriores; el despacho de manejadores compila a
un `match` directo sobre variantes.

## Limitaciones {#current-limitations}

1. **Las etapas de canalización personalizadas (`*Custom`) aún no pueden invocarse.** El despacho de objetos de protocolo (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) aún no es operativo en el intérprete VBC: construir y configurar una etapa personalizada tiene éxito, pero invocarla entra en pánico. Utilice los manejadores cerrados integrados hasta que esté disponible el despacho de objetos de protocolo.
2. **`SpanProcessor.on_start` recibe `&SpanContext`, no el `Span` activo.** Los procesadores pueden observar el inicio de spans pero no mutar atributos del span en su lugar durante `on_start`.
3. **Los exportadores integrados son `noop`, `stdout`, `in_memory` y `file`.** Los exportadores de protocolos de red (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) residen fuera del árbol tras `SpanExporter` y heredan la limitación 1. `FileExporter` usa lectura-adición-escritura por lote y está pensado para volúmenes de desarrollo/pruebas más que para flujos de producción de alto rendimiento.
4. **Emparentamiento explícito en `TracerHandle.start_span`.** Las llamadas directas a `TracerHandle.start_span` requieren un padre `&SpanContext` explícito; para emparentamiento LIFO automático al span actual dentro de una tarea, utilice `TracingTracer` a través del contexto de inyección de dependencias `Tracer`.
5. **Paridad nativa AOT y cobertura de trabajador por lotes parciales.** Las suites de identificadores, contexto, span y muestreador pasan bajo AOT; la paridad nativa completa y la cobertura del trabajador asíncrono por lotes siguen siendo parciales.

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Canalización de entrega de extremo a extremo | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## Véase también {#see-also}

- [`core.metrics`](/es/docs/stdlib/metrics) — instrumentación agregada complementaria al rastreo por evento.
- [`core.context`](/es/docs/stdlib/context) — sistema de inyección de dependencias que aloja la interfaz contextual `Tracer`.
- [`core.net`](/es/docs/stdlib/net) — pila de red donde las cabeceras W3C Trace Context se propagan entre servicios.
