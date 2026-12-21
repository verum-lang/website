---
sidebar_position: 1
title: Weft — verifizierbares Server-Framework
description: Service / Layer / Handler / Router, Transporte, Routen mit Verfeinerungstypen, Supervisor-Integration, deterministische Simulation, WASM-Filter, SPIFFE-Identität. Produktionstaugliches Verum-Web-Framework.
locale: "de"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "0253589144028864"
slug: "/de/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (vom englischen *weft*, dem Schussfaden des Webers, der die Kettfäden zu
Gewebe verbindet) ist das Server-Framework von Verum. Es ist so ergonomisch wie
axum, so performant wie Pingora und so ausfallsicher wie ein OTP-überwachtes
Cowboy — **und verifizierbar**: Routen mit Verfeinerungstypen, effektgeprüfte
Middleware, abhängig typisierte Protokoll-Zustandsautomaten, strukturell
nebenläufige Verbindungs-Nurseries.

:::caution{title="Abdeckung von Listener und Herunterfahren"}

Fokussierte Interpreter- und native Kontrollen bewahren die gespeicherten Werte
über `Shared<AtomicBool>` und `Shared<AtomicInt>`. Diese atomaren Prüfungen
belegen keinen vollständigen Listener-, Abbruch- oder Herunterfahr-Lebenszyklus.

Interpreter-HTTP-Kontrollen decken binäre Antworten, Header-Fristen und den
Abbruch vor dem Lesen ab. Die Lebensdauer von Mutex-Guards bleibt unvollständig,
und native Abbruchpropagierung sowie Ende-zu-Ende-Auslieferung erfordern eine
gesonderte Validierung. Betrachten Sie die unten stehenden APIs als Verträge
unter diesen Einschränkungen; siehe
[Abdeckung der Async-Backends](/de/docs/stdlib/async#backend-coverage) und
[Guard-Lebensdauer](/de/docs/language/async-concurrency#mutex-rwlock).
:::


Diese Seite dient als Navigationsreferenz des Frameworks. Jeder Abschnitt ordnet
einen Funktionsbereich dem konkreten `core/net/weft/*.vr`-Modul zu, das ihn
implementiert, sowie seinem Konformitätsstatus.

## Architekturpyramide {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APPLICATION       user code: handlers, DI, business     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        nursery wrapping Transport + FSM      |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       supervisor-tree wraps L0..L5          |
+-------------------------------------------------------------+
```

Schicht `S` ist keine weitere Ebene, sondern eine orthogonale Achse: Jeder
Knoten von L0 (Reaktor) bis L6 (Geschäftslogik) kann überwachtes Kind eines
OTP-Baums sein. Der Baum wird deklarativ in der Wurzel-`fn main()` beschrieben
und zur Kompilierzeit über Typen validiert.

## Modulkarte {#module-map}

| Modul | Datei | Zweck |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + `Identity`-Layer. |
| `error` | `core/net/weft/error.vr` | `IntoResponse`-Protokoll, `WeftError`-Taxonomie, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Response-Builder: `resp_status`, `resp_text`, `resp_with_header`, `resp_with_body_text`, `resp_ok`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, `Handler`-Protokoll, Extraktoren (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | `Json<T>`-Extraktor mit fünf Prüfungen (Content-Type / Größenlimit / UTF-8 / Parse / Materialisierung) plus `JsonDeserialize<T>`-Protokoll. |
| `router` | `core/net/weft/router.vr` | Radix-Baum-Router: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | `WeftTransport` Byte-Duplex-Protokoll mit Blanket-Implementierung für `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | HTTP/1.1-Pipeline pro Verbindung (Keep-Alive, Chunked, Drain, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` plus Accept-Schleife, `ConnectionRunner`-Protokoll, `PlainHttp1Runner`, `SO_REUSEPORT`, zweiphasiges Herunterfahren. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr).serve()` plus `child_spec()` für Supervisor-Integration. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, ohne duplizierte Kryptographie. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (harte Standardwerte gegen Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, Post-Quantum-Hybrid-TLS-Standardwerte. |
| `h3` | `core/net/weft/h3.vr` | Server-Adapter für WebTransport / Datagrams / Multipath QUIC. |
| `h3_priority` | `core/net/weft/h3_priority.vr` | RFC 9218 Extensible Priorities — Dringlichkeit 0..7 + Incremental-Flag. |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` wendet eine Richtlinie auf als Early Data markierte Anfragen an. Abgewiesene Anfragen erhalten standardmäßig HTTP 425. Weitergeleitete Anfragen behalten den Fehlertyp des inneren Handlers. |
| `websocket` | `core/net/weft/websocket.vr` | Vollständiger RFC-6455-Handshake, CONT-Reassemblierung, Auto-PONG, Close-Echo, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (wire-kompatibel mit gRPC) — 17 Statuscodes plus HTTP-Mapping plus `Router.rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Arena-Lease pro Anfrage mit RAII-Reset-on-Drop; CBGR-gestützte O(1)-Generationen-Invalidierung. |
| `bufpool` | `core/net/weft/bufpool.vr` | Pufferpool ausgelegt für io_uring-Optimierung mit registrierten Puffern (Laufzeit-Intrinsic für registrierte Puffer ist noch nicht implementiert). |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (Verweilzeit-Zulassung), Tenant-faires WFQ. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — Portierung des Vegas-Algorithmus. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` Fristpropagierung pro Anfrage. |
| `tracing` | `core/net/weft/tracing.vr` | W3C-Trace-Context-Propagierung, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Prometheus-Text-Registry, Standardmetriken für RPS / Latenz-Histogramm / Verbindungsanzahl. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | OTLP/gRPC + OTLP/HTTP+JSON Push-Exporter, Hooks für Tail-basiertes Sampling, Exemplar-Anhang. |
| `health` | `core/net/weft/health.vr` | Liveness, registrierte Readiness-Prüfungen und Shutdown-Tokens. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` plus Fabrikfunktionen (`int_between`, `text_one_of`, `slug`); Brücke zum Verfeinerungssystem der Sprache. |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Primitive für deterministisches Simulationstesting — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` prüft die minimale Header-Länge und die Wasm-Magic. Der Layer zählt Aufrufe und leitet jede Anfrage unter Beibehaltung des Fehlertyps an den inneren Handler weiter. Modulausführung und Durchsetzung von Ressourcenlimits sind nicht verfügbar. |

**Gesamt:** 32 Weft-Module sowie `core/net/proxy/` — das L7-Reverse-Proxy-Kit
(siehe unten).

## Liveness und Readiness {#liveness-and-readiness}

`health_handlers(readiness)` erstellt einen Liveness-Handler und einen
Readiness-Handler. Liveness gibt HTTP 200 mit `ok` zurück. Readiness gibt 200
zurück, wenn alle registrierten Prüfungen erfolgreich sind und jedes gebundene
Abbruch-Token aktiv ist. Es gibt 503 zurück, wenn eine Prüfung fehlschlägt oder
das Herunterfahren beginnt.

Registrieren Sie eine Abhängigkeit mit `readiness.add(check)`. Die Prüfung
implementiert `ReadinessCheck` mit `is_ready()` für ihren aktuellen Zustand und
`name()` für Diagnosen. Eine Readiness-Antwort fragt jede Prüfung einmal ab.
Ihr Text-Body listet Namen und Ergebnis jeder Prüfung in Registrierungsreihenfolge
auf. Eine während einer Abfrage hinzugefügte Prüfung nimmt an der nächsten
Abfrage teil. Die Registry gibt ihren Mutex vor dem Aufruf der Prüfungen frei,
sodass eine angehaltene Anwendungsprüfung neben neuen Registrierungen bestehen
kann.

`clone_handle()` teilt Registrierungen und Shutdown-Zustand.
`bind_to_shutdown(&token)` beginnt sofort, dieses Token zu beobachten, auch
wenn es bereits abgebrochen wurde. Eine leerlaufende (draining) Antwort beginnt
mit `draining=true`. Eine registrierte Implementierung muss die Daten besitzen,
die sie nach dem Rückkehren der registrierenden Funktion benötigt.

## `core.net.proxy` — L7-Reverse-Proxy-Kit {#core-net-proxy-l7-reverse-proxy-kit}

| Datei | Zweck |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Pool zur Verbindungswiederverwendung mit Ausmusterungsrichtlinie. |
| `core/net/proxy/health_check.vr` | Aktives und passives Probing über `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-Robin / Random / Weighted Least-Conn. |
| `core/net/proxy/circuit_breaker.vr` | Dreistufiger Breaker im Hystrix-Stil. |
| `core/net/proxy/retry.vr` | Begrenzte Wiederholungsversuche mit Budget. |
| `core/net/proxy/rate_limit.vr` | Mandantenfähiger Token-Bucket. |

## Hallo Welt in 20 Zeilen {#hello-world-in-20-lines}

:::note{title="`Response.ok(...)` existierte nicht — und nichts in der Bibliothek verwendete es"}

Geprüft: `Response.ok` existiert nirgendwo in `core/`, und ebenso wenig
irgendeine Konstruktion dieses Typs:

```
grep -rl 'Response\.ok' core/ --include='*.vr' | wc -l      # 0
grep -rl 'Response\.new(' core/ --include='*.vr' | wc -l    # 0
```

`core/net/http.vr` deklariert `Response` als Builder — `new(status)`,
`.status()`, `.body(List<Byte>)`, `.header()` — und
`Response.new(StatusCode.ok())` kompiliert.

Es lohnt sich zu erklären, WARUM die Abweichung unbemerkt blieb: Nichts in
`core/` konstruiert überhaupt ein `http.Response`. Der Typ ist deklariert, die
Weft-Handler reichen ihn in ihren Signaturen weiter, und kein Codepfad baut
einen — daher widersprach kein Kompilierlauf je der Seite. `core/net/weft/app.vr`
trägt denselben Fehler in seinem eigenen Doc-Kommentar, mit einer dritten
Schreibweise (`Response.text(...)`, ebenfalls nicht vorhanden).

:::


```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest};
mount core.net.http.{Request, Response, StatusCode};

async fn hello() -> Response {
    // NICHT `Response.ok(body)` — dieser Konstruktor existiert nicht. Der Typ
    // ist ein Builder: `new(status)`, dann `.status()`, `.body(List<Byte>)`
    // und `.header(name, value)`. `StatusCode.ok()` steht für 200.
    Response.new(StatusCode.ok())
}

// Ein Pfadparameter wird aus der Anfrage gelesen, nicht in der Signatur
// destrukturiert: ein Muster wie `PathParam(name): PathParam<Text>` ist ein
// Extraktor im axum-Stil und wird in Verum nicht geparst — ein Parameter
// erwartet einen Bezeichner, kein Tupel-Varianten-Muster. `WeftRequest` trägt
// die Erfassungen und bietet `path_param` / `path_param_int` / `query_param`.
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) =>
            Response.new(StatusCode.ok()).body(f"Hello, {name}!".into_bytes()),
        Maybe.None =>
            Response.new(StatusCode.ok()).body("no name".into_bytes()),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` gibt `Result<Server<_>, Text>` zurück — eine bereits belegte
    // Adresse ist hier ein gewöhnlicher Fehler, keine Panic — daher wird es
    // vor `serve` entpackt, das auf `Server` und nicht auf `Result` lebt.
    // Zwei fehlbare Schritte, und beide Fehler sind `Text`: `bind` kann bei
    // belegter Adresse scheitern, `serve` in der Accept-Schleife.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Welches `Response` ein Weft-Handler zurückgibt"}

Nicht Wefts eigenes — `core/net/weft/mod.vr` re-exportiert es:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Die Builder stammen also aus `core/net/http.vr`: `new(status)`, `status(code)`,
`body(bytes)`, `header(name, value)`, mit `StatusCode.ok()` für 200. Es gibt
kein `ok(body)` und kein `text(body)` — `core/net/weft/app.vr` greift in seinem
eigenen Doc-Kommentar nach Letzterem, und es ist ebenfalls nicht definiert. Ein
200 mit Text-Body ist:

```verum
Response.new(StatusCode.ok()).body(text.into_bytes())
```

Verwechseln Sie dies nicht mit `H3Response.ok(body)` auf den HTTP/3-Seiten,
das real existiert (`core/net/h3/request.vr:139`) und `List<Byte>` entgegennimmt.
Gleiches Wort, anderer Typ, und nur einer von beiden besitzt die Abkürzung.
:::

## REST-API mit DI, Validierung, Fehlern {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` ist der Parametertyp von `SupervisorHandle.root`, und
// `core/runtime/mod.vr` re-exportiert ihn nicht — das Datei-Submodul ist der
// einzige Pfad, der aufgelöst wird.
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
            ApiError.NotFound     => resp_not_found(),
            // `resp_bad_request()` nimmt keine Argumente — der Body wird
            // mit `resp_with_body_text` angehängt.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(PathParam(id): PathParam<UserId>)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    // `find_user` ist Ihr eigener Helfer über dem schmalen `Database`-
    // Kontext (query / execute / begin / commit / rollback /
    // is_connected) — Domänenabfragen gehören nicht dazu.
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Some(u) => Ok(Json { inner: u }),
        None    => Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` gehört zu `ServiceBuilder`, nicht zu `Router`: der Router ist
    // der innerste Service und der Builder umschließt ihn. Siehe
    // `core/net/weft/service.vr` und das Beispiel in `timeout.vr`.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, Burst — zwei Ints
        .layer(SpiffeAuthLayer.jwt(Config.get_or("jwt.secret", "")))
        .build();

    // `Supervisor` ist ein PROTOKOLL und nichts implementiert es —
    // `SupervisorHandle` ist der konkrete Typ. `root` für die Spitze des
    // Baums, `new` für einen Teilbaum.
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    // Die Startfunktion gehört zu `supervise`, nicht zur Spec: eine
    // ChildSpec trägt Neustartrichtlinie, Timeouts und Priorität, und die
    // Fabrikfunktion ist die andere Hälfte des Aufrufs.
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
        // `bind` gibt `Result<Server<H>, Text>` zurück und `serve` gehört
        // zum SERVER, daher wird das Result zuerst entpackt — in einem `let`,
        // nicht mit `?.`: das ist der OPTIONAL-CHAINING-Operator, der über
        // `Maybe` auflöst und bei einem `Result` ein No-op ist.
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Fünf herausragende Fähigkeiten {#five-distinguishing-capabilities}

Diese fünf Architekturpfeiler existieren einzeln auch in anderen Ökosystemen;
**ihre Schnittmenge gibt es sonst nirgendwo**.

### 1. Routen mit Verfeinerungstypen {#1-refinement-typed-routes}

```verum
type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // Der SMT-Solver hat bereits bewiesen, dass version eines von v1/v2/v3 ist
    // und id in [1, 10^9] liegt. Defensive Prüfungen werden nachweislich
    // unnötig; Panics im unwrap()-Stil werden strukturell unmöglich.
}
```

Vergisst jemand, `ValidApiVersion` um eine neue Version zu erweitern, bricht ein
alter Endpunkt `/api/v4/...` **zur Kompilierzeit**, nicht als 4xx in
Produktion.

### 2. Effekttypisierte Middleware {#2-effect-typed-middleware}

Berechnungseigenschaften (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`,
`Spawns`, `FFI`) werden vom Compiler inferiert. `TracingLayer` muss in seiner
Kompositionslogik `Pure` sein — das heimliche Ausführen eines DB-Aufrufs
innerhalb von `wrap` sickert in die Effektmenge durch und wird zur
Kompilierzeit zurückgewiesen.

### 3. Anfrage-Arena-Leases {#3-request-arena-leases}

`ArenaPool.acquire()` gibt ein `ArenaLease` zurück. Klone des Pools teilen
sich dieselbe Freiliste und Zähler. Das Lease besitzt seine Arena, und
`arena_mut()` leiht sie für die Lebensdauer dieses Leases aus.

Das Verwerfen eines Leases setzt den belegten Speicher zurück und erhöht seine
Generation. Hat die Freiliste Platz, kann die nächste Anfrage diese Arena
wiederverwenden. Ein Anfordern bei leerer Liste erzeugt eine weitere Arena und
erhöht `bursts_total()`. Der Pool zerstört überschüssige Arenen, sobald ihre
Leases zurückkehren.

#### Feste Puffer-Leases {#fixed-buffer-leases}

`BufferPool` besitzt eine feste, mit Nullen initialisierte Byte-Allokation.
Die konfigurierte Slot-Anzahl muss positiv sein, jeder Slot muss mindestens
4096 Bytes fassen, und die Gesamtgröße muss in `Int` passen. `acquire()` gibt
`Maybe.None` zurück, sobald alle Slots verleast sind. Das Verwerfen eines
Handles macht seinen Slot wieder verfügbar.

Der Pool gibt für jeden angeforderten Slot genau ein affines `BufferHandle`
aus. Die Zuweisung eines Handles an eine andere Bindung überträgt das Lease.
Leihen Sie es aus, um den Slot zu inspizieren oder hineinzuschreiben. Verlässt
sein Eigentümer den Gültigkeitsbereich, wird der Slot wieder verfügbar.

`BufferHandle.slot()` liefert den Byte-Offset und die Länge in der Allokation.
`handle.write_at(data)` kopiert vom Eingabe-Slice an den Anfang des Slots und
gibt die Anzahl der kopierten Bytes bis zur Slot-Länge zurück. Es akzeptiert
eine geteilte Referenz auf das Handle. Der Aufrufer kann die Eingabe nach dem
Kopieren wiederverwenden oder verändern. `build_iovecs()` gibt einen Deskriptor
pro Slot in aufsteigender Offset-Reihenfolge zurück. Halten Sie den Pool am
Leben, bis die I/O-Operationen, die diese Deskriptoren nutzen, abgeschlossen
sind. Unter Linux müssen feste Puffer von demselben Treiber abgemeldet
werden, bevor der Pool freigegeben wird.

### 4. Überwachungsbaum als Wurzelarchitektur {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` liefert vollständige OTP-Strategien (OneForOne /
OneForAll / RestForOne) mit typsicherer `ChildSpec`-API. Außerhalb des
BEAM-Ökosystems bietet kein anderes Server-Framework dies — Tokio / Hyper /
Seastar / Netty stützen sich auf Tokios `JoinError::Panic` plus manuelle
Behandlung. (Rust-Schreibweise, und zwar bewusst — dieser Satz bezieht sich auf
die API eines anderen Ökosystems, nicht auf Verum. Verums eigene Variante ist
`JoinError.Panicked`.)

### 5. Nursery-gebundene Verbindungen {#5-nursery-scoped-connections}

Eine Verbindung ist eine `core.async.nursery`. Alle zugehörigen Tasks (Reader,
Writer, Heartbeat, Multiplex pro Stream) sind ihre Kinder. Der Abbruchbaum
garantiert: Keine losgelösten Tasks können die Verbindung konstruktionsbedingt
überleben.

## Leistungsziele {#performance-targets}

| Arbeitslast | Ziel |
|---|---|
| Klartext-RPS (1 Kern, 1 Verb.) | >= 180k RPS |
| Klartext-RPS (56 Kerne, 5000 Verb.) | >= 20 M RPS |
| Echo-TCP-Latenz p50 / p99 | <= 20 us / <= 80 us |
| TLS-1.3-Handshake (kalt) | <= 2,5 ms |
| TLS-1.3-Wiederaufnahme (0-RTT) | <= 500 us |
| HTTP/2-Multiplex (1000 Streams) | >= 1,5 M req/s |
| WebSocket-Fan-out (100k Subs, 1 Msg/s) | <= 50 ms p99 Ende-zu-Ende |
| Speicher pro inaktiver Verbindung | <= 8 KB |
| Geordneter Neustart unter 1M req/s | 0 verworfen |

## Konformitätsstatus {#conformance-status}

Die Abdeckung ist nach API und Backend im
[Leitfaden zur Netzwerkverifikation](/de/docs/verification/networking) und im
[Konformitätsinventar](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md)
erfasst. Weft-, QUIC-, TLS- und HTTP-Protokoll-Suiten haben unterschiedliche
offene Pfade; eine einzige Framework-Bestehensquote würde diese Unterschiede
verschleiern. Berücksichtigen Sie die obigen Listener- und Shutdown-Grenzen
bei der Bewertung der Beispiele auf dieser Seite.

## Stufe-0-Interpreter-Netzwerk {#tier-0-interpreter-networking}

Der Interpreter implementiert `__tcp_*_raw` und `__udp_*_raw` mit
Betriebssystem-Sockets, die in einer Thread-lokalen Registry für synthetische
Dateideskriptoren gespeichert sind. Ein Skript kann über diese Intrinsics einen
Port binden und Datenverkehr bedienen:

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

Der vollständige Weft-Stack — über `core/net/tcp.vr` plus die asynchrone
IO-Engine-Schicht — läuft derzeit nur über AOT; eine Stufe-0-Syscall-Emulation
(`accept4`, `read`, `write` über `syscall_raw`) ist noch nicht implementiert.

## Weiterführende Dokumentation {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Handler & FromRequest-Extraktoren](./handler)
- [Router](./router)
- [`stdlib/net/quic/`](/de/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/de/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/de/docs/stdlib/http2)
- [`stdlib/net/http3/`](/de/docs/stdlib/net/http3/)
