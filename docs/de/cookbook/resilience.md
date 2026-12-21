---
title: Timeouts, Retries, Circuit Breaker, Bulkheads
description: Muster für kontrolliertes Fehlschlagen bei unzuverlässigen Remote-Diensten.
locale: "de"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/de/docs/cookbook/resilience"
---

# Resilienz {#resilience}

Fünf Primitive lassen sich zu robusten Clients kombinieren:

- **Timeout** — irgendwann aufgeben.
- **Retry** — nach einem Backoff erneut versuchen.
- **Circuit Breaker** — einen nicht gesunden Dienst nicht weiter überlasten.
- **Bulkhead** — fehlschlagende Subsysteme von gesunden isolieren.
- **Rate Limiter** — die Frequenz ausgehender Anfragen begrenzen.

Diese Seite zeigt jedes Primitiv einzeln und anschließend, wie man sie stapelt.

## 1. Timeouts {#1-timeouts}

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

`timeout(duration, future)` bricht das innere Future ab, wenn es nicht
innerhalb von `duration` abgeschlossen wurde, und gibt
`Result<F.Output, TimeoutError>` zurück. Der Abbruch erfolgt
kooperativ — er greift genau an den eigenen `.await`-Punkten des inneren
Futures.

### Deadline-Weitergabe {#deadline-propagation}

Eine **Deadline** ist der absolute Zeitpunkt, bis zu dem eine gesamte
Aufrufkette abgeschlossen sein muss, statt eines pro Aufruf neu startenden
Timeouts. Nützlich in RPC-Ketten:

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
        let user = lookup_user(req.id).await?;      // sieht die Deadline
        let orders = fetch_orders(user.id).await?;  // sieht die Deadline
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

Ein `Deadline`-Kontext verteilt ein einzelnes Zeitbudget über verschachtelte
Aufrufe. Der äußerste Aufruf setzt es; jeder innere Aufruf hält es ein.

## 2. Retry mit exponentiellem Backoff {#2-retry-with-exponential-backoff}

Für asynchrone Operationen verwenden Sie `core.async.backoff.Backoff`
zusammen mit `core.async.timer.sleep`:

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

Für synchrone Operationen bietet die Standardbibliothek außerdem:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) sowie
  `retry_with_strategy(operation, options)` (plus `retry`, `retry_jittered`,
  `retry_linear` und `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  und `execute_with_retry_config(op, config)` für synchrone
  `fn() -> Result<T, Text>`-Closures.

### Jitter {#jitter}

Bevorzugen Sie `Backoff.exponential_full_jitter` oder
`Backoff.exponential_decorrelated` (oder `RetryBackoff.ExponentialJitter`
für synchrone Retries). Ohne Jitter wiederholen alle *N* Clients, die im
selben Moment fehlschlagen, ihren Versuch exakt im selben Augenblick und
überlasten den Server. Mit Jitter verteilt jeder Client seinen erneuten
Versuch über das Zeitfenster.

### Retry-Prädikat {#retry-predicate}

Filtern Sie Fehler, damit dauerhafte Fehlschläge sofort abbrechen, statt
Retries zu verschwenden:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // dauerhafter 4xx- / nicht wiederholbarer Status
        _ => false,
    }
}
```

4xx-Antworten (außer 429) deuten meist auf einen dauerhaften Fehler des
Aufrufers hin; wiederholen Sie sie nicht.

## 3. Circuit Breaker {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, aus `core.async` re-exportiert)
verändert seinen Zustandsautomaten in `is_call_allowed`, `record_success`
und `record_failure` (alle drei nehmen `&mut self`). Kapseln Sie ihn in
`Shared<Mutex<CircuitBreaker>>`, wenn er zwischen Tasks geteilt wird, und
geben Sie den Lock vor jedem `.await` frei:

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

Für Weft-HTTP-Handler stellt `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
einen lock-freien atomaren Middleware-Wrapper bereit
(`CircuitBreakerLayer.new(5, 30_000, 2)` oder `CircuitBreakerLayer.default()`).

Zustandsautomat:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N Fehlschläge
    Open --> HalfOpen: Abkühlzeit abgelaufen
    HalfOpen --> Closed: Erfolg
    HalfOpen --> Open: Fehlschlag
```

- **Closed**: Aufrufe fließen durch; Fehlschläge erhöhen `failure_count`.
- **Open**: Aufrufe schlagen sofort fehl, bis `reset_timeout_ms` abgelaufen ist.
- **HalfOpen**: Bis zu `half_open_max_calls` Testaufrufe werden zugelassen;
  ein Erfolg kehrt zu **Closed** zurück, während jeder Fehlschlag zurück nach
  **Open** auslöst.

Passen Sie die Schwellenwerte an Ihr SLO an. `CircuitBreakerConfig.new(5, 30_000, 1)`
löst nach fünf Fehlschlägen aus, wartet 30 s bis zum Übergang in **HalfOpen**
und lässt jeweils einen Testaufruf zu.

## 4. Bulkhead — Isolation {#4-bulkhead-isolation}

Ein Bulkhead ist eine Nebenläufigkeitsobergrenze, die verhindert, dass ein
Subsystem sämtliche Ressourcen aufbraucht. Verwenden Sie
`core.async.semaphore.AsyncSemaphore` in asynchronem Code
(`core.sync.semaphore.Semaphore` ist das thread-blockierende Gegenstück):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // max. 20 DB-Aufrufe gleichzeitig
let ai_sem = AsyncSemaphore.new(2);     // max. 2 KI-Aufrufe (teuer)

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

`AsyncSemaphore` verwaltet seinen geteilten Zustand bereits intern und gibt
ein RAII-`SemaphorePermit` aus, das die Genehmigung beim Drop zurückgibt.
Ohne `ai_sem` könnte ein Schub langsamer Zusammenfassungsaufrufe die
Datenbank-Handler aushungern. Mit ihm warten überschüssige Aufrufe auf eine
Genehmigung, während die Datenbankseite reaktionsfähig bleibt.

## 5. Rate Limiter {#5-rate-limiter}

`RateLimiter` ist ein Protokoll mit einer einzigen synchronen Methode, und
die Standardbibliothek liefert konkrete Implementierungen in
`core.net.proxy.rate_limit` mit:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` nimmt zuerst die Burst-Kapazität
und an zweiter Stelle die Nachfüllrate entgegen; „100/s mit einem Burst von
10“ ist daher `TokenBucket.new(10_u64, 100_u64)`:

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
            sleep(wait).await;          // Aufrufer wählt Taktungspolitik
            Http.send(req).await
        }
    }
}
```

`try_admit` ist eine reine Entscheidung — es blockiert, puffert oder parkt
niemals eine Task. Ist der Bucket leer, gibt es `RateDecision.NotNow(Duration)`
zurück und teilt mit, wie lange es bis zum nächsten Token dauert; Sie
entscheiden, ob Sie warten, Last abwerfen oder sofort mit HTTP 429 abbrechen.
Wird der Limiter zwischen asynchronen Tasks geteilt, schützen Sie ihn mit
`Shared<Mutex<TokenBucket>>` und geben Sie den Lock vor `sleep(wait).await`
frei.

`LeakyBucket.new(capacity, rate_per_s)` und
`SlidingWindow.new(limit, window_ms)` implementieren dasselbe Protokoll für
Ausgabeglättung bzw. das Zählen in gleitenden Zeitfenstern;
`KeyedRateLimiter` verteilt Limiter pro Schlüssel.

## Der vollständige Stack — alles zusammensetzen {#the-full-stack-composing-everything}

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
        // Jeden Versuch (einschließlich Retries) drosseln
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Timeout pro Versuch um den vom Circuit Breaker geschützten Aufruf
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

Von innen nach außen: **Circuit Breaker → Timeout pro Versuch → Retry →
Rate Limit**. Das Prüfen des Rate Limiters bei jedem Versuch stellt sicher,
dass Retry-Stürme innerhalb Ihres ausgehenden Budgets bleiben. Ein `timeout`
um jeden Versuch gibt jedem einzelnen Versuch sein eigenes Budget;
umschließen Sie stattdessen die gesamte `loop` mit `timeout`, wenn Sie eine
einzige Ende-zu-Ende-Deadline benötigen.

## Abbruch fügt sich sauber ein {#cancellation-plays-nicely}

Alle fünf Primitive kooperieren mit Verums strukturiertem Abbruch:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Bei Timeout: Beide Aufrufe werden abgebrochen; Sleeps, Timeouts und Retries
// beachten den Abbruch an ihrem nächsten .await-Punkt.
```

## Beobachtbarkeit {#observability}

Geben Sie Resilienz-Telemetrie über den Standard-`Metrics`-Kontext
(`core.context.standard.Metrics`) aus:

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

Erhöhen Sie einen Zähler, wann immer `try_admit` `RateDecision.NotNow(_)`
zurückgibt oder ein Retry ausgelöst wird
(`Metrics.increment("upstream.rate_limited")`), und leiten Sie `Metrics` an
Ihren Dashboard-Exporter weiter (siehe
[`stdlib/context`](/de/docs/stdlib/context)).

## Resilienz-Code testen {#testing-resilience-code}

Verifizieren Sie Breaker-Übergänge deterministisch in Unit-Tests ohne
echten Netzwerkverkehr:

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

Für asynchrone Ende-zu-Ende-Tests stellen Sie Stub-Implementierungen von
`Clock` und `Http` über `provide ... in { ... }` bereit, sodass Deadlines
und Fehlermodi ohne echte Wartezeiten reproduzierbar sind.

## Siehe auch {#see-also}

- **[`stdlib/async`](/de/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP-Client](/de/docs/cookbook/http-client)** — Retries bei echten
  Anfragen.
- **[TCP](/de/docs/cookbook/tcp)** — für Resilienz auf niedrigerer
  Socket-Ebene.
- **[Scheduler](/de/docs/cookbook/scheduler)** — Bulkhead-Komposition auf
  Task-Ebene.
- **[Performance](/de/docs/guides/performance)** — Resilienz vs.
  Tail-Latenz.
