---
title: "QUIC dan HTTP/3 — pengalihan"
description: "Penunjuk ke bagian dokumentasi khusus untuk QUIC v1 Verum murni (RFC 9000/9001/9002), TLS 1.3, serta HTTP/3 (RFC 9114) + QPACK (RFC 9204)."
status: partial
locale: "id"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/id/docs/stdlib/quic-http3"
---

# QUIC dan HTTP/3 {#quic-and-http-3}

Dokumentasi untuk tumpukan QUIC v1 (RFC 9000, RFC 9001, RFC 9002),
TLS 1.3, dan HTTP/3 (RFC 9114) + QPACK (RFC 9204) Verum murni berada di
bagian referensi khusus yang mencerminkan tata letak modul `core.net.*`:

- **[`core.net.quic`](/id/docs/stdlib/net/quic)** — transport QUIC v1 (RFC
  9000 / 9001 / 9002), dengan halaman khusus untuk
  [bingkai (frames)](/id/docs/stdlib/net/quic/frames),
  [paket](/id/docs/stdlib/net/quic/packets),
  [kriptografi](/id/docs/stdlib/net/quic/crypto),
  [parameter transport](/id/docs/stdlib/net/quic/transport-params), dan
  [pemulihan](/id/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/id/docs/stdlib/net/http3)** — HTTP/3 (RFC 9114) dan
  QPACK (RFC 9204) yang dilapiskan di atas QUIC, dengan halaman khusus untuk
  [bingkai (frames)](/id/docs/stdlib/net/http3/frames),
  [QPACK](/id/docs/stdlib/net/http3/qpack),
  [prioritas](/id/docs/stdlib/net/http3/priority), dan
  [server push](/id/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/id/docs/stdlib/net/tls)** — jabat tangan TLS 1.3 yang
  dibawa di dalam bingkai `CRYPTO` QUIC, dengan halaman khusus untuk
  [mesin keadaan jabat tangan](/id/docs/stdlib/net/tls/handshake),
  [katalog ekstensi](/id/docs/stdlib/net/tls/extensions),
  [jadwal kunci](/id/docs/stdlib/net/tls/keyschedule), dan
  [lapisan rekaman](/id/docs/stdlib/net/tls/record-layer).

## Ikhtisar arsitektur {#architecture-overview}

Transport, perlindungan paket, deteksi kehilangan dan pengendalian kemacetan
(NewReno, CUBIC, BBR), jabat tangan TLS 1.3, serta kodek HTTP/3 + QPACK
diimplementasikan dalam Verum murni tanpa shim pustaka QUIC C eksternal.
Titik masuk runtime Verum murni aktif diekspor dari `core.net.quic`
(`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) dan
`core.net.http3` (`Http3Client`, `Http3Server`, `Http3Request`,
`Http3Response`, `QpackEncoder`, `QpackDecoder`), bersama dengan fasad
protokol bertipe di `core.net.quic.api` (`QuicClient`, `QuicServer`) dan
`core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Contoh buku resep {#cookbook-examples}

Untuk contoh klien dan server yang dapat dijalankan, lihat:

- [`quic-client`](/id/docs/cookbook/quic-client)
- [`quic-server`](/id/docs/cookbook/quic-server)
- [`h3-client`](/id/docs/cookbook/h3-client)
- [`h3-server`](/id/docs/cookbook/h3-server)

## Status kesesuaian {#conformance-status}

Status kesesuaian per modul dan keterbatasan yang diketahui dilacak pada
masing-masing halaman [`core.net.quic`](/id/docs/stdlib/net/quic),
[`core.net.h3`](/id/docs/stdlib/net/http3), dan
[`core.net.tls13`](/id/docs/stdlib/net/tls) serta di
`core-tests/INVENTORY.md`.
