---
title: "core.net.proxy — набір інструментів для зворотного L7-проксі"
description: "Пули з'єднань до upstream-вузлів, активні перевірки стану (health checks), балансувальники навантаження (round-robin, випадковий, зважений за найменшою кількістю з'єднань), запобіжники (circuit breakers) у стилі Hystrix, шари повторних спроб із бюджетами та обмежувачі частоти запитів (token bucket, leaky bucket, ковзне вікно). Будівельні блоки для API-шлюзів та площин даних service mesh."
status: partial
locale: "uk"
canonicalId: "stdlib/proxy"
canonicalSha256: "63d9925787427192"
slug: "/uk/docs/stdlib/proxy"
---

# `core.net.proxy` — набір інструментів для зворотного проксі {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` — це частина *компонованих проміжних шарів (middleware)* у
стеку зворотного проксі Verum. Там, де `core.net.weft` надає повноцінний
серверний фреймворк (маршрутизацію, конвеєр middleware, типи запитів і
відповідей, керування аренами), `core.net.proxy` забезпечує окремі примітиви
відмовостійкості, які трапляються в кожному виробничому проксі: пули upstream,
перевірки стану, балансувальники навантаження, запобіжники (circuit breakers),
шари повторних спроб та обмежувачі частоти запитів.

Кожен модуль можна використовувати автономно — запобіжник може обгортати
драйвер бази даних, обмежувач частоти може ключуватися за автентифікованим
користувачем — але всі вони чисто компонуються всередині конвеєра Weft через
спільні протоколи `Layer` / `Handler`.

## Обґрунтування дизайну {#design-rationale}

Поділ на шість будівельних блоків (обмеження частоти, повторні спроби, таймаут,
пул upstream, перевірка стану, запобіжник) — це та збіжна форма, до якої
приходить кожен виробничий L7-проксі: Envoy, HAProxy та Pingora надають той
самий набір під різними назвами. Спільний словник (стани, пороги, бюджети)
робить компоненти проксі Verum сумісними на рівні експлуатації: інженери, які
читають runbook для Envoy, можуть керувати стеком Verum без перенавчання
концепцій.

## Структура модуля {#module-layout}

| Підмодуль | Призначення |
|-----------|-------------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — повторне використання TCP для кожного джерела |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — результати проб і переходи стану здоров'я |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — тристановий скінченний автомат у стилі Hystrix |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — експоненційна затримка з глобальним бюджетом |
| `core.net.proxy.rate_limit` | протокол `RateLimiter` + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + пул {#upstream-pool}

`Upstream` ідентифікує джерело (origin) за схемою, хостом і портом. Його мітка
та вага можуть змінюватися без зміни ключа в пулі з'єднань. `UpstreamPool.acquire`
відкриває TCP-потік або видає вільний неактивний потік для цього джерела.
Повернутий `ConnectionLease` ексклюзивно володіє потоком до звільнення.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Звільнення потоку {#releasing-a-stream}

Знищення (drop) оренди (lease) робить її потік доступним для повторного
використання. Після помилки застосунку або протоколу викличте `lease.close()`,
щоб відкинути потік. `lease.stream_mut()` позичає TCP-потік, доки оренда
активна. Застосовуйте TLS окремо, коли джерело вимагає шифрованого з'єднання.

Усталений пул зберігає до 100 неактивних потоків для всіх джерел загалом і до 10
на кожне джерело. Нульова місткість вимикає утримання. Коли пул для джерела
заповнений, пул замінює його найстаріший неактивний потік. Коли досягнуто
загальний ліміт, звільнення потоку до джерела, що має запас нижче свого ліміту,
закриває вхідний потік. `idle_count(&origin)` повідомляє кількість збережених
записів. Видача відкидає записи, чий час простою досяг `idle_timeout_ms` або
чий вік із моменту відкриття досяг налаштованого максимального часу життя. Обидва
віки використовують монотонний час. Усталений таймаут простою становить 90 секунд,
а нульовий максимальний час життя дозволяє необмежений вік.

## Перевірки стану {#health-checks}

`ActiveHealthChecker` поєднує `Upstream` і спільний `ProxyHealthStatus` із
політикою `HealthCheck`. Транспорт реалізує асинхронний
`HealthProbe.probe(&self, upstream, path, timeout_ms)` і повертає
`Result<Bool, HealthCheckError>`. Успішна проба повертає `Ok(true)`, неуспішна
відповідь — `Ok(false)`, а транспортна помилка — `Err`.

`tick` зараховує спробу та фіксує відповідь. Він повертає транспортні помилки
викликачеві. Періодичний цикл `run` фіксує кожну таку помилку як одну невдалу
пробу і продовжує після налаштованого інтервалу. `HealthCheck.active(period_ms, path)`
використовує таймаут 1 000 мс, позначає upstream як нездоровий після трьох
послідовних невдач і відновлює його після двох послідовних успіхів. `stop()`
запитує завершення циклу. Вимкнені та пасивні політики негайно повертаються з `run`.

## Балансувальники навантаження {#load-balancers}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    upstream: Upstream,
    health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Політика | Коли використовувати |
|----------|----------------------|
| `RoundRobin` | Рівномірне навантаження, однорідні upstream-вузли — найпростіший варіант |
| `Random` | Нерівномірне навантаження; уникає витрат на координацію та ефекту «громового стада» на лічильнику «наступний» |
| `WeightedLeastConn` | Змішана пропускна здатність; обирає `argmin(in_flight / weight)` — усталений варіант в Envoy / HAProxy |

`LbPool.pick(request_salt)` повертає індекс обраного запису як `Maybe<Int>`.
Порожній пул або пул без здорових записів повертає `Maybe.None`. `entry(index)`
позичає відповідний запис і повертає `Maybe.None` для від'ємного або вихідного
за межі індексу. Викликайте `mark_acquire()` при призначенні запиту і
`mark_release()` після його завершення. Зважений баланс за найменшою кількістю
з'єднань трактує ваги менші за одиницю як одиницю. В інтерпретаторі позначення
запису оновлює наступний вибір. Збірка цього пулу для нативної macOS може
зазнати невдачі під час спеціалізації спільних атомарних лічильників у його
конструкторі.

## Запобіжник (тристановий, у стилі RFC) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: any failure
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Класифікація відмов {#failure-classification}

Запобіжник зараховує виклик як *відмову* тоді й лише тоді, коли виконується
**хоча б одна** з умов:

- Внутрішній обробник повернув `Err(_)` І категорія помилки `ErrorCategory` є
  `Transient` або `Upstream` (згідно з матрицею повторних спроб у §5.6
  специфікації мережевого фреймворку).
- Статус відповіді — `502 / 503 / 504`.

Відповіді 4xx **не** є відмовами — некоректний запит клієнта не повинен
спрацьовувати запобіжник для всіх інших клієнтів. Це ключовий висновок
специфікації, що усуває цілий клас помилок на кшталт «сліпого повтору при 400
Bad Request».

## Шар повторних спроб із бюджетами {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* гранична кількість повторів/сек */ 100);
// `new` приймає ЛИШЕ обмеження спроб; затримка та бюджет — це кроки
// конструктора-будівельника, а не аргументи конструктора.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Експоненційна затримка: *i*-та повторна спроба чекає `2^i × backoff_base_ms`, з
обмеженням згори `backoff_max_ms`. Опційний `RetryBudget` — це спільний кошик
токенів, що запобігає *штормам повторних спроб* — коли кожен upstream
деградував, повтори лише посилюють збій. Типова конфігурація — 10% від
поточного RPS як запас; бюджет періодично поповнюється (`refill`) через задачу
таймера.

### Можливість повторної спроби {#retryability}

Усталено шар пересилає неідемпотентний запит, наприклад POST, один раз і повертає
його upstream-відповідь, включно зі статусом і тілом. Для ідемпотентного запиту,
такого як GET, HTTP 502, 503 і 504 та помилки категорій `Transient` або
`Upstream` підлягають повторній спробі. Шар перевіряє спільний бюджет перед
очікуванням затримки. Якщо бюджет порожній, він повертає останню upstream-помилку.
Для HTTP 503 такою помилкою є `WeftError.UpstreamIo("upstream 503")`. Успішна
повторна спроба повертає нову upstream-відповідь.

## Обмеження частоти запитів {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // retry-after для відповідей 429

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Три класичні алгоритми, кожен із яких реалізує `RateLimiter`:

| Обмежувач | Семантика | Сценарій використання |
|-----------|-----------|------------------------|
| `TokenBucket` | Місткість *C*, швидкість поповнення *R* — допускає сплески до *C*, довгострокова швидкість *R* | Справедливі ліміти з допустимими сплесками (API-ключі) |
| `LeakyBucket` | Дренування зі сталою швидкістю через чергу місткості *C* — згладжує вихід точно до *R* req/s | Формування вихідного трафіку, узгодження вихідної швидкості |
| `SlidingWindow` | *N* подій за останні *W* секунд зі згладженим переходом вікна | Суворі квоти «*N* за хвилину» без сплесків |

Параметр `cost` дозволяє викликачам тарифікувати неоднорідні операції:
наприклад, `try_admit(cost = 10)` для важкого ендпоїнта дає змогу одному запиту
спожити десять токенів із того самого кошика.

### Ключовані обмежувачі {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Розгалуження по одному обмежувачу на ключ — на IP, на автентифікованого
користувача, на API-токен. Простір ключів обмежений місткістю мапи плюс
політикою витіснення LRU, щоб зловмисний клієнт не зміг вичерпати пам'ять
новими ключами.

## Композиція в конвеєрі Weft {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` — це ПРОТОКОЛ (`core/net/weft/service.vr`) і не має
    // `builder`; тип, що компонує шари, — це `ServiceBuilder`, і він
    // обгортає НАЙВНУТРІШНІЙ сервіс — тут це обробник, який ВОЛОДІЄ пулом —
    // а потім викликає `build()`.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Кожен `Layer` реалізує той самий протокол (обгорнути `Handler`, створити новий
`Handler`), тому наведений вище порядок накладання читається *зсередини назовні*:
спочатку обмеження частоти, далі запобіжник, потім повторні спроби, і нарешті
обробник, що звертається до пулу upstream.

API шарів використовують такі декларації:

* шар обмеження частоти — це **`RateLimitLayer`**
  (`core/net/weft/backpressure.vr`), який конструюється через
  `new(rate_per_sec, burst)`. `RateLimiter` — це ПРОТОКОЛ, який реалізують
  `TokenBucket` та інші, і він не має конструктора `token_bucket`;
* `RetryLayer.new` приймає **один** аргумент — `max_attempts`. Затримка та
  бюджет — це методи будівельника: `.with_backoff(base_ms, max_ms)` та
  `.with_budget(..)`, а не позиційні параметри, і обгорткою є `Maybe.Some`,
  ніколи не голий `Some`;
* **`UpstreamPool` не є шаром.** Він не має `as_layer`, і розміщення його в
  стеку спотворює архітектуру: пул — це ресурс, яким володіє найвнутрішніший
  обробник, а не обгортка навколо нього. Шар обгортає `Handler`; пул — це місце,
  куди обгорнутий обробник зрештою надсилає байти.

## Примітки щодо продуктивності {#performance-notes}

| Операція | Вартість |
|----------|----------|
| `TokenBucket.try_admit` | 1 × атомарний fetch-sub + читання годинника — ~15 нс |
| `CircuitBreaker` пропуск (стан Closed) | 1 × атомарне завантаження — ~5 нс |
| `UpstreamPool.acquire` (влучання) | 1 × Mutex + виймання FIFO — ~80 нс |
| `UpstreamPool.acquire` (промах, відкриття нового TCP) | обмежено ОС — від 0.1 мс до 100 мс |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) — 1 атомарне завантаження / запис |

Усі атомарні операції використовують `MemoryOrdering.AcqRel` на шляху споживання
та `Release` на шляху поповнення — цього достатньо, щоб запобігти
перевпорядкуванню без сповільнення гарячого шляху через `SeqCst`.

## Поточні обмеження {#deferred}

| Можливість | Поточний стан |
|------------|---------------|
| Maglev / узгоджене хешування | Ще не реалізовано |
| Power-of-two-choices | Ще не реалізовано |
| Мультиплексування HTTP/2 на одне upstream-з'єднання | Ще не реалізовано — наразі один запит на TCP-з'єднання |
| Передача KTLS / `io_uring send-zc` | Ще не реалізовано |
| Пасивна перевірка стану на базі спостерігача | Внутрішній хук підключено; публічний API ще не стабілізовано |

## Див. також {#see-also}

- [`stdlib/net/weft`](/uk/docs/stdlib/net/weft/overview) — ширший фреймворк
  зворотного проксі, частиною якого є ці примітиви.
- [`stdlib/net`](/uk/docs/stdlib/net) — базові шари TCP, TLS, HTTP.
- [`stdlib/metrics`](/uk/docs/stdlib/metrics) — кожен шар тут надає
  лічильники / гістограми у форматі Prometheus для спостережуваності.
