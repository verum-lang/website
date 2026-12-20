---
title: HTTP-сервер
description: Мінімальний типізований HTTP-сервер — маршрутизація, впровадження залежностей через контексти, коректне завершення роботи, проміжні обробники (middleware), TLS.
locale: "uk"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/uk/docs/cookbook/http-server"
---

# HTTP-сервер {#http-server}

Компактний, але реальний HTTP-сервер: типізовані маршрути, залежності, що
впроваджуються через контексти, коректне завершення роботи, JSON-відповіді та точки розширення для
проміжних обробників і TLS. Створюйте поверх [`stdlib/net`](/uk/docs/stdlib/net).

:::caution{title="Покриття бекендів"}

Спільний атомарний прапорець вичерпання (drain flag) покритий перевірками інтерпретатора та нативного отримувача.
Це не підтверджує всього життєвого циклу сервера. Обробка запитів,
тайм-аути, скасування та очищення ресурсів потребують перевірки через вибраний
бекенд; нативне очищення охоронців (guards) лишається неповним. Дивіться
[Listener](/uk/docs/stdlib/net/weft/listener) і
[покриття асинхронного бекенду](/uk/docs/stdlib/async).

:::


## Мінімальний робочий приклад {#minimum-working-example}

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
    // Конструктор для 500 — `internal_server_error`; конструктор тіла —
    // `.body(..)`, а не `.with_body(..)`.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

`nursery` обгортає цикл приймання з'єднань, щоб кожен породжений обробник
завершив роботу перед тим, як `serve` повернеться. Дивіться
[cookbook/nursery](/uk/docs/cookbook/nursery).

## Маршрутизація {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Статичні маршрути. Конструктори відповідей — це ВІЛЬНІ ФУНКЦІЇ в
        // `core/net/weft/response_ext.vr`, а не методи на `Response`.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Динамічні маршрути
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

Для всього складнішого за тривіальну маршрутизацію використовуйте бібліотеку маршрутизатора (наприклад,
`cog` `http_router`), що підтримує параметри шляху, проміжні обробники та
маршрути з регулярними виразами.

## JSON-відповіді з тегованими літералами {#json-responses-with-tagged-literals}

`find_user` — це ваша власна допоміжна функція: контекст `Database`
навмисно вузький (`query`, `execute`, `begin`, `commit`,
`rollback`, `is_connected`), а доменні запити живуть над ним:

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

`json#"""..."""` інтерполює `${…}` із безпечним щодо ін'єкцій підставленням —
валідатор JSON розрізняє позицію значення і позицію ключа.
Дивіться
[language/tagged-literals](/uk/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Розбір запитів {#request-parsing}

### Параметри запиту {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### Тіло JSON {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Серверний запит несе своє тіло як ПОЛЕ; методів
    // `read_body()` і `read_body_limited(n)` немає — перевіряйте довжину
    // самостійно.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` приймає TEXT; точка входу для байтів — `json.decode_bytes`.
    // Обидва повертають `JsonValue` — одноразового типізованого декодування на
    // цьому шляху немає, так само як немає одноразового типізованого кодування на
    // боці відповіді, тому зчитуйте потрібні поля зі значення.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // ваша допоміжна функція
    let user = create_user(&payload)?;      // ваша допоміжна функція над Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Чотири назви на цій сторінці не були справжніми, і та, що стосується JSON, змінює ваш код"}
Виправлено, кожну перевірено за `core/`:

* **`Response.json(value)` не існує, і ніщо не серіалізує
  запис за вас.** `resp_json(body: Text)` приймає вже побудований JSON-**текст** —
  установлює `content-type` і більше нічого. Створіть
  `JsonValue` і викличте `json.stringify` (`core/encoding/json.vr`); двостороннього
  перетворення `@derive(Serialize)` на шляху відповіді немає. Саме це
  виправлення найімовірніше змінить ваш код.
* `Response.with_body(..)` — не метод. Конструктори є вільними
  функціями: `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
  `resp_not_found`, `resp_bad_request`, `resp_internal_error`,
  `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` не існує ніде. Пишіть `Result.Ok(..)`.
* `req.read_body_limited(n)` не існує; прочитайте тіло та перевірте його
  довжину самостійно.

У прикладах використовуються такі варіанти написання API:

* **`req.uri` не існує.** Серверний обробник отримує
  `WeftRequest`, полями якого є `method`, `path`, `raw_query`,
  `headers`, `body`, `path_params`, `peer_addr`. Отже, `req.uri.path()` — це
  `req.path`, а `req.uri.query_param(..)` — `req.query_param(&..)`,
  метод самого запиту.
* **`req.read_body()` також не існує.** Тіло — це поле;
  `req.body_bytes()` і `req.body_text()` читають його.
* **`StatusCode.internal_error()` — це `internal_server_error()`.** Іменовані
  конструктори: `ok`, `created`, `no_content`, `bad_request`,
  `unauthorized`, `forbidden`, `not_found`, `internal_server_error`.
* **Конструктори `Response` — це `.header(name, value)` і `.body(bytes)`**
  — префікс `with_` належить вільним функціям `resp_with_*`,
  які приймають відповідь першим аргументом.

`StatusCode.ok()`, `Method.Get`, `json.parse` і `@derive(Deserialize)`
СПРАВДІ існують і не змінилися.
:::

:::danger{title="ДРУГИЙ заголовок у відповіді не виживає на Рівні 0"}
Перевірено, і межа точна — перший заголовок працює:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // добре
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Розіменування нульового вказівника: op=opcode 0x63 у Headers.set (pc=24)
```

`Headers.set` видаляє будь-який наявний запис через `self.entries.retain(…)`
перед додаванням, а `List.retain` на НЕПОРОЖНЬОМУ списку завершується аварією на цьому
опкоді — дванадцятирядковий користувацький запис із полем `List` відтворює це
без жодного типу стандартної бібліотеки. На порожньому списку тіло циклу
взагалі не виконується, тому перший заголовок проходить.

Це тягне за собою і вільні конструктори: `resp_with_header`,
`resp_with_body_text` і `resp_with_body_bytes` усі доходять до `set`, а
функції для тіла ще й записують `content-length`, тож самі по собі є другим записом.
`Headers.append` (який лише додає в кінець) працює, так само як і
читання через `headers.get` / `get_all`.

Сам `Response.header` виправлено: раніше він викликав `Headers.insert`,
якого не існує, і панікував зі списком кандидатів із мап.
:::

Тип-уточнення на `name` виконує перевірку під час десеріалізації — тіла
з порожнім або надто довгим ім'ям відхиляються ще до потрапляння в
обробник.

### Читання заголовків {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Коректне завершення роботи {#graceful-shutdown}

У Linux і macOS сервер може очікувати на SIGINT або SIGTERM під час роботи циклу приймання з'єднань. Обирайте ці два сигнали явно, якщо SIGHUP має й надалі означати «перезавантажити конфігурацію».

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Запускайте `server_stop_signal()` паралельно з циклом приймання. При `Ok(signal)` викличте `shutdown.initiate()` на контролері `GracefulShutdown` сервера та припиніть приймати нові з'єднання. Обробляйте `Err(error)` як збій моніторингу сигналів. Тримайте охоронця `shutdown.track()` кожного з'єднання живим до виходу його обробника, а потім очікуйте `shutdown.wait_drained(timeout)` перед поверненням. Дивіться [довідник із підписки на сигнали](../stdlib/signal.md).

## Зворотний тиск (backpressure) {#backpressure}

Обмежуйте кількість одночасних з'єднань семафором `Semaphore`:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // блокується, коли заповнено
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

При 1000 слотах 1001-й запит стає в чергу TCP `SYN` backlog, доки
семафор не звільнить дозвіл.

## Проміжні обробники (middleware) {#middleware}

Простий шаблон ланцюжка проміжних обробників:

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

Компонуйте, згортаючи список проміжних обробників навколо основного обробника:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum використовує `List<T>` (а не `Vec<T>` з Rust) і створює списки через
`List.from([...])` або літерали `[a, b, c]` — ніколи макросом `vec!`.

## TLS {#tls}

Не існує ні `TlsListener`, ні `TlsConfig.new()`. Серверна сторона — це
`TlsConfig.server()` для конфігурації та `TlsAcceptor` для сокета,
а облікові дані передаються як розібрані значення, а не шляхи до файлів:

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

`with_cert_file` / `with_key_file` / `with_alpn_protocols` не існують;
справжні назви — `with_identity` і `with_alpn`, а конфігурація також
має `with_min_version` / `with_max_version` / `with_verify_mode`.

Решта циклу ідентична — `acceptor.accept(stream)` повертає
`TlsStream`, який реалізує той самий інтерфейс читання/запису.

## Тести {#tests}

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

## Контрольний список для продакшену {#production-checklist}

| Вимога                     | Що зробити                                       |
|----------------------------|--------------------------------------------------|
| **Зворотний тиск**         | `Semaphore.new(max_connections)`.                |
| **Обмеження читання**      | Перевіряти `req.body_bytes().len()` в обробнику — `read_body_limited` не існує. |
| **Тайм-аути**              | `timeout(30.secs(), req.parse())` навколо IO.    |
| **Коректне завершення**    | SIGINT → зупинити приймання → вичерпати `nursery`. |
| **TLS**                    | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**                   | Проміжний обробник, що встановлює заголовки `Access-Control-*`. |
| **Метрики**                | Обгорнути кожен обробник; видавати `Metrics.observe(...)`. |
| **Логування**              | Структуроване — `Logger.info(f"...")` з ідентифікатором запиту. |
| **Автентифікація**         | Проміжний обробник — перевірка перед маршрутизацією. |
| **Обмеження частоти**      | `RateLimiter` у [cookbook/resilience](/uk/docs/cookbook/resilience). |

## Див. також {#see-also}

- **[`stdlib/net`](/uk/docs/stdlib/net)** — `Request`, `Response`,
  `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/uk/docs/cookbook/nursery)** — структуроване завершення роботи.
- **[Відмовостійкість](/uk/docs/cookbook/resilience)** — повторні спроби, запобіжник (circuit
  breaker), обмежувач частоти.
- **[TCP](/uk/docs/cookbook/tcp)** — базовий сокетний рівень.
- **[Теговані літерали](/uk/docs/language/tagged-literals)** — `json#`,
  `url#`, `d#`.
- **[HTTP-клієнт](/uk/docs/cookbook/http-client)** — клієнтська сторона.
- **[tutorials/http-service](/uk/docs/tutorials/http-service)** —
  покрокова побудова реального сервісу.
