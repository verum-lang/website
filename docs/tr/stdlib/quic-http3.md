---
title: "QUIC ve HTTP/3 — yönlendirme"
description: "Özel saf-Verum QUIC v1 (RFC 9000/9001/9002), TLS 1.3 ve HTTP/3 (RFC 9114) + QPACK (RFC 9204) belgeleme bölümlerine işaretçi."
status: partial
locale: "tr"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/tr/docs/stdlib/quic-http3"
---

# QUIC ve HTTP/3 {#quic-and-http-3}

Verum'un saf-Verum QUIC v1 (RFC 9000, RFC 9001, RFC 9002), TLS 1.3 ve
HTTP/3 (RFC 9114) + QPACK (RFC 9204) yığınına ilişkin belgeler, `core.net.*`
modül düzenini yansıtan özel başvuru bölümlerinde yer alır:

- **[`core.net.quic`](/tr/docs/stdlib/net/quic)** —
  [çerçeveler](/tr/docs/stdlib/net/quic/frames),
  [paketler](/tr/docs/stdlib/net/quic/packets),
  [kriptografi](/tr/docs/stdlib/net/quic/crypto),
  [aktarım parametreleri](/tr/docs/stdlib/net/quic/transport-params) ve
  [kurtarma](/tr/docs/stdlib/net/quic/recovery) için özel sayfalara sahip
  QUIC v1 aktarımı (RFC 9000 / 9001 / 9002).
- **[`core.net.h3`](/tr/docs/stdlib/net/http3)** —
  [çerçeveler](/tr/docs/stdlib/net/http3/frames),
  [QPACK](/tr/docs/stdlib/net/http3/qpack),
  [öncelik](/tr/docs/stdlib/net/http3/priority) ve
  [sunucu itmesi](/tr/docs/stdlib/net/http3/server-push) için özel sayfalara
  sahip, QUIC üzerine katmanlandırılmış HTTP/3 (RFC 9114) ve QPACK
  (RFC 9204).
- **[`core.net.tls13`](/tr/docs/stdlib/net/tls)** —
  [el sıkışma durum makinesi](/tr/docs/stdlib/net/tls/handshake),
  [uzantı kataloğu](/tr/docs/stdlib/net/tls/extensions),
  [anahtar çizelgesi](/tr/docs/stdlib/net/tls/keyschedule) ve
  [kayıt katmanı](/tr/docs/stdlib/net/tls/record-layer) için özel sayfalara
  sahip, QUIC `CRYPTO` çerçeveleri içinde taşınan TLS 1.3 el sıkışması.

## Mimariye genel bakış {#architecture-overview}

Aktarım, paket koruması, kayıp algılama ve tıkanıklık denetimi (NewReno,
CUBIC, BBR), TLS 1.3 el sıkışması ve HTTP/3 + QPACK kodekleri harici
C QUIC kütüphanesi katmanları olmadan saf Verum ile uygulanmıştır. Canlı
saf-Verum çalışma zamanı giriş noktaları `core.net.quic.api`
(`QuicClient`, `QuicServer`) ve `core.net.h3.{client, server}` (`H3Client`,
`H3Server`) içindeki türlendirilmiş protokol cepheleriyle birlikte
`core.net.quic` (`QuicConnection`, `QuicListener`, `QuicStream`,
`QuicConfig`) ve `core.net.http3` (`Http3Client`, `Http3Server`,
`Http3Request`, `Http3Response`, `QpackEncoder`, `QpackDecoder`)
modüllerinden dışa aktarılır.

## Yemek kitabı örnekleri {#cookbook-examples}

Çalıştırılabilir istemci ve sunucu örnekleri için bkz.:

- [`quic-client`](/tr/docs/cookbook/quic-client)
- [`quic-server`](/tr/docs/cookbook/quic-server)
- [`h3-client`](/tr/docs/cookbook/h3-client)
- [`h3-server`](/tr/docs/cookbook/h3-server)

## Uyumluluk durumu {#conformance-status}

Modül başına uyumluluk durumu ve bilinen sınırlamalar tekil
[`core.net.quic`](/tr/docs/stdlib/net/quic),
[`core.net.h3`](/tr/docs/stdlib/net/http3) ve
[`core.net.tls13`](/tr/docs/stdlib/net/tls) sayfalarında ve
`core-tests/INVENTORY.md` içinde izlenir.
