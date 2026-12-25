---
sidebar_position: 1
title: "Weft — kerangka kerja server yang dapat diverifikasi"
description: "Service / Layer / Handler / Router, transport, rute bertipe penyempurnaan, integrasi supervisor, simulasi deterministik, filter WASM, identitas SPIFFE. Kerangka kerja server Verum."
locale: "id"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "1b631d6780e2e25e"
slug: "/id/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (dari istilah penenun *weft* atau benang pakan — benang melintang yang mengikat lungsin menjadi
kain) adalah kerangka kerja server Verum. Kerangka kerja ini menggabungkan lapisan layanan yang dapat dikomposisikan
dan perutean dengan rute bertipe penyempurnaan, pemeriksaan properti komputasional pada
middleware, mesin status protokol bertipe dependen, supervisi bergaya OTP,
dan nurseri koneksi yang konkuren secara struktural.

:::caution{title="Cakupan listener dan penghentian"}

Kontrol interpreter dan native yang terfokus mempertahankan nilai yang disimpan melalui
`Shared<AtomicBool>` dan `Shared<AtomicInt>`. Pemeriksaan atomik ini tidak
membuktikan siklus hidup listener, pembatalan, atau penghentian yang lengkap.

Kontrol HTTP interpreter mencakup respons biner, tenggat header, dan
pembatalan sebelum pembacaan. Masa hidup penjaga mutex masih belum lengkap, dan
propagasi pembatalan native serta penyajian ujung-ke-ujung memerlukan validasi
terpisah. Perlakukan API di bawah ini sebagai kontrak yang tunduk pada batasan tersebut; lihat
[cakupan backend asinkron](/id/docs/stdlib/async#backend-coverage) dan
[masa hidup penjaga](/id/docs/language/async-concurrency#mutex-rwlock).
:::

Halaman ini adalah referensi navigasi kerangka kerja. Setiap bagian
memetakan satu area fitur ke modul `core/net/weft/*.vr` yang mengimplementasikannya.

## Piramida arsitektur {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APPLICATION       kode pengguna: handler, DI, bisnis    |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + ekstraktor|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        nurseri membungkus Transport + FSM    |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       pohon supervisor membungkus L0..L5    |
+-------------------------------------------------------------+
```

Lapisan `S` bukanlah strata lain melainkan sumbu ortogonal: simpul mana pun
dari L0 (reaktor) hingga L6 (bisnis) dapat menjadi anak yang disupervisi dari sebuah
pohon OTP. Pohon tersebut dideskripsikan secara deklaratif di `fn main()` akar
dan divalidasi oleh tipe pada waktu kompilasi.

## Peta modul {#module-map}

| Modul | Berkas | Tujuan |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + lapisan `Identity`. |
| `error` | `core/net/weft/error.vr` | Protokol `IntoResponse`, taksonomi `WeftError`, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Pembangun respons fungsi bebas: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, protokol `Handler`, ekstraktor (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Ekstraktor `Json<T>` dengan lima gerbang (tipe-konten / batas ukuran / UTF-8 / penguraian / materialisasi) ditambah protokol `JsonDeserialize<T>`. |
| `router` | `core/net/weft/router.vr` | Router pohon radix: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | Protokol dupleks-bita `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, dan implementasi menyeluruh `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | Pipeline HTTP/1.1 per koneksi (keep-alive, input terpotong/chunked, tenggat waktu, pengurasan/drain, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` ditambah loop penerimaan, protokol `ConnectionRunner`, `PlainHttp1Runner`, `SO_REUSEPORT`, penghentian dua fase. |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`, `IoUringAcceptStrategy`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy`. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)` ditambah `child_spec()` untuk integrasi supervisor. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, menggunakan kembali `core.net.tls`. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (default ketat Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, default TLS hibrida pasca-kuantum. |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`, `WarpH3Server<H>`, `WarpRequestHandler<H>` — adaptor server HTTP/3 di atas `core.net.h3.server`. |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | Pembantu konversi HTTP/3 independen-transport (`h3_to_weft_request`, `weft_to_h3_response`, `error_to_h3_response`). |
| `h3_priority` | `core/net/weft/h3_priority.vr` | Extensible Priorities RFC 9218 — urgensi 0..7 + flag inkremental (`PrioritySlot`, `extract`, `header_is_valid`). |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` menerapkan kebijakan pada permintaan yang ditandai sebagai data awal. Permintaan yang ditolak menerima HTTP 425 secara default. Permintaan yang diteruskan mempertahankan tipe kesalahan handler dalam. |
| `websocket` | `core/net/weft/websocket.vr` | Handshake penuh RFC 6455, perakitan ulang CONT, auto-PONG, Close-echo, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (kompatibel di level wire dengan gRPC) — 17 kode status ditambah pemetaan HTTP ditambah `rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Sewa arena per permintaan dengan reset-saat-drop RAII; invalidasi generasional O(1) yang didukung CBGR (referensi generasional berbasis kapabilitas). |
| `bufpool` | `core/net/weft/bufpool.vr` | Kumpulan buffer bita berslot tetap (`BufferPool`, `BufferHandle` afinitas) dengan dukungan `register_with_iouring` / `unregister_iouring` Linux dan slot pool biasa pada target lain. |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (penerimaan waktu-singgah), `WfqLayer` yang adil antar penyewa. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — port algoritma Vegas. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` propagasi tenggat per permintaan. |
| `tracing` | `core/net/weft/tracing.vr` | Propagasi W3C Trace Context, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Registri teks Prometheus, metrik standar RPS / histogram latensi / jumlah koneksi. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | Pengekspor dorong OTLP/gRPC + OTLP/HTTP+JSON, hook pengambilan sampel berbasis ekor, penyematan exemplar. |
| `health` | `core/net/weft/health.vr` | Keaktifan (liveness), pemeriksaan kesiapan (readiness) terdaftar, dan token penghentian. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` ditambah pabrik (`int_between`, `text_one_of`, `slug`) dan ekstraktor (`refined_path_int`, `refined_path_text`). |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Primitif Pengujian Simulasi Deterministik — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` memeriksa panjang header minimum dan magic Wasm. Lapisan ini menghitung pemanggilan dan meneruskan setiap permintaan ke handler dalamnya, mempertahankan tipe kesalahannya. Eksekusi modul dan penegakan batas sumber daya tidak tersedia. |

**Total:** 33 submodul weft yang diekspor ulang oleh `core/net/weft/mod.vr`, ditambah `core/net/proxy/` — kit
proksi terbalik L7 (lihat di bawah).

## Keaktifan dan kesiapan {#liveness-and-readiness}

`health_handlers(readiness)` membuat handler keaktifan (liveness) dan handler kesiapan (readiness). Keaktifan mengembalikan HTTP 200 dengan `ok`. Kesiapan mengembalikan 200 ketika semua pemeriksaan terdaftar berhasil dan setiap token pembatalan yang terikat aktif. Kesiapan mengembalikan 503 ketika suatu pemeriksaan gagal atau penghentian dimulai.

Daftarkan dependensi dengan `readiness.add(check)`. Pemeriksaan mengimplementasikan `ReadinessCheck`, dengan `is_ready()` untuk statusnya saat ini dan `name()` untuk diagnostik. Respons kesiapan mengambil sampel setiap pemeriksaan satu kali. Badan teksnya mencantumkan nama dan hasil setiap pemeriksaan sesuai urutan pendaftaran. Pemeriksaan yang ditambahkan selama penyelidikan (probe) ikut serta pada penyelidikan berikutnya. Registri melepaskan mutex-nya sebelum memanggil pemeriksaan, sehingga pemeriksaan aplikasi yang tertangguhkan dapat hidup berdampingan dengan pendaftaran baru.

`clone_handle()` berbagi pendaftaran dan status penghentian. `bind_to_shutdown(&token)` langsung mulai mengamati token tersebut, termasuk ketika token tersebut sudah dibatalkan. Respons pengurasan (draining) diawali dengan `draining=true`. Implementasi yang terdaftar harus memiliki data yang dibutuhkannya setelah fungsi pendaftar kembali.

## `core.net.proxy` — Kit proksi terbalik L7 {#core-net-proxy-l7-reverse-proxy-kit}

| Berkas | Tujuan |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Kumpulan penggunaan ulang koneksi dengan kebijakan penghentian (retire). |
| `core/net/proxy/health_check.vr` | Penyelidikan aktif dan pasif melalui `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Acak / Weighted Least-Conn. |
| `core/net/proxy/circuit_breaker.vr` | Pemutus sirkuit tiga status bergaya Hystrix. |
| `core/net/proxy/retry.vr` | Percobaan ulang terbatas dengan anggaran. |
| `core/net/proxy/rate_limit.vr` | Ember token sadar-penyewa (tenant-aware token bucket). |

## Hello world dalam 20 baris {#hello-world-in-20-lines}

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()` dan `resp_text(...)` berada di `core.net.weft.response_ext`
    // dan membungkus `Response.new(StatusCode.ok())`.
    resp_ok()
}

// Parameter jalur dibaca dari `WeftRequest` (`path_param`, `path_param_int`,
// `query_param`) atau melalui ekstraktor pembantu di `core.net.weft.handler`
// (`path_text`, `path_int`).
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) => resp_text(f"Hello, {name}!"),
        Maybe.None       => resp_text("no name"),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` mengembalikan `Result<Server<H>, Text>` — buka bungkusannya sebelum memanggil `serve`.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Jenis `Response` yang dikembalikan handler weft"}

`core/net/weft/mod.vr` mengekspor ulang `core.net.http`:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Buat respons baik dengan metode pembangun `core.net.http.Response` —
`Response.new(status)`, `.status(code)`, `.body(bytes)`, `.header(name, value)`
dengan `StatusCode.ok()` — maupun dengan fungsi bebas `core.net.weft.response_ext`
(`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`,
`resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response`
sendiri tidak memiliki konstruktor statis `Response.ok(...)` atau `Response.text(...)`;
jangan samakan dengan `H3Response.ok(body)` di `core.net.h3.request`, yang
merupakan tipe respons HTTP/3 terpisah yang menerima `List<Byte>`.
:::

## REST API dengan DI, validasi, kesalahan {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` adalah tipe parameter dari `SupervisorHandle.root`;
// pasang dari `core.runtime.supervisor`.
mount core.runtime.supervisor.{SupervisorConfig};
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

context Database {
    async fn find(id: UserId) -> Maybe<User>;
    async fn save(user: User) -> Result<UserId, DbError>;
}

type ApiError is
    | NotFound | Validation(Text) | Internal(Text) | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            // `resp_bad_request()` tidak menerima argumen; lampirkan badan melalui
            // `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(req: WeftRequest)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    let raw_id = match req.path_param_int(&"id") {
        Maybe.Some(n) if n >= 1 => n,
        _ => return Result.Err(ApiError.Validation("id must be >= 1")),
    };
    let id: UserId = raw_id;
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Maybe.Some(u) => Result.Ok(Json { inner: u }),
        Maybe.None    => Result.Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` milik `ServiceBuilder`, bukan `Router`: router adalah
    // layanan terdalam dan pembangun membungkusnya.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle` adalah pegangan supervisor konkret (`root` untuk
    // puncak pohon, `new` untuk subpohon).
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    root.supervise(
        || PgAdapter.connect(&PgConfig.new(
               Config.get_or("db.host", "localhost"),
               5432,
               Config.get_or("db.user", "app"),
               Config.get_or("db.password", ""),
               Config.get_or("db.name", "app"),
           )),
        ChildSpec.permanent("db"),
    ).await?;
    root.supervise(
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Lima kapabilitas pembeda {#five-distinguishing-capabilities}

Kelima pilar arsitektur ini berpadu dalam satu kerangka kerja server:

### 1. Rute bertipe penyempurnaan {#1-refinement-typed-routes}

`core.net.weft.refined_routes` menjembatani ekstraksi penangkapan URL ke
tipe penyempurnaan Verum dengan `PathRefinement<T>`, konstruktor pabrik
(`int_between`, `text_one_of`, `slug`), dan ekstraktor terperiksa
(`refined_path_int`, `refined_path_text`):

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
    // Setelah diekstrak, kode hilir yang mengandalkan `ValidApiVersion` dan
    // `UserId` memenuhi predikat penyempurnaan secara statis.
    serve_user(version, id).await
}
```

### 2. Middleware bertipe efek {#2-effect-typed-middleware}

Properti komputasional (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `FFI`) disimpulkan oleh kompiler. `TracingLayer`
harus `Pure` dalam logika komposisinya — melakukan panggilan DB secara diam-diam
di dalam `wrap` bocor ke dalam himpunan properti komputasional dan ditolak pada
waktu kompilasi.

### 3. Sewa arena permintaan {#3-request-arena-leases}

`ArenaPool.acquire()` mengembalikan `ArenaLease`. Klon dari pool berbagi
daftar bebas dan penghitung yang sama. Sewa memiliki arenanya, dan `arena_mut()`
meminjamnya selama masa hidup sewa tersebut.

Menjatuhkan (drop) sewa mereset ruang terpakainya dan memajukan generasinya. Jika
daftar bebas masih memiliki ruang, permintaan berikutnya dapat menggunakan ulang arena tersebut. Memperoleh saat
daftar kosong akan membuat arena lain dan menambah `bursts_total()`.
Pool menghancurkan arena berlebih saat sewanya kembali.

#### Sewa buffer tetap {#fixed-buffer-leases}

`BufferPool` memiliki satu alokasi bita tetap yang diinisialisasi nol. Jumlah
slot yang dikonfigurasi harus positif, setiap slot harus menampung sedikitnya 4096 bita, dan
ukuran totalnya harus muat dalam `Int`. `acquire()` mengembalikan `Maybe.None` setelah semua slot
disewakan. Menjatuhkan pegangan membuat slotnya tersedia lagi.

Pool menerbitkan satu `BufferHandle` afinitas untuk setiap slot yang diperoleh. Menugaskan
pegangan ke pengikatan lain memindahkan sewanya. Pinjam pegangan tersebut untuk memeriksa slot
atau menulis ke dalamnya. Ketika pemiliknya meninggalkan cakupan, slot menjadi tersedia kembali.

`BufferHandle.slot()` memberikan offset dan panjang bita dalam alokasi.
`handle.write_at(data)` menyalin dari irisan input ke awal
slot dan mengembalikan jumlah bita yang disalin, hingga panjang slot. Metode ini menerima
referensi bersama ke pegangan. Pemanggil dapat menggunakan ulang atau mengubah input
setelah penyalinan. `build_iovecs()` mengembalikan satu deskriptor per slot dalam urutan
offset menaik. Pertahankan pool tetap hidup selama I/O yang menggunakan deskriptor tersebut aktif.
Pada Linux, batalkan pendaftaran buffer tetap dari driver yang sama sebelum melepaskan
pool.

### 4. Pohon supervisi sebagai arsitektur akar {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` menyediakan strategi OTP penuh (OneForOne /
OneForAll / RestForOne) dengan API `ChildSpec` yang aman-tipe. Di luar
ekosistem BEAM, sebagian besar kerangka kerja server bergantung pada pemulihan panik manual (seperti
`JoinError::Panic` milik Tokio di Rust; varian milik Verum sendiri adalah
`JoinError.Panicked`).

### 5. Koneksi bercakupan nurseri {#5-nursery-scoped-connections}

Sebuah koneksi adalah `core.async.nursery`. Semua tugas terkait (pembaca,
penulis, detak jantung, multipleks per aliran) adalah anak-anaknya. Pohon
pembatalan mencegah tugas yang terlepas hidup lebih lama daripada koneksi secara
konstruksi.

## Target performa {#performance-targets}

| Beban kerja | Target |
|---|---|
| RPS Teks Biasa (1 inti, 1 kon) | >= 180k RPS |
| RPS Teks Biasa (56 inti, 5000 kon) | >= 20 M RPS |
| Latensi TCP Echo p50 / p99 | <= 20 us / <= 80 us |
| Handshake TLS 1.3 (dingin) | <= 2.5 ms |
| Pelanjutan TLS 1.3 (0-RTT) | <= 500 us |
| Multipleks HTTP/2 (1000 aliran) | >= 1.5 M req/s |
| Fan-out WebSocket (100k pelanggan, 1 pesan/det) | <= 50 ms p99 ujung-ke-ujung |
| Memori per koneksi menganggur | <= 8 KB |
| Mulai ulang anggun di bawah 1M req/s | 0 terputus |

## Status kesesuaian {#conformance-status}

Cakupan dicatat berdasarkan API dan backend di
[panduan verifikasi jaringan](/id/docs/verification/networking) dan
[inventaris kesesuaian](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md).
Rangkaian protokol Weft, QUIC, TLS, dan HTTP memiliki jalur terbuka yang berbeda; satu
persentase kelulusan kerangka kerja akan menyembunyikan perbedaan tersebut. Gunakan batasan
listener dan penghentian di atas saat menilai contoh-contoh di halaman ini.

## Jaringan interpreter Tingkat 0 {#tier-0-interpreter-networking}

Interpreter mengimplementasikan `__tcp_*_raw` dan `__udp_*_raw` dengan soket OS
yang disimpan dalam registri fd-sintetis lokal-utas. Sebuah skrip dapat mengikat
port dan melayani lalu lintas melalui intrinsik ini:

```verum
mount core.intrinsics.runtime.os.{
    __tcp_listen_raw, __tcp_accept_raw,
    __tcp_recv_raw, __tcp_send_raw, __tcp_close_raw,
};

fn main() {
    let listen_fd = __tcp_listen_raw(7878);
    let conn_fd   = __tcp_accept_raw(listen_fd);
    let req       = __tcp_recv_raw(conn_fd, 4096);
    let _         = __tcp_send_raw(conn_fd, "HTTP/1.0 200 OK\r\n\r\nhello");
    __tcp_close_raw(conn_fd);
    __tcp_close_raw(listen_fd);
}
```

Tumpukan Weft lengkap — melalui `core/net/tcp.vr` ditambah lapisan asinkron
io-engine — dieksekusi melalui kompilasi AOT; emulasi syscall Tingkat 0
(`accept4`, `read`, `write` melalui `syscall_raw`) tidak tersedia.

## Dokumentasi terkait {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Handler & ekstraktor FromRequest](./handler)
- [Router](./router)
- [`stdlib/net/quic/`](/id/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/id/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/id/docs/stdlib/http2)
- [`stdlib/net/http3/`](/id/docs/stdlib/net/http3/)
