---
sidebar_position: 1
title: Weft — framework serveur vérifiable
description: "Service / Layer / Handler / Router, transports, routes à types de raffinement, intégration au superviseur, simulation déterministe, filtres WASM et identité SPIFFE."
status: partial
status_detail: "La suite chapeau core-tests/net/weft et les suites dédiées par sous-module (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) réussissent sous l'interpréteur ; le service natif de bout en bout (écouteur et arrêt) et la parité AOT nécessitent une validation distincte."
locale: "fr"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/fr/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Framework serveur Weft {#core-net-weft-weft-server-framework}

Weft (**Anneau 5 — domaine** dans `core/rings.toml`) est le framework serveur
HTTP et middleware typé de Verum. Il combine des pipelines composables
`Service`/`Layer` et le routage par arbre radix avec une validation des chemins
vérifiée par prédicats (`refined_routes`), une authentification SPIFFE JWT-SVID
et X.509-SVID en pur Verum (`spiffe`), des propriétés computationnelles
inférées par le compilateur sur les middlewares, une supervision de style OTP
(`core.runtime.supervisor`) et des pipelines par connexion sensibles à
l'annulation avec des délais par requête à portée de nurserie
(`core.net.weft.timeout`).

:::caution{title="Couverture de l'écoute et de l'arrêt"}
Les contrôles ciblés de l'interpréteur et du mode natif préservent l'état
stocké via `Shared<AtomicBool>` et `Shared<AtomicInt>`. Ces vérifications
atomiques n'établissent pas un cycle de vie complet d'écoute, d'annulation ou
d'arrêt.

Les contrôles HTTP de l'interpréteur couvrent les réponses binaires, les
échéances d'en-tête et l'annulation avant lecture. La durée de vie des gardes de
mutex reste incomplète, et la propagation d'annulation native ainsi que le
service de bout en bout nécessitent une validation distincte. Considérez les
API ci-dessous comme des contrats soumis à ces limites ; voir la
[couverture des backends asynchrones](/fr/docs/stdlib/async#backend-coverage) et
la [durée de vie des gardes](/fr/docs/language/async-concurrency#mutex-rwlock).
:::

## Choisir un composant Weft {#choosing-a-weft-component}

| Besoin | Sous-module | API principale |
| --- | --- | --- |
| Router des méthodes HTTP, paramètres de chemin, préfixes imbriqués et replis | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Valider des paramètres de chemin selon des raffinements à la compilation ou à l'exécution | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Construire des gestionnaires typés, extracteurs et charges utiles de réponse | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Composer des couches de middleware, délais d'attente et délestage de charge | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| Authentifier des charges de travail avec SPIFFE JWT-SVID / X.509-SVID | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Exposer des sondes de vivacité/disponibilité et de la télémétrie | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Tester des serveurs de manière déterministe sans sockets réels ni horloges système | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Pyramide architecturale {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APPLICATION       code utilisateur : gestionnaires, DI  |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extracteurs |
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOLE         HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNEXION         Transport + FSM + CancellationToken   |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  RÉACTEUR          IoEngine : io_uring / kqueue / IOCP   |
+-------------------------------------------------------------+
| S   SUPERVISION       arbre de superviseurs sur L0..L5      |
+-------------------------------------------------------------+
```

La supervision (`S`) est orthogonale : tout nœud de L0 (réacteur) à L6
(application) peut être un enfant supervisé d'un arbre OTP déclaré dans
`fn main()`.

## Carte des modules {#module-map}

Tous les sous-modules ci-dessous sont réexportés depuis le chapeau
`core.net.weft` (ainsi que
`core.net.http.{Response, StatusCode, Method, Headers, Version}`) :

### Modules centraux de requête, routage et pipeline {#core-request-routing-pipeline-modules}

| Sous-module | Page dédiée | Types et fonctions clés |
| --- | --- | --- |
| `core.net.weft.service` | [Service & Layer](./service) | `Service<Req, Resp>`, `Permit` affine, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Modèle d'erreur](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Gestionnaires et extracteurs](./handler) | `WeftRequest`, `Handler`, `Middleware`, `Next` affine, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Routeur](./router) | `Router` par arbre radix : `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Routes raffinées](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Transport](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, implémentation concrète pour `TcpStream` |
| `core.net.weft.connection` | [Connexion](./connection) | `ConnectionConfig`, `ConnError`, pipeline HTTP/1.1 keep-alive / en morceaux (`serve_http1`) |
| `core.net.weft.listener` | [Écouteur](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Contre-pression](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Contre-pression](./backpressure) | `AdaptiveConcurrencyLayer` (algorithme Vegas) |
| `core.net.weft.spiffe` | [Identité SPIFFE](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Tests par simulation](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Modules d'application, de protocole, de télémétrie et de ressources {#application-protocol-telemetry-resource-modules}

| Sous-module | Rôle | API publique clé |
| --- | --- | --- |
| `core.net.weft.app` | Constructeur d'application supervisée | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Constructeurs de réponses | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Extraction JSON typée | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Échéances par requête | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | Service TLS 1.3 | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` au-dessus de `core.net.tls` |
| `core.net.weft.http2` | HTTP/2 en clair / cadrage | `Http2Limits` (plafonds Rapid-Reset), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (ébauche h2c à connaissance préalable ; répond actuellement `501`) |
| `core.net.weft.http3` / `h3` | Service HTTP/3 et QUIC | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | Défense anti-rejeu 0-RTT | `ZeroRttGateLayer` (`ZeroRttPolicy.SafeMethodsOnly` par défaut : admet les méthodes sûres, rejette les requêtes early-data non sûres avec HTTP 425 ; `RejectAll` rejette tout) |
| `core.net.weft.websocket` | Serveur WebSocket | Poignée de main RFC 6455, réassemblage de continuations, PONG automatique, écho Close, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | RPC compatible Connect / gRPC | 17 codes d'état avec correspondance HTTP, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Sondes de vivacité et de disponibilité | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Traçage distribué | Propagation W3C Trace Context, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Métriques et export OTLP | Registre texte Prometheus, métriques standard RPS / latence / connexions, exportateur push OTLP/HTTP+JSON |
| `core.net.weft.arena_pool` | Baux d'arène par requête | `ArenaPool.acquire()` -> `ArenaLease` RAII réinitialisant l'arène et avançant la génération CBGR à la destruction |
| `core.net.weft.bufpool` | Tranches d'octets à créneaux fixes | `BufferPool`, `BufferHandle` affine, `build_iovecs()`, enregistrement optionnel de tampons fixes Linux `io_uring` |
| `core.net.weft.io_uring_accept` | Sélection de stratégie d'acceptation | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | Point d'accroche de filtre WebAssembly | `WasmFilter.load_from_bytes` valide la longueur d'en-tête et le nombre magique Wasm puis transmet les requêtes ; l'exécution de modules et les limites de ressources ne sont pas encore disponibles |

Pour les primitives de résilience de mandataire inverse (`UpstreamPool`,
`ActiveHealthChecker`, `LbPool`, `CircuitBreakerLayer`, `RetryLayer`,
`RateLimiter`), voir [`core.net.proxy`](/fr/docs/stdlib/proxy).

## Vivacité et disponibilité (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` renvoie des gestionnaires de vivacité et de
disponibilité. La sonde de vivacité renvoie HTTP 200 avec le corps `ok`. La
sonde de disponibilité renvoie HTTP 200 lorsque chaque `ReadinessCheck`
enregistré (`is_ready()`, `name()`) réussit et que chaque jeton d'arrêt lié est
actif ; sinon elle renvoie HTTP 503 avec le nom et le statut de chaque contrôle
dans l'ordre d'enregistrement (préfixé de `draining=true` pendant l'arrêt).

`readiness.add(check)` enregistre une dépendance (le mutex est relâché avant
d'interroger les contrôles afin que des sondes suspendues ne bloquent pas les
enregistrements). `clone_handle()` partage l'état, et
`bind_to_shutdown(&token)` commence immédiatement à observer `token`.

## Démarrage rapide {#quick-start}

Construisez des réponses typées, des validateurs de chemins raffinés et des couches de middleware en processus sans lier de port réseau :

```verum
mount core.net.weft.{
    StatusCode, resp_ok, resp_text, resp_json,
    TimeoutLayer, LoadShedLayer,
    int_between, text_one_of,
};

fn main() {
    let ok = resp_ok();
    let txt = resp_text("hello weft".clone());
    let json = resp_json("{\"status\":\"ready\"}".clone());
    assert(ok.is_success());
    assert_eq(txt.status_code(), StatusCode.ok());
    assert_eq(json.status_code().code(), 200);

    let ver_rule = text_one_of("version", ["v1", "v2"]);
    let id_rule = int_between("id", 1, 1_000_000);
    let _timeout = TimeoutLayer.ms(5_000);
    let _shed = LoadShedLayer.with_retry_after(5);
    let _ = (ver_rule, id_rule);
}
```

## Bonjour le monde {#hello-world}

```verum
// Configurez `[runtime] async_scheduler = "work_stealing"` dans verum.toml.
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, Handler, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

type HelloHandler is ();
implement Handler for HelloHandler {
    type Error = StatusCode;
    async fn handle(&self, _req: WeftRequest) -> Result<Response, StatusCode> {
        Result.Ok(resp_ok())
    }
}

type EchoNameHandler is ();
implement Handler for EchoNameHandler {
    type Error = StatusCode;
    async fn handle(&self, req: WeftRequest) -> Result<Response, StatusCode> {
        match req.path_param(&"name") {
            Maybe.Some(name) => Result.Ok(resp_text(f"Hello, {name}!")),
            Maybe.None       => Result.Ok(resp_text("no name")),
        }
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, HelloHandler)
        .route("/hello/:name", Method.Get, EchoNameHandler);

    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        print(f"server stopped: {e}");
    }
}
```

:::note{title="Construire des réponses HTTP dans Weft"}
`core.net.weft` réexporte `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Construisez les réponses avec `Response.new(status)` suivi de `.status(...)` / `.body(...)` / `.header(...)`, ou avec les fonctions libres de `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response` lui-même ne possède pas de constructeurs statiques `Response.ok(...)` ou `Response.text(...)` (ne pas le confondre avec `core.net.h3.request.H3Response`).
:::

## API REST avec injection de dépendances, validation et middlewares {#rest-api-with-di-validation-and-middleware}

Composez des implémentations de `Layer` autour d'un `Router` avec `.wrap(...)` (ou `ServiceBuilder.new(router).layer(&layer).build()`, où `.layer` accepte `&L` par référence) :

```verum
// Configurez `[runtime] async_scheduler = "work_stealing"` dans verum.toml.
mount core.net.weft.*;
mount core.context.standard.Config;
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

type ApiError is
    | NotFound
    | Validation(Text)
    | Internal(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

type GetUserHandler is ();

implement Handler for GetUserHandler {
    type Error = ApiError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, ApiError> {
        let raw_id = match req.path_param_int(&"id") {
            Maybe.Some(n) if n >= 1 => n,
            _ => return Result.Err(ApiError.Validation("id must be >= 1")),
        };
        let id: UserId = raw_id;
        // Sérialisez le JSON de réponse via `resp_json(...)` (`Json<T>` est un
        // extracteur d'entrée `FromRequest`, pas un wrapper de réponse).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// Fournissez `Config` à la racine de l'application (par exemple, `provide Config = ...;`)
// avant d'invoquer `serve_api().await`.
async fn serve_api() -> Result<(), Text> using [Config] {
    let pg_cfg = PgConfig.new(
        Config.get_or("db.host", "localhost"),
        5432,
        Config.get_or("db.user", "app"),
        Config.get_or("db.password", ""),
        Config.get_or("db.name", "app"),
    );
    let _db = match PgAdapter.connect(&pg_cfg) {
        Result.Ok(conn) => conn,
        Result.Err(e)   => return Result.Err(f"postgres connect failed: {e}"),
    };

    let router = Router.new()
        .route("/users/:id", Method.Get, GetUserHandler);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let shed = LoadShedLayer.with_retry_after(5);
    let app = shed.wrap(timeout.wrap(tracing.wrap(router)));

    match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    }
}
```

## Cinq capacités distinctives {#five-distinguishing-capabilities}

### 1. Validation de chemins par types de raffinement {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` associe les règles `PathRefinement<T>`
(`int_between`, `text_one_of`, `slug` ou des prédicats personnalisés) à
`refined_path_int` et `refined_path_text` :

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
    serve_user(version, id).await
}
```

### 2. Middlewares vérifiés par propriétés {#2-property-checked-middleware}

Les propriétés computationnelles (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`,
`Spawns`, `FFI`) sont inférées par le compilateur. La logique de composition des
middlewares telle que `TracingLayer.wrap` reste `Pure` — effectuer des E/S
cachées dans `wrap` étend son ensemble de propriétés computationnelles et est
intercepté à la compilation.

### 3. Baux d'arène par requête et pools de tampons fixes {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`** : `ArenaPool.acquire()` renvoie un `ArenaLease` dont
  `arena_mut()` emprunte l'arène pour la durée du bail. La destruction d'un bail
  réinitialise les octets utilisés, avance sa génération CBGR et le restitue à la
  liste libre (ou libère les arènes de pointe au-delà de la capacité).
- **`BufferPool`** : possède un bloc d'octets fixe initialisé à zéro (nombre
  positif de créneaux, chaque créneau ≥ 4096 octets) et distribue des baux
  `BufferHandle` affines (`acquire()` renvoie `Maybe.None` lorsqu'il est épuisé ;
  la destruction restitue le créneau). `handle.slot()` indique le décalage en
  octets et la longueur, `handle.write_at(data)` copie dans le créneau, et
  `build_iovecs()` renvoie les descripteurs par ordre croissant de décalage pour
  les E/S à tampons fixes.

### 4. Arbre de supervision comme architecture racine {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` fournit les stratégies OTP (`OneForOne`, `OneForAll`,
`RestForOne`) avec des définitions typées `ChildSpec`, évitant la récupération
ad hoc de paniques autour des boucles de travailleurs (`JoinError.Panicked`).

### 5. Connexions bornées par annulation et délais à portée de nurserie {#5-nursery-scoped-connections}

Les connexions acceptées s'exécutent dans des tâches générées par connexion
qui partagent le `CancellationToken` et l'indicateur de vidange de l'écouteur
sur chaque échéance de lecture, tandis que le `TimeoutLayer` par requête
(`core.net.weft.timeout`) exécute les gestionnaires dans une portée
`core.async.nursery` afin que les échéances des requêtes interrompent
proprement les tâches enfants.

## Objectifs de performance {#performance-targets}

| Charge de travail | Objectif |
| --- | --- |
| RPS en clair (1 cœur, 1 conn) | >= 180k RPS |
| RPS en clair (56 cœurs, 5000 conn) | >= 20 M RPS |
| Latence TCP Echo p50 / p99 | <= 20 µs / <= 80 µs |
| Poignée de main TLS 1.3 (à froid) | <= 2,5 ms |
| Reprise TLS 1.3 (0-RTT) | <= 500 µs |
| Multiplexage HTTP/2 (1000 flux) | >= 1,5 M req/s |
| Diffusion WebSocket (100k abonnés, 1 msg/sec) | <= 50 ms p99 bout en bout |
| Mémoire par connexion inactive | <= 8 Ko |
| Redémarrage gracieux sous 1M req/s | 0 perdue |

## État de conformité {#conformance-status}

La suite chapeau Weft et ses 11 suites par sous-module sont suivies sous
[core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft)
(**partial** — la conformité sous l'interpréteur réussit sur la suite chapeau
et les suites par sous-module ; le service natif de bout en bout et la parité
AOT nécessitent une validation distincte). Voir le
[guide de vérification réseau](/fr/docs/verification/networking) pour les
limites par backend et par protocole.

## Note sur le réseau de l'interpréteur de Niveau 0 {#tier-0-interpreter-networking-note}

L'interpréteur expose les intrinsèques `__tcp_*_raw` et `__udp_*_raw` adossés
aux sockets du système d'exploitation dans un registre de descripteurs
synthétiques pour les scripts simples de Niveau 0. La pile Weft complète via
`core.net.tcp` et le moteur d'E/S asynchrones cible la compilation AOT ;
l'émulation d'appels système de Niveau 0 (`accept4`/`read`/`write` via
`syscall_raw`) n'est pas disponible.

## Voir aussi {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Gestionnaires et extracteurs FromRequest](./handler)
- [Routeur](./router)
- [Validation des paramètres de chemin](./refined_routes)
- [Contre-pression et délestage de charge](./backpressure)
- [`core.net.proxy`](/fr/docs/stdlib/proxy)
- [`core.net.quic`](/fr/docs/stdlib/net/quic/), [`core.net.tls13`](/fr/docs/stdlib/net/tls/), [`core.net.http2`](/fr/docs/stdlib/http2), [`core.net.http3`](/fr/docs/stdlib/net/http3/)
