---
sidebar_position: 6
title: "Model błędów — IntoResponse, WeftError, ExtractRejection"
description: "Typowane błędy, które zawsze renderują się do odpowiedzi. Pięcioosiowa klasyfikacja (Transient / Permanent / Security / Client / Upstream) automatycznie steruje polityką ponowień, wyłącznika automatycznego oraz zrzucania obciążenia."
locale: "pl"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "7dc7be8ddb77d1c2"
slug: "/pl/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Model błędów Verum czyni zasadę „każdy błąd musi wyrenderować się do odpowiedzi”
typowanym kontraktem, a nie pobożnym życzeniem w czasie wykonania.

Źródło: `core/net/weft/error.vr`.

## `IntoResponse` — każdy błąd się renderuje {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Powiązany błąd każdej procedury obsługi implementuje `IntoResponse`. Na
granicy trasy domyślna metoda `into_route_result` zwraca wyrenderowaną
odpowiedź. `WeftError` nadpisuje tę metodę, aby zwrócić oryginalny
sklasyfikowany błąd. Wywołujący może zatem odróżnić przekroczenie czasu
procedury obsługi od odpowiedzi aplikacji ze statusem 409 lub 422.

Wbudowane implementacje obejmują typowe przypadki:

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

Wystarczy więc zwrócić `Ok("hello")` z procedury obsługi — `Text`
implementuje `IntoResponse`. Zwrócenie `Ok(())` daje kod 200 z pustym
ciałem. Zwrócenie `Err(StatusCode.new(404))` daje kod 404 z pustym ciałem.

## `WeftErrorCategory` — taksonomia sterująca polityką {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

Pięć osi, każda z domyślnym statusem HTTP i bitem powtarzalności:

| Wariant | Domyślny status | Powtarzalny | Kiedy |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | tak | Wyczerpanie pojemności, regulacja tempa, chwilowe zakłócenie sieci. |
| `ErrPermanent` | 500 Internal Server Error | nie | Naruszenie wewnętrznego niezmiennika, nieobsłużony stan. |
| `ErrSecurity` | 403 Forbidden | nie | Błąd uwierzytelniania, niezgodność uprawnień — nigdy nie odsyłaj klientowi. |
| `ErrClient` | 400 Bad Request | nie | Zniekształcone dane wejściowe, niepowodzenie walidacji. |
| `ErrUpstream` | 502 Bad Gateway | tak | Błąd usługi podrzędnej, przekroczenie czasu po stronie usługi nadrzędnej. |

Akcesory:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Ta taksonomia bezpośrednio steruje zachowaniem oprogramowania pośredniczącego:

- `RetryLayer` odczytuje `category()` na błędzie usługi wewnętrznej.
  Ponawiane są wyłącznie `Transient` i `Upstream` — ponawianie błędu
  `Client` (400) to bezsensowne marnowanie zasobów.
- `CircuitBreakerLayer` zlicza do wskaźnika awarii wyłącznika wyłącznie
  `Transient` i `Upstream`. Procedura obsługi zwracająca `Client` 1000 razy
  z rzędu nie wyzwoli wyłącznika.
- `TracingLayer` oraz `MetricsLayer` mogą tłumić szczegółowość błędów
  `Client` (spodziewanych) i uwypuklać błędy `Permanent` (zawsze istotne).

## `WeftError` — bazowy błąd dla wewnętrznych awarii szkieletu {#wefterror-base-error-for-framework-internal-failures}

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

Każdy wariant posiada:

- `category()` odwzorowującą na jedną z pięciu wartości `WeftErrorCategory`
  (np. `Timeout` to `ErrTransient`, `Internal` to `ErrPermanent`).
- `status()` zwracającą konkretny `StatusCode` (np. `Timeout` to 504,
  `Overloaded` to 503).
- `public_message()` — bezpieczny do odesłania komunikat dla ciała odpowiedzi.
  Błędy wewnętrzne celowo **nie** zawierają w komunikacie publicznym
  przyczyny przeznaczonej dla programisty.
- Implementację `IntoResponse`, która wysyła klientowi `status()` oraz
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

## `ExtractRejection` — typowane błędy ekstraktorów {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

Typ `Rejection` każdego ekstraktora to albo bezpośrednio `ExtractRejection`,
albo inny typ implementujący `IntoResponse`. Domyślne odwzorowania:

- `PayloadTooLarge` -> 413
- wszystko inne -> 400

`public_message()` formatuje ustrukturyzowane szczegóły w czytelny dla
człowieka komunikat: `` parameter `id` = `abc` is not a valid integer ``.

## Wzorzec błędów aplikacji {#application-error-pattern}

Typowa aplikacja definiuje własną taksonomię na bazie błędów szkieletu:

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
                // Do dziennika: pełne szczegóły.
                Logger.error(f"internal: {msg}");
                // Do klienta: minimum.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

Procedury obsługi zwracają `Result<T, ApiError>`. Kompilator sprawdza, czy
każda ścieżka zwraca albo `Ok(T)` (które implementuje `IntoResponse` przez `T`),
albo `Err(ApiError)` (które implementuje go przez powyższą implementację).
Nie istnieje ścieżka, która nie podlegałaby renderowaniu.

## Łańcuchy błędów i źródło {#error-chains-and-source}

Przyszłe rozszerzenie doda `Error` jako pierwszoklasowy protokół:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
}
```

`source()` zapewnia łańcuch — `HandlerError -> RepositoryError -> DbError ->
IoError`. Oprogramowanie pośredniczące logowania rozwija cały łańcuch do
ustrukturyzowanego rekordu JSON; klient widzi wyłącznie najwyższego poziomu
`public_message()`.

Warstwa terminu żądania zachowuje wariant i ładunek błędu `WeftError` z
procedury obsługi. Dla błędu niestandardowego wywołuje `IntoResponse.into_route_result`.
Domyślna implementacja zwraca odpowiedź wytworzoną przez `into_response`, w tym
jej status HTTP. Wygasłe żądanie daje `WeftError.Timeout`. [Terminy żądań](./service#set-a-request-deadline)

## `errdefer` — sprzątanie na ścieżce błędu {#errdefer-error-path-cleanup}

Instrukcja `errdefer` języka Verum rejestruje blok wykonywany tylko wtedy, gdy
funkcja zwraca `Err`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // sprzątanie tylko przy błędzie
    let data = conn.query().await?;
    pool.release(conn);                   // ścieżka normalna
    Ok(data)
}
```

Weft stosuje to na ścieżkach gorących (pobierz bufor -> `errdefer` zwolnij ->
użyj -> zwolnij przy sukcesie). Nie ma potrzeby szablonowego `try-finally`.

## Status {#status}

- **Implementacja**: kompletna dla `WeftError`; pierwszoklasowy protokół
  `Error` z `source()` i `backtrace()` nie jest jeszcze zaimplementowany.
- **Zgodność**: test `error_shape` przechodzi pomyślnie.

## Powiązana dokumentacja {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — przepływ błędów przez kompozycję warstw.
- [Procedury obsługi i ekstraktory](./handler) — `ExtractRejection` jest typowanym błędem ekstraktora.
- [Przeciwciśnienie](./backpressure) — wykorzystuje `category().is_retryable()`.
