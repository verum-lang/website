---
title: "Client HTTP"
description: "Effectuer des requêtes GET/POST typées avec TLS, en-têtes et nouvelles tentatives."
locale: "fr"
canonicalId: "cookbook/http-client"
canonicalSha256: "19711976a65f2270"
slug: "/fr/docs/cookbook/http-client"
---

# Client HTTP {#http-client}

:::info{title="`Http` est votre contexte, pas celui de la bibliothèque"}
`core.net.http` vous fournit le vocabulaire — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `HttpUrl`, `Cookie` — et le point d'articulation :

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

Ce module ne livre **aucun transport**, et rien dans l'arborescence n'implémente ce
protocole. Ainsi, `Http` ci-dessous est un contexte que vous déclarez et fournissez avec `provide`, comme
le fait chaque exemple sur ce site :

```verum
mount core.net.http.{Request, Response, HttpError};

context Http {
    async fn get(url: &Text) -> Result<Response, HttpError>;
    async fn post(url: &Text) -> RequestBuilder;
}
```

C'est précisément l'intérêt de cette interface plutôt qu'une lacune : le transport est
interchangeable, et un test en fournit un enregistré sans toucher au moindre socket.
:::

### GET simple {#simple-get}

```verum
async fn fetch(url: &Text) -> Result<Text, HttpError>
    using [Http]
{
    let resp = Http.get(url).await?;
    Result.Ok(resp.body_text())      // synchrone : le corps est déjà là
}

async fn main() using [Http] {
    let body = fetch(&"https://example.com/").await.unwrap();
    println(&body);
}
```

### POST JSON {#post-json}

```verum
// `core.net.http.HttpError` décrit les échecs de TRANSPORT —
// ConnectionFailed / DnsError / Timeout / InvalidUrl / InvalidResponse /
// IoFailure / TlsError / TooManyRedirects / BodyTooLarge. Il ne comporte aucune
// variante pour un STATUT HTTP, car un 401 est un échange réussi.
// Un appelant qui veut réagir aux codes de statut déclare donc sa propre
// erreur et conserve celle du transport à l'intérieur.
type ApiError is
    | Transport(HttpError)
    | Unauthorized
    | RateLimited { retry_after_secs: Int }
    | Status(Int)
    | BadPayload(Text);

async fn create_user(name: &Text, email: &Text) -> Result<User, ApiError>
    using [Http]
{
    let body = json#"""{"name": "${name}", "email": "${email}"}""";
    let resp = Http.post(&"https://api.example.com/users")
        .header(&"Content-Type", &"application/json")
        .header(&"Authorization", &f"Bearer {env.var(&\"API_TOKEN\")?}")
        .body(body.to_bytes())
        .send().await
        .map_err(|e| ApiError.Transport(e))?;

    match resp.status_code().code() {
        200..=299 => {
            let text = resp.body_text();
            json.parse<User>(&text).map_err(|e| ApiError.BadPayload(f"{e}"))
        }
        401 => Result.Err(ApiError.Unauthorized),
        429 => {
            // `Headers.get` renvoie déjà la PREMIÈRE valeur sous forme de
            // `Maybe<&Text>` ; `get_all` est celle qui renvoie chaque
            // occurrence. Il n'existe pas de `get_first`.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Configuration du client {#client-configuration}

Il n'existe pas de `HttpClient.builder()`. `HttpClient` est le protocole cité
en haut de cette page — une seule méthode `send` et rien d'autre — donc les
délais d'expiration, limites de redirections, l'agent utilisateur et le pool de connexions sont des réglages
de **votre** transport, pas d'un constructeur fourni par la bibliothèque. Donnez à votre
implémentation l'enregistrement de configuration dont elle a besoin et fournissez-le avec `provide` :

```verum
mount core.net.http.{Request, Response, HttpError};

type ClientConfig is {
    timeout_ms: Int,
    max_redirects: Int,
    user_agent: Text,
    max_connections: Int,
};

type MyClient is { config: ClientConfig };

implement HttpClient for MyClient {
    async fn send(&self, request: Request) -> Result<Response, HttpError> {
        // votre transport, respectant self.config
    }
}

let client = MyClient {
    config: ClientConfig {
        timeout_ms: 10_000,
        max_redirects: 3,
        user_agent: "my-tool/1.0",
        max_connections: 16,
    },
};

provide Http = client in {
    do_work().await
}
```

### Client TLS {#tls-client}

```verum
let tls = TlsConfig.client()
    .with_root_certs(SystemCerts.load())
    .with_min_version(TlsVersion.Tls12)
    .with_alpn(&[&"h2", &"http/1.1"]);

// La partie TLS est réelle et livrée ; le client qui la consomme est
// le vôtre. `TlsConnector.from_config(tls)` est ce avec quoi un transport
// enveloppe un `TcpStream`.
let connector = TlsConnector.from_config(tls);
```

### Nouvelles tentatives avec backoff exponentiel {#retries-with-exponential-backoff}

```verum
async fn robust_get(url: &Text) -> Result<Text, HttpError>
    using [Http]
{
    execute_with_retry_config(|| fetch_once(url),
        RetryConfig {
            max_attempts: 5,
            initial_backoff_ms: 200,
            max_backoff_ms: 5_000,
            backoff_factor: 2.0,
            jitter: true,
        }).await
}

async fn fetch_once(url: &Text) -> Result<Text, HttpError> using [Http] {
    Http.get(url).await?.body_text()
}
```

### Téléchargement {#download}

:::caution{title="Les téléchargements sont mis en mémoire tampon"}

Le corps complet de la réponse est déjà en mémoire. Utilisez `resp.body_bytes()`
pour emprunter ses octets, `resp.body_text()` pour les décoder en texte, ou
`resp.into_body()` pour consommer la réponse et récupérer sa `List<Byte>`.
Si vous avez besoin des en-têtes, empruntez-les avec `resp.headers()` avant de
consommer la réponse. Bornez la taille des téléchargements côté serveur.

:::

```verum
async fn download(url: &Text, dst: &Path) -> Result<(), Error>
    using [Http, IO]
{
    let resp = Http.get(url).await?;
    if !resp.is_success() {
        return Result.Err(Error.new(&f"HTTP {resp.status_code().code()}"));
    }
    // Tout le corps, déjà reçu. `write_bytes` est une fonction LIBRE
    // dans `core.io.file` prenant un chemin en `&Text`, pas une
    // méthode sur `File`.
    file.write_bytes(&dst.to_text(), resp.body_bytes())?;
    Result.Ok(())
}
```

### Tests — injecter un simulateur (`mock`) {#testing-inject-a-mock}

```verum
type MockHttp is { responses: Map<Text, Response> };

implement Http for MockHttp { ... }

@test
async fn uses_cached_response() {
    let mock = MockHttp {
        responses: Map.from([
            ("https://a", resp_text("A"))   // core.net.weft.response_ext
        ]),
    };
    provide Http = mock;
    assert_eq(fetch(&"https://a").await.unwrap(), "A".to_string());
}
```

### Voir aussi {#see-also}

- **[net → HTTP](/fr/docs/stdlib/http2)** — API complète de `Request`/`Response`.
- **[Résilience](/fr/docs/cookbook/resilience)** — nouvelles tentatives, coupe-circuits, délais d'expiration.
- **[Serveur HTTP](/fr/docs/cookbook/http-server)** — l'autre versant.
