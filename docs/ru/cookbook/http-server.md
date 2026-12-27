---
title: "HTTP-сервер"
description: "Построение типизированного HTTP-сервера с маршрутизацией Weft, внедрением зависимостей через контекст, разбором JSON, корректным завершением работы, обратным давлением, промежуточными обработчиками (middleware) и TLS."
locale: "ru"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/ru/docs/cookbook/http-server"
---

# HTTP-сервер {#http-server}

Постройте типизированный HTTP-сервер на базе Weft (`core.net.weft`):
маршрутизация на основе радикс-дерева, зависимости, внедряемые через систему
контекстов, извлечение JSON-запросов и формирование ответов, корректное
завершение работы (graceful shutdown), обратное давление (backpressure),
композируемые слои промежуточных обработчиков (middleware) и терминация TLS. См.
[`stdlib/net`](/ru/docs/stdlib/net) и
[`core.net.weft`](/ru/docs/stdlib/net/weft/overview).

:::caution{title="Покрытие бэкендов"}

Общий атомарный флаг опустошения (drain) покрыт проверками получателей в
интерпретаторе и нативном коде. Это не доказывает работоспособность всего
жизненного цикла сервера. Обработка запросов, таймауты, отмена и освобождение
ресурсов требуют проверки на выбранном бэкенде; очистка защитных объектов
(guards) в нативном коде остаётся неполной. Смотрите
[Listener](/ru/docs/stdlib/net/weft/listener) и
[покрытие асинхронных бэкендов](/ru/docs/stdlib/async).

:::

## Быстрый старт {#quick-start}

Протестируйте чистую функцию-обработчик HTTP напрямую поверх
`core.net.http.{Request, Response, StatusCode}` без привязки реального TCP-порта:

```verum
mount core.net.http.{Method, Request, Response, StatusCode};

fn health_handler(req: Request) -> Response {
    let (_, url, _, _, _) = req.into_parts();
    if url == "/health" {
        Response.new(StatusCode.ok())
    } else {
        Response.new(StatusCode.not_found())
    }
}

fn main() {
    let ok_resp = health_handler(Request.new(Method.Get, "/health"));
    assert_eq(ok_resp.status_code(), StatusCode.ok());
    assert(ok_resp.status_code().is_success());

    let miss_resp = health_handler(Request.new(Method.Get, "/missing"));
    assert_eq(miss_resp.status_code(), StatusCode.not_found());
    assert(miss_resp.status_code().is_client_error());
    print(f"http-server ok: {ok_resp.status_code().code()} / {miss_resp.status_code().code()}");
}
```

## Минимальный рабочий пример {#minimum-working-example}

`Router` и `WeftApp` из Weft берут на себя цикл обработки HTTP/1.1-соединений,
разбор запросов, дедлайны заголовков и тела, а также ограничения параллелизма.
Обработчики реализуют `Handler` (либо оборачивают замыкание с помощью
`ClosureHandler.new`), принимают `WeftRequest` и возвращают
`Result<Response, WeftError>`:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.router.{Router};

type PingHandler is {};

implement Handler for PingHandler {
    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong\n"))
    }
}

async fn serve() -> Result<(), Text> {
    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("OK\n"))))
        .get("/ping", PingHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let server = WeftApp.new(router)
        .with_max_connections(1_000)
        .bind("0.0.0.0:8080")?;

    server.serve().await
}
```

Когда вместо `WeftApp` вам нужен собственный цикл приёма сырых TCP-соединений,
учтите, что `TcpListener.bind` является **синхронным**
(`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`),
тогда как `listener.accept_async().await` асинхронен:

```verum
mount core.context.standard.{Logger};
mount core.io.{IoError};
mount core.net.addr.{SocketAddr};
mount core.net.tcp.{TcpListener, TcpStream};

async fn raw_accept_loop() -> Result<(), IoError> using [Logger] {
    let listener = TcpListener.bind("0.0.0.0:8080")?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle_raw_connection(stream, peer);
        }
    }
    Result.Ok(())
}
```

Блок `nursery` оборачивает цикл приёма соединений так, чтобы каждая порождённая
задача обработки соединения завершилась до возврата из `raw_accept_loop`. См.
[cookbook/nursery](/ru/docs/cookbook/nursery).

## Маршрутизация {#routing}

Используйте `core.net.weft.router.Router` для статических путей, типизированных
параметров пути (`:id`), хвостовых подстановок (`*rest`), вложенных
подмаршрутизаторов (`.nest`) и обработчиков по умолчанию (`.fallback`).
`WeftRequest` предоставляет публичные поля (`method`, `path`, `raw_query`,
`headers`, `body`, `path_params`, `peer_addr`) и методы доступа (`path_param`,
`path_param_int`, `query_param`, `header`, `body_bytes`, `body_text`):

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_json, resp_text};

async fn route(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    match (req.method, req.path.as_str()) {
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        (Method.Get, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

При использовании `Router.get("/users/:id", handler)` маршрутизатор
автоматически заполняет `req.path_params`, поэтому обработчики могут сразу
читать разобранное целое число через `req.path_param_int(&"id")` или
`core.net.weft.handler.path_int(&mut req, &"id")`.

## JSON-ответы с тегированными литералами {#json-responses-with-tagged-literals}

Стандартный контекст `Database` предоставляет минимальный SQL-интерфейс (`query`,
`execute`, `begin`, `commit`, `rollback`, `is_connected`). `Database.query`
возвращает `Result<QueryResult, Text>`, строки которого хранятся в `result.rows`:

```verum
mount core.context.standard.{Database, QueryResult, QueryRow};

fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let result: QueryResult = Database.query(
        "SELECT id, name, email FROM users WHERE id = $1",
        [f"{id}"],
    )?;
    Result.Ok(result.rows.first().map(User.from_row))
}
```

```verum
mount core.context.standard.{Database};
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{WeftError};

async fn handle_get_user(id: Int) -> Result<Response, WeftError>
    using [Database]
{
    let maybe_user = find_user(id).map_err(|msg| WeftError.Internal(msg))?;
    match maybe_user {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

Литерал `json#"""..."""` интерполирует `${...}` с защищённой от инъекций
подстановкой — валидатор JSON различает позиции значений и позиции ключей. См.
[language/tagged-literals](/ru/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Разбор запросов {#request-parsing}

### Параметры строки запроса {#query-parameters}

`WeftRequest.query_param(&name)` возвращает `Maybe<Text>` с выполненным
процентным декодированием. Поскольку `Text.parse_int()` возвращает
`Result<Int, ParseError>`, преобразуйте его в `Maybe<Int>` с помощью `.ok()`
внутри `.and_then(...)`:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### Тело JSON {#json-body}

`WeftRequest` хранит буферизованное тело напрямую (`req.body_bytes()` /
`req.body_text()`). Вы можете либо разобрать сырые байты в `JsonValue` с помощью
`core.encoding.json.decode_bytes` после проверки ограничения размера, либо
использовать пятиэтапный экстрактор `Json<T>` из Weft
(`core.net.weft.json_extractor.extract_json`), который проверяет `Content-Type`
(`415`), размер тела (`413`), корректность UTF-8 (`400`), синтаксис JSON (`400`)
и `JsonDeserialize<T>` / уточнения (`422`):

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_bad_request, resp_json};

async fn handle_create_user(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    let body = req.body_bytes();
    if body.len() > 64 * 1024 {
        return Result.Ok(resp_bad_request());
    }
    let doc = json.decode_bytes(body)
        .map_err(|e| WeftError.BadRequest(f"{e}"))?;
    let payload = CreateUserRequest.from_json(&doc)
        .map_err(|msg| WeftError.BadRequest(msg))?;
    let user = create_user(&payload)
        .map_err(|msg| WeftError.Internal(msg))?;
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
```

При использовании типизированного экстрактора Weft реализуйте
`JsonDeserialize<T>` для типа полезной нагрузки и вызовите
`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`
— любая ошибка `JsonExtractError` преобразуется напрямую в HTTP-ответ через
`.into_response()`.

:::note{title="Конструкторы ответов и вспомогательные функции для заголовков"}

`core.net.http.Response` скрывает приватные поля за методами доступа
(`status_code()`, `http_version()`, `headers()`, `body_bytes()`, `body_text()`,
`into_body()`) и предоставляет цепочечные строители:
`Response.new(StatusCode.ok())`, `.status(code)`, `.header(name, value)`,
`.with_headers(headers)` и `.body(bytes)`.

Именованные конструкторы `StatusCode`: `ok()`, `created()`, `no_content()`,
`bad_request()`, `unauthorized()`, `forbidden()`, `not_found()` и
`internal_server_error()`; произвольные коды задаются через
`StatusCode.new(code)`.

Для лаконичного построения ответов `core.net.weft.response_ext` экспортирует
свободные функции: `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
`resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`,
`resp_with_body_text` и `resp_with_body_bytes`. `resp_json(body: Text)` задаёт
`content-type: application/json` и `content-length` для уже сериализованной
строки JSON (например, из `json.stringify(&value)` или литерала
`json#"""..."""`).

:::

### Чтение заголовков {#header-reading}

`Headers.get(&self, name: &Text)` выполняет регистронезависимый поиск и
принимает `&Text`. Используйте `req.header(&name)` или `req.headers.get(&name)`:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.handler.{WeftRequest};

fn extract_bearer_token(req: &WeftRequest) -> Result<Text, Response> {
    let _ua = req.headers.get(&"user-agent").unwrap_or(&"unknown");
    let raw = match req.headers.get(&"authorization") {
        Maybe.Some(h) => h,
        Maybe.None => return Result.Err(Response.new(StatusCode.unauthorized())),
    };
    match raw.strip_prefix(&"Bearer ") {
        Maybe.Some(token) => Result.Ok(token),
        Maybe.None => Result.Err(Response.new(StatusCode.unauthorized())),
    }
}
```

## Корректное завершение работы {#graceful-shutdown}

На Linux и macOS сервер может ожидать `SIGINT` или `SIGTERM`, пока работает его
цикл приёма соединений. Выбирайте эти два сигнала явно, если `SIGHUP` должен
по-прежнему означать «перезагрузить конфигурацию»:

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Запускайте `server_stop_signal()` параллельно с циклом приёма соединений. Для
`Server<H>` из Weft вызовите `server.begin_drain()`, чтобы прекратить приём
новых подключений и проставлять `Connection: close` на keep-alive соединениях,
либо `server.shutdown()`, чтобы выполнить опустошение и отменить общий
`CancellationToken`. Для пользовательских циклов TCP сочетайте
`core.net.shutdown.GracefulShutdown` (`shutdown.initiate()`, защитники
`shutdown.track()` для каждого соединения и
`shutdown.wait_drained(timeout).await`) с футурой сигнала. См.
[справочник по подписке на сигналы](../stdlib/signal.md).

## Обратное давление {#backpressure}

В Weft `ListenerConfig` обеспечивает как глобальное ограничение параллелизма
(`with_max_connections`, по умолчанию `10_000`), так и лимит на один IP-адрес
клиента (`with_per_ip_max`, по умолчанию `100`), тогда как
`ConcurrencyLimitLayer` (`core.net.weft.backpressure`) ограничивает число
одновременно выполняемых вызовов обработчиков со сбросом нагрузки по принципу
быстрого отказа `503 Service Unavailable`.

В пользовательском асинхронном цикле приёма используйте
`core.async.semaphore.AsyncSemaphore` (асинхронный аналог блокирующего поток
`core.sync.semaphore.Semaphore`). `AsyncSemaphore.acquire().await` возвращает
`Result<SemaphorePermit, SemaphoreError>`:

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.net.tcp.{TcpListener};

async fn bounded_accept(listener: &TcpListener) -> Result<(), Text> {
    let sem = AsyncSemaphore.new(1_000);

    nursery {
        loop {
            let (stream, peer) = listener.accept_async().await.map_err(|e| f"{e}")?;
            let permit = sem.acquire().await.map_err(|e| f"{e}")?;
            spawn {
                let _permit = permit;
                let _ = handle_raw_connection(stream, peer).await;
            };
        }
    }
    Result.Ok(())
}
```

При 1 000 разрешениях соединение 1 001 будет ждать в очереди TCP listen
backlog, пока активная задача не завершится и не освободит свой
`SemaphorePermit`.

## Промежуточные обработчики (Middleware) {#middleware}

Weft выражает промежуточные обработчики как композируемые преобразователи
`Layer<Inner>`, связываемые в цепочку с помощью `ServiceBuilder`
(`core.net.weft.service`). Каждый `Layer` оборачивает внутренний `Handler` и
возвращает новый `Handler`:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};

type BearerAuthLayer is {};

public type BearerAuthHandler<H> is {
    inner: H,
};

implement<H: Handler<Error = WeftError>> Layer<H> for BearerAuthLayer {
    type Wrapped = BearerAuthHandler<H>;

    fn wrap(&self, inner: H) -> BearerAuthHandler<H> {
        BearerAuthHandler { inner: inner }
    }
}

implement<H: Handler<Error = WeftError>> Handler for BearerAuthHandler<H> {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        match req.headers.get(&"authorization") {
            Maybe.Some(h) if validate_token(h) => self.inner.handle(req).await,
            _ => Result.Ok(Response.new(StatusCode.unauthorized())),
        }
    }
}

async fn serve_with_middleware(router: Router) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let app = ServiceBuilder.new(router)
        .layer(&BearerAuthLayer {})
        .layer(&TimeoutLayer.secs(30))
        .layer(&ConcurrencyLimitLayer.new(1_000))
        .layer(&RateLimitLayer.new(5_000, 500))
        .layer(&TracingLayer.named("users-api"))
        .layer(&metrics_layer)
        .build();

    WeftApp.new(app).bind("0.0.0.0:8080")?.serve().await
}
```

Для цепочек промежуточных обработчиков в стиле продолжений (continuation-style)
`core.net.weft.handler` также определяет протокол `Middleware`
(`async fn call(&self, req: WeftRequest, next: Next) -> Response`) и аффинное
продолжение `Next` (`Next.new(...)`, `Next.from_handler(handler)`,
`next.call(req).await`). При журналировании ответов внутри пользовательского
middleware считывайте код состояния через `resp.status_code().code()`.

## TLS {#tls}

Настраивайте серверный TLS с помощью `TlsConfig.server()` (`core.net.tls`),
загружая PEM-учётные данные через `core.io.file.read_to_string_async` (или
синхронные `core.io.file.read_to_string` / `core.io.fs.read_to_string`) и
разбирая их функциями `Certificate.from_pem` и `PrivateKey.from_pem`:

```verum
mount core.io.file.{read_to_string_async};
mount core.net.tls.{TlsAcceptor, TlsConfig, TlsVersion};
mount core.security.x509.credential.{Certificate, PrivateKey};

async fn build_tls_acceptor() -> Result<(TlsConfig, TlsAcceptor), Text> {
    let cert_pem = read_to_string_async(&"/etc/tls/cert.pem").await.map_err(|e| f"{e}")?;
    let key_pem  = read_to_string_async(&"/etc/tls/key.pem").await.map_err(|e| f"{e}")?;

    let cert = Certificate.from_pem(&cert_pem).map_err(|e| f"{e}")?;
    let key  = PrivateKey.from_pem(&key_pem).map_err(|e| f"{e}")?;

    let tls_config = TlsConfig.server()
        .with_identity(cert, key)
        .with_min_version(TlsVersion.Tls12)
        .with_alpn(["h2", "http/1.1"]);

    let acceptor = TlsAcceptor.from_config(tls_config.clone());
    Result.Ok((tls_config, acceptor))
}
```

Передайте `tls_config` напрямую в `server.serve_tls(tls_config).await?` из Weft,
чтобы обслуживать HTTPS через стандартный слушатель Weft, либо вызовите
`acceptor.accept(stream).await?` в собственном цикле приёма соединений для
получения `TlsStream`.

## Тесты {#tests}

Конструируйте значения `WeftRequest` напрямую в тестах, внедряйте
тестовые контексты с помощью `provide` и проверяйте ответы через их публичные
методы доступа (`status_code().code()` и `body_bytes()`):

```verum
mount core.collections.list.{List};
mount core.context.standard.{Database, Logger};
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = WeftRequest.new(Method.Get, "/health", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 200);
        assert_eq(resp.body_bytes(), "OK\n".as_bytes());
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = WeftRequest.new(Method.Get, "/users/999", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 404);
    }
}
```

## Чеклист для продакшена {#production-checklist}

| Аспект | Что нужно сделать |
| --- | --- |
| **Обратное давление** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, либо `AsyncSemaphore.new(max)` в пользовательских циклах. |
| **Лимиты чтения** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)` или явные проверки `req.body_bytes().len()`. |
| **Таймауты** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer` и `core.async.timeout(...)` вокруг обращений к внешним службам. |
| **Корректное завершение** | Перехват `Signal.Int` / `Signal.Term` → `server.shutdown()` (или `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` или `TlsAcceptor.from_config(...)`. |
| **Метрики** | Оберните маршрутизатор в `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`) или записывайте пользовательские `Metrics.histogram(...)` / `Metrics.increment(...)`. |
| **Трассировка и логирование** | `TracingLayer.named("...")` для распространения W3C `traceparent` и `Logger.info(f"...")` для структурированных журналов. |
| **Аутентификация** | Пользовательский `Layer<H>` или `SpiffeAuthLayer` перед маршрутизацией. |
| **Ограничение частоты** | `RateLimitLayer` (`core.net.weft.backpressure`) или `KeyedRateLimiter` в [cookbook/resilience](/ru/docs/cookbook/resilience). |

## Смотрите также {#see-also}

- **[`stdlib/net`](/ru/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/ru/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` и встроенные слои.
- **[HTTP/3-сервер](/ru/docs/cookbook/h3-server)** — обслуживание приложений Weft поверх QUIC и HTTP/3.
- **[Nursery](/ru/docs/cookbook/nursery)** — структурированное завершение работы.
- **[Отказоустойчивость](/ru/docs/cookbook/resilience)** — повторы, автоматический выключатель, ограничитель частоты по ключу.
- **[TCP](/ru/docs/cookbook/tcp)** — нижележащий уровень сокетов.
- **[Тегированные литералы](/ru/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[HTTP-клиент](/ru/docs/cookbook/http-client)** — клиентская сторона.
- **[tutorials/http-service](/ru/docs/tutorials/http-service)** — пошаговое создание реального сервиса.
