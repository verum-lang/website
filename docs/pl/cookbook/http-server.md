---
title: Serwer HTTP
description: Budowanie typowanego serwera HTTP z routingiem Weft, wstrzykiwaniem zależności przez kontekst, ekstrakcją JSON, łagodnym zamykaniem, ciśnieniem zwrotnym, middleware oraz TLS.
locale: "pl"
canonicalId: "cookbook/http-server"
canonicalSha256: "0a31eb66d9ac3a17"
slug: "/pl/docs/cookbook/http-server"
---

# Serwer HTTP {#http-server}

Zbuduj typowany serwer HTTP z wykorzystaniem Weft (`core.net.weft`):
routing oparty na drzewie pozycyjnym (radix-tree), zależności wstrzykiwane
przez kontekst, ekstrakcja żądań i odpowiedzi JSON, łagodne zamykanie
(graceful shutdown), ciśnienie zwrotne, komponowalne warstwy middleware
oraz terminacja TLS. Zobacz [`stdlib/net`](/pl/docs/stdlib/net) oraz
[`core.net.weft`](/pl/docs/stdlib/net/weft/overview).

:::caution{title="Pokrycie backendów"}

Współdzielona atomowa flaga opróżniania (drain flag) jest objęta testami
odbiorcy w interpreterze i kodzie natywnym. Nie weryfikuje to całego cyklu
życia serwera. Obsługa żądań, limity czasu, anulowanie oraz zwalnianie
zasobów wymagają weryfikacji na wybranym backendzie; natywne czyszczenie
strażników (guards) pozostaje niekompletne. Zobacz
[Listener](/pl/docs/stdlib/net/weft/listener) oraz
[pokrycie backendów asynchronicznych](/pl/docs/stdlib/async).

:::

## Szybki start {#quick-start}

Przetestuj czystą funkcję obsługi HTTP bezpośrednio na `core.net.http.{Request, Response, StatusCode}`
bez wiązania aktywnego portu TCP:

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

## Minimalny działający przykład {#minimum-working-example}

`Router` i `WeftApp` z Weft obsługują pętlę połączeń HTTP/1.1, parsowanie
żądań, limity czasu nagłówków/ciała oraz ograniczenia współbieżności.
Procedury obsługi implementują `Handler` (lub opakowują domknięcie za pomocą
`ClosureHandler.new`), przyjmują `WeftRequest` i zwracają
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

Gdy potrzebujesz własnej pętli akceptowania na surowym TCP zamiast
`WeftApp`, pamiętaj, że `TcpListener.bind` jest **synchroniczny**
(`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`),
natomiast `listener.accept_async().await` jest asynchroniczny:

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

Blok `nursery` otacza pętlę akceptowania tak, aby każde uruchomione zadanie
połączenia zakończyło się przed powrotem z `raw_accept_loop`. Zobacz
[cookbook/nursery](/pl/docs/cookbook/nursery).

## Routing {#routing}

Użyj `core.net.weft.router.Router` dla tras statycznych, typowanych
parametrów ścieżki (`:id`), końcowych symboli wieloznacznych (`*rest`),
zagnieżdżonych podrouterów (`.nest`) oraz tras awaryjnych (`.fallback`).
`WeftRequest` udostępnia pola publiczne (`method`, `path`, `raw_query`,
`headers`, `body`, `path_params`, `peer_addr`) oraz akcesory (`path_param`,
`path_param_int`, `query_param`, `header`, `body_bytes`, `body_text`):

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

Przy użyciu `Router.get("/users/:id", handler)` router automatycznie
wypełnia `req.path_params`, dzięki czemu procedury obsługi mogą odczytać
sparsowaną liczbę całkowitą bezpośrednio przez `req.path_param_int(&"id")`
lub `core.net.weft.handler.path_int(&mut req, &"id")`.

## Odpowiedzi JSON z literałami ze znacznikami {#json-responses-with-tagged-literals}

Standardowy kontekst `Database` udostępnia minimalną powierzchnię SQL
(`query`, `execute`, `begin`, `commit`, `rollback`, `is_connected`).
`Database.query` zwraca `Result<QueryResult, Text>`, którego wiersze
znajdują się w `result.rows`:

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
mount core.encoding.json;
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{WeftError};
mount core.net.weft.response_ext.{resp_json};

async fn handle_get_user(id: Int) -> Result<Response, WeftError>
    using [Database]
{
    let maybe_user = find_user(id).map_err(|msg| WeftError.Internal(msg))?;
    match maybe_user {
        Maybe.Some(u) => {
            let doc = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """;
            Result.Ok(resp_json(json.stringify(&doc)))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""` interpoluje `${...}` z bezpiecznym wobec wstrzykiwań
wplataniem — walidator JSON odróżnia pozycje wartości od pozycji kluczy.
Zobacz
[language/tagged-literals](/pl/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Parsowanie żądań {#request-parsing}

### Parametry zapytania {#query-parameters}

`WeftRequest.query_param(&name)` zwraca `Maybe<Text>` po dekodowaniu
procentowym. Ponieważ `Text.parse_int()` zwraca `Result<Int, ParseError>`,
przekonwertuj wynik na `Maybe<Int>` przez `.ok()` wewnątrz `.and_then(...)`:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### Ciało JSON {#json-body}

`WeftRequest` przechowuje zbuforowane ciało bezpośrednio (`req.body_bytes()` /
`req.body_text()`). Możesz sparsować surowe bajty do `JsonValue` za pomocą
`core.encoding.json.decode_bytes` po sprawdzeniu limitu rozmiaru albo użyć
pięciobramkowego ekstraktora `Json<T>` z Weft
(`core.net.weft.json_extractor.extract_json`), który weryfikuje
`Content-Type` (`415`), rozmiar ciała (`413`), poprawność UTF-8 (`400`),
składnię JSON (`400`) oraz `JsonDeserialize<T>` / uściślenia (`422`):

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

Gdy korzystasz z typowanego ekstraktora Weft, zaimplementuj
`JsonDeserialize<T>` dla swojego typu ładunku i wywołaj
`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`
— dowolny błąd `JsonExtractError` konwertuje się bezpośrednio do
odpowiedzi HTTP przez `.into_response()`.

:::note{title="Konstruktory odpowiedzi i funkcje pomocnicze nagłówków"}

`core.net.http.Response` udostępnia prywatne pola poprzez akcesory
(`status_code()`, `http_version()`, `headers()`, `body_bytes()`, `body_text()`,
`into_body()`) oraz łańcuchowe konstruktory: `Response.new(StatusCode.ok())`,
`.status(code)`, `.header(name, value)`, `.with_headers(headers)` i
`.body(bytes)`.

Nazwane konstruktory `StatusCode` to `ok()`, `created()`, `no_content()`,
`bad_request()`, `unauthorized()`, `forbidden()`, `not_found()` oraz
`internal_server_error()`; dowolne kody używają `StatusCode.new(code)`.

Dla zwięzłych odpowiedzi `core.net.weft.response_ext` eksportuje funkcje wolne:
`resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_with_header`,
`resp_with_body_text` oraz `resp_with_body_bytes`. `resp_json(body: Text)` ustawia `content-type: application/json` i
`content-length` dla już zserializowanego JSON `Text` (na przykład z
`json.stringify(&value)` na wartości `JsonValue` lub literału `json#"""..."""`).

:::

### Odczyt nagłówków {#header-reading}

`Headers.get(&self, name: &Text)` wykonuje wyszukiwanie bez rozróżniania
wielkości liter i przyjmuje `&Text`. Użyj `req.header(&name)` lub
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

## Łagodne zamykanie {#graceful-shutdown}

W systemach Linux i macOS serwer może oczekiwać na `SIGINT` lub `SIGTERM`,
podczas gdy działa jego pętla akceptowania. Wybierz te dwa sygnały jawnie,
jeśli `SIGHUP` ma nadal oznaczać „przeładuj konfigurację”:

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Uruchom `server_stop_signal()` równolegle z pętlą akceptowania. Dla
`Server<H>` z Weft wywołaj `server.begin_drain()`, aby zatrzymać akceptowanie
i dopisywać `Connection: close` w połączeniach keep-alive, albo
`server.shutdown()`, aby opróżnić połączenia i anulować współdzielony
`CancellationToken`. Dla własnych pętli TCP połącz
`core.net.shutdown.GracefulShutdown` (`shutdown.initiate()`, strażników
`shutdown.track()` dla połączeń oraz `shutdown.wait_drained(timeout).await`)
z obiektem future sygnału. Zobacz
[referencję subskrypcji sygnałów](../stdlib/signal.md).

## Ciśnienie zwrotne {#backpressure}

W Weft `WeftApp.with_max_connections` konfiguruje globalny limit
współbieżności (domyślnie `10_000`), a `ListenerConfig.with_per_ip_max`
konfiguruje limit na adres IP klienta (domyślnie `100`), natomiast
`ConcurrencyLimitLayer` (`core.net.weft.backpressure`) ogranicza bieżące
wywołania procedur obsługi za pomocą szybkiego odrzucania
`503 Service Unavailable`.

We własnej asynchronicznej pętli akceptowania użyj
`core.async.semaphore.AsyncSemaphore` (asynchronicznego odpowiednika
blokującego wątki `core.sync.semaphore.Semaphore`).
`AsyncSemaphore.acquire().await` zwraca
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

Przy 1 000 zezwoleniach połączenie nr 1 001 czeka w kolejce nasłuchu TCP,
dopóki aktywne zadanie nie zakończy pracy i nie zwolni swojego `SemaphorePermit`.

## Middleware {#middleware}

Weft wyraża warstwy middleware jako komponowalne transformatory `Layer<Inner>`
łączone za pomocą `ServiceBuilder` (`core.net.weft.service`). Każda warstwa
`Layer` opakowuje wewnętrzny `Handler` i zwraca nowy `Handler`:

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

Dla łańcuchów middleware w stylu kontynuacji `core.net.weft.handler` definiuje
również protokół `Middleware`
(`async fn call(&self, req: WeftRequest, next: Next) -> Response`) oraz
afiniczną kontynuację `Next` (`Next.new(...)`, `Next.from_handler(handler)`,
`next.call(req).await`). Podczas logowania odpowiedzi we własnym middleware
odczytuj kod statusu przez `resp.status_code().code()`.

## TLS {#tls}

Skonfiguruj TLS serwera za pomocą `TlsConfig.server()` (`core.net.tls`),
wczytując poświadczenia PEM przez `core.io.file.read_to_string_async` (lub
synchroniczne `core.io.file.read_to_string` / `core.io.fs.read_to_string`)
i parsując je za pomocą `Certificate.from_pem` i `PrivateKey.from_pem`:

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

Przekaż `tls_config` bezpośrednio do `server.serve_tls(tls_config).await?`
w Weft, aby serwować HTTPS na standardowym odbiorniku Weft, albo wywołaj
`acceptor.accept(stream).await?` we własnej pętli akceptowania, aby uzyskać
`TlsStream`.

## Testy {#tests}

Konstruuj wartości `WeftRequest` bezpośrednio w testach, wstrzykuj makiety
kontekstów za pomocą `provide` i sprawdzaj odpowiedzi przez ich publiczne
akcesory (`status_code().code()` oraz `body_bytes()`):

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

## Lista kontrolna wdrożenia produkcyjnego {#production-checklist}

| Kwestia | Co zrobić |
| --- | --- |
| **Ciśnienie zwrotne** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, lub `AsyncSemaphore.new(max)` w pętlach własnych. |
| **Limity odczytu** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)`, lub jawne sprawdzenia `req.body_bytes().len()`. |
| **Limity czasu** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer` oraz `core.async.timeout(...)` wokół nadrzędnego I/O. |
| **Łagodne zamykanie** | Przechwyć `Signal.Int` / `Signal.Term` → `server.shutdown()` (lub `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` lub `TlsAcceptor.from_config(...)`. |
| **Metryki** | Opakuj router warstwą `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`) lub rejestruj własne `Metrics.histogram(...)` / `Metrics.increment(...)`. |
| **Śledzenie i logowanie** | `TracingLayer.named("...")` dla propagacji W3C `traceparent` oraz `Logger.info(f"...")` dla ustrukturyzowanych logów. |
| **Uwierzytelnianie** | Własna warstwa `Layer<H>` lub `SpiffeAuthLayer` przed routingiem. |
| **Ograniczanie szybkości** | `RateLimitLayer` (`core.net.weft.backpressure`) lub `KeyedRateLimiter` w [cookbook/resilience](/pl/docs/cookbook/resilience). |

## Zobacz także {#see-also}

- **[`stdlib/net`](/pl/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/pl/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` i wbudowane warstwy.
- **[Serwer HTTP/3](/pl/docs/cookbook/h3-server)** — serwowanie aplikacji Weft nad QUIC i HTTP/3.
- **[Nursery](/pl/docs/cookbook/nursery)** — strukturalne zamykanie.
- **[Odporność](/pl/docs/cookbook/resilience)** — ponawianie prób, wyłącznik automatyczny, ogranicznik szybkości z kluczem.
- **[TCP](/pl/docs/cookbook/tcp)** — leżąca niżej warstwa gniazd.
- **[Literały ze znacznikami](/pl/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[Klient HTTP](/pl/docs/cookbook/http-client)** — odpowiednik po stronie klienta.
- **[tutorials/http-service](/pl/docs/tutorials/http-service)** — budowa prawdziwej usługi krok po kroku.
