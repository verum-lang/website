---
title: Client QUIC
description: Costruire un annuncio client QUIC e codificarne i parametri di trasporto.
locale: "it"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/it/docs/cookbook/quic-client"
---

# Client QUIC {#quic-client}

`QuicClientOptions.default()` costruisce l'offerta TLS 1.3 e i parametri di
trasporto QUIC del client. Lo store di attendibilità predefinito è vuoto
(`TrustStore.empty()`). Usa `QuicClientOptions.with_system_trust()` per
richiedere le anchor di attendibilità di sistema e `with_alpn(protocols)`
(`List<List<Byte>>`) per impostare i protocolli applicativi codificati su rete
da offrire.

## Codificare l'annuncio del client {#encode-the-client-advertisement}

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

L'annuncio codificato occupa 53 byte. Concede al peer una finestra di ricezione
della connessione di 1 MiB e 256 KiB su ciascuno stream. I conteggi iniziali
degli stream sono 100 bidirezionali e 100 unidirezionali. Il timeout di inattività
è di 30 secondi e il limite degli ID di connessione attivi è due.

## Connessione {#connecting}

`QuicClient.connect(authority, opts).await` separa `authority` (`"host:port"`,
con porta predefinita 443 se omessa) e la risolve tramite
`core.net.dns.resolve_async`. Gli errori di risoluzione producono
`QuicClientError.Resolve`. Dopo la risoluzione, la facciata ad alto livello
segnala `QuicClientError.Handshake` perché il trasporto client UDP/TLS per
l'handshake non è disponibile. L'apertura degli stream (`open_bidi_stream`,
`open_uni_stream`), l'invio di datagrammi (`send_datagram`) e la chiusura
(`close`) restituiscono `QuicClientError.Closed` finché non esistono una
connessione negoziata e il credito di controllo di flusso del peer.

## Osservabilità {#observability}

Registra le misurazioni raccolte dall'applicazione in uno snapshot `QuicStats`.
Un contatore conserva un totale cumulativo osservato. I gauge mantengono singole
misurazioni come l'RTT smussato in microsecondi e la finestra di congestione in
byte.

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

I campioni generati portano l'etichetta di connessione `conn="conn-1"`.

## Vedi anche {#see-also}

- [`core.net.quic`](/it/docs/stdlib/net/quic/) — riferimento del modulo e
  matrice dei contratti di raffinamento.
- [Pacchetti](/it/docs/stdlib/net/quic/packets) — formati wire QUIC.
- [`core.net.h3.client`](/it/docs/stdlib/net/http3/) — API di richiesta/risposta
  HTTP/3 costruita sopra.
