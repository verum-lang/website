---
sidebar_position: 10
title: Contropressione e load shedding
description: "Contropressione a tre livelli (poll_ready / canali limitati / controllo di flusso). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (ammissione per tempo di permanenza), WFQ per tenant."
locale: "it"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ed5dcd6d83f60e56"
slug: "/it/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Tre livelli di contropressione, nessuno occultabile, ciascuno
tipizzato ed esplicito.

Sorgenti:

- `core/net/weft/backpressure.vr` — layer a limite fisso e
  ammissione CoDel per tempo di permanenza.
- `core/net/weft/adaptive.vr` — concorrenza adattiva
  Vegas.

## Modello a tre assi {#three-axis-model}

| Asse | Dove | Meccanismo |
|---|---|---|
| 1. `Service.poll_ready` | Livello di protocollo `Service` | Restituisce `Pending` (capacità) o `Err(Overloaded)` (rifiuto). |
| 2. Canali di nursery limitati | Comunicazione tra task | Il produttore si blocca quando la coda a valle è piena. |
| 3. Controllo di flusso del trasporto | Livello wire | `WINDOW_UPDATE` HTTP/2, crediti di stream HTTP/3, finestra di ricezione TCP. |

Code nascoste (`mpsc` illimitati, spawn-and-forget impaziente) sono
**impossibili** da introdurre per costruzione — il canale limitato di Verum
è il predefinito e la variante illimitata non è presente nella
stdlib pubblica.

## Livello 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Limita le richieste disponibili a un intero fisso.

```verum
// Un semaforo attivo, non un limite memorizzato: il layer detiene i permessi,
// quindi il conteggio in corso è quello del semaforo, senza nulla da tenere
// sincronizzato parallelamente.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Comportamento:

- Tiene traccia del conteggio attualmente disponibile.
- `poll_ready` restituisce `Pending` quando si raggiunge il limite.
- `call` incrementa prima dell'invio e decrementa dopo.

Caso d'uso: proteggere un servizio a valle che ha un limite di concorrenza
noto (ad es. un database con un pool di connessioni ridotto).

## Livello 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

Limitatore di frequenza a token bucket.

```verum
// Non esiste `RateConfig`. I due numeri sono argomenti del costruttore
// e ciò che il layer mantiene è il bucket attivo.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Comportamento:

- Rifornisce i token al ritmo di `rps` al secondo.
- Limita la capacità del bucket a `burst`.
- `poll_ready` restituisce `Pending` finché non è disponibile un token.
- `call` consuma un token.

La semantica `Pending` fa sì che un client consapevole della contropressione (o
un layer a monte) veda il limite come una coda, non come un rifiuto. Per
rifiutare invece la richiesta, avvolgere il servizio interno con `LoadShedLayer`.

## Livello 1: `LoadShedLayer` {#layer-1-loadshedlayer}

Converte `Pending` dal servizio interno in un `Err(Overloaded)` immediato.

```verum
// Non generico e non avvolge il servizio interno — è un semplice valore
// di policy che lo stack consulta, portando con sé il Retry-After che
// annuncerà quando scarica il carico.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 secondo
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

Un `poll_ready == Pending` dal servizio interno si traduce immediatamente in
`call(req) -> Err(Overloaded)`. La risposta del framework è
503 Service Unavailable, con `retry_after_seconds` come intestazione `Retry-After`.

Caso d'uso: edge server che preferiscono il fast-fail all'accodamento indefinito.
Il client riprova dopo il ritardo suggerito, liberando il server
dal dover mantenere la profondità della coda.

## Livello 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

L'algoritmo concurrency-limits di Netflix (Vegas), portato in Verum.

```verum
public type AdaptiveConcurrencyLayer is { /* opaco */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Comportamento:

- Misura continuamente l'RTT minimo (`alpha`) e l'RTT corrente.
- Se l'RTT corrente sta crescendo rispetto ad alpha — segnalando un
  accumulo in coda a valle — restringe il limite di concorrenza.
- Se l'RTT corrente è uguale o inferiore ad alpha — la capacità non è il
  collo di bottiglia — amplia il limite.
- I limiti salgono fino a un tetto massimo e scendono fino a una soglia minima, con un passo smorzato.

Autoregolante: nessun `max` manuale da calibrare. Da abbinare a `LoadShedLayer` per
casi d'uso edge in cui si preferisce il rifiuto all'accodamento in condizioni di
sovraccarico.

## Livello 1: `CoDelLayer` — ammissione per tempo di permanenza {#layer-1-codellayer-sojourn-time-admission}

FQ-CoDel a livello applicativo.

```verum
// Non esistono `CoDelConfig` né una soglia `min_concurrency`. I due
// parametri regolabili risiedono sul layer accanto allo stato attivo.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // target 5 ms, intervallo 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

Comportamento:

- Legge l'intestazione `x-weft-submitted-at` impressa dal listener
  per calcolare il tempo di permanenza per richiesta.
- Traccia il tempo di permanenza al 95° percentile (p95).
- Se p95 supera `target_ms` per `interval_ms` secondi consecutivi,
  restringe il limite di concorrenza interno del 25 %.
- Se p95 rimane al di sotto per `interval_ms`, amplia del 25 %, fino al
  tetto consentito dal servizio interno.

Caso d'uso: proteggere l'applicazione dal bufferbloat a
livello applicativo, indipendentemente dalla gestione delle code del kernel.

## Ammissione ponderata per tenant {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` crea un controllore di ammissione. Il
quanto predefinito di `WfqLayer.new()` è 1.000 microsecondi. Si registra un
peso positivo con `register_tenant(name, weight)`. L'aggiornamento di un peso
preserva il credito accumulato dal tenant.

Ogni chiamata `admit(tenant, cost_us)` aggiunge `quantum × weight` al credito
di quel tenant. Se il saldo copre il costo positivo, il controllore deduce il
costo e ammette la richiesta. Altrimenti conserva il credito per il tentativo
successivo. Un costo non positivo viene rifiutato. I tenant non registrati condividono
il saldo `_default` quando è stato registrato un valore predefinito. Senza un
valore predefinito, le richieste per tenant non registrati con costo positivo vengono ammesse.

L'handler legge `x-weft-tenant` e `x-weft-cost-us`. Un tenant mancante
seleziona `_default`. Un costo mancante o non analizzabile seleziona il quanto
configurato. Un rifiuto restituisce `WeftError.Overloaded` al chiamante.

## `select biased` per event-loop degli handler {#select-biased-for-handler-event-loop}

Per gli autori di handler che scrivono event-loop di connessione:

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

`select biased` controlla i rami nell'ordine di dichiarazione; senza `biased`
il runtime randomizza l'ordine dei rami per prevenire la starvation. Si usi `biased`
per una prioritizzazione esplicita, e `select` semplice per l'equità.

## Ordine di composizione {#composition-order}

Un tipico stack di contropressione per un edge server:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // oppure .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // target 5 ms, intervallo 100 ms
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // iniziale/min/max
    .layer(LoadShedLayer.default())              // converte Pending in Err
    .build();
```

Dall'esterno verso l'interno:

1. WFQ pianifica tra i tenant — gate di equità.
2. CoDel restringe la concorrenza interna in presenza di bufferbloat — gate di salute.
3. Vegas adatta il limite di concorrenza — gate di capacità.
4. LoadShed converte qualsiasi `Pending` residuo in 503 — gate di fast-fail.

## Politica di load shedding {#load-shedding-policy}

Quando `poll_ready() == Err(Overloaded)`, il framework risponde:

- HTTP/1.1 / HTTP/2 / HTTP/3: `503 Service Unavailable` con un'intestazione
  `Retry-After` (secondi).
- WebSocket: frame `Close` con codice 1013 (Try Again Later).
- Connect / gRPC: stato `RESOURCE_EXHAUSTED` più il suggerimento di
  retry equivalente.

Il valore di retry-after viene prelevato dal suggerimento del layer che fallisce, oppure
ricade su una costante specifica del layer.

## Stato {#status}

- **Implementazione**: ConcurrencyLimit, RateLimit, LoadShed, Vegas
  adattivo, CoDel e WFQ sono implementati; la prioritizzazione SLA cross-tenant
  non è ancora implementata.
- **Conformità**: i test `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion` risultano superati.

## Documentazione correlata {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connessione — pipeline HTTP/1.1](./connection)
- [Modello degli errori](./error)
