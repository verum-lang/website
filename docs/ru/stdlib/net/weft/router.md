---
sidebar_position: 4
title: "Маршрутизатор (Router) — диспетчер на базе радикс-дерева"
description: "HTTP-маршрутизация на базе радикс-дерева со статическими, параметризованными и подстановочными сегментами, вложением подмаршрутизаторов с удалением префикса, резервными обработчиками и оборачиванием в middleware."
status: partial
status_detail: "core-tests/net/weft/router проходит в интерпретаторе, покрывая статические маршруты, захваты :param и *wildcard, различение методов HTTP, вложенность и резервные обработчики; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/ru/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` сопоставляет входящие HTTP-запросы по методу и сегментам пути на
радикс-дереве. Поскольку `Router` реализует `Handler`, маршрутизатор может
служить корневым обработчиком `WeftApp`, вкладываться в родительские
маршрутизаторы через `.nest()` или оборачиваться слоями middleware через
`ServiceBuilder`.

## Быстрый старт {#quick-start}

Соберите корневой `Router` и вложите версионированный подмаршрутизатор под префиксом пути:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Шаблоны путей и приоритеты {#path-patterns-and-precedence}

| Синтаксис сегмента | Сопоставление | Внутреннее представление (приватный `Segment`) |
| --- | --- | --- |
| `/literal` | Точное совпадение сегмента `"literal"` | `Segment.Static(Text)` |
| `/:name` | Любой одиночный непустой сегмент, сохраняется в `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Замыкающий хвост пути (один или несколько сегментов) | `Segment.Wildcard(Text)` |

- Подстановочный сегмент (`*name`) обязан быть **последним** сегментом шаблона; размещение подстановки в середине вызывает панику при регистрации маршрута.
- Статические сегменты имеют приоритет над сегментами `:param`, которые имеют приоритет над сегментами `*wildcard`.

`Router.route` принимает любой тип, реализующий `Handler` (`core.net.weft.handler.Handler`):

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // точное совпадение
        .route("/users/:id",    Method.Get, GetUserHandler {})      // параметр
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // точное побеждает :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // подстановочный хвост
}
```

`/users/admin` направляется в `GetAdminHandler`, а не в `GetUserHandler`.

## Диспетчеризация с учётом метода {#method-aware-dispatch}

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

- Пять сокращённых методов напрямую делегируют в `.route(pattern, Method.<X>, handler)`. Используйте `.route(...)` для `Head`, `Options`, `Trace` или `Connect`.
- Регистрация второго обработчика для той же пары `(pattern, method)` заменяет предыдущую запись.
- Запрос, путь которого не подходит ни к одному обработчику для его HTTP-метода, переходит к вложенным маршрутизаторам, а затем к `.fallback(...)`. При отсутствии совпадения и резервного обработчика диспетчеризация возвращает `WeftError.RouteNotFound` (HTTP 404).
- Обработчики, возвращающие пользовательскую ошибку с реализацией `IntoResponse`, отрисовывают свой ответ на границе маршрутизатора через `into_route_result`, тогда как варианты `WeftError` (например, `WeftError.Timeout`) распространяются как `Result.Err(WeftError)`, чтобы внешнее middleware могло их классифицировать.

:::note{title="Примечание по нативной диспетчеризации на macOS"}
На macOS нативный исполняемый файл AOT, регистрирующий и диспетчеризующий несколько различных обработчиков, возвращающих пользовательские ошибки `IntoResponse`, в настоящее время может приводить к ошибке сегментации; интерпретатор выполняет эти диспетчеризации чисто.
:::

## Вложение подмаршрутизаторов (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` монтирует другой **`Router`** под путём `prefix`,
удаляя `prefix` из `req.path` перед передачей управления в `inner`:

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

- `prefix` должен начинаться с `/`; завершающие косые черты вроде `/api/v1/` нормализуются к `/api/v1` при регистрации.
- Порядок диспетчеризации: сначала основное радикс-дерево, затем вложенные маршрутизаторы в порядке регистрации (побеждает первый совпавший префикс), затем `.fallback(...)`.

## Резервные обработчики (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Регистрирует общий обработчик, вызываемый, когда не срабатывает ни основное
дерево, ни один из вложенных маршрутизаторов. Без резервного обработчика
несовпавшие запросы возвращают `WeftError.RouteNotFound`.

## Подключение слоёв middleware {#attaching-middleware-layers}

Слои middleware подключаются через `ServiceBuilder` (с передачей каждого слоя
по ссылке `&L`), а не через метод на `Router`:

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

### Ограничение области действия middleware поддеревом {#scoping-middleware-to-a-sub-tree}

Поскольку `Router.nest(prefix, inner)` требует `inner: Router` (а не
произвольный обёрнутый `Handler`), подключайте middleware для конкретного
маршрута либо оборачивая отдельные обработчики до их регистрации в
подмаршрутизаторе, либо применяя слой ко всему маршрутизатору и проверяя
путь внутри слоя middleware:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Оборачиваем обработчик администратора напрямую, затем монтируем его в Router администратора.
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

## Прямое сопоставление (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

При совпадении заполняет `req.path_params` и заимствует зарегистрированный
`RouteHandler` (чей `Handler.handle` возвращает `Result<Response, WeftError>`).

## Валидация захваченных параметров пути {#validating-captured-path-parameters}

Обработчики принимают `req: WeftRequest` и явно проверяют захваченные сегменты
пути через `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}`
либо через проверяемые предикатами экстракторы `refined_path_int` и
`refined_path_text` в [`core.net.weft.refined_routes`](./refined_routes).
Некорректные параметры возвращают `ExtractRejection`, который отрисовывается
как HTTP `400 Bad Request`.

## См. также {#see-also}

- [Обработчики и экстракторы FromRequest](./handler)
- [Валидация параметров пути (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
