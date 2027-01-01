---
sidebar_position: 1
title: "core.net.quic — транспорт QUIC v1"
description: "Реалізація RFC 9000, RFC 9001 та RFC 9002 чистою мовою Verum із типізованими фазами з’єднання, UDP-помпами з підтримкою скасування та змінним керуванням перевантаженням."
status: partial
status_detail: "Модулі версіонування, ідентифікаторів з’єднання та помилок стабільні під інтерпретатором; парасольковий набір QUIC разом із ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} і connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} мають часткове покриття, тоді як connection_sm.aead залишається неперевіреним."
locale: "uk"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/uk/docs/stdlib/net/quic"
---

# `core.net.quic` — транспорт QUIC v1 {#core-net-quic-quic-v1-transport}

`core.net.quic` — це транспортний стек QUIC версії 1 чистою мовою Verum (**Кільце 5 — `domain`** у `core/rings.toml`), побудований без зовнішніх залежностей від бібліотек QUIC мовою C. Він поєднує високорівневий асинхронний фасад часу виконання (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) із модульним sans-I/O рушієм протоколу (`packet`, `frame`, `crypto`, `recovery`, `stream_sm`, `connection_sm`, `transport`).

## Вибір рівня QUIC {#choosing-a-quic-layer}

| Потреба | Модулі | Основні типи та точки входу |
| --- | --- | --- |
| Високорівневі асинхронні клієнтські/серверні QUIC-з’єднання та потоки | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Sans-I/O розбір пакетів, кодек фреймів із 24 варіантів і параметри транспорту | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Типізований скінченний автомат з’єднання, збирання потоків і UDP-помпа | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Виявлення втрат, оцінка RTT, формування темпу та керування перевантаженням | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Захист пакетів і заголовків, оновлення ключів, Retry і токени адрес | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Перевірка шляху, DPLPMTUD, QUIC-LB CID і багатошляхове планування | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Швидкий старт {#quick-start}

Перевіряйте константи узгодження версій QUIC і створюйте дротово-безпечний `ConnectionId` без відкриття UDP-сокета:

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## Відповідність специфікаціям {#specification-alignment}

| Специфікація | Назва | Охоплення |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Формування пакетів, потоки, керування потоком, перевірка шляху, ротація CID, тайм-аут простою |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Захист пакетів Initial / Handshake / 1-RTT, захист заголовків, оновлення ключів |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Облік пакетів, що вимагають ACK, оцінювач RTT, PTO, NewReno, формувач темпу (pacer) |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | Фрейми `DATAGRAM` (`0x30`/`0x31`) та `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | Контролер перевантаження `Cubic` |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | Скінченний автомат DPLPMTUD `PmtuTracker` |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Константи версій і GREASE (плюс RFC 9369 `VERSION_2`, RFC 8701) | Константи `version` і обробка GREASE |

## Мапа модулів {#module-map}

| Напрямок | Модуль | Основні типи та функції |
| --- | --- | --- |
| Дескриптори часу виконання | `core.net.quic` і `core.net.quic.{connection, stream}` | `QuicConfig` (корінь), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Помилки | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Версіонування | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| Ідентифікатори з’єднань | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| Пул CID | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| CID балансувальника навантаження | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (маршрутизація QUIC-LB) |
| Пакетний рівень | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Кодек фреймів | `core.net.quic.frame` | `QuicFrame` (24 варіанти), `decode_frame`, `encode_frame`, `decode_all_frames` |
| Діапазони ACK | `core.net.quic.ack_ranges` | `AckRanges` (неперетинні, строго спадні, інтервал ≥ 2) |
| Параметри транспорту | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Криптографія | `core.net.quic.crypto` і `core.net.quic.connection_sm.{keys, aead}` | Секрети/ключі Initial, захист заголовків, тег Retry (`crypto`); виведення ключів Handshake/1-RTT та AEAD `QuicSpaceKeys` (`connection_sm.{keys, aead}`) |
| Перевірка шляху | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, захист від підсилення |
| Виявлення MTU шляху | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Багатошляхове планування | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Скінченний автомат потоку | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Скінченний автомат з’єднання | `core.net.quic.connection_sm` | Типізовані фази (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Безстановий скид | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Втрати та відновлення | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Керування перевантаженням | `core.net.quic.recovery.cc` | Протокол `CongestionCtrl` + реекспортовані `NewReno`, `Cubic`, `Bbr` (`cc.{new_reno, cubic, bbr}`) |
| Оновлення ключів (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Формувач темпу (RFC 9002 §7.7) | `core.net.quic.pacer` | Маркерний кошик `Pacer`, `PacerDecision` |
| Таймер простою (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Токени адрес (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Транспорт / UDP-помпа | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Високорівневий фасад | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Спостережуваність | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` повертає `Maybe<PathId>`, обираючи придатний шлях із найменшим відношенням попередніх виборів до ваги (нічиї розв’язуються за порядком шляхів). Виведені з обігу шляхи та шляхи з нульовою вагою пропускаються; порожній набір придатних шляхів повертає `Maybe.None`.

## Архітектура {#architecture}

Кожне з’єднання керує складанням і формуванням темпу TX-пакетів, розшифруванням і диспетчеризацією RX-пакетів та таймерами виявлення втрат / PTO усередині єдиного `loop` + `select` у `ConnectionPump.run` із підтримкою скасування (що мультиплексує скасування, `sleep_until` і `UdpRecvFuture`) замість відокремлених задач:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ loss-detection timer │<─── зворотні виклики PTO / OnAck│
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    записи прог. ─> ┌─────────────────┐  pacing   ┌───────────────┐          │
│                    │  TX: помпа      │─────────> │ UdpTransport  │          │
│                    │  - coalesce     │           │ .send(dgram)  │          │
│                    │  - header prot. │           └───────────────┘          │
│                    │  - AEAD seal    │                                      │
│                    │  - build_packet │           ┌───────────────┐          │
│                    └─────────────────┘           │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│    читання прог. <─│  RX: помпа      │<─── дейтаграма ───┘                  │
│                    │  - header open  │                                      │
│                    │  - AEAD open    │                                      │
│                    │  - frame decode │                                      │
│                    │  - SM dispatch  │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│        Скінченний автомат (типізов.) ──> FC потоку ──> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Три архітектурні зобов’язання формують кожен шар:

1. **Перевірені інваріанти протоколу** — конструктори та переходи станів забезпечують неперетинність діапазонів ACK (`AckRanges`), обмеження проти підсилення (`sent <= 3 * received` до перевірки шляху), ліміти активних CID (`CidPool`), мінімальне вікно перевантаження NewReno (`2 * MAX_DATAGRAM_SIZE`) та межі транспортних параметрів RFC 9000 §18.2.
2. **Типізовані фазові переходи** — `QuicConnectionSm<S>` просувається крізь `Initial`, `Handshake`, `OneRtt`, `Closing` і `Draining`, поглинаючи попередній стан, щоб фрейми 1-RTT не могли бути випромінені до завершення рукостискання.
3. **Скасування в єдиному циклі** — `ConnectionPump.run` кооперативно керує TX, RX і таймерами відновлення в одному циклі `select`, захищеному `CancellationToken`, завдяки чому завершення роботи чисто зупиняє всі три процеси разом.

### Повторне збирання потоків і ротація CID {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` повертає неперервний префікс, починаючи з наступного непрочитаного байта, разом із прапорцем, що вказує, чи досяг потік свого кінцевого розміру. Прогалини залишають пізніші фрагменти в буфері, а перекривні чи повторені фрагменти доставляють кожен байт рівно один раз.
- `CidPool.on_new_connection_id(...)` перевіряє ліміт активних CID після врахування запропонованих вилучень, повертаючи послідовності до вилучення при прийнятті та залишаючи активні ідентифікатори й пороги вилучення незмінними при відхиленні.

## Інваріанти протоколу {#protocol-invariants}

Ключові інваріанти RFC 9000 / 9001 / 9002, що забезпечуються в усьому дереві модулів:

| Інваріант | Де забезпечується |
| --- | --- |
| `VERSION_1`, `VERSION_2` і `VERSION_NEGOTIATION` взаємно різні; версії GREASE відповідають `0x?A?A?A?A` | `core.net.quic.version` |
| Довжина `ConnectionId` строго в межах `0..=20` байтів | `core.net.quic.connection_id` |
| `AckRanges` лишається неперетинним, строго спадним, з інтервалом ≥ 2 | `core.net.quic.ack_ranges` |
| Виділення номерів пакетів у межах простору строго монотонне (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| Вікно перевантаження NewReno тримається не нижче `2 * MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| Кількість активних CID вузла ніколи не перевищує `active_connection_id_limit` | `core.net.quic.cid_pool` |
| Вивід сервера до валідації задовольняє захист від підсилення (`sent <= 3 * received`) | `core.net.quic.path` |
| Транспортні параметри задовольняють усі межі RFC 9000 §18.2 (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| Дедлайн тайм-ауту простою просувається монотонно згідно з RFC 9000 §10.1 | `core.net.quic.idle_timeout` |

## Високорівневий клієнтський/серверний API та транспорт UDP {#high-level-client-server-api-and-udp-transport}

Для прикладного коду `core.net.quic` експортує `QuicConfig`, `QuicConnection`, `QuicListener` і `QuicStream`:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api` додатково надає будівельники опцій кінцевих точок (`QuicClientOptions`, `QuicServerOptions`) та розділені половини потоку (`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)`, що зберігає ідентифікатор потоку). Будівельники опцій надають `transport_params()` (вікно з’єднання 1 MiB для клієнта, 10 MiB для сервера); зауважте, що `QuicClient.connect` і `QuicServer.bind` у `core.net.quic.api` наразі є непідключеними заглушками, які повертають `Result.Err(...)` (використовуйте `core.net.quic.{QuicConnection, QuicListener}` або `connection_sm` + `RealUdpTransport` / `ServerListener`).

На транспортному рівні:

- `RealUdpTransport.bind` прив’язує адресу UDP (`local_addr()` повертає призначений ефемерний порт при прив’язці до порту `0`), видає повні дейтаграми (`bytes()`, `peer_address()`, `ecn()`), відхиляє дейтаграми, що перевищують `max_datagram_size()`, із помилкою `TransportError.TooLarge`, і звільняє порт при `close()`. `core.net.quic.transport.batch_io` визначає інтерфейс пакетного UDP (`RealBatchUdp`, `BatchCapabilities`), хоча прив’язки до ядерних викликів `recvmmsg`/`sendmmsg` у Linux наразі не підключені й повертаються до однодейтаграмного введення-виведення.
- `ServerListener.bind` мультиплексує один сокет UDP між вхідними з’єднаннями через `receive_one().await` та `accept().await`, маршрутизуючи повторно передані клієнтські пакети Initial, адресовані або вихідному DCID, або обраному сервером SCID.
- `SimNetwork` надає детерміновану мережу дейтаграм у пам’яті з налаштовуваними втратами пакетів для симуляційних тестів (`with_reorder_rate_bp` зберігається у `SimNetwork`, тоді як симуляція перевпорядкування та затримки ще не застосовується в `SimUdpTransport`).

:::note{title="Примітка інтерпретатора щодо динамічних облікових даних TLS"}
Звільнення останньої серверної сесії на `ServerListener` наразі може повідомляти про помилку знищення на упакованих облікових даних TLS уже після звільнення порту UDP.
:::

## Спуск до `connection_sm` {#dropping-down-to-connectionsm}

Використовуйте `core.net.quic.connection_sm` під час інтеграції QUIC із власним шаром дейтаграм або `SimNetwork`. `QuicConnectionSm<S>` просувається через поглинальні переходи (`promote_to_handshake`, `promote_to_app`, `close`, `recv_peer_close`). `core.net.quic.connection_sm.handshake_driver.HandshakeDriver` приймає фрагменти TLS через `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` (`CryptoChunk` міститься в `core.net.quic.connection_sm.dispatch`) і надає верифіковане завершення через `completion()`.

| Крок циклу подій | Точка входу |
| --- | --- |
| Розібрати вхідний пакет | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Вичерпати вихідні фрейми | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Перевірити завершення рукостискання | `HandshakeDriver.handshake_complete() -> Bool`, потім `promote_to_app` |
| Просунути таймери шляхів | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Керування перевантаженням {#congestion-control}

Усі три контролери реалізують `core.net.quic.recovery.cc.CongestionCtrl`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — еталонний алгоритм RFC 9002, типовий у `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — контролер кубічного зростання RFC 9438.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — скінченний автомат BBR (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`) із віконними фільтрами пропускної здатності та мінімального RTT.

## Спостережуваність {#observability}

Заповнюйте `QuicStats` через `set_counter` (накопичувальні підсумки) та `set_gauge` (миттєві показники, як-от згладжений RTT) за допомогою типізованих імен метрик із `core.net.quic.stats`. `EndpointStats.merge_connection` підсумовує лічильники між знімками (уникайте повторного злиття того самого накопичувального знімка) та зберігає останнє ненульове значення gauge.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Зразки кінцевої точки не мають мітки з’єднання; агреговані зразки з’єднань використовують `conn="aggregate"`.

## Поглиблені сторінки {#deep-dive-pages}

- [Фрейми (RFC 9000 §19)](/uk/docs/stdlib/net/quic/frames) — усі 24 варіанти `QuicFrame`, кодування varint, правила підтвердження ACK та зондування.
- [Пакети (RFC 9000 §17)](/uk/docs/stdlib/net/quic/packets) — довгий заголовок Initial / Handshake / 0-RTT / Retry, короткий заголовок 1-RTT, узгодження версій, об’єднання.
- [Криптографія (RFC 9001)](/uk/docs/stdlib/net/quic/crypto) — початкові секрети, запечатування/відкриття AEAD, захист заголовків, тег цілісності Retry, оновлення ключів.
- [Параметри транспорту (RFC 9000 §18)](/uk/docs/stdlib/net/quic/transport-params) — повний каталог параметрів, валідація меж, дротове розміщення.
- [Відновлення (RFC 9002)](/uk/docs/stdlib/net/quic/recovery) — виявлення втрат, оцінювач RTT, відступ PTO, NewReno / CUBIC / BBR, формування темпу, виявлення PMTU.

## Статус {#status}

| Підмодуль | Статус | Набір тестів відповідності |
| --- | --- | --- |
| `core.net.quic` (парасолька) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` і `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## Див. також {#see-also}

- [`core.net.h3` / `core.net.http3`](/uk/docs/stdlib/net/http3/) — HTTP/3 і QPACK поверх QUIC.
- [`core.net.tls13`](/uk/docs/stdlib/net/tls/) — рукостискання TLS 1.3 усередині фреймів `CRYPTO` у QUIC.
- [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) — фреймворк HTTP-серверів, що інтегрує кінцеві точки QUIC/HTTP/3.
