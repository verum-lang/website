---
sidebar_position: 1
title: "core.net.h3 & core.net.http3 — HTTP/3 + QPACK"
description: "HTTP/3 (RFC 9114), QPACK (RFC 9204), prioritas ekstensibel (RFC 9218), server push, streaming, dan WebTransport di atas QUIC dalam Verum murni."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus di seluruh rangkaian HTTP/3 dan QPACK: core.net.h3.error dan core.net.http3.qpack berstatus stable, sedangkan rangkaian payung net/h3 dan net/http3 beserta h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} dan http3/{client, error, frame, server} memiliki cakupan partial; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/id/docs/stdlib/net/http3"
---

# `core.net.h3` & `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Tumpukan HTTP/3 Verum murni milik Verum (**Cincin 5 — domain** di `core/rings.toml`) mengimplementasikan HTTP/3, kompresi header QPACK, prioritas ekstensibel, server push, penulis respons streaming, dan WebTransport di atas [`core.net.quic`](/id/docs/stdlib/net/quic/).

## Memilih lapisan HTTP/3 {#choosing-an-http3-layer}

| Kebutuhan | Namespace | Tipe & titik masuk utama |
| --- | --- | --- |
| Klien atau server HTTP/3 langsung di atas soket QUIC/UDP | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Mesin status RFC 9114 sans-I/O, transpor kustom, atau pengujian deterministik | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Kompresi header QPACK tanpa status atau dinamis (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Prioritas HTTP ekstensibel (RFC 9218) dan penjadwalan Weft | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Server push, badan streaming bertekanan-balik, atau WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Mulai cepat {#quick-start}

Konstruksikan `H3Response` dengan header berulang, trailer, dan batas bagian field `H3Settings` eksplisit tanpa membuka soket UDP:

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## Keselarasan spesifikasi {#specification-alignment}

| Spesifikasi | Judul | Cakupan |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Kodek bingkai, `SETTINGS`, aliran kontrol/push searah, permintaan, respons, server push |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Tabel statis 99-entri, tabel dinamis, bilangan bulat berawalan, aliran pengenkode/pendekode, bagian field |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Header `priority`, bingkai `PRIORITY_UPDATE`, pengurutan `H3Priority` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman table | Kodek Huffman kanonik bersama untuk HPACK dan QPACK |

## `core.net.h3` vs `core.net.http3` {#core-net-h3-vs-core-net-http3}

Tumpukan HTTP/3 terbagi menjadi dua namespace yang bekerja sama dan berbagi satu sumber kebenaran konstanta kawat serta kode galat:

- **`core.net.h3`** adalah **mesin protokol sans-I/O**: bingkai kawat RFC 9114 (`H3Frame`), `H3Settings`, mesin status `H3Connection`, `H3Request`/`H3Response`, kodek QPACK lengkap (`static_table`, `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`, `session`), prioritas RFC 9218 (`H3Priority`), server push (`PushEmitter`), streaming bertekanan-balik (`H3DataSink`/`H3StreamingResponse`), primitif sesi WebTransport (`WtSession`), serta fasad protokol bertipe (`H3Client`/`H3Server`).
- **`core.net.http3`** adalah **lapisan runtime QUIC langsung** yang dibangun persis di atas `core.net.h3` dan `core.net.quic.{QuicConnection, QuicListener, QuicStream}`: payungnya mengekspor ulang `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame`, serta adaptor `QpackEncoder`/`QpackDecoder` yang menerima nilai `HeaderField` HTTP/2 (sementara `Http3Response` berada di `core.net.http3.client` dan `Http3Request`/`Http3RequestHandle` berada di `core.net.http3.server`). Tipe kode galatnya disatukan langsung sebagai `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, dan `core.net.http3.frame` mengambil konstanta tipe-bingkai RFC 9114 (`FT_*`) dan `SETTINGS` (`SETTING_*`) langsung dari `core.net.h3.frame`.

Gunakan `core.net.http3.{Http3Client, Http3Server}` saat membuka koneksi jaringan QUIC nyata. Gunakan `core.net.h3.*` secara langsung saat menggerakkan transpor kustom, menguji secara deterministik, atau menyematkan kodek HTTP/3 dan QPACK di dalam proksi dan kerangka kerja seperti `core.net.weft.h3` (`WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`) dan `core.net.weft.http3` (`WeftQuicConfig`, `Http3WeftServer<H>`).

## Peta modul {#module-map}

| Aspek | Modul | Tipe & fungsi kunci |
| --- | --- | --- |
| Kodek bingkai | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Pengaturan | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Permintaan / respons | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Mesin status koneksi | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Prioritas (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Server push (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Badan streaming | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| Pengenkode / pendekode QPACK | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| Sesi QPACK | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| Tabel QPACK | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| Primitif kawat QPACK | `core.net.h3.qpack.{instructions, integer, huffman}` | Instruksi aliran pengenkode/pendekode, bilangan bulat berawalan RFC 9204 §4.1.1, Huffman RFC 7541 §B |
| Fasad protokol | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Galat | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, kode QPACK `0x0200`–`0x0202`) |
| Klien runtime QUIC langsung | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Server runtime QUIC langsung | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Adaptor runtime | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (bersumber dari `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (ekspor ulang `core.net.h3.error.H3ErrorCode`) |

## Data permintaan dan respons {#request-and-response-data}

`H3Request.get(authority, path)` dan `H3Request.post(authority, path, body)` mengonstruksi permintaan, dan `.with_header(name, value)` menambahkan field dalam urutan penyisipan. Setiap `QpackHeaderField` mengekspos field publik `name` dan `value`. `H3Request.body_bytes()` meminjam muatan, dan `into_parts()` mengonsumsi permintaan menjadi `(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` mengantrekan bingkai `HEADERS` yang diawali `:status`, bingkai `DATA` untuk muatan tak-kosong, dan bingkai `HEADERS` ekor untuk trailer tak-kosong dengan `FIN` disetel. Panggil `drain_outbound()` dan `StreamWrite.into_parts()` untuk mengekstrak `(stream_id, bytes, fin)`. Rekan dapat mengirimkan bita secara bertahap; `take_request()` dan `take_response(stream_id)` mengembalikan pesan selesai satu kali setelah `FIN`. Respons informasional `1xx` menjaga aliran tetap terbuka untuk respons akhir, sedangkan `DATA` sebelum `HEADERS` awal atau `FIN` di tengah bingkai mengembalikan galat protokol.

Saat menjembatani ke Weft (`core.net.weft.h3_conversion`), target terbelah pada `?` pertama (membedakan kueri absen `/cogs` dari kueri kosong `/cogs?`), authority memetakan ke `host`, header berulang mempertahankan urutan, `TRACE` memetakan ke `Method.Trace`, dan metode tak dikenal mengembalikan `WeftError.MethodNotAllowed`.

:::note{title="Catatan kompilator natif macOS"}
Jalur konversi respons HTTP/3 dan dekode Huffman QPACK berjalan di interpreter; kompilasi AOT macOS natif saat ini menolak array kerja berukuran tetap milik pendekode Huffman dan pembacaan array terkemas melintasi alur kendali dalam konversi Weft.
:::

## Kode galat dan konstanta kawat terpadu {#unified-error-codes-and-wire-constants}

`core.net.http3` menggunakan ulang definisi protokol di `core.net.h3` secara langsung alih-alih menduplikasi tabel kawat:

- **`core.net.http3.error`**: menyatukan kode galat melalui `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, sehingga `Http3ErrorCode` dan `H3ErrorCode` adalah tipe yang identik yang membawa semua konstanta RFC 9114 §8.1 (`0x0100`–`0x0110`) dan RFC 9204 §6 (`0x0200`–`0x0202`) bersama `Display`, `Debug`, `PartialEq`, dan `Eq`.
- **`core.net.http3.frame`**: memasang konstanta tipe-bingkai RFC 9114 (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`, `FT_GOAWAY`, `FT_MAX_PUSH_ID`) dari `core.net.h3.frame` untuk `H3FrameType.to_u64` serta mengaliaskan `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE`, dan `H3_SETTINGS_QPACK_BLOCKED_STREAMS` langsung ke `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`.

## Pengaturan koneksi dan fasad transpor {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` menghilangkan `MAX_FIELD_SECTION_SIZE` (`0x06`); panggil `with_field_section_limit(max)` untuk mengiklankan batas eksplisit (termasuk `0`). Teruskan pengaturan ke `ClientOptions.with_settings` atau `ServerOptions.with_settings`.
- Di `core.net.h3`, `H3Server.bind` membuka titik akhir UDP nyata (`port 0` menetapkan port efemeral, diperiksa melalui `local_addr()`, dilepaskan melalui `close().await`), menyalurkan setiap permintaan selesai ke sebuah closure (`run`) atau `H3Handler.serve` (`run_with`). Untuk aplikasi Weft, `core.net.weft.h3` membungkus `H3Server` dengan `WeftH3Config` (`server`, `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`), `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`), dan `WeftH3RequestHandler<H>` (yang mengimplementasikan `H3Handler`). Sebaliknya, `core.net.h3.client.H3Client` saat ini menghubungkan pasangan baca/tulis transpor stub — gunakan **`core.net.http3.Http3Client`** untuk I/O klien QUIC langsung di atas UDP.
- `H3Client.connect` dan `H3Client.connect_resumed` (`core.net.h3.client`) memvalidasi URL HTTPS ber-host (bawaan ke port `443`, menangani literal IPv6 berkurung siku, mengupas userinfo dan jalur dari `:authority`), dan `connect_resumed` menolak data awal yang dilanjutkan jika melampaui jatah tiket sesi sebelum resolusi rekan. `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` terhubung langsung ke `SocketAddr` yang telah diresolusi.

## QPACK (`core.net.h3.qpack` & `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/id/docs/stdlib/net/http3/qpack) mengompresi header menggunakan tabel statis 99-entri, string literal/Huffman, dan tabel dinamis opsional yang disinkronkan melalui aliran pengenkode dan pendekode searah khusus.

- Untuk pembingkaian statis-saja tanpa status, gunakan `encode_field_section` / `decode_field_section` (atau `QpackSession.new(0, 0)`).
- Untuk kompresi tabel dinamis, konstruksikan `QpackSession.new(encoder_cap, decoder_cap)` (atau `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) serta tukarkan pembaruan pengenkode dan pengakuan pendekode secara berurutan. Saat pendekodean mengembalikan `QpackProgress.Blocked`, pertahankan blok header dan coba ulang setelah menerapkan bita aliran-pengenkode tambahan.

## Prioritas (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` memodelkan urgensi RFC 9218 (`0..=7`, `0` tertinggi, bawaan `3`) dan pengiriman inkremental (`Bool`, bawaan `false`). Field-nya bersifat privat; baca melalui `urgency(&self) -> UInt8`, `is_incremental(&self) -> Bool`, dan bandingkan urutan prioritas dengan `beats(&self, other: &H3Priority) -> Bool`:

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` bersifat saran (advisory); penjadwal dan `core.net.weft.h3_priority.PrioritySlot` milik Weft mengonsumsinya secara eksplisit.

## Invarian protokol {#protocol-invariants}

| Invarian | Modul |
| --- | --- |
| Hunian bita tabel dinamis tidak pernah melampaui kapasitas ternegosiasi; entri terujuk tidak digusur | `core.net.h3.qpack.dynamic_table` |
| Pendekode Huffman RFC 7541 Lampiran B kanonik menolak simbol EOS dan padding tidak valid | `core.net.h3.qpack.huffman` |
| Tipe aliran searah kontrol, push, dan QPACK divalidasi sebelum penyaluran bingkai | `core.net.h3.{frame, connection}` |

## Halaman pendalaman {#deep-dive-pages}

- [Bingkai (RFC 9114 §7)](/id/docs/stdlib/net/http3/frames) — seluruh varian bingkai, prefiks tipe-aliran, aturan legalitas, ID `SETTINGS`, `GOAWAY`.
- [QPACK (RFC 9204)](/id/docs/stdlib/net/http3/qpack) — bilangan bulat berawalan, tabel statis/dinamis, instruksi aliran pengenkode/pendekode, kodek Huffman, API sesi.
- [Prioritas (RFC 9218)](/id/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, penguraian Structured-Header, dan `PrioritySlot` Weft.
- [Server push (RFC 9114 §4.6)](/id/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID`, dan `CANCEL_PUSH`.

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `core.net.h3` (payung) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (payung) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` & `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## Lihat juga {#see-also}

- [`core.net.quic`](/id/docs/stdlib/net/quic/) — transpor QUIC v1 yang membawa aliran HTTP/3.
- [`core.net.tls13`](/id/docs/stdlib/net/tls/) — jabat tangan TLS 1.3 yang menegosiasikan ALPN `"h3"`.
- [`core.net.http2`](/id/docs/stdlib/http2) — HTTP/2 + HPACK yang berbagi buku kode Huffman.
- [`core.net.weft`](/id/docs/stdlib/net/weft/overview) — kerangka kerja server HTTP yang mengintegrasikan handler dan prioritas HTTP/3.
