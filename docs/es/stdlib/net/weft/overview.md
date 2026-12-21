---
sidebar_position: 1
title: "Weft — framework de servidor verificable"
description: "Service / Layer / Handler / Router, transportes, rutas con tipos de refinamiento, integración con supervisores, simulación determinista, filtros WASM, identidad SPIFFE. Framework web de Verum preparado para producción."
locale: "es"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "0253589144028864"
slug: "/es/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (de *weft* del tejedor — la trama transversal que une la urdimbre en
tela) es el framework de servidor de Verum. Está diseñado para ser ergonómico
como axum, de alto rendimiento como Pingora, resiliente como un Cowboy supervisado
por OTP — **y verificable**: rutas con tipos de refinamiento, middleware
verificado por efectos, máquinas de estados de protocolo con tipos dependientes y viveros
de conexión estructuralmente concurrentes.

:::caution{title="Cobertura de oyente y apagado"}

Los controles focalizados del intérprete y nativos preservan los valores almacenados mediante
`Shared<AtomicBool>` y `Shared<AtomicInt>`. Estas comprobaciones atómicas no
establecen un ciclo de vida completo de oyente, cancelación o apagado.

Los controles HTTP del intérprete cubren respuestas binarias, plazos límite de cabeceras y
cancelación antes de leer. El tiempo de vida del guardia de mutex sigue incompleto, y la
propagación de cancelación nativa y el servicio de extremo a extremo requieren validación
por separado. Trata las API siguientes como contratos sujetos a esos límites; consulta
[cobertura de backends asíncronos](/es/docs/stdlib/async#backend-coverage) y
[tiempo de vida del guardia](/es/docs/language/async-concurrency#mutex-rwlock).
:::


Esta página es la referencia de navegación del framework. Cada sección
relaciona un área funcional con el módulo real `core/net/weft/*.vr` que
la implementa y su estado de conformidad.

## Pirámide arquitectónica {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APLICACIÓN        código de usuario: manejadores, DI    |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractores|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOLO         HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONEXIÓN          vivero envolviendo Transport + FSM    |
+-------------------------------------------------------------+
| L1  TRANSPORTE        TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISIÓN       árbol de supervisores envuelve L0..L5 |
+-------------------------------------------------------------+
```

La capa `S` no es otro estrato, sino un eje ortogonal: cualquier nodo
desde L0 (reactor) hasta L6 (lógica de negocio) puede ser un hijo supervisado de un
árbol OTP. El árbol se describe de forma declarativa en la función raíz `fn main()`
y el compilador lo valida mediante tipos en tiempo de compilación.

## Mapa de módulos {#module-map}

| Módulo | Archivo | Propósito |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + capa `Identity`. |
| `error` | `core/net/weft/error.vr` | Protocolo `IntoResponse`, taxonomía `WeftError`, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Constructores de respuesta: `resp_status`, `resp_text`, `resp_with_header`, `resp_with_body_text`, `resp_ok`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, protocolo `Handler`, extractores (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Extractor `Json<T>` con cinco puertas (content-type / límite de tamaño / UTF-8 / análisis / materialización) más protocolo `JsonDeserialize<T>`. |
| `router` | `core/net/weft/router.vr` | Enrutador de árbol radix: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | Protocolo dúplex de bytes `WeftTransport` con implementación general para `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | Tubería HTTP/1.1 por conexión (keep-alive, chunked, drenaje, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` más bucle de aceptación, protocolo `ConnectionRunner`, `PlainHttp1Runner`, `SO_REUSEPORT`, apagado en dos fases. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr).serve()` más `child_spec()` para integración con supervisores. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, cero criptografía duplicada. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (valores predeterminados estrictos contra Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, valores predeterminados híbridos poscuánticos de TLS. |
| `h3` | `core/net/weft/h3.vr` | Adaptador de servidor WebTransport / Datagramas / Multipath QUIC. |
| `h3_priority` | `core/net/weft/h3_priority.vr` | Prioridades extensibles RFC 9218 — urgencia 0..7 + indicador incremental. |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` aplica una política a las peticiones marcadas como datos tempranos. Las peticiones rechazadas reciben HTTP 425 por defecto. Las peticiones reenviadas conservan el tipo de error del manejador interno. |
| `websocket` | `core/net/weft/websocket.vr` | Negociación completa RFC 6455, reensamblado CONT, PONG automático, eco Close, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (compatible a nivel de cable con gRPC) — 17 códigos de estado más correspondencia HTTP más `Router.rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Concesión de arena por petición con reinicio RAII al descartar; invalidación generacional en O(1) respaldada por CBGR. |
| `bufpool` | `core/net/weft/bufpool.vr` | Grupo de búferes diseñado para optimización de búferes registrados con io_uring (el intrínseco de búferes registrados en tiempo de ejecución aún no está implementado). |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (admisión por tiempo de permanencia), WFQ equitativo por inquilino. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — adaptación del algoritmo Vegas. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` propagación de plazo límite por petición. |
| `tracing` | `core/net/weft/tracing.vr` | Propagación de W3C Trace Context, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Registro en formato texto de Prometheus, métricas estándar de RPS / histograma de latencia / recuento de conexiones. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | Exportador push OTLP/gRPC + OTLP/HTTP+JSON, ganchos de muestreo basado en cola, adjunto de ejemplares. |
| `health` | `core/net/weft/health.vr` | Vitalidad, comprobaciones de disponibilidad registradas y tokens de apagado. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` más factorías (`int_between`, `text_one_of`, `slug`); puente al sistema de refinamiento del lenguaje. |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Primitivas de pruebas de simulación determinista — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` comprueba la longitud mínima de cabecera y la firma mágica de Wasm. La capa cuenta las invocaciones y reenvía cada petición a su manejador interno, preservando su tipo de error. La ejecución del módulo y la aplicación de límites de recursos no están disponibles. |

**Total:** 32 módulos de weft, más `core/net/proxy/` — el kit de
proxy inverso L7 (véase más abajo).

## Vitalidad y disponibilidad {#liveness-and-readiness}

`health_handlers(readiness)` crea un manejador de vitalidad y un manejador de disponibilidad. Vitalidad devuelve HTTP 200 con `ok`. Disponibilidad devuelve 200 cuando todas las comprobaciones registradas tienen éxito y todo token de cancelación vinculado está activo. Devuelve 503 cuando falla una comprobación o comienza el apagado.

Registra una dependencia con `readiness.add(check)`. La comprobación implementa `ReadinessCheck`, con `is_ready()` para su estado actual y `name()` para diagnóstico. Una respuesta de disponibilidad muestrea cada comprobación una vez. Su cuerpo de texto lista el nombre y resultado de cada comprobación en orden de registro. Una comprobación añadida durante una sonda participa en la siguiente sonda. El registro libera su mutex antes de invocar las comprobaciones, de modo que una comprobación de aplicación suspendida puede coexistir con nuevos registros.

`clone_handle()` comparte registros y estado de apagado. `bind_to_shutdown(&token)` comienza a observar ese token inmediatamente, incluso cuando ya ha sido cancelado. Una respuesta en drenaje comienza con `draining=true`. Una implementación registrada debe poseer los datos que necesite después de que la función de registro retorne.

## `core.net.proxy` — kit de proxy inverso L7 {#core-net-proxy-l7-reverse-proxy-kit}

| Archivo | Propósito |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Grupo de reutilización de conexiones con política de retiro. |
| `core/net/proxy/health_check.vr` | Sondeo activo y pasivo mediante `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Aleatorio / Mínimas conexiones ponderadas. |
| `core/net/proxy/circuit_breaker.vr` | Disyuntor de tres estados estilo Hystrix. |
| `core/net/proxy/retry.vr` | Reintento acotado con presupuesto. |
| `core/net/proxy/rate_limit.vr` | Cubo de tokens consciente del inquilino. |

## Hola mundo en 20 líneas {#hello-world-in-20-lines}

:::note{title="`Response.ok(...)` no existía — y nada en la biblioteca lo estaba usando tampoco"}

comprobado: `Response.ok` no
existe en ningún lugar de `core/`, y tampoco existe ninguna construcción del tipo
en absoluto:

```
grep -rl 'Response\.ok' core/ --include='*.vr' | wc -l      # 0
grep -rl 'Response\.new(' core/ --include='*.vr' | wc -l    # 0
```

`core/net/http.vr` declara `Response` como un constructor (builder) — `new(status)`,
`.status()`, `.body(List<Byte>)`, `.header()` — y
`Response.new(StatusCode.ok())` compila.

Vale la pena decir POR QUÉ la desviación pasó inadvertida: nada en `core/`
construye un `http.Response` en absoluto. El tipo está declarado, los manejadores de weft
lo pasan en sus firmas y ninguna ruta de código construye
uno — así que ninguna compilación llegó a discrepar con la página. `core/net/weft/app.vr`
arrastra el mismo error en su propio comentario de documentación, con una tercera grafía
(`Response.text(...)`, también ausente).

:::


```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest};
mount core.net.http.{Request, Response, StatusCode};

async fn hello() -> Response {
    // NO `Response.ok(body)` — ese constructor no existe. El tipo
    // es un builder: `new(status)`, luego `.status()`, `.body(List<Byte>)`
    // y `.header(name, value)`. `StatusCode.ok()` es el 200.
    Response.new(StatusCode.ok())
}

// Un parámetro de ruta se lee desde la petición, no se desestructura en la
// firma: un patrón como `PathParam(name): PathParam<Text>` es un extractor
// estilo axum y no se analiza en Verum — un parámetro toma un
// identificador, no un patrón de variante de tupla. `WeftRequest` lleva las
// capturas y ofrece `path_param` / `path_param_int` / `query_param`.
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) =>
            Response.new(StatusCode.ok()).body(f"Hello, {name}!".into_bytes()),
        Maybe.None =>
            Response.new(StatusCode.ok()).body("no name".into_bytes()),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` devuelve `Result<Server<_>, Text>` — una dirección ya
    // en uso es un error ordinario aquí, no un pánico — así que se desenvuelve
    // antes de `serve`, que vive en `Server` y no en el `Result`.
    // Dos pasos falibles, y ambos errores son `Text`: `bind` puede fallar por
    // una dirección ya en uso, `serve` en el bucle de aceptación.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Qué `Response` devuelve un manejador Weft"}

No es propio de weft — `core/net/weft/mod.vr` lo reexporta:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Así que los constructores son los de `core/net/http.vr`: `new(status)`, `status(code)`,
`body(bytes)`, `header(name, value)`, con `StatusCode.ok()` para el
200. No hay `ok(body)` ni `text(body)` — `core/net/weft/app.vr`
recurre a este último en su propio comentario de documentación y tampoco está
definido. Un 200 con cuerpo de texto es

```verum
Response.new(StatusCode.ok()).body(text.into_bytes())
```

No lo confundas con `H3Response.ok(body)` en las páginas de HTTP/3,
que sí es real (`core/net/h3/request.vr:139`) y toma `List<Byte>`.
Misma palabra, distinto tipo, y solo uno de ellos tiene el atajo.
:::

## API REST con inyección de dependencias, validación y errores {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` es el tipo de parámetro de `SupervisorHandle.root`, y
// `core/runtime/mod.vr` no lo reexporta — el submódulo de archivo es la
// única ruta que resuelve.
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
            ApiError.NotFound     => resp_not_found(),
            // `resp_bad_request()` no toma argumentos — el cuerpo se
            // adjunta con `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(PathParam(id): PathParam<UserId>)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    // `find_user` es tu propio auxiliar sobre el contexto estrecho `Database`
    // (query / execute / begin / commit / rollback /
    // is_connected) — las consultas de dominio no forman parte de él.
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Some(u) => Ok(Json { inner: u }),
        None    => Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` pertenece a `ServiceBuilder`, no a `Router`: el enrutador es
    // el servicio más interno y el constructor lo envuelve. Véase
    // `core/net/weft/service.vr` y el ejemplo en `timeout.vr`.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst — dos Ints
        .layer(SpiffeAuthLayer.jwt(Config.get_or("jwt.secret", "")))
        .build();

    // `Supervisor` es un PROTOCOLO y nada lo implementa —
    // `SupervisorHandle` es el concreto. `root` para la cima del
    // árbol, `new` para un subárbol.
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    // La función de arranque pertenece a `supervise`, no a la especificación: un
    // ChildSpec lleva política de reinicio, tiempos de espera y prioridad, y la
    // factoría es la otra mitad de la llamada.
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
        // `bind` devuelve `Result<Server<H>, Text>` y `serve` es del
        // SERVER, así que el resultado se desenvuelve primero — en un `let`, no
        // con `?.`: ese es el operador de ENCADENAMIENTO OPCIONAL, que
        // resuelve a través de `Maybe` y no tiene efecto sobre un `Result`.
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Cinco capacidades distintivas {#five-distinguishing-capabilities}

Estos cinco pilares arquitectónicos existen por separado en otros ecosistemas;
**su intersección no existe en ningún otro lugar**.

### 1. Rutas con tipos de refinamiento {#1-refinement-typed-routes}

```verum
type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // El solucionador SMT ya ha demostrado que version es uno de v1/v2/v3
    // y que id está en [1, 10^9]. Las comprobaciones defensivas pasan a ser
    // demostrablemente innecesarias; los pánicos estilo unwrap() son estructuralmente imposibles.
}
```

Si alguien olvida ampliar `ValidApiVersion` para incluir una nueva
versión, un punto de entrada antiguo `/api/v4/...` falla **en tiempo de compilación**,
no como un 4xx en producción.

### 2. Middleware tipado por efectos {#2-effect-typed-middleware}

Las propiedades computacionales (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `FFI`) son inferidas por el compilador. `TracingLayer`
debe ser `Pure` en su lógica de composición: realizar silenciosamente una llamada a BD
dentro de `wrap` se filtra al conjunto de efectos y se rechaza en tiempo de compilación.

### 3. Concesiones de arena por petición {#3-request-arena-leases}

`ArenaPool.acquire()` devuelve un `ArenaLease`. Los clones del grupo comparten la
misma lista libre y los mismos contadores. La concesión posee su arena, y `arena_mut()`
la toma prestada durante el tiempo de vida de esa concesión.

Al descartar una concesión se reinicia su espacio usado y avanza su generación. Si la
lista libre tiene sitio, la siguiente petición puede reutilizar esa arena. Adquirir cuando
la lista está vacía crea otra arena e incrementa `bursts_total()`.
El grupo destruye las arenas sobrantes a medida que regresan sus concesiones.

#### Concesiones de búfer fijo {#fixed-buffer-leases}

`BufferPool` posee una única asignación de bytes fija e inicializada a cero. Su número
de ranuras configurado debe ser positivo, cada ranura debe contener al menos 4096 bytes y el
tamaño total debe caber en `Int`. `acquire()` devuelve `Maybe.None` una vez que todas las ranuras
están concedidas. Descartar un identificador vuelve a dejar su ranura disponible.

El grupo emite un `BufferHandle` afín por cada ranura adquirida. Asignar un
identificador a otra vinculación transfiere la concesión. Tómalo prestado para inspeccionar la ranura
o escribir en ella. Cuando su propietario sale de ámbito, la ranura vuelve a estar disponible.

`BufferHandle.slot()` entrega el desplazamiento en bytes y la longitud en la asignación.
`handle.write_at(data)` copia desde el fragmento (slice) de entrada al principio de la ranura
y devuelve el número de bytes copiados, hasta la longitud de la ranura. Acepta una referencia
compartida al identificador. Quien llama puede reutilizar o modificar la entrada tras la copia. `build_iovecs()` devuelve un
descriptor por ranura en orden ascendente de desplazamiento. Mantén vivo el grupo hasta que la E/S
que usa esos descriptores haya finalizado. En Linux, desregistra los búferes fijos
del mismo controlador antes de liberar el grupo.

### 4. Árbol de supervisión como arquitectura raíz {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` incluye estrategias OTP completas (OneForOne /
OneForAll / RestForOne) con una API `ChildSpec` segura en tipos. Fuera del
ecosistema BEAM, ningún otro framework de servidor ofrece esto: Tokio /
Hyper / Seastar / Netty dependen de `JoinError::Panic` de Tokio más manejo
manual. (Grafía de Rust, y deliberadamente así: esta frase trata sobre
la API de otro ecosistema, no la de Verum. La propia variante de Verum es
`JoinError.Panicked`.)

### 5. Conexiones acotadas por vivero (nursery) {#5-nursery-scoped-connections}

Una conexión es un `core.async.nursery`. Todas las tareas relacionadas (lector,
escritor, latido, multiplexación por flujo) son sus hijas. El
árbol de cancelación garantiza por construcción que ninguna tarea desacoplada pueda sobrevivir
a la conexión.

## Objetivos de rendimiento {#performance-targets}

| Carga de trabajo | Objetivo |
|---|---|
| RPS en texto plano (1 núcleo, 1 con.) | >= 180k RPS |
| RPS en texto plano (56 núcleos, 5000 con.) | >= 20 M RPS |
| Latencia eco TCP p50 / p99 | <= 20 us / <= 80 us |
| Negociación TLS 1.3 (en frío) | <= 2,5 ms |
| Reanudación TLS 1.3 (0-RTT) | <= 500 us |
| Multiplexación HTTP/2 (1000 flujos) | >= 1,5 M req/s |
| Distribución WebSocket (100k suscriptores, 1 msg/s) | <= 50 ms p99 extremo a extremo |
| Memoria por conexión inactiva | <= 8 KB |
| Reinicio ordenado bajo 1M req/s | 0 perdidas |

## Estado de conformidad {#conformance-status}

La cobertura se registra por API y backend en la
[guía de verificación de redes](/es/docs/verification/networking) y en el
[inventario de conformidad](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md).
Las suites de protocolos Weft, QUIC, TLS y HTTP tienen distintas rutas abiertas; un único
porcentaje de aprobación del framework ocultaría esas diferencias. Utiliza los límites de oyente
y apagado anteriores al evaluar los ejemplos de esta página.

## Redes en el intérprete de Nivel 0 {#tier-0-interpreter-networking}

El intérprete implementa `__tcp_*_raw` y `__udp_*_raw` con sockets del SO
almacenados en un registro sintético de descriptores local al hilo. Un script puede enlazar
un puerto y servir tráfico mediante estos intrínsecos:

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

La pila completa de Weft — a través de `core/net/tcp.vr` más la capa asíncrona
de io-engine — pasa actualmente solo por AOT; la emulación de llamadas al sistema en Nivel 0
(`accept4`, `read`, `write` mediante `syscall_raw`) aún no
está implementada.

## Documentación relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Manejador y extractores FromRequest](./handler)
- [Enrutador](./router)
- [`stdlib/net/quic/`](/es/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/es/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/es/docs/stdlib/http2)
- [`stdlib/net/http3/`](/es/docs/stdlib/net/http3/)
