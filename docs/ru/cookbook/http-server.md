---
title: HTTP-сервер
description: Минимальный типизированный HTTP-сервер — маршрутизация, внедрение зависимостей через контекст, корректное завершение работы, промежуточные обработчики (middleware), TLS.
locale: "ru"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/ru/docs/cookbook/http-server"
---

# HTTP-сервер {#http-server}

Компактный, но полноценный HTTP-сервер: типизированные маршруты, зависимости,
внедряемые через систему контекстов, корректное завершение работы, JSON-ответы, а также
точки расширения для промежуточных обработчиков (middleware) и TLS. Построен поверх [`stdlib/net`](/ru/docs/stdlib/net).

:::caution{title="Покрытие бэкендов"}

Общий атомарный флаг опустошения (drain) покрыт проверками получателей в
интерпретаторе и нативном коде. Это не доказывает работоспособность всего жизненного цикла сервера.
Обработка запросов, таймауты, отмена и освобождение ресурсов требуют проверки на
выбранном бэкенде; очистка защитных объектов (guards) в нативном коде остаётся неполной. Смотрите
[Listener](/ru/docs/stdlib/net/weft/listener) и
[покрытие асинхронных бэкендов](/ru/docs/stdlib/async).

:::


## Минимальный рабочий пример {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // Конструктор для 500 — `internal_server_error`; построитель тела —
    // `.body(..)`, а не `.with_body(..)`.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

Конструкция `nursery` оборачивает цикл приёма соединений так, чтобы каждый запущенный обработчик
завершился до возврата из `serve`. Смотрите
[cookbook/nursery](/ru/docs/cookbook/nursery).

## Маршрутизация {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Статические маршруты. Построители ответов — СВОБОДНЫЕ ФУНКЦИИ в
        // `core/net/weft/response_ext.vr`, а не методы на `Response`.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Динамические маршруты
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

Для чего-либо сложнее базовой маршрутизации используйте библиотеку маршрутизации (например,
пакет `http_router`), поддерживающую параметры пути, промежуточные обработчики и
маршруты на регулярных выражениях.

## JSON-ответы с тегированными литералами {#json-responses-with-tagged-literals}

`find_user` — ваша собственная вспомогательная функция: контекст `Database`
намеренно минималистичен (`query`, `execute`, `begin`, `commit`,
`rollback`, `is_connected`), а предметные запросы строятся поверх него:

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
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

`json#"""..."""` выполняет интерполяцию `${…}` с безопасной от инъекций подстановкой —
валидатор JSON различает позицию значения и позицию ключа.
Смотрите [language/tagged-literals](/ru/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Разбор запроса {#request-parsing}

### Параметры строки запроса (query) {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### Тело JSON {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Серверный запрос хранит тело в ПОЛЕ; методов `read_body()` и
    // `read_body_limited(n)` не существует — проверяйте длину
    // самостоятельно.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` принимает ТЕКСТ; для байтов используется `json.decode_bytes`.
    // Обе возвращают `JsonValue` — одношагового типизированного декодирования на
    // этом пути нет, как нет и одношагового типизированного кодирования на
    // стороне ответа, поэтому считывайте нужные поля из значения вручную.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // ваша вспомогательная функция
    let user = create_user(&payload)?;      // ваша вспомогательная функция поверх Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Четыре имени на этой странице не существовали, а связанное с JSON меняет ваш код"}
Исправлено, каждое имя проверено по `core/`:

* **`Response.json(value)` не существует, и ничто не сериализует запись
  автоматически.** `resp_json(body: Text)` принимает уже готовый **текст**
  JSON — функция лишь устанавливает тип содержимого и больше ничего не делает. Создайте
  `JsonValue` и вызовите `json.stringify` (`core/encoding/json.vr`); на пути ответа
  нет автоматической сериализации через `@derive(Serialize)`. Это
  исправление сильнее всего влияет на то, как пишется код.
* `Response.with_body(..)` не является методом. Построители — это свободные
  функции: `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
  `resp_not_found`, `resp_bad_request`, `resp_internal_error`,
  `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` не существует нигде. Пишите `Result.Ok(..)`.
* `req.read_body_limited(n)` не существует; прочитайте тело и проверьте его
  длину самостоятельно.

В примерах используются следующие имена API:

* **`req.uri` не существует.** Серверный обработчик получает
  `WeftRequest`, поля которого: `method`, `path`, `raw_query`,
  `headers`, `body`, `path_params`, `peer_addr`. Поэтому вместо `req.uri.path()` пишется
  `req.path`, а вместо `req.uri.query_param(..)` — `req.query_param(&..)`,
  метод на самом запросе.
* **`req.read_body()` также не существует.** Тело хранится в поле;
  его читают методы `req.body_bytes()` и `req.body_text()`.
* **`StatusCode.internal_error()` называется `internal_server_error()`.** Именованные
  конструкторы: `ok`, `created`, `no_content`, `bad_request`,
  `unauthorized`, `forbidden`, `not_found`, `internal_server_error`.
* **Построители `Response` — это `.header(name, value)` и `.body(bytes)`**
  — префикс `with_` относится к свободным функциям `resp_with_*`,
  которые принимают ответ первым аргументом.

`StatusCode.ok()`, `Method.Get`, `json.parse` и `@derive(Deserialize)`
ДЕЙСТВИТЕЛЬНО существуют и не изменились.
:::

:::danger{title="ВТОРОЙ заголовок в ответе не выживает на Уровне 0"}
Проверено, и граница точная — первый заголовок работает:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // работает
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Разыменование нулевого указателя: op=opcode 0x63 в Headers.set (pc=24)
```

`Headers.set` удаляет любую существующую запись через `self.entries.retain(…)`
перед добавлением новой, а `List.retain` на НЕПУСТОМ списке падает на этом
опкоде — двенадцатистрочная пользовательская запись с полем `List` воспроизводит ошибку
без участия типов стандартной библиотеки. На пустом списке тело цикла
никогда не выполняется, поэтому первый заголовок добавляется успешно.

Это затрагивает и свободные функции-построители: `resp_with_header`,
`resp_with_body_text` и `resp_with_body_bytes` все обращаются к `set`, а
функции для тела ещё и записывают `content-length`, то есть сами по себе выполняют
вторую запись. `Headers.append` (который только добавляет в конец) работает, как и
чтение через `headers.get` / `get_all`.

Сам метод `Response.header` исправлен: раньше он вызывал несуществующий `Headers.insert`
и паниковал со списком кандидатов для карт.
:::

Тип-уточнение на `name` выполняет проверку во время десериализации — тела
с пустым или слишком длинным именем отклоняются ещё до попадания в
обработчик.

### Чтение заголовков {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Корректное завершение работы (graceful shutdown) {#graceful-shutdown}

В Linux и macOS сервер может ожидать сигналы SIGINT или SIGTERM, пока работает цикл приёма соединений. Выбирайте эти два сигнала явно, если SIGHUP должен по-прежнему означать «перезагрузить конфигурацию».

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Запустите `server_stop_signal()` параллельно с циклом приёма соединений. При получении `Ok(signal)` вызовите `shutdown.initiate()` на контроллере `GracefulShutdown` сервера и прекратите принимать новые соединения. Обработайте `Err(error)` как сбой мониторинга сигналов. Удерживайте защитный объект `shutdown.track()` каждого соединения, пока не завершится его обработчик, а затем перед возвратом дождитесь `shutdown.wait_drained(timeout)`. Смотрите [справочник по подписке на сигналы](../stdlib/signal.md).

## Обратное давление (backpressure) {#backpressure}

Ограничьте число одновременных соединений с помощью `Semaphore`:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // блокируется, когда лимит исчерпан
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

При 1000 слотах 1001-й запрос ждёт в очереди TCP `SYN` backlog, пока
семафор не освободит разрешение.

## Промежуточные обработчики (middleware) {#middleware}

Простой паттерн цепочки промежуточных обработчиков:

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

Соберите цепочку, свернув список промежуточных обработчиков вокруг базового обработчика:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum использует `List<T>` (а не `Vec<T>` из Rust) и конструирует списки через
`List.from([...])` или литералы `[a, b, c]` — никогда через макрос `vec!`.

## TLS {#tls}

Не существует ни `TlsListener`, ни `TlsConfig.new()`. На серверной стороне используются
`TlsConfig.server()` для конфигурации и `TlsAcceptor` для сокета,
а учётные данные передаются в виде разобранных значений, а не путей к файлам:

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols` не существуют;
настоящие имена — `with_identity` и `with_alpn`, а конфигурация также
содержит `with_min_version` / `with_max_version` / `with_verify_mode`.

Остальная часть цикла идентична — `acceptor.accept(stream)` возвращает
`TlsStream`, который реализует тот же интерфейс чтения/записи.

## Тесты {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## Чек-лист для продакшена {#production-checklist}

| Аспект                 | Что сделать                                      |
|------------------------|--------------------------------------------------|
| **Обратное давление**  | `Semaphore.new(max_connections)`.                |
| **Лимиты чтения**      | Проверяйте `req.body_bytes().len()` в обработчике — `read_body_limited` не существует. |
| **Таймауты**           | `timeout(30.secs(), req.parse())` вокруг ввода-вывода. |
| **Корректное завершение**| SIGINT → прекратить приём → опустошить nursery.|
| **TLS**                | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**               | Промежуточный обработчик, задающий заголовки `Access-Control-*`. |
| **Метрики**            | Оберните каждый обработчик; отправляйте `Metrics.observe(...)`. |
| **Логирование**        | Структурированное — `Logger.info(f"...")` с идентификатором запроса.|
| **Аутентификация**     | Промежуточный обработчик — проверяйте до маршрутизации. |
| **Ограничение частоты**| `RateLimiter` в [cookbook/resilience](/ru/docs/cookbook/resilience).|

## Смотрите также {#see-also}

- **[`stdlib/net`](/ru/docs/stdlib/net)** — `Request`, `Response`,
  `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/ru/docs/cookbook/nursery)** — структурированное завершение работы.
- **[Отказоустойчивость](/ru/docs/cookbook/resilience)** — повторные попытки, автоматический
  выключатель (circuit breaker), ограничитель частоты запросов.
- **[TCP](/ru/docs/cookbook/tcp)** — нижележащий сокетный уровень.
- **[Тегированные литералы](/ru/docs/language/tagged-literals)** — `json#`,
  `url#`, `d#`.
- **[HTTP-клиент](/ru/docs/cookbook/http-client)** — клиентская сторона.
- **[tutorials/http-service](/ru/docs/tutorials/http-service)** —
  пошаговая разработка реального сервиса.
