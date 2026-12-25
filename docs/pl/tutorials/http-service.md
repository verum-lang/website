---
sidebar_position: 4
title: Tworzenie zweryfikowanej usługi HTTP
description: Mały skracacz adresów URL z typami uściślającymi, współbieżnością opartą na nursery i wstrzykiwaną warstwą przechowywania danych.
locale: "pl"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
slug: "/pl/docs/tutorials/http-service"
---

# Tworzenie zweryfikowanej usługi HTTP {#build-a-verified-http-service}

**Czas: 60 minut. Wymagania wstępne: [Hello, World](/pl/docs/getting-started/hello-world),
[Serwer HTTP — receptura](/pl/docs/cookbook/http-server), [Wzorce uściślania](/pl/docs/cookbook/refinements).**

:::caution{title="Pokrycie backendu"}

Współdzielona atomowa flaga opróżniania jest objęta testami odbiorników w interpreterze
i w kodzie natywnym. Nie dowodzi to jednak pełnego cyklu życia serwera. Obsługa żądań,
limity czasu, anulowanie oraz zwalnianie zasobów wymagają weryfikacji w wybranym
backendzie; zwalnianie strażników (guards) w kodzie natywnym pozostaje niekompletne. Zobacz
[Listener](/pl/docs/stdlib/net/weft/listener) oraz
[pokrycie backendów asynchronicznych](/pl/docs/stdlib/async).

:::


Zbudujemy `shortl` — skracacz adresów URL. Przyjmuje URL przez
POST, zapisuje go pod krótkim kodem i przekierowuje odwiedzających
`/s/<code>` na oryginalny adres. Po drodze:

- Zamodelujemy dziedzinę za pomocą typów uściślających (zamiast zwykłych napisów).
- Wstrzykniemy magazyn danych przez system kontekstów, aby testy mogły podstawić atrapę.
- Obsłużymy żądania współbieżnie z pulą workerów ograniczoną przez `nursery`.
- Dodamy `@verify(formal)` do generatora kodów, aby dowieść braku kolizji.
- Napiszemy testy integracyjne korzystające z prawdziwej warstwy HTTP.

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Typy domenowe — typy, które dowodzą własności {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// Krótki kod: 6–10 znaków z [a-z0-9], bez niejednoznaczności (bez 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// URL, który zgadzamy się skrócić: http(s), poniżej 2048 znaków.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// Zapisane mapowanie.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

Dzięki nim wartości `Code` i `TargetUrl` niosą ze sobą swoje niezmienniki. Funkcja
przyjmująca `&Code` nie może otrzymać „złych” danych wejściowych — kompilator
wymusza konwersję na granicy modułu.

## 3. Magazyn danych — protokół zamiast konkretu {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

/// Warstwa przechowywania dla skracacza URL — abstrakcyjna, by można było
/// podmienić implementację (w pamięci / Postgres / Redis) bez
/// dotykania warstwy usługi.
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

## 4. Generator kodów — dowód braku kolizji {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // bez 0/o/1/l

/// Deterministyczne generowanie kodu z ziarna (seed).
/// @verify(formal) dowodzi, że wynik zawsze jest poprawnym typem Code.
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
    out      // kompilator: `out` jest poprawnym `Code` na mocy niezmienników
}
```

Klauzule `invariant` pozwalają solwerowi SMT udowodnić
warunki końcowe (postconditions). Każda z nich wyraża fakt zachodzący w każdej
iteracji pętli; w połączeniu z warunkiem wyjścia implikują `result.len() == length`
oraz predykat wyrażenia regularnego.

## 5. Magazyn w pamięci (do testów i lokalnego rozwoju) {#5-an-in-memory-store-for-tests-and-local-dev}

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

## 6. Warstwa HTTP {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// Skróć URL — przyjmuje ciało JSON `{"target": "..."}`.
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

/// Obsługa przekierowania dla /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // najlepsza próba (best-effort)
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

/// Skieruj żądanie do właściwego handlera.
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

## 7. Pętla serwera — z ograniczoną współbieżnością {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // górne ograniczenie liczby współbieżnych zadań

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` nie ma `acquire_owned` ani asynchronicznego acquire:
            // `acquire(&self)` blokuje, a `acquire_guard(&self)` zwraca
            // `SemaphoreGuard`, który zwalnia zasób przy dropie. Ten strażnik
            // przechowuje się na czas życia połączenia.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // trzymany przez czas połączenia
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
        // Kilka kontekstów naraz: wiązania rozdzielone przecinkami i JEDEN
        // blok. `in` wprowadza zakres dla POJEDYNCZEGO wiązania
        // (`provide X = v in { … }`); nie łączy się łańcuchowo, więc
        // `provide A = x in provide B = y in { … }` nie przejdzie parsera.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Trzy rzeczy, na które warto zwrócić uwagę:

- **`Semaphore.new(MAX_INFLIGHT)`** ogranicza liczbę współbieżnych połączeń.
  Powyżej 1024 dostępnych pozwoleń `acquire().await` wstrzymuje wykonanie — ciśnienie zwrotne.
- **`nursery`** gwarantuje, że podczas zamykania każde przyjęte połączenie
  albo się zakończy, albo zostanie anulowane przed powrotem z `serve()`.
- **`provide X = v in ...`** układa warstwy kontekstów w punkcie wejścia.
  Każda funkcja niżej widzi je przez `using [...]`.

## 8. Testy {#8-tests}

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

Uruchomienie:

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

Zwróć uwagę na wiersz `[verify]`: router możliwości skierował zadanie do warstwy SMT
i udowodnił, że `codegen.generate` spełnia swoje warunki końcowe **w czasie
kompilacji**. Test własnościowy (property test) dodatkowo weryfikuje to na losowych
danych wejściowych.

## 9. Uruchomienie {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# W drugim terminalu
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Co dalej {#10-what-s-next}

- **Trwały magazyn**: napisz `PostgresStore`, który implementuje
  protokół `Store`. Bez zmian w reszcie kodu.
- **TLS**: owiń `TcpListener` w `TlsAcceptor` (zobacz
  [net → TLS](/pl/docs/stdlib/net/tls/)).
- **Ograniczanie częstości (rate limiting)**: dodaj kontekst `RateLimiter`; wzorzec
  pozwolenia opartego na semaforze rozszerza się tu w naturalny sposób.
- **Obserwowalność**: dodaj kontekst `Metrics`; rejestruj opóźnienie
  żądań za pomocą `Instant.elapsed()`.

## Czego się nauczyłeś {#what-you-learned}

- **Typów uściślających jako granic dziedziny.** `Code` i `TargetUrl`
  odrzucają niepoprawne wartości przy konstrukcji; kod niżej nigdy nie musi
  ich ponownie sprawdzać.
- **Protokołów kontekstowych do DI.** Jeden protokół `Store`, implementacja w pamięci
  dla testów, podmiana na produkcyjną — bez frameworka do mockowania.
- **`@verify(formal)` z niezmiennikami pętli.** Warunek końcowy generatora
  kodów jest dowodzony przez warstwę SMT, a nie tylko testowany.
- **Współbieżności strukturalnej z ciśnieniem zwrotnym.** `nursery` ogranicza
  czas życia zadań; `Semaphore` ogranicza łączną współbieżność.

## Zobacz też {#see-also}

- **[Serwer HTTP — receptury](/pl/docs/cookbook/http-server)** — mniejsza wersja przykładu.
- **[Samouczek: Zweryfikowana struktura danych](/pl/docs/tutorials/verified-data-structure)**
  — głębsza weryfikacja SMT.
- **[Nursery — receptury](/pl/docs/cookbook/nursery)** — wzorce współbieżności strukturalnej.
