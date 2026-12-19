---
title: "core.metrics — інструментування, сумісне з Prometheus та OTel"
description: "Неблокувальні примітиви Counter / UpDownCounter / Gauge / Histogram, реєстр з обмеженою кардинальністю, кодувальник текстового формату Prometheus (0.0.4), підключуваний протокол експортера та лічильники EWMA у стилі Dropwizard."
status: regression-only
locale: "uk"
canonicalId: "stdlib/metrics"
canonicalSha256: "cda8a971219cc5e4"
slug: "/uk/docs/stdlib/metrics"
---

# `core.metrics` — реєстр метрик {#core-metrics-metrics-registry}

Реєстр групує лічильники, вимірювачі та гістограми за іменем метрики й значеннями міток. Кодувальник Prometheus записує їхні спостереження в текстовий буфер. Скалярні інструменти використовують атомарні операції. Спостереження гістограми оновлюють кожен відповідний кошик (bucket), суму та загальну кількість.

## Структура модуля {#module-layout}

| Підмодуль | Призначення |
|-----------|-------------|
| `core.metrics` (mod) | Пласкі реекспорти публічного інтерфейсу |
| `core.metrics.label` | `LabelSet`, `LabelValue` — упорядкований список із ключами за мітками сімейства |
| `core.metrics.value` | `AtomicF64` — число IEEE-754 подвійної точності через бітове подання `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, типи `*Config` |
| `core.metrics.exporter` | Протокол `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Кодувальник текстового формату 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter` — згладжені оцінювачі частоти |

## Таксономія інструментів {#instrument-taxonomy}

| Інструмент | Семантика | `# TYPE` у Prometheus | Інструмент OTel |
|------------|-----------|---------------------|-----------------|
| `Counter` | Монотонний; `add(v)` з `v < 0` викликає паніку | `counter` | `Counter` |
| `UpDownCounter` | Двонаправлений; `add(±v)` | `gauge` | `UpDownCounter` |
| `Gauge` | Довільні `set(v)` + `add(v)` | `gauge` | `ObservableGauge` |
| `Histogram` | Фіксовані межі кошиків + сума + кількість | `histogram` | `Histogram` |

Усі скалярні інструменти спираються на `AtomicF64` (`UInt64`, бітовий шаблон
якого подає число IEEE-754 подвійної точності). Лічильники кошиків гістограми використовують
окремі `AtomicU64` на кошик; сума є `AtomicF64`, а загальна кількість —
`AtomicU64`. Усі атомарні операції використовують `MemoryOrdering.Relaxed` — семантика
збирання метрик допускає незначний розсинхрон читання.

## Реєстрація {#registration}

Використовуйте запис конфігурації для реєстрації кожного сімейства метрик. `labels` задає імена міток по порядку. Викликайте `with` зі значеннями в тому самому порядку або `unlabeled()` для сімейства без міток. Дескриптор володіє посиланням на спільний інструмент. Викликайте `get()`, щоб зафіксувати значення.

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

Результуючий текст має вигляд

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Повторне розв'язання того самого сімейства та значень міток повертає той самий інструмент. Збереження розв'язаного дескриптора дозволяє уникнути сканування записів сімейства під час кожного спостереження.

## Кошики гістограм {#histogram-buckets}

```verum
implement HistogramBuckets {
    public fn defaults() -> HistogramBuckets;                       // 11 верхніх меж від 5 мс до 10 с
    public fn custom(bounds: &[Float]) -> HistogramBuckets;         // відсортовані + без дублікатів при створенні
    public fn linear(start: Float, width: Float, count: Int) -> HistogramBuckets;
    public fn exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets;
}
```

Набір за замовчуванням (`DEFAULT_BUCKETS`) збігається зі стандартом Prometheus
client\_golang: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`.
Кожен скінченний кошик містить усі спостереження, менші або рівні його верхній межі. Кошик `+Inf` містить загальну кількість спостережень.

| Рецепт кошиків | Коли використовувати |
|----------------|----------------------|
| `defaults()` | Затримка HTTP/RPC, будь-яке явище масштабу «від кількох мс до кількох секунд» |
| `exponential(start, factor, count)` | Широкий динамічний діапазон (глибина черги, розміри файлів) |
| `linear(start, width, count)` | Вузький рівномірний діапазон (кошики частки помилок 0–100%) |
| `custom(&bounds)` | Вирівнювання кошиків під SLO (0.2 / 0.5 / 1.0 / … для дашбордів P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` повертає `List<Shared<MetricFamily>>`. Для кожного сімейства `family.get().snapshot_entries()` зчитує часові ряди та повертає власний `List<MetricEntry>`. Кожен запис зберігає впорядковані значення міток і спостереження, зафіксоване під час цього читання. Подальший запис не змінює значення цього запису. Кожен лічильник гістограми читається окремо, тож паралельне спостереження може перекриватися зі збором метрик.

## Текстовий формат Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` повертає повний текст. `encode_into` дописує його до наданого буфера. Кодувальник використовує кожне зареєстроване ім'я дослівно. Він екранує зворотні скісні риски та переноси рядків у тексті довідки, а також екранує лапки у значеннях міток. Символи UTF-8 зберігаються.

Гістограми виводять кумулятивний рядок для кожної верхньої межі, кошик `+Inf`, суму та кількість. Двонаправлені лічильники використовують тип `gauge` у Prometheus.

## Протокол експортера {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

Модуль `core.metrics.prometheus` забезпечує текстове кодування. Застосунок-сервер може помістити цей текст у відповідь HTTP. Інші експортери можуть реалізувати цей протокол для свого транспорту.

## `core.metrics.ewma` — згладжені оцінювачі частоти {#core-metrics-ewma-smoothed-rate-estimators}

Три шаровані примітиви для величин із «вагою на недавніх значеннях», які потребують
сталої пам'яті замість повної гістограми. Використовуються для середніх значень навантаження в Unix,
оцінювача TCP SRTT (RFC 6298 α = 0.125), відстеження часу відгуку балансувальників навантаження
та моніторів посилення запису в сховищах.

### `Ewma` з фіксованим α {#fixed-α-ewma}

$$S_t = \\alpha \\cdot x_t + (1 - \\alpha) \\cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT згідно з RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

Попередні налаштування узгоджені із середнім навантаженням Unix `uptime`:
`Ewma.one_minute()`, `Ewma.five_minute()`, `Ewma.fifteen_minute()`.
Перший виклик `update` задає початкове значення без змішування; `is_seeded()` і `reset()`
відкривають стан до початкового заповнення.

### `TimeDecayingEwma` (у стилі Dropwizard) {#timedecayingewma-dropwizard-style}

Для спостережень, що надходять із нерівномірною періодичністю — коефіцієнт згасання
враховує фактичний минулий час:

$$\\text{decay} = e^{-\\Delta t / \\tau}, \\quad S_t = S_{t-1} \\cdot \\text{decay} + x_t \\cdot (1 - \\text{decay})$$

Модуль містить власну апроксимацію `exp(-x)` (точність ~1e-6 для
x ∈ [0, 20]) — без залежності від математичного інтринсика.

### `RateMeter` — 1/5/15-хвилинна частота у стилі Dropwizard {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

Кількість подій за секунду в трьох вікнах — звична форма, яку кожен
дашборд Prometheus / Grafana / Datadog відображає одразу з коробки.

## Примітки щодо продуктивності {#performance-notes}

| Операція | Вартість (без конкуренції) | За наявності конкуренції |
|----------|-----------------------------|--------------------------|
| `Counter.inc()` | ~5 нс (одне атомарне додавання) | ~40 нс |
| `Gauge.set(v)` | ~5 нс | ~40 нс |
| `Histogram.observe(v)` | ~60 нс (11 кошиків за замовчуванням, лінійний перегляд кошиків + 2 атомарні операції) | ~150 нс |
| `family.with(&labels)` | O(entries) лінійний перегляд | так само |
| `prometheus.encode(&registry)` | пропорційна загальній кількості пар (сімейство × набір міток) | н/д — за знімком |

Навмисний лінійний перегляд під час пошуку міток у ~3 рази швидший
за гешування для типового сімейства з ≤ 50 записів; понад цю межу
співвідношення вартості змінюється, і стороні виклику варто переглянути схему міток. Висока
кардинальність майже завжди є помилкою проєктування, а не помилкою реєстру.

## Контроль кардинальності міток {#label-cardinality-control}

Сімейство зберігає до 4096 окремих наборів міток. Щойно таблиця заповнена, наявні часові ряди залишаються доступними. Розв'язання нового набору повертає інструмент, значення якого є локальними для дескриптора й не потрапляють до експорту. Обирайте мітки з обмеженою множиною значень, коли часовий ряд повинен залишатися видимим.

## Див. також {#see-also}

- [`stdlib/tracing`](/uk/docs/stdlib/tracing) — спани розподіленого трасування;
  доповнюють метрики (на кожну подію проти агрегованих значень).
- [`stdlib/sync`](/uk/docs/stdlib/sync) — `AtomicU64` / `AtomicF64`, що використовуються
  атомарним швидким шляхом.
- [`stdlib/time`](/uk/docs/stdlib/time) — `Duration`, що використовується методом експортера
  `shutdown(timeout)` і типом `RateMeter`.
