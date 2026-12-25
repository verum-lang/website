---
title: "QUIC sunucusu"
description: "QUIC sunucu aktarım parametrelerini kodlayın ve dinleyici API'sini inceleyin."
locale: "tr"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/tr/docs/cookbook/quic-server"
---

# QUIC sunucusu {#quic-server}

`QuicServerOptions.from_cert(chain, signer)`, yaprak-öncelikli bir DER
sertifika zinciri (`List<List<Byte>>`) ve bir `Heap<dyn CertSigner>` alır.
Bir TLS imza şeması seçmek (`scheme(&self) -> SignatureScheme`) ve bir
CertificateVerify girdisini imzalamak (`sign(&self, scheme, signed_input)`)
için `core.net.tls13.handshake.server_sm` modülündeki `CertSigner`
protokolünü uygulayın. Duyurulan aktarım parametrelerini okumak imzalama
anahtarını çağırmaz. Sunucu duyurusunu kimlik bilgilerinden bağımsız olarak
incelemek için `TransportParams.server_defaults()` kullanın.

PEM sertifika zincirleri için `core.security.x509.credential` içindeki
`Certificate.from_pem_chain` sertifika bloklarının sırasını korur.

## Sunucu duyurusu {#server-advertisement}

`opts.transport_params()`, `core.net.quic.transport_params.encode`
işlevine geçirmek üzere parametreleri ödünç alır. Sunucu, eşine 10 MiB
bağlantı alma penceresi ve her akışta 1 MiB tanır. Her yönde 128 akış,
30 saniyelik boşta kalma zaman aşımı ve dört etkin bağlantı kimliği sınırı
duyurur. Sunucunun ALPN tercihlerini ayarlamak için `opts.with_alpn(protocols)`
(`List<List<Byte>>`) kullanın.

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

Kodlanmış varsayılan sunucu duyurusu 53 bayt yer kaplar.

## Dinleme {#listening}

`QuicServer.bind(addr, opts).await`, `addr` değerini `SocketAddr.from_text`
üzerinden ayrıştırır. Üst düzey cephe, adres ayrıştırma hatası veya
kullanılamayan bir UDP dinleyici aktarımı için `QuicServerError.Bind`
döndürür. Bağlı bir dinleyici olmadan `accept().await`,
`QuicServerError.Closed` döndürür ve `accept_loop(handler)`,
`QuicServerError.Closed` durumuna kadar `accept()` çağrısını sürdürür.
Kabul edilen bir bağlantı ve akışları için bağlı bir dinleyici aktarımı ve
tamamlanmış bir TLS el sıkışması önkoşuldur.

## Gözlemlenebilirlik {#observability}

Ölçümleri toplayan bileşende bir `EndpointStats` tutun. Her bağlantının
son anlık görüntüsünü bir kez birleştirin ve sayı değiştiğinde etkin
bağlantı göstergesini güncelleyin.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Bir metrik yanıtı için Prometheus metin serimleme (exposition) çıktısı
üretmek üzere uç nokta anlık görüntüsünü `core.net.quic.stats_prometheus`
modülündeki `render_endpoint` işlevine geçirin.

## Ayrıca bakınız {#see-also}

- [`core.net.quic`](/tr/docs/stdlib/net/quic/) — modül başvurusu.
- [Aktarım parametreleri](/tr/docs/stdlib/net/quic/transport-params) —
  sunucunun EncryptedExtensions içinde duyurdukları.
- [TLS 1.3 el sıkışması](/tr/docs/stdlib/net/tls/handshake) — her el
  sıkışmasını yönlendiren sunucu türlü durum makinesi.
