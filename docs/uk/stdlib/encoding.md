---
sidebar_position: 34
title: encoding
description: "Кодування та серіалізація даних (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: partial
status_detail: "Varint стабільний в інтерпретаторі; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack і der мають часткове покриття в інтерпретаторі; pem залишається неперевіреним, а нативний паритет AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/encoding"
canonicalSha256: "dfcd1da064828510"
slug: "/uk/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Кільце 2 (`data`) — кодування та серіалізація даних чистою мовою Verum**

`core.encoding` надає кодувальники, декодувальники та утиліти канонізації
чистою мовою Verum для текстових, двійкових і криптографічних дротових форматів
без залежностей від C FFI. Усі декодувальники примусово перевіряють явні межі
вкладеності, довжини або розміру для захисту від зловмисних вхідних даних.

## Вибір формату {#choosing-a-format}

| Потреба | Підмодуль | Примітки |
|---|---|---|
| Людиночитні конфігурації, REST API, журнали | `core.encoding.json` | Суворий парсер RFC 8259 з обмеженими `parse_strict` і `decode_bytes_strict` |
| Форматонезалежний обмін між кодеками | `core.encoding.value` | Універсальний алгебраїчний тип `Value` з явними перетвореннями зі втратами/без втрат |
| Детермінований JSON для підписів або гешування | `core.encoding.jcs` | Сортування ключів за UTF-16 згідно з RFC 8785 і компактний вивід |
| Адресація або латання піддерев JSON | `core.encoding.json_pointer`, `core.encoding.json_patch` | Вказівники RFC 6901 та атомарне застосування патчів RFC 6902 |
| Двійкові корисні навантаження JSONB у PostgreSQL | `core.encoding.jsonb` | Обгортка UTF-8 JSON із префіксом версії (`0x01`); відрізняється від SQLite JSONB |
| Документні сховища, ObjectId, типізовані двійкові документи | `core.encoding.bson` | BSON v1.1 із кодувальниками зі збереженням порядку вставлення та канонічним |
| Компактний самоописовий двійковий формат, COSE, WebAuthn | `core.encoding.cbor` | Декодування визначеної/невизначеної довжини RFC 8949 і детерміноване кодування §4.2 |
| Компактна двійкова альтернатива JSON (RPC, кеші) | `core.encoding.msgpack` | Повні дротові типи MessagePack включно з `Ext` |
| URL-безпечне або стандартне перенесення байтів у текст | `core.encoding.base64`, `core.encoding.hex` | Приймають і повертають `Text` / `&Text` |
| Секрети TOTP, DNSSEC NSEC3, ідентифікатори Bitcoin/IPFS | `core.encoding.base32`, `core.encoding.base58` | Приймають і повертають `&[Byte]` / `List<Byte>` |
| Сертифікати X.509, ключі, структури PKIX | `core.encoding.pem`, `core.encoding.der` | Обрамлення PEM RFC 7468 і суворі курсори/кодувальники DER X.690 |
| Компактне дротове обрамлення цілих чисел | `core.encoding.varint` | 1–9-байтові varint SQLite і 1/2/4/8-байтові varint QUIC |

**LEB128** (little-endian varint у Protocol Buffers) міститься поруч зі своїм
дротовим форматом у `core.protobuf.wire`, а не дублюється тут.

## Швидкий старт {#quick-start}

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

## Підмодулі {#submodules}

| Підмодуль | Призначення | Специфікація |
|---|---|---|
| `encoding.json` | Розбір JSON у `JsonValue` та серіалізація | RFC 8259 |
| `encoding.value` | Універсальний безсхемний алгебраїчний тип `Value` і перетворення JSON | `core.encoding.value` |
| `encoding.jsonb` | Двійкова обгортка JSONB із префіксом версії для PostgreSQL | PostgreSQL wire v1 |
| `encoding.jcs` | Схема канонізації JSON (детермінована для підписів) | RFC 8785 |
| `encoding.json_pointer` | Синтаксис шляхів для пошуку підзначення JSON | RFC 6901 |
| `encoding.json_patch` | Атомарні перетворення документів JSON Patch | RFC 6902 |
| `encoding.bson` | Двійковий кодек документів JSON із канонічним кодуванням | BSON v1.1 |
| `encoding.cbor` | Стисле двійкове подання об’єктів | RFC 8949 |
| `encoding.msgpack` | Двійковий кодувальник і декодувальник MessagePack | Специфікація MessagePack |
| `encoding.base64` | Стандартний та URL-безпечний кодеки Base64 (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Кодеки Base32 Standard та ExtendedHex (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Base58 у стилі Bitcoin і Base58Check (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Кодувальник і декодувальник hex у нижньому/верхньому регістрі (`Text`) | RFC 4648 §8 |
| `encoding.pem` | Текстова обгортка PEM для двійкових блоків DER | RFC 7468 |
| `encoding.varint` | 1–9-байтові varint SQLite і 1/2/4/8-байтові varint QUIC | SQLite / RFC 9000 §16 |
| `encoding.der` | Зчитувач і кодувальники ASN.1 Distinguished Encoding Rules | X.690 |

Парасольковий модуль `core.encoding` реекспортує основні типи та визначення
помилок з усіх підмодулів, включно з `JsonValue`, `JsonError`, `JsonErrorKind`,
`parse`, `parse_value`, `stringify`, `stringify_pretty`, `Value`, `ConvertError`,
`JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`, `BsonDocument`,
`BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`, `BsonRegex`,
`BsonTimestamp`, `BsonError`, `CborValue`, `CborError`, `MAX_CBOR_NESTING`,
`Base64Error`, `Base64ErrorKind`, `Base32Error`, `Base58Error`, `HexError`,
`HexErrorKind`, `VarintError`, `VarintErrorKind`, `QUIC_VARINT_MAX`,
`DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`, `BitString` і `Time`
(реекспорт `DerTime`).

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

### Функції, методи доступу та будівельники {#functions-accessors-and-builders}

| Елемент | Сигнатура | Примітки |
|---|---|---|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Повний документ; відхиляє зайві токени в кінці; при дублюванні ключа перемагає останній |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Перевіряє обмеження в байтах до алокації та відхиляє дублікати декодованих ключів (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Перетворення UTF-8 зі втратами через `Text.from_utf8_lossy`, потім `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Відхиляє недійсний UTF-8 (`InvalidUnicode` із точним байтовим зсувом), перевіряє `max_bytes` і відхиляє дублікати ключів |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Розбирає одне початкове значення JSON та ігнорує решту вводу |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Компактна серіалізація в порядку ітерації мапи |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Серіалізація з відступами у два пробіли |
| Методи доступу `JsonValue` | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Повертають `Bool` або `Maybe<...>` для типізованого вилучення |
| Будівельники | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Вільні функції-конструктори для `JsonValue` |

### Семантика та вбудовані обмеження {#semantics-and-built-in-limits}

`JsonValue` реалізує `PartialEq` і виводить `Clone` (`CborValue`,
`Base32Alphabet` і `DerTime` також виводять `Clone`, а кожен тип помилок у
`core.encoding` реалізує `Display`, `Debug`, `PartialEq` та `Eq`). Масиви порівнюються поелементно в порядку;
об’єкти порівнюють ключі та відповідні значення незалежно від порядку
вставлення; рядки порівнюються за вмістом Unicode. `JsonInt` і `JsonFloat`
порівнюються як рівні, коли представляють точно одне й те саме математичне
число (`9007199254740993` відрізняється від `9007199254740992.0`). Безпосередньо
сконструйоване значення `JsonFloat(Float.nan())` не дорівнює самому собі,
зокрема всередині масивів та об’єктів.

Усі точки входу парсера забезпечують внутрішні стелі безпеки: глибина
вкладеності 256 (`DepthLimit`), довжина одного рядка 32 MiB (`StringTooLong`),
довжина масиву 1 000 000 елементів (`ArrayTooLarge`) та розмір об’єкта
1 000 000 ключів (`ObjectTooLarge`). `parse_strict` і `decode_bytes_strict`
додатково відхиляють від’ємні ліміти (`InvalidLimit`), вхідні дані понад
`max_bytes` (`DocumentTooLarge`) і повторювані ключі, навіть якщо вони
записані по-різному через Unicode-екранування (як-от `"name"` та `"\u006eame"`).

`JsonError` фіксує `line` з нумерацією від 1, байтовий стовпець UTF-8
`column` від 1 та `byte_offset` від 0. Розбір будує власне дерево значень
(`Text`, `List`, `Map`) і завжди повертає `JsonValue`; див.
[рецепти JSON](/uk/docs/cookbook/json) щодо явної валідації полів. Перевіряйте
числа з рухомою комою на скінченність перед викликом `stringify` чи
`stringify_pretty`.

## `value` {#value}

`core.encoding.value` визначає універсальний безсхемний алгебраїчний тип
`Value`, спільний для всіх кодувальників, щоб конвеєри трансформації та
валідації не прив’язувалися до одного дротового подання.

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

| Елемент | Сигнатура | Поведінка |
|---|---|---|
| Конструктори | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Конструюють варіанти `Value` напряму |
| Валідовані конструктори | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Вимагають рівно 16 байтів; інакше повертають `Maybe.None` |
| Інспектування | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | Перевірка на скаляр повертає `false` для `VArray` і `VMap` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Структурна рівність; числа з рухомою комою порівнюються за бітовим шаблоном IEEE-754 (`to_bits()`), а `VMap` порівнюється в порядку записів |
| `from_json` | `fn(&JsonValue) -> Value` | Перетворення без втрат; записи `JsonObject` зберігають порядок ітерації вихідної мапи |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Відхиляє повторювані ключі `VMap` (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`) та `VExtension` (`CeExtensionUnsupported`) |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Зберігає останній повторюваний ключ мапи; відображає `VTimestamp` на мілісекунди `JsonInt`, а двійкові варіанти — на hex-рядки в нижньому регістрі з префіксом `bytes:`, `uuid:`, `decimal:` або `ext(tag):` |

Наприклад, `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` у `to_json_lossy` стає
`JsonString("bytes:000fa0ff")`.

## `jsonb` {#jsonb}

`core.encoding.jsonb` реалізує двійкову дротову обгортку JSONB **PostgreSQL**:
1-байтовий префікс версії (`0x01`), за яким іде текст UTF-8 JSON. Модуль
безпосередньо використовується в `core.database.postgres.wire.codec`.

:::note{title="PostgreSQL JSONB проти SQLite JSONB"}
PostgreSQL JSONB і SQLite JSONB мають спільну назву, але різний дротовий
формат. Двійковий JSONB у SQLite використовує теговані напівбайтові заголовки
без префікса версії й міститься в `core.database.sqlite.native.jsonb_binary_format`.
Використовуйте `core.encoding.jsonb` лише для дротового подання PostgreSQL із
префіксом версії.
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

| Елемент | Сигнатура | Поведінка |
|---|---|---|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Обгортає текст із `JSONB_VERSION_1` |
| Методи `JsonbValue` | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Доступ до полів обгортки або розбір корисного навантаження |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Додає `0x01` попереду без повторного розбору чи переформатування тексту JSON |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Перевіряє байт версії (`1`) і UTF-8; відкладає розбір JSON |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Прямий цикл туди-й-назад із `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Цикл туди-й-назад через `core.encoding.value.Value`; повертає `ConvertError` всередині `JbeBadValue` |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — схема канонізації JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` формує детермінований JSON для криптографічного підпису
(JWS-on-JSON, W3C Verifiable Credentials, DIDs, події Matrix і підписані
маніфести збірки). `canonicalize` безпосередньо видає канонічну послідовність
байтів UTF-8; `canonicalize_value` обгортає ці байти як `Text`;
`canonicalize_str` виконує `parse_strict` (відхиляючи дублікати ключів навіть
при різних Unicode-екрануваннях) перед канонізацією.

| Правило | RFC 8785 | Ефект |
|---|---|---|
| Ключі об’єктів відсортовано за кодовими одиницями UTF-16 | §3.2.3 | `{"b":1,"a":2}` стає `{"a":2,"b":1}` (сортування злиттям `O(n log n)`) |
| Без пробільних символів між токенами | §3.2.4 | Компактний вивід |
| Цілозначні числа з рухомою комою в безпечному діапазоні згортаються | §3.2.2.1 | `1.0` стає `1` |
| Мінімальне екранування рядків | §3.2.1 | Екранує лише `"`, `\` та керувальні символи U+0000..U+001F |

Кодові точки астральної площини (U+10000+) розгортаються в сурогатні пари
UTF-16 перед порівнянням ключів, щоб порядок відповідав стандартному
сортуванню UTF-16 в ECMAScript. Нескінченні числа з рухомою комою (`NaN`, ±Inf)
повертають `JcsError.UnsupportedValue`.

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

| Синтаксис токена | Значення |
|---|---|
| `""` | Корінь документа |
| `"/foo"` | Властивість `"foo"` |
| `"/foo/0"` | Індекс `0` масиву `"foo"` |
| `"/a~1b"` | Властивість `"a/b"` (`~1` розекрановується в `/`) |
| `"/m~0n"` | Властивість `"m~n"` (`~0` розекрановується в `~`) |

`JsonPointer` надає методи незмінного конструювання та інспектування:
`root()`, `from_tokens(&[Text])`, `is_root(&self) -> Bool`,
`depth(&self) -> Int`, `push(&self, token: Text) -> JsonPointer` і
`parent(&self) -> JsonPointer`.

Згідно з RFC 6901 §4 токени індексів масиву забороняють початкові нулі (окрім
самого `"0"`), відхиляють `"-"` при читанні (`resolve` повертає `Maybe.None`) і
захищають від переповнення 64-бітних цілих чисел. Вказівники, більші за
`MAX_JSON_POINTER_BYTES` (64 KiB), повертають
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

`core.encoding.json_patch` розбирає й атомарно застосовує масиви патчів
RFC 6902, використовуючи вказівники JSON Pointer RFC 6901.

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

| Операція | Обов’язкові поля | Поведінка |
|---|---|---|
| `add` | `path`, `value` | Встановлює поле об’єкта, замінює корінь `""` або записує/додає в кінець (`"-"`) елемент масиву |
| `remove` | `path` | Видаляє наявний ключ об’єкта або елемент масиву; завершується з `TargetNotFound`, якщо відсутній |
| `replace` | `path`, `value` | Замінює наявну ціль; завершується з `TargetNotFound`, якщо відсутня |
| `move` | `from`, `path` | Зчитує і видаляє `from`, потім записує в `path` |
| `copy` | `from`, `path` | Зчитує `from` і записує копію в `path` |
| `test` | `path`, `value` | Перевіряє рівність через `PartialEq` для `JsonValue`; завершується з `TestFailed` при розбіжності |

**Атомарність (RFC 6902 §5):** `apply` робить глибоку копію `doc` перед
виконанням послідовності операцій. Якщо будь-яка операція повертає помилку,
`*doc` відновлюється до знімка до патча, тож викликачі бачать зміни лише тоді,
коли весь патч виконався успішно.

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

## `bson` — двійковий JSON (BSON v1.1) {#bson-binary-json-bson-v1-1}

`core.encoding.bson` реалізує двійковий кодек документів BSON v1.1 чистою мовою
Verum, підтримуючи всі канонічні типи елементів, little-endian обрамлення,
текуче конструювання документів і детерміноване кодування із сортуванням ключів
для контентно-адресного гешування.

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

### Функції та типи {#functions-and-types}

| Елемент | Сигнатура / Методи | Примітки |
|---|---|---|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Зберігає порядок вставлення полів |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Сортує ключі документа лексикографічно за сирими байтами UTF-8 для контентно-детермінованого гешування |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Повертає `BsonV_Document(Heap<BsonDocument>)`; відхиляє зайві байти (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Структурна рівність; числа з рухомою комою порівнюються за `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | 12-байтовий ObjectId; перші 4 байти — секунди епохи в порядку big-endian |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Чутливий до порядку список полів |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, типізовані помічники `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key` і `build(self) -> BsonDocument` | Текуче складання документів |
| Дротові константи | Теги типів від `BSON_DOUBLE` (`0x01`) до `BSON_MAX_KEY` (`0x7F`) та `BSON_MIN_KEY` (`0xFF`); двійкові підтипи від `BSON_BIN_GENERIC` (`0x00`) до `BSON_BIN_SENSITIVE` (`0x08`) | Відповідають дротовій специфікації BSON v1.1 |

Застарілі дротові теги (`0x06` Undefined, `0x0C` DBPointer, `0x0E` Symbol, `0x0F`
Code-with-scope) приймаються функцією `decode` і відображаються на сучасні
замінники (`BsonV_Null`, `BsonV_String` або `BsonV_Code` із відкинутою областю
видимості); повторне кодування завжди видає канонічний замінний тег.
`BsonDocument.equals` чутливий до порядку полів; для еквівалентності,
незалежної від порядку ключів, порівнюйте байти, сформовані `encode_canonical`.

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

## `cbor` — стисле двійкове подання об’єктів (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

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

Компактний самоописовий двійковий формат, що використовується в COSE (RFC 9052),
CWT (RFC 8392), атестації WebAuthn та корисних навантаженнях CoAP.
`from_signed(v)` кодує невід’ємні значення як `CborUint` (major 0), а від’ємні —
як `CborNint((-1 - v) as UInt64)` (major 1), де корисне навантаження `0`
представляє `-1`.

`CborValue` надає методи доступу для читання, що повертають `Maybe`:

| Метод | Тип повернення | Примітки |
|---|---|---|
| `as_int(&self)` | `Maybe<Int>` | Обробляє як `CborUint`, так і `CborNint`, коли значення вміщується в знаковий `Int` |
| `as_text(&self)` | `Maybe<Text>` | Клонує `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Витягує записи `CborMap` |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Витягує елементи `CborArray` |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Клонує `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Витягує `CborBool` |

Декодувальник приймає форми визначеної та невизначеної довжини; кодувальник
завжди видає кодування визначеної довжини згідно з RFC 8949 §4.1. Корисні
навантаження половинної (`f16`) та одинарної (`f32`) точності розширюються до
`CborF64` через побітово точне перетворення. Пошкоджені текстові рядки UTF-8 —
включно з фрагментами невизначеної довжини, що розбивають багатобайтовий скаляр
Unicode між межами фрагментів — повертають `CborError.InvalidUtf8`.
`encode_canonical` сортує ключі мапи за порядком закодованих байтів згідно з
RFC 8949 §4.2 для детермінованого підписування.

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

Кодувальник автоматично обирає найменше дротове подання для кожного цілого
числа та контейнера. Декодувальник обробляє кожен фіксований, 8-бітовий,
16-бітовий та 32-бітовий варіант довжини, суворо перевіряє UTF-8 у `Str`
(`InvalidUtf8`), зберігаючи довільні байтові послідовності в `Bin` і `Ext`,
та відхиляє зайві байти після кореневого значення (`TrailingBytes`). Усі шість
лімітів `MAX_MSGPACK_*` обмежують виділення пам’яті та глибину рекурсії на
недовірених вхідних даних.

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

`encode` використовує стандартний алфавіт `+`/`/` із доповненням `=`.
`encode_url` (та його явний псевдонім `encode_url_no_pad`) використовує
URL-безпечний алфавіт `-`/`_` без доповнення відповідно до конвенцій JOSE/JWT.
`decode_url_no_pad` є псевдонімом для `decode_url`.

### Канонічність {#canonicality}

Обидва декодувальники дотримуються RFC 4648 §3.5: незначущі кінцеві біти в
останньому символі мають бути нулями (інакше `Base64ErrorKind.InvalidPadding`).
Обидва також відхиляють неканонічні форми доповнення, щоб різні закодовані
рядки не могли посилатися на одне й те саме корисне навантаження байтів у
перевірках токенів або відбитків:

| `n % 4` | Стандартний `decode` | URL-безпечний `decode_url` |
|---|---|---|
| 0 | Приймається (перевіряється кількість символів доповнення 0, 1 або 2 та узгодження кінцевої групи) | Приймається (ті самі правила, якщо присутній `=`) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (висячий символ) |
| 2 | Вимагає `==` (`AABB==`); відхиляє `AA` (`InvalidLength`) | Приймає `AA` (без доповнення) або `AA==`; відхиляє `AA=` (`InvalidLength`) |
| 3 | Вимагає `=` (`AAA=`); відхиляє `AAA` (`InvalidLength`) | Приймає `AAA` (без доповнення) або `AAA=`; відхиляє `AAA==` (`InvalidLength`) |

Неправильно сформоване доповнення всередині рядка, довжина якого кратна 4
(наприклад, понад два символи `=`, `A===` або ненульові кінцеві біти),
повертає `Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="API байтових зрізів (&[Byte] / List<Byte>)"}
На відміну від `core.encoding.base64` і `core.encoding.hex` — які кодують у
`Text` і декодують із `&Text` — **`core.encoding.base32` та `core.encoding.base58`
працюють над `&[Byte]` і повертають `List<Byte>`**. Перетворюйте за допомогою
`.as_bytes()` або `Text.from_utf8(...)` під час взаємодії з `Text`.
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

Алфавіт `Standard` (`A-Z`, `2-7`) використовується секретами TOTP/HOTP та
адресами onion v3. Алфавіт `ExtendedHex` (`0-9`, `A-V`) зберігає побайтовий
порядок сортування та використовується в іменах власників із гешами DNSSEC
NSEC3. Кодувальники видають символи у верхньому регістрі з доповненням `=` до
кратності 8 байтам; декодувальники нечутливі до регістру.

### Канонічність {#canonicality-1}

Невикористані молодші біти в останній п’ятірці мають дорівнювати нулю
(`Base32Error.TrailingBits`). Приймаються лише канонічні кількості символів
доповнення RFC 4648 `{0, 1, 3, 4, 6}`; неканонічні кількості завершуються з
помилкою `Base32Error.InvalidLength(pad)`:

| `pad` | Допустимо | Закодовано байтів |
|---|---|---|
| 0 | Так | 5 (повний блок) |
| 1 | Так | 4 |
| 2 | Ні | Неканонічно |
| 3 | Так | 3 |
| 4 | Так | 2 |
| 5 | Ні | Неканонічно |
| 6 | Так | 1 |
| 7, 8 | Ні | Неканонічно |

`decode_no_pad` і `decode_hex_no_pad` ігнорують пробільні символи ASCII та
приймають ввід без доповнення (наприклад, секрети QR-кодів автентифікаторів),
після чого застосовують ті самі перевірки канонічності та кінцевих бітів.

## `base58` — Base58 у стилі Bitcoin та Base58Check {#base58-bitcoin-style-base58-and-base58check}

Як і `base32`, `core.encoding.base58` працює із вхідними даними `&[Byte]` і
повертає `List<Byte>` замість `Text`.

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

Алфавіт `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` пропускає
`0`, `O`, `I` та `l`, щоб уникнути помилок візуального переписування. Початкові
байти `0x00` однозначно відображаються на початкові байти `'1'`. `encode_check` /
`decode_check` додають і перевіряють 4-байтову хвостову контрольну суму
подвійного SHA-256.

Оскільки перетворення в системі з основою 58 використовує арифметику великих
цілих чисел зі складністю декодування `O(N^2)`, `decode` примусово застосовує
`MAX_BASE58_INPUT_BYTES` (64 KiB) і відхиляє більші вхідні дані з
`Base58Error.InputTooLong`. Для великих двійкових корисних навантажень
використовуйте `base64`.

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

`encode` видає цифри в нижньому регістрі (`0-9`, `a-f`); `encode_upper` видає у
верхньому (`0-9`, `A-F`). `decode` приймає обидва регістри й відхиляє ввід
непарної довжини з `HexError { kind: HexErrorKind.InvalidLength, position, message }`,
а неприпустимі символи — з `HexErrorKind.InvalidChar`.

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

`encode_block` і `encode_bundle` формують канонічні обгортки
`-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` із перенесенням Base64
по 64 символи. `decode_all` валідує кожен блок послідовно та пропускає
міжблоковий преамбульний текст згідно з RFC 7468 §2 (повертаючи порожній `List`,
якщо жодного блока немає). `decode_one` валідує весь пакет і повертає його
перший блок (або `PemError.NoBlockFound`). Для інкрементного потокового читання
без сканування решти пакета створіть `PemReader` через `PemReader.new(&text)?`
і викликайте `reader.next_block()` до отримання `Maybe.None`.

## `varint` — varint у стилі SQLite і QUIC {#varint-sqlite-and-quic-varints}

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

### 1–9-байтові varint SQLite {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Кодування 1–9 байтів big-endian, що використовується у форматі файлів SQLite:
байти 1–8 несуть 7 бітів даних плюс біт продовження MSB, а байт 9 (коли до
нього доходить) несе 8 бітів даних без біта продовження. Покривається весь
знаковий діапазон `Int64`; від’ємні значення завжди використовують 9-байтову
форму, оскільки встановлено біт 63.

### 1/2/4/8-байтові varint QUIC (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Старші два біти першого байта обирають дротову ширину: `00` = 1 байт
(6-бітове, `< 64`), `01` = 2 байти (14-бітове, `< 16,384`), `10` = 4 байти
(30-бітове, `< 1,073,741,824`), і `11` = 8 байтів (62-бітове, до
`QUIC_VARINT_MAX = 2^62 - 1`). Кодувальники видають найкоротшу форму;
декодувальники приймають будь-яку допустиму ширину RFC 9000 §16.

:::warning{title="Угода про повернення кортежів і поведінка при переповненні"}
- `sqlite_decode(buf, start)` повертає `(value, bytes_consumed)` (1..9), тоді як
  `quic_decode(buf, start)` повертає `(value, next_pos)` (`start + len`). І
  `sqlite_skip`, і `quic_skip` повертають наступну позицію курсора `start + len`.
- `quic_encode_into` і `quic_encode` **панікують**, якщо `value > QUIC_VARINT_MAX`.
  На недовірених межах протоколу використовуйте `quic_try_encode_into`, що повертає
  `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`.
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

Константи універсальних тегів охоплюють набір X.509/PKIX: `TAG_BOOLEAN`
(`0x01`), `TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`), `TAG_OCTET_STRING`
(`0x04`), `TAG_NULL` (`0x05`), `TAG_OID` (`0x06`), `TAG_UTF8_STRING` (`0x0C`),
`TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`), `TAG_PRINTABLE_STRING` (`0x13`),
`TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING` (`0x16`), `TAG_UTC_TIME` (`0x17`),
`TAG_GENERALIZED_TIME` (`0x18`), `TAG_VISIBLE_STRING` (`0x1A`),
`TAG_UNIVERSAL_STRING` (`0x1C`) і `TAG_BMP_STRING` (`0x1E`).

### `DerReader` і кодувальники {#derreader-and-encoders}

| Категорія | API | Примітки |
|---|---|---|
| Конструювання та курсор | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` копіює ввід у власний `List<Byte>` |
| Перегляд і діапазон | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Інспектувати наступні елементи або вилучити сирі байти TBS без просування |
| Обрамлення | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` повертають обмежені підзчитувачі |
| Примітиви | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Суворі перевірки DER (канонічне булеве `0x00`/`0xFF`, мінімальні цілі числа, дійсні невикористані біти `0..=7`) |
| Рядки та час | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` повертає знакове `Int64` секунд епохи UTC (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Кодувальники | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Видають канонічні TLV-елементи DER |

`BitString.into_parts(self)` поглинає бітовий рядок і повертає
`(List<Byte>, UInt8)`, що містить октети корисного навантаження та кількість
кінцевих невикористаних бітів. Викликачі X.509 можуть перевіряти інтервали
чинності через `CertValidity.unix_bounds()` у `core.security.x509`.

## Див. також {#see-also}

- [`core.hash`](/uk/docs/stdlib/hash) — криптографічні та некриптографічні дайджести в парі з JCS, Base58Check і канонізацією BSON
- [`core.security.auth-primitives`](/uk/docs/stdlib/security/auth-primitives) — JWT (URL-безпечний Base64 + JSON) і COSE (канонічне кодування CBOR)
- [`core.database.postgres`](/uk/docs/stdlib/database-postgres) — драйвер PostgreSQL, що використовує `core.encoding.jsonb`
- [Рецепти JSON](/uk/docs/cookbook/json) — шаблони валідації схем і типізованого вилучення поверх `JsonValue`
