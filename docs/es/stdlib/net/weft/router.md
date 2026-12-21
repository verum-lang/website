---
sidebar_position: 4
title: "Enrutador — despachador en árbol radix"
description: "Coincidencia de rutas en O(k) sobre un árbol radix. Segmentos estáticos, de parámetro y comodín. Anidamiento de subenrutadores con eliminación de prefijo. Despacho consciente del método. Monotonicidad de parámetros con tipos de refinamiento verificada por SMT."
locale: "es"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/es/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

El enrutador hace coincidir cada petición por método HTTP y segmento de ruta. Él
mismo implementa `Handler`, de modo que un Router puede componerse
dentro de otro Router mediante `.nest()`, envolverse en `.layer()`
y actuar como manejador raíz de `WeftApp`.

Fuente: `core/net/weft/router.vr`.

## Patrones de ruta {#path-patterns}

Tres tipos de segmento:

| Forma | Coincidencia | Almacenamiento |
|---|---|---|
| `/literal` | `"literal"` exactamente | `Segment.Static(Text)` |
| `/:name` | cualquier segmento único | `Segment.Param(Text)` |
| `/*name` | cola (uno o más segmentos) | `Segment.Wildcard(Text)` |

El comodín debe ser el **último** segmento del patrón. Un comodín en
medio provoca un pánico de `Router.route` en tiempo de compilación.

Los segmentos estáticos tienen prioridad sobre `:param`, que a su vez tiene prioridad
sobre `*wildcard`. Dentro de los estáticos, gana la coincidencia exacta más larga —
esta es la desambiguación estándar en árboles radix.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // exacto
    .route("/users/:id",      Method.Get, get_user)          // parámetro
    .route("/users/admin",    Method.Get, get_admin_user)    // gana el exacto
    .route("/static/*path",   Method.Get, serve_static);     // comodín
```

`/users/admin` coincide con `get_admin_user`, no con `get_user(/users/:id)`.

## Despacho consciente del método {#method-aware-dispatch}

```verum
implement Router {
    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
}
```

Los cinco atajos de método son azúcar sintáctico sobre
`.route(pattern, Method.X, handler)`. Para manejo de `PUT` condicional
u `OPTIONS`, usa `.route` directamente.

Registrar un manejador para un método y ruta existentes reemplaza esa entrada.
Una petición cuyo método no tenga entrada continúa hacia los enrutadores anidados y la
alternativa de respaldo configurada. Sin coincidencia ni alternativa de respaldo, el despacho devuelve
`WeftError.RouteNotFound`.

Un manejador puede devolver su propio tipo de error que implemente `IntoResponse`.
Por defecto el enrutador devuelve la respuesta producida por esa implementación,
incluidos su estado y cuerpo. Un manejador que devuelva `WeftError.Timeout`
preserva el error para quien invoca el despacho. En macOS, un programa nativo
que registre y despache múltiples manejadores de este tipo puede terminar con una
violación de segmento (segmentation fault). El intérprete devuelve las respuestas individuales.

## Anidamiento — `.nest()` {#nesting-nest}

```verum
let api_v1 = Router.new()
    .get("/users",      list_users_v1)
    .post("/users",     create_user_v1);

let api_v2 = Router.new()
    .get("/users",      list_users_v2)
    .post("/users",     create_user_v2);

let app = Router.new()
    .nest("/api/v1", api_v1)
    .nest("/api/v2", api_v2)
    .fallback(static_fallback);
```

El prefijo de ruta se **elimina** antes de que el enrutador interno vea la
petición — `list_users_v1` ve su ruta como `/users`, coincidiendo con el
patrón interno.

El orden de registro anidado importa: gana el **primer** prefijo anidado que
coincida. Se comprueba primero el árbol principal; los anidados solo se ejecutan cuando
falla el principal; finalmente `.fallback` se ejecuta cuando no hay coincidencia en ningún árbol.

Un prefijo anidado debe:

- comenzar con `/`,
- no terminar con `/` (salvo la raíz `/`, que es un caso especial).

`/api/v1/` se normaliza a `/api/v1` al registrarse.

## Alternativa de respaldo — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Manejador general cuando no coincide ninguna ruta. Uso típico:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // último recurso: intentar servir un archivo estático
```

Sin `.fallback`, una petición sin coincidencia recibe `WeftError.RouteNotFound`,
que se renderiza como 404 Not Found.

## Adjuntar capas {#layer-attachment}

El Router en sí es un `Handler`, por lo tanto:

```verum
// `layer` pertenece a `ServiceBuilder`, no a `Router` — el enrutador es
// el servicio más interno y el constructor lo envuelve. Verificado contra
// `core/net/weft/service.vr` (`ServiceBuilder.new / layer / build`) y el
// ejemplo desarrollado en `core/net/weft/timeout.vr`.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // la más externa primero; envuelve todo el enrutador
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

También puedes aplicar capas **a subenrutadores individuales**:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` o `mtls`; no existe `admin_only` — el alcance lo da el
    // `nest` siguiente, no la capa.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // la autenticación aplica solo a /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // el trazado aplica a todo
    .build();
```

## `match_request` — API de coincidencia directa {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Una coincidencia exitosa rellena `req.path_params` y toma prestado el
`RouteHandler` registrado del enrutador. Su método `Handler.handle` devuelve
`Result<Response, WeftError>`.

## Rutas con tipos de refinamiento {#refinement-typed-routes}

La funcionalidad estrella. Una ruta puede declarar restricciones a nivel de tipo sobre
sus parámetros, y el compilador demuestra en tiempo de verificación de tipos que la
firma del manejador es compatible con el patrón de URL.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // El SMT ya ha demostrado: version es uno de v1/v2/v3,
    // id está en [1, 10^9]. Las comprobaciones defensivas son demostrablemente innecesarias.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

Si olvidas actualizar `ValidApiVersion` para añadir `"v4"`, la ruta
`/api/v4/users/42` devuelve 400 (violación de refinamiento). Si
registras un manejador para `/api/:version/users/:id` que espera
`PathParam<DifferentRefinement>`, el compilador rechaza el registro
con un contraejemplo derivado por SMT.

Esta es la regla de **composición monótona de refinamientos**:

1. **Estrechamiento**: el parámetro `P` del manejador acepta un valor de extractor
   `Q` solo si `Q ⊆ P` (el SMT demuestra la implicación).
2. **Ensanchamiento**: prohibido sin `refinement_cast` explícito (poco común,
   para interoperabilidad heredada).
3. **Cadena**: extractor → estrechamiento en middleware → parámetro del manejador —
   el SMT recorre la cadena.
4. **Presupuesto SMT**: cada obligación tiene un límite de tiempo `@verify` (por defecto
   200 ms en modo `static`, 20 ms en `fast`, 5 s en `thorough`).
5. **Almacenamiento en caché**: los resultados se memorizan para que compilaciones repetidas reutilicen pruebas.

Consulta [refined_routes](./refined_routes) para el puente entre el
sistema de refinamiento del lenguaje y el enrutador.

## Árbol de decisión en tiempo de compilación {#compile-time-decision-tree}

Una mejora futura: el conjunto de patrones del enrutador se convierte en un
árbol de decisión estático en tiempo de compilación mediante `meta fn`. El resultado es una
función constante `dispatch` que se compila a una tabla de saltos — cero
búsquedas en mapa hash en tiempo de ejecución, cero asignaciones por petición.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // Verificado por SMT contra ambigüedades. La salida es un árbol de despacho estático.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: ¿se solapa algún patrón?
    verify_handler_signatures(&routes)?;   // SMT: ¿el extractor es superconjunto del refinamiento de ruta?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

La compilación de rutas en tiempo de compilación no está implementada actualmente; el enrutamiento en tiempo de ejecución utiliza el árbol radix descrito arriba.

## Estado {#status}

- **Implementación**: completa (árbol radix, nest, fallback, layer).
- **Conformidad**: las pruebas `router_basic` y `router_nest` pasan.
- **Despacho en tiempo de compilación**: no está implementado un árbol de despacho compilado.
- **Rendimiento**: la búsqueda sigue el árbol radix y depende de los segmentos de ruta
  coincidentes. Esta referencia de API no establece una cota de latencia portable.

## Documentación relacionada {#related-documentation}

- [Manejador y extractores](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Rutas con tipos de refinamiento](./refined_routes)
- [Oyente](./listener)
