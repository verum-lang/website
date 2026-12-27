---
title: HTTP/3 istemcisi
description: 'core.net.http3.Http3Client ile QUIC üzerinden HTTP/3 istekleri gönderme ve core.net.h3 ile düşük düzey HTTP/3 ayarlarını, çerçevelemeyi ve istekleri yapılandırma.'
locale: "tr"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/tr/docs/cookbook/h3-client"
---

# HTTP/3 istemcisi {#http-3-client}

Verum iki katmanda HTTP/3 istemci araçları sunar:

- **`core.net.http3.client.Http3Client`** — `QuicConnection` üzerinde uçtan uca saf Verum HTTP/3 istemcisi (RFC 9114 + RFC 9204 QPACK); canlı QUIC sunucularına bağlanmaya ve HTTP/3 istek ile yanıtlarını değiş tokuş etmeye hazırdır.
- **`core.net.h3`** — kurallı tel düzeyi HTTP/3 çerçeveleme (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection` ve bellek içi `core.net.h3.client.H3Client` ön yüzü.

`core.net.http3.error.Http3ErrorCode`, `core.net.h3.error.H3ErrorCode`
türünün doğrudan yeniden dışa aktarımıdır; çerçeve ve `SETTINGS` tel
sabitleri ise `core.net.h3.frame` içinde yaşar.

## Hızlı Başlangıç {#quick-start}

RFC 9114 `H3Settings` ayarlarını yapılandırın, bir `H3Request` oluşturun, bunu QPACK
üstbilgi alanlarına kodlayın ve `parse_request_from_fields` ile geri ayrıştırın:

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## `Http3Client` ile uçtan uca HTTP/3 istekleri {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` bir QUIC bağlantısı kurar
(`config.alpn` boşsa otomatik olarak `"h3"` ALPN'ini ekler), RFC 9114 §6.2
uyarınca üç tek yönlü akışı (`SETTINGS` içeren denetim akışı, QPACK kodlayıcı
ve QPACK kod çözücü) açar ve yeniden kullanılabilir bir istemci tutamacı
döndürür.

İstekleri `client.request(method, &path, &headers, body_slice).await?` ile
gönderin ve `client.close().await?` ile temiz bir şekilde kapatın:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. GET isteği
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. JSON yükü ile POST isteği
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

`Http3Response` yapısını doğrudan genel alanları üzerinden inceleyin:

| Alan | Tür | Açıklama |
| --- | --- | --- |
| `status` | `StatusCode` | Kodu çözülmüş HTTP durumu (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Tel sırasıyla yanıt üstbilgileri (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | `DATA` çerçevelerinden yeniden birleştirilen tam yanıt yükü. |
| `trailers` | `List<HeaderField>` | Varsa `DATA` sonrasında gönderilen artçı üstbilgiler. |

## `Http3Error` ve tel hata kodlarını işleme {#handling-http3error-and-wire-error-codes}

`Http3Client` işlemleri `Result<T, Http3Error>` (`core.net.http3.error`)
döndürür. `Http3Error` varyantları üzerinde eşleme yapın ve `Http3ErrorCode`
değerini RFC 9114 §8.1 ve RFC 9204 §6 sabitleriyle karşılaştırın:

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

`Http3Error` varyantları `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore` ve `Closed`
biçimindedir.

## Düşük düzey `core.net.h3` ayarları, istekler ve çerçeveleme {#low-level-core-net-h3-settings-requests-and-framing}

Özel HTTP/3 durum makineleri oluştururken, QPACK / çerçeve tel kodeklerini
test ederken veya kendi aktarımınız üzerinde `H3Connection` sürerken
doğrudan `core.net.h3` kullanın.

### Alan bölümü sınırı yapılandırma {#configure-a-field-section-limit}

Eşin gönderdiği sıkıştırılmamış alan bölümleri üzerinde 32 KiB'lik bir sınır
duyurun. `H3Settings.defaults()` bu ayarı atlar (`field_section_limit()`
`Maybe.None` döndürür). `0_u64` geçirmek sonlu bir sıfır bayt sınırı duyurur;
`QUIC_VARINT_MAX` (2⁶² − 1) üzerindeki değerler `H3Error.SettingOutOfRange`
döndürür.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

`core.net.h3.client` seçenekler yapısını yapılandırırken döndürülen ayarları
`ClientOptions.default().with_settings(settings)` çağrısına geçirin.
`ClientOptions.default()` boş bir güven deposu (`TrustStore.empty()`),
`[b"h3"]` ALPN'i, 30 saniyelik `idle_timeout`, 10 saniyelik `connect_timeout`
ve `verify_hostname: true` ile başlar; kullanılabilir olduğunda sistem güven
çapalarını yüklemek için `ClientOptions.with_system_trust()` çağrısı yapın.

### Bir `H3Request` oluşturma ve bir `H3Response` inceleme {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` bir HTTPS GET isteği oluşturur. Sahipli bir
`List<Byte>` gövde için `H3Request.post(authority, path, body)` kullanın ve
normal üstbilgiler eklemek için `with_header(name, value)` zincirleyin.
`to_field_list()` önce dört istek sözde üstbilgisini (`:method`, `:scheme`,
`:authority`, `:path`), ardından eklenme sırasıyla normal üstbilgileri yayar.

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

`H3Response` üzerinde `status` bir `UInt16`, `body` bir `List<Byte>` ve
`headers` / `trailers` ise birer `List<QpackHeaderField>` değeridir. Yanıtları
`H3Response.ok(body)` veya `H3Response.status(code)` artı
`.with_header(name, value)` ile oluşturun.

### `H3Client` bellek içi ön yüzü ve sürdürme denetimleri {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client ve core.net.h3.client.H3Client"}

QUIC üzerinden canlı ağ istekleri için `core.net.http3.client.Http3Client`
(yukarıdaki ilk bölüm) kullanın. `core.net.h3.client.H3Client` eş adresini
çözümler ve bellek içi bir `H3Connection.new_client(opts.settings)`
(`authority()`, `peer_addr()` ve `selected_alpn()` yöntemlerini sunar)
hazırlar; ancak QUIC gönder/al aktarım kancaları eş baytlarını değiş tokuş
edecek şekilde bağlanmamıştır — `send`, `get` veya `post` çağırmak
`opts.idle_timeout` dolana kadar bekler ve `H3ClientError.Timeout` döndürür.

:::

`H3Client.connect(url_text, opts).await` bir `https` URL'sini doğrular
(başka herhangi bir şema için `H3ClientError.UnsupportedScheme` döndürür) ve
eş adresini `core.net.dns.resolve_async` üzerinden çözümler (veya köşeli
parantezli bir IPv6 değişmezini doğrudan ayrıştırır).
`H3Client.connect_resumed(url_text, opts, session, early_data).await`
öncelikle `early_data.len()` değerini `session.early_data_limit()` ile
denetler ve `connect` işlevine devretmeden önce taşma durumunda
`H3ClientError.EarlyDataTooLarge` döndürür.

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

## Ayrıca bkz. {#see-also}

- [HTTP/3 modülüne genel bakış](/tr/docs/stdlib/net/http3/) — hata kodları ve bağlantı durum makinesi.
- [HTTP/3 çerçeveleri](/tr/docs/stdlib/net/http3/frames) — tel çerçeve kodlaması ve `SETTINGS` sabitleri.
- [QPACK](/tr/docs/stdlib/net/http3/qpack) — istek ve yanıt üstbilgilerinin nasıl sıkıştırıldığı.
- [QUIC istemcisi](/tr/docs/cookbook/quic-client) — alttaki `QuicConnection` aktarımı.
- [HTTP/3 sunucusu](/tr/docs/cookbook/h3-server) — sunucu karşılığı.
