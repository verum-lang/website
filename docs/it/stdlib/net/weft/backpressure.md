---
sidebar_position: 10
title: Contropressione e load shedding
description: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (ammissione per tempo di permanenza) e WfqLayer equo per tenant."
status: partial
status_detail: "core-tests/net/weft/backpressure passa sotto l'interprete coprendo l'esaurimento del burst in RateLimitLayer, LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer e WfqLayer; AdaptiveConcurrencyLayer e la parità AOT nativa richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/it/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` & `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft applica una contropressione esplicita e tipizzata su tre assi:

| Asse | Layer | Meccanismo |
| --- | --- | --- |
| 1. Middleware di ammissione | `core.net.weft.{backpressure, adaptive}` | Fail-fast con `WeftError.Overloaded` (HTTP 503) tramite semaforo, token bucket CAS, limite Vegas, gate per tempo di permanenza CoDel o WFQ per tenant |
| 2. Prontezza del servizio e code limitate | `core.net.weft.service`, `core.async` | `Service.poll_ready` / `Permit` affine e canali limitati |
| 3. Controllo di flusso del trasporto | `core.net.{tcp, http2, quic}` | Finestre di ricezione TCP, `WINDOW_UPDATE` HTTP/2, crediti di stream/connessione QUIC |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` e `AdaptiveConcurrencyLayer` implementano `Layer<H>` per `H: Handler` dove `H.Error: From<WeftError>`, rifiutando il traffico in eccesso con `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`). `LoadShedLayer` implementa `Layer<H>` per qualsiasi `H: Handler` (nessun vincolo `From<WeftError>`) e appone un'intestazione `retry-after` sulle risposte `Result.Ok` `503` senza emettere `WeftError.Overloaded` direttamente. Ciascun layer avvolge `H` nel rispettivo tipo handler pubblico (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`).

## Avvio rapido {#quick-start}

Esercita direttamente in memoria i controlli di ammissione `RateLimitLayer`, `LoadShedLayer` e `AdaptiveConcurrencyLayer` Vegas:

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

Impone un limite rigido alle chiamate `handle` simultanee in corso usando un
`core.sync.Semaphore`:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // campo privato

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` chiama il metodo non bloccante
`permits.try_acquire_guard()`. Quando i permessi sono esauriti, fallisce
rapidamente con `WeftError.Overloaded` anziché accodare indefinitamente. La
guardia del semaforo viene rilasciata automaticamente al completamento
dell'handler interno.

## `RateLimitLayer` {#ratelimitlayer}

Limitatore di frequenza lock-free a token bucket atomico condiviso tra
richieste concorrenti:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // campo privato (`TokenBucket` è interno)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Memorizza riserve di sub-token (`tokens * 1000`) e le ricarica tramite cicli
  CAS usando `MemoryOrdering.AcqRel` / `Acquire` così che prelievi concorrenti
  non vadano mai persi durante la ricarica.
- Quando `try_consume()` restituisce `false`, `RateLimitHandler` fallisce
  rapidamente con `WeftError.Overloaded`.
- Preferisci `RateLimitLayer` a `core.net.proxy.rate_limit.TokenBucket` (che
  ha singolo proprietario `&mut self`) ogni volta che un limitatore è condiviso
  tra task handler.

## `LoadShedLayer` {#loadshedlayer}

Appone un'intestazione di risposta `retry-after` (in secondi) sulle risposte
`Result.Ok` HTTP `503` emesse dagli handler a valle (i valori `Result.Err`
passano invariati):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // costruttore inerente (1 secondo)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

Limite di concorrenza auto-regolante in `core.net.weft.adaptive` basato
sull'algoritmo di congestione TCP Vegas:

```verum
public type AdaptiveConcurrencyLayer is { /* opaco */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Traccia l'RTT minimo osservato rispetto all'RTT corrente: quando la latenza
aumenta (indicando accodamento a valle), restringe il limite di concorrenza
verso `min_limit`; quando la latenza resta vicina al minimo, lo amplia verso
`max_limit`.

## `CoDelLayer` — ammissione per tempo di permanenza (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Controllo di ammissione Controlled Delay a livello applicativo:

```verum
// Tutti i campi sono privati (`CoDelState` è interno).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // target 5 ms, intervallo 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` legge `x-weft-submitted-at` (impostato da
  `core.net.weft.connection.serve_http1` e `core.net.weft.http3`) per calcolare
  il tempo di permanenza in millisecondi.
- Traccia il tempo minimo di permanenza osservato su ciascuna finestra
  scorrevole `interval_ms`. Quando il minimo della finestra supera `target_ms`,
  CoDel entra in modalità di scarto e rifiuta le richieste con
  `WeftError.Overloaded` all'intervallo di controllo sub-lineare
  `interval_ms / sqrt(drop_count)` finché il minimo della finestra non torna a
  `target_ms` o al di sotto.

## `WfqLayer` — deficit round-robin equo per tenant {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` fornisce ammissione deficit-round-robin in O(1) tra i tenant:

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // quanto predefinito 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` accetta `Text` per valore (owned) e aggiunge
  o aggiorna il peso positivo di un tenant preservandone il saldo di deficit
  accumulato.
- `admit(&tenant, cost_us)` prende in prestito `&Text`, accredita
  `quantum_us * weight` e ammette la richiesta se il saldo copre `cost_us`
  positivo, detraendo `cost_us` in un unico aggiornamento CAS atomico. I costi
  non positivi vengono rifiutati.
- `WfqHandler` legge `x-weft-tenant` (valore predefinito `_default`; i tenant
  non registrati con costo positivo passano quando non è registrato alcuno
  slot `_default`) e `x-weft-cost-us` (valore predefinito `quantum_us`),
  restituendo `WeftError.Overloaded` in caso di rifiuto.

## Esempio di composizione {#composition-example}

Passa ogni layer **per riferimento** (`&layer`) a `ServiceBuilder.layer`. Nota che `LoadShedLayer` appone `retry-after` solo sulle risposte `Result.Ok` `503`; `Result.Err(WeftError.Overloaded)` restituito da `WfqLayer`, `CoDelLayer` o `AdaptiveConcurrencyLayer` attraversa `LoadShedHandler` invariato a meno che non venga prima reso in una `Response`:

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

    // Ordine di esecuzione in ingresso: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` nei cicli di handler personalizzati {#select-biased-in-custom-handler-loops}

Quando scrivi cicli di eventi personalizzati con priorità, `select biased`
interroga i rami nell'ordine di dichiarazione (`select` semplice sceglie
casualmente tra i rami pronti per equità):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Limitazioni note {#known-limitations}

- Il load shedding consapevole della priorità tramite header di richiesta non è
  ancora implementato in `LoadShedLayer` (tutte le richieste sono trattate in
  modo uniforme).
- La prelazione SLA tra tenant non è implementata in `WfqLayer`.

## Voci correlate {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — pipeline HTTP/1.1](./connection)
- [Modello degli errori](./error)
- [`core.net.proxy`](/it/docs/stdlib/proxy) — limitatori di frequenza autonomi, circuit breaker e budget di retry.
