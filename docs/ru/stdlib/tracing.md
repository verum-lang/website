---
sidebar_position: 44
title: "core.tracing — распределённая трассировка (совместимая с OpenTelemetry)"
description: "Совместимые с OpenTelemetry идентификаторы, контексты спанов, живые спаны, сэмплеры, процессоры, экспортёры (noop, stdout, in-memory, file), передача W3C Trace Context и провайдер контекста TracingTracer."
status: partial
status_detail: "Наборы тестов соответствия в интерпретаторе проходят для всех 12 подмодулей в core-tests/tracing (stable для id, attribute, context, resource, span, sampler, exporter, processor и pipeline; partial для propagation, provider и tracer). Пользовательские этапы на объектах протоколов, пути среды выполнения для пакетного воркера и полный паритет с нативным AOT остаются частичными."
locale: "ru"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/ru/docs/stdlib/tracing"
---

# `core.tracing` — распределённая трассировка {#core-tracing-distributed-tracing}

**Слой:** Кольцо 3 (`runtime`) · **Монтирование:** `mount core.tracing.*;` или по подмодулям `mount core.tracing.<submodule>.*;`

`core.tracing` предоставляет совместимую с OpenTelemetry подсистему
трассировки Verum: 128- и 64-битные идентификаторы, передачу W3C Trace
Context, живые дескрипторы `Span`, сэмплеры с решением в начале трассы,
синхронные и пакетные процессоры, встроенные экспортёры (`NoopExporter`,
`StdoutExporter`, `InMemoryExporter`, `FileExporter`) и промышленный провайдер
`TracingTracer` для `core.context.standard.Tracer`.

Модуль разделяет **API** (типы, к которым обращается инструментирующий код:
`Span`, `SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`,
`SpanStatus`) и **SDK** (настраиваемый конвейер сэмплер → процессор →
экспортёр, конфигурируемый через `TracerProvider`). Этапы конвейера
диспетчеризуются статически через закрытые перечисления-дескрипторы
(`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle` и
`TracerHandle`); первые четыре содержат вариант `*Custom` для
пользовательских реализаций протоколов (см. [Ограничения](#current-limitations)),
тогда как `TracerHandle` выбирает между `ThSdk(Shared<SdkTracer>)` и
`ThNoop(NoopTracer)`.

## Выбор компонента трассировки {#choosing-a-tracing-component}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Создавать спаны, прикреплять атрибуты/события/ссылки и записывать статус в инструментированном коде | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Управлять частотой сэмплирования в начале трассы или наследованием решения от родительского спана | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Передавать завершённые спаны синхронно, пакетами или сразу в несколько приёмников | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Выводить спаны в stdout, перехватывать их в памяти в тестах, записывать в файлы или отбрасывать | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| Передавать W3C-заголовки `traceparent`/`tracestate` или связывать трассировку с `core.context.standard.Tracer` | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Собирать агрегированные счётчики, датчики и гистограммы задержек вместо трасс по отдельным запросам | [`core.metrics`](./metrics) | Смежный модуль телеметрии |

## Соответствие спецификациям {#spec-alignment}

| Спецификация | Область охвата |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, решётка статусов, атрибуты, события, ссылки |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Конвейер сэмплера, процессора, экспортёра и `TracerProvider` |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Кодек HTTP-заголовков `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Общепроцессные атрибуты (`service.name`, `service.version`, `schema_url`) |

## Структура модуля {#module-layout}

| Подмодуль | Публичный интерфейс |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, протокол `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — общепроцессные атрибуты телеметрии |
| `core.tracing.data` | Замороженный слой данных и базовые реализации: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | Протокол `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | Протокол `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | Протокол `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (живой дескриптор), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Протокол `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — промышленный провайдер, связывающий `core.context.standard.Tracer` с глобальным `TracerProvider` |
| `core.tracing.propagation` | Протокол `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Зонтичное пространство имён `core.tracing.*` реэкспортирует всю эту основную
поверхность, включая `FileExporter` и `TracingTracer`.

## Быстрый старт {#quick-start}

Создайте локальный `TracerProvider`, запустите сэмплированный `Span` с атрибутами, выполните обратимую передачу его заголовка W3C `traceparent`, установите статус спана и корректно завершите работу конвейера:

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

## Конвейер {#pipeline}

```mermaid
flowchart LR
    I[Инструментация] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[(Бэкенд)]
```

`TracerProvider` владеет одним сэмплером, опциональным процессором (с разветвлением
через `CompositeProcessor` при регистрации нескольких процессоров), генератором
идентификаторов и одним разделяемым `Resource`. Завершение спана через
`Span.end()` замораживает его в `SpanData` и передаёт подключённому процессору;
удаление спана без вызова `end()` отбрасывает его намеренно.

## Настройка {#setup}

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

Установите провайдер один раз при запуске и получайте трассировщик один раз на
каждый компонент:

- Установка нового провайдера оставляет предыдущий провайдер и все уже выданные
  трассировщики работоспособными; вызовите сначала `shutdown(timeout)` на
  предыдущем провайдере, если он удерживает буферизованные спаны.

### Выбор экспортёра {#choosing-an-exporter}

| Экспортёр | Конструктор дескриптора | Для чего лучше всего подходит |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Продакшен-бенчмарки или отключённая телеметрия с минимальными накладными расходами |
| `StdoutExporter` | `ExporterHandle.stdout()` | Локальная разработка CLI и сборщики логов из контейнеров |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Модульные и интеграционные тесты, проверяющие точные экспортированные `SpanData` |
| `FileExporter` | `ExporterHandle.file(path)` | Автономный сбор трасс в локальные JSONL/лог-файлы |

- До установки любого провайдера `global_tracer_provider()` возвращает свежий
  пустой (no-op) провайдер. Провайдер без процессоров создаёт дескрипторы
  `NoopTracer`, которые по-прежнему передают действительные родительские
  контексты.
- `ProcessorHandle.batch(...)` и `ProcessorHandle.batch_with(...)` запускают
  фоновый воркер через `spawn_detached` и потому требуют активной асинхронной
  среды выполнения. `ProcessorHandle.simple(...)` работает синхронно.

## Идентификаторы (`core.tracing.id`) {#identifiers-core-tracing-id}

| Тип | Байтов | Hex-цифр | Недопустимое сигнальное значение |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | все нули |
| `SpanId` | 8 | 16 | все нули |

Оба типа оборачивают массивы байтов фиксированного размера (`[UInt8; 16]` и
`[UInt8; 8]`), конструируются через `from_bytes` или `invalid()`, проверяются
через `as_bytes()` и `is_invalid()`, преобразуются через `to_hex()` (нижний
регистр) и `from_hex(&[Byte]) -> Maybe<Self>` (нечувствительный к регистру hex,
возвращает `Maybe.None` при неверной длине или не-hex байтах) и реализуют
`PartialEq`, `Eq`, `Hash`, `Display` (канонический нижний регистр hex) и `Debug`.

### Генерация идентификаторов {#id-generation}

`generate_trace_id()` и `generate_span_id()` берут 64-битные слова из
платформенного интринсика CSPRNG (`@intrinsic("random_u64")`) — того же
источника энтропии, что и UUID по RFC 9562 — гарантируя ненулевой вывод и
равномерное распределение по младшим 63 битам, используемым в `TraceIdRatio`.
Тем не менее не используйте идентификаторы трасс или спанов в качестве
токенов безопасности.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` выбирает либо `default_id_generator()`
(`DefaultIdGenerator`, делегирующий платформенному CSPRNG
`generate_trace_id()` / `generate_span_id()`), либо
`custom_id_generator(Shared<dyn IdGenerator>)` (с учётом ограничения для
пользовательских этапов ниже).

## `SpanContext`, `TraceFlags` и `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` — полностью нулевое сигнальное значение «нет родителя»;
  `is_valid()` равно `true` тогда и только тогда, когда и `trace_id`, и
  `span_id` ненулевые.
- Методы доступа (`trace_id()`, `span_id()`, `flags()`, `trace_state()`,
  `is_remote()`, `is_sampled()`) возвращают владеемые копии.
- `TraceFlags` оборачивает байт флагов W3C (`new`, `default`, `sampled`,
  `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` — иммутабельный по стилю список поставщиков по W3C §3.3
  (`empty`, `len`, `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) ->
  TraceState`, `entries()`, `clone()`). `with` добавляет новые/обновлённые
  ключи в начало согласно правилам W3C и отклоняет пустые ключи или записи,
  превышающие `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256)
  или `TRACESTATE_MAX_MEMBERS` (32).

## Атрибуты и `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` охватывает восемь вариантов значений OpenTelemetry: `Text(Text)`,
`Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`,
`BoolArray(List<Bool>)`, `IntArray(List<Int>)` и `FloatArray(List<Float>)`, с
`.kind() -> AttributeKind` (`KText` .. `KFloatArray`) и сравнением `Eq` по
значению.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`, `get(&key) ->
Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`, `clone()`)
сохраняет порядок вставки и реализует `PartialEq` и `Eq` (равенство
чувствительно к порядку). `set` заменяет
существующие ключи на месте и тихо отбрасывает вставки по достижении
`ATTRIBUTE_COUNT_LIMIT` (`128`) записей, возвращая `false`, чтобы
инструментация никогда не приводила к отказу трассируемого запроса.

`Resource` прикрепляет общие общепроцессные атрибуты к каждому спану:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Конструкторы и методы: `Resource.empty()`, `Resource.service(&name, &version)`,
`Resource.from_attributes(set)`, `.with_attribute(key, value)`,
`.with_schema_url(url)`, `.merge(&other)` (при конфликте ключей и непустом
`schema_url` побеждает `other`), `.attributes()`, `.schema_url()`,
`.attributes_count()`, `.clone()` и `Eq`.

## Спаны (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` и `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` принудительно соблюдает решётку переходов OpenTelemetry:

| Текущий статус | Запрошено `Ok` | Запрошено `Error` |
| --- | --- | --- |
| `Unset` | применяется | применяется |
| `Ok` | игнорируется | применяется |
| `Error` | игнорируется | игнорируется (финальный) |

### Запуск, изменение и завершение спана {#starting-mutating-and-ending-a-span}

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

Ключевые гарантии жизненного цикла:

- Отброшенные сэмплом (`SamplingDecision.Drop`) спаны возвращают
  незаписывающий `Span`, несущий действительный `SpanContext`, чтобы исходящие
  заголовки `traceparent` сохраняли непрерывность трассы.
- `Span.clone()` разделяет то же состояние записи и завершения, а `Span`
  реализует `Display` и `Debug`. `context()` и `is_recording()` не используют
  блокировок.
- Лимиты применяются тихо: `ATTRIBUTE_COUNT_LIMIT` (128), `SPAN_EVENT_LIMIT`
  (128), `SPAN_LINK_LIMIT` (128).
- `end()` и `end_at(instant)` идемпотентны: первый вызов запечатывает спан под
  блокировкой и освобождает её до передачи неизменяемого `SpanData`
  процессору. Последующие мутации и вызовы `end()` являются пустыми операциями.
- `SpanData` предоставляет владеющие методы доступа для `name()`, `context()`,
  `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`,
  `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`,
  `links()`, `status()`, `resource()`, `instrumentation_scope()` и
  `instrumentation_version()`.

## Сэмплеры (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` имеет три варианта: `Drop` (не записывается, не
экспортируется, контекст всё равно передаётся), `RecordOnly` (записывается
локально, никогда не экспортируется) и `RecordAndSample` (записывается и
экспортируется, устанавливает флаг сэмплирования).

| Фабрика (`SamplerHandle`) | Правило решения |
| --- | --- |
| `always_on()` | Безусловно `RecordAndSample` |
| `always_off()` | Безусловно `Drop` |
| `trace_id_ratio(r: Float)` | Детерминировано по младшим 63 битам `TraceId`: сэмплируется тогда и только тогда, когда `key < r * 2^63` (`r >= 1.0` сэмплирует всё без переполнения) |
| `parent_based(root)` | Корневые спаны опрашивают `root`; дочерние следуют флагу сэмплирования родителя (сэмплер по умолчанию для `TracerProvider` — `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | Пользовательская реализация `Sampler` (см. [Ограничения](#current-limitations)) |

## Процессоры (`core.tracing.processor`) {#processors-core-tracing-processor}

| Дескриптор (`ProcessorHandle`) | Режим | Примечания |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Синхронный (`SimpleProcessor`) | Экспортирует каждый сэмплированный спан пакетом из 1 элемента в `on_end` |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Асинхронный воркер (`BatchProcessor`) | Ограниченный канал + отсоединяемая задача-воркер; отбрасывает при переполнении очереди и увеличивает `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Разветвление (`CompositeProcessor`) | Клонирует `SpanData` каждому дочернему процессору (последний забирает владение); `force_flush` / `shutdown` объединяются по первому сбою |
| `ProcessorHandle.noop()` | Пустой (no-op) | Отбрасывает все спаны |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Пользовательский | Пользовательская реализация `SpanProcessor` (см. [Ограничения](#current-limitations)) |

`BatchConfig.default()` устанавливает `max_queue_size = 2048`,
`scheduled_delay = 5 s`, `max_export_batch_size = 512` и
`export_timeout = 30 s` (строители: `with_queue_size`, `with_scheduled_delay`,
`with_max_export_batch_size`, `with_export_timeout`). И `SimpleProcessor`, и
`BatchProcessor` пропускают несэмплированные (`RecordOnly`) спаны.
`force_flush(timeout)` и `shutdown(timeout)` работают как барьеры сброса с
одним общим дедлайном для постановки в очередь и подтверждения воркера,
возвращая при сбое `QueueFull`, `Timeout` или `ShutDown`.

## Экспортёры (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` расширяет `Send + Sync` методами
`export(&self, spans: &List<SpanData>) -> TraceExportResult`,
`force_flush(&self, timeout: Duration) -> TraceExportResult` и
`shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Дескриптор (`ExporterHandle`) | Конкретный тип | Поведение |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Отбрасывает все спаны |
| `ExporterHandle.stdout()` | `StdoutExporter` | Сериализованная мьютексом человекочитаемая строка на каждый спан в stdout |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Разделяемый буфер в памяти для тестов (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Дописывает строки спанов с разделителем новой строки в `path` (чтение-добавление-запись на пакет; подходит для объёмов разработки/тестирования; ошибки I/O возвращают `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Пользовательский | Пользовательская реализация `SpanExporter` (см. [Ограничения](#current-limitations)) |

Формат строки, выдаваемый `StdoutExporter`, `InMemoryExporter` и `FileExporter`:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Структурированные ошибки конвейера {#structured-pipeline-errors}

`TraceExportResult` имеет вид `Success | Failure(ExportError)` с методами
`is_success()`, `is_failure()`, `clone()` и объединением по первому сбою
`combine(other)`.

`ExportErrorKind` классифицирует сбои экспорта и реализует `Display`, `Debug`,
`PartialEq` и `Eq`:

| Вариант | `Display` | `Debug` | Конструктор `retryable` по умолчанию |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` несёт `kind: ExportErrorKind`, `message: Text` и `retryable: Bool`
(доступны через `kind()`, `message()`, `is_retryable()`, `clone()`, а также
`ExportError.new(kind, message, retryable)`). `ExportError` реализует `Display`,
`Debug`, `PartialEq` и `Eq`: и `Display`, и `Debug` форматируются как
`export error [<kind>, <retryable|permanent>]: <message>`, а равенство
сравнивает `(kind, message, retryable)` структурно.

## Передача W3C Trace Context (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` реализует `TextMapPropagator` (`inject`, `extract`,
`fields`) поверх списков HTTP-заголовков `List<(Text, Text)>`, дополненный
вспомогательными функциями для одного заголовка `inject_traceparent(&ctx) ->
Text` и `extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true, если валиден

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- Формат `traceparent`: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>`
  (строго 55 байтов, версия `"00"`, нечувствительный к регистру hex при
  извлечении, полностью нулевые ID трассы/спана отклоняются).
- Разбор `tracestate` обрезает необязательные пробелы, пропускает
  некорректные записи, ограничивается 32 элементами и игнорирует заголовки
  длиннее 4096 байтов.

## Интеграция с системой контекстов (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` объявляет `context Tracer`, а
`core.tracing.provider.TracingTracer` (реэкспортируемый как
`core.tracing.TracingTracer`) — это поставляемый промышленный провайдер,
связывающий этот стык DI с глобальным `TracerProvider`:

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

| Метод | Сигнатура | Поведение |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Получает именованный `TracerHandle` из глобального провайдера с пустым стеком открытых спанов |
| `start_span` | `fn(&self, name: Text) -> Span` | Запускает спан с автоматическим родителем на самом внутреннем открытом спане (или новый корень при пустом стеке) и помещает его в LIFO-стек с внутренней изменяемостью |
| `end_span` | `fn(&self, span: Span)` | Вызывает `span.end()` и удаляет самую внутреннюю запись стека, совпадающую с `span.context().span_id()` (завершение не по порядку оставляет внутренние спаны открытыми) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Устанавливает атрибут `Text` на самом внутреннем открытом спане |
| `add_event` | `fn(&self, name: Text)` | Добавляет событие с отметкой времени на самый внутренний открытый спан |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Возвращает 32-символьный hex W3C trace ID самого внутреннего открытого спана или `Maybe.None` |

## Ограничения и бюджеты производительности {#limits-and-performance-budgets}

| Константа / Лимит | Модуль | Значение |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 на `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 на `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 на `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Очередь / пакет / задержка / таймаут `BatchConfig.default()` | `processor` | 2048 / 512 / 5 с / 30 с |

Все проверки лимитов отбрасывают избыточные элементы тихо, без исключений и
блокировки трассируемого запроса. На горячем пути незаписывающие или
завершённые спаны отсекаются одной проверкой `Bool` и одной атомарной загрузкой;
записывающие мутации захватывают мьютекс конкретного спана и выполняют
copy-on-write в рамках указанных выше лимитов; диспетчеризация дескрипторов
компилируется в прямое сопоставление вариантов.

## Ограничения {#current-limitations}

1. **Пользовательские (`*Custom`) этапы конвейера пока нельзя вызывать.**
   Диспетчеризация объектов протоколов (`Shared<dyn Sampler>`, `Shared<dyn
   SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) пока
   не работает в интерпретаторе VBC: конструирование и настройка
   пользовательского этапа проходят успешно, но его вызов вызывает панику.
   Используйте встроенные дескрипторы закрытого мира до появления
   диспетчеризации объектов протоколов.
2. **`SpanProcessor.on_start` получает `&SpanContext`, а не живой `Span`.**
   Процессоры могут наблюдать запуск спана, но не могут мутировать его атрибуты
   на месте во время `on_start`.
3. **Встроенные экспортёры — `noop`, `stdout`, `in_memory` и `file`.**
   Экспортёры сетевых протоколов (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) живут
   вне дерева за интерфейсом `SpanExporter` и наследуют ограничение 1.
   `FileExporter` использует чтение-добавление-запись на каждый пакет и
   предназначен для объёмов разработки/тестирования, а не высоконагруженных
   промышленных потоков.
4. **Явное указание родителя в `TracerHandle.start_span`.** Прямые вызовы
   `TracerHandle.start_span` требуют явного родительского `&SpanContext`; для
   автоматического LIFO-наследования текущего спана внутри задачи используйте
   `TracingTracer` через DI-контекст `Tracer`.
5. **Частичный паритет с нативным AOT и покрытие пакетного воркера.** Наборы для
   идентификаторов, контекста, спанов и сэмплеров проходят под AOT; полный
   нативный паритет и покрытие асинхронного пакетного воркера остаются
   частичными.

## Статус {#status}

| Подмодуль | Статус | Набор соответствия |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Сквозной конвейер доставки | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## См. также {#see-also}

- [`core.metrics`](./metrics.md) — агрегированная инструментация, дополняющая по-событийную трассировку.
- [`core.context`](./context.md) — система внедрения зависимостей, содержащая стык контекста `Tracer`.
- [`core.net`](./net.md) — сетевой стек, в котором заголовки W3C Trace Context передаются между сервисами.
