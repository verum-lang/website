---
sidebar_position: 1
title: "Weft — framework server verificabile"
description: "Service / Layer / Handler / Router, trasporti, rotte con tipi di raffinamento, integrazione del supervisore, simulazione deterministica, filtri WASM e identità SPIFFE."
status: partial
status_detail: "La suite ombrello core-tests/net/weft e le suite dedicate dei sottomoduli (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) passano sotto l'interprete; il servizio end-to-end nativo di listener/arresto e la parità AOT richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/it/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Framework server Weft {#core-net-weft-weft-server-framework}

Weft (**Ring 5 — domain** in `core/rings.toml`) è il framework server HTTP e middleware tipizzato di Verum. Combina pipeline componibili `Service`/`Layer` e instradamento ad albero radix con validazione dei percorsi controllata da predicati (`refined_routes`), autenticazione SPIFFE JWT-SVID e X.509-SVID in puro Verum (`spiffe`), proprietà computazionali inferite dal compilatore sui middleware, supervisione in stile OTP (`core.runtime.supervisor`) e pipeline per connessione sensibili alla cancellazione con timeout delle richieste delimitati in nursery (`core.net.weft.timeout`).

:::caution{title="Copertura di listener e arresto"}
Controlli mirati sull'interprete e sul backend nativo preservano lo stato memorizzato tramite `Shared<AtomicBool>` e `Shared<AtomicInt>`. Questi controlli atomici non stabiliscono un ciclo di vita completo per listener, cancellazione o arresto.

I controlli HTTP sull'interprete coprono risposte binarie, scadenze degli header e cancellazione prima della lettura. La durata di vita delle guardie mutex rimane incompleta, mentre la propagazione nativa della cancellazione e il servizio end-to-end richiedono una validazione separata. Tratta le API seguenti come contratti soggetti a tali limiti; vedi [copertura dei backend asincroni](/it/docs/stdlib/async#backend-coverage) e [durata di vita delle guardie](/it/docs/language/async-concurrency#mutex-rwlock).
:::

## Scegliere un componente Weft {#choosing-a-weft-component}

| Esigenza | Sottomodulo | API principale |
| --- | --- | --- |
| Instradare metodi HTTP, parametri di percorso, prefissi annidati e fallback | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Convalidare i parametri di percorso rispetto a raffinamenti a tempo di compilazione/esecuzione | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Costruire handler tipizzati, estrattori e payload di risposta | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Comporre layer di middleware, timeout e load shedding | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| Autenticare i carichi di lavoro con SPIFFE JWT-SVID / X.509-SVID | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Esporre sonde di liveness/readiness e telemetria | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Testare i server in modo deterministico senza socket reali né orologi di sistema | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Piramide architetturale {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APPLICAZIONE      codice utente: handler, DI, logica    |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + estrattori|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOLLO        HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNESSIONE       Transport + FSM + CancellationToken   |
+-------------------------------------------------------------+
| L1  TRASPORTO         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISIONE      albero di supervisori su L0..L5       |
+-------------------------------------------------------------+
```

La supervisione (`S`) è ortogonale: qualsiasi nodo da L0 (reactor) a L6 (applicazione) può essere un figlio supervisionato di un albero OTP dichiarato in `fn main()`.

## Mappa dei moduli {#module-map}

Tutti i sottomoduli seguenti sono riesportati dal modulo ombrello `core.net.weft` (insieme a `core.net.http.{Response, StatusCode, Method, Headers, Version}`):

### Moduli principali per richieste, instradamento e pipeline {#core-request-routing-pipeline-modules}

| Sottomodulo | Pagina dedicata | Tipi e funzioni chiave |
| --- | --- | --- |
| `core.net.weft.service` | [Service e Layer](./service) | `Service<Req, Resp>`, `Permit` affine, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Modello degli errori](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Handler ed estrattori](./handler) | `WeftRequest`, `Handler`, `Middleware`, `Next` affine, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Router](./router) | `Router` ad albero radix: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Rotte raffinate](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Trasporto](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, impl concreta per `TcpStream` |
| `core.net.weft.connection` | [Connessione](./connection) | `ConnectionConfig`, `ConnError`, pipeline HTTP/1.1 keep-alive / chunked (`serve_http1`) |
| `core.net.weft.listener` | [Listener](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Contropressione](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Contropressione](./backpressure) | `AdaptiveConcurrencyLayer` (algoritmo Vegas) |
| `core.net.weft.spiffe` | [Identità SPIFFE](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Test di simulazione](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Moduli applicativi, di protocollo, telemetria e risorse {#application-protocol-telemetry-resource-modules}

| Sottomodulo | Ruolo | API pubblica principale |
| --- | --- | --- |
| `core.net.weft.app` | Builder di app supervisionate | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Builder di risposte | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Estrazione JSON tipizzata | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Scadenze delle richieste | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | Servizio TLS 1.3 | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` su `core.net.tls` |
| `core.net.weft.http2` | HTTP/2 in chiaro / framing | `Http2Limits` (limiti Rapid-Reset), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (impalcatura h2c prior-knowledge; attualmente risponde `501`) |
| `core.net.weft.http3` / `h3` | Servizio HTTP/3 e QUIC | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | Difesa dal replay 0-RTT | `ZeroRttGateLayer` (`ZeroRttPolicy.SafeMethodsOnly` per impostazione predefinita: ammette i metodi sicuri, rifiuta le richieste early-data non sicure con HTTP 425; `RejectAll` le rifiuta tutte) |
| `core.net.weft.websocket` | Server WebSocket | Handshake RFC 6455, riassemblaggio di continuazione, auto-PONG, Close-echo, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | RPC compatibile Connect / gRPC | 17 codici di stato con mappatura HTTP, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Sonde di liveness e readiness | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Tracing distribuito | Propagazione W3C Trace Context, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Metriche ed esportazione OTLP | Registro testuale Prometheus, metriche standard RPS / latenza / connessioni, esportatore push OTLP/HTTP+JSON |
| `core.net.weft.arena_pool` | Affitti di arena per richiesta | `ArenaPool.acquire()` -> `ArenaLease` RAII che azzera e avanza la generazione CBGR al drop |
| `core.net.weft.bufpool` | Slab di byte a slot fissi | `BufferPool`, `BufferHandle` affine, `build_iovecs()`, registrazione opzionale di buffer fissi Linux `io_uring` |
| `core.net.weft.io_uring_accept` | Selezione della strategia di accept | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | Hook per filtri WebAssembly | `WasmFilter.load_from_bytes` convalida lunghezza dell'intestazione e magic Wasm e inoltra le richieste; esecuzione dei moduli e limiti di risorse non sono ancora disponibili |

Per le primitive di resilienza del reverse proxy (`UpstreamPool`, `ActiveHealthChecker`, `LbPool`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter`), consulta [`core.net.proxy`](/it/docs/stdlib/proxy).

## Liveness e readiness (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` restituisce gli handler di liveness e readiness. La liveness restituisce HTTP 200 con corpo `ok`. La readiness restituisce HTTP 200 quando ogni `ReadinessCheck` registrato (`is_ready()`, `name()`) supera il controllo e ogni token di arresto associato è attivo; altrimenti restituisce HTTP 503 con il nome e lo stato di ciascun controllo in ordine di registrazione (prefissato da `draining=true` durante l'arresto).

`readiness.add(check)` registra una dipendenza (il mutex viene rilasciato prima di interrogare i controlli in modo che sonde sospese non blocchino le registrazioni). `clone_handle()` condivide lo stato e `bind_to_shutdown(&token)` inizia immediatamente a osservare `token`.

## Avvio rapido {#quick-start}

Costruisci risposte tipizzate, validatori di percorso raffinati e layer di middleware in-process senza associare una porta attiva:

```verum
mount core.net.weft.{
    StatusCode, resp_ok, resp_text, resp_json,
    TimeoutLayer, LoadShedLayer,
    int_between, text_one_of,
};

fn main() {
    let ok = resp_ok();
    let txt = resp_text("hello weft".clone());
    let json = resp_json("{\"status\":\"ready\"}".clone());
    assert(ok.is_success());
    assert_eq(txt.status_code(), StatusCode.ok());
    assert_eq(json.status_code().code(), 200);

    let ver_rule = text_one_of("version", ["v1", "v2"]);
    let id_rule = int_between("id", 1, 1_000_000);
    let _timeout = TimeoutLayer.ms(5_000);
    let _shed = LoadShedLayer.with_retry_after(5);
    let _ = (ver_rule, id_rule);
}
```

## Hello world {#hello-world}

```verum
// Configura `[runtime] async_scheduler = "work_stealing"` in verum.toml.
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

:::note{title="Costruzione di risposte HTTP in Weft"}
`core.net.weft` riesporta `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Costruisci le risposte con `Response.new(status)` più `.status(...)` / `.body(...)` / `.header(...)`, oppure con le funzioni libere di `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response` di per sé non dispone di costruttori statici `Response.ok(...)` o `Response.text(...)` (non confonderlo con `core.net.h3.request.H3Response`).
:::

## API REST con DI, validazione e middleware {#rest-api-with-di-validation-and-middleware}

Componi le implementazioni di `Layer` attorno a un `Router` con `.wrap(...)` (oppure `ServiceBuilder.new(router).layer(&layer).build()`, dove `.layer` accetta `&L` per riferimento):

```verum
// Configura `[runtime] async_scheduler = "work_stealing"` in verum.toml.
mount core.net.weft.*;
mount core.context.standard.Config;
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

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
    async fn handle(&self, req: WeftRequest) -> Result<Response, ApiError> {
        let raw_id = match req.path_param_int(&"id") {
            Maybe.Some(n) if n >= 1 => n,
            _ => return Result.Err(ApiError.Validation("id must be >= 1")),
        };
        let id: UserId = raw_id;
        // Serializza il JSON della risposta tramite `resp_json(...)` (`Json<T>` è un
        // estrattore di input `FromRequest`, non un wrapper di risposta).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// Fornisci `Config` alla radice dell'applicazione (ad esempio, `provide Config = ...;`)
// prima di invocare `serve_api().await`.
async fn serve_api() -> Result<(), Text> using [Config] {
    let pg_cfg = PgConfig.new(
        Config.get_or("db.host", "localhost"),
        5432,
        Config.get_or("db.user", "app"),
        Config.get_or("db.password", ""),
        Config.get_or("db.name", "app"),
    );
    let _db = match PgAdapter.connect(&pg_cfg) {
        Result.Ok(conn) => conn,
        Result.Err(e)   => return Result.Err(f"postgres connect failed: {e}"),
    };

    let router = Router.new()
        .route("/users/:id", Method.Get, GetUserHandler);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let shed = LoadShedLayer.with_retry_after(5);
    let app = shed.wrap(timeout.wrap(tracing.wrap(router)));

    match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    }
}
```

## Cinque capacità distintive {#five-distinguishing-capabilities}

### 1. Validazione dei percorsi con tipi di raffinamento {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` abbina regole `PathRefinement<T>` (`int_between`, `text_one_of`, `slug`, o predicati personalizzati) con `refined_path_int` e `refined_path_text`:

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

### 2. Middleware verificati rispetto alle proprietà {#2-property-checked-middleware}

Le proprietà computazionali (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`) sono inferite dal compilatore. La logica di composizione dei middleware come `TracingLayer.wrap` rimane `Pure` — eseguire I/O nascosto dentro `wrap` espande il suo insieme di proprietà computazionali e viene intercettato a tempo di compilazione.

### 3. Affitti di arena per richiesta e pool di buffer fissi {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()` restituisce un `ArenaLease` il cui `arena_mut()` prende in prestito l'arena per la durata dell'affitto. Il drop di un affitto azzera i byte utilizzati, avanza la propria generazione CBGR e la restituisce alla lista libera (o libera le arene di picco oltre la capacità).
- **`BufferPool`**: possiede uno slab di byte fisso e inizializzato a zero (conteggio positivo di slot, ogni slot ≥ 4096 byte) e distribuisce affitti affini `BufferHandle` (`acquire()` restituisce `Maybe.None` quando esaurito; il drop restituisce lo slot). `handle.slot()` segnala offset in byte e lunghezza, `handle.write_at(data)` copia nello slot e `build_iovecs()` restituisce descrittori in ordine crescente di offset per I/O su buffer fissi.

### 4. Albero di supervisione come architettura radice {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` fornisce strategie OTP (`OneForOne`, `OneForAll`, `RestForOne`) con definizioni `ChildSpec` tipizzate, evitando il recupero ad hoc dei panic attorno ai cicli dei worker (`JoinError.Panicked`).

### 5. Connessioni delimitate dalla cancellazione e timeout delimitati in nursery {#5-nursery-scoped-connections}

Le connessioni accettate vengono eseguite in task per connessione generati che condividono il `CancellationToken` e il flag di drain del listener su ogni scadenza di lettura, mentre il `TimeoutLayer` per singola richiesta (`core.net.weft.timeout`) esegue gli handler all'interno di un ambito `core.async.nursery` affinché le scadenze delle richieste interrompano in modo pulito i task figli.

## Obiettivi prestazionali {#performance-targets}

| Carico di lavoro | Obiettivo |
| --- | --- |
| RPS in chiaro (1 core, 1 conn) | >= 180k RPS |
| RPS in chiaro (56 core, 5000 conn) | >= 20 M RPS |
| Latenza eco TCP p50 / p99 | <= 20 µs / <= 80 µs |
| Handshake TLS 1.3 (a freddo) | <= 2.5 ms |
| Ripresa TLS 1.3 (0-RTT) | <= 500 µs |
| Multiplex HTTP/2 (1000 stream) | >= 1.5 M req/s |
| Fan-out WebSocket (100k iscritti, 1 msg/sec) | <= 50 ms p99 end-to-end |
| Memoria per connessione inattiva | <= 8 KB |
| Riavvio controllato sotto 1M req/s | 0 scartate |

## Stato di conformità {#conformance-status}

La suite ombrello di Weft e le sue 11 suite per sottomodulo sono tracciate sotto [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) (**partial** — la conformità nell'interprete passa nella suite ombrello e nelle suite per sottomodulo; il servizio nativo end-to-end e la parità AOT richiedono una validazione separata). Vedi la [guida alla verifica del networking](/it/docs/verification/networking) per i limiti per backend e per protocollo.

## Nota sul networking nell'interprete di Livello 0 {#tier-0-interpreter-networking-note}

L'interprete espone gli intrinseci `__tcp_*_raw` e `__udp_*_raw` supportati da socket del sistema operativo in un registro di fd sintetici per semplici script di Livello 0. L'intero stack Weft attraverso `core.net.tcp` e il motore di I/O asincrono mira alla compilazione AOT; l'emulazione delle syscall al Livello 0 (`accept4`/`read`/`write` tramite `syscall_raw`) non è disponibile.

## Vedi anche {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Handler ed estrattori FromRequest](./handler)
- [Router](./router)
- [Validazione dei parametri di percorso](./refined_routes)
- [Contropressione e load shedding](./backpressure)
- [`core.net.proxy`](/it/docs/stdlib/proxy)
- [`core.net.quic`](/it/docs/stdlib/net/quic/), [`core.net.tls13`](/it/docs/stdlib/net/tls/), [`core.net.http2`](/it/docs/stdlib/http2), [`core.net.http3`](/it/docs/stdlib/net/http3/)
