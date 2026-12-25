---
title: "core.metrics — instrumentacja zgodna z Prometheus i OTel"
description: "Nieblokujące prymitywy Counter / UpDownCounter / Gauge / Histogram, rejestr o ograniczonej kardynalności, koder formatu tekstowego Prometheus (0.0.4), protokół eksportera typu plug-in oraz mierniki EWMA w stylu Dropwizard."
status: regression-only
locale: "pl"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/pl/docs/stdlib/metrics"
---

# `core.metrics` — rejestr metryk {#core-metrics-metrics-registry}

Rejestr grupuje liczniki, wskaźniki i histogramy według nazwy metryki oraz wartości etykiet. Koder Prometheus zapisuje ich obserwacje do bufora tekstowego. Instrumenty skalarne używają operacji atomowych. Obserwacje histogramu aktualizują każdy pasujący przedział skumulowany (bucket), sumę oraz łączną liczbę.

## Układ modułów {#module-layout}

| Podmoduł | Przeznaczenie |
|-----------|---------|
| `core.metrics` (mod) | Płaskie reeksporty głównej powierzchni publicznej |
| `core.metrics.label` | `LabelSet`, `LabelValue` — uporządkowana lista indeksowana etykietami rodziny |
| `core.metrics.value` | `AtomicF64` — liczba zmiennoprzecinkowa podwójnej precyzji IEEE-754 przez wzorzec bitowy `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protokół `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Koder formatu tekstowego 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — wygładzone estymatory tempa |

## Taksonomia instrumentów {#instrument-taxonomy}

| Instrument | Semantyka | `# TYPE` w Prometheus | Instrument OTel |
|------------|-----------|---------------------|-----------------|
| `Counter` | Monotoniczny; `inc()`, `add(v)` (panikuje, jeśli `v < 0.0`; ignoruje `NaN`/nieskończoność), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Dwukierunkowy; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignoruje `NaN`/nieskończoność) | `gauge` | `UpDownCounter` |
| `Gauge` | Dowolny: `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignoruje `NaN`/nieskończoność) | `gauge` | `ObservableGauge` |
| `Histogram` | Stałe skumulowane granice przedziałów + suma + liczba; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Wszystkie instrumenty skalarne opierają się na `AtomicF64` (opakowującym `AtomicU64`, którego wzorzec bitowy reprezentuje liczbę podwójnej precyzji IEEE-754). Liczniki przedziałów histogramu wykorzystują osobny `AtomicU64` dla każdego przedziału; suma to `AtomicF64`, a łączna liczba to `AtomicU64`. Wszystkie operacje atomowe używają `MemoryOrdering.Relaxed` — semantyka zbierania metryk (scrape) toleruje niewielkie rozbieżności odczytu.

## Rejestracja {#registration}

Użyj rekordu konfiguracyjnego (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig` lub `HistogramConfig`), aby zarejestrować każdą rodzinę metryk. Pole `labels` podaje nazwy etykiet w ustalonej kolejności. Ponowna rejestracja istniejącej nazwy z tym samym `MetricKind` zwraca istniejącą rodzinę; ponowna rejestracja z innym rodzajem powoduje panikę. Wywołaj `with` z wartościami etykiet w tej samej kolejności albo `unlabeled()` dla rodziny bez etykiet. Zwrócony `Shared<Instrument>` jest współwłaścicielem referencji do współdzielonego instrumentu; wywołaj `get()`, aby zapisać wartość.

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

Wynikowy tekst ma postać

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Ponowne rozwiązanie tej samej rodziny i tych samych wartości etykiet zwraca ten sam instrument. Zachowanie rozwiązanego uchwytu pozwala uniknąć przeglądania wpisów rodziny przy każdej obserwacji.

`LabelSet` udostępnia również `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals` i `clone`.

## Przedziały histogramu {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 górnych granic od 5 ms do 10 s
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // sortowane i deduplikowane podczas konstrukcji
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

Domyślny zestaw (`DEFAULT_BUCKETS`) odpowiada domyślnemu zestawowi Prometheus `client_golang`: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Każdy skończony przedział obejmuje wszystkie obserwacje mniejsze lub równe jego górnej granicy. Przedział `+Inf` zawiera łączną liczbę obserwacji.

| Receptura przedziałów | Kiedy używać |
|---------------|-------------|
| `defaults()` | Opóźnienia HTTP/RPC, każde zjawisko rozciągające się od kilku milisekund do kilku sekund |
| `exponential(start, factor, count)` | Szeroki zakres dynamiczny (głębokość kolejki, rozmiary plików) |
| `linear(start, width, count)` | Wąski jednorodny zakres (przedziały stopy błędów 0–100%) |
| `custom(&bounds)` | Dopasowanie przedziałów SLO (0.2 / 0.5 / 1.0 / … dla dashboardów P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` zwraca `List<Shared<MetricFamily>>`. Dla każdej rodziny `family.get().snapshot_entries()` odczytuje serie i zwraca posiadaną listę `List<MetricEntry>`. Każdy wpis zachowuje uporządkowane wartości etykiet oraz obserwację pobraną w momencie tego odczytu. Późniejsze zapisy pozostawiają wartość tego wpisu bez zmian. Każdy licznik histogramu jest odczytywany osobno, więc współbieżna obserwacja może nałożyć się na odczyt (scrape).

## Format tekstowy Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` zwraca kompletny tekst. `encode_into` dopisuje go do dostarczonego bufora. Koder używa każdej zarejestrowanej nazwy dosłownie. Eskapuje ukośniki wsteczne i znaki nowej linii w tekście pomocy, a także cudzysłowy w wartościach etykiet. Znaki UTF-8 są zachowywane.

Histogramy emitują skumulowany wiersz `_bucket` dla każdej górnej granicy, przedział `+Inf`, `_sum` oraz `_count`. Liczniki dwukierunkowe (`UpDownCounter`) używają typu `gauge` w Prometheusie.

## Protokół eksportera {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

Moduł `core.metrics.prometheus` dostarcza kodowanie tekstowe. Aplikacja serwerowa może umieścić ten tekst w odpowiedzi HTTP. Inne eksportery mogą zaimplementować ten protokół dla własnego transportu.

## `core.metrics.ewma` — wygładzone estymatory tempa {#core-metrics-ewma-smoothed-rate-estimators}

Trzy warstwowe prymitywy dla wielkości „z przewagą najnowszych obserwacji”, wymagających stałej pamięci zamiast pełnego histogramu. Stosowane przez uniksowe średnie obciążenia (load averages), estymator TCP SRTT (RFC 6298 α = 0.125), śledzenie czasu odpowiedzi w balancerach obciążenia oraz monitory wzmocnienia zapisu w pamięci masowej.

### `Ewma` ze stałym α {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT wg RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` przycina `alpha <= 0.0` do `0.001` oraz `alpha > 1.0` do `1.0`. Presety odpowiadają uniksowym średnim obciążenia z `uptime`, używając `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`) oraz `LOAD_AVG_15` (`0.9945`): `Ewma.one_minute()`, `Ewma.five_minute()` i `Ewma.fifteen_minute()`. Pierwsze wywołanie `update` zasiewa wartość początkową bez mieszania; `is_seeded()` i `reset()` udostępniają oraz czyszczą stan zasiania.

### `TimeDecayingEwma` (w stylu Dropwizard) {#timedecayingewma-dropwizard-style}

Dla obserwacji nadchodzących w nieregularnym rytmie współczynnik zaniku uwzględnia rzeczywisty czas, jaki upłynął między znacznikami czasu `Instant` przekazanymi do `update(x, now)`:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Konstruuj za pomocą `TimeDecayingEwma.new(tau: Duration)` lub `TimeDecayingEwma.one_minute()`. Moduł oblicza `exp(-x)` wewnętrznie, stosując redukcję zakresu i wielomian Taylora piątego stopnia (dokładność do ~1e-6 dla $x \in [0, 20]$) bez polegania na zewnętrznej instrukcji matematycznej (intrinsic).

### `RateMeter` — tempo 1/5/15-minutowe w stylu Dropwizard {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` śledzi liczbę zdarzeń na sekundę w oknach 1-, 5- i 15-minutowych z domyślnym 5-sekundowym okresem tyknięcia (tick). `mark(n)` natychmiast aktualizuje `count()` i wyzwala tyknięcie okna po upływie okresu tyknięcia; przed zakończeniem pierwszego tyknięcia trzy akcesory tempa zwracają `0.0`.

## Uwagi wydajnościowe {#performance-notes}

| Operacja | Profil kosztu | Zachowanie przy współbieżności |
|-----------|--------------|----------------------|
| `Counter.inc()` / `add(v)` | Pojedyncza pętla CAS `AtomicF64` (`MemoryOrdering.Relaxed`) | Nieblokująca (lock-free); ponawia próbę tylko przy współbieżnej aktualizacji |
| `Gauge.set(v)` | Pojedynczy zapis `AtomicU64` (`MemoryOrdering.Relaxed`) | Bezczekaniowa (wait-free) |
| `Histogram.observe(v)` | Przegląd liniowy granic przedziałów + `AtomicU64` add dla pasującego przedziału + operacje atomowe na sumie i liczbie | Nieblokująca (lock-free); brak muteksu na ścieżce obserwacji |
| `family.with(&labels)` | Przegląd liniowy `O(entries)` po seriach | Zajmuje `Mutex` rodziny |
| `encode(&registry)` | Proporcjonalny do łącznej liczby wpisów `(family × label-set)` | Wykonuje migawkę listy rodzin oraz wpisów serii przed formatowaniem |

Celowy przegląd liniowy przy wyszukiwaniu etykiet unika narzutu haszowania dla typowych rodzin metryk o niskiej kardynalności (kilkadziesiąt zestawów etykiet). Na gorących ścieżkach buforuj rozwiązany uchwyt `Shared<Instrument>` zamiast wywoływać `with` przy każdym zdarzeniu oraz utrzymuj ograniczoną kardynalność etykiet.

## Kontrola kardynalności etykiet {#label-cardinality-control}

Każda rodzina wymusza limit `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 odrębnych zestawów etykiet). Po zapełnieniu tablicy istniejące serie pozostają dostępne. Rozwiązanie nowego zestawu etykiet zwraca niepowiązany instrument, którego wartości pozostają lokalne dla uchwytu i są pomijane podczas eksportu. Wybieraj etykiety o ograniczonym zbiorze wartości zawsze, gdy seria musi pozostać widoczna.

## Zobacz też {#see-also}

- [`stdlib/tracing`](/pl/docs/stdlib/tracing) — odcinki (spans) śledzenia rozproszonego; uzupełniające wobec metryk (na zdarzenie vs na agregat).
- [`stdlib/sync`](/pl/docs/stdlib/sync) — `AtomicU64` oraz `MemoryOrdering` używane przez atomową szybką ścieżkę.
- [`stdlib/time`](/pl/docs/stdlib/time) — `Duration` oraz `Instant` używane przez `shutdown(timeout)` eksportera oraz `core.metrics.ewma`.
