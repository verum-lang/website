---
title: "Таймауты, повторы, автоматические выключатели, переборки"
description: "Паттерны корректной обработки сбоев при работе с нестабильными удалёнными сервисами."
locale: "ru"
canonicalId: "cookbook/resilience"
canonicalSha256: "c79903022301d445"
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
async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(resp) => resp.body().await.map_err(Error.from),
        Result.Err(_)   => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` отменяет внутреннее будущее (`future`), если оно не завершилось за время `duration`. Отмена кооперативная — она срабатывает в точках `.await` внутри самого будущего.

### Распространение дедлайнов {#deadline-propagation}

**Дедлайн (deadline)** — это абсолютный момент времени, к которому операция должна завершиться, в отличие от нового таймаута на каждый вызов. Это полезно в цепочках RPC:

```verum
async fn handle(req: Request) -> Response
    using [Database, Clock]
{
    let deadline = Clock.now() + Duration.from_header(&req.headers)
        .unwrap_or(3.secs());

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // видит дедлайн
        let orders = fetch_orders(user.id).await?;  // видит дедлайн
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

Контекст `Deadline` распределяет единый бюджет времени по всем вложенным вызовам. Внешний вызов устанавливает его, а каждый внутренний вызов его соблюдает.

## 2. Повтор с экспоненциальной задержкой {#2-retry-with-exponential-backoff}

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

### Джиттер {#jitter}

Указывайте `jitter: true`. Без джиттера *N* клиентов, столкнувшихся со сбоем в один и тот же момент, повторят запрос одновременно и обрушатся на сервер новой волной. С джиттером каждый клиент делает повтор в случайный момент внутри окна задержки.

### Предикат повтора {#retry-predicate}

`retry_on` позволяет выбрать, какие ошибки имеет смысл повторять. Типичный вид:

```verum
fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Network(NetworkError.TemporaryFailure) => true,
        Error.Http(HttpError.Status(503 | 504 | 429)) => true,
        Error.Http(HttpError.Status(_)) => false,     // постоянная ошибка
        _ => false,
    }
}
```

Коды 4xx (кроме 429) обычно означают постоянную ошибку на стороне вызывающего кода; повторять их не нужно.

## 3. Автоматический выключатель {#3-circuit-breaker}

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

Конечный автомат:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N сбоев
    Open --> HalfOpen: пауза истекла
    HalfOpen --> Closed: успех
    HalfOpen --> Open: сбой
```

- **Closed**: вызовы проходят; сбои увеличивают счётчик.
- **Open**: вызовы завершаются быстрым отказом; действует периодическая пауза охлаждения.
- **HalfOpen**: ограниченное число пробных вызовов; если они успешны — возврат в `Closed`; если любой из них завершается сбоем — обратно в `Open`.

Подбирайте пороги под ваш SLO. `failure_threshold: 5` при `reset_timeout_ms: 30_000` означает: «пять сбоев за 30 с размыкают выключатель».

## 4. Переборка — изоляция {#4-bulkhead-isolation}

Переборка (bulkhead) — это ограничение параллелизма, не дающее одной подсистеме исчерпать все ресурсы:

```verum
let db_sem = Shared.new(Semaphore.new(20));    // не более 20 одновременных запросов к БД
let ai_sem = Shared.new(Semaphore.new(2));     // не более 2 вызовов ИИ (дорогостоящие)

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

Без `ai_sem` всплеск вызовов ИИ мог бы занять все слоты задач и оставить обработчики базы данных без ресурсов. С ним вызовы ИИ выстраиваются в очередь, пока работа с БД остаётся отзывчивой.

## 5. Ограничитель скорости {#5-rate-limiter}

`RateLimiter` — это ПРОТОКОЛ с одним синхронным методом, а поставляемые реализации — это конкретные типы:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` — параметр `capacity` задаёт допустимый всплеск, поэтому «100/с со всплеском до 10» записывается как `TokenBucket.new(10, 100)`:

```verum
let mut limiter = TokenBucket.new(10, 100);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1, Instant.now()) {
        RateDecision.Admit       => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // ВАША политика регулирования темпа
            Http.send(req).await
        }
    }
}
```

**Ожидание вы пишете сами — и это принципиальное отличие, о котором важно знать.** `try_admit` ПРИНИМАЕТ РЕШЕНИЕ; он не ставит в очередь, не блокирует и не делает `await`. Он возвращает `NotNow(Duration)` — сколько времени осталось до следующего токена, — а вызывающий код сам решает: уснуть, отбросить запрос или немедленно вернуть ошибку. Ранее на этой странице показывался вызов `limiter.acquire(1).await`, который подразумевал ограничитель, сам паркующий задачу. Такого метода не существует, и написанный под него код не скомпилируется и ничего не ограничит.

`LeakyBucket.new(capacity, rate_per_s)` и `SlidingWindow.new(limit, window_ms)` реализуют тот же протокол для строгого сглаживания трафика и подсчёта в скользящем/фиксированном окне; `KeyedRateLimiter` оборачивает любой из них с привязкой к ключу.

## Полный стек — собираем всё вместе {#the-full-stack-composing-everything}

```verum
async fn resilient_call(url: &Url, b: &CircuitBreaker, limiter: &RateLimiter)
    -> Result<Bytes, Error>
    using [Http]
{
    limiter.acquire(1).await;                            // ограничение скорости
    timeout(10.secs(),                                // глобальный дедлайн
        execute_with_retry_config(
            || call_breaker(b, url),                    // повтор + выключатель
            RetryConfig.exponential(3, 200.millis())),
    ).await?
}
```

Снаружи внутрь: **ограничитель скорости → выключатель → повтор → таймаут**. Ограничитель скорости находится снаружи, чтобы троттлинг действовал даже при штормах повторов. Таймаут внутри стека повторов даёт каждой попытке собственный бюджет — поменяйте их местами, если нужен общий бюджет на все попытки.

## Корректная работа с отменой {#cancellation-plays-nicely}

Все пять примитивов кооперативно взаимодействуют со структурированной отменой Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// По таймауту оба вызова отменяются; выключатели и повторы соблюдают
// отмену и завершаются без задержки.
```

## Наблюдаемость {#observability}

Каждый примитив предоставляет метрики:

```verum
let metrics = breaker.metrics();
print(f"state: {metrics.state}");            // Closed | Open | HalfOpen
print(f"failure count: {metrics.failures}");
print(f"last trip: {metrics.last_trip_at}");

let rl_metrics = limiter.metrics();
print(f"throttled: {rl_metrics.throttled_count}");
```

Направляйте их в контекст `Metrics` (см. [`stdlib/sys`](/ru/docs/stdlib/sys)) для дашбордов.

## Тестирование кода отказоустойчивости {#testing-resilience-code}

Используйте `FakeClock` и подменяемый мок `Http`:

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

## Смотрите также {#see-also}

- **[`stdlib/async`](/ru/docs/stdlib/async)** — `timeout`, `RateLimiter`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP-клиент](/ru/docs/cookbook/http-client)** — повторы на реальных запросах.
- **[TCP](/ru/docs/cookbook/tcp)** — для отказоустойчивости на более низком уровне сокетов.
- **[Планировщик](/ru/docs/cookbook/scheduler)** — композиция переборок на уровне задач.
- **[Производительность](/ru/docs/guides/performance)** — компромисс между отказоустойчивостью и хвостовой задержкой.
