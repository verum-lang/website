---
sidebar_position: 10
title: "Обратное давление и сброс нагрузки"
description: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (допуск по времени пребывания) и справедливый по арендаторам WfqLayer."
status: partial
status_detail: "core-tests/net/weft/backpressure проходит в интерпретаторе, покрывая исчерпание всплесков RateLimitLayer, а также LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer и WfqLayer; AdaptiveConcurrencyLayer и паритет нативного AOT требуют отдельной валидации."
locale: "ru"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/ru/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` и `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft обеспечивает явное типизированное обратное давление по трём осям:

| Ось | Слой | Механизм |
| --- | --- | --- |
| 1. Middleware допуска | `core.net.weft.{backpressure, adaptive}` | Быстрый отказ `WeftError.Overloaded` (HTTP 503) через семафор, CAS token bucket, лимит Vegas, шлюз времени пребывания CoDel или WFQ по арендаторам |
| 2. Готовность сервиса и ограниченные очереди | `core.net.weft.service`, `core.async` | `Service.poll_ready` / аффинный `Permit` и ограниченные каналы |
| 3. Транспортное управление потоком | `core.net.{tcp, http2, quic}` | Окна приёма TCP, `WINDOW_UPDATE` в HTTP/2, потоковые и канальные кредиты QUIC |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` и `AdaptiveConcurrencyLayer` реализуют `Layer<H>` для `H: Handler`, где `H.Error: From<WeftError>`, отклоняя избыточный трафик с помощью `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`). `LoadShedLayer` реализует `Layer<H>` для любого `H: Handler` (без ограничения `From<WeftError>`) и проставляет заголовок `retry-after` в ответах `Result.Ok` со статусом `503`, сам не порождая `WeftError.Overloaded`. Каждый слой оборачивает `H` в соответствующий публичный тип обработчика (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`).

## Быстрый старт {#quick-start}

Проверьте механизмы контроля допуска `RateLimitLayer`, `LoadShedLayer` и Vegas `AdaptiveConcurrencyLayer` непосредственно в памяти:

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

Обеспечивает жёсткое ограничение на количество одновременных выполняющихся
вызовов `handle` с помощью `core.sync.Semaphore`:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // приватное поле

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` вызывает неблокирующий
`permits.try_acquire_guard()`. Когда разрешения исчерпаны, он немедленно
возвращает ошибку `WeftError.Overloaded` вместо бесконечной постановки в
очередь. Страж семафора освобождается автоматически после завершения
внутреннего обработчика.

## `RateLimitLayer` {#ratelimitlayer}

Свободный от блокировок атомарный ограничитель частоты на основе корзины
токенов (token bucket), разделяемый между конкурентными запросами:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // приватное поле (`TokenBucket` является внутренним)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Хранит дробный запас токенов (`tokens * 1000`) и пополняет их через циклы CAS с использованием `MemoryOrdering.AcqRel` / `Acquire`, чтобы конкурентные списания не терялись во время пополнения.
- Когда `try_consume()` возвращает `false`, `RateLimitHandler` немедленно возвращает ошибку `WeftError.Overloaded`.
- Предпочитайте `RateLimitLayer` типу `core.net.proxy.rate_limit.TokenBucket` (который имеет единственного владельца `&mut self`) всякий раз, когда ограничитель разделяется между задачами обработчиков.

## `LoadShedLayer` {#loadshedlayer}

Добавляет заголовок ответа `retry-after` (в секундах) к ответам HTTP `503` со статусом `Result.Ok`,
возвращённым нижестоящими обработчиками (значения `Result.Err` передаются без изменений):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // собственный конструктор (1 секунда)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

Самонастраивающийся лимит конкурентности в `core.net.weft.adaptive`,
основанный на алгоритме управления перегрузкой TCP Vegas:

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Отслеживает минимальный наблюдаемый RTT относительно текущего RTT: когда
задержка растёт (что указывает на постановку в очередь на нижестоящем уровне),
слой сужает лимит конкурентности к `min_limit`; когда задержка остаётся близкой
к минимуму, он расширяет лимит к `max_limit`.

## `CoDelLayer` — допуск по времени пребывания (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Контроль допуска Controlled Delay (CoDel) на уровне приложения:

```verum
// Все поля приватны (`CoDelState` является внутренним).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // цель 5 мс, интервал 100 мс
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` читает заголовок `x-weft-submitted-at` (проставляемый `core.net.weft.connection.serve_http1` и `core.net.weft.http3`), чтобы вычислить время пребывания в миллисекундах.
- Отслеживает минимальное время пребывания за каждое скользящее окно `interval_ms`. Когда минимум за окно превышает `target_ms`, CoDel переходит в режим сброса и отклоняет запросы с `WeftError.Overloaded` с сублинейным контрольным интервалом `interval_ms / sqrt(drop_count)` до тех пор, пока минимум окна не вернётся на уровень `<= target_ms`.

## `WfqLayer` — дефицитный round-robin, справедливый по арендаторам {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` обеспечивает допуск по алгоритму дефицитного round-robin (DRR) за
`O(1)` между арендаторами:

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // квант по умолчанию 1000 мкс
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` принимает владеемый `Text` и добавляет или обновляет положительный вес арендатора, сохраняя его накопленный баланс дефицита.
- `admit(&tenant, cost_us)` заимствует `&Text`, начисляет `quantum_us * weight` и допускает запрос, если баланс покрывает положительную стоимость `cost_us`, списывая `cost_us` одним атомарным обновлением CAS. Неположительные стоимости отклоняются.
- `WfqHandler` читает `x-weft-tenant` (по умолчанию `_default`; незарегистрированные арендаторы с положительной стоимостью проходят, если слот `_default` не зарегистрирован) и `x-weft-cost-us` (по умолчанию `quantum_us`), возвращая `WeftError.Overloaded` при отказе.

## Пример композиции {#composition-example}

Передавайте каждый слой **по ссылке** (`&layer`) в `ServiceBuilder.layer`. Учтите, что `LoadShedLayer` проставляет `retry-after` только в ответах `Result.Ok` со статусом `503`; значение `Result.Err(WeftError.Overloaded)`, возвращённое `WfqLayer`, `CoDelLayer` или `AdaptiveConcurrencyLayer`, проходит через `LoadShedHandler` без изменений, если предварительно не преобразовано в `Response`:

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

    // Порядок выполнения входящего запроса: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` в пользовательских циклах обработчиков {#select-biased-in-custom-handler-loops}

При написании пользовательских приоритетных циклов событий `select biased`
опрашивает ветви в порядке объявления (обычный `select` перемешивает готовые
ветви для справедливости):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Известные ограничения {#known-limitations}

- Сброс нагрузки с учётом приоритетов по заголовкам запросов пока не реализован в `LoadShedLayer` (все запросы обрабатываются единообразно).
- Межарендаторское вытеснение по SLA не реализовано в `WfqLayer`.

## См. также {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — конвейер HTTP/1.1](./connection)
- [Модель ошибок](./error)
- [`core.net.proxy`](/ru/docs/stdlib/proxy) — автономные ограничители частоты, автоматические выключатели и бюджеты повторных попыток.
