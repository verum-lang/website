---
title: "Limity czasu, ponowienia, wyłączniki obwodów i grodzie"
description: Wzorce łagodnego obsługiwania awarii niestabilnych usług zdalnych.
locale: "pl"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/pl/docs/cookbook/resilience"
---

# Odporność na awarie {#resilience}

Pięć prymitywów składa się na niezawodnych klientów:

- **Limit czasu (timeout)** — rezygnacja po przekroczeniu czasu.
- **Ponowienie (retry)** — kolejna próba po okresie wycofania.
- **Wyłącznik obwodu (circuit breaker)** — zaprzestanie obciążania niesprawnej usługi.
- **Gródź (bulkhead)** — odizolowanie zawodzących podsystemów od zdrowych.
- **Ogranicznik szybkości (rate limiter)** — ograniczenie częstotliwości żądań wychodzących.

Na tej stronie pokazano każdy z nich z osobna, a następnie sposób ich łączenia.

## 1. Limity czasu (timeouts) {#1-timeouts}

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

`timeout(duration, future)` anuluje wewnętrzny obiekt future, jeśli nie
ukończy się przed upływem `duration`, i zwraca `Result<F.Output, TimeoutError>`.
Anulowanie ma charakter kooperatywny — następuje w punktach `.await`
wewnętrznego obiektu future.

### Propagacja terminu końcowego (deadline) {#deadline-propagation}

**Termin końcowy (deadline)** to bezwzględny czas, do którego musi zakończyć
się cały łańcuch wywołań, zamiast świeżego limitu czasu dla każdego wywołania.
Jest to przydatne w łańcuchach RPC:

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
        let user = lookup_user(req.id).await?;      // widzi deadline
        let orders = fetch_orders(user.id).await?;  // widzi deadline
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

Kontekst `Deadline` rozprowadza pojedynczy budżet czasu po zagnieżdżonych
wywołaniach. Najbardziej zewnętrzne wywołanie go ustawia; każde wywołanie
wewnętrzne go przestrzega.

## 2. Ponawianie z wykładniczym wycofywaniem (backoff) {#2-retry-with-exponential-backoff}

Dla operacji asynchronicznych użyj `core.async.backoff.Backoff` razem z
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

Dla operacji synchronicznych biblioteka standardowa udostępnia również:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) oraz
  `retry_with_strategy(operation, options)` (a także `retry`, `retry_jittered`,
  `retry_linear` i `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  oraz `execute_with_retry_config(op, config)` dla synchronicznych domknięć
  `fn() -> Result<T, Text>`.

### Rozrzut losowy (jitter) {#jitter}

Preferuj `Backoff.exponential_full_jitter` lub
`Backoff.exponential_decorrelated` (albo `RetryBackoff.ExponentialJitter` dla
ponowień synchronicznych). Bez rozrzutu losowego *N* klientów, którzy zawiodą w
tej samej chwili, ponowi próbę w tej samej chwili, zasypując serwer. Z
rozrzutem każdy klient rozkłada swoje ponowienie w czasie okna.

### Predykat ponowienia {#retry-predicate}

Filtruj błędy tak, aby trwałe awarie kończyły się niepowodzeniem natychmiast,
zamiast marnować ponowienia:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // trwały błąd 4xx / kod niepodlegający ponowieniu
        _ => false,
    }
}
```

Odpowiedzi 4xx (z wyjątkiem 429) zwykle oznaczają trwały błąd po stronie
wywołującego; nie ponawiaj ich.

## 3. Wyłącznik obwodu (circuit breaker) {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, reeksportowany z `core.async`)
modyfikuje swoją maszynę stanów w `is_call_allowed`, `record_success` oraz
`record_failure` (wszystkie trzy przyjmują `&mut self`). Opakuj go w
`Shared<Mutex<CircuitBreaker>>`, gdy współdzielisz go między zadaniami, i
zwalniaj blokadę przed każdym `.await`:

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

Dla procedur obsługi HTTP Weft moduł `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
dostarcza bezblokadowe, atomowe oprogramowanie pośredniczące
(`CircuitBreakerLayer.new(5, 30_000, 2)` lub `CircuitBreakerLayer.default()`).

Maszyna stanów:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N błędów
    Open --> HalfOpen: czas oczekiwania minął
    HalfOpen --> Closed: sukces
    HalfOpen --> Open: błąd
```

- **Closed**: wywołania przechodzą; błędy zwiększają `failure_count`.
- **Open**: wywołania kończą się szybkim błędem do czasu upływu `reset_timeout_ms`.
- **HalfOpen**: dopuszczanych jest maksymalnie `half_open_max_calls` wywołań
  próbnych; sukces przywraca stan **Closed**, natomiast dowolny błąd przełącza
  z powrotem w **Open**.

Dostosuj progi do swojego SLO. `CircuitBreakerConfig.new(5, 30_000, 1)`
otwiera obwód po pięciu błędach, czeka 30 s przed przejściem w **HalfOpen** i
dopuszcza po jednym wywołaniu próbnym naraz.

## 4. Gródź (bulkhead) — izolacja {#4-bulkhead-isolation}

Gródź to limit współbieżności, który zapobiega zużyciu wszystkich zasobów przez
jeden podsystem. W kodzie asynchronicznym używaj `core.async.semaphore.AsyncSemaphore`
(`core.sync.semaphore.Semaphore` jest odpowiednikiem blokującym wątki):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // maks. 20 równoczesnych zapytań DB
let ai_sem = AsyncSemaphore.new(2);     // maks. 2 wywołania AI (kosztowne)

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

`AsyncSemaphore` zarządza już wewnętrznie swoim współdzielonym stanem i wydaje
pozwolenie RAII `SemaphorePermit`, które zwraca je przy zniszczeniu (`drop`).
Bez `ai_sem` fala powolnych wywołań podsumowywania mogłaby zagłodzić procedury
obsługi bazy danych. Z nim nadmiarowe wywołania czekają na pozwolenie, podczas
gdy część bazodanowa pozostaje responsywna.

## 5. Ogranicznik szybkości (rate limiter) {#5-rate-limiter}

`RateLimiter` jest protokołem z pojedynczą metodą synchroniczną, a biblioteka
standardowa dostarcza konkretne implementacje w `core.net.proxy.rate_limit`:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` przyjmuje najpierw pojemność skoku
(burst), a potem tempo uzupełniania, więc „100/s ze skokiem 10” zapisuje się
jako `TokenBucket.new(10_u64, 100_u64)`:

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
            sleep(wait).await;          // wywołujący wybiera politykę regulacji tempa
            Http.send(req).await
        }
    }
}
```

`try_admit` jest wyłącznie decyzją — nigdy nie blokuje, nie kolejkuje ani nie
usypia zadania. Gdy wiadro jest puste, zwraca `RateDecision.NotNow(Duration)`,
informując, jak długo trzeba czekać na kolejny token, i pozostawiając wybór,
czy uśpić zadanie, odrzucić obciążenie, czy szybko zakończyć błędem HTTP 429.
Przy współdzieleniu między zadaniami asynchronicznymi chroń ogranicznik za
pomocą `Shared<Mutex<TokenBucket>>` i zwolnij blokadę przed `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` oraz `SlidingWindow.new(limit, window_ms)`
implementują ten sam protokół dla wygładzania ruchu wyjściowego oraz zliczania
w oknie przesuwnym; `KeyedRateLimiter` rozdziela ograniczniki per klucz.

## Pełny stos — składanie wszystkiego razem {#the-full-stack-composing-everything}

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
        // Ograniczaj szybkość każdej próby (wliczając ponowienia)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Limit czasu dla pojedynczej próby opakowujący wywołanie chronione wyłącznikiem obwodu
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

Od środka na zewnątrz: **wyłącznik obwodu → limit czasu na próbę → ponowienie →
ograniczenie szybkości**. Sprawdzanie ogranicznika szybkości przed każdą próbą
gwarantuje, że lawiny ponowień mieszczą się w budżecie ruchu wychodzącego.
Umieszczenie `timeout` wokół każdej próby daje każdemu podejściu osobny budżet;
opakuj zamiast tego całą pętlę `loop` w `timeout`, gdy potrzebujesz jednego
terminu końcowego dla całego wywołania.

## Anulowanie współpracuje bez zakłóceń {#cancellation-plays-nicely}

Wszystkie pięć prymitywów współpracuje z ustrukturyzowanym anulowaniem w języku
Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Po upływie limitu czasu: oba wywołania są anulowane; uśpienia, limity czasu
// oraz ponowienia respektują anulowanie w kolejnym punkcie .await.
```

## Obserwowalność {#observability}

Emituj telemetrię odporności przez standardowy kontekst `Metrics`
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

Zwiększaj licznik za każdym razem, gdy `try_admit` zwróci
`RateDecision.NotNow(_)` lub nastąpi ponowienie
(`Metrics.increment("upstream.rate_limited")`), i kieruj `Metrics` do eksportera
swojego panelu monitorowania (zobacz [`stdlib/context`](/pl/docs/stdlib/context)).

## Testowanie kodu odpornościowego {#testing-resilience-code}

Weryfikuj przejścia wyłącznika obwodu deterministycznie w testach jednostkowych
bez prawdziwego ruchu sieciowego:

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

W asynchronicznych testach end-to-end dostarczaj zaślepione implementacje
`Clock` i `Http` poprzez `provide ... in { ... }`, aby terminy końcowe i tryby
awarii były powtarzalne bez rzeczywistego czekania zegarowego.

## Zobacz także {#see-also}

- **[`stdlib/async`](/pl/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Klient HTTP](/pl/docs/cookbook/http-client)** — ponowienia dla
  rzeczywistych żądań.
- **[TCP](/pl/docs/cookbook/tcp)** — odporność gniazd na niższym poziomie.
- **[Harmonogram](/pl/docs/cookbook/scheduler)** — komponowanie grodzi na
  poziomie zadań.
- **[Wydajność](/pl/docs/guides/performance)** — odporność a opóźnienia ogonowe
  (tail latency).
