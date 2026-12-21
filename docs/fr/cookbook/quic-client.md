---
title: Client QUIC
description: Construire une annonce de client QUIC et encoder ses paramètres de transport.
locale: "fr"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/fr/docs/cookbook/quic-client"
---

# Client QUIC {#quic-client}

`QuicClientOptions.default()` construit l'offre TLS 1.3 et les paramètres de
transport QUIC du client. Le magasin de confiance par défaut est vide
(`TrustStore.empty()`). Utilisez `QuicClientOptions.with_system_trust()` pour
demander les ancres de confiance du système et `with_alpn(protocols)`
(`List<List<Byte>>`) pour définir les protocoles applicatifs encodés en octets
à proposer.

## Encoder l'annonce du client {#encode-the-client-advertisement}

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

L'annonce encodée occupe 53 octets. Elle accorde au pair une fenêtre de
réception de connexion de 1 Mio et de 256 Kio sur chaque flux. Les quotas
initiaux sont de 100 flux bidirectionnels et 100 flux unidirectionnels. Le
délai d'inactivité est de 30 secondes et la limite d'identifiants de connexion
actifs est fixée à deux.

## Connexion {#connecting}

`QuicClient.connect(authority, opts).await` découpe `authority` (`"host:port"`,
avec le port 443 par défaut s'il est omis) et le résout via
`core.net.dns.resolve_async`. Les erreurs de résolution produisent
`QuicClientError.Resolve`. Après la résolution, la façade de haut niveau
signale `QuicClientError.Handshake` car le transport UDP/TLS de poignée de main
client n'est pas disponible. L'ouverture de flux (`open_bidi_stream`,
`open_uni_stream`), l'envoi de datagrammes (`send_datagram`) et la fermeture
(`close`) renvoient `QuicClientError.Closed` tant qu'une connexion négociée et
du crédit de contrôle de flux du pair n'existent pas.

## Observabilité {#observability}

Enregistrez les mesures collectées par l'application dans un instantané
`QuicStats`. Un compteur conserve un total cumulé observé. Les jauges
conservent des mesures ponctuelles telles que le RTT lissé en microsecondes et
la fenêtre de congestion en octets.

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

Les échantillons rendus portent l'étiquette de connexion `conn="conn-1"`.

## Voir aussi {#see-also}

- [`core.net.quic`](/fr/docs/stdlib/net/quic/) — référence du module et matrice
  des contrats de raffinement.
- [Paquets](/fr/docs/stdlib/net/quic/packets) — formats réseau QUIC.
- [`core.net.h3.client`](/fr/docs/stdlib/net/http3/) — API requête/réponse
  HTTP/3 construite par-dessus.
