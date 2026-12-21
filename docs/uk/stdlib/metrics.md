---
title: "core.metrics — інструментування, сумісне з Prometheus та OTel"
description: "Неблокуючі примітиви Counter / UpDownCounter / Gauge / Histogram, реєстр з обмеженою кардинальністю, кодувальник текстового формату Prometheus (0.0.4), підключуваний протокол експортера та вимірювачі EWMA у стилі Dropwizard."
status: regression-only
locale: "uk"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/uk/docs/stdlib/metrics"
---

# `core.metrics` — реєстр метрик {#core-metrics-metrics-registry}

Реєстр групує лічильники, датчики та гістограми за іменем метрики й значеннями міток. Кодувальник Prometheus записує їхні спостереження у текстовий буфер. Скалярні інструменти використовують атомарні операції. Спостереження гістограми оновлюють кожен відповідний кумулятивний бакет, суму та загальну кількість.

## Структура модулів {#module-layout}

| Підмодуль | Призначення |
|-----------|-------------|
| `core.metrics` (mod) | Плаский реекспорт основної публічної поверхні |
| `core.metrics.label` | `LabelSet`, `LabelValue` — упорядкований список із ключами за мітками сімейства |
| `core.metrics.value` | `AtomicF64` — число IEEE-754 double через бітове подання `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Протокол `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Кодувальник текстового формату 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — згладжені оцінки швидкості |

## Таксономія інструментів {#instrument-taxonomy}

| Інструмент | Семантика | Prometheus `# TYPE` | Інструмент OTel |
|------------|-----------|---------------------|-----------------|
| `Counter` | Монотонний; `inc()`, `add(v)` (панікує при `v < 0.0`; ігнорує `NaN`/нескінченність), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Двонапрямний; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ігнорує `NaN`/нескінченність) | `gauge` | `UpDownCounter` |
| `Gauge` | Довільні `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ігнорує `NaN`/нескінченність) | `gauge` | `ObservableGauge` |
| `Histogram` | Фіксовані кумулятивні межі бакетів + сума + лічильник; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Усі скалярні інструменти спираються на `AtomicF64` (обгортку над `AtomicU64`, чий бітовий шаблон представляє число IEEE-754 double). Лічильники бакетів гістограми використовують по-бакетні `AtomicU64`; сума — `AtomicF64`, а загальна кількість — `AtomicU64`. Усі атомарні операції використовують `MemoryOrdering.Relaxed` — семантика збирання метрик (scrape) допускає незначний перекіс під час читання.

## Реєстрація {#registration}

Використовуйте запис конфігурації (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig` або `HistogramConfig`) для реєстрації кожного сімейства метрик. `labels` задає імена міток за порядком. Повторна реєстрація наявного імені з тим самим `MetricKind` повертає наявне сімейство; реєстрація з іншим типом спричиняє паніку. Викликайте `with` зі значеннями міток у тому самому порядку або `unlabeled()` для сімейства без міток. Повернутий `Shared<Instrument>` володіє посиланням на спільний інструмент; викличте `get()`, щоб записати значення.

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

Результуючий текст має такий вигляд:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Повторне розв’язання того самого сімейства й тих самих значень міток повертає той самий інструмент. Збереження розв’язаного дескриптора позбавляє від проходу по записах сімейства під час кожного спостереження.

`LabelSet` також надає `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals` і `clone`.

## Бакети гістограми {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 верхніх меж від 5 мс до 10 с
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // сортуються та дедуплікуються під час створення
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

Набір за замовчуванням (`DEFAULT_BUCKETS`) відповідає стандарту Prometheus `client_golang`: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Кожен скінченний бакет охоплює всі спостереження, менші або рівні його верхній межі. Бакет `+Inf` містить загальну кількість спостережень.

| Схема бакетів | Коли використовувати |
|---------------|----------------------|
| `defaults()` | Затримка HTTP/RPC, будь-які явища масштабу від кількох мілісекунд до кількох секунд |
| `exponential(start, factor, count)` | Широкий динамічний діапазон (глибина черги, розміри файлів) |
| `linear(start, width, count)` | Вузький рівномірний діапазон (бакети частки помилок 0–100%) |
| `custom(&bounds)` | Вирівнювання під бакети SLO (0.2 / 0.5 / 1.0 / … для дашбордів P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` повертає `List<Shared<MetricFamily>>`. Для кожного сімейства `family.get().snapshot_entries()` зчитує часові ряди й повертає власний `List<MetricEntry>`. Кожен запис зберігає впорядковані значення міток і спостереження, зняте в момент читання. Подальший запис не змінює значення цього запису. Кожен лічильник гістограми зчитується окремо, тож конкурентне спостереження може перекритися зі збиранням метрик.

## Текстовий формат Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` повертає повний текст. `encode_into` дописує його у переданий буфер. Кодувальник використовує кожне зареєстроване ім’я дослівно. Він екранує зворотні слеші та переноси рядків у тексті довідки, а також екранує лапки у значеннях міток. Символи UTF-8 зберігаються.

Гістограми виводять кумулятивний рядок `_bucket` для кожної верхньої межі, бакет `+Inf`, `_sum` та `_count`. Двонапрямні лічильники (`UpDownCounter`) використовують тип Prometheus `gauge`.

## Протокол експортера {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

Модуль `core.metrics.prometheus` забезпечує текстове кодування. Серверний застосунок може помістити цей текст у HTTP-відповідь. Інші експортери можуть реалізувати цей протокол для свого транспорту.

## `core.metrics.ewma` — згладжені оцінки швидкості {#core-metrics-ewma-smoothed-rate-estimators}

Три рівневі примітиви для величин з акцентом на недавніх подіях, яким потрібна константна пам’ять замість повної гістограми. Використовуються в load average Unix, оцінці TCP SRTT (RFC 6298 α = 0.125), відстеженні часу відгуку балансувальників навантаження та моніторах підсилення запису сховищ.

### `Ewma` із фіксованим α {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT per RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` обмежує `alpha <= 0.0` значенням `0.001`, а `alpha > 1.0` — значенням `1.0`. Передналаштування відповідають load average команди `uptime` у Unix із константами `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`) і `LOAD_AVG_15` (`0.9945`): `Ewma.one_minute()`, `Ewma.five_minute()` та `Ewma.fifteen_minute()`. Перший виклик `update` ініціалізує початкове значення без змішування; `is_seeded()` і `reset()` перевіряють та скидають стан ініціалізації.

### `TimeDecayingEwma` (у стилі Dropwizard) {#timedecayingewma-dropwizard-style}

Для спостережень, що надходять із нерівномірними інтервалами, коефіцієнт згасання враховує фактично минулий час між мітками `Instant`, переданими в `update(x, now)`:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Створюється за допомогою `TimeDecayingEwma.new(tau: Duration)` або `TimeDecayingEwma.one_minute()`. Модуль обчислює `exp(-x)` внутрішньо через редукцію діапазону та поліном Тейлора п’ятого степеня (точність ~1e-6 для $x \in [0, 20]$) без залежності від зовнішнього математичного інтринсика.

### `RateMeter` — інтенсивність за 1/5/15 хвилин (Dropwizard) {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` відстежує події за секунду у вікнах 1, 5 і 15 хвилин із періодом тіка за замовчуванням 5 секунд. `mark(n)` негайно оновлює `count()` і запускає тік вікна після завершення періоду тіка; до завершення першого тіка три методи читання інтенсивності повертають `0.0`.

## Нотатки про продуктивність {#performance-notes}

| Операція | Профіль витрат | Поведінка за конкурентності |
|----------|----------------|-----------------------------|
| `Counter.inc()` / `add(v)` | Один цикл CAS над `AtomicF64` (`MemoryOrdering.Relaxed`) | Неблокуюча; повтор лише за одночасного оновлення |
| `Gauge.set(v)` | Один запис `AtomicU64` (`MemoryOrdering.Relaxed`) | Без очікування (wait-free) |
| `Histogram.observe(v)` | Лінійний прохід по межах бакетів + додавання `AtomicU64` для кожного відповідного бакета + атоміки лічильника та суми | Неблокуюча; без м’ютекса на шляху спостереження |
| `family.with(&labels)` | Лінійний прохід `O(entries)` по рядах | Захоплює `Mutex` сімейства |
| `encode(&registry)` | Пропорційно загальній кількості записів `(family × label-set)` | Робить знімок списку сімейств і записів перед форматуванням |

Навмисний лінійний прохід під час пошуку міток дає змогу уникнути накладних витрат хешування для типових сімейств метрик із низькою кардинальністю (кілька десятків наборів міток). Кешуйте розв’язаний дескриптор `Shared<Instrument>` на гарячих шляхах замість виклику `with` на кожну подію та тримайте кардинальність міток обмеженою.

## Контроль кардинальності міток {#label-cardinality-control}

Кожне сімейство застосовує обмеження `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 різних наборів міток). Щойно таблиця заповнюється, наявні ряди залишаються доступними. Розв’язання нового набору міток повертає незв’язаний інструмент, значення якого локальні для цього дескриптора й не потрапляють до експорту. Обирайте мітки з обмеженою множиною значень, коли ряд має залишатися видимим.

## Див. також {#see-also}

- [`stdlib/tracing`](/uk/docs/stdlib/tracing) — спани розподіленого трасування; доповнюють метрики (облік по подіях проти агрегування).
- [`stdlib/sync`](/uk/docs/stdlib/sync) — `AtomicU64` і `MemoryOrdering`, що використовуються на швидкому атомарному шляху.
- [`stdlib/time`](/uk/docs/stdlib/time) — `Duration` та `Instant`, що використовуються в `shutdown(timeout)` експортера й у `core.metrics.ewma`.
