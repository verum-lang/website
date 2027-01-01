---
sidebar_position: 1
title: "Weft — kerangka kerja server yang dapat diverifikasi"
description: "Service / Layer / Handler / Router, transport, rute bertipe penyempurnaan, integrasi supervisor, simulasi deterministik, filter WASM, dan identitas SPIFFE."
status: partial
status_detail: "Payung core-tests/net/weft dan suite submodul khusus (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) lulus di bawah interpreter; penyajian listener/penghentian native ujung-ke-ujung dan paritas AOT memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/id/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Kerangka Kerja Server Weft {#core-net-weft-weft-server-framework}

Weft (**Ring 5 — domain** di `core/rings.toml`) adalah kerangka kerja server
HTTP dan middleware bertipe milik Verum. Kerangka kerja ini memadukan
pipeline `Service`/`Layer` yang dapat dikomposisikan dan perutean pohon-radiks
dengan validasi path berpemeriksa-predikat (`refined_routes`), autentikasi
SPIFFE JWT-SVID dan X.509-SVID murni-Verum (`spiffe`), properti
komputasional yang disimpulkan kompilator pada middleware, supervisi bergaya
OTP (`core.runtime.supervisor`), serta pipeline per koneksi yang sadar-pembatalan
dengan batas waktu permintaan bercakupan-nurseri (`core.net.weft.timeout`).

:::caution{title="Cakupan listener dan penghentian"}
Kontrol interpreter dan native yang terfokus mempertahankan keadaan tersimpan melalui `Shared<AtomicBool>` dan `Shared<AtomicInt>`. Pemeriksaan atomik ini tidak membuktikan siklus hidup listener, pembatalan, atau penghentian yang lengkap.

Kontrol HTTP interpreter mencakup respons biner, tenggat header, dan pembatalan sebelum pembacaan. Masa hidup penjaga mutex masih belum lengkap, dan propagasi pembatalan native serta penyajian ujung-ke-ujung memerlukan validasi terpisah. Perlakukan API di bawah ini sebagai kontrak yang tunduk pada batasan tersebut; lihat [cakupan backend asinkron](/id/docs/stdlib/async#backend-coverage) dan [masa hidup penjaga](/id/docs/language/async-concurrency#mutex-rwlock).
:::

## Memilih komponen Weft {#choosing-a-weft-component}

| Kebutuhan | Submodul | API utama |
| --- | --- | --- |
| Merutekan metode HTTP, parameter path, prefiks bersarang, dan fallback | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Memvalidasi parameter path terhadap penyempurnaan waktu-kompilasi/runtime | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Membangun handler bertipe, ekstraktor, dan muatan respons | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Menyusun lapisan middleware, batas waktu, dan pelepasan beban | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| Mengautentikasi beban kerja dengan SPIFFE JWT-SVID / X.509-SVID | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Mengekspos uji keaktifan/kesiapan dan telemetri | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Menguji server secara deterministik tanpa soket nyata atau jam dinding | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Piramida arsitektural {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APLIKASI          kode pengguna: handler, DI, bisnis    |
+-------------------------------------------------------------+
| L5  HANDLER / EKSTRAK async fn(...) using [...] + ekstraktor|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOKOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  KONEKSI           Transport + FSM + CancellationToken   |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REAKTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISI         pohon-supervisor membungkus L0..L5    |
+-------------------------------------------------------------+
```

Supervisi (`S`) bersifat ortogonal: simpul mana pun dari L0 (reaktor) hingga
L6 (aplikasi) dapat menjadi anak tersupervisi dari pohon OTP yang
dideklarasikan dalam `fn main()`.

## Peta modul {#module-map}

Semua submodul di bawah diekspor ulang dari payung `core.net.weft` (bersama
`core.net.http.{Response, StatusCode, Method, Headers, Version}`):

### Modul permintaan, perutean & pipeline inti {#core-request-routing-pipeline-modules}

| Submodul | Halaman khusus | Tipe & fungsi kunci |
| --- | --- | --- |
| `core.net.weft.service` | [Service & Layer](./service) | `Service<Req, Resp>`, `Permit` afin, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Model galat](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Handler & ekstraktor](./handler) | `WeftRequest`, `Handler`, `Middleware`, `Next` afin, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Router](./router) | `Router` pohon-radiks: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Rute penyempurnaan](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Transport](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, implementasi konkret `TcpStream` |
| `core.net.weft.connection` | [Connection](./connection) | `ConnectionConfig`, `ConnError`, pipeline keep-alive / chunked HTTP/1.1 (`serve_http1`) |
| `core.net.weft.listener` | [Listener](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Tekanan balik](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Tekanan balik](./backpressure) | `AdaptiveConcurrencyLayer` (algoritma Vegas) |
| `core.net.weft.spiffe` | [Identitas SPIFFE](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Pengujian simulasi](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Modul aplikasi, protokol, telemetri & sumber daya {#application-protocol-telemetry-resource-modules}

| Submodul | Peran | API publik kunci |
| --- | --- | --- |
| `core.net.weft.app` | Pembangun aplikasi tersupervisi | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Pembangun respons | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Ekstraksi JSON bertipe | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Tenggat waktu permintaan | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | Penyajian TLS 1.3 | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` di atas `core.net.tls` |
| `core.net.weft.http2` | HTTP/2 teks-biasa / pembingkaian | `Http2Limits` (batas Rapid-Reset), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (kerangka h2c prior-knowledge; saat ini membalas `501`) |
| `core.net.weft.http3` / `h3` | Penyajian HTTP/3 & QUIC | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | Pertahanan replay 0-RTT | `ZeroRttGateLayer` (`ZeroRttPolicy.SafeMethodsOnly` secara bawaan: menerima metode aman, menolak permintaan early-data non-aman dengan HTTP 425; `RejectAll` menolak semua) |
| `core.net.weft.websocket` | Server WebSocket | Jabat tangan RFC 6455, perakitan ulang lanjutan, PONG otomatis, Close-echo, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | RPC kompatibel Connect / gRPC | 17 kode status dengan pemetaan HTTP, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Uji keaktifan & kesiapan | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Pelacakan terdistribusi | Propagasi Konteks Pelacakan W3C, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Metrik & ekspor OTLP | Registri teks Prometheus, metrik RPS / latensi / koneksi standar, pengekspor dorong OTLP/HTTP+JSON |
| `core.net.weft.arena_pool` | Sewa arena per permintaan | `ArenaPool.acquire()` -> `ArenaLease` RAII yang mengatur ulang dan memajukan generasi CBGR saat di-drop |
| `core.net.weft.bufpool` | Lempeng byte slot-tetap | `BufferPool`, `BufferHandle` afin, `build_iovecs()`, registrasi buffer-tetap `io_uring` Linux opsional |
| `core.net.weft.io_uring_accept` | Pemilihan strategi accept | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | Hook filter WebAssembly | `WasmFilter.load_from_bytes` memvalidasi panjang header serta magic Wasm dan meneruskan permintaan; eksekusi modul dan batas sumber daya belum tersedia |

Untuk primitif ketahanan proksi terbalik (`UpstreamPool`, `ActiveHealthChecker`,
`LbPool`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter`), lihat
[`core.net.proxy`](/id/docs/stdlib/proxy).

## Keaktifan dan kesiapan (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` mengembalikan handler keaktifan dan kesiapan.
Keaktifan mengembalikan HTTP 200 dengan isi `ok`. Kesiapan mengembalikan
HTTP 200 ketika setiap `ReadinessCheck` terdaftar (`is_ready()`, `name()`)
lulus dan setiap token penghentian terikat masih aktif; jika tidak, ia
mengembalikan HTTP 503 berisi nama dan status setiap pemeriksaan sesuai urutan
pendaftaran (diawali `draining=true` selama penghentian).

`readiness.add(check)` mendaftarkan ketergantungan (mutex dilepaskan sebelum
melakukan polling pemeriksaan agar uji yang tertunda tidak memblokir
pendaftaran). `clone_handle()` berbagi keadaan, dan
`bind_to_shutdown(&token)` segera mulai mengamati `token`.

## Mulai cepat {#quick-start}

Konstruksikan respons bertipe, validator path penyempurnaan, dan lapisan middleware dalam-proses tanpa mengikat port langsung:

```verum
mount core.net.weft.{
    StatusCode, resp_ok, resp_text, resp_json,
    TimeoutLayer, LoadShedLayer,
    int_between, text_one_of,
};

fn main() {
    let ok = resp_ok();
    let txt = resp_text("hello weft".clone());
    let json = resp_json("{\"status\":\"ready\"}".clone());
    assert(ok.is_success());
    assert_eq(txt.status_code(), StatusCode.ok());
    assert_eq(json.status_code().code(), 200);

    let ver_rule = text_one_of("version", ["v1", "v2"]);
    let id_rule = int_between("id", 1, 1_000_000);
    let _timeout = TimeoutLayer.ms(5_000);
    let _shed = LoadShedLayer.with_retry_after(5);
    let _ = (ver_rule, id_rule);
}
```

## Halo dunia {#hello-world}

```verum
// Configure `[runtime] async_scheduler = "work_stealing"` in verum.toml.
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, Handler, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

type HelloHandler is ();
implement Handler for HelloHandler {
    type Error = StatusCode;
    async fn handle(&self, _req: WeftRequest) -> Result<Response, StatusCode> {
        Result.Ok(resp_ok())
    }
}

type EchoNameHandler is ();
implement Handler for EchoNameHandler {
    type Error = StatusCode;
    async fn handle(&self, req: WeftRequest) -> Result<Response, StatusCode> {
        match req.path_param(&"name") {
            Maybe.Some(name) => Result.Ok(resp_text(f"Hello, {name}!")),
            Maybe.None       => Result.Ok(resp_text("no name")),
        }
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, HelloHandler)
        .route("/hello/:name", Method.Get, EchoNameHandler);

    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        print(f"server stopped: {e}");
    }
}
```

:::note{title="Membangun respons HTTP di Weft"}
`core.net.weft` mengekspor ulang `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Bangun respons dengan `Response.new(status)` ditambah `.status(...)` / `.body(...)` / `.header(...)`, atau dengan fungsi bebas `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response` sendiri tidak memiliki konstruktor statis `Response.ok(...)` atau `Response.text(...)` (jangan tertukar dengan `core.net.h3.request.H3Response`).
:::

## REST API dengan DI, validasi, dan middleware {#rest-api-with-di-validation-and-middleware}

Susun implementasi `Layer` di sekitar `Router` dengan `.wrap(...)` (atau `ServiceBuilder.new(router).layer(&layer).build()`, di mana `.layer` menerima `&L` melalui referensi):

```verum
// Configure `[runtime] async_scheduler = "work_stealing"` in verum.toml.
mount core.net.weft.*;
mount core.context.standard.Config;
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

type ApiError is
    | NotFound
    | Validation(Text)
    | Internal(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

type GetUserHandler is ();

implement Handler for GetUserHandler {
    type Error = ApiError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, ApiError> {
        let raw_id = match req.path_param_int(&"id") {
            Maybe.Some(n) if n >= 1 => n,
            _ => return Result.Err(ApiError.Validation("id must be >= 1")),
        };
        let id: UserId = raw_id;
        // Serialisasi JSON respons melalui `resp_json(...)` (`Json<T>` adalah
        // ekstraktor masukan `FromRequest`, bukan pembungkus respons).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// Sediakan `Config` di akar aplikasi (misalnya, `provide Config = ...;`)
// sebelum memanggil `serve_api().await`.
async fn serve_api() -> Result<(), Text> using [Config] {
    let pg_cfg = PgConfig.new(
        Config.get_or("db.host", "localhost"),
        5432,
        Config.get_or("db.user", "app"),
        Config.get_or("db.password", ""),
        Config.get_or("db.name", "app"),
    );
    let _db = match PgAdapter.connect(&pg_cfg) {
        Result.Ok(conn) => conn,
        Result.Err(e)   => return Result.Err(f"postgres connect failed: {e}"),
    };

    let router = Router.new()
        .route("/users/:id", Method.Get, GetUserHandler);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let shed = LoadShedLayer.with_retry_after(5);
    let app = shed.wrap(timeout.wrap(tracing.wrap(router)));

    match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    }
}
```

## Lima kapabilitas pembeda {#five-distinguishing-capabilities}

### 1. Validasi path bertipe penyempurnaan {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` memasangkan aturan `PathRefinement<T>`
(`int_between`, `text_one_of`, `slug`, atau predikat kustom) dengan
`refined_path_int` dan `refined_path_text`:

```verum
mount core.net.weft.{
    WeftRequest, Response, ExtractRejection,
    text_one_of, int_between, refined_path_text, refined_path_int,
};

type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(req: WeftRequest) -> Result<Response, ExtractRejection> {
    let ver_rule = text_one_of("version", ["v1", "v2", "v3"]);
    let id_rule  = int_between("id", 1, 1_000_000_000);
    let version: ValidApiVersion = refined_path_text(&req, &ver_rule)?;
    let id: UserId               = refined_path_int(&req, &id_rule)?;
    serve_user(version, id).await
}
```

### 2. Middleware berpemeriksa-properti {#2-property-checked-middleware}

Properti komputasional (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`,
`FFI`) disimpulkan oleh kompilator. Logika komposisi middleware seperti
`TracingLayer.wrap` tetap `Pure` — melakukan I/O tersembunyi di dalam `wrap`
memperluas himpunan properti komputasionalnya dan tertangkap pada waktu
kompilasi.

### 3. Sewa arena permintaan dan pool buffer tetap {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()` mengembalikan `ArenaLease` yang `arena_mut()`-nya meminjam arena selama masa sewa. Men-drop sewa mengatur ulang byte terpakai, memajukan generasi CBGR-nya, dan mengembalikannya ke daftar bebas (atau membebaskan arena lonjakan di atas kapasitas).
- **`BufferPool`**: memiliki lempeng byte tetap terinisialisasi-nol (jumlah slot positif, setiap slot ≥ 4096 byte) dan membagikan sewa `BufferHandle` afin (`acquire()` mengembalikan `Maybe.None` saat habis; men-drop mengembalikan slot). `handle.slot()` melaporkan offset byte dan panjang, `handle.write_at(data)` menyalin ke dalam slot, dan `build_iovecs()` mengembalikan deskriptor dalam urutan offset menaik untuk I/O buffer-tetap.

### 4. Pohon supervisi sebagai arsitektur akar {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` menyediakan strategi OTP (`OneForOne`, `OneForAll`,
`RestForOne`) dengan definisi `ChildSpec` bertipe, menghindari pemulihan panik
ad-hoc di sekitar loop pekerja (`JoinError.Panicked`).

### 5. Koneksi berbatas-pembatalan dan batas waktu bercakupan-nurseri {#5-nursery-scoped-connections}

Koneksi yang diterima berjalan dalam tugas per koneksi yang di-spawn yang
berbagi `CancellationToken` milik listener dan penanda pengurasan (drain flag)
di setiap tenggat baca, sementara `TimeoutLayer` per permintaan
(`core.net.weft.timeout`) mengeksekusi handler di dalam cakupan
`core.async.nursery` sehingga tenggat permintaan menginterupsi tugas anak
secara bersih.

## Target kinerja {#performance-targets}

| Beban kerja | Target |
| --- | --- |
| RPS teks biasa (1 core, 1 koneksi) | >= 180k RPS |
| RPS teks biasa (56 core, 5000 koneksi) | >= 20 M RPS |
| Latensi echo TCP p50 / p99 | <= 20 µs / <= 80 µs |
| Jabat tangan TLS 1.3 (dingin) | <= 2,5 ms |
| Pelanjutan TLS 1.3 (0-RTT) | <= 500 µs |
| Multipleks HTTP/2 (1000 aliran) | >= 1,5 M req/dtk |
| Fan-out WebSocket (100k pelanggan, 1 pesan/dtk) | <= 50 ms p99 ujung-ke-ujung |
| Memori per koneksi menganggur | <= 8 KB |
| Mulai ulang mulus di bawah 1M req/dtk | 0 terbuang |

## Status kesesuaian {#conformance-status}

Suite payung Weft beserta 11 suite per-submodulnya dilacak di bawah [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) (**partial** — kesesuaian interpreter lulus pada suite payung maupun suite per-submodul; penyajian native ujung-ke-ujung dan paritas AOT memerlukan validasi terpisah). Lihat [panduan verifikasi jejaring](/id/docs/verification/networking) untuk batasan per backend dan per protokol.

## Catatan jejaring interpreter Tingkat-0 {#tier-0-interpreter-networking-note}

Interpreter mengekspos intrinsik `__tcp_*_raw` dan `__udp_*_raw` yang
didukung oleh soket OS di dalam registri fd sintetis untuk skrip Tingkat-0
sederhana. Tumpukan Weft penuh melalui `core.net.tcp` dan mesin I/O asinkron
menargetkan kompilasi AOT; emulasi syscall Tingkat-0 (`accept4`/`read`/`write`
melalui `syscall_raw`) tidak tersedia.

## Lihat juga {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Handler & ekstraktor FromRequest](./handler)
- [Router](./router)
- [Memvalidasi parameter path](./refined_routes)
- [Tekanan balik & pelepasan beban](./backpressure)
- [`core.net.proxy`](/id/docs/stdlib/proxy)
- [`core.net.quic`](/id/docs/stdlib/net/quic/), [`core.net.tls13`](/id/docs/stdlib/net/tls/), [`core.net.http2`](/id/docs/stdlib/http2), [`core.net.http3`](/id/docs/stdlib/net/http3/)
