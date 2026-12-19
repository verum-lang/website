---
title: encoding
description: "Кодування та серіалізація даних (JSON, CBOR, MessagePack, Base64/покрита підмножина, hex, PEM, JCS, JSON Pointer, varint, DER)"
status: regression-only
locale: "uk"
canonicalId: "stdlib/encoding"
canonicalSha256: "469ac231d84ef5d5"
slug: "/uk/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Шар 4.7 — Кодування та серіалізація даних**

Кодувальники й декодувальники на чистому Verum для кожного мережевого формату,
який зазвичай використовується в продакшн-коді. Модуль охоплює текстові
кодування (JSON, Base64/32/58, hex, PEM), двійкові мережеві формати (CBOR,
MessagePack, DER, varint), а також критичні для сумісності «канонічні» та
«вказівникові» підформати поверх них.

## Підмодулі {#submodules}

| Підмодуль | Призначення | Посилання |
|-----------|-------------|-----------|
| `encoding.json` | Розбір JSON у `JsonValue` та серіалізація | RFC 8259 |
| `encoding.value` | Перетворення між JSON і спільним типом `Value` | `core.encoding.value` |
| `encoding.jcs` | Схема канонізації JSON (детермінована для підписування) | RFC 8785 |
| `encoding.json_pointer` | Синтаксис шляхів для пошуку підзначень JSON | RFC 6901 |
| `encoding.cbor` | Стисле двійкове подання об'єктів (CBOR) | RFC 8949 |
| `encoding.msgpack` | Двійковий кодувальник/декодувальник MessagePack | spec.md |
| `encoding.base64` | Base64 (+ URL-безпечний варіант) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (без урахування регістру, перевірка кінцевих бітів) | RFC 4648 §6 |
| `encoding.base58` | Base58 у стилі Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Шістнадцятковий кодувальник у нижньому регістрі + декодувальник | RFC 4648 §8 |
| `encoding.pem` | Текстова обгортка PEM для блобів DER | RFC 7468 |
| `encoding.varint` | 1–9-байтні varint у стилі SQLite | sqlite.org |
| `encoding.der` | Правила розрізнювального кодування ASN.1 (DER) | X.690 |

Два споріднені кодування varint містяться у стандартній бібліотеці поруч із
мережевими форматами, які їх потребують, і тут не дублюються: **LEB128**
розташований у `core.protobuf.wire` (стиль Protocol Buffers, little-endian),
а **QUIC varint** — у `core.net.http3.frame` (1/2/4/8-байтні з префіксом
довжини, RFC 9000 §16).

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

`JsonValue` реалізує `PartialEq`. Масиви порівнюються поелементно по порядку.
Об'єкти порівнюють свої ключі та відповідні значення незалежно від порядку
вставлення. Рядки порівнюються за їхнім вмістом Unicode. Операція `test`
у JSON Patch використовує те саме порівняння. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` і `JsonFloat` порівнюються як рівні, коли представляють одне й те саме
число. Наприклад, ціле `9007199254740993` відрізняється від значення binary64
`9007199254740992.0`. Безпосередньо сконструйоване `JsonFloat(Float.nan())`
не дорівнює саме собі, зокрема всередині масиву чи об'єкта. Узагальнений код,
що порівнює значення JSON, може вимагати `PartialEq`.

`parse` читає повний документ і відхиляє зайвий вміст наприкінці, коментарі,
висячі коми та рядки в одинарних лапках. Повторювані ключі об'єкта зберігають
останнє значення. `decode` є псевдонімом для `parse`; `encode` — псевдонімом
для `stringify`.

`parse_strict` додає заданий викликувачем байтовий ліміт і відхиляє повторювані
декодовані ключі з помилкою `DuplicateKey`, включно з написаннями на кшталт
`"name"` і `"\u006eame"` в одному об'єкті. Це правило застосовується до
вкладених об'єктів; однаковий ключ в окремих об'єктах дозволяється. Ліміт
підраховує весь вхідний текст UTF-8, включно з пропусками та escape-послідовностями,
ще до конструювання рядків чи контейнерів JSON. Занадто великий документ
повертає `DocumentTooLarge`; від'ємний ліміт повертає `InvalidLimit`.
Нульовий ліміт не допускає жодного непорожнього документа.

Обидва парсери повного документа зберігають обмеження парсера на вкладеність,
рядки та колекції. `parse_value` читає одне значення і допускає зайвий вміст
наприкінці, але не повертає ні залишку входу, ні зміщення. Це не інкрементальний
подієвий парсер.

Розбір будує дерево значень у власності. Рядки використовують сховище `Text`;
масиви та об'єкти використовують сховища `List` і `Map`. Парсер не має
гарантії нульових алокацій. Його результатом завжди є `JsonValue`: анотація
запису або `@derive(Deserialize)` не змінює тип повернення парсера. Див.
[кулінарну книгу JSON](/uk/docs/cookbook/json) щодо явної валідації полів.

`decode_bytes` конструює текст через `Text.from_utf8_lossy` перед викликом
`parse`. Коли некоректний UTF-8 потрібно відхиляти, перевірте байти через
`Text.from_utf8` і обробіть цю помилку перед викликом `parse_strict`.

`stringify` формує компактний вивід у `Text`; `stringify_pretty` використовує
фіксований відступ у два пробіли. Жодна з функцій не приймає приймач запису
чи параметри форматування. Елементи об'єкта йдуть у порядку ітерації мапи без
канонічного сортування ключів. Перевіряйте значення з рухомою комою на скінченність
перед серіалізацією; серіалізатор повертає `Text` без результату помилки валідації.

`JsonError` надає поля `kind`, `message`, `line`, `column` і `byte_offset`.
Номери рядків і стовпців парсера починаються з одиниці. Стовпець рахує байти
UTF-8 від початку свого рядка. Байтове зміщення починається з нуля й рахується
від початку всього входу. Діагностика дубльованого ключа вказує на відкривальну
лапку повтореного ключа. Помилка в кінці входу може мати зміщення, що дорівнює
довжині входу.

Викликувачі можуть конструювати та оновлювати ці діагностичні записи.
Валідація полів застосунку може використовувати окрему діагностику для власних
правил. Публічні сигнатури та поведінка парсера визначені у
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` перетворює об'єкти JSON на записи `VMap` у порядку ітерації
вихідної мапи. Вкладені об'єкти та масиви зберігають свій вміст.
`to_json(&value)` повертає `Result` і повідомляє помилку перетворення для
байтів, UUID, значень decimal128, міток часу та значень розширень.

Якщо `VMap` повторює ім'я об'єкта, `to_json` повертає `CeDuplicateMapKey(name)`.
Функція `encode_value` у JSONB переносить цю помилку в `JbeBadValue`.
`to_json_lossy` зберігає останнє значення для кожного повтореного імені.
`to_json_lossy(&value)` подає мітки часу як цілі мілісекунди.
Двійкові дані вона записує у нижньому шістнадцятковому регістрі з префіксом
`bytes:`, `uuid:`, `decimal:` або `ext(tag):`. Наприклад, байти
`[0_u8, 15_u8, 160_u8, 255_u8]` дають рядок JSON `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL-безпечна абетка
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

Стандартний кодувальник додає вирівнювання `=`. URL-безпечний варіант
використовує `-_` замість `+/` та опускає вирівнювання (зручно для вебу).

### Канонічність {#canonicality}

Обидва декодувальники дотримуються правила кінцевих бітів RFC 4648 §3.5:
невикористані молодші біти останнього символу мають дорівнювати нулю. Обидва
також відхиляють неканонічні форми вирівнювання — ситуація, коли кілька
різних вхідних рядків декодуються в ті самі байти, створює поверхню
піддатливості (malleability) для перевірок рівності JWT / токенів повноважень,
тож декодувальники трактують неканонічне вирівнювання як `Base64Error.InvalidPadding`:

| `n % 4` | Стандартний `decode` | URL-безпечний `decode_url` |
|---------|-------------------|------------------------|
| 0 | приймається (повний блок) | приймається |
| 1 | `InvalidLength` | `InvalidLength` (висячий хвіст) |
| 2 | вимагає `==` (`AABB==`); відхиляє `AA` | приймає `AA` (без вирівнювання) **або** `AA==`; відхиляє `AA=` (проміжна форма) |
| 3 | вимагає `=` (`AAA=`); відхиляє `AAA` | приймає `AAA` (без вирівнювання) **або** `AAA=`; відхиляє `AAA==` |

URL-безпечний вхід, що змішує форми (наприклад, `AA`, `AA=`, `AA==`, які всі
декодуються в один і той самий байт), тепер відхиляється з `InvalidPadding`
щоразу, коли присутнє будь-яке вирівнювання — до виправлення URL-безпечний
декодувальник приймав усі три.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // нижній регістр
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Декодувальник нечутливий до регістру, кодувальник — у нижньому регістрі (відповідає RFC 4648 §8).

## `varint` — стиль SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Форма big-endian на 1–9 байтів, що використовується по всьому формату файлів SQLite (див.
[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)
у розділі «Varint»). Байти 1–8 несуть 7 бітів даних + біт продовження у
старшому біті (MSB); байт 9 (якщо присутній) містить решту 8 бітів без
біта продовження. Покривається весь знаковий діапазон `i64` — від'ємні значення
використовують 9-байтну форму, бо їхній старший біт завжди встановлений, на
відміну від LEB128, який спершу виконує кодування zig-zag.

Помилки (`VarintErrorKind`):

| Вид | Коли |
|-----|------|
| `Truncated` | Вхідний буфер закінчується посеред varint або перед байтом 9 |
| `Overflow` | Зарезервовано для майбутніх розширень; жодне вхідне `i64` його не спричиняє |

## `jcs` — Схема канонізації JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` вимагає унікальних імен елементів JSON. Повторений ключ
відхиляється навіть тоді, коли одне з написань використовує escape-послідовність
Unicode. Канонічні об'єкти сортують імена своїх елементів за кодовими одиницями
UTF-16, включно з вкладеними об'єктами.


```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

Детермінована серіалізація JSON, якої вимагають процеси підписування —
побайтово ідентичний вивід незалежно від порядку вставлення ключів мапи, щоб
підписувач і перевіряльник отримували однаковий вхід.

| Правило | § | Ефект |
| ------- | - | ----- |
| Ключі відсортовано за кодовою одиницею UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Без пропусків | 3.2.4 | компактна форма |
| Цілочислові float згортаються | 3.2.2.1 | `1.0` → `1` |
| Мінімальне екранування рядків | 3.2.1 | лише `"`, `\`, U+0000..U+001F |

Використовується у JWS-on-JSON, W3C Verifiable Credentials, DID, подіях
кімнат Matrix, підписаних маніфестах збірки.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Символи астральної площини (U+10000+) декодуються в сурогатні пари UTF-16
перед порівнянням, щоб порядок сортування збігався з формою
`JSON.stringify(sorted)` інших реалізацій JCS. Значення `NaN` / ±Inf
повертають `UnsupportedValue` — JSON не може їх подати.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Синтаксис шляхів для посилання на конкретне підзначення всередині документа JSON.
Це будівельний блок, що лежить в основі JSON Patch (RFC 6902), OpenAPI `$ref`,
обходу JSON Schema та операційних перетворень CRDT.

| Токен | Приклад | Значення |
| ----- | ------- | -------- |
| `""` | корінь | весь документ |
| `"/foo"` | `document["foo"]` | властивість за іменем |
| `"/foo/0"` | `document["foo"][0]` | індекс масиву |
| `"/a~1b"` | `document["a/b"]` | екранований `/` |
| `"/m~0n"` | `document["m~n"]` | екранований `~` |

API будівельника для програмного конструювання:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Стисле двійкове подання об'єктів (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` повертає `Maybe.Some(Int)` для будь-якого основного
цілочислового типу CBOR, коли декодоване значення вміщується в `Int`. Інші
типи значень і цілі поза діапазоном повертають `Maybe.None`. Корисне
навантаження від'ємного цілого зі значенням нуль позначає −1.


```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Компактний самоописний двійковий формат, що використовується у COSE (RFC 9052),
CWT (RFC 8392), атестації WebAuthn, корисних навантаженнях IoT / CoAP і
власному заголовку дискового кешу стандартної бібліотеки Verum.

Покриття типів: беззнакові/від'ємні цілі, байтові рядки, текстові рядки,
масиви, мапи, теговані значення, bool/null/undefined, числа з рухомою комою
половинного/одинарного/подвійного формату. Декодувальник приймає форми з
визначеною та невизначеною довжиною; кодувальник видає лише форму з визначеною
довжиною (за рекомендацією §4.1). Корисні навантаження f16/f32 розширюються
до f64 побітово точним ручним перетворенням — без залежності від інтринсика
приведення float.

Некоректний текстовий рядок повертає `CborError.InvalidUtf8`. Кожен фрагмент
текстового рядка невизначеної довжини повинен містити повні скалярні значення
Unicode. Розбиття байтів одного скаляра між фрагментами також повертає цю помилку.

`encode_canonical` сортує ключі мапи в лексикографічному порядку закодованих
байтів для детермінованого підписування (форма, якої вимагає COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Двійкова альтернатива JSON, яку використовують Redis RESP3, адаптер MySQL
від Pinterest, PyPy, а також бібліотеки msgpack для Erlang / Ruby / Python.
Повне покриття типів: nil / bool / int (діапазон u64 / i64 із кодуванням
у найменший контейнер) / float32 / float64 / str / bin / array / map / ext.
Кодувальник автоматично обирає найкомпактнішу мережеву форму для кожного
значення; декодувальник обробляє кожен фіксований варіант і варіанти
довжини 8/16/32.

Вкладеність обмежено значенням `MAX_MSGPACK_NESTING = 128`; патологічні
вхідні дані повертають `NestingTooDeep` замість переповнення стека. Зайві байти
після повного значення повертають `TrailingBytes` — без тихого часткового розбору.

Декодування некоректного рядкового корисного навантаження повертає
`MsgPackError.InvalidUtf8`. Двійкові корисні навантаження зберігають
довільні байти, включно з 0xFF.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 стандартна абетка
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 абетка ExtendedHex
};
```

Стандартна абетка `A-Z` + `2-7`, нечутлива до регістру при декодуванні,
доповнюється `=` до кратності 8 символам. Абетка ExtendedHex
`0-9` + `A-V` (використовується іменами власників із гешем NSEC3 — зберігає
порядок сортування відповідно до базових байтів).

### Канонічність {#canonicality-1}

Перевірка кінцевих бітів: невикористані молодші біти останнього квінтету
ПОВИННІ дорівнювати нулю (ненульові → `TrailingBits`). Додатково до цього
декодувальники відхиляють неканонічні кількості символів вирівнювання.
RFC 4648 §6 фіксує `pad ∈ {0, 1, 3, 4, 6}` (що кодують 5 / 4 / 3 / 2 / 1
байтів); інші значення дозволили б зловмиснику підробляти кілька різних
кодувань того самого секрету TOTP / onion-адреси через перемикання
невикористаних реальних символів. Декодувальники повертають такі помилки
як `Base32Error.InvalidLength(pad)`:

| pad | Дійсне | Закодованих байтів |
|-----|--------|--------------------|
| 0 | так | 5 (повний блок) |
| 1 | так | 4 |
| 2 | **ні** | неканонічне |
| 3 | так | 3 |
| 4 | так | 2 |
| 5 | **ні** | неканонічне |
| 6 | так | 1 |
| 7, 8 | **ні** | неканонічне |

`decode_no_pad` / `decode_hex_no_pad` приймають вхідні дані у стилі QR-кодів,
що опускають вирівнювання — використовуються для обміну секретами TOTP
(Google Authenticator). Синтезоване вирівнювання завжди потрапляє до
канонічного набору, тому застосовується та сама перевірка.

## `base58` — стиль Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Абетка `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(пропускає `0`, `O`, `I`, `l`, щоб уникнути плутанини під час копіювання
й вставлення). Нульові префіксні байти відображаються на початкові символи
`1` (класичне правило Bitcoin). `encode_check` / `decode_check` додають
4-байтовий суфікс подвійного SHA256 — помилка в одному символі має
ймовірність 2^-32 пройти перевірку.

Використовується для застарілих адрес Bitcoin (P2PKH / P2SH), публічних
ключів Solana, Stellar StrKey, CID v0 в IPFS, субадрес Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` кодує та декодує іменовані блоки. Кожен `PemBlock`
надає свою мітку та декодовані байти. `encode_block` і `encode_bundle`
переносять Base64 по 64 символи.

`decode_all` перевіряє пакет і повертає кожен блок у порядку введення.
`decode_one` також перевіряє пакет і повертає його перший блок.
Для інкрементального читання створіть `PemReader` через `PemReader.new(&text)`.
Кожен виклик `next_block()` повертає блок, кінець входу або `PemError`.
Читач пропускає вступний текст і перевіряє відповідність міток, дані Base64
та обмеження розміру під час читання кожного блоку.

## `der` {#der}

`DerReader.peek_tag()` повертає наступний тег ASN.1 і зберігає позицію курсора.
`read_tag_length()` повертає тег і довжину корисного навантаження та
пересуває курсор на перший байт корисного навантаження. Літерал `Tag`
має три публічні поля. Його `class_` містить `TagClass`, `constructed` є
бітом конструйованості, а `number` — декодованим номером тегу `UInt32`.

`DerReader.new(input)` копіює вхідний зріз у власний список байтів.
Використовуйте `position()`, щоб дізнатися поточне байтове зміщення читача.
Парсер в іншому модулі може сконструювати запис `DerError` із `kind`,
`position` та `message` і зчитувати ці поля, коли декодувальник повертає помилку.

`read_utc_time()` та `read_generalized_time()` перевіряють григоріанську дату,
час доби та кінцевий маркер UTC. Розібраний `DerTime` надає `unix_seconds()`.
Роки UTCTime від 50 до 99 позначають 1950–1999, а роки від 00 до 49 — 2000–2049.
Дати до 1970 року дають від'ємні мітки часу Unix. Викликувачі X.509 можуть
використовувати `CertValidity.unix_bounds()`, щоб зчитати обидві включні межі.

`DerReader.skip_element()` споживає один повний тег, довжину та корисне
навантаження. Обрізаний елемент повертає `DerError`. Декодований `BitString`
має метод `into_parts()`, що повертає його байти та кількість невикористаних
бітів в останньому байті.

## Приклад — двостороннє перетворення JSON {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Приклад — кодування bearer-токена {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
