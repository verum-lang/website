---
sidebar_position: 1
title: "core.net.quic — транспорт QUIC v1"
description: "Реализация RFC 9000, RFC 9001 и RFC 9002 на чистом Verum с типизированными фазами соединения, UDP-насосами с поддержкой отмены и подключаемым управлением перегрузками."
status: partial
status_detail: "Модули версий, идентификаторов соединений и ошибок стабильны в интерпретаторе; зонтичный набор QUIC, а также ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} и connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} имеют частичное покрытие, тогда как connection_sm.aead остаётся непроверенным."
locale: "ru"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/ru/docs/stdlib/net/quic"
---

# `core.net.quic` — транспорт QUIC v1 {#core-net-quic-quic-v1-transport}

`core.net.quic` — это транспортный стек QUIC версии 1 на чистом Verum
(**Кольцо 5 — `domain`** в `core/rings.toml`), построенный без внешних
зависимостей от библиотек QUIC на C. Он объединяет высокоуровневый
асинхронный фасад среды выполнения (`QuicConnection`, `QuicListener`,
`QuicStream`, `QuicConfig`) с модульным протокольным движком без собственного
ввода-вывода (`packet`, `frame`, `crypto`, `recovery`, `stream_sm`,
`connection_sm`, `transport`).

## Выбор уровня QUIC {#choosing-a-quic-layer}

| Задача | Модули | Основные типы и точки входа |
| --- | --- | --- |
| Высокоуровневые асинхронные клиентские/серверные QUIC-соединения и потоки | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Sans-I/O разбор пакетов, кодек фреймов из 24 вариантов и транспортные параметры | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Типизированный конечный автомат соединения, сборка потоков и UDP-насос | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Обнаружение потерь, оценка RTT, регуляция скорости и управление перегрузками | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Защита пакетов и заголовков, обновление ключей, Retry и адресные токены | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Валидация пути, DPLPMTUD, QUIC-LB CID и многопутевое планирование | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Быстрый старт {#quick-start}

Проверьте константы согласования версий QUIC и сконструируйте сетевой `ConnectionId` без открытия UDP-сокета:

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

## Соответствие спецификациям {#specification-alignment}

| Спецификация | Название | Область охвата |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Формирование пакетов, потоки, управление потоком данных, валидация пути, ротация CID, таймаут простоя |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Защита пакетов Initial / Handshake / 1-RTT, защита заголовков, обновление ключей |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Учёт пакетов, вызывающих ACK, оценка RTT, PTO, NewReno, регулятор скорости (pacer) |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | Фреймы `DATAGRAM` (`0x30`/`0x31`) и `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | Контроллер перегрузок `Cubic` |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | Конечный автомат DPLPMTUD `PmtuTracker` |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Константы версий и GREASE (а также RFC 9369 `VERSION_2`, RFC 8701) | Константы `version` и обработка GREASE |

## Карта модулей {#module-map}

| Направление | Модуль | Ключевые типы и функции |
| --- | --- | --- |
| Дескрипторы среды выполнения | `core.net.quic` и `core.net.quic.{connection, stream}` | `QuicConfig` (корень), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Ошибки | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Версионирование | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| Идентификаторы соединений | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| Пул CID | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| CID для балансировщиков нагрузки | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (маршрутизация QUIC-LB) |
| Пакетный уровень | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Кодек фреймов | `core.net.quic.frame` | `QuicFrame` (24 варианта), `decode_frame`, `encode_frame`, `decode_all_frames` |
| Диапазоны ACK | `core.net.quic.ack_ranges` | `AckRanges` (непересекающиеся, строго убывающие, зазор ≥ 2) |
| Транспортные параметры | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Криптография | `core.net.quic.crypto` и `core.net.quic.connection_sm.{keys, aead}` | Секреты/ключи Initial, защита заголовков, тег Retry (`crypto`); вывод ключей Handshake/1-RTT и AEAD `QuicSpaceKeys` (`connection_sm.{keys, aead}`) |
| Валидация пути | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, защита от усиления (anti-amplification) |
| Обнаружение Path MTU | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Многопутевое планирование | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Конечный автомат потока | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Конечный автомат соединения | `core.net.quic.connection_sm` | Типизированные фазы (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Безгосударственный сброс | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Потери и восстановление | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Управление перегрузками | `core.net.quic.recovery.cc` | Протокол `CongestionCtrl` + реэкспортированные `NewReno`, `Cubic`, `Bbr` (`cc.{new_reno, cubic, bbr}`) |
| Обновление ключей (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Регулятор скорости (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` на базе ведра токенов, `PacerDecision` |
| Таймер простоя (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Адресные токены (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Транспорт / UDP-насос | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Высокоуровневый фасад | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Наблюдаемость | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` возвращает `Maybe<PathId>`, выбирая
подходящий путь с наименьшим отношением числа предыдущих выборов к весу
(при равенстве сохраняется порядок путей). Выведенные из эксплуатации пути и
пути с нулевым весом пропускаются; при пустом множестве подходящих путей
возвращается `Maybe.None`.

## Архитектура {#architecture}

Каждое соединение управляет сборкой и регуляцией скорости исходящих пакетов TX,
расшифровкой входящих пакетов RX и диспетчеризацией фреймов, а также таймерами
обнаружения потерь / PTO внутри единого цикла `loop` + `select` в
`ConnectionPump.run` с поддержкой отмены (мультиплексирующего отмену,
`sleep_until` и `UdpRecvFuture`) вместо отдельных фоновых задач:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ таймер потерь       │<─── колбэки PTO / OnAck          │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│   запись прил. ─> ┌─────────────────┐   pacing   ┌───────────────┐          │
│                   │  TX: насос      │──────────> │ UdpTransport  │          │
│                   │  - coalesce     │            │ .send(dgram)  │          │
│                   │  - header prot. │            └───────────────┘          │
│                   │  - AEAD seal    │                                       │
│                   │  - build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│   чтение прил. <─ ┌─────────────────┐           └───────┬───────┘          │
│                   │  RX: насос      │<─── дейтаграмма ──┘                  │
│                   │  - header open  │                                      │
│                   │  - AEAD open    │                                      │
│                   │  - frame decode │                                      │
│                   │  - SM dispatch  │                                      │
│                   └────────┬────────┘                                      │
│                            v                                                │
│     Конечный автомат (типиз.) ─> FC потока ─> {MAX_DATA, MAX_STREAM_DATA}  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Каждый уровень определяется тремя проектными обязательствами:

1. **Проверяемые инварианты протокола** — конструкторы и переходы состояний
   принудительно обеспечивают непересекаемость диапазонов ACK (`AckRanges`),
   ограничения защиты от усиления (`sent <= 3 * received` до валидации пути),
   пределы активных CID (`CidPool`), минимальное окно перегрузки NewReno
   (`2 * MAX_DATAGRAM_SIZE`) и границы транспортных параметров по RFC 9000 §18.2.
2. **Типизированные переходы фаз** — `QuicConnectionSm<S>` переходит через
   `Initial`, `Handshake`, `OneRtt`, `Closing` и `Draining`, поглощая
   предыдущее состояние, поэтому фреймы 1-RTT невозможно отправить до завершения
   рукопожатия.
3. **Отмена в едином цикле** — `ConnectionPump.run` кооперативно управляет TX,
   RX и таймерами восстановления в одном цикле `select`, защищённом токеном
   `CancellationToken`, поэтому завершение работы корректно останавливает все
   три составляющие одновременно.

### Повторная сборка потоков и ротация CID {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` возвращает непрерывный префикс, начиная со следующего
  непрочитанного байта, вместе с флагом, указывающим, достиг ли поток своего
  конечного размера. Пропуски оставляют более поздние фрагменты
  буферизованными, а перекрывающиеся или повторные фрагменты доставляют каждый
  байт ровно один раз.
- `CidPool.on_new_connection_id(...)` проверяет предел активных CID после
  учёта предложенных выводов из эксплуатации, возвращая последовательности для
  вывода при допуске и оставляя активные ID и отметки вывода без изменений при
  отклонении.

## Инварианты протокола {#protocol-invariants}

Ключевые инварианты RFC 9000 / 9001 / 9002, поддерживаемые по всему дереву
модулей:

| Инвариант | Обеспечивается в |
| --- | --- |
| `VERSION_1`, `VERSION_2` и `VERSION_NEGOTIATION` попарно различны; версии GREASE соответствуют `0x?A?A?A?A` | `core.net.quic.version` |
| Длина `ConnectionId` строго в пределах `0..=20` байтов | `core.net.quic.connection_id` |
| `AckRanges` остаётся непересекающимся, строго убывающим с зазором ≥ 2 | `core.net.quic.ack_ranges` |
| Выделение номеров пакетов в каждом пространстве строго монотонно (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| Окно перегрузки NewReno остаётся не ниже `2 * MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| Число активных CID удалённой стороны никогда не превышает `active_connection_id_limit` | `core.net.quic.cid_pool` |
| Вывод сервера до валидации пути удовлетворяет правилу защиты от усиления (`sent <= 3 * received`) | `core.net.quic.path` |
| Транспортные параметры удовлетворяют всем ограничениям RFC 9000 §18.2 (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| Крайний срок таймаута простоя монотонно сдвигается вперёд по RFC 9000 §10.1 | `core.net.quic.idle_timeout` |

## Высокоуровневый клиент/серверный API и UDP-транспорт {#high-level-client-server-api-and-udp-transport}

Для прикладного кода `core.net.quic` экспортирует `QuicConfig`,
`QuicConnection`, `QuicListener` и `QuicStream`:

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

`core.net.quic.api` дополнительно предоставляет строители параметров конечных
точек (`QuicClientOptions`, `QuicServerOptions`) и разделённые половины потока
(`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)` с
сохранением идентификатора потока). Строители параметров открывают
`transport_params()` (клиентское окно соединения 1 МиБ, серверное окно
соединения 10 МиБ); обратите внимание, что `QuicClient.connect` и
`QuicServer.bind` в `core.net.quic.api` в настоящее время являются
неподключёнными заглушками, возвращающими `Result.Err(...)` (используйте
`core.net.quic.{QuicConnection, QuicListener}` или `connection_sm` +
`RealUdpTransport` / `ServerListener`).

На транспортном уровне:

- `RealUdpTransport.bind` привязывается к UDP-адресу (`local_addr()`
  возвращает выделенный эфемерный порт при привязке к порту `0`), выдаёт полные
  дейтаграммы (`bytes()`, `peer_address()`, `ecn()`), отклоняет дейтаграммы,
  превышающие `max_datagram_size()`, с ошибкой `TransportError.TooLarge` и
  освобождает порт при `close()`. Модуль `core.net.quic.transport.batch_io`
  определяет интерфейс пакетного UDP (`RealBatchUdp`, `BatchCapabilities`),
  хотя перехватчики ядра Linux `recvmmsg`/`sendmmsg` в настоящее время не
  подключены и используют одиночный ввод-вывод дейтаграмм.
- `ServerListener.bind` мультиплексирует один UDP-сокет между входящими
  соединениями через `receive_one().await` и `accept().await`, направляя
  повторно переданные клиентские пакеты Initial, адресованные как
  первоначальному DCID, так и выбранному сервером SCID.
- `SimNetwork` предоставляет детерминированную сеть дейтаграмм в памяти с
  настраиваемыми потерями пакетов для симуляционных тестов
  (`with_reorder_rate_bp` сохраняется в `SimNetwork`, однако симуляция
  переупорядочивания и задержек в `SimUdpTransport` пока не применяется).

:::note{title="Примечание интерпретатора для динамических учётных данных TLS"}
Освобождение последней серверной сессии на `ServerListener` в настоящее время
может сообщать об ошибке разрушения упакованных учётных данных TLS уже после
того, как UDP-порт был освобождён.
:::

## Переход на уровень `connection_sm` {#dropping-down-to-connectionsm}

Используйте `core.net.quic.connection_sm` при интеграции QUIC с
пользовательским слоем дейтаграмм или `SimNetwork`. `QuicConnectionSm<S>`
продвигается через поглощающие переходы (`promote_to_handshake`,
`promote_to_app`, `close`, `recv_peer_close`).
`core.net.quic.connection_sm.handshake_driver.HandshakeDriver` принимает
фрагменты TLS через `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))`
(`CryptoChunk` находится в `core.net.quic.connection_sm.dispatch`) и открывает
верифицированный результат завершения через `completion()`.

| Шаг цикла событий | Точка входа |
| --- | --- |
| Разбор входящего пакета | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Извлечение исходящих фреймов | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Проверка завершения рукопожатия | `HandshakeDriver.handshake_complete() -> Bool`, затем `promote_to_app` |
| Продвижение таймеров пути | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Управление перегрузками {#congestion-control}

Все три контроллера реализуют `core.net.quic.recovery.cc.CongestionCtrl`:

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

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — эталонный алгоритм RFC 9002, используемый по умолчанию в `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — контроллер кубического роста RFC 9438.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — конечный автомат BBR (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`) с оконными фильтрами пропускной способности и минимального RTT.

## Наблюдаемость {#observability}

Заполняйте `QuicStats` через `set_counter` (накопительные итоги) и `set_gauge`
(мгновенные показания, например сглаженный RTT), используя типизированные
имена метрик из `core.net.quic.stats`. `EndpointStats.merge_connection` суммирует
счётчики по снимкам (не объединяйте один и тот же накопительный снимок дважды)
и сохраняет последнее ненулевое значение измерителя (gauge).

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Выборки конечной точки не несут метки соединения; агрегированные выборки
соединений используют `conn="aggregate"`.

## Подробные руководства {#deep-dive-pages}

- [Фреймы (RFC 9000 §19)](/ru/docs/stdlib/net/quic/frames) — все 24 варианта `QuicFrame`, кодирование varint, правила ack-eliciting и зондирования.
- [Пакеты (RFC 9000 §17)](/ru/docs/stdlib/net/quic/packets) — длинные заголовки Initial / Handshake / 0-RTT / Retry, короткий заголовок 1-RTT, Version Negotiation, коалесцирование.
- [Криптография (RFC 9001)](/ru/docs/stdlib/net/quic/crypto) — секреты Initial, запечатывание/открытие AEAD, защита заголовков, тег целостности Retry, обновление ключей.
- [Транспортные параметры (RFC 9000 §18)](/ru/docs/stdlib/net/quic/transport-params) — полный каталог параметров, валидация границ, сетевое представление.
- [Восстановление (RFC 9002)](/ru/docs/stdlib/net/quic/recovery) — обнаружение потерь, оценка RTT, экспоненциальная отсрочка PTO, NewReno / CUBIC / BBR, регуляция скорости, обнаружение PMTU.

## Статус {#status}

| Подмодуль | Статус | Набор соответствия |
| --- | --- | --- |
| `core.net.quic` (зонтик) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` и `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## См. также {#see-also}

- [`core.net.h3` / `core.net.http3`](/ru/docs/stdlib/net/http3/) — HTTP/3 и QPACK поверх QUIC.
- [`core.net.tls13`](/ru/docs/stdlib/net/tls/) — рукопожатие TLS 1.3 внутри фреймов QUIC `CRYPTO`.
- [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) — фреймворк HTTP-сервера с интеграцией конечных точек QUIC/HTTP/3.
