---
sidebar_position: 6
title: "Модель ошибок — IntoResponse, WeftError, ExtractRejection"
description: "Типизированные ошибки, которые всегда преобразуются в HTTP-ответ, с классификацией по пяти осям WeftErrorCategory, управляющей политиками повторов, автоматического выключателя и сброса нагрузки."
status: partial
status_detail: "core-tests/net/weft/error и зонтичный набор core-tests/net/weft проходят в интерпретаторе, покрывая WeftError, WeftErrorCategory, ExtractRejection и IntoResponse; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/ru/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Модель ошибок Weft превращает принцип «каждая ошибка преобразуется в
HTTP-ответ» в типизированный контракт, проверяемый на этапе компиляции через
`IntoResponse`, в паре с `WeftErrorCategory`, чтобы слои отказоустойчивости
классифицировали сбои единообразно.

## Быстрый старт {#quick-start}

Классифицируйте варианты `WeftError` по категории политики, HTTP-статусу, возможности повтора и отредактированному публичному сообщению:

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

## `IntoResponse` — каждая ошибка преобразуется в ответ {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Каждый ассоциированный тип `Handler.Error` обязан реализовывать
`IntoResponse`. На границе маршрутизатора реализация по умолчанию
`into_route_result` преобразует ошибку приложения в `Result.Ok(response)`.
`WeftError` переопределяет `into_route_result`, сохраняя себя как
`Result.Err(self)`, чтобы внешние слои промежуточного ПО (такие как
`TimeoutLayer`, `RetryLayer` или `CircuitBreakerLayer`) могли отличать таймаут
или перегрузку фреймворка от ответа уровня приложения `409` или `422`.

Встроенные реализации `IntoResponse` покрывают распространённые типы возврата:

| Тип | Формируемый ответ |
| --- | --- |
| `Response` | Передаётся без изменений |
| `StatusCode` | Пустой ответ с этим статусом (`resp_status(code)`) |
| `Text` | Текстовый ответ UTF-8 `200 OK` (`resp_text(text)`) |
| `()` | Пустой ответ `200 OK` (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (сохраняется как `Result.Err` через границы маршрутов) |
| `ExtractRejection` | `413` для `PayloadTooLarge`, `400` для остальных вариантов + `self.public_message()` |

## `WeftErrorCategory` — пятиосевая таксономия политик {#wefterrorcategory-five-axis-policy-taxonomy}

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

| Вариант | `Display` | `Debug` | Статус по умолчанию | Повторяема | Когда возникает |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Да | Исчерпание ёмкости, таймаут, кратковременный сбой сети |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | Нет | Нарушение внутреннего инварианта, необработанное состояние |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | Нет | Ошибка аутентификации или авторизации — никогда не раскрывайте внутренние подробности |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | Нет | Некорректный клиентский ввод или ошибка валидации |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Да | Ошибка нижестоящего сервиса или сбой транспорта upstream |

`WeftErrorCategory` реализует `Display`, `Debug`, `PartialEq`, `Eq`, `Copy` и
`Clone`, поэтому категории можно форматировать в журналах и метриках и
напрямую сравнивать с помощью `==` / `!=`.

Слои промежуточного ПО в `core.net.proxy.{retry, circuit_breaker}` проверяют `category()` напрямую:

- `RetryLayer` (`core.net.proxy.retry`) повторяет ошибки, для которых `category().is_retryable()`
  равно `true` (`ErrTransient`, `ErrUpstream`), а также ответы HTTP `502`/`503`/`504`
  для идемпотентных запросов или запросов с ключом идемпотентности, избегая бессмысленных повторов
  при клиентских ошибках `400`.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) учитывает только повторяемые ошибки (`ErrTransient`,
  `ErrUpstream`) и ответы HTTP `502`/`503`/`504` для размыкания автоматического
  выключателя.

## `WeftError` — ошибки фреймворка {#wefterror-framework-errors}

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

- `Timeout` отображается в `ErrTransient` / HTTP `504`.
- `Overloaded` отображается в `ErrTransient` / HTTP `503`.
- `Internal(detail)` отображается в `ErrPermanent` / HTTP `500` и намеренно
  исключает `detail` из `public_message()`, чтобы внутренняя диагностика не
  утекала клиентам.
- `WeftError` реализует `Display`, `Debug`, `PartialEq`, `Eq` и `IntoResponse`.

## `ExtractRejection` — типизированные ошибки экстракторов {#extractrejection-typed-extractor-failures}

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

`ExtractRejection` реализует `IntoResponse` и `Debug`. `status()` отображает `PayloadTooLarge` в HTTP `413`, а все остальные
варианты — в HTTP `400`, форматируя структурированные детали через
`public_message()`. Учтите, что именованные поля `InvalidParam` (`name`, `value`, `expected`) приватны за пределами `core.net.weft`; внешний код сопоставляет этот вариант через `InvalidParam { .. }` и получает диагностику с помощью `public_message()`.

## Шаблон ошибок приложения {#application-error-pattern}

Определяйте доменные ошибки, реализующие `IntoResponse`, с помощью строителей
из `core.net.weft.response_ext` (`resp_not_found`, `resp_bad_request`,
`resp_internal_error`, `resp_status`, `resp_with_body_text`):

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
                // Запишите `_detail` во внутренний журнал; клиенту верните общее сообщение.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

Как `TimeoutLayer` сохраняет варианты `WeftError`, одновременно преобразуя
пользовательские ошибки `IntoResponse`, смотрите в разделе
[дедлайны запросов](./service#set-a-request-deadline).

## `errdefer` для очистки на пути ошибки {#errdefer-for-error-path-cleanup}

Используйте `errdefer` языка Verum, чтобы выполнять очистку ресурсов
исключительно при выходе функции с `Result.Err(...)`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## См. также {#see-also}

- [Service / Layer / ServiceBuilder](./service) — распространение ошибок через слои и `TimeoutLayer`.
- [Обработчики и экстракторы FromRequest](./handler) — `ExtractRejection` и `JsonExtractError`.
- [Обратное давление и сброс нагрузки](./backpressure) — `WeftError.Overloaded` и `category().is_retryable()`.
