---
sidebar_position: 4
title: Router — Radix-Baum-Dispatcher
description: "HTTP-Routing über Radix-Baum mit statischen, parametrisierten und Wildcard-Segmenten, Sub-Router-Verschachtelung mit Präfixentfernung, Fallback-Handlern und Middleware-Wrapping."
status: partial
status_detail: "core-tests/net/weft/router besteht unter dem Interpreter und deckt statische Routen, :param- und *wildcard-Erfassungen, HTTP-Methodenunterscheidung, Verschachtelung sowie Fallbacks ab; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/de/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` gleicht eingehende HTTP-Anfragen nach Methode und Pfadsegmenten auf
einem Radix-Baum ab. Da `Router` `Handler` implementiert, kann ein Router als
Wurzel-Handler von `WeftApp` dienen, über `.nest()` in übergeordnete Router
komponiert oder über `ServiceBuilder` mit Middleware umschlossen werden.

## Schnellstart {#quick-start}

Stellen Sie einen Wurzel-`Router` zusammen und verschachteln Sie einen versionierten Sub-Router unter einem Pfadpräfix:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Pfadmuster und Vorrang {#path-patterns-and-precedence}

| Segmentsyntax | Passt auf | Interne Repräsentation (privates `Segment`) |
| --- | --- | --- |
| `/literal` | Exaktes literales Segment `"literal"` | `Segment.Static(Text)` |
| `/:name` | Beliebiges einzelnes nicht-leeres Segment, gespeichert in `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Nachfolgender Pfadrest (ein oder mehrere Segmente) | `Segment.Wildcard(Text)` |

- Ein Wildcard-Segment (`*name`) muss das **letzte** Segment des Musters sein;
  das Platzieren eines Wildcards in der Mitte löst bei der Routenregistrierung
  eine Panic aus.
- Statische Segmente haben Vorrang vor `:param`-Segmenten, die wiederum Vorrang
  vor `*wildcard`-Segmenten haben.

`Router.route` akzeptiert jeden Typ, der `Handler` (`core.net.weft.handler.Handler`) implementiert:

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // exakt
        .route("/users/:id",    Method.Get, GetUserHandler {})      // Parameter
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // exakt schlägt :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // Wildcard-Rest
}
```

`/users/admin` dispatcht zu `GetAdminHandler` statt zu `GetUserHandler`.

## Methodenbewusstes Dispatching {#method-aware-dispatch}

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

- Die fünf Kurzmethoden leiten direkt an `.route(pattern, Method.<X>, handler)`
  weiter. Verwenden Sie `.route(...)` für `Head`, `Options`, `Trace` oder
  `Connect`.
- Das Registrieren eines zweiten Handlers für dasselbe `(pattern, method)`
  ersetzt den vorherigen Eintrag.
- Eine Anfrage, deren Pfad auf keinen Handler für ihre HTTP-Methode passt, fällt
  durch auf verschachtelte Router und dann auf `.fallback(...)`. Ohne Treffer
  oder Fallback gibt das Dispatching `WeftError.RouteNotFound` (HTTP 404) zurück.
- Handler, die einen eigenen Fehler mit `IntoResponse` zurückgeben, rendern
  ihre Antwort an der Router-Grenze über `into_route_result`, während
  `WeftError`-Varianten (wie `WeftError.Timeout`) als `Result.Err(WeftError)`
  weitergeleitet werden, sodass äußere Middleware sie klassifizieren kann.

:::note{title="Hinweis zum nativen Dispatch unter macOS"}
Unter macOS kann ein natives AOT-Binary, das mehrere verschiedene Handler mit
benutzerdefinierten `IntoResponse`-Fehlern registriert und aufruft, derzeit auf
einen Speicherzugriffsfehler stoßen; der Interpreter führt diese Dispatches
sauber aus.
:::

## Sub-Router verschachteln (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` hängt einen weiteren **`Router`** unter `prefix` ein und
entfernt `prefix` vor dem Dispatching an `inner` aus `req.path`:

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

- `prefix` muss mit `/` beginnen; abschließende Schrägstriche wie `/api/v1/`
  werden bei der Registrierung zu `/api/v1` normalisiert.
- Die Dispatch-Reihenfolge ist: zuerst der Haupt-Radix-Baum, dann verschachtelte
  Router in Registrierungsreihenfolge (das erste passende Präfix gewinnt), dann
  `.fallback(...)`.

## Fallback-Handler (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Registriert einen Auffang-Handler, der aufgerufen wird, wenn weder der
Hauptbaum noch ein verschachtelter Router passt. Ohne Fallback geben nicht
passende Anfragen `WeftError.RouteNotFound` zurück.

## Middleware-Layer anhängen {#attaching-middleware-layers}

Middleware-Layer werden über `ServiceBuilder` angehängt (wobei jeder Layer als
Referenz `&L` übergeben wird), niemals über eine Methode auf `Router`:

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

### Middleware auf einen Teilbaum begrenzen {#scoping-middleware-to-a-sub-tree}

Da `Router.nest(prefix, inner)` `inner: Router` erwartet (und keinen beliebig
eingewickelten `Handler`), hängen Sie routenspezifische Middleware entweder an,
indem Sie einzelne Handler vor der Registrierung am Sub-Router einwickeln, oder
indem Sie den Layer auf den gesamten Router anwenden und den Pfad innerhalb
eines Middleware-Layers prüfen:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Den Admin-Handler direkt einwickeln und anschließend in einen Admin-Router einbinden.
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

## Direktes Matching (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Befüllt `req.path_params` bei einem Treffer und leiht den registrierten
`RouteHandler` aus (dessen `Handler.handle` `Result<Response, WeftError>`
zurückgibt).

## Erfasste Pfadparameter validieren {#validating-captured-path-parameters}

Handler nehmen `req: WeftRequest` entgegen und validieren Pfaderfassungen
explizit mithilfe von `req.path_param(...)` /
`core.net.weft.handler.{path_text, path_int}` oder den prädikatgeprüften
Extraktoren `refined_path_int` und `refined_path_text` in
[`core.net.weft.refined_routes`](./refined_routes). Ungültige Parameter liefern
`ExtractRejection`, was als HTTP `400 Bad Request` gerendert wird.

## Siehe auch {#see-also}

- [Handler & FromRequest-Extraktoren](./handler)
- [Pfadparameter validieren (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
