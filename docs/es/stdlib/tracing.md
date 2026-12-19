---
title: "core.tracing — rastreo distribuido (compatible con OpenTelemetry)"
description: "Identificadores, contextos de span, spans, muestreadores, procesadores, exportadores y propagación W3C Trace Context — el sustrato contra el que se instrumentan los frameworks y controladores de Verum."
status: partial
locale: "es"
canonicalId: "stdlib/tracing"
canonicalSha256: "61f5cf63ba14e1a5"
slug: "/es/docs/stdlib/tracing"
---

# `core.tracing` — rastreo distribuido {#core-tracing-distributed-tracing}

Primitivas de rastreo compatibles con OpenTelemetry. `core.tracing` proporciona
identificadores, contextos de span, spans, muestreadores, procesadores, exportadores
y el formato de transmisión W3C Trace Context. Está diseñado como el único
sustrato de rastreo de la plataforma: se espera que el middleware de servidor (Weft),
los controladores de bases de datos y las capas RPC se instrumenten contra
esta superficie para que los spans de cada capa se ensamblen en una única traza.

El módulo sigue la separación de OpenTelemetry entre una **API**
(tipos que toca el código de instrumentación: `Span`, `SpanContext`,
atributos) y un **SDK** (la canalización configurable:
muestreador → procesador → exportador, conectada mediante un `TracerProvider`).

Las etapas de la canalización se seleccionan mediante **enumeraciones de manejadores** —
`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`,
`IdGeneratorHandle`, `TracerHandle` — tipos variante cerrados que cubren
cada implementación integrada, cada uno con una variante `…Custom` que
transporta una implementación de usuario del protocolo público correspondiente
(`Sampler`, `SpanProcessor`, `SpanExporter`, `IdGenerator`). Los
manejadores despachan estáticamente; las variantes `…Custom` constituyen el
punto de sutura de compatibilidad futura para el despacho mediante objetos de protocolo (véase
[Limitaciones actuales](#current-limitations)).

## Alineación con especificaciones {#spec-alignment}

| Especificación | Alcance |
|----------------|---------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API de `Span`, `SpanKind`, estado, atributos, eventos, enlaces |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Canalización de muestreador / procesador / exportador |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Codificación de encabezados HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Atributos a nivel de proceso (`service.name`, `service.version`) |

## Organización de los módulos {#module-layout}

| Submódulo | Superficie pública |
|-----------|--------------------|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protocolo `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — atributos a nivel de proceso |
| `core.tracing.data` | Capa de datos congelados: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | protocolo `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, funciones fábrica |
| `core.tracing.exporter` | protocolo `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | protocolo `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (el manejador activo), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | protocolo `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | protocolo `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

El espacio de nombres plano `core.tracing.*` reexporta toda esta superficie;
las rutas de submódulos anteriores constituyen la forma canónica empleada en esta página.

## Canalización {#pipeline}

```mermaid
flowchart LR
    I["Instrumentación"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|exportar lote| E[ExporterHandle]
    E --> Back[(Backend)]
```

El SDK separa *decisión* (muestreador), *ciclo de vida* (procesador) y
*envío* (exportador) para que cada uno pueda intercambiarse de forma independiente. Un
`TracerProvider` posee un muestreador, una lista de procesadores (distribuidos en abanico
mediante un compuesto cuando hay más de uno), un generador de identificadores
y un `Resource`; cada trazador que entrega los comparte.
`Span.end()` congela el span en un `SpanData` y lo entrega al
procesador adjunto — finalizar un span es lo que lo vuelve exportable;
descartar un span sin `end()` lo pierde, por diseño.

## Configuración {#setup}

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

Instala un proveedor una vez al inicio y resuelve un trazador para cada componente.
En una salida ordenada, pasa un tiempo límite a `global_tracer_provider().shutdown(timeout)`.
El registro global mantiene un manejador compartido al proveedor instalado.
Las llamadas repetidas a `global_tracer_provider()` devuelven manejadores al mismo
proveedor. Cada llamada a `get_tracer(name, version)` crea un trazador para
ese ámbito y versión, utilizando el proveedor seleccionado bajo el mutex.

* Instalar un reemplazo deja al proveedor anterior y a sus trazadores
  utilizables para quienes aún los conserven. Para vaciar los spans almacenados en búfer, llama a
  `shutdown` sobre el proveedor anterior.
* Antes de la instalación, `global_tracer_provider()` devuelve un proveedor
  sin operación nuevo. Un proveedor con una lista de procesadores vacía crea trazadores sin operación
  que propagan contextos padre. Un procesador configurado selecciona un trazador
  SDK.
* `ProcessorHandle.batch(...)` lanza su trabajador con
  `spawn_detached`, por lo que la exportación por lotes requiere el entorno de ejecución asíncrono.
  `ProcessorHandle.simple(...)` es completamente síncrono.

## Identificadores {#identifiers}

| Tipo | Bytes | Dígitos hex | Centinela inválido |
|------|-------|-------------|--------------------|
| `TraceId` | 16 | 32 | todo ceros |
| `SpanId`  |  8 | 16 | todo ceros |

Ambos identificadores son arreglos simples de bytes de tamaño fijo
(`bytes: [UInt8; 16]` / `[UInt8; 8]`), construidos con
`from_bytes`, inspeccionados con `as_bytes()`, comprobados con
`is_invalid()` y comparados mediante las implementaciones de los protocolos `Eq` / `Hash` / `Display`
(`Display` representa la forma hexadecimal canónica en minúsculas).

Códec hexadecimal:

* `to_hex()` produce la forma canónica en minúsculas (32 / 16 caracteres)
  empleada por el encabezado `traceparent`.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` acepta dígitos en mayúsculas o
  minúsculas y devuelve `Maybe.None` ante una longitud incorrecta o cualquier
  byte no hexadecimal.

Generación — `generate_trace_id()` / `generate_span_id()`:

* Los identificadores extraen palabras de 64 bits del intrínseco CSPRNG de la plataforma —
  la misma fuente que usan los UUID RFC 9562 — por lo que son verdaderamente aleatorios,
  cumplen la expectativa de aleatoriedad de W3C Trace Context Level 2 y
  se distribuyen uniformemente por los bits bajos sobre los que opera `TraceIdRatio`.
* Aun así, nunca trates un identificador de traza o span como un token de seguridad.
  Los despliegues que necesiten un esquema distinto (formatos X-Ray, flujos de
  prueba con semilla) instalan un generador personalizado:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` selecciona la fuente:
`default_id_generator()` (el flujo SplitMix64) o
`custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
(véase la nota sobre etapas personalizadas en
[Limitaciones actuales](#current-limitations)).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` es la identidad segura para propagación de un span:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — el centinela de «sin padre» (identificadores todo ceros).
* `is_valid()` — verdadero si y solo si ambos identificadores son distintos de cero.
* `is_remote()` — verdadero cuando el contexto se extrajo de encabezados
  entrantes en lugar de crearse dentro del proceso.
* `is_sampled()` — abreviatura de `flags.is_sampled()`.
* `clone()` copia los identificadores y banderas y realiza una copia profunda de las
  entradas de `trace_state` (económico en el caso habitual vacío).

`TraceFlags` envuelve el único byte de banderas W3C: el bit 0 es *sampled*,
los bits 1–7 están reservados. `with_sampled(Bool)` devuelve una copia actualizada;
`to_byte()` alimenta al codificador de encabezados.

`TraceState` es la lista de proveedores W3C §3.3 — miembros ordenados `key=value`
con los límites de la especificación aplicados en tiempo de mutación:

| Límite | Valor |
|--------|-------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` sigue un estilo inmutable: `with(key, value)` devuelve un nuevo
estado con el miembro **antepuesto** (el último mutador va primero,
según W3C), reemplazando cualquier miembro anterior con la misma clave. Las claves/valores
sobredimensionados o una lista llena dejan el estado sin cambios. `get(&key)`
devuelve la primera coincidencia.

## Atributos {#attributes}

`AttributeValue` cubre las formas de valor de OpenTelemetry — cuatro
escalares más cuatro arreglos homogéneos:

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

`kind()` devuelve la etiqueta `AttributeKind` correspondiente (`KText`, `KBool`,
…) para exportadores que despachan según la forma sin desestructurar.
`AttributeValue` y `AttributeSet` implementan `Eq` (sensible al orden
para el conjunto — el orden de inserción forma parte de su contrato).

`AttributeSet` es una colección clave/valor ordenada por inserción:

* `set(key, value) -> Bool` reemplaza en su lugar si la clave existe,
  y añade al final en caso contrario. Devuelve `false` — y **descarta silenciosamente** la
  inserción — una vez alcanzado `ATTRIBUTE_COUNT_LIMIT` (128) entradas:
  el rastreo nunca hace fallar una petición porque la instrumentación dimensionara mal un
  conjunto de atributos. El indicador sirve para quienes registran recuentos de
  descartes.
* `get(&key)` es un barrido lineal de primera coincidencia — la escala prevista es
  el presupuesto de atributos por span de OTel, no un mapa de propósito general.
* `entries()` expone los pares ordenados `(Text, AttributeValue)` para
  exportadores.

## `Resource` {#resource}

Un `Resource` identifica la entidad que produce la telemetría y se
adjunta (compartido, no copiado) a cada span que inician los trazadores del
proveedor.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — el par habitual
  `service.name` + `service.version`.
* `Resource.empty()`, `Resource.from_attributes(set)` — formas
  explícitas.
* `merge(&other)` — devuelve un recurso combinado donde los atributos de `other`
  prevalecen ante conflictos de claves y el `schema_url` de `other` toma
  precedencia cuando está presente (según la regla de fusión del SDK de OTel).
* `Eq` compara conjuntos de atributos por valor (claves Y valores, en
  orden de inserción) más el `schema_url`.

## Spans {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // predeterminado — sin rol específico
    | KindClient     // petición saliente
    | KindServer     // petición entrante
    | KindProducer   // emite un mensaje para entrega asíncrona
    | KindConsumer;  // recibe un mensaje de entrega asíncrona
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Constructores: `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. Deja `Unset` salvo que el resultado se
conozca de forma definitiva — de lo contrario los backends infieren el estado a partir
de la semántica del protocolo. `set_status` aplica el retículo de transiciones de OTel:

| Actual | `Ok` solicitado | `Error` solicitado |
|--------|-----------------|--------------------|
| `Unset` | aplicado | aplicado |
| `Ok`    | ignorado | aplicado |
| `Error` | ignorado | ignorado (final) |

### Iniciar un span {#starting-a-span}

`start_span` recibe el conjunto completo de argumentos — nombre, clase, atributos
iniciales, enlaces y un contexto padre explícito. No hay
parámetros por defecto; pasa explícitamente los valores vacíos:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // o extraído de encabezados entrantes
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

Para un span registrador, el trazador del SDK:

1. hereda el `TraceId` del padre cuando el padre es válido y
   genera uno nuevo en caso contrario;
2. genera un nuevo `SpanId`;
3. consulta al muestreador;
4. establece la bandera *sampled* si y solo si la decisión fue `RecordAndSample`
   y adopta el `TraceState` devuelto por el muestreador;
5. en `Drop`, devuelve un **span no registrador que aun así transporta el
   contexto válido** — la continuidad de `traceparent` sobrevive a los saltos
   excluidos del muestreo;
6. registra `parent_span_id` cuando el padre es válido;
7. captura tanto el instante de inicio monótono como la hora de reloj de pared
   de inicio (el ancla de exportación);
8. estampa el `Resource` compartido y el ámbito/versión de instrumentación
   del trazador;
9. invoca `on_start(&context, parent)` en los procesadores del
   proveedor.

### Mutar un span activo {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // con atributos
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Semántica de concurrencia y ciclo de vida:

* `Span.clone()` devuelve otro manejador al mismo registro. Cada
  manejador transporta el contexto inmutable para propagación. Formatear un
  span registrador bloquea brevemente su estado para leer el nombre actual.
* Cada manejador observa los cambios de nombre y la finalización. Finalizar un span sella
  los datos bajo su cerrojo. Los intentos posteriores de registrar atributos, nombres
  y eventos no tienen efecto.
* `is_recording()` es libre de cerrojos.
* Límites por span: `SPAN_EVENT_LIMIT` = 128 eventos,
  `SPAN_LINK_LIMIT` = 128 enlaces, límite de atributos según
  `ATTRIBUTE_COUNT_LIMIT`. Las adiciones que superen el límite se descartan silenciosamente.
* `record_exception(type, message)` emite un evento `"exception"`
  con los atributos `exception.type` y `exception.message`.
* `span.context()` devuelve una copia de `SpanContext` en cualquier punto
  de la vida del span, sin bloquear.

### Finalizar un span {#ending-a-span}

```verum
span.end();                    // congelar ahora + entregar al procesador
span.end_at(explicit_instant); // reproducción / pruebas
```

`end()` registra el instante actual. `end_at(instant)` usa el instante
proporcionado. La primera llamada desde cualquier manejador sella el span y libera su
cerrojo antes de pasar el `SpanData` inmutable al procesador. Las llamadas
posteriores regresan de inmediato, incluidas las llamadas a través de un clon. El nombre
final sigue disponible para formateo.

`SpanData` es la forma exportada: nombre, contexto, `parent_span_id`,
clase, instantes monótonos de inicio/fin (`duration()` es derivado), las
anclas de reloj de pared `start_system_time()` / `end_system_time()`,
atributos, eventos, enlaces, estado final, el `Resource` compartido y
el ámbito/versión de instrumentación. Los procesadores y exportadores consumen
únicamente `SpanData`.

## Muestreadores {#samplers}

El muestreo en cabecera decide en el momento de `start_span` si el span se
registra y si se exporta.

```verum
public type SamplingDecision is
    | Drop             // no registrado, no exportado (el contexto aún se propaga)
    | RecordOnly       // registrado para inspección local, nunca exportado
    | RecordAndSample; // registrado Y exportado (activa la bandera sampled)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // adoptado por el contexto del nuevo span
};
```

`SamplerHandle` selecciona el muestreador; las funciones fábrica construyen los
estándares:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Manejador | Regla de decisión |
|-----------|-------------------|
| `always_on()` | `RecordAndSample` siempre |
| `always_off()` | `Drop` siempre |
| `trace_id_ratio(r)` | Determinista según el identificador de traza: muestreado si y solo si los 63 bits bajos del identificador escalan por debajo de `r · 2^63`; identificadores de traza idénticos siempre coinciden, y `r = 1.0` es exacto (sin caso límite de desbordamiento) |
| `parent_based(root)` | Los spans raíz consultan `root`; los spans hijos siguen la bandera sampled del padre (cableado predeterminado de OTel: padres muestreados → activo, no muestreados → inactivo) |
| `custom_sampler(shared_dyn)` | Implementación de `Sampler` del usuario — véase la nota sobre etapas personalizadas |

El valor predeterminado del constructor, cuando no se llama a `with_sampler`, es
`parent_based(always_on())` — seguir al padre y muestrear todas las raíces
locales.

El contrato del protocolo `Sampler` es **puro**: `should_sample` debe ser
libre de efectos secundarios, ya que se ejecuta en línea en cualquier hilo que inicie el
span. `TraceIdRatio` se basa en los 8 bytes BAJOS del identificador de traza (enmascarados
a 63 bits) según la guía de probabilidad consistente de OTel — los mismos
bytes que W3C Trace Context Level 2 designa como aleatorios, y los bytes que
el generador de identificadores predeterminado aleatoriza.

## Procesadores {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` selecciona la etapa:

| Manejador | Modo | Cuándo usarlo |
|-----------|------|---------------|
| `ProcessorHandle.simple(exporter)` | Síncrono — `on_end` exporta cada span muestreado como un lote de uno | Desarrollo, pruebas, herramientas de bajo volumen |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Canal acotado + tarea trabajadora desacoplada | Cargas de trabajo en producción |
| `ProcessorHandle.composite(children)` | Distribución en abanico; cada hijo recibe su propia copia de `SpanData`; los resultados se agregan con prioridad al primer fallo | Múltiples destinos |
| `ProcessorHandle.noop()` | Descarta todo | Predeterminado estructural |
| `ProcessorHandle.custom(shared_dyn)` | Implementación de `SpanProcessor` del usuario — véase la nota sobre etapas personalizadas | — |

Los exportadores reciben únicamente spans **muestreados**: tanto `simple` como `batch`
omiten los spans no muestreados (`RecordOnly`) en `on_end`, según el contrato
del SDK de OTel.

Configuración de `BatchProcessor`:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // capacidad del canal acotado; predeterminado 2048
    scheduled_delay: Duration,     // cadencia de vaciado; predeterminado 5 s
    max_export_batch_size: Int,    // umbral de exportación; predeterminado 512
    export_timeout: Duration,      // plazo límite entregado al flush/shutdown del exportador; predeterminado 30 s
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` encola un span muestreado sin bloquear a quien lo llama. Una cola llena
incrementa `BatchProcessor.dropped_spans()`. La tarea en segundo plano exporta al alcanzar
`max_export_batch_size` o cuando vence `scheduled_delay`. Conserva un
receptor durante toda la vida del procesador.

`force_flush(timeout)` y `shutdown(timeout)` encolan una petición y esperan a que
el exportador la confirme. El hilo llamador puede hacer avanzar este procesador
mientras espera. Ambas operaciones usan un único plazo límite entre el encolado y
la confirmación. Una cola llena al cumplirse ese plazo devuelve `QueueFull`, una
petición sin respuesta devuelve `Timeout` y un procesador cerrado devuelve
`ShutDown`.

## Exportadores {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` selecciona el destino:

| Manejador | Comportamiento |
|-----------|----------------|
| `ExporterHandle.noop()` | Descarta todo |
| `ExporterHandle.stdout()` | Una línea legible por span; un mutex serializa los lotes concurrentes |
| `ExporterHandle.in_memory(exp)` | Los clones comparten un búfer de salida. `lines_len()` cuenta sus entradas y `take_text()` las drena. |
| `ExporterHandle.custom(shared_dyn)` | Implementación de `SpanExporter` del usuario — véase la nota sobre etapas personalizadas |

Formato de línea de `ExporterHandle.stdout()`:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

Las exportaciones posteriores a `shutdown` fallan con `ExportErrorKind.ShutDown`.
Los exportadores de protocolos de red (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin,
formatos de proveedores) quedan fuera del árbol por diseño: viven en cogs
separados e implementan el protocolo de tres métodos. Ninguno se incluye dentro de
`core.tracing` actualmente.

### Errores estructurados de la canalización {#structured-pipeline-errors}

Cada etapa informa a través de `TraceExportResult`:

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

Los constructores fijan el contrato de reintentabilidad (`timeout` / `transport` /
`queue_full` son reintentables; `serialization` / `shut_down` /
`internal` son permanentes). `TraceExportResult.combine(other)`
agrega resultados de múltiples etapas con prioridad al primer fallo — lo usan
`force_flush` / `shutdown` del proveedor y el procesador compuesto.

## Propagación W3C Trace Context {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` es la implementación canónica sobre el par
de encabezados `traceparent` / `tracestate`:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Lado servidor — encabezados entrantes → SpanContext padre
let parent = prop.extract(&request_headers);   // is_remote == true

// Lado cliente — encabezados salientes
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Formato de encabezados:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Semántica del códec:

* **Inject** no escribe nada para un contexto inválido; `tracestate` se
  emite únicamente cuando no está vacío.
* **Extract** empareja los nombres de encabezados sin distinguir mayúsculas/minúsculas en ASCII, analiza
  estrictamente (exactamente 55 bytes, versión literalmente `"00"`, guiones en
  los desplazamientos fijos, dígitos hexadecimales insensibles a mayúsculas), rechaza identificadores de traza
  o span todo ceros según el mandato de W3C y devuelve
  `SpanContext.invalid()` ante cualquier malformación — quienes llaman solo
  ramifican sobre `is_valid()`. Los contextos extraídos se marcan con
  `is_remote = true`.
* **Análisis de `tracestate`**: recorta los espacios en blanco opcionales alrededor de cada
  miembro, omite los miembros malformados en lugar de hacer fallar el encabezado,
  limita estrictamente a 32 los miembros aceptados e ignora por completo encabezados de más de
  4096 bytes, de modo que un origen hostil no pueda introducir
  estado sin límite.

Funciones de conveniencia de un solo encabezado, útiles en los bordes donde no
interviene un mapa completo de encabezados:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // "" cuando ctx es inválido
let ctx2 = extract_traceparent(&value);       // contexto inválido si falla el análisis
```

## Integración con el sistema de contextos {#context-system-integration}

`core.context.standard` declara un **contexto** `Tracer` — el punto de sutura
de inyección de dependencias para código que desea rastreo sin
nombrar un trazador concreto:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

El tipo `Span` del contexto **es** `core.tracing.span.Span` — no hay
ninguna definición paralela. Las pruebas proporcionan un simulacro; producción instala un
proveedor que delega en `core.tracing.get_tracer(...)`. Aún no ha
aterrizado un proveedor de producción listo para usar que conecte el contexto con el
`TracerProvider` global, por lo que por ahora las aplicaciones enlazan esa
delegación por su cuenta. Consulta
[`stdlib/context`](/es/docs/stdlib/context) para conocer el propio sistema de contextos.

## Referencia de límites {#limits-reference}

| Constante | Módulo | Valor |
|-----------|--------|-------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 por `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Cola de lote / tamaño de lote / retardo / tiempo límite de exportación | `processor` | 2048 / 512 / 5 s / 30 s (predeterminados) |

Toda aplicación de límites es por *descarte silencioso* — la instrumentación nunca
lanza excepciones, nunca bloquea y nunca hace fallar la petición rastreada. Los únicos
indicadores observables son el retorno `Bool` de `AttributeSet.set` y
`BatchProcessor.dropped_spans()`.

## Notas de rendimiento {#performance-notes}

Presupuestos de diseño para la ruta crítica:

| Operación | Modelo de coste |
|-----------|-----------------|
| `generate_trace_id` / `generate_span_id` | dos / una extracciones de palabra CSPRNG mediante el intrínseco de plataforma |
| Mutador en un span no registrador / finalizado | una comprobación `Bool` + una carga atómica relajada, retorno inmediato — sin cerrojo |
| Mutador en un span registrador | adquisición de mutex + actualización de estado por copia en escritura (acotada por los límites por span) |
| `tracer.start_span` | una asignación de `SpanInner` + una de `Shared<Mutex<…>>` + coincidencia en línea del muestreador + una lectura de reloj de pared |
| `on_end` por lotes | un único `try_send` en un canal acotado |
| Despacho de manejador (muestreador / procesador / exportador) | una coincidencia de variante — sin búsqueda dinámica |
| `W3CTraceContext.inject` | codificación hexadecimal de ancho fijo en dos cadenas de encabezado |
| `SpanContext.clone()` | copia identificadores + banderas; realiza copia profunda de entradas de trace-state (habitualmente cero) |

## Limitaciones actuales {#current-limitations}

1. **Las etapas de canalización personalizadas (`…Custom`) aún no se pueden invocar.**
   El despacho de objetos de protocolo (`Shared<dyn Sampler>` y afines)
   no está operativo en el intérprete VBC: construir y
   configurar una etapa personalizada funciona, pero la primera llamada entra en
   pánico. Las variantes de manejador de mundo cerrado cubren todas las etapas
   integradas; las variantes `…Custom` cobrarán vida en cuanto se cierre la brecha
   del lenguaje, sin cambios en la API. Hasta entonces, los muestreadores /
   procesadores / exportadores de terceros no pueden ejecutarse.
2. **`SpanProcessor.on_start` recibe el contexto del span, no el
   `Span` activo** — los procesadores personalizados (una vez despachables) pueden
   observar inicios de span, pero no enriquecer el span en su lugar.
3. **Los exportadores integrados son `noop`, `stdout` e `in_memory`.** OTLP
   y los exportadores de proveedores son cogs separados tras el protocolo `SpanExporter`
   y heredan la limitación 1 por ahora.
4. **Sin propagación en proceso del «span actual».** La filiación es
   explícita — pasa el `SpanContext` padre a `start_span`;
   la propagación entre procesos mediante encabezados W3C está totalmente soportada.
5. **El contexto de inyección de dependencias `Tracer` no tiene un proveedor de producción
   listo para usar** — las aplicaciones lo enlazan por su cuenta con `get_tracer`.
6. **El comportamiento en tiempo de ejecución del trabajador por lotes y parte del Nivel AOT aún
   están siendo fijados por conformidad.** Las suites de identificadores, contexto, span
   y muestreador están en verde bajo AOT; las suites restantes siguen el trabajo
   del compilador en curso.

## Véase también {#see-also}

- [`stdlib/metrics`](/es/docs/stdlib/metrics) — instrumentación
  agregada; complementaria a las trazas por evento.
- [`stdlib/context`](/es/docs/stdlib/context) — el sistema de contextos que
  aloja el punto de sutura de inyección de dependencias `Tracer`.
- [`stdlib/net/weft`](/es/docs/stdlib/net/weft/overview) — la capa de
  middleware del lado del servidor para la que este módulo está diseñado para
  instrumentar.