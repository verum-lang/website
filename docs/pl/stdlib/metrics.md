---
sidebar_position: 45
title: "core.metrics — instrumentacja zgodna z Prometheus i OTel"
description: "Nieblokujące prymitywy Counter, UpDownCounter, Gauge i Histogram, migawki Registry o ograniczonej kardynalności, AtomicF64, kodowanie formatu tekstowego Prometheus (0.0.4), protokół eksportera typu plug-in MetricsExporter oraz mierniki tempa EWMA w stylu Dropwizard."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą we wszystkich 8 podmodułach: core.metrics.ewma ma status stable, natomiast instrument, prometheus, histogram, value, label, registry i exporter mają pokrycie partial; parytet natywnego AOT wymaga osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/pl/docs/stdlib/metrics"
---

# `core.metrics` — rejestr metryk {#core-metrics-metrics-registry}

**Warstwa:** Pierścień 3 (`runtime`) · **Montowanie:** `mount core.metrics.*;` (oraz `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` dla wyspecjalizowanych prymitywów)

`core.metrics` zapewnia nieblokującą instrumentację zagregowaną zgodną z
OpenTelemetry i natywną dla Prometheus. `Registry` grupuje instrumenty skalarne
(`Counter`, `UpDownCounter`, `Gauge`) oraz skumulowane rozkłady `Histogram`
w nazwane rodziny indeksowane uporządkowanymi krotkami `LabelSet`, egzekwuje
limit kardynalności na rodzinę (`MAX_LABEL_CARDINALITY_PER_FAMILY`) i renderuje
migawki za pomocą tekstowego kodera Prometheus 0.0.4 lub własnych implementacji
`MetricsExporter`.

Wybierz `core.metrics` dla zagregowanych liczników, wskaźników, histogramów
opóźnień oraz wykładniczo ważonych średnich kroczących. Wybierz
[`core.tracing`](./tracing.md) dla rozproszonych odcinków (spans) na poziomie
pojedynczego żądania oraz propagacji W3C Trace Context.

## Szybki start {#quick-start}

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

Zakodowane wyjście:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Wybór instrumentu metryk {#choosing-a-metric-instrument}

| Potrzeba | Prymityw | Semantyka |
| --- | --- | --- |
| Sumy monotoniczne (obsłużone żądania, wysłane bajty, błędy) | `Counter` | Niemalejące `AtomicF64` (`inc`, `add`); panikuje przy ujemnych przyrostach |
| Wartości korygowane względnymi przyrostami i ubytkami (żądania w toku, aktywne połączenia) | `UpDownCounter` | Dwukierunkowe `AtomicF64` (`inc`, `dec`, `add`, `sub`); eksportowane jako `gauge` w Prometheus |
| Chwilowe pomiary punktowe (głębokość kolejki, bajty pamięci, temperatura) | `Gauge` | Dowolne `set` oraz korekty względne (`inc`, `dec`, `add`, `sub`) |
| Rozkłady opóźnień, rozmiarów ładunku i kwantyli | `Histogram` | Nieblokujące, skumulowane `HistogramBuckets` (`DEFAULT_BUCKETS`), łączna liczba i suma |
| Wykładniczo ważone średnie kroczące i tempa przepustowości | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Estymatory obciążenia i tempa napływu 1/5/15-minutowe w stylu Dropwizard |
| Rozproszone odcinki (spans) na poziomie pojedynczego żądania oraz propagacja W3C Trace Context | [`core.tracing`](./tracing.md) | Przyczynowe drzewa odcinków oraz wstrzykiwanie/ekstrakcja nagłówka `traceparent` |

## Układ modułów {#module-layout}

`mount core.metrics.*;` re-eksportuje `LabelSet`, `LabelValue`, `Counter`,
`UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`,
`Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`,
`HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`,
`MetricsExporter`, `ExportResult`, `encode` oraz `encode_into`.

| Podmoduł | Powierzchnia publiczna |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — uporządkowane według wstawiania wartości etykiet na serię czasową |
| `core.metrics.value` | `AtomicF64` — nieblokująca liczba zmiennoprzecinkowa podwójnej precyzji IEEE-754 nad wzorcami bitowymi `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protokół `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Tekstowy format ekspozycji Prometheus 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Taksonomia instrumentów {#instrument-taxonomy}

| Instrument | Metody | Semantyka | Prometheus `# TYPE` | Instrument OTel |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Monotoniczny; panikuje, jeśli `v < 0.0`; po cichu odrzuca wartości `NaN` i nieskończone | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Dwukierunkowy; po cichu odrzuca wartości `NaN` i nieskończone | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Dowolna wartość; po cichu odrzuca wartości `NaN` i nieskończone | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Skumulowane liczniki `AtomicU64` na przedział, łączna liczba `AtomicU64`, suma `AtomicF64` | `histogram` | `Histogram` |

Wszystkie instrumenty skalarne (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`, `MetricFamily`, `Registry` oraz wszystkie cztery uchwyty rejestracji implementują `Send` i `Sync` (ponadto `Default` i `Debug` dla instrumentów skalarnych, `Default` dla `Registry` oraz `Debug` dla `AtomicF64` i `Histogram`). Wszystkie instrumenty skalarne przechowują wartości w `AtomicF64` przy użyciu
`MemoryOrdering.Relaxed`. Aktualizacje przedziałów histogramu również używają
`MemoryOrdering.Relaxed`, dzięki czemu obserwacje pozostają nieblokujące;
równoczesne odczyty (scrapes) mogą zaobserwować niewielkie rozbieżności między
przedziałami, liczbą i sumą. W przeciwieństwie do instrumentów skalarnych,
`Histogram.observe` nie filtruje wartości `NaN` ani nieskończonych.

### Przykład `Gauge` i `UpDownCounter` {#gauge-and-updowncounter-example}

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

### `Histogram`, `HistogramBuckets` i `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Typ | API | Uwagi |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` sortuje rosnąco i usuwa duplikaty; `DEFAULT_BUCKETS` ma 11 granic (`0.005` do `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Inkrementuje każdy przedział spełniający `value <= bound` oraz `count` i `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Posiadana migawka tylko do odczytu (`core.metrics.histogram.HistogramSnapshot`) |

| Schemat przedziałów | Najlepszy dla |
| --- | --- |
| `HistogramBuckets.defaults()` | Opóźnienia HTTP/RPC w zakresie od milisekund do sekund |
| `HistogramBuckets.exponential(start, factor, count)` | Szerokie zakresy dynamiczne, takie jak rozmiary ładunków lub głębokości kolejek |
| `HistogramBuckets.linear(start, width, count)` | Jednorodne zakresy, takie jak wartości procentowe |
| `HistogramBuckets.custom(&bounds)` | Jawne progi SLO dla alertów P95/P99 |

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

## Rejestracja, `LabelSet` i migawki (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Rejestracja i uchwyty {#registration-and-handles}

Rejestruj rodziny za pomocą `registry.counter(CounterConfig)`,
`registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)`
oraz `registry.histogram(HistogramConfig)`. Ponowna rejestracja istniejącej
nazwy metryki zwraca istniejącą rodzinę, gdy `MetricKind`, uporządkowane
`label_names` oraz (w przypadku histogramów) granice `HistogramBuckets` są
zgodne; jakakolwiek niezgodność rodzaju, schematu etykiet lub granic
przedziałów wywołuje panikę.

Każda rejestracja zwraca uchwyt (`CounterHandle`, `UpDownCounterHandle`,
`GaugeHandle`, `HistogramHandle`) z metodami `.with(&[&Text]) -> Shared<Instrument>`
oraz `.unlabeled() -> Shared<Instrument>`. Obie sprawdzają, czy liczba
przekazanych wartości etykiet odpowiada zadeklarowanemu `label_names.len()`
rodziny przed zapisaniem lub rozwiązaniem serii (wywołując panikę w razie
brakujących lub nadmiarowych wartości). Rozwiązanie tych samych wartości
etykiet zwraca ten sam współdzielony instrument; buforuj uchwyt
`Shared<Instrument>` na gorących ścieżkach, aby uniknąć powtarzania
liniowego skanowania chronionego muteksem.

### API `LabelSet` (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet` przechowuje uporządkowane wartości `List<LabelValue>` (zgodne z
kolejnością `label_names` rodziny) i implementuje `PartialEq`, `Eq`, `Clone`,
`Default` oraz `Debug`: `LabelSet.new()`,
`LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`,
`push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`,
`len(&self) -> Int`, `is_empty(&self) -> Bool`,
`equals(&self, other: &LabelSet) -> Bool` (zależne od kolejności) oraz
`clone(&self) -> LabelSet`.

`MetricKind` implementuje `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` i `Debug`. `HistogramBuckets` implementuje `PartialEq`, `Eq`, `Clone`, `Default` i `Debug`, a `HistogramSnapshot` implementuje `PartialEq`, `Eq`, `Clone` i `Debug`.

### `Registry.snapshot()` i `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` udostępnia `name(&self) -> &Text`, `help(&self) -> &Text`,
`kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`,
`buckets(&self) -> &HistogramBuckets` oraz
`snapshot_entries(&self) -> List<MetricEntry>`.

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

## Format tekstowy Prometheus i `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Ekspozycja Prometheus (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` alokuje bufor i koduje wszystkie
zarejestrowane rodziny; `encode_into(registry: &Registry, out: &mut Text)`
dopisuje bezpośrednio do bufora dostarczonego przez wywołującego. Liczba
wartości etykiet jest weryfikowana względem `label_names` rodziny zamiast
cichego obcinania. Ciągi
pomocy (`help`) poprzedzają znakiem ucieczki `\` i `\n`; wartości etykiet
zabezpieczają `\`, `\n` oraz `"`. Znaki UTF-8 przechodzą dosłownie.
Histogramy emitują skumulowane wiersze `<name>_bucket{...,le="..."}`,
przedział `+Inf`, `<name>_sum` oraz `<name>_count`.

### Własne eksportery (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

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

`ExportResult` ma dwa warianty — `Success` i `Failure(Text)` — oraz implementuje `PartialEq`, `Eq`, `Clone`, `Display` i `Debug`.

## Nieblokujący `AtomicF64` (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` przechowuje wartość `Float` w standardzie IEEE-754 jako wzorzec
bitowy `UInt64` wewnątrz `AtomicU64`, zapewniając nieblokujące atomowe
operacje zmiennoprzecinkowe na wszystkich platformach docelowych:

| Metoda | Sygnatura | Zachowanie |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Koduje początkowy wzorzec bitowy liczby zmiennoprzecinkowej |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Atomowy odczyt bitów zdekodowany do `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Bezoczekiwaniowy (wait-free) atomowy zapis bitów |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Pętla ponowień CAS; zwraca poprzednią wartość `Float` |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Równoważne `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Wygładzone estymatory tempa (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Trzy estymatory o stałym zużyciu pamięci do średnich ważonych najnowszymi
obserwacjami i pomiaru tempa zdarzeń:

| Eksport | API | Semantyka |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Uniksowe stałe zaniku dla 1-, 5- i 15-minutowych okien przy 5-sekundowym okresie próbkowania |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Wygładzanie ze stałym $\alpha$: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Ogranicza $\alpha \le 0$ do `0.001` oraz $\alpha > 1$ do `1.0`. Pierwsze wywołanie `update` ustawia ziarno bezpośrednio bez mieszania. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Zanik według czasu zegarowego: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Oblicza $e^{-x}$ wewnętrznie przez redukcję zakresu i wielomian Taylora piątego stopnia (dokładność ~1e-6 na $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Zdarzenia/sekundę w stylu Dropwizard w oknach 1-, 5- i 15-minutowych z 5-sekundowym okresem tyknięcia. `count()` aktualizuje się natychmiast; akcesory tempa zwracają `0.0` aż do upływu pierwszego 5-sekundowego tyknięcia. |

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

## Wydajność i kontrola kardynalności etykiet {#performance-and-label-cardinality-control}

| Operacja | Profil kosztu | Zachowanie współbieżne |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Pojedyncza pętla CAS `AtomicF64` (`MemoryOrdering.Relaxed`) | Nieblokująca; ponawia tylko przy równoczesnych zapisach |
| `Gauge.set(v)` | Pojedynczy zapis `AtomicU64` (`MemoryOrdering.Relaxed`) | Bezoczekiwaniowa (wait-free) |
| `Histogram.observe(v)` | Liniowe przejście po granicach przedziałów + atomowe `AtomicU64` na przedział oraz licznik/suma | Nieblokująca; brak muteksu podczas obserwacji |
| `family.with(&labels)` | Liniowe przeszukanie serii `O(entries)` | Pozyskuje `Mutex` rodziny |
| `encode(&registry)` | Proporcjonalne do łącznej liczby serii we wszystkich rodzinach | Tworzy migawkę listy rodzin i serii przed formatowaniem |

Każda rodzina `MetricFamily` ogranicza przechowywane serie do
`MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` różnych zestawów etykiet). Po
zapełnieniu istniejące serie pozostają aktywne, natomiast rozwiązanie nowego
zestawu etykiet zwraca niepodłączony `Shared<Instrument>`, którego przyrosty
pozostają lokalne dla tego uchwytu i są pomijane w migawkach oraz eksporcie —
co zapobiega nieograniczonemu wzrostowi pamięci od etykiet kontrolowanych
przez klientów bez wywoływania paniki na ścieżce żądania.

## Status {#status}

| Podmoduł | Status | Zestaw testów zgodności |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## Zobacz także {#see-also}

- [`core.tracing`](./tracing.md) — odcinki rozproszonego śledzenia; uzupełnienie metryk zagregowanych.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex` oraz `MemoryOrdering` wspierające atomową szybką ścieżkę.
- [`core.time`](./time.md) — `Duration` i `Instant` używane przez `shutdown(timeout)` eksportera oraz `core.metrics.ewma`.
