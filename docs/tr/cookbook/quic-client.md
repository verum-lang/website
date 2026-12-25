---
title: "QUIC istemcisi"
description: "Bir QUIC istemci duyurusu oluşturun ve aktarım parametrelerini kodlayın."
locale: "tr"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/tr/docs/cookbook/quic-client"
---

# QUIC istemcisi {#quic-client}

`QuicClientOptions.default()`, istemcinin TLS 1.3 teklifini ve QUIC
aktarım parametrelerini oluşturur. Varsayılan güven deposu boştur
(`TrustStore.empty()`). Sistem güven çapalarını istemek için
`QuicClientOptions.with_system_trust()`, sunulacak tel-kodlu uygulama
protokollerini ayarlamak için ise `with_alpn(protocols)` (`List<List<Byte>>`)
kullanın.

## İstemci duyurusunu kodlama {#encode-the-client-advertisement}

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

Kodlanmış duyuru 53 bayt yer kaplar. Eşe (peer) 1 MiB bağlantı alma
penceresi ve her akışta 256 KiB tanır. İlk akış sayıları 100 çift yönlü ve
100 tek yönlü akıştır. Boşta kalma zaman aşımı 30 saniyedir ve etkin
bağlantı kimliği sınırı ikidir.

## Bağlanma {#connecting}

`QuicClient.connect(authority, opts).await`, `authority` değerini
(`"host:port"`, belirtilmediğinde varsayılan olarak 443 numaralı bağlantı
noktası) böler ve `core.net.dns.resolve_async` üzerinden çözer. Çözümleme
hataları `QuicClientError.Resolve` üretir. Çözümlemeden sonra üst düzey
cephe, UDP/TLS istemci el sıkışma aktarımı kullanılamadığı için
`QuicClientError.Handshake` bildirir. Müzakere edilmiş bir bağlantı ve eş
akış kontrolü kredisi var olana kadar akış açma (`open_bidi_stream`,
`open_uni_stream`), veri birimi gönderme (`send_datagram`) ve kapatma
(`close`) işlemleri `QuicClientError.Closed` döndürür.

## Gözlemlenebilirlik {#observability}

Uygulama tarafından toplanan ölçümleri bir `QuicStats` anlık görüntüsüne
kaydedin. Bir sayaç, gözlemlenen kümülatif bir toplamı tutar. Göstergeler
(gauges), mikrosaniye cinsinden düzeltilmiş RTT ve bayt cinsinden tıkanıklık
penceresi gibi tekil ölçümleri tutar.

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

İşlenen örnekler `conn="conn-1"` bağlantı etiketini taşır.

## Ayrıca bakınız {#see-also}

- [`core.net.quic`](/tr/docs/stdlib/net/quic/) — modül başvurusu ve
  iyileştirme-sözleşme matrisi.
- [Paketler](/tr/docs/stdlib/net/quic/packets) — QUIC tel biçimleri.
- [`core.net.h3.client`](/tr/docs/stdlib/net/http3/) — üzerine inşa edilen
  HTTP/3 istek/yanıt API'si.
