---
title: Klient HTTP
description: Wykonywanie typowanych żądań GET/POST za pomocą Http1Client, TLS, nagłówków i ponownych prób.
locale: "pl"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/pl/docs/cookbook/http-client"
---

# Klient HTTP {#http-client}

:::info{title="Dostarczany klient HTTP/1.1 i wymienny interfejs HttpClient"}
`core.net.http` definiuje słownictwo HTTP — `Request`, `Response`, `Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`, `ClientConfig`, `HttpPoolConfig`, `HttpError` — oraz protokół klienta:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (re-eksportowany jako `core.net.Http1Client`) implementuje `HttpClient` w czystym Verum na bazie `TcpStream` (`http://`) oraz TLS 1.3 w czystym Verum przez `TlsStream` (`https://`), obsługując `Content-Length`, dekodowanie transferu porcjowanego (chunked), odpowiedzi tymczasowe 1xx, limity czasu oraz konfigurowalne przekierowania (usuwając nagłówki `Authorization`, `X-Vault-Token` i `Cookie` przy przekierowaniu między źródłami).

`Http1Client` wysyła obecnie `Connection: close` w każdym żądaniu (nie ma jeszcze ponownego użycia połączeń między żądaniami). Do wstrzykiwania zależności i testów offline możesz także zadeklarować aplikacyjny `context Http`, obsługiwany w produkcji przez `Http1Client`, a w testach przez atrapę (mock). HTTP/2 (`core.net.http2`) oraz HTTP/3 (`core.net.http3` / `core.net.h3`) stanowią osobne warstwy protokołu przewodowego.
:::

### Proste żądanie GET {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // synchroniczne: ciało jest już zbuforowane
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Aby lokalnie zweryfikować utworzenie klienta i żądania bez otwierania gniazda sieciowego:

```verum
mount core.net.{Http1Client, Method, Request};

fn main() {
    let _client = Http1Client.new();
    let req = Request.get("https://example.com/");
    assert(req.method is Method.Get);
    print("http1 request ok");
}
```

### Wysyłanie JSON metodą POST {#post-json}

`core.net.http.HttpError` opisuje błędy **transportowe** (`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`, `InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`, `BodyTooLarge`). Kody stanu HTTP, takie jak `401` czy `429`, są poprawnymi wymianami HTTP, dlatego wywołujący rozgałęziający logikę po kodach stanu opakowuje `HttpError` w aplikacyjny typ błędu:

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
            // `Headers.get` zwraca pierwszą wartość jako `Maybe<&Text>`;
            // `get_all` zwraca wszystkie wystąpienia.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Konfiguracja klienta {#client-configuration}

Skonfiguruj limity czasu, limity przekierowań, domyślne nagłówki oraz nagłówek `User-Agent` za pomocą `core.net.http.ClientConfig`, a następnie przekaż obiekt do `Http1Client.with_config`:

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

`HttpPoolConfig` jest przekazywane przez `ClientConfig` dla niestandardowych transportów `HttpClient` implementujących pulowanie połączeń; sam `Http1Client` wysyła obecnie `Connection: close` w każdym żądaniu.

### Klient TLS {#tls-client}

Dostosuj certyfikaty główne, minimalną wersję TLS oraz protokoły ALPN za pomocą `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`. Podepnij `TlsConfig` bezpośrednio do `Http1Client` poprzez `.with_tls_config(tls)` albo opakuj `TcpStream` ręcznie za pomocą `TlsConnector.from_config(tls)`:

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

### Ponowne próby z wykładniczym wycofywaniem {#retries-with-exponential-backoff}

W przypadku przejściowych błędów asynchronicznych HTTP ponawiaj próbę z ograniczonym opóźnieniem wykładniczym za pomocą `core.async.timer.sleep_ms`:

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

Dla synchronicznych pętli ponawiania zwracających `Result<T, Text>` funkcja `core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))` udostępnia wbudowane narzędzie wykładniczego wycofywania z całkowitoliczbowym współczynnikiem `backoff_factor`.

### Pobieranie plików {#download}

:::caution{title="Pobierane treści są buforowane"}
`Response` buforuje całe ciało w pamięci. Użyj `resp.body_bytes()`, aby pożyczyć `&[Byte]`, `resp.body_text()`, aby zdekodować jako `Text`, lub `resp.into_body()`, aby przejąć na własność `List<Byte>`. Odczytaj `resp.headers()` przed wywołaniem `into_body()`. `Http1Client` wymusza limit rozmiaru ciała odpowiedzi równy 32 MiB i powyżej tego limitu zwraca `HttpError.BodyTooLarge`.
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
    // `core.io.file.write_bytes` jest funkcją wolnostojącą przyjmującą `&Text`.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Testowanie — wstrzykiwanie atrapy (mock) {#testing-inject-a-mock}

Ponieważ `HttpClient` jest protokołem, dowolny generyczny wywołujący (lub aplikacyjny `context`) może w testach przyjąć implementację atrapy w pamięci bez otwierania gniazda:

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

### Zobacz też {#see-also}

- **[`stdlib/net`](/pl/docs/stdlib/net)** — `Http1Client`, `Request`, `Response`, `ClientConfig` i konfiguracja TLS.
- **[`stdlib/http2`](/pl/docs/stdlib/http2)** — ramkowanie HTTP/2 i HPACK.
- **[Odporność](/pl/docs/cookbook/resilience)** — ponowne próby, wyłączniki automatyczne (circuit breakers), limity czasu.
- **[Serwer HTTP](/pl/docs/cookbook/http-server)** — strona serwerowa.
