---
sidebar_position: 10
title: "Зворотний тиск і скидання навантаження"
description: "Трирівневий зворотний тиск (poll_ready / обмежені канали / керування потоком). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (допуск за часом перебування), WFQ з урахуванням орендарів."
locale: "uk"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "6dc8b82ad3e29ae5"
slug: "/uk/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Три шари зворотного тиску: жоден із них неможливо приховати, кожен є
типізованим і явним.

Джерела:

- `core/net/weft/backpressure.vr` — шари з фіксованими обмеженнями та
  допуск CoDel за часом перебування.
- `core/net/weft/adaptive.vr` — адаптивна конкурентність
  Vegas.

## Тривісна модель {#three-axis-model}

| Вісь | Де | Механізм |
|---|---|---|
| 1. `Service.poll_ready` | Рівень протоколу сервісу | Повертає `Pending` (ємність) або `Err(Overloaded)` (відхилення). |
| 2. Обмежені канали nursery | Міжзадачна взаємодія | Виробник блокується, коли черга нижче за потоком заповнена. |
| 3. Керування потоком транспорту | Дротовий рівень | HTTP/2 `WINDOW_UPDATE`, кредити потоків HTTP/3, вікно приймання TCP. |

Приховані черги (необмежений `mpsc`, нетерпляче породження без очікування)
**неможливо** запровадити за самою конструкцією — обмежений канал
Verum є типовим за замовчуванням, а необмеженого варіанта немає в
публічній стандартній бібліотеці.

## Шар 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Обмежує кількість доступних запитів фіксованим цілим числом.

```verum
// Живий семафор, а не збережена межа: шар утримує дозволи,
// тож кількість запитів у польоті належить семафору, і поруч із нею
// нічого не потрібно синхронізувати.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Поведінка:

- Відстежує поточну доступну кількість.
- `poll_ready` повертає `Pending`, коли досягнуто межі.
- `call` збільшує лічильник перед відправленням і зменшує після завершення.

Випадок використання: захист низхідного сервісу з відомим обмеженням
конкурентності (наприклад, бази даних із невеликим пулом з'єднань).

## Шар 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

Обмежувач частоти на основі маркерного кошика (token bucket).

```verum
// Окремого `RateConfig` немає. Два числа є аргументами конструктора,
// а шар зберігає сам працюючий кошик.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Поведінка:

- Поповнює маркери зі швидкістю `rps` на секунду.
- Обмежує ємність кошика значенням `burst`.
- `poll_ready` повертає `Pending`, доки не з'явиться доступний маркер.
- `call` споживає один маркер.

Семантика `Pending` означає, що клієнт із підтримкою зворотного тиску (або
вищий шар) бачить обмеження як чергу, а не відмову. Щоб
натомість відхиляти запити, обгорніть внутрішній сервіс у `LoadShedLayer`.

## Шар 1: `LoadShedLayer` {#layer-1-loadshedlayer}

Перетворює `Pending` від внутрішнього шару на негайне `Err(Overloaded)`.

```verum
// Не є узагальненим і не обгортає внутрішній сервіс — це просте
// значення політики, до якого звертається стек, що містить Retry-After,
// який буде оголошено під час скидання навантаження.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 секунда
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

`poll_ready == Pending` від внутрішнього сервісу негайно перетворюється на
`call(req) -> Err(Overloaded)`. Відповідь фреймворку —
503 Service Unavailable із `retry_after_seconds` у заголовку
`Retry-After`.

Випадок використання: граничні сервери, які віддають перевагу швидкому збою перед нескінченним очікуванням у черзі.
Клієнт повторює спробу після запропонованої затримки, звільняючи сервер
від утримання глибини черги.

## Шар 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

Портований алгоритм `concurrency-limits` від Netflix (Vegas).

```verum
public type AdaptiveConcurrencyLayer is { /* непрозорий */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Поведінка:

- Безперервно вимірює min-RTT (`alpha`) та поточний RTT.
- Якщо поточний RTT зростає відносно alpha — що вказує на накопичення черги
  нижче за потоком — звужує ліміт конкурентності.
- Якщо поточний RTT менший або дорівнює alpha — пропускна здатність не є
  вузьким місцем — розширює ліміт.
- Ліміти масштабуються вгору до верхньої межі й униз до нижньої межі з демпфованим кроком.

Самонастроювання: не потрібно вручну підбирати `max`. Поєднуйте з `LoadShedLayer` для
граничних сценаріїв, де за перевантаження відхилення краще за постановку в чергу.

## Шар 1: `CoDelLayer` — допуск за часом перебування {#layer-1-codellayer-sojourn-time-admission}

FQ-CoDel на прикладному рівні.

```verum
// Окремого `CoDelConfig` і нижньої межі `min_concurrency` немає. Обидва
// параметри налаштування лежать на самому шарі поруч із поточним станом.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // ціль 5 мс, інтервал 100 мс
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

Поведінка:

- Зчитує заголовок `x-weft-submitted-at`, проставлений слухачем,
  щоб обчислити час перебування кожного запиту.
- Відстежує p95 часу перебування.
- Якщо p95 перевищує `target_ms` протягом `interval_ms` послідовних секунд,
  звужує внутрішній ліміт конкурентності на 25 %.
- Якщо p95 залишається нижче порога протягом `interval_ms`, розширює ліміт на 25 % аж до
  верхньої межі, яку дозволяє внутрішній шар.

Випадок використання: захист застосунку від bufferbloat на
прикладному рівні незалежно від керування чергами на рівні ядра.

## Допуск з урахуванням ваг орендарів {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` створює контролер допуску. Стандартний
квант у `WfqLayer.new()` становить 1 000 мікросекунд. Реєструйте
додатну вагу через `register_tenant(name, weight)`. Оновлення ваги
зберігає накопичений кредит орендаря.

Кожен виклик `admit(tenant, cost_us)` додає `quantum × weight` до кредиту цього
орендаря. Якщо баланс покриває додатну вартість, контролер списує
вартість і допускає запит. Інакше він зберігає кредит для наступної
спроби. Недодатна вартість відхиляється. Незареєстровані орендарі спільно використовують
баланс `_default`, коли стандартного орендаря зареєстровано. Без нього
запити незареєстрованих орендарів із додатною вартістю допускаються.

Обробник зчитує `x-weft-tenant` та `x-weft-cost-us`. Відсутній орендар
вибирає `_default`. Відсутня або непридатна до розбору вартість вибирає налаштований
квант. Відмова повертає викликачеві `WeftError.Overloaded`.

## `select biased` для циклу подій обробника {#select-biased-for-handler-event-loop}

Для авторів обробників, які пишуть цикли подій з'єднання:

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    req = low_priority_queue.recv().await => {
        if admission_limit.try_acquire() {
            handle(req).await
        } else {
            respond(503, "Retry-After: 5")
        }
    },
    _ = timeout(100.millis()).await => continue,
}
```

`select biased` перевіряє гілки у порядку оголошення; без `biased`
середовище виконання випадковим чином перемішує порядок гілок для запобігання голодуванню. Використовуйте `biased`
для явної пріоритизації та звичайний `select` для справедливості.

## Порядок композиції {#composition-order}

Типовий стек зворотного тиску для граничного сервера:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // або .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // ціль 5 мс, інтервал 100 мс
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // початк./мін./макс.
    .layer(LoadShedLayer.default())              // перетворює Pending на Err
    .build();
```

Ззовні всередину:

1. WFQ планує між орендарями — шлюз справедливості.
2. CoDel звужує внутрішню конкурентність за bufferbloat — шлюз здоров'я.
3. Vegas адаптує ліміт конкурентності — шлюз пропускної здатності.
4. LoadShed перетворює будь-який залишковий `Pending` на 503 — шлюз швидкого збою.

## Політика скидання навантаження {#load-shedding-policy}

Коли `poll_ready() == Err(Overloaded)`, фреймворк відповідає:

- HTTP/1.1 / HTTP/2 / HTTP/3: `503 Service Unavailable` із заголовком
  `Retry-After` (секунди).
- WebSocket: кадр `Close` із кодом 1013 (Try Again Later).
- Connect / gRPC: статус `RESOURCE_EXHAUSTED` плюс еквівалентна
  підказка повтору.

Значення `retry-after` береться з підказки шару, що відхилив запит, або
дорівнює константі, специфічній для шару.

## Статус {#status}

- **Реалізація**: ConcurrencyLimit, RateLimit, LoadShed, адаптивний
  Vegas, CoDel, WFQ — усі завершено.
- **Відповідність**: тести `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion` проходять.
- **Фаза**: 2 закрито; міжорендарська пріоритизація SLA є наступним кроком Фази 6.

## Пов'язана документація {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [З'єднання — конвеєр HTTP/1.1](./connection)
- [Модель помилок](./error)
