---
title: HTTP istemcisi
description: Http1Client, TLS, üstbilgiler ve yeniden denemelerle tür güvenli GET/POST istekleri yapma.
locale: "tr"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/tr/docs/cookbook/http-client"
---

# HTTP istemcisi {#http-client}

:::info{title="Sunulan HTTP/1.1 istemcisi ve değiştirilebilir HttpClient ek yeri"}
`core.net.http`, HTTP sözcük dağarcığını — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`,
`ClientConfig`, `HttpPoolConfig`, `HttpError` — ve istemci protokolünü
tanımlar:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (`core.net.Http1Client` olarak
yeniden dışa aktarılır), `HttpClient` protokolünü saf Verum'da
`TcpStream` (`http://`) ve `TlsStream` aracılığıyla saf Verum TLS 1.3
(`https://`) üzerinde gerçekleştirir; `Content-Length`, parçalı aktarım
(chunked transfer) kod çözme, 1xx ara yanıtlar, zaman aşımları ve
yapılandırılabilir yönlendirmeler (kökenler arasında `Authorization`,
`X-Vault-Token` ve `Cookie` üstbilgilerini sıyırarak) destekler.

`Http1Client` şu anda istek başına `Connection: close` gönderir (henüz
istekler arası bağlantı yeniden kullanımı yoktur). Bağımlılık enjeksiyonu
ve çevrimdışı testler için üretimde `Http1Client` ile, testlerde ise bir
taklitle (mock) desteklenen bir uygulama `context Http` bildirimi de
yapabilirsiniz. HTTP/2 (`core.net.http2`) ve HTTP/3 (`core.net.http3` /
`core.net.h3`) ayrı tel protokolü (wire-protocol) katmanlarıdır.
:::

### Basit GET {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // senkron: gövde zaten arabelleğe alınmıştır
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Bir ağ soketi açmadan istemci ve istek oluşturmayı yerel olarak doğrulamak için:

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

`core.net.http.HttpError`, **taşıma** hatalarını (`ConnectionFailed`,
`DnsError`, `Timeout`, `InvalidUrl`, `InvalidResponse`, `IoFailure`,
`TlsError`, `TooManyRedirects`, `BodyTooLarge`) açıklar. `401` veya `429`
gibi HTTP durum kodları geçerli HTTP alışverişleridir; bu nedenle durum
kodlarına göre dallanan çağıranlar `HttpError` türünü bir uygulama hata
türüne sarar:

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
            // `Headers.get` ilk değeri `Maybe<&Text>` olarak döndürür;
            // `get_all` her oluşumu döndürür.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### İstemci yapılandırması {#client-configuration}

Zaman aşımlarını, yönlendirme sınırlarını, varsayılan üstbilgileri ve
`User-Agent` üstbilgisini `core.net.http.ClientConfig` ile yapılandırın ve
`Http1Client.with_config` işlevine geçirin:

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

`HttpPoolConfig`, havuzlama gerçekleştiren özel `HttpClient` taşımaları için
`ClientConfig` üzerinde taşınır; `Http1Client` kendisi şu anda istek başına
`Connection: close` gönderir.

### TLS istemcisi {#tls-client}

Kök sertifikaları, minimum TLS sürümünü ve ALPN protokollerini
`core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}` ile
özelleştirin. `TlsConfig`'i `.with_tls_config(tls)` aracılığıyla doğrudan
`Http1Client`'a bağlayın veya `TlsConnector.from_config(tls)` ile bir
`TcpStream`'i elle sarın:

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

### Üstel geri çekilmeyle yeniden denemeler {#retries-with-exponential-backoff}

Geçici asenkron HTTP hataları için `core.async.timer.sleep_ms` kullanarak
sınırlı üstel gecikmeyle yeniden deneyin:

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

`Result<T, Text>` döndüren senkron yeniden deneme döngüleri için
`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))`,
tam sayı `backoff_factor` ile yerleşik bir üstel geri çekilme yardımcısı
sağlar.

### İndirme {#download}

:::caution{title="İndirmeler arabelleğe alınır"}
`Response`, tam gövdeyi bellekte arabelleğe alır. `&[Byte]` ödünç almak
için `resp.body_bytes()`, `Text` olarak kod çözmek için `resp.body_text()`
veya `List<Byte>` sahipliğini almak için `resp.into_body()` kullanın.
`into_body()` çağırmadan önce `resp.headers()`'ı okuyun. `Http1Client`,
32 MiB yanıt gövdesi üst sınırı uygular ve bu sınırın üzerinde
`HttpError.BodyTooLarge` döndürür.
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
    // `core.io.file.write_bytes`, `&Text` alan serbest bir işlevdir.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Test etme — bir taklit (mock) enjekte etme {#testing-inject-a-mock}

`HttpClient` bir protokol olduğundan, herhangi bir jenerik çağıran (veya
uygulama bağlamı `context`) testlerde bir soket açmadan bellek içi bir
taklit gerçekleştirimi kabul edebilir:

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

### Ayrıca bakınız {#see-also}

- **[`stdlib/net`](/tr/docs/stdlib/net)** — `Http1Client`, `Request`,
  `Response`, `ClientConfig` ve TLS yapılandırması.
- **[`stdlib/http2`](/tr/docs/stdlib/http2)** — HTTP/2 çerçeveleme ve HPACK.
- **[Dayanıklılık](/tr/docs/cookbook/resilience)** — yeniden denemeler, devre kesiciler, zaman aşımları.
- **[HTTP sunucusu](/tr/docs/cookbook/http-server)** — sunucu tarafı.
