---
sidebar_position: 4
title: "Costruire un servizio HTTP verificato"
description: "Un piccolo accorciatore di URL con tipi di raffinamento, concorrenza con nursery e archiviazione iniettata."
locale: "it"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/it/docs/tutorials/http-service"
---

# Costruire un servizio HTTP verificato {#build-a-verified-http-service}

**Tempo: 60 minuti. Prerequisiti: [Hello, World](/it/docs/getting-started/hello-world),
[Ricetta server HTTP](/it/docs/cookbook/http-server), [Pattern di raffinamento](/it/docs/cookbook/refinements).**

:::caution{title="Copertura dei backend"}

Il flag atomico condiviso di svuotamento è coperto da controlli su ricevitore
nell'interprete e nel backend nativo. Questo non garantisce l'intero ciclo di vita
del server. Gestione delle richieste, timeout, cancellazione e pulizia delle risorse
richiedono verifiche tramite il backend selezionato; la pulizia nativa delle guardie
rimane incompleta. Vedi
[Listener](/it/docs/stdlib/net/weft/listener) e
[copertura dei backend asincroni](/it/docs/stdlib/async).

:::

Costruiremo `shortl` — un accorciatore di URL. Accetta un URL tramite
POST, lo memorizza sotto un codice breve e reindirizza i visitatori di
`/s/<code>` all'originale. Lungo il percorso vedremo come:

- Modellare il dominio con tipi di raffinamento (non stringhe grezze).
- Iniettare lo store tramite il sistema di contesti così che i test possano sostituirlo con un mock.
- Servire richieste in modo concorrente con concorrenza delle connessioni limitata e
  arresto controllato gestito tramite `nursery`.
- Aggiungere `@verify(formal)` al generatore di codici per dimostrare che ogni
  codice generato soddisfa i propri invarianti.
- Scrivere test in `tests/` che esercitano lo store e gli handler HTTP.

## 1. Struttura iniziale {#1-scaffold}

```bash
$ verum new shortl
$ cd shortl
```

`verum.toml`:

```toml
[cog]
name    = "shortl"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
# Tutti i moduli usati qui sono inclusi in `core`.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Tipi di dominio — tipi che dimostrano proprietà {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// Un codice breve: 6–10 caratteri di [a-z0-9], escludendo gli ambigui 0/o/1/l.
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// Un URL che accettiamo di accorciare: http(s), sotto i 2048 byte.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// La mappatura memorizzata.
@derive(Clone)
public type Link is {
    public code:    Code,
    public target:  TargetUrl,
    public created: Instant,
    public hits:    Int { self >= 0 },
};

public fn parse_code(raw: Text) -> Result<Code, Text> {
    let re = Regex.new("^[a-hj-km-np-z2-9]+$").unwrap();
    if 6 <= raw.len() && raw.len() <= 10 && re.is_match(raw.clone()) {
        Result.Ok(raw)
    } else {
        Result.Err("invalid short code")
    }
}

public fn parse_target_url(raw: Text) -> Result<TargetUrl, Text> {
    let re = Regex.new("^https?://[^\\s<>\"]+$").unwrap();
    if raw.len() <= 2048
        && (raw.starts_with(&"http://") || raw.starts_with(&"https://"))
        && re.is_match(raw.clone())
    {
        Result.Ok(raw)
    } else {
        Result.Err("invalid target URL")
    }
}
```

Con questi raffinamenti, i valori `Code` e `TargetUrl` portano con sé i propri
invarianti. `Text.matches` è un iteratore su sottostringhe semplici, quindi i
controlli regex usano `Regex.is_match` (tramite `rx#"..."` oppure `Regex.new`).
Una funzione che accetta `&Code` non può ricevere input non validato — la
validazione avviene una sola volta al confine.

## 3. Lo store — un protocollo, non un tipo concreto {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// Archiviazione per l'accorciatore di URL — astratta così da poter sostituire
/// l'implementazione (in memoria / Postgres / Redis) senza
/// toccare il livello di servizio.
public context protocol Store {
    async fn insert(&self, link: Link) -> Result<(), StoreError>;
    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError>;
    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError>;
    async fn total_count(&self) -> Result<Int, StoreError>;
}

public type StoreError is
    | Conflict { public code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. Il generatore di codici — dimostrare la validità {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // esclude 0/o/1/l

/// Generazione deterministica dal seed.
/// @verify(formal) dimostra che il risultato è sempre un Code valido.
@verify(formal)
public fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures rx#"^[a-hj-km-np-z2-9]+$".is_match(result.clone())
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant rx#"^[a-hj-km-np-z2-9]*$".is_match(out.clone())
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.char_at(idx).unwrap();
        out.push(ch);
        s = s.wrapping_div(n);
        if s == 0 { s = seed.wrapping_add(i as UInt64 + 1); }
        i += 1;
    }
    out      // compilatore: out è un Code valido secondo gli invarianti
}
```

Le clausole `invariant` sono ciò che consente al risolutore SMT di dimostrare
le postcondizioni. Ciascuna cattura un fatto che vale a ogni iterazione del
ciclo; combinate con la condizione di uscita, implicano `result.len() == length`
e il predicato regex.

## 5. Uno store in memoria (per test e sviluppo locale) {#5-an-in-memory-store-for-tests-and-local-dev}

`src/store_memory.vr`:

```verum
mount core.collections.map.{Map, MapEntry};
mount core.sync.rwlock.RwLock;
mount self.domain.{Code, Link};
mount self.store.{Store, StoreError};

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    public fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        // `core.sync.rwlock.RwLock` è sincrono; mantieni breve l'ambito
        // del lock e non trattenere mai un guard oltre un `.await`.
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.get(code.clone()))
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared")),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.len())
    }
}
```

## 6. Il livello HTTP {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Clock, Logger};
mount core.encoding.json.{JsonMap, JsonValue, decode_bytes, stringify};
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.WeftError;
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.text.Text;
mount core.time.Instant;
mount self.codegen;
mount self.domain.{Link, parse_code, parse_target_url};
mount self.store.Store;

fn extract_target(body: &[Byte]) -> Result<Text, Error> {
    let doc = decode_bytes(body)
        .map_err(|e| Error.new(f"invalid JSON: {e.message}"))?;
    match doc {
        JsonValue.JsonObject(fields) => match fields.get("target") {
            Maybe.Some(JsonValue.JsonString(raw)) => Result.Ok(raw),
            _ => Result.Err(Error.new("missing string field 'target'")),
        },
        _ => Result.Err(Error.new("request body must be a JSON object")),
    }
}

fn json_object_field(key: Text, value: JsonValue) -> List<Byte> {
    let mut fields: JsonMap = Map.new();
    fields.insert(key, value);
    stringify(&JsonValue.JsonObject(fields)).into_bytes()
}

/// Accorcia un URL — accetta un corpo JSON `{"target": "..."}`.
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let raw = extract_target(body)?;
    let target = parse_target_url(raw)
        .map_err(|msg| Error.new(msg))?;

    let seed = Clock.now().as_nanos() as UInt64;
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await
        .map_err(|e| Error.new(f"store: {e:?}"))?;

    // Costruisce JSON dinamico con `JsonValue` + `stringify` (il letterale
    // con tag `json#` emette un modello letterale e non interpola `${...}`).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// Handler di reindirizzamento per /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // best-effort
            Result.Ok(Response.new(StatusCode.new(302))
                .header("location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    let body = json_object_field("count", JsonValue.JsonInt(count));
    Response.new(StatusCode.ok())
        .header("content-type", "application/json")
        .body(body)
}

/// Instrada una richiesta Weft verso l'handler corrispondente.
public async fn route(req: WeftRequest) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.path.as_str()) {
        (Method.Post, "/shorten") => match handle_shorten(req.body_bytes()).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(f"shorten failed: {e}");
                let body = json_object_field("error", JsonValue.JsonString(f"{e}"));
                Response.new(StatusCode.bad_request())
                    .header("content-type", "application/json")
                    .body(body)
            }
        },
        (Method.Get, path) if path.starts_with(&"/s/") => {
            let code = path.slice(3, path.len());
            handle_redirect(&code).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}

/// Adattatore `Handler` di Weft che delega a `route`.
public type ShortlHandler is {};

implement Handler for ShortlHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>
        using [Store, Clock, Logger]
    {
        Logger.info(f"{req.method} {req.path}");
        Result.Ok(route(req).await)
    }
}
```

## 7. Il ciclo del server — con concorrenza limitata {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.async.executor.RuntimeBuilder;
mount core.base.result.Error;
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.net.weft.app.WeftApp;
mount core.signal.ctrl_c;
mount core.time.{Duration, Instant, SystemTime, Time};
mount self.http.ShortlHandler;
mount self.store.Store;
mount self.store_memory.MemoryStore;

const MAX_INFLIGHT: Int = 1024;     // limite superiore alle connessioni concorrenti

/// Provider `Clock` di produzione basato su `Instant`, `SystemTime` e `Time.sleep`.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` è sincrono; usa `Time.sleep` invece della
        // future lazy `core.async.timer.sleep`.
        Time.sleep(duration);
    }
}

/// Provider `Logger` minimale su stdout per `core.context.standard.Logger`.
public type StdoutLogger is {
    min_level: ContextLogLevel,
};

implement StdoutLogger {
    public fn new(min_level: ContextLogLevel) -> StdoutLogger {
        StdoutLogger { min_level }
    }

    public fn log(&self, level: ContextLogLevel, message: Text) {
        if self.is_enabled(level) {
            print(f"[{level.name()}] {message}");
        }
    }
    public fn log_record(&self, record: ContextLogRecord) { self.log(record.level, record.message); }
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { level.is_enabled(self.min_level) }
    public fn trace(&self, message: Text) { self.log(ContextLogLevel.Trace, message); }
    public fn debug(&self, message: Text) { self.log(ContextLogLevel.Debug, message); }
    public fn info(&self, message: Text)  { self.log(ContextLogLevel.Info, message); }
    public fn warn(&self, message: Text)  { self.log(ContextLogLevel.Warn, message); }
    public fn error(&self, message: Text) { self.log(ContextLogLevel.Error, message); }
    public fn fatal(&self, message: Text) { self.log(ContextLogLevel.Fatal, message); }
}

async fn serve() -> Result<(), Error> using [Store, Clock, Logger] {
    let server = WeftApp.new(ShortlHandler {})
        .with_max_connections(MAX_INFLIGHT)
        .bind("0.0.0.0:8080")
        .map_err(|msg| Error.new(msg))?;

    let drain_token = server.shutdown_token();
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        // Osserva Ctrl+C e avvia lo shutdown del server.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // Esegue il ciclo di accept e dispatch HTTP/1.1 fino alla cancellazione.
        server.serve().await.map_err(|msg| Error.new(msg))?;
    }

    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // `provide` multi-contesto: i binding separati da virgola condividono un blocco.
        // (`in` introduce uno scope per un singolo binding soltanto.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Tre aspetti da notare:

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** limita le connessioni
  concorrenti in volo tramite `ConnectionLimiter` di Weft (per cicli
  sincroni personalizzati su `TcpListener.bind` — che è sincrono —
  `core.sync.Semaphore.acquire_guard()` fornisce un permesso RAII bloccante).
- **`nursery`** garantisce che il task di osservazione dei segnali e il ciclo
  del server condividano un tempo di vita delimitato, così che lo svuotamento
  si completi in modo pulito prima del ritorno di `serve()`.
- **`provide A = x, B = y { ... }`** associa più contesti per un unico
  scope lessicale; ogni funzione a valle dichiara ciò di cui ha bisogno tramite
  `using [...]`.

## 8. Test {#8-tests}

`verum test` individua le funzioni `@test` e `@property` di primo livello nei
file sotto `tests/`. Inserisci i test in `tests/shortl_test.vr`:

```verum
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.encoding.json.{JsonValue, decode_bytes};
mount core.text.regex.Regex;
mount core.time.{Duration, Instant, SystemTime};
mount cog.codegen;
mount cog.domain.{Link, parse_code, parse_target_url};
mount cog.http.{handle_redirect, handle_shorten};
mount cog.main.WallClock;
mount cog.store.Store;
mount cog.store_memory.MemoryStore;

type SilentLogger is {};

implement SilentLogger {
    public fn log(&self, level: ContextLogLevel, message: Text) {}
    public fn log_record(&self, record: ContextLogRecord) {}
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { false }
    public fn trace(&self, message: Text) {}
    public fn debug(&self, message: Text) {}
    public fn info(&self, message: Text) {}
    public fn warn(&self, message: Text) {}
    public fn error(&self, message: Text) {}
    public fn fatal(&self, message: Text) {}
}

@test
fn codegen_produces_valid_code() {
    let c = codegen.generate(12345, 7);
    assert_eq(c.len(), 7);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@property
fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= it && it <= 10 }) {
    let c = codegen.generate(seed, length);
    assert_eq(c.len(), length);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@test
async fn memory_store_round_trip() {
    provide Clock = WallClock {} {
        let store = MemoryStore.new();
        let link = Link {
            code:    parse_code("abc234x").unwrap(),
            target:  parse_target_url("https://example.com").unwrap(),
            created: Clock.now(),
            hits:    0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }
}

@test
async fn shorten_then_redirect() {
    provide Store = MemoryStore.new(),
            Clock = WallClock {},
            Logger = SilentLogger {} {
        let body = "{\"target\": \"https://example.com\"}".into_bytes();
        let resp = handle_shorten(body.as_slice()).await.unwrap();
        assert(resp.status_code().is_success());

        let doc = decode_bytes(resp.body_bytes()).unwrap();
        let code_str = match doc {
            JsonValue.JsonObject(fields) => match fields.get("code") {
                Maybe.Some(JsonValue.JsonString(s)) => s,
                _ => panic("missing 'code' field"),
            },
            _ => panic("expected JSON object"),
        };

        let r = handle_redirect(&code_str).await.unwrap();
        assert_eq(r.status_code().code(), 302);
        let location = r.headers().get(&"location").unwrap();
        assert_eq(location.as_str(), &"https://example.com");
    }
}
```

Esegui i test e la verifica formale:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ codegen.generate: Proved in 28.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
   test shortl_test::codegen_produces_valid_code          ... ok
   test shortl_test::codegen_is_always_valid              ... ok (256 cases)
   test shortl_test::memory_store_round_trip              ... ok
   test shortl_test::shorten_then_redirect                ... ok
   all 4 tests passed
```

`verum verify` invia `codegen.generate` al risolutore SMT e ne dimostra le
postcondizioni **a tempo di compilazione**. `verum test` esegue poi i test
unitari e basati su proprietà (per impostazione predefinita 256 casi generati
per ciascun `@property`).

## 9. Esecuzione {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# In un'altra shell
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Prossimi passi {#10-what-s-next}

- **Store persistente**: scrivi un `PostgresStore` che implementi il
  protocollo `Store`. Nessun'altra modifica al codice.
- **TLS**: passa un `TlsConfig.server()` a `server.serve_tls(tls)` (vedi
  [net → TLS](/it/docs/stdlib/net/tls/)).
- **Rate limiting**: aggiungi un contesto `RateLimiter` oppure limiti per IP
  tramite `ListenerConfig.with_per_ip_max`.
- **Osservabilità**: avvolgi `ShortlHandler` in `MetricsLayer` da
  `core.net.weft.metrics` per registrare conteggi delle richieste e istogrammi
  di latenza.

## Cosa hai imparato {#what-you-learned}

- **Tipi di raffinamento come confini di dominio.** `Code` e `TargetUrl`
  rifiutano i valori non validi alla costruzione; il codice a valle non
  ricontrolla mai.
- **Protocolli di contesto per la DI.** Un unico protocollo `Store`,
  un'implementazione in memoria per i test, sostituzione per la produzione —
  nessun framework di mocking.
- **`@verify(formal)` con invarianti di ciclo.** La postcondizione del
  generatore di codici è dimostrata da `verum verify`, non soltanto testata.
- **Concorrenza strutturata con carico limitato.** `WeftApp` limita le
  connessioni in volo e `nursery` delimita lo scope dello shutdown controllato.

## Vedi anche {#see-also}

- **[Ricettario server HTTP](/it/docs/cookbook/http-server)** — una versione più compatta.
- **[Tutorial sulle strutture dati verificate](/it/docs/tutorials/verified-data-structure)**
  — verifica SMT più approfondita.
- **[Ricettario Nursery](/it/docs/cookbook/nursery)** — pattern di concorrenza strutturata.
