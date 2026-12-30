---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Esegue il polling di un servizio Weft per verificarne la disponibilità, invia richieste con un Permit affine, compone layer middleware che prendono riferimenti in prestito e applica timeout per singola richiesta."
status: partial
status_detail: "core-tests/net/weft/service passa sotto l'interprete coprendo ServiceBuilder, Identity, Layer.wrap e la costruzione di TimeoutLayer; il dispatch generico sui tipi associati in ServiceBuilder.layer e la parità AOT nativa richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/it/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` e `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` definisce i protocolli componibili di elaborazione delle richieste di Weft (`Service<Req, Resp>` e `Layer<Inner>`), il token affine di disponibilità (`Permit`) e il compositore fluente di middleware (`ServiceBuilder<S>`). `core.net.weft.timeout` costruisce l'imposizione delle scadenze per singola richiesta (`TimeoutLayer`) sopra `Layer`.

## Avvio rapido {#quick-start}

Costruire `Identity`, un `TimeoutLayer` per singola richiesta e un `ServiceBuilder`:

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

## `Service<Req, Resp>` e `Permit` affine {#service-and-affine-permit}

`Service<Req, Resp>` separa il polling della contropressione (`poll_ready`) dall'esecuzione della richiesta (`call`):

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

Il codice applicativo dovrebbe ottenere un `Permit<S, Req, Resp>` affine tramite `ready(&mut service).await?` invece di chiamare manualmente `poll_ready` e `call`. Le regole dei tipi affini garantiscono staticamente che ciascuna concessione di disponibilità autorizzi al più una singola `permit.dispatch(req).await`.

| Risultato di `poll_ready` | Comportamento di `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Sospende finché il waker registrato non notifica ed esegue nuovamente il polling |
| `Poll.Ready(Result.Ok(()))` | Si risolve in `Result.Ok(permit)` autorizzando un `dispatch` |
| `Poll.Ready(Result.Err(error))` | Si completa con `Result.Err(error)` |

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

- `Permit` e `PollReadyFuture` sono `affine`; consumare `permit` in `dispatch` rilascia il prestito `&mut S` affinché in seguito possa essere richiesto un nuovo permesso.
- Eseguire il polling di un `PollReadyFuture` dopo che ha già restituito `Poll.Ready` provoca un panic.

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

Regole principali di composizione:

- **`ServiceBuilder.layer` prende in prestito `&L`**: passa `&layer` invece di spostare `layer` per valore. Se un `Layer` personalizzato restituisce un wrapper che prende in prestito `&self`, il chiamante deve mantenere vivo quel layer per tutta la durata del servizio costruito. I layer standard producono wrapper posseduti `'static`: i layer stateful (`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, oltre a `CircuitBreakerLayer` e `RetryLayer` in `core.net.proxy`) clonano handle interni `Shared<...>` (con `RetryLayer` che clona il proprio budget di retry opzionale quando configurato), mentre `TimeoutLayer` copia la propria `Duration` e avvolge `inner` in `Shared.new(inner)` dentro `wrap`.
- **Avvolgimento dall'interno verso l'esterno**: `.layer(&a).layer(&b)` avvolge prima `inner` con `a` e poi avvolge quel risultato con `b`, così `b` viene eseguito per primo sulle richieste in ingresso e `a` gira più vicino all'handler più interno.
- **`Identity.new()`**: lascia passare invariato il servizio interno, utile per stack di middleware condizionali.

### Esempio di layer con prestito {#borrowing-layer-example}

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

## Esempio completo di server: composizione di middleware con `TimeoutLayer` {#worked-server-example-composing-middleware-with-timeoutlayer}

Questo esempio avvolge un `Router` in `RateLimitLayer`, `TimeoutLayer` e `LoadShedLayer`, quindi lo associa a `WeftApp`:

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

    // Ordine in ingresso: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Scadenze per singola richiesta (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)` e `TimeoutLayer.new(duration)` avvolgono qualsiasi `Handler` in `TimeoutHandler<H>` (memorizzando l'handler interno in `Shared<H>`).

- Ciascuna richiesta riceve una scadenza nuova; durate non positive restituiscono immediatamente `WeftError.Timeout` prima del dispatch. Durate positive vengono arrotondate per eccesso al millisecondo intero successivo quando necessario.
- Un handler che restituisce `WeftError` (come `WeftError.BadRequest`) preserva il proprio errore tramite `IntoResponse.into_route_result`. Un errore personalizzato viene renderizzato tramite la propria implementazione `IntoResponse` (ad esempio mantenendo HTTP 422). Una scadenza trascorsa restituisce `WeftError.Timeout` (HTTP 504).
- Sotto l'interprete, il layer di timeout attende il completamento del task della richiesta e dei suoi figli; i punti di sospensione osservano l'interruzione, mentre il codice bloccante che non cede il controllo può prolungare l'attesa. L'abbassamento nativo del task generico di timeout non è attualmente disponibile.

## Vedi anche {#see-also}

- [Handler ed estrattori FromRequest](./handler)
- [Router](./router)
- [Contropressione e load shedding](./backpressure)
- [Modello degli errori](./error)
