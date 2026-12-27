---
title: Servidor HTTP
description: Construa um servidor HTTP tipado com roteamento Weft, injeção de dependência por contexto, extração de JSON, encerramento gracioso, contrapressão, middleware e TLS.
locale: "pt-br"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/pt-br/docs/cookbook/http-server"
---

# Servidor HTTP {#http-server}

Construa um servidor HTTP tipado com Weft (`core.net.weft`): roteamento em
árvore radix, dependências injetadas por contexto, extração e respostas JSON,
encerramento gracioso, contrapressão, camadas de middleware compostas e
terminação TLS. Consulte [`stdlib/net`](/pt-br/docs/stdlib/net) e
[`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview).

:::caution{title="Cobertura de backend"}

A flag atômica compartilhada de drenagem é coberta por verificações do interpretador e de receptor
nativo. Isso não comprova todo o ciclo de vida do servidor. Tratamento de requisições,
timeouts, cancelamento e limpeza de recursos precisam de verificações por meio do backend
selecionado; a limpeza nativa de guardas continua incompleta. Consulte
[Listener](/pt-br/docs/stdlib/net/weft/listener) e
[cobertura de backend assíncrono](/pt-br/docs/stdlib/async).

:::

## Início rápido {#quick-start}

Teste uma função manipuladora HTTP pura diretamente sobre `core.net.http.{Request, Response, StatusCode}`
sem vincular uma porta TCP ativa:

```verum
mount core.net.http.{Method, Request, Response, StatusCode};

fn health_handler(req: Request) -> Response {
    let (_, url, _, _, _) = req.into_parts();
    if url == "/health" {
        Response.new(StatusCode.ok())
    } else {
        Response.new(StatusCode.not_found())
    }
}

fn main() {
    let ok_resp = health_handler(Request.new(Method.Get, "/health"));
    assert_eq(ok_resp.status_code(), StatusCode.ok());
    assert(ok_resp.status_code().is_success());

    let miss_resp = health_handler(Request.new(Method.Get, "/missing"));
    assert_eq(miss_resp.status_code(), StatusCode.not_found());
    assert(miss_resp.status_code().is_client_error());
    print(f"http-server ok: {ok_resp.status_code().code()} / {miss_resp.status_code().code()}");
}
```

## Exemplo mínimo funcional {#minimum-working-example}

`Router` e `WeftApp` do Weft gerenciam o laço de conexão HTTP/1.1, a análise de
requisições, os prazos de cabeçalho/corpo e os limites de concorrência. Os
manipuladores implementam `Handler` (ou encapsulam uma closure com
`ClosureHandler.new`), recebem um `WeftRequest` e retornam
`Result<Response, WeftError>`:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.router.{Router};

type PingHandler is {};

implement Handler for PingHandler {
    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong\n"))
    }
}

async fn serve() -> Result<(), Text> {
    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("OK\n"))))
        .get("/ping", PingHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let server = WeftApp.new(router)
        .with_max_connections(1_000)
        .bind("0.0.0.0:8080")?;

    server.serve().await
}
```

Quando precisar de um laço de aceitação TCP bruto personalizado em vez de `WeftApp`, observe que
`TcpListener.bind` é **síncrono** (`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`), enquanto `listener.accept_async().await` é assíncrono:

```verum
mount core.context.standard.{Logger};
mount core.io.{IoError};
mount core.net.addr.{SocketAddr};
mount core.net.tcp.{TcpListener, TcpStream};

async fn raw_accept_loop() -> Result<(), IoError> using [Logger] {
    let listener = TcpListener.bind("0.0.0.0:8080")?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle_raw_connection(stream, peer);
        }
    }
    Result.Ok(())
}
```

A `nursery` envolve o laço de aceitação para que toda tarefa de conexão iniciada
seja concluída antes do retorno de `raw_accept_loop`. Consulte
[cookbook/nursery](/pt-br/docs/cookbook/nursery).

## Roteamento {#routing}

Use `core.net.weft.router.Router` para caminhos estáticos, parâmetros de caminho
tipados (`:id`), curingas finais (`*rest`), sub-roteadores aninhados (`.nest`) e
fallbacks (`.fallback`). `WeftRequest` expõe campos públicos (`method`,
`path`, `raw_query`, `headers`, `body`, `path_params`, `peer_addr`) e
acessadores (`path_param`, `path_param_int`, `query_param`, `header`,
`body_bytes`, `body_text`):

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_json, resp_text};

async fn route(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    match (req.method, req.path.as_str()) {
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        (Method.Get, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

Ao usar `Router.get("/users/:id", handler)`, o roteador preenche
`req.path_params` automaticamente, permitindo que os manipuladores leiam o inteiro
analisado diretamente via `req.path_param_int(&"id")` ou `core.net.weft.handler.path_int(&mut req, &"id")`.

## Respostas JSON com literais marcados {#json-responses-with-tagged-literals}

O contexto padrão `Database` expõe uma superfície SQL mínima (`query`,
`execute`, `begin`, `commit`, `rollback`, `is_connected`). `Database.query`
retorna `Result<QueryResult, Text>`, cujas linhas ficam em `result.rows`:

```verum
mount core.context.standard.{Database, QueryResult, QueryRow};

fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let result: QueryResult = Database.query(
        "SELECT id, name, email FROM users WHERE id = $1",
        [f"{id}"],
    )?;
    Result.Ok(result.rows.first().map(User.from_row))
}
```

```verum
mount core.context.standard.{Database};
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{WeftError};

async fn handle_get_user(id: Int) -> Result<Response, WeftError>
    using [Database]
{
    let maybe_user = find_user(id).map_err(|msg| WeftError.Internal(msg))?;
    match maybe_user {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""` interpola `${...}` com emenda segura contra injeção — o
validador JSON distingue posições de valor de posições de chave. Consulte
[language/tagged-literals](/pt-br/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Análise de requisições {#request-parsing}

### Parâmetros de consulta {#query-parameters}

`WeftRequest.query_param(&name)` retorna `Maybe<Text>` com decodificação percentual
aplicada. Como `Text.parse_int()` retorna `Result<Int, ParseError>`, converta-o
para `Maybe<Int>` com `.ok()` dentro de `.and_then(...)`:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### Corpo JSON {#json-body}

Um `WeftRequest` mantém seu corpo em buffer diretamente (`req.body_bytes()` /
`req.body_text()`). Você pode analisar os bytes brutos para um `JsonValue` com
`core.encoding.json.decode_bytes` após impor um limite de tamanho, ou usar o
extrator `Json<T>` de cinco etapas do Weft (`core.net.weft.json_extractor.extract_json`),
que verifica `Content-Type` (`415`), tamanho do corpo (`413`), validade UTF-8 (`400`),
sintaxe JSON (`400`) e `JsonDeserialize<T>` / refinamentos (`422`):

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_bad_request, resp_json};

async fn handle_create_user(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    let body = req.body_bytes();
    if body.len() > 64 * 1024 {
        return Result.Ok(resp_bad_request());
    }
    let doc = json.decode_bytes(body)
        .map_err(|e| WeftError.BadRequest(f"{e}"))?;
    let payload = CreateUserRequest.from_json(&doc)
        .map_err(|msg| WeftError.BadRequest(msg))?;
    let user = create_user(&payload)
        .map_err(|msg| WeftError.Internal(msg))?;
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
```

Ao usar o extrator tipado do Weft, implemente `JsonDeserialize<T>` para o tipo da
sua carga útil e chame `extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))` — qualquer `JsonExtractError` é convertido diretamente em uma resposta HTTP via `.into_response()`.

:::note{title="Construtores de resposta e auxiliares de cabeçalho"}

`core.net.http.Response` expõe campos privados por meio de acessadores
(`status_code()`, `http_version()`, `headers()`, `body_bytes()`, `body_text()`,
`into_body()`) e construtores encadeáveis: `Response.new(StatusCode.ok())`,
`.status(code)`, `.header(name, value)`, `.with_headers(headers)` e
`.body(bytes)`.

Os construtores nomeados de `StatusCode` são `ok()`, `created()`, `no_content()`,
`bad_request()`, `unauthorized()`, `forbidden()`, `not_found()` e
`internal_server_error()`; códigos arbitrários usam `StatusCode.new(code)`.

Para respostas concisas, `core.net.weft.response_ext` exporta funções livres:
`resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_with_header`,
`resp_with_body_text` e `resp_with_body_bytes`. `resp_json(body: Text)`
define `content-type: application/json` e `content-length` para uma string JSON já
serializada (por exemplo, de `json.stringify(&value)` ou de um literal `json#"""..."""`).

:::

### Leitura de cabeçalhos {#header-reading}

`Headers.get(&self, name: &Text)` realiza busca sem distinção entre maiúsculas e minúsculas e recebe
`&Text`. Use `req.header(&name)` ou `req.headers.get(&name)`:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.handler.{WeftRequest};

fn extract_bearer_token(req: &WeftRequest) -> Result<Text, Response> {
    let _ua = req.headers.get(&"user-agent").unwrap_or(&"unknown");
    let raw = match req.headers.get(&"authorization") {
        Maybe.Some(h) => h,
        Maybe.None => return Result.Err(Response.new(StatusCode.unauthorized())),
    };
    match raw.strip_prefix(&"Bearer ") {
        Maybe.Some(token) => Result.Ok(token),
        Maybe.None => Result.Err(Response.new(StatusCode.unauthorized())),
    }
}
```

## Encerramento gracioso {#graceful-shutdown}

No Linux e no macOS, um servidor pode aguardar `SIGINT` ou `SIGTERM` enquanto seu
laço de aceitação é executado. Escolha esses dois sinais explicitamente se `SIGHUP`
dever continuar significando "recarregar configuração":

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Execute `server_stop_signal()` em paralelo com o laço de aceitação. Para o `Server<H>` do Weft,
chame `server.begin_drain()` para parar de aceitar conexões e marcar `Connection: close`
nas conexões keep-alive, ou `server.shutdown()` para drenar e cancelar o
`CancellationToken` compartilhado. Para laços TCP personalizados, combine `core.net.shutdown.GracefulShutdown`
(`shutdown.initiate()`, guardas por conexão `shutdown.track()` e
`shutdown.wait_drained(timeout).await`) com o futuro do sinal. Consulte a
[referência de assinatura de sinais](../stdlib/signal.md).

## Contrapressão {#backpressure}

No Weft, `ListenerConfig` impõe tanto um limite global de concorrência
(`with_max_connections`, padrão `10_000`) quanto um limite por IP de par
(`with_per_ip_max`, padrão `100`), enquanto `ConcurrencyLimitLayer`
(`core.net.weft.backpressure`) limita chamadas de manipuladores em voo com descarte
fail-fast `503 Service Unavailable`.

Em um laço de aceitação assíncrono personalizado, use `core.async.semaphore.AsyncSemaphore`
(a contraparte assíncrona do bloqueante `core.sync.semaphore.Semaphore`).
`AsyncSemaphore.acquire().await` retorna `Result<SemaphorePermit, SemaphoreError>`:

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.net.tcp.{TcpListener};

async fn bounded_accept(listener: &TcpListener) -> Result<(), Text> {
    let sem = AsyncSemaphore.new(1_000);

    nursery {
        loop {
            let (stream, peer) = listener.accept_async().await.map_err(|e| f"{e}")?;
            let permit = sem.acquire().await.map_err(|e| f"{e}")?;
            spawn {
                let _permit = permit;
                let _ = handle_raw_connection(stream, peer).await;
            };
        }
    }
    Result.Ok(())
}
```

Com 1.000 permissões, a conexão 1.001 aguarda na fila de escuta TCP até que uma
tarefa ativa termine e libere seu `SemaphorePermit`.

## Middleware {#middleware}

O Weft expressa middleware como transformadores `Layer<Inner>` componíveis encadeados
com `ServiceBuilder` (`core.net.weft.service`). Cada `Layer` envolve um
`Handler` interno e retorna um novo `Handler`:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};

type BearerAuthLayer is {};

public type BearerAuthHandler<H> is {
    inner: H,
};

implement<H: Handler<Error = WeftError>> Layer<H> for BearerAuthLayer {
    type Wrapped = BearerAuthHandler<H>;

    fn wrap(&self, inner: H) -> BearerAuthHandler<H> {
        BearerAuthHandler { inner: inner }
    }
}

implement<H: Handler<Error = WeftError>> Handler for BearerAuthHandler<H> {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        match req.headers.get(&"authorization") {
            Maybe.Some(h) if validate_token(h) => self.inner.handle(req).await,
            _ => Result.Ok(Response.new(StatusCode.unauthorized())),
        }
    }
}

async fn serve_with_middleware(router: Router) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let app = ServiceBuilder.new(router)
        .layer(&BearerAuthLayer {})
        .layer(&TimeoutLayer.secs(30))
        .layer(&ConcurrencyLimitLayer.new(1_000))
        .layer(&RateLimitLayer.new(5_000, 500))
        .layer(&TracingLayer.named("users-api"))
        .layer(&metrics_layer)
        .build();

    WeftApp.new(app).bind("0.0.0.0:8080")?.serve().await
}
```

Para cadeias de middleware no estilo de continuação, `core.net.weft.handler` também define
o protocolo `Middleware` (`async fn call(&self, req: WeftRequest, next: Next) -> Response`)
e a continuação afim `Next` (`Next.new(...)`, `Next.from_handler(handler)`,
`next.call(req).await`). Ao registrar respostas dentro de um middleware personalizado, leia
o código de status via `resp.status_code().code()`.

## TLS {#tls}

Configure o TLS do servidor com `TlsConfig.server()` (`core.net.tls`), carregando
credenciais PEM com `core.io.file.read_to_string_async` (ou o síncrono
`core.io.file.read_to_string` / `core.io.fs.read_to_string`) e analisando-as
com `Certificate.from_pem` e `PrivateKey.from_pem`:

```verum
mount core.io.file.{read_to_string_async};
mount core.net.tls.{TlsAcceptor, TlsConfig, TlsVersion};
mount core.security.x509.credential.{Certificate, PrivateKey};

async fn build_tls_acceptor() -> Result<(TlsConfig, TlsAcceptor), Text> {
    let cert_pem = read_to_string_async(&"/etc/tls/cert.pem").await.map_err(|e| f"{e}")?;
    let key_pem  = read_to_string_async(&"/etc/tls/key.pem").await.map_err(|e| f"{e}")?;

    let cert = Certificate.from_pem(&cert_pem).map_err(|e| f"{e}")?;
    let key  = PrivateKey.from_pem(&key_pem).map_err(|e| f"{e}")?;

    let tls_config = TlsConfig.server()
        .with_identity(cert, key)
        .with_min_version(TlsVersion.Tls12)
        .with_alpn(["h2", "http/1.1"]);

    let acceptor = TlsAcceptor.from_config(tls_config.clone());
    Result.Ok((tls_config, acceptor))
}
```

Passe `tls_config` diretamente para `server.serve_tls(tls_config).await?` do Weft para
servir HTTPS sobre o ouvinte padrão do Weft, ou chame
`acceptor.accept(stream).await?` em um laço de aceitação personalizado para obter um
`TlsStream`.

## Testes {#tests}

Construa valores `WeftRequest` diretamente nos testes, injete contextos simulados com
`provide` e inspecione as respostas por meio de seus acessadores públicos
(`status_code().code()` e `body_bytes()`):

```verum
mount core.collections.list.{List};
mount core.context.standard.{Database, Logger};
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = WeftRequest.new(Method.Get, "/health", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 200);
        assert_eq(resp.body_bytes(), "OK\n".as_bytes());
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = WeftRequest.new(Method.Get, "/users/999", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 404);
    }
}
```

## Lista de verificação para produção {#production-checklist}

| Preocupação | O que fazer |
| --- | --- |
| **Contrapressão** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, ou `AsyncSemaphore.new(max)` em laços personalizados. |
| **Limites de leitura** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)`, ou verificações explícitas de `req.body_bytes().len()`. |
| **Timeouts** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer` e `core.async.timeout(...)` em torno de E/S upstream. |
| **Encerramento gracioso** | Capture `Signal.Int` / `Signal.Term` → `server.shutdown()` (ou `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` ou `TlsAcceptor.from_config(...)`. |
| **Métricas** | Envolva o roteador com `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`) ou registre `Metrics.histogram(...)` / `Metrics.increment(...)` personalizados. |
| **Rastreamento e logs** | `TracingLayer.named("...")` para propagação de `traceparent` W3C e `Logger.info(f"...")` para logs estruturados. |
| **Autenticação** | `Layer<H>` personalizado ou `SpiffeAuthLayer` antes do roteamento. |
| **Limitação de taxa** | `RateLimitLayer` (`core.net.weft.backpressure`) ou `KeyedRateLimiter` em [cookbook/resilience](/pt-br/docs/cookbook/resilience). |

## Veja também {#see-also}

- **[`stdlib/net`](/pt-br/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` e camadas integradas.
- **[Servidor HTTP/3](/pt-br/docs/cookbook/h3-server)** — servindo aplicações Weft sobre QUIC e HTTP/3.
- **[Nursery](/pt-br/docs/cookbook/nursery)** — encerramento estruturado.
- **[Resiliência](/pt-br/docs/cookbook/resilience)** — retentativa, circuit breaker, limitador de taxa por chave.
- **[TCP](/pt-br/docs/cookbook/tcp)** — a camada de socket subjacente.
- **[Literais Marcados](/pt-br/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[Cliente HTTP](/pt-br/docs/cookbook/http-client)** — a contraparte.
- **[tutorials/http-service](/pt-br/docs/tutorials/http-service)** — uma construção passo a passo de um serviço real.
