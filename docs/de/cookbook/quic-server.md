---
title: QUIC-Server
description: Die QUIC-Server-Transportparameter kodieren und die Listener-API prüfen.
locale: "de"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/de/docs/cookbook/quic-server"
---

# QUIC-Server {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` nimmt eine
Leaf-first-DER-Zertifikatskette (`List<List<Byte>>`) und ein
`Heap<dyn CertSigner>` entgegen. Implementieren Sie das Protokoll `CertSigner`
aus `core.net.tls13.handshake.server_sm`, um ein TLS-Signaturschema zu wählen
(`scheme(&self) -> SignatureScheme`) und eine `CertificateVerify`-Eingabe zu
signieren (`sign(&self, scheme, signed_input)`). Das Auslesen der beworbenen
Transportparameter ruft den Signierschlüssel nicht auf. Um das
Server-Advertisement unabhängig von Zugangsdaten zu prüfen, verwenden Sie
`TransportParams.server_defaults()`.

Für PEM-Zertifikatsketten bewahrt `Certificate.from_pem_chain` in
`core.security.x509.credential` die Reihenfolge der Zertifikatsblöcke.

## Server-Advertisement {#server-advertisement}

`opts.transport_params()` leiht die Parameter aus, um sie an
`core.net.quic.transport_params.encode` zu übergeben. Der Server gewährt seiner
Gegenstelle ein Verbindungs-Empfangsfenster von 10 MiB und 1 MiB auf jedem
Stream. Er bewirbt 128 Streams in jede Richtung, ein 30-Sekunden-Idle-Timeout
und ein Limit von vier aktiven Verbindungs-IDs. Verwenden Sie
`opts.with_alpn(protocols)` (`List<List<Byte>>`), um die ALPN-Präferenzen des
Servers festzulegen.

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

Das kodierte Standard-Server-Advertisement belegt 53 Bytes.

## Lauschen auf Verbindungen {#listening}

`QuicServer.bind(addr, opts).await` parst `addr` über `SocketAddr.from_text`.
Die High-Level-Fassade liefert `QuicServerError.Bind` bei einem Parse-Fehler
oder einem nicht verfügbaren UDP-Listener-Transport. `accept().await` liefert
ohne gebundenen Listener `QuicServerError.Closed`, und `accept_loop(handler)`
ruft `accept()` bis zu `QuicServerError.Closed` auf. Ein gebundener
Listener-Transport und ein abgeschlossener TLS-Handshake sind Voraussetzung für
eine angenommene Verbindung und deren Streams.

## Beobachtbarkeit {#observability}

Halten Sie ein `EndpointStats` in der Komponente vor, die Messwerte sammelt.
Führen Sie den abschließenden Snapshot jeder Verbindung einmal zusammen und
aktualisieren Sie den Gauge für aktive Verbindungen, sobald sich die Anzahl
ändert.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Übergeben Sie den Endpoint-Snapshot an `render_endpoint` aus
`core.net.quic.stats_prometheus`, um Prometheus-Textausgabe für eine
Metrik-Antwort zu erzeugen.

## Siehe auch {#see-also}

- [`core.net.quic`](/de/docs/stdlib/net/quic/) — Modulreferenz.
- [Transportparameter](/de/docs/stdlib/net/quic/transport-params) — was in den
  `EncryptedExtensions` des Servers beworben wird.
- [TLS-1.3-Handshake](/de/docs/stdlib/net/tls/handshake) — typisierte
  Server-Zustandsmaschine, die jeden Handshake steuert.
