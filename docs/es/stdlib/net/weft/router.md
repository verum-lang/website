---
sidebar_position: 4
title: "Enrutador — despachador en árbol radix"
description: Enrutamiento HTTP en árbol radix con segmentos estáticos, parametrizados y comodín, anidamiento de subenrutadores con eliminación de prefijo, manejadores de respaldo y envoltura de middleware.
status: partial
status_detail: "core-tests/net/weft/router pasa bajo el intérprete cubriendo rutas estáticas, capturas :param y *wildcard, discriminación de métodos HTTP, anidamiento y respaldos; la paridad nativa AOT se rastrea por separado."
locale: "es"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/es/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` hace coincidir las peticiones HTTP entrantes por método y segmentos de ruta sobre un árbol radix. Como `Router` implementa `Handler`, un enrutador puede actuar como el manejador raíz de `WeftApp`, componerse en enrutadores padre mediante `.nest()` o envolverse con middleware mediante `ServiceBuilder`.

## Inicio rápido {#quick-start}

Ensamble un `Router` raíz y anide un subenrutador versionado bajo un prefijo de ruta:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Patrones de ruta y precedencia {#path-patterns-and-precedence}

| Sintaxis de segmento | Coincidencia | Representación interna (`Segment` privado) |
| --- | --- | --- |
| `/literal` | Segmento literal exacto `"literal"` | `Segment.Static(Text)` |
| `/:name` | Cualquier segmento único no vacío, guardado en `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Cola de ruta final (uno o más segmentos) | `Segment.Wildcard(Text)` |

- Un segmento comodín (`*name`) debe ser el **último** segmento del patrón; colocar un comodín en medio provoca un pánico al registrar la ruta.
- Los segmentos estáticos tienen precedencia sobre los segmentos `:param`, los cuales tienen precedencia sobre los segmentos `*wildcard`.

`Router.route` acepta cualquier tipo que implemente `Handler` (`core.net.weft.handler.Handler`):

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // exacto
        .route("/users/:id",    Method.Get, GetUserHandler {})      // parámetro
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // exacto vence a :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // cola comodín
}
```

`/users/admin` despacha a `GetAdminHandler` en lugar de a `GetUserHandler`.

## Despacho consciente del método {#method-aware-dispatch}

```verum
implement Router {
    public fn new() -> Router;

    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router;

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;

    public async fn dispatch(&self, mut req: WeftRequest) -> Result<Response, WeftError>;
}
```

- Los cinco métodos abreviados reenvían directamente a `.route(pattern, Method.<X>, handler)`. Use `.route(...)` para `Head`, `Options`, `Trace` o `Connect`.
- Registrar un segundo manejador para el mismo `(pattern, method)` reemplaza la entrada anterior.
- Una petición cuya ruta no coincide con ningún manejador para su método HTTP pasa a los enrutadores anidados y luego a `.fallback(...)`. Sin coincidencia ni respaldo, el despacho devuelve `WeftError.RouteNotFound` (HTTP 404).
- Los manejadores que devuelven un error personalizado que implementa `IntoResponse` renderizan su respuesta en la frontera del enrutador mediante `into_route_result`, mientras que las variantes de `WeftError` (como `WeftError.Timeout`) se propagan como `Result.Err(WeftError)` para que el middleware exterior pueda clasificarlas.

:::note{title="Nota sobre el despacho nativo en macOS"}
En macOS, un binario nativo AOT que registra y despacha múltiples manejadores distintos que devuelven errores `IntoResponse` personalizados puede sufrir actualmente un fallo de segmentación; el intérprete ejecuta esos despachos limpiamente.
:::

## Anidamiento de subenrutadores (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` monta otro **`Router`** bajo `prefix`, eliminando `prefix` de `req.path` antes de despachar a `inner`:

```verum
mount core.net.weft.router.{Router};

fn build_versioned_api() -> Router {
    let api_v1 = Router.new()
        .get("/users",  list_users_v1)
        .post("/users", create_user_v1);

    let api_v2 = Router.new()
        .get("/users",  list_users_v2)
        .post("/users", create_user_v2);

    Router.new()
        .nest("/api/v1", api_v1)
        .nest("/api/v2", api_v2)
        .fallback(static_fallback)
}
```

- `prefix` debe comenzar con `/`; las barras finales como `/api/v1/` se normalizan a `/api/v1` al registrarse.
- El orden de despacho es: primero el árbol radix principal, luego los enrutadores anidados en orden de registro (gana el primer prefijo coincidente) y finalmente `.fallback(...)`.

## Manejadores de respaldo (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Registra un manejador comodín invocado cuando ni el árbol principal ni ningún enrutador anidado coinciden. Sin respaldo, las peticiones no coincidentes devuelven `WeftError.RouteNotFound`.

## Adjuntar capas de middleware {#attaching-middleware-layers}

Las capas de middleware se adjuntan mediante `ServiceBuilder` (pasando cada capa por referencia `&L`), nunca mediante un método en `Router`:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.backpressure.{RateLimitLayer};

fn build_app() {
    let router = Router.new()
        .get("/", index);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let rate_limit = RateLimitLayer.new(1_000, 100);

    let _app = ServiceBuilder.new(router)
        .layer(&tracing)
        .layer(&timeout)
        .layer(&rate_limit)
        .build();
}
```

### Limitar middleware a un subárbol {#scoping-middleware-to-a-sub-tree}

Como `Router.nest(prefix, inner)` requiere `inner: Router` (no un `Handler` arbitrario envuelto), adjunte middleware de ámbito de ruta envolviendo los manejadores individuales antes de registrarlos en el subenrutador, o aplicando la capa a todo el enrutador y comprobando la ruta dentro de una capa de middleware:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Envolver directamente el manejador admin y montarlo dentro de un Router admin.
    let protected_dashboard = ServiceBuilder.new(AdminDashboardHandler)
        .layer(&auth)
        .build();

    let admin_router = Router.new()
        .get("/dashboard", protected_dashboard);

    let routes = Router.new()
        .nest("/admin", admin_router)
        .nest("/api", public_api_router());

    let tracing = TracingLayer.new();
    let _app = ServiceBuilder.new(routes)
        .layer(&tracing)
        .build();
}
```

## Coincidencia directa (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Rellena `req.path_params` cuando hay coincidencia y toma prestado el `RouteHandler` registrado (cuyo `Handler.handle` devuelve `Result<Response, WeftError>`).

## Validar parámetros de ruta capturados {#validating-captured-path-parameters}

Los manejadores reciben `req: WeftRequest` y validan explícitamente las capturas de ruta mediante `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` o los extractores comprobados por predicado `refined_path_int` y `refined_path_text` en [`core.net.weft.refined_routes`](./refined_routes). Los parámetros inválidos devuelven `ExtractRejection`, que se renderiza como HTTP `400 Bad Request`.

## Véase también {#see-also}

- [Manejador y extractores FromRequest](./handler)
- [Validación de parámetros de ruta (`refined_routes`)](./refined_routes)
- [Servicio / Capa / ServiceBuilder](./service)
- [Escuchador](./listener)
