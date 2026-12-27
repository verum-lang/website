---
title: Server HTTP
description: Costruisci un server HTTP tipizzato con routing Weft, dependency injection tramite context, estrazione JSON, arresto controllato, backpressure, middleware e TLS.
locale: "it"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/it/docs/cookbook/http-server"
---

# Server HTTP {#http-server}

Costruisci un server HTTP tipizzato con Weft (`core.net.weft`): routing a radix
tree, dipendenze iniettate tramite `context`, estrazione e risposte JSON,
arresto controllato (graceful shutdown), backpressure, layer middleware
componibili e terminazione TLS. Vedi [`stdlib/net`](/it/docs/stdlib/net) e
[`core.net.weft`](/it/docs/stdlib/net/weft/overview).

:::caution{title="Copertura dei backend"}

Il flag di drenaggio atomico condiviso è coperto da controlli sul ricevitore
dell'interprete e nativo. Ciò non garantisce l'intero ciclo di vita del server.
Gestione delle richieste, timeout, cancellazione e pulizia delle risorse
richiedono verifiche sul backend selezionato; la pulizia nativa dei guard
rimane incompleta. Vedi [Listener](/it/docs/stdlib/net/weft/listener) e
[copertura dei backend asincroni](/it/docs/stdlib/async).

:::

## Avvio rapido {#quick-start}

Testa una funzione handler HTTP pura direttamente su
`core.net.http.{Request, Response, StatusCode}` senza associare una porta TCP attiva:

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

## Esempio minimo funzionante {#minimum-working-example}

`Router` e `WeftApp` di Weft gestiscono il ciclo di connessione HTTP/1.1, il
parsing delle richieste, le scadenze per header/body e i limiti di concorrenza.
Gli handler implementano `Handler` (oppure avvolgono una closure con
`ClosureHandler.new`), ricevono un `WeftRequest` e restituiscono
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

Quando ti serve un ciclo di `accept` TCP grezzo personalizzato invece di
`WeftApp`, tieni presente che `TcpListener.bind` è **sincrono**
(`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`),
mentre `listener.accept_async().await` è asincrono:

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

La `nursery` avvolge il ciclo di accettazione così che ogni task di connessione
avviato si completi prima che `raw_accept_loop` ritorni. Vedi
[cookbook/nursery](/it/docs/cookbook/nursery).

## Routing {#routing}

Usa `core.net.weft.router.Router` per percorsi statici, parametri di percorso
tipizzati (`:id`), wildcard finali (`*rest`), sub-router annidati (`.nest`) e
fallback (`.fallback`). `WeftRequest` espone campi pubblici (`method`, `path`,
`raw_query`, `headers`, `body`, `path_params`, `peer_addr`) e metodi di
accesso (`path_param`, `path_param_int`, `query_param`, `header`,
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

Quando usi `Router.get("/users/:id", handler)`, il router popola
automaticamente `req.path_params`, così gli handler possono leggere
direttamente l'intero analizzato tramite `req.path_param_int(&"id")` oppure
`core.net.weft.handler.path_int(&mut req, &"id")`.

## Risposte JSON con letterali etichettati {#json-responses-with-tagged-literals}

Il contesto standard `Database` espone una superficie SQL minimale (`query`,
`execute`, `begin`, `commit`, `rollback`, `is_connected`). `Database.query`
restituisce `Result<QueryResult, Text>`, le cui righe risiedono in
`result.rows`:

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

`json#"""..."""` interpola `${...}` con splicing sicuro contro le injection —
il validatore JSON distingue le posizioni dei valori dalle posizioni delle
chiavi. Vedi [language/tagged-literals](/it/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Parsing delle richieste {#request-parsing}

### Parametri di query {#query-parameters}

`WeftRequest.query_param(&name)` restituisce `Maybe<Text>` con decodifica
percentuale già applicata. Poiché `Text.parse_int()` restituisce
`Result<Int, ParseError>`, convertilo in `Maybe<Int>` con `.ok()` dentro
`.and_then(...)`:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### Corpo JSON {#json-body}

Un `WeftRequest` contiene direttamente il proprio corpo bufferizzato
(`req.body_bytes()` / `req.body_text()`). Puoi analizzare i byte grezzi in un
`JsonValue` con `core.encoding.json.decode_bytes` dopo aver imposto un limite
di dimensione, oppure usare l'estrattore `Json<T>` a cinque verifiche di Weft
(`core.net.weft.json_extractor.extract_json`) che controlla `Content-Type`
(`415`), dimensione del corpo (`413`), validità UTF-8 (`400`), sintassi JSON
(`400`) e `JsonDeserialize<T>` / raffinamenti (`422`):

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

Quando usi l'estrattore tipizzato di Weft, implementa `JsonDeserialize<T>` per
il tipo di payload e chiama
`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))` —
qualsiasi `JsonExtractError` si converte direttamente in una risposta HTTP
tramite `.into_response()`.

:::note{title="Builder delle risposte e helper per gli header"}

`core.net.http.Response` espone campi privati dietro metodi di accesso
(`status_code()`, `http_version()`, `headers()`, `body_bytes()`, `body_text()`,
`into_body()`) e builder concatenabili: `Response.new(StatusCode.ok())`,
`.status(code)`, `.header(name, value)`, `.with_headers(headers)` e
`.body(bytes)`.

I costruttori dotati di nome su `StatusCode` sono `ok()`, `created()`,
`no_content()`, `bad_request()`, `unauthorized()`, `forbidden()`, `not_found()`
e `internal_server_error()`; codici arbitrari usano `StatusCode.new(code)`.

Per risposte concise, `core.net.weft.response_ext` esporta funzioni libere:
`resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_with_header`,
`resp_with_body_text` e `resp_with_body_bytes`. `resp_json(body: Text)` imposta
`content-type: application/json` e `content-length` per una stringa JSON già
serializzata (ad esempio da `json.stringify(&value)` o da un letterale
`json#"""..."""`).

:::

### Lettura degli header {#header-reading}

`Headers.get(&self, name: &Text)` esegue una ricerca insensibile alle
maiuscole/minuscole e accetta `&Text`. Usa `req.header(&name)` oppure
`req.headers.get(&name)`:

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

## Arresto controllato {#graceful-shutdown}

Su Linux e macOS un server può attendere `SIGINT` o `SIGTERM` mentre il suo
ciclo di accettazione è in esecuzione. Scegli esplicitamente questi due segnali
se `SIGHUP` deve continuare a significare «ricarica la configurazione»:

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Esegui `server_stop_signal()` in parallelo al ciclo di accettazione. Per
`Server<H>` di Weft, chiama `server.begin_drain()` per interrompere
l'accettazione e impostare `Connection: close` sulle connessioni keep-alive,
oppure `server.shutdown()` per drenare e annullare il `CancellationToken`
condiviso. Per cicli TCP personalizzati, abbina `core.net.shutdown.GracefulShutdown`
(`shutdown.initiate()`, guard `shutdown.track()` per singola connessione e
`shutdown.wait_drained(timeout).await`) al future del segnale. Vedi il
[riferimento alla sottoscrizione ai segnali](../stdlib/signal.md).

## Backpressure {#backpressure}

In Weft, `ListenerConfig` impone sia un limite globale di concorrenza
(`with_max_connections`, predefinito `10_000`) sia un limite per singolo IP peer
(`with_per_ip_max`, predefinito `100`), mentre `ConcurrencyLimitLayer`
(`core.net.weft.backpressure`) limita le chiamate in corso agli handler con
load shedding fail-fast `503 Service Unavailable`.

In un ciclo di accettazione asincrono personalizzato, usa
`core.async.semaphore.AsyncSemaphore` (la controparte asincrona di
`core.sync.semaphore.Semaphore` bloccante su thread).
`AsyncSemaphore.acquire().await` restituisce
`Result<SemaphorePermit, SemaphoreError>`:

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

Con 1.000 permessi, la connessione 1.001 attende nella coda di ascolto TCP
finché un task attivo non termina e rilascia il proprio `SemaphorePermit`.

## Middleware {#middleware}

Weft esprime i middleware come trasformatori `Layer<Inner>` componibili
concatenati con `ServiceBuilder` (`core.net.weft.service`). Ciascun `Layer`
avvolge un `Handler` interno e restituisce un nuovo `Handler`:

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

Per catene middleware in stile continuazione, `core.net.weft.handler` definisce
anche il protocollo `Middleware`
(`async fn call(&self, req: WeftRequest, next: Next) -> Response`) e la
continuazione affine `Next` (`Next.new(...)`, `Next.from_handler(handler)`,
`next.call(req).await`). Quando registri le risposte nei log dentro un
middleware personalizzato, leggi il codice di stato tramite
`resp.status_code().code()`.

## TLS {#tls}

Configura TLS lato server con `TlsConfig.server()` (`core.net.tls`), caricando
le credenziali PEM con `core.io.file.read_to_string_async` (oppure le sincrone
`core.io.file.read_to_string` / `core.io.fs.read_to_string`) e analizzandole
con `Certificate.from_pem` e `PrivateKey.from_pem`:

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

Passa `tls_config` direttamente a `server.serve_tls(tls_config).await?` di Weft
per servire HTTPS tramite il listener standard di Weft, oppure chiama
`acceptor.accept(stream).await?` in un ciclo di accettazione personalizzato per
ottenere un `TlsStream`.

## Test {#tests}

Costruisci valori `WeftRequest` direttamente nei test, inietta contesti mock
con `provide` e ispeziona le risposte tramite i rispettivi metodi di accesso
pubblici (`status_code().code()` e `body_bytes()`):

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

## Checklist per la produzione {#production-checklist}

| Aspetto | Cosa fare |
| --- | --- |
| **Backpressure** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, oppure `AsyncSemaphore.new(max)` su cicli personalizzati. |
| **Limiti di lettura** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)` oppure controlli espliciti su `req.body_bytes().len()`. |
| **Timeout** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer` e `core.async.timeout(...)` attorno all'I/O upstream. |
| **Arresto controllato** | Intercetta `Signal.Int` / `Signal.Term` → `server.shutdown()` (oppure `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` oppure `TlsAcceptor.from_config(...)`. |
| **Metriche** | Avvolgi il router con `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`) oppure registra `Metrics.histogram(...)` / `Metrics.increment(...)` personalizzati. |
| **Tracing e logging** | `TracingLayer.named("...")` per la propagazione W3C `traceparent` e `Logger.info(f"...")` per i log strutturati. |
| **Autenticazione** | `Layer<H>` personalizzato o `SpiffeAuthLayer` prima del routing. |
| **Rate limiting** | `RateLimitLayer` (`core.net.weft.backpressure`) oppure `KeyedRateLimiter` in [cookbook/resilience](/it/docs/cookbook/resilience). |

## Vedi anche {#see-also}

- **[`stdlib/net`](/it/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/it/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` e layer integrati.
- **[Server HTTP/3](/it/docs/cookbook/h3-server)** — servire applicazioni Weft su QUIC e HTTP/3.
- **[Nursery](/it/docs/cookbook/nursery)** — arresto strutturato.
- **[Resilienza](/it/docs/cookbook/resilience)** — tentativi ripetuti, circuit breaker, rate limiter con chiave.
- **[TCP](/it/docs/cookbook/tcp)** — il livello socket sottostante.
- **[Letterali etichettati](/it/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[Client HTTP](/it/docs/cookbook/http-client)** — la controparte.
- **[tutorials/http-service](/it/docs/tutorials/http-service)** — costruzione passo passo di un servizio reale.
