---
sidebar_position: 6
title: "Модель помилок — IntoResponse, WeftError, ExtractRejection"
description: "Типізовані помилки, що завжди формують відповідь через IntoResponse, із п’ятивісною класифікацією WeftErrorCategory для керування політиками повторних спроб, запобіжників і скидання навантаження."
status: partial
status_detail: "core-tests/net/weft/error та парасольковий набір core-tests/net/weft проходять в інтерпретаторі, охоплюючи WeftError, WeftErrorCategory, ExtractRejection і IntoResponse; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/uk/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Модель помилок Weft перетворює принцип «кожна помилка перетворюється на HTTP-відповідь» на типізований контракт, що перевіряється під час компіляції через `IntoResponse` у поєднанні з `WeftErrorCategory`, аби шари стійкості класифікували збої узгоджено.

## Швидкий старт {#quick-start}

Класифікуйте варіанти `WeftError` за категорією політики, HTTP-статусом, можливістю повтору та відредагованим публічним повідомленням:

```verum
mount core.net.weft.error.{WeftError, WeftErrorCategory};

fn main() {
    let timeout = WeftError.Timeout;
    assert_eq(timeout.category(), WeftErrorCategory.ErrTransient);
    assert(timeout.category().is_retryable());
    assert_eq(timeout.status().code(), 504);

    let internal = WeftError.Internal("db password leak");
    assert_eq(internal.category(), WeftErrorCategory.ErrPermanent);
    assert(!internal.category().is_retryable());
    assert(!internal.public_message().contains("password"));
    print(f"weft error ok: timeout={timeout.status().code()}, internal={internal.status().code()}\n");
}
```

## `IntoResponse` — кожна помилка формує відповідь {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Кожен асоційований тип `Handler.Error` мусить реалізовувати `IntoResponse`. На межі маршрутизатора реалізація за замовчуванням `into_route_result` перетворює прикладну помилку на `Result.Ok(response)`. `WeftError` перевизначає `into_route_result`, щоб зберегти себе як `Result.Err(self)`, завдяки чому зовнішнє проміжне ПЗ (на кшталт `TimeoutLayer`, `RetryLayer` або `CircuitBreakerLayer`) може відрізнити тайм-аут чи перевантаження фреймворку від прикладної відповіді `409` чи `422`.

Вбудовані реалізації `IntoResponse` охоплюють поширені типи повернення:

| Тип | Сформована відповідь |
| --- | --- |
| `Response` | Передається без змін |
| `StatusCode` | Порожня відповідь із цим статусом (`resp_status(code)`) |
| `Text` | Текстова відповідь UTF-8 `200 OK` (`resp_text(text)`) |
| `()` | Порожня відповідь `200 OK` (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (зберігається як `Result.Err` крізь межі маршруту) |
| `ExtractRejection` | `413` для `PayloadTooLarge`, `400` для інших варіантів + `self.public_message()` |

## `WeftErrorCategory` — п’ятивісна таксономія політик {#wefterrorcategory-five-axis-policy-taxonomy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;

implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode;
    public fn is_retryable(&self) -> Bool;
}
```

| Варіант | `Display` | `Debug` | Стандартний статус | Повторна спроба | Коли виникає |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Так | Вичерпання ємності, тайм-аут, тимчасовий збій мережі |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | Ні | Порушення внутрішнього інваріанта, необроблений стан |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | Ні | Збій автентифікації або авторизації — ніколи не віддавайте внутрішні деталі |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | Ні | Некоректний клієнтський ввід або помилка валідації |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Так | Помилка нижчестоящого сервісу або збій транспорту upstream |

`WeftErrorCategory` реалізує `Display`, `Debug`, `PartialEq`, `Eq`, `Copy` та `Clone`, тож категорії можна форматувати в журналах і метриках та порівнювати безпосередньо за допомогою `==` / `!=`.

Шари проміжного ПЗ у `core.net.proxy.{retry, circuit_breaker}` безпосередньо перевіряють `category()`:

- `RetryLayer` (`core.net.proxy.retry`) повторює ті помилки, для яких `category().is_retryable()` повертає `true` (`ErrTransient`, `ErrUpstream`), а також відповіді HTTP `502`/`503`/`504` для ідемпотентних запитів або запитів із ключем ідемпотентності, уникаючи марних повторів на клієнтських помилках `400`.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) зараховує до спрацювання запобіжника лише помилки з можливістю повтору (`ErrTransient`, `ErrUpstream`) та відповіді HTTP `502`/`503`/`504`.

## `WeftError` — помилки фреймворку {#wefterror-framework-errors}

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

implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

- `Timeout` відображається на `ErrTransient` / HTTP `504`.
- `Overloaded` відображається на `ErrTransient` / HTTP `503`.
- `Internal(detail)` відображається на `ErrPermanent` / HTTP `500` і навмисно не включає `detail` до `public_message()`, щоб внутрішня діагностика не потрапляла клієнтам.
- `WeftError` реалізує `Display`, `Debug`, `PartialEq`, `Eq` та `IntoResponse`.

## `ExtractRejection` — типізовані відмови екстракторів {#extractrejection-typed-extractor-failures}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);

implement ExtractRejection {
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

`ExtractRejection` реалізує `IntoResponse` і `Debug`. `status()` зіставляє `PayloadTooLarge` з HTTP `413`, а всі інші варіанти — з HTTP `400`, форматуючи структуровані деталі через `public_message()`. Зверніть увагу, що іменовані поля `InvalidParam` (`name`, `value`, `expected`) є приватними за межами `core.net.weft`; зовнішні викликачі зіставляють його як `InvalidParam { .. }` і перевіряють діагностику через `public_message()`.

## Шаблон прикладних помилок {#application-error-pattern}

Визначайте доменні помилки, що реалізують `IntoResponse`, за допомогою будівельників `core.net.weft.response_ext` (`resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_status`, `resp_with_body_text`):

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{IntoResponse};
mount core.net.weft.response_ext.{
    resp_not_found, resp_bad_request, resp_internal_error,
    resp_status, resp_with_body_text,
};

type ApiError is
    | NotFound(Text)
    | ValidationError(Text)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound(what) =>
                resp_with_body_text(resp_not_found(), f"{what} not found"),
            ApiError.ValidationError(reason) =>
                resp_with_body_text(resp_bad_request(), reason),
            ApiError.InternalError(_detail) =>
                // Журналюйте `_detail` внутрішньо; клієнту повертайте загальне тіло.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

Див. [дедлайни запитів](./service#set-a-request-deadline), щоб дізнатися, як `TimeoutLayer` зберігає варіанти `WeftError`, водночас формуючи відповіді для користувацьких помилок `IntoResponse`.

## `errdefer` для очищення на шляху помилки {#errdefer-for-error-path-cleanup}

Використовуйте `errdefer` у Verum для очищення ресурсів виключно тоді, коли функція завершується з `Result.Err(...)`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## Див. також {#see-also}

- [Service / Layer / ServiceBuilder](./service) — поширення помилок крізь шари та `TimeoutLayer`.
- [Екстрактори Handler та FromRequest](./handler) — `ExtractRejection` і `JsonExtractError`.
- [Зворотний тиск і скидання навантаження](./backpressure) — `WeftError.Overloaded` та `category().is_retryable()`.
