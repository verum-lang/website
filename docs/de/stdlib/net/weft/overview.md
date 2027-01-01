---
sidebar_position: 1
title: "Weft — verifizierbares Server-Framework"
description: "Service / Layer / Handler / Router, Transporte, Routen mit Verfeinerungstypen, Supervisor-Integration, deterministische Simulation, WASM-Filter und SPIFFE-Identität."
status: partial
status_detail: "Die Umbrella-Suite core-tests/net/weft und dedizierte Untermodulsuiten (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) bestehen unter dem Interpreter; durchgängiger nativer Listener-/Shutdown-Betrieb und AOT-Parität erfordern eine gesonderte Validierung."
locale: "de"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/de/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Weft-Server-Framework {#core-net-weft-weft-server-framework}

Weft (**Ring 5 — domain** in `core/rings.toml`) ist Verums typisiertes
HTTP-Server- und Middleware-Framework. Es kombiniert komponierbare
`Service`/`Layer`-Pipelines und Radix-Tree-Routing mit prädikatgeprüfter
Pfadvalidierung (`refined_routes`), reiner Verum-SPIFFE-JWT-SVID- und
-X.509-SVID-Authentifizierung (`spiffe`), vom Compiler abgeleiteten
Berechnungseigenschaften auf Middleware, Überwachung im OTP-Stil
(`core.runtime.supervisor`) sowie abbruchbewussten verbindungsbezogenen
Pipelines mit Nursery-umschlossenen Anfragefristen (`core.net.weft.timeout`).

:::caution{title="Abdeckung von Listener und Herunterfahren"}
Fokussierte Interpreter- und native Kontrollen bewahren den gespeicherten Zustand
über `Shared<AtomicBool>` und `Shared<AtomicInt>`. Diese atomaren Prüfungen
belegen keinen vollständigen Listener-, Abbruch- oder Herunterfahr-Lebenszyklus.

Interpreter-HTTP-Kontrollen decken binäre Antworten, Header-Fristen und
Abbruch vor dem Lesen ab. Die Lebensdauer von Mutex-Guards bleibt unvollständig,
und native Abbruchpropagierung sowie durchgängiges Serving erfordern eine
gesonderte Validierung. Behandeln Sie die unten aufgeführten APIs als Verträge
unter diesen Einschränkungen; siehe
[Async-Backend-Abdeckung](/de/docs/stdlib/async#backend-coverage) und
[Guard-Lebensdauer](/de/docs/language/async-concurrency#mutex-rwlock).
:::

## Eine Weft-Komponente wählen {#choosing-a-weft-component}

| Bedarf | Untermodul | Primäre API |
| --- | --- | --- |
| HTTP-Methoden, Pfadparameter, verschachtelte Präfixe und Fallbacks routen | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Pfadparameter gegen Compilezeit-/Laufzeit-Verfeinerungen validieren | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Typisierte Handler, Extraktoren und Antwort-Payloads erstellen | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Middleware-Schichten, Timeouts und Load Shedding komponieren | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| Workloads mit SPIFFE JWT-SVID / X.509-SVID authentifizieren | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Liveness-/Readiness-Prüfungen und Telemetrie bereitstellen | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Server deterministisch ohne echte Sockets oder Systemuhren testen | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Architekturpyramide {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  ANWENDUNG         Benutzercode: Handler, DI, Logik      |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + Extraktoren|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOKOLL         HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  VERBINDUNG        Transport + FSM + CancellationToken   |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REAKTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   ÜBERWACHUNG       Supervisor-Baum umschließt L0..L5     |
+-------------------------------------------------------------+
```

Überwachung (`S`) ist orthogonal: Jeder Knoten von L0 (Reaktor) bis L6
(Anwendung) kann ein überwachtes Kind eines OTP-Baums sein, der in `fn main()`
deklariert wird.

## Modulübersicht {#module-map}

Alle unten stehenden Untermodule werden vom Umbrella `core.net.weft` re-exportiert
(zusammen mit `core.net.http.{Response, StatusCode, Method, Headers, Version}`):

### Zentrale Anfrage-, Routing- und Pipeline-Module {#core-request-routing-pipeline-modules}

| Untermodul | Eigene Seite | Zentrale Typen & Funktionen |
| --- | --- | --- |
| `core.net.weft.service` | [Service & Layer](./service) | `Service<Req, Resp>`, affines `Permit`, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Fehlermodell](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Handler & Extraktoren](./handler) | `WeftRequest`, `Handler`, `Middleware`, affines `Next`, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Router](./router) | Radix-Tree-`Router`: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Verfeinerte Routen](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Transport](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, konkrete `TcpStream`-Impl |
| `core.net.weft.connection` | [Connection](./connection) | `ConnectionConfig`, `ConnError`, HTTP/1.1-Keep-Alive-/-Chunked-Pipeline (`serve_http1`) |
| `core.net.weft.listener` | [Listener](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Backpressure](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Backpressure](./backpressure) | `AdaptiveConcurrencyLayer` (Vegas-Algorithmus) |
| `core.net.weft.spiffe` | [SPIFFE-Identität](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Simulationstests](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Anwendungs-, Protokoll-, Telemetrie- und Ressourcenmodule {#application-protocol-telemetry-resource-modules}

| Untermodul | Rolle | Zentrale öffentliche API |
| --- | --- | --- |
| `core.net.weft.app` | Überwachter App-Builder | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Antwort-Builder | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Typisierte JSON-Extraktion | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Anfragefristen | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | TLS-1.3-Serving | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` über `core.net.tls` |
| `core.net.weft.http2` | HTTP/2-Klartext / Framing | `Http2Limits` (Rapid-Reset-Obergrenzen), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (Prior-Knowledge-h2c-Gerüst; antwortet derzeit mit `501`) |
| `core.net.weft.http3` / `h3` | HTTP/3- & QUIC-Serving | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | 0-RTT-Replay-Abwehr | `ZeroRttGateLayer` (standardmäßig `ZeroRttPolicy.SafeMethodsOnly`: lässt sichere Methoden zu, weist nicht-sichere Early-Data-Anfragen mit HTTP 425 ab; `RejectAll` weist alle ab) |
| `core.net.weft.websocket` | WebSocket-Server | RFC-6455-Handshake, Continuation-Reassemblierung, Auto-PONG, Close-Echo, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | Connect- / gRPC-kompatibles RPC | 17 Statuscodes mit HTTP-Abbildung, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Liveness- & Readiness-Prüfungen | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Verteiltes Tracing | W3C-Trace-Context-Propagierung, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Metriken & OTLP-Export | Prometheus-Text-Registry, Standard-RPS-/Latenz-/Verbindungsmetriken, OTLP/HTTP+JSON-Push-Exporter |
| `core.net.weft.arena_pool` | Anfragebezogene Arena-Leases | `ArenaPool.acquire()` -> RAII-`ArenaLease`, das beim Drop zurückgesetzt wird und die CBGR-Generation erhöht |
| `core.net.weft.bufpool` | Byte-Slabs mit festen Slots | `BufferPool`, affines `BufferHandle`, `build_iovecs()`, optionale Linux-`io_uring`-Fixed-Buffer-Registrierung |
| `core.net.weft.io_uring_accept` | Wahl der Accept-Strategie | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | WebAssembly-Filter-Hook | `WasmFilter.load_from_bytes` validiert Headerlänge und Wasm-Magic und leitet Anfragen weiter; Modulausführung und Ressourcenlimits sind noch nicht verfügbar |

Für Reverse-Proxy-Resilienzprimitive (`UpstreamPool`, `ActiveHealthChecker`,
`LbPool`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter`) siehe
[`core.net.proxy`](/de/docs/stdlib/proxy).

## Liveness und Readiness (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` gibt Liveness- und Readiness-Handler zurück.
Liveness liefert HTTP 200 mit Body `ok`. Readiness liefert HTTP 200, wenn jede
registrierte `ReadinessCheck` (`is_ready()`, `name()`) besteht und jedes
gebundene Shutdown-Token aktiv ist; andernfalls liefert es HTTP 503 mit Namen
und Status jeder Prüfung in Registrierungsreihenfolge (während des
Herunterfahrens mit Präfix `draining=true`).

`readiness.add(check)` registriert eine Abhängigkeit (der Mutex wird vor dem
Abfragen der Prüfungen freigegeben, damit ausgesetzte Probes Registrierungen
nicht blockieren). `clone_handle()` teilt den Zustand, und
`bind_to_shutdown(&token)` beginnt sofort mit der Beobachtung von `token`.

## Schnellstart {#quick-start}

Konstruieren Sie typisierte Antworten, verfeinerte Pfadvalidatoren und Middleware-Schichten im Prozess, ohne einen aktiven Port zu binden:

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

## Hello World {#hello-world}

```verum
// Konfigurieren Sie `[runtime] async_scheduler = "work_stealing"` in verum.toml.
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

:::note{title="HTTP-Antworten in Weft konstruieren"}
`core.net.weft` re-exportiert `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Konstruieren Sie Antworten mit `Response.new(status)` plus `.status(...)` / `.body(...)` / `.header(...)` oder mit den freien Funktionen aus `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response` selbst besitzt keine statischen Konstruktoren `Response.ok(...)` oder `Response.text(...)` (nicht zu verwechseln mit `core.net.h3.request.H3Response`).
:::

## REST-API mit DI, Validierung und Middleware {#rest-api-with-di-validation-and-middleware}

Komponieren Sie `Layer`-Implementierungen mit `.wrap(...)` um einen `Router` (oder `ServiceBuilder.new(router).layer(&layer).build()`, wobei `.layer` `&L` per Referenz übernimmt):

```verum
// Konfigurieren Sie `[runtime] async_scheduler = "work_stealing"` in verum.toml.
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
        // Antwort-JSON über `resp_json(...)` serialisieren (`Json<T>` ist ein
        // `FromRequest`-Eingabe-Extraktor, kein Antwort-Wrapper).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// Stellen Sie `Config` an der Anwendungswurzel bereit (z. B. `provide Config = ...;`),
// bevor Sie `serve_api().await` aufrufen.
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

## Fünf herausragende Fähigkeiten {#five-distinguishing-capabilities}

### 1. Pfadvalidierung mit Verfeinerungstypen {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` paart `PathRefinement<T>`-Regeln (`int_between`,
`text_one_of`, `slug` oder eigene Prädikate) mit `refined_path_int` und
`refined_path_text`:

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

### 2. Eigenschaftsgeprüfte Middleware {#2-property-checked-middleware}

Berechnungseigenschaften (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`,
`FFI`) werden vom Compiler abgeleitet. Middleware-Kompositionslogik wie
`TracingLayer.wrap` bleibt `Pure` — versteckte E/A innerhalb von `wrap`
erweitert ihre Eigenschaftsmenge und wird zur Compilezeit abgefangen.

### 3. Anfragebezogene Arena-Leases und feste Pufferpools {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()` gibt ein `ArenaLease` zurück, dessen `arena_mut()` die Arena für die Lebensdauer des Leases ausleiht. Das Verwerfen eines Leases setzt belegte Bytes zurück, erhöht die CBGR-Generation und gibt die Arena an die Freiliste zurück (oder gibt Burst-Arenen oberhalb der Kapazität frei).
- **`BufferPool`**: besitzt einen festen, mit Nullen initialisierten Byte-Slab (positive Slot-Anzahl, jeder Slot ≥ 4096 Bytes) und vergibt affine `BufferHandle`-Leases (`acquire()` liefert `Maybe.None` bei Erschöpfung; Verwerfen gibt den Slot zurück). `handle.slot()` meldet Byte-Offset und -Länge, `handle.write_at(data)` kopiert in den Slot, und `build_iovecs()` liefert Deskriptoren in aufsteigender Offset-Reihenfolge für Fixed-Buffer-I/O.

### 4. Überwachungsbaum als Wurzelarchitektur {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` stellt OTP-Strategien (`OneForOne`, `OneForAll`,
`RestForOne`) mit typisierten `ChildSpec`-Definitionen bereit und vermeidet
Ad-hoc-Panic-Wiederherstellung um Worker-Schleifen (`JoinError.Panicked`).

### 5. Abbruchbegrenzte Verbindungen und Nursery-umschlossene Timeouts {#5-nursery-scoped-connections}

Angenommene Verbindungen laufen in gestarteten verbindungsbezogenen Tasks, die
über jede Lesefrist hinweg das `CancellationToken` und das Drain-Flag des
Listeners teilen, während das anfragebezogene `TimeoutLayer`
(`core.net.weft.timeout`) Handler innerhalb eines `core.async.nursery`-Scopes
ausführt, sodass Anfragefristen Kind-Tasks sauber unterbrechen.

## Leistungsziele {#performance-targets}

| Workload | Ziel |
| --- | --- |
| Klartext-RPS (1 Kern, 1 Verb.) | >= 180k RPS |
| Klartext-RPS (56 Kerne, 5000 Verb.) | >= 20 M RPS |
| Echo-TCP-Latenz p50 / p99 | <= 20 µs / <= 80 µs |
| TLS-1.3-Handshake (kalt) | <= 2,5 ms |
| TLS-1.3-Wiederaufnahme (0-RTT) | <= 500 µs |
| HTTP/2-Multiplex (1000 Streams) | >= 1,5 M req/s |
| WebSocket-Fan-out (100k Subs, 1 Msg/s) | <= 50 ms p99 Ende-zu-Ende |
| Speicher pro ruhender Verbindung | <= 8 KB |
| Geordneter Neustart bei 1M req/s | 0 verworfene Anfragen |

## Konformitätsstatus {#conformance-status}

Die Weft-Umbrella-Suite und ihre 11 Untermodulsuiten werden unter
[core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft)
geführt (**partial** — die Interpreter-Konformität besteht für die Umbrella-
und die Untermodulsuiten; durchgängiges natives Serving und AOT-Parität
erfordern eine gesonderte Validierung). Siehe den
[Leitfaden zur Netzwerkverifikation](/de/docs/verification/networking) für
Backend- und Protokoll-spezifische Einschränkungen.

## Hinweis zu Stufe-0-Interpreter-Netzwerken {#tier-0-interpreter-networking-note}

Der Interpreter stellt für einfache Stufe-0-Skripte die Intrinsics
`__tcp_*_raw` und `__udp_*_raw` auf Basis von OS-Sockets in einer
synthetischen FD-Registry bereit. Der vollständige Weft-Stack über
`core.net.tcp` und die asynchrone I/O-Engine zielt auf AOT-Kompilierung ab;
Stufe-0-Syscall-Emulation (`accept4`/`read`/`write` über `syscall_raw`) steht
nicht zur Verfügung.

## Siehe auch {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Handler & FromRequest-Extraktoren](./handler)
- [Router](./router)
- [Pfadparameter validieren](./refined_routes)
- [Backpressure & Load Shedding](./backpressure)
- [`core.net.proxy`](/de/docs/stdlib/proxy)
- [`core.net.quic`](/de/docs/stdlib/net/quic/), [`core.net.tls13`](/de/docs/stdlib/net/tls/), [`core.net.http2`](/de/docs/stdlib/http2), [`core.net.http3`](/de/docs/stdlib/net/http3/)
