---
title: Server HTTP/3
description: Ikat titik akhir UDP dan layani permintaan dengan callback atau handler HTTP/3 asinkron.
locale: "id"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/id/docs/cookbook/h3-server"
---

# Server HTTP/3 {#http-3-server}

## Mengikat titik akhir UDP {#bind-a-udp-endpoint}

Berikan rantai sertifikat dan penanda tangan pemilik (*owning signer*) ke `ServerOptions.from_cert`. Pengikatan membuka soket. Fungsi berikut meminta sistem operasi menyediakan port lokal yang tersedia dan melepaskannya sebelum kembali.

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## Melayani permintaan {#serve-a-request}

Teruskan sebuah callback ke `run` untuk menangani permintaan lengkap. Setiap respons dikembalikan pada aliran permintaannya. Callback ini memindahkan badan permintaan ke dalam respons dengan status `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

Setelah mengikat, panggil `server.run(echo).await` pada server yang dapat diubah (*mutable*). Dua permintaan POST konkuren yang berisi `left` dan `right` menerima byte yang sama pada aliran masing-masing.

Untuk pekerjaan asinkron, implementasikan `H3Handler.serve(&self, request: H3Request)` dan teruskan `Heap<dyn H3Handler>` yang dimiliki ke `run_with`. Server berbagi handler di seluruh tugas permintaan. Setiap tugas memiliki permintaannya sendiri dan nursery menggabungkan (*join*) tugas-tugas tersebut sebelum respons mereka diantrekan untuk transmisi.

## Pola router {#router-pattern}

Untuk perutean (*routing*) yang kompleks, susun di atas `core.net.weft.router`:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Tidak ada lapisan middleware, dan tidak ada modul CORS atau batas laju (rate-limit)"}

`Router` memang nyata dan kaya — `new` / `get` / `post` / `put` / `patch` / `delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request` / `handle`. Yang tidak dimilikinya adalah `middleware`, dan tidak ada modul `weft.cors` serta tidak ada modul `weft.rate_limit` di `core/net/weft` untuk diterimanya. `permissive()` dan `token_bucket(...)` tidak ada di mana pun.

`router.handler()` juga tidak ada — `dispatch` adalah titik masuknya, dan `nest` ditambah `fallback` adalah cara komposisi dinyatakan saat ini. Bungkus masalah lintas sektor (*cross-cutting concerns*) dalam handler Anda sendiri, atau dalam sub-router yang disarangkan dengan `nest`.

`H3Response` memiliki `ok` / `status` / `with_header` / `to_field_list`; tidak ada pembangun badan `.text(...)`, jadi handler menyusun badannya sendiri.

:::

## Respons streaming {#streaming-responses}

:::warning{title="Setiap pembangun di bawah ini termasuk dari keempat pembangun yang tidak ada"}

Pengukuran yang sama seperti peringatan di bawah **Server layak minimum** di atas, diperiksa ulang:
`H3Response` memiliki `ok(body)`, `status(code)`, `with_header(name, value)`, dan `to_field_list()`. Contoh-contoh dari sini hingga akhir halaman merangkai `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)`, dan `.header(…)` — tidak satu pun yang dideklarasikan pada `H3Response`.

`.header` adalah yang paling menipu: nama itu MEMANG nyata, pada `Request` dan `Response` di `core/net/http.vr`, hanya saja tidak pada tipe ini. Sebuah nama yang ada di suatu tempat tidak sama dengan ada di sini, itulah sebabnya peringatan tingkat halaman ini diulang alih-alih diasumsikan terbawa hingga sejauh ini.

Bagian-bagian ini menggambarkan antarmuka yang belum dimiliki pustaka tersebut; bacalah sebagai maksud desain, bukan sebagai instruksi.

:::

Untuk badan berpotongan (*chunked*) — *server-sent events*, unduhan berukuran besar — gunakan bentuk penulis asinkron:

```verum
// MAKSUD DESAIN, bukan instruksi — `.header` dan `.streaming` tidak dideklarasikan
// pada `H3Response`; lihat peringatan di atas. Yang dapat dikompilasi saat ini adalah
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // BELUM DIRILIS. `H3Response` memiliki empat metode — `ok`, `status`,
        // `with_header`, `to_field_list` — dan tidak ada `.streaming(…)`. Sebuah
        // badan respons adalah `List<Byte>` yang diberikan ke `ok` di awal, sehingga
        // tidak ada penulis yang bisa diberikan ke closure. Blok di bawah ini adalah
        // bentuk permukaan streaming yang AKAN diambil; kode ini tidak dapat dikompilasi.
        H3Response.ok(List.new())
            .with_header(f"content-type", f"text/event-stream")
            .streaming(|mut writer| async move {
                let mut i: Int = 0;
                while i < 100 {
                    writer.write_all(f"data: tick {i}\n\n".as_bytes()).await?;
                    Delay(Duration.from_secs(1)).await;
                    i = i + 1;
                }
                writer.finish().await
            })
    } else {
        H3Response.status(404_u16)
    }
}).await?;
```

## Dorongan server / Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

`push_emitter` mengelola anggaran `MAX_PUSH_ID` klien sekaligus melacak janji yang masih tertunda:

```verum
// MAKSUD DESAIN, bukan instruksi — pasangan `req.try_push` / `req.emit_pushed`
// di bawah ini tidak ada, begitu pula `.header` / `.text` /
// `.html` / `.bytes` pada `H3Response`. Permukaan push yang sebenarnya dinamai dalam
// komentar di dalam.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Janjikan aset terkait yang kemungkinan akan diambil klien.
        // `req.try_push` / `req.emit_pushed` tidak ada. Server push
        // berjalan melalui `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — dan `reserve(encoded_headers)`
        // mengembalikan `Result<PushReservation, PushError>`. Header masuk
        // dalam keadaan TERKODE, sehingga Anda membangun daftar field terlebih dahulu.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Layani secara langsung.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

Jika klien mengirim `MAX_PUSH_ID = 0` (push dinonaktifkan), `try_push` mengembalikan `None` dan server melanjutkan tanpa melakukan push.

## Menghentikan pendengar (listener) {#stop-the-listener}

Sebuah tugas dapat memiliki server dan menunggu (`await`) `run` atau `run_with`. Membatalkan nursery yang melingkupinya akan men-drop tugas beserta pendengarnya, melepaskan port UDP untuk pengikatan lain. Server yang menganggur dan dimiliki dapat ditutup secara eksplisit dengan `server.close().await`.

## Observabilitas {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Eksposisi Prometheus penuh melalui `core.net.h3.stats_prometheus.expose` — mengagregasi statistik transport QUIC + penghitung permintaan H3 + tingkat hit/miss tabel QPACK.

## Lihat juga {#see-also}

- [Bingkai HTTP/3](/id/docs/stdlib/net/http3/frames) — apa yang dipancarkan oleh server.
- [Server push](/id/docs/stdlib/net/http3/server-push) — siklus hidup `push_id`.
- [Server QUIC](/id/docs/cookbook/quic-server) — lapisan transport di bawahnya.
- [`core.net.weft`](/id/docs/stdlib/net/weft/overview) — tumpukan middleware.
