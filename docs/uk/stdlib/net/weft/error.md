---
sidebar_position: 6
title: "Модель помилок — IntoResponse, WeftError, ExtractRejection"
description: "Типізовані помилки, що завжди формують відповідь. П'ятивісна класифікація (Transient / Permanent / Security / Client / Upstream) автоматично керує політиками повторних спроб, запобіжників і скидання навантаження."
locale: "uk"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "75fcad402a6a71d2"
slug: "/uk/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Модель помилок Verum перетворює принцип «кожна помилка має перетворюватися на відповідь»
на типізований контракт, а не сподівання під час виконання.

Джерело: `core/net/weft/error.vr`.

## `IntoResponse` — кожна помилка формує відповідь {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Асоційована помилка кожного обробника реалізує `IntoResponse`. На межі маршруту
усталена реалізація `into_route_result` повертає сформовану відповідь.
`WeftError` перевизначає цей метод, щоб повернути початкову класифіковану помилку.
Завдяки цьому викликач може відрізнити тайм-аут обробника від прикладної
відповіді зі статусом 409 або 422.

Вбудовані реалізації покривають типові випадки:

```verum
implement IntoResponse for Response {
    fn into_response(self) -> Response { self }
}

implement IntoResponse for StatusCode {
    fn into_response(self) -> Response { resp_status(self) }
}

implement IntoResponse for Text {
    fn into_response(self) -> Response { resp_text(self) }
}

implement IntoResponse for () {
    fn into_response(self) -> Response { resp_ok() }
}
```

Отже, достатньо повернути `Ok("hello")` з обробника — `Text`
реалізує `IntoResponse`. Повернення `Ok(())` дає відповідь 200 із
порожнім тілом. Повернення `Err(StatusCode.new(404))` дає 404 із
порожнім тілом.

## `WeftErrorCategory` — таксономія, що керує політикою {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

П'ять осей, кожна зі своїм усталеним статусом HTTP та ознакою придатності до повтору:

| Варіант | Усталений статус | Повторювана | Коли застосовується |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | так | Вичерпання ємності, обмеження темпу, тимчасовий збій мережі. |
| `ErrPermanent` | 500 Internal Server Error | ні | Порушення внутрішнього інваріанта, необроблений стан. |
| `ErrSecurity` | 403 Forbidden | ні | Помилка автентифікації, невідповідність повноважень — ніколи не повертати клієнту. |
| `ErrClient` | 400 Bad Request | ні | Некоректні вхідні дані, помилка валідації. |
| `ErrUpstream` | 502 Bad Gateway | так | Помилка нижчестоящого сервісу, тайм-аут апстриму. |

Методи доступу:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Ця таксономія безпосередньо керує поведінкою проміжного програмного забезпечення (middleware):

- `RetryLayer` зчитує `category()` на помилці внутрішнього сервісу.
  Повторні спроби виконуються лише для `Transient` і `Upstream` — повторювати
  помилку `Client` (400) є безглуздим марнуванням ресурсів.
- `CircuitBreakerLayer` враховує у частоті відмов запобіжника лише `Transient` і `Upstream`.
  Обробник, що повертає `Client` 1000 разів поспіль, не розімкне запобіжник.
- `TracingLayer` та `MetricsLayer` можуть зменшувати деталізацію для помилок
  `Client` (очікуваних) і посилювати її для помилок `Permanent`
  (завжди важливих).

## `WeftError` — базова помилка для внутрішніх збоїв фреймворку {#wefterror-base-error-for-framework-internal-failures}

```verum
public type WeftError is
    | BadRequest(Text)
    | RouteNotFound
    | MethodNotAllowed
    | ExtractionRejected(Text)
    | Timeout
    | Overloaded
    | UpstreamIo(Text)
    | Internal(Text);
```

Кожен варіант має:

- `category()`, що відображається в одне з п'яти значень `WeftErrorCategory`
  (наприклад, `Timeout` — це `ErrTransient`, а `Internal` — `ErrPermanent`).
- `status()`, що повертає конкретний `StatusCode` (наприклад, `Timeout` — це
  504, `Overloaded` — 503).
- `public_message()` — безпечне для віддання клієнту повідомлення для тіла
  відповіді. Внутрішні помилки навмисно **не** включають технічну причину
  для розробника в публічне повідомлення.
- Реалізацію `IntoResponse`, яка надсилає клієнту `status()` разом із
  `public_message()`.

```verum
implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}

implement IntoResponse for WeftError {
    fn into_response(self) -> Response {
        let status = self.status();
        let msg = self.public_message();
        resp_with_body_text(resp_status(status), msg)
    }
}
```

## `ExtractRejection` — типізовані помилки екстракторів {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

Тип `Rejection` кожного екстрактора — це або безпосередньо `ExtractRejection`,
або інший тип, що реалізує `IntoResponse`. Усталені відображення:

- `PayloadTooLarge` -> 413
- усе інше -> 400

`public_message()` форматує структуровану деталь у людиночитне
повідомлення: `` parameter `id` = `abc` is not a valid integer ``.

## Патерн прикладних помилок {#application-error-pattern}

Типовий застосунок визначає власну таксономію поверх помилок
фреймворку:

```verum
type ApiError is
    | NotFound(Text)
    | ValidationError(List<FieldError>)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            NotFound(what) =>
                Response.not_found(f"{what} not found"),
            ValidationError(errors) =>
                Response.bad_request(Json { inner: errors }),
            InternalError(msg) => {
                // У журнал: повна інформація.
                Logger.error(f"internal: {msg}");
                // Клієнту: мінімум.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

Обробники повертають `Result<T, ApiError>`. Компілятор перевіряє, що кожна гілка
повертає або `Ok(T)` (який реалізує `IntoResponse` через `T`),
або `Err(ApiError)` (який реалізує його через наведену вище реалізацію).
Не існує жодного шляху, який би не формував відповідь.

## Ланцюжки помилок і першоджерело {#error-chains-and-source}

Майбутнє розширення додає `Error` як протокол першого класу:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
};
```

`source()` забезпечує ланцюжок — `HandlerError -> RepositoryError ->
DbError -> IoError`. Проміжне ПЗ журналювання розгортає весь ланцюжок
у структурований JSON-запис; клієнт бачить лише верхньорівневе
`public_message()`.

Шар дедлайнів запиту зберігає варіант `WeftError` та корисне навантаження обробника. Для користувацької помилки він викликає `IntoResponse.into_route_result`. Усталена реалізація повертає відповідь, сформовану `into_response`, включно з її HTTP-статусом. Прострочений запит породжує `WeftError.Timeout`. [Дедлайни запитів](./service#set-a-request-deadline)

## `errdefer` — очищення на шляху помилки {#errdefer-error-path-cleanup}

Конструкція `errdefer` у Verum реєструє блок, що виконується лише тоді, коли функція
повертає `Err`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // очищення лише при помилці
    let data = conn.query().await?;
    pool.release(conn);                   // звичайний шлях
    Ok(data)
}
```

Weft використовує це на гарячих шляхах (отримати буфер -> `errdefer` звільнення ->
використати -> звільнити при успіху). Жодного шаблонного коду `try-finally` не потрібно.

## Статус {#status}

- **Реалізація**: завершена.
- **Відповідність**: тест `error_shape` проходить.
- **Етап**: Етап 1 закрито; першокласний протокол `Error` із `source()`
  / `backtrace()` заплановано на Етап 6.

## Пов'язана документація {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — помилки проходять крізь композицію шарів.
- [Обробник та екстрактори](./handler) — `ExtractRejection` є типізованою помилкою екстрактора.
- [Зворотний тиск](./backpressure) — використовує `category().is_retryable()`.
