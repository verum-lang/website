---
title: HTTP-Server
description: "Einen typisierten HTTP-Server mit Weft-Routing, Kontext-DI, JSON-Extraktion, geordnetem Herunterfahren (Graceful Shutdown), Backpressure, Middleware und TLS erstellen."
locale: "de"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/de/docs/cookbook/http-server"
---

# HTTP-Server {#http-server}

Erstellen Sie einen typisierten HTTP-Server mit Weft (`core.net.weft`):
Radix-Tree-Routing, kontext-injizierte Abhängigkeiten, JSON-Anfrageextraktion
und -Antworten, geordnetes Herunterfahren (Graceful Shutdown), Backpressure,
komponierbare Middleware-Schichten und TLS-Terminierung. Siehe
[`stdlib/net`](/de/docs/stdlib/net) und
[`core.net.weft`](/de/docs/stdlib/net/weft/overview).

:::caution{title="Backend-Abdeckung"}

Das gemeinsame atomare Drain-Flag ist durch Interpreter- und native
Empfängerprüfungen abgedeckt. Dies belegt noch nicht den gesamten
Server-Lebenszyklus. Anfrageverarbeitung, Timeouts, Abbruch und
Ressourcenbereinigung erfordern Prüfungen über das gewählte Backend; die
native Guard-Bereinigung ist weiterhin unvollständig. Siehe
[Listener](/de/docs/stdlib/net/weft/listener) und
[Abdeckung asynchroner Backends](/de/docs/stdlib/async).

:::

## Schnellstart {#quick-start}

Testen Sie eine reine HTTP-Handler-Funktion direkt über
`core.net.http.{Request, Response, StatusCode}`, ohne einen Live-TCP-Port zu
binden:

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

## Minimales funktionsfähiges Beispiel {#minimum-working-example}

Wefts `Router` und `WeftApp` verwalten die HTTP/1.1-Verbindungsschleife, das
Request-Parsing, Header-/Body-Fristen und Nebenläufigkeitsgrenzen. Handler
implementieren `Handler` (oder verpacken eine Closure mit `ClosureHandler.new`),
erhalten ein `WeftRequest` und liefern `Result<Response, WeftError>`:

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

Wenn Sie anstelle von `WeftApp` eine eigene Raw-TCP-Accept-Schleife benötigen,
beachten Sie, dass `TcpListener.bind` **synchron** ist
(`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`),
während `listener.accept_async().await` asynchron arbeitet:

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

Die `nursery` umschließt die Accept-Schleife, sodass jeder gestartete
Verbindungs-Task abgeschlossen wird, bevor `raw_accept_loop` zurückkehrt. Siehe
[cookbook/nursery](/de/docs/cookbook/nursery).

## Routing {#routing}

Verwenden Sie `core.net.weft.router.Router` für statische Pfade, typisierte
Pfadparameter (`:id`), abschließende Platzhalter (`*rest`), verschachtelte
Sub-Router (`.nest`) und Fallbacks (`.fallback`). `WeftRequest` legt öffentliche
Felder (`method`, `path`, `raw_query`, `headers`, `body`, `path_params`,
`peer_addr`) sowie Zugriffsmethoden (`path_param`, `path_param_int`,
`query_param`, `header`, `body_bytes`, `body_text`) offen:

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

Bei Verwendung von `Router.get("/users/:id", handler)` befüllt der Router
`req.path_params` automatisch, sodass Handler die geparste Ganzzahl direkt über
`req.path_param_int(&"id")` oder `core.net.weft.handler.path_int(&mut req, &"id")`
auslesen können.

## JSON-Antworten mit Tagged Literals {#json-responses-with-tagged-literals}

Der Standardkontext `Database` bietet eine minimale SQL-Oberfläche (`query`,
`execute`, `begin`, `commit`, `rollback`, `is_connected`). `Database.query`
liefert `Result<QueryResult, Text>`, dessen Zeilen in `result.rows` liegen:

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

`json#"""..."""` interpoliert `${...}` mit injektionssicherem Splicing — der
JSON-Validator unterscheidet Wertpositionen von Schlüsselpositionen. Siehe
[language/tagged-literals](/de/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Request-Parsing {#request-parsing}

### Query-Parameter {#query-parameters}

`WeftRequest.query_param(&name)` gibt `Maybe<Text>` mit angewendeter
Prozent-Dekodierung zurück. Da `Text.parse_int()` ein `Result<Int, ParseError>`
liefert, wandeln Sie es innerhalb von `.and_then(...)` mit `.ok()` in
`Maybe<Int>` um:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### JSON-Body {#json-body}

Ein `WeftRequest` hält seinen gepufferten Body direkt vor
(`req.body_bytes()` / `req.body_text()`). Sie können rohe Bytes nach Prüfung
einer Größenobergrenze mit `core.encoding.json.decode_bytes` in ein `JsonValue`
parsen oder Wefts fünfstufigen `Json<T>`-Extraktor
(`core.net.weft.json_extractor.extract_json`) verwenden, der `Content-Type`
(`415`), Body-Größe (`413`), UTF-8-Gültigkeit (`400`), JSON-Syntax (`400`) und
`JsonDeserialize<T>` / Verfeinerungen (`422`) prüft:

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

Wenn Sie Wefts typisierten Extraktor verwenden, implementieren Sie
`JsonDeserialize<T>` für Ihren Nutzlasttyp und rufen Sie
`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`
auf — jeder `JsonExtractError` lässt sich über `.into_response()` direkt in
eine HTTP-Antwort umwandeln.

:::note{title="Response-Builder und Header-Hilfsfunktionen"}

`core.net.http.Response` legt private Felder hinter Zugriffsmethoden
(`status_code()`, `http_version()`, `headers()`, `body_bytes()`, `body_text()`,
`into_body()`) sowie verkettbaren Buildern offen:
`Response.new(StatusCode.ok())`, `.status(code)`, `.header(name, value)`,
`.with_headers(headers)` und `.body(bytes)`.

Benannte `StatusCode`-Konstruktoren sind `ok()`, `created()`, `no_content()`,
`bad_request()`, `unauthorized()`, `forbidden()`, `not_found()` und
`internal_server_error()`; beliebige Codes nutzen `StatusCode.new(code)`.

Für knappe Antworten exportiert `core.net.weft.response_ext` freie Funktionen:
`resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_with_header`,
`resp_with_body_text` und `resp_with_body_bytes`. `resp_json(body: Text)` setzt
`content-type: application/json` und `content-length` für eine bereits
serialisierte JSON-Zeichenkette (zum Beispiel aus `json.stringify(&value)`
oder einem `json#"""..."""`-Literal).

:::

### Header auslesen {#header-reading}

`Headers.get(&self, name: &Text)` führt eine Suche ohne Beachtung der
Groß-/Kleinschreibung durch und erwartet `&Text`. Verwenden Sie
`req.header(&name)` oder `req.headers.get(&name)`:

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

## Geordnetes Herunterfahren (Graceful Shutdown) {#graceful-shutdown}

Unter Linux und macOS kann ein Server auf `SIGINT` oder `SIGTERM` warten,
während seine Accept-Schleife läuft. Wählen Sie genau diese beiden Signale,
wenn `SIGHUP` weiterhin „Konfiguration neu laden“ bedeuten soll:

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Führen Sie `server_stop_signal()` neben der Accept-Schleife aus. Bei Wefts
`Server<H>` rufen Sie `server.begin_drain()` auf, um keine neuen Verbindungen
mehr anzunehmen und `Connection: close` auf Keep-Alive-Verbindungen zu setzen,
oder `server.shutdown()`, um auslaufen zu lassen und das gemeinsame
`CancellationToken` abzubrechen. Bei eigenen TCP-Schleifen kombinieren Sie
`core.net.shutdown.GracefulShutdown` (`shutdown.initiate()`, Guards
`shutdown.track()` je Verbindung und `shutdown.wait_drained(timeout).await`) mit
dem Signal-Future. Siehe die
[Referenz für Signalabonnements](../stdlib/signal.md).

## Backpressure {#backpressure}

In Weft erzwingt `ListenerConfig` sowohl eine globale Nebenläufigkeitsgrenze
(`with_max_connections`, Standard `10_000`) als auch eine Begrenzung pro
Peer-IP (`with_per_ip_max`, Standard `100`), während `ConcurrencyLimitLayer`
(`core.net.weft.backpressure`) laufende Handler-Aufrufe mit Fail-Fast-Lastabwurf
über `503 Service Unavailable` begrenzt.

In einer eigenen asynchronen Accept-Schleife verwenden Sie
`core.async.semaphore.AsyncSemaphore` (das asynchrone Gegenstück zum
thread-blockierenden `core.sync.semaphore.Semaphore`).
`AsyncSemaphore.acquire().await` liefert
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

Bei 1.000 Permits wartet Verbindung 1.001 im TCP-Listen-Backlog, bis ein
aktiver Task endet und sein `SemaphorePermit` freigibt.

## Middleware {#middleware}

Weft drückt Middleware als komponierbare `Layer<Inner>`-Transformatoren aus,
die mit `ServiceBuilder` (`core.net.weft.service`) verkettet werden. Jede
`Layer` umschließt einen inneren `Handler` und liefert einen neuen `Handler`:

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

Für Middleware-Ketten im Continuation-Stil definiert `core.net.weft.handler`
zudem das `Middleware`-Protokoll (`async fn call(&self, req: WeftRequest, next: Next) -> Response`)
und die affine Continuation `Next` (`Next.new(...)`, `Next.from_handler(handler)`,
`next.call(req).await`). Wenn Sie Antworten innerhalb eigener Middleware
protokollieren, lesen Sie den Statuscode über `resp.status_code().code()` aus.

## TLS {#tls}

Konfigurieren Sie Server-TLS mit `TlsConfig.server()` (`core.net.tls`), laden
Sie PEM-Zugangsdaten mit `core.io.file.read_to_string_async` (oder synchronem
`core.io.file.read_to_string` / `core.io.fs.read_to_string`) und parsen Sie sie
mit `Certificate.from_pem` und `PrivateKey.from_pem`:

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

Übergeben Sie `tls_config` direkt an Wefts `server.serve_tls(tls_config).await?`,
um HTTPS über den Standard-Weft-Listener bereitzustellen, oder rufen Sie in
einer eigenen Accept-Schleife `acceptor.accept(stream).await?` auf, um einen
`TlsStream` zu erhalten.

## Tests {#tests}

Konstruieren Sie in Tests `WeftRequest`-Werte direkt, injizieren Sie
Mock-Kontexte über `provide` und prüfen Sie Antworten über deren öffentliche
Zugriffsmethoden (`status_code().code()` und `body_bytes()`):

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

## Produktions-Checkliste {#production-checklist}

| Aspekt | Empfohlene Maßnahme |
| --- | --- |
| **Backpressure** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, oder `AsyncSemaphore.new(max)` bei eigenen Schleifen. |
| **Lesegrenzen** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)` oder explizite Prüfungen auf `req.body_bytes().len()`. |
| **Timeouts** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer` und `core.async.timeout(...)` rund um Upstream-E/A. |
| **Graceful Shutdown** | `Signal.Int` / `Signal.Term` abfangen → `server.shutdown()` (oder `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` oder `TlsAcceptor.from_config(...)`. |
| **Metriken** | Router mit `MetricsLayer` umschließen (`WeftMetricsRegistry.render_prometheus()`) oder eigene Werte über `Metrics.histogram(...)` / `Metrics.increment(...)` erfassen. |
| **Tracing & Logging** | `TracingLayer.named("...")` für W3C-`traceparent`-Weitergabe und `Logger.info(f"...")` für strukturierte Logs. |
| **Authentifizierung** | Eigenes `Layer<H>` oder `SpiffeAuthLayer` vor dem Routing. |
| **Rate-Limiting** | `RateLimitLayer` (`core.net.weft.backpressure`) oder `KeyedRateLimiter` in [cookbook/resilience](/de/docs/cookbook/resilience). |

## Siehe auch {#see-also}

- **[`stdlib/net`](/de/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/de/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` und eingebaute Schichten.
- **[HTTP/3-Server](/de/docs/cookbook/h3-server)** — Bereitstellung von Weft-Anwendungen über QUIC und HTTP/3.
- **[Nursery](/de/docs/cookbook/nursery)** — strukturiertes Herunterfahren.
- **[Resilienz](/de/docs/cookbook/resilience)** — Retry, Circuit Breaker, Keyed Rate Limiter.
- **[TCP](/de/docs/cookbook/tcp)** — die zugrundeliegende Socket-Schicht.
- **[Tagged Literals](/de/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[HTTP-Client](/de/docs/cookbook/http-client)** — das Gegenstück.
- **[tutorials/http-service](/de/docs/tutorials/http-service)** — ein schrittweiser Aufbau eines vollständigen Dienstes.
