---
title: HTTP 클라이언트
description: Http1Client, TLS, 헤더 및 재시도를 사용하여 타입 안전한 GET/POST 요청을 수행합니다.
locale: "ko"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/ko/docs/cookbook/http-client"
---

# HTTP 클라이언트 {#http-client}

:::info{title="제공되는 HTTP/1.1 클라이언트와 교체 가능한 HttpClient 경계"}
`core.net.http`는 HTTP 어휘(`Request`, `Response`, `Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`, `ClientConfig`, `HttpPoolConfig`, `HttpError`)와 클라이언트 프로토콜을 정의합니다:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client`(`core.net.Http1Client`로 재내보내기됨)는 `TcpStream`(`http://`)과 `TlsStream`을 통한 순수 Verum TLS 1.3(`https://`) 위에서 순수 Verum으로 `HttpClient`를 구현하며, `Content-Length`, 청크 전송 디코딩, 1xx 중간 응답, 타임아웃 및 구성 가능한 리디렉션(오리진을 넘나들 때 `Authorization`, `X-Vault-Token`, `Cookie` 헤더 제거)을 지원합니다.

`Http1Client`는 현재 요청마다 `Connection: close`를 전송합니다(아직 요청 간 연결 재사용은 지원하지 않습니다). 의존성 주입 및 오프라인 테스트를 위해 프로덕션에서는 `Http1Client`로, 테스트에서는 목(mock)으로 뒷받침되는 애플리케이션 `context Http`를 선언할 수도 있습니다. HTTP/2(`core.net.http2`)와 HTTP/3(`core.net.http3` / `core.net.h3`)은 별도의 유선 프로토콜 계층입니다.
:::

### 간단한 GET {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // 동기 호출: 본문이 이미 버퍼링되어 있음
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

네트워크 소켓을 열지 않고 로컬에서 클라이언트와 요청 구성을 검증하려면:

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

`core.net.http.HttpError`는 **전송(transport)** 실패(`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`, `InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`, `BodyTooLarge`)를 나타냅니다. `401`이나 `429` 같은 HTTP 상태 코드는 유효한 HTTP 교환이므로, 상태 코드에 따라 분기하는 호출자는 `HttpError`를 애플리케이션 오류 타입으로 감쌉니다:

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
            // `Headers.get`은 첫 번째 값을 `Maybe<&Text>`로 반환하며,
            // `get_all`은 모든 항목을 반환합니다.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### 클라이언트 구성 {#client-configuration}

`core.net.http.ClientConfig`로 타임아웃, 리디렉션 제한, 기본 헤더, `User-Agent` 헤더를 구성하고 `Http1Client.with_config`에 전달하십시오:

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

`HttpPoolConfig`는 풀링을 구현하는 사용자 정의 `HttpClient` 전송 계층을 위해 `ClientConfig`에 실려 전달됩니다. `Http1Client` 자체는 현재 요청마다 `Connection: close`를 전송합니다.

### TLS 클라이언트 {#tls-client}

`core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`로 루트 인증서, 최소 TLS 버전 및 ALPN 프로토콜을 사용자 지정하십시오. `.with_tls_config(tls)`를 통해 `TlsConfig`를 `Http1Client`에 직접 연결하거나 `TlsConnector.from_config(tls)`로 `TcpStream`을 수동으로 감쌀 수 있습니다:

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

### 지수 백오프를 적용한 재시도 {#retries-with-exponential-backoff}

일시적인 비동기 HTTP 실패에 대해서는 `core.async.timer.sleep_ms`를 사용해 상한이 있는 지수적 지연으로 재시도하십시오:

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

`Result<T, Text>`를 반환하는 동기 재시도 루프의 경우, `core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))`가 정수 `backoff_factor`를 사용하는 내장 지수 백오프 헬퍼를 제공합니다.

### 다운로드 {#download}

:::caution{title="다운로드는 버퍼링됩니다"}
`Response`는 전체 본문을 메모리에 버퍼링합니다. `&[Byte]`를 빌리려면 `resp.body_bytes()`, `Text`로 디코딩하려면 `resp.body_text()`, `List<Byte>`의 소유권을 가져오려면 `resp.into_body()`를 사용하십시오. `into_body()`를 호출하기 전에 `resp.headers()`를 먼저 읽으십시오. `Http1Client`는 32 MiB 응답 본문 상한을 적용하며, 이 제한을 초과하면 `HttpError.BodyTooLarge`를 반환합니다.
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
    // `core.io.file.write_bytes`는 `&Text`를 받는 자유 함수입니다.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### 테스트 — 목 주입하기 {#testing-inject-a-mock}

`HttpClient`는 프로토콜이므로 모든 제네릭 호출자(또는 애플리케이션 `context`)는 소켓을 열지 않고도 테스트에서 인메모리 목(mock) 구현을 받을 수 있습니다:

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

### 참고 항목 {#see-also}

- **[`stdlib/net`](/ko/docs/stdlib/net)** — `Http1Client`, `Request`, `Response`, `ClientConfig` 및 TLS 구성.
- **[`stdlib/http2`](/ko/docs/stdlib/http2)** — HTTP/2 프레이밍 및 HPACK.
- **[복원력](/ko/docs/cookbook/resilience)** — 재시도, 서킷 브레이커, 타임아웃.
- **[HTTP 서버](/ko/docs/cookbook/http-server)** — 서버 측 구현.
