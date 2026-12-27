---
title: HTTP 客户端
description: 使用 Http1Client、TLS、首部与重试发起类型化的 GET/POST 请求。
locale: "zh"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/zh/docs/cookbook/http-client"
---

# HTTP 客户端 {#http-client}

:::info{title="内置 HTTP/1.1 客户端与可替换的 HttpClient 扩展接缝"}
`core.net.http` 定义了 HTTP 基础词汇类型——`Request`、`Response`、`Headers`、`Method`、`StatusCode`、`Version`、`HttpUrl`、`Cookie`、`ClientConfig`、`HttpPoolConfig`、`HttpError`——以及客户端协议：

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client`（重新导出为 `core.net.Http1Client`）使用纯 Verum 实现了 `HttpClient`，底层基于 `TcpStream`（`http://`）以及通过 `TlsStream` 实现的纯 Verum TLS 1.3（`https://`），支持 `Content-Length`、分块传输解码、1xx 临时响应、超时以及可配置的重定向（跨源时会自动剥离 `Authorization`、`X-Vault-Token` 与 `Cookie` 首部）。

`Http1Client` 当前在每次请求中发送 `Connection: close`（尚不支持跨请求连接复用）。如需依赖注入与离线测试，你也可以声明一个应用级 `context Http`，在生产环境由 `Http1Client` 支撑，在测试中替换为模拟实现。HTTP/2（`core.net.http2`）与 HTTP/3（`core.net.http3` / `core.net.h3`）则是独立的线路协议层。
:::

### 简单 GET 请求 {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // 同步操作：响应体已完成缓冲
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

要在不打开网络套接字的情况下在本地验证客户端与请求构造：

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

`core.net.http.HttpError` 描述的是**传输层**失败（`ConnectionFailed`、`DnsError`、`Timeout`、`InvalidUrl`、`InvalidResponse`、`IoFailure`、`TlsError`、`TooManyRedirects`、`BodyTooLarge`）。诸如 `401` 或 `429` 之类的 HTTP 状态码属于有效的 HTTP 报文交换，因此需要根据状态码分支处理的调用方应将 `HttpError` 包装在应用错误类型中：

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
            // `Headers.get` 以 `Maybe<&Text>` 返回第一个值；
            // `get_all` 返回全部出现的值。
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### 客户端配置 {#client-configuration}

使用 `core.net.http.ClientConfig` 配置超时时间、重定向次数上限、默认首部以及 `User-Agent` 首部，并将其传入 `Http1Client.with_config`：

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

`HttpPoolConfig` 挂载在 `ClientConfig` 上，供实现了连接池的自定义 `HttpClient` 传输层使用；`Http1Client` 本身当前在每次请求中发送 `Connection: close`。

### TLS 客户端 {#tls-client}

使用 `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}` 自定义根证书、最低 TLS 版本与 ALPN 协议。可以通过 `.with_tls_config(tls)` 将 `TlsConfig` 直接附加到 `Http1Client`，或者通过 `TlsConnector.from_config(tls)` 手动包装 `TcpStream`：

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

### 指数退避重试 {#retries-with-exponential-backoff}

对于瞬时异步 HTTP 故障，可以使用 `core.async.timer.sleep_ms` 按有界指数延迟进行重试：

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

对于返回 `Result<T, Text>` 的同步重试循环，`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))` 提供了内置的整数 `backoff_factor` 指数退避辅助函数。

### 下载 {#download}

:::caution{title="下载内容是整体缓冲的"}
`Response` 会将完整响应体缓冲在内存中。使用 `resp.body_bytes()` 借用 `&[Byte]`，使用 `resp.body_text()` 解码为 `Text`，或使用 `resp.into_body()` 取得 `List<Byte>` 的所有权。如需读取首部，请在调用 `into_body()` 之前先调用 `resp.headers()`。`Http1Client` 强制限制响应体上限为 32 MiB，超出该限制时返回 `HttpError.BodyTooLarge`。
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
    // `core.io.file.write_bytes` 是接收 `&Text` 的自由函数。
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### 测试 — 注入模拟实现 {#testing-inject-a-mock}

由于 `HttpClient` 是一个协议，任何泛型调用方（或应用级 `context`）都可以在测试中接受内存中的模拟实现，无需打开套接字：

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

### 延伸阅读 {#see-also}

- **[`stdlib/net`](/zh/docs/stdlib/net)** — `Http1Client`、`Request`、`Response`、`ClientConfig` 与 TLS 配置。
- **[`stdlib/http2`](/zh/docs/stdlib/http2)** — HTTP/2 帧协议与 HPACK。
- **[弹性（Resilience）](/zh/docs/cookbook/resilience)** — 重试、断路器、超时。
- **[HTTP 服务端](/zh/docs/cookbook/http-server)** — 服务端一侧的实现。
