---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "HTTP/3 (RFC 9114) + QPACK (RFC 9204) + prioritas ekstensibel (RFC 9218) dalam Verum murni — fasad klien dan server di atas transpor core.net.quic."
locale: "id"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/id/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

Implementasi Verum murni dari HTTP/3, kompresi header QPACK, dan skema
prioritas ekstensibel:

| Spesifikasi | Judul | Cakupan |
|------|-------|-------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Lapisan bingkai, SETTINGS, aliran, permintaan, respons |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Tabel statis + dinamis, state penyandi dan pengurai |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Header `priority` / bingkai `PRIORITY_UPDATE` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman table | Digunakan ulang oleh penyandian string QPACK |

`core.net.h3` menyediakan codec bingkai RFC 9114, codec QPACK RFC 9204,
prioritas RFC 9218, dan mesin state protokol di atas
[`core.net.quic`](/id/docs/stdlib/net/quic/). Di sampingnya, `core.net.http3`
mengekspor runtime langsung `Http3Client` dan `Http3Server` Verum murni
secara langsung di atas `core.net.quic.{QuicConnection, QuicListener, QuicStream}`,
menggunakan ulang `core.net.h3.qpack` untuk kompresi header. Lapisan QUIC
menyediakan aliran-alirannya; bingkai HTTP/3 mengalir di dalamnya, dan QPACK
menggunakan sepasang aliran searah tercadang per arah sebagaimana ditetapkan
oleh RFC.

## Peta modul {#module-map}

| Aspek | Modul | Tipe utama |
|---------|--------|-----------|
| Lapisan bingkai (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Pengaturan | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Permintaan / respons | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Fasad klien | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Fasad server | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Penggerak koneksi | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Prioritas (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| Penyandi QPACK | `core.net.h3.qpack.encoder` | `encode_field_section` |
| Pengurai QPACK | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| Tabel statis QPACK (99 entri) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| Tabel dinamis QPACK | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, kapasitas + pengusiran |
| Huffman (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, tabel kanonis |
| Galat | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Klien runtime QUIC langsung | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Server runtime QUIC langsung | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Pembingkaian HTTP/3 & QPACK runtime | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## Data permintaan dan respons {#request-and-response-data}

`H3Request.get(authority, path)` dan `H3Request.post(authority, path, body)`
membangun permintaan. Panggil `with_header(name, value)` untuk menambahkan
bidang. `H3Response` yang dikembalikan mengekspos statusnya, header terurut,
byte badan, dan trailer. Setiap `QpackHeaderField` memiliki bidang publik
`name` dan `value`. Nama yang berulang mempertahankan urutan penyisipannya.

`H3Request.body_bytes()` meminjam payload. Mengonsumsi permintaan dengan
`into_parts()` menghasilkan metode, skema, otoritas, target permintaan,
bidang biasa, dan badannya, dalam urutan tersebut. Weft membelah target pada
`?` pertama. Target `/cogs` dan `/cogs?` masing-masing menghasilkan kueri
yang tidak ada dan kueri kosong. Otoritas HTTP/3 menyediakan nilai `host`.
Bidang header berulang lainnya menjaga urutannya. Metode ekstensi `TRACE`
dipetakan ke `Method.Trace`, dan metode yang tidak didukung mengembalikan
`WeftError.MethodNotAllowed`.

Untuk menyediakan bidang berulang dalam respons, tambahkan setiap nilai ke
`Headers` dan teruskan ke `Response.with_headers(headers)`. Konversi Weft
mempertahankan status, bidang terurut, dan badan. Pada macOS, kompilator
natif menolak konversi yang membaca array terkemas lintas alur kontrol;
interpreter mengeksekusi konversi yang sama.

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` mengantrekan bingkai HEADERS
dengan `:status` terlebih dahulu, bingkai DATA untuk badan tidak kosong, dan
bingkai HEADERS kedua untuk trailer tidak kosong. Penulisan yang diantrekan
membawa FIN. Untuk mengambil byte aliran yang telah disandikan, panggil
`drain_outbound()`.

Panggil `into_parts()` pada setiap `StreamWrite` keluar untuk mengambil ID
aliran, byte, dan flag FIN-nya. Peer dapat menerima bingkai satu byte pada
satu waktu. `take_request()` dan `take_response(stream_id)` mengirimkan pesan
yang telah selesai satu kali, setelah FIN. Respons informasional membiarkan
aliran tetap terbuka untuk respons akhir. Bidang trailer respons tetap
terpisah dari header awalnya. DATA sebelum header awal dan FIN di dalam
bingkai parsial adalah galat. Jalur kirim dan terima ini berjalan di
interpreter; pada macOS kompilasi natif berhenti pada array kerja berukuran
tetap milik pengurai Huffman.

## Pengaturan koneksi dan transpor {#connection-settings-and-transport}

`H3Settings.defaults()` membiarkan batas ukuran bagian-bidang tidak
ditentukan. Gunakan `with_field_section_limit(maximum)` untuk mengiklankan
batas berhingga, termasuk nol. Teruskan pengaturan hasilnya ke
`ClientOptions.with_settings` atau `ServerOptions.with_settings`. Koneksi
menulisnya pada bingkai aliran-kontrol pertamanya. Lihat
[Bingkai HTTP/3](/id/docs/stdlib/net/http3/frames).

Penggerak koneksi HTTP/3 menerima byte aliran QUIC dan mengantrekan penulisan
keluar. Klien tingkat tinggi menyelesaikan peer dan membangun state HTTP/3.
Pembacaan transpornya mengembalikan batch kosong dan penulisannya membuang
batch tersebut, sehingga permintaan melalui fasad ini tidak menerima respons
jaringan. `H3Server.bind` membuka titik akhir UDP dan mengembalikan galat bind
untuk alamat yang tidak valid atau port yang sedang digunakan. Teruskan port
nol untuk meminta port yang tersedia, baca alamat terikat dengan
`local_addr()`, dan lepaskan dengan `close().await`. Setiap permintaan yang
selesai mendapat satu pemanggilan handler. Server membaca badan dari aliran
QUIC yang terautentikasi dan mengirim header serta badan respons pada aliran
yang sama. Listener melepaskan soketnya ketika tugas pemiliknya dibatalkan.

Kedua konstruktor klien mensyaratkan URL HTTPS dengan host. Keduanya
menggunakan port 443 ketika otoritas menghilangkan port dan mempertahankan
port eksplisit pada otoritas HTTP. Literal IPv6 berkurung siku diurai secara
lokal. Informasi pengguna dan jalur permintaan dikecualikan dari otoritas.
Konstruktor yang dilanjutkan menolak data awal yang lebih besar dari jatah
tiket sebelum menyelesaikan peer.

Klien tingkat tinggi mengekspos `get(path)`, `post(path, content_type, body)`,
dan `send(&request)`. Server menerima penutup (closure) dengan `run(handler)`
atau implementasi `H3Handler.serve(&self, req)` dengan `run_with(handler)`.

## QPACK {#qpack}

[QPACK](./qpack.md) menyandikan bidang header HTTP menggunakan tabel statis
99-entri, string literal, dan tabel dinamis opsional. Penyandi mengirim
perubahan tabel pada aliran terpisah. Bagian bidang dapat tiba sebelum entri
yang dibutuhkannya.

### Satu sesi, kedua arah {#one-session-both-directions}

Gunakan `core.net.h3.qpack.QpackSession` saat Anda mengelola kedua aliran
kontrol. Argumen pertama untuk `new` membatasi tabel penyandi dan argumen
kedua membatasi tabel pengurai. Dengan kedua kapasitas disetel ke nol,
`encode_field_section` dan `decode_field_section` bekerja tanpa lalu lintas
aliran-kontrol apa pun.

Untuk referensi dinamis, setel kapasitas penyandi dan panggil `encode_stream`
serta `decode_stream` dengan ID aliran dan batas aliran-terblokir. Tukarkan
pembaruan penyandi dan umpan balik pengurai secara berurutan. Ketika penguraian
mengembalikan `QpackProgress.Blocked`, simpan blok asli dan coba lagi setelah
memproses pembaruan penyandi. Pemanggil menjadwalkan percobaan ulang dan
pembatalan.

### Cakupan uji known-answer {#known-answer-test-coverage}

| Uji | Berkas |
|------|------|
| Tabel statis — 99 entri + penolakan di luar rentang | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Bolak-balik Huffman (RFC 7541 §C.4 + uji beban 256-byte) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Bolak-balik penyandi/pengurai (4 varian representasi) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Prioritas {#priorities}

`core.net.h3.priority` mengurai header `priority` (RFC 9218 §4) dan bingkai
`PRIORITY_UPDATE` (§6). Prioritas membawa dua parameter:

- `u` — **urgensi**, bilangan bulat 0–7 (0 paling tinggi), bawaan 3.
- `i` — **inkremental**, boolean, bawaan `false`. Saat `true`, server dapat
  menyelang-nyeling potongan DATA dari beberapa permintaan konkuren pada
  urgensi yang sama.

```verum
// Tipenya adalah `H3Priority`, dan `urgency` / `incremental` adalah BIDANG,
// bukan metode pengakses. Tidak ada tipe `Urgency` — urgensi adalah
// `UInt8` dalam 0..7 (0 = tertinggi, bawaan 3) sesuai RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` adalah fungsi BEBAS dan menerima NILAI header mentah sebagai
// byte, bukan Text — tidak ada `H3Priority.parse`.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Prioritas hanyalah petunjuk — penjadwal sisi server menggunakannya untuk
mengurutkan bingkai DATA keluar tetapi tidak wajib mematuhinya (sesuai §5).

## Kontrak penyempurnaan {#refinement-contracts}

Invarian H3 (sebagian besar H3 adalah pergeseran tingkat byte, tetapi tabel
dinamis QPACK membawa satu invarian):

| Invarian | Modul |
|-----------|--------|
| Ukuran tabel dinamis ≤ kapasitas yang dinegosiasikan | `qpack.dynamic_table` |
| Pohon Huffman bingkai HEADERS terbentuk dengan baik (RFC 7541 Lampiran B) | `qpack.huffman` |
| ID aliran kontrol < 4 (tercadang) | `connection` |

## Halaman pendalaman {#deep-dive-pages}

- [Bingkai (RFC 9114 §7)](/id/docs/stdlib/net/http3/frames) — seluruh 7 tipe
  bingkai tepat-byte, legalitas kontrol-vs-permintaan, pengenal SETTINGS.
- [QPACK (RFC 9204)](/id/docs/stdlib/net/http3/qpack) — tabel statis + dinamis,
  codec bilangan-bulat-berawalan, Huffman, instruksi aliran penyandi /
  pengurai, bagian bidang.
- [Prioritas (RFC 9218)](/id/docs/stdlib/net/http3/priority) — `H3Priority`,
  bingkai `PRIORITY_UPDATE`, penguraian Structured-Header.
- [Push server (§4.6 + §7.2.5)](/id/docs/stdlib/net/http3/server-push) —
  `PushEmitter`, siklus hidup `push_id`, `MAX_PUSH_ID` / `CANCEL_PUSH`.

## Status {#status}

`core.net.h3` dan `core.net.http3` menyediakan codec bingkai HTTP/3 Verum murni,
primitif QPACK tabel statis dan dinamis, penguraian prioritas RFC 9218,
pemancar push server, dan fasad klien/server. Cakupan kesesuaian di seluruh
`net/h3` dan `net/http3` bersifat parsial, dengan cakupan interpreter untuk
rangkaian bingkai, QPACK, prioritas, dan push di samping pemeriksaan AOT natif
terarah (tipe bingkai, varint, DATA, GOAWAY, SETTINGS, dan awalan
aliran-kontrol). Sesi QPACK tabel-dinamis memerlukan penjadwalan pemanggil
eksplisit untuk aliran terblokir, dan kompilasi natif pada macOS terkena
keterbatasan penurunan array terkemas dan array kerja Huffman yang dicatat di
atas. Konsultasikan `core-tests/INVENTORY.md` untuk baris kesesuaian per
submodul.

## Lihat juga {#see-also}

- [`core.net.quic`](/id/docs/stdlib/net/quic/) — transpor yang ditumpangi HTTP/3.
- [`core.net.tls13`](/id/docs/stdlib/net/tls/) — jabat tangan TLS 1.3 yang dikonsumsi QUIC.
- [`core.net.weft`](/id/docs/stdlib/net/weft/overview) — middleware (pemutus
  sirkuit, percobaan ulang, pembatas laju) berada di atas H3 pada sisi server.
