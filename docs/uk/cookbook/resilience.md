---
title: Таймаути, повторні спроби, автоматичні вимикачі, ізолювальні перебірки
description: Патерни для коректної обробки збоїв при роботі з нестабільними віддаленими сервісами.
locale: "uk"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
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

`timeout(duration, future)` скасовує внутрішнє майбутнє (future), якщо воно не
завершилося за час `duration`, і повертає `Result<F.Output, TimeoutError>`.
Скасування є кооперативним — воно спрацьовує у власних точках `.await`
внутрішнього майбутнього.

### Поширення граничного терміну {#deadline-propagation}

**Граничний термін (deadline)** — це абсолютний момент часу, до якого має
завершитися весь ланцюжок викликів, а не свіжий таймаут на кожен виклик.
Це корисно в ланцюжках RPC:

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
        let user = lookup_user(req.id).await?;      // бачить deadline
        let orders = fetch_orders(user.id).await?;  // бачить deadline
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

Контекст `Deadline` розподіляє єдиний бюджет часу між вкладеними викликами.
Зовнішній виклик встановлює його; кожен внутрішній виклик його дотримується.

## 2. Повторна спроба з експоненційною затримкою {#2-retry-with-exponential-backoff}

Для асинхронних операцій використовуйте `core.async.backoff.Backoff` разом
із `core.async.timer.sleep`:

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

Для синхронних операцій стандартна бібліотека також надає:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) та
  `retry_with_strategy(operation, options)` (а також `retry`, `retry_jittered`,
  `retry_linear` і `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  та `execute_with_retry_config(op, config)` для синхронних замикань
  `fn() -> Result<T, Text>`.

### Джитер {#jitter}

Віддавайте перевагу `Backoff.exponential_full_jitter` або
`Backoff.exponential_decorrelated` (або `RetryBackoff.ExponentialJitter`
для синхронних повторів). Без джитера *N* клієнтів, які зазнали збою в одну
мить, повторять спробу в ту саму мить і створять сплеск навантаження на
сервер. Із джитером кожен клієнт розподіляє свою повторну спробу по вікну.

### Предикат повторної спроби {#retry-predicate}

Відфільтровуйте помилки, щоб постійні збої завершувалися швидко замість
марнування повторних спроб:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // постійний статус 4xx / без повтору
        _ => false,
    }
}
```

Відповіді 4xx (окрім 429) зазвичай свідчать про постійну помилку на боці
викликача; не повторюйте їх.

## 3. Автоматичний вимикач {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, повторно експортований із
`core.async`) змінює свій скінченний автомат у методах `is_call_allowed`,
`record_success` та `record_failure` (усі три приймають `&mut self`).
Обгортайте його в `Shared<Mutex<CircuitBreaker>>` під час спільного
використання між задачами та звільняйте блокування перед будь-яким `.await`:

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

Для HTTP-обробників Weft тип `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
надає атомарну проміжну обгортку без блокувань (`CircuitBreakerLayer.new(5, 30_000, 2)`
або `CircuitBreakerLayer.default()`).

Скінченний автомат:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N збоїв
    Open --> HalfOpen: час охолодження минув
    HalfOpen --> Closed: успіх
    HalfOpen --> Open: збій
```

- **Closed**: виклики проходять; збої збільшують `failure_count`.
- **Open**: виклики завершуються миттєво зі збоєм, доки не мине `reset_timeout_ms`.
- **HalfOpen**: допускається до `half_open_max_calls` пробних викликів;
  успіх повертає автомат у **Closed**, тоді як будь-який збій знову
  перемикає його в **Open**.

Налаштуйте пороги відповідно до вашого SLO. `CircuitBreakerConfig.new(5, 30_000, 1)`
спрацьовує після п'яти збоїв, чекає 30 с перед переходом у **HalfOpen** і
допускає по одному пробному виклику за раз.

## 4. Ізолювальна перебірка — ізоляція {#4-bulkhead-isolation}

Ізолювальна перебірка — це обмеження конкурентності, яке не дає одній
підсистемі вичерпати всі ресурси. В асинхронному коді використовуйте
`core.async.semaphore.AsyncSemaphore` (`core.sync.semaphore.Semaphore` —
це аналог, що блокує потік):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // щонайбільше 20 одночасних викликів БД
let ai_sem = AsyncSemaphore.new(2);     // щонайбільше 2 виклики ШІ (дорогі)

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

`AsyncSemaphore` уже керує своїм спільним станом усередині та видає
RAII-дозвіл `SemaphorePermit`, який повертає слот при скиданні. Без
`ai_sem` сплеск повільних викликів підсумовування міг би позбавити
ресурсів обробники бази даних. Із ним надлишкові виклики чекають на
дозвіл, тоді як підсистема БД залишається чутливою.

## 5. Обмежувач частоти {#5-rate-limiter}

`RateLimiter` — це протокол з одним синхронним методом, а стандартна
бібліотека постачає конкретні реалізації в `core.net.proxy.rate_limit`:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` приймає спочатку допустимий сплеск
(`capacity`), а потім частоту поповнення, тож «100/с зі сплеском 10»
записується як `TokenBucket.new(10_u64, 100_u64)`:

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
            sleep(wait).await;          // викликач обирає політику темпу
            Http.send(req).await
        }
    }
}
```

`try_admit` — це суто ухвалення рішення: він ніколи не блокує, не ставить у
чергу і не паркує задачу. Коли відро порожнє, він повертає
`RateDecision.NotNow(Duration)`, повідомляючи, скільки часу залишилося до
появи наступного токена, і дає вам змогу обрати: заснути, скинути
навантаження чи швидко відповісти HTTP 429. Під час спільного використання
між асинхронними задачами захищайте обмежувач через
`Shared<Mutex<TokenBucket>>` і звільняйте блокування перед `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` і
`SlidingWindow.new(limit, window_ms)` реалізують той самий протокол для
згладжування вихідного потоку та підрахунку у ковзному вікні;
`KeyedRateLimiter` розподіляє обмежувачі за ключами.

## Повний стек — компонування всього разом {#the-full-stack-composing-everything}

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
        // Обмеження частоти кожної спроби (включно з повторами)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Таймаут на кожну спробу навколо виклику під захистом вимикача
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

Зсередини назовні: **автоматичний вимикач → таймаут на спробу → повторна
спроба → обмеження частоти**. Перевірка обмежувача частоти на кожній
спробі гарантує, що шторми повторних спроб не перевищать ваш вихідний
бюджет. Обгортання кожної спроби у `timeout` надає кожній спробі власний
бюджет; якщо потрібен єдиний наскрізний граничний термін, натомість
обгорніть у `timeout` увесь цикл `loop`.

## Коректна взаємодія зі скасуванням {#cancellation-plays-nicely}

Усі п'ять примітивів кооперативно працюють зі структурованим скасуванням у Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Після таймауту: обидва виклики скасовуються; очікування sleep, таймаути
// та повторні спроби дотримуються скасування у своїй наступній точці .await.
```

## Спостережуваність {#observability}

Передавайте телеметрію стійкості через стандартний контекст `Metrics`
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

Збільшуйте лічильник щоразу, коли `try_admit` повертає `RateDecision.NotNow(_)`
або спрацьовує повторна спроба (`Metrics.increment("upstream.rate_limited")`),
і спрямовуйте `Metrics` до вашого експортера для дашбордів (див.
[`stdlib/context`](/uk/docs/stdlib/context)).

## Тестування коду стійкості {#testing-resilience-code}

Перевіряйте переходи автоматичного вимикача детерміновано у модульних
тестах без реального мережевого трафіку:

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

Для наскрізних асинхронних тестів підставляйте заглушки `Clock` і `Http`
через `provide ... in { ... }`, щоб граничні терміни та режими збоїв були
відтворюваними без очікування за реальним часом.

## Дивіться також {#see-also}

- **[`stdlib/async`](/uk/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP-клієнт](/uk/docs/cookbook/http-client)** — повторні спроби для реальних
  запитів.
- **[TCP](/uk/docs/cookbook/tcp)** — стійкість на нижчому рівні сокетів.
- **[Планувальник](/uk/docs/cookbook/scheduler)** — компонування ізолювальних перебірок на
  рівні завдань.
- **[Продуктивність](/uk/docs/guides/performance)** — стійкість проти хвостової
  затримки (tail latency).
