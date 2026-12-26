---
title: "Client QUIC"
description: "Se connecter à un serveur QUIC v1 sur UDP et TLS 1.3, ouvrir des flux multiplexés, échanger des datagrammes, gérer les erreurs et exporter les métriques."
locale: "fr"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/fr/docs/cookbook/quic-client"
---

# Client QUIC {#quic-client}

Le transport QUIC en pur Verum (`core.net.quic`) implémente les RFC 9000,
RFC 9001 (ordonnancement des clés et poignée de main TLS 1.3) et RFC 9002
(détection des pertes et contrôle de congestion) directement sur UDP. Utilisez
`QuicConfig` et `QuicConnection` pour des connexions clientes en direct, ainsi
que `core.net.quic.transport_params` / `core.net.quic.stats` pour l'inspection
des paramètres filaires et l'observabilité Prometheus.

## Se connecter et échanger des octets sur un flux bidirectionnel {#connect-and-exchange-bytes-on-a-bidirectional-stream}

Construisez une configuration cliente avec `QuicConfig.client(server_name)` (qui
active la vérification du certificat pair par défaut), sélectionnez les
protocoles ALPN et les limites de contrôle de flux, résolvez la `SocketAddr`
du pair et connectez-vous avec `QuicConnection.connect(&peer, config).await?` :

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.quic.{
    ApplicationErrorCode, QuicConfig, QuicConnection, QuicError,
};
mount core.time.duration.{Duration};

async fn quic_echo(host: &Text, port: Int, payload: &[Byte]) -> Result<List<Byte>, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_stream_data_bidi_local(1 * 1024 * 1024)
        .with_initial_max_streams_bidi(100)
        .with_max_idle_timeout(Duration.from_secs(30));

    let conn = QuicConnection.connect(&peer, config)
        .await
        .map_err(|e| f"connect: {e}")?;

    let stream = conn.open_bidi_stream()
        .await
        .map_err(|e| f"open stream: {e}")?;

    stream.write_all(payload).await.map_err(|e| f"write: {e}")?;
    stream.finish().await.map_err(|e| f"finish: {e}")?;

    let mut reply: List<Byte> = [];
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        let n = stream.read(&mut buf[..]).await.map_err(|e| f"read: {e}")?;
        if n == 0 {
            break; // le pair a envoyé FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Principaux constructeurs clients de `QuicConfig` :

| Constructeur | Effet |
| --- | --- |
| `QuicConfig.client(server_name)` | Rôle client avec SNI `server_name`, `verify_peer = true`, délai d'inactivité de 30 s, fenêtre de connexion de 16 Mio. |
| `.with_alpn(&[Text])` | Ajoute les identifiants de protocole ALPN (par exemple `&["h3"]` ou `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Active ou désactive la validation du certificat du pair (gardez `true` en production). |
| `.with_initial_max_data(UInt64)` | Fenêtre de contrôle de flux en réception au niveau connexion, en octets. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Fenêtre initiale de réception pour les flux bidirectionnels ouverts localement. |
| `.with_initial_max_streams_bidi(UInt64)` | Nombre maximal de flux bidirectionnels concurrents initiés par le pair. |
| `.with_max_idle_timeout(Duration)` | Délai d'inactivité de la connexion (borne également l'achèvement de la poignée de main). |
| `.with_datagrams(Bool)` | Annonce la prise en charge des datagrammes non fiables RFC 9221. |
| `.with_early_data(Bool)` | Active les données anticipées 0-RTT lorsqu'elles sont prises en charge. |

Inspectez les points de terminaison actifs avec `conn.local_addr()`,
`conn.peer_addr()` et `conn.is_established()`.

## Flux unidirectionnels et terminaison de flux {#unidirectional-streams-and-stream-termination}

Utilisez `conn.open_uni_stream().await?` pour des messages de contrôle ou de
télémétrie sans attente de réponse sur le même flux. Chaque `QuicStream` expose
`stream_id()`, `direction()` (`StreamDirection.Bidirectional` ou
`StreamDirection.Unidirectional`), `write(&[Byte])`, `write_all(&[Byte])`,
`read(&mut [Byte])`, `finish()`, `reset(code)` (`RESET_STREAM`, interrompant le
côté émission) et `stop_sending(code)` (`STOP_SENDING`, interrompant le côté
réception) :

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn send_telemetry(conn: &QuicConnection, frame: &[Byte]) -> Result<(), QuicError> {
    let stream = conn.open_uni_stream().await?;
    match stream.write_all(frame).await {
        Result.Ok(()) => stream.finish().await,
        Result.Err(err) => {
            let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
            Result.Err(err)
        }
    }
}
```

## Événements de connexion et datagrammes non fiables (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

Activez les datagrammes sur `QuicConfig` avec `.with_datagrams(true)` et
transmettez des charges utiles avec `conn.send_datagram(bytes).await?`. Recevez
les flux initiés par le pair, les datagrammes entrants et les notifications de
cycle de vie en interrogeant `conn.next_event().await?` :

```verum
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConnection, QuicError, StreamDirection,
};

async fn drive_events(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.send_datagram("heartbeat".as_bytes()).await?;

    loop {
        match conn.next_event().await? {
            ConnectionEvent.HandshakeCompleted => {}
            ConnectionEvent.DatagramReceived(bytes) => {
                print(f"datagram ({bytes.len()} bytes)");
            }
            ConnectionEvent.IncomingStream(stream) => {
                let id = stream.stream_id();
                match stream.direction() {
                    StreamDirection.Bidirectional => {
                        let _ = stream.stop_sending(ApplicationErrorCode.new(0_u64)).await;
                    }
                    StreamDirection.Unidirectional => {
                        let mut buf: [Byte; 1024] = [0_u8; 1024];
                        let n = stream.read(&mut buf[..]).await?;
                        print(f"uni stream {id}: {n} bytes");
                    }
                }
            }
            ConnectionEvent.PeerClosed { code, reason } => {
                print(f"peer closed connection ({code}): {reason}");
                break;
            }
            ConnectionEvent.Closed => break,
        }
    }
    Result.Ok(())
}
```

## Gestion des erreurs {#error-handling}

`core.net.quic.QuicError` distingue les échecs d'établissement de connexion, les
erreurs de transport RFC 9000 §20 (`TransportErrorCode`), les codes applicatifs
de fermeture et de réinitialisation (`ApplicationErrorCode`) et les expirations
de délai :

| Variante de `QuicError` | Signification |
| --- | --- |
| `ConnectionRefused(Text)` | Le pair ou la table de session locale a refusé la connexion. |
| `HandshakeFailed(Text)` | La poignée de main TLS 1.3 ou la vérification du certificat a échoué. |
| `TransportError { code, frame_type, reason }` | Erreur de transport RFC 9000 §20.1 portant un `TransportErrorCode` et le type de trame déclencheur. |
| `ApplicationError { code, reason }` | Le pair a fermé la connexion avec un `ApplicationErrorCode`. |
| `StreamReset { stream_id, code }` | Le pair a réinitialisé `stream_id` via `RESET_STREAM`. |
| `IdleTimeout` | Le temporisateur de poignée de main ou d'inactivité a expiré sans progression du pair. |
| `StatelessReset` | Jeton de réinitialisation sans état reçu du pair (RFC 9000 §10.3). |
| `VersionMismatch` | Le pair ne prend pas en charge QUIC v1. |
| `InvalidTransportParameter(Text)` | Paramètre de transport du pair mal formé ou hors plage. |
| `Closed` | Opération tentée sur une connexion ou un flux fermé. |

## Paramètres de transport bas niveau et `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Pour encoder ou valider directement des paramètres de transport QUIC (RFC 9000 §18),
utilisez `core.net.quic.transport_params.{TransportParams, encode, decode}` ou
`core.net.quic.api.QuicClientOptions` :

- `QuicClientOptions.default()` construit une offre TLS 1.3 et `TransportParams.client_defaults()` avec un magasin de confiance vide (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` charge les ancres de confiance système, et `.with_alpn(protocols)` (`List<List<Byte>>`) configure les offres ALPN encodées sur le fil.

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

L'annonce cliente par défaut occupe 53 octets : une fenêtre de réception de
connexion de 1 Mio, 256 Kio par flux, 100 flux bidirectionnels et 100 flux
unidirectionnels, un délai d'inactivité de 30 secondes et une limite de deux
identifiants de connexion actifs.

:::note{title="QuicConnection vs core.net.quic.api.QuicClient"}

Utilisez `core.net.quic.QuicConnection.connect` (présenté ci-dessus) pour des
connexions QUIC en direct sur UDP + TLS 1.3. La façade distincte
`core.net.quic.api.QuicClient` résout les noms d'hôtes via
`core.net.dns.resolve_async` (signalant `QuicClientError.Resolve` en cas
d'échec DNS) et retourne `QuicClientError.Handshake` car son point de
branchement transport n'est pas câblé à l'exécution UDP ; les appels de flux,
de datagramme et de fermeture sur `QuicClient` retournent
`QuicClientError.Closed`.

:::

## Observabilité {#observability}

Enregistrez les compteurs et jauges observés sur la connexion dans un instantané
`QuicStats` et exportez l'exposition textuelle Prometheus avec
`render_connection` :

```verum
mount core.net.quic.stats.{QuicCounter, QuicGauge, QuicStats};
mount core.net.quic.stats_prometheus.{render_connection};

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

- [`core.net.quic`](/fr/docs/stdlib/net/quic/) — référence du module et matrice des contrats.
- [Paquets](/fr/docs/stdlib/net/quic/packets) — formats réseau QUIC.
- [Paramètres de transport](/fr/docs/stdlib/net/quic/transport-params) — catalogue des paramètres RFC 9000 §18.
- [Serveur QUIC](/fr/docs/cookbook/quic-server) — accepter des connexions et des flux QUIC.
- [Client HTTP/3](/fr/docs/cookbook/h3-client) — API requête/réponse HTTP/3 construite au-dessus de `QuicConnection`.
