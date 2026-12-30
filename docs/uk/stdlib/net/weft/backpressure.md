---
sidebar_position: 10
title: "Зворотний тиск і скидання навантаження"
description: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (допуск за часом перебування) та справедливий між орендарями WfqLayer."
status: partial
status_detail: "core-tests/net/weft/backpressure проходить в інтерпретаторі, охоплюючи вичерпання сплесків RateLimitLayer, а також LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer і WfqLayer; AdaptiveConcurrencyLayer та паритет нативного AOT потребують окремої валідації."
locale: "uk"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/uk/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` і `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft забезпечує явний, типізований зворотний тиск уздовж трьох осей:

| Вісь | Шар | Механізм |
| --- | --- | --- |
| 1. Посередницьке ПЗ допуску | `core.net.weft.{backpressure, adaptive}` | Швидка відмова `WeftError.Overloaded` (HTTP 503) через семафор, CAS-відро токенів, ліміт Vegas, шлюз перебування CoDel або WFQ за орендарями |
| 2. Готовність сервісу та обмежені черги | `core.net.weft.service`, `core.async` | `Service.poll_ready` / афінний `Permit` і обмежені канали |
| 3. Керування потоком транспорту | `core.net.{tcp, http2, quic}` | Вікна приймання TCP, `WINDOW_UPDATE` в HTTP/2, кредити потоків і з'єднання QUIC |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` та `AdaptiveConcurrencyLayer` реалізують `Layer<H>` для `H: Handler` (де `H.Error: From<WeftError>`), відхиляючи надлишковий трафік із `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`). `LoadShedLayer` реалізує `Layer<H>` для будь-якого `H: Handler` (без обмеження `From<WeftError>`) і додає заголовок `retry-after` до відповідей `Result.Ok` `503`, не генеруючи `WeftError.Overloaded` самостійно. Кожен шар обгортає `H` у відповідний публічний тип обробника (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`).

## Швидкий старт {#quick-start}

Випробуйте механізми контролю допуску `RateLimitLayer`, `LoadShedLayer` та Vegas `AdaptiveConcurrencyLayer` безпосередньо в пам’яті:

```verum
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};

fn main() {
    let limiter = RateLimitLayer.new(100, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    assert_eq(vegas.current_inflight(), 0);
    print(f"weft backpressure ok: limit={vegas.current_limit()}, inflight={vegas.current_inflight()}\n");
}
```

## `ConcurrencyLimitLayer` {#concurrencylimitlayer}

Встановлює жорстке обмеження на кількість одночасних активних викликів `handle` за допомогою `core.sync.Semaphore`:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // приватне поле

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` викликає неблокувальний `permits.try_acquire_guard()`. Коли дозволи вичерпано, він негайно повертає помилку `WeftError.Overloaded` замість нескінченного ставлення в чергу. Охоронець семафора звільняється автоматично після завершення внутрішнього обробника.

## `RateLimitLayer` {#ratelimitlayer}

Атомарний обмежувач частоти без блокувань за алгоритмом відра токенів (token bucket), спільний для конкурентних запитів:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // приватне поле (`TokenBucket` є внутрішнім типом)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Зберігає субтокенні резерви (`tokens * 1000`) і поповнює їх через цикли CAS з упорядкуванням `MemoryOrdering.AcqRel` / `Acquire`, щоб конкурентні списання ніколи не втрачалися під час поповнення.
- Коли `try_consume()` повертає `false`, `RateLimitHandler` негайно повертає помилку `WeftError.Overloaded`.
- Надавайте перевагу `RateLimitLayer` перед `core.net.proxy.rate_limit.TokenBucket` (який має одного власника `&mut self`), коли обмежувач використовується спільно між задачами-обробниками.

## `LoadShedLayer` {#loadshedlayer}

Додає заголовок відповіді `retry-after` (у секундах) до відповідей `Result.Ok` HTTP `503`, виданих нижчими обробниками (значення `Result.Err` проходять без змін):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // власний конструктор (1 секунда)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

Самоналаштовуваний ліміт конкурентності в `core.net.weft.adaptive` на основі алгоритму контролю перевантаження TCP Vegas:

```verum
public type AdaptiveConcurrencyLayer is { /* непрозорий тип */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Відстежує мінімальний спостережений RTT відносно поточного RTT: коли затримка зростає (що свідчить про черги на нижчому рівні), ліміт конкурентності звужується у бік `min_limit`; коли затримка тримається поблизу мінімуму, він розширюється у бік `max_limit`.

## `CoDelLayer` — допуск за часом перебування (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Контроль допуску Controlled Delay (CoDel) на рівні застосунку:

```verum
// Усі поля приватні (`CoDelState` є внутрішнім типом).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // ціль 5 мс, інтервал 100 мс
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` читає `x-weft-submitted-at` (доданий `core.net.weft.connection.serve_http1` і `core.net.weft.http3`), щоб обчислити час перебування в мілісекундах.
- Відстежує мінімальний час перебування, зафіксований протягом кожного ковзного вікна `interval_ms`. Коли мінімум у вікні перевищує `target_ms`, CoDel переходить у режим відкидання й відхиляє запити з `WeftError.Overloaded` із сублінійним інтервалом керування `interval_ms / sqrt(drop_count)`, доки мінімум вікна не повернеться до `target_ms` або нижче.

## `WfqLayer` — дефіцитний циклічний розподіл, справедливий між орендарями {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` забезпечує дефіцитний циклічний (deficit round-robin) допуск між орендарями за час O(1):

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // типовий квант 1000 мкс
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` приймає `Text` за володінням і додає або оновлює додатну вагу орендаря, зберігаючи його накопичений дефіцитний баланс.
- `admit(&tenant, cost_us)` позичає `&Text`, нараховує `quantum_us * weight` і допускає запит, якщо баланс покриває додатну вартість `cost_us`, списуючи `cost_us` в одному атомарному оновленні CAS. Недодатні вартості відхиляються.
- `WfqHandler` читає `x-weft-tenant` (типово `_default`; незареєстровані орендарі з додатною вартістю проходять, якщо слот `_default` не зареєстровано) та `x-weft-cost-us` (типово `quantum_us`), повертаючи `WeftError.Overloaded` у разі відмови.

## Приклад композиції {#composition-example}

Передавайте кожен шар **за посиланням** (`&layer`) до `ServiceBuilder.layer`. Зверніть увагу, що `LoadShedLayer` додає `retry-after` лише до відповідей `Result.Ok` `503`; значення `Result.Err(WeftError.Overloaded)`, повернуті `WfqLayer`, `CoDelLayer` або `AdaptiveConcurrencyLayer`, проходять через `LoadShedHandler` без змін, якщо попередньо не перетворені на `Response`:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{WfqLayer, CoDelLayer, LoadShedLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.handler.{Handler};
mount core.net.weft.error.{WeftError};

fn wrap_edge<H: Handler<Error = WeftError>>(handler: H) {
    let wfq = WfqLayer.new();
    wfq.register_tenant("gold", 4);
    wfq.register_tenant("_default", 1);

    let codel = CoDelLayer.new();
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 256);
    let shed = LoadShedLayer.with_retry_after(2);

    // Вхідний порядок виконання: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` у власних циклах обробників {#select-biased-in-custom-handler-loops}

Коли пишете власні пріоритезовані цикли подій, `select biased` опитує гілки в порядку оголошення (звичайний `select` перемішує готові гілки для справедливості):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Відомі обмеження {#known-limitations}

- Скидання навантаження з урахуванням пріоритетів через заголовки запиту ще не реалізовано в `LoadShedLayer` (усі запити обробляються однаково).
- Витіснення між орендарями за SLA не реалізовано у `WfqLayer`.

## Див. також {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — конвеєр HTTP/1.1](./connection)
- [Модель помилок](./error)
- [`core.net.proxy`](/uk/docs/stdlib/proxy) — автономні обмежувачі частоти, автоматичний розрив ланцюга та бюджети повторних спроб.
