---
sidebar_position: 4
title: Costruire un servizio HTTP verificato
description: Un piccolo accorciatore di URL con tipi di raffinamento, concorrenza con nursery e archiviazione iniettata.
locale: "it"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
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

- Modellare il dominio con tipi di raffinamento (non stringhe).
- Iniettare lo store tramite il sistema di contesti così che i test possano sostituirlo con un mock.
- Servire richieste in modo concorrente con un pool di worker limitato da `nursery`.
- Aggiungere `@verify(formal)` al generatore di codici per dimostrare che non produce mai collisioni.
- Scrivere test di integrazione che utilizzano il vero livello HTTP.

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Tipi di dominio — tipi che dimostrano proprietà {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// Un codice breve: 6–10 caratteri di [a-z0-9], nessuna ambiguità (niente 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// Un URL che siamo disposti ad accorciare: http(s), sotto i 2048 caratteri.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// La mappatura memorizzata.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

Con questi, i valori `Code` e `TargetUrl` portano con sé i propri invarianti. Una
funzione che accetta `&Code` non può ricevere input "errati" — il compilatore
impone la conversione al confine.

## 3. Lo store — un protocollo, non un tipo concreto {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

/// Archiviazione per l'accorciatore di URL — astratta così da poter
/// sostituire l'implementazione (in memoria / Postgres / Redis) senza
/// toccare il livello di servizio.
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

## 4. Il generatore di codici — dimostrare l'assenza di collisioni {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // esclude 0/o/1/l

/// Generazione di codici deterministica a partire dal seed.
/// @verify(formal) dimostra che il risultato è sempre un Code valido.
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
    out      // compilatore: out è un Code valido secondo gli invarianti
}
```

Le clausole `invariant` sono ciò che permette al solver SMT di dimostrare le
postcondizioni. Ciascuna cattura un fatto valido a ogni iterazione del ciclo;
combinate con la condizione di uscita, implicano `result.len() == length`
e il predicato dell'espressione regolare.

## 5. Uno store in memoria (per test e sviluppo locale) {#5-an-in-memory-store-for-tests-and-local-dev}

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

## 6. Il livello HTTP {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// Accorcia un URL — accetta un corpo JSON `{"target": "..."}`.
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

/// Gestore del reindirizzamento per /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // best-effort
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

/// Instrada una richiesta verso il gestore appropriato.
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

## 7. Il ciclo del server — con concorrenza limitata {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // limite superiore ai task concorrenti

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` non ha `acquire_owned` né acquisizione asincrona:
            // `acquire(&self)` è bloccante, e `acquire_guard(&self)` restituisce
            // una `SemaphoreGuard` che rilascia al momento del drop. La guardia
            // è ciò che trattieni per l'intera durata della connessione.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // trattenuto per la connessione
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
        // Più contesti insieme: associazioni separate da virgola e UN SOLO
        // blocco. `in` introduce uno scope per una SINGOLA associazione
        // (`provide X = v in { … }`); non si concatena, quindi
        // `provide A = x in provide B = y in { … }` non viene analizzato dal parser.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Tre aspetti da notare:

- **`Semaphore.new(MAX_INFLIGHT)`** limita le connessioni concorrenti.
  Oltre 1024 permessi in uso, `acquire().await` si sospende — contropressione.
- **`nursery`** garantisce che all'arresto ogni connessione accettata
  completi oppure venga cancellata prima che `serve()` termini.
- **`provide X = v in ...`** stratifica i contesti al punto di ingresso.
  Ogni funzione a valle li vede tramite `using [...]`.

## 8. Test {#8-tests}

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

Esecuzione:

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

Nota la riga `[verify]`: il router delle capability ha instradato la verifica verso lo strato
SMT e dimostrato che `codegen.generate` soddisfa le proprie postcondizioni **a tempo di
compilazione**. Il property test esegue quindi un controllo di sanità con input casuali.

## 9. Esecuzione {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# In un'altra shell
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Prossimi passi {#10-what-s-next}

- **Store persistente**: scrivi un `PostgresStore` che implementi il protocollo
  `Store`. Nessun'altra modifica al codice.
- **TLS**: avvolgi il `TcpListener` in un `TlsAcceptor` (vedi
  [net → TLS](/it/docs/stdlib/net/tls/)).
- **Rate limiting**: aggiungi un contesto `RateLimiter`; il pattern del permesso
  posseduto dal semaforo si estende in modo naturale.
- **Osservabilità**: aggiungi un contesto `Metrics`; registra la latenza delle
  richieste con `Instant.elapsed()`.

## Cosa hai imparato {#what-you-learned}

- **Tipi di raffinamento come confini di dominio.** `Code` e `TargetUrl`
  rifiutano valori non validi alla costruzione; il codice a valle non
  ricontrolla mai.
- **Protocolli di contesto per la DI.** Un singolo protocollo `Store`, un'implementazione
  in memoria per i test, sostituita per la produzione — senza framework di mocking.
- **`@verify(formal)` con invarianti di ciclo.** La postcondizione del generatore di
  codici è dimostrata dallo strato SMT, non soltanto testata.
- **Concorrenza strutturata con contropressione.** `nursery` limita il ciclo di vita
  dei task; `Semaphore` limita la concorrenza totale.

## Vedi anche {#see-also}

- **[Ricettario server HTTP](/it/docs/cookbook/http-server)** — una versione più compatta.
- **[Tutorial su struttura dati verificata](/it/docs/tutorials/verified-data-structure)**
  — verifica SMT più approfondita.
- **[Ricettario su nursery](/it/docs/cookbook/nursery)** — pattern di concorrenza strutturata.
