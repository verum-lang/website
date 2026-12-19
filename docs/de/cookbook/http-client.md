---
title: HTTP-Client
description: Typisierte GET/POST-Anfragen mit TLS, Headern und Wiederholungsversuchen ausführen.
locale: "de"
canonicalId: "cookbook/http-client"
canonicalSha256: "19711976a65f2270"
slug: "/de/docs/cookbook/http-client"
---

# HTTP-Client {#http-client}

:::info{title="`Http` ist Ihr Kontext, nicht der der Bibliothek"}
`core.net.http` liefert Ihnen das Vokabular — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `HttpUrl`, `Cookie` — und die Nahtstelle:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

Es wird **kein Transport** mitgeliefert, und nichts im Quellbaum
implementiert dieses Protokoll. `Http` unten ist also ein Kontext, den Sie
selbst deklarieren und mit `provide` bereitstellen, genau so, wie es jedes
Beispiel auf dieser Website tut:

```verum
mount core.net.http.{Request, Response, HttpError};

context Http {
    async fn get(url: &Text) -> Result<Response, HttpError>;
    async fn post(url: &Text) -> RequestBuilder;
}
```

Genau das ist der Sinn dieser Nahtstelle und keine Lücke: Der Transport ist
austauschbar, und ein Test stellt einen aufgezeichneten Transport bereit,
ohne jemals einen Socket anzufassen.
:::

### Einfaches GET {#simple-get}

```verum
async fn fetch(url: &Text) -> Result<Text, HttpError>
    using [Http]
{
    let resp = Http.get(url).await?;
    Result.Ok(resp.body_text())      // synchron: der Body liegt bereits vor
}

async fn main() using [Http] {
    let body = fetch(&"https://example.com/").await.unwrap();
    println(&body);
}
```

### POST JSON {#post-json}

```verum
// `core.net.http.HttpError` beschreibt TRANSPORT-Fehler —
// ConnectionFailed / DnsError / Timeout / InvalidUrl / InvalidResponse /
// IoFailure / TlsError / TooManyRedirects / BodyTooLarge. Es enthält keine
// Variante für einen HTTP-STATUS, da ein 401 ein erfolgreicher Austausch ist.
// Ein Aufrufer, der auf Statuscodes reagieren möchte, deklariert daher
// seinen eigenen Fehler und behält den Transportfehler darin.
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
            // `Headers.get` liefert bereits den ERSTEN Wert als
            // `Maybe<&Text>`; `get_all` gibt jedes Vorkommen zurück.
            // Es gibt kein `get_first`.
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

Es gibt kein `HttpClient.builder()`. `HttpClient` ist das oben auf dieser
Seite zitierte Protokoll — eine einzige `send`-Methode und nichts weiter —,
sodass Timeouts, Weiterleitungslimits, ein User-Agent und ein Connection-Pool
Stellschrauben an **Ihrem** Transport sind und nicht an einem Builder, den die
Bibliothek Ihnen übergibt. Geben Sie Ihrer Implementierung den gewünschten
Konfigurations-Record und stellen Sie sie per `provide` bereit:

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
        // Ihr Transport unter Berücksichtigung von self.config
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

### TLS-Client {#tls-client}

```verum
let tls = TlsConfig.client()
    .with_root_certs(SystemCerts.load())
    .with_min_version(TlsVersion.Tls12)
    .with_alpn(&[&"h2", &"http/1.1"]);

// Die TLS-Seite ist real und wird mitgeliefert; der Client, der sie nutzt,
// stammt von Ihnen. Mit `TlsConnector.from_config(tls)` umschließt ein
// Transport einen `TcpStream`.
let connector = TlsConnector.from_config(tls);
```

### Wiederholungsversuche mit exponentiellem Backoff {#retries-with-exponential-backoff}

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

### Download {#download}

:::caution{title="Downloads werden gepuffert"}

Der vollständige Antwort-Body befindet sich bereits im Speicher. Verwenden Sie
`resp.body_bytes()`, um seine Bytes auszuleihen, `resp.body_text()`, um sie
als Text zu dekodieren, oder `resp.into_body()`, um die Antwort zu
konsumieren und ihre `List<Byte>` zu übernehmen. Wenn Sie die Header
benötigen, leihen Sie sie vor dem Konsumieren der Antwort über `resp.headers()`
aus. Begrenzen Sie die Downloadgröße auf Serverseite.

:::

```verum
async fn download(url: &Text, dst: &Path) -> Result<(), Error>
    using [Http, IO]
{
    let resp = Http.get(url).await?;
    if !resp.is_success() {
        return Result.Err(Error.new(&f"HTTP {resp.status_code().code()}"));
    }
    // Der gesamte Body, bereits empfangen. `write_bytes` ist eine FREIE
    // Funktion in `core.io.file`, die einen Pfad als `&Text` erwartet,
    // keine Methode auf `File`.
    file.write_bytes(&dst.to_text(), resp.body_bytes())?;
    Result.Ok(())
}
```

### Testen — einen Mock injizieren {#testing-inject-a-mock}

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

### Siehe auch {#see-also}

- **[net → HTTP](/de/docs/stdlib/http2)** — vollständige `Request`/`Response`-API.
- **[Resilienz](/de/docs/cookbook/resilience)** — Wiederholungsversuche, Circuit Breaker, Timeouts.
- **[HTTP-Server](/de/docs/cookbook/http-server)** — die Gegenseite.
