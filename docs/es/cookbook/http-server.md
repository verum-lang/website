---
title: Servidor HTTP
description: Un servidor HTTP mínimo y tipado — enrutamiento, inyección de dependencias por contexto, apagado ordenado, middleware y TLS.
locale: "es"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/es/docs/cookbook/http-server"
---

# Servidor HTTP {#http-server}

Un servidor HTTP compacto pero real: rutas tipadas, dependencias
inyectadas por contexto, apagado ordenado, respuestas JSON y ganchos para
middleware y TLS. Construido sobre [`stdlib/net`](/es/docs/stdlib/net).

:::caution{title="Cobertura del backend"}

La bandera atómica compartida de drenado está cubierta por comprobaciones del intérprete y
del receptor nativo. Esto no establece todo el ciclo de vida del servidor. El manejo de peticiones,
los tiempos de espera, la cancelación y la limpieza de recursos necesitan comprobaciones a través del
backend seleccionado; la limpieza nativa de guardias sigue incompleta. Consulta
[Listener](/es/docs/stdlib/net/weft/listener) y
[cobertura de backend asíncrono](/es/docs/stdlib/async).

:::


## Ejemplo mínimo funcional {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // El constructor 500 es `internal_server_error`; el constructor de cuerpo
    // es `.body(..)`, no `.with_body(..)`.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

El `nursery` envuelve el bucle `accept` para que cada manejador lanzado
complete su ejecución antes de que `serve` retorne. Consulta
[cookbook/nursery](/es/docs/cookbook/nursery).

## Enrutamiento {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Rutas estáticas. Los constructores de respuesta son FUNCIONES LIBRES en
        // `core/net/weft/response_ext.vr`, no métodos de `Response`.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Rutas dinámicas
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

Para cualquier cosa más allá de un enrutamiento trivial, usa una biblioteca de enrutamiento (p. ej., el
cog `http_router`) que soporte parámetros de ruta, middleware y
rutas con expresiones regulares.

## Respuestas JSON con literales etiquetados {#json-responses-with-tagged-literals}

`find_user` es un auxiliar propio — el contexto `Database` es
deliberadamente acotado (`query`, `execute`, `begin`, `commit`,
`rollback`, `is_connected`), y las consultas de dominio viven por encima de él:

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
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

`json#"""..."""` interpola `${…}` con empalme seguro frente a inyecciones —
el validador JSON sabe distinguir una posición de valor frente a una posición
de clave. Consulta
[language/tagged-literals](/es/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Análisis de peticiones {#request-parsing}

### Parámetros de consulta {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### Cuerpo JSON {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Una petición de servidor lleva su cuerpo como un CAMPO; no existe
    // `read_body()` ni `read_body_limited(n)` — comprueba la longitud
    // tú mismo.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` toma TEXTO; el punto de entrada para bytes es `json.decode_bytes`.
    // Ambos devuelven un `JsonValue` — no hay decodificación tipada en una sola llamada en
    // este camino, igual que no hay codificación tipada en una sola llamada en el
    // lado de la respuesta, así que lee los campos que necesites del valor.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // tu auxiliar
    let user = create_user(&payload)?;      // tu auxiliar, sobre Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Cuatro nombres en esta página no eran reales, y el de JSON cambia tu código"}
Corregidos, cada uno verificado contra `core/`:

* **`Response.json(value)` no existe, y nada serializa un
  registro por ti.** `resp_json(body: Text)` toma **texto** JSON que ya
  está construido — establece el tipo de contenido, nada más. Construye un
  `JsonValue` y llama a `json.stringify` sobre él (`core/encoding/json.vr`); no
  hay viaje de ida y vuelta con `@derive(Serialize)` en el camino de respuesta. Esta es
  la corrección con mayor probabilidad de cambiar lo que escribes.
* `Response.with_body(..)` no es un método. Los constructores son funciones
  libres: `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
  `resp_not_found`, `resp_bad_request`, `resp_internal_error`,
  `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` no existe en ninguna parte. Escribe `Result.Ok(..)`.
* `req.read_body_limited(n)` no existe; lee el cuerpo y comprueba su
  longitud tú mismo.

Los ejemplos usan estas grafías de API:

* **`req.uri` no existe.** Un manejador de servidor recibe un
  `WeftRequest`, cuyos campos son `method`, `path`, `raw_query`,
  `headers`, `body`, `path_params`, `peer_addr`. Por tanto `req.uri.path()` es
  `req.path`, y `req.uri.query_param(..)` es `req.query_param(&..)` —
  un método sobre la propia petición.
* **`req.read_body()` tampoco existe.** El cuerpo es un campo;
  `req.body_bytes()` y `req.body_text()` lo leen.
* **`StatusCode.internal_error()` es `internal_server_error()`.** Los
  constructores con nombre son `ok`, `created`, `no_content`, `bad_request`,
  `unauthorized`, `forbidden`, `not_found`, `internal_server_error`.
* **Los constructores de `Response` son `.header(name, value)` y `.body(bytes)`**
  — el prefijo `with_` pertenece a las funciones libres `resp_with_*`,
  que toman la respuesta como primer argumento.

`StatusCode.ok()`, `Method.Get`, `json.parse` y `@derive(Deserialize)`
SÍ existen y permanecen sin cambios.
:::

:::danger{title="La SEGUNDA cabecera de una respuesta no sobrevive al Nivel 0"}
Comprobado, y el límite es exacto — la primera funciona:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // bien
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set` elimina cualquier entrada existente con `self.entries.retain(…)`
antes de insertar con push, y `List.retain` sobre una lista NO VACÍA falla en ese
código de operación — un registro de usuario de doce líneas con un campo `List` lo reproduce
sin ningún tipo de la biblioteca estándar involucrado. En una lista vacía el cuerpo del bucle
nunca se ejecuta, razón por la cual la primera cabecera sí funciona.

Eso arrastra consigo a los constructores libres: `resp_with_header`,
`resp_with_body_text` y `resp_with_body_bytes` llegan todos a `set`, y
los de cuerpo también escriben `content-length`, por lo que son una segunda escritura por
sí mismos. `Headers.append` (que solo hace push) funciona, y también lo hace
leer con `headers.get` / `get_all`.

`Response.header` en sí está corregido: antes llamaba a un `Headers.insert`
que no existe y entraba en pánico con una lista de candidatos de mapas.
:::

El refinamiento sobre `name` valida en tiempo de deserialización — los cuerpos
con un nombre vacío o demasiado largo se rechazan antes de llegar al
manejador.

### Lectura de cabeceras {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Apagado ordenado {#graceful-shutdown}

En Linux y macOS, un servidor puede esperar SIGINT o SIGTERM mientras se ejecuta su bucle de aceptación. Elige estas dos señales explícitamente si SIGHUP debe seguir significando «recargar configuración».

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Ejecuta `server_stop_signal()` junto al bucle de aceptación. Ante `Ok(signal)`, llama a `shutdown.initiate()` en el controlador `GracefulShutdown` del servidor y deja de aceptar nuevas conexiones. Maneja `Err(error)` como un fallo al monitorizar señales. Mantén vivo el guardia `shutdown.track()` de cada conexión hasta que su manejador termine, y luego espera con `await` a `shutdown.wait_drained(timeout)` antes de retornar. Consulta la [referencia de suscripción a señales](../stdlib/signal.md).

## Contrapresión {#backpressure}

Limita las conexiones concurrentes con un `Semaphore`:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // se bloquea cuando está lleno
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

Con 1000 ranuras, la petición 1001 se encola en la cola `SYN` de TCP hasta que
el semáforo libera un permiso.

## Middleware {#middleware}

Un patrón simple de cadena de middleware:

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

Compón plegando la lista de middlewares alrededor de un manejador central:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum usa `List<T>` (no `Vec<T>` de Rust) y construye listas mediante
`List.from([...])` o literales `[a, b, c]` — nunca la macro `vec!`.

## TLS {#tls}

No existe `TlsListener` ni `TlsConfig.new()`. El lado del servidor usa
`TlsConfig.server()` para la configuración y `TlsAcceptor` para el socket,
y la identidad entra como valores analizados en lugar de rutas:

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols` no existen;
los nombres reales son `with_identity` y `with_alpn`, y la configuración también
ofrece `with_min_version` / `with_max_version` / `with_verify_mode`.

El resto del bucle es idéntico — `acceptor.accept(stream)` devuelve
un `TlsStream` que implementa la misma interfaz de lectura/escritura.

## Pruebas {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## Lista de verificación para producción {#production-checklist}

| Aspecto                    | Qué hacer                                        |
|----------------------------|--------------------------------------------------|
| **Contrapresión**          | `Semaphore.new(max_connections)`.                |
| **Límites de lectura**     | Comprobar `req.body_bytes().len()` en el manejador — no existe `read_body_limited`. |
| **Tiempos de espera**      | `timeout(30.secs(), req.parse())` alrededor de la E/S. |
| **Apagado ordenado**       | SIGINT → dejar de aceptar → drenar `nursery`.    |
| **TLS**                    | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**                   | Middleware que establezca cabeceras `Access-Control-*`. |
| **Métricas**               | Envolver cada manejador; emitir `Metrics.observe(...)`. |
| **Registro (logging)**     | Estructurado — `Logger.info(f"...")` con identificador de petición. |
| **Autenticación**          | Middleware — verificar antes de enrutar.         |
| **Limitación de tasa**     | `RateLimiter` en [cookbook/resilience](/es/docs/cookbook/resilience). |

## Véase también {#see-also}

- **[`stdlib/net`](/es/docs/stdlib/net)** — `Request`, `Response`,
  `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/es/docs/cookbook/nursery)** — apagado estructurado.
- **[Resiliencia](/es/docs/cookbook/resilience)** — reintentos, disyuntor (`circuit breaker`),
  limitador de tasa (`rate limiter`).
- **[TCP](/es/docs/cookbook/tcp)** — la capa de sockets subyacente.
- **[Literales etiquetados](/es/docs/language/tagged-literals)** — `json#`,
  `url#`, `d#`.
- **[Cliente HTTP](/es/docs/cookbook/http-client)** — la contraparte.
- **[tutorials/http-service](/es/docs/tutorials/http-service)** —
  una construcción paso a paso de un servicio real.
