---
title: Timeouts, Retries, Circuit Breaker, Bulkheads
description: Muster für kontrolliertes Fehlschlagen bei unzuverlässigen Remote-Diensten — Timeouts, exponentieller Backoff, Circuit Breaker, Bulkheads und begrenzte schlüsselbasierte Rate Limiter.
locale: "de"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/de/docs/cookbook/resilience"
---

# Resilienz {#resilience}

Fünf Primitive lassen sich zu robusten Clients und Diensten kombinieren:

- **Timeout** — irgendwann aufgeben.
- **Retry** — nach einem Backoff mit Jitter erneut versuchen.
- **Circuit Breaker** — einen nicht gesunden Upstream-Dienst nicht weiter überlasten.
- **Bulkhead** — fehlschlagende Subsysteme von gesunden isolieren.
- **Rate Limiter** — die Frequenz ausgehender oder clientbezogener Anfragen begrenzen.

Diese Seite zeigt jedes Primitiv einzeln und anschließend, wie man sie
zusammen stapelt.

## Schnellstart {#quick-start}

Testen Sie Verums integrierte Backpressure- und Adaptive-Concurrency-Layer direkt
ohne externe Netzwerkabhängigkeiten:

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

## Gemeinsame HTTP-Schnittstelle und Fehlertyp {#shared-http-seam-and-error-type}

`core.context.standard` liefert keinen globalen `Http`-Kontext aus;
Anwendungen deklarieren typischerweise einen schlanken `context Http`, der in
der Produktion auf `core.net.Http1Client` und in Tests auf einem
In-Memory-Stub basiert, zusammen mit einem fachlichen Fehlersummentyp:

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

## 1. Timeouts {#1-timeouts}

`core.net.http.Response` puffert seinen Body vor der Rückgabe, sodass das
Auslesen der Nutzlast (`resp.into_body()` oder `resp.body_bytes()`) synchron
erfolgt. Umschließen Sie den asynchronen HTTP-Aufruf selbst mit
`core.async.timeout`:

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

`timeout(duration, future)` bricht das innere Future ab, wenn es nicht
innerhalb von `duration` abgeschlossen wurde, und gibt
`Result<F.Output, TimeoutError>` zurück. Der Abbruch erfolgt kooperativ — er
greift an den `.await`-Punkten des inneren Futures.

### Deadline-Weitergabe {#deadline-propagation}

Eine **Deadline** ist der absolute Zeitpunkt, bis zu dem eine gesamte
Aufrufkette abgeschlossen sein muss, statt eines pro Aufruf neu startenden
Timeouts. Deklarieren Sie einen `Deadline`-Kontext, binden Sie einen
konkreten Provider über die `provide`-Anweisung und lesen Sie das verbleibende
Zeitbudget in nachgelagerten Aufrufen aus:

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

    let user = lookup_user(&req).await?;        // beobachtet Deadline
    let orders = fetch_orders(user.id).await?;  // beobachtet Deadline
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

Ein `Deadline`-Kontext verteilt ein einzelnes Zeitbudget über verschachtelte
Aufrufe: Der äußerste Handler setzt es mit `provide`, und jeder nachgelagerte
Aufgerufene hält das verbleibende Budget ein.

## 2. Retry mit exponentiellem Backoff {#2-retry-with-exponential-backoff}

Für asynchrone Operationen kombinieren Sie `core.async.backoff.Backoff` mit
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
selben Moment fehlschlagen, ihren Versuch im Gleichschritt und verstärken die
Last auf einem sich erholenden Upstream.

### Retry-Prädikat {#retry-predicate}

Filtern Sie Fehler, damit dauerhafte Fehlschläge sofort abbrechen, statt
Retries zu verbrennen:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // dauerhafter 4xx- / nicht wiederholbarer Status
        _ => false,
    }
}
```

4xx-Antworten (außer `429`) deuten meist auf einen dauerhaften Fehler des
Aufrufers hin; wiederholen Sie sie nicht.

## 3. Circuit Breaker {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, aus `core.async` re-exportiert)
verändert seinen Zustandsautomaten bei `is_call_allowed`, `record_success`
und `record_failure` (alle drei nehmen `&mut self`). Kapseln Sie ihn in
`Shared<Mutex<CircuitBreaker>>`, wenn er zwischen Tasks geteilt wird, und
geben Sie den Lock vor jedem `.await` frei:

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

Fragen Sie den aktuellen `CircuitState` des Breakers und den Zähler für
aufeinanderfolgende Fehlschläge jederzeit über `breaker.state()` und
`breaker.failure_count()` ab (oder prüfen Sie seine konfigurierten
Schwellenwerte über `breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` löst nach fünf Fehlschlägen aus,
wartet 30 s bis zum Übergang in **HalfOpen** und lässt jeweils einen
Testaufruf zu.

## 4. Bulkhead — Isolation {#4-bulkhead-isolation}

Ein Bulkhead ist eine Nebenläufigkeitsobergrenze, die verhindert, dass ein
langsames Subsystem gesunde Subsysteme aushungert. Verwenden Sie
`core.async.semaphore.AsyncSemaphore` in asynchronem Code
(`core.sync.semaphore.Semaphore` ist das thread-blockierende Gegenstück):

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

`AsyncSemaphore` verwaltet seinen geteilten Zustand intern und gibt ein
RAII-`SemaphorePermit` aus, das beim Drop freigegeben wird. Die Isolierung
von `db_sem` (zum Beispiel 20 Permits) von `ai_sem` (zum Beispiel 2 Permits)
stellt sicher, dass ein Schub langsamer Zusammenfassungsaufrufe die
Datenbank-Nebenläufigkeit nicht erschöpfen kann.

## 5. Rate Limiter {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`) ist ein Protokoll mit einer
einzigen synchronen Methode, die eine `RateDecision` zurückgibt:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Einzelschlüssel-Token-Bucket, Leaky Bucket und Sliding Window {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` nimmt zuerst die Burst-Kapazität
und an zweiter Stelle die Nachfüllrate entgegen; „100/s mit einem Burst von
10“ ist daher `TokenBucket.new(10_u64, 100_u64)`:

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
            sleep(wait).await;          // Aufrufer wählt Taktungspolitik
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` blockiert oder parkt niemals eine Task. Ist der Bucket leer, gibt
es `RateDecision.NotNow(Duration)` zurück, sodass Aufrufer entscheiden, ob sie
schlafen, Last abwerfen oder HTTP `429` zurückgeben. Wird der Limiter zwischen
asynchronen Tasks geteilt, schützen Sie ihn mit `Shared<Mutex<TokenBucket>>`
und geben Sie den Lock vor `sleep(wait).await` frei.

`LeakyBucket.new(capacity, rate_per_s)` glättet die Ausgabe auf eine
gleichmäßige Abflussrate, und `SlidingWindow.new(limit, window_ms)` setzt
strikte Zwei-Bucket-Sliding-Window-Obergrenzen ohne Bursts über `limit`
durch.

### Begrenztes schlüsselbasiertes Rate-Limiting mit `KeyedRateLimiter` {#bounded-per-key-rate-limiting-with-keyedratelimiter}

Für Pro-IP-, Pro-Benutzer- oder Pro-API-Key-Kontingente instanziiert
`KeyedRateLimiter<K, L>` (`core.net.proxy.rate_limit`) verzögert einen
Limiter pro Schlüssel und begrenzt den Speicher mit einem O(1)-LRU-Cache
(`DEFAULT_MAX_KEYS = 65_536`).

Konstruieren Sie ihn entweder mit einer einfachen Builder-Funktion über
`KeyedRateLimiter.from_fn(builder, max_keys)` oder mit einem geboxten
`Heap<dyn LimiterFactory<L>>` über `KeyedRateLimiter.new(factory)` /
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

Prüfen und verwalten Sie die aktive Schlüsseltabelle mit:

| Methode | Zweck |
| --- | --- |
| `try_admit(key, cost, now)` | Lässt `key` zu oder weist ihn ab, konstruiert verzögert einen Limiter und verdrängt bei Überfüllung den am längsten nicht genutzten Schlüssel. |
| `keys()` / `len()` | Anzahl der aktuell verfolgten Schlüssel. |
| `max_keys()` | Konfigurierte LRU-Kapazitätsobergrenze (`DEFAULT_MAX_KEYS` ist `65_536`). |
| `evictions()` | Kumulative `UInt64`-Anzahl der durch LRU-Kapazitätsdruck verdrängten Schlüssel. |
| `contains_key(&key)` | Prüft, ob `key` aktuell im Cache liegt. |
| `remove(&key)` / `clear()` | Entfernt explizit einen Schlüssel oder leert den Cache (unter Beibehaltung von `evictions()`). |

## Der vollständige Stack — alles zusammensetzen {#the-full-stack-composing-everything}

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

Von innen nach außen: **Circuit Breaker → Timeout pro Versuch → Retry →
Rate Limit**. Das Prüfen des Rate Limiters bei jedem Versuch hält
Retry-Stürme innerhalb Ihres ausgehenden Budgets. Ein `timeout` um jeden
Versuch gibt jedem Versuch sein eigenes Budget; umschließen Sie die gesamte
`loop` mit `timeout`, wenn Sie eine einzige Ende-zu-Ende-Deadline benötigen.

## Abbruch fügt sich sauber ein {#cancellation-plays-nicely}

Alle fünf Primitive kooperieren mit strukturiertem Abbruch:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Bei Timeout: Beide Aufrufe brechen sauber an ihrem nächsten .await-Punkt ab.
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
(`Metrics.increment("upstream.rate_limited")`), und überwachen Sie
`limiters.evictions()` auf `KeyedRateLimiter`, um Kardinalitätssättigung früh
zu erkennen. Siehe [`stdlib/context`](/de/docs/stdlib/context).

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

Für asynchrone Ende-zu-Ende-Tests installieren Sie Stub-Implementierungen von
`Clock` und `Http` mit `provide Clock = mock_clock, Http = mock_http { ... }`
(Anweisungsblockform), sodass Deadlines und Fehlermodi ohne echte
Wartezeiten deterministisch sind.

## Siehe auch {#see-also}

- **[`stdlib/async`](/de/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP-Client](/de/docs/cookbook/http-client)** — Retries bei echten
  Anfragen.
- **[HTTP-Server](/de/docs/cookbook/http-server)** — serverseitiger
  Gegendruck (Backpressure) und Middleware-Schichten.
- **[TCP](/de/docs/cookbook/tcp)** — Resilienz auf niedrigerer Socket-Ebene.
- **[Scheduler](/de/docs/cookbook/scheduler)** — Bulkhead-Komposition auf
  Task-Ebene.
- **[Performance](/de/docs/guides/performance)** — Resilienz vs.
  Tail-Latenz.
