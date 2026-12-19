---
title: encoding
description: Кодирование и сериализация данных (JSON, CBOR, MessagePack, Base64/охваченное подмножество, hex, PEM, JCS, JSON Pointer, varint, DER)
status: regression-only
locale: "ru"
canonicalId: "stdlib/encoding"
canonicalSha256: "469ac231d84ef5d5"
slug: "/ru/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Слой 4.7 — Кодирование и сериализация данных**

Кодировщики и декодеры на чистом Verum для всех форматов обмена, которые
обычно требуются в промышленном коде. Модуль охватывает текстовые
кодировки (JSON, Base64/32/58, hex, PEM), двоичные сетевые форматы (CBOR,
MessagePack, DER, varint), а также критически важные для совместимости
«канонические» и «адресные» подформаты поверх них.

## Подмодули {#submodules}

| Подмодуль | Назначение | Стандарт |
|---|---|---|
| `encoding.json` | Разбор JSON в `JsonValue` и сериализация | RFC 8259 |
| `encoding.value` | Преобразование между JSON и общим типом `Value` | `core.encoding.value` |
| `encoding.jcs` | Схема канонизации JSON (детерминированная для подписи) | RFC 8785 |
| `encoding.json_pointer` | Синтаксис путей для поиска подзначений JSON | RFC 6901 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Двоичный кодировщик/декодер MessagePack | spec.md |
| `encoding.base64` | Base64 (+ URL-безопасный вариант) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (регистронезависимый, проверка завершающих битов) | RFC 4648 §6 |
| `encoding.base58` | Base58 в стиле Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Кодировщик в нижнем регистре + декодер hex | RFC 4648 §8 |
| `encoding.pem` | Текстовая обёртка PEM для бинарных блоков DER | RFC 7468 |
| `encoding.varint` | Целые переменной длины (varint) 1–9 байт в стиле SQLite | sqlite.org |
| `encoding.der` | ASN.1 Distinguished Encoding Rules | X.690 |

Две родственные кодировки varint находятся в стандартной библиотеке
рядом с соответствующими сетевыми форматами и здесь не дублируются:
**LEB128** — в `core.protobuf.wire` (формат Protocol Buffers, little-endian),
а **QUIC varint** — в `core.net.http3.frame` (с 1/2/4/8-байтовым префиксом
длины, RFC 9000 §16).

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

`JsonValue` реализует `PartialEq`. Массивы сравниваются поэлементно по
порядку. Объекты сравниваются по своим ключам и соответствующим
значениям независимо от порядка вставки. Строки сравниваются по их
содержимому в Unicode. Операция `test` в JSON Patch использует то же
сравнение. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` и `JsonFloat` считаются равными, если представляют одно и то же
число. Например, целое `9007199254740993` отличается от значения binary64
`9007199254740992.0`. Явно сконструированное `JsonFloat(Float.nan())`
не равно само себе, в том числе внутри массива или объекта. Обобщённый
код, сравнивающий значения JSON, может требовать `PartialEq`.

`parse` читает документ целиком и отклоняет лишние данные в конце,
комментарии, висячие запятые и строки в одинарных кавычках. Повторяющиеся
ключи объекта сохраняют последнее значение. `decode` является псевдонимом
для `parse`; `encode` — псевдонимом для `stringify`.

`parse_strict` добавляет передаваемый вызывающим ограничение в байтах и
отклоняет повторяющиеся декодированные ключи с ошибкой `DuplicateKey`,
включая такие записи в одном объекте, как `"name"` и `"\u006eame"`. Это
правило применяется и к вложенным объектам; один и тот же ключ в разных
объектах допускается. Лимит учитывает весь исходный UTF-8, включая
пробельные символы и escape-последовательности, до конструирования строк
и контейнеров JSON. Слишком большой документ возвращает
`DocumentTooLarge`; отрицательный лимит возвращает `InvalidLimit`. Нулевой
лимит не допускает ни одного непустого документа.

Оба полнодокументных парсера сохраняют ограничения парсера на вложенность,
строки и коллекции. `parse_value` читает одно значение и допускает
остаток входных данных, но не возвращает ни оставшийся ввод, ни
смещение. Это не инкрементальный событийный парсер.

При разборе строится владеющее дерево значений. Строки используют
хранилище `Text`; массивы и объекты — хранилища `List` и `Map`. Парсер
не даёт гарантий отсутствия аллокаций. Его результат всегда имеет тип
`JsonValue`: аннотация записи или `@derive(Deserialize)` не меняет тип
возвращаемого значения парсера. См. [кулинарную книгу по JSON](/ru/docs/cookbook/json)
для явной валидации полей.

`decode_bytes` конструирует текст с помощью `Text.from_utf8_lossy` перед
вызовом `parse`. Если некорректный UTF-8 должен быть отклонён, проверьте
байты через `Text.from_utf8` и обработайте эту ошибку до вызова
`parse_strict`.

`stringify` формирует компактный вывод в `Text`; `stringify_pretty`
использует фиксированный отступ в два пробела. Ни одна из функций не
принимает приёмник (writer) или параметры форматирования. Поля объектов
следуют в порядке итерации отображения без канонической сортировки ключей.
Проверяйте числа с плавающей точкой на конечность перед сериализацией;
сериализатор возвращает `Text` без результата с ошибкой валидации.

`JsonError` предоставляет поля `kind`, `message`, `line`, `column` и
`byte_offset`. Нумерация строк и столбцов парсера начинается с единицы.
Столбец отсчитывает байты UTF-8 от начала соответствующей строки. Байтовое
смещение начинается с нуля и отсчитывается от начала всего ввода.
Диагностика повторяющегося ключа указывает на открывающую кавычку
повторного ключа. Ошибка в конце ввода может иметь смещение, равное
длине ввода.

Вызывающий код может конструировать и обновлять эти диагностические
записи. Валидация полей на уровне приложения может использовать отдельные
диагностики для собственных правил. Публичные сигнатуры и поведение
парсера определены в
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` преобразует объекты JSON в записи `VMap` в порядке
итерации исходного отображения. Вложенные объекты и массивы сохраняют
своё содержимое. `to_json(&value)` возвращает `Result` и сообщает об
ошибке преобразования для байтовых массивов, UUID, значений decimal128,
меток времени и значений расширений.

Если в `VMap` повторяется имя поля объекта, `to_json` возвращает
`CeDuplicateMapKey(name)`. Функция `encode_value` в JSONB переносит эту
ошибку в `JbeBadValue`. `to_json_lossy` оставляет последнее значение для
каждого повторяющегося имени. `to_json_lossy(&value)` представляет метки
времени как целое число миллисекунд. Двоичные данные она записывает в
нижнем шестнадцатеричном регистре с префиксом `bytes:`, `uuid:`,
`decimal:` или `ext(tag):`. Например, байты
`[0_u8, 15_u8, 160_u8, 255_u8]` дают JSON-строку `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL-безопасный алфавит
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

Кодировщик по умолчанию добавляет выравнивание `=`. URL-безопасный вариант
использует `-_` вместо `+/` и опускает выравнивание (удобно для веб-URL).

### Каноничность {#canonicality}

Оба декодера соблюдают правило завершающих битов из RFC 4648 §3.5:
неиспользуемые младшие биты последнего символа должны быть нулевыми. Оба
также отклоняют неканонические формы выравнивания — ситуация, когда
несколько различных входных строк декодируются в одни и те же байты,
создаёт уязвимость неоднозначности (malleability) при проверках равенства
JWT / capability-токенов, поэтому декодеры трактуют неканоническое
выравнивание как `Base64Error.InvalidPadding`:

| `n % 4` | Стандартный `decode` | URL-безопасный `decode_url` |
|---|---|---|
| 0 | принимается (полный блок) | принимается |
| 1 | `InvalidLength` | `InvalidLength` (висячий хвост) |
| 2 | требует `==` (`AABB==`); отклоняет `AA` | принимает `AA` (без выравнивания) **или** `AA==`; отклоняет `AA=` (промежуточная форма) |
| 3 | требует `=` (`AAA=`); отклоняет `AAA` | принимает `AAA` (без выравнивания) **или** `AAA=`; отклоняет `AAA==` |

URL-безопасный ввод, смешивающий формы (например, `AA`, `AA=`, `AA==`,
декодирующиеся в один и тот же байт), теперь отклоняется с
`InvalidPadding` при наличии любого некорректного выравнивания — до
исправления URL-безопасный декодер принимал все три.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // нижний регистр
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Регистронезависимый декодер, кодировщик в нижнем регистре (соответствует RFC 4648 §8).

## `varint` — формат SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Форма от 1 до 9 байт в порядке big-endian, используемая во всём формате
файлов SQLite (см. [sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html),
раздел «Varint»). Байты 1–8 несут 7 бит данных + бит продолжения в
старшем бите (MSB); 9-й байт (если присутствует) хранит оставшиеся 8 бит
без бита продолжения. Охватывается весь диапазон знаковых `i64` —
отрицательные значения используют 9-байтовую форму, поскольку их старший
бит всегда установлен, в отличие от LEB128, где предварительно
выполняется zig-zag-кодирование.

Ошибки (`VarintErrorKind`):

| Вид | Когда возникает |
|---|---|
| `Truncated` | Входной буфер обрывается посередине varint или до 9-го байта |
| `Overflow` | Зарезервировано для будущих расширений; ни одно значение `i64` её не вызывает |

## `jcs` — схема канонизации JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` требует уникальных имён полей JSON. Повторяющийся
ключ отклоняется даже тогда, когда одно из написаний использует
Unicode-экранирование. Канонические объекты сортируют имена своих полей по
кодовым единицам UTF-16, включая вложенные объекты.

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

Детерминированная сериализация JSON, необходимая для процессов
подписи — побайтово идентичный вывод независимо от порядка вставки
ключей в отображении, чтобы подписывающий и проверяющий получали один и
тот же вход.

| Правило | § | Эффект |
|---|---|---|
| Ключи отсортированы по кодовой единице UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Без пробелов | 3.2.4 | компактная форма |
| Целочисленные float сворачиваются | 3.2.2.1 | `1.0` → `1` |
| Минимальное экранирование строк | 3.2.1 | только `"`, `\`, U+0000..U+001F |

Используется в JWS-on-JSON, W3C Verifiable Credentials, DID, событиях
комнат Matrix, подписанных манифестах сборки.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Символы за пределами основной многоязыковой плоскости (U+10000+)
преобразуются в суррогатные пары UTF-16 перед сравнением, чтобы порядок
сортировки совпадал с формой `JSON.stringify(sorted)`, используемой
другими реализациями JCS. Значения `NaN` / ±Inf возвращают
`UnsupportedValue` — JSON не может их представить.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Синтаксис путей для обращения к конкретному подзначению внутри
JSON-документа. Базовый строительный блок для JSON Patch (RFC 6902),
OpenAPI `$ref`, обхода JSON Schema и операционных преобразований CRDT.

| Токен | Пример | Значение |
|---|---|---|
| `""` | корень | весь документ |
| `"/foo"` | `document["foo"]` | свойство по имени |
| `"/foo/0"` | `document["foo"][0]` | индекс массива |
| `"/a~1b"` | `document["a/b"]` | экранированный `/` |
| `"/m~0n"` | `document["m~n"]` | экранированный `~` |

API-построитель для программного конструирования:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` возвращает `Maybe.Some(Int)` для обоих целочисленных
основных типов CBOR, когда декодированное значение помещается в `Int`.
Прочие типы значений и целые числа вне диапазона возвращают `Maybe.None`.
Полезная нагрузка отрицательного целого со значением ноль представляет −1.

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Компактный самоописывающийся двоичный формат, используемый в COSE (RFC 9052),
CWT (RFC 8392), аттестации WebAuthn, полезных нагрузках IoT / CoAP и
собственном заголовке дискового кэша стандартной библиотеки Verum.

Охват типов: беззнаковые и отрицательные целые, байтовые строки,
текстовые строки, массивы, отображения, тегированные значения,
bool/null/undefined, числа с плавающей точкой половинной, одинарной и
двойной точности. Декодер принимает как определённые, так и
неопределённые формы длины; кодировщик выдаёт только определённую
длину (согласно рекомендации §4.1). Полезные нагрузки `f16`/`f32`
расширяются до `f64` посредством побитово точного ручного преобразования —
без зависимости от интринсиков приведения float.

Некорректная текстовая строка возвращает `CborError.InvalidUtf8`. Каждый
фрагмент текстовой строки неопределённой длины должен содержать целые
скалярные значения Unicode. Разбиение байтов одного скаляра между
фрагментами также возвращает эту ошибку.

`encode_canonical` сортирует ключи отображений в лексикографическом
порядке закодированных байтов для детерминированного подписания (форма,
требуемая COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Двоичная альтернатива JSON, используемая в Redis RESP3, адаптере MySQL
от Pinterest, PyPy, библиотеках msgpack для Erlang / Ruby / Python.
Полный охват типов: nil / bool / int (диапазон u64 / i64 с кодированием
в наименьший контейнер) / float32 / float64 / str / bin / array /
map / ext. Кодировщик автоматически выбирает самую компактную сетевую
форму для каждого значения; декодер обрабатывает все варианты
фиксированной длины и 8/16/32-битной длины.

Вложенность ограничена значением `MAX_MSGPACK_NESTING = 128`;
патологические входные данные возвращают `NestingTooDeep` вместо
переполнения стека. Лишние байты после завершённого значения возвращают
`TrailingBytes` — без тихого частичного разбора.

Декодирование некорректной строковой полезной нагрузки возвращает
`MsgPackError.InvalidUtf8`. Двоичные полезные нагрузки сохраняют
произвольные байты, включая `0xFF`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 стандартный алфавит
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 алфавит ExtendedHex
};
```

Стандартный алфавит `A-Z` + `2-7`, регистронезависимый при декодировании,
с выравниванием `=` до кратности 8 символам. Алфавит ExtendedHex
`0-9` + `A-V` (используется для хешированных имён владельцев NSEC3 —
сохраняет порядок сортировки исходных байтов).

### Каноничность {#canonicality-1}

Проверка завершающих битов: неиспользуемые младшие биты последнего
квинтета ДОЛЖНЫ быть нулевыми (ненулевые → `TrailingBits`). Помимо этого,
декодеры отклоняют неканоническое число символов выравнивания. RFC 4648 §6
фиксирует `pad ∈ {0, 1, 3, 4, 6}` (кодирование 5 / 4 / 3 / 2 / 1 байта);
другие количества позволили бы злоумышленнику подделать несколько разных
кодировок одного и того же секрета TOTP или onion-адреса путём изменения
неиспользуемых значимых символов. Декодеры сообщают об этом как
`Base32Error.InvalidLength(pad)`:

| pad | Допустимо | Закодировано байт |
|---|---|---|
| 0 | да | 5 (полный блок) |
| 1 | да | 4 |
| 2 | **нет** | неканонично |
| 3 | да | 3 |
| 4 | да | 2 |
| 5 | **нет** | неканонично |
| 6 | да | 1 |
| 7, 8 | **нет** | неканонично |

`decode_no_pad` / `decode_hex_no_pad` принимают входные данные в стиле
QR-кодов, опускающие выравнивание — используется для передачи секретов
TOTP (Google Authenticator). Синтезируемое выравнивание всегда попадает в
каноническое множество, поэтому действует та же проверка.

## `base58` — формат Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Алфавит `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(исключены `0`, `O`, `I`, `l`, чтобы избежать путаницы при ручном
копировании). Ведущие нулевые байты отображаются в ведущие единицы `1`
(классическое правило Bitcoin). `encode_check` / `decode_check` добавляют
4-байтовый суффикс двойного SHA-256 — вероятность того, что замена
одного символа пройдёт проверку, равна `2^-32`.

Используется в устаревших адресах Bitcoin (P2PKH / P2SH), публичных
ключах Solana, Stellar StrKey, IPFS v0 CID, субадресах Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` кодирует и декодирует именованные блоки. Каждый
`PemBlock` предоставляет свою метку и декодированные байты.
`encode_block` и `encode_bundle` переносят Base64 по 64 символа.

`decode_all` валидирует пакет и возвращает все блоки в порядке их следования
во входных данных. `decode_one` также валидирует пакет и возвращает его
первый блок. Для инкрементального чтения создайте `PemReader` с помощью
`PemReader.new(&text)`. Каждый вызов `next_block()` возвращает блок,
конец ввода или `PemError`. Ридер пропускает преамбулу и при чтении
каждого блока проверяет совпадение меток, данные Base64 и ограничения размера.

## `der` {#der}

`DerReader.peek_tag()` возвращает следующий тег ASN.1 и сохраняет позицию
курсора. `read_tag_length()` возвращает тег и длину полезной нагрузки и
сдвигает курсор к первому байту полезной нагрузки. Литерал `Tag` имеет
три публичных поля: `class_` хранит `TagClass`, `constructed` — бит
конструктивности, а `number` — декодированный номер тега `UInt32`.

`DerReader.new(input)` копирует входной срез во владеющий список байтов.
Используйте `position()` для получения текущего байтового смещения ридера.
Парсер в другом модуле может конструировать запись `DerError` с полями
`kind`, `position` и `message` и читать эти поля при возврате ошибки декодером.

`read_utc_time()` и `read_generalized_time()` проверяют григорианскую дату,
время суток и завершающий маркер UTC. Разобранное значение `DerTime`
предоставляет метод `unix_seconds()`. Годы UTCTime с 50 по 99 относятся
к 1950–1999, а годы с 00 по 49 — к 2000–2049. Даты до 1970 года дают
отрицательные метки времени Unix. Вызывающий код X.509 может использовать
`CertValidity.unix_bounds()` для чтения обеих включительных границ.

`DerReader.skip_element()` потребляет один полный тег, длину и полезную
нагрузку. Усечённый элемент возвращает `DerError`. Декодированный
`BitString` имеет метод `into_parts()`, возвращающий его байты и число
неиспользуемых битов в последнем байте.

## Пример — обратимость JSON {#example-json-round-trip}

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
