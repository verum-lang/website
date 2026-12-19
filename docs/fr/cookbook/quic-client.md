---
title: Client QUIC
description: Construire une annonce de client QUIC et encoder ses paramètres de transport.
locale: "fr"
canonicalId: "cookbook/quic-client"
canonicalSha256: "52bd37e85ba62aa4"
slug: "/fr/docs/cookbook/quic-client"
---

# Client QUIC {#quic-client}

`QuicClientOptions.default()` construit l’offre TLS du client et ses paramètres
de transport. Le magasin de confiance par défaut est vide. Utilisez
`QuicClientOptions.with_system_trust()` pour demander les ancres de confiance du
système, et `with_alpn(protocols)` pour définir les protocoles applicatifs à
proposer.

## Encoder l’annonce client {#encode-the-client-advertisement}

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

L’annonce encodée occupe 53 octets. Elle accorde au pair une fenêtre de réception
de connexion de 1 MiB et de 256 KiB sur chaque flux. Les nombres initiaux de flux
sont de 100 flux bidirectionnels et 100 flux unidirectionnels. Le délai
d’inactivité est de 30 secondes et la limite d’identifiants de connexion actifs
est de deux.

## Connexion {#connecting}

`QuicClient.connect(authority, opts).await` résout l’autorité. Les erreurs de
résolution produisent `QuicClientError.Resolve`. Après résolution, la façade
signale `QuicClientError.Handshake` car le pilote de connexion UDP/TLS n’est pas
disponible. L’ouverture de flux et l’envoi de datagrammes nécessitent une
connexion négociée et un crédit de contrôle de flux du pair.

## Observabilité {#observability}

Enregistrez les mesures collectées par l’application dans un instantané
`QuicStats`. Un compteur contient un total cumulé observé. Les jauges
contiennent des mesures individuelles telles que le RTT lissé en microsecondes
et la fenêtre de congestion en octets.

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

Les échantillons générés portent l’étiquette de connexion `conn="conn-1"`.

## Voir aussi {#see-also}

- [`core.net.quic`](/fr/docs/stdlib/net/quic/) — référence du module + matrice
  de décharge des théorèmes V.
- [Paquets](/fr/docs/stdlib/net/quic/packets) — formats filaires QUIC.
- [`core.net.h3.client`](/fr/docs/stdlib/net/http3/) — API requête/réponse H3
  construite par-dessus.
