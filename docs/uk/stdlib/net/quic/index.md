---
sidebar_position: 1
title: "core.net.quic — транспорт QUIC v1"
description: "Реалізація RFC 9000 / 9001 / 9002 суто на Verum з інваріантами у типах-уточненнях та архітектурою помпи зі структурованою конкурентністю."
locale: "uk"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/uk/docs/stdlib/net/quic"
---

# `core.net.quic` — транспорт QUIC v1 {#core-net-quic-quic-v1-transport}

Реалізація QUIC версії 1 суто на Verum, що охоплює транспортну,
криптографічну специфікації та специфікацію відновлення:

| Специфікація | Назва | Охоплення |
|------|-------|-------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Формування пакетів, потоки, керування потоком, перевірка маршруту, ротація CID |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Захист пакетів Initial / Handshake / 1-RTT, оновлення ключів |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Облік пакетів, що вимагають ACK, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Використовується модулем `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | Константи `version.vr` та обробка GREASE |

Стек є самодостатнім: жодних залежностей від C, жодних обхідних шляхів через
внутрішні інтринсики. `core.net.quic.transport` абстрагує сокет UDP, а
`core.net.quic.connection_sm` керує скінченним автоматом з'єднання через
акторів в області видимості `nursery`, щоб TX, RX і таймер виявлення втрат не
могли пережити з'єднання (правило структурованої конкурентності Verum,
спец. §4.4).

## Карта модулів {#module-map}

Модуль структуровано за межами розділів RFC. Кожен модуль має свій
[бюджет інваріантів](#refinement-contracts): там, де система типів може виразити
властивість безпеки, вона робить це через уточнення — ці стовпці є
скомпільованими покажчиками верифікації для `verum verify`.

| Відповідальність | Модуль | Ключові типи |
|---------|--------|-----------|
| Версіонування | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| Ідентифікатори з'єднання | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| Пул CID | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, обв'язка NEW/RETIRE |
| Рівень пакетів | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Кодек кадрів | `core.net.quic.frame` | `Frame` (27 варіантів), `decode_frame`, `encode_frame` |
| Діапазони ACK | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — неперетинні, спадні |
| Транспортні параметри | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Криптографія | `core.net.quic.crypto` | AEAD для Initial/Handshake/1-RTT, захист заголовка, тег цілісності Retry |
| Перевірка маршруту | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, захист від підсилення |
| Планування маршрутів | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Скінченний автомат потоку | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Скінченний автомат з'єднання | `core.net.quic.connection_sm` | Типізовані фази (`Initial → Handshake → OneRtt → Closing`) |
| Скидання без збереження стану | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Втрати та відновлення | `core.net.quic.recovery` | `LossDetector`, оцінка RTT, планування PTO |
| Керування перевантаженням | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | Протокол `CongestionCtrl` + три конкретні алгоритми |
| Оновлення ключів (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, межі конфіденційності/цілісності |
| Формувач темпу (RFC 9002 §7.7) | `core.net.quic.pacer` | Маркерний кошик `Pacer`, `PacerDecision` |
| Таймер простою (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Адресні токени (§8.1.3) | `core.net.quic.address_token` | Непрозорий `Token`, запечатаний AES-GCM |
| Транспорт / UDP-помпа | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| Високорівневий фасад | `core.net.quic.api` | `QuicClient`, `QuicServer`, користувацькі будівники |
| Спостережуваність | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Лічильники, формат експозиції |

`WeightedScheduler.next_path(&paths)` повертає `Maybe<PathId>`. Він обирає
придатний маршрут із найменшим відношенням попередніх виборів до ваги. За
рівності вибір іде за порядком маршрутів. Спільний планувальник враховує кожен
вибір перед тим, як наступний виклик обере маршрут. Виведені з експлуатації
маршрути та маршрути з нульовою вагою пропускаються. Порожній набір придатних
маршрутів повертає `Maybe.None`.

## Архітектура {#architecture}

Для кожного з'єднання QUIC виконує три конкурентні завдання. Помпа суто на
Verum моделює їх як кооперативні актори в межах єдиної області видимості
`nursery` — ніщо інше не може легально пережити з'єднання, завдяки чому
доведення структурованої конкурентності проходить успішно.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌──────────────────────┐                                 │
│                    │ таймер виявл. втрат  │◀─── зворотні виклики PTO / OnAck│
│                    └──────────┬───────────┘                                 │
│                               │                                              │
│                               ▼                                              │
│    записи прогр. ─▶ ┌─────────────────┐   pacing   ┌───────────────┐        │
│                     │  TX: помпа      │───────────▶│ UdpTransport  │        │
│                     │  ┌─ coalesce ───│            │ .send(dgram)  │        │
│                     │  ├─ header prot.│            └───────────────┘        │
│                     │  ├─ AEAD seal   │                                      │
│                     │  └─ build_packet│            ┌───────────────┐        │
│                     └─────────────────┘            │ UdpTransport  │        │
│                                                    │ .recv()       │        │
│                                                    └───────┬───────┘        │
│                                                            │                 │
│                     ┌─────────────────┐                    │                 │
│    читання прогр. ◀─│  RX: помпа      │◀─── датаграма ─────┘                 │
│                     │  ┌─ header open │                                     │
│                     │  ├─ AEAD open   │                                     │
│                     │  ├─ frame decode│                                     │
│                     │  └─ SM dispatch │                                     │
│                     └────────┬────────┘                                      │
│                              │                                               │
│                              ▼                                               │
│           Скінч. автомат (типізов.) ──▶ stream FC ──▶ {MAX_DATA, MAX_STREAM_DATA}│
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

Кожен рівень визначають три архітектурні рішення:

1. **Інваріанти у типах-уточненнях** усюди, де можлива машинна перевірка
   (§4.6 діапазони ACK, §8.1.3 захист від підсилення, §5.1.1 обмеження
   активних CID, RFC 9002 §7.2 нижня межа `cwnd`). Порушення відхиляються в
   конструкторі, а не в іншої сторони.
2. **Типізовані переходи між фазами** (`Initial → Handshake → OneRtt →
   Closing`), закодовані як параметр типу скінченного автомата з'єднання —
   компілятор забороняє надсилати кадри 1-RTT до завершення узгодження.
3. **Відсутність спільного змінного стану поза межами єдиного `nursery`**.
   Черга TX, диспетчер RX і таймер виявлення втрат є сусідніми задачами в
   області видимості з'єднання; скасування з'єднання скасовує всі три
   атомарно.

### Приймання потоків і ротація ідентифікаторів з'єднання {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` повертає неперервний префікс, починаючи з наступного
непрочитаного байта, та прапорець, який вказує, чи досягнуто кінцевого
розміру. Проміжок залишає пізніші байти буферизованими. Перекривні та повторні
фрагменти доставляють кожен байт один раз, зокрема й тоді, коли новий фрагмент
з'єднує два буферизовані відрізки.

`CidPool.on_new_connection_id(...)` перевіряє обмеження активних
ідентифікаторів після врахування запропонованих виведень з експлуатації.
Успішне приймання повертає порядкові номери, які слід вивести. Відхилене
приймання зберігає активні ідентифікатори та позначку виведення з експлуатації.

## Контракти уточнення {#refinement-contracts}

Десять інваріантів (V1–V10) забезпечують гарантію коректності протоколу QUIC —
взаємне виключення версій, обмеження довжини ідентифікатора з'єднання,
монотонність діапазонів ACK, монотонність номерів пакетів, нижня межа вікна
NewReno, обмеження кількості активних CID, коефіцієнт захисту від підсилення,
валідність адреси іншої сторони й межі транспортних параметрів, а також
перевірка ланцюга X.509. Кожен із них закодовано в типах і верифіковано
командою `verum verify`:

| # | Інваріант | Модуль | Файл теореми |
|---|-----------|--------|--------------|
| V1 | Взаємне виключення констант версій | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` неперетинні, строго спадні, `gap ≥ 2` | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (монотонність PN) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` до перевірки маршруту | `path` | `v7_anti_amp_theorem.vr` |
| V8 | Валідність транспортного параметра `peer_addr` (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Межі транспортних параметрів (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Монотонність таймера простою | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Запустіть `verum audit --framework-axioms` на проєкті, що транзитивно імпортує
`core.net.quic`, щоб побачити повну довірену межу цих доведень; у цьому аудиті
відображаються зовнішні посилання кожної теореми (номери RFC, залучені
розв'язувачі теорем).

## Використання високорівневого фасаду {#using-the-high-level-facade}

`core.net.quic.api` експортує будівники параметрів кінцевих точок і типи
дескрипторів потоків `QuicApiStream`, `QuicSendStream` та `QuicRecvStream`.
`QuicApiStream.into_halves()` зберігає ідентифікатор потоку в обох половинах.

Обидва будівники параметрів надають `transport_params()` — доступне лише для
читання подання меж приймання, які оголошує локальна кінцева точка. Клієнт
оголошує вікно з'єднання 1 MiB, а сервер — 10 MiB. Автентифіковані параметри
іншої сторони встановлюють початковий кредит відправника.

Клієнтський фасад повідомляє про `QuicClientError.Handshake` після успішного
розв'язання імені. Серверний фасад повідомляє про `QuicServerError.Bind`. Щодо
кодування локального оголошення див.
[Транспортні параметри QUIC](/uk/docs/stdlib/net/quic/transport-params).

На рівні UDP `RealUdpTransport.bind` прив'язує адресу сокета, а
`local_addr()` повертає призначений порт, зокрема й тоді, коли викликач запросив
нульовий порт. Кожен успішний `recv()` повертає одну повну датаграму.
Використовуйте `bytes()`, `peer_address()`, та `ecn()` на результаті.
Датаграма, більша за `max_datagram_size()`, спричиняє
`TransportError.TooLarge`. Виклик `close()` поглинає кінцеву точку та звільняє
її порт.

`ServerListener.bind` ділить одну прив'язану кінцеву точку UDP між своїми
з'єднаннями. Викличте `receive_one().await`, щоб обробити одну датаграму.
Автентифікований клієнтський Initial створює з'єднання за наявності ємності.
Його ACK надходить із прив'язаного порту слухача. Повторно надіслані пакети
Initial від тієї самої сторони можуть адресуватися або до її початкового
ідентифікатора призначення, або до ідентифікатора сервера, доки триває
узгодження. `accept().await` очікує, поки TLS перевірить повідомлення
Finished. Звільнення останньої сесії може повернути помилку знищення для
упакованих облікових даних TLS після звільнення порту UDP.

## Спуск до скінченного автомата з'єднання {#dropping-down-to-the-connection-sm}

Типізований скінченний автомат у `core.net.quic.connection_sm` є точкою
входу, коли під QUIC працює нестандартний транспорт (наприклад, не-UDP
рівень датаграм або мережа в пам'яті `SimNetwork`). `QuicConnectionSm<S>`
кодує фазу узгодження у своєму параметрі типу — починаючи з
`QuicConnectionSm<Initial>` і поглинаючи попередній стан під час переходу
через `promote_to_handshake` (`QuicConnectionSm<Handshake>`),
`promote_to_app` (`QuicConnectionSm<OneRtt>`), `close`
(`QuicConnectionSm<Closing>`) та `recv_peer_close`
(`QuicConnectionSm<Draining>`). Оскільки кожен перехід повертає окремий тип,
компілятор статично забезпечує поступ узгодження замість перевірки змінного
булевого прапорця в циклі.

Цикл подій, що запозичує `HandshakeDriver`, передає отримані байти TLS за
допомогою `driver.receive_crypto_chunk(chunk)`, конструюючи кожен фрагмент
через `CryptoChunk.new(space, offset, bytes)` із
`core.net.quic.connection_sm.dispatch`. Кожен простір номерів пакетів веде
незалежні байтові зміщення; драйвер буферизує неповні повідомлення TLS,
очікує повідомлення `Finished` від іншої сторони у просторі `Handshake` та
відкриває верифікований результат через `driver.completion()`, доки драйвер
залишається живим.

| Крок циклу подій | Точка входу |
|---|---|
| Розібрати вхідний пакет | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Вивантажити вихідні кадри | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Перевірити завершення узгодження | `HandshakeDriver.handshake_complete() -> Bool`, потім `promote_to_app` |
| Просунути таймери маршруту | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` надає детермінований інжектор втрат пакетів у пам'яті для
модульного тестування скінченного автомата за довільних профілів втрат
(`vcs/specs/L2-standard/net/quic/` — кожна вимога відповідності RFC має
сценарій на базі `SimNetwork`).

## Керування перевантаженням {#congestion-control}

Три алгоритми реалізовано за одним протоколом `CongestionCtrl`:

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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — еталонний контролер
  RFC 9002. Типовий вибір для тестування відповідності. Інваріант V5
  (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) перевіряється машинно при кожному оновленні
  вікна.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — реалізація RFC 9438, що
  відповідає розгорнутому алгоритму BSD/Linux. Кубічна функція зростання вікна
  уточнена так, що дотична пряма обчислюється виключно в арифметиці з
  фіксованою комою.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — фази BBRv1 (Startup, Drain,
  ProbeBw, ProbeRtt) із фільтрами пропускної здатності / мінімального RTT.

Перемикайте контролери, конструюючи скінченний автомат з'єднання з іншою
реалізацією `CongestionCtrl` — скінченний автомат є узагальненим за цим
параметром.

## Спостережуваність {#observability}

Застосунки заповнюють `QuicStats` зібраними вимірюваннями. Використовуйте
`set_counter` для накопичувальних підсумків і `set_gauge` для вибірок, таких як
згладжений RTT. Обидві операції приймають типізовану назву метрики з
`core.net.quic.stats`. Новий знімок починається з нуля.

`EndpointStats.merge_connection` підсумовує лічильники переданих йому знімків.
Для кожного вимірювача (gauge) він зберігає останнє ненульове значення. Отже,
повторне об'єднання одного й того самого накопичувального знімка враховує його
підсумки двічі. Лічильники кінцевої точки та вимірювач активних з'єднань
обліковуються окремо.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Вибірки кінцевої точки не мають мітки з'єднання. Агреговані вибірки з'єднань
використовують `conn="aggregate"`.

## Тестова інфраструктура {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — детермінований замінник UDP у
  пам'яті з налаштовуваною частотою втрат, вікном перевпорядкування та
  розподілом затримок.
- Усі тести з відомими відповідями (KAT) за RFC 9001 §A.1–§A.5 (початкові
  секрети, тег цілісності Retry, маски захисту заголовка для AES-128 та
  ChaCha20) зібрано у `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- Цикл кодування-декодування цілих чисел змінної довжини за RFC 9000 §A.1 —
  див. `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## Див. також {#see-also}

- [`core.net.h3`](/uk/docs/stdlib/net/http3/) — поверх цього стеку працюють
  HTTP/3 + QPACK.
- [`core.net.tls13`](/uk/docs/stdlib/net/tls/) — драйвер узгодження TLS 1.3,
  який `connection_sm` використовує через шлях кадрів CRYPTO.
- [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) — пули з'єднань,
  перевірки справності та автоматичні вимикачі працюють поверх цього стеку
  (незалежно від транспорту).

## Сторінки детального опису {#deep-dive-pages}

Наведена вище карта описує зовнішню поверхню; сторінки нижче детально
розглядають кожну підсистему з побайтовим дротовим форматом, контрактами
уточнення та посиланнями на файли KAT:

- [Кадри (RFC 9000 §19)](/uk/docs/stdlib/net/quic/frames) — усі 20 типів кадрів
  + DATAGRAM, класи розмірів varint, класифікація «вимагає ACK» проти
  «зондувальний».
- [Пакети (RFC 9000 §17)](/uk/docs/stdlib/net/quic/packets) — довгі заголовки
  Initial / Handshake / 0-RTT / Retry, короткі заголовки 1-RTT, узгодження
  версій.
- [Криптографія (RFC 9001)](/uk/docs/stdlib/net/quic/crypto) — початкові
  секрети, захист заголовка (AES-ECB + ChaCha20), тег цілісності Retry.
- [Транспортні параметри (RFC 9000 §18)](/uk/docs/stdlib/net/quic/transport-params) —
  19 дротових параметрів, теорема меж V9, дисципліна кодування й декодування.
- [Відновлення (RFC 9002)](/uk/docs/stdlib/net/quic/recovery) — виявлення
  втрат, оцінювач RTT, відкладення PTO, NewReno / CUBIC / BBR.

## Статус {#status}

Усі модулі, перелічені на карті, мають реалізації суто на Verum, тоді як
покриття відповідності різниться залежно від підмодуля (`stable`, `partial`,
`regression-only` або `unverified` у реєстрі відповідності). Рядок зі
статусом `unverified` не має зафіксованого результату відповідності і не є
ані успіхом, ані збоєм. Перевірте рядки модулів безпосередньо в
`core-tests/INVENTORY.md`:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

Файли теорем уточнення для зобов'язань V1–V10 розміщено у трьох каталогах
відповідності під `vcs/specs/L2-standard/`:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork` забезпечує детерміноване відтворення для інтеграційних тестів,
а `core.net.quic.transport.batch_io` надає `recvmmsg` і `sendmmsg` на Linux.
CUBIC і BBR дотримуються RFC 9438 та draft-ietf-ccwg-bbr.
