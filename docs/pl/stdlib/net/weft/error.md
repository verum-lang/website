---
sidebar_position: 6
title: "Model błędów — IntoResponse, WeftError, ExtractRejection"
description: "Typowane błędy, które zawsze renderują się przez IntoResponse, z pięcioosiową klasyfikacją WeftErrorCategory sterującą warstwami ponowień, wyłącznika automatycznego oraz zrzucania obciążenia."
status: partial
status_detail: "core-tests/net/weft/error oraz zestaw zbiorczy core-tests/net/weft przechodzą w interpreterze, obejmując WeftError, WeftErrorCategory, ExtractRejection oraz IntoResponse; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/pl/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Model błędów Weft czyni zasadę „każdy błąd renderuje się do odpowiedzi HTTP”
typowanym kontraktem egzekwowanym w czasie kompilacji poprzez `IntoResponse`, w
połączeniu z `WeftErrorCategory`, dzięki czemu warstwy odporności klasyfikują
awarie w spójny sposób.

## Szybki start {#quick-start}

Sklasyfikuj warianty `WeftError` według kategorii polityki, statusu HTTP, możliwości ponowienia oraz zanonimizowanego komunikatu publicznego:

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

## `IntoResponse` — każdy błąd się renderuje {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Każdy typ stowarzyszony `Handler.Error` musi implementować `IntoResponse`. Na
granicy rutera domyślna metoda `into_route_result` konwertuje błąd aplikacji
na `Result.Ok(response)`. `WeftError` nadpisuje `into_route_result`, aby
zachować samą siebie jako `Result.Err(self)`, dzięki czemu zewnętrzne warstwy
pośredniczące (takie jak `TimeoutLayer`, `RetryLayer` czy `CircuitBreakerLayer`)
mogą odróżnić przekroczenie czasu lub przeciążenie szkieletu od odpowiedzi
aplikacji ze statusem `409` lub `422`.

Wbudowane implementacje `IntoResponse` obejmują typowe typy zwracane:

| Typ | Wyrenderowana odpowiedź |
| --- | --- |
| `Response` | Przekazana bez zmian |
| `StatusCode` | Pusta odpowiedź o tym kodzie statusu (`resp_status(code)`) |
| `Text` | Odpowiedź tekstowa UTF-8 `200 OK` (`resp_text(text)`) |
| `()` | Pusta odpowiedź `200 OK` (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (zachowane jako `Result.Err` przez granice tras) |
| `ExtractRejection` | `413` dla `PayloadTooLarge`, `400` dla pozostałych wariantów + `self.public_message()` |

## `WeftErrorCategory` — pięcioosiowa taksonomia polityk {#wefterrorcategory-five-axis-policy-taxonomy}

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

| Wariant | `Display` | `Debug` | Domyślny status | Ponawialny | Kiedy występuje |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Tak | Wyczerpanie pojemności, przekroczenie czasu, przejściowy problem sieciowy |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | Nie | Naruszenie wewnętrznego niezmiennika, nieobsłużony stan |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | Nie | Błąd uwierzytelniania lub autoryzacji — nigdy nie ujawnia szczegółów wewnętrznych |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | Nie | Zniekształcone dane wejściowe klienta lub błąd walidacji |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Tak | Błąd usługi podrzędnej lub awaria transportu w górę strumienia |

`WeftErrorCategory` implementuje `Display`, `Debug`, `PartialEq`, `Eq`, `Copy`
oraz `Clone`, dzięki czemu kategorie można formatować w logach/metrykach oraz
porównywać bezpośrednio za pomocą `==` / `!=`.

Warstwy pośredniczące w `core.net.proxy.{retry, circuit_breaker}` sprawdzają `category()` bezpośrednio:

- `RetryLayer` (`core.net.proxy.retry`) ponawia błędy, dla których `category().is_retryable()` wynosi `true` (`ErrTransient`, `ErrUpstream`), a także odpowiedzi HTTP `502`/`503`/`504` w żądaniach idempotentnych lub z kluczem idempotentności, unikając marnowania prób na błędy klienta `400`.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) zlicza ku wyzwoleniu wyłącznika wyłącznie błędy ponawialne (`ErrTransient`, `ErrUpstream`) oraz odpowiedzi HTTP `502`/`503`/`504`.

## `WeftError` — błędy szkieletu {#wefterror-framework-errors}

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

- `Timeout` odwzorowuje się na `ErrTransient` / HTTP `504`.
- `Overloaded` odwzorowuje się na `ErrTransient` / HTTP `503`.
- `Internal(detail)` odwzorowuje się na `ErrPermanent` / HTTP `500` i celowo pomija `detail` w `public_message()`, aby wewnętrzna diagnostyka nie wyciekała do klientów.
- `WeftError` implementuje `Display`, `Debug`, `PartialEq`, `Eq` oraz `IntoResponse`.

## `ExtractRejection` — typowane błędy ekstraktorów {#extractrejection-typed-extractor-failures}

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

`ExtractRejection` implementuje `IntoResponse` oraz `Debug`. `status()` odwzorowuje `PayloadTooLarge` na HTTP `413`, a wszystkie pozostałe warianty na HTTP `400`, formatując ustrukturyzowane szczegóły przez `public_message()`. Zauważ, że nazwane pola wariantu `InvalidParam` (`name`, `value`, `expected`) są prywatne poza `core.net.weft`; wywołujący z zewnątrz dopasowują przez `InvalidParam { .. }` i odczytują diagnostykę za pomocą `public_message()`.

## Wzorzec błędów aplikacji {#application-error-pattern}

Definiuj błędy domenowe implementujące `IntoResponse`, korzystając z
konstruktorów w `core.net.weft.response_ext` (`resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_status`,
`resp_with_body_text`):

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
                // Loguj `_detail` wewnętrznie; zwróć klientowi ogólną treść.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

Zobacz [limity czasu żądań](/pl/docs/stdlib/net/weft/service#set-a-request-deadline),
aby dowiedzieć się, jak `TimeoutLayer` zachowuje warianty `WeftError`,
renderując jednocześnie własne błędy `IntoResponse`.

## `errdefer` do czyszczenia na ścieżce błędu {#errdefer-for-error-path-cleanup}

Użyj `errdefer` języka Verum, aby uruchamiać zwalnianie zasobów wyłącznie
wtedy, gdy funkcja kończy się z wynikiem `Result.Err(...)`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## Zobacz także {#see-also}

- [Service / Layer / ServiceBuilder](/pl/docs/stdlib/net/weft/service) — propagacja błędów przez warstwy oraz `TimeoutLayer`.
- [Ekstraktory Handler i FromRequest](/pl/docs/stdlib/net/weft/handler) — `ExtractRejection` oraz `JsonExtractError`.
- [Ciśnienie zwrotne i zrzucanie obciążenia](/pl/docs/stdlib/net/weft/backpressure) — `WeftError.Overloaded` i `category().is_retryable()`.
