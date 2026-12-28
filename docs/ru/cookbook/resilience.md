---
title: "Таймауты, повторы, автоматические выключатели, переборки"
description: "Паттерны корректной обработки сбоев при работе с нестабильными удалёнными сервисами — таймауты, экспоненциальная задержка, автоматические выключатели, переборки и ограниченные ограничители скорости по ключам."
locale: "ru"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/ru/docs/cookbook/resilience"
---

# Отказоустойчивость {#resilience}

Для создания надёжных клиентов и сервисов комбинируют пять примитивов:

- **Таймаут (Timeout)** — вовремя остановиться и не ждать бесконечно.
- **Повтор (Retry)** — попробовать снова после задержки с джиттером.
- **Автоматический выключатель (Circuit breaker)** — перестать перегружать неисправный сервис.
- **Переборка (Bulkhead)** — изолировать сбоящие подсистемы от работоспособных.
- **Ограничитель скорости (Rate limiter)** — ограничить частоту исходящих запросов или запросов от отдельных клиентов.

На этой странице каждый примитив показан отдельно, а затем — их совместная композиция.

## Быстрый старт {#quick-start}

Опробуйте встроенные в Verum слои противодавления (backpressure) и адаптивного
ограничения параллелизма напрямую без внешних сетевых зависимостей:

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

## Общий интерфейс HTTP и тип ошибки {#shared-http-seam-and-error-type}

`core.context.standard` не поставляет глобальный контекст `Http`; приложения
обычно объявляют тонкий контекст `context Http`, опирающийся на
`core.net.Http1Client` в продакшене и на заглушку в памяти в тестах, вместе с
типом-суммой доменных ошибок:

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

## 1. Таймауты {#1-timeouts}

`core.net.http.Response` буферизует своё тело перед возвратом, поэтому чтение
полезной нагрузки (`resp.into_body()` или `resp.body_bytes()`) является
синхронным. Оборачивайте сам асинхронный HTTP-вызов в `core.async.timeout`:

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

`timeout(duration, future)` отменяет внутреннее будущее, если оно не
завершилось за время `duration`, и возвращает `Result<F.Output, TimeoutError>`.
Отмена является кооперативной — она срабатывает в точках `.await` внутреннего
будущего.

### Распространение дедлайна {#deadline-propagation}

**Дедлайн** — это абсолютный момент времени, к которому должна завершиться вся
цепочка вызовов, а не свежий таймаут на каждый отдельный вызов. Объявите
контекст `Deadline`, привяжите конкретный провайдер с помощью инструкции
`provide` и считывайте оставшийся бюджет времени в нижестоящих вызовах:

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

    let user = lookup_user(&req).await?;        // видит Deadline
    let orders = fetch_orders(user.id).await?;  // видит Deadline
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

Контекст `Deadline` распределяет единый бюджет по вложенным вызовам: самый
внешний обработчик задаёт его через `provide`, а каждый нижестоящий вызываемый
код соблюдает оставшееся время.

## 2. Повтор с экспоненциальной задержкой {#2-retry-with-exponential-backoff}

Для асинхронных операций сочетайте `core.async.backoff.Backoff` с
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

Для синхронных операций стандартная библиотека также предоставляет:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) и
  `retry_with_strategy(operation, options)` (а также `retry`, `retry_jittered`,
  `retry_linear` и `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  и `execute_with_retry_config(op, config)` для синхронных замыканий
  `fn() -> Result<T, Text>`.

### Джиттер {#jitter}

Отдавайте предпочтение `Backoff.exponential_full_jitter` или
`Backoff.exponential_decorrelated` (или `RetryBackoff.ExponentialJitter` для
синхронных повторов). Без джиттера *N* клиентов, столкнувшихся со сбоем в один и
тот же момент, будут повторять запросы синхронно, усиливая нагрузку на
восстанавливающийся сервис.

### Предикат повтора {#retry-predicate}

Фильтруйте ошибки так, чтобы постоянные сбои завершались немедленно, не тратя
повторные попытки впустую:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // постоянный код 4xx / неповторяемый статус
        _ => false,
    }
}
```

Ответы 4xx (кроме `429`) обычно указывают на постоянную ошибку вызывающей
стороны; не повторяйте их.

## 3. Автоматический выключатель {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, реэкспортируется из `core.async`)
изменяет свой конечный автомат в методах `is_call_allowed`, `record_success` и
`record_failure` (все три принимают `&mut self`). При совместном использовании
между задачами оборачивайте его в `Shared<Mutex<CircuitBreaker>>` и
освобождайте блокировку перед любым `.await`:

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

Для HTTP-обработчиков Weft модуль
`core.net.proxy.circuit_breaker.CircuitBreakerLayer` предоставляет атомарную
обёртку промежуточного ПО (middleware) без блокировок
(`CircuitBreakerLayer.new(5, 30_000, 2)` или `CircuitBreakerLayer.default()`).

Конечный автомат:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N сбоев
    Open --> HalfOpen: время восстановления истекло
    HalfOpen --> Closed: успех
    HalfOpen --> Open: сбой
```

- **Closed (замкнут)**: вызовы проходят; сбои увеличивают `failure_count`.
- **Open (разомкнут)**: вызовы немедленно отклоняются до истечения
  `reset_timeout_ms`.
- **HalfOpen (полуоткрыт)**: пропускается до `half_open_max_calls` пробных
  вызовов; успех возвращает в состояние **Closed**, а любой сбой снова
  переводит в **Open**.

Проверить текущее состояние `CircuitState` и счётчик последовательных сбоев
автоматического выключателя можно в любой момент с помощью `breaker.state()` и
`breaker.failure_count()` (или посмотреть настроенные пороги с помощью
`breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` срабатывает после пяти сбоев, ждёт
30 с перед переходом в **HalfOpen** и пропускает по одному пробному вызову за
раз.

## 4. Переборка — изоляция {#4-bulkhead-isolation}

Переборка (bulkhead) — это ограничение конкурентности, которое не позволяет
одной медленной подсистеме лишить ресурсов работоспособные подсистемы.
Используйте `core.async.semaphore.AsyncSemaphore` в асинхронном коде
(`core.sync.semaphore.Semaphore` — блокирующий потоки аналог):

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

`AsyncSemaphore` управляет своим разделяемым состоянием внутренне и выдаёт
RAII-разрешение `SemaphorePermit`, которое освобождается при удалении (drop).
Изолируя `db_sem` (например, 20 разрешений) от `ai_sem` (например, 2
разрешения), вы гарантируете, что всплеск медленных вызовов суммаризации не
исчерпает лимит конкурентных обращений к базе данных.

## 5. Ограничитель скорости {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`) — это протокол с одним синхронным
методом, возвращающим `RateDecision`:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Одноключевые корзина токенов, дырявое ведро и скользящее окно {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` принимает ёмкость всплеска первым
аргументом, а скорость пополнения — вторым, поэтому «100/с со всплеском до 10»
записывается как `TokenBucket.new(10_u64, 100_u64)`:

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
            sleep(wait).await;          // вызывающая сторона выбирает политику регулирования
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` никогда не блокирует и не паркует задачу. Когда корзина пуста, он
возвращает `RateDecision.NotNow(Duration)`, позволяя вызывающей стороне решить:
подождать (`sleep`), сбросить нагрузку или вернуть HTTP `429`. При совместном
использовании между асинхронными задачами защищайте ограничитель с помощью
`Shared<Mutex<TokenBucket>>` и освобождайте блокировку до `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` сглаживает исходящий поток до
равномерной скорости, а `SlidingWindow.new(limit, window_ms)` обеспечивает
строгое ограничение скользящего окна по двум корзинам без всплесков выше
`limit`.

### Ограниченное по памяти ограничение скорости по ключам с помощью `KeyedRateLimiter` {#bounded-per-key-rate-limiting-with-keyedratelimiter}

Для квот по IP, пользователю или API-ключу `KeyedRateLimiter<K, L>`
(`core.net.proxy.rate_limit`) лениво создаёт ограничитель для каждого ключа и
ограничивает потребление памяти с помощью LRU-кэша со сложностью O(1)
(`DEFAULT_MAX_KEYS = 65_536`).

Конструируйте его либо с обычной функцией-строителем через
`KeyedRateLimiter.from_fn(builder, max_keys)`, либо с упакованным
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

Инспектируйте активную таблицу ключей и управляйте ею следующими методами:

| Метод | Назначение |
| --- | --- |
| `try_admit(key, cost, now)` | Пропускает или отклоняет `key`, лениво создавая ограничитель и вытесняя наименее недавно использованный ключ при заполнении. |
| `keys()` / `len()` | Количество отслеживаемых в данный момент ключей. |
| `max_keys()` | Настроенный предел ёмкости LRU (`DEFAULT_MAX_KEYS` равен `65_536`). |
| `evictions()` | Накопленный счётчик `UInt64` ключей, вытесненных из-за ограничения ёмкости LRU. |
| `contains_key(&key)` | Проверяет, находится ли `key` сейчас в кэше. |
| `remove(&key)` / `clear()` | Явно удаляет один ключ или очищает кэш (сохраняя `evictions()`). |

## Полный стек — композиция всех примитивов {#the-full-stack-composing-everything}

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
        // Ограничиваем скорость каждой попытки (включая повторы)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Таймаут на каждую попытку поверх вызова через автоматический выключатель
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

Изнутри наружу: **автоматический выключатель → таймаут попытки → повтор →
ограничитель скорости**. Проверка ограничителя скорости на каждой попытке
удерживает лавину повторов в пределах вашего исходящего бюджета. Оборачивание
каждой попытки в `timeout` даёт каждой попытке собственный бюджет; оборачивайте
весь цикл `loop` в `timeout`, когда нужен единый сквозной дедлайн.

## Корректная работа с отменой {#cancellation-plays-nicely}

Все пять примитивов корректно взаимодействуют со структурированной отменой:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// По таймауту: оба вызова корректно отменяются в ближайшей точке .await.
```

## Наблюдаемость {#observability}

Передавайте телеметрию отказоустойчивости через стандартный контекст `Metrics`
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
(`Metrics.increment("upstream.rate_limited")`), и отслеживайте
`limiters.evictions()` у `KeyedRateLimiter`, чтобы вовремя замечать
переполнение кардинальности. См. [`stdlib/context`](/ru/docs/stdlib/context).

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

Для сквозных асинхронных тестов устанавливайте заглушки `Clock` и `Http` с
помощью `provide Clock = mock_clock, Http = mock_http { ... }` (блочная форма),
чтобы дедлайны и сценарии сбоев были детерминированными без реальных ожиданий
по системным часам.

## Смотрите также {#see-also}

- **[`stdlib/async`](/ru/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP-клиент](/ru/docs/cookbook/http-client)** — повторы в реальных запросах.
- **[HTTP-сервер](/ru/docs/cookbook/http-server)** — противодавление и слои промежуточного ПО на стороне сервера.
- **[TCP](/ru/docs/cookbook/tcp)** — отказоустойчивость сокетов на более низком уровне.
- **[Планировщик](/ru/docs/cookbook/scheduler)** — композиция переборок на уровне задач.
- **[Производительность](/ru/docs/guides/performance)** — отказоустойчивость и хвостовая задержка.
