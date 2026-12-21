---
sidebar_position: 1
title: "Weft — верифицируемый серверный фреймворк"
description: "Service / Layer / Handler / Router, транспорты, маршруты с типами-уточнениями, интеграция с супервизором, детерминированное симуляционное тестирование, WASM-фильтры, идентичность SPIFFE. Серверный веб-фреймворк Verum промышленного уровня."
locale: "ru"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "0253589144028864"
slug: "/ru/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (от ткацкого *weft* — «уток», поперечная нить, связывающая основу в
ткань) — это серверный фреймворк Verum. Он спроектирован быть эргономичным,
как axum, производительным, как Pingora, отказоустойчивым, как управляемый OTP-супервизором
Cowboy — **и верифицируемым**: маршруты с типами-уточнениями, промежуточное ПО с проверкой
вычислительных свойств, конечно-автоматные протоколы с зависимыми типами, структурно
конкурентные `nursery` для соединений.

:::caution{title="Покрытие слушателя и завершения работы"}

Сфокусированные проверки в интерпретаторе и нативном бэкенде сохраняют записанные значения через
`Shared<AtomicBool>` и `Shared<AtomicInt>`. Эти атомарные проверки не
подтверждают полный жизненный цикл слушателя, отмены или завершения работы.

HTTP-проверки интерпретатора охватывают бинарные ответы, дедлайны заголовков и
отмену до чтения. Время жизни гарда мьютекса остаётся неполным, а
нативное распространение отмены и сквозное обслуживание соединений требуют отдельной
валидации. Рассматривайте приведённые ниже API как контракты с учётом этих ограничений; см.
[покрытие асинхронных бэкендов](/ru/docs/stdlib/async#backend-coverage) и
[время жизни гарда](/ru/docs/language/async-concurrency#mutex-rwlock).
:::


Эта страница служит навигационным справочником фреймворка. Каждый раздел
сопоставляет функциональную область с конкретным модулем `core/net/weft/*.vr`, который
её реализует, и его статусом соответствия.

## Архитектурная пирамида {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  ПРИЛОЖЕНИЕ        код пользователя: обработчики, DI     |
+-------------------------------------------------------------+
| L5  ОБРАБОТЧИК / EXTR async fn(...) using [...] + экстракт. |
+-------------------------------------------------------------+
| L4  СЕРВИС            Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  ПРОТОКОЛ          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  СОЕДИНЕНИЕ        nursery поверх Transport + FSM        |
+-------------------------------------------------------------+
| L1  ТРАНСПОРТ         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  РЕАКТОР           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   СУПЕРВИЗИЯ        дерево супервизоров поверх L0..L5     |
+-------------------------------------------------------------+
```

Уровень `S` — не ещё один стратум, а ортогональная ось: любой узел
от L0 (реактор) до L6 (бизнес-логика) может быть поднадзорным дочерним узлом
OTP-дерева. Дерево описывается декларативно в корневой `fn main()`
и проверяется типами на этапе компиляции.

## Карта модулей {#module-map}

| Модуль | Файл | Назначение |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + слой `Identity`. |
| `error` | `core/net/weft/error.vr` | Протокол `IntoResponse`, таксономия `WeftError`, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Конструкторы ответов: `resp_status`, `resp_text`, `resp_with_header`, `resp_with_body_text`, `resp_ok`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, протокол `Handler`, экстракторы (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Экстрактор `Json<T>` с пятью проверками (content-type / лимит размера / UTF-8 / разбор / материализация) и протокол `JsonDeserialize<T>`. |
| `router` | `core/net/weft/router.vr` | Маршрутизатор на радикс-дереве: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | Двунаправленный байтовый протокол `WeftTransport` со сплошной реализацией для `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | Посоединительный конвейер HTTP/1.1 (keep-alive, chunked, дренирование, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` и цикл accept, протокол `ConnectionRunner`, `PlainHttp1Runner`, `SO_REUSEPORT`, двухфазное завершение. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr).serve()` и `child_spec()` для интеграции с супервизором. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, без дублирования криптографии. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (жёсткие умолчания против Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, постквантовые гибридные настройки TLS по умолчанию. |
| `h3` | `core/net/weft/h3.vr` | Серверный адаптер WebTransport / Datagrams / Multipath QUIC. |
| `h3_priority` | `core/net/weft/h3_priority.vr` | Расширяемые приоритеты RFC 9218 — срочность 0..7 и флаг инкрементальности. |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` применяет политику к запросам, помеченным как ранние данные (early data). Отклонённые запросы по умолчанию получают HTTP 425. Перенаправленные запросы сохраняют тип ошибки внутреннего обработчика. |
| `websocket` | `core/net/weft/websocket.vr` | Полное рукопожатие RFC 6455, сборка CONT, авто-PONG, эхо Close, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (совместимый по формату передачи с gRPC) — 17 кодов состояния, отображение на HTTP и `Router.rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Аренда по-запросной арены с RAII-сбросом при удалении; поколенческая инвалидация за O(1) на базе CBGR (ссылок с поколениями и возможностями). |
| `bufpool` | `core/net/weft/bufpool.vr` | Пул буферов, спроектированный для оптимизации зарегистрированных буферов io_uring (интринсик зарегистрированных буферов среды выполнения пока не реализован). |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (допуск по времени пребывания), справедливое для арендаторов WFQ. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — порт алгоритма Vegas. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` — по-запросное распространение дедлайнов. |
| `tracing` | `core/net/weft/tracing.vr` | Распространение W3C Trace Context, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Реестр в текстовом формате Prometheus, стандартные метрики RPS / гистограммы задержек / числа соединений. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | Push-экспортёр OTLP/gRPC + OTLP/HTTP+JSON, хуки хвостового семплирования, прикрепление экземпляров. |
| `health` | `core/net/weft/health.vr` | Проверки живучести, зарегистрированные проверки готовности и токены завершения работы. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` и фабрики (`int_between`, `text_one_of`, `slug`); связующий слой с языковой системой типов-уточнений. |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Примитивы детерминированного симуляционного тестирования — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` проверяет минимальную длину заголовка и магическое число Wasm. Слой подсчитывает вызовы и перенаправляет каждый запрос внутреннему обработчику, сохраняя его тип ошибки. Исполнение модулей и контроль лимитов ресурсов недоступны. |

**Итого:** 32 модуля weft, плюс `core/net/proxy/` — набор L7 обратного прокси (см. ниже).

## Живучесть и готовность (liveness и readiness) {#liveness-and-readiness}

`health_handlers(readiness)` создаёт обработчик живучести (liveness) и обработчик готовности (readiness). Liveness возвращает HTTP 200 с `ok`. Readiness возвращает 200, когда все зарегистрированные проверки завершаются успешно и каждый привязанный токен отмены активен. При сбое проверки или начале завершения работы возвращается 503.

Регистрируйте зависимость через `readiness.add(check)`. Проверка реализует `ReadinessCheck` с `is_ready()` для текущего состояния и `name()` для диагностики. Ответ готовности опрашивает каждую проверку однократно. Его текстовое тело перечисляет имя и результат каждой проверки в порядке регистрации. Проверка, добавленная во время зондирования, участвует в следующем зонде. Реестр освобождает свой мьютекс до вызова проверок, поэтому приостановленная прикладная проверка может сосуществовать с новыми регистрациями.

`clone_handle()` разделяет регистрации и состояние завершения работы. `bind_to_shutdown(&token)` начинает наблюдение за этим токеном немедленно, включая случай, когда он уже был отменён. Ответ в состоянии дренирования начинается с `draining=true`. Зарегистрированная реализация должна владеть данными, которые ей понадобятся после возврата из регистрирующей функции.

## `core.net.proxy` — набор L7 обратного прокси {#core-net-proxy-l7-reverse-proxy-kit}

| Файл | Назначение |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Пул повторного использования соединений с политикой вывода из работы. |
| `core/net/proxy/health_check.vr` | Активное и пассивное зондирование через `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Random / Weighted Least-Conn. |
| `core/net/proxy/circuit_breaker.vr` | Трёхсостоянийный автоматический выключатель в стиле Hystrix. |
| `core/net/proxy/retry.vr` | Ограниченные повторные попытки с бюджетом. |
| `core/net/proxy/rate_limit.vr` | Корзина токенов с учётом арендаторов. |

## Hello world за 20 строк {#hello-world-in-20-lines}

:::note{title="`Response.ok(...)` не существовало — и ничего в библиотеке его тоже не использовало"}

Проверено: `Response.ok` не
существует нигде в `core/`, как и какое бы то ни было конструирование этого типа
вообще:

```
grep -rl 'Response\.ok' core/ --include='*.vr' | wc -l      # 0
grep -rl 'Response\.new(' core/ --include='*.vr' | wc -l    # 0
```

`core/net/http.vr` объявляет `Response` как строитель — `new(status)`,
`.status()`, `.body(List<Byte>)`, `.header()` — и
`Response.new(StatusCode.ok())` компилируется.

Стоит пояснить, ПОЧЕМУ расхождение оставалось незамеченным: ничто в `core/`
вообще не конструирует `http.Response`. Тип объявлен, обработчики weft
передают его в своих сигнатурах, но ни одна ветка кода его не строит —
поэтому ни одна компиляция не вступала в противоречие со страницей. `core/net/weft/app.vr`
несёт ту же ошибку в собственном комментарии документации, причём в третьем варианте написания
(`Response.text(...)`, также отсутствующем).

:::


```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest};
mount core.net.http.{Request, Response, StatusCode};

async fn hello() -> Response {
    // НЕ `Response.ok(body)` — такого конструктора не существует. Тип
    // является строителем: `new(status)`, затем `.status()`, `.body(List<Byte>)`
    // и `.header(name, value)`. `StatusCode.ok()` даёт 200.
    Response.new(StatusCode.ok())
}

// Параметр пути читается из запроса, а не деструктурируется в
// сигнатуре: шаблон вроде `PathParam(name): PathParam<Text>` — это экстрактор в стиле axum,
// который не разбирается в Verum: параметр принимает
// идентификатор, а не кортежно-вариантный шаблон. `WeftRequest` хранит
// захваты и предоставляет `path_param` / `path_param_int` / `query_param`.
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

    // `bind` возвращает `Result<Server<_>, Text>` — уже занятый адрес
    // здесь является обычной ошибкой, а не паникой — поэтому его нужно распаковать
    // до `serve`, который определён на `Server`, а не на `Result`.
    // Два потенциально ошибочных шага, и обе ошибки имеют тип `Text`: `bind` может
    // завершиться ошибкой при занятом адресе, `serve` — в цикле accept.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Какой `Response` возвращает обработчик weft"}

Не собственный тип weft — `core/net/weft/mod.vr` реэкспортирует его:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Таким образом, конструкторы принадлежат `core/net/http.vr`: `new(status)`, `status(code)`,
`body(bytes)`, `header(name, value)`, где `StatusCode.ok()` задаёт статус
200. Здесь нет ни `ok(body)`, ни `text(body)` — `core/net/weft/app.vr`
упоминает последний в собственном комментарии документации, но он также не
определён. Ответ 200 с текстовым телом записывается так:

```verum
Response.new(StatusCode.ok()).body(text.into_bytes())
```

Не путайте его с `H3Response.ok(body)` на страницах про HTTP/3,
который реален (`core/net/h3/request.vr:139`) и принимает `List<Byte>`.
Слово то же, тип другой, и сокращение есть только у одного из них.
:::

## REST API с DI, валидацией и ошибками {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` — это тип параметра `SupervisorHandle.root`, и
// `core/runtime/mod.vr` его не реэкспортирует — файловый подмодуль является
// единственным путём, который разрешается.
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
            // `resp_bad_request()` не принимает аргументов — тело
            // прикрепляется через `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(PathParam(id): PathParam<UserId>)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    // `find_user` — ваша собственная вспомогательная функция поверх узкого контекста
    // `Database` (query / execute / begin / commit / rollback /
    // is_connected) — доменные запросы не являются его частью.
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Some(u) => Ok(Json { inner: u }),
        None    => Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` принадлежит `ServiceBuilder`, а не `Router`: маршрутизатор является
    // самым внутренним сервисом, и строитель оборачивает его. См.
    // `core/net/weft/service.vr` и пример в `timeout.vr`.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, всплеск — два Int
        .layer(SpiffeAuthLayer.jwt(Config.get_or("jwt.secret", "")))
        .build();

    // `Supervisor` — это ПРОТОКОЛ, и ничто его не реализует —
    // конкретным является `SupervisorHandle`. `root` для вершины
    // дерева, `new` для поддерева.
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    // Функция запуска принадлежит `supervise`, а не спецификации:
    // ChildSpec хранит политику перезапуска, тайм-ауты и приоритет, а
    // фабрика является второй половиной вызова.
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
        // `bind` возвращает `Result<Server<H>, Text>`, а `serve` принадлежит
        // `Server`, поэтому результат сначала распаковывается — в `let`, а не
        // через `?.`: это оператор ОПЦИОНАЛЬНОЙ ЦЕПОЧКИ, который
        // работает с `Maybe` и является пустой операцией для `Result`.
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Пять отличительных возможностей {#five-distinguishing-capabilities}

Эти пять архитектурных столпов существуют по отдельности в других экосистемах;
**их пересечения нет больше нигде**.

### 1. Маршруты с типами-уточнениями {#1-refinement-typed-routes}

```verum
type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT-решатель уже доказал, что version — одно из v1/v2/v3,
    // а id лежит в [1, 10^9]. Защитные проверки становятся доказуемо
    // ненужными; паники в стиле unwrap() структурно невозможны.
}
```

Если кто-то забудет расширить `ValidApiVersion`, включив новую
версию, старая конечная точка `/api/v4/...` сломается **на этапе компиляции**,
а не ответит 4xx в продакшене.

### 2. Промежуточное ПО с проверкой вычислительных свойств {#2-effect-typed-middleware}

Вычислительные свойства (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `FFI`) выводятся компилятором. `TracingLayer`
должен быть `Pure` в своей логике композиции — незаметное обращение к БД
внутри `wrap` просачивается в набор вычислительных свойств и отклоняется на этапе компиляции.

### 3. Аренда арен запросов {#3-request-arena-leases}

`ArenaPool.acquire()` возвращает `ArenaLease`. Клоны пула разделяют один и тот же
список свободных элементов и счётчики. Аренда (lease) владеет своей ареной, а `arena_mut()`
заимствует её на время жизни этой аренды.

Удаление аренды сбрасывает использованное пространство и увеличивает её поколение. Если в
списке свободных элементов есть место, следующий запрос сможет переиспользовать эту арену. Захват при
пустом списке создаёт новую арену и увеличивает `bursts_total()`.
Пул уничтожает избыточные арены по мере возврата их аренд.

#### Аренда фиксированных буферов {#fixed-buffer-leases}

`BufferPool` владеет одним фиксированным, инициализированным нулями выделением байтов. Настроенное
число слотов должно быть положительным, каждый слот должен вмещать не менее 4096 байтов, а
общий размер должен помещаться в `Int`. `acquire()` возвращает `Maybe.None`, когда все слоты
арендованы. Удаление дескриптора снова делает его слот доступным.

Пул выдаёт по одному аффинному `BufferHandle` на каждый захваченный слот. Присваивание
дескриптора другой переменной передаёт аренду. Заимствуйте его, чтобы просмотреть слот
или записать в него. Когда владелец выходит из области видимости, слот снова становится доступным.

`BufferHandle.slot()` возвращает смещение в байтах и длину внутри выделения.
`handle.write_at(data)` копирует данные из входного среза в начало слота
и возвращает количество скопированных байтов вплоть до длины слота. Метод принимает разделяемую
ссылку на дескриптор. Вызывающий код может переиспользовать или изменять входные данные после копирования. `build_iovecs()` возвращает по одному
дескриптору на слот в порядке возрастания смещения. Сохраняйте пул живым, пока ввод-вывод,
использующий эти дескрипторы, не завершится. В Linux отрегистрируйте фиксированные буферы
у того же драйвера перед освобождением пула.

### 4. Дерево супервизоров как корневая архитектура {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` поставляет полные стратегии OTP (OneForOne /
OneForAll / RestForOne) с типобезопасным API `ChildSpec`. За пределами
экосистемы BEAM ни один другой серверный фреймворк не предоставляет этого — Tokio /
Hyper / Seastar / Netty полагаются на `JoinError::Panic` из Tokio и ручную
обработку. (Это написание из Rust, и оно приведено намеренно — данное предложение описывает
API другой экосистемы, а не Verum. Собственный вариант в Verum называется
`JoinError.Panicked`.)

### 5. Соединения в области видимости nursery {#5-nursery-scoped-connections}

Соединение — это `core.async.nursery`. Все связанные задачи (читатель,
писатель, пульс, мультиплексирование по потокам) являются её дочерними задачами. Дерево
отмены гарантирует по построению: ни одна отсоединившаяся задача не переживёт
соединение.

## Целевые показатели производительности {#performance-targets}

| Нагрузка | Целевой показатель |
|---|---|
| Plaintext RPS (1 ядро, 1 соед.) | >= 180k RPS |
| Plaintext RPS (56 ядер, 5000 соед.) | >= 20 M RPS |
| Задержка Echo TCP p50 / p99 | <= 20 мкс / <= 80 мкс |
| Рукопожатие TLS 1.3 (холодное) | <= 2.5 мс |
| Возобновление TLS 1.3 (0-RTT) | <= 500 мкс |
| Мультиплексирование HTTP/2 (1000 потоков) | >= 1.5 M зап./с |
| Рассылка WebSocket (100k подписчиков, 1 сообщ./с) | <= 50 мс p99 от начала до конца |
| Память на простаивающее соединение | <= 8 КБ |
| Плавный перезапуск под нагрузкой 1M зап./с | 0 потерь |

## Статус соответствия {#conformance-status}

Покрытие фиксируется по API и бэкендам в
[руководстве по верификации сетевого стека](/ru/docs/verification/networking) и
[реестре соответствия](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md).
Наборы тестов Weft, QUIC, TLS и протокола HTTP имеют разные открытые пути; единый
процент прохождения по всему фреймворку скрыл бы эти различия. При оценке примеров на этой странице учитывайте приведённые выше ограничения слушателя
и завершения работы.

## Работа с сетью в интерпретаторе Уровня 0 {#tier-0-interpreter-networking}

Интерпретатор реализует `__tcp_*_raw` и `__udp_*_raw` с сокетами ОС,
хранящимися в локальном для потока реестре синтетических файловых дескрипторов. Скрипт может привязать
порт и обслуживать трафик через эти интринсики:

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

Полный стек Weft — через `core/net/tcp.vr` и асинхронный уровень
io-engine — в настоящее время работает только через AOT; эмуляция системных вызовов Уровня 0
(`accept4`, `read`, `write` через `syscall_raw`) пока не
реализована.

## Связанная документация {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Обработчики и экстракторы FromRequest](./handler)
- [Маршрутизатор (Router)](./router)
- [`stdlib/net/quic/`](/ru/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/ru/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/ru/docs/stdlib/http2)
- [`stdlib/net/http3/`](/ru/docs/stdlib/net/http3/)
