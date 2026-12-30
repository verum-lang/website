---
sidebar_position: 4
title: "Router — диспетчер на основі префіксного дерева"
description: "HTTP-маршрутизація на основі префіксного дерева (radix tree) зі статичними, параметризованими та wildcard-сегментами, вкладеними підмаршрутизаторами зі зрізанням префікса, резервними обробниками та обгортанням посередницьким ПЗ."
status: partial
status_detail: "core-tests/net/weft/router проходить в інтерпретаторі, охоплюючи статичні маршрути, захоплення :param і *wildcard, розрізнення методів HTTP, вкладеність та резервні обробники; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/uk/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` зіставляє вхідні HTTP-запити за методом і сегментами шляху на
префіксному дереві (radix tree). Оскільки `Router` реалізує `Handler`, маршрутизатор
може слугувати кореневим обробником `WeftApp`, вкладатися до батьківських
маршрутизаторів через `.nest()` або обгортатися посередницьким ПЗ через `ServiceBuilder`.

## Швидкий старт {#quick-start}

Зберіть кореневий `Router` і вкладіть версійований підмаршрутизатор за префіксом шляху:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Патерни шляхів і пріоритет {#path-patterns-and-precedence}

| Синтаксис сегмента | Збіг | Внутрішнє представлення (приватний `Segment`) |
| --- | --- | --- |
| `/literal` | Точний літеральний сегмент `"literal"` | `Segment.Static(Text)` |
| `/:name` | Будь-який один непорожній сегмент, зберігається у `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Кінцевий хвіст шляху (один або кілька сегментів) | `Segment.Wildcard(Text)` |

- Сегмент із шаблоном підстановки (`*name`) повинен бути **останнім** сегментом патерна; розміщення `*name` посередині викликає паніку під час реєстрації маршруту.
- Статичні сегменти мають пріоритет над `:param`-сегментами, які своєю чергою мають пріоритет над `*wildcard`-сегментами.

`Router.route` приймає будь-який тип, що реалізує `Handler` (`core.net.weft.handler.Handler`):

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // точний
        .route("/users/:id",    Method.Get, GetUserHandler {})      // параметр
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // точний перемагає :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // wildcard-хвіст
}
```

`/users/admin` спрямовується до `GetAdminHandler`, а не до `GetUserHandler`.

## Диспетчеризація з урахуванням методу {#method-aware-dispatch}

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

- П'ять скорочених методів безпосередньо перенаправляють до `.route(pattern, Method.<X>, handler)`. Використовуйте `.route(...)` для `Head`, `Options`, `Trace` або `Connect`.
- Реєстрація другого обробника для тієї самої пари `(pattern, method)` замінює попередній запис.
- Запит, шлях якого не збігається з жодним обробником для його HTTP-методу, переходить до вкладених маршрутизаторів, а потім до `.fallback(...)`. За відсутності збігу й резервного обробника диспетчеризація повертає `WeftError.RouteNotFound` (HTTP 404).
- Обробники, які повертають користувацьку помилку, що реалізує `IntoResponse`, формують свою відповідь на межі маршрутизатора через `into_route_result`, тоді як варіанти `WeftError` (наприклад `WeftError.Timeout`) поширюються як `Result.Err(WeftError)`, щоб зовнішнє посередницьке ПЗ могло їх класифікувати.

:::note{title="Примітка щодо нативної диспетчеризації на macOS"}
На macOS нативний бінарний файл AOT, який реєструє й диспетчеризує кілька окремих обробників із користувацькими помилками `IntoResponse`, наразі може спричинити помилку сегментації; інтерпретатор виконує такі диспетчеризації чисто.
:::

## Вкладення підмаршрутизаторів (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` монтує інший **`Router`** під `prefix`, зрізаючи `prefix` із `req.path` перед диспетчеризацією до `inner`:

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

- `prefix` повинен починатися з `/`; кінцеві слеші, наприклад `/api/v1/`, нормалізуються до `/api/v1` під час реєстрації.
- Порядок диспетчеризації такий: спочатку головне префіксне дерево, потім вкладені маршрутизатори в порядку реєстрації (перемагає перший відповідний префікс), а потім `.fallback(...)`.

## Резервні обробники (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Реєструє універсальний обробник, що викликається, коли не спрацювали ні головне дерево, ні жоден вкладений маршрутизатор. Без резервного обробника незіставлені запити повертають `WeftError.RouteNotFound`.

## Прикріплення шарів посередницького ПЗ {#attaching-middleware-layers}

Шари посередницького ПЗ прикріплюються через `ServiceBuilder` (передаючи кожен шар за посиланням `&L`), ніколи не через метод на `Router`:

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

### Обмеження дії посередницького ПЗ піддеревом {#scoping-middleware-to-a-sub-tree}

Оскільки `Router.nest(prefix, inner)` вимагає `inner: Router` (а не довільний обгорнутий `Handler`), прикріплюйте посередницьке ПЗ для конкретного піддерева або обгортаючи окремі обробники перед їх реєстрацією в підмаршрутизаторі, або застосовуючи шар до всього маршрутизатора з перевіркою шляху всередині шару:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Обгорніть адміністративний обробник безпосередньо, а потім змонтуйте його в admin Router.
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

## Пряме зіставлення (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Заповнює `req.path_params` у разі збігу та позичає зареєстрований `RouteHandler` (чий `Handler.handle` повертає `Result<Response, WeftError>`).

## Валідація захоплених параметрів шляху {#validating-captured-path-parameters}

Обробники приймають `req: WeftRequest` і явно перевіряють захоплення шляху за допомогою `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` або екстракторів із перевіркою предикатів `refined_path_int` і `refined_path_text` у [`core.net.weft.refined_routes`](./refined_routes). Некоректні параметри повертають `ExtractRejection`, що формує відповідь HTTP `400 Bad Request`.

## Див. також {#see-also}

- [Обробник та екстрактори FromRequest](./handler)
- [Валідація параметрів шляху (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
