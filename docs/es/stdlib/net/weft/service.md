---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: Sondea la disponibilidad de un servicio Weft, despacha una petición con un permiso y compone capas por préstamo.
locale: "es"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/es/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

Un `Service<Req, Resp>` maneja peticiones de tipo `Req` y devuelve `Result<Resp, Self.Error>`. Los implementadores proporcionan `poll_ready` y `call`. El código de aplicación puede usar `ready` y `Permit.dispatch` para esperar capacidad antes de cada llamada.

## Esperar disponibilidad y despachar {#wait-for-readiness-and-dispatch}

| Resultado de `poll_ready` | Qué hace `ready` |
| --- | --- |
| `Poll.Pending` | Espera al despertador (waker) y vuelve a sondear el servicio. |
| `Poll.Ready(Result.Ok(()))` | Devuelve un permiso para una petición. |
| `Poll.Ready(Result.Err(error))` | Devuelve ese error y completa el futuro. |

Un servicio que devuelve `Poll.Pending` organiza un despertar cuando otro sondeo pueda avanzar. Este ejemplo programa un reintento inmediato en su primer sondeo. Un servicio respaldado por cola puede retener el despertador hasta que haya espacio disponible.

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.Poll;
mount core.async.waker.Context;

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

`Permit` y `PollReadyFuture` son tipos `affine`, y `dispatch` consume su permiso. Termina de usar ese permiso antes de solicitar otro al mismo servicio. El compilador rechaza un segundo despacho a través de un permiso movido. Quienes llaman también deben preservar el acceso exclusivo entre expresiones `await` separadas. Volver a sondear un futuro de disponibilidad ya completado provoca un pánico.

## Envolver un servicio con una capa {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` toma posesión del valor interno. Su método `layer` toma `self` y un argumento de capa de tipo `&L`, donde `L: Layer<S>`. Invoca `layer.wrap(inner)` y devuelve un `ServiceBuilder<L.Wrapped>`. Cada llamada sucesiva envuelve el resultado anterior. `build()` devuelve el valor final.

Una capa puede devolver una referencia a su propio estado. Quien llama debe mantener viva esa capa mientras el resultado esté en uso.

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

`Identity.new()` proporciona una capa cuyo `wrap` devuelve el valor interno sin cambios.

## Establecer un plazo límite de petición {#set-a-request-deadline}

Usa `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)` o `TimeoutLayer.new(duration)` de `core.net.weft.timeout` con un `Handler`. Pasa la capa por referencia a `ServiceBuilder.layer` y llama a `build()` para obtener el `TimeoutHandler` (que envuelve el manejador interno en `Shared<H>`). Cada petición recibe un plazo límite nuevo. Un presupuesto no positivo devuelve `WeftError.Timeout` antes del despacho. Una duración positiva se redondea hacia arriba al siguiente milisegundo entero cuando es necesario.

Una respuesta exitosa del manejador conserva su estado y cuerpo. Un manejador que devuelva `WeftError.BadRequest` conserva su mensaje porque `IntoResponse.into_route_result` en `WeftError` preserva los errores del framework como `Result.Err`. Un error personalizado utiliza su implementación de `IntoResponse`, por lo que una respuesta con estado 422 conserva ese estado. Una petición expirada devuelve `WeftError.Timeout`, que se asigna a HTTP 504.

El intérprete espera a que finalicen la tarea de la petición y sus hijas. Los puntos de suspensión pueden interrumpir un manejador pendiente. El código bloqueante, o un manejador que capture la interrupción, puede prolongar la espera. La reducción nativa de la tarea de petición genérica no está disponible.

## Documentación relacionada {#related-documentation}

- Manejo de peticiones y extractores en Weft. [Manejador](./handler)
- Coincidencia y despacho de rutas. [Enrutador](./router)
