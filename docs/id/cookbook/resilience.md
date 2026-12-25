---
title: Batas waktu, percobaan ulang, pemutus sirkuit, sekat isolasi
description: Pola untuk kegagalan yang anggun terhadap layanan jarak jauh yang tidak stabil.
locale: "id"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/id/docs/cookbook/resilience"
---

# Ketahanan {#resilience}

Lima primitif tersusun untuk membangun klien yang tangguh:

- **Batas waktu (Timeout)** — menyerah pada waktunya.
- **Percobaan ulang (Retry)** — mencoba lagi setelah jeda tunda (backoff).
- **Pemutus sirkuit (Circuit breaker)** — berhenti membombardir layanan yang tidak sehat.
- **Sekat isolasi (Bulkhead)** — mengisolasi subsistem yang gagal dari subsistem yang sehat.
- **Pembatas laju (Rate limiter)** — membatasi frekuensi permintaan keluar.

Halaman ini membahas masing-masing secara terpisah lalu menunjukkan cara
menumpuknya bersama.

## 1. Batas waktu {#1-timeouts}

```verum
mount core.async.{timeout};
mount core.net.http.{HttpError, Response};
mount core.net.url.{Url};

async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(Result.Ok(resp)) => resp.body().await.map_err(Error.from),
        Result.Ok(Result.Err(e))   => Result.Err(Error.from(e)),
        Result.Err(_)              => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` membatalkan future di dalamnya jika belum selesai
hingga `duration` dan mengembalikan `Result<F.Output, TimeoutError>`.
Pembatalan bersifat kooperatif — titik `.await` milik future di dalamnya adalah
tempat pembatalan terjadi.

### Propagasi tenggat waktu {#deadline-propagation}

**Tenggat waktu (deadline)** adalah waktu absolut saat seluruh rantai panggilan
harus selesai, bukan batas waktu baru per panggilan. Berguna dalam rantai RPC:

```verum
mount core.async.{timeout};
mount core.context.standard.{Clock, Database};
mount core.time.{Duration, Instant};

context Deadline {
    fn get() -> Instant;
}

async fn handle(req: Request) -> Result<Response, Error>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // melihat deadline
        let orders = fetch_orders(user.id).await?;  // melihat deadline
        Result.Ok(compose(user, orders))
    }
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, Error>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(Error.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(Error.Deadline),
    }
}
```

Konteks `Deadline` mendistribusikan satu anggaran tunggal ke seluruh panggilan
bersarang. Panggilan terluar menetapkannya; setiap panggilan di dalamnya
mematuhinya.

## 2. Percobaan ulang dengan backoff eksponensial {#2-retry-with-exponential-backoff}

Untuk operasi asinkron, gunakan `core.async.backoff.Backoff` bersama
`core.async.timer.sleep`:

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};

async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match fetch_body(url).await {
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

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`), dan
  `retry_with_strategy(operation, options)` (beserta `retry`, `retry_jittered`,
  `retry_linear`, dan `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  dan `execute_with_retry_config(op, config)` untuk penutup (closure) sinkron
  `fn() -> Result<T, Text>`.

### Jitter {#jitter}

Utamakan `Backoff.exponential_full_jitter` atau
`Backoff.exponential_decorrelated` (atau `RetryBackoff.ExponentialJitter`
untuk percobaan ulang sinkron). Tanpa jitter, *N* klien yang gagal pada saat
yang sama akan mencoba ulang pada saat yang sama pula, membanjiri server.
Dengan jitter, setiap klien menyebarkan percobaan ulangnya di sepanjang jendela
waktu.

### Predikat percobaan ulang {#retry-predicate}

Saring galat agar kegagalan permanen langsung gagal alih-alih menghabiskan
percobaan ulang:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // 4xx permanen / status yang tidak dapat dicoba ulang
        _ => false,
    }
}
```

Respons 4xx (kecuali 429) biasanya menandakan bug pemanggil yang permanen;
jangan coba ulang respons tersebut.

## 3. Pemutus sirkuit {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, diekspor ulang dari `core.async`)
memutasi mesin statusnya pada `is_call_allowed`, `record_success`, dan
`record_failure` (ketiganya menerima `&mut self`). Bungkus dengan
`Shared<Mutex<CircuitBreaker>>` saat membagikannya antar tugas, dan lepaskan
kunci sebelum setiap `.await`:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(Error.CircuitOpen);
    }

    match fetch_body(url).await {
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

Untuk penangan HTTP Weft, `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
menyediakan pembungkus middleware atomik bebas-kunci
(`CircuitBreakerLayer.new(5, 30_000, 2)` atau `CircuitBreakerLayer.default()`).

Mesin status:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N failures
    Open --> HalfOpen: cooldown elapsed
    HalfOpen --> Closed: success
    HalfOpen --> Open: failure
```

- **Closed**: panggilan mengalir; kegagalan menambah `failure_count`.
- **Open**: panggilan gagal cepat hingga `reset_timeout_ms` berlalu.
- **HalfOpen**: hingga `half_open_max_calls` panggilan uji coba diizinkan masuk;
  keberhasilan mengembalikan status ke **Closed**, sedangkan kegagalan apa pun
  mengembalikan status ke **Open**.

Sesuaikan ambang batasnya agar selaras dengan SLO Anda.
`CircuitBreakerConfig.new(5, 30_000, 1)` memutus setelah lima kegagalan,
menunggu 30 dtk sebelum memasuki **HalfOpen**, dan mengizinkan satu panggilan
uji coba pada satu waktu.

## 4. Sekat isolasi — isolasi {#4-bulkhead-isolation}

Sekat isolasi (bulkhead) adalah batas konkurensi yang mencegah satu subsistem
menghabiskan seluruh sumber daya. Gunakan `core.async.semaphore.AsyncSemaphore`
dalam kode asinkron (`core.sync.semaphore.Semaphore` adalah padanannya yang
memblokir utas):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // maks 20 panggilan DB bersamaan
let ai_sem = AsyncSemaphore.new(2);     // maks 2 panggilan AI (mahal)

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, Error>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let rows = Database.query(sql, List.new()).map_err(Error.from)?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(Response.new(summary))
}
```

`AsyncSemaphore` sudah mengelola status bersamanya secara internal dan
memberikan `SemaphorePermit` RAII yang mengembalikan izin saat di-drop. Tanpa
`ai_sem`, lonjakan panggilan peringkasan yang lambat dapat membuat penangan
basis data kelaparan sumber daya. Dengan `ai_sem`, panggilan berlebih menunggu
izin sementara sisi basis data tetap responsif.

## 5. Pembatas laju {#5-rate-limiter}

`RateLimiter` adalah protokol dengan satu metode sinkron, dan pustaka standar
menyertakan implementasi konkretnya di `core.net.proxy.rate_limit`:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` menerima kapasitas lonjakan terlebih
dahulu dan laju pengisian ulang di urutan kedua, jadi "100/dtk dengan lonjakan
10" adalah `TokenBucket.new(10_u64, 100_u64)`:

```verum
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

let mut limiter = TokenBucket.new(10_u64, 100_u64);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // pemanggil memilih kebijakan pengaturan tempo
            Http.send(req).await
        }
    }
}
```

`try_admit` murni berupa keputusan — ia tidak pernah memblokir, mengantrekan,
atau memarkir tugas. Ketika ember kosong, ia mengembalikan
`RateDecision.NotNow(Duration)` yang memberi tahu berapa lama hingga token
berikutnya tersedia, menyerahkan kepada Anda untuk memilih apakah akan tidur,
membuang beban, atau langsung gagal dengan HTTP 429. Ketika dibagikan antar
tugas asinkron, lindungi pembatas dengan `Shared<Mutex<TokenBucket>>` dan
lepaskan kunci sebelum `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` dan
`SlidingWindow.new(limit, window_ms)` mengimplementasikan protokol yang sama
untuk penghalusan keluaran dan penghitungan jendela geser; `KeyedRateLimiter`
menyebarkan pembatas per kunci.

## Tumpukan lengkap — menyusun semuanya {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Url,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<Bytes, Error>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 5.secs())
        .with_max_attempts(3);

    loop {
        // Batasi laju setiap percobaan (termasuk percobaan ulang)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Batas waktu per percobaan yang membungkus panggilan berpenjaga pemutus sirkuit
        let attempt = match timeout(10.secs(), call_breaker(breaker, url)).await {
            Result.Ok(res) => res,
            Result.Err(_)  => Result.Err(Error.Timeout),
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

Dari dalam ke luar: **pemutus sirkuit → batas waktu per percobaan → percobaan
ulang → pembatas laju**. Memeriksa pembatas laju pada setiap percobaan
memastikan badai percobaan ulang tetap berada dalam anggaran lalu lintas keluar
Anda. Menempatkan `timeout` di sekitar setiap percobaan memberi setiap upaya
anggarannya masing-masing; bungkus seluruh `loop` dalam `timeout` sebagai
gantinya ketika Anda membutuhkan satu tenggat waktu ujung ke ujung.

## Pembatalan bekerja sama dengan baik {#cancellation-plays-nicely}

Kelima primitif bekerja secara kooperatif dengan pembatalan terstruktur Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Saat timeout: kedua panggilan dibatalkan; tidur, batas waktu, dan percobaan ulang
// mematuhi pembatalan pada titik .await berikutnya.
```

## Observabilitas {#observability}

Kirimkan telemetri ketahanan melalui konteks standar `Metrics`
(`core.context.standard.Metrics`):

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

Tambahkan penghitung setiap kali `try_admit` mengembalikan
`RateDecision.NotNow(_)` atau percobaan ulang terpicu
(`Metrics.increment("upstream.rate_limited")`), dan arahkan `Metrics` ke
pengekspor dasbor Anda (lihat [`stdlib/context`](/id/docs/stdlib/context)).

## Menguji kode ketahanan {#testing-resilience-code}

Verifikasi transisi pemutus sirkuit secara deterministik dalam pengujian unit
tanpa lalu lintas jaringan nyata:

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

Untuk pengujian asinkron ujung ke ujung, sediakan implementasi tiruan untuk
`Clock` dan `Http` melalui `provide ... in { ... }` agar tenggat waktu dan mode
kegagalan dapat direproduksi tanpa jeda waktu jam dinding.

## Lihat juga {#see-also}

- **[`stdlib/async`](/id/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP client](/id/docs/cookbook/http-client)** — percobaan ulang pada
  permintaan nyata.
- **[TCP](/id/docs/cookbook/tcp)** — untuk ketahanan soket tingkat lebih rendah.
- **[Scheduler](/id/docs/cookbook/scheduler)** — komposisi sekat isolasi pada
  tingkat tugas.
- **[Performance](/id/docs/guides/performance)** — ketahanan vs. latensi ekor.
