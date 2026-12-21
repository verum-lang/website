---
sidebar_position: 1
title: Weft — framework serveur vérifiable
description: Service / Layer / Handler / Router, transports, routes à types de raffinement, intégration au superviseur, simulation déterministe, filtres WASM, identité SPIFFE. Framework web Verum de niveau production.
locale: "fr"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "0253589144028864"
slug: "/fr/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (de l’anglais *weft*, la *trame* du tisserand — le fil transversal qui lie la chaîne pour former le tissu) est le framework serveur de Verum. Il est conçu pour être ergonomique comme axum, performant comme Pingora, résilient comme un Cowboy supervisé façon OTP — **et vérifiable** : routes à types de raffinement, middlewares à vérification d’effets, automates de protocole à types dépendants, nurseries de connexions structurellement concurrentes.

:::caution{title="Couverture de l’écoute et de l’arrêt"}

Les contrôles ciblés de l’interpréteur et du mode natif préservent les valeurs stockées via `Shared<AtomicBool>` et `Shared<AtomicInt>`. Ces vérifications atomiques n’établissent pas un cycle de vie complet d’écoute, d’annulation ou d’arrêt.

Les contrôles HTTP de l’interpréteur couvrent les réponses binaires, les délais d’en-tête et l’annulation avant lecture. La durée de vie des gardes de mutex reste incomplète, et la propagation d’annulation native ainsi que le service de bout en bout nécessitent une validation distincte. Considérez les API ci-dessous comme des contrats soumis à ces limites ; voir la [couverture des backends asynchrones](/fr/docs/stdlib/async#backend-coverage) et la [durée de vie des gardes](/fr/docs/language/async-concurrency#mutex-rwlock).
:::


Cette page constitue la référence de navigation du framework. Chaque section associe un domaine fonctionnel au module `core/net/weft/*.vr` réel qui l’implémente ainsi qu’à son état de conformité.

## Pyramide architecturale {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APPLICATION       code utilisateur : handlers, DI, métier|
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extracteurs|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOLE         HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNEXION         nursery encapsulant Transport + FSM   |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  RÉACTEUR          IoEngine : io_uring / kqueue / IOCP   |
+-------------------------------------------------------------+
| S   SUPERVISION       arbre de supervision couvrant L0..L5  |
+-------------------------------------------------------------+
```

La couche `S` n’est pas une strate supplémentaire mais un axe orthogonal : tout nœud de L0 (réacteur) à L6 (métier) peut être un enfant supervisé d’un arbre OTP. L’arbre est décrit de manière déclarative dans la fonction racine `fn main()` et validé par les types à la compilation.

## Carte des modules {#module-map}

| Module | Fichier | Rôle |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + couche `Identity`. |
| `error` | `core/net/weft/error.vr` | Protocole `IntoResponse`, taxonomie `WeftError`, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Constructeurs de réponses : `resp_status`, `resp_text`, `resp_with_header`, `resp_with_body_text`, `resp_ok`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, protocole `Handler`, extracteurs (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Extracteur `Json<T>` à cinq contrôles (content-type / limite de taille / UTF-8 / analyse / matérialisation) et protocole `JsonDeserialize<T>`. |
| `router` | `core/net/weft/router.vr` | Routeur par arbre radix : `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | Protocole duplex d’octets `WeftTransport` avec implémentation générique pour `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | Pipeline HTTP/1.1 par connexion (keep-alive, chunked, drainage, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` et boucle d’acceptation, protocole `ConnectionRunner`, `PlainHttp1Runner`, `SO_REUSEPORT`, arrêt en deux phases. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr).serve()` et `child_spec()` pour l’intégration au superviseur. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, aucune cryptographie dupliquée. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (valeurs strictes par défaut contre Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, valeurs par défaut TLS hybrides post-quantiques. |
| `h3` | `core/net/weft/h3.vr` | Adaptateur serveur WebTransport / Datagrammes / QUIC multipath. |
| `h3_priority` | `core/net/weft/h3_priority.vr` | Priorités extensibles RFC 9218 — urgence 0..7 et indicateur incrémental. |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` applique une politique aux requêtes marquées comme données précoces (*early data*). Les requêtes rejetées reçoivent HTTP 425 par défaut. Les requêtes transmises conservent le type d’erreur du gestionnaire interne. |
| `websocket` | `core/net/weft/websocket.vr` | Négociation complète RFC 6455, réassemblage CONT, PONG automatique, écho Close, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (compatible au niveau filaire avec gRPC) — 17 codes d’état, correspondance HTTP et `Router.rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Bail d’arène par requête avec réinitialisation RAII à la libération ; invalidation générationnelle en O(1) adossée au CBGR. |
| `bufpool` | `core/net/weft/bufpool.vr` | Pool de tampons conçu pour l’optimisation des tampons enregistrés `io_uring` (l’intrinsèque de tampons enregistrés d’exécution n’est pas encore implémenté). |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (admission par temps de séjour), WFQ équitable par locataire. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — portage de l’algorithme Vegas. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` pour la propagation de l’échéance par requête. |
| `tracing` | `core/net/weft/tracing.vr` | Propagation W3C Trace Context, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Registre au format texte Prometheus, métriques standard RPS / histogramme de latence / nombre de connexions. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | Exportateur push OTLP/gRPC + OTLP/HTTP+JSON, points d’ancrage d’échantillonnage en queue (*tail-based*), attachement d’exemplaires. |
| `health` | `core/net/weft/health.vr` | Vivacité, vérifications de disponibilité enregistrées et jetons d’arrêt. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` et fabriques (`int_between`, `text_one_of`, `slug`) ; passerelle vers le système de raffinement du langage. |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Primitives de test par simulation déterministe — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` vérifie la longueur minimale d’en-tête et le nombre magique Wasm. La couche compte les invocations et transmet chaque requête à son gestionnaire interne en préservant son type d’erreur. L’exécution de module et l’application des limites de ressources ne sont pas disponibles. |

**Total :** 32 modules weft, plus `core/net/proxy/` — le kit de proxy inverse L7 (voir ci-dessous).

## Vivacité et disponibilité {#liveness-and-readiness}

`health_handlers(readiness)` crée un gestionnaire de vivacité et un gestionnaire de disponibilité. La vivacité renvoie HTTP 200 avec `ok`. La disponibilité renvoie 200 lorsque toutes les vérifications enregistrées réussissent et que chaque jeton d’annulation lié est actif. Elle renvoie 503 lorsqu’une vérification échoue ou que l’arrêt commence.

Enregistrez une dépendance avec `readiness.add(check)`. La vérification implémente `ReadinessCheck`, avec `is_ready()` pour son état actuel et `name()` pour le diagnostic. Une réponse de disponibilité interroge chaque vérification une fois. Son corps texte liste le nom et le résultat de chaque vérification dans l’ordre d’enregistrement. Une vérification ajoutée pendant une sonde participe à la sonde suivante. Le registre libère son mutex avant d’invoquer les vérifications, de sorte qu’une vérification applicative suspendue peut coexister avec de nouveaux enregistrements.

`clone_handle()` partage les enregistrements et l’état d’arrêt. `bind_to_shutdown(&token)` commence à observer ce jeton immédiatement, y compris lorsqu’il a déjà été annulé. Une réponse en cours de drainage commence par `draining=true`. Une implémentation enregistrée doit posséder les données dont elle a besoin après le retour de la fonction d’enregistrement.

## `core.net.proxy` — kit de proxy inverse L7 {#core-net-proxy-l7-reverse-proxy-kit}

| Fichier | Rôle |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Pool de réutilisation de connexions avec politique de retrait. |
| `core/net/proxy/health_check.vr` | Sondage actif et passif via `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Aléatoire / Moins de connexions pondéré. |
| `core/net/proxy/circuit_breaker.vr` | Disjoncteur à trois états de style Hystrix. |
| `core/net/proxy/retry.vr` | Réessai borné avec budget. |
| `core/net/proxy/rate_limit.vr` | Seau à jetons sensible aux locataires. |

## Hello world en 20 lignes {#hello-world-in-20-lines}

:::note{title="`Response.ok(...)` n’existait pas — et rien dans la bibliothèque ne l’utilisait non plus"}

Vérifié : `Response.ok` n’existe nulle part dans `core/`, et aucune construction de ce type n’y figure non plus :

```
grep -rl 'Response\.ok' core/ --include='*.vr' | wc -l      # 0
grep -rl 'Response\.new(' core/ --include='*.vr' | wc -l    # 0
```

`core/net/http.vr` déclare `Response` comme un constructeur fluide (*builder*) — `new(status)`, `.status()`, `.body(List<Byte>)`, `.header()` — et `Response.new(StatusCode.ok())` compile.

Il vaut la peine d’expliquer POURQUOI cette dérive est passée inaperçue : rien dans `core/` ne construit de `http.Response`. Le type est déclaré, les gestionnaires weft le font circuler dans leurs signatures, et aucun chemin de code n’en instancie un — aucune compilation n’a donc jamais contredit la page. `core/net/weft/app.vr` comporte la même erreur dans son propre commentaire de documentation, avec une troisième orthographe (`Response.text(...)`, également absente).

:::


```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest};
mount core.net.http.{Request, Response, StatusCode};

async fn hello() -> Response {
    // PAS `Response.ok(body)` — ce constructeur n'existe pas. Le type
    // est un builder : `new(status)`, puis `.status()`, `.body(List<Byte>)`
    // et `.header(name, value)`. `StatusCode.ok()` correspond au code 200.
    Response.new(StatusCode.ok())
}

// Un paramètre de chemin est lu depuis la requête, pas déstructuré dans la
// signature : un motif comme `PathParam(name): PathParam<Text>` est un
// extracteur de style axum et ne s'analyse pas en Verum — un paramètre prend
// un identifiant, pas un motif de variante de tuple. `WeftRequest` porte les
// captures et propose `path_param` / `path_param_int` / `query_param`.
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

    // `bind` renvoie `Result<Server<_>, Text>` — une adresse déjà utilisée
    // est ici une erreur ordinaire, pas une panique — elle est donc déballée
    // avant `serve`, qui appartient à `Server` et non au `Result`.
    // Deux étapes faillibles, et les deux erreurs sont de type `Text` : `bind`
    // peut échouer sur une adresse déjà utilisée, `serve` sur la boucle d'acceptation.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Quel type `Response` renvoie un gestionnaire weft"}

Ce n’est pas un type propre à weft — `core/net/weft/mod.vr` le réexporte :

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Les constructeurs sont donc ceux de `core/net/http.vr` : `new(status)`, `status(code)`, `body(bytes)`, `header(name, value)`, avec `StatusCode.ok()` pour le code 200. Il n’existe ni `ok(body)` ni `text(body)` — `core/net/weft/app.vr` emploie ce dernier dans son propre commentaire de documentation et il n’est pas défini non plus. Une réponse 200 avec un corps texte s’écrit :

```verum
Response.new(StatusCode.ok()).body(text.into_bytes())
```

Ne confondez pas cela avec `H3Response.ok(body)` sur les pages HTTP/3, qui existe réellement (`core/net/h3/request.vr:139`) et attend `List<Byte>`. Même mot, type différent, et un seul des deux possède ce raccourci.
:::

## API REST avec injection de dépendances, validation et erreurs {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` est le type de paramètre de `SupervisorHandle.root`, et
// `core/runtime/mod.vr` ne le réexporte pas — le sous-module du fichier est
// le seul chemin qui se résout.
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
            // `resp_bad_request()` ne prend aucun argument — le corps est
            // attaché avec `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(PathParam(id): PathParam<UserId>)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    // `find_user` est votre propre fonction auxiliaire au-dessus du contexte
    // `Database` restreint (query / execute / begin / commit / rollback /
    // is_connected) — les requêtes métier n'en font pas partie.
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Some(u) => Ok(Json { inner: u }),
        None    => Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` appartient à `ServiceBuilder`, pas à `Router` : le routeur est
    // le service le plus interne et le builder l'enveloppe. Voir
    // `core/net/weft/service.vr` et l'exemple dans `timeout.vr`.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, rafale — deux Int
        .layer(SpiffeAuthLayer.jwt(Config.get_or("jwt.secret", "")))
        .build();

    // `Supervisor` est un PROTOCOLE et rien ne l'implémente —
    // `SupervisorHandle` est le type concret. `root` pour le sommet de
    // l'arbre, `new` pour un sous-arbre.
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    // La fonction de démarrage appartient à `supervise`, pas à la spec : un
    // ChildSpec porte la politique de redémarrage, les délais et la priorité,
    // et la fabrique constitue l'autre moitié de l'appel.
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
        // `bind` renvoie `Result<Server<H>, Text>` et `serve` appartient au
        // SERVEUR, le résultat est donc d'abord déballé — dans un `let`, pas
        // avec `?.` : c'est l'opérateur de CHAÎNAGE OPTIONNEL, qui opère sur
        // `Maybe` et reste sans effet sur un `Result`.
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Cinq capacités distinctives {#five-distinguishing-capabilities}

Ces cinq piliers architecturaux existent individuellement dans d’autres écosystèmes ; **leur intersection n’existe nulle part ailleurs**.

### 1. Routes à types de raffinement {#1-refinement-typed-routes}

```verum
type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // Le solveur SMT a déjà prouvé que version vaut v1/v2/v3
    // et que id appartient à [1, 10^9]. Les vérifications défensives deviennent
    // prouvablement superflues ; les paniques de type unwrap() deviennent
    // structurellement impossibles.
}
```

Si quelqu’un oublie d’étendre `ValidApiVersion` pour inclure une nouvelle version, un ancien point de terminaison `/api/v4/...` casse **à la compilation**, et non en erreur 4xx en production.

### 2. Middlewares typés par effets {#2-effect-typed-middleware}

Les propriétés computationnelles (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`) sont inférées par le compilateur. `TracingLayer` doit être `Pure` dans sa logique de composition — effectuer silencieusement un appel à la base de données dans `wrap` fuit dans l’ensemble d’effets et est rejeté à la compilation.

### 3. Baux d’arène par requête {#3-request-arena-leases}

`ArenaPool.acquire()` renvoie un `ArenaLease`. Les clones du pool partagent la même liste libre et les mêmes compteurs. Le bail possède son arène, et `arena_mut()` l’emprunte pour la durée de vie de ce bail.

La libération d’un bail réinitialise son espace utilisé et fait avancer sa génération. Si la liste libre dispose de place, la requête suivante peut réutiliser cette arène. Une acquisition lorsque la liste est vide crée une autre arène et incrémente `bursts_total()`. Le pool détruit les arènes excédentaires au fur et à mesure que leurs baux reviennent.

#### Baux de tampons fixes {#fixed-buffer-leases}

`BufferPool` possède une allocation d’octets fixe initialisée à zéro. Le nombre de créneaux configuré doit être positif, chaque créneau doit contenir au moins 4096 octets et la taille totale doit tenir dans `Int`. `acquire()` renvoie `Maybe.None` dès que tous les créneaux sont loués. Libérer un descripteur rend son créneau à nouveau disponible.

Le pool délivre un `BufferHandle` affine pour chaque créneau acquis. Affecter un descripteur à une autre liaison transfère le bail. Empruntez-le pour inspecter le créneau ou y écrire. Lorsque son propriétaire sort de portée, le créneau redevient disponible.

`BufferHandle.slot()` donne le décalage en octets et la longueur dans l’allocation. `handle.write_at(data)` copie depuis la tranche d’entrée au début du créneau et renvoie le nombre d’octets copiés, dans la limite de la longueur du créneau. Il accepte une référence partagée vers le descripteur. L’appelant peut réutiliser ou modifier l’entrée après la copie. `build_iovecs()` renvoie un descripteur par créneau par ordre croissant de décalage. Maintenez le pool en vie jusqu’à ce que les entrées/sorties utilisant ces descripteurs soient terminées. Sous Linux, désenregistrez les tampons fixes auprès du même pilote avant de libérer le pool.

### 4. Arbre de supervision comme architecture racine {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` fournit les stratégies OTP complètes (OneForOne / OneForAll / RestForOne) avec une API `ChildSpec` sûre vis-à-vis des types. En dehors de l’écosystème BEAM, aucun autre framework serveur ne propose cela — Tokio / Hyper / Seastar / Netty reposent sur le `JoinError::Panic` de Tokio accompagné d’une gestion manuelle. (Graphie Rust, et ce volontairement — cette phrase porte sur l’API d’un autre écosystème, pas sur celle de Verum. La variante propre à Verum est `JoinError.Panicked`.)

### 5. Connexions portées par une nursery {#5-nursery-scoped-connections}

Une connexion est une `core.async.nursery`. Toutes les tâches associées (lecteur, écrivain, battement de cœur, multiplexage par flux) sont ses enfants. L’arbre d’annulation le garantit : aucune tâche détachée ne peut survivre à la connexion par construction.

## Objectifs de performance {#performance-targets}

| Charge de travail | Objectif |
|---|---|
| RPS texte brut (1 cœur, 1 connexion) | >= 180k RPS |
| RPS texte brut (56 cœurs, 5000 connexions) | >= 20 M RPS |
| Latence TCP écho p50 / p99 | <= 20 us / <= 80 us |
| Négociation TLS 1.3 (à froid) | <= 2,5 ms |
| Reprise TLS 1.3 (0-RTT) | <= 500 us |
| Multiplexage HTTP/2 (1000 flux) | >= 1,5 M req/s |
| Diffusion WebSocket (100k abonnés, 1 msg/sec) | <= 50 ms p99 de bout en bout |
| Mémoire par connexion inactive | <= 8 Ko |
| Redémarrage gracieux sous 1M req/s | 0 perdue |

## État de conformité {#conformance-status}

La couverture est consignée par API et par backend dans le [guide de vérification réseau](/fr/docs/verification/networking) et dans l’[inventaire de conformité](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md). Les suites protocolaires Weft, QUIC, TLS et HTTP présentent des chemins ouverts différents ; un pourcentage unique de réussite du framework masquerait ces différences. Tenez compte des limites d’écoute et d’arrêt ci-dessus lors de l’évaluation des exemples de cette page.

## Réseau dans l’interpréteur de Niveau 0 {#tier-0-interpreter-networking}

L’interpréteur implémente `__tcp_*_raw` et `__udp_*_raw` avec des sockets du système d’exploitation stockés dans un registre de descripteurs synthétiques local au thread. Un script peut se lier à un port et servir du trafic via ces intrinsèques :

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

La pile Weft complète — via `core/net/tcp.vr` plus la couche asynchrone du moteur d’entrées/sorties — passe actuellement uniquement par la compilation AOT ; l’émulation d’appels système de Niveau 0 (`accept4`, `read`, `write` via `syscall_raw`) n’est pas encore implémentée.

## Documentation connexe {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Extracteurs Handler & FromRequest](./handler)
- [Router](./router)
- [`stdlib/net/quic/`](/fr/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/fr/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/fr/docs/stdlib/http2)
- [`stdlib/net/http3/`](/fr/docs/stdlib/net/http3/)
