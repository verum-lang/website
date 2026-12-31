---
sidebar_position: 39
title: "core.net.proxy — набір інструментів для зворотного L7-проксі"
description: "Пули з'єднань до upstream-вузлів, активні перевірки стану (health checks), балансувальники навантаження (round-robin, випадковий, зважений за найменшою кількістю з'єднань), запобіжники (circuit breakers) у стилі Hystrix, шари повторних спроб із бюджетами та обмежувачі частоти запитів (token bucket, leaky bucket, ковзне вікно)."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять у 6 із 7 наборів у core-tests/net/proxy (парасольковий набір, upstream_pool, loadbalancer, circuit_breaker, health_check і retry); для rate_limit проходить регресійний набір, тоді як модульний набір залишається заблокованим на узагальненому обмеженні Hash у KeyedRateLimiter.from_fn. Фікстури живого годинника й upstream-транспорту та паритет із нативним AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/uk/docs/stdlib/proxy"
---

# `core.net.proxy` — Набір інструментів для зворотного L7-проксі {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` — це частина компонованої відмовостійкості стеку зворотного проксі Verum (**Кільце 5 — domain** у `core/rings.toml`). Там, де [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) надає фреймворк HTTP-сервера (маршрутизацію, конвеєр middleware, типи запитів і відповідей, керування з'єднаннями), `core.net.proxy` забезпечує будівельні блоки відмовостійкості, потрібні API-шлюзам і площинам даних service mesh: пули upstream, активні перевірки стану, балансувальники навантаження, запобіжники (circuit breakers), шари повторних спроб із бюджетами та автономні обмежувачі частоти запитів.

Кожен примітив можна використовувати окремо — наприклад, обгорнути клієнт бекенда за допомогою `CircuitBreakerLayer` або застосовувати по-викликові квоти через `TokenBucket` — а типи шарів напряму компонуються всередині стеку middleware Weft через `core.net.weft.service.{Layer, ServiceBuilder}`.

## Вибір примітива проксі {#choosing-a-proxy-primitive}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Повторне використання неактивних TCP-потоків на одне джерело з обмеженими орендами та вилученням за TTL | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Періодичні фонові проби та спільний атомарний стан працездатності | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Розподіл запитів між здоровими upstream-вузлами (round-robin, випадковий, зважений за найменшою кількістю з'єднань) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Ізоляція відмовних бекендів за допомогою запобіжника з трьома станами (open/half-open/closed) | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Повторні спроби при тимчасових збоях у межах спільного бюджету та політики ідемпотентності | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Застосування квот допуску на запит або на ключ (token bucket, leaky bucket, ковзне вікно) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Повна маршрутизація HTTP-сервера, екстрактори та конвеєри middleware | [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Швидкий старт {#quick-start}

Визначте бекенд upstream і пропустіть запит через обмежувач частоти на основі кошика токенів (token bucket):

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

## Структура модулів {#module-layout}

| Підмодуль | Шлях підключення | Основні типи та роль |
| --- | --- | --- |
| Пул upstream | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — по-джерельне повторне використання неактивних TCP-з'єднань |
| Перевірки стану | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Балансувальник навантаження | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Запобіжник | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — тристановий переривач відмов |
| Повторні спроби | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Обмеження частоти | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Пул з'єднань до upstream (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream` ідентифікує джерело за `(scheme, host, port)` разом із необов'язковою людиночитаною назвою `name` та вагою планування `weight` (типово `1`). `PartialEq` порівнює `(scheme, host, port)`, тож зміна `name` або `weight` не змінює ключ пулу.

`UpstreamPool.acquire(&upstream)` бере свіжий неактивний потік TCP для цього джерела або асинхронно встановлює новий `TcpStream` зі звільненим м'ютексом пулу. Повернена афінна оренда `ConnectionLease` ексклюзивно володіє потоком, доки її не буде скинуто або явно закрито.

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

    // Знищення `lease` повертає потік до пулу.
    // Після помилки протоколу відкиньте замість повернення:
    lease.close();
    Result.Ok(())
}
```

### Семантика утримання в пулі {#pool-retention-semantics}

- `UpstreamPool.default()` зберігає до 100 неактивних потоків загалом, 10 на одне джерело, та вилучає неактивні потоки через 90 секунд (із необмеженим максимальним часом життя, коли `max_lifetime_ms <= 0`).
- Нульова ємність (`max_idle <= 0`, `max_per_host <= 0` або `idle_timeout_ms <= 0`) вимикає утримання.
- Коли джерело досягає ліміту на хост, повернення з'єднання витісняє найстаріший неактивний потік для цього джерела. Коли глобальний ліміт вичерпано для джерела нижче його по-хостового ліміту, вхідний потік закривається при знищенні.
- `acquire` відкидає записи, чий вік бездіяльності досяг `idle_timeout_ms` або чий вік від відкриття досяг `max_lifetime_ms` (обидва вимірюються за монотонним `Instant`).
- `idle_count(&origin)` повідомляє кількість збережених наразі неактивних потоків для цього джерела. Застосовуйте TLS окремо, коли джерело вимагає шифрованого транспорту.

## Перевірки стану (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker` поєднує `Upstream` і спільний `ProxyHealthStatus` (клонований через `status.clone_handle()`, щоб балансувальники навантаження спостерігали ті самі атомарні змінні) з політикою `HealthCheck` (`Disabled`, `Active { ... }` або `Passive { ... }`).

Викликувачі надають транспорт, що реалізує `HealthProbe`:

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

- Повертайте `Result.Ok(true)` для здорової відповіді 2xx, `Result.Ok(false)` для нездорового статусу HTTP та `Result.Err(HealthCheckError)` (`Connect(Text)`, `Timeout`, `InvalidResponse`) для збоїв транспортного рівня.
- `ActiveHealthChecker.tick(&probe)` збільшує `probes_attempted()`, запускає одну пробу, фіксує результат через `record_outcome` і повертає транспортні помилки викликачеві.
- `ActiveHealthChecker.run(&probe)` виконує цикл із періодом `period_ms`, трактуючи транспортні помилки як провалені проби, щоб тимчасові збої мережі не зупиняли цикл. `stop()` запитує плавне завершення. Політики `Disabled` і `Passive` негайно повертаються з `run`.
- `HealthCheck.active(period_ms, path)` використовує таймаут `1000` мс, позначає upstream як нездоровий після `3` послідовних збоїв і відновлює його після `2` послідовних успіхів.

## Балансування навантаження (`loadbalancer`) {#load-balancing-loadbalancer}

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

| Політика | Правило вибору | Коли використовувати |
| --- | --- | --- |
| `RoundRobin` | Атомарний курсор за модулем розміру пулу, пошук першого здорового запису | Рівномірне навантаження на однорідні upstream-вузли |
| `Random` | Детермінований зсув із переданого викликувачем `req_salt`, пошук здорового | Перекошене навантаження без конкуренції за спільний курсор |
| `WeightedLeastConn` | Мінімізує `(in_flight * 1000) / max(weight, 1)` серед здорових записів | Парки серверів різної потужності або змінна затримка запитів |

`LbPool.pick(req_salt)` повертає `Maybe<Int>`, що індексує `entries`, або `Maybe.None`, якщо пул порожній чи не має здорових записів. `LbPool.entry(index)` позичає `&UpstreamEntry` (повертаючи `Maybe.None` для індексів поза межами). Викликайте `entry.mark_acquire()` під час відправлення запиту та `entry.mark_release()` після його завершення.

:::note{title="Примітка про нативну спеціалізацію"}
В інтерпретаторі позначення записів очікувано оновлює подальші зважені вибори. Нативна спеціалізація AOT на macOS спільних атомарних лічильників усередині `LbPool.new` наразі має обмеження генерації коду.
:::

## Запобіжник (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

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
    3,       // success_threshold (зберігається; HalfOpen наразі замикається після 1 успішної проби)
);
```

### Класифікація відмов {#failure-classification}

`CircuitBreakerHandler` вважає виклик відмовою тоді й лише тоді, коли:

- Внутрішній обробник повернув `Result.Err(e)`, де `e.category().is_retryable()` дорівнює `true` (`Transient` або `Upstream`), або
- Статус відповіді дорівнює `502`, `503` чи `504`.

Клієнтські відповіді `4xx` **не** зараховуються як відмови запобіжника, що запобігає спрацьовуванню запобіжника для інших викликувачів через некоректні клієнтські запити. У розімкненому стані запити швидко завершуються помилкою `WeftError.Overloaded`, не торкаючись внутрішнього обробника.

## Шар повторних спроб із бюджетами (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // стеля повторних спроб на вікно поповнення
// RetryLayer.new приймає лише max_attempts; відступ і бюджет є кроками будівельника.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Експоненційний відступ**: спроба *i* (починаючи з `1` для першої повторної спроби) очікує `2^i * backoff_base_ms`, обмежено `backoff_max_ms` (типово: база `50` мс, максимум `5_000` мс).
- **Бюджет повторних спроб**: `RetryBudget` використовує спільний атомарний лічильник (`try_consume` / `refill`), щоб загальнопарковий збій не спричинив шторм повторних спроб. Заплануйте періодичне завдання таймера для виклику `budget.refill()`. Якщо бюджет вичерпано перед сном повторної спроби, шар негайно повертає останню помилку upstream (`WeftError.UpstreamIo("upstream 503")` для HTTP 503, або `WeftError.Overloaded`, якщо жодної не зафіксовано).
- **Ідемпотентність**: типово (`NonIdempotentPolicy.Disabled`) повторюються лише ідемпотентні методи HTTP (`Method.is_idempotent()`); неідемпотентні методи, як-от `POST`, пересилаються один раз. Вмикайте повтори з ключем ідемпотентності за допомогою `.with_idempotency_key_retry()` (перевіряє `idempotency-key`) або `.with_idempotency_header(name)`.

## Обмеження частоти запитів (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` надає три одновласницькі (`&mut self`) алгоритми обмеження частоти запитів із цілочисельною мікросекундною арифметикою:

| Обмежувач | Конструктор | Семантика | Сценарій використання |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Поповнюється зі швидкістю `rate_per_s` до `capacity`; сплески до `capacity` | Справедливі ліміти з обмеженими сплесками (API-ключі) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Звільняє чергований обсяг зі сталою швидкістю `rate_per_s` | Формування вихідного трафіку та згладжування |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Зважена оцінка переходу між двома кошиками за час і пам'ять O(1) | Суворі квоти на вікно без сплесків на межах |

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

:::note{title="Володіння та конкурентність"}
`TokenBucket`, `LeakyBucket` та `SlidingWindow` — це одновласницькі типи `&mut self` без внутрішніх атомарних операцій або блокувань. При спільному використанні одного обмежувача між конкурентними задачами обгортайте його в `Shared<Mutex<TokenBucket>>`, або використовуйте `core.net.weft.backpressure.RateLimitLayer` для неблокувального атомарного шару middleware на базі кошика токенів.
:::

### Ключовані обмежувачі (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` ліниво створює незалежний обмежувач для кожного ключа (наприклад, IP клієнта, орендаря або API-токена) при першому допуску та обмежує кардинальність ключів за час O(1) через [`core.collections.lru.LruCache<K, L>`](/uk/docs/stdlib/collections#caches):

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

| Метод | Сигнатура | Поведінка |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Конструює ключований обмежувач із ємністю `DEFAULT_MAX_KEYS` (`65_536`) |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Конструює ключований обмежувач із явною межею LRU (`max_keys < 1` обмежується до `1`) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Конструює ключований обмежувач зі звичайної функції-будівельника без пакування `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(вимагає `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Оновлює недавність і делегує наявному обмежувачу через `LruCache.get_mut`; ліниво створює свіжий обмежувач для невідомих ключів, витісняючи найдавніше використаний ключ при досягненні `max_keys` |
| `len` / `keys` | `fn(&self) -> Int` | Повертає кількість активних ключів, що утримуються наразі |
| `max_keys` | `fn(&self) -> Int` | Повертає налаштовану ємність ключів LRU |
| `evictions` | `fn(&self) -> UInt64` | Повертає сукупну кількість ключів, витіснених через тиск ємності LRU |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Перевіряє належність без зміни давності використання |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Негайно видаляє `key`; повертає `true`, якщо ключ існував |
| `clear` | `fn(&mut self)` | Видаляє всі відстежувані ключі та скидає порядок LRU, зберігаючи `evictions()` |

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

Як і автономні обмежувачі, `KeyedRateLimiter` є типом з одним власником (`&mut self`); при спільному використанні між конкурентними задачами обгортайте його в `Shared<Mutex<KeyedRateLimiter<K, L>>>`.

## Композиція в конвеєрі Weft {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` приймає кожен шар **за посиланням** (`&L`) і обгортає обробники зсередини назовні:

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

Ключові архітектурні межі при композиції шарів:

- **Шар обмеження частоти проти протоколу**: `core.net.weft.backpressure.RateLimitLayer` (`RateLimitLayer.new(rate_per_sec, burst)`) — це атомарний Weft `Layer`. `core.net.proxy.rate_limit.RateLimiter` — це автономний протокол `&mut self`, реалізований типами `TokenBucket`, `LeakyBucket` і `SlidingWindow`.
- **`ServiceBuilder.layer` позичає `&L`**: прив'яжіть кожен шар до змінної перед передаванням `&layer` у `.layer(&layer)`.
- **`UpstreamPool` не є шаром**: зберігайте `UpstreamPool` усередині вашої найглибшої реалізації `Handler`; шари middleware обгортають обробник, а не пул.

## Профіль конкурентності та вартості {#concurrency-cost-profile}

| Компонент | Модель синхронізації | Вартість на гарячому шляху |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Один власник `&mut self` (без атомарних операцій) | Цілочисельна арифметика + наданий викликачем `Instant` |
| `KeyedRateLimiter.try_admit` | Один власник `&mut self` (для спільного доступу обгорніть у `Shared<Mutex<...>>`) | Звернення `LruCache.get_mut` за O(1) у середньому + витіснення LRU за O(1) при переповненні ємності |
| `RateLimitLayer` (`weft.backpressure`) | Неблокувальний атомарний цикл CAS (`AcqRel` / `Acquire`) | Атомарне поповнення підтокенів + зняття через CAS |
| `CircuitBreakerLayer` | Спільні атомарні змінні (`Acquire` / `Release` / `AcqRel`) | Зчитування `SystemTime.now()` + атомарне завантаження стану, коли `Closed` |
| `RetryBudget.try_consume` | Спільний `AtomicInt` (`AcqRel` fetch-sub, відновлення при вичерпанні) | Одна атомарна операція RMW на повторну спробу |
| `UpstreamPool.acquire` (влучання) | `Mutex<IdlePool>` + зняття зі стека | Захоплення/звільнення блокування + перевірка монотонного віку |
| `UpstreamPool.acquire` (промах) | Встановлення з'єднання виконується поза м'ютексом | Обмежується TCP connect ОС |
| `LbPool.pick` (`WeightedLeastConn`) | По-записний `AtomicInt` (`Acquire`) | Лінійне сканування O(upstreams) |

## Відомі обмеження {#deferred}

| Можливість | Поточний стан |
| --- | --- |
| Maglev / узгоджене хешування та power-of-two-choices | Не реалізовано |
| Мультиплексування HTTP/2 на одне upstream-з'єднання | Не реалізовано — `UpstreamPool` здає в оренду по одному TCP-потоку |
| Підвищення до TLS усередині `UpstreamPool` | Лише відкритий TCP; обгортайте орендовані потоки за допомогою `core.net.tls.TlsStream` |
| Передача zero-copy splice через KTLS / `io_uring` | Не реалізовано |
| Пасивні перевірки стану на основі спостерігача | Конфігурація даних існує (`HealthCheck.Passive`); підключення живого спостерігача трафіку неповне |

## Статус {#status}

| Підмодуль | Статус | Набір відповідності |
| --- | --- | --- |
| `core.net.proxy` (парасольковий) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (регресійний набір проходить; модульні тести `KeyedRateLimiter.from_fn` залишаються заблокованими на виведенні узагальненого `Hash`) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## Див. також {#see-also}

- [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) — типізований HTTP-сервер і фреймворк middleware.
- [`core.net.weft.backpressure`](/uk/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, атомарний `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` та `WfqLayer`.
- [`core.net`](/uk/docs/stdlib/net) — базові шари TCP, UDP, DNS, TLS 1.3 та HTTP.
- [`core.metrics`](/uk/docs/stdlib/metrics) — лічильники, вимірювачі та гістограми для телеметрії проксі.
