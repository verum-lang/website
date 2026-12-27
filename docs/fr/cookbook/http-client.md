---
title: "Client HTTP"
description: "Effectuer des requêtes GET/POST typées avec Http1Client, TLS, en-têtes et nouvelles tentatives."
locale: "fr"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/fr/docs/cookbook/http-client"
---

# Client HTTP {#http-client}

:::info{title="Client HTTP/1.1 livré et interface HttpClient interchangeable"}
`core.net.http` définit le vocabulaire HTTP — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`,
`ClientConfig`, `HttpPoolConfig`, `HttpError` — ainsi que le protocole client :

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (réexporté en tant que
`core.net.Http1Client`) implémente `HttpClient` en pur Verum au-dessus de
`TcpStream` (`http://`) et de TLS 1.3 en pur Verum via `TlsStream`
(`https://`), avec prise en charge de `Content-Length`, du décodage de
transfert par morceaux (*chunked*), des réponses intermédiaires 1xx, des délais
d'expiration et des redirections configurables (en retirant les en-têtes
`Authorization`, `X-Vault-Token` et `Cookie` entre origines différentes).

`Http1Client` envoie actuellement `Connection: close` par requête (aucune
réutilisation de connexion entre requêtes pour l'instant). Pour l'injection de
dépendances et les tests hors ligne, vous pouvez également déclarer un
`context Http` applicatif adossé à `Http1Client` en production et à un
simulateur dans les tests. HTTP/2 (`core.net.http2`) et HTTP/3
(`core.net.http3` / `core.net.h3`) sont des couches protocolaires sur le fil
distinctes.
:::

### GET simple {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // synchrone : le corps est déjà mis en mémoire tampon
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Pour vérifier localement la construction du client et de la requête sans ouvrir de socket réseau :

```verum
mount core.net.{Http1Client, Method, Request};

fn main() {
    let _client = Http1Client.new();
    let req = Request.get("https://example.com/");
    assert(req.method is Method.Get);
    print("http1 request ok");
}
```

### POST JSON {#post-json}

`core.net.http.HttpError` décrit les échecs de **transport**
(`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`,
`InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`,
`BodyTooLarge`). Les codes de statut HTTP tels que `401` ou `429` constituent
des échanges HTTP valides, si bien que les appelants qui branchent selon le
code de statut enveloppent `HttpError` dans un type d'erreur applicatif :

```verum
mount core.base.env;
mount core.encoding.json;
mount core.encoding.json.JsonValue;
mount core.net.{Http1Client, HttpClient, HttpError, Request};

type ApiError is
    | MissingToken
    | Transport(HttpError)
    | Unauthorized
    | RateLimited { retry_after_secs: Int }
    | Status(Int)
    | BadPayload(Text);

async fn create_user(
    client: &Http1Client,
    name: &Text,
    email: &Text,
) -> Result<JsonValue, ApiError> {
    let token = env.var(&"API_TOKEN").map_err(|_| ApiError.MissingToken)?;
    let auth = f"Bearer {token}";
    let payload = f"{\"name\": \"{name}\", \"email\": \"{email}\"}";

    let req = Request.post("https://api.example.com/users")
        .header(&"Authorization", &auth)
        .body_json(payload);

    let resp = client.send(req)
        .await
        .map_err(|e| ApiError.Transport(e))?;

    match resp.status_code().code() {
        200..=299 => {
            let text = resp.body_text();
            json.parse(&text).map_err(|e| ApiError.BadPayload(f"{e}"))
        }
        401 => Result.Err(ApiError.Unauthorized),
        429 => {
            // `Headers.get` renvoie la première valeur sous forme de `Maybe<&Text>` ;
            // `get_all` renvoie toutes les occurrences.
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

Configurez les délais d'expiration, les limites de redirections, les en-têtes
par défaut et l'en-tête `User-Agent` avec `core.net.http.ClientConfig`, puis
transmettez-le à `Http1Client.with_config` :

```verum
mount core.net.{ClientConfig, Http1Client, HttpPoolConfig};

fn build_client() -> Http1Client {
    let pool = HttpPoolConfig.new()
        .with_max_idle(32)
        .with_max_per_host(8)
        .with_idle_timeout_ms(60_000);

    let config = ClientConfig.new()
        .with_timeout_ms(10_000)
        .with_connect_timeout_ms(5_000)
        .with_max_redirects(3)
        .with_follow_redirects(true)
        .with_user_agent("my-tool/1.0")
        .with_default_header(&"Accept", &"application/json")
        .with_pool(pool);

    Http1Client.with_config(config)
}
```

`HttpPoolConfig` est porté par `ClientConfig` pour les transports `HttpClient`
personnalisés qui implémentent un pool de connexions ; `Http1Client` lui-même
envoie actuellement `Connection: close` par requête.

### Client TLS {#tls-client}

Personnalisez les certificats racines, la version minimale de TLS et les
protocoles ALPN avec
`core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`. Attachez la
`TlsConfig` directement à `Http1Client` via `.with_tls_config(tls)`, ou
enveloppez manuellement un `TcpStream` avec `TlsConnector.from_config(tls)` :

```verum
mount core.net.Http1Client;
mount core.net.tls.{SystemCerts, TlsConfig, TlsConnector, TlsVersion};

fn build_tls_client() -> (Http1Client, TlsConnector) {
    let tls = TlsConfig.client()
        .with_root_certs(SystemCerts.load())
        .with_min_version(TlsVersion.Tls12)
        .with_alpn(["http/1.1"]);

    let client = Http1Client.new().with_tls_config(tls.clone());
    let connector = TlsConnector.from_config(tls);
    (client, connector)
}
```

### Nouvelles tentatives avec backoff exponentiel {#retries-with-exponential-backoff}

Pour les échecs HTTP asynchrones transitoires, réessayez avec un délai
exponentiel borné à l'aide de `core.async.timer.sleep_ms` :

```verum
mount core.async.timer.sleep_ms;
mount core.net.{Http1Client, HttpError};

async fn robust_get(client: &Http1Client, url: Text) -> Result<Text, HttpError> {
    let max_attempts = 5;
    let mut delay_ms = 200;
    let max_delay_ms = 5_000;
    let mut attempt = 0;

    loop {
        match client.get(url.clone()).await {
            Result.Ok(resp) => return Result.Ok(resp.body_text()),
            Result.Err(err) => {
                attempt += 1;
                if attempt >= max_attempts {
                    return Result.Err(err);
                }
                sleep_ms(delay_ms).await;
                delay_ms = (delay_ms * 2).min(max_delay_ms);
            }
        }
    }
}
```

Pour les boucles de nouvelles tentatives synchrones renvoyant `Result<T, Text>`,
`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))`
fournit un assistant intégré à backoff exponentiel doté d'un `backoff_factor`
entier.

### Téléchargement {#download}

:::caution{title="Les téléchargements sont mis en mémoire tampon"}
`Response` met l'intégralité du corps en mémoire tampon. Utilisez
`resp.body_bytes()` pour emprunter `&[Byte]`, `resp.body_text()` pour le
décoder en `Text`, ou `resp.into_body()` pour prendre possession de la
`List<Byte>`. Lisez `resp.headers()` avant d'appeler `into_body()`.
`Http1Client` applique un plafond de 32 Mio à la taille du corps de réponse et
renvoie `HttpError.BodyTooLarge` au-delà de cette limite.
:::

```verum
mount core.io.file;
mount core.io.path.Path;
mount core.net.Http1Client;

async fn download(client: &Http1Client, url: Text, dst: &Path) -> Result<(), Text> {
    let resp = client.get(url).await.map_err(|e| f"{e}")?;
    if !resp.is_success() {
        return Result.Err(f"HTTP {resp.status_code().code()}");
    }
    // `core.io.file.write_bytes` est une fonction libre prenant `&Text`.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Tests — injecter un simulateur (`mock`) {#testing-inject-a-mock}

Comme `HttpClient` est un protocole, tout appelant générique (ou `context`
applicatif) peut accepter une implémentation simulée en mémoire dans les tests
sans ouvrir le moindre socket :

```verum
mount core.net.{HttpClient, HttpError, Request, Response};
mount core.net.weft.response_ext.resp_text;

type MockHttp is {
    responses: Map<Text, Response>,
};

implement HttpClient for MockHttp {
    async fn send(&self, request: Request) -> Result<Response, HttpError> {
        let (_method, url, _ver, _headers, _body) = request.into_parts();
        match self.responses.get(url.clone()) {
            Maybe.Some(resp) => Result.Ok(resp.clone()),
            Maybe.None => Result.Err(HttpError.InvalidResponse(f"unmocked URL: {url}")),
        }
    }
}

async fn fetch_text<C: HttpClient>(client: &C, url: Text) -> Result<Text, HttpError> {
    let resp = client.send(Request.get(url)).await?;
    Result.Ok(resp.body_text())
}

@test
async fn uses_mock_response() {
    let mut responses: Map<Text, Response> = Map.new();
    responses.insert("https://example.test/a", resp_text("A"));
    let mock = MockHttp { responses: responses };

    let body = fetch_text(&mock, "https://example.test/a").await.unwrap();
    assert_eq(body, "A");
}
```

### Voir aussi {#see-also}

- **[`stdlib/net`](/fr/docs/stdlib/net)** — `Http1Client`, `Request`,
  `Response`, `ClientConfig` et configuration TLS.
- **[`stdlib/http2`](/fr/docs/stdlib/http2)** — tramage HTTP/2 et HPACK.
- **[Résilience](/fr/docs/cookbook/resilience)** — nouvelles tentatives,
  coupe-circuits, délais d'expiration.
- **[Serveur HTTP](/fr/docs/cookbook/http-server)** — le versant serveur.
