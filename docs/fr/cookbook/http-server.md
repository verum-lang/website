---
title: "Serveur HTTP"
description: "Construire un serveur HTTP typé avec le routage Weft, l'injection de dépendances par contextes, l'extraction JSON, l'arrêt progressif, la contre-pression, les middlewares et TLS."
locale: "fr"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/fr/docs/cookbook/http-server"
---

# Serveur HTTP {#http-server}

Construisez un serveur HTTP typé avec Weft (`core.net.weft`) : routage par
arbre radix, dépendances injectées par contexte, extraction et réponses JSON,
arrêt progressif, contre-pression, couches middleware composables et terminaison
TLS. Voir [`stdlib/net`](/fr/docs/stdlib/net) et
[`core.net.weft`](/fr/docs/stdlib/net/weft/overview).

:::caution{title="Couverture des backends"}

Le drapeau atomique partagé de drainage est couvert par des vérifications de récepteur
dans l'interpréteur et en natif. Cela n'établit pas l'intégralité du cycle de vie du serveur.
La gestion des requêtes, les délais d'expiration, l'annulation et le nettoyage des
ressources nécessitent des vérifications via le backend sélectionné ; le nettoyage des
gardes natifs reste incomplet. Voir
[Listener](/fr/docs/stdlib/net/weft/listener) et
[couverture des backends asynchrones](/fr/docs/stdlib/async).

:::

## Démarrage rapide {#quick-start}

Testez directement une fonction de gestionnaire HTTP pure sur
`core.net.http.{Request, Response, StatusCode}` sans lier de port TCP actif :

```verum
mount core.net.http.{Method, Request, Response, StatusCode};

fn health_handler(req: Request) -> Response {
    let (_, url, _, _, _) = req.into_parts();
    if url == "/health" {
        Response.new(StatusCode.ok())
    } else {
        Response.new(StatusCode.not_found())
    }
}

fn main() {
    let ok_resp = health_handler(Request.new(Method.Get, "/health"));
    assert_eq(ok_resp.status_code(), StatusCode.ok());
    assert(ok_resp.status_code().is_success());

    let miss_resp = health_handler(Request.new(Method.Get, "/missing"));
    assert_eq(miss_resp.status_code(), StatusCode.not_found());
    assert(miss_resp.status_code().is_client_error());
    print(f"http-server ok: {ok_resp.status_code().code()} / {miss_resp.status_code().code()}");
}
```

## Exemple minimal fonctionnel {#minimum-working-example}

`Router` et `WeftApp` de Weft gèrent la boucle de connexion HTTP/1.1, l'analyse
des requêtes, les échéances d'en-têtes/corps et les plafonds de concurrence. Les
gestionnaires implémentent `Handler` (ou enveloppent une fermeture avec
`ClosureHandler.new`), reçoivent une `WeftRequest` et retournent
`Result<Response, WeftError>` :

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.router.{Router};

type PingHandler is {};

implement Handler for PingHandler {
    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong\n"))
    }
}

async fn serve() -> Result<(), Text> {
    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("OK\n"))))
        .get("/ping", PingHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let server = WeftApp.new(router)
        .with_max_connections(1_000)
        .bind("0.0.0.0:8080")?;

    server.serve().await
}
```

Lorsque vous avez besoin d'une boucle d'acceptation TCP brute personnalisée plutôt
que de `WeftApp`, notez que `TcpListener.bind` est **synchrone**
(`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`),
tandis que `listener.accept_async().await` est asynchrone :

```verum
mount core.context.standard.{Logger};
mount core.io.{IoError};
mount core.net.addr.{SocketAddr};
mount core.net.tcp.{TcpListener, TcpStream};

async fn raw_accept_loop() -> Result<(), IoError> using [Logger] {
    let listener = TcpListener.bind("0.0.0.0:8080")?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle_raw_connection(stream, peer);
        }
    }
    Result.Ok(())
}
```

La pépinière (`nursery`) enveloppe la boucle d'acceptation afin que chaque tâche
de connexion lancée se termine avant que `raw_accept_loop` ne retourne. Voir
[cookbook/nursery](/fr/docs/cookbook/nursery).

## Routage {#routing}

Utilisez `core.net.weft.router.Router` pour les chemins statiques, les paramètres
de chemin typés (`:id`), les jokers finaux (`*rest`), les sous-routeurs imbriqués
(`.nest`) et les gestionnaires par défaut (`.fallback`). `WeftRequest` expose
des champs publics (`method`, `path`, `raw_query`, `headers`, `body`,
`path_params`, `peer_addr`) et des accesseurs (`path_param`, `path_param_int`,
`query_param`, `header`, `body_bytes`, `body_text`) :

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_json, resp_text};

async fn route(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    match (req.method, req.path.as_str()) {
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        (Method.Get, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

Lors de l'utilisation de `Router.get("/users/:id", handler)`, le routeur remplit
automatiquement `req.path_params`, de sorte que les gestionnaires peuvent lire
directement l'entier analysé via `req.path_param_int(&"id")` ou
`core.net.weft.handler.path_int(&mut req, &"id")`.

## Réponses JSON avec littéraux étiquetés {#json-responses-with-tagged-literals}

Le contexte standard `Database` expose une surface SQL minimale (`query`,
`execute`, `begin`, `commit`, `rollback`, `is_connected`). `Database.query`
retourne `Result<QueryResult, Text>`, dont les lignes résident dans `result.rows` :

```verum
mount core.context.standard.{Database, QueryResult, QueryRow};

fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let result: QueryResult = Database.query(
        "SELECT id, name, email FROM users WHERE id = $1",
        [f"{id}"],
    )?;
    Result.Ok(result.rows.first().map(User.from_row))
}
```

```verum
mount core.context.standard.{Database};
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{WeftError};

async fn handle_get_user(id: Int) -> Result<Response, WeftError>
    using [Database]
{
    let maybe_user = find_user(id).map_err(|msg| WeftError.Internal(msg))?;
    match maybe_user {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""` interpole `${...}` avec une insertion protégée contre les
injections — le validateur JSON distingue les positions de valeur des positions
de clé. Voir
[language/tagged-literals](/fr/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Analyse de requêtes {#request-parsing}

### Paramètres de requête {#query-parameters}

`WeftRequest.query_param(&name)` renvoie `Maybe<Text>` avec décodage des
pourcentages appliqué. Comme `Text.parse_int()` renvoie `Result<Int, ParseError>`,
convertissez-le en `Maybe<Int>` avec `.ok()` dans `.and_then(...)` :

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### Corps JSON {#json-body}

Une `WeftRequest` porte directement son corps mis en tampon (`req.body_bytes()` /
`req.body_text()`). Vous pouvez soit analyser les octets bruts en une `JsonValue`
avec `core.encoding.json.decode_bytes` après avoir imposé un plafond de taille, soit
utiliser l'extracteur `Json<T>` à cinq portes de Weft
(`core.net.weft.json_extractor.extract_json`), qui vérifie `Content-Type` (`415`),
la taille du corps (`413`), la validité UTF-8 (`400`), la syntaxe JSON (`400`) et
`JsonDeserialize<T>` / les raffinements (`422`) :

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_bad_request, resp_json};

async fn handle_create_user(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    let body = req.body_bytes();
    if body.len() > 64 * 1024 {
        return Result.Ok(resp_bad_request());
    }
    let doc = json.decode_bytes(body)
        .map_err(|e| WeftError.BadRequest(f"{e}"))?;
    let payload = CreateUserRequest.from_json(&doc)
        .map_err(|msg| WeftError.BadRequest(msg))?;
    let user = create_user(&payload)
        .map_err(|msg| WeftError.Internal(msg))?;
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
```

Lorsque vous utilisez l'extracteur typé de Weft, implémentez
`JsonDeserialize<T>` pour votre type de charge utile et appelez
`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`
— toute `JsonExtractError` se convertit directement en réponse HTTP via
`.into_response()`.

:::note{title="Constructeurs de réponses et utilitaires d'en-têtes"}

`core.net.http.Response` expose des champs privés derrière des accesseurs
(`status_code()`, `http_version()`, `headers()`, `body_bytes()`, `body_text()`,
`into_body()`) ainsi que des constructeurs chaînables : `Response.new(StatusCode.ok())`,
`.status(code)`, `.header(name, value)`, `.with_headers(headers)` et
`.body(bytes)`.

Les constructeurs nommés de `StatusCode` sont `ok()`, `created()`,
`no_content()`, `bad_request()`, `unauthorized()`, `forbidden()`, `not_found()`
et `internal_server_error()` ; les codes arbitraires utilisent
`StatusCode.new(code)`.

Pour des réponses concises, `core.net.weft.response_ext` exporte des fonctions
libres : `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_with_header`,
`resp_with_body_text` et `resp_with_body_bytes`. `resp_json(body: Text)`
définit `content-type: application/json` et `content-length` pour une chaîne JSON
déjà sérialisée (par exemple issue de `json.stringify(&value)` ou d'un littéral
`json#"""..."""`).

:::

### Lecture d'en-têtes {#header-reading}

`Headers.get(&self, name: &Text)` effectue une recherche insensible à la casse
et prend `&Text`. Utilisez `req.header(&name)` ou `req.headers.get(&name)` :

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.handler.{WeftRequest};

fn extract_bearer_token(req: &WeftRequest) -> Result<Text, Response> {
    let _ua = req.headers.get(&"user-agent").unwrap_or(&"unknown");
    let raw = match req.headers.get(&"authorization") {
        Maybe.Some(h) => h,
        Maybe.None => return Result.Err(Response.new(StatusCode.unauthorized())),
    };
    match raw.strip_prefix(&"Bearer ") {
        Maybe.Some(token) => Result.Ok(token),
        Maybe.None => Result.Err(Response.new(StatusCode.unauthorized())),
    }
}
```

## Arrêt progressif {#graceful-shutdown}

Sous Linux et macOS, un serveur peut attendre `SIGINT` ou `SIGTERM` pendant que
sa boucle d'acceptation s'exécute. Choisissez explicitement ces deux signaux si
`SIGHUP` doit continuer à signifier « recharger la configuration » :

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Exécutez `server_stop_signal()` en parallèle de la boucle d'acceptation. Pour
`Server<H>` de Weft, appelez `server.begin_drain()` pour cesser d'accepter et
marquer `Connection: close` sur les connexions keep-alive, ou `server.shutdown()`
pour drainer et annuler le `CancellationToken` partagé. Pour les boucles TCP
personnalisées, associez `core.net.shutdown.GracefulShutdown`
(`shutdown.initiate()`, les gardes par connexion `shutdown.track()` et
`shutdown.wait_drained(timeout).await`) au futur du signal. Voir la
[référence d'abonnement aux signaux](../stdlib/signal.md).

## Contre-pression {#backpressure}

Dans Weft, `ListenerConfig` applique à la fois une limite globale de concurrence
(`with_max_connections`, par défaut `10_000`) et un plafond par adresse IP paire
(`with_per_ip_max`, par défaut `100`), tandis que `ConcurrencyLimitLayer`
(`core.net.weft.backpressure`) borne les appels en vol aux gestionnaires avec
un délestage immédiat `503 Service Unavailable`.

Dans une boucle d'acceptation asynchrone personnalisée, utilisez
`core.async.semaphore.AsyncSemaphore` (l'équivalent asynchrone du
`core.sync.semaphore.Semaphore` bloquant sur thread). `AsyncSemaphore.acquire().await`
retourne `Result<SemaphorePermit, SemaphoreError>` :

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.net.tcp.{TcpListener};

async fn bounded_accept(listener: &TcpListener) -> Result<(), Text> {
    let sem = AsyncSemaphore.new(1_000);

    nursery {
        loop {
            let (stream, peer) = listener.accept_async().await.map_err(|e| f"{e}")?;
            let permit = sem.acquire().await.map_err(|e| f"{e}")?;
            spawn {
                let _permit = permit;
                let _ = handle_raw_connection(stream, peer).await;
            };
        }
    }
    Result.Ok(())
}
```

Avec 1 000 permis, la connexion 1 001 attend dans la file d'écoute TCP jusqu'à
ce qu'une tâche active se termine et libère son `SemaphorePermit`.

## Middleware {#middleware}

Weft exprime les middlewares comme des transformateurs composables `Layer<Inner>`
chaînés avec `ServiceBuilder` (`core.net.weft.service`). Chaque `Layer`
enveloppe un `Handler` interne et retourne un nouveau `Handler` :

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};

type BearerAuthLayer is {};

public type BearerAuthHandler<H> is {
    inner: H,
};

implement<H: Handler<Error = WeftError>> Layer<H> for BearerAuthLayer {
    type Wrapped = BearerAuthHandler<H>;

    fn wrap(&self, inner: H) -> BearerAuthHandler<H> {
        BearerAuthHandler { inner: inner }
    }
}

implement<H: Handler<Error = WeftError>> Handler for BearerAuthHandler<H> {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        match req.headers.get(&"authorization") {
            Maybe.Some(h) if validate_token(h) => self.inner.handle(req).await,
            _ => Result.Ok(Response.new(StatusCode.unauthorized())),
        }
    }
}

async fn serve_with_middleware(router: Router) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let app = ServiceBuilder.new(router)
        .layer(&BearerAuthLayer {})
        .layer(&TimeoutLayer.secs(30))
        .layer(&ConcurrencyLimitLayer.new(1_000))
        .layer(&RateLimitLayer.new(5_000, 500))
        .layer(&TracingLayer.named("users-api"))
        .layer(&metrics_layer)
        .build();

    WeftApp.new(app).bind("0.0.0.0:8080")?.serve().await
}
```

Pour les chaînes de middlewares par continuation, `core.net.weft.handler`
définit également le protocole `Middleware`
(`async fn call(&self, req: WeftRequest, next: Next) -> Response`) et la
continuation affine `Next` (`Next.new(...)`, `Next.from_handler(handler)`,
`next.call(req).await`). Lors de la journalisation des réponses dans un
middleware personnalisé, lisez le code de statut via `resp.status_code().code()`.

## TLS {#tls}

Configurez le TLS serveur avec `TlsConfig.server()` (`core.net.tls`), en
chargeant les justificatifs PEM avec `core.io.file.read_to_string_async` (ou
de manière synchrone avec `core.io.file.read_to_string` /
`core.io.fs.read_to_string`) et en les analysant avec `Certificate.from_pem` et
`PrivateKey.from_pem` :

```verum
mount core.io.file.{read_to_string_async};
mount core.net.tls.{TlsAcceptor, TlsConfig, TlsVersion};
mount core.security.x509.credential.{Certificate, PrivateKey};

async fn build_tls_acceptor() -> Result<(TlsConfig, TlsAcceptor), Text> {
    let cert_pem = read_to_string_async(&"/etc/tls/cert.pem").await.map_err(|e| f"{e}")?;
    let key_pem  = read_to_string_async(&"/etc/tls/key.pem").await.map_err(|e| f"{e}")?;

    let cert = Certificate.from_pem(&cert_pem).map_err(|e| f"{e}")?;
    let key  = PrivateKey.from_pem(&key_pem).map_err(|e| f"{e}")?;

    let tls_config = TlsConfig.server()
        .with_identity(cert, key)
        .with_min_version(TlsVersion.Tls12)
        .with_alpn(["h2", "http/1.1"]);

    let acceptor = TlsAcceptor.from_config(tls_config.clone());
    Result.Ok((tls_config, acceptor))
}
```

Passez directement `tls_config` à `server.serve_tls(tls_config).await?` de Weft
pour servir en HTTPS via l'écouteur Weft standard, ou appelez
`acceptor.accept(stream).await?` dans une boucle d'acceptation personnalisée
pour obtenir un `TlsStream`.

## Tests {#tests}

Construisez directement des valeurs `WeftRequest` dans les tests, injectez des
contextes simulés avec `provide`, et inspectez les réponses via leurs
accesseurs publics (`status_code().code()` et `body_bytes()`) :

```verum
mount core.collections.list.{List};
mount core.context.standard.{Database, Logger};
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = WeftRequest.new(Method.Get, "/health", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 200);
        assert_eq(resp.body_bytes(), "OK\n".as_bytes());
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = WeftRequest.new(Method.Get, "/users/999", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 404);
    }
}
```

## Liste de contrôle en production {#production-checklist}

| Préoccupation | Mesure à prendre |
| --- | --- |
| **Contre-pression** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, ou `AsyncSemaphore.new(max)` sur des boucles personnalisées. |
| **Limites de lecture** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)`, ou vérifications explicites de `req.body_bytes().len()`. |
| **Délais d'expiration** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer` et `core.async.timeout(...)` autour des E/S amont. |
| **Arrêt progressif** | Intercepter `Signal.Int` / `Signal.Term` → `server.shutdown()` (ou `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` ou `TlsAcceptor.from_config(...)`. |
| **Métriques** | Envelopper le routeur avec `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`) ou enregistrer des appels personnalisés `Metrics.histogram(...)` / `Metrics.increment(...)`. |
| **Traçage et journalisation** | `TracingLayer.named("...")` pour la propagation W3C `traceparent` et `Logger.info(f"...")` pour des journaux structurés. |
| **Authentification** | `Layer<H>` personnalisé ou `SpiffeAuthLayer` avant le routage. |
| **Limitation de débit** | `RateLimitLayer` (`core.net.weft.backpressure`) ou `KeyedRateLimiter` dans [cookbook/resilience](/fr/docs/cookbook/resilience). |

## Voir aussi {#see-also}

- **[`stdlib/net`](/fr/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/fr/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` et couches intégrées.
- **[Serveur HTTP/3](/fr/docs/cookbook/h3-server)** — servir des applications Weft sur QUIC et HTTP/3.
- **[Nursery](/fr/docs/cookbook/nursery)** — arrêt structuré.
- **[Résilience](/fr/docs/cookbook/resilience)** — nouvelles tentatives, disjoncteur, limiteur de débit par clé.
- **[TCP](/fr/docs/cookbook/tcp)** — la couche socket sous-jacente.
- **[Littéraux étiquetés](/fr/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[Client HTTP](/fr/docs/cookbook/http-client)** — la contrepartie.
- **[tutorials/http-service](/fr/docs/tutorials/http-service)** — construction étape par étape d'un service réel.
