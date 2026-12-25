---
title: Klien QUIC
description: Membangun iklan klien QUIC dan mengodekan parameter transportnya.
locale: "id"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/id/docs/cookbook/quic-client"
---

# Klien QUIC {#quic-client}

`QuicClientOptions.default()` membangun penawaran TLS 1.3 klien dan parameter
transport QUIC-nya. Penyimpanan kepercayaan bawaannya kosong
(`TrustStore.empty()`). Gunakan `QuicClientOptions.with_system_trust()` untuk
meminta jangkar kepercayaan sistem, dan `with_alpn(protocols)`
(`List<List<Byte>>`) untuk menetapkan protokol aplikasi berkode wire yang
ditawarkan.

## Mengodekan iklan klien {#encode-the-client-advertisement}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

Iklan yang dikodekan menempati 53 byte. Iklan ini memberi peer jendela terima
koneksi 1 MiB dan 256 KiB pada setiap aliran (stream). Hitungan aliran awal
adalah 100 aliran dua arah dan 100 aliran satu arah. Batas waktu menganggur
(idle timeout) adalah 30 detik dan batas ID koneksi aktif adalah dua.

## Menghubungkan {#connecting}

`QuicClient.connect(authority, opts).await` memecah `authority` (`"host:port"`,
bawaannya port 443 jika dihilangkan) dan menyelesaikannya melalui
`core.net.dns.resolve_async`. Galat resolusi menghasilkan
`QuicClientError.Resolve`. Setelah resolusi, fasad tingkat tinggi melaporkan
`QuicClientError.Handshake` karena transport jabat tangan (handshake) klien
UDP/TLS tidak tersedia. Membuka aliran (`open_bidi_stream`, `open_uni_stream`),
mengirim datagram (`send_datagram`), dan menutup (`close`) mengembalikan
`QuicClientError.Closed` sampai koneksi yang dinegosiasikan dan kredit kendali
aliran peer tersedia.

## Observabilitas {#observability}

Catat pengukuran yang dikumpulkan oleh aplikasi dalam cuplikan `QuicStats`.
Sebuah pencacah (counter) menyimpan total kumulatif yang diamati. Pengukur
(gauge) menyimpan pengukuran individual seperti RTT yang dihaluskan dalam
mikrodetik dan jendela kongesti dalam byte.

```verum
mount core.net.quic.stats.{QuicStats, QuicCounter, QuicGauge};
mount core.net.quic.stats_prometheus.render_connection;

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

Sampel yang dirender membawa label koneksi `conn="conn-1"`.

## Lihat juga {#see-also}

- [`core.net.quic`](/id/docs/stdlib/net/quic/) — referensi modul dan matriks
  kontrak penyempurnaan.
- [Paket](/id/docs/stdlib/net/quic/packets) — format wire QUIC.
- [`core.net.h3.client`](/id/docs/stdlib/net/http3/) — API permintaan/respons
  HTTP/3 yang dibangun di atasnya.
