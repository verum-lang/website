---
title: HTTP-Server
description: Ein minimaler typisierter HTTP-Server — Routing, Kontext-DI, geordnetes Herunterfahren (Graceful Shutdown), Middleware, TLS.
locale: "de"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/de/docs/cookbook/http-server"
---

# HTTP-Server {#http-server}

Ein kompakter, aber realer HTTP-Server: typisierte Routen, über Kontexte
injizierte Abhängigkeiten, geordnetes Herunterfahren (Graceful Shutdown),
JSON-Antworten sowie Anknüpfungspunkte für Middleware und TLS. Bauen Sie auf
[`stdlib/net`](/de/docs/stdlib/net) auf.

:::caution{title="Backend-Abdeckung"}

Das gemeinsame atomare Drain-Flag ist durch Interpreter- und native
Empfängerprüfungen abgedeckt. Dies belegt noch nicht den gesamten
Server-Lebenszyklus. Anfrageverarbeitung, Timeouts, Abbruch und
Ressourcenbereinigung erfordern Prüfungen über das gewählte Backend; die
native Guard-Bereinigung ist weiterhin unvollständig. Siehe
[Listener](/de/docs/stdlib/net/weft/listener) und
[Abdeckung asynchroner Backends](/de/docs/stdlib/async).

:::


## Minimales funktionsfähiges Beispiel {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // Der 500-Konstruktor heißt `internal_server_error`; der Body-Builder
    // ist `.body(..)`, nicht `.with_body(..)`.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

Die `nursery` umschließt die Accept-Schleife, sodass jeder gestartete Handler
abgeschlossen ist, bevor `serve` zurückkehrt. Siehe
[cookbook/nursery](/de/docs/cookbook/nursery).

## Routing {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Statische Routen. Die Response-Builder sind FREIE FUNKTIONEN in
        // `core/net/weft/response_ext.vr`, keine Methoden auf `Response`.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Dynamische Routen
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

Für alles, was über triviales Routing hinausgeht, verwenden Sie eine
Router-Bibliothek (z. B. das `http_router`-Cog), die Pfadparameter,
Middleware und Regex-Routen unterstützt.

## JSON-Antworten mit Tagged Literals {#json-responses-with-tagged-literals}

`find_user` ist ein eigener Helfer — der `Database`-Kontext ist bewusst
schmal gehalten (`query`, `execute`, `begin`, `commit`, `rollback`,
`is_connected`), und domänenspezifische Abfragen liegen darüber:

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""` interpoliert `${…}` mit injektionssicherem Einfügen — der
JSON-Validator unterscheidet zwischen einer Wertposition und einer
Schlüsselposition. Siehe
[language/tagged-literals](/de/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Anfragen parsen {#request-parsing}

### Abfrageparameter (Query-Parameter) {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### JSON-Body {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Eine Server-Anfrage trägt ihren Body als FELD; es gibt kein
    // `read_body()` und kein `read_body_limited(n)` — prüfen Sie die Länge
    // selbst.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` erwartet TEXT; der Einstiegspunkt für Bytes ist
    // `json.decode_bytes`. Beide liefern ein `JsonValue` — es gibt auf
    // diesem Pfad keine typisierte Dekodierung in einem Aufruf, genauso
    // wenig wie eine typisierte Kodierung in einem Aufruf auf der
    // Antwortseite; lesen Sie also die benötigten Felder aus dem Wert aus.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // Ihr Helfer
    let user = create_user(&payload)?;      // Ihr Helfer über Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Vier Namen auf dieser Seite waren nicht real, und der zu JSON ändert Ihren Code"}
Korrigiert, jeweils gegen `core/` verifiziert:

* **`Response.json(value)` existiert nicht, und nichts serialisiert einen
  Record automatisch für Sie.** `resp_json(body: Text)` erwartet bereits
  fertigen JSON-**Text** — es setzt den Content-Type und sonst nichts.
  Erstellen Sie ein `JsonValue` und wenden Sie `json.stringify` darauf an
  (`core/encoding/json.vr`); auf dem Antwortpfad gibt es keinen
  `@derive(Serialize)`-Roundtrip. Dies ist die Korrektur, die Ihren Code
  am ehesten verändert.
* `Response.with_body(..)` ist keine Methode. Die Builder sind freie
  Funktionen: `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
  `resp_not_found`, `resp_bad_request`, `resp_internal_error`,
  `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` existiert nirgendwo. Schreiben Sie `Result.Ok(..)`.
* `req.read_body_limited(n)` existiert nicht; lesen Sie den Body und prüfen
  Sie seine Länge selbst.

Die Beispiele verwenden diese API-Schreibweisen:

* **`req.uri` existiert nicht.** Ein Server-Handler erhält ein
  `WeftRequest`, dessen Felder `method`, `path`, `raw_query`, `headers`,
  `body`, `path_params` und `peer_addr` sind. `req.uri.path()` ist also
  `req.path`, und `req.uri.query_param(..)` ist `req.query_param(&..)` — eine
  Methode auf der Anfrage selbst.
* **`req.read_body()` existiert ebenfalls nicht.** Der Body ist ein Feld;
  `req.body_bytes()` und `req.body_text()` lesen ihn aus.
* **`StatusCode.internal_error()` heißt `internal_server_error()`.** Die
  benannten Konstruktoren sind `ok`, `created`, `no_content`, `bad_request`,
  `unauthorized`, `forbidden`, `not_found`, `internal_server_error`.
* **`Response`-Builder sind `.header(name, value)` und `.body(bytes)`** —
  das Präfix `with_` gehört zu den freien Funktionen `resp_with_*`, die die
  Antwort als erstes Argument entgegennehmen.

`StatusCode.ok()`, `Method.Get`, `json.parse` und `@derive(Deserialize)`
existieren TATSÄCHLICH und bleiben unverändert.
:::

:::danger{title="Der ZWEITE Header einer Antwort überlebt Stufe 0 nicht"}
Geprüft, und die Grenze ist exakt — der erste funktioniert:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // funktioniert
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set` entfernt jeden vorhandenen Eintrag mit `self.entries.retain(…)`,
bevor es den neuen einfügt, und `List.retain` auf einer NICHT-LEEREN Liste
stürzt bei diesem Opcode ab — ein zwölfzeiliger Benutzer-Record mit einem
`List`-Feld reproduziert dies ohne Beteiligung eines Stdlib-Typs. Bei einer
leeren Liste wird der Schleifenrumpf nie ausgeführt, weshalb der erste
Header ankommt.

Das reißt auch die freien Builder mit: `resp_with_header`,
`resp_with_body_text` und `resp_with_body_bytes` greifen alle auf `set` zu,
und die Body-Varianten schreiben zusätzlich `content-length`, sind also für
sich genommen bereits ein zweiter Schreibvorgang. `Headers.append` (das nur
anhängt) funktioniert, ebenso wie das Lesen mit `headers.get` / `get_all`.

`Response.header` selbst ist behoben: Es rief früher ein `Headers.insert`
auf, das nicht existiert, und brach mit einer Kandidatenliste von Maps ab.
:::

Der Verfeinerungstyp auf `name` validiert bereits bei der
Deserialisierung — Bodies mit leerem oder zu langem Namen werden abgewiesen,
bevor sie den Handler erreichen.

### Header lesen {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Geordnetes Herunterfahren (Graceful Shutdown) {#graceful-shutdown}

Unter Linux und macOS kann ein Server auf SIGINT oder SIGTERM warten,
während seine Accept-Schleife läuft. Wählen Sie diese beiden Signale explizit,
falls SIGHUP weiterhin „Konfiguration neu laden“ bedeuten soll.

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Führen Sie `server_stop_signal()` neben der Accept-Schleife aus. Rufen Sie
bei `Ok(signal)` `shutdown.initiate()` auf dem `GracefulShutdown`-Controller
des Servers auf und nehmen Sie keine neuen Verbindungen mehr an. Behandeln
Sie `Err(error)` als Fehler bei der Signalüberwachung. Halten Sie den
`shutdown.track()`-Guard jeder Verbindung aktiv, bis ihr Handler beendet ist,
und warten Sie vor der Rückkehr auf `shutdown.wait_drained(timeout)`. Siehe
die [Referenz zum Signal-Abonnement](../stdlib/signal.md).

## Gegendruck (Backpressure) {#backpressure}

Begrenzen Sie gleichzeitige Verbindungen mit einem `Semaphore`:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // blockiert, wenn voll
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

Bei 1000 Slots reiht sich Anfrage 1001 im TCP-`SYN`-Backlog ein, bis das
Semaphor wieder einen Permit freigibt.

## Middleware {#middleware}

Ein einfaches Middleware-Kettenmuster:

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

Komponieren Sie die Kette, indem Sie die Liste der Middlewares per Fold um
einen Kern-Handler legen:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum verwendet `List<T>` (nicht Rusts `Vec<T>`) und konstruiert Listen über
`List.from([...])` oder `[a, b, c]`-Literale — niemals über das `vec!`-Makro.

## TLS {#tls}

Es gibt kein `TlsListener` und kein `TlsConfig.new()`. Auf Serverseite steht
`TlsConfig.server()` für die Konfiguration und `TlsAcceptor` für den Socket,
und die Identität wird als geparste Werte statt als Pfade übergeben:

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols` existieren nicht;
die echten Namen sind `with_identity` und `with_alpn`, und die Konfiguration
bietet außerdem `with_min_version` / `with_max_version` / `with_verify_mode`.

Der Rest der Schleife ist identisch — `acceptor.accept(stream)` gibt einen
`TlsStream` zurück, der dieselbe Lese-/Schreibschnittstelle implementiert.

## Tests {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## Checkliste für die Produktion {#production-checklist}

| Aspekt                 | Maßnahme                                         |
|------------------------|--------------------------------------------------|
| **Gegendruck (Backpressure)** | `Semaphore.new(max_connections)`.         |
| **Leselimits**         | `req.body_bytes().len()` im Handler prüfen — es gibt kein `read_body_limited`. |
| **Timeouts**           | `timeout(30.secs(), req.parse())` um die IO.     |
| **Geordnetes Herunterfahren** | SIGINT → Akzeptieren beenden → Nursery leeren. |
| **TLS**                | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**               | Middleware, die `Access-Control-*`-Header setzt. |
| **Metriken**           | Jeden Handler umschließen; `Metrics.observe(...)` ausgeben. |
| **Logging**            | Strukturiert — `Logger.info(f"...")` mit Request-ID.|
| **Auth**               | Middleware — vor dem Routing prüfen.             |
| **Rate-Limiting**      | `RateLimiter` in [cookbook/resilience](/de/docs/cookbook/resilience).|

## Siehe auch {#see-also}

- **[`stdlib/net`](/de/docs/stdlib/net)** — `Request`, `Response`,
  `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/de/docs/cookbook/nursery)** — strukturiertes Herunterfahren.
- **[Resilienz](/de/docs/cookbook/resilience)** — Wiederholungsversuche, Circuit
  Breaker, Rate-Limiter.
- **[TCP](/de/docs/cookbook/tcp)** — die zugrunde liegende Socket-Schicht.
- **[Tagged Literals](/de/docs/language/tagged-literals)** — `json#`,
  `url#`, `d#`.
- **[HTTP-Client](/de/docs/cookbook/http-client)** — das Gegenstück.
- **[tutorials/http-service](/de/docs/tutorials/http-service)** —
  Schritt-für-Schritt-Aufbau eines realen Dienstes.
