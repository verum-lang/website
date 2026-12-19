---
title: "core.tracing — розподілене трасування (сумісне з OpenTelemetry)"
description: Ідентифікатори, контексти спанів, спани, семплери, процесори, експортери та поширення W3C Trace Context — основа, яку інструментують фреймворки та драйвери Verum.
status: partial
locale: "uk"
canonicalId: "stdlib/tracing"
canonicalSha256: "61f5cf63ba14e1a5"
slug: "/uk/docs/stdlib/tracing"
---

# `core.tracing` — розподілене трасування {#core-tracing-distributed-tracing}

Сумісні з OpenTelemetry примітиви трасування. `core.tracing` надає
ідентифікатори, контексти спанів, спани, семплери, процесори, експортери
та дротовий формат W3C Trace Context. Модуль спроєктовано як єдину
основу трасування для платформи: очікується, що серверне проміжне ПЗ (Weft),
драйвери баз даних та шари RPC інструментуватимуться саме проти
цієї поверхні API, щоб спани з кожного шару зшивалися в єдиний трейс.

Модуль дотримується поділу OpenTelemetry між **API**
(типи, яких торкається код інструментування: `Span`, `SpanContext`,
атрибути) та **SDK** (конфігурований конвеєр:
семплер → процесор → експортер, під'єднаний через `TracerProvider`).

Етапи конвеєра обираються через **переліки-дескриптори (handle enums)** —
`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`,
`IdGeneratorHandle`, `TracerHandle` — замкнуті варіантні типи, що охоплюють
кожну вбудовану реалізацію, і кожен має варіант `…Custom`, який
несе користувацьку реалізацію відповідного публічного протоколу
(`Sampler`, `SpanProcessor`, `SpanExporter`, `IdGenerator`). Дескриптори
диспетчеризуються статично; варіанти `…Custom` є точкою розширення
для зворотної/майбутньої сумісності з диспетчеризацією об'єктів протоколу (див.
[Поточні обмеження](#current-limitations)).

## Узгодженість зі специфікаціями {#spec-alignment}

| Специфікація | Охоплення |
|---|---|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, статус, атрибути, події, зв'язки |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Конвеєр семплер / процесор / експортер |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Кодування HTTP-заголовків `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Загальнопроцесні атрибути (`service.name`, `service.version`) |

## Структура модуля {#module-layout}

| Підмодуль | Публічний інтерфейс |
|---|---|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, протокол `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — загальнопроцесні атрибути |
| `core.tracing.data` | Заморожений шар даних: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | Протокол `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, фабричні функції |
| `core.tracing.exporter` | Протокол `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | Протокол `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (живий дескриптор), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Протокол `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | Протокол `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Плаский простір імен `core.tracing.*` реекспортує всю цю поверхню;
наведені вище шляхи підмодулів є канонічною формою, що використовується на цій сторінці.

## Конвеєр {#pipeline}

```mermaid
flowchart LR
    I["Інструментування"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|"експорт пакета"| E[ExporterHandle]
    E --> Back[("Бекенд")]
```

SDK розділяє *рішення* (семплер), *життєвий цикл* (процесор) і
*доставку* (експортер), щоб кожен компонент можна було замінювати незалежно.
`TracerProvider` володіє одним семплером, списком процесорів (розгалуженим
через композитний процесор, коли їх більше одного), генератором ідентифікаторів
та одним `Resource`; кожен трейсер, який він видає, поділяє їх.
`Span.end()` заморожує спан у `SpanData` і доставляє його до
приєднаного процесора — завершення спану саме й робить його придатним для експорту;
скидання (drop) спану без `end()` втрачає його навмисно за задумом.

## Налаштування {#setup}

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

Встановіть провайдер один раз під час запуску та отримайте трейсер для кожного компонента.
При впорядкованому завершенні передайте таймаут до `global_tracer_provider().shutdown(timeout)`.
Глобальний реєстр зберігає спільний дескриптор установленого провайдера.
Повторні виклики `global_tracer_provider()` повертають дескриптори того самого
провайдера. Кожен виклик `get_tracer(name, version)` створює трейсер для
цієї області та версії, використовуючи провайдер, обраний під м'ютексом.

* Установлення заміни залишає попередній провайдер і його трейсери
  придатними для викликачів, які ще їх утримують. Щоб скинути буферизовані спани, викличте
  `shutdown` на попередньому провайдері.
* До встановлення `global_tracer_provider()` повертає свіжий порожній (no-op)
  провайдер. Провайдер із порожнім списком процесорів створює порожні трейсери,
  які поширюють батьківські контексти. Налаштований процесор обирає SDK-трейсер.
* `ProcessorHandle.batch(...)` запускає свого воркера через
  `spawn_detached`, тому пакетний експорт вимагає асинхронного середовища виконання.
  `ProcessorHandle.simple(...)` є повністю синхронним.

## Ідентифікатори {#identifiers}

| Тип | Байти | Шістнадцяткові цифри | Невалідний маркер |
|---|---|---|---|
| `TraceId` | 16 | 32 | усі нулі |
| `SpanId` | 8 | 16 | усі нулі |

Обидва ідентифікатори є простими масивами байтів фіксованого розміру
(`bytes: [UInt8; 16]` / `[UInt8; 8]`), що створюються через
`from_bytes`, інспектуються через `as_bytes()`, перевіряються через
`is_invalid()` і порівнюються реалізаціями протоколів `Eq` / `Hash` / `Display`
(`Display` формує канонічний шістнадцятковий запис у нижньому регістрі).

Шістнадцятковий кодек:

* `to_hex()` формує канонічну форму в нижньому регістрі (32 / 16 символів),
  яку використовує заголовок `traceparent`.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` приймає цифри у верхньому або
  нижньому регістрі та повертає `Maybe.None` при неправильній довжині або будь-якому
  нешістнадцятковому байті.

Генерація — `generate_trace_id()` / `generate_span_id()`:

* Ідентифікатори беруть 64-бітові слова з платформного інтринсика CSPRNG —
  того самого джерела, що й UUID за RFC 9562 — тож вони є справді випадковими,
  задовольняють вимогу випадковості W3C Trace Context Level 2 і
  рівномірно розподіляються за молодшими бітами, на які спирається `TraceIdRatio`.
* Попри це, ніколи не використовуйте ідентифікатор трейсу чи спану як токен безпеки.
  Розгортання, яким потрібна інша схема (формати X-Ray, детерміновані
  тестові потоки з seed), встановлюють власний генератор:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` обирає джерело:
`default_id_generator()` (потік SplitMix64) або
`custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
(див. примітку про користувацькі етапи в розділі
[Поточні обмеження](#current-limitations)).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` — це безпечна для поширення ідентичність спану:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — маркер «без батька» (усі нульові ідентифікатори).
* `is_valid()` — істинно тоді й лише тоді, коли обидва ідентифікатори ненульові.
* `is_remote()` — істинно, коли контекст витягнуто зі вхідних
  заголовків, а не створено всередині процесу.
* `is_sampled()` — скорочення для `flags.is_sampled()`.
* `clone()` копіює ідентифікатори та прапорці й виконує глибоке копіювання записів
  `trace_state` (дешево в типовому порожньому випадку).

`TraceFlags` обгортає один байт прапорців W3C: біт 0 — це *sampled*,
біти 1–7 зарезервовані. `with_sampled(Bool)` повертає оновлену копію;
`to_byte()` передається кодувальнику заголовків.

`TraceState` — це список постачальників W3C §3.3 — упорядковані елементи `key=value`
з обмеженнями специфікації, які застосовуються під час мутації:

| Ліміт | Значення |
|---|---|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` виконано в імутабельному стилі: `with(key, value)` повертає новий
стан з елементом, **доданим на початок** (останній мутатор іде першим,
за W3C), замінюючи будь-який попередній елемент із тим самим ключем. Завеликі
ключі/значення або заповнений список залишають стан без змін. `get(&key)`
повертає перший збіг.

## Атрибути {#attributes}

`AttributeValue` охоплює форми значень OpenTelemetry — чотири
скаляри плюс чотири однорідні масиви:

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

`kind()` повертає відповідний тег `AttributeKind` (`KText`, `KBool`,
…) для експортерів, що диспетчеризуються за формою без деструктуризації.
`AttributeValue` і `AttributeSet` реалізують `Eq` (чутливий до порядку
для множини — порядок вставлення є частиною її контракту).

`AttributeSet` — це впорядкована за вставленням колекція ключ/значення:

* `set(key, value) -> Bool` замінює на місці, якщо ключ існує,
  інакше додає в кінець. Повертає `false` — і **мовчки відкидає**
  вставлення — щойно досягнуто `ATTRIBUTE_COUNT_LIMIT` (128) записів:
  трасування ніколи не зриває запит через те, що інструментування неправильно оцінило розмір
  набору атрибутів. Індикатор призначений для викликачів, які відстежують лічильники
  відкидань.
* `get(&key)` — це лінійний пошук до першого збігу — цільовий масштаб відповідає
  бюджету атрибутів на один спан в OTel, а не словнику загального призначення.
* `entries()` відкриває впорядковані пари `(Text, AttributeValue)` для
  експортерів.

## `Resource` {#resource}

`Resource` ідентифікує сутність, що породжує телеметрію, і
прикріплюється (спільно, без копіювання) до кожного спану, який запускають
трейсери провайдера.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — поширена пара
  `service.name` + `service.version`.
* `Resource.empty()`, `Resource.from_attributes(set)` — явні
  форми.
* `merge(&other)` — повертає злитий ресурс, де при конфлікті ключів
  перемагають атрибути `other`, а `schema_url` з `other` має
  пріоритет за наявності (за правилом злиття OTel SDK).
* `Eq` порівнює набори атрибутів за значенням (ключі ТА значення, у
  порядку вставлення) плюс `schema_url`.

## Спани {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // за замовчуванням — без специфічної ролі
    | KindClient     // вихідний запит
    | KindServer     // вхідний запит
    | KindProducer   // надсилання повідомлення для асинхронної доставки
    | KindConsumer;  // отримання повідомлення з асинхронної доставки
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Конструктори: `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. Залишайте `Unset`, якщо результат
не відомий остаточно — інакше бекенди виводять статус із семантики
протоколу. `set_status` дотримується ґратки переходів OTel:

| Поточний | Запитано `Ok` | Запитано `Error` |
|---|---|---|
| `Unset` | застосовано | застосовано |
| `Ok` | проігноровано | застосовано |
| `Error` | проігноровано | проігноровано (фінальний) |

### Початок спану {#starting-a-span}

`start_span` приймає повний набір аргументів — назву, різновид, початкові
атрибути, зв'язки та явний батьківський контекст. Параметрів за
замовчуванням немає; передавайте порожні значення явно:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // або витягнутий зі вхідних заголовків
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

Для записуваного спану SDK-трейсер:

1. успадковує `TraceId` батька, коли батьківський контекст валідний,
   інакше генерує новий;
2. генерує новий `SpanId`;
3. звертається до семплера;
4. встановлює прапорець *sampled* тоді й лише тоді, коли рішенням було `RecordAndSample`,
   і приймає повернений семплером `TraceState`;
5. при `Drop` повертає **незаписуваний спан, що все одно несе
   валідний контекст** — неперервність `traceparent` зберігається на кроках,
   виключених семплюванням;
6. записує `parent_span_id`, коли батьківський контекст валідний;
7. фіксує як монотонний момент початку, так і системний
   час початку (якір експорту);
8. проставляє спільний `Resource` та область/версію інструментування
   трейсера;
9. викликає `on_start(&context, parent)` у процесорів
   провайдера.

### Мутація живого спану {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // з атрибутами
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Семантика конкурентності та життєвого циклу:

* `Span.clone()` повертає ще один дескриптор на той самий запис. Кожен
  дескриптор несе імутабельний контекст для поширення. Форматування
  записуваного спану ненадовго блокує його стан, щоб прочитати поточну назву.
* Кожен дескриптор спостерігає перейменування та завершення. Завершення спану запечатує
  дані під його блокуванням. Подальші спроби записати атрибути, назви
  та події не мають жодного ефекту.
* `is_recording()` працює без блокувань.
* Обмеження на спан: `SPAN_EVENT_LIMIT` = 128 подій,
  `SPAN_LINK_LIMIT` = 128 зв'язків, обмеження атрибутів із
  `ATTRIBUTE_COUNT_LIMIT`. Додавання понад ліміт мовчки відкидаються.
* `record_exception(type, message)` створює подію `"exception"`
  з атрибутами `exception.type` та `exception.message`.
* `span.context()` повертає копію `SpanContext` у будь-який момент
  життя спану без блокування.

### Завершення спану {#ending-a-span}

```verum
span.end();                    // зафіксувати зараз + доставити процесору
span.end_at(explicit_instant); // відтворення / тести
```

`end()` фіксує поточний момент. `end_at(instant)` використовує переданий
момент. Перший виклик із будь-якого дескриптора запечатує спан і звільняє його
блокування перед переданням імутабельного `SpanData` процесору. Наступні
виклики повертаються негайно, включно з викликами через клон. Фінальна
назва залишається доступною для форматування.

`SpanData` — це експортована форма: назва, контекст, `parent_span_id`,
різновид, монотонні моменти початку/завершення (`duration()` є похідною),
якорі системного часу `start_system_time()` / `end_system_time()`,
атрибути, події, зв'язки, фінальний статус, спільний `Resource` та
область/версія інструментування. Процесори й експортери споживають
лише `SpanData`.

## Семплери {#samplers}

Семплювання на початку (head-based sampling) вирішує під час `start_span`, чи
записується спан і чи буде він експортований.

```verum
public type SamplingDecision is
    | Drop             // не записується, не експортується (контекст усе одно поширюється)
    | RecordOnly       // записується для локальної інспекції, ніколи не експортується
    | RecordAndSample; // записується І експортується (встановлює прапорець sampled)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // приймається контекстом нового спану
};
```

`SamplerHandle` обирає семплер; фабричні функції будують
стандартні варіанти:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Дескриптор | Правило рішення |
|---|---|
| `always_on()` | завжди `RecordAndSample` |
| `always_off()` | завжди `Drop` |
| `trace_id_ratio(r)` | детерміновано за ідентифікатором трейсу: семплюється тоді й лише тоді, коли молодші 63 біти ідентифікатора масштабуються нижче `r · 2^63`; однакові ідентифікатори трейсу завжди узгоджуються, і `r = 1.0` є точним (без крайнього випадку переповнення) |
| `parent_based(root)` | кореневі спани звертаються до `root`; дочірні спани дотримуються прапорця sampled батька (типова схема OTel: семпльовані батьки → увімкнено, несемпльовані → вимкнено) |
| `custom_sampler(shared_dyn)` | користувацька реалізація `Sampler` — див. примітку про користувацькі етапи |

Значення за замовчуванням у білдері, коли `with_sampler` не викликано, —
`parent_based(always_on())` — наслідувати батька, семплювати всі локальні
кореневі спани.

Контракт протоколу `Sampler` є **чистим**: `should_sample` має бути
без побічних ефектів, оскільки він виконується вбудовано в будь-якому потоці, що запускає
спан. `TraceIdRatio` спирається на МОЛОДШІ 8 байтів ідентифікатора трейсу (замасковані
до 63 бітів) відповідно до рекомендацій OTel щодо узгодженої ймовірності — ті самі
байти, які W3C Trace Context Level 2 визначає як випадкові, і байти, які
рандомізує стандартний генератор ідентифікаторів.

## Процесори {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` обирає етап:

| Дескриптор | Режим | Коли використовувати |
|---|---|---|
| `ProcessorHandle.simple(exporter)` | Синхронний — `on_end` експортує кожен семпльований спан як пакет з одного елемента | Розробка, тести, інструменти з низьким навантаженням |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Обмежений канал + від'єднане фонове завдання-воркер | Продакшн-навантаження |
| `ProcessorHandle.composite(children)` | Розгалуження (fan-out); кожен дочірній процесор отримує власну копію `SpanData`; результати агрегуються за правилом «перша помилка перемагає» | Кілька приймачів |
| `ProcessorHandle.noop()` | Відкидає все | Структурне значення за замовчуванням |
| `ProcessorHandle.custom(shared_dyn)` | Користувацька реалізація `SpanProcessor` — див. примітку про користувацькі етапи | — |

Експортери отримують лише **семпльовані** спани: як `simple`, так і `batch`
пропускають несемпльовані (`RecordOnly`) спани в `on_end`, за контрактом OTel SDK.

Конфігурація `BatchProcessor`:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // ємність обмеженого каналу; за замовчуванням 2048
    scheduled_delay: Duration,     // інтервал скидання; за замовчуванням 5 с
    max_export_batch_size: Int,    // поріг експорту; за замовчуванням 512
    export_timeout: Duration,      // дедлайн, переданий flush/shutdown експортера; за замовчуванням 30 с
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` ставить семпльований спан у чергу без блокування викликача. Повна черга
збільшує `BatchProcessor.dropped_spans()`. Фонове завдання експортує при
досягненні `max_export_batch_size` або коли спливає `scheduled_delay`. Воно утримує одного
отримувача протягом усього часу життя процесора.

`force_flush(timeout)` і `shutdown(timeout)` ставлять запит у чергу й чекають, доки
експортер його підтвердить. Потік виклику може просувати цей процесор,
поки чекає. Обидві операції використовують єдиний дедлайн на постановку в чергу та
підтвердження. Повна черга на момент дедлайну повертає `QueueFull`,
запит без відповіді повертає `Timeout`, а закритий процесор повертає
`ShutDown`.

## Експортери {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` обирає приймач:

| Дескриптор | Поведінка |
|---|---|
| `ExporterHandle.noop()` | Відкидає все |
| `ExporterHandle.stdout()` | Один людинозрозумілий рядок на спан; м'ютекс серіалізує конкурентні пакети |
| `ExporterHandle.in_memory(exp)` | Клони поділяють вихідний буфер. `lines_len()` рахує записи в ньому, а `take_text()` вибирає їх. |
| `ExporterHandle.custom(shared_dyn)` | Користувацька реалізація `SpanExporter` — див. примітку про користувацькі етапи |

Формат рядка `ExporterHandle.stdout()`:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

Експорти після `shutdown` завершуються помилкою `ExportErrorKind.ShutDown`.
Експортери дротових протоколів (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin,
формати постачальників) винесено за межі основного дерева за задумом: вони живуть в окремих
когах (cogs) і реалізують триметодний протокол. На сьогодні жоден із них не постачається всередині
`core.tracing`.

### Структуровані помилки конвеєра {#structured-pipeline-errors}

Кожен етап звітує через `TraceExportResult`:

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

Конструктори фіксують контракт повторюваності (`timeout` / `transport` /
`queue_full` допускають повтор; `serialization` / `shut_down` /
`internal` є постійними). `TraceExportResult.combine(other)`
агрегує результати кількох етапів за правилом «перша помилка перемагає» — його використовують
`force_flush` / `shutdown` провайдера та композитний процесор.

## Поширення W3C Trace Context {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` — це канонічна реалізація для пари
заголовків `traceparent` / `tracestate`:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Серверна сторона — вхідні заголовки → батьківський SpanContext
let parent = prop.extract(&request_headers);   // is_remote == true

// Клієнтська сторона — вихідні заголовки
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Формат заголовків:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Семантика кодека:

* **Inject** не записує нічого для невалідного контексту; `tracestate`
  формується лише тоді, коли він непорожній.
* **Extract** зіставляє імена заголовків ASCII-нечутливо до регістру, розбирає
  строго (рівно 55 байтів, версія буквально `"00"`, дефіси на
  фіксованих зміщеннях, шістнадцяткові цифри нечутливі до регістру), відхиляє
  повністю нульові ідентифікатори трейсу або спану згідно з вимогою W3C і повертає
  `SpanContext.invalid()` при будь-якому спотворенні формату — викликачі лише
  розгалужуються за `is_valid()`. Витягнуті контексти позначаються як
  `is_remote = true`.
* **Розбір `tracestate`** обрізає необов'язкові пробільні символи навколо кожного
  елемента, пропускає некоректні елементи замість відхилення всього заголовка,
  жорстко обмежує кількість прийнятих елементів 32-ма та одразу ігнорує заголовки
  довші за 4096 байтів, щоб ворожий зовнішній вузол не міг протягнути
  необмежений стан.

Зручні функції для одного заголовка, корисні на краях, де повна
карта заголовків не задіяна:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // "" коли ctx невалідний
let ctx2 = extract_traceparent(&value);       // невалідний контекст при помилці розбору
```

## Інтеграція із системою контекстів {#context-system-integration}

`core.context.standard` оголошує **контекст** `Tracer` — точку
впровадження залежностей (DI) для коду, якому потрібне трасування без
іменування конкретного трейсера:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

Тип `Span` цього контексту **є** `core.tracing.span.Span` — паралельного
визначення немає. Тести підставляють мок; продакшн встановлює
провайдер, що делегує виклики до `core.tracing.get_tracer(...)`. Готовий
продакшн-провайдер, який з'єднує контекст із глобальним
`TracerProvider`, ще не з'явився, тож зараз застосунки під'єднують це
делегування самостійно. Дивіться [`stdlib/context`](/uk/docs/stdlib/context) про саму систему
контекстів.

## Довідник обмежень {#limits-reference}

| Константа | Модуль | Значення |
|---|---|---|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 на один `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Черга пакета / розмір пакета / затримка / таймаут експорту | `processor` | 2048 / 512 / 5 с / 30 с (за замовчуванням) |

Усе дотримання обмежень відбувається через *мовчазне відкидання* — інструментування ніколи
не кидає винятків, не блокується та не зриває трасований запит. Єдиними
спостережуваними індикаторами є повернене значення `Bool` у `AttributeSet.set` та
`BatchProcessor.dropped_spans()`.

## Примітки щодо продуктивності {#performance-notes}

Очікувані бюджети витрат для гарячого шляху:

| Операція | Модель витрат |
|---|---|
| `generate_trace_id` / `generate_span_id` | два / одне витягання слова CSPRNG через платформний інтринсик |
| Мутатор на незаписуваному / завершеному спані | одна перевірка Bool + одне розслаблене (relaxed) атомарне читання, негайне повернення — без блокування |
| Мутатор на записуваному спані | захоплення м'ютекса + оновлення стану copy-on-write (обмежене лімітами на спан) |
| `tracer.start_span` | одне виділення `SpanInner` + одне `Shared<Mutex<…>>` + вбудований match семплера + одне читання системного часу |
| Пакетний `on_end` | один виклик `try_send` у обмежений канал |
| Диспетчеризація дескриптора (семплер / процесор / експортер) | один match за варіантом — без динамічного пошуку |
| `W3CTraceContext.inject` | шістнадцяткове кодування фіксованої ширини у два рядки заголовків |
| `SpanContext.clone()` | копіює ідентифікатори + прапорці; виконує глибоке копіювання записів trace-state (зазвичай нуль) |

## Поточні обмеження {#current-limitations}

1. **Користувацькі (`…Custom`) етапи конвеєра наразі не можна викликати.**
   Диспетчеризація об'єктів протоколів (`Shared<dyn Sampler>` та подібні)
   ще не працює в інтерпретаторі VBC: створення й
   налаштування користувацького етапу працюють, але перший виклик до нього
   викликає паніку. Варіанти дескрипторів замкнутого світу покривають кожен вбудований
   етап; варіанти `…Custom` запрацюють щойно буде усунуто прогалину в мові,
   без жодних змін API. Доти сторонні семплери /
   процесори / експортери працювати не можуть.
2. **`SpanProcessor.on_start` отримує контекст спану, а не
   живий `Span`** — користувацькі процесори (щойно стане доступною їх диспетчеризація) зможуть
   спостерігати початок спану, але не збагачувати його на місці.
3. **Вбудовані експортери — це `noop`, `stdout` та `in_memory`.** OTLP
   та експортери постачальників є окремими когами за протоколом `SpanExporter`
   і наразі успадковують обмеження 1.
4. **Немає внутрішньопроцесного поширення «поточного спану».** Батьківство є
   явним — передавайте батьківський `SpanContext` у `start_span`;
   міжпроцесне поширення через заголовки W3C підтримується повністю.
5. **DI-контекст `Tracer` не має готового продакшн-провайдера** —
   застосунки самі зв'язують його з `get_tracer`.
6. **Поведінка пакетного воркера під час виконання та частина рівня AOT усе ще
   фіксуються тестами відповідності.** Набори тестів для ідентифікаторів, контексту, спану
   та семплера зелені під AOT; решта наборів відстежують поточну роботу над компілятором.

## Див. також {#see-also}

- [`stdlib/metrics`](/uk/docs/stdlib/metrics) — агреговане
  інструментування; доповнює поподійні трейси.
- [`stdlib/context`](/uk/docs/stdlib/context) — система контекстів, що
  містить точку впровадження залежностей `Tracer`.
- [`stdlib/net/weft`](/uk/docs/stdlib/net/weft/overview) — шар
  серверного проміжного ПЗ, для інструментування якого призначений цей модуль.
