---
title: HTTP-клієнт
description: Виконання типізованих GET/POST-запитів із TLS, заголовками та повторними спробами.
locale: "uk"
canonicalId: "cookbook/http-client"
canonicalSha256: "19711976a65f2270"
slug: "/uk/docs/cookbook/http-client"
---

# HTTP-клієнт {#http-client}

:::info{title="`Http` — це ваш контекст, а не бібліотеки"}
`core.net.http` надає вам словник — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `HttpUrl`, `Cookie` — і точку стику (seam):

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

Він постачається **без транспорту**, і ніщо в дереві вихідного коду не реалізує цей
протокол. Тож `Http` нижче — це контекст, який ви оголошуєте і передаєте через `provide`, так
само, як його використовує кожен приклад на цьому сайті:

```verum
mount core.net.http.{Request, Response, HttpError};

context Http {
    async fn get(url: &Text) -> Result<Response, HttpError>;
    async fn post(url: &Text) -> RequestBuilder;
}
```

Саме в цьому полягає сенс точки стику, а не її прогалина: транспорт
можна підмінити, і тест надає записаний транспорт без звернення до сокета.
:::

### Простий GET {#simple-get}

```verum
async fn fetch(url: &Text) -> Result<Text, HttpError>
    using [Http]
{
    let resp = Http.get(url).await?;
    Result.Ok(resp.body_text())      // синхронно: тіло вже тут
}

async fn main() using [Http] {
    let body = fetch(&"https://example.com/").await.unwrap();
    println(&body);
}
```

### POST JSON {#post-json}

```verum
// `core.net.http.HttpError` описує ТРАНСПОРТНІ збої —
// ConnectionFailed / DnsError / Timeout / InvalidUrl / InvalidResponse /
// IoFailure / TlsError / TooManyRedirects / BodyTooLarge. Він не містить
// варіанта для HTTP-СТАТУСУ, оскільки 401 — це успішний обмін.
// Тож викликач, який хоче реагувати на коди статусу, оголошує власну
// помилку і зберігає транспортну всередині неї.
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
            // `Headers.get` уже повертає ПЕРШЕ значення як
            // `Maybe<&Text>`; `get_all` повертає всі
            // входження. Методу `get_first` немає.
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

`HttpClient.builder()` не існує. `HttpClient` — це протокол, наведений
угорі цієї сторінки — один метод `send` і нічого більше — тому
тайм-аути, обмеження перенаправлень, user-agent і пул з'єднань є параметрами
**вашого** транспорту, а не конструктора, який надає бібліотека. Передайте вашій
реалізації будь-який запис конфігурації, який їй потрібен, і надайте його через `provide`:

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
        // ваш транспорт, що враховує self.config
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

### TLS-клієнт {#tls-client}

```verum
let tls = TlsConfig.client()
    .with_root_certs(SystemCerts.load())
    .with_min_version(TlsVersion.Tls12)
    .with_alpn(&[&"h2", &"http/1.1"]);

// Сторона TLS реальна й уже постачається; клієнт, який її споживає —
// ваш. `TlsConnector.from_config(tls)` — це те, чим транспорт обгортає
// `TcpStream`.
let connector = TlsConnector.from_config(tls);
```

### Повторні спроби з експоненційною затримкою {#retries-with-exponential-backoff}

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

### Завантаження {#download}

:::caution{title="Завантаження буферизуються"}

Повне тіло відповіді вже перебуває в пам'яті. Використовуйте `resp.body_bytes()`,
щоб позичити його байти, `resp.body_text()`, щоб декодувати їх як текст, або
`resp.into_body()`, щоб спожити відповідь і забрати її `List<Byte>`.
Якщо вам потрібні заголовки, позичте їх через `resp.headers()` до
споживання відповіді. Обмежуйте розмір завантаження на сервері.

:::

```verum
async fn download(url: &Text, dst: &Path) -> Result<(), Error>
    using [Http, IO]
{
    let resp = Http.get(url).await?;
    if !resp.is_success() {
        return Result.Err(Error.new(&f"HTTP {resp.status_code().code()}"));
    }
    // Усе тіло вже отримане. `write_bytes` — це ВІЛЬНА
    // функція в `core.io.file`, яка приймає шлях як `&Text`, а не
    // метод на `File`.
    file.write_bytes(&dst.to_text(), resp.body_bytes())?;
    Result.Ok(())
}
```

### Тестування — підстановка імітації {#testing-inject-a-mock}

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

### Див. також {#see-also}

- **[net → HTTP](/uk/docs/stdlib/http2)** — повний API `Request`/`Response`.
- **[Відмовостійкість](/uk/docs/cookbook/resilience)** — повторні спроби, запобіжники (circuit breakers), тайм-аути.
- **[HTTP-сервер](/uk/docs/cookbook/http-server)** — інша сторона взаємодії.
