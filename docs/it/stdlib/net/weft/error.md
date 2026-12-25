---
sidebar_position: 6
title: Modello degli errori — IntoResponse, WeftError, ExtractRejection
description: Errori tipizzati che producono sempre una risposta. La classificazione su cinque assi (Transient / Permanent / Security / Client / Upstream) guida automaticamente le politiche di retry, circuit-breaker e load shedding.
locale: "it"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "7dc7be8ddb77d1c2"
slug: "/it/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Il modello degli errori di Verum rende «ogni errore deve produrre una risposta»
un contratto tipizzato, non una speranza a runtime.

Sorgente: `core/net/weft/error.vr`.

## `IntoResponse` — ogni errore produce una risposta {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

L'errore associato di ciascun handler implementa `IntoResponse`. Al confine della
rotta, il metodo predefinito `into_route_result` restituisce la propria risposta renderizzata.
`WeftError` sovrascrive tale metodo per restituire l'errore classificato originale.
Un chiamante può quindi distinguere un timeout dell'handler da una risposta applicativa
con stato 409 o 422.

Le implementazioni integrate coprono i casi comuni:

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

Quindi restituire `Ok("hello")` da un handler è sufficiente — `Text`
implementa `IntoResponse`. Restituire `Ok(())` produce 200 con
corpo vuoto. Restituire `Err(StatusCode.new(404))` produce 404 con
corpo vuoto.

## `WeftErrorCategory` — tassonomia che guida le policy {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

Cinque assi, ciascuno con uno stato HTTP predefinito e un flag di ripetibilità (retry):

| Variante | Stato predefinito | Ripetibile | Quando |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | sì | Esaurimento della capacità, pacing, disturbo transitorio di rete. |
| `ErrPermanent` | 500 Internal Server Error | no | Violazione di invariante interna, stato non gestito. |
| `ErrSecurity` | 403 Forbidden | no | Fallimento di autenticazione, mancata corrispondenza di capability — mai esporre al client. |
| `ErrClient` | 400 Bad Request | no | Input malformato, validazione fallita. |
| `ErrUpstream` | 502 Bad Gateway | sì | Errore del servizio a valle, timeout upstream. |

Metodi di accesso:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Questa tassonomia guida direttamente il comportamento del middleware:

- `RetryLayer` legge `category()` sull'errore del servizio interno.
  Solo `Transient` e `Upstream` vengono riprovati — riprovare un
  errore `Client` (400) è uno spreco insensato di capacità.
- `CircuitBreakerLayer` conteggia solo `Transient` e `Upstream`
  nel tasso di fallimento del breaker. Un handler che solleva
  `Client` 1000 volte di seguito non fa scattare il breaker.
- `TracingLayer` e `MetricsLayer` possono attenuare la verbosità degli
  errori `Client` (attesi) e amplificare gli errori `Permanent`
  (sempre rilevanti).

## `WeftError` — errore base per guasti interni al framework {#wefterror-base-error-for-framework-internal-failures}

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

Ogni variante ha:

- Un metodo `category()` che mappa a uno dei cinque valori di `WeftErrorCategory`
  (ad es. `Timeout` è `ErrTransient`, `Internal` è `ErrPermanent`).
- Un metodo `status()` che restituisce uno `StatusCode` specifico (ad es. `Timeout` è
  504, `Overloaded` è 503).
- Un metodo `public_message()` — il messaggio sicuro da esporre per il corpo della
  risposta. Gli errori interni deliberatamente **non** includono la
  motivazione lato sviluppatore nel messaggio pubblico.
- Un'implementazione di `IntoResponse` che invia `status()` insieme a
  `public_message()` al client.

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

## `ExtractRejection` — errori tipizzati degli estrattori {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

Il `Rejection` di ogni estrattore è direttamente `ExtractRejection`
oppure un altro tipo che implementa `IntoResponse`. Mappature predefinite:

- `PayloadTooLarge` -> 413
- tutto il resto -> 400

`public_message()` formatta il dettaglio strutturato in un
messaggio leggibile: `` parameter `id` = `abc` is not a valid integer ``.

## Pattern per errori applicativi {#application-error-pattern}

Un'applicazione tipica definisce la propria tassonomia sopra gli errori del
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
                // Nel log: dettaglio completo.
                Logger.error(f"internal: {msg}");
                // Al client: minimo indispensabile.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

Gli handler restituiscono `Result<T, ApiError>`. Il compilatore verifica che ogni percorso
restituisca `Ok(T)` (che implementa `IntoResponse` tramite `T`)
oppure `Err(ApiError)` (che lo implementa tramite la `implement` sopra).
Non esiste alcun percorso che non produca una risposta.

## Catene di errori e sorgente {#error-chains-and-source}

Un miglioramento futuro aggiunge `Error` come protocollo di prima classe:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
}
```

`source()` fornisce la catena — `HandlerError -> RepositoryError ->
DbError -> IoError`. Il middleware di logging svolge l'intera catena
in un record JSON strutturato; il client vede solo il `public_message()`
di livello superiore.

Il layer di scadenza delle richieste preserva la variante `WeftError` e il payload dell'handler. Per un errore personalizzato, chiama `IntoResponse.into_route_result`. L'implementazione predefinita restituisce la risposta prodotta da `into_response`, incluso il relativo stato HTTP. Una richiesta scaduta produce `WeftError.Timeout`. [Scadenze delle richieste](./service#set-a-request-deadline)

## `errdefer` — pulizia sul percorso di errore {#errdefer-error-path-cleanup}

`errdefer` di Verum registra un blocco che viene eseguito solo se la funzione
restituisce `Err`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // pulizia solo in caso di errore
    let data = conn.query().await?;
    pool.release(conn);                   // percorso normale
    Ok(data)
}
```

Weft lo usa sui percorsi critici (acquisisci buffer -> `errdefer` rilascia ->
usa -> rilascia in caso di successo). Nessun boilerplate `try-finally` necessario.

## Stato {#status}

- **Implementazione**: completa per `WeftError`; un protocollo `Error` di prima
  classe con `source()` e `backtrace()` non è ancora implementato.
- **Conformità**: test `error_shape` superato.

## Documentazione correlata {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — il flusso degli errori attraverso la composizione dei layer.
- [Handler ed estrattori](./handler) — `ExtractRejection` è l'errore tipizzato degli estrattori.
- [Contropressione](./backpressure) — usa `category().is_retryable()`.
