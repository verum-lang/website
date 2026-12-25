---
title: "core.net.proxy — Toolkit per reverse proxy L7"
description: "Pool di connessioni upstream, controlli di integrità attivi, bilanciatori di carico (round-robin, random, weighted least-conn), circuit breaker in stile Hystrix, layer di retry con budget e rate limiter a token/leaky/sliding-window. I blocchi costitutivi per API gateway e data plane di service mesh."
status: partial
locale: "it"
canonicalId: "stdlib/proxy"
canonicalSha256: "122d11e494cfe518"
slug: "/it/docs/stdlib/proxy"
---

# `core.net.proxy` — Toolkit per reverse proxy {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` è la metà dedicata ai *middleware componibili* dello stack
reverse-proxy di Verum. Laddove `core.net.weft` fornisce l'intero framework
lato server (routing, pipeline di middleware, tipi richiesta/risposta,
gestione delle arene), `core.net.proxy` fornisce le singole primitive di
resilienza presenti in ogni proxy di produzione: pool upstream, controlli di
integrità (health check), bilanciatori di carico, circuit breaker, layer di
retry e rate limiter.

Ogni modulo è utilizzabile in modo autonomo — il circuit breaker può
avvolgere un driver di database, il rate limiter può usare come chiave
l'utente autenticato — ma tutti si compongono in modo pulito all'interno di
una pipeline Weft tramite i protocolli condivisi `Layer` / `Handler`.

## Razionale architetturale {#design-rationale}

La suddivisione in sei blocchi costitutivi (rate-limit, retry, timeout,
pool upstream, health-check, circuit-breaker) è la struttura convergente a
cui giunge ogni proxy L7 di produzione — Envoy, HAProxy e Pingora espongono
tutti lo stesso insieme sotto nomi diversi. Condividere tale vocabolario
(stati, soglie, budget) rende i componenti proxy di Verum intercambiabili a
livello operativo: gli operatori abituati a un runbook Envoy possono gestire
lo stack Verum senza dover reimparare i concetti.

## Struttura del modulo {#module-layout}

| Sottomodulo | Scopo |
|-------------|-------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — riutilizzo TCP per singola origine |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — esiti delle sonde e transizioni di stato |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — macchina a stati finiti a tre stati in stile Hystrix |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — backoff esponenziale con budget globale |
| `core.net.proxy.rate_limit` | Protocollo `RateLimiter` + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + pool {#upstream-pool}

`Upstream` identifica un'origine tramite schema, host e porta. La sua
etichetta e il suo peso possono variare senza alterare la chiave nel pool di
connessioni. `UpstreamPool.acquire` apre uno stream TCP oppure preleva uno
stream inattivo fresco per quell'origine. Il `ConnectionLease` restituito
detiene in modo esclusivo lo stream fino al rilascio.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Rilascio di uno stream {#releasing-a-stream}

Il drop del lease rende il relativo stream nuovamente disponibile per il
riutilizzo. Dopo un errore applicativo o di protocollo, chiama
`lease.close()` per scartare lo stream. `lease.stream_mut()` prende in
prestito lo stream TCP finché il lease è attivo. Applica TLS separatamente
quando un'origine richiede una connessione cifrata.

Il pool predefinito mantiene fino a 100 stream inattivi complessivi su tutte
le origini e 10 per singola origine. Una capacità pari a zero disabilita la
ritenzione. Quando un'origine è piena, il pool sostituisce il proprio stream
inattivo più vecchio. Quando il limite totale è pieno, il rilascio verso
un'origine sotto il proprio limite chiude lo stream in ingresso.
`idle_count(&origin)` segnala le voci memorizzate. Il prelievo scarta le
voci la cui età di inattività ha raggiunto `idle_timeout_ms` o la cui età
dall'apertura ha raggiunto la durata massima configurata. Entrambe le età
usano tempo monotonico. Il timeout di inattività predefinito è 90 secondi e
una durata massima pari a zero consente un'età illimitata.

## Controlli di integrità {#health-checks}

`ActiveHealthChecker` abbina un `Upstream` e un `ProxyHealthStatus`
condiviso a una politica `HealthCheck`. Un trasporto implementa il metodo
asincrono `HealthProbe.probe(&self, upstream, path, timeout_ms)` e restituisce
`Result<Bool, HealthCheckError>`. Una sonda riuscita restituisce `Ok(true)`,
una risposta non riuscita restituisce `Ok(false)` e un guasto di trasporto
restituisce `Err`.

`tick` conteggia un tentativo e registra una risposta. Restituisce gli errori
di trasporto al chiamante. Il ciclo periodico `run` registra ciascuno di tali
errori come una sonda fallita e prosegue dopo l'intervallo configurato.
`HealthCheck.active(period_ms, path)` utilizza un timeout di 1.000 ms, marca
l'upstream come non integro dopo tre fallimenti consecutivi e lo ripristina
dopo due successi consecutivi. `stop()` richiede la terminazione del ciclo. Le
politiche disabilitate e passive escono immediatamente da `run`.

## Bilanciatori di carico {#load-balancers}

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

| Politica | Quando usarla |
|----------|---------------|
| `RoundRobin` | Carico uniforme, upstream omogenei — l'opzione più semplice |
| `Random` | Carico sbilanciato; evita il costo di coordinamento e il thundering-herd su un contatore "prossimo" |
| `WeightedLeastConn` | Capacità miste; sceglie `argmin(in_flight / weight)` — predefinito in Envoy / HAProxy |

`LbPool.pick(request_salt)` restituisce l'indice della voce selezionata come
`Maybe<Int>`. Un pool vuoto o privo di voci integre restituisce `Maybe.None`.
`entry(index)` prende in prestito la voce corrispondente e restituisce
`Maybe.None` per un indice negativo o fuori intervallo. Chiama
`mark_acquire()` all'assegnazione della richiesta e `mark_release()` al suo
completamento. Weighted least connections tratta i pesi inferiori a uno come
uno. Nell'interprete, la marcatura di una voce aggiorna la selezione
successiva. La compilazione di questo pool per macOS nativo può fallire
durante la specializzazione dei contatori atomici condivisi nel suo
costruttore.

## Circuit breaker (a tre stati in stile RFC) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: any failure
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Classificazione dei fallimenti {#failure-classification}

Il breaker conteggia un'invocazione come *fallimento* se e solo se vale
**una** di queste condizioni:

- L'handler interno ha restituito `Err(_)` E la `ErrorCategory` dell'errore è
  `Transient` o `Upstream` (secondo la matrice di ripetibilità §5.6 della
  specifica net-framework).
- Lo stato della risposta è `502 / 503 / 504`.

Le risposte 4xx **non** sono fallimenti — una richiesta client malformata
non deve far scattare il breaker per tutti gli altri client. Questa è
l'intuizione chiave della specifica che evita la classe di bug del «retry
cieco su 400 Bad Request».

## Layer di retry con budget {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* limite max retry/sec */ 100);
// `new` accetta SOLO il limite dei tentativi; backoff e budget sono passi
// del builder, non argomenti del costruttore.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Backoff esponenziale: l'*i*-esimo retry attende `2^i × backoff_base_ms`, con
tetto massimo `backoff_max_ms`. Il `RetryBudget` opzionale è un token bucket
condiviso che previene le *tempeste di retry* — quando ogni upstream è
degradato, riprovare non fa che amplificare il disservizio. Una
configurazione tipica prevede il 10% degli RPS live come margine; il budget
si ricarica (`refill`) periodicamente tramite un task timer.

### Ripetibilità {#retryability}

Per impostazione predefinita il layer inoltra una sola volta una richiesta
non idempotente come POST e restituisce la risposta upstream, inclusi stato
e corpo. Per una richiesta idempotente come GET, i codici HTTP 502, 503 e 504
e gli errori nelle categorie `Transient` o `Upstream` sono idonei a un nuovo
tentativo. Il layer controlla il budget condiviso prima di attendere il
backoff. Se il budget è esaurito, restituisce l'ultimo errore upstream. Per
un HTTP 503 tale errore è `WeftError.UpstreamIo("upstream 503")`. Un retry
riuscito restituisce la nuova risposta upstream.

## Rate limiting {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // retry-after per le risposte 429

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Tre algoritmi classici, tutti implementanti `RateLimiter`:

| Limiter | Semantica | Caso d'uso |
|---------|-----------|------------|
| `TokenBucket` | Capacità *C*, tasso di ricarica *R* — consente raffiche fino a *C*, tasso di lungo periodo *R* | Limiti equi con raffiche tollerate (API key) |
| `LeakyBucket` | Svuotamento a tasso fisso tramite coda di capacità *C* — livella l'uscita esattamente a *R* req/s | Regolazione dell'egress, adattamento del tasso in uscita |
| `SlidingWindow` | *N* eventi negli ultimi *W* secondi con rollover smussato | Quote rigide «*N* al minuto», nessuna raffica |

Un parametro `cost` consente ai chiamanti di addebitare operazioni non
uniformi: ad esempio, `try_admit(cost = 10)` per un endpoint pesante fa
consumare dieci token allo stesso bucket per una singola richiesta.

### Limiter con chiave {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Distribuisci un limiter per chiave — per IP, per utente autenticato, per
token API. Lo spazio delle chiavi è limitato dalla capacità nella mappa più
una politica di evizione LRU affinché un chiamante malevolo non possa
esaurire la memoria con chiavi sempre nuove.

## Composizione in una pipeline Weft {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` è un PROTOCOLLO (`core/net/weft/service.vr`) e non ha alcun
    // `builder`; il tipo che compone i layer è `ServiceBuilder`, che avvolge
    // il servizio PIÙ INTERNO — qui l'handler, che POSSIEDE il pool —
    // e poi esegue `build()`.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Ogni `Layer` implementa lo stesso protocollo (avvolge un `Handler`, produce
un nuovo `Handler`), quindi l'ordine di impilamento sopra si legge *dall'interno
verso l'esterno*: prima rate-limit, poi circuit-breaker, poi retry e infine
l'handler che interroga il pool upstream.

Le API dei layer utilizzano queste dichiarazioni:

* il layer di rate-limit è **`RateLimitLayer`**
  (`core/net/weft/backpressure.vr`), costruito con
  `new(rate_per_sec, burst)`. `RateLimiter` è il PROTOCOLLO implementato da
  `TokenBucket` e affini, e non dispone di alcun costruttore `token_bucket`;
* `RetryLayer.new` accetta **un solo** argomento, `max_attempts`. Backoff e
  budget sono metodi builder — `.with_backoff(base_ms, max_ms)` e
  `.with_budget(..)` — non parametri posizionali, e il wrapper è
  `Maybe.Some`, mai `Some` nudo;
* **`UpstreamPool` non è un layer.** Non possiede alcun `as_layer`, e
  inserirlo nello stack descrive in modo errato l'architettura: il pool è una
  risorsa detenuta dall'handler più interno, non un wrapper attorno a esso. Un
  layer avvolge un `Handler`; il pool è il luogo in cui l'handler avvolto
  invia infine i byte.

## Note sulle prestazioni {#performance-notes}

| Operazione | Costo |
|------------|-------|
| `TokenBucket.try_admit` | 1 × fetch-sub atomica + lettura clock — ~15 ns |
| Attraversamento `CircuitBreaker` (stato Closed) | 1 × load atomica — ~5 ns |
| `UpstreamPool.acquire` (hit) | 1 × Mutex + pop FIFO — ~80 ns |
| `UpstreamPool.acquire` (miss, apre nuova TCP) | limitato dal SO — da 0,1 ms a 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstream) — 1 load atomica / voce |

Tutte le operazioni atomiche usano `MemoryOrdering.AcqRel` sul percorso di
consumo e `Release` sul percorso di ricarica — sufficienti a prevenire
riordinamenti senza penalizzare il percorso caldo con `SeqCst`.

## Limitazioni {#deferred}

| Funzionalità | Stato |
|--------------|-------|
| Maglev / consistent hashing | Non implementato |
| Power-of-two-choices | Non implementato |
| Multiplexing HTTP/2 per connessione upstream | Non implementato — una richiesta per connessione TCP |
| Hand-off KTLS / `io_uring send-zc` | Non implementato |
| Integrità passiva basata su observer | Hook interno collegato; superficie pubblica instabile |

## Vedi anche {#see-also}

- [`stdlib/net/weft`](/it/docs/stdlib/net/weft/overview) — il più ampio
  framework reverse-proxy in cui si inseriscono queste primitive.
- [`stdlib/net`](/it/docs/stdlib/net) — livelli base TCP, TLS, HTTP.
- [`stdlib/metrics`](/it/docs/stdlib/metrics) — ogni layer qui descritto
  espone contatori / istogrammi in stile Prometheus per la visibilità.
