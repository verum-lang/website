---
sidebar_position: 10
title: "Geri basınç ve yük atma"
description: "Üç katmanlı geri basınç (poll_ready / sınırlı kanallar / akış denetimi). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (bekleme süresi kabulü), kiracı duyarlı WFQ."
locale: "tr"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ed5dcd6d83f60e56"
slug: "/tr/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Hiçbiri gizlenemeyen, her biri türlendirilmiş ve açık üç geri basınç
katmanı.

Kaynaklar:

- `core/net/weft/backpressure.vr` — sabit sınırlı katmanlar ve
  CoDel bekleme süresi kabulü.
- `core/net/weft/adaptive.vr` — Vegas uyarlanabilir eşzamanlılık.

## Üç eksenli model {#three-axis-model}

| Eksen | Konum | Mekanizma |
|---|---|---|
| 1. `Service.poll_ready` | Servis protokolü düzeyi | `Pending` (kapasite) veya `Err(Overloaded)` (reddetme) döndürür. |
| 2. Sınırlı yuva (nursery) kanalları | Görevler arası iletişim | Aşağı akış kuyruğu dolduğunda üretici engellenir. |
| 3. Aktarım akış denetimi | Tel düzeyi | HTTP/2 `WINDOW_UPDATE`, HTTP/3 akış kredileri, TCP alım penceresi. |

Gizli kuyruklar (sınırsız `mpsc`, hevesli başlat-ve-unut görevleri) yapısal
olarak **olanaksızdır** — Verum'un sınırlı kanalı varsayılandır ve sınırsız
varyant herkese açık standart kütüphanede yer almaz.

## Katman 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Kullanılabilir istekleri sabit bir tam sayıyla sınırlar.

```verum
// A live semaphore, not a stored bound: the layer holds the permits,
// so the in-flight count is the semaphore's, with nothing to keep in
// sync alongside it.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Davranış:

- Geçerli kullanılabilir sayıyı izler.
- Üst sınıra ulaşıldığında `poll_ready` `Pending` döndürür.
- `call` sevk öncesinde artırır ve sonrasında azaltır.

Kullanım senaryosu: bilinen bir eşzamanlılık sınırına sahip aşağı akış
servisini korumak (ör. küçük bir bağlantı havuzuna sahip bir veritabanı).

## Katman 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

Jeton kovası (token-bucket) hız sınırlayıcı.

```verum
// There is no `RateConfig`. The two numbers are constructor arguments
// and what the layer keeps is the running bucket.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Davranış:

- Kovayı saniyede `rps` oranında jetonlarla doldurur.
- Kovayı `burst` değerinde sınırlar.
- Bir jeton kullanılabilir olana kadar `poll_ready` `Pending` döndürür.
- `call` bir jeton tüketir.

`Pending` anlambilimi, geri basınç duyarlı bir istemcinin (veya yukarı akış
katmanının) sınırı bir reddetme değil, bir kuyruk olarak görmesi anlamına
gelir. Bunun yerine reddetmek için iç katmanı `LoadShedLayer` ile sarmalayın.

## Katman 1: `LoadShedLayer` {#layer-1-loadshedlayer}

İç katmandan gelen `Pending` değerini anında `Err(Overloaded)` sonucuna
dönüştürür.

```verum
// Not generic, and it does not wrap the inner service — it is a plain
// policy value the stack consults, carrying the Retry-After it will
// advertise when it sheds.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 second
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

İç servisten gelen bir `poll_ready == Pending` durumu anında
`call(req) -> Err(Overloaded)` olarak çevrilir. Çerçevenin yanıtı,
`Retry-After` başlığı olarak `retry_after_seconds` değerini taşıyan
503 Service Unavailable olur.

Kullanım senaryosu: süresiz kuyruklama yerine hızlı başarısızlığı
(fast-fail) yeğleyen uç sunucular. İstemci önerilen gecikmeden sonra yeniden
dener ve sunucuyu kuyruk derinliği tutmaktan kurtarır.

## Katman 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

Netflix eşzamanlılık sınırları algoritmasının (Vegas) uyarlaması.

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Davranış:

- En düşük gidiş-dönüş süresini (min-RTT, `alpha`) ve geçerli RTT'yi sürekli ölçer.
- Geçerli RTT, alpha'ya göre yükseliyorsa — aşağı akışta kuyruk birikmesine işaret
  ediyorsa — eşzamanlılık sınırını daraltır.
- Geçerli RTT, alpha düzeyinde veya altındaysa — kapasite darboğaz değildir —
  sınırı genişletir.
- Sınırlar sönümlü bir adımla bir üst sınıra kadar yükselir, bir tabana kadar iner.

Kendi kendini ayarlar: elle ayarlanacak bir `max` yoktur. Aşırı yük altında
kuyruklama yerine reddetmenin yeğlendiği uç kullanım senaryoları için
`LoadShedLayer` ile eşleştirin.

## Katman 1: `CoDelLayer` — bekleme süresi kabulü {#layer-1-codellayer-sojourn-time-admission}

Uygulama katmanı FQ-CoDel.

```verum
// There is no `CoDelConfig` and no `min_concurrency` floor. The two
// tunables sit on the layer beside the running state.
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

Davranış:

- İstek başına bekleme süresini hesaplamak için dinleyici tarafından
  damgalanan `x-weft-submitted-at` başlığını okur.
- p95 bekleme süresini izler.
- p95 ardışık `interval_ms` saniye boyunca `target_ms` değerini aşarsa
  iç eşzamanlılık sınırını %25 daraltır.
- p95 `interval_ms` boyunca altında kalırsa iç katmanın izin verdiği
  tavana kadar %25 genişletir.

Kullanım senaryosu: çekirdek düzeyindeki kuyruk yönetiminden bağımsız olarak,
uygulama katmanında uygulamayı arabellek şişmesine (bufferbloat) karşı korumak.

## Kiracı ağırlıklı kabul {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` bir kabul denetleyicisi oluşturur.
`WfqLayer.new()` işlevinin varsayılan kuantumu 1.000 mikrosaniyedir.
`register_tenant(name, weight)` ile pozitif bir ağırlık kaydedin. Bir ağırlığı
güncellemek kiracının birikmiş kredisini korur.

Her `admit(tenant, cost_us)` çağrısı o kiracının kredisine `quantum × weight`
ekler. Bakiye pozitif maliyeti karşılıyorsa denetleyici maliyeti düşer ve
isteği kabul eder. Aksi hâlde krediyi bir sonraki deneme için saklar. Pozitif
olmayan bir maliyet reddedilir. Kayıtlı olmayan kiracılar, bir varsayılan
kaydedilmişse `_default` bakiyesini paylaşır. Varsayılan olmadan, pozitif
maliyetli kayıtlı olmayan kiracıların istekleri kabul edilir.

İşleyici `x-weft-tenant` ve `x-weft-cost-us` başlıklarını okur. Eksik bir
kiracı `_default` seçer. Eksik veya ayrıştırılamayan bir maliyet yapılandırılan
kuantumu seçer. Bir ret, çağırana `WeftError.Overloaded` döndürür.

## İşleyici olay döngüsü için `select biased` {#select-biased-for-handler-event-loop}

Bağlantı olay döngüsü yazan işleyici yazarları için:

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

`select biased` kolları bildirim sırasıyla denetler; `biased` olmadan
çalışma zamanı açlığı önlemek için kol sırasını rastgeleleştirir. Açık
önceliklendirme için `biased`, adillik için düz `select` kullanın.

## Birleştirme sırası {#composition-order}

Tipik bir uç sunucu geri basınç yığını:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // or .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // 5 ms target, 100 ms interval
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // initial/min/max
    .layer(LoadShedLayer.default())              // converts Pending to Err
    .build();
```

Dıştan içe:

1. WFQ kiracılar arasında zamanlama yapar — adillik kapısı.
2. CoDel arabellek şişmesi altında iç eşzamanlılığı daraltır — sağlık kapısı.
3. Vegas eşzamanlılık sınırını uyarlar — kapasite kapısı.
4. LoadShed kalan herhangi bir `Pending` durumunu 503'e çevirir — hızlı başarısızlık kapısı.

## Yük atma ilkesi {#load-shedding-policy}

`poll_ready() == Err(Overloaded)` olduğunda çerçeve şu yanıtı verir:

- HTTP/1.1 / HTTP/2 / HTTP/3: `Retry-After` başlığı (saniye) ile
  `503 Service Unavailable`.
- WebSocket: 1013 (Daha Sonra Yeniden Deneyin) kodlu `Close` çerçevesi.
- Connect / gRPC: `RESOURCE_EXHAUSTED` durumu ve eşdeğer yeniden deneme ipucu.

Yeniden deneme süresi değeri başarısız olan katmanın ipucundan alınır ya da
katmana özgü bir sabite varsayılan olarak atanır.

## Durum {#status}

- **Gerçekleştirim**: ConcurrencyLimit, RateLimit, LoadShed, Vegas
  uyarlanabilir eşzamanlılık, CoDel ve WFQ gerçekleştirilmiştir; kiracılar arası
  SLA önceliklendirmesi henüz gerçekleştirilmemiştir.
- **Uyumluluk**: `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion` testleri geçmektedir.

## İlgili belgeler {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1 ardışık düzeni](./connection)
- [Hata modeli](./error)
