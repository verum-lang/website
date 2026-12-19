---
title: Кодирование (encoding)
description: Кодирование и сериализация данных (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)
status: regression-only
locale: "ru"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/ru/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Слой 4.7 — Кодирование и сериализация данных**

Кодеры и декодеры на чистом Verum для всех форматов обмена данными,
к которым обычно обращается промышленный код. Модуль охватывает текстовые
кодировки (JSON, Base64/32/58, hex, PEM), бинарные форматы (CBOR,
MessagePack, DER, varint), а также критически важные для совместимости
«канонические» и «указательные» подформаты поверх них.

## Подмодули {#submodules}

| Подмодуль | Назначение | Спецификация |
|-----------|---------|-----------|
| `encoding.json` | Парсинг JSON в `JsonValue` и сериализация | RFC 8259 |
| `encoding.jsonb` | Бинарный конверт JSON с префиксом версии | `core.encoding.jsonb` |
| `encoding.value` | Преобразование между JSON и общим типом `Value` | `core.encoding.value` |
| `encoding.jcs` | Схема канонизации JSON (детерминированная для подписи) | RFC 8785 |
| `encoding.json_pointer` | Синтаксис путей для поиска подзначений в JSON | RFC 6901 |
| `encoding.json_patch` | Преобразования документов JSON Patch | RFC 6902 |
| `encoding.bson` | Кодек бинарных документов JSON | BSON v1.1 |
| `encoding.cbor` | Компактное бинарное представление объектов (CBOR) | RFC 8949 |
| `encoding.msgpack` | Бинарный кодер/декодер MessagePack | spec.md |
| `encoding.base64` | Base64 (+ URL-безопасный вариант) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (без учёта регистра, проверка завершающих битов) | RFC 4648 §6 |
| `encoding.base58` | Base58 в стиле Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Кодер в нижнем регистре + декодер шестнадцатеричной записи | RFC 4648 §8 |
| `encoding.pem` | Текстовый конверт PEM для данных DER | RFC 7468 |
| `encoding.varint` | 1–9-байтовые varint SQLite и 1/2/4/8-байтовые varint QUIC | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules (DER) | X.690 |

**LEB128** (формат Protocol Buffers, little-endian) находится рядом со своим
форматом передачи в `core.protobuf.wire` и здесь не дублируется.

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

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` реализует протокол `PartialEq`. Массивы сравниваются поэлементно по порядку.
Объекты сравниваются по ключам и соответствующим значениям независимо от порядка
вставки. Строки сравниваются по их содержимому Unicode. Операция `test` в JSON Patch
использует то же сравнение ([RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6)).

`JsonInt` и `JsonFloat` считаются равными, когда представляют одно и то же число.
Например, целое число `9007199254740993` отличается от значения binary64
`9007199254740992.0`. Напрямую сконструированное значение `JsonFloat(Float.nan())`
не равно само себе, в том числе внутри массива или объекта. Обобщённый код,
сравнивающий значения JSON, может требовать `PartialEq`.

`parse` считывает целый документ и отклоняет лишнее содержимое в конце, комментарии,
висячие запятые и строки в одинарных кавычках. При повторяющихся ключах объекта
сохраняется последнее значение. `decode` является псевдонимом для `parse`;
`encode` — псевдонимом для `stringify`.

`parse_strict` добавляет задаваемый вызывающей стороной предел в байтах и отклоняет
повторяющиеся декодированные ключи с ошибкой `DuplicateKey`, включая варианты написания
вроде `"name"` и `"\u006eame"` в одном объекте. Это правило применяется и ко вложенным
объектам; одинаковый ключ в разных объектах допускается. Предел учитывает весь исходный
текст UTF-8, включая пробелы и escape-последовательности, до конструирования JSON-строк
или контейнеров. Слишком большой документ возвращает `DocumentTooLarge`; отрицательный
предел возвращает `InvalidLimit`. Нулевой предел не допускает ни одного непустого документа.

Оба парсера полных документов сохраняют ограничения парсера на глубину вложенности,
длину строк и размер коллекций. `parse_value` считывает одно значение и допускает
остаток входных данных, но не возвращает ни оставшийся ввод, ни смещение. Это не
инкрементальный событийный парсер.

Парсинг строит дерево значений с владением. Строки используют хранилище `Text`; массивы
и объекты используют `List` и `Map`. Парсер не даёт гарантии нулевого выделения памяти.
Его результат всегда имеет тип `JsonValue`: аннотация типа-записи или
`@derive(Deserialize)` не изменяет возвращаемый тип парсера. Явную валидацию полей см. в
[сборнике рецептов по JSON](/ru/docs/cookbook/json).

`decode_bytes` конструирует текст с помощью `Text.from_utf8_lossy` перед вызовом
`parse`. Когда некорректный UTF-8 должен быть отклонён, проверьте байты через
`Text.from_utf8` и обработайте эту ошибку до вызова `parse_strict`.

`stringify` формирует компактный вывод в `Text`; `stringify_pretty` использует
фиксированный отступ в два пробела. Ни одна из функций не принимает приёмник записи (writer sink)
или параметры форматирования. Поля объектов следуют порядку итерации отображения без
канонической сортировки ключей. Проверяйте числа с плавающей точкой на конечность перед
сериализацией: сериализатор возвращает `Text` без результата ошибки валидации.

`JsonError` предоставляет поля `kind`, `message`, `line`, `column` и `byte_offset`.
Номера строк и столбцов парсера начинаются с единицы. Столбец отсчитывает байты UTF-8
от начала строки. Байтовое смещение начинается с нуля и отсчитывается от начала всего
ввода. Диагностика дублирующегося ключа указывает на открывающую кавычку повторного
ключа. Ошибка в конце ввода может иметь смещение, равное длине входных данных.

Вызывающий код может конструировать и обновлять эти диагностические записи. Валидация
полей приложения может использовать отдельные диагностики для своих правил.
Публичные сигнатуры и поведение парсера определены в
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` преобразует объекты JSON в записи `VMap` в порядке итерации
исходного отображения. Вложенные объекты и массивы сохраняют своё содержимое.
`to_json(&value)` возвращает `Result` и сообщает об ошибке преобразования для
байтов, UUID, значений decimal128, временных меток и значений расширений.

Если в `VMap` повторяется имя ключа объекта, `to_json` возвращает `CeDuplicateMapKey(name)`.
Функция JSONB `encode_value` переносит эту ошибку в `JbeBadValue`.
`to_json_lossy` сохраняет последнее значение для каждого повторяющегося имени.
`to_json_lossy(&value)` представляет временные метки как целые миллисекунды.
Бинарные данные записываются в нижнем шестнадцатеричном регистре с префиксом `bytes:`,
`uuid:`, `decimal:` или `ext(tag):`. Например, байты
`[0_u8, 15_u8, 160_u8, 255_u8]` дают JSON-строку `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL-безопасный алфавит
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

Кодер по умолчанию добавляет выравнивание `=`. URL-безопасный вариант использует `-_`
вместо `+/` и опускает выравнивание (удобно для веб-среды).

### Каноничность {#canonicality}

Оба декодера проверяют правило завершающих битов RFC 4648 §3.5:
неиспользуемые младшие биты последнего символа должны быть равны нулю. Оба также
отклоняют неканонические формы выравнивания — ситуация, когда несколько различных
входных строк декодируются в одни и те же байты, создаёт поверхность пластичности
(malleability) для проверок равенства JWT и токенов полномочий, поэтому декодеры
обрабатывают неканоническое выравнивание как `Base64Error.InvalidPadding`:

| `n % 4` | Стандартный `decode` | URL-безопасный `decode_url` |
|---------|-------------------|------------------------|
| 0 | принимается (полный блок) | принимается |
| 1 | `InvalidLength` | `InvalidLength` (висячий хвост) |
| 2 | требует `==` (`AABB==`); отклоняет `AA` | принимает `AA` (без выравнивания) **или** `AA==`; отклоняет `AA=` (промежуточная форма) |
| 3 | требует `=` (`AAA=`); отклоняет `AAA` | принимает `AAA` (без выравнивания) **или** `AAA=`; отклоняет `AAA==` |

URL-безопасный ввод с некорректной формой выравнивания (например, `AA=` или `AAA==`)
отклоняется с ошибкой `InvalidPadding`.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // нижний регистр
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Декодер не зависит от регистра, кодер использует нижний регистр (соответствует RFC 4648 §8).

## `varint` — в стиле SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Big-endian форма длиной 1–9 байт, используемая во всём формате файлов SQLite (см.
[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html),
раздел «Varint»). Байты 1–8 несут 7 бит данных + бит продолжения в старшем бите (MSB);
байт 9 (если присутствует) хранит оставшиеся 8 бит без бита продолжения. Покрывается
весь диапазон знакового i64 — отрицательные значения используют 9-байтовую форму,
поскольку их старший бит всегда установлен, в отличие от LEB128, который сначала
применяет zig-zag кодирование.

Ошибки (`VarintErrorKind`):

| Вариант | Когда возникает |
|------|------|
| `Truncated` | Входной буфер обрывается посередине varint или до 9-го байта |
| `Overflow` | Зарезервировано для будущих расширений; ни одно значение i64 не вызывает её |

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` требует уникальных имён полей JSON. Повторный ключ отклоняется,
даже если одно из написаний использует Unicode-экранирование. Канонические объекты
сортируют имена своих полей по кодовым единицам UTF-16, включая вложенные объекты.

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

Детерминированная сериализация JSON, необходимая в сценариях подписи —
побайтово идентичный вывод независимо от порядка вставки ключей в отображение,
чтобы подписывающая и проверяющая стороны получали одинаковый вход.

| Правило | §   | Эффект |
| ---- | --- | ------ |
| Сортировка ключей по кодовым единицам UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Без пробелов | 3.2.4 | компактная форма |
| Целочисленные float сворачиваются | 3.2.2.1 | `1.0` → `1` |
| Минимальное экранирование строк | 3.2.1 | только `"`, `\`, U+0000..U+001F |

Используется в JWS-on-JSON, W3C Verifiable Credentials, DID, событиях комнат Matrix,
подписанных манифестах сборок.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Символы вне основной многоязычной плоскости (U+10000+) декодируются в суррогатные
пары UTF-16 перед сравнением, чтобы порядок сортировки совпадал с формой
`JSON.stringify(sorted)`, используемой другими реализациями JCS.
Значения `NaN` / ±Inf возвращают `UnsupportedValue` — JSON не может их представить.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Синтаксис путей для обращения к конкретному подзначению внутри документа
JSON. Базовый строительный блок для JSON Patch (RFC 6902),
OpenAPI `$ref`, обхода JSON Schema и операционных преобразований CRDT.

| Токен | Пример | Значение |
| ----- | ------- | ------- |
| `""` | корень | весь документ |
| `"/foo"` | `document["foo"]` | свойство по имени |
| `"/foo/0"` | `document["foo"][0]` | индекс массива |
| `"/a~1b"` | `document["a/b"]` | экранированный `/` |
| `"/m~0n"` | `document["m~n"]` | экранированный `~` |

API построителя для программного конструирования:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` возвращает `Maybe.Some(Int)` для любого целочисленного
основного типа CBOR, если декодированное значение помещается в `Int`. Другие типы
значений и целые числа вне диапазона возвращают `Maybe.None`. Полезная нагрузка
отрицательного целого числа, равная нулю, представляет −1.

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Компактный самоописывающийся бинарный формат, используемый в COSE (RFC 9052),
CWT (RFC 8392), аттестации WebAuthn, полезных нагрузках IoT / CoAP и
заголовке дискового кеша стандартной библиотеки Verum.

Покрытие типов: беззнаковые и отрицательные целые числа, байтовые строки, текстовые
строки, массивы, отображения, тегированные значения, bool/null/undefined,
числа с плавающей точкой половинной/одинарной/двойной точности. Декодер принимает формы
определённой и неопределённой длины; кодер выводит только форму определённой длины (согласно
рекомендации §4.1). Значения f16/f32 расширяются до f64 посредством побитово
точного ручного преобразования — без зависимости от интринсика приведения float.

Некорректная текстовая строка возвращает `CborError.InvalidUtf8`. Каждый фрагмент
текстовой строки неопределённой длины должен содержать полные скаляры Unicode. Разделение
байтов одного скаляра между фрагментами также возвращает эту ошибку.

`encode_canonical` сортирует ключи отображений в лексикографическом порядке
закодированных байтов для детерминированной подписи (форма, требуемая COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Бинарная альтернатива JSON, используемая в Redis RESP3, адаптере MySQL в Pinterest,
PyPy и библиотеках msgpack для Erlang / Ruby / Python. Полное покрытие типов:
nil / bool / int (диапазон u64 / i64 с кодированием в наименьший контейнер) /
float32 / float64 / str / bin / array / map / ext. Кодер автоматически выбирает
наиболее компактную форму представления для каждого значения; декодер обрабатывает
все варианты с фиксированной длиной и длиной 8/16/32 бит.

Глубина вложенности ограничена значением `MAX_MSGPACK_NESTING = 128`; патологические
входные данные возвращают `NestingTooDeep`, не переполняя стек. Лишние байты после
завершённого значения возвращают `TrailingBytes` — никакого молчаливого частичного разбора.

Декодирование некорректной строковой нагрузки возвращает `MsgPackError.InvalidUtf8`.
Бинарные нагрузки сохраняют произвольные байты, включая 0xFF.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 стандартный алфавит
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 алфавит ExtendedHex
};
```

Стандартный алфавит `A-Z` + `2-7`, регистронезависимый при декодировании,
с выравниванием `=` до кратности 8 символам. Алфавит ExtendedHex
`0-9` + `A-V` (используется для хешированных имён владельцев NSEC3 — сохраняет
порядок сортировки исходных байтов).

### Каноничность {#canonicality-1}

Проверка завершающих битов: неиспользуемые младшие биты последнего
квинтета ДОЛЖНЫ быть равны нулю (ненулевое значение → `TrailingBits`). Вдобавок
декодеры отклоняют неканоническое количество символов выравнивания. RFC 4648 §6
фиксирует `pad ∈ {0, 1, 3, 4, 6}` (кодирующих 5 / 4 / 3 / 2 / 1
байт); иные значения позволили бы злоумышленнику подделать несколько
различных кодировок одного и того же секрета TOTP или onion-адреса, меняя
неиспользуемые значащие символы. Декодеры сообщают об этом как
`Base32Error.InvalidLength(pad)`:

| pad | Допустимо | Закодировано байтов |
|-----|-----------|---------------------|
| 0 | да | 5 (полный блок) |
| 1 | да | 4 |
| 2 | **нет** | неканоническое |
| 3 | да | 3 |
| 4 | да | 2 |
| 5 | **нет** | неканоническое |
| 6 | да | 1 |
| 7, 8 | **нет** | неканоническое |

`decode_no_pad` / `decode_hex_no_pad` принимают входные данные в стиле QR-кодов,
где выравнивание опущено — используется при обмене секретами TOTP
(Google Authenticator). Синтезируемое выравнивание всегда попадает в каноническое
множество, поэтому действует та же проверка.

## `base58` — в стиле Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Алфавит `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(исключает `0`, `O`, `I`, `l`, чтобы избежать путаницы при ручном копировании).
Ведущие нулевые байты преобразуются в ведущие символы `1` (классическое
правило Bitcoin). `encode_check` / `decode_check` добавляют 4-байтовый
суффикс двойного SHA-256 — вероятность того, что изменение одного символа
пройдёт проверку, составляет $2^{-32}$.

Используется в устаревших адресах Bitcoin (P2PKH / P2SH), публичных ключах
Solana, Stellar StrKey, CID v0 в IPFS, субадресах Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` кодирует и декодирует маркированные блоки. Каждый
`PemBlock` предоставляет свою метку и декодированные байты. `encode_block` и
`encode_bundle` переносят строки Base64 каждые 64 символа.

`decode_all` проверяет весь набор блоков и возвращает каждый блок в порядке ввода.
`decode_one` также проверяет весь набор и возвращает его первый блок.
Для инкрементального чтения создайте `PemReader` через `PemReader.new(&text)`.
Каждый вызов `next_block()` возвращает блок, конец ввода или ошибку
`PemError`. Ридер пропускает преамбулу и проверяет совпадение меток,
данные Base64 и ограничения размера по мере чтения каждого блока.

## `der` {#der}

`DerReader.peek_tag()` возвращает следующий тег ASN.1, сохраняя положение курсора.
`read_tag_length()` возвращает тег и длину полезной нагрузки и сдвигает курсор
к первому байту нагрузки. Значение `Tag` имеет три публичных поля: `class_`
хранит `TagClass`, `constructed` — бит составного типа, а `number` —
декодированный номер тега `UInt32`.

`DerReader.new(input)` копирует входной срез во владеющий список байтов.
Используйте `position()`, чтобы узнать текущее байтовое смещение ридера.
Парсер из другого модуля может сконструировать запись `DerError` с полями `kind`,
`position` и `message` и читать эти поля при возврате ошибки декодером.

`read_utc_time()` и `read_generalized_time()` проверяют григорианскую дату,
время суток и завершающий маркер UTC. Разобранное значение `DerTime` предоставляет
`unix_seconds()`. Годы UTCTime с 50 по 99 относятся к 1950–1999,
а годы с 00 по 49 — к 2000–2049. Даты до 1970 года дают отрицательные
метки времени Unix. Пользователи X.509 могут вызывать `CertValidity.unix_bounds()`
для чтения обеих включительных границ.

`DerReader.skip_element()` потребляет один полный элемент: тег, длину и нагрузку.
Усечённый элемент возвращает `DerError`. Декодированный `BitString` имеет метод
`into_parts()`, который возвращает его байты и число неиспользуемых битов
в последнем байте.

## Пример — преобразование JSON туда и обратно {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Пример — кодирование bearer-токена {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
