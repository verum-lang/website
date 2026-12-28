---
title: Таймаути, повторні спроби, автоматичні вимикачі, ізолювальні перебірки
description: Патерни для коректної відмови при роботі з нестабільними віддаленими сервісами — таймаути, експоненційна затримка, автоматичні вимикачі, ізолювальні перебірки й обмежені обмежувачі частоти за ключем.
locale: "uk"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/uk/docs/cookbook/resilience"
---

# Стійкість до збоїв {#resilience}

П'ять примітивів компонуються для побудови надійних клієнтів і сервісів:

- **Таймаут (Timeout)** — зрештою зупинитися.
- **Повторна спроба (Retry)** — повторити після затримки (backoff) із джиттером.
- **Автоматичний вимикач (Circuit breaker)** — припинити навантажувати несправний висхідний сервіс.
- **Ізолювальна перебірка (Bulkhead)** — ізолювати підсистеми зі збоями від здорових.
- **Обмежувач частоти (Rate limiter)** — обмежити частоту вихідних або поклієнтських запитів.

На цій сторінці кожен примітив розглянуто окремо, а потім показано, як об'єднати їх разом.

## Швидкий старт {#quick-start}

Випробуйте вбудовані у Verum шари зворотного тиску (backpressure) та
адаптивної конкурентності безпосередньо без зовнішніх мережевих залежностей:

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

## Спільна межа HTTP та тип помилки {#shared-http-seam-and-error-type}

`core.context.standard` не постачає глобального контексту `Http`; застосунки
зазвичай оголошують тонкий `context Http`, що спирається на `core.net.Http1Client`
у продакшені та заглушку в пам'яті в тестах, разом із типом-сумою доменної помилки:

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

## 1. Таймаути {#1-timeouts}

`core.net.http.Response` буферизує своє тіло перед поверненням, тому читання
корисного навантаження (`resp.into_body()` або `resp.body_bytes()`) є синхронним.
Сам асинхронний HTTP-виклик обгортайте в `core.async.timeout`:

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

`timeout(duration, future)` скасовує внутрішнє майбутнє (future), якщо воно не
завершилося протягом `duration`, і повертає `Result<F.Output, TimeoutError>`.
Скасування є кооперативним — воно спрацьовує в точках `.await` внутрішнього
майбутнього.

### Поширення дедлайнів {#deadline-propagation}

**Дедлайн (deadline)** — це абсолютний момент часу, до якого має завершитися весь
ланцюжок викликів, а не свіжий таймаут для кожного окремого виклику. Оголосіть
контекст `Deadline`, прив'яжіть конкретного постачальника через інструкцію
`provide` і зчитуйте залишок бюджету в наступних викликах:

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

    let user = lookup_user(&req).await?;        // спостерігає Deadline
    let orders = fetch_orders(user.id).await?;  // спостерігає Deadline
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

Контекст `Deadline` розподіляє єдиний бюджет між вкладеними викликами:
зовнішній обробник встановлює його через `provide`, а кожна викликана нижче
функція дотримується того, що залишилося.

## 2. Повторна спроба з експоненційною затримкою {#2-retry-with-exponential-backoff}

Для асинхронних операцій поєднуйте `core.async.backoff.Backoff` із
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

Для синхронних операцій стандартна бібліотека також надає:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) та
  `retry_with_strategy(operation, options)` (а також `retry`, `retry_jittered`,
  `retry_linear` і `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  та `execute_with_retry_config(op, config)` для синхронних замикань
  `fn() -> Result<T, Text>`.

### Джиттер {#jitter}

Надавайте перевагу `Backoff.exponential_full_jitter` або
`Backoff.exponential_decorrelated` (або `RetryBackoff.ExponentialJitter` для
синхронних повторів). Без джиттера *N* клієнтів, що зазнали збою одночасно,
повторюватимуть спроби синхронно, підсилюючи навантаження на сервіс, який
відновлюється.

### Предикат повторних спроб {#retry-predicate}

Фільтруйте помилки, щоб постійні збої завершувалися негайно, а не марнували
повторні спроби:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // постійний 4xx / неповторюваний статус
        _ => false,
    }
}
```

Відповіді 4xx (окрім `429`) зазвичай свідчать про постійну помилку викликача;
не повторюйте їх.

## 3. Автоматичний вимикач {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, реекспортований із `core.async`)
змінює свій автомат станів у методах `is_call_allowed`, `record_success` та
`record_failure` (усі три приймають `&mut self`). Обгортайте його в
`Shared<Mutex<CircuitBreaker>>` при спільному використанні між задачами та
звільняйте блокування перед будь-яким `.await`:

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

Для HTTP-обробників Weft модуль `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
надає вільну від блокувань атомарну обгортку проміжного ПЗ (`CircuitBreakerLayer.new(5, 30_000, 2)`
або `CircuitBreakerLayer.default()`).

Автомат станів:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N збоїв
    Open --> HalfOpen: час очікування минув
    HalfOpen --> Closed: успіх
    HalfOpen --> Open: збій
```

- **Closed**: виклики проходять; збої збільшують `failure_count`.
- **Open**: виклики негайно завершуються помилкою, доки не мине `reset_timeout_ms`.
- **HalfOpen**: допускається до `half_open_max_calls` пробних викликів;
  успіх повертає стан у **Closed**, а будь-який збій знову переводить у **Open**.

Перевіряти поточний стан `CircuitState` вимикача та лічильник послідовних збоїв
можна в будь-який момент за допомогою `breaker.state()` і `breaker.failure_count()`
(або переглянути налаштовані пороги через `breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` спрацьовує після п'яти збоїв, чекає
30 с перед переходом у **HalfOpen** і допускає по одному пробному виклику за раз.

## 4. Ізолювальна перебірка — ізоляція {#4-bulkhead-isolation}

Ізолювальна перебірка (bulkhead) — це обмеження конкурентності, яке не дає
одній повільній підсистемі виснажити здорові. Використовуйте
`core.async.semaphore.AsyncSemaphore` в асинхронному коді
(`core.sync.semaphore.Semaphore` — аналог із блокуванням потоків):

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

`AsyncSemaphore` керує своїм спільним станом внутрішньо та видає RAII-об'єкт
`SemaphorePermit`, що звільняється при знищенні (`drop`). Ізоляція `db_sem`
(наприклад, 20 дозволів) від `ai_sem` (наприклад, 2 дозволи) гарантує, що
сплеск повільних викликів підсумовування не вичерпає конкурентність бази даних.

## 5. Обмежувач частоти {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`) — це протокол з одним синхронним
методом, що повертає `RateDecision`:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Одноключове маркерне відро, діряве відро та ковзне вікно {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` приймає спочатку ємність сплеску, а потім
швидкість поповнення, тож «100/с зі сплеском до 10» — це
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
            sleep(wait).await;          // викликач обирає політику дозування
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` ніколи не блокує й не паркує задачу. Коли відро порожнє, воно повертає
`RateDecision.NotNow(Duration)`, тож викликачі самі вирішують, чи чекати (`sleep`),
чи скидати навантаження, чи повертати HTTP `429`. При спільному використанні між
асинхронними задачами захищайте обмежувач за допомогою `Shared<Mutex<TokenBucket>>`
і звільняйте блокування перед `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` згладжує вихід до рівномірної швидкості
відтоку, а `SlidingWindow.new(limit, window_ms)` забезпечує суворі обмеження
двокошикового ковзного вікна без сплесків понад `limit`.

### Обмеження частоти за ключем з обмеженою пам'яттю через `KeyedRateLimiter` {#bounded-per-key-rate-limiting-with-keyedratelimiter}

Для квот за IP, користувачем або API-ключем `KeyedRateLimiter<K, L>`
(`core.net.proxy.rate_limit`) ліниво створює обмежувач на кожен ключ і обмежує
пам'ять за допомогою LRU-кешу за O(1) (`DEFAULT_MAX_KEYS = 65_536`).

Конструюйте його або за допомогою звичайної функції-будівника через
`KeyedRateLimiter.from_fn(builder, max_keys)`, або з упакованим
`Heap<dyn LimiterFactory<L>>` через `KeyedRateLimiter.new(factory)` /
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

Інспектуйте та керуйте таблицею активних ключів за допомогою таких методів:

| Метод | Призначення |
| --- | --- |
| `try_admit(key, cost, now)` | Допускає або відхиляє `key`, ліниво конструюючи обмежувач і витісняючи найдавніше використаний ключ при заповненні. |
| `keys()` / `len()` | Кількість ключів, що відстежуються наразі. |
| `max_keys()` | Налаштована межа ємності LRU (`DEFAULT_MAX_KEYS` дорівнює `65_536`). |
| `evictions()` | Накопичувальний лічильник `UInt64` ключів, витіснених під тиском ємності LRU. |
| `contains_key(&key)` | Перевіряє, чи міститься `key` наразі в кеші. |
| `remove(&key)` / `clear()` | Явно видаляє один ключ або очищає кеш (зберігаючи `evictions()`). |

## Повний стек — компонуємо все разом {#the-full-stack-composing-everything}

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
        // Обмежуємо частоту кожної спроби (включно з повторами)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Таймаут на кожну спробу обгортає виклик під захистом автоматичного вимикача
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

Зсередини назовні: **автоматичний вимикач → таймаут на спробу → повторна спроба → обмежувач частоти**.
Перевірка обмежувача частоти на кожній спробі утримує шторми повторів у межах
вашого вихідного бюджету. Обгортання кожної спроби в `timeout` надає кожній із них
власний бюджет; обгорніть увесь `loop` у `timeout`, коли потрібен єдиний наскрізний
дедлайн.

## Скасування поводиться коректно {#cancellation-plays-nicely}

Усі п'ять примітивів узгоджено працюють зі структурованим скасуванням:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Після таймауту: обидва виклики коректно скасовуються в найближчій точці .await.
```

## Спостережуваність {#observability}

Надсилайте телеметрію стійкості через стандартний контекст `Metrics`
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

Збільшуйте лічильник щоразу, коли `try_admit` повертає `RateDecision.NotNow(_)` або
спрацьовує повтор (`Metrics.increment("upstream.rate_limited")`), та відстежуйте
`limiters.evictions()` на `KeyedRateLimiter`, щоб вчасно помітити насичення
кардинальності. Див. [`stdlib/context`](/uk/docs/stdlib/context).

## Тестування коду стійкості {#testing-resilience-code}

Перевіряйте переходи автоматичного вимикача детерміновано в модульних тестах
без живого мережевого трафіку:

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

Для наскрізних асинхронних тестів встановлюйте заглушки `Clock` та `Http`
через `provide Clock = mock_clock, Http = mock_http { ... }` (блокова форма
інструкції), щоб дедлайни й режими відмови були детермінованими без сну за
реальним часом.

## Див. також {#see-also}

- **[`stdlib/async`](/uk/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP-клієнт](/uk/docs/cookbook/http-client)** — повтори на реальних запитах.
- **[HTTP-сервер](/uk/docs/cookbook/http-server)** — зворотний тиск на боці сервера та шари проміжного ПЗ.
- **[TCP](/uk/docs/cookbook/tcp)** — стійкість на нижчому рівні сокетів.
- **[Планувальник](/uk/docs/cookbook/scheduler)** — композиція ізолювальних перебірок на рівні задач.
- **[Продуктивність](/uk/docs/guides/performance)** — стійкість проти хвостової затримки.
