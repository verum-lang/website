---
sidebar_position: 10
title: "Tekanan balik & pelepasan beban"
description: "Tekanan balik tiga lapis (poll_ready / kanal terbatas / kontrol aliran). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (admisi waktu tinggal), WFQ sadar-penyewa."
locale: "id"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ed5dcd6d83f60e56"
slug: "/id/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Tiga lapisan tekanan balik, tidak satu pun dapat disembunyikan, setiap lapisan
bertipe dan eksplisit.

Sumber:

- `core/net/weft/backpressure.vr` — lapisan batas tetap dan
  admisi waktu tinggal CoDel.
- `core/net/weft/adaptive.vr` — konkurensi adaptif
  Vegas.

## Model tiga sumbu {#three-axis-model}

| Sumbu | Tempat | Mekanisme |
|---|---|---|
| 1. `Service.poll_ready` | Tingkat protokol layanan | Mengembalikan `Pending` (kapasitas) atau `Err(Overloaded)` (penolakan). |
| 2. Kanal nursery terbatas | Komunikasi antar-tugas | Produsen memblokir ketika antrean hilir penuh. |
| 3. Kontrol aliran transport | Tingkat kawat | HTTP/2 `WINDOW_UPDATE`, kredit aliran HTTP/3, jendela terima TCP. |

Antrean tersembunyi (`mpsc` tak terbatas, spawn-and-forget yang rakus)
**mustahil** diperkenalkan secara konstruksi — kanal terbatas Verum
adalah bawaan dan varian tak terbatas tidak ada dalam
pustaka standar publik.

## Lapisan 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Membatasi permintaan yang tersedia pada bilangan bulat tetap.

```verum
// Semafor langsung, bukan batas tersimpan: lapisan memegang izin,
// sehingga hitungan yang sedang berjalan adalah milik semafor, tanpa
// perlu disinkronkan di sampingnya.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Perilaku:

- Melacak jumlah yang tersedia saat ini.
- `poll_ready` mengembalikan `Pending` ketika mencapai batas.
- `call` menaikkan sebelum mengirim dan menurunkan sesudahnya.

Kasus penggunaan: melindungi layanan hilir yang memiliki batas konkurensi
yang diketahui (misalnya basis data dengan pool koneksi kecil).

## Lapisan 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

Pembatas laju ember token (token-bucket).

```verum
// Tidak ada `RateConfig`. Kedua angka merupakan argumen konstruktor
// dan yang disimpan lapisan adalah ember yang sedang berjalan.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Perilaku:

- Mengisi ulang token pada `rps` per detik.
- Membatasi ember pada `burst`.
- `poll_ready` mengembalikan `Pending` hingga token tersedia.
- `call` mengonsumsi satu token.

Semantik `Pending` berarti klien (atau lapisan hulu) yang sadar tekanan balik
melihat batas tersebut sebagai antrean, bukan penolakan. Untuk menolak
sebagai gantinya, bungkus layanan dalam dengan `LoadShedLayer`.

## Lapisan 1: `LoadShedLayer` {#layer-1-loadshedlayer}

Mengonversi `Pending` dari dalam menjadi `Err(Overloaded)` seketika.

```verum
// Tidak generik, dan tidak membungkus layanan dalam — ini adalah nilai
// kebijakan polos yang dikonsultasikan tumpukan, membawa Retry-After yang
// akan diiklankan saat melepas beban.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 detik
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

`poll_ready == Pending` dari layanan dalam diterjemahkan menjadi
`call(req) -> Err(Overloaded)` seketika. Respons kerangka kerja adalah
503 Service Unavailable, dengan `retry_after_seconds` sebagai tajuk
`Retry-After`.

Kasus penggunaan: server tepi yang lebih memilih gagal-cepat daripada pengantrean tak terbatas.
Klien mencoba ulang setelah penundaan yang disarankan, membebaskan server
dari menahan kedalaman antrean.

## Lapisan 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

Algoritma batas konkurensi Netflix (Vegas), diporting.

```verum
public type AdaptiveConcurrencyLayer is { /* buram */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Perilaku:

- Secara terus-menerus mengukur RTT minimum (`alpha`) dan RTT saat ini.
- Jika RTT saat ini meningkat relatif terhadap alpha — menandakan penumpukan
  antrean di hilir — mempersempit batas konkurensi.
- Jika RTT saat ini sama dengan atau di bawah alpha — kapasitas bukan
  hambatan — memperlebar batas.
- Batas menskalakan naik hingga batas atas, turun hingga batas bawah, dengan langkah teredam.

Penyetelan mandiri: tidak ada `max` manual untuk disetel. Pasangkan dengan `LoadShedLayer` untuk
kasus penggunaan tepi di mana penolakan lebih disukai daripada pengantrean saat
kelebihan beban.

## Lapisan 1: `CoDelLayer` — admisi waktu tinggal {#layer-1-codellayer-sojourn-time-admission}

FQ-CoDel lapisan aplikasi.

```verum
// Tidak ada `CoDelConfig` dan tidak ada batas bawah `min_concurrency`. Kedua
// parameter penyetelan duduk pada lapisan di samping status yang berjalan.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // target 5 ms, interval 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

Perilaku:

- Membaca tajuk `x-weft-submitted-at` yang dicap oleh listener
  untuk menghitung waktu tinggal per permintaan.
- Melacak waktu tinggal p95.
- Jika p95 melebihi `target_ms` selama `interval_ms` detik berturut-turut,
  mempersempit batas konkurensi dalam sebesar 25 %.
- Jika p95 tetap di bawah selama `interval_ms`, memperlebar sebesar 25 %, hingga
  batas atas apa pun yang diizinkan lapisan dalam.

Kasus penggunaan: melindungi aplikasi dari bufferbloat pada
lapisan aplikasi, independen dari manajemen antrean tingkat kernel.

## Admisi berbobot penyewa {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` membuat pengendali admisi. Kuantum
bawaan dari `WfqLayer.new()` adalah 1.000 mikrodetik. Daftarkan bobot
positif dengan `register_tenant(name, weight)`. Memperbarui bobot
mempertahankan kredit terakumulasi milik penyewa.

Setiap pemanggilan `admit(tenant, cost_us)` menambahkan `quantum × weight` ke kredit
penyewa tersebut. Jika saldo mencukupi biaya positif, pengendali mengurangi
biaya tersebut dan menerima permintaan. Jika tidak, saldo kredit disimpan untuk
percobaan berikutnya. Biaya nonpositif ditolak. Penyewa tidak terdaftar berbagi
saldo `_default` ketika nilai bawaan telah didaftarkan. Tanpa nilai bawaan,
permintaan untuk penyewa tidak terdaftar dengan biaya positif diterima.

Handler membaca `x-weft-tenant` dan `x-weft-cost-us`. Penyewa yang hilang
memilih `_default`. Biaya yang hilang atau tidak dapat diurai memilih kuantum
yang dikonfigurasi. Penolakan mengembalikan `WeftError.Overloaded` kepada pemanggil.

## `select biased` untuk loop peristiwa handler {#select-biased-for-handler-event-loop}

Bagi penulis handler yang menulis loop peristiwa koneksi:

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    req = low_priority_queue.recv().await => {
        if admission_limit.try_acquire() {
            handle(req).await
        } else {
            respond(503, "Retry-After: 5")
        }
    },
    _ = timeout(100.millis()).await => continue,
}
```

`select biased` memeriksa cabang sesuai urutan deklarasi; tanpa `biased`
runtime mengacak urutan cabang untuk mencegah kelaparan (starvation). Gunakan `biased`
untuk prioritisasi eksplisit, `select` biasa untuk keadilan.

## Urutan komposisi {#composition-order}

Tumpukan tekanan balik server tepi yang umum:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // atau .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // target 5 ms, interval 100 ms
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // awal/min/maks
    .layer(LoadShedLayer.default())              // mengonversi Pending ke Err
    .build();
```

Dari luar ke dalam:

1. WFQ menjadwalkan antar-penyewa — gerbang keadilan.
2. CoDel mempersempit konkurensi dalam di bawah bufferbloat — gerbang kesehatan.
3. Vegas mengadaptasi batas konkurensi — gerbang kapasitas.
4. LoadShed mengonversi `Pending` yang tersisa menjadi 503 — gerbang gagal-cepat.

## Kebijakan pelepasan beban {#load-shedding-policy}

Ketika `poll_ready() == Err(Overloaded)`, kerangka kerja merespons:

- HTTP/1.1 / HTTP/2 / HTTP/3: `503 Service Unavailable` dengan tajuk
  `Retry-After` (detik).
- WebSocket: bingkai `Close` dengan kode 1013 (Try Again Later).
- Connect / gRPC: status `RESOURCE_EXHAUSTED` ditambah petunjuk coba ulang
  yang setara.

Nilai retry-after diambil dari petunjuk lapisan yang gagal, atau
kembali ke konstanta khusus lapisan.

## Status {#status}

- **Implementasi**: ConcurrencyLimit, RateLimit, LoadShed, Vegas
  adaptif, CoDel, WFQ sudah diimplementasikan; prioritisasi SLA lintas penyewa
  belum diimplementasikan.
- **Kesesuaian**: pengujian `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion` lulus.

## Dokumentasi terkait {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — alur HTTP/1.1](./connection)
- [Model galat](./error)
