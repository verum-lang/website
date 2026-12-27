---
sidebar_position: 3
title: Handler ed estrattori FromRequest
description: "WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest ed estrattori integrati inclusi PathParam<T>, QueryParam<T>, BodyBytes, BodyText e Json<T>."
locale: "it"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/it/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, Next affine, catch_panic, FromRequest e gli estrattori Json<T> sono implementati in core.net.weft.{handler, json_extractor}; in INVENTORY.md non esiste una riga di conformità dedicata per sottomodulo."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

Il livello handler definisce il record di richiesta lato server, i protocolli
`Handler` e `Middleware` e gli estrattori tipizzati delle richieste.

Sorgenti: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Avvio rapido {#quick-start}

Costruire una `WeftRequest` in memoria e ispezionarne i parametri di query decodificati con percent-encoding e gli helper per il corpo UTF-8:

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

## `WeftRequest` — richiesta arricchita lato server {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // popolato dal router al match
    public peer_addr: Maybe<SocketAddr>,
};
```

Tutti e sette i campi sono dati applicativi pubblici per adattatori e middleware.
I chiamanti possono costruire una richiesta e aggiornarne i campi. La costruzione della richiesta,
incluso un `peer_addr` fornito, non stabilisce alcuna garanzia di autenticazione.
Il router popola `path_params` dopo un match riuscito; il listener
popola `peer_addr` prima di invocare l'handler.

### Metodi di accesso di comodo {#convenience-accessors}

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
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // decodificato percent-encoding
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 lossy
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // per il proxying
}
```

Scegliere il metodo di accesso in base all'input richiesto dal proprio handler:

- `header` restituisce la prima corrispondenza senza distinzione tra maiuscole e minuscole. Usare
  `headers.get_all` quando la validazione richiede ogni occorrenza di un'intestazione.
- `query_param` restituisce il primo valore corrispondente, decodificato da percent-encoding con `+`
  convertito in spazio. `raw_query` preserva la query codificata e la
  distinzione tra una query assente e una query vuota.
- `body_text` sostituisce le sequenze UTF-8 non valide. Il campo `body` e `body_bytes`
  mantengono i byte originali, inclusi i dati binari.

`to_http_request(url)` utilizza l'URL di destinazione fornito e copia il
metodo, tutte le intestazioni in ordine di inserimento e qualsiasi corpo binario non vuoto.
Un corpo Weft vuoto produce una richiesta HTTP con corpo assente.

## `Handler` e middleware {#handler-and-middleware}

Un handler riceve la richiesta per valore. Il suo tipo di errore associato deve
implementare `IntoResponse` e ha come valore predefinito `WeftError`.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Importare `Next`, `Middleware` e `catch_panic` da `core.net.weft.handler`.
`Next` è dichiarato `public type affine Next`, quindi un middleware può restituire una
risposta immediatamente oppure passare la richiesta a `next.call(req).await`. La chiamata a
`next.call(req).await` consuma la continuazione; una seconda chiamata sullo stesso
valore è un errore di tipo.

- `Next.new` accetta una funzione asincrona da `WeftRequest` a `Response`.
  I valori catturati viaggiano con la continuazione.
- `Next.from_handler(handler)` preserva una risposta riuscita e converte
  un errore dell'handler tramite `into_response()`.
- `catch_panic` attende una funzione asincrona a zero argomenti che restituisce una
  `Response`. Il risultato è `Result<Response, Text>`. Un panic catturato trasporta
  il messaggio del panic. Il chiamante sceglie lo stato HTTP e il corpo della risposta.

## `FromRequest` — protocollo per estrattori tipizzati {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Gli estrattori del corpo (`BodyBytes`, `BodyText`, `Json<T>`) implementano `FromRequest`.
Il protocollo è asincrono così che gli estrattori possano attendere elaborazioni asincrone
del corpo o ricerche verso servizi.

I tipi di rifiuto integrati si convertono direttamente in risposte HTTP:
`ExtractRejection` implementa `IntoResponse` e `JsonExtractError`
fornisce `into_response(self) -> Response`. Gli handler chiamano `from_request`
(o una funzione helper con nome) sulla richiesta e convertono `Result.Err(rej)`
con `rej.into_response()`.

## Estrattori integrati {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Estrarre le catture di percorso con nome usando le funzioni helper tipizzate
`path_text` e `path_int`. Per catture di percorso verificate tramite predicato, si veda
[Rotte con tipi di raffinamento](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

I parametri della query string usano `QueryParam<T>` (con `new` e `into_inner`)
e le corrispondenti funzioni helper:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — corpo grezzo {#bodybytes-raw-body}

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

Clona il corpo grezzo della richiesta senza validazione UTF-8. Usare `into_inner`,
`as_slice` o `len` per ispezionare i byte estratti.

### `BodyText` — corpo UTF-8 {#bodytext-utf-8-body}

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

Valida UTF-8 al confine dell'estrazione. Gli handler ricevono `Text` valido,
accessibile tramite `into_inner()` o `as_str()`.

### `Json<T>` — corpo JSON tipizzato {#json-typed-json-body}

Weft controlla ogni richiesta in questo ordine.

1. **Controllo Content-Type** — l'impostazione predefinita accetta `application/json` e
   `application/*+json`, incluso un media type con parametro `charset`.
   Un'intestazione mancante produce `MissingContentType`. Altri media type producono
   `WrongContentType`.
2. **Limite dimensione del corpo** — configurato dal chiamante (predefinito 1 MiB). Il superamento
   restituisce `Result.Err(PayloadTooLarge { len, cap })`.
3. **Validazione UTF-8** — sequenze non valide restituiscono
   `Result.Err(InvalidUtf8 { offset })`.
4. **Parsing sintattico** — `core.encoding.json.parse`. Gli errori producono
   `Result.Err(ParseError { json_err })`.
5. **Materializzazione guidata dal tipo** — `T.from_json(value, path)`
   tramite il protocollo `JsonDeserialize<T>`. Le violazioni di tipi di raffinamento
   emergono come `Result.Err(RefinementViolation { reason, path })`.

Per una richiesta con intestazione `application/json` e corpo `73`, attendere
`Json<Int>.from_request` produce un valore il cui `into_inner()` restituisce `73`.
Con un'intestazione `text/plain`, lo stesso corpo produce `WrongContentType`.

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

L'impostazione predefinita accetta `application/json` e `application/*+json`, richiede
un'intestazione content-type e limita il corpo a 1 MiB. Usare `with_max_body_bytes`
per impostare un limite diverso. Usare `relaxed_content_type()` quando un'intestazione mancante
deve essere accettata. Passare la configurazione per valore a
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Poiché
`JsonExtractorConfig` deriva `Clone` e `Copy`, le sue impostazioni possono essere
riutilizzate tra più richieste.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Implementare `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft fornisce implementazioni per `Int`, `Float`, `Bool`, `Text`,
`List<T>` e `Maybe<T>`. Implementare il protocollo per un tipo applicativo
per descriverne la rappresentazione JSON. L'implementazione possiede l'albero
di input e il percorso usato per segnalare gli errori. Gli elementi degli array ricevono percorsi
come `$[2]`.

Questo tipo usa il decodificatore di testo integrato. Una stringa JSON trasferisce il suo testo
nell'etichetta. Una forma JSON diversa restituisce un errore al percorso del chiamante.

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

#### `JsonExtractError` — rifiuto tipizzato {#jsonextracterror-typed-rejection}

Tutti i campi payload delle varianti di `JsonExtractError` sono `public`, così che i chiamanti esterni possano effettuare pattern matching e ispezionare direttamente la diagnostica. `JsonExtractError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`:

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

`JsonExtractError.into_response(self) -> Response` converte ciascuna variante in una
risposta `text/plain; charset=utf-8` con il suo stato HTTP predefinito:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (la richiesta è stata
  analizzata strutturalmente ma non ha soddisfatto un predicato di raffinamento)

La distinzione tra 400 e 422 è importante: i client devono ritentare un 400 con una
struttura corretta, ma **non** un 422 con gli stessi dati.

## Scrittura degli handler — struttura tipica {#handler-authoring-typical-shape}

Implementare `Handler` su un tipo handler, eseguire gli estrattori dentro `handle`
e convertire qualsiasi rifiuto in una `Response` HTTP:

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

Poiché `Handler.Error` ha il vincolo `IntoResponse`, un handler può usare
il `WeftError` predefinito oppure definire un tipo di errore di dominio che implementa
`IntoResponse`. I router e `Next.from_handler` convertono gli errori restituiti al
confine HTTP tramite `into_response()`.

## `ClosureHandler<F>` — closure ad-hoc come handler {#closurehandler-ad-hoc-closures-as-handlers}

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

Utile per test e prototipi rapidi quando il corpo dell'handler è sincrono.
Gli handler di produzione dovrebbero implementare `Handler` direttamente su tipi con nome per
supportare corpi asincroni, tipi di errore personalizzati e tracciabilità.

## Confronto con i framework più diffusi {#comparison-with-mainstream-frameworks}

| Aspetto | Stile axum tradizionale | Weft |
|---|---|---|
| Meccanismo degli estrattori | Trait `FromRequest` con implementazioni su tuple di handler | Protocollo `FromRequest` (`BodyBytes`, `BodyText`, `Json<T>`) più helper con nome (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Parametri con tipi di raffinamento | Wrapper newtype personalizzati | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) e `JsonExtractError.RefinementViolation` |
| Errori tipizzati di `Json<T>` | Singolo enum di rifiuto | Sette varianti con mappature distinte di stato 400 / 413 / 415 / 422 |
| 422 per violazione di raffinamento | Mappatura manuale dello stato | Integrata in `JsonExtractError.into_response()` |
| Continuazione del middleware | Wrapper di funzione / struct `Next` | Tipo affine `Next` che impone un consumo singolo |
| Dependency injection | Wrapper estrattori (`State<T>`, `Extension<T>`) | Clausole di contesto esplicite `using [...]` sulle funzioni Verum |

## Documentazione correlata {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Router](./router)
- [Rotte con tipi di raffinamento](./refined_routes)
- [Modello degli errori](./error)
