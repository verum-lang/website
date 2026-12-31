---
sidebar_position: 39
title: "core.net.proxy — инструментарий L7-обратного прокси"
description: "Пулы исходящих подключений, активные проверки работоспособности, балансировщики нагрузки (round-robin, случайный выбор, взвешенный метод наименьшего числа подключений), предохранители в стиле Hystrix, слои повторных попыток с бюджетами и ограничители скорости (token bucket, leaky bucket, скользящее окно)."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят в 6 из 7 наборов в core-tests/net/proxy (зонтичный набор, upstream_pool, loadbalancer, circuit_breaker, health_check и retry); для rate_limit проходит регрессионный набор, тогда как модульный набор остаётся заблокированным на обобщённом ограничении Hash в KeyedRateLimiter.from_fn. Фикстуры живых часов и апстрим-транспорта, а также паритет с нативным AOT отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/ru/docs/stdlib/proxy"
---

# `core.net.proxy` — инструментарий L7-обратного прокси {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` — это половина компонуемой отказоустойчивости стека
обратного прокси Verum (**Кольцо 5 — `domain`** в `core/rings.toml`). Там, где
[`core.net.weft`](/ru/docs/stdlib/net/weft/overview) предоставляет HTTP-серверный
фреймворк (маршрутизацию, конвейер middleware, типы запросов/ответов, управление
соединениями), `core.net.proxy` предоставляет строительные блоки
отказоустойчивости, необходимые API-шлюзам и плоскостям данных сервисной сетки:
пулы апстримов, активные проверки работоспособности, балансировщики нагрузки,
предохранители (circuit breakers), слои повторных попыток с бюджетами и
автономные ограничители скорости.

Каждый примитив можно использовать отдельно — например, обернуть клиент бэкенда
слоем `CircuitBreakerLayer` или ограничить квоты на вызывающего с помощью
`TokenBucket` — а типы слоёв компонуются напрямую внутри стека middleware Weft
через `core.net.weft.service.{Layer, ServiceBuilder}`.

## Выбор примитива прокси {#choosing-a-proxy-primitive}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Повторное использование простаивающих TCP-потоков по источнику с ограниченной арендой и вытеснением по TTL | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Периодические фоновые проверки и разделяемое атомарное состояние работоспособности | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Распределение запросов между исправными апстримами (round-robin, случайный выбор, взвешенный метод наименьшего числа подключений) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Изоляция сбойных бэкендов с помощью предохранителя с тремя состояниями (open/half-open/closed) | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Повторные попытки при временных сбоях в рамках общего бюджета и политики идемпотентности | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Контроль квот допуска на запрос или на ключ (token bucket, leaky bucket, скользящее окно) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Полноценная маршрутизация HTTP-сервера, экстракторы и конвейеры middleware | [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Быстрый старт {#quick-start}

Определите апстрим-бэкенд и пропустите запрос через ограничитель скорости на основе корзины токенов (token bucket):

```verum
mount core.net.proxy.upstream_pool.Upstream;
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket, CHEAP_COST};
mount core.time.instant.Instant;

fn main() {
    let backend = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("api-primary")
        .with_weight(2);
    let _ = backend;

    let mut bucket = TokenBucket.new(10_u64, 5_u64);
    assert(bucket.try_admit(CHEAP_COST, Instant.now()) is RateDecision.Admit);
}
```

## Структура модулей {#module-layout}

| Подмодуль | Путь подключения (`mount`) | Ключевые типы и роль |
| --- | --- | --- |
| Пул апстримов | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — переиспользование простаивающих TCP-соединений по источнику |
| Проверки работоспособности | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Балансировщик нагрузки | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Предохранитель | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — трёхсостоянийный размыкатель при сбоях |
| Повторные попытки | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Ограничение скорости | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Пул исходящих подключений (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream` идентифицирует источник по кортежу `(scheme, host, port)` вместе с
опциональным человекочитаемым `name` и весом планирования `weight` (по
умолчанию `1`). `PartialEq` сравнивает `(scheme, host, port)`, поэтому изменение
`name` или `weight` не меняет ключ пула.

`UpstreamPool.acquire(&upstream)` выдаёт свободный простаивающий поток TCP для
этого источника либо асинхронно устанавливает новый `TcpStream`, освободив
мьютекс пула. Возвращаемый аффинный `ConnectionLease` единолично владеет
потоком до уничтожения или явного закрытия.

```verum
mount core.net.http.{HttpPoolConfig};
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

async fn checkout_upstream() -> Result<(), Text> {
    let origin = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("backend-a")
        .with_weight(2);

    let cfg = HttpPoolConfig.new()
        .with_max_idle(20)
        .with_max_per_host(4);
    let pool = UpstreamPool.new(cfg);

    let mut lease = pool.acquire(&origin).await?;
    let _stream = lease.stream_mut();

    // Уничтожение `lease` возвращает поток в пул.
    // После ошибки протокола отбрасывайте соединение вместо возврата:
    lease.close();
    Result.Ok(())
}
```

### Семантика удержания в пуле {#pool-retention-semantics}

- `UpstreamPool.default()` хранит до 100 простаивающих потоков всего, 10 на
  источник и удаляет простаивающие потоки через 90 секунд (при неограниченном
  максимальном времени жизни, когда `max_lifetime_ms <= 0`).
- Нулевая ёмкость (`max_idle <= 0`, `max_per_host <= 0` или
  `idle_timeout_ms <= 0`) отключает удержание.
- Когда источник достигает своего лимита на хост, возврат соединения вытесняет
  самый старый простаивающий поток этого источника. Когда глобальный лимит
  исчерпан для источника, не достигшего лимита на хост, входящий поток
  закрывается при уничтожении.
- `acquire` отбрасывает записи, чей возраст простоя достиг `idle_timeout_ms`
  или чей возраст с момента открытия достиг `max_lifetime_ms` (оба измеряются
  по монотонному `Instant`).
- `idle_count(&origin)` сообщает текущее число сохранённых простаивающих
  потоков для этого источника. Применяйте TLS отдельно, если источнику
  требуется шифрованный транспорт.

## Проверки работоспособности (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker` объединяет `Upstream` и разделяемый `ProxyHealthStatus`
(клонируемый через `status.clone_handle()`, чтобы балансировщики нагрузки
наблюдали те же атомики) с политикой `HealthCheck` (`Disabled`, `Active { ... }`
или `Passive { ... }`).

Вызывающая сторона предоставляет транспорт, реализующий `HealthProbe`:

```verum
public type HealthProbe is protocol {
    async fn probe(
        &self,
        upstream: &Upstream,
        path: &Text,
        timeout_ms: Int,
    ) -> Result<Bool, HealthCheckError>;
};
```

- Возвращайте `Result.Ok(true)` для здорового ответа 2xx, `Result.Ok(false)` для
  нездорового HTTP-статуса и `Result.Err(HealthCheckError)` (`Connect(Text)`,
  `Timeout`, `InvalidResponse`) для сбоев транспортного уровня.
- `ActiveHealthChecker.tick(&probe)` увеличивает `probes_attempted()`, выполняет
  одну проверку, фиксирует результат через `record_outcome` и возвращает
  транспортные ошибки вызывающей стороне.
- `ActiveHealthChecker.run(&probe)` циклически выполняется с периодом
  `period_ms`, трактуя транспортные ошибки как неудачные проверки, чтобы
  временные сетевые сбои не останавливали цикл. `stop()` запрашивает плавную
  остановку. Политики `Disabled` и `Passive` немедленно завершают `run`.
- `HealthCheck.active(period_ms, path)` использует таймаут `1000` мс, помечает
  апстрим как нездоровый после `3` подряд неудачных проверок и восстанавливает
  его после `2` подряд успешных.

## Балансировка нагрузки (`loadbalancer`) {#load-balancing-loadbalancer}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    public upstream: Upstream,
    public health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Политика | Правило выбора | Когда применять |
| --- | --- | --- |
| `RoundRobin` | Атомарный курсор по модулю размера пула, поиск первого здорового узла | Равномерная нагрузка на однородные апстримы |
| `Random` | Детерминированное смещение от переданного вызывающей стороной `req_salt`, поиск здорового узла | Неравномерная нагрузка без конкуренции за общий курсор |
| `WeightedLeastConn` | Минимизирует `(in_flight * 1000) / max(weight, 1)` среди здоровых узлов | Парки серверов разной мощности или переменная задержка запросов |

`LbPool.pick(req_salt)` возвращает `Maybe<Int>` с индексом в `entries` либо
`Maybe.None`, если пул пуст или в нём нет здоровых узлов. `LbPool.entry(index)`
заимствует `&UpstreamEntry` (возвращая `Maybe.None` при выходе индекса за
границы). Вызывайте `entry.mark_acquire()` при отправке запроса и
`entry.mark_release()` при его завершении.

:::note{title="Примечание о нативной специализации"}
В интерпретаторе пометка записей обновляет последующие взвешенные выборы
ожидаемым образом. Нативная специализация AOT на macOS для разделяемых
атомарных счётчиков внутри `LbPool.new` в настоящее время имеет ограничение
кодогенерации.
:::

## Предохранитель (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures >= failure_threshold
    Open --> HalfOpen: now - opened_at >= reset_timeout_ms
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: failure count reaches threshold
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    5,       // failure_threshold
    10_000,  // reset_timeout_ms
    3,       // success_threshold (сохраняется; HalfOpen сейчас закрывается после 1 успешной пробы)
);
```

### Классификация сбоев {#failure-classification}

`CircuitBreakerHandler` считает вызов сбоем тогда и только тогда, когда:

- Внутренний обработчик вернул `Result.Err(e)`, где
  `e.category().is_retryable()` равно `true` (`Transient` или `Upstream`), либо
- Статус ответа равен `502`, `503` или `504`.

Клиентские ответы `4xx` **не** засчитываются как сбои предохранителя, чтобы
некорректные запросы одного клиента не размыкали цепь для остальных вызывающих
сторон. В разомкнутом состоянии запросы немедленно завершаются с ошибкой
`WeftError.Overloaded` без обращения к внутреннему обработчику.

## Слой повторных попыток с бюджетами (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // потолок повторов за окно пополнения
// RetryLayer.new принимает только max_attempts; задержка и бюджет задаются строителями.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Экспоненциальная задержка**: попытка *i* (начиная с `1` для первого
  повтора) ждёт `2^i * backoff_base_ms`, ограничиваясь сверху `backoff_max_ms`
  (по умолчанию: база `50` мс, максимум `5_000` мс).
- **Бюджет повторных попыток**: `RetryBudget` использует разделяемый атомарный
  счётчик (`try_consume` / `refill`), чтобы сбой всего парка сервисов не
  спровоцировал шторм повторов. Настройте периодическую задачу таймера для
  вызова `budget.refill()`. Если бюджет исчерпан до ожидания перед повтором,
  слой немедленно возвращает последнюю ошибку апстрима
  (`WeftError.UpstreamIo("upstream 503")` для HTTP 503 или
  `WeftError.Overloaded`, если ошибка не была зафиксирована).
- **Идемпотентность**: по умолчанию (`NonIdempotentPolicy.Disabled`)
  повторяются только идемпотентные методы HTTP (`Method.is_idempotent()`);
  неидемпотентные методы вроде `POST` пересылаются однократно. Включите
  повторы по ключу идемпотентности через `.with_idempotency_key_retry()`
  (проверяет `idempotency-key`) или `.with_idempotency_header(name)`.

## Ограничение скорости (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` предоставляет три алгоритма ограничения скорости с
единоличным владением (`&mut self`) на целочисленной микросекундной арифметике:

| Ограничитель | Конструктор | Семантика | Сценарий применения |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Пополняется со скоростью `rate_per_s` до `capacity`; допускает всплески до `capacity` | Справедливые лимиты с ограниченными всплесками (API-ключи) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Дренирует накопленный объём с фиксированной скоростью `rate_per_s` | Формирование исходящего трафика и сглаживание нагрузки |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Взвешенная оценка скользящего окна по двум корзинам за O(1) времени и памяти | Строгие по-оконные квоты без пиковых всплесков |

```verum
mount core.net.proxy.rate_limit.{
    RateLimiter, RateDecision, TokenBucket, CHEAP_COST, HEAVY_COST,
};
mount core.time.instant.{Instant};

fn check_quota(bucket: &mut TokenBucket) -> Bool {
    let now = Instant.now();
    match bucket.try_admit(HEAVY_COST, now) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_retry_after) => false,
    }
}
```

:::note{title="Владение и конкурентность"}
`TokenBucket`, `LeakyBucket` и `SlidingWindow` — это типы с единоличным
владением `&mut self` без внутренних атомиков и блокировок. При совместном
использовании одного ограничителя между конкурентными задачами оборачивайте
его в `Shared<Mutex<TokenBucket>>`, либо используйте
`core.net.weft.backpressure.RateLimitLayer` для неблокирующего атомарного
слоя middleware на базе token-bucket.
:::

### Ключевые ограничители (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` лениво создаёт независимый ограничитель на
ключ (например, IP-адрес клиента, арендатора или API-токен) при первом допуске
и ограничивает кардинальность ключей за время O(1) через
[`core.collections.lru.LruCache<K, L>`](/ru/docs/stdlib/collections#caches):

```verum
public const DEFAULT_MAX_KEYS: Int = 65_536;

public type LimiterFactory<L> is protocol {
    fn build(&self) -> L;
};

public type KeyedRateLimiter<K: Hash + Eq, L> is {
    limiters: LruCache<K, L>,
    factory:  KeyedFactory<L>,
};
```

| Метод | Сигнатура | Поведение |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Конструирует ключевой ограничитель с ёмкостью `DEFAULT_MAX_KEYS` (`65_536`) |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Конструирует ключевой ограничитель с явным ограничением LRU (`max_keys < 1` приводится к `1`) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Конструирует ключевой ограничитель из обычной функции-строителя без упаковки в `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(требует `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Обновляет давность использования и делегирует существующему ограничителю через `LruCache.get_mut`; лениво создаёт новый ограничитель для ранее не встречавшихся ключей, вытесняя наименее недавно использованный ключ при достижении `max_keys` |
| `len` / `keys` | `fn(&self) -> Int` | Возвращает число удерживаемых в данный момент живых ключей |
| `max_keys` | `fn(&self) -> Int` | Возвращает настроенную ёмкость ключей LRU |
| `evictions` | `fn(&self) -> UInt64` | Возвращает накопленное число ключей, вытесненных из-за давления ёмкости LRU |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Проверяет принадлежность ключа без изменения порядка давности |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Немедленно удаляет `key`; возвращает `true`, если он присутствовал |
| `clear` | `fn(&mut self)` | Удаляет все отслеживаемые ключи и сбрасывает порядок LRU, сохраняя значение `evictions()` |

```verum
mount core.net.proxy.rate_limit.{
    KeyedRateLimiter, TokenBucket, RateDecision, CHEAP_COST,
};
mount core.time.instant.{Instant};

fn make_bucket() -> TokenBucket {
    TokenBucket.new(10_u64, 5_u64)
}

fn admit_client(client_ip: Text) -> Bool {
    let mut limiter: KeyedRateLimiter<Text, TokenBucket> =
        KeyedRateLimiter.from_fn(make_bucket, 4_096);
    match limiter.try_admit(client_ip, CHEAP_COST, Instant.now()) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_) => false,
    }
}
```

Как и автономные ограничители, `KeyedRateLimiter` является типом с единоличным
владением `&mut self`; оборачивайте его в `Shared<Mutex<KeyedRateLimiter<K, L>>>`
при совместном использовании между конкурентными задачами.

## Композиция в конвейере Weft {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` принимает каждый слой **по ссылке** (`&L`) и оборачивает
обработчики изнутри наружу:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.handler.{Handler};
mount core.net.weft.backpressure.{RateLimitLayer, RateLimitHandler};
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer, CircuitBreakerHandler};
mount core.net.proxy.retry.{RetryLayer, RetryHandler, RetryBudget};

fn build_proxy<H: Handler<Error = core.net.weft.error.WeftError>>(
    inner: H,
) -> RetryHandler<CircuitBreakerHandler<RateLimitHandler<H>>> {
    let rate_limit = RateLimitLayer.new(1_000, 1_000);
    let breaker = CircuitBreakerLayer.new(5, 10_000, 3);
    let retry = RetryLayer.new(3)
        .with_backoff(25, 1_000)
        .with_budget(RetryBudget.new(100));

    ServiceBuilder.new(inner)
        .layer(&rate_limit)
        .layer(&breaker)
        .layer(&retry)
        .build()
}
```

Ключевые архитектурные границы при композиции слоёв:

- **Слой ограничения скорости vs протокол**:
  `core.net.weft.backpressure.RateLimitLayer`
  (`RateLimitLayer.new(rate_per_sec, burst)`) — это атомарный `Layer` для Weft.
  `core.net.proxy.rate_limit.RateLimiter` — это автономный протокол с
  `&mut self`, реализуемый типами `TokenBucket`, `LeakyBucket` и
  `SlidingWindow`.
- **`ServiceBuilder.layer` заимствует `&L`**: связывайте каждый слой в
  переменной перед передачей `&layer` в `.layer(&layer)`.
- **`UpstreamPool` не является слоем**: храните `UpstreamPool` внутри вашей
  самой внутренней реализации `Handler`; слои middleware оборачивают обработчик,
  а не пул.

## Профиль конкурентности и стоимости {#concurrency-cost-profile}

| Компонент | Модель синхронизации | Стоимость на горячем пути |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Единоличное владение `&mut self` (без атомиков) | Целочисленная арифметика + переданный `Instant` |
| `KeyedRateLimiter.try_admit` | Единоличное владение `&mut self` (для совместного использования оборачивайте в `Shared<Mutex<...>>`) | В среднем O(1) обращение `LruCache.get_mut` + O(1) вытеснение LRU при переполнении ёмкости |
| `RateLimitLayer` (`weft.backpressure`) | Неблокирующий атомарный цикл CAS (`AcqRel` / `Acquire`) | Субтокеновое атомарное пополнение + списание через CAS |
| `CircuitBreakerLayer` | Разделяемые атомики (`Acquire` / `Release` / `AcqRel`) | Чтение `SystemTime.now()` + атомарная загрузка состояния в `Closed` |
| `RetryBudget.try_consume` | Разделяемый `AtomicInt` (`AcqRel` fetch-sub, откат при уходе в минус) | Один атомарный RMW на попытку повтора |
| `UpstreamPool.acquire` (попадание) | `Mutex<IdlePool>` + извлечение со стека | Захват/освобождение блокировки + проверка монотонного возраста |
| `UpstreamPool.acquire` (промах) | Установка соединения выполняется вне мьютекса | Ограничена TCP-подключением ОС |
| `LbPool.pick` (`WeightedLeastConn`) | Поузловой `AtomicInt` (`Acquire`) | Линейное сканирование O(upstreams) |

## Известные ограничения {#deferred}

| Возможность | Текущее состояние |
| --- | --- |
| Согласованное хеширование Maglev и power-of-two-choices | Не реализованы |
| Мультиплексирование HTTP/2 на одно апстрим-соединение | Не реализовано — `UpstreamPool` выдаёт по одному потоку TCP за раз |
| Обновление до TLS внутри `UpstreamPool` | Только открытый TCP; оборачивайте арендованные потоки в `core.net.tls.TlsStream` |
| Передача splice с нулевым копированием KTLS / `io_uring` | Не реализована |
| Пассивные проверки работоспособности на основе наблюдателя | Конфигурация данных существует (`HealthCheck.Passive`); подключение наблюдателя живого трафика не завершено |

## Статус {#status}

| Подмодуль | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `core.net.proxy` (зонтичный) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (регрессионный набор проходит; модульные тесты `KeyedRateLimiter.from_fn` остаются заблокированными на выводе обобщённого `Hash`) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## См. также {#see-also}

- [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) — типизированный HTTP-сервер и фреймворк middleware.
- [`core.net.weft.backpressure`](/ru/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, атомарный `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` и `WfqLayer`.
- [`core.net`](/ru/docs/stdlib/net) — базовые уровни TCP, UDP, DNS, TLS 1.3 и HTTP.
- [`core.metrics`](/ru/docs/stdlib/metrics) — счётчики, измерители и гистограммы для телеметрии прокси.
