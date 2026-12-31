---
sidebar_position: 36
title: "core.protobuf — кодек бинарного формата Protocol Buffers"
description: "Низкоуровневый кодер и потоковый декодер ProtobufCursor для бинарного формата Protocol Buffers с примитивами varint, ZigZag, фиксированной ширины и ограниченными полями с префиксом длины."
status: partial
status_detail: "core-tests/protobuf/wire имеет статус stable, а core-tests/protobuf/error — частичное покрытие (partial) в интерпретаторе; полный паритет нативного AOT продолжает отслеживаться."
locale: "ru"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/ru/docs/stdlib/protobuf"
---

# `core.protobuf` — кодек бинарного формата Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` предоставляет низкоуровневый кодер и потоковый декодер для
[бинарного формата Protocol Buffers](https://protobuf.dev/programming-guides/encoding/)
в **Кольце 5 (domain)**. Модуль даёт сетевые примитивы, необходимые для
построения конвертов gRPC/Connect, взаимодействия с внешними сервисами protobuf
или фрейминга собственных бинарных протоколов без привлечения кодогенерации.

Генерация кода из `.proto`-схем намеренно вынесена за пределы этого модуля —
компонуйте `core.protobuf` напрямую с обычными типами Verum.

## Быстрый старт: кодирование и декодирование сообщения {#quick-start}

В этом примере кодируется сообщение с полями varint, знаковым целым ZigZag,
строкой и fixed64, а затем декодируется с помощью `Cursor` (реэкспортированный
псевдоним для `ProtobufCursor`) с пропуском неизвестных полей:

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

## Выбор примитива бинарного формата protobuf {#choosing-a-protobuf-primitive}

| Задача | Примитив формата | Примечания |
| --- | --- | --- |
| Неотрицательные целые, булевы значения и перечисления (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Компактный varint по основанию 128 (1–10 байт); избегайте при частых отрицательных числах |
| Знаковые целые, где часто встречаются отрицательные значения (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Применяет кодирование ZigZag, чтобы `-1`, `-2`, ... занимали 1 байт вместо 10 |
| 32/64-битные хеши фиксированной ширины, битовые наборы или числа с плавающей точкой IEEE | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Постоянное 4- или 8-байтовое представление в порядке little-endian (`WireType.Fixed32` / `WireType.Fixed64`) |
| Строки UTF-8, массивы байтов, вложенные сообщения или упакованные повторяющиеся поля | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Полезная нагрузка с префиксом длины, ограниченная при декодировании константой `MAX_LENGTH_DELIM` |
| Совместимое с будущими версиями декодирование с неизвестными полями | `cursor.skip(wire_type)` | Пропускает неизвестные номера полей; отклоняет устаревшие группы proto2 с ошибкой `UnsupportedGroup` |
| Человекочитаемые конфигурационные файлы или данные JSON/Base64/hex | [`core.configuration`](/ru/docs/stdlib/configuration) / [`core.encoding`](/ru/docs/stdlib/encoding) | Предпочитайте текстовые/конфигурационные кодеки, когда читаемость без схемы важнее компактности бинарного формата |

## Структура модуля {#module-layout}

| Модуль | Экспорты |
| --- | --- |
| `core.protobuf` | Корневые реэкспорты: `WireType`, `Cursor` (псевдоним `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Модуль, определяющий `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`** и все функции кодера/декодера. |
| `core.protobuf.error` | `ProtobufError` и `DecodeResult<T> is Result<T, ProtobufError>`. |

## Типы данных линии (wire types) и теги {#wire-types-and-tags}

`WireType` моделирует четыре активных типа данных protobuf и явно отклоняет
устаревшие теги групп proto2 (`3` и `4`):

| Проводное значение | Вариант `WireType` | Типы полей Protobuf |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, вложенное сообщение, упакованное повторяющееся поле |
| `3`, `4` | *(отклоняется)* | Устаревшее начало/конец группы proto2 — `WireType.from_u8` возвращает `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(отклоняется)* | `WireType.from_u8` возвращает `ProtobufError.InvalidWireType(b)` |

Методы и вспомогательные функции для тегов:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — вычисляет `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — записывает `tag_value` как varint

Номер поля `0` зарезервирован спецификацией protobuf; `read_tag` отклоняет его
с ошибкой `ProtobufError.InvalidFieldNumber(0)`.

## API кодера {#encoder-api}

Все кодеры добавляют байты в порядке little-endian в `out: &mut List<Byte>`:

| Функция | Сигнатура | Кодирование на линии |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Беззнаковый varint по основанию 128 (1–10 байт). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | 32-битный ZigZag + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | 64-битный ZigZag + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | 4-байтовое целое в little-endian. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | 8-байтовое целое в little-endian. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | Битовое представление IEEE 754 `f32` через `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | Битовое представление IEEE 754 `f64` через `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` или `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Varint длины в байтах + сырые байты UTF-8. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Varint длины в байтах + сырые байты. |

Также экспортируются чистые функции преобразования ZigZag:

- `encode_zigzag_32(n: Int32) -> UInt32` и `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` и `decode_zigzag_64(n: UInt64) -> Int64`

## Функции декодера без состояния {#stateless-decoder-functions}

Каждый низкоуровневый декодер принимает `buf: &[Byte]` и байтовое смещение
`pos: Int`, возвращая `Result<(T, Int), ProtobufError>` с декодированным
значением и обновлённой позицией курсора:

| Функция | Сигнатура | Валидация |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Ограничено 10 байтами; отклоняет биты переполнения в 10-м байте (`(b & 0x7F) > 1`) с ошибкой `ProtobufError.VarintOverflow`, чтобы неканонические кодировки не могли создавать псевдонимы значений `UInt64`. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + 32-битное декодирование ZigZag. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + 64-битное декодирование ZigZag. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | Чтение 4 байт в little-endian; `UnexpectedEof`, если осталось меньше 4 байт. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Чтение 8 байт в little-endian; `UnexpectedEof`, если осталось меньше 8 байт. |

:::note{title="Функции read_float32 / read_float64 пока отсутствуют"}
`core.protobuf.wire` предоставляет `write_float32` и `write_float64`, но
соответствующие читатели `read_float32` и `read_float64` в настоящее время не
предоставлены. Декодируйте поля IEEE 754 float/double, считывая сырой битовый
шаблон через `read_fixed32` или `read_fixed64` (либо `Cursor.read_fixed32` /
`Cursor.read_fixed64`) и преобразуя биты в вызывающем коде.
:::

## Потоковый читатель — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (реэкспортируется в `core.protobuf` как `Cursor`) владеет
скопированным `buf: List<Byte>` и отслеживает `pos: Int`. **Оба поля `buf` и
`pos` приватны** — отслеживайте прогресс курсора через `position()` и
`at_end()`, а вложенные срезы читайте через `read_length_delim_view()`.

```verum
// Определено в core.protobuf.wire (поля приватные):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Метод | Сигнатура | Поведение |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Копирует `buf` во внутренний `List<Byte>` (`List.from_slice(buf)`), начиная с `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true`, когда `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Текущее смещение в байтах от начала буфера. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Декодирует varint тега, проверяет тип данных линии, отклоняет номер поля `0`. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Читает беззнаковый 64-битный varint. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Читает знаковый varint в кодировке ZigZag. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Читает 4-байтовое или 8-байтовое целое в little-endian. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Читает varint (`0` — `false`, ненулевое — `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Проверяет длину по `MAX_LENGTH_DELIM` и границам буфера, сдвигает `pos` и возвращает смещения `(start, len)` без выделения копии. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Читает срез с префиксом длины и проверяет UTF-8 (`InvalidUtf8` при некорректных байтах). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Читает срез с префиксом длины во владеющий `List<Byte>`. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Пропускает одно поле заданного типа данных линии. |

### Предел безопасности от враждебных входов (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` равен **`32 * 1024 * 1024`** (32 МиБ) и
должен импортироваться из `core.protobuf.wire` (не реэкспортируется в корне
`core.protobuf`). `read_length_delim_view` защищает от атак исчерпания памяти
(OOM) и целочисленного переполнения в три уровня:

1. Отклоняет длины в потоке, превышающие `Int.MAX` (возвращает `LengthTooLarge` с `declared: -1` и `limit: MAX_LENGTH_DELIM`).
2. Отклоняет длины, превышающие `MAX_LENGTH_DELIM`, до любого выделения памяти (возвращает `LengthTooLarge`).
3. Проверяет `pos + len` на переполнение и выход за границы буфера (возвращает `InvalidLength`).

## Вложенные сообщения и пересылка неизвестных полей {#embedded-messages-and-unknown-field-forwarding}

Поскольку поля буфера и смещения в `ProtobufCursor` приватны, сохраняйте
исходный срез `wire: &[Byte]` рядом с `cursor` при декодировании вложенных
сообщений или побайтовом сохранении неизвестных полей:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Декодирует вложенное сообщение с префиксом длины без предварительного копирования среза.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Пересылает неизвестное поле без изменений в исходящий буфер protobuf.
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

## Модель ошибок {#error-model}

`ProtobufError` реализует `Display`, `Debug`, `PartialEq` и `Eq`, а
`DecodeResult<T>` является синонимом `Result<T, ProtobufError>`:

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

| Вариант | Полезная нагрузка | Когда возвращается |
| --- | --- | --- |
| `UnexpectedEof` | *(нет)* | Вход оборвался посреди тега, varint или поля фиксированной ширины. |
| `VarintOverflow` | *(нет)* | Varint превысил 10 байт или нёс недопустимые старшие биты в 10-м байте. |
| `InvalidWireType` | `(UInt8)` | Младшие 3 бита тега оказались вне `{0, 1, 2, 3, 4, 5}` (а именно `6` или `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | Полезная нагрузка с префиксом длины выходит за оставшиеся байты буфера. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | Объявленная длина превышает `MAX_LENGTH_DELIM` (32 МиБ) или `Int.MAX`. |
| `InvalidUtf8` | *(нет)* | `read_string` встретил недопустимые байты UTF-8. |
| `InvalidFieldNumber` | `(UInt64)` | Тег декодировался в зарезервированный номер поля `0`. |
| `UnsupportedGroup` | *(нет)* | Устаревший тип группы proto2 `3` или `4`. |

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Только корневые реэкспорты. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — варианты `ProtobufError`, матрица равенства, `Display` и `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, канонические 10-байтовые varint, ZigZag, поля фиксированной ширины, `ProtobufCursor`, `MAX_LENGTH_DELIM` и `skip` в интерпретаторе. |

## См. также {#see-also}

- [`core.encoding`](/ru/docs/stdlib/encoding) — кодеки JSON, Base64, hex и автономный varint.
- [`core.net` / HTTP/2](/ru/docs/stdlib/http2) — фрейминг HTTP/2, используемый под gRPC и Connect.
- [`core.compress`](/ru/docs/stdlib/compress) — сжатие сообщений gzip и Zstd.
