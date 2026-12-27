---
sidebar_position: 3
title: "Handler i ekstraktory FromRequest"
description: "WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest oraz wbudowane ekstraktory, w tym PathParam<T>, QueryParam<T>, BodyBytes, BodyText i Json<T>."
locale: "pl"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/pl/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, afiniczny Next, catch_panic oraz ekstraktory FromRequest i Json<T> są zaimplementowane w core.net.weft.{handler, json_extractor}; w INVENTORY.md brak dedykowanego wiersza zgodności dla poszczególnych podmodułów."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

Warstwa procedur obsługi definiuje rekord żądania po stronie serwera,
protokoły `Handler` oraz `Middleware`, a także typowane ekstraktory żądań.

Źródła: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Szybki start {#quick-start}

Skonstruuj w pamięci obiekt `WeftRequest` i sprawdź jego zdekodowane procentowo parametry zapytania oraz metody pomocnicze dla ciała UTF-8:

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — wzbogacone żądanie po stronie serwera {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // wypełniane przez router przy dopasowaniu
    public peer_addr: Maybe<SocketAddr>,
};
```

Wszystkie siedem pól to publiczne dane aplikacji dla adapterów oraz
oprogramowania pośredniczącego. Wywołujący mogą konstruować żądanie i
aktualizować jego pola. Konstrukcja żądania, w tym dostarczony `peer_addr`,
nie stanowi żadnej gwarancji uwierzytelnienia. Router wypełnia `path_params`
po udanym dopasowaniu; nasłuch wypełnia `peer_addr` przed wywołaniem
procedury obsługi.

### Wygodne akcesory {#convenience-accessors}

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // dekodowane procentowo
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // stratne UTF-8
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // do przekazywania proxy
}
```

Wybierz akcesor stosownie do danych wejściowych potrzebnych Twojej procedurze obsługi:

- `header` zwraca pierwsze dopasowanie bez rozróżniania wielkości liter. Użyj
  `headers.get_all`, gdy walidacja wymaga każdego wystąpienia nagłówka.
- `query_param` zwraca pierwszą pasującą wartość, zdekodowaną procentowo z
  zamianą `+` na spację. `raw_query` zachowuje zakodowane zapytanie oraz
  rozróżnienie między brakiem zapytania a zapytaniem pustym.
- `body_text` zastępuje nieprawidłowy UTF-8. Pole `body` oraz `body_bytes`
  zachowują bajty, w tym dane binarne.

`to_http_request(url)` używa podanego docelowego adresu URL i kopiuje metodę,
wszystkie nagłówki w kolejności wstawienia oraz wszelkie niepuste ciało binarne.
Puste ciało Weft daje żądanie HTTP bez ciała.

## `Handler` i oprogramowanie pośredniczące {#handler-and-middleware}

Procedura obsługi przyjmuje żądanie przez wartość. Jej powiązany typ błędu
musi implementować `IntoResponse` i domyślnie jest to `WeftError`.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Zaimportuj `Next`, `Middleware` oraz `catch_panic` z `core.net.weft.handler`.
`Next` jest zadeklarowany jako `public type affine Next`, więc oprogramowanie
pośredniczące może zwrócić odpowiedź natychmiast albo przekazać żądanie do
`next.call(req).await`. Wywołanie `next.call(req).await` konsumuje kontynuację;
drugie wywołanie na tej samej wartości stanowi błąd typów.

- `Next.new` przyjmuje funkcję asynchroniczną z `WeftRequest` do `Response`.
  Przechwycone wartości wędrują razem z kontynuacją.
- `Next.from_handler(handler)` zachowuje pomyślną odpowiedź i konwertuje błąd
  procedury obsługi za pomocą `into_response()`.
- `catch_panic` oczekuje na bezargumentową funkcję asynchroniczną zwracającą
  `Response`. Jej wynikiem jest `Result<Response, Text>`. Przechwycona panika
  niesie komunikat paniki. Wywołujący wybiera status HTTP i ciało odpowiedzi.

## `FromRequest` — protokół typowanego ekstraktora {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Ekstraktory ciała (`BodyBytes`, `BodyText`, `Json<T>`) implementują `FromRequest`.
Protokół jest asynchroniczny, dzięki czemu ekstraktory mogą oczekiwać na
asynchroniczne przetwarzanie ciała lub zapytania do usług.

Wbudowane typy odrzuceń renderują się bezpośrednio do odpowiedzi HTTP:
`ExtractRejection` implementuje `IntoResponse`, a `JsonExtractError`
dostarcza `into_response(self) -> Response`. Procedury obsługi wywołują
`from_request` (lub nazwaną funkcję pomocniczą) na żądaniu i konwertują
`Result.Err(rej)` przez `rej.into_response()`.

## Wbudowane ekstraktory {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Wyodrębniaj nazwane przechwyty ścieżki za pomocą typowanych funkcji
pomocniczych `path_text` oraz `path_int`. Aby dowiedzieć się o przechwytach
ścieżki sprawdzanych predykatem, zobacz [Trasy z typami uściślającymi](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Parametry ciągu zapytania używają `QueryParam<T>` (z `new` oraz `into_inner`)
i odpowiadających im funkcji pomocniczych:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — surowe ciało żądania {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Klonuje surowe ciało żądania bez walidacji UTF-8. Użyj `into_inner`,
`as_slice` lub `len`, aby obejrzeć wyodrębnione bajty.

### `BodyText` — ciało UTF-8 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Waliduje UTF-8 na granicy ekstrakcji. Procedury obsługi otrzymują poprawne
`Text`, dostępne przez `into_inner()` lub `as_str()`.

### `Json<T>` — typowane ciało JSON {#json-typed-json-body}

Weft sprawdza każde żądanie w następującej kolejności.

1. **Sprawdzenie Content-Type** — domyślna konfiguracja akceptuje
   `application/json` oraz `application/*+json`, w tym typ mediów z parametrem
   `charset`. Brak nagłówka daje `MissingContentType`. Inne typy mediów dają
   `WrongContentType`.
2. **Limit rozmiaru ciała** — konfigurowany przez wywołującego (domyślnie 1 MiB).
   Przekroczenie zwraca `Result.Err(PayloadTooLarge { len, cap })`.
3. **Walidacja UTF-8** — nieprawidłowe sekwencje zwracają
   `Result.Err(InvalidUtf8 { offset })`.
4. **Parsowanie składniowe** — `core.encoding.json.parse`. Błędy dają
   `Result.Err(ParseError { json_err })`.
5. **Materializacja sterowana typami** — `T.from_json(value, path)` przez
   protokół `JsonDeserialize<T>`. Naruszenia typów uściślających propagują się
   jako `Result.Err(RefinementViolation { reason, path })`.

Dla żądania z nagłówkiem `application/json` i ciałem `73`, oczekiwanie na
`Json<Int>.from_request` daje wartość, której `into_inner()` zwraca `73`.
Z nagłówkiem `text/plain` to samo ciało daje `WrongContentType`.

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

Domyślna konfiguracja akceptuje `application/json` i `application/*+json`,
wymaga nagłówka Content-Type oraz ogranicza ciało do 1 MiB. Użyj
`with_max_body_bytes`, aby ustawić inny limit. Użyj `relaxed_content_type()`,
gdy brak nagłówka ma być akceptowany. Przekaż konfigurację przez wartość do
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Ponieważ
`JsonExtractorConfig` wywodzi `Clone` i `Copy`, jego ustawienia mogą być
ponownie używane między żądaniami.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Implementowanie `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft dostarcza implementacje dla `Int`, `Float`, `Bool`, `Text`,
`List<T>` oraz `Maybe<T>`. Zaimplementuj protokół dla typu aplikacji, aby
opisać jego reprezentację JSON. Implementacja jest właścicielem drzewa
wejściowego oraz ścieżki używanej do raportowania błędów. Elementy tablicy
otrzymują ścieżki takie jak `$[2]`.

Ten typ korzysta z wbudowanego dekodera tekstu. Ciąg JSON przenosi swój tekst
do etykiety. Inny kształt JSON zwraca błąd na ścieżce wywołującego.

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — typowane odrzucenie {#jsonextracterror-typed-rejection}

Wszystkie pola ładunku w wariantach `JsonExtractError` są `public`, dzięki
czemu zewnętrzni wywołujący mogą bezpośrednio dopasowywać wzorce i sprawdzać
dane diagnostyczne. `JsonExtractError` implementuje `Display`, `Debug`,
`PartialEq` oraz `Eq`:

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response` renderuje każdy wariant jako
odpowiedź `text/plain; charset=utf-8` z jego domyślnym statusem HTTP:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (żądanie zostało
  poprawnie sparsowane strukturalnie, ale nie spełniło predykatu uściślającego)

Rozróżnienie między 400 a 422 ma znaczenie: klienci powinni ponawiać 400 z
poprawioną strukturą, lecz **nie** 422 z tymi samymi danymi.

## Tworzenie procedur obsługi — typowy kształt {#handler-authoring-typical-shape}

Zaimplementuj `Handler` na typie procedury obsługi, uruchom ekstraktory
wewnątrz `handle` i przekonwertuj każde odrzucenie na `Response` HTTP:

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

Ponieważ `Handler.Error` ma ograniczenie `IntoResponse`, procedura obsługi może
użyć domyślnego `WeftError` albo zdefiniować domenowy typ błędu implementujący
`IntoResponse`. Routery oraz `Next.from_handler` konwertują zwrócone błędy na
granicy HTTP za pomocą `into_response()`.

## `ClosureHandler<F>` — doraźne domknięcia jako procedury obsługi {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Przydatne do testów i szybkich prototypów, gdy ciało procedury obsługi jest
synchroniczne. Produkcyjne procedury obsługi powinny implementować `Handler`
bezpośrednio na nazwanych typach w celu obsługi ciał asynchronicznych,
niestandardowych typów błędów oraz łatwiejszego śledzenia.

## Porównanie z popularnymi szkieletami {#comparison-with-mainstream-frameworks}

| Aspekt | Popularny styl axum | Weft |
|---|---|---|
| Mechanizm ekstraktorów | Cecha `FromRequest` z implementacjami dla procedur krotkowych | Protokół `FromRequest` (`BodyBytes`, `BodyText`, `Json<T>`) oraz nazwane funkcje pomocnicze (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Parametry z typem uściślającym | Własne typy opakowujące (newtype) | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) oraz `JsonExtractError.RefinementViolation` |
| Typowane błędy `Json<T>` | Pojedyncze wyliczenie odrzucenia | Siedem wariantów z odrębnymi mapowaniami statusów 400 / 413 / 415 / 422 |
| 422 dla naruszenia uściślenia | Ręczne mapowanie statusu | Wbudowane w `JsonExtractError.into_response()` |
| Kontynuacja middleware | Opakowanie funkcji / struktura `Next` | Afiniczny typ `Next` wymuszający jednokrotne zużycie |
| Wstrzykiwanie zależności | Opakowania ekstraktorów (`State<T>`, `Extension<T>`) | Jawne klauzule systemu kontekstów `using [...]` na funkcjach Verum |

## Powiązana dokumentacja {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Router](./router)
- [Trasy z typami uściślającymi](./refined_routes)
- [Model błędów](./error)
