---
title: Batas waktu, percobaan ulang, pemutus sirkuit, sekat isolasi
description: "Pola untuk kegagalan yang anggun terhadap layanan jarak jauh yang tidak stabil — batas waktu, backoff eksponensial, pemutus sirkuit, sekat isolasi, dan pembatas laju berkunci terbatas."
locale: "id"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/id/docs/cookbook/resilience"
---

# Ketahanan {#resilience}

Lima primitif tersusun untuk membangun klien dan layanan yang tangguh:

- **Batas waktu (Timeout)** — menyerah pada waktunya.
- **Percobaan ulang (Retry)** — mencoba lagi setelah jeda tunda (*backoff*) dengan *jitter*.
- **Pemutus sirkuit (Circuit breaker)** — berhenti membombardir layanan hulu yang tidak sehat.
- **Sekat isolasi (Bulkhead)** — mengisolasi subsistem yang gagal dari subsistem yang sehat.
- **Pembatas laju (Rate limiter)** — membatasi frekuensi permintaan keluar atau per klien.

Halaman ini menampilkan setiap primitif secara terpisah lalu menumpuknya bersama-sama.

## Mulai cepat {#quick-start}

Jalankan lapisan tekanan balik (*backpressure*) dan konkurensi adaptif bawaan
Verum secara langsung tanpa dependensi jaringan eksternal:

```verum
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};

fn main() {
    let limiter = RateLimitLayer.new(50, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);

    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    print(f"resilience ok: limit={vegas.current_limit()}, retry_after={shed.retry_after_seconds}");
}
```

## Lapisan HTTP bersama dan tipe galat {#shared-http-seam-and-error-type}

`core.context.standard` tidak menyertakan konteks `Http` global; aplikasi biasanya mendeklarasikan `context Http` tipis yang didukung oleh `core.net.Http1Client` di produksi dan *stub* dalam memori pada pengujian, bersama tipe jumlah (*sum type*) galat domain:

```verum
mount core.collections.list.{List};
mount core.net.http.{HttpError, Request, Response};

context Http {
    async fn send(req: Request) -> Result<Response, HttpError>;
}

type ServiceError is
    | Timeout
    | Deadline
    | CircuitOpen
    | Overloaded
    | Http(HttpError)
    | Status(Int)
    | Database(Text);
```

## 1. Batas waktu {#1-timeouts}

`core.net.http.Response` menyangga (*buffer*) badannya sebelum kembali, sehingga membaca muatannya (`resp.into_body()` atau `resp.body_bytes()`) bersifat sinkron. Bungkus panggilan HTTP asinkron itu sendiri dalam `core.async.timeout`:

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.net.http.{Request};

async fn call_with_budget(url: Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    match timeout(5.secs(), Http.send(Request.get(url))).await {
        Result.Ok(Result.Ok(resp)) => {
            if resp.is_success() {
                Result.Ok(resp.into_body())
            } else {
                Result.Err(ServiceError.Status(resp.status_code().code()))
            }
        }
        Result.Ok(Result.Err(e)) => Result.Err(ServiceError.Http(e)),
        Result.Err(_)            => Result.Err(ServiceError.Timeout),
    }
}
```

`timeout(duration, future)` membatalkan *future* di dalamnya jika belum selesai pada `duration` dan mengembalikan `Result<F.Output, TimeoutError>`. Pembatalan bersifat kooperatif — pembatalan terjadi pada titik `.await` milik *future* di dalamnya.

### Propagasi tenggat waktu {#deadline-propagation}

**Tenggat waktu (deadline)** adalah waktu absolut saat seluruh rantai panggilan harus selesai, bukan batas waktu baru per panggilan. Deklarasikan konteks `Deadline`, ikat penyedia konkret melalui pernyataan `provide`, dan baca sisa anggaran di panggilan hilir:

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.context.standard.{Clock, Database};
mount core.net.http.{Response};
mount core.net.weft.handler.{WeftRequest};
mount core.time.{Duration, Instant};

context Deadline {
    fn get(&self) -> Instant;
}

type FixedDeadline is {
    at: Instant,
};

implement Deadline for FixedDeadline {
    fn get(&self) -> Instant { self.at }
}

async fn handle(req: WeftRequest) -> Result<Response, ServiceError>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = FixedDeadline { at: deadline };

    let user = lookup_user(&req).await?;        // mengamati Deadline
    let orders = fetch_orders(user.id).await?;  // mengamati Deadline
    Result.Ok(compose(user, orders))
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, ServiceError>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(ServiceError.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(ServiceError.Deadline),
    }
}
```

Konteks `Deadline` mendistribusikan satu anggaran di seluruh panggilan bersarang: penangan terluar mengaturnya dengan `provide`, dan setiap pemanggil hilir mematuhi sisa anggaran yang ada.

## 2. Percobaan ulang dengan backoff eksponensial {#2-retry-with-exponential-backoff}

Untuk operasi asinkron, pasangkan `core.async.backoff.Backoff` dengan `core.async.timer.sleep`:

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};

async fn robust(url: &Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match call_with_budget(url.clone()).await {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

Untuk operasi sinkron, pustaka standar juga menyediakan:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`, `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`), dan `retry_with_strategy(operation, options)` (ditambah `retry`, `retry_jittered`, `retry_linear`, dan `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)` dan `execute_with_retry_config(op, config)` untuk *closure* sinkron `fn() -> Result<T, Text>`.

### Jitter {#jitter}

Utamakan `Backoff.exponential_full_jitter` atau `Backoff.exponential_decorrelated` (atau `RetryBackoff.ExponentialJitter` untuk percobaan ulang sinkron). Tanpa *jitter*, *N* klien yang gagal pada saat bersamaan akan mencoba ulang secara serempak, sehingga memperbesar beban pada layanan hulu yang sedang pulih.

### Predikat percobaan ulang {#retry-predicate}

Saring galat agar kegagalan permanen langsung gagal alih-alih menghabiskan jatah percobaan ulang:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // status 4xx permanen / tidak dapat dicoba ulang
        _ => false,
    }
}
```

Respons 4xx (kecuali `429`) biasanya menandakan galat pemanggil yang permanen; jangan mencoba ulang respons tersebut.

## 3. Pemutus sirkuit {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, diekspor ulang dari `core.async`) memutasi mesin statusnya pada `is_call_allowed`, `record_success`, dan `record_failure` (ketiganya menerima `&mut self`). Bungkus dalam `Shared<Mutex<CircuitBreaker>>` saat dibagikan antar tugas, dan lepaskan kunci sebelum `.await` apa pun:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.collections.list.{List};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Text)
    -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(ServiceError.CircuitOpen);
    }

    match call_with_budget(url.clone()).await {
        Result.Ok(v) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_success();
            Result.Ok(v)
        }
        Result.Err(e) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_failure();
            Result.Err(e)
        }
    }
}
```

Untuk penangan HTTP Weft, `core.net.proxy.circuit_breaker.CircuitBreakerLayer` menyediakan pembungkus *middleware* atomik bebas-kunci (`CircuitBreakerLayer.new(5, 30_000, 2)` atau `CircuitBreakerLayer.default()`).

Mesin status:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N kegagalan
    Open --> HalfOpen: masa jeda berlalu
    HalfOpen --> Closed: berhasil
    HalfOpen --> Open: gagal
```

- **Closed**: panggilan mengalir; kegagalan menambah `failure_count`.
- **Open**: panggilan gagal cepat hingga `reset_timeout_ms` berlalu.
- **HalfOpen**: hingga `half_open_max_calls` panggilan uji coba diizinkan; keberhasilan mengembalikan ke **Closed**, sedangkan kegagalan apa pun memicu kembali ke **Open**.

Periksa `CircuitState` pemutus sirkuit saat ini dan penghitung kegagalan beruntunnya kapan saja melalui `breaker.state()` dan `breaker.failure_count()` (atau periksa ambang batas yang dikonfigurasinya melalui `breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` memutus setelah lima kegagalan, menunggu 30 detik sebelum memasuki **HalfOpen**, dan mengizinkan satu panggilan uji coba pada satu waktu.

## 4. Sekat isolasi — isolasi {#4-bulkhead-isolation}

Sekat isolasi (*bulkhead*) adalah batas konkurensi yang mencegah satu subsistem yang lambat membuat subsistem yang sehat kehabisan sumber daya. Gunakan `core.async.semaphore.AsyncSemaphore` dalam kode asinkron (`core.sync.semaphore.Semaphore` adalah padanan pemblokir utasnya):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database, QueryResult};
mount core.net.http.{Response};
mount core.net.weft.response_ext.{resp_json};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, ServiceError>;
}

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, ServiceError>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let rows = Database.query(sql, List.new())
        .map_err(|msg| ServiceError.Database(msg))?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(resp_json(summary.to_json()))
}
```

`AsyncSemaphore` mengelola status bersamanya secara internal dan menyerahkan `SemaphorePermit` RAII yang dilepaskan saat *drop*. Mengisolasi `db_sem` (misalnya 20 izin) dari `ai_sem` (misalnya 2 izin) memastikan lonjakan panggilan peringkasan yang lambat tidak dapat menghabiskan konkurensi basis data.

## 5. Pembatas laju {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`) adalah protokol dengan satu metode sinkron yang mengembalikan `RateDecision`:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Ember token berkunci-tunggal, ember bocor, dan jendela geser {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` menerima kapasitas lonjakan (*burst capacity*) terlebih dahulu lalu laju pengisian ulang kedua, sehingga "100/dtk dengan lonjakan 10" adalah `TokenBucket.new(10_u64, 100_u64)`:

```verum
mount core.async.timer.{sleep};
mount core.net.http.{Request, Response};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

async fn outbound(req: Request, limiter: &mut TokenBucket)
    -> Result<Response, ServiceError>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await.map_err(ServiceError.Http),
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // pemanggil memilih kebijakan pengatur laju
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` tidak pernah memblokir atau memarkir tugas. Ketika ember kosong, fungsi ini mengembalikan `RateDecision.NotNow(Duration)` agar pemanggil memutuskan apakah akan tidur, membuang beban (*load shedding*), atau mengembalikan HTTP `429`. Saat dibagikan lintas tugas asinkron, lindungi pembatas dengan `Shared<Mutex<TokenBucket>>` dan lepaskan kunci sebelum `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` meratakan keluaran ke laju pengurasan yang stabil, dan `SlidingWindow.new(limit, window_ms)` menegakkan batas jendela geser dua-ember secara ketat tanpa lonjakan melebihi `limit`.

### Pembatasan laju per-kunci terbatas dengan `KeyedRateLimiter` {#bounded-per-key-rate-limiting-with-keyedratelimiter}

Untuk kuota per-IP, per-pengguna, atau per-kunci-API, `KeyedRateLimiter<K, L>` (`core.net.proxy.rate_limit`) menginstansiasi pembatas per kunci secara malas (*lazily*) dan membatasi memori dengan tembolok LRU O(1) (`DEFAULT_MAX_KEYS = 65_536`).

Konstruksi tipe ini baik dengan fungsi pembangun biasa melalui `KeyedRateLimiter.from_fn(builder, max_keys)` maupun dengan `Heap<dyn LimiterFactory<L>>` terkotak melalui `KeyedRateLimiter.new(factory)` / `KeyedRateLimiter.with_max_keys(factory, max_keys)`:

```verum
mount core.net.proxy.rate_limit.{
    CHEAP_COST, KeyedRateLimiter, RateDecision, TokenBucket,
};
mount core.time.{Instant};

fn build_tenant_limiter() -> KeyedRateLimiter<Text, TokenBucket> {
    KeyedRateLimiter.from_fn(
        || TokenBucket.new(20_u64, 100_u64),
        4_096,
    )
}

fn admit_tenant(
    limiters: &mut KeyedRateLimiter<Text, TokenBucket>,
    tenant_id: Text,
) -> RateDecision {
    limiters.try_admit(tenant_id, CHEAP_COST, Instant.now())
}
```

Periksa dan kelola tabel kunci aktif dengan:

| Metode | Tujuan |
| --- | --- |
| `try_admit(key, cost, now)` | Mengizinkan atau menolak `key`, membangun pembatas secara malas dan mengeluarkan kunci yang paling jarang digunakan saat penuh. |
| `keys()` / `len()` | Jumlah kunci yang sedang dilacak. |
| `max_keys()` | Batas kapasitas LRU terkonfigurasi (`DEFAULT_MAX_KEYS` adalah `65_536`). |
| `evictions()` | Hitungan kumulatif `UInt64` kunci yang dikeluarkan oleh tekanan kapasitas LRU. |
| `contains_key(&key)` | Memeriksa apakah `key` sedang disimpan di tembolok. |
| `remove(&key)` / `clear()` | Menghapus satu kunci secara eksplisit atau mereset tembolok (mempertahankan `evictions()`). |

## Tumpukan lengkap — mengomposisikan semuanya {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Text,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 5.secs())
        .with_max_attempts(3);

    loop {
        // Batasi laju tiap percobaan (termasuk percobaan ulang)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Batas waktu per percobaan yang membungkus panggilan terjaga pemutus sirkuit
        let attempt = match timeout(10.secs(), call_breaker(breaker, url)).await {
            Result.Ok(res) => res,
            Result.Err(_)  => Result.Err(ServiceError.Timeout),
        };

        match attempt {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

Dari dalam ke luar: **pemutus sirkuit → batas waktu per percobaan → percobaan ulang → pembatas laju**. Memeriksa pembatas laju pada setiap percobaan menjaga badai percobaan ulang tetap dalam anggaran keluar Anda. Membungkus setiap percobaan dalam `timeout` memberi setiap percobaan anggarannya sendiri; bungkus seluruh `loop` dalam `timeout` bila Anda memerlukan satu tenggat waktu ujung-ke-ujung.

## Pembatalan bekerja selaras {#cancellation-plays-nicely}

Kelima primitif bekerja sama dengan pembatalan terstruktur:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Saat timeout: kedua panggilan batal secara bersih pada titik .await berikutnya.
```

## Observabilitas {#observability}

Pancarkan telemetri ketahanan melalui konteks `Metrics` standar (`core.context.standard.Metrics`):

```verum
mount core.async.{CircuitBreaker, CircuitState};
mount core.context.standard.{Metrics};

fn report_breaker(breaker: &CircuitBreaker)
    using [Metrics]
{
    let state_code = match breaker.state {
        CircuitState.Closed   => 0.0,
        CircuitState.Open     => 1.0,
        CircuitState.HalfOpen => 2.0,
    };
    Metrics.gauge("upstream.breaker.state", state_code);
    Metrics.gauge("upstream.breaker.failures", breaker.failure_count as Float);
}
```

Tambahkan pencacah setiap kali `try_admit` mengembalikan `RateDecision.NotNow(_)` atau percobaan ulang terjadi (`Metrics.increment("upstream.rate_limited")`), dan pantau `limiters.evictions()` pada `KeyedRateLimiter` untuk mendeteksi kejenuhan kardinalitas sejak dini. Lihat [`stdlib/context`](/id/docs/stdlib/context).

## Menguji kode ketahanan {#testing-resilience-code}

Verifikasi transisi pemutus sirkuit secara deterministik dalam uji unit tanpa lalu lintas jaringan langsung:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig, CircuitState};

@test
fn breaker_trips_after_five_failures() {
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(5, 30_000, 1));

    for _ in 0..5 {
        assert(breaker.is_call_allowed());
        breaker.record_failure();
    }

    assert(breaker.state is CircuitState.Open);
    assert(!breaker.is_call_allowed());
}
```

Untuk uji asinkron ujung-ke-ujung, pasang implementasi *stub* dari `Clock` dan `Http` dengan `provide Clock = mock_clock, Http = mock_http { ... }` (bentuk blok pernyataan) sehingga tenggat waktu dan mode kegagalan bersifat deterministik tanpa tidur jam-dinding.

## Lihat juga {#see-also}

- **[`stdlib/async`](/id/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`, `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Klien HTTP](/id/docs/cookbook/http-client)** — percobaan ulang pada permintaan nyata.
- **[Server HTTP](/id/docs/cookbook/http-server)** — tekanan balik sisi server dan lapisan *middleware*.
- **[TCP](/id/docs/cookbook/tcp)** — ketahanan soket tingkat lebih rendah.
- **[Penjadwal](/id/docs/cookbook/scheduler)** — komposisi sekat isolasi pada tingkat tugas.
- **[Performa](/id/docs/guides/performance)** — ketahanan vs. latensi ekor (*tail latency*).
