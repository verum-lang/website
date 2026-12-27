---
sidebar_position: 3
title: Handler & FromRequest-Extraktoren
description: WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest und eingebaute Extraktoren einschließlich PathParam<T>, QueryParam<T>, BodyBytes, BodyText und Json<T>.
locale: "de"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/de/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, affines Next, catch_panic, FromRequest und Extraktoren für Json<T> sind in core.net.weft.{handler, json_extractor} implementiert; in INVENTORY.md existiert keine eigene Konformitätszeile pro Submodul."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

Die Handler-Schicht definiert den serverseitigen Anfrage-Record, die
Protokolle `Handler` und `Middleware` sowie typisierte Anfrage-Extraktoren.

Quellen: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Schnellstart {#quick-start}

Konstruieren Sie ein `WeftRequest` im Speicher und inspizieren Sie dessen prozent-dekodierte Query-Parameter sowie die UTF-8-Body-Helfer:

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

## `WeftRequest` — serverseitig angereicherte Anfrage {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // vom Router bei Treffer befüllt
    public peer_addr: Maybe<SocketAddr>,
};
```

Alle sieben Felder sind öffentliche Anwendungsdaten für Adapter und Middleware.
Aufrufer können eine Anfrage konstruieren und ihre Felder aktualisieren. Die
Konstruktion einer Anfrage, einschließlich einer angegebenen `peer_addr`,
begründet keine Authentifizierungsgarantie. Der Router befüllt `path_params`
nach einem erfolgreichen Abgleich; der Listener befüllt `peer_addr` vor dem
Aufruf des Handlers.

### Komfort-Zugriffsmethoden {#convenience-accessors}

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
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // prozent-dekodiert
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 verlustbehaftet
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // fürs Proxying
}
```

Wählen Sie die Zugriffsmethode entsprechend der Eingabe, die Ihr Handler
benötigt:

- `header` gibt den ersten Treffer unabhängig von Groß-/Kleinschreibung zurück.
  Verwenden Sie `headers.get_all`, wenn die Validierung jedes Vorkommen eines
  Headers benötigt.
- `query_param` gibt den ersten passenden Wert zurück, prozent-dekodiert und mit
  `+` in Leerzeichen umgewandelt. `raw_query` bewahrt den kodierten Query-String
  sowie die Unterscheidung zwischen fehlendem und leerem Query.
- `body_text` ersetzt ungültiges UTF-8. Das Feld `body` und `body_bytes`
  bewahren die Bytes einschließlich Binärdaten.

`to_http_request(url)` verwendet die angegebene Ziel-URL und kopiert die
Methode, alle Header in Einfügereihenfolge sowie einen etwaigen nichtleeren
binären Body. Ein leerer Weft-Body erzeugt eine HTTP-Anfrage ohne Body.

## `Handler` und Middleware {#handler-and-middleware}

Ein Handler erhält die Anfrage per Wert. Sein assoziierter Fehlertyp muss
`IntoResponse` implementieren und ist standardmäßig `WeftError`.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Binden Sie `Next`, `Middleware` und `catch_panic` aus `core.net.weft.handler`
ein. `Next` ist als `public type affine Next` deklariert, sodass eine Middleware
sofort eine Antwort zurückgeben oder die Anfrage an `next.call(req).await`
weiterleiten kann. Der Aufruf von `next.call(req).await` konsumiert die
Fortsetzung; ein zweiter Aufruf auf demselben Wert ist ein Typfehler.

- `Next.new` akzeptiert eine Async-Funktion von `WeftRequest` nach `Response`.
  Eingefangene Werte wandern mit der Fortsetzung mit.
- `Next.from_handler(handler)` bewahrt eine erfolgreiche Antwort und wandelt
  einen Handler-Fehler mit `into_response()` um.
- `catch_panic` erwartet eine nullstellige Async-Funktion, die eine `Response`
  zurückgibt. Ihr Ergebnis ist `Result<Response, Text>`. Eine abgefangene Panic
  trägt die Panic-Meldung. Der Aufrufer wählt den HTTP-Status und den
  Antwort-Body.

## `FromRequest` — typisiertes Extraktor-Protokoll {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Body-Extraktoren (`BodyBytes`, `BodyText`, `Json<T>`) implementieren
`FromRequest`. Das Protokoll ist asynchron, sodass Extraktoren auf asynchrone
Body-Verarbeitung oder Service-Abfragen warten (`await`) können.

Die eingebauten Abweisungstypen lassen sich direkt in HTTP-Antworten umwandeln:
`ExtractRejection` implementiert `IntoResponse`, und `JsonExtractError` stellt
`into_response(self) -> Response` bereit. Handler rufen `from_request` (oder
eine benannte Hilfsfunktion) auf der Anfrage auf und wandeln `Result.Err(rej)`
mit `rej.into_response()` um.

## Eingebaute Extraktoren {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Extrahieren Sie benannte Pfadparameter mithilfe der typisierten Hilfsfunktionen
`path_text` und `path_int`. Für prädikatgeprüfte Pfadparameter siehe
[Routen mit Verfeinerungstypen](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Query-String-Parameter verwenden `QueryParam<T>` (mit `new` und `into_inner`)
sowie die entsprechenden Hilfsfunktionen:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — roher Body {#bodybytes-raw-body}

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

Klont den rohen Anfrage-Body ohne UTF-8-Validierung. Verwenden Sie `into_inner`,
`as_slice` oder `len`, um die extrahierten Bytes zu inspizieren.

### `BodyText` — UTF-8-Body {#bodytext-utf-8-body}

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

Validiert UTF-8 an der Extraktionsgrenze. Handler erhalten gültigen `Text`,
auf den über `into_inner()` oder `as_str()` zugegriffen werden kann.

### `Json<T>` — typisierter JSON-Body {#json-typed-json-body}

Weft prüft jede Anfrage in dieser Reihenfolge.

1. **Content-Type-Prüfung** — der Standard akzeptiert `application/json` und
   `application/*+json`, einschließlich eines Medientyps mit einem
   `charset`-Parameter. Ein fehlender Header liefert `MissingContentType`. Andere
   Medientypen liefern `WrongContentType`.
2. **Body-Größenlimit** — vom Aufrufer konfigurierbar (Standard 1 MiB). Eine
   Überschreitung gibt `Result.Err(PayloadTooLarge { len, cap })` zurück.
3. **UTF-8-Validierung** — ungültige Sequenzen geben
   `Result.Err(InvalidUtf8 { offset })` zurück.
4. **Syntax-Parsing** — `core.encoding.json.parse`. Fehler liefern
   `Result.Err(ParseError { json_err })`.
5. **Typgesteuerte Materialisierung** — `T.from_json(value, path)` über das
   Protokoll `JsonDeserialize<T>`. Verletzungen von Verfeinerungstypen steigen
   als `Result.Err(RefinementViolation { reason, path })` auf.

Bei einer Anfrage mit einem `application/json`-Header und dem Body `73` liefert
das Warten auf `Json<Int>.from_request` einen Wert, dessen `into_inner()`
`73` zurückgibt. Mit einem `text/plain`-Header liefert derselbe Body
`WrongContentType`.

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

Der Standard akzeptiert `application/json` und `application/*+json`, verlangt
einen Content-Type-Header und begrenzt den Body auf 1 MiB. Verwenden Sie
`with_max_body_bytes`, um ein anderes Limit festzulegen. Verwenden Sie
`relaxed_content_type()`, wenn ein fehlender Header akzeptiert werden soll.
Übergeben Sie die Konfiguration per Wert an
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Da
`JsonExtractorConfig` die Protokolle `Clone` und `Copy` ableitet, können seine
Einstellungen über Anfragen hinweg wiederverwendet werden.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### `JsonDeserialize<T>` implementieren {#implementing-jsondeserialize}

Weft liefert Implementierungen für `Int`, `Float`, `Bool`, `Text`, `List<T>`
und `Maybe<T>`. Implementieren Sie das Protokoll für einen Anwendungstyp, um
seine JSON-Repräsentation zu beschreiben. Die Implementierung besitzt den
Eingabebaum und den Pfad zur Fehlerberichterstattung. Array-Elemente erhalten
Pfade wie `$[2]`.

Dieser Typ nutzt den eingebauten Text-Dekodierer. Ein JSON-String überträgt
seinen Text in das Label. Eine andere JSON-Form gibt am Pfad des Aufrufers
einen Fehler zurück.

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

#### `JsonExtractError` — typisierte Abweisung {#jsonextracterror-typed-rejection}

Alle Payload-Felder auf den Varianten von `JsonExtractError` sind `public`, sodass
externe Aufrufer direkt per Pattern-Matching abgleichen und Diagnosen auslesen
können. `JsonExtractError` implementiert `Display`, `Debug`, `PartialEq` und
`Eq`:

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

`JsonExtractError.into_response(self) -> Response` wandelt jede Variante in eine
`text/plain; charset=utf-8`-Antwort mit ihrem Standard-HTTP-Status um:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (die Anfrage wurde
  strukturell geparst, erfüllte jedoch ein Verfeinerungsprädikat nicht)

Die Unterscheidung zwischen 400 und 422 ist wichtig: Clients sollten 400 mit
korrigierter Struktur erneut versuchen, **nicht** aber 422 mit denselben Daten.

## Handler-Erstellung — typische Form {#handler-authoring-typical-shape}

Implementieren Sie `Handler` auf einem Handler-Typ, führen Sie Extraktoren
innerhalb von `handle` aus und wandeln Sie jede Abweisung in eine
HTTP-`Response` um:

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

Da `Handler.Error` die Schranke `IntoResponse` besitzt, kann ein Handler
entweder den Standard `WeftError` verwenden oder einen domänenspezifischen
Fehlertyp definieren, der `IntoResponse` implementiert. Router und
`Next.from_handler` wandeln zurückgegebene Fehler an der HTTP-Grenze über
`into_response()` um.

## `ClosureHandler<F>` — Ad-hoc-Closures als Handler {#closurehandler-ad-hoc-closures-as-handlers}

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

Nützlich für Tests und schnelle Prototypen, wenn der Handler-Rumpf synchron ist.
Produktiv-Handler sollten `Handler` direkt auf benannten Typen implementieren —
für asynchrone Rümpfe, eigene Fehlertypen und Nachvollziehbarkeit.

## Vergleich mit etablierten Frameworks {#comparison-with-mainstream-frameworks}

| Aspekt | Klassisch (axum-Stil) | Weft |
|---|---|---|
| Extraktor-Mechanismus | Trait `FromRequest` mit Tupel-Handler-Implementierungen | Protokoll `FromRequest` (`BodyBytes`, `BodyText`, `Json<T>`) plus benannte Hilfsfunktionen (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Verfeinerungstypisierte Parameter | Eigene Newtype-Wrapper | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) und `JsonExtractError.RefinementViolation` |
| `Json<T>` typisierte Fehler | Ein einziges Abweisungs-Enum | Sieben Varianten mit getrennten Statuszuordnungen 400 / 413 / 415 / 422 |
| 422 bei Verfeinerungsverletzung | Manuelle Statuszuordnung | Eingebaut in `JsonExtractError.into_response()` |
| Middleware-Fortsetzung | Funktions-Wrapper / `Next`-Struct | Affiner Typ `Next`, der einmaligen Verbrauch erzwingt |
| Dependency Injection | Extraktor-Wrapper (`State<T>`, `Extension<T>`) | Explizite `using [...]`-Kontextklauseln an Verum-Funktionen |

## Weiterführende Dokumentation {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Router](./router)
- [Routen mit Verfeinerungstypen](./refined_routes)
- [Fehlermodell](./error)
