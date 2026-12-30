---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: "Sondee la disponibilidad de un servicio Weft, despache solicitudes con un Permit afín, componga capas de middleware por préstamo y aplique tiempos límite por solicitud."
status: partial
status_detail: "core-tests/net/weft/service pasa bajo el intérprete cubriendo ServiceBuilder, Identity, Layer.wrap y la construcción de TimeoutLayer; el despacho genérico de tipos asociados de ServiceBuilder.layer y la paridad nativa AOT requieren validación por separado."
locale: "es"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/es/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` y `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` define los protocolos componibles de procesamiento de
solicitudes de Weft (`Service<Req, Resp>` y `Layer<Inner>`), el token de
disponibilidad afín (`Permit`) y el compositor fluido de middleware
(`ServiceBuilder<S>`). `core.net.weft.timeout` construye la aplicación de plazos
límite por solicitud (`TimeoutLayer`) sobre `Layer`.

## Inicio rápido {#quick-start}

Construya `Identity`, un `TimeoutLayer` por solicitud y un `ServiceBuilder`:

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

## `Service<Req, Resp>` y `Permit` afín {#service-and-affine-permit}

`Service<Req, Resp>` separa el sondeo de contrapresión (`poll_ready`) de la
ejecución de la solicitud (`call`):

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

El código de aplicación debe obtener un `Permit<S, Req, Resp>` afín mediante
`ready(&mut service).await?` en lugar de llamar manualmente a `poll_ready` y
`call`. Las reglas de tipos afines garantizan estáticamente que cada concesión de
disponibilidad autoriza como máximo un `permit.dispatch(req).await`.

| Resultado de `poll_ready` | Comportamiento de `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Suspende hasta que el despertador registrado notifique y vuelve a sondear |
| `Poll.Ready(Result.Ok(()))` | Resuelve a `Result.Ok(permit)` autorizando un `dispatch` |
| `Poll.Ready(Result.Err(error))` | Completa con `Result.Err(error)` |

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

- `Permit` y `PollReadyFuture` son `affine`; consumir `permit` en `dispatch` libera el préstamo `&mut S` para poder solicitar un nuevo permiso posteriormente.
- Sondear un `PollReadyFuture` después de que ya haya devuelto `Poll.Ready` entra en pánico.

## `Layer<Inner>`, `ServiceBuilder<S>` e `Identity` {#layer-servicebuilder-and-identity}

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

Reglas clave de composición:

- **`ServiceBuilder.layer` toma prestado `&L`**: pase `&layer` en lugar de mover `layer` por valor. Si una `Layer` personalizada devuelve un envoltorio que toma prestado `&self`, quien llama debe mantener esa capa viva durante todo el tiempo de vida del servicio construido. Las capas estándar producen envoltorios propios `'static`: las capas con estado (`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, además de `CircuitBreakerLayer` y `RetryLayer` en `core.net.proxy`) clonan manejadores internos `Shared<...>` (clonando `RetryLayer` su presupuesto opcional de reintentos cuando está configurado), mientras que `TimeoutLayer` copia su `Duration` y envuelve `inner` en `Shared.new(inner)` dentro de `wrap`.
- **Envoltura de dentro hacia fuera**: `.layer(&a).layer(&b)` envuelve `inner` primero con `a` y luego envuelve ese resultado con `b`, por lo que `b` se ejecuta primero en las solicitudes entrantes y `a` se ejecuta más cerca del manejador más interno.
- **`Identity.new()`**: deja pasar el servicio interno sin cambios, útil para pilas condicionales de middleware.

### Ejemplo de capa por préstamo {#borrowing-layer-example}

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

## Ejemplo completo de servidor: composición de middleware con `TimeoutLayer` {#worked-server-example-composing-middleware-with-timeoutlayer}

Este ejemplo envuelve un `Router` en `RateLimitLayer`, `TimeoutLayer` y
`LoadShedLayer`, y luego lo vincula con `WeftApp`:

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

    // Orden de entrada: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Plazos límite por solicitud (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)` y
`TimeoutLayer.new(duration)` envuelven cualquier `Handler` en `TimeoutHandler<H>`
(almacenando el manejador interno en `Shared<H>`).

- Cada solicitud recibe un plazo límite nuevo; las duraciones no positivas devuelven inmediatamente `WeftError.Timeout` antes de despachar. Las duraciones positivas se redondean hacia arriba al siguiente milisegundo entero cuando es necesario.
- Un manejador que devuelve `WeftError` (como `WeftError.BadRequest`) preserva su error mediante `IntoResponse.into_route_result`. Un error personalizado se renderiza mediante su implementación de `IntoResponse` (por ejemplo, manteniendo HTTP 422). Un plazo límite vencido devuelve `WeftError.Timeout` (HTTP 504).
- Bajo el intérprete, la capa de tiempo límite espera a que terminen la tarea de la solicitud y sus hijas; los puntos de suspensión observan la interrupción, mientras que el código bloqueante sin cesión de control puede prolongar la espera. El descenso nativo de la tarea genérica de tiempo límite no está disponible actualmente.

## Véase también {#see-also}

- [Manejador y extractores FromRequest](./handler)
- [Enrutador](./router)
- [Contrapresión y descarte de carga](./backpressure)
- [Modelo de errores](./error)
