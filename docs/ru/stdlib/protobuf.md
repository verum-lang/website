---
title: "core.protobuf — кодек бинарного формата Protocol Buffers"
description: "Низкоуровневый кодер / декодер канонического бинарного формата Protocol Buffers (Google google.protobuf). Кодирование тегов / varint / чисел фиксированной ширины / полей с префиксом длины, потоковый читатель Cursor и вспомогательные функции zero-copy представлений."
status: regression-only
locale: "ru"
canonicalId: "stdlib/protobuf"
canonicalSha256: "8a65d14896bc9c90"
slug: "/ru/docs/stdlib/protobuf"
---

# `core.protobuf` — кодек бинарного формата Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

Низкоуровневый кодер / декодер канонического бинарного формата Protocol
Buffers. Достаточен для ручного построения схем сообщений для клиентов и
серверов gRPC или Connect, интеграции с внешними сервисами, использующими
protobuf, или реализации специализированных бинарных протоколов, переиспользующих
словарь фрейминга varint / с префиксом длины.

Генерация кода по схемам (из файлов `.proto`) — это отдельная задача
метапрограммирования; данный модуль намеренно остаётся на уровне
сетевого представления, чтобы вызывающая сторона могла компоновать его с любыми АТД по
своему выбору.

## Соответствие спецификации {#spec-alignment}

| Область | Источник |
|---------|----------|
| Бинарный формат | [Спецификация бинарного формата Google Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) |
| Кодирование varint | Little-endian по основанию 128; старший бит = бит продолжения |
| Знаковое кодирование ZigZag | `(n << 1) ^ (n >> 31)` (32-бит), `(n << 1) ^ (n >> 63)` (64-бит) |
| Fixed32 / Fixed64 | `bitcast` по IEEE 754 для `float` / `double`; little-endian |
| С префиксом длины (length-delimited) | Длина в формате varint, затем `len` сырых байтов |
| Типы групп (3, 4) | Отклоняются — только proto2, признаны устаревшими в спецификации |

## Структура модуля {#module-layout}

| Подмодуль | Назначение |
|-----------|------------|
| `core.protobuf.wire` | `WireType`, кодеки varint / ZigZag / fixed / length-delim, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Типы проволочного формата {#wire-types}

| Значение в потоке | Вариант | Используется для |
|-------------------|---------|------------------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, вложенное сообщение, упакованный массив (packed repeat) |
| 3 | *(варианта нет — отклоняется)* | начало группы proto2; `WireType` не моделирует его, и `WireType.from_u8` отвечает `ProtobufError.UnsupportedGroup` |
| 4 | *(варианта нет — отклоняется)* | конец группы proto2; аналогично |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Кодирование тегов {#tag-encoding}

Тег — это varint, равный `(field_number << 3) | wire_type`:

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

Номер поля `0` зарезервирован (декодирование отклоняет его с ошибкой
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

- `write_string` / `write_bytes` записывают впереди длину в формате varint, а затем добавляют
  сырые байты (без повторной проверки UTF-8 при записи — интерфейс `Text`
  гарантирует валидность UTF-8 по построению).
- `write_float32` / `write_float64` выводят битовое представление IEEE 754
  через `to_bits` + `write_fixed32 / _64` — без алиасинга и без промежуточного
  преобразования через `Text`.
- Сборка полного сообщения выполняется строго в порядке «тег, затем полезная нагрузка»:

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## Знаковое кодирование ZigZag-varint {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Реализовано четырьмя чистыми вспомогательными функциями:

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` компонуют `encode_zigzag_*` с
`write_varint`; `read_sint32` / `read_sint64` выполняют обратную композицию.

## API декодера (низкоуровневый) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Каждая функция возвращает `(decoded_value, new_pos)`, чтобы вызывающая сторона могла
цепочкой выполнять чтения из того же буфера без ручного управления переменной
позиции. `new_pos - pos` — количество потреблённых байтов.

## Потоковый читатель — `Cursor` {#streaming-reader-cursor}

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
        (_, wt)                   => cursor.skip(wt)?,   // проброс неизвестных полей
    }
}
```

Справочник методов `Cursor`:

| Метод | Возвращает |
|-------|------------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | декодированное целое число |
| `read_fixed32` / `read_fixed64` | декодированное в порядке little-endian |
| `read_bool()` | `Bool` из varint (`0` ↔ `false`, ненулевое ↔ `true`) |
| `read_string()` | проверенный на UTF-8 `Text` (даёт `InvalidUtf8` при некорректном вводе) |
| `read_bytes()` | собственный `List<Byte>` |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — zero-copy представление в `buf` |
| `skip(wire_type)` | пропускает поле неизвестной формы |
| `at_end()` | `Bool` — истина, когда `pos == buf.len()` |

Форма `read_length_delim_view` — критический по производительности путь
для zero-copy декодеров gRPC / Connect: вызывающая сторона делает срез непосредственно
исходного буфера вместо выделения нового `List<Byte>`.

## Модель ошибок {#error-model}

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

| Вариант | Когда возникает |
|---------|-----------------|
| `UnexpectedEof` | Читатель достиг конца буфера посреди поля |
| `VarintOverflow` | Цепочка продолжения varint превысила 10 байтов (ограничение спецификации) |
| `InvalidWireType { bits }` | Младшие 3 бита не входят в `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | Префикс длины превышает остаток буфера |
| `InvalidUtf8` | `read_string` не прошёл проверку скалярных значений Unicode |
| `InvalidFieldNumber(0)` | Номер поля 0 (зарезервирован спецификацией) |
| `UnsupportedGroup` | Проволочный тип 3 или 4 (устаревшие группы proto2) |

## Замечания по производительности {#performance-notes}

- Чтение / запись varint — плотный цикл, ограниченный 10 байтами (лимит спецификации,
  предотвращающий переполнение `UInt64`). Ошибка `VarintOverflow` срабатывает, если
  вредоносный ввод оставляет бит продолжения установленным дольше 10 байтов.
- Чтения / записи фиксированной ширины выполняются как одиночные little-endian загрузки / сохранения;
  на x86-64 они компилируются в `MOV` (AOT-путь) или 4/8-байтный `memcpy`
  (интерпретатор).
- `read_length_delim_view` возвращает пары `(offset, len)`, чтобы
  вызывающая сторона могла взять срез входного буфера без копирования — горячий
  путь для zero-copy gRPC.
- Валидация UTF-8 в `read_string` использует тот же DFA, что и
  `core.text.text.from_utf8`; корректный ASCII проходит по быстрому пути.

## Проброс неизвестных полей {#unknown-field-forwarding}

gRPC-сервер, реализующий схему версии N, должен пробрасывать неизвестные
поля из входящих запросов без изменений в вышестоящие сервисы. Вызов
`Cursor.skip(wire_type)` продвигается за произвольное поле
без разбора его полезной нагрузки — в сочетании с захватом диапазона буфера
это позволяет вызывающей стороне повторно записать сырые неизвестные байты в
ответ.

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

## См. также {#see-also}

- [`stdlib/encoding`](/ru/docs/stdlib/encoding) — кодеки JSON / CBOR /
  MessagePack / Base64 / varint для случаев, когда формат передачи не
  protobuf.
- [`stdlib/http2`](/ru/docs/stdlib/http2) — транспорт, поверх которого работают gRPC /
  Connect.
- [Руководство по языку protobuf от Google](https://protobuf.dev/programming-guides/proto3/)
  по соглашениям схем `.proto`.
