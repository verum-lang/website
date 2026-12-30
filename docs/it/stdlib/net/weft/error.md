---
sidebar_position: 6
title: Modello degli errori — IntoResponse, WeftError, ExtractRejection
description: Errori tipizzati che producono sempre una risposta tramite IntoResponse, con la classificazione su cinque assi WeftErrorCategory a guida dei middleware di retry, circuit-breaker e load shedding.
status: partial
status_detail: "core-tests/net/weft/error e la suite ombrello core-tests/net/weft passano sotto l'interprete coprendo WeftError, WeftErrorCategory, ExtractRejection e IntoResponse; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/it/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Il modello degli errori di Weft rende «ogni errore produce una risposta HTTP»
un contratto tipizzato imposto a tempo di compilazione tramite `IntoResponse`,
abbinato a `WeftErrorCategory` affinché i livelli di resilienza classifichino i
guasti in modo uniforme.

## Avvio rapido {#quick-start}

Classifica le varianti di `WeftError` per categoria di policy, stato HTTP, ripetibilità e messaggio pubblico oscurato:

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

## `IntoResponse` — ogni errore produce una risposta {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Ogni tipo associato `Handler.Error` deve implementare `IntoResponse`. Al
confine del router, l'implementazione predefinita di `into_route_result`
converte un errore applicativo in `Result.Ok(response)`. `WeftError`
sovrascrive `into_route_result` per preservarsi come `Result.Err(self)` così
che i middleware esterni (come `TimeoutLayer`, `RetryLayer` o
`CircuitBreakerLayer`) possano distinguere un timeout o sovraccarico del
framework da una risposta applicativa `409` o `422`.

Le implementazioni integrate di `IntoResponse` coprono i tipi di ritorno comuni:

| Tipo | Risposta resa |
| --- | --- |
| `Response` | Passata inalterata |
| `StatusCode` | Risposta vuota con tale stato (`resp_status(code)`) |
| `Text` | Risposta testuale UTF-8 `200 OK` (`resp_text(text)`) |
| `()` | Risposta vuota `200 OK` (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (preservato come `Result.Err` oltre i confini di route) |
| `ExtractRejection` | `413` per `PayloadTooLarge`, `400` per le altre varianti + `self.public_message()` |

## `WeftErrorCategory` — tassonomia di policy su cinque assi {#wefterrorcategory-five-axis-policy-taxonomy}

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

| Variante | `Display` | `Debug` | Stato predefinito | Ripetibile | Quando |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Sì | Esaurimento capacità, timeout, anomalia transitoria di rete |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | No | Violazione di invariante interno, stato non gestito |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | No | Errore di autenticazione o autorizzazione — non riflettere mai dettagli interni |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | No | Input del client malformato o convalida fallita |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Sì | Errore di un servizio downstream o guasto del trasporto upstream |

`WeftErrorCategory` implementa `Display`, `Debug`, `PartialEq`, `Eq`, `Copy` e `Clone`, consentendo di formattare le categorie in log/metriche e confrontarle direttamente con `==` / `!=`.

I livelli middleware in `core.net.proxy.{retry, circuit_breaker}` ispezionano direttamente `category()`:

- `RetryLayer` (`core.net.proxy.retry`) riprova gli errori il cui `category().is_retryable()` è
  `true` (`ErrTransient`, `ErrUpstream`), nonché le risposte HTTP `502`/`503`/`504`
  sulle richieste idempotenti o dotate di chiave di idempotenza, evitando ripetizioni inutili sugli
  errori client `400`.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) conteggia solo gli errori ripetibili (`ErrTransient`,
  `ErrUpstream`) e le risposte HTTP `502`/`503`/`504` ai fini dell'apertura del
  circuit breaker.

## `WeftError` — errori del framework {#wefterror-framework-errors}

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

- `Timeout` mappa su `ErrTransient` / HTTP `504`.
- `Overloaded` mappa su `ErrTransient` / HTTP `503`.
- `Internal(detail)` mappa su `ErrPermanent` / HTTP `500` e omette
  deliberatamente `detail` da `public_message()` affinché la diagnostica interna
  non trapeli verso i client.
- `WeftError` implementa `Display`, `Debug`, `PartialEq`, `Eq` e `IntoResponse`.

## `ExtractRejection` — fallimenti tipizzati degli estrattori {#extractrejection-typed-extractor-failures}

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

`ExtractRejection` implementa `IntoResponse` e `Debug`. `status()` mappa `PayloadTooLarge` su HTTP `413` e tutte le altre
varianti su HTTP `400`, formattando i dettagli strutturati tramite
`public_message()`. Nota che i campi con nome di `InvalidParam` (`name`, `value`, `expected`) sono privati al di fuori di `core.net.weft`; i chiamanti esterni eseguono il pattern matching con `InvalidParam { .. }` e ispezionano la diagnostica tramite `public_message()`.

## Pattern per errori applicativi {#application-error-pattern}

Definisci errori di dominio che implementano `IntoResponse` utilizzando i
builder di `core.net.weft.response_ext` (`resp_not_found`, `resp_bad_request`,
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
                // Registra `_detail` internamente; restituisci un body generico al client.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

Vedi [scadenze delle richieste](./service#set-a-request-deadline) per il modo in
cui `TimeoutLayer` preserva le varianti `WeftError` rendendo al contempo gli
errori `IntoResponse` personalizzati.

## `errdefer` per la pulizia sui percorsi d'errore {#errdefer-for-error-path-cleanup}

Usa `errdefer` di Verum per eseguire la pulizia delle risorse esclusivamente
quando una funzione esce con `Result.Err(...)`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## Vedi anche {#see-also}

- [Service / Layer / ServiceBuilder](./service) — propagazione degli errori tra layer e `TimeoutLayer`.
- [Handler ed estrattori FromRequest](./handler) — `ExtractRejection` e `JsonExtractError`.
- [Backpressure e load shedding](./backpressure) — `WeftError.Overloaded` e `category().is_retryable()`.
