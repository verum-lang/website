---
sidebar_position: 4
title: Einen verifizierten HTTP-Dienst bauen
description: "Ein kompakter URL-Kürzer mit Verfeinerungstypen, nursery-Nebenläufigkeit und injiziertem Speicher."
locale: "de"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/de/docs/tutorials/http-service"
---

# Einen verifizierten HTTP-Dienst bauen {#build-a-verified-http-service}

**Dauer: 60 Minuten. Voraussetzungen: [Hello, World](/de/docs/getting-started/hello-world),
[HTTP-Server-Rezept](/de/docs/cookbook/http-server), [Verfeinerungsmuster](/de/docs/cookbook/refinements).**

:::caution{title="Backend-Abdeckung"}

Das gemeinsame atomare Drain-Flag wird durch Prüfungen im Interpreter- und
im nativen Empfänger abgedeckt. Dies belegt noch nicht den gesamten
Server-Lebenszyklus. Anfrageverarbeitung, Timeouts, Abbruch und
Ressourcenbereinigung müssen im gewählten Backend geprüft werden; die native
Guard-Bereinigung bleibt unvollständig. Siehe
[Listener](/de/docs/stdlib/net/weft/listener) und
[Abdeckung des asynchronen Backends](/de/docs/stdlib/async).

:::

Wir bauen `shortl` — einen URL-Kürzer. Er nimmt per POST eine URL entgegen,
speichert sie unter einem Kurzcode und leitet Besucher von
`/s/<code>` auf das Original weiter. Dabei werden wir:

- Die Domäne mit Verfeinerungstypen modellieren (nicht mit rohen Strings).
- Den Speicher über das Kontextsystem injizieren, sodass Tests ein Mock einsetzen können.
- Anfragen nebenläufig mit begrenzter Verbindungsnebenläufigkeit und
  durch `nursery` verwaltetem geordnetem Herunterfahren bedienen.
- Den Code-Generator mit `@verify(formal)` versehen, um zu beweisen, dass
  jeder erzeugte Code seine Invarianten erfüllt.
- Tests unter `tests/` schreiben, die Speicher und HTTP-Handler prüfen.

## 1. Grundgerüst anlegen {#1-scaffold}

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
# Alle hier verwendeten Module sind in `core` enthalten.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Domänentypen — Typen, die Eigenschaften beweisen {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// Ein Kurzcode: 6–10 Zeichen aus [a-z0-9], ohne Verwechslungsgefahr (kein 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// Eine URL, die wir kürzen wollen: http(s), unter 2048 Bytes.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// Die gespeicherte Zuordnung.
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

Mit diesen Verfeinerungen tragen `Code`- und `TargetUrl`-Werte ihre
Invarianten in sich. `Text.matches` ist ein reiner Teilstring-Iterator,
daher nutzen Regex-Prüfungen `Regex.is_match` (entweder über `rx#"..."`
oder `Regex.new`). Eine Funktion, die `&Code` entgegennimmt, kann keine
ungeprüfte Eingabe erhalten — die Validierung erfolgt einmalig an der Grenze.

## 3. Der Speicher — ein Protokoll, kein konkreter Typ {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// Speicher für den URL-Kürzer — abstrakt, damit wir die
/// Implementierung (In-Memory / Postgres / Redis) tauschen können,
/// ohne die Service-Schicht anzufassen.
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

## 4. Der Code-Generator — Gültigkeit beweisen {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // ohne 0/o/1/l

/// Deterministische Code-Erzeugung aus einem Seed.
/// @verify(formal) beweist, dass das Ergebnis stets ein gültiger Code ist.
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
    out      // Compiler: out ist gemäß den Invarianten ein gültiger Code
}
```

Die `invariant`-Klauseln ermöglichen es dem SMT-Solver, die Nachbedingungen
zu beweisen. Jede hält eine Tatsache fest, die in jeder Schleifeniteration
gilt; zusammen mit der Abbruchbedingung implizieren sie `result.len()
== length` und das Regex-Prädikat.

## 5. Ein In-Memory-Speicher (für Tests und lokale Entwicklung) {#5-an-in-memory-store-for-tests-and-local-dev}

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
        // `core.sync.rwlock.RwLock` ist synchron; halten Sie den Lock-Bereich
        // kurz und halten Sie niemals einen Guard über ein `.await` hinweg.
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

## 6. Die HTTP-Schicht {#6-the-http-layer}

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

/// Eine URL kürzen — erwartet JSON-Body `{"target": "..."}`.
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

    // Dynamisches JSON mit `JsonValue` + `stringify` erzeugen (das getaggte
    // Literal `json#` liefert eine wörtliche Vorlage und interpoliert kein `${...}`).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// Redirect-Handler für /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // Best-Effort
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

/// Eine Weft-Anfrage an den passenden Handler weiterleiten.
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

/// Weft-`Handler`-Adapter, der an `route` delegiert.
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

## 7. Die Server-Schleife — mit begrenzter Nebenläufigkeit {#7-the-server-loop-with-bounded-concurrency}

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

const MAX_INFLIGHT: Int = 1024;     // Obergrenze für gleichzeitige Verbindungen

/// Produktiver `Clock`-Anbieter auf Basis von `Instant`, `SystemTime` und `Time.sleep`.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` ist synchron; verwenden Sie `Time.sleep` statt des
        // lazy `core.async.timer.sleep`-Futures.
        Time.sleep(duration);
    }
}

/// Minimaler stdout-`Logger`-Anbieter für `core.context.standard.Logger`.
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
        // Auf Ctrl+C warten und geordnetes Herunterfahren des Servers auslösen.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // HTTP/1.1-Accept- und Dispatch-Schleife bis zum Abbruch ausführen.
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
        // Multi-Kontext-`provide`: kommagetrennte Bindungen teilen sich einen Block.
        // (`in` leitet einen Gültigkeitsbereich nur für eine einzelne Bindung ein.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Drei Dinge, die auffallen:

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** begrenzt gleichzeitige
  laufende Verbindungen über Wefts `ConnectionLimiter` (bei eigenen
  synchronen Schleifen über `TcpListener.bind` — das synchron arbeitet —
  liefert `core.sync.Semaphore.acquire_guard()` ein blockierendes RAII-Permit).
- **`nursery`** stellt sicher, dass der Signal-Watcher-Task und die
  Server-Schleife eine gemeinsame begrenzte Lebensdauer teilen, sodass das
  Herunterfahren sauber ausläuft, bevor `serve()` zurückkehrt.
- **`provide A = x, B = y { ... }`** bindet mehrere Kontexte für einen
  lexikalischen Gültigkeitsbereich; jede nachgelagerte Funktion deklariert über
  `using [...]`, was sie benötigt.

## 8. Tests {#8-tests}

`verum test` erkennt Top-Level-Funktionen mit `@test` und `@property` in
Dateien unter `tests/`. Legen Sie die Tests in `tests/shortl_test.vr` ab:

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

Tests und formale Verifikation ausführen:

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

`verum verify` leitet `codegen.generate` an den SMT-Solver weiter und
beweist dessen Nachbedingungen **zur Kompilierzeit**. `verum test` führt
anschließend Unit- und Property-Tests aus (standardmäßig 256 generierte Fälle
pro `@property`).

## 9. Ausführen {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# In einer anderen Shell
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Nächste Schritte {#10-what-s-next}

- **Persistenter Speicher**: Schreiben Sie einen `PostgresStore`, der das
  `Store`-Protokoll implementiert. Sonst sind keine Codeänderungen nötig.
- **TLS**: Übergeben Sie ein `TlsConfig.server()` an `server.serve_tls(tls)`
  (siehe [net → TLS](/de/docs/stdlib/net/tls/)).
- **Rate Limiting**: Fügen Sie einen `RateLimiter`-Kontext oder Limits pro IP
  über `ListenerConfig.with_per_ip_max` hinzu.
- **Observability**: Umschließen Sie `ShortlHandler` mit `MetricsLayer` aus
  `core.net.weft.metrics`, um Anfragezahlen und Latenzhistogramme zu erfassen.

## Was Sie gelernt haben {#what-you-learned}

- **Verfeinerungstypen als Domänengrenzen.** `Code` und `TargetUrl`
  weisen ungültige Werte bereits bei der Konstruktion ab; nachgelagerter Code
  prüft nie erneut.
- **Kontextprotokolle für DI.** Ein `Store`-Protokoll, eine In-Memory-Implementierung
  für Tests, für die Produktion austauschbar — ohne Mocking-Framework.
- **`@verify(formal)` mit Schleifeninvarianten.** Die Nachbedingung des
  Code-Generators wird von `verum verify` bewiesen, nicht bloß getestet.
- **Strukturierte Nebenläufigkeit mit begrenzter Last.** `WeftApp` begrenzt
  gleichzeitige Verbindungen und `nursery` begrenzt das geordnete Herunterfahren.

## Siehe auch {#see-also}

- **[HTTP-Server-Cookbook](/de/docs/cookbook/http-server)** — eine kleinere Variante.
- **[Tutorial zu verifizierten Datenstrukturen](/de/docs/tutorials/verified-data-structure)**
  — tiefergehende SMT-Verifikation.
- **[Nursery-Cookbook](/de/docs/cookbook/nursery)** — Muster für strukturierte Nebenläufigkeit.
