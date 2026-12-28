---
title: "Timeout, retry, circuit breaker e bulkhead"
description: "Pattern per gestire con eleganza i guasti di servizi remoti instabili — timeout, backoff esponenziale, circuit breaker, bulkhead e rate limiter con chiave a capacità limitata."
locale: "it"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/it/docs/cookbook/resilience"
---

# Resilienza {#resilience}

Cinque primitive si compongono per costruire client e servizi robusti:

- **Timeout** — rinunciare prima o poi.
- **Retry** — riprovare dopo un backoff con jitter.
- **Circuit breaker** — smettere di martellare un servizio a monte non sano.
- **Bulkhead** — isolare i sottosistemi in errore da quelli sani.
- **Rate limiter** — limitare la frequenza delle richieste in uscita o per singolo client.

Questa pagina mostra ciascuna primitiva singolarmente e poi le impila insieme.

## Avvio rapido {#quick-start}

Esercita direttamente i layer integrati di backpressure e concorrenza adattiva
di Verum senza dipendenze di rete esterne:

```verum
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};

fn main() {
    let limiter = RateLimitLayer.new(50, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);

    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    print(f"resilience ok: limit={vegas.current_limit()}, retry_after={shed.retry_after_seconds}");
}
```

## Seam HTTP condiviso e tipo di errore {#shared-http-seam-and-error-type}

`core.context.standard` non fornisce un contesto `Http` globale; le
applicazioni dichiarano tipicamente un sottile `context Http` supportato da
`core.net.Http1Client` in produzione e da uno stub in memoria nei test, insieme
a un tipo somma per gli errori di dominio:

```verum
mount core.collections.list.{List};
mount core.net.http.{HttpError, Request, Response};

context Http {
    async fn send(req: Request) -> Result<Response, HttpError>;
}

type ServiceError is
    | Timeout
    | Deadline
    | CircuitOpen
    | Overloaded
    | Http(HttpError)
    | Status(Int)
    | Database(Text);
```

## 1. Timeout {#1-timeouts}

`core.net.http.Response` esegue il buffering del corpo prima di restituirlo,
quindi la lettura del payload (`resp.into_body()` o `resp.body_bytes()`) è
sincrona. Avvolgi la chiamata HTTP asincrona stessa in `core.async.timeout`:

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.net.http.{Request};

async fn call_with_budget(url: Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    match timeout(5.secs(), Http.send(Request.get(url))).await {
        Result.Ok(Result.Ok(resp)) => {
            if resp.is_success() {
                Result.Ok(resp.into_body())
            } else {
                Result.Err(ServiceError.Status(resp.status_code().code()))
            }
        }
        Result.Ok(Result.Err(e)) => Result.Err(ServiceError.Http(e)),
        Result.Err(_)            => Result.Err(ServiceError.Timeout),
    }
}
```

`timeout(duration, future)` cancella il future interno se non è stato
completato entro `duration` e restituisce `Result<F.Output, TimeoutError>`.
La cancellazione è cooperativa — interviene ai punti `.await` del future interno.

### Propagazione della scadenza {#deadline-propagation}

Una **scadenza** (deadline) è l'istante assoluto entro il quale un'intera
catena di chiamate deve concludersi, anziché un nuovo timeout per singola
chiamata. Dichiara un contesto `Deadline`, associa un provider concreto tramite
l'istruzione `provide` e leggi il budget residuo nelle chiamate a valle:

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.context.standard.{Clock, Database};
mount core.net.http.{Response};
mount core.net.weft.handler.{WeftRequest};
mount core.time.{Duration, Instant};

context Deadline {
    fn get(&self) -> Instant;
}

type FixedDeadline is {
    at: Instant,
};

implement Deadline for FixedDeadline {
    fn get(&self) -> Instant { self.at }
}

async fn handle(req: WeftRequest) -> Result<Response, ServiceError>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = FixedDeadline { at: deadline };

    let user = lookup_user(&req).await?;        // osserva Deadline
    let orders = fetch_orders(user.id).await?;  // osserva Deadline
    Result.Ok(compose(user, orders))
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, ServiceError>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(ServiceError.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(ServiceError.Deadline),
    }
}
```

Un contesto `Deadline` distribuisce un singolo budget tra le chiamate
annidate: il gestore più esterno lo imposta con `provide`, e ogni funzione
chiamata a valle rispetta quanto rimane.

## 2. Retry con backoff esponenziale {#2-retry-with-exponential-backoff}

Per operazioni asincrone, abbina `core.async.backoff.Backoff` a
`core.async.timer.sleep`:

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};

async fn robust(url: &Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match call_with_budget(url.clone()).await {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

Per operazioni sincrone, la libreria standard fornisce inoltre:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) e
  `retry_with_strategy(operation, options)` (oltre a `retry`, `retry_jittered`,
  `retry_linear` e `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  ed `execute_with_retry_config(op, config)` per closure sincrone
  `fn() -> Result<T, Text>`.

### Jitter {#jitter}

Preferisci `Backoff.exponential_full_jitter` oppure
`Backoff.exponential_decorrelated` (o `RetryBackoff.ExponentialJitter` per i
retry sincroni). Senza jitter, *N* client che falliscono nello stesso istante
riproverebbero tutti all'unisono, amplificando il carico su un servizio a monte
in fase di ripristino.

### Predicato di retry {#retry-predicate}

Filtra gli errori in modo che i guasti permanenti falliscano subito invece di
bruciare tentativi:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // 4xx permanente / stato non ritentabile
        _ => false,
    }
}
```

Le risposte 4xx (eccetto `429`) indicano di norma un errore permanente del
chiamante; non ritentarle.

## 3. Circuit breaker {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, riesportato da `core.async`) muta la
propria macchina a stati su `is_call_allowed`, `record_success` e
`record_failure` (tutti e tre accettano `&mut self`). Racchiudilo in
`Shared<Mutex<CircuitBreaker>>` quando lo condividi tra task, e rilascia il
lock prima di qualsiasi `.await`:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.collections.list.{List};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Text)
    -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(ServiceError.CircuitOpen);
    }

    match call_with_budget(url.clone()).await {
        Result.Ok(v) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_success();
            Result.Ok(v)
        }
        Result.Err(e) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_failure();
            Result.Err(e)
        }
    }
}
```

Per i gestori HTTP Weft, `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
fornisce un wrapper middleware atomico lock-free
(`CircuitBreakerLayer.new(5, 30_000, 2)` o `CircuitBreakerLayer.default()`).

Macchina a stati:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N failures
    Open --> HalfOpen: cooldown elapsed
    HalfOpen --> Closed: success
    HalfOpen --> Open: failure
```

- **Closed**: le chiamate passano; i fallimenti incrementano `failure_count`.
- **Open**: le chiamate falliscono rapidamente finché non trascorre `reset_timeout_ms`.
- **HalfOpen**: vengono ammesse fino a `half_open_max_calls` chiamate di
  prova; un successo riporta a **Closed**, mentre qualunque fallimento fa
  scattare nuovamente il circuito verso **Open**.

Ispeziona in qualsiasi momento il `CircuitState` corrente del breaker e il
contatore dei fallimenti consecutivi tramite `breaker.state()` e
`breaker.failure_count()` (oppure ispezionane le soglie configurate tramite
`breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` scatta dopo cinque fallimenti, attende
30 s prima di entrare in **HalfOpen** e ammette una chiamata di prova alla
volta.

## 4. Bulkhead — isolamento {#4-bulkhead-isolation}

Un bulkhead è un limite alla concorrenza che impedisce a un sottosistema lento
di affamare quelli sani. Usa `core.async.semaphore.AsyncSemaphore` nel codice
asincrono (`core.sync.semaphore.Semaphore` è l'equivalente bloccante su thread):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database, QueryResult};
mount core.net.http.{Response};
mount core.net.weft.response_ext.{resp_json};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, ServiceError>;
}

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, ServiceError>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let rows = Database.query(sql, List.new())
        .map_err(|msg| ServiceError.Database(msg))?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(resp_json(summary.to_json()))
}
```

`AsyncSemaphore` gestisce internamente il proprio stato condiviso e rilascia un
`SemaphorePermit` RAII che si libera al drop. Isolare `db_sem` (per esempio 20
permessi) da `ai_sem` (per esempio 2 permessi) garantisce che un picco di
chiamate lente di riepilogo non possa esaurire la concorrenza del database.

## 5. Rate limiter {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`) è un protocollo con un singolo
metodo sincrono che restituisce una `RateDecision`:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Token bucket a chiave singola, leaky bucket e finestra scorrevole {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` accetta prima la capacità di burst e
poi il tasso di ricarica, quindi «100/s con un burst di 10» si scrive
`TokenBucket.new(10_u64, 100_u64)`:

```verum
mount core.async.timer.{sleep};
mount core.net.http.{Request, Response};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

async fn outbound(req: Request, limiter: &mut TokenBucket)
    -> Result<Response, ServiceError>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await.map_err(ServiceError.Http),
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // il chiamante sceglie la politica di pacing
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` non blocca né sospende mai un task. Quando il bucket è vuoto,
restituisce `RateDecision.NotNow(Duration)` affinché i chiamanti decidano se
dormire, scartare carico o restituire HTTP `429`. Quando condiviso tra task
asincroni, proteggi il limiter con `Shared<Mutex<TokenBucket>>` e rilascia il
lock prima di `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` uniforma l'output a una velocità di
drenaggio costante, mentre `SlidingWindow.new(limit, window_ms)` impone tetti
rigidi a finestra scorrevole su due bucket senza burst oltre `limit`.

### Rate limiting per chiave a capacità limitata con `KeyedRateLimiter` {#bounded-per-key-rate-limiting-with-keyedratelimiter}

Per quote per IP, per utente o per chiave API, `KeyedRateLimiter<K, L>`
(`core.net.proxy.rate_limit`) istanzia pigramente un limiter per ogni chiave e
limita la memoria con una cache LRU O(1) (`DEFAULT_MAX_KEYS = 65_536`).

Costruiscilo con una semplice funzione builder tramite
`KeyedRateLimiter.from_fn(builder, max_keys)` oppure con un
`Heap<dyn LimiterFactory<L>>` boxed tramite `KeyedRateLimiter.new(factory)` /
`KeyedRateLimiter.with_max_keys(factory, max_keys)`:

```verum
mount core.net.proxy.rate_limit.{
    CHEAP_COST, KeyedRateLimiter, RateDecision, TokenBucket,
};
mount core.time.{Instant};

fn build_tenant_limiter() -> KeyedRateLimiter<Text, TokenBucket> {
    KeyedRateLimiter.from_fn(
        || TokenBucket.new(20_u64, 100_u64),
        4_096,
    )
}

fn admit_tenant(
    limiters: &mut KeyedRateLimiter<Text, TokenBucket>,
    tenant_id: Text,
) -> RateDecision {
    limiters.try_admit(tenant_id, CHEAP_COST, Instant.now())
}
```

Ispeziona e gestisci la tabella delle chiavi attive con:

| Metodo | Scopo |
| --- | --- |
| `try_admit(key, cost, now)` | Ammette o rifiuta `key`, costruendo pigramente un limiter ed espellendo la chiave usata meno di recente quando la cache è piena. |
| `keys()` / `len()` | Numero di chiavi attualmente tracciate. |
| `max_keys()` | Limite configurato di capacità LRU (`DEFAULT_MAX_KEYS` è `65_536`). |
| `evictions()` | Conteggio cumulativo `UInt64` delle chiavi espulse per pressione di capacità LRU. |
| `contains_key(&key)` | Verifica se `key` è attualmente presente nella cache. |
| `remove(&key)` / `clear()` | Rimuove esplicitamente una chiave o azzera la cache (preservando `evictions()`). |

## Lo stack completo — comporre il tutto {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Text,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 5.secs())
        .with_max_attempts(3);

    loop {
        // Limita la frequenza di ogni tentativo (inclusi i retry)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Timeout per singolo tentativo attorno alla chiamata protetta dal circuit breaker
        let attempt = match timeout(10.secs(), call_breaker(breaker, url)).await {
            Result.Ok(res) => res,
            Result.Err(_)  => Result.Err(ServiceError.Timeout),
        };

        match attempt {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

Dall'interno verso l'esterno: **circuit breaker → timeout per tentativo → retry → rate limit**.
Controllare il rate limiter a ogni tentativo mantiene le tempeste di retry
entro il tuo budget in uscita. Avvolgere ogni tentativo in `timeout` assegna a
ciascuna prova il proprio budget; avvolgi l'intero `loop` in `timeout` quando
ti serve un'unica scadenza end-to-end.

## La cancellazione coopera bene {#cancellation-plays-nicely}

Tutte e cinque le primitive cooperano con la cancellazione strutturata:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Al timeout: entrambe le chiamate si cancellano in modo pulito al rispettivo prossimo punto .await.
```

## Osservabilità {#observability}

Emetti telemetria sulla resilienza tramite il contesto standard `Metrics`
(`core.context.standard.Metrics`):

```verum
mount core.async.{CircuitBreaker, CircuitState};
mount core.context.standard.{Metrics};

fn report_breaker(breaker: &CircuitBreaker)
    using [Metrics]
{
    let state_code = match breaker.state {
        CircuitState.Closed   => 0.0,
        CircuitState.Open     => 1.0,
        CircuitState.HalfOpen => 2.0,
    };
    Metrics.gauge("upstream.breaker.state", state_code);
    Metrics.gauge("upstream.breaker.failures", breaker.failure_count as Float);
}
```

Incrementa un contatore ogni volta che `try_admit` restituisce
`RateDecision.NotNow(_)` o scatta un retry
(`Metrics.increment("upstream.rate_limited")`), e monitora
`limiters.evictions()` su `KeyedRateLimiter` per intercettare tempestivamente
la saturazione della cardinalità. Vedi [`stdlib/context`](/it/docs/stdlib/context).

## Testare il codice di resilienza {#testing-resilience-code}

Verifica in modo deterministico le transizioni del breaker nei test unitari
senza traffico di rete reale:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig, CircuitState};

@test
fn breaker_trips_after_five_failures() {
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(5, 30_000, 1));

    for _ in 0..5 {
        assert(breaker.is_call_allowed());
        breaker.record_failure();
    }

    assert(breaker.state is CircuitState.Open);
    assert(!breaker.is_call_allowed());
}
```

Per test asincroni end-to-end, installa implementazioni stub di `Clock` e
`Http` con `provide Clock = mock_clock, Http = mock_http { ... }` (forma a
blocco di istruzioni) così che scadenze e modalità di guasto siano
deterministiche senza attese sull'orologio reale.

## Vedi anche {#see-also}

- **[`stdlib/async`](/it/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Client HTTP](/it/docs/cookbook/http-client)** — retry su richieste reali.
- **[Server HTTP](/it/docs/cookbook/http-server)** — contropressione lato server e layer middleware.
- **[TCP](/it/docs/cookbook/tcp)** — resilienza dei socket a basso livello.
- **[Scheduler](/it/docs/cookbook/scheduler)** — composizione dei bulkhead a
  livello di task.
- **[Prestazioni](/it/docs/guides/performance)** — resilienza vs. latenza di coda.
