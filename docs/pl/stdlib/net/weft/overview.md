---
sidebar_position: 1
title: Weft — weryfikowalny framework serwerowy
description: Service / Layer / Handler / Router, transporty, trasy z typami uściślającymi, integracja z nadzorcą, deterministyczna symulacja, filtry WASM, tożsamość SPIFFE. Framework serwerowy Verum.
locale: "pl"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "1b631d6780e2e25e"
slug: "/pl/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (od tkackiego wątku — *weft* — poprzecznej nici splatającej osnowę w tkaninę) to framework serwerowy języka Verum. Łączy komponowalne warstwy usług i routing z trasami o typach uściślających, sprawdzaniem własności obliczeniowych w oprogramowaniu pośredniczącym (middleware), automatami stanów protokołów z typami zależnymi, nadzorem w stylu OTP oraz strukturalnie współbieżnymi strukturami `nursery` dla połączeń.

:::caution{title="Zakres obsługi nasłuchu (listener) i zamykania"}

Ukierunkowane testy kontrolne interpretera i kodu natywnego zachowują przechowywane wartości poprzez `Shared<AtomicBool>` oraz `Shared<AtomicInt>`. Te kontrole atomowe nie dowodzą kompletnego cyklu życia nasłuchu, anulowania ani zamykania.

Testy kontrolne HTTP w interpreterze obejmują odpowiedzi binarne, terminy (deadlines) dla nagłówków oraz anulowanie przed odczytem. Czas życia strażnika muteksu pozostaje niepełny, a natywne propagowanie anulowania oraz pełna obsługa żądań end-to-end wymagają oddzielnej walidacji. Poniższe interfejsy API należy traktować jako kontrakty podlegające tym ograniczeniom; zobacz [pokrycie backendów async](/pl/docs/stdlib/async#backend-coverage) oraz [czas życia strażnika](/pl/docs/language/async-concurrency#mutex-rwlock).
:::

Ta strona stanowi odniesienie nawigacyjne dla frameworka. Każda sekcja przyporządkowuje dany obszar funkcjonalny do implementującego go modułu `core/net/weft/*.vr`.

## Piramida architektoniczna {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APLIKACJA         kod użytkownika: handlery, DI, logika |
+-------------------------------------------------------------+
| L5  HANDLER/EXTRACT   async fn(...) using [...] + ekstraktory|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOKÓŁ          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  POŁĄCZENIE        nursery opakowujące Transport + FSM   |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REAKTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   NADZÓR            drzewo nadzorców obejmuje L0..L5      |
+-------------------------------------------------------------+
```

Warstwa `S` nie jest kolejnym poziomem, lecz osią ortogonalną: dowolny węzeł od L0 (reaktor) do L6 (logika biznesowa) może być nadzorowanym potomkiem drzewa OTP. Drzewo jest opisane deklaratywnie w głównej funkcji `fn main()` i weryfikowane przez typy w czasie kompilacji.

## Mapa modułów {#module-map}

| Moduł | Plik | Przeznaczenie |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + warstwa `Identity`. |
| `error` | `core/net/weft/error.vr` | Protokół `IntoResponse`, taksonomia `WeftError`, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Wolne funkcje budujące odpowiedzi: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, protokół `Handler`, ekstraktory (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Ekstraktor `Json<T>` z pięcioma bramkami (content-type / limit rozmiaru / UTF-8 / parsowanie / materializacja) oraz protokół `JsonDeserialize<T>`. |
| `router` | `core/net/weft/router.vr` | Router oparty na drzewie radix: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | Protokół dupleksu bajtowego `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until` oraz ogólna implementacja dla `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | Potok HTTP/1.1 na poziomie połączenia (keep-alive, wejście porcjowane chunked, terminy, drenowanie, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` oraz pętla akceptowania, protokół `ConnectionRunner`, `PlainHttp1Runner`, `SO_REUSEPORT`, dwufazowe zamykanie. |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`, `IoUringAcceptStrategy`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy`. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)` oraz `child_spec()` do integracji z nadzorcą. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, ponownie wykorzystujące `core.net.tls`. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (rygorystyczne wartości domyślne przeciw Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, postkwantowe hybrydowe domyślne ustawienia TLS. |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`, `WarpH3Server<H>`, `WarpRequestHandler<H>` — adapter serwera HTTP/3 nad `core.net.h3.server`. |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | Niezależne od transportu funkcje pomocnicze konwersji HTTP/3 (`h3_to_weft_request`, `weft_to_h3_response`, `error_to_h3_response`). |
| `h3_priority` | `core/net/weft/h3_priority.vr` | Rozszerzalne priorytety RFC 9218 — pilność 0..7 + flaga przyrostowa (`PrioritySlot`, `extract`, `header_is_valid`). |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` stosuje politykę wobec żądań oznaczonych jako dane wczesne (early data). Odrzucone żądania domyślnie otrzymują HTTP 425. Przekazane żądania zachowują typ błędu wewnętrznego handlera. |
| `websocket` | `core/net/weft/websocket.vr` | Pełne uzgadnianie RFC 6455, ponowne składanie CONT, automatyczny PONG, echo Close, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (zgodne na poziomie przewodowym z gRPC) — 17 kodów statusu plus mapowanie HTTP oraz `rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Dzierżawa areny na żądanie z resetem RAII przy zwalnianiu; unieważnianie generacyjne w czasie O(1) wspierane przez CBGR. |
| `bufpool` | `core/net/weft/bufpool.vr` | Pula buforów bajtowych o stałych slotach (`BufferPool`, afiniczny `BufferHandle`) ze wsparciem dla `register_with_iouring` / `unregister_iouring` na Linuksie oraz zwykłymi slotami puli na innych platformach docelowych. |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (przyjmowanie według czasu oczekiwania), sprawiedliwa względem najemców warstwa `WfqLayer`. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — port algorytmu Vegas. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` propagujące termin (deadline) na poziomie żądania. |
| `tracing` | `core/net/weft/tracing.vr` | Propagacja W3C Trace Context, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Rejestr w formacie tekstowym Prometheusa, standardowe metryki RPS / histogram opóźnień / liczba połączeń. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | Eksporter wypychający OTLP/gRPC + OTLP/HTTP+JSON, zaczepy próbkowania ogonowego (tail-based sampling), dołączanie egzemplarzy. |
| `health` | `core/net/weft/health.vr` | Aktywność (liveness), zarejestrowane kontrole gotowości (readiness) i tokeny zamykania. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` plus fabryki (`int_between`, `text_one_of`, `slug`) oraz ekstraktory (`refined_path_int`, `refined_path_text`). |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Prymitywy deterministycznego testowania symulacyjnego — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` sprawdza minimalną długość nagłówka i magiczną sygnaturę Wasm. Warstwa zlicza wywołania i przekazuje każde żądanie do wewnętrznego handlera, zachowując jego typ błędu. Wykonywanie modułów i egzekwowanie limitów zasobów nie są dostępne. |

**Łącznie:** 33 podmoduły weft reeksportowane przez `core/net/weft/mod.vr` oraz `core/net/proxy/` — zestaw zwrotnego proxy L7 (zobacz niżej).

## Aktywność (liveness) i gotowość (readiness) {#liveness-and-readiness}

`health_handlers(readiness)` tworzy handler aktywności oraz handler gotowości. Aktywność zwraca HTTP 200 z treścią `ok`. Gotowość zwraca 200, gdy wszystkie zarejestrowane kontrole zakończą się pomyślnie i każdy powiązany token anulowania jest aktywny. Zwraca 503, gdy któraś kontrola zawiedzie lub rozpocznie się zamykanie.

Zależność rejestruje się za pomocą `readiness.add(check)`. Kontrola implementuje `ReadinessCheck`, udostępniając `is_ready()` dla bieżącego stanu oraz `name()` na potrzeby diagnostyki. Odpowiedź gotowości próbkuje każdą kontrolę jednokrotnie. Jej treść tekstowa wymienia nazwę i wynik każdej kontroli w kolejności rejestracji. Kontrola dodana w trakcie sondowania bierze udział w kolejnym sondowaniu. Rejestr zwalnia swój muteks przed wywołaniem kontroli, dzięki czemu zawieszona kontrola aplikacji może współistnieć z nowymi rejestracjami.

`clone_handle()` współdzieli rejestracje oraz stan zamykania. `bind_to_shutdown(&token)` natychmiast rozpoczyna obserwację tego tokenu, w tym wtedy, gdy został już anulowany. Odpowiedź podczas drenowania zaczyna się od `draining=true`. Zarejestrowana implementacja musi posiadać na własność dane potrzebne po powrocie funkcji rejestrującej.

## `core.net.proxy` — zestaw zwrotnego proxy L7 {#core-net-proxy-l7-reverse-proxy-kit}

| Plik | Przeznaczenie |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Pula ponownego użycia połączeń z polityką wycofywania. |
| `core/net/proxy/health_check.vr` | Aktywne i pasywne sondowanie przez `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Random / Weighted Least-Conn. |
| `core/net/proxy/circuit_breaker.vr` | Trzystanowy wyłącznik w stylu Hystrix. |
| `core/net/proxy/retry.vr` | Ograniczone ponawianie z budżetem. |
| `core/net/proxy/rate_limit.vr` | Wiadro tokenów świadome najemców. |

## Hello world w 20 linijkach {#hello-world-in-20-lines}

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()` i `resp_text(...)` znajdują się w `core.net.weft.response_ext`
    // i opakowują `Response.new(StatusCode.ok())`.
    resp_ok()
}

// Parametry ścieżki odczytuje się z `WeftRequest` (`path_param`, `path_param_int`,
// `query_param`) lub przez pomocnicze ekstraktory w `core.net.weft.handler`
// (`path_text`, `path_int`).
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) => resp_text(f"Hello, {name}!"),
        Maybe.None       => resp_text("no name"),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` zwraca `Result<Server<H>, Text>` — rozpakuj przed wywołaniem `serve`.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Jaki typ `Response` zwraca handler Weft"}

`core/net/weft/mod.vr` reeksportuje `core.net.http`:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Odpowiedzi należy konstruować za pomocą metod budujących `core.net.http.Response` — `Response.new(status)`, `.status(code)`, `.body(bytes)`, `.header(name, value)` ze `StatusCode.ok()` — albo za pomocą wolnych funkcji z `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). Sam typ `Response` nie posiada statycznych konstruktorów `Response.ok(...)` ani `Response.text(...)`; nie należy go mylić z `H3Response.ok(body)` w `core.net.h3.request`, który jest osobnym typem odpowiedzi HTTP/3 przyjmującym `List<Byte>`.
:::

## REST API z DI, walidacją i błędami {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` jest typem parametru `SupervisorHandle.root`;
// zaimportuj go z `core.runtime.supervisor`.
mount core.runtime.supervisor.{SupervisorConfig};
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

context Database {
    async fn find(id: UserId) -> Maybe<User>;
    async fn save(user: User) -> Result<UserId, DbError>;
}

type ApiError is
    | NotFound | Validation(Text) | Internal(Text) | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            // `resp_bad_request()` nie przyjmuje argumentów; dołącz treść poprzez
            // `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(req: WeftRequest)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    let raw_id = match req.path_param_int(&"id") {
        Maybe.Some(n) if n >= 1 => n,
        _ => return Result.Err(ApiError.Validation("id must be >= 1")),
    };
    let id: UserId = raw_id;
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Maybe.Some(u) => Result.Ok(Json { inner: u }),
        Maybe.None    => Result.Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` należy do `ServiceBuilder`, a nie do `Router`: router jest
    // najbardziej wewnętrzną usługą, a budowniczy go opakowuje.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle` to konkretny uchwyt nadzorcy (`root` dla szczytu
    // drzewa, `new` dla poddrzewa).
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    root.supervise(
        || PgAdapter.connect(&PgConfig.new(
               Config.get_or("db.host", "localhost"),
               5432,
               Config.get_or("db.user", "app"),
               Config.get_or("db.password", ""),
               Config.get_or("db.name", "app"),
           )),
        ChildSpec.permanent("db"),
    ).await?;
    root.supervise(
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Pięć wyróżniających możliwości {#five-distinguishing-capabilities}

Te pięć filarów architektonicznych łączy się w jednym frameworku serwerowym:

### 1. Trasy z typami uściślającymi {#1-refinement-typed-routes}

`core.net.weft.refined_routes` łączy ekstrakcję przechwyconych segmentów URL z typami uściślającymi języka Verum poprzez `PathRefinement<T>`, konstruktory fabrykujące (`int_between`, `text_one_of`, `slug`) oraz sprawdzane ekstraktory (`refined_path_int`, `refined_path_text`):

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
    // Po ekstrakcji dalszy kod polegający na `ValidApiVersion` i
    // `UserId` spełnia predykaty uściślające statycznie.
    serve_user(version, id).await
}
```

### 2. Middleware z typowaniem efektów {#2-effect-typed-middleware}

Własności obliczeniowe (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`) są wywnioskowywane przez kompilator. `TracingLayer` musi być `Pure` w swojej logice kompozycji — po cichu wykonane zapytanie do bazy danych wewnątrz `wrap` wycieka do zbioru własności obliczeniowych i zostaje odrzucone w czasie kompilacji.

### 3. Dzierżawy aren żądań {#3-request-arena-leases}

`ArenaPool.acquire()` zwraca `ArenaLease`. Klony puli współdzielą tę samą listę wolnych aren oraz liczniki. Dzierżawa jest właścicielem swojej areny, a `arena_mut()` zapożycza ją na czas życia tej dzierżawy.

Zwolnienie dzierżawy resetuje zajętą przestrzeń i zwiększa jej generację. Jeśli na liście wolnych aren jest miejsce, kolejne żądanie może ponownie wykorzystać tę arenę. Pozyskanie areny przy pustej liście tworzy kolejną arenę i zwiększa `bursts_total()`. Pula niszczy nadmiarowe areny w miarę zwracania ich dzierżaw.

#### Dzierżawy stałych buforów {#fixed-buffer-leases}

`BufferPool` jest właścicielem jednej stałej, wyzerowanej alokacji bajtowej. Skonfigurowana liczba slotów musi być dodatnia, każdy slot musi pomieścić co najmniej 4096 bajtów, a całkowity rozmiar musi mieścić się w `Int`. `acquire()` zwraca `Maybe.None`, gdy wszystkie sloty są wydzierżawione. Zwolnienie uchwytu ponownie udostępnia jego slot.

Pula wydaje jeden afiniczny `BufferHandle` dla każdego pozyskanego slotu. Przypisanie uchwytu do innego wiązania przenosi dzierżawę. Zapożycz go, aby podejrzeć slot lub do niego zapisać. Gdy właściciel opuści zakres, slot ponownie staje się dostępny.

`BufferHandle.slot()` podaje przesunięcie bajtowe i długość w alokacji. `handle.write_at(data)` kopiuje dane z wycinka wejściowego na początek slotu i zwraca liczbę skopiowanych bajtów, maksymalnie do długości slotu. Przyjmuje referencję współdzieloną do uchwytu. Wywołujący może ponownie użyć lub zmienić dane wejściowe po skopiowaniu. `build_iovecs()` zwraca po jednym deskryptorze na slot w rosnącej kolejności przesunięć. Utrzymuj pulę przy życiu, dopóki operacje I/O korzystające z tych deskryptorów są aktywne. Na Linuksie wyrejestruj stałe bufory z tego samego sterownika przed zwolnieniem puli.

### 4. Drzewo nadzorców jako architektura główna {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` dostarcza pełne strategie OTP (`OneForOne` / `OneForAll` / `RestForOne`) wraz z bezpiecznym typowo API `ChildSpec`. Poza ekosystemem BEAM większość frameworków serwerowych opiera się na ręcznym odzyskiwaniu po panice (takim jak `JoinError::Panic` w Tokio w języku Rust; własnym wariantem w Verum jest `JoinError.Panicked`).

### 5. Połączenia w zakresie `nursery` {#5-nursery-scoped-connections}

Połączenie jest strukturą `core.async.nursery`. Wszystkie powiązane zadania (czytnik, pisarz, heartbeat, multipleksacja na strumień) są jego potomkami. Drzewo anulowania z konstrukcji uniemożliwia osieroconym zadaniom przeżycie samego połączenia.

## Cele wydajnościowe {#performance-targets}

| Obciążenie | Cel |
|---|---|
| RPS dla zwykłego tekstu (1 rdzeń, 1 poł.) | >= 180k RPS |
| RPS dla zwykłego tekstu (56 rdzeni, 5000 poł.) | >= 20 M RPS |
| Opóźnienie echo TCP p50 / p99 | <= 20 us / <= 80 us |
| Uzgadnianie TLS 1.3 (zimne) | <= 2.5 ms |
| Wznawianie TLS 1.3 (0-RTT) | <= 500 us |
| Multipleksacja HTTP/2 (1000 strumieni) | >= 1.5 M req/s |
| Rozgłaszanie WebSocket (100k subskrybentów, 1 wiad./s) | <= 50 ms p99 end-to-end |
| Pamięć na bezczynne połączenie | <= 8 KB |
| Łagodny restart przy 1M req/s | 0 utraconych |

## Status zgodności {#conformance-status}

Pokrycie jest rejestrowane według interfejsu API oraz backendu w [przewodniku weryfikacji sieciowej](/pl/docs/verification/networking) oraz w [inwentarzu zgodności](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md). Zestawy testów protokołów Weft, QUIC, TLS i HTTP mają różne otwarte ścieżki; pojedynczy procent zaliczeń dla całego frameworka ukryłby te różnice. Podczas oceny przykładów na tej stronie należy uwzględnić powyższe ograniczenia dotyczące nasłuchu i zamykania.

## Obsługa sieci w interpreterze Poziomu 0 {#tier-0-interpreter-networking}

Interpreter implementuje `__tcp_*_raw` oraz `__udp_*_raw` za pomocą gniazd systemowych przechowywanych w lokalnym dla wątku syntetycznym rejestrze deskryptorów plików. Skrypt może związać port i obsługiwać ruch poprzez te funkcje wbudowane (intrinsics):

```verum
mount core.intrinsics.runtime.os.{
    __tcp_listen_raw, __tcp_accept_raw,
    __tcp_recv_raw, __tcp_send_raw, __tcp_close_raw,
};

fn main() {
    let listen_fd = __tcp_listen_raw(7878);
    let conn_fd   = __tcp_accept_raw(listen_fd);
    let req       = __tcp_recv_raw(conn_fd, 4096);
    let _         = __tcp_send_raw(conn_fd, "HTTP/1.0 200 OK\r\n\r\nhello");
    __tcp_close_raw(conn_fd);
    __tcp_close_raw(listen_fd);
}
```

Pełny stos Weft — poprzez `core/net/tcp.vr` oraz warstwę asynchroniczną io-engine — wykonuje się w kompilacji AOT; emulacja wywołań systemowych Poziomu 0 (`accept4`, `read`, `write` poprzez `syscall_raw`) nie jest dostępna.

## Powiązana dokumentacja {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Handler i ekstraktory FromRequest](./handler)
- [Router](./router)
- [`stdlib/net/quic/`](/pl/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/pl/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/pl/docs/stdlib/http2)
- [`stdlib/net/http3/`](/pl/docs/stdlib/net/http3/)
