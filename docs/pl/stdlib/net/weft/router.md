---
sidebar_position: 4
title: Router — dyspozytor oparty na drzewie radix
description: Dopasowywanie ścieżek w czasie O(k) na drzewie radix. Segmenty statyczne / parametrowe / wieloznaczne. Zagnieżdżanie podrouterów z usuwaniem prefiksu. Rozsyłanie świadome metod. Monotoniczność parametrów z typami uściślającymi weryfikowana przez SMT.
locale: "pl"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/pl/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

Router dopasowuje każde żądanie według metody HTTP oraz segmentów ścieżki. Sam implementuje `Handler`, dzięki czemu `Router` można komponować wewnątrz innego `Router` za pomocą `.nest()`, opakowywać w `.layer()` oraz wykorzystywać jako główny handler `WeftApp`.

Źródło: `core/net/weft/router.vr`.

## Wzorce ścieżek {#path-patterns}

Trzy rodzaje segmentów:

| Postać | Dopasowanie | Przechowywany jako |
|---|---|---|
| `/literal` | dokładnie `"literal"` | `Segment.Static(Text)` |
| `/:name` | dowolny pojedynczy segment | `Segment.Param(Text)` |
| `/*name` | ogon (jeden lub więcej segmentów) | `Segment.Wildcard(Text)` |

Segment wieloznaczny (wildcard) musi być **ostatnim** segmentem wzorca. Umieszczenie go w środku powoduje panikę w `Router.route` w czasie kompilacji.

Segmenty statyczne mają priorytet przed `:param`, które mają priorytet przed `*wildcard`. W obrębie segmentów statycznych wygrywa najdłuższe dokładne dopasowanie — jest to standardowe ujednoznacznianie drzewa radix.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // dokładne
    .route("/users/:id",      Method.Get, get_user)          // parametr
    .route("/users/admin",    Method.Get, get_admin_user)    // dokładne wygrywa
    .route("/static/*path",   Method.Get, serve_static);     // wieloznaczny
```

Ścieżka `/users/admin` dopasowuje `get_admin_user`, a nie `get_user(/users/:id)`.

## Rozsyłanie świadome metod {#method-aware-dispatch}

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

Pięć skrótów metod to cukier składniowy dla `.route(pattern, Method.X, handler)`. W przypadku warunkowego `PUT` lub obsługi `OPTIONS` należy użyć bezpośrednio `.route`.

Rejestracja handlera dla istniejącej metody i ścieżki zastępuje ten wpis. Żądanie, którego metoda nie ma wpisu, przechodzi dalej do zagnieżdżonych routerów i skonfigurowanej obsługi zastępczej (`fallback`). W razie braku dopasowania i obsługi zastępczej rozsyłanie zwraca `WeftError.RouteNotFound`.

Handler może zwrócić własny typ błędu implementujący `IntoResponse`. Domyślnie router zwraca odpowiedź wyprodukowaną przez tę implementację, włącznie z jej statusem i treścią. Handler zwracający `WeftError.Timeout` zachowuje ten błąd dla wywołującego rozsyłanie. W systemie macOS natywny program rejestrujący i rozsyłający wiele takich handlerów może zakończyć się błędem naruszenia ochrony pamięci (segmentation fault). Interpreter zwraca poszczególne odpowiedzi.

## Zagnieżdżanie — `.nest()` {#nesting-nest}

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

Prefiks ścieżki jest **usuwany**, zanim zobaczy go wewnętrzny router — `list_users_v1` widzi swoją ścieżkę jako `/users`, co pasuje do wewnętrznego wzorca.

Kolejność rejestracji zagnieżdżonej ma znaczenie: wygrywa **pierwszy** pasujący zagnieżdżony prefiks. Najpierw sprawdzane jest drzewo główne; zagnieżdżone uruchamiają się wyłącznie przy braku trafienia w głównym; na końcu uruchamia się `.fallback`, gdy żadne drzewo nie dopasuje trasy.

Zagnieżdżony prefiks musi:

- zaczynać się od `/`,
- nie kończyć się na `/` (z wyjątkiem samego korzenia `/`, który jest przypadkiem szczególnym).

`/api/v1/` jest normalizowane do `/api/v1` w momencie rejestracji.

## Obsługa zastępcza — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Przechwycenie awaryjne (catch-all), gdy żadna trasa nie pasuje. Typowe użycie:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // ostatnia deska ratunku: próba zaserwowania pliku statycznego
```

Bez `.fallback` niedopasowane żądanie otrzymuje `WeftError.RouteNotFound`, co przekłada się na 404 Not Found.

## Dołączanie warstw {#layer-attachment}

Sam `Router` jest `Handler`-em, więc:

```verum
// `layer` należy do `ServiceBuilder`, a nie do `Router` — router jest
// najbardziej wewnętrzną usługą, a budowniczy go opakowuje. Zweryfikowano względem
// `core/net/weft/service.vr` (`ServiceBuilder.new / layer / build`) oraz
// przykładu roboczego w `core/net/weft/timeout.vr`.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // najbardziej zewnętrzna pierwsza; opakowuje cały router
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

Warstwy można również nakładać **na poszczególne podroutery**:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` lub `mtls`; nie ma `admin_only` — zawężenie zakresu zapewnia
    // poniższe `nest`, a nie warstwa.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // uwierzytelnianie dotyczy tylko /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // śledzenie dotyczy wszystkiego
    .build();
```

## `match_request` — interfejs bezpośredniego dopasowania {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Pomyślne dopasowanie wypełnia `req.path_params` i zapożycza zarejestrowany `RouteHandler` z routera. Jego metoda `Handler.handle` zwraca `Result<Response, WeftError>`.

## Trasy z typami uściślającymi {#refinement-typed-routes}

Kluczowa funkcja. Trasa może deklarować ograniczenia na poziomie typów dla swoich parametrów, a kompilator dowodzi w czasie sprawdzania typów, że sygnatura handlera jest zgodna ze wzorcem URL.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT już dowiodło: version to jedno z v1/v2/v3,
    // id należy do [1, 10^9]. Sprawdzenia obronne są dowodliwie zbędne.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

Jeśli zapomnisz zaktualizować `ValidApiVersion` o `"v4"`, trasa `/api/v4/users/42` zwróci 400 (naruszenie uściślenia). Jeśli zarejestrujesz dla `/api/:version/users/:id` handler oczekujący `PathParam<DifferentRefinement>`, kompilator odrzuci rejestrację z kontrprzykładem wyprowadzonym przez SMT.

Jest to reguła **monotonicznej kompozycji uściśleń**:

1. **Zawężanie (narrowing)**: parametr handlera `P` akceptuje wartość ekstraktora `Q` wyłącznie wtedy, gdy `Q ⊆ P` (SMT dowodzi implikacji).
2. **Poszerzanie (widening)**: zabronione bez jawnego `refinement_cast` (rzadkie, na potrzeby interoperacyjności ze starszym kodem).
3. **Łańcuch**: ekstraktor → zawężenie przez middleware → parametr handlera — SMT przechodzi cały łańcuch.
4. **Budżet SMT**: każde zobowiązanie ma limit czasu `@verify` (domyślnie 200 ms w trybie `static`, 20 ms w trybie `fast`, 5 s w trybie `thorough`).
5. **Pamięć podręczna**: wyniki są memoizowane, dzięki czemu kolejne kompilacje ponownie wykorzystują dowody.

Zobacz [refined_routes](./refined_routes), aby poznać pomost między systemem typów uściślających języka a routerem.

## Drzewo decyzyjne czasu kompilacji {#compile-time-decision-tree}

Przyszłe rozszerzenie: zbiór wzorców routera jest przekształcany w statyczne drzewo decyzyjne w czasie kompilacji za pomocą `meta fn`. Wynikiem jest stała funkcja `dispatch` kompilująca się do tablicy skoków — zero wyszukiwania w mapie skrótów w czasie wykonania, zero alokacji na żądanie.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // Sprawdzane przez SMT pod kątem niejednoznaczności. Wynikiem jest statyczne drzewo rozsyłania.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: czy którekolwiek wzorce się nakładają?
    verify_handler_signatures(&routes)?;   // SMT: czy ekstraktor jest nadzbiorem uściślenia trasy?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

Kompilacja tras w czasie kompilacji nie jest obecnie zaimplementowana; routing w czasie wykonania korzysta z opisanego wyżej drzewa radix.

## Status {#status}

- **Implementacja**: kompletna (drzewo radix, nest, fallback, layer).
- **Zgodność**: testy `router_basic` oraz `router_nest` przechodzą pomyślnie.
- **Rozsyłanie czasu kompilacji**: skompilowane drzewo rozsyłania nie jest zaimplementowane.
- **Wydajność**: wyszukiwanie podąża za drzewem radix i zależy od dopasowanych segmentów ścieżki. Niniejsza dokumentacja API nie ustanawia żadnego przenośnego ograniczenia opóźnienia.

## Powiązana dokumentacja {#related-documentation}

- [Handler i ekstraktory](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Trasy z typami uściślającymi](./refined_routes)
- [Listener](./listener)
