---
title: "core.metrics — инструментация, совместимая с Prometheus и OTel"
description: "Неблокирующие примитивы Counter / UpDownCounter / Gauge / Histogram, реестр с ограниченной кардинальностью, кодировщик текстового формата Prometheus (0.0.4), подключаемый протокол экспортёра и измерители EWMA в стиле Dropwizard."
status: regression-only
locale: "ru"
canonicalId: "stdlib/metrics"
canonicalSha256: "cda8a971219cc5e4"
slug: "/ru/docs/stdlib/metrics"
---

# `core.metrics` — реестр метрик {#core-metrics-metrics-registry}

Реестр группирует счётчики, датчики и гистограммы по имени метрики и значениям меток. Кодировщик Prometheus записывает их наблюдения в текстовый буфер. Скалярные инструменты используют атомарные операции. Наблюдения гистограммы обновляют каждый подходящий бакет, сумму и общее количество.

## Структура модулей {#module-layout}

| Подмодуль | Назначение |
|-----------|------------|
| `core.metrics` (mod) | Плоский реэкспорт публичного API |
| `core.metrics.label` | `LabelSet`, `LabelValue` — упорядоченный список с ключами по меткам семейства |
| `core.metrics.value` | `AtomicF64` — число IEEE-754 double через битовое представление `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, типы `*Config` |
| `core.metrics.exporter` | Протокол `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Кодировщик текстового формата 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter` — сглаженные оценки скорости |

## Таксономия инструментов {#instrument-taxonomy}

| Инструмент | Семантика | Prometheus `# TYPE` | Инструмент OTel |
|------------|-----------|---------------------|-----------------|
| `Counter` | Монотонный; `add(v)` при `v < 0` вызывает панику | `counter` | `Counter` |
| `UpDownCounter` | Двунаправленный; `add(±v)` | `gauge` | `UpDownCounter` |
| `Gauge` | Произвольные `set(v)` + `add(v)` | `gauge` | `ObservableGauge` |
| `Histogram` | Фиксированные границы бакетов + сумма + счётчик | `histogram` | `Histogram` |

Все скалярные инструменты опираются на `AtomicF64` (`UInt64`, чей битовый
шаблон представляет число IEEE-754 double). Счётчики бакетов гистограммы используют
по-бакетные `AtomicU64`; сумма — `AtomicF64`, а общее количество —
`AtomicU64`. Все атомарные операции используют `MemoryOrdering.Relaxed` — семантика
сбора метрик (scrape) допускает небольшой перекос при чтении.

## Регистрация {#registration}

Используйте запись конфигурации для регистрации каждого семейства метрик. `labels` задаёт имена меток по порядку. Вызывайте `with` со значениями в том же порядке или `unlabeled()` для семейства без меток. Дескриптор владеет ссылкой на разделяемый инструмент. Вызовите `get()`, чтобы записать значение.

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
```

Результирующий текст имеет вид:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Повторное разрешение того же семейства и тех же значений меток возвращает тот же инструмент. Сохранение разрешённого дескриптора избавляет от линейного поиска по записям семейства при каждом наблюдении.

## Бакеты гистограммы {#histogram-buckets}

```verum
implement HistogramBuckets {
    public fn defaults() -> HistogramBuckets;                       // 11 верхних границ от 5 мс до 10 с
    public fn custom(bounds: &[Float]) -> HistogramBuckets;         // сортируются и дедуплицируются при создании
    public fn linear(start: Float, width: Float, count: Int) -> HistogramBuckets;
    public fn exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets;
}
```

Набор по умолчанию (`DEFAULT_BUCKETS`) соответствует стандарту Prometheus client\_golang:
`[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`.
Каждый конечный бакет включает все наблюдения, меньшие или равные его верхней границе. Бакет `+Inf` содержит общее количество наблюдений.

| Схема бакетов | Когда использовать |
|---------------|--------------------|
| `defaults()` | Задержка HTTP/RPC, любые явления масштаба «от нескольких мс до нескольких секунд» |
| `exponential(start, factor, count)` | Широкий динамический диапазон (глубина очереди, размеры файлов) |
| `linear(start, width, count)` | Узкий равномерный диапазон (бакеты доли ошибок 0–100%) |
| `custom(&bounds)` | Выравнивание под бакеты SLO (0.2 / 0.5 / 1.0 / … для дашбордов P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` возвращает `List<Shared<MetricFamily>>`. Для каждого семейства `family.get().snapshot_entries()` считывает временные ряды и возвращает владеемый `List<MetricEntry>`. Каждая запись сохраняет упорядоченные значения меток и наблюдение, снятое в момент чтения. Последующая запись не изменяет значение этой записи. Каждый счётчик гистограммы считывается отдельно, поэтому конкурентное наблюдение может перекрыться со сбором метрик.

## Текстовый формат Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` возвращает полный текст. `encode_into` дописывает его в переданный буфер. Кодировщик использует каждое зарегистрированное имя дословно. Он экранирует обратные слеши и переводы строк в тексте справки (`HELP`), а также экранирует кавычки в значениях меток. Символы UTF-8 сохраняются.

Гистограммы выводят кумулятивную строку для каждой верхней границы, бакет `+Inf`, сумму и общее количество. Двунаправленные счётчики используют тип Prometheus `gauge`.

## Протокол экспортёра {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

Модуль `core.metrics.prometheus` предоставляет текстовое кодирование. Серверное приложение может поместить этот текст в HTTP-ответ. Другие экспортёры могут реализовать этот протокол для своего транспорта.

## `core.metrics.ewma` — сглаженные оценки скорости {#core-metrics-ewma-smoothed-rate-estimators}

Три многоуровневых примитива для величин с «акцентом на недавних событиях», которым нужна
константная память вместо полной гистограммы. Используются в load average Unix,
оценке TCP SRTT (RFC 6298, α = 0.125), отслеживании времени отклика балансировщиков нагрузки
и мониторах усиления записи (write-amplification) хранилищ.

### `Ewma` с фиксированным α {#fixed-α-ewma}

$$S_t = \\alpha \\cdot x_t + (1 - \\alpha) \\cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT согласно RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

Предустановки соответствуют load average команды `uptime` в Unix:
`Ewma.one_minute()`, `Ewma.five_minute()`, `Ewma.fifteen_minute()`.
Первый вызов `update` инициализирует начальное значение без смешивания;
`is_seeded()` и `reset()` предоставляют доступ к состоянию до инициализации.

### `TimeDecayingEwma` (в стиле Dropwizard) {#timedecayingewma-dropwizard-style}

Для наблюдений, поступающих с неравномерными интервалами — коэффициент затухания
учитывает фактически прошедшее время:

$$\\text{decay} = e^{-\\Delta t / \\tau}, \\quad S_t = S_{t-1} \\cdot \\text{decay} + x_t \\cdot (1 - \\text{decay})$$

Модуль содержит собственную аппроксимацию `exp(-x)` (точность ~1e-6 для
x ∈ [0, 20]) — без зависимости от математического интринсика.

### `RateMeter` — интенсивность за 1/5/15 минут (Dropwizard) {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

События в секунду в трёх окнах — привычный формат, который любой
дашборд Prometheus / Grafana / Datadog отображает из коробки.

## Замечания о производительности {#performance-notes}

| Операция | Стоимость (без конкуренции) | При конкуренции |
|----------|-----------------------------|-----------------|
| `Counter.inc()` | ~5 нс (одно атомарное сложение) | ~40 нс |
| `Gauge.set(v)` | ~5 нс | ~40 нс |
| `Histogram.observe(v)` | ~60 нс (11 бакетов по умолчанию, линейный проход + 2 атомика) | ~150 нс |
| `family.with(&labels)` | линейный проход O(entries) | то же |
| `prometheus.encode(&registry)` | пропорционально общему числу пар (семейство × набор меток) | н/п — по снимку |

Намеренный линейный проход при поиске меток примерно в ~3× быстрее
хеширования для типичного семейства размера ≤ 50 записей; за этим пределом соотношение
меняется на обратное, и вызывающему коду стоит пересмотреть схему меток. Высокая
кардинальность почти всегда является ошибкой проектирования, а не ошибкой реестра.

## Контроль кардинальности меток {#label-cardinality-control}

Семейство хранит до 4096 различных наборов меток. Как только таблица заполняется, существующие ряды остаются доступными. Разрешение нового набора возвращает инструмент, значения которого локальны для данного дескриптора и не попадают в экспорт. Выбирайте метки с ограниченным множеством значений там, где ряд должен оставаться видимым.

## См. также {#see-also}

- [`stdlib/tracing`](/ru/docs/stdlib/tracing) — спаны распределённой трассировки;
  дополняют метрики (учёт по событиям против агрегирования).
- [`stdlib/sync`](/ru/docs/stdlib/sync) — `AtomicU64` / `AtomicF64`, используемые
  в быстром атомарном пути.
- [`stdlib/time`](/ru/docs/stdlib/time) — `Duration`, используемый в `shutdown(timeout)`
  экспортёра и в `RateMeter`.
