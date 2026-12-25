---
title: "core.metrics — Prometheus ve OTel uyumlu ölçümleme"
description: "Kilitsiz Counter / UpDownCounter / Gauge / Histogram ilkelleri, sınırlı kardinaliteli bir kayıt defteri, Prometheus metin biçimi (0.0.4) kodlayıcısı, takılabilir bir dışa aktarıcı protokolü ve Dropwizard tarzı EWMA sayaçları."
status: regression-only
locale: "tr"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/tr/docs/stdlib/metrics"
---

# `core.metrics` — metrik kayıt defteri {#core-metrics-metrics-registry}

Kayıt defteri sayaçları, göstergeleri (gauge) ve histogramları metrik adı ve etiket değerlerine göre gruplar. Prometheus kodlayıcısı bunların gözlemlerini bir metin tamponuna yazar. Skaler araçlar atomik işlemler kullanır. Histogram gözlemleri eşleşen her kümülatif kovayı, toplamı ve toplam sayıyı günceller.

## Modül yerleşimi {#module-layout}

| Alt modül | Amaç |
|-----------|---------|
| `core.metrics` (mod) | Birincil genel yüzeyin düz yeniden dışa aktarımları |
| `core.metrics.label` | `LabelSet`, `LabelValue` — aile etiketleriyle anahtarlanmış sıralı liste |
| `core.metrics.value` | `AtomicF64` — `AtomicU64` bit örüntüsü üzerinden IEEE-754 çift duyarlıklı |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` protokolü, `ExportResult` |
| `core.metrics.prometheus` | Metin biçimi 0.0.4 kodlayıcısı (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — düzleştirilmiş oran tahmincileri |

## Araç taksonomisi {#instrument-taxonomy}

| Araç | Anlam | Prometheus `# TYPE` | OTel aracı |
|------------|-----------|---------------------|-----------------|
| `Counter` | Monoton; `inc()`, `add(v)` (`v < 0.0` ise panik yapar; `NaN`/sonsuzu yoksayar), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Çift yönlü; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (`NaN`/sonsuzu yoksayar) | `gauge` | `UpDownCounter` |
| `Gauge` | İsteğe bağlı `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (`NaN`/sonsuzu yoksayar) | `gauge` | `ObservableGauge` |
| `Histogram` | Sabit kümülatif kova sınırları + toplam + sayı; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Tüm skaler araçlar `AtomicF64` (bit örüntüsü IEEE-754 çift duyarlıklı sayıyı temsil eden bir `AtomicU64` sarmalayıcısı) ile desteklenir. Histogram kova sayımları kova başına `AtomicU64` kullanır; toplam bir `AtomicF64`, toplam sayı ise bir `AtomicU64` değeridir. Tüm atomik işlemler `MemoryOrdering.Relaxed` kullanır — toplama (scrape) semantiği hafif okuma kaymalarına toleranslıdır.

## Kayıt {#registration}

Her metrik ailesini kaydetmek için bir yapılandırma kaydı (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig` veya `HistogramConfig`) kullanın. `labels`, etiket adlarını sırayla verir. Mevcut bir adı aynı `MetricKind` ile yeniden kaydetmek mevcut aileyi döndürür; farklı bir türle yeniden kaydetmek panik oluşturur. Etiket değerlerini aynı sırayla vererek `with` çağırın veya etiketsiz bir aile için `unlabeled()` kullanın. Döndürülen `Shared<Instrument>` paylaşılan aracın bir referansına sahiptir; bir değer kaydetmek için `get()` çağırın.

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

Ortaya çıkan metin şöyledir:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Aynı aileyi ve etiket değerlerini yeniden çözümlemek aynı aracı döndürür. Çözümlenmiş tutamacı saklamak, her gözlemde ailenin girdileri üzerinde tarama yapılmasını önler.

`LabelSet` ayrıca `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals` ve `clone` işlevlerini sağlar.

## Histogram kovaları {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 5 ms'den 10 s'ye kadar 11 üst sınır
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // oluşturma sırasında sıralanır ve yinelenenler ayıklanır
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

Varsayılan küme (`DEFAULT_BUCKETS`), Prometheus `client_golang` varsayılanıdır: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Her sonlu kova, üst sınırına eşit veya ondan küçük tüm gözlemleri içerir. `+Inf` kovası toplam gözlem sayısını içerir.

| Kova tarifi | Ne zaman kullanılır |
|---------------|-------------|
| `defaults()` | HTTP/RPC gecikmesi, birkaç milisaniyeden birkaç saniyeye yayılan herhangi bir olgu |
| `exponential(start, factor, count)` | Geniş dinamik aralık (kuyruk derinliği, dosya boyutları) |
| `linear(start, width, count)` | Dar tekdüze aralık (%0–100 hata oranı kovaları) |
| `custom(&bounds)` | SLO kova hizalaması (P95/P99 panoları için 0.2 / 0.5 / 1.0 / …) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()`, bir `List<Shared<MetricFamily>>` döndürür. Her aile için `family.get().snapshot_entries()` seriyi okur ve sahipli bir `List<MetricEntry>` döndürür. Her girdi, sıralı etiket değerlerini ve o okumada alınan gözlemi korur. Daha sonra yapılan kayıtlar o girdinin değerini değiştirmez. Her histogram sayacı ayrı okunur; bu nedenle eşzamanlı bir gözlem toplama işlemiyle çakışabilir.

## Prometheus metin biçimi {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` tam metni döndürür. `encode_into` ise sağlanan tamponun sonuna ekler. Kodlayıcı her kayıtlı adı birebir kullanır. Yardım metnindeki ters eğik çizgileri ve yeni satırları, ayrıca etiket değerlerindeki tırnak işaretlerini kaçış karakteriyle kodlar. UTF-8 karakterler korunur.

Histogramlar her üst sınır için kümülatif bir `_bucket` satırı, bir `+Inf` kovası, `_sum` ve `_count` üretir. Çift yönlü sayaçlar (`UpDownCounter`) Prometheus `gauge` türünü kullanır.

## Dışa aktarıcı protokolü {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

`core.metrics.prometheus` modülü metin kodlamasını sağlar. Sunucu uygulaması bu metni bir HTTP yanıtına yerleştirebilir. Diğer dışa aktarıcılar kendi aktarım katmanları için bu protokolü uygulayabilir.

## `core.metrics.ewma` — düzleştirilmiş oran tahmincileri {#core-metrics-ewma-smoothed-rate-estimators}

Tam bir histogram yerine sabit bellek gerektiren "yakın zamana ağırlık veren" nicelikler için üç katmanlı ilkel. Unix yük ortalamaları, TCP SRTT tahmincisi (RFC 6298 α = 0.125), yük dengeleyici yanıt süresi izleme ve depolama yazma büyütme (write-amplification) monitörleri tarafından kullanılır.

### Sabit-α `Ewma` {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // RFC 6298 uyarınca TCP SRTT
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)`, `alpha <= 0.0` değerini `0.001`'e ve `alpha > 1.0` değerini `1.0`'a sıkıştırır. Ön ayarlar `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`) ve `LOAD_AVG_15` (`0.9945`) kullanarak Unix `uptime` yük ortalamalarıyla hizalanır: `Ewma.one_minute()`, `Ewma.five_minute()` ve `Ewma.fifteen_minute()`. İlk `update` karıştırma yapmadan başlangıç değerini atar (seed); `is_seeded()` ve `reset()` bu başlangıç durumunu açığa çıkarır ve temizler.

### `TimeDecayingEwma` (Dropwizard tarzı) {#timedecayingewma-dropwizard-style}

Tekdüze olmayan aralıklarla gelen gözlemler için bozunma faktörü, `update(x, now)` çağrısına iletilen `Instant` zaman damgaları arasındaki gerçek geçen süreyi hesaba katar:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

`TimeDecayingEwma.new(tau: Duration)` veya `TimeDecayingEwma.one_minute()` ile oluşturun. Modül, harici bir matematik intrinsic'ine dayanmadan aralık indirgeme ve beşinci dereceden Taylor polinomu ($x \in [0, 20]$ için ~1e-6 doğruluğunda) kullanarak `exp(-x)` değerini dahili olarak hesaplar.

### `RateMeter` — Dropwizard 1/5/15 dakikalık oran {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter`, varsayılan 5 saniyelik tik (tick) periyoduyla 1, 5 ve 15 dakikalık pencerelerdeki saniye başına olay sayısını izler. `mark(n)`, `count()` değerini hemen günceller ve tik periyodu dolduğunda bir pencere tikini tetikler; ilk tik tamamlanmadan önce üç oran erişimcisi de `0.0` döndürür.

## Başarım notları {#performance-notes}

| İşlem | Maliyet profili | Eşzamanlılık davranışı |
|-----------|--------------|----------------------|
| `Counter.inc()` / `add(v)` | Tek `AtomicF64` CAS döngüsü (`MemoryOrdering.Relaxed`) | Kilitsiz; yalnızca eşzamanlı güncellemede yeniden dener |
| `Gauge.set(v)` | Tek `AtomicU64` saklama (`MemoryOrdering.Relaxed`) | Beklemesiz (wait-free) |
| `Histogram.observe(v)` | Kova sınırları üzerinde doğrusal tarama + eşleşen kova başına `AtomicU64` ekleme + sayı ve toplam atomikleri | Kilitsiz; gözlem yolunda mutex yok |
| `family.with(&labels)` | Seriler üzerinde `O(entries)` doğrusal tarama | Ailenin `Mutex` kilidini alır |
| `encode(&registry)` | Toplam `(family × label-set)` girdi sayısıyla orantılı | Biçimlendirmeden önce aile listesinin ve seri girdilerinin anlık görüntüsünü alır |

Etiket aramasındaki kasıtlı doğrusal tarama, tipik düşük kardinaliteli metrik aileleri (birkaç düzine etiket kümesi) için karma (hashing) ek yükünden kaçınır. Sıcak yollarda her olayda `with` çağırmak yerine çözümlenmiş `Shared<Instrument>` tutamacını önbelleğe alın ve etiket kardinalitesini sınırlı tutun.

## Etiket kardinalitesi kontrolü {#label-cardinality-control}

Her aile `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 farklı etiket kümesi) sınırını uygular. Tablo dolduğunda mevcut seriler kullanılabilir kalır. Yeni bir etiket kümesini çözümlemek, değerleri tutamaca yerel kalan ve dışa aktarımdan hariç tutulan bağlantısız bir araç döndürür. Bir serinin görünür kalması gerektiğinde sınırlı bir değer kümesine sahip etiketler seçin.

## Ayrıca bakınız {#see-also}

- [`stdlib/tracing`](/tr/docs/stdlib/tracing) — dağıtık izleme aralıkları (spans); metriklere tamamlayıcıdır (toplama karşı olay başına).
- [`stdlib/sync`](/tr/docs/stdlib/sync) — atomik hızlı yol tarafından kullanılan `AtomicU64` ve `MemoryOrdering`.
- [`stdlib/time`](/tr/docs/stdlib/time) — dışa aktarıcı `shutdown(timeout)` ve `core.metrics.ewma` tarafından kullanılan `Duration` ve `Instant`.
