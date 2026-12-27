---
title: Client HTTP
description: Effettuare richieste tipizzate GET/POST con Http1Client, TLS, header e tentativi ripetuti.
locale: "it"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/it/docs/cookbook/http-client"
---

# Client HTTP {#http-client}

:::info{title="Client HTTP/1.1 disponibile e interfaccia HttpClient sostituibile"}
`core.net.http` definisce il vocabolario HTTP — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`,
`ClientConfig`, `HttpPoolConfig`, `HttpError` — e il protocollo client:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (riesportato come
`core.net.Http1Client`) implementa `HttpClient` in puro Verum sopra
`TcpStream` (`http://`) e TLS 1.3 in puro Verum tramite `TlsStream`
(`https://`), supportando `Content-Length`, decodifica di trasferimento
chunked, risposte provvisorie 1xx, timeout e reindirizzamenti configurabili
(rimuovendo gli header `Authorization`, `X-Vault-Token` e `Cookie` tra
origini diverse).

`Http1Client` invia attualmente `Connection: close` per ogni richiesta (non c'è
ancora riutilizzo delle connessioni tra richieste). Per la dependency injection e
i test offline, puoi anche dichiarare un `context Http` applicativo sostenuto
da `Http1Client` in produzione e da un mock nei test. HTTP/2
(`core.net.http2`) e HTTP/3 (`core.net.http3` / `core.net.h3`) sono livelli
di protocollo wire separati.
:::

### GET semplice {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // sincrono: il corpo è già bufferizzato
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Per verificare localmente la costruzione del client e della richiesta senza aprire un socket di rete:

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

`core.net.http.HttpError` descrive i fallimenti di **trasporto**
(`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`,
`InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`,
`BodyTooLarge`). Codici di stato HTTP come `401` o `429` sono scambi HTTP
validi, quindi i chiamanti che diramano sui codici di stato incapsulano
`HttpError` in un tipo di errore applicativo:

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
            // `Headers.get` restituisce il primo valore come `Maybe<&Text>`;
            // `get_all` restituisce tutte le occorrenze.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Configurazione del client {#client-configuration}

Configura timeout, limiti di reindirizzamento, header predefiniti e l'header
`User-Agent` con `core.net.http.ClientConfig` e passalo a
`Http1Client.with_config`:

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

`HttpPoolConfig` è trasportato su `ClientConfig` per trasporti `HttpClient`
personalizzati che implementano il pooling; `Http1Client` stesso invia
attualmente `Connection: close` per ogni richiesta.

### Client TLS {#tls-client}

Personalizza i certificati root, la versione TLS minima e i protocolli ALPN
con `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`.
Collega `TlsConfig` direttamente a `Http1Client` tramite
`.with_tls_config(tls)`, oppure avvolgi manualmente un `TcpStream` con
`TlsConnector.from_config(tls)`:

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

### Tentativi ripetuti con backoff esponenziale {#retries-with-exponential-backoff}

Per errori HTTP asincroni transitori, riprova con ritardo esponenziale limitato
usando `core.async.timer.sleep_ms`:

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

Per cicli di tentativi sincroni che restituiscono `Result<T, Text>`,
`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))`
fornisce un helper integrato per il backoff esponenziale con `backoff_factor`
intero.

### Download {#download}

:::caution{title="I download vengono bufferizzati"}
`Response` bufferizza l'intero corpo in memoria. Usa `resp.body_bytes()`
per prendere in prestito `&[Byte]`, `resp.body_text()` per decodificare come
`Text`, oppure `resp.into_body()` per acquisire la proprietà di `List<Byte>`.
Leggi `resp.headers()` prima di chiamare `into_body()`. `Http1Client` impone un
limite di 32 MiB sul corpo della risposta e restituisce `HttpError.BodyTooLarge`
oltre tale soglia.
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
    // `core.io.file.write_bytes` è una funzione libera che accetta `&Text`.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Testing — iniettare un mock {#testing-inject-a-mock}

Poiché `HttpClient` è un protocollo, qualsiasi chiamante generico (o `context`
applicativo) può accettare un'implementazione mock in memoria nei test senza
aprire alcun socket:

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

### Vedi anche {#see-also}

- **[`stdlib/net`](/it/docs/stdlib/net)** — `Http1Client`, `Request`,
  `Response`, `ClientConfig` e configurazione TLS.
- **[`stdlib/http2`](/it/docs/stdlib/http2)** — framing HTTP/2 e HPACK.
- **[Resilienza](/it/docs/cookbook/resilience)** — tentativi ripetuti, circuit breaker, timeout.
- **[Server HTTP](/it/docs/cookbook/http-server)** — il lato server.
