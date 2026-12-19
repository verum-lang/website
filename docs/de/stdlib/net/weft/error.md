---
sidebar_position: 6
title: Fehlermodell — IntoResponse, WeftError, ExtractRejection
description: Typisierte Fehler, die immer eine Antwort liefern. Eine fünfachsige Klassifikation (Transient / Permanent / Security / Client / Upstream) steuert Wiederholungsversuche, Circuit-Breaker und Lastabwurf automatisch.
locale: "de"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "75fcad402a6a71d2"
slug: "/de/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Verums Fehlermodell macht „jeder Fehler muss eine Antwort liefern“ zu einem
typisierten Vertrag statt zu einer bloßen Laufzeithoffnung.

Quelle: `core/net/weft/error.vr`.

## `IntoResponse` — jeder Fehler wird gerendert {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Der assoziierte Fehler jedes Handlers implementiert `IntoResponse`. An der
Routengrenze gibt das Standardverhalten von `into_route_result` die gerenderte
Antwort zurück. `WeftError` überschreibt diese Methode, um den ursprünglichen
klassifizierten Fehler zurückzugeben. Ein Aufrufer kann daher einen
Handler-Timeout von einer Anwendungsantwort mit Status 409 oder 422
unterscheiden.

Eingebaute Implementierungen decken die häufigsten Fälle ab:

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

Es genügt also, `Ok("hello")` aus einem Handler zurückzugeben — `Text`
implementiert `IntoResponse`. `Ok(())` gibt 200 mit leerem Body zurück.
`Err(StatusCode.new(404))` gibt 404 mit leerem Body zurück.

## `WeftErrorCategory` — Taxonomie zur Richtliniensteuerung {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

Fünf Achsen, jeweils mit einem Standard-HTTP-Status und einem Wiederholbarkeits-Bit:

| Variante | Standardstatus | Wiederholbar | Wann |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | ja | Kapazitätserschöpfung, Pacing, vorübergehende Netzwerkstörung. |
| `ErrPermanent` | 500 Internal Server Error | nein | Interne Invariantenverletzung, unbehandelter Zustand. |
| `ErrSecurity` | 403 Forbidden | nein | Authentifizierungsfehler, Capability-Abweichung — niemals an den Client zurückspiegeln. |
| `ErrClient` | 400 Bad Request | nein | Fehlerhafte Eingabe, Validierungsfehler. |
| `ErrUpstream` | 502 Bad Gateway | ja | Fehler im nachgelagerten Dienst, Upstream-Timeout. |

Zugriffsmethoden:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Diese Taxonomie steuert direkt das Verhalten von Middleware:

- `RetryLayer` liest `category()` auf dem Fehler des inneren Services.
  Nur `Transient` und `Upstream` werden wiederholt — das Wiederholen eines
  `Client`-Fehlers (400) ist eine sinnlose Verschwendung von Kapazität.
- `CircuitBreakerLayer` zählt nur `Transient` und `Upstream` für die
  Fehlerrate des Breakers. Ein Handler, der 1000-mal hintereinander `Client`
  auslöst, löst den Breaker nicht aus.
- `TracingLayer` und `MetricsLayer` können die Ausführlichkeit von
  `Client`-Fehlern (erwartet) verringern und `Permanent`-Fehler (immer
  relevant) hervorheben.

## `WeftError` — Basisfehler für Framework-interne Fehler {#wefterror-base-error-for-framework-internal-failures}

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

Jede Variante besitzt:

- Eine Methode `category()`, die auf einen der fünf Werte von
  `WeftErrorCategory` abbildet (z. B. ist `Timeout` `ErrTransient`, `Internal`
  ist `ErrPermanent`).
- Eine Methode `status()`, die einen spezifischen `StatusCode` zurückgibt
  (z. B. 504 für `Timeout`, 503 für `Overloaded`).
- Eine Methode `public_message()` — die sicher auszugebende Meldung für den
  Antwort-Body. Interne Fehler enthalten in der öffentlichen Meldung bewusst
  **nicht** den entwicklerseitigen Grund.
- Eine `IntoResponse`-Implementierung, die `status()` plus `public_message()`
  an den Client sendet.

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

## `ExtractRejection` — typisierte Extraktorfehler {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

Der `Rejection`-Typ jedes Extraktors ist entweder direkt `ExtractRejection`
oder ein anderer Typ, der `IntoResponse` implementiert. Standardzuordnungen:

- `PayloadTooLarge` -> 413
- alles andere -> 400

`public_message()` formatiert die strukturierten Details zu einer
menschenlesbaren Meldung: `` parameter `id` = `abc` is not a valid integer ``.

## Muster für Anwendungsfehler {#application-error-pattern}

Eine typische Anwendung definiert ihre eigene Taxonomie auf Basis der
Framework-Fehler:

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
                // Ins Log: vollständige Details.
                Logger.error(f"internal: {msg}");
                // An den Client: Minimum.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

Handler geben `Result<T, ApiError>` zurück. Der Compiler prüft, dass jeder
Pfad entweder `Ok(T)` (was über `T` `IntoResponse` implementiert) oder
`Err(ApiError)` (was es über obige Implementierung erfüllt) zurückgibt. Es gibt
keinen Pfad, der keine Antwort erzeugt.

## Fehlerketten und Ursache {#error-chains-and-source}

Eine künftige Erweiterung fügt `Error` als erstklassiges Protokoll hinzu:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
};
```

`source()` liefert die Kette — `HandlerError -> RepositoryError ->
DbError -> IoError`. Die Logging-Middleware rollt die gesamte Kette in einen
strukturierten JSON-Datensatz auf; der Client sieht nur das oberste
`public_message()`.

Der Request-Deadline-Layer bewahrt die `WeftError`-Variante und Payload eines
Handlers. Bei einem benutzerdefinierten Fehler ruft er
`IntoResponse.into_route_result` auf. Die Standardimplementierung gibt die
von `into_response` erzeugte Antwort einschließlich ihres HTTP-Status zurück.
Eine abgelaufene Anfrage erzeugt `WeftError.Timeout`. [Anfrage-Fristen](./service#set-a-request-deadline)

## `errdefer` — Bereinigung auf dem Fehlerpfad {#errdefer-error-path-cleanup}

Verums `errdefer` registriert einen Block, der nur ausgeführt wird, wenn die
Funktion `Err` zurückgibt:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // Bereinigung nur im Fehlerfall
    let data = conn.query().await?;
    pool.release(conn);                   // Normalpfad
    Ok(data)
}
```

Weft nutzt dies auf heißen Pfaden (Puffer anfordern -> `errdefer` Freigabe ->
verwenden -> bei Erfolg freigeben). Kein `try-finally`-Boilerplate nötig.

## Status {#status}

- **Implementierung**: vollständig.
- **Konformität**: `error_shape`-Test bestanden.
- **Phase**: 1 abgeschlossen; das erstklassige `Error`-Protokoll mit `source()`
  / `backtrace()` ist ein Folgeschritt in Phase 6.

## Weiterführende Dokumentation {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — Fehlerfluss durch Layer-Komposition.
- [Handler & Extraktoren](./handler) — `ExtractRejection` ist der typisierte Extraktorfehler.
- [Backpressure](./backpressure) — nutzt `category().is_retryable()`.
