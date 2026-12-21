---
title: QUIC-Client
description: Ein QUIC-Client-Advertisement erstellen und seine Transportparameter kodieren.
locale: "de"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/de/docs/cookbook/quic-client"
---

# QUIC-Client {#quic-client}

`QuicClientOptions.default()` erstellt das TLS-1.3-Angebot und die
QUIC-Transportparameter des Clients. Der Standard-Trust-Store ist leer
(`TrustStore.empty()`). Verwenden Sie `QuicClientOptions.with_system_trust()`,
um die System-Trust-Anchors anzufordern, und `with_alpn(protocols)`
(`List<List<Byte>>`), um die drahtkodierten Anwendungsprotokolle festzulegen,
die angeboten werden sollen.

## Client-Advertisement kodieren {#encode-the-client-advertisement}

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

Das kodierte Advertisement belegt 53 Bytes. Es gewährt der Gegenstelle ein
Verbindungs-Empfangsfenster von 1 MiB sowie 256 KiB auf jedem Stream. Die
anfänglichen Stream-Anzahlen betragen 100 bidirektionale und 100
unidirektionale Streams. Das Idle-Timeout liegt bei 30 Sekunden und das Limit
für aktive Verbindungs-IDs beträgt zwei.

## Verbindungsaufbau {#connecting}

`QuicClient.connect(authority, opts).await` zerlegt `authority` (`"host:port"`,
Standardport 443 bei Weglassen) und löst sie über `core.net.dns.resolve_async`
auf. Auflösungsfehler erzeugen `QuicClientError.Resolve`. Nach der Auflösung
meldet die High-Level-Fassade `QuicClientError.Handshake`, da der
UDP/TLS-Client-Handshake-Transport nicht verfügbar ist. Das Öffnen von Streams
(`open_bidi_stream`, `open_uni_stream`), das Senden von Datagrammen
(`send_datagram`) und das Schließen (`close`) liefern `QuicClientError.Closed`,
solange keine ausgehandelte Verbindung mit Flusssteuerungskrediten der
Gegenstelle besteht.

## Beobachtbarkeit {#observability}

Erfassen Sie von der Anwendung gesammelte Messwerte in einem
`QuicStats`-Snapshot. Ein Zähler hält eine beobachtete kumulative Gesamtsumme.
Pegel (`Gauges`) halten einzelne Messwerte wie die geglättete RTT in
Mikrosekunden und das Überlastungsfenster in Bytes.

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

Die gerenderten Messproben tragen das Verbindungs-Label `conn="conn-1"`.

## Siehe auch {#see-also}

- [`core.net.quic`](/de/docs/stdlib/net/quic/) — Modulreferenz und
  Verfeinerungsvertrags-Matrix.
- [Pakete](/de/docs/stdlib/net/quic/packets) — QUIC-Wire-Formate.
- [`core.net.h3.client`](/de/docs/stdlib/net/http3/) — darauf aufbauende
  HTTP/3-Request-/Response-API.
