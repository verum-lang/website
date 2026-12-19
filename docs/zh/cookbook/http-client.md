---
title: HTTP 客户端
description: 使用 TLS、首部与重试发起类型化的 GET/POST 请求。
locale: "zh"
canonicalId: "cookbook/http-client"
canonicalSha256: "19711976a65f2270"
slug: "/zh/docs/cookbook/http-client"
---

# HTTP 客户端 {#http-client}

:::info{title="`Http` 是你的上下文，而非标准库的上下文"}
`core.net.http` 为你提供基础词汇类型——`Request`、`Response`、`Headers`、`Method`、`StatusCode`、`HttpUrl`、`Cookie`——以及扩展接缝：

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

它**不附带任何传输实现**，源码树中也没有任何类型实现该协议。因此，下文的 `Http` 是由你自己声明并 `provide` 的上下文，这也是本站所有示例使用它的方式：

```verum
mount core.net.http.{Request, Response, HttpError};

context Http {
    async fn get(url: &Text) -> Result<Response, HttpError>;
    async fn post(url: &Text) -> RequestBuilder;
}
```

这正是该接缝的设计初衷，而非缺失：传输层可以自由替换，测试时无需触碰任何套接字即可注入录制的模拟实现。
:::

### 简单 GET 请求 {#simple-get}

```verum
async fn fetch(url: &Text) -> Result<Text, HttpError>
    using [Http]
{
    let resp = Http.get(url).await?;
    Result.Ok(resp.body_text())      // 同步操作：响应体已在此处
}

async fn main() using [Http] {
    let body = fetch(&"https://example.com/").await.unwrap();
    println(&body);
}
```

### POST JSON {#post-json}

```verum
// `core.net.http.HttpError` 描述的是传输层（TRANSPORT）失败 ——
// ConnectionFailed / DnsError / Timeout / InvalidUrl / InvalidResponse /
// IoFailure / TlsError / TooManyRedirects / BodyTooLarge。它不包含
// HTTP 状态码变体，因为收到 401 本身是一次成功的报文交换。
// 因此，希望针对状态码作出响应的调用方应声明自己的错误类型，
// 并将传输错误包装在其中。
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
            // `Headers.get` 已经以 `Maybe<&Text>` 返回第一个值；
            // `get_all` 则返回全部出现的值。不存在 `get_first`。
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

不存在 `HttpClient.builder()`。`HttpClient` 就是本页开头引用的那个协议——仅有一个 `send` 方法，别无其他——因此超时时间、重定向次数上限、User-Agent 以及连接池都是**你自己的传输实现**上的配置项，而不是标准库交给你的某个构建器。只需为你的实现提供所需的配置记录并 `provide` 它即可：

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
        // 你的传输实现，遵循 self.config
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

### TLS 客户端 {#tls-client}

```verum
let tls = TlsConfig.client()
    .with_root_certs(SystemCerts.load())
    .with_min_version(TlsVersion.Tls12)
    .with_alpn(&[&"h2", &"http/1.1"]);

// TLS 部分是真实存在且已发布的；消费它的客户端则由你自己提供。
// 传输层使用 `TlsConnector.from_config(tls)` 来包装 `TcpStream`。
let connector = TlsConnector.from_config(tls);
```

### 指数退避重试 {#retries-with-exponential-backoff}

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

### 下载 {#download}

:::caution{title="下载内容是整体缓冲的"}

完整的响应体已经读入内存中。使用 `resp.body_bytes()` 借用其字节，使用 `resp.body_text()` 将其解码为文本，或使用 `resp.into_body()` 消费响应并取得其 `List<Byte>`。如果你还需要响应首部，请在消费响应之前先用 `resp.headers()` 借用它们。请在服务端限制下载大小。

:::

```verum
async fn download(url: &Text, dst: &Path) -> Result<(), Error>
    using [Http, IO]
{
    let resp = Http.get(url).await?;
    if !resp.is_success() {
        return Result.Err(Error.new(&f"HTTP {resp.status_code().code()}"));
    }
    // 完整的响应体已在内存中。`write_bytes` 是 `core.io.file` 中的自由函数，
    // 接收 `&Text` 形式的路径，而不是 `File` 上的方法。
    file.write_bytes(&dst.to_text(), resp.body_bytes())?;
    Result.Ok(())
}
```

### 测试 — 注入模拟实现 {#testing-inject-a-mock}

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

### 延伸阅读 {#see-also}

- **[net → HTTP](/zh/docs/stdlib/http2)** — 完整的 `Request`/`Response` API。
- **[弹性（Resilience）](/zh/docs/cookbook/resilience)** — 重试、断路器、超时。
- **[HTTP 服务端](/zh/docs/cookbook/http-server)** — 服务端一侧的实现。
