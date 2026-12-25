---
title: Timeout, retry, circuit breaker e bulkhead
description: Pattern per gestire con eleganza i guasti di servizi remoti instabili.
locale: "it"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/it/docs/cookbook/resilience"
---

# Resilienza {#resilience}

Cinque primitive si compongono per costruire client robusti:

- **Timeout** — rinunciare dopo un limite di tempo.
- **Retry** — riprovare dopo un backoff.
- **Circuit breaker** — smettere di martellare un servizio non sano.
- **Bulkhead** — isolare i sottosistemi in errore da quelli sani.
- **Rate limiter** — limitare la frequenza delle richieste in uscita.

Questa pagina mostra ciascuna primitiva singolarmente e poi come impilarle.

## 1. Timeout {#1-timeouts}

```verum
mount core.async.{timeout};
mount core.net.http.{HttpError, Response};
mount core.net.url.{Url};

async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(Result.Ok(resp)) => resp.body().await.map_err(Error.from),
        Result.Ok(Result.Err(e))   => Result.Err(Error.from(e)),
        Result.Err(_)              => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` cancella il future interno se non è stato
completato entro `duration` e restituisce `Result<F.Output, TimeoutError>`.
La cancellazione è cooperativa — i punti `.await` del future interno sono
quelli in cui la cancellazione entra in azione.

### Propagazione della scadenza {#deadline-propagation}

Una **scadenza** (deadline) è l'istante assoluto entro il quale un'intera
catena di chiamate deve concludersi, anziché un nuovo timeout per singola
chiamata. È utile nelle catene RPC:

```verum
mount core.async.{timeout};
mount core.context.standard.{Clock, Database};
mount core.time.{Duration, Instant};

context Deadline {
    fn get() -> Instant;
}

async fn handle(req: Request) -> Result<Response, Error>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // vede la scadenza
        let orders = fetch_orders(user.id).await?;  // vede la scadenza
        Result.Ok(compose(user, orders))
    }
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, Error>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(Error.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(Error.Deadline),
    }
}
```

Un contesto `Deadline` distribuisce un singolo budget attraverso le
chiamate annidate. La chiamata più esterna lo imposta; ogni chiamata interna
lo rispetta.

## 2. Retry con backoff esponenziale {#2-retry-with-exponential-backoff}

Per operazioni asincrone, usa `core.async.backoff.Backoff` insieme a
`core.async.timer.sleep`:

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};

async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match fetch_body(url).await {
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
  ed `execute_with_retry_config(op, config)` per closure sincrone `fn() -> Result<T, Text>`.

### Jitter {#jitter}

Preferisci `Backoff.exponential_full_jitter` oppure
`Backoff.exponential_decorrelated` (o `RetryBackoff.ExponentialJitter`
per i retry sincroni). Senza jitter, *N* client che falliscono nello
stesso istante riproveranno tutti nello stesso istante, martellando il
server. Con il jitter, ciascun client distribuisce il proprio tentativo
lungo la finestra temporale.

### Predicato di retry {#retry-predicate}

Filtra gli errori in modo che i guasti permanenti falliscano subito invece
di bruciare tentativi:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // 4xx permanente / stato non ritentabile
        _ => false,
    }
}
```

Le risposte 4xx (eccetto 429) indicano di norma un errore permanente del
chiamante; non ritentarle.

## 3. Circuit breaker {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, riesportato da `core.async`)
muta la propria macchina a stati su `is_call_allowed`, `record_success` e
`record_failure` (tutti e tre accettano `&mut self`). Racchiudilo in
`Shared<Mutex<CircuitBreaker>>` quando lo condividi tra task, e rilascia
il lock prima di qualsiasi `.await`:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(Error.CircuitOpen);
    }

    match fetch_body(url).await {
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
fornisce un wrapper middleware atomico lock-free (`CircuitBreakerLayer.new(5, 30_000, 2)`
o `CircuitBreakerLayer.default()`).

Macchina a stati:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N errori
    Open --> HalfOpen: cooldown trascorso
    HalfOpen --> Closed: successo
    HalfOpen --> Open: errore
```

- **Closed**: le chiamate passano; i fallimenti incrementano `failure_count`.
- **Open**: le chiamate falliscono rapidamente finché non trascorre `reset_timeout_ms`.
- **HalfOpen**: vengono ammesse fino a `half_open_max_calls` chiamate di
  prova; un successo riporta a **Closed**, mentre qualunque fallimento
  riapre il circuito tornando a **Open**.

Regola le soglie in base al tuo SLO. `CircuitBreakerConfig.new(5, 30_000, 1)`
scatta dopo cinque fallimenti, attende 30 s prima di entrare in **HalfOpen**
e ammette una chiamata di prova alla volta.

## 4. Bulkhead — isolamento {#4-bulkhead-isolation}

Un bulkhead è un limite alla concorrenza che impedisce a un sottosistema
di consumare tutte le risorse. Usa `core.async.semaphore.AsyncSemaphore` nel
codice asincrono (`core.sync.semaphore.Semaphore` è l'equivalente bloccante
su thread):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // max 20 chiamate DB simultanee
let ai_sem = AsyncSemaphore.new(2);     // max 2 chiamate AI (costose)

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, Error>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let rows = Database.query(sql, List.new()).map_err(Error.from)?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(Response.new(summary))
}
```

`AsyncSemaphore` gestisce già internamente il proprio stato condiviso e
restituisce un `SemaphorePermit` RAII che libera il permesso al drop. Senza
`ai_sem`, un picco di chiamate lente di riepilogo potrebbe affamare i
gestori del database. Con esso, le chiamate in eccesso attendono un permesso
mentre la parte database rimane reattiva.

## 5. Rate limiter {#5-rate-limiter}

`RateLimiter` è un protocollo con un singolo metodo sincrono, e la
libreria standard fornisce implementazioni concrete in
`core.net.proxy.rate_limit`:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` accetta prima la capacità di burst
e poi il tasso di ricarica, quindi «100/s con un burst di 10» si scrive
`TokenBucket.new(10_u64, 100_u64)`:

```verum
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

let mut limiter = TokenBucket.new(10_u64, 100_u64);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // il chiamante sceglie la politica di pacing
            Http.send(req).await
        }
    }
}
```

`try_admit` è rigorosamente una decisione — non blocca, non accoda e non
sospende mai un task. Quando il bucket è vuoto, restituisce
`RateDecision.NotNow(Duration)` indicando quanto manca al prossimo token
disponibile, lasciando a te la scelta tra dormire, scartare carico o
fallire subito con HTTP 429. Quando condiviso tra task asincroni, proteggi
il limiter con `Shared<Mutex<TokenBucket>>` e rilascia il lock prima di
`sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` e
`SlidingWindow.new(limit, window_ms)` implementano lo stesso protocollo
per lo smoothing dell'output e il conteggio a finestra scorrevole;
`KeyedRateLimiter` distribuisce i limiter per chiave.

## Lo stack completo — comporre il tutto {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Url,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<Bytes, Error>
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

        // Timeout per singolo tentativo intorno alla chiamata protetta dal circuit breaker
        let attempt = match timeout(10.secs(), call_breaker(breaker, url)).await {
            Result.Ok(res) => res,
            Result.Err(_)  => Result.Err(Error.Timeout),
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
Controllare il rate limiter a ogni tentativo garantisce che le tempeste di
retry restino entro il tuo budget in uscita. Mettere `timeout` attorno a
ogni tentativo assegna a ciascuna prova il proprio budget; avvolgi invece
l'intero `loop` in `timeout` quando hai bisogno di una singola scadenza
end-to-end.

## La cancellazione coopera bene {#cancellation-plays-nicely}

Tutte e cinque le primitive cooperano con la cancellazione strutturata di
Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Alla scadenza del timeout: entrambe le chiamate vengono cancellate; sleep, timeout e retry
// rispettano la cancellazione al loro prossimo punto .await.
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
(`Metrics.increment("upstream.rate_limited")`), e instrada `Metrics` verso
l'esportatore della tua dashboard (vedi
[`stdlib/context`](/it/docs/stdlib/context)).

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

Per test asincroni end-to-end, fornisci implementazioni stub di `Clock` e
`Http` tramite `provide ... in { ... }` in modo che scadenze e modalità di
guasto siano riproducibili senza attese sull'orologio reale.

## Vedi anche {#see-also}

- **[`stdlib/async`](/it/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Client HTTP](/it/docs/cookbook/http-client)** — retry su richieste reali.
- **[TCP](/it/docs/cookbook/tcp)** — per la resilienza dei socket a basso livello.
- **[Scheduler](/it/docs/cookbook/scheduler)** — composizione dei bulkhead a
  livello di task.
- **[Prestazioni](/it/docs/guides/performance)** — resilienza vs. latenza di coda.
