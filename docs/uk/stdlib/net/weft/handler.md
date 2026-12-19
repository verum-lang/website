---
sidebar_position: 3
title: "Обробник і екстрактори FromRequest"
description: "Перетворюйте асинхронні функції Verum на сервіси через типізовані екстрактори. PathParam<T>, QueryParam<T>, Json<T>, BodyText, BodyBytes — парсинг із типами-уточненнями у сигнатурах обробників."
locale: "uk"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "fe1f7a90440b6d27"
slug: "/uk/docs/stdlib/net/weft/handler"
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

Шар обробників адаптує асинхронні функції до обробки запитів через
типізовані екстрактори.

Джерела: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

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
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // percent-декодований
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 із заміною
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> HttpRequest    // для проксування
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
Проміжне ПЗ може повернути відповідь негайно або передати запит до
`next.call(req).await`. Останній виклик споживає продовження (continuation). Повторний виклик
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

Кожен тип екстрактора реалізує `FromRequest`. Протокол є
асинхронним — екстрактор, що зчитує тіло, може очікувати через `await` заповнення
буфера тіла, а екстрактор контексту, що звертається до сервісу, може
виконувати операції введення-виведення.

Асоційований тип `Rejection` повинен реалізовувати `IntoResponse`. Саме так
некоректні запити перетворюються на HTTP-відповіді без
шаблонного коду з боку автора обробника — фреймворк автоматично перериває обробку
при `Err(rejection)`.

## Вбудовані екстрактори {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn into_inner(self) -> T { self.value }
}
```

Використовується як тип аргументу обробника. Наразі канонічною формою є
мономорфізація для кожного `T` (`path_text` / `path_int`); явні аргументи типу
в місці виклику (`PathParam.parse<T>(...)`) очікують на
вдосконалення компілятора.

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Та сама форма для рядка запиту:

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

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Перейменовано з історичної коротшої назви, щоб уникнути колізії з
псевдонімом стандартної бібліотеки для `List<Byte>`. Таблиця варіантів кодогенерації індексується
за простим іменем типу, тому два типи стандартної бібліотеки з однаковою назвою
перекривали б один одного.

### `BodyText` — тіло запиту в UTF-8 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(&req.body) {
            Ok(t)  => Ok(BodyText { inner: t }),
            Err(_) => Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Валідує UTF-8 на межі фреймворку. Обробники отримують `Text`
з гарантованим декодуванням.

### `Json<T>` — типізоване JSON-тіло {#json-typed-json-body}

Weft перевіряє кожен запит у такому порядку.

1. **Перевірка Content-Type** — усталено приймає `application/json` та
   `application/*+json`, включно з медіатипом із параметром `charset`.
   Відсутній заголовок дає `MissingContentType`. Інші медіатипи дають
   `WrongContentType`.
2. **Обмеження розміру тіла** — налаштовується викликачем (усталено 1 МіБ). Перевищення
   повертає `Err(PayloadTooLarge { len, cap })`.
3. **Валідація UTF-8** — недійсні послідовності повертають
   `Err(InvalidUtf8 { offset })`.
4. **Синтаксичний розбір** — `core.encoding.json.parse`. Помилки дають
   `Err(ParseError { json_err })`.
5. **Типо-керована матеріалізація** — `T.from_json(value, path)`
   через протокол `JsonDeserialize<T>`. Порушення типів-уточнень
   спливають як `Err(RefinementViolation { reason, path })`.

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
        Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

Усталена конфігурація приймає `application/json` та `application/*+json`, вимагає
заголовок content-type і обмежує тіло до 1 МіБ. Використовуйте `with_max_body_bytes`,
щоб задати інший ліміт. Використовуйте `relaxed_content_type()`, коли відсутній заголовок
має прийматися. Передавайте конфігурацію за значенням до `extract_json`. Її
три налаштування можна копіювати та повторно використовувати між запитами.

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

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { actual: Text }
    | PayloadTooLarge { len: Int, cap: Int }
    | InvalidUtf8 { offset: Int }
    | ParseError { json_err: JsonError }
    | ShapeMismatch { reason: Text, path: Text }
    | RefinementViolation { reason: Text, path: Text };
```

Кожен варіант має усталений статус HTTP:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (запит
  розібрано структурно, але він не задовольнив предикат уточнення)

Різниця між 400 і 422 важлива: клієнти мають повторювати запит 400 із
виправленою структурою, але **не** 422 із тими самими даними.

## Написання обробників — типова форма {#handler-authoring-typical-shape}

```verum
async fn create_user(
    Json(input): Json<CreateUserInput>,    // екстрактор тіла
    Ctx(db): Ctx<Database>,                // DI-екстрактор (коли підключено)
) -> Result<Json<User>, ApiError>
    using [Database]                       // вимога контексту
{
    input.validate().map_err(ApiError.Validation)?;
    let id = db.save(input.into_user()).await
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    Ok(Json { inner: User { id, ..input.into_user() } })
}
```

Компілятор бере на себе основну роботу:

- `Json<CreateUserInput>` — `from_request` виконує п'ять перевірок (gates).
- `Ctx<Database>` — пошук контексту в активному ланцюжку `provide`.
- `using [Database]` — повноваження `Database` проходить крізь виклик.
- `Result<Json<User>, ApiError>` — успіх серіалізується як JSON, помилка
  проходить крізь `IntoResponse for ApiError`.

Якщо ви забудете `using [Database]` і спробуєте викликати `db.save(...)`,
компілятор відхилить це. Якщо `ApiError` не реалізує
`IntoResponse`, фреймворк не зможе сформувати відповідь — це також
помилка компіляції.

## `ClosureHandler<F>` — довільні замикання як обробники {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Корисно для тестів і швидких прототипів. Виробничі обробники варто
оформлювати як іменовані функції для зручності відстеження.

## Порівняння з поширеними фреймворками {#comparison-with-mainstream-frameworks}

| Аспект | Поширений стиль axum | Weft |
|---|---|---|
| Механізм екстракторів | Типаж `FromRequest` із магією макросів | Протокол `FromRequest` плюс `meta fn` |
| Параметри з типами-уточненнями | Newtype часу виконання | Верифікована SMT умова `where` |
| Типізовані помилки `Json<T>` | Один варіант `JsonRejection` | Сім варіантів, окремі 400 / 413 / 415 / 422 |
| 422 при порушенні уточнення | Вручну | Автоматично |
| Сигнатура обробника виводить Service | Процедурний макрос | `meta fn Weft.handler(...)` |
| Обробник із типізованими властивостями | Немає | `using [Database]` плюс обчислювальні властивості |

## Пов'язана документація {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Маршрутизатор](./router)
- [Маршрути з типами-уточненнями](./refined_routes)
- [Модель помилок](./error)
