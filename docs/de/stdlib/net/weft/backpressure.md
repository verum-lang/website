---
sidebar_position: 10
title: "Backpressure & Lastabwurf"
description: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (Verweilzeit-Zulassung) und mandantenfähiger WfqLayer."
status: partial
status_detail: "core-tests/net/weft/backpressure besteht unter dem Interpreter und deckt Burst-Erschöpfung in RateLimitLayer, LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer sowie WfqLayer ab; AdaptiveConcurrencyLayer und native AOT-Parität erfordern eine gesonderte Validierung."
locale: "de"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/de/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` & `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft erzwingt explizites, typisiertes Backpressure über drei Achsen hinweg:

| Achse | Schicht | Mechanismus |
| --- | --- | --- |
| 1. Zulassungs-Middleware | `core.net.weft.{backpressure, adaptive}` | Fail-Fast-`WeftError.Overloaded` (HTTP 503) über Semaphore, CAS-Token-Bucket, Vegas-Limit, CoDel-Verweilzeit-Gate oder mandantenfähiges WFQ |
| 2. Service-Bereitschaft & begrenzte Warteschlangen | `core.net.weft.service`, `core.async` | `Service.poll_ready` / affines `Permit` und begrenzte Kanäle |
| 3. Transport-Flusskontrolle | `core.net.{tcp, http2, quic}` | TCP-Empfangsfenster, HTTP/2-`WINDOW_UPDATE`, QUIC-Stream-/Verbindungs-Credits |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` und
`AdaptiveConcurrencyLayer` implementieren `Layer<H>` für `H: Handler` mit
`H.Error: From<WeftError>` und weisen überschüssigen Datenverkehr mit
`WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP
`503 Service Unavailable`) zurück. `LoadShedLayer` implementiert `Layer<H>` für
jeden `H: Handler` (ohne `From<WeftError>`-Einschränkung) und setzt einen
`retry-after`-Header auf `Result.Ok`-`503`-Antworten, ohne selbst
`WeftError.Overloaded` auszugeben. Jeder Layer verpackt `H` in seinen
entsprechenden öffentlichen Handler-Typ (`ConcurrencyLimitHandler<H>`,
`RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`,
`CoDelHandler<H>`, `WfqHandler<H>`).

## Schnellstart {#quick-start}

Testen Sie `RateLimitLayer`, `LoadShedLayer` und Vegas-`AdaptiveConcurrencyLayer`-Zulassungskontrollen direkt im Arbeitsspeicher:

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

Erzwingt mithilfe eines `core.sync.Semaphore` eine harte Obergrenze für
gleichzeitig laufende `handle`-Aufrufe:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // privates Feld

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` ruft das nicht-blockierende
`permits.try_acquire_guard()` auf. Sind alle Berechtigungen erschöpft, schlägt
es sofort mit `WeftError.Overloaded` fehl, anstatt unbegrenzt in eine
Warteschlange einzureihen. Der Semaphore-Guard wird automatisch freigegeben,
sobald der innere Handler abschließt.

## `RateLimitLayer` {#ratelimitlayer}

Sperrfreier atomarer Token-Bucket-Rate-Limiter, geteilt über gleichzeitige
Anfragen hinweg:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // privates Feld (`TokenBucket` ist intern)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Speichert Sub-Token-Reserven (`tokens * 1000`) und füllt über CAS-Schleifen mit
  `MemoryOrdering.AcqRel` / `Acquire` auf, sodass gleichzeitige Entnahmen
  während des Auffüllens niemals verloren gehen.
- Gibt `try_consume()` `false` zurück, schlägt `RateLimitHandler` sofort mit
  `WeftError.Overloaded` fehl.
- Bevorzugen Sie `RateLimitLayer` gegenüber `core.net.proxy.rate_limit.TokenBucket`
  (das ein einzelner Eigentümer mit `&mut self` ist), wann immer ein Limiter
  über Handler-Tasks hinweg geteilt wird.

## `LoadShedLayer` {#loadshedlayer}

Setzt einen `retry-after`-Antwortheader (in Sekunden) auf
`Result.Ok`-HTTP-`503`-Antworten, die von nachgelagerten Handlern ausgegeben
werden (`Result.Err`-Werte werden unverändert durchgereicht):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // inhärenter Konstruktor (1 Sekunde)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

Selbstabstimmendes Parallelitätslimit in `core.net.weft.adaptive` auf Basis des
TCP-Vegas-Staukontrollalgorithmus:

```verum
public type AdaptiveConcurrencyLayer is { /* opak */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Verfolgt die minimal beobachtete RTT gegen die aktuelle RTT: Steigt die Latenz
(was nachgelagertes Queuing anzeigt), verengt er das Parallelitätslimit
Richtung `min_limit`; bleibt die Latenz nahe am Minimum, weitet er es Richtung
`max_limit`.

## `CoDelLayer` — Verweilzeit-Zulassung (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Zulassungskontrolle durch Controlled Delay auf Anwendungsebene:

```verum
// Alle Felder sind privat (`CoDelState` ist intern).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // Ziel 5 ms, Intervall 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` liest `x-weft-submitted-at` (gesetzt durch
  `core.net.weft.connection.serve_http1` und `core.net.weft.http3`), um die
  Verweilzeit in Millisekunden zu berechnen.
- Verfolgt die minimal beobachtete Verweilzeit über jedes gleitende
  `interval_ms`-Fenster. Überschreitet das Fensterminimum `target_ms`, wechselt
  CoDel in den Drop-Modus und weist Anfragen mit `WeftError.Overloaded` im
  sublinearen Kontrollintervall `interval_ms / sqrt(drop_count)` zurück, bis das
  Fensterminimum wieder auf oder unter `target_ms` fällt.

## `WfqLayer` — mandantenfähiges Deficit Round-Robin {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` bietet O(1)-Deficit-Round-Robin-Zulassung über Mandanten hinweg:

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // Standardquantum 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` übernimmt einen besessenen `Text` und fügt das
  positive Gewicht eines Mandanten hinzu oder aktualisiert es, wobei sein
  angesammelter Defizitsaldo erhalten bleibt.
- `admit(&tenant, cost_us)` leiht `&Text` aus, schreibt `quantum_us * weight`
  gut und lässt die Anfrage zu, wenn der Saldo positive `cost_us` deckt, wobei
  `cost_us` in einer einzigen atomaren CAS-Aktualisierung abgezogen wird.
  Nicht-positive Kosten werden abgewiesen.
- `WfqHandler` liest `x-weft-tenant` (Standardwert `_default`; nicht
  registrierte Mandanten mit positiven Kosten werden durchgelassen, wenn kein
  `_default`-Slot registriert ist) sowie `x-weft-cost-us` (Standardwert
  `quantum_us`) und gibt bei Ablehnung `WeftError.Overloaded` zurück.

## Kompositionsbeispiel {#composition-example}

Übergeben Sie jeden Layer **per Referenz** (`&layer`) an
`ServiceBuilder.layer`. Beachten Sie, dass `LoadShedLayer` `retry-after` nur auf
`Result.Ok`-`503`-Antworten setzt; ein von `WfqLayer`, `CoDelLayer` oder
`AdaptiveConcurrencyLayer` zurückgegebenes `Result.Err(WeftError.Overloaded)`
durchläuft `LoadShedHandler` unverändert, sofern es nicht zuvor in eine
`Response` gerendert wird:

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

    // Eingehende Ausführungsreihenfolge: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` in eigenen Handler-Schleifen {#select-biased-in-custom-handler-loops}

Beim Schreiben eigener priorisierter Ereignisschleifen fragt `select biased`
Zweige in Deklarationsreihenfolge ab (einfaches `select` randomisiert bereite
Zweige für Fairness):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Bekannte Einschränkungen {#known-limitations}

- Prioritätsbewusster Lastabwurf über Anfrage-Header ist in `LoadShedLayer` noch nicht implementiert (alle Anfragen werden gleich behandelt).
- Mandantenübergreifende SLA-Präemption ist in `WfqLayer` nicht implementiert.

## Siehe auch {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Verbindung — HTTP/1.1-Pipeline](./connection)
- [Fehlermodell](./error)
- [`core.net.proxy`](/de/docs/stdlib/proxy) — eigenständige Rate-Limiter, Circuit-Breaker und Retry-Budgets.
