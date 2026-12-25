---
title: "Zaman aşımları, yeniden denemeler, devre kesiciler, bölmeler"
description: Kararsız uzak servislere karşı zarif hata yönetimi örüntüleri.
locale: "tr"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/tr/docs/cookbook/resilience"
---

# Dayanıklılık {#resilience}

Dayanıklı istemciler için beş temel yapı taşı bir araya gelir:

- **Zaman aşımı (Timeout)** — sonunda vazgeç.
- **Yeniden deneme (Retry)** — geri çekilmeden sonra yeniden dene.
- **Devre kesici (Circuit breaker)** — sağlıksız bir servisi zorlamayı durdur.
- **Bölme (Bulkhead)** — arızalanan alt sistemleri sağlıklı olanlardan yalıt.
- **Hız sınırlayıcı (Rate limiter)** — giden istek sıklığına üst sınır koy.

Bu sayfa her birini tek tek, ardından da nasıl üst üste yığılacağını gösterir.

## 1. Zaman aşımları {#1-timeouts}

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

`timeout(duration, future)`, içteki gelecek (future) `duration` süresinde
tamamlanmadıysa onu iptal eder ve `Result<F.Output, TimeoutError>`
döndürür. İptal işbirlikçidir — iptalin tetiklendiği yer içteki geleceğin
kendi `.await` noktalarıdır.

### Son tarih yayılımı {#deadline-propagation}

**Son tarih (deadline)**, çağrı başına taze bir zaman aşımı yerine tüm
çağrı zincirinin bitmesi gereken mutlak zamandır. RPC zincirlerinde
kullanışlıdır:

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
        let user = lookup_user(req.id).await?;      // son tarihi görür
        let orders = fetch_orders(user.id).await?;  // son tarihi görür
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

Bir `Deadline` bağlamı, tek bir bütçeyi iç içe çağrılar arasında dağıtır.
En dıştaki çağrı bunu ayarlar; her iç çağrı buna uyar.

## 2. Üstel geri çekilme ile yeniden deneme {#2-retry-with-exponential-backoff}

Asenkron işlemler için `core.async.backoff.Backoff` ile birlikte
`core.async.timer.sleep` kullanın:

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

Eşzamanlı (synchronous) işlemler için standart kütüphane şunları da sağlar:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) ve
  `retry_with_strategy(operation, options)` (ayrıca `retry`, `retry_jittered`,
  `retry_linear` ve `retry_immediate`).
- `core.async`: Eşzamanlı `fn() -> Result<T, Text>` kapanışları için
  `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  ve `execute_with_retry_config(op, config)`.

### Jitter (rastgele gecikme) {#jitter}

`Backoff.exponential_full_jitter` veya `Backoff.exponential_decorrelated`
(eşzamanlı yeniden denemeler için `RetryBackoff.ExponentialJitter`) tercih
edin. Jitter olmadan, aynı anda hata alan *N* istemcinin tümü aynı anda
yeniden dener ve sunucuyu boğar. Jitter ile her istemci yeniden denemesini
pencere boyunca dağıtır.

### Yeniden deneme yüklemi {#retry-predicate}

Kalıcı hataların yeniden denemeleri tüketmek yerine hızlıca hata vermesi
için hataları filtreleyin:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // kalıcı 4xx / yeniden denenemez durum
        _ => false,
    }
}
```

4xx yanıtları (429 hariç) genellikle kalıcı bir çağıran hatasına işaret
eder; bunları yeniden denemeyin.

## 3. Devre kesici {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, `core.async` tarafından yeniden
dışa aktarılır), `is_call_allowed`, `record_success` ve `record_failure`
üzerinde durum makinesini değiştirir (üçü de `&mut self` alır). Görevler
arasında paylaşırken `Shared<Mutex<CircuitBreaker>>` içine sarın ve herhangi
bir `.await` öncesinde kilidi serbest bırakın:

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

Weft HTTP işleyicileri için `core.net.proxy.circuit_breaker.CircuitBreakerLayer`,
kilitsiz (lock-free) atomik bir ara katman sarmalayıcısı sağlar
(`CircuitBreakerLayer.new(5, 30_000, 2)` veya `CircuitBreakerLayer.default()`).

Durum makinesi:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N başarısızlık
    Open --> HalfOpen: bekleme süresi doldu
    HalfOpen --> Closed: başarı
    HalfOpen --> Open: başarısızlık
```

- **Closed**: çağrılar akar; başarısızlıklar `failure_count` sayacını artırır.
- **Open**: `reset_timeout_ms` geçene kadar çağrılar hızlıca başarısız olur.
- **HalfOpen**: `half_open_max_calls` kadar deneme çağrısı kabul edilir;
  bir başarı **Closed** durumuna döndürürken, herhangi bir başarısızlık
  yeniden **Open** durumuna geçirir.

Eşikleri SLO’nuza uyacak şekilde ayarlayın. `CircuitBreakerConfig.new(5, 30_000, 1)`
beş başarısızlıktan sonra devreyi açar, **HalfOpen** durumuna geçmeden
önce 30 sn bekler ve aynı anda bir deneme çağrısını kabul eder.

## 4. Bölme (bulkhead) — yalıtım {#4-bulkhead-isolation}

Bölme, bir alt sistemin tüm kaynakları tüketmesini önleyen bir eşzamanlılık
üst sınırıdır. Asenkron kodda `core.async.semaphore.AsyncSemaphore`
kullanın (`core.sync.semaphore.Semaphore` ise iş parçacığı engelleyen
karşılığıdır):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // aynı anda en fazla 20 DB çağrısı
let ai_sem = AsyncSemaphore.new(2);     // en fazla 2 AI çağrısı (pahalı)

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

`AsyncSemaphore` paylaşılan durumunu zaten dahili olarak yönetir ve
bırakıldığında (drop) izni iade eden bir RAII `SemaphorePermit` verir.
`ai_sem` olmadan, yavaş özetleme çağrılarındaki bir patlama veritabanı
işleyicilerini aç bırakabilirdi. Onunla birlikte, fazla çağrılar izin
beklerken veritabanı tarafı yanıt vermeye devam eder.

## 5. Hız sınırlayıcı {#5-rate-limiter}

`RateLimiter` tek bir eşzamanlı yönteme sahip bir protokoldür ve standart
kütüphane `core.net.proxy.rate_limit` içinde somut uygulamalar sunar:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` önce patlama kapasitesini, ikinci
olarak dolum hızını alır; dolayısıyla "10 patlama ile saniyede 100" ifadesi
`TokenBucket.new(10_u64, 100_u64)` olur:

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
            sleep(wait).await;          // çağıran hız ayarlama politikasını seçer
            Http.send(req).await
        }
    }
}
```

`try_admit` kesinlikle bir karardır — asla engellemez, kuyruğa almaz
veya bir görevi park etmez. Kova boş olduğunda, bir sonraki jetonun
kullanılabilir olmasına kadar geçecek süreyi bildiren
`RateDecision.NotNow(Duration)` döndürür; böylece uyuma, yük atma veya
HTTP 429 ile hızlıca hata verme kararını size bırakır. Asenkron görevler
arasında paylaşıldığında sınırlayıcıyı `Shared<Mutex<TokenBucket>>` ile
koruyun ve `sleep(wait).await` öncesinde kilidi serbest bırakın.

`LeakyBucket.new(capacity, rate_per_s)` ve
`SlidingWindow.new(limit, window_ms)` çıktı yumuşatma ve kayan pencere
sayımı için aynı protokolü uygular; `KeyedRateLimiter` sınırlayıcıları
anahtara göre dağıtır.

## Tam yığın — her şeyi birleştirme {#the-full-stack-composing-everything}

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
        // Her denemeyi (yeniden denemeler dahil) hız sınırla
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Devre kesici korumalı çağrıyı saran deneme başına zaman aşımı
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

İçten dışa: **devre kesici → deneme başına zaman aşımı → yeniden deneme → hız sınırı**.
Hız sınırlayıcıyı her denemede kontrol etmek, yeniden deneme fırtınalarının
giden bütçeniz içinde kalmasını sağlar. Her denemenin etrafına `timeout`
koymak her denemeye kendi bütçesini verir; tek bir uçtan uca son tarihe
gereksinim duyduğunuzda bunun yerine tüm `loop` yapısını `timeout` ile
sarın.

## İptal uyumlu çalışır {#cancellation-plays-nicely}

Beş temel yapı taşının tümü Verum’un yapılandırılmış iptaliyle işbirliği
içinde çalışır:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Zaman aşımında: her iki çağrı da iptal edilir; uyumalar, zaman aşımları ve
// yeniden denemeler bir sonraki .await noktasında iptale uyar.
```

## Gözlemlenebilirlik {#observability}

Dayanıklılık telemetrisini standart `Metrics` bağlamı
(`core.context.standard.Metrics`) üzerinden yayınlayın:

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

`try_admit` her `RateDecision.NotNow(_)` döndürdüğünde veya bir yeniden
deneme tetiklendiğinde bir sayacı artırın
(`Metrics.increment("upstream.rate_limited")`) ve `Metrics` bağlamını pano
dışa aktarıcınıza yönlendirin (bkz. [`stdlib/context`](/tr/docs/stdlib/context)).

## Dayanıklılık kodunu test etme {#testing-resilience-code}

Gerçek ağ trafiği olmadan birim testlerinde devre kesici geçişlerini
deterministik olarak doğrulayın:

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

Uçtan uca asenkron testler için `provide ... in { ... }` aracılığıyla
`Clock` ve `Http` için taslak (stub) uygulamalar sağlayın; böylece son
tarihler ve hata kipleri gerçek duvar saati uykuları olmadan yeniden
üretilebilir olur.

## Ayrıca bakınız {#see-also}

- **[`stdlib/async`](/tr/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP istemcisi](/tr/docs/cookbook/http-client)** — gerçek istekler
  üzerinde yeniden denemeler.
- **[TCP](/tr/docs/cookbook/tcp)** — alt düzey soket dayanıklılığı için.
- **[Zamanlayıcı](/tr/docs/cookbook/scheduler)** — görev düzeyinde bölme
  bileşimi.
- **[Performans](/tr/docs/guides/performance)** — dayanıklılık ve kuyruk
  gecikmesi karşılaştırması.
