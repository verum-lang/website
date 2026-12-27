---
sidebar_position: 3
title: "Обработчики и экстракторы FromRequest"
description: "WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest и встроенные экстракторы, включая PathParam<T>, QueryParam<T>, BodyBytes, BodyText и Json<T>."
locale: "ru"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/ru/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, аффинный Next, catch_panic, FromRequest и экстракторы Json<T> реализованы в core.net.weft.{handler, json_extractor}; отдельная строка соответствия по подмодулям в INVENTORY.md отсутствует."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

Слой обработчиков определяет серверную запись запроса, протоколы `Handler`
и `Middleware`, а также типизированные экстракторы запроса.

Исходный код: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Быстрый старт {#quick-start}

Создайте `WeftRequest` в памяти и проверьте декодированные по правилам percent-encoding параметры запроса и вспомогательные методы для UTF-8-тела:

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

## `WeftRequest` — обогащённый запрос на стороне сервера {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // заполняется маршрутизатором при совпадении
    public peer_addr: Maybe<SocketAddr>,
};
```

Все семь полей представляют собой открытые прикладные данные для адаптеров и промежуточного ПО.
Вызывающий код может конструировать запрос и обновлять его поля. Само по себе конструирование запроса,
включая переданный `peer_addr`, не даёт никаких гарантий аутентификации.
Маршрутизатор заполняет `path_params` после успешного сопоставления; слушатель
заполняет `peer_addr` перед вызовом обработчика.

### Удобные методы доступа {#convenience-accessors}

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
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // с процентным декодированием
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 с заменой ошибок
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // для проксирования
}
```

Выбирайте метод доступа в зависимости от того, какие входные данные нужны обработчику:

- `header` возвращает первое совпадение без учёта регистра. Используйте
  `headers.get_all`, если валидации требуются все вхождения заголовка.
- `query_param` возвращает первое подходящее значение с процентным декодированием, где `+`
  преобразуется в пробел. `raw_query` сохраняет закодированную строку запроса и
  различие между отсутствующим и пустым запросом.
- `body_text` заменяет некорректные последовательности UTF-8. Поле `body` и `body_bytes`
  сохраняют исходные байты, включая бинарные данные.

`to_http_request(url)` использует переданный целевой URL и копирует
метод, все заголовки в порядке вставки и любое непустое бинарное тело.
Пустое тело Weft даёт HTTP-запрос с отсутствующим телом.

## `Handler` и промежуточное ПО (middleware) {#handler-and-middleware}

Обработчик принимает запрос по значению. Связанный с ним тип ошибки должен
реализовывать `IntoResponse` и по умолчанию равен `WeftError`.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Подключайте `Next`, `Middleware` и `catch_panic` из `core.net.weft.handler`.
Тип `Next` объявлен как `public type affine Next`, поэтому промежуточное ПО может
вернуть ответ немедленно или передать запрос в `next.call(req).await`. Вызов
`next.call(req).await` потребляет продолжение; повторный вызов на том же
значении является ошибкой типов.

- `Next.new` принимает асинхронную функцию из `WeftRequest` в `Response`.
  Захваченные значения передаются вместе с продолжением.
- `Next.from_handler(handler)` сохраняет успешный ответ и преобразует
  ошибку обработчика с помощью `into_response()`.
- `catch_panic` ожидает асинхронную функцию без аргументов, возвращающую
  `Response`. Её результат имеет тип `Result<Response, Text>`. Перехваченная паника содержит
  сообщение паники. Вызывающий код сам выбирает статус HTTP и тело ответа.

## `FromRequest` — протокол типизированного экстрактора {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Экстракторы тела (`BodyBytes`, `BodyText`, `Json<T>`) реализуют `FromRequest`.
Протокол является асинхронным, чтобы экстракторы могли ожидать асинхронную
обработку тела или обращения к сервисам.

Встроенные типы отказа преобразуются непосредственно в HTTP-ответы:
`ExtractRejection` реализует `IntoResponse`, а `JsonExtractError`
предоставляет метод `into_response(self) -> Response`. Обработчики вызывают
`from_request` (или именованную вспомогательную функцию) для запроса и преобразуют
`Result.Err(rej)` с помощью `rej.into_response()`.

## Встроенные экстракторы {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Извлекайте именованные захваты пути с помощью типизированных вспомогательных функций
`path_text` и `path_int`. Для захватов пути с проверкой предикатов см.
[Маршруты с типами-уточнениями](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Параметры строки запроса используют `QueryParam<T>` (с методами `new` и `into_inner`)
и соответствующие вспомогательные функции:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — необработанное тело запроса {#bodybytes-raw-body}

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

Клонирует необработанное тело запроса без проверки UTF-8. Используйте `into_inner`,
`as_slice` или `len` для работы с извлечёнными байтами.

### `BodyText` — тело запроса в UTF-8 {#bodytext-utf-8-body}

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

Проверяет корректность UTF-8 на границе извлечения. Обработчики получают корректный
`Text`, доступный через `into_inner()` или `as_str()`.

### `Json<T>` — типизированное тело JSON {#json-typed-json-body}

Weft проверяет каждый запрос в следующем порядке.

1. **Проверка Content-Type** — конфигурация по умолчанию принимает `application/json` и
   `application/*+json`, включая медиа-тип с параметром `charset`.
   Отсутствующий заголовок даёт `MissingContentType`. Другие медиа-типы дают
   `WrongContentType`.
2. **Ограничение размера тела** — настраивается вызывающим кодом (по умолчанию 1 МиБ). Превышение
   возвращает `Result.Err(PayloadTooLarge { len, cap })`.
3. **Проверка UTF-8** — некорректные последовательности возвращают
   `Result.Err(InvalidUtf8 { offset })`.
4. **Синтаксический разбор** — `core.encoding.json.parse`. Ошибки дают
   `Result.Err(ParseError { json_err })`.
5. **Типо-направленная материализация** — `T.from_json(value, path)`
   через протокол `JsonDeserialize<T>`. Нарушения типов-уточнений
   поднимаются как `Result.Err(RefinementViolation { reason, path })`.

Для запроса с заголовком `application/json` и телом `73` ожидание
`Json<Int>.from_request` даёт значение, для которого `into_inner()` возвращает `73`.
При заголовке `text/plain` то же тело даёт `WrongContentType`.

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

Конфигурация по умолчанию принимает `application/json` и `application/*+json`, требует наличия
заголовка content-type и ограничивает тело размером 1 МиБ. Используйте `with_max_body_bytes`,
чтобы задать другой лимит. Используйте `relaxed_content_type()`, когда отсутствие заголовка
должно допускаться. Передавайте конфигурацию по значению в
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Поскольку
`JsonExtractorConfig` выводит `Clone` и `Copy`, его настройки можно
переиспользовать между запросами.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Реализация `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft предоставляет реализации для `Int`, `Float`, `Bool`, `Text`,
`List<T>` и `Maybe<T>`. Реализуйте этот протокол для прикладного типа,
чтобы описать его представление в JSON. Реализация владеет входным
деревом и путём, используемым для отчёта об ошибках. Элементы массива получают пути
вида `$[2]`.

Этот тип использует встроенный декодер текста. Строка JSON переносит свой текст
в метку. Иная структура JSON возвращает ошибку по пути вызывающего кода.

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

#### `JsonExtractError` — типизированный отказ {#jsonextracterror-typed-rejection}

Все поля полезной нагрузки в вариантах `JsonExtractError` являются `public`,
поэтому внешние вызывающие модули могут выполнять сопоставление с образцом и
напрямую инспектировать диагностику. `JsonExtractError` реализует `Display`,
`Debug`, `PartialEq` и `Eq`:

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

`JsonExtractError.into_response(self) -> Response` преобразует каждый вариант в
ответ с типом `text/plain; charset=utf-8` и его статусом HTTP по умолчанию:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (запрос
  разобран структурно, но не удовлетворил предикату уточнения)

Различие между 400 и 422 важно: клиентам стоит повторять 400 с
исправленной структурой, но **не** 422 с теми же данными.

## Написание обработчиков — типовая форма {#handler-authoring-typical-shape}

Реализуйте `Handler` для типа обработчика, вызывайте экстракторы внутри `handle`
и преобразуйте любой отказ в HTTP-ответ `Response`:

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

Поскольку `Handler.Error` имеет ограничение `IntoResponse`, обработчик может либо
использовать `WeftError` по умолчанию, либо определить доменный тип ошибки,
реализующий `IntoResponse`. Маршрутизаторы и `Next.from_handler` преобразуют
возвращаемые ошибки на границе HTTP с помощью `into_response()`.

## `ClosureHandler<F>` — замыкания в роли обработчиков {#closurehandler-ad-hoc-closures-as-handlers}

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

Удобно для тестов и быстрых прототипов, когда тело обработчика синхронно.
Промышленные обработчики должны реализовывать `Handler` непосредственно для
именованных типов — для поддержки асинхронных тел, пользовательских типов ошибок
и удобства трассировки.

## Сравнение с популярными фреймворками {#comparison-with-mainstream-frameworks}

| Аспект | Популярный подход в стиле axum | Weft |
|---|---|---|
| Механизм экстракторов | Трейт `FromRequest` с реализациями для обработчиков-кортежей | Протокол `FromRequest` (`BodyBytes`, `BodyText`, `Json<T>`) и именованные вспомогательные функции (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Параметры с типами-уточнениями | Пользовательские обёртки newtype | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) и `JsonExtractError.RefinementViolation` |
| Типизированные ошибки `Json<T>` | Единое перечисление отказа | Семь вариантов с раздельным отображением в статусы 400 / 413 / 415 / 422 |
| 422 при нарушении уточнения | Ручное сопоставление статуса | Встроено в `JsonExtractError.into_response()` |
| Продолжение промежуточного ПО | Обёртка над функцией / структура `Next` | Аффинный тип `Next`, гарантирующий однократное потребление |
| Внедрение зависимостей | Обёртки-экстракторы (`State<T>`, `Extension<T>`) | Явные клаузы контекстов `using [...]` на функциях Verum |

## Связанная документация {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Маршрутизатор (Router)](./router)
- [Маршруты с типами-уточнениями](./refined_routes)
- [Модель ошибок](./error)
