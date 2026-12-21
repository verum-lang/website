---
sidebar_position: 4
title: "Router — диспетчер на основі префіксного дерева"
description: "Зіставлення шляхів за O(k) на префіксному дереві (radix tree). Статичні, параметризовані та wildcard-сегменти. Вкладені маршрутизатори зі зрізанням префікса. Диспетчеризація за методом. Монотонність параметрів із типами-уточненнями, верифікована SMT."
locale: "uk"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/uk/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

Маршрутизатор зіставляє кожен запит за HTTP-методом і сегментами шляху. Він
сам реалізує `Handler`, тому `Router` можна компонувати
всередині іншого `Router` через `.nest()`, обгортати в `.layer()`,
і використовувати як кореневий обробник `WeftApp`.

Джерело: `core/net/weft/router.vr`.

## Патерни шляхів {#path-patterns}

Три типи сегментів:

| Форма | Збіг | Зберігається |
|---|---|---|
| `/literal` | точний збіг `"literal"` | `Segment.Static(Text)` |
| `/:name` | будь-який один сегмент | `Segment.Param(Text)` |
| `/*name` | хвіст (один або кілька сегментів) | `Segment.Wildcard(Text)` |

Wildcard має бути **останнім** сегментом патерну. Wildcard
посередині спричиняє паніку `Router.route` на етапі компіляції.

Статичні сегменти мають пріоритет над `:param`, який має пріоритет
над `*wildcard`. Серед статичних перемагає найдовший точний збіг —
це стандартне розв'язання неоднозначності префіксного дерева.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // точний
    .route("/users/:id",      Method.Get, get_user)          // параметр
    .route("/users/admin",    Method.Get, get_admin_user)    // точний перемагає
    .route("/static/*path",   Method.Get, serve_static);     // wildcard
```

`/users/admin` збігається з `get_admin_user`, а не з `get_user(/users/:id)`.

## Диспетчеризація за методом {#method-aware-dispatch}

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

П'ять скорочень для методів є синтаксичним цукром над
`.route(pattern, Method.X, handler)`. Для обробки умовного `PUT`
або `OPTIONS` використовуйте `.route` напряму.

Реєстрація обробника для вже наявних методу і шляху замінює цей запис.
Запит, для методу якого немає запису, продовжує пошук у вкладених маршрутизаторах і
налаштованому резервному обробнику. Якщо збігу та резервного обробника немає, диспетчеризація повертає
`WeftError.RouteNotFound`.

Обробник може повертати власний тип помилки, що реалізує `IntoResponse`.
За усталенням маршрутизатор повертає відповідь, сформовану цією реалізацією,
включно з її статусом і тілом. Обробник, що повертає `WeftError.Timeout`,
зберігає цю помилку для викликача диспетчеризації. На macOS нативна програма,
що реєструє та диспетчеризує кілька таких обробників, може завершуватися з
помилкою сегментації. Інтерпретатор повертає окремі відповіді коректно.

## Вкладення — `.nest()` {#nesting-nest}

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

Префікс шляху **зрізається**, перш ніж внутрішній маршрутизатор побачить
запит — `list_users_v1` бачить свій шлях як `/users`, що відповідає
внутрішньому патерну.

Порядок реєстрації вкладених маршрутизаторів має значення: перемагає **перший** вкладений префікс,
який збігається. Спершу перевіряється головне дерево; вкладені виконуються лише за
відсутності збігу в головному; нарешті `.fallback` спрацьовує, якщо збігу немає в жодному дереві.

Вкладений префікс повинен:

- починатися з `/`,
- не закінчуватися на `/` (окрім кореня `/`, що є окремим випадком).

`/api/v1/` нормалізується до `/api/v1` під час реєстрації.

## Резервний обробник — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Загальний перехоплювач, коли жоден маршрут не збігається. Типове використання:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // остання спроба: віддати статичний файл
```

Без `.fallback` незіставлений запит отримує `WeftError.RouteNotFound`,
що формує відповідь 404 Not Found.

## Приєднання шарів {#layer-attachment}

Сам маршрутизатор є `Handler`, тож:

```verum
// `layer` належить `ServiceBuilder`, а не `Router` — маршрутизатор є
// найвнутрішнішим сервісом, а будівник обгортає його. Перевірено за
// `core/net/weft/service.vr` (`ServiceBuilder.new / layer / build`) та
// прикладом у `core/net/weft/timeout.vr`.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // спершу зовнішній; обгортає весь маршрутизатор
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

Також можна додавати шари **до окремих підмаршрутизаторів**:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` або `mtls`; методу `admin_only` немає — обмеження області дії задає
    // наведене нижче `nest`, а не сам шар.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // автентифікація діє лише для /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // трасування діє на все
    .build();
```

## `match_request` — API прямого зіставлення {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Успішне зіставлення заповнює `req.path_params` і позичає зареєстрований
`RouteHandler` із маршрутизатора. Його метод `Handler.handle` повертає
`Result<Response, WeftError>`.

## Маршрути з типами-уточненнями {#refinement-typed-routes}

Ключова можливість. Маршрут може оголошувати обмеження на рівні типів для
своїх параметрів, а компілятор під час перевірки типів доводить, що
сигнатура обробника сумісна з патерном URL.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT уже довів: version — це одне зі значень v1/v2/v3,
    // id лежить у [1, 10^9]. Захисні перевірки доведено зайві.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

Якщо ви забудете оновити `ValidApiVersion`, щоб додати `"v4"`, маршрут
`/api/v4/users/42` поверне 400 (порушення уточнення). Якщо ви
зареєструєте для `/api/:version/users/:id` обробник, який очікує
`PathParam<DifferentRefinement>`, компілятор відхилить реєстрацію
з контрприкладом, отриманим від SMT.

Це правило **монотонної композиції уточнень**:

1. **Звуження**: параметр обробника `P` приймає значення екстрактора
   `Q` лише якщо `Q ⊆ P` (SMT доводить імплікацію).
2. **Розширення**: заборонено без явного `refinement_cast` (рідкісний випадок,
   для сумісності зі спадковим кодом).
3. **Ланцюжок**: екстрактор → звуження в проміжному ПЗ → параметр обробника —
   SMT перевіряє весь ланцюжок.
4. **Бюджет SMT**: кожне зобов'язання має тайм-аут `@verify` (усталено
   200 мс у режимі `static`, 20 мс у режимі `fast`, 5 с у режимі `thorough`).
5. **Кешування**: результати мемоїзуються, тож повторні збірки перевикористовують доведення.

Дивіться [refined_routes](./refined_routes), де описано місток між
мовною системою уточнень і маршрутизатором.

## Дерево рішень часу компіляції {#compile-time-decision-tree}

Майбутнє розширення: набір патернів маршрутизатора перетворюється на
статичне дерево рішень під час компіляції через `meta fn`. Результатом є
константна функція `dispatch`, що компілюється в таблицю переходів — нуль
пошуків у хеш-мапі під час виконання, нуль алокацій на запит.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // Перевірено SMT на однозначність. Вихід — статичне дерево диспетчеризації.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: чи перетинаються якісь патерни?
    verify_handler_signatures(&routes)?;   // SMT: екстрактор є надмножиною уточнення маршруту?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

Компіляція маршрутів на етапі компіляції наразі не реалізована; маршрутизація під час виконання використовує описане вище префіксне дерево.

## Статус {#status}

- **Реалізація**: завершена (префіксне дерево, `nest`, `fallback`, `layer`).
- **Відповідність**: тести `router_basic` і `router_nest` проходять.
- **Диспетчеризація часу компіляції**: скомпільоване дерево диспетчеризації не реалізовано.
- **Продуктивність**: пошук іде по префіксному дереву й залежить від зіставлених
  сегментів шляху. Цей довідник API не встановлює переносимої межі затримки.

## Пов'язана документація {#related-documentation}

- [Обробник та екстрактори](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Маршрути з типами-уточненнями](./refined_routes)
- [Слухач](./listener)
