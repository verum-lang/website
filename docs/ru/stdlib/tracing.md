---
title: "core.tracing — распределённая трассировка (совместимая с OpenTelemetry)"
description: "Идентификаторы, контексты спанов, спаны, сэмплеры, процессоры, экспортёры и передача W3C Trace Context — основа, с помощью которой инструментируются фреймворки и драйверы Verum."
status: partial
locale: "ru"
canonicalId: "stdlib/tracing"
canonicalSha256: "61f5cf63ba14e1a5"
slug: "/ru/docs/stdlib/tracing"
---

# `core.tracing` — распределённая трассировка {#core-tracing-distributed-tracing}

Примитивы трассировки, совместимые с OpenTelemetry. Модуль `core.tracing` предоставляет идентификаторы, контексты спанов, спаны, сэмплеры, процессоры, экспортёры и формат передачи W3C Trace Context. Он спроектирован как единая основа трассировки для всей платформы: серверное промежуточное ПО (Weft), драйверы баз данных и уровни RPC должны инструментироваться поверх этого интерфейса, чтобы спаны всех уровней складывались в единую трассу.

Модуль следует разделению OpenTelemetry между **API** (типами, с которыми взаимодействует инструментирующий код: `Span`, `SpanContext`, атрибуты) и **SDK** (настраиваемым конвейером: сэмплер → процессор → экспортёр, связанным через `TracerProvider`).

Этапы конвейера выбираются через **перечисления-дескрипторы** — `SamplerHandle`, `ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle`, `TracerHandle` — закрытые вариантные типы, охватывающие все встроенные реализации, каждый с вариантом `…Custom`, который хранит пользовательскую реализацию соответствующего публичного протокола (`Sampler`, `SpanProcessor`, `SpanExporter`, `IdGenerator`). Дескрипторы диспетчеризуются статически; варианты `…Custom` служат точкой расширения для прямой совместимости с диспетчеризацией объектов протоколов (см. [Текущие ограничения](#current-limitations)).

## Соответствие спецификациям {#spec-alignment}

| Спецификация | Область охвата |
|--------------|----------------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, статус, атрибуты, события, ссылки |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Конвейер сэмплер / процессор / экспортёр |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Кодирование HTTP-заголовков `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Атрибуты уровня процесса (`service.name`, `service.version`) |

## Структура модуля {#module-layout}

| Подмодуль | Публичный интерфейс |
|-----------|---------------------|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, протокол `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — атрибуты уровня процесса |
| `core.tracing.data` | Замороженный слой данных: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | Протокол `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, фабричные функции |
| `core.tracing.exporter` | Протокол `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | Протокол `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (активный дескриптор), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Протокол `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | Протокол `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Плоское пространство имён `core.tracing.*` реэкспортирует весь этот интерфейс; приведённые выше пути подмодулей являются канонической формой, используемой на этой странице.

## Конвейер {#pipeline}

```mermaid
flowchart LR
    I["Инструментация"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[("Бэкенд")]
```

SDK разделяет *решение* (сэмплер), *жизненный цикл* (процессор) и *доставку* (экспортёр), чтобы каждый из них можно было заменять независимо. `TracerProvider` владеет одним сэмплером, списком процессоров (разветвляемых через композитный процессор, если их больше одного), генератором идентификаторов и одним `Resource`; каждый выдаваемый им трассировщик разделяет эти ресурсы. `Span.end()` замораживает спан в `SpanData` и передаёт его прикреплённому процессору — именно завершение спана делает его пригодным для экспорта; удаление спана без вызова `end()` намеренно приводит к его потере.

## Настройка {#setup}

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

Установите провайдер один раз при запуске и получайте трассировщик для каждого компонента. При корректном завершении работы передайте таймаут в `global_tracer_provider().shutdown(timeout)`. Глобальный реестр хранит разделяемый дескриптор установленного провайдера. Повторные вызовы `global_tracer_provider()` возвращают дескрипторы одного и того же провайдера. Каждый вызов `get_tracer(name, version)` создаёт трассировщик для этой области и версии, используя провайдер, выбранный под мьютексом.

* При установке нового провайдера предыдущий провайдер и его трассировщики остаются пригодными для вызывающих сторон, которые всё ещё их удерживают. Чтобы сбросить буферизованные спаны, вызовите `shutdown` у предыдущего провайдера.
* До установки `global_tracer_provider()` возвращает новый no-op-провайдер. Провайдер с пустым списком процессоров создаёт no-op-трассировщики, которые передают родительские контексты. Настроенный процессор выбирает SDK-трассировщик.
* `ProcessorHandle.batch(...)` запускает своего рабочего через `spawn_detached`, поэтому пакетный экспорт требует асинхронной среды выполнения. `ProcessorHandle.simple(...)` полностью синхронен.

## Идентификаторы {#identifiers}

| Тип | Байты | Шестнадцатеричные цифры | Признак недопустимости |
|------|-------|------------|------------------|
| `TraceId` | 16 | 32 | все нули |
| `SpanId`  |  8 | 16 | все нули |

Оба идентификатора представляют собой обычные массивы байтов фиксированного размера (`bytes: [UInt8; 16]` / `[UInt8; 8]`), создаваемые через `from_bytes`, проверяемые через `as_bytes()` и `is_invalid()`, и сравниваемые с помощью реализаций протоколов `Eq` / `Hash` / `Display` (`Display` выводит каноническую запись в нижнем регистре).

Шестнадцатеричный кодек:

* `to_hex()` формирует каноническую форму в нижнем регистре (32 / 16 символов), используемую в заголовке `traceparent`.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` принимает цифры в верхнем или нижнем регистре и возвращает `Maybe.None` при неверной длине или наличии любого нешестнадцатеричного байта.

Генерация — `generate_trace_id()` / `generate_span_id()`:

* Идентификаторы запрашивают 64-битные слова из системного интринсика CSPRNG — того же источника, что и UUID по RFC 9562 — поэтому они истинно случайны, удовлетворяют требованию случайности W3C Trace Context Level 2 и равномерно распределены по младшим битам, на которые опирается `TraceIdRatio`.
* Тем не менее никогда не используйте идентификатор трассы или спана как токен безопасности. Развёртывания, которым требуется другая схема (форматы X-Ray, детерминированные тестовые потоки с начальным зерном), устанавливают собственный генератор:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` выбирает источник: `default_id_generator()` (поток SplitMix64) или `custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)` (см. примечание о пользовательских этапах в разделе [Текущие ограничения](#current-limitations)).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` — это безопасный для передачи идентификатор спана:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — маркер «нет родителя» (идентификаторы из одних нулей).
* `is_valid()` — истина тогда и только тогда, когда оба идентификатора ненулевые.
* `is_remote()` — истина, когда контекст был извлечён из входящих заголовков, а не создан внутри процесса.
* `is_sampled()` — сокращение для `flags.is_sampled()`.
* `clone()` копирует идентификаторы и флаги и выполняет глубокое копирование записей `trace_state` (дёшево в типичном пустом случае).

`TraceFlags` оборачивает единственный байт флагов W3C: бит 0 — это *sampled*, биты 1–7 зарезервированы. `with_sampled(Bool)` возвращает обновлённую копию; `to_byte()` передаётся кодировщику заголовков.

`TraceState` — это список вендоров по W3C §3.3 — упорядоченные элементы `key=value` с ограничениями спецификации, проверяемыми при модификации:

| Ограничение | Значение |
|-------|-------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` выполнен в неизменяемом стиле: `with(key, value)` возвращает новое состояние с элементом, **добавленным в начало** (согласно W3C последний модификатор идёт первым), заменяя любой предыдущий элемент с тем же ключом. Слишком длинные ключи/значения или заполненный список оставляют состояние без изменений. `get(&key)` возвращает первое совпадение.

## Атрибуты {#attributes}

`AttributeValue` охватывает формы значений OpenTelemetry — четыре скаляра и четыре однородных массива:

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

`kind()` возвращает соответствующий тег `AttributeKind` (`KText`, `KBool`, …) для экспортёров, которые диспетчеризуются по форме без деструктуризации. `AttributeValue` и `AttributeSet` реализуют `Eq` (для набора — с учётом порядка, так как порядок вставки является частью его контракта).

`AttributeSet` — это упорядоченная по вставке коллекция ключ/значение:

* `set(key, value) -> Bool` заменяет значение на месте, если ключ существует, иначе добавляет в конец. Функция возвращает `false` — и **молча отбрасывает** вставку — при достижении лимита `ATTRIBUTE_COUNT_LIMIT` (128) записей: трассировка никогда не приводит к сбою запроса из-за ошибки инструментирования в размере набора атрибутов. Индикатор предназначен для вызывающего кода, отслеживающего счётчики отброшенных элементов.
* `get(&key)` выполняет линейный поиск до первого совпадения — целевой масштаб соответствует бюджету атрибутов OpenTelemetry на спан, а не универсальному ассоциативному массиву.
* `entries()` возвращает упорядоченные пары `(Text, AttributeValue)` для экспортёров.

## `Resource` {#resource}

`Resource` идентифицирует сущность, порождающую телеметрию, и прикрепляется (разделяется, а не копируется) к каждому спану, запускаемому трассировщиками провайдера.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — частая пара `service.name` + `service.version`.
* `Resource.empty()`, `Resource.from_attributes(set)` — явные формы.
* `merge(&other)` — возвращает объединённый ресурс, в котором при конфликте ключей побеждают атрибуты `other`, а `schema_url` из `other` имеет приоритет при наличии (по правилу слияния OTel SDK).
* `Eq` сравнивает наборы атрибутов по значению (ключи И значения в порядке вставки), а также `schema_url`.

## Спаны {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // по умолчанию — без особой роли
    | KindClient     // исходящий запрос
    | KindServer     // входящий запрос
    | KindProducer   // отправка сообщения для асинхронной доставки
    | KindConsumer;  // получение сообщения при асинхронной доставке
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Конструкторы: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`. Оставляйте `Unset`, если исход точно не известен — в противном случае бэкенды выводят статус из семантики протокола. `set_status` обеспечивает решётку переходов OTel:

| Текущий | Запрошен `Ok` | Запрошен `Error` |
|---------|----------------|-------------------|
| `Unset` | применяется | применяется |
| `Ok`    | игнорируется | применяется |
| `Error` | игнорируется | игнорируется (финальный) |

### Запуск спана {#starting-a-span}

`start_span` принимает полный набор аргументов — имя, вид, начальные атрибуты, ссылки и явный родительский контекст. Параметров по умолчанию нет; передавайте пустые значения явно:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // или извлечён из входящих заголовков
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

Для записываемого спана SDK-трассировщик:

1. наследует `TraceId` родителя, если родитель валиден, иначе генерирует новый;
2. генерирует новый `SpanId`;
3. опрашивает сэмплер;
4. устанавливает флаг *sampled* тогда и только тогда, когда решением было `RecordAndSample`, и принимает возвращённый сэмплером `TraceState`;
5. при `Drop` возвращает **незаписываемый спан, который всё равно несёт валидный контекст** — непрерывность `traceparent` сохраняется и на шагах, отброшенных сэмплированием;
6. записывает `parent_span_id`, если родитель валиден;
7. фиксирует как монотонный момент начала, так и календарное время начала (опорную точку для экспорта);
8. проставляет разделяемый `Resource` и область/версию инструментирования трассировщика;
9. вызывает `on_start(&context, parent)` у процессоров провайдера.

### Изменение активного спана {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // с атрибутами
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Семантика параллелизма и жизненного цикла:

* `Span.clone()` возвращает ещё один дескриптор к той же записи. Каждый дескриптор несёт неизменяемый контекст для передачи. Форматирование записываемого спана кратковременно блокирует его состояние для чтения текущего имени.
* Каждый дескриптор наблюдает переименования и завершение. Завершение спана запечатывает данные под его блокировкой. Последующие попытки записать атрибуты, имена и события эффекта не имеют.
* `is_recording()` работает без блокировок.
* Ограничения на спан: `SPAN_EVENT_LIMIT` = 128 событий, `SPAN_LINK_LIMIT` = 128 ссылок, лимит атрибутов задаётся `ATTRIBUTE_COUNT_LIMIT`. Добавления сверх лимита молча отбрасываются.
* `record_exception(type, message)` создаёт событие `"exception"` с атрибутами `exception.type` и `exception.message`.
* `span.context()` возвращает копию `SpanContext` в любой момент жизни спана без блокировки.

### Завершение спана {#ending-a-span}

```verum
span.end();                    // заморозить сейчас + передать процессору
span.end_at(explicit_instant); // воспроизведение / тесты
```

`end()` фиксирует текущий момент времени. `end_at(instant)` использует переданный момент. Первый вызов через любой дескриптор запечатывает спан и освобождает его блокировку до передачи неизменяемого `SpanData` процессору. Последующие вызовы завершаются немедленно, включая вызовы через клон. Итоговое имя остаётся доступным для форматирования.

`SpanData` — это экспортируемая форма: имя, контекст, `parent_span_id`, вид, монотонные моменты начала/окончания (`duration()` вычисляется из них), опорные календарные метки `start_system_time()` / `end_system_time()`, атрибуты, события, ссылки, итоговый статус, разделяемый `Resource` и область/версия инструментирования. Процессоры и экспортёры работают только со `SpanData`.

## Сэмплеры {#samplers}

Сэмплирование в начале (`head-based`) при вызове `start_span` решает, будет ли спан записываться и будет ли экспортироваться.

```verum
public type SamplingDecision is
    | Drop             // не записывается, не экспортируется (контекст всё равно передаётся)
    | RecordOnly       // записывается для локальной инспекции, никогда не экспортируется
    | RecordAndSample; // записывается И экспортируется (устанавливает флаг sampled)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // принимается контекстом нового спана
};
```

`SamplerHandle` выбирает сэмплер; фабричные функции создают стандартные варианты:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Дескриптор | Правило принятия решения |
|--------|---------------|
| `always_on()` | Всегда `RecordAndSample` |
| `always_off()` | Всегда `Drop` |
| `trace_id_ratio(r)` | Детерминировано по trace id: попадает в выборку тогда и только тогда, когда младшие 63 бита id после масштабирования меньше `r · 2^63`; одинаковые trace id всегда согласованы, а `r = 1.0` точен (без углового случая переполнения) |
| `parent_based(root)` | Корневые спаны опрашивают `root`; дочерние следуют флагу sampled родителя (связка OTel по умолчанию: сэмплируемые родители → вкл., несэмплируемые → выкл.) |
| `custom_sampler(shared_dyn)` | Пользовательская реализация `Sampler` — см. примечание о пользовательских этапах |

По умолчанию в конструкторе, если `with_sampler` не вызван, используется `parent_based(always_on())` — следовать за родителем, сэмплировать все локальные корни.

Контракт протокола `Sampler` является **чистым**: `should_sample` не должен иметь побочных эффектов, поскольку выполняется синхронно в том потоке, который запускает спан. `TraceIdRatio` опирается на МЛАДШИЕ 8 байтов идентификатора трассы (с маской до 63 бит) согласно руководству OTel по согласованной вероятности — те же байты, которые W3C Trace Context Level 2 отводит под случайность и которые рандомизирует стандартный генератор идентификаторов.

## Процессоры {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` выбирает этап:

| Дескриптор | Режим | Когда использовать |
|--------|------|-------------|
| `ProcessorHandle.simple(exporter)` | Синхронный — `on_end` экспортирует каждый сэмплируемый спан пакетом из одного элемента | Разработка, тесты, низконагруженные инструменты |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Ограниченный канал + отсоединённая рабочая задача | Промышленные нагрузки |
| `ProcessorHandle.composite(children)` | Разветвление; каждый дочерний процессор получает собственную копию `SpanData`; результаты агрегируются по принципу «первый сбой побеждает» | Несколько приёмников |
| `ProcessorHandle.noop()` | Отбрасывает всё | Структурное значение по умолчанию |
| `ProcessorHandle.custom(shared_dyn)` | Пользовательская реализация `SpanProcessor` — см. примечание о пользовательских этапах | — |

Экспортёры получают только **сэмплированные** спаны: как `simple`, так и `batch` пропускают несэмплированные (`RecordOnly`) спаны в `on_end` согласно контракту OTel SDK.

Конфигурация `BatchProcessor`:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // ёмкость ограниченного канала; по умолчанию 2048
    scheduled_delay: Duration,     // периодичность сброса; по умолчанию 5 с
    max_export_batch_size: Int,    // порог экспорта; по умолчанию 512
    export_timeout: Duration,      // дедлайн, передаваемый flush/shutdown экспортёра; по умолчанию 30 с
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` ставит сэмплированный спан в очередь без блокировки вызывающей стороны. Заполненная очередь увеличивает `BatchProcessor.dropped_spans()`. Фоновая задача экспортирует по достижении `max_export_batch_size` или по истечении `scheduled_delay`. Она удерживает одного получателя на протяжении всего времени жизни процессора.

`force_flush(timeout)` и `shutdown(timeout)` ставят запрос в очередь и ждут подтверждения от экспортёра. Вызывающий поток может продвигать этот процессор во время ожидания. Обе операции используют единый дедлайн на постановку в очередь и подтверждение. Переполненная очередь к моменту дедлайна возвращает `QueueFull`, оставшийся без ответа запрос возвращает `Timeout`, а закрытый процессор возвращает `ShutDown`.

## Экспортёры {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` выбирает приёмник:

| Дескриптор | Поведение |
|--------|-----------|
| `ExporterHandle.noop()` | Отбрасывает всё |
| `ExporterHandle.stdout()` | По одной человекочитаемой строке на спан; мьютекс сериализует конкурентные пакеты |
| `ExporterHandle.in_memory(exp)` | Клоны разделяют общий буфер вывода. `lines_len()` подсчитывает его записи, а `take_text()` извлекает их. |
| `ExporterHandle.custom(shared_dyn)` | Пользовательская реализация `SpanExporter` — см. примечание о пользовательских этапах |

Формат строки `ExporterHandle.stdout()`:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

Экспорт после вызова `shutdown` завершается ошибкой `ExportErrorKind.ShutDown`. Экспортёры проводных протоколов (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin, форматы вендоров) намеренно вынесены за пределы дерева стандартной библиотеки: они живут в отдельных когах и реализуют протокол из трёх методов. На сегодняшний день ни один из них не поставляется внутри `core.tracing`.

### Структурированные ошибки конвейера {#structured-pipeline-errors}

Каждый этап сообщает о результатах через `TraceExportResult`:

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

Конструкторы закрепляют контракт повторяемости (`timeout` / `transport` / `queue_full` допускают повтор; `serialization` / `shut_down` / `internal` являются постоянными). `TraceExportResult.combine(other)` агрегирует результаты нескольких этапов по принципу «первый сбой побеждает» — её используют `force_flush` / `shutdown` провайдера и композитный процессор.

## Передача W3C Trace Context {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` — каноническая реализация поверх пары заголовков `traceparent` / `tracestate`:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Серверная сторона — входящие заголовки → родительский SpanContext
let parent = prop.extract(&request_headers);   // is_remote == true

// Клиентская сторона — исходящие заголовки
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Формат заголовков:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Семантика кодека:

* **Inject** ничего не записывает для невалидного контекста; `tracestate` добавляется только тогда, когда он не пуст.
* **Extract** сопоставляет имена заголовков без учёта регистра ASCII, выполняет строгий разбор (ровно 55 байтов, версия буквально `"00"`, дефисы на фиксированных позициях, шестнадцатеричные цифры без учёта регистра), отвергает полностью нулевые идентификаторы трассы или спана согласно требованию W3C и возвращает `SpanContext.invalid()` при любом искажении — вызывающему коду достаточно проверять `is_valid()`. Извлечённые контексты помечаются как `is_remote = true`.
* **Разбор `tracestate`** обрезает необязательные пробелы вокруг каждого элемента, пропускает некорректные элементы вместо того, чтобы отвергать весь заголовок, жёстко ограничивает число принятых элементов 32 и полностью игнорирует заголовки длиннее 4096 байтов, чтобы враждебный источник не смог пронести неограниченное состояние.

Вспомогательные функции для одного заголовка, удобные на границах, где полная карта заголовков не используется:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // "" когда ctx невалиден
let ctx2 = extract_traceparent(&value);       // невалидный контекст при ошибке разбора
```

## Интеграция с системой контекстов {#context-system-integration}

`core.context.standard` объявляет **контекст** `Tracer` — точку внедрения зависимостей для кода, которому нужна трассировка без упоминания конкретного трассировщика:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

Тип `Span` этого контекста **и есть** `core.tracing.span.Span` — параллельного определения нет. В тестах подставляется заглушка; в продакшене устанавливается провайдер, делегирующий вызовы `core.tracing.get_tracer(...)`. Готовый продакшен-провайдер, связывающий контекст с глобальным `TracerProvider`, пока не добавлен, поэтому приложения настраивают это делегирование самостоятельно. Подробнее о самой системе контекстов см. [`stdlib/context`](/ru/docs/stdlib/context).

## Справочник ограничений {#limits-reference}

| Константа | Модуль | Значение |
|----------|--------|----------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 на один `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Очередь пакета / размер пакета / задержка / таймаут экспорта | `processor` | 2048 / 512 / 5 с / 30 с (по умолчанию) |

Контроль всех ограничений реализован по принципу *тихого отбрасывания* (`silent drop`) — инструментирование никогда не выбрасывает исключения, не блокирует и не приводит к сбою трассируемого запроса. Единственными наблюдаемыми индикаторами являются возвращаемое значение `Bool` у `AttributeSet.set` и `BatchProcessor.dropped_spans()`.

## Замечания о производительности {#performance-notes}

Расчётные затраты на горячем пути:

| Операция | Модель стоимости |
|-----------|-----------|
| `generate_trace_id` / `generate_span_id` | два / одно извлечение слова CSPRNG через платформенный интринсик |
| Мутатор на незаписываемом / завершённом спане | одна проверка `Bool` + одно атомарное чтение relaxed, немедленный возврат — без блокировки |
| Мутатор на записываемом спане | захват мьютекса + обновление состояния с копированием при записи (ограничено лимитами на спан) |
| `tracer.start_span` | одна аллокация `SpanInner` + одна `Shared<Mutex<…>>` + встроенное сопоставление сэмплера + одно чтение системного времени |
| Пакетный `on_end` | один `try_send` в ограниченный канал |
| Диспетчеризация дескриптора (сэмплер / процессор / экспортёр) | одно сопоставление варианта — без динамического поиска |
| `W3CTraceContext.inject` | шестнадцатеричное кодирование фиксированной ширины в две строки заголовков |
| `SpanContext.clone()` | копирует идентификаторы и флаги; глубоко копирует записи `trace_state` (обычно ноль) |

## Текущие ограничения {#current-limitations}

1. **Пользовательские (`…Custom`) этапы конвейера пока нельзя вызывать.** Диспетчеризация объектов протоколов (`Shared<dyn Sampler>` и аналоги) пока не работает в интерпретаторе VBC (байткода Verum): создание и настройка пользовательского этапа проходят, но первый вызов внутрь него паникует. Варианты закрытого перечисления дескрипторов покрывают все встроенные этапы; варианты `…Custom` заработают сразу после закрытия этого пробела в языке, без изменения API. До тех пор сторонние сэмплеры / процессоры / экспортёры запускаться не могут.
2. **`SpanProcessor.on_start` получает контекст спана, а не активный `Span`** — пользовательские процессоры (когда появится их диспетчеризация) смогут наблюдать запуск спана, но не обогащать спан на месте.
3. **Встроенные экспортёры — это `noop`, `stdout` и `in_memory`.** OTLP и экспортёры вендоров оформляются отдельными когами за протоколом `SpanExporter` и пока наследуют ограничение 1.
4. **Нет внутрипроцессной передачи «текущего спана».** Связь с родителем задаётся явно — передавайте родительский `SpanContext` в `start_span`; межпроцессная передача через заголовки W3C поддерживается полностью.
5. **У DI-контекста `Tracer` нет готового продакшен-провайдера** — приложения связывают его с `get_tracer` самостоятельно.
6. **Поведение фонового рабочего пакетного режима во время выполнения и часть уровня AOT ещё закрепляются тестами соответствия.** Наборы тестов для идентификаторов, контекста, спана и сэмплера проходят под AOT; остальные наборы отслеживают ведущуюся работу в компиляторе.

## См. также {#see-also}

- [`stdlib/metrics`](/ru/docs/stdlib/metrics) — агрегированное инструментирование; дополняет по-событийные трассы.
- [`stdlib/context`](/ru/docs/stdlib/context) — система контекстов, предоставляющая точку внедрения зависимостей `Tracer`.
- [`stdlib/net/weft`](/ru/docs/stdlib/net/weft/overview) — слой серверного промежуточного ПО, для инструментирования которого предназначен этот модуль.
