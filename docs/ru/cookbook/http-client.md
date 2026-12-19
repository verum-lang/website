---
title: HTTP-клиент
description: Выполнение типизированных GET/POST-запросов с TLS, заголовками и повторными попытками.
locale: "ru"
canonicalId: "cookbook/http-client"
canonicalSha256: "19711976a65f2270"
slug: "/ru/docs/cookbook/http-client"
---

# HTTP-клиент {#http-client}

:::info{title="`Http` — ваш контекст, а не библиотечный"}
`core.net.http` предоставляет словарь типов — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `HttpUrl`, `Cookie` — и точку стыка:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

Он **не поставляет транспорт**, и в дереве исходников ничто не реализует этот
протокол. Поэтому `Http` ниже — это контекст, который вы объявляете и передаёте через `provide`,
так же, как это делается во всех примерах на этом сайте:

```verum
mount core.net.http.{Request, Response, HttpError};

context Http {
    async fn get(url: &Text) -> Result<Response, HttpError>;
    async fn post(url: &Text) -> RequestBuilder;
}
```

Это задуманная точка стыка, а не пробел: транспорт можно
подменить, а тест подставляет записанный вариант, не касаясь сокета.
:::

### Простой GET {#simple-get}

```verum
async fn fetch(url: &Text) -> Result<Text, HttpError>
    using [Http]
{
    let resp = Http.get(url).await?;
    Result.Ok(resp.body_text())      // синхронно: тело уже получено
}

async fn main() using [Http] {
    let body = fetch(&"https://example.com/").await.unwrap();
    println(&body);
}
```

### POST JSON {#post-json}

```verum
// `core.net.http.HttpError` описывает ТРАНСПОРТНЫЕ сбои —
// ConnectionFailed / DnsError / Timeout / InvalidUrl / InvalidResponse /
// IoFailure / TlsError / TooManyRedirects / BodyTooLarge. Он не содержит
// варианта для HTTP-СТАТУСА, потому что 401 — это успешный обмен.
// Поэтому вызывающий код, желающий реагировать на коды состояния, объявляет собственную
// ошибку и хранит транспортную ошибку внутри неё.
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
            // `Headers.get` уже возвращает ПЕРВОЕ значение как
            // `Maybe<&Text>`; все вхождения возвращает `get_all`.
            // Метода `get_first` не существует.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Конфигурация клиента {#client-configuration}

Метода `HttpClient.builder()` не существует. `HttpClient` — это протокол,
процитированный в начале этой страницы: один метод `send` и ничего больше, поэтому
таймауты, лимиты перенаправлений, User-Agent и пул соединений — это настройки
**вашего** транспорта, а не построителя, который выдаёт библиотека. Передайте своей
реализации нужную запись конфигурации и предоставьте её через `provide`:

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
        // ваш транспорт, учитывающий self.config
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

### TLS-клиент {#tls-client}

```verum
let tls = TlsConfig.client()
    .with_root_certs(SystemCerts.load())
    .with_min_version(TlsVersion.Tls12)
    .with_alpn(&[&"h2", &"http/1.1"]);

// Сторона TLS реальна и уже поставляется; клиент, который её использует, —
// ваш. `TlsConnector.from_config(tls)` — это то, чем транспорт оборачивает
// `TcpStream`.
let connector = TlsConnector.from_config(tls);
```

### Повторные попытки с экспоненциальной задержкой {#retries-with-exponential-backoff}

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

### Загрузка файла {#download}

:::caution{title="Загружаемые данные буферизуются"}

Полное тело ответа уже находится в памяти. Используйте `resp.body_bytes()`,
чтобы заимствовать его байты, `resp.body_text()`, чтобы декодировать их как текст, или
`resp.into_body()`, чтобы поглотить ответ и забрать его `List<Byte>`.
Если вам нужны заголовки, заимствуйте их через `resp.headers()` до
поглощения ответа. Ограничивайте размер загрузки на стороне сервера.

:::

```verum
async fn download(url: &Text, dst: &Path) -> Result<(), Error>
    using [Http, IO]
{
    let resp = Http.get(url).await?;
    if !resp.is_success() {
        return Result.Err(Error.new(&f"HTTP {resp.status_code().code()}"));
    }
    // Всё тело уже получено. `write_bytes` — это СВОБОДНАЯ
    // функция в `core.io.file`, принимающая путь как `&Text`, а не
    // метод на `File`.
    file.write_bytes(&dst.to_text(), resp.body_bytes())?;
    Result.Ok(())
}
```

### Тестирование — подстановка имитации (mock) {#testing-inject-a-mock}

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

### Смотрите также {#see-also}

- **[net → HTTP](/ru/docs/stdlib/http2)** — полный API `Request`/`Response`.
- **[Отказоустойчивость](/ru/docs/cookbook/resilience)** — повторные попытки, автоматические выключатели (circuit breakers), таймауты.
- **[HTTP-сервер](/ru/docs/cookbook/http-server)** — серверная сторона.
