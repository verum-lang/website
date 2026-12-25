---
title: Server HTTP
description: Server HTTP bertipe yang minimal — perutean (routing), injeksi dependensi konteks, penutupan anggun (graceful shutdown), middleware, TLS.
locale: "id"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/id/docs/cookbook/http-server"
---

# Server HTTP {#http-server}

Server HTTP yang ringkas namun nyata: rute bertipe, dependensi yang disuntikkan melalui konteks, penutupan anggun (*graceful shutdown*), respons JSON, serta hook untuk middleware dan TLS. Dibangun di atas [`stdlib/net`](/id/docs/stdlib/net).

:::caution{title="Cakupan backend"}

Flag pengurasan (*drain*) atomik bersama tercakup oleh pemeriksaan penerima interpreter dan native. Hal ini tidak membuktikan keseluruhan siklus hidup server. Penanganan permintaan, batas waktu, pembatalan, dan pembersihan sumber daya memerlukan pemeriksaan melalui backend yang dipilih; pembersihan penjaga (*guard*) native masih belum lengkap. Lihat [Listener](/id/docs/stdlib/net/weft/listener) dan [cakupan backend asinkron](/id/docs/stdlib/async).

:::


## Contoh kerja minimum {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // Konstruktor 500 adalah `internal_server_error`; pembangun badan
    // adalah `.body(..)`, bukan `.with_body(..)`.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

`nursery` membungkus perulangan penerimaan (*accept loop*) sehingga setiap handler yang dijalankan (*spawn*) selesai sebelum `serve` kembali. Lihat [cookbook/nursery](/id/docs/cookbook/nursery).

## Perutean {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Rute statis. Pembangun respons adalah FUNGSI BEBAS di
        // `core/net/weft/response_ext.vr`, bukan metode pada `Response`.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Rute dinamis
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

Untuk hal di luar perutean sederhana, gunakan pustaka router (misalnya cog `http_router`) yang mendukung parameter jalur, middleware, dan rute regex.

## Respons JSON dengan literal bertag {#json-responses-with-tagged-literals}

`find_user` adalah helper milik Anda sendiri — konteks `Database` sengaja dibuat sempit (`query`, `execute`, `begin`, `commit`, `rollback`, `is_connected`), dan kueri domain berada di atasnya:

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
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

`json#"""..."""` menginterpolasi `${…}` dengan penyambungan (*splicing*) aman-injeksi — validator JSON mengetahui mana posisi nilai versus posisi kunci. Lihat [language/tagged-literals](/id/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Penguraian permintaan {#request-parsing}

### Parameter kueri {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### Badan JSON {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Permintaan server membawa badannya sebagai FIELD; tidak ada
    // `read_body()` dan tidak ada `read_body_limited(n)` — periksa panjangnya
    // sendiri.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` menerima TEKS; titik masuk byte adalah `json.decode_bytes`.
    // Keduanya mengembalikan `JsonValue` — tidak ada pendekodean bertipe satu-panggilan pada
    // jalur ini, sama seperti tidak ada pengkodean bertipe satu-panggilan pada
    // sisi respons, jadi baca field yang Anda butuhkan dari nilai tersebut.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // helper Anda
    let user = create_user(&payload)?;      // helper Anda, di atas Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Empat nama di halaman ini tidak nyata, dan yang terkait JSON mengubah kode Anda"}
Dikoreksi, masing-masing diverifikasi terhadap `core/`:

* **`Response.json(value)` tidak ada, dan tidak ada yang menserialisasi rekaman untuk Anda.** `resp_json(body: Text)` menerima **teks** JSON yang sudah dibangun — ia mengatur tipe konten, tidak lebih. Bangun `JsonValue` dan panggil `json.stringify` (`core/encoding/json.vr`); tidak ada putaran-balik (*round-trip*) `@derive(Serialize)` pada jalur respons. Ini adalah koreksi yang paling mungkin mengubah apa yang Anda tulis.
* `Response.with_body(..)` bukanlah sebuah metode. Pembangunnya adalah fungsi bebas: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` tidak ada di mana pun. Tulis `Result.Ok(..)`.
* `req.read_body_limited(n)` tidak ada; baca badannya dan periksa panjangnya sendiri.

Contoh-contoh ini menggunakan ejaan API berikut:

* **`req.uri` tidak ada.** Handler server menerima `WeftRequest`, yang field-fieldnya adalah `method`, `path`, `raw_query`, `headers`, `body`, `path_params`, `peer_addr`. Jadi `req.uri.path()` adalah `req.path`, dan `req.uri.query_param(..)` adalah `req.query_param(&..)` — sebuah metode pada permintaan itu sendiri.
* **`req.read_body()` juga tidak ada.** Badannya adalah sebuah field; `req.body_bytes()` dan `req.body_text()` membacanya.
* **`StatusCode.internal_error()` adalah `internal_server_error()`.** Konstruktor bernamanya adalah `ok`, `created`, `no_content`, `bad_request`, `unauthorized`, `forbidden`, `not_found`, `internal_server_error`.
* **Pembangun `Response` adalah `.header(name, value)` dan `.body(bytes)`** — awalan `with_` milik fungsi bebas `resp_with_*`, yang menerima respons sebagai argumen pertamanya.

`StatusCode.ok()`, `Method.Get`, `json.parse`, dan `@derive(Deserialize)` MEMANG ada dan tidak berubah.
:::

:::danger{title="Header KEDUA pada respons tidak bertahan di Tingkat 0"}
Diperiksa, dan batasnya tepat — yang pertama bekerja:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // aman
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set` menghapus entri yang ada dengan `self.entries.retain(…)` sebelum melakukan push, dan `List.retain` pada daftar yang TIDAK KOSONG mati pada opcode tersebut — rekaman pengguna dua belas baris dengan field `List` mereproduksinya tanpa melibatkan tipe pustaka standar. Pada daftar kosong, badan perulangan tidak pernah berjalan, itulah sebabnya header pertama berhasil masuk.

Hal itu ikut menyeret pembangun bebasnya: `resp_with_header`, `resp_with_body_text`, dan `resp_with_body_bytes` semuanya mencapai `set`, dan yang menangani badan juga menulis `content-length`, sehingga mereka sudah menjadi penulisan kedua dengan sendirinya. `Headers.append` (yang hanya melakukan push) bekerja, begitu pula pembacaan dengan `headers.get` / `get_all`.

`Response.header` sendiri sudah diperbaiki: sebelumnya memanggil `Headers.insert` yang tidak ada dan panic dengan daftar kandidat map.
:::

Tipe penyempurnaan pada `name` memvalidasi pada saat deserialisasi — badan dengan nama yang kosong atau terlalu panjang ditolak sebelum mencapai handler.

### Pembacaan header {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Penutupan anggun (graceful shutdown) {#graceful-shutdown}

Di Linux dan macOS, sebuah server dapat menunggu SIGINT atau SIGTERM sementara perulangan penerimaannya berjalan. Pilih kedua sinyal ini secara eksplisit jika SIGHUP harus tetap berarti “muat ulang konfigurasi”.

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Jalankan `server_stop_signal()` bersamaan dengan perulangan penerimaan. Pada `Ok(signal)`, panggil `shutdown.initiate()` pada pengendali `GracefulShutdown` server dan berhenti menerima koneksi baru. Tangani `Err(error)` sebagai kegagalan memantau sinyal. Pertahankan penjaga `shutdown.track()` setiap koneksi tetap hidup hingga handler-nya keluar, lalu tunggu (`await`) `shutdown.wait_drained(timeout)` sebelum kembali. Lihat [referensi langganan sinyal](../stdlib/signal.md).

## Tekanan balik (backpressure) {#backpressure}

Batasi koneksi konkuren dengan `Semaphore`:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // memblokir saat penuh
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

Dengan 1000 slot, permintaan ke-1001 mengantre di backlog TCP `SYN` hingga semaphore membebaskan sebuah izin (*permit*).

## Middleware {#middleware}

Pola rantai middleware sederhana:

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

Susun dengan melipat (*fold*) daftar middleware mengelilingi handler inti:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum menggunakan `List<T>` (bukan `Vec<T>` milik Rust) dan membangun daftar melalui `List.from([...])` atau literal `[a, b, c]` — tidak pernah menggunakan makro `vec!`.

## TLS {#tls}

Tidak ada `TlsListener` dan tidak ada `TlsConfig.new()`. Sisi server menggunakan `TlsConfig.server()` untuk konfigurasi dan `TlsAcceptor` untuk soket, serta identitas dimasukkan sebagai nilai terurai alih-alih jalur berkas:

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols` tidak ada; nama sebenarnya adalah `with_identity` dan `with_alpn`, dan konfigurasi juga membawa `with_min_version` / `with_max_version` / `with_verify_mode`.

Sisa perulangannya identik — `acceptor.accept(stream)` mengembalikan `TlsStream` yang mengimplementasikan antarmuka baca/tulis yang sama.

## Pengujian {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## Daftar periksa produksi {#production-checklist}

| Aspek                  | Yang harus dilakukan                             |
|------------------------|--------------------------------------------------|
| **Tekanan balik**      | `Semaphore.new(max_connections)`.                |
| **Batas pembacaan**    | `req.body_bytes().len()` diperiksa di dalam handler — tidak ada `read_body_limited`. |
| **Batas waktu**        | `timeout(30.secs(), req.parse())` di sekitar IO. |
| **Penutupan anggun**   | SIGINT → berhenti menerima → kuras nursery.      |
| **TLS**                | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**               | Middleware yang mengatur header `Access-Control-*`. |
| **Metrik**             | Bungkus setiap handler; pancarkan `Metrics.observe(...)`. |
| **Pencatatan log**     | Terstruktur — `Logger.info(f"...")` dengan id permintaan. |
| **Autentikasi**        | Middleware — verifikasi sebelum perutean.        |
| **Pembatasan laju**    | `RateLimiter` di [cookbook/resilience](/id/docs/cookbook/resilience). |

## Lihat juga {#see-also}

- **[`stdlib/net`](/id/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/id/docs/cookbook/nursery)** — penutupan terstruktur.
- **[Ketahanan (Resilience)](/id/docs/cookbook/resilience)** — percobaan ulang, pemutus sirkuit, pembatas laju.
- **[TCP](/id/docs/cookbook/tcp)** — lapisan soket yang mendasarinya.
- **[Literal Bertag](/id/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[Klien HTTP](/id/docs/cookbook/http-client)** — pasangannya.
- **[tutorials/http-service](/id/docs/tutorials/http-service)** — pembangunan langkah demi langkah dari layanan nyata.
