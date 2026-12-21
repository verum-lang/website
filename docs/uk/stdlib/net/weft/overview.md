---
sidebar_position: 1
title: "Weft — верифікований серверний фреймворк"
description: "Service / Layer / Handler / Router, транспорти, маршрути з типами-уточненнями, інтеграція з супервізором, детерміністичне симулювання, фільтри WASM, ідентичність SPIFFE. Виробничий вебфреймворк Verum."
locale: "uk"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "0253589144028864"
slug: "/uk/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (від ткацького *weft* — утік, поперечна нитка, що зв'язує основу в
тканину) — це серверний фреймворк Verum. Його спроєктовано так, щоб він був ергономічним,
як axum, продуктивним, як Pingora, стійким, як Cowboy під наглядом OTP —
**і верифікованим**: маршрути з типами-уточненнями, проміжне ПЗ із перевіркою
обчислювальних властивостей, залежно-типізовані скінченні автомати протоколів, структурно
конкурентні ясла (nursery) для з'єднань.

:::caution{title="Покриття слухача та завершення роботи"}

Сфокусовані контрольні тести інтерпретатора та нативного бекенда зберігають записані значення через
`Shared<AtomicBool>` і `Shared<AtomicInt>`. Ці атомарні перевірки не
підтверджують повноцінного життєвого циклу слухача, скасування або завершення роботи.

HTTP-тести інтерпретатора охоплюють бінарні відповіді, дедлайни заголовків і
скасування до читання. Час життя охоронця м'ютекса залишається неповним, а
нативне поширення скасування та наскрізне обслуговування потребують окремої
валідації. Розглядайте наведені нижче API як контракти з урахуванням цих обмежень; дивіться
[покриття асинхронних бекендів](/uk/docs/stdlib/async#backend-coverage) та
[час життя охоронця](/uk/docs/language/async-concurrency#mutex-rwlock).
:::


Ця сторінка є навігаційним довідником фреймворку. Кожен розділ
зіставляє певну область можливостей із фактичним модулем `core/net/weft/*.vr`,
який її реалізує, та її статусом відповідності.

## Архітектурна піраміда {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APPLICATION       код користувача: обробники, DI, бізнес|
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + екстрактори |
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        ясла (nursery) над Transport + FSM    |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       дерево супервізорів огортає L0..L5    |
+-------------------------------------------------------------+
```

Шар `S` — це не ще один горизонтальний рівень, а ортогональна вісь: будь-який вузол
від L0 (реактор) до L6 (бізнес-логіка) може бути піднаглядним дочірнім елементом
дерева OTP. Дерево декларативно описується в кореневій функції `fn main()`
і перевіряється типами під час компіляції.

## Карта модулів {#module-map}

| Модуль | Файл | Призначення |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + шар `Identity`. |
| `error` | `core/net/weft/error.vr` | Протокол `IntoResponse`, таксономія `WeftError`, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Будівники відповідей: `resp_status`, `resp_text`, `resp_with_header`, `resp_with_body_text`, `resp_ok`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, протокол `Handler`, екстрактори (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Екстрактор `Json<T>` із п'ятьма перевірками (content-type / обмеження розміру / UTF-8 / парсинг / матеріалізація) плюс протокол `JsonDeserialize<T>`. |
| `router` | `core/net/weft/router.vr` | Маршрутизатор на префіксному дереві: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | Дуплексний байтовий протокол `WeftTransport` із blanket-реалізацією для `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | Конвеєр HTTP/1.1 на з'єднання (keep-alive, chunked, drain, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` плюс цикл прийняття, протокол `ConnectionRunner`, `PlainHttp1Runner`, `SO_REUSEPORT`, двоетапне завершення роботи. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr).serve()` плюс `child_spec()` для інтеграції із супервізором. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, без дублювання криптографії. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (жорсткі усталені параметри проти Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, усталені параметри постквантового гібридного TLS. |
| `h3` | `core/net/weft/h3.vr` | Серверний адаптер WebTransport / Datagrams / Multipath QUIC. |
| `h3_priority` | `core/net/weft/h3_priority.vr` | Розширювані пріоритети RFC 9218 — терміновість 0..7 + прапорець інкрементальності. |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` застосовує політику до запитів, позначених як ранні дані. Відхилені запити усталено отримують HTTP 425. Перенаправлені запити зберігають тип помилки внутрішнього обробника. |
| `websocket` | `core/net/weft/websocket.vr` | Повне рукостискання RFC 6455, повторне складання CONT, auto-PONG, Close-echo, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (бінарно сумісний із gRPC) — 17 кодів статусу плюс відображення на HTTP плюс `Router.rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Оренда арени на запит із RAII скиданням при звільненні; інвалідація за O(1) через покоління CBGR. |
| `bufpool` | `core/net/weft/bufpool.vr` | Пул буферів, спроєктований під оптимізацію реєстрованих буферів `io_uring` (інтринсик реєстрованих буферів часу виконання ще не реалізовано). |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (допуск за часом перебування), справедливе для орендарів планування WFQ. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — порт алгоритму Vegas. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` — поширення дедлайнів на кожен запит. |
| `tracing` | `core/net/weft/tracing.vr` | Поширення W3C Trace Context, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Текстовий реєстр Prometheus, стандартні метрики RPS / гістограми затримок / кількості з'єднань. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | Експортер OTLP/gRPC + OTLP/HTTP+JSON, хуки хвостового семплювання, прикріплення екземплярів (exemplars). |
| `health` | `core/net/weft/health.vr` | Перевірки життєздатності, зареєстровані перевірки готовності та токени завершення роботи. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` плюс фабрики (`int_between`, `text_one_of`, `slug`); місток до мовної системи уточнень. |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Примітиви детерміністичного симуляційного тестування — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` перевіряє мінімальну довжину заголовка та сигнатуру Wasm. Шар підраховує виклики і передає кожен запит внутрішньому обробнику, зберігаючи його тип помилки. Виконання модулів і контроль лімітів ресурсів недоступні. |

**Усього:** 32 модулі weft, плюс `core/net/proxy/` — набір L7-інструментів
зворотного проксі (дивіться нижче).

## Перевірка життєздатності та готовності {#liveness-and-readiness}

`health_handlers(readiness)` створює обробник життєздатності та обробник готовності. Перевірка життєздатності повертає HTTP 200 з `ok`. Перевірка готовності повертає 200, коли всі зареєстровані перевірки успішні й кожен прив'язаний токен скасування активний. Вона повертає 503, коли якась перевірка зазнає невдачі або починається завершення роботи.

Зареєструйте залежність через `readiness.add(check)`. Перевірка реалізує `ReadinessCheck` із методом `is_ready()` для поточного стану та `name()` для діагностики. Відповідь готовності опитує кожну перевірку один раз. Її текстове тіло містить назву та результат кожної перевірки в порядку реєстрації. Перевірка, додана під час зондування, бере участь у наступному зондуванні. Реєстр звільняє свій м'ютекс перед викликом перевірок, тож призупинена перевірка застосунку може співіснувати з новими реєстраціями.

`clone_handle()` спільно використовує реєстрації та стан завершення роботи. `bind_to_shutdown(&token)` починає відстежувати цей токен негайно, зокрема й тоді, коли його вже скасовано. Відповідь під час дренування починається з `draining=true`. Зареєстрована реалізація має володіти потрібними їй даними після повернення функції реєстрації.

## `core.net.proxy` — набір L7-інструментів зворотного проксі {#core-net-proxy-l7-reverse-proxy-kit}

| Файл | Призначення |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Пул повторного використання з'єднань із політикою виведення. |
| `core/net/proxy/health_check.vr` | Активне та пасивне зондування через `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Random / Weighted Least-Conn. |
| `core/net/proxy/circuit_breaker.vr` | Тристановий запобіжник у стилі Hystrix. |
| `core/net/proxy/retry.vr` | Обмежені повторні спроби з бюджетом. |
| `core/net/proxy/rate_limit.vr` | Маркерне відро (token bucket) з урахуванням орендарів. |

## Hello world у 20 рядках {#hello-world-in-20-lines}

:::note{title="`Response.ok(...)` не існувало — і ніщо в бібліотеці теж ним не користувалося"}

перевірено: `Response.ok` не
існує ніде в `core/`, як і будь-яке інше конструювання цього типу
взагалі:

```
grep -rl 'Response\.ok' core/ --include='*.vr' | wc -l      # 0
grep -rl 'Response\.new(' core/ --include='*.vr' | wc -l    # 0
```

`core/net/http.vr` оголошує `Response` як будівника — `new(status)`,
`.status()`, `.body(List<Byte>)`, `.header()` — і
`Response.new(StatusCode.ok())` компілюється.

Варто зазначити, ЧОМУ це розходження залишилося непоміченим: ніщо в `core/`
взагалі не конструює `http.Response`. Тип оголошено, обробники weft
передають його у своїх сигнатурах, і жодна гілка коду його не
створює — тому жодна компіляція не суперечила сторінці. `core/net/weft/app.vr`
містить ту саму помилку у власному doc-коментарі з третім написанням
(`Response.text(...)`, якого теж немає).

:::


```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest};
mount core.net.http.{Request, Response, StatusCode};

async fn hello() -> Response {
    // НЕ `Response.ok(body)` — такого конструктора не існує. Цей тип
    // є будівником: `new(status)`, далі `.status()`, `.body(List<Byte>)`
    // і `.header(name, value)`. `StatusCode.ok()` позначає 200.
    Response.new(StatusCode.ok())
}

// Параметр шляху зчитується із запиту, а не деструктурується в
// сигнатурі: патерн на кшталт `PathParam(name): PathParam<Text>` є екстрактором
// у стилі axum і не парситься у Verum — параметр приймає
// ідентифікатор, а не патерн кортежного варіанта. `WeftRequest` містить
// захоплення й надає `path_param` / `path_param_int` / `query_param`.
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) =>
            Response.new(StatusCode.ok()).body(f"Hello, {name}!".into_bytes()),
        Maybe.None =>
            Response.new(StatusCode.ok()).body("no name".into_bytes()),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` повертає `Result<Server<_>, Text>` — адреса, що вже
    // використовується, тут є звичайною помилкою, а не панікою — тож результат
    // розпаковується перед `serve`, який живе на `Server`, а не на `Result`.
    // Два кроки, що можуть завершитися збоєм, і обидві помилки мають тип `Text`:
    // `bind` може впасти на зайнятій адресі, `serve` — у циклі прийняття.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Який `Response` повертає обробник weft"}

Не власний тип weft — `core/net/weft/mod.vr` реекспортує його:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Тож будівники належать `core/net/http.vr`: `new(status)`, `status(code)`,
`body(bytes)`, `header(name, value)`, де `StatusCode.ok()` відповідає
200. Не існує ні `ok(body)`, ні `text(body)` — `core/net/weft/app.vr`
звертається до останнього у власному doc-коментарі, але воно теж не
визначене. 200 із текстовим тілом записується так:

```verum
Response.new(StatusCode.ok()).body(text.into_bytes())
```

Не плутайте це з `H3Response.ok(body)` на сторінках HTTP/3,
який справді існує (`core/net/h3/request.vr:139`) і приймає `List<Byte>`.
Слово те саме, тип інший, і скорочення є лише в одного з них.
:::

## REST API з DI, валідацією та помилками {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` — це тип параметра `SupervisorHandle.root`, і
// `core/runtime/mod.vr` не реекспортує його — шлях до файлового підмодуля є
// єдиним, що резолвиться.
mount core.runtime.supervisor.{SupervisorConfig};
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

context Database {
    async fn find(id: UserId) -> Maybe<User>;
    async fn save(user: User) -> Result<UserId, DbError>;
}

type ApiError is
    | NotFound | Validation(Text) | Internal(Text) | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound     => resp_not_found(),
            // `resp_bad_request()` не приймає аргументів — тіло
            // приєднується через `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(PathParam(id): PathParam<UserId>)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    // `find_user` — це ваша власна допоміжна функція поверх вузького контексту
    // `Database` (query / execute / begin / commit / rollback /
    // is_connected) — доменні запити до нього не входять.
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Some(u) => Ok(Json { inner: u }),
        None    => Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` належить `ServiceBuilder`, а не `Router`: маршрутизатор є
    // найвнутрішнішим сервісом, а будівник обгортає його. Дивіться
    // `core/net/weft/service.vr` і приклад у `timeout.vr`.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst — два Int
        .layer(SpiffeAuthLayer.jwt(Config.get_or("jwt.secret", "")))
        .build();

    // `Supervisor` — це ПРОТОКОЛ, і ніщо його не реалізує —
    // конкретним типом є `SupervisorHandle`. `root` для вершини
    // дерева, `new` для піддерева.
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    // Функція запуску належить `supervise`, а не специфікації:
    // ChildSpec несе політику перезапуску, тайм-аути та пріоритет, а
    // фабрика є іншою половиною виклику.
    root.supervise(
        || PgAdapter.connect(&PgConfig.new(
               Config.get_or("db.host", "localhost"),
               5432,
               Config.get_or("db.user", "app"),
               Config.get_or("db.password", ""),
               Config.get_or("db.name", "app"),
           )),
        ChildSpec.permanent("db"),
    ).await?;
    root.supervise(
        // `bind` повертає `Result<Server<H>, Text>`, а `serve` належить
        // `Server`, тож результат спершу розпаковується — через `let`, а не
        // через `?.`: це оператор ОПЦІЙНОГО ЛАНЦЮЖКА, який
        // резолвиться через `Maybe` і не діє на `Result`.
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## П'ять визначальних можливостей {#five-distinguishing-capabilities}

Ці п'ять архітектурних опор існують поодинці в інших екосистемах;
**їхнього перетину не існує більше ніде**.

### 1. Маршрути з типами-уточненнями {#1-refinement-typed-routes}

```verum
type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // Розв'язувач SMT уже довів, що version — це одне з v1/v2/v3,
    // а id лежить у [1, 10^9]. Захисні перевірки стають доведено
    // зайвими; паніки у стилі unwrap() стають структурно неможливими.
}
```

Якщо хтось забуде розширити `ValidApiVersion`, додавши нову
версію, стара кінцева точка `/api/v4/...` зламається **під час компіляції**,
а не як 4xx у продакшені.

### 2. Проміжне ПЗ із типізованими обчислювальними властивостями {#2-effect-typed-middleware}

Обчислювальні властивості (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `FFI`) виводяться компілятором. `TracingLayer`
повинен мати властивість `Pure` у своїй логіці композиції — неявне звернення до БД
всередині `wrap` потрапляє до набору обчислювальних властивостей і відхиляється під час компіляції.

### 3. Оренда арен для запитів {#3-request-arena-leases}

`ArenaPool.acquire()` повертає `ArenaLease`. Клони пулу спільно використовують
той самий список вільних елементів і лічильники. Оренда володіє своєю ареною, а `arena_mut()`
позичає її на час життя цієї оренди.

Звільнення оренди скидає використаний простір і просуває її покоління. Якщо у
списку вільних елементів є місце, наступний запит може перевикористати цю арену. Отримання за
порожнього списку створює іншу арену та збільшує `bursts_total()`.
Пул знищує надлишкові арени в міру повернення їхніх оренд.

#### Оренда фіксованих буферів {#fixed-buffer-leases}

`BufferPool` володіє одним фіксованим, ініціалізованим нулями виділенням пам'яті. Налаштована
кількість слотів має бути додатною, кожен слот має вміщувати щонайменше 4096 байтів, а
загальний розмір має поміщатися в `Int`. `acquire()` повертає `Maybe.None`, щойно всі слоти
передані в оренду. Звільнення дескриптора знову робить його слот доступним.

Пул видає один афінний `BufferHandle` для кожного захопленого слота. Присвоєння
дескриптора іншій змінній передає оренду. Позичте його, щоб переглянути слот
або записати в нього. Коли його власник виходить з області видимості, слот знову стає доступним.

`BufferHandle.slot()` надає байтове зміщення та довжину у виділенні.
`handle.write_at(data)` копіює дані з вхідного зрізу на початок слота
і повертає кількість скопійованих байтів, аж до довжини слота. Він приймає спільне
посилання на дескриптор. Викликач може повторно використовувати або змінювати вхідні дані після копіювання. `build_iovecs()` повертає по одному
дескриптору на слот у порядку зростання зміщень. Зберігайте пул живим, доки операції вводу-виведення,
що використовують ці дескриптори, не завершаться. У Linux скасовуйте реєстрацію фіксованих буферів
у тому самому драйвері перед звільненням пулу.

### 4. Дерево супервізії як коренева архітектура {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` постачає повні стратегії OTP (OneForOne /
OneForAll / RestForOne) із типобезпечним API `ChildSpec`. Поза межами
екосистеми BEAM жоден інший серверний фреймворк цього не надає — Tokio /
Hyper / Seastar / Netty покладаються на `JoinError::Panic` з Tokio та ручну
обробку. (Написання взято з Rust навмисно — це речення стосується
API іншої екосистеми, а не Verum. Власний варіант Verum —
`JoinError.Panicked`.)

### 5. З'єднання в межах ясел (nursery) {#5-nursery-scoped-connections}

З'єднання є `core.async.nursery`. Усі пов'язані завдання (читач,
письменник, пульс, мультиплексор на кожен потік) є його дочірніми завданнями.
Дерево скасування гарантує: жодне відокремлене завдання не може пережити
з'єднання за самою конструкцією.

## Цільові показники продуктивності {#performance-targets}

| Навантаження | Ціль |
|---|---|
| Plaintext RPS (1 ядро, 1 з'єднання) | >= 180k RPS |
| Plaintext RPS (56 ядер, 5000 з'єднань) | >= 20 M RPS |
| Затримка Echo TCP p50 / p99 | <= 20 мкс / <= 80 мкс |
| Рукостискання TLS 1.3 (холодне) | <= 2.5 мс |
| Відновлення TLS 1.3 (0-RTT) | <= 500 мкс |
| Мультиплексування HTTP/2 (1000 потоків) | >= 1.5 M зап/с |
| Розсилка WebSocket (100k підписників, 1 пов/с) | <= 50 мс p99 наскрізно |
| Пам'ять на неактивне з'єднання | <= 8 КБ |
| Плавний перезапуск під 1M зап/с | 0 втрачених |

## Статус відповідності {#conformance-status}

Покриття зафіксовано за API та бекендами в
[посібнику з верифікації мережевої підсистеми](/uk/docs/verification/networking) та
[інвентарі відповідності](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md).
Набори тестів для протоколів Weft, QUIC, TLS та HTTP мають різні відкриті шляхи; єдиний
відсоток проходження фреймворку приховав би ці відмінності. Зважайте на наведені вище
обмеження слухача та завершення роботи під час оцінки прикладів на цій сторінці.

## Мережева підсистема інтерпретатора Рівня 0 {#tier-0-interpreter-networking}

Інтерпретатор реалізує `__tcp_*_raw` та `__udp_*_raw` із сокетами ОС,
що зберігаються в локальному для потоку реєстрі синтетичних файлових дескрипторів. Скрипт може
прив'язати порт і обслуговувати трафік через ці інтринсики:

```verum
mount core.intrinsics.runtime.os.{
    __tcp_listen_raw, __tcp_accept_raw,
    __tcp_recv_raw, __tcp_send_raw, __tcp_close_raw,
};

fn main() {
    let listen_fd = __tcp_listen_raw(7878);
    let conn_fd   = __tcp_accept_raw(listen_fd);
    let req       = __tcp_recv_raw(conn_fd, 4096);
    let _         = __tcp_send_raw(conn_fd, "HTTP/1.0 200 OK\r\n\r\nhello");
    __tcp_close_raw(conn_fd);
    __tcp_close_raw(listen_fd);
}
```

Повний стек Weft — через `core/net/tcp.vr` разом із асинхронним
шаром io-engine — наразі працює лише через AOT; емуляція системних викликів Рівня 0
(`accept4`, `read`, `write` через `syscall_raw`) ще не
реалізована.

## Пов'язана документація {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Обробник та екстрактори FromRequest](./handler)
- [Маршрутизатор](./router)
- [`stdlib/net/quic/`](/uk/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/uk/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/uk/docs/stdlib/http2)
- [`stdlib/net/http3/`](/uk/docs/stdlib/net/http3/)
