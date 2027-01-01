---
sidebar_position: 3
title: "Стиснення заголовків QPACK (RFC 9204)"
description: "Статична та динамічна таблиці, кодування цілих чисел із префіксом, кодек Гаффмана, інструкції потоків кодувальника й декодувальника та API секцій полів."
status: partial
status_detail: "Сесійні адаптери core.net.http3.qpack стабільні в core-tests/net/http3/qpack, а гранулярні набори core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} мають часткове покриття в інтерпретаторі; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/uk/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK адаптує HPACK для невпорядкованих потоків QUIC у HTTP/3. Замість того, щоб змінювати динамічну таблицю безпосередньо всередині блоків заголовків запитів, QPACK ізолює оновлення таблиці в окремі односпрямовані потоки *кодувальника* (encoder) та *декодувальника* (decoder), уникаючи блокування черги (head-of-line blocking) між незалежними запитами.

## Швидкий старт {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Шукаємо канонічний статичний запис із додатка A RFC 9204 (:method: GET = індекс 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Кодуємо та декодуємо безстанову секцію полів QPACK (RIC = 0, Delta Base = 0).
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

## Структура підмодулів (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Модуль | Роль |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204, додаток A — 99 статичних записів (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Динамічна таблиця з обмеженням у байтах та витісненням найстаріших записів із відстеженням посилань |
| `core.net.h3.qpack.integer` | Кодек цілих чисел із префіксом (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Канонічний кодувальник і декодувальник Гаффмана з RFC 7541, додаток B |
| `core.net.h3.qpack.encoder` | Безстановий кодувальник секцій полів (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Декодувальник секцій полів і `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Кодеки інструкцій потоку кодувальника та потоку декодувальника |
| `core.net.h3.qpack.session` | Становий `QpackSession`, що координує динамічне кодування (`encode_stream`) та обидва потоки керування |

## Цілі числа з префіксом (§4.1.1) {#prefixed-integers-4-1-1}

Цілі числа упаковуються в молодші `N` бітів байта опкоду, переходячи в 7-бітні байти продовження (зі встановленим старшим бітом), коли `value >= 2^N - 1`:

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

Приклади з 5-бітним префіксом:

| Значення | Мережеві байти |
| ---: | --- |
| `10` | `0x0A` (опкод `0x00`) |
| `31` | `0x1F 0x00` (вбудований максимум + нульове продовження) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (опкод `0xC0`) |

## Статична та динамічна таблиці (§3.2) {#static-and-dynamic-tables-3-2}

### Статична таблиця (`static_table`) {#static-table-statictable}

99 незмінних записів (`0..=98`), зокрема `:authority` (`0`), `:path: /` (`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`), `:status: 200` (`25`), `:status: 500` (`71`) та `user-agent` (`95`).

Використовуйте `core.net.h3.qpack.static_table.get(index)` для читання запису. Статичне індексоване поле з індексом `>= 99` повертає `QpackDecodeError.InvalidIndex(index)`. Передавання динамічного індексованого поля до безстанового `decode_field_section` повертає `DynamicTableNotSupported`; для динамічних посилань використовуйте `QpackSession` або `core.net.http3.qpack.QpackDecoder`.

### Динамічна таблиця (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` задає стелю в байтах і починає з активною місткістю `0`. `set_capacity` відхиляє значення понад `max_capacity` із `DynamicTableError.CapacityExceedsSettings`. Кожен запис коштує `name.len() + value.len() + 32` байтів. Витіснення видаляє спершу найстаріший запис без посилань і відмовляється витісняти записи, на які все ще є незавершені посилання потоків. `insert` та `duplicate` повертають `Result<UInt64, DynamicTableError>`, що містить призначений абсолютний індекс, пошук за яким виконується через `get_by_absolute`.

## Інструкції потоків кодувальника та декодувальника (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Потік кодувальника (§4.3.1) {#encoder-stream-4-3-1}

| Старші біти | Інструкція | Ширина префікса |
| :---: | --- | :---: |
| `001` | Set Dynamic Table Capacity | 5 бітів |
| `1T` | Insert with Name Reference (`T=1` статична, `T=0` динамічна) | 6 бітів |
| `01H` | Insert with Literal Name (`H=1` Гаффман) | 5 бітів |
| `000` | Duplicate наявного динамічного запису | 5 бітів |

### Потік декодувальника (§4.3.2) {#decoder-stream-4-3-2}

| Старші біти | Інструкція | Ширина префікса |
| :---: | --- | :---: |
| `1` | Section Acknowledgement (`stream_id`) | 7 бітів |
| `01` | Stream Cancellation (`stream_id`) | 6 бітів |
| `00` | Insert Count Increment (`delta`) | 6 бітів |

## Секції полів (§4.5) {#field-sections-4-5}

Кожне корисне навантаження `HEADERS` або `PUSH_PROMISE` починається з префікса з 2 полів:

```text
[Encoded Required Insert Count (8-бітний префікс)]
[Sign-bit + Delta Base (7-бітний префікс)]
[рядки полів...]
```

Блок лише зі статичними полями починається з `0x00 0x00`. Опкоди рядків полів (`T` = статичне, `N` = ніколи не індексується, `H` = Гаффман):

| Старші біти | Подання рядка поля | Префікс |
| :---: | --- | :---: |
| `1T` | Індексований рядок поля | 6 бітів |
| `01NT` | Буквальний рядок поля з посиланням на ім’я | 4 біти |
| `001NH` | Буквальний рядок поля з буквальним іменем | 3 біти |
| `0001` | Індексований рядок поля після бази (post-base) | 4 біти |
| `0000N` | Буквальний рядок поля з посиланням на ім’я після бази | 3 біти |

Наприклад, статичні псевдозаголовки `GET https://example.com/` кодуються як `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Кодек Гаффмана (RFC 7541, додаток B) {#huffman-codec-rfc-7541-appendix-b}

Значення рядкових літералів несуть початковий прапорець `H` і 7-бітну довжину в байтах із префіксом (буквальні імена використовують 3-бітний префікс довжини в рядках полів `001NHxxx` та 5-бітний префікс в інструкціях кодувальника `01Hxxxxx` `InsertWithLiteralName`). Кодувальник обирає кодування Гаффмана лише тоді, коли воно суворо коротше за сирі байти. Декодувальник приймає 0–7 завершальних бітів `1` доповнення EOS та відхиляє повні коди EOS, доповнення довше за 7 бітів або урізані кодові слова.

:::note{title="Примітка щодо нативної компіляції на macOS"}
Інтерпретатор проходить повний цикл для всього 256-байтного алфавіту Гаффмана. Нативна компіляція AOT на macOS наразі зупиняється під час пониження робочого масиву фіксованого розміру в декодувальнику.
:::

## Становий сесійний API (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

Використовуйте `core.net.h3.qpack.{encode_field_section, decode_field_section}` для безстанових секцій поверх `QpackHeaderField`. Для станового динамічного стиснення поверх значень `HeaderField` HTTP/2 конструюйте `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` з узгодженою місткістю таблиці та лімітом заблокованих потоків:

1. Викличте `encode` на змінюваному `QpackEncoder`, дописуючи секцію полів і будь-які інструкції потоку кодувальника до окремих вихідних буферів.
2. Подайте впорядковані байти потоку кодувальника до `QpackDecoder.feed_encoder_stream` (неповні інструкції буферизуються між викликами), а потім викличте `decode` із `stream_id` та повною секцією полів.
3. При `DecodeOutput.Blocked` збережіть закодовану секцію і повторіть спробу після надходження нових оновлень кодувальника, або викличте `cancel_stream`, якщо відмовляєтеся від потоку. Перевищення узгодженого ліміту заблокованих потоків повертає `BlockedStreamLimitExceeded`.
4. Вичерпайте зворотний зв’язок декодувальника через `take_decoder_stream` і подайте його до `feed_decoder_stream` віддаленої сторони, щоб можна було звільнити активні посилання на динамічну таблицю.

## Див. також {#see-also}

- [Огляд `core.net.h3`](/uk/docs/stdlib/net/http3/) — мапа модулів і таблиця відповідності.
- [Кадри HTTP/3](/uk/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` та префікси потоків QPACK.
- [`core.net.http2`](/uk/docs/stdlib/http2) — HPACK, що спільно використовує таблицю Гаффмана RFC 7541.
