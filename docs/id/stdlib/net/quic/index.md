---
sidebar_position: 1
title: core.net.quic — transpor QUIC v1
description: Implementasi Verum murni untuk RFC 9000, RFC 9001, dan RFC 9002 dengan fase koneksi bertipe, pompa UDP sadar-pembatalan, dan pengendalian kemacetan yang dapat dipasang.
status: partial
status_detail: "Modul versi, ID koneksi, dan galat berstatus stable di bawah interpreter; rangkaian payung QUIC beserta ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}, dan connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} memiliki cakupan partial, sedangkan connection_sm.aead tetap berstatus unverified."
locale: "id"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/id/docs/stdlib/net/quic"
---

# `core.net.quic` — transpor QUIC v1 {#core-net-quic-quic-v1-transport}

`core.net.quic` adalah tumpukan transpor QUIC versi 1 Verum murni milik Verum (**Cincin 5 — domain** di `core/rings.toml`), yang dibangun tanpa ketergantungan pustaka C QUIC eksternal. Modul ini memasangkan fasad runtime asinkron tingkat tinggi (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) dengan mesin protokol sans-I/O modular (`packet`, `frame`, `crypto`, `recovery`, `stream_sm`, `connection_sm`, `transport`).

## Memilih lapisan QUIC {#choosing-a-quic-layer}

| Kebutuhan | Modul | Tipe & titik masuk utama |
| --- | --- | --- |
| Koneksi dan aliran QUIC klien/server asinkron tingkat tinggi | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Penguraian paket sans-I/O, kodek bingkai 24 varian, dan parameter transpor | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Mesin status koneksi bertipe, perakitan aliran, dan pompa UDP | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Deteksi kehilangan, estimasi RTT, pacing, dan kontrol kemacetan | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Perlindungan paket, perlindungan header, pembaruan kunci, dan token Retry/alamat | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Validasi jalur, DPLPMTUD, CID QUIC-LB, dan penjadwalan multipath | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Mulai cepat {#quick-start}

Validasi konstanta negosiasi versi QUIC dan konstruksi `ConnectionId` yang aman untuk kawat tanpa membuka soket UDP:

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## Keselarasan spesifikasi {#specification-alignment}

| Spesifikasi | Judul | Cakupan |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Pembingkaian paket, aliran, kontrol aliran, validasi jalur, rotasi CID, batas waktu diam |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Perlindungan paket Initial / Handshake / 1-RTT, perlindungan header, pembaruan kunci |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Akuntansi paket pemicu-ACK, penaksir RTT, PTO, NewReno, pacer |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | Bingkai `DATAGRAM` (`0x30`/`0x31`) dan `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | Pengendali kemacetan `Cubic` |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | Mesin status DPLPMTUD `PmtuTracker` |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Konstanta versi & GREASE (ditambah RFC 9369 `VERSION_2`, RFC 8701) | Konstanta `version` dan penanganan GREASE |

## Peta modul {#module-map}

| Aspek | Modul | Tipe & fungsi kunci |
| --- | --- | --- |
| Handle runtime | `core.net.quic` & `core.net.quic.{connection, stream}` | `QuicConfig` (akar), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Galat | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Pemversian | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| ID Koneksi | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| Pool CID | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| CID penyeimbang beban | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (perutean QUIC-LB) |
| Lapisan paket | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Kodek bingkai | `core.net.quic.frame` | `QuicFrame` (24 varian), `decode_frame`, `encode_frame`, `decode_all_frames` |
| Rentang ACK | `core.net.quic.ack_ranges` | `AckRanges` (tak tumpang tindih, menurun ketat, celah ≥ 2) |
| Parameter transpor | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Kriptografi | `core.net.quic.crypto` & `core.net.quic.connection_sm.{keys, aead}` | Rahasia/kunci Initial, perlindungan header, tag Retry (`crypto`); penurunan kunci Handshake/1-RTT dan AEAD `QuicSpaceKeys` (`connection_sm.{keys, aead}`) |
| Validasi jalur | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, anti-amplifikasi |
| Penemuan Path MTU | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Penjadwalan multipath | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Mesin status aliran | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Mesin status koneksi | `core.net.quic.connection_sm` | Fase bertipe (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Reset nirkeadaan | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Kehilangan & pemulihan | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Kontrol kemacetan | `core.net.quic.recovery.cc` | Protokol `CongestionCtrl` + `NewReno`, `Cubic`, `Bbr` yang diekspor ulang (`cc.{new_reno, cubic, bbr}`) |
| Pembaruan kunci (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` bucket-token, `PacerDecision` |
| Pengatur waktu diam (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Token alamat (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Transpor / pompa UDP | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Fasad tingkat tinggi | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Observabilitas | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` mengembalikan `Maybe<PathId>`, memilih jalur memenuhi syarat dengan rasio pemilihan sebelumnya terhadap bobot paling rendah (seri mengikuti urutan jalur). Jalur yang sudah pensiun dan jalur berbobot nol dilewati; himpunan layak yang kosong mengembalikan `Maybe.None`.

## Arsitektur {#architecture}

Setiap koneksi menggerakkan perakitan dan pacing paket TX, dekripsi dan penyaluran bingkai paket RX, serta pengatur waktu deteksi kehilangan / PTO di dalam satu `loop` + `select` `ConnectionPump.run` yang sadar-pembatalan (memultipleks pembatalan, `sleep_until`, dan `UdpRecvFuture`) alih-alih tugas-tugas yang terpisah:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────────┐                              │
│                    │ pengatur waktu kehilangan│<─── callback PTO / OnAck    │
│                    └────────────┬────────────┘                              │
│                                 v                                           │
│    tulis app ──> ┌──────────────────┐   pacing   ┌───────────────┐          │
│                  │  TX: pompa       │──────────> │ UdpTransport  │          │
│                  │  - coalesce      │            │ .send(dgram)  │          │
│                  │  - perlind. hdr  │            └───────────────┘          │
│                  │  - segel AEAD    │                                       │
│                  │  - build_packet  │            ┌───────────────┐          │
│                  └──────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                  ┌──────────────────┐            └───────┬───────┘          │
│    baca app <─── │  RX: pompa       │<─── datagram ──────┘                  │
│                  │  - buka hdr      │                                       │
│                  │  - buka AEAD     │                                       │
│                  │  - dekode bingkai│                                       │
│                  │  - salurkan SM   │                                       │
│                  └────────┬─────────┘                                       │
│                           v                                                 │
│          Connection SM (bertipe) ──> stream FC ──> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Tiga komitmen desain membentuk setiap lapisan:

1. **Invarian protokol terperiksa** — konstruktor dan transisi status menegakkan keterpisahan rentang ACK (`AckRanges`), batas anti-amplifikasi (`sent <= 3 * received` sebelum validasi jalur), batas CID aktif (`CidPool`), jendela kemacetan minimum NewReno (`2 * MAX_DATAGRAM_SIZE`), dan batas parameter transpor RFC 9000 §18.2.
2. **Transisi fase bertipe** — `QuicConnectionSm<S>` maju melalui `Initial`, `Handshake`, `OneRtt`, `Closing`, dan `Draining` dengan mengonsumsi status sebelumnya sehingga bingkai 1-RTT tidak dapat dipancarkan sebelum jabat tangan selesai.
3. **Pembatalan loop-tunggal** — `ConnectionPump.run` menggerakkan TX, RX, dan pengatur waktu pemulihan secara kooperatif dalam satu loop `select` yang dijaga oleh `CancellationToken` sehingga penutupan menghentikan ketiganya secara bersih bersamaan.

### Perakitan ulang aliran dan rotasi CID {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` mengembalikan awalan bersebelahan dimulai dari bita belum terbaca berikutnya bersama bendera yang menandakan apakah aliran telah mencapai ukuran akhirnya. Celah membiarkan potongan berikutnya tetap ter-buffer, dan fragmen yang tumpang tindih atau berulang mengirimkan setiap bita satu kali.
- `CidPool.on_new_connection_id(...)` memvalidasi batas CID aktif setelah memperhitungkan pemensiunan yang diusulkan, mengembalikan urutan untuk dipensiunkan saat penerimaan dan membiarkan ID aktif serta batas air pemensiunan tidak berubah saat penolakan.

## Invarian protokol {#protocol-invariants}

Invarian kunci RFC 9000 / 9001 / 9002 yang ditegakkan di seluruh pohon modul:

| Invarian | Ditegakkan di |
| --- | --- |
| `VERSION_1`, `VERSION_2`, dan `VERSION_NEGOTIATION` saling berbeda; versi GREASE cocok dengan `0x?A?A?A?A` | `core.net.quic.version` |
| Panjang `ConnectionId` berada secara ketat dalam `0..=20` bita | `core.net.quic.connection_id` |
| `AckRanges` tetap tak tumpang tindih, menurun ketat, dengan celah ≥ 2 | `core.net.quic.ack_ranges` |
| Alokasi nomor paket per-ruang bersifat monotonik ketat (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| Jendela kemacetan NewReno tetap pada atau di atas `2 * MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| Jumlah CID rekan aktif tidak pernah melampaui `active_connection_id_limit` | `core.net.quic.cid_pool` |
| Keluaran server pra-validasi memenuhi anti-amplifikasi (`sent <= 3 * received`) | `core.net.quic.path` |
| Parameter transpor memenuhi seluruh batas RFC 9000 §18.2 (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| Tenggat waktu diam maju secara monotonik sesuai RFC 9000 §10.1 | `core.net.quic.idle_timeout` |

## API klien/server tingkat tinggi dan transpor UDP {#high-level-client-server-api-and-udp-transport}

Untuk kode aplikasi, `core.net.quic` mengekspor `QuicConfig`, `QuicConnection`, `QuicListener`, dan `QuicStream`:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api` juga menyediakan pembangun opsi titik akhir (`QuicClientOptions`, `QuicServerOptions`) dan belahan aliran terpisah (`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)` yang mempertahankan ID aliran). Pembangun opsi mengekspos `transport_params()` (jendela koneksi klien 1 MiB, jendela koneksi server 10 MiB); perhatikan bahwa `QuicClient.connect` dan `QuicServer.bind` di `core.net.quic.api` saat ini merupakan stub yang belum terhubung dan mengembalikan `Result.Err(...)` (gunakan `core.net.quic.{QuicConnection, QuicListener}` atau `connection_sm` + `RealUdpTransport` / `ServerListener`).

Pada lapisan transpor:

- `RealUdpTransport.bind` mengikat alamat UDP (`local_addr()` mengembalikan port efemeral yang ditetapkan ketika diikat ke port `0`), menghasilkan datagram utuh (`bytes()`, `peer_address()`, `ecn()`), menolak datagram yang melampaui `max_datagram_size()` dengan `TransportError.TooLarge`, dan melepaskan port saat `close()`. `core.net.quic.transport.batch_io` mendefinisikan antarmuka UDP batch (`RealBatchUdp`, `BatchCapabilities`), meskipun kait kernel `recvmmsg`/`sendmmsg` Linux saat ini belum terhubung dan kembali menggunakan I/O datagram tunggal.
- `ServerListener.bind` memultipleks satu soket UDP di seluruh koneksi masuk melalui `receive_one().await` dan `accept().await`, merutekan paket Initial klien yang dikirim ulang ke DCID asli maupun SCID pilihan server.
- `SimNetwork` menyediakan jaringan datagram dalam memori yang deterministik dengan kehilangan paket yang dapat dikonfigurasi untuk pengujian simulasi (`with_reorder_rate_bp` disimpan di `SimNetwork`, sedangkan simulasi pengurutan ulang dan latensi belum diterapkan di `SimUdpTransport`).

:::note{title="Catatan interpreter untuk kredensial TLS dinamis"}
Melepaskan sesi server terakhir pada `ServerListener` saat ini dapat melaporkan galat penghancuran pada kredensial TLS terkotak setelah port UDP dilepaskan.
:::

## Turun ke `connection_sm` {#dropping-down-to-connectionsm}

Gunakan `core.net.quic.connection_sm` saat mengintegrasikan QUIC dengan lapisan datagram kustom atau `SimNetwork`. `QuicConnectionSm<S>` maju melalui transisi yang mengonsumsi (`promote_to_handshake`, `promote_to_app`, `close`, `recv_peer_close`). `core.net.quic.connection_sm.handshake_driver.HandshakeDriver` menelan fragmen TLS melalui `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` (`CryptoChunk` berada di `core.net.quic.connection_sm.dispatch`) dan mengekspos penyelesaian terverifikasi melalui `completion()`.

| Langkah loop-peristiwa | Titik masuk |
| --- | --- |
| Urai paket masuk | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Kuras bingkai keluar | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Periksa penyelesaian jabat tangan | `HandshakeDriver.handshake_complete() -> Bool`, lalu `promote_to_app` |
| Majukan pengatur waktu jalur | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Kontrol kemacetan {#congestion-control}

Ketiga pengendali mengimplementasikan `core.net.quic.recovery.cc.CongestionCtrl`:

```verum
public type CongestionCtrl is protocol {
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

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — algoritme referensi RFC 9002, bawaan di `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — pengendali pertumbuhan kubik RFC 9438.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — mesin status BBR (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`) dengan filter lebar pita berjendela dan min-RTT.

## Observabilitas {#observability}

Isi `QuicStats` melalui `set_counter` (total kumulatif) dan `set_gauge` (pembacaan sesaat seperti RTT terhalus) menggunakan nama metrik bertipe dari `core.net.quic.stats`. `EndpointStats.merge_connection` menjumlahkan penghitung di seluruh cuplikan (hindari menggabungkan cuplikan kumulatif yang sama dua kali) dan mempertahankan nilai gauge bukan nol terbaru.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Sampel titik akhir tidak membawa label koneksi; sampel koneksi teragregasi menggunakan `conn="aggregate"`.

## Halaman pendalaman {#deep-dive-pages}

- [Bingkai (RFC 9000 §19)](/id/docs/stdlib/net/quic/frames) — seluruh 24 varian `QuicFrame`, pengodean varint, aturan pemicu-ack dan pemeriksaan.
- [Paket (RFC 9000 §17)](/id/docs/stdlib/net/quic/packets) — Header panjang Initial / Handshake / 0-RTT / Retry, Header pendek 1-RTT, Negosiasi Versi, penggabungan (coalescing).
- [Kriptografi (RFC 9001)](/id/docs/stdlib/net/quic/crypto) — rahasia Initial, segel/buka AEAD, perlindungan header, tag integritas Retry, pembaruan kunci.
- [Parameter transpor (RFC 9000 §18)](/id/docs/stdlib/net/quic/transport-params) — katalog parameter lengkap, validasi batas, tata letak kawat.
- [Pemulihan (RFC 9002)](/id/docs/stdlib/net/quic/recovery) — deteksi kehilangan, penaksir RTT, backoff PTO, NewReno / CUBIC / BBR, pacing, penemuan PMTU.

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `core.net.quic` (payung) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` & `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## Lihat juga {#see-also}

- [`core.net.h3` / `core.net.http3`](/id/docs/stdlib/net/http3/) — HTTP/3 dan QPACK yang dilapiskan di atas QUIC.
- [`core.net.tls13`](/id/docs/stdlib/net/tls/) — jabat tangan TLS 1.3 yang dibawa di dalam bingkai `CRYPTO` QUIC.
- [`core.net.weft`](/id/docs/stdlib/net/weft/overview) — kerangka kerja server HTTP yang mengintegrasikan titik akhir QUIC/HTTP/3.
