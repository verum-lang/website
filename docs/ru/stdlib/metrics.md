---
title: "core.metrics — инструментация, совместимая с Prometheus и OTel"
description: "Неблокирующие примитивы Counter / UpDownCounter / Gauge / Histogram, реестр с ограниченной кардинальностью, кодировщик текстового формата Prometheus (0.0.4), подключаемый протокол экспортёра и измерители EWMA в стиле Dropwizard."
status: regression-only
locale: "ru"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/ru/docs/stdlib/metrics"
---

# `core.metrics` — реестр метрик {#core-metrics-metrics-registry}

Реестр группирует счётчики, датчики и гистограммы по имени метрики и значениям меток. Кодировщик Prometheus записывает их наблюдения в текстовый буфер. Скалярные инструменты используют атомарные операции. Наблюдения гистограммы обновляют каждый подходящий кумулятивный бакет, сумму и общее количество.

## Структура модулей {#module-layout}

| Подмодуль | Назначение |
|-----------|------------|
| `core.metrics` (mod) | Плоский реэкспорт основного публичного API |
| `core.metrics.label` | `LabelSet`, `LabelValue` — упорядоченный список с ключами по меткам семейства |
| `core.metrics.value` | `AtomicF64` — число IEEE-754 double через битовое представление `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Протокол `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Кодировщик текстового формата 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — сглаженные оценки скорости |

## Таксономия инструментов {#instrument-taxonomy}

| Инструмент | Семантика | Prometheus `# TYPE` | Инструмент OTel |
|------------|-----------|---------------------|-----------------|
| `Counter` | Монотонный; `inc()`, `add(v)` (паникует при `v < 0.0`; игнорирует `NaN`/бесконечность), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Двунаправленный; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (игнорирует `NaN`/бесконечность) | `gauge` | `UpDownCounter` |
| `Gauge` | Произвольные `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (игнорирует `NaN`/бесконечность) | `gauge` | `ObservableGauge` |
| `Histogram` | Фиксированные кумулятивные границы бакетов + сумма + счётчик; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Все скалярные инструменты опираются на `AtomicF64` (обёртку над `AtomicU64`, чей битовый шаблон представляет число IEEE-754 double). Счётчики бакетов гистограммы используют по-бакетные `AtomicU64`; сумма — `AtomicF64`, а общее количество — `AtomicU64`. Все атомарные операции используют `MemoryOrdering.Relaxed` — семантика сбора метрик (scrape) допускает небольшой перекос при чтении.

## Регистрация {#registration}

Используйте запись конфигурации (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig` или `HistogramConfig`) для регистрации каждого семейства метрик. `labels` задаёт имена меток по порядку. Повторная регистрация существующего имени с тем же `MetricKind` возвращает существующее семейство; регистрация с другим типом вызывает панику. Вызывайте `with` со значениями меток в том же порядке или `unlabeled()` для семейства без меток. Возвращаемый `Shared<Instrument>` владеет ссылкой на разделяемый инструмент; вызовите `get()`, чтобы записать значение.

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

Повторное разрешение того же семейства и тех же значений меток возвращает тот же инструмент. Сохранение разрешённого дескриптора избавляет от прохода по записям семейства при каждом наблюдении.

`LabelSet` также предоставляет `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals` и `clone`.

## Бакеты гистограммы {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 верхних границ от 5 мс до 10 с
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // сортируются и дедуплицируются при создании
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

Набор по умолчанию (`DEFAULT_BUCKETS`) соответствует стандарту Prometheus `client_golang`: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Каждый конечный бакет включает все наблюдения, меньшие или равные его верхней границе. Бакет `+Inf` содержит общее количество наблюдений.

| Схема бакетов | Когда использовать |
|---------------|--------------------|
| `defaults()` | Задержка HTTP/RPC, любые явления масштаба от нескольких миллисекунд до нескольких секунд |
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

`encode` возвращает полный текст. `encode_into` дописывает его в переданный буфер. Кодировщик использует каждое зарегистрированное имя дословно. Он экранирует обратные слеши и переводы строк в тексте справки, а также экранирует кавычки в значениях меток. Символы UTF-8 сохраняются.

Гистограммы выводят кумулятивную строку `_bucket` для каждой верхней границы, бакет `+Inf`, `_sum` и `_count`. Двунаправленные счётчики (`UpDownCounter`) используют тип Prometheus `gauge`.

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

Три многоуровневых примитива для величин с акцентом на недавних событиях, которым нужна константная память вместо полной гистограммы. Используются в load average Unix, оценке TCP SRTT (RFC 6298 α = 0.125), отслеживании времени отклика балансировщиков нагрузки и мониторах усиления записи хранилищ.

### `Ewma` с фиксированным α {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT per RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` ограничивает `alpha <= 0.0` значением `0.001`, а `alpha > 1.0` — значением `1.0`. Предустановки соответствуют load average команды `uptime` в Unix с константами `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`) и `LOAD_AVG_15` (`0.9945`): `Ewma.one_minute()`, `Ewma.five_minute()` и `Ewma.fifteen_minute()`. Первый вызов `update` инициализирует начальное значение без смешивания; `is_seeded()` и `reset()` проверяют и сбрасывают состояние инициализации.

### `TimeDecayingEwma` (в стиле Dropwizard) {#timedecayingewma-dropwizard-style}

Для наблюдений, поступающих с неравномерными интервалами, коэффициент затухания учитывает фактически прошедшее время между отметками `Instant`, переданными в `update(x, now)`:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Создаётся через `TimeDecayingEwma.new(tau: Duration)` или `TimeDecayingEwma.one_minute()`. Модуль вычисляет `exp(-x)` внутри с помощью редукции диапазона и многочлена Тейлора пятой степени (точность ~1e-6 для $x \in [0, 20]$) без зависимости от внешнего математического интринсика.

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

`RateMeter` отслеживает события в секунду по окнам 1, 5 и 15 минут с периодом тика по умолчанию 5 секунд. `mark(n)` немедленно обновляет `count()` и запускает тик окна по истечении периода тика; до завершения первого тика три метода чтения интенсивности возвращают `0.0`.

## Замечания о производительности {#performance-notes}

| Операция | Профиль затрат | Поведение при конкурентности |
|----------|----------------|------------------------------|
| `Counter.inc()` / `add(v)` | Один цикл CAS над `AtomicF64` (`MemoryOrdering.Relaxed`) | Неблокирующая; повтор только при конкурирующем обновлении |
| `Gauge.set(v)` | Одна запись `AtomicU64` (`MemoryOrdering.Relaxed`) | Без ожидания (wait-free) |
| `Histogram.observe(v)` | Линейный проход по границам бакетов + сложение `AtomicU64` для каждого подходящего бакета + атомики счётчика и суммы | Неблокирующая; без мьютекса на пути наблюдения |
| `family.with(&labels)` | Линейный проход `O(entries)` по рядам | Захватывает `Mutex` семейства |
| `encode(&registry)` | Пропорционально общему числу записей `(family × label-set)` | Снимает снимок списка семейств и записей перед форматированием |

Намеренный линейный проход при поиске меток позволяет избежать накладных расходов на хеширование для типичных семейств метрик с низкой кардинальностью (несколько десятков наборов меток). Кэшируйте разрешённый дескриптор `Shared<Instrument>` на горячих путях вместо вызова `with` на каждое событие и держите кардинальность меток ограниченной.

## Контроль кардинальности меток {#label-cardinality-control}

Каждое семейство соблюдает предел `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 различных наборов меток). Как только таблица заполняется, существующие ряды остаются доступными. Разрешение нового набора меток возвращает несвязанный инструмент, значения которого остаются локальными для данного дескриптора и не попадают в экспорт. Выбирайте метки с ограниченным множеством значений там, где ряд должен оставаться видимым.

## См. также {#see-also}

- [`stdlib/tracing`](/ru/docs/stdlib/tracing) — спаны распределённой трассировки; дополняют метрики (учёт по событиям против агрегирования).
- [`stdlib/sync`](/ru/docs/stdlib/sync) — `AtomicU64` и `MemoryOrdering`, используемые на быстром атомарном пути.
- [`stdlib/time`](/ru/docs/stdlib/time) — `Duration` и `Instant`, используемые в `shutdown(timeout)` экспортёра и в `core.metrics.ewma`.
