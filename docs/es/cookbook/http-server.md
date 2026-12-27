---
title: Servidor HTTP
description: Construye un servidor HTTP tipado con enrutamiento Weft, inyección de dependencias por contexto, extracción JSON, apagado ordenado, contrapresión, middleware y TLS.
locale: "es"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/es/docs/cookbook/http-server"
---

# Servidor HTTP {#http-server}

Construye un servidor HTTP tipado con Weft (`core.net.weft`): enrutamiento por
árbol radix, dependencias inyectadas por contexto, extracción y respuestas JSON,
apagado ordenado, contrapresión, capas de middleware componibles y terminación
TLS. Consulta [`stdlib/net`](/es/docs/stdlib/net) y
[`core.net.weft`](/es/docs/stdlib/net/weft/overview).

:::caution{title="Cobertura del backend"}

La bandera atómica compartida de drenado está cubierta por comprobaciones del
intérprete y del receptor nativo. Esto no establece todo el ciclo de vida del
servidor. El manejo de peticiones, los tiempos de espera, la cancelación y la
limpieza de recursos necesitan comprobaciones a través del backend seleccionado;
la limpieza nativa de guardias sigue incompleta. Consulta
[Listener](/es/docs/stdlib/net/weft/listener) y
[cobertura de backend asíncrono](/es/docs/stdlib/async).

:::

## Inicio rápido {#quick-start}

Prueba una función manejadora HTTP pura directamente sobre `core.net.http.{Request, Response, StatusCode}`
sin vincular un puerto TCP activo:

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

## Ejemplo mínimo funcional {#minimum-working-example}

`Router` y `WeftApp` de Weft gestionan el bucle de conexión HTTP/1.1, el
análisis de peticiones, los plazos de cabecera/cuerpo y los límites de
concurrencia. Los manejadores implementan `Handler` (o envuelven una clausura
con `ClosureHandler.new`), reciben un `WeftRequest` y devuelven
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

Cuando necesites un bucle de aceptación TCP sin procesar personalizado en lugar
de `WeftApp`, ten en cuenta que `TcpListener.bind` es **síncrono**
(`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`),
mientras que `listener.accept_async().await` es asíncrono:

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

El bloque `nursery` envuelve el bucle de aceptación para que cada tarea de
conexión lanzada concluya antes de que `raw_accept_loop` retorne. Consulta
[cookbook/nursery](/es/docs/cookbook/nursery).

## Enrutamiento {#routing}

Usa `core.net.weft.router.Router` para rutas estáticas, parámetros de ruta
tipados (`:id`), comodines finales (`*rest`), subenrutadores anidados (`.nest`)
y rutas de respaldo (`.fallback`). `WeftRequest` expone campos públicos
(`method`, `path`, `raw_query`, `headers`, `body`, `path_params`, `peer_addr`) y
accesores (`path_param`, `path_param_int`, `query_param`, `header`,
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

Al usar `Router.get("/users/:id", handler)`, el enrutador rellena
`req.path_params` automáticamente, de modo que los manejadores pueden leer el
entero analizado directamente mediante `req.path_param_int(&"id")` o
`core.net.weft.handler.path_int(&mut req, &"id")`.

## Respuestas JSON con literales etiquetados {#json-responses-with-tagged-literals}

El contexto estándar `Database` expone una superficie SQL mínima (`query`,
`execute`, `begin`, `commit`, `rollback`, `is_connected`). `Database.query`
devuelve `Result<QueryResult, Text>`, cuyas filas residen en `result.rows`:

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

`json#"""..."""` interpola `${...}` con inserción segura frente a inyecciones —el
validador JSON distingue las posiciones de valor de las posiciones de clave.
Consulta
[language/tagged-literals](/es/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Análisis de peticiones {#request-parsing}

### Parámetros de consulta {#query-parameters}

`WeftRequest.query_param(&name)` devuelve `Maybe<Text>` con decodificación de
porcentaje aplicada. Dado que `Text.parse_int()` devuelve
`Result<Int, ParseError>`, conviértelo a `Maybe<Int>` con `.ok()` dentro de
`.and_then(...)`:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### Cuerpo JSON {#json-body}

Un `WeftRequest` contiene su cuerpo almacenado en búfer directamente
(`req.body_bytes()` / `req.body_text()`). Puedes analizar los bytes sin procesar
en un `JsonValue` con `core.encoding.json.decode_bytes` tras imponer un límite
de tamaño, o usar el extractor `Json<T>` de cinco etapas de Weft
(`core.net.weft.json_extractor.extract_json`), que comprueba `Content-Type`
(`415`), tamaño del cuerpo (`413`), validez UTF-8 (`400`), sintaxis JSON
(`400`) y `JsonDeserialize<T>` / refinamientos (`422`):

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

Cuando uses el extractor tipado de Weft, implementa `JsonDeserialize<T>` para tu
tipo de carga útil y llama a
`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`
—cualquier `JsonExtractError` se convierte directamente en una respuesta HTTP
mediante `.into_response()`.

:::note{title="Constructores de Response y auxiliares de cabecera"}

`core.net.http.Response` expone campos privados tras accesores
(`status_code()`, `http_version()`, `headers()`, `body_bytes()`, `body_text()`,
`into_body()`) y constructores encadenables: `Response.new(StatusCode.ok())`,
`.status(code)`, `.header(name, value)`, `.with_headers(headers)` y
`.body(bytes)`.

Los constructores con nombre de `StatusCode` son `ok()`, `created()`,
`no_content()`, `bad_request()`, `unauthorized()`, `forbidden()`,
`not_found()` e `internal_server_error()`; los códigos arbitrarios usan
`StatusCode.new(code)`.

Para respuestas concisas, `core.net.weft.response_ext` exporta funciones
libres: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_with_header`,
`resp_with_body_text` y `resp_with_body_bytes`. `resp_json(body: Text)`
establece `content-type: application/json` y `content-length` para una cadena
JSON ya serializada (por ejemplo, de `json.stringify(&value)` o de un literal
`json#"""..."""`).

:::

### Lectura de cabeceras {#header-reading}

`Headers.get(&self, name: &Text)` realiza una búsqueda insensible a mayúsculas y
minúsculas y recibe `&Text`. Usa `req.header(&name)` o `req.headers.get(&name)`:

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

## Apagado ordenado {#graceful-shutdown}

En Linux y macOS, un servidor puede esperar `SIGINT` o `SIGTERM` mientras se
ejecuta su bucle de aceptación. Elige estas dos señales explícitamente si
`SIGHUP` debe seguir significando «recargar configuración»:

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Ejecuta `server_stop_signal()` junto con el bucle de aceptación. Para
`Server<H>` de Weft, llama a `server.begin_drain()` para dejar de aceptar y
marcar `Connection: close` en conexiones keep-alive, o a `server.shutdown()`
para drenar y cancelar el `CancellationToken` compartido. Para bucles TCP
personalizados, combina `core.net.shutdown.GracefulShutdown`
(`shutdown.initiate()`, guardias por conexión `shutdown.track()` y
`shutdown.wait_drained(timeout).await`) con el futuro de la señal. Consulta la
[referencia de suscripción a señales](../stdlib/signal.md).

## Contrapresión {#backpressure}

En Weft, `ListenerConfig` impone tanto un límite de concurrencia global
(`with_max_connections`, por defecto `10_000`) como un tope por IP de par
(`with_per_ip_max`, por defecto `100`), mientras que `ConcurrencyLimitLayer`
(`core.net.weft.backpressure`) acota las llamadas en curso a manejadores con
descarte rápido `503 Service Unavailable`.

En un bucle de aceptación asíncrono personalizado, usa
`core.async.semaphore.AsyncSemaphore` (la contraparte asíncrona de
`core.sync.semaphore.Semaphore`, que bloquea el hilo).
`AsyncSemaphore.acquire().await` devuelve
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

Con 1.000 permisos, la conexión 1.001 espera en la cola de escucha TCP hasta que
una tarea activa termine y libere su `SemaphorePermit`.

## Middleware {#middleware}

Weft expresa el middleware como transformadores componibles `Layer<Inner>`
encadenados con `ServiceBuilder` (`core.net.weft.service`). Cada `Layer`
envuelve un `Handler` interno y devuelve un nuevo `Handler`:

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

Para cadenas de middleware de estilo continuación, `core.net.weft.handler`
también define el protocolo `Middleware`
(`async fn call(&self, req: WeftRequest, next: Next) -> Response`) y la
continuación afín `Next` (`Next.new(...)`, `Next.from_handler(handler)`,
`next.call(req).await`). Al registrar respuestas dentro de un middleware
personalizado, lee el código de estado mediante `resp.status_code().code()`.

## TLS {#tls}

Configura el TLS del servidor con `TlsConfig.server()` (`core.net.tls`),
cargando credenciales PEM con `core.io.file.read_to_string_async` (o los
síncronos `core.io.file.read_to_string` / `core.io.fs.read_to_string`) y
analizándolas con `Certificate.from_pem` y `PrivateKey.from_pem`:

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

Pasa `tls_config` directamente a `server.serve_tls(tls_config).await?` de Weft
para servir HTTPS sobre el oyente estándar de Weft, o llama a
`acceptor.accept(stream).await?` en un bucle de aceptación personalizado para
obtener un `TlsStream`.

## Pruebas {#tests}

Construye valores `WeftRequest` directamente en las pruebas, inyecta contextos
simulados con `provide` e inspecciona las respuestas mediante sus accesores
públicos (`status_code().code()` y `body_bytes()`):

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

## Lista de verificación para producción {#production-checklist}

| Aspecto | Qué hacer |
| --- | --- |
| **Contrapresión** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, o `AsyncSemaphore.new(max)` en bucles personalizados. |
| **Límites de lectura** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)`, o comprobaciones explícitas de `req.body_bytes().len()`. |
| **Tiempos de espera** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer` y `core.async.timeout(...)` alrededor de E/S aguas arriba. |
| **Apagado ordenado** | Captura `Signal.Int` / `Signal.Term` → `server.shutdown()` (o `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` o `TlsAcceptor.from_config(...)`. |
| **Métricas** | Envuelve el enrutador con `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`) o registra `Metrics.histogram(...)` / `Metrics.increment(...)` personalizados. |
| **Trazas y registros** | `TracingLayer.named("...")` para propagación de `traceparent` W3C y `Logger.info(f"...")` para registros estructurados. |
| **Autenticación** | `Layer<H>` personalizado o `SpiffeAuthLayer` antes del enrutamiento. |
| **Limitación de tasa** | `RateLimitLayer` (`core.net.weft.backpressure`) o `KeyedRateLimiter` en [cookbook/resilience](/es/docs/cookbook/resilience). |

## Véase también {#see-also}

- **[`stdlib/net`](/es/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/es/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` y capas integradas.
- **[Servidor HTTP/3](/es/docs/cookbook/h3-server)** — cómo servir aplicaciones Weft sobre QUIC y HTTP/3.
- **[Nursery](/es/docs/cookbook/nursery)** — apagado estructurado.
- **[Resiliencia](/es/docs/cookbook/resilience)** — reintentos, disyuntores, limitador de tasa por clave.
- **[TCP](/es/docs/cookbook/tcp)** — la capa de sockets subyacente.
- **[Literales etiquetados](/es/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[Cliente HTTP](/es/docs/cookbook/http-client)** — la contraparte.
- **[tutorials/http-service](/es/docs/tutorials/http-service)** — construcción paso a paso de un servicio real.
