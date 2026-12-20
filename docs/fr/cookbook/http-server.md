---
title: "Serveur HTTP"
description: "Un serveur HTTP typé minimal — routage, injection de dépendances par contextes, arrêt progressif, middleware et TLS."
locale: "fr"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/fr/docs/cookbook/http-server"
---

# Serveur HTTP {#http-server}

Un serveur HTTP compact mais réel : routes typées, dépendances injectées par
contexte, arrêt progressif, réponses JSON et points d'accroche pour les
middlewares et TLS. S'appuie sur [`stdlib/net`](/fr/docs/stdlib/net).

:::caution{title="Couverture des backends"}

Le drapeau atomique partagé de drainage est couvert par des vérifications de récepteur
dans l'interpréteur et en natif. Cela n'établit pas l'intégralité du cycle de vie du serveur. La gestion des requêtes,
les délais d'expiration, l'annulation et le nettoyage des ressources nécessitent des vérifications via le backend
sélectionné ; le nettoyage des gardes natifs reste incomplet. Voir
[Listener](/fr/docs/stdlib/net/weft/listener) et
[couverture des backends asynchrones](/fr/docs/stdlib/async).

:::


## Exemple minimal fonctionnel {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // Le constructeur 500 est `internal_server_error` ; le constructeur de corps
    // est `.body(..)`, pas `.with_body(..)`.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

La pépinière (`nursery`) enveloppe la boucle d'acceptation afin que chaque gestionnaire lancé
se termine avant que `serve` ne retourne. Voir
[cookbook/nursery](/fr/docs/cookbook/nursery).

## Routage {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Routes statiques. Les constructeurs de réponse sont des FONCTIONS LIBRES dans
        // `core/net/weft/response_ext.vr`, pas des méthodes sur `Response`.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Routes dynamiques
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

Pour tout ce qui dépasse le routage trivial, utilisez une bibliothèque de routage (par ex. le
cog `http_router`) qui gère les paramètres de chemin, les middlewares et les
routes par expressions régulières.

## Réponses JSON avec littéraux étiquetés {#json-responses-with-tagged-literals}

`find_user` est un utilitaire qui vous est propre — le contexte `Database` est
volontairement restreint (`query`, `execute`, `begin`, `commit`,
`rollback`, `is_connected`), et les requêtes métier vivent au-dessus :

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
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

`json#"""..."""` interpole `${…}` avec une insertion protégée contre les injections —
le validateur JSON distingue une position de valeur d'une position de
clé. Voir
[language/tagged-literals](/fr/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Analyse de requêtes {#request-parsing}

### Paramètres de requête {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### Corps JSON {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Une requête serveur porte son corps comme un CHAMP ; il n'existe ni
    // `read_body()` ni `read_body_limited(n)` — vérifiez la longueur
    // vous-même.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` prend du TEXTE ; le point d'entrée pour les octets est `json.decode_bytes`.
    // Les deux renvoient un `JsonValue` — il n'y a pas de décodage typé en un appel sur
    // ce chemin, tout comme il n'y a pas d'encodage typé en un appel côté
    // réponse, donc lisez les champs nécessaires sur la valeur.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // votre utilitaire
    let user = create_user(&payload)?;      // votre utilitaire, via Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Quatre noms sur cette page n'étaient pas réels, et celui sur le JSON change votre code"}
Corrigés, chacun vérifié par rapport à `core/` :

* **`Response.json(value)` n'existe pas, et rien ne sérialise un
  enregistrement pour vous.** `resp_json(body: Text)` prend du texte JSON **déjà**
  construit — il définit le type de contenu, rien de plus. Construisez une
  `JsonValue` et appelez `json.stringify` dessus (`core/encoding/json.vr`) ; il
  n'y a pas d'aller-retour `@derive(Serialize)` sur le chemin de réponse. C'est
  la correction la plus susceptible de modifier ce que vous écrivez.
* `Response.with_body(..)` n'est pas une méthode. Les constructeurs sont des fonctions
  libres : `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
  `resp_not_found`, `resp_bad_request`, `resp_internal_error`,
  `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` n'existe nulle part. Écrivez `Result.Ok(..)`.
* `req.read_body_limited(n)` n'existe pas ; lisez le corps et vérifiez sa
  longueur vous-même.

Les exemples utilisent ces graphies d'API :

* **`req.uri` n'existe pas.** Un gestionnaire serveur reçoit une
  `WeftRequest`, dont les champs sont `method`, `path`, `raw_query`,
  `headers`, `body`, `path_params`, `peer_addr`. Donc `req.uri.path()` est
  `req.path`, et `req.uri.query_param(..)` est `req.query_param(&..)` —
  une méthode sur la requête elle-même.
* **`req.read_body()` n'existe pas non plus.** Le corps est un champ ;
  `req.body_bytes()` et `req.body_text()` le lisent.
* **`StatusCode.internal_error()` est `internal_server_error()`.** Les
  constructeurs nommés sont `ok`, `created`, `no_content`, `bad_request`,
  `unauthorized`, `forbidden`, `not_found`, `internal_server_error`.
* **Les constructeurs sur `Response` sont `.header(name, value)` et `.body(bytes)`**
  — le préfixe `with_` appartient aux fonctions libres `resp_with_*`,
  qui prennent la réponse en premier argument.

`StatusCode.ok()`, `Method.Get`, `json.parse` et `@derive(Deserialize)`
EXISTENT bien et restent inchangés.
:::

:::danger{title="Le DEUXIÈME en-tête d'une réponse ne survit pas au Niveau 0"}
Vérifié, et la limite est exacte — le premier fonctionne :

```verum
Response.new(StatusCode.ok()).header("a", "1")              // fonctionne
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set` supprime toute entrée existante avec `self.entries.retain(…)`
avant d'ajouter, et `List.retain` sur une liste NON VIDE meurt sur cet
opcode — un enregistrement utilisateur de douze lignes avec un champ `List` le reproduit
sans aucun type de la stdlib. Sur une liste vide, le corps de la boucle
ne s'exécute jamais, c'est pourquoi le premier en-tête passe.

Cela entraîne les constructeurs libres avec lui : `resp_with_header`,
`resp_with_body_text` et `resp_with_body_bytes` atteignent tous `set`, et
les variantes de corps écrivent aussi `content-length`, donc elles effectuent une deuxième écriture à elles
seules. `Headers.append` (qui ne fait qu'ajouter) fonctionne, tout comme
la lecture avec `headers.get` / `get_all`.

`Response.header` lui-même est corrigé : il appelait autrefois un `Headers.insert`
inexistant et paniquait avec une liste de candidats de maps.
:::

Le raffinement sur `name` valide au moment de la désérialisation — les corps
comportant un nom vide ou trop long sont rejetés avant d'atteindre le
gestionnaire.

### Lecture d'en-têtes {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Arrêt progressif {#graceful-shutdown}

Sous Linux et macOS, un serveur peut attendre SIGINT ou SIGTERM pendant que sa boucle d'acceptation s'exécute. Choisissez explicitement ces deux signaux si SIGHUP doit continuer à signifier « recharger la configuration ».

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Exécutez `server_stop_signal()` en parallèle de la boucle d'acceptation. Sur `Ok(signal)`, appelez `shutdown.initiate()` sur le contrôleur `GracefulShutdown` du serveur et cessez d'accepter de nouvelles connexions. Traitez `Err(error)` comme un échec de surveillance des signaux. Gardez la garde `shutdown.track()` de chaque connexion en vie jusqu'à ce que son gestionnaire se termine, puis attendez `shutdown.wait_drained(timeout)` avant de retourner. Voir la [référence d'abonnement aux signaux](../stdlib/signal.md).

## Contre-pression {#backpressure}

Plafonnez les connexions concurrentes avec un `Semaphore` :

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // bloque lorsque plein
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

Avec 1000 emplacements, la requête 1001 attend dans la file `SYN` TCP jusqu'à ce que
le sémaphore libère un permis.

## Middleware {#middleware}

Un patron simple de chaîne de middlewares :

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

Composez en repliant la liste de middlewares autour d'un gestionnaire central :

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum utilise `List<T>` (et non le `Vec<T>` de Rust) et construit les listes via
`List.from([...])` ou des littéraux `[a, b, c]` — jamais avec la macro `vec!`.

## TLS {#tls}

Il n'existe ni `TlsListener` ni `TlsConfig.new()`. Côté serveur, utilisez
`TlsConfig.server()` pour la configuration et `TlsAcceptor` pour le socket,
et l'identité est fournie sous forme de valeurs analysées plutôt que de chemins :

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols` n'existent pas ;
les vrais noms sont `with_identity` et `with_alpn`, et la configuration comporte aussi
`with_min_version` / `with_max_version` / `with_verify_mode`.

Le reste de la boucle est identique — `acceptor.accept(stream)` renvoie
un `TlsStream` qui implémente la même interface de lecture/écriture.

## Tests {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## Liste de contrôle en production {#production-checklist}

| Préoccupation          | Mesure à prendre                                 |
|------------------------|--------------------------------------------------|
| **Contre-pression**    | `Semaphore.new(max_connections)`.                |
| **Limites de lecture** | Vérifier `req.body_bytes().len()` dans le gestionnaire — il n'existe pas de `read_body_limited`. |
| **Délais d'expiration**| `timeout(30.secs(), req.parse())` autour des E/S. |
| **Arrêt progressif**   | SIGINT → arrêter d'accepter → drainer la pépinière. |
| **TLS**                | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**               | Middleware qui positionne les en-têtes `Access-Control-*`. |
| **Métriques**          | Envelopper chaque gestionnaire ; émettre `Metrics.observe(...)`. |
| **Journalisation**     | Structurée — `Logger.info(f"...")` avec l'identifiant de requête. |
| **Authentification**   | Middleware — vérifier avant le routage.          |
| **Limitation de débit**| `RateLimiter` dans [cookbook/resilience](/fr/docs/cookbook/resilience). |

## Voir aussi {#see-also}

- **[`stdlib/net`](/fr/docs/stdlib/net)** — `Request`, `Response`,
  `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Pépinière (`Nursery`)](/fr/docs/cookbook/nursery)** — arrêt structuré.
- **[Résilience](/fr/docs/cookbook/resilience)** — nouvelle tentative, coupe-circuit,
  limiteur de débit.
- **[TCP](/fr/docs/cookbook/tcp)** — la couche socket sous-jacente.
- **[Littéraux étiquetés](/fr/docs/language/tagged-literals)** — `json#`,
  `url#`, `d#`.
- **[Client HTTP](/fr/docs/cookbook/http-client)** — la contrepartie.
- **[tutorials/http-service](/fr/docs/tutorials/http-service)** —
  construction étape par étape d'un service réel.
