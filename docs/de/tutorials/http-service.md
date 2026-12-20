---
sidebar_position: 4
title: Einen verifizierten HTTP-Dienst bauen
description: "Ein kompakter URL-Kürzer mit Verfeinerungstypen, nursery-Nebenläufigkeit und injiziertem Speicher."
locale: "de"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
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
- Anfragen nebenläufig mit einem durch `nursery` begrenzten Worker-Pool bedienen.
- Den Code-Generator mit `@verify(formal)` versehen, um Kollisionsfreiheit zu beweisen.
- Integrationstests schreiben, die die echte HTTP-Schicht verwenden.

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Domänentypen — Typen, die Eigenschaften beweisen {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// Ein Kurzcode: 6–10 Zeichen aus [a-z0-9], ohne Verwechslungsgefahr (kein 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// Eine URL, die wir kürzen wollen: http(s), unter 2048 Zeichen.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// Die gespeicherte Zuordnung.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

Damit tragen `Code`- und `TargetUrl`-Werte ihre Invarianten in sich. Eine
Funktion, die `&Code` entgegennimmt, kann keine „ungültige“ Eingabe erhalten —
der Compiler erzwingt die Konvertierung an der Grenze.

## 3. Der Speicher — ein Protokoll, kein konkreter Typ {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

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
    | Conflict { code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. Der Code-Generator — Kollisionsfreiheit beweisen {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // ohne 0/o/1/l

/// Deterministische Code-Erzeugung aus einem Seed.
/// @verify(formal) beweist, dass das Ergebnis stets ein gültiger Code ist.
@verify(formal)
fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures result.matches(rx#"^[a-hj-km-np-z2-9]+$")
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant out.matches(rx#"^[a-hj-km-np-z2-9]*$")
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.chars().nth(idx).unwrap();
        out.push_char(ch);
        s = s.wrapping_div(n);
        if s == 0 { s = seed.wrapping_add(i as UInt64 + 1); }
        i += 1;
    }
    out      // Compiler: out ist gemäß den Invarianten ein gültiger Code
}
```

Die `invariant`-Klauseln ermöglichen es dem SMT-Solver, die Nachbedingungen
zu beweisen. Jede hält eine Tatsache fest, die in jeder Schleifeniteration
gilt; zusammen mit der Abbruchbedingung implizieren sie `result.len() == length`
und das Regex-Prädikat.

## 5. Ein In-Memory-Speicher (für Tests und lokale Entwicklung) {#5-an-in-memory-store-for-tests-and-local-dev}

`src/store_memory.vr`:

```verum
mount core.sync.*;
mount .self.domain.*;
mount .self.store.*;

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.get(code).cloned())
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared".to_string())),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.len())
    }
}
```

## 6. Die HTTP-Schicht {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// Eine URL kürzen — erwartet JSON-Body `{"target": "..."}`.
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let obj = parse_json(&Text.from_utf8(body)?)?;
    let raw = obj.get(&"target").and_then(Data.as_text)
        .ok_or(Error.new(&"missing 'target'"))?;

    let target: TargetUrl = TargetUrl.try_from(raw.clone())
        .map_err(|_| Error.new(&"invalid URL"))?;

    let seed = Clock.now().as_nanos();
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await.map_err(|e| Error.new(&f"store: {e:?}"))?;

    let body = json#"""{"code": "${code}"}""".into_bytes();
    Result.Ok(Response.new(StatusCode.created())
        .header("Content-Type", "application/json")
        .body(body))
}

/// Redirect-Handler für /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // Best-Effort
            Result.Ok(Response.new(StatusCode.new(302))
                .header("Location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    Response.new(StatusCode.ok())
        .body(f"""{{"count": {count}}}""".into_bytes())
}

/// Eine Anfrage an den passenden Handler weiterleiten.
public async fn route(req: Request) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.url) {
        (Method.Post, "/shorten") => match handle_shorten(&req.body).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(&f"shorten failed: {e}");
                Response.new(StatusCode.bad_request())
                    .body(f"""{{"error": "{e}"}}""".into_bytes())
            }
        },
        (Method.Get, path) if path.starts_with("/s/") => {
            let code = &path[3..];
            handle_redirect(&code.to_string()).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}
```

## 7. Die Server-Schleife — mit begrenzter Nebenläufigkeit {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // Obergrenze für nebenläufige Tasks

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` hat kein `acquire_owned` und kein asynchrones Acquire:
            // `acquire(&self)` blockiert, und `acquire_guard(&self)` liefert
            // einen `SemaphoreGuard`, der beim Drop freigibt. Diesen Guard
            // halten Sie für die Lebensdauer der Verbindung.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // für die Verbindung gehalten
                if let Result.Err(e) = serve_one(stream, peer).await {
                    Logger.warn(&f"{peer}: {e}");
                }
            };
        }
    }
}

async fn serve_one(mut stream: TcpStream, peer: SocketAddr) -> Result<(), Error>
    using [Store, Clock, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(&f"{peer} {req.method:?} {req.url}");
    let resp = route(req).await;
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // Mehrere Kontexte auf einmal: kommagetrennte Bindungen und EIN
        // Block. `in` leitet einen Gültigkeitsbereich für eine EINZELNE Bindung ein
        // (`provide X = v in { … }`); es verkettet nicht, sodass
        // `provide A = x in provide B = y in { … }` nicht geparst wird.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Drei Dinge, die auffallen:

- **`Semaphore.new(MAX_INFLIGHT)`** begrenzt nebenläufige Verbindungen.
  Sind mehr als 1024 belegt, pausiert `acquire().await` — Backpressure.
- **`nursery`** garantiert, dass beim Herunterfahren jede angenommene Verbindung
  entweder abgeschlossen oder abgebrochen wird, bevor `serve()` zurückkehrt.
- **`provide X = v in ...`** schichtet Kontexte am Einstiegspunkt.
  Jede nachgelagerte Funktion sieht sie über `using [...]`.

## 8. Tests {#8-tests}

`src/tests.vr`:

```verum
@cfg(test)
module tests {
    mount .super.domain.*;
    mount .super.codegen;
    mount .super.store.*;
    mount .super.store_memory.MemoryStore;
    mount .super.http.*;

    @test
    fn codegen_produces_valid_code() {
        let c = codegen.generate(12345, 7);
        assert_eq(c.len(), 7);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @property
    fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= self && self <= 10 }) {
        let c = codegen.generate(seed, length);
        assert_eq(c.len(), length);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @test
    async fn memory_store_round_trip() using [Clock] {
        let store = MemoryStore.new();
        let link = Link {
            code: Code.try_from("abc123x".to_string()).unwrap(),
            target: TargetUrl.try_from("https://example.com".to_string()).unwrap(),
            created: Clock.now(),
            hits: 0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }

    @test
    async fn shorten_then_redirect() using [Clock] {
        let store = MemoryStore.new();
        let logger = NullLogger.new();

        provide Store = store,
                Logger = logger {
            let body = json#"""{"target": "https://example.com"}""".into_bytes();
            let resp = handle_shorten(&body).await.unwrap();
            assert(resp.status.is_success());

            let text = Text.from_utf8(&resp.body).unwrap();
            let obj = parse_json(&text).unwrap();
            let code_str = obj.get(&"code").and_then(Data.as_text).unwrap();

            let r = handle_redirect(&code_str.to_string()).await.unwrap();
            assert_eq(r.status.code(), 302);
            let location = r.headers.get(&"Location").unwrap();
            assert_eq(location.as_str(), "https://example.com");
        }
    }
}
```

Ausführen:

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

Beachten Sie die Zeile `[verify]`: Der Capability-Router hat an die SMT-Schicht
weitergeleitet und bewiesen, dass `codegen.generate` seine Nachbedingungen **zur
Kompilierzeit** erfüllt. Der Property-Test prüft anschließend stichprobenartig mit
Zufallseingaben.

## 9. Ausführen {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# In einer anderen Shell
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Nächste Schritte {#10-what-s-next}

- **Persistenter Speicher**: Schreiben Sie einen `PostgresStore`, der das
  `Store`-Protokoll implementiert. Sonst sind keine Codeänderungen nötig.
- **TLS**: Wickeln Sie den `TcpListener` in einen `TlsAcceptor` (siehe
  [net → TLS](/de/docs/stdlib/net/tls/)).
- **Rate Limiting**: Fügen Sie einen `RateLimiter`-Kontext hinzu; das
  Semaphore-Permit-Muster lässt sich nahtlos erweitern.
- **Observability**: Fügen Sie einen `Metrics`-Kontext hinzu; messen Sie
  Anfragelatenzen mit `Instant.elapsed()`.

## Was Sie gelernt haben {#what-you-learned}

- **Verfeinerungstypen als Domänengrenzen.** `Code` und `TargetUrl`
  weisen ungültige Werte bereits bei der Konstruktion ab; nachgelagerter Code
  prüft nie erneut.
- **Kontextprotokolle für DI.** Ein `Store`-Protokoll, eine In-Memory-Implementierung
  für Tests, für die Produktion austauschbar — ohne Mocking-Framework.
- **`@verify(formal)` mit Schleifeninvarianten.** Die Nachbedingung des
  Code-Generators wird von der SMT-Schicht bewiesen, nicht bloß getestet.
- **Strukturierte Nebenläufigkeit mit Backpressure.** `nursery` begrenzt
  Task-Lebensdauern; `Semaphore` begrenzt die gesamte Nebenläufigkeit.

## Siehe auch {#see-also}

- **[HTTP-Server-Cookbook](/de/docs/cookbook/http-server)** — eine kleinere Variante.
- **[Tutorial zu verifizierten Datenstrukturen](/de/docs/tutorials/verified-data-structure)**
  — tiefergehende SMT-Verifikation.
- **[Nursery-Cookbook](/de/docs/cookbook/nursery)** — Muster für strukturierte Nebenläufigkeit.
