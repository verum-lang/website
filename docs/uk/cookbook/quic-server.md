---
title: "Сервер QUIC"
description: "Прив'яжіть QuicListener з обліковими даними TLS 1.3, приймайте конкурентні з'єднання QUIC і мультиплексовані потоки, обробляйте датаграми та експортуйте метрики кінцевої точки."
locale: "uk"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/uk/docs/cookbook/quic-server"
---

# Сервер QUIC {#quic-server}

Використовуйте `QuicConfig.server()` і `QuicListener` із `core.net.quic`, щоб
приймати з'єднання RFC 9000 / RFC 9001 QUIC v1 поверх UDP із термінацією TLS 1.3
чистою мовою Verum. Для сервісів HTTP/3 будуйте поверх [`HTTP/3-сервера`](/uk/docs/cookbook/h3-server).

## Завантаження облікових даних і прив'язка `QuicListener` {#load-credentials-and-bind-quiclistener}

Завантажте PEM-сертифікат (або ланцюжок через `Certificate.from_pem_chain`) і
приватний ключ за допомогою `core.io.file.read_to_string`, приєднайте їх до
`QuicConfig.server()`, налаштуйте ALPN та ліміти керування потоком і прив'яжіть
UDP `SocketAddr`:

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

`QuicListener` — це `affine`-ресурс, чия реалізація `Drop` закриває базовий
слухач і автоматично звільняє його UDP-сокет при виході з області видимості.

## Обробка вхідних потоків і датаграм {#handle-incoming-streams-and-datagrams}

Кожне прийняте `QuicConnection` доставляє мультиплексовані потоки й датаграми
RFC 9221 через `conn.next_event().await`. Породжуйте дочірню задачу всередині
індивідуального для з'єднання `nursery` для кожного `IncomingStream`, щоб
незалежні потоки просувалися без блокування початку черги (head-of-line blocking):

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

## Коректне закриття та обробка помилок {#graceful-close-and-error-handling}

Явно закривайте окреме з'єднання з прикладним кодом помилки та рядком причини:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

При обробці попотокових помилок зіставляйте `QuicError.StreamReset { stream_id, code }`
для переривань потоку співрозмовником без розриву решти з'єднання, тоді як
`QuicError.IdleTimeout`, `QuicError.StatelessReset`, `QuicError.TransportError`
та `QuicError.Closed` свідчать про завершення самого з'єднання.

## Низькорівневі транспортні параметри та `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Щоб інспектувати або кодувати транспортні параметри сервера за RFC 9000 §18
незалежно від живих сокетів, використовуйте `TransportParams.server_defaults()`
і `core.net.quic.transport_params.encode`:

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

Типове серверне оголошення займає 53 байти: вікно приймання з'єднання 10 МіБ,
1 МіБ на потік, 128 двоспрямованих і 128 односпрямованих потоків, 30-секундний
таймаут простою та ліміт у чотири активні ідентифікатори з'єднання.

Для користувацьких бекендів підпису (наприклад, HSM) `QuicServerOptions.from_cert(chain, signer)`
у `core.net.quic.api` приймає ланцюжок DER-сертифікатів, починаючи з кінцевого
(`List<List<Byte>>`), і `Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`),
із методами `.with_alpn(protocols)` та `.transport_params()`.

:::note{title="QuicListener проти core.net.quic.api.QuicServer"}

Використовуйте `core.net.quic.QuicListener.bind` (показаний вище), щоб прив'язати
живий сервер QUIC на UDP + TLS 1.3. Окремий фасад `core.net.quic.api.QuicServer`
розбирає адреси через `SocketAddr.from_text` і повертає `QuicServerError.Bind`,
оскільки його транспортний гачок слухача не під'єднаний до середовища виконання UDP;
`accept()` на `QuicServer` повертає `QuicServerError.Closed`, а `accept_loop(handler)`
зупиняється на `QuicServerError.Closed`.

:::

## Спостережуваність {#observability}

Підтримуйте значення `EndpointStats` (`core.net.quic.stats`), щоб агрегувати
знімки окремих з'єднань та лічильники кінцевої точки (`EndpointCounter.ConnectionsOpened`,
`ConnectionsClosed`, `StatelessResetsEmitted`, `VersionNegotiationsSent`,
`RetriesEmitted`, `AmplificationLimitHits`, `DatagramsDroppedUntracked`).
Формуйте текстову експозицію Prometheus за допомогою `render_endpoint`:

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

`render_endpoint` видає ряди рівня кінцевої точки під `verum_quic_endpoint_*`,
за якими йдуть агреговані метрики з'єднань із міткою `conn="aggregate"`.

## Див. також {#see-also}

- [`core.net.quic`](/uk/docs/stdlib/net/quic/) — довідник модуля.
- [Транспортні параметри](/uk/docs/stdlib/net/quic/transport-params) — що оголошується у серверному `EncryptedExtensions`.
- [Рукостискання TLS 1.3](/uk/docs/stdlib/net/tls/handshake) — серверний автомат станів, який керує кожним рукостисканням.
- [Клієнт QUIC](/uk/docs/cookbook/quic-client) — встановлення з'єднань і відкриття потоків із клієнта.
- [Сервер HTTP/3](/uk/docs/cookbook/h3-server) — обслуговування застосунків HTTP/3 і Weft поверх QUIC.
