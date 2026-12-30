---
sidebar_position: 10
title: "Przeciwciśnienie i zrzucanie obciążenia"
description: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (dopuszczenie na podstawie czasu przebywania) oraz sprawiedliwa względem najemców warstwa WfqLayer."
status: partial
status_detail: "core-tests/net/weft/backpressure przechodzi w interpreterze, obejmując wyczerpywanie puli impulsowej (burst) RateLimitLayer, LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer oraz WfqLayer; AdaptiveConcurrencyLayer i parytet natywnego AOT wymagają osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/pl/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` i `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft wymusza jawne, typowane przeciwciśnienie wzdłuż trzech osi:

| Oś | Warstwa | Mechanizm |
| --- | --- | --- |
| 1. Middleware dopuszczające | `core.net.weft.{backpressure, adaptive}` | Szybka odmowa `WeftError.Overloaded` (HTTP 503) poprzez semafor, koszyk tokenów CAS, limit Vegas, bramkę czasu przebywania CoDel lub WFQ najemców |
| 2. Gotowość usługi i ograniczone kolejki | `core.net.weft.service`, `core.async` | `Service.poll_ready` / afiniczny `Permit` i ograniczone kanały |
| 3. Sterowanie przepływem transportu | `core.net.{tcp, http2, quic}` | Okna odbioru TCP, HTTP/2 `WINDOW_UPDATE`, kredyty strumieni i połączeń QUIC |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` oraz `AdaptiveConcurrencyLayer` implementują `Layer<H>` dla `H: Handler`, gdzie `H.Error: From<WeftError>`, odrzucając nadmiarowy ruch z `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`). `LoadShedLayer` implementuje `Layer<H>` dla dowolnego `H: Handler` (bez ograniczenia `From<WeftError>`) i stempluje nagłówek `retry-after` na odpowiedziach `Result.Ok` `503`, nie emitując samodzielnie `WeftError.Overloaded`. Każda warstwa opakowuje `H` w odpowiadający jej publiczny typ handlera (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`).

## Szybki start {#quick-start}

Przetestuj bezpośrednio w pamięci mechanizmy dopuszczania `RateLimitLayer`, `LoadShedLayer` oraz `AdaptiveConcurrencyLayer` w trybie Vegas:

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

Wymusza twardy limit jednoczesnych wywołań `handle` w locie za pomocą `core.sync.Semaphore`:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // pole prywatne

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` wywołuje nieblokujące `permits.try_acquire_guard()`. Gdy pozwolenia są wyczerpane, natychmiast zawodzi z `WeftError.Overloaded` zamiast kolejkowania w nieskończoność. Strażnik semafora zwalnia się automatycznie po zakończeniu wewnętrznego handlera.

## `RateLimitLayer` {#ratelimitlayer}

Bezblokadowy, atomowy ogranicznik przepływu oparty na koszyku tokenów, współdzielony między współbieżnymi żądaniami:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // pole prywatne (`TokenBucket` jest wewnętrzny)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Przechowuje rezerwy podtokenowe (`tokens * 1000`) i uzupełnia je za pomocą pętli CAS z `MemoryOrdering.AcqRel` / `Acquire`, dzięki czemu współbieżne pobrania nigdy nie giną podczas uzupełniania.
- Gdy `try_consume()` zwróci `false`, `RateLimitHandler` natychmiast zawodzi z `WeftError.Overloaded`.
- Wybieraj `RateLimitLayer` zamiast `core.net.proxy.rate_limit.TokenBucket` (który ma jednego właściciela `&mut self`) zawsze wtedy, gdy ogranicznik jest współdzielony między zadaniami handlerów.

## `LoadShedLayer` {#loadshedlayer}

Stempluje nagłówek odpowiedzi `retry-after` (w sekundach) na odpowiedziach `Result.Ok` HTTP `503` emitowanych przez podrzędne handlery (wartości `Result.Err` przechodzą bez zmian):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // konstruktor własny (1 sekunda)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

Samostrojący się limit współbieżności w `core.net.weft.adaptive` oparty na algorytmie kontroli przeciążenia TCP Vegas:

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Śledzi minimalne zaobserwowane RTT względem bieżącego RTT: gdy opóźnienie rośnie (co wskazuje na kolejkowanie po stronie podrzędnej), zawęża limit współbieżności w kierunku `min_limit`; gdy opóźnienie pozostaje blisko minimum, rozszerza go w kierunku `max_limit`.

## `CoDelLayer` — dopuszczenie na podstawie czasu przebywania (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Kontrola dopuszczania Controlled Delay na warstwie aplikacji:

```verum
// Wszystkie pola są prywatne (`CoDelState` jest wewnętrzny).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // cel 5 ms, interwał 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` odczytuje `x-weft-submitted-at` (stemplowany przez `core.net.weft.connection.serve_http1` oraz `core.net.weft.http3`), aby obliczyć czas przebywania w milisekundach.
- Śledzi minimalny czas przebywania zaobserwowany w każdym przesuwnym oknie `interval_ms`. Gdy minimum okna przekroczy `target_ms`, CoDel wchodzi w tryb odrzucania i odrzuca żądania z `WeftError.Overloaded` w podliniowym interwale sterowania `interval_ms / sqrt(drop_count)`, dopóki minimum okna nie wróci do wartości mniejszej lub równej `target_ms`.

## `WfqLayer` — sprawiedliwa karuzela deficytu między najemcami {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` zapewnia dopuszczanie deficit-round-robin między najemcami w czasie O(1):

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // domyślny kwant 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` przyjmuje posiadany typ `Text` i dodaje lub aktualizuje dodatnią wagę najemcy przy zachowaniu jego zgromadzonego salda deficytu.
- `admit(&tenant, cost_us)` zapożycza `&Text`, dolicza `quantum_us * weight` i dopuszcza żądanie, jeśli saldo pokrywa dodatni `cost_us`, odejmując `cost_us` w jednej atomowej aktualizacji CAS. Niedodatnie koszty są odrzucane.
- `WfqHandler` odczytuje `x-weft-tenant` (domyślnie `_default`; niezarejestrowani najemcy o dodatnim koszcie przechodzą, gdy nie zarejestrowano gniazda `_default`) oraz `x-weft-cost-us` (domyślnie `quantum_us`), zwracając `WeftError.Overloaded` przy odmowie.

## Przykład kompozycji {#composition-example}

Przekaż każdą warstwę **przez referencję** (`&layer`) do `ServiceBuilder.layer`. Zauważ, że `LoadShedLayer` stempluje `retry-after` wyłącznie na odpowiedziach `Result.Ok` `503`; wartość `Result.Err(WeftError.Overloaded)` zwrócona przez `WfqLayer`, `CoDelLayer` lub `AdaptiveConcurrencyLayer` przechodzi przez `LoadShedHandler` bez zmian, chyba że zostanie najpierw wyrenderowana do `Response`:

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

    // Kolejność wykonania na wejściu: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` we własnych pętlach handlera {#select-biased-in-custom-handler-loops}

Podczas pisania własnych priorytetowych pętli zdarzeń `select biased` odpytuje gałęzie w kolejności deklaracji (zwykłe `select` losuje gotowe gałęzie dla sprawiedliwości):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Znane ograniczenia {#known-limitations}

- Świadome priorytetów zrzucanie obciążenia poprzez nagłówki żądań nie jest jeszcze zaimplementowane w `LoadShedLayer` (wszystkie żądania są traktowane jednolicie).
- Wywłaszczanie SLA między najemcami nie jest zaimplementowane w `WfqLayer`.

## Zobacz też {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — potok HTTP/1.1](./connection)
- [Model błędów](./error)
- [`core.net.proxy`](/pl/docs/stdlib/proxy) — samodzielne ograniczniki przepływu, wyłącznik automatyczny i budżety ponawiania.
