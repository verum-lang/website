---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Опрос сервиса Weft на готовность, отправка запросов с аффинным разрешением Permit, композиция заимствующих слоёв промежуточного ПО и по-запросные таймауты."
status: partial
status_detail: "core-tests/net/weft/service проходит в интерпретаторе, покрывая ServiceBuilder, Identity, Layer.wrap и конструирование TimeoutLayer; обобщённая диспетчеризация ассоциированных типов в ServiceBuilder.layer и паритет нативного AOT требуют отдельной валидации."
locale: "ru"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/ru/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` и `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

Модуль `core.net.weft.service` определяет компонуемые протоколы обработки
запросов Weft (`Service<Req, Resp>` и `Layer<Inner>`), аффинный токен готовности
(`Permit`) и текучий композитор промежуточного ПО (`ServiceBuilder<S>`).
`core.net.weft.timeout` реализует по-запросный контроль дедлайнов
(`TimeoutLayer`) поверх `Layer`.

## Быстрый старт {#quick-start}

Создайте `Identity`, по-запросный `TimeoutLayer` и `ServiceBuilder`:

```verum
mount core.net.weft.service.{Identity, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

fn main() {
    let _id = Identity.new();
    let _timeout = TimeoutLayer.ms(5_000);
    let built = ServiceBuilder.new(42).build();
    assert_eq(built, 42);
    print(f"weft service ok: {built}");
}
```

## `Service<Req, Resp>` и аффинный `Permit` {#service-and-affine-permit}

`Service<Req, Resp>` разделяет опрос обратного давления (`poll_ready`) и
выполнение запроса (`call`):

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

Прикладному коду следует получать аффинный `Permit<S, Req, Resp>` через
`ready(&mut service).await?` вместо ручных вызовов `poll_ready` и `call`.
Правила аффинных типов статически гарантируют, что каждое разрешение на
готовность авторизует не более одного вызова `permit.dispatch(req).await`.

| Результат `poll_ready` | Поведение `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Приостанавливает задачу до уведомления от зарегистрированного waker и опрашивает снова |
| `Poll.Ready(Result.Ok(()))` | Разрешается в `Result.Ok(permit)`, авторизующий один `dispatch` |
| `Poll.Ready(Result.Err(error))` | Завершается с `Result.Err(error)` |

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.{Poll};
mount core.async.waker.{Context};

type Counter is { polls: Int, total: Int };

implement Service<Int, Int> for Counter {
    type Error = Int;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Int>> {
        self.polls = self.polls + 1;
        if self.polls == 1 {
            cx.waker().wake_by_ref();
            return Poll.Pending;
        }
        Poll.Ready(Result.Ok(()))
    }

    async fn call(&mut self, amount: Int) -> Result<Int, Int> {
        self.total = self.total + amount;
        Result.Ok(self.total)
    }
}

async fn add(counter: &mut Counter, amount: Int) -> Result<Int, Int> {
    let permit: Permit<Counter, Int, Int> = ready<Counter, Int, Int>(counter).await?;
    permit.dispatch(amount).await
}
```

- `Permit` и `PollReadyFuture` являются `affine`; потребление `permit` в
  `dispatch` освобождает заимствование `&mut S`, позволяя затем запросить
  новое разрешение.
- Повторный опрос `PollReadyFuture` после того, как она уже вернула
  `Poll.Ready`, вызывает панику.

## `Layer<Inner>`, `ServiceBuilder<S>` и `Identity` {#layer-servicebuilder-and-identity}

```verum
public type Layer<Inner> is protocol {
    type Wrapped;
    fn wrap(&self, inner: Inner) -> Self.Wrapped;
};

public type ServiceBuilder<S> is {
    inner: S,
};

implement<S> ServiceBuilder<S> {
    public fn new(svc: S) -> ServiceBuilder<S>;
    public fn layer<L: Layer<S>>(self, layer: &L) -> ServiceBuilder<L.Wrapped>;
    public fn build(self) -> S;
}
```

Основные правила композиции:

- **`ServiceBuilder.layer` заимствует `&L`**: передавайте `&layer` вместо
  перемещения `layer` по значению. Если пользовательский `Layer` возвращает
  обёртку, заимствующую `&self`, вызывающий код должен сохранять этот слой
  живым на всё время жизни построенного сервиса. Стандартные слои создают
  владеемые `'static`-обёртки: слои с состоянием (`RateLimitLayer`,
  `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, а также `CircuitBreakerLayer` и
  `RetryLayer` в `core.net.proxy`) клонируют внутренние дескрипторы `Shared<...>`
  (причём `RetryLayer` клонирует свой опциональный бюджет повторов, если он
  настроен), тогда как `TimeoutLayer` копирует своё значение `Duration` и
  оборачивает `inner` в `Shared.new(inner)` внутри `wrap`.
- **Обёртывание изнутри наружу**: `.layer(&a).layer(&b)` сначала оборачивает
  `inner` слоем `a`, а затем оборачивает результат слоем `b`, поэтому для
  входящих запросов `b` выполняется первым, а `a` работает ближе к внутреннему
  обработчику.
- **`Identity.new()`**: пропускает внутренний сервис без изменений — удобно для
  условных цепочек промежуточного ПО.

### Пример заимствующего слоя {#borrowing-layer-example}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, _inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

## Развёрнутый пример сервера: композиция промежуточного ПО с `TimeoutLayer` {#worked-server-example-composing-middleware-with-timeoutlayer}

Этот пример оборачивает `Router` в `RateLimitLayer`, `TimeoutLayer` и
`LoadShedLayer`, а затем привязывает его через `WeftApp`:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{RateLimitLayer, LoadShedLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

type PingHandler is ();

implement Handler for PingHandler {
    type Error = WeftError;

    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong"))
    }
}

async fn run_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/ping", Method.Get, PingHandler);

    let rate_limit = RateLimitLayer.new(500, 50);
    let timeout = TimeoutLayer.ms(2_000);
    let load_shed = LoadShedLayer.with_retry_after(2);

    // Порядок входящих запросов: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## По-запросные дедлайны (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)` и `TimeoutLayer.new(duration)`
оборачивают любой `Handler` в `TimeoutHandler<H>` (храня внутренний обработчик в `Shared<H>`).

- Каждый запрос получает свежий дедлайн; неположительные длительности
  немедленно возвращают `WeftError.Timeout` ещё до диспетчеризации.
  Положительные длительности при необходимости округляются вверх до следующей
  целой миллисекунды.
- Обработчик, возвращающий `WeftError` (например, `WeftError.BadRequest`),
  сохраняет свою ошибку через `IntoResponse.into_route_result`. Пользовательская
  ошибка рендерится через её реализацию `IntoResponse` (например, сохраняя HTTP 422).
  Истёкший дедлайн возвращает `WeftError.Timeout` (HTTP 504).
- В интерпретаторе слой таймаута ожидает завершения задачи запроса и её
  дочерних задач; точки приостановки наблюдают прерывание, тогда как
  блокирующий код без уступки управления может продлевать ожидание. Нативное
  понижение обобщённой задачи таймаута в настоящее время недоступно.

## См. также {#see-also}

- [Обработчик и экстракторы FromRequest](./handler)
- [Маршрутизатор](./router)
- [Обратное давление и сброс нагрузки](./backpressure)
- [Модель ошибок](./error)
