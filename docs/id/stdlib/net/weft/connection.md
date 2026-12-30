---
sidebar_position: 8
title: "Connection — alur HTTP/1.1"
description: "Loop keep-alive HTTP/1.1 per koneksi dengan dekode masukan chunked, tenggat waktu fase, batas ukuran muatan, negosiasi penutupan koneksi sadar-pengurasan, dan pembatalan pada setiap pembacaan."
status: partial
status_detail: "core-tests/net/weft/connection lulus di bawah interpreter, mencakup nilai bawaan/kloning ConnectionConfig dan varian ConnError; penyajian HTTP/1.1 ujung-ke-ujung dan paritas AOT native memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/id/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Alur HTTP/1.1 per koneksi. Satu tugas yang dimunculkan menggerakkan satu
aliran `WeftTransport` (TCP polos, TCP terbungkus TLS, atau transport kustom)
melalui loop keep-alive sementara permintaan berdatangan, lalu keluar ketika klien
menutup, listener melakukan pengurasan, tenggat waktu habis, atau token pembatalan
terpicu.

Sumber: `core/net/weft/connection.vr`.

## Mulai cepat {#quick-start}

Buat konfigurasi HTTP/1.1 per koneksi menggunakan batas standar dan tenggat waktu fase:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## Ringkasan API {#api-summary}

| Simbol | Peran | Perilaku utama |
|---|---|---|
| `ConnectionConfig` | Batas & tenggat waktu per koneksi | `default()` menyetel permintaan maks 1 MiB, penyangga baca 16 KiB, keep-alive aktif, tenggat waktu 5 dtk header / 30 dtk isi / 60 dtk menganggur; `with_pool` dan `with_arena_pool` mengaktifkan slab/arena ter-pool. |
| `serve_http1<T, S>(...)` | Loop alur keep-alive HTTP/1.1 | Memeriksa `CancellationToken` dan bendera `draining` listener di setiap putaran, menegakkan tenggat waktu fase, mencap `x-weft-submitted-at`, dan memanggil `Handler`. |
| `ConnError` | ADT kegagalan koneksi bertipe | Membedakan `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), sintaksis wire cacat (`Parse`), dan galat I/O transport; mengimplementasikan `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // bawaan 1 MiB
    public read_buffer_capacity: Int,       // bawaan 16 KiB
    public keep_alive: Bool,                // bawaan true
    public header_deadline_ms: Int,         // bawaan 5_000 (0 menonaktifkan)
    public body_deadline_ms: Int,           // bawaan 30_000 (0 menonaktifkan)
    public idle_deadline_ms: Int,           // bawaan 60_000 (0 menonaktifkan)
    pool: Maybe<Shared<BufferPool>>,        // privat; bawaan Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // privat; bawaan Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` mengimplementasikan `Clone`. Penimpaan tingkat aplikasi mengalir
melalui `WeftApp.with_connection_config(cfg)` (`ListenerConfig.connection` bersifat
privat dan `ListenerConfig.with_connection_config` adalah `public(in core.net.weft)`).
Memilih `with_pool` menyewa satu slot `BufferHandle` per pesan dan mencerminkan
pembacaan yang masuk ke dalam slab tersebut; memilih `with_arena_pool` menyewa
`ArenaLease` per permintaan yang arenanya diatur ulang saat dilepas.

## `serve_http1` — titik masuk alur {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

Runner memiliki handler selama durasi koneksi. Loop
HTTP/1.1 meminjam handler tersebut di setiap permintaan.

Perilaku:

1. **Pemeriksaan token** di awal setiap iterasi loop. Jika dibatalkan,
   mengembalikan `Result.Err(ConnError.Cancelled)`.
2. **Pemeriksaan pengurasan** — jika bendera `draining` tingkat listener disetel,
   keep-alive dinonaktifkan untuk pesan berikutnya sehingga respons
   dicap `Connection: close` dan loop keluar setelah menulisnya.
3. **Baca permintaan** — mengumpulkan byte melalui `read_until` dengan tenggat
   waktu fase aktif (`header_deadline_ms` pada permintaan pertama; `idle_deadline_ms`
   sebelum byte pertama permintaan keep-alive berikutnya, beralih ke
   `header_deadline_ms` pada byte pertama) dan memasukkan ke `HttpParser` untuk memperoleh
   `ParseProgress.Done { consumed, body_len, body_start }` atau `ParseProgress.Error`
   (galat penguraian tajuk mengembalikan `ConnError.Parse(e)` secara langsung tanpa
   menulis respons `400`). Melampaui `max_request_size` mengembalikan `413`
   (`ConnError.TooLarge`); tenggat waktu yang habis mengembalikan `408`
   (`ConnError.ReadTimeout`).
4. **Cap waktu tinggal** — mencatat `x-weft-submitted-at` (ms) sehingga
   lapisan admisi CoDel dapat menghitung waktu antre di hilir.
   Nilai apa pun yang dipasok klien dipertahankan sebagai
   `x-weft-submitted-at-client` untuk mendeteksi upaya injeksi.
5. **Baca isi** — content-length atau chunked di bawah `body_deadline_ms`. Batas keras
   pada `max_request_size`. Isi yang terlalu besar mengembalikan `413` (`ConnError.TooLarge`),
   potongan cacat mengembalikan `400` (`ConnError.Parse`), dan batas waktu isi mengembalikan
   `408` (`ConnError.ReadTimeout`).
6. **Pengiriman** ke `app.handle(request)` di dalam pagar panik `try ... recover`.
   Galat handler dirender melalui `IntoResponse`; panik handler menghasilkan
   `500 Internal Server Error` generik dengan `Connection: close` tanpa menggemakan
   muatan panik.
7. **Cap** `Connection: keep-alive` atau `Connection: close` pada
   respons berdasarkan versi HTTP, tajuk `Connection` permintaan,
   konfigurasi server, pemulihan panik, dan status pengurasan.
8. **Tulis respons** — serialisasikan bingkai respons ke dalam `List<Byte>` dan kirim
   melalui `stream.write_frame(out).await`. Galat I/O mengembalikan
   `Result.Err(ConnError.IoFailed(e))`.
9. **Ulang atau kembali** — keputusan keep-alive internal melanjutkan ke
   permintaan berikutnya atau keluar dengan bersih bersama `Result.Ok(())`.

## `ConnError` — galat loop koneksi bertipe {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // galat bertipe, bukan Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // penjaga slowloris
    | HandlerError(WeftError);
```

`ConnError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`. Varian
ini tidak pernah mencapai klien sebagai byte kawat — ini adalah klasifikasi
internal untuk pencatatan log dan metrik. Respons kawat telah selesai ditulis
(atau tidak dapat ditulis) pada saat galat muncul.

## Pencapan waktu tinggal {#sojourn-time-stamping}

Cap ini merupakan stempel waktu milidetik yang ditangkap saat koneksi mulai
membaca permintaan. `CoDelLayer` (`core.net.weft.backpressure`) membaca
`x-weft-submitted-at` dan menghitung `now - stamp` sebagai waktu tinggal
permintaan. Ketika waktu tinggal minimum yang diamati selama jendela geser
`interval_ms` (bawaan `100` ms) melampaui `target_ms` (bawaan `5` ms), CoDel
memasuki mode penjatuhan (*dropping mode*) dan menolak permintaan berlebih
dengan `WeftError.Overloaded`.

Cap ini juga berguna untuk pelacakan: durasi dari accept ke mulai-handler
memberi Anda kedalaman antrean tanpa menginstrumentasi lapisan antara.

## Pengodean transfer chunked {#chunked-transfer-encoding}

Dekode masukan chunked melewati `ChunkedDecoder` dari
`core.net.http_parser`. Dekoder diberi irisan buffer yang terakumulasi
dan memancarkan varian `ChunkProgress`:

- `ChunkOutput { consumed, data_start, data_len }` untuk muatan setiap
  potongan (koneksi menambahkan `data_len` byte ke buffer
  keluaran isi);
- `ChunkEnd { consumed }` setelah potongan berpanjang nol dan terminator trailer.
  Hitungan mencakup baris kosong terakhir.
- `ChunkNeedMore` ketika lebih banyak byte diperlukan (koneksi membaca
  lebih banyak dari aliran dan memasukkan ulang);
- `ChunkErr(error)` pada pelanggaran protokol — koneksi menulis
  respons 400 dan mengembalikan `ConnError.Parse(error)`.

Batas keras pada total ukuran isi yang didekode adalah `max_request_size`. Klien yang
berniat jahat atau mengalami bug tidak dapat menghabiskan memori dengan mengalirkan potongan
tanpa batas.

Respons sisi server menggunakan pembingkaian content-length tetap; aliran respons
chunked tidak tersedia.

## Keputusan keep-alive {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Aturan:

- Jika konfigurasi server menonaktifkan keep-alive atau listener sedang
  melakukan pengurasan, kembalikan `false`.
- Untuk HTTP/1.1: keep-alive **kecuali** klien mengirim
  `Connection: close`.
- Untuk HTTP/1.0: keep-alive **hanya jika** klien mengirim
  `Connection: keep-alive`.
- Untuk versi lain: tidak ada keep-alive (HTTP/2 / HTTP/3 menggunakan
  multipleksing masing-masing; jalur ini seharusnya tidak tercapai).

Perbandingan menggunakan `eq_ignore_case` cepat-ASCII pada nilai pinjaman —
tanpa alokasi `Text` baru per permintaan.

## Propagasi pembatalan {#cancellation-propagation}

Setiap pembacaan tajuk dan isi menggunakan `read_until` dengan
`CancellationToken` milik koneksi dan tenggat waktu fase aktif. Alurnya:

1. `accept_loop` mengkloning token tingkat listener ke dalam tugas yang
   dimunculkan.
2. `serve_http1` memeriksa `token.is_cancelled()` di awal setiap iterasi loop.
3. Di dalam `read_until`, setiap poll memeriksa `token.throw_if_cancelled()` dan
   tenggat waktu fase sebelum memanggil `poll_transport_read`.
4. Titik `await` milik handler juga dapat mengamati token yang sama ketika
   dipropagasikan melalui `provide CancellationToken = ...`.

Ketika penghentian diminta, setiap koneksi yang menganggur atau sedang membaca mengamati
pembatalan pada poll berikutnya atau dalam `idle_deadline_ms` / `header_deadline_ms`,
sementara `write_frame` yang aktif menyelesaikan pengiriman responsnya kecuali jika
transport gagal atau setengah tertutup.

## Keterbatasan yang diketahui {#known-limitations}

- Respons sisi server menggunakan pembingkaian `Content-Length` tetap; pengaliran respons chunked belum diimplementasikan di `serve_http1`.
- Pipelining permintaan HTTP/1.1 (beberapa permintaan berjalan bersamaan pada satu aliran TCP) tidak didukung.
- Peningkatan protokol HTTP (seperti WebSocket) ditangani secara terpisah oleh `WsServer` alih-alih ditingkatkan di tempat dari `serve_http1`.

## Dokumentasi terkait {#related-documentation}

- [Listener](./listener)
- [Transport](./transport)
- [TLS](../tls/)
