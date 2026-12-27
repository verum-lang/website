---
title: "HTTP-клієнт"
description: "Виконання типізованих GET/POST-запитів із Http1Client, TLS, заголовками та повторними спробами."
locale: "uk"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/uk/docs/cookbook/http-client"
---

# HTTP-клієнт {#http-client}

:::info{title="Постачуваний клієнт HTTP/1.1 і замінна точка стику HttpClient"}
`core.net.http` визначає словник HTTP — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`,
`ClientConfig`, `HttpPoolConfig`, `HttpError` — і клієнтський протокол:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (переекспортований як
`core.net.Http1Client`) реалізує `HttpClient` чистим Verum поверх
`TcpStream` (`http://`) і чистої реалізації TLS 1.3 на Verum через `TlsStream`
(`https://`), підтримуючи `Content-Length`, декодування chunked-передавання,
проміжні відповіді 1xx, тайм-аути й налаштовувані перенаправлення (з видаленням
заголовків `Authorization`, `X-Vault-Token` та `Cookie` між різними джерелами).

`Http1Client` наразі надсилає `Connection: close` для кожного запиту (повторного
використання з'єднань між запитами ще немає). Для впровадження залежностей і
офлайн-тестів ви також можете оголосити прикладний контекст `context Http`,
підкріплений `Http1Client` у продакшні та імітацією в тестах. HTTP/2
(`core.net.http2`) і HTTP/3 (`core.net.http3` / `core.net.h3`) — це
окремі рівні мережевих протоколів.
:::

### Простий GET {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // синхронно: тіло вже буферизоване
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Щоб перевірити створення клієнта та запиту локально без відкриття мережевого сокета:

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

`core.net.http.HttpError` описує **транспортні** збої
(`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`,
`InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`,
`BodyTooLarge`). Коди статусу HTTP, як-от `401` або `429`, є валідними
HTTP-обмінами, тому викликачі, які розгалужуються за кодами статусу, обгортають
`HttpError` у прикладний тип помилки:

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
            // `Headers.get` повертає перше значення як `Maybe<&Text>`;
            // `get_all` повертає всі входження.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Конфігурація клієнта {#client-configuration}

Налаштовуйте тайм-аути, ліміти перенаправлень, типові заголовки та заголовок
`User-Agent` за допомогою `core.net.http.ClientConfig` і передавайте його до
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

`HttpPoolConfig` переноситься у `ClientConfig` для користувацьких транспортів `HttpClient`,
що реалізують пулінг; сам `Http1Client` наразі надсилає
`Connection: close` для кожного запиту.

### TLS-клієнт {#tls-client}

Налаштовуйте кореневі сертифікати, мінімальну версію TLS і протоколи ALPN
за допомогою `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`.
Прикріплюйте `TlsConfig` безпосередньо до `Http1Client` через
`.with_tls_config(tls)` або обгортайте `TcpStream` вручну за допомогою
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

### Повторні спроби з експоненційною затримкою {#retries-with-exponential-backoff}

Для тимчасових збоїв асинхронного HTTP повторюйте спроби з обмеженою експоненційною затримкою
за допомогою `core.async.timer.sleep_ms`:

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

Для синхронних циклів повторних спроб, що повертають `Result<T, Text>`,
`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))`
надає вбудований помічник експоненційної затримки з цілочисельним
`backoff_factor`.

### Завантаження {#download}

:::caution{title="Завантаження буферизуються"}
`Response` буферизує повне тіло відповіді в пам'яті. Використовуйте `resp.body_bytes()`,
щоб позичити `&[Byte]`, `resp.body_text()`, щоб декодувати як `Text`, або
`resp.into_body()`, щоб отримати володіння `List<Byte>`. Читайте
`resp.headers()` до виклику `into_body()`. `Http1Client` встановлює
обмеження тіла відповіді в 32 МіБ і повертає `HttpError.BodyTooLarge` у разі перевищення цього
ліміту.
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
    // `core.io.file.write_bytes` — вільна функція, що приймає `&Text`.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Тестування — підстановка імітації {#testing-inject-a-mock}

Оскільки `HttpClient` є протоколом, будь-який узагальнений викликач (або прикладний
`context`) може приймати в тестах імітаційну реалізацію в пам'яті без
відкриття сокета:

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

### Див. також {#see-also}

- **[`stdlib/net`](/uk/docs/stdlib/net)** — `Http1Client`, `Request`,
  `Response`, `ClientConfig` і конфігурація TLS.
- **[`stdlib/http2`](/uk/docs/stdlib/http2)** — фреймінг HTTP/2 та HPACK.
- **[Відмовостійкість](/uk/docs/cookbook/resilience)** — повторні спроби, запобіжники (circuit breakers), тайм-аути.
- **[HTTP-сервер](/uk/docs/cookbook/http-server)** — серверна сторона.
