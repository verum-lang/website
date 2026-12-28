---
title: "Limity czasu, ponowienia, wyłączniki obwodów i grodzie"
description: "Wzorce łagodnego obsługiwania awarii niestabilnych usług zdalnych — limity czasu, wykładnicze wycofywanie, wyłączniki obwodów, grodzie i ograniczone kluczowane ograniczniki szybkości."
locale: "pl"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/pl/docs/cookbook/resilience"
---

# Odporność na awarie {#resilience}

Pięć prymitywów składa się na niezawodnych klientów i usługi:

- **Limit czasu (timeout)** — rezygnacja po przekroczeniu czasu.
- **Ponowienie (retry)** — kolejna próba po okresie wycofania z rozrzutem losowym.
- **Wyłącznik obwodu (circuit breaker)** — zaprzestanie obciążania niesprawnej usługi nadrzędnej.
- **Gródź (bulkhead)** — odizolowanie zawodzących podsystemów od zdrowych.
- **Ogranicznik szybkości (rate limiter)** — ograniczenie częstotliwości żądań wychodzących lub przypadających na klienta.

Na tej stronie pokazano każdy z prymitywów z osobna, a następnie sposób ich łączenia w jeden stos.

## Szybki start {#quick-start}

Przetestuj bezpośrednio wbudowane warstwy przeciwciśnienia (backpressure)
i adaptacyjnej współbieżności języka Verum bez zewnętrznych zależności
sieciowych:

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

## Wspólny punkt styku HTTP i typ błędu {#shared-http-seam-and-error-type}

Moduł `core.context.standard` nie dostarcza globalnego kontekstu `Http`;
aplikacje zazwyczaj deklarują cienki `context Http` oparty na
`core.net.Http1Client` w produkcji oraz zaślepce w pamięci w testach, wraz z
domenowym typem sumarycznym błędu:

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

## 1. Limity czasu (timeouts) {#1-timeouts}

`core.net.http.Response` buforuje swoje ciało przed zwróceniem, więc odczyt
ładunku (`resp.into_body()` lub `resp.body_bytes()`) jest synchroniczny.
Opakuj samo asynchroniczne wywołanie HTTP w `core.async.timeout`:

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

`timeout(duration, future)` anuluje wewnętrzny obiekt future, jeśli nie
ukończy się przed upływem `duration`, i zwraca `Result<F.Output, TimeoutError>`.
Anulowanie ma charakter kooperatywny — następuje w punktach `.await`
wewnętrznego obiektu future.

### Propagacja terminu końcowego (deadline) {#deadline-propagation}

**Termin końcowy (deadline)** to bezwzględny czas, do którego musi zakończyć
się cały łańcuch wywołań, zamiast świeżego limitu czasu dla każdego wywołania.
Zadeklaruj kontekst `Deadline`, powiąż konkretnego dostawcę za pomocą
instrukcji `provide` i odczytuj pozostały budżet w wywołaniach podrzędnych:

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

    let user = lookup_user(&req).await?;        // widzi Deadline
    let orders = fetch_orders(user.id).await?;  // widzi Deadline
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

Kontekst `Deadline` rozprowadza jeden budżet pomiędzy zagnieżdżone wywołania:
najbardziej zewnętrzna procedura obsługi ustawia go instrukcją `provide`, a
każdy wywoływany podrzędnie respektuje to, co pozostało.

## 2. Ponawianie z wykładniczym wycofywaniem (backoff) {#2-retry-with-exponential-backoff}

Dla operacji asynchronicznych połącz `core.async.backoff.Backoff` z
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
tej samej chwili, ponowi próbę w tym samym momencie, potęgując obciążenie
podnoszącej się usługi nadrzędnej.

### Predykat ponowienia {#retry-predicate}

Filtruj błędy tak, aby trwałe awarie kończyły się niepowodzeniem natychmiast,
zamiast marnować ponowienia:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // trwały błąd 4xx / kod niepodlegający ponowieniu
        _ => false,
    }
}
```

Odpowiedzi 4xx (z wyjątkiem `429`) zwykle oznaczają trwały błąd po stronie
wywołującego; nie ponawiaj ich.

## 3. Wyłącznik obwodu (circuit breaker) {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, reeksportowany z `core.async`)
modyfikuje swoją maszynę stanów w `is_call_allowed`, `record_success` oraz
`record_failure` (wszystkie trzy przyjmują `&mut self`). Opakuj go w
`Shared<Mutex<CircuitBreaker>>`, gdy współdzielisz go między zadaniami, i
zwalniaj blokadę przed każdym `.await`:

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

Dla procedur obsługi HTTP Weft moduł `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
dostarcza bezblokadową, atomową warstwę pośredniczącą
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

Aktualny stan `CircuitState` wyłącznika i licznik kolejnych błędów możesz
sprawdzić w dowolnym momencie za pomocą `breaker.state()` oraz
`breaker.failure_count()` (albo sprawdzić jego skonfigurowane progi przez
`breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` otwiera obwód po pięciu błędach, czeka
30 s przed przejściem w **HalfOpen** i dopuszcza po jednym wywołaniu próbnym
naraz.

## 4. Gródź (bulkhead) — izolacja {#4-bulkhead-isolation}

Gródź to limit współbieżności, który zapobiega zagłodzeniu zdrowych podsystemów
przez jeden powolny podsystem. W kodzie asynchronicznym używaj
`core.async.semaphore.AsyncSemaphore` (`core.sync.semaphore.Semaphore` jest
odpowiednikiem blokującym wątki):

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

`AsyncSemaphore` zarządza swoim współdzielonym stanem wewnętrznie i wydaje
pozwolenie RAII `SemaphorePermit`, które zwalnia się przy porzuceniu (`drop`).
Odizolowanie `db_sem` (na przykład 20 pozwoleń) od `ai_sem` (na przykład 2
pozwolenia) gwarantuje, że fala powolnych wywołań podsumowywania nie wyczerpie
współbieżności bazy danych.

## 5. Ogranicznik szybkości (rate limiter) {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`) jest protokołem z jedną metodą
synchroniczną zwracającą `RateDecision`:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Jednokluczowe wiadro tokenów, dziurawe wiadro i okno przesuwne {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` przyjmuje najpierw pojemność skoku
(burst), a potem tempo uzupełniania, więc „100/s ze skokiem 10” zapisuje się
jako `TokenBucket.new(10_u64, 100_u64)`:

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
            sleep(wait).await;          // wywołujący wybiera politykę regulacji tempa
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` nigdy nie blokuje ani nie parkuje zadania. Gdy wiadro jest puste,
zwraca `RateDecision.NotNow(Duration)`, dzięki czemu wywołujący decydują, czy
uśpić zadanie, odrzucić obciążenie, czy zwrócić HTTP `429`. Przy współdzieleniu
między zadaniami asynchronicznymi chroń ogranicznik za pomocą
`Shared<Mutex<TokenBucket>>` i zwolnij blokadę przed `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` wygładza ruch wyjściowy do stałego
tempa opróżniania, a `SlidingWindow.new(limit, window_ms)` egzekwuje ścisłe
limity dwukubłowego okna przesuwnego bez skoków powyżej `limit`.

### Ograniczone ograniczanie szybkości per klucz z `KeyedRateLimiter` {#bounded-per-key-rate-limiting-with-keyedratelimiter}

Dla kwot przypadających na adres IP, użytkownika lub klucz API typ
`KeyedRateLimiter<K, L>` (`core.net.proxy.rate_limit`) leniwie tworzy
ogranicznik dla każdego klucza i ogranicza zużycie pamięci za pomocą pamięci
podręcznej LRU o złożoności O(1) (`DEFAULT_MAX_KEYS = 65_536`).

Skonstruuj go albo za pomocą zwykłej funkcji budującej przez
`KeyedRateLimiter.from_fn(builder, max_keys)`, albo z opakowanym
`Heap<dyn LimiterFactory<L>>` przez `KeyedRateLimiter.new(factory)` /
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

Inspekcję oraz zarządzanie aktywną tablicą kluczy wykonasz za pomocą metod:

| Metoda | Przeznaczenie |
| --- | --- |
| `try_admit(key, cost, now)` | Dopuszcza lub odrzuca `key`, leniwie konstruując ogranicznik i eksmitując najdawniej używany klucz po zapełnieniu. |
| `keys()` / `len()` | Liczba aktualnie śledzonych kluczy. |
| `max_keys()` | Skonfigurowany limit pojemności LRU (`DEFAULT_MAX_KEYS` wynosi `65_536`). |
| `evictions()` | Łączny licznik `UInt64` kluczy eksmitowanych pod presją pojemności LRU. |
| `contains_key(&key)` | Sprawdza, czy `key` znajduje się obecnie w pamięci podręcznej. |
| `remove(&key)` / `clear()` | Jawnie usuwa jeden klucz lub czyści pamięć podręczną (z zachowaniem `evictions()`). |

## Pełny stos — składanie wszystkiego razem {#the-full-stack-composing-everything}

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

Od środka na zewnątrz: **wyłącznik obwodu → limit czasu na próbę → ponowienie →
ograniczenie szybkości**. Sprawdzanie ogranicznika szybkości przy każdej próbie
utrzymuje lawiny ponowień w granicach budżetu ruchu wychodzącego. Opakowanie
każdej próby w `timeout` daje każdemu podejściu własny budżet; opakuj całą
pętlę `loop` w `timeout`, gdy potrzebujesz jednego terminu końcowego dla całego
wywołania.

## Anulowanie współpracuje bez zakłóceń {#cancellation-plays-nicely}

Wszystkie pięć prymitywów współpracuje z ustrukturyzowanym anulowaniem:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Po upływie limitu czasu: oba wywołania anulują się czysto w kolejnym punkcie .await.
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
(`Metrics.increment("upstream.rate_limited")`), oraz monitoruj
`limiters.evictions()` na `KeyedRateLimiter`, aby wcześnie wychwycić nasycenie
kardynalności. Zobacz [`stdlib/context`](/pl/docs/stdlib/context).

## Testowanie kodu odpornościowego {#testing-resilience-code}

Weryfikuj przejścia wyłącznika obwodu deterministycznie w testach jednostkowych
bez żywego ruchu sieciowego:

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

W asynchronicznych testach end-to-end instaluj zaślepione implementacje
`Clock` oraz `Http` za pomocą `provide Clock = mock_clock, Http = mock_http { ... }`
(postać bloku instrukcji), aby terminy końcowe i tryby awarii były
deterministyczne bez czekania według zegara ściennego.

## Zobacz także {#see-also}

- **[`stdlib/async`](/pl/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Klient HTTP](/pl/docs/cookbook/http-client)** — ponowienia dla
  rzeczywistych żądań.
- **[Serwer HTTP](/pl/docs/cookbook/http-server)** — przeciwciśnienie po stronie
  serwera i warstwy pośredniczące.
- **[TCP](/pl/docs/cookbook/tcp)** — odporność gniazd na niższym poziomie.
- **[Harmonogram](/pl/docs/cookbook/scheduler)** — komponowanie grodzi na
  poziomie zadań.
- **[Wydajność](/pl/docs/guides/performance)** — odporność a opóźnienia ogonowe.
