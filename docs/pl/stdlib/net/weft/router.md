---
sidebar_position: 4
title: Router — dyspozytor oparty na drzewie radix
description: "Routing HTTP na drzewie radix z segmentami statycznymi, parametrowymi i wieloznacznymi, zagnieżdżaniem podrouterów z usuwaniem prefiksu, handlerami awaryjnymi oraz opakowywaniem warstwami middleware."
status: partial
status_detail: "core-tests/net/weft/router przechodzi w interpreterze, obejmując trasy statyczne, przechwytywanie :param i *wildcard, rozróżnianie metod HTTP, zagnieżdżanie oraz trasy awaryjne (fallback); parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/pl/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` dopasowuje przychodzące żądania HTTP według metody oraz segmentów ścieżki na drzewie radix. Ponieważ `Router` implementuje `Handler`, może służyć jako główny handler `WeftApp`, być komponowany wewnątrz nadrzędnych routerów przez `.nest()` lub zostać opakowany w middleware za pomocą `ServiceBuilder`.

## Szybki start {#quick-start}

Złóż główny `Router` i zagnieźdź w nim wersjonowany podrouter pod prefiksem ścieżki:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Wzorce ścieżek i pierwszeństwo {#path-patterns-and-precedence}

| Składnia segmentu | Dopasowanie | Reprezentacja wewnętrzna (prywatny `Segment`) |
| --- | --- | --- |
| `/literal` | Dokładny segment literałowy `"literal"` | `Segment.Static(Text)` |
| `/:name` | Dowolny pojedynczy niepusty segment, zapisywany w `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Końcowy ogon ścieżki (jeden lub więcej segmentów) | `Segment.Wildcard(Text)` |

- Segment wieloznaczny (`*name`) musi być **ostatnim** segmentem wzorca; umieszczenie go w środku wywołuje panikę podczas rejestracji trasy.
- Segmenty statyczne mają pierwszeństwo przed segmentami `:param`, a te z kolei przed segmentami `*wildcard`.

`Router.route` przyjmuje dowolny typ implementujący `Handler` (`core.net.weft.handler.Handler`):

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // dokładne
        .route("/users/:id",    Method.Get, GetUserHandler {})      // parametr
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // dokładne wygrywa z :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // ogon wieloznaczny
}
```

Żądanie `/users/admin` trafia do `GetAdminHandler` zamiast `GetUserHandler`.

## Rozsyłanie świadome metod {#method-aware-dispatch}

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

- Pięć metod skróconych przekazuje wywołanie bezpośrednio do `.route(pattern, Method.<X>, handler)`. Dla metod `Head`, `Options`, `Trace` lub `Connect` użyj `.route(...)`.
- Zarejestrowanie drugiego handlera dla tej samej pary `(pattern, method)` zastępuje poprzedni wpis.
- Żądanie, którego ścieżka nie pasuje do żadnego handlera dla danej metody HTTP, przechodzi dalej do zagnieżdżonych routerów, a następnie do `.fallback(...)`. W razie braku dopasowania i handlera awaryjnego rozsyłanie zwraca `WeftError.RouteNotFound` (HTTP 404).
- Handlery zwracające własny błąd implementujący `IntoResponse` renderują swoją odpowiedź na granicy routera przez `into_route_result`, natomiast warianty `WeftError` (takie jak `WeftError.Timeout`) propagują się jako `Result.Err(WeftError)`, aby zewnętrzne warstwy middleware mogły je klasyfikować.

:::note{title="Uwaga o natywnym rozsyłaniu na macOS"}
W systemie macOS natywna binarka AOT rejestrująca i rozsyłająca wiele różnych handlerów zwracających własne błędy `IntoResponse` może obecnie natrafić na błąd naruszenia ochrony pamięci (segmentation fault); interpreter wykonuje te wywołania czysto.
:::

## Zagnieżdżanie podrouterów (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` montuje kolejny **`Router`** pod prefiksem `prefix`, usuwając `prefix` z `req.path` przed przekazaniem do `inner`:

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

- `prefix` musi zaczynać się od `/`; końcowe ukośniki, takie jak `/api/v1/`, są normalizowane do `/api/v1` podczas rejestracji.
- Kolejność rozsyłania to: najpierw główne drzewo radix, następnie zagnieżdżone routery w kolejności rejestracji (wygrywa pierwszy pasujący prefiks), a na końcu `.fallback(...)`.

## Handlery awaryjne (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Rejestruje uniwersalny handler wywoływany wtedy, gdy nie pasuje ani główne drzewo, ani żaden zagnieżdżony router. Bez handlera awaryjnego niedopasowane żądania zwracają `WeftError.RouteNotFound`.

## Podpinanie warstw middleware {#attaching-middleware-layers}

Warstwy middleware podpina się przez `ServiceBuilder` (przekazując każdą warstwę przez referencję `&L`), nigdy przez metodę na `Router`:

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

### Zawężanie middleware do poddrzewa {#scoping-middleware-to-a-sub-tree}

Ponieważ `Router.nest(prefix, inner)` wymaga `inner: Router` (a nie dowolnego opakowanego `Handler`), podpinaj middleware ograniczone do trasy albo przez opakowanie pojedynczych handlerów przed rejestracją w podrouterze, albo przez zastosowanie warstwy na całym routerze i sprawdzanie ścieżki wewnątrz warstwy middleware:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Opakuj handler admina bezpośrednio, a następnie zamontuj go w Routerze admina.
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

## Bezpośrednie dopasowywanie (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Wypełnia `req.path_params` przy dopasowaniu i pożycza zarejestrowany `RouteHandler` (którego `Handler.handle` zwraca `Result<Response, WeftError>`).

## Walidacja przechwyconych parametrów ścieżki {#validating-captured-path-parameters}

Handlery przyjmują `req: WeftRequest` i jawnie walidują przechwycenia ścieżki za pomocą `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` albo ekstraktorów sprawdzanych predykatem `refined_path_int` i `refined_path_text` w [`core.net.weft.refined_routes`](./refined_routes). Nieprawidłowe parametry zwracają `ExtractRejection`, które renderuje się jako HTTP `400 Bad Request`.

## Zobacz też {#see-also}

- [Ekstraktory Handler i FromRequest](./handler)
- [Walidacja parametrów ścieżki (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
