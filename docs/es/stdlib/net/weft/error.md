---
sidebar_position: 6
title: "Modelo de errores — IntoResponse, WeftError, ExtractRejection"
description: "Errores tipados que siempre se renderizan. La clasificación en cinco ejes (Transient / Permanent / Security / Client / Upstream) controla automáticamente las políticas de reintentos, disyuntores (circuit breakers) y reducción de carga."
locale: "es"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c4fa57b2eb21f0b6"
slug: "/es/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

El modelo de errores de Verum convierte el principio de «todo error debe renderizarse en una respuesta»
en un contrato tipado, no en una esperanza en tiempo de ejecución.

Fuente: `core/net/weft/error.vr`.

## `IntoResponse` — cada error se renderiza {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

El error asociado de cada manejador implementa `IntoResponse`. En el límite de la
ruta, la implementación predeterminada `into_route_result` devuelve su respuesta renderizada.
`WeftError` sobrescribe ese método para devolver el error clasificado original.
Por lo tanto, quien llama puede distinguir un tiempo de espera agotado del manejador de una respuesta
de aplicación con estado 409 o 422.

Las implementaciones integradas cubren los casos comunes:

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

Así que basta con devolver `Ok("hello")` desde un manejador: `Text`
implementa `IntoResponse`. Devolver `Ok(())` devuelve 200 con
cuerpo vacío. Devolver `Err(StatusCode.new(404))` devuelve 404 con
un cuerpo vacío.

## `WeftErrorCategory` — taxonomía que dirige las políticas {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

Cinco ejes, cada uno con un estado HTTP predeterminado y un bit de reintentabilidad:

| Variante | Estado predeterminado | Reintentable | Cuándo |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | sí | Agotamiento de capacidad, limitación de ritmo, fallo de red transitorio. |
| `ErrPermanent` | 500 Internal Server Error | no | Violación de invariante interno, estado no manejado. |
| `ErrSecurity` | 403 Forbidden | no | Fallo de autenticación, discordancia de capacidades — nunca reflejar al cliente. |
| `ErrClient` | 400 Bad Request | no | Entrada mal formada, fallo de validación. |
| `ErrUpstream` | 502 Bad Gateway | sí | Error de servicio descendente, tiempo de espera agotado en upstream. |

Descriptores de acceso:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Esta taxonomía dirige directamente el comportamiento del middleware:

- `RetryLayer` lee `category()` sobre el error del servicio interno.
  Solo se reintentan `Transient` y `Upstream`: reintentar un
  error `Client` (400) es un desperdicio de capacidad sin sentido.
- `CircuitBreakerLayer` solo contabiliza `Transient` y `Upstream`
  para la tasa de fallos del disyuntor. Un manejador que devuelva
  `Client` 1000 veces seguidas no dispara el disyuntor.
- `TracingLayer` y `MetricsLayer` pueden atenuar la verbosidad de
  los errores `Client` (esperados) y amplificar los errores `Permanent`
  (siempre relevantes).

## `WeftError` — error base para fallos internos del framework {#wefterror-base-error-for-framework-internal-failures}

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

Cada variante tiene:

- Un método `category()` que asigna a uno de los cinco valores de `WeftErrorCategory`
  (p. ej., `Timeout` es `ErrTransient`, `Internal` es `ErrPermanent`).
- Un método `status()` que devuelve un `StatusCode` específico (p. ej., `Timeout` es
  504, `Overloaded` es 503).
- Un método `public_message()` — el mensaje seguro para exponer en el cuerpo
  de la respuesta. Los errores internos deliberadamente **no** incluyen el
  motivo del lado del desarrollador en el mensaje público.
- Una implementación de `IntoResponse` que envía `status()` junto con
  `public_message()` al cliente.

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

## `ExtractRejection` — errores tipados de extractores {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

El tipo `Rejection` de cada extractor es directamente `ExtractRejection`
u otro tipo que implemente `IntoResponse`. Correspondencias predeterminadas:

- `PayloadTooLarge` -> 413
- todo lo demás -> 400

`public_message()` da formato al detalle estructurado en un
mensaje legible por humanos: `parameter \`id\` = \`abc\` is not a valid integer`.

## Patrón de errores de aplicación {#application-error-pattern}

Una aplicación típica define su propia taxonomía sobre los errores del
framework:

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
                // Al registro: detalle completo.
                Logger.error(f"internal: {msg}");
                // Al cliente: mínimo.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

Los manejadores devuelven `Result<T, ApiError>`. El compilador verifica que cada ruta
devuelva `Ok(T)` (que implementa `IntoResponse` a través de `T`)
o `Err(ApiError)` (que lo implementa mediante la implementación anterior).
No existe ninguna ruta que no se renderice.

## Cadenas de errores y origen {#error-chains-and-source}

Una mejora futura añade `Error` como protocolo de primera clase:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
};
```

`source()` proporciona la cadena — `HandlerError -> RepositoryError ->
DbError -> IoError`. El middleware de registro desenrolla toda la cadena
en un registro JSON estructurado; el cliente solo ve el `public_message()`
de nivel superior.

La capa de plazo límite de petición preserva la variante `WeftError` y la carga útil de un manejador. Para un error personalizado, invoca `IntoResponse.into_route_result`. La implementación predeterminada devuelve la respuesta producida por `into_response`, incluido su estado HTTP. Una petición expirada produce `WeftError.Timeout`. [Plazos límite de petición](./service#set-a-request-deadline)

## `errdefer` — limpieza en rutas de error {#errdefer-error-path-cleanup}

`errdefer` en Verum registra un bloque que se ejecuta únicamente si la función
devuelve `Err`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // limpieza solo en caso de error
    let data = conn.query().await?;
    pool.release(conn);                   // ruta normal
    Ok(data)
}
```

Weft usa esto en rutas críticas (adquirir búfer -> errdefer liberar ->
usar -> liberar en caso de éxito). No se necesita código repetitivo `try-finally`.

## Estado {#status}

- **Implementación**: completa.
- **Conformidad**: la prueba `error_shape` pasa.
- **Fase**: 1 cerrada; el protocolo `Error` de primera clase con `source()`
  / `backtrace()` es un seguimiento de la Fase 6.

## Documentación relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — el error fluye a través de la composición de capas.
- [Manejador y extractores](./handler) — `ExtractRejection` es el error tipado de los extractores.
- [Contrapresión](./backpressure) — utiliza `category().is_retryable()`.
