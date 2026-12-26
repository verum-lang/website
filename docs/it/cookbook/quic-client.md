---
title: Client QUIC
description: Connettersi a un server QUIC v1 su UDP e TLS 1.3, aprire stream multiplexati, scambiare datagrammi, gestire errori ed esportare metriche.
locale: "it"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/it/docs/cookbook/quic-client"
---

# Client QUIC {#quic-client}

Il trasporto QUIC in puro Verum (`core.net.quic`) implementa RFC 9000, RFC 9001
(key schedule e handshake TLS 1.3) e RFC 9002 (rilevamento delle perdite e
controllo della congestione) direttamente su UDP. Usa `QuicConfig` e
`QuicConnection` per connessioni client dal vivo e
`core.net.quic.transport_params` / `core.net.quic.stats` per l'ispezione dei
parametri a livello wire e l'osservabilità Prometheus.

## Connettersi e scambiare byte su uno stream bidirezionale {#connect-and-exchange-bytes-on-a-bidirectional-stream}

Costruisci una configurazione client con `QuicConfig.client(server_name)` (che
abilita la verifica del certificato del peer in modo predefinito), seleziona i
protocolli ALPN e i limiti di controllo di flusso, risolvi il `SocketAddr` del
peer e connettiti con `QuicConnection.connect(&peer, config).await?`:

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
            break; // il peer ha inviato FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Principali builder client su `QuicConfig`:

| Builder | Effetto |
| --- | --- |
| `QuicConfig.client(server_name)` | Ruolo client con SNI `server_name`, `verify_peer = true`, timeout di inattività di 30 s, finestra di connessione di 16 MiB. |
| `.with_alpn(&[Text])` | Accoda identificatori di protocollo ALPN (ad esempio `&["h3"]` o `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Abilita o disabilita la validazione del certificato del peer (mantieni `true` in produzione). |
| `.with_initial_max_data(UInt64)` | Finestra di controllo di flusso in ricezione a livello di connessione in byte. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Finestra di ricezione iniziale per gli stream bidirezionali aperti localmente. |
| `.with_initial_max_streams_bidi(UInt64)` | Numero massimo di stream bidirezionali concorrenti avviati dal peer. |
| `.with_max_idle_timeout(Duration)` | Timeout di inattività della connessione (limita anche il completamento dell'handshake). |
| `.with_datagrams(Bool)` | Annuncia il supporto ai datagrammi inaffidabili RFC 9221. |
| `.with_early_data(Bool)` | Abilita i dati early 0-RTT ove supportati. |

Ispeziona gli endpoint attivi con `conn.local_addr()`, `conn.peer_addr()` e
`conn.is_established()`.

## Stream unidirezionali e terminazione degli stream {#unidirectional-streams-and-stream-termination}

Usa `conn.open_uni_stream().await?` per messaggi di controllo o telemetria
fire-and-forget in cui non torna alcuna risposta sullo stesso stream. Ciascun
`QuicStream` espone `stream_id()`, `direction()` (`StreamDirection.Bidirectional`
o `StreamDirection.Unidirectional`), `write(&[Byte])`, `write_all(&[Byte])`,
`read(&mut [Byte])`, `finish()`, `reset(code)` (`RESET_STREAM`, che interrompe
il lato di invio) e `stop_sending(code)` (`STOP_SENDING`, che interrompe il
lato di ricezione):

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

## Eventi di connessione e datagrammi inaffidabili (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

Abilita i datagrammi su `QuicConfig` con `.with_datagrams(true)` e trasmetti i
payload con `conn.send_datagram(bytes).await?`. Ricevi gli stream avviati dal
peer, i datagrammi in ingresso e le notifiche sul ciclo di vita interrogando
`conn.next_event().await?`:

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

## Gestione degli errori {#error-handling}

`core.net.quic.QuicError` distingue i fallimenti di instaurazione della
connessione, gli errori di trasporto RFC 9000 §20 (`TransportErrorCode`), i
codici di chiusura e reset a livello applicativo (`ApplicationErrorCode`) e i
timeout:

| Variante `QuicError` | Significato |
| --- | --- |
| `ConnectionRefused(Text)` | Il peer o la tabella locale delle sessioni ha rifiutato la connessione. |
| `HandshakeFailed(Text)` | Handshake TLS 1.3 o verifica del certificato fallita. |
| `TransportError { code, frame_type, reason }` | Errore di trasporto RFC 9000 §20.1 che porta un `TransportErrorCode` e il tipo del frame che lo ha provocato. |
| `ApplicationError { code, reason }` | Il peer ha chiuso la connessione con un `ApplicationErrorCode`. |
| `StreamReset { stream_id, code }` | Il peer ha resettato `stream_id` tramite `RESET_STREAM`. |
| `IdleTimeout` | Il timer di handshake o di inattività è scaduto senza progressi del peer. |
| `StatelessReset` | Token di reset stateless ricevuto dal peer (RFC 9000 §10.3). |
| `VersionMismatch` | Il peer non supporta QUIC v1. |
| `InvalidTransportParameter(Text)` | Parametro di trasporto del peer malformato o fuori intervallo. |
| `Closed` | Operazione tentata su una connessione o uno stream chiuso. |

## Parametri di trasporto a basso livello e `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Quando codifichi o convalidi direttamente i parametri di trasporto QUIC
(RFC 9000 §18), usa `core.net.quic.transport_params.{TransportParams, encode, decode}`
oppure `core.net.quic.api.QuicClientOptions`:

- `QuicClientOptions.default()` costruisce un'offerta TLS 1.3 e
  `TransportParams.client_defaults()` con uno store di attendibilità vuoto
  (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` carica le anchor di attendibilità di
  sistema e `.with_alpn(protocols)` (`List<List<Byte>>`) configura le offerte
  ALPN codificate su rete.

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

L'annuncio predefinito del client occupa 53 byte: una finestra di ricezione
della connessione di 1 MiB, 256 KiB per stream, 100 stream bidirezionali e
100 stream unidirezionali, un timeout di inattività di 30 secondi e un limite
di due ID di connessione attivi.

:::note{title="QuicConnection rispetto a core.net.quic.api.QuicClient"}

Usa `core.net.quic.QuicConnection.connect` (mostrato sopra) per connessioni
QUIC dal vivo su UDP + TLS 1.3. La facciata separata
`core.net.quic.api.QuicClient` risolve i nomi host tramite
`core.net.dns.resolve_async` (segnalando `QuicClientError.Resolve` in caso di
errore DNS) e restituisce `QuicClientError.Handshake` perché il suo hook di
trasporto non è collegato al runtime UDP; le chiamate a stream, datagram e
chiusura su `QuicClient` restituiscono `QuicClientError.Closed`.

:::

## Osservabilità {#observability}

Registra i contatori e i gauge osservati della connessione in uno snapshot
`QuicStats` ed esporta il testo in formato Prometheus con `render_connection`:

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

I campioni prodotti portano l'etichetta di connessione `conn="conn-1"`.

## Vedi anche {#see-also}

- [`core.net.quic`](/it/docs/stdlib/net/quic/) — riferimento del modulo e matrice dei contratti.
- [Pacchetti](/it/docs/stdlib/net/quic/packets) — formati wire QUIC.
- [Parametri di trasporto](/it/docs/stdlib/net/quic/transport-params) — catalogo dei parametri RFC 9000 §18.
- [Server QUIC](/it/docs/cookbook/quic-server) — accettare connessioni e stream QUIC.
- [Client HTTP/3](/it/docs/cookbook/h3-client) — API richiesta/risposta HTTP/3 costruita sopra `QuicConnection`.
