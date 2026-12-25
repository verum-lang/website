---
title: "core.metrics — Instrumentasi yang kompatibel dengan Prometheus dan OTel"
description: "Primitif Counter / UpDownCounter / Gauge / Histogram bebas-kunci, registri kardinalitas-terbatas, penyandi format teks Prometheus (0.0.4), protokol pengekspor yang dapat dipasang-lepas, serta meter EWMA bergaya Dropwizard."
status: regression-only
locale: "id"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/id/docs/stdlib/metrics"
---

# `core.metrics` — registri metrik {#core-metrics-metrics-registry}

Registri mengelompokkan counter, gauge, dan histogram menurut nama metrik dan
nilai label. Penyandi Prometheus menulis pengamatannya ke buffer teks.
Instrumen skalar menggunakan operasi atomik. Pengamatan histogram memperbarui
setiap ember kumulatif yang cocok, jumlah total nilai (sum), dan total hitungan
(count).

## Tata letak modul {#module-layout}

| Submodul | Tujuan |
|-----------|---------|
| `core.metrics` (mod) | Ekspor ulang datar untuk permukaan publik utama |
| `core.metrics.label` | `LabelSet`, `LabelValue` — daftar terurut yang dikunci berdasarkan label keluarga |
| `core.metrics.value` | `AtomicF64` — double IEEE-754 melalui pola bit `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protokol `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Penyandi format teks 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — estimator laju yang dihaluskan |

## Taksonomi instrumen {#instrument-taxonomy}

| Instrumen | Semantik | `# TYPE` Prometheus | Instrumen OTel |
|------------|-----------|---------------------|-----------------|
| `Counter` | Monotonik; `inc()`, `add(v)` (panik jika `v < 0.0`; mengabaikan `NaN`/tak hingga), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Dua arah; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (mengabaikan `NaN`/tak hingga) | `gauge` | `UpDownCounter` |
| `Gauge` | Sembarang `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (mengabaikan `NaN`/tak hingga) | `gauge` | `ObservableGauge` |
| `Histogram` | Batas ember kumulatif tetap + sum + count; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Semua instrumen skalar didukung oleh `AtomicF64` (membungkus `AtomicU64` yang
pola bitnya merepresentasikan double IEEE-754). Hitungan ember histogram
menggunakan `AtomicU64` per ember; jumlah nilainya adalah `AtomicF64` dan total
hitungannya adalah `AtomicU64`. Semua operasi atomik menggunakan
`MemoryOrdering.Relaxed` — semantik scrape menoleransi sedikit penyimpangan baca.

## Pendaftaran {#registration}

Gunakan rekaman konfigurasi (`CounterConfig`, `UpDownCounterConfig`,
`GaugeConfig`, atau `HistogramConfig`) untuk mendaftarkan setiap keluarga
metrik. `labels` memberikan nama-nama label secara berurutan. Mendaftarkan
ulang nama yang sudah ada dengan `MetricKind` yang sama akan mengembalikan
keluarga yang ada; mendaftarkannya ulang dengan jenis berbeda akan memicu
panik. Panggil `with` dengan nilai label dalam urutan yang sama, atau
`unlabeled()` untuk keluarga tanpa label. `Shared<Instrument>` yang
dikembalikan memiliki referensi ke instrumen bersama; panggil `get()` untuk
mencatat nilai.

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

Teks yang dihasilkan adalah

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Menyelesaikan keluarga dan nilai label yang sama lagi akan mengembalikan
instrumen yang sama. Menyimpan handle yang sudah diselesaikan menghindari
pemindaian melalui entri-entri keluarga pada setiap pengamatan.

`LabelSet` juga menyediakan `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`,
`LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`,
`equals`, dan `clone`.

## Ember histogram {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 batas atas dari 5 ms hingga 10 dtk
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // diurutkan dan dideduplikasi saat konstruksi
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

Set bawaan (`DEFAULT_BUCKETS`) adalah bawaan `client_golang` Prometheus:
`[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Setiap ember
berhingga mencakup semua pengamatan yang kurang dari atau sama dengan batas
atasnya. Ember `+Inf` berisi jumlah total pengamatan.

| Resep ember | Kapan digunakan |
|---------------|-------------|
| `defaults()` | Latensi HTTP/RPC, fenomena apa pun yang membentang dari beberapa milidetik hingga beberapa detik |
| `exponential(start, factor, count)` | Rentang dinamis lebar (kedalaman antrean, ukuran berkas) |
| `linear(start, width, count)` | Rentang seragam sempit (ember tingkat galat 0–100%) |
| `custom(&bounds)` | Penyelarasan ember SLO (0.2 / 0.5 / 1.0 / … untuk dasbor P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` mengembalikan `List<Shared<MetricFamily>>`. Untuk setiap
keluarga, `family.get().snapshot_entries()` membaca deret dan mengembalikan
`List<MetricEntry>` milik sendiri. Setiap entri menyimpan nilai label
terurutnya dan pengamatan yang diambil pada pembacaan tersebut. Pencatatan
setelahnya membiarkan nilai entri tersebut tidak berubah. Setiap penghitung
histogram dibaca secara terpisah, sehingga pengamatan konkuren dapat tumpang
tindih dengan scrape.

## Format teks Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` mengembalikan teks lengkap. `encode_into` menambahkannya ke buffer
yang diberikan. Penyandi menggunakan setiap nama terdaftar secara verbatim.
Ia meng-escape garis miring terbalik dan baris baru pada teks bantuan, dan juga
meng-escape tanda kutip pada nilai label. Karakter UTF-8 dipertahankan.

Histogram memancarkan baris `_bucket` kumulatif untuk setiap batas atas,
sebuah ember `+Inf`, `_sum`, dan `_count`. Penghitung dua arah
(`UpDownCounter`) menggunakan tipe `gauge` Prometheus.

## Protokol pengekspor {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

Modul `core.metrics.prometheus` menyediakan penyandian teks. Aplikasi yang
melayani permintaan dapat menempatkan teks tersebut dalam respons HTTP.
Pengekspor lain dapat mengimplementasikan protokol ini untuk transpornya.

## `core.metrics.ewma` — estimator laju yang dihaluskan {#core-metrics-ewma-smoothed-rate-estimators}

Tiga primitif berlapis untuk kuantitas yang "memberatkan data terbaru" yang
memerlukan memori konstan alih-alih histogram penuh. Digunakan oleh rata-rata
beban Unix, estimator SRTT TCP (RFC 6298 α = 0.125), pelacakan waktu respons
penyeimbang beban, dan pemantau amplifikasi tulis penyimpanan.

### `Ewma` α-tetap {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // SRTT TCP sesuai RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` menjepit `alpha <= 0.0` menjadi `0.001` dan `alpha > 1.0`
menjadi `1.0`. Prasetel selaras dengan rata-rata beban `uptime` Unix
menggunakan `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`), dan
`LOAD_AVG_15` (`0.9945`): `Ewma.one_minute()`, `Ewma.five_minute()`, dan
`Ewma.fifteen_minute()`. Pemanggilan `update` pertama mengisi benih tanpa
pencampuran; `is_seeded()` dan `reset()` mengekspos serta membersihkan state
benih tersebut.

### `TimeDecayingEwma` (bergaya Dropwizard) {#timedecayingewma-dropwizard-style}

Untuk pengamatan yang datang dengan irama tidak seragam, faktor peluruhan
memperhitungkan waktu aktual yang berlalu di antara stempel waktu `Instant`
yang diteruskan ke `update(x, now)`:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Bangun dengan `TimeDecayingEwma.new(tau: Duration)` atau
`TimeDecayingEwma.one_minute()`. Modul ini menghitung `exp(-x)` secara internal
menggunakan reduksi rentang dan polinomial Taylor derajat kelima (akurat
hingga ~1e-6 untuk $x \in [0, 20]$) tanpa bergantung pada intrinsik matematika
eksternal.

### `RateMeter` — laju 1/5/15-menit Dropwizard {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` melacak peristiwa per detik di seluruh jendela 1, 5, dan 15 menit
dengan periode detak bawaan 5 detik. `mark(n)` langsung memperbarui `count()`
dan memicu detak jendela setelah periode detak berlalu; sebelum detak pertama
selesai, ketiga pengakses laju mengembalikan `0.0`.

## Catatan kinerja {#performance-notes}

| Operasi | Profil biaya | Perilaku konkurensi |
|-----------|--------------|----------------------|
| `Counter.inc()` / `add(v)` | Satu loop CAS `AtomicF64` (`MemoryOrdering.Relaxed`) | Bebas-kunci; mengulang hanya pada pembaruan konkuren |
| `Gauge.set(v)` | Satu penyimpanan `AtomicU64` (`MemoryOrdering.Relaxed`) | Bebas-tunggu (wait-free) |
| `Histogram.observe(v)` | Pemindaian linear atas batas ember + penambahan `AtomicU64` per ember yang cocok + atomik count & sum | Bebas-kunci; tanpa mutex pada jalur pengamatan |
| `family.with(&labels)` | Pemindaian linear `O(entries)` atas deret | Memperoleh `Mutex` milik keluarga |
| `encode(&registry)` | Sebanding dengan total entri `(family × label-set)` | Mengambil snapshot daftar keluarga dan entri deret sebelum memformat |

Pemindaian linear yang disengaja pada pencarian label menghindari overhead
hashing untuk keluarga metrik berkardinalitas rendah yang tipikal (beberapa
lusin set label). Simpan dalam tembolok handle `Shared<Instrument>` yang
sudah diselesaikan pada jalur panas alih-alih memanggil `with` pada setiap
peristiwa, dan jaga agar kardinalitas label tetap terbatas.

## Kontrol kardinalitas label {#label-cardinality-control}

Setiap keluarga memberlakukan `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 set
label yang berbeda). Setelah tabel penuh, deret yang ada tetap tersedia.
Menyelesaikan set label baru akan mengembalikan instrumen tak tertaut yang
nilainya tetap lokal pada handle dan dihilangkan dari ekspor. Pilih label
dengan himpunan nilai terbatas kapan pun suatu deret harus tetap terlihat.

## Lihat juga {#see-also}

- [`stdlib/tracing`](/id/docs/stdlib/tracing) — rentang pelacakan terdistribusi; melengkapi metrik (per-peristiwa vs per-agregat).
- [`stdlib/sync`](/id/docs/stdlib/sync) — `AtomicU64` dan `MemoryOrdering` yang digunakan oleh jalur cepat atomik.
- [`stdlib/time`](/id/docs/stdlib/time) — `Duration` dan `Instant` yang digunakan oleh `shutdown(timeout)` pengekspor dan `core.metrics.ewma`.
