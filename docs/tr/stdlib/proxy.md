---
title: "core.net.proxy — L7 ters vekil sunucu araç takımı"
description: "Yukarı akış bağlantı havuzları, etkin sağlık denetimleri, yük dengeleyiciler (round-robin, rastgele, ağırlıklı en az bağlantı), Hystrix tarzı devre kesiciler, bütçeli yeniden deneme katmanları ve jetonlu/sızdıran/kayan pencereli hız sınırlayıcılar. API ağ geçitleri ve servis ağı veri düzlemleri için yapı taşları."
status: partial
locale: "tr"
canonicalId: "stdlib/proxy"
canonicalSha256: "122d11e494cfe518"
slug: "/tr/docs/stdlib/proxy"
---

# `core.net.proxy` — ters vekil sunucu araç takımı {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy`, Verum'un ters vekil sunucu (reverse-proxy) yığınının
*birleştirilebilir ara yazılım (composable-middleware)* yarısıdır.
`core.net.weft` tam sunucu tarafı çatıyı (yönlendirme, ara yazılım boru
hattı, istek/yanıt türleri, arena yönetimi) sağlarken `core.net.proxy`,
her üretim vekil sunucusunda görülen tekil dayanıklılık ilkellerini
sağlar: yukarı akış havuzları, sağlık denetimleri, yük dengeleyiciler,
devre kesiciler, yeniden deneme katmanları ve hız sınırlayıcılar.

Her modül tek başına kullanılabilir — devre kesici bir veritabanı
sürücüsünü sarabilir, hız sınırlayıcı kimliği doğrulanmış kullanıcıyı
anahtar alabilir — ancak tümü paylaşılan `Layer` / `Handler` protokolleri
aracılığıyla bir Weft ara yazılım boru hattı içinde temiz bir şekilde
birleşir.

## Tasarım gerekçesi {#design-rationale}

Altı yapı taşlı bölümleme (hız sınırlama, yeniden deneme, zaman aşımı,
yukarı akış havuzu, sağlık denetimi, devre kesici), her üretim L7 vekil
sunucusunun ulaştığı yakınsak biçimdir — Envoy, HAProxy ve Pingora'nın
tümü farklı adlar altında aynı kümeyi sunar. Bu sözlük dağarcığını
(durumlar, eşikler, bütçeler) paylaşmak, Verum vekil sunucu bileşenlerini
işletimsel düzeyde doğrudan tak-çalıştır uyumlu hâle getirir: bir Envoy
işletim kılavuzunu okuyan operatörler, kavramları yeniden öğrenmeden
Verum yığınını yönetebilir.

## Modül düzeni {#module-layout}

| Alt modül | Amaç |
|-----------|---------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — kaynak başına TCP yeniden kullanımı |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — yoklama sonuçları ve sağlık geçişleri |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — Hystrix tarzı üç durumlu sonlu durum makinesi (FSM) |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — küresel bütçeli üstel geri çekilme |
| `core.net.proxy.rate_limit` | `RateLimiter` protokolü + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + havuz {#upstream-pool}

`Upstream`, bir kaynağı şema, konak ve bağlantı noktası ile tanımlar. Etiketi ve ağırlığı, bağlantı havuzu anahtarını değiştirmeden değişebilir. `UpstreamPool.acquire` bir TCP akışı açar veya o kaynak için taze bir boşta akış alır. Döndürülen `ConnectionLease`, serbest bırakılana kadar akışa münhasıran sahip olur.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Bir akışı serbest bırakma {#releasing-a-stream}

Kiralamayı (lease) düşürmek akışını yeniden kullanım için uygun hâle getirir. Bir uygulama veya protokol hatasından sonra akışı atmak için `lease.close()` çağırın. `lease.stream_mut()` kiralama canlıyken TCP akışını ödünç alır. Bir kaynak şifreli bir bağlantı gerektirdiğinde TLS'i ayrıca uygulayın.

Varsayılan havuz tüm kaynaklar genelinde en fazla 100, kaynak başına en fazla 10 boşta akış tutar. Sıfır kapasite tutmayı devre dışı bırakır. Bir kaynak dolduğunda havuz en eski boşta akışı değiştirir. Toplam sınır dolduğunda, sınırının altındaki bir kaynağa yapılan serbest bırakma gelen akışı kapatır. `idle_count(&origin)` saklanan girişleri bildirir. Ödünç alma, boşta kalma yaşı `idle_timeout_ms` değerine ulaşan veya açıldığından beri geçen yaşı yapılandırılan azami ömre ulaşan girişleri atar. Her iki yaş da monoton zamanı kullanır. Varsayılan boşta kalma zaman aşımı 90 saniyedir ve sıfır azami ömür sınırsız yaşa izin verir.

## Sağlık denetimleri {#health-checks}

`ActiveHealthChecker`, bir `Upstream` ile paylaşılan bir
`ProxyHealthStatus` değerini bir `HealthCheck` ilkesiyle eşleştirir. Bir
aktarım, asenkron `HealthProbe.probe(&self, upstream, path, timeout_ms)`
yöntemini uygular ve `Result<Bool, HealthCheckError>` döndürür. Başarılı
bir yoklama `Ok(true)`, başarısız bir yanıt `Ok(false)` ve bir aktarım
hatası `Err` döndürür.

`tick` bir girişimi sayar ve bir yanıt kaydeder. Aktarım hatalarını
çağırana döndürür. Periyodik `run` döngüsü bu tür her hatayı bir başarısız
yoklama olarak kaydeder ve yapılandırılan aralıktan sonra devam eder.
`HealthCheck.active(period_ms, path)` 1.000 ms zaman aşımı kullanır, art
arda üç başarısızlıktan sonra yukarı akışı sağlıksız olarak işaretler ve
art arda iki başarıdan sonra onu geri yükler. `stop()` döngünün
sonlandırılmasını ister. Devre dışı ve pasif ilkeler `run` içinden hemen
döner.

## Yük dengeleyiciler {#load-balancers}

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

| İlke | Ne zaman kullanılır |
|--------|-------------|
| `RoundRobin` | Tekdüze yük, homojen yukarı akışlar — en basit seçenek |
| `Random` | Çarpık yük; koordinasyon maliyetinden ve "sonraki" sayacındaki sürü izdihamından (thundering-herd) kaçınır |
| `WeightedLeastConn` | Karma kapasite; `argmin(in_flight / weight)` seçer — Envoy / HAProxy varsayılanı |

`LbPool.pick(request_salt)` seçilen giriş dizinini `Maybe<Int>` olarak
döndürür. Boş bir havuz veya sağlıklı girişi olmayan bir havuz
`Maybe.None` döndürür. `entry(index)` ilgili girişi ödünç alır ve
negatif veya aralık dışı bir dizin için `Maybe.None` döndürür. İsteği
atarken `mark_acquire()` ve bittiğinde `mark_release()` çağırın. Ağırlıklı
en az bağlantı, birin altındaki ağırlıkları bir olarak ele alır.
Yorumlayıcıda bir girişi işaretlemek bir sonraki seçimi günceller. Bu
havuzu yerel macOS için derlemek, oluşturucusundaki paylaşılan atomik
sayaçları özelleştirirken başarısız olabilir.

## Devre kesici (RFC biçimli üç durumlu) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: herhangi bir hata
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Hata sınıflandırması {#failure-classification}

Devre kesici bir çağrıyı ancak ve ancak aşağıdaki iki durumdan **biri** gerçekleştiğinde *başarısızlık* olarak sayar:

- İç işleyici `Err(_)` döndürdü VE hatanın `ErrorCategory` değeri
  `Transient` veya `Upstream` (ağ çerçevesi belirtimi §5.6 yeniden
  denenebilirlik matrisine göre).
- Yanıt durumu `502 / 503 / 504`.

4xx yanıtları başarısızlık **değildir** — hatalı biçimlendirilmiş bir
istemci isteği diğer tüm istemciler için devre kesiciyi açmamalıdır. Bu,
"400 Bad Request üzerine kör yeniden deneme" hata sınıfını önleyen temel
belirtim içgörüsüdür.

## Bütçeli yeniden deneme katmanı {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* ceiling retries/sec */ 100);
// `new` takes ONLY the attempt cap; backoff and budget are builder
// steps, not constructor arguments.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Üstel geri çekilme: *i*. yeniden deneme `backoff_max_ms` ile sınırlandırılmış
`2^i × backoff_base_ms` kadar bekler. İsteğe bağlı `RetryBudget`, *yeniden
deneme fırtınalarını* önleyen paylaşılan bir jeton kovasıdır — her yukarı
akış bozulduğunda yeniden denemek yalnızca kesintiyi büyütür. Tipik bir
yapılandırma, boşluk payı olarak canlı RPS'nin %10'udur; bütçe bir
zamanlayıcı görevi aracılığıyla periyodik olarak yeniden doldurulur
(`refill`).

### Yeniden denenebilirlik {#retryability}

Varsayılan olarak katman, POST gibi eşgüçlü olmayan (non-idempotent) bir
isteği bir kez iletir ve durum ile gövde dahil olmak üzere yukarı akış
yanıtını döndürür.
GET gibi eşgüçlü bir istek için HTTP 502, 503 ve 504 ile `Transient` veya
`Upstream` kategorilerindeki hatalar başka bir deneme için uygundur.
Katman geri çekilme için beklemeden önce paylaşılan bütçeyi denetler.
Bütçe boşsa son yukarı akış hatasını döndürür. Bir HTTP 503 için bu hata
`WeftError.UpstreamIo("upstream 503")` olur. Başarılı bir yeniden deneme
yeni yukarı akış yanıtını döndürür.

## Hız sınırlama {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // retry-after for 429 responses

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Tümü `RateLimiter` protokolünü uygulayan üç klasik algoritma:

| Sınırlayıcı | Anlambilim | Kullanım alanı |
|---------|-----------|----------|
| `TokenBucket` | Kapasite *C*, dolum hızı *R* — *C*'ye kadar ani patlamalara, uzun vadede *R* hızına izin verir | Tolere edilen patlamalarla adil sınırlar (API anahtarları) |
| `LeakyBucket` | Kapasitesi *C* olan kuyruk üzerinden sabit hızlı boşaltma — çıktıyı tam olarak *R* istek/sn'ye yumuşatır | Çıkış şekillendirme, giden hız eşleştirme |
| `SlidingWindow` | Yumuşatılmış devretme ile son *W* saniyede *N* olay | Patlama olmadan katı "dakikada *N*" kotaları |

Bir `cost` parametresi, çağıranların tekdüze olmayan işlemleri
ücretlendirmesine olanak tanır: örneğin ağır bir uç nokta için
`try_admit(cost = 10)` bir isteğin aynı kovadan on jeton tüketmesini sağlar.

### Anahtarlı sınırlayıcılar {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Anahtar başına bir sınırlayıcı dağıtın — IP başına, kimliği doğrulanmış
kullanıcı başına, API jetonu başına. Anahtar uzayı eşlemedeki kapasite ve
bir LRU çıkarma ilkesiyle sınırlandırılmıştır; böylece kötü niyetli bir
çağıran yeni anahtarlarla belleği tüketemez.

## Bir Weft boru hattında birleştirme {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` is a PROTOCOL (`core/net/weft/service.vr`) and has no
    // `builder`; the type that composes layers is `ServiceBuilder`, and it
    // wraps the INNERMOST service — here the handler, which OWNS the pool —
    // then `build()`s.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Her `Layer` aynı protokolü uygular (bir `Handler` sarar, yeni bir
`Handler` üretir), bu nedenle yukarıdaki yığınlama sırası *içten dışa*
okunur: önce hız sınırlama, sonra devre kesme, sonra yeniden deneme ve son
olarak yukarı akış havuzuna ulaşan işleyici.

Katman API'leri şu bildirimleri kullanır:

* hız sınırlama katmanı `new(rate_per_sec, burst)` ile oluşturulan
  **`RateLimitLayer`** (`core/net/weft/backpressure.vr`) türüdür.
  `RateLimiter`, `TokenBucket` ve benzerlerinin uyguladığı PROTOKOLDÜR ve
  bir `token_bucket` oluşturucusuna sahip değildir;
* `RetryLayer.new` **tek** bir argüman alır: `max_attempts`. Geri çekilme
  ve bütçe konumsal parametreler değil oluşturucu (builder) yöntemleridir —
  `.with_backoff(base_ms, max_ms)` ve `.with_budget(..)` — ve sarmalayıcı
  asla çıplak `Some` değil `Maybe.Some` olur;
* **`UpstreamPool` bir katman değildir.** `as_layer` yöntemine sahip
  değildir ve onu yığına koymak mimariyi yanlış tanımlar: havuz, bir
  işleyicinin etrafındaki sarmalayıcı değil, en içteki işleyicinin elinde
  tuttuğu bir kaynaktır. Bir katman bir `Handler`'ı sarar; havuz ise
  sarılan işleyicinin sonunda baytları gönderdiği yerdir.

## Başarım notları {#performance-notes}

| İşlem | Maliyet |
|-----------|------|
| `TokenBucket.try_admit` | 1 × atomik fetch-sub + saat okuması — ~15 ns |
| `CircuitBreaker` geçişi (`Closed` durumu) | 1 × atomik yükleme — ~5 ns |
| `UpstreamPool.acquire` (isabet) | 1 × Mutex + FIFO pop — ~80 ns |
| `UpstreamPool.acquire` (ıska, yeni TCP açma) | OS ile sınırlı — 0.1 ms ile 100 ms arası |
| `LoadBalancer.WeightedLeastConn.pick` | O(yukarı akışlar) — giriş başına 1 atomik yükleme |

Tüm atomikler tüketim yolunda `MemoryOrdering.AcqRel` ve dolum yolunda
`Release` kullanır — bu, sıcak yolu `SeqCst` ile cezalandırmadan yeniden
sıralamayı önlemek için yeterlidir.

## Sınırlamalar {#deferred}

| Özellik | Durum |
|---------|--------|
| Maglev / tutarlı özetleme (consistent hashing) | Uygulanmamış |
| İki seçenek arasından güç (Power-of-two-choices) | Uygulanmamış |
| Yukarı akış bağlantısı başına HTTP/2 çoklama | Uygulanmamış — TCP bağlantısı başına bir istek |
| KTLS / `io_uring send-zc` devri | Uygulanmamış |
| Gözlemci tabanlı pasif sağlık | Dahili kanca bağlı; açık yüzey kararsız |

## Ayrıca bkz. {#see-also}

- [`stdlib/net/weft`](/tr/docs/stdlib/net/weft/overview) — bu ilkelerin
  içinde yer aldığı daha geniş ters vekil sunucu çatısı.
- [`stdlib/net`](/tr/docs/stdlib/net) — TCP, TLS, HTTP temel katmanları.
- [`stdlib/metrics`](/tr/docs/stdlib/metrics) — buradaki her katman
  görünürlük için Prometheus biçimli sayaçlar / histogramlar sunar.
