---
sidebar_position: 4
title: "Маршрутизатор (Router) — диспетчер на базе радикс-дерева"
description: "Сопоставление путей за O(k) на базе радикс-дерева. Статические, параметрические и подстановочные сегменты. Вложение подмаршрутизаторов с удалением префикса. Диспетчеризация с учётом HTTP-метода. Монотонность параметров с типами-уточнениями, верифицируемая SMT."
locale: "ru"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/ru/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

Маршрутизатор сопоставляет каждый запрос по HTTP-методу и сегментам пути. Он
сам реализует `Handler`, поэтому `Router` можно вкладывать
внутрь другого `Router` через `.nest()`, оборачивать с помощью `.layer()`
и использовать как корневой обработчик `WeftApp`.

Исходный код: `core/net/weft/router.vr`.

## Шаблоны путей {#path-patterns}

Три типа сегментов:

| Форма | Сопоставление | Хранимое значение |
|---|---|---|
| `/literal` | точное совпадение `"literal"` | `Segment.Static(Text)` |
| `/:name` | любой одиночный сегмент | `Segment.Param(Text)` |
| `/*name` | хвост (один или более сегментов) | `Segment.Wildcard(Text)` |

Подстановочный сегмент (wildcard) должен быть **последним** сегментом шаблона. Подстановочный сегмент
в середине вызывает панику `Router.route` на этапе регистрации.

Статические сегменты имеют приоритет над `:param`, который имеет приоритет
над `*wildcard`. Среди статических сегментов побеждает самое длинное точное совпадение —
это стандартное разрешение неоднозначности в радикс-дереве.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // точное совпадение
    .route("/users/:id",      Method.Get, get_user)          // параметр
    .route("/users/admin",    Method.Get, get_admin_user)    // точное совпадение побеждает
    .route("/static/*path",   Method.Get, serve_static);     // подстановочный сегмент
```

Путь `/users/admin` сопоставляется с `get_admin_user`, а не с `get_user(/users/:id)`.

## Диспетчеризация с учётом метода {#method-aware-dispatch}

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

Пять сокращений для методов — это синтаксический сахар поверх
`.route(pattern, Method.X, handler)`. Для условного `PUT`
или обработки `OPTIONS` используйте `.route` напрямую.

Регистрация обработчика для существующих метода и пути заменяет эту запись.
Запрос, для метода которого нет записи, продолжает поиск во вложенных маршрутизаторах и в
настроенном резервном обработчике. При отсутствии совпадения и резервного обработчика диспетчеризация возвращает
`WeftError.RouteNotFound`.

Обработчик может возвращать собственный тип ошибки, реализующий `IntoResponse`.
По умолчанию маршрутизатор возвращает ответ, сформированный этой реализацией,
включая его статус и тело. Обработчик, возвращающий `WeftError.Timeout`,
сохраняет ошибку для вызывающего кода диспетчеризации. В macOS нативная программа,
которая регистрирует и диспетчеризует несколько таких обработчиков, может завершиться с
ошибкой сегментации (segmentation fault). Интерпретатор возвращает отдельные ответы.

## Вложение — `.nest()` {#nesting-nest}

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

Префикс пути **удаляется** перед тем, как запрос увидит внутренний маршрутизатор —
`list_users_v1` видит свой путь как `/users`, что соответствует
внутреннему шаблону.

Порядок регистрации вложенных маршрутизаторов имеет значение: побеждает **первый** совпавший
вложенный префикс. Сначала проверяется основное дерево; вложенные запускаются только при
промахе основного; наконец, `.fallback` запускается при отсутствии совпадения во всех деревьях.

Вложенный префикс должен:

- начинаться с `/`,
- не заканчиваться на `/` (за исключением корня `/`, который является особым случаем).

`/api/v1/` нормализуется к `/api/v1` при регистрации.

## Резервный обработчик — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Универсальный перехватчик на случай, когда ни один маршрут не совпал. Типичное использование:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // последний рубеж: попытка отдать статический файл
```

Без `.fallback` несовпавший запрос получает `WeftError.RouteNotFound`,
что преобразуется в 404 Not Found.

## Подключение слоёв {#layer-attachment}

Сам `Router` является `Handler`, поэтому:

```verum
// `layer` принадлежит `ServiceBuilder`, а не `Router` — маршрутизатор является
// самым внутренним сервисом, и строитель оборачивает его. Проверено по
// `core/net/weft/service.vr` (`ServiceBuilder.new / layer / build`) и
// рабочему примеру в `core/net/weft/timeout.vr`.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // самый внешний первым; оборачивает весь маршрутизатор
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, всплеск
    .build();
```

Также можно навешивать слои **на отдельные подмаршрутизаторы**:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` или `mtls`; метода `admin_only` нет — область действия задаётся
    // через `nest` ниже, а не через слой.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // аутентификация действует только на /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // трассировка применяется ко всему
    .build();
```

## `match_request` — прямой API сопоставления {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Успешное сопоставление заполняет `req.path_params` и заимствует зарегистрированный
`RouteHandler` из маршрутизатора. Его метод `Handler.handle` возвращает
`Result<Response, WeftError>`.

## Маршруты с типами-уточнениями {#refinement-typed-routes}

Ключевая возможность. Маршрут может объявлять ограничения уровня типов на
свои параметры, а компилятор на этапе проверки типов доказывает, что
сигнатура обработчика совместима с шаблоном URL.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT уже доказал: version — одно из v1/v2/v3,
    // а id лежит в [1, 10^9]. Защитные проверки доказуемо не нужны.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

Если забыть обновить `ValidApiVersion`, добавив `"v4"`, маршрут
`/api/v4/users/42` вернёт 400 (нарушение типа-уточнения). Если
зарегистрировать для `/api/:version/users/:id` обработчик, ожидающий
`PathParam<DifferentRefinement>`, компилятор отклонит регистрацию
с контрпримером, найденным SMT.

Это правило **монотонной композиции уточнений**:

1. **Сужение**: параметр обработчика `P` принимает значение экстрактора
   `Q` только если `Q ⊆ P` (SMT доказывает импликацию).
2. **Расширение**: запрещено без явного `refinement_cast` (редкий случай,
   для взаимодействия с унаследованным кодом).
3. **Цепочка**: экстрактор → сужение в промежуточном ПО → параметр обработчика —
   SMT проходит всю цепочку.
4. **Бюджет SMT**: каждое обязательство имеет тайм-аут `@verify` (по умолчанию
   200 мс в режиме `static`, 20 мс в `fast`, 5 с в `thorough`).
5. **Кэширование**: результаты мемоизируются, чтобы повторные сборки переиспользовали доказательства.

См. [refined_routes](./refined_routes) о связующем слое между языковой системой типов-уточнений и маршрутизатором.

## Дерево решений времени компиляции {#compile-time-decision-tree}

Будущее расширение: множество шаблонов маршрутизатора преобразуется в
статическое дерево решений на этапе компиляции с помощью `meta fn`. В результате получается
константная функция `dispatch`, компилируемая в таблицу переходов — без
поиска в хеш-таблице во время выполнения и без выделений памяти на запрос.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // Проверяется SMT на отсутствие неоднозначности. Результат — статическое дерево диспетчеризации.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: пересекаются ли какие-либо шаблоны?
    verify_handler_signatures(&routes)?;   // SMT: является ли экстрактор надмножеством уточнения маршрута?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

Компиляция маршрутов во время компиляции в настоящее время не реализована; маршрутизация во время выполнения использует описанное выше радикс-дерево.

## Статус {#status}

- **Реализация**: завершена (радикс-дерево, `nest`, `fallback`, слои).
- **Соответствие**: тесты `router_basic` и `router_nest` проходят.
- **Диспетчеризация времени компиляции**: скомпилированное дерево диспетчеризации не реализовано.
- **Производительность**: поиск следует по радикс-дереву и зависит от сопоставляемых
  сегментов пути. Настоящий справочник API не устанавливает переносимой оценки задержки.

## Связанная документация {#related-documentation}

- [Обработчики и экстракторы](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Маршруты с типами-уточнениями](./refined_routes)
- [Слушатель (Listener)](./listener)
