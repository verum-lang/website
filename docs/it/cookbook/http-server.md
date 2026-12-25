---
title: Server HTTP
description: Un server HTTP tipizzato minimale — routing, dependency injection tramite context, arresto controllato, middleware e TLS.
locale: "it"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/it/docs/cookbook/http-server"
---

# Server HTTP {#http-server}

Un server HTTP compatto ma reale: rotte tipizzate, dipendenze iniettate tramite
`context`, arresto controllato (graceful shutdown), risposte JSON e hook per
middleware e TLS. Costruito sopra [`stdlib/net`](/it/docs/stdlib/net).

:::caution{title="Copertura dei backend"}

Il flag di drenaggio atomico condiviso è coperto da controlli sul ricevitore
dell'interprete e nativo. Ciò non garantisce l'intero ciclo di vita del server.
Gestione delle richieste, timeout, cancellazione e pulizia delle risorse
richiedono verifiche sul backend selezionato; la pulizia nativa dei guard
rimane incompleta. Vedi [Listener](/it/docs/stdlib/net/weft/listener) e
[copertura dei backend asincroni](/it/docs/stdlib/async).

:::


## Esempio minimo funzionante {#minimum-working-example}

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
    // Il costruttore per 500 è `internal_server_error`; il builder del corpo
    // è `.body(..)`, non `.with_body(..)`.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

La `nursery` avvolge il ciclo di `accept` in modo che ogni handler generato
completi prima che `serve` termini. Vedi
[cookbook/nursery](/it/docs/cookbook/nursery).

## Routing {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Rotte statiche. I builder delle risposte sono FUNZIONI LIBERE in
        // `core/net/weft/response_ext.vr`, non metodi su `Response`.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Rotte dinamiche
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

Per qualsiasi caso oltre il routing banale, usa una libreria di routing (es. il
cog `http_router`) che supporti parametri di percorso, middleware e rotte regex.

## Risposte JSON con letterali taggati {#json-responses-with-tagged-literals}

`find_user` è un tuo helper — il contesto `Database` è volutamente
ristretto (`query`, `execute`, `begin`, `commit`, `rollback`, `is_connected`),
e le query di dominio vivono al di sopra di esso:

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

`json#"""..."""` interpola `${…}` con splicing sicuro contro l'iniezione —
il validatore JSON distingue una posizione di valore da una posizione di
chiave. Vedi
[language/tagged-literals](/it/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Parsing delle richieste {#request-parsing}

### Parametri di query {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### Corpo JSON {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Una richiesta server trasporta il corpo come CAMPO; non esistono
    // `read_body()` né `read_body_limited(n)` — controlla tu stesso la
    // lunghezza.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` accetta TEXT; l'ingresso per i byte è `json.decode_bytes`.
    // Entrambi restituiscono un `JsonValue` — non esiste alcuna decodifica
    // tipizzata in una chiamata su questo percorso, così come non esiste alcuna
    // codifica tipizzata in una chiamata sul lato risposta, quindi leggi i
    // campi che ti servono dal valore.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // il tuo helper
    let user = create_user(&payload)?;      // il tuo helper, su Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Quattro nomi in questa pagina non erano reali, e quello JSON cambia il tuo codice"}
Corretti, ciascuno verificato rispetto a `core/`:

* **`Response.json(value)` non esiste, e nulla serializza un record al tuo
  posto.** `resp_json(body: Text)` accetta **testo** JSON già costruito —
  imposta il content type, niente di più. Costruisci un `JsonValue` ed esegui
  `json.stringify` (`core/encoding/json.vr`); non c'è alcun round-trip
  `@derive(Serialize)` sul percorso di risposta. Questa è la correzione con la
  maggiore probabilità di cambiare ciò che scrivi.
* `Response.with_body(..)` non è un metodo. I builder sono funzioni libere:
  `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
  `resp_not_found`, `resp_bad_request`, `resp_internal_error`,
  `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` non esiste da nessuna parte. Scrivi `Result.Ok(..)`.
* `req.read_body_limited(n)` non esiste; leggi il corpo e controllane
  autonomamente la lunghezza.

Gli esempi usano queste forme API:

* **`req.uri` non esiste.** Un handler server riceve un `WeftRequest`, i cui
  campi sono `method`, `path`, `raw_query`, `headers`, `body`, `path_params`,
  `peer_addr`. Quindi `req.uri.path()` diventa `req.path`, e
  `req.uri.query_param(..)` diventa `req.query_param(&..)` — un metodo sulla
  richiesta stessa.
* **`req.read_body()` non esiste neppure.** Il corpo è un campo;
  `req.body_bytes()` e `req.body_text()` lo leggono.
* **`StatusCode.internal_error()` è `internal_server_error()`.** I costruttori
  nominati sono `ok`, `created`, `no_content`, `bad_request`, `unauthorized`,
  `forbidden`, `not_found`, `internal_server_error`.
* **I builder di `Response` sono `.header(name, value)` e `.body(bytes)`**
  — il prefisso `with_` appartiene alle funzioni libere `resp_with_*`, che
  accettano la risposta come primo argomento.

`StatusCode.ok()`, `Method.Get`, `json.parse` e `@derive(Deserialize)`
esistono e sono invariati.
:::

:::danger{title="Il SECONDO header su una risposta non sopravvive al Livello 0"}
Verificato, e il confine è esatto — il primo funziona:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // va bene
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set` rimuove qualsiasi voce esistente con `self.entries.retain(…)`
prima di inserire, e `List.retain` su una lista NON VUOTA termina in errore a
quell'opcode — un record utente di dodici righe con un campo `List` lo
riproduce senza alcun tipo della stdlib coinvolto. Su una lista vuota il corpo
del ciclo non viene mai eseguito, motivo per cui il primo header riesce.

Questo coinvolge anche i builder liberi: `resp_with_header`,
`resp_with_body_text` e `resp_with_body_bytes` passano tutti da `set`, e quelli
per il corpo scrivono anche `content-length`, quindi rappresentano già di per sé
una seconda scrittura. `Headers.append` (che effettua solo push) funziona, e
così pure la lettura con `headers.get` / `get_all`.

`Response.header` in sé è stato corretto: in precedenza chiamava un
`Headers.insert` inesistente e andava in panic con una lista di mappe candidate.
:::

Il raffinamento su `name` valida al momento della deserializzazione — corpi con
un nome vuoto o troppo lungo vengono rifiutati prima di raggiungere l'handler.

### Lettura degli header {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Arresto controllato {#graceful-shutdown}

Su Linux e macOS, un server può attendere SIGINT o SIGTERM mentre il proprio
ciclo di `accept` è in esecuzione. Scegli questi due segnali esplicitamente se
SIGHUP deve continuare a significare «ricarica la configurazione».

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Esegui `server_stop_signal()` parallelamente al ciclo di `accept`. Su
`Ok(signal)`, chiama `shutdown.initiate()` sul controller `GracefulShutdown`
del server e smetti di accettare nuove connessioni. Gestisci `Err(error)` come
fallimento nel monitoraggio dei segnali. Mantieni vivo il guard
`shutdown.track()` di ciascuna connessione finché il relativo handler non
termina, quindi attendi `shutdown.wait_drained(timeout)` con `await` prima di
ritornare. Vedi il [riferimento alla sottoscrizione ai segnali](../stdlib/signal.md).

## Contropressione {#backpressure}

Limita le connessioni concorrenti con un `Semaphore`:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // blocca quando è pieno
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

Con 1000 slot, la richiesta 1001 si accoda nel backlog `SYN` TCP finché il
semaforo non libera un permesso.

## Middleware {#middleware}

Un semplice pattern a catena di middleware:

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

Componi applicando `rfold` sulla lista dei middleware attorno a un handler centrale:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum usa `List<T>` (non il `Vec<T>` di Rust) e costruisce liste tramite
`List.from([...])` o letterali `[a, b, c]` — mai la macro `vec!`.

## TLS {#tls}

Non esistono `TlsListener` né `TlsConfig.new()`. Il lato server utilizza
`TlsConfig.server()` per la configurazione e `TlsAcceptor` per il socket, e
l'identità viene passata come valori analizzati anziché come percorsi:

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

`with_cert_file` / `with_key_file` / `with_alpn_protocols` non esistono; i nomi
reali sono `with_identity` e `with_alpn`, e la configurazione supporta inoltre
`with_min_version` / `with_max_version` / `with_verify_mode`.

Il resto del ciclo è identico — `acceptor.accept(stream)` restituisce un
`TlsStream` che implementa la stessa interfaccia di lettura/scrittura.

## Test {#tests}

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

## Checklist per la produzione {#production-checklist}

| Aspetto                   | Cosa fare                                        |
|---------------------------|--------------------------------------------------|
| **Contropressione**       | `Semaphore.new(max_connections)`.                |
| **Limiti di lettura**     | Controllare `req.body_bytes().len()` nell'handler — non esiste `read_body_limited`. |
| **Timeout**               | `timeout(30.secs(), req.parse())` attorno all'I/O. |
| **Arresto controllato**   | SIGINT → smettere di accettare → drenare la nursery. |
| **TLS**                   | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**                  | Middleware che imposta gli header `Access-Control-*`. |
| **Metriche**              | Avvolgere ogni handler; emettere `Metrics.observe(...)`. |
| **Logging**               | Strutturato — `Logger.info(f"...")` con ID della richiesta. |
| **Autenticazione**        | Middleware — verificare prima del routing.       |
| **Limitazione di frequenza** | `RateLimiter` in [cookbook/resilience](/it/docs/cookbook/resilience). |

## Vedi anche {#see-also}

- **[`stdlib/net`](/it/docs/stdlib/net)** — `Request`, `Response`,
  `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/it/docs/cookbook/nursery)** — arresto strutturato.
- **[Resilienza](/it/docs/cookbook/resilience)** — tentativi ripetuti, circuit
  breaker, rate limiter.
- **[TCP](/it/docs/cookbook/tcp)** — il livello socket sottostante.
- **[Letterali taggati](/it/docs/language/tagged-literals)** — `json#`,
  `url#`, `d#`.
- **[Client HTTP](/it/docs/cookbook/http-client)** — il corrispettivo lato client.
- **[tutorials/http-service](/it/docs/tutorials/http-service)** —
  una realizzazione passo-passo di un servizio reale.
