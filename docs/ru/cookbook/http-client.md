---
title: HTTP-клиент
description: Выполнение типизированных GET/POST-запросов с помощью Http1Client, TLS, заголовков и повторных попыток.
locale: "ru"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/ru/docs/cookbook/http-client"
---

# HTTP-клиент {#http-client}

:::info{title="Поставляемый клиент HTTP/1.1 и заменяемая точка стыка HttpClient"}
`core.net.http` определяет словарь типов HTTP — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`,
`ClientConfig`, `HttpPoolConfig`, `HttpError` — и протокол клиента:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (реэкспортируется как
`core.net.Http1Client`) реализует `HttpClient` на чистом Verum поверх
`TcpStream` (`http://`) и TLS 1.3 на чистом Verum через `TlsStream`
(`https://`), поддерживая `Content-Length`, декодирование chunked-передачи,
промежуточные ответы 1xx, таймауты и настраиваемые перенаправления (с
удалением заголовков `Authorization`, `X-Vault-Token` и `Cookie` при
смене источника).

В настоящее время `Http1Client` отправляет `Connection: close` на каждый
запрос (переиспользование соединений между запросами пока не
поддерживается). Для внедрения зависимостей и автономных тестов можно
также объявить прикладной `context Http`, опирающийся на `Http1Client` в
продакшене и на имитацию (mock) в тестах. HTTP/2 (`core.net.http2`) и
HTTP/3 (`core.net.http3` / `core.net.h3`) — это отдельные уровни
сетевых протоколов.
:::

### Простой GET {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // синхронно: тело уже буферизовано
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Чтобы проверить создание клиента и запроса локально, не открывая сетевой сокет:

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

`core.net.http.HttpError` описывает **транспортные** сбои
(`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`,
`InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`,
`BodyTooLarge`). Коды состояния HTTP, такие как `401` или `429`, являются
корректными HTTP-обменами, поэтому вызывающий код, ветвящийся по кодам
состояния, оборачивает `HttpError` в прикладной тип ошибки:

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
            // `Headers.get` возвращает первое значение как `Maybe<&Text>`;
            // `get_all` возвращает все вхождения.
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

Настройте таймауты, лимиты перенаправлений, заголовки по умолчанию и
заголовок `User-Agent` с помощью `core.net.http.ClientConfig` и передайте
его в `Http1Client.with_config`:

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

`HttpPoolConfig` переносится внутри `ClientConfig` для пользовательских
транспортов `HttpClient`, реализующих пулинг соединений; сам
`Http1Client` в настоящее время отправляет `Connection: close` на каждый
запрос.

### TLS-клиент {#tls-client}

Настройте корневые сертификаты, минимальную версию TLS и протоколы ALPN
с помощью `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`.
Присоедините `TlsConfig` напрямую к `Http1Client` через
`.with_tls_config(tls)` или оберните `TcpStream` вручную с помощью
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

### Повторные попытки с экспоненциальной задержкой {#retries-with-exponential-backoff}

При временных асинхронных HTTP-сбоях повторяйте запрос с ограниченной
экспоненциальной задержкой, используя `core.async.timer.sleep_ms`:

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

Для синхронных циклов повтора, возвращающих `Result<T, Text>`,
`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))`
предоставляет встроенную вспомогательную функцию экспоненциальной
задержки с целочисленным `backoff_factor`.

### Загрузка файла {#download}

:::caution{title="Загружаемые данные буферизуются"}
`Response` буферизует полное тело ответа в памяти. Используйте
`resp.body_bytes()`, чтобы заимствовать `&[Byte]`, `resp.body_text()`,
чтобы декодировать его как `Text`, или `resp.into_body()`, чтобы забрать
владение `List<Byte>`. Читайте `resp.headers()` до вызова `into_body()`.
`Http1Client` ограничивает размер тела ответа 32 МиБ и при превышении
этого предела возвращает `HttpError.BodyTooLarge`.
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
    // `core.io.file.write_bytes` — свободная функция, принимающая `&Text`.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Тестирование — подстановка имитации (mock) {#testing-inject-a-mock}

Поскольку `HttpClient` является протоколом, любой обобщённый вызывающий
код (или прикладной `context`) может принимать в тестах имитацию (mock)
в памяти, не открывая сокет:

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

### Смотрите также {#see-also}

- **[`stdlib/net`](/ru/docs/stdlib/net)** — `Http1Client`, `Request`,
  `Response`, `ClientConfig` и настройка TLS.
- **[`stdlib/http2`](/ru/docs/stdlib/http2)** — фрейминг HTTP/2 и HPACK.
- **[Отказоустойчивость](/ru/docs/cookbook/resilience)** — повторные попытки, автоматические выключатели (circuit breakers), таймауты.
- **[HTTP-сервер](/ru/docs/cookbook/http-server)** — серверная сторона.
