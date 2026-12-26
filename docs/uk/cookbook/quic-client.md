---
title: "Клієнт QUIC"
description: "Підключення до сервера QUIC v1 поверх UDP і TLS 1.3, відкриття мультиплексованих потоків, обмін дейтаграмами, обробка помилок та експорт метрик."
locale: "uk"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/uk/docs/cookbook/quic-client"
---

# Клієнт QUIC {#quic-client}

Транспорт QUIC на чистому Verum (`core.net.quic`) реалізує RFC 9000,
RFC 9001 (розклад ключів і рукостискання TLS 1.3) та RFC 9002 (виявлення втрат і
керування перевантаженням) безпосередньо поверх UDP. Використовуйте `QuicConfig` і
`QuicConnection` для активних клієнтських з'єднань, а також
`core.net.quic.transport_params` / `core.net.quic.stats` для інспектування
параметрів дротового рівня та спостережуваності в Prometheus.

## Підключення та обмін байтами у двонаправленому потоці {#connect-and-exchange-bytes-on-a-bidirectional-stream}

Створіть клієнтську конфігурацію за допомогою `QuicConfig.client(server_name)`
(яка за замовчуванням вмикає перевірку сертифіката вузла), виберіть протоколи
ALPN і ліміти керування потоком, розв'яжіть `SocketAddr` вузла та підключіться
через `QuicConnection.connect(&peer, config).await?`:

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
            break; // вузол надіслав FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Основні методи побудови клієнтського `QuicConfig`:

| Конструктор / метод | Ефект |
| --- | --- |
| `QuicConfig.client(server_name)` | Роль клієнта з SNI `server_name`, `verify_peer = true`, тайм-аутом простою 30 с, вікном з'єднання 16 МіБ. |
| `.with_alpn(&[Text])` | Додає ідентифікатори протоколів ALPN (наприклад, `&["h3"]` або `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Вмикає або вимикає валідацію сертифіката вузла (у продакшені тримайте `true`). |
| `.with_initial_max_data(UInt64)` | Вікно приймання для керування потоком на рівні з'єднання в байтах. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Початкове вікно приймання для локально відкритих двонаправлених потоків. |
| `.with_initial_max_streams_bidi(UInt64)` | Максимальна кількість одночасних двонаправлених потоків, ініційованих вузлом. |
| `.with_max_idle_timeout(Duration)` | Тайм-аут простою з'єднання (також обмежує завершення рукостискання). |
| `.with_datagrams(Bool)` | Оголошує підтримку ненадійних дейтаграм за RFC 9221. |
| `.with_early_data(Bool)` | Вмикає ранні дані 0-RTT там, де це підтримується. |

Активні кінцеві точки можна перевірити через `conn.local_addr()`,
`conn.peer_addr()` і `conn.is_established()`.

## Однонаправлені потоки та завершення потоку {#unidirectional-streams-and-stream-termination}

Використовуйте `conn.open_uni_stream().await?` для повідомлень керування або
телеметрії у стилі «відправив і забув», коли відповідь у тому самому потоці
не очікується. Кожен `QuicStream` надає `stream_id()`, `direction()`
(`StreamDirection.Bidirectional` або `StreamDirection.Unidirectional`),
`write(&[Byte])`, `write_all(&[Byte])`, `read(&mut [Byte])`, `finish()`,
`reset(code)` (`RESET_STREAM`, переривання сторони надсилання) та
`stop_sending(code)` (`STOP_SENDING`, переривання сторони приймання):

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

## Події з'єднання та ненадійні дейтаграми (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

Увімкніть дейтаграми в `QuicConfig` за допомогою `.with_datagrams(true)` та
надсилайте корисні навантаження через `conn.send_datagram(bytes).await?`.
Отримуйте ініційовані вузлом потоки, вхідні дейтаграми та сповіщення про
життєвий цикл, опитуючи `conn.next_event().await?`:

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

## Обробка помилок {#error-handling}

`core.net.quic.QuicError` розрізняє збої встановлення з'єднання, транспортні
помилки RFC 9000 §20 (`TransportErrorCode`), коди закриття та скидання
прикладного рівня (`ApplicationErrorCode`) і тайм-аути:

| Варіант `QuicError` | Значення |
| --- | --- |
| `ConnectionRefused(Text)` | Вузол або локальна таблиця сесій відхилили з'єднання. |
| `HandshakeFailed(Text)` | Рукостискання TLS 1.3 або перевірка сертифіката завершилися невдало. |
| `TransportError { code, frame_type, reason }` | Транспортна помилка RFC 9000 §20.1 із `TransportErrorCode` і типом кадру, що її спричинив. |
| `ApplicationError { code, reason }` | Вузол закрив з'єднання з кодом `ApplicationErrorCode`. |
| `StreamReset { stream_id, code }` | Вузол скинув `stream_id` через `RESET_STREAM`. |
| `IdleTimeout` | Таймер рукостискання або простою сплив без прогресу з боку вузла. |
| `StatelessReset` | Від вузла отримано токен безстанового скидання (RFC 9000 §10.3). |
| `VersionMismatch` | Вузол не підтримує QUIC v1. |
| `InvalidTransportParameter(Text)` | Некоректний або позамежний транспортний параметр вузла. |
| `Closed` | Спроба операції на закритому з'єднанні або потоці. |

## Низькорівневі транспортні параметри та `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Коли потрібно безпосередньо кодувати або валідувати транспортні параметри QUIC
(RFC 9000 §18), використовуйте `core.net.quic.transport_params.{TransportParams, encode, decode}`
або `core.net.quic.api.QuicClientOptions`:

- `QuicClientOptions.default()` будує пропозицію TLS 1.3 і `TransportParams.client_defaults()` із порожнім сховищем довіри (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` завантажує системні кореневі сертифікати довіри, а `.with_alpn(protocols)` (`List<List<Byte>>`) налаштовує пропозиції ALPN у дротовому кодуванні.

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

Стандартне оголошення клієнта займає 53 байти: вікно приймання з'єднання 1 МіБ,
256 КіБ на потік, 100 двонаправлених і 100 однонаправлених потоків, тайм-аут
простою 30 секунд і ліміт активних ідентифікаторів з'єднання — два.

:::note{title="QuicConnection проти core.net.quic.api.QuicClient"}

Використовуйте `core.net.quic.QuicConnection.connect` (показаний вище) для живих
QUIC-з'єднань поверх UDP + TLS 1.3. Окремий фасад `core.net.quic.api.QuicClient`
розв'язує імена хостів через `core.net.dns.resolve_async` (повідомляючи про
`QuicClientError.Resolve` у разі помилки DNS) і повертає `QuicClientError.Handshake`,
оскільки його транспортний гачок не під'єднано до середовища виконання UDP;
виклики потоків, дейтаграм і закриття на `QuicClient` повертають
`QuicClientError.Closed`.

:::

## Спостережуваність {#observability}

Записуйте спостережувані лічильники та вимірювачі з'єднання у знімок `QuicStats`
і експортуйте текстовий формат Prometheus за допомогою `render_connection`:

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

Згенеровані семпли містять мітку з'єднання `conn="conn-1"`.

## Дивіться також {#see-also}

- [`core.net.quic`](/uk/docs/stdlib/net/quic/) — довідник модуля та матриця контрактів.
- [Пакети](/uk/docs/stdlib/net/quic/packets) — дротові формати QUIC.
- [Транспортні параметри](/uk/docs/stdlib/net/quic/transport-params) — каталог параметрів RFC 9000 §18.
- [Сервер QUIC](/uk/docs/cookbook/quic-server) — приймання з'єднань і потоків QUIC.
- [Клієнт HTTP/3](/uk/docs/cookbook/h3-client) — API запитів/відповідей HTTP/3 поверх `QuicConnection`.
