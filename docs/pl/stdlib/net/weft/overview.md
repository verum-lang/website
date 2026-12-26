---
sidebar_position: 1
title: Weft — weryfikowalny framework serwerowy
description: "Service / Layer / Handler / Router, transporty, trasy z typami uściślającymi, integracja z nadzorcą, deterministyczna symulacja, filtry WASM oraz tożsamość SPIFFE."
status: regression-only
status_detail: "Zestaw zbiorczy core-tests/net/weft ma pokrycie wyłącznie regresyjne (regression-only); zestawy poszczególnych podmodułów Weft pozostają niezweryfikowane, a pełna natywna obsługa nasłuchu i zamykania wymaga osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "ea20a1a538bde568"
slug: "/pl/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Framework serwerowy Weft {#core-net-weft-weft-server-framework}

Weft (**Ring 5 — domain** w `core/rings.toml`) to typowany framework serwera
HTTP i oprogramowania pośredniczącego (middleware) języka Verum. Łączy
komponowalne potoki `Service`/`Layer` oraz routing oparty na drzewie radix z
walidacją ścieżek sprawdzaną predykatami (`refined_routes`), uwierzytelnianiem SPIFFE JWT-SVID i X.509-SVID w czystym Verum (`spiffe`), własnościami obliczeniowymi na middleware wnioskowanymi przez kompilator, nadzorem w stylu OTP (`core.runtime.supervisor`) oraz strukturalnie współbieżnymi żłobkami połączeń (`nursery`).

:::caution{title="Zakres obsługi nasłuchu (listener) i zamykania"}
Ukierunkowane testy kontrolne interpretera i kodu natywnego zachowują
przechowywany stan poprzez `Shared<AtomicBool>` oraz `Shared<AtomicInt>`. Te
kontrole atomowe nie ustanawiają kompletnego cyklu życia nasłuchu, anulowania
ani zamykania.

Testy kontrolne HTTP w interpreterze obejmują odpowiedzi binarne, terminy
nagłówków oraz anulowanie przed odczytem. Czas życia strażnika muteksu pozostaje
niepełny, a natywne propagowanie anulowania oraz pełna obsługa żądań end-to-end
wymagają oddzielnej walidacji. Poniższe interfejsy API należy traktować jako
kontrakty podlegające tym ograniczeniom; zobacz
[pokrycie backendów async](/pl/docs/stdlib/async#backend-coverage) oraz
[czas życia strażnika](/pl/docs/language/async-concurrency#mutex-rwlock).
:::

## Piramida architektoniczna {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APLIKACJA         kod użytkownika: handlery, DI, logika |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + ekstraktory|
+-------------------------------------------------------------+
| L4  USŁUGA (SERVICE)  Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOKÓŁ          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  POŁĄCZENIE        nursery opakowujące Transport + FSM   |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REAKTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   NADZÓR            drzewo nadzorców opakowuje L0..L5     |
+-------------------------------------------------------------+
```

Nadzór (`S`) jest ortogonalny: dowolny węzeł od L0 (reaktor) do L6 (aplikacja)
może być nadzorowanym potomkiem drzewa OTP zadeklarowanego w `fn main()`.

## Mapa modułu {#module-map}

Wszystkie poniższe podmoduły są reeksportowane z modułu zbiorczego
`core.net.weft` (wraz z `core.net.http.{Response, StatusCode, Method, Headers, Version}`):

### Podstawowe moduły żądań, routingu i potoku {#core-request-routing-pipeline-modules}

| Podmoduł | Dedykowana strona | Kluczowe typy i funkcje |
| --- | --- | --- |
| `core.net.weft.service` | [Service i Layer](./service) | `Service<Req, Resp>`, afiniczne `Permit`, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Model błędów](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Handler i ekstraktory](./handler) | `WeftRequest`, `Handler`, `Middleware`, afiniczne `Next`, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Router](./router) | `Router` oparty na drzewie radix: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Trasy uściślone](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Transport](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, ogólna implementacja `TcpStream` |
| `core.net.weft.connection` | [Connection](./connection) | `ConnectionConfig`, `ConnError`, potok HTTP/1.1 keep-alive / chunked (`serve_http1`) |
| `core.net.weft.listener` | [Listener](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Przeciwciśnienie](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Przeciwciśnienie](./backpressure) | `AdaptiveConcurrencyLayer` (algorytm Vegas) |
| `core.net.weft.spiffe` | [Tożsamość SPIFFE](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Testy symulacyjne](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Moduły aplikacji, protokołów, telemetrii i zasobów {#application-protocol-telemetry-resource-modules}

| Podmoduł | Rola | Główne publiczne API |
| --- | --- | --- |
| `core.net.weft.app` | Konstruktor nadzorowanej aplikacji | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Konstruktory odpowiedzi | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Typowana ekstrakcja JSON | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Terminy żądań | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | Obsługa TLS 1.3 | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` nad `core.net.tls` |
| `core.net.weft.http2` | HTTP/2 jawnym tekstem / ramkowanie | `Http2Limits` (limity Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()` |
| `core.net.weft.http3` / `h3` | Obsługa HTTP/3 i QUIC | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | Obrona przed powtórzeniami 0-RTT | `ZeroRttGateLayer` domyślnie odrzucający żądania early-data kodem HTTP 425 przy zachowaniu błędów wewnętrznego handlera |
| `core.net.weft.websocket` | Serwer WebSocket | Uzgadnianie RFC 6455, składanie ramek kontynuacji, auto-PONG, echo Close, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | RPC zgodne z Connect / gRPC | 17 kodów statusu z mapowaniem HTTP, `rpc_unary()` |
| `core.net.weft.health` | Sondy żywotności i gotowości | `ReadinessCheck`, `ReadinessRegistry`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Śledzenie rozproszone | Propagacja W3C Trace Context, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Metryki i eksport OTLP | Rejestr w formacie tekstowym Prometheus, standardowe metryki RPS / opóźnień / połączeń, eksporter push OTLP/HTTP+JSON |
| `core.net.weft.arena_pool` | Dzierżawy aren na żądanie | `ArenaPool.acquire()` -> RAII `ArenaLease` zerujący pamięć i zwiększający generację CBGR przy porzuceniu |
| `core.net.weft.bufpool` | Płyty bajtowe o stałych gniazdach | `BufferPool`, afiniczny `BufferHandle`, `build_iovecs()`, opcjonalna rejestracja stałych buforów `io_uring` na Linuksie |
| `core.net.weft.io_uring_accept` | Wybór strategii akceptacji | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | Zaczepienie filtra WebAssembly | `WasmFilter.load_from_bytes` waliduje długość nagłówka i magic Wasm oraz przekazuje żądania; wykonywanie modułu i limity zasobów nie są jeszcze dostępne |

Prymitywy odporności odwrotnego proxy (`UpstreamPool`, `ActiveHealthChecker`, `LbPool`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter`) opisano w [`core.net.proxy`](/pl/docs/stdlib/proxy).

## Żywotność i gotowość (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` zwraca procedury obsługi żywotności (liveness)
oraz gotowości (readiness). Żywotność zwraca HTTP 200 z ciałem `ok`. Gotowość
zwraca HTTP 200, gdy każdy zarejestrowany `ReadinessCheck` (`is_ready()`,
`name()`) przechodzi pomyślnie, a każdy powiązany token zamykania jest aktywny;
w przeciwnym razie zwraca HTTP 503 z nazwą i statusem każdego sprawdzenia w
kolejności rejestracji (z prefiksem `draining=true` podczas zamykania).

`readiness.add(check)` rejestruje zależność (muteks jest zwalniany przed
odpytywaniem sprawdzeń, aby zawieszone sondy nie blokowały rejestracji).
`clone_handle()` współdzieli stan, a `bind_to_shutdown(&token)` natychmiast
rozpoczyna obserwację `token`.

## Hello world {#hello-world}

```verum
// Skonfiguruj `[runtime] async_scheduler = "work_stealing"` w verum.toml.
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, Handler, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

type HelloHandler is ();
implement Handler for HelloHandler {
    type Error = StatusCode;
    async fn handle(&self, _req: WeftRequest) -> Result<Response, StatusCode> {
        Result.Ok(resp_ok())
    }
}

type EchoNameHandler is ();
implement Handler for EchoNameHandler {
    type Error = StatusCode;
    async fn handle(&self, req: WeftRequest) -> Result<Response, StatusCode> {
        match req.path_param(&"name") {
            Maybe.Some(name) => Result.Ok(resp_text(f"Hello, {name}!")),
            Maybe.None       => Result.Ok(resp_text("no name")),
        }
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, HelloHandler)
        .route("/hello/:name", Method.Get, EchoNameHandler);

    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        print(f"server stopped: {e}");
    }
}
```

:::note{title="Tworzenie odpowiedzi HTTP w Weft"}
`core.net.weft` reeksportuje `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Odpowiedzi konstruuje się przez `Response.new(status)` wraz z `.status(...)` / `.body(...)` / `.header(...)`, albo za pomocą wolnych funkcji z `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). Sam typ `Response` nie ma statycznych konstruktorów `Response.ok(...)` ani `Response.text(...)` (nie należy go mylić z `core.net.h3.request.H3Response`).
:::

## REST API z DI, walidacją i middleware {#rest-api-with-di-validation-and-middleware}

`ServiceBuilder.layer` przyjmuje każdą warstwę middleware **przez referencję** (`&L`), więc należy powiązać warstwy w zakresie przed przekazaniem `&layer`:

```verum
// Skonfiguruj `[runtime] async_scheduler = "work_stealing"` w verum.toml.
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
mount core.runtime.supervisor.{SupervisorConfig};
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

context Database {
    async fn find(id: UserId) -> Maybe<User>;
    async fn save(user: User) -> Result<UserId, DbError>;
}

type ApiError is
    | NotFound
    | Validation(Text)
    | Internal(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

type GetUserHandler is ();

implement Handler for GetUserHandler {
    type Error = ApiError;
    async fn handle(&self, req: WeftRequest)
        -> Result<Response, ApiError>
        using [Database]
    {
        let raw_id = match req.path_param_int(&"id") {
            Maybe.Some(n) if n >= 1 => n,
            _ => return Result.Err(ApiError.Validation("id must be >= 1")),
        };
        let id: UserId = raw_id;
        let user = Database.find(id).await;
        match user {
            Maybe.Some(u) => Result.Ok(Json { inner: u }.into_response()),
            Maybe.None    => Result.Err(ApiError.NotFound),
        }
    }
}

async fn main() using [Config] {
    let router = Router.new()
        .route("/users/:id", Method.Get, GetUserHandler);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let rate_limit = RateLimitLayer.new(1_000, 100);
    let spiffe = SpiffeAuthLayer.jwt(load_trust_bundles());

    let app = ServiceBuilder.new(router)
        .layer(&tracing)
        .layer(&timeout)
        .layer(&rate_limit)
        .layer(&spiffe)
        .build();

    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    root.supervise(
        || async {
            PgAdapter.connect(&PgConfig.new(
                Config.get_or("db.host", "localhost"),
                5432,
                Config.get_or("db.user", "app"),
                Config.get_or("db.password", ""),
                Config.get_or("db.name", "app"),
            ))
        },
        ChildSpec.permanent("db"),
    ).await?;
    root.supervise(
        || async {
            match WeftApp.new(app).bind("0.0.0.0:8080") {
                Result.Ok(server) => server.serve().await,
                Result.Err(e)     => Result.Err(e),
            }
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Pięć wyróżniających możliwości {#five-distinguishing-capabilities}

### 1. Walidacja ścieżek z typami uściślającymi {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` paruje reguły `PathRefinement<T>` (`int_between`, `text_one_of`, `slug` lub własne predykaty) z `refined_path_int` oraz `refined_path_text`:

```verum
mount core.net.weft.{
    WeftRequest, Response, ExtractRejection,
    text_one_of, int_between, refined_path_text, refined_path_int,
};

type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(req: WeftRequest) -> Result<Response, ExtractRejection> {
    let ver_rule = text_one_of("version", ["v1", "v2", "v3"]);
    let id_rule  = int_between("id", 1, 1_000_000_000);
    let version: ValidApiVersion = refined_path_text(&req, &ver_rule)?;
    let id: UserId               = refined_path_int(&req, &id_rule)?;
    serve_user(version, id).await
}
```

### 2. Middleware sprawdzane pod kątem własności {#2-property-checked-middleware}

Własności obliczeniowe (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`) są wnioskowane przez kompilator. Logika kompozycji middleware, taka jak `TracingLayer.wrap`, pozostaje `Pure` — wykonanie ukrytego I/O wewnątrz `wrap` rozszerza jej zbiór własności obliczeniowych i jest wychwytywane w czasie kompilacji.

### 3. Dzierżawy aren na żądanie i stałe pule buforów {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()` zwraca `ArenaLease`, którego `arena_mut()` zapożycza arenę na czas trwania dzierżawy. Porzucenie dzierżawy zeruje wykorzystane bajty, zwiększa jej generację CBGR i zwraca ją na listę wolnych (lub zwalnia areny szczytowe powyżej pojemności).
- **`BufferPool`**: jest właścicielem stałej, wyzerowanej płyty bajtowej (dodatnia liczba gniazd, każde gniazdo ≥ 4096 bajtów) i przydziela afiniczne dzierżawy `BufferHandle` (`acquire()` zwraca `Maybe.None` po wyczerpaniu; porzucenie zwraca gniazdo). `handle.slot()` podaje przesunięcie bajtowe i długość, `handle.write_at(data)` kopiuje dane do gniazda, a `build_iovecs()` zwraca deskryptory w kolejności rosnących przesunięć dla operacji I/O ze stałymi buforami.

### 4. Drzewo nadzoru jako architektura główna {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` dostarcza strategie OTP (`OneForOne`, `OneForAll`, `RestForOne`) z typowanymi definicjami `ChildSpec`, unikając doraźnego odzyskiwania po panice wokół pętli roboczych (`JoinError.Panicked`).

### 5. Połączenia w zakresie żłobka (`nursery`) {#5-nursery-scoped-connections}

Połączenia działają wewnątrz zakresów `core.async.nursery`, dzięki czemu zadania odczytu, zapisu, pulsu i strumienia współdzielą drzewo anulowania i nie mogą przeżyć swojego połączenia nadrzędnego.

## Docelowe parametry wydajnościowe {#performance-targets}

| Obciążenie | Cel |
| --- | --- |
| Plaintext RPS (1 rdzeń, 1 poł.) | >= 180 tys. RPS |
| Plaintext RPS (56 rdzeni, 5000 poł.) | >= 20 mln RPS |
| Opóźnienie echo TCP p50 / p99 | <= 20 µs / <= 80 µs |
| Uzgadnianie TLS 1.3 (zimne) | <= 2,5 ms |
| Wznowienie TLS 1.3 (0-RTT) | <= 500 µs |
| Multipleksowanie HTTP/2 (1000 strumieni) | >= 1,5 mln żądań/s |
| Rozsyłanie WebSocket (100 tys. sub., 1 msg/s) | <= 50 ms p99 end-to-end |
| Pamięć na bezczynne połączenie | <= 8 KB |
| Łagodny restart przy 1 mln żądań/s | 0 utraconych |

## Stan zgodności {#conformance-status}

Zestaw zbiorczy Weft jest śledzony w [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) (**regression-only**). Zobacz [przewodnik weryfikacji sieciowej](/pl/docs/verification/networking), aby poznać ograniczenia dla poszczególnych backendów i protokołów.

## Uwaga dotycząca sieci w interpreterze Poziomu 0 {#tier-0-interpreter-networking-note}

Interpreter udostępnia funkcje wbudowane `__tcp_*_raw` oraz `__udp_*_raw` oparte na gniazdach systemu operacyjnego w syntetycznym rejestrze deskryptorów dla prostych skryptów Poziomu 0. Pełny stos Weft poprzez `core.net.tcp` oraz asynchroniczny silnik wejścia/wyjścia celuje w kompilację AOT; emulacja wywołań systemowych Poziomu 0 (`accept4`/`read`/`write` przez `syscall_raw`) nie jest dostępna.

## Zobacz także {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Handler i ekstraktory FromRequest](./handler)
- [Router](./router)
- [Walidacja parametrów ścieżki](./refined_routes)
- [Przeciwciśnienie i zrzucanie obciążenia](./backpressure)
- [`core.net.proxy`](/pl/docs/stdlib/proxy)
- [`core.net.quic`](/pl/docs/stdlib/net/quic/), [`core.net.tls13`](/pl/docs/stdlib/net/tls/), [`core.net.http2`](/pl/docs/stdlib/http2), [`core.net.http3`](/pl/docs/stdlib/net/http3/)
