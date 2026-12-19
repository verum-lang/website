---
sidebar_position: 3
title: Handler & FromRequest-Extraktoren
description: Verum-Async-Funktionen über typisierte Extraktoren in Services umwandeln. PathParam<T>, QueryParam<T>, Json<T>, BodyText, BodyBytes — Verfeinerungstyp-gestütztes Parsing in Handler-Signaturen.
locale: "de"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "fe1f7a90440b6d27"
slug: "/de/docs/stdlib/net/weft/handler"
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

Die Handler-Schicht passt Async-Funktionen über typisierte Extraktoren an die
Anfrageverarbeitung an.

Quellen: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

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
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // prozent-dekodiert
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 verlustbehaftet
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> HttpRequest    // fürs Proxying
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
ein. Eine Middleware kann sofort eine Antwort zurückgeben oder die Anfrage an
`next.call(req).await` weiterleiten. Letzteres konsumiert die Fortsetzung. Ein
zweiter Aufruf auf demselben Wert ist ein Typfehler.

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

Jeder Extraktortyp implementiert `FromRequest`. Das Protokoll ist asynchron —
ein Body-lesender Extraktor kann auf das Füllen des Body-Puffers warten
(`await`), und ein Kontext-Extraktor, der Daten von einem Service abruft, kann
I/O-Aufrufe ausführen.

Der assoziierte Typ `Rejection` muss `IntoResponse` implementieren. Auf diese
Weise werden fehlerhafte Anfragen ohne Boilerplate für Handler-Autoren in
HTTP-Antworten umgewandelt — das Framework bricht bei `Err(rejection)`
automatisch ab.

## Eingebaute Extraktoren {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn into_inner(self) -> T { self.value }
}
```

Verwendet als Typ eines Handler-Arguments. Derzeit ist die Monomorphisierung
pro `T` (`path_text` / `path_int`) die kanonische Form; explizite Typargumente
am Aufrufort (`PathParam.parse<T>(...)`) warten auf eine Compiler-Erweiterung.

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Dieselbe Form, für Query-Strings:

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

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Umbenannt von einem historischen kürzeren Namen, um eine Kollision mit dem
Stdlib-Alias für `List<Byte>` zu vermeiden. Die Variantentabelle der Codegen
wird nach dem einfachen Typnamen indiziert, sodass zwei gleichnamige
Stdlib-Typen einander verdecken würden.

### `BodyText` — UTF-8-Body {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(&req.body) {
            Ok(t)  => Ok(BodyText { inner: t }),
            Err(_) => Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Validiert UTF-8 an der Framework-Grenze. Handler erhalten garantiert
dekodierten `Text`.

### `Json<T>` — typisierter JSON-Body {#json-typed-json-body}

Weft prüft jede Anfrage in dieser Reihenfolge.

1. **Content-Type-Prüfung** — der Standard akzeptiert `application/json` und
   `application/*+json`, einschließlich eines Medientyps mit einem
   `charset`-Parameter. Ein fehlender Header liefert `MissingContentType`. Andere
   Medientypen liefern `WrongContentType`.
2. **Body-Größenlimit** — vom Aufrufer konfigurierbar (Standard 1 MiB). Eine
   Überschreitung gibt `Err(PayloadTooLarge { len, cap })` zurück.
3. **UTF-8-Validierung** — ungültige Sequenzen geben
   `Err(InvalidUtf8 { offset })` zurück.
4. **Syntax-Parsing** — `core.encoding.json.parse`. Fehler liefern
   `Err(ParseError { json_err })`.
5. **Typgesteuerte Materialisierung** — `T.from_json(value, path)` über das
   Protokoll `JsonDeserialize<T>`. Verletzungen von Verfeinerungstypen steigen
   als `Err(RefinementViolation { reason, path })` auf.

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
        Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

Der Standard akzeptiert `application/json` und `application/*+json`, verlangt
einen Content-Type-Header und begrenzt den Body auf 1 MiB. Verwenden Sie
`with_max_body_bytes`, um ein anderes Limit festzulegen. Verwenden Sie
`relaxed_content_type()`, wenn ein fehlender Header akzeptiert werden soll.
Übergeben Sie die Konfiguration per Wert an `extract_json`. Ihre drei
Einstellungen lassen sich kopieren und über Anfragen hinweg wiederverwenden.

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

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { actual: Text }
    | PayloadTooLarge { len: Int, cap: Int }
    | InvalidUtf8 { offset: Int }
    | ParseError { json_err: JsonError }
    | ShapeMismatch { reason: Text, path: Text }
    | RefinementViolation { reason: Text, path: Text };
```

Jede Variante hat einen Standard-HTTP-Status:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (die Anfrage wurde
  strukturell geparst, erfüllte jedoch ein Verfeinerungsprädikat nicht)

Die Unterscheidung zwischen 400 und 422 ist wichtig: Clients sollten 400 mit
korrigierter Struktur erneut versuchen, **nicht** aber 422 mit denselben Daten.

## Handler-Erstellung — typische Form {#handler-authoring-typical-shape}

```verum
async fn create_user(
    Json(input): Json<CreateUserInput>,    // Body-Extraktor
    Ctx(db): Ctx<Database>,                // DI-Extraktor (sofern verdrahtet)
) -> Result<Json<User>, ApiError>
    using [Database]                       // Kontextanforderung
{
    input.validate().map_err(ApiError.Validation)?;
    let id = db.save(input.into_user()).await
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    Ok(Json { inner: User { id, ..input.into_user() } })
}
```

Der Compiler übernimmt die Hauptarbeit:

- `Json<CreateUserInput>` — `from_request` durchläuft die fünf Prüfungen.
- `Ctx<Database>` — Kontextsuche gegen die aktive `provide`-Kette.
- `using [Database]` — Die `Database`-Capability fließt durch den Aufruf.
- `Result<Json<User>, ApiError>` — Erfolg wird als JSON serialisiert, ein
  Fehler geht durch `IntoResponse for ApiError`.

Wenn Sie `using [Database]` vergessen und versuchen, `db.save(...)`
aufzurufen, weist der Compiler dies zurück. Wenn `ApiError` nicht
`IntoResponse` implementiert, kann das Framework die Antwort nicht
konstruieren — ebenfalls ein Kompilierungsfehler.

## `ClosureHandler<F>` — Ad-hoc-Closures als Handler {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Nützlich für Tests und schnelle Prototypen. Produktiv-Handler sollten zur
Nachvollziehbarkeit benannte Funktionen sein.

## Vergleich mit etablierten Frameworks {#comparison-with-mainstream-frameworks}

| Aspekt | Klassisch (axum-Stil) | Weft |
|---|---|---|
| Extraktor-Mechanismus | Trait `FromRequest` mit Makro-Magie | Protokoll `FromRequest` plus `meta fn` |
| Verfeinerungstypisierte Parameter | Laufzeit-Newtype | `where`-Klausel SMT-verifiziert |
| `Json<T>` typisierte Fehler | Eine Variante `JsonRejection` | Sieben Varianten, getrennte 400 / 413 / 415 / 422 |
| 422 bei Verfeinerungsverletzung | Manuell | Automatisch |
| Handler-Signatur leitet Service ab | Prozedurales Makro | `meta fn Weft.handler(...)` |
| Effekttypisierter Handler | Keiner | `using [Database]` plus Eigenschaften |

## Weiterführende Dokumentation {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Router](./router)
- [Routen mit Verfeinerungstypen](./refined_routes)
- [Fehlermodell](./error)
