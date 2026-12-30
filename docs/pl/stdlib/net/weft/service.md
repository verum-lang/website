---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: "Odpytywanie usługi Weft o gotowość, rozsyłanie żądań z afinicznym pozwoleniem Permit, komponowanie zapożyczających warstw middleware oraz nakładanie limitów czasu dla każdego żądania."
status: partial
status_detail: "core-tests/net/weft/service przechodzi w interpreterze, obejmując ServiceBuilder, Identity, Layer.wrap oraz konstruowanie TimeoutLayer; generyczne rozsyłanie typów powiązanych w ServiceBuilder.layer oraz parytet natywnego AOT wymagają osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/pl/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` i `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` definiuje komponowalne protokoły przetwarzania żądań w
Weft (`Service<Req, Resp>` oraz `Layer<Inner>`), afiniczny token gotowości
(`Permit`) i płynny konstruktor middleware (`ServiceBuilder<S>`).
`core.net.weft.timeout` buduje egzekwowanie limitu czasu na żądanie
(`TimeoutLayer`) w oparciu o `Layer`.

## Szybki start {#quick-start}

Skonstruuj `Identity`, warstwę limitu czasu dla każdego żądania `TimeoutLayer` oraz `ServiceBuilder`:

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

## `Service<Req, Resp>` i afiniczny `Permit` {#service-and-affine-permit}

`Service<Req, Resp>` oddziela odpytywanie o przeciwciśnienie (`poll_ready`) od
wykonania żądania (`call`):

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

Kod aplikacji powinien pozyskiwać afiniczny `Permit<S, Req, Resp>` przez
`ready(&mut service).await?` zamiast ręcznego wywoływania `poll_ready` i `call`.
Reguły typów afinicznych gwarantują statycznie, że każde przyznanie gotowości
autoryzuje co najwyżej jedno wywołanie `permit.dispatch(req).await`.

| Wynik `poll_ready` | Zachowanie `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Zawiesza do powiadomienia przez zarejestrowany wybudzacz i ponownego odpytania |
| `Poll.Ready(Result.Ok(()))` | Rozwiązuje się do `Result.Ok(permit)` autoryzującego jedno `dispatch` |
| `Poll.Ready(Result.Err(error))` | Kończy się wartością `Result.Err(error)` |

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

- `Permit` i `PollReadyFuture` są `affine`; skonsumowanie `permit` w `dispatch`
  zwalnia pożyczenie `&mut S`, dzięki czemu później można poprosić o nowe
  pozwolenie.
- Odpytywanie `PollReadyFuture` po tym, jak zwróciło już `Poll.Ready`, wywołuje
  panikę.

## `Layer<Inner>`, `ServiceBuilder<S>` i `Identity` {#layer-servicebuilder-and-identity}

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

Kluczowe reguły kompozycji:

- **`ServiceBuilder.layer` zapożycza `&L`**: przekazuj `&layer` zamiast
  przenosić `layer` przez wartość. Jeśli niestandardowa `Layer` zwraca
  opakowanie zapożyczające `&self`, wywołujący musi utrzymywać tę warstwę przy
  życiu przez cały czas życia zbudowanej usługi. Standardowe warstwy tworzą
  posiadane opakowania `'static`: warstwy stanowe (`RateLimitLayer`,
  `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, a także `CircuitBreakerLayer` i
  `RetryLayer` w `core.net.proxy`) klonują wewnętrzne uchwyty `Shared<...>`
  (przy czym `RetryLayer` klonuje swój opcjonalny budżet ponowień, jeśli
  został skonfigurowany), natomiast `TimeoutLayer` kopiuje swój `Duration` i
  opakowuje `inner` w `Shared.new(inner)` wewnątrz `wrap`.
- **Opakowywanie od wewnątrz na zewnątrz**: `.layer(&a).layer(&b)` najpierw
  opakowuje `inner` warstwą `a`, a ten wynik warstwą `b`, więc dla przychodzących
  żądań `b` wykonuje się jako pierwsze, a `a` działa bliżej najbardziej
  wewnętrznej procedury obsługi.
- **`Identity.new()`**: przepuszcza wewnętrzną usługę bez zmian — przydatne dla
  warunkowych stosów middleware.

### Przykład warstwy zapożyczającej {#borrowing-layer-example}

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

## Pełny przykład serwera: komponowanie middleware z `TimeoutLayer` {#worked-server-example-composing-middleware-with-timeoutlayer}

Ten przykład opakowuje `Router` w `RateLimitLayer`, `TimeoutLayer` oraz
`LoadShedLayer`, a następnie wiąże go za pomocą `WeftApp`:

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

    // Kolejność dla żądań przychodzących: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Limity czasu na żądanie (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)` oraz
`TimeoutLayer.new(duration)` opakowują dowolny `Handler` w `TimeoutHandler<H>`
(przechowujący wewnętrzny handler w `Shared<H>`).

- Każde żądanie otrzymuje świeży termin; niedodatnie czasy trwania natychmiast
  zwracają `WeftError.Timeout` przed rozesłaniem. Dodatnie czasy trwania są w
  razie potrzeby zaokrąglane w górę do najbliższej pełnej milisekundy.
- Handler zwracający `WeftError` (taki jak `WeftError.BadRequest`) zachowuje
  swój błąd poprzez `IntoResponse.into_route_result`. Niestandardowy błąd
  renderuje się poprzez swoją implementację `IntoResponse` (na przykład
  zachowując HTTP 422). Przekroczony termin zwraca `WeftError.Timeout` (HTTP 504).
- W interpreterze warstwa limitu czasu czeka na zakończenie zadania żądania i
  jego dzieci; punkty zawieszenia obserwują przerwanie, podczas gdy
  nieustępujący kod blokujący może wydłużyć oczekiwanie. Natywne obniżanie
  generycznego zadania limitu czasu jest obecnie niedostępne.

## Zobacz także {#see-also}

- [Handler i ekstraktory FromRequest](./handler)
- [Router](./router)
- [Przeciwciśnienie i zrzucanie obciążenia](./backpressure)
- [Model błędów](./error)
