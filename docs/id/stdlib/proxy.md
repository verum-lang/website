---
title: "core.net.proxy — Perangkat bantu reverse-proxy L7"
description: "Pool koneksi upstream, pemeriksaan kesehatan aktif, penyeimbang beban (round-robin, random, weighted least-conn), pemutus sirkuit bergaya Hystrix, lapisan percobaan ulang dengan anggaran, dan pembatas laju token/leaky/sliding-window. Blok penyusun untuk gerbang API dan bidang data service-mesh."
status: partial
locale: "id"
canonicalId: "stdlib/proxy"
canonicalSha256: "122d11e494cfe518"
slug: "/id/docs/stdlib/proxy"
---

# `core.net.proxy` — perangkat bantu reverse-proxy {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` adalah separuh *middleware-komposabel* dari tumpukan
reverse-proxy Verum. Di mana `core.net.weft` menyediakan kerangka kerja
sisi-server yang lengkap (perutean, alur pipa middleware, tipe
permintaan/respons, manajemen arena), `core.net.proxy` menyediakan
primitif ketahanan individual yang muncul di setiap proxy produksi:
pool upstream, pemeriksaan kesehatan, penyeimbang beban, pemutus
sirkuit, lapisan percobaan ulang, pembatas laju.

Setiap modul dapat digunakan secara mandiri — pemutus sirkuit dapat
membungkus driver basis data, pembatas laju dapat menggunakan kunci
pengguna terautentikasi — tetapi semuanya dapat dikomposisikan dengan
bersih di dalam alur pipa middleware Weft melalui protokol `Layer` /
`Handler` bersama.

## Rasional desain {#design-rationale}

Pembagian menjadi enam blok penyusun (pembatasan laju, percobaan ulang,
batas waktu, pool upstream, pemeriksaan kesehatan, pemutus sirkuit) adalah
bentuk konvergen yang akhirnya dicapai oleh setiap proxy L7 produksi —
Envoy, HAProxy, dan Pingora semuanya mengekspos himpunan yang sama dengan
nama berbeda. Berbagi kosakata tersebut (keadaan, ambang batas, anggaran)
membuat komponen proxy Verum kompatibel secara langsung di tingkat
operasional: operator yang membaca runbook Envoy dapat mengoperasikan
tumpukan Verum tanpa mempelajari ulang konsep-konsepnya.

## Tata letak modul {#module-layout}

| Submodul | Tujuan |
|-----------|---------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — penggunaan kembali TCP per origin |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — hasil probe dan transisi kesehatan |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — FSM tiga-keadaan bergaya Hystrix |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — backoff eksponensial dengan anggaran global |
| `core.net.proxy.rate_limit` | Protokol `RateLimiter` + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + pool {#upstream-pool}

`Upstream` mengidentifikasi origin berdasarkan skema, host, dan port. Label
dan bobotnya dapat bervariasi tanpa mengubah kunci pool koneksinya.
`UpstreamPool.acquire` membuka aliran TCP, atau mengambil aliran menganggur
yang baru untuk origin tersebut. `ConnectionLease` yang dikembalikan memiliki
aliran tersebut secara eksklusif hingga dilepaskan.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Melepaskan aliran {#releasing-a-stream}

Melepaskan sewa (drop lease) membuat alirannya tersedia untuk digunakan
kembali. Setelah terjadi galat aplikasi atau protokol, panggil
`lease.close()` untuk membuang aliran tersebut. `lease.stream_mut()`
meminjam aliran TCP selama sewa masih aktif. Terapkan TLS secara terpisah
ketika suatu origin memerlukan koneksi terenkripsi.

Pool default menyimpan hingga 100 aliran menganggur di semua origin dan 10
per origin. Kapasitas nol menonaktifkan retensi. Ketika suatu origin penuh,
pool mengganti aliran menganggurnya yang paling lama. Ketika batas total
penuh, pelepasan ke origin di bawah batasnya akan menutup aliran masuk.
`idle_count(&origin)` melaporkan entri yang tersimpan. Pengambilan (checkout)
membuang entri yang usia menganggurnya telah mencapai `idle_timeout_ms`
atau yang usianya sejak dibuka telah mencapai masa hidup maksimum yang
dikonfigurasi. Kedua usia tersebut menggunakan waktu monotonik. Batas waktu
menganggur default adalah 90 detik dan masa hidup maksimum nol
mengizinkan usia tidak terbatas.

## Pemeriksaan kesehatan {#health-checks}

`ActiveHealthChecker` memasangkan `Upstream` dan `ProxyHealthStatus` bersama
dengan kebijakan `HealthCheck`. Sebuah transport mengimplementasikan
`HealthProbe.probe(&self, upstream, path, timeout_ms)` asinkron dan
mengembalikan `Result<Bool, HealthCheckError>`. Probe yang berhasil
mengembalikan `Ok(true)`, respons yang gagal mengembalikan `Ok(false)`,
dan kegagalan transport mengembalikan `Err`.

`tick` menghitung satu upaya dan mencatat respons. Metode ini mengembalikan
galat transport ke pemanggil. Perulangan `run` berkala mencatat setiap galat
tersebut sebagai satu probe gagal dan berlanjut setelah interval yang
dikonfigurasi. `HealthCheck.active(period_ms, path)` menggunakan batas
waktu 1.000 ms, menandai upstream tidak sehat setelah tiga kegagalan
berturut-turut, dan memulihkannya setelah dua keberhasilan berturut-turut.
`stop()` meminta penghentian perulangan. Kebijakan yang dinonaktifkan dan
pasif segera kembali dari `run`.

## Penyeimbang beban {#load-balancers}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    upstream: Upstream,
    health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Kebijakan | Kapan digunakan |
|-----------|-----------------|
| `RoundRobin` | Beban seragam, upstream homogen — pilihan paling sederhana |
| `Random` | Beban miring (skewed); menghindari biaya koordinasi dan thundering-herd pada penghitung "next" |
| `WeightedLeastConn` | Kapasitas campuran; memilih `argmin(in_flight / weight)` — default Envoy / HAProxy |

`LbPool.pick(request_salt)` mengembalikan indeks entri yang dipilih sebagai
`Maybe<Int>`. Pool yang kosong atau pool tanpa entri yang sehat
mengembalikan `Maybe.None`. `entry(index)` meminjam entri yang bersesuaian
dan mengembalikan `Maybe.None` untuk indeks negatif atau di luar rentang.
Panggil `mark_acquire()` saat menetapkan permintaan dan `mark_release()` saat
selesai. Koneksi paling sedikit berbobot (weighted least connections)
memperlakukan bobot di bawah satu sebagai satu. Di interpreter, menandai
suatu entri memperbarui pilihan berikutnya. Membangun pool ini untuk macOS
asli (native) dapat gagal saat melakukan spesialisasi penghitung atomik
bersama di konstruktornya.

## Pemutus sirkuit (tiga-keadaan berbentuk RFC) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: any failure
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Klasifikasi kegagalan {#failure-classification}

Pemutus menghitung pemanggilan sebagai *kegagalan* jika dan hanya jika **salah satu**:

- Penangan dalam mengembalikan `Err(_)` DAN `ErrorCategory` galat tersebut
  adalah `Transient` atau `Upstream` (menurut matriks kelayakan percobaan
  ulang spesifikasi kerangka kerja jaringan §5.6).
- Status respons adalah `502 / 503 / 504`.

Respons 4xx **bukan** kegagalan — permintaan klien yang cacat tidak boleh
memicu pemutus sirkuit untuk setiap klien lainnya. Ini adalah wawasan
spesifikasi kunci yang menghindari kelas bug "percobaan ulang membabi buta
pada 400 Bad Request".

## Lapisan percobaan ulang dengan anggaran {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* batas atas percobaan ulang/dtk */ 100);
// `new` HANYA menerima batas percobaan; backoff dan anggaran adalah langkah
// builder, bukan argumen konstruktor.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Backoff eksponensial: percobaan ulang ke-*i* menunggu `2^i × backoff_base_ms`,
dibatasi pada `backoff_max_ms`. `RetryBudget` opsional adalah ember token
bersama yang mencegah *badai percobaan ulang* — ketika setiap upstream
terdegradasi, mencoba ulang hanya memperparah pemadaman. Konfigurasi
umumnya adalah 10% dari RPS aktif sebagai ruang gerak; anggaran melakukan
`refill` secara berkala melalui tugas pewaktu.

### Kelayakan percobaan ulang {#retryability}

Secara default lapisan ini meneruskan permintaan non-idempoten seperti POST
satu kali dan mengembalikan respons upstream-nya, termasuk status dan badan.
Untuk permintaan idempoten seperti GET, HTTP 502, 503, dan 504 serta galat
dalam kategori `Transient` atau `Upstream` memenuhi syarat untuk upaya lain.
Lapisan memeriksa anggaran bersama sebelum menunggu backoff. Jika anggaran
kosong, lapisan mengembalikan galat upstream terakhir. Untuk HTTP 503 galat
tersebut adalah `WeftError.UpstreamIo("upstream 503")`. Percobaan ulang yang
berhasil mengembalikan respons upstream yang baru.

## Pembatasan laju {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // retry-after untuk respons 429

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Tiga algoritma klasik, semuanya mengimplementasikan `RateLimiter`:

| Pembatas | Semantik | Kasus penggunaan |
|----------|----------|------------------|
| `TokenBucket` | Kapasitas *C*, laju pengisian ulang *R* — mengizinkan lonjakan hingga *C*, laju jangka panjang *R* | Batas adil dengan lonjakan yang ditoleransi (kunci API) |
| `LeakyBucket` | Pengurasan laju-tetap melalui antrean berkapasitas *C* — menghaluskan keluaran menjadi tepat *R* req/dtk | Pembentukan egress, pencocokan laju keluar |
| `SlidingWindow` | *N* peristiwa dalam *W* detik terakhir dengan perputaran yang dihaluskan | Kuota "*N* per menit" yang ketat, tanpa lonjakan |

Parameter `cost` memungkinkan pemanggil membebankan operasi yang tidak
seragam: misalnya `try_admit(cost = 10)` untuk titik akhir berat
memungkinkan satu permintaan mengonsumsi sepuluh token dari ember yang sama.

### Pembatas berkunci {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Sebarkan satu pembatas per kunci — per-IP, per-pengguna-terautentikasi,
per-token-API. Ruang kunci dibatasi oleh kapasitas di dalam peta ditambah
kebijakan pengusiran LRU sehingga pemanggil berbahaya tidak dapat menghabiskan
memori dengan kunci-kunci baru.

## Komposisi dalam alur pipa Weft {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` adalah PROTOKOL (`core/net/weft/service.vr`) dan tidak
    // memiliki `builder`; tipe yang menyusun lapisan adalah `ServiceBuilder`,
    // dan ia membungkus layanan TERDALAM — di sini penangan yang MEMILIKI
    // pool — lalu memanggil `build()`.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Setiap `Layer` mengimplementasikan protokol yang sama (membungkus `Handler`,
menghasilkan `Handler` baru), sehingga urutan penumpukan di atas dibaca
dari *dalam ke luar*: batasi laju terlebih dahulu, lalu putus sirkuit, lalu
coba ulang, lalu akhirnya penangan yang mengenai pool upstream.

API lapisan menggunakan deklarasi berikut:

* lapisan pembatas laju adalah **`RateLimitLayer`**
  (`core/net/weft/backpressure.vr`), dibangun dengan
  `new(rate_per_sec, burst)`. `RateLimiter` adalah PROTOKOL yang
  diimplementasikan oleh `TokenBucket` dan kawan-kawannya, dan tidak
  memiliki konstruktor `token_bucket`;
* `RetryLayer.new` menerima **satu** argumen, `max_attempts`. Backoff dan
  anggaran adalah metode builder — `.with_backoff(base_ms, max_ms)` dan
  `.with_budget(..)` — bukan parameter posisional, dan pembungkusnya adalah
  `Maybe.Some`, bukan `Some` telanjang;
* **`UpstreamPool` bukanlah sebuah lapisan.** Ia tidak memiliki `as_layer`,
  dan memasukkannya ke dalam tumpukan salah menggambarkan arsitekturnya:
  pool adalah sumber daya yang dipegang oleh penangan terdalam, bukan
  pembungkus di sekitarnya. Sebuah lapisan membungkus `Handler`; pool adalah
  tempat penangan yang dibungkus akhirnya mengirimkan byte.

## Catatan kinerja {#performance-notes}

| Operasi | Biaya |
|---------|-------|
| `TokenBucket.try_admit` | 1 × fetch-sub atomik + pembacaan jam — ~15 ns |
| Lewatan `CircuitBreaker` (keadaan Closed) | 1 × pemuatan atomik — ~5 ns |
| `UpstreamPool.acquire` (hit) | 1 × Mutex + pop FIFO — ~80 ns |
| `UpstreamPool.acquire` (miss, buka TCP baru) | dibatasi oleh OS — 0,1 ms hingga 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) — 1 pemuatan atomik / entri |

Semua atomik menggunakan `MemoryOrdering.AcqRel` pada jalur konsumsi dan
`Release` pada jalur pengisian ulang — cukup untuk mencegah pengurutan ulang
tanpa membebani jalur panas dengan `SeqCst`.

## Keterbatasan {#deferred}

| Fitur | Status |
|-------|--------|
| Maglev / hashing konsisten | Belum diimplementasikan |
| Power-of-two-choices | Belum diimplementasikan |
| Multipleksing HTTP/2 per koneksi upstream | Belum diimplementasikan — satu permintaan per koneksi TCP |
| Penyerahan KTLS / `io_uring send-zc` | Belum diimplementasikan |
| Kesehatan pasif berbasis pengamat | Hook internal terpasang; permukaan publik belum stabil |

## Lihat juga {#see-also}

- [`stdlib/net/weft`](/id/docs/stdlib/net/weft/overview) — kerangka kerja
  reverse-proxy yang lebih luas tempat primitif ini berada.
- [`stdlib/net`](/id/docs/stdlib/net) — lapisan dasar TCP, TLS, HTTP.
- [`stdlib/metrics`](/id/docs/stdlib/metrics) — setiap lapisan di sini
  mengekspos penghitung / histogram bergaya Prometheus untuk visibilitas.
