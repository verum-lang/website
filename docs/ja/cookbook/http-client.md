---
title: HTTP クライアント
description: Http1Client、TLS、ヘッダ、リトライを用いて型付き GET/POST リクエストを実行します。
locale: "ja"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/ja/docs/cookbook/http-client"
---

# HTTP クライアント {#http-client}

:::info{title="同梱の HTTP/1.1 クライアントと差し替え可能な HttpClient の接合点"}
`core.net.http` は HTTP の語彙 — `Request`、`Response`、`Headers`、`Method`、`StatusCode`、`Version`、`HttpUrl`、`Cookie`、`ClientConfig`、`HttpPoolConfig`、`HttpError` — と、クライアントプロトコルを定義しています：

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client`（`core.net.Http1Client` として再エクスポート）は、`TcpStream`（`http://`）および `TlsStream` 経由のピュア Verum TLS 1.3（`https://`）上で `HttpClient` をピュア Verum で実装しており、`Content-Length`、チャンク転送デコード、1xx 中間レスポンス、タイムアウト、および設定可能なリダイレクト（オリジンをまたぐ際に `Authorization`、`X-Vault-Token`、`Cookie` ヘッダを除去）をサポートしています。

`Http1Client` は現在、リクエストごとに `Connection: close` を送信します（リクエストをまたいだコネクション再利用はまだありません）。依存性注入やオフラインテストのために、本番では `Http1Client`、テストではモックを裏付けとするアプリケーション用の `context Http` を宣言することもできます。HTTP/2（`core.net.http2`）および HTTP/3（`core.net.http3` / `core.net.h3`）は別個のワイヤプロトコル層です。
:::

### シンプルな GET {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // 同期処理：ボディはすでにバッファリング済み
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

ネットワークソケットを開かずにクライアントとリクエストの構築をローカルで検証するには：

```verum
mount core.net.{Http1Client, Method, Request};

fn main() {
    let _client = Http1Client.new();
    let req = Request.get("https://example.com/");
    assert(req.method is Method.Get);
    print("http1 request ok");
}
```

### JSON の POST {#post-json}

`core.net.http.HttpError` は**トランスポート層**の失敗（`ConnectionFailed`、`DnsError`、`Timeout`、`InvalidUrl`、`InvalidResponse`、`IoFailure`、`TlsError`、`TooManyRedirects`、`BodyTooLarge`）を表します。`401` や `429` のような HTTP ステータスコードは有効な HTTP 通信交換であるため、ステータスコードに応じて分岐する呼び出し側は、`HttpError` をアプリケーション独自のエラー型でラップします：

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
            // `Headers.get` は最初の値を `Maybe<&Text>` として返す。
            // `get_all` はすべての出現箇所を返す。
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### クライアント設定 {#client-configuration}

`core.net.http.ClientConfig` を使ってタイムアウト、リダイレクト上限、デフォルトヘッダ、`User-Agent` ヘッダを設定し、`Http1Client.with_config` へ渡します：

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

`HttpPoolConfig` はプーリングを実装するカスタム `HttpClient` トランスポートのために `ClientConfig` 上に保持されています。`Http1Client` 自体は現在、リクエストごとに `Connection: close` を送信します。

### TLS クライアント {#tls-client}

`core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}` を使ってルート証明書、最小 TLS バージョン、ALPN プロトコルをカスタマイズします。`.with_tls_config(tls)` で `TlsConfig` を `Http1Client` に直接アタッチするか、`TlsConnector.from_config(tls)` で `TcpStream` を手動でラップします：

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

### 指数バックオフによるリトライ {#retries-with-exponential-backoff}

一時的な非同期 HTTP 障害に対しては、`core.async.timer.sleep_ms` を用いて上限付きの指数遅延リトライを行います：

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

`Result<T, Text>` を返す同期リトライループについては、`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))` が整数の `backoff_factor` を持つ組み込みの指数バックオフヘルパを提供しています。

### ダウンロード {#download}

:::caution{title="ダウンロードはバッファリングされます"}
`Response` はレスポンスボディ全体をメモリ上にバッファリングします。`&[Byte]` を借用するには `resp.body_bytes()`、`Text` としてデコードするには `resp.body_text()`、`List<Byte>` の所有権を取得するには `resp.into_body()` を使用してください。`into_body()` を呼び出す前に `resp.headers()` を読み取ってください。`Http1Client` は 32 MiB のレスポンスボディ上限を強制し、その上限を超えると `HttpError.BodyTooLarge` を返します。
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
    // `core.io.file.write_bytes` は `&Text` を受け取る自由関数。
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### テスト — モックの注入 {#testing-inject-a-mock}

`HttpClient` はプロトコルであるため、任意のジェネリックな呼び出し元（またはアプリケーションの `context`）は、テスト時にソケットを開くことなくインメモリのモック実装を受け取ることができます：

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

### 関連項目 {#see-also}

- **[`stdlib/net`](/ja/docs/stdlib/net)** — `Http1Client`、`Request`、`Response`、`ClientConfig`、および TLS 設定。
- **[`stdlib/http2`](/ja/docs/stdlib/http2)** — HTTP/2 フレーミングおよび HPACK。
- **[レジリエンス](/ja/docs/cookbook/resilience)** — リトライ、サーキットブレーカー、タイムアウト。
- **[HTTP サーバー](/ja/docs/cookbook/http-server)** — サーバー側。
