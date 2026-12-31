---
sidebar_position: 45
title: "core.metrics — інструментування, сумісне з Prometheus та OTel"
description: "Неблокуючі примітиви Counter, UpDownCounter, Gauge і Histogram, знімки Registry з обмеженою кардинальністю, AtomicF64, кодування текстового формату Prometheus (0.0.4), підключуваний протокол MetricsExporter та вимірювачі інтенсивності EWMA у стилі Dropwizard."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять у всіх 8 підмодулях: core.metrics.ewma має статус stable, тоді як instrument, prometheus, histogram, value, label, registry та exporter мають часткове покриття (partial); нативна відповідність AOT потребує окремої валідації."
locale: "uk"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/uk/docs/stdlib/metrics"
---

# `core.metrics` — реєстр метрик {#core-metrics-metrics-registry}

**Рівень:** Рівень 3 (`runtime`) · **Підключення:** `mount core.metrics.*;` (та `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` для спеціалізованих примітивів)

`core.metrics` надає неблокуюче агрегатне інструментування, сумісне з OpenTelemetry та нативне для Prometheus. `Registry` групує скалярні інструменти (`Counter`, `UpDownCounter`, `Gauge`) і кумулятивні розподіли `Histogram` у іменовані сімейства з ключами у вигляді впорядкованих кортежів `LabelSet`, забезпечує обмеження кардинальності на сімейство (`MAX_LABEL_CARDINALITY_PER_FAMILY`) та формує знімки через текстовий кодувальник Prometheus 0.0.4 або користувацькі реалізації `MetricsExporter`.

Обирайте `core.metrics` для агрегованих лічильників, датчиків, гістограм затримок і експоненційно зважених ковзних середніх. Для розподілених прольотів на кожен запит та поширення W3C Trace Context обирайте [`core.tracing`](./tracing.md).

## Швидкий старт {#quick-start}

```verum
mount core.metrics.{Registry, CounterConfig, encode};

fn scrape() -> Text {
    let registry = Registry.new();
    let requests = registry.counter(CounterConfig {
        name: "http_requests_total",
        help: "Completed requests",
        labels: ["method"],
    });
    let method: Text = "GET";
    let counter = requests.with(&[&method]);
    counter.get().inc();
    counter.get().add(2.0);
    encode(&registry)
}

fn main() {
    let body = scrape();
    assert(body.contains(&"# TYPE http_requests_total counter"));
    assert(body.contains(&"http_requests_total{method=\"GET\"} 3"));
}
```

Закодований вивід:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Вибір інструмента метрик {#choosing-a-metric-instrument}

| Потреба | Примітив | Семантика |
| --- | --- | --- |
| Монотонні підсумки (оброблені запити, надіслані байти, помилки) | `Counter` | Неспадний `AtomicF64` (`inc`, `add`); панікує на від'ємних приростах |
| Величини, що змінюються відносними збільшеннями та зменшеннями (активні запити, відкриті з'єднання) | `UpDownCounter` | Двонапрямний `AtomicF64` (`inc`, `dec`, `add`, `sub`); експортується в Prometheus як `gauge` |
| Миттєві вимірювання в конкретний момент часу (глибина черги, обсяг пам'яті в байтах, температура) | `Gauge` | Довільне встановлення `set` плюс відносні коригування (`inc`, `dec`, `add`, `sub`) |
| Розподіли затримок, розмірів корисного навантаження та квантилів | `Histogram` | Неблокуючі кумулятивні `HistogramBuckets` (`DEFAULT_BUCKETS`), загальна кількість і сума |
| Експоненційно зважені ковзні середні та інтенсивність пропускної здатності | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Оцінювачі навантаження й інтенсивності надходження за 1/5/15 хвилин у стилі Dropwizard |
| Розподілені прольоти на кожен запит та поширення W3C Trace Context | [`core.tracing`](/uk/docs/stdlib/tracing) | Причинні дерева прольотів та ін'єкція/вилучення заголовка `traceparent` |

## Структура модулів {#module-layout}

`mount core.metrics.*;` реекспортує `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`, `ExportResult`, `encode` та `encode_into`.

| Підмодуль | Публічна поверхня |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — впорядковані за вставкою значення міток на часовий ряд |
| `core.metrics.value` | `AtomicF64` — неблокуюче число IEEE-754 double поверх бітових шаблонів `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Протокол `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Текстовий формат експозиції Prometheus 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Таксономія інструментів {#instrument-taxonomy}

| Інструмент | Методи | Семантика | `# TYPE` у Prometheus | Інструмент OTel |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Монотонний; панікує, якщо `v < 0.0`; мовчки відкидає `NaN` і нескінченні вхідні значення | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Двонапрямний; мовчки відкидає `NaN` і нескінченні вхідні значення | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Довільне значення; мовчки відкидає `NaN` і нескінченні вхідні значення | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Кумулятивні лічильники `AtomicU64` на кожен бакет, загальний лічильник `AtomicU64`, сума `AtomicF64` | `histogram` | `Histogram` |

Усі скалярні інструменти (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`, `MetricFamily`, `Registry` та всі чотири дескриптори реєстрації реалізують `Send` і `Sync` (а також `Default` і `Debug` для скалярних інструментів, `Default` для `Registry` та `Debug` для `AtomicF64` і `Histogram`). Усі скалярні інструменти зберігають значення в `AtomicF64` з використанням `MemoryOrdering.Relaxed`. Оновлення бакетів гістограми також використовують `MemoryOrdering.Relaxed`, щоб спостереження залишалися неблокуючими; конкурентні зняття метрик можуть спостерігати незначне розходження читання між бакетами, кількістю та сумою. На відміну від скалярних інструментів, `Histogram.observe` не фільтрує `NaN` або нескінченні значення.

### Приклад `Gauge` та `UpDownCounter` {#gauge-and-updowncounter-example}

```verum
mount core.metrics.{Registry, GaugeConfig, UpDownCounterConfig};

fn track_pool_state(registry: &Registry) {
    let active_conns = registry.up_down_counter(UpDownCounterConfig {
        name: "db_connections_active",
        help: "Active pooled database connections",
        labels: ["pool"],
    });
    let queue_depth = registry.gauge(GaugeConfig {
        name: "worker_queue_depth",
        help: "Current queued jobs",
        labels: [],
    });

    let primary: Text = "primary";
    let conn_metric = active_conns.with(&[&primary]);
    conn_metric.get().inc();
    conn_metric.get().add(3.0);
    conn_metric.get().dec();
    assert_eq(conn_metric.get().value(), 3.0);

    let depth = queue_depth.unlabeled();
    depth.get().set(42.0);
    depth.get().sub(2.0);
    assert_eq(depth.get().value(), 40.0);
}
```

### `Histogram`, `HistogramBuckets` та `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Тип | API | Примітки |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` сортує за зростанням та усуває дублікати; `DEFAULT_BUCKETS` містить 11 меж (від `0.005` до `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Збільшує кожен бакет, де `value <= bound`, а також `count` і `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Власний знімок лише для читання (`core.metrics.histogram.HistogramSnapshot`) |

| Рецепт бакетів | Найкраще підходить для |
| --- | --- |
| `HistogramBuckets.defaults()` | Затримок HTTP/RPC від мілісекунд до секунд |
| `HistogramBuckets.exponential(start, factor, count)` | Широких динамічних діапазонів, як-от розміри корисного навантаження чи глибина черг |
| `HistogramBuckets.linear(start, width, count)` | Рівномірних діапазонів, як-от відсоткові співвідношення |
| `HistogramBuckets.custom(&bounds)` | Явних порогів SLO для сповіщень P95/P99 |

```verum
mount core.metrics.{Registry, HistogramConfig, HistogramBuckets};
mount core.metrics.histogram.HistogramSnapshot;

fn record_latency(registry: &Registry) -> HistogramSnapshot {
    let latency = registry.histogram(HistogramConfig {
        name: "http_request_duration_seconds",
        help: "Request duration in seconds",
        labels: ["route"],
        buckets: HistogramBuckets.custom(&[0.01, 0.05, 0.25, 1.0]),
    });

    let route: Text = "/orders";
    let hist = latency.with(&[&route]);
    hist.get().observe(0.032);
    hist.get().observe(0.180);

    let snap: HistogramSnapshot = hist.get().snapshot();
    assert_eq(snap.count(), 2_u64);
    assert(snap.sum() > 0.21);
    snap
}
```

## Реєстрація, `LabelSet` і знімки (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Реєстрація та дескриптори {#registration-and-handles}

Реєструйте сімейства через `registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)` та `registry.histogram(HistogramConfig)`. Повторна реєстрація наявного імені метрики повертає наявне сімейство, коли збігаються `MetricKind`, упорядкований список `label_names` і (для гістограм) межі `HistogramBuckets`; будь-яка невідповідність типу метрики, схеми міток або меж бакетів спричиняє паніку.

Кожна реєстрація повертає дескриптор (`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`) із методами `.with(&[&Text]) -> Shared<Instrument>` та `.unlabeled() -> Shared<Instrument>`. Обидва методи перевіряють, що кількість переданих значень міток збігається з оголошеним `label_names.len()` сімейства перед збереженням або розв’язанням ряду (викликаючи паніку за відсутності або надлишку значень). Розв’язання однакових значень міток повертає той самий спільний інструмент; кешуйте дескриптор `Shared<Instrument>` на гарячих шляхах, щоб уникнути повторного лінійного сканування під м’ютексом.

### API `LabelSet` (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet` зберігає впорядковані значення `List<LabelValue>` (відповідні порядку `label_names` сімейства) та реалізує `PartialEq`, `Eq`, `Clone`, `Default` і `Debug`: `LabelSet.new()`, `LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`, `len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool` (чутливий до порядку) та `clone(&self) -> LabelSet`.

`MetricKind` реалізує `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` і `Debug`. `HistogramBuckets` реалізує `PartialEq`, `Eq`, `Clone`, `Default` і `Debug`, а `HistogramSnapshot` реалізує `PartialEq`, `Eq`, `Clone` і `Debug`.

### `Registry.snapshot()` та `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` відкриває `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets` та `snapshot_entries(&self) -> List<MetricEntry>`.

```verum
mount core.metrics.{Registry, MetricEntry, MetricSample};

fn inspect_registry(registry: &Registry) {
    for family_ref in registry.snapshot() {
        let family = family_ref.get();
        let entries: List<MetricEntry> = family.snapshot_entries();
        for entry in entries {
            match entry.sample {
                MetricSample.Scalar(v) => print(f"{family.name()} = {v}\n"),
                MetricSample.Distribution(h) => print(f"{family.name()} count={h.count()} sum={h.sum()}\n"),
            }
        }
    }
}
```

## Текстовий формат Prometheus і `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Експозиція Prometheus (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` виділяє буфер і кодує всі зареєстровані сімейства; `encode_into(registry: &Registry, out: &mut Text)` дописує безпосередньо у буфер, наданий викликачем. Кількість значень міток перевіряється на відповідність `label_names` сімейства (із панікою в разі розбіжності), а не мовчки обрізається. Рядки довідки екранують `\` і `\n`; значення міток екранують `\`, `\n` і `"`. Символи UTF-8 передаються дослівно. Гістограми виводять кумулятивні рядки `<name>_bucket{...,le="..."}`, бакет `+Inf`, `<name>_sum` і `<name>_count`.

### Користувацькі експортери (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

```verum
mount core.metrics.{Registry, MetricsExporter, ExportResult, encode};
mount core.time.duration.Duration;

type StdoutPrometheusExporter is {};

implement MetricsExporter for StdoutPrometheusExporter {
    fn export(&self, registry: &Registry) -> ExportResult {
        let payload = encode(registry);
        print(payload);
        ExportResult.Success
    }

    fn shutdown(&self, _timeout: Duration) -> ExportResult {
        ExportResult.Success
    }
}
```

`ExportResult` має два варіанти — `Success` і `Failure(Text)` — та реалізує `PartialEq`, `Eq`, `Clone`, `Display` і `Debug`.

## Неблокуючий `AtomicF64` (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` зберігає `Float` стандарту IEEE-754 як 64-бітний шаблон у `AtomicU64`, забезпечуючи неблокуючі атомарні операції з числами з рухомою комою на всіх цільових платформах:

| Метод | Сигнатура | Поведінка |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Кодує початковий бітовий шаблон числа з рухомою комою |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Атомарне завантаження бітів, декодоване у `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Безчекальний атомарний запис бітів |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Цикл повтору CAS; повертає попереднє значення `Float` |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Еквівалентно `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Згладжені оцінювачі інтенсивності (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Три оцінювачі зі сталим споживанням пам’яті для середньозважених значень із більшою вагою недавніх подій та інтенсивності подій:

| Експорт | API | Семантика |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Константи загасання Unix за 1, 5 і 15 хвилин для 5-секундного періоду вибірки |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Згладжування з фіксованим $\alpha$: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Обмежує $\alpha \le 0$ до `0.001` та $\alpha > 1$ до `1.0`. Перший виклик `update` задає початкове значення напряму без змішування. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Загасання за реальним часом: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Обчислює $e^{-x}$ внутрішньо через зведення діапазону та поліном Тейлора п’ятого степеня (точність до ~1e-6 на $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Кількість подій за секунду в стилі Dropwizard на 1-, 5- і 15-хвилинних вікнах із періодом тіку 5 секунд. `count()` оновлюється негайно; отримувачі частоти повертають `0.0`, доки не мине перший 5-секундний тік. |

```verum
mount core.metrics.ewma.{Ewma, TimeDecayingEwma, RateMeter};
mount core.time.duration.Duration;
mount core.time.instant.Instant;

fn sample_estimators(rtt_ms: Float) {
    let mut srtt = Ewma.new(0.125);  // RFC 6298 TCP SRTT
    srtt.update(rtt_ms);
    let _smoothed: Float = srtt.value();

    let mut latency_ema = TimeDecayingEwma.new(Duration.from_secs(30));
    latency_ema.update(rtt_ms, Instant.now());

    let mut meter = RateMeter.new();
    meter.mark(1_u64);
    let _total: UInt64 = meter.count();
    let _rate_1m: Float = meter.one_minute_rate();
}
```

## Продуктивність і контроль кардинальності міток {#performance-and-label-cardinality-control}

| Операція | Профіль вартості | Поведінка при конкурентності |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Один цикл CAS на `AtomicF64` (`MemoryOrdering.Relaxed`) | Неблокуюча; повторює спробу лише при конкурентному записі |
| `Gauge.set(v)` | Один запис `AtomicU64` (`MemoryOrdering.Relaxed`) | Безчекальна (wait-free) |
| `Histogram.observe(v)` | Лінійний прохід межами бакетів + атомарні `AtomicU64` на кожен бакет + атомарні `count`/`sum` | Неблокуюча; без м’ютекса під час спостереження |
| `family.with(&labels)` | Лінійний пошук за рядами $O(\text{entries})$ | Захоплює `Mutex` сімейства |
| `encode(&registry)` | Пропорційно до загальної кількості рядів у всіх сімействах | Робить знімок списку сімейств і рядів перед форматуванням |

Кожне `MetricFamily` обмежує кількість збережених рядів значенням `MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` різних наборів міток). Коли ліміт вичерпано, наявні ряди залишаються активними, а розв’язання нового набору міток повертає непов’язаний `Shared<Instrument>`, чиї інкременти залишаються локальними для цього дескриптора й не потрапляють до знімків та експорту — це запобігає необмеженому зростанню пам’яті через контрольовані клієнтом мітки без паніки на шляху обробки запитів.

## Статус {#status}

| Підмодуль | Статус | Набір відповідності |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## Див. також {#see-also}

- [`core.tracing`](./tracing.md) — прольоти розподіленого трасування; доповнюють агреговані метрики.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex` і `MemoryOrdering`, що забезпечують атомарний швидкий шлях.
- [`core.time`](./time.md) — `Duration` та `Instant`, що використовуються в `shutdown(timeout)` експортера і в `core.metrics.ewma`.
