---
title: Serwer HTTP
description: Minimalny typowany serwer HTTP — routing, wstrzykiwanie zależności przez kontekst, łagodne zamykanie (graceful shutdown), middleware, TLS.
locale: "pl"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/pl/docs/cookbook/http-server"
---

# Serwer HTTP {#http-server}

Zwarty, lecz w pełni rzeczywisty serwer HTTP: typowane trasy, zależności wstrzykiwane przez kontekst, łagodne zamykanie (graceful shutdown), odpowiedzi JSON oraz punkty podpięcia dla middleware i TLS. Zbudowany na bazie [`stdlib/net`](/pl/docs/stdlib/net).

:::caution{title="Pokrycie backendów"}

Współdzielona atomowa flaga opróżniania (drain flag) jest objęta testami odbiorcy w interpreterze i kodzie natywnym. Nie weryfikuje to całego cyklu życia serwera. Obsługa żądań, limity czasu, anulowanie oraz zwalnianie zasobów wymagają weryfikacji na wybranym backendzie; natywne czyszczenie strażników (guards) pozostaje niekompletne. Zobacz [Listener](/pl/docs/stdlib/net/weft/listener) oraz [pokrycie backendów asynchronicznych](/pl/docs/stdlib/async).

:::


## Minimalny działający przykład {#minimum-working-example}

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
    // Konstruktor kodu 500 to `internal_server_error`; metoda budująca ciało
    // to `.body(..)`, a nie `.with_body(..)`.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

Żłobek (`nursery`) obejmuje pętlę akceptującą, dzięki czemu każdy uruchomiony handler kończy działanie przed powrotem z `serve`. Zobacz [cookbook/nursery](/pl/docs/cookbook/nursery).

## Routing {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Trasy statyczne. Funkcje budujące odpowiedzi są FUNKCJAMI WOLNOSTOJĄCYMI
        // w `core/net/weft/response_ext.vr`, a nie metodami na `Response`.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Trasy dynamiczne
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

Do wszystkiego poza trywialnym routingiem użyj biblioteki routera (np. pakietu `http_router`), która obsługuje parametry ścieżki, middleware oraz trasy oparte na wyrażeniach regularnych.

## Odpowiedzi JSON ze znakowanymi literałami {#json-responses-with-tagged-literals}

`find_user` to Twoja własna funkcja pomocnicza — kontekst `Database` jest celowo wąski (`query`, `execute`, `begin`, `commit`, `rollback`, `is_connected`), a zapytania domenowe znajdują się ponad nim:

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

`json#"""..."""` interpoluje `${…}` z bezpiecznym przed wstrzyknięciem (injection-safe) podstawianiem — walidator JSON odróżnia pozycję wartości od pozycji klucza. Zobacz [language/tagged-literals](/pl/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Parsowanie żądań {#request-parsing}

### Parametry zapytania {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### Ciało JSON {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Żądanie serwerowe przechowuje ciało jako POLE; nie ma metod
    // `read_body()` ani `read_body_limited(n)` — sprawdź długość
    // samodzielnie.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` przyjmuje TEKST; punktem wejścia dla bajtów jest `json.decode_bytes`.
    // Obie funkcje zwracają `JsonValue` — na tej ścieżce nie ma jednoetapowego
    // typowanego dekodowania, tak samo jak po stronie odpowiedzi nie ma
    // jednoetapowego typowanego kodowania, więc odczytaj potrzebne pola z wartości.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // Twoja funkcja pomocnicza
    let user = create_user(&payload)?;      // Twoja funkcja pomocnicza nad Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Cztery nazwy na tej stronie nie były prawdziwe, a ta dotycząca JSON zmienia Twój kod"}
Skorygowano, każdą nazwę zweryfikowano względem `core/`:

* **`Response.json(value)` nie istnieje i nic nie serializuje rekordu za Ciebie.** `resp_json(body: Text)` przyjmuje gotowy **tekst** JSON — ustawia jedynie typ zawartości. Zbuduj `JsonValue` i wywołaj `json.stringify` (`core/encoding/json.vr`); na ścieżce odpowiedzi nie ma automatycznej serializacji przez `@derive(Serialize)`. Ta korekta ma największy wpływ na pisany kod.
* `Response.with_body(..)` nie jest metodą. Konstruktory są funkcjami wolnostojącymi: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` nigdzie nie istnieje. Pisz `Result.Ok(..)`.
* `req.read_body_limited(n)` nie istnieje; odczytaj ciało i sprawdź jego długość samodzielnie.

Przykłady używają następującej pisowni API:

* **`req.uri` nie istnieje.** Handler serwera otrzymuje `WeftRequest`, którego polami są `method`, `path`, `raw_query`, `headers`, `body`, `path_params`, `peer_addr`. Zatem zamiast `req.uri.path()` jest `req.path`, a zamiast `req.uri.query_param(..)` — `req.query_param(&..)`, będące metodą samego żądania.
* **`req.read_body()` również nie istnieje.** Ciało jest polem; odczytują je `req.body_bytes()` i `req.body_text()`.
* **`StatusCode.internal_error()` to w rzeczywistości `internal_server_error()`.** Nazwane konstruktory to `ok`, `created`, `no_content`, `bad_request`, `unauthorized`, `forbidden`, `not_found`, `internal_server_error`.
* **Metody budujące na `Response` to `.header(name, value)` oraz `.body(bytes)`** — prefiks `with_` należy do wolnostojących funkcji `resp_with_*`, które przyjmują odpowiedź jako pierwszy argument.

`StatusCode.ok()`, `Method.Get`, `json.parse` oraz `@derive(Deserialize)` SĄ rzeczywiste i pozostają bez zmian.
:::

:::danger{title="DRUGI nagłówek w odpowiedzi nie przetrwa na Poziomie 0"}
Sprawdzono, a granica jest dokładna — pierwszy nagłówek działa:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // działa
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set` usuwa istniejący wpis przez `self.entries.retain(…)` przed dodaniem nowego, a `List.retain` na NIEPUSTEJ liście ulega awarii przy tym opkodzie — dwunastowierszowy rekord użytkownika z polem `List` odtwarza ten błąd bez udziału żadnego typu z biblioteki standardowej. Dla pustej listy ciało pętli nigdy się nie wykonuje, dlatego pierwszy nagłówek przechodzi.

Pociąga to za sobą wolnostojące konstruktory: `resp_with_header`, `resp_with_body_text` oraz `resp_with_body_bytes` wywołują `set`, a te od ciała zapisują również `content-length`, więc same w sobie stanowią drugi zapis. `Headers.append` (które tylko dopisuje na koniec) działa, podobnie jak odczyt za pomocą `headers.get` / `get_all`.

Samo `Response.header` zostało naprawione: wcześniej wywoływało nieistniejące `Headers.insert` i kończyło się paniką z listą kandydatów metod mapy.
:::

Typ uściślający dla pola `name` waliduje dane w czasie deserializacji — ciała żądań z pustą lub zbyt długą nazwą są odrzucane, zanim dotrą do handlera.

### Odczyt nagłówków {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Łagodne zamykanie (graceful shutdown) {#graceful-shutdown}

W systemach Linux i macOS serwer może oczekiwać na sygnał SIGINT lub SIGTERM podczas działania pętli akceptującej. Wybierz te dwa sygnały jawnie, jeśli SIGHUP ma nadal oznaczać „przeładuj konfigurację”.

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Uruchom `server_stop_signal()` równolegle z pętlą akceptującą. Po otrzymaniu `Ok(signal)` wywołaj `shutdown.initiate()` na kontrolerze `GracefulShutdown` serwera i przestań przyjmować nowe połączenia. Obsłuż `Err(error)` jako błąd monitorowania sygnałów. Utrzymuj strażnika `shutdown.track()` każdego połączenia przy życiu aż do zakończenia jego handlera, a przed powrotem poczekaj na `shutdown.wait_drained(timeout)`. Zobacz [dokumentację subskrypcji sygnałów](../stdlib/signal.md).

## Przeciwciśnienie (backpressure) {#backpressure}

Ogranicz liczbę współbieżnych połączeń za pomocą `Semaphore`:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // blokuje, gdy pula jest pełna
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

Przy 1000 miejsc żądanie numer 1001 czeka w kolejce `SYN` protokołu TCP do czasu, aż semafor zwolni pozwolenie.

## Middleware {#middleware}

Prosty wzorzec łańcucha middleware:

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

Łącz je, składając listę warstw middleware wokół głównego handlera:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum używa `List<T>` (a nie `Vec<T>` z Rusta) i tworzy listy poprzez `List.from([...])` lub literały `[a, b, c]` — nigdy przez makro `vec!`.

## TLS {#tls}

Nie ma typu `TlsListener` ani metody `TlsConfig.new()`. Po stronie serwera używa się `TlsConfig.server()` dla konfiguracji oraz `TlsAcceptor` dla gniazda, a tożsamość przekazuje się jako sparsowane wartości zamiast ścieżek:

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

Metody `with_cert_file` / `with_key_file` / `with_alpn_protocols` nie istnieją; rzeczywiste nazwy to `with_identity` oraz `with_alpn`, a konfiguracja zawiera również `with_min_version` / `with_max_version` / `with_verify_mode`.

Reszta pętli jest identyczna — `acceptor.accept(stream)` zwraca `TlsStream`, który implementuje ten sam interfejs odczytu i zapisu.

## Testy {#tests}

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

## Lista kontrolna przed wdrożeniem produkcyjnym {#production-checklist}

| Aspekt                 | Co należy zrobić                                 |
|------------------------|--------------------------------------------------|
| **Przeciwciśnienie**   | `Semaphore.new(max_connections)`.                |
| **Limity odczytu**     | Sprawdzaj `req.body_bytes().len()` w handlerze — nie ma `read_body_limited`. |
| **Limity czasu**       | `timeout(30.secs(), req.parse())` wokół I/O.     |
| **Łagodne zamykanie**  | SIGINT → przerwij akceptację → opróżnij żłobek (nursery). |
| **TLS**                | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**               | Middleware ustawiające nagłówki `Access-Control-*`. |
| **Metryki**            | Owiń każdy handler; raportuj przez `Metrics.observe(...)`. |
| **Logowanie**          | Strukturalne — `Logger.info(f"...")` z identyfikatorem żądania. |
| **Uwierzytelnianie**   | Middleware — weryfikuj przed routingiem.         |
| **Limitowanie żądań**  | `RateLimiter` w [cookbook/resilience](/pl/docs/cookbook/resilience). |

## Zobacz też {#see-also}

- **[`stdlib/net`](/pl/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/pl/docs/cookbook/nursery)** — strukturalne zamykanie.
- **[Odporność](/pl/docs/cookbook/resilience)** — ponowne próby, wyłącznik automatyczny (circuit breaker), ogranicznik przepustowości.
- **[TCP](/pl/docs/cookbook/tcp)** — warstwa gniazd pod spodem.
- **[Literały znakowane](/pl/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[Klient HTTP](/pl/docs/cookbook/http-client)** — strona kliencka.
- **[tutorials/http-service](/pl/docs/tutorials/http-service)** — budowa rzeczywistej usługi krok po kroku.
