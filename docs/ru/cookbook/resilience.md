---
title: "Таймауты, повторы, автоматические выключатели, переборки"
description: "Паттерны корректной обработки сбоев при работе с нестабильными удалёнными сервисами."
locale: "ru"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/ru/docs/cookbook/resilience"
---

# Отказоустойчивость {#resilience}

Для создания надёжных клиентов комбинируют пять примитивов:

- **Таймаут (Timeout)** — вовремя остановиться и не ждать бесконечно.
- **Повтор (Retry)** — попробовать снова после экспоненциальной задержки.
- **Автоматический выключатель (Circuit breaker)** — перестать перегружать неисправный сервис.
- **Переборка (Bulkhead)** — изолировать сбоящие подсистемы от работоспособных.
- **Ограничитель скорости (Rate limiter)** — ограничить частоту исходящих запросов.

На этой странице каждый примитив показан отдельно, а затем — их совместная композиция.

## 1. Таймауты {#1-timeouts}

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

`timeout(duration, future)` отменяет внутреннее будущее (`future`), если оно не
завершилось за время `duration`, и возвращает `Result<F.Output, TimeoutError>`.
Отмена кооперативная — она срабатывает в точках `.await` внутри самого будущего.

### Распространение дедлайнов {#deadline-propagation}

**Дедлайн (deadline)** — это абсолютный момент времени, к которому должна
завершиться вся цепочка вызовов, а не новый таймаут на каждый вызов. Это полезно
в цепочках RPC:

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
        let user = lookup_user(req.id).await?;      // видит дедлайн
        let orders = fetch_orders(user.id).await?;  // видит дедлайн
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

Контекст `Deadline` распределяет единый бюджет времени по всем вложенным вызовам.
Внешний вызов устанавливает его, а каждый внутренний вызов его соблюдает.

## 2. Повтор с экспоненциальной задержкой {#2-retry-with-exponential-backoff}

Для асинхронных операций используйте `core.async.backoff.Backoff` вместе с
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

Для синхронных операций стандартная библиотека также предоставляет:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) и
  `retry_with_strategy(operation, options)` (а также `retry`, `retry_jittered`,
  `retry_linear` и `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  и `execute_with_retry_config(op, config)` для синхронных замыканий
  `fn() -> Result<T, Text>`.

### Джиттер {#jitter}

Предпочитайте `Backoff.exponential_full_jitter` или
`Backoff.exponential_decorrelated` (либо `RetryBackoff.ExponentialJitter` для
синхронных повторов). Без джиттера *N* клиентов, столкнувшихся со сбоем в один и
тот же момент, повторят запрос одновременно и обрушатся на сервер новой волной.
С джиттером каждый клиент распределяет свою повторную попытку по всему окну
задержки.

### Предикат повтора {#retry-predicate}

Фильтруйте ошибки так, чтобы постоянные сбои завершались быстро, а не тратили
попытки повтора:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // постоянная ошибка 4xx / неповторяемый статус
        _ => false,
    }
}
```

Коды 4xx (кроме 429) обычно означают постоянную ошибку на стороне вызывающего
кода; повторять их не нужно.

## 3. Автоматический выключатель {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, реэкспортирован из `core.async`)
изменяет свой конечный автомат в методах `is_call_allowed`, `record_success` и
`record_failure` (все три принимают `&mut self`). Оборачивайте его в
`Shared<Mutex<CircuitBreaker>>`, когда он разделяется между задачами, и
освобождайте блокировку перед любым `.await`:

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

Для HTTP-обработчиков Weft тип `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
предоставляет неблокирующую атомарную middleware-обёртку
(`CircuitBreakerLayer.new(5, 30_000, 2)` или `CircuitBreakerLayer.default()`).

Конечный автомат:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N сбоев
    Open --> HalfOpen: пауза истекла
    HalfOpen --> Closed: успех
    HalfOpen --> Open: сбой
```

- **Closed**: вызовы проходят; сбои увеличивают `failure_count`.
- **Open**: вызовы завершаются быстрым отказом, пока не истечёт `reset_timeout_ms`.
- **HalfOpen**: допускается до `half_open_max_calls` пробных вызовов; успех
  возвращает состояние в **Closed**, а любой сбой снова переводит в **Open**.

Подбирайте пороги под ваш SLO. `CircuitBreakerConfig.new(5, 30_000, 1)` размыкает
выключатель после пяти сбоев, ждёт 30 с перед переходом в **HalfOpen** и
пропускает по одному пробному вызову за раз.

## 4. Переборка — изоляция {#4-bulkhead-isolation}

Переборка (bulkhead) — это ограничение параллелизма, не дающее одной подсистеме
исчерпать все ресурсы. В асинхронном коде используйте
`core.async.semaphore.AsyncSemaphore` (`core.sync.semaphore.Semaphore` — аналог,
блокирующий поток):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // не более 20 одновременных запросов к БД
let ai_sem = AsyncSemaphore.new(2);     // не более 2 вызовов ИИ (дорогостоящие)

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

`AsyncSemaphore` уже самостоятельно управляет разделяемым состоянием внутри и
выдаёт RAII-дескриптор `SemaphorePermit`, возвращающий разрешение при
освобождении. Без `ai_sem` всплеск медленных вызовов суммаризации мог бы оставить
обработчики базы данных без ресурсов. С ним лишние вызовы ждут разрешения, пока
работа с БД остаётся отзывчивой.

## 5. Ограничитель скорости {#5-rate-limiter}

`RateLimiter` — это протокол с одним синхронным методом, а стандартная библиотека
поставляет конкретные реализации в `core.net.proxy.rate_limit`:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` сначала принимает допустимый всплеск
(`capacity`), а затем скорость пополнения (`rate_per_s`), поэтому «100/с со
всплеском до 10» записывается как `TokenBucket.new(10_u64, 100_u64)`:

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
            sleep(wait).await;          // вызывающий код выбирает политику регулирования темпа
            Http.send(req).await
        }
    }
}
```

`try_admit` — это строго принятие решения: он никогда не блокирует поток, не
ставит в очередь и не паркует задачу. Когда корзина пуста, он возвращает
`RateDecision.NotNow(Duration)` с временем ожидания до следующего доступного
токена, оставляя за вами выбор — уснуть, сбросить нагрузку или быстро завершить
запрос с HTTP 429. При совместном использовании из нескольких асинхронных задач
защищайте ограничитель с помощью `Shared<Mutex<TokenBucket>>` и освобождайте
блокировку перед `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` и `SlidingWindow.new(limit, window_ms)`
реализуют тот же протокол для сглаживания исходящего трафика и подсчёта в
скользящем окне; `KeyedRateLimiter` распределяет ограничители по ключу.

## Полный стек — собираем всё вместе {#the-full-stack-composing-everything}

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
        // Ограничиваем скорость каждой попытки (включая повторы)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Таймаут на попытку поверх вызова, защищённого автоматическим выключателем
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

Изнутри наружу: **автоматический выключатель → таймаут на попытку → повтор →
ограничение скорости**. Проверка ограничителя скорости на каждой попытке
гарантирует, что штормы повторов остаются в пределах исходящего бюджета.
Оборачивание каждой попытки в `timeout` даёт каждой попытке собственный бюджет;
оберните в `timeout` весь цикл `loop`, если вам нужен единый сквозной дедлайн.

## Корректная работа с отменой {#cancellation-plays-nicely}

Все пять примитивов кооперативно взаимодействуют со структурированной отменой Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// По таймауту оба вызова отменяются; ожидания, таймауты и повторы
// соблюдают отмену в своей следующей точке .await.
```

## Наблюдаемость {#observability}

Отправляйте телеметрию отказоустойчивости через стандартный контекст `Metrics`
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

Увеличивайте счётчик всякий раз, когда `try_admit` возвращает
`RateDecision.NotNow(_)` или срабатывает повтор
(`Metrics.increment("upstream.rate_limited")`), и направляйте `Metrics` в ваш
экспортёр дашбордов (см. [`stdlib/context`](/ru/docs/stdlib/context)).

## Тестирование кода отказоустойчивости {#testing-resilience-code}

Проверяйте переходы автоматического выключателя детерминированно в модульных
тестах без реального сетевого трафика:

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

Для сквозных асинхронных тестов передавайте заглушки для `Clock` и `Http` через
`provide ... in { ... }`, чтобы дедлайны и сценарии отказов воспроизводились без
ожиданий по реальным часам.

## Смотрите также {#see-also}

- **[`stdlib/async`](/ru/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP-клиент](/ru/docs/cookbook/http-client)** — повторы на реальных
  запросах.
- **[TCP](/ru/docs/cookbook/tcp)** — для отказоустойчивости на более низком
  уровне сокетов.
- **[Планировщик](/ru/docs/cookbook/scheduler)** — композиция переборок на
  уровне задач.
- **[Производительность](/ru/docs/guides/performance)** — компромисс между
  отказоустойчивостью и хвостовой задержкой.
