---
title: Máy khách HTTP
description: Thực hiện các yêu cầu GET/POST định kiểu bằng Http1Client, TLS, tiêu đề và thử lại.
locale: "vi"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/vi/docs/cookbook/http-client"
---

# Máy khách HTTP {#http-client}

:::info{title="Máy khách HTTP/1.1 đã phát hành và điểm ghép HttpClient có thể hoán đổi"}
`core.net.http` định nghĩa bộ từ vựng HTTP — `Request`, `Response`, `Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`, `ClientConfig`, `HttpPoolConfig`, `HttpError` — cùng giao thức máy khách:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (được tái xuất dưới tên `core.net.Http1Client`) triển khai `HttpClient` hoàn toàn bằng Verum trên nền `TcpStream` (`http://`) và TLS 1.3 thuần Verum qua `TlsStream` (`https://`), hỗ trợ `Content-Length`, giải mã truyền tải theo đoạn (chunked), phản hồi trung gian 1xx, thời gian chờ và chuyển hướng có thể cấu hình (tự động loại bỏ các tiêu đề `Authorization`, `X-Vault-Token` và `Cookie` khi vượt qua biên giới nguồn gốc).

`Http1Client` hiện gửi `Connection: close` cho mỗi yêu cầu (chưa hỗ trợ tái sử dụng kết nối qua nhiều yêu cầu). Để tiêm phụ thuộc và kiểm thử ngoại tuyến, bạn cũng có thể khai báo một `context Http` ở cấp ứng dụng được hậu thuẫn bởi `Http1Client` trong môi trường sản xuất và một bản giả lập trong kiểm thử. HTTP/2 (`core.net.http2`) và HTTP/3 (`core.net.http3` / `core.net.h3`) là các tầng giao thức truyền trên dây tách biệt.
:::

### GET đơn giản {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // đồng bộ: phần thân đã được lưu đệm sẵn
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Để kiểm chứng việc khởi tạo client và request cục bộ mà không mở socket mạng:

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

`core.net.http.HttpError` mô tả các lỗi **truyền tải** (`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`, `InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`, `BodyTooLarge`). Các mã trạng thái HTTP như `401` hay `429` là các phiên trao đổi HTTP hợp lệ, vì vậy phía gọi muốn rẽ nhánh theo mã trạng thái sẽ bọc `HttpError` trong một kiểu lỗi ứng dụng:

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
            // `Headers.get` trả về giá trị đầu tiên dạng `Maybe<&Text>`;
            // `get_all` trả về mọi lần xuất hiện.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Cấu hình máy khách {#client-configuration}

Cấu hình thời gian chờ, giới hạn chuyển hướng, tiêu đề mặc định và tiêu đề `User-Agent` bằng `core.net.http.ClientConfig` rồi truyền vào `Http1Client.with_config`:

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

`HttpPoolConfig` được mang theo trên `ClientConfig` để phục vụ các lớp truyền tải `HttpClient` tùy chỉnh có triển khai gộp kết nối (pooling); bản thân `Http1Client` hiện gửi `Connection: close` cho từng yêu cầu.

### Máy khách TLS {#tls-client}

Tùy chỉnh chứng chỉ gốc, phiên bản TLS tối thiểu và các giao thức ALPN bằng `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`. Gắn trực tiếp `TlsConfig` vào `Http1Client` qua `.with_tls_config(tls)`, hoặc bọc thủ công một `TcpStream` bằng `TlsConnector.from_config(tls)`:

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

### Thử lại với thời gian chờ tăng theo hàm mũ {#retries-with-exponential-backoff}

Đối với các lỗi HTTP bất đồng bộ tạm thời, hãy thử lại với độ trễ tăng theo hàm mũ có giới hạn bằng `core.async.timer.sleep_ms`:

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

Đối với các vòng lặp thử lại đồng bộ trả về `Result<T, Text>`, `core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))` cung cấp sẵn một hàm trợ giúp tăng trễ theo hàm mũ với hệ số nguyên `backoff_factor`.

### Tải xuống {#download}

:::caution{title="Dữ liệu tải xuống được lưu đệm toàn bộ"}
`Response` lưu đệm toàn bộ phần thân trong bộ nhớ. Dùng `resp.body_bytes()` để mượn `&[Byte]`, `resp.body_text()` để giải mã thành `Text`, hoặc `resp.into_body()` để nhận quyền sở hữu `List<Byte>`. Hãy đọc `resp.headers()` trước khi gọi `into_body()`. `Http1Client` áp đặt giới hạn thân phản hồi 32 MiB và trả về `HttpError.BodyTooLarge` nếu vượt quá ngưỡng đó.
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
    // `core.io.file.write_bytes` là hàm tự do nhận `&Text`.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Kiểm thử — chèn đối tượng giả lập (mock) {#testing-inject-a-mock}

Vì `HttpClient` là một giao thức, bất kỳ hàm gọi tổng quát nào (hoặc `context` cấp ứng dụng) đều có thể nhận một triển khai giả lập trong bộ nhớ khi kiểm thử mà không cần mở socket:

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

### Xem thêm {#see-also}

- **[`stdlib/net`](/vi/docs/stdlib/net)** — `Http1Client`, `Request`, `Response`, `ClientConfig`, và cấu hình TLS.
- **[`stdlib/http2`](/vi/docs/stdlib/http2)** — khung HTTP/2 và HPACK.
- **[Khả năng phục hồi](/vi/docs/cookbook/resilience)** — thử lại, ngắt mạch (circuit breaker), thời gian chờ.
- **[Máy chủ HTTP](/vi/docs/cookbook/http-server)** — phía máy chủ.
