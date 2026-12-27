---
sidebar_position: 5
title: "Listener — loop accept, penghentian dua fase, SO_REUSEPORT"
description: "Listener TCP dengan loop accept bersama, protokol ConnectionRunner untuk varian HTTP/1.1 polos dan TLS, pengurasan anggun plus penghentian keras, isolasi tugas per koneksi, penegakan anggaran konkurensi."
status: unverified
status_detail: "Loop accept, ConnectionRunner, PlainHttp1Runner, pengurasan/penghentian dua fase, dan pengikatan SO_REUSEPORT diimplementasikan di core.net.weft.listener; penyajian native penuh dan siklus hidup penghentian memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "c03e03229773164a"
slug: "/id/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

Listener memiliki siklus hidup bind / accept. Perilaku per koneksi
dapat dipasang melalui protokol `ConnectionRunner`, sehingga satu
loop accept yang sama menggerakkan varian TCP polos (`Server<H>.serve()`),
terminasi TLS (`Server<H>.serve_tls(tls)` melalui `TlsHttp1Runner<H>`),
dan teks polos HTTP/2 *prior-knowledge* (`Server<H>.serve_h2c(limits)` melalui
`Http2cRunner<H>`) tanpa kode duplikat.

Sumber: `core/net/weft/listener.vr`.

## Mulai cepat {#quick-start}

Konfigurasikan `ListenerConfig` dengan pewaktuan pengurasan anggun, `SO_REUSEPORT`, dan batas konkurensi per-IP:

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## Ringkasan API {#api-summary}

| Simbol | Peran | Perilaku utama |
|---|---|---|
| `ListenerConfig` | Konfigurasi loop accept & pengurasan | `default()` menyetel maks 10.000 koneksi, masa tenggang pengurasan 30 dtk, batas 100 per IP; pembangun `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Protokol per koneksi yang dapat dipasang | `run(&self, stream, peer)` menggerakkan koneksi yang diterima; `refuse_overloaded(&self, stream)` menolak koneksi saat anggaran habis. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Runner protokol bawaan | HTTP/1.1 polos (memunculkan penulis `503` berbatas 1 dtk saat kelebihan beban), HTTP/1.1 dengan terminasi TLS, dan kerangka h2c *prior-knowledge* (saat ini mengembalikan `501 Not Implemented`). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Primitif anggaran konkurensi | Penghitung koneksi aktif global dan per-IP dengan pelepasan RAII saat dilepas. |

:::caution{title="Cakupan listener dan penghentian"}

Kontrol interpreter dan native terfokus mempertahankan nilai tersimpan melalui
`Shared<AtomicBool>` dan `Shared<AtomicInt>`. Pemeriksaan atomik ini tidak
membuktikan siklus hidup listener, pembatalan, atau penghentian yang lengkap.

Kontrol HTTP interpreter mencakup respons biner, tenggat waktu tajuk, dan
pembatalan sebelum membaca. Masa hidup penjaga mutex masih belum lengkap, serta
propagasi pembatalan native dan penyajian ujung-ke-ujung memerlukan validasi
terpisah. Perlakukan API di bawah ini sebagai kontrak yang tunduk pada batasan tersebut; lihat
[cakupan backend asinkron](/id/docs/stdlib/async#backend-coverage) dan
[masa hidup penjaga](/id/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` menggunakan batas 10.000 koneksi, pengaturan
koneksi HTTP/1 bawaan, masa tenggang pengurasan 30 detik, dan batas per IP sebesar
100. `max_connections()` membaca batas koneksi yang dikonfigurasi.

Pada `WeftApp`, `with_max_connections(n)`, `with_connection_config(cfg)`, dan
`with_listener_config(cfg)` mengonfigurasi anggaran koneksi dan pengaturan per
koneksi (`listener_config()` meminjam konfigurasi yang dihasilkan). Pada
`ListenerConfig`, `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`,
dan `with_io_uring_strategy` mengonfigurasi penghentian anggun, berbagi port,
batas per rekan, dan pemilihan strategi accept Linux.

## `ConnectionRunner` — strategi per koneksi yang dapat dipasang {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Gerakkan satu koneksi yang diterima hingga selesai. Memiliki aliran.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Tolak koneksi karena anggaran tingkat listener
    /// habis. Dipanggil secara sinkron di dalam loop accept;
    /// berjalan di tugas accept, bukan tugas yang dimunculkan.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Pengimplementasi menentukan:

- apakah akan membungkus soket dalam TLS atau transport lainnya,
- protokol mana yang digunakan (HTTP/1.1, HTTP/2 melalui ALPN, WebSocket),
- apa yang disampaikan kepada klien yang ditolak karena kelebihan beban.

Dua pengimplementasi HTTP/1.1 tersedia di pustaka standar:

- `PlainHttp1Runner<H>` — HTTP/1.1 plaintext, menolak kelebihan beban dengan
  `503 Service Unavailable` minimal.
- `TlsHttp1Runner<H>` — membungkus aliran dalam TLS sebelum HTTP/1.1,
  secara diam-diam membuang soket kelebihan beban (tidak dapat berbicara plaintext).

Ditambah `Http2cRunner<H>` untuk koneksi HTTP/2 teks polos *prior-knowledge*
(membaca langsung preambel klien HTTP/2 24-byte; saat ini berupa kerangka yang
membalas `501 Not Implemented` tanpa mengirimkan ke `app`).

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` mengimplementasikan `ConnectionRunner`, `Clone`, dan (untuk
`H: Send + Sync`) `Send` serta `Sync`. `run` memanggil `serve_http1` dari
`core.net.weft.connection`. `refuse_overloaded` memunculkan tugas terpisah dengan
batas waktu 1.000 ms untuk menulis respons tetap `503 Service Unavailable` tanpa
menghambat penerimaan koneksi baru.

## `accept_loop` — inti bersama untuk setiap varian server Weft {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Generik atas runner — polimorfisme tanpa biaya melalui
monomorfisasi, tanpa objek protokol berkotak pada jalur panas. Loop tersebut:

1. Memeriksa token pembatalan; berhenti jika dibatalkan.
2. Memeriksa bendera `draining`; berhenti jika pengurasan diminta.
3. Memanggil `listener.accept_cancellable(&token)`. Pada galat selain
   pembatalan (`EMFILE` dll.) tidur 10 ms sebelum mencoba ulang.
4. Saat berhasil, loop accept mencari rekan di petanya sendiri dan
   memperoleh slot per rekan, lalu slot koneksi global. Koneksi yang
   ditolak masuk ke `runner.refuse_overloaded`.
5. Tugas koneksi menerima tiketnya dan runner yang berbagi
   handler. Melepas tiket membebaskan penghitung. Peta rekan
   tetap berada di loop accept.

Setelah loop keluar, melakukan pengurasan: menunggu koneksi yang tersedia
selesai hingga `drain_grace_ms` (berbasis poll, tik 50 ms).

## `Server<H>` — server HTTP/1.1 TCP polos {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Ikat listener TCP dan bungkus dengan handler yang diberikan.
    /// Mematuhi config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Pengurasan anggun: berhenti menerima koneksi baru dan memberi sinyal
    /// koneksi keep-alive untuk mencap `Connection: close` berikutnya.
    public fn begin_drain(&self)

    /// Penghentian penuh: pengurasan ditambah pembatalan token. Handler yang berjalan
    /// melihat pembatalan pada titik await berikutnya.
    public fn shutdown(&self)

    /// Jalankan HTTP/1.1 polos hingga token terpicu atau listener terkuras.
    public async fn serve(self) -> Result<(), Text>

    /// Jalankan HTTP/1.1 dengan terminasi TLS menggunakan `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Jalankan HTTP/2 teks polos prior-knowledge menggunakan `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## Koneksi WebSocket {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` mengambil kepemilikan satu
handler. Setiap koneksi yang diterima meneruskan `WsSession`-nya sendiri ke metode
`on_connect` milik handler tersebut. Oleh karena itu penghitung yang disimpan di dalam handler
mengamati setiap sesi yang dilayani oleh server tersebut. Tipe handler harus mengimplementasikan
`WsHandler`, `Send` dan `Sync` serta memenuhi `'static`. Tipe ini dapat menyimpan status
yang tidak memiliki implementasi `Clone`.

## Penghentian dua fase {#two-phase-shutdown}

Tahap 1 — `begin_drain()`:

- Bendera `draining` berubah menjadi `true`.
- Loop accept memeriksa bendera di awal setiap iterasi lalu berhenti.
- Koneksi keep-alive yang ada mendeteksi bendera pada pesan HTTP/1.1
  berikutnya dan mencap `Connection: close` pada respons,
  sehingga klien terputus dengan bersih setelah satu putaran lagi.

Tahap 2 — `shutdown()`:

- Memanggil `begin_drain()`.
- Membatalkan token pembatalan.
- Tugas koneksi yang sudah berjalan mengamati pembatalan pada titik `.await`
  sadar-pembatalan berikutnya melalui token listener yang dikloning.
- Setelah melakukan polling hingga `drain_grace_ms` (interval 50 ms), `accept_loop`
  mengembalikan `Result.Ok(())` meskipun tugas koneksi yang terpisah belum keluar.

Kedua fase ini memberi operator pilihan: pengurasan lunak (tidak ada
koneksi baru, selesaikan yang tersedia) versus penghentian keras (batalkan semuanya
dengan masa tenggang).

## Serah terima biru/hijau `SO_REUSEPORT` {#soreuseport-blue-green-handoff}

Ketika dikonfigurasi dengan `.with_reuseport(true)` (`ListenerConfig.reuseport` bersifat
privat), `ListenerConfig.bind_listener` mengikat melalui `TcpListener.bind_reuseport`,
yang memungkinkan beberapa proses mengikat port yang sama. Polanya:

1. Proses baru dimulai dengan `reuseport: true`. Baik proses lama maupun baru
   menerima koneksi secara bersamaan.
2. Proses baru mengumumkan siap, proses lama memulai pengurasan.
3. Setelah proses lama menguras semua yang tersedia, proses tersebut keluar.
4. Proses baru kini memiliki port tersebut.

Nol koneksi terputus, tanpa jeda listener.

Untuk QUIC / UDP, pola serupa menggunakan router ID-koneksi eBPF
sehingga koneksi QUIC yang ada terus mendarat pada proses lama
sementara yang baru masuk ke proses baru. Dukungan perutean ID-koneksi eBPF
untuk QUIC ini belum diimplementasikan.

## Propagasi pembatalan {#cancellation-propagation}

Masa hidup koneksi dibatasi oleh:

- token pembatalan tingkat listener (`shutdown()`),
- `ConnectionConfig.idle_deadline_ms` per koneksi yang ditegakkan oleh `read_until` di dalam `serve_http1`,
- `TimeoutLayer.ms(N)` per permintaan,
- galat tingkat protokol (RST, GOAWAY).

Token milik listener dikloning ke dalam setiap tugas koneksi yang dimunculkan.
Ketika token tingkat listener dibatalkan, setiap koneksi yang tersedia
melihatnya pada `.await` berikutnya — `read_cancellable`,
`write_cancellable`, penerimaan kanal, penantian pewaktu — semuanya memeriksa
token tersebut. Ini adalah batas propagasi yang dimaksudkan; kebenaran penghentian
dan pembersihan native penuh tetap tunduk pada batasan cakupan di atas.

## Keterbatasan yang diketahui {#known-limitations}

- Kontrol atomik dan HTTP interpreter terfokus tidak membuktikan kebenaran penyajian atau penghentian native penuh (lihat peringatan di atas).
- Accept multi-bidik `io_uring`, buffer tetap terdaftar, dan pengiriman zero-copy memerlukan intrinsik kernel tambahan di Linux.
- Perutean ID-koneksi eBPF untuk restart UDP/QUIC biru/hijau tanpa terputus belum diimplementasikan.

## Dokumentasi terkait {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — alur HTTP/1.1](./connection)
- [WeftApp](./overview)
