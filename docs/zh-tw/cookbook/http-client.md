---
title: HTTP 用戶端
description: 使用 Http1Client、TLS、標頭與重試機制發送具備型別的 GET/POST 請求。
locale: "zh-tw"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/zh-tw/docs/cookbook/http-client"
---

# HTTP 用戶端 {#http-client}

:::info{title="已隨附的 HTTP/1.1 用戶端與可替換的 HttpClient 接合點"}
`core.net.http` 定義了 HTTP 的核心詞彙——`Request`、`Response`、`Headers`、`Method`、`StatusCode`、`Version`、`HttpUrl`、`Cookie`、`ClientConfig`、`HttpPoolConfig`、`HttpError`——以及用戶端協定：

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client`（重新匯出為 `core.net.Http1Client`）以純 Verum 實作了 `HttpClient`，底層透過 `TcpStream` 支援 `http://`，並透過 `TlsStream` 採用純 Verum TLS 1.3 支援 `https://`，支援 `Content-Length`、分塊傳輸解碼（chunked transfer decoding）、1xx 過渡回應、逾時控制以及可設定的重導向（跨來源重導向時會移除 `Authorization`、`X-Vault-Token` 與 `Cookie` 標頭）。

`Http1Client` 目前針對每個請求皆傳送 `Connection: close`（尚未支援跨請求的連線重複使用）。為了進行依賴注入與離線測試，您亦可宣告一個應用程式的 `context Http`，在正式環境中由 `Http1Client` 支援，並在測試中改由模擬物件支援。HTTP/2（`core.net.http2`）與 HTTP/3（`core.net.http3` / `core.net.h3`）則屬於獨立的線路協定層。
:::

### 簡易 GET {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // 同步操作：回應主體已緩衝於記憶體中
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

若要在不開啟網路通訊端的情況下於本機驗證用戶端與請求的建構：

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

`core.net.http.HttpError` 描述的是**傳輸**失敗（`ConnectionFailed`、`DnsError`、`Timeout`、`InvalidUrl`、`InvalidResponse`、`IoFailure`、`TlsError`、`TooManyRedirects`、`BodyTooLarge`）。如 `401` 或 `429` 這類 HTTP 狀態碼屬於有效的 HTTP 交換，因此需要依據狀態碼分支處理的呼叫端應將 `HttpError` 包裝進應用程式錯誤型別中：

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
            // `Headers.get` 會以 `Maybe<&Text>` 傳回第一個值；
            // `get_all` 則會傳回所有出現的值。
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### 用戶端設定 {#client-configuration}

使用 `core.net.http.ClientConfig` 設定逾時時間、重導向次數上限、預設標頭與 `User-Agent` 標頭，再將其傳入 `Http1Client.with_config`：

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

`HttpPoolConfig` 掛載於 `ClientConfig` 上，供實作連線池的自訂 `HttpClient` 傳輸層使用；`Http1Client` 本身目前針對每個請求皆傳送 `Connection: close`。

### TLS 用戶端 {#tls-client}

使用 `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}` 自訂根憑證、最低 TLS 版本與 ALPN 協定。透過 `.with_tls_config(tls)` 直接將 `TlsConfig` 附加至 `Http1Client`，或使用 `TlsConnector.from_config(tls)` 手動包裝 `TcpStream`：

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

### 指數退避重試 {#retries-with-exponential-backoff}

針對暫時性的非同步 HTTP 失敗，可使用 `core.async.timer.sleep_ms` 搭配有上限的指數延遲進行重試：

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

對於傳回 `Result<T, Text>` 的同步重試迴圈，`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))` 提供了內建的指數退避輔助函式，搭配整數型別的 `backoff_factor`。

### 下載 {#download}

:::caution{title="下載內容會緩衝於記憶體中"}
`Response` 會將完整主體緩衝於記憶體中。使用 `resp.body_bytes()` 可借用 `&[Byte]`，`resp.body_text()` 可解碼為 `Text`，而 `resp.into_body()` 則可取得 `List<Byte>` 的所有權。請務必在呼叫 `into_body()` 之前讀取 `resp.headers()`。`Http1Client` 強制執行 32 MiB 的回應主體上限，超過該上限將傳回 `HttpError.BodyTooLarge`。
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
    // `core.io.file.write_bytes` 是一個接受 `&Text` 的獨立函式。
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### 測試——注入模擬物件 {#testing-inject-a-mock}

由於 `HttpClient` 是一個協定，任何泛型的呼叫端（或應用程式 `context`）皆可在測試中接受記憶體內的模擬實作，而無需開啟實際的 Socket：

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

### 延伸閱讀 {#see-also}

- **[`stdlib/net`](/zh-tw/docs/stdlib/net)** — `Http1Client`、`Request`、`Response`、`ClientConfig` 與 TLS 設定。
- **[`stdlib/http2`](/zh-tw/docs/stdlib/http2)** — HTTP/2 訊框與 HPACK。
- **[彈性機制](/zh-tw/docs/cookbook/resilience)** — 重試、斷路器與逾時控制。
- **[HTTP 伺服器](/zh-tw/docs/cookbook/http-server)** — 伺服器端實作。
