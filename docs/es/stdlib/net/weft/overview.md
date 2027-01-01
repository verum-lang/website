---
sidebar_position: 1
title: "Weft — framework de servidor verificable"
description: "Service / Layer / Handler / Router, transportes, rutas con tipos de refinamiento, integración con supervisores, simulación determinista, filtros WASM e identidad SPIFFE."
status: partial
status_detail: "La suite paraguas core-tests/net/weft y las suites dedicadas de submódulos (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) pasan bajo el intérprete; el servicio nativo de extremo a extremo del oyente y apagado y la paridad AOT requieren validación por separado."
locale: "es"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/es/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Framework de servidor Weft {#core-net-weft-weft-server-framework}

Weft (**Ring 5 — domain** en `core/rings.toml`) es el framework tipado de
servidor HTTP y middleware de Verum. Combina tuberías componibles
`Service`/`Layer` y enrutamiento por árbol radix con validación de rutas
comprobada mediante predicados (`refined_routes`), autenticación SPIFFE
JWT-SVID y X.509-SVID en Verum puro (`spiffe`), propiedades computacionales
inferidas por el compilador en el middleware, supervisión al estilo OTP
(`core.runtime.supervisor`) y tuberías por conexión conscientes de la cancelación con plazos límite por solicitud acotados por vivero (`core.net.weft.timeout`).

:::caution{title="Cobertura de oyente y apagado"}
Los controles focalizados del intérprete y nativos preservan el estado
almacenado mediante `Shared<AtomicBool>` y `Shared<AtomicInt>`. Estas
comprobaciones atómicas no establecen un ciclo de vida completo de oyente,
cancelación o apagado.

Los controles HTTP del intérprete cubren respuestas binarias, plazos límite de
cabeceras y cancelación antes de leer. El tiempo de vida del guardia de mutex
sigue incompleto, y la propagación de cancelación nativa y el servicio de
extremo a extremo requieren validación por separado. Trate las API siguientes
como contratos sujetos a esos límites; consulte
[cobertura de backends asíncronos](/es/docs/stdlib/async#backend-coverage) y
[tiempo de vida del guardia](/es/docs/language/async-concurrency#mutex-rwlock).
:::

## Cómo elegir un componente de Weft {#choosing-a-weft-component}

| Necesidad | Submódulo | API principal |
| --- | --- | --- |
| Enrutar métodos HTTP, parámetros de ruta, prefijos anidados y respaldos | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Validar parámetros de ruta frente a refinamientos en tiempo de compilación o ejecución | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Construir manejadores tipados, extractores y cargas útiles de respuesta | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Componer capas de middleware, plazos límite y descarte de carga | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| Autenticar cargas de trabajo con SPIFFE JWT-SVID / X.509-SVID | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Exponer sondas de actividad/disponibilidad y telemetría | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Probar servidores de forma determinista sin sockets reales ni relojes de pared | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Pirámide arquitectónica {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APPLICATION       código usuario: manejadores, DI, neg. |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractores|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        Transport + FSM + CancellationToken   |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       árbol supervisor envuelve L0..L5      |
+-------------------------------------------------------------+
```

La supervisión (`S`) es ortogonal: cualquier nodo desde L0 (reactor) hasta L6
(aplicación) puede ser un hijo supervisado de un árbol OTP declarado en
`fn main()`.

## Mapa de módulos {#module-map}

Todos los submódulos siguientes se reexportan desde el módulo paraguas
`core.net.weft` (junto con
`core.net.http.{Response, StatusCode, Method, Headers, Version}`):

### Módulos principales de solicitud, enrutamiento y tubería {#core-request-routing-pipeline-modules}

| Submódulo | Página dedicada | Tipos y funciones clave |
| --- | --- | --- |
| `core.net.weft.service` | [Service & Layer](./service) | `Service<Req, Resp>`, `Permit` afín, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Modelo de errores](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Manejador y extractores](./handler) | `WeftRequest`, `Handler`, `Middleware`, `Next` afín, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Enrutador](./router) | `Router` de árbol radix: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Rutas refinadas](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Transporte](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, implementación concreta de `TcpStream` |
| `core.net.weft.connection` | [Conexión](./connection) | `ConnectionConfig`, `ConnError`, tubería HTTP/1.1 keep-alive / fragmentada (`serve_http1`) |
| `core.net.weft.listener` | [Oyente](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Contrapresión](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Contrapresión](./backpressure) | `AdaptiveConcurrencyLayer` (algoritmo Vegas) |
| `core.net.weft.spiffe` | [Identidad SPIFFE](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Pruebas por simulación](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Módulos de aplicación, protocolo, telemetría y recursos {#application-protocol-telemetry-resource-modules}

| Submódulo | Función | API pública clave |
| --- | --- | --- |
| `core.net.weft.app` | Constructor de aplicaciones supervisadas | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Constructores de respuestas | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Extracción tipada de JSON | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Plazos límite por solicitud | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | Servicio TLS 1.3 | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` sobre `core.net.tls` |
| `core.net.weft.http2` | HTTP/2 en claro / entramado | `Http2Limits` (límites Rapid-Reset), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (andamiaje h2c de conocimiento previo; actualmente responde `501`) |
| `core.net.weft.http3` / `h3` | Servicio HTTP/3 y QUIC | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | Defensa contra repetición 0-RTT | `ZeroRttGateLayer` (`ZeroRttPolicy.SafeMethodsOnly` por defecto: admite métodos seguros y rechaza solicitudes de datos tempranos no seguros con HTTP 425; `RejectAll` las rechaza todas) |
| `core.net.weft.websocket` | Servidor WebSocket | Negociación RFC 6455, reensamblaje de continuaciones, auto-PONG, eco Close, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | RPC compatible con Connect / gRPC | 17 códigos de estado con mapeo HTTP, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Sondas de actividad y disponibilidad | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Trazado distribuido | Propagación de W3C Trace Context, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Métricas y exportación OTLP | Registro en texto Prometheus, métricas estándar RPS / latencia / conexión, exportador push OTLP/HTTP+JSON |
| `core.net.weft.arena_pool` | Concesiones de arena por solicitud | `ArenaPool.acquire()` -> `ArenaLease` RAII que reinicia y avanza la generación CBGR al descartarse |
| `core.net.weft.bufpool` | Losa de bytes de ranuras fijas | `BufferPool`, `BufferHandle` afín, `build_iovecs()`, registro opcional de búfer fijo `io_uring` en Linux |
| `core.net.weft.io_uring_accept` | Selección de estrategia de aceptación | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | Gancho de filtro WebAssembly | `WasmFilter.load_from_bytes` valida la longitud de cabecera y el número mágico Wasm y reenvía solicitudes; la ejecución de módulos y los límites de recursos aún no están disponibles |

Para primitivas de resiliencia de proxy inverso (`UpstreamPool`,
`ActiveHealthChecker`, `LbPool`, `CircuitBreakerLayer`, `RetryLayer`,
`RateLimiter`), consulte [`core.net.proxy`](/es/docs/stdlib/proxy).

## Actividad y disponibilidad (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` devuelve manejadores de actividad (*liveness*) y
disponibilidad (*readiness*). La actividad devuelve HTTP 200 con cuerpo `ok`. La
disponibilidad devuelve HTTP 200 cuando cada `ReadinessCheck` registrado
(`is_ready()`, `name()`) pasa y cada token de apagado vinculado está activo; en
caso contrario devuelve HTTP 503 con el nombre y estado de cada comprobación en
orden de registro (prefijado con `draining=true` durante el apagado).

`readiness.add(check)` registra una dependencia (el mutex se libera antes de
sondear las comprobaciones para que las sondas suspendidas no bloqueen los
registros). `clone_handle()` comparte estado y `bind_to_shutdown(&token)`
comienza inmediatamente a observar `token`.

## Inicio rápido {#quick-start}

Construya respuestas tipadas, validadores de rutas refinadas y capas de middleware en proceso sin vincular un puerto activo:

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

## Hola mundo {#hello-world}

```verum
// Configura `[runtime] async_scheduler = "work_stealing"` en verum.toml.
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

:::note{title="Construcción de respuestas HTTP en Weft"}
`core.net.weft` reexporta `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Construya respuestas con `Response.new(status)` más `.status(...)` / `.body(...)` / `.header(...)`, o con las funciones libres de `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response` en sí no tiene constructores estáticos `Response.ok(...)` ni `Response.text(...)` (no lo confunda con `core.net.h3.request.H3Response`).
:::

## API REST con DI, validación y middleware {#rest-api-with-di-validation-and-middleware}

Componga implementaciones de `Layer` alrededor de un `Router` con `.wrap(...)`
(o `ServiceBuilder.new(router).layer(&layer).build()`, donde `.layer` toma `&L`
por referencia):

```verum
// Configura `[runtime] async_scheduler = "work_stealing"` en verum.toml.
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
        // Serializa el JSON de respuesta mediante `resp_json(...)` (`Json<T>` es
        // un extractor de entrada `FromRequest`, no un envoltorio de respuesta).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// Proporciona `Config` en la raíz de la aplicación (por ejemplo, `provide Config = ...;`)
// antes de invocar `serve_api().await`.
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

## Cinco capacidades distintivas {#five-distinguishing-capabilities}

### 1. Validación de rutas con tipos de refinamiento {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` empareja reglas `PathRefinement<T>`
(`int_between`, `text_one_of`, `slug` o predicados personalizados) con
`refined_path_int` y `refined_path_text`:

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

### 2. Middleware verificado por propiedades {#2-property-checked-middleware}

El compilador infiere las propiedades computacionales (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`, `Spawns`, `FFI`). La lógica de composición del middleware
como `TracingLayer.wrap` permanece `Pure` — realizar E/S oculta dentro de `wrap`
expande su conjunto de propiedades computacionales y se detecta en tiempo de
compilación.

### 3. Concesiones de arena por solicitud y fondos fijos de búfer {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()` devuelve un `ArenaLease` cuyo
  `arena_mut()` toma prestada la arena durante la vigencia de la concesión.
  Descartar una concesión reinicia los bytes usados, avanza su generación CBGR y
  la devuelve a la lista libre (o libera arenas de ráfaga por encima de la
  capacidad).
- **`BufferPool`**: posee una losa fija de bytes inicializada a cero (conteo de
  ranuras positivo, cada ranura ≥ 4096 bytes) y entrega concesiones afines
  `BufferHandle` (`acquire()` devuelve `Maybe.None` cuando se agota; descartar
  devuelve la ranura). `handle.slot()` informa el desplazamiento en bytes y la
  longitud, `handle.write_at(data)` copia dentro de la ranura y
  `build_iovecs()` devuelve descriptores en orden ascendente de desplazamiento
  para E/S con búfer fijo.

### 4. Árbol de supervisión como arquitectura raíz {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` proporciona estrategias OTP (`OneForOne`, `OneForAll`,
`RestForOne`) con definiciones `ChildSpec` tipadas, evitando la recuperación ad
hoc de pánicos alrededor de bucles de trabajadores (`JoinError.Panicked`).

### 5. Conexiones acotadas por cancelación y plazos límite acotados por vivero {#5-nursery-scoped-connections}

Las conexiones aceptadas se ejecutan en tareas generadas por conexión que
comparten el `CancellationToken` del oyente y el indicador de drenado en cada
plazo límite de lectura, mientras que `TimeoutLayer` por solicitud
(`core.net.weft.timeout`) ejecuta los manejadores dentro de un ámbito
`core.async.nursery` para que los plazos límite de solicitud interrumpan
limpiamente las tareas hijas.

## Objetivos de rendimiento {#performance-targets}

| Carga de trabajo | Objetivo |
| --- | --- |
| RPS en texto plano (1 núcleo, 1 conexión) | >= 180k RPS |
| RPS en texto plano (56 núcleos, 5000 conexiones) | >= 20 M RPS |
| Latencia TCP Echo p50 / p99 | <= 20 µs / <= 80 µs |
| Handshake TLS 1.3 (en frío) | <= 2.5 ms |
| Reanudación TLS 1.3 (0-RTT) | <= 500 µs |
| Multiplexación HTTP/2 (1000 flujos) | >= 1.5 M req/s |
| Difusión WebSocket (100k suscriptores, 1 msg/s) | <= 50 ms p99 de extremo a extremo |
| Memoria por conexión inactiva | <= 8 KB |
| Reinicio elegante bajo 1M req/s | 0 descartadas |

## Estado de conformidad {#conformance-status}

La suite paraguas de Weft y sus 11 suites por submódulo se registran en
[core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft)
(**partial** — la conformidad en el intérprete pasa tanto en la suite paraguas
como en las suites por submódulo; el servicio nativo de extremo a extremo y la
paridad AOT requieren validación por separado). Consulte la
[guía de verificación de red](/es/docs/verification/networking) para conocer los
límites por backend y por protocolo.

## Nota de red del intérprete de Nivel 0 {#tier-0-interpreter-networking-note}

El intérprete expone los intrínsecos `__tcp_*_raw` y `__udp_*_raw` respaldados
por sockets del SO en un registro de descriptores sintéticos para scripts
simples de Nivel 0. La pila completa de Weft a través de `core.net.tcp` y el
motor de E/S asíncrona apunta a compilación AOT; la emulación de llamadas al
sistema en Nivel 0 (`accept4`/`read`/`write` mediante `syscall_raw`) no está
disponible.

## Véase también {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Manejador y extractores FromRequest](./handler)
- [Enrutador](./router)
- [Validación de parámetros de ruta](./refined_routes)
- [Contrapresión y descarte de carga](./backpressure)
- [`core.net.proxy`](/es/docs/stdlib/proxy)
- [`core.net.quic`](/es/docs/stdlib/net/quic/), [`core.net.tls13`](/es/docs/stdlib/net/tls/), [`core.net.http2`](/es/docs/stdlib/http2), [`core.net.http3`](/es/docs/stdlib/net/http3/)
