---
sidebar_position: 34
title: "Кодирование (encoding)"
description: "Кодирование и сериализация данных (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: partial
status_detail: "Модуль varint стабилен в интерпретаторе; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack и der имеют частичное покрытие в интерпретаторе; pem остаётся непроверенным, а нативный паритет AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/ru/docs/stdlib/encoding"
---

# `core.encoding`

**Кольцо 2 (`data`) — кодирование и сериализация данных на чистом Verum**

`core.encoding` предоставляет написанные на чистом Verum кодеры, декодеры и
утилиты канонизации для текстовых, бинарных и криптографических сетевых
форматов без зависимостей от C FFI. Все декодеры принудительно контролируют
явные ограничения вложенности, длины или размера для защиты от вредоносных
входных данных.

## Выбор формата {#choosing-a-format}

| Задача | Подмодуль | Примечания |
|---|---|---|
| Человекочитаемые конфигурации, REST API, журналы | `core.encoding.json` | Строгий парсер RFC 8259 с ограниченными `parse_strict` и `decode_bytes_strict` |
| Форматонезависимый обмен между кодеками | `core.encoding.value` | Универсальный АТД `Value` с явными преобразованиями с потерей и без потери точности |
| Детерминированный JSON для подписей или хеширования | `core.encoding.jcs` | Сортировка ключей по UTF-16 согласно RFC 8785 и компактный вывод |
| Адресация или модификация поддеревьев JSON | `core.encoding.json_pointer`, `core.encoding.json_patch` | Указатели RFC 6901 и атомарное применение патчей RFC 6902 |
| Бинарные сетевые нагрузки JSONB для PostgreSQL | `core.encoding.jsonb` | Конверт UTF-8 JSON с префиксом версии (`0x01`); отличается от JSONB в SQLite |
| Документные хранилища, ObjectId, типизированные бинарные документы | `core.encoding.bson` | BSON v1.1 с кодерами в порядке вставки и каноническим кодером |
| Компактный самоописываемый бинарный формат, COSE, WebAuthn | `core.encoding.cbor` | Декодирование определённой/неопределённой длины по RFC 8949 и детерминированное кодирование по §4.2 |
| Компактная бинарная альтернатива JSON (RPC, кеши) | `core.encoding.msgpack` | Полная поддержка типов формата MessagePack, включая `Ext` |
| Безопасная для URL или стандартная передача байтов в виде текста | `core.encoding.base64`, `core.encoding.hex` | Принимают и возвращают `Text` / `&Text` |
| Секреты TOTP, DNSSEC NSEC3, идентификаторы Bitcoin/IPFS | `core.encoding.base32`, `core.encoding.base58` | Принимают и возвращают `&[Byte]` / `List<Byte>` |
| Сертификаты X.509, ключи, структуры PKIX | `core.encoding.pem`, `core.encoding.der` | Конверты PEM по RFC 7468 и строгий курсор/кодеры DER по X.690 |
| Компактное кодирование целых чисел в потоке | `core.encoding.varint` | 1–9-байтовые varint SQLite и 1/2/4/8-байтовые varint QUIC |

**LEB128** (числа varint с прямым порядком байтов для Protocol Buffers)
расположен рядом со своим сетевым форматом в `core.protobuf.wire` и не
дублируется здесь.

## Быстрый старт {#quick-start}

```verum
mount core.encoding.json.{parse_strict, stringify, JsonError};
mount core.encoding.jcs.{canonicalize_value, JcsError};
mount core.encoding.base64.{encode_url};
mount core.hash.crypto.sha256.{Sha256};

fn canonical_digest_token(raw: &Text) -> Result<Text, JcsError> {
    let parsed = match parse_strict(raw, 65_536) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(JcsError.JsonParseFailed(e)),
    };
    let canonical = canonicalize_value(&parsed)?;
    let digest = Sha256.digest(canonical.as_bytes());
    Result.Ok(encode_url(&digest))
}

fn main() {
    let a = canonical_digest_token(&"{\"b\":1,\"a\":2}").unwrap();
    let b = canonical_digest_token(&"{ \"a\": 2, \"b\": 1 }").unwrap();
    assert_eq(a, b);
}
```

## Подмодули {#submodules}

| Подмодуль | Назначение | Спецификация |
|---|---|---|
| `encoding.json` | Разбор JSON в `JsonValue` и сериализация | RFC 8259 |
| `encoding.value` | Универсальный безсхемный АТД `Value` и преобразования JSON | `core.encoding.value` |
| `encoding.jsonb` | Бинарный конверт JSONB PostgreSQL с префиксом версии | PostgreSQL wire v1 |
| `encoding.jcs` | Схема канонизации JSON (детерминированная для подписи) | RFC 8785 |
| `encoding.json_pointer` | Синтаксис путей для поиска подзначений в JSON | RFC 6901 |
| `encoding.json_patch` | Атомарные преобразования документов JSON Patch | RFC 6902 |
| `encoding.bson` | Кодек бинарного JSON с каноническим кодированием | BSON v1.1 |
| `encoding.cbor` | Компактное бинарное представление объектов (CBOR) | RFC 8949 |
| `encoding.msgpack` | Бинарный кодер и декодер MessagePack | Спецификация MessagePack |
| `encoding.base64` | Стандартный и URL-безопасный кодеки Base64 (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Кодеки Base32 Standard и ExtendedHex (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Base58 и Base58Check в стиле Bitcoin (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Кодер и декодер в нижнем/верхнем регистре hex (`Text`) | RFC 4648 §8 |
| `encoding.pem` | Текстовый конверт PEM для DER-данных | RFC 7468 |
| `encoding.varint` | 1–9-байтовые varint SQLite и 1/2/4/8-байтовые varint QUIC | SQLite / RFC 9000 §16 |
| `encoding.der` | Читатель и кодеры ASN.1 Distinguished Encoding Rules | X.690 |

Зонтичный модуль `core.encoding` реэкспортирует базовые типы и определения
ошибок из подмодулей, включая `JsonValue`, `JsonError`, `JsonErrorKind`,
`parse`, `parse_value`, `stringify`, `stringify_pretty`, `Value`,
`ConvertError`, `JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`,
`BsonDocument`, `BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`,
`BsonRegex`, `BsonTimestamp`, `BsonError`, `CborValue`, `CborError`,
`MAX_CBOR_NESTING`, `Base64Error`, `Base64ErrorKind`, `Base32Error`,
`Base58Error`, `HexError`, `HexErrorKind`, `VarintError`, `VarintErrorKind`,
`QUIC_VARINT_MAX`, `DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`,
`BitString` и `Time` (реэкспорт `DerTime`).

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public type JsonError is {
    public kind: JsonErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
};

public type JsonErrorKind is
      UnexpectedEof
    | UnexpectedChar
    | InvalidEscape
    | InvalidNumber
    | InvalidUnicode
    | DepthLimit
    | StringTooLong
    | ArrayTooLarge
    | ObjectTooLarge
    | TrailingGarbage
    | DuplicateKey
    | DocumentTooLarge
    | InvalidLimit;
```

### Функции, методы доступа и конструкторы {#functions-accessors-and-builders}

| Элемент | Сигнатура | Примечания |
|---|---|---|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Полный документ; отклоняет лишние завершающие токены; при дубликатах ключей побеждает последний |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Проверяет предел байтов до аллокации и отклоняет дублирующиеся декодированные ключи (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Преобразование UTF-8 с заменой ошибок через `Text.from_utf8_lossy`, затем `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Отклоняет некорректный UTF-8 (`InvalidUnicode` на точной позиции байта), проверяет `max_bytes` и отклоняет дублирующиеся ключи |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Разбирает одно начальное значение JSON и игнорирует последующие данные |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Компактная сериализация в порядке итерации по `Map` |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Сериализация с отступами в два пробела |
| Методы доступа `JsonValue` | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Возвращают `Bool` или `Maybe<...>` для типизированного извлечения |
| Конструкторы | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Свободные функции-конструкторы для `JsonValue` |

### Семантика и встроенные ограничения {#semantics-and-built-in-limits}

`JsonValue` реализует `PartialEq` и выводит `Clone` (`CborValue`,
`Base32Alphabet` и `DerTime` также выводят `Clone`, а каждый тип ошибки
`core.encoding` реализует `Display`, `Debug`, `PartialEq` и `Eq`). Массивы сравниваются поэлементно по порядку;
объекты сравнивают ключи и соответствующие значения независимо от порядка
вставки; строки сравниваются по содержимому Unicode. `JsonInt` и `JsonFloat`
считаются равными, если они представляют одно и то же математическое число
(`9007199254740993` отличается от `9007199254740992.0`). Напрямую
сконструированный `JsonFloat(Float.nan())` не равен сам себе, в том числе внутри
массивов или объектов.

Все точки входа парсера принудительно контролируют внутренние пороги
безопасности: глубина вложенности 256 (`DepthLimit`), длина одной строки 32 МиБ
(`StringTooLong`), длина массива 1 000 000 элементов (`ArrayTooLarge`) и размер
объекта 1 000 000 ключей (`ObjectTooLarge`). `parse_strict` и
`decode_bytes_strict` дополнительно отклоняют отрицательные лимиты
(`InvalidLimit`), входные данные, превышающие `max_bytes` (`DocumentTooLarge`),
и повторяющиеся ключи, даже если они записаны по-разному через управляющие
последовательности Unicode (например, `"name"` и `"\u006eame"`).

`JsonError` фиксирует `line` (с индексацией от 1), `column` в байтах UTF-8
(с индексацией от 1) и `byte_offset` (с индексацией от 0). Разбор строит
владеемое дерево значений (`Text`, `List`, `Map`) и всегда возвращает
`JsonValue`; явные шаблоны валидации полей описаны в
[книге рецептов по JSON](/ru/docs/cookbook/json). Проверяйте числа с плавающей
запятой на конечность перед вызовом `stringify` или `stringify_pretty`.

## `value` {#value}

`core.encoding.value` определяет универсальный безсхемный АТД `Value`,
разделяемый между кодерами, чтобы конвейеры преобразования и валидации не
привязывались к одному сетевому представлению.

```verum
mount core.encoding.value.*;

public type Value is
      VNull
    | VBool(Bool)
    | VInt(Int)
    | VFloat(Float)
    | VText(Text)
    | VBytes(List<Byte>)
    | VArray(List<Value>)
    | VMap(List<(Text, Value)>)
    | VTimestamp(Int)
    | VUuid(List<Byte>)
    | VDecimal(List<Byte>)
    | VExtension { tag: Int, payload: List<Byte> };

public type ConvertError is
      CeUnsupportedVariant(Text)
    | CeIntegerOutOfRange { value: Int, target: Text }
    | CeBytesNotUuid(Int)
    | CeBytesNotDecimal(Int)
    | CeDuplicateMapKey(Text)
    | CeMapKeyNotText
    | CeExtensionUnsupported(Int);
```

| Элемент | Сигнатура | Поведение |
|---|---|---|
| Конструкторы | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Непосредственно конструируют варианты `Value` |
| Валидирующие конструкторы | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Требуют ровно 16 байтов; иначе возвращают `Maybe.None` |
| Инспекция | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | Проверка на скалярность возвращает false для `VArray` и `VMap` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Структурное равенство; числа с плавающей запятой сравниваются по битовому шаблону IEEE-754 (`to_bits()`), а `VMap` — в порядке записей |
| `from_json` | `fn(&JsonValue) -> Value` | Преобразование без потерь; записи `JsonObject` сохраняют порядок итерации исходной таблицы |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Отклоняет повторяющиеся ключи `VMap` (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`) и `VExtension` (`CeExtensionUnsupported`) |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Сохраняет последний повторяющийся ключ таблицы; отображает `VTimestamp` в миллисекунды `JsonInt`, а бинарные варианты — в шестнадцатеричные строки в нижнем регистре с префиксами `bytes:`, `uuid:`, `decimal:` или `ext(tag):` |

Например, `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` при вызове `to_json_lossy`
превращается в `JsonString("bytes:000fa0ff")`.

## `jsonb` {#jsonb}

`core.encoding.jsonb` реализует бинарный сетевой конверт JSONB **PostgreSQL**:
1-байтовый префикс версии (`0x01`), за которым следует текст JSON в UTF-8. Он
используется напрямую модулем `core.database.postgres.wire.codec`.

:::note{title="PostgreSQL JSONB и SQLite JSONB"}
PostgreSQL JSONB и SQLite JSONB делят только название, но не сетевой формат.
Бинарный JSONB в SQLite использует тегированные полубайтовые заголовки без
префикса версии и находится в `core.database.sqlite.native.jsonb_binary_format`.
Используйте `core.encoding.jsonb` только для формата PostgreSQL с префиксом
версии.
:::

```verum
mount core.encoding.jsonb.*;

public const JSONB_VERSION_1: Int = 1;

public type JsonbValue is {
    public version: Int,
    public json_text: Text,
};

public type JsonbError is
      JbeEmpty
    | JbeUnsupportedVersion(Int)
    | JbeBadUtf8
    | JbeBadJson(JsonError)
    | JbeBadValue(ConvertError);
```

| Элемент | Сигнатура | Поведение |
|---|---|---|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Оборачивает текст с версией `JSONB_VERSION_1` |
| Методы `JsonbValue` | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Обращение к полям конверта или разбор полезной нагрузки |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Добавляет префикс `0x01` без повторного разбора или переформатирования текста JSON |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Проверяет байт версии (`1`) и UTF-8; откладывает разбор JSON |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Прямой цикл кодирования/декодирования с `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Цикл через `core.encoding.value.Value`; оборачивает `ConvertError` в `JbeBadValue` |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — схема канонизации JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` формирует детерминированный JSON для криптографической
подписи (JWS-on-JSON, W3C Verifiable Credentials, DID, события Matrix и
подписанные манифесты сборок). `canonicalize` возвращает непосредственно
каноническую последовательность байтов UTF-8; `canonicalize_value` оборачивает
байты в `Text`; `canonicalize_str` предварительно запускает `parse_strict`
(отклоняя дублирующиеся ключи даже при различном написании через
управляющие последовательности Unicode) перед канонизацией.

| Правило | RFC 8785 | Эффект |
|---|---|---|
| Ключи объектов сортируются по кодовым единицам UTF-16 | §3.2.3 | `{"b":1,"a":2}` превращается в `{"a":2,"b":1}` (сортировка слиянием `O(n log n)`) |
| Отсутствие пробелов между токенами | §3.2.4 | Компактный вывод |
| Целочисленные числа с плавающей запятой в безопасном диапазоне сворачиваются | §3.2.2.1 | `1.0` превращается в `1` |
| Минимальное экранирование строк | §3.2.1 | Экранируются только `"`, `\` и управляющие символы U+0000..U+001F |

Кодовые точки астральной плоскости (U+10000+) перед сравнением ключей
разворачиваются в суррогатные пары UTF-16, чтобы порядок сортировки совпадал
со стандартной сортировкой UTF-16 в ECMAScript. Неконечные числа с плавающей
запятой (`NaN`, ±Inf) возвращают `JcsError.UnsupportedValue`.

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, JsonPointerError, MAX_JSON_POINTER_BYTES,
    parse, format_json_pointer, resolve,
};

public const MAX_JSON_POINTER_BYTES: Int = 64 * 1024;

public type JsonPointer is {
    tokens: List<Text>,
};

public type JsonPointerError is
      Malformed(Text)
    | InvalidEscape(Text)
    | PointerTooLong { public limit_bytes: Int };

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

| Синтаксис токена | Значение |
|---|---|
| `""` | Корень документа |
| `"/foo"` | Свойство `"foo"` |
| `"/foo/0"` | Индекс `0` массива `"foo"` |
| `"/a~1b"` | Свойство `"a/b"` (`~1` разворачивается в `/`) |
| `"/m~0n"` | Свойство `"m~n"` (`~0` разворачивается в `~`) |

`JsonPointer` предоставляет неизменяемые методы конструирования и инспекции:
`root()`, `from_tokens(&[Text])`, `is_root(&self) -> Bool`, `depth(&self) -> Int`,
`push(&self, token: Text) -> JsonPointer` и `parent(&self) -> JsonPointer`.

Согласно RFC 6901 §4, токены индексов массивов запрещают ведущие нули
(кроме самого `"0"`), отклоняют `"-"` при чтении (`resolve` возвращает
`Maybe.None`) и защищают от переполнения 64-битных целых чисел. Указатели
длиной более `MAX_JSON_POINTER_BYTES` (64 КиБ) возвращают
`JsonPointerError.PointerTooLong`.

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON Patch (RFC 6902) {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch` разбирает и атомарно применяет массивы патчей
RFC 6902 с использованием указателей JSON Pointer по RFC 6901.

```verum
mount core.encoding.json_patch.{
    JsonPatch, JsonPatchOp, JsonPatchError, parse, apply,
};

public type JsonPatchOp is
      Add     { path: JsonPointer, value: JsonValue }
    | Remove  { path: JsonPointer }
    | Replace { path: JsonPointer, value: JsonValue }
    | Move    { from: JsonPointer, path: JsonPointer }
    | Copy    { from: JsonPointer, path: JsonPointer }
    | Test    { path: JsonPointer, value: JsonValue };

public type JsonPatch is {
    ops: List<JsonPatchOp>,
};

public type JsonPatchError is
      Malformed(Text)
    | BadPointer(Text)
    | MissingField(Text)
    | TargetNotFound(Text)
    | TestFailed(Text)
    | InvalidOp(Text);

public fn parse(patch_text: &Text) -> Result<JsonPatch, JsonPatchError>;
public fn apply(doc: &mut JsonValue, patch: &JsonPatch) -> Result<(), JsonPatchError>;
```

| Операция | Обязательные поля | Поведение |
|---|---|---|
| `add` | `path`, `value` | Устанавливает поле объекта, заменяет корень `""` либо записывает/добавляет в конец (`"-"`) элемент массива |
| `remove` | `path` | Удаляет существующий ключ объекта или элемент массива; завершается ошибкой `TargetNotFound`, если цель отсутствует |
| `replace` | `path`, `value` | Заменяет существующую цель; завершается ошибкой `TargetNotFound`, если цель отсутствует |
| `move` | `from`, `path` | Читает и удаляет `from`, затем записывает по пути `path` |
| `copy` | `from`, `path` | Читает `from` и записывает копию по пути `path` |
| `test` | `path`, `value` | Проверяет равенство через `PartialEq` для `JsonValue`; при несовпадении возвращает `TestFailed` |

**Атомарность (RFC 6902 §5):** `apply` выполняет глубокое клонирование `doc`
перед выполнением последовательности операций. Если любая операция возвращает
ошибку, `*doc` восстанавливается до снимка, сделанного до начала патча,
поэтому вызывающий код наблюдает мутацию только при успешном выполнении всего
патча целиком.

```verum
mount core.encoding.json.{parse as parse_json, stringify};
mount core.encoding.json_patch.{parse as parse_patch, apply, JsonPatchError};

fn patch_config(doc_text: &Text, patch_text: &Text) -> Result<Text, JsonPatchError> {
    let mut doc = match parse_json(doc_text) {
        Result.Ok(v) => v,
        Result.Err(_) => return Result.Err(JsonPatchError.Malformed("invalid target document")),
    };
    let patch = parse_patch(patch_text)?;
    apply(&mut doc, &patch)?;
    Result.Ok(stringify(&doc))
}
```

## `bson` — бинарный JSON (BSON v1.1) {#bson-binary-json-bson-v1-1}

`core.encoding.bson` реализует бинарный документный кодек BSON v1.1 на чистом
Verum, поддерживая все канонические типы элементов, обрамление в формате
little-endian, текучее конструирование документов и детерминированное
кодирование с сортировкой ключей для хеширования содержимого.

```verum
mount core.encoding.bson.*;

public const MAX_BSON_DOCUMENT_BYTES: Int = 16_777_216;
public const MAX_BSON_NESTING: Int = 100;
public const MAX_BSON_FIELDS: Int = 1_000_000;

public type BsonObjectId is { public bytes: List<Byte> };
public type BsonBinary is { subtype: Byte, data: List<Byte> };
public type BsonRegex is { pattern: Text, options: Text };
public type BsonTimestamp is { increment: UInt32, seconds: UInt32 };
public type BsonDocument is { public fields: List<(Text, BsonValue)> };
public type BsonDocumentBuilder is { fields: List<(Text, BsonValue)> };

public type BsonValue is
      BsonV_Double(Float)
    | BsonV_String(Text)
    | BsonV_Document(Heap<BsonDocument>)
    | BsonV_Array(List<BsonValue>)
    | BsonV_Binary(BsonBinary)
    | BsonV_ObjectId(BsonObjectId)
    | BsonV_Bool(Bool)
    | BsonV_Datetime(Int)
    | BsonV_Null
    | BsonV_Regex(BsonRegex)
    | BsonV_Code(Text)
    | BsonV_Int32(Int)
    | BsonV_Timestamp(BsonTimestamp)
    | BsonV_Int64(Int)
    | BsonV_Decimal128(List<Byte>)
    | BsonV_MinKey
    | BsonV_MaxKey;

public type BsonError is
      BsonE_Truncated(Int)
    | BsonE_BadType(Byte)
    | BsonE_BadLength(Int)
    | BsonE_BadUtf8
    | BsonE_NestingTooDeep
    | BsonE_TooManyFields(Int)
    | BsonE_DocumentTooLarge(Int)
    | BsonE_BadDecimal128
    | BsonE_TrailingBytes(Int)
    | BsonE_MissingDocumentTerminator;
```

### Функции и типы {#functions-and-types}

| Элемент | Сигнатура / Методы | Примечания |
|---|---|---|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Сохраняет порядок вставки полей |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Сортирует ключи документа лексикографически по сырым байтам UTF-8 для детерминированного по содержимому хеширования |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Возвращает `BsonV_Document(Heap<BsonDocument>)`; отклоняет лишние завершающие байты (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Структурное равенство; числа с плавающей запятой сравниваются по `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | 12-байтовый ObjectId; первые 4 байта — секунды эпохи в порядке big-endian |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Чувствительный к порядку список полей |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, типизированные вспомогательные методы `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key` и `build(self) -> BsonDocument` | Текучая сборка документа |
| Сетевые константы | Теги типов от `BSON_DOUBLE` (`0x01`) до `BSON_MAX_KEY` (`0x7F`) и `BSON_MIN_KEY` (`0xFF`); бинарные подтипы от `BSON_BIN_GENERIC` (`0x00`) до `BSON_BIN_SENSITIVE` (`0x08`) | Соответствуют сетевой спецификации BSON v1.1 |

Устаревшие сетевые теги (`0x06` Undefined, `0x0C` DBPointer, `0x0E` Symbol,
`0x0F` Code-with-scope) принимаются при `decode` и отображаются в современные
замены (`BsonV_Null`, `BsonV_String` или `BsonV_Code` с отброшенной областью
видимости); повторное кодирование всегда выдаёт канонический заменяющий тег.
`BsonDocument.equals` чувствителен к порядку полей; для эквивалентности,
независимой от порядка ключей, сравнивайте байты, полученные от
`encode_canonical`.

```verum
mount core.encoding.bson.{
    BsonDocumentBuilder, BsonValue, BsonError,
    encode_canonical, decode,
};

fn round_trip_bson() -> Result<Bool, BsonError> {
    let doc = BsonDocumentBuilder.with_capacity(3)
        .add_string("user", "alice")
        .add_int64("seq", 42)
        .add_bool("active", true)
        .build();
    let wire = encode_canonical(&doc);
    let decoded = decode(wire.as_slice())?;
    Result.Ok(decoded is BsonValue.BsonV_Document(_))
}
```

## `cbor` — компактное бинарное представление объектов (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

```verum
mount core.encoding.cbor.*;

public const MAX_CBOR_NESTING: Int = 128;
public const MAX_CBOR_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_CBOR_MAP_ENTRIES: Int = 1_000_000;

public type CborValue is
      CborUint(UInt64)
    | CborNint(UInt64)
    | CborBytes(List<Byte>)
    | CborText(Text)
    | CborArray(List<CborValue>)
    | CborMap(List<(CborValue, CborValue)>)
    | CborTag { tag: UInt64, value: Heap<CborValue> }
    | CborBool(Bool)
    | CborNull
    | CborUndefined
    | CborF64(Float);

public type CborError is
      Truncated(Int)
    | InvalidHeader(Byte)
    | InvalidUtf8
    | InvalidIndefinite
    | NestingTooDeep
    | ArrayTooLarge
    | MapTooLarge
    | TrailingBytes(Int);

public fn from_signed(v: Int) -> CborValue;
public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;
```

Компактный самоописываемый бинарный формат, применяемый в COSE (RFC 9052),
CWT (RFC 8392), аттестации WebAuthn и нагрузках CoAP. `from_signed(v)`
кодирует неотрицательные значения как `CborUint` (старший тип 0), а
отрицательные — как `CborNint((-1 - v) as UInt64)` (старший тип 1), где
полезная нагрузка `0` представляет `-1`.

`CborValue` предоставляет методы доступа, возвращающие `Maybe`:

| Метод | Возвращаемый тип | Примечания |
|---|---|---|
| `as_int(&self)` | `Maybe<Int>` | Обрабатывает как `CborUint`, так и `CborNint`, если значение помещается в знаковый `Int` |
| `as_text(&self)` | `Maybe<Text>` | Клонирует `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Извлекает записи `CborMap` |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Извлекает элементы `CborArray` |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Клонирует `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Извлекает `CborBool` |

Декодер принимает формы как определённой, так и неопределённой длины; кодер
всегда порождает кодировку определённой длины согласно RFC 8949 §4.1. Нагрузки
половинной (`f16`) и одинарной (`f32`) точности расширяются до `CborF64` через
побитово точное преобразование. Некорректные текстовые строки UTF-8 — включая
блоки неопределённой длины, разрывающие многобайтовый скаляр Unicode по границе
блока — возвращают `CborError.InvalidUtf8`. `encode_canonical` сортирует ключи
отображения по порядку закодированных байтов согласно RFC 8949 §4.2 для
детерминированной подписи.

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.*;

public const MAX_MSGPACK_NESTING: Int = 128;
public const MAX_MSGPACK_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_MSGPACK_MAP_ENTRIES: Int = 1_000_000;
public const MAX_MSGPACK_STRING_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_BIN_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_EXT_BYTES: Int = 32 * 1024 * 1024;

public type MsgPackValue is
      Nil
    | Bool(Bool)
    | PositiveInt(UInt64)
    | NegativeInt(Int)
    | Float32(Float)
    | Float64(Float)
    | Str(Text)
    | Bin(List<Byte>)
    | Array(List<MsgPackValue>)
    | Map(List<(MsgPackValue, MsgPackValue)>)
    | Ext { type_id: Int, data: List<Byte> };

public type MsgPackError is
      Truncated(Int)
    | InvalidPrefix(Byte)
    | InvalidUtf8
    | NestingTooDeep
    | ArrayTooLarge { declared: Int, limit: Int }
    | MapTooLarge { declared: Int, limit: Int }
    | StringTooLong { declared: Int, limit: Int }
    | BinTooLong { declared: Int, limit: Int }
    | ExtTooLong { declared: Int, limit: Int }
    | TrailingBytes(Int);

public fn encode(v: &MsgPackValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<MsgPackValue, MsgPackError>;
```

Кодер автоматически выбирает наименьшее сетевое представление для каждого
целого числа и контейнера. Декодер обрабатывает все варианты длины
(фиксированную, 8-битную, 16-битную и 32-битную), строго проверяет UTF-8 для
`Str` (`InvalidUtf8`), сохраняя произвольные байтовые последовательности в `Bin`
и `Ext`, и отклоняет лишние завершающие байты после корневого значения
(`TrailingBytes`). Все шесть ограничений `MAX_MSGPACK_*` ограничивают
выделение памяти и глубину рекурсии на недоверенных входных данных.

## `base64` — RFC 4648 §4 / §5 {#base64-rfc-4648-4-5}

```verum
mount core.encoding.base64.*;

public type Base64Error is {
    public kind: Base64ErrorKind,
    public position: Int,
    public message: Text,
};

public type Base64ErrorKind is
      InvalidChar
    | InvalidLength
    | InvalidPadding;

public fn encode(input: &[Byte]) -> Text;
public fn encode_url(input: &[Byte]) -> Text;
public fn encode_url_no_pad(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url_no_pad(input: &Text) -> Result<List<Byte>, Base64Error>;
```

`encode` использует стандартный алфавит `+`/`/` с выравниванием `=`.
`encode_url` (и его явный псевдоним `encode_url_no_pad`) использует
URL-безопасный алфавит `-`/`_` без выравнивания, в соответствии с соглашениями
JOSE/JWT. `decode_url_no_pad` является псевдонимом для `decode_url`.

### Каноничность {#canonicality}

Оба декодера соблюдают RFC 4648 §3.5: незначащие хвостовые биты в последнем
символе должны быть нулевыми (иначе `Base64ErrorKind.InvalidPadding`). Оба
также отклоняют неканонические формы выравнивания, чтобы различные
закодированные строки не могли ссылаться на одну и ту же байтовую нагрузку при
проверке токенов или отпечатков:

| `n % 4` | Стандартный `decode` | URL-безопасный `decode_url` |
|---|---|---|
| 0 | Принимается (проверяется число символов выравнивания 0, 1 или 2 и соответствие хвостовой группы) | Принимается (те же правила, если присутствует `=`) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (висячий символ) |
| 2 | Требует `==` (`AABB==`); отклоняет `AA` (`InvalidLength`) | Принимает `AA` (без выравнивания) или `AA==`; отклоняет `AA=` (`InvalidLength`) |
| 3 | Требует `=` (`AAA=`); отклоняет `AAA` (`InvalidLength`) | Принимает `AAA` (без выравнивания) или `AAA=`; отклоняет `AAA==` (`InvalidLength`) |

Некорректное выравнивание внутри строки, кратной 4 символам (например, более
двух символов `=`, `A===` или ненулевые хвостовые биты), сообщает
`Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="API на байтовых срезах (&[Byte] / List<Byte>)"}
В отличие от `core.encoding.base64` и `core.encoding.hex` — которые кодируют в
`Text` и декодируют из `&Text` — **`core.encoding.base32` и
`core.encoding.base58` работают с `&[Byte]` и возвращают `List<Byte>`**. При
взаимодействии с `Text` выполняйте преобразование через `.as_bytes()` или
`Text.from_utf8(...)`.
:::

```verum
mount core.encoding.base32.{
    Base32Alphabet, Base32Error,
    encode, decode, decode_no_pad,
    encode_hex, decode_hex, decode_hex_no_pad,
};

public type Base32Alphabet is
      Standard
    | ExtendedHex;

public type Base32Error is
      InvalidCharacter(Byte)
    | InvalidLength(Int)
    | TrailingBits;

public fn encode(src: &[Byte]) -> List<Byte>;
public fn decode(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn encode_hex(src: &[Byte]) -> List<Byte>;
public fn decode_hex(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_hex_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
```

Алфавит `Standard` (`A-Z`, `2-7`) используется секретами TOTP/HOTP и адресами
onion v3. Алфавит `ExtendedHex` (`0-9`, `A-V`) сохраняет побайтовый порядок
сортировки и применяется в хешированных именах владельцев DNSSEC NSEC3. Кодеры
выдают символы в верхнем регистре с выравниванием `=` до кратности 8 байтам;
декодеры нечувствительны к регистру.

### Каноничность {#canonicality-1}

Неиспользуемые младшие биты в последнем квинтете должны быть равны нулю
(`Base32Error.TrailingBits`). Принимаются только канонические количества
символов выравнивания по RFC 4648 `{0, 1, 3, 4, 6}`; неканонические количества
завершаются с ошибкой `Base32Error.InvalidLength(pad)`:

| `pad` | Допустимо | Закодировано байтов |
|---|---|---|
| 0 | Да | 5 (полный блок) |
| 1 | Да | 4 |
| 2 | Нет | Неканонично |
| 3 | Да | 3 |
| 4 | Да | 2 |
| 5 | Нет | Неканонично |
| 6 | Да | 1 |
| 7, 8 | Нет | Неканонично |

`decode_no_pad` и `decode_hex_no_pad` игнорируют пробельные ASCII-символы и
принимают входные данные без выравнивания (например, секреты QR-кодов
аутентификаторов), применяя затем те же проверки каноничности и хвостовых
битов.

## `base58` — Base58 и Base58Check в стиле Bitcoin {#base58-bitcoin-style-base58-and-base58check}

Как и `base32`, `core.encoding.base58` работает со входами `&[Byte]` и
возвращает результаты `List<Byte>`, а не `Text`.

```verum
mount core.encoding.base58.{
    BASE58_ALPHABET, MAX_BASE58_INPUT_BYTES, Base58Error,
    encode, decode, encode_check, decode_check,
};

public const BASE58_ALPHABET: [Byte; 58] = ...;
public const MAX_BASE58_INPUT_BYTES: Int = 64 * 1024;

public type Base58Error is
      InvalidCharacter(Byte)
    | ChecksumMismatch
    | TruncatedChecksum
    | InputTooLong { public len: Int, public limit: Int };

public fn encode(input: &[Byte]) -> List<Byte>;
public fn decode(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
public fn encode_check(payload: &[Byte]) -> List<Byte>;
public fn decode_check(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
```

Алфавит `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` исключает
символы `0`, `O`, `I` и `l`, чтобы избежать ошибок визуальной переписки.
Ведущие байты `0x00` отображаются один к одному в ведущие байты `'1'`.
`encode_check` / `decode_check` добавляют и проверяют 4-байтовую хвостовую
контрольную сумму двойного SHA-256.

Поскольку преобразование по основанию 58 использует длинную целочисленную
арифметику со сложностью декодирования `O(N^2)`, `decode` принудительно
ограничивает вход значением `MAX_BASE58_INPUT_BYTES` (64 КиБ) и отклоняет более
крупные входы с ошибкой `Base58Error.InputTooLong`. Для крупных бинарных
нагрузок используйте `base64`.

## `hex` — RFC 4648 §8 {#hex-rfc-4648-8}

```verum
mount core.encoding.hex.*;

public type HexError is {
    public kind: HexErrorKind,
    public position: Int,
    public message: Text,
};

public type HexErrorKind is
      InvalidChar
    | InvalidLength;

public fn encode(input: &[Byte]) -> Text;
public fn encode_upper(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

`encode` выдаёт цифры в нижнем регистре (`0-9`, `a-f`); `encode_upper` — в
верхнем регистре (`0-9`, `A-F`). `decode` принимает оба регистра и отклоняет
входные данные нечётной длины с ошибкой `HexError { kind:
HexErrorKind.InvalidLength, position, message }`, а недопустимые символы — с
ошибкой `HexErrorKind.InvalidChar`.

## `pem` — RFC 7468 {#pem-rfc-7468}

```verum
mount core.encoding.pem.*;

public const PEM_MAX_BODY_BYTES: Int = 16 * 1024 * 1024;
public const PEM_MAX_INPUT_BYTES: Int = 64 * 1024 * 1024;
public const PEM_MAX_LABEL_BYTES: Int = 256;

public type PemBlock is {
    public label: Text,
    public contents: List<Byte>,
};

public type PemError is
      NoBlockFound
    | MismatchedLabels(Text)
    | Base64Failed
    | Malformed(Text)
    | TooLarge(Int);

public type PemReader is { ... };

public fn encode_block(label: &Text, contents: &[Byte]) -> Text;
public fn encode_bundle(blocks: &List<PemBlock>) -> Text;
public fn decode_one(input: &Text) -> Result<PemBlock, PemError>;
public fn decode_all(input: &Text) -> Result<List<PemBlock>, PemError>;
```

`encode_block` и `encode_bundle` формируют канонические конверты
`-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` с переносом Base64 по 64
символа. `decode_all` проверяет каждый блок по порядку и пропускает
преамбулу между блоками согласно RFC 7468 §2 (возвращая пустой `List`, если
ни одного блока не найдено). `decode_one` проверяет весь набор и возвращает его
первый блок (или `PemError.NoBlockFound`). Для инкрементального потокового
чтения без сканирования остатка набора создайте `PemReader` через
`PemReader.new(&text)?` и вызывайте `reader.next_block()` до получения
`Maybe.None`.

## `varint` — varint SQLite и QUIC {#varint-sqlite-and-quic-varints}

```verum
mount core.encoding.varint.*;

public const QUIC_VARINT_MAX: UInt64 = 0x3FFFFFFFFFFFFFFF_u64;

public type VarintError is {
    kind: VarintErrorKind,
    position: Int,
    message: Text,
};

public type VarintErrorKind is
      Truncated
    | Overflow;
```

### 1–9-байтовые varint SQLite {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Кодировка big-endian длиной 1–9 байтов, применяемая в формате файлов SQLite:
байты 1–8 несут по 7 бит данных плюс старший бит продолжения (MSB), а 9-й байт
(если до него доходит) несёт все 8 бит данных без бита продолжения.
Покрывается весь знаковый диапазон `Int64`; отрицательные значения всегда
используют 9-байтовую форму, поскольку установлен бит 63.

### 1/2/4/8-байтовые varint QUIC (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Старшие два бита первого байта задают ширину в потоке: `00` = 1 байт (6 бит,
`< 64`), `01` = 2 байта (14 бит, `< 16 384`), `10` = 4 байта (30 бит,
`< 1 073 741 824`) и `11` = 8 байтов (62 бита, вплоть до
`QUIC_VARINT_MAX = 2^62 - 1`). Кодеры выдают кратчайшую форму; декодеры
принимают любую допустимую ширину согласно RFC 9000 §16.

:::warning{title="Соглашение о возвращаемых кортежах и переполнении"}
- `sqlite_decode(buf, start)` возвращает `(value, bytes_consumed)` (1..9), тогда как
  `quic_decode(buf, start)` возвращает `(value, next_pos)` (`start + len`). И
  `sqlite_skip`, и `quic_skip` возвращают следующую позицию курсора `start + len`.
- `quic_encode_into` и `quic_encode` **паникуют**, если `value > QUIC_VARINT_MAX`.
  На границах недоверенных протоколов используйте `quic_try_encode_into`, которая
  возвращает `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`.
:::

## `der` — ASN.1 Distinguished Encoding Rules (X.690) {#der-asn-1-distinguished-encoding-rules-x-690}

```verum
mount core.encoding.der.*;

public type TagClass is Universal | Application | ContextSpecific | Private;

public type Tag is {
    public class_: TagClass,
    public constructed: Bool,
    public number: UInt32,
};

public type DerErrorKind is
      UnexpectedEndOfInput
    | MalformedDer
    | UnexpectedTag
    | LengthOverflow
    | TrailingBytes
    | InvalidOid
    | InvalidBoolean
    | InvalidInteger
    | InvalidBitString
    | InvalidTime;

public type DerError is {
    public kind: DerErrorKind,
    public position: Int,
    public message: Text,
};
```

Универсальные константы тегов охватывают набор X.509/PKIX: `TAG_BOOLEAN`
(`0x01`), `TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`), `TAG_OCTET_STRING`
(`0x04`), `TAG_NULL` (`0x05`), `TAG_OID` (`0x06`), `TAG_UTF8_STRING` (`0x0C`),
`TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`), `TAG_PRINTABLE_STRING` (`0x13`),
`TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING` (`0x16`), `TAG_UTC_TIME` (`0x17`),
`TAG_GENERALIZED_TIME` (`0x18`), `TAG_VISIBLE_STRING` (`0x1A`),
`TAG_UNIVERSAL_STRING` (`0x1C`) и `TAG_BMP_STRING` (`0x1E`).

### `DerReader` и кодеры {#derreader-and-encoders}

| Категория | API | Примечания |
|---|---|---|
| Конструирование и курсор | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` копирует входные данные во владеемый `List<Byte>` |
| Предпросмотр и срез | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Просмотр следующих элементов или извлечение сырых байтов TBS без сдвига курсора |
| Кадрирование | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` возвращают ограниченные подчитатели |
| Примитивы | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Строгие проверки DER (каноническое логическое `0x00`/`0xFF`, минимальные целые, корректное число неиспользуемых битов `0..=7`) |
| Строки и время | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` возвращает знаковое `Int64` секунд эпохи UTC (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Кодеры | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Выдают канонические TLV-элементы DER |

`BitString.into_parts(self)` поглощает битовую строку и возвращает
`(List<Byte>, UInt8)`, содержащий октеты полезной нагрузки и количество
хвостовых неиспользуемых битов. Вызывающий код X.509 может проверять интервалы
действительности через `CertValidity.unix_bounds()` в `core.security.x509`.

## См. также {#see-also}

- [`core.hash`](/ru/docs/stdlib/hash) — криптографические и некриптографические дайджесты в паре с канонизацией JCS, Base58Check и BSON
- [`core.security.auth-primitives`](/ru/docs/stdlib/security/auth-primitives) — JWT (URL-безопасный Base64 + JSON) и COSE (каноническое кодирование CBOR)
- [`core.database.postgres`](/ru/docs/stdlib/database-postgres) — драйвер PostgreSQL, использующий `core.encoding.jsonb`
- [Книга рецептов по JSON](/ru/docs/cookbook/json) — валидация схем и шаблоны типизированного извлечения поверх `JsonValue`
