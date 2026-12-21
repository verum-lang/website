---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "Чиста реалізація на Verum HTTP/3 (RFC 9114) + QPACK (RFC 9204) + розширюваних пріоритетів (RFC 9218) — клієнтський і серверний фасади поверх транспорту core.net.quic."
locale: "uk"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/uk/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

Чиста реалізація на Verum протоколу HTTP/3, стиснення заголовків QPACK та
схеми розширюваних пріоритетів:

| Специфікація | Назва | Охоплення |
|--------------|-------|-----------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Рівень фреймів, SETTINGS, потоки, запити, відповіді |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: стиснення полів для HTTP/3 | Статична й динамічна таблиці, стан кодувальника й декодувальника |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Розширювана схема пріоритезації для HTTP | Заголовок `priority` / фрейм `PRIORITY_UPDATE` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Таблиця Гаффмана | Повторно використовується кодуванням рядків QPACK |

`core.net.h3` надає кодек фреймів RFC 9114, кодек QPACK RFC 9204, пріоритети
RFC 9218 і скінченний автомат протоколу поверх
[`core.net.quic`](/uk/docs/stdlib/net/quic/). Поряд із ним `core.net.http3`
експортує робоче середовище виконання `Http3Client` та `Http3Server` на
чистому Verum безпосередньо поверх `core.net.quic.{QuicConnection,
QuicListener, QuicStream}`, повторно використовуючи `core.net.h3.qpack` для
стиснення заголовків. Рівень QUIC забезпечує потоки; усередині них проходять
фрейми HTTP/3, а QPACK використовує пару зарезервованих однонаправлених
потоків у кожному напрямку згідно з RFC.

## Карта модулів {#module-map}

| Зона відповідальності | Модуль | Ключові типи |
|-----------------------|--------|--------------|
| Рівень фреймів (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Налаштування | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Запити / відповіді | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Клієнтський фасад | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Серверний фасад | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Драйвер з'єднання | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Пріоритет (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| Кодувальник QPACK | `core.net.h3.qpack.encoder` | `encode_field_section` |
| Декодувальник QPACK | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| Статична таблиця QPACK (99 записів) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| Динамічна таблиця QPACK | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, місткість + витіснення |
| Кодування Гаффмана (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, канонічна таблиця |
| Помилки | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Робочий клієнт на QUIC | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Робочий сервер на QUIC | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Фреймінг HTTP/3 та QPACK середовища виконання | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## Дані запитів і відповідей {#request-and-response-data}

`H3Request.get(authority, path)` та `H3Request.post(authority, path, body)`
створюють запити. Викликайте `with_header(name, value)`, щоб додати поле. Повернутий
`H3Response` відкриває свій статус, упорядковані заголовки, байти тіла та хвостові заголовки (trailers).
Кожен `QpackHeaderField` має публічні поля `name` і `value`. Повторювані імена
зберігають порядок додавання.

`H3Request.body_bytes()` позичає корисне навантаження. Споживання запиту через
`into_parts()` повертає його метод, схему, authority, ціль запиту, звичайні
поля та тіло саме в цьому порядку. Weft розбиває ціль за першим `?`.
Цілі `/cogs` та `/cogs?` дають відповідно відсутній запит (query) і порожній запит.
Authority в HTTP/3 постачає значення `host`. Інші повторювані
поля заголовків зберігають свій порядок. Метод розширення `TRACE` відображається на
`Method.Trace`, а непідтримуваний метод повертає `WeftError.MethodNotAllowed`.

Щоб передати повторювані поля у відповіді, додайте кожне значення до `Headers`
і передайте його в `Response.with_headers(headers)`. Перетворення Weft зберігає
статус, упорядковані поля та тіло. На macOS нативний компілятор відхиляє
перетворення, що читає упакований масив крізь потік керування; інтерпретатор
виконує це саме перетворення.

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` ставить у чергу фрейм HEADERS
зі `:status` на першому місці, фрейм DATA для непорожнього тіла та другий фрейм HEADERS
для непорожніх хвостових заголовків. Поставлений у чергу запис несе FIN. Щоб отримати
закодовані байти потоку, викличте `drain_outbound()`.

Викличте `into_parts()` на кожному вихідному `StreamWrite`, щоб отримати його ідентифікатор потоку,
байти та прапорець FIN. Співрозмовник може отримувати фрейм по одному байту за раз.
`take_request()` та `take_response(stream_id)` доставляють завершені повідомлення
один раз, після FIN. Інформаційні відповіді залишають потік відкритим для фінальної
відповіді. Хвостові поля відповіді зберігаються окремо від її початкових
заголовків. DATA перед початковими заголовками та FIN усередині неповного фрейму
є помилками. Ці шляхи надсилання й отримання виконуються в інтерпретаторі; на
macOS нативна компіляція зупиняється на робочому масиві фіксованого розміру
декодувальника Гаффмана.

## Налаштування з'єднання та транспорт {#connection-settings-and-transport}

`H3Settings.defaults()` залишає обмеження розміру секції полів невизначеним.
Використовуйте `with_field_section_limit(maximum)`, щоб оголосити скінченний ліміт,
зокрема нуль. Передайте отримані налаштування в `ClientOptions.with_settings`
або `ServerOptions.with_settings`. З'єднання записує їх у своєму першому
фреймі потоку керування. Див. [фрейми HTTP/3](/uk/docs/stdlib/net/http3/frames).

Драйвер з'єднання HTTP/3 приймає байти потоку QUIC і ставить у чергу вихідні
записи. Високорівневий клієнт розв'язує співрозмовника та будує стан HTTP/3.
Його транспортне читання повертає порожній пакет, а запис відкидає пакет,
тому запит через цей фасад не отримує мережеву відповідь.
`H3Server.bind` відкриває кінцеву точку UDP і повертає помилку прив'язки для некоректної
адреси або зайнятого порту. Передайте нульовий порт, щоб запросити вільний порт,
зчитайте прив'язану адресу через `local_addr()` і звільніть її через `close().await`.
Кожен завершений запит отримує один виклик обробника. Сервер зчитує тіло з автентифікованого потоку QUIC і надсилає заголовки та тіло відповіді в тому самому потоці. Слухач звільняє свій сокет, коли задачу-власника скасовано.

Обидва конструктори клієнта вимагають HTTPS URL із хостом. Вони використовують порт 443, коли в authority не вказано порт, і зберігають явні порти в authority HTTP. Літерал IPv6 у квадратних дужках розбирається локально. Відомості про користувача та шлях запиту виключаються з authority. Відновлений конструктор відхиляє ранні дані, більші за допуск квитка, ще до розв'язання співрозмовника.

Високорівневий клієнт надає `get(path)`, `post(path, content_type, body)`
і `send(&request)`. Сервер приймає замикання через `run(handler)` або
реалізацію `H3Handler.serve(&self, req)` через `run_with(handler)`.

## QPACK {#qpack}

[QPACK](./qpack.md) кодує поля заголовків HTTP за допомогою 99-елементної статичної таблиці,
рядків-літералів та необов'язкової динамічної таблиці. Кодувальник надсилає зміни таблиці
в окремому потоці. Секція полів може надійти раніше за запис, якого вона потребує.

### Одна сесія, обидва напрямки {#one-session-both-directions}

Використовуйте `core.net.h3.qpack.QpackSession`, коли керуєте обома потоками керування.
Перший аргумент `new` обмежує таблицю кодувальника, а другий обмежує
таблицю декодувальника. Коли обидві місткості встановлено в нуль, `encode_field_section`
і `decode_field_section` працюють без жодного трафіку потоків керування.

Для динамічних посилань задайте місткість кодувальника й викликайте `encode_stream`
та `decode_stream` з ідентифікатором потоку й лімітом заблокованих потоків. Обмінюйтеся
оновленнями кодувальника та зворотним зв'язком декодувальника по порядку. Коли декодування повертає
`QpackProgress.Blocked`, збережіть початковий блок і повторіть спробу після обробки
оновлень кодувальника. Сторона виклику планує повторні спроби та скасування.

### Покриття тестами з відомими відповідями {#known-answer-test-coverage}

| Тест | Файл |
|------|------|
| Статична таблиця — 99 записів + відхилення виходу за межі | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Двостороннє перетворення Гаффмана (RFC 7541 §C.4 + стрес-тест 256 байтів) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Двостороннє перетворення кодувальника/декодувальника (4 варіанти подання) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Пріоритети {#priorities}

`core.net.h3.priority` розбирає заголовок `priority` (RFC 9218
§4) та фрейм `PRIORITY_UPDATE` (§6). Пріоритети містять два
параметри:

- `u` — **терміновість (urgency)**, ціле 0–7 (0 — найвища), за замовчуванням 3.
- `i` — **інкрементальність (incremental)**, булеве, за замовчуванням `false`. Коли `true`,
  сервер може чергувати фрагменти DATA з кількох одночасних
  запитів однакової терміновості.

```verum
// Тип називається `H3Priority`, а `urgency` / `incremental` — це ПОЛЯ,
// а не методи доступу. Типу `Urgency` не існує — терміновість є
// `UInt8` у 0..7 (0 = найвища, за замовчуванням 3) згідно з RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` є ВІЛЬНОЮ функцією і приймає сире ЗНАЧЕННЯ заголовка як
// байти, а не Text — методу `H3Priority.parse` не існує.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Пріоритети є підказками — планувальник на боці сервера використовує їх для впорядкування
вихідних фреймів DATA, але не зобов'язаний підкорятися їм (згідно з §5).

## Контракти уточнень {#refinement-contracts}

Інваріанти H3 (основна частина H3 — це побайтове перекладання даних, але динамічна таблиця QPACK
несе один інваріант):

| Інваріант | Модуль |
|-----------|--------|
| Розмір динамічної таблиці ≤ узгодженої місткості | `qpack.dynamic_table` |
| Дерево Гаффмана фрейму HEADERS коректно сформоване (RFC 7541 Додаток B) | `qpack.huffman` |
| Ідентифікатор потоку керування < 4 (зарезервований) | `connection` |

## Поглиблені сторінки {#deep-dive-pages}

- [Фрейми (RFC 9114 §7)](/uk/docs/stdlib/net/http3/frames) — усі 7 типів фреймів із побайтовою точністю,
  допустимість керування проти запиту, ідентифікатори SETTINGS.
- [QPACK (RFC 9204)](/uk/docs/stdlib/net/http3/qpack) — статична + динамічна таблиця, префіксний цілочисельний
  кодек, Гаффман, інструкції потоків кодувальника / декодувальника, секції полів.
- [Пріоритет (RFC 9218)](/uk/docs/stdlib/net/http3/priority) — H3Priority, фрейми PRIORITY_UPDATE,
  розбір структурованих заголовків.
- [Серверне проштовхування (§4.6 + §7.2.5)](/uk/docs/stdlib/net/http3/server-push) — PushEmitter,
  життєвий цикл push_id, MAX_PUSH_ID / CANCEL_PUSH.

## Статус {#status}

`core.net.h3` і `core.net.http3` надають реалізовані на чистому Verum кодек
фреймів HTTP/3, примітиви QPACK зі статичною та динамічною таблицями, розбір
пріоритетів за RFC 9218, емітер серверного проштовхування та клієнтський і
серверний фасади. Покриття відповідності для `net/h3` і `net/http3` є
частковим: в інтерпретаторі покрито набори тестів фреймів, QPACK,
пріоритетів і серверного проштовхування поряд із цільовими перевірками
нативного AOT (типи фреймів, varint, DATA, GOAWAY, SETTINGS та префікси
потоків керування). Сесії QPACK із динамічною таблицею потребують явного
планування заблокованих потоків стороною виклику, а нативна компіляція на
macOS натрапляє на зазначені вище обмеження зниження упакованих масивів і
робочого масиву Гаффмана. Попідмодульні рядки відповідності див. у
`core-tests/INVENTORY.md`.

## Див. також {#see-also}

- [`core.net.quic`](/uk/docs/stdlib/net/quic/) — транспорт, поверх якого працює HTTP/3.
- [`core.net.tls13`](/uk/docs/stdlib/net/tls/) — рукостискання TLS 1.3, що споживається QUIC.
- [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) — проміжне ПЗ (автоматичні
  вимикачі, повторні спроби, обмежувачі частоти) працює над H3 на боці сервера.
