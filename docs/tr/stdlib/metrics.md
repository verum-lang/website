---
sidebar_position: 45
title: "core.metrics — Prometheus ve OTel uyumlu ölçümleme"
description: "Kilitsiz Counter, UpDownCounter, Gauge ve Histogram ilkelleri, sınırlı kardinaliteli Registry anlık görüntüleri, AtomicF64, Prometheus metin biçimi (0.0.4) kodlaması, takılabilir MetricsExporter protokolü ve Dropwizard tarzı EWMA hız ölçerleri."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri 8 alt modülün tamamında geçer: core.metrics.ewma stable durumundadır; instrument, prometheus, histogram, value, label, registry ve exporter ise partial kapsama sahiptir; yerel AOT eşliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/tr/docs/stdlib/metrics"
---

# `core.metrics` — metrik kayıt defteri {#core-metrics-metrics-registry}

**Katman:** Katman 3 (`runtime`) · **Bağlama:** `mount core.metrics.*;` (ve özelleşmiş ilkeller için `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;`)

`core.metrics`, kilitsiz, OpenTelemetry uyumlu ve Prometheus'a özgü toplu ölçümleme sağlar. Bir `Registry`, skaler araçları (`Counter`, `UpDownCounter`, `Gauge`) ve kümülatif `Histogram` dağılımlarını sıralı `LabelSet` demetleriyle anahtarlanmış adlandırılmış aileler hâlinde gruplar, aile başına bir kardinalite üst sınırı (`MAX_LABEL_CARDINALITY_PER_FAMILY`) uygular ve anlık görüntüleri Prometheus 0.0.4 metin kodlayıcısı veya özel `MetricsExporter` uygulamaları üzerinden üretir.

Toplu sayaçlar, göstergeler (gauge), gecikme histogramları ve üstel ağırlıklı hareketli ortalamalar için `core.metrics` seçin. İstek başına dağıtık dilimler (span) ve W3C Trace Context yayılımı için [`core.tracing`](./tracing.md) seçin.

## Hızlı başlangıç {#quick-start}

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

Kodlanmış çıktı:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Bir metrik aracı seçme {#choosing-a-metric-instrument}

| Gereksinim | İlkel | Anlambilim |
| --- | --- | --- |
| Monotonik toplamlar (karşılanan istekler, gönderilen baytlar, hatalar) | `Counter` | Azalmayan `AtomicF64` (`inc`, `add`); negatif farklarda panik verir |
| Göreli artırmalar ve azaltmalarla ayarlanan değerler (işlenmekte olan istekler, etkin bağlantılar) | `UpDownCounter` | Çift yönlü `AtomicF64` (`inc`, `dec`, `add`, `sub`); Prometheus `gauge` olarak dışa aktarılır |
| Anlık zaman noktası ölçümleri (kuyruk derinliği, bellek baytları, sıcaklık) | `Gauge` | Keyfi `set` ile birlikte göreli ayarlamalar (`inc`, `dec`, `add`, `sub`) |
| Gecikme, yük boyutu ve kantil dağılımları | `Histogram` | Kilitsiz kümülatif `HistogramBuckets` (`DEFAULT_BUCKETS`), toplam sayı ve toplam değer |
| Üstel ağırlıklı hareketli ortalamalar ve aktarım hızları | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Dropwizard tarzı 1/5/15 dakikalık yük ve varış hızı tahminleyicileri |
| İstek başına dağıtık dilimler (span) ve W3C Trace Context yayılımı | [`core.tracing`](./tracing.md) | Nedensel dilim ağaçları ve `traceparent` başlığı enjeksiyonu/çıkarımı |

## Modül yerleşimi {#module-layout}

`mount core.metrics.*;` şunları yeniden dışa aktarır: `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`, `ExportResult`, `encode` ve `encode_into`.

| Alt modül | Herkese açık yüzey |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — zaman serisi başına ekleme sırasına göre etiket değerleri |
| `core.metrics.value` | `AtomicF64` — `AtomicU64` bit örüntüleri üzerinde kilitsiz IEEE-754 çift duyarlıklı |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` protokolü, `ExportResult` |
| `core.metrics.prometheus` | Prometheus metin sunum biçimi 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Araç taksonomisi {#instrument-taxonomy}

| Araç | Yöntemler | Anlambilim | Prometheus `# TYPE` | OTel aracı |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Monotonik; `v < 0.0` ise panik verir; `NaN` ve sonsuz girdileri sessizce düşürür | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Çift yönlü; `NaN` ve sonsuz girdileri sessizce düşürür | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Keyfi değer; `NaN` ve sonsuz girdileri sessizce düşürür | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Kümülatif kova başına `AtomicU64` sayımları, `AtomicU64` toplam sayı, `AtomicF64` toplam | `histogram` | `Histogram` |

Tüm skaler araçlar (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`, `MetricFamily`, `Registry` ve dört kayıt tutamacının tamamı `Send` ve `Sync` uygular (ayrıca skaler araçlarda `Default` ve `Debug`, `Registry` üzerinde `Default` ve `AtomicF64` ile `Histogram` üzerinde `Debug` bulunur). Tüm skaler araçlar değerleri `MemoryOrdering.Relaxed` kullanarak `AtomicF64` içinde saklar. Gözlemlerin kilitsiz kalması için histogram kova güncellemeleri de `MemoryOrdering.Relaxed` kullanır; eşzamanlı kazımalar (scrape) kovalar, sayı ve toplam arasında hafif okuma kayması gözlemleyebilir. Skaler araçların aksine `Histogram.observe` `NaN` veya sonsuz girdileri filtrelemez.

### `Gauge` ve `UpDownCounter` örneği {#gauge-and-updowncounter-example}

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

### `Histogram`, `HistogramBuckets` ve `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Tür | API | Notlar |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` artan sırada sıralar ve yinelenenleri kaldırır; `DEFAULT_BUCKETS` 11 sınıra sahiptir (`0.005` ile `10.0` arası) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | `value <= bound` olan her kovayı, ayrıca `count` ve `sum` değerlerini artırır |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Salt okunur sahip olunan anlık görüntü (`core.metrics.histogram.HistogramSnapshot`) |

| Kova tarifi | En uygun olduğu alan |
| --- | --- |
| `HistogramBuckets.defaults()` | Milisaniyeden saniyelere uzanan HTTP/RPC gecikmesi |
| `HistogramBuckets.exponential(start, factor, count)` | Yük boyutları veya kuyruk derinlikleri gibi geniş dinamik aralıklar |
| `HistogramBuckets.linear(start, width, count)` | Yüzde oranları gibi tekdüze aralıklar |
| `HistogramBuckets.custom(&bounds)` | P95/P99 uyarısı için açık SLO eşikleri |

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

## Kayıt, `LabelSet` ve anlık görüntüler (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Kayıt ve tutamaçlar {#registration-and-handles}

Aileleri `registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)` ve `registry.histogram(HistogramConfig)` ile kaydedin. Mevcut bir metrik adını yeniden kaydetmek, `MetricKind`, sıralı `label_names` ve (histogramlar için) `HistogramBuckets` sınırlarının tümü eşleştiğinde mevcut aileyi döndürür; herhangi bir tür, etiket şeması veya kova sınırı uyuşmazlığı paniğe yol açar.

Her kayıt, `.with(&[&Text]) -> Shared<Instrument>` ve `.unlabeled() -> Shared<Instrument>` yöntemlerine sahip bir tutamaç (`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`) döndürür. Her ikisi de bir seriyi saklamadan veya çözümlemeden önce sağlanan etiket değeri sayısının ailenin bildirilen `label_names.len()` değeriyle eşleştiğini doğrular (eksik veya fazla değerlerde panikler). Aynı etiket değerlerini çözümlemek aynı paylaşılan aracı döndürür; muteks korumalı doğrusal taramayı yinelemekten kaçınmak için sıcak yollarda `Shared<Instrument>` tutamacını önbelleğe alın.

### `LabelSet` API'si (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet`, (ailenin `label_names` sırasıyla eşleşen) sıralı `List<LabelValue>` değerlerini saklar ve `PartialEq`, `Eq`, `Clone`, `Default` ile `Debug` uygular: `LabelSet.new()`, `LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`, `len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool` (sıraya duyarlı) ve `clone(&self) -> LabelSet`.

`MetricKind`; `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` ve `Debug` uygular. `HistogramBuckets`; `PartialEq`, `Eq`, `Clone`, `Default` ve `Debug` uygular ve `HistogramSnapshot`; `PartialEq`, `Eq`, `Clone` ve `Debug` uygular.

### `Registry.snapshot()` ve `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily`; `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets` ve `snapshot_entries(&self) -> List<MetricEntry>` sunar.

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

## Prometheus metin biçimi ve `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Prometheus sunumu (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` bir tampon ayırır ve tüm kayıtlı aileleri kodlar; `encode_into(registry: &Registry, out: &mut Text)` doğrudan çağıran tarafından sağlanan bir tampona ekler. Etiket değeri sayıları sessizce kırpılmak yerine ailenin `label_names` alanına karşı doğrulanır. Yardım dizgeleri `\` ve `\n` karakterlerini; etiket değerleri `\`, `\n` ve `"` karakterlerini kaçışlar. UTF-8 karakterleri olduğu gibi geçer. Histogramlar kümülatif `<name>_bucket{...,le="..."}` satırları, bir `+Inf` kovası, `<name>_sum` ve `<name>_count` yayar.

### Özel dışa aktarıcılar (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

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

`ExportResult` iki varyanta sahiptir — `Success` ve `Failure(Text)` — ve `PartialEq`, `Eq`, `Clone`, `Display` ile `Debug` uygular.

## Kilitsiz `AtomicF64` (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64`, bir IEEE-754 `Float` değerini `AtomicU64` içinde bir `UInt64` bit örüntüsü olarak saklayarak tüm hedeflerde kilitsiz atomik kayan nokta işlemleri sağlar:

| Yöntem | İmza | Davranış |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Başlangıç kayan nokta bit örüntüsünü kodlar |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | `Float` türüne çözülen atomik bit yüklemesi |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Beklemesiz atomik bit saklama |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | CAS yeniden deneme döngüsü; önceki `Float` değerini döndürür |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | `fetch_add(-v, ord)` ile eşdeğerdir |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Düzleştirilmiş oran tahmincileri (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Son-ağırlıklı ortalamalar ve olay hızları için üç sabit bellekli tahminci:

| Dışa aktarım | API | Anlambilim |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | 5 saniyelik örnekleme periyodu için Unix 1, 5 ve 15 dakikalık sönümleme sabitleri |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Sabit-$\alpha$ düzleştirme: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. $\alpha \le 0$ değerini `0.001`'e ve $\alpha > 1$ değerini `1.0`'a sıkıştırır. İlk `update` karıştırma yapmadan doğrudan tohumlar. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Duvar saati sönümlemesi: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. $e^{-x}$ değerini dahili olarak aralık indirgeme ve beşinci dereceden Taylor polinomuyla hesaplar ($[0, 20]$ üzerinde ~1e-6 doğruluk). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | 5 saniyelik tik periyoduyla 1, 5 ve 15 dakikalık pencereler boyunca Dropwizard tarzı olay/saniye. `count()` hemen güncellenir; hız erişicileri ilk 5 saniyelik tik geçene kadar `0.0` döndürür. |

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

## Başarım ve etiket-kardinalitesi denetimi {#performance-and-label-cardinality-control}

| İşlem | Maliyet profili | Eşzamanlılık davranışı |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Tek `AtomicF64` CAS döngüsü (`MemoryOrdering.Relaxed`) | Kilitsiz; yalnızca eşzamanlı yazmalarda yeniden dener |
| `Gauge.set(v)` | Tek `AtomicU64` saklama (`MemoryOrdering.Relaxed`) | Beklemesiz |
| `Histogram.observe(v)` | Kova sınırları üzerinde doğrusal tarama + kova başına `AtomicU64` + count/sum atomikleri | Kilitsiz; gözlemde muteks yok |
| `family.with(&labels)` | Seriler üzerinde `O(entries)` doğrusal tarama | Aile `Mutex` kilidini alır |
| `encode(&registry)` | Aileler genelindeki toplam seri sayısıyla orantılı | Biçimlendirmeden önce aile listesinin ve serilerin anlık görüntüsünü alır |

Her `MetricFamily`, saklanan serileri `MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` farklı etiket kümesi) ile sınırlar. Dolduğunda mevcut seriler etkin kalırken yeni bir etiket kümesini çözümlemek, artışları o tutamaca yerel kalan ve anlık görüntüler ile dışa aktarımdan hariç tutulan bağlantısız bir `Shared<Instrument>` döndürür — böylece istek yolunda panik vermeden eş kontrollü etiketlerden kaynaklanan sınırsız bellek büyümesini önler.

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## Ayrıca bakınız {#see-also}

- [`core.tracing`](./tracing.md) — dağıtık izleme dilimleri; toplu metriklerin tamamlayıcısı.
- [`core.sync`](./sync.md) — atomik hızlı yolu destekleyen `AtomicU64`, `Mutex` ve `MemoryOrdering`.
- [`core.time`](./time.md) — dışa aktarıcı `shutdown(timeout)` ve `core.metrics.ewma` tarafından kullanılan `Duration` ve `Instant`.
