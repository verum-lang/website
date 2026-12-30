---
sidebar_position: 6
title: "Modelo de errores — IntoResponse, WeftError, ExtractRejection"
description: "Errores tipados que siempre se renderizan mediante IntoResponse, con la clasificación en cinco ejes WeftErrorCategory que dirige el middleware de reintentos, disyuntores y reducción de carga."
status: partial
status_detail: "core-tests/net/weft/error y la suite paraguas core-tests/net/weft pasan bajo el intérprete cubriendo WeftError, WeftErrorCategory, ExtractRejection e IntoResponse; la paridad nativa AOT se rastrea por separado."
locale: "es"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/es/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

El modelo de errores de Weft convierte «todo error se renderiza a una respuesta HTTP» en un contrato tipado exigido en tiempo de compilación mediante `IntoResponse`, emparejado con `WeftErrorCategory` para que las capas de resiliencia clasifiquen los fallos de forma coherente.

## Inicio rápido {#quick-start}

Clasifique las variantes de `WeftError` por categoría de política, estado HTTP, reintentabilidad y mensaje público redactado:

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

## `IntoResponse` — cada error se renderiza {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Todo tipo asociado `Handler.Error` debe implementar `IntoResponse`. En la frontera del enrutador, la implementación predeterminada `into_route_result` convierte un error de aplicación en `Result.Ok(response)`. `WeftError` sobrescribe `into_route_result` para preservarse como `Result.Err(self)`, de modo que el middleware exterior (como `TimeoutLayer`, `RetryLayer` o `CircuitBreakerLayer`) pueda distinguir un tiempo de espera agotado o una sobrecarga del marco de una respuesta `409` o `422` a nivel de aplicación.

Las implementaciones integradas de `IntoResponse` cubren los tipos de retorno habituales:

| Tipo | Respuesta renderizada |
| --- | --- |
| `Response` | Se deja pasar sin cambios |
| `StatusCode` | Respuesta vacía con ese código de estado (`resp_status(code)`) |
| `Text` | Respuesta de texto UTF-8 `200 OK` (`resp_text(text)`) |
| `()` | Respuesta vacía `200 OK` (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (preservado como `Result.Err` a través de fronteras de ruta) |
| `ExtractRejection` | `413` para `PayloadTooLarge`, `400` para las demás variantes + `self.public_message()` |

## `WeftErrorCategory` — taxonomía de políticas en cinco ejes {#wefterrorcategory-five-axis-policy-taxonomy}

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

| Variante | `Display` | `Debug` | Estado predeterminado | Reintentable | Cuándo |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Sí | Agotamiento de capacidad, tiempo de espera agotado, fallo transitorio de red |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | No | Violación de invariante interno, estado no manejado |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | No | Fallo de autenticación o autorización — nunca exponga detalles internos |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | No | Entrada del cliente malformada o fallo de validación |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Sí | Error de servicio descendente o fallo de transporte aguas arriba |

`WeftErrorCategory` implementa `Display`, `Debug`, `PartialEq`, `Eq`, `Copy` y `Clone`, de modo que las categorías pueden formatearse en registros/métricas y compararse directamente con `==` / `!=`.

Las capas de middleware en `core.net.proxy.{retry, circuit_breaker}` inspeccionan `category()` directamente:

- `RetryLayer` (`core.net.proxy.retry`) reintenta los errores cuyo `category().is_retryable()` es `true` (`ErrTransient`, `ErrUpstream`), así como las respuestas HTTP `502`/`503`/`504` en peticiones idempotentes o con clave de idempotencia, evitando reintentos inútiles sobre errores de cliente `400`.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) contabiliza únicamente los errores reintentables (`ErrTransient`, `ErrUpstream`) y las respuestas HTTP `502`/`503`/`504` para disparar el disyuntor.

## `WeftError` — errores del marco {#wefterror-framework-errors}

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

- `Timeout` se asigna a `ErrTransient` / HTTP `504`.
- `Overloaded` se asigna a `ErrTransient` / HTTP `503`.
- `Internal(detail)` se asigna a `ErrPermanent` / HTTP `500` y omite deliberadamente `detail` de `public_message()` para que los diagnósticos internos no se filtren a los clientes.
- `WeftError` implementa `Display`, `Debug`, `PartialEq`, `Eq` e `IntoResponse`.

## `ExtractRejection` — fallos tipados de extractores {#extractrejection-typed-extractor-failures}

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

`ExtractRejection` implementa `IntoResponse` y `Debug`. `status()` asigna `PayloadTooLarge` a HTTP `413` y todas las demás variantes a HTTP `400`, formateando detalles estructurados mediante `public_message()`. Tenga en cuenta que los campos nombrados de `InvalidParam` (`name`, `value`, `expected`) son privados fuera de `core.net.weft`; los llamadores externos coinciden con `InvalidParam { .. }` e inspeccionan los diagnósticos mediante `public_message()`.

## Patrón de errores de aplicación {#application-error-pattern}

Defina errores de dominio que implementen `IntoResponse` utilizando los constructores de `core.net.weft.response_ext` (`resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_status`, `resp_with_body_text`):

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
                // Registra `_detail` internamente; devuelve un cuerpo genérico al cliente.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

Consulte [plazos de solicitud](/es/docs/stdlib/net/weft/service#set-a-request-deadline) para ver cómo `TimeoutLayer` preserva variantes `WeftError` mientras renderiza errores `IntoResponse` personalizados.

## `errdefer` para limpieza en ruta de error {#errdefer-for-error-path-cleanup}

Use `errdefer` de Verum para ejecutar la limpieza de recursos exclusivamente cuando una función sale con `Result.Err(...)`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## Véase también {#see-also}

- [Service / Layer / ServiceBuilder](/es/docs/stdlib/net/weft/service) — propagación de errores entre capas y `TimeoutLayer`.
- [Manejadores y extractores FromRequest](/es/docs/stdlib/net/weft/handler) — `ExtractRejection` y `JsonExtractError`.
- [Contrapresión y reducción de carga](/es/docs/stdlib/net/weft/backpressure) — `WeftError.Overloaded` y `category().is_retryable()`.
