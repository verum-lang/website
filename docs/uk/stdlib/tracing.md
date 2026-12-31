---
sidebar_position: 44
title: "core.tracing — розподілене трасування (сумісне з OpenTelemetry)"
description: "Сумісні з OpenTelemetry ідентифікатори, контексти спанів, живі спани, семплери, процесори, експортери (noop, stdout, у пам’яті, файловий), поширення W3C Trace Context та контекстний постачальник TracingTracer."
status: partial
status_detail: "Набори тестів відповідності в інтерпретаторі проходять для всіх 12 підмодулів у core-tests/tracing (stable для id, attribute, context, resource, span, sampler, exporter, processor і pipeline; partial для propagation, provider і tracer). Користувацькі етапи протокольних об’єктів, шляхи виконання пакетного робітника та повний нативний паритет AOT залишаються частковими."
locale: "uk"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/uk/docs/stdlib/tracing"
---

# `core.tracing` — розподілене трасування {#core-tracing-distributed-tracing}

**Шар:** Кільце 3 (`runtime`) · **Монтування:** `mount core.tracing.*;` або попідмодульно `mount core.tracing.<submodule>.*;`

`core.tracing` надає основу трасування Verum, сумісну з OpenTelemetry:
128-бітні/64-бітні ідентифікатори, поширення W3C Trace Context, живі дескриптори
`Span`, головні семплери (head-based), синхронні та пакетні процесори,
вбудовані експортери (`NoopExporter`, `StdoutExporter`, `InMemoryExporter`,
`FileExporter`) і продакшн-постачальника `TracingTracer` для
`core.context.standard.Tracer`.

Модуль розділяє **API** (типи, яких торкається код інструментування: `Span`,
`SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`) та
**SDK** (конфігурований конвеєр семплер → процесор → експортер, налаштований
через `TracerProvider`). Етапи конвеєра диспетчеризуються статично через
замкнуті переліки-дескриптори (`SamplerHandle`, `ProcessorHandle`,
`ExporterHandle`, `IdGeneratorHandle` та `TracerHandle`); перші чотири мають
варіант виходу `*Custom` для користувацьких реалізацій протоколів (див.
[Обмеження](#current-limitations)), тоді як `TracerHandle` диспетчеризує
між `ThSdk(Shared<SdkTracer>)` і `ThNoop(NoopTracer)`.

## Вибір компонента трасування {#choosing-a-tracing-component}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Створювати спани, додавати атрибути/події/зв’язки та записувати статус в інструментованому коді | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Керувати частотою головного семплювання (head-based) або спадкуванням рішення від батьківського спана | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Передавати завершені спани синхронно, пакетами або одразу до кількох приймачів | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Виводити спани в stdout, перехоплювати їх у пам’яті для тестів, записувати у файли або відкидати | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| Поширювати W3C-заголовки `traceparent`/`tracestate` або зв’язувати трасування з `core.context.standard.Tracer` | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Збирати агреговані лічильники, показники та гістограми затримок замість трас окремих запитів | [`core.metrics`](./metrics) | Суміжний модуль телеметрії |

## Відповідність специфікаціям {#spec-alignment}

| Специфікація | Охоплення |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, решітка статусів, атрибути, події, зв’язки |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Конвеєр семплера, процесора, експортера та `TracerProvider` |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Кодек HTTP-заголовків `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Загальнопроцесні атрибути (`service.name`, `service.version`, `schema_url`) |

## Структура модулів {#module-layout}

| Підмодуль | Публічна поверхня |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, протокол `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — загальнопроцесні атрибути телеметрії |
| `core.tracing.data` | Заморожений шар даних і базові реалізації: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | Протокол `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | Протокол `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | Протокол `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (живий дескриптор), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Протокол `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — продакшн-постачальник, що зв’язує `core.context.standard.Tracer` із глобальним `TracerProvider` |
| `core.tracing.propagation` | Протокол `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Парасольковий простір імен `core.tracing.*` реекспортує цю основну поверхню,
включно з `FileExporter` і `TracingTracer`.

## Швидкий старт {#quick-start}

Створіть локальний `TracerProvider`, запустіть вибраний `Span` з атрибутами, виконайте оборотне перетворення його заголовка W3C `traceparent`, установіть статус спана та коректно завершіть роботу конвеєра:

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

## Конвеєр {#pipeline}

```mermaid
flowchart LR
    I[Інструментування] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[(Бекенд)]
```

`TracerProvider` володіє одним семплером, опційним процесором (із
розгалуженням через `CompositeProcessor`, коли зареєстровано кілька
процесорів), генератором ідентифікаторів та одним спільним `Resource`.
Завершення спана через `Span.end()` заморожує його у `SpanData` та передає
прикріпленому процесору; вихід спана з області видимості без виклику `end()`
за задумом відкидає його.

## Налаштування {#setup}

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

Встановлюйте постачальника один раз під час запуску й отримуйте трасувальник
один раз на компонент:

- Встановлення заміни залишає попереднього постачальника та всі вже видані
  трасувальники працездатними; спершу викличте `shutdown(timeout)` на
  попередньому постачальнику, якщо він утримує буферизовані спани.

### Вибір експортера {#choosing-an-exporter}

| Експортер | Конструктор дескриптора | Найкраще підходить для |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Продакшн-бенчмарків або вимкненої телеметрії з мінімальними накладними витратами |
| `StdoutExporter` | `ExporterHandle.stdout()` | Локальної розробки CLI та збирачів логів у контейнерах |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Юніт- і інтеграційних тестів, що перевіряють точні експортовані `SpanData` |
| `FileExporter` | `ExporterHandle.file(path)` | Офлайн-захоплення трейсів у локальні файли JSONL/логів |
- До встановлення будь-якого постачальника `global_tracer_provider()` повертає
  новий порожній (no-op) постачальник. Постачальник із нулем процесорів
  створює дескриптори `NoopTracer`, які все одно поширюють дійсні батьківські
  контексти.
- `ProcessorHandle.batch(...)` і `ProcessorHandle.batch_with(...)` запускають
  фонового робітника через `spawn_detached`, тож потребують активного
  асинхронного середовища виконання. `ProcessorHandle.simple(...)` є синхронним.

## Ідентифікатори (`core.tracing.id`) {#identifiers-core-tracing-id}

| Тип | Байти | Шістнадцяткові цифри | Недійсне сигнальне значення |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | усі нулі |
| `SpanId` | 8 | 16 | усі нулі |

Обидва типи обгортають байтові масиви фіксованого розміру (`[UInt8; 16]` і
`[UInt8; 8]`), конструюються через `from_bytes` або `invalid()`, інспектуються
через `as_bytes()` та `is_invalid()`, перетворюються через `to_hex()` (у
нижньому регістрі) і `from_hex(&[Byte]) -> Maybe<Self>` (нечутливо до регістру,
повертає `Maybe.None` при хибній довжині або не-hex байтах) та реалізують
`PartialEq`, `Eq`, `Hash`, `Display` (канонічний нижній регістр hex) і `Debug`.

### Генерація ідентифікаторів {#id-generation}

`generate_trace_id()` і `generate_span_id()` беруть 64-бітні слова з
платформного інтринсика CSPRNG (`@intrinsic("random_u64")`) — того самого
джерела ентропії, яке використовують UUID RFC 9562 — гарантуючи ненульовий
вивід і рівномірний розподіл по молодших 63 бітах, які використовує
`TraceIdRatio`. Проте не використовуйте ідентифікатори трейсів чи спанів як
токени безпеки.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` обирає або `default_id_generator()` (`DefaultIdGenerator`,
який делегує до платформного CSPRNG `generate_trace_id()` / `generate_span_id()`),
або `custom_id_generator(Shared<dyn IdGenerator>)` (із урахуванням обмеження
щодо користувацьких етапів нижче).

## `SpanContext`, `TraceFlags` і `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` є повністю нульовим сигнальним значенням «без
  батьківського спана»; `is_valid()` має значення `true` тоді й лише тоді,
  коли і `trace_id`, і `span_id` ненульові.
- Методи доступу (`trace_id()`, `span_id()`, `flags()`, `trace_state()`,
  `is_remote()`, `is_sampled()`) повертають власні копії.
- `TraceFlags` обгортає байт прапорців W3C (`new`, `default`, `sampled`,
  `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` — це незмінно-подібний список вендорів W3C §3.3 (`empty`, `len`,
  `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`,
  `entries()`, `clone()`). `with` додає нові/оновлені ключі на початок згідно
  з правилами W3C і відхиляє порожні ключі або записи, що перевищують
  `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256) або
  `TRACESTATE_MAX_MEMBERS` (32).

## Атрибути та `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` охоплює вісім варіантів значень OpenTelemetry: `Text(Text)`,
`Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`,
`BoolArray(List<Bool>)`, `IntArray(List<Int>)` і `FloatArray(List<Float>)`,
із `.kind() -> AttributeKind` (`KText` .. `KFloatArray`) та рівністю за
значенням `Eq`.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`,
`get(&key) -> Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`,
`clone()`) зберігає порядок вставлення та реалізує `PartialEq` і `Eq` (рівність чутлива до порядку). `set`
замінює наявні ключі на місці та мовчки відкидає вставлення після досягнення
`ATTRIBUTE_COUNT_LIMIT` (`128`) записів, повертаючи `false`, щоб інструментування
ніколи не зламало трасований запит.

`Resource` прикріплює спільні загальнопроцесні атрибути до кожного спана:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Конструктори та методи: `Resource.empty()`, `Resource.service(&name, &version)`,
`Resource.from_attributes(set)`, `.with_attribute(key, value)`,
`.with_schema_url(url)`, `.merge(&other)` (`other` перемагає при конфліктах
ключів і непорожньому `schema_url`), `.attributes()`, `.schema_url()`,
`.attributes_count()`, `.clone()` та `Eq`.

## Спани (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` і `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` дотримується решітки переходів OpenTelemetry:

| Поточний статус | Запитано `Ok` | Запитано `Error` |
| --- | --- | --- |
| `Unset` | застосовується | застосовується |
| `Ok` | ігнорується | застосовується |
| `Error` | ігнорується | ігнорується (фінальний) |

### Запуск, зміна та завершення спана {#starting-mutating-and-ending-a-span}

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

Основні гарантії життєвого циклу:

- Відсіяні (`SamplingDecision.Drop`) спани повертають незаписуваний `Span` із
  дійсним `SpanContext`, щоб вихідні заголовки `traceparent` зберігали
  безперервність трасування.
- `Span.clone()` поділяє той самий стан записування та завершення, а `Span` реалізує `Display` і `Debug`. `context()`
  і `is_recording()` є безблокувальними.
- Обмеження застосовуються мовчки: `ATTRIBUTE_COUNT_LIMIT` (128),
  `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` і `end_at(instant)` ідемпотентні: перший виклик запечатує спан під
  блокуванням і звільняє блокування перед передачею незмінного `SpanData`
  процесору. Подальші зміни та виклики `end()` є порожніми операціями (no-op).
- `SpanData` надає власні методи доступу для `name()`, `context()`,
  `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`,
  `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`,
  `links()`, `status()`, `resource()`, `instrumentation_scope()` та
  `instrumentation_version()`.

## Семплери (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` має три варіанти: `Drop` (не записується, не експортується,
контекст усе одно поширюється), `RecordOnly` (записується локально, ніколи не
експортується) і `RecordAndSample` (записується та експортується, встановлює
прапорець вибірки).

| Фабрика (`SamplerHandle`) | Правило рішення |
| --- | --- |
| `always_on()` | Безумовно `RecordAndSample` |
| `always_off()` | Безумовно `Drop` |
| `trace_id_ratio(r: Float)` | Детерміновано за молодшими 63 бітами `TraceId`: вибирається тоді й лише тоді, коли `key < r * 2^63` (`r >= 1.0` вибирає все без переповнення) |
| `parent_based(root)` | Кореневі спани звертаються до `root`; дочірні спани наслідують прапорець вибірки батьківського (типовий семплер `TracerProvider` — `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | Користувацька реалізація `Sampler` (див. [Обмеження](#current-limitations)) |

## Процесори (`core.tracing.processor`) {#processors-core-tracing-processor}

| Дескриптор (`ProcessorHandle`) | Режим | Примітки |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Синхронний (`SimpleProcessor`) | Експортує кожен вибраний спан як пакет з 1 елемента в `on_end` |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Асинхронний робітник (`BatchProcessor`) | Обмежений канал + від’єднана задача-робітник; відкидає при переповненні черги та збільшує `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Розгалуження (`CompositeProcessor`) | Клонує `SpanData` кожному нащадку (останній бере у власність); `force_flush` / `shutdown` об’єднують результати за правилом «перша помилка перемагає» |
| `ProcessorHandle.noop()` | Порожній | Відкидає всі спани |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Користувацький | Користувацька реалізація `SpanProcessor` (див. [Обмеження](#current-limitations)) |

`BatchConfig.default()` встановлює `max_queue_size = 2048`,
`scheduled_delay = 5 s`, `max_export_batch_size = 512` та
`export_timeout = 30 s` (будівельники: `with_queue_size`,
`with_scheduled_delay`, `with_max_export_batch_size`, `with_export_timeout`).
Як `SimpleProcessor`, так і `BatchProcessor` пропускають невибрані (`RecordOnly`)
спани. `force_flush(timeout)` і `shutdown(timeout)` діють як бар’єри спорожнення
зі спільним дедлайном для постановки в чергу та підтвердження робітником,
повертаючи `QueueFull`, `Timeout` або `ShutDown` у разі невдачі.

## Експортери (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` розширює `Send + Sync` методами
`export(&self, spans: &List<SpanData>) -> TraceExportResult`,
`force_flush(&self, timeout: Duration) -> TraceExportResult` і
`shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Дескриптор (`ExporterHandle`) | Конкретний тип | Поведінка |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Відкидає всі спани |
| `ExporterHandle.stdout()` | `StdoutExporter` | Серіалізований м’ютексом людиночитний рядок на спан у stdout |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Спільний буфер у пам’яті для тестів (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Дописує рядки спанів, розділені новим рядком, у `path` (читання-дописування-запис на пакет; підходить для обсягів розробки/тестування; помилки вводу/виводу повертають `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Користувацький | Користувацька реалізація `SpanExporter` (див. [Обмеження](#current-limitations)) |

Формат сформованого рядка, який видають `StdoutExporter`, `InMemoryExporter` і
`FileExporter`:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Структуровані помилки конвеєра {#structured-pipeline-errors}

`TraceExportResult` є `Success | Failure(ExportError)` із методами
`is_success()`, `is_failure()`, `clone()` і комбінуванням із пріоритетом
першої помилки `combine(other)`.

`ExportErrorKind` класифікує збої експорту та реалізує `Display`, `Debug`,
`PartialEq` і `Eq`:

| Варіант | `Display` | `Debug` | Типовий конструктор `retryable` |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` містить `kind: ExportErrorKind`, `message: Text` і
`retryable: Bool` (доступні через `kind()`, `message()`, `is_retryable()`,
`clone()`, плюс `ExportError.new(kind, message, retryable)`). `ExportError`
реалізує `Display`, `Debug`, `PartialEq` та `Eq`: як `Display`, так і
`Debug` форматують як `export error [<kind>, <retryable|permanent>]: <message>`,
а рівність порівнює `(kind, message, retryable)` структурно.

## Поширення W3C Trace Context (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` реалізує `TextMapPropagator` (`inject`, `extract`,
`fields`) над списками HTTP-заголовків `List<(Text, Text)>`, доповнений
помічниками для одного заголовка `inject_traceparent(&ctx) -> Text` та
`extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true, коли дійсний

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- Формат `traceparent`: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>`
  (строго 55 байтів, версія `"00"`, нечутливий до регістру hex при вилученні,
  повністю нульові ідентифікатори трейса/спана відхиляються).
- Розбір `tracestate` обрізає необов’язкові пробільні символи, пропускає
  некоректні записи, обмежує кількість 32 учасниками та ігнорує заголовки
  понад 4096 байтів.

## Інтеграція із системою контекстів (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` оголошує `context Tracer`, а
`core.tracing.provider.TracingTracer` (реекспортований як
`core.tracing.TracingTracer`) є штатним продакшн-постачальником, що з’єднує
цю точку впровадження залежностей (DI) із глобальним `TracerProvider`:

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

### API `TracingTracer` {#tracingtracer-api}

| Метод | Сигнатура | Поведінка |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Отримує іменований `TracerHandle` із глобального постачальника з порожнім стеком відкритих спанів |
| `start_span` | `fn(&self, name: Text) -> Span` | Запускає спан, автоматично прив’язаний як дочірній до найвнутрішнішого відкритого спана (або новий кореневий, коли стек порожній), і кладе його у внутрішньо-змінний стек LIFO |
| `end_span` | `fn(&self, span: Span)` | Викликає `span.end()` і видаляє найвнутрішніший запис стека, що відповідає `span.context().span_id()` (позачергові завершення залишають внутрішні спани відкритими) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Встановлює атрибут `Text` на найвнутрішнішому відкритому спані |
| `add_event` | `fn(&self, name: Text)` | Додає подію з часовою міткою до найвнутрішнішого відкритого спана |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Повертає 32-символьний hex-ідентифікатор трасування W3C найвнутрішнішого відкритого спана або `Maybe.None` |

## Обмеження та бюджети продуктивності {#limits-and-performance-budgets}

| Константа / Обмеження | Модуль | Значення |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 на `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 на `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 на `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Черга / пакет / затримка / тайм-аут `BatchConfig.default()` | `processor` | 2048 / 512 / 5 с / 30 с |

Усі обмеження мовчки відкидають надлишок, не кидаючи винятків і не блокуючи
трасований запит. На гарячому шляху незаписувані або завершені спани
повертають керування після однієї перевірки `Bool` і одного атомарного читання;
зміни під час запису захоплюють м’ютекс спана та виконують copy-on-write у
межах наведених лімітів; диспетчеризація дескрипторів компілюється в пряме
зіставлення варіантів.

## Обмеження {#current-limitations}

1. **Користувацькі (`*Custom`) етапи конвеєра ще не можна викликати.** Диспетчеризація протокольних об’єктів (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) ще не працює в інтерпретаторі VBC: конструювання та налаштування користувацького етапу проходить успішно, але його виклик спричиняє паніку. Використовуйте замкнуті вбудовані дескриптори, доки не запрацює диспетчеризація протокольних об’єктів.
2. **`SpanProcessor.on_start` отримує `&SpanContext`, а не живий `Span`.** Процесори можуть спостерігати за початком спанів, але не можуть змінювати атрибути спана на місці під час `on_start`.
3. **Вбудовані експортери — лише `noop`, `stdout`, `in_memory` і `file`.** Експортери дротових протоколів (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) живуть поза деревом за `SpanExporter` і успадковують обмеження 1. `FileExporter` використовує читання-дописування-запис на кожен пакет і призначений для обсягів розробки/тестування, а не для високопродуктивних продакшн-потоків.
4. **Явне батьківство у `TracerHandle.start_span`.** Прямі виклики `TracerHandle.start_span` вимагають явного батьківського `&SpanContext`; для автоматичного батьківства за поточним спаном LIFO в межах задачі використовуйте `TracingTracer` через контекст DI `Tracer`.
5. **Частковий нативний паритет AOT і покриття пакетного робітника.** Набори для ідентифікаторів, контексту, спана та семплера проходять під AOT; повний нативний паритет і покриття асинхронного пакетного робітника залишаються частковими.

## Статус {#status}

| Підмодуль | Статус | Набір тестів відповідності |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Наскрізний конвеєр доставки | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## Див. також {#see-also}

- [`core.metrics`](./metrics.md) — агреговане інструментування, що доповнює поподійне трасування.
- [`core.context`](./context.md) — система впровадження залежностей, яка містить точку інтеграції контексту `Tracer`.
- [`core.net`](./net.md) — мережевий стек, де заголовки W3C Trace Context поширюються між сервісами.
