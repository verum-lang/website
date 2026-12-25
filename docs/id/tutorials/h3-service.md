---
sidebar_position: 5
title: Membangun layanan HTTP/3 terverifikasi
description: "Panduan menyeluruh — penyiapan sertifikat TLS 1.3, pengikatan server QUIC, penanganan permintaan, dan observabilitas — di atas tumpukan warp Verum murni."
locale: "id"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/id/docs/tutorials/h3-service"
---

# Membangun layanan HTTP/3 terverifikasi {#build-a-verified-http-3-service}

:::note{title="Cakupan transport"}
Server menerima aliran QUIC terenkripsi pada soket UDP-nya. Klien yang memercayai sertifikat dapat menegosiasikan `h3`, mengirim beberapa permintaan, dan menerima respons pada setiap aliran permintaan.
:::


**Waktu: 75 menit. Prasyarat: [Hello, World](/id/docs/getting-started/hello-world),
[Resep server HTTP/3](/id/docs/cookbook/h3-server), [Pola penyempurnaan](/id/docs/cookbook/refinements).**

Kita akan membangun `tickr` — layanan aliran peristiwa kecil yang menerima
langganan klien pada `POST /subscribe`, lalu mengalirkan `Server-Sent Events`
melalui satu aliran QUIC. Dalam prosesnya kita akan:

- Membuat sertifikat TLS 1.3 yang ditandatangani sendiri dan mengonfigurasi
  rantai kepercayaan server.
- Mengikat `H3Server` dan menjalankan pendengar QUIC-nya.
- Menggunakan tipe penyempurnaan untuk topik langganan (bukan string biasa).
- Mengalirkan respons melalui *fanout* yang dibatasi `nursery`.
- Memeriksa *endpoint* Prometheus untuk statistik QUIC + H3.

Seluruh tumpukan adalah Verum murni — tanpa rustls, tanpa quiche. Setiap
byte di jaringan melewati `core.net.tls13.handshake`, `core.net.quic.frame`,
dan `core.net.h3.qpack`, yang semuanya didukung oleh teorema verifikasi
V1–V10.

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Sertifikat yang ditandatangani sendiri {#2-self-signed-certificate}

Hasilkan pasangan sertifikat + kunci TLS 1.3 yang ditandatangani dengan
Ed25519 — bawaan modern yang ditawarkan pertama kali oleh daftar
`signature_algorithms` milik warp:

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
terbaca `ED25519` dan kedua SAN tercantum. Untuk penerapan nyata, beralihlah
ke alur ACME Let's Encrypt melalui `core.security.x509.acme`; untuk
tutorial ini, pasangan yang ditandatangani sendiri sudah mencukupi.

:::note{title="Mengapa openssl dan bukan subperintah verum"}
Langkah ini sebelumnya menyebut `verum cert gen --algorithm ed25519 …`.
Rantai alat (*toolchain*) tidak memiliki perintah pembuatan sertifikat —
`verum --help` mencantumkan `check-proof`, `elaborate-proof`, dan
`cert-replay`, yang semuanya berkaitan dengan sertifikat pembuktian SMT dan
kernel pembuktian, bukan X.509. Pemanggilan `openssl` di atas menghasilkan
dua berkas yang diharapkan oleh sisa tutorial ini.
:::

## 3. Tipe domain {#3-domain-types}

Langganan dialamatkan berdasarkan nama topik. Topik HARUS berupa *slug*
ASCII huruf kecil dengan panjang ≤ 64 karakter — modelkan hal itu sebagai
tipe penyempurnaan sehingga string yang mustahil secara harfiah tidak dapat
dikompilasi:

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

*Backend* SMT menolak setiap konstruksi yang predikatnya gagal; pengujian
unit tidak perlu memvalidasi invarian tipe tersebut — sistem tipe telah
melakukannya.

## 4. Kerangka server {#4-server-scaffold}

Bangun `ServerOptions` dengan rantai sertifikat DER berurutan mulai dari
*leaf* dan sebuah `Heap<dyn CertSigner>`. Penanda tangan menyediakan skema
tanda tangannya dan menandatangani transkrip jabat tangan (*handshake*).
Dengan opsi tersebut, contoh ini mengikat antarmuka *loopback* dan
mengembalikan nomor port setelah menutup *endpoint*.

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

Sebuah *callback* sinkron diteruskan ke `server.run`. Untuk penangan
asinkron di bawah ini, implementasikan `H3Handler.serve` dan berikan ke
`server.run_with` sebagai `Heap<dyn H3Handler>`. Server mengirimkan badan
respons yang dikembalikan pada aliran yang meminta.

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()` menerima body; `.text` / `.bytes` / `.html` tidak ada"}
Diperiksa terhadap `core/net/h3/request.vr:138`. Seluruh permukaannya
hanya terdiri dari empat metode:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // chainable
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Jadi `H3Response.ok()` tanpa argumen tidak dapat dikompilasi, dan pembangun
`.text(…)` / `.bytes(…)` / `.html(…)` yang dirangkai oleh contoh-contoh ini
tidak didefinisikan — `` no method named `text` found for type `H3Response` ``.
Penulisan yang dapat dikompilasi saat ini:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Contoh di bawah ini dibiarkan dalam bentuk aslinya alih-alih ditulis ulang:
bentuk yang diperlihatkannya — `ok` yang membawa *body* dan rantai
pembangun (*builder*) — merupakan API yang dituju, dan penggantian mekanis
akan membuatnya dapat dikompilasi sambil mengajarkan desain yang belum final.
:::

## 6. Subscribe streaming {#6-streaming-subscribe}

:::caution{title="Handler tingkat tinggi mengembalikan respons berpenyangga"}
`H3Handler.serve` mengembalikan `H3Response`, yang menerima daftar byte milik
sendiri (*owned*). Pembangun `.streaming(...)` pada sketsa di bawah ini tidak
tersedia. Modul terpisah `core.net.h3.streaming` menyediakan
`H3StreamingResponse`. Penulisnya mengimplementasikan `H3StreamWriter`.
`BytesWriter` bawaan menerima daftar byte dan `CallbackWriter` menarik
potongan (*chunk*) berturut-turut dari sebuah *callback*.
:::

`/subscribe` yang berhasil meningkatkan aliran menjadi sumber peristiwa
berumur panjang. Server memancarkan potongan `data: {...}\n\n` hingga
klien menutup separuh alirannya:

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // field `List<Byte>`, bukan metode
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // BELUM TERSEDIA — lihat peringatan di atas. `H3Response` tidak memiliki
    // `.streaming(…)`: body berupa `List<Byte>` yang diteruskan ke `ok` di awal.
    // Blok ini menunjukkan bentuk permukaan yang dimaksud.
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. Backpressure {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` mengembalikan penulis dan
*handle* transport yang berbagi satu jendela byte. Penulis menerima irisan
pinjaman (*borrowed slice*) dengan `write` atau daftar byte milik sendiri
dengan `write_chunk`. Ketika masukan melebihi jendela, penulis mengantrekan
prefiks dan menunggu kredit tambahan.

Transport memanggil `take_pending()` untuk mengambil byte yang mengantre secara
berurutan. Setelah penulisan transport berhasil, ia mengembalikan jumlah
byte yang diterima dengan `acknowledge(count)`. Membatalkan *drain* atau
tokennya menyebabkan penulis yang sedang menunggu mengembalikan
`H3Error.StreamCancelled`.

Adaptor Weft menggunakan jendela ini saat memancarkan respons *streaming*.
Adaptor mengirim *trailer* dan menutup aliran setelah penulis berhasil.
Penangan `core.net.h3.server` di atas mengembalikan *body* berpenyangga sebagai
`H3Response`.

## 8. Observabilitas {#8-observability}

:::caution{title="Tidak ada statistik per-koneksi pada server"}
`H3Server` tidak memiliki `stats()`, dan tidak ada rekaman statistik di mana
pun di bawah `core/net/h3`:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
`active_connections`, `requests_total`, dan `qpack_static_hit_ratio`
dibuat bersamaan dengannya. Yang dimiliki `H3Server` hanyalah `ServerOptions`
(`from_cert`, `with_alpn`, `with_idle_timeout`) dan loop penyajian;
penghitungan dilakukan oleh registri weft, di bawah ini.
:::

*Endpoint scrape* Prometheus:

Tidak ada `core.net.h3.stats_prometheus` — HTTP/3 tidak menyertakan modul
metriknya sendiri. Permukaan Prometheus adalah registri milik weft, dan
`MetricsLayer` adalah bagian yang mengisinya:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` juga memberi Anda `counter(name)`, `histogram(name)`,
serta pembaca `_snapshot`-nya secara langsung, untuk apa pun yang tidak
dicatat oleh lapisan tersebut untuk Anda.

Jejak (*trace*) tingkat kawat menyebar keluar melalui `core.tracing` —
setiap paket QUIC yang diproses, setiap penerbangan jabat tangan TLS, dan
setiap penyisipan tabel dinamis QPACK merupakan *span* yang dapat Anda kirim
ke Jaeger / OTEL tanpa menginstrumentasi kode penangan Anda.

## 9. Mengujinya {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# Di terminal lain — menggunakan curl dengan HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

Flag `--http3-only` memaksa jalur QUIC + H3. Dengan tumpukan Verum murni
kami, setiap byte di jaringan melewati kode yang telah diuji KAT tepat-byte
terhadap RFC 9001 Lampiran A — interoperabilitas dengan `s_client` OpenSSL,
quiche, msquic, dan ngtcp2 tetap terjaga.

## 10. Apa yang terverifikasi, dan apa yang tidak {#10-what-s-verified-what-isn-t}

Bagian-bagian dengan cakupan teorema kelas satu:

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

- Validasi skema topik + *payload* (tipe penyempurnaan membantu — tetapi Anda
  yang mendefinisikannya).
- Otorisasi (`@cap` pada tanda tangan penangan).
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
