---
title: encoding
description: "Кодування та серіалізація даних (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: regression-only
locale: "uk"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/uk/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Рівень 4.7 — Кодування та серіалізація даних**

Кодувальники та декодувальники на чистому Verum для кожного мережевого формату,
до якого зазвичай звертається продакшн-код. Модуль охоплює текстові кодування
(JSON, Base64/32/58, hex, PEM), бінарні мережеві формати (CBOR, MessagePack,
DER, varint) і критичні для сумісності «канонічні» / «вказівникові»
підформати поверх них.

## Підмодулі {#submodules}

| Підмодуль | Призначення | Стандарт / Джерело |
|-----------|-------------|--------------------|
| `encoding.json` | Розбір JSON у `JsonValue` та серіалізація | RFC 8259 |
| `encoding.jsonb` | Бінарна обгортка JSON із префіксом версії | `core.encoding.jsonb` |
| `encoding.value` | Перетворення між JSON і спільним типом `Value` | `core.encoding.value` |
| `encoding.jcs` | Схема канонізації JSON (детермінована для підписів) | RFC 8785 |
| `encoding.json_pointer` | Синтаксис шляхів для пошуку підзначення JSON | RFC 6901 |
| `encoding.json_patch` | Перетворення документів JSON Patch | RFC 6902 |
| `encoding.bson` | Кодек бінарних документів JSON | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Бінарний кодувальник/декодувальник MessagePack | spec.md |
| `encoding.base64` | Base64 (+ URL-безпечний варіант) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (без урахування регістру, перевірка кінцевих бітів) | RFC 4648 §6 |
| `encoding.base58` | Base58 у стилі Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Кодувальник у нижньому регістрі + декодувальник | RFC 4648 §8 |
| `encoding.pem` | Текстова обгортка PEM для блоків DER | RFC 7468 |
| `encoding.varint` | 1–9-байтові varint SQLite та 1/2/4/8-байтові varint QUIC | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules | X.690 |

**LEB128** (у стилі Protocol Buffers, little-endian) розташований поруч зі
своїм мережевим форматом у `core.protobuf.wire`, а не дублюється тут.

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

`JsonValue` реалізує `PartialEq`. Масиви порівнюються поелементно за порядком.
Об'єкти порівнюють свої ключі та відповідні значення незалежно від порядку
вставлення. Рядки порівнюються за їхнім вмістом Unicode. Операція `test`
у JSON Patch використовує те саме порівняння.
[RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` і `JsonFloat` порівнюються як рівні, коли представляють те саме число.
Наприклад, ціле `9007199254740993` відрізняється від значення binary64
`9007199254740992.0`. Безпосередньо сконструйоване `JsonFloat(Float.nan())`
порівнюється як нерівне самому собі, зокрема всередині масиву або об'єкта.
Узагальнений код, що порівнює значення JSON, може вимагати `PartialEq`.

`parse` читає повний документ і відхиляє хвостовий вміст, коментарі,
завершальні коми та рядки в одинарних лапках. Повторювані ключі об'єкта
зберігають останнє значення. `decode` є псевдонімом для `parse`; `encode`
є псевдонімом для `stringify`.

`parse_strict` додає обмеження в байтах, задане стороною виклику, і відхиляє
повторювані декодовані ключі з `DuplicateKey`, включно з такими написаннями
в одному об'єкті, як `"name"` і `"\u006eame"`. Це правило застосовується до
вкладених об'єктів; однаковий ключ у різних об'єктах дозволений. Обмеження
рахує весь вихідний текст UTF-8, разом із пробілами та екрануваннями, ще до
конструювання рядків або контейнерів JSON. Надто великий документ повертає
`DocumentTooLarge`; від'ємне обмеження повертає `InvalidLimit`. Нульове
обмеження не допускає жодного непорожнього документа.

Обидва парсери повних документів зберігають обмеження парсера на вкладеність,
рядки та колекції. `parse_value` читає одне значення і допускає хвостовий
вміст, але не повертає ані залишку вводу, ані зміщення. Це не інкрементальний
подієвий парсер.

Розбір будує власницьке дерево значень. Рядки використовують сховище `Text`;
масиви та об'єкти використовують сховища `List` і `Map`. Парсер не надає
гарантії нульових алокацій. Його результатом завжди є `JsonValue`: анотація
запису або `@derive(Deserialize)` не змінює тип повернення парсера. Явну
валідацію полів див. у [рецептах JSON](/uk/docs/cookbook/json).

`decode_bytes` конструює текст через `Text.from_utf8_lossy` перед викликом
`parse`. Коли некоректний UTF-8 необхідно відхиляти, перевірте байти через
`Text.from_utf8` і обробіть цю помилку перед викликом `parse_strict`.

`stringify` формує компактний вивід у `Text`; `stringify_pretty` використовує
фіксований відступ у два пробіли. Жодна з функцій не приймає приймача запису
чи параметрів форматування. Члени об'єкта слідують у порядку ітерації
відображення без канонічного сортування ключів. Перед серіалізацією перевіряйте
числа з рухомою комою на скінченність; серіалізатор повертає `Text` без
результату помилки валідації.

`JsonError` розкриває `kind`, `message`, `line`, `column` і `byte_offset`.
Рядки та стовпці парсера починаються з одиниці. Стовпець рахує байти UTF-8
від початку свого рядка. Зміщення в байтах починається з нуля й рахується від
початку всього вводу. Діагностика дубліката ключа вказує на відкривальні лапки
повтореного ключа. Помилка наприкінці вводу може мати зміщення, що дорівнює
довжині вводу.

Сторона виклику може конструювати та оновлювати ці діагностичні записи.
Прикладна валідація полів може використовувати окрему діагностику для власних
правил. Публічні сигнатури та поведінку парсера визначено в
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` перетворює об'єкти JSON на записи `VMap` у порядку ітерації
вихідного відображення. Вкладені об'єкти та масиви зберігають свій вміст.
`to_json(&value)` повертає `Result` і повідомляє про помилку перетворення для
байтів, UUID, значень decimal128, позначок часу та значень розширень.

Якщо `VMap` повторює ім'я поля об'єкта, `to_json` повертає
`CeDuplicateMapKey(name)`. Функція JSONB `encode_value` передає цю помилку
в `JbeBadValue`. `to_json_lossy` зберігає останнє значення для кожного
повтореного імені. `to_json_lossy(&value)` представляє позначки часу як цілі
мілісекунди. Бінарні дані вона записує в нижньому регістрі шістнадцятковою
системою з префіксом `bytes:`, `uuid:`, `decimal:` або `ext(tag):`. Наприклад,
байти `[0_u8, 15_u8, 160_u8, 255_u8]` дають JSON-рядок `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL-безпечний алфавіт
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

Типовий кодувальник додає вирівнювання `=`. URL-безпечний варіант використовує
`-_` замість `+/` і опускає вирівнювання (зручно для вебу).

### Канонічність {#canonicality}

Обидва декодувальники забезпечують дотримання правила кінцевих бітів
RFC 4648 §3.5: невикористані молодші біти останнього символу мають дорівнювати
нулю. Обидва також відхиляють неканонічні форми вирівнювання — ситуація, коли
кілька різних вхідних рядків декодуються в одні й ті самі байти, створює
поверхню маніпуляції для перевірок рівності JWT / токенів повноважень, тому
декодувальники трактують неканонічне вирівнювання як `Base64Error.InvalidPadding`:

| `n % 4` | Стандартний `decode` | URL-безпечний `decode_url` |
|---------|----------------------|----------------------------|
| 0 | приймається (повний блок) | приймається |
| 1 | `InvalidLength` | `InvalidLength` (висячий хвіст) |
| 2 | вимагає `==` (`AABB==`); відхиляє `AA` | приймає `AA` (без вирівнювання) **або** `AA==`; відхиляє `AA=` (проміжна форма) |
| 3 | вимагає `=` (`AAA=`); відхиляє `AAA` | приймає `AAA` (без вирівнювання) **або** `AAA=`; відхиляє `AAA==` |

URL-безпечний ввід зі спотвореними формами вирівнювання (наприклад, `AA=` або
`AAA==`) відхиляється з `InvalidPadding`.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // нижній регістр
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Декодувальник нечутливий до регістру, кодувальник видає нижній регістр
(відповідає RFC 4648 §8).

## `varint` — у стилі SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Big-endian 1–9-байтова форма, що використовується по всьому формату файлів
SQLite (див. [sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html),
розділ «Varint»). Байти 1–8 несуть по 7 бітів даних + біт продовження у старшому
біті (MSB); байт 9 (якщо присутній) утримує решту 8 бітів без біта
продовження. Покривається весь діапазон знакових i64 — від'ємні значення
використовують 9-байтову форму, оскільки їхній старший біт завжди встановлений,
на відміну від LEB128, що спершу виконує zig-zag-кодування.

Помилки (`VarintErrorKind`):

| Вид | Коли виникає |
|-----|--------------|
| `Truncated` | Вхідний буфер закінчується посередині varint або перед байтом 9 |
| `Overflow` | Зарезервовано для майбутніх розширень; жодне вхідне значення i64 його не спричиняє |

## `jcs` — Схема канонізації JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` вимагає унікальних імен членів JSON. Повторюваний ключ
відхиляється навіть тоді, коли одне з написань використовує екранування
Unicode. Канонічні об'єкти сортують імена своїх членів за кодовими одиницями
UTF-16, включно з вкладеними об'єктами.

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

Детермінована серіалізація JSON, якої вимагають процеси підписування —
побайтово ідентичний вивід незалежно від порядку вставлення ключів відображення,
щоб підписувач і перевіряльник отримували однакові вхідні дані.

| Правило | § | Ефект |
| ------- | --- | ----- |
| Ключі відсортовані за кодовими одиницями UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Без пробільних символів | 3.2.4 | компактна форма |
| Дробові із цілим значенням згортаються | 3.2.2.1 | `1.0` → `1` |
| Мінімальні екранування в рядках | 3.2.1 | лише `"`, `\`, U+0000..U+001F |

Використовується в JWS-on-JSON, W3C Verifiable Credentials, DID, подіях кімнат
Matrix, підписаних маніфестах збірки.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Символи поза базовою багатомовною площиною (U+10000+) декодуються в сурогатні
пари UTF-16 перед порівнянням, щоб порядок сортування збігався з формою
`JSON.stringify(sorted)`, яку використовують інші реалізації JCS. Значення
`NaN` / ±Inf повертають `UnsupportedValue` — JSON не може їх представити.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Синтаксис шляхів для посилання на конкретне підзначення всередині документа
JSON. Будівельний блок, що лежить в основі JSON Patch (RFC 6902), OpenAPI
`$ref`, обходу JSON Schema та операційних перетворень CRDT.

| Токен | Приклад | Значення |
| ----- | ------- | -------- |
| `""` | корінь | увесь документ |
| `"/foo"` | `document["foo"]` | властивість за іменем |
| `"/foo/0"` | `document["foo"][0]` | індекс масиву |
| `"/a~1b"` | `document["a/b"]` | екрановане `/` |
| `"/m~0n"` | `document["m~n"]` | екрановане `~` |

API будівника для програмного конструювання:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` повертає `Maybe.Some(Int)` для обох основних типів цілих
чисел CBOR, коли декодоване значення вміщується в `Int`. Інші типи значень і
цілі числа поза діапазоном повертають `Maybe.None`. Корисне навантаження
від'ємного цілого числа зі значенням нуль представляє −1.

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Компактний самоописовий бінарний формат, який використовують COSE (RFC 9052),
CWT (RFC 8392), атестація WebAuthn, корисні навантаження IoT / CoAP і власний
заголовок дискового кешу stdlib у Verum.

Покриття типів: беззнакові/від'ємні цілі числа, рядки байтів, текстові рядки,
масиви, відображення, теговані значення, bool/null/undefined, числа з рухомою
комою половинної/одинарної/подвійної точності. Декодувальник приймає форми
визначеної та невизначеної довжини; кодувальник видає лише форму визначеної
довжини (відповідно до рекомендації §4.1). Корисні навантаження f16/f32
розширюються до f64 через побітово точне ручне перетворення — без залежності
від інтринсика приведення чисел із рухомою комою.

Некоректно сформований текстовий рядок повертає `CborError.InvalidUtf8`. Кожен
фрагмент текстового рядка невизначеної довжини повинен містити завершені
скаляри Unicode. Розбиття байтів одного скаляра між фрагментами також повертає
цю помилку.

`encode_canonical` сортує ключі відображення в лексикографічному порядку
закодованих байтів для детермінованого підписування (форма, якої вимагає COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Бінарна альтернатива JSON, яку використовують Redis RESP3, адаптер MySQL від
Pinterest, PyPy, бібліотеки msgpack для Erlang / Ruby / Python. Повне покриття
типів: nil / bool / int (діапазон u64 / i64 із кодуванням у найменший
контейнер) / float32 / float64 / str / bin / array / map / ext. Кодувальник
автоматично обирає найкомпактнішу мережеву форму для кожного значення;
декодувальник обробляє всі фіксовані варіанти та варіанти довжиною 8/16/32.

Вкладеність обмежена рівнем `MAX_MSGPACK_NESTING = 128`; патологічні вхідні
дані повертають `NestingTooDeep` замість переповнення стека. Хвостові байти
після завершеного значення повертають `TrailingBytes` — без тихого часткового
розбору.

Декодування некоректно сформованого рядкового корисного навантаження повертає
`MsgPackError.InvalidUtf8`. Бінарні корисні навантаження зберігають довільні
байти, включно з 0xFF.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 стандартний алфавіт
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 алфавіт ExtendedHex
};
```

Стандартний алфавіт `A-Z` + `2-7`, нечутливий до регістру під час декодування,
доповнений `=` до кратності 8 символам. Алфавіт ExtendedHex `0-9` + `A-V`
(використовується для гешованих імен власників NSEC3 — зберігає порядок
сортування відповідно до вихідних байтів).

### Канонічність {#canonicality-1}

Перевірка кінцевих бітів: невикористані молодші біти останнього квінтету ПОВИННІ
дорівнювати нулю (ненульові → `TrailingBits`). Понад те, декодувальники
відхиляють неканонічну кількість символів вирівнювання. RFC 4648 §6 фіксує
`pad ∈ {0, 1, 3, 4, 6}` (кодування 5 / 4 / 3 / 2 / 1 байта); інша кількість
дала б зловмиснику змогу підробити кілька різних кодувань того самого секрету
TOTP / адреси onion шляхом перемикання невикористаних значущих символів.
Декодувальники сигналізують про них через `Base32Error.InvalidLength(pad)`:

| pad | Коректно | Закодовано байтів |
|-----|----------|-------------------|
| 0 | так | 5 (повний блок) |
| 1 | так | 4 |
| 2 | **ні** | неканонічно |
| 3 | так | 3 |
| 4 | так | 2 |
| 5 | **ні** | неканонічно |
| 6 | так | 1 |
| 7, 8 | **ні** | неканонічно |

`decode_no_pad` / `decode_hex_no_pad` приймають ввід у стилі QR-кодів, що
опускає вирівнювання — використовується для обміну секретами TOTP (Google
Authenticator). Синтезоване вирівнювання завжди потрапляє в канонічну множину,
тож застосовується та сама перевірка.

## `base58` — у стилі Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Алфавіт `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` (опускає
`0`, `O`, `I`, `l`, щоб уникнути плутанини людиною під час копіювання та
вставлення). Початкові нульові байти відображаються на початкові `1` (класичне
правило Bitcoin). `encode_check` / `decode_check` додають 4-байтовий суфікс
подвійного SHA256 — зміна одного символу має ймовірність 2^-32 пройти перевірку.

Використовується для застарілих адрес Bitcoin (P2PKH / P2SH), публічних ключів
Solana, Stellar StrKey, IPFS v0 CID, підадрес Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` кодує та декодує іменовані блоки. Кожен `PemBlock` розкриває
свою мітку та декодовані байти. `encode_block` і `encode_bundle` переносять
рядки Base64 по 64 символи.

`decode_all` валідує пакет і повертає кожен блок у порядку вводу. `decode_one`
також валідує пакет і повертає його перший блок. Для інкрементального читання
створіть `PemReader` через `PemReader.new(&text)`. Кожен виклик `next_block()`
повертає блок, кінець вводу або `PemError`. Читач пропускає преамбульний текст
і під час читання кожного блока перевіряє відповідність міток, дані Base64 та
обмеження розміру.

## `der` {#der}

`DerReader.peek_tag()` повертає наступний тег ASN.1 і зберігає позицію курсора.
`read_tag_length()` повертає тег і довжину корисного навантаження та просуває
курсор до першого байта корисного навантаження. Літерал `Tag` має три публічні
поля. Його `class_` містить `TagClass`, `constructed` є бітом конструйованості,
а `number` — декодованим номером тегу `UInt32`.

`DerReader.new(input)` копіює вхідний зріз у власницький список байтів.
Використовуйте `position()`, щоб спостерігати за поточним байтовим зміщенням
читача. Парсер в іншому модулі може сконструювати запис `DerError` із `kind`,
`position` та `message` і зчитати ці поля, коли декодувальник повертає помилку.

`read_utc_time()` і `read_generalized_time()` перевіряють григоріанську дату,
час доби та кінцевий маркер UTC. Розібраний `DerTime` надає `unix_seconds()`.
Роки UTCTime від 50 до 99 позначають 1950–1999, а роки від 00 до 49 — 2000–2049.
Дати до 1970 року дають від'ємні позначки часу Unix. Виклики X.509 можуть
використовувати `CertValidity.unix_bounds()`, щоб зчитати обидві включні межі.

`DerReader.skip_element()` споживає один повний тег, довжину та корисне
навантаження. Обрізаний елемент повертає `DerError`. Декодований `BitString` має
метод `into_parts()`, що повертає його байти та кількість невикористаних бітів
в останньому байті.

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
