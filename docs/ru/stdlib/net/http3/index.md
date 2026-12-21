---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 и QPACK"
description: "Реализация HTTP/3 (RFC 9114), QPACK (RFC 9204) и расширяемых приоритетов (RFC 9218) на чистом Verum — клиентский и серверный фасады поверх транспорта core.net.quic."
locale: "ru"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/ru/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 и QPACK {#core-net-h3-http-3-qpack}

Реализация HTTP/3, сжатия заголовков QPACK и схемы расширяемых приоритетов на чистом Verum:

| Спецификация | Название | Область охвата |
|--------------|----------|----------------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Уровень фреймов, SETTINGS, потоки, запросы, ответы |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Статическая + динамическая таблицы, состояние кодировщика и декодера |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Заголовок `priority` / фрейм `PRIORITY_UPDATE` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Таблица Хаффмана | Переиспользуется кодированием строк QPACK |

`core.net.h3` предоставляет кодек фреймов RFC 9114, кодек QPACK RFC 9204,
приоритеты RFC 9218 и конечный автомат протокола поверх
[`core.net.quic`](/ru/docs/stdlib/net/quic/). Наряду с ним `core.net.http3`
экспортирует рабочую среду выполнения `Http3Client` и `Http3Server` на чистом
Verum непосредственно поверх `core.net.quic.{QuicConnection, QuicListener,
QuicStream}`, переиспользуя `core.net.h3.qpack` для сжатия заголовков. Уровень
QUIC предоставляет потоки; внутри них передаются фреймы HTTP/3, а QPACK
использует пару зарезервированных однонаправленных потоков в каждом
направлении, как предписывает RFC.

## Карта модулей {#module-map}

| Назначение | Модуль | Ключевые типы |
|------------|--------|---------------|
| Уровень фреймов (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Настройки | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Запросы / ответы | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Клиентский фасад | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Серверный фасад | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Драйвер соединения | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Приоритеты (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| Кодировщик QPACK | `core.net.h3.qpack.encoder` | `encode_field_section` |
| Декодер QPACK | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| Статическая таблица QPACK (99 записей) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| Динамическая таблица QPACK | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, ёмкость + вытеснение |
| Кодирование Хаффмана (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, каноническая таблица |
| Ошибки | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Рабочий клиент на QUIC | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Рабочий сервер на QUIC | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Фрейминг HTTP/3 и QPACK среды выполнения | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## Данные запроса и ответа {#request-and-response-data}

`H3Request.get(authority, path)` и `H3Request.post(authority, path, body)`
конструируют запросы. Вызовите `with_header(name, value)`, чтобы добавить поле. Возвращаемый
`H3Response` предоставляет статус, упорядоченные заголовки, байты тела и трейлеры.
Каждый `QpackHeaderField` имеет публичные поля `name` и `value`. Повторяющиеся имена
сохраняют порядок вставки.

`H3Request.body_bytes()` заимствует полезную нагрузку. Потребление запроса через
`into_parts()` возвращает метод, схему, authority, цель запроса, обычные
поля и тело в указанном порядке. Weft разделяет цель запроса по первому `?`.
Цели `/cogs` и `/cogs?` дают отсутствующий запрос и пустой запрос
соответственно. HTTP/3 authority задаёт значение `host`. Прочие повторяющиеся
поля заголовков сохраняют свой порядок. Метод расширения `TRACE` отображается в
`Method.Trace`, а неподдерживаемый метод возвращает `WeftError.MethodNotAllowed`.

Чтобы передать повторяющиеся поля в ответе, добавьте каждое значение в `Headers`
и передайте его в `Response.with_headers(headers)`. Преобразование Weft сохраняет
статус, упорядоченные поля и тело. В macOS нативный компилятор отклоняет
преобразование, читающее упакованный массив через поток управления; интерпретатор
выполняет это же преобразование.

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

`H3Connection.send_response(stream_id, &response)` ставит в очередь фрейм HEADERS
с `:status` на первом месте, фрейм DATA для непустого тела и второй фрейм HEADERS
для непустых трейлеров. Поставленная в очередь запись несёт флаг FIN. Чтобы забрать
закодированные байты потока, вызовите `drain_outbound()`.

Вызовите `into_parts()` у каждого исходящего `StreamWrite`, чтобы получить его идентификатор потока,
байты и флаг FIN. Собеседник может принимать фрейм по одному байту за раз.
`take_request()` и `take_response(stream_id)` доставляют завершённые сообщения
однократно, после FIN. Информационные ответы оставляют поток открытым для финального
ответа. Трейлерные поля ответа хранятся отдельно от его начальных
заголовков. DATA до начальных заголовков и FIN внутри неполного фрейма
являются ошибками. Эти пути отправки и приёма выполняются в интерпретаторе;
в macOS нативная компиляция останавливается на рабочем массиве фиксированного
размера в декодере Хаффмана.

## Настройки соединения и транспорт {#connection-settings-and-transport}

`H3Settings.defaults()` оставляет ограничение на размер секции полей неуказанным.
Используйте `with_field_section_limit(maximum)`, чтобы объявить конечный предел,
включая ноль. Передайте полученные настройки в `ClientOptions.with_settings`
или `ServerOptions.with_settings`. Соединение записывает их в свой первый
фрейм на потоке управления. См. [фреймы HTTP/3](/ru/docs/stdlib/net/http3/frames).

Драйвер соединения HTTP/3 принимает байты потока QUIC и ставит в очередь исходящие
записи. Высокоуровневый клиент разрешает адрес собеседника и строит состояние HTTP/3.
Его чтение из транспорта возвращает пустой пакет, а запись отбрасывает пакет,
поэтому запрос через этот фасад не получает сетевой ответ.
`H3Server.bind` открывает конечную точку UDP и возвращает ошибку привязки при некорректном
адресе или занятом порте. Передайте нулевой порт, чтобы запросить свободный порт,
прочитайте привязанный адрес через `local_addr()` и освободите его с помощью `close().await`.
Каждый завершённый запрос вызывает обработчик один раз. Сервер читает тело из аутентифицированного потока QUIC и отправляет заголовки и тело ответа в том же потоке. Слушатель освобождает свой сокет при отмене владеющей им задачи.

Оба конструктора клиента требуют HTTPS URL с хостом. Они используют порт 443, если authority не задаёт порт, и сохраняют явные порты в HTTP authority. Литерал IPv6 в квадратных скобках разбирается локально. Информация о пользователе и путь запроса исключаются из authority. Возобновлённый конструктор отклоняет ранние данные (early data), превышающие допуск билета (ticket), до разрешения адреса собеседника.

Высокоуровневый клиент предоставляет `get(path)`, `post(path, content_type, body)`
и `send(&request)`. Сервер принимает замыкание через `run(handler)` или
реализацию `H3Handler.serve(&self, req)` через `run_with(handler)`.

## QPACK {#qpack}

[QPACK](./qpack.md) кодирует поля заголовков HTTP с помощью 99-элементной статической таблицы,
литеральных строк и опциональной динамической таблицы. Кодировщик отправляет изменения таблицы
по отдельному потоку. Секция полей может прибыть раньше записи, которая ей нужна.

### Одна сессия, оба направления {#one-session-both-directions}

Используйте `core.net.h3.qpack.QpackSession`, когда вы управляете обоими потоками управления.
Первый аргумент `new` ограничивает таблицу кодировщика, а второй —
таблицу декодера. Если обе ёмкости заданы равными нулю, `encode_field_section`
и `decode_field_section` работают без трафика по потокам управления.

Для динамических ссылок задайте ёмкость кодировщика и вызывайте `encode_stream`
и `decode_stream` с идентификатором потока и пределом заблокированных потоков. Обменивайтесь
обновлениями кодировщика и обратной связью декодера строго по порядку. Когда декодирование возвращает
`QpackProgress.Blocked`, сохраните исходный блок и повторите попытку после обработки
обновлений кодировщика. Планирование повторов и отмены выполняет вызывающий код.

### Покрытие тестами с известным ответом {#known-answer-test-coverage}

| Тест | Файл |
|------|------|
| Статическая таблица — 99 записей + отклонение выхода за пределы | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Проверка Хаффмана туда и обратно (RFC 7541 §C.4 + стресс-тест 256 байт) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Проверка кодировщика/декодера туда и обратно (4 варианта представления) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Приоритеты {#priorities}

`core.net.h3.priority` разбирает заголовок `priority` (RFC 9218
§4) и фрейм `PRIORITY_UPDATE` (§6). Приоритеты несут два
параметра:

- `u` — **срочность (urgency)**, целое 0–7 (0 — наивысшая), по умолчанию 3.
- `i` — **инкрементальность (incremental)**, булево значение, по умолчанию `false`. Когда `true`,
  сервер может чередовать фрагменты DATA от нескольких конкурентных
  запросов с одинаковой срочностью.

```verum
// Тип называется `H3Priority`, а `urgency` / `incremental` — это ПОЛЯ,
// а не методы доступа. Отдельного типа `Urgency` нет — срочность имеет тип
// `UInt8` в диапазоне 0..7 (0 = наивысшая, по умолчанию 3) согласно RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` — СВОБОДНАЯ функция, принимающая сырое ЗНАЧЕНИЕ заголовка в виде
// байтов, а не Text — метода `H3Priority.parse` не существует.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Приоритеты являются подсказками — планировщик на стороне сервера использует их для упорядочивания
исходящих фреймов DATA, но не обязан строго им следовать (согласно §5).

## Контракты уточнения {#refinement-contracts}

Инварианты H3 (основная часть H3 представляет собой побайтовую обработку, однако
динамическая таблица QPACK несёт собственный инвариант):

| Инвариант | Модуль |
|-----------|--------|
| Размер динамической таблицы ≤ согласованной ёмкости | `qpack.dynamic_table` |
| Дерево Хаффмана фрейма HEADERS корректно сформировано (RFC 7541, приложение B) | `qpack.huffman` |
| Идентификатор потока управления < 4 (зарезервирован) | `connection` |

## Подробные разделы {#deep-dive-pages}

- [Фреймы (RFC 9114 §7)](/ru/docs/stdlib/net/http3/frames) — все 7 типов фреймов побайтово точно,
  допустимость на потоках управления и запросов, идентификаторы SETTINGS.
- [QPACK (RFC 9204)](/ru/docs/stdlib/net/http3/qpack) — статическая + динамическая таблицы, кодек
  префиксных целых, Хаффман, инструкции потоков кодировщика / декодера, секции полей.
- [Приоритеты (RFC 9218)](/ru/docs/stdlib/net/http3/priority) — H3Priority, фреймы PRIORITY_UPDATE,
  разбор структурированных заголовков.
- [Серверная отправка (§4.6 + §7.2.5)](/ru/docs/stdlib/net/http3/server-push) — PushEmitter,
  жизненный цикл push_id, MAX_PUSH_ID / CANCEL_PUSH.

## Статус {#status}

`core.net.h3` и `core.net.http3` предоставляют реализованные на чистом Verum
кодек фреймов HTTP/3, примитивы QPACK со статической и динамической
таблицами, разбор приоритетов по RFC 9218, генератор серверной отправки и
клиентский/серверный фасады. Покрытие соответствия по `net/h3` и `net/http3`
является частичным: в интерпретаторе покрыты наборы тестов фреймов, QPACK,
приоритетов и серверной отправки наряду с точечными проверками нативного AOT
(типы фреймов, varint, DATA, GOAWAY, SETTINGS и префиксы потоков управления).
Сессии QPACK с динамической таблицей требуют явного планирования
заблокированных потоков на стороне вызывающего кода, а нативная компиляция в
macOS упирается в указанные выше ограничения понижения упакованных массивов
и рабочего массива Хаффмана. Строки соответствия по отдельным подмодулям см.
в `core-tests/INVENTORY.md`.

## См. также {#see-also}

- [`core.net.quic`](/ru/docs/stdlib/net/quic/) — транспорт, поверх которого работает HTTP/3.
- [`core.net.tls13`](/ru/docs/stdlib/net/tls/) — рукопожатие TLS 1.3, используемое QUIC.
- [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) — промежуточное ПО (предохранители,
  повторы, ограничители частоты) работает поверх H3 на стороне сервера.
