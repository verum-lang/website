---
sidebar_position: 6
title: "Fehlermodell — IntoResponse, WeftError, ExtractRejection"
description: "Typisierte Fehler, die stets über IntoResponse gerendert werden, mit einer fünfachsigen WeftErrorCategory-Klassifikation für Retry-, Circuit-Breaker- und Lastabwurf-Middleware."
status: partial
status_detail: "core-tests/net/weft/error und die Umbrella-Suite core-tests/net/weft bestehen unter dem Interpreter und decken WeftError, WeftErrorCategory, ExtractRejection sowie IntoResponse ab; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/de/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Wefts Fehlermodell macht „jeder Fehler wird zu einer HTTP-Antwort gerendert“ zu
einem typisierten Vertrag, der zur Compile-Zeit über `IntoResponse` durchgesetzt
wird — kombiniert mit `WeftErrorCategory`, damit Resilienzschichten Ausfälle
konsistent klassifizieren.

## Schnellstart {#quick-start}

Klassifizieren Sie `WeftError`-Varianten nach Richtlinienkategorie, HTTP-Status, Wiederholbarkeit und bereinigter öffentlicher Meldung:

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

## `IntoResponse` — jeder Fehler wird gerendert {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Jeder assoziierte Typ `Handler.Error` muss `IntoResponse` implementieren. An der
Router-Grenze wandelt die Standardimplementierung von `into_route_result` einen
Anwendungsfehler in `Result.Ok(response)` um. `WeftError` überschreibt
`into_route_result`, um sich selbst als `Result.Err(self)` zu bewahren, sodass
äußere Middleware (wie `TimeoutLayer`, `RetryLayer` oder `CircuitBreakerLayer`)
eine Framework-Zeitüberschreitung oder Überlastung von einer anwendungsseitigen
`409`- oder `422`-Antwort unterscheiden kann.

Eingebaute `IntoResponse`-Implementierungen decken gängige Rückgabetypen ab:

| Typ | Gerenderte Antwort |
| --- | --- |
| `Response` | Unverändert durchgereicht |
| `StatusCode` | Leere Antwort mit diesem Status (`resp_status(code)`) |
| `Text` | `200 OK` UTF-8-Textantwort (`resp_text(text)`) |
| `()` | `200 OK` leere Antwort (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (über Routengrenzen hinweg als `Result.Err` erhalten) |
| `ExtractRejection` | `413` für `PayloadTooLarge`, `400` für alle anderen Varianten + `self.public_message()` |

## `WeftErrorCategory` — fünfachsige Richtlinientaxonomie {#wefterrorcategory-five-axis-policy-taxonomy}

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

| Variante | `Display` | `Debug` | Standardstatus | Wiederholbar | Wann |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Ja | Kapazitätserschöpfung, Zeitüberschreitung, vorübergehende Netzwerkstörung |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | Nein | Verletzung interner Invarianten, unbehandelter Zustand |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | Nein | Authentifizierungs- oder Autorisierungsfehler — niemals interne Details zurückgeben |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | Nein | Fehlerhafte Client-Eingabe oder Validierungsfehler |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Ja | Fehler eines nachgelagerten Dienstes oder Upstream-Transportfehler |

`WeftErrorCategory` implementiert `Display`, `Debug`, `PartialEq`, `Eq`,
`Copy` und `Clone`, sodass Kategorien in Logs/Metriken formatiert und direkt
mit `==` / `!=` verglichen werden können.

Middleware-Schichten in `core.net.proxy.{retry, circuit_breaker}` inspizieren `category()` direkt:

- `RetryLayer` (`core.net.proxy.retry`) wiederholt Fehler, deren
  `category().is_retryable()` `true` liefert (`ErrTransient`, `ErrUpstream`),
  sowie HTTP-`502`/`503`/`504`-Antworten bei idempotenten oder mit einem
  Idempotenzschlüssel versehenen Anfragen, und vermeidet so unnötige
  Wiederholungsversuche bei `400`-Client-Fehlern.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) zählt nur
  wiederholbare Fehler (`ErrTransient`, `ErrUpstream`) sowie
  HTTP-`502`/`503`/`504`-Antworten zum Auslösen des Schalters.

## `WeftError` — Framework-Fehler {#wefterror-framework-errors}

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

- `Timeout` wird auf `ErrTransient` / HTTP `504` abgebildet.
- `Overloaded` wird auf `ErrTransient` / HTTP `503` abgebildet.
- `Internal(detail)` wird auf `ErrPermanent` / HTTP `500` abgebildet und lässt
  `detail` bewusst aus `public_message()` weg, damit keine internen Diagnosen
  an Clients gelangen.
- `WeftError` implementiert `Display`, `Debug`, `PartialEq`, `Eq` und
  `IntoResponse`.

## `ExtractRejection` — typisierte Extraktionsfehler {#extractrejection-typed-extractor-failures}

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

`ExtractRejection` implementiert `IntoResponse` und `Debug`. `status()` bildet
`PayloadTooLarge` auf HTTP `413` und alle übrigen Varianten auf HTTP `400` ab
und formatiert strukturierte Details über `public_message()`. Beachten Sie,
dass die benannten Felder von `InvalidParam` (`name`, `value`, `expected`)
außerhalb von `core.net.weft` privat sind; externe Aufrufer matchen mit
`InvalidParam { .. }` und prüfen Diagnosen über `public_message()`.

## Muster für Anwendungsfehler {#application-error-pattern}

Definieren Sie Domänenfehler mit `IntoResponse` mithilfe der Builder aus
`core.net.weft.response_ext` (`resp_not_found`, `resp_bad_request`,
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
                // `_detail` intern protokollieren; eine generische Antwort an den Client zurückgeben.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

Siehe [Anfragefristen](./service#set-a-request-deadline) dafür, wie `TimeoutLayer`
`WeftError`-Varianten bewahrt und zugleich benutzerdefinierte
`IntoResponse`-Fehler rendert.

## `errdefer` für Bereinigung auf Fehlerpfaden {#errdefer-for-error-path-cleanup}

Verwenden Sie Verums `errdefer`, um Ressourcenbereinigung ausschließlich dann
auszuführen, wenn eine Funktion mit `Result.Err(...)` endet:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## Siehe auch {#see-also}

- [Service / Layer / ServiceBuilder](./service) — Fehlerweitergabe über Schichten hinweg und `TimeoutLayer`.
- [Handler & FromRequest-Extraktoren](./handler) — `ExtractRejection` und `JsonExtractError`.
- [Backpressure & Lastabwurf](./backpressure) — `WeftError.Overloaded` und `category().is_retryable()`.
