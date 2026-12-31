---
sidebar_position: 45
title: "core.metrics — Instrumentasi yang kompatibel dengan Prometheus dan OTel"
description: "Primitif Counter, UpDownCounter, Gauge, dan Histogram bebas-kunci, snapshot Registry berkardinalitas-terbatas, AtomicF64, penyandian format teks Prometheus (0.0.4), protokol MetricsExporter yang dapat dipasang-lepas, serta meter laju EWMA bergaya Dropwizard."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus di seluruh 8 submodul: core.metrics.ewma berstatus stable, sementara instrument, prometheus, histogram, value, label, registry, dan exporter memiliki cakupan partial; kesetaraan AOT native memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/id/docs/stdlib/metrics"
---

# `core.metrics` — registri metrik {#core-metrics-metrics-registry}

**Lapisan:** Ring 3 (`runtime`) · **Mount:** `mount core.metrics.*;` (dan `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` untuk primitif khusus)

`core.metrics` menyediakan instrumentasi agregat bebas-kunci yang kompatibel
dengan OpenTelemetry dan natif untuk Prometheus. Sebuah `Registry`
mengelompokkan instrumen skalar (`Counter`, `UpDownCounter`, `Gauge`) serta
distribusi `Histogram` kumulatif ke dalam keluarga bernama yang dikunci oleh
tupel `LabelSet` terurut, menegakkan batas atas kardinalitas per keluarga
(`MAX_LABEL_CARDINALITY_PER_FAMILY`), dan merender snapshot melalui penyandi
teks Prometheus 0.0.4 atau implementasi `MetricsExporter` kustom.

Pilih `core.metrics` untuk counter agregat, gauge, histogram latensi, dan
rata-rata bergerak tertimbang eksponensial. Pilih [`core.tracing`](./tracing.md)
untuk span terdistribusi per-permintaan dan propagasi W3C Trace Context.

## Mulai cepat {#quick-start}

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

Keluaran tersandi:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Memilih instrumen metrik {#choosing-a-metric-instrument}

| Kebutuhan | Primitif | Semantik |
| --- | --- | --- |
| Total monotonik (permintaan terlayani, byte terkirim, galat) | `Counter` | `AtomicF64` tak-menurun (`inc`, `add`); mengalami panic pada delta negatif |
| Nilai yang disesuaikan dengan penambahan dan pengurangan relatif (permintaan sedang berjalan, koneksi aktif) | `UpDownCounter` | `AtomicF64` dua arah (`inc`, `dec`, `add`, `sub`); diekspor sebagai `gauge` Prometheus |
| Pengukuran sesaat pada titik waktu tertentu (kedalaman antrean, byte memori, suhu) | `Gauge` | Penetapan `set` sembarang ditambah penyesuaian relatif (`inc`, `dec`, `add`, `sub`) |
| Distribusi latensi, ukuran payload, dan kuantil | `Histogram` | `HistogramBuckets` kumulatif bebas-kunci (`DEFAULT_BUCKETS`), total hitungan, dan jumlah |
| Rata-rata bergerak tertimbang eksponensial dan laju throughput | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Estimator beban dan laju kedatangan 1/5/15 menit bergaya Dropwizard |
| Span terdistribusi per-permintaan dan propagasi W3C Trace Context | [`core.tracing`](./tracing.md) | Pohon span kausal serta injeksi/ekstraksi header `traceparent` |

## Tata letak modul {#module-layout}

`mount core.metrics.*;` mengekspor ulang `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`, `ExportResult`, `encode`, dan `encode_into`.

| Submodul | Permukaan publik |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — nilai label berurutan-penyisipan per deret waktu |
| `core.metrics.value` | `AtomicF64` — double IEEE-754 bebas-kunci di atas pola bit `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protokol `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Format eksposisi teks Prometheus 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Taksonomi instrumen {#instrument-taxonomy}

| Instrumen | Metode | Semantik | `# TYPE` Prometheus | Instrumen OTel |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Monotonik; mengalami panic jika `v < 0.0`; secara diam-diam mengabaikan masukan `NaN` dan tak terhingga | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Dua arah; secara diam-diam mengabaikan masukan `NaN` dan tak terhingga | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Nilai sembarang; secara diam-diam mengabaikan masukan `NaN` dan tak terhingga | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Hitungan `AtomicU64` per-ember kumulatif, total hitungan `AtomicU64`, jumlah `AtomicF64` | `histogram` | `Histogram` |

Semua instrumen skalar (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`,
`Histogram`, `MetricFamily`, `Registry`, dan keempat handle pendaftaran
mengimplementasikan `Send` dan `Sync` (ditambah `Default` dan `Debug` pada
instrumen skalar, `Default` pada `Registry`, serta `Debug` pada `AtomicF64` dan
`Histogram`). Semua instrumen skalar menyimpan nilai di dalam `AtomicF64`
menggunakan `MemoryOrdering.Relaxed`. Pembaruan ember histogram juga
menggunakan `MemoryOrdering.Relaxed` sehingga pengamatan tetap bebas-kunci;
pengambilan konkuren dapat mengamati sedikit kemiringan pembacaan lintas ember,
hitungan, dan jumlah. Berbeda dengan instrumen skalar, `Histogram.observe` tidak
menyaring masukan `NaN` atau tak terhingga.

### Contoh `Gauge` dan `UpDownCounter` {#gauge-and-updowncounter-example}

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

### `Histogram`, `HistogramBuckets`, dan `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Tipe | API | Catatan |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` mengurutkan menaik dan menghapus duplikat; `DEFAULT_BUCKETS` memiliki 11 batas (`0.005` hingga `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Menambah setiap ember di mana `value <= bound`, ditambah `count` dan `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Snapshot milik sendiri hanya-baca (`core.metrics.histogram.HistogramSnapshot`) |

| Resep ember | Paling cocok untuk |
| --- | --- |
| `HistogramBuckets.defaults()` | Latensi HTTP/RPC yang membentang dari milidetik hingga detik |
| `HistogramBuckets.exponential(start, factor, count)` | Rentang dinamis lebar seperti ukuran payload atau kedalaman antrean |
| `HistogramBuckets.linear(start, width, count)` | Rentang seragam seperti rasio persentase |
| `HistogramBuckets.custom(&bounds)` | Ambang SLO eksplisit untuk peringatan P95/P99 |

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

## Pendaftaran, `LabelSet`, dan snapshot (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Pendaftaran dan handle {#registration-and-handles}

Daftarkan keluarga dengan `registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)`, dan `registry.histogram(HistogramConfig)`. Mendaftarkan ulang nama metrik yang sudah ada akan mengembalikan keluarga yang ada apabila `MetricKind`, `label_names` terurut, dan (untuk histogram) batas `HistogramBuckets` semuanya cocok; ketidakcocokan apa pun pada jenis, skema label, atau batas ember akan memicu panic.

Setiap pendaftaran mengembalikan handle (`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`) dengan `.with(&[&Text]) -> Shared<Instrument>` dan `.unlabeled() -> Shared<Instrument>`. Keduanya memvalidasi bahwa jumlah nilai label yang diberikan cocok dengan `label_names.len()` yang dideklarasikan keluarga sebelum menyimpan atau menyelesaikan suatu seri (memicu panic jika ada nilai yang kurang atau berlebih). Penyelesaian nilai label yang sama mengembalikan instrumen bersama yang sama; simpan handle `Shared<Instrument>` di cache pada jalur panas untuk menghindari pengulangan pemindaian linear yang dilindungi mutex.

### API `LabelSet` (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet` menyimpan nilai `List<LabelValue>` terurut (sesuai urutan `label_names` keluarga) serta mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Default`, dan `Debug`: `LabelSet.new()`, `LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`, `len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool` (peka urutan), dan `clone(&self) -> LabelSet`.

`MetricKind` mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`, dan `Debug`. `HistogramBuckets` mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Default`, dan `Debug`, sedangkan `HistogramSnapshot` mengimplementasikan `PartialEq`, `Eq`, `Clone`, dan `Debug`.

### `Registry.snapshot()` dan `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` memaparkan `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets`, dan `snapshot_entries(&self) -> List<MetricEntry>`.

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

## Format teks Prometheus dan `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Eksposisi Prometheus (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` mengalokasikan penyangga dan menyandikan semua keluarga terdaftar; `encode_into(registry: &Registry, out: &mut Text)` menambahkan langsung ke penyangga yang disediakan pemanggil. Jumlah nilai label diverifikasi terhadap `label_names` keluarga alih-alih dipotong secara diam-diam. String bantuan meloloskan `\` dan `\n`; nilai label meloloskan `\`, `\n`, dan `"`. Karakter UTF-8 diteruskan apa adanya. Histogram memancarkan baris `<name>_bucket{...,le="..."}` kumulatif, sebuah ember `+Inf`, `<name>_sum`, dan `<name>_count`.

### Pengekspor kustom (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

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

`ExportResult` memiliki dua varian — `Success` dan `Failure(Text)` — serta mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Display`, dan `Debug`.

## `AtomicF64` bebas-kunci (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` menyimpan `Float` IEEE-754 sebagai pola bit `UInt64` di dalam `AtomicU64`, menyediakan operasi float atomik bebas-kunci di semua target:

| Metode | Tanda tangan | Perilaku |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Menyandikan pola bit float awal |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Pemuatan bit atomik yang didekodekan ke `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Penyimpanan bit atomik bebas-tunggu |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Loop coba ulang CAS; mengembalikan `Float` sebelumnya |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Setara dengan `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Estimator laju yang dihaluskan (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Tiga estimator bermemori konstan untuk rata-rata tertimbang terkini dan laju kejadian:

| Ekspor | API | Semantik |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Konstanta peluruhan 1, 5, dan 15 menit Unix untuk periode pencuplikan 5 detik |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Penghalusan $\alpha$-tetap: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Membatasi $\alpha \le 0$ ke `0.001` dan $\alpha > 1$ ke `1.0`. `update` pertama mengisi benih langsung tanpa pencampuran. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Peluruhan waktu dinding: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Menghitung $e^{-x}$ secara internal melalui reduksi rentang dan polinomial Taylor derajat lima (akurat hingga ~1e-6 pada $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Kejadian/detik bergaya Dropwizard di seluruh jendela 1, 5, dan 15 menit dengan periode tick 5 detik. `count()` langsung diperbarui; pengakses laju mengembalikan `0.0` hingga tick 5 detik pertama berlalu. |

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

## Performa dan kendali kardinalitas label {#performance-and-label-cardinality-control}

| Operasi | Profil biaya | Perilaku konkurensi |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Loop CAS `AtomicF64` tunggal (`MemoryOrdering.Relaxed`) | Bebas-kunci; hanya mencoba ulang pada penulisan konkuren |
| `Gauge.set(v)` | Penyimpanan `AtomicU64` tunggal (`MemoryOrdering.Relaxed`) | Bebas-tunggu |
| `Histogram.observe(v)` | Pemindaian linear atas batas ember + atomik `AtomicU64` per-ember + atomik count/sum | Bebas-kunci; tanpa mutex saat pengamatan |
| `family.with(&labels)` | Pemindaian linear `O(entries)` atas deret | Mengambil `Mutex` keluarga |
| `encode(&registry)` | Proporsional terhadap total deret di seluruh keluarga | Mengambil snapshot daftar keluarga dan deret sebelum pemformatan |

Setiap `MetricFamily` membatasi deret tersimpan pada `MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` himpunan label berbeda). Setelah penuh, deret yang ada tetap aktif, sementara penyelesaian himpunan label baru mengembalikan `Shared<Instrument>` tak tertaut yang kenaikannya tetap lokal pada handle tersebut dan dihilangkan dari snapshot serta ekspor—mencegah pertumbuhan memori tak terbatas dari label yang dikendalikan peer tanpa mengalami panic pada jalur permintaan.

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## Lihat juga {#see-also}

- [`core.tracing`](./tracing.md) — span jejak terdistribusi; pelengkap bagi metrik agregat.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex`, dan `MemoryOrdering` yang menopang jalur cepat atomik.
- [`core.time`](./time.md) — `Duration` dan `Instant` yang digunakan oleh pengekspor `shutdown(timeout)` dan `core.metrics.ewma`.
