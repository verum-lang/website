---
sidebar_position: 4
title: Router — répartiteur par arbre radix
description: Routage HTTP par arbre radix avec segments statiques, paramétrés et génériques, imbrication de sous-routeurs avec suppression de préfixe, gestionnaires de repli et enveloppement par intergiciels.
status: partial
status_detail: "core-tests/net/weft/router réussit sous l'interpréteur en couvrant les routes statiques, les captures :param et *wildcard, la discrimination par méthode HTTP, l'imbrication et les gestionnaires de repli ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/fr/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` fait correspondre les requêtes HTTP entrantes selon leur méthode et leurs segments de chemin sur un arbre radix. Puisque `Router` implémente `Handler`, un routeur peut servir de gestionnaire racine `WeftApp`, être composé dans des routeurs parents via `.nest()`, ou être enveloppé avec des intergiciels via `ServiceBuilder`.

## Démarrage rapide {#quick-start}

Assemblez un `Router` racine et imbriquez un sous-routeur versionné sous un préfixe de chemin :

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Motifs de chemin et priorité {#path-patterns-and-precedence}

| Syntaxe du segment | Correspondance | Représentation interne (`Segment` privé) |
| --- | --- | --- |
| `/literal` | Segment littéral exact `"literal"` | `Segment.Static(Text)` |
| `/:name` | Tout segment unique non vide, stocké dans `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Queue de chemin restante (un ou plusieurs segments) | `Segment.Wildcard(Text)` |

- Un segment générique (`*name`) doit être le **dernier** segment du motif ; placer un segment générique au milieu déclenche une panique lors de l’enregistrement de la route.
- Les segments statiques ont priorité sur les segments `:param`, qui ont eux-mêmes priorité sur les segments `*wildcard`.

`Router.route` accepte tout type implémentant `Handler` (`core.net.weft.handler.Handler`) :

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // exact
        .route("/users/:id",    Method.Get, GetUserHandler {})      // param
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // exact l’emporte sur :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // queue générique
}
```

`/users/admin` est acheminé vers `GetAdminHandler` plutôt que vers `GetUserHandler`.

## Répartition sensible à la méthode {#method-aware-dispatch}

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

- Les cinq méthodes abrégées transmettent directement à `.route(pattern, Method.<X>, handler)`. Utilisez `.route(...)` pour `Head`, `Options`, `Trace` ou `Connect`.
- Enregistrer un second gestionnaire pour le même couple `(pattern, method)` remplace l’entrée précédente.
- Une requête dont le chemin ne correspond à aucun gestionnaire pour sa méthode HTTP passe aux routeurs imbriqués puis à `.fallback(...)`. Sans correspondance ni repli, la répartition renvoie `WeftError.RouteNotFound` (HTTP 404).
- Les gestionnaires renvoyant une erreur personnalisée implémentant `IntoResponse` rendent leur réponse à la frontière du routeur via `into_route_result`, tandis que les variantes de `WeftError` (comme `WeftError.Timeout`) se propagent en tant que `Result.Err(WeftError)` afin que les intergiciels externes puissent les classifier.

:::note{title="Note sur la répartition native sous macOS"}
Sous macOS, un binaire AOT natif qui enregistre et répartit plusieurs gestionnaires distincts renvoyant des erreurs `IntoResponse` personnalisées peut actuellement subir une erreur de segmentation ; l’interpréteur exécute ces répartitions proprement.
:::

## Imbriquer des sous-routeurs (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` monte un autre **`Router`** sous `prefix`, en retirant `prefix` de `req.path` avant de répartir vers `inner` :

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

- `prefix` doit commencer par `/` ; les barres obliques finales comme `/api/v1/` sont normalisées en `/api/v1` lors de l’enregistrement.
- L’ordre de répartition est : d’abord l’arbre radix principal, puis les routeurs imbriqués dans l’ordre d’enregistrement (le premier préfixe correspondant l’emporte), puis `.fallback(...)`.

## Gestionnaires de repli (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Enregistre un gestionnaire fourre-tout invoqué lorsque ni l’arbre principal ni aucun routeur imbriqué ne correspond. Sans repli, les requêtes sans correspondance renvoient `WeftError.RouteNotFound`.

## Attacher des couches d’intergiciels {#attaching-middleware-layers}

Les couches d’intergiciels s’attachent via `ServiceBuilder` (en passant chaque couche par référence `&L`), jamais via une méthode sur `Router` :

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

### Restreindre un intergiciel à un sous-arbre {#scoping-middleware-to-a-sub-tree}

Puisque `Router.nest(prefix, inner)` exige `inner: Router` (et non un `Handler` enveloppé arbitraire), attachez les intergiciels propres à une route soit en enveloppant les gestionnaires individuels avant de les enregistrer sur le sous-routeur, soit en appliquant la couche au routeur entier et en vérifiant le chemin dans une couche d’intergiciel :

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Envelopper directement le gestionnaire admin, puis le monter dans un Router admin.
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

## Correspondance directe (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Remplit `req.path_params` en cas de correspondance et emprunte le `RouteHandler` enregistré (dont `Handler.handle` renvoie `Result<Response, WeftError>`).

## Valider les paramètres de chemin capturés {#validating-captured-path-parameters}

Les gestionnaires prennent `req: WeftRequest` et valident explicitement les captures de chemin à l’aide de `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` ou des extracteurs à prédicat vérifié `refined_path_int` et `refined_path_text` dans [`core.net.weft.refined_routes`](./refined_routes). Les paramètres invalides renvoient `ExtractRejection`, qui s’affiche en HTTP `400 Bad Request`.

## Voir aussi {#see-also}

- [Extracteurs Handler et FromRequest](./handler)
- [Valider les paramètres de chemin (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
