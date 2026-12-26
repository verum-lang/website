---
title: "QUIC-клиент"
description: "Подключение к серверу QUIC v1 поверх UDP и TLS 1.3, открытие мультиплексированных потоков, обмен дейтаграммами, обработка ошибок и экспорт метрик."
locale: "ru"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/ru/docs/cookbook/quic-client"
---

# QUIC-клиент {#quic-client}

Транспорт QUIC на чистом Verum (`core.net.quic`) реализует RFC 9000, RFC 9001
(расписание ключей и рукопожатие TLS 1.3) и RFC 9002 (обнаружение потерь и
управление перегрузкой) непосредственно поверх UDP. Используйте `QuicConfig` и
`QuicConnection` для живых клиентских подключений, а
`core.net.quic.transport_params` / `core.net.quic.stats` — для инспекции
сетевых параметров и наблюдаемости в Prometheus.

## Подключение и обмен байтами по двунаправленному потоку {#connect-and-exchange-bytes-on-a-bidirectional-stream}

Соберите клиентскую конфигурацию с помощью `QuicConfig.client(server_name)`
(который по умолчанию включает проверку сертификата удалённого узла), выберите
протоколы ALPN и лимиты управления потоком (flow-control), разрешите адрес
удалённого узла `SocketAddr` и установите соединение через
`QuicConnection.connect(&peer, config).await?`:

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
            break; // удалённый узел отправил FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Основные методы-строители клиента `QuicConfig`:

| Метод-строитель | Действие |
| --- | --- |
| `QuicConfig.client(server_name)` | Роль клиента с SNI `server_name`, `verify_peer = true`, таймаут простоя 30 с, окно соединения 16 МиБ. |
| `.with_alpn(&[Text])` | Добавляет идентификаторы протоколов ALPN (например, `&["h3"]` или `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Включает или отключает проверку сертификата удалённого узла (в продакшене оставляйте `true`). |
| `.with_initial_max_data(UInt64)` | Окно приёма управления потоком уровня соединения в байтах. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Начальное окно приёма для локально открытых двунаправленных потоков. |
| `.with_initial_max_streams_bidi(UInt64)` | Максимальное число одновременных двунаправленных потоков, инициированных удалённым узлом. |
| `.with_max_idle_timeout(Duration)` | Таймаут простоя соединения (также ограничивает завершение рукопожатия). |
| `.with_datagrams(Bool)` | Объвляет поддержку ненадёжных дейтаграмм по RFC 9221. |
| `.with_early_data(Bool)` | Включает ранние данные 0-RTT там, где они поддерживаются. |

Проверить активные конечные точки можно через `conn.local_addr()`,
`conn.peer_addr()` и `conn.is_established()`.

## Однонаправленные потоки и завершение потоков {#unidirectional-streams-and-stream-termination}

Используйте `conn.open_uni_stream().await?` для односторонних управляющих или
телеметрических сообщений без ожидания ответа по тому же потоку. Каждый
`QuicStream` предоставляет методы `stream_id()`, `direction()`
(`StreamDirection.Bidirectional` или `StreamDirection.Unidirectional`),
`write(&[Byte])`, `write_all(&[Byte])`, `read(&mut [Byte])`, `finish()`,
`reset(code)` (`RESET_STREAM` — аварийное прерывание отправляющей стороны) и
`stop_sending(code)` (`STOP_SENDING` — прекращение приёма):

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

## События соединения и ненадёжные дейтаграммы (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

Включите дейтаграммы в `QuicConfig` с помощью `.with_datagrams(true)` и
отправляйте полезную нагрузку через `conn.send_datagram(bytes).await?`.
Принимайте потоки, инициированные удалённым узлом, входящие дейтаграммы и
уведомления жизненного цикла, опрашивая `conn.next_event().await?`:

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

## Обработка ошибок {#error-handling}

`core.net.quic.QuicError` различает сбои установки соединения, транспортные
ошибки RFC 9000 §20 (`TransportErrorCode`), прикладные коды закрытия и сброса
(`ApplicationErrorCode`) и таймауты:

| Вариант `QuicError` | Значение |
| --- | --- |
| `ConnectionRefused(Text)` | Удалённый узел или локальная таблица сессий отклонили соединение. |
| `HandshakeFailed(Text)` | Сбой рукопожатия TLS 1.3 или проверки сертификата. |
| `TransportError { code, frame_type, reason }` | Транспортная ошибка RFC 9000 §20.1 с кодом `TransportErrorCode` и типом фрейма, вызвавшего ошибку. |
| `ApplicationError { code, reason }` | Удалённый узел закрыл соединение с прикладным кодом `ApplicationErrorCode`. |
| `StreamReset { stream_id, code }` | Удалённый узел сбросил поток `stream_id` через `RESET_STREAM`. |
| `IdleTimeout` | Истёк таймер рукопожатия или простоя при отсутствии прогресса со стороны удалённого узла. |
| `StatelessReset` | От удалённого узла получен токен сброса без сохранения состояния (RFC 9000 §10.3). |
| `VersionMismatch` | Удалённый узел не поддерживает QUIC v1. |
| `InvalidTransportParameter(Text)` | Некорректный или выходящий за допустимые пределы транспортный параметр удалённого узла. |
| `Closed` | Попытка операции на закрытом соединении или потоке. |

## Низкоуровневые транспортные параметры и `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Когда необходимо напрямую кодировать или валидировать транспортные параметры
QUIC (RFC 9000 §18), используйте
`core.net.quic.transport_params.{TransportParams, encode, decode}` или
`core.net.quic.api.QuicClientOptions`:

- `QuicClientOptions.default()` формирует предложение TLS 1.3 и
  `TransportParams.client_defaults()` с пустым хранилищем доверия
  (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` загружает системные корневые
  сертификаты доверия, а `.with_alpn(protocols)` (`List<List<Byte>>`) задаёт
  кодируемые в сетевой формат предложения ALPN.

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

Объявление клиента по умолчанию занимает 53 байта: окно приёма соединения
1 МиБ, 256 КиБ на поток, 100 двунаправленных и 100 однонаправленных потоков,
таймаут простоя 30 секунд и предел активных идентификаторов соединения, равный
двум.

:::note{title="QuicConnection и core.net.quic.api.QuicClient"}

Используйте `core.net.quic.QuicConnection.connect` (показанный выше) для живых
QUIC-соединений поверх UDP + TLS 1.3. Отдельный фасад
`core.net.quic.api.QuicClient` разрешает имена хостов через
`core.net.dns.resolve_async` (сообщая `QuicClientError.Resolve` при ошибке DNS)
и возвращает `QuicClientError.Handshake`, поскольку его транспортная привязка
не подключена к среде выполнения UDP; вызовы потоков, дейтаграмм и закрытия на
`QuicClient` возвращают `QuicClientError.Closed`.

:::

## Наблюдаемость {#observability}

Записывайте наблюдаемые счётчики и метрики-измерители (gauges) соединения в
снимок `QuicStats` и экспортируйте в текстовый формат Prometheus с помощью
`render_connection`:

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

Сформированные образцы метрик снабжаются меткой соединения `conn="conn-1"`.

## Смотрите также {#see-also}

- [`core.net.quic`](/ru/docs/stdlib/net/quic/) — справочник модуля и матрица контрактов.
- [Пакеты](/ru/docs/stdlib/net/quic/packets) — сетевые форматы QUIC.
- [Транспортные параметры](/ru/docs/stdlib/net/quic/transport-params) — каталог параметров RFC 9000 §18.
- [QUIC-сервер](/ru/docs/cookbook/quic-server) — приём QUIC-соединений и потоков.
- [HTTP/3-клиент](/ru/docs/cookbook/h3-client) — API запросов/ответов HTTP/3 поверх `QuicConnection`.
