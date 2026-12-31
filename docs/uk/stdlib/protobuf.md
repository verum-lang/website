---
sidebar_position: 36
title: "core.protobuf — кодек дротового формату Protocol Buffers"
description: "Низькорівневий кодер дротового формату Protocol Buffers і потоковий декодер ProtobufCursor із примітивами varint, ZigZag, фіксованої ширини та обмеженими полями з префіксом довжини."
status: partial
status_detail: "core-tests/protobuf/wire має статус stable, а core-tests/protobuf/error — часткове покриття (partial) в інтерпретаторі; повний паритет із нативним AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/uk/docs/stdlib/protobuf"
---

# `core.protobuf` — кодек дротового формату Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` надає низькорівневий кодер і потоковий декодер для
[дротового формату Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) у **Кільці 5 (domain)**.
Він дає дротові примітиви, потрібні для побудови обгорток gRPC/Connect,
взаємодії із зовнішніми сервісами protobuf або фреймінгу власних бінарних протоколів
без залучення генерації коду.

Генерація коду за схемами з файлів `.proto` свідомо винесена за межі цього модуля —
компонуйте `core.protobuf` безпосередньо зі звичайними типами Verum.

## Швидкий старт: кодування й декодування повідомлення {#quick-start}

Цей приклад кодує повідомлення з полями varint, знаковим цілим ZigZag, рядком і fixed64, а потім декодує його за допомогою `Cursor` (реекспортований псевдонім для `ProtobufCursor`), пропускаючи невідомі поля:

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## Вибір дротового примітива protobuf {#choosing-a-protobuf-primitive}

| Потреба | Дротовий примітив | Примітки |
| --- | --- | --- |
| Невід'ємні цілі, булеві значення та перелічення (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Компактний varint за основою 128 (1–10 байтів); уникайте для частих від'ємних чисел |
| Знакові цілі, де часто трапляються від'ємні значення (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Застосовує кодування ZigZag, щоб `-1`, `-2`, ... кодувалися в 1 байт замість 10 |
| 32/64-бітні хеші фіксованої ширини, бітові набори або числа з рухомою комою IEEE | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Стала 4- або 8-байтова розкладка little-endian (`WireType.Fixed32` / `WireType.Fixed64`) |
| Рядки UTF-8, бінарні блоки байтів, вкладені повідомлення або упаковані повторювані поля | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Корисне навантаження з префіксом довжини, обмежене під час декодування константою `MAX_LENGTH_DELIM` |
| Прямосумісне декодування з невідомими полями | `cursor.skip(wire_type)` | Пропускає невідомі номери полів; відхиляє застарілі групи proto2 помилкою `UnsupportedGroup` |
| Людиночитані файли конфігурації або дані JSON/Base64/hex | [`core.configuration`](/uk/docs/stdlib/configuration) / [`core.encoding`](/uk/docs/stdlib/encoding) | Обирайте текстові/конфігураційні кодеки, коли читаність без схеми важливіша за компактність дротового формату |

## Структура модуля {#module-layout}

| Модуль | Експорти |
| --- | --- |
| `core.protobuf` | Кореневі реекспорти: `WireType`, `Cursor` (псевдонім `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Визначальний модуль для `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`** та всіх функцій кодера/декодера. |
| `core.protobuf.error` | `ProtobufError` і `DecodeResult<T> is Result<T, ProtobufError>`. |

## Дротові типи та теги {#wire-types-and-tags}

`WireType` моделює чотири активні дротові типи protobuf і явно відхиляє застарілі теги груп proto2 (`3` і `4`):

| Дротове значення | Варіант `WireType` | Типи полів Protobuf |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, вкладене повідомлення, упаковане повторюване поле |
| `3`, `4` | *(відхиляється)* | Застарілий початок/кінець групи proto2 — `WireType.from_u8` повертає `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(відхиляється)* | `WireType.from_u8` повертає `ProtobufError.InvalidWireType(b)` |

Методи та помічники для тегів:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — обчислює `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — записує `tag_value` як varint

Номер поля `0` зарезервований специфікацією protobuf; `read_tag` відхиляє його помилкою `ProtobufError.InvalidFieldNumber(0)`.

## API кодера {#encoder-api}

Усі кодери дописують байти в порядку little-endian до `out: &mut List<Byte>`:

| Функція | Сигнатура | Дротове кодування |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Беззнаковий varint за основою 128 (1–10 байтів). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | 32-бітний ZigZag + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | 64-бітний ZigZag + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | 4-байтове ціле у little-endian. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | 8-байтове ціле у little-endian. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | Бітовий шаблон IEEE 754 `f32` через `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | Бітовий шаблон IEEE 754 `f64` через `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` або `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Varint довжини в байтах + сирі байти UTF-8. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Varint довжини в байтах + сирі байти. |

Також експортуються чисті функції перетворення ZigZag:

- `encode_zigzag_32(n: Int32) -> UInt32` і `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` і `decode_zigzag_64(n: UInt64) -> Int64`

## Функції декодера без стану {#stateless-decoder-functions}

Кожен низькорівневий декодер приймає `buf: &[Byte]` і байтовий зсув `pos: Int`, повертаючи `Result<(T, Int), ProtobufError>` із декодованим значенням та оновленою позицією курсора:

| Функція | Сигнатура | Валідація |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Обмежено 10 байтами; відхиляє біти переповнення 10-го байта (`(b & 0x7F) > 1`) помилкою `ProtobufError.VarintOverflow`, щоб неканонічні кодування не створювали псевдонімів значень `UInt64`. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + 32-бітне декодування ZigZag. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + 64-бітне декодування ZigZag. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | 4-байтове читання у little-endian; `UnexpectedEof`, якщо залишилося менше 4 байтів. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 8-байтове читання у little-endian; `UnexpectedEof`, якщо залишилося менше 8 байтів. |

:::note{title="Помічників read_float32 / read_float64 ще немає"}
`core.protobuf.wire` надає `write_float32` і `write_float64`, але відповідні читачі `read_float32` і `read_float64` наразі відсутні. Декодуйте поля IEEE 754 float/double, зчитуючи сирий бітовий шаблон за допомогою `read_fixed32` або `read_fixed64` (чи `Cursor.read_fixed32` / `Cursor.read_fixed64`) і перетворюючи біти у коді викликача.
:::

## Потоковий читач — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (реекспортований у `core.protobuf` як `Cursor`) володіє скопійованим `buf: List<Byte>` і відстежує `pos: Int`. **Обидва поля `buf` і `pos` є приватними** — інспектуйте просування курсора через `position()` і `at_end()`, а вкладені зрізи читайте через `read_length_delim_view()`.

```verum
// Визначено в core.protobuf.wire (поля є приватними):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Метод | Сигнатура | Поведінка |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Копіює `buf` у внутрішній `List<Byte>` (`List.from_slice(buf)`), починаючи з `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true`, коли `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Поточний байтовий зсув від початку буфера. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Декодує varint тега, перевіряє дротовий тип, відхиляє номер поля `0`. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Читає беззнаковий 64-бітний varint. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Читає знаковий varint ZigZag. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Читає 4-байтове або 8-байтове ціле у little-endian. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Читає varint (`0` — `false`, ненульове — `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Перевіряє довжину відносно `MAX_LENGTH_DELIM` і меж буфера, просуває `pos` і повертає зсуви `(start, len)` без виділення копії. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Читає зріз із префіксом довжини та перевіряє UTF-8 (`InvalidUtf8` за невалідних байтів). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Читає зріз із префіксом довжини у `List<Byte>` у власності. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Пропускає одне поле заданого дротового типу. |

### Обмеження безпеки для ворожих вхідних даних (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` дорівнює **`32 * 1024 * 1024`** (32 МіБ) і має монтуватися з `core.protobuf.wire` (не реекспортується на корені `core.protobuf`). `read_length_delim_view` захищає від вичерпання пам'яті (OOM) і переповнення цілих у три рівні:

1. Відхиляє дротові довжини, що перевищують `Int.MAX` (повертає `LengthTooLarge` із `declared: -1` і `limit: MAX_LENGTH_DELIM`).
2. Відхиляє дротові довжини, що перевищують `MAX_LENGTH_DELIM`, ще до будь-якого виділення пам'яті (повертає `LengthTooLarge`).
3. Перевіряє `pos + len` на циклічне переповнення та вихід за межі буфера (повертає `InvalidLength`).

## Вкладені повідомлення та пересилання невідомих полів {#embedded-messages-and-unknown-field-forwarding}

Оскільки поля буфера та зсуву у `ProtobufCursor` приватні, зберігайте початковий зріз `wire: &[Byte]` поруч із `cursor`, коли декодуєте вкладені повідомлення або побайтово зберігаєте невідомі поля:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Декодування вкладеного повідомлення з префіксом довжини без попереднього копіювання його зрізу.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Дослівне пересилання невідомого поля до вихідного буфера protobuf.
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## Модель помилок {#error-model}

`ProtobufError` реалізує `Display`, `Debug`, `PartialEq` та `Eq`, а `DecodeResult<T>` — це `Result<T, ProtobufError>`:

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| Варіант | Корисне навантаження | Коли повертається |
| --- | --- | --- |
| `UnexpectedEof` | *(немає)* | Вхід закінчився посеред тега, varint або поля фіксованої довжини. |
| `VarintOverflow` | *(немає)* | Varint перевищив 10 байтів або містив неприпустимі старші біти в 10-му байті. |
| `InvalidWireType` | `(UInt8)` | Молодші 3 біти тега опинилися поза `{0, 1, 2, 3, 4, 5}` (зокрема `6` або `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | Корисне навантаження з префіксом довжини виходить за межі решти байтів буфера. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | Оголошена довжина перевищує `MAX_LENGTH_DELIM` (32 МіБ) або `Int.MAX`. |
| `InvalidUtf8` | *(немає)* | `read_string` натрапив на невалідні байти UTF-8. |
| `InvalidFieldNumber` | `(UInt64)` | Тег декодувався у зарезервований номер поля `0`. |
| `UnsupportedGroup` | *(немає)* | Застарілий дротовий тип групи proto2 `3` або `4`. |

## Статус {#status}

| Файл | Статус | Примітки |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Лише кореневі реекспорти. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — варіанти `ProtobufError`, матриця рівності, `Display` і `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, канонічні 10-байтові varint, ZigZag, фіксована ширина, `ProtobufCursor`, `MAX_LENGTH_DELIM` та `skip` в інтерпретаторі. |

## Див. також {#see-also}

- [`core.encoding`](/uk/docs/stdlib/encoding) — JSON, Base64, hex та автономні кодеки varint.
- [`core.net` / HTTP/2](/uk/docs/stdlib/http2) — фреймінг HTTP/2, що лежить під gRPC і Connect.
- [`core.compress`](/uk/docs/stdlib/compress) — стиснення повідомлень gzip і Zstd.
