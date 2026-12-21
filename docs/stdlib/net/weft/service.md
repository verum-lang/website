---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: Poll a Weft service for readiness, dispatch a request with a permit, and compose borrowing layers.
---

# `core.net.weft.service`

A `Service<Req, Resp>` handles requests of type `Req` and returns `Result<Resp, Self.Error>`. Implementers supply `poll_ready` and `call`. Application code can use `ready` and `Permit.dispatch` to wait for capacity before each call.

## Wait for readiness and dispatch

| Result from `poll_ready` | What `ready` does |
| --- | --- |
| `Poll.Pending` | Waits for the waker and polls the service again. |
| `Poll.Ready(Result.Ok(()))` | Returns a permit for one request. |
| `Poll.Ready(Result.Err(error))` | Returns that error and completes the future. |

A service that returns `Poll.Pending` arranges a wake when another poll can make progress. This example schedules an immediate retry on its first poll. A queue-backed service can retain the waker until space becomes available.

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

`Permit` and `PollReadyFuture` are `affine` types, and `dispatch` consumes its permit. Finish using that permit before requesting another one from the same service. The compiler rejects a second dispatch through a moved permit. Callers must also preserve exclusive access across separate `await` expressions. Polling a completed readiness future again panics.

## Wrap a service with a layer

`ServiceBuilder.new(inner)` takes ownership of the inner value. Its `layer` method takes `self` and a layer argument of type `&L`, where `L: Layer<S>`. It calls `layer.wrap(inner)` and returns a `ServiceBuilder<L.Wrapped>`. Each successive call wraps the preceding result. `build()` returns the final value.

A layer can return a reference to its own state. The caller must keep that layer alive for as long as the result is in use.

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

`Identity.new()` supplies a layer whose `wrap` returns the inner value unchanged.

## Set a request deadline

Use `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)`, or `TimeoutLayer.new(duration)` from `core.net.weft.timeout` with a `Handler`. Pass the layer by reference to `ServiceBuilder.layer` and call `build()` to obtain the `TimeoutHandler` (which wraps the inner handler in `Shared<H>`). Each request gets a fresh deadline. A nonpositive budget returns `WeftError.Timeout` before dispatch. A positive duration rounds up to the next whole millisecond when necessary.

A successful handler response keeps its status and body. A handler that returns `WeftError.BadRequest` keeps its message because `WeftError`'s `IntoResponse.into_route_result` preserves framework errors as `Result.Err`. A custom error uses its `IntoResponse` implementation, so a response with status 422 keeps that status. An expired request returns `WeftError.Timeout`, which maps to HTTP 504.

The interpreter waits for the request task and its children to finish. Suspension points can interrupt a pending handler. Blocking code, or a handler that catches interruption, can extend the wait. Native lowering of the generic request task is unavailable.

## Related documentation

- Weft request handling and extractors. [Handler](./handler)
- Route matching and dispatch. [Router](./router)
