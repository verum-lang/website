---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: "Consulte a prontidão de um serviço Weft, despache requisições com um Permit afim, componha camadas de middleware com empréstimo e aplique timeouts por requisição."
status: partial
status_detail: "core-tests/net/weft/service passa no interpretador cobrindo ServiceBuilder, Identity, Layer.wrap e construção de TimeoutLayer; o despacho genérico de tipos associados em ServiceBuilder.layer e a paridade AOT nativa exigem validação separada."
locale: "pt-br"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/pt-br/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` e `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` define os protocolos componíveis de processamento de
requisições do Weft (`Service<Req, Resp>` e `Layer<Inner>`), o token afim de
prontidão (`Permit`) e o compositor fluente de middleware (`ServiceBuilder<S>`).
`core.net.weft.timeout` constrói a aplicação de prazo por requisição
(`TimeoutLayer`) sobre `Layer`.

## Início rápido {#quick-start}

Construa `Identity`, uma `TimeoutLayer` por requisição e um `ServiceBuilder`:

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

## `Service<Req, Resp>` e `Permit` afim {#service-and-affine-permit}

`Service<Req, Resp>` separa a sondagem de contrapressão (`poll_ready`) da
execução da requisição (`call`):

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

O código da aplicação deve obter um `Permit<S, Req, Resp>` afim via
`ready(&mut service).await?` em vez de chamar `poll_ready` e `call`
manualmente. As regras de tipos afins garantem estaticamente que cada concessão
de prontidão autoriza no máximo um `permit.dispatch(req).await`.

| Resultado de `poll_ready` | Comportamento de `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Suspende até o waker registrado notificar e sonda novamente |
| `Poll.Ready(Result.Ok(()))` | Resolve para `Result.Ok(permit)` autorizando um `dispatch` |
| `Poll.Ready(Result.Err(error))` | Conclui com `Result.Err(error)` |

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

- `Permit` e `PollReadyFuture` são `affine`; consumir `permit` em `dispatch` libera o empréstimo `&mut S` para que um novo permit possa ser solicitado em seguida.
- Sondar um `PollReadyFuture` depois de ele já ter retornado `Poll.Ready` entra em pânico.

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

Principais regras de composição:

- **`ServiceBuilder.layer` toma emprestado `&L`**: passe `&layer` em vez de mover `layer` por valor. Se uma `Layer` personalizada retornar um invólucro que toma emprestado `&self`, o chamador deve manter essa camada viva pelo tempo de vida do serviço construído. Camadas padrão produzem invólucros próprios `'static`: camadas com estado (`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, além de `CircuitBreakerLayer` e `RetryLayer` em `core.net.proxy`) clonam handles internos `Shared<...>` (com `RetryLayer` clonando seu orçamento de retentativas opcional quando configurado), enquanto `TimeoutLayer` copia sua `Duration` e envolve `inner` em `Shared.new(inner)` dentro de `wrap`.
- **Envolvimento de dentro para fora**: `.layer(&a).layer(&b)` envolve `inner` com `a` primeiro e envolve esse resultado com `b`, de modo que `b` executa primeiro nas requisições de entrada e `a` executa mais próximo do handler mais interno.
- **`Identity.new()`**: repassa o serviço interno inalterado, útil para pilhas condicionais de middleware.

### Exemplo de camada com empréstimo {#borrowing-layer-example}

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

## Exemplo completo de servidor: compondo middleware com `TimeoutLayer` {#worked-server-example-composing-middleware-with-timeoutlayer}

Este exemplo envolve um `Router` em `RateLimitLayer`, `TimeoutLayer` e
`LoadShedLayer` e, em seguida, vincula-o com `WeftApp`:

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

    // Ordem de entrada: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Prazos por requisição (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)` e
`TimeoutLayer.new(duration)` envolvem qualquer `Handler` em `TimeoutHandler<H>`
(armazenando o handler interno em `Shared<H>`).

- Cada requisição recebe um novo prazo; durações não positivas retornam imediatamente `WeftError.Timeout` antes do despacho. Durações positivas são arredondadas para cima até o próximo milissegundo inteiro quando necessário.
- Um handler que retorna `WeftError` (como `WeftError.BadRequest`) preserva seu erro por meio de `IntoResponse.into_route_result`. Um erro personalizado é renderizado por meio de sua implementação de `IntoResponse` (por exemplo, mantendo HTTP 422). Um prazo expirado retorna `WeftError.Timeout` (HTTP 504).
- No interpretador, a camada de timeout aguarda a tarefa da requisição e seus filhos terminarem; pontos de suspensão observam a interrupção, enquanto código bloqueante que não cede pode estender a espera. O lowering nativo da tarefa genérica de timeout não está disponível atualmente.

## Veja também {#see-also}

- [Handler e extratores FromRequest](./handler)
- [Router](./router)
- [Contrapressão e descarte de carga](./backpressure)
- [Modelo de erros](./error)
