---
sidebar_position: 4
title: "Router — dispatcher ad albero radix"
description: "Routing HTTP su albero radix con segmenti statici, parametrici e wildcard, annidamento di sub-router con rimozione del prefisso, handler di fallback e wrapping con middleware."
status: partial
status_detail: "core-tests/net/weft/router passa sotto l'interprete coprendo rotte statiche, catture :param e *wildcard, discriminazione dei metodi HTTP, annidamento e fallback; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/it/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` abbina le richieste HTTP in ingresso per metodo e segmenti di percorso
su un albero radix. Poiché `Router` implementa `Handler`, un router può fungere
da handler radice di `WeftApp`, essere composto dentro router genitori tramite
`.nest()`, oppure essere avvolto da middleware tramite `ServiceBuilder`.

## Avvio rapido {#quick-start}

Assemblare un `Router` radice e annidare un sub-router con versione sotto un prefisso di percorso:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Pattern di percorso e precedenza {#path-patterns-and-precedence}

| Sintassi del segmento | Corrispondenza | Rappresentazione interna (`Segment` privato) |
| --- | --- | --- |
| `/literal` | Segmento letterale esatto `"literal"` | `Segment.Static(Text)` |
| `/:name` | Qualsiasi singolo segmento non vuoto, salvato in `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Coda finale del percorso (uno o più segmenti) | `Segment.Wildcard(Text)` |

- Un segmento wildcard (`*name`) deve essere l'**ultimo** segmento del
  pattern; inserire un wildcard nel mezzo genera un panic al momento della
  registrazione della rotta.
- I segmenti statici hanno la precedenza sui segmenti `:param`, i quali hanno la
  precedenza sui segmenti `*wildcard`.

`Router.route` accetta qualsiasi tipo che implementa `Handler` (`core.net.weft.handler.Handler`):

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // esatto
        .route("/users/:id",    Method.Get, GetUserHandler {})      // parametro
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // esatto batte :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // coda wildcard
}
```

`/users/admin` effettua il dispatch verso `GetAdminHandler` anziché `GetUserHandler`.

## Dispatch sensibile al metodo {#method-aware-dispatch}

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

- I cinque metodi abbreviati inoltrano direttamente a
  `.route(pattern, Method.<X>, handler)`. Usa `.route(...)` per `Head`,
  `Options`, `Trace` o `Connect`.
- Registrare un secondo handler per la stessa coppia `(pattern, method)`
  sostituisce la voce precedente.
- Una richiesta il cui percorso non corrisponde ad alcun handler per il suo
  metodo HTTP prosegue verso i router annidati e quindi verso `.fallback(...)`.
  Senza corrispondenza né fallback, il dispatch restituisce
  `WeftError.RouteNotFound` (HTTP 404).
- Gli handler che restituiscono un errore personalizzato che implementa
  `IntoResponse` rendono la propria risposta al confine del router tramite
  `into_route_result`, mentre le varianti `WeftError` (come
  `WeftError.Timeout`) si propagano come `Result.Err(WeftError)` affinché il
  middleware esterno possa classificarle.

:::note{title="Nota sul dispatch nativo su macOS"}
Su macOS, un binario AOT nativo che registra ed effettua il dispatch di più
handler distinti che restituiscono errori `IntoResponse` personalizzati può
attualmente incorrere in un errore di segmentazione; l'interprete esegue tali
dispatch senza problemi.
:::

## Annidamento di sub-router (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` monta un altro **`Router`** sotto `prefix`, rimuovendo
`prefix` da `req.path` prima di effettuare il dispatch verso `inner`:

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

- `prefix` deve iniziare con `/`; gli slash finali come `/api/v1/` vengono
  normalizzati in `/api/v1` alla registrazione.
- L'ordine di dispatch è: prima l'albero radix principale, poi i router annidati
  in ordine di registrazione (vince il primo prefisso corrispondente), infine
  `.fallback(...)`.

## Handler di fallback (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Registra un handler catch-all invocato quando né l'albero principale né alcun
router annidato corrisponde. Senza un fallback, le richieste non abbinate
restituiscono `WeftError.RouteNotFound`.

## Collegamento dei layer middleware {#attaching-middleware-layers}

I layer middleware si collegano tramite `ServiceBuilder` (passando ciascun
layer per riferimento `&L`), mai tramite un metodo su `Router`:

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

### Limitare un middleware a un sottoalbero {#scoping-middleware-to-a-sub-tree}

Poiché `Router.nest(prefix, inner)` richiede `inner: Router` (non un `Handler`
generico avvolto), applica il middleware con ambito di rotta avvolgendo i
singoli handler prima di registrarli sul sub-router, oppure applicando il layer
all'intero router e controllando il percorso all'interno di un layer middleware:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Avvolgi direttamente l'handler admin, poi montalo in un Router admin.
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

## Corrispondenza diretta (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Popola `req.path_params` in caso di corrispondenza e prende in prestito il
`RouteHandler` registrato (il cui `Handler.handle` restituisce
`Result<Response, WeftError>`).

## Validazione dei parametri di percorso catturati {#validating-captured-path-parameters}

Gli handler accettano `req: WeftRequest` e convalidano esplicitamente le
catture di percorso usando `req.path_param(...)` /
`core.net.weft.handler.{path_text, path_int}` oppure gli estrattori controllati
da predicato `refined_path_int` e `refined_path_text` in
[`core.net.weft.refined_routes`](./refined_routes). I parametri non validi
restituiscono `ExtractRejection`, che viene reso come HTTP `400 Bad Request`.

## Voci correlate {#see-also}

- [Handler ed estrattori FromRequest](./handler)
- [Validazione dei parametri di percorso (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
