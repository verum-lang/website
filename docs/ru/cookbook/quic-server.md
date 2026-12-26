---
title: "QUIC-сервер"
description: "Привязка QuicListener с учётными данными TLS 1.3, приём конкурентных QUIC-соединений и мультиплексированных потоков, обработка дейтаграмм и экспорт метрик конечной точки."
locale: "ru"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/ru/docs/cookbook/quic-server"
---

# QUIC-сервер {#quic-server}

Используйте `QuicConfig.server()` и `QuicListener` из `core.net.quic` для
приёма соединений RFC 9000 / RFC 9001 QUIC v1 поверх UDP с терминацией
TLS 1.3 на чистом Verum. Для сервисов HTTP/3 стройте решение на базе
[`HTTP/3-сервера`](/ru/docs/cookbook/h3-server).

## Загрузка учётных данных и привязка `QuicListener` {#load-credentials-and-bind-quiclistener}

Загрузите PEM-сертификат (или цепочку через `Certificate.from_pem_chain`) и
закрытый ключ с помощью `core.io.file.read_to_string`, прикрепите их к
`QuicConfig.server()`, настройте ALPN и ограничения управления потоком
(flow-control) и привяжите UDP-адрес `SocketAddr`:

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

`QuicListener` — это ресурс `affine`, реализация `Drop` которого автоматически
закрывает базовый слушатель и освобождает его UDP-сокет при выходе из области
видимости.

## Обработка входящих потоков и дейтаграмм {#handle-incoming-streams-and-datagrams}

Каждое принятое соединение `QuicConnection` доставляет мультиплексированные
потоки и дейтаграммы RFC 9221 через `conn.next_event().await`. Порождайте
дочернюю задачу внутри `nursery` на каждое соединение для каждого
`IncomingStream`, чтобы независимые потоки продвигались без блокировки в начале
очереди (head-of-line blocking):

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

## Корректное закрытие и обработка ошибок {#graceful-close-and-error-handling}

Явно закрывайте отдельное соединение с кодом ошибки приложения и строкой
причины:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

При обработке ошибок отдельных потоков сопоставляйте
`QuicError.StreamReset { stream_id, code }` для аварийного сброса потока
собеседником без разрыва всего остального соединения, тогда как
`QuicError.IdleTimeout`, `QuicError.StatelessReset`, `QuicError.TransportError`
и `QuicError.Closed` означают завершение самого соединения.

## Низкоуровневые транспортные параметры и `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Чтобы инспектировать или кодировать серверные транспортные параметры RFC 9000
§18 независимо от активных сокетов, используйте
`TransportParams.server_defaults()` и `core.net.quic.transport_params.encode`:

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

Серверное объявление по умолчанию занимает 53 байта: окно приёма соединения
10 МиБ, 1 МиБ на поток, 128 двунаправленных и 128 однонаправленных потоков,
таймаут простоя 30 секунд и лимит в четыре активных идентификатора соединения.

Для пользовательских бэкендов подписи (таких как HSM) функция
`QuicServerOptions.from_cert(chain, signer)` в `core.net.quic.api` принимает
цепочку DER-сертификатов начиная с конечного (`List<List<Byte>>`) и
`Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`), с методами
`.with_alpn(protocols)` и `.transport_params()`.

:::note{title="QuicListener против core.net.quic.api.QuicServer"}

Используйте `core.net.quic.QuicListener.bind` (показанный выше) для привязки
живого QUIC-сервера поверх UDP + TLS 1.3. Отдельный фасад
`core.net.quic.api.QuicServer` разбирает адреса через `SocketAddr.from_text` и
возвращает `QuicServerError.Bind`, поскольку его транспортный перехватчик
слушателя не подключён к среде выполнения UDP; вызов `accept()` на
`QuicServer` возвращает `QuicServerError.Closed`, а `accept_loop(handler)`
останавливается на `QuicServerError.Closed`.

:::

## Наблюдаемость {#observability}

Поддерживайте значение `EndpointStats` (`core.net.quic.stats`) для агрегации
снимков по отдельным соединениям и счётчиков конечной точки
(`EndpointCounter.ConnectionsOpened`, `ConnectionsClosed`,
`StatelessResetsEmitted`, `VersionNegotiationsSent`, `RetriesEmitted`,
`AmplificationLimitHits`, `DatagramsDroppedUntracked`). Формируйте текстовую
экспозицию Prometheus с помощью `render_endpoint`:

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

`render_endpoint` выдаёт серии уровня конечной точки под префиксом
`verum_quic_endpoint_*`, за которыми следуют агрегированные метрики соединений с
меткой `conn="aggregate"`.

## Смотрите также {#see-also}

- [`core.net.quic`](/ru/docs/stdlib/net/quic/) — справочник модуля.
- [Транспортные параметры](/ru/docs/stdlib/net/quic/transport-params) — что объявляется в серверном сообщении `EncryptedExtensions`.
- [Рукопожатие TLS 1.3](/ru/docs/stdlib/net/tls/handshake) — серверный конечный автомат, управляющий каждым рукопожатием.
- [QUIC-клиент](/ru/docs/cookbook/quic-client) — подключение и открытие потоков со стороны клиента.
- [HTTP/3-сервер](/ru/docs/cookbook/h3-server) — обслуживание HTTP/3 и приложений Weft поверх QUIC.
