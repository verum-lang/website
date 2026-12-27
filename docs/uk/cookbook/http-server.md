---
title: HTTP-сервер
description: Побудова типізованого HTTP-сервера з маршрутизацією Weft, впровадженням залежностей через контексти, витягом JSON, коректним завершенням роботи, зворотним тиском, проміжними обробниками та TLS.
locale: "uk"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/uk/docs/cookbook/http-server"
---

# HTTP-сервер {#http-server}

Побудуйте типізований HTTP-сервер на базі Weft (`core.net.weft`): маршрутизація на
префіксному дереві (radix-tree), залежності, що впроваджуються через контексти,
витяг та формування JSON-відповідей, коректне завершення роботи (graceful shutdown),
зворотний тиск (backpressure), композиційні шари проміжних обробників (middleware)
та термінація TLS. Дивіться [`stdlib/net`](/uk/docs/stdlib/net) і
[`core.net.weft`](/uk/docs/stdlib/net/weft/overview).

:::caution{title="Покриття бекендів"}

Спільний атомарний прапорець вичерпання (drain flag) покритий перевірками інтерпретатора
та нативного отримувача. Це не підтверджує всього життєвого циклу сервера. Обробка
запитів, тайм-аути, скасування та очищення ресурсів потребують перевірки через
вибраний бекенд; нативне очищення охоронців (guards) лишається неповним. Дивіться
[Listener](/uk/docs/stdlib/net/weft/listener) і
[покриття асинхронного бекенду](/uk/docs/stdlib/async).

:::

## Швидкий старт {#quick-start}

Протестуйте чисту функцію HTTP-обробника безпосередньо через `core.net.http.{Request, Response, StatusCode}`
без прив'язки живого TCP-порту:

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

## Мінімальний робочий приклад {#minimum-working-example}

`Router` і `WeftApp` із Weft беруть на себе цикл обробки з'єднань HTTP/1.1,
розбір запитів, дедлайни заголовків і тіла, а також обмеження паралелізму.
Обробники реалізують протокол `Handler` (або обгортають замикання за допомогою
`ClosureHandler.new`), приймають `WeftRequest` і повертають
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

Коли замість `WeftApp` потрібен власний цикл приймання сирих TCP-з'єднань,
зверніть увагу, що `TcpListener.bind` є **синхронним**
(`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`),
тоді як `listener.accept_async().await` є асинхронним:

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

`nursery` обгортає цикл приймання так, щоб кожне породжене завдання з'єднання
завершилося перед поверненням із `raw_accept_loop`. Дивіться
[cookbook/nursery](/uk/docs/cookbook/nursery).

## Маршрутизація {#routing}

Використовуйте `core.net.weft.router.Router` для статичних шляхів, типізованих
параметрів шляху (`:id`), завершальних символів узагальнення (`*rest`),
вкладених підмаршрутизаторів (`.nest`) і резервних обробників (`.fallback`).
`WeftRequest` надає публічні поля (`method`, `path`, `raw_query`, `headers`,
`body`, `path_params`, `peer_addr`) та методи доступу (`path_param`,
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

Під час використання `Router.get("/users/:id", handler)` маршрутизатор автоматично
заповнює `req.path_params`, тож обробники можуть зчитати розібране ціле число
безпосередньо через `req.path_param_int(&"id")` або
`core.net.weft.handler.path_int(&mut req, &"id")`.

## JSON-відповіді з тегованими літералами {#json-responses-with-tagged-literals}

Стандартний контекст `Database` надає мінімальний SQL-інтерфейс (`query`,
`execute`, `begin`, `commit`, `rollback`, `is_connected`). `Database.query`
повертає `Result<QueryResult, Text>`, рядки якого містяться в `result.rows`:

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

`json#"""..."""` інтерполює `${...}` із безпечним щодо ін'єкцій підставленням —
валідатор JSON розрізняє позиції значень і позиції ключів. Дивіться
[language/tagged-literals](/uk/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Розбір запиту {#request-parsing}

### Параметри запиту (query parameters) {#query-parameters}

`WeftRequest.query_param(&name)` повертає `Maybe<Text>` із застосованим
percent-декодуванням. Оскільки `Text.parse_int()` повертає `Result<Int, ParseError>`,
перетворюйте його на `Maybe<Int>` за допомогою `.ok()` усередині `.and_then(...)`:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### Тіло JSON {#json-body}

`WeftRequest` зберігає своє буферизоване тіло безпосередньо (`req.body_bytes()` /
`req.body_text()`). Ви можете або розібрати сирі байти у `JsonValue` за допомогою
`core.encoding.json.decode_bytes` після перевірки обмеження розміру, або
скористатися п'ятиетапним екстрактором `Json<T>` із Weft
(`core.net.weft.json_extractor.extract_json`), який перевіряє `Content-Type`
(`415`), розмір тіла (`413`), коректність UTF-8 (`400`), синтаксис JSON (`400`)
та `JsonDeserialize<T>` / уточнення (`422`):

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

Якщо ви використовуєте типізований екстрактор Weft, реалізуйте
`JsonDeserialize<T>` для типу корисного навантаження й викличте
`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`
— будь-яка помилка `JsonExtractError` перетворюється безпосередньо на
HTTP-відповідь через `.into_response()`.

:::note{title="Конструктори відповідей і допоміжні функції заголовків"}

`core.net.http.Response` приховує приватні поля за методами доступу
(`status_code()`, `http_version()`, `headers()`, `body_bytes()`, `body_text()`,
`into_body()`) і надає ланцюжкові методи побудови: `Response.new(StatusCode.ok())`,
`.status(code)`, `.header(name, value)`, `.with_headers(headers)` та
`.body(bytes)`.

Іменовані конструктори `StatusCode`: `ok()`, `created()`, `no_content()`,
`bad_request()`, `unauthorized()`, `forbidden()`, `not_found()` і
`internal_server_error()`; довільні коди створюються через `StatusCode.new(code)`.

Для лаконічних відповідей модуль `core.net.weft.response_ext` експортує
вільні функції: `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
`resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`,
`resp_with_body_text` та `resp_with_body_bytes`. `resp_json(body: Text)`
встановлює `content-type: application/json` і `content-length` для вже
серіалізованого JSON-рядка (наприклад, із `json.stringify(&value)` або
літерала `json#"""..."""`).

:::

### Читання заголовків {#header-reading}

`Headers.get(&self, name: &Text)` виконує пошук без урахування регістру й приймає
`&Text`. Використовуйте `req.header(&name)` або `req.headers.get(&name)`:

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

## Коректне завершення роботи {#graceful-shutdown}

У Linux і macOS сервер може очікувати на `SIGINT` або `SIGTERM`, поки працює
його цикл приймання з'єднань. Вказуйте ці два сигнали явно, якщо `SIGHUP` має
й надалі означати «перезавантажити конфігурацію»:

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Запускайте `server_stop_signal()` паралельно з циклом приймання з'єднань. Для
`Server<H>` у Weft викличте `server.begin_drain()`, щоб припинити приймання
нових з'єднань і виставляти `Connection: close` на keep-alive з'єднаннях, або
`server.shutdown()`, щоб вичерпати активні запити та скасувати спільний
`CancellationToken`. Для власних TCP-циклів поєднуйте
`core.net.shutdown.GracefulShutdown` (`shutdown.initiate()`, охоронці окремих
з'єднань `shutdown.track()` і `shutdown.wait_drained(timeout).await`) із
футурою сигналу. Дивіться [довідник із підписки на сигнали](../stdlib/signal.md).

## Зворотний тиск {#backpressure}

У Weft `ListenerConfig` забезпечує як глобальний ліміт паралелізму
(`with_max_connections`, за замовчуванням `10_000`), так і обмеження на одну
IP-адресу вузла (`with_per_ip_max`, за замовчуванням `100`), тоді як
`ConcurrencyLimitLayer` (`core.net.weft.backpressure`) обмежує кількість
одночасних викликів обробника зі швидким відхиленням `503 Service Unavailable`.

У власному асинхронному циклі приймання використовуйте
`core.async.semaphore.AsyncSemaphore` (асинхронний аналог блокувального
`core.sync.semaphore.Semaphore`). `AsyncSemaphore.acquire().await` повертає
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

З 1 000 дозволами (permits) з'єднання №1 001 чекатиме в черзі TCP `listen`
(backlog), доки одне з активних завдань не завершиться й не звільнить свій
`SemaphorePermit`.

## Проміжні обробники (Middleware) {#middleware}

Weft подає проміжні обробники як композиційні перетворювачі `Layer<Inner>`,
об'єднані в ланцюжок через `ServiceBuilder` (`core.net.weft.service`). Кожен
`Layer` обгортає внутрішній `Handler` і повертає новий `Handler`:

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

Для ланцюжків проміжних обробників у стилі продовжень (continuation-style)
`core.net.weft.handler` також визначає протокол `Middleware`
(`async fn call(&self, req: WeftRequest, next: Next) -> Response`) та афінне
продовження `Next` (`Next.new(...)`, `Next.from_handler(handler)`,
`next.call(req).await`). Коли логуєте відповіді всередині власного
проміжного обробника, зчитуйте код стану через `resp.status_code().code()`.

## TLS {#tls}

Налаштуйте серверний TLS за допомогою `TlsConfig.server()` (`core.net.tls`),
завантаживши PEM-облікові дані через `core.io.file.read_to_string_async` (або
синхронний `core.io.file.read_to_string` / `core.io.fs.read_to_string`) і
розібравши їх за допомогою `Certificate.from_pem` та `PrivateKey.from_pem`:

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

Передайте `tls_config` безпосередньо в `server.serve_tls(tls_config).await?`
у Weft, щоб обслуговувати HTTPS через стандартний слухач Weft, або викличте
`acceptor.accept(stream).await?` у власному циклі приймання, щоб отримати
`TlsStream`.

## Тести {#tests}

Створюйте значення `WeftRequest` безпосередньо в тестах, впроваджуйте імітовані
(mock) контексти за допомогою `provide` та перевіряйте відповіді через їхні
публічні методи доступу (`status_code().code()` і `body_bytes()`):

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

## Контрольний список для продакшену {#production-checklist}

| Аспект | Що зробити |
| --- | --- |
| **Зворотний тиск** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, або `AsyncSemaphore.new(max)` у власних циклах. |
| **Ліміти читання** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)`, або явні перевірки `req.body_bytes().len()`. |
| **Тайм-аути** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer` та `core.async.timeout(...)` навколо зовнішнього вводу-виводу. |
| **Коректне завершення** | Перехоплювати `Signal.Int` / `Signal.Term` → `server.shutdown()` (або `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` або `TlsAcceptor.from_config(...)`. |
| **Метрики** | Обгорнути маршрутизатор у `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`) або записувати власні `Metrics.histogram(...)` / `Metrics.increment(...)`. |
| **Трасування і логування** | `TracingLayer.named("...")` для поширення W3C `traceparent` і `Logger.info(f"...")` для структурованих логів. |
| **Автентифікація** | Власний `Layer<H>` або `SpiffeAuthLayer` перед маршрутизацією. |
| **Обмеження частоти** | `RateLimitLayer` (`core.net.weft.backpressure`) або `KeyedRateLimiter` у [cookbook/resilience](/uk/docs/cookbook/resilience). |

## Дивіться також {#see-also}

- **[`stdlib/net`](/uk/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/uk/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` і вбудовані шари.
- **[HTTP/3-сервер](/uk/docs/cookbook/h3-server)** — обслуговування застосунків Weft поверх QUIC та HTTP/3.
- **[Nursery](/uk/docs/cookbook/nursery)** — структуроване завершення роботи.
- **[Стійкість](/uk/docs/cookbook/resilience)** — повторні спроби, автоматичний вимикач, лімітер частоти за ключем.
- **[TCP](/uk/docs/cookbook/tcp)** — нижчий сокетний рівень.
- **[Теговані літерали](/uk/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[HTTP-клієнт](/uk/docs/cookbook/http-client)** — клієнтська частина.
- **[tutorials/http-service](/uk/docs/tutorials/http-service)** — покрокове створення реального сервісу.
