---
sidebar_position: 45
title: "core.metrics — инструментация, совместимая с Prometheus и OTel"
description: "Неблокирующие примитивы Counter, UpDownCounter, Gauge и Histogram, снимки Registry с ограниченной кардинальностью, AtomicF64, кодирование текстового формата Prometheus (0.0.4), подключаемый протокол MetricsExporter и измерители скорости EWMA в стиле Dropwizard."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят во всех 8 подмодулях: core.metrics.ewma имеет статус stable, тогда как instrument, prometheus, histogram, value, label, registry и exporter имеют частичное покрытие (partial); паритет с нативным AOT требует отдельной валидации."
locale: "ru"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/ru/docs/stdlib/metrics"
---

# `core.metrics` — реестр метрик {#core-metrics-metrics-registry}

**Уровень:** Ring 3 (`runtime`) · **Монтирование:** `mount core.metrics.*;` (и `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` для специализированных примитивов)

`core.metrics` предоставляет неблокирующую агрегатную инструментацию, совместимую с OpenTelemetry и нативную для Prometheus. `Registry` группирует скалярные инструменты (`Counter`, `UpDownCounter`, `Gauge`) и кумулятивные распределения `Histogram` в именованные семейства с ключами из упорядоченных кортежей `LabelSet`, соблюдает ограничение кардинальности на семейство (`MAX_LABEL_CARDINALITY_PER_FAMILY`) и выгружает снимки через текстовый кодировщик Prometheus 0.0.4 или пользовательские реализации `MetricsExporter`.

Выбирайте `core.metrics` для агрегатных счётчиков, датчиков, гистограмм задержек и экспоненциально взвешенных скользящих средних. Для распределённых спанов на каждый запрос и распространения W3C Trace Context выбирайте [`core.tracing`](./tracing.md).

## Быстрый старт {#quick-start}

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

Закодированный вывод:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Выбор инструмента метрик {#choosing-a-metric-instrument}

| Задача | Примитив | Семантика |
| --- | --- | --- |
| Монотонные итоги (обработанные запросы, отправленные байты, ошибки) | `Counter` | Неубывающий `AtomicF64` (`inc`, `add`); паникует при отрицательных приращениях |
| Величины, изменяемые относительными увеличениями и уменьшениями (активные запросы, открытые соединения) | `UpDownCounter` | Двунаправленный `AtomicF64` (`inc`, `dec`, `add`, `sub`); экспортируется в Prometheus как `gauge` |
| Мгновенные измерения в конкретный момент времени (глубина очереди, объём памяти в байтах, температура) | `Gauge` | Произвольная установка `set` плюс относительные корректировки (`inc`, `dec`, `add`, `sub`) |
| Распределения задержек, размеров полезной нагрузки и квантилей | `Histogram` | Неблокирующие кумулятивные `HistogramBuckets` (`DEFAULT_BUCKETS`), общее количество и сумма |
| Экспоненциально взвешенные скользящие средние и показатели пропускной способности | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Оценщики нагрузки и интенсивности поступления за 1/5/15 минут в стиле Dropwizard |
| Распределённые спаны на каждый запрос и распространение W3C Trace Context | [`core.tracing`](/ru/docs/stdlib/tracing) | Причинные деревья спанов и внедрение/извлечение заголовка `traceparent` |

## Структура модулей {#module-layout}

`mount core.metrics.*;` реэкспортирует `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`, `ExportResult`, `encode` и `encode_into`.

| Подмодуль | Публичный интерфейс |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — упорядоченные по вставке значения меток для временного ряда |
| `core.metrics.value` | `AtomicF64` — неблокирующее число IEEE-754 double поверх битовых шаблонов `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Протокол `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Текстовый формат экспозиции Prometheus 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Таксономия инструментов {#instrument-taxonomy}

| Инструмент | Методы | Семантика | Prometheus `# TYPE` | Инструмент OTel |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Монотонный; паникует, если `v < 0.0`; молча отбрасывает `NaN` и бесконечности | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Двунаправленный; молча отбрасывает `NaN` и бесконечности | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Произвольное значение; молча отбрасывает `NaN` и бесконечности | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Кумулятивные по-бакетные счётчики `AtomicU64`, общее количество `AtomicU64`, сумма `AtomicF64` | `histogram` | `Histogram` |

Все скалярные инструменты (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`, `MetricFamily`, `Registry` и все четыре дескриптора регистрации реализуют `Send` и `Sync` (а также `Default` и `Debug` для скалярных инструментов, `Default` для `Registry` и `Debug` для `AtomicF64` и `Histogram`). Все скалярные инструменты хранят значения в `AtomicF64` с использованием `MemoryOrdering.Relaxed`. Обновления бакетов гистограммы также используют `MemoryOrdering.Relaxed`, чтобы наблюдения оставались неблокирующими; при конкурентных сборах (scrape) может наблюдаться небольшой перекос чтения между бакетами, количеством и суммой. В отличие от скалярных инструментов, `Histogram.observe` не отфильтровывает `NaN` или бесконечности.

### Пример `Gauge` и `UpDownCounter` {#gauge-and-updowncounter-example}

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

### `Histogram`, `HistogramBuckets` и `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Тип | API | Примечания |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` сортирует по возрастанию и удаляет дубликаты; `DEFAULT_BUCKETS` содержит 11 границ (от `0.005` до `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Увеличивает каждый бакет, где `value <= bound`, а также `count` и `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Владеемый снимок только для чтения (`core.metrics.histogram.HistogramSnapshot`) |

| Рецепт бакетов | Наилучшее применение |
| --- | --- |
| `HistogramBuckets.defaults()` | Задержки HTTP/RPC от миллисекунд до секунд |
| `HistogramBuckets.exponential(start, factor, count)` | Широкие динамические диапазоны, например размеры полезных нагрузок или глубины очередей |
| `HistogramBuckets.linear(start, width, count)` | Равномерные диапазоны, например процентные доли |
| `HistogramBuckets.custom(&bounds)` | Явные пороги SLO для оповещений P95/P99 |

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

## Регистрация, `LabelSet` и снимки (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Регистрация и дескрипторы {#registration-and-handles}

Регистрируйте семейства с помощью `registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)` и `registry.histogram(HistogramConfig)`. Повторная регистрация существующего имени метрики возвращает существующее семейство, если совпадают `MetricKind`, упорядоченный список `label_names` и (для гистограмм) границы `HistogramBuckets`; любое несовпадение вида, схемы меток или границ бакетов вызывает панику.

Каждая регистрация возвращает дескриптор (`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`) с методами `.with(&[&Text]) -> Shared<Instrument>` и `.unlabeled() -> Shared<Instrument>`. Оба метода проверяют, что количество переданных значений меток совпадает с объявленным в семействе `label_names.len()`, перед сохранением или разрешением серии (вызывая панику при недостающих или лишних значениях). Разрешение одинаковых значений меток возвращает один и тот же разделяемый инструмент; кэшируйте дескриптор `Shared<Instrument>` на горячих путях, чтобы избежать повторного линейного сканирования под мьютексом.

### API `LabelSet` (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet` хранит упорядоченный список значений `List<LabelValue>` (соответствующий порядку `label_names` семейства) и реализует `PartialEq`, `Eq`, `Clone`, `Default` и `Debug`: `LabelSet.new()`, `LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`, `len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool` (с учётом порядка) и `clone(&self) -> LabelSet`.

`MetricKind` реализует `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` и `Debug`. `HistogramBuckets` реализует `PartialEq`, `Eq`, `Clone`, `Default` и `Debug`, а `HistogramSnapshot` реализует `PartialEq`, `Eq`, `Clone` и `Debug`.

### `Registry.snapshot()` и `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` предоставляет `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets` и `snapshot_entries(&self) -> List<MetricEntry>`.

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

## Текстовый формат Prometheus и `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Экспозиция Prometheus (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` выделяет буфер и кодирует все зарегистрированные семейства; `encode_into(registry: &Registry, out: &mut Text)` дописывает данные непосредственно в буфер, предоставленный вызывающей стороной. Количество значений меток проверяется по `label_names` семейства, а не усекается молча. Строки помощи экранируют `\` и `\n`; значения меток экранируют `\`, `\n` и `"`. Символы UTF-8 передаются дословно. Гистограммы выводят кумулятивные строки `<name>_bucket{...,le="..."}`, бакет `+Inf`, `<name>_sum` и `<name>_count`.

### Пользовательские экспортёры (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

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

`ExportResult` имеет два варианта — `Success` и `Failure(Text)` — и реализует `PartialEq`, `Eq`, `Clone`, `Display` и `Debug`.

## Неблокирующий `AtomicF64` (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` хранит число `Float` формата IEEE-754 как 64-битный шаблон `UInt64` внутри `AtomicU64`, обеспечивая неблокирующие атомарные операции с плавающей запятой на всех целевых платформах:

| Метод | Сигнатура | Поведение |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Кодирует начальный битовый шаблон числа с плавающей запятой |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Атомарно загружает биты и декодирует в `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Свободная от ожидания (wait-free) атомарная запись битов |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Цикл повторов CAS; возвращает предыдущее `Float` |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Эквивалентно `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Сглаженные оценки скорости (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Три оценщика с постоянным расходом памяти для взвешенных по недавним значениям средних и частот событий:

| Экспорт | API | Семантика |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Константы затухания Unix для 1-, 5- и 15-минутных окон при периоде выборки 5 секунд |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Сглаживание с фиксированным $\alpha$: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Ограничивает $\alpha \le 0$ значением `0.001` и $\alpha > 1$ значением `1.0`. Первый вызов `update` задаёт начальное значение напрямую без смешивания. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Затухание по астрономическому времени: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Вычисляет $e^{-x}$ внутри с помощью приведения диапазона и полинома Тейлора пятой степени (точность ~1e-6 на $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Частота событий/сек в стиле Dropwizard для 1-, 5- и 15-минутных окон с периодом тика 5 секунд. `count()` обновляется немедленно; методы доступа к скорости возвращают `0.0` до истечения первого 5-секундного тика. |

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

## Производительность и контроль кардинальности меток {#performance-and-label-cardinality-control}

| Операция | Профиль стоимости | Поведение при конкурентности |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Одиночный цикл CAS над `AtomicF64` (`MemoryOrdering.Relaxed`) | Неблокирующая; повторы только при одновременной записи |
| `Gauge.set(v)` | Одиночная запись `AtomicU64` (`MemoryOrdering.Relaxed`) | Свободная от ожидания (wait-free) |
| `Histogram.observe(v)` | Линейный проход по границам бакетов + по-бакетный `AtomicU64` + атомики count/sum | Неблокирующая; без мьютекса на пути наблюдения |
| `family.with(&labels)` | Линейный поиск $O(\text{entries})$ по рядам | Захватывает `Mutex` семейства |
| `encode(&registry)` | Пропорциональна общему числу рядов во всех семействах | Делает снимок списка семейств и рядов до форматирования |

Каждое `MetricFamily` ограничивает число хранимых рядов значением `MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` различных наборов меток). После заполнения существующие ряды остаются активными, а разрешение нового набора меток возвращает несвязанный `Shared<Instrument>`, чьи инкременты остаются локальными для этого дескриптора и не попадают в снимки и экспорт — это предотвращает неограниченный рост памяти от меток, контролируемых удалённой стороной, без паники на пути обработки запроса.

## Статус {#status}

| Подмодуль | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## См. также {#see-also}

- [`core.tracing`](./tracing.md) — спаны распределённой трассировки; дополняют агрегатные метрики.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex` и `MemoryOrdering`, лежащие в основе быстрого атомарного пути.
- [`core.time`](./time.md) — `Duration` и `Instant`, используемые в `shutdown(timeout)` экспортёра и в `core.metrics.ewma`.
