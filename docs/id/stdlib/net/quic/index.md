---
sidebar_position: 1
title: core.net.quic — transpor QUIC v1
description: Implementasi murni Verum dari RFC 9000 / 9001 / 9002 dengan invarian bertipe penyempurnaan dan arsitektur pompa konkurensi terstruktur.
locale: "id"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/id/docs/stdlib/net/quic"
---

# `core.net.quic` — transpor QUIC v1 {#core-net-quic-quic-v1-transport}

Implementasi murni Verum untuk QUIC versi 1 yang mencakup spesifikasi
transpor, kriptografi, dan pemulihan:

| Spesifikasi | Judul | Cakupan |
|-------------|-------|---------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Pembingkaian paket, aliran, kontrol aliran, validasi jalur, rotasi CID |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Perlindungan paket Initial / Handshake / 1-RTT, pembaruan kunci |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Akuntansi paket pemicu ACK, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Dikonsumsi oleh `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | Konstanta `version.vr` dan penanganan GREASE |

Tumpukan ini berdiri sendiri: tanpa dependensi C, tanpa celah pelolosan
intrinsik. `core.net.quic.transport` mengabstraksikan soket UDP, dan
`core.net.quic.connection_sm` menggerakkan mesin status per-koneksi melalui
aktor bercakupan `nursery` sehingga TX, RX, dan pengatur waktu deteksi
kehilangan tidak dapat hidup lebih lama dari koneksinya (aturan konkurensi
terstruktur Verum, spesifikasi §4.4).

## Peta modul {#module-map}

Modul ini disusun berdasarkan batas bagian RFC. Setiap modul memiliki
[anggaran invarian](#refinement-contracts): ketika sistem tipe dapat
mengekspresikan suatu properti keamanan, ia melakukannya melalui
penyempurnaan (refinement) — kolom ini adalah penunjuk pemenuhan
`verum verify` yang terkompilasi.

| Peran | Modul | Tipe utama |
|-------|-------|------------|
| Pemversian | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| ID Koneksi | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| Kumpulan CID | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, pipa NEW/RETIRE |
| Lapisan paket | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Kodek frame | `core.net.quic.frame` | `Frame` (27 varian), `decode_frame`, `encode_frame` |
| Rentang ACK | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — tidak tumpang tindih, menurun |
| Parameter transpor | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Kripto | `core.net.quic.crypto` | AEAD Initial/Handshake/1-RTT, perlindungan header, tag integritas Retry |
| Validasi jalur | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, anti-amplifikasi |
| Penjadwalan jalur | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Mesin status aliran | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| SM Koneksi | `core.net.quic.connection_sm` | Fase bertipe (`Initial → Handshake → OneRtt → Closing`) |
| Reset tanpa status | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Kehilangan & pemulihan | `core.net.quic.recovery` | `LossDetector`, pengambilan sampel RTT, penjadwalan PTO |
| Kontrol kemacetan | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | Protokol `CongestionCtrl` + tiga algoritma konkret |
| Pembaruan kunci (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, batas kerahasiaan/integritas |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` ember token, `PacerDecision` |
| Pengatur waktu diam (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Token alamat (§8.1.3) | `core.net.quic.address_token` | `Token` buram, tersegel AES-GCM |
| Pompa transpor / UDP | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| Fasad tingkat tinggi | `core.net.quic.api` | `QuicClient`, `QuicServer`, pembangun untuk pengguna |
| Observabilitas | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Penghitung, format eksposisi |

`WeightedScheduler.next_path(&paths)` mengembalikan `Maybe<PathId>`. Fungsi
ini memilih jalur yang memenuhi syarat dengan rasio pemilihan sebelumnya
terhadap bobot yang paling rendah. Kondisi seri mengikuti urutan jalur.
Penjadwal bersama menghitung setiap pemilihan sebelum pemanggilan berikutnya
memilih suatu jalur. Jalur yang dipensiunkan dan jalur dengan bobot nol
dilewati. Himpunan jalur yang memenuhi syarat yang kosong mengembalikan
`Maybe.None`.

## Arsitektur {#architecture}

Untuk setiap koneksi, QUIC menjalankan tiga tugas konkuren. Pompa murni Verum
memodelkannya sebagai aktor kooperatif di dalam satu cakupan `nursery` —
tidak ada hal lain yang secara legal dapat hidup lebih lama dari koneksinya,
itulah yang membuat pembuktian konkurensi terstruktur berhasil.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌───────────────────────────────┐                        │
│                    │ pengatur waktu deteksi hilang │◀─── callback PTO/OnAck │
│                    └───────────────┬───────────────┘                        │
│                                    │                                        │
│                                    ▼                                        │
│    tulis app ───▶ ┌─────────────────┐   pacing   ┌───────────────┐          │
│                   │  TX: pompa       │──────────▶│ UdpTransport   │          │
│                   │  ┌─ coalesce ────│            │ .send(dgram)   │          │
│                   │  ├─ prot. header │            └───────────────┘          │
│                   │  ├─ segel AEAD   │                                       │
│                   │  └─ build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport   │          │
│                                                   │ .recv()        │          │
│                                                   └───────┬────────┘          │
│                                                           │                    │
│                    ┌─────────────────┐                   │                    │
│    baca app  ◀── ──│  RX: pompa       │◀─── datagram ────┘                    │
│                   │  ┌─ buka header  │                                       │
│                   │  ├─ buka AEAD    │                                       │
│                   │  ├─ urai frame   │                                       │
│                   │  └─ kirim SM     │                                       │
│                   └────────┬─────────┘                                       │
│                            │                                                  │
│                            ▼                                                  │
│          SM Koneksi (bertipe)  ──▶ FC aliran ──▶ {MAX_DATA, MAX_STREAM_DATA} │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

Tiga komitmen desain membentuk setiap lapisan:

1. **Invarian bertipe penyempurnaan** di mana pun dapat diperiksa oleh mesin
   (§4.6 rentang ACK, §8.1.3 anti-amplifikasi, §5.1.1 batas CID aktif,
   RFC 9002 §7.2 batas bawah cwnd). Pelanggaran gagal di konstruktor,
   bukan di rekan (peer).
2. **Transisi fase bertipe** (`Initial → Handshake → OneRtt → Closing`)
   dikodekan sebagai parameter tipe mesin status koneksi — kompilator
   melarang pengiriman frame 1-RTT sebelum handshake selesai.
3. **Tidak ada status bersama yang dapat diubah di luar satu `nursery`**.
   Antrean TX, pengirim RX, dan pengatur waktu deteksi kehilangan adalah
   saudara di dalam cakupan koneksi; pembatalan koneksi membatalkan ketiganya
   secara atomik.

### Menerima aliran dan merotasi ID koneksi {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` mengembalikan awalan berdampingan yang dimulai pada byte
yang belum dibaca berikutnya dan sebuah flag yang menunjukkan bahwa awalan
tersebut telah mencapai ukuran akhir. Celah (gap) membiarkan byte berikutnya
tetap tersangga. Fragmen yang tumpang tindih dan berulang mengirimkan setiap
byte satu kali, termasuk ketika fragmen baru menggabungkan dua rangkaian yang
tersangga.

`CidPool.on_new_connection_id(...)` memeriksa batas aktif setelah
memperhitungkan pemensiunan (retirement) yang diusulkan. Penerimaan yang
berhasil mengembalikan urutan yang harus dipensiunkan. Penerimaan yang ditolak
mempertahankan ID aktif dan batas tinggi pemensiunan (retirement watermark).

## Kontrak penyempurnaan {#refinement-contracts}

Sepuluh invarian (V1–V10) menggerakkan jaminan kebenaran protokol QUIC —
eksklusi timbal balik versi, batas panjang ID koneksi, monotonisitas rentang
ACK, monotonisitas nomor paket, batas bawah jendela NewReno, batas CID aktif,
rasio anti-amplifikasi, validitas dan batas alamat rekan parameter transpor,
serta validasi rantai X.509. Masing-masing dikodekan dalam tipe dan dipenuhi
oleh `verum verify`:

| # | Invarian | Modul | Berkas teorema |
|---|----------|-------|----------------|
| V1 | Konstanta versi saling eksklusif | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` tidak tumpang tindih, menurun ketat, jarak ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (monotonisitas PN) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` sebelum jalur divalidasi | `path` | `v7_anti_amp_theorem.vr` |
| V8 | peer_addr parameter transpor valid (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Batas parameter transpor (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Pengatur waktu diam monoton | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Jalankan `verum audit --framework-axioms` pada proyek yang secara transitif
mengimpor `core.net.quic` untuk melihat batas tepercaya penuh dari
bukti-bukti ini; setiap sitasi eksternal teorema (nomor RFC, pembukti teorema
yang dikonsultasikan) muncul dalam audit tersebut.

## Menggunakan fasad tingkat tinggi {#using-the-high-level-facade}

`core.net.quic.api` mengekspor pembangun opsi titik akhir dan tipe handle
aliran `QuicApiStream`, `QuicSendStream`, dan `QuicRecvStream`.
`QuicApiStream.into_halves()` mempertahankan ID aliran pada kedua belahannya.

Kedua pembangun opsi mengekspor `transport_params()`, tampilan baca-saja dari
batas penerimaan yang diiklankan oleh titik akhir lokal. Klien mengiklankan
jendela koneksi 1 MiB dan server mengiklankan 10 MiB. Parameter rekan yang
terautentikasi menetapkan kredit awal pengirim.

Fasad klien melaporkan `QuicClientError.Handshake` setelah resolusi nama
berhasil. Fasad server melaporkan `QuicServerError.Bind`. Untuk pengodean
iklan lokal, lihat
[parameter transpor QUIC](/id/docs/stdlib/net/quic/transport-params).

Pada lapisan UDP, `RealUdpTransport.bind` mengikat alamat soket dan
`local_addr()` mengembalikan port yang ditetapkan, termasuk ketika pemanggil
meminta port nol. Setiap `recv()` yang berhasil mengembalikan satu datagram
lengkap. Gunakan `bytes()`, `peer_address()`, dan `ecn()` pada hasilnya.
Datagram di atas `max_datagram_size()` menghasilkan `TransportError.TooLarge`.
Memanggil `close()` mengonsumsi titik akhir dan melepaskan portnya.

`ServerListener.bind` berbagi satu titik akhir UDP terikat di antara
koneksi-koneksinya. Panggil `receive_one().await` untuk memproses satu
datagram. Initial klien yang terautentikasi membuat koneksi ketika kapasitas
tersedia. ACK-nya berasal dari port terikat milik listener. Initial yang
ditransmisikan ulang dari rekan yang sama dapat menujukan ke ID tujuan aslinya
atau ID server selama handshake sedang berlangsung. `accept().await` menunggu
TLS memverifikasi Finished. Melepaskan sesi terakhir dapat melaporkan galat
penghancuran untuk kredensial TLS yang dibungkus (boxed) setelah port UDP
dilepaskan.

## Turun ke mesin status koneksi {#dropping-down-to-the-connection-sm}

Mesin status bertipe di `core.net.quic.connection_sm` adalah titik masuk
ketika transpor kustom (seperti lapisan datagram non-UDP atau `SimNetwork` di
dalam memori) berada di bawah QUIC. `QuicConnectionSm<S>` mengodekan fase
handshake dalam parameter tipenya — dimulai pada `QuicConnectionSm<Initial>`
dan mengonsumsi status sebelumnya pada transisi melalui
`promote_to_handshake` (`QuicConnectionSm<Handshake>`), `promote_to_app`
(`QuicConnectionSm<OneRtt>`), `close` (`QuicConnectionSm<Closing>`), dan
`recv_peer_close` (`QuicConnectionSm<Draining>`). Karena setiap transisi
mengembalikan tipe yang berbeda, kompilator menegakkan perkembangan
handshake secara statis alih-alih memeriksa flag boolean yang dapat diubah di
dalam perulangan.

Perulangan kejadian yang meminjam `HandshakeDriver` memasukkan byte TLS yang
diterima dengan `driver.receive_crypto_chunk(chunk)`, mengonstruksi setiap
fragmen melalui `CryptoChunk.new(space, offset, bytes)` dari
`core.net.quic.connection_sm.dispatch`. Setiap ruang nomor paket memelihara
offset byte yang independen; driver menyangga pesan TLS yang tidak lengkap,
mengharapkan pesan `Finished` rekan di ruang `Handshake`, dan mengekspos hasil
terverifikasi melalui `driver.completion()` selama driver tetap hidup.

| Langkah perulangan kejadian | Titik masuk |
|---|---|
| Mengurai paket masuk | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Menguras frame keluar | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Memeriksa penyelesaian handshake | `HandshakeDriver.handshake_complete() -> Bool`, lalu `promote_to_app` |
| Memajukan pengatur waktu jalur | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` menyediakan penyuntik kehilangan paket deterministik di dalam
memori untuk pengujian unit SM di bawah pola kehilangan sembarang
(`vcs/specs/L2-standard/net/quic/` — setiap poin kepatuhan RFC memiliki
skenario yang digerakkan oleh SimNetwork).

## Kontrol kemacetan {#congestion-control}

Tiga algoritma dikirimkan terhadap protokol `CongestionCtrl` yang sama:

```verum
type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — pengontrol referensi
  RFC 9002. Pilihan baku untuk pengujian kesesuaian. Invarian V5
  (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) diperiksa oleh mesin pada setiap pembaruan
  jendela.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — implementasi RFC 9438, cocok
  dengan algoritma yang diterapkan di BSD/Linux. Fungsi jendela pertumbuhan
  kubik disempurnakan sehingga garis singgung dievaluasi hanya dalam
  aritmetika titik tetap.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — fase BBRv1 (Startup, Drain,
  ProbeBw, ProbeRtt) dengan filter lebar pita / min-RTT.

Tukar pengontrol dengan mengonstruksi SM koneksi menggunakan implementasi
`CongestionCtrl` yang berbeda — SM bersifat generik terhadapnya.

## Observabilitas {#observability}

Aplikasi mengisi `QuicStats` dengan pengukuran yang mereka kumpulkan. Gunakan
`set_counter` untuk total kumulatif dan `set_gauge` untuk sampel seperti RTT
yang dihaluskan. Kedua operasi mengambil nama metrik bertipe dari
`core.net.quic.stats`. Snapshot baru dimulai dari nol.

`EndpointStats.merge_connection` menjumlahkan penghitung dari snapshot yang
diberikan kepadanya. Untuk setiap gauge, metode ini mempertahankan pembacaan
bukan-nol terbaru. Oleh karena itu, menggabungkan snapshot kumulatif yang sama
dua kali akan menghitung totalnya dua kali. Penghitung titik akhir dan gauge
koneksi aktif dicatat secara terpisah.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Sampel titik akhir tidak memiliki label koneksi. Sampel koneksi agregat
menggunakan `conn="aggregate"`.

## Perancah pengujian {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — pengganti UDP deterministik di
  dalam memori dengan laju kehilangan, jendela pengurutan ulang, dan
  distribusi tunda yang dapat dikonfigurasi.
- Uji known-answer RFC 9001 §A.1–§A.5 (rahasia Initial, tag integritas Retry,
  masker perlindungan header untuk AES-128 dan ChaCha20) semuanya berada di
  `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- Round-trip pengodean bilangan bulat panjang variabel RFC 9000 §A.1 — lihat
  `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## Lihat juga {#see-also}

- [`core.net.h3`](/id/docs/stdlib/net/http3/) — HTTP/3 + QPACK berada di atasnya.
- [`core.net.tls13`](/id/docs/stdlib/net/tls/) — driver handshake TLS 1.3 yang
  dikonsumsi `connection_sm` melalui jalur frame CRYPTO.
- [`core.net.weft`](/id/docs/stdlib/net/weft/overview) — kumpulan koneksi,
  pemeriksaan kesehatan, dan pemutus sirkuit berada di atasnya (tidak
  bergantung pada transpor).

## Halaman pendalaman {#deep-dive-pages}

Peta di atas memberikan permukaannya; halaman khusus di bawah ini membahas
setiap subsistem dengan tata letak wire persis per byte, kontrak
penyempurnaan, dan referensi berkas KAT:

- [Frame (RFC 9000 §19)](/id/docs/stdlib/net/quic/frames) — seluruh 20 jenis
  frame + DATAGRAM, kelas ukuran varint, klasifikasi pemicu-ACK versus
  probing.
- [Paket (RFC 9000 §17)](/id/docs/stdlib/net/quic/packets) — Header panjang
  Initial / Handshake / 0-RTT / Retry, Header pendek 1-RTT, Negosiasi Versi.
- [Kriptografi (RFC 9001)](/id/docs/stdlib/net/quic/crypto) — rahasia Initial,
  perlindungan header (AES-ECB + ChaCha20), tag integritas Retry.
- [Parameter transpor (RFC 9000 §18)](/id/docs/stdlib/net/quic/transport-params) —
  19 parameter wire, teorema batas V9, disiplin pengodean/penguraian.
- [Pemulihan (RFC 9002)](/id/docs/stdlib/net/quic/recovery) — deteksi
  kehilangan, pengestimasi RTT, mundur bertahap (back-off) PTO, NewReno /
  CUBIC / BBR.

## Status {#status}

Semua modul yang tercantum dalam peta memiliki implementasi murni Verum,
sementara cakupan kesesuaian bervariasi menurut submodul (`stable`, `partial`,
`regression-only`, atau `unverified` dalam inventaris kesesuaian). Baris
`unverified` tidak memiliki hasil kesesuaian yang tercatat dan bukan merupakan
kelulusan maupun kegagalan. Periksa baris modul secara langsung di
`core-tests/INVENTORY.md`:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

Berkas teorema penyempurnaan untuk kewajiban V1–V10 tersebar di tiga
direktori kesesuaian di bawah `vcs/specs/L2-standard/`:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork` menyediakan pemutaran ulang deterministik untuk pengujian
integrasi, dan `core.net.quic.transport.batch_io` mengekspor `recvmmsg` dan
`sendmmsg` di Linux. CUBIC dan BBR mengikuti RFC 9438 dan
draft-ietf-ccwg-bbr.
