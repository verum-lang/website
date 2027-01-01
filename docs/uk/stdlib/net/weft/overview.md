---
sidebar_position: 1
title: "Weft — верифікований серверний фреймворк"
description: "Service / Layer / Handler / Router, транспорти, маршрути з типами-уточненнями, інтеграція із супервізором, детерміністичне симулювання, фільтри WASM та ідентичність SPIFFE."
status: partial
status_detail: "Парасольковий набір core-tests/net/weft і окремі набори підмодулів (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) проходять в інтерпретаторі; наскрізне нативне обслуговування слухача й завершення роботи та паритет AOT потребують окремої валідації."
locale: "uk"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/uk/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — серверний фреймворк Weft {#core-net-weft-weft-server-framework}

Weft (**Кільце 5 — domain** у `core/rings.toml`) — це типізований HTTP-серверний фреймворк і фреймворк проміжного ПЗ для Verum. Він поєднує компоновані конвеєри `Service`/`Layer` та маршрутизацію на базі префіксного дерева (radix tree) з предикатною валідацією шляхів (`refined_routes`), автентифікацію SPIFFE JWT-SVID і X.509-SVID чистим Verum (`spiffe`), виведеними компілятором обчислювальними властивостями проміжного ПЗ, наглядом у стилі OTP (`core.runtime.supervisor`) та конвеєрами для кожного з’єднання з підтримкою скасування й тайм-аутами запитів у межах ясел (`core.net.weft.timeout`).

:::caution{title="Покриття слухача та завершення роботи"}
Сфокусовані контрольні тести інтерпретатора та нативного бекенда зберігають стан через `Shared<AtomicBool>` та `Shared<AtomicInt>`. Ці атомарні перевірки не підтверджують повноцінного життєвого циклу слухача, скасування або завершення роботи.

HTTP-тести інтерпретатора охоплюють бінарні відповіді, дедлайни заголовків і скасування до читання. Час життя охоронця м’ютекса залишається неповним, а нативне поширення скасування й наскрізне обслуговування потребують окремої валідації. Розглядайте наведені нижче API як контракти з урахуванням цих обмежень; див. [покриття асинхронних бекендів](/uk/docs/stdlib/async#backend-coverage) та [час життя охоронця](/uk/docs/language/async-concurrency#mutex-rwlock).
:::

## Вибір компонента Weft {#choosing-a-weft-component}

| Потреба | Підмодуль | Основний API |
| --- | --- | --- |
| Маршрутизація HTTP-методів, параметрів шляху, вкладених префіксів і резервних обробників | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Валідація параметрів шляху за уточненнями часу компіляції та виконання | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Створення типізованих обробників, екстракторів і корисних навантажень відповідей | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Композиція шарів проміжного ПЗ, тайм-аутів і скидання навантаження | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| Автентифікація робочих навантажень через SPIFFE JWT-SVID / X.509-SVID | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Публікація перевірок життєздатності/готовності та телеметрії | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Детерміністичне тестування серверів без реальних сокетів і системного годинника | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Архітектурна піраміда {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APPLICATION       код користувача: обробники, DI, логіка|
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + екстрактори|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        Transport + FSM + CancellationToken     |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       дерево нагляду огортає L0..L5         |
+-------------------------------------------------------------+
```

Нагляд (`S`) є ортогональним: будь-який вузол від L0 (реактор) до L6 (застосунок) може бути дочірнім процесом під наглядом дерева OTP, оголошеного у `fn main()`.

## Карта модулів {#module-map}

Усі наведені нижче підмодулі реекспортуються з парасолькового модуля `core.net.weft` (разом із `core.net.http.{Response, StatusCode, Method, Headers, Version}`):

### Основні модулі запитів, маршрутизації та конвеєра {#core-request-routing-pipeline-modules}

| Підмодуль | Окрема сторінка | Ключові типи та функції |
| --- | --- | --- |
| `core.net.weft.service` | [Service і Layer](/uk/docs/stdlib/net/weft/service) | `Service<Req, Resp>`, афінний `Permit`, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Модель помилок](/uk/docs/stdlib/net/weft/error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Handler та екстрактори](/uk/docs/stdlib/net/weft/handler) | `WeftRequest`, `Handler`, `Middleware`, афінний `Next`, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Router](/uk/docs/stdlib/net/weft/router) | Префіксний `Router`: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Маршрути з уточненнями](/uk/docs/stdlib/net/weft/refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Транспорт](/uk/docs/stdlib/net/weft/transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, конкретна реалізація для `TcpStream` |
| `core.net.weft.connection` | [З’єднання](/uk/docs/stdlib/net/weft/connection) | `ConnectionConfig`, `ConnError`, конвеєр HTTP/1.1 keep-alive / чанки (`serve_http1`) |
| `core.net.weft.listener` | [Слухач](/uk/docs/stdlib/net/weft/listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Зворотний тиск](/uk/docs/stdlib/net/weft/backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Зворотний тиск](/uk/docs/stdlib/net/weft/backpressure) | `AdaptiveConcurrencyLayer` (алгоритм Вегаса) |
| `core.net.weft.spiffe` | [Ідентичність SPIFFE](/uk/docs/stdlib/net/weft/spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Симуляційне тестування](/uk/docs/stdlib/net/weft/dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Модулі застосунків, протоколів, телеметрії та ресурсів {#application-protocol-telemetry-resource-modules}

| Підмодуль | Роль | Ключовий публічний API |
| --- | --- | --- |
| `core.net.weft.app` | Будівник керованих застосунків | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Будівники відповідей | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Типізоване видобування JSON | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Дедлайни запитів | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | Обслуговування TLS 1.3 | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` поверх `core.net.tls` |
| `core.net.weft.http2` | HTTP/2 відкритим текстом / фреймування | `Http2Limits` (обмеження Rapid-Reset), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (каркас h2c із попереднім знанням; наразі відповідає `501`) |
| `core.net.weft.http3` / `h3` | Обслуговування HTTP/3 та QUIC | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | Захист від повтору 0-RTT | `ZeroRttGateLayer` (типово `ZeroRttPolicy.SafeMethodsOnly`: пропускає безпечні методи, відхиляє небезпечні запити early-data з HTTP 425; `RejectAll` відхиляє всі) |
| `core.net.weft.websocket` | Сервер WebSocket | Рукостискання RFC 6455, повторне складання продовжень, авто-PONG, Close-echo, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | RPC, сумісний із Connect / gRPC | 17 кодів стану з відображенням на HTTP, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Перевірки життєздатності та готовності | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Розподілене трасування | Поширення W3C Trace Context, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Метрики та експорт OTLP | Реєстр у форматі Prometheus, стандартні метрики RPS / затримок / з’єднань, push-експортер OTLP/HTTP+JSON |
| `core.net.weft.arena_pool` | Позапитна оренда арен | `ArenaPool.acquire()` -> RAII `ArenaLease`, що скидає арену й просуває покоління CBGR при знищенні |
| `core.net.weft.bufpool` | Блоки байтів фіксованих слотів | `BufferPool`, афінний `BufferHandle`, `build_iovecs()`, опційна реєстрація фіксованих буферів `io_uring` у Linux |
| `core.net.weft.io_uring_accept` | Вибір стратегії accept | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | Перехоплювач фільтра WebAssembly | `WasmFilter.load_from_bytes` перевіряє довжину заголовка та магічні байти Wasm і пересилає запити; виконання модуля та обмеження ресурсів ще недоступні |

Щодо примітивів стійкості зворотного проксі (`UpstreamPool`, `ActiveHealthChecker`, `LbPool`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter`), див. [`core.net.proxy`](/uk/docs/stdlib/proxy).

## Життєздатність і готовність (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` повертає обробники життєздатності та готовності. Обробник життєздатності повертає HTTP 200 із тілом `ok`. Обробник готовності повертає HTTP 200, коли кожен зареєстрований `ReadinessCheck` (`is_ready()`, `name()`) проходить перевірку й кожен прив’язаний токен завершення активний; інакше повертається HTTP 503 з назвою та статусом кожної перевірки в порядку реєстрації (із префіксом `draining=true` під час завершення роботи).

`readiness.add(check)` реєструє залежність (м’ютекс звільняється перед опитуванням перевірок, щоб призупинені зонди не блокували реєстрації). `clone_handle()` поділяє стан, а `bind_to_shutdown(&token)` негайно починає спостерігати за `token`.

## Швидкий старт {#quick-start}

Конструюйте типізовані відповіді, валідатори шляхів з уточненнями та шари проміжного ПЗ у межах процесу без прив’язки до живого порту:

```verum
mount core.net.weft.{
    StatusCode, resp_ok, resp_text, resp_json,
    TimeoutLayer, LoadShedLayer,
    int_between, text_one_of,
};

fn main() {
    let ok = resp_ok();
    let txt = resp_text("hello weft".clone());
    let json = resp_json("{\"status\":\"ready\"}".clone());
    assert(ok.is_success());
    assert_eq(txt.status_code(), StatusCode.ok());
    assert_eq(json.status_code().code(), 200);

    let ver_rule = text_one_of("version", ["v1", "v2"]);
    let id_rule = int_between("id", 1, 1_000_000);
    let _timeout = TimeoutLayer.ms(5_000);
    let _shed = LoadShedLayer.with_retry_after(5);
    let _ = (ver_rule, id_rule);
}
```

## Привіт, світе {#hello-world}

```verum
// Налаштуйте `[runtime] async_scheduler = "work_stealing"` у verum.toml.
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, Handler, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

type HelloHandler is ();
implement Handler for HelloHandler {
    type Error = StatusCode;
    async fn handle(&self, _req: WeftRequest) -> Result<Response, StatusCode> {
        Result.Ok(resp_ok())
    }
}

type EchoNameHandler is ();
implement Handler for EchoNameHandler {
    type Error = StatusCode;
    async fn handle(&self, req: WeftRequest) -> Result<Response, StatusCode> {
        match req.path_param(&"name") {
            Maybe.Some(name) => Result.Ok(resp_text(f"Hello, {name}!")),
            Maybe.None       => Result.Ok(resp_text("no name")),
        }
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, HelloHandler)
        .route("/hello/:name", Method.Get, EchoNameHandler);

    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        print(f"server stopped: {e}");
    }
}
```

:::note{title="Конструювання HTTP-відповідей у Weft"}
`core.net.weft` реекспортує `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Конструюйте відповіді за допомогою `Response.new(status)` і `.status(...)` / `.body(...)` / `.header(...)`, або через вільні функції `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). Сам тип `Response` не має статичних конструкторів `Response.ok(...)` чи `Response.text(...)` (не плутайте його з `core.net.h3.request.H3Response`).
:::

## REST API з DI, валідацією та проміжним ПЗ {#rest-api-with-di-validation-and-middleware}

Компонуйте реалізації `Layer` навколо `Router` за допомогою `.wrap(...)` (або `ServiceBuilder.new(router).layer(&layer).build()`, де `.layer` приймає `&L` за посиланням):

```verum
// Налаштуйте `[runtime] async_scheduler = "work_stealing"` у verum.toml.
mount core.net.weft.*;
mount core.context.standard.Config;
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

type ApiError is
    | NotFound
    | Validation(Text)
    | Internal(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

type GetUserHandler is ();

implement Handler for GetUserHandler {
    type Error = ApiError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, ApiError> {
        let raw_id = match req.path_param_int(&"id") {
            Maybe.Some(n) if n >= 1 => n,
            _ => return Result.Err(ApiError.Validation("id must be >= 1")),
        };
        let id: UserId = raw_id;
        // Серіалізуйте JSON-відповідь через `resp_json(...)` (`Json<T>` — це
        // екстрактор вхідних даних `FromRequest`, а не обгортка відповіді).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// Надайте `Config` у корені застосунку (наприклад, `provide Config = ...;`)
// перед викликом `serve_api().await`.
async fn serve_api() -> Result<(), Text> using [Config] {
    let pg_cfg = PgConfig.new(
        Config.get_or("db.host", "localhost"),
        5432,
        Config.get_or("db.user", "app"),
        Config.get_or("db.password", ""),
        Config.get_or("db.name", "app"),
    );
    let _db = match PgAdapter.connect(&pg_cfg) {
        Result.Ok(conn) => conn,
        Result.Err(e)   => return Result.Err(f"postgres connect failed: {e}"),
    };

    let router = Router.new()
        .route("/users/:id", Method.Get, GetUserHandler);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let shed = LoadShedLayer.with_retry_after(5);
    let app = shed.wrap(timeout.wrap(tracing.wrap(router)));

    match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    }
}
```

## П’ять визначальних можливостей {#five-distinguishing-capabilities}

### 1. Валідація шляхів із типами-уточненнями {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` поєднує правила `PathRefinement<T>` (`int_between`, `text_one_of`, `slug` або власні предикати) із `refined_path_int` та `refined_path_text`:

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
    serve_user(version, id).await
}
```

### 2. Проміжне ПЗ із перевіркою властивостей {#2-property-checked-middleware}

Обчислювальні властивості (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`) виводяться компілятором. Логіка композиції проміжного ПЗ, як-от `TracingLayer.wrap`, залишається `Pure` — виконання прихованого введення-виведення всередині `wrap` розширює її множину обчислювальних властивостей і виявляється під час компіляції.

### 3. Позапитна оренда арен і фіксовані пули буферів {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()` повертає `ArenaLease`, чий метод `arena_mut()` запозичує арену на час життя оренди. Знищення оренди скидає використані байти, просуває її покоління CBGR і повертає до списку вільних (або звільняє пікові арени понад місткість).
- **`BufferPool`**: володіє фіксованим, ініціалізованим нулями блоком байтів (додатна кількість слотів, кожен слот ≥ 4096 байтів) і видає афінні оренди `BufferHandle` (`acquire()` повертає `Maybe.None` при вичерпанні; знищення повертає слот). `handle.slot()` повідомляє байтовий зсув і довжину, `handle.write_at(data)` копіює в слот, а `build_iovecs()` повертає дескриптори в порядку зростання зсувів для вводу-виводу з фіксованими буферами.

### 4. Дерево нагляду як коренева архітектура {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` надає стратегії OTP (`OneForOne`, `OneForAll`, `RestForOne`) із типізованими визначеннями `ChildSpec`, усуваючи потребу в ситуативному перехопленні панік навколо циклів воркерів (`JoinError.Panicked`).

### 5. З’єднання з обмеженням скасування та тайм-аути в межах ясел {#5-nursery-scoped-connections}

Прийняті з’єднання виконуються в породжених задачах для кожного з’єднання, які поділяють `CancellationToken` слухача та прапор дренування (drain flag) для кожного дедлайну читання, тоді як позапитний `TimeoutLayer` (`core.net.weft.timeout`) виконує обробники всередині області `core.async.nursery`, тож дедлайни запитів чисто переривають дочірні задачі.

## Цільові показники продуктивності {#performance-targets}

| Навантаження | Ціль |
| --- | --- |
| RPS відкритого тексту (1 ядро, 1 з’єднання) | >= 180k RPS |
| RPS відкритого тексту (56 ядер, 5000 з’єднань) | >= 20 M RPS |
| Затримка Echo TCP p50 / p99 | <= 20 мкс / <= 80 мкс |
| Рукостискання TLS 1.3 (холодне) | <= 2.5 мс |
| Відновлення TLS 1.3 (0-RTT) | <= 500 мкс |
| Мультиплексування HTTP/2 (1000 потоків) | >= 1.5 M зап/с |
| Розсилка WebSocket (100k підписників, 1 повід/с) | <= 50 мс p99 наскрізно |
| Пам’ять на неактивне з’єднання | <= 8 КБ |
| Плавний перезапуск під 1M зап/с | 0 втрачених |

## Статус відповідності {#conformance-status}

Парасольковий набір тестів Weft і 11 наборів окремих підмодулів відстежуються в [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) (**partial** — тести відповідності в інтерпретаторі проходять у парасольковому наборі та всіх наборах підмодулів; наскрізне нативне обслуговування й паритет AOT потребують окремої валідації). Обмеження за бекендами та протоколами дивіться в [посібнику з верифікації мережі](/uk/docs/verification/networking).

## Примітка щодо мережі інтерпретатора Рівня 0 {#tier-0-interpreter-networking-note}

Інтерпретатор надає інтринсики `__tcp_*_raw` та `__udp_*_raw`, підкріплені сокетами ОС у реєстрі синтетичних файлових дескрипторів, для простих скриптів Рівня 0. Повний стек Weft через `core.net.tcp` і рушій асинхронного вводу-виводу орієнтований на AOT-компіляцію; емуляція системних викликів Рівня 0 (`accept4`/`read`/`write` через `syscall_raw`) недоступна.

## Див. також {#see-also}

- [Service / Layer / ServiceBuilder](/uk/docs/stdlib/net/weft/service)
- [Handler і екстрактори FromRequest](/uk/docs/stdlib/net/weft/handler)
- [Router](/uk/docs/stdlib/net/weft/router)
- [Валідація параметрів шляху](/uk/docs/stdlib/net/weft/refined_routes)
- [Зворотний тиск і скидання навантаження](/uk/docs/stdlib/net/weft/backpressure)
- [`core.net.proxy`](/uk/docs/stdlib/proxy)
- [`core.net.quic`](/uk/docs/stdlib/net/quic/), [`core.net.tls13`](/uk/docs/stdlib/net/tls/), [`core.net.http2`](/uk/docs/stdlib/http2), [`core.net.http3`](/uk/docs/stdlib/net/http3/)
