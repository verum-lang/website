---
sidebar_position: 4
title: Tworzenie zweryfikowanej usługi HTTP
description: Mały skracacz adresów URL z typami uściślającymi, współbieżnością opartą na nursery i wstrzykiwaną warstwą przechowywania danych.
locale: "pl"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/pl/docs/tutorials/http-service"
---

# Tworzenie zweryfikowanej usługi HTTP {#build-a-verified-http-service}

**Czas: 60 minut. Wymagania wstępne: [Hello, World](/pl/docs/getting-started/hello-world),
[Serwer HTTP — receptura](/pl/docs/cookbook/http-server), [Wzorce uściślania](/pl/docs/cookbook/refinements).**

:::caution{title="Pokrycie backendu"}

Współdzielona atomowa flaga opróżniania jest objęta testami odbiorników w interpreterze
i w kodzie natywnym. Nie dowodzi to jednak pełnego cyklu życia serwera. Obsługa żądań,
limity czasu, anulowanie oraz zwalnianie zasobów wymagają sprawdzenia w wybranym
backendzie; natywne zwalnianie strażników (guards) pozostaje niekompletne. Zobacz
[Listener](/pl/docs/stdlib/net/weft/listener) oraz
[pokrycie backendów asynchronicznych](/pl/docs/stdlib/async).

:::

Zbudujemy `shortl` — skracacz adresów URL. Przyjmuje URL przez
POST, zapisuje go pod krótkim kodem i przekierowuje odwiedzających
`/s/<code>` na oryginalny adres. Po drodze:

- Zamodelujemy domenę za pomocą typów uściślających (zamiast zwykłych napisów).
- Wstrzykniemy magazyn danych przez system kontekstów, aby testy mogły podstawić atrapę.
- Obsłużymy żądania współbieżnie z ograniczoną liczbą jednoczesnych połączeń oraz
  łagodnym zamykaniem zarządzanym przez `nursery`.
- Dodamy `@verify(formal)` do generatora kodów, aby udowodnić, że każdy
  wygenerowany kod spełnia swoje niezmienniki.
- Napiszemy testy w katalogu `tests/` sprawdzające magazyn danych oraz procedury obsługi HTTP.

## 1. Szablon projektu {#1-scaffold}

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
# Wszystkie używane tu moduły znajdują się w `core`.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Typy domenowe — typy, które dowodzą własności {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// Krótki kod: 6–10 znaków z [a-z0-9], z wyłączeniem mylących 0/o/1/l.
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// Adres URL, który możemy skrócić: http(s), poniżej 2048 bajtów.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// Przechowywane mapowanie.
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

Dzięki tym uściśleniom wartości `Code` oraz `TargetUrl` niosą swoje
niezmienniki. `Text.matches` jest zwykłym iteratorem podciągów, dlatego
sprawdzenia wyrażeń regularnych używają `Regex.is_match` (poprzez `rx#"..."`
lub `Regex.new`). Funkcja przyjmująca `&Code` nie może otrzymać niesprawdzonych
danych wejściowych — walidacja odbywa się raz, na granicy systemu.

## 3. Magazyn danych — protokół zamiast konkretnej implementacji {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// Magazyn danych dla skracacza URL — abstrakcyjny, aby można było
/// podmienić implementację (w pamięci / Postgres / Redis) bez
/// dotykania warstwy usługowej.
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

## 4. Generator kodów — dowodzenie poprawności {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // bez 0/o/1/l

/// Deterministyczne generowanie kodu na podstawie ziarna.
/// @verify(formal) dowodzi, że wynik jest zawsze poprawnym typem Code.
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
    out      // kompilator: out jest poprawnym Code zgodnie z niezmiennikami
}
```

Klauzule `invariant` pozwalają solwerowi SMT udowodnić warunki końcowe.
Każda z nich utrwala fakt zachodzący w każdej iteracji pętli; w połączeniu
z warunkiem wyjścia implikują `result.len() == length` oraz predykat
wyrażenia regularnego.

## 5. Magazyn w pamięci (do testów i lokalnego programowania) {#5-an-in-memory-store-for-tests-and-local-dev}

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
        // `core.sync.rwlock.RwLock` jest synchroniczne; utrzymuj krótki
        // zasięg blokady i nigdy nie trzymaj strażnika przez `.await`.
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

## 6. Warstwa HTTP {#6-the-http-layer}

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

/// Skróć adres URL — przyjmuje ciało JSON `{"target": "..."}`.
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

    // Zbuduj dynamiczny JSON z `JsonValue` + `stringify` (literał z tagiem
    // `json#` emituje dosłowny szablon i nie interpoluje `${...}`).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// Procedura przekierowania dla /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // w miarę możliwości (best-effort)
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

/// Kieruj żądanie Weft do pasującej procedury obsługi.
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

/// Adapter `Handler` dla Weft delegujący do `route`.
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

## 7. Pętla serwera — z ograniczoną współbieżnością {#7-the-server-loop-with-bounded-concurrency}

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

const MAX_INFLIGHT: Int = 1024;     // górne ograniczenie współbieżnych połączeń

/// Produkcyjny dostawca `Clock` oparty na `Instant`, `SystemTime` i `Time.sleep`.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` jest synchroniczne; użyj `Time.sleep` zamiast leniwego
        // obiektu future `core.async.timer.sleep`.
        Time.sleep(duration);
    }
}

/// Minimalny dostawca `Logger` na stdout dla `core.context.standard.Logger`.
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
        // Obserwuj Ctrl+C i wyzwól zamykanie serwera.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // Prowadź pętlę akceptowania i rozsyłania HTTP/1.1 aż do anulowania.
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
        // Wielokontekstowe `provide`: wiązania rozdzielone przecinkami współdzielą jeden blok.
        // (`in` wprowadza zakres wyłącznie dla pojedynczego wiązania.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Trzy rzeczy warte uwagi:

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** ogranicza liczbę
  równoczesnych aktywnych połączeń za pomocą `ConnectionLimiter` w Weft
  (dla własnych synchronicznych pętli nad `TcpListener.bind` — które jest
  synchroniczne — blokującego pozwolenia RAII dostarcza
  `core.sync.Semaphore.acquire_guard()`).
- **`nursery`** gwarantuje, że zadanie obserwujące sygnał oraz pętla
  serwera współdzielą ograniczony czas życia, dzięki czemu zamykanie
  opróżnia połączenia przed powrotem z `serve()`.
- **`provide A = x, B = y { ... }`** wiąże wiele kontekstów dla jednego
  zakresu leksykalnego; każda funkcja niżej deklaruje swoje potrzeby
  poprzez `using [...]`.

## 8. Testy {#8-tests}

`verum test` wykrywa funkcje najwyższego poziomu `@test` oraz `@property`
w plikach w katalogu `tests/`. Umieść testy w `tests/shortl_test.vr`:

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

Uruchom testy oraz weryfikację formalną:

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

`verum verify` przekazuje `codegen.generate` do solwera SMT i dowodzi
jego warunków końcowych **w czasie kompilacji**. Następnie `verum test`
uruchamia testy jednostkowe oraz własnościowe (domyślnie 256 wygenerowanych
przypadków na każdy `@property`).

## 9. Uruchomienie {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# W drugiej powłoce
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Co dalej {#10-what-s-next}

- **Trwały magazyn danych**: napisz `PostgresStore` implementujący protokół
  `Store`. Bez zmian w pozostałym kodzie.
- **TLS**: przekaż `TlsConfig.server()` do `server.serve_tls(tls)` (zobacz
  [net → TLS](/pl/docs/stdlib/net/tls/)).
- **Ograniczanie częstości żądań (rate limiting)**: dodaj kontekst
  `RateLimiter` lub limity na adres IP przez `ListenerConfig.with_per_ip_max`.
- **Obserwowalność**: opakuj `ShortlHandler` w `MetricsLayer` z
  `core.net.weft.metrics`, aby rejestrować liczniki żądań i histogramy opóźnień.

## Czego się nauczyłeś {#what-you-learned}

- **Typy uściślające jako granice domeny.** `Code` oraz `TargetUrl`
  odrzucają niepoprawne wartości przy konstrukcji; kod niżej nigdy nie
  musi ich ponownie sprawdzać.
- **Protokoły kontekstowe do wstrzykiwania zależności (DI).** Jeden protokół
  `Store`, implementacja w pamięci do testów, podmiana na produkcję — bez
  żadnego frameworka do mockowania.
- **`@verify(formal)` z niezmiennikami pętli.** Warunek końcowy generatora
  kodów jest udowodniony przez `verum verify`, a nie tylko przetestowany.
- **Współbieżność strukturalna z ograniczonym obciążeniem.** `WeftApp`
  ogranicza równoczesne połączenia, a `nursery` wyznacza zakres łagodnego zamykania.

## Zobacz także {#see-also}

- **[Serwer HTTP — książka kucharska](/pl/docs/cookbook/http-server)** — krótsza wersja.
- **[Samouczek zweryfikowanej struktury danych](/pl/docs/tutorials/verified-data-structure)**
  — głębsza weryfikacja SMT.
- **[Nursery — książka kucharska](/pl/docs/cookbook/nursery)** — wzorce współbieżności strukturalnej.
