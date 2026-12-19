---
sidebar_position: 3
title: "Обработчики и экстракторы FromRequest"
description: "Преобразование асинхронных функций Verum в Service через типизированные экстракторы. PathParam<T>, QueryParam<T>, Json<T>, BodyText, BodyBytes — разбор с типами-уточнениями в сигнатурах обработчиков."
locale: "ru"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "fe1f7a90440b6d27"
slug: "/ru/docs/stdlib/net/weft/handler"
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

Слой обработчиков адаптирует асинхронные функции к обработке запросов с помощью
типизированных экстракторов.

Исходный код: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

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
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // с процентным декодированием
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 с заменой ошибок
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> HttpRequest    // для проксирования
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
Промежуточное ПО может вернуть ответ немедленно или передать запрос в
`next.call(req).await`. Последний вызов потребляет продолжение. Повторный вызов
на том же значении является ошибкой типов.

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

Каждый тип экстрактора реализует `FromRequest`. Протокол является
асинхронным — экстрактор, читающий тело, может использовать `await` для заполнения буфера
тела, а контекстный экстрактор, запрашивающий данные у сервиса, может
выполнять операции ввода-вывода.

Связанный тип `Rejection` должен реализовывать `IntoResponse`. Именно так
некорректные запросы преобразуются в HTTP-ответы без
шаблонного кода со стороны автора обработчика — фреймворк автоматически завершает обработку
при `Err(rejection)`.

## Встроенные экстракторы {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn into_inner(self) -> T { self.value }
}
```

Используется как тип аргумента обработчика. В настоящее время канонической формой
является мономорфизация по `T` (`path_text` / `path_int`); явные аргументы типа
в точке вызова (`PathParam.parse<T>(...)`) ожидают
доработки компилятора.

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Та же форма, но для строки запроса:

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

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Переименован из исторического более короткого имени, чтобы избежать коллизии с
псевдонимом стандартной библиотеки для `List<Byte>`. Таблица вариантов кодогенерации индексируется
по простому имени типа, поэтому два типа стандартной библиотеки с одинаковыми именами
затеняли бы друг друга.

### `BodyText` — тело запроса в UTF-8 {#bodytext-utf-8-body}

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

Проверяет корректность UTF-8 на границе фреймворка. Обработчики получают гарантированно
декодированный `Text`.

### `Json<T>` — типизированное тело JSON {#json-typed-json-body}

Weft проверяет каждый запрос в следующем порядке.

1. **Проверка Content-Type** — конфигурация по умолчанию принимает `application/json` и
   `application/*+json`, включая медиа-тип с параметром `charset`.
   Отсутствующий заголовок даёт `MissingContentType`. Другие медиа-типы дают
   `WrongContentType`.
2. **Ограничение размера тела** — настраивается вызывающим кодом (по умолчанию 1 МиБ). Превышение
   возвращает `Err(PayloadTooLarge { len, cap })`.
3. **Проверка UTF-8** — некорректные последовательности возвращают
   `Err(InvalidUtf8 { offset })`.
4. **Синтаксический разбор** — `core.encoding.json.parse`. Ошибки дают
   `Err(ParseError { json_err })`.
5. **Типо-направленная материализация** — `T.from_json(value, path)`
   через протокол `JsonDeserialize<T>`. Нарушения типов-уточнений
   поднимаются как `Err(RefinementViolation { reason, path })`.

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
        Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

Конфигурация по умолчанию принимает `application/json` и `application/*+json`, требует наличия
заголовка content-type и ограничивает тело размером 1 МиБ. Используйте `with_max_body_bytes`,
чтобы задать другой лимит. Используйте `relaxed_content_type()`, когда отсутствие заголовка
должно допускаться. Передавайте конфигурацию по значению в `extract_json`. Три её
настройки можно копировать и переиспользовать между запросами.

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

Каждый вариант имеет статус HTTP по умолчанию:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (запрос
  разобран структурно, но не удовлетворил предикату уточнения)

Различие между 400 и 422 важно: клиентам стоит повторять 400 с
исправленной структурой, но **не** 422 с теми же данными.

## Написание обработчиков — типовая форма {#handler-authoring-typical-shape}

```verum
async fn create_user(
    Json(input): Json<CreateUserInput>,    // экстрактор тела
    Ctx(db): Ctx<Database>,                // DI-экстрактор (когда подключён)
) -> Result<Json<User>, ApiError>
    using [Database]                       // требование контекста
{
    input.validate().map_err(ApiError.Validation)?;
    let id = db.save(input.into_user()).await
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    Ok(Json { inner: User { id, ..input.into_user() } })
}
```

Основную работу берёт на себя компилятор:

- `Json<CreateUserInput>` — `from_request` прогоняет пять проверок.
- `Ctx<Database>` — поиск контекста в активной цепочке `provide`.
- `using [Database]` — возможность `Database` передаётся через вызов.
- `Result<Json<User>, ApiError>` — успех сериализуется как JSON, ошибка
  проходит через `IntoResponse for ApiError`.

Если забыть `using [Database]` и попытаться вызвать `db.save(...)`,
компилятор отклонит код. Если `ApiError` не реализует
`IntoResponse`, фреймворк не сможет сформировать ответ — это также
ошибка компиляции.

## `ClosureHandler<F>` — замыкания в роли обработчиков {#closurehandler-ad-hoc-closures-as-handlers}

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

Удобно для тестов и быстрых прототипов. Промышленные обработчики должны
быть именованными функциями для удобства трассировки.

## Сравнение с популярными фреймворками {#comparison-with-mainstream-frameworks}

| Аспект | Популярный подход в стиле axum | Weft |
|---|---|---|
| Механизм экстракторов | Трейт `FromRequest` с магией макросов | Протокол `FromRequest` и `meta fn` |
| Параметры с типами-уточнениями | Обёртка newtype времени выполнения | Клауза `where`, верифицируемая SMT |
| Типизированные ошибки `Json<T>` | Один вариант `JsonRejection` | Семь вариантов, раздельные 400 / 413 / 415 / 422 |
| 422 при нарушении уточнения | Вручную | Автоматически |
| Сигнатура обработчика порождает Service | Процедурный макрос | `meta fn Weft.handler(...)` |
| Обработчик с типизированными контекстами и свойствами | Отсутствует | `using [Database]` и вычислительные свойства |

## Связанная документация {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Маршрутизатор (Router)](./router)
- [Маршруты с типами-уточнениями](./refined_routes)
- [Модель ошибок](./error)
