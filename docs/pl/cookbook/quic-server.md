---
title: "Serwer QUIC"
description: "Powiąż QuicListener z poświadczeniami TLS 1.3, akceptuj współbieżne połączenia QUIC i multipleksowane strumienie, obsługuj datagramy oraz eksportuj metryki punktu końcowego."
locale: "pl"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/pl/docs/cookbook/quic-server"
---

# Serwer QUIC {#quic-server}

Użyj `QuicConfig.server()` oraz `QuicListener` z `core.net.quic`, aby
akceptować połączenia RFC 9000 / RFC 9001 QUIC v1 po UDP z terminacją TLS 1.3
w czystym Verum. Dla usług HTTP/3 skorzystaj zamiast tego z
[`Serwer HTTP/3`](/pl/docs/cookbook/h3-server).

## Wczytywanie poświadczeń i powiązanie `QuicListener` {#load-credentials-and-bind-quiclistener}

Wczytaj certyfikat PEM (lub łańcuch przez `Certificate.from_pem_chain`) oraz
klucz prywatny za pomocą `core.io.file.read_to_string`, dołącz je do
`QuicConfig.server()`, skonfiguruj ALPN oraz limity sterowania przepływem i
powiąż adres UDP `SocketAddr`:

```verum
mount core.io.file.{read_to_string};
mount core.net.addr.{SocketAddr};
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConfig, QuicConnection,
    QuicError, QuicListener, QuicStream, StreamDirection,
};
mount core.security.x509.credential.{Certificate, PrivateKey};
mount core.time.duration.{Duration};

fn build_server_config(cert_path: &Text, key_path: &Text) -> Result<QuicConfig, Text> {
    let cert_pem = read_to_string(cert_path).map_err(|e| f"read cert: {e}")?;
    let key_pem  = read_to_string(key_path).map_err(|e| f"read key: {e}")?;

    let certs = Certificate.from_pem_chain(&cert_pem).map_err(|e| f"parse cert: {e}")?;
    let key   = PrivateKey.from_pem(&key_pem).map_err(|e| f"parse key: {e}")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let mut config = QuicConfig.server()
        .with_private_key(key)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_streams_bidi(128)
        .with_max_idle_timeout(Duration.from_secs(30))
        .with_datagrams(true);

    for cert in certs {
        config = config.with_certificate(cert);
    }
    Result.Ok(config)
}

async fn run_quic_echo_server(bind_addr: &Text, config: QuicConfig) -> Result<(), Text> {
    let addr = SocketAddr.from_text(bind_addr).map_err(|e| f"addr: {e}")?;
    let listener = QuicListener.bind(&addr, config)
        .await
        .map_err(|e| f"bind: {e}")?;

    print(f"QUIC listening on {listener.local_addr()}");

    nursery(on_error: wait_all) {
        loop {
            match listener.accept().await {
                Result.Ok((conn, peer)) => {
                    spawn handle_connection(conn, peer);
                }
                Result.Err(QuicError.Closed) => break,
                Result.Err(err) => {
                    print(f"accept error: {err}");
                }
            }
        }
    }
    Result.Ok(())
}
```

`QuicListener` jest zasobem `affine`, którego implementacja `Drop` zamyka
bazowy obiekt nasłuchujący i automatycznie zwalnia jego gniazdo UDP przy
opuszczeniu zakresu.

## Obsługa przychodzących strumieni i datagramów {#handle-incoming-streams-and-datagrams}

Każde zaakceptowane połączenie `QuicConnection` dostarcza multipleksowane
strumienie oraz datagramy RFC 9221 przez `conn.next_event().await`. Uruchom
zadanie potomne wewnątrz przypisanego do połączenia `nursery` dla każdego
zdarzenia `IncomingStream`, aby niezależne strumienie robiły postęp bez
blokowania na czele kolejki (head-of-line blocking):

```verum
async fn handle_connection(conn: QuicConnection, peer: SocketAddr) {
    nursery(on_error: wait_all) {
        loop {
            match conn.next_event().await {
                Result.Ok(ConnectionEvent.HandshakeCompleted) => {}
                Result.Ok(ConnectionEvent.IncomingStream(stream)) => {
                    match stream.direction() {
                        StreamDirection.Bidirectional => {
                            spawn echo_bidi_stream(stream);
                        }
                        StreamDirection.Unidirectional => {
                            spawn drain_uni_stream(stream);
                        }
                    }
                }
                Result.Ok(ConnectionEvent.DatagramReceived(data)) => {
                    let _ = conn.send_datagram(data.as_slice()).await;
                }
                Result.Ok(ConnectionEvent.PeerClosed { code, reason }) => {
                    print(f"{peer} closed ({code}): {reason}");
                    break;
                }
                Result.Ok(ConnectionEvent.Closed) => break,
                Result.Err(err) => {
                    print(f"{peer} error: {err}");
                    break;
                }
            }
        }
    }
}

async fn echo_bidi_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) => {
                let _ = stream.finish().await;
                break;
            }
            Result.Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
                    break;
                }
            }
            Result.Err(_) => break,
        }
    }
}

async fn drain_uni_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) | Result.Err(_) => break,
            Result.Ok(_) => {}
        }
    }
}
```

## Łagodne zamykanie i obsługa błędów {#graceful-close-and-error-handling}

Zamknij pojedyncze połączenie jawnie z kodem błędu aplikacji oraz napisem
uzasadnienia:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

Przy obsłudze błędów na poziomie strumienia dopasuj
`QuicError.StreamReset { stream_id, code }` dla przerwań strumienia po stronie
partnera bez zrywania reszty połączenia, podczas gdy `QuicError.IdleTimeout`,
`QuicError.StatelessReset`, `QuicError.TransportError` oraz `QuicError.Closed`
wskazują na zakończenie samego połączenia.

## Niskopoziomowe parametry transportowe i `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Aby zbadać lub zakodować parametry transportowe serwera RFC 9000 §18 niezależnie
od aktywnych gniazd, użyj `TransportParams.server_defaults()` oraz
`core.net.quic.transport_params.encode`:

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

Domyślne ogłoszenie serwera zajmuje 53 bajty: okno odbiorcze połączenia o
rozmiarze 10 MiB, 1 MiB na każdy strumień, 128 strumieni dwukierunkowych oraz
128 jednokierunkowych, 30-sekundowy limit czasu bezczynności i limit czterech
aktywnych identyfikatorów połączeń.

Dla własnych zapleczy podpisujących (takich jak HSM) metoda
`QuicServerOptions.from_cert(chain, signer)` w `core.net.quic.api` przyjmuje
łańcuch certyfikatów DER zaczynający się od liścia (`List<List<Byte>>`) oraz
`Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`), z metodami
`.with_alpn(protocols)` i `.transport_params()`.

:::note{title="QuicListener a core.net.quic.api.QuicServer"}

Użyj `core.net.quic.QuicListener.bind` (pokazanego powyżej), aby powiązać
aktywny serwer QUIC po UDP + TLS 1.3. Osobna fasada `core.net.quic.api.QuicServer`
parsuje adresy przez `SocketAddr.from_text` i zwraca `QuicServerError.Bind`,
ponieważ jej zaczep transportowy nasłuchiwania nie jest podłączony do
środowiska uruchomieniowego UDP; wywołanie `accept()` na `QuicServer` zwraca
`QuicServerError.Closed`, a `accept_loop(handler)` zatrzymuje się na
`QuicServerError.Closed`.

:::

## Obserwowalność {#observability}

Utrzymuj wartość `EndpointStats` (`core.net.quic.stats`), aby agregować migawki
poszczególnych połączeń oraz liczniki punktu końcowego
(`EndpointCounter.ConnectionsOpened`, `ConnectionsClosed`,
`StatelessResetsEmitted`, `VersionNegotiationsSent`, `RetriesEmitted`,
`AmplificationLimitHits`, `DatagramsDroppedUntracked`). Renderuj tekstową
ekspozycję Prometheusa za pomocą `render_endpoint`:

```verum
mount core.net.quic.stats.{EndpointCounter, EndpointStats, QuicStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn record_closed_connection(
    endpoint: &mut EndpointStats,
    final_stats: &QuicStats,
    closed_total: UInt64,
    active: UInt64,
) -> Text {
    endpoint.merge_connection(final_stats);
    endpoint.set_counter(EndpointCounter.ConnectionsClosed, closed_total);
    endpoint.set_active_connections(active);
    render_endpoint(endpoint)
}
```

`render_endpoint` emituje serie na poziomie punktu końcowego pod nazwą
`verum_quic_endpoint_*`, a następnie zagregowane metryki połączeń oznaczone
etykietą `conn="aggregate"`.

## Zobacz także {#see-also}

- [`core.net.quic`](/pl/docs/stdlib/net/quic/) — referencja modułu.
- [Parametry transportowe](/pl/docs/stdlib/net/quic/transport-params) — co jest
  ogłaszane w `EncryptedExtensions` serwera.
- [Uzgadnianie TLS 1.3](/pl/docs/stdlib/net/tls/handshake) — automat stanowy
  serwera sterujący każdym uzgadnianiem.
- [Klient QUIC](/pl/docs/cookbook/quic-client) — nawiązywanie połączeń i
  otwieranie strumieni po stronie klienta.
- [Serwer HTTP/3](/pl/docs/cookbook/h3-server) — serwowanie HTTP/3 oraz
  aplikacji Weft po QUIC.
