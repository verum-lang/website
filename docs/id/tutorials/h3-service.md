---
sidebar_position: 5
title: Membangun layanan HTTP/3 terverifikasi
description: "Panduan menyeluruh — penyiapan sertifikat TLS 1.3, pengikatan server QUIC, penanganan permintaan, streaming, dan observabilitas — di atas tumpukan Weft dan HTTP/3 Verum murni."
locale: "id"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/id/docs/tutorials/h3-service"
---

# Membangun layanan HTTP/3 terverifikasi {#build-a-verified-http-3-service}

:::note{title="Cakupan transport"}
Server menerima aliran QUIC terenkripsi pada soket UDP-nya. Klien yang memercayai sertifikat dapat menegosiasikan `h3`, mengirim beberapa permintaan, dan menerima respons pada setiap aliran permintaan.
:::

**Waktu: 75 menit. Prasyarat: [Hello, World](/id/docs/getting-started/hello-world),
[Resep server HTTP/3](/id/docs/cookbook/h3-server), [Pola penyempurnaan](/id/docs/cookbook/refinements).**

Kita akan membangun `tickr` — layanan HTTP/3 ringkas dengan *endpoint*
kesehatan dan metrik Prometheus ditambah *endpoint* langganan yang tervalidasi.
Dalam prosesnya kita akan:

- Membuat sertifikat TLS 1.3 Ed25519 yang ditandatangani sendiri dan
  mengonfigurasi `ServerOptions`.
- Mengikat `H3Server` dan mengimplementasikan `H3Handler` di atas `H3Request`
  dan `H3Response`.
- Memodelkan topik langganan sebagai tipe penyempurnaan (bukan string biasa).
- Mengimplementasikan badan respons *streaming* dengan `H3StreamingResponse`,
  `H3StreamWriter`, dan `H3DataSink`.
- Mengekspos metrik Prometheus dengan `WeftMetricsRegistry` dan `MetricsLayer`
  serta menjembatani aplikasi Weft ke HTTP/3 melalui `WeftH3Server`.

Seluruh tumpukan adalah Verum murni — tanpa pustaka TLS atau QUIC eksternal.
Setiap byte di jaringan mengalir melalui `core.net.tls13.handshake`,
`core.net.quic.frame`, dan `core.net.h3.qpack`, yang didukung oleh teorema
verifikasi V1–V10.

## Mulai cepat {#quick-start}

Uji penangan rute HTTP/3 murni milik `tickr` serta tipe domain penyempurnaan
`TopicName` secara luring sebelum menyambungkan soket TLS dan UDP:

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

## 1. Kerangka proyek {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

Pustaka standar `core` sudah terpasang di dalam *toolchain* (`verum new` juga menulis `stdlib = "0.1"` di bawah `[dependencies]` secara bawaan untuk penguncian versi manifes, tetapi modul `core.*` otomatis terselesaikan tanpa menambahkan dependensi tambahan).

## 2. Sertifikat yang ditandatangani sendiri {#2-self-signed-certificate}

Hasilkan sertifikat TLS 1.3 dan kunci privat yang ditandatangani dengan
Ed25519 — algoritma tanda tangan bawaan yang dipilih oleh jabat tangan
(*handshake*) TLS 1.3 Verum (`core.net.tls13`):

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Perintah ini menghasilkan `tls/cert.pem` (rantai sertifikat tunggal) dan
`tls/key.pem` (kunci privat Ed25519). Verifikasi dengan
`openssl x509 -in tls/cert.pem -noout -text` — algoritma tanda tangan
terbaca `ED25519` dan kedua SAN tercantum. Untuk penerapan produksi,
sediakan sertifikat yang ditandatangani CA (misalnya melalui klien ACME
eksternal) dan muat rantai PEM dengan
`core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Tipe domain {#3-domain-types}

Langganan dialamatkan berdasarkan nama topik. Topik harus berupa *slug*
ASCII huruf kecil sepanjang 1 hingga 64 byte — modelkan hal itu sebagai tipe
penyempurnaan sehingga string yang tidak valid ditolak pada batas masuknya:

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

Setelah `TopicName` dikonstruksi, penangan hilir tidak perlu memvalidasinya
ulang — penyempurnaan ikut melekat pada tipe tersebut.

## 4. Kerangka server {#4-server-scaffold}

Bangun `ServerOptions` dengan rantai sertifikat DER berurutan mulai dari
*leaf* (dimuat melalui `Certificate.from_pem_chain` dan dikonversi dengan
`.der_bytes()`) dan sebuah `Heap<dyn CertSigner>` yang menandatangani
transkrip jabat tangan TLS 1.3. Dengan opsi tersebut, `H3Server.bind` membuka
soket UDP:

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

## 5. Penanganan permintaan {#5-request-handling}

*Callback* sinkron `fn(H3Request) -> H3Response` dapat diteruskan ke
`server.run`. Untuk penangan asinkron, implementasikan `H3Handler.serve` dan
teruskan `Heap<dyn H3Handler>` ke `server.run_with`.

`H3Request` menjaga field-nya tetap privat dan memindahkan kepemilikan
melalui `req.into_parts()` (atau meminjam *payload* melalui
`req.body_bytes()`). `H3Response` menyediakan `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)`, dan `.with_header(name: Text, value: Text)`
yang dapat dirangkai:

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. Respons streaming {#6-streaming-responses}

:::caution{title="H3Handler.serve berpenyangga vs H3StreamingResponse streaming"}
`H3Handler.serve` mengembalikan `H3Response` berpenyangga yang memiliki
seluruh badannya sebagai `List<Byte>`. Badan yang berumur panjang atau
terpecah dalam potongan (*chunked*) — seperti *Server-Sent Events* atau
unduhan besar — menggunakan `H3StreamingResponse`, `H3StreamWriter`, dan
`H3DataSink` dari `core.net.h3.streaming`. Modul tersebut juga menyertakan
`BytesWriter` (membungkus `List<Byte>` milik sendiri) dan `CallbackWriter`
(menarik potongan dari *callback* `fn() -> Maybe<List<Byte>> + Send`).
:::

Implementasikan `H3StreamWriter` untuk memancarkan peristiwa SSE ke dalam
`H3DataSink` dengan kendali aliran *backpressure*:

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. Backpressure {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` mengembalikan penulis
(`H3DataSink`) dan *handle* transport (`H3DataDrain`) yang berbagi satu
jendela byte. Penulis menerima irisan pinjaman dengan `write`, teks UTF-8
dengan `write_text`, atau daftar byte milik sendiri dengan `write_chunk`.
Ketika masukan melebihi kredit yang tersedia, penulis mengantrekan prefiks
dan menunggu kredit tambahan.

Transport memanggil `take_pending()` untuk menguras byte yang mengantre secara
berurutan. Setelah menuliskannya ke aliran QUIC, transport mengembalikan
kredit dengan `acknowledge(count)`. Membatalkan *drain* atau
`CancellationToken`-nya menyebabkan penulis yang menunggu mengembalikan
`Result.Err(H3Error.StreamCancelled)`.

Adaptor HTTP/3 Weft menggunakan jendela ini saat memancarkan respons
*streaming*, lalu memancarkan *trailer* dan menutup aliran setelah penulis
mengembalikan `Result.Ok(())`.

## 8. Observabilitas dan integrasi Weft {#8-observability-and-weft-integration}

Metrik dikumpulkan melalui `core.net.weft.metrics`: `WeftMetricsRegistry`
melacak penghitung bernamai (*counter*) dan histogram latensi milidetik
(*histogram*), merender eksposisi teks Prometheus melalui
`render_prometheus()`, serta menyediakan cuplikan deterministik melalui
`counter_snapshot()` dan `histogram_snapshot()`.

Saat melayani `Handler` atau `Router` Weft melalui HTTP/3, bungkus dalam
`MetricsLayer` dan pasang pada `WeftH3Server` (`core.net.weft.h3`):

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

Jejak (*trace*) tingkat kawat menyebar keluar melalui `core.tracing` —
pemrosesan paket QUIC, penerbangan jabat tangan TLS, dan pembaruan tabel
QPACK memancarkan *span* tanpa instrumentasi tambahan di dalam kode penangan.

## 9. Mengujinya {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# Di terminal lain — menggunakan curl dengan HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

Flag `--http3-only` memaksa jalur QUIC + HTTP/3. Setiap byte di jaringan
mengalir melalui modul TLS 1.3, QUIC, dan QPACK Verum murni, yang mematuhi
vektor uji RFC 9001 Lampiran A untuk interoperabilitas dengan klien HTTP/3
standar.

## 10. Apa yang terverifikasi, dan apa yang tidak {#10-what-s-verified-what-isn-t}

Invarian protokol yang didukung oleh cakupan teorema:

| Teorema | Apa yang dibuktikan |
|---------|---------------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` untuk label yang berbeda |
| V2 | Penghitung generasi `KeyUpdate` bersifat monotonik, selisih *peer* ≤ 1 |
| V3 | `AckRanges.insert(pn)` mempertahankan sifat tidak tumpang tindih + menurun |
| V4 | Ruang PN `next_pn > largest_acked` selalu berlaku |
| V5 | Invarian NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Jumlah CID aktif ≤ `active_connection_id_limit` |
| V7 | Anggaran anti-amplifikasi ≤ 3× byte yang diterima |
| V8 | Rekaman AEAD `seq` monotonik ketat per arah |
| V9 | Batas parameter transport (RFC 9000 §18.2) |
| V10 | Validasi rantai X.509: tidak kosong + sisi tanda tangan lengkap |

Apa yang tetap menjadi tanggung jawab Anda sebagai penulis aplikasi:

- Validasi skema topik dan *payload* (tipe penyempurnaan membantu, dan Anda
  yang mendefinisikan predikatnya).
- Otorisasi (injeksi `using [Auth]` dari `core.context.standard` atau
  tegakkan pemeriksaan akses di dalam penangan/*middleware* Anda).
- Semantik penyimpanan jika Anda menyimpan *state* langganan secara persisten.

## Lihat juga {#see-also}

- [Buku resep server HTTP/3](/id/docs/cookbook/h3-server) — versi lebih
  ringkas dari contoh ini.
- [Paket QUIC](/id/docs/stdlib/net/quic/packets) — format kawat yang dipatuhi
  setiap byte yang dipancarkan.
- [Jabat tangan TLS 1.3](/id/docs/stdlib/net/tls/handshake) — apa yang
  berjalan pada penerbangan pertama.
- [Verifikasi → refleksi penyempurnaan](/id/docs/verification/refinement-reflection)
  — bagaimana teorema-teorema di atas diperiksa.
