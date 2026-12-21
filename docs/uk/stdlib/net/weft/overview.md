---
sidebar_position: 1
title: "Weft — верифікований серверний фреймворк"
description: "Service / Layer / Handler / Router, транспорти, маршрути з типами-уточненнями, інтеграція з супервізором, детерміністичне симулювання, фільтри WASM, ідентичність SPIFFE. Серверний фреймворк Verum."
locale: "uk"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "1b631d6780e2e25e"
slug: "/uk/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (від ткацького *weft* — утік, поперечна нитка, що зв'язує основу в
тканину) — це серверний фреймворк Verum. Він поєднує компоновані сервісні шари
та маршрутизацію з маршрутами на основі типів-уточнень, перевіркою обчислювальних
властивостей проміжного ПЗ, залежно-типізованими скінченними автоматами протоколів,
наглядом у стилі OTP та структурно конкурентними яслами (nursery) для з'єднань.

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
зіставляє певну область можливостей із модулем `core/net/weft/*.vr`,
який її реалізує.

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
| `response_ext` | `core/net/weft/response_ext.vr` | Вільні функції-будівники відповідей: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, протокол `Handler`, екстрактори (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Екстрактор `Json<T>` із п'ятьма перевірками (content-type / обмеження розміру / UTF-8 / парсинг / матеріалізація) плюс протокол `JsonDeserialize<T>`. |
| `router` | `core/net/weft/router.vr` | Маршрутизатор на префіксному дереві: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | Дуплексний байтовий протокол `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until` та blanket-реалізація для `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | Конвеєр HTTP/1.1 на з'єднання (keep-alive, чанковий ввід, дедлайни, дренування, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` плюс цикл прийняття, протокол `ConnectionRunner`, `PlainHttp1Runner`, `SO_REUSEPORT`, двоетапне завершення роботи. |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`, `IoUringAcceptStrategy`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy`. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)` плюс `child_spec()` для інтеграції із супервізором. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)` з повторним використанням `core.net.tls`. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (жорсткі усталені параметри проти Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, усталені параметри постквантового гібридного TLS. |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`, `WarpH3Server<H>`, `WarpRequestHandler<H>` — серверний адаптер HTTP/3 поверх `core.net.h3.server`. |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | Незалежні від транспорту допоміжні функції перетворення HTTP/3 (`h3_to_weft_request`, `weft_to_h3_response`, `error_to_h3_response`). |
| `h3_priority` | `core/net/weft/h3_priority.vr` | Розширювані пріоритети RFC 9218 — терміновість 0..7 + прапорець інкрементальності (`PrioritySlot`, `extract`, `header_is_valid`). |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` застосовує політику до запитів, позначених як ранні дані. Відхилені запити усталено отримують HTTP 425. Перенаправлені запити зберігають тип помилки внутрішнього обробника. |
| `websocket` | `core/net/weft/websocket.vr` | Повне рукостискання RFC 6455, повторне складання CONT, auto-PONG, Close-echo, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (бінарно сумісний із gRPC) — 17 кодів статусу плюс відображення на HTTP плюс `rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Оренда арени на запит із RAII скиданням при звільненні; інвалідація за O(1) через покоління CBGR. |
| `bufpool` | `core/net/weft/bufpool.vr` | Пул байтових буферів із фіксованими слотами (`BufferPool`, афінний `BufferHandle`) із підтримкою `register_with_iouring` / `unregister_iouring` у Linux і звичайними слотами пулу на інших цільових платформах. |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (допуск за часом перебування), справедливий для орендарів `WfqLayer`. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — порт алгоритму Vegas. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` — поширення дедлайнів на кожен запит. |
| `tracing` | `core/net/weft/tracing.vr` | Поширення W3C Trace Context, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Текстовий реєстр Prometheus, стандартні метрики RPS / гістограми затримок / кількості з'єднань. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | Експортер OTLP/gRPC + OTLP/HTTP+JSON, хуки хвостового семплювання, прикріплення екземплярів (exemplars). |
| `health` | `core/net/weft/health.vr` | Перевірки життєздатності, зареєстровані перевірки готовності та токени завершення роботи. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` плюс фабрики (`int_between`, `text_one_of`, `slug`) та екстрактори (`refined_path_int`, `refined_path_text`). |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Примітиви детерміністичного симуляційного тестування — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` перевіряє мінімальну довжину заголовка та сигнатуру Wasm. Шар підраховує виклики і передає кожен запит внутрішньому обробнику, зберігаючи його тип помилки. Виконання модулів і контроль лімітів ресурсів недоступні. |

**Усього:** 33 підмодулі weft, реекспортовані `core/net/weft/mod.vr`, плюс `core/net/proxy/` — набір L7-інструментів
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

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()` і `resp_text(...)` містяться в `core.net.weft.response_ext`
    // та огортають `Response.new(StatusCode.ok())`.
    resp_ok()
}

// Параметри шляху зчитуються з `WeftRequest` (`path_param`, `path_param_int`,
// `query_param`) або через допоміжні екстрактори в `core.net.weft.handler`
// (`path_text`, `path_int`).
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) => resp_text(f"Hello, {name}!"),
        Maybe.None       => resp_text("no name"),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` повертає `Result<Server<H>, Text>` — розпакуйте перед викликом `serve`.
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

`core/net/weft/mod.vr` реекспортує `core.net.http`:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Конструюйте відповіді або через методи-будівники `core.net.http.Response` —
`Response.new(status)`, `.status(code)`, `.body(bytes)`, `.header(name, value)`
зі `StatusCode.ok()` — або через вільні функції `core.net.weft.response_ext`
(`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`,
`resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). Сам `Response`
не має статичних конструкторів `Response.ok(...)` чи `Response.text(...)`;
не плутайте його з `H3Response.ok(body)` у `core.net.h3.request`, який
є окремим типом відповіді HTTP/3 і приймає `List<Byte>`.
:::

## REST API з DI, валідацією та помилками {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` — це тип параметра `SupervisorHandle.root`;
// монтуйте його з `core.runtime.supervisor`.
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
            ApiError.NotFound      => resp_not_found(),
            // `resp_bad_request()` не приймає аргументів; тіло приєднується через
            // `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(req: WeftRequest)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    let raw_id = match req.path_param_int(&"id") {
        Maybe.Some(n) if n >= 1 => n,
        _ => return Result.Err(ApiError.Validation("id must be >= 1")),
    };
    let id: UserId = raw_id;
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Maybe.Some(u) => Result.Ok(Json { inner: u }),
        Maybe.None    => Result.Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` належить `ServiceBuilder`, а не `Router`: маршрутизатор є
    // найвнутрішнішим сервісом, а будівник обгортає його.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle` — конкретний дескриптор супервізора (`root` для вершини
    // дерева, `new` для піддерева).
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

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

Ці п'ять архітектурних опор поєднуються в одному серверному фреймворку:

### 1. Маршрути з типами-уточненнями {#1-refinement-typed-routes}

`core.net.weft.refined_routes` поєднує видобування параметрів URL із системою
типів-уточнень Verum за допомогою `PathRefinement<T>`, фабричних конструкторів
(`int_between`, `text_one_of`, `slug`) і перевірених екстракторів
(`refined_path_int`, `refined_path_text`):

```verum
mount core.net.weft.{
    WeftRequest, Response, ExtractRejection,
    text_one_of, int_between, refined_path_text, refined_path_int,
};

type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(req: WeftRequest) -> Result<Response, ExtractRejection> {
    let ver_rule = text_one_of("version", ["v1", "v2", "v3"]);
    let id_rule  = int_between("id", 1, 1_000_000_000);
    let version: ValidApiVersion = refined_path_text(&req, &ver_rule)?;
    let id: UserId               = refined_path_int(&req, &id_rule)?;
    // Після видобування подальший код, що спирається на `ValidApiVersion` і
    // `UserId`, задовольняє предикати уточнення статично.
    serve_user(version, id).await
}
```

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
дескриптору на слот у порядку зростання зміщень. Зберігайте пул живим, доки активні операції вводу-виведення,
що використовують ці дескриптори. У Linux скасовуйте реєстрацію фіксованих буферів
у тому самому драйвері перед звільненням пулу.

### 4. Дерево супервізії як коренева архітектура {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` постачає повні стратегії OTP (OneForOne /
OneForAll / RestForOne) із типобезпечним API `ChildSpec`. Поза межами
екосистеми BEAM більшість серверних фреймворків покладаються на ручне відновлення
після панік (як-от `JoinError::Panic` у Tokio для Rust; власний варіант Verum —
`JoinError.Panicked`).

### 5. З'єднання в межах ясел (nursery) {#5-nursery-scoped-connections}

З'єднання є `core.async.nursery`. Усі пов'язані завдання (читач,
письменник, пульс, мультиплексор на кожен потік) є його дочірніми завданнями.
Дерево скасування за самою конструкцією унеможливлює те, щоб відокремлені
завдання пережили з'єднання.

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
шаром io-engine — виконується через AOT-компіляцію; емуляція системних викликів
Рівня 0 (`accept4`, `read`, `write` через `syscall_raw`) недоступна.

## Пов'язана документація {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Обробник та екстрактори FromRequest](./handler)
- [Маршрутизатор](./router)
- [`stdlib/net/quic/`](/uk/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/uk/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/uk/docs/stdlib/http2)
- [`stdlib/net/http3/`](/uk/docs/stdlib/net/http3/)
