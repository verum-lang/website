---
sidebar_position: 39
title: "core.net.proxy — Perangkat bantu reverse-proxy L7"
description: "Pool koneksi upstream, pemeriksaan kesehatan aktif, penyeimbang beban (round-robin, random, weighted least-conn), pemutus sirkuit bergaya Hystrix, lapisan coba ulang dengan anggaran, dan pembatas laju token/leaky/sliding-window."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus pada 6 dari 7 rangkaian dalam core-tests/net/proxy (payung, upstream_pool, loadbalancer, circuit_breaker, health_check, dan retry); rate_limit meluluskan rangkaian regresinya sementara rangkaian unitnya masih terblokir pada batasan generik Hash di KeyedRateLimiter.from_fn. Fikstur jam langsung dan transpor upstream serta paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/id/docs/stdlib/proxy"
---

# `core.net.proxy` — Perangkat Bantu Reverse-Proxy L7 {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` adalah separuh *ketahanan terkomposisi* dari tumpukan
reverse-proxy Verum (**Cincin 5 — domain** dalam `core/rings.toml`). Di mana
[`core.net.weft`](/id/docs/stdlib/net/weft/overview) menyediakan kerangka kerja
server HTTP (perutean, alur pipa middleware, tipe permintaan/respons, manajemen
koneksi), `core.net.proxy` menyediakan blok penyusun ketahanan yang dibutuhkan
oleh gerbang API dan bidang data service-mesh: pool upstream, pemeriksaan
kesehatan aktif, penyeimbang beban, pemutus sirkuit, lapisan coba ulang dengan
anggaran, dan pembatas laju mandiri.

Setiap primitif dapat digunakan sendiri — misalnya, membungkus klien backend
dengan `CircuitBreakerLayer` atau menegakkan kuota per pemanggil dengan
`TokenBucket` — dan tipe lapisannya tersusun langsung di dalam tumpukan
middleware Weft melalui `core.net.weft.service.{Layer, ServiceBuilder}`.

## Memilih primitif proxy {#choosing-a-proxy-primitive}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Penggunaan ulang aliran TCP menganggur per asal (origin) dengan lease terbatas dan penggusuran TTL | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Probe latar belakang berkala dan status kesehatan atomik bersama | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Mendistribusikan permintaan ke seluruh upstream sehat (round-robin, random, weighted least-conn) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Mengisolasi backend bermasalah dengan pemutus sirkuit tiga-status terbuka/setengah-terbuka/tertutup | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Mencoba ulang kegagalan sementara di bawah anggaran bersama dan kebijakan idempotensi | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Menegakkan kuota penerimaan per permintaan atau per kunci (token, leaky, sliding window) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Perutean server HTTP lengkap, ekstraktor, dan alur pipa middleware | [`core.net.weft`](/id/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Mulai cepat {#quick-start}

Definisikan backend upstream dan izinkan permintaan melalui pembatas laju token-bucket:

```verum
mount core.net.proxy.upstream_pool.Upstream;
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket, CHEAP_COST};
mount core.time.instant.Instant;

fn main() {
    let backend = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("api-primary")
        .with_weight(2);
    let _ = backend;

    let mut bucket = TokenBucket.new(10_u64, 5_u64);
    assert(bucket.try_admit(CHEAP_COST, Instant.now()) is RateDecision.Admit);
}
```

## Tata letak modul {#module-layout}

| Submodul | Jalur mount | Tipe kunci & peran |
| --- | --- | --- |
| Pool upstream | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — penggunaan ulang TCP menganggur per asal (origin) |
| Pemeriksaan kesehatan | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Penyeimbang beban | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Pemutus sirkuit | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — pemutus kegagalan tiga-status |
| Coba ulang | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Pembatasan laju | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Pool koneksi upstream (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream` mengidentifikasi suatu asal (origin) melalui `(scheme, host, port)`
beserta `name` yang dapat dibaca manusia dan `weight` penjadwalan opsional
(bawaan `1`). `PartialEq` membandingkan `(scheme, host, port)` sehingga mengubah
`name` atau `weight` tidak mengubah kunci pool.

`UpstreamPool.acquire(&upstream)` mengambil aliran TCP menganggur baru untuk asal
tersebut atau membuka `TcpStream` baru secara asinkron dengan mutex pool
dilepaskan. `ConnectionLease` afin yang dikembalikan memiliki aliran tersebut
secara eksklusif hingga dilepaskan atau ditutup secara eksplisit.

```verum
mount core.net.http.{HttpPoolConfig};
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

async fn checkout_upstream() -> Result<(), Text> {
    let origin = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("backend-a")
        .with_weight(2);

    let cfg = HttpPoolConfig.new()
        .with_max_idle(20)
        .with_max_per_host(4);
    let pool = UpstreamPool.new(cfg);

    let mut lease = pool.acquire(&origin).await?;
    let _stream = lease.stream_mut();

    // Melepaskan `lease` mengembalikan aliran ke pool.
    // Setelah galat protokol, buang alih-alih mengembalikan:
    lease.close();
    Result.Ok(())
}
```

### Semantik retensi pool {#pool-retention-semantics}

- `UpstreamPool.default()` menyimpan hingga 100 aliran menganggur secara total, 10 per asal, dan mengedaluwarsakan aliran menganggur setelah 90 detik (dengan masa hidup maksimum tak terbatas bila `max_lifetime_ms <= 0`).
- Kapasitas nol (`max_idle <= 0`, `max_per_host <= 0`, atau `idle_timeout_ms <= 0`) menonaktifkan retensi.
- Ketika suatu asal mencapai batas per-host-nya, pengembalian koneksi akan menggusur aliran menganggur tertua untuk asal tersebut. Ketika batas global penuh untuk suatu asal yang berada di bawah batas per-host-nya, aliran masuk ditutup saat dilepaskan.
- `acquire` membuang entri yang usia menganggurnya mencapai `idle_timeout_ms` atau usia sejak pembukaannya mencapai `max_lifetime_ms` (keduanya diukur pada `Instant` monotonik).
- `idle_count(&origin)` melaporkan aliran menganggur yang saat ini tersimpan untuk asal tersebut. Terapkan TLS secara terpisah apabila suatu asal memerlukan transpor terenkripsi.

## Pemeriksaan kesehatan (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker` memasangkan `Upstream` dan `ProxyHealthStatus` bersama
(dikloning melalui `status.clone_handle()` agar penyeimbang beban mengamati
atomik yang sama) dengan kebijakan `HealthCheck` (`Disabled`, `Active { ... }`,
atau `Passive { ... }`).

Pemanggil menyediakan transpor yang mengimplementasikan `HealthProbe`:

```verum
public type HealthProbe is protocol {
    async fn probe(
        &self,
        upstream: &Upstream,
        path: &Text,
        timeout_ms: Int,
    ) -> Result<Bool, HealthCheckError>;
};
```

- Kembalikan `Result.Ok(true)` untuk respons 2xx yang sehat, `Result.Ok(false)` untuk status HTTP yang tidak sehat, dan `Result.Err(HealthCheckError)` (`Connect(Text)`, `Timeout`, `InvalidResponse`) untuk kegagalan tingkat transpor.
- `ActiveHealthChecker.tick(&probe)` menaikkan `probes_attempted()`, menjalankan satu probe, mencatat hasilnya melalui `record_outcome`, dan mengembalikan galat transpor ke pemanggil.
- `ActiveHealthChecker.run(&probe)` berulang setiap `period_ms`, memperlakukan galat transpor sebagai probe yang gagal agar gangguan jaringan sementara tidak menghentikan perulangan. `stop()` meminta penghentian anggun. Kebijakan `Disabled` dan `Passive` langsung kembali dari `run`.
- `HealthCheck.active(period_ms, path)` menggunakan batas waktu `1000` ms, menandai upstream tidak sehat setelah `3` kegagalan beruntun, dan memulihkannya setelah `2` keberhasilan beruntun.

## Penyeimbangan beban (`loadbalancer`) {#load-balancing-loadbalancer}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    public upstream: Upstream,
    public health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Kebijakan | Aturan pemilihan | Kapan digunakan |
| --- | --- | --- |
| `RoundRobin` | Kursor atomik modulo ukuran pool, memindai entri sehat pertama | Beban seragam di antara upstream homogen |
| `Random` | Offset deterministik dari `req_salt` pasokan pemanggil, memindai entri sehat | Beban miring tanpa perebutan kursor bersama |
| `WeightedLeastConn` | Meminimalkan `(in_flight * 1000) / max(weight, 1)` di antara entri sehat | Armada berkapasitas campuran atau latensi permintaan bervariasi |

`LbPool.pick(req_salt)` mengembalikan `Maybe<Int>` yang mengindeks `entries`,
atau `Maybe.None` ketika pool kosong atau tidak memiliki entri sehat.
`LbPool.entry(index)` meminjam `&UpstreamEntry` (mengembalikan `Maybe.None`
untuk indeks di luar jangkauan). Panggil `entry.mark_acquire()` saat mengirim
permintaan dan `entry.mark_release()` saat permintaan selesai.

:::note{title="Catatan spesialisasi native"}
Di bawah interpreter, penandaan entri memperbarui pemilihan berbobot berikutnya
sesuai harapan. Spesialisasi AOT macOS native dari penghitung atomik bersama
di dalam `LbPool.new` saat ini menunjukkan keterbatasan codegen.
:::

## Pemutus sirkuit (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures >= failure_threshold
    Open --> HalfOpen: now - opened_at >= reset_timeout_ms
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: failure count reaches threshold
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    5,       // failure_threshold
    10_000,  // reset_timeout_ms
    3,       // success_threshold (disimpan; HalfOpen saat ini menutup setelah 1 probe berhasil)
);
```

### Klasifikasi kegagalan {#failure-classification}

`CircuitBreakerHandler` memperlakukan pemanggilan sebagai kegagalan jika dan hanya jika:

- Handler internal mengembalikan `Result.Err(e)` di mana `e.category().is_retryable()` bernilai `true` (`Transient` atau `Upstream`), atau
- Status responsnya adalah `502`, `503`, atau `504`.

Respons klien `4xx` **tidak** dihitung sebagai kegagalan pemutus sirkuit,
sehingga mencegah permintaan klien yang salah bentuk memicu pemutus bagi
pemanggil lain. Saat terbuka, permintaan gagal cepat dengan
`WeftError.Overloaded` tanpa menyentuh handler internal.

## Lapisan coba ulang dengan anggaran (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // batas atas coba ulang per jendela isi ulang
// RetryLayer.new hanya menerima max_attempts; backoff dan budget adalah langkah pembangun.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Backoff eksponensial**: percobaan ke-*i* (dimulai pada `1` untuk coba ulang pertama) menunggu `2^i * backoff_base_ms`, dibatasi pada `backoff_max_ms` (bawaan: dasar `50` ms, maks `5_000` ms).
- **Anggaran coba ulang**: `RetryBudget` menggunakan penghitung atomik bersama (`try_consume` / `refill`) sehingga pemadaman seluruh armada tidak dapat memicu badai coba ulang. Jadwalkan tugas pengatur waktu berkala untuk memanggil `budget.refill()`. Jika anggaran habis sebelum jeda tidur coba ulang, lapisan segera mengembalikan galat upstream terakhir (`WeftError.UpstreamIo("upstream 503")` untuk HTTP 503, atau `WeftError.Overloaded` jika tidak ada yang tercatat).
- **Idempotensi**: secara bawaan (`NonIdempotentPolicy.Disabled`), hanya metode HTTP idempoten (`Method.is_idempotent()`) yang dicoba ulang; metode non-idempoten seperti `POST` diteruskan sekali. Aktifkan coba ulang berkunci-idempotensi dengan `.with_idempotency_key_retry()` (memeriksa `idempotency-key`) atau `.with_idempotency_header(name)`.

## Pembatasan laju (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` menyediakan tiga algoritma pembatasan laju pemilik
tunggal (`&mut self`) menggunakan aritmetika mikrodetik bilangan bulat:

| Pembatas | Konstruktor | Semantik | Kasus penggunaan |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Mengisi ulang pada `rate_per_s` hingga `capacity`; lonjakan hingga `capacity` | Batas adil dengan lonjakan terbatas (kunci API) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Menguras volume antrean pada laju tetap `rate_per_s` | Pembentukan egress dan perataan lalu lintas keluar |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Estimasi bergulir berbobot dua-ember dalam ruang dan waktu O(1) | Kuota ketat per jendela tanpa lonjakan |

```verum
mount core.net.proxy.rate_limit.{
    RateLimiter, RateDecision, TokenBucket, CHEAP_COST, HEAVY_COST,
};
mount core.time.instant.{Instant};

fn check_quota(bucket: &mut TokenBucket) -> Bool {
    let now = Instant.now();
    match bucket.try_admit(HEAVY_COST, now) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_retry_after) => false,
    }
}
```

:::note{title="Kepemilikan dan konkurensi"}
`TokenBucket`, `LeakyBucket`, dan `SlidingWindow` adalah tipe pemilik tunggal
`&mut self` tanpa atomik atau kunci internal. Saat berbagi satu pembatas di
seluruh tugas konkuren, bungkuslah di dalam `Shared<Mutex<TokenBucket>>`, atau
gunakan `core.net.weft.backpressure.RateLimitLayer` untuk lapisan middleware
ember-token atomik bebas kunci.
:::

### Pembatas berkunci (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` secara malas membuat pembatas independen
per kunci (seperti IP klien, *tenant*, atau token API) pada penerimaan pertama
dan membatasi kardinalitas kunci dalam waktu O(1) melalui
[`core.collections.lru.LruCache<K, L>`](/id/docs/stdlib/collections#caches):

```verum
public const DEFAULT_MAX_KEYS: Int = 65_536;

public type LimiterFactory<L> is protocol {
    fn build(&self) -> L;
};

public type KeyedRateLimiter<K: Hash + Eq, L> is {
    limiters: LruCache<K, L>,
    factory:  KeyedFactory<L>,
};
```

| Metode | Tanda tangan | Perilaku |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Membangun pembatas berkunci dengan kapasitas `DEFAULT_MAX_KEYS` (`65_536`) |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Membangun pembatas berkunci dengan batas LRU eksplisit (`max_keys < 1` dijepit ke `1`) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Membangun pembatas berkunci dari fungsi pembangun biasa tanpa membungkus `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(memerlukan `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Memperbarui keterbaruan (*recency*) dan mendelegasikan ke pembatas yang ada melalui `LruCache.get_mut`; secara malas membangun pembatas baru untuk kunci yang belum terlihat, menggusur kunci yang paling lama tidak digunakan saat mencapai `max_keys` |
| `len` / `keys` | `fn(&self) -> Int` | Mengembalikan jumlah kunci aktif yang saat ini dipertahankan |
| `max_keys` | `fn(&self) -> Int` | Mengembalikan kapasitas kunci LRU yang dikonfigurasi |
| `evictions` | `fn(&self) -> UInt64` | Mengembalikan jumlah kumulatif kunci yang digusur oleh tekanan kapasitas LRU |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Memeriksa keanggotaan tanpa mengubah keterbaruan |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Menghapus `key` seketika; mengembalikan `true` jika sebelumnya ada |
| `clear` | `fn(&mut self)` | Membuang semua kunci terlacak dan mengatur ulang urutan LRU sambil mempertahankan `evictions()` |

```verum
mount core.net.proxy.rate_limit.{
    KeyedRateLimiter, TokenBucket, RateDecision, CHEAP_COST,
};
mount core.time.instant.{Instant};

fn make_bucket() -> TokenBucket {
    TokenBucket.new(10_u64, 5_u64)
}

fn admit_client(client_ip: Text) -> Bool {
    let mut limiter: KeyedRateLimiter<Text, TokenBucket> =
        KeyedRateLimiter.from_fn(make_bucket, 4_096);
    match limiter.try_admit(client_ip, CHEAP_COST, Instant.now()) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_) => false,
    }
}
```

Seperti pembatas mandiri, `KeyedRateLimiter` adalah tipe pemilik tunggal `&mut self`;
bungkus dalam `Shared<Mutex<KeyedRateLimiter<K, L>>>` ketika dibagikan di
antara tugas konkuren.

## Komposisi dalam alur pipa Weft {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` menerima setiap lapisan **berdasarkan referensi** (`&L`)
dan membungkus handler dari dalam ke luar:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.handler.{Handler};
mount core.net.weft.backpressure.{RateLimitLayer, RateLimitHandler};
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer, CircuitBreakerHandler};
mount core.net.proxy.retry.{RetryLayer, RetryHandler, RetryBudget};

fn build_proxy<H: Handler<Error = core.net.weft.error.WeftError>>(
    inner: H,
) -> RetryHandler<CircuitBreakerHandler<RateLimitHandler<H>>> {
    let rate_limit = RateLimitLayer.new(1_000, 1_000);
    let breaker = CircuitBreakerLayer.new(5, 10_000, 3);
    let retry = RetryLayer.new(3)
        .with_backoff(25, 1_000)
        .with_budget(RetryBudget.new(100));

    ServiceBuilder.new(inner)
        .layer(&rate_limit)
        .layer(&breaker)
        .layer(&retry)
        .build()
}
```

Batas arsitektural utama saat menyusun lapisan:

- **Lapisan pembatas laju vs protokol**: `core.net.weft.backpressure.RateLimitLayer` (`RateLimitLayer.new(rate_per_sec, burst)`) adalah `Layer` Weft atomik. `core.net.proxy.rate_limit.RateLimiter` adalah protokol `&mut self` mandiri yang diimplementasikan oleh `TokenBucket`, `LeakyBucket`, dan `SlidingWindow`.
- **`ServiceBuilder.layer` meminjam `&L`**: ikat setiap lapisan sebelum meneruskan `&layer` ke `.layer(&layer)`.
- **`UpstreamPool` bukanlah lapisan**: simpan `UpstreamPool` di dalam implementasi `Handler` terdalam Anda; lapisan middleware membungkus handler alih-alih membungkus pool.

## Profil konkurensi & biaya {#concurrency-cost-profile}

| Komponen | Model sinkronisasi | Biaya jalur panas |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Pemilik tunggal `&mut self` (tanpa atomik) | Aritmetika bilangan bulat + `Instant` pasokan pemanggil |
| `KeyedRateLimiter.try_admit` | Pemilik tunggal `&mut self` (bungkus dalam `Shared<Mutex<...>>` untuk berbagi) | Rata-rata O(1) sentuhan `LruCache.get_mut` + penggusuran LRU O(1) saat kapasitas penuh |
| `RateLimitLayer` (`weft.backpressure`) | Perulangan CAS atomik bebas kunci (`AcqRel` / `Acquire`) | Isi ulang atomik sub-token + penarikan CAS |
| `CircuitBreakerLayer` | Atomik bersama (`Acquire` / `Release` / `AcqRel`) | Pembacaan `SystemTime.now()` + pemuatan status atomik saat `Closed` |
| `RetryBudget.try_consume` | `AtomicInt` bersama (`AcqRel` fetch-sub, pulihkan saat underflow) | Satu RMW atomik per percobaan coba ulang |
| `UpstreamPool.acquire` (hit) | `Mutex<IdlePool>` + pop tumpukan | Perolehan/pelepasan kunci + pemeriksaan usia monotonik |
| `UpstreamPool.acquire` (miss) | Dial berjalan di luar mutex | Dibatasi oleh penyambungan TCP OS |
| `LbPool.pick` (`WeightedLeastConn`) | `AtomicInt` per entri (`Acquire`) | Pemindaian linear O(upstreams) |

## Keterbatasan yang diketahui {#deferred}

| Fitur | Keadaan saat ini |
| --- | --- |
| Hashing konsisten / Maglev & power-of-two-choices | Belum diimplementasikan |
| Multipleksing HTTP/2 per koneksi upstream | Belum diimplementasikan — `UpstreamPool` menyewakan satu aliran TCP pada satu waktu |
| Peningkatan TLS di dalam `UpstreamPool` | Hanya TCP polos; bungkus aliran yang disewa dengan `core.net.tls.TlsStream` |
| Serah terima splice zero-copy KTLS / `io_uring` | Belum diimplementasikan |
| Pemeriksaan kesehatan pasif berbasis pengamat | Konfigurasi data tersedia (`HealthCheck.Passive`); pengkabelan pengamat lalu lintas langsung belum lengkap |

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `core.net.proxy` (payung) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (rangkaian regresi lulus; pengujian unit `KeyedRateLimiter.from_fn` tetap terblokir pada inferensi `Hash` generik) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## Lihat juga {#see-also}

- [`core.net.weft`](/id/docs/stdlib/net/weft/overview) — server HTTP bertipe dan kerangka kerja middleware.
- [`core.net.weft.backpressure`](/id/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, `RateLimitLayer` atomik, `LoadShedLayer`, `CoDelLayer`, dan `WfqLayer`.
- [`core.net`](/id/docs/stdlib/net) — lapisan dasar TCP, UDP, DNS, TLS 1.3, dan HTTP.
- [`core.metrics`](/id/docs/stdlib/metrics) — penghitung, pengukur, dan histogram untuk telemetri proxy.
