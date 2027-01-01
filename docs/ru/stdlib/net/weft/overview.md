---
sidebar_position: 1
title: "Weft — верифицируемый серверный фреймворк"
description: "Service / Layer / Handler / Router, транспорты, маршруты с типами-уточнениями, интеграция с супервизором, детерминированное симуляционное тестирование, WASM-фильтры и идентичность SPIFFE."
status: partial
status_detail: "Зонтичный набор core-tests/net/weft и отдельные наборы подмодулей (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) проходят в интерпретаторе; сквозное нативное обслуживание слушателя и завершения работы, а также паритет AOT требуют отдельной валидации."
locale: "ru"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/ru/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Серверный фреймворк Weft {#core-net-weft-weft-server-framework}

Weft (**Ring 5 — domain** в `core/rings.toml`) — это типизированный HTTP-сервер
и фреймворк промежуточного ПО для Verum. Он объединяет компонуемые конвейеры
`Service`/`Layer` и маршрутизацию на базисном дереве с проверкой путей на
предикатах (`refined_routes`), аутентификацию SPIFFE JWT-SVID и X.509-SVID на
чистом Verum (`spiffe`), выводимые компилятором вычислительные свойства
промежуточного ПО, супервизию в стиле OTP (`core.runtime.supervisor`) и
конвейеры с поддержкой отмены на каждое соединение и таймауты запросов в
области видимости `nursery` (`core.net.weft.timeout`).

:::caution{title="Покрытие слушателя и завершения работы"}
Сфокусированные проверки в интерпретаторе и нативном бэкенде сохраняют записанное
состояние через `Shared<AtomicBool>` и `Shared<AtomicInt>`. Эти атомарные
проверки не подтверждают полный жизненный цикл слушателя, отмены или
завершения работы.

HTTP-проверки интерпретатора охватывают бинарные ответы, дедлайны заголовков и
отмену до чтения. Время жизни гарда мьютекса остаётся неполным, а нативное
распространение отмены и сквозное обслуживание соединений требуют отдельной
валидации. Рассматривайте приведённые ниже API как контракты с учётом этих
ограничений; см. [покрытие асинхронных бэкендов](/ru/docs/stdlib/async#backend-coverage)
и [время жизни гарда](/ru/docs/language/async-concurrency#mutex-rwlock).
:::

## Выбор компонента Weft {#choosing-a-weft-component}

| Задача | Подмодуль | Основной API |
| --- | --- | --- |
| Маршрутизация HTTP-методов, параметров пути, вложенных префиксов и резервных обработчиков | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Валидация параметров пути по уточнениям времени компиляции и выполнения | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Создание типизированных обработчиков, экстракторов и полезных нагрузок ответов | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Композиция слоёв промежуточного ПО, таймаутов и сброса нагрузки | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| Аутентификация рабочих нагрузок через SPIFFE JWT-SVID / X.509-SVID | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Публикация проверок живучести/готовности и телеметрии | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Детерминированное тестирование серверов без реальных сокетов и системных часов | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Архитектурная пирамида {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APPLICATION       код пользователя: обработчики, DI     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + экстракторы|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        Transport + FSM + CancellationToken   |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       дерево супервизоров оборачивает L0..L5|
+-------------------------------------------------------------+
```

Супервизия (`S`) ортогональна: любой узел от L0 (реактор) до L6 (приложение)
может быть управляемым дочерним элементом дерева OTP, объявленного в `fn main()`.

## Карта модулей {#module-map}

Все перечисленные ниже подмодули реэкспортируются из зонтика `core.net.weft`
(вместе с `core.net.http.{Response, StatusCode, Method, Headers, Version}`):

### Базовые модули запросов, маршрутизации и конвейеров {#core-request-routing-pipeline-modules}

| Подмодуль | Отдельная страница | Ключевые типы и функции |
| --- | --- | --- |
| `core.net.weft.service` | [Service & Layer](./service) | `Service<Req, Resp>`, аффинный `Permit`, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Модель ошибок](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Handler и экстракторы](./handler) | `WeftRequest`, `Handler`, `Middleware`, аффинный `Next`, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Router](./router) | Базисный `Router`: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Маршруты с уточнениями](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Transport](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, конкретная реализация для `TcpStream` |
| `core.net.weft.connection` | [Connection](./connection) | `ConnectionConfig`, `ConnError`, конвейер HTTP/1.1 keep-alive / chunked (`serve_http1`) |
| `core.net.weft.listener` | [Listener](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Backpressure](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Backpressure](./backpressure) | `AdaptiveConcurrencyLayer` (алгоритм Vegas) |
| `core.net.weft.spiffe` | [Идентичность SPIFFE](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Симуляционное тестирование](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Модули приложений, протоколов, телеметрии и ресурсов {#application-protocol-telemetry-resource-modules}

| Подмодуль | Роль | Ключевой публичный API |
| --- | --- | --- |
| `core.net.weft.app` | Построитель приложений под супервизией | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Построители ответов | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Типизированное извлечение JSON | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Дедлайны запросов | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | Обслуживание TLS 1.3 | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` поверх `core.net.tls` |
| `core.net.weft.http2` | Открытый текст / фрейминг HTTP/2 | `Http2Limits` (ограничения Rapid-Reset), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (заготовка prior-knowledge h2c; в настоящее время отвечает `501`) |
| `core.net.weft.http3` / `h3` | Обслуживание HTTP/3 и QUIC | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | Защита от повторов 0-RTT | `ZeroRttGateLayer` (по умолчанию `ZeroRttPolicy.SafeMethodsOnly`: пропускает безопасные методы, отклоняет небезопасные запросы ранних данных кодом HTTP 425; `RejectAll` отклоняет все) |
| `core.net.weft.websocket` | Сервер WebSocket | Рукопожатие RFC 6455, сборка фрагментов, авто-PONG, эхо Close, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | RPC, совместимый с Connect / gRPC | 17 кодов состояния с отображением в HTTP, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Проверки живучести и готовности | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Распределённая трассировка | Распространение W3C Trace Context, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Метрики и экспорт OTLP | Реестр в формате Prometheus-text, стандартные метрики RPS / задержек / соединений, push-экспортёр OTLP/HTTP+JSON |
| `core.net.weft.arena_pool` | По-запросная аренда арен | `ArenaPool.acquire()` -> RAII `ArenaLease`, сбрасывающая арену и повышающая поколение CBGR при удалении |
| `core.net.weft.bufpool` | Блоки байтов фиксированных слотов | `BufferPool`, аффинный `BufferHandle`, `build_iovecs()`, опциональная регистрация фиксированных буферов Linux `io_uring` |
| `core.net.weft.io_uring_accept` | Выбор стратегии accept | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | Точка подключения WebAssembly-фильтра | `WasmFilter.load_from_bytes` проверяет длину заголовка и магическое число Wasm и передаёт запросы дальше; исполнение модулей и лимиты ресурсов пока недоступны |

Примитивы отказоустойчивости обратного прокси (`UpstreamPool`,
`ActiveHealthChecker`, `LbPool`, `CircuitBreakerLayer`, `RetryLayer`,
`RateLimiter`) см. в [`core.net.proxy`](/ru/docs/stdlib/proxy).

## Живучесть и готовность (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` возвращает обработчики живучести и готовности.
Живучесть возвращает HTTP 200 с телом `ok`. Готовность возвращает HTTP 200,
когда каждая зарегистрированная проверка `ReadinessCheck` (`is_ready()`,
`name()`) проходит успешно и каждый привязанный токен завершения активен; в
противном случае она возвращает HTTP 503 с именем и статусом каждой проверки в
порядке регистрации (с префиксом `draining=true` во время завершения работы).

`readiness.add(check)` регистрирует зависимость (мьютекс освобождается до
опроса проверок, чтобы приостановленные пробы не блокировали регистрацию).
`clone_handle()` разделяет состояние, а `bind_to_shutdown(&token)` немедленно
начинает наблюдать за `token`.

## Быстрый старт {#quick-start}

Конструируйте типизированные ответы, валидаторы параметров пути с уточнениями и слои промежуточного ПО внутри процесса без привязки к живому порту:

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

## Привет, мир {#hello-world}

```verum
// Настройте `[runtime] async_scheduler = "work_stealing"` в verum.toml.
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

:::note{title="Конструирование HTTP-ответов в Weft"}
`core.net.weft` реэкспортирует `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Конструируйте ответы через `Response.new(status)` плюс `.status(...)` / `.body(...)` / `.header(...)`, либо с помощью свободных функций из `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). У самого `Response` нет статических конструкторов `Response.ok(...)` или `Response.text(...)` (не путайте с `core.net.h3.request.H3Response`).
:::

## REST API с DI, валидацией и промежуточным ПО {#rest-api-with-di-validation-and-middleware}

Компонуйте реализации `Layer` вокруг `Router` с помощью `.wrap(...)` (или
`ServiceBuilder.new(router).layer(&layer).build()`, где `.layer` принимает `&L` по ссылке):

```verum
// Настройте `[runtime] async_scheduler = "work_stealing"` в verum.toml.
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
        // Сериализуем JSON ответа через `resp_json(...)` (`Json<T>` — это
        // входной экстрактор `FromRequest`, а не обёртка ответа).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// Предоставьте `Config` в корне приложения (например, `provide Config = ...;`)
// перед вызовом `serve_api().await`.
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

## Пять отличительных возможностей {#five-distinguishing-capabilities}

### 1. Валидация путей с помощью типов-уточнений {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` объединяет правила `PathRefinement<T>`
(`int_between`, `text_one_of`, `slug` или пользовательские предикаты) с
функциями `refined_path_int` и `refined_path_text`:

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

### 2. Промежуточное ПО с проверкой вычислительных свойств {#2-property-checked-middleware}

Вычислительные свойства (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`,
`FFI`) выводятся компилятором. Логика композиции промежуточного ПО, такая как
`TracingLayer.wrap`, остаётся `Pure` — выполнение скрытого ввода-вывода внутри
`wrap` расширяет его множество вычислительных свойств и обнаруживается на этапе
компиляции.

### 3. Аренда арен на запрос и пулы фиксированных буферов {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()` возвращает `ArenaLease`, чей метод
  `arena_mut()` заимствует арену на время жизни аренды. Удаление аренды
  сбрасывает использованные байты, продвигает её поколение CBGR и возвращает
  в список свободных (либо освобождает пиковые арены сверх ёмкости).
- **`BufferPool`**: владеет фиксированным обнулённым блоком байтов
  (положительное число слотов, каждый слот ≥ 4096 байт) и выдаёт аффинные
  дескрипторы аренды `BufferHandle` (`acquire()` возвращает `Maybe.None` при
  исчерпании; удаление возвращает слот). `handle.slot()` сообщает байтовое
  смещение и длину, `handle.write_at(data)` копирует данные в слот, а
  `build_iovecs()` возвращает дескрипторы в порядке возрастания смещений для
  ввода-вывода с фиксированными буферами.

### 4. Дерево супервизии как корневая архитектура {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` предоставляет стратегии OTP (`OneForOne`, `OneForAll`,
`RestForOne`) с типизированными определениями `ChildSpec`, избавляя от
кустарного перехвата паник вокруг циклов обработчиков (`JoinError.Panicked`).

### 5. Соединения, ограниченные отменой, и таймауты в области видимости `nursery` {#5-nursery-scoped-connections}

Принятые соединения выполняются в порождённых задачах на каждое соединение,
которые разделяют `CancellationToken` слушателя и флаг дренажа на каждом
дедлайне чтения, а по-запросный `TimeoutLayer` (`core.net.weft.timeout`)
выполняет обработчики внутри области видимости `core.async.nursery`, благодаря
чему дедлайны запросов корректно прерывают дочерние задачи.

## Целевые показатели производительности {#performance-targets}

| Нагрузка | Целевой показатель |
| --- | --- |
| Plaintext RPS (1 ядро, 1 соед.) | >= 180k RPS |
| Plaintext RPS (56 ядер, 5000 соед.) | >= 20 M RPS |
| Задержка Echo TCP p50 / p99 | <= 20 мкс / <= 80 мкс |
| Рукопожатие TLS 1.3 (холодное) | <= 2.5 мс |
| Возобновление TLS 1.3 (0-RTT) | <= 500 мкс |
| Мультиплексирование HTTP/2 (1000 потоков) | >= 1.5 M req/s |
| Рассылка WebSocket (100k подписчиков, 1 сообщ./с) | <= 50 мс p99 от начала до конца |
| Память на простаивающее соединение | <= 8 КБ |
| Плавный перезапуск под нагрузкой 1M req/s | 0 потерянных |

## Статус соответствия {#conformance-status}

Зонтичный набор тестов Weft и 11 наборов отдельных подмодулей отслеживаются в
[core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft)
(**partial** — тесты соответствия в интерпретаторе проходят по зонтичному набору
и всем наборам подмодулей; сквозное нативное обслуживание и паритет AOT требуют
отдельной валидации). Ограничения по бэкендам и протоколам см. в
[руководстве по верификации сетевой подсистемы](/ru/docs/verification/networking).

## Примечание о работе сети в интерпретаторе Уровня 0 {#tier-0-interpreter-networking-note}

Интерпретатор предоставляет интринсики `__tcp_*_raw` и `__udp_*_raw`, опирающиеся
на сокеты ОС в реестре синтетических файловых дескрипторов для простых скриптов
Уровня 0. Полный стек Weft через `core.net.tcp` и движок асинхронного
ввода-вывода ориентирован на компиляцию AOT; эмуляция системных вызовов
Уровня 0 (`accept4`/`read`/`write` через `syscall_raw`) недоступна.

## См. также {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Обработчик и экстракторы FromRequest](./handler)
- [Маршрутизатор](./router)
- [Валидация параметров пути](./refined_routes)
- [Обратное давление и сброс нагрузки](./backpressure)
- [`core.net.proxy`](/ru/docs/stdlib/proxy)
- [`core.net.quic`](/ru/docs/stdlib/net/quic/), [`core.net.tls13`](/ru/docs/stdlib/net/tls/), [`core.net.http2`](/ru/docs/stdlib/http2), [`core.net.http3`](/ru/docs/stdlib/net/http3/)
