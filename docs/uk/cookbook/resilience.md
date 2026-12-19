---
title: Таймаути, повторні спроби, автоматичні вимикачі, ізолювальні перебірки
description: Патерни для коректної обробки збоїв при роботі з нестабільними віддаленими сервісами.
locale: "uk"
canonicalId: "cookbook/resilience"
canonicalSha256: "c79903022301d445"
slug: "/uk/docs/cookbook/resilience"
---

# Стійкість до збоїв {#resilience}

П'ять примітивів компонуються для побудови надійних клієнтів:

- **Таймаут (Timeout)** — вчасно зупинитися.
- **Повторна спроба (Retry)** — повторити після затримки (backoff).
- **Автоматичний вимикач (Circuit breaker)** — припинити навантажувати несправний сервіс.
- **Ізолювальна перебірка (Bulkhead)** — ізолювати підсистеми зі збоями від здорових.
- **Обмежувач частоти (Rate limiter)** — обмежити частоту вихідних запитів.

На цій сторінці кожен примітив розглянуто окремо, а потім показано, як об'єднати їх разом.

## 1. Таймаути {#1-timeouts}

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

`timeout(duration, future)` скасовує внутрішнє майбутнє (future), якщо воно не завершилося за час `duration`. Скасування є кооперативним — воно спрацьовує у власних точках `.await` внутрішнього майбутнього.

### Поширення граничного терміну {#deadline-propagation}

**Граничний термін (deadline)** — це абсолютний момент часу, до якого операція має завершитися, а не свіжий таймаут на кожен виклик. Це корисно в ланцюжках RPC:

```verum
async fn handle(req: Request) -> Response
    using [Database, Clock]
{
    let deadline = Clock.now() + Duration.from_header(&req.headers)
        .unwrap_or(3.secs());

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // бачить deadline
        let orders = fetch_orders(user.id).await?;  // бачить deadline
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

Контекст `Deadline` розподіляє єдиний бюджет часу між вкладеними викликами. Зовнішній виклик встановлює його; кожен внутрішній виклик його дотримується.

## 2. Повторна спроба з експоненційною затримкою {#2-retry-with-exponential-backoff}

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

### Джитер {#jitter}

Встановлюйте `jitter: true`. Без джитера *N* клієнтів, які зазнали збою в одну мить, повторять спробу в ту саму мить і створять сплеск навантаження на сервер. Із джитером кожен клієнт повторює запит у випадковий момент у межах вікна.

### Предикат повторної спроби {#retry-predicate}

`retry_on` дає змогу обрати, які помилки варто повторювати. Типовий вигляд:

```verum
fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Network(NetworkError.TemporaryFailure) => true,
        Error.Http(HttpError.Status(503 | 504 | 429)) => true,
        Error.Http(HttpError.Status(_)) => false,     // постійна помилка
        _ => false,
    }
}
```

Коди 4xx (окрім 429) зазвичай свідчать про постійну помилку на боці клієнта; не повторюйте їх.

## 3. Автоматичний вимикач {#3-circuit-breaker}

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

Скінченний автомат:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N збоїв
    Open --> HalfOpen: час охолодження минув
    HalfOpen --> Closed: успіх
    HalfOpen --> Open: збій
```

- **Closed**: виклики проходять; збої збільшують лічильник.
- **Open**: виклики завершуються миттєво зі збоєм; періодичне охолодження.
- **HalfOpen**: обмежена кількість пробних викликів; якщо вони успішні, переходить у Closed; якщо будь-який зазнає збою — назад в Open.

Налаштуйте пороги відповідно до вашого SLO. `failure_threshold: 5` разом із `reset_timeout_ms: 30_000` означає «п'ять збоїв протягом 30 с перемикають вимикач».

## 4. Ізолювальна перебірка — ізоляція {#4-bulkhead-isolation}

Ізолювальна перебірка — це обмеження конкурентності, яке не дає одній підсистемі вичерпати всі ресурси:

```verum
let db_sem = Shared.new(Semaphore.new(20));    // щонайбільше 20 одночасних викликів БД
let ai_sem = Shared.new(Semaphore.new(2));     // щонайбільше 2 виклики ШІ (дорогі)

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

Без `ai_sem` сплеск викликів ШІ міг би зайняти всі слоти завдань і позбавити ресурсів обробники бази даних. Із ним виклики ШІ стають у чергу, тоді як підсистема БД залишається чутливою.

## 5. Обмежувач частоти {#5-rate-limiter}

`RateLimiter` — це ПРОТОКОЛ з одним синхронним методом, а вбудовані реалізації є конкретними типами:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` — `capacity` задає допустимий сплеск, тож «100/с зі сплеском 10» записується як `TokenBucket.new(10, 100)`:

```verum
let mut limiter = TokenBucket.new(10, 100);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1, Instant.now()) {
        RateDecision.Admit       => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // ВАША політика регулювання темпу
            Http.send(req).await
        }
    }
}
```

**Очікування пишете ви самі — і це важлива відмінність, яку варто знати.** `try_admit` УХВАЛЮЄ РІШЕННЯ; він не ставить у чергу, не блокує і не очікує (`await`). Він повертає `NotNow(Duration)` — скільки часу залишилося до наступного токена — а викликач сам вирішує: заснути, відкинути запит чи завершитися негайною помилкою. Раніше на цій сторінці було показано `limiter.acquire(1).await`, що обіцяло обмежувач, який сам призупиняє завдання. Такого методу не існує, і написаний під нього код не скомпілювався б і не регулював би темп.

`LeakyBucket.new(capacity, rate_per_s)` і `SlidingWindow.new(limit, window_ms)` реалізують той самий протокол для жорсткого вирівнювання темпу та підрахунку у фіксованому вікні; `KeyedRateLimiter` обгортає будь-який із них із прив'язкою до ключа.

## Повний стек — компонування всього разом {#the-full-stack-composing-everything}

```verum
async fn resilient_call(url: &Url, b: &CircuitBreaker, limiter: &RateLimiter)
    -> Result<Bytes, Error>
    using [Http]
{
    limiter.acquire(1).await;                            // обмеження частоти
    timeout(10.secs(),                                // глобальний граничний термін
        execute_with_retry_config(
            || call_breaker(b, url),                    // повторна спроба + вимикач
            RetryConfig.exponential(3, 200.millis())),
    ).await?
}
```

Ззовні всередину: **обмеження частоти → вимикач → повторна спроба → таймаут**. Обмежувач частоти стоїть на самому початку, щоб дроселювання працювало навіть під час штормів повторних спроб. Таймаут розташовано найглибше всередині стека повторних спроб (кожна спроба має власний бюджет часу) — поміняйте їх місцями, якщо потрібен спільний бюджет на всі спроби.

## Коректна взаємодія зі скасуванням {#cancellation-plays-nicely}

Усі п'ять примітивів кооперативно працюють зі структурованим скасуванням у Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Після таймауту: обидва виклики скасовуються; вимикачі та повторні спроби
// дотримуються скасування й оперативно завершуються.
```

## Спостережуваність {#observability}

Кожен примітив надає метрики:

```verum
let metrics = breaker.metrics();
print(f"state: {metrics.state}");            // Closed | Open | HalfOpen
print(f"failure count: {metrics.failures}");
print(f"last trip: {metrics.last_trip_at}");

let rl_metrics = limiter.metrics();
print(f"throttled: {rl_metrics.throttled_count}");
```

Направляйте їх до контексту `Metrics` (див. [`stdlib/sys`](/uk/docs/stdlib/sys)) для дашбордів.

## Тестування коду стійкості {#testing-resilience-code}

Використовуйте `FakeClock` + підставну реалізацію `Http`:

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

## Дивіться також {#see-also}

- **[`stdlib/async`](/uk/docs/stdlib/async)** — `timeout`, `RateLimiter`,
  `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP-клієнт](/uk/docs/cookbook/http-client)** — повторні спроби для реальних
  запитів.
- **[TCP](/uk/docs/cookbook/tcp)** — стійкість на нижчому рівні сокетів.
- **[Планувальник](/uk/docs/cookbook/scheduler)** — компонування ізолювальних перебірок на
  рівні завдань.
- **[Продуктивність](/uk/docs/guides/performance)** — стійкість проти хвостової
  затримки (tail latency).
