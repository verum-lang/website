---
title: Timeouts, Retries, Circuit Breaker, Bulkheads
description: Muster für kontrolliertes Fehlschlagen bei unzuverlässigen Remote-Diensten.
locale: "de"
canonicalId: "cookbook/resilience"
canonicalSha256: "c79903022301d445"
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
async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(resp) => resp.body().await.map_err(Error.from),
        Result.Err(_)   => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` bricht das innere Future ab, wenn es nicht
innerhalb von `duration` abgeschlossen wurde. Der Abbruch erfolgt
kooperativ — er greift genau an den eigenen `.await`-Punkten des inneren
Futures.

### Deadline-Weitergabe {#deadline-propagation}

Eine **Deadline** ist der absolute Zeitpunkt, bis zu dem etwas abgeschlossen
sein muss, statt eines pro Aufruf neu startenden Timeouts. Nützlich in
RPC-Ketten:

```verum
async fn handle(req: Request) -> Response
    using [Database, Clock]
{
    let deadline = Clock.now() + Duration.from_header(&req.headers)
        .unwrap_or(3.secs());

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // sieht die Deadline
        let orders = fetch_orders(user.id).await?;  // sieht die Deadline
        compose(user, orders)
    }
}

async fn fetch_orders(uid: UserId) -> List<Order>
    using [Database, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.ZERO {
        return Result.Err(Error.Deadline);
    }
    timeout(remaining, query_orders(uid)).await?
}
```

Ein `Deadline`-Kontext verteilt ein einzelnes Zeitbudget über verschachtelte
Aufrufe. Der äußerste Aufruf setzt es; jeder innere Aufruf hält es ein.

## 2. Retry mit exponentiellem Backoff {#2-retry-with-exponential-backoff}

```verum
async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    execute_with_retry_config(
        || async { Http.get(url).await?.body().await },
        RetryConfig {
            max_attempts: 5,
            initial_backoff_ms: 200,
            max_backoff_ms: 10_000,
            backoff_factor: 2.0,
            jitter: true,
            retry_on: |e| matches_transient_error(e),
        },
    ).await
}
```

### Jitter {#jitter}

Setzen Sie `jitter: true`. Ohne Jitter wiederholen alle *N* Clients, die im
selben Moment fehlschlagen, ihren Versuch exakt im selben Augenblick und
überlasten den Server. Mit Jitter wiederholt jeder Client zu einem zufälligen
Zeitpunkt innerhalb des Zeitfensters.

### Retry-Prädikat {#retry-predicate}

Mit `retry_on` legen Sie fest, bei welchen Fehlern sich ein erneuter Versuch
lohnt. Häufiges Muster:

```verum
fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Network(NetworkError.TemporaryFailure) => true,
        Error.Http(HttpError.Status(503 | 504 | 429)) => true,
        Error.Http(HttpError.Status(_)) => false,     // dauerhaft
        _ => false,
    }
}
```

4xx-Codes (außer 429) deuten meist auf einen dauerhaften Fehler des Aufrufers
hin; hier nicht erneut versuchen.

## 3. Circuit Breaker {#3-circuit-breaker}

```verum
let breaker = Shared.new(CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold: 5,
    reset_timeout_ms: 30_000,
    half_open_max_calls: 1,
}));

async fn call_breaker(b: &CircuitBreaker, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    if !b.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match Http.get(url).await {
        Result.Ok(r)  => {
            match r.body().await {
                Result.Ok(v)  => { b.record_success(); Result.Ok(v) }
                Result.Err(e) => { b.record_failure(); Result.Err(Error.from(e)) }
            }
        }
        Result.Err(e) => { b.record_failure(); Result.Err(Error.from(e)) }
    }
}
```

Zustandsautomat:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N Fehlschläge
    Open --> HalfOpen: Abkühlzeit abgelaufen
    HalfOpen --> Closed: Erfolg
    HalfOpen --> Open: Fehlschlag
```

- **Closed**: Aufrufe fließen durch; Fehlschläge erhöhen einen Zähler.
- **Open**: Aufrufe schlagen sofort fehl; periodische Abkühlphase.
- **HalfOpen**: begrenzte Testaufrufe; bei Erfolg Rückkehr zu Closed;
  schlägt einer fehl, zurück zu Open.

Passen Sie die Schwellenwerte an Ihr SLO an. `failure_threshold: 5` bei
`reset_timeout_ms: 30_000` bedeutet: „Fünf Fehlschläge innerhalb von 30 s
lösen den Breaker aus.“

## 4. Bulkhead — Isolation {#4-bulkhead-isolation}

Ein Bulkhead ist eine Nebenläufigkeitsobergrenze, die verhindert, dass ein
Subsystem sämtliche Ressourcen aufbraucht:

```verum
let db_sem = Shared.new(Semaphore.new(20));    // max. 20 DB-Aufrufe gleichzeitig
let ai_sem = Shared.new(Semaphore.new(2));     // max. 2 KI-Aufrufe (teuer)

async fn handle_request(req: Request) -> Response
    using [Database, AiClient]
{
    let db_permit = db_sem.acquire().await;
    let rows = Database.query(&req, List.new()).await?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await;
    let summary = AiClient.summarise(&rows).await?;
    drop(ai_permit);

    Response.new(summary)
}
```

Ohne `ai_sem` könnte ein Schub an KI-Aufrufen alle Task-Slots belegen und
die Datenbank-Handler aushungern. Mit ihm reihen sich KI-Aufrufe in die
Warteschlange ein, während die DB-Seite reaktionsfähig bleibt.

## 5. Rate Limiter {#5-rate-limiter}

`RateLimiter` ist ein PROTOKOLL mit einer einzigen, synchronen Methode, und
die ausgelieferten Implementierungen sind die konkreten Typen:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` — `capacity` ist der Burst, daher
ist „100/s mit einem Burst von 10“ `TokenBucket.new(10, 100)`:

```verum
let mut limiter = TokenBucket.new(10, 100);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1, Instant.now()) {
        RateDecision.Admit       => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // IHRE Taktungspolitik
            Http.send(req).await
        }
    }
}
```

**Das Warten müssen Sie selbst schreiben — und genau das ist der wichtige
Unterschied.** `try_admit` ENTSCHEIDET; es stellt nichts in eine
Warteschlange, blockiert nicht und führt kein `await` aus. Es gibt
`NotNow(Duration)` zurück — wie lange es bis zum nächsten Token dauert —,
und der Aufrufer entscheidet, ob er schläft, die Anfrage verwirft oder
sofort fehlschlägt. Diese Seite zeigte früher `limiter.acquire(1).await`,
was einen Limiter versprach, der den Task für Sie parkt. Eine solche Methode
existiert nicht, und Code, der dagegen geschrieben wird, würde weder
kompilieren noch etwas drosseln.

`LeakyBucket.new(capacity, rate_per_s)` und
`SlidingWindow.new(limit, window_ms)` implementieren dasselbe Protokoll für
strikte Taktung bzw. für das Zählen in festen Zeitfenstern;
`KeyedRateLimiter` kapselt jeden davon pro Schlüssel.

## Der vollständige Stack — alles zusammensetzen {#the-full-stack-composing-everything}

```verum
async fn resilient_call(url: &Url, b: &CircuitBreaker, limiter: &RateLimiter)
    -> Result<Bytes, Error>
    using [Http]
{
    limiter.acquire(1).await;                            // Rate Limit
    timeout(10.secs(),                                   // globale Deadline
        execute_with_retry_config(
            || call_breaker(b, url),                    // Retry + Breaker
            RetryConfig.exponential(3, 200.millis())),
    ).await?
}
```

Von innen nach außen: **Rate Limit → Breaker → Retry → Timeout**. Der Rate
Limiter liegt ganz außen, damit die Drosselung auch bei Retry-Stürmen
greift. Das Timeout liegt innerhalb des Retry-Stacks am weitesten innen
(jeder Versuch hat sein eigenes Budget) — tauschen Sie die Reihenfolge, wenn
Sie ein globales Budget über alle Retries hinweg wünschen.

## Abbruch fügt sich sauber ein {#cancellation-plays-nicely}

Alle fünf Primitive kooperieren mit Verums strukturiertem Abbruch:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Bei Timeout: Beide Aufrufe werden abgebrochen; Breaker/Retries beachten
// den Abbruch und kehren umgehend zurück.
```

## Beobachtbarkeit {#observability}

Jedes Primitiv stellt Metriken bereit:

```verum
let metrics = breaker.metrics();
print(f"state: {metrics.state}");            // Closed | Open | HalfOpen
print(f"failure count: {metrics.failures}");
print(f"last trip: {metrics.last_trip_at}");

let rl_metrics = limiter.metrics();
print(f"throttled: {rl_metrics.throttled_count}");
```

Leiten Sie diese für Dashboards an einen `Metrics`-Kontext weiter (siehe
[`stdlib/sys`](/de/docs/stdlib/sys)).

## Resilienz-Code testen {#testing-resilience-code}

Verwenden Sie eine `FakeClock` + einen injizierbaren `Http`-Mock:

```verum
@test
async fn breaker_trips_after_five_failures() {
    let mut mock_http = MockHttp.new()
        .on_get(url, || Result.Err(HttpError.Timeout));
    let breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 5, ..Default.default()
    });

    provide Http = mock_http in {
        for _ in 0..5 {
            let _ = call_breaker(&breaker, &url).await;
        }
        assert(!breaker.is_call_allowed());
    }
}
```

## Siehe auch {#see-also}

- **[`stdlib/async`](/de/docs/stdlib/async)** — `timeout`, `RateLimiter`,
  `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP-Client](/de/docs/cookbook/http-client)** — Retries bei echten
  Anfragen.
- **[TCP](/de/docs/cookbook/tcp)** — für Resilienz auf niedrigerer
  Socket-Ebene.
- **[Scheduler](/de/docs/cookbook/scheduler)** — Bulkhead-Komposition auf
  Task-Ebene.
- **[Performance](/de/docs/guides/performance)** — Resilienz vs.
  Tail-Latenz.
