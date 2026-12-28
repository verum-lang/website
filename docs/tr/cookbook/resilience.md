---
title: "Zaman aşımları, yeniden denemeler, devre kesiciler, bölmeler"
description: "Kararsız uzak servislere karşı zarif hata yönetimi örüntüleri — zaman aşımları, üstel geri çekilme, devre kesiciler, bölmeler ve sınırlı anahtarlı hız sınırlayıcılar."
locale: "tr"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/tr/docs/cookbook/resilience"
---

# Dayanıklılık {#resilience}

Sağlam istemciler ve servisler için beş temel yapı taşı bir araya gelir:

- **Zaman aşımı (Timeout)** — sonunda vazgeç.
- **Yeniden deneme (Retry)** — rastgele gecikmeli (jitter) geri çekilmeden sonra yeniden dene.
- **Devre kesici (Circuit breaker)** — sağlıksız bir yukarı akış servisini zorlamayı durdur.
- **Bölme (Bulkhead)** — arızalanan alt sistemleri sağlıklı olanlardan yalıt.
- **Hız sınırlayıcı (Rate limiter)** — giden veya istemci başına istek sıklığına üst sınır koy.

Bu sayfa önce her yapı taşını tek tek, ardından da hepsinin nasıl üst üste yığılacağını gösterir.

## Hızlı Başlangıç {#quick-start}

Dış ağ bağımlılıkları olmadan Verum'un yerleşik geri basınç (backpressure) ve
uyarlanabilir eşzamanlılık katmanlarını doğrudan çalıştırın:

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

## Paylaşılan HTTP arayüzü ve hata türü {#shared-http-seam-and-error-type}

`core.context.standard` genel bir `Http` bağlamı sunmaz; uygulamalar genellikle üretimde `core.net.Http1Client`, testlerde ise bellek içi bir taslak (stub) tarafından desteklenen ince bir `context Http` bildirir ve yanında bir alan hata toplam türü tanımlar:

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

## 1. Zaman aşımları {#1-timeouts}

`core.net.http.Response` dönmeden önce gövdesini arabelleğe alır, dolayısıyla yükü okumak (`resp.into_body()` veya `resp.body_bytes()`) eşzamanlıdır (senkrondur). Eşzamansız HTTP çağrısının kendisini `core.async.timeout` ile sarmalayın:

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

`timeout(duration, future)`, içteki gelecek (future) `duration` süresinde tamamlanmazsa onu iptal eder ve `Result<F.Output, TimeoutError>` döndürür. İptal iş birliğine dayalıdır — içteki geleceğin `.await` noktalarında tetiklenir.

### Son tarih yayılımı {#deadline-propagation}

**Son tarih (deadline)**, her çağrı için sıfırdan verilen bir zaman aşımı yerine tüm çağrı zincirinin bitmesi gereken mutlak zamandır. Bir `Deadline` bağlamı bildirin, `provide` deyimiyle somut bir sağlayıcı bağlayın ve alt akış çağrılarında kalan bütçeyi okuyun:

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

    let user = lookup_user(&req).await?;        // Deadline'ı gözlemler
    let orders = fetch_orders(user.id).await?;  // Deadline'ı gözlemler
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

`Deadline` bağlamı tek bir bütçeyi iç içe çağrılara dağıtır: en dıştaki işleyici onu `provide` ile ayarlar ve her alt akış çağrılanı kalan süreye uyar.

## 2. Üstel geri çekilme ile yeniden deneme {#2-retry-with-exponential-backoff}

Eşzamansız işlemler için `core.async.backoff.Backoff` ile `core.async.timer.sleep` yapılarını eşleştirin:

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

Eşzamanlı işlemler için standart kütüphane ayrıca şunları sağlar:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) ve
  `retry_with_strategy(operation, options)` (ayrıca `retry`, `retry_jittered`,
  `retry_linear` ve `retry_immediate`).
- `core.async`: Eşzamanlı `fn() -> Result<T, Text>` kapamaları için
  `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  ve `execute_with_retry_config(op, config)`.

### Jitter (rastgele gecikme) {#jitter}

`Backoff.exponential_full_jitter` veya `Backoff.exponential_decorrelated`
(ya da eşzamanlı yeniden denemeler için `RetryBackoff.ExponentialJitter`)
tercih edin. Jitter olmadan aynı anda başarısız olan *N* istemci tamamen
eşzamanlı olarak yeniden dener ve iyileşmekte olan yukarı akış servisindeki
yükü büyütür.

### Yeniden deneme yüklemi {#retry-predicate}

Kalıcı hataların yeniden deneme hakkı harcamak yerine hızla başarısız olması
için hataları süzün:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // kalıcı 4xx / yeniden denenemez durum
        _ => false,
    }
}
```

4xx yanıtları (`429` hariç) genellikle kalıcı bir çağıran hatasını gösterir;
bunları yeniden denemeyin.

## 3. Devre kesici {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, `core.async` üzerinden yeniden dışa
aktarılır), `is_call_allowed`, `record_success` ve `record_failure` çağrılarında
durum makinesini değiştirir (üçü de `&mut self` alır). Görevler arasında
paylaşırken `Shared<Mutex<CircuitBreaker>>` içine sarın ve herhangi bir
`.await` noktasından önce kilidi serbest bırakın:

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

Weft HTTP işleyicileri için `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
kilitsiz (lock-free) atomik bir ara katman sarmalayıcısı sağlar
(`CircuitBreakerLayer.new(5, 30_000, 2)` veya `CircuitBreakerLayer.default()`).

Durum makinesi:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N failures
    Open --> HalfOpen: cooldown elapsed
    HalfOpen --> Closed: success
    HalfOpen --> Open: failure
```

- **Closed**: çağrılar geçer; hatalar `failure_count` sayacını artırır.
- **Open**: `reset_timeout_ms` dolana kadar çağrılar hızla reddedilir.
- **HalfOpen**: en fazla `half_open_max_calls` deneme çağrısına izin verilir;
  bir başarı **Closed** durumuna döndürürken herhangi bir başarısızlık
  yeniden **Open** durumuna geçirir.

Devre kesicinin geçerli `CircuitState` durumunu ve ardışık hata sayacını
istediğiniz zaman `breaker.state()` ve `breaker.failure_count()` ile
inceleyin (veya yapılandırılmış eşiklerini `breaker.configuration()`
üzerinden inceleyin).
`CircuitBreakerConfig.new(5, 30_000, 1)` beş hatadan sonra devreyi açar,
**HalfOpen** durumuna geçmeden önce 30 sn bekler ve aynı anda bir deneme
çağrısına izin verir.

## 4. Bölme (bulkhead) — yalıtım {#4-bulkhead-isolation}

Bölme (bulkhead), yavaş bir alt sistemin sağlıklı olanları aç bırakmasını
önleyen bir eşzamanlılık üst sınırıdır. Eşzamansız kodda
`core.async.semaphore.AsyncSemaphore` kullanın
(`core.sync.semaphore.Semaphore` iş parçacığı engelleyen eşdeğeridir):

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

`AsyncSemaphore` paylaşılan durumunu dahili olarak yönetir ve bırakıldığında
(drop) serbest kalan bir RAII `SemaphorePermit` verir. `db_sem` (örneğin 20
izin) ile `ai_sem` (örneğin 2 izin) bölmelerini ayırmak, yavaş özetleme
çağrılarındaki ani bir artışın veritabanı eşzamanlılığını tüketmesini engeller.

## 5. Hız sınırlayıcı {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`), `RateDecision` döndüren tek bir
eşzamanlı yönteme sahip bir protokoldür:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Tek anahtarlı belirteç kovası, sızan kova ve kayan pencere {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` ilk olarak patlama (burst) kapasitesini,
ikinci olarak dolum hızını alır; dolayısıyla "10 patlama ile saniyede 100"
ifadesi `TokenBucket.new(10_u64, 100_u64)` şeklinde yazılır:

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
            sleep(wait).await;          // çağıran hız düzenleme politikasını seçer
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` hiçbir zaman engellemez veya bir görevi park etmez. Kova boş
olduğunda `RateDecision.NotNow(Duration)` döndürür; böylece çağıranlar uyuyup
beklemeye, yük atmaya veya HTTP `429` döndürmeye karar verir. Eşzamansız
görevler arasında paylaşıldığında sınırlayıcıyı `Shared<Mutex<TokenBucket>>`
ile koruyun ve `sleep(wait).await` öncesinde kilidi bırakın.

`LeakyBucket.new(capacity, rate_per_s)` çıktıyı sabit bir boşaltma hızına
düzgünleştirir; `SlidingWindow.new(limit, window_ms)` ise `limit` üzerinde
patlamalara izin vermeden katı iki kovalı kayan pencere üst sınırları uygular.

### `KeyedRateLimiter` ile sınırlı anahtar başına hız sınırlama {#bounded-per-key-rate-limiting-with-keyedratelimiter}

IP başına, kullanıcı başına veya API anahtarı başına kotalar için
`KeyedRateLimiter<K, L>` (`core.net.proxy.rate_limit`) anahtar başına tembel
olarak bir sınırlayıcı oluşturur ve belleği O(1) LRU önbelleğiyle sınırlar
(`DEFAULT_MAX_KEYS = 65_536`).

Bunu ya `KeyedRateLimiter.from_fn(builder, max_keys)` aracılığıyla düz bir
kurucu işleviyle ya da `KeyedRateLimiter.new(factory)` /
`KeyedRateLimiter.with_max_keys(factory, max_keys)` aracılığıyla kutulanmış
bir `Heap<dyn LimiterFactory<L>>` ile oluşturun:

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

Etkin anahtar tablosunu şu yöntemlerle inceleyin ve yönetin:

| Yöntem | Amaç |
| --- | --- |
| `try_admit(key, cost, now)` | `key` için izin verir veya reddeder; dolduğunda en az son kullanılan anahtarı çıkararak tembel olarak bir sınırlayıcı oluşturur. |
| `keys()` / `len()` | Şu anda izlenen anahtar sayısı. |
| `max_keys()` | Yapılandırılmış LRU kapasite üst sınırı (`DEFAULT_MAX_KEYS` değeri `65_536`dır). |
| `evictions()` | LRU kapasite baskısı nedeniyle çıkarılan anahtarların kümülatif `UInt64` sayısı. |
| `contains_key(&key)` | `key` değerinin şu anda önbellekte olup olmadığını denetler. |
| `remove(&key)` / `clear()` | Tek bir anahtarı açıkça düşürür veya önbelleği sıfırlar (`evictions()` sayacını korur). |

## Tam yığın — her şeyi birleştirme {#the-full-stack-composing-everything}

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
        // Her denemeyi (yeniden denemeler dahil) hız sınırına tabi tut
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

İçten dışa: **devre kesici → deneme başına zaman aşımı → yeniden deneme → hız sınırı**.
Hız sınırlayıcıyı her denemede kontrol etmek yeniden deneme fırtınalarını giden
bütçeniz içinde tutar. Her denemeyi `timeout` ile sarmak her denemeye kendi
bütçesini verir; tek bir uçtan uca son tarihe ihtiyacınız olduğunda tüm
`loop` döngüsünü `timeout` ile sarın.

## İptal uyumlu çalışır {#cancellation-plays-nicely}

Beş ilkelin tamamı yapılandırılmış iptal ile iş birliği içinde çalışır:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Zaman aşımında: her iki çağrı da bir sonraki .await noktasında temiz biçimde iptal olur.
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

`try_admit` her `RateDecision.NotNow(_)` döndürdüğünde veya bir yeniden deneme
tetiklendiğinde bir sayaç artırın (`Metrics.increment("upstream.rate_limited")`)
ve kardinalite doygunluğunu erken yakalamak için `KeyedRateLimiter` üzerinde
`limiters.evictions()` değerini izleyin. Bkz. [`stdlib/context`](/tr/docs/stdlib/context).

## Dayanıklılık kodunu test etme {#testing-resilience-code}

Canlı ağ trafiği olmadan birim testlerinde devre kesici geçişlerini
belirlenimci (deterministik) olarak doğrulayın:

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

Uçtan uca eşzamansız testler için `provide Clock = mock_clock, Http = mock_http { ... }`
(deyim bloğu biçimi) ile `Clock` ve `Http` taslak uygulamalarını kurun; böylece
son tarihler ve hata kipleri gerçek zamanlı beklemeler olmadan belirlenimci olur.

## Ayrıca bakınız {#see-also}

- **[`stdlib/async`](/tr/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP istemcisi](/tr/docs/cookbook/http-client)** — gerçek isteklerde yeniden denemeler.
- **[HTTP sunucusu](/tr/docs/cookbook/http-server)** — sunucu tarafında geri basınç ve ara katman katmanları.
- **[TCP](/tr/docs/cookbook/tcp)** — daha alt düzey soket dayanıklılığı.
- **[Zamanlayıcı](/tr/docs/cookbook/scheduler)** — görev düzeyinde bölme (bulkhead) bileşimi.
- **[Başarım](/tr/docs/guides/performance)** — dayanıklılık ve kuyruk gecikmesi dengesi.
