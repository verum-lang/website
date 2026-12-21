---
sidebar_position: 1
title: "core.net.quic — транспорт QUIC v1"
description: "Реализация RFC 9000 / 9001 / 9002 на чистом Verum с инвариантами на основе типов-уточнений и архитектурой конвейера со структурированной конкурентностью."
locale: "ru"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/ru/docs/stdlib/net/quic"
---

# `core.net.quic` — транспорт QUIC v1 {#core-net-quic-quic-v1-transport}

Реализация протокола QUIC версии 1 на чистом Verum, охватывающая спецификации
транспорта, криптографии и восстановления:

| Спецификация | Название | Область охвата |
|------|-------|-------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Формирование пакетов, потоки, управление потоком данных, валидация пути, ротация CID |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Защита пакетов Initial / Handshake / 1-RTT, обновление ключей |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Учёт пакетов, требующих ACK, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Используется модулем `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | Константы `version.vr` и обработка GREASE |

Стек полностью автономен: никаких зависимостей от C и никаких обходных лазеек
через интринсики. `core.net.quic.transport` абстрагирует UDP-сокет, а
`core.net.quic.connection_sm` управляет конечным автоматом каждого соединения
через акторы с областью жизни `nursery`, благодаря чему потоки TX, RX и таймер
обнаружения потерь не могут пережить само соединение (правило структурированной
конкурентности Verum, спецификация §4.4).

## Карта модулей {#module-map}

Модуль структурирован по границам разделов RFC. У каждого модуля есть
собственный [бюджет инвариантов](#refinement-contracts): везде, где система типов
способна выразить свойство безопасности, она делает это через типы-уточнения —
соответствующие столбцы указывают на скомпилированные обязательства верификации
для `verum verify`.

| Область | Модуль | Ключевые типы |
|---------|--------|-----------|
| Версионирование | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| Идентификаторы соединения | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| Пул CID | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, механика NEW/RETIRE |
| Уровень пакетов | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Кодек фреймов | `core.net.quic.frame` | `Frame` (27 вариантов), `decode_frame`, `encode_frame` |
| Диапазоны ACK | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — непересекающиеся, убывающие |
| Параметры транспорта | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Криптография | `core.net.quic.crypto` | AEAD для Initial/Handshake/1-RTT, защита заголовка, тег целостности Retry |
| Валидация пути | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, защита от усиления |
| Планирование путей | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Конечный автомат потока | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Конечный автомат соединения | `core.net.quic.connection_sm` | Типизированные фазы (`Initial → Handshake → OneRtt → Closing`) |
| Сброс без состояния | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Потери и восстановление | `core.net.quic.recovery` | `LossDetector`, выборки RTT, планирование PTO |
| Управление перегрузкой | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | Протокол `CongestionCtrl` + три конкретных алгоритма |
| Обновление ключей (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, ограничения конфиденциальности и целостности |
| Пейсер (RFC 9002 §7.7) | `core.net.quic.pacer` | Ведро токенов `Pacer`, `PacerDecision` |
| Таймер простоя (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Токены адреса (§8.1.3) | `core.net.quic.address_token` | Непрозрачный `Token`, запечатанный AES-GCM |
| Транспорт / UDP-конвейер | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| Высокоуровневый фасад | `core.net.quic.api` | `QuicClient`, `QuicServer`, пользовательские построители |
| Наблюдаемость | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Счётчики, формат экспозиции |

`WeightedScheduler.next_path(&paths)` возвращает `Maybe<PathId>`. Метод выбирает
подходящий путь с наименьшим отношением предыдущих выборов к весу. При
равенстве соблюдается порядок путей. Разделяемый планировщик учитывает каждый
выбор до того, как следующий вызов выберет путь. Выведенные из эксплуатации
пути и пути с нулевым весом пропускаются. Пустой набор подходящих путей
возвращает `Maybe.None`.

## Архитектура {#architecture}

В рамках одного соединения QUIC параллельно решает три задачи. Конвейер на
чистом Verum моделирует их как кооперативные акторы внутри единой области
`nursery` — ничто другое не может легально пережить соединение, благодаря чему
проходит доказательство структурированной конкурентности.

```text
┌──────────────────────── QuicConnection<Established> ─────────────────────────┐
│                                                                              │
│                   ┌────────────────────────┐                                 │
│                   │ таймер обнаруж. потерь │◀─── обратные вызовы PTO / OnAck │
│                   └───────────┬────────────┘                                 │
│                               │                                              │
│                               ▼                                              │
│    запись     ──▶ ┌─────────────────┐   пейсинг   ┌───────────────┐          │
│    приложения     │  TX: конвейер   │────────────▶│ UdpTransport  │          │
│                   │  ┌─ объединение │             │ .send(dgram)  │          │
│                   │  ├─ защита заг. │             └───────────────┘          │
│                   │  ├─ AEAD-запеч. │                                        │
│                   │  └─ build_packet│             ┌───────────────┐          │
│                   └─────────────────┘             │ UdpTransport  │          │
│                                                   │ .recv()       │          │
│                                                   └───────┬───────┘          │
│                                                           │                  │
│                   ┌─────────────────┐                     │                  │
│    чтение     ◀───│  RX: конвейер   │◀─── дейтаграмма ────┘                  │
│    приложения     │  ┌─ снятие заг. │                                        │
│                   │  ├─ AEAD-откр.  │                                        │
│                   │  ├─ декод. фр.  │                                        │
│                   │  └─ диспетч. SM │                                        │
│                   └────────┬────────┘                                        │
│                            │                                                 │
│                            ▼                                                 │
│ Конечный автомат (типиз.) ──▶ упр. потоком ──▶ {MAX_DATA, MAX_STREAM_DATA}   │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

Каждый уровень опирается на три проектных решения:

1. **Инварианты с типами-уточнениями** везде, где они поддаются машинной проверке
   (§4.6 диапазоны ACK, §8.1.3 защита от усиления, §5.1.1 предел активных CID,
   RFC 9002 §7.2 нижняя граница cwnd). Нарушения отсекаются на этапе
   конструктора, а не у партнёра по сети.
2. **Типизированные переходы фаз** (`Initial → Handshake → OneRtt → Closing`),
   закодированные как параметр типа конечного автомата соединения — компилятор
   запрещает отправку фреймов 1-RTT до завершения рукопожатия.
3. **Отсутствие разделяемого изменяемого состояния за пределами одной области
   `nursery`**. Очередь TX, диспетчер RX и таймер обнаружения потерь являются
   соседними задачами в области жизни соединения; отмена соединения атомарно
   отменяет все три задачи.

### Приём потоков и ротация идентификаторов соединения {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` возвращает непрерывный префикс, начинающийся со следующего
непрочитанного байта, и флаг, указывающий, достигнут ли конечный размер. При
наличии пробела более поздние байты остаются в буфере. Перекрывающиеся и
повторяющиеся фрагменты доставляют каждый байт ровно один раз, в том числе когда
новый фрагмент соединяет два буферизованных участка.

`CidPool.on_new_connection_id(...)` проверяет лимит активных идентификаторов с
учётом предложенных отзывов. Успешный приём возвращает последовательности для
отзыва. Отклонённый приём сохраняет текущие активные идентификаторы и отметку
отзыва.

## Контракты на основе типов-уточнений {#refinement-contracts}

Десять инвариантов (V1–V10) обеспечивают гарантии корректности протокола QUIC —
взаимное исключение версий, ограничение длины идентификатора соединения,
монотонность диапазонов ACK, монотонность номеров пакетов, минимальное окно
NewReno, лимит активных CID, коэффициент защиты от усиления, корректность
адреса партнёра и границ параметров транспорта, а также проверку цепочки X.509.
Каждый из них выражен в типах и доказывается через `verum verify`:

| # | Инвариант | Модуль | Файл теоремы |
|---|-----------|--------|--------------|
| V1 | Константы версий взаимно исключают друг друга | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` непересекающиеся, строго убывающие, промежуток ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (монотонность PN) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` до валидации пути | `path` | `v7_anti_amp_theorem.vr` |
| V8 | Параметр транспорта `peer_addr` корректен (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Границы параметров транспорта (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Монотонность таймера простоя | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Запустите `verum audit --framework-axioms` для проекта, транзитивно импортирующего
`core.net.quic`, чтобы увидеть полную границу доверия этих доказательств; в этом
аудите отображаются внешние ссылки каждой теоремы (номера RFC и использованные
решатели теорем).

## Использование высокоуровневого фасада {#using-the-high-level-facade}

`core.net.quic.api` экспортирует построители параметров конечной точки и типы
дескрипторов потоков `QuicApiStream`, `QuicSendStream` и `QuicRecvStream`.
`QuicApiStream.into_halves()` сохраняет идентификатор потока в обеих половинах.

Оба построителя параметров предоставляют `transport_params()` — представление
только для чтения тех ограничений приёма, которые объявляет локальная конечная
точка. Клиент объявляет окно соединения 1 МиБ, а сервер — 10 МиБ.
Аутентифицированные параметры партнёра задают начальный кредит отправителя.

Клиентский фасад возвращает `QuicClientError.Handshake` после успешного
разрешения имени. Серверный фасад возвращает `QuicServerError.Bind`. Подробнее о
кодировании локального объявления см.
[Параметры транспорта QUIC](/ru/docs/stdlib/net/quic/transport-params).

На уровне UDP `RealUdpTransport.bind` привязывает адрес сокета, а `local_addr()`
возвращает назначенный порт, в том числе когда вызывающая сторона запросила
нулевой порт. Каждый успешный вызов `recv()` возвращает одну полную дейтаграмму.
Используйте у результата методы `bytes()`, `peer_address()` и `ecn()`.
Дейтаграмма, превышающая `max_datagram_size()`, порождает
`TransportError.TooLarge`. Вызов `close()` потребляет конечную точку и
освобождает её порт.

`ServerListener.bind` разделяет одну привязанную конечную точку UDP между всеми
своими соединениями. Вызовите `receive_one().await` для обработки одной
дейтаграммы. Аутентифицированный пакет Initial клиента создаёт соединение при
наличии свободной ёмкости. Подтверждение ACK для него отправляется с
привязанного порта слушателя. Повторно переданные пакеты Initial от того же
партнёра могут быть адресованы либо его исходному идентификатору назначения,
либо идентификатору сервера, пока длится рукопожатие. `accept().await` ожидает,
пока TLS проверит сообщение Finished. Освобождение последней сессии может
сообщить об ошибке уничтожения упакованных учётных данных TLS после того, как
UDP-порт уже был освобождён.

## Переход на уровень конечного автомата соединения {#dropping-down-to-the-connection-sm}

Типизированный конечный автомат в `core.net.quic.connection_sm` служит
точкой входа, когда под QUIC работает нестандартный транспорт (например,
не-UDP уровень дейтаграмм или сетевая модель в памяти `SimNetwork`).
`QuicConnectionSm<S>` кодирует фазу рукопожатия в параметре типа — начиная с
`QuicConnectionSm<Initial>` и потребляя предыдущее состояние при переходе
через `promote_to_handshake` (`QuicConnectionSm<Handshake>`),
`promote_to_app` (`QuicConnectionSm<OneRtt>`), `close`
(`QuicConnectionSm<Closing>`) и `recv_peer_close`
(`QuicConnectionSm<Draining>`). Поскольку каждый переход возвращает
отдельный тип, компилятор статически контролирует продвижение рукопожатия
вместо проверки изменяемого булева флага в цикле.

Цикл событий, заимствующий `HandshakeDriver`, передаёт полученные байты TLS
с помощью `driver.receive_crypto_chunk(chunk)`, конструируя каждый фрагмент
через `CryptoChunk.new(space, offset, bytes)` из
`core.net.quic.connection_sm.dispatch`. Каждое пространство номеров пакетов
ведёт независимые байтовые смещения; драйвер буферизует неполные сообщения
TLS, ожидает сообщение `Finished` от партнёра в пространстве `Handshake` и
предоставляет проверенный результат через `driver.completion()`, пока
драйвер остаётся живым.

| Шаг цикла событий | Точка входа |
|---|---|
| Разобрать входящий пакет | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Забрать исходящие фреймы | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Проверить завершение рукопожатия | `HandshakeDriver.handshake_complete() -> Bool`, затем `promote_to_app` |
| Продвинуть таймеры пути | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` предоставляет детерминированный инъектор потерь пакетов в памяти
для модульного тестирования конечного автомата при произвольных сценариях потерь
(`vcs/specs/L2-standard/net/quic/` — для каждого пункта соответствия RFC есть
сценарий на базе SimNetwork).

## Управление перегрузкой {#congestion-control}

Три алгоритма поставляются за единым протоколом `CongestionCtrl`:

```verum
type CongestionCtrl is protocol {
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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — эталонный контроллер из
  RFC 9002. Выбор по умолчанию для тестирования соответствия. Инвариант V5
  (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) проверяется машинно при каждом обновлении окна.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — реализация RFC 9438,
  соответствующая алгоритму в BSD и Linux. Функция кубического роста окна
  уточнена так, чтобы касательная вычислялась исключительно в арифметике с
  фиксированной точкой.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — фазы BBRv1 (Startup, Drain,
  ProbeBw, ProbeRtt) с фильтрами пропускной способности и минимального RTT.

Чтобы сменить контроллер, сконструируйте конечный автомат соединения с другой
реализацией `CongestionCtrl` — автомат параметризован по этому протоколу.

## Наблюдаемость {#observability}

Приложения заполняют `QuicStats` собираемыми измерениями. Используйте
`set_counter` для накопительных итогов и `set_gauge` для мгновенных выборок,
таких как сглаженный RTT. Обе операции принимают типизированное имя метрики из
`core.net.quic.stats`. Новый снимок начинается с нуля.

`EndpointStats.merge_connection` суммирует счётчики переданных ему снимков. Для
каждого датчика (gauge) сохраняется самое свежее ненулевое значение. Поэтому
повторное слияние одного и того же накопительного снимка удвоит его итоги.
Счётчики конечной точки и датчик активных соединений учитываются отдельно.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Выборки конечной точки не имеют метки соединения. Агрегированные выборки
соединений используют `conn="aggregate"`.

## Инфраструктура тестирования {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — детерминированная замена UDP в памяти
  с настраиваемой вероятностью потерь, окном переупорядочивания и
  распределением задержек.
- Контрольные тесты (KAT) RFC 9001 §A.1–§A.5 (начальные секреты, тег
  целостности Retry, маски защиты заголовка для AES-128 и ChaCha20) находятся в
  `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- Прямой и обратный проход кодирования целых чисел переменной длины из RFC 9000
  §A.1 — см. `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## См. также {#see-also}

- [`core.net.h3`](/ru/docs/stdlib/net/http3/) — поверх этого уровня работают
  HTTP/3 + QPACK.
- [`core.net.tls13`](/ru/docs/stdlib/net/tls/) — драйвер рукопожатия TLS 1.3,
  который `connection_sm` использует через канал фреймов CRYPTO.
- [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) — пулы соединений,
  проверки работоспособности и предохранители (circuit breakers), работающие
  поверх этого уровня (независимо от транспорта).

## Подробные разделы {#deep-dive-pages}

Карта выше даёт общий обзор интерфейса; специализированные страницы ниже подробно
рассматривают каждую подсистему с побайтовым сетевым форматом, контрактами на
основе типов-уточнений и ссылками на файлы KAT:

- [Фреймы (RFC 9000 §19)](/ru/docs/stdlib/net/quic/frames) — все 20 типов
  фреймов + DATAGRAM, классы размеров varint, классификация «требует ACK» против
  «зондирующий».
- [Пакеты (RFC 9000 §17)](/ru/docs/stdlib/net/quic/packets) — пакеты с длинным
  заголовком Initial / Handshake / 0-RTT / Retry, короткий заголовок 1-RTT,
  Version Negotiation.
- [Криптография (RFC 9001)](/ru/docs/stdlib/net/quic/crypto) — начальные
  секреты, защита заголовка (AES-ECB + ChaCha20), тег целостности Retry.
- [Параметры транспорта (RFC 9000 §18)](/ru/docs/stdlib/net/quic/transport-params) —
  19 сетевых параметров, теорема об ограничениях V9, правила кодирования и
  декодирования.
- [Восстановление (RFC 9002)](/ru/docs/stdlib/net/quic/recovery) — обнаружение
  потерь, оценка RTT, экспоненциальная отсрочка PTO, NewReno / CUBIC / BBR.

## Статус {#status}

Все модули, перечисленные на карте, имеют реализации на чистом Verum, тогда
как покрытие соответствия различается по подмодулям (`stable`, `partial`,
`regression-only` или `unverified` в реестре соответствия). Строка со
статусом `unverified` не содержит зафиксированного результата соответствия и
не является ни успешным прохождением, ни сбоем. Проверьте строки модулей
напрямую в `core-tests/INVENTORY.md`:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

Файлы теорем уточнений для обязательств V1–V10 распределены по трём
каталогам соответствия в `vcs/specs/L2-standard/`:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork` обеспечивает детерминированное воспроизведение для
интеграционных тестов, а `core.net.quic.transport.batch_io` предоставляет
`recvmmsg` и `sendmmsg` на Linux. CUBIC и BBR соответствуют RFC 9438 и
draft-ietf-ccwg-bbr.
