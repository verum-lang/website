---
sidebar_position: 39
title: "core.net.proxy — L7 ters vekil sunucu araç takımı"
description: "Yukarı akış bağlantı havuzları, etkin sağlık denetimleri, yük dengeleyiciler (round-robin, rastgele, ağırlıklı en az bağlantı), Hystrix tarzı devre kesiciler, bütçeli yeniden deneme katmanları ve jetonlu/sızdıran/kayan pencereli hız sınırlayıcılar."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/net/proxy içindeki 7 paketten 6'sında geçer (şemsiye, upstream_pool, loadbalancer, circuit_breaker, health_check ve retry); rate_limit regresyon paketinden geçerken birim paketi KeyedRateLimiter.from_fn içindeki genel Hash kısıtına takılı kalmaya devam eder. Canlı saat ve yukarı akış aktarım fikstürleri ile yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/tr/docs/stdlib/proxy"
---

# `core.net.proxy` — L7 Ters Vekil Sunucu Araç Takımı {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy`, Verum'un ters vekil sunucu yığınının birleştirilebilir
dayanıklılık yarısıdır (`core/rings.toml` içinde **Halka 5 — domain**).
[`core.net.weft`](/tr/docs/stdlib/net/weft/overview) HTTP sunucu çatısını
(yönlendirme, ara yazılım ardışık düzeni, istek/yanıt türleri, bağlantı
yönetimi) sağlarken `core.net.proxy`, API ağ geçitlerinin ve servis ağı
veri düzlemlerinin gerektirdiği dayanıklılık yapı taşlarını sağlar: yukarı
akış havuzları, etkin sağlık denetimleri, yük dengeleyiciler, devre
kesiciler, bütçeli yeniden deneme katmanları ve tek başına hız
sınırlayıcılar.

Her ilkel tek başına kullanılabilir — örneğin bir arka uç istemcisini
`CircuitBreakerLayer` ile sarmalamak veya `TokenBucket` ile çağırıcı
başına kotaları uygulamak — ve katman türleri `core.net.weft.service.{Layer, ServiceBuilder}`
aracılığıyla bir Weft ara yazılım yığını içinde doğrudan birleşir.

## Bir vekil sunucu ilkeli seçme {#choosing-a-proxy-primitive}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| Sınırlı kiralamalar ve TTL ile çıkarma mekanizmasıyla kaynak başına boşta TCP akışı yeniden kullanımı | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Periyodik arka plan yoklamaları ve paylaşılan atomik sağlık durumu | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| İstekleri sağlıklı yukarı akışlara dağıtma (round-robin, rastgele, ağırlıklı en az bağlantı) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Başarısız arka uçları üç durumlu açık/yarı-açık/kapalı kesiciyle yalıtma | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Geçici hataları ortak bir bütçe ve eşgüçlülük (idempotency) ilkesi altında yeniden deneme | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| İstek başına veya anahtar başına kabul kotaları uygulama (jeton, sızdıran, kayan pencere) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Tam HTTP sunucu yönlendirmesi, çıkarıcılar ve ara yazılım ardışık düzenleri | [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Hızlı başlangıç {#quick-start}

Bir yukarı akış arka ucu tanımlayın ve bir jeton kovası (token-bucket) hız sınırlayıcısı üzerinden bir isteği kabul edin:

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

## Modül düzeni {#module-layout}

| Alt modül | Bağlama yolu | Temel türler ve rol |
| --- | --- | --- |
| Yukarı akış havuzu | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — kaynak başına boşta TCP yeniden kullanımı |
| Sağlık denetimleri | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Yük dengeleyici | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Devre kesici | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — üç durumlu hata kesicisi |
| Yeniden deneme | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Hız sınırlama | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Yukarı akış bağlantı havuzu (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream`, isteğe bağlı insan tarafından okunabilir bir `name` ve zamanlama
ağırlığı `weight` (varsayılan `1`) ile birlikte bir kaynağı `(scheme, host, port)`
üçlüsüyle tanımlar. `PartialEq`, `(scheme, host, port)` alanlarını
karşılaştırır; böylece `name` veya `weight` değerini değiştirmek havuz
anahtarını değiştirmez.

`UpstreamPool.acquire(&upstream)` o kaynak için taze bir boşta TCP akışı
kiralar veya havuz mutex'i serbest bırakılmış durumdayken eşzamansız olarak
yeni bir `TcpStream` açar. Döndürülen afin `ConnectionLease`, düşürülene
(drop) veya açıkça kapatılana kadar akışa münhasıran sahip olur.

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

    // Dropping `lease` returns the stream to the pool.
    // After a protocol error, discard instead of returning:
    lease.close();
    Result.Ok(())
}
```

### Havuz tutma anlambilimi {#pool-retention-semantics}

- `UpstreamPool.default()` toplamda en fazla 100, kaynak başına en fazla 10
  boşta akış tutar ve boşta akışları 90 saniye sonra sona erdirir
  (`max_lifetime_ms <= 0` olduğunda sınırsız azami yaşam süresiyle).
- Sıfır kapasite (`max_idle <= 0`, `max_per_host <= 0` veya
  `idle_timeout_ms <= 0`) tutmayı devre dışı bırakır.
- Bir kaynak konak başına üst sınırına ulaştığında, bir bağlantıyı geri
  vermek o kaynak için en eski boşta akışı çıkarır. Konak başına sınırının
  altındaki bir kaynak için genel üst sınır dolduğunda, gelen akış düşürme
  sırasında kapatılır.
- `acquire`, boşta kalma yaşı `idle_timeout_ms` değerine ulaşan veya
  açılıştan bu yana yaşı `max_lifetime_ms` değerine ulaşan girdileri atar
  (her ikisi de monotonik `Instant` üzerinden ölçülür).
- `idle_count(&origin)` o kaynak için şu anda saklanan boşta akışları
  bildirir. Bir kaynak şifreli aktarım gerektirdiğinde TLS'i ayrıca uygulayın.

## Sağlık denetimleri (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker`, bir `Upstream` ile paylaşılan bir `ProxyHealthStatus`
örneğini (yük dengeleyicilerin aynı atomikleri gözlemlemesi için
`status.clone_handle()` ile klonlanır) bir `HealthCheck` ilkesiyle
(`Disabled`, `Active { ... }` veya `Passive { ... }`) eşler.

Çağıranlar `HealthProbe` uygulayan bir aktarım sağlar:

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

- Sağlıklı bir 2xx yanıtı için `Result.Ok(true)`, sağlıksız bir HTTP durumu
  için `Result.Ok(false)` ve aktarım düzeyindeki hatalar için
  `Result.Err(HealthCheckError)` (`Connect(Text)`, `Timeout`, `InvalidResponse`)
  döndürün.
- `ActiveHealthChecker.tick(&probe)`, `probes_attempted()` sayacını artırır,
  bir yoklama çalıştırır, sonucu `record_outcome` aracılığıyla kaydeder ve
  aktarım hatalarını çağırana döndürür.
- `ActiveHealthChecker.run(&probe)`, geçici ağ hatalarının döngüyü
  durdurmaması için aktarım hatalarını başarısız yoklama olarak ele alarak
  `period_ms` aralığıyla döner. `stop()` zarif kapatma ister. `Disabled` ve
  `Passive` ilkeleri `run` içinden hemen döner.
- `HealthCheck.active(period_ms, path)`, `1000` ms zaman aşımı kullanır,
  ardışık `3` başarısızlıktan sonra yukarı akışı sağlıksız olarak işaretler
  ve ardışık `2` başarıdan sonra onu eski durumuna döndürür.

## Yük dengeleme (`loadbalancer`) {#load-balancing-loadbalancer}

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

| İlke | Seçim kuralı | Ne zaman kullanılır |
| --- | --- | --- |
| `RoundRobin` | Havuz boyutuna göre atomik imleç modülü, ilk sağlıklı girdiyi tarar | Türdeş yukarı akışlar arasında tekdüze yük |
| `Random` | Çağıran tarafından sağlanan `req_salt` üzerinden belirlenimci kaydırma, sağlıklıyı tarar | Paylaşılan imleç çekişmesi olmadan dengesiz yük |
| `WeightedLeastConn` | Sağlıklı girdiler genelinde `(in_flight * 1000) / max(weight, 1)` değerini en aza indirir | Karma kapasiteli filolar veya değişken istek gecikmesi |

`LbPool.pick(req_salt)`, `entries` dizinini gösteren `Maybe<Int>` döndürür;
havuz boşsa veya sağlıklı girdi yoksa `Maybe.None` döndürür.
`LbPool.entry(index)`, `&UpstreamEntry` ödünç alır (aralık dışı dizinler
için `Maybe.None` döndürür). Bir isteği gönderirken `entry.mark_acquire()`
ve tamamlandığında `entry.mark_release()` çağrısı yapın.

:::note{title="Yerel özelleştirme notu"}
Yorumlayıcı altında girdileri işaretlemek sonraki ağırlıklı seçimleri
beklendiği gibi günceller. `LbPool.new` içindeki paylaşılan atomik sayaçların
yerel macOS AOT özelleştirmesi şu anda bir kod üretimi sınırlaması
göstermektedir.
:::

## Devre kesici (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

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
    3,       // success_threshold (stored; HalfOpen currently closes after 1 probe success)
);
```

### Hata sınıflandırması {#failure-classification}

`CircuitBreakerHandler`, bir çağrıyı ancak ve ancak şu durumlarda başarısızlık
olarak değerlendirir:

- İç işleyici `e.category().is_retryable()` değerinin `true` (`Transient`
  veya `Upstream`) olduğu bir `Result.Err(e)` döndürdüyse veya
- Yanıt durumu `502`, `503` ya da `504` ise.

İstemci `4xx` yanıtları devre kesici hatası olarak **sayılmaz**; böylece
hatalı biçimlendirilmiş istemci isteklerinin diğer çağırıcılar için kesiciyi
tetiklemesi önlenir. Açıkken istekler iç işleyiciye dokunmadan
`WeftError.Overloaded` ile hızlı başarısız olur.

## Bütçeli yeniden deneme katmanı (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // ceiling retries per refill window
// RetryLayer.new takes only max_attempts; backoff and budget are builder steps.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Üstel geri çekilme**: *i*. deneme (ilk yeniden deneme için `1` ile
  başlar) `backoff_max_ms` ile sınırlandırılmış `2^i * backoff_base_ms`
  kadar bekler (varsayılanlar: `50` ms taban, `5_000` ms azami).
- **Yeniden deneme bütçesi**: `RetryBudget`, filo çapında bir kesintinin
  yeniden deneme fırtınasını tetiklememesi için paylaşılan bir atomik sayaç
  (`try_consume` / `refill`) kullanır. `budget.refill()` çağırmak için
  dönemsel bir zamanlayıcı görevi zamanlayın. Bir yeniden deneme uykusundan
  önce bütçe boşsa katman son yukarı akış hatasını hemen döndürür (HTTP 503
  için `WeftError.UpstreamIo("upstream 503")` veya hiçbiri kaydedilmemişse
  `WeftError.Overloaded`).
- **Eşgüçlülük (Idempotency)**: varsayılan olarak
  (`NonIdempotentPolicy.Disabled`) yalnızca eşgüçlü HTTP yöntemleri
  (`Method.is_idempotent()`) yeniden denenir; `POST` gibi eşgüçlü olmayan
  yöntemler bir kez iletilir. `.with_idempotency_key_retry()` (`idempotency-key`
  denetler) veya `.with_idempotency_header(name)` ile eşgüçlülük anahtarlı
  yeniden denemelere katılın.

## Hız sınırlama (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit`, tamsayı mikrosaniye aritmetiği kullanan üç
tek sahipli (`&mut self`) hız sınırlama algoritması sunar:

| Sınırlayıcı | Kurucu | Anlambilim | Kullanım alanı |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | `capacity` sınırına kadar `rate_per_s` hızında dolar; `capacity` sınırına kadar patlamalara izin verir | Sınırlı patlamalı adil sınırlar (API anahtarları) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Kuyruktaki hacmi sabit `rate_per_s` hızında boşaltır | Çıkış şekillendirme ve giden trafik yumuşatma |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | O(1) alan ve zamanda iki kovalı ağırlıklı devir tahmini | Patlama sivrilikleri olmadan katı pencere başına kotalar |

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

:::note{title="Sahiplik ve eşzamanlılık"}
`TokenBucket`, `LeakyBucket` ve `SlidingWindow`, dahili atomik veya kilit
içermeyen tek sahipli `&mut self` türleridir. Eşzamanlı görevler arasında
tek bir sınırlayıcı paylaşırken bunu `Shared<Mutex<TokenBucket>>` içine
sarın veya kilitsiz atomik jeton kovası ara yazılım katmanı için
`core.net.weft.backpressure.RateLimitLayer` kullanın.
:::

### Anahtarlı sınırlayıcılar (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>`, ilk kabulde anahtar başına (istemci IP'si, kiracı veya API belirteci gibi) bağımsız bir sınırlayıcıyı tembel biçimde oluşturur ve [`core.collections.lru.LruCache<K, L>`](/tr/docs/stdlib/collections#caches) aracılığıyla anahtar kardinalitesini O(1) zamanda sınırlar:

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

| Yöntem | İmza | Davranış |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | `DEFAULT_MAX_KEYS` (`65_536`) kapasiteli anahtarlı sınırlayıcı oluşturur |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Açık bir LRU sınırı ile anahtarlı sınırlayıcı oluşturur (`max_keys < 1` değeri `1` olarak kelepçelenir) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | `dyn LimiterFactory<L>` kutulaması olmadan yalın bir kurucu işlevden anahtarlı sınırlayıcı oluşturur |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(gereksinimler: `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Yeniliği (recency) günceller ve `LruCache.get_mut` aracılığıyla mevcut sınırlayıcıya devreder; görülmemiş anahtarlar için tembel biçimde yeni sınırlayıcı üretir ve `max_keys` sınırında en az yakın zamanda kullanılan anahtarı çıkarır |
| `len` / `keys` | `fn(&self) -> Int` | Şu anda tutulan canlı anahtar sayısını döndürür |
| `max_keys` | `fn(&self) -> Int` | Yapılandırılan LRU anahtar kapasitesini döndürür |
| `evictions` | `fn(&self) -> UInt64` | LRU kapasite baskısıyla çıkarılan anahtarların birikimli sayısını döndürür |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Yeniliği değiştirmeden üyeliği denetler |
| `remove` | `fn(&mut self, key: &K) -> Bool` | `key` anahtarını hemen kaldırır; mevcut idiyse `true` döndürür |
| `clear` | `fn(&mut self)` | İzlenen tüm anahtarları düşürür ve `evictions()` sayacını koruyarak LRU sırasını sıfırlar |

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

Tek başına sınırlayıcılar gibi `KeyedRateLimiter` da tek sahipli `&mut self` türüdür; eşzamanlı görevler arasında paylaşırken bunu `Shared<Mutex<KeyedRateLimiter<K, L>>>` içine sarın.

## Weft ardışık düzeninde birleştirme {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` her katmanı **referansla** (`&L`) kabul eder ve
işleyicileri içten dışa doğru sarar:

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

Katmanları birleştirirken temel mimari sınırlar:

- **Hız sınırlama katmanı ve protokolü**: `core.net.weft.backpressure.RateLimitLayer`
  (`RateLimitLayer.new(rate_per_sec, burst)`) atomik Weft `Layer` katmanıdır.
  `core.net.proxy.rate_limit.RateLimiter`, `TokenBucket`, `LeakyBucket` ve
  `SlidingWindow` tarafından uygulanan tek başına `&mut self` protokolüdür.
- **`ServiceBuilder.layer`, `&L` ödünç alır**: `.layer(&layer)` içine
  geçirmeden önce her katmanı bağlayın.
- **`UpstreamPool` bir katman değildir**: `UpstreamPool` havuzunu en içteki
  `Handler` gerçeklemeniz içinde tutun; ara yazılım katmanları havuzu değil
  işleyiciyi sarar.

## Eşzamanlılık ve maliyet profili {#concurrency-cost-profile}

| Bileşen | Eşzamanlama modeli | Sıcak yol maliyeti |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Tek sahipli `&mut self` (atomik yok) | Tamsayı aritmetiği + çağıran tarafından sağlanan `Instant` |
| `KeyedRateLimiter.try_admit` | Tek sahipli `&mut self` (paylaşım için `Shared<Mutex<...>>` içine sarın) | Ortalama O(1) `LruCache.get_mut` dokunuşu + kapasite aşımında O(1) LRU tahliyesi |
| `RateLimitLayer` (`weft.backpressure`) | Kilitsiz atomik CAS döngüsü (`AcqRel` / `Acquire`) | Alt jeton atomik dolumu + CAS çekimi |
| `CircuitBreakerLayer` | Paylaşılan atomikler (`Acquire` / `Release` / `AcqRel`) | `Closed` durumunda `SystemTime.now()` okuması + atomik durum yüklemesi |
| `RetryBudget.try_consume` | Paylaşılan `AtomicInt` (`AcqRel` fetch-sub, altı taşmada geri yükle) | Yeniden deneme girişimi başına tek atomik RMW |
| `UpstreamPool.acquire` (isabet) | `Mutex<IdlePool>` + yığın çıkarma | Kilit alma/bırakma + monotonik yaş denetimi |
| `UpstreamPool.acquire` (ıskalama) | Bağlanma (dial) mutex dışında çalışır | İşletim sistemi TCP bağlantısıyla sınırlı |
| `LbPool.pick` (`WeightedLeastConn`) | Girdi başına `AtomicInt` (`Acquire`) | O(upstreams) doğrusal tarama |

## Bilinen sınırlamalar {#deferred}

| Özellik | Geçerli durum |
| --- | --- |
| Maglev / tutarlı özetleme ve iki seçenek gücü | Gerçekleştirilmemiştir |
| Yukarı akış bağlantısı başına HTTP/2 çoklama | Gerçekleştirilmemiştir — `UpstreamPool` bir seferde tek TCP akışı kiralar |
| `UpstreamPool` içinde TLS yükseltmesi | Yalnızca düz TCP; kiralanan akışları `core.net.tls.TlsStream` ile sarın |
| KTLS / `io_uring` sıfır kopyalı birleştirme devri | Gerçekleştirilmemiştir |
| Gözlemci tabanlı edilgen sağlık denetimleri | Veri yapılandırması mevcuttur (`HealthCheck.Passive`); canlı trafik gözlemci bağlantısı eksiktir |

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.net.proxy` (şemsiye) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (regresyon paketi geçer; `KeyedRateLimiter.from_fn` birim testleri genel `Hash` çıkarımına takılı kalmaktadır) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## Ayrıca bkz. {#see-also}

- [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) — türlendirilmiş HTTP sunucusu ve ara yazılım çatısı.
- [`core.net.weft.backpressure`](/tr/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, atomik `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` ve `WfqLayer`.
- [`core.net`](/tr/docs/stdlib/net) — TCP, UDP, DNS, TLS 1.3 ve HTTP temel katmanları.
- [`core.metrics`](/tr/docs/stdlib/metrics) — vekil sunucu telemetrisi için sayaçlar, göstergeler ve histogramlar.
