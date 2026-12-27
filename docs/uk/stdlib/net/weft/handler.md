---
sidebar_position: 3
title: "Обробник і екстрактори FromRequest"
description: "WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest і вбудовані екстрактори, включно з PathParam<T>, QueryParam<T>, BodyBytes, BodyText і Json<T>."
locale: "uk"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/uk/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, афінний Next, catch_panic, FromRequest та екстрактори Json<T> реалізовані в core.net.weft.{handler, json_extractor}; окремого рядка відповідності за підмодулями в INVENTORY.md немає."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

Шар обробників визначає серверний запис запиту, протоколи `Handler` та
`Middleware`, а також типізовані екстрактори запитів.

Джерела: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Швидкий старт {#quick-start}

Сконструюйте `WeftRequest` у пам’яті та перевірте його відсотково декодовані параметри запиту й допоміжні методи для тіла в UTF-8:

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — збагачений серверний запит {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // заповнюється маршрутизатором при збігу
    public peer_addr: Maybe<SocketAddr>,
};
```

Усі сім полів є публічними даними застосунку для адаптерів і проміжного ПЗ.
Викликачі можуть конструювати запит і оновлювати його поля. Конструювання запиту,
включно з переданим `peer_addr`, не встановлює жодних гарантій автентифікації.
Маршрутизатор заповнює `path_params` після успішного зіставлення; слухач
заповнює `peer_addr` перед викликом обробника.

### Зручні методи доступу {#convenience-accessors}

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // percent-декодований
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 із заміною
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // для проксування
}
```

Обирайте метод доступу відповідно до вхідних даних, потрібних вашому обробнику:

- `header` повертає перший збіг без урахування регістру. Використовуйте
  `headers.get_all`, коли валідації потрібне кожне входження заголовка.
- `query_param` повертає перше відповідне значення, percent-декодоване із заміною `+`
  на пробіл. `raw_query` зберігає закодований рядок запиту та
  різницю між відсутнім і порожнім рядком запиту.
- `body_text` замінює недійсні послідовності UTF-8. Поле `body` і `body_bytes`
  зберігають байти, включно з бінарними даними.

`to_http_request(url)` використовує переданий цільовий URL і копіює
метод, усі заголовки в порядку вставлення та будь-яке непорожнє бінарне тіло.
Порожнє тіло Weft формує HTTP-запит із відсутнім тілом.

## `Handler` та проміжне програмне забезпечення {#handler-and-middleware}

Обробник отримує запит за значенням. Його асоційований тип помилки має
реалізовувати `IntoResponse` і за усталенням дорівнює `WeftError`.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Підключіть `Next`, `Middleware` і `catch_panic` із `core.net.weft.handler`.
`Next` оголошено як `public type affine Next`, тому проміжне ПЗ може повернути
відповідь негайно або передати запит до `next.call(req).await`. Виклик
`next.call(req).await` споживає продовження (continuation); повторний виклик
для того самого значення є помилкою типів.

- `Next.new` приймає асинхронну функцію з `WeftRequest` у `Response`.
  Захоплені значення передаються разом із продовженням.
- `Next.from_handler(handler)` зберігає успішну відповідь і перетворює
  помилку обробника за допомогою `into_response()`.
- `catch_panic` очікує через `await` нуль-аргументну асинхронну функцію, що повертає
  `Response`. Її результат — `Result<Response, Text>`. Перехоплена паніка містить
  повідомлення паніки. Викликач сам обирає статус HTTP та тіло відповіді.

## `FromRequest` — протокол типізованих екстракторів {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Екстрактори тіла (`BodyBytes`, `BodyText`, `Json<T>`) реалізують `FromRequest`.
Протокол є асинхронним, щоб екстрактори могли очікувати через `await` асинхронне
опрацювання тіла або звернення до сервісів.

Вбудовані типи відмов безпосередньо перетворюються на HTTP-відповіді:
`ExtractRejection` реалізує `IntoResponse`, а `JsonExtractError`
надає `into_response(self) -> Response`. Обробники викликають `from_request`
(або іменовану допоміжну функцію) на запиті й перетворюють `Result.Err(rej)`
за допомогою `rej.into_response()`.

## Вбудовані екстрактори {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Видобувайте іменовані параметри шляху за допомогою типізованих допоміжних функцій
`path_text` і `path_int`. Про параметри шляху з перевіркою предикатів див.
[Маршрути з типами-уточненнями](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Параметри рядка запиту використовують `QueryParam<T>` (із методами `new` та `into_inner`)
і відповідні допоміжні функції:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — сире тіло запиту {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Клонує сире тіло запиту без валідації UTF-8. Використовуйте `into_inner`,
`as_slice` або `len`, щоб оглянути видобуті байти.

### `BodyText` — тіло запиту в UTF-8 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Валідує UTF-8 на межі видобування. Обробники отримують дійсний `Text`,
доступний через `into_inner()` або `as_str()`.

### `Json<T>` — типізоване JSON-тіло {#json-typed-json-body}

Weft перевіряє кожен запит у такому порядку.

1. **Перевірка Content-Type** — усталено приймає `application/json` та
   `application/*+json`, включно з медіатипом із параметром `charset`.
   Відсутній заголовок дає `MissingContentType`. Інші медіатипи дають
   `WrongContentType`.
2. **Обмеження розміру тіла** — налаштовується викликачем (усталено 1 МіБ). Перевищення
   повертає `Result.Err(PayloadTooLarge { len, cap })`.
3. **Валідація UTF-8** — недійсні послідовності повертають
   `Result.Err(InvalidUtf8 { offset })`.
4. **Синтаксичний розбір** — `core.encoding.json.parse`. Помилки дають
   `Result.Err(ParseError { json_err })`.
5. **Типо-керована матеріалізація** — `T.from_json(value, path)`
   через протокол `JsonDeserialize<T>`. Порушення типів-уточнень
   спливають як `Result.Err(RefinementViolation { reason, path })`.

Для запиту із заголовком `application/json` і тілом `73` очікування
`Json<Int>.from_request` повертає значення, чий `into_inner()` дає `73`.
Із заголовком `text/plain` те саме тіло дає `WrongContentType`.

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

Усталена конфігурація приймає `application/json` та `application/*+json`, вимагає
заголовок content-type і обмежує тіло до 1 МіБ. Використовуйте `with_max_body_bytes`,
щоб задати інший ліміт. Використовуйте `relaxed_content_type()`, коли відсутній заголовок
має прийматися. Передавайте конфігурацію за значенням до
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Оскільки
`JsonExtractorConfig` виводить `Clone` і `Copy`, її налаштування можна
повторно використовувати між запитами.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Реалізація `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft постачає реалізації для `Int`, `Float`, `Bool`, `Text`,
`List<T>` та `Maybe<T>`. Реалізуйте протокол для прикладного типу,
щоб описати його JSON-подання. Реалізація володіє вхідним
деревом і шляхом, який використовується для звітування про помилки. Елементи масиву отримують шляхи
на кшталт `$[2]`.

Цей тип використовує вбудований текстовий декодер. JSON-рядок переносить свій текст
у мітку. Інша форма JSON повертає помилку за шляхом викликача.

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — типізована відмова {#jsonextracterror-typed-rejection}

Усі поля корисного навантаження варіантів `JsonExtractError` мають модифікатор
`public`, тож зовнішні викликачі можуть зіставляти їх за зразком і
безпосередньо інспектувати діагностику. `JsonExtractError` реалізує
`Display`, `Debug`, `PartialEq` та `Eq`:

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response` формує для кожного варіанта
відповідь `text/plain; charset=utf-8` із його усталеним статусом HTTP:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (запит
  розібрано структурно, але він не задовольнив предикат уточнення)

Різниця між 400 і 422 важлива: клієнти мають повторювати запит 400 із
виправленою структурою, але **не** 422 із тими самими даними.

## Написання обробників — типова форма {#handler-authoring-typical-shape}

Реалізуйте `Handler` для типу обробника, викличте екстрактори всередині `handle`
і перетворіть будь-яку відмову на HTTP-відповідь `Response`:

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

Оскільки `Handler.Error` має обмеження `IntoResponse`, обробник може або
використовувати усталений `WeftError`, або визначити предметний тип помилки,
який реалізує `IntoResponse`. Маршрутизатори та `Next.from_handler` перетворюють
повернуті помилки на межі HTTP через `into_response()`.

## `ClosureHandler<F>` — довільні замикання як обробники {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Корисно для тестів і швидких прототипів, коли тіло обробника є синхронним.
Виробничі обробники варто реалізовувати через `Handler` безпосередньо на
іменованих типах для асинхронних тіл, власних типів помилок і зручності
відстеження.

## Порівняння з поширеними фреймворками {#comparison-with-mainstream-frameworks}

| Аспект | Поширений стиль axum | Weft |
|---|---|---|
| Механізм екстракторів | Типаж `FromRequest` із реалізаціями обробників-кортежів | Протокол `FromRequest` (`BodyBytes`, `BodyText`, `Json<T>`) плюс іменовані допоміжні функції (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Параметри з типами-уточненнями | Власні обгортки newtype | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) та `JsonExtractError.RefinementViolation` |
| Типізовані помилки `Json<T>` | Єдиний перелік відмов | Сім варіантів з окремими відображеннями статусів 400 / 413 / 415 / 422 |
| 422 при порушенні уточнення | Ручне зіставлення статусу | Вбудовано в `JsonExtractError.into_response()` |
| Продовження проміжного ПЗ | Функція-обгортка / структура `Next` | Афінний тип `Next`, що примусово забезпечує одноразове споживання |
| Впровадження залежностей | Обгортки-екстрактори (`State<T>`, `Extension<T>`) | Явні клаузи контекстів `using [...]` на функціях Verum |

## Пов'язана документація {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Маршрутизатор](./router)
- [Маршрути з типами-уточненнями](./refined_routes)
- [Модель помилок](./error)
