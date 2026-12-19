---
title: "core.protobuf — кодек дротового формату Protocol Buffers"
description: "Низькорівневий кодер і декодер для канонічного дротового формату Protocol Buffers (google.protobuf). Кодування тегів, varint, фіксованої довжини та з префіксом довжини з потоковим читачем Cursor і помічниками безкопійного перегляду."
status: regression-only
locale: "uk"
canonicalId: "stdlib/protobuf"
canonicalSha256: "8a65d14896bc9c90"
slug: "/uk/docs/stdlib/protobuf"
---

# `core.protobuf` — кодек дротового формату Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

Низькорівневий кодер і декодер для канонічного дротового формату Protocol
Buffers. Достатній для ручного конструювання макетів повідомлень для клієнтів
і серверів gRPC або Connect, для інтеграції із зовнішніми сервісами, що
спілкуються через protobuf, або для реалізації спеціалізованих бінарних
протоколів, які повторно використовують словник фреймінгу varint / з префіксом
довжини.

Генерація коду за схемами (з файлів `.proto`) є окремим розширенням на базі
метапрограмування; цей модуль свідомо залишається на дротовому рівні, щоб
викликачі могли компонувати його з будь-яким алгебраїчним типом даних на свій
вибір.

## Відповідність специфікації {#spec-alignment}

| Аспект | Джерело |
|--------|---------|
| Дротовий формат | [Специфікація дротового формату Google Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) |
| Кодування Varint | Little-endian за основою 128; старший біт (MSB) = біт продовження |
| Кодування ZigZag для знакових цілих | `(n << 1) ^ (n >> 31)` (32-біт), `(n << 1) ^ (n >> 63)` (64-біт) |
| Fixed32 / Fixed64 | `bitcast` IEEE 754 для `float` / `double`; little-endian |
| З префіксом довжини (length-delimited) | Префікс довжини varint, далі `len` сирих байтів |
| Дротові типи груп (3, 4) | Відхиляються — лише для proto2, оголошені застарілими в специфікації |

## Структура модуля {#module-layout}

| Підмодуль | Призначення |
|-----------|-------------|
| `core.protobuf.wire` | `WireType`, кодеки varint / ZigZag / fixed / length-delim, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Дротові типи {#wire-types}

| Дротове значення | Варіант | Для чого використовується |
|------------------|---------|---------------------------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, вбудоване повідомлення, упаковані повторювані поля |
| 3 | *(немає варіанта — відхилено)* | початок групи proto2; `WireType` його не моделює, і `WireType.from_u8` повертає `ProtobufError.UnsupportedGroup` |
| 4 | *(немає варіанта — відхилено)* | кінець групи proto2; так само як вище |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Кодування тегів {#tag-encoding}

Тег — це varint, що дорівнює `(field_number << 3) | wire_type`:

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

Номер поля `0` зарезервовано (декодування відхиляє його з помилкою
`ProtobufError.InvalidFieldNumber(0)`).

## API кодера {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

Правила:

- `write_string` / `write_bytes` додають попереду varint довжини, а потім
  дописують сирі байти (без повторної валідації UTF-8 при записі — поверхня
  `Text` гарантує UTF-8 за побудовою).
- `write_float32` / `write_float64` записують бітовий патерн IEEE 754 через
  `to_bits` + `write_fixed32 / _64` — без псевдонімінгу та без проміжного
  перетворення через `Text`.
- Компонування повного повідомлення виконується строго як тег-потім-вміст:

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## Кодування ZigZag для знакових varint {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Реалізовано чотирма чистими допоміжними функціями:

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` компонують `encode_zigzag_*` із `write_varint`;
`read_sint32` / `read_sint64` компонують обернені операції.

## API декодера (низькорівневе) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Кожна функція повертає `(decoded_value, new_pos)`, щоб викликачі могли
ланцюжком читати з того самого буфера без ручного керування явною змінною
позиції. Різниця `new_pos - pos` дорівнює кількості прочитаних байтів.

## Потоковий читач — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // пересилати невідомі поля
    }
}
```

Довідник методів `Cursor`:

| Метод | Повертає |
|-------|----------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | декодоване ціле число |
| `read_fixed32` / `read_fixed64` | декодоване у форматі little-endian |
| `read_bool()` | `Bool` із varint (`0` ↔ `false`, ненульове ↔ `true`) |
| `read_string()` | провалідований UTF-8 `Text` (дає `InvalidUtf8` на некоректних даних) |
| `read_bytes()` | власний `List<Byte>` |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — безкопійний зріз у `buf` |
| `skip(wire_type)` | просувається повз поле невідомої структури |
| `at_end()` | `Bool` — `true`, коли `pos == buf.len()` |

Форма `read_length_delim_view` є критичним для продуктивності шляхом для
безкопійних декодерів gRPC / Connect — викликачі роблять зріз безпосередньо у
вхідний буфер замість алокації нового `List<Byte>`.

## Модель помилок {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| Варіант | Коли виникає |
|---------|--------------|
| `UnexpectedEof` | Читач досяг кінця буфера посередині поля |
| `VarintOverflow` | Ланцюжок байтів продовження varint перевищив 10 байтів (обмеження специфікації) |
| `InvalidWireType { bits }` | Молодші 3 біти не належать множині `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | Задекларована довжина в префіксі > залишку буфера |
| `InvalidUtf8` | `read_string` не пройшов валідацію скалярних значень Unicode |
| `InvalidFieldNumber(0)` | Номер поля 0 (зарезервований специфікацією) |
| `UnsupportedGroup` | Дротовий тип 3 або 4 (застарілі групи proto2) |

## Примітки щодо продуктивності {#performance-notes}

- Читання / запис varint — це щільний цикл, обмежений 10 байтами (обмеження
  специфікації, що запобігає переповненню `UInt64`). `VarintOverflow`
  спрацьовує, якщо зловмисні дані тримають біт продовження встановленим після
  10 байтів.
- Читання / запис фіксованої ширини — це одиничні little-endian завантаження /
  збереження; на x86-64 вони компілюються в `MOV` (шлях AOT) або в 4/8-байтове
  `memcpy` (інтерпретатор).
- `read_length_delim_view` повертає пари `(offset, len)`, щоб викликач міг
  отримати зріз вхідного буфера без копіювання — це гарячий шлях для
  безкопійного gRPC.
- Валідація UTF-8 у `read_string` використовує той самий ДКА (DFA), що й
  `core.text.text.from_utf8`; для валідного ASCII діє швидкий шлях.

## Пересилання невідомих полів {#unknown-field-forwarding}

Сервер gRPC, що реалізує версію схеми N, повинен пересилати невідомі поля зі
вхідних запитів незмінними до вищестоящих (upstream) сервісів. Виклик
`Cursor.skip(wire_type)` просувається повз довільне поле без інспектування його
вмісту — у поєднанні з фіксацією діапазону буфера це дає змогу викликачеві
повторно записати сирі невідомі байти у відповідь.

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## Див. також {#see-also}

- [`stdlib/encoding`](/uk/docs/stdlib/encoding) — кодеки JSON / CBOR /
  MessagePack / Base64 / varint, коли дротовим форматом є не protobuf.
- [`stdlib/http2`](/uk/docs/stdlib/http2) — транспорт, поверх якого працюють
  gRPC / Connect.
- [Посібник Google із мови protobuf](https://protobuf.dev/programming-guides/proto3/)
  щодо угод `.proto`-схем.
