---
sidebar_position: 1
title: "Weft — framework server verificabile"
description: "Service / Layer / Handler / Router, trasporti, rotte con tipi di raffinamento, integrazione del supervisore, simulazione deterministica, filtri WASM, identità SPIFFE. Framework server Verum."
locale: "it"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "1b631d6780e2e25e"
slug: "/it/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (dall'inglese *weft*, la trama del tessitore — il filo trasversale che
lega l'ordito in un tessuto) è il framework server di Verum. Combina layer di
servizio componibili e instradamento con rotte dotate di tipi di raffinamento,
verifiche delle proprietà computazionali sui middleware, macchine a stati di
protocollo con tipi dipendenti, supervisione in stile OTP e nursery di
connessione strutturalmente concorrenti.

:::caution{title="Copertura di listener e arresto"}

Controlli mirati sull'interprete e sul backend nativo preservano i valori
memorizzati tramite `Shared<AtomicBool>` e `Shared<AtomicInt>`. Questi
controlli atomici non stabiliscono un ciclo di vita completo per listener,
cancellazione o arresto.

I controlli HTTP nell'interprete coprono risposte binarie, scadenze degli
header e cancellazione prima della lettura. La durata di vita delle guardie
dei mutex rimane incompleta e la propagazione della cancellazione in codice
nativo nonché il servizio end-to-end richiedono una validazione separata.
Tratta le API seguenti come contratti soggetti a tali limiti; consulta
[copertura del backend asincrono](/it/docs/stdlib/async#backend-coverage) e
[durata di vita delle guardie](/it/docs/language/async-concurrency#mutex-rwlock).
:::

Questa pagina funge da riferimento di navigazione del framework. Ogni sezione
mappa un'area funzionale al modulo `core/net/weft/*.vr` che la implementa.

## Piramide architetturale {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APPLICAZIONE      codice utente: handler, DI, business  |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + estrattori|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOLLO        HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNESSIONE       nursery che avvolge Transport + FSM   |
+-------------------------------------------------------------+
| L1  TRASPORTO         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REATTORE          IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISIONE      albero di supervisione su L0..L5      |
+-------------------------------------------------------------+
```

Il livello `S` non è un altro strato, bensì un asse ortogonale: qualsiasi nodo
da L0 (reattore) a L6 (business) può essere un figlio supervisionato di un
albero OTP. L'albero viene descritto in modo dichiarativo nella funzione radice
`fn main()` e validato dai tipi a tempo di compilazione.

## Mappa dei moduli {#module-map}

| Modulo | File | Scopo |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + layer `Identity`. |
| `error` | `core/net/weft/error.vr` | Protocollo `IntoResponse`, tassonomia `WeftError`, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Costruttori di risposte a funzione libera: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, protocollo `Handler`, estrattori (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Estrattore `Json<T>` con cinque controlli (content-type / limite di dimensione / UTF-8 / parsing / materializzazione) più il protocollo `JsonDeserialize<T>`. |
| `router` | `core/net/weft/router.vr` | Router ad albero radix: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | Protocollo byte-duplex `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until` e implementazione blanket per `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | Pipeline HTTP/1.1 per connessione (keep-alive, input chunked, scadenze, drain, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` più ciclo di accept, protocollo `ConnectionRunner`, `PlainHttp1Runner`, `SO_REUSEPORT`, arresto in due fasi. |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`, `IoUringAcceptStrategy`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy`. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)` più `child_spec()` per l'integrazione con il supervisore. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, riutilizzando `core.net.tls`. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (valori predefiniti rigorosi contro Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, impostazioni TLS ibride post-quantum predefinite. |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`, `WarpH3Server<H>`, `WarpRequestHandler<H>` — adattatore server HTTP/3 su `core.net.h3.server`. |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | Helper di conversione HTTP/3 indipendenti dal trasporto (`h3_to_weft_request`, `weft_to_h3_response`, `error_to_h3_response`). |
| `h3_priority` | `core/net/weft/h3_priority.vr` | Priorità estensibili RFC 9218 — urgenza 0..7 + flag incrementale (`PrioritySlot`, `extract`, `header_is_valid`). |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` applica una policy alle richieste contrassegnate come early data. Le richieste rifiutate ricevono per impostazione predefinita HTTP 425. Le richieste inoltrate mantengono il tipo di errore dell'handler interno. |
| `websocket` | `core/net/weft/websocket.vr` | Handshake completo RFC 6455, riassemblaggio CONT, auto-PONG, eco Close, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (compatibile a livello wire con gRPC) — 17 codici di stato più mappatura HTTP più `rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Concessione di arena per richiesta con reset al drop tramite RAII; invalidazione generazionale O(1) basata su CBGR. |
| `bufpool` | `core/net/weft/bufpool.vr` | Pool di buffer di byte a slot fissi (`BufferPool`, `BufferHandle` affine) con supporto Linux `register_with_iouring` / `unregister_iouring` e semplici slot del pool sugli altri target. |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (ammissione basata sul tempo di permanenza), `WfqLayer` equo per tenant. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — porting dell'algoritmo Vegas. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` per la propagazione della scadenza per singola richiesta. |
| `tracing` | `core/net/weft/tracing.vr` | Propagazione di W3C Trace Context, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Registro in formato testuale Prometheus, metriche standard per RPS / istogramma di latenza / conteggio connessioni. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | Esportatore push OTLP/gRPC + OTLP/HTTP+JSON, hook per campionamento tail-based, allegato di exemplar. |
| `health` | `core/net/weft/health.vr` | Liveness, verifiche di readiness registrate e token di arresto. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` più fabbriche (`int_between`, `text_one_of`, `slug`) ed estrattori (`refined_path_int`, `refined_path_text`). |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Primitive per Deterministic Simulation Testing — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` verifica la lunghezza minima dell'header e il magic Wasm. Il layer conta le invocazioni e inoltra ciascuna richiesta all'handler interno, preservandone il tipo di errore. L'esecuzione del modulo e l'applicazione dei limiti di risorse non sono disponibili. |

**Totale:** 33 sottomoduli di weft riesportati da `core/net/weft/mod.vr`, più `core/net/proxy/` — il kit
reverse-proxy L7 (vedi sotto).

## Liveness e readiness {#liveness-and-readiness}

`health_handlers(readiness)` crea un handler di liveness e un handler di readiness. Liveness restituisce HTTP 200 con `ok`. Readiness restituisce 200 quando tutte le verifiche registrate hanno esito positivo e ogni token di cancellazione associato è attivo. Restituisce 503 quando una verifica fallisce o inizia l'arresto.

Registra una dipendenza con `readiness.add(check)`. La verifica implementa `ReadinessCheck`, con `is_ready()` per il proprio stato corrente e `name()` per la diagnostica. Una risposta di readiness campiona ciascuna verifica una volta. Il suo corpo testuale elenca il nome e il risultato di ciascuna verifica nell'ordine di registrazione. Una verifica aggiunta durante un probe partecipa al probe successivo. Il registro rilascia il proprio mutex prima di invocare le verifiche, in modo che una verifica applicativa sospesa possa coesistere con nuove registrazioni.

`clone_handle()` condivide le registrazioni e lo stato di arresto. `bind_to_shutdown(&token)` inizia a osservare immediatamente quel token, anche quando è già stato cancellato. Una risposta in fase di draining inizia con `draining=true`. Un'implementazione registrata deve possedere i dati di cui ha bisogno dopo il ritorno della funzione che effettua la registrazione.

## `core.net.proxy` — kit reverse-proxy L7 {#core-net-proxy-l7-reverse-proxy-kit}

| File | Scopo |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Pool di riutilizzo connessioni con policy di ritiro. |
| `core/net/proxy/health_check.vr` | Sondaggio attivo e passivo tramite `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Casuale / Weighted Least-Conn. |
| `core/net/proxy/circuit_breaker.vr` | Interruttore a tre stati in stile Hystrix. |
| `core/net/proxy/retry.vr` | Tentativi limitati con budget. |
| `core/net/proxy/rate_limit.vr` | Token bucket consapevole del tenant. |

## Hello world in 20 righe {#hello-world-in-20-lines}

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()` e `resp_text(...)` risiedono in `core.net.weft.response_ext`
    // e avvolgono `Response.new(StatusCode.ok())`.
    resp_ok()
}

// I parametri di percorso vengono letti da `WeftRequest` (`path_param`, `path_param_int`,
// `query_param`) oppure tramite gli estrattori helper in `core.net.weft.handler`
// (`path_text`, `path_int`).
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) => resp_text(f"Hello, {name}!"),
        Maybe.None       => resp_text("no name"),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` restituisce `Result<Server<H>, Text>` — estrai il valore prima di chiamare `serve`.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Quale `Response` restituisce un handler weft"}

`core/net/weft/mod.vr` riesporta `core.net.http`:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Costruisci le risposte con i metodi builder di `core.net.http.Response` —
`Response.new(status)`, `.status(code)`, `.body(bytes)`, `.header(name, value)`
con `StatusCode.ok()` — oppure con le funzioni libere di `core.net.weft.response_ext`
(`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`,
`resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response`
stessa non dispone di costruttori statici `Response.ok(...)` o `Response.text(...)`;
non confonderla con `H3Response.ok(body)` in `core.net.h3.request`, che
è un tipo di risposta HTTP/3 separato che accetta `List<Byte>`.
:::

## API REST con DI, convalida, errori {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` è il tipo del parametro di `SupervisorHandle.root`;
// importalo da `core.runtime.supervisor`.
mount core.runtime.supervisor.{SupervisorConfig};
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

context Database {
    async fn find(id: UserId) -> Maybe<User>;
    async fn save(user: User) -> Result<UserId, DbError>;
}

type ApiError is
    | NotFound | Validation(Text) | Internal(Text) | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            // `resp_bad_request()` non accetta argomenti; allega un corpo tramite
            // `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(req: WeftRequest)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    let raw_id = match req.path_param_int(&"id") {
        Maybe.Some(n) if n >= 1 => n,
        _ => return Result.Err(ApiError.Validation("id must be >= 1")),
    };
    let id: UserId = raw_id;
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Maybe.Some(u) => Result.Ok(Json { inner: u }),
        Maybe.None    => Result.Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` appartiene a `ServiceBuilder`, non a `Router`: il router è
    // il servizio più interno e il builder lo avvolge.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle` è l'handle concreto del supervisore (`root` per la
    // cima dell'albero, `new` per un sottoalbero).
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    root.supervise(
        || PgAdapter.connect(&PgConfig.new(
               Config.get_or("db.host", "localhost"),
               5432,
               Config.get_or("db.user", "app"),
               Config.get_or("db.password", ""),
               Config.get_or("db.name", "app"),
           )),
        ChildSpec.permanent("db"),
    ).await?;
    root.supervise(
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Cinque capacità distintive {#five-distinguishing-capabilities}

Questi cinque pilastri architetturali si combinano in un unico framework server:

### 1. Rotte con tipi di raffinamento {#1-refinement-typed-routes}

`core.net.weft.refined_routes` collega l'estrazione delle catture URL ai tipi di
raffinamento di Verum tramite `PathRefinement<T>`, costruttori factory
(`int_between`, `text_one_of`, `slug`) ed estrattori verificati
(`refined_path_int`, `refined_path_text`):

```verum
mount core.net.weft.{
    WeftRequest, Response, ExtractRejection,
    text_one_of, int_between, refined_path_text, refined_path_int,
};

type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(req: WeftRequest) -> Result<Response, ExtractRejection> {
    let ver_rule = text_one_of("version", ["v1", "v2", "v3"]);
    let id_rule  = int_between("id", 1, 1_000_000_000);
    let version: ValidApiVersion = refined_path_text(&req, &ver_rule)?;
    let id: UserId               = refined_path_int(&req, &id_rule)?;
    // Una volta estratti, il codice a valle che fa affidamento su `ValidApiVersion` e
    // `UserId` soddisfa staticamente i predicati di raffinamento.
    serve_user(version, id).await
}
```

### 2. Middleware tipizzato sugli effetti {#2-effect-typed-middleware}

Le proprietà computazionali (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `FFI`) vengono inferite dal compilatore. `TracingLayer`
deve essere `Pure` nella propria logica di composizione — eseguire silenziosamente
una chiamata al DB all'interno di `wrap` trapela nell'insieme delle proprietà
computazionali e viene rifiutato a tempo di compilazione.

### 3. Concessioni di arena per richiesta {#3-request-arena-leases}

`ArenaPool.acquire()` restituisce un `ArenaLease`. I cloni del pool condividono la
stessa lista libera e gli stessi contatori. La concessione possiede la propria arena e
`arena_mut()` la prende in prestito per la durata di vita di tale concessione.

Il drop di una concessione azzera lo spazio utilizzato e fa avanzare la sua generazione.
Se la lista libera ha spazio, la richiesta successiva può riutilizzare quell'arena.
L'acquisizione mentre la lista è vuota crea un'altra arena e incrementa `bursts_total()`.
Il pool distrugge le arena in eccesso man mano che le loro concessioni vengono restituite.

#### Concessioni di buffer fissi {#fixed-buffer-leases}

`BufferPool` possiede un'unica allocazione fissa di byte inizializzata a zero. Il
numero di slot configurato deve essere positivo, ogni slot deve contenere almeno
4096 byte e la dimensione totale deve rientrare in `Int`. `acquire()` restituisce
`Maybe.None` una volta che tutti gli slot sono concessi. Il drop di un handle rende
nuovamente disponibile il relativo slot.

Il pool emette un `BufferHandle` affine per ciascuno slot acquisito. L'assegnazione
di un handle a un altro binding trasferisce la concessione. Prendilo in prestito per
ispezionare lo slot o scrivervi. Quando il suo proprietario esce dallo scope, lo slot
torna disponibile.

`BufferHandle.slot()` fornisce l'offset in byte e la lunghezza nell'allocazione.
`handle.write_at(data)` copia dalla slice di input all'inizio dello slot e
restituisce il numero di byte copiati, fino alla lunghezza dello slot. Accetta un
riferimento condiviso all'handle. Il chiamante può riutilizzare o modificare l'input
dopo la copia. `build_iovecs()` restituisce un descrittore per slot in ordine di
offset crescente. Mantieni vivo il pool finché l'I/O che utilizza tali descrittori è
attivo. Su Linux, annulla la registrazione dei buffer fissi dallo stesso driver prima
di rilasciare il pool.

### 4. Albero di supervisione come architettura radice {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` include strategie OTP complete (OneForOne /
OneForAll / RestForOne) con un'API `ChildSpec` sicura rispetto ai tipi. Al di fuori
dell'ecosistema BEAM, la maggior parte dei framework server si affida al ripristino
manuale dai panic (come `JoinError::Panic` di Tokio in Rust; la variante propria di
Verum è `JoinError.Panicked`).

### 5. Connessioni con scope su nursery {#5-nursery-scoped-connections}

Una connessione è una `core.async.nursery`. Tutti i task correlati (lettore,
scrittore, heartbeat, multiplexing per stream) ne sono figli. L'albero di
cancellazione impedisce per costruzione che task distaccati sopravvivano alla
connessione.

## Obiettivi prestazionali {#performance-targets}

| Carico di lavoro | Obiettivo |
|---|---|
| RPS in chiaro (1 core, 1 conn) | >= 180k RPS |
| RPS in chiaro (56 core, 5000 conn) | >= 20 M RPS |
| Latenza Echo TCP p50 / p99 | <= 20 us / <= 80 us |
| Handshake TLS 1.3 (a freddo) | <= 2.5 ms |
| Ripresa TLS 1.3 (0-RTT) | <= 500 us |
| Multiplexing HTTP/2 (1000 stream) | >= 1.5 M req/s |
| Fan-out WebSocket (100k sub, 1 msg/sec) | <= 50 ms p99 end-to-end |
| Memoria per connessione inattiva | <= 8 KB |
| Riavvio graduale sotto 1M req/s | 0 perse |

## Stato di conformità {#conformance-status}

La copertura è registrata per API e backend nella
[guida alla verifica di rete](/it/docs/verification/networking) e nell'[inventario di
conformità](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md).
Le suite di Weft, QUIC, TLS e del protocollo HTTP presentano percorsi aperti differenti;
una singola percentuale di superamento del framework nasconderebbe tali differenze.
Usa i limiti di listener e arresto riportati sopra quando valuti gli esempi in questa pagina.

## Networking dell'interprete di Livello 0 {#tier-0-interpreter-networking}

L'interprete implementa `__tcp_*_raw` e `__udp_*_raw` con socket del sistema operativo
memorizzati in un registro sintetico di fd locale al thread. Uno script può associare
una porta e servire traffico tramite queste intrinsic:

```verum
mount core.intrinsics.runtime.os.{
    __tcp_listen_raw, __tcp_accept_raw,
    __tcp_recv_raw, __tcp_send_raw, __tcp_close_raw,
};

fn main() {
    let listen_fd = __tcp_listen_raw(7878);
    let conn_fd   = __tcp_accept_raw(listen_fd);
    let req       = __tcp_recv_raw(conn_fd, 4096);
    let _         = __tcp_send_raw(conn_fd, "HTTP/1.0 200 OK\r\n\r\nhello");
    __tcp_close_raw(conn_fd);
    __tcp_close_raw(listen_fd);
}
```

L'intero stack Weft — attraverso `core/net/tcp.vr` più il livello asincrono
io-engine — viene eseguito tramite compilazione AOT; l'emulazione delle syscall di
Livello 0 (`accept4`, `read`, `write` tramite `syscall_raw`) non è disponibile.

## Documentazione correlata {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Handler ed estrattori FromRequest](./handler)
- [Router](./router)
- [`stdlib/net/quic/`](/it/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/it/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/it/docs/stdlib/http2)
- [`stdlib/net/http3/`](/it/docs/stdlib/net/http3/)
