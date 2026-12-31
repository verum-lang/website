---
sidebar_position: 39
title: core.net.proxy — Toolkit per reverse proxy L7
description: Pool di connessioni upstream, controlli di integrità attivi, bilanciatori di carico (round-robin, random, weighted least-conn), circuit breaker in stile Hystrix, layer di retry con budget e rate limiter a token/leaky/sliding-window.
status: partial
status_detail: "I test di conformità dell'interprete passano su 6 suite su 7 in core-tests/net/proxy (ombrello, upstream_pool, loadbalancer, circuit_breaker, health_check e retry); rate_limit supera la propria suite di regressione mentre la suite unitaria rimane bloccata da un vincolo generico Hash in KeyedRateLimiter.from_fn. Le fixture di orologio reale e trasporto upstream e la parità AOT nativa sono tracciate separatamente."
locale: "it"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/it/docs/stdlib/proxy"
---

# `core.net.proxy` — Toolkit per reverse proxy L7 {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` è la metà dedicata alla resilienza componibile dello stack
reverse-proxy di Verum (**Anello 5 — domain** in `core/rings.toml`). Laddove
[`core.net.weft`](/it/docs/stdlib/net/weft/overview) fornisce il framework
per server HTTP (routing, pipeline di middleware, tipi richiesta/risposta,
gestione delle connessioni), `core.net.proxy` fornisce i blocchi costitutivi di
resilienza richiesti da API gateway e data plane di service mesh: pool upstream,
controlli di integrità attivi, bilanciatori di carico, circuit breaker, layer di
retry con budget e rate limiter autonomi.

Ciascuna primitiva può essere utilizzata da sola — ad esempio avvolgendo un
client di backend con `CircuitBreakerLayer` o applicando quote per chiamante
con `TokenBucket` — e i tipi di layer si compongono direttamente all'interno
di uno stack di middleware Weft tramite `core.net.weft.service.{Layer, ServiceBuilder}`.

## Scegliere una primitiva proxy {#choosing-a-proxy-primitive}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Riutilizzo di stream TCP inattivi per origine con lease limitati ed espulsione per TTL | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Sonde periodiche in background e stato di integrità atomico condiviso | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Distribuire le richieste tra upstream sani (round-robin, random, weighted least-conn) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Isolare i backend in errore con un breaker a tre stati (aperto/semiaperto/chiuso) | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Ritentare i guasti transitori sotto un budget condiviso e una politica di idempotenza | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Applicare quote di ammissione per richiesta o per chiave (token bucket, leaky bucket, finestra scorrevole) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Routing completo per server HTTP, estrattori e pipeline di middleware | [`core.net.weft`](/it/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Avvio rapido {#quick-start}

Definisci un backend upstream e ammetti una richiesta tramite un rate limiter token-bucket:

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

## Struttura dei moduli {#module-layout}

| Sottomodulo | Percorso di mount | Tipi principali e ruolo |
| --- | --- | --- |
| Pool upstream | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — riutilizzo TCP inattivo per origine |
| Controlli di integrità | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Bilanciatore di carico | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Circuit breaker | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — breaker di guasti a tre stati |
| Retry | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Limitazione della frequenza | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Pool di connessioni upstream (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream` identifica un'origine tramite `(scheme, host, port)` insieme a un
`name` opzionale leggibile dall'utente e a un `weight` di pianificazione
(predefinito `1`). `PartialEq` confronta `(scheme, host, port)`, per cui
modificare `name` o `weight` non altera la chiave del pool.

`UpstreamPool.acquire(&upstream)` preleva uno stream TCP inattivo recente per
quell'origine oppure compone un nuovo `TcpStream` in modo asincrono con il
mutex del pool rilasciato. Il `ConnectionLease` affine restituito possiede
esclusivamente lo stream finché non viene rilasciato (drop) o chiuso
esplicitamente.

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

    // Il drop di `lease` restituisce lo stream al pool.
    // Dopo un errore di protocollo, scartare invece di restituire:
    lease.close();
    Result.Ok(())
}
```

### Semantica di conservazione del pool {#pool-retention-semantics}

- `UpstreamPool.default()` mantiene fino a 100 stream inattivi in totale, 10 per origine, e fa scadere gli stream inattivi dopo 90 secondi (con durata massima illimitata quando `max_lifetime_ms <= 0`).
- Una capacità nulla (`max_idle <= 0`, `max_per_host <= 0`, o `idle_timeout_ms <= 0`) disabilita la conservazione.
- Quando un'origine raggiunge il proprio limite per host, la restituzione di una connessione espelle lo stream inattivo più vecchio per quell'origine. Quando il limite globale è pieno per un'origine sotto il proprio limite per host, lo stream entrante viene chiuso al drop.
- `acquire` scarta le voci la cui età di inattività ha raggiunto `idle_timeout_ms` o la cui età dall'apertura ha raggiunto `max_lifetime_ms` (entrambe misurate sull'`Instant` monotonico).
- `idle_count(&origin)` segnala gli stream inattivi attualmente memorizzati per quell'origine. Applicare TLS separatamente quando un'origine richiede trasporto cifrato.

## Controlli di integrità (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker` abbina un `Upstream` e un `ProxyHealthStatus` condiviso
(clonato tramite `status.clone_handle()` così i bilanciatori di carico osservano
gli stessi atomici) a una politica `HealthCheck` (`Disabled`, `Active { ... }`,
o `Passive { ... }`).

I chiamanti forniscono un trasporto che implementa `HealthProbe`:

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

- Restituisci `Result.Ok(true)` per una risposta 2xx sana, `Result.Ok(false)` per uno stato HTTP non sano e `Result.Err(HealthCheckError)` (`Connect(Text)`, `Timeout`, `InvalidResponse`) per fallimenti a livello di trasporto.
- `ActiveHealthChecker.tick(&probe)` incrementa `probes_attempted()`, esegue una sonda, registra il risultato tramite `record_outcome` e restituisce gli errori di trasporto al chiamante.
- `ActiveHealthChecker.run(&probe)` cicla a intervalli di `period_ms`, trattando gli errori di trasporto come sonde fallite in modo che guasti di rete transitori non arrestino il ciclo. `stop()` richiede l'arresto graduale. Le politiche `Disabled` e `Passive` ritornano immediatamente da `run`.
- `HealthCheck.active(period_ms, path)` usa un timeout di `1000` ms, marca l'upstream non sano dopo `3` fallimenti consecutivi e lo ripristina dopo `2` successi consecutivi.

## Bilanciamento del carico (`loadbalancer`) {#load-balancing-loadbalancer}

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

| Politica | Regola di selezione | Quando usarla |
| --- | --- | --- |
| `RoundRobin` | Cursore atomico modulo dimensione del pool, cercando la prima voce sana | Carico uniforme tra upstream omogenei |
| `Random` | Offset deterministico da `req_salt` fornito dal chiamante, cercando voci sane | Carico sbilanciato senza contesa su un cursore condiviso |
| `WeightedLeastConn` | Minimizza `(in_flight * 1000) / max(weight, 1)` tra le voci sane | Flotte a capacità mista o latenza delle richieste variabile |

`LbPool.pick(req_salt)` restituisce `Maybe<Int>` che indicizza `entries`,
oppure `Maybe.None` quando il pool è vuoto o privo di voci sane.
`LbPool.entry(index)` prende in prestito `&UpstreamEntry` (restituendo
`Maybe.None` per indici fuori intervallo). Chiama `entry.mark_acquire()`
quando invii una richiesta ed `entry.mark_release()` quando si completa.

:::note{title="Nota sulla specializzazione nativa"}
Sotto l'interprete, marcare le voci aggiorna correttamente le selezioni pesate
successive. La specializzazione AOT nativa su macOS dei contatori atomici
condivisi dentro `LbPool.new` presenta attualmente una limitazione di codegen.
:::

## Circuit breaker (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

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
    3,       // success_threshold (memorizzato; HalfOpen attualmente si chiude dopo 1 sonda riuscita)
);
```

### Classificazione dei fallimenti {#failure-classification}

`CircuitBreakerHandler` tratta un'invocazione come fallimento se e solo se:

- L'handler interno ha restituito `Result.Err(e)` dove `e.category().is_retryable()` è `true` (`Transient` o `Upstream`), oppure
- Lo stato della risposta è `502`, `503` o `504`.

Le risposte client `4xx` **non** sono conteggiate come fallimenti del circuit
breaker, impedendo a richieste client malformate di far scattare il breaker per
altri chiamanti. Quando è aperto, le richieste falliscono rapidamente con
`WeftError.Overloaded` senza toccare l'handler interno.

## Layer di retry con budget (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // tetto massimo di retry per finestra di ricarica
// RetryLayer.new accetta solo max_attempts; backoff e budget sono passi builder.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Backoff esponenziale**: il tentativo *i* (a partire da `1` per il primo retry) attende `2^i * backoff_base_ms`, limitato a `backoff_max_ms` (valori predefiniti: `50` ms di base, `5_000` ms massimo).
- **Budget di retry**: `RetryBudget` usa un contatore atomico condiviso (`try_consume` / `refill`) affinché un disservizio dell'intera flotta non inneschi una tempesta di retry. Pianifica un task timer periodico per chiamare `budget.refill()`. Se il budget è vuoto prima dell'attesa di un retry, il layer restituisce immediatamente l'ultimo errore upstream (`WeftError.UpstreamIo("upstream 503")` per HTTP 503, oppure `WeftError.Overloaded` se non è stato registrato alcun errore).
- **Idempotenza**: per impostazione predefinita (`NonIdempotentPolicy.Disabled`), ritentano solo i metodi HTTP idempotenti (`Method.is_idempotent()`); i metodi non idempotenti come `POST` vengono inoltrati una sola volta. Abilita i retry basati su chiave di idempotenza con `.with_idempotency_key_retry()` (controlla `idempotency-key`) oppure `.with_idempotency_header(name)`.

## Limitazione della frequenza (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` fornisce tre algoritmi di rate-limiting a singolo
proprietario (`&mut self`) basati su aritmetica intera ai microsecondi:

| Limiter | Costruttore | Semantica | Caso d'uso |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Ricarica a `rate_per_s` fino a `capacity`; picchi fino a `capacity` | Limiti equi con picchi delimitati (chiavi API) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Drena il volume accodato a ritmo fisso `rate_per_s` | Shaping in uscita e livellamento del traffico verso l'esterno |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Stima a rotazione pesata su due secchi in spazio e tempo O(1) | Quote rigorose per finestra senza picchi improvvisi |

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

:::note{title="Proprietà e concorrenza"}
`TokenBucket`, `LeakyBucket` e `SlidingWindow` sono tipi a singolo proprietario
`&mut self` privi di atomici o lock interni. Quando si condivide un limiter
tra task concorrenti, avvolgerlo in `Shared<Mutex<TokenBucket>>`, oppure usare
`core.net.weft.backpressure.RateLimitLayer` per un layer middleware token-bucket
atomico senza lock.
:::

### Limiter con chiave (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` crea pigramente un limiter indipendente per ciascuna chiave (come IP del client, tenant o token API) alla prima ammissione e limita la cardinalità delle chiavi in tempo O(1) tramite [`core.collections.lru.LruCache<K, L>`](/it/docs/stdlib/collections#caches):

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

| Metodo | Firma | Comportamento |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Costruisce un limiter con chiave con capacità `DEFAULT_MAX_KEYS` (`65_536`) |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Costruisce un limiter con chiave con un limite LRU esplicito (`max_keys < 1` viene limitato a `1`) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Costruisce un limiter con chiave da una semplice funzione costruttrice senza boxing di `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(richiede `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Aggiorna la recency e delega al limiter esistente tramite `LruCache.get_mut`; costruisce pigramente un nuovo limiter per chiavi mai viste, sfrattando la chiave meno recente quando si raggiunge `max_keys` |
| `len` / `keys` | `fn(&self) -> Int` | Restituisce il numero di chiavi attive attualmente trattenute |
| `max_keys` | `fn(&self) -> Int` | Restituisce la capacità LRU di chiavi configurata |
| `evictions` | `fn(&self) -> UInt64` | Restituisce il conteggio cumulativo delle chiavi sfrattate per pressione di capacità LRU |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Verifica l'appartenenza senza alterare la recency |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Rimuove immediatamente `key`; restituisce `true` se esisteva |
| `clear` | `fn(&mut self)` | Scarta tutte le chiavi tracciate e reimposta l'ordine LRU preservando `evictions()` |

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

Come i limiter autonomi, `KeyedRateLimiter` è un tipo a singolo proprietario `&mut self`; avvolgilo in `Shared<Mutex<KeyedRateLimiter<K, L>>>` quando lo condividi tra task concorrenti.

## Composizione in una pipeline Weft {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` accetta ciascun layer **per riferimento** (`&L`) e
avvolge gli handler dall'interno verso l'esterno:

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

Confini architetturali chiave nella composizione dei layer:

- **Layer di rate-limit rispetto al protocollo**: `core.net.weft.backpressure.RateLimitLayer` (`RateLimitLayer.new(rate_per_sec, burst)`) è il `Layer` Weft atomico. `core.net.proxy.rate_limit.RateLimiter` è il protocollo autonomo `&mut self` implementato da `TokenBucket`, `LeakyBucket` e `SlidingWindow`.
- **`ServiceBuilder.layer` prende in prestito `&L`**: lega ciascun layer a una variabile prima di passare `&layer` a `.layer(&layer)`.
- **`UpstreamPool` non è un layer**: mantieni `UpstreamPool` all'interno dell'implementazione più interna di `Handler`; i layer middleware avvolgono l'handler anziché avvolgere il pool.

## Profilo di concorrenza e costo {#concurrency-cost-profile}

| Componente | Modello di sincronizzazione | Costo sul percorso critico |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Singolo proprietario `&mut self` (nessun atomico) | Aritmetica intera + `Instant` fornito dal chiamante |
| `KeyedRateLimiter.try_admit` | Singolo proprietario `&mut self` (avvolgere in `Shared<Mutex<...>>` per la condivisione) | Accesso O(1) medio con `LruCache.get_mut` + sfratto LRU O(1) in caso di superamento della capacità |
| `RateLimitLayer` (`weft.backpressure`) | Ciclo CAS atomico lock-free (`AcqRel` / `Acquire`) | Ricarica atomica sub-token + prelievo CAS |
| `CircuitBreakerLayer` | Atomici condivisi (`Acquire` / `Release` / `AcqRel`) | Lettura di `SystemTime.now()` + caricamento atomico dello stato quando `Closed` |
| `RetryBudget.try_consume` | `AtomicInt` condiviso (`AcqRel` fetch-sub, ripristino su underflow) | Un'operazione RMW atomica per tentativo di retry |
| `UpstreamPool.acquire` (hit) | `Mutex<IdlePool>` + pop dallo stack | Acquisizione/rilascio del lock + controllo monotonico dell'età |
| `UpstreamPool.acquire` (miss) | Il dial viene eseguito fuori dal mutex | Limitato dalla connessione TCP del sistema operativo |
| `LbPool.pick` (`WeightedLeastConn`) | `AtomicInt` per voce (`Acquire`) | Scansione lineare O(upstream) |

## Limitazioni note {#deferred}

| Funzionalità | Stato attuale |
| --- | --- |
| Hashing consistente / Maglev e power-of-two-choices | Non implementati |
| Multiplexing HTTP/2 per connessione upstream | Non implementato — `UpstreamPool` concede in affitto uno stream TCP alla volta |
| Upgrade TLS dentro `UpstreamPool` | Solo TCP in chiaro; avvolgere gli stream in affitto con `core.net.tls.TlsStream` |
| Passaggio di consegne zero-copy con KTLS / `io_uring` splice | Non implementato |
| Controlli di integrità passivi basati su osservatori | La configurazione dati esiste (`HealthCheck.Passive`); il collegamento con l'osservatore del traffico dal vivo è incompleto |

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.net.proxy` (ombrello) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (la suite di regressione passa; i test unitari di `KeyedRateLimiter.from_fn` rimangono bloccati sull'inferenza generica di `Hash`) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## Vedi anche {#see-also}

- [`core.net.weft`](/it/docs/stdlib/net/weft/overview) — server HTTP tipizzato e framework middleware.
- [`core.net.weft.backpressure`](/it/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, `RateLimitLayer` atomico, `LoadShedLayer`, `CoDelLayer` e `WfqLayer`.
- [`core.net`](/it/docs/stdlib/net) — strati base TCP, UDP, DNS, TLS 1.3 e HTTP.
- [`core.metrics`](/it/docs/stdlib/metrics) — contatori, gauge e istogrammi per la telemetria del proxy.
