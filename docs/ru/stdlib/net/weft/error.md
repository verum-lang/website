---
sidebar_position: 6
title: "Модель ошибок — IntoResponse, WeftError, ExtractRejection"
description: "Типизированные ошибки, которые всегда преобразуются в ответ. Классификация по пяти осям (Transient / Permanent / Security / Client / Upstream) автоматически управляет политиками повторных попыток, автоматического выключателя и сброса нагрузки."
locale: "ru"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c4fa57b2eb21f0b6"
slug: "/ru/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Модель ошибок Verum делает принцип «каждая ошибка должна преобразовываться в ответ»
типизированным контрактом, а не надеждой на время выполнения.

Исходный код: `core/net/weft/error.vr`.

## `IntoResponse` — каждая ошибка преобразуется в ответ {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Тип ошибки, связанный с каждым обработчиком, реализует `IntoResponse`. На границе
маршрута реализация по умолчанию `into_route_result` возвращает сформированный им ответ.
`WeftError` переопределяет этот метод, возвращая исходную классифицированную ошибку.
Благодаря этому вызывающий код может отличить тайм-аут обработчика от ответа приложения
со статусом 409 или 422.

Встроенные реализации покрывают типовые случаи:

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

Таким образом, достаточно вернуть `Ok("hello")` из обработчика — `Text`
реализует `IntoResponse`. Возврат `Ok(())` вернёт 200 с
пустым телом. Возврат `Err(StatusCode.new(404))` вернёт 404 с
пустым телом.

## `WeftErrorCategory` — таксономия, управляющая политикой {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

Пять осей, каждая со статусом HTTP по умолчанию и признаком возможности повтора:

| Вариант | Статус по умолчанию | Повторяемая | Когда возникает |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | да | Исчерпание ёмкости, ограничение темпа, временный сбой сети. |
| `ErrPermanent` | 500 Internal Server Error | нет | Нарушение внутреннего инварианта, необработанное состояние. |
| `ErrSecurity` | 403 Forbidden | нет | Ошибка аутентификации, несоответствие возможностей — никогда не отправляется клиенту. |
| `ErrClient` | 400 Bad Request | нет | Некорректный ввод, ошибка валидации. |
| `ErrUpstream` | 502 Bad Gateway | да | Ошибка нижестоящего сервиса, тайм-аут upstream. |

Методы доступа:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Эта таксономия напрямую управляет поведением промежуточного ПО (middleware):

- `RetryLayer` читает `category()` на ошибке внутреннего сервиса.
  Повторные попытки выполняются только для `Transient` и `Upstream` — повторять ошибку
  `Client` (400) — бессмысленная трата ресурсов.
- `CircuitBreakerLayer` учитывает в доле отказов автоматического выключателя только `Transient` и `Upstream`.
  Обработчик, возвращающий `Client` 1000 раз подряд, не разомкнёт выключатель.
- `TracingLayer` и `MetricsLayer` могут снижать подробность логирования для ошибок
  `Client` (ожидаемых) и усиливать для ошибок `Permanent`
  (всегда важных).

## `WeftError` — базовая ошибка для внутренних сбоев фреймворка {#wefterror-base-error-for-framework-internal-failures}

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

Каждый вариант имеет:

- `category()`, отображающий ошибку в одно из пяти значений `WeftErrorCategory`
  (например, `Timeout` — это `ErrTransient`, а `Internal` — `ErrPermanent`).
- `status()`, возвращающий конкретный `StatusCode` (например, `Timeout` —
  504, `Overloaded` — 503).
- `public_message()` — безопасное для отправки сообщение в тело
  ответа. Внутренние ошибки намеренно **не** включают причину для
  разработчика в публичное сообщение.
- Реализацию `IntoResponse`, которая отправляет клиенту `status()` вместе с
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

## `ExtractRejection` — типизированные ошибки экстракторов {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

Тип `Rejection` каждого экстрактора — это либо `ExtractRejection` напрямую,
либо другой тип, реализующий `IntoResponse`. Отображения по умолчанию:

- `PayloadTooLarge` -> 413
- всё остальное -> 400

`public_message()` форматирует структурированные данные в
человекочитаемое сообщение: ``parameter `id` = `abc` is not a valid integer``.

## Шаблон прикладных ошибок {#application-error-pattern}

Типичное приложение определяет собственную таксономию поверх ошибок
фреймворка:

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
                // В журнал: полная детализация.
                Logger.error(f"internal: {msg}");
                // Клиенту: минимум информации.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

Обработчики возвращают `Result<T, ApiError>`. Компилятор проверяет, что каждый путь
возвращает либо `Ok(T)` (который реализует `IntoResponse` через `T`),
либо `Err(ApiError)` (который реализует его через приведённую выше реализацию).
Пути, который не преобразуется в ответ, не существует.

## Цепочки ошибок и источник {#error-chains-and-source}

Будущее расширение добавит `Error` как протокол первого класса:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
};
```

`source()` обеспечивает цепочку причин — `HandlerError -> RepositoryError ->
DbError -> IoError`. Промежуточное ПО логирования разворачивает всю цепочку
в структурированную JSON-запись; клиент видит только верхнеуровневое
`public_message()`.

Слой дедлайна запроса сохраняет вариант `WeftError` обработчика и его полезную нагрузку. Для пользовательской ошибки он вызывает `IntoResponse.into_route_result`. Реализация по умолчанию возвращает ответ, сформированный `into_response`, включая его HTTP-статус. Истёкший запрос порождает `WeftError.Timeout`. [Дедлайны запросов](./service#set-a-request-deadline)

## `errdefer` — очистка на пути ошибки {#errdefer-error-path-cleanup}

Выражение `errdefer` в Verum регистрирует блок, который выполняется только в том случае, если функция
возвращает `Err`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // очистка только при ошибке
    let data = conn.query().await?;
    pool.release(conn);                   // обычный путь
    Ok(data)
}
```

Weft использует это на горячих путях (получить буфер -> `errdefer` освобождения ->
использовать -> освободить при успехе). Никакого шаблонного кода с `try-finally` не требуется.

## Статус {#status}

- **Реализация**: завершена.
- **Соответствие**: тест `error_shape` проходит.
- **Этап**: 1-й закрыт; протокол `Error` первого класса с `source()`
  / `backtrace()` запланирован на 6-й этап.

## Связанная документация {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — прохождение ошибок через композицию слоёв.
- [Обработчики и экстракторы](./handler) — `ExtractRejection` как типизированная ошибка экстрактора.
- [Противодавление (Backpressure)](./backpressure) — использует `category().is_retryable()`.
