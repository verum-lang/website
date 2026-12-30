---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: "Einen Weft-Service auf Bereitschaft abfragen, Anfragen mit einem affinen Permit absenden, ausleihende Middleware-Layer zusammensetzen und anfragebezogene Timeouts anwenden."
status: partial
status_detail: "core-tests/net/weft/service besteht unter dem Interpreter und deckt ServiceBuilder, Identity, Layer.wrap sowie die Konstruktion von TimeoutLayer ab; generisches Associated-Type-Dispatching von ServiceBuilder.layer und native AOT-Parität erfordern eine gesonderte Validierung."
locale: "de"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/de/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` & `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` definiert Wefts komponierbare Protokolle zur
Anfrageverarbeitung (`Service<Req, Resp>` und `Layer<Inner>`), das affine
Bereitschafts-Token (`Permit`) sowie den Fluent-Middleware-Composer
(`ServiceBuilder<S>`). `core.net.weft.timeout` baut auf `Layer` eine
anfragebezogene Fristdurchsetzung (`TimeoutLayer`) auf.

## Schnellstart {#quick-start}

Konstruieren Sie `Identity`, ein anfragebezogenes `TimeoutLayer` und einen `ServiceBuilder`:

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

## `Service<Req, Resp>` und affines `Permit` {#service-and-affine-permit}

`Service<Req, Resp>` trennt Backpressure-Abfrage (`poll_ready`) von der
Anfrageausführung (`call`):

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

Anwendungscode sollte ein affines `Permit<S, Req, Resp>` über
`ready(&mut service).await?` beziehen, statt `poll_ready` und `call` manuell
aufzurufen. Die affinen Typisierungsregeln garantieren statisch, dass jede
Bereitschaftserteilung höchstens ein `permit.dispatch(req).await` autorisiert.

| Ergebnis von `poll_ready` | Verhalten von `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Unterbricht, bis der registrierte Waker benachrichtigt, und fragt erneut ab |
| `Poll.Ready(Result.Ok(()))` | Löst zu `Result.Ok(permit)` auf und autorisiert ein `dispatch` |
| `Poll.Ready(Result.Err(error))` | Schließt mit `Result.Err(error)` ab |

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

- `Permit` und `PollReadyFuture` sind `affine`; das Verbrauchen von `permit` in `dispatch` gibt die `&mut S`-Ausleihe frei, sodass danach ein frisches Permit angefordert werden kann.
- Das Abfragen eines `PollReadyFuture`, nachdem es bereits `Poll.Ready` zurückgegeben hat, löst eine Panic aus.

## `Layer<Inner>`, `ServiceBuilder<S>` und `Identity` {#layer-servicebuilder-and-identity}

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

Zentrale Kompositionsregeln:

- **`ServiceBuilder.layer` leiht `&L` aus**: Übergeben Sie `&layer`, statt `layer` per Wert zu verschieben. Wenn ein eigener `Layer` einen Wrapper zurückgibt, der `&self` ausleiht, muss der Aufrufer diesen Layer für die Lebensdauer des gebauten Service am Leben halten. Standard-Layer erzeugen besessene `'static`-Wrapper: zustandsbehaftete Layer (`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer` sowie `CircuitBreakerLayer` und `RetryLayer` in `core.net.proxy`) klonen interne `Shared<...>`-Handles (wobei `RetryLayer` bei Konfiguration sein optionales Retry-Budget klont), während `TimeoutLayer` seine `Duration` kopiert und `inner` innerhalb von `wrap` in `Shared.new(inner)` einbettet.
- **Umschließen von innen nach außen**: `.layer(&a).layer(&b)` umschließt `inner` zuerst mit `a` und dieses Ergebnis mit `b`, sodass `b` bei eingehenden Anfragen zuerst ausgeführt wird und `a` näher am innersten Handler läuft.
- **`Identity.new()`**: reicht den inneren Service unverändert durch, nützlich für bedingte Middleware-Stacks.

### Beispiel eines ausleihenden Layers {#borrowing-layer-example}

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

## Ausgearbeitetes Serverbeispiel: Middleware mit `TimeoutLayer` zusammensetzen {#worked-server-example-composing-middleware-with-timeoutlayer}

Dieses Beispiel umschließt einen `Router` mit `RateLimitLayer`,
`TimeoutLayer` und `LoadShedLayer` und bindet ihn anschließend mit `WeftApp`:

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

    // Eingangsreihenfolge: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Anfragebezogene Fristen (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)` und
`TimeoutLayer.new(duration)` umschließen jeden `Handler` in `TimeoutHandler<H>`
(wobei der innere Handler in `Shared<H>` gespeichert wird).

- Jede Anfrage erhält eine frische Frist; nicht-positive Dauern liefern vor dem Dispatch sofort `WeftError.Timeout`. Positive Dauern werden bei Bedarf auf die nächste volle Millisekunde aufgerundet.
- Ein Handler, der `WeftError` zurückgibt (etwa `WeftError.BadRequest`), bewahrt seinen Fehler über `IntoResponse.into_route_result`. Ein eigener Fehler wird über seine `IntoResponse`-Implementierung gerendert (z. B. Beibehaltung von HTTP 422). Eine abgelaufene Frist liefert `WeftError.Timeout` (HTTP 504).
- Unter dem Interpreter wartet der Timeout-Layer darauf, dass der Anfrage-Task und seine Kinder enden; Unterbrechungspunkte beachten den Abbruch, während nicht-unterbrechender blockierender Code das Warten verlängern kann. Native Absenkung des generischen Timeout-Tasks ist derzeit nicht verfügbar.

## Siehe auch {#see-also}

- [Handler & FromRequest-Extraktoren](./handler)
- [Router](./router)
- [Backpressure & Load Shedding](./backpressure)
- [Fehlermodell](./error)
