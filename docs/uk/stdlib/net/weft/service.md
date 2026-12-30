---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Опитуйте сервіс Weft на готовність, диспетчеризуйте запити за допомогою афінного Permit, компонуйте шари проміжного ПЗ із запозиченням та застосовуйте позапитні тайм-аути."
status: partial
status_detail: "core-tests/net/weft/service проходить в інтерпретаторі, охоплюючи ServiceBuilder, Identity, Layer.wrap і конструювання TimeoutLayer; узагальнена диспетчеризація асоційованих типів у ServiceBuilder.layer та паритет нативного AOT потребують окремої валідації."
locale: "uk"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/uk/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` і `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` визначає компоновані протоколи обробки запитів Weft (`Service<Req, Resp>` і `Layer<Inner>`), афінний токен готовності (`Permit`) та текучий композитор проміжного ПЗ (`ServiceBuilder<S>`). `core.net.weft.timeout` будує позапитне забезпечення дедлайнів (`TimeoutLayer`) поверх `Layer`.

## Швидкий старт {#quick-start}

Створіть `Identity`, позапитний `TimeoutLayer` і `ServiceBuilder`:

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

## `Service<Req, Resp>` та афінний `Permit` {#service-and-affine-permit}

`Service<Req, Resp>` розділяє опитування зворотного тиску (`poll_ready`) і виконання запиту (`call`):

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

Прикладний код повинен отримувати афінний `Permit<S, Req, Resp>` через `ready(&mut service).await?` замість ручного виклику `poll_ready` та `call`. Правила афінних типів статично гарантують, що кожне надання готовності авторизує щонайбільше один виклик `permit.dispatch(req).await`.

| Результат `poll_ready` | Поведінка `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Призупиняється, доки зареєстрований пробуджувач не сповістить, і опитує знову |
| `Poll.Ready(Result.Ok(()))` | Розв’язується в `Result.Ok(permit)`, що авторизує один `dispatch` |
| `Poll.Ready(Result.Err(error))` | Завершується з `Result.Err(error)` |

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

- `Permit` і `PollReadyFuture` є `affine`; споживання `permit` у `dispatch` звільняє запозичення `&mut S`, тож після цього можна запросити новий дозвіл.
- Повторне опитування `PollReadyFuture` після того, як вона вже повернула `Poll.Ready`, викликає паніку.

## `Layer<Inner>`, `ServiceBuilder<S>` та `Identity` {#layer-servicebuilder-and-identity}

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

Ключові правила композиції:

- **`ServiceBuilder.layer` запозичує `&L`**: передавайте `&layer`, а не переміщуйте `layer` за значенням. Якщо користувацький `Layer` повертає обгортку, що запозичує `&self`, викликач повинен зберігати цей шар живим протягом усього часу життя побудованого сервісу. Стандартні шари створюють власницькі `'static`-обгортки: шари зі станом (`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, а також `CircuitBreakerLayer` і `RetryLayer` у `core.net.proxy`) клонують внутрішні дескриптори `Shared<...>` (причому `RetryLayer` клонує свій опційний бюджет повторів, якщо його налаштовано), тоді як `TimeoutLayer` копіює свій `Duration` і обгортає `inner` у `Shared.new(inner)` усередині `wrap`.
- **Обгортання зсередини назовні**: `.layer(&a).layer(&b)` спочатку обгортає `inner` шаром `a`, а потім обгортає цей результат шаром `b`, тож на вхідних запитах першим виконується `b`, а `a` працює ближче до внутрішнього обробника.
- **`Identity.new()`**: пропускає внутрішній сервіс без змін, що зручно для умовних стеків проміжного ПЗ.

### Приклад шару із запозиченням {#borrowing-layer-example}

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

## Робочий приклад сервера: композиція проміжного ПЗ із `TimeoutLayer` {#worked-server-example-composing-middleware-with-timeoutlayer}

Цей приклад обгортає `Router` у `RateLimitLayer`, `TimeoutLayer` і `LoadShedLayer`, а потім прив’язує його через `WeftApp`:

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

    // Порядок вхідних запитів: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Позапитні дедлайни (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)` і `TimeoutLayer.new(duration)` обгортають будь-який `Handler` у `TimeoutHandler<H>` (зберігаючи внутрішній обробник у `Shared<H>`).

- Кожен запит отримує свіжий дедлайн; недодатні тривалості негайно повертають `WeftError.Timeout` ще до диспетчеризації. Додатні тривалості за потреби округлюються вгору до наступної цілої мілісекунди.
- Обробник, що повертає `WeftError` (наприклад, `WeftError.BadRequest`), зберігає свою помилку через `IntoResponse.into_route_result`. Користувацька помилка рендериться через власну реалізацію `IntoResponse` (наприклад, зберігаючи HTTP 422). Вичерпаний дедлайн повертає `WeftError.Timeout` (HTTP 504).
- Під інтерпретатором шар тайм-ауту чекає завершення задачі запиту та її дочірніх задач; точки призупинення спостерігають переривання, тоді як блокуючий код без точок передачі керування може подовжити очікування. Нативне зниження узагальненої задачі тайм-ауту наразі недоступне.

## Див. також {#see-also}

- [Handler та екстрактори FromRequest](/uk/docs/stdlib/net/weft/handler)
- [Router](/uk/docs/stdlib/net/weft/router)
- [Зворотний тиск і скидання навантаження](/uk/docs/stdlib/net/weft/backpressure)
- [Модель помилок](/uk/docs/stdlib/net/weft/error)
