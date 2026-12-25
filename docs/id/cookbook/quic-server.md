---
title: Server QUIC
description: Mengodekan parameter transport server QUIC dan memeriksa API pendengar.
locale: "id"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/id/docs/cookbook/quic-server"
---

# Server QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` menerima rantai sertifikat DER
berurutan daun-pertama (`List<List<Byte>>`) dan `Heap<dyn CertSigner>`.
Implementasikan protokol `CertSigner` dari `core.net.tls13.handshake.server_sm`
untuk memilih skema tanda tangan TLS (`scheme(&self) -> SignatureScheme`) dan
menandatangani masukan CertificateVerify
(`sign(&self, scheme, signed_input)`). Membaca parameter transport yang
diiklankan tidak memanggil kunci penandatanganan. Untuk memeriksa iklan server
secara terpisah dari kredensial, gunakan `TransportParams.server_defaults()`.

Untuk rantai sertifikat PEM, `Certificate.from_pem_chain` di
`core.security.x509.credential` mempertahankan urutan blok sertifikat.

## Iklan server {#server-advertisement}

`opts.transport_params()` meminjam parameter untuk diteruskan ke
`core.net.quic.transport_params.encode`. Server memberi peer-nya jendela terima
koneksi 10 MiB dan 1 MiB pada setiap aliran. Server mengiklankan 128 aliran
untuk setiap arah, batas waktu menganggur 30 detik, dan batas ID koneksi aktif
empat. Gunakan `opts.with_alpn(protocols)` (`List<List<Byte>>`) untuk
menetapkan preferensi ALPN server.

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

Iklan server bawaan yang dikodekan menempati 53 byte.

## Mendengarkan {#listening}

`QuicServer.bind(addr, opts).await` mengurai `addr` melalui
`SocketAddr.from_text`. Fasad tingkat tinggi mengembalikan
`QuicServerError.Bind` untuk kegagalan penguraian alamat atau transport
pendengar UDP yang tidak tersedia. `accept().await` mengembalikan
`QuicServerError.Closed` tanpa pendengar yang terikat, dan
`accept_loop(handler)` menjalankan `accept()` hingga `QuicServerError.Closed`.
Transport pendengar yang terikat dan jabat tangan TLS yang selesai merupakan
prasyarat untuk koneksi yang diterima beserta aliran-alirannya.

## Observabilitas {#observability}

Simpan sebuah `EndpointStats` di komponen yang mengumpulkan pengukuran.
Gabungkan cuplikan akhir setiap koneksi satu kali dan perbarui pengukur
koneksi-aktif setiap kali hitungannya berubah.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Teruskan cuplikan titik akhir ke `render_endpoint` dari
`core.net.quic.stats_prometheus` untuk menghasilkan keluaran eksposisi teks
Prometheus bagi respons metrik.

## Lihat juga {#see-also}

- [`core.net.quic`](/id/docs/stdlib/net/quic/) — referensi modul.
- [Parameter transport](/id/docs/stdlib/net/quic/transport-params) — apa
  yang diiklankan dalam EncryptedExtensions milik server.
- [Jabat tangan TLS 1.3](/id/docs/stdlib/net/tls/handshake) — mesin status
  bertipe server yang menjalankan setiap jabat tangan.
