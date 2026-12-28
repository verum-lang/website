---
title: Server HTTP
description: Bangun server HTTP bertipe dengan perutean Weft, DI konteks, ekstraksi JSON, penutupan anggun, tekanan balik, middleware, dan TLS.
locale: "id"
canonicalId: "cookbook/http-server"
canonicalSha256: "0a31eb66d9ac3a17"
slug: "/id/docs/cookbook/http-server"
---

# Server HTTP {#http-server}

Bangun server HTTP bertipe dengan Weft (`core.net.weft`): perutean
radix-tree, dependensi yang disuntikkan via konteks, ekstraksi dan respons
permintaan JSON, penutupan anggun (*graceful shutdown*), tekanan balik
(*backpressure*), lapisan middleware yang dapat dikomposisikan, serta terminasi
TLS. Lihat [`stdlib/net`](/id/docs/stdlib/net) dan
[`core.net.weft`](/id/docs/stdlib/net/weft/overview).

:::caution{title="Cakupan backend"}

Flag pengurasan (*drain*) atomik bersama tercakup oleh pemeriksaan penerima
interpreter dan native. Hal ini tidak membuktikan keseluruhan siklus hidup
server. Penanganan permintaan, batas waktu, pembatalan, dan pembersihan sumber
daya memerlukan pemeriksaan melalui backend yang dipilih; pembersihan penjaga
(*guard*) native masih belum lengkap. Lihat
[Listener](/id/docs/stdlib/net/weft/listener) dan
[cakupan backend asinkron](/id/docs/stdlib/async).

:::

## Mulai cepat {#quick-start}

Uji fungsi penangan HTTP murni secara langsung melalui `core.net.http.{Request, Response, StatusCode}`
tanpa mengikat port TCP aktif:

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

## Contoh kerja minimum {#minimum-working-example}

`Router` dan `WeftApp` milik Weft menangani kalang koneksi HTTP/1.1,
penguraian permintaan, tenggat waktu header/body, serta batas konkurensi.
Penangan mengimplementasikan `Handler` (atau membungkus klosur dengan
`ClosureHandler.new`), menerima `WeftRequest`, dan mengembalikan
`Result<Response, WeftError>`:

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

Saat Anda membutuhkan kalang accept TCP mentah kustom alih-alih `WeftApp`,
perhatikan bahwa `TcpListener.bind` bersifat **sinkron**
(`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`),
sedangkan `listener.accept_async().await` bersifat asinkron:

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

`nursery` membungkus kalang accept sehingga setiap tugas koneksi yang
dijalankan selesai sebelum `raw_accept_loop` kembali. Lihat
[cookbook/nursery](/id/docs/cookbook/nursery).

## Perutean (Routing) {#routing}

Gunakan `core.net.weft.router.Router` untuk jalur statis, parameter jalur
bertipe (`:id`), wildcard ekor (`*rest`), sub-router bersarang (`.nest`),
dan cadangan (`.fallback`). `WeftRequest` mengekspos field publik (`method`,
`path`, `raw_query`, `headers`, `body`, `path_params`, `peer_addr`) serta
pengakses (`path_param`, `path_param_int`, `query_param`, `header`,
`body_bytes`, `body_text`):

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

Saat menggunakan `Router.get("/users/:id", handler)`, router mengisi
`req.path_params` secara otomatis sehingga penangan dapat langsung membaca
bilangan bulat yang diurai melalui `req.path_param_int(&"id")` atau
`core.net.weft.handler.path_int(&mut req, &"id")`.

## Respons JSON dengan literal bertag {#json-responses-with-tagged-literals}

Konteks standar `Database` mengekspos permukaan SQL minimal (`query`,
`execute`, `begin`, `commit`, `rollback`, `is_connected`). `Database.query`
mengembalikan `Result<QueryResult, Text>`, dengan baris-barisnya berada
dalam `result.rows`:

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
mount core.encoding.json;
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{WeftError};
mount core.net.weft.response_ext.{resp_json};

async fn handle_get_user(id: Int) -> Result<Response, WeftError>
    using [Database]
{
    let maybe_user = find_user(id).map_err(|msg| WeftError.Internal(msg))?;
    match maybe_user {
        Maybe.Some(u) => {
            let doc = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """;
            Result.Ok(resp_json(json.stringify(&doc)))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""` menginterpolasi `${...}` dengan penyambungan yang aman
dari injeksi — validator JSON membedakan posisi nilai dari posisi kunci.
Lihat
[language/tagged-literals](/id/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Penguraian permintaan {#request-parsing}

### Parameter kueri {#query-parameters}

`WeftRequest.query_param(&name)` mengembalikan `Maybe<Text>` dengan
dekode persen telah diterapkan. Karena `Text.parse_int()` mengembalikan
`Result<Int, ParseError>`, konversikan ke `Maybe<Int>` dengan `.ok()` di
dalam `.and_then(...)`:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### Badan JSON {#json-body}

`WeftRequest` menyimpan langsung badan yang telah disangga
(`req.body_bytes()` / `req.body_text()`). Anda dapat mengurai bita mentah
menjadi `JsonValue` dengan `core.encoding.json.decode_bytes` setelah
menerapkan batas ukuran, atau menggunakan ekstraktor `Json<T>` lima-gerbang
milik Weft (`core.net.weft.json_extractor.extract_json`) yang memeriksa
`Content-Type` (`415`), ukuran badan (`413`), keabsahan UTF-8 (`400`),
sintaks JSON (`400`), dan `JsonDeserialize<T>` / penyempurnaan (`422`):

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

Saat menggunakan ekstraktor bertipe milik Weft, implementasikan
`JsonDeserialize<T>` untuk tipe muatan Anda lalu panggil
`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`
— setiap `JsonExtractError` langsung dikonversi menjadi respons HTTP
melalui `.into_response()`.

:::note{title="Pembangun respons dan pembantu header"}

`core.net.http.Response` mengekspos field privat di balik pengakses
(`status_code()`, `http_version()`, `headers()`, `body_bytes()`,
`body_text()`, `into_body()`) dan pembangun berantai:
`Response.new(StatusCode.ok())`, `.status(code)`, `.header(name, value)`,
`.with_headers(headers)`, serta `.body(bytes)`.

Konstruktor `StatusCode` bernama adalah `ok()`, `created()`,
`no_content()`, `bad_request()`, `unauthorized()`, `forbidden()`,
`not_found()`, dan `internal_server_error()`; kode sembarang menggunakan
`StatusCode.new(code)`.

Untuk respons ringkas, `core.net.weft.response_ext` mengekspor fungsi bebas:
`resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_with_header`,
`resp_with_body_text`, dan `resp_with_body_bytes`. `resp_json(body: Text)`
menetapkan `content-type: application/json` dan `content-length` untuk
`Text` JSON yang sudah diserialisasi (misalnya dari `json.stringify(&value)`
pada `JsonValue` atau literal `json#"""..."""`).

:::

### Pembacaan header {#header-reading}

`Headers.get(&self, name: &Text)` melakukan pencarian tidak peka huruf
besar-kecil dan menerima `&Text`. Gunakan `req.header(&name)` atau
`req.headers.get(&name)`:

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

## Penutupan anggun {#graceful-shutdown}

Di Linux dan macOS, sebuah server dapat menunggu `SIGINT` atau `SIGTERM`
sembari kalang accept-nya berjalan. Pilih kedua sinyal tersebut secara
eksplisit jika `SIGHUP` harus tetap berarti "muat ulang konfigurasi":

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Jalankan `server_stop_signal()` bersama kalang accept. Untuk `Server<H>`
milik Weft, panggil `server.begin_drain()` guna berhenti menerima koneksi
dan membubuhkan `Connection: close` pada koneksi keep-alive, atau
`server.shutdown()` guna menguras dan membatalkan `CancellationToken`
bersama. Untuk kalang TCP kustom, pasangkan
`core.net.shutdown.GracefulShutdown` (`shutdown.initiate()`, penjaga
`shutdown.track()` per koneksi, dan `shutdown.wait_drained(timeout).await`)
dengan future sinyal. Lihat
[referensi langganan sinyal](../stdlib/signal.md).

## Tekanan balik {#backpressure}

Di Weft, `WeftApp.with_max_connections` mengonfigurasi batas konkurensi
global (bawaan `10_000`) dan `ListenerConfig.with_per_ip_max`
mengonfigurasi batas per-IP mitra (bawaan `100`), sementara
`ConcurrencyLimitLayer` (`core.net.weft.backpressure`) membatasi
pemanggilan penangan aktif dengan pelepasan beban fail-fast
`503 Service Unavailable`.

Dalam kalang accept asinkron kustom, gunakan
`core.async.semaphore.AsyncSemaphore` (padanan asinkron untuk
`core.sync.semaphore.Semaphore` yang memblokir utas).
`AsyncSemaphore.acquire().await` mengembalikan
`Result<SemaphorePermit, SemaphoreError>`:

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

Dengan 1.000 izin, koneksi ke-1.001 menunggu di antrean dengar TCP hingga
tugas yang sedang aktif selesai dan melepaskan `SemaphorePermit`-nya.

## Middleware {#middleware}

Weft mengekspresikan middleware sebagai transformator `Layer<Inner>` yang
dapat dikomposisikan dan dirangkai dengan `ServiceBuilder`
(`core.net.weft.service`). Setiap `Layer` membungkus `Handler` dalam dan
mengembalikan `Handler` baru:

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

Untuk rantai middleware bergaya kelanjutan (continuation-style),
`core.net.weft.handler` juga mendefinisikan protokol `Middleware`
(`async fn call(&self, req: WeftRequest, next: Next) -> Response`) dan
kelanjutan afine `Next` (`Next.new(...)`, `Next.from_handler(handler)`,
`next.call(req).await`). Saat mencatat respons di dalam middleware kustom,
baca kode status melalui `resp.status_code().code()`.

## TLS {#tls}

Konfigurasikan TLS server dengan `TlsConfig.server()` (`core.net.tls`),
memuat kredensial PEM dengan `core.io.file.read_to_string_async` (atau
`core.io.file.read_to_string` / `core.io.fs.read_to_string` yang sinkron)
lalu mengurainya dengan `Certificate.from_pem` dan `PrivateKey.from_pem`:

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

Teruskan `tls_config` langsung ke `server.serve_tls(tls_config).await?`
milik Weft untuk melayani HTTPS melalui pendengar Weft standar, atau panggil
`acceptor.accept(stream).await?` dalam kalang accept kustom guna memperoleh
`TlsStream`.

## Pengujian {#tests}

Konstruksikan nilai `WeftRequest` secara langsung dalam pengujian, suntikkan
konteks tiruan (mock) dengan `provide`, dan periksa respons melalui
pengakses publiknya (`status_code().code()` dan `body_bytes()`):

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

## Daftar periksa produksi {#production-checklist}

| Aspek | Yang harus dilakukan |
| --- | --- |
| **Tekanan balik** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, atau `AsyncSemaphore.new(max)` pada kalang kustom. |
| **Batas baca** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)`, atau pemeriksaan eksplisit `req.body_bytes().len()`. |
| **Batas waktu** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer`, dan `core.async.timeout(...)` di sekitar I/O hulu. |
| **Penutupan anggun** | Tangkap `Signal.Int` / `Signal.Term` → `server.shutdown()` (atau `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` atau `TlsAcceptor.from_config(...)`. |
| **Metrik** | Bungkus router dengan `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`) atau catat `Metrics.histogram(...)` / `Metrics.increment(...)` kustom. |
| **Pelacakan & pencatatan** | `TracingLayer.named("...")` untuk propagasi `traceparent` W3C dan `Logger.info(f"...")` untuk log terstruktur. |
| **Autentikasi** | `Layer<H>` kustom atau `SpiffeAuthLayer` sebelum perutean. |
| **Pembatasan laju** | `RateLimitLayer` (`core.net.weft.backpressure`) atau `KeyedRateLimiter` di [cookbook/resilience](/id/docs/cookbook/resilience). |

## Lihat juga {#see-also}

- **[`stdlib/net`](/id/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/id/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder`, dan lapisan bawaan.
- **[Server HTTP/3](/id/docs/cookbook/h3-server)** — melayani aplikasi Weft melalui QUIC dan HTTP/3.
- **[Nursery](/id/docs/cookbook/nursery)** — penutupan terstruktur.
- **[Resilience](/id/docs/cookbook/resilience)** — coba ulang, pemutus sirkuit, pembatas laju berkunci.
- **[TCP](/id/docs/cookbook/tcp)** — lapisan soket dasar.
- **[Literal Bertag](/id/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[Klien HTTP](/id/docs/cookbook/http-client)** — pasangannya.
- **[tutorials/http-service](/id/docs/tutorials/http-service)** — panduan langkah demi langkah membangun layanan nyata.
