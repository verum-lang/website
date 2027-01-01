---
sidebar_position: 3
title: "Сжатие заголовков QPACK (RFC 9204)"
description: "Статическая и динамическая таблицы, кодирование целых чисел с префиксом, кодек Хаффмана, инструкции потоков кодировщика и декодировщика, а также API секций полей."
status: partial
status_detail: "Адаптеры сессий core.net.http3.qpack стабильны в core-tests/net/http3/qpack, а детализированные наборы core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} имеют частичное покрытие в интерпретаторе; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/ru/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK адаптирует HPACK для потоков QUIC в HTTP/3, допускающих доставку с нарушением порядка. Вместо изменения динамической таблицы непосредственно внутри блоков заголовков запросов QPACK изолирует обновления таблицы в отдельных однонаправленных потоках *кодировщика* и *декодировщика*, избегая блокировки начала очереди (head-of-line blocking) между независимыми запросами.

## Быстрый старт {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Ищем каноническую статическую запись из Приложения A RFC 9204 (:method: GET = индекс 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Кодируем и декодируем секцию полей QPACK без состояния (RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## Структура подмодулей (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Модуль | Роль |
| --- | --- |
| `core.net.h3.qpack.static_table` | Приложение A RFC 9204 — 99 статических записей (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Ограниченная по байтам динамическая таблица с отслеживанием ссылок и вытеснением старейших записей |
| `core.net.h3.qpack.integer` | Кодек целых чисел с префиксом (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Канонический кодировщик и декодировщик Хаффмана по Приложению B RFC 7541 |
| `core.net.h3.qpack.encoder` | Кодировщик секций полей без состояния (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Декодировщик секций полей и `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Кодеки инструкций потоков кодировщика и декодировщика |
| `core.net.h3.qpack.session` | `QpackSession` с состоянием, координирующий динамическое кодирование (`encode_stream`) и оба управляющих потока |

## Целые числа с префиксом (§4.1.1) {#prefixed-integers-4-1-1}

Целые числа упаковываются в младшие `N` битов байта опкода, переходя в 7-битные байты продолжения (со старшим установленным битом), когда `value >= 2^N - 1`:

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

Примеры с 5-битным префиксом:

| Значение | Байты в потоке |
| ---: | --- |
| `10` | `0x0A` (опкод `0x00`) |
| `31` | `0x1F 0x00` (максимум в префиксе + нулевое продолжение) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (опкод `0xC0`) |

## Статическая и динамическая таблицы (§3.2) {#static-and-dynamic-tables-3-2}

### Статическая таблица (`static_table`) {#static-table-statictable}

99 неизменяемых записей (`0..=98`), включая `:authority` (`0`), `:path: /` (`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`), `:status: 200` (`25`), `:status: 500` (`71`) и `user-agent` (`95`).

Используйте `core.net.h3.qpack.static_table.get(index)` для чтения записи. Статическое индексированное поле с индексом `>= 99` возвращает `QpackDecodeError.InvalidIndex(index)`. Передача динамического индексированного поля в `decode_field_section` без состояния возвращает `DynamicTableNotSupported`; для динамических ссылок используйте `QpackSession` или `core.net.http3.qpack.QpackDecoder`.

### Динамическая таблица (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` задаёт потолок в байтах и начинает с `0` активной ёмкости. `set_capacity` отклоняет значения выше `max_capacity` с ошибкой `DynamicTableError.CapacityExceedsSettings`. Каждая запись занимает `name.len() + value.len() + 32` байт. Вытеснение сначала удаляет старейшую запись без ссылок и отказывается вытеснять записи с незакрытыми ссылками потоков. `insert` и `duplicate` возвращают `Result<UInt64, DynamicTableError>` с назначенным абсолютным индексом, который разыскивается через `get_by_absolute`.

## Инструкции потоков кодировщика и декодировщика (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Поток кодировщика (§4.3.1) {#encoder-stream-4-3-1}

| Старшие биты | Инструкция | Ширина префикса |
| :---: | --- | :---: |
| `001` | Set Dynamic Table Capacity | 5 бит |
| `1T` | Insert with Name Reference (`T=1` статическая, `T=0` динамическая) | 6 бит |
| `01H` | Insert with Literal Name (`H=1` Хаффман) | 5 бит |
| `000` | Duplicate existing dynamic entry | 5 бит |

### Поток декодировщика (§4.3.2) {#decoder-stream-4-3-2}

| Старшие биты | Инструкция | Ширина префикса |
| :---: | --- | :---: |
| `1` | Section Acknowledgement (`stream_id`) | 7 бит |
| `01` | Stream Cancellation (`stream_id`) | 6 бит |
| `00` | Insert Count Increment (`delta`) | 6 бит |

## Секции полей (§4.5) {#field-sections-4-5}

Каждая полезная нагрузка `HEADERS` или `PUSH_PROMISE` начинается с префикса из 2 полей:

```text
[Encoded Required Insert Count (8-bit prefix)]
[Sign-bit + Delta Base (7-bit prefix)]
[field lines...]
```

Блок, использующий только статическую таблицу, начинается с `0x00 0x00`. Опкоды строк полей (`T` = статическая, `N` = не индексируется, `H` = Хаффман):

| Старшие биты | Представление строки поля | Префикс |
| :---: | --- | :---: |
| `1T` | Indexed field line | 6 бит |
| `01NT` | Literal field line with name reference | 4 бита |
| `001NH` | Literal field line with literal name | 3 бита |
| `0001` | Indexed field line, post-base | 4 бита |
| `0000N` | Literal field line with post-base name reference | 3 бита |

Например, статические псевдозаголовки `GET https://example.com/` кодируются как `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Кодек Хаффмана (RFC 7541 Приложение B) {#huffman-codec-rfc-7541-appendix-b}

Значения строковых литералов несут ведущий флаг `H` и 7-битную префиксную длину в байтах (имена литералов используют 3-битный префикс длины в строках полей `001NHxxx` и 5-битный префикс в инструкциях кодировщика `01Hxxxxx` `InsertWithLiteralName`). Кодировщик выбирает кодирование Хаффмана только тогда, когда оно строго короче сырых байтов. Декодировщик допускает 0–7 хвостовых бит `1` заполнения EOS и отклоняет полные коды EOS, заполнение длиннее 7 бит или усечённые кодовые слова.

:::note{title="Примечание о нативной компиляции на macOS"}
Интерпретатор выполняет круговое кодирование/декодирование всего 256-байтного алфавита Хаффмана. Нативная AOT-компиляция на macOS в настоящее время останавливается при снижении рабочего массива фиксированного размера в декодировщике.
:::

## API сессии с состоянием (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

Используйте `core.net.h3.qpack.{encode_field_section, decode_field_section}` для секций без состояния над `QpackHeaderField`. Для динамического сжатия с состоянием над значениями HTTP/2 `HeaderField` конструируйте `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` с согласованными ёмкостью таблицы и лимитом заблокированных потоков:

1. Вызовите `encode` на изменяемом `QpackEncoder`, дописывая секцию полей и любые инструкции потока кодировщика в отдельные выходные буферы.
2. Подавайте упорядоченные байты потока кодировщика в `QpackDecoder.feed_encoder_stream` (частичные инструкции буферизуются между вызовами), затем вызовите `decode` с `stream_id` и полной секцией полей.
3. При `DecodeOutput.Blocked` сохраните закодированную секцию и повторите попытку после поступления новых обновлений от кодировщика либо вызовите `cancel_stream` при закрытии потока. Превышение согласованного лимита заблокированных потоков возвращает `BlockedStreamLimitExceeded`.
4. Извлекайте обратную связь декодировщика через `take_decoder_stream` и передавайте её в `feed_decoder_stream` пира, чтобы освобождать активные ссылки на динамическую таблицу.

## См. также {#see-also}

- [Обзор `core.net.h3`](/ru/docs/stdlib/net/http3/) — карта модулей и таблица соответствия.
- [Фреймы HTTP/3](/ru/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` и префиксы потоков QPACK.
- [`core.net.http2`](/ru/docs/stdlib/http2) — HPACK, использующий ту же таблицу Хаффмана RFC 7541.
