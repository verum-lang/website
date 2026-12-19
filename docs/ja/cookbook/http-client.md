---
title: HTTP クライアント
description: TLS、ヘッダ、リトライを備えた型付き GET/POST リクエストを実行します。
locale: "ja"
canonicalId: "cookbook/http-client"
canonicalSha256: "19711976a65f2270"
slug: "/ja/docs/cookbook/http-client"
---

# HTTP クライアント {#http-client}

:::info{title="`Http` はライブラリ側ではなく、ユーザー側が用意するコンテキストです"}
`core.net.http` が提供するのは語彙（`Request`、`Response`、`Headers`、`Method`、`StatusCode`、`HttpUrl`、`Cookie`）と、その接合点となるプロトコルです：

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

ライブラリ自体には**トランスポートは同梱されておらず**、ソースツリー内でこのプロトコルを実装するものもありません。そのため、以下の例における `Http` はユーザー自身が宣言して `provide` するコンテキストであり、このサイト上のすべての例で同じ方式を採っています：

```verum
mount core.net.http.{Request, Response, HttpError};

context Http {
    async fn get(url: &Text) -> Result<Response, HttpError>;
    async fn post(url: &Text) -> RequestBuilder;
}
```

これは機能欠落ではなく、接合点としての設計意図そのものです。トランスポートを差し替え可能にすることで、テスト時にはソケットに一切触れずに記録済みのレスポンスを注入できます。
:::

### シンプルな GET {#simple-get}

```verum
async fn fetch(url: &Text) -> Result<Text, HttpError>
    using [Http]
{
    let resp = Http.get(url).await?;
    Result.Ok(resp.body_text())      // 同期処理：ボディはすでにメモリ上にある
}

async fn main() using [Http] {
    let body = fetch(&"https://example.com/").await.unwrap();
    println(&body);
}
```

### JSON の POST {#post-json}

```verum
// `core.net.http.HttpError` はトランスポート層の失敗を表します —
// ConnectionFailed / DnsError / Timeout / InvalidUrl / InvalidResponse /
// IoFailure / TlsError / TooManyRedirects / BodyTooLarge。
// 401 であっても通信交換自体は成功しているため、HTTP ステータス用のバリアントは
// 持ちません。ステータスコードに応じて分岐したい呼び出し側は独自のエラー型を宣言し、
// その内側にトランスポートエラーを保持します。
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
            // `Headers.get` はすでに最初の値を `Maybe<&Text>` として返します。
            // すべての出現箇所を返すのは `get_all` です。`get_first` はありません。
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

`HttpClient.builder()` は存在しません。`HttpClient` はこのページの冒頭で引用したとおり `send` メソッド 1 つだけを持つプロトコルであるため、タイムアウト、リダイレクト上限、User-Agent、コネクションプールといった設定項目はライブラリが用意するビルダーではなく、**ユーザー自身の**トランスポート側のパラメータになります。実装に必要な設定レコードを持たせて `provide` してください：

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
        // self.config に従う独自のトランスポート実装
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

### TLS クライアント {#tls-client}

```verum
let tls = TlsConfig.client()
    .with_root_certs(SystemCerts.load())
    .with_min_version(TlsVersion.Tls12)
    .with_alpn(&[&"h2", &"http/1.1"]);

// TLS 側は実際に同梱・提供されています。それを消費するクライアントはユーザー側で用意します。
// `TlsConnector.from_config(tls)` は、トランスポートが `TcpStream` をラップするために使う型です。
let connector = TlsConnector.from_config(tls);
```

### 指数バックオフによるリトライ {#retries-with-exponential-backoff}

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

### ダウンロード {#download}

:::caution{title="ダウンロードはバッファリングされます"}

レスポンスボディ全体はすでにメモリ上に読み込まれています。バイト列を借用するには `resp.body_bytes()`、テキストとしてデコードするには `resp.body_text()`、レスポンスを消費して所有権のある `List<Byte>` を取り出すには `resp.into_body()` を使用してください。ヘッダが必要な場合は、レスポンスを消費する前に `resp.headers()` で借用してください。ダウンロードサイズの上限はサーバー側で制限してください。

:::

```verum
async fn download(url: &Text, dst: &Path) -> Result<(), Error>
    using [Http, IO]
{
    let resp = Http.get(url).await?;
    if !resp.is_success() {
        return Result.Err(Error.new(&f"HTTP {resp.status_code().code()}"));
    }
    // すでに受信済みのボディ全体。`write_bytes` は `File` のメソッドではなく、
    // `&Text` としてパスを受け取る `core.io.file` の自由関数です。
    file.write_bytes(&dst.to_text(), resp.body_bytes())?;
    Result.Ok(())
}
```

### テスト — モックの注入 {#testing-inject-a-mock}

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

### 関連項目 {#see-also}

- **[net → HTTP](/ja/docs/stdlib/http2)** — `Request`/`Response` の完全な API。
- **[レジリエンス](/ja/docs/cookbook/resilience)** — リトライ、サーキットブレーカ、タイムアウト。
- **[HTTP サーバー](/ja/docs/cookbook/http-server)** — サーバー側の実装。
