---
title: "HTTP sunucusu"
description: "Weft yönlendirmesi, bağlam bağımlılık enjeksiyonu (DI), JSON çıkarma, zarif kapanma, geri basınç, ara katman ve TLS ile tür güvenli bir HTTP sunucusu oluşturun."
locale: "tr"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/tr/docs/cookbook/http-server"
---

# HTTP sunucusu {#http-server}

Weft (`core.net.weft`) ile tür güvenli bir HTTP sunucusu oluşturun: radix
ağacı yönlendirmesi, bağlamla enjekte edilen bağımlılıklar, JSON istek
çıkarma ve yanıtları, zarif kapanma (graceful shutdown), geri basınç,
birleştirilebilir ara katman (middleware) katmanları ve TLS sonlandırma.
Bkz. [`stdlib/net`](/tr/docs/stdlib/net) ve
[`core.net.weft`](/tr/docs/stdlib/net/weft/overview).

:::caution{title="Arka uç kapsamı"}

Paylaşılan atomik boşaltma (drain) bayrağı, yorumlayıcı ve yerel (native)
alıcı denetimleriyle kapsanmaktadır. Bu, sunucu yaşam döngüsünün tamamını
doğrulamaz. İstek işleme, zaman aşımları, iptal ve kaynak temizliği seçilen
arka uç üzerinden denetlenmelidir; yerel koruma (guard) temizliği hâlâ
eksiktir. Bkz. [Listener](/tr/docs/stdlib/net/weft/listener) ve
[asenkron arka uç kapsamı](/tr/docs/stdlib/async).

:::

## Hızlı Başlangıç {#quick-start}

Canlı bir TCP portu bağlamadan saf bir HTTP işleyici işlevini doğrudan
`core.net.http.{Request, Response, StatusCode}` üzerinden test edin:

```verum
mount core.net.http.{Method, Request, Response, StatusCode};

fn health_handler(req: Request) -> Response {
    let (_, url, _, _, _) = req.into_parts();
    if url == "/health" {
        Response.new(StatusCode.ok())
    } else {
        Response.new(StatusCode.not_found())
    }
}

fn main() {
    let ok_resp = health_handler(Request.new(Method.Get, "/health"));
    assert_eq(ok_resp.status_code(), StatusCode.ok());
    assert(ok_resp.status_code().is_success());

    let miss_resp = health_handler(Request.new(Method.Get, "/missing"));
    assert_eq(miss_resp.status_code(), StatusCode.not_found());
    assert(miss_resp.status_code().is_client_error());
    print(f"http-server ok: {ok_resp.status_code().code()} / {miss_resp.status_code().code()}");
}
```

## Minimal çalışan örnek {#minimum-working-example}

Weft'in `Router` ve `WeftApp` yapıları HTTP/1.1 bağlantı döngüsünü, istek
ayrıştırmayı, üstbilgi/gövde son tarihlerini ve eşzamanlılık sınırlarını
yönetir. İşleyiciler `Handler` protokolünü uygular (veya bir kapanışı
`ClosureHandler.new` ile sarmalar), bir `WeftRequest` alır ve
`Result<Response, WeftError>` döndürür:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.router.{Router};

type PingHandler is {};

implement Handler for PingHandler {
    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong\n"))
    }
}

async fn serve() -> Result<(), Text> {
    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("OK\n"))))
        .get("/ping", PingHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let server = WeftApp.new(router)
        .with_max_connections(1_000)
        .bind("0.0.0.0:8080")?;

    server.serve().await
}
```

`WeftApp` yerine özel bir ham TCP kabul döngüsüne ihtiyaç duyduğunuzda,
`TcpListener.bind` işlevinin **eşzamanlı (senkron)**
(`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`),
`listener.accept_async().await` çağrısının ise eşzamansız (asenkron)
olduğuna dikkat edin:

```verum
mount core.context.standard.{Logger};
mount core.io.{IoError};
mount core.net.addr.{SocketAddr};
mount core.net.tcp.{TcpListener, TcpStream};

async fn raw_accept_loop() -> Result<(), IoError> using [Logger] {
    let listener = TcpListener.bind("0.0.0.0:8080")?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle_raw_connection(stream, peer);
        }
    }
    Result.Ok(())
}
```

`nursery`, kabul döngüsünü sarmalar; böylece `raw_accept_loop` dönmeden
önce başlatılan tüm bağlantı görevleri tamamlanır. Bkz.
[cookbook/nursery](/tr/docs/cookbook/nursery).

## Yönlendirme {#routing}

Statik yollar, türlendirilmiş yol parametreleri (`:id`), sondaki jokerler
(`*rest`), iç içe alt yönlendiriciler (`.nest`) ve geri dönüşler (`.fallback`)
için `core.net.weft.router.Router` kullanın. `WeftRequest`, açık alanlar
(`method`, `path`, `raw_query`, `headers`, `body`, `path_params`, `peer_addr`)
ve erişimciler (`path_param`, `path_param_int`, `query_param`, `header`,
`body_bytes`, `body_text`) sunar:

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_json, resp_text};

async fn route(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    match (req.method, req.path.as_str()) {
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        (Method.Get, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`Router.get("/users/:id", handler)` kullanıldığında yönlendirici
`req.path_params` alanını otomatik olarak doldurur; böylece işleyiciler
ayrıştırılmış tamsayıyı doğrudan `req.path_param_int(&"id")` veya
`core.net.weft.handler.path_int(&mut req, &"id")` üzerinden okuyabilir.

## Etiketli değişmezlerle JSON yanıtları {#json-responses-with-tagged-literals}

Standart `Database` bağlamı minimal bir SQL yüzeyi sunar (`query`,
`execute`, `begin`, `commit`, `rollback`, `is_connected`). `Database.query`
çağrısı, satırları `result.rows` içinde bulunan `Result<QueryResult, Text>`
döndürür:

```verum
mount core.context.standard.{Database, QueryResult, QueryRow};

fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let result: QueryResult = Database.query(
        "SELECT id, name, email FROM users WHERE id = $1",
        [f"{id}"],
    )?;
    Result.Ok(result.rows.first().map(User.from_row))
}
```

```verum
mount core.context.standard.{Database};
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{WeftError};

async fn handle_get_user(id: Int) -> Result<Response, WeftError>
    using [Database]
{
    let maybe_user = find_user(id).map_err(|msg| WeftError.Internal(msg))?;
    match maybe_user {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""`, `${...}` ara değerlemesini enjeksiyon güvenli ekleme
ile gerçekleştirir — JSON doğrulayıcısı değer konumlarını anahtar
konumlarından ayırt eder. Bkz.
[language/tagged-literals](/tr/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## İstek ayrıştırma {#request-parsing}

### Sorgu parametreleri {#query-parameters}

`WeftRequest.query_param(&name)`, yüzde kod çözmesi (percent-decoding)
uygulanmış bir `Maybe<Text>` döndürür. `Text.parse_int()` sonucu
`Result<Int, ParseError>` döndürdüğü için `.and_then(...)` içinde `.ok()`
ile `Maybe<Int>` değerine dönüştürün:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### JSON gövdesi {#json-body}

Bir `WeftRequest`, arabelleğe alınmış gövdesini doğrudan tutar
(`req.body_bytes()` / `req.body_text()`). Boyut sınırı uyguladıktan sonra
ham baytları `core.encoding.json.decode_bytes` ile bir `JsonValue` değerine
ayrıştırabilir ya da Weft'in `Content-Type` (`415`), gövde boyutu (`413`),
UTF-8 geçerliliği (`400`), JSON sözdizimi (`400`) ve `JsonDeserialize<T>` /
iyileştirmeleri (`422`) denetleyen beş geçitli `Json<T>` çıkarıcısını
(`core.net.weft.json_extractor.extract_json`) kullanabilirsiniz:

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_bad_request, resp_json};

async fn handle_create_user(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    let body = req.body_bytes();
    if body.len() > 64 * 1024 {
        return Result.Ok(resp_bad_request());
    }
    let doc = json.decode_bytes(body)
        .map_err(|e| WeftError.BadRequest(f"{e}"))?;
    let payload = CreateUserRequest.from_json(&doc)
        .map_err(|msg| WeftError.BadRequest(msg))?;
    let user = create_user(&payload)
        .map_err(|msg| WeftError.Internal(msg))?;
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
```

Weft'in türlendirilmiş çıkarıcısını kullanırken yük türünüz için
`JsonDeserialize<T>` uygulayın ve
`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`
çağrısı yapın — herhangi bir `JsonExtractError`, `.into_response()`
aracılığıyla doğrudan bir HTTP yanıtına dönüşür.

:::note{title="Yanıt oluşturucuları ve üstbilgi yardımcıları"}

`core.net.http.Response`, erişimcilerin (`status_code()`, `http_version()`,
`headers()`, `body_bytes()`, `body_text()`, `into_body()`) ardında özel
alanlar ve zincirlenebilir oluşturucular sunar: `Response.new(StatusCode.ok())`,
`.status(code)`, `.header(name, value)`, `.with_headers(headers)` ve
`.body(bytes)`.

Adlandırılmış `StatusCode` kurucuları `ok()`, `created()`, `no_content()`,
`bad_request()`, `unauthorized()`, `forbidden()`, `not_found()` ve
`internal_server_error()` şeklindedir; keyfi kodlar `StatusCode.new(code)`
kullanır.

Özlü yanıtlar için `core.net.weft.response_ext` şu serbest işlevleri dışa
aktarır: `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
`resp_not_found`, `resp_bad_request`, `resp_internal_error`,
`resp_with_header`, `resp_with_body_text` ve `resp_with_body_bytes`.
`resp_json(body: Text)`, önceden serileştirilmiş bir JSON dizgesi için
(örneğin `json.stringify(&value)` veya bir `json#"""..."""` değişmezinden)
`content-type: application/json` ve `content-length` üstbilgilerini ayarlar.

:::

### Başlık okuma {#header-reading}

`Headers.get(&self, name: &Text)` büyük/küçük harfe duyarsız arama yapar ve
`&Text` alır. `req.header(&name)` veya `req.headers.get(&name)` kullanın:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.handler.{WeftRequest};

fn extract_bearer_token(req: &WeftRequest) -> Result<Text, Response> {
    let _ua = req.headers.get(&"user-agent").unwrap_or(&"unknown");
    let raw = match req.headers.get(&"authorization") {
        Maybe.Some(h) => h,
        Maybe.None => return Result.Err(Response.new(StatusCode.unauthorized())),
    };
    match raw.strip_prefix(&"Bearer ") {
        Maybe.Some(token) => Result.Ok(token),
        Maybe.None => Result.Err(Response.new(StatusCode.unauthorized())),
    }
}
```

## Zarif kapanma {#graceful-shutdown}

Linux ve macOS üzerinde bir sunucu, kabul döngüsü çalışırken `SIGINT` veya
`SIGTERM` sinyallerini bekleyebilir. `SIGHUP` sinyalinin "yapılandırmayı
yeniden yükle" anlamına gelmeye devam etmesi gerekiyorsa bu iki sinyali
açıkça seçin:

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

`server_stop_signal()` işlevini kabul döngüsüyle eşzamanlı çalıştırın.
Weft'in `Server<H>` yapısı için kabul etmeyi durdurup keep-alive
bağlantılarına `Connection: close` damgalamak üzere `server.begin_drain()`
çağırın ya da boşaltıp paylaşılan `CancellationToken` belirtecini iptal
etmek için `server.shutdown()` çağırın. Özel TCP döngüleri için
`core.net.shutdown.GracefulShutdown` yapısını (`shutdown.initiate()`, bağlantı
başına `shutdown.track()` korumaları ve `shutdown.wait_drained(timeout).await`)
sinyal geleceğiyle eşleştirin. Bkz.
[sinyal aboneliği başvurusu](../stdlib/signal.md).

## Geri basınç {#backpressure}

Weft'te `ListenerConfig`, hem küresel bir eşzamanlılık sınırını
(`with_max_connections`, varsayılan `10_000`) hem de eş IP başına bir sınırı
(`with_per_ip_max`, varsayılan `100`) zorunlu kılarken;
`ConcurrencyLimitLayer` (`core.net.weft.backpressure`), işlenmekte olan
işleyici çağrılarını hızlı-başarısız `503 Service Unavailable` yük atmasıyla
sınırlar.

Özel bir asenkron kabul döngüsünde `core.async.semaphore.AsyncSemaphore`
kullanın (iş parçacığını engelleyen `core.sync.semaphore.Semaphore`
yapısının asenkron karşılığı). `AsyncSemaphore.acquire().await` çağrısı
`Result<SemaphorePermit, SemaphoreError>` döndürür:

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.net.tcp.{TcpListener};

async fn bounded_accept(listener: &TcpListener) -> Result<(), Text> {
    let sem = AsyncSemaphore.new(1_000);

    nursery {
        loop {
            let (stream, peer) = listener.accept_async().await.map_err(|e| f"{e}")?;
            let permit = sem.acquire().await.map_err(|e| f"{e}")?;
            spawn {
                let _permit = permit;
                let _ = handle_raw_connection(stream, peer).await;
            };
        }
    }
    Result.Ok(())
}
```

1.000 izinle, 1.001. bağlantı etkin bir görev bitip `SemaphorePermit`
iznini bırakana kadar TCP dinleme kuyruğunda (backlog) bekler.

## Ara katman {#middleware}

Weft, ara katmanı `ServiceBuilder` (`core.net.weft.service`) ile
zincirlenen birleştirilebilir `Layer<Inner>` dönüştürücüleri olarak ifade
eder. Her `Layer` içteki bir `Handler`ı sarmalar ve yeni bir `Handler`
döndürür:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};

type BearerAuthLayer is {};

public type BearerAuthHandler<H> is {
    inner: H,
};

implement<H: Handler<Error = WeftError>> Layer<H> for BearerAuthLayer {
    type Wrapped = BearerAuthHandler<H>;

    fn wrap(&self, inner: H) -> BearerAuthHandler<H> {
        BearerAuthHandler { inner: inner }
    }
}

implement<H: Handler<Error = WeftError>> Handler for BearerAuthHandler<H> {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        match req.headers.get(&"authorization") {
            Maybe.Some(h) if validate_token(h) => self.inner.handle(req).await,
            _ => Result.Ok(Response.new(StatusCode.unauthorized())),
        }
    }
}

async fn serve_with_middleware(router: Router) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let app = ServiceBuilder.new(router)
        .layer(&BearerAuthLayer {})
        .layer(&TimeoutLayer.secs(30))
        .layer(&ConcurrencyLimitLayer.new(1_000))
        .layer(&RateLimitLayer.new(5_000, 500))
        .layer(&TracingLayer.named("users-api"))
        .layer(&metrics_layer)
        .build();

    WeftApp.new(app).bind("0.0.0.0:8080")?.serve().await
}
```

Süreklilik (continuation) tarzı ara katman zincirleri için
`core.net.weft.handler` ayrıca `Middleware` protokolünü
(`async fn call(&self, req: WeftRequest, next: Next) -> Response`) ve
afin `Next` sürekliliğini (`Next.new(...)`, `Next.from_handler(handler)`,
`next.call(req).await`) tanımlar. Özel ara katman içinde yanıtları
günlüklerken durum kodunu `resp.status_code().code()` ile okuyun.

## TLS {#tls}

Sunucu TLS yapılandırmasını `TlsConfig.server()` (`core.net.tls`) ile
yapın; PEM kimlik bilgilerini `core.io.file.read_to_string_async` (veya
senkron `core.io.file.read_to_string` / `core.io.fs.read_to_string`) ile
yükleyin ve bunları `Certificate.from_pem` ile `PrivateKey.from_pem`
üzerinden ayrıştırın:

```verum
mount core.io.file.{read_to_string_async};
mount core.net.tls.{TlsAcceptor, TlsConfig, TlsVersion};
mount core.security.x509.credential.{Certificate, PrivateKey};

async fn build_tls_acceptor() -> Result<(TlsConfig, TlsAcceptor), Text> {
    let cert_pem = read_to_string_async(&"/etc/tls/cert.pem").await.map_err(|e| f"{e}")?;
    let key_pem  = read_to_string_async(&"/etc/tls/key.pem").await.map_err(|e| f"{e}")?;

    let cert = Certificate.from_pem(&cert_pem).map_err(|e| f"{e}")?;
    let key  = PrivateKey.from_pem(&key_pem).map_err(|e| f"{e}")?;

    let tls_config = TlsConfig.server()
        .with_identity(cert, key)
        .with_min_version(TlsVersion.Tls12)
        .with_alpn(["h2", "http/1.1"]);

    let acceptor = TlsAcceptor.from_config(tls_config.clone());
    Result.Ok((tls_config, acceptor))
}
```

Standart Weft dinleyicisi üzerinden HTTPS sunmak için `tls_config`
değerini doğrudan Weft'in `server.serve_tls(tls_config).await?` yöntemine
geçin veya bir `TlsStream` elde etmek için özel bir kabul döngüsünde
`acceptor.accept(stream).await?` çağırın.

## Testler {#tests}

Testlerde doğrudan `WeftRequest` değerleri oluşturun, `provide` ile sahte
bağlamlar enjekte edin ve yanıtları açık erişimcileri üzerinden
(`status_code().code()` ve `body_bytes()`) inceleyin:

```verum
mount core.collections.list.{List};
mount core.context.standard.{Database, Logger};
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = WeftRequest.new(Method.Get, "/health", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 200);
        assert_eq(resp.body_bytes(), "OK\n".as_bytes());
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = WeftRequest.new(Method.Get, "/users/999", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 404);
    }
}
```

## Üretim denetim listesi {#production-checklist}

| Konu | Ne yapmalı |
| --- | --- |
| **Geri basınç** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, veya özel döngülerde `AsyncSemaphore.new(max)`. |
| **Okuma sınırları** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)`, veya açık `req.body_bytes().len()` denetimleri. |
| **Zaman aşımları** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer` ve yukarı akış G/Ç çevresinde `core.async.timeout(...)`. |
| **Zarif kapanma** | `Signal.Int` / `Signal.Term` yakalayın → `server.shutdown()` (veya `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` veya `TlsAcceptor.from_config(...)`. |
| **Metrikler** | Yönlendiriciyi `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`) ile sarmalayın veya özel `Metrics.histogram(...)` / `Metrics.increment(...)` kaydedin. |
| **İzleme ve günlükleme** | W3C `traceparent` yayılımı için `TracingLayer.named("...")` ve yapılandırılmış günlükler için `Logger.info(f"...")`. |
| **Kimlik doğrulama** | Yönlendirme öncesinde özel `Layer<H>` veya `SpiffeAuthLayer`. |
| **Hız sınırlama** | `RateLimitLayer` (`core.net.weft.backpressure`) veya [cookbook/resilience](/tr/docs/cookbook/resilience) içindeki `KeyedRateLimiter`. |

## Ayrıca bakınız {#see-also}

- **[`stdlib/net`](/tr/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/tr/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` ve yerleşik katmanlar.
- **[HTTP/3 sunucusu](/tr/docs/cookbook/h3-server)** — QUIC ve HTTP/3 üzerinden Weft uygulamaları sunma.
- **[Nursery](/tr/docs/cookbook/nursery)** — yapılandırılmış kapanma.
- **[Dayanıklılık](/tr/docs/cookbook/resilience)** — yeniden deneme, devre kesici, anahtarlı hız sınırlayıcı.
- **[TCP](/tr/docs/cookbook/tcp)** — alttaki soket katmanı.
- **[Etiketli Değişmezler](/tr/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[HTTP istemcisi](/tr/docs/cookbook/http-client)** — istemci karşılığı.
- **[tutorials/http-service](/tr/docs/tutorials/http-service)** — gerçek bir hizmetin adım adım inşası.
