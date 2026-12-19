---
sidebar_position: 10
title: "Обратное давление и сброс нагрузки"
description: "Трёхуровневое обратное давление (poll_ready / ограниченные каналы / управление потоком). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (допуск по времени пребывания), WFQ с учётом арендаторов."
locale: "ru"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "6dc8b82ad3e29ae5"
slug: "/ru/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Три уровня обратного давления — ни один из них нельзя скрыть, каждый
типизирован и явен.

Исходный код:

- `core/net/weft/backpressure.vr` — слои с фиксированными лимитами и
  допуск CoDel по времени пребывания.
- `core/net/weft/adaptive.vr` — адаптивная конкурентность
  Vegas.

## Трёхосная модель {#three-axis-model}

| Ось | Где | Механизм |
|---|---|---|
| 1. `Service.poll_ready` | Уровень протокола сервиса | Возвращает `Pending` (ёмкость) или `Err(Overloaded)` (отклонение). |
| 2. Ограниченные каналы питомника | Межзадачное взаимодействие | Производитель блокируется, когда нижестоящая очередь заполнена. |
| 3. Транспортное управление потоком | Проводной уровень | HTTP/2 `WINDOW_UPDATE`, потоковые кредиты HTTP/3, окно приёма TCP. |

Скрытые очереди (неограниченный `mpsc`, жадный запуск без ожидания)
**невозможно** внести по самой конструкции — ограниченный канал Verum
используется по умолчанию, а неограниченный вариант отсутствует в
публичной стандартной библиотеке.

## Уровень 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Ограничивает число доступных запросов фиксированным целым значением.

```verum
// Живой семафор, а не сохранённая граница: слой удерживает разрешения,
// поэтому число выполняемых запросов принадлежит семафору, и ничего не нужно
// синхронизировать отдельно.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Поведение:

- Отслеживает текущее доступное количество.
- `poll_ready` возвращает `Pending` при достижении предела.
- `call` увеличивает счётчик перед диспетчеризацией и уменьшает после.

Сценарий применения: защита нижестоящего сервиса с известным пределом
конкурентности (например, базы данных с небольшим пулом соединений).

## Уровень 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

Ограничитель скорости на основе маркерной корзины (token bucket).

```verum
// `RateConfig` отсутствует. Оба числа передаются аргументами конструктора,
// а сам слой хранит работающую корзину.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Поведение:

- Пополняет маркеры со скоростью `rps` в секунду.
- Ограничивает корзину величиной `burst`.
- `poll_ready` возвращает `Pending`, пока маркер не станет доступен.
- `call` потребляет один маркер.

Семантика `Pending` означает, что клиент с поддержкой обратного давления (или
вышестоящий слой) видит ограничение как очередь, а не как отказ. Чтобы вместо
этого отклонять запросы, оберните внутренний сервис в `LoadShedLayer`.

## Уровень 1: `LoadShedLayer` {#layer-1-loadshedlayer}

Преобразует `Pending` от внутреннего сервиса в немедленный `Err(Overloaded)`.

```verum
// Не является обобщённым и не оборачивает внутренний сервис — это простое
// значение политики, к которому обращается стек, хранящее Retry-After,
// которое будет объявлено при сбросе нагрузки.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 секунда
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

`poll_ready == Pending` от внутреннего сервиса немедленно транслируется в
`call(req) -> Err(Overloaded)`. Ответом фреймворка является
503 Service Unavailable с `retry_after_seconds` в заголовке `Retry-After`.

Сценарий применения: пограничные серверы, предпочитающие быстрый отказ
бесконечному ожиданию в очереди. Клиент повторяет попытку после рекомендованной
задержки, освобождая сервер от удержания глубины очереди.

## Уровень 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

Портированный алгоритм адаптивных пределов конкурентности Netflix (Vegas).

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Поведение:

- Непрерывно измеряет минимальный RTT (`alpha`) и текущий RTT.
- Если текущий RTT растёт относительно alpha — что указывает на накопление
  очереди ниже по течению — сужает предел конкурентности.
- Если текущий RTT не превышает alpha — пропускная способность не является
  узким местом — расширяет предел.
- Пределы масштабируются вверх до потолка и вниз до минимума с демпфированным шагом.

Самонастройка: не нужно вручную подбирать `max`. Комбинируйте с `LoadShedLayer`
для пограничных сценариев, где при перегрузке предпочтителен отказ, а не постановка
в очередь.

## Уровень 1: `CoDelLayer` — допуск по времени пребывания {#layer-1-codellayer-sojourn-time-admission}

FQ-CoDel на уровне приложения.

```verum
// `CoDelConfig` и нижнего порога `min_concurrency` нет. Два настраиваемых
// параметра находятся прямо на слое рядом с текущим состоянием.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // цель 5 мс, интервал 100 мс
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

Поведение:

- Читает заголовок `x-weft-submitted-at`, проставленный слушателем,
  для вычисления времени пребывания каждого запроса.
- Отслеживает 95-й процентиль (p95) времени пребывания.
- Если p95 превышает `target_ms` в течение `interval_ms` секунд подряд,
  сужает внутренний предел конкурентности на 25 %.
- Если p95 остаётся ниже в течение `interval_ms`, расширяет на 25 %, вплоть до
  потолка, допускаемого внутренним слоем.

Сценарий применения: защита приложения от раздувания буферов (bufferbloat) на
прикладном уровне независимо от управления очередями на уровне ядра.

## Взвешенный по арендаторам допуск {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` создаёт контроллер допуска. Квант по
умолчанию из `WfqLayer.new()` составляет 1 000 микросекунд. Зарегистрируйте
положительный вес через `register_tenant(name, weight)`. Обновление веса
сохраняет накопленный кредит арендатора.

Каждый вызов `admit(tenant, cost_us)` добавляет `quantum × weight` к кредиту
этого арендатора. Если баланс покрывает положительную стоимость, контроллер списывает
стоимость и допускает запрос. В противном случае он сохраняет кредит для следующей
попытки. Неположительная стоимость отклоняется. Незарегистрированные арендаторы разделяют
баланс `_default`, если значение по умолчанию было зарегистрировано. Без значения по умолчанию
запросы для незарегистрированных арендаторов с положительной стоимостью допускаются.

Обработчик читает `x-weft-tenant` и `x-weft-cost-us`. Отсутствующий арендатор
выбирает `_default`. Отсутствующая или неразбираемая стоимость выбирает настроенный
квант. Отказ возвращает `WeftError.Overloaded` вызывающей стороне.

## `select biased` для цикла событий обработчика {#select-biased-for-handler-event-loop}

Для авторов обработчиков, пишущих циклы событий соединений:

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

`select biased` проверяет ветви в порядке объявления; без `biased`
среда выполнения перемешивает порядок ветвей случайным образом для предотвращения голодания.
Используйте `biased` для явной приоритизации, а обычный `select` — для справедливости.

## Порядок композиции {#composition-order}

Типичный стек обратного давления пограничного сервера:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // или .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // цель 5 мс, интервал 100 мс
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // нач./мин./макс.
    .layer(LoadShedLayer.default())              // преобразует Pending в Err
    .build();
```

От внешнего слоя к внутреннему:

1. WFQ планирует между арендаторами — шлюз справедливости.
2. CoDel сужает внутреннюю конкурентность при раздувании буферов — шлюз здоровья.
3. Vegas адаптирует предел конкурентности — шлюз пропускной способности.
4. LoadShed преобразует любой оставшийся `Pending` в 503 — шлюз быстрого отказа.

## Политика сброса нагрузки {#load-shedding-policy}

Когда `poll_ready() == Err(Overloaded)`, фреймворк отвечает:

- HTTP/1.1 / HTTP/2 / HTTP/3: `503 Service Unavailable` с заголовком
  `Retry-After` (в секундах).
- WebSocket: кадр `Close` с кодом 1013 (Try Again Later).
- Connect / gRPC: статус `RESOURCE_EXHAUSTED` плюс эквивалентная
  подсказка для повтора.

Значение retry-after берётся из подсказки отказавшего слоя или
принимает константу по умолчанию, специфичную для слоя.

## Статус {#status}

- **Реализация**: ConcurrencyLimit, RateLimit, LoadShed, адаптивный
  Vegas, CoDel, WFQ — все завершены.
- **Соответствие**: тесты `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion` проходят.
- **Фаза**: 2 закрыта; меж-арендаторная приоритизация SLA запланирована на
  Фазу 6.

## Связанная документация {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — конвейер HTTP/1.1](./connection)
- [Модель ошибок](./error)
