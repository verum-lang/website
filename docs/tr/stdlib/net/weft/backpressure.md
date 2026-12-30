---
sidebar_position: 10
title: "Geri basınç ve yük atma"
description: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (bekleme süresi kabulü) ve kiracı adil WfqLayer."
status: partial
status_detail: "core-tests/net/weft/backpressure yorumlayıcı altında geçer ve RateLimitLayer patlama (burst) tüketimi, LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer ve WfqLayer bileşenlerini kapsar; AdaptiveConcurrencyLayer ve yerel AOT denkliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/tr/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` & `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft üç eksen boyunca açık, tipli geri basınç uygular:

| Eksen | Katman | Mekanizma |
| --- | --- | --- |
| 1. Kabul ara katmanı | `core.net.weft.{backpressure, adaptive}` | Semafor, CAS belirteç kovası, Vegas sınırı, CoDel bekleme süresi kapısı veya kiracı WFQ üzerinden hızlı başarısız olan `WeftError.Overloaded` (HTTP 503) |
| 2. Servis hazır olma durumu ve sınırlı kuyruklar | `core.net.weft.service`, `core.async` | `Service.poll_ready` / afin `Permit` ve sınırlı kanallar |
| 3. Aktarım akış denetimi | `core.net.{tcp, http2, quic}` | TCP alım pencereleri, HTTP/2 `WINDOW_UPDATE`, QUIC akış/bağlantı kredileri |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` ve `AdaptiveConcurrencyLayer`, `H.Error: From<WeftError>` koşulunu sağlayan `H: Handler` için `Layer<H>` uygular ve fazla trafiği `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`) ile reddeder. `LoadShedLayer`, herhangi bir `H: Handler` için (`From<WeftError>` kısıtı olmadan) `Layer<H>` uygular ve kendisi `WeftError.Overloaded` yaymadan `Result.Ok` `503` yanıtlarına bir `retry-after` başlığı damgalar. Her katman `H` türünü karşılık gelen genel işleyici türüne (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`) sarmalar.

## Hızlı başlangıç {#quick-start}

`RateLimitLayer`, `LoadShedLayer` ve Vegas `AdaptiveConcurrencyLayer` kabul denetimlerini doğrudan bellekte sınayın:

```verum
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};

fn main() {
    let limiter = RateLimitLayer.new(100, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    assert_eq(vegas.current_inflight(), 0);
    print(f"weft backpressure ok: limit={vegas.current_limit()}, inflight={vegas.current_inflight()}\n");
}
```

## `ConcurrencyLimitLayer` {#concurrencylimitlayer}

Bir `core.sync.Semaphore` kullanarak eşzamanlı uçuş halindeki `handle`
çağrıları üzerinde kesin bir üst sınır uygular:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // özel alan

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` engellemeyen `permits.try_acquire_guard()`
çağırır. İzinler tükendiğinde süresiz kuyruklamaya almak yerine hızlıca
`WeftError.Overloaded` ile başarısız olur. İç işleyici tamamlandığında
semafor koruyucusu otomatik olarak serbest bırakılır.

## `RateLimitLayer` {#ratelimitlayer}

Eşzamanlı istekler arasında paylaşılan kilitsiz atomik belirteç kovası
hız sınırlayıcısı:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // özel alan (`TokenBucket` dahilidir)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Alt belirteç rezervlerini (`tokens * 1000`) saklar ve eşzamanlı çekimlerin yeniden doldurma sırasında asla kaybolmaması için `MemoryOrdering.AcqRel` / `Acquire` kullanan CAS döngüleri aracılığıyla yeniden doldurur.
- `try_consume()` `false` döndürdüğünde `RateLimitHandler` hızlıca `WeftError.Overloaded` ile başarısız olur.
- Bir sınırlayıcı işleyici görevleri arasında paylaşıldığında her zaman (tek sahipli `&mut self` olan) `core.net.proxy.rate_limit.TokenBucket` yerine `RateLimitLayer` tercih edin.

## `LoadShedLayer` {#loadshedlayer}

Aşağı akış işleyicileri tarafından yayılan `Result.Ok` HTTP `503` yanıtlarına bir
`retry-after` yanıt başlığı (saniye cinsinden) damgalar (`Result.Err` değerleri
değiştirilmeden geçirilir):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // özgü yapıcı (1 saniye)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

`core.net.weft.adaptive` içinde TCP Vegas tıkanıklık algoritmasına dayalı
kendi kendini ayarlayan eşzamanlılık sınırı:

```verum
public type AdaptiveConcurrencyLayer is { /* opak */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Gözlenen en küçük RTT'yi geçerli RTT ile izler: gecikme yükseldiğinde
(aşağı akış kuyruklanmasına işaret ederek) eşzamanlılık sınırını `min_limit`
yönüne daraltır; gecikme en küçük değere yakın kaldığında `max_limit` yönüne
genişletir.

## `CoDelLayer` — bekleme süresi kabulü (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Uygulama katmanı Denetimli Gecikme (Controlled Delay) kabul denetimi:

```verum
// Tüm alanlar özeldir (`CoDelState` dahilidir).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // hedef 5 ms, aralık 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler`, bekleme süresini milisaniye cinsinden hesaplamak için `x-weft-submitted-at` (`core.net.weft.connection.serve_http1` ve `core.net.weft.http3` tarafından damgalanır) başlığını okur.
- Her kayan `interval_ms` penceresi boyunca gözlenen en küçük bekleme süresini izler. Pencere minimumu `target_ms` değerini aştığında CoDel düşürme kipine girer ve pencere minimumu `target_ms` değerine veya altına dönene kadar `interval_ms / sqrt(drop_count)` alt doğrusal denetim aralığında istekleri `WeftError.Overloaded` ile reddeder.

## `WfqLayer` — kiracı adil açık döngüsel dağıtım (deficit round-robin) {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` kiracılar arasında O(1) açık döngüsel dağıtım kabulü sağlar:

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // varsayılan kuantum 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` sahipli `Text` alır ve birikmiş açık bakiyesini koruyarak bir kiracının pozitif ağırlığını ekler veya günceller.
- `admit(&tenant, cost_us)` `&Text` ödünç alır, `quantum_us * weight` kredisi ekler ve bakiye pozitif `cost_us` değerini karşılıyorsa isteği kabul ederek tek bir atomik CAS güncellemesinde `cost_us` düşer. Pozitif olmayan maliyetler reddedilir.
- `WfqHandler`, `x-weft-tenant` (varsayılanı `_default`; hiçbir `_default` yuvası kayıtlı olmadığında pozitif maliyetli kayıtsız kiracılar geçer) ve `x-weft-cost-us` (varsayılanı `quantum_us`) başlıklarını okur, reddedildiğinde `WeftError.Overloaded` döndürür.

## Bileşim örneği {#composition-example}

Her katmanı `ServiceBuilder.layer` yöntemine **referans olarak** (`&layer`) geçirin. `LoadShedLayer` katmanının `retry-after` başlığını yalnızca `Result.Ok` `503` yanıtlarına damgaladığını unutmayın; `WfqLayer`, `CoDelLayer` veya `AdaptiveConcurrencyLayer` tarafından döndürülen `Result.Err(WeftError.Overloaded)`, önce bir `Response` nesnesine dönüştürülmedikçe `LoadShedHandler` içinden değiştirilmeden geçer:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{WfqLayer, CoDelLayer, LoadShedLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.handler.{Handler};
mount core.net.weft.error.{WeftError};

fn wrap_edge<H: Handler<Error = WeftError>>(handler: H) {
    let wfq = WfqLayer.new();
    wfq.register_tenant("gold", 4);
    wfq.register_tenant("_default", 1);

    let codel = CoDelLayer.new();
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 256);
    let shed = LoadShedLayer.with_retry_after(2);

    // Gelen yürütme sırası: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## Özel işleyici döngülerinde `select biased` {#select-biased-in-custom-handler-loops}

Önceliklendirilmiş özel olay döngüleri yazarken `select biased` kolları
bildirim sırasıyla yoklar (yalın `select` adalet için hazır kolları rastgele seçer):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Bilinen sınırlamalar {#known-limitations}

- İstek başlıkları aracılığıyla öncelik farkındalıklı yük atma `LoadShedLayer` içinde henüz uygulanmamıştır (tüm istekler tekdüze ele alınır).
- Kiracılar arası SLA öncelik kesmesi (preemption) `WfqLayer` içinde uygulanmamıştır.

## Ayrıca bkz. {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Bağlantı — HTTP/1.1 ardışık düzeni](./connection)
- [Hata modeli](./error)
- [`core.net.proxy`](/tr/docs/stdlib/proxy) — bağımsız hız sınırlayıcıları, devre kesici ve yeniden deneme bütçeleri.
