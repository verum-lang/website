---
title: Klien HTTP
description: Buat permintaan GET/POST bertipe dengan Http1Client, TLS, header, dan percobaan ulang (retry).
locale: "id"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/id/docs/cookbook/http-client"
---

# Klien HTTP {#http-client}

:::info{title="Klien HTTP/1.1 yang dirilis dan sambungan HttpClient yang dapat ditukar"}
`core.net.http` mendefinisikan kosakata HTTP — `Request`, `Response`, `Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`, `ClientConfig`, `HttpPoolConfig`, `HttpError` — serta protokol kliennya:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (diekspor ulang sebagai `core.net.Http1Client`) mengimplementasikan `HttpClient` dalam Verum murni di atas `TcpStream` (`http://`) dan TLS 1.3 Verum murni melalui `TlsStream` (`https://`), mendukung `Content-Length`, pendekodean transfer berpotongan (*chunked*), respons sementara 1xx, batas waktu (*timeout*), dan pengalihan (*redirect*) yang dapat dikonfigurasi (menghapus header `Authorization`, `X-Vault-Token`, dan `Cookie` di seluruh origin yang berbeda).

`Http1Client` saat ini mengirim `Connection: close` per permintaan (belum ada penggunaan ulang koneksi lintas permintaan). Untuk injeksi dependensi dan pengujian luring, Anda juga dapat mendeklarasikan `context Http` aplikasi yang didukung oleh `Http1Client` di produksi dan sebuah mock dalam pengujian. HTTP/2 (`core.net.http2`) dan HTTP/3 (`core.net.http3` / `core.net.h3`) adalah lapisan protokol kabel yang terpisah.
:::

### GET Sederhana {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // sinkron: badan sudah di-buffer
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Untuk memverifikasi pembuatan klien dan permintaan secara lokal tanpa membuka soket jaringan:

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

`core.net.http.HttpError` menjelaskan kegagalan **transport** (`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`, `InvalidResponse`, `IoFailure`, `TlsError`, `TooManyRedirects`, `BodyTooLarge`). Kode status HTTP seperti `401` atau `429` adalah pertukaran HTTP yang valid, sehingga pemanggil yang bercabang berdasarkan kode status membungkus `HttpError` dalam tipe kesalahan aplikasi:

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
            // `Headers.get` mengembalikan nilai pertama sebagai `Maybe<&Text>`;
            // `get_all` mengembalikan setiap kemunculan.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Konfigurasi klien {#client-configuration}

Konfigurasikan batas waktu, batas pengalihan, header default, dan header `User-Agent` dengan `core.net.http.ClientConfig` dan teruskan ke `Http1Client.with_config`:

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

`HttpPoolConfig` dibawa pada `ClientConfig` untuk transport `HttpClient` kustom yang mengimplementasikan *pooling*; `Http1Client` sendiri saat ini mengirim `Connection: close` per permintaan.

### Klien TLS {#tls-client}

Sesuaikan sertifikat akar (*root*), versi TLS minimum, dan protokol ALPN dengan `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`. Lampirkan `TlsConfig` secara langsung ke `Http1Client` melalui `.with_tls_config(tls)`, atau bungkus `TcpStream` secara manual dengan `TlsConnector.from_config(tls)`:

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

### Percobaan ulang dengan backoff eksponensial {#retries-with-exponential-backoff}

Untuk kegagalan HTTP asinkron sementara, coba lagi dengan penundaan eksponensial terbatas menggunakan `core.async.timer.sleep_ms`:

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

Untuk perulangan percobaan ulang sinkron yang mengembalikan `Result<T, Text>`, `core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))` menyediakan helper backoff eksponensial bawaan dengan `backoff_factor` bertipe bilangan bulat.

### Unduhan {#download}

:::caution{title="Unduhan di-buffer"}
`Response` mem-buffer seluruh badan di dalam memori. Gunakan `resp.body_bytes()` untuk meminjam `&[Byte]`, `resp.body_text()` untuk mendekode sebagai `Text`, atau `resp.into_body()` untuk mengambil kepemilikan `List<Byte>`. Baca `resp.headers()` sebelum memanggil `into_body()`. `Http1Client` memberlakukan batas ukuran badan respons sebesar 32 MiB dan mengembalikan `HttpError.BodyTooLarge` di atas batas tersebut.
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
    // `core.io.file.write_bytes` adalah fungsi bebas yang menerima `&Text`.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Pengujian — suntikkan mock {#testing-inject-a-mock}

Karena `HttpClient` adalah sebuah protokol, pemanggil generik apa pun (atau `context` aplikasi) dapat menerima implementasi mock dalam-memori dalam pengujian tanpa membuka soket:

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

### Lihat juga {#see-also}

- **[`stdlib/net`](/id/docs/stdlib/net)** — `Http1Client`, `Request`, `Response`, `ClientConfig`, dan konfigurasi TLS.
- **[`stdlib/http2`](/id/docs/stdlib/http2)** — pembingkaian HTTP/2 dan HPACK.
- **[Ketahanan (Resilience)](/id/docs/cookbook/resilience)** — percobaan ulang, pemutus sirkuit (*circuit breaker*), batas waktu.
- **[Server HTTP](/id/docs/cookbook/http-server)** — sisi servernya.
