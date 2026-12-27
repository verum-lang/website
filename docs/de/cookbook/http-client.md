---
title: HTTP-Client
description: Typisierte GET/POST-Anfragen mit Http1Client, TLS, Headern und Wiederholungsversuchen ausführen.
locale: "de"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/de/docs/cookbook/http-client"
---

# HTTP-Client {#http-client}

:::info{title="Mitgelieferter HTTP/1.1-Client und austauschbare HttpClient-Nahtstelle"}
`core.net.http` definiert das HTTP-Vokabular — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`,
`ClientConfig`, `HttpPoolConfig`, `HttpError` — sowie das Client-Protokoll:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (re-exportiert als
`core.net.Http1Client`) implementiert `HttpClient` in reinem Verum über
`TcpStream` (`http://`) und TLS 1.3 in reinem Verum über `TlsStream`
(`https://`), mit Unterstützung für `Content-Length`, Dekodierung von
Chunked-Transfer-Encoding, 1xx-Zwischenantworten, Timeouts und
konfigurierbare Weiterleitungen (wobei die Header `Authorization`,
`X-Vault-Token` und `Cookie` über Origin-Grenzen hinweg entfernt werden).

`Http1Client` sendet derzeit pro Anfrage `Connection: close` (noch keine
anfrageübergreifende Verbindungswiederverwendung). Für Dependency Injection
und Offline-Tests können Sie zudem einen Anwendungs-`context Http`
deklarieren, der in der Produktion durch `Http1Client` und in Tests durch
einen Mock hinterlegt wird. HTTP/2 (`core.net.http2`) und HTTP/3
(`core.net.http3` / `core.net.h3`) sind separate Wire-Protokollschichten.
:::

### Einfaches GET {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // synchron: der Body ist bereits gepuffert
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Um die Client- und Request-Erstellung lokal zu überprüfen, ohne einen Netzwerk-Socket zu öffnen:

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

`core.net.http.HttpError` beschreibt **Transportfehler**
(`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`,
`InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`,
`BodyTooLarge`). HTTP-Statuscodes wie `401` oder `429` sind gültige
HTTP-Austausche, weshalb Aufrufer, die nach Statuscodes verzweigen,
`HttpError` in einen anwendungsspezifischen Fehlertyp einbetten:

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
            // `Headers.get` liefert den ersten Wert als `Maybe<&Text>`;
            // `get_all` gibt jedes Vorkommen zurück.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Client-Konfiguration {#client-configuration}

Konfigurieren Sie Timeouts, Weiterleitungslimits, Standard-Header und den
`User-Agent`-Header mit `core.net.http.ClientConfig` und übergeben Sie
das Objekt an `Http1Client.with_config`:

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

`HttpPoolConfig` wird auf `ClientConfig` für eigene `HttpClient`-Transporte
mitgeführt, die Connection-Pooling implementieren; `Http1Client` selbst
sendet derzeit `Connection: close` pro Anfrage.

### TLS-Client {#tls-client}

Passen Sie Stammzertifikate, die minimale TLS-Version und ALPN-Protokolle
mit `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}` an.
Hängen Sie die `TlsConfig` über `.with_tls_config(tls)` direkt an
`Http1Client` an oder umschließen Sie einen `TcpStream` manuell mit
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

### Wiederholungsversuche mit exponentiellem Backoff {#retries-with-exponential-backoff}

Bei vorübergehenden asynchronen HTTP-Fehlern wiederholen Sie die Anfrage
mit begrenzter exponentieller Verzögerung über `core.async.timer.sleep_ms`:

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

Für synchrone Wiederholungsschleifen mit dem Rückgabetyp `Result<T, Text>`
bietet `core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))`
eine eingebaute Hilfsfunktion für exponentielles Backoff mit ganzzahligem
`backoff_factor`.

### Download {#download}

:::caution{title="Downloads werden gepuffert"}
`Response` puffert den vollständigen Body im Speicher. Verwenden Sie
`resp.body_bytes()`, um `&[Byte]` auszuleihen, `resp.body_text()`, um als
`Text` zu dekodieren, oder `resp.into_body()`, um die Eigentümerschaft an
der `List<Byte>` zu übernehmen. Lesen Sie `resp.headers()`, bevor Sie
`into_body()` aufrufen. `Http1Client` erzwingt eine Obergrenze von 32 MiB
für Antwort-Bodys und gibt oberhalb dieses Limits `HttpError.BodyTooLarge`
zurück.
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
    // `core.io.file.write_bytes` ist eine freie Funktion, die `&Text` erwartet.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Testen — einen Mock injizieren {#testing-inject-a-mock}

Da `HttpClient` ein Protokoll ist, kann jeder generische Aufrufer (oder
Anwendungs-`context`) in Tests eine In-Memory-Mock-Implementierung
annehmen, ohne einen Socket zu öffnen:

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

### Siehe auch {#see-also}

- **[`stdlib/net`](/de/docs/stdlib/net)** — `Http1Client`, `Request`,
  `Response`, `ClientConfig` und TLS-Konfiguration.
- **[`stdlib/http2`](/de/docs/stdlib/http2)** — HTTP/2-Framing und HPACK.
- **[Resilienz](/de/docs/cookbook/resilience)** — Wiederholungsversuche,
  Circuit Breaker, Timeouts.
- **[HTTP-Server](/de/docs/cookbook/http-server)** — die Serverseite.
