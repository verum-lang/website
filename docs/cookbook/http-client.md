---
title: HTTP client
description: Make typed GET/POST requests with Http1Client, TLS, headers, and retries.
---

# HTTP client

:::info{title="Shipped HTTP/1.1 client and swappable HttpClient seam"}
`core.net.http` defines the HTTP vocabulary — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`,
`ClientConfig`, `HttpPoolConfig`, `HttpError` — and the client protocol:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (re-exported as
`core.net.Http1Client`) implements `HttpClient` in pure Verum over
`TcpStream` (`http://`) and pure-Verum TLS 1.3 via `TlsStream`
(`https://`), supporting `Content-Length`, chunked transfer decoding,
1xx interim responses, timeouts, and configurable redirects (stripping
`Authorization`, `X-Vault-Token`, and `Cookie` headers across origins).

`Http1Client` currently sends `Connection: close` per request (no
cross-request connection reuse yet). For dependency injection and
offline tests, you can also declare an application `context Http` backed
by `Http1Client` in production and a mock in tests. HTTP/2
(`core.net.http2`) and HTTP/3 (`core.net.http3` / `core.net.h3`) are
separate wire-protocol layers.
:::

### Simple GET

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // synchronous: body is already buffered
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

To verify client and request construction locally without opening a network socket:

```verum
mount core.net.{Http1Client, Method, Request};

fn main() {
    let _client = Http1Client.new();
    let req = Request.get("https://example.com/");
    assert(req.method is Method.Get);
    print("http1 request ok");
}
```

### POST JSON

`core.net.http.HttpError` describes **transport** failures
(`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`,
`InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`,
`BodyTooLarge`). HTTP status codes such as `401` or `429` are valid HTTP
exchanges, so callers that branch on status codes wrap `HttpError` in an
application error type:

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
            // `Headers.get` returns the first value as `Maybe<&Text>`;
            // `get_all` returns every occurrence.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Client configuration

Configure timeouts, redirect limits, default headers, and the
`User-Agent` header with `core.net.http.ClientConfig` and pass it to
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

`HttpPoolConfig` is carried on `ClientConfig` for custom `HttpClient`
transports that implement pooling; `Http1Client` itself currently sends
`Connection: close` per request.

### TLS client

Customize root certificates, minimum TLS version, and ALPN protocols
with `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`.
Attach the `TlsConfig` directly to `Http1Client` via
`.with_tls_config(tls)`, or wrap a `TcpStream` manually with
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

### Retries with exponential backoff

For transient async HTTP failures, retry with bounded exponential delay
using `core.async.timer.sleep_ms`:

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

For synchronous retry loops returning `Result<T, Text>`,
`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))`
provides a built-in exponential-backoff helper with integer
`backoff_factor`.

### Download

:::caution{title="Downloads are buffered"}
`Response` buffers the complete body in memory. Use `resp.body_bytes()`
to borrow `&[Byte]`, `resp.body_text()` to decode as `Text`, or
`resp.into_body()` to take ownership of the `List<Byte>`. Read
`resp.headers()` before calling `into_body()`. `Http1Client` enforces a
32 MiB response body cap and returns `HttpError.BodyTooLarge` above that
limit.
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
    // `core.io.file.write_bytes` is a free function taking `&Text`.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Testing — inject a mock

Because `HttpClient` is a protocol, any generic caller (or application
`context`) can accept an in-memory mock implementation in tests without
opening a socket:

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

### See also

- **[`stdlib/net`](/docs/stdlib/net)** — `Http1Client`, `Request`,
  `Response`, `ClientConfig`, and TLS configuration.
- **[`stdlib/http2`](/docs/stdlib/http2)** — HTTP/2 framing and HPACK.
- **[Resilience](/docs/cookbook/resilience)** — retries, circuit breakers, timeouts.
- **[HTTP server](/docs/cookbook/http-server)** — the server side.
